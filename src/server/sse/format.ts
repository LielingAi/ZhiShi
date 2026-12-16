/**
 * SSE formatting / logging helpers (W4: extracted from sse.ts).
 * Summarize + aggregate logs, encode frames, decode merged chunks, heartbeat.
 */
const encoder = new TextEncoder();

const TEXT_SUMMARY_LIMIT = 30;
const ERROR_TEXT_SUMMARY_LIMIT = 120;
const GENERAL_STRING_SUMMARY_LIMIT = 160;
const STREAMING_LOG_FLUSH_EVERY = 50;
const LONG_TEXT_FIELD_KEYS = new Set([
  'content', 'delta', 'text', 'result', 'command', 'inputJson',
  'output', 'stdout', 'stderr', 'error',
]);

type StreamingLogAggregate = {
  chars: number;
  count: number;
  event: string;
  key: string;
  sample: string;
};

const streamingLogAggregates = new Map<string, StreamingLogAggregate>();

function normalizeTextForLog(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function summarizeTextField(value: string, limit = TEXT_SUMMARY_LIMIT): string {
  const normalized = normalizeTextForLog(value);
  if (normalized.length <= limit) {
    return normalized;
  }
  return `${normalized.slice(0, limit)}……（共 ${value.length} 字符）`;
}

function summarizeLongFields(value: unknown, limit = TEXT_SUMMARY_LIMIT, fieldName?: string): unknown {
  if (typeof value === 'string') {
    const fieldLimit = fieldName && LONG_TEXT_FIELD_KEYS.has(fieldName)
      ? limit
      : GENERAL_STRING_SUMMARY_LIMIT;
    return summarizeTextField(value, fieldLimit);
  }
  if (Array.isArray(value)) {
    return value.map((item) => summarizeLongFields(item, limit, fieldName));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }

  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    result[key] = summarizeLongFields(item, limit, key);
  }
  return result;
}

export function summarizePayload(event: string, data: unknown): string {
  if (event === 'chat:message-replay' && typeof data === 'object' && data !== null) {
    const message = (data as { message?: { id?: string } }).message;
    if (message?.id) {
      return `messageId=${message.id}`;
    }
  }
  if (event === 'chat:message-chunk' && typeof data === 'string') {
    return `chars=${data.length}`;
  }
  if (typeof data === 'string') {
    const trimmed = data.replace(/\s+/g, ' ').slice(0, 120);
    return `text="${trimmed}"`;
  }
  if (data === null || data === undefined) {
    return 'data=null';
  }
  try {
    const isErrorPayload = typeof data === 'object' && data !== null && (data as { isError?: unknown }).isError === true;
    return `data=${JSON.stringify(summarizeLongFields(data, isErrorPayload ? ERROR_TEXT_SUMMARY_LIMIT : TEXT_SUMMARY_LIMIT))}`;
  } catch {
    return 'data=[unserializable]';
  }
}

function getStreamingLogDelta(data: unknown): string {
  if (typeof data === 'string') {
    return data;
  }
  if (data && typeof data === 'object') {
    const record = data as { delta?: unknown; text?: unknown; content?: unknown };
    if (typeof record.delta === 'string') return record.delta;
    if (typeof record.text === 'string') return record.text;
    if (typeof record.content === 'string') return record.content;
  }
  return '';
}

function getStreamingLogKey(event: string, data: unknown): string {
  if (!data || typeof data !== 'object') {
    return event;
  }
  const record = data as { index?: unknown; parentToolUseId?: unknown; subagentId?: unknown; toolId?: unknown; toolUseId?: unknown };
  const parts = [event];
  if (typeof record.index === 'number' || typeof record.index === 'string') {
    parts.push(`index:${record.index}`);
  }
  if (typeof record.parentToolUseId === 'string' && record.parentToolUseId) {
    parts.push(`parent:${record.parentToolUseId}`);
  }
  if (typeof record.toolId === 'string' && record.toolId) {
    parts.push(`tool:${record.toolId}`);
  }
  if (typeof record.toolUseId === 'string' && record.toolUseId) {
    parts.push(`tool:${record.toolUseId}`);
  }
  if (typeof record.subagentId === 'string' && record.subagentId) {
    parts.push(`subagent:${record.subagentId}`);
  }
  return parts.join('|');
}

function flushStreamingLogAggregate(key: string, reason: string): void {
  const aggregate = streamingLogAggregates.get(key);
  if (!aggregate) {
    return;
  }
  streamingLogAggregates.delete(key);
  console.log(
    `[sse] ${aggregate.event} -> deltas=${aggregate.count} chars=${aggregate.chars} sample="${summarizeTextField(aggregate.sample)}" reason=${reason}`
  );
}

function flushStreamingLogAggregatesBy(matcher: (key: string, aggregate: StreamingLogAggregate) => boolean, reason: string): void {
  for (const [key, aggregate] of Array.from(streamingLogAggregates.entries())) {
    if (matcher(key, aggregate)) {
      flushStreamingLogAggregate(key, reason);
    }
  }
}

export function recordStreamingLog(event: string, data: unknown): void {
  const key = getStreamingLogKey(event, data);
  const delta = getStreamingLogDelta(data);
  const existing = streamingLogAggregates.get(key);
  const aggregate = existing ?? { chars: 0, count: 0, event, key, sample: '' };
  aggregate.count += 1;
  aggregate.chars += delta.length;
  if (!aggregate.sample && delta) {
    aggregate.sample = delta;
  } else if (aggregate.sample.length < TEXT_SUMMARY_LIMIT && delta) {
    aggregate.sample += delta;
  }
  streamingLogAggregates.set(key, aggregate);

  if (aggregate.count % STREAMING_LOG_FLUSH_EVERY === 0) {
    flushStreamingLogAggregate(key, `every-${STREAMING_LOG_FLUSH_EVERY}`);
  }
}

export function flushStreamingLogsForBoundary(event: string): void {
  // 块/工具边界事件(chat:content-block-stop / chat:tool-result-complete)已随
  // SDK 删除不再发射(1.3.10 A2 清表),这里只留 message 级收尾的全量 flush。
  if (event === 'chat:message-complete' || event === 'chat:message-error' || event === 'chat:message-stopped') {
    flushStreamingLogAggregatesBy(() => true, event);
  }
}

export function formatSse(event: string, data: unknown): Uint8Array {
  const lines: string[] = [];
  if (event) {
    lines.push(`event: ${event}`);
  }

  const safeJsonStringify = (value: unknown): string => {
    try {
      return JSON.stringify(value);
    } catch {
      return JSON.stringify({ error: 'unserializable_payload' });
    }
  };

  if (data === undefined) {
    lines.push('data:');
  } else if (data === null) {
    lines.push('data: null');
  } else if (typeof data === 'string') {
    const parts = data.split(/\r?\n/);
    parts.forEach((part) => {
      lines.push(`data: ${part}`);
    });
  } else {
    lines.push(`data: ${safeJsonStringify(data)}`);
  }

  lines.push('');
  return encoder.encode(`${lines.join('\n')}\n`);
}

const sseDecoder = new TextDecoder();

/**
 * 1.2.8(M3):背压合并的逆操作——从已编码的 `chat:message-chunk` 帧取回
 * 字符串负载(formatSse 对字符串按行拆 `data:`;合并 = 数据行取回后拼接
 * 再编码)。帧形状不符时返回 null,调用方回退替换语义(不冒险拼损坏帧)。
 */
export function decodeMessageChunkPayload(chunk: Uint8Array): string | null {
  const dataLines: string[] = [];
  for (const line of sseDecoder.decode(chunk).split('\n')) {
    if (line.startsWith('data: ')) dataLines.push(line.slice('data: '.length));
    else if (line === 'data:') dataLines.push('');
    else if (line.startsWith('event:') || line === '') continue;
    else return null;
  }
  return dataLines.join('\n');
}

export function heartbeatChunk(): Uint8Array {
  return encoder.encode(': ping\n\n');
}
