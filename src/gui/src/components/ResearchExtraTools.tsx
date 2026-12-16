import { useCallback, useEffect, useState } from 'react';
import type React from 'react';

import * as api from '../client/api';
import { getGuiClient, useGuiStore } from '../store/useGuiStore';
import { RESEARCH_BUG_CLASSES, RESEARCH_OUTCOMES, RESEARCH_TASK_KINDS } from '../../../shared/research-kinds';

const OUTCOMES = RESEARCH_OUTCOMES;
const BUG_CLASSES = ['', ...RESEARCH_BUG_CLASSES] as const;

/** 研究记录扩展：蒸馏摘要、手动蒸馏、域包自检、手工记录。 */
export function ResearchExtraTools({ onLogged }: { onLogged: () => void }): React.JSX.Element {
  const showToast = useGuiStore((s) => s.showToast);
  const workspace = useGuiStore((s) => s.workspace);
  const [distilled, setDistilled] = useState<Record<string, unknown> | null>(null);
  const [distillBusy, setDistillBusy] = useState(false);
  const [arc, setArc] = useState<'all' | 'cognitive' | 'research'>('all');
  const [ws, setWs] = useState(workspace ?? '');
  const [domainBusy, setDomainBusy] = useState(false);
  const [domainResult, setDomainResult] = useState<unknown>(null);

  const [taskKind, setTaskKind] = useState<string>(RESEARCH_TASK_KINDS[0]);
  const [outcome, setOutcome] = useState<(typeof OUTCOMES)[number]>('success');
  const [bugClass, setBugClass] = useState('');
  const [summary, setSummary] = useState('');
  const [trajectoryRef, setTrajectoryRef] = useState('');
  const [logBusy, setLogBusy] = useState(false);

  const loadDistilled = useCallback(async () => {
    const c = getGuiClient();
    if (!c) return;
    const res = await api.researchDistilled(c).catch(() => ({ success: false as const }));
    if (res.success) setDistilled(res.data?.distilled ?? {});
  }, []);

  useEffect(() => {
    void loadDistilled();
  }, [loadDistilled]);

  useEffect(() => {
    if (!ws && workspace) setWs(workspace);
  }, [workspace, ws]);

  const runDistill = async () => {
    const c = getGuiClient();
    if (!c) return;
    if (!ws.trim()) {
      showToast('先填 workspacePath');
      return;
    }
    setDistillBusy(true);
    try {
      const res = await api.distillRun(c, { arc, workspacePath: ws.trim() });
      if (!res.success) {
        showToast(`蒸馏失败：${res.error ?? '未知错误'}`);
        return;
      }
      showToast(`✓ 蒸馏完成（${arc}）`);
      await loadDistilled();
    } finally {
      setDistillBusy(false);
    }
  };

  const runDomainCheck = async () => {
    const c = getGuiClient();
    if (!c) return;
    setDomainBusy(true);
    try {
      const res = await api.domainCheck(c);
      if (!res.success) {
        showToast(`域包自检失败：${res.error ?? '未知错误'}`);
        return;
      }
      setDomainResult(res.data ?? {});
      const checks = res.data?.checks ?? [];
      const bad = checks.filter((c2) => c2.ok === false).length;
      showToast(`域包自检完成：${checks.length} 个域，${bad} 个有问题`);
    } finally {
      setDomainBusy(false);
    }
  };

  const logEvent = async () => {
    const c = getGuiClient();
    if (!c) return;
    if (!summary.trim()) {
      showToast('summary 必填');
      return;
    }
    setLogBusy(true);
    try {
      const res = await api.researchLog(c, {
        workspace: ws.trim(),
        taskKind,
        outcome,
        summary: summary.trim(),
        ...(bugClass ? { bugClass } : {}),
        ...(trajectoryRef.trim() ? { trajectoryRef: trajectoryRef.trim() } : {}),
      });
      if (!res.success) {
        showToast(`记录失败：${res.error ?? '未知错误'}`);
        return;
      }
      showToast('✓ 研究事件已记录');
      setSummary('');
      setTrajectoryRef('');
      onLogged();
    } finally {
      setLogBusy(false);
    }
  };

  return (
    <>
      <div className="set-group">
        <div className="sg-title">蒸馏与研究自检（research/distilled · distill/run · domain/check）</div>
        <div className="set-row">
          <div>
            <div className="sr-label">安全蒸馏摘要</div>
            <div className="sr-desc">{distilled ? `${Object.keys(distilled).length} 个字段` : '尚未加载'}</div>
          </div>
          <div className="sr-control">
            <button className="btn small" onClick={() => void loadDistilled()}>刷新摘要</button>
          </div>
        </div>
        {distilled && (
          <div className="m-note" style={{ maxHeight: 120, overflowY: 'auto', wordBreak: 'break-all' }}>
            {JSON.stringify(distilled).slice(0, 800)}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          <input className="f-input" style={{ flex: 1, minWidth: 160 }} placeholder="workspacePath（蒸馏归属）" value={ws} onChange={(e) => setWs(e.target.value)} />
          <select className="f-input" style={{ width: 110 }} value={arc} onChange={(e) => setArc(e.target.value as 'all' | 'cognitive' | 'research')}>
            <option value="all">all</option>
            <option value="cognitive">cognitive</option>
            <option value="research">research</option>
          </select>
          <button className="btn small primary" disabled={distillBusy} onClick={() => void runDistill()}>
            {distillBusy ? '蒸馏中…' : '手动蒸馏'}
          </button>
        </div>
        <div className="set-row" style={{ marginTop: 6 }}>
          <div>
            <div className="sr-label">域包自检（domain/check）</div>
            <div className="sr-desc">校验域清单、引用与配方工具漂移</div>
          </div>
          <div className="sr-control">
            <button className="btn small" disabled={domainBusy} onClick={() => void runDomainCheck()}>
              {domainBusy ? '自检中…' : '运行自检'}
            </button>
          </div>
        </div>
        {domainResult !== null && (
          <div className="m-note" style={{ maxHeight: 160, overflowY: 'auto', wordBreak: 'break-all' }}>
            {JSON.stringify(domainResult).slice(0, 1200)}
          </div>
        )}
      </div>

      <div className="set-group">
        <div className="sg-title">手工记录研究事件（research/log）</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select className="f-input" style={{ width: 120 }} value={taskKind} onChange={(e) => setTaskKind(e.target.value)}>
            {RESEARCH_TASK_KINDS.map((k) => (
              <option value={k} key={k}>{k}</option>
            ))}
          </select>
          <select className="f-input" style={{ width: 100 }} value={outcome} onChange={(e) => setOutcome(e.target.value as (typeof OUTCOMES)[number])}>
            {OUTCOMES.map((o) => <option value={o} key={o}>{o}</option>)}
          </select>
          <select className="f-input" style={{ width: 150 }} value={bugClass} onChange={(e) => setBugClass(e.target.value)}>
            {BUG_CLASSES.map((b) => <option value={b} key={b}>{b || '（无 bugClass）'}</option>)}
          </select>
          <input className="f-input" style={{ flex: 1, minWidth: 140 }} placeholder="trajectoryRef（可选）" value={trajectoryRef} onChange={(e) => setTrajectoryRef(e.target.value)} />
        </div>
        <div className="f-label">summary *</div>
        <textarea className="f-input" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
        <div style={{ marginTop: 6 }}>
          <button className="btn small primary" disabled={logBusy} onClick={() => void logEvent()}>
            {logBusy ? '记录中…' : '记录研究事件'}
          </button>
        </div>
      </div>
    </>
  );
}
