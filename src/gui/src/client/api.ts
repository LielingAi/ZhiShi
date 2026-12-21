/**
 * 类型化 API 封装（1.3.0 GUI MVP）。
 *
 * 服务端契约逐字段对齐（读 src/server/index.ts / admin-api.ts 核实）：
 *   - /chat/send    POST { text, images?, permissionMode?, model?, providerEnv?, refs? }
 *                   → { success, queued?, queueId?, isInFlight?, steering? }
 *   - /chat/stop    POST {} → { success, alreadyStopped? }
 *   - /chat/model   POST { model, providerId } → { success, providerId, model }
 *   - /api/admin/environment/list     → { success, data: { environments } }
 *   - /api/admin/environment/ps       → { success, data: { instances } }
 *   - /api/admin/environment/discover → { success, data: { docker, vm, images } }
 *     （1.5.10：images = zhishi-env-* 镜像发现条目，driver 'docker-image'）
 *   - /api/admin/environment/recipes  → { success, data: { root, recipes } }
 *   - /api/admin/environment/select   POST { workspace, selection } → { success, data? }
 *   - /api/admin/environment/add      POST EnvironmentEntryInput → { success }
 *   - /api/admin/model/list           → { success, data: [{ id, name, …, models }] }
 */

import type { GuiSidecarClient } from './sse-client';
import type { SendBody } from '../model/send';
import type { ArchiveSnapshot } from '../model/archive';
import { normalizeLoopTranscript } from '../model/tasks';

// ---------------------------------------------------------------------------
// 形状（与 server 侧契约一致的最小声明）
// ---------------------------------------------------------------------------

export interface EnvEntry {
  id: string;
  kind: 'ssh' | 'docker' | 'vm' | 'local';
  name?: string;
  host?: string;
  container?: string;
  vmName?: string;
  vmx?: string;
  osFamily?: 'linux' | 'windows';
  recipeId?: string;
  /** 多配方绑定集合（1.3.8 关联侧，含主配方；缺省等价 [recipeId]）。 */
  recipeIds?: string[];
  address?: string;
  user?: string;
  keyPath?: string;
  passwordRef?: string;
  port?: number;
  /** 配方工具自检（environment/up 回写，缺 self-check 的条目无此项）。 */
  toolCheck?: { ok: boolean; missing: string[]; checkedAt: string };
  /** 能力域集合（1.3.7 场景 3，服务端现场推导：配方绑定域 ∪ 工具探测域）。
   *  探测失败/未推导过的存量条目无此字段——缺省即「未推导」，不是空集合。 */
  capabilityDomains?: string[];
  /** capabilityDomains 的推导时间（ISO）。 */
  capabilityDerivedAt?: string;
  /** 1.5.7：待装工具清单（首跑自动安装进行中；不计入 toolCheck/capabilityTools 的 missing）。 */
  capabilityPending?: string[];
  /** docker 条目的 /workspace 宿主源目录（1.5.10——详情模态展示用）。 */
  workspace?: string;
}

export interface PsInstance {
  id: string;
  name?: string;
  status?: string;
  driver?: string;
}

export interface DiscoveredDocker {
  id: string;
  name?: string;
  status?: string;
}

export interface DiscoveredVm {
  driver: 'vmware' | 'hyperv' | 'vbox';
  id: string;
  name?: string;
  state?: string;
  osFamily?: 'linux' | 'windows';
  /** 1.3.5：vmware 的 vmx 绝对路径（登记 payload 用）。 */
  vmx?: string;
}

/** 1.5.10：zhishi-env-* 镜像发现条目（environment/discover 第三键 images）。 */
export interface DiscoveredDockerImage {
  driver: 'docker-image';
  /** 镜像全名 zhishi-env-<recipe>:<tag>（唯一键）。 */
  id: string;
  name?: string;
  image?: string;
  /** 从仓库名反解的配方 id（zhishi-env-<recipeId> → recipeId）。 */
  recipeId?: string;
}

export interface Recipe {
  id: string;
  name: string;
  description?: string;
  base?: string;
  tools: string[];
  /** 1.3.7：vm 配方的 guest SSH 缺省用户（frontmatter vm_user；向导预填用）。 */
  vmUser?: string;
  /** 1.3.8 ③b：SKILL.md 正文打法摘要（server recipes 端点透传，向导折叠展示）。 */
  workflowSummary?: string;
}

export interface ModelEntity {
  model: string;
  modelName?: string;
  modelSeries?: string;
  contextLength?: number;
}

export interface ModelProvider {
  id: string;
  name?: string;
  vendor?: string;
  protocol?: string;
  enabled?: boolean;
  hasApiKey?: boolean;
  status?: string;
  primaryModel?: string;
  /** 内置供应商不可删（1.4.10 自定义供应商删除入口的判定依据）。 */
  isBuiltin?: boolean;
  /** 2.2.9：OpenAI 兼容网关串行工具调用（聚合网关拒并发 tool_call）。 */
  serialToolCalls?: boolean;
  models: ModelEntity[];
}

export type EnvSelection =
  | { kind: 'env'; id: string }
  | { kind: 'recipe'; name: string; instanceId: string }
  | { kind: 'host' };

export interface SendResult {
  success: boolean;
  error?: string;
  queued?: boolean;
  queueId?: string;
  isInFlight?: boolean;
  steering?: boolean;
}

// ---------------------------------------------------------------------------
// 封装
// ---------------------------------------------------------------------------

export function fetchEnvironmentList(client: GuiSidecarClient): Promise<EnvEntry[]> {
  return client
    .adminPost<{ success: boolean; data?: { environments?: EnvEntry[] } }>('environment/list')
    .then((r) => r.data?.environments ?? []);
}

export function fetchEnvironmentPs(client: GuiSidecarClient): Promise<PsInstance[]> {
  return client
    .adminPost<{ success: boolean; data?: { instances?: PsInstance[] } }>('environment/ps')
    .then((r) => r.data?.instances ?? []);
}

export function fetchEnvironmentDiscover(
  client: GuiSidecarClient,
): Promise<{ docker: DiscoveredDocker[]; vm: DiscoveredVm[]; images: DiscoveredDockerImage[] }> {
  return client
    .adminPost<{
      success: boolean;
      data?: { docker?: DiscoveredDocker[]; vm?: DiscoveredVm[]; images?: DiscoveredDockerImage[] };
    }>('environment/discover')
    // 1.5.10：images 键缺省（旧 sidecar）回落空数组——镜像行不渲染，容器/VM 面不受影响。
    .then((r) => ({ docker: r.data?.docker ?? [], vm: r.data?.vm ?? [], images: r.data?.images ?? [] }));
}

export function fetchEnvironmentRecipes(client: GuiSidecarClient): Promise<Recipe[]> {
  return client
    .adminPost<{ success: boolean; data?: { recipes?: Recipe[] } }>('environment/recipes')
    .then((r) => r.data?.recipes ?? []);
}

/** 1.3.7：domain/list 的域条目（recipe→domain 映射的数据源）。 */
export interface DomainEntity {
  kind: string;
  name: string;
  recipes: string[];
  skills?: string[];
  subagents?: string[];
  signalCount?: number;
}

/** admin domain/list → { success, data: { domains } }（handleDomainList）。 */
export function fetchDomainList(client: GuiSidecarClient): Promise<DomainEntity[]> {
  return client
    .adminPost<{ success: boolean; data?: { domains?: DomainEntity[] } }>('domain/list')
    .then((r) => (Array.isArray(r.data?.domains) ? r.data.domains : []));
}

export interface ModelListResult {
  providers: ModelProvider[];
  current?: { providerId?: string; modelId?: string };
}

export function fetchModelList(client: GuiSidecarClient): Promise<ModelListResult> {
  return client
    .adminPost<{
      success: boolean;
      data?: ModelProvider[];
      current?: { providerId?: string; modelId?: string };
    }>('model/list')
    .then((r) => ({ providers: r.data ?? [], current: r.current }));
}

export function environmentSelect(
  client: GuiSidecarClient,
  workspace: string,
  selection: EnvSelection,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost<{ success: boolean; error?: string }>('environment/select', {
    workspace,
    selection,
  });
}

export interface SshAddInput {
  id: string;
  kind: 'ssh';
  host: string;
  user?: string;
  keyPath?: string;
  /** 1.6.5 密钥引导：瞬传密码（不落盘；与 keyPath 同给由服务端拦）。 */
  password?: string;
  /** 2.0.4 只密码设备：密码引用（env:VAR，D-T4 本体不落盘；与 keyPath
   *  同给时服务端 sshAuthMethod 密钥优先）。 */
  passwordRef?: string;
  /** 1.3.7 向导补齐：非标端口（缺省 22）。 */
  port?: number;
  name?: string;
  osFamily?: 'linux' | 'windows';
  /** 1.5.10：绑定的配方 id 集合（决定域归属；server registry 可选字段，多配方透传）。 */
  recipeIds?: string[];
}

/** 1.3.5：docker/vm 登记载荷（kind 与必填字段对齐 server registry 校验）。
 *  1.5.10：单数 recipeId → recipeIds 数组（与多配方实际透传对齐）。 */
export type EnvironmentAddInput =
  | SshAddInput
  | { id: string; kind: 'docker'; container: string; user?: string; keyPath?: string; recipeIds?: string[]; workspace?: string }
  | {
      id: string;
      kind: 'vm';
      vmName: string;
      vmx?: string;
      name?: string;
      osFamily?: 'linux' | 'windows';
      /** 1.3.7 实机修复 B：guest 地址（exec/探测通道前提；server registry 可选字段）。 */
      address?: string;
      user?: string;
      keyPath?: string;
      /** 1.6.12：瞬传密码（VM 密钥引导——有 address 走 plink、断网有 vmx 走 vmrun；不落盘）。 */
      password?: string;
      /** 2.0.6：只密码设备（推不进公钥的防火墙/网络设备）——密码引用
       *  （env:VAR，D-T4 本体不落盘；vm 条目的双通道：联网走密钥/断网走它）。 */
      passwordRef?: string;
      recipeIds?: string[];
    };

export function environmentAdd(
  client: GuiSidecarClient,
  input: EnvironmentAddInput,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost<{ success: boolean; error?: string }>('environment/add', input);
}

/** 编辑已登记环境字段（environment/set；blank/null 字段会清除对应键）。 */
export interface EnvironmentSetInput {
  id: string;
  user?: string | null;
  keyPath?: string | null;
  passwordRef?: string | null;
  host?: string | null;
  address?: string | null;
  osFamily?: 'linux' | 'windows' | null;
  port?: number | string | null;
}

export function environmentSet(
  client: GuiSidecarClient,
  input: EnvironmentSetInput,
): Promise<{ success: boolean; error?: string; data?: { environment?: EnvEntry } }> {
  return client.adminPost('environment/set', input);
}

export interface EnvironmentEngineStatus {
  kind: 'docker' | 'hyperv' | 'virtualbox' | 'vmware' | 'libvirt' | 'ssh';
  available: boolean;
  version?: string;
  detail?: string;
  guidance?: string;
}

export interface EnvironmentEnginesReport {
  engines: EnvironmentEngineStatus[];
  hasContainerEngine: boolean;
  hasHypervisor: boolean;
  hasSsh: boolean;
  detectedAt: number;
}

export function environmentEngines(
  client: GuiSidecarClient,
  forceFresh = false,
): Promise<{ success: boolean; error?: string; data?: EnvironmentEnginesReport }> {
  return client.adminPost('environment/engines', { forceFresh });
}

export type EngineInstallKind = 'docker' | 'hyperv' | 'msvc-build-tools' | 'windows-sdk' | 'windbg';

export function environmentInstall(
  client: GuiSidecarClient,
  engine: EngineInstallKind,
): Promise<{ success: boolean; error?: string; data?: { message?: string; alreadyAvailable?: boolean } }> {
  return client.adminPost('environment/install', { engine });
}

export function environmentBuild(
  client: GuiSidecarClient,
  input: { recipe: string; isoPath?: string; diskGb?: number; memMb?: number; cpus?: number },
): Promise<{ success: boolean; error?: string; data?: { template?: Record<string, unknown>; address?: string } }> {
  return client.adminPost('environment/build', input);
}

export function environmentImageRemove(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string; data?: { removed?: string[] } }> {
  return client.adminPost('environment/image-remove', { id });
}

export interface EnvironmentJobLogEntry {
  at: number;
  stage: string;
  detail?: string;
  level: 'info' | 'error';
}

export interface EnvironmentJob {
  id: string;
  kind: 'build' | 'install';
  status: 'running' | 'done' | 'error' | 'cancelled';
  createdAt: number;
  finishedAt?: number;
  stage: string;
  logs: EnvironmentJobLogEntry[];
  result?: unknown;
  error?: string;
}

export function environmentJobStart(
  client: GuiSidecarClient,
  body: ({ kind: 'build' } & Record<string, unknown>) | ({ kind: 'install' } & Record<string, unknown>),
): Promise<{ success: boolean; error?: string; data?: { job?: EnvironmentJob } }> {
  return client.adminPost('environment/job/start', body);
}

export function environmentJobStatus(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string; data?: { job?: EnvironmentJob } }> {
  return client.adminPost('environment/job/status', { id });
}

export function environmentJobCancel(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string; data?: { job?: EnvironmentJob } }> {
  return client.adminPost('environment/job/cancel', { id });
}

export function environmentExtractFile(
  client: GuiSidecarClient,
  input: { id: string; envPath: string },
): Promise<{
  success: boolean;
  error?: string;
  data?: { refId: string; name?: string; bytes: number; sha256?: string; expiresAt?: number };
}> {
  return client.adminPost('environment/extract-file', input);
}

export function sendChatMessage(
  client: GuiSidecarClient,
  body: SendBody,
): Promise<SendResult> {
  return client.postJson<SendResult>('/chat/send', body);
}

export function stopChat(client: GuiSidecarClient): Promise<{ success: boolean }> {
  return client.postJson<{ success: boolean }>('/chat/stop', {});
}

export function setModel(
  client: GuiSidecarClient,
  model: string,
  providerId: string,
): Promise<{ success: boolean; error?: string }> {
  return client.postJson<{ success: boolean; error?: string }>('/chat/model', { model, providerId });
}

export function resetChat(client: GuiSidecarClient): Promise<{ success: boolean; error?: string }> {
  return client.postJson<{ success: boolean; error?: string }>('/chat/reset', {});
}

// ---------------------------------------------------------------------------
// 1.3.1 新增：环境生命周期（准入闸启动 / 认领）
// ---------------------------------------------------------------------------

export interface EnvUpInput {
  recipe: string;
  workspace?: string;
  vmBase?: string;
  user?: string;
  keyPath?: string;
  /** 1.5.10：镜像行「启动为环境」传 true——从镜像派生新容器（不激活老容器）。 */
  fresh?: boolean;
}

export function environmentUp(
  client: GuiSidecarClient,
  input: EnvUpInput,
): Promise<{ success: boolean; error?: string; data?: Record<string, unknown> }> {
  return client.adminPost('environment/up', input);
}

/**
 * 1.3.8 ①：停止运行中环境（侧栏「停止」按钮）。服务端按条目路由：
 * vmware 关 vmx、hyperv Stop-VM、vbox acpipowerbutton、docker stop
 * ——1.5.10 起 docker 只 stop 不 rm（暂停语义，现场保留；真删除归
 * environment/rm / reset / rebuild，见 src/server/admin-api.ts）。
 */
export function environmentDown(
  client: GuiSidecarClient,
  input: { id: string },
): Promise<{ success: boolean; error?: string; data?: { removed?: string } }> {
  return client.adminPost('environment/down', input);
}

/**
 * 1.5.10：显式重建（docker 配方）——强制 docker build（不看缓存语义由服务端
 * 定）→ stop+rm 同配方旧容器（旧现场随删）→ run 新容器 → 回写登记。
 * 构建期长（分钟级），调用侧 toast 说明。
 */
export function environmentRebuild(
  client: GuiSidecarClient,
  input: { recipe: string; workspace?: string },
): Promise<{ success: boolean; error?: string; data?: Record<string, unknown> }> {
  return client.adminPost('environment/rebuild', input);
}

/**
 * 1.5.10：显式重置（docker 条目）——镜像不动，stop+rm 条目容器 → run 干净
 * 新容器（要干净房间时人选）→ 回写新登记。workspace 缺省由服务端取旧容器
 * 挂载 label。
 */
export function environmentReset(
  client: GuiSidecarClient,
  input: { id: string; workspace?: string },
): Promise<{ success: boolean; error?: string; data?: Record<string, unknown> }> {
  return client.adminPost('environment/reset', input);
}

export function environmentAdopt(
  client: GuiSidecarClient,
  // 1.5.10：passwordRef（引用不落盘）——服务端 environment/adopt 已接受
  //（src/server/admin-api.ts::handleEnvironmentAdopt，透传进 vmTemplates 模板）。
  input: { recipe: string; vmx: string; user?: string; keyPath?: string; password?: string; passwordRef?: string },
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('environment/adopt', input);
}

/** 1.3.7 场景 3：能力集合重推 + 回写（侧栏「刷新」按钮）。 */
export function environmentCapabilityRefresh(
  client: GuiSidecarClient,
  input: { id: string },
): Promise<{ success: boolean; error?: string; data?: { capabilityDomains?: string[]; capabilityDerivedAt?: string } }> {
  return client.adminPost('environment/capability-refresh', input);
}

/** 1.4.9 补齐链路：对已有环境重放配方安装脚本（VM→setup.sh /
 *  docker→provision.sh），成功后服务端自动重推能力（闭环）。 */
export function environmentSetup(
  client: GuiSidecarClient,
  input: { id: string; recipe?: string },
): Promise<{
  success: boolean;
  error?: string;
  data?: {
    results?: Array<{ recipe?: string; ok?: boolean; error?: string; logTail?: string }>;
    capabilityDomains?: string[];
    capabilityMissing?: string[];
  };
}> {
  return client.adminPost('environment/setup', input);
}

/** 1.3.8 多配方：绑定集合整体替换（含主配方，主配方不可移除）。 */
export function environmentBindRecipes(
  client: GuiSidecarClient,
  input: { id: string; recipeIds: string[] },
): Promise<{ success: boolean; error?: string; data?: { id?: string; recipeIds?: string[] } }> {
  return client.adminPost('environment/bind-recipes', input);
}

/**
 * 1.3.7 补口：删除已登记环境（侧栏「删除」按钮）。服务端按 kind 分派：
 * ssh 摘登记、vmware 摘登记不动 VM 文件、hyperv/vbox 删 VM 实例；
 * 1.5.10 起 docker 停着删除 = 真删容器（stop 幂等 + rm，现场随删）再摘登记
 * ——语义确认文案在 model/env-remove。
 */
export function environmentRemove(
  client: GuiSidecarClient,
  input: { id: string },
): Promise<{ success: boolean; error?: string; data?: { removed?: string } }> {
  return client.adminPost('environment/rm', input);
}

/** 1.6.6 环境别名：改名只动 name 显示名（id 身份不变；name 空串 = 清除别名
 *  回显 id）。成功 data.environments 是最新全量列表（同 environment/list 口径）。 */
export function environmentRename(
  client: GuiSidecarClient,
  input: { id: string; name: string },
): Promise<{ success: boolean; error?: string; data?: { environments?: EnvEntry[]; id?: string; name?: string } }> {
  return client.adminPost('environment/rename', input);
}

/** 2.0-M1 台账治理：同名重复登记合并（keepId 保留、dropId 只摘登记）。
 *  服务端双守卫：同名校验 + 同底层目标拒绝；映射迁移现存者优先。 */
export function environmentMerge(
  client: GuiSidecarClient,
  input: { keepId: string; dropId: string },
): Promise<{ success: boolean; error?: string; data?: { keepId?: string; mergedFrom?: string } }> {
  return client.adminPost('environment/merge', input);
}

export interface PruneCandidate {
  id: string;
  name?: string;
  kind?: string;
  detail?: string;
  reason?: string;
}

/** 2.0-M1 僵尸清理候选（只读）：已停止 + 零使用痕迹 + 非占用的登记条目。 */
export function environmentPruneList(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { candidates?: PruneCandidate[] } }> {
  return client.adminPost('environment/prune/list', {});
}

/** 2.0-M1 僵尸清理执行：逐个走 environment/rm 完整语义，失败聚合回报。 */
export function environmentPruneApply(
  client: GuiSidecarClient,
  ids: string[],
): Promise<{ success: boolean; error?: string; data?: { removed?: string[]; failed?: Array<{ id: string; error: string }> } }> {
  return client.adminPost('environment/prune/apply', { ids });
}

/** 2.0-M3 跨环境直达：服务端编排 extract→暂存→put（环境间传产物一条命令）。 */
export function environmentXfer(
  client: GuiSidecarClient,
  input: { fromId: string; fromPath: string; toId: string; toPath: string },
): Promise<{ success: boolean; error?: string; data?: { name?: string; bytes?: number; via?: string } }> {
  return client.adminPost('environment/xfer', input);
}

/** 2.0-M2 注视语义：只读查看任意环境的线（peek 查 loopSessionId，不触引擎）。
 *  busy 环境切执行现场被拒时的归宿——原线继续跑，看完 Esc 回。 */
export function environmentPeek(
  client: GuiSidecarClient,
  input: { workspace: string; envKey: string },
): Promise<{ success: boolean; error?: string; data?: { loopSessionId?: string | null; updatedAt?: string | null } }> {
  return client.adminPost('environment/peek', input);
}

export interface CurrentEnvResult {
  success: boolean;
  error?: string;
  data?: { selection?: unknown; sessionId?: string | null };
}

export function fetchEnvironmentCurrent(
  client: GuiSidecarClient,
  workspace: string,
): Promise<CurrentEnvResult> {
  return client.adminPost<CurrentEnvResult>('environment/current', { workspace });
}

// ---------------------------------------------------------------------------
// 1.3.1 新增：线程命令（rewind / fork / queue / export）
// ---------------------------------------------------------------------------

export function chatRewind(
  client: GuiSidecarClient,
  userMessageId: string,
): Promise<{ success: boolean; error?: string }> {
  return client.postJson<{ success: boolean; error?: string }>('/chat/rewind', { userMessageId });
}

export function forkSession(
  client: GuiSidecarClient,
  messageId: string,
): Promise<{ success: boolean; error?: string; sessionId?: string }> {
  return client.postJson<{ success: boolean; error?: string; sessionId?: string }>(
    '/sessions/fork',
    { messageId },
  );
}

export interface QueueStatusItem {
  id: string;
  messagePreview: string;
  kind: 'fifo' | 'steering';
}

export function fetchQueueStatus(
  client: GuiSidecarClient,
): Promise<{ success: boolean; queue?: QueueStatusItem[] }> {
  const q = client.lineSessionId ? `?sessionId=${encodeURIComponent(client.lineSessionId)}` : '';
  return client.getJson<{ success: boolean; queue?: QueueStatusItem[] }>(`/chat/queue/status${q}`);
}

export function cancelQueueItem(
  client: GuiSidecarClient,
  queueId: string,
): Promise<{ success: boolean; error?: string; cancelledText?: string }> {
  return client.postJson<{ success: boolean; error?: string; cancelledText?: string }>(
    '/chat/queue/cancel',
    { queueId },
  );
}

export interface ReportFindingSummary {
  id: string;
  title: string;
  status: string;
  evidenceCount: number;
  severity?: string;
  cvss?: number;
}

export interface ReportExportData {
  reportDir?: string;
  archivePath?: string;
  downloadId?: string;
  findingCount?: number;
  evidenceCount?: number;
  artifactHash?: string;
  degraded?: string[];
  findings?: ReportFindingSummary[];
}

export function reportExport(
  client: GuiSidecarClient,
  input: { workspace: string },
): Promise<{
  success: boolean;
  error?: string;
  data?: ReportExportData;
}> {
  return client.adminPost('report/export', input);
}

// ---------------------------------------------------------------------------
// 1.3.1 新增：越界应答 / 任务中心 / 子代理 transcript
// ---------------------------------------------------------------------------

export function boundaryRespond(
  client: GuiSidecarClient,
  input: { askId: string; approve: boolean; note?: string },
): Promise<{ success: boolean; error?: string }> {
  return client.postJson<{ success: boolean; error?: string }>('/chat/boundary/respond', input);
}

// ---------------------------------------------------------------------------
// 1.3.2 ①：决策应答 / 1.3.2 任务二 #4：情报部分更新 / attach 执行
// ---------------------------------------------------------------------------

/**
 * POST /chat/decision/respond { decisionId, choice, note? }：
 * unknown→404、已答→409（JSON envelope {success:false,error}，不抛 HTTP 错）。
 * 成功回 { success, data: { decisionId, injected, error? } }。
 */
export function decisionRespond(
  client: GuiSidecarClient,
  input: { decisionId: string; choice: string; note?: string },
): Promise<{
  success: boolean;
  error?: string;
  data?: { decisionId?: string; injected?: boolean; error?: string };
}> {
  return client.postJson('/chat/decision/respond', input);
}

/** POST /api/admin/intel/config-update（部分更新，只改传入字段）。 */
export function intelConfigUpdate(
  client: GuiSidecarClient,
  patch: Record<string, unknown>,
): Promise<{ success: boolean; error?: string; data?: { config?: Record<string, unknown> } }> {
  return client.adminPost('intel/config-update', patch);
}

/** POST /api/admin/environment/exec（环境内一次性命令，挂接 shell 的执行通道）。 */
export function environmentExec(
  client: GuiSidecarClient,
  input: { id: string; command: string },
): Promise<{ success: boolean; error?: string; data?: { stdout?: string; exitCode?: number } }> {
  return client.adminPost('environment/exec', input);
}

export function taskList(client: GuiSidecarClient): Promise<unknown[]> {
  return client
    .adminPost<{ success: boolean; data?: unknown[] }>('task/list')
    .then((r) => (Array.isArray(r.data) ? r.data : []));
}

export function taskGet(client: GuiSidecarClient, id: string): Promise<unknown> {
  return client
    .adminPost<{ success: boolean; data?: unknown }>('task/get', { id })
    .then((r) => r.data);
}

/** 2.2.12：正式验收（verifying → done，绑定验收人/备注/产物哈希）。 */
export function taskAccept(
  client: GuiSidecarClient,
  input: { id: string; note?: string; artifactHash?: string },
): Promise<{ success: boolean; error?: string; data?: unknown }> {
  return client.adminPost('task/accept', input);
}

export interface TaskCreateInput {
  name: string;
  description?: string;
  workspaceId?: string;
  workspacePath: string;
  taskMdContent?: string;
  executionMode?: 'once' | 'scheduled' | 'recurring' | 'loop';
  runMode?: 'single-session' | 'new-session';
  intervalMinutes?: number;
  cronExpression?: string;
  cronTimezone?: string;
  dispatchAt?: number;
  dependsOn?: string[];
  model?: string;
  providerId?: string;
  tags?: string[];
  [key: string]: unknown;
}

type AdminResult<T = unknown> = { success: boolean; error?: string; data?: T };

export function taskCreateDirect(client: GuiSidecarClient, input: TaskCreateInput): Promise<AdminResult> {
  return client.adminPost('task/create-direct', input);
}

export function taskCreateFromAlignment(
  client: GuiSidecarClient,
  input: TaskCreateInput & { alignmentSessionId: string },
): Promise<AdminResult> {
  return client.adminPost('task/create-from-alignment', input);
}

export function taskUpdate(
  client: GuiSidecarClient,
  input: { id: string; [key: string]: unknown },
): Promise<AdminResult> {
  return client.adminPost('task/update', input);
}

export function taskUpdateStatus(
  client: GuiSidecarClient,
  input: { id: string; status: string; message?: string },
): Promise<AdminResult> {
  return client.adminPost('task/update-status', { ...input, actor: 'user', source: 'ui' });
}

export function taskRun(
  client: GuiSidecarClient,
  id: string,
): Promise<AdminResult> {
  return client.adminPost('task/run', { id });
}

export function taskRerun(
  client: GuiSidecarClient,
  id: string,
): Promise<AdminResult> {
  return client.adminPost('task/rerun', { id });
}

export function taskAppendSession(
  client: GuiSidecarClient,
  input: { id: string; sessionId: string },
): Promise<AdminResult> {
  return client.adminPost('task/append-session', input);
}

export function taskArchive(
  client: GuiSidecarClient,
  input: { id: string; message?: string },
): Promise<AdminResult> {
  return client.adminPost('task/archive', input);
}

export function taskDelete(
  client: GuiSidecarClient,
  id: string,
): Promise<AdminResult> {
  return client.adminPost('task/delete', { id });
}

export function taskReadDoc(
  client: GuiSidecarClient,
  id: string,
  doc: 'task' | 'verify' | 'progress' | 'alignment',
): Promise<{ success: boolean; error?: string; data?: { content?: string } }> {
  return client.adminPost('task/read-doc', { id, doc });
}

export function taskWriteDoc(
  client: GuiSidecarClient,
  input: { id: string; doc: string; content: string },
): Promise<AdminResult> {
  return client.adminPost('task/write-doc', input);
}

export interface LoopTranscriptLine {
  role?: string;
  content?: unknown;
  name?: string;
  ok?: boolean;
  isError?: boolean;
  timestamp?: string;
}

export function fetchLoopTranscript(
  client: GuiSidecarClient,
  loopSessionId: string,
): Promise<LoopTranscriptLine[] | null> {
  return client
    .getJson<{ success: boolean; transcript?: unknown }>(
      `/api/loop-session/messages?loopSessionId=${encodeURIComponent(loopSessionId)}`,
    )
    // 2.0.7 实机修复：服务端返回的是 LoopTranscript **对象**（{ entries, ... }），
    // 不是行数组——直接当数组用会在 SidePaneTasks 的 .map 处整页崩。
    .then((r) => normalizeLoopTranscript(r.transcript));
}

// ---------------------------------------------------------------------------
// 1.3.3 新增：会话清单 / 管理 / wire 历史回看 / @ 补全数据源
// ---------------------------------------------------------------------------

/** GET /sessions → SessionMetadata 行数组（形状归一在 model/history.ts）。 */
export function fetchSessions(client: GuiSidecarClient): Promise<unknown[]> {
  return client
    .getJson<{ success: boolean; sessions?: unknown[] }>('/sessions')
    .then((r) => (Array.isArray(r.sessions) ? r.sessions : []));
}

export type SessionMetaPatch = {
  title?: string;
  pinned?: boolean;
  archived?: boolean;
  /** 1.6.8 M1：任务形态（null = 清除回无类型；非法值服务端 400）。 */
  mission?: string | null;
};

/**
 * PATCH /sessions/:id（部分更新：title/pinned/archived/mission）。
 * 服务端布尔字段只持久化 true（false 存 undefined）；返回更新后的 meta。
 */
export function patchSessionMeta(
  client: GuiSidecarClient,
  id: string,
  patch: SessionMetaPatch,
): Promise<{ success: boolean; error?: string; session?: unknown }> {
  return client.patchJson<{ success: boolean; error?: string; session?: unknown }>(
    `/sessions/${encodeURIComponent(id)}`,
    patch,
  );
}

/** DELETE /sessions/:id（含 transcript——UI 必须二次确认）。 */
export function deleteSessionMeta(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.deleteJson<{ success: boolean; error?: string }>(
    `/sessions/${encodeURIComponent(id)}`,
  );
}

// ---------------------------------------------------------------------------
// 1.6.11 任务形态（admin session/mission——线态优先，未绑定会话也可读/设）
// ---------------------------------------------------------------------------

export interface SessionMissionResult {
  success: boolean;
  error?: string;
  data?: { mission?: string | null; label?: string };
}

/** POST session/mission {}（不带 mission 键 = 读当前会话线形态）。 */
export function sessionMissionGet(client: GuiSidecarClient): Promise<SessionMissionResult> {
  return client.adminPost<SessionMissionResult>('session/mission', {});
}

/** POST session/mission { mission }（设定；null = 清除回无类型——线态即时
 *  生效、已绑定则落盘、注入变更通知并广播 chat:mission-changed）。 */
export function sessionMissionSet(
  client: GuiSidecarClient,
  mission: string | null,
): Promise<SessionMissionResult> {
  return client.adminPost<SessionMissionResult>('session/mission', { mission });
}

/** POST /sessions/switch {sessionId} → 引擎切到该会话（续跑入口）。 */
export function switchSession(
  client: GuiSidecarClient,
  sessionId: string,
): Promise<{ success: boolean; error?: string; sessionId?: string }> {
  return client.postJson<{ success: boolean; error?: string; sessionId?: string }>(
    '/sessions/switch',
    { sessionId },
  );
}

export interface WireTranscriptResult {
  success: boolean;
  error?: string;
  /** 完整 wire 消息数组（含 1.3.2 决策块 kind:'decision'）。 */
  messages?: unknown[];
  totalMessages?: number;
  /** 超出 2000 条护栏，从头截断。 */
  truncated?: boolean;
}

/**
 * GET /api/loop-session/messages?loopSessionId=..&format=wire —— 历史面板
 * 只读回看（wire 形状与 /chat/stream 重放逐字段对齐，GUI reducer 可直接
 * 归约）。loopSessionId 缺失的行不要调（服务端 404）。
 */
export function fetchSessionWire(
  client: GuiSidecarClient,
  loopSessionId: string,
): Promise<WireTranscriptResult> {
  return client.getJson<WireTranscriptResult>(
    `/api/loop-session/messages?loopSessionId=${encodeURIComponent(loopSessionId)}&format=wire`,
  );
}

export interface WorkspaceFileEntry {
  /** 相对工作区根的 POSIX 路径。 */
  path: string;
  type: 'file' | 'dir' | 'symlink';
}

export interface WorkspaceFilesResult {
  success: boolean;
  error?: string;
  files?: WorkspaceFileEntry[];
  truncated?: boolean;
}

/** GET /api/workspace/files?dir=&depth=（@ 补全文件数据源）。 */
export function fetchWorkspaceFiles(
  client: GuiSidecarClient,
  input: { dir?: string; depth?: number },
): Promise<WorkspaceFilesResult> {
  const params = new URLSearchParams();
  if (input.dir) params.set('dir', input.dir);
  if (input.depth !== undefined) params.set('depth', String(input.depth));
  const qs = params.toString();
  return client.getJson<WorkspaceFilesResult>(`/api/workspace/files${qs ? `?${qs}` : ''}`);
}

export interface AgentEntity {
  name: string;
  description?: string;
  scope: 'user' | 'project';
  path: string;
  folderName: string;
}

/** GET /api/agents（@ 补全子代理数据源）。 */
export function fetchAgents(client: GuiSidecarClient): Promise<AgentEntity[]> {
  return client
    .getJson<{ success: boolean; agents?: AgentEntity[] }>('/api/agents')
    .then((r) => (Array.isArray(r.agents) ? r.agents : []));
}

// ---------------------------------------------------------------------------
// 1.3.1 新增：设置页（intel / expert / research / model key）
// ---------------------------------------------------------------------------

export interface IntelStatusData {
  status?: Record<string, unknown>;
  config?: Record<string, unknown>;
}

export function fetchIntelStatus(client: GuiSidecarClient): Promise<IntelStatusData> {
  return client
    .adminPost<{ success: boolean; data?: IntelStatusData }>('intel/status')
    .then((r) => r.data ?? {});
}

export function intelUpdate(
  client: GuiSidecarClient,
  mode?: string,
): Promise<{ success: boolean; error?: string; data?: unknown }> {
  return client.adminPost('intel/update', mode ? { mode } : {});
}

export interface ExpertSummary {
  id: number;
  domain?: string;
  kind?: string;
  title?: string;
  applicability?: string;
  contentPreview?: string;
  criteria?: string;
  provenance?: string;
  reviewer?: string;
  tags?: string[];
  enabled?: boolean;
  createdAt?: string;
}

export function expertSearch(
  client: GuiSidecarClient,
  query: string,
): Promise<{ success: boolean; error?: string; data?: { results?: ExpertSummary[] } }> {
  return client.adminPost('expert/search', { query });
}

/** 1.5.0 /intel：情报检索（服务端直接驱动 intel_search 工具执行体）。 */
export function intelSearch(
  client: GuiSidecarClient,
  query: string,
): Promise<{ success: boolean; error?: string; data?: { text?: string; hitCount?: number } }> {
  return client.adminPost('intel/search', { query });
}

export function expertList(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { entries?: ExpertSummary[] } }> {
  return client.adminPost('expert/list', {});
}

export function expertShow(
  client: GuiSidecarClient,
  id: number,
): Promise<{ success: boolean; error?: string; data?: { entry?: Record<string, unknown> } }> {
  return client.adminPost('expert/show', { id });
}

export function expertAdd(
  client: GuiSidecarClient,
  entry: Record<string, unknown>,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('expert/add', entry);
}

export function expertRm(
  client: GuiSidecarClient,
  id: number,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('expert/rm', { id });
}

export interface ExpertDraft {
  id: number;
  domain?: string;
  kind?: string;
  title?: string;
  content?: string;
  reviewer?: string;
  createdAt?: string;
}

export function expertDrafts(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { drafts?: ExpertDraft[] } }> {
  return client.adminPost('expert/drafts', {});
}

export function expertReview(
  client: GuiSidecarClient,
  input: { draftId: number; action: 'approve' | 'discard'; edited?: Record<string, unknown> },
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('expert/review', input);
}

export interface ExpertHistoryItem {
  historyId: number;
  replacedAt?: number;
  snapshot?: Record<string, unknown>;
}

export interface ExpertValidationItem {
  id?: number;
  taskId?: string;
  result?: 'pass' | 'fail';
  note?: string;
  by?: string;
  at?: number;
}

export interface ExpertValidationSummary {
  total: number;
  passed: number;
  failed: number;
  lastAt?: number | null;
}

export function expertHistory(
  client: GuiSidecarClient,
  id: number,
): Promise<{ success: boolean; error?: string; data?: { history?: ExpertHistoryItem[] } }> {
  return client.adminPost('expert/history', { id });
}

export function expertRollback(
  client: GuiSidecarClient,
  input: { id: number; historyId?: number },
): Promise<{ success: boolean; error?: string; data?: { entry?: Record<string, unknown> } }> {
  return client.adminPost('expert/rollback', input);
}

export function expertValidations(
  client: GuiSidecarClient,
  id: number,
): Promise<{
  success: boolean;
  error?: string;
  data?: { validations?: ExpertValidationItem[]; summary?: ExpertValidationSummary };
}> {
  return client.adminPost('expert/validations', { id });
}

export function expertUpdate(
  client: GuiSidecarClient,
  input: { id: number; [key: string]: unknown },
): Promise<{ success: boolean; error?: string; data?: { entry?: Record<string, unknown> } }> {
  return client.adminPost('expert/update', input);
}

export function expertPromotePrefill(
  client: GuiSidecarClient,
  eventId: number,
): Promise<{ success: boolean; error?: string; data?: { prefill?: Record<string, unknown> } }> {
  return client.adminPost('expert/promote-prefill', { eventId });
}

export function expertValidate(
  client: GuiSidecarClient,
  input: { id: number; taskId: string; result: 'pass' | 'fail'; note?: string; by?: string },
): Promise<{
  success: boolean;
  error?: string;
  data?: { validation?: ExpertValidationItem; summary?: ExpertValidationSummary };
}> {
  return client.adminPost('expert/validate', input);
}

export interface ResearchEventRow {
  id?: number;
  workspace?: string;
  taskKind?: string;
  outcome?: string;
  summary?: string;
  bugClass?: string;
  createdAt?: string;
}

export function researchLog(
  client: GuiSidecarClient,
  input: {
    workspace?: string;
    taskKind: string;
    outcome: string;
    summary: string;
    bugClass?: string;
    trajectoryRef?: string;
  },
): Promise<{ success: boolean; error?: string; data?: { event?: ResearchEventRow } }> {
  return client.adminPost('research/log', input);
}

export function researchDistilled(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { distilled?: Record<string, unknown> } }> {
  return client.adminPost('research/distilled', {});
}

export function distillRun(
  client: GuiSidecarClient,
  input: { arc?: 'cognitive' | 'research' | 'all'; workspacePath: string },
): Promise<{ success: boolean; error?: string; data?: Record<string, unknown> }> {
  return client.adminPost('distill/run', input);
}

export function domainCheck(
  client: GuiSidecarClient,
  id?: string,
): Promise<{
  success: boolean;
  error?: string;
  data?: {
    checks?: Array<{ kind?: string; name?: string; ok?: boolean; issues?: Array<{ level?: string; message?: string }> }>;
    [key: string]: unknown;
  };
}> {
  return client.adminPost('domain/check', id ? { id } : {});
}

export function researchList(client: GuiSidecarClient): Promise<ResearchEventRow[]> {
  return client
    .adminPost<{ success: boolean; data?: { results?: ResearchEventRow[] } }>('research/list', {
      limit: 100,
    })
    .then((r) => (Array.isArray(r.data?.results) ? r.data.results : []));
}

export function modelSetKey(
  client: GuiSidecarClient,
  id: string,
  apiKey: string,
): Promise<{ success: boolean; error?: string; hint?: string }> {
  return client.adminPost('model/set-key', { id, apiKey });
}

export function modelSetDefault(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('model/set-default', { id });
}

export function modelVerify(
  client: GuiSidecarClient,
  id: string,
  model?: string,
): Promise<{ success: boolean; error?: string; hint?: string }> {
  return client.adminPost('model/verify', { id, model });
}

/** 1.4.10 #6：自定义供应商（中转站）——model/add（纯增；编辑 = 删了重加）。 */
export function modelAddProvider(
  client: GuiSidecarClient,
  provider: Record<string, unknown>,
): Promise<{ success: boolean; error?: string; hint?: string }> {
  return client.adminPost('model/add', { provider });
}

/** 1.4.10 #6：删除自定义供应商（服务端拒绝内置供应商）。 */
export function modelRemoveProvider(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('model/remove', { id });
}

/** 2.2.3：用已保存 key 刷新模型目录（不重传 key）。 */
export function modelRefresh(
  client: GuiSidecarClient,
  id?: string,
): Promise<{
  success: boolean;
  error?: string;
  hint?: string;
  data?: { results?: Array<{ id: string; modelsFetched?: number; error?: string }> };
}> {
  return client.adminPost('model/refresh', id ? { id } : {});
}

// ---------------------------------------------------------------------------
// 1.4.1 新增：auto loop（auto-run runner——启动/终止/加预算/验收终审/清单）
// ---------------------------------------------------------------------------

export interface AutoRunBudgetInput {
  kind: 'turns' | 'tokens' | 'time';
  limit: number;
}

export interface AutoRunStartInput {
  name: string;
  envKey: string;
  goal: string;
  budget: AutoRunBudgetInput;
  criteria: string[];
}

/**
 * POST /chat/auto-run/start → { success, id?, error? }。
 * id 兼容顶层或 data.id 两种回包（服务端契约「→ {id}」为准，两处都读）。
 */
export function autoRunStart(
  client: GuiSidecarClient,
  input: AutoRunStartInput,
): Promise<{ success: boolean; id?: string; loopSessionId?: string; error?: string }> {
  return client
    .adminPost<{ success: boolean; id?: string; loopSessionId?: string; data?: { id?: string; loopSessionId?: string }; error?: string }>(
      'auto-run/start',
      input,
    )
    .then((r) => ({
      success: r.success,
      id: r.id ?? r.data?.id,
      // 1.5.13：loopSessionId 透传——观察流（AutoRunStream 轮询 run 的线）
      // 依赖它；此前服务端已返回 record.loopSessionId 但这里丢了。
      loopSessionId: r.loopSessionId ?? r.data?.loopSessionId,
      error: r.error,
    }));
}

/** POST auto-run/stop { id }（Esc 终止确认 → 终止 loop，会话保留回普通模式）。 */
export function autoRunStop(
  client: GuiSidecarClient,
  input: { id: string },
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost<{ success: boolean; error?: string }>('auto-run/stop', input);
}

/** POST auto-run/list → 原始 JSON（形状归一在 model/auto-run::parseAutoRunList）。 */
export function autoRunList(client: GuiSidecarClient): Promise<unknown> {
  return client.adminPost<unknown>('auto-run/list', {});
}

// ---------------------------------------------------------------------------
// 1.6.8 M2 战役（campaign/list|stop|resume——观察面 = /tasks 战役卡片）
// ---------------------------------------------------------------------------

/** POST campaign/list（可选 workspace 过滤）→ data.records（形状窄化在
 *  model/campaign::parseCampaignRecords；时间倒序由服务端保证）。 */
export function campaignList(
  client: GuiSidecarClient,
  workspace?: string,
): Promise<{ success: boolean; error?: string; data?: { records?: unknown[] } }> {
  return client.adminPost<{ success: boolean; error?: string; data?: { records?: unknown[] } }>(
    'campaign/list',
    workspace ? { workspace } : {},
  );
}

/** POST campaign/stop { id }（人终止战役——行内「终止」，二次确认后调）。 */
export function campaignStop(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost<{ success: boolean; error?: string }>('campaign/stop', { id });
}

/** POST campaign/resume { id }（预算耗尽暂停续命——仅 paused 态有效）。 */
export function campaignResume(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost<{ success: boolean; error?: string }>('campaign/resume', { id });
}

// ---------------------------------------------------------------------------
// 1.8.7 P3b 研究线（line/list|share|unshare——线面板数据源，B6/B7）
// ---------------------------------------------------------------------------

/** POST line/list { workspace } → data（形状窄化在 model/lines::parseLineList；
 *  workspace 必填——调用方从 store.workspace（chat:init 的 agentDir）取）。 */
export function fetchLineList(
  client: GuiSidecarClient,
  workspace: string,
): Promise<{ success: boolean; error?: string; data?: unknown }> {
  return client.adminPost<{ success: boolean; error?: string; data?: unknown }>('line/list', {
    workspace,
  });
}

/** POST line/share { loopSessionId }（私有线 → 共享线；无权时服务端回
 *  {success:false,error:'forbidden'}——toast 原文，前端不预判权限）。 */
export function lineShare(
  client: GuiSidecarClient,
  loopSessionId: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost<{ success: boolean; error?: string }>('line/share', { loopSessionId });
}

/** POST line/unshare { loopSessionId }（共享线 → 私有线，归属改登记为调用方）。 */
export function lineUnshare(
  client: GuiSidecarClient,
  loopSessionId: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost<{ success: boolean; error?: string }>('line/unshare', { loopSessionId });
}

// ---------------------------------------------------------------------------
// 1.4.4 研究档案（archive/list 查询 / archive/correct 人纠正）
// ---------------------------------------------------------------------------

/** POST archive/list（缺省当前会话线；auto-run 面板按 loopSessionId 显式传）。 */
export function fetchArchiveList(
  client: GuiSidecarClient,
  input: { sessionId?: string } = {},
): Promise<{ ok: boolean; error?: string; archive: ArchiveSnapshot | null }> {
  return client
    .adminPost<{ success: boolean; error?: string; data?: { archive?: ArchiveSnapshot } }>('archive/list', input)
    .then((r) => {
      if (!r.success) return { ok: false, error: r.error ?? 'archive/list 失败', archive: null };
      return { ok: true, archive: r.data?.archive ?? null };
    })
    .catch((err: unknown) => ({ ok: false, error: err instanceof Error ? err.message : String(err), archive: null }));
}

/** POST archive/correct { id, reason }（行内纠正；服务端广播 archive:changed）。 */
export function postArchiveCorrect(
  client: GuiSidecarClient,
  input: { id: string; reason: string },
): Promise<{ ok: boolean; error?: string }> {
  return client
    .adminPost<{ success: boolean; error?: string }>('archive/correct', input)
    .then((r) => ({ ok: r.success, error: r.error }))
    .catch((err: unknown) => ({ ok: false, error: err instanceof Error ? err.message : String(err) }));
}

/** POST archive/resolve { id, note? }（假设证实/问题解决；服务端广播 archive:changed）。 */
export function postArchiveResolve(
  client: GuiSidecarClient,
  input: { id: string; note?: string },
): Promise<{ ok: boolean; error?: string }> {
  return client
    .adminPost<{ success: boolean; error?: string }>('archive/resolve', input)
    .then((r) => ({ ok: r.success, error: r.error }))
    .catch((err: unknown) => ({ ok: false, error: err instanceof Error ? err.message : String(err) }));
}

/** POST archive/abandon { id, reason }（搁置假设/问题——不追了≠错了；服务端广播 archive:changed）。 */
export function postArchiveAbandon(
  client: GuiSidecarClient,
  input: { id: string; reason: string },
): Promise<{ ok: boolean; error?: string }> {
  return client
    .adminPost<{ success: boolean; error?: string }>('archive/abandon', input)
    .then((r) => ({ ok: r.success, error: r.error }))
    .catch((err: unknown) => ({ ok: false, error: err instanceof Error ? err.message : String(err) }));
}

/** POST archive/op（1.9.20——模型语义的档案写；evidence 入参复用
 *  research_archive 工具执行体，响应 data.entityId = 新实体 V#N）。 */
export function archiveOp(
  client: GuiSidecarClient,
  input: { op: string; text?: string; anchor?: string; refs?: string },
): Promise<{ ok: boolean; error?: string; entityId?: string | null }> {
  return client
    .adminPost<{ success: boolean; error?: string; data?: { text?: string; entityId?: string | null } }>(
      'archive/op',
      input,
    )
    .then((r) => ({ ok: r.success, error: r.error, entityId: r.data?.entityId ?? null }))
    .catch((err: unknown) => ({ ok: false, error: err instanceof Error ? err.message : String(err), entityId: null }));
}

// ---------------------------------------------------------------------------
// 2.4 治理面：线路对账 / 记忆 / 信任 / Claims / 权限令牌
// ---------------------------------------------------------------------------

export interface LineReconcileIssue {
  kind?: string;
  workspace?: string;
  sessionId?: string;
  lineId?: string;
  envKey?: string;
  detail?: string;
  message?: string;
}

export function lineReconcile(
  client: GuiSidecarClient,
): Promise<{
  success: boolean;
  error?: string;
  data?: { checkedWorkspaces?: number; checkedLines?: number; issues?: LineReconcileIssue[] };
}> {
  return client.adminPost('line/reconcile', {});
}

export interface MemoryOverview {
  userModel?: string;
  selfModel?: string;
  counts?: Record<string, number>;
  recent?: Array<{ kind?: string; content?: string; lastTouchedAt?: number }>;
  trustScore?: number;
}

export interface MemoryReminder {
  text?: string;
  source?: string;
  date?: string | null;
  validUntil?: string | null;
  kind?: string;
  [key: string]: unknown;
}

export interface MemoryEntry {
  id?: string | number;
  kind?: string;
  content?: string;
  [key: string]: unknown;
}

export function memoryOverview(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: MemoryOverview }> {
  return client.adminPost('memory/overview', {});
}

export function memorySearch(
  client: GuiSidecarClient,
  q: string,
  limit = 20,
): Promise<{ success: boolean; error?: string; data?: { results?: MemoryEntry[] } }> {
  return client.adminPost('memory/search', { q, limit });
}

export function memoryActiveReminders(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { reminders?: MemoryReminder[] } }> {
  return client.adminPost('memory/active-reminders', {});
}

export function memoryReminderFeedback(
  client: GuiSidecarClient,
  input: { text: string; action: 'discuss' | 'dismiss' },
): Promise<{ success: boolean; error?: string; data?: { matched?: boolean } }> {
  return client.adminPost('memory/reminder-feedback', input);
}

export interface TrustLedger {
  score?: number;
  events?: Array<Record<string, unknown>>;
  suggestion?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export function trustLedger(
  client: GuiSidecarClient,
  limit = 50,
): Promise<{ success: boolean; error?: string; data?: TrustLedger }> {
  return client.adminPost('trust/ledger', { limit });
}

export function trustResolve(
  client: GuiSidecarClient,
  accepted: boolean,
): Promise<{ success: boolean; error?: string; data?: unknown }> {
  return client.adminPost('trust/resolve', { accepted });
}

export function trustEvent(
  client: GuiSidecarClient,
  input: { taskId: string; taskName: string; from: string; to: string; actor: 'user' | 'agent' | 'system'; source?: string },
): Promise<{ success: boolean; error?: string; data?: unknown }> {
  return client.adminPost('trust/event', input);
}

export function trustReset(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: unknown }> {
  return client.adminPost('trust/reset', {});
}

export function trustImport(
  client: GuiSidecarClient,
  ledger: Record<string, unknown>,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('trust/import', ledger);
}

export function autoRunShow(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string; data?: { record?: Record<string, unknown> } }> {
  return client.adminPost('auto-run/show', { id });
}

export function autoRunClear(
  client: GuiSidecarClient,
  input: { id?: string; workspace?: string } = {},
): Promise<{ success: boolean; error?: string; data?: { removed?: string[] } }> {
  return client.adminPost('auto-run/clear', input);
}

export function sessionNew(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; sessionId?: string }> {
  return client.postJson('/sessions/new', {});
}

export function configGet(
  client: GuiSidecarClient,
  key: string,
): Promise<{ success: boolean; error?: string; data?: { key?: string; value?: unknown } }> {
  return client.adminPost('config/get', { key });
}

export function configSet(
  client: GuiSidecarClient,
  key: string,
  value: unknown,
): Promise<{ success: boolean; error?: string; data?: { key?: string } }> {
  return client.adminPost('config/set', { key, value });
}

export function systemReload(
  client: GuiSidecarClient,
  workspacePath?: string,
): Promise<{ success: boolean; error?: string; data?: unknown }> {
  return client.adminPost('reload', workspacePath ? { workspacePath } : {});
}

export function systemStatus(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { defaultProvider?: string; agents?: number; [key: string]: unknown } }> {
  return client.adminPost('status', {});
}

export function systemVersion(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { version?: string } }> {
  return client.adminPost('version', {});
}

export function toolReadme(
  client: GuiSidecarClient,
  _name: 'readme' | 'widget' = 'widget',
): Promise<{ success: boolean; error?: string; data?: Record<string, unknown> }> {
  return client.adminPost('readme/widget', {});
}

export function claimsRead(
  client: GuiSidecarClient,
  sessionId?: string,
): Promise<{ success: boolean; error?: string; data?: { claims?: ClaimItem[]; audits?: unknown[]; [key: string]: unknown } }> {
  return client.adminPost('claims/read', sessionId ? { sessionId } : {});
}

export function systemHelp(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: Record<string, unknown> }> {
  return client.adminPost('help', {});
}

export interface ClaimItem {
  id?: string;
  text?: string;
  status?: string;
  [key: string]: unknown;
}

export function claimList(
  client: GuiSidecarClient,
  sessionId: string,
): Promise<{ success: boolean; error?: string; data?: { claims?: ClaimItem[]; audits?: unknown[] } }> {
  return client.adminPost('claim/list', { sessionId });
}

export function claimForget(
  client: GuiSidecarClient,
  sessionId: string,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('claim/forget', { sessionId, id });
}

export interface AgentSummary {
  id: string;
  name?: string;
  enabled?: boolean;
  workspacePath?: string;
  channelCount?: number;
  channels?: Array<{ id?: string; type?: string; name?: string; enabled?: boolean }>;
}

export interface AgentShowData {
  id: string;
  name?: string;
  enabled?: boolean;
  workspacePath?: string;
  effectiveDefaults?: {
    runtime?: string;
    model?: string | null;
    permissionMode?: string | null;
    providerId?: string | null;
    runtimeConfig?: Record<string, unknown> | null;
  };
  channelCount?: number;
}

export interface AgentAddInput {
  id: string;
  name?: string;
  workspacePath: string;
  enabled?: boolean;
  providerId?: string;
  model?: string;
  permissionMode?: string;
}

export function agentAdd(
  client: GuiSidecarClient,
  input: AgentAddInput,
): Promise<{ success: boolean; error?: string; data?: { agent?: AgentSummary } }> {
  return client.adminPost('agent/add', input);
}

export function agentRemove(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('agent/remove', { id });
}

export function agentList(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: AgentSummary[] }> {
  return client.adminPost('agent/list', {});
}

export function agentShow(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string; data?: AgentShowData }> {
  return client.adminPost('agent/show', { id });
}

export function agentEnable(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('agent/enable', { id });
}

export function agentDisable(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('agent/disable', { id });
}

export function agentSet(
  client: GuiSidecarClient,
  input: { id: string; key: string; value: unknown },
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('agent/set', input);
}

export interface AuthTokenInfo {
  id: string;
  name: string;
  role: string;
  createdAt?: string;
  lastUsedAt?: string;
}

export function authList(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { enabled?: boolean; tokens?: AuthTokenInfo[] } }> {
  return client.adminPost('auth/list', {});
}

export function authAdd(
  client: GuiSidecarClient,
  input: { name: string; role: string },
): Promise<{ success: boolean; error?: string; hint?: string; data?: AuthTokenInfo & { secret?: string } }> {
  return client.adminPost('auth/add', input);
}

export function authRevoke(
  client: GuiSidecarClient,
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return client.adminPost('auth/revoke', { id });
}

export function authEnable(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { enabled?: boolean } }> {
  return client.adminPost('auth/enable', {});
}

export function authDisable(
  client: GuiSidecarClient,
): Promise<{ success: boolean; error?: string; data?: { enabled?: boolean } }> {
  return client.adminPost('auth/disable', {});
}
