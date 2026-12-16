/**
 * I3：task accept —— verifying → done 的正式验收路径。
 * 用内存 fake store（不碰真实 tasks.jsonl），信任账本写临时 memory.db。
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetMemoryStoreForTest } from 'zhishi-memory-core/store';
import { taskAccept } from './ops';
import type { Task, TaskStore } from './store';

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'zhishi-task-accept-'));
  resetMemoryStoreForTest();
});

afterEach(() => {
  resetMemoryStoreForTest();
  rmSync(dataDir, { recursive: true, force: true });
});

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    name: '验收测试',
    executor: 'agent',
    workspaceId: '',
    workspacePath: '',
    executionMode: 'once',
    sessionIds: [],
    status: 'verifying',
    tags: [],
    createdAt: 1,
    updatedAt: 1,
    statusHistory: [],
    dispatchOrigin: 'direct',
    deleted: false,
    ...overrides,
  };
}

function makeStore(initial: Task) {
  let current = initial;
  const store = {
    dataDir,
    get: async () => current,
    mutate: async (_id: string, fn: (task: Task) => Task | null) => {
      const next = fn(current);
      if (next) current = next;
      return current;
    },
  } as unknown as TaskStore;
  return { store, current: () => current };
}

describe('I3 task accept', () => {
  it('verifying → done，记录验收人/备注/产物哈希', async () => {
    const { store, current } = makeStore(makeTask());
    const hash = 'a'.repeat(64);
    const res = await taskAccept(
      store,
      { id: 't1', note: '已核对报告', artifactHash: hash },
      { actorName: 'alice' },
    );

    expect(res.ok).toBe(true);
    const task = current();
    expect(task.status).toBe('done');
    expect(task.acceptance).toEqual({
      by: 'alice',
      at: expect.any(Number),
      note: '已核对报告',
      artifactHash: hash,
    });
  });

  it('非 verifying（running）拒绝验收', async () => {
    const { store } = makeStore(makeTask({ status: 'running' }));
    const res = await taskAccept(store, { id: 't1' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('accept_requires_verifying');
  });

  it('非法 artifactHash 拒绝', async () => {
    const { store } = makeStore(makeTask());
    const res = await taskAccept(store, { id: 't1', artifactHash: 'not-a-hash' });
    expect(res.ok).toBe(false);
  });
});
