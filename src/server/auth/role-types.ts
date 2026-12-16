/**
 * 角色枚举的中立定义（不依赖任何模块）。
 *
 * 放在独立文件是为了让 `auth/roles.ts`（ACL 引擎）与 `admin/routes.manifest.ts`
 * （路由/角色目录）都能引用它而不产生运行时循环：
 *   - roles.ts 运行时依赖 manifest（requiredRoleFor 查表）；
 *   - manifest 只*类型*依赖本文件；
 *   - role-types 不依赖任何模块。
 */
export type AuthRole = 'readonly' | 'operator' | 'reviewer';
