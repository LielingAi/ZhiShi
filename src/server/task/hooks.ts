/**
 * task 领域叶子钩子（避免 ops ↔ scheduler 循环依赖）：
 * - 排期变更时通知调度器 bounce（disarm + re-arm）；
 * - 桌面通知钩子由组合根（index.ts）注入实现，测试默认 no-op。
 */

export type SchedulerBounceHook = (taskId: string) => void | Promise<void>;

export interface NotifiableTask {
  id: string;
  name: string;
  notification?: { desktop: boolean; events?: string[] };
}

export type TaskNotificationEvent = 'done' | 'blocked' | 'endCondition';
export type TaskNotificationHook = (
  task: NotifiableTask,
  event: TaskNotificationEvent,
  detail?: string,
) => void | Promise<void>;

let bounceHook: SchedulerBounceHook | null = null;

export function setSchedulerBounceHook(hook: SchedulerBounceHook | null): void {
  bounceHook = hook;
}

/** 请求调度器 bounce；未注册钩子返回 false。 */
export async function requestSchedulerBounce(taskId: string): Promise<boolean> {
  if (!bounceHook) return false;
  try {
    await bounceHook(taskId);
    return true;
  } catch (err) {
    console.warn(`[task-hooks] scheduler bounce ${taskId} 失败：${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

/** 任务通知策略：desktop=false 关闭；缺省事件 done/blocked/endCondition。 */
export function shouldNotifyTask(task: NotifiableTask, event: TaskNotificationEvent): boolean {
  const cfg = task.notification;
  if (cfg?.desktop === false) return false;
  const events = cfg?.events ?? ['done', 'blocked', 'endCondition'];
  return events.includes(event);
}
