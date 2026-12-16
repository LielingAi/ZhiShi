/**
 * TaskService —— 任务域的单一访问端口。
 *
 * W3 后 Rust 侧的 task / task_scheduler / management_api 已删除，Node sidecar 是
 * **唯一**任务实现与调度者。本端口只做一层窄接口，供蒸馏弧等调用方使用，
 * 底层直接走 `task/store + ops + run-ops`（与 `admin-api` 同一条实现）。
 *
 * 依赖可注入（store/scheduler/env），便于单测不碰真实数据目录与调度器。
 */

import { createTaskStore, type Task, type TaskStore } from './store';
import { taskCreateDirect } from './ops';
import type { TaskScheduler } from './scheduler';

/** 列表行：调用方（蒸馏）只依赖这几个字段，避免把整条 Task 泄漏出去。 */
export interface TaskServiceRow {
  name: string;
  status?: string;
  /** ms epoch。 */
  updatedAt: number;
  deleted: boolean;
  dispatchOrigin?: string;
}

export type TaskServiceList =
  | { ok: true; tasks: TaskServiceRow[] }
  | { ok: false; error: string };

export type TaskServiceCreate =
  | { ok: true; taskId: string }
  | { ok: false; error: string };

export type TaskServiceRun = { ok: true } | { ok: false; error: string };

/** create-direct 的调用面（当前仅蒸馏系统的 recurring 任务使用）。 */
export interface TaskServiceCreateInput {
  name: string;
  executor: string;
  workspaceId: string;
  workspacePath: string;
  taskMdContent: string;
  executionMode: string;
  intervalMinutes?: number;
  runMode?: string;
  dispatchOrigin?: string;
}

export interface TaskServiceDeps {
  env?: NodeJS.ProcessEnv;
  /** 注入 store（单测传临时目录）；缺省每次新建（TaskStore 无内存缓存）。 */
  store?: TaskStore;
  /** 注入调度器（单测用）；缺省走 `taskRun` 的进程内单例。 */
  scheduler?: TaskScheduler;
}

export interface TaskService {
  list(opts?: { includeSystem?: boolean }): Promise<TaskServiceList>;
  createDirect(input: TaskServiceCreateInput): Promise<TaskServiceCreate>;
  run(id: string): Promise<TaskServiceRun>;
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function toRow(task: Task): TaskServiceRow {
  return {
    name: task.name,
    status: task.status,
    updatedAt: task.updatedAt,
    deleted: task.deleted,
    dispatchOrigin: task.dispatchOrigin,
  };
}

/**
 * 构造任务服务。Node 单实现：list/createDirect/run 都走本地 task store + ops。
 */
export function createTaskService(deps: TaskServiceDeps = {}): TaskService {
  const env = deps.env ?? process.env;
  const store = (): TaskStore => deps.store ?? createTaskStore();

  return {
    async list(opts) {
      try {
        const tasks = await store().load();
        const rows = tasks.map(toRow);
        return {
          ok: true,
          tasks: opts?.includeSystem ? rows : rows.filter((r) => r.dispatchOrigin !== 'system'),
        };
      } catch (err) {
        return { ok: false, error: errText(err) };
      }
    },

    async createDirect(input) {
      try {
        const res = await taskCreateDirect(store(), { ...input });
        if (!res.ok) return { ok: false, error: res.error };
        const id = (res as { task?: { id?: unknown } }).task?.id;
        if (typeof id !== 'string') return { ok: false, error: 'create-direct returned no task id' };
        return { ok: true, taskId: id };
      } catch (err) {
        return { ok: false, error: errText(err) };
      }
    },

    async run(id) {
      try {
        // 动态 import：run-ops → scheduler → cron/routes 会经 distill-runner 回到本模块，
        // 静态 import 会形成 depcruise 循环；按调用点懒加载即可解环（run 只在播种/手动触发时走）。
        const { taskRun } = await import('./run-ops');
        const runDeps = deps.scheduler
          ? { store: store(), env, scheduler: deps.scheduler }
          : { store: store(), env };
        const res = await taskRun(runDeps, { id });
        return res.ok ? { ok: true } : { ok: false, error: res.error };
      } catch (err) {
        return { ok: false, error: errText(err) };
      }
    },
  };
}
