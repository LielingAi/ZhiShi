/**
 * Sidecar-side admin config: provider / workspace resolution (W6: storage layer moved to ./config-store).
 * Re-exports ./config-store so existing imports from './utils/admin-config' keep working.
 */
import { readFileSync, existsSync, readdirSync } from 'fs';
import { resolve } from 'path';
import { getZhiShiDataDir } from './app-dirs';
import { applyProviderEnablementAndOrder, isProviderEnabled, PRESET_PROVIDERS } from '../../shared/config-types';
import {
  loadConfig,
  type AdminAppConfig,
} from './config-store';

export * from './config-store';

export function redactSecret(value: string): string {

  if (value.length <= 10) return '****';

  return value.slice(0, 4) + '****' + value.slice(-4);

}



/** Path to custom provider files directory */

export function getProvidersDir(): string {

  return resolve(getZhiShiDataDir(), 'providers');

}



/** Find a provider by ID: checks PRESET_PROVIDERS first, then custom files in ~/.zhishi/providers/ */

export function findProvider(id: string): Record<string, unknown> | null {

  // Check presets first (statically imported — see top of file).

  // Cast via `unknown` because Provider lacks a string index signature.

  const preset = (PRESET_PROVIDERS as unknown as Array<Record<string, unknown>>)?.find(

    (p: Record<string, unknown>) => p.id === id

  );

  if (preset) return preset;



  // Check custom providers

  try {

    const dir = getProvidersDir();

    const filePath = resolve(dir, `${id}.json`);

    if (existsSync(filePath)) {

      return JSON.parse(readFileSync(filePath, 'utf-8')) as Record<string, unknown>;

    }

  } catch { /* ignore */ }

  return null;

}



/** Load all custom provider files from ~/.zhishi/providers/ */

export function loadCustomProviderFiles(): Array<Record<string, unknown>> {

  try {

    const dir = getProvidersDir();

    if (!existsSync(dir)) return [];

    return readdirSync(dir)

      .filter(f => f.endsWith('.json'))

      .map(f => {

        try {

          return JSON.parse(readFileSync(resolve(dir, f), 'utf-8')) as Record<string, unknown>;

        } catch { return null; }

      })

      .filter((p): p is Record<string, unknown> => p !== null && !!p.id);

  } catch { return []; }

}



type ProviderRecord = Record<string, unknown> & { id: string; enabled?: unknown };



function hasProviderId(provider: Record<string, unknown>): provider is ProviderRecord {

  return typeof provider.id === 'string' && provider.id.length > 0;

}



/**
 * 按运行链路口径找 kimi 系可用 key（1.3.0 抽出共享——1.2.9 只在显示层
 * 修过、切换/解析两条路径仍精确匹配）：
 *   - id 含 kimi/moonshot；
 *   - 该 id 的 provider 定义非 openai 协议（moonshot preset 是 OpenAI
 *     端点，不进 kimi-coding 路径；无定义按 anthropic 缺省）。
 * 与 pi-provider 的 isKimiCodingProvider + resolveLoopModel 语义对齐。
 */
export function resolveKimiApiKey(config: AdminAppConfig): { providerId: string; apiKey: string } | null {
  const keys = (config.providerApiKeys ?? {}) as Record<string, string>;
  const providers = getAllEffectiveProviders(config);
  for (const [kid, k] of Object.entries(keys)) {
    if (!k || !k.trim()) continue;
    const lid = kid.toLowerCase();
    if (!lid.includes('kimi') && !lid.includes('moonshot')) continue;
    const def = providers.find((p) => String(p.id) === kid);
    const proto = def?.apiProtocol ? String(def.apiProtocol) : 'anthropic';
    if (proto === 'anthropic') return { providerId: kid, apiKey: k };
  }
  return null;
}

export function getAllEffectiveProviders(config?: AdminAppConfig): ProviderRecord[] {

  const c = config ?? loadConfig();

  const presetProviders = ((PRESET_PROVIDERS ?? []) as unknown as Array<Record<string, unknown>>)

    .filter(hasProviderId);

  const customProviders = loadCustomProviderFiles().filter(hasProviderId);

  return applyProviderEnablementAndOrder([...presetProviders, ...customProviders], c);

}



export function findEffectiveProvider(id: string, config?: AdminAppConfig): ProviderRecord | null {

  if (!id) return null;

  return getAllEffectiveProviders(config).find(provider => provider.id === id) ?? null;

}



export function isProviderDisabled(providerId: string, config?: AdminAppConfig): boolean {

  const provider = findEffectiveProvider(providerId, config);

  return !!provider && !isProviderEnabled(provider);

}



// ---------------------------------------------------------------------------

// Provider resolution (Sidecar self-resolve — eliminates dependency on providerEnvJson snapshots)

// ---------------------------------------------------------------------------



/** Provider environment for SDK subprocess (structural match with ProviderEnv in agent-session.ts) */

export interface ResolvedProviderEnv {

  baseUrl?: string;

  apiKey?: string;

  authType?: 'auth_token' | 'api_key' | 'both' | 'auth_token_clear_api_key';

  apiProtocol?: 'anthropic' | 'openai';

  maxOutputTokens?: number;

  maxOutputTokensParamName?: 'max_tokens' | 'max_completion_tokens' | 'max_output_tokens';

  upstreamFormat?: 'chat_completions' | 'responses';

  modelAliases?: { sonnet?: string; opus?: string; haiku?: string };

}



/**

 * Resolve provider environment from providerId by looking up the real provider definition

 * (preset or custom) and API key from config. Handles ALL providers including custom ones.

 *

 * Returns undefined if provider/key not found.

 */

export function resolveProviderEnv(

  providerId: string,

  config?: AdminAppConfig,

): ResolvedProviderEnv | undefined {

  if (!providerId) return undefined;



  const c = config ?? loadConfig();

  const provider = findEffectiveProvider(providerId, c);

  if (!provider) return undefined;

  if (!isProviderEnabled(provider)) return undefined;



  // Get API key from config. PRD 0.2.9 — also reject whitespace-only keys

  // (Codex review): a value like `"  "` is truthy and would silently be

  // sent to the upstream as the Authorization header, producing an opaque

  // 401 instead of an actionable "no API key" error.

  const apiKey = (c.providerApiKeys ?? {})[providerId];

  if (!apiKey || !apiKey.trim()) return undefined;



  // Extract provider config fields (same shape as frontend Chat.tsx builds)

  const providerConfig = (provider.config ?? {}) as Record<string, unknown>;

  const result: ResolvedProviderEnv = {

    baseUrl: providerConfig.baseUrl ? String(providerConfig.baseUrl) : undefined,

    apiKey,

    authType: (provider.authType as ResolvedProviderEnv['authType']) ?? 'both',

  };

  if (provider.apiProtocol) result.apiProtocol = provider.apiProtocol as ResolvedProviderEnv['apiProtocol'];

  if (provider.maxOutputTokens) result.maxOutputTokens = Number(provider.maxOutputTokens);

  if (provider.maxOutputTokensParamName) result.maxOutputTokensParamName = provider.maxOutputTokensParamName as ResolvedProviderEnv['maxOutputTokensParamName'];

  if (provider.upstreamFormat) result.upstreamFormat = provider.upstreamFormat as ResolvedProviderEnv['upstreamFormat'];



  // Model aliases: merge preset defaults with user overrides (from config.providerModelAliases)

  const presetAliases = (provider as Record<string, unknown>).modelAliases as Record<string, string> | undefined;

  const aliasOverrides = c.providerModelAliases as Record<string, Record<string, string>> | undefined;

  const userOverrides = aliasOverrides?.[providerId];

  const mergedAliases = presetAliases || userOverrides

    ? { ...presetAliases, ...userOverrides }

    : undefined;

  if (mergedAliases && (mergedAliases.sonnet || mergedAliases.opus || mergedAliases.haiku)) {

    result.modelAliases = {

      sonnet: mergedAliases.sonnet,

      opus: mergedAliases.opus,

      haiku: mergedAliases.haiku,

    };

  } else {

    // Fallback: no aliases configured — use provider's primaryModel or first model

    // so sub-agents don't send raw claude-* model names to third-party APIs.

    const primaryModel = (provider as Record<string, unknown>).primaryModel as string | undefined;

    const models = (provider as Record<string, unknown>).models as Array<{ model: string }> | undefined;

    const fallback = primaryModel || models?.[0]?.model;

    if (fallback) {

      result.modelAliases = { sonnet: fallback, opus: fallback, haiku: fallback };

    }

  }



  return result;

}



// ---------------------------------------------------------------------------

// Workspace config resolution (Sidecar self-resolve at startup)

// ---------------------------------------------------------------------------
