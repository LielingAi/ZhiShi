/**
 * 1.8.7 P1 团队大脑——角色三档 + admin 路由角色分类。
 *
 * 角色（随 token 下发，严格递增）：
 *   readonly  只读——档案/claims/进度/知识/SSE 订阅；
 *   operator  操作员——+ 环境生命周期、实体推进（resolve）、认领、聊天
 *             send/stop/reset、会话操作、任务写、情报更新、蒸馏、config/set；
 *   reviewer  审定人——+ 纠正（correct）、放弃（abandon）、专家审定
 *             （add/update/rm/review）、模型 key 管理、boundary/决策审批、
 *             auth 管理面本身。
 *
 * 分类纪律：
 * - 拿不准一律从紧（选更高档），并在该行的注释里点名；
 * - DEFAULT_ADMIN_ROLE / DEFAULT_ROLE = reviewer——未分类即最高档，
 *   新路由忘记登记时 fail closed（多数人用不了）而不是 fail open；
 * - 开放路由只有 GET /health 与 GET /health/ready（Rust spawn 探活 +
 *   CLI/GUI 连接前探测依赖它们零鉴权可用）。
 *
 * admin 路由的「路由 → 角色」唯一来源是 `admin/routes.manifest.ts` 的
 * `ADMIN_ROUTE_MAP`；本文件只做查询与非 admin 路由分类。
 */

import { ADMIN_ROUTE_MAP } from '../admin/routes.manifest';
import type { AuthRole } from './role-types';

export type { AuthRole };

export const AUTH_ROLES: readonly AuthRole[] = ['readonly', 'operator', 'reviewer'];

export function isAuthRole(value: string): value is AuthRole {
  return (AUTH_ROLES as readonly string[]).includes(value);
}

const ROLE_RANK: Record<AuthRole, number> = { readonly: 1, operator: 2, reviewer: 3 };

/** have 是否达到 need（readonly < operator < reviewer）。 */
export function roleAtLeast(have: AuthRole, need: AuthRole): boolean {
  return ROLE_RANK[have] >= ROLE_RANK[need];
}

// ---------------------------------------------------------------------------
// Admin 路由角色：唯一来源是 admin/routes.manifest.ts（ADMIN_ROUTE_MAP）。
// ---------------------------------------------------------------------------

/** 未登记的 admin 路由一律按最高档（fail closed）。 */
export const DEFAULT_ADMIN_ROLE: AuthRole = 'reviewer';

// ---------------------------------------------------------------------------
// 非 admin 路由分类（method + path 规则，顺序敏感：精确规则在前缀规则之前）
// ---------------------------------------------------------------------------

export type RouteAccess = AuthRole | 'open';

/** 非 admin 路由的兜底——同样 fail closed。 */
export const DEFAULT_ROLE: AuthRole = 'reviewer';

/** 聊天/会话/cron 等写操作（operator）。 */
const NON_ADMIN_OPERATOR_POSTS = new Set([
  '/health/ready/retry', // 触发 deferred init 重跑=状态变更
  '/chat/send',
  '/chat/model',
  '/chat/stop',
  '/chat/rewind',
  '/chat/queue/cancel',
  '/chat/reset',
  '/sessions/fork',
  '/sessions/new',
  '/sessions/switch',
  '/cron/execute-sync',
  // respond 角色死结的 B 案（WREN 2026-09-29 定）：路由档降到 operator 让
  // owner 能进 handler；「reviewer 任何线可答 / operator 仅答自己名下私有线」
  // 的豁免在 handler 内按 pending 所属线复核（canRespondToPending，
  // auth/line-access.ts）——共享线与归属未知线维持 reviewer-only。
  '/chat/boundary/respond',
  '/chat/decision/respond',
]);

/**
 * 路由 → 所需角色。'open' = 零鉴权（仅 GET /health 与 GET /health/ready，
 * Rust spawn 探活与 CLI/GUI 连接前探测依赖）。
 */
export function requiredRoleFor(pathname: string, method: string): RouteAccess {
  const m = method.toUpperCase();
  if (m === 'GET' && (pathname === '/health' || pathname === '/health/ready')) return 'open';
  if (pathname.startsWith('/api/admin/')) {
    const route = pathname.slice('/api/admin/'.length);
    return ADMIN_ROUTE_MAP.get(route)?.role ?? DEFAULT_ADMIN_ROLE;
  }
  if (m === 'POST' && NON_ADMIN_OPERATOR_POSTS.has(pathname)) return 'operator';
  if (m === 'GET' && pathname.startsWith('/refs/')) return 'readonly';
  // 2.1 报告打包下载（只认登记过的随机 id；readonly 档可下载自己看得到的报告）。
  if (m === 'GET' && pathname.startsWith('/report/download/')) return 'readonly';
  // 1.8.7 P4 文件传输上传：写落在环境内（界内，与 environment/push 同
  // boundary 口径，不设第二层 ask）+ 受管 spill 目录；下载第一步是 admin
  // 路由 environment/extract-file，字节取回走上面 /refs/:id（readonly）。
  if (m === 'POST' && pathname === '/api/files/upload') return 'operator';
  if (m === 'GET' && pathname === '/api/session-state') return 'readonly';
  if (m === 'GET' && pathname === '/api/loop-session/messages') return 'readonly';
  if (m === 'GET' && pathname === '/chat/stream') return 'readonly'; // SSE 订阅=只读档
  if (m === 'GET' && pathname === '/chat/queue/status') return 'readonly';
  if (m === 'GET' && pathname === '/sessions') return 'readonly';
  if (pathname.startsWith('/sessions/')) {
    if (m === 'GET') return 'readonly';
    if (m === 'DELETE' || m === 'PATCH') return 'operator';
  }
  if (m === 'GET' && pathname === '/api/workspace/files') return 'readonly';
  if (m === 'GET' && pathname === '/api/agents') return 'readonly';
  // placeholder 占位页（serveStatic 只服务它）——只读可见
  if (m === 'GET' && (pathname === '/' || pathname === '/index.html')) return 'readonly';
  return DEFAULT_ROLE;
}
