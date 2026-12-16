/**
 * TaskService（W3）——Node 单实现：list/createDirect/run 都走本地 task store + ops。
 * Rust 任务子系统（task/task_scheduler/management_api）已删除，不再有委托路径；
 * 历史 `ZHISHI_TASK_SCHEDULER=rust` 只由 runtime-ownership 回落 node，不影响本服务。
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTaskService } from './service';
import { createTaskStore } from './store';
import type { TaskScheduler } from './scheduler';

const dirs: string[] = [];

function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), 'zhishi-task-service-'));
  dirs.push(dir);
  return createTaskStore({ dataDir: dir });
}

afterEach(() => {
  for (const d of dirs.splice(0)) {
    rmSync(d, { recursive: true, force: true });
  }
});

function createInput(name: string, dispatchOrigin: 'direct' | 'system') {
  return {
    name,
    executor: 'agent',
    workspaceId: '',
    workspacePath: process.cwd(),
    taskMdContent: '# task',
    executionMode: 'once',
    dispatchOrigin,
  };
}

describe('TaskService：Node 单实现', () => {
  it('list 默认过滤 system 任务；includeSystem 时包含', async () => {
    const store = tempStore();
    const svc = createTaskService({ store, env: {} });

    expect((await svc.createDirect(createInput('user-task', 'direct'))).ok).toBe(true);
    expect((await svc.createDirect(createInput('sys-task', 'system'))).ok).toBe(true);

    const normal = await svc.list();
    expect(normal.ok).toBe(true);
    if (!normal.ok) return;
    expect(normal.tasks.map((t) => t.name)).toEqual(['user-task']);

    const all = await svc.list({ includeSystem: true });
    expect(all.ok).toBe(true);
    if (!all.ok) return;
    expect(all.tasks.map((t) => t.name).sort()).toEqual(['sys-task', 'user-task']);
    expect(all.tasks.every((t) => t.updatedAt > 0)).toBe(true);
  });

  it('createDirect 返回 taskId，run 走注入的调度器', async () => {
    const store = tempStore();
    const arm = vi.fn(async () => {});
    const svc = createTaskService({
      store,
      env: {},
      scheduler: { arm } as unknown as TaskScheduler,
    });

    const created = await svc.createDirect(createInput('run-me', 'direct'));
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const run = await svc.run(created.taskId);
    expect(run).toEqual({ ok: true });
    expect(arm).toHaveBeenCalledWith(created.taskId);
  });

  it('历史 ZHISHI_TASK_SCHEDULER=rust 不再委托：仍走本地 store', async () => {
    const store = tempStore();
    const svc = createTaskService({ store, env: { ZHISHI_TASK_SCHEDULER: 'rust' } });

    expect((await svc.createDirect(createInput('local-task', 'direct'))).ok).toBe(true);
    const list = await svc.list();
    expect(list.ok).toBe(true);
    if (list.ok) expect(list.tasks.map((t) => t.name)).toContain('local-task');
  });
});
