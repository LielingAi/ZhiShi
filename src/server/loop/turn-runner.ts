/**
 * TurnRunner（W4：从 chat-engine 逐步外移的回合执行逻辑）。
 * 当前承载 startPiTurn；runPiTurn 仍由 host 提供（后续再搬）。
 */
import type { AgentMessage } from '@earendil-works/pi-agent-core';
import type { ImageContent } from '@earendil-works/pi-ai';

import type { EnvironmentEntry } from '../../shared/config-types';
import type { ResearchTaskKind } from '../../shared/research-kinds';
import type { SystemInitInfo } from '../../shared/types/system';
import { isMissionKind } from '../../shared/mission';
import { RECALL_TOOL_NAME } from './recall';
import { DELEGATE_TASK_TOOL_NAME } from './subagent';
import { ENV_EXEC_TOOL_NAME, RESEARCH_LOG_TOOL_NAME, RESEARCH_ARCHIVE_TOOL_NAME } from './tools';
import { CODE_QUERY_TOOL_NAME } from './code-query';
import { INTEL_SEARCH_TOOL_NAME } from './intel';
import { EXPERT_DRAFT_TOOL_NAME, EXPERT_SEARCH_TOOL_NAME } from './expert';
import { REQUEST_DECISION_TOOL_NAME } from './decision';
import { DECLARE_COMPLETION_TOOL_NAME } from './declare-completion';
import { ENV_BG_TOOL_NAME } from './bg-exec';

import { broadcast } from '../sse';
import { maybeStartCampaign, type CampaignRuntimeDeps } from './campaign-runtime';
import { envEntryForEnvKey } from '../line/session-env';
import { persistTrajectory } from './turn-persist';
import { getSessionMetadata, updateSessionMetadata } from '../SessionStore';
import { currentActor, setTurnOriginator, type Actor } from '../auth/actor';
import { claimEnv, releaseEnv, type OccupancyToken } from '../environment/occupancy';
import type { LoopModelResolution } from './pi-provider';
import type { PromptSectionMetric } from './turn-metrics';
import type { InteractionScenario } from '../system-prompt';
import type { SecurityCapabilitiesData } from '../system-prompt-security';
import type { TurnStack } from './turn-tools';
import type { QueueController } from './queue-controller';
import type { MessageWire, PiSendInput, PiSendResult } from './chat-engine';
import { reapBgOnLifecyclePoint } from './bg-lifecycle';
import { EMPTY_TURN_CONTINUE_LIMIT, EMPTY_TURN_CONTINUE_TEXT, SERIAL_TOOL_CALL_RULE } from './turn-constants';
import { isContextOverflow, type TextContent } from '@earendil-works/pi-ai';
import { computeContextUsage } from '../../shared/contextUsage';
import { estimateMessagesTokens } from 'zhishi-loop-core/context-manager';
import { loadLoopSession, markLoopSessionCompacted } from 'zhishi-loop-core/session';
import { runLoop } from 'zhishi-loop-core/loop';
import { mapLoopEventToSse, type SseOut } from 'zhishi-loop-core/sse-adapter';
import { sameMessageContent } from './chat-helpers';
import { collectSecurityCapabilities, resolveSessionDomain } from '../system-prompt-security';
import {
  makeWindowTransform,
  WINDOW_OVERFLOW_RETRY_RATIO,
  WORKING_MEMORY_TARGET_RATIO,
} from './window-transform';
import { buildArchiveCheckpointLine } from './archive-discipline';
import { persistSystemPromptRecord } from './turn-persist';
import { getRecallPins } from './recall-pins';
import { firePostTurnTitleHook } from '../turn-hooks';
import { emitTurnMetrics } from './turn-metrics';
import { nowMs, elapsedMs } from '../utils/perf-trace';

/** 队列元素（与 chat-engine 的 PiQueueItem 结构一致）。 */
export interface TurnQueueItem {
  queueId: string;
  input: PiSendInput;
  grounding: string;
  originator?: Actor;
}

/** startPiTurn 依赖的引擎面（私有字段在运行时可用，构造处用 cast 收口）。 */
export interface TurnHost {
  agentDir: string;
  sessionId: string;
  messages: MessageWire[];
  messageSeq: number;
  streamingAssistantId: string | null;
  currentTurnUserMessageId: string | undefined;
  busy: boolean;
  currentAbort: AbortController | null;
  boundSessionMetaId: string | null;
  pendingMissionNotes: string[];
  pendingEmptyContinuation: boolean;
  emptyTurnStreak: number;
  currentEnvKey: string;
  systemInitInfo: SystemInitInfo | null;
  lastPromptSections: PromptSectionMetric[];
  turnStartPersisted: { sessionId: string; content: unknown; promise: Promise<boolean> } | null;
  queues: QueueController<TurnQueueItem>;

  markUsed(): void;
  resolvePiScenario(): InteractionScenario;
  recordGapEvents(failed: string | null, blockedToolNames: string[], turnSessionId: string): void;
  broadcastChatStatus(): void;
  ensureSessionBound(firstUserText: string): Promise<void>;
  drainBgNotes(mode: 'grounding'): string;
  drainBgNotes(mode: 'steering'): string[];
  productionCampaignDeps(): CampaignRuntimeDeps;
  promotePiQueue(): void;
  startResolvedTurn(input: PiSendInput, grounding: string, queueId?: string, originator?: Actor): PiSendResult;
  assemblePiSystemPrompt(
    env: EnvironmentEntry | null,
    scenario?: InteractionScenario,
    historyMessages?: readonly AgentMessage[],
    precomputed?: { caps?: SecurityCapabilitiesData; domain?: ResearchTaskKind },
    archiveSessionId?: string,
  ): Promise<string>;
  buildTurnStack(
    env: EnvironmentEntry | null,
    resolution: LoopModelResolution,
    toolNames: string[],
    broadcastEvents: boolean,
    sessionId: string,
    domain?: ResearchTaskKind,
    getAnchorMessageId?: () => string | undefined,
    workspaceAnchor?: string,
  ): TurnStack;
}

export class TurnRunner {
  constructor(private readonly host: TurnHost) {}

start(input: PiSendInput, resolution: LoopModelResolution, grounding: string, queueId?: string, originator?: Actor): void {
    const host = this.host;
    const text = input.text.trim();
    host.busy = true;
    host.currentAbort = new AbortController();
    // 1.6.7 R2：bg 完成回注——turn 起跑前排干待机期间到达的 bg 完成通知，
    // 并进 grounding（只进 prompt 不进用户气泡，与 @ 注入同语义）；turn 中途
    // 到达的由 getSteeringMessages 在下一跳 LLM 调用前注入（见该闭包）。
    const bgGrounding = host.drainBgNotes('grounding');
    const missionNotes = host.pendingMissionNotes.splice(0, host.pendingMissionNotes.length).join('\n');
    const effectiveGrounding = [bgGrounding, missionNotes, grounding].filter(Boolean).join('\n\n');
    // B3(1.2.6):turn 起跑即快照 sessionId,runPiTurn 收尾(续存/压缩标记/
    // 标题钩子/缺口埋点)一律用快照,不动态读 host.sessionId。
    // 快照语义:turn 运行中 host.sessionId 的唯一合法变更路径是「先 abort 本
    // turn 再换线」(switchPiSession 的 busy 强停、resetPiChat;其余入口——
    // switchEnvSession/rewind/fork——busy 时直接拒绝,不可能改到)。即任何
    // 中途换线都以本 turn 被判死刑为前提,其产出(含 abort 后 loop 解开窗口
    // 里到达的 done.messages)属于起跑时那条线;动态读 host.sessionId 会把
    // 旧 turn 尾部追加进新会话 jsonl(串线)。
    const turnSessionId = host.sessionId;
    // P2:起跑即登记本线起跑人——turn 异步跑出请求 ALS 帧后,turn 内产物
    // (决策/纠正/claims/research 事件/boundary ask)按起跑人署名。
    if (originator) setTurnOriginator(turnSessionId, originator);
    // W1 — 状态行数据源:turn 开始(running)。
    host.broadcastChatStatus();

    // 轨迹完整性:turn 起跑即把 user 消息落盘(此前只在 turn 完成时随
    // doneMessages 落盘——中途进程被杀/掉电,连用户自己的消息都丢)。内容
    // 与 runPiTurn 构造的 prompt 消息同形(grounding 前置/decision marker/
    // 图片块三分支),收尾续存按 role+content 去重(见 runPiTurn)——完成轮
    // 的文件与旧版同序同内容,被杀的轮至少留住 user 消息。
    const startPromptText = effectiveGrounding ? `${effectiveGrounding}\n\n${text}` : text;
    const startUserMessage: AgentMessage = (() => {
      const timestamp = Date.now();
      if (input.decision && !input.images?.length) {
        return { role: 'user', content: startPromptText, timestamp, decision: input.decision } as AgentMessage;
      }
      if (input.images?.length) {
        return {
          role: 'user',
          content: [
            { type: 'text', text: startPromptText },
            ...input.images.map((img): ImageContent => ({ type: 'image', data: img.data, mimeType: img.mimeType })),
          ],
          timestamp,
        } as AgentMessage;
      }
      return { role: 'user', content: startPromptText, timestamp } as AgentMessage;
    })();
    host.turnStartPersisted = {
      sessionId: turnSessionId,
      content: (startUserMessage as { content: unknown }).content,
      promise: persistTrajectory(
        turnSessionId,
        [startUserMessage],
        { model: resolution.modelId, providerId: resolution.providerId },
        'turn 起跑',
      ),
    };

    // 用户气泡:与 SDK 路径同形的 live replay echo(含图片附件形状)。
    const userMessage: MessageWire = {
      id: String(host.messageSeq++),
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
      ...(queueId ? { queueId } : {}),
      ...(input.images?.length
        ? { attachments: input.images.map((img, i) => ({ id: String(i), name: img.name, mimeType: img.mimeType, isImage: true })) }
        : {}),
      // 1.3.2 决策注入:live echo 直接带决策块字段(additive)。
      ...(input.decision
        ? {
            kind: 'decision' as const,
            decisionId: input.decision.decisionId,
            choice: input.decision.choice,
            ...(input.decision.note ? { note: input.decision.note } : {}),
            ...(input.decision.expertRefs && input.decision.expertRefs.length > 0 ? { expertRefs: input.decision.expertRefs } : {}),
          }
        : {}),
    };
    host.messages.push(userMessage);
    // P3a:additive sessionId——echo 属于本 turn 快照线(P3b 按线分流路由键)。
    broadcast('chat:message-replay', { message: userMessage, sessionId: turnSessionId }, { line: turnSessionId });
    // 1.4.4 研究档案：本轮的来源锚（档案实体 anchorMessageId 指向这里）。
    host.currentTurnUserMessageId = userMessage.id;

    // 会话跨重启绑定(fire-and-forget,不阻塞 turn)。
    void host.ensureSessionBound(text).then(() => {
      if (host.boundSessionMetaId) {
        void updateSessionMetadata(host.boundSessionMetaId, { lastMessagePreview: text.slice(0, 100) }).catch(() => {});
      }
    });

    // system-init(每会话一次,形状对齐 SDK 的 chat:system-init)。
    // 审查 #1:执行现场的环境锚 = 本线绑定的环境键(currentEnvKey,随
    // restore/switchEnvSession/initForLine 维护),不读工作区全局选择——
    // 同 workspace 另一条线的 select 不能串到本线的工具栈/占用登记。
    const env = envEntryForEnvKey(host.currentEnvKey);
    // 1.8.7 P5 环境占用：turn 起跑即登记锚定环境（起跑人 + 本线），turn
    // 收尾（下方 finally，含 Esc 中断）按 token 释放——过期释放摘不掉
    // 别人的新占用。host 选定（env=null）无占用可登记。
    const occupancyToken: OccupancyToken | null = env
      ? claimEnv(env.id, { by: originator?.name ?? currentActor().name, line: turnSessionId })
      : null;
    // 1.6.8 M2：mission=挖掘的会话线起跑战役（唯一入口；注册表单实例闸幂等，
    // 已有活跃战役则 no-op）。战役本体在 loop/campaign*.ts——引擎只负责触发，
    // 介入回合走 invokePiSession（本线 headless）。
    if (env) {
      const missionNow = (() => {
        if (!host.boundSessionMetaId) return undefined;
        const m = getSessionMetadata(host.boundSessionMetaId)?.mission;
        return isMissionKind(m) ? m : undefined;
      })();
      if (missionNow === 'discover') {
        void maybeStartCampaign(
          { workspace: host.agentDir, envId: env.id, loopSessionId: turnSessionId, goal: text },
          host.productionCampaignDeps(),
        ).catch((err) => console.warn('[pi-engine] 战役起跑失败:', err));
      }
    }
    // research_log 是 harness 原生能力(写自己的 research_events 库),与环境
    // 无关,始终注册;env_exec 只在锚定环境后存在(结构性边界);delegate_task
    // (W1)需要环境(子 loop 靠 env_exec 查证),同样只在锚定后注册。
    // env_bg(P2 渗透试点前置)同环境绑定:后台进程与环境同生共死。
    const toolNames = [
      ...(env ? [ENV_EXEC_TOOL_NAME, ENV_BG_TOOL_NAME, DELEGATE_TASK_TOOL_NAME, CODE_QUERY_TOOL_NAME] : []),
      RESEARCH_LOG_TOOL_NAME,
      // 1.4.4 研究档案：harness 原生写通道，无条件注册（与 invoke 线一致）。
      RESEARCH_ARCHIVE_TOOL_NAME,
      // intel_search 同 research_log：宿主侧 harness 原生能力，无条件注册。
      INTEL_SEARCH_TOOL_NAME,
      // 1.2.1 专家知识层：expert_search（决策级检索）/ expert_draft（起草待人审），
      // 同 intel_search 无条件注册。
      EXPERT_SEARCH_TOOL_NAME,
      EXPERT_DRAFT_TOOL_NAME,
      // 1.3.2 决策面板：request_decision 无条件注册（宿主原生，不依赖 env）。
      REQUEST_DECISION_TOOL_NAME,
      // 1.4.1 达成宣布：declare_completion 无条件注册（auto loop 验收信号；
      // 交互 turn 无 runner 消费，注册为全场景同一工具集，声明按线分桶不串）。
      DECLARE_COMPLETION_TOOL_NAME,
      // 1.5.3 指针取回：recall 无条件注册（指针卡的配套取回面,宿主原生）。
      RECALL_TOOL_NAME,
    ];
    if (!host.systemInitInfo) {
      host.systemInitInfo = {
        timestamp: new Date().toISOString(),
        cwd: host.agentDir,
        session_id: host.sessionId,
        model: resolution.modelId,
        tools: toolNames,
        permissionMode: input.permissionMode,
      };
      broadcast('chat:system-init', { info: host.systemInitInfo, sessionId: host.sessionId, runtime: 'builtin', engine: 'pi' }, { line: host.sessionId });
    }

    // 流式 assistant 占位(/chat/stream 重放时按 id 跳过,由 live 事件重建)。
    host.streamingAssistantId = String(host.messageSeq++);
    const assistantMessage: MessageWire = {
      id: host.streamingAssistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
    };
    host.messages.push(assistantMessage);

    // W1 steering(纠偏档):pi 在每个 turn 结束、下一次 LLM 调用前轮询;
    // 取空队列即把运行中发送的消息注入对话(图片不随 steering 注入,v1 纯文本)。
    // B6(1.2.6):注入的 steering user 消息同步补 wire + 广播 replay——它们随
    // done.messages 进 loop 持久化,不进 wire 的话 rewind/fork 的「wire 第 N 条
    // user ↔ loop 第 N 条 user」序数映射错位(截点偏后、裁少了),且重启/重连
    // 回放会冒出 live 时从没上屏的幽灵用户消息。drain 即 push,顺序与持久化
    // 注入顺序一致(steering 必在本 turn 结束前注入,先于下一 turn 的 prompt),
    // 1:1 保持。
    const getSteeringMessages = async (): Promise<AgentMessage[]> => {
      // 1.6.7 R2：turn 中途完成的 bg 进程通知随 steering 同点注入（wire/replay
      // 纪律与纠偏消息同——B6 的 1:1 序数映射不破）。
      const bgNotes = host.drainBgNotes('steering');
      for (const note of bgNotes) {
        const wireMsg: MessageWire = {
          id: String(host.messageSeq++),
          role: 'user',
          content: note,
          timestamp: new Date().toISOString(),
        };
        host.messages.push(wireMsg);
        broadcast('chat:message-replay', { message: wireMsg, sessionId: turnSessionId }, { line: turnSessionId });
      }
      const bgMessages: AgentMessage[] = bgNotes.map((note) => ({
        role: 'user',
        content: note,
        timestamp: Date.now(),
      }));
      const drained = host.queues.drainSteering();
      if (drained.length === 0) return bgMessages;
      console.log(`[pi-engine] steering 注入 ${drained.length} 条`);
      for (const item of drained) {
        const wireMsg: MessageWire = {
          id: String(host.messageSeq++),
          role: 'user',
          content: item.input.text.trim(),
          timestamp: new Date().toISOString(),
          queueId: item.queueId,
          // 1.3.2 决策注入(steering 路径):wire 决策块字段与直发路径同形。
          ...(item.input.decision
            ? {
                kind: 'decision' as const,
                decisionId: item.input.decision.decisionId,
                choice: item.input.decision.choice,
                ...(item.input.decision.note ? { note: item.input.decision.note } : {}),
                ...(item.input.decision.expertRefs && item.input.decision.expertRefs.length > 0
                  ? { expertRefs: item.input.decision.expertRefs }
                  : {}),
              }
            : {}),
        };
        host.messages.push(wireMsg);
        broadcast('chat:message-replay', { message: wireMsg, sessionId: turnSessionId }, { line: turnSessionId });
        // 已离开 steering 队列(注入即消费):清 TUI 队列条目,与 stop/cancel 同事件。
        broadcast('chat:steering-cancelled', { queueId: item.queueId, sessionId: turnSessionId }, { line: turnSessionId });
      }
      return [...bgMessages, ...drained.map((item) => {
        const itemText = item.input.text.trim();
        const base: AgentMessage = {
          role: 'user',
          content: item.grounding ? `${item.grounding}\n\n${itemText}` : itemText,
          timestamp: Date.now(),
        };
        // 决策 marker 随消息进 loop 持久化(done.messages → appendLoopMessages),
        // /chat/stream 重放经 loopMessagesToWire 还原决策块。
        return item.input.decision
          ? ({ ...base, decision: item.input.decision } as AgentMessage)
          : base;
      })];
    };

    void this.run(input, resolution, env, toolNames, assistantMessage, host.currentAbort, effectiveGrounding, turnSessionId, getSteeringMessages)
      .catch((err) => {
        console.error('[pi-engine] turn 异常:', err);
        broadcast('chat:message-error', err instanceof Error ? err.message : String(err), { line: turnSessionId });
      })
      .finally(() => {
        // Phase 3:turn 结束(含 Esc 中断——abort 后 runPiTurn 正常走到这)
        // 回收所有仍在跑的 bg 进程。暂定决策,理由与后续方向见 bg-reap.ts
        // 模块头注释。放在最前:回收的快照同步取,防紧接的 promote 竞态;
        // fire-and-forget,kill 失败绝不阻塞收尾(reapAllBgProcesses 不抛)。
        // 1.6.0:按归属线回收——只杀本交互线发起的 bg,invoke 线的不连坐。
        void reapBgOnLifecyclePoint('turn-end', { ownerSessionId: turnSessionId });
        // 1.8.7 P5：turn 收尾释放环境占用（token 匹配才摘——本 turn 起跑后
        // 环境若被别的线登记过，本释放不动它）。
        if (occupancyToken) releaseEnv(occupancyToken.envId, occupancyToken);
        // P3b：turn 收尾打活跃度戳——长跑 turn 刚结束不该被空闲回收误判。
        host.markUsed();
        host.busy = false;
        host.streamingAssistantId = null;
        host.currentAbort = null;
        // B5(1.2.6):drain 残留 steering。pi 只在 turn 间轮询 steering
        // (agent-loop.js),agent 收尾走的是 getFollowUpMessages(本引擎没传)
        // ——最后一跳 LLM 期间到达的纠偏永远等不到注入点,会滞留到下一条
        // 无关消息开 turn 时被注入别人的 turn。这里把残留转到 FIFO 队首,
        // 由紧接的 promote 作为独立 turn 开跑。选队首而非队尾的取舍:
        // steering 的语义是「尽快送达的当下纠偏」,排尾会让它落后于更早
        // 排队但意图更旧的 FIFO 项;多条残留保持相互到达序(unshift 展开)。
        const orphaned = host.queues.drainSteering();
        if (orphaned.length > 0) {
          for (const item of orphaned) {
            broadcast('chat:steering-cancelled', { queueId: item.queueId, sessionId: host.sessionId }, { line: host.sessionId });
          }
          host.queues.prependFifo(orphaned);
          console.log(`[pi-engine] ${orphaned.length} 条 steering 未赶上注入,转 FIFO 队首续跑`);
        }
        // W1 — turn done(idle):FIFO 有待接项时不发 idle,紧接的 promote
        // 会立刻发 running,避免状态行闪变。
        // 1.6.9 #1：空产出 turn 的自动续跑优先于队列推进——它是本 turn 的
        // 延续（同一逻辑回合），不该排在 FIFO 之后。
        if (host.queues.fifoLength === 0 && !host.pendingEmptyContinuation) host.broadcastChatStatus();
        if (host.pendingEmptyContinuation) {
          host.pendingEmptyContinuation = false;
          console.warn(`[pi-engine] turn 空产出（连续 ${host.emptyTurnStreak} 次）——自动续跑一轮`);
          host.startResolvedTurn({ text: EMPTY_TURN_CONTINUE_TEXT }, '');
        } else {
          host.promotePiQueue();
        }
      });
  }

  async run(
    input: PiSendInput,
    resolution: LoopModelResolution,
    env: EnvironmentEntry | null,
    toolNames: string[],
    assistantMessage: MessageWire,
    abort: AbortController,
    grounding: string,
    // B3(1.2.6):起跑时的 sessionId 快照(语义见 startPiTurn 快照点注释)。
    // 本函数内一切按线读写(历史加载/续存/压缩标记/标题钩子/缺口埋点)
    // 一律用快照,不动态读 host.sessionId——否则 busy 强停换线后,旧 turn
    // 的尾部会写进新会话的 jsonl(串线)。
    turnSessionId: string,
    // W1 steering 轮询闭包——由 startPiTurn 构造注入(闭包本体注释见构造点)。
    getSteeringMessages: () => Promise<AgentMessage[]>,
  ): Promise<void> {
    const host = this.host;
    const startedAt = Date.now();
    // grounding(W1 @ 注入)只进 loop prompt,不进用户气泡(气泡显示原文)。
    const text = input.text.trim();
    const promptText = grounding ? `${grounding}\n\n${text}` : text;
    const historyLoadStart = nowMs();
    const stored = loadLoopSession(turnSessionId);
    const historyLoadMs = elapsedMs(historyLoadStart);
    // 轨迹完整性配套:起跑即落盘的当轮 user 可能已在文件尾部——历史里要
    // 摘掉(否则它在 LLM context 里出现两次:history 尾部 + 本轮 prompt)。
    // 按 role+content 与起跑记录比对;异步落盘尚未完成时文件里还没有,原样。
    const startRec = host.turnStartPersisted;
    let history = stored.messages;
    if (startRec && startRec.sessionId === turnSessionId && history.length > 0) {
      const lastMsg = history[history.length - 1] as { role?: string; content?: unknown };
      if (lastMsg.role === 'user' && sameMessageContent(lastMsg.content, startRec.content)) {
        history = history.slice(0, -1);
      }
    }

    // 1.2.7(域补丁):域判定一次算出,系统提示(skills/caps/研究记忆)与
    // 执行栈(子代理清单按域收窄)共用同一 domain——同一 turn 内域只有
    // 一个事实源,不会提示说一套、可派发子代理是另一套。
    const scenario = host.resolvePiScenario();
    const caps = scenario.type === 'security'
      ? await collectSecurityCapabilities(host.agentDir)
      : undefined;
    const domain = caps ? resolveSessionDomain(history, caps) : undefined;
    const { tools, beforeToolCall, afterToolCall, blockedToolNames } =
      host.buildTurnStack(env, resolution, toolNames, true, turnSessionId, domain);
    const assembleStart = nowMs();
    // 1.2.6（C-11）：压缩阈值估算纳入系统提示——提示先于 transform 组装,
    // 系统提示按 chars/2 折算进阈值（estimateMessagesTokens 口径,中英混合
    // 保守折算;与消息体的 chars/4 启发式不同）。
    let systemPrompt = await host.assemblePiSystemPrompt(
      env,
      scenario,
      // A2-2(1.5.4):注入锚点补当前轮用户消息——history 是当轮 prompt 之前
      // 的历史,不含本轮;补上后当前话题当轮参与专家注入打分(首轮也可注入)。
      [...history, { role: 'user', content: promptText, timestamp: startedAt } as AgentMessage],
      { caps, domain },
      turnSessionId,
    );
    // provider 级串行工具调用(见 SERIAL_TOOL_CALL_RULE):并发 tool_call 会撞
    // 上不支持并行配对的网关,提示层先掐掉。
    const assembleMs = elapsedMs(assembleStart);
    const promptSections = host.lastPromptSections;
    if (resolution.serialToolCalls) systemPrompt += `\n\n${SERIAL_TOOL_CALL_RULE}`;
    const contextWindow = resolution.model.contextWindow || 200_000;
    // 1.7.2 M2a:交互档案检查点——轮数确定性注入 + 工作记忆即将置换时强制
    // 一轮（程序决定时机,模型执行整理;实机:交互线无检查点 archive 欠维护）。
    {
      const userCount = history.filter((m) => m.role === 'user').length;
      const nearEvict = estimateMessagesTokens(history, systemPrompt.length)
        > Math.floor(contextWindow * WORKING_MEMORY_TARGET_RATIO);
      const checkpoint = buildArchiveCheckpointLine(userCount, nearEvict);
      if (checkpoint) systemPrompt += `\n\n${checkpoint}`;
    }
    // 系统提示落盘(轨迹完整性):记录模型当轮实际看到的完整系统提示(含
    // 档案检查点行),先于本批消息、先于 LLM 调用——被杀的轮也能还原
    // 「模型当时看到了什么」。hash 去重:不变不写。
    await persistSystemPromptRecord(turnSessionId, systemPrompt, stored.systemPrompts, history.length);
    // 1.5.3:校准系数从会话 meta 读（真实 API ÷ 启发式,上轮学习落盘）;
    // 本轮是否触发过压缩由 onCompact 闭包打标——压缩过的轮次不学习
    // (锚被污染:压缩轮 usage 是裁后体量,学进去系数会塌)。
    let compactedThisTurn = false;
    const onCompactMark = () => {
      compactedThisTurn = true;
      void markLoopSessionCompacted(turnSessionId).catch(() => {});
    };
    const transformContext = makeWindowTransform(
      {
        contextWindow,
        systemPromptChars: systemPrompt.length,
        sessionId: turnSessionId,
        persistedMessageCount: history.length,
        pinnedRanges: () => getRecallPins(turnSessionId),
      },
      onCompactMark,
    );

    // 图片输入:pi user 消息的 image 块(与文本同一条消息)。
    const promptContent: (TextContent | ImageContent)[] | undefined = input.images?.length
      ? [
          { type: 'text', text: promptText },
          ...input.images.map((img): ImageContent => ({ type: 'image', data: img.data, mimeType: img.mimeType })),
        ]
      : undefined;
    // 1.3.2 决策注入:决策消息无图片,走 messages 形态带 decision marker
    // (随 done.messages 进 loop 持久化,重放经 loopMessagesToWire 还原)。
    const decisionPromptMessage: AgentMessage | undefined = input.decision && !promptContent
      ? ({ role: 'user', content: promptText, timestamp: Date.now(), decision: input.decision } as AgentMessage)
      : undefined;

    let fullText = '';
    let lastUsage: { input: number; output: number; cacheRead: number; cacheWrite: number } | null = null;
    let doneMessages: AgentMessage[] = [];
    let failed: string | null = null;
    // 1.6.9 #1：turn 空产出检测的计数（thinking 烧穿 output 预算 = 零可见
    // 文本 + 零工具调用的假死形态，实机事故 mtste950 9.8h）。
    let toolCallCount = 0;
    let hitOutputLimit = false;

    // P3a:additive sessionId——runLoop 事件流(thinking/tool-use/message-complete
    // 等 object payload)全部属于本 turn 快照线,P3b 按线分流的路由键。
    // string payload(chat:message-chunk 的增量文本)形状被客户端钉死,不强包,
    // 维持原样——P3b 分流走 broadcast 第三参的路由元数据通道({line}),
    // payload 形状逐字节不动。
    const tagLinePayload = (data: unknown): unknown =>
      typeof data === 'object' && data !== null
        ? { ...(data as Record<string, unknown>), sessionId: turnSessionId }
        : data;
    const broadcastLine = (event: string, data: unknown): void =>
      broadcast(event, tagLinePayload(data), { line: turnSessionId });

    // 1.2.7(§四) 溢出兜底:pi agentLoop 无内建压缩重试——done 时按
    // isContextOverflow 判定(provider 错误正则/静默溢出/length 截断),命中
    // 则用强制压缩(FORCE_COMPACTION_RATIO 激进预算)重跑本 turn,
    // 每 turn 限 1 次(pi 文档的 one bounded compact-and-retry);再溢出由
    // 压缩侧 stillOver 日志引导 /reset。只对 stopReason=error 的失败 turn
    // 重试(failed 非空):静默溢出是正常完成,下一次调用的 transform 阈值
    // 判定自会压缩,重试纯属浪费。
    let overflowRetried = false;
    for (;;) {
      fullText = '';
      lastUsage = null;
      doneMessages = [];
      failed = null;
      let willRetry = false;
      // 溢出错误条延迟裁决:pi 契约里 error 恒由 agent_end 紧随 done 收尾,
      // 到 done 才能判定是否压缩重试——重试则这条错误条与本次
      // message-complete 都是噪音(重试续同一气泡),丢弃;不重试在 done
      // 前补播,保序。
      let deferredError: SseOut[] | null = null;
      const attemptTransform = overflowRetried
        ? makeWindowTransform(
            // 溢出兜底重试：窗口预算再收紧（1.2.7 FORCE 口径改走窗口置换）。
            {
              contextWindow,
              systemPromptChars: systemPrompt.length,
              targetRatio: WINDOW_OVERFLOW_RETRY_RATIO,
              persistedMessageCount: history.length,
              pinnedRanges: () => getRecallPins(turnSessionId),
            },
            onCompactMark,
          )
        : transformContext;
      for await (const event of runLoop({
        ...(decisionPromptMessage
          ? { messages: [decisionPromptMessage] }
          : promptContent
            ? { messages: [{ role: 'user', content: promptContent, timestamp: Date.now() } as AgentMessage] }
            : { prompt: promptText }),
        history,
        systemPrompt,
        model: resolution.model,
        models: resolution.models,
        getApiKey: resolution.getApiKey,
        tools,
        signal: abort.signal,
        beforeToolCall,
        afterToolCall,
        transformContext: attemptTransform,
        // W1 steering(纠偏档):闭包由 startPiTurn 构造注入(B6 补 wire +
        // B5 归属登记都在构造点);pi 在 turn 间轮询,返回 [] = 无注入。
        getSteeringMessages,
        // k3 等 reasoning 模型开 thinking(v1 固定 low 档;thinkingLevelMap 在 pi 目录)。
        reasoning: resolution.model.reasoning ? 'low' : undefined,
      })) {
        if (event.type === 'text-delta') fullText += event.delta;
        if (event.type === 'tool-call') toolCallCount += 1;
        if (event.type === 'error') failed = event.error;
        if (event.type === 'done') {
          doneMessages = event.messages;
          const lastAssistant = [...event.messages].reverse().find((m) => m.role === 'assistant');
          if (lastAssistant?.usage) {
            const u = lastAssistant.usage;
            lastUsage = { input: u.input, output: u.output, cacheRead: u.cacheRead, cacheWrite: u.cacheWrite };
          }
          // stopReason=length = output 预算截断（thinking 烧穿的直接证据）
          if (lastAssistant && (lastAssistant as { stopReason?: string }).stopReason === 'length') hitOutputLimit = true;
          willRetry = !overflowRetried && !!failed && !abort.signal.aborted
            && !!lastAssistant && isContextOverflow(lastAssistant, contextWindow);
        }
        if (event.type === 'error') {
          // 用户主动中断(Esc/stop)的 turn 收尾错误不上屏——中断分隔线已告知,
          // 红色 "This operation was aborted" 错误条是纯噪音(活体实测);
          // 非中断错误延迟到 done 裁决(溢出重试则丢弃)。
          if (!abort.signal.aborted) deferredError = mapLoopEventToSse(event, { model: resolution.modelId, startedAt });
          continue;
        }
        if (event.type === 'done') {
          if (willRetry) continue;
          if (deferredError) {
            for (const sse of deferredError) broadcastLine(sse.event, sse.data);
            deferredError = null;
          }
        }
        for (const sse of mapLoopEventToSse(event, { model: resolution.modelId, startedAt })) {
          broadcastLine(sse.event, sse.data);
        }
      }
      if (!willRetry) {
        // 防御:流异常结束(无 done)时补播延迟的错误条,不吞错。
        if (deferredError) for (const sse of deferredError) broadcastLine(sse.event, sse.data);
        break;
      }
      overflowRetried = true;
      console.warn(`[pi-engine] 上下文溢出(${failed ?? 'unknown'}),强制压缩后重试本 turn(限 1 次)`);
    }

    // 落终态:assistant 气泡内容 + 会话续存(done.messages 只含新增,无重复)。
    // B3:续存目标 = 起跑快照线,不是 host.sessionId(中途换线不串线)。
    assistantMessage.content = fullText;
    // 1.5.3 校准学习:仅未压缩轮次(压缩轮 usage 是裁后体量,学进去系数
    // 会塌)。真实 API usage ÷ 同内容启发式估算——分子(末次 LLM 调用实测
    // input)含当轮新增消息,分母也必须含(history + doneMessages),否则
    // 口径错位比值恒 >1,工具密集轮顶到钳位。钳 [0.8, 6] 防离群,
    // 经 appendLoopMessages meta 落盘供下轮 evaluateCompaction 乘用。
    let learnedCalibration: number | undefined;
    if (lastUsage && !compactedThisTurn) {
      const heuristic = estimateMessagesTokens([...history, ...doneMessages], systemPrompt.length);
      const real = lastUsage.input + lastUsage.cacheRead + lastUsage.cacheWrite;
      if (heuristic > 0 && real > 0) {
        const c = real / heuristic;
        if (Number.isFinite(c)) learnedCalibration = Math.min(6, Math.max(0.8, c));
      }
    }
    if (doneMessages.length > 0) {
      // 轨迹完整性去重:doneMessages[0] 与起跑即落盘的 user 相同(role+
      // content)→ 丢弃,文件里 user 恰好一次(完成轮与旧版同序同内容)。
      // 起跑写失败(promise=false)或 doneMessages[0] 不是该 user(防呆:
      // pi 契约外形态)则全量照写——宁可重复一条 user,也不丢用户消息。
      let batch = doneMessages;
      const rec = host.turnStartPersisted;
      if (rec && rec.sessionId === turnSessionId) {
        host.turnStartPersisted = null;
        const startOk = await rec.promise;
        const first = batch[0] as { role?: string; content?: unknown };
        if (startOk && first?.role === 'user' && sameMessageContent(first.content, rec.content)) {
          batch = batch.slice(1);
        }
      }
      if (batch.length > 0) {
        await persistTrajectory(
          turnSessionId,
          batch,
          { model: resolution.modelId, providerId: resolution.providerId, tokenCalibration: learnedCalibration },
          'turn 收尾',
        );
      }
    }

    // context-usage(与 SDK 路径同一事件、同一 computeContextUsage 归一化)。
    if (lastUsage) {
      const usage = computeContextUsage({
        occupiedTokens: lastUsage.input + lastUsage.cacheRead,
        runtimeWindow: resolution.model.contextWindow || null,
        source: 'builtin',
        model: resolution.modelId,
        lookupWindow: () => resolution.model.contextWindow || null,
      });
      broadcast('chat:context-usage', { ...usage, sessionId: turnSessionId }, { line: turnSessionId });
    }

    // M4c — turn 完成点挂点(蒸馏弧/标题;原 SDK turn 完成处的同等埋点)。
    // 1) 自动标题:火 forget,失败不影响 turn(turn-hooks 契约)。
    firePostTurnTitleHook(turnSessionId, resolution.modelId, input.providerEnv);
    // 2) 能力缺口事件(WORK_LOOP §5):幻觉工具被 boundary 白名单拦截 /
    //    上游报 unknown skill/tool → gap_events(懒加载 store,静默失败)。
    host.recordGapEvents(failed, blockedToolNames, turnSessionId);

    if (failed && !abort.signal.aborted) {
      console.error(`[pi-engine] turn 失败: ${failed}`);
    }

    // 1.6.9 #1：turn 空产出检测与自动续跑——零可见文本 + 零工具调用且非失败
    // 非中断（thinking 烧穿 output 预算的假死形态：实机事故 9.8h 假死）。
    // 自动续跑上限 2 连，超出停止并明确报错上屏（不再静默）。
    const emptyTurn = fullText.trim() === '' && toolCallCount === 0 && !failed && !abort.signal.aborted;
    host.emptyTurnStreak = emptyTurn ? host.emptyTurnStreak + 1 : 0;
    host.pendingEmptyContinuation = emptyTurn && host.emptyTurnStreak <= EMPTY_TURN_CONTINUE_LIMIT;
    emitTurnMetrics({
      turnId: turnSessionId,
      scenario: scenario.type,
      envId: env?.id ?? 'none',
      providerId: resolution.providerId ?? 'unknown',
      modelId: resolution.modelId,
      status: failed ? 'error' : abort.signal.aborted ? 'skipped' : 'ok',
      durationMs: Date.now() - startedAt,
      historyMessages: history.length,
      newMessages: doneMessages.length,
      toolCalls: toolCallCount,
      promptChars: systemPrompt.length,
      assembleMs,
      historyLoadMs,
      compacted: compactedThisTurn,
      emptyTurn,
      continued: host.pendingEmptyContinuation,
      hitOutputLimit,
      domain,
      usage: lastUsage ?? undefined,
      sections: promptSections,
    });
    if (emptyTurn && !host.pendingEmptyContinuation) {
      const limitNote = hitOutputLimit ? '（stopReason=length：output 预算截断，thinking 烧穿的直接证据）' : '';
      broadcast('chat:message-error',
        `连续 ${host.emptyTurnStreak} 回合无可见产出${limitNote}——已停止自动续跑；请换模型或降 thinking 档后重试`,
        { line: turnSessionId });
    }
  }

  
}
