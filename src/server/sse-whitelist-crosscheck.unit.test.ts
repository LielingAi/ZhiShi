/**
 * SSE 事件名对账（2026-08-06 审计 F-01 的防复发机制；1.3.10 A2 补双向）。
 *
 * F-01 的教训：`appcraft:sediment-proposal` 后端在 broadcast、前端有 handler，
 * 但 SseConnection 白名单漏注册 → 事件被静默丢弃，功能死亡且无任何报错，
 * 纯模块单测根本测不到链路。本测试把注册表漂移变成 CI 红灯：
 *
 *   ① 后端 broadcast('<event>', …) 字面量全集（含 broadcastFn / client.send
 *     与 mapLoopEventToSse 的 SseOut 字面量——chat-engine 的
 *     broadcast(sse.event, …) 变量名路径）
 *        ⊆ src/server/sse/priority.ts 的 SSE_EVENT_PRIORITIES
 *   ② SSE_EVENT_PRIORITIES ⊆ ①（双向对账：注册表不允许零产生点的
 *      死条目——1.3.10 A2 清掉 SDK/交互体系残留孤儿事件）
 *
 * 历史三方对账中的 `src/renderer/api/SseConnection.ts` 白名单一腿随 renderer
 * GUI 一并删除（CLI 形态暂无事件白名单；若后续 CLI 引入白名单，应在此恢复
 * 第二腿对账）。
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import { describe, expect, it } from 'vitest';

const SERVER_DIR = dirname(fileURLToPath(import.meta.url));
/** W4：优先级表已移到 sse/priority.ts，对账直接解析该文件。 */
/** W6：优先级表与事件名集合已单一源化到 src/shared/sse-events.json。 */
const SSE_EVENTS_MANIFEST = join(SERVER_DIR, '..', 'shared', 'sse-events.json');
// 最小拆：sse-adapter 已迁 packages/zhishi-loop-core（SseOut 字面量仍是
// chat-engine broadcast(sse.event) 变量的产生点，对账必须继续覆盖它）。
const SSE_ADAPTER_TS = join(SERVER_DIR, '..', '..', 'packages', 'zhishi-loop-core', 'src', 'sse-adapter.ts');

/** Recursively collect .ts files under dir (excluding tests). */
function collectSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '__tests__') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...collectSources(full));
    else if (entry.endsWith('.ts') && !entry.endsWith('.test.ts') && !entry.endsWith('.unit.test.ts')) {
      out.push(full);
    }
  }
  return out;
}

/** All `broadcast('event-name'` / `emitSse('event-name'` / `send('event-name'` /
 *  `broadcastFn('event-name'` literals across the sidecar (non-test sources).
 *  Variable-name paths are folded in separately: chat-engine broadcasts
 *  `sse.event` produced by mapLoopEventToSse, so the SseOut literals in
 *  sse-adapter.ts are emitters too. */
function backendEmittedEvents(): Set<string> {
  const events = new Set<string>();
  const pattern = /\b(?:broadcast|emitSse|send|broadcastFn)\(\s*'([a-z][a-z0-9:-]+)'/g;
  for (const file of collectSources(SERVER_DIR)) {
    const text = readFileSync(file, 'utf-8');
    for (const m of text.matchAll(pattern)) events.add(m[1]);
  }
  const adapterText = readFileSync(SSE_ADAPTER_TS, 'utf-8');
  for (const m of adapterText.matchAll(/event:\s*'([a-z][a-z0-9:-]+)'/g)) events.add(m[1]);
  return events;
}

/** Events registered in the sidecar priority table. */
function priorityTable(): Set<string> {
  const manifest = JSON.parse(readFileSync(SSE_EVENTS_MANIFEST, 'utf-8')) as {
    events: Array<{ name: string; priority?: string }>;
  };
  const events = new Set<string>();
  for (const e of manifest.events) {
    if (!e.priority) throw new Error(`sse-events.json: ${e.name} missing priority`);
    events.add(e.name);
  }
  return events;
}

describe('SSE event-name cross-check (audit F-01 regression guard)', () => {
  const emitted = backendEmittedEvents();
  const priorities = priorityTable();

  it('backend emits at least one event (sanity — the extraction works)', () => {
    expect(emitted.size).toBeGreaterThan(10);
  });

  it('every backend-emitted event has an explicit SSE priority (no fail-closed warn noise)', () => {
    const missing = [...emitted].filter((e) => !priorities.has(e));
    expect(missing).toEqual([]);
  });

  it('every registered priority has a live emitter (1.3.10 A2:死注册表双向对账)', () => {
    const orphans = [...priorities].filter((e) => !emitted.has(e));
    expect(orphans).toEqual([]);
  });
});
