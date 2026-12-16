/**
 * SSE event priority resolver (W4: extracted from sse.ts; W6: table generated).
 *
 * 事件名 + 优先级表的唯一来源是 `src/shared/sse-events.json`，生成到
 * `src/shared/sse-events.generated.ts`。未注册事件 fail closed 到 critical + 仅一次告警。
 */
import {
  SSE_EVENT_PRIORITIES,
  type SseEventPriority,
} from '../../shared/sse-events.generated';

export { SSE_EVENT_PRIORITIES, type SseEventPriority };

/**
 * Default priority used when an event isn't listed in `SSE_EVENT_PRIORITIES`.
 * Unregistered events fail closed: treated as critical + one-shot warning so
 * forgotten registrations are loud rather than silently dropped.
 */
const DEFAULT_PRIORITY: SseEventPriority = 'critical';
const unknownEventWarned = new Set<string>();

export function resolvePriority(event: string): SseEventPriority {
  // 表是严格键集（SseEventName）；运行期未知事件按 string 查，miss → fail closed。
  const explicit = (SSE_EVENT_PRIORITIES as Readonly<Record<string, SseEventPriority | undefined>>)[event];
  if (explicit) return explicit;
  if (!unknownEventWarned.has(event)) {
    unknownEventWarned.add(event);
    console.warn(
      `[sse] event "${event}" missing from SSE_EVENT_PRIORITIES — treating as critical. ` +
        `Register it in src/shared/sse-events.json and run: npm run gen:sse-events`,
    );
  }
  return DEFAULT_PRIORITY;
}
