/**
 * Runtime ownership —— 「谁在驱动任务调度」的唯一判定源。
 *
 * W3 之后：Rust 侧的 task / task_scheduler / management_api 已删除，Node sidecar
 * 是**唯一**任务调度者。这里只剩两个合法值：
 *   - `node`（缺省）：sidecar 调度；
 *   - `off`：显式关闭调度，只保留手动 task run/rerun。
 *
 * 历史值 `rust` 仅作迁移兼容：收到时 warn 一次并回落 `node`（旧安装包/旧脚本
 * 仍可能设置它；Rust 调度器已不存在，回 rust 只会让任务永远不被调度）。
 */

export type TaskSchedulerOwner = 'node' | 'off';

/** 已告警过的非法/历史值——同一个值只 warn 一次，避免每次调用都刷日志。 */
const warnedValues = new Set<string>();

/**
 * 谁在驱动任务调度。
 *
 * - 未设置 / 空串 → `'node'`（sidecar 是唯一调度者）；
 * - `ZHISHI_TASK_SCHEDULER=node|off` → 原样采纳；
 * - `rust` → 历史值，warn 一次并回落 `node`（Rust 调度器已删除）；
 * - 其它非法值 → 回落 `node` 并 warn 一次（不因手误把调度关掉）。
 */
export function taskSchedulerOwner(env: NodeJS.ProcessEnv = process.env): TaskSchedulerOwner {
  const raw = env.ZHISHI_TASK_SCHEDULER;
  if (typeof raw !== 'string' || raw.trim() === '') {
    return 'node';
  }
  const value = raw.trim().toLowerCase();
  if (value === 'node' || value === 'off') {
    return value;
  }
  if (!warnedValues.has(value)) {
    warnedValues.add(value);
    if (value === 'rust') {
      console.warn(
        '[task-ownership] ZHISHI_TASK_SCHEDULER=rust 已失效（Rust 调度器已删除，W3）——回落 node',
      );
    } else {
      console.warn(
        `[task-ownership] ZHISHI_TASK_SCHEDULER=${JSON.stringify(raw)} 不是 node|off，回落 node`,
      );
    }
  }
  return 'node';
}

/** 组合视图——诊断/日志用。 */
export interface RuntimeOwnership {
  taskScheduler: TaskSchedulerOwner;
}

export function runtimeOwnership(env: NodeJS.ProcessEnv = process.env): RuntimeOwnership {
  return { taskScheduler: taskSchedulerOwner(env) };
}
