/**
 * 正门（V4-S4 决策①④ → S4.1 全幅启动台）：EnvSidebar 完全退出常驻 chrome
 * 后的唯一环境管理面。组件本体（三组分组/准入闸/⋯菜单/镜像行/新建/设置）
 * 继续零改动——外壳 + 布局 CSS 解决版面饱满度（WREN 真机反馈：居中窄列
 * 留白太多）：
 *
 *   横幅带：品牌 + 大标题 + 环境计数/日期 + 主按钮「＋新建环境」+
 *           「→ 进入工作区」（有环境时）
 *   台账条：2.0-M1——同名重复登记发现（fuzz 双条目这类历史脏账）→
 *           每组给「合并」入口（type-name 确认后走 environment/merge，
 *           只摘登记不删底层实体）
 *   中部：  EnvSidebar 原样挂载——.eb-scroll 在 gate 上下文被改写成
 *           响应式网格（auto-fit minmax 340px），每组一张横铺卡片
 *   底部：  操作提示条（照实际入口写）+ EnvSidebar 自带底栏（新建/设置）
 */

import { useEffect, useState } from 'react';
import type React from 'react';

import { useGuiStore } from '../store/useGuiStore';
import { findNameDuplicates, type NameDupGroup } from '../model/envs';
import { EnvSidebar } from './EnvSidebar';
import { Icon } from './Icon';

/** 横幅右侧的本地时钟（M-D HH:MM，1s tick——与工作区 menubar 时钟同族）。 */
function GateClock(): React.JSX.Element {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <span className="gate-meta" title="环境总数 · 本地时间">
      {now.getMonth() + 1}-{now.getDate()} {pad(now.getHours())}:{pad(now.getMinutes())}
    </span>
  );
}

/** 合并确认目标（type-name 确认后执行）。 */
interface MergeTarget {
  group: NameDupGroup;
  keepId: string;
  dropId: string;
}

/** 同名台账条 + 合并确认（2.0-M1 P5a）。合并是摘登记级破坏动作——
 *  沿用环境删除的 type-name 确认纪律（D14 家族），不做一键静默合并。 */
function GateDups(): React.JSX.Element | null {
  const envs = useGuiStore((s) => s.envs);
  const running = useGuiStore((s) => s.running);
  const mergeEnv = useGuiStore((s) => s.mergeEnv);
  const [target, setTarget] = useState<MergeTarget | null>(null);
  const [typed, setTyped] = useState('');

  // ps 行 id 与登记条目 id 同口径（psRowMatchesEntry 的前提），直接取运行 id 集。
  const dups = findNameDuplicates(envs, running.map((r) => r.id));
  if (dups.length === 0) return null;

  const confirm = async () => {
    if (!target || typed.trim() !== target.group.name) return;
    await mergeEnv(target.keepId, target.dropId);
    setTarget(null);
    setTyped('');
  };

  return (
    <div className="gate-dups">
      <div className="gate-dups-head">
        发现 {dups.length} 组同名环境（历史重复登记）——合并会保留一条，把另一条关联的线转过来，
        并移除其登记；<b>不会删除容器 / VM</b>
      </div>
      {dups.map((g) => (
        <div className="gate-dup-group" key={g.name}>
          <span className="gate-dup-name">{g.name}</span>
          <span className="gate-dup-members">
            {g.members.map((m) => (
              <code key={m.id} className={m.id === g.suggestKeepId ? 'gate-dup-keep' : ''}>
                {m.id}
              </code>
            ))}
          </span>
          <button
            className="btn small"
            onClick={() =>
              setTarget({
                group: g,
                keepId: g.suggestKeepId,
                dropId: g.members.find((m) => m.id !== g.suggestKeepId)!.id,
              })
            }
          >
            合并 → 保留 {g.suggestKeepId}
          </button>
        </div>
      ))}

      {target && (
        <div className="modal-backdrop open gate-merge-backdrop">
          <div className="modal gate-merge-modal">
            <div className="m-head">
              <span className="m-title">合并同名环境</span>
              <span className="m-sub">只合并登记，不影响容器 / VM</span>
              <button className="m-close" onClick={() => { setTarget(null); setTyped(''); }}>✕</button>
            </div>
            <div className="m-body">
              <div className="m-note" style={{ marginBottom: 10 }}>
                保留 <code>{target.keepId}</code>；把 <code>{target.dropId}</code> 关联的线转给
                保留条目，然后移除它的登记。容器 / VM 本体不受影响。
              </div>
              <div className="f-label">确认环境名「{target.group.name}」</div>
              <input
                className="f-input"
                autoFocus
                placeholder="输入环境名以确认"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void confirm();
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setTarget(null);
                    setTyped('');
                  }
                }}
              />
              <div className="m-actions">
                <button
                  className="btn"
                  onClick={() => {
                    setTarget(null);
                    setTyped('');
                  }}
                >
                  取消
                </button>
                <button
                  className="btn danger"
                  disabled={typed.trim() !== target.group.name}
                  onClick={() => void confirm()}
                >
                  合并
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 2.0-M1 僵尸清理（P5c）：横幅「清理」入口 → 候选勾选模态。
 *  候选由服务端 prune/list 保守筛选（已停止+零使用痕迹+非占用+探活排除），
 *  这里只做"人勾选 + 明确确认"（D14：破坏动作的最后仲裁在人）。 */
function GatePrune(): React.JSX.Element {
  const fetchPruneCandidates = useGuiStore((s) => s.fetchPruneCandidates);
  const applyPrune = useGuiStore((s) => s.applyPrune);
  const [open, setOpen] = useState(false);
  const [candidates, setCandidates] = useState<import('../client/api').PruneCandidate[] | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const showModal = async () => {
    setOpen(true);
    setTyped('');
    setChecked(new Set());
    setCandidates(null);
    const list = await fetchPruneCandidates();
    setCandidates(list);
  };

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const confirm = async () => {
    if (typed.trim() !== 'prune' || checked.size === 0 || busy) return;
    setBusy(true);
    await applyPrune([...checked]);
    setBusy(false);
    setOpen(false);
  };

  return (
    <>
      <button className="btn small" title="清理闲置环境（已停止且无使用记录）" onClick={() => void showModal()}>
        <Icon name="trash" /> 清理
      </button>
      {open && (
        <div className="modal-backdrop open gate-merge-backdrop">
          <div className="modal gate-merge-modal">
            <div className="m-head">
              <span className="m-title">清理闲置环境</span>
              <span className="m-sub">仅列出已停止且无使用记录的环境</span>
              <button className="m-close" onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="m-body">
              <div className="m-note" style={{ marginBottom: 10 }}>
                只会列出<b>已停止、无活跃任务且未被任何线使用</b>的环境；无法探活的环境不会列出。
                删除后不可恢复，请勾选并输入 prune 确认。
              </div>
              {candidates === null && <div className="m-note">正在查找可清理的环境…</div>}
              {candidates !== null && candidates.length === 0 && (
                <div className="m-note">没有可清理的闲置环境。</div>
              )}
              {candidates !== null && candidates.length > 0 && (
                <div className="gate-prune-list">
                  {candidates.map((c) => (
                    <label className="gate-prune-row" key={c.id}>
                      <input type="checkbox" checked={checked.has(c.id)} onChange={() => toggle(c.id)} />
                      <code>{c.id}</code>
                      <span className="gate-prune-meta">
                        {c.kind}
                        {c.detail ? ` · ${c.detail}` : ''} · {c.reason}
                      </span>
                    </label>
                  ))}
                </div>
              )}
              <div className="f-label" style={{ marginTop: 10 }}>输入 prune 确认删除已选环境</div>
              <input
                className="f-input"
                autoFocus
                placeholder="输入 prune 确认删除已选环境"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void confirm();
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setOpen(false);
                  }
                }}
              />
              <div className="m-actions">
                <button className="btn" onClick={() => setOpen(false)}>
                  取消
                </button>
                <button
                  className="btn danger"
                  disabled={typed.trim() !== 'prune' || checked.size === 0 || busy}
                  onClick={() => void confirm()}
                >
                  删除已选（{checked.size}）
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function GatePage(): React.JSX.Element {
  const currentEnvKey = useGuiStore((s) => s.currentEnvKey);
  const envs = useGuiStore((s) => s.envs);
  const envCount = envs.length;
  const currentEnvLabel = currentEnvKey
    ? currentEnvKey === 'local'
      ? '本机'
      : envs.find((e) => e.id === currentEnvKey)?.name?.trim() || currentEnvKey
    : '';
  const setPage = useGuiStore((s) => s.setPage);
  const openNewEnv = useGuiStore((s) => s.openNewEnv);

  return (
    <div className="gate-wrap">
      <header className="gate-banner">
        <div className="gate-brand">
          <span className="gate-logo">◣ zhishi</span>
          <span className="gate-heading">选择工作环境</span>
          <span className="gate-sub">
            研究只发生在环境内。选一个环境进入工作区；中途切换按 Ctrl+K。
          </span>
        </div>
        <div className="gate-banner-right">
          <span className="gate-meta">环境 {envCount} ·</span>
          <GateClock />
          {currentEnvKey && (
            <button
              className="btn small gate-enter"
              title="返回当前环境的工作区（Esc 也可以返回）"
              onClick={() => setPage('chat')}
            >
              → 进入工作区（{currentEnvLabel}）
            </button>
          )}
          {/* 正门第一动作：新建环境——主按钮放在横幅带右侧（底栏的同名
              入口组件自带，两处不算重复：底栏是列表收尾，横幅是着陆第一动作）。 */}
          <button className="btn primary" onClick={() => openNewEnv()}>
            <Icon name="plus" /> 新建环境
          </button>
          <GatePrune />
        </div>
      </header>
      <GateDups />
      <div className="gate-col">
        <EnvSidebar />
      </div>
      <footer className="gate-foot">
        <span>点击环境进入工作区；行尾 ⋯ 可启动、停止、重建、重置、补齐、查看详情或删除</span>
        <span>Ctrl+K 输入 use 切换环境 · /gate 打开正门 · Esc 返回</span>
      </footer>
    </div>
  );
}
