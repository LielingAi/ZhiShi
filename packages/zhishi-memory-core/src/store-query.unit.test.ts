/**
 * I2：查询下推——workspace 归一化过滤 + SQL LIMIT；searchEntries 先按 kind 收窄。
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  listResearchEvents,
  putEntry,
  recordResearchEvent,
  resetMemoryStoreForTest,
  searchEntries,
} from './store';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zhishi-store-query-'));
});

afterEach(() => {
  resetMemoryStoreForTest();
  rmSync(dir, { recursive: true, force: true });
});

describe('I2 query pushdown', () => {
  it('workspace 归一化后 SQL 过滤：反斜杠与正斜杠视为同一工作区', () => {
    recordResearchEvent({ workspace: 'E:\\w\\a', taskKind: 'pentest', outcome: 'success', summary: 'a1' }, dir);
    recordResearchEvent({ workspace: 'E:/w/a', taskKind: 'pentest', outcome: 'success', summary: 'a2' }, dir);
    recordResearchEvent({ workspace: 'E:/w/b', taskKind: 'pentest', outcome: 'success', summary: 'b1' }, dir);

    const rows = listResearchEvents({ workspace: 'E:/w/a', limit: 10, baseDir: dir });
    expect(rows.map((e) => e.summary).sort()).toEqual(['a1', 'a2']);
  });

  it('LIMIT 在 SQL 侧生效（过滤后仍受 limit 约束）', () => {
    for (let i = 0; i < 5; i += 1) {
      recordResearchEvent({
        workspace: 'E:/w/limit',
        taskKind: 'pentest',
        outcome: 'success',
        summary: `e${i}`,
      }, dir);
    }
    expect(listResearchEvents({ workspace: 'E:/w/limit', limit: 2, baseDir: dir })).toHaveLength(2);
  });

  it('searchEntries 先按 kind 收窄', () => {
    putEntry({ kind: 'user-model', content: 'likes dark mode' }, dir);
    putEntry({ kind: 'reminder', content: 'call bob' }, dir);

    const hits = searchEntries('', { kinds: ['user-model'] }, dir);
    expect(hits).toHaveLength(1);
    expect(hits[0].kind).toBe('user-model');
  });
});
