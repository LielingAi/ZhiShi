import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import type { AgentMessage } from '@earendil-works/pi-agent-core';

import {
  appendLoopMessages,
  loopSessionMetaFile,
  newLoopSessionId,
  setLoopSessionIoMetricsHook,
  type LoopSessionIoMetric,
} from './session';

const DIR = mkdtempSync(join(tmpdir(), 'zhishi-session-io-metrics-'));
const metrics: LoopSessionIoMetric[] = [];

afterEach(() => {
  metrics.length = 0;
  setLoopSessionIoMetricsHook(null);
  rmSync(DIR, { recursive: true, force: true });
});

function user(text: string): AgentMessage {
  return { role: 'user', content: text, timestamp: 1 } as AgentMessage;
}

describe('I0 loop-session IO metrics', () => {
  it('append 报告写放大，load 报告读字节与消息数', async () => {
    setLoopSessionIoMetricsHook((m) => metrics.push(m));
    const id = newLoopSessionId();

    await appendLoopMessages(id, [user('hello'), user('world')], undefined, { dir: DIR });
    // 破坏 sidecar → 下一次 append 回退全量读，load 指标才有读字节。
    writeFileSync(loopSessionMetaFile(id, DIR), 'garbage');
    await appendLoopMessages(id, [user('third')], undefined, { dir: DIR });

    const appends = metrics.filter((m) => m.op === 'append');
    const loads = metrics.filter((m) => m.op === 'load');
    expect(appends.length).toBeGreaterThanOrEqual(2);
    expect(appends[0].writeBytes).toBeGreaterThan(0);
    expect(appends[0].messages).toBe(2);
    expect(appends[1].writeBytes).toBeGreaterThan(0);
    expect(appends[1].messages).toBe(3);
    expect(loads.some((m) => m.readBytes > 0)).toBe(true);
  });
});
