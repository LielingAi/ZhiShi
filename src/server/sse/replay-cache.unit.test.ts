/**
 * ReplayCache 单测：键构造、每键最后一份、可注入底层 Map（HMR 持久化）。
 */
import { describe, expect, it } from 'vitest';

import { ReplayCache } from './replay-cache';

describe('ReplayCache', () => {
  it('按 (event, 路由键) 各存一份，后写覆盖', () => {
    const cache = new ReplayCache();
    cache.set('chat:status', 'line-a', { sessionState: 'running' });
    cache.set('chat:status', undefined, { sessionState: 'idle' });
    cache.set('chat:status', 'line-a', { sessionState: 'idle' });

    const entries = [...cache.entries()];
    expect(cache.size).toBe(2);
    expect(entries).toContainEqual(['chat:status::line-a', { sessionState: 'idle' }]);
    expect(entries).toContainEqual(['chat:status::', { sessionState: 'idle' }]);
  });

  it('注入同一底层 Map → 两个实例共享缓存（globalThis 持久化语义）', () => {
    const map = new Map<string, unknown>();
    const a = new ReplayCache(map);
    const b = new ReplayCache(map);
    a.set('chat:status', 'x', { v: 1 });
    expect(b.size).toBe(1);
    expect([...b.entries()]).toContainEqual(['chat:status::x', { v: 1 }]);
  });

  it('clear 清空', () => {
    const cache = new ReplayCache();
    cache.set('chat:status', 'x', { v: 1 });
    cache.clear();
    expect(cache.size).toBe(0);
    expect([...cache.entries()]).toEqual([]);
  });
});
