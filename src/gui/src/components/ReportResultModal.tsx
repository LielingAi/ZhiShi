import type React from 'react';

import { useGuiStore } from '../store/useGuiStore';
import { reportSummaryRows } from '../model/report';

/** 2.4 报告导出结果模态：展示结构化回执 + zip 下载入口。 */
export function ReportResultModal(): React.JSX.Element | null {
  const report = useGuiStore((s) => s.reportResult);
  const close = useGuiStore((s) => s.closeReportResult);
  if (!report) return null;
  const rows = reportSummaryRows(report.data);
  return (
    <div className="modal-backdrop open" onClick={close}>
      <div className="modal" style={{ width: 'min(560px, 92vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="m-head">
          <span className="m-title">报告导出完成</span>
          <span className="m-sub">report/export · 目录化 + zip 打包</span>
          <button className="m-close" onClick={close}>✕</button>
        </div>
        <div className="m-body">
          {rows.map((r) => (
            <div className="set-row" key={r.label} style={{ padding: '6px 0' }}>
              <div><div className="sr-label">{r.label}</div></div>
              <div className="sr-control">
                <span className="sr-status mono" style={{ wordBreak: 'break-all', textAlign: 'right' }}>{r.value}</span>
              </div>
            </div>
          ))}
          {report.data.findings && report.data.findings.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div className="sr-label" style={{ marginBottom: 4 }}>
                漏洞清单（{report.data.findings.length}）· 严重度分布：
                {(() => {
                  const counts = new Map<string, number>();
                  for (const f of report.data.findings!) {
                    const k = f.severity ?? '未评定';
                    counts.set(k, (counts.get(k) ?? 0) + 1);
                  }
                  return [...counts.entries()].map(([k, v]) => `${k}×${v}`).join(' · ');
                })()}
              </div>
              {report.data.findings.map((f) => (
                <div className="set-row" key={f.id} style={{ padding: '4px 0' }}>
                  <div>
                    <div className="sr-label">
                      <span className="mono">{f.id}</span> {f.title}
                    </div>
                    <div className="sr-desc">
                      {f.severity ?? '未评定'}
                      {typeof f.cvss === 'number' ? ` · CVSS ${f.cvss.toFixed(1)}` : ''}
                      {' · '}{f.status} · 证据 {f.evidenceCount}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {report.downloadUrl && (
            <div className="m-note">
              <a className="btn primary" href={report.downloadUrl} target="_blank" rel="noreferrer" download>
                下载 report.zip
              </a>
            </div>
          )}
          <div className="m-actions">
            <button className="btn primary" onClick={close}>完成</button>
          </div>
        </div>
      </div>
    </div>
  );
}
