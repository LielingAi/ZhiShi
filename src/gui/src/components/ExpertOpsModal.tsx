import { useCallback, useEffect, useState } from 'react';
import type React from 'react';

import * as api from '../client/api';
import type { ExpertHistoryItem, ExpertSummary, ExpertValidationItem, ExpertValidationSummary } from '../client/api';
import { getSettingsClient, useGuiStore } from '../store/useGuiStore';

function fmtTime(ms?: number | null): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return String(ms);
  }
}

/** 2.4 专家治理模态：版本历史/回滚 + 验证记录/打分（expert/{history,rollback,validations,validate}）。 */
export function ExpertOpsModal({
  entry,
  onClose,
  onChanged,
}: {
  entry: ExpertSummary;
  onClose: () => void;
  onChanged: () => void;
}): React.JSX.Element {
  const showToast = useGuiStore((s) => s.showToast);
  const [history, setHistory] = useState<ExpertHistoryItem[]>([]);
  const [validations, setValidations] = useState<ExpertValidationItem[]>([]);
  const [summary, setSummary] = useState<ExpertValidationSummary | null>(null);
  const [taskId, setTaskId] = useState('');
  const [result, setResult] = useState<'pass' | 'fail'>('pass');
  const [note, setNote] = useState('');
  const [by, setBy] = useState(() => localStorage.getItem('zhishi.expert.reviewer') ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const reload = useCallback(async () => {
    const c = getSettingsClient();
    if (!c) return;
    const [h, v] = await Promise.all([
      api.expertHistory(c, entry.id).catch(() => ({ success: false as const })),
      api.expertValidations(c, entry.id).catch(() => ({ success: false as const })),
    ]);
    if (h.success) setHistory(h.data?.history ?? []);
    if (v.success) {
      setValidations(v.data?.validations ?? []);
      setSummary(v.data?.summary ?? null);
    }
  }, [entry.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const rollback = async (historyId?: number) => {
    const c = getSettingsClient();
    if (!c) return;
    setBusy(true);
    setErr('');
    try {
      const res = await api.expertRollback(c, { id: entry.id, ...(historyId ? { historyId } : {}) });
      if (!res.success) {
        setErr(res.error ?? '回滚失败');
        return;
      }
      showToast(`✓ 条目 #${entry.id} 已回滚${historyId ? `至版本 #${historyId}` : '到上一版本'}`);
      onChanged();
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const submitValidate = async () => {
    const c = getSettingsClient();
    if (!c) return;
    if (!taskId.trim()) {
      setErr('需要 taskId');
      return;
    }
    setBusy(true);
    setErr('');
    if (by.trim()) {
      try { localStorage.setItem('zhishi.expert.reviewer', by.trim()); } catch { /* ignore */ }
    }
    try {
      const res = await api.expertValidate(c, {
        id: entry.id,
        taskId: taskId.trim(),
        result,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(by.trim() ? { by: by.trim() } : {}),
      });
      if (!res.success) {
        setErr(res.error ?? '记录验证失败');
        return;
      }
      showToast(`✓ 已记录验证：${result}`);
      setTaskId('');
      setNote('');
      await reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div className="modal" style={{ width: 'min(640px, 94vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="m-head">
          <span className="m-title">
            专家治理 · <b className="m-env-name">#{entry.id}</b> {entry.title ?? ''}
          </span>
          <span className="m-sub">expert/history · expert/rollback · expert/validate</span>
          <button className="m-close" onClick={onClose}>✕</button>
        </div>
        <div className="m-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          <div className="sg-title" style={{ marginTop: 0 }}>
            验证账本（{summary ? `通过 ${summary.passed} · 失败 ${summary.failed} · 共 ${summary.total}` : '—'}）
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <input
              className="f-input"
              style={{ width: 140 }}
              placeholder="taskId"
              value={taskId}
              onChange={(e) => setTaskId(e.target.value)}
            />
            <select className="f-input" style={{ width: 90 }} value={result} onChange={(e) => setResult(e.target.value as 'pass' | 'fail')}>
              <option value="pass">pass</option>
              <option value="fail">fail</option>
            </select>
            <input
              className="f-input"
              style={{ width: 120 }}
              placeholder="验证人 by"
              value={by}
              onChange={(e) => setBy(e.target.value)}
            />
            <input
              className="f-input"
              style={{ flex: 1, minWidth: 140 }}
              placeholder="备注（可选）"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <button className="btn small primary" disabled={busy} onClick={() => void submitValidate()}>
              记录验证
            </button>
          </div>
          {validations.length === 0 && <div className="sr-desc">暂无验证记录</div>}
          {validations.map((v, i) => (
            <div className="set-row" key={v.id ?? i} style={{ padding: '4px 0' }}>
              <div>
                <div className="sr-label">
                  {v.result === 'pass' ? '✓ pass' : '✗ fail'} · {v.taskId ?? '—'}
                </div>
                <div className="sr-desc">
                  {fmtTime(v.at)} · {v.by ?? '—'}
                  {v.note ? ` · ${v.note}` : ''}
                </div>
              </div>
            </div>
          ))}

          <div className="sg-title" style={{ marginTop: 14 }}>
            版本历史（{history.length}）
            <button
              className="btn small"
              style={{ marginLeft: 8 }}
              disabled={busy || history.length === 0}
              onClick={() => void rollback()}
              title="回滚到最近一个历史版本"
            >
              回滚上一版
            </button>
          </div>
          {history.length === 0 && <div className="sr-desc">暂无历史快照</div>}
          {history.map((h) => (
            <div className="set-row" key={h.historyId} style={{ padding: '4px 0' }}>
              <div>
                <div className="sr-label">版本 #{h.historyId} · {String(h.snapshot?.title ?? '')}</div>
                <div className="sr-desc">
                  {fmtTime(h.replacedAt)} · {String(h.snapshot?.reviewer ?? '—')}
                </div>
              </div>
              <div className="sr-control">
                <button
                  className="btn small"
                  disabled={busy}
                  onClick={() => void rollback(h.historyId)}
                >
                  回滚到此版本
                </button>
              </div>
            </div>
          ))}
          {err && <div className="m-error">✗ {err}</div>}
          <div className="m-actions">
            <button className="btn" onClick={onClose}>关闭</button>
          </div>
        </div>
      </div>
    </div>
  );
}
