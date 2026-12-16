/** provider / model / permission 配置域类型（W6：从 config-types.ts 拆出）。 */

// Provider and permission configuration types



/**

 * Permission mode for agent behavior（1.5.4 起撤除 'plan'——无拦截实现，见 B7 决策）

 */

export type PermissionMode = 'auto' | 'fullAgency';



/**

 * Background-agent permission policy (issue #264).

 * - 'inherit'    — background (run_in_background) sub-agents inherit only the

 *                  user's session "always allow" grants; ungranted tools denied.

 * - 'fullAgency' — background lane fully autonomous (non-interaction tools allowed).

 * See src/server/utils/background-agent-permission.ts for the decision core.

 */

export type BackgroundAgentPermissionMode = 'inherit' | 'fullAgency';



/**

 * Model entity representing a single model configuration

 */

export interface ModelEntity {

  // === 核心字段（必填）===

  model: string;         // API 代码，如 "claude-sonnet-4-6"

  modelName: string;     // 显示名称，如 "Claude Sonnet 4.6"

  modelSeries: string;   // 品牌系列，如 "claude" | "deepseek" | "zhipu"



  // === 元数据字段（可选，API 发现时填充）===

  contextLength?: number;       // 上下文窗口（token 数）

  maxOutputTokens?: number;     // 最大输出 token 数

  inputModalities?: string[];   // 输入模态 ["text", "image", "video"]

  outputModalities?: string[];  // 输出模态 ["text"]



  // === 来源标记 ===

  source?: 'preset' | 'discovered' | 'manual';

}



/**

 * Model alias mapping for non-Anthropic providers.

 * Maps SDK model aliases (sonnet/opus/haiku) to provider-specific model IDs.

 * When Claude Agent SDK sub-agents use hardcoded model aliases like "haiku",

 * the bridge translates them to the actual provider model via this mapping.

 */

export interface ModelAliases {

  sonnet?: string;  // e.g., 'deepseek-chat'

  opus?: string;    // e.g., 'deepseek-reasoner'

  haiku?: string;   // e.g., 'deepseek-chat'

}



export interface ProviderOrderSettings {

  providerOrder?: string[];

  disabledProviderIds?: string[];

}



type ProviderOrderable = {

  id: string;

  enabled?: unknown;

};



export function normalizeProviderOrder(providerIds: string[], providerOrder?: string[]): string[] {

  const known = new Set(providerIds);

  const seen = new Set<string>();

  const ordered: string[] = [];



  for (const id of providerOrder ?? []) {

    if (!known.has(id) || seen.has(id)) continue;

    seen.add(id);

    ordered.push(id);

  }



  for (const id of providerIds) {

    if (seen.has(id)) continue;

    seen.add(id);

    ordered.push(id);

  }



  return ordered;

}



export function normalizeDisabledProviderIds(providerIds: string[], disabledProviderIds?: string[]): string[] {

  const known = new Set(providerIds);

  const seen = new Set<string>();

  const disabled: string[] = [];



  for (const id of disabledProviderIds ?? []) {

    if (!known.has(id) || seen.has(id)) continue;

    seen.add(id);

    disabled.push(id);

  }



  return disabled;

}



export function applyProviderEnablementAndOrder<T extends ProviderOrderable>(

  providers: T[],

  settings?: ProviderOrderSettings,

): T[] {

  const byId = new Map(providers.map(provider => [provider.id, provider] as const));

  const orderedIds = normalizeProviderOrder(providers.map(provider => provider.id), settings?.providerOrder);

  const disabled = new Set(normalizeDisabledProviderIds(orderedIds, settings?.disabledProviderIds));



  return orderedIds

    .map(id => {

      const provider = byId.get(id);

      if (!provider) return undefined;

      const nextEnabled = !disabled.has(id);

      if (provider.enabled === nextEnabled || (nextEnabled && provider.enabled === undefined)) {

        return provider;

      }

      return { ...provider, enabled: nextEnabled };

    })

    .filter((provider): provider is T => Boolean(provider));

}



export function isProviderEnabled(provider: { enabled?: unknown } | null | undefined): boolean {

  return provider?.enabled !== false;

}



/**

 * Authentication type for API providers

 * - 'auth_token': Only set ANTHROPIC_AUTH_TOKEN

 * - 'api_key': Only set ANTHROPIC_API_KEY

 * - 'both': Set both ANTHROPIC_AUTH_TOKEN and ANTHROPIC_API_KEY (default for backward compatibility)

 * - 'auth_token_clear_api_key': Set AUTH_TOKEN and explicitly clear API_KEY (required by OpenRouter)

 */

export type ProviderAuthType = 'auth_token' | 'api_key' | 'both' | 'auth_token_clear_api_key';



/**

 * API protocol type for provider communication

 * - 'anthropic': Native Anthropic Messages API (default)

 * - 'openai': OpenAI Chat Completions / Responses API（pi 原生直连，无 bridge 回环）

 */

export type ApiProtocol = 'anthropic' | 'openai';



/**

 * Service provider configuration

 */

export interface Provider {

  id: string;

  name: string;

  vendor: string;           // 厂商名: 'Anthropic', 'DeepSeek', etc.

  cloudProvider: string;    // 云服务商: '模型官方', '云服务商', etc.

  type: 'api';

  primaryModel: string;     // 默认模型 API 代码

  isBuiltin: boolean;

  enabled?: boolean;        // Runtime-derived: false when globally disabled by the user



  // API 配置

  config: {

    baseUrl?: string;            // ANTHROPIC_BASE_URL

    timeout?: number;            // API_TIMEOUT_MS

    disableNonessential?: boolean; // CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC

  };



  // 认证方式 (默认 'both' 以保持向后兼容)

  authType?: ProviderAuthType;



  // API 协议 (默认 'anthropic')

  apiProtocol?: ApiProtocol;



  // 上游 API 格式（仅 apiProtocol === 'openai' 时生效）

  // 'chat_completions' (默认): OpenAI Chat Completions API

  // 'responses': OpenAI Responses API

  upstreamFormat?: 'chat_completions' | 'responses';



  // 最大输出 token 数限制（仅 apiProtocol === 'openai' 时生效）

  // 有值时 Bridge 向上游注入此 token limit；空/undefined = 不发送

  maxOutputTokens?: number;

  // 上游 API 的 token limit 参数名（仅 apiProtocol === 'openai' 时生效）

  // 'max_tokens' (默认，兼容大多数 provider)

  // 'max_completion_tokens' (OpenAI o1/o3/GPT-5、vLLM、OpenRouter)

  // 'max_output_tokens' (OpenAI Responses API)

  maxOutputTokensParamName?: 'max_tokens' | 'max_completion_tokens' | 'max_output_tokens';



  // 串行工具调用（仅 apiProtocol === 'openai' 时生效）

  // 部分聚合网关把 OpenAI 请求转成 Anthropic 上游时，对「一条 assistant 里并发
  // 多个 tool_call」只配对第一个 tool_result，其余报
  // `tool_use ids were found without tool_result blocks`（实测 freebuf-tapi：
  // 同一请求 8 次里有 1~2 次 400；把并行调用拆成串行消息反而更糟）。
  // 开启后系统提示追加「一次只调一个工具」的硬规则，从源头掐掉并发
  // （实测并发率 2/6 → 0/6），不动消息结构。

  serialToolCalls?: boolean;



  // 官网链接 (用于"去官网"入口)

  websiteUrl?: string;



  // 模型发现端点 URL（可选覆盖）

  // 默认推导：apiProtocol === 'openai' 且 baseUrl 以 /v1 结尾 → GET {baseUrl}/models
  // （OpenAI 格式端点自带版本前缀）；否则 → GET {baseUrl}/v1/models（anthropic 主机式 baseUrl）
  // 非标准路径（如 /api/paas/v4）显式声明本字段；deepseek 的 anthropic 兼容路径
  // 不支持 /v1/models，也经此字段指向其 OpenAI 路径

  modelListUrl?: string;



  // 模型列表 - 使用新的 ModelEntity 结构

  models: ModelEntity[];



  // SDK 模型别名映射（非 Anthropic provider 的子 Agent 模型重定向）

  // SDK 内置子 Agent (如 Explore) 会硬编码 model: "haiku"，通过此映射转为实际模型

  modelAliases?: ModelAliases;



  // 用户输入的 API Key (运行时填充，不持久化到 provider 定义)

  apiKey?: string;

}



/**

 * Project/workspace configuration

 */

export interface Project {

  id: string;

  name: string;

  path: string;

  lastOpened?: string;

  // Project-specific settings (null means use default)

  providerId: string | null;

  permissionMode: PermissionMode | null;

  model?: string | null;

  // Custom permission rules for 'custom' mode

  customPermissions?: {

    allow: string[];

    deny: string[];

  };

  /** Internal projects (e.g. ~/.zhishi diagnostic workspace) hidden from Launcher */

  internal?: boolean;

  /** Custom emoji icon for display, defaults to FolderOpen if absent */

  icon?: string;

  /** Custom display name, defaults to folder name extracted from path */

  displayName?: string;

  /** Whether this workspace has been upgraded to an Agent (v0.1.41) */

  isAgent?: boolean;

  /** Associated Agent ID when isAgent=true (v0.1.41) */

  agentId?: string;

  /** Source template ID used when this workspace was created from a template. */

  templateId?: string;

  /** Template source. Built-in templates can carry product-level Agent defaults. */

  templateSource?: 'builtin' | 'user';

}







/**

 * Provider verification status (with expiry support)

 */

export interface ProviderVerifyStatus {

  status: 'valid' | 'invalid';

  verifiedAt: string; // ISO timestamp

  accountEmail?: string; // Optional account identifier for cache invalidation

}



/**

 * Network proxy protocol type

 */

export type ProxyProtocol = 'http' | 'socks5';



/**

 * Network proxy settings (General settings)

 */

export interface ProxySettings {

  enabled: boolean;

  protocol: ProxyProtocol;

  host: string;

  port: number;

}
