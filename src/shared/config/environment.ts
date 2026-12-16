/** 环境配置域类型（W6：从 config-types.ts 拆出）。 */
import type { ModelEntity, Provider } from './provider';

/** VM 模板条目（config.json::vmTemplates，P2 V6）。 */

export interface VmTemplateEntry {
  /** 模板 .vmx 绝对路径。 */
  vmx: string;
  /** guest 内 zhishi 运维用户。 */
  user: string;
  /** 私钥路径引用（D-T4）。 */
  keyPath: string;
  /** 干净现场快照名。 */
  snapshot: string;
  /** guest 密码外部引用(D-T4,如 env:ZHISHI_VM_PW)——断网隔离场景
   *  guest-exec 通道(vmrun 只认密码)的凭据来源。 */
  passwordRef?: string;
  createdAt: string;
}



/** 环境条目 kind：ssh=远程主机；docker=本地容器；vm=hypervisor 虚拟机；
 *  local=Windows 宿主机（1.7.8 内置条目，不经 add 流程登记——见
 *  registry.ts 的 builtinLocalEntry/listEnvironmentsWithBuiltin）。 */

export type EnvironmentKind = 'ssh' | 'docker' | 'vm' | 'local';



/** 具名环境条目（config.json::environments）。
 *
 *  - `ssh`：必填 host；可选 user / keyPath → `ssh [-i keyPath] [user@]host`
 *  - `docker`：必填 container → `docker exec -it <container> bash`
 *  - `vm`：必填 vmName（1.3.7「实例即环境」：条目 id 恒 = vmName）；
 *    可选 address / user / keyPath——有 address 时按 ssh
 *    接入，无 address 时 open 报错指向 guest-exec 通道（P2 B2 `zhishi env exec`）。
 *
 *  凭据规则（D-T4）：只存 keyPath（私钥路径引用），不存密码。 */

export interface EnvironmentEntry {

  id: string;

  kind: EnvironmentKind;

  name?: string;

  /** ssh：目标主机（必填）。 */

  host?: string;

  /** docker：容器名/id（必填）。 */

  container?: string;

  /** docker：/workspace 的宿主源目录（1.5.10——up/rebuild/reset 回写时落盘，
   *  详情模态展示「这个容器的 /workspace 是哪」；容器 label zhishi.workspace
   *  是运行态事实源，本字段是登记镜像）。 */

  workspace?: string;

  /** vm：hypervisor 内 VM 名（必填）。 */

  vmName?: string;

  /** vm：可达地址；缺省时 open 报错指向 guest-exec 通道（P2 B2）。 */

  address?: string;

  /** vm：.vmx 定位辅助（vmware 直连 VM 的 down/rm/ps/快照/回滚 解析锚；
   *  1.3.7「实例即环境」起不再决定 id 语义——id 恒为 VM 实例名 vmName；
   *  缺省时由 resolveVmxForEntry 回落 vmName→vmTemplates 探测）。 */

  vmx?: string;

  /** ssh / vm：SSH 端口；缺省 22（P2 B5：非标端口支持）。 */

  port?: number;

  user?: string;

  /** 私钥路径引用（D-T4：不存密码）。 */

  keyPath?: string;

  /** guest 密码的外部引用（D-T4：不存密码本体）——断网隔离 VM 的
   *  guest-exec 通道（vmrun 只认密码认证）用。v1 形态:`env:VAR_NAME`
   *  (从宿主环境变量现场取,不落盘)。wincred/1Password 引用形态待评估。 */

  passwordRef?: string;

  /** guest OS 家族（OS 抽象层，二进制/恶意软件域的 Windows 执行面）：
   *  linux=sh 包装（缺省，存量条目不写即此） / windows=powershell 包装。
   *  adopt 探测写入；手工登记（environment/add）可显式给。 */

  osFamily?: 'linux' | 'windows';

  /** 配方工具自检结果（env up 构建后跑一次；domain check 可刷新）。
   *  声明了但环境里没有的工具 = 能力清单与现场漂移的证据。 */

  toolCheck?: { ok: boolean; missing: string[]; checkedAt: string };

  /** 配方绑定：本环境出自哪个配方（up/adopt 写入；display 层查找时
   *  缺省回落到 id/vmName 同名配方——正门详情与能力清单段的展示源）。 */

  recipeId?: string;

  /** 多配方绑定集合（1.3.8 关联侧）：含主配方（recipeId 恒在集合内，不可
   *  单独移除）。绑定=展示/构建来源，**不进域裁决**（能力集合=推导唯一真相源，
   *  见 capabilityDomains）。缺省时等价 [recipeId]。消费面：能力清单段工具
   *  并集与漂移报告覆盖集合、GUI 环境详情模态的绑定管理。 */

  recipeIds?: string[];

  /** 能力域集合（1.3.7 场景 3，B 方案纯系统推导）：配方绑定域 ∪ 工具探测域
   *  （环境里实际装了哪些已知工具 → 工具→配方→域反推）。服务端派生字段，
   *  非用户编辑；探测失败时不写（保 baseline 行为），绝不落空集合。
   *
   *  1.4.3 概念归位：本字段是**工具面标签**（这台环境能干什么），不是研究域
   *  裁决依据——研究域只由任务内容判定（resolveSessionDomain 内容信号）。
   *  消费面：能力清单段工具并集展示（filterKinds）+ resolveSessionResearchDomain
   *  弱先验基线（[0]）+ GUI 能力徽章；不参与裁决空间收窄（集合外不切已移除）。 */

  capabilityDomains?: string[];

  /** capabilityDomains 的推导时间（ISO 时间戳，server 侧探测完成时盖章）。 */

  capabilityDerivedAt?: string;

  /** 能力探测的 MISS 清单（1.4.9：探测面中声明了但环境里没有的工具，
   *  全集落盘——展示侧按「集合内配方工具并集」过滤）。与 capabilityDomains
   *  同次探测产出、同探测时间戳；探测失败时不写（保留旧值）。此前 MISS
   *  只在 env up 的 toolCheck 里落盘，adopt 环境永远看不到缺失——模型把
   *  配方声明当在场证据（1.4.8 实机事故）。 */

  capabilityMissing?: string[];

  /** 已登记待装工具（1.5.7）：配方 firstRunTools 声明「首跑安装」、探测
   *  未命中的工具——容器首跑钩子（/opt/zhishi/first-run.sh）正在后台装。
   *  pending 工具不进 missing 双计数（capabilityMissing 与
   *  capabilityMissingInScope 都会减去）；重推/setup 闭环探测命中时摘除
   *  （空则删字段）。与 capabilityMissing 同一纪律：探测失败不动本字段。 */

  capabilityPending?: string[];

  /** 本机工具链探测结果（1.7.8，仅 kind='local' 条目）：vswhere MSVC /
   *  clang / cdb / WinDbg / python / git / WSL / _NT_SYMBOL_PATH 的 OK/MISS
   *  清单（capability-derive 的批量探测协议）。宿主条目是内置虚拟条目、
   *  平时不落 config——本字段随首次探测刷新物化进 config.json（此后 list
   *  用落盘副本）。普通条目不写本字段。 */

  localToolchain?: { present: string[]; missing: string[]; checkedAt: string };

  /** ISO 时间戳，server 侧写入时盖章。 */

  createdAt: string;

}



// Preset providers with ModelEntity structure

/** Anthropic 官方预设模型（订阅和 API 共用）

 *  contextLength / maxOutputTokens：来源 LiteLLM model_prices_and_context_window.json (2026-04)

 *  inputModalities：来源 OpenRouter `architecture.input_modalities` (2026-04 验证)

 *  Sonnet/Opus 4.x 系列支持 1M 上下文（带 [1m] suffix / context-1m beta header 时启用） */

const ANTHROPIC_MODELS: ModelEntity[] = [

  // contextLength: Anthropic Sonnet 4.6 wire-default is 200K. The 1M tier requires

  // the `context-1m-2025-08-07` beta header AND either Tier-4 API spend OR a paid

  // "extra usage" toggle on subscription plans. Defaulting to 1M here forced the

  // SDK's `[1m]` 1M code path for everyone, and subscription users hit

  // `Extra usage is required for 1M context · enable extra usage at

  // claude.ai/settings/usage, or use --model to switch to standard context`

  // on every turn (reproduced 2026-05-07). Opus 4.x stays at 1M because

  // Anthropic enables 1M-by-default on Opus subscription tiers.

  { model: 'claude-sonnet-4-6', modelName: 'Claude Sonnet 4.6', modelSeries: 'claude', contextLength: 200_000, maxOutputTokens: 64_000, inputModalities: ['text', 'image'] },

  { model: 'claude-opus-4-8', modelName: 'Claude Opus 4.8', modelSeries: 'claude', contextLength: 1_000_000, maxOutputTokens: 128_000, inputModalities: ['text', 'image'] },

  { model: 'claude-opus-4-7', modelName: 'Claude Opus 4.7', modelSeries: 'claude', contextLength: 1_000_000, maxOutputTokens: 128_000, inputModalities: ['text', 'image'] },

  { model: 'claude-opus-4-6', modelName: 'Claude Opus 4.6', modelSeries: 'claude', contextLength: 1_000_000, maxOutputTokens: 128_000, inputModalities: ['text', 'image'] },

  { model: 'claude-haiku-4-5', modelName: 'Claude Haiku 4.5', modelSeries: 'claude', contextLength: 200_000, maxOutputTokens: 64_000, inputModalities: ['text', 'image'] },

];



/** Anthropic 官方默认别名（对齐 SDK 0.3.158 内置默认：opus48/sonnet46/haiku45）。

 *  显式 pin 可避免未来 SDK 默认变动时用户体验突变。 */

const ANTHROPIC_ALIASES = {

  sonnet: 'claude-sonnet-4-6',

  opus: 'claude-opus-4-8',

  haiku: 'claude-haiku-4-5',

} as const;



export const PRESET_PROVIDERS: Provider[] = [

  {

    id: 'anthropic-api',

    name: 'Anthropic (API)',

    vendor: 'Anthropic',

    cloudProvider: '官方',

    type: 'api',

    primaryModel: 'claude-sonnet-4-6',

    isBuiltin: true,

    authType: 'both',

    // set-key 后自动拉模型目录（anthropic 官方 GET /v1/models——2026-09-29
    // 实测 401=端点存在；响应 {data:[{id, display_name}]}，解析形状兼容）——
    // 此前无 modelListUrl 且 apiProtocol 非 'openai'，discoverProviderModels
    // 直接跳过，只能吃内置写死目录。
    modelListUrl: 'https://api.anthropic.com/v1/models',

    config: {

      baseUrl: 'https://api.anthropic.com',

    },

    modelAliases: { ...ANTHROPIC_ALIASES },

    models: ANTHROPIC_MODELS,

  },

  {

    id: 'deepseek',

    name: 'DeepSeek',

    vendor: 'DeepSeek',

    cloudProvider: '模型官方',

    type: 'api',

    primaryModel: 'deepseek-v4-pro',

    isBuiltin: true,

    authType: 'auth_token',

    websiteUrl: 'https://platform.deepseek.com',

    modelListUrl: 'https://api.deepseek.com/v1/models',

    config: {

      baseUrl: 'https://api.deepseek.com/anthropic',

      timeout: 600000,

      disableNonessential: true,

    },

    modelAliases: { sonnet: 'deepseek-v4-pro', opus: 'deepseek-v4-pro', haiku: 'deepseek-v4-flash' },

    models: [

      // DeepSeek V4 系纯文本；视觉能力在独立的 DeepSeek-VL2 / Janus 模型族。

      // deepseek-chat / deepseek-reasoner 已退化为 v4-flash 的别名且 2026-07-24 硬下线，故移除。

      { model: 'deepseek-v4-pro', modelName: 'DeepSeek V4 Pro', modelSeries: 'deepseek', contextLength: 1_000_000, maxOutputTokens: 384_000, inputModalities: ['text'] },

      // V4.1 Flash（2026-09-10 发布）——官方现行 ID 就是 deepseek-flash
      // （端点 /v1/models 实测返回；官方文档：1M 上下文、384K 输出、原生
      // 多模态）。旧 deepseek-v4-flash 已退役并路由到本模型。

      { model: 'deepseek-flash', modelName: 'DeepSeek V4.1 Flash', modelSeries: 'deepseek', contextLength: 1_000_000, maxOutputTokens: 384_000, inputModalities: ['text', 'image'] },

      { model: 'deepseek-v4-flash', modelName: 'DeepSeek V4 Flash', modelSeries: 'deepseek', contextLength: 1_000_000, maxOutputTokens: 384_000, inputModalities: ['text'] },

    ],

  },

  // ===== 多模型接入（M4d）—— OpenAI 格式内置供应商 =====
  // 共同点：apiProtocol 'openai' → pi 原生走 openai-completions（model.api 显式选择，
  // 非 baseUrl 探测）；authType 'auth_token' → Authorization: Bearer；
  // modelListUrl = {baseUrl}/models，set-key 后自动拉取目录并入 presetCustomModels。

  {
    id: 'openai',

    name: 'OpenAI',

    vendor: 'OpenAI',

    cloudProvider: '模型官方',

    type: 'api',

    primaryModel: 'gpt-5.4',

    isBuiltin: true,

    authType: 'auth_token',

    apiProtocol: 'openai',

    websiteUrl: 'https://platform.openai.com',

    modelListUrl: 'https://api.openai.com/v1/models',

    config: {

      baseUrl: 'https://api.openai.com/v1',

      timeout: 600000,

    },

    modelAliases: { sonnet: 'gpt-5.4', opus: 'gpt-5.4', haiku: 'gpt-5.4-mini' },

    models: [

      // GPT-5 系多模态（text+image）；上下文 400K / 输出 128K 为 5.x 通用口径。

      { model: 'gpt-5.4', modelName: 'GPT-5.4', modelSeries: 'gpt', contextLength: 400_000, maxOutputTokens: 128_000, inputModalities: ['text', 'image'] },

      { model: 'gpt-5.4-mini', modelName: 'GPT-5.4 mini', modelSeries: 'gpt', contextLength: 400_000, maxOutputTokens: 128_000, inputModalities: ['text', 'image'] },

      { model: 'gpt-5.4-nano', modelName: 'GPT-5.4 nano', modelSeries: 'gpt', contextLength: 400_000, maxOutputTokens: 128_000, inputModalities: ['text', 'image'] },

    ],

  },

  {
    id: 'moonshot',

    name: 'Kimi (Moonshot)',

    vendor: 'Moonshot AI',

    cloudProvider: '模型官方',

    type: 'api',

    primaryModel: 'kimi-k2-0905-preview',

    isBuiltin: true,

    authType: 'auth_token',

    apiProtocol: 'openai',

    websiteUrl: 'https://platform.moonshot.cn',

    modelListUrl: 'https://api.moonshot.cn/v1/models',

    config: {

      baseUrl: 'https://api.moonshot.cn/v1',

      timeout: 600000,

    },

    modelAliases: { sonnet: 'kimi-k2-0905-preview', opus: 'kimi-k2-0905-preview', haiku: 'kimi-k2-turbo-preview' },

    models: [

      // K2 系纯文本；注意与 pi 内置 kimiCodingProvider（api.kimi.com/coding，anthropic 协议）
      // 区分：本预设走 api.moonshot.cn 的 OpenAI 兼容端点，pi-provider 按 apiProtocol 分流。

      { model: 'kimi-k2-0905-preview', modelName: 'Kimi K2 (0905)', modelSeries: 'kimi', contextLength: 256_000, maxOutputTokens: 32_768, inputModalities: ['text'] },

      { model: 'kimi-k2-0711-preview', modelName: 'Kimi K2 (0711)', modelSeries: 'kimi', contextLength: 256_000, maxOutputTokens: 32_768, inputModalities: ['text'] },

      { model: 'kimi-k2-turbo-preview', modelName: 'Kimi K2 Turbo', modelSeries: 'kimi', contextLength: 256_000, maxOutputTokens: 32_768, inputModalities: ['text'] },

    ],

  },

  {
    id: 'kimi',

    name: 'Kimi Code（官方）',

    vendor: 'Moonshot AI',

    cloudProvider: '模型官方',

    type: 'api',

    primaryModel: 'k3',

    isBuiltin: true,

    authType: 'auth_token',

    apiProtocol: 'anthropic',

    // set-key 后自动拉模型目录（2026-09-29 实测：401=端点存在；配置 key 返回
    // {data:[{id}]}×4，与内置目录一致）——此前 apiProtocol='anthropic' 且无
    // modelListUrl，discoverProviderModels 直接跳过，模型 ID 只能手填。
    modelListUrl: 'https://api.kimi.com/coding/v1/models',

    websiteUrl: 'https://www.kimi.com/coding',

    config: {

      baseUrl: 'https://api.kimi.com/coding',

      timeout: 600000,

    },

    models: [

      // 1.5.6：kimi 内置合成条目收编为标准 preset（原合成逻辑见 git 历史
      // admin-api kimiBuiltinProviderEntry——为测试闭环而生，display/verify/
      // runtime 三条链路各打补丁,不如一个 preset 统一）。模型目录镜像 pi-ai
      // 内置 kimi-coding 目录（运行链路 buildLoopModel 用 kimiCodingProvider()
      // .getModels()）——本表服务显示/verify,目录漂移可接受。

      { model: 'k3', modelName: 'Kimi K3', modelSeries: 'kimi', contextLength: 1_048_576, maxOutputTokens: 131_072, inputModalities: ['text', 'image'] },

      { model: 'k3-256k', modelName: 'Kimi K3-256K', modelSeries: 'kimi', contextLength: 262_144, maxOutputTokens: 131_072, inputModalities: ['text', 'image'] },

      { model: 'kimi-for-coding', modelName: 'K2.8 Preview', modelSeries: 'kimi', contextLength: 262_144, maxOutputTokens: 32_768, inputModalities: ['text', 'image'] },

      { model: 'kimi-for-coding-highspeed', modelName: 'K2.7 Code Highspeed', modelSeries: 'kimi', contextLength: 262_144, maxOutputTokens: 32_768, inputModalities: ['text', 'image'] },

    ],

  },

  {
    id: 'dashscope',

    name: '通义千问 (DashScope)',

    vendor: '阿里云',

    cloudProvider: '云服务商',

    type: 'api',

    primaryModel: 'qwen3.5-max',

    isBuiltin: true,

    authType: 'auth_token',

    apiProtocol: 'openai',

    websiteUrl: 'https://bailian.console.aliyun.com',

    modelListUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/models',

    config: {

      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',

      timeout: 600000,

    },

    modelAliases: { sonnet: 'qwen3.5-max', opus: 'qwen3.5-max', haiku: 'qwen3.5-turbo' },

    models: [

      { model: 'qwen3.5-max', modelName: 'Qwen3.5 Max', modelSeries: 'qwen', contextLength: 256_000, maxOutputTokens: 64_000, inputModalities: ['text', 'image'] },

      { model: 'qwen3.5-plus', modelName: 'Qwen3.5 Plus', modelSeries: 'qwen', contextLength: 256_000, maxOutputTokens: 64_000, inputModalities: ['text', 'image'] },

      { model: 'qwen3.5-turbo', modelName: 'Qwen3.5 Turbo', modelSeries: 'qwen', contextLength: 256_000, maxOutputTokens: 64_000, inputModalities: ['text', 'image'] },

    ],

  },

  {
    id: 'zhipu',

    name: '智谱 GLM',

    vendor: '智谱 AI',

    cloudProvider: '模型官方',

    type: 'api',

    primaryModel: 'glm-5',

    isBuiltin: true,

    authType: 'auth_token',

    apiProtocol: 'openai',

    websiteUrl: 'https://open.bigmodel.cn',

    // baseUrl 以 /v4 结尾（非 /v1 约定），显式声明模型列表端点。

    modelListUrl: 'https://open.bigmodel.cn/api/paas/v4/models',

    config: {

      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',

      timeout: 600000,

    },

    modelAliases: { sonnet: 'glm-5', opus: 'glm-5', haiku: 'glm-5-air' },

    models: [

      // 1.2.7：GLM-5 系窗口口径按 1M 对齐（GLM-5.2/5.3 官方文档 1M；
      // 聚合站对 5.0/5.1 有 200K 分歧——偏高方向的误差由溢出兜底
      // （isContextOverflow → 强制压缩重试）接住，偏低方向是窗口浪费）。

      { model: 'glm-5', modelName: 'GLM-5', modelSeries: 'glm', contextLength: 1_000_000, maxOutputTokens: 96_000, inputModalities: ['text', 'image'] },

      { model: 'glm-5-air', modelName: 'GLM-5 Air', modelSeries: 'glm', contextLength: 1_000_000, maxOutputTokens: 96_000, inputModalities: ['text', 'image'] },

      { model: 'glm-5-flash', modelName: 'GLM-5 Flash', modelSeries: 'glm', contextLength: 1_000_000, maxOutputTokens: 96_000, inputModalities: ['text', 'image'] },

      // 1.6.18：GLM-5.3 系（2026-09 官方文档：1M 上下文；5.3-flash 原生多模态
      // 128K 输出、思考恒开 thinking.type=enabled）——实机反馈：切换报
      //「供应商 zhipu 无模型: glm-5.3-flash」（预置目录静态滞后的代价）。

      { model: 'glm-5.3', modelName: 'GLM-5.3', modelSeries: 'glm', contextLength: 1_000_000, maxOutputTokens: 96_000, inputModalities: ['text', 'image'] },

      { model: 'glm-5.3-flash', modelName: 'GLM-5.3 Flash', modelSeries: 'glm', contextLength: 1_000_000, maxOutputTokens: 128_000, inputModalities: ['text', 'image'] },

    ],

  },

  {
    id: 'siliconflow',

    name: '硅基流动 SiliconFlow',

    vendor: 'SiliconFlow',

    cloudProvider: '云服务商',

    type: 'api',

    primaryModel: 'deepseek-ai/DeepSeek-V4-Pro',

    isBuiltin: true,

    authType: 'auth_token',

    apiProtocol: 'openai',

    websiteUrl: 'https://siliconflow.cn',

    modelListUrl: 'https://api.siliconflow.cn/v1/models',

    config: {

      baseUrl: 'https://api.siliconflow.cn/v1',

      timeout: 600000,

    },

    modelAliases: { sonnet: 'deepseek-ai/DeepSeek-V4-Pro', opus: 'deepseek-ai/DeepSeek-V4-Pro', haiku: 'Qwen/Qwen3.5-Turbo' },

    models: [

      // 聚合平台：org/Model 命名空间；haiku 档由 Qwen Turbo 承担。

      { model: 'deepseek-ai/DeepSeek-V4-Pro', modelName: 'DeepSeek V4 Pro', modelSeries: 'deepseek', contextLength: 1_000_000, maxOutputTokens: 384_000, inputModalities: ['text'] },

      { model: 'deepseek-ai/DeepSeek-V4-Flash', modelName: 'DeepSeek V4 Flash', modelSeries: 'deepseek', contextLength: 1_000_000, maxOutputTokens: 384_000, inputModalities: ['text'] },

      { model: 'Qwen/Qwen3.5-Max', modelName: 'Qwen3.5 Max', modelSeries: 'qwen', contextLength: 256_000, maxOutputTokens: 64_000, inputModalities: ['text', 'image'] },

      { model: 'Qwen/Qwen3.5-Turbo', modelName: 'Qwen3.5 Turbo', modelSeries: 'qwen', contextLength: 256_000, maxOutputTokens: 64_000, inputModalities: ['text', 'image'] },

    ],

  },

];
