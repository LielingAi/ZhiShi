/**
 * SSE last-value 缓存存储。
 *
 * 只负责“每个 (event, 路由键) 保留最后一份 payload”，键构造走 `routing.ts`
 * 的 `cacheKeyFor`；“该不该重放”走 `shouldReplayCached`。两者分开后，sse.ts
 * 只做接线（广播时写、订阅时读）。
 *
 * 底层 Map 可注入：sse.ts 用它维持 globalThis 上的跨 HMR/重载持久化。
 */
import { cacheKeyFor } from './routing';

export class ReplayCache {
  constructor(private readonly map: Map<string, unknown> = new Map()) {}

  /** 写一份最新状态（键 = `${event}::${路由键}`）。 */
  set(event: string, routingKey: string | undefined, data: unknown): void {
    this.map.set(cacheKeyFor(event, routingKey), data);
  }

  /** 缓存条目数。 */
  get size(): number {
    return this.map.size;
  }

  /** 遍历 `[cacheKey, payload]`（重放用）。 */
  entries(): IterableIterator<[string, unknown]> {
    return this.map.entries();
  }

  clear(): void {
    this.map.clear();
  }
}
