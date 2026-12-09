/**
 * expert/store.ts 单测（1.2.1 骨架期）——临时库注入，覆盖：
 * 建库幂等、entries CRUD、builtin 删拒、drafts 增删查、meta。
 */
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  deleteDraft,
  deleteEntry,
  getDraftById,
  getEntryById,
  getExpertEntryTitles,
  getExpertMeta,
  hasExpertDb,
  insertDraft,
  insertEntry,
  listDrafts,
  listEntries,
  listEntryHistory,
  openExpertStore,
  recordExpertValidation,
  expertValidationSummary,
  isExpertValidationPassing,
  listExpertValidations,
  resetExpertStoreForTest,
  rollbackEntry,
  setExpertMeta,
  updateEntry,
} from './store';
import { computeContentHash, validateEntry, type ValidatedExpertEntry } from './validate';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zhishi-expertstore-'));
  resetExpertStoreForTest();
});

afterEach(() => {
  resetExpertStoreForTest();
  rmSync(dir, { recursive: true, force: true });
});

function entry(overrides: Record<string, unknown> = {}): ValidatedExpertEntry {
  const r = validateEntry({
    domain: 'binary',
    kind: 'technique',
    title: '栈溢出 triage',
    applicability: '拿到崩溃现场',
    content: '正文',
    criteria: '判据',
    provenance: 'user',
    reviewer: 'alice',
    ...overrides,
  });
  if (!r.ok) throw new Error(r.errors.join());
  return r.value;
}

function seedEntry(overrides: Record<string, unknown> = {}) {
  const db = openExpertStore(dir);
  const v = entry(overrides);
  return insertEntry(db, v, computeContentHash(v));
}

describe('openExpertStore', () => {
  it('建库幂等：重复打开无副作用，hasExpertDb 反映文件存在', () => {
    expect(hasExpertDb(dir)).toBe(false);
    const db1 = openExpertStore(dir);
    const db2 = openExpertStore(dir);
    expect(db1).toBe(db2); // 连接缓存
    expect(hasExpertDb(dir)).toBe(true);
  });
});

describe('entries CRUD', () => {
  it('插入 → 按 id 取回全字段', () => {
    const e = seedEntry({ tags: 'pwn,栈' });
    const got = getEntryById(openExpertStore(dir), e.id);
    expect(got).not.toBeNull();
    expect(got!.title).toBe('栈溢出 triage');
    expect(got!.tags).toBe('pwn,栈');
    expect(got!.enabled).toBe(true);
    expect(got!.provenance).toBe('user');
    expect(got!.reviewer).toBe('alice');
    expect(got!.createdAt).toBe(got!.updatedAt);
    expect(got!.contentHash).toHaveLength(64);
  });

  it('getEntryById 未命中 → null', () => {
    expect(getEntryById(openExpertStore(dir), 999)).toBeNull();
  });

  it('updateEntry：可变字段更新 + contentHash 重算 + provenance 不可变；不存在 → null', () => {
    const e = seedEntry();
    const db = openExpertStore(dir);
    const updated = updateEntry(db, e.id, {
      title: '新标题',
      contentHash: computeContentHash(entry({ title: '新标题' })),
      enabled: false,
    }, e.updatedAt + 1000);
    expect(updated!.title).toBe('新标题');
    expect(updated!.enabled).toBe(false);
    expect(updated!.provenance).toBe('user'); // patch 无 provenance 字段（类型层不可变）
    expect(updated!.updatedAt).toBe(e.updatedAt + 1000);
    expect(updated!.createdAt).toBe(e.createdAt);
    expect(updateEntry(db, 999, { title: 'x' })).toBeNull();
  });

  it('listEntries：domain/kind/provenance 过滤', () => {
    seedEntry({ title: 'A' });
    seedEntry({ title: 'B', domain: 'pentest' });
    seedEntry({ title: 'C', provenance: 'builtin', reviewer: undefined, kind: 'sop' });
    const db = openExpertStore(dir);
    expect(listEntries(db)).toHaveLength(3);
    expect(listEntries(db, { domain: 'pentest' })).toHaveLength(1);
    expect(listEntries(db, { kind: 'sop' })).toHaveLength(1);
    expect(listEntries(db, { provenance: 'builtin' })).toHaveLength(1);
    expect(listEntries(db, { provenance: 'user' })).toHaveLength(2);
  });

  it('deleteEntry：user/promoted 可删；builtin 拒绝删；不存在报错', () => {
    const db = openExpertStore(dir);
    const user = seedEntry({ title: 'U' });
    const builtin = seedEntry({ title: 'B', provenance: 'builtin', reviewer: undefined });
    deleteEntry(db, user.id);
    expect(getEntryById(db, user.id)).toBeNull();
    expect(() => deleteEntry(db, builtin.id)).toThrow(/随包分发/);
    expect(getEntryById(db, builtin.id)).not.toBeNull(); // 拒绝后仍在
    expect(() => deleteEntry(db, 999)).toThrow(/不存在/);
  });
});

describe('drafts', () => {
  it('insertDraft → listDrafts/getDraftById → deleteDraft 流转', () => {
    const db = openExpertStore(dir);
    const v = entry();
    const d = insertDraft(db, v, computeContentHash(v), 'agent');
    expect(d.createdVia).toBe('agent');
    expect(listDrafts(db)).toHaveLength(1);
    expect(getDraftById(db, d.id)!.title).toBe('栈溢出 triage');
    expect(deleteDraft(db, d.id)).toBe(true);
    expect(deleteDraft(db, d.id)).toBe(false); // 已删
    expect(listDrafts(db)).toHaveLength(0);
    // drafts 与 entries 互不串表
    expect(listEntries(db)).toHaveLength(0);
  });
});

describe('meta', () => {
  it('set/get 幂等覆盖', () => {
    const db = openExpertStore(dir);
    expect(getExpertMeta(db, 'k')).toBeNull();
    setExpertMeta(db, 'k', 'v1');
    setExpertMeta(db, 'k', 'v2');
    expect(getExpertMeta(db, 'k')).toBe('v2');
  });
});

describe('getExpertEntryTitles（1.2.4 蒸馏追溯闭环）', () => {
  it('批量取标题；不存在/已删的 id 不进结果；空输入不碰库', () => {
    const a = seedEntry({ title: '栈溢出 triage' });
    const b = seedEntry({ title: '堆风水范式' });
    expect(getExpertEntryTitles(dir, [a.id, b.id, 999])).toEqual({
      [a.id]: '栈溢出 triage',
      [b.id]: '堆风水范式',
    });
    // expert.db 不存在 → 空表（不建库）。
    const empty = mkdtempSync(join(tmpdir(), 'zhishi-expertstore-empty-'));
    try {
      expect(getExpertEntryTitles(empty, [1])).toEqual({});
      expect(hasExpertDb(empty)).toBe(false);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
    expect(getExpertEntryTitles(dir, [])).toEqual({});
  });

  it('I3：update 记录历史，rollback 恢复旧内容', () => {
    const e = seedEntry();
    const db = openExpertStore(dir);
    const updated = updateEntry(db, e.id, { content: '新正文' }, 123);
    expect(updated?.content).toBe('新正文');
    expect(listEntryHistory(db, e.id)).toHaveLength(1);

    const restored = rollbackEntry(db, e.id);
    expect(restored?.content).toBe(e.content);
    expect(listEntryHistory(db, e.id)).toHaveLength(2);
  });

  it('I3：rollback 到指定历史版本', () => {
    const e = seedEntry();
    const db = openExpertStore(dir);
    updateEntry(db, e.id, { content: 'v2' }, 1);
    const h1 = listEntryHistory(db, e.id)[0].historyId;
    updateEntry(db, e.id, { content: 'v3' }, 2);

    const restored = rollbackEntry(db, e.id, h1, 3);
    expect(restored?.content).toBe(e.content);
  });

  it('I3：停用 + 回滚恢复 enabled', () => {
    const e = seedEntry();
    const db = openExpertStore(dir);
    updateEntry(db, e.id, { enabled: false }, 1);
    expect(getEntryById(db, e.id)?.enabled).toBe(false);

    const restored = rollbackEntry(db, e.id, undefined, 2);
    expect(restored?.enabled).toBe(true);
  });

  it('I3：历史只保留最近 50 条', () => {
    const e = seedEntry();
    const db = openExpertStore(dir);
    for (let i = 0; i < 55; i += 1) {
      updateEntry(db, e.id, { content: `v${i}` }, i + 1);
    }
    expect(listEntryHistory(db, e.id, 200)).toHaveLength(50);
  });

  it('I3：验证台账按任务取最新结果，全通过才可启用', () => {
    const e = seedEntry();
    const db = openExpertStore(dir);
    recordExpertValidation(db, { entryId: e.id, taskId: 't1', result: 'pass' }, 1);
    recordExpertValidation(db, { entryId: e.id, taskId: 't2', result: 'fail' }, 2);

    const s1 = expertValidationSummary(db, e.id);
    expect(s1).toMatchObject({ total: 2, passed: 1, failed: 1 });
    expect(isExpertValidationPassing(s1)).toBe(false);

    recordExpertValidation(db, { entryId: e.id, taskId: 't2', result: 'pass' }, 3);
    const s2 = expertValidationSummary(db, e.id);
    expect(s2).toMatchObject({ total: 2, passed: 2, failed: 0 });
    expect(isExpertValidationPassing(s2)).toBe(true);
    expect(listExpertValidations(db, e.id)).toHaveLength(3);
  });
});
