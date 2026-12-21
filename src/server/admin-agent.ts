/**
 * 工作区配置（config.json::agents[]）admin handlers —— 从 5000+ 行 admin-api 拆出。
 */
import { isAbsolute } from 'node:path';

import {
  VALID_RUNTIMES,
  buildRuntimeChangePatch,
  type RuntimeConfig,
  type RuntimeType,
} from '../shared/types/runtime';
import { loadConfig, atomicModifyConfig, type AgentConfigSlim } from './utils/admin-config';

type AdminResponse<T = unknown> = { success: boolean; error?: string; data?: T };

function isValidId(id: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(id);
}

/** Modify an agent in config by ID */
async function modifyAgent(
  id: string,
  modifier: (agent: AgentConfigSlim) => AgentConfigSlim,
): Promise<AdminResponse> {
  // Pre-check existence (fast-fail before acquiring write)
  const config = loadConfig();
  if (!(config.agents ?? []).some(a => a.id === id)) {
    return { success: false, error: `Agent '${id}' not found` };
  }
// Find by ID inside the modifier to avoid TOCTOU stale-index bugs
  await atomicModifyConfig(c => {
    const updated = [...(c.agents ?? [])];
    const freshIdx = updated.findIndex(a => a.id === id);
    if (freshIdx < 0) return c; // agent disappeared between reads — no-op
    updated[freshIdx] = modifier(updated[freshIdx]);
    return { ...c, agents: updated };
  });
  return { success: true, data: { id } };
}

export function handleAgentList(): AdminResponse {
  const config = loadConfig();
  const agents = (config.agents ?? []).map(a => ({
    id: a.id,
    name: a.name,
    enabled: a.enabled,
    workspacePath: a.workspacePath,
    channelCount: (a.channels ?? []).length,
    channels: (a.channels ?? []).map(ch => ({
      id: ch.id,
      type: ch.type,
      name: ch.name,
      enabled: ch.enabled,
    })),
  }));
  return { success: true, data: agents };
}
/** agent/add — 新建工作区配置条目（config.json::agents[]）。 */
export async function handleAgentAdd(payload: {
  id?: string;
  name?: string;
  workspacePath?: string;
  enabled?: boolean;
  providerId?: string;
  model?: string;
  permissionMode?: string;
  runtime?: string;
  channels?: unknown[];
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  const workspacePath = typeof payload.workspacePath === 'string' ? payload.workspacePath.trim() : '';
  if (!id) return { success: false, error: 'Missing required field: id' };
  if (!isValidId(id)) {
    return { success: false, error: 'Invalid id: only letters, numbers, _ and - are allowed' };
  }
  if (!workspacePath) return { success: false, error: 'Missing required field: workspacePath' };
  if (!isAbsolute(workspacePath)) {
    return { success: false, error: 'workspacePath must be an absolute path' };
  }
  const permissionMode = typeof payload.permissionMode === 'string' && payload.permissionMode.trim()
    ? payload.permissionMode.trim()
    : 'auto';
  if (permissionMode !== 'auto' && permissionMode !== 'fullAgency') {
    return { success: false, error: `Invalid permissionMode: ${permissionMode} (valid: auto, fullAgency)` };
  }
  if (payload.runtime !== undefined && payload.runtime !== 'builtin') {
    return { success: false, error: `Unknown runtime: ${String(payload.runtime)} (valid: builtin)` };
  }
  const current = loadConfig();
  if ((current.agents ?? []).some(a => a.id === id)) {
    return { success: false, error: `Agent '${id}' already exists` };
  }
  const agent: AgentConfigSlim = {
    id,
    name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : id,
    enabled: payload.enabled !== false,
    workspacePath,
    permissionMode,
    channels: Array.isArray(payload.channels) ? (payload.channels as AgentConfigSlim['channels']) : [],
    ...(typeof payload.providerId === 'string' && payload.providerId.trim()
      ? { providerId: payload.providerId.trim() }
      : {}),
    ...(typeof payload.model === 'string' && payload.model.trim() ? { model: payload.model.trim() } : {}),
  };
  await atomicModifyConfig(c => ({ ...c, agents: [...(c.agents ?? []), agent] }));
  return { success: true, data: { agent } };
}

/** agent/remove — 删除工作区配置条目（只改 agents[]，不触碰工作区文件）。 */
export async function handleAgentRemove(payload: { id?: string }): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required field: id' };
  const current = loadConfig();
  if (!(current.agents ?? []).some(a => a.id === id)) {
    return { success: false, error: `Agent '${id}' not found` };
  }
  await atomicModifyConfig(c => ({
    ...c,
    agents: (c.agents ?? []).filter(a => a.id !== id),
  }));
  return { success: true, data: { id } };
}

export async function handleAgentEnable(payload: { id: string }): Promise<AdminResponse> {
  const { id } = payload;
  return modifyAgent(id, agent => ({ ...agent, enabled: true }));
}
export async function handleAgentDisable(payload: { id: string }): Promise<AdminResponse> {
  const { id } = payload;
  return modifyAgent(id, agent => ({ ...agent, enabled: false }));
}
export async function handleAgentSet(payload: { id: string; key: string; value: unknown }): Promise<AdminResponse> {
  const { id, key, value } = payload;
  if (!id) return { success: false, error: 'Missing required field: id' };
  if (!key) return { success: false, error: 'Missing required field: key' };
// Protect sensitive/structural fields
  const protectedFields = ['id', 'channels'];
  if (protectedFields.includes(key)) {
    return { success: false, error: `Cannot directly set field '${key}'. Use specific commands instead.` };
  }
// `runtime` field has a cross-runtime scrub policy (see
  // buildRuntimeChangePatch doc in shared/types/runtime.ts). A blind spread
  // here would leak the previous runtime's model/permissionMode/additionalArgs
  // into the new runtime — Codex CLI then rejects e.g. a Gemini model with
  // "model is not supported when using ChatGPT account". Route through the
  // helper so the CLI `zhishi agent set <id> runtime codex` path stays in
  // lockstep with the Chat / Settings / Launcher in-app paths.
  if (key === 'runtime') {
    if (typeof value !== 'string') {
      return { success: false, error: 'runtime must be a string' };
    }
    if (!VALID_RUNTIMES.includes(value as RuntimeType)) {
      return {
        success: false,
        error: `Unknown runtime: '${value}'. Valid: ${VALID_RUNTIMES.join(', ')}.`,
      };
    }
    return modifyAgent(
      id,
      agent => {
        const patch = buildRuntimeChangePatch(
          agent.runtimeConfig as RuntimeConfig | undefined,
          value as RuntimeType,
        );
        return { ...agent, runtime: patch.runtime, runtimeConfig: patch.runtimeConfig };
      },
    );
  }
return modifyAgent(id, agent => ({ ...agent, [key]: value }));
}

