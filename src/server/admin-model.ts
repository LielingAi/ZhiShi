/**
 * Model provider handlers（provider key/verify/add/remove/list）——从 admin-api 拆出。
 */
import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'path';
import {
  loadConfig,
  atomicModifyConfig,
  findProvider,
  getAllEffectiveProviders,
  isProviderDisabled,
  getProvidersDir,
  resolveKimiApiKey,
} from './utils/admin-config';
import { ensureDirSync } from './utils/fs-utils';
import type { ModelEntity } from '../shared/config-types';
import type { AdminAppConfig } from './utils/admin-config';

function isValidId(id: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(id);
}

type AdminResponse<T = unknown> = { success: boolean; error?: string; data?: T; hint?: string; recoveryHint?: unknown; [key: string]: unknown };

function saveCustomProviderFile(provider: Record<string, unknown>): void {
  const dir = getProvidersDir();
  ensureDirSync(dir);
  const filePath = resolve(dir, `${provider.id}.json`);
  writeFileSync(filePath, JSON.stringify(provider, null, 2), 'utf-8');
}

function deleteCustomProviderFile(id: string): boolean {
  const filePath = resolve(getProvidersDir(), `${id}.json`);
  if (!existsSync(filePath)) return false;
  unlinkSync(filePath);
  return true;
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
      serialToolCalls: p.serialToolCalls === true,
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

