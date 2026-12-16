/** 顶层 AppConfig（W6：从 config-types.ts 拆出）。 */
import type { AutoRunConfig } from './auto-run';
import type { EnvironmentEntry, VmTemplateEntry } from './environment';
import type { IntelConfig } from './intel';
import type {
  BackgroundAgentPermissionMode,
  ModelAliases,
  ModelEntity,
  PermissionMode,
  ProviderVerifyStatus,
  ProxySettings,
} from './provider';

export interface AppConfig {

  // Default settings for new projects

  defaultProviderId?: string;

  /** 默认模型（设置-模型配置的「默认模型」选择器）：后台任务（蒸馏弧/定时任务/IM）
   *  在没有会话模型时的显式选择，与 defaultProviderId 配套使用。 */
  defaultModelId?: string;

  /** M4b — 聊天会话引擎:'pi'(自研 loop,src/server/loop)。M4c 起 SDK
   *  引擎已删除,此项仅为兼容保留:'sdk' 值被忽略(告警并回落 pi)。
   *  ZHISHI_LOOP_ENGINE 环境变量优先于此项。 */
  loopEngine?: 'sdk' | 'pi';

  defaultPermissionMode: PermissionMode;

  // Background-agent permission policy (issue #264). Controls what a

  // `run_in_background` sub-agent may do when it hits a tool the SDK can't

  // auto-resolve. 'inherit' (default) = background agents inherit only the

  // user's session "always allow" grants, ungranted tools are denied with a

  // clear message; 'fullAgency' = background lane is fully autonomous (every

  // non-interaction tool allowed). Omitted/undefined ⇒ treated as 'inherit'.

  backgroundAgentPermissionMode?: BackgroundAgentPermissionMode;

  // UI preferences

  theme: 'light' | 'dark' | 'system';

  /** UI 语言（i18n 架构 §1）：'system' = 跟随 OS locale（zh* → zh-CN，其余 → en-US）。
   *  缺省视同 'system'，老配置无此字段。Rust 侧为 owner（cmd_set_ui_language 写盘 +
   *  emit ui-language-changed），renderer 经 cmd_get_ui_language_state 读取。 */
  uiLanguage?: 'system' | 'zh-CN' | 'en-US';

  minimizeToTray: boolean;

  /** 对话输入框发送键偏好。缺省视同 'enter'（Enter 发送，Shift+Enter 换行）。

   *  'modEnter' 则 ⌘/Ctrl+Enter 发送、Enter 换行。统一作用于全部"和 AI 对话"的

   *  输入：主对话框 / AI 小助理 / 问题反馈（见 utils/chatSendKey.ts）。 */

  chatSendShortcut?: 'enter' | 'modEnter';

  showDevTools: boolean; // 显示开发者工具 (Logs/System Info)

  multiAgentRuntime?: boolean; // 多 Agent Runtime 模式（开发者，默认关闭）

  experimentalSplitView?: boolean; // 实验性：文件预览在右侧分屏而非弹窗

  /** 开发者：定期从 LiteLLM (GitHub) 拉取 model_prices_and_context_window.json，

   *  作为模型 contextLength/maxOutputTokens 的最低优先级兜底数据源。缺省视同 true。

   *  抓取在 Rust 侧（启动条件检查 + 24h interval，ETag/If-None-Match 增量）。 */

  liteLLMModelDataRefresh?: boolean;

  /** 开发者：fork 走 SDK 独立 `forkSession()` 急切分叉（SDK↔SDK uuid 重映射），

   *  而非旧的 forkFrom 懒分叉状态机。缺省视同 true（默认开）；关掉则回退旧路径。

   *  详见 specs/prd/prd_0.2.27_fork_standalone_migration.md。 */

  eagerFork?: boolean;

  /** 开发者：传给 Claude 智能体 SDK `settings.cleanupPeriodDays` 的本地 transcript 保留天数。

   *  缺省视同 365，最小 1。 */

  claudeTranscriptCleanupPeriodDays?: number;

  /** 记忆子系统（工作生命宪章第七章）。 */

  memory?: {

    /** 蒸馏弧（§4.2）：定期把原始工作史压成蒸馏认知（~/.zhishi/memory/distilled/）。

     *  `enabled` 缺省视同 true；置 false 后不再播种/执行蒸馏，已有蒸馏文件保留。 */

    distill?: {

      enabled?: boolean;

    };

  };

  /** 情报横切（1.1.2）：NVD + exploit-db 本地索引。存储见 ~/.zhishi/intel.db，
   *  更新走 `zhishi intel update`，检索经 loop 的 intel_search 工具。
   *  分级：minimal 只存核心字段按大小裁剪 / window 保留最近 N 年 /
   *  full 全量（maxSizeMb 兜底）。缺省 INTEL_DEFAULTS。 */

  intel?: IntelConfig;

  /** auto-run 无人值守循环（1.7.0）的运行参数。存储 config.json::autoRun，
   *  全部字段可缺省——resolveAutoRunConfig 合并 AUTORUN_DEFAULTS。 */

  autoRun?: AutoRunConfig;

  // General settings

  autoStart: boolean; // 开机启动

  /** PRD 0.2.16 全局唤起快捷键。缺省视同 enabled=true + 默认键。

   *  accelerator 形如 'CmdOrCtrl+Shift+M'（Tauri accelerator 语法）。 */

  globalSummonShortcut?: {

    enabled: boolean;

    accelerator: string;

  };

  // OS-level desktop notifications. When false, ALL notification trigger

  // points are suppressed at the Rust entry point (cron complete, task

  // complete, AI turn complete, permission request, ask-user-question,

  // plan-mode review). Renamed from `cronNotifications` in 0.2.14 — the

  // legacy name was misleading because only one of the six triggers is

  // cron-related; the toggle was decorative until 0.2.14 wired it up.

  osNotifications: boolean;

  notificationSound: boolean; // 通知提醒声音（OS 通知是否播放声音）

  // API Keys for providers (stored separately for security)

  providerApiKeys?: Record<string, string>;

  // Provider verification status (persisted after API key validation)

  // Key is provider ID (e.g., 'anthropic-api', 'deepseek')

  providerVerifyStatus?: Record<string, ProviderVerifyStatus>;



  // ===== Provider Custom Models =====

  // User-added custom models for preset providers (key = provider ID)

  // These are merged with preset models at runtime, allowing users to add models

  // while keeping preset definitions unchanged (updated with app releases)

  presetCustomModels?: Record<string, ModelEntity[]>;

  // Preset models explicitly removed by user (key = provider ID, value = model IDs)

  // App upgrades won't re-add these; new models NOT in this list appear automatically

  presetRemovedModels?: Record<string, string[]>;



  // ===== Provider Primary Model (user overrides) =====

  // Maps provider ID → user's preferred primary model (overrides preset primaryModel)

  providerPrimaryModels?: Record<string, string>;



  // ===== Provider Model Aliases (user overrides) =====

  // Maps provider ID → user-configured model alias overrides (merged with preset defaults)

  providerModelAliases?: Record<string, ModelAliases>;



  // ===== Provider Enablement / Ordering =====

  // Provider IDs in user-defined display/fallback order.

  providerOrder?: string[];

  // Provider IDs hidden from selectors and runtime resolution without deleting their settings.

  disabledProviderIds?: string[];




  // ===== Network Proxy (General) =====

  // HTTP/SOCKS5 proxy settings for external network requests

  proxySettings?: ProxySettings;



  // ===== Default Workspace =====

  // Path to the default workspace shown on Launcher

  defaultWorkspacePath?: string;



  // ===== Launcher Last-Used Settings =====

  // Persisted on send from Launcher, restored on next app launch

  // Note: workspace is NOT included — always uses defaultWorkspacePath

  launcherLastUsed?: {

    providerId?: string;

    model?: string;

    permissionMode?: PermissionMode;

  };



  // ===== Agent Configuration (v0.1.41) =====

  agents?: import('../types/agent').AgentConfig[];



  // ===== Customer Service Backend =====

  customerService?: {

    baseUrl: string;

    apiKey?: string;

    enabled?: boolean;

  };



  // ===== Named execution environments (安全研究员版 P1 E3) =====

  /** 具名环境清单（`zhishi env list/add/remove/open`）。缺省视同 []——
   *  老配置无此字段。凭据规则（D-T4）：只存 keyPath 引用，不存密码。 */

  environments?: EnvironmentEntry[];

  /** VM 模板清单（P2 V6 `zhishi env adopt` 的产出）：recipeId → 模板。
   *  env up 的 vmBase 解析顺序：--vm-base 旗标 > 本表（adopt 产出，已验
   *  证已供应）> 配方 frontmatter vm_base。凭据同样只存 keyPath 引用。 */

  vmTemplates?: Record<string, VmTemplateEntry>;



}
