/**
 * I3：任务依赖图校验（创建/更新时防止自依赖与环）。
 * 只有 `dependsOn` 的“前置 → 后续”方向参与环检测；缺失节点单独报错。
 */
export interface DependencyNode {
  dependsOn?: string[];
}

export function wouldCreateDependencyCycle(
  taskId: string,
  dependsOn: readonly string[] | undefined,
  byId: ReadonlyMap<string, DependencyNode>,
): boolean {
  if (!dependsOn || dependsOn.length === 0) return false;
  const seen = new Set<string>();
  const stack = [...dependsOn];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (id === taskId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = byId.get(id);
    if (node?.dependsOn) stack.push(...node.dependsOn);
  }
  return false;
}

export function dependencyGraphError(
  taskId: string,
  dependsOn: readonly string[] | undefined,
  byId: ReadonlyMap<string, DependencyNode>,
): string | null {
  const deps = dependsOn ?? [];
  if (deps.length === 0) return null;
  const missing = deps.filter((id) => !byId.has(id));
  if (missing.length > 0) return `dependsOn 引用了不存在的任务: ${missing.join(', ')}`;
  if (wouldCreateDependencyCycle(taskId, deps, byId)) return 'dependsOn 形成循环依赖';
  return null;
}
