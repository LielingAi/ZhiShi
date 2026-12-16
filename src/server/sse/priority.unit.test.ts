/**
 * SSE 优先级（W4 抽出）：注册事件按表；未注册 fail-closed 到 critical。
 */
import { describe, expect, it } from 'vitest';

import { resolvePriority, SSE_EVENT_PRIORITIES } from './priority';

describe('SSE priority', () => {
  it('注册事件 → 表中的优先级', () => {
    expect(resolvePriority('chat:message-chunk')).toBe('coalescible');
    expect(resolvePriority('chat:message-complete')).toBe('critical');
    expect(resolvePriority('chat:log')).toBe('droppable');
  });

  it('未注册事件 → critical（fail closed，不静默丢结构事件）', () => {
    expect(resolvePriority('test:unregistered-event')).toBe('critical');
  });

  it('表内值只允许三档', () => {
    for (const v of Object.values(SSE_EVENT_PRIORITIES)) {
      expect(['critical', 'coalescible', 'droppable']).toContain(v);
    }
  });
});
