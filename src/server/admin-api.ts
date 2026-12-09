/**
 * Admin API — Self-Configuration endpoints for the CLI tool.
 *
 * All handlers follow the same pattern:
 *   1. Validate input
 *   2. If dry-run → return preview
 *   3. Write config (atomicModifyConfig)
 *   4. Update Sidecar in-memory state
 *   5. Broadcast SSE event for frontend sync
 *   6. Return result
 */
import type { EnvironmentEntry, IntelConfig, ModelEntity } from '../shared/config-types';
import { resolveAutoRunConfig, resolveIntelConfig } from '../shared/config-types';
import {
  loadConfig,
  atomicModifyConfig,
  redactSecret,
  findProvider,
  getAllEffectiveProviders,
  isProviderDisabled,
  getProvidersDir,
  resolveKimiApiKey,
  type AdminAppConfig,
  type AgentConfigSlim,
} from './utils/admin-config';

// 1.3.2 任务二 #5：task/list 行 conclusion 字段的数据源（cron 结论登记）。
import { taskConclusionFor } from './cron/task-conclusions';
import { resolveSidecarVersion } from './version';
// S2 任务读路径本地化：list / get / read-doc 直接读 Node 侧 TaskStore。
import {
  assertSafeTaskId,
  buildTaskDocs,
  createTaskStore,
  type Task,
  type TaskDocKind,
  type TaskStatus,
  type TaskStore,
} from './task/store';
// S3：任务写路径本地实现（语义照 Rust task.rs / management_api.rs）。
import {
  taskAccept,
  taskAppendSession,
  taskArchive,
  taskCreateDirect,
  taskCreateFromAlignment,
  taskDelete,
  taskUpdate,
  taskUpdateStatus,
  taskWriteDoc,
  type TaskOpResult,
} from './task/ops';
// S6：task/run + task/rerun 的本地实现（ops + 调度器）。
import { taskRerun, taskRun, type RunOpResult } from './task/run-ops';
// Localhost loopback timeout for management / sidecar self-calls.
import { existsSync , mkdirSync, writeFileSync, unlinkSync, readFileSync, readdirSync, rmSync, mkdtempSync } from 'fs';
import AdmZip from 'adm-zip';
import { tmpdir } from 'os';
import { ensureDirSync } from './utils/fs-utils';
import { resolveSshTarget, execInEnvironment, buildScpArgv, buildScpUploadArgv, sshFileChannelUnsupported } from './loop/env-exec';
// 1.8.7 P4 团队大脑——文件传输（客户端 ↔ 服务器侧环境）：取回机器 +
// refs 化在本模块消费；上传路由本体在 environment/file-transfer.ts。
import {
  getFilesSpillDir,
  guestBasename,
  maxTransferBytes,
  putFileToEnv,
  resolveTransferEnv,
  takeFileFromEnv,
} from './environment/file-transfer';
import { spillFileBody } from './utils/large-value-store';
// 1.8.7 P5 团队大脑——环境占用（in-memory；投影进 list/ps，冲突操作带
// warning 软语义，boundary-ask 附占用信息）。
import {
  claimEnvIfFree,
  envOccupancy,
  forceReleaseEnv,
  formatOccupancyWarning,
  releaseEnv,
} from './environment/occupancy';
import { createHash, randomBytes } from 'crypto';
import { createReadStream, statSync } from 'fs';
import { buildToolCheckScript, parseToolCheckOutput } from './environment/recipes';
import {
  CAPABILITY_PROBE_TIMEOUT_MS,
  boundDomainsForEntry,
  buildToolDomainIndex,
  capabilityMissingInScope,
  collectProbeSurface,
  mergeCapabilityDomains,
  parseProbePresentTools,
  probedDomainsForTools,
  boundRecipeIdsForEntry,
  probeEnvironmentCapabilities,
  type CapabilityExecFn,
} from './environment/capability-derive';
import { provisionEnvironment } from './environment/provision';
import { requestBoundaryAsk } from './loop/boundary-ask';
// 1.4.1 / 1.7.7 auto loop agent(design docs/design/auto-redesign.md)。
import {
  autoRunFilePath,
  defaultAutoRunsDir,
  listAutoRuns,
  listAutoRunRecordFiles,
  startAutoRun,
  stopAutoRun,
  getAutoRun,
  type AutoRunStatus,
} from './loop/auto-run';
import { listCampaignRecords } from './loop/campaign';
import { resumeCampaign, stopCampaign } from './loop/campaign-runtime';
import { forgetClaim, loadSessionClaims } from './loop/session-claims';
import { detectOsFamilyFromVmx, osFamilyOf } from './environment/os-family';
import { bootstrapKeyForTarget, type KeyBootstrapTarget, type KeyBootstrapOutcome, type KeyBootstrapOptions } from './environment/key-bootstrap';

/** 密钥引导实现（1.6.5）——模块级可替换，admin 接线测试注入假引导，绝不真连目标。 */
type KeyBootstrapFn = (
  target: KeyBootstrapTarget,
  password: string,
  options: KeyBootstrapOptions,
) => Promise<EnvResult<KeyBootstrapOutcome>>;
let keyBootstrapImpl: KeyBootstrapFn = bootstrapKeyForTarget;
/** 测试注入密钥引导（传 null 复位为生产实现）。 */
export function __setKeyBootstrapForTests(fn: KeyBootstrapFn | null): void {
  keyBootstrapImpl = fn ?? bootstrapKeyForTarget;
}
import {
  loadDomainManifests,
  resolveBundledDir,
  validateDomainManifest,
  type DomainCheckContext,
} from './domains/manifest';
import { augmentedProcessEnv, resolveCommand } from './utils/env-utils';
import { dirname, resolve } from 'path';
import { connect } from 'net';
import { setAgents } from './agent-session';
import { controlLineGate, getPiAgentState, getEnvSessionBinding, getPiLineMission, setPiLineMission, switchEnvSession, resolveControlLine, resolveSessionEnv, resolveSessionEnvKey } from './loop/chat-engine';
import { isMissionKind, MISSION_KINDS } from '../shared/mission';
import { loadArchive } from './loop/archive';
import { envKeyForSelection, getEnvSessionLine, loadEnvSessionsMap, removeEnvSessionsForEnvId, renameEnvSessionEnvId } from './environment/env-sessions';
import { planMergeEntries } from './environment/env-merge';
import { selectPruneCandidates } from './environment/env-prune';
import { canReadLine, canWriteLine } from './auth/line-access';
import { getLineOwnership } from './loop/line-ownership';
import { resolveLoopModel } from './loop/pi-provider';
import { runLoopText } from 'zhishi-loop-core/loop';
import { buildLoopTranscript } from './loop/transcript';
import { exportReport } from './report/export';
import { registerReportArtifact, findLatestReportArtifactForLine } from './report/artifacts';
import { loadEnabledAgents } from './agents/agent-loader';
import { getZhiShiDataDir } from './utils/app-dirs';
import { join } from 'path';
import { buildReadMeContent } from './tools/generative-ui-tool';
import { WIDGET_TRIGGER_GUIDANCE } from './system-prompt-cli-tools';
import { parseActiveReminders, parseReminderMeta, readDistilled } from './memory/distill';
import { findByContent, getResearchEventById, isResearchTaskKind, listActive, listResearchEvents, logRecallEvents, MEMORY_KINDS, recordResearchEvent, RESEARCH_TASK_KINDS, searchEntries, touchEntry, type MemoryKind, type ResearchBugClass, type ResearchOutcome, type ResearchTaskKind } from './memory/store';
// 1.2.1 专家知识层：expert.db（sidecar 进程内直连,不经网络）。
import {
  deleteDraft,
  deleteEntry,
  getDraftById,
  getEntryById,
  hasExpertDb,
  insertEntry,
  listDrafts,
  listEntries,
  listEntryHistory,
  listExpertValidations,
  openExpertStore,
  recordExpertValidation,
  rollbackEntry,
  expertValidationSummary,
  updateEntry,
  type ExpertEntry,
} from './expert/store';
import { searchExpertEntries, EXPERT_SEARCH_LIMIT } from './expert/search';
import { createIntelSearchTool } from './loop/intel';
import { computeContentHash, validateEntry, EXPERT_ENTRY_KINDS, EXPERT_PROVENANCES } from './expert/validate';
// 1.1.2 情报横切：intel.db 更新/状态（sidecar 进程内直连,不经网络）。
import { runIntelUpdate, getIntelProgress } from './intel/sync';
import { getIntelStatus, hasIntelDb, openIntelStore } from './intel/store';
import {
  importTrustBuffer,
  readTrustLedger,
  recordTrustTransition,
  resetTrustLedger,
  resolveTrustSuggestion,
  type TrustTransitionInput,
} from './memory/trust';
import { spawn as spawnSubprocess } from './utils/subprocess';
// 1.8.7 P2 身份贯穿：请求 actor（research/trust/expert 署名与 boundary ask 归属）。
import { currentActor } from './auth/actor';
import {
  VALID_RUNTIMES,
  buildRuntimeChangePatch,
  type RuntimeType,
  type RecoveryHint,
  type RuntimeConfig,
} from '../shared/types/runtime';
import { detectEnvironmentEnginesCached } from './environment/engine-detect-cache';
import {
  addEnvironmentEntry,
  builtinLocalEntry,
  findEnvironmentEntry,
  findProbeTargetForRecipe,
  listEnvironments,
  listEnvironmentsWithBuiltin,
  removeEnvironmentEntry,
  renameEnvironmentEntry,
  resolveEnvOpenCommand,
  envTagForEntry,
  validateEnvironmentEntry,
  LOCAL_ENV_ID,
} from './environment/registry';
import {
  registerTerminalEnvTag,
  unregisterTerminalEnvTag,
} from './environment/terminal-tags';
import {
  defaultRecipesRoot,
  loadRecipe,
  scanRecipes,
  type EnvironmentRecipe,
} from './environment/recipes';
import {
  dockerContainerRunning,
  isDockerMissingContainerError,
  envDown,
  envImages,
  envPs,
  envPsAll,
  envRebuild,
  envRemoveImage,
  envReset,
  envRmContainer,
  envUp,
  imageTagFor,
  type DiscoveredDocker,
  type DiscoveredDockerImage,
  type EnvInstance,
  type EnvResult,
} from './environment/docker-lifecycle';
import {
  normalizeVmxPath,
  vmEnvDown,
  vmEnvPs,
  vmEnvUp,
  type VmInstance,
} from './environment/vm-lifecycle';
import {
  rollbackVm,
  snapshotVm,
} from './environment/vm-snapshot';
import {
  hypervEnvDown,
  hypervEnvPs,
  hypervEnvPsAll,
  hypervEnvRm,
  hypervEnvUp,
  hypervVmExists,
  type HypervInstance,
} from './environment/hyperv-lifecycle';
import {
  vboxEnvDown,
  vboxEnvPs,
  vboxEnvPsAll,
  vboxEnvRm,
  vboxEnvUp,
  vboxVmExists,
  type VboxInstance,
} from './environment/vbox-lifecycle';
import {
  resolveVmDriver,
  routeVmTarget,
} from './environment/vm-dispatch';
import {
  vmTemplateAdopt,
} from './environment/vm-adopt';
import {
  resolveVmxForEntry,
  vmGuestExec,
  vmPushToGuest,
} from './environment/vm-guest-exec';
import {
  vmTemplateBuild,
} from './environment/vm-build';
import {
  installEngine,
  installLocalToolchain,
  isLocalToolchainKind,
} from './environment/engine-install';
import {
  getWorkspaceSelectionRecord,
  loadSelectionStore,
  mutateSelectionStore,
  setWorkspaceSelection,
  validateEnvSelection,
  HOST_SELECTION,
} from './environment/selection';
// ---------------------------------------------------------------------------
// 任务路由已全部本地化（S2 读 → S3 写 → S6 run/rerun）：admin-api 不再向 Rust
// Management API 转发任何任务请求。剩下仍走 loopback 的地方（会话/引擎）用
// ./utils/management-api 的 leaf 助手，不经本文件。
// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface AdminResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  /**
   * Free-form success tip ("Server added.", "Restart required."). Purely
   * informational — distinct from `recoveryHint` which is a structured,
   * actionable recovery path for a failed request.
   */
  hint?: string;
  /**
   * Scope descriptor for workspace-scoped list reads.
   * The list silently filters to the caller's workspace, so a
   * `{data: []}` result is easy for an Agent consumer to misread
   * as "nothing exists anywhere". Echo the scope so it can tell "empty within
   * this workspace" apart from "empty everywhere". Pair with `hint` (the
   * human/LLM-readable note).
   */
  scope?: { workspacePath: string; source: 'explicit' | 'default'; visibility: string };
  /**
   * Structured recovery path for recoverable errors. The CLI renders this
   * under the error line as `→ Run: <command>` so the caller (AI or human)
   * can copy-paste to correct course without digging through --help.
   *
   * Pair a `recoveryHint` with `success: false` + `error` — never emit one
   * on a success path; use `hint` there.
   */
  recoveryHint?: RecoveryHint;
  dryRun?: boolean;
  preview?: unknown;
  [key: string]: unknown;
}
// ---------------------------------------------------------------------------
// Model Provider Handlers
// ---------------------------------------------------------------------------
export function handleModelList(): AdminResponse {
  const config = loadConfig();
  const apiKeys = config.providerApiKeys ?? {};
  const verifyStatus = config.providerVerifyStatus ?? {};
  const presetCustomModels = (config.presetCustomModels ?? {}) as Record<string, unknown>;
const allProviders = getAllEffectiveProviders(config);
  // 1.2.9(Q1):kimi preset 的 key 判定对齐运行链路口径——resolveLoopModel 对
  // kimi 系是模糊匹配(id 含 kimi/moonshot 且非 openai 协议定义即走
  // kimi-coding),精确查 apiKeys['kimi'] 会把 moonshot-coding 键误判未配。
  const hasKimiUsableKey = Object.entries(apiKeys).some(([kid, k]) => {
    if (!k || !String(k).trim()) return false;
    const lid = kid.toLowerCase();
    if (!lid.includes('kimi') && !lid.includes('moonshot')) return false;
    const def = allProviders.find((p) => String(p.id) === kid);
    const proto = def?.apiProtocol ? String(def.apiProtocol) : 'anthropic';
    return proto === 'anthropic'; // moonshot preset 是 openai 协议,不进 kimi-coding 路径
  });
  const data: Array<Record<string, unknown>> = allProviders.map(p => {
    const id = String(p.id);
    const cfg = p.config as Record<string, unknown> | undefined;
    // 模型目录 = 预设 models ∪ set-key 拉取发现的 presetCustomModels
    // （按 model 去重，发现条目优先——对齐 model-capabilities 的 first-wins 语义）。
    const presetModels = Array.isArray(p.models) ? (p.models as ModelEntity[]) : [];
    const discovered = Array.isArray(presetCustomModels[id]) ? (presetCustomModels[id] as ModelEntity[]) : [];
    const merged = new Map<string, ModelEntity>();
    for (const m of presetModels) merged.set(m.model, m);
    for (const m of discovered) merged.set(m.model, m);
    return {
      id,
      name: String(p.name),
      vendor: p.vendor ? String(p.vendor) : undefined,
      baseUrl: cfg?.baseUrl ? String(cfg.baseUrl) : undefined,
      isBuiltin: !!p.isBuiltin,
      protocol: p.apiProtocol ? String(p.apiProtocol) : 'anthropic',
      enabled: p.enabled !== false,
      hasApiKey: id === 'kimi' ? hasKimiUsableKey : !!apiKeys[id],
      status: (verifyStatus[id] as Record<string, unknown>)?.status ?? 'not-set',
      primaryModel: p.primaryModel ? String(p.primaryModel) : undefined,
      models: [...merged.values()],
    };
  });
  // 1.5.6：kimi 已收编为标准 preset（config-types.ts），合成条目删除。
  // 1.2.9(Q1):当前生效的 provider/model(与 resolveLoopModel 同回落规则)
  // ——状态卡此前只显示目录,用户无法判断「现在在用哪家」。
  const currentProviderId = (config.defaultProviderId as string | undefined)
    ?? Object.keys(apiKeys).find((kid) => typeof apiKeys[kid] === 'string' && apiKeys[kid].trim() !== '');
  const currentModelId = currentProviderId
    ? ((config.defaultModelId as string | undefined)
      ?? (config.providerPrimaryModels as Record<string, string> | undefined)?.[currentProviderId]
      ?? (() => {
        const def = allProviders.find((p) => String(p.id) === currentProviderId);
        return def?.primaryModel ? String(def.primaryModel) : undefined;
      })())
    : undefined;
  return { success: true, data, current: { providerId: currentProviderId, modelId: currentModelId } };
}
export async function handleModelSetKey(payload: { id: string; apiKey: string }): Promise<AdminResponse> {
  const { id, apiKey } = payload;
  if (!id) return { success: false, error: 'Missing required field: id' };
  if (!apiKey) return { success: false, error: 'Missing required field: apiKey' };
await atomicModifyConfig(c => ({
    ...c,
    providerApiKeys: { ...(c.providerApiKeys || {}), [id]: apiKey },
  }));
// M4d 多模型接入：填 key 后自动拉取模型目录（显式 modelListUrl 或 OpenAI 协议
  // provider）并入 presetCustomModels（source: 'discovered'）。拉取失败只降级
  // 提示——key 已保存，verify / set-default / 会话链路不受影响。
  let modelsFetched: number | undefined;
  let modelsFetchError: string | undefined;
  const provider = findProvider(id);
  if (provider) {
    const { discoverProviderModels } = await import('./utils/provider-models');
    const result = await discoverProviderModels({
      provider,
      apiKey,
      persist: async (models) => {
        await atomicModifyConfig(c => ({
          ...c,
          presetCustomModels: {
            ...((c.presetCustomModels ?? {}) as Record<string, unknown>),
            [id]: models,
          },
        }));
      },
    });
    modelsFetched = result.modelsFetched;
    modelsFetchError = result.error;
  }
return {
    success: true,
    data: { id, modelsFetched, modelsFetchError },
    hint: modelsFetchError
      ? `API key saved for ${id}. Model list refresh failed: ${modelsFetchError}`
      : modelsFetched !== undefined
        ? `API key saved for ${id}. ${modelsFetched} model(s) discovered.`
        : `API key saved for ${id}.`,
  };
}
export async function handleModelSetDefault(payload: { id: string }): Promise<AdminResponse> {
  const { id } = payload;
  if (!id) return { success: false, error: 'Missing required field: id' };
  if (isProviderDisabled(id)) {
    return { success: false, error: `Provider '${id}' is disabled. Re-enable it before setting it as default.` };
  }
await atomicModifyConfig(c => ({
    ...c,
    defaultProviderId: id,
  }));
  return { success: true, data: { id }, hint: `Default provider set to ${id}.` };
}
export async function handleModelVerify(payload: { id: string; model?: string }): Promise<AdminResponse> {
  const { id } = payload;
  if (!id) return { success: false, error: 'Missing required field: id' };
const config = loadConfig();
  // kimi 内置条目的 key 判定与运行/显示链路同口径（1.5.5：模糊匹配 kimi/moonshot
  // 系的 anthropic 协议键——精确查 apiKeys['kimi'] 会把 moonshot-coding 键误判未配）。
  const kimiKey = id === 'kimi' ? resolveKimiApiKey(config as AdminAppConfig) : null;
  const apiKey = kimiKey?.apiKey ?? (config.providerApiKeys ?? {})[id];
  if (!apiKey) {
    return { success: false, error: `No API key set for provider '${id}'. Use 'zhishi model set-key' first.` };
  }
// Look up provider config (preset or custom)。1.5.6：kimi 已是标准
  // preset（config-types.ts），findProvider 全覆盖——无合成特例。
  const provider = findProvider(id);
  if (!provider) {
    return { success: false, error: `Provider '${id}' not found in presets or custom providers.` };
  }
const providerConfig = (provider.config ?? {}) as Record<string, unknown>;
  const baseUrl = String(providerConfig.baseUrl ?? '');
  const authType = String(provider.authType ?? 'both');
  const apiProtocol = provider.apiProtocol as 'anthropic' | 'openai' | undefined;
  const userPrimary = (config.providerPrimaryModels as Record<string, string> | undefined)?.[id];
  const verifyModel = payload.model ?? userPrimary ?? String(provider.primaryModel ?? '');
try {
    const { verifyProviderViaSdk } = await import('./provider-verify');
    const result = await verifyProviderViaSdk(
      baseUrl, apiKey, authType, verifyModel,
      apiProtocol,
      provider.maxOutputTokens ? Number(provider.maxOutputTokens) : undefined,
      provider.maxOutputTokensParamName as 'max_tokens' | 'max_completion_tokens' | 'max_output_tokens' | undefined,
      provider.upstreamFormat as 'chat_completions' | 'responses' | undefined,
    );
if (result.success) {
      // Persist verify status
      await atomicModifyConfig(c => ({
        ...c,
        providerVerifyStatus: {
          ...(c.providerVerifyStatus ?? {}),
          [id]: { status: 'valid', verifiedAt: new Date().toISOString() },
        },
      }));
      return { success: true, data: { id, model: verifyModel }, hint: 'Verification successful.' };
    }
return { success: false, error: result.error ?? 'Verification failed', data: { id, detail: result.detail } };
  } catch (err) {
    return { success: false, error: `Verification error: ${err instanceof Error ? err.message : String(err)}` };
  }
}
export function handleModelAdd(payload: {
  provider: Record<string, unknown>;
  dryRun?: boolean;
}): AdminResponse {
  const { dryRun } = payload;
  const p = payload.provider;
// Validate required fields
  if (!p.id) return { success: false, error: 'Missing required field: id' };
  if (!isValidId(String(p.id))) return { success: false, error: 'Invalid id: only alphanumeric, hyphens, and underscores allowed' };
  if (!p.name) return { success: false, error: 'Missing required field: name' };
  if (!p.baseUrl) return { success: false, error: 'Missing required field: baseUrl (API endpoint)' };
  if (!p.models || !Array.isArray(p.models) || p.models.length === 0) {
    return { success: false, error: 'Missing required field: models (at least one model ID required)' };
  }
// Build model entities
  const modelSeries = (p.modelSeries as string) || String(p.id);
  const modelIds = p.models as string[];
  const modelNames = (p.modelNames as string[]) || modelIds;
  const models = modelIds.map((model, i) => ({
    model,
    modelName: modelNames[i] || model,
    modelSeries,
  }));
// Build aliases
  let modelAliases: Record<string, string> | undefined;
  if (p.aliases && typeof p.aliases === 'object') {
    modelAliases = p.aliases as Record<string, string>;
  } else if (modelIds.length > 0) {
    // Default: map sonnet/opus/haiku to first model
    modelAliases = { sonnet: modelIds[0], opus: modelIds[0], haiku: modelIds[0] };
  }
const providerObj = {
    id: String(p.id),
    name: String(p.name),
    vendor: String(p.vendor ?? p.name),
    cloudProvider: String(p.cloudProvider ?? ''),
    type: 'api' as const,
    primaryModel: String(p.primaryModel ?? modelIds[0]),
    isBuiltin: false,
    config: {
      baseUrl: String(p.baseUrl),
      ...(p.timeout ? { timeout: Number(p.timeout) } : {}),
      ...(p.disableNonessential ? { disableNonessential: true } : {}),
    },
    authType: String(p.authType ?? 'auth_token'),
    ...(p.protocol === 'openai' || p.apiProtocol === 'openai' ? {
      apiProtocol: 'openai' as const,
      ...(p.maxOutputTokens ? { maxOutputTokens: Number(p.maxOutputTokens) } : {}),
      ...(p.maxOutputTokensParamName ? { maxOutputTokensParamName: String(p.maxOutputTokensParamName) } : {}),
      upstreamFormat: String(p.upstreamFormat ?? 'chat_completions') as 'chat_completions' | 'responses',
      // 串行工具调用：并发 tool_call 会被只认单配对的聚合网关拒（见 Provider.serialToolCalls）。
      ...(p.serialToolCalls ? { serialToolCalls: true } : {}),
    } : {}),
    websiteUrl: p.websiteUrl ? String(p.websiteUrl) : undefined,
    models,
    modelAliases,
  };
if (dryRun) {
    return { success: true, dryRun: true, preview: providerObj };
  }
// Write to ~/.zhishi/providers/{id}.json
  saveCustomProviderFile(providerObj);
  return {
    success: true,
    data: { id: providerObj.id, name: providerObj.name, models: modelIds },
    hint: `Provider added. Use 'zhishi model set-key ${providerObj.id} <key>' to set API key.`,
  };
}
export async function handleModelRemove(payload: { id: string }): Promise<AdminResponse> {
  const { id } = payload;
  if (!id) return { success: false, error: 'Missing required field: id' };
  if (!isValidId(id)) return { success: false, error: 'Invalid id: only alphanumeric, hyphens, and underscores allowed' };
// Check if it's a preset
  const provider = findProvider(id);
  if (provider?.isBuiltin) {
    return { success: false, error: `Cannot remove built-in provider '${id}'. Only custom providers can be removed.` };
  }
// Delete provider file
  if (!deleteCustomProviderFile(id)) {
    return { success: false, error: `Custom provider '${id}' not found.` };
  }
// Clean up API key, verify status, and enablement/order stale IDs
  await atomicModifyConfig(c => {
    const apiKeys = { ...(c.providerApiKeys ?? {}) };
    delete apiKeys[id];
    const verifyStatus = { ...(c.providerVerifyStatus ?? {}) };
    delete verifyStatus[id];
    // If this was the default provider, clear it
    const defaultId = c.defaultProviderId === id ? undefined : c.defaultProviderId;
    // Strip the deleted id from providerOrder / disabledProviderIds so disk
    // state doesn't grow unbounded across delete-and-re-add cycles.
    const providerOrder = c.providerOrder?.filter(pid => pid !== id);
    const disabledProviderIds = c.disabledProviderIds?.filter(pid => pid !== id);
    return {
      ...c,
      providerApiKeys: apiKeys,
      providerVerifyStatus: verifyStatus,
      defaultProviderId: defaultId,
      providerOrder: providerOrder && providerOrder.length > 0 ? providerOrder : undefined,
      disabledProviderIds: disabledProviderIds && disabledProviderIds.length > 0 ? disabledProviderIds : undefined,
    };
  });
  return { success: true, data: { id }, hint: 'Provider removed.' };
}
// ---------------------------------------------------------------------------
// Agent Handlers
// ---------------------------------------------------------------------------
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
// ---------------------------------------------------------------------------
// Config Handlers
// ---------------------------------------------------------------------------
export function handleConfigGet(payload: { key: string }): AdminResponse {
  const { key } = payload;
  if (!key) return { success: false, error: 'Missing required field: key' };
const config = loadConfig();
  const value = getNestedValue(config, key);
  if (value === undefined) {
    return { success: false, error: `Config key '${key}' not found` };
  }
// Redact sensitive fields recursively
  const redacted = redactSensitiveValues(key, value);
  return { success: true, data: { key, value: redacted } };
}
export async function handleConfigSet(payload: { key: string; value: unknown; dryRun?: boolean }): Promise<AdminResponse> {
  const { key, value, dryRun } = payload;
  if (!key) return { success: false, error: 'Missing required field: key' };
// Reject dangerous key paths (prototype pollution)
  if (hasDangerousKeySegment(key)) {
    return { success: false, error: 'Invalid key path' };
  }
// Protect structural/sensitive keys that have dedicated commands
  // 1.8.7 P1：'auth' 也在此列——否则 operator 档可经 config/set 整体覆写
  // auth.tokens 完成提权；auth 管理只走 reviewer-only 的 auth/* 专用路由。
  const protectedKeys = ['providerApiKeys', 'providerVerifyStatus', 'agents', 'imBotConfigs', 'auth'];
  const rootKey = key.split('.')[0];
  if (protectedKeys.includes(rootKey)) {
    return { success: false, error: `Cannot set '${key}' via config set. Use dedicated commands (e.g., 'zhishi agent', 'zhishi model set-key').` };
  }
if (dryRun) {
    return { success: true, dryRun: true, preview: { key, value } };
  }
await atomicModifyConfig(c => setNestedValue(c, key, value));
  return { success: true, data: { key }, hint: `Config '${key}' updated.` };
}
// ---------------------------------------------------------------------------
// Status & Reload
// ---------------------------------------------------------------------------
export function handleStatus(): AdminResponse {
  const config = loadConfig();
return {
    success: true,
    data: {
      defaultProvider: config.defaultProviderId ?? 'not set',
      agents: (config.agents ?? []).length,
    },
  };
}
export function handleReload(workspacePath?: string): AdminResponse {
  // Re-read sub-agent definitions from disk and push them to in-memory state.
  // Workspace resolution: prefer explicit arg → fall back to the session's agentDir.
  // Without this fallback, sub-agent reload would only see global agents.
  const effectiveWorkspace = workspacePath || getCurrentWorkspacePath();
// Sub-agent reload: re-scan the .md files on disk so edits to frontmatter
  // (model, description, tools) take effect without restarting the app.
  // Resolution: project dir (if any) + user dir.
  const userAgentsBaseDir = join(getZhiShiDataDir(), 'agents');
  const projAgentsDir = effectiveWorkspace ? join(effectiveWorkspace, '.claude', 'agents') : '';
  let agents: ReturnType<typeof loadEnabledAgents>;
  try {
    agents = loadEnabledAgents(projAgentsDir, userAgentsBaseDir);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[admin-api] handleReload: sub-agent re-scan failed:', err);
    return {
      success: false,
      error: `Failed to reload sub-agents from disk: ${msg}`,
    };
  }
// Scan loaded cleanly — commit the in-memory state.
  setAgents(agents);
  const agentCount = Object.keys(agents).length;
// M4c: pi 引擎每 turn 读最新配置,无需 SDK 会话重载(原 forceReloadActiveSession)。
  return {
    success: true,
    hint: `Configuration reloaded (sub-agents: ${agentCount}). pi 引擎每 turn 现读最新配置,无需重载会话即生效.`,
  };
}
// ---------------------------------------------------------------------------
// Help text
// ---------------------------------------------------------------------------
const HELP_TEXTS: Record<string, string> = {
model: `zhishi model — Manage model providers
Commands:
  list                     List all providers (preset + custom)
  add                      Add a custom provider
  remove <id>              Remove a custom provider
  set-key <id> <api-key>   Set API key for a provider
  verify <id> [--model m]  Verify API key (sends a test message)
  set-default <id>         Set default provider
Options for 'add':
  --id            Provider ID (required)
  --name          Display name (required)
  --base-url      API endpoint URL (required)
  --models        Model IDs (repeatable, at least one)
  --model-names   Display names for models (repeatable)
  --primary-model Default model (default: first in --models)
  --auth-type     auth_token | api_key | both (default: auth_token)
  --protocol      anthropic | openai (default: anthropic)
  --upstream-format  chat_completions | responses (openai only)
  --max-output-tokens  Max output limit (openai only)
  --serial-tool-calls  禁并发工具调用：系统提示要求一次只调一个工具（聚合网关并发会丢 tool_result 配对）
  --aliases       SDK alias mapping: sonnet=model,opus=model,haiku=model
  --vendor        Vendor name
  --website-url   Provider website`,
config: `zhishi config — Read/write application config
Commands:
  get <key>               Read a config value
  set <key> <value>       Set a config value`,
env: `zhishi env — Inspect execution-environment engines (P1 E1)
Commands:
  engines                         Probe docker / Hyper-V / VirtualBox / VMware /
                                  libvirt / ssh and show install guidance
Examples:
  zhishi env engines                        # which engines are available?
  zhishi env engines --fresh                # bypass the 30s detect cache
  zhishi env engines --json
Why this exists:
  Session startup and environment recipes (env up/open, later tasks) need to
  know which container engine / hypervisor / ssh client this machine has
  BEFORE offering an execution environment. Missing engines come back with a
  one-line install hint so the user (or AI) knows the exact next step.`,
research: `zhishi research — Research outcome signals (security researcher P1 D1)
Commands:
  log     Record one research outcome event (zhishi research log --task-kind ... --outcome ... --summary ...)
  list    List recorded events, latest first
Options for 'log':
  --task-kind       binary | pentest | ai-security | redteam | malware | whitebox | intel | fuzz | ctf (required)
  --outcome         success | fail | stuck (required)
  --summary         One-line outcome / blocker summary (required)
  --bug-class       stack-overflow | heap-overflow | uaf | double-free | oob-read | oob-write |
                    null-deref | int-overflow | format-string | type-confusion | other
  --trajectory-ref  Workspace-relative trajectory file path
  --workspace       Workspace path (default: cwd)
Options for 'list':
  --task-kind / --outcome   Filter (same enums as log)
  --limit                   Max rows (default 50)`,
'auto-run': `zhishi auto-run — Auto loop agent (无人值守研究循环，1.7.7)
Commands:
  start      Launch a run (三输入 + 可选空转话术，全程自主)
  list       List run records (time desc; optional --workspace filter; 含预算消耗进度)
  show <id>  单条 run 详情（goal/criteria/budget/declaration）
  watch <id> 实时观察 run 状态（轮询，终态自动退出）
  stop <id>  Esc 语义终止
  clear [--id <id>] [--workspace <路径>]  清终态记录（活跃拒绝）
Options for 'start':
  --name <任务名>          (required)
  --goal <目标>            (required)
  --env-key <环境id>       (required; zhishi env list 查看已登记)
  --criteria <条件>        (repeatable, at least one; 启动即锁定，OR 语义)
  --budget-kind turns|tokens|time   (required)
  --budget-limit N         (required)
  --stall-prompt <文本|off>  空转推进话术（缺省 = 内置通用话术；off = 关闭，纯继续）
  --workspace <路径>       (default: 服务端工作区)
停点只有四个:任一条件达成(declare 附证据,harness 预检)→ completed /
预算耗尽 → stopped / Esc → stopped / provider 连续 5 次失败 → exited。
无策略文件、无暂停点、无 checkpoint、无自动报告——结束后看轨迹、研究
事件、档案(zhishi research list / archive list)。`,

  expert: `zhishi expert — 专家知识库（1.2.1 骨架期：专家审定，决策级依据）
Commands:
  list [--domain X] [--kind Y] [--provenance Z]   条目摘要列表（id/kind/domain/reviewer/标题/摘要）
  show <id>                                       单条全文
  search <query> [--domain X]                     FTS 检索（≤5 条，title/kind/applicability 摘要）
  new <标题> [--reviewer X]                       编辑器往返新建：模板临时文件 → $EDITOR → 校验 → 落库
  edit <id>                                       导出全文到编辑器往返 → 校验 → 更新
  rm <id>                                         删除（builtin 条目随包分发，服务端拒删）
  history <id>                                    条目版本历史（新→旧；update 前自动快照）
  rollback <id> [--historyId N]                   回滚到最近/指定历史版本（回滚本身可再撤销）
  validate <id> --task <taskId> --result pass|fail
                                                记录验证结果（按任务最新结果汇总）
  validations <id>                               查看验证台账与汇总
  enable <id> [--force]                          启用条目（默认要求至少一条通过且无失败）
  disable <id>                                   停用条目（enabled=0；builtin 不可删，用停用）
  review                                          逐条交互审批草稿：[a]批准/[e]编辑后批准/[d]丢弃/[s]跳过
  review --approve <draftId> --reviewer X         非交互批准草稿（脚本/非 TTY）
  review --discard <draftId>                      非交互丢弃草稿
  promote <eventId> [--reviewer X]                从 research_events 事件预填 → 编辑器审定 → 晋升入库
                                                  （provenance=promoted + sourceEventId 关联）
格式契约：frontmatter（domain/kind/title/applicability/criteria/reviewer/tags）+ markdown 正文。
  kind 闭集：idea（思路）/ technique（技术知识）/ sop（标准作业流程）
  domain 闭集：binary / pentest / ai-security / redteam / malware / whitebox / intel / fuzz / ctf
  reviewer 必填非空——权威性的来源是人审这个动作。
编辑器：$EDITOR ?? $VISUAL ??（Windows ? notepad : vi），可带参数（如 "code --wait"）。
  文件未动 / 编辑器退出码非零 → 不落库；校验失败列全部错误可重开。`,
  task: `zhishi task — Manage Task Center tasks (v0.1.69+)
Commands:
  list                            List tasks (filter via --workspaceId / --status / --tag)
  get <taskId>                    Task metadata + .task/ doc paths
  create-direct <name>            Create a task with inline task.md content
  create-from-alignment <sid>     Materialize a task from an alignment session
  update <taskId>                 Patch task fields (schedule / notification /
                                  prompt / overrides). Rejected while running.
  update-status <taskId> <status> Transition state (running/verifying/done/blocked/stopped)
  accept <taskId> [--note "…"] [--artifactHash <sha256>]
                                  Formal acceptance (verifying → done; records reviewer/artifact hash)
  append-session <taskId> <sid>   Link an SDK session id to a task
  run <taskId>                    Dispatch a todo task for execution
  rerun <taskId>                  Reset to 'todo' and dispatch
  archive <taskId>                Soft-archive (with 30d retention)
  delete <taskId>                 Hard delete (alias: 'remove' for cron-CLI parity)
Options for 'create-direct':
  --name               Task name (required; may also be the 1st positional)
  --executor           'agent' | 'user' (default: agent)
  --description        Short description
  --workspaceId        Workspace id (required)
  --workspacePath      Absolute workspace path (required)
  --taskMdFile <path>  Read task.md body from a file (preferred for multi-line
                       markdown — avoids shell-escape hell). Max 1 MB.
  --taskMdContent      Inline task.md body (use --taskMdFile instead when
                       content spans multiple lines / has backticks / quotes).
                       Exactly one of --taskMdFile / --taskMdContent must be set.
  --executionMode      'once' | 'scheduled' | 'recurring' | 'loop' (default: once)
  --runMode            'single-session' | 'new-session'
  --tags               Comma-separated tag list
  --sourceThoughtId    Link back to the originating thought
Scheduling (for executionMode = 'recurring' / 'scheduled'; omitting
--intervalMinutes on recurring silently defaults to 60 min — the CLI now
emits a warning when you do):
  --intervalMinutes <n>            Fixed interval in minutes (recurring; min 5)
  --cronExpression "0 */3 * * *"   Cron expression (recurring; takes precedence over interval)
  --cronTimezone Asia/Shanghai     IANA tz id for cronExpression
  --dispatchAt 2026-06-01T09:00:00+08:00  Epoch-ms or ISO 8601 (scheduled mode;
                                          tz offset MUST be +HH:MM, not +HH)
Desktop notification:
  --notificationDesktop true|false Desktop notification toggle (default: true)
  --notificationEvents done,blocked,endCondition  Comma-separated events filter
Per-task overrides (all optional; omit to inherit workspace defaults):
  --model              Override model (builtin runtime model id)
Options for 'create-from-alignment' (identical override flags):
  Positional: <alignmentSessionId>
  --name               Task name (required)
  --executor --description --workspaceId --workspacePath
  --executionMode --runMode --tags --sourceThoughtId
  --model              (per-task override)
Options for 'update' <taskId>:
  Accepts every create-direct flag (each optional; missing = leave unchanged).
  Additional flags for clearing overrides:
    --clearProviderOverride   Reset providerId + model to follow Agent
  Update is rejected when the task is Running/Verifying.
  Notification semantics: --notification* flags MERGE with the existing
  config (CLI reads current state, overlays your values, then writes). So
  '--notificationDesktop false' preserves botChannelId / botThread / events.
  To clear bot routing entirely, recreate the task — empty values are
  rejected at the CLI boundary to catch typos.
Options for 'update-status':
  Positional: <taskId> <status>
  --message            Optional message attached to the transition
Output:
  - Default (human-readable) mode prints a compact summary + any override echo.
  - --json returns the full structured payload (task id, overrides, overridden[],
    inheritedFromWorkspace[], nextSteps.{dispatch,inspect}).
Examples:
  zhishi task list --workspaceId my-proj
  zhishi task create-direct --name "review PR" \\
      --workspaceId my-proj --workspacePath /path/to/my-proj \\
      --taskMdContent "Review the latest PR and file findings in progress.md" \\
      --model claude-sonnet-4-6
  # Recurring with desktop notification
  zhishi task create-direct --name "issue triage" \\
      --workspaceId my-proj --workspacePath /path/to/my-proj \\
      --taskMdFile /tmp/triage-prompt.md \\
      --executionMode recurring --intervalMinutes 180
  zhishi task create-from-alignment sess_abc --name "Ship feature X"
  zhishi task run t_abc123
  zhishi task update t_abc123 --intervalMinutes 240   # change cadence after the fact
  zhishi task update-status t_abc123 done --message "shipped in v0.1.70"
Related:
  zhishi agent show <id>          Inspect an agent's effective defaults first,
                                    so you know what you are overriding.`,
widget: `zhishi widget — Generative UI widget design guidelines
(run 'zhishi widget readme' for the full design system + modules)
Use to render inline charts / SVG / dashboards in desktop Chat replies.
IM bot sessions don't render widgets.`,
agent: `zhishi agent — Manage agents
Commands:
  list                            List all agents
  show <id>                       Show an agent's effective runtime/model/permissionMode defaults
  enable <id>                     Enable an agent
  disable <id>                    Disable an agent
  set <id> <key> <value>          Set agent config field
Typical flow (AI preparing a task override):
  1. zhishi agent show <id>          — learn current defaults
  2. zhishi task create-direct ... --model <m>`
};
export function handleHelp(payload: { path?: string[] }): AdminResponse {
  const path = payload.path ?? [];
  const group = path[0];
if (group && HELP_TEXTS[group]) {
    return { success: true, data: { text: HELP_TEXTS[group] } };
  }
// Derive the group list from HELP_TEXTS so it can't drift as new commands
  // are added (issue #205 gap #5: the previous hardcoded list claimed only
  // 8 groups existed and omitted task / runtime and several newer groups,
  // turning `zhishi task --help` into a misleading "use one of these
  // unrelated groups" message). Append the leaf commands that aren't in
  // HELP_TEXTS but are still valid top-level invocations.
  const groups = Object.keys(HELP_TEXTS).sort();
  const leafCommands = ['status', 'reload', 'version'];
  const header = group
    ? `Unknown command group "${group}".`
    : 'zhishi — Available commands';
  return {
    success: true,
    data: {
      text: `${header}
Command groups (run "zhishi <group> --help" for details):
  ${groups.join(', ')}
Leaf commands:
  ${leafCommands.join(', ')}`,
    },
  };
}
// ---------------------------------------------------------------------------
// Version
// ---------------------------------------------------------------------------
// Compile-time injected by esbuild (scripts/esbuild-bundle.mjs `define`).
// In dev (`npm run server` via tsx, no esbuild), the identifier is undefined
// at runtime — the `?? process.env.…` chain below reaches the env fallback.
// 解析链（esbuild 常量 → npm_package_version → ZHISHI_VERSION → 'dev'）收进
// ./version.ts：/health 也要报版本，CLI 据此判断复用的 sidecar 是否同版本。
export function handleVersion(): AdminResponse {
  return { success: true, data: { version: resolveSidecarVersion() } };
}
// ---------------------------------------------------------------------------
// Task Center forwarding (v0.1.69)
//
// Trust-boundary note: the CLI stamps `actor` + `source` from its own env
// (AI subprocess = agent/cli, user terminal = user/cli) BEFORE posting here.
// S3 起 update-status 在本模块直接消费这两个字段（不再转发 Rust）；只有
// `task/run` / `task/rerun` 仍把 payload 原样转给 Rust Management API。
// The renderer-originated path (Tauri IPC) never reaches this module — it
// went through `cmd_task_update_status` in Rust, which stamped `user/ui`
// authoritatively; that path is gone with the GUI.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 任务读路径（S2 本地化：list / get / read-doc）
//
// 这三条不再转发 Rust Management API，改为直接读 Node 侧 TaskStore
// （`<数据目录>/tasks.jsonl` 与 `tasks/<id>/*.md`）。原因：转发的路要求 Tauri
// 应用在场，而产品现在只剩 Go TUI 直连裸 sidecar —— 应用不在时任务面板永远
// `failed: Management API not available`，等于任务能力不存在。
//
// **写路径已本地化（S3）**：create-direct / create-from-alignment / update /
// update-status / append-session / archive / delete / write-doc 八条走
// `src/server/task/ops.ts` 直接改本地 store（语义照 Rust `task.rs`）。
// 仍然转发 Rust 的只有 `task/run` 与 `task/rerun` —— 它们要做的是"武装调度器
// 并派发一次执行"，Node 侧调度器要到 S4/S5 才有。别把这两条也当成本地实现。
//
// 过滤/排序口径逐条照 Rust `task.rs::TaskStore::list`（`management_api.rs` 只
// 负责把 query 解析成 TaskListFilter 再交给它）。CLI / TUI / AI 都依赖这套
// 语义，其中 includeDeleted / includeSystem 缺省 false 是**用户视图口径**
// （系统内置任务如蒸馏弧不是用户资产，不该出现在列表里），不是漏写。
// ---------------------------------------------------------------------------

/** 每次请求现构造 store：S1 的 TaskStore 无缓存（每次直读盘），构造只是拼路径；
 *  不在模块加载时固化数据目录，测试换 `ZHISHI_DATA_DIR` 才生效。 */
function taskStoreForRead(): TaskStore {
  return createTaskStore();
}

const TASK_STATUS_VALUES: readonly TaskStatus[] = [
  'todo',
  'running',
  'verifying',
  'done',
  'blocked',
  'stopped',
  'archived',
  'deleted',
];

/**
 * status 过滤解析（照 Rust `parse_status_filter`）：逗号分隔 → 多值，单值也能用；
 * 无法识别的值丢弃，**丢空了就不过滤**（Rust 返回 `None` 的语义）。
 * 即 `status=bogus` 返回全表而不是空表 —— 这是 Rust 既有行为，改它会让
 * "手滑打错状态"从"看到全部"变成"看到空列表"，反而更难排查。
 */
function parseStatusFilter(raw: string | undefined): TaskStatus[] | null {
  if (typeof raw !== 'string') return null;
  const valid = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is TaskStatus => (TASK_STATUS_VALUES as readonly string[]).includes(s));
  return valid.length > 0 ? valid : null;
}

/** 布尔入参归一：JSON body 里是 boolean，查询串/表单里是字符串。 */
function flagEnabled(value: unknown): boolean {
  return value === true || value === 'true' || value === 1;
}

/** 列表过滤 + 排序（口径照 Rust `TaskStore::list`，顺序也一致）。 */
function filterTaskRows(
  rows: Task[],
  payload: {
    workspaceId?: string;
    status?: string;
    tag?: string;
    includeDeleted?: unknown;
    includeSystem?: unknown;
  }
): Task[] {
  let out = rows;
  if (!flagEnabled(payload.includeDeleted)) out = out.filter((t) => t.deleted !== true);
  if (!flagEnabled(payload.includeSystem)) out = out.filter((t) => t.dispatchOrigin !== 'system');
  if (typeof payload.workspaceId === 'string') {
    const ws = payload.workspaceId;
    out = out.filter((t) => t.workspaceId === ws);
  }
  const statuses = parseStatusFilter(payload.status);
  if (statuses) out = out.filter((t) => statuses.includes(t.status));
  if (typeof payload.tag === 'string') {
    // Rust 逐条 `to_lowercase` 再比：标签匹配是**大小写不敏感的精确匹配**，
    // 不是子串包含（`pwn` 不该命中 `pwn-vm`）。
    const needle = payload.tag.toLowerCase();
    out = out.filter((t) => (t.tags ?? []).some((x) => x.toLowerCase() === needle));
  }
  // updatedAt 降序（最近动过的排前面）。Rust 的 sort_by 是稳定排序，同刻顺序
  // 取决于 HashMap 迭代；这里输入序由 `TaskStore.load` 保证为 createdAt 升序，
  // JS sort 也是稳定的 → 同刻按 createdAt 升序，比 Rust 更确定。
  return [...out].sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Rust Management API 的 `{ok, ...}` → Admin API 的 `{success, data, error}`
 * （等价于原来的 `wrapMgmtResponse`，只是换成接本地 ops 的返回值）。
 */
function toAdminResponse(result: TaskOpResult): AdminResponse {
  if (!result.ok) return { success: false, error: result.error };
  const { ok: _ok, ...rest } = result;
  return { success: true, data: rest };
}

/** run/rerun 的结果体更具体（带 scheduler / hint），单独转一次（形状同上）。 */
function runOpToAdminResponse(result: RunOpResult): AdminResponse {
  if (!result.ok) return { success: false, error: result.error };
  const { ok: _ok, ...rest } = result;
  return { success: true, data: rest };
}

function taskErrText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function handleTaskList(payload: {
  workspaceId?: string;
  status?: string;
  tag?: string;
  includeDeleted?: boolean;
  includeSystem?: boolean;
}): Promise<AdminResponse> {
  try {
    const rows = filterTaskRows(await taskStoreForRead().load(), payload);
    // 1.3.2 任务二 #5：行补 conclusion 字段（有结论就带，没有 → null）。
    // Task 本体没有这个字段；结论来自 sidecar 的 cron 执行登记
    // （task-conclusions），只活在进程内存里，所以只能在读出时贴上去。
    return {
      success: true,
      data: rows.map((task) => ({ ...task, conclusion: taskConclusionFor(task.id) })),
    };
  } catch (err) {
    return { success: false, error: `读取任务索引失败：${taskErrText(err)}` };
  }
}

export async function handleTaskGet(payload: { id?: string }): Promise<AdminResponse> {
  const id = typeof payload?.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: '缺少任务 id' };
  try {
    const store = taskStoreForRead();
    const task = await store.get(id);
    // 与 Rust 同一句错误码：CLI / AI 侧按 `not_found` 分支处理"任务不存在"。
    if (!task) return { success: false, error: 'not_found' };
    return { success: true, data: { ...task, docs: buildTaskDocs(store, task.id) } };
  } catch (err) {
    return { success: false, error: `读取任务失败：${taskErrText(err)}` };
  }
}
/**
 * Echo helper for task-create responses: which override fields did the
 * caller explicitly set? D20: runtime / permissionMode / runtimeConfig
 * overrides were removed with the external runtimes — only `model` remains.
 */
function computeOverriddenFields(payload: Record<string, unknown>): string[] {
  const fields = ['model'];
  return fields.filter(f => {
    const v = payload[f];
    return v !== undefined && v !== null && v !== '';
  });
}
export async function handleTaskCreateDirect(
  payload: Record<string, unknown>,
): Promise<AdminResponse> {
  const overridden = computeOverriddenFields(payload);
  // S3：落本地 TasksStore（写路径本地化）。响应形状照旧是 {task} + overrides 回读。
  const response = toAdminResponse(await taskCreateDirect(taskStoreForRead(), payload));
  return enrichTaskCreateResponse(response, payload, overridden);
}
export async function handleTaskCreateFromAlignment(
  payload: Record<string, unknown>,
): Promise<AdminResponse> {
  const overridden = computeOverriddenFields(payload);
  const response = toAdminResponse(await taskCreateFromAlignment(taskStoreForRead(), payload));
  return enrichTaskCreateResponse(response, payload, overridden);
}
export async function handleTaskRun(payload: { id: string }): Promise<AdminResponse> {
  // S6：本地化（原先转发 Rust /api/task/run）。调度器走进程内单例 ——
  // executing 占位集 / loop 代数都是进程内状态，各造一个实例等于放弃
  // "同一任务同刻只跑一次"。调度权在 rust 时 run-ops 会降级（不 arm，只迁移）。
  return runOpToAdminResponse(await taskRun({ store: taskStoreForRead(), env: process.env }, payload));
}
export async function handleTaskRerun(payload: { id: string }): Promise<AdminResponse> {
  return runOpToAdminResponse(await taskRerun({ store: taskStoreForRead(), env: process.env }, payload));
}
/**
 * Enrich a successful task-create response with:
 *   - the override values **as actually persisted** (read from the returned
 *     Task record, not echoed from the request — this proves the round-trip
 *     survived serde rather than just restating what the client sent);
 *   - `overridden` — the list of override fields the caller supplied that
 *     also show up on the persisted task (so "requested but dropped" is
 *     visible as a mismatch);
 *   - `nextSteps` — the next CLI commands the caller is most likely to run.
 *
 * No-op on failed responses (leaves the existing error / recoveryHint shape
 * untouched).
 */
function enrichTaskCreateResponse(
  response: AdminResponse,
  payload: Record<string, unknown>,
  requestedOverrides: string[],
): AdminResponse {
  if (!response.success) return response;
  const existing = (response.data ?? {}) as Record<string, unknown>;
  // Rust returns `{ task: {...} }` for task creation — unwrap so we can read
  // the authoritative persisted values.
  const persistedTask =
    (existing.task as Record<string, unknown> | undefined)
    ?? existing; // fallback for older Rust shapes that returned the task inline
  const taskId =
    typeof persistedTask.id === 'string'
      ? persistedTask.id
      : typeof existing.task_id === 'string'
        ? existing.task_id
        : typeof existing.taskId === 'string'
          ? existing.taskId
          : undefined;
// Read the overrides from the persisted Task, NOT from the request payload.
  // If serde dropped a field (e.g., prior to v0.1.69 when `TaskCreateFromAlignmentInput`
  // lacked model/permission_mode), we want the mismatch to be visible here.
  const persistedOverrides = {
    runtime: (persistedTask.runtime as string | undefined) ?? null,
    model: (persistedTask.model as string | undefined) ?? null,
    permissionMode: (persistedTask.permissionMode as string | undefined) ?? null,
    runtimeConfig: persistedTask.runtimeConfig ?? null,
  };
// The authoritative "overridden" list: fields the caller requested AND that
  // actually landed on the persisted task. If the two diverge, the extra
  // `overridesRequested` field (below) lets the caller detect the drop.
  const fieldsWithValue = Object.entries(persistedOverrides)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k]) => k);
const enriched: Record<string, unknown> = {
    ...existing,
    overrides: persistedOverrides,
    overridden: fieldsWithValue,
    // If the client requested an override that didn't land, this exposes the
    // drift (a diff between these two arrays means "server silently dropped
    // a field you sent").
    overridesRequested: requestedOverrides,
    inheritedFromWorkspace:
      ['runtime', 'model', 'permissionMode'].filter(f => !fieldsWithValue.includes(f)),
  };
  if (taskId) {
    enriched.nextSteps = {
      dispatch: `zhishi task run ${taskId}`,
      inspect: `zhishi task get ${taskId}`,
    };
  }
  return { ...response, data: enriched };
}
/**
 * Patch a Task's fields after creation. Rust handler reuses `TaskStore::update`,
 * which is rejected on Running/Verifying tasks and projects schedule /
 * notification / override changes back to the linked CronTask. The CLI accepts
 * the same flag set as `task create-direct`, and the same override validator
 * runs first so a bad `--runtime` / `--model` / `--permissionMode` is caught
 * before serde would silently drop it.
 *
 * The payload's `id` field is required by Rust (`TaskUpdateInput.id`); CLI
 * promotes the positional `taskId` into `id` so callers don't have to know
 * the wire field name.
 */
export async function handleTaskUpdate(
  payload: Record<string, unknown>,
): Promise<AdminResponse> {
  if (typeof payload.id !== 'string' || payload.id.length === 0) {
    return { success: false, error: 'task id is required' };
  }
  return toAdminResponse(await taskUpdate(taskStoreForRead(), payload));
}
export async function handleTaskAccept(
  payload: Record<string, unknown>,
): Promise<AdminResponse> {
  let effective = payload;
  // I3：未显式给 artifactHash 时，按任务关联线取最近一次报告的哈希。
  if (payload.artifactHash === undefined) {
    const id = typeof payload.id === 'string' ? payload.id : '';
    if (id) {
      const task = await taskStoreForRead().get(id);
      const lines = [
        task?.preselectedSessionId,
        ...(task?.sessionIds ?? []),
      ].filter((v): v is string => typeof v === 'string' && v.length > 0);
      for (const line of lines) {
        const art = findLatestReportArtifactForLine(line);
        if (art?.artifactHash) {
          effective = { ...payload, artifactHash: art.artifactHash };
          break;
        }
      }
    }
  }
  const response = toAdminResponse(
    await taskAccept(taskStoreForRead(), effective, { actorName: currentActor().name }),
  );
  return response;
}

export async function handleTaskUpdateStatus(
  payload: Record<string, unknown>,
): Promise<AdminResponse> {
  // actor/source 缺省值（2.0.8 修）。
  //
  // 旧实现：`process.env.ZHISHI_PORT ? 'agent' : 'user'` —— 意图是「AI 子进程带
  // 这个变量、用户 shell 不带」。但这段代码跑在 **sidecar 进程里**，而
  // `ZHISHI_PORT` 正是 sidecar 启动时由 setSidecarPort 写进自己 env 的
  // （agent-session.ts），所以它**恒为真**：每条经 HTTP 进来的迁移都被记成
  // actor=agent，包括用户手敲的 CLI。后果是信任账本 user_done(+2) 与
  // agent_done(+1) 记错档，审计溯源也失真。
  //
  // 根因是拿「进程环境」表达「请求发起者」——跨进程边界后 env 不携带调用者
  // 身份。现在改成：调用方显式声明（payload.actor/source），不声明就按**人**
  // 算（CLI/GUI 都是人在操作；目前也没有任何 AI 工具会写任务状态——
  // loop/tools.ts 里没有 task_update 类工具）。将来加 AI 工具时由工具显式
  // stamp `actor:'agent'`，而不是再猜环境变量。
  if (payload.actor === undefined) {
    payload.actor = 'user';
  }
  if (payload.source === undefined) {
    payload.source = 'cli';
  }
  return toAdminResponse(
    await taskUpdateStatus(taskStoreForRead(), payload, { actorName: currentActor().name })
  );
}
export async function handleTaskAppendSession(payload: {
  id: string;
  sessionId: string;
}): Promise<AdminResponse> {
  return toAdminResponse(await taskAppendSession(taskStoreForRead(), payload));
}
export async function handleTaskArchive(payload: {
  id: string;
  message?: string;
}): Promise<AdminResponse> {
  return toAdminResponse(
    await taskArchive(taskStoreForRead(), payload, { actorName: currentActor().name })
  );
}
export async function handleTaskDelete(payload: { id: string }): Promise<AdminResponse> {
  return toAdminResponse(await taskDelete(taskStoreForRead(), payload));
}
/**
 * 读任务文档（`task.md` / `verify.md` / `progress.md` / `alignment.md`）。
 * 缺文件返回 `{ success: true, data: { content: "" } }`，让 CLI 脚本幂等；
 * 文档在 `<数据目录>/tasks/<id>/`，AI 跑在工作区 cwd 里，不可能自己猜到
 * 用户目录下的这个布局 —— 这就是本端点存在的理由。
 */
/** 四个文档种类白名单（照 Rust `task_doc_filename` 的 match 分支）。 */
const TASK_DOC_KINDS: readonly TaskDocKind[] = ['task', 'verify', 'progress', 'alignment'];

function isTaskDocKind(value: unknown): value is TaskDocKind {
  return typeof value === 'string' && (TASK_DOC_KINDS as readonly string[]).includes(value);
}

export async function handleTaskReadDoc(payload: {
  id?: string;
  doc?: string;
}): Promise<AdminResponse> {
  // doc 先校验：它是白名单枚举，不碰盘就能判错，早失败早给清晰报错。
  if (!isTaskDocKind(payload?.doc)) {
    // 文案与 Rust `task::task_doc_filename` 一致（CLI 靠它提示可用值）。
    return {
      success: false,
      error: `unknown doc name: ${String(payload?.doc)} (expected task|verify|progress|alignment)`,
    };
  }
  const doc = payload.doc;
  const id = typeof payload?.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: '缺少任务 id' };
  try {
    // docPath 内部会做 id 安全校验（路径穿越 / Windows 保留名 / 非法字符）；
    // 这里单独先跑一次，让"入参不合法"与"IO 失败"的报错文案不混在一起。
    assertSafeTaskId(id);
    const store = taskStoreForRead();
    const path = store.docPath(id, doc);
    // 与 Rust 一致：任务不存在是**错误**（不是空串）—— 空串的语义是"任务在，
    // 这份文档还没写"，两者混同会让"id 打错"看起来像"文档为空"。
    if (!(await store.get(id))) return { success: false, error: 'task not found' };
    try {
      return { success: true, data: { content: readFileSync(path, 'utf-8') } };
    } catch (err) {
      // 缺文件不是错误：语义是"还没写"，返回空串让 CLI 脚本幂等
      // （`zhishi task show-doc` 在空文档上不该报错）。
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return { success: true, data: { content: '' } };
      }
      throw err;
    }
  } catch (err) {
    return { success: false, error: `读取任务文档失败：${taskErrText(err)}` };
  }
}
/**
 * Write `task.md` or `verify.md`. `progress.md` is agent-appended during
 * runs and rejected here; `alignment.md` is written by the alignment
 * skill via direct file-system access (not through this API).
 */
export async function handleTaskWriteDoc(payload: {
  id: string;
  doc: string;
  content: string;
}): Promise<AdminResponse> {
  return toAdminResponse(await taskWriteDoc(taskStoreForRead(), payload));
}
// ---------------------------------------------------------------------------
// Tool readme lookups — progressive disclosure (v0.1.67)
//
// The CLI-tools appendix pre-injects BRIEF descriptions of these tools into
// the system prompt (system-prompt-cli-tools.ts). When the AI actually needs
// to use one, it calls `zhishi X readme` to pull the full usage doc on demand.
// ---------------------------------------------------------------------------
const README_WIDGET = `zhishi widget — Generative UI widget design guidelines
WHAT
  Returns the ZhiShi widget design system (color palette, component specs, layout rules) and the output format you MUST use to embed an interactive widget in a chat reply. Widgets render inline in the conversation — charts, SVG diagrams, interactive explainers, dashboards.
WHEN TO CALL
  Before outputting your first <generative-ui-widget> tag in a desktop chat reply. Reach for a widget whenever ${WIDGET_TRIGGER_GUIDANCE}
WHEN NOT TO CALL
  - One-line answers, chitchat
  - User explicitly asked for plain text / code / markdown
  - IM bot sessions (widgets only render in the desktop client)
COMMAND
  zhishi widget readme <module1> [<module2> ...]
MODULES
  chart         Chart.js line/bar/pie patterns, palette hex values, dashboards
  diagram       SVG flowcharts, architecture diagrams, connectors, markers
  interactive   Sliders, calculators, comparison cards, data records
  dashboard     Combines chart + interactive (multi-chart layouts + controls)
  art           SVG illustration / visual metaphor
EXAMPLES
  zhishi widget readme chart
  zhishi widget readme chart interactive
  zhishi widget readme dashboard
The output begins with the required <generative-ui-widget> output format contract; do not skip reading it.`;
export function handleReadme(payload: { topic?: string; modules?: string[] }): AdminResponse {
  const topic = (payload.topic ?? '').toLowerCase();
if (topic === 'widget' || topic === 'generative-ui' || topic === 'ui') {
    const modules = (payload.modules ?? []).filter(m => typeof m === 'string' && m.length > 0);
    if (modules.length === 0) {
      // No modules passed → return the meta-readme describing modules
      return { success: true, data: { text: README_WIDGET } };
    }
    const text = buildReadMeContent(modules);
    // buildReadMeContent returns a generic "Unknown module(s). Available: ..."
    // sentinel when it can't resolve any of the given modules. Surface that as
    // a failure so the CLI exits non-zero and the AI gets a clear error.
    if (text.startsWith('Unknown module(s)')) {
      return { success: false, error: text };
    }
    return { success: true, data: { text } };
  }
  return {
    success: false,
    error: `Unknown readme topic "${payload.topic}". Available: widget.`,
  };
}
/**
 * 想法流数据源（COWORK 任务7/8）：搭子的主动提醒——记忆库中未过期的
 * reminder 条目（按有效分排序），每条附来源（§7.3 红线）。
 */
export async function handleMemoryActiveReminders(): Promise<AdminResponse> {
  const distilled = readDistilled();
  const reminders = parseActiveReminders(distilled.reminders)
    .map((line) => parseReminderMeta(line))
    .filter((m): m is NonNullable<typeof m> => m !== null);
  return { success: true, data: { reminders } };
}
/**
 * 想法流反馈（阶段3 语义上线，KEYO 分寸工艺）：
 * - 'discuss'（捡起聊）→ usefulness 存款：这条提醒帮了忙，以后多浮；
 * - 'dismiss'（划走）  → salience 取款：被推开过就更克制，以后少浮。
 * UI 侧只有文本——按归一化内容键路由回库内条目。
 */
export async function handleMemoryReminderFeedback(payload: {
  text?: string;
  action?: 'discuss' | 'dismiss';
}): Promise<AdminResponse> {
  const text = typeof payload.text === 'string' ? payload.text : '';
  const action = payload.action;
  if (!text.trim() || (action !== 'discuss' && action !== 'dismiss')) {
    return { success: false, error: 'usage: memory/reminder-feedback { text, action: discuss|dismiss }' };
  }
  const entry = findByContent('reminder', text);
  if (!entry) return { success: true, data: { matched: false } };
  if (action === 'discuss') {
    touchEntry(entry.id, { usefulnessDelta: 0.3, salienceDelta: 0.05 });
  } else {
    touchEntry(entry.id, { salienceDelta: -0.15 });
  }
  return { success: true, data: { matched: true } };
}
/** 记忆检索（阶段4）：kind 过滤 + 文本/来源匹配 + 有效分排序。
 *  土匪回路入口：命中结果落 recall 日志——被展示≠有效，此处不动分，
 *  价值结算由蒸馏弧 judge 做效果门控（见 memory/distill-runner）。 */
export async function handleMemorySearch(payload: {
  q?: string;
  kinds?: MemoryKind[];
  limit?: number;
}): Promise<AdminResponse> {
  // 1.3.10 #6：payload.q 缺类型守卫时非字符串会一路传进 searchEntries 的
  // query.trim() 抛 TypeError（500）——与 handleExpertSearch 同口径的
  // typeof 守卫 + 可读报错。
  const query = typeof payload?.q === 'string' ? payload.q.trim() : '';
  if (!query) return { success: false, error: 'usage: memory/search { q, kinds?, limit? }' };
  const results = searchEntries(query, {
    kinds: Array.isArray(payload.kinds) ? payload.kinds : undefined,
    limit: typeof payload.limit === 'number' ? payload.limit : undefined,
  });
  try {
    logRecallEvents(results.map((r) => r.id), query);
  } catch { /* 日志失败不阻塞检索 */ }
  return { success: true, data: { results } };
}
/** 搭子页的「它的样子」数据源：成长层一览（蒸馏认知 + 记忆统计 + 信任分）。 */
export async function handleMemoryOverview(): Promise<AdminResponse> {
  const distilled = readDistilled();
  const kinds: MemoryKind[] = [...MEMORY_KINDS];
  const counts: Record<string, number> = {};
  let recent: Array<{ kind: MemoryKind; content: string; lastTouchedAt: number }> = [];
  for (const k of kinds) {
    const list = listActive(k);
    counts[k] = list.length;
    recent.push(...list.map((e) => ({ kind: e.kind, content: e.content, lastTouchedAt: e.lastTouchedAt })));
  }
  recent = recent
    .sort((a, b) => b.lastTouchedAt - a.lastTouchedAt)
    .slice(0, 3)
    .map((r) => ({ ...r, content: r.content.replace(/\s+/g, ' ').slice(0, 80) }));
  const ledger = readTrustLedger(1);
  return {
    success: true,
    data: {
      userModel: distilled.userModel,
      selfModel: distilled.selfModel,
      counts,
      recent,
      trustScore: ledger.score,
    },
  };
}
/**
 * 研究成败信号写入（安全研究员版 P1 D1）：LLM 自助记录入口
 * （zhishi research log）。枚举在 CLI 侧已校验，这里落库前由
 * recordResearchEvent 再校验一次（admin API 可被直接调用）。
 *
 * 确定性钩子（cron 终态）评估结论：cron 任务的状态迁移载荷（trust/event
 * 的 taskId/taskName/from/to）不携带 task_kind / bug_class / 轨迹指针等
 * 研究元数据，无法把一次 cron 完成/失败可靠关联到某个研究任务——硬做只会
 * 靠任务名关键词猜，落一堆脏数据。所以 D1 只做 LLM 自助入口；后续若 cron
 * 任务带上研究元数据（如 D3 安全蒸馏弧的 recurring Task），再比照
 * recordTrustTransition 在终态回调点加一行调用。
 */
export async function handleResearchLog(payload: {
  workspace?: string;
  taskKind?: string;
  outcome?: string;
  bugClass?: string;
  summary?: string;
  trajectoryRef?: string;
}): Promise<AdminResponse> {
  if (!payload || typeof payload.taskKind !== 'string' || typeof payload.outcome !== 'string' || typeof payload.summary !== 'string') {
    return { success: false, error: 'usage: research/log { workspace, taskKind, outcome, summary, bugClass?, trajectoryRef? }' };
  }
  try {
    const event = recordResearchEvent({
      workspace: typeof payload.workspace === 'string' && payload.workspace.trim() ? payload.workspace : '',
      taskKind: payload.taskKind as ResearchTaskKind,
      outcome: payload.outcome as ResearchOutcome,
      ...(typeof payload.bugClass === 'string' && payload.bugClass ? { bugClass: payload.bugClass as ResearchBugClass } : {}),
      summary: payload.summary,
      ...(typeof payload.trajectoryRef === 'string' && payload.trajectoryRef ? { trajectoryRef: payload.trajectoryRef } : {}),
      // P2 署名：LLM 自助入口经 admin API——请求 actor（团队大脑下=成员名）。
      by: currentActor().name,
    });
    return { success: true, data: { event } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/** 研究事件查询（zhishi research list）：taskKind/outcome 过滤 + limit。 */
export async function handleResearchList(payload: {
  taskKind?: string;
  outcome?: string;
  limit?: number;
}): Promise<AdminResponse> {
  const results = listResearchEvents({
    ...(typeof payload?.taskKind === 'string' && payload.taskKind ? { taskKind: payload.taskKind as ResearchTaskKind } : {}),
    ...(typeof payload?.outcome === 'string' && payload.outcome ? { outcome: payload.outcome as ResearchOutcome } : {}),
    ...(typeof payload?.limit === 'number' ? { limit: payload.limit } : {}),
  });
  return { success: true, data: { results } };
}

// 1.4.7 god file 绞杀续拆：archive/list + archive/correct 已抽到 './admin-archive'——re-export 保持既有调用点不动。
// 1.8.4：archive/op 同族加入；研究面投影/蒸馏触发在 './admin-research'。
export { handleArchiveList, handleArchiveCorrect, handleArchiveResolve, handleArchiveAbandon, handleArchiveOp } from './admin-archive';
export { handleClaimsRead, handleResearchDistilled, handleDistillRun } from './admin-research';
/** 情报索引更新（zhishi intel update）。mode 旗标 > config.json::intel.mode
 *  > INTEL_DEFAULTS；windowYears/maxSizeMb 恒取 config（无旗标）。长任务
 *  （首次全量回填）同步执行——CLI 侧等待期间 WAL 保证查询不受影响。 */
export async function handleIntelUpdate(payload: { mode?: string; nucleiFile?: string }): Promise<AdminResponse> {
  const intelCfg = (loadConfig() as { intel?: IntelConfig }).intel;
  const cfg = resolveIntelConfig(intelCfg);
  const requested = typeof payload?.mode === 'string' && payload.mode.trim() ? payload.mode.trim() : undefined;
  if (requested !== undefined && requested !== 'minimal' && requested !== 'window' && requested !== 'full') {
    return { success: false, error: `intel/update: 非法 mode "${requested}"（允许 minimal / window / full）` };
  }
  const mode = requested ?? cfg.mode;
  // nuclei 本地导入（zhishi intel update --nuclei-file）：网络不通时喂宿主机
  // curl 下载好的 cves.json；路径透传给 sync 的 nuclei 阶段（优先读，失败进 warnings）。
  const nucleiFile = typeof payload?.nucleiFile === 'string' && payload.nucleiFile.trim() ? payload.nucleiFile.trim() : undefined;
  try {
    const result = await runIntelUpdate({
      mode,
      windowYears: cfg.windowYears,
      maxSizeMb: cfg.maxSizeMb,
      // 1.3.6 丢数据修复：只有「持久化配置已提交 window」才允许存量裁剪。
      // 一次性 mode 覆盖（GUI 更新按钮选中档 / CLI --mode window）只做写时
      // 过滤，不删已入库的历史 CVE——裁掉后增量水位无法找回，是永久丢数据。
      pruneWindow: mode === 'window' && cfg.mode === 'window',
      ...(nucleiFile ? { nucleiFile } : {}),
    });
    if (!result.ok) {
      return { success: false, error: result.error ?? 'intel update 失败', data: { result } };
    }
    return { success: true, data: { result } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/** 情报索引状态（zhishi intel status）。未初始化返回 dbExists=false 不建库。
 *  progress 段来自 sync 模块的进度快照（1.1.4）：update 未跑时 inProgress=false；
 *  与 update 的并发互斥同源（inProgress）。 */
export function handleIntelStatus(): AdminResponse {
  try {
    const baseDir = getZhiShiDataDir();
    const cfg = resolveIntelConfig((loadConfig() as { intel?: IntelConfig }).intel);
    const dbExists = hasIntelDb(baseDir);
    const progress = getIntelProgress();
    const status = dbExists
      ? { ...getIntelStatus(openIntelStore(baseDir)), progress }
      : {
          dbExists: false,
          lastUpdateAt: null,
          mode: null,
          cveCount: 0,
          exploitCount: 0,
          nucleiCount: 0,
          nvdWatermark: null,
          dbFileSizeBytes: 0,
          progress,
        };
    return { success: true, data: { status, config: cfg } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/**
 * 情报配置部分更新（zhishi intel config，1.3.2 任务二 #3）——PATCH 语义：
 * 只更新传入字段并回写 config.json::intel（atomicModifyConfig 锁内读-改-写，
 * 与 MCP/provider 等配置写同一条纪律）。未传字段保持原值；非法值 400 式
 * 拒绝（不回写）。返回回写后的 resolveIntelConfig 合并值（含缺省）。
 */
export async function handleIntelConfigUpdate(payload: {
  mode?: unknown;
  windowYears?: unknown;
  maxSizeMb?: unknown;
  onlineFallback?: unknown;
}): Promise<AdminResponse> {
  const patch: Partial<IntelConfig> = {};
  if (payload.mode !== undefined) {
    if (payload.mode !== 'minimal' && payload.mode !== 'window' && payload.mode !== 'full') {
      return { success: false, error: `intel/config: 非法 mode "${String(payload.mode)}"（允许 minimal / window / full）` };
    }
    patch.mode = payload.mode;
  }
  if (payload.windowYears !== undefined) {
    if (typeof payload.windowYears !== 'number' || !Number.isFinite(payload.windowYears) || payload.windowYears <= 0) {
      return { success: false, error: 'intel/config: windowYears 需为正数（年）' };
    }
    patch.windowYears = payload.windowYears;
  }
  if (payload.maxSizeMb !== undefined) {
    if (typeof payload.maxSizeMb !== 'number' || !Number.isFinite(payload.maxSizeMb) || payload.maxSizeMb <= 0) {
      return { success: false, error: 'intel/config: maxSizeMb 需为正数（MB）' };
    }
    patch.maxSizeMb = payload.maxSizeMb;
  }
  if (payload.onlineFallback !== undefined) {
    if (typeof payload.onlineFallback !== 'boolean') {
      return { success: false, error: 'intel/config: onlineFallback 需为布尔值' };
    }
    patch.onlineFallback = payload.onlineFallback;
  }
  if (Object.keys(patch).length === 0) {
    return { success: false, error: 'intel/config: 没有可更新的字段（mode / windowYears / maxSizeMb / onlineFallback）' };
  }
  try {
    const saved = await atomicModifyConfig((config) => {
      const intel = (config.intel ?? {}) as IntelConfig;
      return { ...config, intel: { ...intel, ...patch } };
    });
    return { success: true, data: { config: resolveIntelConfig((saved as { intel?: IntelConfig }).intel) } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
// ===== 专家知识层（1.2.1 骨架期）—— expert.db 管理面 =====
// 所有写入路径（add/update/review-approve）过 validateEntry 单点校验；
// provenance 通道写入（add 缺省 user，promote 变体显式 promoted；review 用
// 草稿的；builtin 只走 seed）——除 add 的 user/promoted 二选一外不接受
// 调用方指定。deps.baseDir 仅供测试注入。
export interface ExpertAdminDeps {
  /** expert.db 数据目录（缺省 getZhiShiDataDir()）。 */
  baseDir?: string;
  /** memory.db 数据目录（promote-prefill 查 research_events；缺省同 baseDir）。 */
  memoryBaseDir?: string;
}
/** 管理面列表的条目摘要：不带 content 全文，带截断摘要。 */
function toExpertEntrySummary(entry: ExpertEntry): Record<string, unknown> {
  const preview = entry.content.length > 120 ? `${entry.content.slice(0, 119)}…` : entry.content;
  return {
    id: entry.id,
    domain: entry.domain,
    kind: entry.kind,
    title: entry.title,
    applicability: entry.applicability,
    contentPreview: preview,
    criteria: entry.criteria,
    provenance: entry.provenance,
    reviewer: entry.reviewer,
    sourceEventId: entry.sourceEventId,
    tags: entry.tags,
    enabled: entry.enabled,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}
/** expert/search {query, domain?} → 命中条目数组（FTS，≤5）。 */
export async function handleExpertSearch(payload: {
  query?: string;
  domain?: string;
}, deps: ExpertAdminDeps = {}): Promise<AdminResponse> {
  const query = typeof payload?.query === 'string' ? payload.query.trim() : '';
  if (!query) return { success: false, error: 'usage: expert/search { query, domain? }' };
  if (payload.domain !== undefined && !isResearchTaskKind(String(payload.domain))) {
    return { success: false, error: `expert/search: 非法 domain "${payload.domain}"（允许：${RESEARCH_TASK_KINDS.join(' / ')}）` };
  }
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    const results = searchExpertEntries(db, query, {
      limit: EXPERT_SEARCH_LIMIT,
      ...(payload.domain ? { domain: payload.domain } : {}),
    });
    return { success: true, data: { results } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** `intel/search { query, limit? }` — 1.5.0 /intel 斜杠命令的执行面：
 *  直接驱动 loop 的 intel_search 工具执行体（本地索引 + 在线回源同语义），
 *  返回格式化注入文本（GUI 不复刻格式）。 */
export async function handleIntelSearch(payload: {
  query?: string;
  limit?: number;
}): Promise<AdminResponse> {
  const query = typeof payload?.query === 'string' ? payload.query.trim() : '';
  if (!query) return { success: false, error: 'usage: intel/search { query, limit? }' };
  try {
    const tool = createIntelSearchTool();
    const result = await tool.execute('admin-intel-search', {
      query,
      ...(typeof payload.limit === 'number' ? { limit: payload.limit } : {}),
    } as never);
    const text = result.content.find((c) => c.type === 'text')?.text ?? '';
    return { success: true, data: { text, hitCount: result.details?.hitCount ?? 0 } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/** expert/list {domain?, kind?, provenance?} → 条目摘要（不含 content 全文）。 */
export async function handleExpertList(payload: {
  domain?: string;
  kind?: string;
  provenance?: string;
}, deps: ExpertAdminDeps = {}): Promise<AdminResponse> {
  if (payload?.domain !== undefined && !isResearchTaskKind(String(payload.domain))) {
    return { success: false, error: `expert/list: 非法 domain "${payload.domain}"（允许：${RESEARCH_TASK_KINDS.join(' / ')}）` };
  }
  if (payload?.kind !== undefined && !(EXPERT_ENTRY_KINDS as readonly string[]).includes(String(payload.kind))) {
    return { success: false, error: `expert/list: 非法 kind "${payload.kind}"（允许：${EXPERT_ENTRY_KINDS.join(' / ')}）` };
  }
  if (payload?.provenance !== undefined && !(EXPERT_PROVENANCES as readonly string[]).includes(String(payload.provenance))) {
    return { success: false, error: `expert/list: 非法 provenance "${payload.provenance}"（允许：${EXPERT_PROVENANCES.join(' / ')}）` };
  }
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    const entries = listEntries(db, {
      ...(payload.domain ? { domain: payload.domain } : {}),
      ...(payload.kind ? { kind: payload.kind } : {}),
      ...(payload.provenance ? { provenance: payload.provenance } : {}),
    });
    return { success: true, data: { entries: entries.map(toExpertEntrySummary) } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/** expert/show {id} → 单条全文。 */
export async function handleExpertShow(payload: { id?: number }, deps: ExpertAdminDeps = {}): Promise<AdminResponse> {
  const id = Number(payload?.id);
  if (!Number.isInteger(id) || id <= 0) return { success: false, error: 'usage: expert/show { id }' };
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    const entry = getEntryById(db, id);
    if (!entry) return { success: false, error: `expert/show: 条目 #${id} 不存在` };
    return { success: true, data: { entry } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/**
 * expert/add {entry 字段} → validate → 插入（reviewer 必填）。
 * provenance 缺省 user；promote 变体（provenance='promoted'，CLI
 * `zhishi expert promote` 编辑器审定后调用）要求 sourceEventId 为正整数且
 * 对应的 research_events 事件存在——晋升即跨界，来源事件是审计锚点。
 * builtin 不接受 API 输入（随包 seed 写入）。validateEntry 单点不变。
 */
export async function handleExpertHistory(
  payload: { id?: number; limit?: number },
  deps: ExpertAdminDeps = {},
): Promise<AdminResponse> {
  const id = Number(payload?.id);
  if (!Number.isInteger(id) || id <= 0) return { success: false, error: 'usage: expert/history { id }' };
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    return {
      success: true,
      data: { history: listEntryHistory(db, id, Number(payload?.limit) || 20) },
    };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function handleExpertRollback(
  payload: { id?: number; historyId?: number },
  deps: ExpertAdminDeps = {},
): Promise<AdminResponse> {
  const id = Number(payload?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, error: 'usage: expert/rollback { id, historyId? }' };
  }
  const historyId = payload?.historyId !== undefined ? Number(payload.historyId) : undefined;
  if (historyId !== undefined && (!Number.isInteger(historyId) || historyId <= 0)) {
    return { success: false, error: 'expert/rollback: historyId 必须是正整数' };
  }
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    const entry = rollbackEntry(db, id, historyId);
    if (!entry) return { success: false, error: `expert/rollback: 条目 #${id} 或历史版本不存在` };
    return { success: true, data: { entry } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function handleExpertValidate(
  payload: { id?: number; taskId?: string; result?: string; note?: string; by?: string },
  deps: ExpertAdminDeps = {},
): Promise<AdminResponse> {
  const id = Number(payload?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, error: 'usage: expert/validate { id, taskId, result: pass|fail }' };
  }
  const taskId = typeof payload?.taskId === 'string' ? payload.taskId.trim() : '';
  const result = payload?.result === 'pass' || payload?.result === 'fail' ? payload.result : undefined;
  if (!taskId || !result) {
    return { success: false, error: 'usage: expert/validate { id, taskId, result: pass|fail }' };
  }
  const note = typeof payload?.note === 'string' && payload.note.trim() ? payload.note.trim() : undefined;
  const by = typeof payload?.by === 'string' && payload.by.trim() ? payload.by.trim() : undefined;
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    const validation = recordExpertValidation(db, { entryId: id, taskId, result, note, by });
    return {
      success: true,
      data: { validation, summary: expertValidationSummary(db, id) },
    };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function handleExpertValidations(
  payload: { id?: number; limit?: number },
  deps: ExpertAdminDeps = {},
): Promise<AdminResponse> {
  const id = Number(payload?.id);
  if (!Number.isInteger(id) || id <= 0) return { success: false, error: 'usage: expert/validations { id }' };
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    return {
      success: true,
      data: {
        validations: listExpertValidations(db, id, Number(payload?.limit) || 50),
        summary: expertValidationSummary(db, id),
      },
    };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function handleExpertAdd(payload: Record<string, unknown>, deps: ExpertAdminDeps = {}): Promise<AdminResponse> {
  const rawProvenance = payload?.provenance;
  if (rawProvenance !== undefined && rawProvenance !== 'user' && rawProvenance !== 'promoted') {
    return { success: false, error: `expert/add: 非法 provenance "${String(rawProvenance)}"（允许 user / promoted；builtin 随包 seed 写入，不接受 API 输入）` };
  }
  const provenance = rawProvenance === 'promoted' ? 'promoted' : 'user';
  let sourceEventId: number | undefined;
  if (provenance === 'promoted') {
    const n = Number(payload?.sourceEventId);
    if (!Number.isInteger(n) || n <= 0) {
      return { success: false, error: 'expert/add: provenance=promoted 时 sourceEventId 必填（正整数 research_events.id）' };
    }
    try {
      const event = getResearchEventById(n, deps.memoryBaseDir ?? deps.baseDir ?? getZhiShiDataDir());
      if (!event) return { success: false, error: `expert/add: sourceEventId #${n} 在 research_events 不存在` };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
    sourceEventId = n;
  }
  // 1.5.1 判据化硬校验（四必填之一）：reviewer 必填——每条都要有名有姓的
  // 审定人（权威级可追溯：「以它为准」的前提是知道谁拍的板）。
  // 1.8.7 P2 覆盖规则：auth 启用（token actor）时 reviewer 一律取连接身份
  // （payload 里的 reviewer 被忽略——表单字段不能冒签他人）；auth 关闭
  // （本地模式）保持原契约：payload.reviewer 必填。
  const actor = currentActor();
  const reviewer = actor.source === 'token'
    ? actor.name
    : typeof payload?.reviewer === 'string' && payload.reviewer.trim()
      ? payload.reviewer.trim()
      : null;
  if (!reviewer) {
    return { success: false, error: 'expert/add: reviewer 必填（谁审定的——判据化契约，权威级可追溯）' };
  }
  const result = validateEntry({
    domain: payload?.domain,
    kind: payload?.kind,
    title: payload?.title,
    applicability: payload?.applicability,
    content: payload?.content,
    criteria: payload?.criteria,
    provenance,
    reviewer,
    sourceEventId,
    tags: payload?.tags,
  });
  if (!result.ok) return { success: false, error: `expert/add 校验失败：${result.errors.join('；')}` };
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    const entry = insertEntry(db, result.value, computeContentHash(result.value));
    return { success: true, data: { entry } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/** expert/update {id, 可变字段} → validate（provenance 不可变，沿用原值）。 */
export async function handleExpertUpdate(payload: Record<string, unknown>, deps: ExpertAdminDeps = {}): Promise<AdminResponse> {
  const id = Number(payload?.id);
  if (!Number.isInteger(id) || id <= 0) return { success: false, error: 'usage: expert/update { id, ...可变字段 }' };
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    const existing = getEntryById(db, id);
    if (!existing) return { success: false, error: `expert/update: 条目 #${id} 不存在` };
    // P2 覆盖规则：auth 启用时显式传入的 reviewer 被连接身份覆盖（不能冒签）；
    // 未传则沿用原值（编辑不转嫁审定人）。本地模式行为不变。
    const updateActor = currentActor();
    const reviewer = updateActor.source === 'token' && payload.reviewer !== undefined
      ? updateActor.name
      : payload.reviewer !== undefined ? payload.reviewer : existing.reviewer;
    const result = validateEntry({
      domain: payload.domain ?? existing.domain,
      kind: payload.kind ?? existing.kind,
      title: payload.title ?? existing.title,
      applicability: payload.applicability ?? existing.applicability,
      content: payload.content ?? existing.content,
      criteria: payload.criteria ?? existing.criteria,
      provenance: existing.provenance,
      reviewer,
      sourceEventId: payload.sourceEventId !== undefined ? payload.sourceEventId : existing.sourceEventId,
      tags: payload.tags ?? existing.tags,
      enabled: payload.enabled !== undefined ? payload.enabled : existing.enabled,
    });
    if (!result.ok) return { success: false, error: `expert/update 校验失败：${result.errors.join('；')}` };
    const entry = updateEntry(db, id, { ...result.value, contentHash: computeContentHash(result.value) });
    return { success: true, data: { entry } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/** expert/rm {id}：user/promoted 可删；builtin 拒绝删（随包分发）。 */
export async function handleExpertRm(payload: { id?: number }, deps: ExpertAdminDeps = {}): Promise<AdminResponse> {
  const id = Number(payload?.id);
  if (!Number.isInteger(id) || id <= 0) return { success: false, error: 'usage: expert/rm { id }' };
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    deleteEntry(db, id);
    return { success: true, data: { removed: id } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/** expert/drafts → 待审草稿列表。 */
export async function handleExpertDrafts(_payload: unknown, deps: ExpertAdminDeps = {}): Promise<AdminResponse> {
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    return { success: true, data: { drafts: listDrafts(db) } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/**
 * expert/review {draftId, action:'approve'|'discard', edited?}：
 * approve——草稿（或被 edited 覆盖后的字段）过 validateEntry 后进 entries
 * （provenance 用草稿的，reviewer 必填），删草稿；discard——删草稿。
 */
export async function handleExpertReview(payload: {
  draftId?: number;
  action?: string;
  edited?: Record<string, unknown>;
}, deps: ExpertAdminDeps = {}): Promise<AdminResponse> {
  const draftId = Number(payload?.draftId);
  if (!Number.isInteger(draftId) || draftId <= 0) {
    return { success: false, error: 'usage: expert/review { draftId, action: approve|discard, edited? }' };
  }
  if (payload?.action !== 'approve' && payload?.action !== 'discard') {
    return { success: false, error: `expert/review: 非法 action "${payload?.action}"（允许 approve / discard）` };
  }
  try {
    const db = openExpertStore(deps.baseDir ?? getZhiShiDataDir());
    const draft = getDraftById(db, draftId);
    if (!draft) return { success: false, error: `expert/review: 草稿 #${draftId} 不存在` };
    if (payload.action === 'discard') {
      deleteDraft(db, draftId);
      return { success: true, data: { discarded: draftId } };
    }
    const edited = payload.edited ?? {};
    // P2 覆盖规则：auth 启用时审定人 = 连接身份（edited.reviewer 不能冒签——
    // 批准这个动作的人就是 reviewer）；本地模式保持 edited.reviewer ?? 草稿值。
    const reviewActor = currentActor();
    const reviewer = reviewActor.source === 'token'
      ? reviewActor.name
      : edited.reviewer ?? draft.reviewer;
    const result = validateEntry({
      domain: edited.domain ?? draft.domain,
      kind: edited.kind ?? draft.kind,
      title: edited.title ?? draft.title,
      applicability: edited.applicability ?? draft.applicability,
      content: edited.content ?? draft.content,
      criteria: edited.criteria ?? draft.criteria,
      provenance: draft.provenance,
      reviewer,
      sourceEventId: edited.sourceEventId ?? draft.sourceEventId,
      tags: edited.tags ?? draft.tags,
    });
    if (!result.ok) return { success: false, error: `expert/review 审定校验失败：${result.errors.join('；')}` };
    const entry = insertEntry(db, result.value, computeContentHash(result.value));
    deleteDraft(db, draftId);
    return { success: true, data: { entry } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/**
 * expert/promote-prefill {eventId} → 从 research_events 取该事件，返回预填
 * 字段（title/content 骨架/轨迹引用/domain=task_kind）供 CLI 打开编辑器。
 * 只读——不落任何数据（晋升落库走 expert/add 或编辑器往返，由人审定）。
 */
export async function handleExpertPromotePrefill(payload: { eventId?: number }, deps: ExpertAdminDeps = {}): Promise<AdminResponse> {
  const eventId = Number(payload?.eventId);
  if (!Number.isInteger(eventId) || eventId <= 0) return { success: false, error: 'usage: expert/promote-prefill { eventId }' };
  try {
    const event = getResearchEventById(eventId, deps.memoryBaseDir ?? deps.baseDir ?? getZhiShiDataDir());
    if (!event) return { success: false, error: `expert/promote-prefill: research_events #${eventId} 不存在` };
    const trajectoryLine = event.trajectoryRef ? `\n\n## 轨迹引用\n${event.trajectoryRef}` : '';
    return {
      success: true,
      data: {
        prefill: {
          domain: event.taskKind,
          kind: 'technique',
          title: event.summary.slice(0, 60),
          applicability: '',
          content: `## 背景\n${event.summary}\n\n## 经验\n（在此补充：怎么做、为什么有效）${trajectoryLine}`,
          criteria: '',
          tags: '',
          provenance: 'promoted',
          sourceEventId: event.id,
        },
      },
    };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
// ===== AI 面板控制（term）—— Rust panel_api 的薄代理 =====
// AI 经 CLI 驱动用户可见的内嵌终端（共事不代劳：操作发生在用户眼前）。
// 执行体是 Rust panel_api（127.0.0.1，端口在 panel-api.port）；sidecar 只做
// 转发，让 CLI 维持单端口约定（ZHISHI_PORT）。
// （W6 减法：browser/* 路由随无窗口宿主删除——子 webview 没有父窗口可依附。）
const PANEL_API_ROUTES = new Set([
  'term/open', 'term/list', 'term/write', 'term/read', 'term/close',
]);
export async function handlePanelProxy(route: string, payload: unknown): Promise<AdminResponse> {
  if (!PANEL_API_ROUTES.has(route)) {
    return { success: false, error: `unknown panel route: ${route}` };
  }
  let port: string;
  try {
    port = readFileSync(join(getZhiShiDataDir(), 'panel-api.port'), 'utf-8').trim();
  } catch {
    return {
      success: false,
      error: 'panel-api 未启动（app 未就绪或面板服务未运行）：未找到 panel-api.port',
    };
  }
  if (!port || !/^\d+$/.test(port)) {
    return {
      success: false,
      error: `panel-api 未启动（端口文件无效）: panel-api.port=${JSON.stringify(port)}`,
    };
  }
  try {
    const resp = await fetch(`http://127.0.0.1:${port}/${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload ?? {}),
      signal: AbortSignal.timeout(35_000), // eval 最长 30s + 余量
    });
    const text = await resp.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      // Rust/axum 在反序列化失败等情况下会返回纯文本（如 "Failed to deserialize ..."），
      // 不应把整段响应当 JSON 解析失败抛给用户，而是透出原始文本与 HTTP 状态。
      return {
        success: false,
        error: `panel-api 返回非 JSON 响应 (HTTP ${resp.status}): ${text.slice(0, 300)}`,
      };
    }
    if (!resp.ok) {
      const msg =
        data && typeof data === 'object' && 'error' in data
          ? String((data as Record<string, unknown>).error)
          : `HTTP ${resp.status}`;
      return { success: false, error: `panel-api 调用失败: ${msg}` };
    }
    // D14 边界标记登记（P1 E6）：term/open 带 env 字段时在 sidecar 侧缓存
    // terminalId → envTag，供 agent-session 边界门控（classifyBoundary 的
    // envLookup）查询；term/close 注销。Rust TerminalManager 是持久载体，
    // 这里只是查询缓存，登记失败不阻塞开门。
    if (route === 'term/open' && data && typeof data === 'object') {
      const d = data as Record<string, unknown>;
      const env = (payload as Record<string, unknown> | null)?.env;
      if (typeof d.terminalId === 'string' && typeof env === 'string' && env.trim()) {
        registerTerminalEnvTag(d.terminalId, env.trim());
      }
    }
    if (route === 'term/close') {
      const terminalId = (payload as Record<string, unknown> | null)?.terminalId;
      if (typeof terminalId === 'string') unregisterTerminalEnvTag(terminalId);
    }
    return { success: true, data: data as Record<string, unknown> };
  } catch (err) {
    return {
      success: false,
      error: `panel-api unavailable（app 未就绪或端口 ${port} 不可达）: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
}
/**
 * 信任账本写入口（宪章 §5.1）：Rust TaskStore 的状态迁移钩子经这里记账。
 * 缓冲兼容：sidecar 不在场时 Rust 落 trust.json，恢复后走 trust/import 补账。
 */
export async function handleTrustEvent(payload: TrustTransitionInput): Promise<AdminResponse> {
  if (!payload || typeof payload.taskId !== 'string' || typeof payload.from !== 'string' || typeof payload.to !== 'string') {
    return { success: false, error: 'usage: trust/event { taskId, taskName, from, to, actor, source? }' };
  }
  // P2 署名：actor 二分（agent/user）不动，旁记具体是谁（请求 actor 名）。
  const recorded = recordTrustTransition({ ...payload, actorName: currentActor().name });
  return { success: true, data: { recorded } };
}
export async function handleTrustLedger(payload: { limit?: number }): Promise<AdminResponse> {
  return { success: true, data: readTrustLedger(payload.limit ?? 200) };
}
export async function handleTrustResolve(payload: { accepted?: boolean }): Promise<AdminResponse> {
  return { success: true, data: resolveTrustSuggestion(payload.accepted === true) };
}
export async function handleTrustReset(): Promise<AdminResponse> {
  return { success: true, data: resetTrustLedger() };
}
export async function handleTrustImport(payload: Parameters<typeof importTrustBuffer>[0]): Promise<AdminResponse> {
  importTrustBuffer(payload ?? {});
  return { success: true };
}
/**
 * 安全研究员版 P1 E1 — probe local execution-environment engines
 * (docker / Hyper-V / VirtualBox / VMware / libvirt / ssh) and return the
 * structured report with per-engine install guidance. Cached for 30s;
 * `forceFresh: true` (CLI `--fresh`) bypasses the cache for a real re-probe.
 */
export async function handleEnvironmentEngines(payload: {
  forceFresh?: boolean;
}): Promise<AdminResponse> {
  try {
    const report = await detectEnvironmentEnginesCached(undefined, {
      forceFresh: payload.forceFresh === true,
    });
    return { success: true, data: report };
  } catch (err) {
    return {
      success: false,
      error: `Environment engine probe failed: ${err instanceof Error ? err.message : String(err)}`,
      recoveryHint: {
        recoveryCommand: 'zhishi env engines --fresh',
        message: 'Bypass the 30s detect cache and re-probe.',
      },
    };
  }
}
// ---------------------------------------------------------------------------
// 安全研究员版 P1 E3 — named-environment registry (config.json::environments)
// ---------------------------------------------------------------------------
/** `environment/list` — list all registered environments (legacy configs → []).
 *  1.4.9：附带集合内工具口径（capabilityTools = {total, missing}）——GUI
 *  「在场 M/N」与缺失清单的数据源（capabilityMissing 是全探测面落盘，
 *  展示只关心能力集合涉及的工具）。
 *  1.7.8：清单含内置本机条目（kind='local' 的 Windows 宿主，design
 *  local-env-design.md）——config 无 'local' 时以虚拟内置条目出现。 */
export function handleEnvironmentList(): AdminResponse {
  const entries = listEnvironmentsWithBuiltin(loadConfig());
  const recipes = scanRecipes(defaultRecipesRoot());
  const manifests = loadDomainManifests();
  const environments = entries.map((e) => {
    const scope = capabilityMissingInScope(e, recipes, manifests);
    const withScope = scope ? { ...e, capabilityTools: scope } : e;
    // 1.8.7 P5 占用投影（additive）：谁在用、哪条线、自何时；无占用不加键。
    const occ = envOccupancy(e.id);
    return occ ? { ...withScope, occupancy: occ } : withScope;
  });
  return { success: true, data: { environments } };
}
/** `environment/add` — validate then persist a new entry (id must be unique).
 *  1.6.5 密钥引导：keyPath 缺省且带了瞬传 password → 先经密码通道推公钥
 *  （bootstrapKeyForTarget），生成的 keyPath 落条目；password 在 validate
 *  之前剥离（registry 的 FORBIDDEN_SECRET_FIELDS 会拒——它是纯校验器，
 *  不认识「瞬传」语义，剥离是本 handler 的职责）。引导失败 → 整体不登记。 */
export async function handleEnvironmentAdd(
  payload: Record<string, unknown>,
): Promise<AdminResponse> {
  const bootstrapPassword = typeof payload.password === 'string' && payload.password ? payload.password : undefined;
  const cleanPayload = { ...payload };
  delete cleanPayload.password;
  const validated = validateEnvironmentEntry(cleanPayload);
  if (!validated.ok) return { success: false, error: validated.error };
  const entry = { ...validated.entry, createdAt: new Date().toISOString() };
  // OS 家族自动判定:vm 条目带 vmx 且未显式声明 → 读 .vmx 的 guestOS
  // (纯宿主文件读,VM 关着也能判;os-family.ts)。读不到保持缺省 linux。
  if (entry.kind === 'vm' && entry.vmx && !entry.osFamily) {
    const detected = detectOsFamilyFromVmx(entry.vmx);
    if (detected) entry.osFamily = detected;
  }
  if (bootstrapPassword) {
    if (!entry.keyPath && (entry.kind === 'ssh' || entry.kind === 'vm')) {
      const boot = await keyBootstrapImpl(
        {
          kind: entry.kind,
          host: entry.host,
          address: entry.address,
          user: entry.user ?? '',
          port: entry.port,
          osFamily: osFamilyOf(entry),
          vmx: entry.vmx,
          vmName: entry.vmName,
          id: entry.id,
        },
        bootstrapPassword,
        { keysDir: join(getZhiShiDataDir(), 'keys'), templates: loadConfig().vmTemplates },
      );
      if (!boot.ok) {
        return { success: false, error: `密钥引导失败（未登记 "${entry.id}"）：${boot.error}` };
      }
      entry.keyPath = boot.keyPath;
    } else if (entry.keyPath) {
      return { success: false, error: '同时给了 keyPath 和密码——密钥引导只在缺 keyPath 时进行；密码不会被存储（D-T4）' };
    }
  }
  // 能力集合顺手探测(1.3.7 场景 3):有可用通道的条目(ssh 有 host /
  // docker 有 container / vm 有 address)登记前试推一次「配方绑定域 ∪
  // 工具探测域」。探测是锦上添花不是门槛——失败静默,不阻塞登记。
  const probeable =
    (entry.kind === 'ssh' && entry.host) ||
    (entry.kind === 'docker' && entry.container) ||
    (entry.kind === 'vm' && entry.address);
  if (probeable) {
    const probed = await probeEnvironmentCapabilities(entry, {
      recipes: scanRecipes(defaultRecipesRoot()),
      manifests: loadDomainManifests(),
      exec: (e, script, opts) => capabilityExecImpl(e, script, opts),
    });
    if (probed) Object.assign(entry, probed);
  }
  try {
    const saved = await atomicModifyConfig((config) => {
      const added = addEnvironmentEntry(listEnvironments(config), entry);
      if (!added.ok) throw new Error(added.error);
      return { ...config, environments: added.entries };
    });
    return { success: true, data: { environments: saved.environments, added: entry } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/** `environment/rename` — 改名（别名，1.6.6）：只动 name（显示名），id 是
 * 身份绝不改（env-sessions/selection/会话锚全挂 id）。name 空串 = 清除别名
 * （回显 id）。 */
export async function handleEnvironmentRename(payload: {
  id?: string;
  name?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  if (id === LOCAL_ENV_ID) {
    return { success: false, error: `环境 "${LOCAL_ENV_ID}" 是内置本机条目（1.7.8）——显示名固定，不可改名` };
  }
  if (typeof payload.name !== 'string') {
    return { success: false, error: 'Missing required argument: <name>（新名称；空串 = 清除别名回显 id）' };
  }
  try {
    const saved = await atomicModifyConfig((config) => {
      const renamed = renameEnvironmentEntry(listEnvironments(config), id, payload.name as string);
      if (!renamed.ok) throw new Error(renamed.error);
      return { ...config, environments: renamed.entries };
    });
    return { success: true, data: { environments: saved.environments, id, name: payload.name.trim() } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/**
 * `environment/set` — 条目字段的部分更新（2.0.6）。
 *
 * 存在理由：`environment/add` 只增不改、也没有 update 路由——`keyPath` 一旦
 * 被写进条目（VM 模板会带出来）就再也摘不掉，而 `sshAuthMethod` 密钥优先，
 * 只认密码的设备永远走不通（2026-10 Junos vSRX 实机：模板塞的 keyPath 让
 * passwordRef 永久失效，用户只能删条目重登，丢 vmx/配方/快照锚）。
 *
 * 语义：
 * - 只收「引用/连接」字段（ENV_SETTABLE_FIELDS）；密码本体仍拒（D-T4）。
 * - 给值 = 改；给空串或 null = 清除；`--clear key-path,password-ref` 同效。
 * - 没有任何变更 = 只读回显（补上缺失的「看单条」入口）。
 * - 落盘前用 validateEnvironmentEntry 校验合并结果（kind 必填、凭据二选一）。
 */
export const ENV_SETTABLE_FIELDS = ['user', 'keyPath', 'passwordRef', 'host', 'address', 'osFamily', 'port'] as const;

export async function handleEnvironmentSet(payload: {
  id?: string;
  clear?: string | string[];
  user?: string | null;
  keyPath?: string | null;
  passwordRef?: string | null;
  host?: string | null;
  address?: string | null;
  osFamily?: string | null;
  port?: number | string | null;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>（zhishi env list 查看已有环境）' };
  if (id === LOCAL_ENV_ID) {
    return { success: false, error: `环境 "${LOCAL_ENV_ID}" 是内置本机条目（1.7.8）——字段固定，不可改` };
  }
  const config = loadConfig();
  const entry = findEnvironmentEntry(listEnvironments(config), id);
  if (!entry) return { success: false, error: `未找到环境 "${id}"（zhishi env list 查看已有环境）` };

  const clearList = (Array.isArray(payload.clear)
    ? payload.clear
    : typeof payload.clear === 'string' ? payload.clear.split(',') : [])
    // CLI 惯用 kebab（--clear key-path），条目字段是 camel——两种写法都收
    .map((f) => f.trim().replace(/^--/, '').replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()))
    .filter(Boolean);
  const unknown = clearList.find((f) => !(ENV_SETTABLE_FIELDS as readonly string[]).includes(f));
  if (unknown) {
    return { success: false, error: `--clear 不支持字段 "${unknown}"（可选：${ENV_SETTABLE_FIELDS.join(' / ')}）` };
  }

  const next = { ...entry } as Record<string, unknown>;
  let changed = false;
  for (const field of ENV_SETTABLE_FIELDS) {
    const raw = (payload as Record<string, unknown>)[field];
    if (raw === undefined) continue;
    const blank = raw === null || (typeof raw === 'string' && raw.trim() === '');
    if (blank) {
      if (field in next) { delete next[field]; changed = true; }
      continue;
    }
    if (field === 'osFamily' && raw !== 'linux' && raw !== 'windows') {
      return {
        success: false,
        error:
          `osFamily 只接受 linux / windows（收到：${String(raw)}）。` +
          '防火墙/网络设备（Junos、FreeBSD、OpenWrt）保持 linux 即可——远端超时包装按实际能力自适应。',
      };
    }
    next[field] = field === 'port' ? Number(String(raw).trim()) : String(raw).trim();
    changed = true;
  }
  for (const field of clearList) {
    if (field in next) { delete next[field]; changed = true; }
  }

  if (!changed) return { success: true, data: { entry, changed: false } };

  const validated = validateEnvironmentEntry(next);
  if (!validated.ok) return { success: false, error: validated.error };
  try {
    const saved = await atomicModifyConfig((cfg) => {
      const all = listEnvironments(cfg);
      const idx = all.findIndex((e) => e.id === id);
      if (idx < 0) throw new Error(`未找到环境 "${id}"（可能在本次修改期间被删除）`);
      const entries = [...all];
      entries[idx] = next as unknown as EnvironmentEntry;
      return { ...cfg, environments: entries };
    });
    return { success: true, data: { environments: saved.environments, entry: next, changed: true } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
/** `environment/open` — resolve the entry to an access command and open it in
 * the embedded terminal via the same panel proxy path as `term open --cmd`.
 * Response carries the panel's data (terminalId) plus the resolved command.
 */
export async function handleEnvironmentOpen(payload: {
  id?: string;
  workspacePath?: string;
  rows?: number;
  cols?: number;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) {
    return {
      success: false,
      error: 'Missing required argument: <id>',
      recoveryHint: {
        recoveryCommand: 'zhishi env list',
        message: 'See registered environment ids.',
      },
    };
  }
  // 1.7.8：清单含内置本机条目——`env open local` 开宿主终端（cmd.exe）。
  const entry = findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), id);
  if (!entry) {
    return {
      success: false,
      error: `未找到环境 "${id}"`,
      recoveryHint: {
        recoveryCommand: 'zhishi env list',
        message: 'See registered environment ids.',
      },
    };
  }
  const resolved = resolveEnvOpenCommand(entry);
  if (!resolved.ok) return { success: false, error: resolved.error };
  // D14 边界标记（P1 E6）：按条目 kind 生成 envTag（docker:<c> / vm:<name> /
  // range:<host>），随 term/open 透传到 Rust 会话并登记进 sidecar 查询缓存——
  // 之后 agent 对该终端的 write/read 被边界门控判为 in-env，自动放行。
  const envTag = envTagForEntry(entry);
  const opened = await handlePanelProxy('term/open', {
    workspacePath: payload.workspacePath || process.cwd(),
    rows: payload.rows,
    cols: payload.cols,
    cmd: resolved.cmd,
    env: envTag,
  });
  if (!opened.success) return opened;
  return {
    success: true,
    data: { ...(opened.data as Record<string, unknown>), envId: entry.id, cmd: resolved.cmd },
  };
}
// ---------------------------------------------------------------------------
// 安全研究员版 P1 E4 — environment recipes（环境配方）+ docker 生命周期
// ---------------------------------------------------------------------------
/** `environment/recipes` — 扫描配方根目录；invalid 配方带原因列出，不炸整体。 */
export function handleEnvironmentRecipes(): AdminResponse {
  try {
    const root = defaultRecipesRoot();
    return { success: true, data: { root, recipes: scanRecipes(root) } };
  } catch (err) {
    return {
      success: false,
      error: `Environment recipes scan failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
/** `environment/up` — 1.5.10 三层模型：同配方容器在跑幂等返回 / 已停止
 *  docker start 现场续上 / 无容器有镜像直接 run / 无镜像 build+run（docker
 *  配方）；VM 配方拷贝模板 + 起 VM（P2 vmrun 驱动）。 */
/** 1.8.7 P5：up 幂等命中他人占用中的环境 → warning（软语义，不阻断；
 *  本地单用户同一 actor 永不触发）。 */
function upOccupancyWarning(envId: string): { warning?: string } {
  const occ = envOccupancy(envId);
  return occ && occ.by !== currentActor().name
    ? { warning: formatOccupancyWarning(envId, occ) }
    : {};
}
export async function handleEnvironmentUp(payload: {
  recipe?: string;
  workspace?: string;
  vmBase?: string;
  user?: string;
  keyPath?: string;
  passwordRef?: string;
  /** 1.5.10：镜像行「启动为环境」传 true——跳过已停止容器续现场分支，
   *  从镜像派生新容器（老容器现场不动）。 */
  fresh?: boolean;
}): Promise<AdminResponse> {
  const id = typeof payload.recipe === 'string' ? payload.recipe.trim() : '';
  if (!id) {
    return {
      success: false,
      error: 'Missing required argument: <recipe>',
      recoveryHint: {
        recoveryCommand: 'zhishi env recipes',
        message: 'See available environment recipes.',
      },
    };
  }
  const recipe = loadRecipe(defaultRecipesRoot(), id);
  if (!recipe) {
    return {
      success: false,
      error: `未找到环境类型 "${id}"`,
      recoveryHint: {
        recoveryCommand: 'zhishi env recipes',
        message: 'See available environment recipes.',
      },
    };
  }
  if (!recipe.valid) {
    return {
      success: false,
      error: `环境类型 "${id}" 无效：${recipe.invalidReasons.join('；')}`,
    };
  }
  const workspace = typeof payload.workspace === 'string' && payload.workspace.trim()
    ? payload.workspace.trim()
    : process.cwd();
  // VM 配方（P2）：按 frontmatter vm_engine 分发驱动（缺省 vmware）。
  // 1.3.7「实例即环境」：三驱动统一 id = 实例名（vmware = vmx stem，
  // hyperv/vbox = 派生实例名），up 后回写 env 条目（kind: vm，
  // vmx 只是 vmware 条目的定位辅助），幂等重 up。
  // vmBase 解析顺序（P2 V6）：--vm-base 旗标 > 配方 frontmatter vm_base >
  // config.json::vmTemplates（env adopt 的产出）。vmTemplates 回落只对
  // vmware 生效（P2 B3）——hyperv/vbox 的模板引用只走 vm_base/--vm-base，
  // 缺模板时由驱动报「adopt/build 暂只支持 vmware」的引导。
  if (recipe.base === 'vm') {
    const driver = resolveVmDriver(recipe);
    const template = driver === 'vmware' ? loadConfig().vmTemplates?.[recipe.id] : undefined;
    const vmBase = typeof payload.vmBase === 'string' && payload.vmBase.trim()
      ? payload.vmBase.trim()
      : template?.vmx;
    const user = typeof payload.user === 'string' && payload.user.trim()
      ? payload.user.trim()
      : template?.user ?? recipe.vmUser;
    const keyPath = typeof payload.keyPath === 'string' && payload.keyPath.trim()
      ? payload.keyPath.trim()
      : template?.keyPath;
    // guest-exec 凭据引用(D-T4):旗标 > 模板;断网 VM 的执行通道靠它。
    const passwordRef = typeof payload.passwordRef === 'string' && payload.passwordRef.trim()
      ? payload.passwordRef.trim()
      : template?.passwordRef;
    const result = driver === 'hyperv'
      ? await hypervEnvUp(recipe, workspace, { vmBase })
      : driver === 'vbox'
        ? await vboxEnvUp(recipe, workspace, { vmBase })
        : await vmEnvUp(recipe, workspace, { vmBase });
    if (!result.ok) return { success: false, error: result.error };
    const instance = result.instance;
    // 1.3.7「实例即环境」：三驱动统一 id = 实例名（vmware = vmx 文件 stem，
    // hyperv/vbox = 派生实例名）。vmx 退化为纯定位辅助（down/rm/ps/快照/
    // 回滚 的解析锚），不再决定 id 语义。vmware 无论是否拿到 address 都
    // 登记（断网 VM 走 guest-exec 通道）；hyperv/vbox 仍只在拿到地址时
    // 回写。幂等重 up：同 id 条目先摘再加（刷新 address / vmx），不报「已存在」。
    if (driver === 'vmware' || instance.address) {
      try {
        const entryVmx = driver === 'vmware' ? (instance as VmInstance).vmx : undefined;
        const entry = {
              id: instance.name,
              kind: 'vm' as const,
              name: `${recipe.name}（${recipe.id}）`,
              recipeId: recipe.id,
              // 1.3.8 多配方：up 回写初始化绑定集合 [主配方]。
              recipeIds: [recipe.id],
              vmName: instance.name,
              ...(entryVmx ? { vmx: entryVmx } : {}),
              // OS 家族:vmx 静态判定(guestOS 字段);读不到回落配方声明
              // os_family(1.6.4——pwn-win 等 windows 配方声明即事实),再缺省 linux。
              ...(entryVmx && detectOsFamilyFromVmx(entryVmx)
                ? { osFamily: detectOsFamilyFromVmx(entryVmx)! }
                : recipe.osFamily
                  ? { osFamily: recipe.osFamily }
                  : {}),
              ...(instance.address ? { address: instance.address } : {}),
              ...(user ? { user } : {}),
              ...(keyPath ? { keyPath } : {}),
              ...(passwordRef ? { passwordRef } : {}),
              createdAt: new Date().toISOString(),
            };
        // 探测全集自检(1.3.7 场景 3,与 docker 路径对齐):拿到地址的 VM
        // 回写前当场跑一条批量探测(全配方工具并集)——声明工具漂移证据落
        // toolCheck,在场工具→域 ∪ 配方绑定域落 capabilityDomains;无地址
        // (断网/未就绪)或通道失败 → 降级为无自检无能力字段,不阻断 up。
        if (instance.address) {
          Object.assign(entry, await runEnvProbeWithCapabilities(entry, recipe.tools));
        }
        await atomicModifyConfig((config) => {
          let entries = listEnvironments(config);
          if (findEnvironmentEntry(entries, entry.id)) {
            const removed = removeEnvironmentEntry(entries, entry.id);
            if (!removed.ok) throw new Error(removed.error);
            entries = removed.entries;
          }
          const added = addEnvironmentEntry(entries, entry);
          if (!added.ok) throw new Error(added.error);
          return { ...config, environments: added.entries };
        });
      } catch (err) {
        console.warn(`[environment/up] VM 已启动但 env 条目回写失败：${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return { success: true, data: { instance, ...upOccupancyWarning(instance.name) } };
  }
  const result = await envUp(recipe, workspace, {
    logDir: join(getZhiShiDataDir(), 'logs', 'environments'),
    ...(payload.fresh === true ? { fresh: true } : {}),
  });
  if (!result.ok) return { success: false, error: result.error };
  try {
    await writebackDockerEnvEntry(recipe, result.instance);
  } catch (err) {
    console.warn(`[environment/up] docker 已启动但 env 条目回写失败：${err instanceof Error ? err.message : String(err)}`);
  }
  return { success: true, data: { instance: result.instance, ...upOccupancyWarning(result.instance.name) } };
}
/**
 * docker 配方的注册表回写（1.5.10 从 environment/up 抽出，up/rebuild/reset
 * 共用）：id = 容器名，container 是执行通道（docker exec）与 ps/down 的定位锚。
 * 幂等：obsoleteIds 与同 id 条目先摘再加（rebuild/reset 换新容器名时把旧
 * 容器名的登记一并摘掉）。回写前当场跑探测全集自检（1.3.7 场景 3）；探测
 * 失败降级为无能力字段，不阻断。
 */
async function writebackDockerEnvEntry(
  recipe: EnvironmentRecipe,
  instance: EnvInstance,
  obsoleteIds: string[] = [],
): Promise<void> {
  const entry = {
    id: instance.name,
    kind: 'docker' as const,
    name: `${recipe.name}（${recipe.id}）`,
    recipeId: recipe.id,
    // 1.3.8 多配方：up 回写初始化绑定集合 [主配方]。
    recipeIds: [recipe.id],
    container: instance.name,
    // 1.5.10：/workspace 宿主源目录落登记（详情模态「这个容器的 /workspace
    // 是哪」的展示源；容器 label zhishi.workspace 是运行态事实源）。
    ...(instance.workspace ? { workspace: instance.workspace } : {}),
    // 探测全集自检(1.3.7 场景 3):构建后当场跑一条批量探测(全配方工具
    // 并集)——声明工具漂移证据落 toolCheck,在场工具→域 ∪ 配方绑定域落
    // capabilityDomains;失败降级为无自检无能力字段,不阻断 up。
    // 1.5.7:传入 firstRunTools——首跑钩子正在后台装的工具探测未命中,
    // 落 capabilityPending(已登记待装)而不进 missing 双计数。
    // 注意 stub 条目必须带 recipeId——绑定域反查(candidate)靠它。
    ...(await runEnvProbeWithCapabilities(
      {
        id: instance.name,
        kind: 'docker',
        container: instance.name,
        recipeId: recipe.id,
        createdAt: '',
      },
      recipe.tools,
      recipe.firstRunTools,
    )),
    createdAt: new Date().toISOString(),
  };
  await atomicModifyConfig((config) => {
    let entries = listEnvironments(config);
    for (const oid of new Set([...obsoleteIds, entry.id])) {
      if (findEnvironmentEntry(entries, oid)) {
        const removed = removeEnvironmentEntry(entries, oid);
        if (!removed.ok) throw new Error(removed.error);
        entries = removed.entries;
      }
    }
    const added = addEnvironmentEntry(entries, entry);
    if (!added.ok) throw new Error(added.error);
    return { ...config, environments: added.entries };
  });
}
/** `environment/rebuild` — 1.5.10 显式重建（docker 配方）：强制 docker
 *  build（不看镜像在不在——配方内容更新/镜像损坏的入口）→ 成功后 stop+rm
 *  同配方旧容器（旧现场随重建销毁）→ run 新容器 → 回写（与 up 同尾段）。
 *  build 失败旧容器不动。VM 配方的重建走 environment/build（模板构建）。 */
export async function handleEnvironmentRebuild(payload: {
  recipe?: string;
  workspace?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.recipe === 'string' ? payload.recipe.trim() : '';
  if (!id) {
    return {
      success: false,
      error: 'Missing required argument: <recipe>',
      recoveryHint: {
        recoveryCommand: 'zhishi env recipes',
        message: 'See available environment recipes.',
      },
    };
  }
  const recipe = loadRecipe(defaultRecipesRoot(), id);
  if (!recipe) {
    return { success: false, error: `未找到环境类型 "${id}"` };
  }
  if (!recipe.valid) {
    return { success: false, error: `环境类型 "${id}" 无效：${recipe.invalidReasons.join('；')}` };
  }
  if (recipe.base === 'vm') {
    return { success: false, error: `配方 "${id}" 是 VM 配方——重建走 environment/build（模板构建）` };
  }
  const workspace = typeof payload.workspace === 'string' && payload.workspace.trim()
    ? payload.workspace.trim()
    : process.cwd();
  // 重建会换新容器名——记下同配方旧登记，回写时一并摘掉。
  const obsoleteIds = listEnvironments(loadConfig())
    .filter((e) => e.kind === 'docker' && e.recipeId === recipe.id)
    .map((e) => e.id);
  const result = await envRebuild(recipe, workspace, {
    logDir: join(getZhiShiDataDir(), 'logs', 'environments'),
  });
  if (!result.ok) return { success: false, error: result.error };
  try {
    await writebackDockerEnvEntry(recipe, result.instance, obsoleteIds);
  } catch (err) {
    console.warn(`[environment/rebuild] docker 已重建但 env 条目回写失败：${err instanceof Error ? err.message : String(err)}`);
  }
  return { success: true, data: { instance: result.instance } };
}
/** `environment/reset` — 1.5.10 显式重置（docker 条目）：镜像不动，stop+rm
 *  条目容器 → run 新容器（要干净房间时人选）→ 回写新条目、摘旧条目。
 *  无容器可 rm 时直接 run（幂等）。workspace 缺省取旧容器的
 *  zhishi.workspace label（现场挂载不变），无容器时回落 cwd。 */
export async function handleEnvironmentReset(payload: {
  id?: string;
  workspace?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) {
    return { success: false, error: 'Missing required argument: <id>' };
  }
  const entry = findEnvironmentEntry(listEnvironments(loadConfig()), id);
  if (!entry) {
    return { success: false, error: `未找到环境 "${id}"（zhishi env list 查看已有环境）` };
  }
  if (entry.kind !== 'docker') {
    return { success: false, error: `环境 "${id}" 不是 docker 条目（kind=${entry.kind}）——重置只适用于 docker 环境` };
  }
  const recipeId = entry.recipeId ?? entry.recipeIds?.[0];
  if (!recipeId) {
    return { success: false, error: `环境 "${id}" 无配方归属（recipeId 缺失），无法重置` };
  }
  const workspace = typeof payload.workspace === 'string' && payload.workspace.trim()
    ? payload.workspace.trim()
    : undefined;
  const result = await envReset(recipeId, workspace, {
    container: entry.container ?? entry.id,
    logDir: join(getZhiShiDataDir(), 'logs', 'environments'),
  });
  if (!result.ok) return { success: false, error: result.error };
  // 回写：配方文件在 → 全字段（含探测自检）；不在（reset 不 build，不依赖
  // 配方目录）→ 最小 stub 配方只供条目命名/归属，探测面为空。
  try {
    const recipe = loadRecipe(defaultRecipesRoot(), recipeId);
    const recipeForWriteback: EnvironmentRecipe = recipe ?? {
      id: recipeId,
      dir: '',
      name: recipeId,
      description: '',
      base: 'docker',
      tools: [],
      valid: true,
      invalidReasons: [],
    };
    await writebackDockerEnvEntry(recipeForWriteback, result.instance, [entry.id]);
  } catch (err) {
    console.warn(`[environment/reset] docker 已重置但 env 条目回写失败：${err instanceof Error ? err.message : String(err)}`);
  }
  return { success: true, data: { instance: result.instance } };
}
// ---------------------------------------------------------------------------
// 1.3.7 场景 3 — 能力集合现场推导（B 方案：配方绑定域 ∪ 工具探测域）
// ---------------------------------------------------------------------------
/**
 * 能力探测的执行通道（生产 = env-exec 统一分派）。模块级可替换——up/add/
 * capability-refresh 的接线测试注入假通道，绝不真连环境。
 */
const defaultCapabilityExec: CapabilityExecFn = (entry, script, opts) =>
  execInEnvironment(entry, script, opts);
let capabilityExecImpl: CapabilityExecFn = defaultCapabilityExec;
/** 测试注入能力探测通道（传 null 复位为生产通道）。 */
export function __setCapabilityExecForTests(fn: CapabilityExecFn | null): void {
  capabilityExecImpl = fn ?? defaultCapabilityExec;
}
/**
 * 探测全集自检（1.3.7：把 env up 的 toolCheck 步骤扩成「探测全集」）——
 * 一条批量探测命令覆盖「全配方工具并集 ∪ 本配方声明工具」，一份输出两吃：
 *   - toolCheck：parseToolCheckOutput(stdout, 本配方声明)（漂移证据，语义不变）；
 *   - 能力集合：OK 行工具 → 工具→域反推 ∪ 配方绑定域（capability-derive.ts）。
 * 通道失败 → {}（不写能力字段也不写 toolCheck，保 baseline 行为，不阻断 up）。
 * 空探测面（1.3.10 #4）：也走 bound 分支——与 probeEnvironmentCapabilities
 * 对齐，「绑定域恒在」不因无工具可探而丢能力字段。
 * 1.5.7：third 参 firstRunTools（配方首跑安装声明）——pending =
 * firstRunTools − 在场 随探测落盘（capabilityPending，空则不出字段）；
 * pending 工具不进 capabilityMissing 双计数。通道失败时 {} 的纪律对
 * pending 同样成立（探测失败不动 pending）。
 */
export async function runEnvProbeWithCapabilities(
  entry: EnvironmentEntry,
  recipeTools: string[],
  firstRunTools?: string[],
): Promise<{
  toolCheck?: { ok: boolean; missing: string[]; checkedAt: string };
  capabilityDomains?: string[];
  capabilityDerivedAt?: string;
  capabilityMissing?: string[];
  capabilityPending?: string[];
}> {
  const recipes = scanRecipes(defaultRecipesRoot());
  const surface = [...new Set([...collectProbeSurface(recipes), ...recipeTools, ...(firstRunTools ?? [])])].sort((a, b) =>
    a.localeCompare(b),
  );
  if (surface.length === 0) {
    // 对齐 probeEnvironmentCapabilities 的空 surface 语义：无工具可探仍出
    // 绑定域（bound-only）；条目无绑定域才保持 {}（不写能力字段）。
    const bound = boundDomainsForEntry(entry, loadDomainManifests());
    if (bound.length === 0) return {};
    return { capabilityDomains: bound, capabilityDerivedAt: new Date().toISOString() };
  }
  try {
    const r = await capabilityExecImpl(entry, buildToolCheckScript(surface, osFamilyOf(entry)), {
      timeoutMs: CAPABILITY_PROBE_TIMEOUT_MS,
    });
    if (!r.ok) return {};
    const stdout = r.stdout ?? '';
    const now = new Date().toISOString();
    const out: {
      toolCheck?: { ok: boolean; missing: string[]; checkedAt: string };
      capabilityDomains?: string[];
      capabilityDerivedAt?: string;
      capabilityMissing?: string[];
      capabilityPending?: string[];
    } = {};
    if (recipeTools.length > 0) {
      out.toolCheck = { ...parseToolCheckOutput(stdout, recipeTools), checkedAt: now };
    }
    const present = parseProbePresentTools(stdout);
    // 1.5.7：pending = firstRunTools − 在场（已登记待装）。
    const pendingSet = new Set((firstRunTools ?? []).filter((t) => !present.has(t)));
    if (firstRunTools !== undefined && pendingSet.size > 0) {
      out.capabilityPending = [...pendingSet].sort((a, b) => a.localeCompare(b));
    }
    // 1.4.9：MISS 清单随探测落盘（全集——展示侧按集合内配方过滤）。
    // 1.5.7：减去 pending——待装工具不进 missing 双计数。
    out.capabilityMissing = surface.filter((t) => !present.has(t) && !pendingSet.has(t));
    const manifests = loadDomainManifests();
    const domains = mergeCapabilityDomains(
      boundDomainsForEntry(entry, manifests),
      probedDomainsForTools(
        present,
        buildToolDomainIndex(recipes, manifests),
        manifests,
      ),
    );
    if (domains.length > 0) {
      out.capabilityDomains = domains;
      out.capabilityDerivedAt = now;
    }
    return out;
  } catch {
    return {};
  }
}
/**
 * 能力重推 + 回写（environment/capability-refresh 与 domain/check 顺带刷新共用）。
 * 探测失败 → null（调用方保留旧能力字段，不清空；1.5.7：capabilityPending
 * 同样不动——探测失败不碰待装清单）。
 * 1.5.7 待装闭环：探测命中 pending 工具（首跑装完）→ 从 pending 摘除；
 * pending 空 → 删字段；探测未执行（bound-only）→ pending 保持旧值。
 */
export async function refreshEntryCapabilities(
  entry: EnvironmentEntry,
): Promise<{ capabilityDomains: string[]; capabilityDerivedAt: string; capabilityMissing?: string[]; capabilityPending?: string[]; localToolchain?: { present: string[]; missing: string[] } } | null> {
  const probed = await probeEnvironmentCapabilities(entry, {
    recipes: scanRecipes(defaultRecipesRoot()),
    manifests: loadDomainManifests(),
    exec: (e, script, opts) => capabilityExecImpl(e, script, opts),
  });
  if (!probed) return null;
  try {
    await atomicModifyConfig((config) => {
      const current = listEnvironments(config);
      // 1.7.8 内置本机条目的物化点：虚拟条目平时不落 config——首次探测
      // 有产出时把「内置形态 + 探测字段」作为落盘副本写进 config（此后
      // listEnvironmentsWithBuiltin 用副本，状态字段不再丢）。config 已有
      // 'local'（此前的副本/手工条目）→ 走正常 map 回写分支。
      if (entry.id === LOCAL_ENV_ID && !current.some((e) => e.id === LOCAL_ENV_ID)) {
        const materialized: EnvironmentEntry = {
          ...builtinLocalEntry(),
          capabilityDomains: probed.capabilityDomains,
          capabilityDerivedAt: probed.capabilityDerivedAt,
          capabilityMissing: probed.capabilityMissing ?? [],
          ...(probed.localToolchain
            ? { localToolchain: { ...probed.localToolchain, checkedAt: probed.capabilityDerivedAt } }
            : {}),
        };
        return { ...config, environments: [materialized, ...current] };
      }
      const entries = current.map((e) => {
        if (e.id !== entry.id) return e;
        // 1.5.7：pending 三态——undefined（探测未执行/本就无 pending）保留旧值；
        // 空数组（全部装完）删字段；非空（部分装完）写新清单。
        const { capabilityPending: oldPending, ...rest } = e;
        const next: EnvironmentEntry = {
          ...rest,
          capabilityDomains: probed.capabilityDomains,
          capabilityDerivedAt: probed.capabilityDerivedAt,
          // 1.4.9：MISS 清单随重推落盘；探测未执行（bound-only）时清掉
          // 旧缺失——缺失真相跟着最近一次真探测走。
          capabilityMissing: probed.capabilityMissing ?? [],
        };
        if (probed.localToolchain) {
          next.localToolchain = { ...probed.localToolchain, checkedAt: probed.capabilityDerivedAt };
        }
        const nextPending =
          probed.capabilityPending === undefined ? oldPending : probed.capabilityPending;
        if (nextPending && nextPending.length > 0) next.capabilityPending = nextPending;
        return next;
      });
      return { ...config, environments: entries };
    });
  } catch (err) {
    console.warn(`[environment/capability] 能力字段回写失败：${err instanceof Error ? err.message : String(err)}`);
  }
  return probed;
}
/** `environment/capability-refresh` — 重推一个登记环境的能力集合并回写
 *  （GUI 手动刷新入口）。1.7.8：id='local' 解析内置本机条目——探测产出
 *  （含本机工具链 OK/MISS）经 refreshEntryCapabilities 物化落盘。探测通道
 *  不可用 → success:false，旧能力字段不动。 */
export async function handleEnvironmentCapabilityRefresh(payload: {
  id?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  const entry = findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), id);
  if (!entry) {
    return {
      success: false,
      error: `未找到环境 "${id}"`,
      recoveryHint: { recoveryCommand: 'zhishi env list', message: 'See registered environment ids.' },
    };
  }
  const probed = await refreshEntryCapabilities(entry);
  if (!probed) {
    return {
      success: false,
      error: `环境 "${id}" 能力探测失败（ssh 不通 / 容器未运行 / 无已知工具命中）——能力字段未改动`,
    };
  }
  return {
    success: true,
    data: {
      id,
      capabilityDomains: probed.capabilityDomains,
      capabilityDerivedAt: probed.capabilityDerivedAt,
      capabilityMissing: probed.capabilityMissing ?? [],
      ...(probed.localToolchain ? { localToolchain: probed.localToolchain } : {}),
    },
  };
}
/** `environment/setup` — 1.4.9 已有环境补齐：对登记环境重放配方安装脚本
 *  （VM→setup.sh / docker→provision.sh）。探测只读不装（重推职责），补齐
 *  是显式动作（本端点）；成功后自动重推能力（MISS 清单同步刷新——闭环）。
 *  payload.recipe 缺省 = 绑定集合中全部可 provision 的配方依次执行；
 *  失败即停（后续配方在同一台机器上，先让人看清楚第一个失败）。 */
export async function handleEnvironmentSetup(payload: {
  id?: string;
  recipe?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  const entry = findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), id);
  if (!entry) {
    return {
      success: false,
      error: `未找到环境 "${id}"`,
      recoveryHint: { recoveryCommand: 'zhishi env list', message: 'See registered environment ids.' },
    };
  }
  if (entry.kind === 'local') {
    // 1.7.8：本机条目无配方绑定——setup（配方重放）不适用；缺失工具走
    // winget 人点补装（environment/install 的本机工具链分支）。
    return {
      success: false,
      error: '本机环境没有可重放的配方——缺失工具请人点补装：zhishi env install msvc-build-tools | windows-sdk | windbg',
    };
  }
  const reachable =
    (entry.kind === 'ssh' && entry.host) ||
    (entry.kind === 'docker' && entry.container) ||
    (entry.kind === 'vm' && entry.address);
  if (!reachable) {
    return { success: false, error: `环境 "${id}" 无可用执行通道（需要 ssh host / docker 容器 / vm address）` };
  }
  const recipes = scanRecipes(defaultRecipesRoot());
  const want = typeof payload.recipe === 'string' && payload.recipe.trim() ? payload.recipe.trim() : null;
  if (want && !recipes.some((r) => r.id === want)) {
    return { success: false, error: `未找到配方 "${want}"` };
  }
  // 绑定集合（唯一口径见 boundRecipeIdsForEntry——recipeIds ∪ recipeId ∪
  // vmName 同名回落；1.9.2 去 id：环境 id 不是配方名）。
  const boundIds = boundRecipeIdsForEntry(entry);
  const targets = (want ? [want] : boundIds)
    .map((rid) => recipes.find((r) => r.id === rid))
    .filter((r): r is EnvironmentRecipe => !!r);
  if (targets.length === 0) {
    return { success: false, error: `环境 "${id}" 没有可补齐的绑定配方` };
  }
  const results: Array<Record<string, unknown>> = [];
  for (const recipe of targets) {
    if (!recipe.valid) {
      results.push({ recipe: recipe.id, ok: false, error: `配方无效：${recipe.invalidReasons.join('；')}` });
      break;
    }
    const r = await provisionEnvironment(entry, recipe, {
      exec: (e, cmd, opts) => capabilityExecImpl(e, cmd, opts),
    });
    results.push({ recipe: recipe.id, ...r });
    if (!r.ok) break;
  }
  const failed = results.find((r) => r.ok === false);
  if (failed) {
    return { success: false, error: `补齐失败（${failed.recipe}）：${failed.error}`, data: { id, results } };
  }
  // 闭环：补齐后自动重推（capabilityDomains + capabilityMissing 同步刷新）。
  const probed = await refreshEntryCapabilities(entry);
  return {
    success: true,
    data: {
      id,
      results,
      ...(probed ? { capabilityDomains: probed.capabilityDomains, capabilityMissing: probed.capabilityMissing ?? [] } : {}),
    },
  };
}
/** 1.7.9：本机条目的配方绑定拒绝文案（bind-recipes 守卫用，down/rm 同款模式）。 */
const LOCAL_BIND_REJECT =
  '本机环境不支持绑定配方——本机能力面 = 实机探测结果（绑定会注入未安装工具的虚假能力）。刷新探测：zhishi env probe local';

/** `environment/bind-recipes` — 1.3.8 多配方关联侧：整体替换环境的多配方
 *  绑定集合（绑定=展示/构建来源，不进域裁决——能力集合仍以推导为准）。
 *  主配方 recipeId 恒在集合内；空集合拒绝；成功后尽力重推一次能力探测
 *  （best-effort，失败不阻断——绑定本身已落盘）。 */
export async function handleEnvironmentBindRecipes(payload: {
  id?: string;
  recipeIds?: string[];
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  // 1.7.9：本机条目不支持配方绑定——本机能力面 = 实机探测结果（绑定会把配方
  // 声明的工具注入能力清单，但本机未必安装 = 虚假能力）。虚拟内置 id 在
  // listEnvironments（写回口径）里查不到，这里在查找前直通拒绝，不给
  // 「未找到环境」的误导错误。刷新探测走 environment/capability-refresh。
  if (id === LOCAL_ENV_ID) {
    return { success: false, error: LOCAL_BIND_REJECT };
  }
  const raw = payload.recipeIds;
  if (!Array.isArray(raw) || raw.length === 0) {
    return { success: false, error: 'recipeIds 必须是非空字符串数组（含主配方）' };
  }
  const ids: string[] = [];
  for (const r of raw) {
    if (typeof r !== 'string' || !r.trim()) {
      return { success: false, error: 'recipeIds 必须是非空字符串数组（含主配方）' };
    }
    const trimmed = r.trim();
    if (!ids.includes(trimmed)) ids.push(trimmed);
  }
  const entry = findEnvironmentEntry(listEnvironments(loadConfig()), id);
  if (!entry) {
    return {
      success: false,
      error: `未找到环境 "${id}"`,
      recoveryHint: { recoveryCommand: 'zhishi env list', message: 'See registered environment ids.' },
    };
  }
  // 1.7.9：物化副本（capability-refresh 落盘）同为 local——同一拒绝，绑定集合不改写。
  if (entry.kind === 'local') {
    return { success: false, error: LOCAL_BIND_REJECT };
  }
  if (entry.recipeId && !ids.includes(entry.recipeId)) {
    return { success: false, error: `绑定集合必须包含主配方 "${entry.recipeId}"（主配方不可移除）` };
  }
  let updated: EnvironmentEntry | undefined;
  try {
    await atomicModifyConfig((config) => {
      const entries = listEnvironments(config);
      const target = findEnvironmentEntry(entries, id);
      if (!target) throw new Error(`未找到环境 "${id}"`);
      // 1.5.10：历史遗留条目可能无主配方（recipeIds-only 登记于主配方归位
      // 之前）——绑定时顺手归位（主配方=绑定集合首项，与 registry 新登记同规则）。
      const next: EnvironmentEntry = {
        ...target,
        recipeIds: ids,
        ...(!target.recipeId ? { recipeId: ids[0] } : {}),
      };
      updated = next;
      return { ...config, environments: entries.map((e) => (e.id === id ? next : e)) };
    });
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
  // 尽力重推能力（绑定集合变了，工具漂移与能力集合可能变）——失败静默。
  if (updated) {
    try {
      await refreshEntryCapabilities(updated);
    } catch {
      /* best-effort */
    }
  }
  return { success: true, data: { id, recipeIds: ids } };
}
/** `environment/down` — 停一个实例。路由顺序（P2 B3 + 1.3.7）：登记条目
 * kind=vm 且 resolveVmxForEntry 解析出 vmx → vmware（id → vmx 解析在本层
 * 做，vm-lifecycle 不读 config）；Hyper-V 名字命中 → Stop-VM；
 * VirtualBox 名字命中 → controlvm acpipowerbutton；否则按 docker 容器处理。
 * 1.5.10：docker down 语义由销毁改暂停——只 stop 不 rm（容器现场持久，
 * 下次 up 走 docker start 续上）；真删除归 environment/rm / reset / rebuild。
 * 引擎探测失败容错（没装不炸路由，落到下一个）。 */
export async function handleEnvironmentDown(payload: {
  id?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) {
    return {
      success: false,
      error: 'Missing required argument: <id>',
      recoveryHint: {
        recoveryCommand: 'zhishi env ps',
        message: 'See running environment instances.',
      },
    };
  }
  // 1.3.7「实例即环境」：删除「id 以 .vmx 结尾」启发式路由——vmware 命中
  // 只看登记条目（kind=vm），id → vmx 统一走 resolveVmxForEntry（条目 vmx
  // 字段优先，缺省回落 vmName → vmTemplates 探测；vm-lifecycle 不读 config）。
  const downConfig = loadConfig();
  const downEntry = findEnvironmentEntry(listEnvironments(downConfig), id);
  // 1.3.8 B12：ssh 直连条目无实体可停——明确报错（此前落到 docker 兜底，
  // 报「docker rm 失败」之类的误导错误）。放在引擎探测前，不碰 hyperv/vbox。
  if (downEntry?.kind === 'ssh') {
    return {
      success: false,
      error: `环境 "${id}" 是 ssh 直连条目，无实体可停（停止只适用于 docker/VM 环境）`,
    };
  }
  // 1.7.8：本机条目（内置虚拟条目按 id 判，物化副本按 kind 判）同样无实体
  // 可停——照 B12 先例在引擎探测前拦下（否则 routeVmTarget 全 false 落到
  // docker 兜底，对 'local' 报 docker 噪声错误）。
  if (id === LOCAL_ENV_ID || downEntry?.kind === 'local') {
    return {
      success: false,
      error: `环境 "${id}" 是本机环境（Windows 宿主），无实体可停——停止只适用于 docker/VM 环境`,
    };
  }
  const resolved = downEntry?.kind === 'vm'
    ? resolveVmxForEntry(downEntry, { templates: downConfig.vmTemplates })
    : undefined;
  const vmwareVmx = resolved?.ok ? resolved.vmx : undefined;
  const vmwareHit = vmwareVmx !== undefined;
  // 1.8.7 P5 环境占用：占用中的环境被 down 是大事（占用方的线将随环境
  // 中断）——结果带 warning（软语义不阻断；占用方自己 down 也照警，断的
  // 是自己的线）。成功即无条件摘占用（环境没了，「谁在用」随之失效）。
  const downOcc = envOccupancy(id);
  const downWarning = downOcc ? formatOccupancyWarning(id, downOcc, { loud: true }) : undefined;
  const downData = (removed: unknown): Record<string, unknown> => {
    forceReleaseEnv(id);
    return { removed, ...(downWarning ? { warning: downWarning } : {}) };
  };
  const target = routeVmTarget({
    vmwareInstance: vmwareHit,
    hypervVm: vmwareHit ? false : await hypervVmExists(id),
    vboxVm: vmwareHit ? false : await vboxVmExists(id),
  });
  if (target === 'vmware') {
    const vmResult = await vmEnvDown(vmwareVmx!);
    if (!vmResult.ok) return { success: false, error: vmResult.error };
    return { success: true, data: downData(vmResult.stopped) };
  }
  if (target === 'hyperv') {
    const hypervResult = await hypervEnvDown(id);
    if (!hypervResult.ok) return { success: false, error: hypervResult.error };
    return { success: true, data: downData(hypervResult.stopped) };
  }
  if (target === 'vbox') {
    const vboxResult = await vboxEnvDown(id);
    if (!vboxResult.ok) return { success: false, error: vboxResult.error };
    return { success: true, data: downData(vboxResult.stopped) };
  }
  const result = await envDownImpl(id);
  if (!result.ok) return { success: false, error: result.error };
  // 1.5.10：docker down = 暂停（容器保留现场）。响应键沿用 removed（与 VM
  // 分支同形状，GUI 只刷新侧栏），语义以本注释为准。
  return { success: true, data: downData(result.stopped) };
}
/** docker down 通道的测试注入点（1.8.7 P5；生产 = envDown 真实 docker
 *  stop——照 __setPsSourcesForTests 惯例，绝不真连引擎）。 */
let envDownImpl = envDown;
export function __setEnvDownForTests(fn: typeof envDown | null): void {
  envDownImpl = fn ?? envDown;
}
/** W1 — snapshot/rollback 的条目解析:登记 vm 环境 + vmx 定位(1.3.7 起
 * 统一走 resolveVmxForEntry:条目 vmx 字段优先,缺省回落 vmName→vmTemplates
 * 探测);docker 明确「暂未支持」,其余形态给可读错误。 */
function resolveSnapshotTarget(id: string): { vmx: string } | { error: string } {
  const config = loadConfig();
  const entry = findEnvironmentEntry(listEnvironments(config), id);
  if (!entry) return { error: `环境 "${id}" 未登记(zhishi env list 查看)` };
  if (entry.kind === 'docker') {
    return {
      error:
        `docker 环境 "${id}" 的快照/回滚暂未支持——` +
        '留现场请用环境内 task.md + 越界提取,或改用 VM 环境(vmrun 快照)',
    };
  }
  const resolved = entry.kind === 'vm'
    ? resolveVmxForEntry(entry, { templates: config.vmTemplates })
    : undefined;
  if (!resolved || !resolved.ok) {
    return {
      error: `环境 "${id}" 解析不到 .vmx 定位(kind=${entry.kind}),快照仅支持可解析 vmx 的 vm 环境`,
    };
  }
  return { vmx: resolved.vmx };
}
/** `domain/list` — 域包清单(P2 多域抽象层):全部已装载的 domain.json。 */
export function handleDomainList(): AdminResponse {
  const manifests = loadDomainManifests();
  return {
    success: true,
    data: {
      domains: manifests.map((m) => ({
        kind: m.kind,
        name: m.name,
        recipes: m.recipes,
        subagents: m.subagents,
        signalCount: m.signals.length,
        acceptance: m.acceptance,
      })),
    },
  };
}
/** `domain/check` — 就绪自检(「先补齐能力再测」的机器可验形态):
 *  引用完整性(配方/skill/subagent 存在)+ 信号正则可编译 + 验收清单非空。 */
export async function handleDomainCheck(payload: { id?: string }): Promise<AdminResponse> {
  const manifests = loadDomainManifests();
  const target = typeof payload.id === 'string' ? payload.id.trim() : '';
  const ctx = buildDomainCheckContext();
  const checkOne = async (m: ReturnType<typeof loadDomainManifests>[number]) => {
    const issues = validateDomainManifest(m, ctx);
    // 配方工具自检(现场证据):域内每个配方有在跑/可达的环境就验一次。
    // 覆盖 docker(在跑容器)与 vm(拿到地址的条目,ssh 通道);断网 VM
    // (无 address)没有可用通道,跳过(1.2.5「配」)。
    const runnableEntries = listEnvironments(loadConfig()).filter(
      (e) => (e.kind === 'docker' && e.container) || (e.kind === 'vm' && e.address),
    );
    const recipes = scanRecipes(defaultRecipesRoot());
    for (const recipeId of m.recipes) {
      const recipe = recipes.find((r) => r.id === recipeId);
      // 1.9.2：精确绑定匹配（见 findProbeTargetForRecipe）——子串匹配会给
      // pwn 挑中 pwn-vm / zhishi-pwn-* 的条目，漂移结论挂错环境。
      const entry = findProbeTargetForRecipe(runnableEntries, recipeId);
      if (!recipe || !entry || recipe.tools.length === 0) continue;
      // 1.3.7 场景 3：探测全集一次两吃——漂移证据照报，能力集合顺带刷新回写
      // （capability-refresh 的批量形态；探测失败的条目不动旧能力字段）。
      // 1.5.7：传 firstRunTools——pending（已登记待装）工具不进 missing
      // 双计数；pending 字段本身的摘除闭环在 capability-refresh/setup 链路。
      const check = await runEnvProbeWithCapabilities(entry, recipe.tools, recipe.firstRunTools);
      if (check.capabilityDomains) {
        try {
          await atomicModifyConfig((config) => ({
            ...config,
            environments: listEnvironments(config).map((e) =>
              e.id === entry.id
                ? {
                    ...e,
                    capabilityDomains: check.capabilityDomains,
                    capabilityDerivedAt: check.capabilityDerivedAt,
                    // 1.4.9：MISS 清单同步刷新（此前丢字段——域是新的、缺失是
                    // 旧的，两栏自相矛盾）。
                    capabilityMissing: check.capabilityMissing ?? [],
                  }
                : e,
            ),
          }));
        } catch (err) {
          console.warn(`[domain/check] 能力字段回写失败：${err instanceof Error ? err.message : String(err)}`);
        }
      }
      if (check.toolCheck && !check.toolCheck.ok) {
        issues.push({
          level: 'error',
          message: `配方 "${recipeId}" 工具漂移:声明了但环境里没有:${check.toolCheck.missing.join('、')}`,
        });
      }
    }
    return {
      kind: m.kind,
      name: m.name,
      ok: issues.filter((i) => i.level === 'error').length === 0,
      issues,
      acceptance: m.acceptance,
    };
  };
  if (target) {
    const m = manifests.find((x) => x.kind === target || x.name === target);
    if (!m) return { success: false, error: `未找到域 "${target}"(zhishi domain list 查看)` };
    return { success: true, data: await checkOne(m) };
  }
  const results = [];
  for (const m of manifests) results.push(await checkOne(m));
  return { success: true, data: { domains: results } };
}
/** domain check 的引用上下文:现有配方 id + subagent 目录名。 */
function buildDomainCheckContext(): DomainCheckContext {
  const recipeIds = new Set(scanRecipes(defaultRecipesRoot()).map((r) => r.id));
  const subagentIds = new Set<string>();
  const agentsDir = resolveBundledDir('bundled-agents');
  if (agentsDir && existsSync(agentsDir)) {
    for (const f of readdirSync(agentsDir, { withFileTypes: true })) {
      if (f.isDirectory()) subagentIds.add(f.name);
    }
  }
  return { recipeIds, subagentIds };
}
/** `environment/snapshot` — W1(design-spec §6.4 `/snapshot [名]`):对登记
 * vm 环境的 vmx 打 vmrun snapshot,名称缺省 zhishi-<ts>。 */
export async function handleEnvironmentSnapshot(payload: {
  id?: string;
  name?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) {
    return { success: false, error: 'Missing required argument: <id>' };
  }
  const target = resolveSnapshotTarget(id);
  if ('error' in target) return { success: false, error: target.error };
  const result = await snapshotVm(target.vmx, typeof payload.name === 'string' ? payload.name : undefined);
  if (!result.ok) return { success: false, error: result.error };
  return { success: true, data: { id, snapshot: result.name } };
}
/** `environment/rollback` — W1(design-spec §6.1「回现场」`/rollback @snap`):
 * vmrun revertToSnapshot;运行中先 stop soft(失败补 hard),原本在跑则
 * revert 后 start nogui 恢复可用——语义对齐 env up 的 revert。 */
export async function handleEnvironmentRollback(payload: {
  id?: string;
  snapshot?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) {
    return { success: false, error: 'Missing required argument: <id>' };
  }
  const snapshot = typeof payload.snapshot === 'string' ? payload.snapshot.trim() : '';
  if (!snapshot) {
    return { success: false, error: 'Missing required argument: <snapshot>(快照名,environment/snapshot 可打)' };
  }
  const target = resolveSnapshotTarget(id);
  if ('error' in target) return { success: false, error: target.error };
  const result = await rollbackVm(target.vmx, snapshot);
  if (!result.ok) return { success: false, error: result.error };
  return { success: true, data: { id, snapshot: result.snapshot, restarted: result.restarted } };
}
/** `environment/extract` — 成果回收(design §6.4 收尾 / §6.6 越界模态的
 * 首个真实触发面):把环境内文件 scp 回宿主 `<workspace>/output/extracted/
 * <envId>/`。这是「写宿主」类越界——先过 boundary-ask 通道问人(GUI 红
 * 色模态),批准才动手,拒绝/超时即中止。凭据纪律:只用 keyPath(D-T4)。 */
export async function handleEnvironmentExtract(payload: {
  id?: string;
  guestPath?: string;
  workspace?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  const guestPath = typeof payload.guestPath === 'string' ? payload.guestPath.trim() : '';
  if (!guestPath) return { success: false, error: 'Missing required argument: <guestPath>(环境内绝对路径)' };
  const entry = findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), id);
  if (!entry) return { success: false, error: `未找到环境 "${id}"` };
  const resolved = resolveSshTarget(entry);
  if (!resolved.ok) return { success: false, error: resolved.error };
  const { target } = resolved;
  const workspace = typeof payload.workspace === 'string' && payload.workspace.trim()
    ? payload.workspace.trim()
    : process.cwd();
  const destDir = join(workspace, 'output', 'extracted', id);
  // 越界询问:写宿主。人批准前 HTTP 请求一直 pending(客户端模态在等)。
  // 1.3.2 契约补全:带工具名/说明/选项,展示文案由服务端给出。
  // 1.8.7 P5：占用信息随 ask 呈现——审批人看得见「这环境有人在用」。
  const extractOcc = envOccupancy(id);
  const approved = await requestBoundaryAsk({
    kind: 'host-write',
    objects: [
      `${id}:${guestPath}`,
      `→ 宿主 ${destDir}`,
      ...(extractOcc ? [`（${formatOccupancyWarning(id, extractOcc)}）`] : []),
    ],
    toolName: 'environment/extract',
    toolDescription: '把环境内成果提取回宿主',
    options: ['批准写入', '拒绝'],
    // P2 署名：ask 归属 = 发起提取的请求 actor。
    requestedBy: currentActor().name,
  });
  if (!approved) return { success: false, error: '越界提取已被拒绝或超时(写宿主需人批准)' };
  // 2.0.4：只密码设备的 extract 走 file-transfer 的同一护栏口径。
  const extractBlocked = sshFileChannelUnsupported(target, '环境提取（extract）');
  if (extractBlocked) return { success: false, error: extractBlocked };
  ensureDirSync(destDir);
  const argv = buildScpArgv(target, guestPath, destDir);
  const proc = spawnSubprocess([resolveCommand(argv[0]), ...argv.slice(1)], {
    env: augmentedProcessEnv(),
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
    windowsHide: true,
  });
  const stderrPromise = new Response(proc.stderr).text();
  const timer = setTimeout(() => proc.kill(), 120_000);
  try {
    const exitCode = await proc.exited;
    const stderr = await stderrPromise;
    if (exitCode !== 0) {
      return { success: false, error: `scp 提取失败(exit=${exitCode}):\n${stderr.trim().split('\n').slice(-3).join('\n')}` };
    }
    // 1.6.4：basename 兼容 Windows guest 路径（`C:\work\poc.exe` 按 `\` 切）。
    const base = guestPath.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? 'extracted';
    return { success: true, data: { savedTo: join(destDir, base) } };
  } finally {
    clearTimeout(timer);
  }
}
/** `environment/push` — 传入通道（1.6.4 M0）：把宿主文件送进环境，extract
 * 的反向。两通道按条目形态分派：
 *   - 有 address（ssh 条目 / 联网 VM）→ scp 上传（D-T4 只用 keyPath）；
 *   - 断网 VM（kind=vm 无 address）→ vmrun copyFileToGuest（只认 guest 密码，
 *     瞬传不落盘，缺密码报「guest 密码」标记由 CLI 现场询问重试）。
 * 不过 boundary-ask：写入落在环境内（界内，快照可回滚），宿主侧只是读——
 * agent 本就持有宿主文件读能力，无特权增量（与 extract 写宿主必问相反）。
 * docker 条目不做（容器传入走 docker cp，不进本端点）。 */
export async function handleEnvironmentPush(payload: {
  id?: string;
  hostPath?: string;
  guestPath?: string;
  workspace?: string;
  guestUser?: string;
  guestPassword?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  const hostPath = typeof payload.hostPath === 'string' ? payload.hostPath.trim() : '';
  if (!hostPath) return { success: false, error: 'Missing required argument: <hostPath>(宿主文件路径)' };
  const guestPath = typeof payload.guestPath === 'string' ? payload.guestPath.trim() : '';
  if (!guestPath) return { success: false, error: 'Missing required argument: <guestPath>(环境内目标路径)' };
  const entry = findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), id);
  if (!entry) return { success: false, error: `未找到环境 "${id}"` };
  const workspace = typeof payload.workspace === 'string' && payload.workspace.trim()
    ? payload.workspace.trim()
    : process.cwd();
  const absHostPath = resolve(workspace, hostPath);

  // 断网 VM → vmrun 客户机通道（唯一传入路径）。
  if (entry.kind === 'vm' && !entry.address) {
    const result = await vmPushToGuest(entry, absHostPath, guestPath, {
      guestUser: typeof payload.guestUser === 'string' && payload.guestUser.trim() ? payload.guestUser.trim() : undefined,
      guestPassword: typeof payload.guestPassword === 'string' && payload.guestPassword ? payload.guestPassword : undefined,
    }, { templates: loadConfig().vmTemplates });
    if (!result.ok) return { success: false, error: result.error };
    return { success: true, data: { pushedTo: result.guestPath, via: 'vmrun' } };
  }

  // 联网环境（ssh 条目 / 联网 VM）→ scp 上传。
  const resolved = resolveSshTarget(entry);
  if (!resolved.ok) {
    return {
      success: false,
      error: `环境 "${id}"（kind=${entry.kind}）不支持 push——${resolved.error}；docker 容器请用 docker cp`,
    };
  }
  const argv = buildScpUploadArgv(resolved.target, absHostPath, guestPath);
  // 2.0.4：只密码设备的 scp 传入护栏（put-file 与 file-transfer 同口径）。
  const pushBlocked = sshFileChannelUnsupported(resolved.target, '文件传入（push/put-file）');
  if (pushBlocked) return { success: false, error: pushBlocked };
  const proc = spawnSubprocess([resolveCommand(argv[0]), ...argv.slice(1)], {
    env: augmentedProcessEnv(),
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
    windowsHide: true,
  });
  const stderrPromise = new Response(proc.stderr).text();
  const timer = setTimeout(() => proc.kill(), 120_000);
  try {
    const exitCode = await proc.exited;
    const stderr = await stderrPromise;
    if (exitCode !== 0) {
      return { success: false, error: `scp 传入失败(exit=${exitCode}):\n${stderr.trim().split('\n').slice(-3).join('\n')}` };
    }
    return { success: true, data: { pushedTo: guestPath, via: 'scp' } };
  } finally {
    clearTimeout(timer);
  }
}
// ===== 1.8.7 P4 团队大脑——文件下载（客户端 ← 服务器侧环境）=====
/** 取回机器的测试注入点（生产 = takeFileFromEnv 真 docker cp/scp；
 *  照 __setPsSourcesForTests 惯例，admin 接线测试注入假通道，绝不真连环境）。 */
let takeFileImpl = takeFileFromEnv;
export function __setFileTakeForTests(fn: typeof takeFileFromEnv | null): void {
  takeFileImpl = fn ?? takeFileFromEnv;
}
/** 流式 sha256（取回文件可达上限 200MB，不读进内存）。 */
async function hashFileSha256(absPath: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(absPath)) {
    hash.update(chunk as Uint8Array);
  }
  return hash.digest('hex');
}
/**
 * `environment/extract-file` — 下载第一步：环境内文件取回 sidecar 受管暂存
 * → 落成 refs 大值 ref → 回 {refId, name, bytes, sha256}；原始字节由客户端
 * 另发 GET /refs/:id 取回（既有路由流式服务，refs JSON 语义不受影响）。
 * 与 environment/extract 的分工：extract 落到 **sidecar 本机工作区**（写
 * 宿主 → boundary-ask）；本路由的落点是 **HTTP 响应**（+受管 refs/spill
 * 目录，与 refs 大值外溢同一受管面）——宿主盘没有新写入对象，ask 无对象
 * 可问，故不过 boundary-ask（与上传路由同一口径，见 file-transfer.ts 模块头）。
 */
export async function handleEnvironmentExtractFile(payload: {
  id?: string;
  envPath?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  const envPath = typeof payload.envPath === 'string' ? payload.envPath.trim() : '';
  if (!envPath) return { success: false, error: 'Missing required argument: <envPath>(环境内文件路径)' };
  const entry = resolveTransferEnv(id);
  if (!entry) return { success: false, error: `未找到环境 "${id}"` };
  const staging = join(getFilesSpillDir(), `inbound-${randomBytes(6).toString('hex')}`);
  mkdirSync(staging, { recursive: true });
  try {
    const taken = await takeFileImpl(entry, envPath, staging);
    if (!taken.ok) return { success: false, error: taken.error };
    const st = statSync(taken.savedPath);
    if (!st.isFile()) {
      return { success: false, error: `"${envPath}" 不是单个文件（目录回收请用 environment/extract 或打包后重试）` };
    }
    if (st.size > maxTransferBytes()) {
      return { success: false, error: `文件超过大小上限（${Math.round(maxTransferBytes() / 1024 / 1024)}MB，ZHISHI_FILES_MAX_BYTES 可调）` };
    }
    const sha256 = await hashFileSha256(taken.savedPath);
    // ref 化是移动语义（spillFileBody rename 进 refs 目录）——暂存目录随后
    // 整体摘掉，refs 侧由 TTL GC 收尾。
    const ref = await spillFileBody(taken.savedPath, { mimetype: 'application/octet-stream' });
    return {
      success: true,
      data: { refId: ref.id, name: guestBasename(envPath), bytes: st.size, sha256, expiresAt: ref.expiresAt },
    };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
/** `report/export` — 1.2.0 研究交付：一键出报告（design 1.2.0）。
 * 编排本体在 report/export.ts（纯注入，可单测）；这里只做真实接线：
 * research_events 查询（按 workspace 过滤）/ env-sessions 当前环境线 /
 * transcript / 一次边界批准 / 批量证据回收 / 一次性叙述 loop / 落盘。
 * 叙述 loop 无工具、独立 sessionId 语义（runLoopText 一次性调用，不碰
 * 引擎单例会话线）；模型取工作区当前配置（resolveLoopModel）。 */
export async function handleReportExport(payload: {
  workspace?: string;
  // 2.2 起不再支持脱敏（报告受众 = 研究团队内部）。
}): Promise<AdminResponse> {
  const workspace = typeof payload.workspace === 'string' ? payload.workspace.trim() : '';
  if (!workspace) return { success: false, error: 'Missing required argument: <workspace>' };
  // 2.2：报告只进研究团队内部，不做脱敏、不做敏感扫描（用户明确要求）。
  const entry = resolveSessionEnv(workspace);
  const envKey = resolveSessionEnvKey(workspace);
  const envId = entry?.id ?? envKey.replace(/^(env|recipe):/, '');
  const resolution = resolveLoopModel();
  const modelId = resolution ? `${resolution.providerId ?? 'custom'}/${resolution.modelId}` : null;
  // P3b 双线制（chain-audit #4）：导出线解析与会话选择同一契约——带
  // currentActor 走三段式归属键（不带 actor 只查旧两段式键，新会话导出会
  // 落空/读错线）；被导出线先过读闸——私有线对 owner+reviewer 之外
  // forbidden（routeAdminApi 映 403），归属未知旧线放行（1.8.6 语义）。
  const exportActor = currentActor();
  const exportLine = getEnvSessionLine(loadEnvSessionsMap(), workspace, envKey, { actor: exportActor.name });
  if (exportLine && !canReadLine(exportActor, getLineOwnership(exportLine.loopSessionId))) {
    return { success: false, error: 'forbidden' };
  }
  const result = await exportReport(
    { workspace, env: { envId, entry } },
    {
      // 1.6.3 #6：workspace 过滤前置到查询层（store listResearchEvents 的
      // workspace 参数）——旧口径「limit 1000 先截断再事后 filter」在长研究里
      // 摸顶，别的工作区事件挤占窗口导致本工作区结果失真。
      listWorkspaceEvents: (ws) => listResearchEvents({ limit: 1000, workspace: ws }),
      findLoopSessionId: () => exportLine?.loopSessionId,
      loadTranscript: (loopSessionId) => buildLoopTranscript(loopSessionId),
      // 1.4.4 研究档案交付投影（loadArchive 读侧容错：缺失/损坏 → 空档案）。
      loadArchive: (loopSessionId) => loadArchive(loopSessionId),
      requestApproval: (objects) => requestBoundaryAsk({
        kind: 'host-write',
        objects,
        toolName: 'report/export',
        toolDescription: '把证据与报告落回宿主',
        options: ['批准写入', '拒绝'],
        // P2 署名：ask 归属 = 发起导出的请求 actor。
        requestedBy: currentActor().name,
      }),
      narrate: async (prompt, systemPrompt) => {
        if (!resolution) return { error: '模型不可用（无 provider/key）' };
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 180_000);
        try {
          const { text, error } = await runLoopText({
            prompt,
            systemPrompt,
            model: resolution.model,
            models: resolution.models,
            getApiKey: resolution.getApiKey,
            tools: [],
            signal: controller.signal,
          });
          if (error !== undefined) return { error };
          return { text };
        } catch (err) {
          return { error: err instanceof Error ? err.message : String(err) };
        } finally {
          clearTimeout(timer);
        }
      },
      modelId,
      writeOutputs: (reportDir, files) => {
        mkdirSync(reportDir, { recursive: true });
        for (const [name, content] of Object.entries(files)) {
          const target = join(reportDir, name);
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, content, 'utf-8');
        }
      },
      // 2.1 打包：整目录压成 report.zip（evidence 一并带上）。旧 zip 先删，
      // 否则同一分钟内重复导出会把上一版 zip 包进新 zip。
      createArchive: (reportDir) => {
        const zipPath = join(reportDir, 'report.zip');
        rmSync(zipPath, { force: true });
        const zip = new AdmZip();
        zip.addLocalFolder(reportDir);
        zip.writeZip(zipPath);
      },
      // 1.2.2 引用追踪：事件 expert_refs → expert.db 查 title/kind；库不存在/
      // 条目已删 → null（骨架按「不可考」渲染，不阻塞导出）。
      lookupExpertEntry: (id) => {
        const baseDir = getZhiShiDataDir();
        if (!hasExpertDb(baseDir)) return null;
        const entry = getEntryById(openExpertStore(baseDir), id);
        return entry ? { title: entry.title, kind: entry.kind } : null;
      },
    },
  );
  if (!result.success) return result;
  // 2.1 下载登记：只登记本次产物，下载端按随机 id 取——不给请求方任意路径能力。
  const downloadId = result.data.archivePath
    ? registerReportArtifact({
        path: result.data.archivePath,
        reportDir: result.data.reportDir,
        ...(result.data.artifactHash ? { artifactHash: result.data.artifactHash } : {}),
        ...(result.data.loopSessionId ? { loopSessionId: result.data.loopSessionId } : {}),
      })
    : undefined;
  return {
    ...result,
    data: { ...result.data, ...(downloadId ? { downloadId } : {}) },
  };
}
// ===== 1.4.1 / 1.7.7 auto loop agent（design docs/design/auto-redesign.md）=====
// runner 本体在 loop/auto-run.ts（纯函数+注入依赖）；这里只做薄校验与调用。
/** `auto-run/start` — 校验失败返回 4xx 可读错误（routeAdminApi 统一映射）。 */
export async function handleAutoRunStart(payload: Record<string, unknown>): Promise<AdminResponse> {
  const workspace = typeof payload.workspace === 'string' && payload.workspace.trim()
    ? payload.workspace.trim()
    : (getPiAgentState().agentDir || process.cwd());
  // turnTimeoutMs 走 config.json::autoRun（resolveAutoRunConfig 容错合并）——
  // 研究型回合（几十次工具调用）远超缺省 600s，实机曾整批复现 run 被掐成
  // 「turns=1 即 provider-error 停止」。
  const { turnTimeoutMs } = resolveAutoRunConfig(loadConfig().autoRun);
  const result = await startAutoRun(payload, workspace, { turnTimeoutMs });
  if (!result.success) return { success: false, error: result.error };
  // 1.5.13：loopSessionId 随回包下发——GUI 观察流（AutoRunStream 轮询 run 的
  // loop 线）需要它；乐观条目在 SSE started 到达前就能带线。
  return { success: true, data: { id: result.data.id, loopSessionId: result.data.record.loopSessionId } };
}
/** `auto-run/stop` — Esc 语义终止循环。 */
export function handleAutoRunStop(payload: { id?: unknown }): AdminResponse {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  const result = stopAutoRun(id);
  return result.success ? { success: true, data: result.data } : { success: false, error: result.error };
}
/** `campaign/list` — 战役记录列表（1.6.8 M2；时间倒序；可选 workspace 过滤）。 */
export function handleCampaignList(payload: { workspace?: unknown }): AdminResponse {
  const workspace = typeof payload.workspace === 'string' && payload.workspace.trim()
    ? payload.workspace.trim()
    : undefined;
  const records = listCampaignRecords().filter((r) => !workspace || r.workspace === workspace);
  return { success: true, data: { records } };
}
/** `campaign/stop` — 人终止战役。 */
export async function handleCampaignStop(payload: { id?: unknown }): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  const result = await stopCampaign(id);
  return result.ok ? { success: true, data: { id } } : { success: false, error: result.error };
}
/** `campaign/resume` — 暂停续命（墙钟预算耗尽后的 paused → running）。 */
export async function handleCampaignResume(payload: { id?: unknown }): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' && payload.id.trim() ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  const result = await resumeCampaign(id);
  return result.ok ? { success: true, data: { id } } : { success: false, error: result.error };
}
/** `claim/list` — 1.7.2 M5:会话级 Claim 快照列表（治理提取的事实/决策/死路/待办）。 */
export function handleClaimList(payload: { sessionId?: unknown }): AdminResponse {
  const sessionId = typeof payload.sessionId === 'string' && payload.sessionId.trim() ? payload.sessionId.trim() : '';
  if (!sessionId) return { success: false, error: 'Missing required argument: <sessionId>' };
  const file = loadSessionClaims(sessionId);
  return { success: true, data: { claims: file.claims, audits: file.audits } };
}
/** `claim/forget` — 1.7.2 M5:人遗忘单条 Claim（置 archived,审计保留）。 */
export async function handleClaimForget(payload: { sessionId?: unknown; id?: unknown }): Promise<AdminResponse> {
  const sessionId = typeof payload.sessionId === 'string' && payload.sessionId.trim() ? payload.sessionId.trim() : '';
  const id = typeof payload.id === 'string' && payload.id.trim() ? payload.id.trim() : '';
  if (!sessionId || !id) return { success: false, error: 'Missing required argument: <sessionId> <id>' };
  const r = await forgetClaim(sessionId, id);
  return r.ok ? { success: true, data: { id } } : { success: false, error: r.error };
}
/** `session/mission` — 1.6.11 会话线任务形态读/设（首条消息前即可设——
 *  战役入口语义：派任务前先定形态）。payload 不带 mission 键 → 读当前线；
 *  带 mission（闭集或 null）→ 设定（引擎线态即时生效 + 已绑定则落盘 +
 *  变更通知注入 + GUI 广播）。 */
export function handleSessionMission(payload: { mission?: unknown }): AdminResponse {
  if (!('mission' in payload)) {
    return { success: true, data: { mission: getPiLineMission() ?? null } };
  }
  const raw = payload.mission;
  if (raw !== null && (typeof raw !== 'string' || !isMissionKind(raw))) {
    return { success: false, error: `非法 mission ${JSON.stringify(raw)}（允许：${MISSION_KINDS.join(' / ')}，null = 清除）` };
  }
  setPiLineMission(raw === null ? undefined : raw);
  return { success: true, data: { mission: raw } };
}
/** `auto-run/show` — 单条记录详情（含 goal/criteria/budget/declaration）。 */
export function handleAutoRunShow(payload: { id?: unknown }): AdminResponse {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  const record = getAutoRun(id);
  if (!record) return { success: false, error: `auto run "${id}" 不存在（auto-run/list 查看记录）` };
  return { success: true, data: { record } };
}
/** `auto-run/list` — 记录列表（时间倒序；可选 workspace 过滤）。 */
export async function handleAutoRunList(payload: { workspace?: unknown }): Promise<AdminResponse> {
  const workspace = typeof payload.workspace === 'string' && payload.workspace.trim()
    ? payload.workspace.trim()
    : undefined;
  const records = await listAutoRuns(workspace);
  return { success: true, data: { records } };
}
/** 活跃态（不可清理）：running；终态 = completed/stopped/exited。 */
const AUTO_RUN_ACTIVE_STATUSES: ReadonlySet<AutoRunStatus> = new Set(['running']);
/** `auto-run/clear` — 1.6.3 #4 记录清理：auto-runs 目录只增不减的收口。
 *  id 指定删单条；缺省清全部终态记录（可按 workspace 过滤，口径照
 *  auto-run/list）。活跃（running）记录拒绝删除（4xx 可读错误）——先 Esc
 *  终止再清理。状态判定走 listAutoRuns 的合并视图（内存活动记录覆盖盘上），
 *  删除对象是落盘文件（连带 .lock）。 */
export async function handleAutoRunClear(payload: { id?: unknown; workspace?: unknown }): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  const workspace = typeof payload.workspace === 'string' && payload.workspace.trim()
    ? payload.workspace.trim()
    : undefined;
  const records = await listAutoRuns(workspace);
  const removeRecordFile = (rid: string): void => {
    const file = autoRunFilePath(rid, defaultAutoRunsDir());
    rmSync(file, { force: true });
    rmSync(`${file}.lock`, { force: true });
  };
  if (id) {
    const record = records.find((r) => r.id === id);
    if (!record) return { success: false, error: `auto run "${id}" 不存在（auto-run/list 查看记录）` };
    if (AUTO_RUN_ACTIVE_STATUSES.has(record.status)) {
      return { success: false, error: `auto run "${id}" 仍在 ${record.status} 态（活跃）——先 Esc 终止（auto-run/stop）再清理` };
    }
    removeRecordFile(id);
    return { success: true, data: { removed: [id] } };
  }
  const terminal = records.filter((r) => !AUTO_RUN_ACTIVE_STATUSES.has(r.status));
  for (const r of terminal) removeRecordFile(r.id);
  return { success: true, data: { removed: terminal.map((r) => r.id) } };
}
/** `environment/rm` — 拆除环境（P2 B4 / B3 多驱动 + D22）。vmware 直连
 * 语义：rm = 只摘登记（removeEnvironmentEntry），**绝不删用户 VM 文件**——
 * 这是真实 VM 不是一次性拷贝；运行中拒绝（先 down）。.vmx 直传 → 报错
 * 引导（env rm 只对登记条目）。Hyper-V 名字命中 → hypervEnvRm（Remove-VM
 * + 删实例目录）；VirtualBox 名字命中 → vboxEnvRm（unregistervm --delete）。
 * 1.3.7 补口：ssh 条目只摘登记（远端机器不受影响，无实体可删）；docker
 * 条目容器运行中拒绝（docker ps 探测，口径照 vm「运行中拒绝」）。
 * 1.5.10：down 语义改暂停（stop 不 rm）后，docker 条目的真删除归 rm——
 * 停止的 docker 条目删除时 stop（幂等）+ rm 容器 + 摘登记，容器现场随删
 * （GUI 确认模态文案同步改）。探测失败（docker 不可用）保留旧口径：跳过
 * 实体删除直接摘登记。
 * 1.3.8 B2：已登记的 hyperv/vbox 条目（kind=vm 且解析不出 vmx）按条目 id
 * 回落实体删除（hypervEnvRm/vboxEnvRm，自带运行中拒绝）+ 摘登记——此前
 * 直接摘登记，与 GUI 的「永久删除 VM 实例」警示相反。 */
/** rm 的 docker 运行探测通道（生产 = dockerContainerRunning 实查）。
 *  模块级可替换——admin 接线测试注入假探测，绝不真调 docker。 */
export type RmDockerProbe = (container: string) => Promise<{ ok: boolean; running?: boolean }>;
const defaultRmDockerProbe: RmDockerProbe = async (container) => {
  const r = await dockerContainerRunning(container);
  return r.ok ? { ok: true, running: r.running } : { ok: false };
};
let rmDockerProbeImpl: RmDockerProbe = defaultRmDockerProbe;
/** 测试注入 docker 运行探测（传 null 复位为生产探测）。 */
export function __setRmDockerProbeForTests(fn: RmDockerProbe | null): void {
  rmDockerProbeImpl = fn ?? defaultRmDockerProbe;
}
/** rm 的 docker 实体删除通道（生产 = envRmContainer 实查：stop 幂等 + rm）。
 *  1.5.10：down 改暂停后真删除归 rm。模块级可替换——admin 接线测试注入假
 *  通道，绝不真调 docker。 */
export interface RmDockerOps {
  rmContainer: (container: string) => Promise<EnvResult<{ removed: string }>>;
}
const defaultRmDockerOps: RmDockerOps = {
  rmContainer: (container) => envRmContainer(container),
};
let rmDockerOpsImpl: RmDockerOps = defaultRmDockerOps;
/** 测试注入 docker 实体删除通道（传 null 复位为生产通道）。 */
export function __setRmDockerOpsForTests(ops: RmDockerOps | null): void {
  rmDockerOpsImpl = ops ?? defaultRmDockerOps;
}
/** rm 的 hyperv/vbox 实体删除通道（生产 = 各 lifecycle 实查）。
 *  模块级可替换——admin 接线测试注入假通道，绝不真连 Hyper-V/VirtualBox。 */
export interface RmVmEntityOps {
  hypervExists: (name: string) => Promise<boolean>;
  hypervRm: (name: string) => Promise<EnvResult<{ removed: string }>>;
  vboxExists: (name: string) => Promise<boolean>;
  vboxRm: (name: string) => Promise<EnvResult<{ removed: string }>>;
}
const defaultRmVmEntityOps: RmVmEntityOps = {
  hypervExists: (name) => hypervVmExists(name),
  hypervRm: (name) => hypervEnvRm(name),
  vboxExists: (name) => vboxVmExists(name),
  vboxRm: (name) => vboxEnvRm(name),
};
let rmVmEntityOpsImpl: RmVmEntityOps = defaultRmVmEntityOps;
/** 测试注入 hyperv/vbox 实体删除通道（传 null 复位为生产通道）。 */
export function __setRmVmEntityOpsForTests(ops: RmVmEntityOps | null): void {
  rmVmEntityOpsImpl = ops ?? defaultRmVmEntityOps;
}
export async function handleEnvironmentRm(payload: {
  id?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) {
    return {
      success: false,
      error: 'Missing required argument: <id>',
      recoveryHint: {
        recoveryCommand: 'zhishi env ps',
        message: 'See running environment instances.',
      },
    };
  }
  // 1.7.8：本机条目不可删除——虚拟内置条目与物化副本同 id，在登记查找
  // 前统一拦下（否则物化副本会落到尾部「只摘登记」分支，把 capability-
  // refresh 的探测产物一并删掉）。要更新探测状态用 capability-refresh，
  // 不用 rm——rm 会连探测产物一起清掉，下次 list 又重建。
  if (id === LOCAL_ENV_ID) {
    return {
      success: false,
      error:
        `环境 "${LOCAL_ENV_ID}" 是内置本机条目（1.7.8）——随应用常在，不可删除。` +
        '探测产物（能力集合/本机工具链）由 capability-refresh 重建/刷新：' +
        '要更新探测状态请 zhishi env probe local，而非 rm。',
    };
  }
  const rmEntry = findEnvironmentEntry(listEnvironments(loadConfig()), id);
  // D22 直连：.vmx 直传没有登记语境——env rm 只对登记条目，VM 文件用户自管。
  // 1.3.7 修复：先查登记条目——id 恰好以 .vmx 结尾的已登记条目（旧发现登记
  // 流的 id 形态 `<driver>-<名>.vmx`）是合法登记条目，走正常删除；只有
  // 查不到登记条目的 .vmx 直传才拒绝。
  if (!rmEntry && /\.vmx$/i.test(id)) {
    return {
      success: false,
      error: 'env rm 只对登记条目生效（只摘登记，不动 VM 文件）；VM 文件请自行管理',
    };
  }
  // 1.1.6 #4：环境删除成功后顺手清会话分线映射里该 envId 的残留条目
  // （所有 workspace 的 env:<id> 行）；失败只告警，不影响 rm 结果。
  const cleanEnvSessionLines = async (): Promise<void> => {
    try {
      await removeEnvSessionsForEnvId(id);
    } catch (err) {
      console.warn('[env-rm] 清 env-sessions 映射残留失败:', err);
    }
  };
  // 摘登记公共尾段（ssh/docker 分支共用）：atomicModifyConfig 落盘 +
  // cleanEnvSessionLines；vm/hyperv/vbox 分支各有实体操作，不走这里。
  const unregisterEntry = async (): Promise<AdminResponse> => {
    try {
      await atomicModifyConfig((config) => {
        const removed = removeEnvironmentEntry(listEnvironments(config), id);
        if (!removed.ok) throw new Error(removed.error);
        return { ...config, environments: removed.entries };
      });
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
    await cleanEnvSessionLines();
    return { success: true, data: { removed: id } };
  };
  // 1.3.7 补口：ssh 条目只摘登记——远端机器不受影响（无实体可删）。
  if (rmEntry?.kind === 'ssh') {
    return unregisterEntry();
  }
  // 1.3.7 补口：docker 条目容器运行中拒绝（口径照 vm「运行中拒绝」：
  // 探测失败视为不在跑，放行）。1.5.10：停着 → stop（幂等）+ rm 容器 +
  // 摘登记——rm 是真删除，容器现场随删（down 改暂停后实体删除归这里）。
  // 探测失败（docker 不可用）时保留旧口径：跳过实体删除直接摘登记。
  if (rmEntry?.kind === 'docker') {
    const container = rmEntry.container ?? rmEntry.id;
    const probe = await rmDockerProbeImpl(container);
    if (probe.ok && probe.running) {
      return {
        success: false,
        error: `环境 "${id}" 的容器 "${container}" 还在运行——先 zhishi env down ${id}，确认不要了再 rm`,
      };
    }
    if (probe.ok) {
      const rm = await rmDockerOpsImpl.rmContainer(container);
      // 2.0 audit 真链暴露：容器已被外部删除（手工 docker rm -f 等）时 daemon
      // 报 No such container——对摘登记而言即已删，视为成功（rm 幂等补齐，
      // 与 1.5.10「stop 幂等」同口径）；其余错误照旧原样返回。
      if (!rm.ok && !isDockerMissingContainerError(rm.error)) {
        return { success: false, error: rm.error };
      }
    }
    return unregisterEntry();
  }
  if (rmEntry?.kind === 'vm') {
    // 运行中拒绝：先 down（真实 VM 的现场可能比登记值钱）。
    // id → vmx 统一走 resolveVmxForEntry（条目 vmx 优先，缺省 vmName→
    // vmTemplates 探测）。
    const rmVmx = resolveVmxForEntry(rmEntry, { templates: loadConfig().vmTemplates });
    if (rmVmx.ok) {
      const ps = await vmEnvPs();
      if (ps.ok && ps.vmxes.some((v) => normalizeVmxPath(v) === normalizeVmxPath(rmVmx.vmx))) {
        return {
          success: false,
          error: `环境 "${id}" 的 VM 还在运行——先 zhishi env down ${id}，确认不要了再 rm`,
        };
      }
      // vmware 条目：只摘登记（VM 文件是用户的真实系统，绝不删——见函数头注释）。
    } else {
      // 1.3.8 B2：vmx 解析不出 = hyperv/vbox 回写条目形态（id = 实例名）。
      // 承诺与行为对齐——按条目 id 回落实体删除（hypervEnvRm/vboxEnvRm 自带
      // 运行中拒绝），实体删除成功后摘登记；两侧都未命中才只摘登记。
      if (await rmVmEntityOpsImpl.hypervExists(id)) {
        const r = await rmVmEntityOpsImpl.hypervRm(id);
        if (!r.ok) return { success: false, error: r.error };
        return unregisterEntry();
      }
      if (await rmVmEntityOpsImpl.vboxExists(id)) {
        const r = await rmVmEntityOpsImpl.vboxRm(id);
        if (!r.ok) return { success: false, error: r.error };
        return unregisterEntry();
      }
    }
    try {
      await atomicModifyConfig((config) => {
        const removed = removeEnvironmentEntry(listEnvironments(config), id);
        if (!removed.ok) throw new Error(removed.error);
        return { ...config, environments: removed.entries };
      });
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
    await cleanEnvSessionLines();
    return { success: true, data: { removed: id } };
  }
  if (await hypervVmExists(id)) {
    const hypervResult = await hypervEnvRm(id);
    if (!hypervResult.ok) return { success: false, error: hypervResult.error };
    await cleanEnvSessionLines();
    return { success: true, data: { removed: hypervResult.removed } };
  }
  if (await vboxVmExists(id)) {
    const vboxResult = await vboxEnvRm(id);
    if (!vboxResult.ok) return { success: false, error: vboxResult.error };
    await cleanEnvSessionLines();
    return { success: true, data: { removed: vboxResult.removed } };
  }
  return {
    success: false,
    error: `env rm 只对 VM 环境条目生效；"${id}" 未命中登记条目 / Hyper-V / VirtualBox（zhishi env list 查看已有环境）`,
  };
}
/** `environment/merge` — 2.0-M1 同名环境合并（台账治理，设计稿
 *  docs/design/multi-env-design.md §1 P5a）。
 *  语义：keep 保留、drop **只摘登记**——两者必须同名且不同解析目标
 *  （守卫纯函数在 environment/env-merge.ts）。
 *  映射迁移走 renameEnvSessionEnvId（现存者优先口径：目标键已有映射则
 *  保留既有、丢弃被迁移行）。**不删底层实体**——合并收拾的是重复登记
 *  （fuzz 双条目这类历史脏账），容器/VM 实体归 keep 条目继续用；
 *  要连实体删除请走 environment/rm。 */
export async function handleEnvironmentMerge(payload: {
  keepId?: string;
  dropId?: string;
}): Promise<AdminResponse> {
  const keepId = typeof payload.keepId === 'string' ? payload.keepId.trim() : '';
  const dropId = typeof payload.dropId === 'string' ? payload.dropId.trim() : '';
  // 计划器纯函数（env-merge.ts，单测覆盖）：参数/内置条目/存在性/双守卫。
  const plan = planMergeEntries(listEnvironments(loadConfig()), keepId, dropId, LOCAL_ENV_ID);
  if (!plan.ok) return { success: false, error: plan.error };
  // 映射迁移：drop 的线映射改挂 keep（既有 keep 映射优先，drop 行丢弃）。
  await renameEnvSessionEnvId(dropId, keepId);
  try {
    await atomicModifyConfig((config) => {
      const removed = removeEnvironmentEntry(listEnvironments(config), dropId);
      if (!removed.ok) throw new Error(removed.error);
      return { ...config, environments: removed.entries };
    });
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
  console.log(`[env] merged "${dropId}" into "${keepId}"（同名重复登记收拾，只摘登记）`);
  return { success: true, data: { keepId, mergedFrom: dropId } };
}
/** `environment/prune/list` — 2.0-M1 僵尸清理候选（设计稿 §1 P5c）。
 * 判据（保守：宁可漏报不误杀）：
 *   ① 已登记、非内置条目、非 ssh（远端探活成本高，保守排除）
 *   ② 未被任何线映射引用——env-sessions 无 `env:<id>` 行 = 从未开过线或
 *      映射早已清空（有使用史的环境一律不进候选）
 *   ③ 无活跃 auto-run 引用（status='running' 的 run 保护其环境）
 *   ④ 非占用中（1.8.7 P5 envOccupancy；他人/自己在用都不动）
 *   ⑤ 现场探测：docker 容器在跑 / VM 在跑 → 排除；**探测失败也排除**
 *      （不可知即不删——D14 销毁纪律的第一道保险）
 * 时间判据说明：设计稿"停止超过 7 天"落地不了——EnvEntry 无时间戳字段；
 * v1 以"零使用痕迹"替代时间窗（更硬：连映射都没有的环境不需要等 7 天）。
 * 候选仍需人在正门勾选 + 明确确认后才删（本端点只读）。 */
export async function handleEnvironmentPruneList(): Promise<AdminResponse> {
  const entries = listEnvironments(loadConfig());
  const map = loadEnvSessionsMap();
  // 行键尾部即 env 身份：`<ws>::<段>::env:<id>` / 旧两段式 `env:<id>`。
  const usedEnvRefs = new Set<string>();
  for (const key of Object.keys(map.lines)) {
    const i = key.lastIndexOf('::');
    usedEnvRefs.add(i >= 0 ? key.slice(i + 2) : key);
  }
  // 活跃 auto-run 的 envKey（run 记录里存的就是 `env:<id>` 形态）。
  const activeRunEnvs = new Set(
    listAutoRunRecordFiles()
      .filter((r) => r.status === 'running')
      .map((r) => r.envKey),
  );
  const occupiedIds = new Set(entries.filter((e) => envOccupancy(e.id)).map((e) => e.id));
  // 探活采样（audit P3：vm 列表一次取全，不再每候选 spawn）——失败记 unknown，
  // selector 按 fail-closed 排除。
  const probe: Record<string, 'running' | 'stopped' | 'unknown'> = {};
  const vmxSet = new Set<string>();
  let vmPsOk = false;
  const vmEntries = entries.filter((e) => e.kind === 'vm');
  if (vmEntries.length > 0) {
    const ps = await vmEnvPs();
    vmPsOk = ps.ok;
    if (ps.ok) for (const v of ps.vmxes) vmxSet.add(normalizeVmxPath(v));
  }
  for (const entry of entries) {
    if (entry.kind === 'docker' && entry.container) {
      const p = await rmDockerProbeImpl(entry.container);
      probe[entry.id] = !p.ok ? 'unknown' : p.running ? 'running' : 'stopped';
    } else if (entry.kind === 'vm') {
      const vmx = resolveVmxForEntry(entry, { templates: loadConfig().vmTemplates });
      probe[entry.id] = !vmPsOk || !vmx.ok
        ? 'unknown'
        : vmxSet.has(normalizeVmxPath(vmx.vmx))
          ? 'running'
          : 'stopped';
    }
  }
  const candidates = selectPruneCandidates(
    { entries, usedEnvRefs, activeRunEnvs, occupiedIds, probe },
    LOCAL_ENV_ID,
  );
  return { success: true, data: { candidates } };
}
/** `environment/prune/apply { ids }` — 逐个走 handleEnvironmentRm 的完整删除
 *  语义（docker 停+rm+摘登记 / vm 摘登记 / 探测失败跳过实体删除），失败聚合
 *  回报不中断。破坏性动作的最后仲裁在正门确认模态（D14）。 */
export async function handleEnvironmentPruneApply(payload: {
  ids?: unknown;
}): Promise<AdminResponse> {
  const ids = Array.isArray(payload.ids)
    ? payload.ids.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim())
    : [];
  if (ids.length === 0) {
    return { success: false, error: 'Missing required argument: <ids[]>（先在 prune/list 里勾选候选）' };
  }
  const removed: string[] = [];
  const failed: Array<{ id: string; error: string }> = [];
  for (const id of ids) {
    const r = await handleEnvironmentRm({ id });
    if (r.success) removed.push(id);
    else failed.push({ id, error: r.error ?? 'unknown' });
  }
  return {
    success: failed.length === 0,
    ...(failed.length > 0
      ? { error: `部分失败：${failed.map((f) => `${f.id}（${f.error}）`).join('、')}` }
      : {}),
    data: { removed, failed },
  };
}
/** `environment/peek { workspace, envKey }` — 2.0-M2 注视语义：只读查看任意
 *  环境的线。**不触引擎**（不 switchEnvSession、不开新线）——busy 环境不能
 *  切执行现场时（envSwitchBlocker 拒绝「先 Esc」），GUI 用本接口拿到目标环境
 *  的 loopSessionId 走只读通道（/chat/stream?sessionId= 他线只读视图 +
 *  loop-session messages），看完 Esc 回，原线现场无损。
 *  无映射（该环境从未开过线）→ loopSessionId=null。 */
export async function handleEnvironmentPeek(payload: {
  workspace?: string;
  envKey?: string;
}): Promise<AdminResponse> {
  const workspace = typeof payload.workspace === 'string' ? payload.workspace.trim() : '';
  const envKey = typeof payload.envKey === 'string' ? payload.envKey.trim() : '';
  if (!workspace || !envKey) {
    return { success: false, error: 'Missing required argument: <workspace, envKey>' };
  }
  const line = getEnvSessionLine(loadEnvSessionsMap(), workspace, envKey, { actor: currentActor().name });
  return {
    success: true,
    data: { loopSessionId: line?.loopSessionId ?? null, updatedAt: line?.updatedAt ?? null },
  };
}
/** `environment/xfer {fromId, fromPath, toId, toPath}` — 2.0-M3 跨环境直达
 *  （设计稿 §1 P3）。编排 takeFileFromEnv → 宿主临时目录 → putFileToEnv
 *  （全 kind 覆盖：docker cp / vmrun / scp）。**不触 boundary ask**——与
 *  extract-file/uploads 同口径：受管临时中转不是用户可见的宿主新对象，
 *  D14 四类越界面不触发（临时目录用后即删）。kind=local 两头由底层拒绝
 *  （文件传输不服务宿主读写）。源=目标拒绝（环境内移动请用 env_exec）。 */
export async function handleEnvironmentXfer(payload: {
  fromId?: string;
  fromPath?: string;
  toId?: string;
  toPath?: string;
}): Promise<AdminResponse> {
  const fromId = typeof payload.fromId === 'string' ? payload.fromId.trim() : '';
  const fromPath = typeof payload.fromPath === 'string' ? payload.fromPath.trim() : '';
  const toId = typeof payload.toId === 'string' ? payload.toId.trim() : '';
  const toPath = typeof payload.toPath === 'string' ? payload.toPath.trim() : '';
  if (!fromId || !fromPath || !toId || !toPath) {
    return { success: false, error: 'Missing required argument: <fromId, fromPath, toId, toPath>' };
  }
  if (fromId === toId) {
    return { success: false, error: '源与目标相同——单环境内移动请用 env_exec（cp/mv）' };
  }
  const entries = listEnvironmentsWithBuiltin(loadConfig());
  const from = findEnvironmentEntry(entries, fromId);
  if (!from) return { success: false, error: `未找到源环境 "${fromId}"` };
  const to = findEnvironmentEntry(entries, toId);
  if (!to) return { success: false, error: `未找到目标环境 "${toId}"` };
  const tmpDir = mkdtempSync(join(tmpdir(), 'zhishi-xfer-'));
  try {
    const got = await takeFileFromEnv(from, fromPath, tmpDir);
    if (!got.ok) return { success: false, error: `取回失败：${got.error}` };
    // 2.0 audit P2：v1 仅传文件——目录在不同 kind 下语义不一致（docker cp
    // 会静默嵌套拷贝、scp/vmrun 直接报错），统一在源侧显式拒绝。
    let stat: ReturnType<typeof statSync>;
    try {
      stat = statSync(got.savedPath);
    } catch {
      return { success: false, error: '取回产物不存在（传输通道异常）' };
    }
    if (!stat.isFile()) {
      return {
        success: false,
        error: `目录传输暂不支持（v1 仅文件）："${fromPath}" 取回的是目录——请打包后传（env_exec tar）或逐个文件传`,
      };
    }
    const put = await putFileToEnv(to, got.savedPath, toPath);
    if (!put.ok) return { success: false, error: `传入失败：${put.error}` };
    const bytes = statSync(got.savedPath).size;
    return {
      success: true,
      data: { fromId, fromPath, toId, toPath, name: guestBasename(fromPath), bytes, via: put.via },
    };
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
/** `environment/exec` — 执行通道（P2 B2 guest-exec + 1.8.6 分派扩面）：
 *  docker / ssh 直达条目经 execInEnvironment（loop/env-exec 统一通道：
 *  docker exec / ssh 一站到位）；仅 kind=vm 且 guest 通道（无 address 的
 *  断网隔离 VM）走 vmGuestExec 编排（runProgramInGuest + copyFileFromGuest）。
 *  guestPassword 是 CLI 现场输入的瞬传值（vmrun 只认密码），只用于本次
 *  调用，绝不落盘（D-T4）——只对 guest 通道有意义。 */
export async function handleEnvironmentExec(payload: {
  id?: string;
  command?: string;
  guestUser?: string;
  guestPassword?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) {
    return {
      success: false,
      error: 'Missing required argument: <id>',
      recoveryHint: {
        recoveryCommand: 'zhishi env list',
        message: 'See named environments.',
      },
    };
  }
  const command = typeof payload.command === 'string' ? payload.command : '';
  if (!command.trim()) {
    return {
      success: false,
      error: 'Missing required argument: <command>（zhishi env exec <env-id> -- <command...>）',
    };
  }
  const entry = findEnvironmentEntry(listEnvironments(loadConfig()), id);
  if (!entry) {
    return { success: false, error: `未找到环境 "${id}"（zhishi env list 查看已有环境）` };
  }
  // 1.8.7 P5 环境占用：exec 期间空闲才登记（不踩 turn 的线占用）；他人
  // 占用 → 结果带 warning（软语义不阻断；本地单用户同一 actor 永不触发）。
  const execActor = currentActor();
  const execOcc = envOccupancy(entry.id);
  const occWarning = execOcc && execOcc.by !== execActor.name
    ? formatOccupancyWarning(entry.id, execOcc)
    : undefined;
  const occToken = claimEnvIfFree(entry.id, { by: execActor.name });
  try {
    // 分派（1.8.6）：docker / ssh 直达走 execInEnvironment（loop/env-exec 的
    // 统一执行通道——docker exec / ssh 一站到位）；仅断网隔离 VM 的
    // guest 通道需要 vmGuestExec 编排（guestPassword 瞬传只对它有意义）。
    if (entry.kind !== 'vm') {
      const r = await envExecImpl(entry, command, { timeoutMs: 600_000 });
      if (!r.ok) return { success: false, error: r.error };
      return { success: true, data: { stdout: r.stdout, exitCode: r.exitCode, ...(occWarning ? { warning: occWarning } : {}) } };
    }
    const result = await vmGuestExec(entry, command, {
      guestUser: typeof payload.guestUser === 'string' && payload.guestUser.trim() ? payload.guestUser.trim() : undefined,
      guestPassword: typeof payload.guestPassword === 'string' && payload.guestPassword ? payload.guestPassword : undefined,
    }, { templates: loadConfig().vmTemplates });
    if (!result.ok) return { success: false, error: result.error };
    return { success: true, data: { stdout: result.stdout, exitCode: result.exitCode, ...(occWarning ? { warning: occWarning } : {}) } };
  } finally {
    if (occToken) releaseEnv(entry.id, occToken);
  }
}
/** exec 直达通道的测试注入点（1.8.7 P5；生产 = execInEnvironment 真实
 *  docker exec/ssh——照 __setPsSourcesForTests 惯例，绝不真连环境）。 */
let envExecImpl = execInEnvironment;
export function __setEnvExecForTests(fn: typeof execInEnvironment | null): void {
  envExecImpl = fn ?? execInEnvironment;
}
/** `environment/ps` — 运行中实例合集（P2 B3 四源 + D22）：docker 容器
 * （zhishi.env label）+ vmware 环境（vmrun list ∩ 登记条目 vmx）+
 * Hyper-V（Get-VM 'zhishi-*' ∩ Running，1.3.8 B4）+ VirtualBox
 * （list runningvms ∩ zhishi-）。单侧引擎缺席不拖垮其余——只有全部失败
 * 才报错。1.3.8 B1：docker 行 id 归一为登记条目 id（容器名），不再产出
 * 孤儿短 id 行。 */
/** environment/ps 的四源实例采集（生产 = 各 lifecycle 实查）。
 *  模块级可替换——admin 接线测试注入假源，绝不真连 docker/vmrun/hyperv/vbox。 */
export interface PsSources {
  dockerPs: () => Promise<EnvResult<{ instances: EnvInstance[] }>>;
  vmPs: () => Promise<EnvResult<{ vmxes: string[] }>>;
  hypervPs: () => Promise<EnvResult<{ instances: HypervInstance[] }>>;
  vboxPs: () => Promise<EnvResult<{ instances: VboxInstance[] }>>;
}
const defaultPsSources: PsSources = {
  dockerPs: () => envPs(),
  vmPs: () => vmEnvPs(),
  hypervPs: () => hypervEnvPs(),
  vboxPs: () => vboxEnvPs(),
};
let psSourcesImpl: PsSources = defaultPsSources;
/** 测试注入 ps 四源（传 null 复位为生产源；Partial 可只换单侧）。 */
export function __setPsSourcesForTests(sources: Partial<PsSources> | null): void {
  psSourcesImpl = { ...defaultPsSources, ...(sources ?? {}) };
}
/** ps 手动条目的 TCP 存活探测通道（生产 = probeTcp 实连）。 */
export type PsTcpProbe = (host: string, port: number, timeoutMs: number) => Promise<boolean>;
let psTcpProbeImpl: PsTcpProbe = probeTcp;
/** 测试注入 TCP 探测（传 null 复位为生产探测）。 */
export function __setPsTcpProbeForTests(fn: PsTcpProbe | null): void {
  psTcpProbeImpl = fn ?? probeTcp;
}
export async function handleEnvironmentPs(): Promise<AdminResponse> {
  const [dockerResult, vmResult, hypervResult, vboxResult] = await Promise.all([
    psSourcesImpl.dockerPs(),
    psSourcesImpl.vmPs(),
    psSourcesImpl.hypervPs(),
    psSourcesImpl.vboxPs(),
  ]);
  if (!dockerResult.ok && !vmResult.ok && !hypervResult.ok && !vboxResult.ok) {
    return {
      success: false,
      error: [dockerResult, vmResult, hypervResult, vboxResult]
        .map((r) => (r.ok ? '' : r.error))
        .filter(Boolean)
        .join('\n'),
      recoveryHint: {
        recoveryCommand: 'zhishi env engines',
        message: 'See which engines are available.',
      },
    };
  }
  const psConfig = loadConfig();
  const psEntries = listEnvironments(psConfig);
  // 1.3.10 #3：vmTemplates 一次 load，逐条目 resolveVmxForEntry 复用——
  // 与 down/snapshot/rollback/guest-exec/rm 同一解析点（条目 vmx 优先，
  // 缺省 vmName → vmTemplates 探测）。
  const vmTemplates = psConfig.vmTemplates;
  // D22 直连：vmrun list 的运行中 vmx ∩ 登记条目（kind=vm 且 resolveVmxForEntry
  // 解析出 vmx）→ 运行中环境（路径比较统一规整：大小写 / 斜杠方向不敏感）。
  // 未登记的 running VM 不列——那是用户在 Workstation 里手动起的机器，不归 zhishi 管。
  const vmInstances = vmResult.ok
    ? psEntries
        .flatMap((e) => {
          if (e.kind !== 'vm') return [];
          const resolved = resolveVmxForEntry(e, { templates: vmTemplates });
          if (!resolved.ok) return [];
          const running = vmResult.vmxes.some((v) => normalizeVmxPath(v) === normalizeVmxPath(resolved.vmx));
          if (!running) return [];
          return [{
            id: e.id,
            name: e.name ?? e.id,
            vmx: resolved.vmx,
            address: e.address,
            status: 'running',
            recipe: e.name ?? '',
            workspace: '',
            driver: 'vm' as const,
          }];
        })
    : [];
  // 1.3.8 B1：docker ps 行的 id 本是 12 位短容器 id，与登记条目 id（容器名）
  // 双身份——同一环境在侧栏同时落「运行中」（孤儿短 id 行）与「已停止」。
  // 按容器名 ∩ 登记条目回联，行 id 归一为条目 id（docker stop/rm 同样接受
  // 容器名，down 不受影响）；未登记容器保持短 id 原样。
  const dockerEntries = psEntries.filter((e) => e.kind === 'docker');
  const dockerInstances = dockerResult.ok
    ? dockerResult.instances.map((i) => {
        const entry = dockerEntries.find((e) => e.container === i.name || e.id === i.name);
        return { ...i, id: entry?.id ?? i.id, driver: 'docker' as const };
      })
    : [];
  // 1.3.0(GUI 环境侧栏)：手动接入条目（kind=ssh，或 kind=vm 但无 vmx 的
  // 地址型条目）不被 vmrun/docker 覆盖——做 TCP 存活探测补进 instances，
  // 否则这些条目永远落在「已停止」分组（环境实际在跑）。
  // 1.3.8 B3：ssh 条目的连通字段是 host（不是 address），端口用条目 port
  // （缺省 22）——此前探测 e.address:22，ssh 环境永远「已停止」。
  const manualEntries = psEntries.filter((e) =>
    e.kind === 'ssh' ? !!(e.host ?? e.address) : e.kind === 'vm' && !e.vmx && !!e.address,
  );
  const probedManual = await Promise.all(
    manualEntries.map(async (e) => {
      const target = (e.kind === 'ssh' ? e.host ?? e.address : e.address)!;
      const alive = await psTcpProbeImpl(target, e.port ?? 22, 1500);
      if (!alive) return null;
      return {
        id: e.id,
        name: e.name ?? e.id,
        address: e.address ?? target,
        status: 'running',
        recipe: e.name ?? '',
        workspace: '',
        driver: (e.kind === 'ssh' ? 'ssh' : 'vm') as 'ssh' | 'vm',
      };
    }),
  );
  // 1.3.8 B7：同 id 多源行去重（hyperv 已登记条目运行且端口可达时，引擎行
  // 与手动探测行同 id 双行）——保序保留首个（引擎行优先于探测行）。
  const seen = new Set<string>();
  const instances = [
    ...dockerInstances,
    ...vmInstances,
    ...(hypervResult.ok ? hypervResult.instances.map((i) => ({ ...i, driver: 'hyperv' as const })) : []),
    ...(vboxResult.ok ? vboxResult.instances.map((i) => ({ ...i, driver: 'vbox' as const })) : []),
    ...probedManual.filter((x): x is NonNullable<typeof x> => x !== null),
  ].filter((r) => {
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
  // 1.8.7 P5 占用投影（additive）：运行中实例谁在占用，随 ps 行下发。
  const withOccupancy = instances.map((r) => {
    const occ = envOccupancy(r.id);
    return occ ? { ...r, occupancy: occ } : r;
  });
  return { success: true, data: { instances: withOccupancy } };
}
/**
 * `environment/discover` — D28 自动发现本机环境（只读，不写配置）。
 *
 * 并行扫描宿主机：docker 全量容器（含已退出，去掉 zhishi.env 过滤）+ VMware
 * 运行中 vmx（vmrun list 只有运行中口径，无全量枚举 API）+ Hyper-V 全量 VM
 * （Get-VM 无过滤，1.3.8 B5）+ VirtualBox 全量 VM（list vms，1.3.8 B5）+
 * 1.5.10 docker 镜像（zhishi-env-*，「本机已有」接入镜像——镜像行可一键
 * 启动为环境；非 zhishi-env-* 镜像不纳管，记录在案边界）。
 * 任一引擎缺席/不可用都走 safe 降级（该侧返回空数组），绝不抛错、绝不拖垮
 * 其它侧。结果只用于 gate 的「本机已有」分组，**从不回写 config.json**
 * （D28 约束①）。全量口径会扫出用户无关 VM——与已登记条目的去重由 1.3.7
 * matchRegisteredEnv（GUI 侧）兜住。
 */
export interface DiscoveredVm {
  driver: 'vmware' | 'hyperv' | 'vbox';
  id: string;
  name: string;
  /** VMware 的 vmx 绝对路径（hyperv/vbox 无此项，用 name 作唯一键）。 */
  vmx?: string;
  state: string;
  /** guest OS 家族（vmware 从 vmx 静态判定；其余缺省 linux）。 */
  osFamily?: 'linux' | 'windows';
}
/** environment/discover 的五源枚举通道（生产 = 各 lifecycle 实查）。
 *  模块级可替换——admin 接线测试注入假源，绝不真连 docker/vmrun/hyperv/vbox。 */
export interface DiscoverSources {
  dockerPsAll: () => Promise<EnvResult<{ instances: DiscoveredDocker[] }>>;
  /** 1.5.10：zhishi-env-* 镜像发现（docker-image 驱动条目）。 */
  dockerImages: () => Promise<EnvResult<{ images: DiscoveredDockerImage[] }>>;
  vmPs: () => Promise<EnvResult<{ vmxes: string[] }>>;
  hypervPsAll: () => Promise<EnvResult<{ instances: HypervInstance[] }>>;
  vboxPsAll: () => Promise<EnvResult<{ instances: VboxInstance[] }>>;
}
const defaultDiscoverSources: DiscoverSources = {
  dockerPsAll: () => envPsAll(),
  dockerImages: () => envImages(),
  vmPs: () => vmEnvPs(),
  hypervPsAll: () => hypervEnvPsAll(),
  vboxPsAll: () => vboxEnvPsAll(),
};
let discoverSourcesImpl: DiscoverSources = defaultDiscoverSources;
/** 测试注入 discover 五源（传 null 复位为生产源；Partial 可只换单侧）。 */
export function __setDiscoverSourcesForTests(sources: Partial<DiscoverSources> | null): void {
  discoverSourcesImpl = { ...defaultDiscoverSources, ...(sources ?? {}) };
}
export async function handleEnvironmentDiscover(): Promise<AdminResponse> {
  const [dockerResult, imagesResult, vmResult, hypervResult, vboxResult] = await Promise.all([
    discoverSourcesImpl.dockerPsAll(),
    discoverSourcesImpl.dockerImages(),
    discoverSourcesImpl.vmPs(),
    discoverSourcesImpl.hypervPsAll(),
    discoverSourcesImpl.vboxPsAll(),
  ]);
  const docker = dockerResult.ok ? dockerResult.instances : [];
  // 1.5.10：镜像源降级同样为空数组（docker 不可用时与容器侧一起空）。
  const images = imagesResult.ok ? imagesResult.images : [];
  const vm: DiscoveredVm[] = [
    ...(vmResult.ok
      ? vmResult.vmxes.map((v) => {
          const norm = normalizeVmxPath(v);
          return {
            driver: 'vmware' as const,
            id: norm,
            name: v.split(/[\\/]/).pop() ?? v,
            vmx: norm,
            state: 'unknown',
            // OS 家族顺带判定(vmx 静态读,VM 关着也能判)——gate 选中即
            // 带正确家族,三通道分派自动走对包装。
            osFamily: detectOsFamilyFromVmx(norm) ?? 'linux',
          };
        })
      : []),
    ...(hypervResult.ok
      ? hypervResult.instances.map((i) => ({
          driver: 'hyperv' as const,
          id: i.name,
          name: i.name,
          state: i.status ?? 'unknown',
        }))
      : []),
    ...(vboxResult.ok
      ? vboxResult.instances.map((i) => ({
          driver: 'vbox' as const,
          id: i.name,
          name: i.name,
          state: i.status ?? 'unknown',
        }))
      : []),
  ];
  return { success: true, data: { docker, vm, images } };
}
/**
 * `environment/image-remove` — 1.6.3 #8：删除本机 docker 镜像（docker rmi
 * 语义，发现面「本机已有」镜像行的删除入口）。安全闸两道：
 *  ① zhishi 登记在册的 docker 环境正在使用的镜像（按条目 recipeId 推导
 *     zhishi-env-<recipe> 镜像名）→ 拒绝并指明占用环境；
 *  ② 任何容器（含已退出）引用该镜像 → 拒绝并指明容器（docker rmi 不带 -f
 *     本来也会拒，这里前置给人可读的说明）。
 * 镜像名匹配吃 docker 缺省 tag 语义（`name` ≈ `name:latest`）。
 */
/** image-remove 的 docker 通道（生产 = envPsAll 容器引用检查 + envRemoveImage
 *  实删）。模块级可替换——admin 接线测试注入假通道，绝不真调 docker。 */
export interface ImageRemoveOps {
  psAll: () => Promise<EnvResult<{ instances: DiscoveredDocker[] }>>;
  rmImage: (image: string) => Promise<EnvResult<{ removed: string }>>;
}
const defaultImageRemoveOps: ImageRemoveOps = {
  psAll: () => envPsAll(),
  rmImage: (image) => envRemoveImage(image),
};
let imageRemoveOpsImpl: ImageRemoveOps = defaultImageRemoveOps;
/** 测试注入 image-remove 通道（传 null 复位为生产通道）。 */
export function __setImageRemoveOpsForTests(ops: ImageRemoveOps | null): void {
  imageRemoveOpsImpl = ops ?? defaultImageRemoveOps;
}
/** docker 缺省 tag 语义的镜像引用匹配：`name` 与 `name:latest` 同一镜像。 */
function imageRefMatches(query: string, imageRef: string): boolean {
  return query === imageRef || `${query}:latest` === imageRef || `${imageRef}:latest` === query;
}
export async function handleEnvironmentImageRemove(payload: {
  id?: unknown;
}): Promise<AdminResponse> {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!id) return { success: false, error: 'Missing required argument: <id>' };
  // 安全闸①：登记在册的 docker 环境占用（条目 recipeId → 镜像名）。
  const usedBy = listEnvironments(loadConfig()).filter((e) =>
    e.kind === 'docker' && typeof e.recipeId === 'string' && imageRefMatches(id, imageTagFor(e.recipeId)));
  if (usedBy.length > 0) {
    return {
      success: false,
      error: `镜像 "${id}" 正被已登记环境 ${usedBy.map((e) => `"${e.id}"`).join('、')} 使用——先 zhishi env rm <环境id> 拆除环境再删镜像`,
    };
  }
  // 安全闸②：容器引用（含已退出）。探测失败（docker 不可用）放行——rmImage
  // 会拿到 daemon 侧的可读错误（口径照 environment/rm 的探测失败放行）。
  const ps = await imageRemoveOpsImpl.psAll();
  if (ps.ok) {
    const refs = ps.instances.filter((i) => imageRefMatches(id, i.image));
    if (refs.length > 0) {
      return {
        success: false,
        error: `镜像 "${id}" 仍被容器 ${refs.map((i) => `"${i.name}"`).join('、')} 引用——先删除引用它的容器（zhishi env rm / docker rm）再删镜像`,
      };
    }
  }
  const r = await imageRemoveOpsImpl.rmImage(id);
  if (!r.ok) return { success: false, error: r.error };
  return { success: true, data: { removed: r.removed } };
}
/** `environment/adopt` — 模板认领（P2 V6）：把一台已有系统的 VM 自动养成
 * 配方模板（连通 → guest 初始化 → setup.sh → 关机 → 快照），产出落
 * config.json::vmTemplates，之后 `env up <vm 配方>` 免 --vm-base。
 * password 是 CLI 现场输入的瞬传值，只用于本次 SSH 通道，绝不落盘（D-T4）。 */
export async function handleEnvironmentAdopt(payload: {
  recipe?: string;
  vmx?: string;
  user?: string;
  keyPath?: string;
  password?: string;
  passwordRef?: string;
}): Promise<AdminResponse> {
  const id = typeof payload.recipe === 'string' ? payload.recipe.trim() : '';
  if (!id) {
    return {
      success: false,
      error: 'Missing required argument: <recipe>',
      recoveryHint: {
        recoveryCommand: 'zhishi env recipes',
        message: 'See available environment recipes.',
      },
    };
  }
  const vmx = typeof payload.vmx === 'string' ? payload.vmx.trim() : '';
  if (!vmx) {
    return { success: false, error: 'Missing required argument: --vm <模板.vmx>' };
  }
  const recipe = loadRecipe(defaultRecipesRoot(), id);
  if (!recipe) {
    return { success: false, error: `未找到环境类型 "${id}"` };
  }
  if (!recipe.valid) {
    return { success: false, error: `环境类型 "${id}" 无效：${recipe.invalidReasons.join('；')}` };
  }
  const result = await vmTemplateAdopt(recipe, {
    vmx,
    user: typeof payload.user === 'string' && payload.user.trim() ? payload.user.trim() : undefined,
    keyPath: typeof payload.keyPath === 'string' && payload.keyPath.trim() ? payload.keyPath.trim() : undefined,
    password: typeof payload.password === 'string' && payload.password ? payload.password : undefined,
  });
  if (!result.ok) return { success: false, error: result.error };
  const template = {
    ...result.template,
    // guest-exec 凭据引用(D-T4):--password-ref 透传到模板,up 时回落进条目。
    ...(typeof payload.passwordRef === 'string' && payload.passwordRef.trim()
      ? { passwordRef: payload.passwordRef.trim() }
      : {}),
    createdAt: new Date().toISOString(),
  };
  try {
    await atomicModifyConfig((config) => ({
      ...config,
      vmTemplates: { ...(config.vmTemplates ?? {}), [recipe.id]: template },
    }));
  } catch (err) {
    return {
      success: false,
      error: `模板已养成但写入配置失败：${err instanceof Error ? err.message : String(err)}（快照已完成，可手动在 config.json 的 vmTemplates 补 "${recipe.id}" 条目）`,
    };
  }
  return {
    success: true,
    data: {
      template,
      address: result.address,
      channel: result.channel,
    },
  };
}
/** `environment/install` — 引擎缺失时的自动安装引导（P1 E1b）：检测 →
 * 已可用直接报「已就绪」；缺失则机器执行（docker 下载+验签+启动安装器 /
 * hyperv dism 启用），GUI/UAC/重启部分仍由人走完。
 * 1.7.8：engine 扩展本机工具链补装项（msvc-build-tools / windows-sdk /
 * windbg）——winget 官方源半自动，人点触发（design §3，与 docker/hyperv
 * 同款交互，不引入 agent 自动触发）。 */
export async function handleEnvironmentInstall(payload: {
  engine?: string;
}): Promise<AdminResponse> {
  const engine = typeof payload.engine === 'string' ? payload.engine.trim() : '';
  // 1.7.8 本机工具链补装分支（winget）。
  if (isLocalToolchainKind(engine)) {
    const result = await installLocalToolchain(engine);
    if (!result.ok) return { success: false, error: result.error };
    return {
      success: true,
      data: {
        engine: result.kind,
        name: result.name,
        alreadyAvailable: result.alreadyAvailable === true,
        message: result.message,
      },
    };
  }
  if (engine !== 'docker' && engine !== 'hyperv') {
    return {
      success: false,
      error: 'Missing or invalid argument: <engine>（支持 docker | hyperv | msvc-build-tools | windows-sdk | windbg）',
      recoveryHint: {
        recoveryCommand: 'zhishi env engines',
        message: 'See which engines are available.',
      },
    };
  }
  const result = await installEngine(engine);
  if (!result.ok) return { success: false, error: result.error };
  return {
    success: true,
    data: {
      engine: result.engine,
      alreadyAvailable: result.alreadyAvailable === true,
      installerPath: result.installerPath,
      message: result.message,
    },
  };
}
/** `environment/build` — 模板构建（P2 V7）：从零自动构建 VM 模板（Ubuntu
 * Server ISO 无人值守安装 → setup.sh → 关机 → 快照），产出与 adopt 同形态，
 * 落 config.json::vmTemplates，之后 `env up <vm 配方>` 免 --vm-base。
 * 数字参数（diskGb/memMb/cpus）CLI 侧是字符串，这里统一收敛。 */
export async function handleEnvironmentBuild(payload: {
  recipe?: string;
  isoPath?: string;
  diskGb?: number | string;
  memMb?: number | string;
  cpus?: number | string;
}): Promise<AdminResponse> {
  const id = typeof payload.recipe === 'string' ? payload.recipe.trim() : '';
  if (!id) {
    return {
      success: false,
      error: 'Missing required argument: <recipe>',
      recoveryHint: {
        recoveryCommand: 'zhishi env recipes',
        message: 'See available environment recipes.',
      },
    };
  }
  const recipe = loadRecipe(defaultRecipesRoot(), id);
  if (!recipe) {
    return { success: false, error: `未找到环境类型 "${id}"` };
  }
  if (!recipe.valid) {
    return { success: false, error: `环境类型 "${id}" 无效：${recipe.invalidReasons.join('；')}` };
  }
  if (recipe.base !== 'vm') {
    return { success: false, error: `配方 "${id}" 不是 VM 配方（base: ${recipe.base ?? '?'}），env build 只服务 VM 配方` };
  }
  const toPositiveInt = (v: number | string | undefined): number | undefined => {
    const n = typeof v === 'string' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
  };
  const result = await vmTemplateBuild(recipe, {
    isoPath: typeof payload.isoPath === 'string' && payload.isoPath.trim() ? payload.isoPath.trim() : undefined,
    diskGb: toPositiveInt(payload.diskGb),
    memMb: toPositiveInt(payload.memMb),
    cpus: toPositiveInt(payload.cpus),
  });
  if (!result.ok) return { success: false, error: result.error };
  const template = { ...result.template, createdAt: new Date().toISOString() };
  try {
    await atomicModifyConfig((config) => ({
      ...config,
      vmTemplates: { ...(config.vmTemplates ?? {}), [recipe.id]: template },
    }));
  } catch (err) {
    return {
      success: false,
      error: `模板已构建但写入配置失败：${err instanceof Error ? err.message : String(err)}（快照已完成，可手动在 config.json 的 vmTemplates 补 "${recipe.id}" 条目）`,
    };
  }
  return {
    success: true,
    data: {
      template,
      address: result.address,
    },
  };
}
// ---------------------------------------------------------------------------
// 安全研究员版 P1 T4（D17）— environment selection（首屏选定状态）
// ---------------------------------------------------------------------------
// 1.6.7 R3 — select 探活（模块级可替换，测试注入假通道）
// ---------------------------------------------------------------------------
/**
 * 探活通道（生产 = env-exec 统一分派）。只探「SSH 通道存在」的条目（ssh kind
 * / vm 带 address）——断网 VM 的 guest-exec 要密码，docker 停着的容器是合法
 * 待启状态，都不探。轨迹实证（1.6.7 #4 断点 1）：SSH 鉴权坏掉的环境被选中，
 * agent 在会话里连撞 exit=255 才发现——选中时刻就该报。
 */
type SelectProbeFn = (entry: EnvironmentEntry) => Promise<{ ok: boolean; error?: string }>;
const defaultSelectProbe: SelectProbeFn = async (entry) => {
  try {
    const r = await execInEnvironment(entry, 'echo ok', { timeoutMs: 10_000 });
    if (r.ok) return { ok: true };
    return { ok: false, error: (r as { stderr?: string }).stderr ?? '通道失败' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
};
let selectProbeImpl: SelectProbeFn = defaultSelectProbe;
/** 测试注入 select 探活（传 null 复位为生产通道）。 */
export function __setSelectProbeForTests(fn: SelectProbeFn | null): void {
  selectProbeImpl = fn ?? defaultSelectProbe;
}

/**
 * `environment/select` — 持久化某 workspace 的环境选定（首屏选择器 / --env
 * / --new-env 的落点）。存 `~/.zhishi/env-selection.json`，结构是 S1 能力
 * 清单注入的读取契约（见 environment/selection.ts）。
 *
 * 1.1.6 #4 会话按环境分线：落盘后联动引擎切会话线（switchEnvSession）。
 * turn 进行中整体拒绝（rewind/fork 同口径）且先于落盘——选定落了而线
 * 没切，锚定工具（env 通道逐 turn 读选定）会与历史线串扰。
 * 1.6.7 R3：SSH 通道条目（ssh kind / vm 带 address）落盘前探活一次——
 * 鉴权/连通失败当场拒绝（不落盘不切线），错误文案引导修复路径。
 */
export async function handleEnvironmentSelect(payload: {
  workspace?: string;
  selection?: unknown;
  sessionId?: unknown;
}): Promise<AdminResponse> {
  const workspace = typeof payload.workspace === 'string' ? payload.workspace.trim() : '';
  if (!workspace) return { success: false, error: 'Missing required argument: <workspace>' };
  const lineGate = controlLineGate(payload.sessionId);
  if (lineGate) return { success: false, error: lineGate.error };
  const targetLine = resolveControlLine(payload.sessionId);
  if (!canWriteLine(currentActor(), getLineOwnership(targetLine))) return { success: false, error: 'forbidden' };
  const explicitLine = typeof payload.sessionId === 'string' && payload.sessionId.trim() ? targetLine : undefined;
  const validated = validateEnvSelection(payload.selection);
  if (!validated.ok) return { success: false, error: validated.error };
  // 2.0.2：busy 不再前置拒绝——switchEnvSession 走 busy 安全路径（P3b 多引擎：
  // 目标线取/建独立引擎，原引擎原地继续跑）。失败仅余「目标线自己也在跑」
  // 自闸，沿用下方「选定已落盘、重选即愈合」口径。

  // R3 探活：选中目标是 SSH 通道条目时先验通（失败不落盘——坏环境选定 =
  // 整个会话废掉，轨迹实证 mtoeh7nt）。内置本机条目（kind='local'）宿主
  // 直 spawn、天然可达，不探。
  const sel = validated.selection as { kind?: string; id?: string; instanceId?: string };
  const targetId = sel.kind === 'env' ? sel.id : sel.kind === 'recipe' ? sel.instanceId : undefined;
  let selectedBuiltinLocal = false;
  if (targetId) {
    const entry = findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), targetId);
    if (entry && (entry.kind === 'ssh' || (entry.kind === 'vm' && entry.address))) {
      const probe = await selectProbeImpl(entry);
      if (!probe.ok) {
        const authHint = /denied|auth|publickey/i.test(probe.error ?? '')
          ? '鉴权失败——若是公钥问题，用 1.6.5 密码引导修复：zhishi env add 重登记（缺 --key-path 时现场输一次密码自动配密钥）'
          : '连通失败——确认目标在线、sshd 在跑、地址/端口正确';
        return {
          success: false,
          error: `环境 "${targetId}" 探活失败，未选定：${probe.error ?? ''}\n${authHint}`,
        };
      }
    }
    selectedBuiltinLocal = entry?.kind === 'local' && targetId === LOCAL_ENV_ID;
  }
  try {
    const selectedAt = new Date().toISOString();
    // 1.1.7 ①：锁内读-改-写（多实例共用数据目录时裸 load+save 有丢更新窗口）
    await mutateSelectionStore((store) => setWorkspaceSelection(store, workspace, validated.selection, selectedAt));
    // 落盘后联动引擎切线（非本引擎 workspace 时 no-op）。若与 turn 起跑
    // 撞车（前置闸之后的竞态），切换失败但选定已落盘——返回错误，重选即愈合。
    const switched = await switchEnvSession(workspace, envKeyForSelection(validated.selection), explicitLine);
    if (!switched.ok) return { success: false, error: switched.error ?? '环境会话线切换失败' };
    return {
      success: true,
      data: {
        workspace,
        selection: validated.selection,
        selectedAt,
        sessionId: switched.sessionId,
        // 1.7.8 快照缺位警示（design §5）：首次选定本机时随响应带一次性
        // 提示——本机无快照可回滚，BSOD 级实验自担；内核研究走 pwn-win。
        ...(selectedBuiltinLocal
          ? {
              warning:
                '本机环境没有快照/回滚——BSOD 级实验请自担风险，内核研究请走 pwn-win VM（快照回滚不可替代）。' +
                '如需研究前建系统还原点，可让人执行（属 system-config 越界，会逐次问人）。',
            }
          : {}),
      },
    };
  } catch (err) {
    return { success: false, error: `Environment selection save failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}
/** `environment/current` — 查询某 workspace 的当前选定；从未选定 → host。
 *  1.1.6 #4：附带该环境分线绑定的 SessionStore 会话 id（客户端启动接线用，
 *  additive 字段；无映射/映射无绑定会话 → null）。 */
export function handleEnvironmentCurrent(payload: {
  workspace?: string;
}): AdminResponse {
  const workspace = typeof payload.workspace === 'string' ? payload.workspace.trim() : '';
  if (!workspace) return { success: false, error: 'Missing required argument: <workspace>' };
  const record = getWorkspaceSelectionRecord(loadSelectionStore(), workspace);
  const binding = getEnvSessionBinding(workspace);
  return {
    success: true,
    data: {
      workspace,
      selection: record?.selection ?? HOST_SELECTION,
      selectedAt: record?.selectedAt ?? null,
      sessionId: binding?.sessionMetaId ?? null,
    },
  };
}
/**
 * Show one agent's effective defaults so the AI can decide whether a given
 * task override is a no-op (same as workspace default) or meaningful.
 */
export function handleAgentShow(payload: { id?: string }): AdminResponse {
  const id = payload.id;
  if (!id) {
    return {
      success: false,
      error: 'Missing required argument: <agent-id>',
      recoveryHint: {
        recoveryCommand: 'zhishi agent list',
        message: 'See valid agent ids.',
      },
    };
  }
  const config = loadConfig();
  const agent = (config.agents ?? []).find(a => a.id === id);
  if (!agent) {
    return {
      success: false,
      error: `Agent '${id}' not found.`,
      recoveryHint: {
        recoveryCommand: 'zhishi agent list',
        message: 'See valid agent ids.',
      },
    };
  }
// AgentConfigSlim is intentionally permissive (`[key: string]: unknown`) —
  // runtime / permissionMode / runtimeConfig exist on the full AgentConfig
  // but not on the slim shape. Extract defensively.
  const runtime = (agent.runtime as RuntimeType | undefined) ?? 'builtin';
  const agentPermissionMode = (agent.permissionMode as string | undefined) ?? '';
  const runtimeConfig = (agent.runtimeConfig as Record<string, unknown> | undefined) ?? undefined;
// D20: builtin is the only runtime — effective model / permissionMode are
  // always the top-level agent fields. A stale `runtime` / `runtimeConfig`
  // from a removed external runtime is reported verbatim (config compat)
  // but has no effect.
  const effectiveModel = agent.model as string | undefined;
  const effectivePermissionMode = agentPermissionMode;
return {
    success: true,
    data: {
      id: agent.id,
      name: agent.name,
      enabled: agent.enabled,
      workspacePath: agent.workspacePath,
      effectiveDefaults: {
        runtime,
        model: effectiveModel || null,
        permissionMode: effectivePermissionMode || null,
        providerId: agent.providerId ?? null,
        runtimeConfig: runtimeConfig ?? null,
      },
      channelCount: (agent.channels ?? []).length,
    },
  };
}
// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------
/** Validate that an ID is safe for use as a filename (prevent path traversal) */
function isValidId(id: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(id);
}
/** Reject dangerous property names to prevent prototype pollution */
function hasDangerousKeySegment(key: string): boolean {
  return key.split('.').some(p => p === '__proto__' || p === 'constructor' || p === 'prototype');
}
// ---------------------------------------------------------------------------
// Provider file I/O (~/.zhishi/providers/{id}.json)
// ---------------------------------------------------------------------------
// findProvider, getProvidersDir, loadCustomProviderFiles → imported from admin-config.ts
/** Save a custom provider JSON file */
function saveCustomProviderFile(provider: Record<string, unknown>): void {
  const dir = getProvidersDir();
  ensureDirSync(dir);
  const filePath = resolve(dir, `${provider.id}.json`);
  writeFileSync(filePath, JSON.stringify(provider, null, 2), 'utf-8');
}
/** Delete a custom provider file. Returns true if file existed. */
function deleteCustomProviderFile(id: string): boolean {
  const filePath = resolve(getProvidersDir(), `${id}.json`);
  if (!existsSync(filePath)) return false;
  unlinkSync(filePath);
  return true;
}
/** Get workspace path from agent-session (set during session init) */
function getCurrentWorkspacePath(): string | undefined {
  const state = getPiAgentState();
  return state.agentDir || undefined;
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
/** Keys and patterns that contain secrets and must be redacted in config get */
const SENSITIVE_KEY_PATTERNS = /apikey|api_key|secret|token|password/i;
// 1.8.7 P1（R1 核查实测）：SENSITIVE_TOP_KEYS 里的 map 其内层键是「业务 id」
// （providerApiKeys.deepseek 的 deepseek、auth.tokens[i].id），不匹配
// SENSITIVE_KEY_PATTERNS——deepRedact 会原样回传明文 API key。这些顶层键
// 必须走「所有字符串叶子一律脱敏」的 deepRedactAll。auth 键同理（即便
// secretHash 会被 secret 模式命中，整键从紧）。
const SENSITIVE_TOP_KEYS = new Set(['providerApiKeys', 'auth']);
/** Recursively redact sensitive values in config output（导出供单测直验——R1 核查项） */
export function redactSensitiveValues(key: string, value: unknown): unknown {
  const rootKey = key.split('.')[0];
// Top-level known sensitive maps — redact EVERY string leaf regardless of key name
  if (SENSITIVE_TOP_KEYS.has(rootKey) && typeof value === 'object' && value !== null) {
    return deepRedactAll(value);
  }
// Any key path containing sensitive patterns
  if (SENSITIVE_KEY_PATTERNS.test(key) && typeof value === 'string') {
    return redactSecret(value);
  }
// For arrays/objects that may contain sensitive nested fields (e.g., agents, imBotConfigs)
  if (typeof value === 'object' && value !== null) {
    return deepRedact(value);
  }
return value;
}
/** Recursively walk an object and redact string values whose keys match sensitive patterns */
function deepRedact(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') return obj;
  if (Array.isArray(obj)) return obj.map(item => deepRedact(item));
  if (typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (typeof v === 'string' && SENSITIVE_KEY_PATTERNS.test(k)) {
        result[k] = redactSecret(v);
      } else if (typeof v === 'object' && v !== null) {
        result[k] = deepRedact(v);
      } else {
        result[k] = v;
      }
    }
    return result;
  }
  return obj;
}
/** Recursively walk an object and redact EVERY string leaf（顶层敏感 map 用——
 *  内层键是业务 id 不匹配模式，逐个值脱敏才不漏明文）。 */
function deepRedactAll(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') return redactSecret(obj);
  if (Array.isArray(obj)) return obj.map(item => deepRedactAll(item));
  if (typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      result[k] = typeof v === 'object' && v !== null ? deepRedactAll(v) : (typeof v === 'string' ? redactSecret(v) : v);
    }
    return result;
  }
  return obj;
}
/** Get nested value from object by dot-separated key */
function getNestedValue(obj: Record<string, unknown>, key: string): unknown {
  const parts = key.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}
/** Set nested value in object by dot-separated key */
function setNestedValue(obj: AdminAppConfig, key: string, value: unknown): AdminAppConfig {
  const parts = key.split('.');
  if (parts.length === 1) {
    return { ...obj, [key]: value };
  }
  const [first, ...rest] = parts;
  const child = (obj[first] ?? {}) as Record<string, unknown>;
  return { ...obj, [first]: setNestedValue(child as AdminAppConfig, rest.join('.'), value) };
}
/** 1.3.0(GUI)：TCP 连通性探测（手动接入条目的存活判定）。 */
function probeTcp(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolveP) => {
    const sock = connect({ host, port, timeout: timeoutMs });
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolveP(ok);
    };
    sock.once('connect', () => done(true));
    sock.once('error', () => done(false));
    sock.once('timeout', () => done(false));
    // 保险：connect 的 timeout 选项在 Windows 上未必触发，外部兜底。
    setTimeout(() => done(false), timeoutMs + 500).unref?.();
  });
}
