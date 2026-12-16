import { routingKeyOf, shouldDeliver } from './sse/routing';
import { ReplayCache } from './sse/replay-cache';
import { createSseTransport } from './sse/transport';
import {
  flushStreamingLogsForBoundary,
  recordStreamingLog,
  summarizePayload,
} from './sse/format';
import { createSseConnection, type SseClient, type SseMetrics } from './sse/connection';
export type { SseClient, SseMetrics } from './sse/connection';

// ──────────────────────────────────────────────────────────────────────────
// 1.8.7 P3b 按线分流（双线制 + 多引擎）：
//
// broadcast(event, payload, { line }) 第三参是**路由元数据通道**——payload
// 形状钉死的事件（chat:message-chunk/error/stopped 的 string|null payload、
// 决策事件族）靠它分流，payload 逐字节不动。路由键取值序：
//   1. opts.line（显式元数据）；
//   2. object payload 的 additive sessionId（P3a 已挂）；
//   都没有 → 全局事件，fan-out 全体（genuinely global 的 compat 语义）。
//
// 分流只针对「有 live 引擎的线」：引擎注册表经 __setLineLiveProbe 挂探针
// （sse 是底层模块，不能反向 import chat-engine——环）。探针判定非 live
// （headless cron/auto-run 线、已被空闲回收的线）→ 回退全局 fan-out——
// 本机单引擎语义与 1.8.6 逐字节相同（没有人订阅 headless 线，它们的事件
// 今天就是全员可达的）。
// ──────────────────────────────────────────────────────────────────────────

/** 按线分流探针：某线是否有 live 引擎（chat-engine 注册表注入）。缺省
 *  恒 false = 一切全局（未挂探针的环境——sse 单测——保持旧 fan-out）。 */
let lineLiveProbe: (line: string) => boolean = () => false;

/** 注入/复位按线分流探针（chat-engine 模块加载时注入注册表视角）。 */
export function __setLineLiveProbe(probe: ((line: string) => boolean) | null): void {
  lineLiveProbe = probe ?? (() => false);
}

// ──────────────────────────────────────────────────────────────────────────
// Pattern 2 §2.3.2 — Priority-aware SSE backpressure.
//
// The historical client.send() called controller.enqueue() unconditionally;
// when the WebKit/Tauri downstream stalled (slow renderer, paused tab, frozen
// proxy), Node's ReadableStreamDefaultController would hold every pending
// chunk in memory forever. A long streaming session against a paused tab
// would OOM the sidecar.
//
// Three priority tiers:
//   - 'critical'    → must reach the client even under pressure (errors,
//                     completions, init events). Wait briefly, then enqueue
//                     anyway and emit a slow-client warning. NEVER dropped.
//   - 'coalescible' → chunk-style deltas and latest-wins snapshots. When the
//                     queue is over the high-water mark, same-type queued
//                     entries collapse — but HOW they collapse depends on the
//                     payload semantics: incremental text
//                     (`chat:message-chunk`) is MERGED (string append —
//                     replacing would silently drop never-delivered text),
//                     while latest-wins state snapshots (`chat:context-usage`
//                     etc.) are REPLACED by the newest entry.
//   - 'droppable'   → telemetry, logs. Drop silently and bump a counter.
//
// Per-client bounded queue (`MAX_QUEUE_PER_CLIENT`) is a hard ceiling — once
// the queue is full of critical entries, further critical entries still go
// in (we'd rather burn memory than drop a completion event), but the slow
// client is logged so operators can spot the wedge.
// ──────────────────────────────────────────────────────────────────────────

// W4：优先级表/解析移到 sse/priority.ts；re-export 保持既有引用面。
export { SSE_EVENT_PRIORITIES } from './sse/priority';
export type { SseEventPriority } from './sse/priority';


const SSE_METRICS_KEY = '__zhishi_sse_metrics__';
const sseMetrics: SseMetrics =
  ((globalThis as Record<string, unknown>)[SSE_METRICS_KEY] as SseMetrics) ??
  ((globalThis as Record<string, unknown>)[SSE_METRICS_KEY] = {
    dropped: {},
    slowConsumerEnqueue: 0,
    coalesceReplace: 0,
  } as SseMetrics);

export function getSseMetrics(): Readonly<SseMetrics> {
  // Shallow copy — exported for /api/admin diagnostics. The dropped table is
  // a fresh object so callers can JSON.stringify without holding a live ref.
  return {
    dropped: { ...sseMetrics.dropped },
    slowConsumerEnqueue: sseMetrics.slowConsumerEnqueue,
    coalesceReplace: sseMetrics.coalesceReplace,
  };
}

function bumpDropped(event: string): void {
  sseMetrics.dropped[event] = (sseMetrics.dropped[event] ?? 0) + 1;
}

// 🔧 Fix: Use globalThis to ensure single clients Set even if module is loaded twice
// (Per ChatGPT's suggestion to prevent module double-loading issues)
const CLIENTS_KEY = '__zhishi_sse_clients__';
// SSE_INSTANCE_ID lives in sse-instance.ts (a leaf module) to break the
// static cycle with logger.ts. Re-exported here so existing callers that
// import it from './sse' keep working.
export { SSE_INSTANCE_ID } from './sse-instance';

const clients: Set<SseClient> =
  (globalThis as Record<string, unknown>)[CLIENTS_KEY] as Set<SseClient> ??
  ((globalThis as Record<string, unknown>)[CLIENTS_KEY] = new Set<SseClient>());


// ── Last-Value Cache ──
// Events whose latest value is cached and replayed to newly connected clients.
// Solves the "late joiner" problem: when a Tab connects to a session already in progress
// (e.g., IM Bot mid-flight), it immediately receives the current session state instead
// of showing idle until the next live event arrives.
// Only cache chat:status — chat:system-init is already replayed inline by the /chat/stream
// handler (index.ts), so caching it here would cause duplicate delivery that poisons
// isStreamingRef in the frontend.
// P3b:缓存键 = `${event}::${路由键}`——chat:status 是按线状态,各线各存一份;
// 重放按订阅线过滤(见 createSseClient 的 replay 段)。
const CACHED_EVENTS = new Set(['chat:status']);
const LAST_VALUE_CACHE_KEY = '__zhishi_sse_lvc__';
function globalReplayMap(): Map<string, unknown> {
  const g = globalThis as Record<string, unknown>;
  const existing = g[LAST_VALUE_CACHE_KEY] as Map<string, unknown> | undefined;
  if (existing) return existing;
  const created = new Map<string, unknown>();
  g[LAST_VALUE_CACHE_KEY] = created;
  return created;
}
const replayCache = new ReplayCache(globalReplayMap());

// High-frequency streaming events — aggregate console.log to reduce unified log noise.
// These events fire per-token/per-delta and produce thousands of lines with little diagnostic value.
const AGGREGATED_EVENTS = new Set([
  'chat:message-chunk', 'chat:thinking-chunk',
]);

const SILENT_EVENTS = new Set(['chat:log']);

// Time-window coalescing for high-frequency streaming deltas.
//
// Background: each SDK token emits a `chat:message-chunk` (string delta) at
// ~60Hz. With N concurrent sidecars (one per Tab) all streaming at once, the
// Rust sse_proxy fires N × 60 = 300+ Tauri `emit()` calls per second — every
// one of them round-trips JSON through the single WebKit IPC channel. On macOS
// that thread is the same one running the React renderer, so the backlog
// materializes as UI jank in every tab simultaneously.
//
// Solution: buffer consecutive `chat:message-chunk` string deltas in a 40ms
// window per process, then flush as a single concatenated chunk. 40ms ≈ 25fps,
// far above the ~15fps threshold below which streaming text feels choppy, and
// it cuts IPC traffic by ~58% in the steady state. Any non-chunk event
// (tool-use-start, message-complete, permission prompts, …) flushes the
// pending buffer first to keep strict event ordering.
//
// Only `chat:message-chunk` is coalesced. `chat:thinking-chunk` carries
// `{index, delta}` payloads where different index values can't legally merge,
// and its frequency is lower to begin with. Keeping the rule narrow avoids
// semantic surprises.
function broadcastImmediate(event: string, data: unknown, opts?: { line?: string }): void {
  if (AGGREGATED_EVENTS.has(event)) {
    recordStreamingLog(event, data);
  } else {
    flushStreamingLogsForBoundary(event);
  }
  if (!SILENT_EVENTS.has(event) && !AGGREGATED_EVENTS.has(event)) {
    console.log(`[sse] ${event} -> ${summarizePayload(event, data)}`);
  }
  // P3b 按线分流:路由键 = 显式 {line} ?? payload.sessionId;只对有 live
  // 引擎的线过滤(无引擎 = 全局,headless 线语义不变)。
  const routingKey = routingKeyOf(data, opts);
  // Update last-value cache for stateful events（键带路由后缀,各线各一份）
  if (CACHED_EVENTS.has(event)) {
    replayCache.set(event, routingKey, data);
  }
  for (const client of clients) {
    if (!shouldDeliver(client, routingKey, lineLiveProbe)) continue;
    client.send(event, data);
  }
}

// W4：chunk 合并 / 大 payload 外溢 / 时序尾链已抽到 sse/transport.ts；
// 这里注入“立即发送”实现并保留 broadcast 门面。
const transport = createSseTransport({ emitImmediate: broadcastImmediate });

export function broadcast(event: string, data: unknown, opts?: { line?: string }): void {
  transport.broadcast(event, data, opts);
}

// ──────────────────────────────────────────────────────────────────────────
// 1.5.4 ① refs 大值外溢（CLAUDE.md 红线：>256KB payload 不直接进 SSE/IPC JSON）。
//
// broadcast 出口统一过 spill 闸：payload JSON 超过阈值时经 maybeSpill 落盘
// （~/.zhishi/refs/<id>），线上改发 {kind:'ref', id, preview, ...} 占位引用，
// 全量体由消费端走 GET /refs/:id 取回。
//
// 消费端（1.6.3 debt #2 已接）：GUI 在 store SSE 循环识别 {kind:'ref'}——
// 先落占位行保序，异步 GET /refs/:id 取回全文后按原事件名原位归约（model/ref.ts
// + useGuiStore::handleRefPayload）；CLI 侧 printResult 深扫响应打取回指引 +
// `zhishi refs get <id>` 按需取回（src/cli/ref.ts）。
//
// spill 是异步落盘；SSE 消费端是结构化状态机（tool-result 必须先于
// message-complete 等），故 spill 在飞期间到达的后续事件经 spillTail 串行
// 尾链排队，保住严格时序。
// ──────────────────────────────────────────────────────────────────────────
/**
 * Get all active SSE clients (for logger integration)
 */
export function getClients(): SseClient[] {
  return Array.from(clients);
}

export function createSseClient(
  onClose: (client: SseClient) => void,
  opts: {
    live?: boolean;
    line?: string;
    canReadLine?: (line: string) => boolean;
  } = {},
): { client: SseClient; response: Response } {
  return createSseConnection({ clients, replayCache, metrics: sseMetrics, bumpDropped }, onClose, opts);
}
