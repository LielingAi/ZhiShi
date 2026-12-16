/**
 * SSE 路由 / 重放策略（纯函数，无模块级状态）。
 *
 * 从 `sse.ts` 抽出，目的：
 *  - 让「事件该发给谁」「缓存该不该重放」成为可直接单测的纯逻辑；
 *  - 「线是否 live」由调用方显式传入探针，而不是在策略里闭包读模块全局。
 *
 * `lineLiveProbe` 的注入/复位仍由 `sse.ts` 负责（底层模块不能反向 import
 * chat-engine，会形成环）。
 */

export type LineLiveProbe = (line: string) => boolean;

export interface SseClientRouting {
  /** 本客户端订阅的 loop 线；undefined = 旧式全量订阅。 */
  line?: string;
  /** 本客户端 actor 对该线是否有读权限（缺省 = 全员可达的旧语义）。 */
  canReadLine?: (line: string) => boolean;
}

/** 事件的路由键：显式 {line} 优先，其次 object payload 的 sessionId。 */
export function routingKeyOf(data: unknown, opts?: { line?: string }): string | undefined {
  if (opts?.line) return opts.line;
  if (data && typeof data === 'object') {
    const sid = (data as { sessionId?: unknown }).sessionId;
    if (typeof sid === 'string' && sid) return sid;
  }
  return undefined;
}

/** 本事件是否送达某客户端（按线分流判定）。 */
export function shouldDeliver(
  client: SseClientRouting,
  routingKey: string | undefined,
  isLineLive: LineLiveProbe,
): boolean {
  if (routingKey !== undefined && client.canReadLine && !client.canReadLine(routingKey)) {
    return false;
  }
  if (client.line === undefined) return true; // 旧式全量订阅
  if (routingKey === undefined) return true; // 全局事件
  if (!isLineLive(routingKey)) return true; // 无 live 引擎的线 = 全局（headless/已回收）
  return client.line === routingKey;
}

/** last-value 缓存键：`${event}::${路由键}`（无路由键 = 空后缀 = 全局）。 */
export function cacheKeyFor(event: string, routingKey: string | undefined): string {
  return `${event}::${routingKey ?? ''}`;
}

export interface ParsedCacheKey {
  event: string;
  line: string;
}

export function parseCacheKey(cacheKey: string): ParsedCacheKey {
  const sep = cacheKey.indexOf('::');
  if (sep < 0) return { event: cacheKey, line: '' };
  return { event: cacheKey.slice(0, sep), line: cacheKey.slice(sep + 2) };
}

/**
 * 带线订阅者只重放「全局(空后缀) + 本线」。别的线（无论是否有 live 引擎）一律
 * 不重放——否则刚切到新线的订阅者会被旧线残留的 `{sessionId}` 覆盖。
 * 旧式全量订阅（subscribedLine undefined）重放全部。
 */
export function shouldReplayCached(cacheKey: string, subscribedLine: string | undefined): boolean {
  if (subscribedLine === undefined) return true;
  const { line } = parseCacheKey(cacheKey);
  return line === '' || line === subscribedLine;
}
