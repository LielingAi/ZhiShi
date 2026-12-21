/**
 * Admin 路由注册表（W1）。
 *
 * 目标：让「一个 admin 操作的契约」只有一处来源，`index.ts` 的分派从本表派生，
 * 不再为每条路由手写 `if (route === '...')`。本文件是**纯元数据**：
 * - 不 import 任何运行时模块（`AuthRole` 与 `admin-api` 都只做类型引用），可被构建脚本/测试安全加载；
 * - handler 用字符串名指向 `admin-api.ts` 的导出，保持 `admin-api` 的整体懒加载；名字在编译期校验。
 *
 * ACL（角色）由 `auth/roles.ts` 从本表派生（`requiredRoleFor` 查 `ADMIN_ROUTE_MAP`）——
 * 本文件是「admin 路由 → 角色」的唯一来源。
 *
 * 迁移策略：先接管可机械分派的路由；带特殊处理的路由（`line/*`、`auth/*`、`term/*`、
 * `persona/*`、`reload`、`model/refresh`、`readme/widget`）以 `special: true` 登记角色、
 * 但不带 handler，分派仍由 `index.ts` 特判。
 */
import type { AuthRole } from '../auth/role-types';

/**
 * `admin-api` 的值导出名（**类型查询**，不产生运行时 import）。
 * 用它做 `handler` 的类型，可以在编译期发现 handler 名拼错，而不是运行时 404。
 */
type AdminApiExport = keyof typeof import('../admin-api');

export interface AdminRouteMeta {
  /** 路由名：`POST /api/admin/<name>`。 */
  name: string;
  /** 所需最低角色。 */
  role: AuthRole;
  /** `admin-api.ts` 导出的处理函数名；`special` 路由没有 handler。 */
  handler?: AdminApiExport;
  /** 由 `index.ts` 特判/前缀代理，不参与通用分派；仅用于 ACL 聚合。 */
  special?: true;
}

export const ADMIN_ROUTES = [
  // ── 模型 ──
  { name: 'model/list', role: 'readonly', handler: 'handleModelList' },
  { name: 'model/add', role: 'reviewer', handler: 'handleModelAdd' },
  { name: 'model/remove', role: 'reviewer', handler: 'handleModelRemove' },
  { name: 'model/set-key', role: 'reviewer', handler: 'handleModelSetKey' },
  { name: 'model/set-default', role: 'reviewer', handler: 'handleModelSetDefault' },
  { name: 'model/verify', role: 'readonly', handler: 'handleModelVerify' },
  // ── 子代理 ──
  { name: 'agent/list', role: 'readonly', handler: 'handleAgentList' },
  { name: 'agent/show', role: 'readonly', handler: 'handleAgentShow' },
  { name: 'agent/add', role: 'operator', handler: 'handleAgentAdd' },
  { name: 'agent/remove', role: 'operator', handler: 'handleAgentRemove' },
  { name: 'agent/enable', role: 'operator', handler: 'handleAgentEnable' },
  { name: 'agent/disable', role: 'operator', handler: 'handleAgentDisable' },
  { name: 'agent/set', role: 'operator', handler: 'handleAgentSet' },
  // ── 环境：查询/生命周期/传输 ──
  { name: 'environment/engines', role: 'readonly', handler: 'handleEnvironmentEngines' },
  { name: 'environment/list', role: 'readonly', handler: 'handleEnvironmentList' },
  { name: 'environment/add', role: 'operator', handler: 'handleEnvironmentAdd' },
  { name: 'environment/open', role: 'operator', handler: 'handleEnvironmentOpen' },
  { name: 'environment/recipes', role: 'readonly', handler: 'handleEnvironmentRecipes' },
  { name: 'environment/up', role: 'operator', handler: 'handleEnvironmentUp' },
  { name: 'environment/down', role: 'operator', handler: 'handleEnvironmentDown' },
  { name: 'environment/rebuild', role: 'operator', handler: 'handleEnvironmentRebuild' },
  { name: 'environment/reset', role: 'operator', handler: 'handleEnvironmentReset' },
  { name: 'environment/ps', role: 'readonly', handler: 'handleEnvironmentPs' },
  { name: 'environment/discover', role: 'readonly', handler: 'handleEnvironmentDiscover' },
  { name: 'environment/image-remove', role: 'operator', handler: 'handleEnvironmentImageRemove' },
  { name: 'environment/capability-refresh', role: 'operator', handler: 'handleEnvironmentCapabilityRefresh' },
  { name: 'environment/bind-recipes', role: 'operator', handler: 'handleEnvironmentBindRecipes' },
  { name: 'environment/adopt', role: 'operator', handler: 'handleEnvironmentAdopt' },
  { name: 'environment/setup', role: 'operator', handler: 'handleEnvironmentSetup' },
  { name: 'environment/install', role: 'operator', handler: 'handleEnvironmentInstall' },
  { name: 'environment/build', role: 'operator', handler: 'handleEnvironmentBuild' },
  { name: 'environment/job/list', role: 'readonly', handler: 'handleEnvironmentJobList' },
  { name: 'environment/job/start', role: 'operator', handler: 'handleEnvironmentJobStart' },
  { name: 'environment/job/status', role: 'readonly', handler: 'handleEnvironmentJobStatus' },
  { name: 'environment/job/cancel', role: 'operator', handler: 'handleEnvironmentJobCancel' },
  { name: 'environment/rm', role: 'operator', handler: 'handleEnvironmentRm' },
  { name: 'environment/rename', role: 'operator', handler: 'handleEnvironmentRename' },
  { name: 'environment/set', role: 'operator', handler: 'handleEnvironmentSet' },
  { name: 'environment/exec', role: 'operator', handler: 'handleEnvironmentExec' },
  { name: 'environment/snapshot', role: 'operator', handler: 'handleEnvironmentSnapshot' },
  { name: 'environment/rollback', role: 'operator', handler: 'handleEnvironmentRollback' },
  { name: 'environment/extract', role: 'operator', handler: 'handleEnvironmentExtract' },
  { name: 'environment/push', role: 'operator', handler: 'handleEnvironmentPush' },
  { name: 'environment/extract-file', role: 'operator', handler: 'handleEnvironmentExtractFile' },
  { name: 'environment/select', role: 'operator', handler: 'handleEnvironmentSelect' },
  { name: 'environment/current', role: 'readonly', handler: 'handleEnvironmentCurrent' },
  // WS upgrade 端点（/api/admin/environment/term?env=...），实际由 term-pty 过闸；此处登记角色用于 ACL 聚合。
  { name: 'environment/term', role: 'operator', special: true },
  // 2.0-M1/M2/M3 路由：auth/roles.ts 尚未登记，当前 effective ACL = DEFAULT_ADMIN_ROLE(reviewer)。
  // 保持行为不变先按 reviewer 迁入；是否放宽到 operator/readonly 属安全评审事项，不在本次架构迁移内。
  { name: 'environment/merge', role: 'reviewer', handler: 'handleEnvironmentMerge' },
  { name: 'environment/prune/list', role: 'reviewer', handler: 'handleEnvironmentPruneList' },
  { name: 'environment/prune/apply', role: 'reviewer', handler: 'handleEnvironmentPruneApply' },
  { name: 'environment/peek', role: 'reviewer', handler: 'handleEnvironmentPeek' },
  { name: 'environment/xfer', role: 'reviewer', handler: 'handleEnvironmentXfer' },
  // ── 研究档案 / claims / 报告 ──
  { name: 'archive/list', role: 'readonly', handler: 'handleArchiveList' },
  { name: 'archive/correct', role: 'reviewer', handler: 'handleArchiveCorrect' },
  { name: 'archive/resolve', role: 'operator', handler: 'handleArchiveResolve' },
  { name: 'archive/abandon', role: 'reviewer', handler: 'handleArchiveAbandon' },
  { name: 'archive/op', role: 'reviewer', handler: 'handleArchiveOp' },
  { name: 'claims/read', role: 'readonly', handler: 'handleClaimsRead' },
  { name: 'report/export', role: 'readonly', handler: 'handleReportExport' },
  // ── auto-run / 战役 / claim / 会话 ──
  { name: 'auto-run/start', role: 'operator', handler: 'handleAutoRunStart' },
  { name: 'auto-run/stop', role: 'operator', handler: 'handleAutoRunStop' },
  { name: 'auto-run/show', role: 'readonly', handler: 'handleAutoRunShow' },
  { name: 'auto-run/list', role: 'readonly', handler: 'handleAutoRunList' },
  { name: 'auto-run/clear', role: 'operator', handler: 'handleAutoRunClear' },
  { name: 'campaign/list', role: 'readonly', handler: 'handleCampaignList' },
  { name: 'campaign/stop', role: 'operator', handler: 'handleCampaignStop' },
  { name: 'campaign/resume', role: 'operator', handler: 'handleCampaignResume' },
  { name: 'claim/list', role: 'readonly', handler: 'handleClaimList' },
  { name: 'claim/forget', role: 'operator', handler: 'handleClaimForget' },
  { name: 'session/mission', role: 'operator', handler: 'handleSessionMission' },
  // ── 记忆 / 研究信号 / 蒸馏 ──
  { name: 'memory/active-reminders', role: 'readonly', handler: 'handleMemoryActiveReminders' },
  { name: 'memory/reminder-feedback', role: 'operator', handler: 'handleMemoryReminderFeedback' },
  { name: 'memory/search', role: 'readonly', handler: 'handleMemorySearch' },
  { name: 'research/log', role: 'operator', handler: 'handleResearchLog' },
  { name: 'research/list', role: 'readonly', handler: 'handleResearchList' },
  { name: 'research/distilled', role: 'readonly', handler: 'handleResearchDistilled' },
  { name: 'distill/run', role: 'operator', handler: 'handleDistillRun' },
  // ── 域包清单 ──
  { name: 'domain/list', role: 'readonly', handler: 'handleDomainList' },
  { name: 'domain/check', role: 'readonly', handler: 'handleDomainCheck' },
  // ── 情报 / 记忆 ──
  { name: 'intel/status', role: 'readonly', handler: 'handleIntelStatus' },
  { name: 'memory/overview', role: 'readonly', handler: 'handleMemoryOverview' },
  // ── 配置 ──
  { name: 'config/get', role: 'readonly', handler: 'handleConfigGet' },
  { name: 'config/set', role: 'operator', handler: 'handleConfigSet' },
  // ── 情报 / 专家知识层 ──
  { name: 'intel/update', role: 'operator', handler: 'handleIntelUpdate' },
  { name: 'intel/config-update', role: 'operator', handler: 'handleIntelConfigUpdate' },
  { name: 'intel/search', role: 'readonly', handler: 'handleIntelSearch' },
  { name: 'expert/search', role: 'readonly', handler: 'handleExpertSearch' },
  { name: 'expert/list', role: 'readonly', handler: 'handleExpertList' },
  { name: 'expert/show', role: 'readonly', handler: 'handleExpertShow' },
  { name: 'expert/drafts', role: 'readonly', handler: 'handleExpertDrafts' },
  { name: 'expert/add', role: 'reviewer', handler: 'handleExpertAdd' },
  { name: 'expert/update', role: 'reviewer', handler: 'handleExpertUpdate' },
  { name: 'expert/rm', role: 'reviewer', handler: 'handleExpertRm' },
  { name: 'expert/review', role: 'reviewer', handler: 'handleExpertReview' },
  { name: 'expert/promote-prefill', role: 'reviewer', handler: 'handleExpertPromotePrefill' },
  // 未在 auth/roles.ts 登记 → 生效 ACL = reviewer；保持行为不变。
  { name: 'expert/history', role: 'reviewer', handler: 'handleExpertHistory' },
  { name: 'expert/rollback', role: 'reviewer', handler: 'handleExpertRollback' },
  { name: 'expert/validate', role: 'reviewer', handler: 'handleExpertValidate' },
  { name: 'expert/validations', role: 'reviewer', handler: 'handleExpertValidations' },
  // ── 信任账本 ──
  { name: 'trust/event', role: 'operator', handler: 'handleTrustEvent' },
  { name: 'trust/ledger', role: 'readonly', handler: 'handleTrustLedger' },
  { name: 'trust/resolve', role: 'reviewer', handler: 'handleTrustResolve' },
  { name: 'trust/reset', role: 'reviewer', handler: 'handleTrustReset' },
  { name: 'trust/import', role: 'reviewer', handler: 'handleTrustImport' },
  // ── 任务中心 ──
  { name: 'task/list', role: 'readonly', handler: 'handleTaskList' },
  { name: 'task/get', role: 'readonly', handler: 'handleTaskGet' },
  { name: 'task/read-doc', role: 'readonly', handler: 'handleTaskReadDoc' },
  { name: 'task/create-direct', role: 'operator', handler: 'handleTaskCreateDirect' },
  { name: 'task/create-from-alignment', role: 'operator', handler: 'handleTaskCreateFromAlignment' },
  { name: 'task/run', role: 'operator', handler: 'handleTaskRun' },
  { name: 'task/rerun', role: 'operator', handler: 'handleTaskRerun' },
  { name: 'task/update', role: 'operator', handler: 'handleTaskUpdate' },
  { name: 'task/update-status', role: 'operator', handler: 'handleTaskUpdateStatus' },
  { name: 'task/append-session', role: 'operator', handler: 'handleTaskAppendSession' },
  { name: 'task/archive', role: 'operator', handler: 'handleTaskArchive' },
  { name: 'task/delete', role: 'operator', handler: 'handleTaskDelete' },
  { name: 'task/write-doc', role: 'operator', handler: 'handleTaskWriteDoc' },
  // 未在 auth/roles.ts 登记 → 生效 ACL = reviewer；保持行为不变。
  { name: 'task/accept', role: 'reviewer', handler: 'handleTaskAccept' },
  // ── 文档 ──
  { name: 'help', role: 'readonly', handler: 'handleHelp' },
  // ── special：index.ts 特判/代理，仅登记角色（无 handler） ──
  { name: 'model/refresh', role: 'reviewer', special: true },
  { name: 'readme/widget', role: 'readonly', special: true },
  { name: 'reload', role: 'operator', special: true },
  { name: 'line/list', role: 'readonly', special: true },
  { name: 'line/reconcile', role: 'readonly', special: true },
  { name: 'line/share', role: 'operator', special: true },
  { name: 'line/unshare', role: 'operator', special: true },
  { name: 'auth/list', role: 'reviewer', special: true },
  { name: 'auth/add', role: 'reviewer', special: true },
  { name: 'auth/revoke', role: 'reviewer', special: true },
  { name: 'auth/enable', role: 'reviewer', special: true },
  { name: 'auth/disable', role: 'reviewer', special: true },
  { name: 'term/open', role: 'operator', special: true },
  { name: 'term/write', role: 'operator', special: true },
  { name: 'term/read', role: 'readonly', special: true },
  { name: 'term/list', role: 'readonly', special: true },
  { name: 'term/close', role: 'operator', special: true },
  { name: 'persona/read', role: 'readonly', special: true },
  { name: 'persona/write', role: 'readonly', special: true },
  // ── 系统 ──
  { name: 'status', role: 'readonly', handler: 'handleStatus' },
  { name: 'version', role: 'readonly', handler: 'handleVersion' },
] as const satisfies readonly AdminRouteMeta[];

/** 路由名 → 元数据。分派热路径只查这张表。 */
export const ADMIN_ROUTE_MAP: ReadonlyMap<string, AdminRouteMeta> = new Map(
  ADMIN_ROUTES.map((r) => [r.name, r] as const)
);
