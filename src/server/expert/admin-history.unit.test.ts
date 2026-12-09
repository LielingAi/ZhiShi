/**
 * I3：专家条目版本历史/回滚的 admin 接线测试（store 已单测，这里验路由处理器）。
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { handleExpertHistory, handleExpertRollback } from '../admin-api';
import {
  insertEntry,
  openExpertStore,
  resetExpertStoreForTest,
  updateEntry,
} from './store';
import { computeContentHash, validateEntry, type ValidatedExpertEntry } from './validate';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zhishi-expert-admin-history-'));
  resetExpertStoreForTest();
});

afterEach(() => {
  resetExpertStoreForTest();
  rmSync(dir, { recursive: true, force: true });
});

function value(content: string): ValidatedExpertEntry {
  const r = validateEntry({
    domain: 'binary',
    kind: 'technique',
    title: '历史测试',
    applicability: '适用',
    content,
    criteria: '判据',
    provenance: 'user',
    reviewer: 'alice',
  });
  if (!r.ok) throw new Error(r.errors.join());
  return r.value;
}

describe('I3 expert admin history', () => {
  it('history 列出版本；rollback 恢复旧内容', async () => {
    const db = openExpertStore(dir);
    const v1 = value('v1');
    const entry = insertEntry(db, v1, computeContentHash(v1));
    const v2 = value('v2');
    updateEntry(db, entry.id, { content: v2.content, contentHash: computeContentHash(v2) }, 2);

    const history = await handleExpertHistory({ id: entry.id }, { baseDir: dir });
    expect(history.success).toBe(true);
    const items = (history.data as { history: Array<{ snapshot: { content: string } }> }).history;
    expect(items).toHaveLength(1);
    expect(items[0].snapshot.content).toBe('v1');

    const rolled = await handleExpertRollback({ id: entry.id }, { baseDir: dir });
    expect(rolled.success).toBe(true);
    expect((rolled.data as { entry: { content: string } }).entry.content).toBe('v1');
  });
});
