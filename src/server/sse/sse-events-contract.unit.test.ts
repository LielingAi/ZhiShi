/**
 * SSE 事件契约测试（W6 单一源）：
 *   - 生成物 src/shared/sse-events.generated.ts 的事件名集合 == priority 表键集；
 *   - 生成物 kinds_gen.go 与 manifest 逐条一致，且 protocol.go 不再手写 Kind 常量；
 *   - manifest 本身无重复/非法 goConst。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { SSE_EVENT_NAMES } from '../../shared/sse-events.generated';
import { SSE_EVENT_PRIORITIES } from './priority';

interface Manifest {
  events: Array<{ name: string; goConst: string; priority: string; payload: unknown }>;
}

function read(rel: string): string {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

describe('SSE events single-source contract', () => {
  const manifest = JSON.parse(read('../../shared/sse-events.json')) as Manifest;

  it('manifest 事件名/goConst 唯一且合法', () => {
    const names = manifest.events.map((e) => e.name);
    const consts = manifest.events.map((e) => e.goConst);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(consts).size).toBe(consts.length);
    for (const e of manifest.events) {
      expect(e.name).toMatch(/^[a-z0-9-]+:[a-z0-9-]+$/);
      expect(e.goConst).toMatch(/^Kind[A-Za-z0-9]+$/);
      expect(['critical', 'coalescible', 'droppable']).toContain(e.priority);
    }
  });

  it('生成的优先级表与 manifest 逐条一致', () => {
    for (const e of manifest.events) {
      expect(SSE_EVENT_PRIORITIES[e.name as keyof typeof SSE_EVENT_PRIORITIES]).toBe(e.priority);
    }
  });

  it('生成的 TS 事件名 与 manifest / priority 表键集一致', () => {
    const fromManifest = manifest.events.map((e) => e.name).sort();
    expect([...SSE_EVENT_NAMES].sort()).toEqual(fromManifest);
    expect(Object.keys(SSE_EVENT_PRIORITIES).sort()).toEqual(fromManifest);
  });

  it('生成的 Go Kind 常量与 manifest 一致（无遗漏/多余）', () => {
    const go = read('../../tui/internal/protocol/kinds_gen.go');
    const found = [...go.matchAll(/(Kind[A-Za-z0-9]+)\s+Kind\s*=\s*"([^"]+)"/g)].map((m) => ({
      goConst: m[1],
      name: m[2],
    }));
    expect(found.sort((a, b) => a.name.localeCompare(b.name))).toEqual(
      manifest.events.map((e) => ({ goConst: e.goConst, name: e.name })).sort((a, b) => a.name.localeCompare(b.name)),
    );
  });

  it('protocol.go 不再手写 Kind 常量（只引用生成物）', () => {
    const protocol = read('../../tui/internal/protocol/protocol.go');
    expect(protocol).not.toMatch(/KindInit\s+Kind\s*=/);
    expect(protocol).toContain('type Kind string');
  });

  it('每个事件都有 payload schema，TS 生成物含类型映射', () => {
    const generatedTs = read('../../shared/sse-events.generated.ts');
    for (const e of manifest.events) {
      expect(e.payload, `${e.name} missing payload schema`).toBeDefined();
      expect(generatedTs).toContain(`'${e.name}': SsePayload`);
    }
    expect(generatedTs).toContain('export type SseEventPayload<');
  });

  it('Go Decode 字段映射由生成物提供（protocol.go 不再手写字段抽取）', () => {
    const protocol = read('../../tui/internal/protocol/protocol.go');
    const decode = read('../../tui/internal/protocol/decode_gen.go');
    expect(protocol).toContain('applyEventPayload(&ev, env.Data)');
    expect(protocol).not.toMatch(/strField\(env\.Data/);
    expect(protocol).not.toContain('budgetField');
    const mapped = manifest.events.filter((e) => JSON.stringify(e.payload).includes('"go"'));
    expect(mapped.length).toBeGreaterThan(20);
    for (const e of mapped) {
      expect(decode).toContain(`case ${e.goConst}:`);
    }
  });
});
