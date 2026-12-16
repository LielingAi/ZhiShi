/**
 * SSE 重放策略单测——锁住「带线订阅者只重放全局+本线」。
 * 这段逻辑此前内联在 sse.ts，出过「切环境后被旧线 status 覆盖 sessionId」的事故。
 */
import { describe, expect, it } from 'vitest';

import { cacheKeyFor, parseCacheKey, routingKeyOf, shouldDeliver, shouldReplayCached } from './routing';

describe('cacheKeyFor / parseCacheKey', () => {
  it('带路由键/全局（空后缀）的键构造', () => {
    expect(cacheKeyFor('chat:status', 'line-a')).toBe('chat:status::line-a');
    expect(cacheKeyFor('chat:status', undefined)).toBe('chat:status::');
  });

  it('解析与构造互逆', () => {
    for (const line of ['', 'line-a', 'env:zhishi-fuzz-abc']) {
      const key = cacheKeyFor('chat:status', line || undefined);
      expect(parseCacheKey(key)).toEqual({ event: 'chat:status', line });
    }
  });

  it('无分隔符的旧格式键按全局处理', () => {
    expect(parseCacheKey('weird-key')).toEqual({ event: 'weird-key', line: '' });
  });
});

describe('shouldReplayCached', () => {
  it('旧式全量订阅（line undefined）重放全部', () => {
    expect(shouldReplayCached(cacheKeyFor('chat:status', 'x'), undefined)).toBe(true);
    expect(shouldReplayCached(cacheKeyFor('chat:status', undefined), undefined)).toBe(true);
  });

  it('带线订阅者：全局 + 本线重放', () => {
    expect(shouldReplayCached(cacheKeyFor('chat:status', undefined), 'line-a')).toBe(true);
    expect(shouldReplayCached(cacheKeyFor('chat:status', 'line-a'), 'line-a')).toBe(true);
  });

  it('带线订阅者：别的线一律不重放', () => {
    expect(shouldReplayCached(cacheKeyFor('chat:status', 'line-b'), 'line-a')).toBe(false);
  });
});

describe('routingKeyOf', () => {
  it('显式 opts.line 优先于 payload.sessionId', () => {
    expect(routingKeyOf({ sessionId: 'from-payload' }, { line: 'from-opts' })).toBe('from-opts');
  });

  it('其次取 object payload 的 sessionId', () => {
    expect(routingKeyOf({ sessionId: 'sid' })).toBe('sid');
  });

  it('都没有 → undefined（全局事件）', () => {
    expect(routingKeyOf({})).toBeUndefined();
    expect(routingKeyOf('string')).toBeUndefined();
  });
});

describe('shouldDeliver', () => {
  const live = (line: string): boolean => line === 'ls-a' || line === 'ls-b';

  it('canReadLine 拒绝 → 一律不投递（含 headless fan-out）', () => {
    expect(shouldDeliver({ line: 'ls-a', canReadLine: () => false }, 'ls-a', live)).toBe(false);
  });

  it('旧式全量订阅（line undefined）→ 投递', () => {
    expect(shouldDeliver({}, 'ls-a', live)).toBe(true);
  });

  it('全局事件（无路由键）→ 投递', () => {
    expect(shouldDeliver({ line: 'ls-a' }, undefined, live)).toBe(true);
  });

  it('无 live 引擎的线 → 回退全局 fan-out', () => {
    expect(shouldDeliver({ line: 'ls-a' }, 'ghost', live)).toBe(true);
  });

  it('本线 live → 投递；别的 live 线 → 不投递', () => {
    expect(shouldDeliver({ line: 'ls-a' }, 'ls-a', live)).toBe(true);
    expect(shouldDeliver({ line: 'ls-a' }, 'ls-b', live)).toBe(false);
  });
});
