import { describe, expect, it } from 'vitest';

import { reportDownloadUrl, reportSummaryRows } from './report';

describe('2.4 report result view model', () => {
  it('downloadUrl：拼 /report/download/:id，token 走 query 兜底，空 id 返回 undefined', () => {
    expect(reportDownloadUrl('http://127.0.0.1:4317/', 'rep-1')).toBe(
      'http://127.0.0.1:4317/report/download/rep-1',
    );
    expect(reportDownloadUrl('http://127.0.0.1:4317', 'rep 1', 'zst_abc')).toBe(
      'http://127.0.0.1:4317/report/download/rep%201?token=zst_abc',
    );
    expect(reportDownloadUrl('http://127.0.0.1:4317', undefined, 'tok')).toBeUndefined();
    expect(reportDownloadUrl('http://127.0.0.1:4317', '  ', 'tok')).toBeUndefined();
  });

  it('summaryRows：结构化回执字段按需展示', () => {
    const rows = reportSummaryRows({
      findingCount: 3,
      evidenceCount: 7,
      reportDir: 'C:/reports/x',
      archivePath: 'C:/reports/x/report.zip',
      artifactHash: 'a'.repeat(64),
      degraded: ['evidence-copy'],
    });
    expect(rows.map((r) => r.label)).toEqual(['结论', '证据', '报告目录', '压缩包', '产物哈希', '降级项']);
    expect(rows.find((r) => r.label === '结论')?.value).toBe('3 条');
    expect(reportSummaryRows({})).toEqual([]);
  });
});
