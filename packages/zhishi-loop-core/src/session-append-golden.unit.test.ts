/**
 * I2：loop-session append-only 的等价性与写放大验证。
 *
 * - 逻辑等价：append-only 结果与 `serializeLoopSession` 全量重写再解析一致；
 * - 写放大：追加一小批消息的 writeBytes 等于文件增量，而不是整个文件大小。
 */
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { AgentMessage } from '@earendil-works/pi-agent-core';

import {
  appendLoopMessages,
  appendLoopSystemPrompt,
  loadLoopSession,
  loopSessionFile,
  newLoopSessionId,
  parseLoopSession,
  serializeLoopSession,
  setLoopSessionIoMetricsHook,
  type LoopSessionIoMetric,
} from './session';

let dir: string;
const metrics: LoopSessionIoMetric[] = [];

function user(text: string): AgentMessage {
  return { role: 'user', content: text, timestamp: 1 } as AgentMessage;
}
function assistant(text: string): AgentMessage {
  return { role: 'assistant', content: text, timestamp: 2 } as unknown as AgentMessage;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zhishi-loop-append-'));
  metrics.length = 0;
});

afterEach(() => {
  setLoopSessionIoMetricsHook(null);
  rmSync(dir, { recursive: true, force: true });
});

describe('I2 loop-session append-only', () => {
  it('与全量重写逻辑等价（消息/系统提示位置）', async () => {
    const id = newLoopSessionId();
    for (let i = 0; i < 10; i += 1) {
      await appendLoopMessages(id, [user(`q${i}`), assistant(`a${i}`)], { model: 'k3' }, { dir });
    }
    await appendLoopSystemPrompt(id, '提示X', { dir });
    await appendLoopMessages(id, [user('q-last'), assistant('a-last')], undefined, { dir });

    const loaded = loadLoopSession(id, { dir });
    expect(loaded.messages).toHaveLength(22);
    expect(loaded.systemPrompts).toHaveLength(1);
    expect(loaded.systemPrompts[0].pos).toBe(20);

    const canonical = parseLoopSession(
      serializeLoopSession(loaded.meta!, loaded.messages, loaded.systemPrompts),
    );
    expect(canonical.messages).toEqual(loaded.messages);
    expect(canonical.systemPrompts).toEqual(loaded.systemPrompts);
  });

  it('追加只写增量字节，不是全量重写', async () => {
    const id = newLoopSessionId();
    for (let i = 0; i < 20; i += 1) {
      await appendLoopMessages(id, [user(`q${i}`), assistant(`a${i}`)], undefined, { dir });
    }
    const file = loopSessionFile(id, dir);
    const before = statSync(file).size;

    setLoopSessionIoMetricsHook((m) => metrics.push(m));
    await appendLoopMessages(id, [user('tail')], undefined, { dir });
    const after = statSync(file).size;
    const append = metrics.filter((m) => m.op === 'append').at(-1)!;

    expect(append.messages).toBe(41);
    expect(append.writeBytes).toBe(after - before);
    expect(append.writeBytes).toBeLessThan(before);
  });
});
