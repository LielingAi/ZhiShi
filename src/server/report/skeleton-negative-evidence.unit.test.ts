/**
 * I1 红色用例：失败/未达成的尝试必须作为“负证据”出现在报告里。
 *
 * 我们已经修过“失败事件不能当发现”，但这不等于失败被丢弃：安全交付需要
 * “已排除路径/负证据”一节（MopMonk 的核心观点——失败是资产）。
 */
import { describe, expect, it } from 'vitest';

import type { LoopTranscript } from '../loop/transcript';
import type { ResearchEvent } from 'zhishi-memory-core/store';
import { buildReportSkeleton } from './skeleton';

const WS = 'E:/work/target';
const NOW = new Date(2026, 7, 21, 10, 30).getTime();

const TRANSCRIPT: LoopTranscript = {
  loopSessionId: 'line-1',
  entries: [],
  truncated: false,
  totalMessages: 0,
  meta: null,
};

const EVENTS: ResearchEvent[] = [
  {
    id: 1, ts: 1, workspace: WS, taskKind: 'pentest', outcome: 'success',
    bugClass: 'sql-injection', summary: '确认 SQL 注入',
  },
  {
    id: 2, ts: 2, workspace: WS, taskKind: 'pentest', outcome: 'fail',
    summary: 'NEGATIVE-FAIL-SUMMARY：/upload 的路径穿越被 WAF 拦截',
  },
];

describe('I1 report: 负证据节', () => {
  it('fail 事件进入 negative_evidence 节', () => {
    const skeleton = buildReportSkeleton({
      workspace: WS,
      envId: 'env-a',
      now: NOW,
      transcript: TRANSCRIPT,
      events: EVENTS,
    });

    const neg = skeleton.sections.find((s) => s.key === 'negative_evidence');
    expect(neg).toBeDefined();
    expect((neg?.facts ?? []).join('\n')).toContain('NEGATIVE-FAIL-SUMMARY');
  });
});
