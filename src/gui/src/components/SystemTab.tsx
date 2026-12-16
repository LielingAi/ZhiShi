import { useCallback, useEffect, useState } from 'react';
import type React from 'react';

import * as api from '../client/api';
import { getGuiClient, useGuiStore } from '../store/useGuiStore';

/** 系统页：status/version/reload、通用 config/get|set、Agent UI widget 文档。 */
export function SystemTab(): React.JSX.Element {
  const showToast = useGuiStore((s) => s.showToast);
  const workspace = useGuiStore((s) => s.workspace);
  const [status, setStatus] = useState<Record<string, unknown> | null>(null);
  const [version, setVersion] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const [cfgKey, setCfgKey] = useState('');
  const [cfgValue, setCfgValue] = useState('');
  const [cfgBusy, setCfgBusy] = useState(false);
  const [cfgMsg, setCfgMsg] = useState('');

  const [readme, setReadme] = useState('');
  const [helpText, setHelpText] = useState('');

  const loadMeta = useCallback(async () => {
    const c = getGuiClient();
    if (!c) return;
    const [s, v] = await Promise.all([
      api.systemStatus(c).catch(() => ({ success: false as const })),
      api.systemVersion(c).catch(() => ({ success: false as const })),
    ]);
    if (s.success) setStatus(s.data ?? {});
    if (v.success) setVersion(v.data?.version ?? '');
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const readConfig = async () => {
    const c = getGuiClient();
    if (!c) return;
    if (!cfgKey.trim()) {
      showToast('先填配置 key');
      return;
    }
    setCfgBusy(true);
    setCfgMsg('');
    try {
      const res = await api.configGet(c, cfgKey.trim());
      if (!res.success) {
        setCfgMsg(`读取失败：${res.error ?? '未知错误'}`);
        return;
      }
      const value = res.data?.value;
      setCfgValue(typeof value === 'string' ? value : JSON.stringify(value ?? null, null, 2));
      setCfgMsg(`已读取 ${cfgKey.trim()}（敏感字段已脱敏）`);
    } finally {
      setCfgBusy(false);
    }
  };

  const writeConfig = async () => {
    const c = getGuiClient();
    if (!c) return;
    if (!cfgKey.trim()) {
      showToast('先填配置 key');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(cfgValue);
    } catch {
      // 非 JSON 时按原始字符串写入（如路径/枚举值）
      parsed = cfgValue;
    }
    setCfgBusy(true);
    setCfgMsg('');
    try {
      const res = await api.configSet(c, cfgKey.trim(), parsed);
      if (!res.success) {
        setCfgMsg(`保存失败：${res.error ?? '未知错误'}`);
        return;
      }
      setCfgMsg(`✓ 已保存 ${cfgKey.trim()}（部分系统键可能需要 reload 生效）`);
      showToast(`✓ 配置 ${cfgKey.trim()} 已保存`);
    } finally {
      setCfgBusy(false);
    }
  };

  return (
    <>
      <div className="set-group">
        <div className="sg-title">系统状态（status · version · reload）</div>
        <div className="set-row">
          <div>
            <div className="sr-label">版本：{version || '—'}</div>
            <div className="sr-desc">
              默认供应商：{String(status?.defaultProvider ?? '—')} · Agent 数：{String(status?.agents ?? '—')}
            </div>
          </div>
          <div className="sr-control">
            <button className="btn small" onClick={() => void loadMeta()}>刷新</button>
            <button
              className="btn small"
              title="help——CLI 命令总览"
              onClick={async () => {
                const c = getGuiClient();
                if (!c) return;
                const res = await api.systemHelp(c);
                if (!res.success) {
                  showToast(`读取帮助失败：${res.error ?? '未知错误'}`);
                  return;
                }
                setHelpText(String((res.data as Record<string, unknown> | undefined)?.text ?? ''));
              }}
            >
              命令帮助
            </button>
            <button
              className="btn small"
              disabled={busy}
              title="reload——重扫子代理定义等运行时状态（不重启 sidecar）"
              onClick={async () => {
                const c = getGuiClient();
                if (!c) return;
                setBusy(true);
                try {
                  const res = await api.systemReload(c, workspace ?? undefined);
                  showToast(res.success ? '✓ 已重载（子代理定义等）' : `重载失败：${res.error ?? '未知错误'}`);
                } finally {
                  setBusy(false);
                }
              }}
            >
              重载定义
            </button>
          </div>
        </div>
      </div>

      {helpText && (
        <div className="set-group">
          <div className="sg-title">命令帮助（help）</div>
          <textarea className="f-input" rows={8} readOnly value={helpText} style={{ fontFamily: 'monospace' }} />
        </div>
      )}

      <div className="set-group">
        <div className="sg-title">通用配置（config/get · config/set）</div>
        <div className="m-note">
          可编辑任意非结构键（如 defaultPermissionMode / loopEngine / proxySettings / uiLanguage 等）。
          受保护键（providerApiKeys / providerVerifyStatus / agents / imBotConfigs / auth）请用专用入口。
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="f-input"
            style={{ flex: 1 }}
            placeholder="配置 key（点号路径，如 defaultPermissionMode 或 proxySettings.url）"
            value={cfgKey}
            onChange={(e) => setCfgKey(e.target.value)}
          />
          <button className="btn small" disabled={cfgBusy} onClick={() => void readConfig()}>读取</button>
          <button className="btn small primary" disabled={cfgBusy} onClick={() => void writeConfig()}>保存</button>
        </div>
        <div className="f-label">值（JSON；非 JSON 按字符串写入）</div>
        <textarea
          className="f-input"
          rows={6}
          value={cfgValue}
          onChange={(e) => setCfgValue(e.target.value)}
          style={{ fontFamily: 'monospace' }}
        />
        {cfgMsg && <div className="sr-desc" style={{ wordBreak: 'break-all' }}>{cfgMsg}</div>}
      </div>

      <div className="set-group">
        <div className="sg-title">Agent UI Widget 文档（readme/widget）</div>
        <div className="set-row">
          <div>
            <div className="sr-label">生成式 UI 模块说明</div>
            <div className="sr-desc">readme/widget：Agent 输出 widget 的可用模块与写法</div>
          </div>
          <div className="sr-control">
            <button
              className="btn small"
              onClick={async () => {
                const c = getGuiClient();
                if (!c) return;
                const res = await api.toolReadme(c, 'widget');
                if (!res.success) {
                  showToast(`读取文档失败：${res.error ?? '未知错误'}`);
                  return;
                }
                setReadme(String((res.data as Record<string, unknown> | undefined)?.text ?? ''));
              }}
            >
              加载文档
            </button>
          </div>
        </div>
        {readme && (
          <textarea
            className="f-input"
            rows={10}
            readOnly
            value={readme}
            style={{ fontFamily: 'monospace' }}
          />
        )}
      </div>
    </>
  );
}
