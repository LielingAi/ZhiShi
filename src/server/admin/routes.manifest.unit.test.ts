/**
 * Admin 路由注册表（W1）——锁住"单一来源"的不变量：
 *   1. 路由名唯一，且 map 覆盖全部条目；
 *   2. ACL 从本表派生：`requiredRoleFor` 对每条路由返回 manifest 里的角色；
 *   3. 非 special 路由必须有 admin-api handler；special 路由不得带 handler。
 */
import { describe, expect, it } from 'vitest';

import { requiredRoleFor } from '../auth/roles';
import { ADMIN_ROUTES, ADMIN_ROUTE_MAP, type AdminRouteMeta } from './routes.manifest';

/** 归一为统一类型（`as const` 联合里 special 条目没有 handler 字段）。 */
const ROUTES: readonly AdminRouteMeta[] = ADMIN_ROUTES;

describe('admin routes manifest（W1）', () => {
  it('路由名唯一，且 map 覆盖全部条目', () => {
    const names = ADMIN_ROUTES.map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
    expect(ADMIN_ROUTE_MAP.size).toBe(names.length);
    for (const n of names) {
      expect(ADMIN_ROUTE_MAP.get(n)?.name).toBe(n);
    }
  });

  it('ACL 从 manifest 派生：requiredRoleFor 逐条一致', () => {
    for (const r of ADMIN_ROUTES) {
      expect(requiredRoleFor(`/api/admin/${r.name}`, 'POST'), `ACL 未命中 manifest：${r.name}`).toBe(r.role);
    }
  });

  it('未登记的 admin 路由 fail closed 到 reviewer', () => {
    expect(requiredRoleFor('/api/admin/some/future-route', 'POST')).toBe('reviewer');
  });

  it('非 special 路由有 handler；special 路由不带 handler', () => {
    for (const r of ROUTES) {
      if (r.special) {
        expect(r.handler, `${r.name} 是 special，不应有 handler`).toBeUndefined();
      } else {
        expect(r.handler, `${r.name} 缺少 handler`).toMatch(/^handle[A-Z]/);
      }
    }
  });
});
