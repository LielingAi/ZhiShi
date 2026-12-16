import { useCallback, useEffect, useState } from 'react';
import type React from 'react';

import * as api from '../client/api';
import type {
  AuthTokenInfo,
  ClaimItem,
  LineReconcileIssue,
  MemoryEntry,
  MemoryOverview,
  MemoryReminder,
  TrustLedger,
} from '../client/api';
import { getSettingsClient, useGuiStore } from '../store/useGuiStore';
import { StateHint } from './StateHint';

/** 2.4 治理页：线路对账 / 记忆与提醒 / 信任账本 / Claims / 权限令牌。 */
export function GovernanceTab(): React.JSX.Element {
  const showToast = useGuiStore((s) => s.showToast);
  const archiveSessionId = useGuiStore((s) => s.archiveSessionId);

  const [reconcile, setReconcile] = useState<{
    checkedWorkspaces: number;
    checkedLines: number;
    issues: LineReconcileIssue[];
  } | null>(null);
  const [reconcileBusy, setReconcileBusy] = useState(false);

  const [overview, setOverview] = useState<MemoryOverview | null>(null);
  const [reminders, setReminders] = useState<MemoryReminder[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<MemoryEntry[]>([]);
  const [memBusy, setMemBusy] = useState(false);

  const [ledger, setLedger] = useState<TrustLedger | null>(null);
  const [trustBusy, setTrustBusy] = useState(false);
  const [trustTaskId, setTrustTaskId] = useState('');
  const [trustTaskName, setTrustTaskName] = useState('');
  const [trustFrom, setTrustFrom] = useState('');
  const [trustTo, setTrustTo] = useState('');
  const [trustActor, setTrustActor] = useState<'user' | 'agent' | 'system'>('user');
  const [trustSource, setTrustSource] = useState('');
  const [trustImportJson, setTrustImportJson] = useState('');
  const [trustResetConfirm, setTrustResetConfirm] = useState(false);

  const [claimSessionId, setClaimSessionId] = useState(archiveSessionId ?? '');
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [claimBusy, setClaimBusy] = useState(false);

  const [authEnabled, setAuthEnabled] = useState(false);
  const [tokens, setTokens] = useState<AuthTokenInfo[]>([]);
  const [newTokenName, setNewTokenName] = useState('');
  const [newTokenRole, setNewTokenRole] = useState<'readonly' | 'operator' | 'reviewer'>('operator');
  const [freshSecret, setFreshSecret] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const loadMemory = useCallback(async () => {
    const c = getSettingsClient();
    if (!c) return;
    setMemBusy(true);
    try {
      const [o, r] = await Promise.all([
        api.memoryOverview(c).catch(() => ({ success: false as const })),
        api.memoryActiveReminders(c).catch(() => ({ success: false as const })),
      ]);
      if (o.success) setOverview(o.data ?? {});
      if (r.success) setReminders(r.data?.reminders ?? []);
    } finally {
      setMemBusy(false);
    }
  }, []);

  const loadTrust = useCallback(async () => {
    const c = getSettingsClient();
    if (!c) return;
    setTrustBusy(true);
    try {
      const r = await api.trustLedger(c, 50).catch(() => ({ success: false as const }));
      if (r.success) setLedger(r.data ?? {});
    } finally {
      setTrustBusy(false);
    }
  }, []);

  const loadAuth = useCallback(async () => {
    const c = getSettingsClient();
    if (!c) return;
    const r = await api.authList(c).catch(() => ({ success: false as const }));
    if (r.success) {
      setAuthEnabled(r.data?.enabled === true);
      setTokens(r.data?.tokens ?? []);
    }
  }, []);

  useEffect(() => {
    void loadMemory();
    void loadTrust();
    void loadAuth();
  }, [loadMemory, loadTrust, loadAuth]);

  const runReconcile = async () => {
    const c = getSettingsClient();
    if (!c) return;
    setReconcileBusy(true);
    try {
      const res = await api.lineReconcile(c);
      if (!res.success) {
        showToast(`对账失败：${res.error ?? '未知错误'}`);
        return;
      }
      setReconcile({
        checkedWorkspaces: res.data?.checkedWorkspaces ?? 0,
        checkedLines: res.data?.checkedLines ?? 0,
        issues: res.data?.issues ?? [],
      });
      showToast(`✓ 对账完成：${res.data?.checkedLines ?? 0} 条线，${res.data?.issues?.length ?? 0} 个问题`);
    } finally {
      setReconcileBusy(false);
    }
  };

  const runSearch = async () => {
    const c = getSettingsClient();
    if (!c) return;
    if (!searchQ.trim()) return;
    const res = await api.memorySearch(c, searchQ.trim(), 20);
    if (!res.success) {
      showToast(`记忆检索失败：${res.error ?? '未知错误'}`);
      return;
    }
    setSearchResults(res.data?.results ?? []);
  };

  const feedback = async (text: string, action: 'discuss' | 'dismiss') => {
    const c = getSettingsClient();
    if (!c) return;
    const res = await api.memoryReminderFeedback(c, { text, action });
    showToast(res.success ? '✓ 已反馈' : `反馈失败：${res.error ?? '未知错误'}`);
    if (res.success) void loadMemory();
  };

  const loadClaims = async () => {
    const c = getSettingsClient();
    if (!c) return;
    if (!claimSessionId.trim()) {
      showToast('先填 sessionId');
      return;
    }
    setClaimBusy(true);
    try {
      const res = await api.claimList(c, claimSessionId.trim());
      if (!res.success) {
        showToast(`Claims 读取失败：${res.error ?? '未知错误'}`);
        return;
      }
      setClaims(res.data?.claims ?? []);
    } finally {
      setClaimBusy(false);
    }
  };

  const forgetClaim = async (id: string) => {
    const c = getSettingsClient();
    if (!c) return;
    const res = await api.claimForget(c, claimSessionId.trim(), id);
    showToast(res.success ? `✓ 已遗忘 Claim ${id}` : `遗忘失败：${res.error ?? '未知错误'}`);
    if (res.success) void loadClaims();
  };

  const toggleAuth = async (enable: boolean) => {
    const c = getSettingsClient();
    if (!c) return;
    if (enable) {
      if (tokens.length === 0) {
        showToast('先创建至少一个 token 再启用鉴权（防锁死）');
        return;
      }
      if (!c.authToken) {
        showToast('启用鉴权前请先在「连接」页保存 token，否则当前 GUI 会立即 401');
        return;
      }
    }
    setAuthBusy(true);
    try {
      const res = enable ? await api.authEnable(c) : await api.authDisable(c);
      if (!res.success) {
        showToast(`鉴权切换失败：${res.error ?? '未知错误'}`);
        return;
      }
      showToast(enable ? '✓ 鉴权已启用' : '✓ 鉴权已关闭');
      await loadAuth();
    } finally {
      setAuthBusy(false);
    }
  };

  const addToken = async () => {
    const c = getSettingsClient();
    if (!c) return;
    if (!newTokenName.trim()) {
      showToast('先填令牌名称');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await api.authAdd(c, { name: newTokenName.trim(), role: newTokenRole });
      if (!res.success) {
        showToast(`创建令牌失败：${res.error ?? '未知错误'}`);
        return;
      }
      setFreshSecret(res.data?.secret ?? null);
      setNewTokenName('');
      showToast('✓ 令牌已创建——secret 仅显示一次，请立即保存');
      await loadAuth();
    } finally {
      setAuthBusy(false);
    }
  };

  const revokeToken = async (id: string) => {
    const c = getSettingsClient();
    if (!c) return;
    const res = await api.authRevoke(c, id);
    showToast(res.success ? `✓ 已吊销 ${id}` : `吊销失败：${res.error ?? '未知错误'}`);
    if (res.success) await loadAuth();
  };

  return (
    <>
      <div className="set-group">
        <div className="sg-title">线路对账（line/reconcile）</div>
        <div className="set-row">
          <div>
            <div className="sr-label">扫描 workspace 线归属与绑定一致性</div>
            <div className="sr-desc">启动自检同源逻辑；问题可据此修复或重绑</div>
          </div>
          <div className="sr-control">
            <button className="btn small primary" disabled={reconcileBusy} onClick={() => void runReconcile()}>
              {reconcileBusy ? '对账中…' : '开始对账'}
            </button>
          </div>
        </div>
        {reconcile && (
          <div className="sr-desc" style={{ padding: '4px 2px' }}>
            检查 workspace {reconcile.checkedWorkspaces} 个 · 线 {reconcile.checkedLines} 条 · 问题 {reconcile.issues.length} 个
            {reconcile.issues.map((iss, i) => (
              <div key={i}>
                · {iss.kind ?? 'issue'} {iss.detail ?? iss.message ?? JSON.stringify(iss)}
                {iss.workspace ? ` · workspace=${iss.workspace}` : ''}
                {iss.envKey ? ` · env=${iss.envKey}` : ''}
                {iss.lineId ? ` · line=${iss.lineId}` : ''}
                {(iss.sessionId ?? iss.lineId) ? ` · session=${iss.sessionId ?? iss.lineId}` : ''}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="set-group">
        <div className="sg-title">记忆与提醒（memory/*）</div>
        <div className="set-row">
          <div>
            <div className="sr-label">成长层一览</div>
            <div className="sr-desc">
              {overview
                ? `信任分 ${overview.trustScore ?? '—'} · 记忆 ${Object.entries(overview.counts ?? {}).map(([k, v]) => `${k}=${v}`).join(' ') || '—'}`
                : '尚未加载'}
            </div>
          </div>
          <div className="sr-control">
            <button className="btn small" disabled={memBusy} onClick={() => void loadMemory()}>刷新</button>
          </div>
        </div>
        {overview && (overview.userModel || overview.selfModel) && (
          <div className="sr-desc" style={{ padding: '2px 2px 8px' }}>
            {overview.userModel ? <div>用户模型：{overview.userModel}</div> : null}
            {overview.selfModel ? <div>自我模型：{overview.selfModel}</div> : null}
          </div>
        )}
        {overview?.recent && overview.recent.length > 0 && (
          <div className="sr-desc" style={{ padding: '2px 2px 8px' }}>
            最近记忆：
            {overview.recent.map((r, i) => (
              <div key={i}>· [{r.kind ?? '?'}] {r.content ?? ''}</div>
            ))}
          </div>
        )}
        <div className="set-row">
          <div style={{ display: 'flex', gap: 8, flex: 1 }}>
            <input
              className="f-input"
              placeholder="检索记忆内容（memory/search）"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void runSearch(); }}
            />
          </div>
          <div className="sr-control">
            <button className="btn small" onClick={() => void runSearch()}>检索</button>
          </div>
        </div>
        {searchResults.map((m, i) => (
          <div className="set-row" key={m.id ?? i} style={{ padding: '4px 0' }}>
            <div>
              <div className="sr-label">[{m.kind ?? '?'}] {m.content ?? ''}</div>
              <div className="sr-desc">{m.id !== undefined ? `#${m.id}` : ''}</div>
            </div>
          </div>
        ))}
        <div className="sg-title" style={{ marginTop: 10 }}>活跃提醒（{reminders.length}）</div>
        {reminders.length === 0 && <StateHint kind="empty" text="暂无活跃提醒" />}
        {reminders.map((r, i) => {
          const text = r.text ?? JSON.stringify(r);
          return (
            <div className="set-row" key={i}>
              <div>
                <div className="sr-label">{text}</div>
                {(r.kind || r.source || r.date || r.validUntil) && (
                  <div className="sr-desc">
                    {[
                      r.kind,
                      r.source ? `来源：${r.source}` : '',
                      r.date ? `日期：${r.date}` : '',
                      r.validUntil ? `有效至：${r.validUntil}` : '',
                    ].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
              <div className="sr-control">
                <button className="btn small" onClick={() => void feedback(text, 'discuss')}>捡起聊</button>
                <button className="btn small" onClick={() => void feedback(text, 'dismiss')}>划走</button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="set-group">
        <div className="sg-title">信任账本（trust/ledger）</div>
        <div className="set-row">
          <div>
            <div className="sr-label">信任分：{ledger?.score ?? '—'}</div>
            <div className="sr-desc">事件 {ledger?.events?.length ?? 0} 条</div>
          </div>
          <div className="sr-control">
            <button className="btn small" disabled={trustBusy} onClick={() => void loadTrust()}>刷新</button>
            {ledger?.suggestion && (
              <>
                <button
                  className="btn small primary"
                  onClick={async () => {
                    const c = getSettingsClient();
                    if (!c) return;
                    const res = await api.trustResolve(c, true);
                    showToast(res.success ? '✓ 已接受建议' : `失败：${res.error ?? '未知错误'}`);
                    if (res.success) void loadTrust();
                  }}
                >
                  接受建议
                </button>
                <button
                  className="btn small"
                  onClick={async () => {
                    const c = getSettingsClient();
                    if (!c) return;
                    const res = await api.trustResolve(c, false);
                    showToast(res.success ? '✓ 已拒绝建议' : `失败：${res.error ?? '未知错误'}`);
                    if (res.success) void loadTrust();
                  }}
                >
                  拒绝建议
                </button>
              </>
            )}
          </div>
        </div>
        {ledger?.suggestion && (
          <div className="sr-desc" style={{ padding: '2px 2px 8px', wordBreak: 'break-all' }}>
            建议：{JSON.stringify(ledger.suggestion)}
          </div>
        )}
        {(ledger?.events ?? []).slice(0, 10).map((ev, i) => (
          <div className="set-row" key={i} style={{ padding: '3px 0' }}>
            <div>
              <div className="sr-desc" style={{ wordBreak: 'break-all' }}>{JSON.stringify(ev)}</div>
            </div>
          </div>
        ))}
        <div className="sg-title" style={{ marginTop: 10 }}>记录信任迁移（trust/event）</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <input className="f-input" style={{ width: 110 }} placeholder="taskId" value={trustTaskId} onChange={(e) => setTrustTaskId(e.target.value)} />
          <input className="f-input" style={{ width: 110 }} placeholder="taskName" value={trustTaskName} onChange={(e) => setTrustTaskName(e.target.value)} />
          <input className="f-input" style={{ width: 90 }} placeholder="from" value={trustFrom} onChange={(e) => setTrustFrom(e.target.value)} />
          <input className="f-input" style={{ width: 90 }} placeholder="to" value={trustTo} onChange={(e) => setTrustTo(e.target.value)} />
          <select className="f-input" style={{ width: 90 }} value={trustActor} onChange={(e) => setTrustActor(e.target.value as 'user' | 'agent' | 'system')}>
            <option value="user">user</option>
            <option value="agent">agent</option>
            <option value="system">system</option>
          </select>
          <input className="f-input" style={{ width: 110 }} placeholder="source" value={trustSource} onChange={(e) => setTrustSource(e.target.value)} />
          <button
            className="btn small primary"
            onClick={async () => {
              const c = getSettingsClient();
              if (!c) return;
              if (!trustTaskId.trim() || !trustTaskName.trim() || !trustFrom.trim() || !trustTo.trim()) {
                showToast('taskId/taskName/from/to 必填');
                return;
              }
              const res = await api.trustEvent(c, {
                taskId: trustTaskId.trim(),
                taskName: trustTaskName.trim(),
                from: trustFrom.trim(),
                to: trustTo.trim(),
                actor: trustActor,
                ...(trustSource.trim() ? { source: trustSource.trim() } : {}),
              });
              showToast(res.success ? '✓ 信任事件已记录' : `失败：${res.error ?? '未知错误'}`);
              if (res.success) void loadTrust();
            }}
          >
            记录事件
          </button>
        </div>

        <div className="sg-title" style={{ marginTop: 10 }}>账本高危操作（trust/reset · trust/import · reviewer-only）</div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {trustResetConfirm ? (
            <>
              <button
                className="btn small danger"
                onClick={async () => {
                  const c = getSettingsClient();
                  if (!c) return;
                  const res = await api.trustReset(c);
                  showToast(res.success ? '✓ 信任账本已重置' : `重置失败：${res.error ?? '未知错误'}`);
                  setTrustResetConfirm(false);
                  if (res.success) void loadTrust();
                }}
              >
                确认重置账本
              </button>
              <button className="btn small" onClick={() => setTrustResetConfirm(false)}>取消</button>
            </>
          ) : (
            <button className="btn small danger" onClick={() => setTrustResetConfirm(true)}>重置账本…</button>
          )}
        </div>
        <div className="f-label">trust/import（粘贴 trust.json 缓冲内容）</div>
        <textarea className="f-input" rows={3} value={trustImportJson} onChange={(e) => setTrustImportJson(e.target.value)} placeholder='{"score":…,"events":[…]}' />
        <button
          className="btn small"
          style={{ marginTop: 4 }}
          onClick={async () => {
            const c = getSettingsClient();
            if (!c) return;
            let parsed: Record<string, unknown>;
            try {
              parsed = JSON.parse(trustImportJson) as Record<string, unknown>;
            } catch {
              showToast('JSON 解析失败');
              return;
            }
            const res = await api.trustImport(c, parsed);
            showToast(res.success ? '✓ 信任缓冲已导入' : `导入失败：${res.error ?? '未知错误'}`);
            if (res.success) {
              setTrustImportJson('');
              void loadTrust();
            }
          }}
        >
          导入缓冲
        </button>
      </div>

      <div className="set-group">
        <div className="sg-title">Claims（claim/list · claim/forget）</div>
        <div className="set-row">
          <div style={{ display: 'flex', gap: 8, flex: 1 }}>
            <input
              className="f-input"
              placeholder="sessionId（线 id）"
              value={claimSessionId}
              onChange={(e) => setClaimSessionId(e.target.value)}
            />
          </div>
          <div className="sr-control">
            <button className="btn small" disabled={claimBusy} onClick={() => void loadClaims()}>读取</button>
            <button
              className="btn small"
              title="claims/read——读取账本投影（缺省当前线）"
              disabled={claimBusy}
              onClick={async () => {
                const c = getSettingsClient();
                if (!c) return;
                setClaimBusy(true);
                try {
                  const res = await api.claimsRead(c, claimSessionId.trim() || undefined);
                  if (!res.success) {
                    showToast(`claims/read 失败：${res.error ?? '未知错误'}`);
                    return;
                  }
                  setClaims((res.data?.claims ?? []) as ClaimItem[]);
                } finally {
                  setClaimBusy(false);
                }
              }}
            >
              读当前线
            </button>
          </div>
        </div>
        {claims.length === 0 && <div className="sr-desc">暂无 Claim（或未读取）</div>}
        {claims.map((cl, i) => (
          <div className="set-row" key={cl.id ?? i}>
            <div>
              <div className="sr-label">{cl.text ?? JSON.stringify(cl)}</div>
              <div className="sr-desc">{cl.id ?? ''} · {cl.status ?? ''}</div>
            </div>
            <div className="sr-control">
              {cl.id && cl.status !== 'archived' && (
                <button className="btn small danger" onClick={() => void forgetClaim(cl.id!)}>遗忘</button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="set-group">
        <div className="sg-title">权限令牌（auth/* · reviewer-only）</div>
        <div className="set-row">
          <div>
            <div className="sr-label">鉴权状态：{authEnabled ? '已启用' : '已关闭（本机放行）'}</div>
            <div className="sr-desc">{tokens.length} 个 token</div>
          </div>
          <div className="sr-control">
            {authEnabled ? (
              <button className="btn small" disabled={authBusy} onClick={() => void toggleAuth(false)}>关闭鉴权</button>
            ) : (
              <button className="btn small primary" disabled={authBusy} onClick={() => void toggleAuth(true)}>启用鉴权</button>
            )}
          </div>
        </div>
        <div className="set-row">
          <div style={{ display: 'flex', gap: 8, flex: 1, flexWrap: 'wrap' }}>
            <input
              className="f-input"
              style={{ width: 150 }}
              placeholder="令牌名称"
              value={newTokenName}
              onChange={(e) => setNewTokenName(e.target.value)}
            />
            <select
              className="f-input"
              style={{ width: 110 }}
              value={newTokenRole}
              onChange={(e) => setNewTokenRole(e.target.value as 'readonly' | 'operator' | 'reviewer')}
            >
              <option value="readonly">readonly</option>
              <option value="operator">operator</option>
              <option value="reviewer">reviewer</option>
            </select>
          </div>
          <div className="sr-control">
            <button className="btn small primary" disabled={authBusy} onClick={() => void addToken()}>创建令牌</button>
          </div>
        </div>
        {freshSecret && (
          <div className="m-note" style={{ wordBreak: 'break-all' }}>
            secret（仅此一次）：<code>{freshSecret}</code>
            <button className="btn small" style={{ marginLeft: 8 }} onClick={() => setFreshSecret(null)}>我已保存</button>
          </div>
        )}
        {tokens.map((t) => (
          <div className="set-row" key={t.id}>
            <div>
              <div className="sr-label">{t.name} · {t.role}</div>
              <div className="sr-desc">{t.id} · 创建 {t.createdAt ?? '—'} · 最近使用 {t.lastUsedAt ?? '—'}</div>
            </div>
            <div className="sr-control">
              <button className="btn small danger" onClick={() => void revokeToken(t.id)}>吊销</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
