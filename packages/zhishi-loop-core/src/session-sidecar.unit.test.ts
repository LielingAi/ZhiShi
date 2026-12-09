/**
 * I2：loop-session append sidecar（messageCount/meta/fileSize）。
 * 目标：valid sidecar 时 append 不再全量读 JSONL；缺失/损坏/外部改动时回退全量。
 */
import { appendFileSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { AgentMessage } from '@earendil-works/pi-agent-core';

import {
  appendLoopMessages,
  loadLoopSession,
  loopSessionFile,
  loopSessionMetaFile,
  newLoopSessionId,
  setLoopSessionIoMetricsHook,
  type LoopSessionIoMetric,
} from './session';

let dir: string;
const metrics: LoopSessionIoMetric[] = [];

function user(text: string): AgentMessage {
  return { role: 'user', content: text, timestamp: 1 } as AgentMessage;
}

function readSidecar(id: string) {
  return JSON.parse(readFileSync(loopSessionMetaFile(id, dir), 'utf-8')) as {
    messageCount: number;
    fileSize: number;
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zhishi-loop-sidecar-'));
  metrics.length = 0;
});

afterEach(() => {
  setLoopSessionIoMetricsHook(null);
  rmSync(dir, { recursive: true, force: true });
});

describe('I2 loop-session sidecar', () => {
  it('append 维护 messageCount/fileSize；valid sidecar 时不再全量 load', async () => {
    const id = newLoopSessionId();
    await appendLoopMessages(id, [user('a'), user('b')], undefined, { dir });
    expect(readSidecar(id).messageCount).toBe(2);
    expect(readSidecar(id).fileSize).toBe(statSync(loopSessionFile(id, dir)).size);

    setLoopSessionIoMetricsHook((m) => metrics.push(m));
    metrics.length = 0;
    await appendLoopMessages(id, [user('c')], undefined, { dir });

    expect(metrics.filter((m) => m.op === 'load')).toHaveLength(0);
    expect(loadLoopSession(id, { dir }).messages).toHaveLength(3);
    expect(readSidecar(id).messageCount).toBe(3);
  });

  it('sidecar 损坏 → 回退全量读并重建', async () => {
    const id = newLoopSessionId();
    await appendLoopMessages(id, [user('a')], undefined, { dir });
    writeFileSync(loopSessionMetaFile(id, dir), 'garbage');

    await appendLoopMessages(id, [user('b')], undefined, { dir });
    expect(loadLoopSession(id, { dir }).messages).toHaveLength(2);
    expect(readSidecar(id).messageCount).toBe(2);
  });

  it('外部追加（sidecar fileSize 过期）→ 回退全量读，计数不丢', async () => {
    const id = newLoopSessionId();
    await appendLoopMessages(id, [user('a')], undefined, { dir });
    appendFileSync(loopSessionFile(id, dir), `${JSON.stringify(user('external'))}\n`);

    await appendLoopMessages(id, [user('b')], undefined, { dir });
    const loaded = loadLoopSession(id, { dir });
    expect(loaded.messages).toHaveLength(3);
    expect(readSidecar(id).messageCount).toBe(3);
  });
});
