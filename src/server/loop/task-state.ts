/**
 * I1：按 loop 线的任务状态层（与“研究档案/知识”分开）。
 *
 * 档案回答“已知什么”，任务状态回答“这次做到哪、试过什么、下一步必须满足什么”。
 * 存 memory.db 的 task_state 表（同一连接，避免再走整文件 JSON）。
 * 写入用 version 做乐观并发；渲染进 system prompt 时有硬顶。
 */
import { openTrustDb } from 'zhishi-memory-core/store';

export type TaskVerificationState = 'verified' | 'unverified' | 'failed';

export interface TaskNegativeEvidence {
  attempt: string;
  reason: string;
  at: number;
}

export interface TaskState {
  lineId: string;
  envId?: string;
  target?: string;
  goal?: string;
  criteria: string[];
  constraints: string[];
  negativeEvidence: TaskNegativeEvidence[];
  nextConstraints: string[];
  verificationState?: TaskVerificationState;
  version: number;
  updatedAt: number;
}

export interface TaskStatePatch {
  envId?: string;
  target?: string;
  goal?: string;
  criteria?: string[];
  constraints?: string[];
  negativeEvidence?: TaskNegativeEvidence[];
  nextConstraints?: string[];
  verificationState?: TaskVerificationState;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS task_state (
    line_id TEXT PRIMARY KEY,
    env_id TEXT,
    verification_state TEXT,
    state_json TEXT NOT NULL,
    version INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_task_state_env ON task_state(env_id);
`;

let dataDirResolver: (() => string) | undefined;

/**
 * 显式启用任务状态持久化（服务端启动时注册）。
 * 未注册 → load 返回 null / save 返回 false（测试与不需要该层的宿主零副作用）。
 */
export function setTaskStateDataDirResolver(resolver: (() => string) | undefined): void {
  dataDirResolver = resolver;
}

function taskStateBaseDir(baseDir?: string): string | undefined {
  return baseDir ?? dataDirResolver?.();
}

function dbFor(baseDir?: string) {
  const dir = taskStateBaseDir(baseDir);
  if (!dir) return null;
  const database = openTrustDb(dir);
  // CREATE IF NOT EXISTS is cheap; avoid a process-level cache so deleting the
  // data dir (tests / reset) can never leave us without the table.
  database.exec(SCHEMA);
  return database;
}

function emptyState(lineId: string): TaskState {
  return {
    lineId,
    criteria: [],
    constraints: [],
    negativeEvidence: [],
    nextConstraints: [],
    version: 0,
    updatedAt: 0,
  };
}

export function loadTaskState(lineId: string, baseDir?: string): TaskState | null {
  const database = dbFor(baseDir);
  if (!database) return null;
  const row = database
    .prepare('SELECT state_json, version, updated_at FROM task_state WHERE line_id = ?')
    .get(lineId) as { state_json: string; version: number; updated_at: number } | undefined;
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.state_json) as TaskState;
    return {
      ...emptyState(lineId),
      ...parsed,
      lineId,
      version: row.version,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

/**
 * 保存状态。expectedVersion 提供时做乐观并发：版本不一致返回 false（调用方重读）。
 */
export function saveTaskState(
  state: TaskState,
  baseDir?: string,
  expectedVersion?: number,
): boolean {
  const database = dbFor(baseDir);
  if (!database) return false;
  const current = loadTaskState(state.lineId, baseDir);
  if (expectedVersion !== undefined && (current?.version ?? 0) !== expectedVersion) {
    return false;
  }
  const next: TaskState = {
    ...state,
    version: (current?.version ?? 0) + 1,
    updatedAt: Date.now(),
  };
  database.prepare(
    `INSERT INTO task_state (line_id, env_id, verification_state, state_json, version, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(line_id) DO UPDATE SET
       env_id = excluded.env_id,
       verification_state = excluded.verification_state,
       state_json = excluded.state_json,
       version = excluded.version,
       updated_at = excluded.updated_at`,
  ).run(
    next.lineId,
    next.envId ?? null,
    next.verificationState ?? null,
    JSON.stringify(next),
    next.version,
    next.updatedAt,
  );
  return true;
}

export function upsertTaskState(
  lineId: string,
  patch: TaskStatePatch,
  baseDir?: string,
): TaskState {
  const current = loadTaskState(lineId, baseDir) ?? emptyState(lineId);
  const next: TaskState = {
    ...current,
    ...patch,
    lineId,
    criteria: patch.criteria ?? current.criteria,
    constraints: patch.constraints ?? current.constraints,
    negativeEvidence: patch.negativeEvidence ?? current.negativeEvidence,
    nextConstraints: patch.nextConstraints ?? current.nextConstraints,
  };
  saveTaskState(next, baseDir, current.version);
  return next;
}

export function setTaskVerificationState(
  lineId: string,
  state: TaskVerificationState,
  baseDir?: string,
): TaskState {
  return upsertTaskState(lineId, { verificationState: state }, baseDir);
}

export function recordTaskNegativeEvidence(
  lineId: string,
  evidence: { attempt: string; reason: string },
  baseDir?: string,
): TaskState {
  const current = loadTaskState(lineId, baseDir) ?? emptyState(lineId);
  // 同一条死路重复命中不重复记账：否则模型可以靠“重复失败”伪装进展。
  const duplicate = current.negativeEvidence.some(
    (e) => e.attempt === evidence.attempt && e.reason === evidence.reason,
  );
  if (duplicate) return current;
  const negativeEvidence = [
    ...current.negativeEvidence,
    { attempt: evidence.attempt, reason: evidence.reason, at: Date.now() },
  ].slice(-20);
  return upsertTaskState(lineId, { negativeEvidence }, baseDir);
}

export function appendTaskNextConstraint(
  lineId: string,
  text: string,
  baseDir?: string,
): TaskState {
  const current = loadTaskState(lineId, baseDir) ?? emptyState(lineId);
  const trimmed = text.trim();
  if (!trimmed) return current;
  const nextConstraints = [...current.nextConstraints.filter((c) => c !== trimmed), trimmed].slice(-10);
  return upsertTaskState(lineId, { nextConstraints }, baseDir);
}

const VERIFICATION_LABEL: Record<TaskVerificationState, string> = {
  verified: '已验证',
  unverified: '未验证',
  failed: '验证失败',
};

/**
 * 渲染成 prompt 段。空状态返回 ''（零注入）；超 maxChars 截断并显式标记。
 */
export function renderTaskStateForInjection(state: TaskState, maxChars = 1200): string {
  const one = (s: string) => s.replace(/\s+/g, ' ').trim();
  const hasContent =
    !!state.goal ||
    !!state.target ||
    state.criteria.length > 0 ||
    state.constraints.length > 0 ||
    state.negativeEvidence.length > 0 ||
    state.nextConstraints.length > 0;
  if (!hasContent) return '';

  const lines: string[] = ['<task-state>'];
  if (state.goal) lines.push(`目标：${one(state.goal)}`);
  if (state.envId || state.target) {
    lines.push(`适用：${[state.envId ? `env=${state.envId}` : '', state.target ? `target=${one(state.target)}` : ''].filter(Boolean).join(' ')}`);
  }
  if (state.criteria.length > 0) lines.push(`验收：${state.criteria.map(one).join('；')}`);
  if (state.constraints.length > 0) lines.push(`约束：${state.constraints.map(one).join('；')}`);
  if (state.nextConstraints.length > 0) lines.push(`下一步必须满足：${state.nextConstraints.map(one).join('；')}`);
  if (state.negativeEvidence.length > 0) {
    const neg = state.negativeEvidence.slice(-5).map((e) => `${one(e.attempt)} → ${one(e.reason)}`);
    lines.push(`已排除：${neg.join('；')}`);
  }
  lines.push(`验证：${state.verificationState ? VERIFICATION_LABEL[state.verificationState] : '未记录'}`);
  lines.push('</task-state>');

  const out = lines.join('\n');
  return out.length > maxChars ? `${out.slice(0, Math.max(0, maxChars - 1))}…` : out;
}

/**
 * 空转时注入的“别重复”提醒：只取负证据与下一轮约束，避免和大段系统提示重复。
 */
export function renderDeadEndNudge(state: TaskState, maxChars = 600): string {
  const one = (s: string) => s.replace(/\s+/g, ' ').trim();
  const lines: string[] = [];
  if (state.negativeEvidence.length > 0) {
    const neg = state.negativeEvidence.slice(-5).map((e) => `${one(e.attempt)} → ${one(e.reason)}`);
    lines.push(`已排除（勿重复）：${neg.join('；')}`);
  }
  if (state.nextConstraints.length > 0) {
    lines.push(`下一步必须满足：${state.nextConstraints.slice(-5).map(one).join('；')}`);
  }
  const out = lines.join('\n');
  return out.length > maxChars ? `${out.slice(0, Math.max(0, maxChars - 1))}…` : out;
}
