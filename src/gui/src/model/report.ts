import type { ReportExportData } from '../client/api';

export interface ReportResultView {
  data: ReportExportData;
  downloadUrl?: string;
}

/** 报告 zip 下载地址（/report/download/:id；远端 token 走 query 兜底，与服务端 gate 同口径）。 */
export function reportDownloadUrl(
  base: string,
  downloadId: string | undefined,
  token?: string,
): string | undefined {
  const id = downloadId?.trim();
  if (!id) return undefined;
  const root = base.replace(/\/+$/, '');
  const t = token?.trim();
  return `${root}/report/download/${encodeURIComponent(id)}${t ? `?token=${encodeURIComponent(t)}` : ''}`;
}

/** 报告导出回执结构化行（供结果模态展示；空字段省略）。 */
export function reportSummaryRows(data: ReportExportData): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];
  if (typeof data.findingCount === 'number') rows.push({ label: '结论', value: `${data.findingCount} 条` });
  if (typeof data.evidenceCount === 'number') rows.push({ label: '证据', value: `${data.evidenceCount} 条` });
  if (data.reportDir) rows.push({ label: '报告目录', value: data.reportDir });
  if (data.archivePath) rows.push({ label: '压缩包', value: data.archivePath });
  if (data.artifactHash) rows.push({ label: '产物哈希', value: data.artifactHash });
  if (data.degraded && data.degraded.length > 0) {
    rows.push({ label: '降级项', value: data.degraded.join('、') });
  }
  return rows;
}
