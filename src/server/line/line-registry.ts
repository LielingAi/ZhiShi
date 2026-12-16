/**
 * LineRegistry（W2，第一步：只读投影 + 对账）。
 *
 * 背景（架构审计）：一条研究线的身份分散在
 *   - `env-selection.json`（workspace → 选定环境）
 *   - `env-sessions.json`（(workspace, 归属段, envKey) → loopSessionId）
 *   - `line-ownership.json`（loopSessionId → owner/shared）
 * 三个存储里，读写点散落在 chat-engine / admin-api / routes / system-prompt 等处，
 * 一致性靠各调用点手工编排。
 *
 * 本模块先提供**只读**的统一视图与对账，不改变任何写入路径：
 *   - `resolveWorkspaceLine`：workspace 当前选择 → envKey → 绑定的线（含双形态 workspace 兜底）
 *   - `describeLine`：loopSessionId → (workspace, envKey, owner/shared)
 *   - `reconcileLines`：报告重复绑定 / 选择悬空 / 线缺归属
 *
 * 后续步骤再把写入（select/reset/restore/fork/share）收进本模块并让调用点改经这里。
 */
import {
  envKeyForSelection,
  findEnvKeyForLoopSession,
  getEnvSessionLine,
  loadEnvSessionsMap,
  normalizeWorkspaceKey,
  removeEnvSessionLine,
  removeEnvSessionsForEnvId,
  renameEnvSessionEnvId,
  retargetEnvSessionLines,
  setEnvSessionLine,
  SHARED_LINE_SEGMENT,
  type EnvSessionsMap,
} from '../environment/env-sessions';
import {
  getWorkspaceSelectionRecord,
  loadSelectionStore,
  HOST_SELECTION,
  type EnvSelection,
  type EnvSelectionStore,
} from '../environment/selection';
import {
  ensureLineOwner,
  getLineOwnership,
  getLineOwnershipFromStore,
  loadLineOwnershipStore,
  type LineOwnershipStore,
} from '../loop/line-ownership';

/** 线 id 的规范形态 = loopSessionId。 */
export type LineId = string;

/** 一条线的只读投影。`workspace` 使用 env-sessions 的规范化形态（正斜杠）。 */
export interface LineRecord {
  id: LineId;
  workspace: string;
  envKey: string;
  owner?: string;
  shared: boolean;
  updatedAt: string;
}

/** workspace 当前选择 + 绑定的线。 */
export interface LineResolution {
  /** 实际命中的 workspace 形态（可能是斜杠兜底后的形态）。 */
  workspace: string;
  selection: EnvSelection;
  envKey: string;
  line?: LineRecord;
}

export interface LineRegistryDeps {
  selectionStore?: EnvSelectionStore;
  envSessions?: EnvSessionsMap;
  ownership?: LineOwnershipStore;
  /**
   * 环境条目是否仍存在（悬空判定）。缺省不判；chat-engine 传入
   * `findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), id)` 以保持
   * “选了环境但条目已删 → 回退另一斜杠形态 → host”的既有语义。
   */
  isEnvEntryValid?: (envId: string) => boolean;
}

export type LineIssueKind = 'duplicate-line' | 'selection-without-line' | 'line-without-ownership';

export interface LineIssue {
  kind: LineIssueKind;
  detail: string;
  workspace?: string;
  envKey?: string;
  lineId?: string;
}

export interface LineReconcileReport {
  checkedWorkspaces: number;
  checkedLines: number;
  issues: LineIssue[];
}

/** 解析 env-sessions 行键：三段式 `ws::segment::envKey` 或旧两段式 `ws::envKey`。 */
function parseLineKey(key: string): { workspace: string; segment?: string; envKey: string } | null {
  const first = key.indexOf('::');
  if (first < 0) return null;
  const workspace = key.slice(0, first);
  const rest = key.slice(first + 2);
  const second = rest.indexOf('::');
  if (second < 0) return { workspace, envKey: rest };
  return { workspace, segment: rest.slice(0, second), envKey: rest.slice(second + 2) };
}

export interface WorkspaceSelectionResolution {
  /** 实际命中的 workspace 形态（可能是斜杠兜底后的形态）。 */
  workspace: string;
  selection: EnvSelection;
  envKey: string;
}

/**
 * workspace 的选择记录：先原形态，再斜杠兜底另一形态，都没有 → host。
 * env 选定但条目悬空（`isEnvEntryValid` 返回 false）视同“该形态无记录”，
 * 与 chat-engine.resolveSessionEnvKey 的既有语义一致。
 */
function pickWorkspaceSelection(
  store: EnvSelectionStore,
  workspace: string,
  isEnvEntryValid?: (envId: string) => boolean,
): { workspace: string; selection: EnvSelection } {
  const acceptable = (record?: { selection: EnvSelection }): { selection: EnvSelection } | undefined => {
    if (!record) return undefined;
    if (record.selection.kind === 'env' && isEnvEntryValid && !isEnvEntryValid(record.selection.id)) {
      return undefined;
    }
    return record;
  };
  const own = acceptable(getWorkspaceSelectionRecord(store, workspace));
  if (own) return { workspace, selection: own.selection };
  const alt = workspace.includes('/') ? workspace.replace(/\//g, '\\') : workspace.replace(/\\/g, '/');
  if (alt === workspace) return { workspace, selection: HOST_SELECTION };
  const altRecord = acceptable(getWorkspaceSelectionRecord(store, alt));
  if (altRecord) return { workspace: alt, selection: altRecord.selection };
  return { workspace, selection: HOST_SELECTION };
}

/**
 * 只解析 workspace → (selection, envKey)；不读 env-sessions/ownership。
 * 供 `chat-engine.resolveSessionEnvKey` 等只关心键的调用点复用。
 */
export function resolveWorkspaceSelection(
  workspace: string,
  deps: LineRegistryDeps = {},
): WorkspaceSelectionResolution {
  const store = deps.selectionStore ?? loadSelectionStore();
  const picked = pickWorkspaceSelection(store, workspace, deps.isEnvEntryValid);
  return {
    workspace: picked.workspace,
    selection: picked.selection,
    envKey: envKeyForSelection(picked.selection),
  };
}

function depsOf(deps: LineRegistryDeps): {
  selectionStore: EnvSelectionStore;
  envSessions: EnvSessionsMap;
  ownership: LineOwnershipStore;
} {
  return {
    selectionStore: deps.selectionStore ?? loadSelectionStore(),
    envSessions: deps.envSessions ?? loadEnvSessionsMap(),
    ownership: deps.ownership ?? loadLineOwnershipStore(),
  };
}

function toLineRecord(
  id: LineId,
  workspace: string,
  envKey: string,
  updatedAt: string,
  ownership: LineOwnershipStore,
): LineRecord {
  const own = getLineOwnershipFromStore(ownership, id);
  return {
    id,
    workspace: normalizeWorkspaceKey(workspace),
    envKey,
    ...(own?.owner ? { owner: own.owner } : {}),
    shared: own?.shared === true,
    updatedAt,
  };
}

/** workspace 当前选择解析到的那条线。 */
export function resolveWorkspaceLine(
  workspace: string,
  opts: { actor?: string } = {},
  deps: LineRegistryDeps = {},
): LineResolution {
  const base = resolveWorkspaceSelection(workspace, deps);
  const envSessions = deps.envSessions ?? loadEnvSessionsMap();
  const ownership = deps.ownership ?? loadLineOwnershipStore();
  const bound = getEnvSessionLine(envSessions, base.workspace, base.envKey, opts.actor ? { actor: opts.actor } : undefined);
  if (!bound) return { workspace: base.workspace, selection: base.selection, envKey: base.envKey };
  return {
    workspace: base.workspace,
    selection: base.selection,
    envKey: base.envKey,
    line: toLineRecord(bound.loopSessionId, base.workspace, base.envKey, bound.updatedAt, ownership),
  };
}

/** loopSessionId → 线投影（扫 env-sessions 反查 workspace/envKey/归属段）。 */
export function describeLine(lineId: LineId, deps: LineRegistryDeps = {}): LineRecord | undefined {
  const d = depsOf(deps);
  for (const [key, entry] of Object.entries(d.envSessions.lines)) {
    if (entry.loopSessionId !== lineId) continue;
    const parsed = parseLineKey(key);
    if (!parsed) continue;
    const record = toLineRecord(lineId, parsed.workspace, parsed.envKey, entry.updatedAt, d.ownership);
    if (parsed.segment === SHARED_LINE_SEGMENT) {
      return { ...record, shared: true };
    }
    if (parsed.segment && !record.owner) return { ...record, owner: parsed.segment };
    return record;
  }
  return undefined;
}

/** (workspace, loopSessionId) → envKey（纯反查；批量注解用，可注入已加载的 map）。 */
export function envKeyForLine(
  workspace: string,
  lineId: LineId,
  deps: LineRegistryDeps = {},
): string | null {
  const envSessions = deps.envSessions ?? loadEnvSessionsMap();
  return findEnvKeyForLoopSession(envSessions, workspace, lineId);
}

export interface LineMappingWrite {
  workspace: string;
  envKey: string;
  loopSessionId: LineId;
  /** 归属段：私有线 = owner actor 名，共享线 = 'shared'。 */
  segment: string;
  /** token actor 名：首次写盘补登 owner（不覆盖既有归属）。 */
  ownerActor?: string;
}

/**
 * 写分线映射：`(workspace, segment, envKey) → loopSessionId`。
 * 可选先补登 owner（仅首次，不覆盖既有）。这是 env-sessions 写入的统一入口，
 * `chat-engine.persistEnvSessionLine` 已改经此（行为等价）。
 */
/** 双读窗口（默认开；`ZHISHI_LINE_DUAL_READ=0` 关闭）：写后检查重复绑定，仅告警不阻塞。 */
const DUAL_READ_CHECK = process.env.ZHISHI_LINE_DUAL_READ !== '0';

function duplicateLineRows(map: unknown, lineId: LineId): number {
  const lines = (map as { lines?: Record<string, { loopSessionId?: string }> } | undefined)?.lines ?? {};
  let n = 0;
  for (const l of Object.values(lines)) if (l?.loopSessionId === lineId) n += 1;
  return n;
}

/** 断言某线未出现在多行（重复绑定 = 身份不变量违反）。非致命，只告警。 */
export function assertNoDuplicateLine(lineId: LineId): void {
  if (!DUAL_READ_CHECK) return;
  const n = duplicateLineRows(loadEnvSessionsMap(), lineId);
  if (n > 1) {
    console.error(`[line-registry] duplicate-line invariant violated: ${lineId} bound in ${n} rows`);
  }
}

export async function persistLineMapping(w: LineMappingWrite): Promise<void> {
  if (w.ownerActor) await ensureLineOwner(w.loopSessionId, w.ownerActor);
  await setEnvSessionLine(w.workspace, w.envKey, w.loopSessionId, undefined, w.segment);
  assertNoDuplicateLine(w.loopSessionId);
}

/** 删分线映射（reset 一致性：防 reset 后旧历史按映射复活）。归属段由 LineRegistry 解析。 */
export async function removeLineMapping(w: {
  workspace: string;
  envKey: string;
  lineId: LineId;
  actorName: string;
}): Promise<void> {
  const segment = lineSegmentFor(w.lineId, w.actorName);
  await removeEnvSessionLine(w.workspace, w.envKey, undefined, segment);
  assertNoDuplicateLine(w.lineId);
}

/** 把某线的全部映射行重挂到新归属段（share/unshare；无命中不写盘）。 */
export async function retargetLineSegment(lineId: LineId, segment: string): Promise<void> {
  await retargetEnvSessionLines(lineId, segment);
  assertNoDuplicateLine(lineId);
}

/** 环境删除：清所有 workspace 下该 env 的分线映射（批量写入口）。 */
export async function removeLineMappingsForEnv(envId: string, path?: string): Promise<void> {
  await removeEnvSessionsForEnvId(envId, path);
}

/** 环境合并/改名：把 old env 的映射改挂 new（现存者优先；批量写入口）。 */
export async function renameLineMappingsEnvId(oldId: string, newId: string, path?: string): Promise<void> {
  await renameEnvSessionEnvId(oldId, newId, path);
}

/** 读某 workspace/envKey 下调用方能接的线（私有键 → 共享键 → 旧键）。 */
export function resolveBoundLine(
  input: { workspace: string; envKey: string; actor?: string },
  deps: LineRegistryDeps = {},
): { loopSessionId: string; updatedAt: string } | null {
  const map = deps.envSessions ?? loadEnvSessionsMap();
  const line = getEnvSessionLine(map, input.workspace, input.envKey, input.actor ? { actor: input.actor } : undefined);
  return line ? { loopSessionId: line.loopSessionId, updatedAt: line.updatedAt } : null;
}

/** 线的归属段：共享线 → 'shared'；私有线 → owner（未登记 → 当前操作者）。 */
export function lineSegmentFor(lineId: LineId, actorName: string, ownership?: LineOwnershipStore): string {
  const own = ownership ? getLineOwnershipFromStore(ownership, lineId) : getLineOwnership(lineId);
  if (own?.shared) return SHARED_LINE_SEGMENT;
  return own?.owner ?? actorName;
}

/** 首次登归属（仅 token actor；local 保持「归属未知」旧语义）。 */
export async function claimLineOwner(w: {
  lineId: LineId;
  actorName: string;
  actorIsToken: boolean;
}): Promise<void> {
  if (!w.actorIsToken) return;
  await ensureLineOwner(w.lineId, w.actorName);
}

/**
 * 事务：绑定当前线到 (workspace, envKey)——补登 owner（token）+ 按归属段写映射。
 * restore/switch 的新线铸造与旧线回填都经此，调用方不再自己算 segment。
 */
export async function bindLine(w: {
  workspace: string;
  envKey: string;
  lineId: LineId;
  actorName: string;
  actorIsToken: boolean;
}): Promise<void> {
  await claimLineOwner({ lineId: w.lineId, actorName: w.actorName, actorIsToken: w.actorIsToken });
  const segment = lineSegmentFor(w.lineId, w.actorName);
  await setEnvSessionLine(w.workspace, w.envKey, w.lineId, undefined, segment);
  assertNoDuplicateLine(w.lineId);
}

/**
 * 对账：报告三类不一致（只读，不改盘）。
 *  - duplicate-line：同一 loopSessionId 绑在多行（身份违反“一条线只属一个环境”）；
 *  - selection-without-line：workspace 选了非 host 环境但没有绑定线；
 *  - line-without-ownership：线存在但缺 ownership 记录（归属未知）。
 */
export function reconcileLines(deps: LineRegistryDeps = {}): LineReconcileReport {
  const d = depsOf(deps);
  const issues: LineIssue[] = [];
  const byLine = new Map<string, Array<{ workspace: string; envKey: string }>>();

  for (const [key, entry] of Object.entries(d.envSessions.lines)) {
    const parsed = parseLineKey(key);
    if (!parsed) continue;
    const rows = byLine.get(entry.loopSessionId) ?? [];
    rows.push({ workspace: parsed.workspace, envKey: parsed.envKey });
    byLine.set(entry.loopSessionId, rows);
    if (!getLineOwnershipFromStore(d.ownership, entry.loopSessionId)) {
      issues.push({
        kind: 'line-without-ownership',
        detail: 'line has no ownership record',
        workspace: parsed.workspace,
        envKey: parsed.envKey,
        lineId: entry.loopSessionId,
      });
    }
  }

  for (const [lineId, rows] of byLine) {
    if (rows.length > 1) {
      issues.push({
        kind: 'duplicate-line',
        detail: `line bound in ${rows.length} rows`,
        lineId,
        workspace: rows[0]?.workspace,
        envKey: rows[0]?.envKey,
      });
    }
  }

  const workspaces = Object.keys(d.selectionStore.workspaces);
  for (const ws of workspaces) {
    const record = d.selectionStore.workspaces[ws];
    if (!record || record.selection.kind === 'host') continue;
    const envKey = envKeyForSelection(record.selection);
    if (!getEnvSessionLine(d.envSessions, ws, envKey)) {
      issues.push({
        kind: 'selection-without-line',
        detail: 'selection has no bound line',
        workspace: ws,
        envKey,
      });
    }
  }

  return { checkedWorkspaces: workspaces.length, checkedLines: byLine.size, issues };
}
