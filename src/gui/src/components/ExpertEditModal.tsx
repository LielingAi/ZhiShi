import { useEffect, useState } from 'react';
import type React from 'react';

import * as api from '../client/api';
import { getGuiClient, useGuiStore } from '../store/useGuiStore';
import { RESEARCH_TASK_KINDS } from '../../../shared/research-kinds';

const DOMAINS = RESEARCH_TASK_KINDS;

/** 专家条目编辑（expert/update）或晋升落库（expert/add · provenance=promoted）。 */
export function ExpertEditModal({
  entryId,
  prefill,
  onClose,
  onDone,
}: {
  entryId?: number;
  prefill?: Record<string, unknown>;
  onClose: () => void;
  onDone: () => void;
}): React.JSX.Element {
  const showToast = useGuiStore((s) => s.showToast);
  const [domain, setDomain] = useState(String(prefill?.domain ?? RESEARCH_TASK_KINDS[0]));
  const [kind, setKind] = useState(String(prefill?.kind ?? 'technique'));
  const [title, setTitle] = useState(String(prefill?.title ?? ''));
  const [applicability, setApplicability] = useState(String(prefill?.applicability ?? ''));
  const [content, setContent] = useState(String(prefill?.content ?? ''));
  const [criteria, setCriteria] = useState(String(prefill?.criteria ?? ''));
  const [tags, setTags] = useState(
    Array.isArray(prefill?.tags) ? (prefill.tags as unknown[]).join(', ') : String(prefill?.tags ?? ''),
  );
  const [reviewer, setReviewer] = useState(
    String(prefill?.reviewer ?? localStorage.getItem('zhishi.expert.reviewer') ?? ''),
  );
  const [enabled, setEnabled] = useState(prefill?.enabled !== false);
  const [sourceEventId] = useState<number | undefined>(
    prefill?.sourceEventId !== undefined && Number.isFinite(Number(prefill.sourceEventId))
      ? Number(prefill.sourceEventId)
      : undefined,
  );
  const [loading, setLoading] = useState(entryId !== undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (entryId === undefined || prefill) return;
    const c = getGuiClient();
    if (!c) return;
    void (async () => {
      const res = await api.expertShow(c, entryId);
      setLoading(false);
      if (!res.success || !res.data?.entry) {
        setErr(res.error ?? '读取条目失败');
        return;
      }
      const e = res.data.entry;
      setDomain(String(e.domain ?? RESEARCH_TASK_KINDS[0]));
      setKind(String(e.kind ?? 'technique'));
      setTitle(String(e.title ?? ''));
      setApplicability(String(e.applicability ?? ''));
      setContent(String(e.content ?? ''));
      setCriteria(String(e.criteria ?? ''));
      setTags(Array.isArray(e.tags) ? (e.tags as unknown[]).join(', ') : String(e.tags ?? ''));
      setReviewer(String(e.reviewer ?? reviewer));
      setEnabled(e.enabled !== false);
    })();
    // 仅 entryId 变化时重载；reviewer 仅作默认值，不随输入触发重载。
  }, [entryId]);

  const save = async () => {
    const c = getGuiClient();
    if (!c) return;
    if (!reviewer.trim()) {
      setErr('审定人 reviewer 必填');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      localStorage.setItem('zhishi.expert.reviewer', reviewer.trim());
    } catch { /* ignore */ }
    const fields = {
      domain,
      kind,
      title: title.trim(),
      applicability,
      content,
      criteria,
      tags,
      reviewer: reviewer.trim(),
    };
    try {
      const res =
        entryId !== undefined
          ? await api.expertUpdate(c, { id: entryId, ...fields, enabled })
          : await api.expertAdd(c, {
              ...fields,
              provenance: sourceEventId ? 'promoted' : 'user',
              ...(sourceEventId ? { sourceEventId } : {}),
            });
      if (!res.success) {
        setErr(res.error ?? '保存失败');
        return;
      }
      showToast(entryId !== undefined ? `✓ 条目 #${entryId} 已更新` : '✓ 专家条目已入库');
      onDone();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div className="modal" style={{ width: 'min(760px, 95vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="m-head">
          <span className="m-title">
            {entryId !== undefined ? `编辑专家条目 #${entryId}` : sourceEventId ? '晋升研究事件为专家知识' : '新增专家条目'}
          </span>
          <span className="m-sub">{entryId !== undefined ? 'expert/update' : 'expert/add'}</span>
          <button className="m-close" onClick={onClose}>✕</button>
        </div>
        <div className="m-body" style={{ maxHeight: '74vh', overflowY: 'auto' }}>
          {loading ? (
            <div className="sr-desc">读取条目…</div>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 8 }}>
                <div style={{ flex: 1 }}>
                  <div className="f-label">domain</div>
                  <select className="f-input" value={domain} onChange={(e) => setDomain(e.target.value)}>
                    {!(DOMAINS as readonly string[]).includes(domain) && <option value={domain}>{domain}</option>}
                    {DOMAINS.map((d) => <option value={d} key={d}>{d}</option>)}
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <div className="f-label">kind</div>
                  <select className="f-input" value={kind} onChange={(e) => setKind(e.target.value)}>
                    <option value="technique">technique</option>
                    <option value="idea">idea</option>
                    <option value="sop">sop</option>
                  </select>
                </div>
                {entryId !== undefined && (
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 20 }}>
                    <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
                    启用
                  </label>
                )}
              </div>
              <div className="f-label">title</div>
              <input className="f-input" value={title} onChange={(e) => setTitle(e.target.value)} />
              <div className="f-label">applicability（适用条件）</div>
              <input className="f-input" value={applicability} onChange={(e) => setApplicability(e.target.value)} />
              <div className="f-label">content（经验正文，Markdown）</div>
              <textarea className="f-input" rows={7} value={content} onChange={(e) => setContent(e.target.value)} />
              <div className="f-label">criteria（判据）</div>
              <textarea className="f-input" rows={3} value={criteria} onChange={(e) => setCriteria(e.target.value)} />
              <div style={{ display: 'flex', gap: 8 }}>
                <div style={{ flex: 1 }}>
                  <div className="f-label">tags（逗号分隔）</div>
                  <input className="f-input" value={tags} onChange={(e) => setTags(e.target.value)} />
                </div>
                <div style={{ flex: 1 }}>
                  <div className="f-label">reviewer（审定人 *）</div>
                  <input className="f-input" value={reviewer} onChange={(e) => setReviewer(e.target.value)} />
                </div>
              </div>
              {sourceEventId && (
                <div className="m-note">来源：research_events #{sourceEventId}（provenance=promoted）</div>
              )}
              {err && <div className="m-error">✗ {err}</div>}
              <div className="m-actions">
                <button className="btn" onClick={onClose}>取消</button>
                <button className="btn primary" disabled={busy} onClick={() => void save()}>
                  {busy ? '保存中…' : '保存'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
