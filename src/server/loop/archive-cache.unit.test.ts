/**
 * I2：archive 读缓存——按 mtime+size 失效；返回克隆，避免调用方改坏缓存。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  archiveCacheStatsForTests,
  archiveFile,
  loadArchive,
  resetArchiveCacheForTests,
} from './archive';

const SESSION = 'ls-archive-cache';
let dir: string;

function entity(id: string) {
  return {
    id,
    kind: 'hypothesis' as const,
    status: 'pending' as const,
    text: `结论 ${id}`,
    links: [] as string[],
    createdAt: '2026-08-21T00:00:00.000Z',
    updatedAt: '2026-08-21T00:00:00.000Z',
  };
}

function writeArchive(file: string, ids: string[]) {
  writeFileSync(
    file,
    `${JSON.stringify({
      meta: { counters: {}, updatedAt: '2026-08-21T00:00:00.000Z' },
      entities: ids.map(entity),
      corrections: [],
    }, null, 2)}\n`,
  );
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zhishi-archive-cache-'));
  mkdirSync(dir, { recursive: true });
  resetArchiveCacheForTests();
});

afterEach(() => {
  resetArchiveCacheForTests();
  rmSync(dir, { recursive: true, force: true });
});

describe('I2 archive cache', () => {
  it('重复读命中缓存；返回克隆不污染缓存', () => {
    const file = archiveFile(SESSION, dir);
    writeArchive(file, ['H#1']);

    const first = loadArchive(SESSION, { dir });
    const second = loadArchive(SESSION, { dir });
    expect(first.entities).toHaveLength(1);
    expect(second.entities).toHaveLength(1);
    expect(archiveCacheStatsForTests().hits).toBeGreaterThanOrEqual(1);

    // 调用方修改返回值不应影响下一次命中
    first.entities[0].links.push('V#1');
    expect(loadArchive(SESSION, { dir }).entities[0].links).toEqual([]);
  });

  it('外部写入（size/mtime 变化）后缓存失效', () => {
    const file = archiveFile(SESSION, dir);
    writeArchive(file, ['H#1']);
    expect(loadArchive(SESSION, { dir }).entities).toHaveLength(1);

    writeArchive(file, ['H#1', 'H#2']);
    expect(loadArchive(SESSION, { dir }).entities).toHaveLength(2);
  });
});
