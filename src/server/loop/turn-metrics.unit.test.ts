import { afterEach, describe, expect, it, vi } from 'vitest';

import { emitTurnMetrics } from './turn-metrics';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('I0 turn metrics', () => {
  it('输出一条 [perf] trace=turn，并带 prompt 分段字段', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});

    emitTurnMetrics({
      turnId: 'ls-i0',
      scenario: 'security',
      envId: 'env-a',
      providerId: 'p',
      modelId: 'm',
      status: 'ok',
      durationMs: 12.3,
      historyMessages: 4,
      newMessages: 2,
      toolCalls: 3,
      promptChars: 100,
      assembleMs: 0.5,
      historyLoadMs: 0.1,
      compacted: false,
      emptyTurn: false,
      continued: false,
      hitOutputLimit: false,
      domain: 'binary',
      usage: { input: 10, output: 5, cacheRead: 2, cacheWrite: 1 },
      sections: [
        { name: 'base', chars: 30 },
        { name: 'archive', chars: 42 },
      ],
    });

    const line = spy.mock.calls.map((c) => String(c[0])).join('\n');
    expect(line).toContain('[perf]');
    expect(line).toContain('trace=turn');
    expect(line).toContain('detail.promptChars=100');
    expect(line).toContain('detail.section.base=30');
    expect(line).toContain('detail.section.archive=42');
    expect(line).toContain('detail.usageInput=10');
  });
});
