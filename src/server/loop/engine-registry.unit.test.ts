/**
 * EngineRegistry（W4 抽出）单测：用假引擎验证注册表可独立于 ChatEngine 测试。
 */
import { describe, expect, it } from 'vitest';

import { EngineRegistry, type EngineHandle } from './engine-registry';

function fakeEngine(id: string, overrides: Partial<EngineHandle> = {}): EngineHandle & {
  marked: number;
  initForLineArgs: Array<[string, string]>;
} {
  const engine = {
    marked: 0,
    initForLineArgs: [] as Array<[string, string]>,
    getPiSessionId: () => id,
    markUsed: () => { engine.marked += 1; },
    initForLine: (dir: string, loopId: string) => { engine.initForLineArgs.push([dir, loopId]); },
    initPiChatEngine: async () => {},
    getPiAgentState: () => ({ sessionState: 'idle' }),
    getPiQueueStatus: () => [],
    isEngineBusy: () => false,
    idleMs: () => 0,
    resolveLoopEngine: () => 'pi' as const,
    isPiEngine: () => true,
    ...overrides,
  };
  return engine;
}

describe('EngineRegistry', () => {
  it('getOrCreate 缓存并按需 markUsed；getActive 跟随 activeLine 指针', () => {
    const created: Array<ReturnType<typeof fakeEngine>> = [];
    const registry = new EngineRegistry(() => {
      const e = fakeEngine(`auto-${created.length}`);
      created.push(e);
      return e;
    });

    const a = registry.getOrCreate('line-a');
    const again = registry.getOrCreate('line-a');
    expect(again).toBe(a);
    expect((a as ReturnType<typeof fakeEngine>).marked).toBe(2);
    expect(created.length).toBe(2); // 构造器 boot + line-a 各构造一次

    registry.setActiveLine('local', 'line-a');
    expect(registry.getActive()).toBe(a);
    expect(registry.hasLive('line-a')).toBe(true);
    expect(registry.liveState('line-a')).toEqual({ sessionState: 'idle', queue: [] });
    expect(registry.getLive('nope')).toBeUndefined();
  });

  it('sync 在本线 sessionId 变化时重挂键', () => {
    let id = 'old-id';
    const engine = fakeEngine('old-id', { getPiSessionId: () => id });
    const registry = new EngineRegistry(() => engine);
    // 构造器已用 old-id 注册 bootEngine
    expect(registry.hasLive('old-id')).toBe(true);
    id = 'new-id';
    registry.sync(engine);
    expect(registry.hasLive('old-id')).toBe(false);
    expect(registry.hasLive('new-id')).toBe(true);
  });

  it('sweep 回收闲置引擎，跳过 busy', () => {
    const prev = process.env.ZHISHI_ENGINE_IDLE_EVICT_MINUTES;
    process.env.ZHISHI_ENGINE_IDLE_EVICT_MINUTES = '1';
    try {
      const idle = fakeEngine('idle-line', { idleMs: () => 10 * 60_000 });
      const busy = fakeEngine('busy-line', { idleMs: () => 10 * 60_000, isEngineBusy: () => true });
      let n = 0;
      const registry = new EngineRegistry(() => (n++ === 0 ? idle : busy));
      // 构造器用 idle 作 boot；再登记 busy
      registry.getOrCreate('busy-line'); // 创建新引擎 → 第二次工厂调用返回 busy（id 不符键，但 sweep 看 idleMs/busy）
      expect(registry.sweep(Date.now())).toContain('idle-line');
      expect(registry.hasLive('idle-line')).toBe(false);
      expect(registry.hasLive('busy-line')).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.ZHISHI_ENGINE_IDLE_EVICT_MINUTES;
      else process.env.ZHISHI_ENGINE_IDLE_EVICT_MINUTES = prev;
    }
  });

  it('controlLine：显式优先，缺省取当前线', () => {
    const registry = new EngineRegistry(() => fakeEngine('boot'));
    registry.setActiveLine('local', 'boot');
    expect(registry.controlLine('explicit')).toBe('explicit');
    expect(registry.controlLine(undefined)).toBe('boot');
    expect(registry.controlLineGate('boot')).toBeNull();
    expect(registry.controlLineGate('')).toBeNull();
  });

  it('resetForTests 清空指针与 agentDir', () => {
    const registry = new EngineRegistry(() => fakeEngine(`e-${Math.random()}`));
    registry.setActiveLine('local', 'x');
    registry.resetForTests();
    expect(registry.agentDir).toBe('');
  });
});
