import { useCallback, useEffect, useState } from 'react';
import type React from 'react';

import * as api from '../client/api';
import type { AgentShowData, AgentSummary } from '../client/api';
import { getGuiClient, useGuiStore } from '../store/useGuiStore';
import { StateHint } from './StateHint';

/**
 * 工作区配置页（底层 agent/list|show|enable|disable|set）。
 * 注意：这里的“Agent”是 config.json 的 agents[]（workspacePath 绑定 + 默认
 * 模型/权限/供应商 + IM 通道），不是 AI 的子代理（.claude/agents）。
 */
export function AgentTab(): React.JSX.Element {
  const showToast = useGuiStore((s) => s.showToast);
  const [agents, setAgents] = useState<AgentSummary[] | null>(null);
  const [selected, setSelected] = useState<AgentShowData | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [workspacePath, setWorkspacePath] = useState('');
  const [model, setModel] = useState('');
  const [permissionMode, setPermissionMode] = useState('');
  const [providerId, setProviderId] = useState('');
  const [err, setErr] = useState('');

  const reload = useCallback(async () => {
    const c = getGuiClient();
    if (!c) return;
    const res = await api.agentList(c).catch(() => ({ success: false as const }));
    if (res.success) setAgents(res.data ?? []);
    else setAgents([]);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const open = async (id: string) => {
    const c = getGuiClient();
    if (!c) return;
    setErr('');
    const res = await api.agentShow(c, id);
    if (!res.success || !res.data) {
      showToast(`读取工作区配置失败：${res.error ?? '未知错误'}`);
      return;
    }
    const d = res.data;
    setSelected(d);
    setName(d.name ?? '');
    setWorkspacePath(d.workspacePath ?? '');
    setModel(d.effectiveDefaults?.model ?? '');
    setPermissionMode(d.effectiveDefaults?.permissionMode ?? '');
    setProviderId(d.effectiveDefaults?.providerId ?? '');
  };

  const toggle = async (a: AgentSummary) => {
    const c = getGuiClient();
    if (!c) return;
    setBusy(true);
    try {
      const res = a.enabled ? await api.agentDisable(c, a.id) : await api.agentEnable(c, a.id);
      if (!res.success) {
        showToast(`切换失败：${res.error ?? '未知错误'}`);
        return;
      }
      showToast(`✓ 工作区配置 ${a.name ?? a.id} 已${a.enabled ? '禁用' : '启用'}`);
      await reload();
      if (selected?.id === a.id) await open(a.id);
    } finally {
      setBusy(false);
    }
  };

  const saveFields = async () => {
    if (!selected) return;
    const c = getGuiClient();
    if (!c) return;
    setBusy(true);
    setErr('');
    try {
      const patches: Array<{ key: string; value: unknown }> = [];
      if (name.trim() !== (selected.name ?? '')) patches.push({ key: 'name', value: name.trim() });
      if (workspacePath.trim() !== (selected.workspacePath ?? '')) {
        patches.push({ key: 'workspacePath', value: workspacePath.trim() });
      }
      const curModel = selected.effectiveDefaults?.model ?? '';
      if (model.trim() !== curModel) patches.push({ key: 'model', value: model.trim() });
      const curPerm = selected.effectiveDefaults?.permissionMode ?? '';
      if (permissionMode.trim() !== curPerm) patches.push({ key: 'permissionMode', value: permissionMode.trim() });
      const curProv = selected.effectiveDefaults?.providerId ?? '';
      if (providerId.trim() !== curProv) patches.push({ key: 'providerId', value: providerId.trim() });
      if (patches.length === 0) {
        showToast('没有改动');
        return;
      }
      for (const p of patches) {
        const res = await api.agentSet(c, { id: selected.id, key: p.key, value: p.value });
        if (!res.success) {
          setErr(`设置 ${p.key} 失败：${res.error ?? '未知错误'}`);
          return;
        }
      }
      showToast(`✓ 工作区配置 ${selected.id} 已更新（${patches.map((p) => p.key).join('、')}）`);
      await reload();
      await open(selected.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="set-group">
        <div className="sg-title">工作区配置（底层 agent/list · show · enable/disable · set）</div>
        <div className="set-row">
          <div>
            <div className="sr-label">工作区默认配置（按 workspacePath 匹配）</div>
            <div className="sr-desc">
              每个条目绑定一个工作区目录，提供默认模型 / 权限模式 / 供应商；多通道与删除仍走 CLI 或 config.json。
              这里是 config.json 的 agents[]，不是 AI 子代理（.claude/agents）。
            </div>
          </div>
          <div className="sr-control">
            <button className="btn small" onClick={() => void reload()}>刷新</button>
          </div>
        </div>
        {agents === null && <StateHint kind="loading" text="加载工作区配置…" />}
        {agents !== null && agents.length === 0 && (
          <StateHint
            kind="empty"
            text="暂无工作区配置"
            hint="未匹配到 workspacePath 时使用全局模型/权限设置；在 CLI 初始化工作区 Agent 后会出现在这里"
          />
        )}
        {(agents ?? []).map((a) => (
          <div className="set-row" key={a.id}>
            <div>
              <div className="sr-label">
                {a.enabled === false ? '✗' : '✓'} {a.name ?? a.id}
                <span className="mono" style={{ marginLeft: 8, fontSize: 11 }}>{a.id}</span>
              </div>
              <div className="sr-desc">
                {a.workspacePath ?? '—'} · 通道 {a.channelCount ?? 0}
              </div>
            </div>
            <div className="sr-control">
              <button className="btn small" onClick={() => void open(a.id)}>编辑</button>
              <button className="btn small" disabled={busy} onClick={() => void toggle(a)}>
                {a.enabled === false ? '启用' : '禁用'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {selected && (
        <div className="set-group">
          <div className="sg-title">
            工作区配置详情 · <span className="mono">{selected.id}</span>
            <button className="btn small" style={{ marginLeft: 8 }} onClick={() => setSelected(null)}>收起</button>
          </div>
          <div className="sr-desc" style={{ padding: '0 2px 8px' }}>
            运行时 {selected.effectiveDefaults?.runtime ?? 'builtin'} · 通道 {selected.channelCount ?? 0} · 状态 {selected.enabled === false ? '已禁用' : '已启用'}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <div className="f-label">名称</div>
              <input className="f-input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="f-label">工作区路径 workspacePath</div>
              <input className="f-input" value={workspacePath} onChange={(e) => setWorkspacePath(e.target.value)} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <div className="f-label">模型 model</div>
              <input className="f-input" value={model} onChange={(e) => setModel(e.target.value)} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="f-label">供应商 providerId</div>
              <input className="f-input" value={providerId} onChange={(e) => setProviderId(e.target.value)} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="f-label">权限模式 permissionMode</div>
              <select className="f-input" value={permissionMode} onChange={(e) => setPermissionMode(e.target.value)}>
                <option value="">（默认）</option>
                <option value="auto">auto</option>
                <option value="fullAgency">fullAgency</option>
              </select>
            </div>
          </div>
          {err && <div className="m-error">✗ {err}</div>}
          <div style={{ marginTop: 8 }}>
            <button className="btn small primary" disabled={busy} onClick={() => void saveFields()}>保存工作区配置</button>
          </div>
        </div>
      )}
    </>
  );
}
