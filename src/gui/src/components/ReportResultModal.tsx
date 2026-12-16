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
