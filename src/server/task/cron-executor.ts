/**
 * 任务调度器的缺省执行器：把一 tick 派发给 `/cron/execute-sync` 的编排
 * （`cron/routes.ts` 的 `runCronExecuteSync`，HTTP 壳与调度器共用同一实现）。
 *
 * 为什么单独成文件（架构边界）：执行器依赖 `cron/routes.ts`，而 `cron/routes.ts`
 * 又会（动态）拉入 `memory/distill-runner` → `task/service` → `run-ops` → `scheduler`。
 * 若把执行器放在 `task/scheduler.ts` 里，就会形成
 *   scheduler → cron/routes → distill-runner → service → run-ops → scheduler
 * 的循环。把执行器移到本模块后，`task/scheduler.ts`（领域）不再依赖传输/编排层，
 * 由组合根（`index.ts` 启动时）通过 `getTaskScheduler(store, cronTurnExecutor)` 注入。
 */

import type { DispatchExecutor } from './scheduler';

/** 仅用于类型收窄（避免把 routes 的类型图静态拉进来）。 */
type CronPayload = import('../cron/routes').CronExecutePayload;

export const cronTurnExecutor: DispatchExecutor = async (task, dispatch, signal) => {
  const startedAt = Date.now();
  const { runCronExecuteSync } = await import('../cron/routes');
  const payload = {
    taskId: dispatch.taskId,
    // 注意：调度器给的 prompt 已经是完整首消息（`执行任务：…` / `/task-implement …`），
    // 路由会再包一层 <system-reminder><CRON_TASK>…，与旧 Rust 链路同形。
    prompt: dispatch.prompt,
    sessionId: dispatch.sessionId,
    isFirstExecution: dispatch.isFirstExecution,
    aiCanExit: dispatch.aiCanExit,
    // DispatchPayload 里这些是宽类型（string），路由侧是窄 union —— 边界处收窄，
    // 值本身来自 Task 行（写路径已按同样的枚举校验过）。
    permissionMode: dispatch.permissionMode === '' ? undefined : (dispatch.permissionMode as CronPayload['permissionMode']),
    model: dispatch.model,
    providerId: dispatch.providerId,
    runtime: dispatch.runtime as CronPayload['runtime'],
    runtimeConfig: dispatch.runtimeConfig as CronPayload['runtimeConfig'],
    runMode: dispatch.runMode,
    intervalMinutes: dispatch.intervalMinutes,
    executionNumber: dispatch.executionNumber,
    // S5 核心：任务自己的工作区。空串**不发送**（路由侧把"缺字段"和"空串"
    // 当同一件事：回落 sidecar 启动工作区 + warn），这样旧 Rust 调度器发的
    // payload 与新调度器发的在 wire 上同形。
    ...(dispatch.workspacePath ? { workspacePath: dispatch.workspacePath } : {}),
  };
  const result = await runCronExecuteSync(payload, signal ? { signal } : {});

  const durationMs = Date.now() - startedAt;
  const body = result.body;
  if (body.success !== true) {
    return {
      ok: false,
      // 错误串原样带回：`Provider '…' has no API Key` 这类前缀是调度器判定
      // "永久失败 → 转 blocked" 的依据，不能包装掉。
      error: typeof body.error === 'string' ? body.error : `cron execute-sync failed (HTTP ${result.status})`,
      durationMs,
    };
  }
  return {
    ok: true,
    ...(body.aiRequestedExit === true ? { aiRequestedExit: true } : {}),
    ...(typeof body.exitReason === 'string' ? { exitReason: body.exitReason } : {}),
    ...(typeof body.outputText === 'string' ? { outputText: body.outputText } : {}),
    ...(typeof body.sessionId === 'string' ? { sessionId: body.sessionId } : {}),
    durationMs,
  };
};
