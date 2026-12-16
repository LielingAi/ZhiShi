/**
 * 任务调度归属 —— 兼容壳。
 *
 * 判定逻辑已收敛到 `../runtime-ownership`（W0.5：把任务/蒸馏两套"谁在场"判断集中到
 * 单一来源）。保留本文件是为了让 `run-ops.ts` / `scheduler.ts` / 单测的既有 import
 * 路径零改动。新增判定请改 `runtime-ownership.ts`，不要在这里另起一套。
 */
export { taskSchedulerOwner, type TaskSchedulerOwner } from '../runtime-ownership';
