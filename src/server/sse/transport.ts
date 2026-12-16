/**
 * SSE transport：优先级之后的下游——chunk 合并 + 大 payload 外溢 + 时序尾链。
 *
 * 从 `sse.ts` 抽出（W4）：
 *  - `deps.emitImmediate` 由 `sse.ts` 注入（真正写客户端/日志/缓存/投递）；
 *  - 本模块只管“何时合并、何时外溢、外溢在飞时如何保序”，不持客户端。
 */
export interface SseTransportDeps {
  emitImmediate(event: string, data: unknown, opts?: { line?: string }): void;
}

export interface SseTransport {
  broadcast(event: string, data: unknown, opts?: { line?: string }): void;
}

export function createSseTransport(deps: SseTransportDeps): SseTransport {
  const CHUNK_COALESCE_MS = 40;
  // P3b:缓冲键 = `${event}::${路由键}`——两条线的 token 流绝不进同一个
  // 合并窗(串线即丢字);entry 记回 event/line 供 flush 时分流。
  const chunkBuffers = new Map<
    string,
    { event: string; line?: string; merged: string; timer: ReturnType<typeof setTimeout> }
  >();

  // Events that don't carry ordering semantics with the text stream and must
  // NOT cause a pending-chunk buffer drain. `chat:log` fires from inside the
  // text-delta handler on verbose providers; treating it as a flush boundary
  // would defeat coalescing entirely under heavy logging. Anything else
  // (tool-use-start, message-complete, permission prompts, …) must still
  // flush so the consumer's strict ordering invariants hold.
  const NON_FLUSHING_EVENTS = new Set<string>(['chat:log']);

  const SPILL_INLINE_MAX_BYTES = 256 * 1024;

  /** spill 串行尾链。不重置为 resolved 初值以外的状态——resolved 链上的 then
   *  只是一次微任务，换来「spill 在飞时后续事件绝不抢跑」的时序保证。 */
  let spillTail: Promise<void> = Promise.resolve();
  /** 在飞的 spill 数（>0 时普通事件排到尾链后广播）。 */
  let spillInFlight = 0;

  function flushCoalescedChunk(key: string): void {
    const entry = chunkBuffers.get(key);
    if (!entry) return;
    chunkBuffers.delete(key);
    clearTimeout(entry.timer);
    dispatchWithSpillGuard(entry.event, entry.merged, entry.line ? { line: entry.line } : undefined);
  }

  function flushAllCoalesced(): void {
    if (chunkBuffers.size === 0) return;
    // Copy keys — flushCoalescedChunk deletes entries as it runs.
    const keys = Array.from(chunkBuffers.keys());
    for (const k of keys) flushCoalescedChunk(k);
  }

  function enqueueBehindSpillTail(step: () => void | Promise<void>): void {
    spillTail = spillTail.then(step, step);
  }

  function measurePayloadBytes(data: unknown): number {
    if (typeof data === 'string') {
      return Buffer.byteLength(data, 'utf-8');
    }
    try {
      return Buffer.byteLength(JSON.stringify(data), 'utf-8');
    } catch {
      // 不可序列化 → formatSse 的 safeJsonStringify 会发错误占位，按内联放行。
      return 0;
    }
  }

  function dispatchWithSpillGuard(event: string, data: unknown, opts?: { line?: string }): void {
    const sizeBytes = measurePayloadBytes(data);
    if (sizeBytes > SPILL_INLINE_MAX_BYTES) {
      spillInFlight++;
      enqueueBehindSpillTail(async () => {
        try {
          // 动态 import：spill 是冷路径，不为它把 large-value-store 拉进
          // 静态依赖图（sse 被 logger 等底层模块引用）。
          const { maybeSpill } = await import('../utils/large-value-store');
          const json = typeof data === 'string' ? data : JSON.stringify(data);
          const spilled = await maybeSpill(json, {
            mimetype: 'application/json',
            inlineMaxBytes: SPILL_INLINE_MAX_BYTES,
          });
          if ('inline' in spilled) {
            // 防御分支：按字节数已超阈值，maybeSpill 恒走落盘；此分支不可达。
            deps.emitImmediate(event, data, opts);
          } else {
            console.warn(
              `[sse] 大 payload 外溢 event=${event} sizeBytes=${spilled.sizeBytes} → ref=${spilled.id}（全文走 GET /refs/${spilled.id}）`,
            );
            deps.emitImmediate(event, spilled, opts);
          }
        } catch (err) {
          // fail closed：外溢失败绝不回退内联（红线即防此刻的 MB 级泛洪）——
          // 改发小型错误占位，日志留证。
          console.warn(
            `[sse] 大 payload 外溢失败 event=${event} sizeBytes=${sizeBytes}:`,
            err instanceof Error ? err.message : String(err),
          );
          deps.emitImmediate(event, { error: 'large_payload_spill_failed', sizeBytes }, opts);
        } finally {
          spillInFlight--;
        }
      });
      return;
    }
    if (spillInFlight > 0) {
      // spill 在飞——排到串行尾链之后广播，保住事件时序。
      enqueueBehindSpillTail(() => deps.emitImmediate(event, data, opts));
      return;
    }
    deps.emitImmediate(event, data, opts);
  }

  function broadcast(event: string, data: unknown, opts?: { line?: string }): void {
    if (event === 'chat:message-chunk' && typeof data === 'string') {
      const bufferKey = `${event}::${opts?.line ?? ''}`;
      let entry = chunkBuffers.get(bufferKey);
      if (!entry) {
        entry = {
          event,
          ...(opts?.line ? { line: opts.line } : {}),
          merged: data,
          timer: setTimeout(() => flushCoalescedChunk(bufferKey), CHUNK_COALESCE_MS),
        };
        chunkBuffers.set(bufferKey, entry);
      } else {
        entry.merged += data;
      }
      return;
    }
    // Every non-coalesced event flushes pending chunk buffers first so that
    // a tool-use-start or message-complete never lands before the text delta
    // that preceded it — except for events declared non-ordering above, which
    // pass through without disturbing the in-flight coalesce window.
    if (chunkBuffers.size > 0 && !NON_FLUSHING_EVENTS.has(event)) {
      flushAllCoalesced();
    }
    dispatchWithSpillGuard(event, data, opts);
  }

  return { broadcast };
}
