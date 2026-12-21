/**
 * M4a/M4b → M4c — pi 引擎会话外壳(SDK 引擎已删,本模块是唯一生产会话路径)。
 *
 * 引擎开关(M4c 硬切):恒为 pi——ZHISHI_LOOP_ENGINE / config loopEngine
 * 仍读取仅为兼容,显式请求 'sdk' 时一次性告警并回落 pi(见
 * resolveLoopEngine)。外壳与 agent-session 同构的微型版:会话状态收拢在
 * ChatEngine 实例字段(sessionId/messages/queue/busy/abort;1.1.7 ②
 * 由模块级 let 机械收拢;1.8.7 P3a 起文件底部为引擎注册表;P3b 放掉
 * 一台上限——Map<loopSessionId, ChatEngine> 多引擎并存 + **per-actor
 * 活跃线指针**(actor 名 → loopSessionId;本机模式恒单 actor 'local',
 * 行为与单例逐字节相同),busy/steering/abort 全 per-line,线 A 的 turn
 * 不挡线 B;引擎按线惰性创建(盘上有 transcript,回收不丢历史),空闲
 * 超阈值(默认 30min,busy 永不回收)即 dispose,下次访问惰性重建),
 * 事件经同一个 sse.broadcast 通道发出(按线分流的路由键随事件走)——
 * TUI/渲染器零改动。
 *
 * 接线:
 *   - env 锚定:工作区的环境选定(env-selection.json,kind='env')→
 *     config.environments 条目 → env_exec + boundary + output-guard +
 *     compaction(M1–M3 全部挂点);host 选定 → 不注册任何工具(结构性
 *     边界:宿主执行类工具根本不存在)。
 *   - 模型:payload 的 providerEnv+model → resolveLoopModelFromEnv;
 *     缺省 → resolveLoopModel(config 默认)。model.reasoning=true 时开
 *     thinking(v1 固定 'low' 档)。
 *   - 系统提示:每 turn 重组 = 基座段(env_exec 教学 + 当前锚定环境)+
 *     buildSystemPromptAppend 全量输出(chat 会话恒 security 场景,含安全
 *     五段;cron 走全局场景;蒸馏/研究记忆逐 turn 新鲜,能力清单走 30s
 *     缓存);组装失败落回基座段,不阻塞会话。
 *   - 队列(W1 改语义):busy 时 /chat/send 进 steering 队列(chat:steering-added),
 *     运行中 loop 经 pi getSteeringMessages 在 turn 间注入——纠偏直接打字;
 *     /chat/queue 保留 M4b FIFO 排队(queue:added isInFlight:false,turn done
 *     后自动接下一条)。stop 两队列同清(逐条 cancelled)。事件名/payload
 *     与 SDK 路径对齐(agent-session 的 queue:* 语义)。
 *   - chat:status(W1):turn 开始(running)/ done(idle)/ stop / reset
 *     时 broadcast,GUI 状态行数据源。
 *   - 会话跨重启(M4b):首个用户消息时 createSession(SessionStore)并把
 *     loopSessionId 写入会话元数据;sidecar 重启后 init 时按当前选定环境
 *     的分线映射(1.1.6 #4,env-sessions.json)找回对应 loop session,
 *     loop-sessions 读全量历史,回放与续跑同一 session。
 *   - 会话按环境分线(1.1.6 #4):workspace × 环境键 → loopSessionId 存
 *     ~/.zhishi/env-sessions.json(environment/env-sessions.ts);environment/select
 *     落盘后联动 switchEnvSession 切线(busy 拒绝,rewind/fork 同口径);
 *     reset 同步清当前环境键的映射条目。
 *   - cron 独立 invoke 通道(B2,1.2.6):cron 不再经单例的
 *     sendPiChatMessage/switchPiSession——invokePiSession 按目标 loop 线
 *     读历史、跑独立 runLoop、续存回同一条线(appendLoopMessages 有文件
 *     锁,与单例并发写不丢更新),全程不碰引擎的 sessionId/messages/
 *     steering/queue/busy,不广播 TUI 事件。single_session 的上下文延续
 *     由「读任务自己的 loop 线历史」承载,不需要切换引擎会话线——B2 的
 *      steering 混入 / TUI 重接强停 cron turn / env 映射回填错位三切面
 *     随之整体消失(详见 switchPiSession 的 B2 论证注释)。
 *   - rewind(M4b):/chat/rewind 按 userMessageId 截断 loop-sessions
 *     (追加日志,截断即时间回溯)并重建内存消息。
 *   - 图片(M4b):payload.images → pi user 消息的 image 块。
 *   - refs(W1,design-spec §6.4):payload.refs → refs.ts 解析(经 env 通道),
 *     grounding 段前置进 loop prompt(用户气泡仍显示原文)。
 *   - delegate_task(W1 接回生产):锚定环境后注册,深度限 1 结构性保证;
 *     生命周期广播 chat:subagent-started/finished,子 loop 工具事件
 *     映射 chat:subagent-tool-*。
 *
 * v1 已知限制:steering 注入为纯文本(图片不随
 * steering 进队列)。1.2.6 批次 B:steering 注入同步补 wire + replay
 * 广播(B6,保 rewind/fork 序数映射 1:1);turn done 时残留 steering
 * drain 到 FIFO 队首续跑(B5,pi 只在 turn 间轮询 steering,收尾不看)。
 * fork 已实现(forkPiChat 接 /chat/fork 路由,见下文)。
 */

import { randomUUID } from 'node:crypto';

import type { AgentMessage, AgentTool } from '@earendil-works/pi-agent-core';
import { isContextOverflow } from '@earendil-works/pi-ai';
import type { TextContent } from '@earendil-works/pi-ai';

import type { EnvironmentEntry } from '../../shared/config-types';
import type { ImagePayload } from '../../shared/types/image';
import type { SystemInitInfo } from '../../shared/types/system';
import { broadcast } from '../sse';
import { findEnvironmentEntry, listEnvironmentsWithBuiltin } from '../environment/registry';
import { execInEnvironment } from './env-exec';
import type { CampaignRuntimeDeps } from './campaign-runtime';
import { HOST_SELECTION } from '../environment/selection';
import {
  envKeyForSelection,
  findEnvKeyForLoopSession,
  getEnvSessionLine,
  loadEnvSessionsMap,
  normalizeWorkspaceKey,
} from '../environment/env-sessions';
import {
  bindLine,
  claimLineOwner,
  removeLineMapping,
  resolveBoundLine,
} from '../line/line-registry';
import {
  envEntryForEnvKey,
  resolveInvokeLineEnvFor,
  resolveInvokeWorkspace,
  resolveSessionEnvAnchor,
  resolveSessionEnvKey,
} from '../line/session-env';
import {
  INTERRUPTED_TURN_NOTE,
  PI_NO_PROVIDER_ERROR,
  isInterruptedTurnNote,
  sameMessageContent,
} from './chat-helpers';
export { chatSendErrorStatus, INTERRUPTED_TURN_NOTE, PI_NO_PROVIDER_ERROR } from './chat-helpers';
import { EngineRegistry, type LineAddress } from './engine-registry';
import { QueueController } from './queue-controller';
import { assemblePiSystemPrompt } from './prompt-assembler';
import { buildTurnStack } from './turn-tools';
import { drainBgNotes as drainBgNotesFrom } from './turn-notes';
import { recordGapEvents as writeGapEvents } from './turn-gaps';
import { persistSystemPromptRecord, persistTrajectory } from './turn-persist';
import { TurnRunner, type TurnHost } from './turn-runner';
import { reapBgOnLifecyclePoint } from './bg-lifecycle';
import { SERIAL_TOOL_CALL_RULE } from './turn-constants';
export { EMPTY_TURN_CONTINUE_LIMIT, EMPTY_TURN_CONTINUE_TEXT, SERIAL_TOOL_CALL_RULE } from './turn-constants';
// 1.8.7 P3b 双线制：线的归属元数据（owner/shared；persist/reset 的归属段
// 判定源；store 本体在 loop/line-ownership.ts）。

import type { InteractionScenario } from '../system-prompt';
import { collectSecurityCapabilities, resolveSessionDomain, type SecurityCapabilitiesData } from '../system-prompt-security';
import type { ResearchTaskKind } from '../../shared/research-kinds';
import { loadConfig } from '../utils/admin-config';
import {
  createSession,
  getSessionMetadata,
  getSessionsByAgentDir,
  updateSessionMetadata,
} from '../SessionStore';
import type { SessionMetadata } from '../types/session';
import { isMissionKind, MISSION_LABELS } from '../../shared/mission';
import type { ProviderEnv } from '../agent-session';
import { getInteractionScenario, setActiveSessionId } from '../agent-session';

import { makeBoundaryHook } from './boundary';
import { makeWindowTransform, WINDOW_OVERFLOW_RETRY_RATIO } from './window-transform';
import { estimateMessagesTokens } from 'zhishi-loop-core/context-manager';
import { runLoop } from 'zhishi-loop-core/loop';
import { makeOutputGuardHook } from 'zhishi-loop-core/output-guard';
import { clearRecallPins, getRecallPins } from './recall-pins';
import { RECALL_TOOL_NAME } from './recall';
import { parseChatRefs, resolveChatRefs } from './refs';
import { resolveLoopModel, resolveLoopModelFromEnv, type LoopModelResolution } from './pi-provider';
import {
  appendLoopMessages,
  loadLoopSession,
  markLoopSessionCompacted,
  newLoopSessionId,
  truncateLoopSession,
  forkLoopSession,
} from 'zhishi-loop-core/session';
import { DELEGATE_TASK_TOOL_NAME } from './subagent';
import { ENV_EXEC_TOOL_NAME, RESEARCH_LOG_TOOL_NAME, RESEARCH_ARCHIVE_TOOL_NAME } from './tools';
import { CODE_QUERY_TOOL_NAME } from './code-query';
import { emitTurnMetrics, type PromptSectionMetric } from './turn-metrics';
import { nowMs, elapsedMs } from '../utils/perf-trace';
import { INTEL_SEARCH_TOOL_NAME } from './intel';
import { EXPERT_DRAFT_TOOL_NAME, EXPERT_SEARCH_TOOL_NAME } from './expert';
import { formatDecisionInjectionContent, REQUEST_DECISION_TOOL_NAME, type DecisionMeta } from './decision';
import { DECLARE_COMPLETION_TOOL_NAME } from './declare-completion';
import { buildLoopWireMessages } from './wire-replay';
import { ENV_BG_TOOL_NAME } from './bg-exec';
import { initBgRegistry } from './bg-registry';
// 1.8.7 P2 身份贯穿：turn 起跑人捕获（send 时抓请求 actor，起跑时按线登记；
// turn 内产物——决策/纠正/claims/research 事件/boundary ask——按起跑人署名）。
import { currentActor, setTurnOriginator, type Actor } from '../auth/actor';
// 1.8.7 P5 团队大脑——环境占用登记（turn 起跑/收尾；in-memory，警告不阻断）。
import { claimEnv, releaseEnv, type OccupancyToken } from '../environment/occupancy';

// ---------------------------------------------------------------------------
// Types(原 module state 段的接口 + Send 段接口,class 语法要求上移至此)
// ---------------------------------------------------------------------------

export interface MessageWire {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  timestamp: string;
  /** role === 'tool' 时:工具名与成败(重放工具卡用)。 */
  name?: string;
  ok?: boolean;
  /** B5(1.2.6)— 来源队列项 id(steering/FIFO 归属追踪用;
   *  仅 user 消息可能携带;不上屏、不进持久化,纯内存标签)。 */
  queueId?: string;
  attachments?: {
    id: string;
    name: string;
    mimeType: string;
    isImage?: boolean;
  }[];
  // ---- 1.3.2 决策块(additive):user 消息带 kind='decision' 时为决策记录,
  // GUI 渲染琥珀决策块;TUI 走 default 忽略,现有字段形状不变。 ----
  kind?: 'decision';
  decisionId?: string;
  choice?: string;
  note?: string;
  expertRefs?: string[];
}

interface PiQueueItem {
  queueId: string;
  input: PiSendInput;
  /** W1 — refs 解析出的 grounding 段(send 时解析,随条目走)。 */
  grounding: string;
  /** P2 — send 时抓到的请求 actor(promote 成 turn 时登记为起跑人;
   *  缺省 = 起跑时现抓/LOCAL)。 */
  originator?: Actor;
}

export interface PiSendInput {
  text: string;
  images?: ImagePayload[];
  model?: string;
  providerEnv?: ProviderEnv;
  permissionMode?: string;
  /** W1(design-spec §6.4)— @ 引用数组(additive):[{type:'file',path}|{type:'env',id}|{type:'snapshot',name}|{type:'taskmd'}]。 */
  refs?: unknown;
  /**
   * 1.3.2 决策注入(additive):user 消息带决策记录——wire 落 kind:'decision'
   * 决策块,loop jsonl 落 decision marker(/chat/stream 重放可还原)。
   * 仅决策 respond 注入路径使用;普通 send/queue 不带。
   */
  decision?: DecisionMeta;
}

export interface PiSendResult {
  error?: string;
  queued?: boolean;
  queueId?: string;
  isInFlight?: boolean;
  /** W1 — true = 进了 steering 队列(运行中注入),区别于 FIFO 排队。 */
  steering?: boolean;
}

// ---------------------------------------------------------------------------
// 纯函数(不碰引擎实例状态,1.1.7 ② 收拢时留在 class 外)
// ---------------------------------------------------------------------------

// 轨迹完整性(单机/团队同规):起跑即落盘 + 中断注记 + 写失败可见
// ---------------------------------------------------------------------------

// Env anchoring(工作区环境选定 → 环境条目)
// ---------------------------------------------------------------------------

// W4：环境解析已抽到 line/session-env.ts；re-export 保持既有 import 面。
export {
  envEntryForEnvKey,
  resolveInvokeLineEnvFor,
  resolveInvokeWorkspace,
  resolveSessionEnv,
  resolveSessionEnvAnchor,
  resolveSessionEnvKey,
} from '../line/session-env';


/**
 * 溢出重试的强制压缩预算(1.2.7 活体实测修正):0.25 × 窗口。初版用 0
 * (无视阈值往死里压),活体证据是把 226K 估压到 6K 残渣——模型只剩 stub
 * 可读,回答质量劣化;0.25 既保证重试视图远小于窗口(装得下),又保留
 * 足够的当前阶段/key 段原文。
 */
// 1.7.2：FORCE_COMPACTION_RATIO 已随段级压缩退役删除——溢出兜底重试
// 改走窗口置换的收紧预算（window-transform.ts WINDOW_OVERFLOW_RETRY_RATIO）。

/**
 * 当前会话的交互场景。cron 心跳等显式设置的全局场景(agent-session
 * currentScenario,非 desktop)优先;否则恒为 security——pi 是安全研究员
 * harness 的唯一引擎,zhishi agent CLI 会话即安全研究场景(SDK 时代靠
 * 会话元数据 interactionScenario 恢复;pi 的绑定会话由引擎自建、不经
 * CLI 的 POST /sessions 元数据,故默认即 security,五段不再依赖元数据)。
 */
function resolvePiScenario(): InteractionScenario {
  const globalScenario = getInteractionScenario();
  return globalScenario.type === 'desktop' ? { type: 'security' } : globalScenario;
}

// ---------------------------------------------------------------------------
// Phase 3 — bg 进程回收挂载点(turn 结束 / 会话 reset)
// ---------------------------------------------------------------------------

/** 某 workspace 当前选定环境的分线绑定(environment/current 的 TUI 接线数据源)。
 *  P3b:归属段解析按请求 actor(ALS;无帧 = local)。 */
export function getEnvSessionBinding(
  workspace: string,
): { envKey: string; loopSessionId: string; sessionMetaId: string | null } | null {
  const envKey = resolveSessionEnvKey(workspace);
  const line = getEnvSessionLine(loadEnvSessionsMap(), workspace, envKey, { actor: currentActor().name });
  if (!line) return null;
  const meta = getSessionsByAgentDir(workspace).find(
    (s) => (s as { loopSessionId?: string }).loopSessionId === line.loopSessionId,
  );
  return { envKey, loopSessionId: line.loopSessionId, sessionMetaId: meta?.id ?? null };
}

/**
 * B2(1.2.6)— meta → loop 线的解析/愈合:B1 愈合逻辑的引擎无关版。
 * meta 存在且有 loopSessionId 绑定 → 返回该线;无绑定(cron new_session
 * 新建的 meta 不落 loopSessionId)→ 当场开新线并把绑定写回 meta;
 * meta 不存在 → null。不碰引擎单例的任何状态——cron invoke 通道与
 * switchPiSession 共用此解析。
 */
export async function ensureMetaLoopLine(metaId: string): Promise<string | null> {
  const meta = getSessionMetadata(metaId) as { loopSessionId?: string | null } | null;
  if (!meta) return null;
  if (meta.loopSessionId) return meta.loopSessionId;
  const loopId = newLoopSessionId();
  await updateSessionMetadata(metaId, { loopSessionId: loopId } as Partial<SessionMetadata>);
  return loopId;
}

// ---------------------------------------------------------------------------
// ChatEngine(1.1.7 ② — 原模块级 let 与导出函数的机械收拢;行为零变化)
// ---------------------------------------------------------------------------

class ChatEngine {
  // -------------------------------------------------------------------------
  // Engine switch 状态(原模块级 sdkDeprecationWarned)
  // -------------------------------------------------------------------------

  private sdkDeprecationWarned = false;

  // -------------------------------------------------------------------------
  // Instance state(原模块级 let,与 agent-session 同构的微型版)
  // -------------------------------------------------------------------------

  private agentDir = '';
  private sessionId = newLoopSessionId();
  private messages: MessageWire[] = [];
  private messageSeq = 0;
  private streamingAssistantId: string | null = null;
  /** 1.4.4 研究档案来源锚：当前轮 user 消息 id（仅交互线在 startPiTurn 写入；
   *  headless invoke 线的锚点 undefined 语义经 buildTurnStack 参数下传，
   *  不碰本字段——invoke 与交互 turn 并发时互不干扰）。 */
  private currentTurnUserMessageId: string | undefined;
  private systemInitInfo: SystemInitInfo | null = null;
  private busy = false;
  private currentAbort: AbortController | null = null;
  /** FIFO + steering 队列状态机（W4 抽出到 loop/queue-controller.ts）。 */
  private queues = new QueueController<PiQueueItem>();
  /** W4：回合执行逐步外移（当前承载 startPiTurn；runPiTurn 暂留本类经 host 暴露）。 */
  private readonly turnRunner = new TurnRunner(this as unknown as TurnHost);
  /** 1.6.7 R2 bg 完成回注缓冲：bg 进程结束（任何时刻）先进这里——turn 起跑
   *  前排干进 grounding（首跳 LLM 即见）；turn 中途到达的由 getSteeringMessages
   *  注入。此前完成信号只 broadcast 到 GUI 不进 loop，逼出 agent 的 sleep 轮询
   *  （轨迹实证：单会话 47 次、约 40% 墙钟纯等）。*/
  private pendingBgNotes: Array<{ tag: string; status: string; exitCode?: number }> = [];
  /** 1.6.8 M1：mission 变更待注入（idle 时改形态，下轮起跑进 grounding；
   *  busy 时走 steering 队列当轮生效——applyMissionChange）。 */
  private pendingMissionNotes: string[] = [];
  /** 1.6.9 #1：连续空产出 turn 计数（任何有内容的 turn 清零）与续跑标记。 */
  private emptyTurnStreak = 0;
  private pendingEmptyContinuation = false;
  /** SessionStore 里绑定的会话元数据 id(其 loopSessionId 字段 === sessionId)。 */
  private boundSessionMetaId: string | null = null;
  /** 轨迹完整性:当轮起跑即落盘的 user 消息记录——turn 收尾续存时按
   *  role+content 去重(doneMessages[0] 相同则丢弃,文件里 user 恰好一次;
   *  完成轮与旧版逐字节同序同内容)。同线的 turn 被 busy 闸串行,单槽足够。 */
  private turnStartPersisted: { sessionId: string; content: unknown; promise: Promise<boolean> } | null = null;
  /** I0：最近一次 assemblePiSystemPrompt 的分段字符数（仅观测，不参与决策）。 */
  private lastPromptSections: PromptSectionMetric[] = [];
  /** 1.1.6 #4 — 引擎当前所在的环境分线键(随 restore/switchEnvSession 更新;
   *  不逐次重读磁盘——select 落盘→切线的窗口内磁盘已超前于引擎)。 */
  private currentEnvKey: string = envKeyForSelection(HOST_SELECTION);
  /** 1.6.11 — mission 挂会话线（引擎态）：首条消息前就可设（战役入口语义——
   *  派任务前先定形态）；绑定 meta 后落盘持久化；恢复/切线时从 meta 回填。
   *  键 = 环境分线键（currentEnvKey 同族）。 */
  private lineMissions = new Map<string, string>();

  // -------------------------------------------------------------------------
  // P3b 多引擎：空闲回收的活跃度戳（注册表 sweep 只读;turn 收尾与注册表
  // 访问两路打戳——长跑 turn 结束不立刻被判「闲置 N 分钟」）
  // -------------------------------------------------------------------------

  private lastUsedAt = Date.now();

  /** 注册表访问/turn 收尾打戳。 */
  markUsed(): void {
    this.lastUsedAt = Date.now();
  }

  /** 距上次活动 ms（注册表 sweep 判据）。 */
  idleMs(now: number = Date.now()): number {
    return now - this.lastUsedAt;
  }

  /** 注册表 sweep 的 busy 判据（不组装 getPiAgentState 全量）。 */
  isEngineBusy(): boolean {
    return this.busy;
  }

  // -------------------------------------------------------------------------
  // Engine switch(M4c 硬切:恒 pi;sdk 请求一次性告警回落)
  // -------------------------------------------------------------------------

  /**
   * 引擎解析(M4c 硬切):SDK 引擎已删除,恒为 'pi'。
   * env ZHISHI_LOOP_ENGINE / config loopEngine 仍读取仅为兼容——显式请求
   * 'sdk' 时一次性告警并回落 pi(删除清单见 M4c 报告;硬切不允许残留
   * 死路径)。
   */
  resolveLoopEngine(
    env: NodeJS.ProcessEnv = process.env,
    configLoopEngine?: 'sdk' | 'pi',
  ): 'sdk' | 'pi' {
    const requested = env.ZHISHI_LOOP_ENGINE ?? configLoopEngine;
    if (requested === 'sdk' && !this.sdkDeprecationWarned) {
      this.sdkDeprecationWarned = true;
      console.warn('[pi-engine] sdk 引擎已删除(M4c),忽略 ZHISHI_LOOP_ENGINE/loopEngine=sdk,使用 pi 引擎');
    }
    return 'pi';
  }

  /** 引擎开关(M4c 后恒 true;保留签名以免路由点散改)。 */
  isPiEngine(env: NodeJS.ProcessEnv = process.env): boolean {
    return this.resolveLoopEngine(env, (loadConfig() as { loopEngine?: 'sdk' | 'pi' }).loopEngine) === 'pi';
  }

  /** W1 — GUI 状态行数据源(sse.ts 已注册 'chat:status'):状态变迁时广播。
   *  P3a:additive sessionId——状态属于本引擎当前线,P3b 按线分流的路由键。 */
  private broadcastChatStatus(): void {
    broadcast('chat:status', { sessionState: this.busy ? 'running' : 'idle', sessionId: this.sessionId }, { line: this.sessionId });
  }

  /** sidecar 启动时初始化;pi 引擎下尝试续接最近的 loop 会话。 */
  async initPiChatEngine(dir: string): Promise<void> {
    this.agentDir = dir;
    await this.restorePiSession();
    // Phase 3:bg 登记表落盘恢复(restore 内部读盘;文件缺失/损坏不抛错)。
    // 恢复的条目不清不杀——只是重新纳入回收链,下一次 turn 结束/reset
    // 仍能按 tag+pid 回收,不会变孤儿。不重播 chat:bg-started(TUI 侧
    // 状态行有自己的内存登记,重复广播反而制造重影)。
    initBgRegistry(dir);
  }

  /**
   * P3b 多引擎：按线惰性起引擎——注册表为某条非启动线建引擎时调用。
   * 与 initPiChatEngine 的差异(刻意)：直接装载指定 loop 线(不查环境分线
   * 映射——调用方已点名线);bg 登记表是 workspace 全局单例,启动引擎已
   * 初始化,这里不重装(重装会把登记表整个换新,丢掉别的线登记的条目)。
   * 全程同步读盘(loadLoopSession 裸读惯例),注册表 getOrCreate 保持同步。
   */
  initForLine(dir: string, loopSessionId: string): void {
    this.agentDir = dir;
    this.sessionId = loopSessionId;
    this.boundSessionMetaId = this.findBoundMetaId(loopSessionId);
    // currentEnvKey 反查分线映射(知道这条线挂在哪个环境键;persist/reset
    // 的归属段写盘要用);查不到留 host 缺省。
    const envKey = findEnvKeyForLoopSession(loadEnvSessionsMap(), dir, loopSessionId);
    if (envKey) this.currentEnvKey = envKey;
    const stored = loadLoopSession(loopSessionId);
    this.messages = this.loopMessagesToWire(this.withInterruptedTurnNote(loopSessionId, stored.messages));
    console.log(`[pi-engine] 惰性起引擎 loop=${loopSessionId}(${stored.messages.length} 条消息,meta=${this.boundSessionMetaId ?? '无'})`);
  }

  getPiAgentState(): {
    agentDir: string;
    sessionId: string;
    sessionState: string;
    hasInitialPrompt: boolean;
    loopEngine: string;
    /** 1.3.2 任务二 #2:环境锚(additive)——GUI 重连免 environment/current 绕行。 */
    environment: ReturnType<typeof resolveSessionEnvAnchor>;
  } {
    return {
      agentDir: this.agentDir,
      sessionId: this.sessionId,
      sessionState: this.busy ? 'running' : 'idle',
      hasInitialPrompt: this.messages.length > 0,
      loopEngine: 'pi',
      environment: resolveSessionEnvAnchor(this.agentDir),
    };
  }

  getPiMessages(): MessageWire[] {
    return this.messages;
  }

  getPiStreamingAssistantId(): string | null {
    return this.streamingAssistantId;
  }

  /** 1.4.4 研究档案：当前 loop 线 id（档案归属/查询按线走；未初始化 → ''）。 */
  getPiSessionId(): string {
    return this.sessionId;
  }

  getPiSystemInitInfo(): SystemInitInfo | null {
    return this.systemInitInfo;
  }

  // ---------------------------------------------------------------------------
  // 会话跨重启绑定(SessionStore.loopSessionId)
  // ---------------------------------------------------------------------------

  /** loop 消息 → 回放用 MessageWire(user/assistant/tool;thinking 段不重现)。
   *  1.3.3:还原逻辑收敛到 loop/wire-replay.ts::buildLoopWireMessages
   *  (历史面板 wire 端点 / 引擎恢复 / cold-history 三路径共用同一口径),
   *  本方法只负责实例续号。 */
  private loopMessagesToWire(loopMessages: AgentMessage[]): MessageWire[] {
    const wire = buildLoopWireMessages(loopMessages, this.messageSeq);
    this.messageSeq += wire.length;
    return wire;
  }

  /** 按 loopSessionId 反查 SessionStore 里绑定的会话元数据 id(无 → null)。 */
  private findBoundMetaId(loopId: string): string | null {
    const meta = getSessionsByAgentDir(this.agentDir).find(
      (s) => (s as { loopSessionId?: string }).loopSessionId === loopId,
    );
    return meta?.id ?? null;
  }

  /**
   * 中断轮次标记(轨迹完整性):恢复/重放装载的消息尾部若是孤立 user
   * 消息(无 assistant 跟随 = 上轮写到一半进程没了),追加一条系统注记
   * 并落盘。幂等:尾部已是注记则不重复追加。只在恢复/切线装载路径调用
   * (此刻该线无存活 turn)——turn 执行中的历史装载不调:起跑即落盘的
   * 当轮 user 会被误判成中断。
   */
  private withInterruptedTurnNote(sessionId: string, messages: AgentMessage[]): AgentMessage[] {
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'user' || isInterruptedTurnNote(last)) return messages;
    // 团队模式防误标:该线有别的 live 引擎正在跑 turn 时,尾部孤立 user
    // 多半是人家「起跑即落盘」的当轮消息,不是中断残骸——不补注记。
    const live = registry.getLive(sessionId);
    if (live && live !== this && live.isEngineBusy()) return messages;
    const note = { role: 'user', content: INTERRUPTED_TURN_NOTE, timestamp: Date.now() } as AgentMessage;
    console.warn(`[pi-engine] 检出中断轮次 loop=${sessionId}(尾部 user 消息无模型响应),补系统注记`);
    void persistTrajectory(sessionId, [note], undefined, '中断注记');
    return [...messages, note];
  }

  /** 分线映射写盘(1.1.6 #4):「当前环境键 → 当前 loopSessionId」。只在绑定
   *  存在时写——映射永不指向没有 SessionStore 绑定的线(新线的首次写盘点在
   *  ensureSessionBound 之后;切换前的旧线回填见 switchEnvSession)。
   *  P3b:写盘前补登线 owner(仅首次,不覆盖既有归属),行键带归属段。 */
  private async persistEnvSessionLine(): Promise<void> {
    if (!this.boundSessionMetaId || !this.agentDir) return;
    try {
      const actor = currentActor();
      await bindLine({
        workspace: this.agentDir,
        envKey: this.currentEnvKey,
        lineId: this.sessionId,
        actorName: actor.name,
        actorIsToken: actor.source === 'token',
      });
    } catch (err) {
      console.warn('[pi-engine] env-sessions 映射写盘失败:', err);
    }
  }

  /**
   * 启动恢复(1.1.6 #4 env-aware):按「当前选定环境」的分线映射续接对应
   * loop session;无映射/映射失效(文件没了或为空)→ 开新线。不再按「全
   * workspace 最新 meta」接线——分线语义下最新多半是别的环境的线,接了即串线。
   */
  private async restorePiSession(): Promise<void> {
    const envKey = resolveSessionEnvKey(this.agentDir);
    this.currentEnvKey = envKey;
    // P3b:归属段解析——启动 actor 恒 local(无 ALS 帧),私有键 → 共享键 →
    // 旧键(R3 回读),首个命中生效。
    const line = resolveBoundLine({ workspace: this.agentDir, envKey, actor: currentActor().name });
    if (!line) return;
    const stored = loadLoopSession(line.loopSessionId);
    if (stored.messages.length === 0) return;
    this.boundSessionMetaId = this.findBoundMetaId(line.loopSessionId);
    this.sessionId = line.loopSessionId;
    // 1.6.11：恢复回填 mission（meta → 线态；线态已有值不动）。
    if (this.boundSessionMetaId && !this.lineMissions.has(envKey)) {
      const m = getSessionMetadata(this.boundSessionMetaId)?.mission;
      if (isMissionKind(m)) this.lineMissions.set(envKey, m);
    }
    // B10(1.2.6):启动恢复出绑定后同步配置面会话标识——cron/sessions 路由
    // 经 getSessionId() 读它,不更新则恒为 initializeAgent 的随机 UUID(僵尸值)。
    if (this.boundSessionMetaId) setActiveSessionId(this.boundSessionMetaId);
    this.messages = this.loopMessagesToWire(this.withInterruptedTurnNote(line.loopSessionId, stored.messages));
    console.log(`[pi-engine] 续接环境分线 ${envKey}(loop=${this.sessionId},${stored.messages.length} 条消息,meta=${this.boundSessionMetaId ?? '无'})`);
  }

  /** 首个用户消息时建 SessionStore 会话并写入 loopSessionId 绑定。 */
  private async ensureSessionBound(firstUserText: string): Promise<void> {
    if (this.boundSessionMetaId) return;
    try {
      const meta = await createSession(this.agentDir, {
        title: firstUserText.slice(0, 30) || 'pi session',
        lastMessagePreview: firstUserText.slice(0, 100),
      });
      this.boundSessionMetaId = meta.id;
      await updateSessionMetadata(meta.id, { loopSessionId: this.sessionId } as Partial<typeof meta>);
      // 1.6.11：绑定建立时把线态 mission（首条消息前设的形态）落盘持久化。
      const lineMission = this.lineMissions.get(this.currentEnvKey);
      if (lineMission !== undefined) {
        await updateSessionMetadata(meta.id, { mission: lineMission } as Partial<typeof meta>);
      }
      // B10(1.2.6):绑定建立即写配置面会话标识(getSessionId 的消费者——cron
      // execute-sync 回报/skip-switch、sessions 路由 in-memory 合并——都读它)。
      setActiveSessionId(meta.id);
      // 1.1.6 #4:绑定建立后同步分线映射(新线的写盘点——确保映射指向真实
      // 存在的线,而不是切换时先写一个尚无绑定的 sessionId)。
      await this.persistEnvSessionLine();
    } catch (err) {
      console.warn('[pi-engine] SessionStore 绑定失败(会话不跨重启,其余功能正常):', err);
    }
  }

  // ---------------------------------------------------------------------------
  // Send / queue / stop / reset / rewind
  // ---------------------------------------------------------------------------

  /**
   * refs → grounding 段(send 时经 env 通道解析;解析失败告警并降级为空,
   * 不阻塞发送——单项失败已在 refs 模块内注明)。
   * 审查 #1:env 取本线绑定锚(currentEnvKey),与 turn 执行栈同一现场——
   * 不读工作区全局选择,否则 refs 解析环境与工具执行环境可能分属两线。
   */
  private async resolveInputGrounding(input: PiSendInput): Promise<string> {
    const parsed = parseChatRefs(input.refs);
    if (parsed.refs.length === 0 && parsed.invalid.length === 0) return '';
    try {
      return await resolveChatRefs(parsed, {
        env: envEntryForEnvKey(this.currentEnvKey),
        environments: listEnvironmentsWithBuiltin(loadConfig()),
      });
    } catch (err) {
      console.warn('[pi-engine] refs 解析失败(按无 refs 发送):', err);
      return '';
    }
  }

  /** 模型解析 + 启动 turn(send/queue 两入口共用;调用前须确认 !busy)。
   *  originator(P2):本条消息的请求 actor——起跑时登记为本线起跑人。 */
  private startResolvedTurn(input: PiSendInput, grounding: string, queueId?: string, originator?: Actor): PiSendResult {
    const resolution = input.providerEnv
      ? resolveLoopModelFromEnv(input.providerEnv, input.model ?? '')
      : resolveLoopModel();
    if (!resolution) {
      return { error: PI_NO_PROVIDER_ERROR };
    }
    this.startPiTurn(input, resolution, grounding, queueId, originator);
    return { queued: false, isInFlight: true, queueId };
  }

  /**
   * /chat/send 的 pi 路径(W1 steering 语义,design-spec §6.1 纠偏档):
   * busy 时**不再 FIFO 排队**,改为注入运行中 loop 的 steering 队列
   * (chat:steering-added),pi 在 turn 间把消息注入对话,模型直接响应——
   * 「纠偏直接打字」。FIFO 排队入口(/chat/queue)已删除。
   */
  async sendPiChatMessage(input: PiSendInput): Promise<PiSendResult> {
    const text = input.text.trim();
    const hasImages = !!input.images && input.images.length > 0;
    if (!text && !hasImages) return { error: 'Message must have text or images.' };

    // 1.9.6：真实用户消息复位空产出计数——streak 原先只在「有产出的回合」清零，
    // 用户停车后反复手敲「继续」时计数无限累加（2→3→4…），报错语义失真；
    // 用户已发新指令，模型下一回合再空应算作新 streak 的第 1 次。合成续跑消息
    // 走 startResolvedTurn 直通（不过本方法），不受影响。
    this.emptyTurnStreak = 0;

    const grounding = await this.resolveInputGrounding(input);

    // B5(1.2.6):queueId 恒分配(直接开 turn 的也带)——steering/FIFO 排队
    // 与 wire 消息归属的关联键(queue:* 事件族按它对账)。
    const queueId = randomUUID();
    // P2:send 时抓请求 actor(此时仍在请求 ALS 帧内)——直接起跑/steering
    // 排队/FIFO 兜底三条路都按发起人署名。
    const originator = currentActor();
    if (this.busy) {
      this.queues.pushSteering({ queueId, input, grounding, originator });
      broadcast('chat:steering-added', { queueId, messageText: text.slice(0, 100), sessionId: this.sessionId }, { line: this.sessionId });
      console.log(`[pi-engine] 消息进 steering 队列 queueId=${queueId}(深度=${this.queues.steeringLength})`);
      return { queued: true, queueId, isInFlight: false, steering: true };
    }

    return this.startResolvedTurn(input, grounding, queueId, originator);
  }

    private async assemblePiSystemPrompt(
    env: EnvironmentEntry | null,
    // B2(1.2.6):调用方可显式指定场景(cron invoke 通道直接传 cron 场景,
    // 不吃全局 currentScenario 的 set/reset 时序);缺省读全局(交互 turn)。
    scenario: InteractionScenario = resolvePiScenario(),
    // 1.2.7(§三):域判定的内容信号源——最近消息扫描(配方默认 + 内容信号
    // 动态修正,见 resolveSessionDomain);缺省空数组 = 纯配方默认(1.2.4 语义)。
    historyMessages: readonly AgentMessage[] = [],
    // 1.2.7(域补丁):调用方已算好 caps/domain 时透传(同一 turn 内域判定只有
    // 一个事实源——buildTurnStack 的子代理分域与系统提示分域必须同值)。
    precomputed?: { caps?: SecurityCapabilitiesData; domain?: ResearchTaskKind },
    // 1.4.4(研究档案):本 turn 的 loop 线(缺省读 this.sessionId)。
    archiveSessionId?: string,
  ): Promise<string> {
    const result = await assemblePiSystemPrompt({
      env,
      scenario,
      historyMessages,
      ...(precomputed ? { precomputed } : {}),
      ...(archiveSessionId ? { archiveSessionId } : {}),
      agentDir: this.agentDir,
      sessionId: this.sessionId,
      lineMission: this.lineMissions.get(this.currentEnvKey),
      boundSessionMetaId: this.boundSessionMetaId,
    });
    this.lastPromptSections = result.sections;
    return result.prompt;
  }

/**
   * 1.6.7 R2：排干 bg 完成缓冲。grounding 模式返回合成文本块（进 prompt 不进
   * 气泡）；steering 模式返回逐条文本（调用方负责 wire/replay 纪律）。
   */
  private drainBgNotes(mode: 'grounding'): string;
  private drainBgNotes(mode: 'steering'): string[];
  private drainBgNotes(mode: 'grounding' | 'steering'): string | string[] {
    return mode === 'grounding'
      ? drainBgNotesFrom(this.pendingBgNotes, 'grounding')
      : drainBgNotesFrom(this.pendingBgNotes, 'steering');
  }

  /** 当前 turn done 后自动接下一条(SDK 的 promote 语义,queue:added isInFlight:true)。 */
  private promotePiQueue(): void {
    const next = this.queues.shiftFifo();
    if (!next) return;
    broadcast('queue:added', {
      queueId: next.queueId,
      messageText: next.input.text.trim().slice(0, 100),
      isInFlight: true,
      sessionId: this.sessionId,
    }, { line: this.sessionId });
    console.log(`[pi-engine] 自动接下一条 queueId=${next.queueId}(剩余=${this.queues.fifoLength})`);
    // startResolvedTurn 同步返回;解析失败(模型不可用)时报错并继续 promote。
    const attempt = (): void => {
      const result = this.startResolvedTurn(next.input, next.grounding, next.queueId, next.originator);
      if (result.error) {
        console.error('[pi-engine] 队列消息启动失败:', result.error);
        broadcast('chat:message-error', result.error, { line: this.sessionId });
        this.promotePiQueue();
      }
    };
    try {
      attempt();
    } catch (err) {
      console.error('[pi-engine] 队列消息启动失败:', err);
      broadcast('chat:message-error', err instanceof Error ? err.message : String(err), { line: this.sessionId });
      this.promotePiQueue();
    }
  }

  /** 启动一个 turn(fire-and-forget);调用前须确认 !busy。
   *  queueId(B5):本条消息的来源队列项 id——记入 wire 用户消息
   *  (queue:* 事件族按它对账)。
   *  originator(P2):本条消息的请求 actor——起跑即按快照线登记为起跑人;
   *  缺省(空产出续跑等引擎自生 turn)不动登记表,沿用本线已有归属。 */
  private startPiTurn(input: PiSendInput, resolution: LoopModelResolution, grounding: string, queueId?: string, originator?: Actor): void {
    this.turnRunner.start(input, resolution, grounding, queueId, originator);
  }

  /** TurnHost 端口：当前交互场景（cron 全局场景优先，desktop → security）。 */
  resolvePiScenario(): InteractionScenario {
    return resolvePiScenario();
  }

  private buildTurnStack(
    env: EnvironmentEntry | null,
    resolution: LoopModelResolution,
    toolNames: string[],
    broadcastEvents: boolean,
    sessionId: string,
    // 1.2.7(域补丁):会话域——子代理继承主 agent 的域。
    domain?: ResearchTaskKind,
    // 1.4.4 档案来源锚取值闭包:交互 turn 读引擎字段;headless invoke 恒 undefined。
    getAnchorMessageId: () => string | undefined = () => this.currentTurnUserMessageId,
    // 1.7.5:headless 线的工作区显式锚（auto-run 传 record.workspace）。
    workspaceAnchor?: string,
  ): {
    tools: AgentTool[];
    beforeToolCall: ReturnType<typeof makeBoundaryHook>;
    afterToolCall: ReturnType<typeof makeOutputGuardHook>;
    blockedToolNames: string[];
  } {
    return buildTurnStack({
      env,
      resolution,
      toolNames,
      broadcastEvents,
      sessionId,
      ...(domain !== undefined ? { domain } : {}),
      getAnchorMessageId,
      ...(workspaceAnchor !== undefined ? { workspaceAnchor } : {}),
      agentDir: this.agentDir,
      pendingBgNotes: this.pendingBgNotes,
    });
  }

  /**
   * 能力缺口埋点(对齐原 SDK turn 完成点 logGapEvent 的 schema):
   * 幻觉工具(白名单外 toolName 被拦)= 模型想要不存在的能力;
   * 上游 unknown skill/tool 错误 = provider 侧缺口。
   * B3(1.2.6):context 由调用方传入 turn 起跑快照线,不动态读 this.sessionId。
   */
  private recordGapEvents(failed: string | null, blockedToolNames: string[], turnSessionId: string): void {
    writeGapEvents(failed, blockedToolNames, turnSessionId);
  }

  /** B2(1.2.6):引擎当前线的只读快照(cron 无 sessionId 时「跟随当前线」
   *  语义的数据源)。只读——invoke 通道据此写同一条线而不动引擎状态。 */
  getPiCurrentSessionRef(): { loopSessionId: string; sessionMetaId: string | null } {
    return { loopSessionId: this.sessionId, sessionMetaId: this.boundSessionMetaId };
  }

  /**
   * 1.3.2 决策注入——把人的决定作为 user 消息注入回 loop,复用 steering/
   * 直发通道的全部既有语义(B3 turn 快照线、B6 补 wire):
   *   - 归属线 = 当前引擎线(decision.sessionId):走 sendPiChatMessage——
   *     busy 进 steering(pi 在 turn 间轮询注入,随 done.messages 持久化),
   *     闲时直发新 turn;wire 决策块 + broadcast 与普通消息同路径;
   *   - 跨线(决策来自 cron invoke 等 headless 线):走 invokePiSession 独立
   *     通道注入到那条线(jsonl 持久化,不动引擎单例,不串线)。
   */
  async injectDecision(decision: {
    decisionId: string;
    sessionId: string;
    question?: string;
    choice: string;
    note?: string;
    expertRefs?: string[];
  }): Promise<{ success: boolean; error?: string }> {
    const meta: DecisionMeta = {
      decisionId: decision.decisionId,
      choice: decision.choice,
      ...(decision.note ? { note: decision.note } : {}),
      ...(decision.expertRefs && decision.expertRefs.length > 0 ? { expertRefs: decision.expertRefs } : {}),
    };
    const text = formatDecisionInjectionContent(decision);
    if (decision.sessionId !== this.sessionId) {
      // 跨线:headless 注入到正确的那条线(读其历史、续存回同一条线)。
      const r = await invokePiSession({ text, decision: meta }, { loopSessionId: decision.sessionId });
      return { success: !r.error, ...(r.error ? { error: r.error } : {}) };
    }
    const result = await this.sendPiChatMessage({ text, decision: meta });
    if (result.error) return { success: false, error: result.error };
    return { success: true };
  }

  /**
   * invoke 线的环境锚解析(审查 #1):目标线已在 env-sessions 映射里挂过
   * 环境键 → 按该键解析(映射即线的环境锚,战役介入/cron 跨线 invoke 不
   * 再吃全局选择);无映射(全新一次性线)→ 回落工作区选择(创线语义)。
   * 映射命中但条目已删/键为 host → null(线锚如此,不拿全局选择顶替)。
   */
  private resolveInvokeLineEnv(loopSessionId: string | undefined, workspace: string): EnvironmentEntry | null {
    return resolveInvokeLineEnvFor(workspace, loopSessionId);
  }

  /**
   * B2(1.2.6)— cron 独立 invoke 通道:对指定 loop 线跑一次完整 agent turn
   * (读该线历史 → runLoop 带全套工具/边界/审计/压缩 → 新增消息续存回同一
   * 条线),全程不碰引擎单例的 sessionId/messages/steering/queue/busy,不广播
   * 任何 TUI 事件(headless)。与单例写同一条线时靠 appendLoopMessages 的
   * 文件锁串行化,无丢更新(历史快照各自为政,与旧「cron 跟随当前线」语义
   * 一致,但不再互相杀 turn、不再混 steering)。
   *
   * 与单例 turn 的差异(刻意):
   *   - 无 steering(headless 没有纠偏方)、无 SSE 广播、无 wire 回放;
   *   - scenario 由调用方显式传入(cron 场景),不吃全局 currentScenario 的
   *     set/reset 时序(异步 execute 路径旧有时序窗:reset 先于系统提示组装);
   *   - 答案取 done.messages 里最后一条 assistant 的文本(多跳 turn 拼接的
   *     fullText 只是兜底);
   *   - timeoutMs 到期按失败返回但【不中断】loop(「等结果,不是取消」
   *     语义)——loop 在后台跑完并自行续存。
   */
  async invokePiSession(
    input: PiSendInput,
    options: {
      /** 目标 loop 线;缺省 → 一次性新线(仍落盘,可审计)。 */
      loopSessionId?: string;
      /** 显式交互场景(cron 传 cron 场景);缺省读全局(与交互 turn 同)。 */
      scenario?: InteractionScenario;
      /** 调用方等待上限;到期返回 error 但 loop 继续在后台跑完。 */
      timeoutMs?: number;
      /** I2：外部停止信号（auto-run stop）→ abort 当前 invoke。 */
      signal?: AbortSignal;
      /**
       * 1.7.1:显式环境锚(auto-run 传 record.envKey)——headless 线不依赖
       * 工作区交互选择(CLI 启动的 run 从不写选择存储,缺这个 env_exec/
       * env_bg 工具不会注册,模型「无 env_exec 工具」实机实证)。缺省 =
       * 现状(工作区选择存储)。
       */
      envKey?: string;
      /**
       * 1.7.5:显式工作区锚(auto-run 传 record.workspace)——research_log
       * 事件归属。缺省回落引擎 agentDir（交互线正确；headless 全局引擎的
       * agentDir 是临时目录，不锚 = 事件戳错地方,报告导出/空转检测全瞎）。
       */
      workspaceAnchor?: string;
      /**
       * S6：本 invoke 的工作区意图（cron 传任务工作区；auto-run 可传
       * record.workspace）。用于**环境锚解析**（env-sessions 映射 + 工作区环境
       * 选定）与安全能力收集——这两处原来吃引擎的 `this.agentDir`，对
       * "任务在 A、sidecar 起在 B"的场景会静默挂到 B 的环境上。
       *
       * 缺省 / 空串 → 逐字节回落 `this.agentDir`（交互线与老调用方行为不变）。
       */
      workspace?: string;
    } = {},
  ): Promise<{ text: string; error?: string; loopSessionId: string }> {
    const invokeStartedAt = Date.now();
    const loopSessionId = options.loopSessionId ?? newLoopSessionId();
    const invokeAbort = new AbortController();
    const onExternalAbort = () => invokeAbort.abort();
    if (options.signal) {
      if (options.signal.aborted) invokeAbort.abort();
      else options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    // P2:headless invoke 线同样登记起跑人——调用点若仍在请求 ALS 帧内
    // (cron execute-sync / auto-run runner 链)抓到的是请求 actor,
    // 否则 LOCAL_ACTOR;turn 内产物按此署名。
    setTurnOriginator(loopSessionId, currentActor());
    // P3b 修复：headless 铸造新线即登 owner（与交互线同一纪律——归属
    // 只在 persistEnvSessionLine 写的话，headless 线永远「归属未知」）。
    // 仅 token actor 才写归属（local 的线保持「归属未知」旧语义）。
    if (!options.loopSessionId) {
      await claimLineOwner({
        lineId: loopSessionId,
        actorName: currentActor().name,
        actorIsToken: currentActor().source === 'token',
      });
    }
    const resolution = input.providerEnv
      ? resolveLoopModelFromEnv(input.providerEnv, input.model ?? '')
      : resolveLoopModel();
    if (!resolution) {
      return { text: '', error: PI_NO_PROVIDER_ERROR, loopSessionId };
    }
    // 审查 #1:环境锚归属线——显式 envKey(auto-run 1.7.1)优先;否则按目标
    // 线的 env-sessions 映射反查该线绑定的环境键(战役介入回合/cron 跨线
    // invoke 的线已绑定环境锚,工作区全局选择不许覆盖);线无映射(全新线,
    // 尚未写映射)才回落全局选择——选择只用于选线/创线。
    // S6：本 invoke 的工作区（未传/空串 → 引擎 agentDir，交互线逐字节不变）。
    const invokeWorkspace = resolveInvokeWorkspace(options.workspace, this.agentDir);
    const env = options.envKey
      ? findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), options.envKey) ?? null
      : this.resolveInvokeLineEnv(options.loopSessionId, invokeWorkspace);
    // 1.8.7 P5 环境占用：headless invoke 线同样登记（起跑人 + 本线），run
    // 完成即释放（含 timeoutMs detach 后后台跑完——占用跟到真实收尾）。
    const invokeOccupancyToken: OccupancyToken | null = env
      ? claimEnv(env.id, { by: currentActor().name, line: loopSessionId })
      : null;
    // 1.2.7(域补丁):与交互 turn 同——域判定一次算出,执行栈与系统提示共用。
    const scenario = options.scenario ?? resolvePiScenario();
    const toolNames = [
      ...(env ? [ENV_EXEC_TOOL_NAME, ENV_BG_TOOL_NAME, DELEGATE_TASK_TOOL_NAME, CODE_QUERY_TOOL_NAME] : []),
      RESEARCH_LOG_TOOL_NAME,
      RESEARCH_ARCHIVE_TOOL_NAME,
      INTEL_SEARCH_TOOL_NAME,
      EXPERT_SEARCH_TOOL_NAME,
      EXPERT_DRAFT_TOOL_NAME,
      // 1.7.7(auto-redesign §1):auto-run 线不注册 request_decision——模型没有
      // 问询通道,遇歧义自行决策并把问题与假设记档案(Q# 未决问题)。
      ...(scenario.type === 'auto-run' ? [] : [REQUEST_DECISION_TOOL_NAME]),
      DECLARE_COMPLETION_TOOL_NAME,
      RECALL_TOOL_NAME,
    ];
    const invokeHistoryLoadStart = nowMs();
    const storedInvoke = loadLoopSession(loopSessionId);
    const invokeHistoryLoadMs = elapsedMs(invokeHistoryLoadStart);
    // 轨迹完整性:invoke turn 起跑即落盘 user 消息(与交互 turn 同规——
    // headless 线被杀同样不能连驱动消息都丢)。历史装载摘掉它(防 context
    // 重复),收尾续存按 role+content 去重(防文件重复)。
    const invokeStartUser: AgentMessage = input.decision
      ? { role: 'user', content: input.text.trim(), timestamp: Date.now(), decision: input.decision } as AgentMessage
      : { role: 'user', content: input.text.trim(), timestamp: Date.now() } as AgentMessage;
    const invokeStartWrite = persistTrajectory(
      loopSessionId,
      [invokeStartUser],
      { model: resolution.modelId, providerId: resolution.providerId },
      'invoke 起跑',
    );
    let history = storedInvoke.messages;
    {
      const lastMsg = history[history.length - 1] as { role?: string; content?: unknown } | undefined;
      if (lastMsg?.role === 'user' && sameMessageContent(lastMsg.content, (invokeStartUser as { content: unknown }).content)) {
        history = history.slice(0, -1);
      }
    }
    const caps = scenario.type === 'security' || scenario.type === 'auto-run'
      // S6：与 env 解析用同一个工作区（顺带一致，别留半套）。
      ? await collectSecurityCapabilities(invokeWorkspace)
      : undefined;
    const domain = caps ? resolveSessionDomain(history, caps) : undefined;
    const { tools, beforeToolCall, afterToolCall, blockedToolNames } =
      // 1.4.4 档案来源锚:headless 线无 wire user 消息,锚恒 undefined——
      // 经参数下传,不碰引擎单例字段(A1-2)。
      this.buildTurnStack(
        env,
        resolution,
        toolNames,
        false,
        loopSessionId,
        domain,
        () => undefined,
        // S6：research_log 归属锚 = 显式锚 > 本 invoke 工作区 > engine agentDir。
        options.workspaceAnchor ?? invokeWorkspace,
      );
    const invokeAssembleStart = nowMs();
    let systemPrompt = await this.assemblePiSystemPrompt(
      env,
      scenario,
      // A2-2(1.5.4):与交互 turn 同——注入锚点补当前轮用户消息。
      [...history, { role: 'user', content: input.text.trim(), timestamp: Date.now() } as AgentMessage],
      { caps, domain },
      loopSessionId,
    );
    // provider 级串行工具调用(与交互 turn 同规,见 SERIAL_TOOL_CALL_RULE)。
    if (resolution.serialToolCalls) systemPrompt += `\n\n${SERIAL_TOOL_CALL_RULE}`;
    // 系统提示落盘(轨迹完整性,与交互 turn 同规):先于本批消息、先于
    // LLM 调用;hash 去重,不变不写。
    const invokeAssembleMs = elapsedMs(invokeAssembleStart);
    const invokePromptSections = this.lastPromptSections;
    await persistSystemPromptRecord(loopSessionId, systemPrompt, storedInvoke.systemPrompts, history.length);
    const contextWindow = resolution.model.contextWindow || 200_000;
    // 1.5.3:与交互 turn 同一接线——meta 校准系数 + 收割 options;压缩
    // 轮次由 onCompactMark 打标,不学习(锚被污染)。
    let compactedThisTurn = false;
    const onCompactMark = () => {
      compactedThisTurn = true;
      void markLoopSessionCompacted(loopSessionId).catch(() => {});
    };
    const transformContext = makeWindowTransform(
      {
        contextWindow,
        systemPromptChars: systemPrompt.length,
        sessionId: loopSessionId,
        persistedMessageCount: history.length,
        pinnedRanges: () => getRecallPins(loopSessionId),
      },
      onCompactMark,
    );

    const run = async (): Promise<{ text: string; error?: string }> => {
      let fullText = '';
      let doneMessages: AgentMessage[] = [];
      let failed: string | null = null;
      let invokeToolCallCount = 0;
      // 1.2.7(§四) 溢出兜底:与单例 turn 同语义——isContextOverflow 命中则
      // 强制压缩(FORCE_COMPACTION_RATIO)重跑一次,限 1 次;headless 无广播要裁决。
      let overflowRetried = false;
      for (;;) {
        fullText = '';
        doneMessages = [];
        failed = null;
        const attemptTransform = overflowRetried
          ? makeWindowTransform(
              {
              contextWindow,
              systemPromptChars: systemPrompt.length,
              targetRatio: WINDOW_OVERFLOW_RETRY_RATIO,
              persistedMessageCount: history.length,
              pinnedRanges: () => getRecallPins(loopSessionId),
            },
              onCompactMark,
            )
          : transformContext;
        for await (const event of runLoop({
          ...(input.decision
            ? { messages: [{ role: 'user', content: input.text.trim(), timestamp: Date.now(), decision: input.decision } as AgentMessage] }
            : { prompt: input.text.trim() }),
          history,
          systemPrompt,
          model: resolution.model,
          models: resolution.models,
          getApiKey: resolution.getApiKey,
          tools,
          beforeToolCall,
          afterToolCall,
          signal: invokeAbort.signal,
          transformContext: attemptTransform,
          reasoning: resolution.model.reasoning ? 'low' : undefined,
        })) {
          if (event.type === 'text-delta') fullText += event.delta;
          if (event.type === 'tool-call') invokeToolCallCount += 1;
          if (event.type === 'error') failed = event.error;
          if (event.type === 'done') doneMessages = event.messages;
        }
        const lastAssistantMsg = [...doneMessages].reverse().find((m) => m.role === 'assistant');
        const willRetry = !overflowRetried && !!failed && !!lastAssistantMsg
          && !invokeAbort.signal.aborted
          && isContextOverflow(lastAssistantMsg, contextWindow);
        if (!willRetry) break;
        overflowRetried = true;
        console.warn(`[pi-engine] invoke 上下文溢出(${failed ?? 'unknown'}),强制压缩后重试本 turn(限 1 次)`);
      }
      // 1.5.3 校准学习（与交互 turn 同口径）：未压缩轮次才学,钳 [0.8, 6]。
      // 分子(末次调用实测 input)含当轮新增,分母同口径取 history + doneMessages。
      let learnedCalibration: number | undefined;
      const lastUsageMsg = [...doneMessages].reverse().find((m) => m.role === 'assistant');
      if (lastUsageMsg?.usage && !compactedThisTurn) {
        const heuristic = estimateMessagesTokens([...history, ...doneMessages], systemPrompt.length);
        const u = lastUsageMsg.usage;
        const real = u.input + u.cacheRead + u.cacheWrite;
        if (heuristic > 0 && real > 0) {
          const c = real / heuristic;
          if (Number.isFinite(c)) learnedCalibration = Math.min(6, Math.max(0.8, c));
        }
      }
      if (doneMessages.length > 0) {
        // 轨迹完整性去重(与交互 turn 同口径):起跑即落盘的 user 只留一次;
        // 起跑写失败/首条非同 content user → 全量照写,宁重复不丢。
        let batch = doneMessages;
        const startOk = await invokeStartWrite;
        const first = batch[0] as { role?: string; content?: unknown };
        if (startOk && first?.role === 'user' && sameMessageContent(first.content, (invokeStartUser as { content: unknown }).content)) {
          batch = batch.slice(1);
        }
        if (batch.length > 0) {
          await persistTrajectory(
            loopSessionId,
            batch,
            { model: resolution.modelId, providerId: resolution.providerId, tokenCalibration: learnedCalibration },
            'invoke 收尾',
          );
        }
      }
      // 与单例 turn 收尾同款的挂点(缺口埋点/bg 回收),目标都是本条线。
      // 标题钩子对 invoke 线跳过(headless 线无 SessionStore 元数据可标,
      // 且其 generateAndApplyTitle 尾段会 broadcast chat:session-title-changed
      // ——invoke 契约零广播);bg 回收照做但不广播(broadcast:false)。
      this.recordGapEvents(failed, blockedToolNames, loopSessionId);
      // 1.6.0:按归属线回收——只杀本 invoke 线发起的 bg,交互线的不连坐。
      void reapBgOnLifecyclePoint('turn-end', { broadcast: false, ownerSessionId: loopSessionId });
      const lastAssistant = [...doneMessages].reverse().find((m) => m.role === 'assistant');
      const text = lastAssistant
        ? lastAssistant.content.filter((c): c is TextContent => c.type === 'text').map((c) => c.text).join('\n')
        : fullText;
      emitTurnMetrics({
        turnId: loopSessionId,
        scenario: scenario.type,
        envId: env?.id ?? 'none',
        providerId: resolution.providerId ?? 'unknown',
        modelId: resolution.modelId,
        status: failed && !invokeAbort.signal.aborted ? 'error' : invokeAbort.signal.aborted ? 'skipped' : 'ok',
        durationMs: Date.now() - invokeStartedAt,
        historyMessages: history.length,
        newMessages: doneMessages.length,
        toolCalls: invokeToolCallCount,
        promptChars: systemPrompt.length,
        assembleMs: invokeAssembleMs,
        historyLoadMs: invokeHistoryLoadMs,
        compacted: compactedThisTurn,
        emptyTurn: false,
        continued: false,
        hitOutputLimit: (lastAssistant as { stopReason?: string } | undefined)?.stopReason === 'length',
        domain,
        usage: lastUsageMsg?.usage ?? undefined,
        sections: invokePromptSections,
      });
      return failed ? { text, error: failed } : { text };
    };

    // run 不抛(runLoop 以 error 事件收尾,续存已 catch);再包一层保险,
    // detach(超时)路径也不留 unhandled rejection。
    const safeRun = run().then(
      (r) => r,
      (err): { text: string; error: string } => ({ text: '', error: err instanceof Error ? err.message : String(err) }),
    );
    // I2：run 结束后解绑外部停止信号，避免长生命周期 signal 累积监听。
    void safeRun.finally(() => {
      options.signal?.removeEventListener('abort', onExternalAbort);
    });
    // 1.8.7 P5：invoke 线真实收尾（含 detach 后后台跑完）即释放占用。
    if (invokeOccupancyToken) {
      const token = invokeOccupancyToken;
      void safeRun.finally(() => releaseEnv(token.envId, token));
    }
    if (!options.timeoutMs) {
      return { ...(await safeRun), loopSessionId };
    }
    const outcome = await Promise.race([
      safeRun,
      new Promise<null>((r) => setTimeout(() => r(null), options.timeoutMs)),
    ]);
    if (outcome === null) {
      return { text: '', error: `等待 turn 完成超时(${options.timeoutMs}ms)`, loopSessionId };
    }
    return { ...outcome, loopSessionId };
  }

  /**
   * /sessions/switch 的 pi 路径:切到 SessionStore 里另一条会话
   * (其 loopSessionId 指向的 loop-sessions 文件),重建回放。
   * 1.2.6(B1):meta 无 loopSessionId 绑定(cron new_session 新建)时
   * 当场开新线并绑定;只有 meta 不存在才返回 false。
   *
   * B2(1.2.6)论证:本函数刻意【不】刷新 env-sessions 映射与 currentEnvKey。
   * 分线映射(workspace × envKey → loopSessionId)的所有权在环境选定流
   * (environment/select → switchEnvSession / restore / persistEnvSessionLine /
   * reset);/sessions/switch 是「按 meta 开任意会话」的显式动作,目标会话
   * 可能属于任何环境线(或 fork 线)——把它的 sessionId 钉进「当前 envKey」
   * 映射正是 B2c 的错位污染;反过来把 currentEnvKey 改成「目标线的环境」
   * 则会让环境选定落盘状态与引擎认知脱节(select 并没发生)。1.2.6 起 cron
   * 走 invokePiSession 独立通道,不再经本函数切引擎,B2b(TUI 重接幂等闸
   * 不命中 → 强停 cron turn)/B2c(旧线回填写错映射)的 cron 切面随之消失。
   */
  async switchPiSession(metaId: string): Promise<boolean> {
    // 已在当前会话:幂等返回——不重建回放、更不要 busy 强停(TUI 启动会按
    // 环境分线映射重接当前会话,误伤进行中的 turn,如 cron)。
    if (metaId === this.boundSessionMetaId) return true;
    if (this.busy) this.stopPiChat();
    // B1 愈合走 ensureMetaLoopLine(B2 抽出的引擎无关版,cron invoke 通道
    // 同用):meta 存在但无 loopSessionId 绑定(cron new_session 的
    // createSession 不落 loopSessionId,唯一写入点是 ensureSessionBound——
    // 而绑定建立以引擎已在这条线上为前提,死锁)→ 当场开新线并绑定,而非
    // 返回 false 让调用方 500。reset 解绑过的 meta 走同一路径愈合(重开新线)。
    // 分线语义(1.1.6)不变:env-sessions 映射仍只在绑定后由写盘点回填,
    // 新线等首个 turn 的 appendLoopMessages 落盘,与 ensureSessionBound 同构。
    const loopId = await ensureMetaLoopLine(metaId);
    if (!loopId) return false;
    const stored = loadLoopSession(loopId);
    this.queues.clear();
    this.sessionId = loopId;
    this.boundSessionMetaId = metaId;
    // B10(1.2.6):切换即写配置面会话标识(getSessionId 的消费者——cron
    // execute-sync 回报/skip-switch、sessions 路由 in-memory 合并——都读它)。
    setActiveSessionId(metaId);
    this.messageSeq = 0;
    this.messages = this.loopMessagesToWire(this.withInterruptedTurnNote(loopId, stored.messages));
    this.streamingAssistantId = null;
    this.systemInitInfo = null;
    console.log(`[pi-engine] 切换会话 → ${metaId}(loop=${this.sessionId},${stored.messages.length} 条)`);
    return true;
  }

  // ---------------------------------------------------------------------------
  // 环境分线(1.1.6 #4):environment/select 联动切线
  // ---------------------------------------------------------------------------

  /** 切环境前置闸:目标是本引擎 workspace 且 turn 进行中 → 拒绝文案(rewind/fork
   *  同口径);其余 workspace 的选定与本引擎无关(sidecar 按 workspace 一个实例)。 */
  envSwitchBlocker(workspace: string): string | null {
    if (!this.agentDir || normalizeWorkspaceKey(workspace) !== normalizeWorkspaceKey(this.agentDir)) return null;
    return this.busy ? '响应进行中,先 Esc 停止再切换环境' : null;
  }

  /**
   * environment/select 落盘后的联动切线。有映射 → 接该 loopSessionId 的线
   * (状态重置清单对齐 switchPiSession;busy 已在入口拒绝,这里不强停);
   * 无映射/映射失效 → 开新线(不清映射——新线等 ensureSessionBound 绑定后
   * 由 persistEnvSessionLine 回填,确保映射不指向不存在的线)。
   */
  async switchEnvSession(workspace: string, envKey: string): Promise<{ ok: boolean; error?: string }> {
    // 别的 workspace 的选定,本引擎不动
    if (!this.agentDir || normalizeWorkspaceKey(workspace) !== normalizeWorkspaceKey(this.agentDir)) {
      return { ok: true };
    }
    if (this.busy) return { ok: false, error: '响应进行中,先 Esc 停止再切换环境' };
    // 重选同一环境且线已就位:幂等,不重放重建(启动 gate 重选当前环境是常态)。
    if (envKey === this.currentEnvKey && this.boundSessionMetaId) return { ok: true };
    // 旧线回填:当前线已绑定,先把「旧环境键 → 当前 sessionId」写盘,防旧线丢映射。
    await this.persistEnvSessionLine();
    // 回填写盘让出事件循环期间可能有新 turn 起跑——复查,撞车则放弃本次切换
    // (选定已落盘,返回错误由调用方上抛,重选即愈合)。
    if (this.busy) return { ok: false, error: '响应进行中,先 Esc 停止再切换环境' };
    // P3b:归属段解析——选定/切线按调用方 actor 找线(私有键 → 共享键 → 旧键)。
    const line = resolveBoundLine({ workspace: this.agentDir, envKey, actor: currentActor().name });
    const stored = line ? loadLoopSession(line.loopSessionId) : null;
    this.queues.clear();
    this.messageSeq = 0;
    this.streamingAssistantId = null;
    this.systemInitInfo = null;
    if (line && stored && stored.messages.length > 0) {
      this.sessionId = line.loopSessionId;
      this.boundSessionMetaId = this.findBoundMetaId(line.loopSessionId);
      this.messages = this.loopMessagesToWire(this.withInterruptedTurnNote(line.loopSessionId, stored.messages));
      console.log(`[pi-engine] 环境分线 → 接线 ${envKey}(loop=${this.sessionId},${stored.messages.length} 条)`);
    } else {
      this.sessionId = newLoopSessionId();
      this.boundSessionMetaId = null;
      this.messages = [];
      // P3b 修复：新线铸造即登 owner——归属只在 persistEnvSessionLine 写的话，
      // 未绑环境映射的线永远「归属未知」（全员可读、share 仅 reviewer）。
      // 仅 token actor 才写归属——local（单机/auth 关闭）的线保持「归属未知」
      // 旧语义（legacy：全员可读、operator+ 可写），单机行为逐字节不变。
      await claimLineOwner({
        lineId: this.sessionId,
        actorName: currentActor().name,
        actorIsToken: currentActor().source === 'token',
      });
      console.log(`[pi-engine] 环境分线 → 新线 ${envKey}(loop=${this.sessionId})`);
    }
    // B10(1.2.6):切线即写配置面会话标识——有绑定写 meta id,无绑定(新线/
    // 绑定丢失)置新随机值(对齐 initializeAgent 的占位语义),getSessionId()
    // 不再回报引擎已离开的僵尸会话。
    setActiveSessionId(this.boundSessionMetaId ?? randomUUID());
    this.currentEnvKey = envKey;
    // 1.6.11：切线回填 mission——meta 是持久源；线态已有值（用户本会话期设过）
    // 则线态优先（更新鲜）。
    if (!this.lineMissions.has(envKey) && this.boundSessionMetaId) {
      const m = getSessionMetadata(this.boundSessionMetaId)?.mission;
      if (isMissionKind(m)) this.lineMissions.set(envKey, m);
    }
    return { ok: true };
  }

  /** /chat/stop 的 pi 路径:清空 FIFO 队列(逐条 queue:cancelled)+ 清空
   *  steering 队列(逐条 chat:steering-cancelled,与 FIFO 同)+ abort 当前 turn。 */
  stopPiChat(): boolean {
    let acted = false;
    const { fifo, steering } = this.queues.clearAndDrain();
    for (const item of fifo) {
      broadcast('queue:cancelled', { queueId: item.queueId, sessionId: this.sessionId }, { line: this.sessionId });
      acted = true;
    }
    for (const item of steering) {
      broadcast('chat:steering-cancelled', { queueId: item.queueId, sessionId: this.sessionId }, { line: this.sessionId });
      acted = true;
    }
    if (this.busy && this.currentAbort) {
      this.currentAbort.abort();
      // P3a 刻意不带 sessionId:payload 恒为 null,改成对象即破坏现有客户端
      // 形状(GUI reducer 按 null 消费);P3b 分流走路由元数据通道({line}),
      // payload 逐字节不动。
      broadcast('chat:message-stopped', null, { line: this.sessionId });
      acted = true;
    }
    // W1 — stop 后状态回 idle(turn 收尾的 finally 会再发一次同值,幂等)。
    if (acted) broadcast('chat:status', { sessionState: 'idle', sessionId: this.sessionId });
    return acted;
  }

  /** /chat/queue/cancel 的 pi 路径:移除排队项(FIFO 或 steering)并广播取消。 */
  cancelPiQueueItem(queueId: string): string | null {
    const hit = this.queues.cancel(queueId);
    if (!hit) return null;
    broadcast(hit.kind === 'fifo' ? 'queue:cancelled' : 'chat:steering-cancelled', { queueId, sessionId: this.sessionId }, { line: this.sessionId });
    return hit.item.input.text;
  }

  /** /chat/queue/status 的 pi 路径:FIFO 排队 + steering 队列(kind 区分)。 */
  getPiQueueStatus(): Array<{ id: string; messagePreview: string; kind: 'fifo' | 'steering' }> {
    return this.queues.status();
  }

  /** /chat/reset 的 pi 路径:新会话 id + 清状态(loop-sessions 旧文件保留,可审计)。
   *  关键:旧元数据上的 loopSessionId 绑定必须同步摘掉——否则 /sessions/switch
   *  或 sidecar 重启的 restore 会按旧绑定把 reset 前的历史整个复活(活体发现)。 */
  resetPiChat(): void {
    if (this.currentAbort) this.currentAbort.abort();
    const { fifo, steering } = this.queues.clearAndDrain();
    for (const item of fifo) {
      broadcast('queue:cancelled', { queueId: item.queueId, sessionId: this.sessionId }, { line: this.sessionId });
    }
    for (const item of steering) {
      broadcast('chat:steering-cancelled', { queueId: item.queueId, sessionId: this.sessionId }, { line: this.sessionId });
    }
    this.pendingBgNotes = []; // 1.6.7 R2：reset 清场，bg 通知不跨会话残留
    this.pendingMissionNotes = []; // 1.6.8 M1：mission 通知同理
    this.emptyTurnStreak = 0; // 1.6.9 #1：空产出计数清场
    this.pendingEmptyContinuation = false;
    // 1.6.11：reset = 新会话新工作——当前线的 mission 一并清（新工作默认无类型）。
    this.lineMissions.delete(this.currentEnvKey);
    if (this.boundSessionMetaId) {
      const staleMetaId = this.boundSessionMetaId;
      // 1.6.7 #2：旧线 id 存 archivedLoopSessionId（历史面板只读回看用）——
      // loopSessionId 摘 null 的防复活纪律不变（恢复/载回不消费 archived 字段）。
      const oldLoopId = this.sessionId;
      void updateSessionMetadata(staleMetaId, { loopSessionId: null, archivedLoopSessionId: oldLoopId } as unknown as Partial<SessionMetadata>).catch(
        (err) => console.warn('[pi-engine] reset 解绑旧 loopSessionId 失败:', err),
      );
    }
    // 1.1.6 #4:同步清当前环境键的分线映射——否则 reset 后按映射恢复会把
    // reset 前的历史整个复活(与上面摘 loopSessionId 绑定同一类活体事故)。
    // P3b:按本线归属段清(共享线清 shared 键;新旧键同清,防旧键回读复活)。
    void removeLineMapping({
      workspace: this.agentDir,
      envKey: this.currentEnvKey,
      lineId: this.sessionId,
      actorName: currentActor().name,
    }).catch(
      (err) => console.warn('[pi-engine] reset 清 env-sessions 映射失败:', err),
    );
    this.sessionId = newLoopSessionId();
    this.boundSessionMetaId = null;
    // P3b 修复：reset 铸造新线即登 owner（sync 方法——fire-and-forget；
    // 毫秒级原子写，紧随其后的 share/读请求到达时已就位）。仅 token actor
    // 才写归属（local 的线保持「归属未知」旧语义，单机逐字节不变）。
    void claimLineOwner({
      lineId: this.sessionId,
      actorName: currentActor().name,
      actorIsToken: currentActor().source === 'token',
    }).catch(
      (err) => console.warn('[pi-engine] reset 登记线 owner 失败:', err),
    );
    // B10(1.2.6):reset 后引擎已离开旧 meta——配置面会话标识置新随机值
    // (对齐 initializeAgent 占位语义),cron 回报不再拿到僵尸 id。
    setActiveSessionId(randomUUID());
    this.messages = [];
    this.messageSeq = 0;
    this.streamingAssistantId = null;
    this.systemInitInfo = null;
    this.busy = false;
    this.currentAbort = null;
    // Phase 3:reset 同样回收 bg 进程。与上面 abort 触发的 turn 收尾
    // finally 钩子幂等——turn-end 回收先跑一轮,这里只处理残留(通道
    // 失败被保留的登记)。fire-and-forget,不阻塞 reset 返回。
    void reapBgOnLifecyclePoint('reset');
    // reset 换线：旧线的取回钉住不再有意义（消息下标整份作废）。
    clearRecallPins();
    // W1 — reset 后状态回 idle(此时 sessionId 已是新线——idle 属于新线)。
    broadcast('chat:status', { sessionState: 'idle', sessionId: this.sessionId });
  }

  /** 1.6.7 R2 测试钩子：等价于 env_bg onLifecycle finished 的缓冲写入。 */
  noteBgFinishedForTests(tag: string, status: string, exitCode?: number): void {
    this.pendingBgNotes.push({ tag, status, exitCode });
  }

  /**
   * 1.6.8 M2：战役生产依赖装配（invokePiSession 在本模块——战役 runtime 不
   * 反向 import 引擎，防环）。envExec 走 env-exec 统一分派；findEnv 读 config。
   */
  private productionCampaignDeps(): CampaignRuntimeDeps {
    return {
      findEnv: (envId) => findEnvironmentEntry(listEnvironmentsWithBuiltin(loadConfig()), envId) ?? null,
      envExec: (entry, command, timeoutMs) => execInEnvironment(entry, command, { timeoutMs }),
      invokeRound: async ({ text, loopSessionId }) => {
        const r = await this.invokePiSession({ text }, { loopSessionId });
        return { error: r.error };
      },
    };
  }

  /**
   * 1.6.8 M1：PATCH mission 的引擎联动——只有活跃绑定线注入（别的会话线
   * 只落盘，切过去时逐 turn 读 meta 自然生效）。busy → steering 队列当轮
   * 生效；idle → 待注入缓冲，下轮起跑进 grounding。
   * 1.6.11：同步线态（PATCH 与 setLineMission 两条入口同一份事实源）。
   */
  applyMissionChange(sessionMetaId: string, mission: string | undefined): void {
    if (sessionMetaId !== this.boundSessionMetaId) return;
    if (mission === undefined) this.lineMissions.delete(this.currentEnvKey);
    else this.lineMissions.set(this.currentEnvKey, mission);
    this.injectMissionNote(mission);
  }

  /** mission 变更通知注入（busy → steering 当轮生效；idle → 下轮 grounding）。 */
  private injectMissionNote(mission: string | undefined): void {
    const label = mission && isMissionKind(mission) ? MISSION_LABELS[mission] : '无类型';
    const note = `[系统] 本会话任务形态已设为「${label}」——后续工作按该形态打法执行（系统提示 <zhishi-mission> 段可见细节）。`;
    if (this.busy) {
      const queueId = randomUUID();
      this.queues.pushSteering({ queueId, input: { text: note }, grounding: '' });
      broadcast('chat:steering-added', { queueId, messageText: note.slice(0, 100), sessionId: this.sessionId }, { line: this.sessionId });
    } else {
      this.pendingMissionNotes.push(note);
    }
  }

  /** 1.6.11：当前线的 mission（session/mission GET 的数据源）。 */
  getLineMission(): string | undefined {
    return this.lineMissions.get(this.currentEnvKey);
  }

  /**
   * 1.6.11：设定当前线 mission——**首条消息前即可设**（战役入口语义：派任务
   * 前先定形态；此前 PATCH 要等 meta 绑定，顺序反了）。线态即时生效；已绑定
   * meta 则落盘持久化；注入变更通知 + 广播 GUI（chat:mission-changed）。
   */
  setLineMission(mission: string | undefined): void {
    if (mission === undefined) this.lineMissions.delete(this.currentEnvKey);
    else this.lineMissions.set(this.currentEnvKey, mission);
    if (this.boundSessionMetaId) {
      void updateSessionMetadata(this.boundSessionMetaId, { mission } as unknown as Partial<SessionMetadata>).catch(
        (err) => console.warn('[pi-engine] mission 落盘失败:', err),
      );
    }
    this.injectMissionNote(mission);
    broadcast('chat:mission-changed', {
      mission: mission ?? null,
      label: mission && isMissionKind(mission) ? MISSION_LABELS[mission] : '无类型',
      sessionId: this.sessionId,
    }, { line: this.sessionId });
  }

  /**
   * /chat/rewind 的 pi 路径:截断到指定用户消息**之前**(SDK rewind 语义:
   * 该消息及其后全部移除,用户可改完后重发)。loop-sessions 是追加日志,
   * 截断即时间回溯;内存消息按截断后的 loop 历史重建。
   */
  async rewindPiChat(userMessageId: string): Promise<{ success: boolean; error?: string }> {
    if (this.busy) return { success: false, error: '响应进行中,先停止再 rewind' };
    const idx = this.messages.findIndex((m) => m.id === userMessageId && m.role === 'user');
    if (idx < 0) return { success: false, error: 'Message not found' };

    // wire 里第 N 条 user 消息(0 起)对应 loop 历史里第 N 条 role=user 消息。
    // B6(1.2.6)后该映射含 steering 注入:注入即补 wire(drain 顺序 = 持久化
    // 注入顺序,且必先于下一 turn 的 prompt),wire 与 loop 的 user 序列 1:1。
    const userOrdinal = this.messages.slice(0, idx).filter((m) => m.role === 'user').length;
    const loopMessages = loadLoopSession(this.sessionId).messages;
    let seen = -1;
    let cutIndex = loopMessages.length;
    for (let i = 0; i < loopMessages.length; i++) {
      if (loopMessages[i].role === 'user') {
        seen++;
        if (seen === userOrdinal) { cutIndex = i; break; }
      }
    }

    await truncateLoopSession(this.sessionId, cutIndex);
    this.messageSeq = 0;
    this.messages = this.loopMessagesToWire(loadLoopSession(this.sessionId).messages);
    this.streamingAssistantId = null;
    console.log(`[pi-engine] rewind → 截断到 ${cutIndex} 条 loop 消息(userMessageId=${userMessageId})`);
    return { success: true };
  }

  /**
   * /sessions/fork 的 pi 路径:在指定消息所在 turn 的末尾分叉——原会话不动,
   * 新 loop session 复制前半段,当前 loop 原地换血到分叉(对齐 reset 的
   * 状态重置清单)。wire→loop 的映射与 rewind 同构:user 消息按序数对应
   * (B6 后含 steering 注入的镜像,1:1;见 rewind 注释),截点 = 第 N+1 条
   * loop user 消息前(即目标消息所在 turn 结束之后)。
   */
  async forkPiChat(messageId: string): Promise<{ success: boolean; error?: string; sessionId?: string }> {
    if (this.busy) return { success: false, error: '响应进行中,先停止再 fork' };
    const idx = this.messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return { success: false, error: 'Message not found' };

    const userOrdinal = this.messages.slice(0, idx + 1).filter((m) => m.role === 'user').length;
    const loopMessages = loadLoopSession(this.sessionId).messages;
    let seen = 0;
    let cutIndex = loopMessages.length;
    for (let i = 0; i < loopMessages.length; i++) {
      if (loopMessages[i].role === 'user') {
        seen++;
        if (seen > userOrdinal) { cutIndex = i; break; }
      }
    }

    const forkId = await forkLoopSession(this.sessionId, cutIndex);
    this.sessionId = forkId;
    // P3b 修复：fork 铸造新线即登 owner（forker = 新线的归属人）。
    // 仅 token actor 才写归属（local 的线保持「归属未知」旧语义）。
    await claimLineOwner({
      lineId: this.sessionId,
      actorName: currentActor().name,
      actorIsToken: currentActor().source === 'token',
    });
    this.boundSessionMetaId = null; // 首条消息时 ensureSessionBound 建新 meta
    // B10(1.2.6):fork 换血后尚无绑定——同 reset,配置面标识置新随机值。
    setActiveSessionId(randomUUID());
    this.messageSeq = 0;
    this.messages = this.loopMessagesToWire(loadLoopSession(forkId).messages);
    this.streamingAssistantId = null;
    this.systemInitInfo = null;
    broadcast('chat:status', { sessionState: 'idle', sessionId: this.sessionId }, { line: this.sessionId });
    console.log(`[pi-engine] fork → 新会话 ${forkId}(截点 ${cutIndex} 条 loop 消息)`);
    return { success: true, sessionId: forkId };
  }
}

// ---------------------------------------------------------------------------
// 引擎注册表(1.8.7 P3a 第一步建结构;P3b 放掉一台上限)
//
// engines: Map<loopSessionId, ChatEngine>——P3b 起多引擎并存,一条活跃线一台,
// busy/steering/abort 全 per-line(线 A 的 turn 不挡线 B)。「当前线」从单一
// 活跃指针变为 **per-actor 活跃线指针** activeLines(actor 名 → loopSessionId):
// 本机模式恒单 actor 'local',退化成与单例逐字节相同的语义;团队模式按请求
// actor(ALS)各走各的当前线。引擎按线惰性创建(getOrCreateEngine:盘上有
// transcript,initForLine 同步装载),空闲超阈值即 dispose(不丢历史),下次
// 访问惰性重建。facade 全部经 getActiveEngine()(内部按 currentActor 解析),
// 调用点零改动。
// ---------------------------------------------------------------------------

// W4：引擎注册表状态/逻辑抽到 loop/engine-registry.ts；此处注入 ChatEngine 工厂并保留既有导出面。
const registry = new EngineRegistry(() => new ChatEngine());

export type { LineAddress };

export function __resetEngineRegistryForTests(): void {
  registry.resetKeepAgentDir();
}

export function __resetEnginesForTests(): void {
  registry.resetForTests();
}

export function getActiveLoopSessionIdForActor(actorName: string): string {
  return registry.activeLineForActor(actorName);
}

export function getActiveLoopSessionId(): string {
  return registry.activeLine();
}

function getOrCreateEngine(loopSessionId: string): ChatEngine {
  return registry.getOrCreate(loopSessionId) as ChatEngine;
}

function getActiveEngine(): ChatEngine {
  return registry.getActive() as ChatEngine;
}

export function hasLiveEngine(loopSessionId: string): boolean {
  return registry.hasLive(loopSessionId);
}

export function getLiveEngineState(loopSessionId: string): {
  sessionState: string;
  queue: Array<{ id: string; messagePreview: string; kind: 'fifo' | 'steering' }>;
} | undefined {
  return registry.liveState(loopSessionId);
}

function syncEngineRegistry(engine: ChatEngine): void {
  registry.sync(engine);
}

export function resolveLineAddress(loopSessionId: string): LineAddress {
  return registry.lineAddress(loopSessionId);
}

export function resolveControlLine(sessionId: unknown): string {
  return registry.controlLine(sessionId);
}

export function controlLineGate(
  sessionId: unknown,
): { error: 'line_not_active'; activeSessionId: string; requestedSessionId: string } | null {
  return registry.controlLineGate(sessionId);
}

export function sweepIdleEngines(now: number = Date.now()): string[] {
  return registry.sweep(now);
}

export async function initPiChatEngine(dir: string): Promise<void> {
  await registry.init(dir);
}

function engineForLine(loopSessionId?: string): ChatEngine {
  return registry.engineForLine(loopSessionId) as ChatEngine;
}

export function resolveLoopEngine(
  env: NodeJS.ProcessEnv = process.env,
  configLoopEngine?: 'sdk' | 'pi',
): 'sdk' | 'pi' {
  return getActiveEngine().resolveLoopEngine(env, configLoopEngine);
}

export function isPiEngine(env: NodeJS.ProcessEnv = process.env): boolean {
  return getActiveEngine().isPiEngine(env);
}

/** 创建一条独立空线，不改任何 actor 的活跃指针。空 transcript 保证闲置回收后仍可首发。 */
export async function createPiSession(): Promise<string> {
  const loopSessionId = newLoopSessionId();
  await appendLoopMessages(loopSessionId, []);
  await claimLineOwner({
    lineId: loopSessionId,
    actorName: currentActor().name,
    actorIsToken: currentActor().source === 'token',
  });
  getOrCreateEngine(loopSessionId);
  return loopSessionId;
}

export function getPiAgentState(loopSessionId?: string): ReturnType<ChatEngine['getPiAgentState']> {
  return engineForLine(loopSessionId).getPiAgentState();
}

/** 1.4.4 研究档案：当前 pi 会话线 id（未初始化 → ''）。 */
export function getPiSessionId(): string {
  return getActiveEngine().getPiSessionId();
}

export function getPiMessages(loopSessionId?: string): MessageWire[] {
  return engineForLine(loopSessionId).getPiMessages();
}

export function getPiStreamingAssistantId(loopSessionId?: string): string | null {
  return engineForLine(loopSessionId).getPiStreamingAssistantId();
}

export function getPiSystemInitInfo(loopSessionId?: string): SystemInitInfo | null {
  return engineForLine(loopSessionId).getPiSystemInitInfo();
}

/** 1.6.7 R2 测试钩子（等价 env_bg 完成事件的缓冲写入）。 */
export function noteBgFinishedForTests(tag: string, status: string, exitCode?: number): void {
  getActiveEngine().noteBgFinishedForTests(tag, status, exitCode);
}

/** 1.6.8 M1：PATCH /sessions/:id 改 mission 后的引擎联动（活跃线注入，其余只落盘）。 */
export function applyPiMissionChange(sessionMetaId: string, mission: string | undefined): void {
  getActiveEngine().applyMissionChange(sessionMetaId, mission);
}

/** 1.6.11：当前线 mission 的读/设（session/mission 端点数据源；首条消息前可设）。 */
export function getPiLineMission(): string | undefined {
  return getActiveEngine().getLineMission();
}
export function setPiLineMission(mission: string | undefined): void {
  getActiveEngine().setLineMission(mission);
}

export async function sendPiChatMessage(input: PiSendInput, loopSessionId?: string): Promise<PiSendResult> {
  return engineForLine(loopSessionId).sendPiChatMessage(input);
}

/** B2(1.2.6)— cron 独立 invoke 通道(不碰单例会话/steering/队列)。 */
export async function invokePiSession(
  input: PiSendInput,
  // S6：`workspace` = 本 invoke 的工作区（环境锚解析用）。缺省/空串回落引擎
  // agentDir，所以老的调用点（auto-run / 决策注入 / 交互）无需改动。
  options: { loopSessionId?: string; scenario?: InteractionScenario; timeoutMs?: number; signal?: AbortSignal; envKey?: string; workspaceAnchor?: string; workspace?: string } = {},
): Promise<{ text: string; error?: string; loopSessionId: string }> {
  return getActiveEngine().invokePiSession(input, options);
}

/** 1.3.2 决策注入——人的决定以 user 消息注入回 loop。
 *  P3b 按 pending 所属线寻址:目标线有 live 引擎 → 那台引擎的
 *  steering/直发通道(本线语义);无 live 引擎 → headless invoke 注入到
 *  目标线(jsonl 持久化,不起交互引擎,不串线)。 */
export function injectPiDecision(decision: {
  decisionId: string;
  sessionId: string;
  question?: string;
  choice: string;
  note?: string;
  expertRefs?: string[];
}): Promise<{ success: boolean; error?: string }> {
  const target = registry.getLive(decision.sessionId) as ChatEngine | undefined;
  if (target) {
    target.markUsed();
    return target.injectDecision(decision);
  }
  // 无 live 引擎的线(cron/auto-run 等 headless 线):invoke 通道注入。
  const text = formatDecisionInjectionContent(decision);
  return getActiveEngine().invokePiSession(
    {
      text,
      decision: {
        decisionId: decision.decisionId,
        choice: decision.choice,
        ...(decision.note ? { note: decision.note } : {}),
        ...(decision.expertRefs && decision.expertRefs.length > 0 ? { expertRefs: decision.expertRefs } : {}),
      },
    },
    { loopSessionId: decision.sessionId },
  ).then((r) => ({ success: !r.error, ...(r.error ? { error: r.error } : {}) }));
}

/** B2(1.2.6)— 引擎当前线的只读快照(cron「跟随当前线」语义的数据源)。 */
export function getPiCurrentSessionRef(): { loopSessionId: string; sessionMetaId: string | null } {
  return getActiveEngine().getPiCurrentSessionRef();
}

export async function switchPiSession(metaId: string): Promise<boolean> {
  const engine = getActiveEngine();
  const switched = await engine.switchPiSession(metaId);
  // 幂等命中(同一会话)sessionId 不变,sync 是无害 no-op;换线后重同步键,
  // 调用方活跃指针改指新线(别的 actor 的指针不动——他们的线惰性重建)。
  syncEngineRegistry(engine);
  if (switched) registry.setActiveLine(currentActor().name, engine.getPiSessionId());
  return switched;
}

export function envSwitchBlocker(workspace: string): string | null {
  return getActiveEngine().envSwitchBlocker(workspace);
}

export async function switchEnvSession(
  workspace: string,
  envKey: string,
  sourceLoopSessionId?: string,
): Promise<{ ok: boolean; error?: string; sessionId: string }> {
  const actor = currentActor().name;
  const active = engineForLine(sourceLoopSessionId);
  if (active.getPiAgentState().sessionState !== 'running') {
    // idle：迁移式老路径（1.1.6 起语义逐字节不变——引擎数不增殖）。
    const result = await active.switchEnvSession(workspace, envKey);
    syncEngineRegistry(active);
    if (result.ok && sourceLoopSessionId && active.getPiMessages().length === 0) {
      await appendLoopMessages(active.getPiSessionId(), []);
    }
    if (result.ok && !sourceLoopSessionId) registry.setActiveLine(actor, active.getPiSessionId());
    return { ...result, sessionId: active.getPiSessionId() };
  }
  // 2.0.2 busy 安全切换：P3b 起服务端本就是多引擎（engines 按 loopSessionId
  // 并存、busy 永不回收）——busy 闸挡的一直是「迁移式实现」本身（引擎=线绑定，
  // 迁移=打断在跑 turn），不是多线能力。修正：不迁移在跑的活跃引擎，目标线
  // 取/建独立引擎接管；显式按线调用不改活跃指针，旧调用保持原语义。
  if (!registry.agentDir || normalizeWorkspaceKey(workspace) !== normalizeWorkspaceKey(registry.agentDir)) {
    return { ok: true, sessionId: active.getPiSessionId() }; // 别的 workspace 的选定：本实例不动（同老口径）
  }
  const line = getEnvSessionLine(loadEnvSessionsMap(), registry.agentDir, envKey, { actor });
  const target = getOrCreateEngine(line?.loopSessionId ?? newLoopSessionId());
  const result = await target.switchEnvSession(workspace, envKey);
  if (!result.ok) return { ...result, sessionId: target.getPiSessionId() };
  syncEngineRegistry(target);
  if (sourceLoopSessionId && target.getPiMessages().length === 0) {
    await appendLoopMessages(target.getPiSessionId(), []);
  } else if (!sourceLoopSessionId) {
    registry.setActiveLine(actor, target.getPiSessionId());
  }
  return { ...result, sessionId: target.getPiSessionId() };
}

export function stopPiChat(loopSessionId?: string): boolean {
  return engineForLine(loopSessionId).stopPiChat();
}

export function cancelPiQueueItem(queueId: string, loopSessionId?: string): string | null {
  return engineForLine(loopSessionId).cancelPiQueueItem(queueId);
}

export function getPiQueueStatus(loopSessionId?: string): Array<{ id: string; messagePreview: string; kind: 'fifo' | 'steering' }> {
  return engineForLine(loopSessionId).getPiQueueStatus();
}

/**
 * 1.2.8(M4)重连对账:/chat/stream replay 末尾的队列快照事件——重连的 TUI
 * 错过了排队时刻的 queue:added 广播,这里按当前队列逐条生成同形事件
 * (isInFlight:false,带 kind),由 index.ts 逐条 client.send 补发。
 */
export function getPiQueueSnapshotEvents(loopSessionId?: string): Array<{
  event: 'queue:added';
  data: { queueId: string; messageText: string; isInFlight: false; kind: 'fifo' | 'steering'; sessionId: string };
}> {
  const engine = engineForLine(loopSessionId);
  return engine.getPiQueueStatus().map((item) => ({
    event: 'queue:added' as const,
    data: {
      queueId: item.id,
      messageText: item.messagePreview,
      isInFlight: false as const,
      kind: item.kind,
      sessionId: engine.getPiSessionId(),
    },
  }));
}

export function resetPiChat(loopSessionId?: string): string {
  const engine = engineForLine(loopSessionId);
  engine.resetPiChat();
  syncEngineRegistry(engine);
  if (loopSessionId) {
    // 只有显式 TUI 路径需要空 transcript：旧 reset 的写盘次数与语义保持不变。
    void appendLoopMessages(engine.getPiSessionId(), []).catch(
      (err) => console.warn('[pi-engine] reset 空 transcript 落盘失败:', err),
    );
  } else {
    registry.setActiveLine(currentActor().name, engine.getPiSessionId());
  }
  return engine.getPiSessionId();
}

export async function rewindPiChat(userMessageId: string, loopSessionId?: string): Promise<{ success: boolean; error?: string }> {
  return engineForLine(loopSessionId).rewindPiChat(userMessageId);
}

export async function forkPiChat(messageId: string, loopSessionId?: string): Promise<{ success: boolean; error?: string; sessionId?: string }> {
  const engine = engineForLine(loopSessionId);
  const result = await engine.forkPiChat(messageId);
  syncEngineRegistry(engine);
  if (result.success && !loopSessionId) registry.setActiveLine(currentActor().name, engine.getPiSessionId());
  return result;
}
