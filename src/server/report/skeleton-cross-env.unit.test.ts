/**
 * I1 红色用例：报告必须只收“当前环境”的事件。
 *
 * 现状 buildReportSkeleton 不按 env 过滤（research_events 还没有 env 字段），
 * 同一 workspace 下 env-a / env-b 的事件会一起进报告。期望：显式带 envId 的
 * 事件只保留当前 env；没有 envId 的历史事件按兼容保留。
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

type EventWithEnv = ResearchEvent & { envId?: string };

const EVENTS: EventWithEnv[] = [
  {
    id: 1, ts: 1, workspace: WS, taskKind: 'pentest', outcome: 'success',
    summary: 'ENV-A-FACT', envId: 'env-a',
  },
  {
    id: 2, ts: 2, workspace: WS, taskKind: 'pentest', outcome: 'success',
    summary: 'ENV-B-SECRET', envId: 'env-b',
  },
];

describe('I1 report: 按 env 过滤事件', () => {
  it('当前 env 的事件进入报告，其他 env 的事件不进入', () => {
    const skeleton = buildReportSkeleton({
      workspace: WS,
      envId: 'env-a',
      now: NOW,
      transcript: TRANSCRIPT,
      events: EVENTS,
    });

    const all = JSON.stringify({ events: skeleton.events, sections: skeleton.sections });
    expect(all).toContain('ENV-A-FACT');
    expect(all).not.toContain('ENV-B-SECRET');
  });
});
