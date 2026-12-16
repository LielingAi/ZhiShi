/**
 * 环境解析（W4：从 `loop/chat-engine.ts` 抽出）。
 *
 * 这组函数只回答「这个 workspace / 这条线锚定哪个环境」——不持有引擎状态，
 * 依赖 selection / env-sessions / 环境清单 + LineRegistry 的双形态兜底。
 * `chat-engine` 仍 re-export，既有 import 面不变。
 */
import type { EnvironmentEntry } from '../../shared/config-types';
import { findEnvKeyForLoopSession, loadEnvSessionsMap } from '../environment/env-sessions';
import { findEnvironmentEntry, listEnvironmentsWithBuiltin } from '../environment/registry';
import { getWorkspaceSelection, loadSelectionStore } from '../environment/selection';
import { loadConfig } from '../utils/admin-config';
import { resolveWorkspaceSelection } from './line-registry';

/** 当前工作区选定的环境条目;host 选定/无选定/条目缺失 → null(不注册工具)。
 *  1.7.8：查清单含内置本机条目——选定 local 解析出条目 → 注册 env_exec /
 *  env_bg 等执行工具（原 HOST_SELECTION「host 不注册工具」语义转正给
 *  local；显式 host 选定仍走 null 不注册）。 */
export function resolveSessionEnv(dir: string): EnvironmentEntry | null {
  const store = loadSelectionStore();
  const findEntry = (d: string): EnvironmentEntry | null => {
    const selection = getWorkspaceSelection(store, d);
    if (selection.kind !== 'env') return null;
    return findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), selection.id) ?? null;
  };
  const entry = findEntry(dir);
  if (entry) return entry;
  // Windows 路径写法漂移:sidecar 的 agentDir 经 path.resolve 是反斜杠,
  // TUI/CLI 选定落盘可能是正斜杠(或反之)。两种形态都要查——且不只是
  // 「无选定」时:选定指向已删除条目(悬空)同样要回退到另一形态,否则
  // 活体实测的坑:反斜杠形态选了已拆除的 vmware-fuzz.vmx,正斜杠形态的
  // pwn-vm 永远轮不到,工具集退化成只剩 research_log。
  const alt = dir.includes('/') ? dir.replace(/\//g, '\\') : dir.replace(/\\/g, '/');
  if (alt === dir) return null;
  return findEntry(alt);
}

/**
 * S6：invoke 线的环境锚解析（原 `ChatEngine#resolveInvokeLineEnv`，抽成模块级
 * 纯函数以便 characterization 测试）。审查 #1 的语义原样保留：
 *   - 目标线已在 env-sessions 映射里挂过环境键 → 按该键解析（映射即线的环境锚，
 *     战役介入 / cron 跨线 invoke 不再吃全局选择）
 *   - 无映射（全新一次性线）→ 回落**该工作区**的环境选定
 *   - 映射命中但条目已删 / 键为 host → null（线锚如此，不拿全局选择顶替）
 *
 * `workspace` 由调用方给（S6 起 invoke 可传 per-invoke workspace）；老调用方
 * 传引擎 agentDir 时与抽出前逐字节等价。
 */
export function resolveInvokeLineEnvFor(
  workspace: string,
  loopSessionId?: string,
): EnvironmentEntry | null {
  if (loopSessionId) {
    const lineKey = findEnvKeyForLoopSession(loadEnvSessionsMap(), workspace, loopSessionId);
    if (lineKey) return envEntryForEnvKey(lineKey);
  }
  return resolveSessionEnv(workspace);
}

/**
 * S6：per-invoke 工作区选择。
 *   - 未传 / 空串 / 纯空白 → `agentDir`（**交互线与老调用方逐字节不变**）
 *   - 传了 → trim 后作为本 invoke 的工作区
 */
export function resolveInvokeWorkspace(requested: string | undefined, agentDir: string): string {
  const trimmed = typeof requested === 'string' ? requested.trim() : '';
  return trimmed === '' ? agentDir : trimmed;
}

/** 当前工作区选定对应的环境分线键(1.1.6 #4)。与 resolveSessionEnv 同一
 *  双形态兜底(无记录/env 条目悬空 → 回退另一斜杠形态),两形态都落空 → host。
 *  实现收敛到 LineRegistry.resolveWorkspaceSelection（W2）。 */
export function resolveSessionEnvKey(dir: string): string {
  return resolveWorkspaceSelection(dir, {
    isEnvEntryValid: (envId) => !!findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), envId),
  }).envKey;
}

/** 环境分线键 → 环境条目(执行现场口径)。`env:<id>` 命中清单(含内置
 *  local)→ 条目;host/recipe 键或条目已删 → null(与 resolveSessionEnv
 *  同语义:recipe/host 选定本就不注册执行工具)。
 *  与 resolveSessionEnv 的差异(刻意,审查 #1):不读工作区全局选择——
 *  选择只用于选线/创线(restore/switchEnvSession 把它变成 currentEnvKey);
 *  执行期(turn/invoke/refs)一律从线已绑定的键解析,另一条线的 select
 *  不能覆盖本线的执行现场。 */
export function envEntryForEnvKey(envKey: string): EnvironmentEntry | null {
  if (!envKey.startsWith('env:')) return null;
  return findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), envKey.slice('env:'.length)) ?? null;
}

/**
 * 当前工作区的环境锚(1.3.2 任务二 #2)——chat:init payload 的 environment
 * 字段数据源,GUI 重连时免 environment/current 绕行。与 resolveSessionEnv
 * 同一双形态兜底。host 选定(未锚定)→ null。
 *   - env 选定 → { kind:'env', id: 条目 id, name: 条目名, type: 环境类型 }
 *   - recipe 选定 → { kind:'recipe', id: 实例 id, name: 实例 id, type: 配方 id }
 */
export function resolveSessionEnvAnchor(dir: string): {
  kind: 'env' | 'recipe';
  id: string;
  name: string;
  type: string;
} | null {
  const store = loadSelectionStore();
  const pick = (d: string): ReturnType<typeof resolveSessionEnvAnchor> => {
    const selection = getWorkspaceSelection(store, d);
    if (selection.kind === 'env') {
      const entry = findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), selection.id);
      return entry
        ? { kind: 'env', id: entry.id, name: entry.name ?? entry.id, type: entry.kind }
        : null;
    }
    if (selection.kind === 'recipe') {
      return { kind: 'recipe', id: selection.instanceId, name: selection.instanceId, type: selection.name };
    }
    return null;
  };
  const primary = pick(dir);
  if (primary) return primary;
  const alt = dir.includes('/') ? dir.replace(/\//g, '\\') : dir.replace(/\\/g, '/');
  if (alt === dir) return null;
  return pick(alt);
}
