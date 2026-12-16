/**
 * I1：报告交付包含任务状态——验证结论、下一步约束、任务状态负证据。
 */
import { describe, expect, it } from 'vitest';

import type { TaskState } from '../loop/task-state';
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
  { id: 1, ts: 1, workspace: WS, taskKind: 'pentest', outcome: 'success', bugClass: 'sql-injection', summary: '确认 SQL 注入' },
];

const TASK_STATE: TaskState = {
  lineId: 'line-1',
  envId: 'env-a',
  goal: '复现上传路径穿越',
  criteria: ['输出 flag{…}'],
  constraints: [],
  negativeEvidence: [
    { attempt: 'declare_completion: 条件一达成', reason: '证据不足', at: 1 },
  ],
  nextConstraints: ['双写绕过 WAF'],
  verificationState: 'failed',
  version: 1,
  updatedAt: 1,
};

describe('I1 report: 任务状态交付', () => {
  it('remaining_work 含验证结论与下一步；negative_evidence 含任务状态负证据', () => {
    const skeleton = buildReportSkeleton({
      workspace: WS,
      envId: 'env-a',
      now: NOW,
      transcript: TRANSCRIPT,
      events: EVENTS,
      taskState: TASK_STATE,
    });

    const remaining = skeleton.sections.find((s) => s.key === 'remaining_work');
    expect(remaining).toBeDefined();
    const remainingFacts = (remaining?.facts ?? []).join('\n');
    expect(remainingFacts).toContain('验证：验证失败');
    expect(remainingFacts).toContain('下一步：双写绕过 WAF');

    const negative = skeleton.sections.find((s) => s.key === 'negative_evidence');
    expect((negative?.facts ?? []).join('\n')).toContain('任务状态：');
    expect((negative?.facts ?? []).join('\n')).toContain('证据不足');
  });
});
