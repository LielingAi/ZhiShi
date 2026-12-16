/**
 * SSE 连接侧（W4：从 sse.ts 抽出的 createSseClient）：单连接的背压队列 / chunk 合并 / 心跳 / 重放。
 * 全局状态（clients / replayCache / metrics）经 ctx 注入。
 */
import { randomUUID } from 'crypto';

import { localTimestamp } from '../../shared/logTime';
import { resolvePriority, type SseEventPriority } from './priority';
import { parseCacheKey, shouldReplayCached } from './routing';
import { decodeMessageChunkPayload, formatSse, heartbeatChunk } from './format';

export type SseClient = {
  id: string;
  send: (event: string, data: unknown) => void;
  close: () => void;
  /** 1.8.7 P3b 按线分流：本客户端订阅的 loop 线；undefined = 旧式全量订阅。 */
  line?: string;
  /** I3：本客户端 actor 对某条线是否有读权限。 */
  canReadLine?: (line: string) => boolean;
};

export interface SseMetrics {
  /** Total dropped events broken down by event type. */
  dropped: Record<string, number>;
  /** Total slow-client critical force-throughs. */
  slowConsumerEnqueue: number;
  /** Coalesce-replace operations (kept as a sanity counter). */
  coalesceReplace: number;
}

export interface SseConnectionContext {
  clients: Set<SseClient>;
  replayCache: { size: number; entries(): IterableIterator<[string, unknown]> };
  metrics: SseMetrics;
  bumpDropped(event: string): void;
}

const MAX_QUEUE_PER_CLIENT = 1000;
const COALESCE_HIGH_WATER = 256;
const MAX_QUEUE_HARD_LIMIT = 10 * MAX_QUEUE_PER_CLIENT;
const _CRITICAL_BACKOFF_MS = 100;
const HEARTBEAT_INTERVAL_MS = 15000;

export function createSseConnection(
  ctx: SseConnectionContext,
  onClose: (client: SseClient) => void,
  opts: {
  /**
   * 1.8.7 P3a 按线寻址：false = 只读历史视图(/chat/stream?sessionId=<非当前
   * 线>)——不进全局扇出集合(broadcast 永不送达;P3a 全部 live 事件都属于
   * 当前线,送进即串线),也跳过 log 历史与 last-value cache 重放(那些都是
   * 当前线/全局事件);心跳保活照旧。缺省 true = 今日语义逐字节不变。
   */
  live?: boolean;
  /**
   * 1.8.7 P3b 按线分流：本客户端订阅的 loop 线（/chat/stream 连接时由
   * 服务端按调用方 actor 的当前线或显式 ?sessionId= 解析传入）。带线
   * 客户端只收「全局事件 + 本线事件」；缺省 undefined = 旧式全量订阅
   * （收一切，向后兼容）。
   */
  line?: string;
  /** I3：线读权限回调（headless fan-out 前先判权；缺省保持旧语义）。 */
  canReadLine?: (line: string) => boolean;
} = {}): {
  client: SseClient;
  response: Response;
} {
  const live = opts.live ?? true;
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  let client: SseClient | null = null;
  // `pending` holds payloads queued before the stream's start() handler hooks
  // up the controller. `queue` is the post-start backpressure-aware buffer;
  // its entries are tagged with the event name + priority so we can do
  // priority-aware dispositions when downstream stalls.
  const pending: Uint8Array[] = [];
  type QueueEntry = { event: string; priority: SseEventPriority; chunk: Uint8Array };
  const queue: QueueEntry[] = [];
  let slowConsumerLogged = false;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  /**
   * Drain as many queued entries as `controller.desiredSize` permits. Called
   * after every enqueue and after `pull()` (which fires when downstream
   * actually consumed bytes — i.e. desiredSize bumped back into positive).
   *
   * `force=true` ignores the desiredSize hint and pushes everything through;
   * used at close-time so a paused downstream still receives any tail of
   * queued criticals before EOF.
   */
  const drainQueue = (force: boolean = false): void => {
    if (!controller) return;
    while (queue.length > 0) {
      if (!force) {
        const desired = controller.desiredSize;
        if (desired === null || desired <= 0) break;
      }
      const entry = queue.shift()!;
      try {
        controller.enqueue(entry.chunk);
      } catch {
        // Controller closed — drop the rest; cancel handler will clean up.
        queue.length = 0;
        return;
      }
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(nextController) {
      controller = nextController;
      if (pending.length > 0) {
        pending.forEach((chunk) => {
          controller?.enqueue(chunk);
        });
        pending.length = 0;
      }
    },
    pull() {
      // Downstream consumed; try to flush any backlog we coalesced/queued.
      drainQueue();
    },
    cancel() {
      if (controller) {
        controller = null;
      }
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      queue.length = 0;
      if (client) {
        ctx.clients.delete(client);
        onClose(client);
        console.log(`[sse] client disconnected id=${client.id} total=${ctx.clients.size}`);
        client = null;
      }
    }
  });

  /**
   * Decide and apply the disposition for an event under backpressure.
   *
   * Returns true if the entry was added to the live queue (or the controller
   * directly), false if it was dropped.
   */
  const dispatchWithBackpressure = (event: string, payload: Uint8Array): boolean => {
    const priority = resolvePriority(event);

    if (!controller) {
      // Pre-start: buffer raw payloads — start() flushes them.
      pending.push(payload);
      return true;
    }

    const desired = controller.desiredSize;

    // Hot path: downstream is consuming, queue is empty.
    if (queue.length === 0 && (desired === null || desired > 0)) {
      try {
        controller.enqueue(payload);
        return true;
      } catch {
        return false;
      }
    }

    // Either we already have a backlog, or downstream is paused. Time for
    // priority-aware dispositions.

    // Coalescible: if queue is hot, collapse the previous same-type tail entry
    // rather than letting the queue grow unbounded with stale chunks.
    if (priority === 'coalescible' && queue.length >= COALESCE_HIGH_WATER) {
      // Find the most recent same-event entry and collapse it in place.
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i].event === event) {
          // 1.2.8(M3): incremental text (`chat:message-chunk`) must MERGE
          // (string append) — replacing would silently drop never-delivered
          // middle text. Latest-wins state snapshots (`chat:context-usage`
          // etc.) keep replace semantics. On frame-decode failure fall back
          // to replace rather than risk corrupting the stream.
          if (event === 'chat:message-chunk') {
            const prev = decodeMessageChunkPayload(queue[i].chunk);
            const next = decodeMessageChunkPayload(payload);
            queue[i].chunk = prev !== null && next !== null
              ? formatSse(event, prev + next)
              : payload;
          } else {
            queue[i].chunk = payload;
          }
          ctx.metrics.coalesceReplace += 1;
          drainQueue();
          return true;
        }
      }
      // No prior same-type entry — fall through to normal append.
    }

    // Hard ceiling check.
    //
    // Fix #6 (review-by-cc + review-by-codex): critical events used to bypass
    // MAX_QUEUE_PER_CLIENT *unboundedly* — a wedged renderer + buggy plugin
    // emitting many critical events (e.g. chat:status) could
    // grow the queue forever, OOMing the sidecar. We now apply a secondary
    // hard cap MAX_QUEUE_HARD_LIMIT (10x the soft cap). Beyond that, even
    // critical events trigger a force-close on the slow client — better to
    // evict than to OOM.
    if (queue.length >= MAX_QUEUE_HARD_LIMIT) {
      console.warn(
        `[sse] hard cap exceeded, force-closing slow client ${client?.id ?? 'unknown'} (reason=oom-defense queue=${queue.length} event=${event})`,
      );
      // Evict immediately so subsequent broadcasts don't try to enqueue.
      ctx.bumpDropped(event);
      try { client?.close?.(); } catch { /* ignore */ }
      return false;
    }

    if (queue.length >= MAX_QUEUE_PER_CLIENT) {
      if (priority === 'critical') {
        ctx.metrics.slowConsumerEnqueue += 1;
        if (!slowConsumerLogged) {
          slowConsumerLogged = true;
          console.warn(
            `[sse] slow client ${client?.id ?? 'unknown'}: forcing critical ${event} through (queue=${queue.length})`,
          );
        }
        // fall through to push
      } else {
        ctx.bumpDropped(event);
        return false;
      }
    }

    if (priority === 'droppable' && (desired !== null && desired <= 0)) {
      ctx.bumpDropped(event);
      return false;
    }

    queue.push({ event, priority, chunk: payload });

    if (priority === 'critical' && (desired === null || desired > 0)) {
      drainQueue();
      return true;
    }

    if (priority === 'critical') {
      // Fix #6: PRD §2.3.2 contract — when a critical event sees
      // desiredSize<=0, "wait briefly" before forcing through. We can't
      // synchronously await here (would block other broadcasts), but we
      // schedule a deferred drainQueue() for ~CRITICAL_BACKOFF_MS in case
      // downstream recovers. The event is already enqueued so it'll be
      // delivered as soon as the controller has room (either via this
      // timer's drain attempt, or via pull() if downstream consumes
      // sooner). The slow-client log fires above when the queue actually
      // fills.
      const backoffTimer = setTimeout(() => {
        try { drainQueue(); } catch { /* ignore */ }
      }, _CRITICAL_BACKOFF_MS);
      backoffTimer.unref?.();
      drainQueue();
      return true;
    }

    drainQueue();
    return true;
  };

  client = {
    id: randomUUID(),
    ...(opts.line ? { line: opts.line } : {}),
    ...(opts.canReadLine ? { canReadLine: opts.canReadLine } : {}),
    send: (event, data) => {
      try {
        const payload = formatSse(event, data);
        dispatchWithBackpressure(event, payload);
      } catch {
        if (client) {
          ctx.clients.delete(client);
          onClose(client);
          console.log(`[sse] client disconnected id=${client.id} total=${ctx.clients.size}`);
          client = null;
        }
      }
    },
    close: () => {
      if (!controller) {
        return;
      }
      // Force-flush any queued backlog before closing. Without `force`, a
      // paused downstream (desiredSize ≤ 0) would lose tail criticals on EOF;
      // here we want every queued event to land in the readable side's
      // internal buffer so the consumer's last `read()`s return them.
      try { drainQueue(true); } catch { /* ignore */ }
      controller.close();
      controller = null;
      queue.length = 0;
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (client) {
        ctx.clients.delete(client);
        onClose(client);
        console.log(`[sse] client disconnected id=${client.id} total=${ctx.clients.size}`);
        client = null;
      }
    }
  };

  if (live) {
    ctx.clients.add(client);
  }
  console.log(`[sse] client connected id=${client.id} total=${ctx.clients.size}${live ? '' : ' (history-view, no live fan-out)'}${opts.line ? ` line=${opts.line}` : ''}`);

  // Send cached log history to newly connected client (Ring Buffer for early logs)
  // Only replay logs from BEFORE this client connected — logs after connectTime
  // are already delivered by live broadcast (client was added to `ctx.clients` above).
  // (live:false 的历史视图跳过——log 属于全局/当前线,不属于被查看的历史线。)
  const connectTime = localTimestamp();
  if (live) {
    try {
      import('../logger').then(({ getLogHistory }) => {
        const history = getLogHistory();
        const replayEntries = history.filter(e => e.timestamp < connectTime);
        if (replayEntries.length > 0) {
          // Small delay to ensure connection is stable
          setTimeout(() => {
            replayEntries.forEach(entry => {
              client?.send('chat:log', entry);
            });
          }, 200);
        }
      }).catch(() => {
        // Ignore if logger not yet initialized
      });
    } catch {
      // Ignore
    }
  }

  // Replay last-value cache to newly connected client.
  // Solves the "late joiner" problem: a Tab connecting to a mid-flight IM session
  // immediately receives the current session state (e.g., chat:status → "running")
  // instead of appearing idle until the next live event.
  // Delay is required: the SSE stream (hono/node-server) buffers correctly, but the
  // full chain is: Node Sidecar → SSE bytes → Rust proxy parse → Tauri emit → React listener.
  // React's useEffect registers the Tauri listener AFTER first render, so a synchronous
  // replay arrives before the listener is ready and gets silently dropped.
  // 200ms matches the log replay delay and gives React enough time to mount.
  // (live:false 的历史视图同样跳过——cache 里全是当前线状态。)
  // P3b:缓存键 = `${event}::${路由键}`——带线客户端只重放「全局(空后缀)
  // + 本线 + 无 live 引擎的线」三档;旧式全量订阅(line undefined)重放全部。
  if (live && ctx.replayCache.size > 0) {
    const subscribedLine = opts.line;
    setTimeout(() => {
      for (const [cacheKey, cached] of ctx.replayCache.entries()) {
        const { event } = parseCacheKey(cacheKey);
        // 只重放「本线」与「全局(空后缀)」的状态。别的线(无论是否有 live 引擎)
        // 的 chat:status 一律不重放——否则刚切到新线的订阅者会被旧线残留的
        // `{sessionId}` 覆盖自己的会话 id，导致后续 /chat/send 又发回旧线
        // (实机：切 local 后 send 仍落在 host 线，envId=none，无 env_exec)。
        if (!shouldReplayCached(cacheKey, subscribedLine)) {
          continue; // 别的 live 线的状态不重放给本线订阅者
        }
        console.log(`[sse] replaying cached ${event} to client ${client?.id}`);
        client?.send(event, cached);
      }
    }, 200);
  }

  heartbeatTimer = setInterval(() => {
    if (!controller) {
      return;
    }
    try {
      controller.enqueue(heartbeatChunk());
    } catch {
      if (client) {
        ctx.clients.delete(client);
        onClose(client);
        console.log(`[sse] client disconnected id=${client.id} total=${ctx.clients.size}`);
        client = null;
      }
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    }
  }, HEARTBEAT_INTERVAL_MS);

  const response = new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      // 1.3.0(GUI):webview 直连——SSE 响应同样必须带 ACAO,否则浏览器
      // 拿到流即拦断(表现为连接建立即断、无限重连)。
      'Access-Control-Allow-Origin': '*',
    }
  });

  response.headers.set('X-SSE-Client-Id', client.id);

  return { client, response };
}
