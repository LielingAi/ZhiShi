/**
 * Regression: 失败事件即使带 bug_class 也不能被报告当成「确认发现」。
 *
 * 现状 `findingsFacts` 只过滤 bugClass !== undefined，不看 outcome，
 * 于是 outcome=fail 的尝试也会进报告「发现」节。期望：只有 success 事件可成发现。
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

function ev(
  partial: Partial<ResearchEvent> &
    Pick<ResearchEvent, 'id' | 'ts' | 'taskKind' | 'outcome' | 'summary'>,
): ResearchEvent {
  return { workspace: WS, ...partial };
}

describe('buildReportSkeleton: 失败事件不是发现', () => {
  it('outcome=fail 的 bug_class 事件不得进入 findings 事实', () => {
    const skeleton = buildReportSkeleton({
      workspace: WS,
      envId: 'pwn-vm',
      now: NOW,
      transcript: TRANSCRIPT,
      events: [
        ev({
          id: 1,
          ts: 1,
          taskKind: 'pentest',
          outcome: 'success',
          bugClass: 'sql-injection',
          summary: '确认 SQL 注入',
        }),
        ev({
          id: 2,
          ts: 2,
          taskKind: 'pentest',
          outcome: 'fail',
          bugClass: 'xss',
          summary: '尝试 XSS 但未复现',
        }),
      ],
    });

    const findings = skeleton.sections.find((s) => s.key === 'findings');
    const facts = (findings?.facts ?? []).join('\n');

    expect(facts).toContain('sql-injection');
    expect(facts).not.toContain('xss');
  });
});
