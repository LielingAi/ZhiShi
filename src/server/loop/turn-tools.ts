/**
 * 回合工具栈装配（W4：从 `loop/chat-engine.ts` 的 `buildTurnStack` 抽出）。
 *
 * 输入 = env/resolution/toolNames/broadcast 标志/sessionId/domain + 少量引擎上下文
 * （agentDir、anchor getter、bg 完成缓冲）；不持引擎实例。
 */
import type { AgentTool } from '@earendil-works/pi-agent-core';

import type { EnvironmentEntry } from '../../shared/config-types';
import type { ResearchTaskKind } from '../../shared/research-kinds';
import { defaultLoopSessionDir } from 'zhishi-loop-core/session';
import { makeOutputGuardHook } from 'zhishi-loop-core/output-guard';
import { toolResultText } from 'zhishi-loop-core/sse-adapter';
import { originatorForSession } from '../auth/actor';
import { filterAgentsByDomain, loadBundledAgents } from '../agents/bundled-agents';
import { broadcast } from '../sse';
import { makeBoundaryHook } from './boundary';
import { createCodeQueryTool } from './code-query';
import { createDecisionTool } from './decision';
import { createDeclareCompletionTool } from './declare-completion';
import { createExpertDraftTool, createExpertSearchTool } from './expert';
import { createIntelSearchTool } from './intel';
import type { LoopModelResolution } from './pi-provider';
import { pinRecallLines } from './recall-pins';
import { createRecallTool } from './recall';
import { createDelegateTaskTool } from './subagent';
import { loadTaskState, renderDeadEndNudge } from './task-state';
import { createEnvBgTool, createEnvExecTool, createResearchLogTool, createArchiveTool } from './tools';

export interface BgNote {
  tag: string;
  status: string;
  exitCode?: number;
}

export interface BuildTurnStackInput {
  env: EnvironmentEntry | null;
  resolution: LoopModelResolution;
  toolNames: string[];
  broadcastEvents: boolean;
  sessionId: string;
  /** 会话域——子代理继承主 agent 的域（可派发清单按 domain.json subagents 收窄）。 */
  domain?: ResearchTaskKind;
  /** 档案来源锚取值闭包（交互 turn 读引擎字段；headless invoke 恒 undefined）。 */
  getAnchorMessageId: () => string | undefined;
  /** headless 线的工作区显式锚；缺省回落 agentDir。 */
  workspaceAnchor?: string;
  /** 回落 agentDir（research_log 事件归属）。 */
  agentDir: string;
  /** bg 完成注入缓冲（turn 起跑/steering 排干）。 */
  pendingBgNotes: BgNote[];
}

export interface TurnStack {
  tools: AgentTool[];
  beforeToolCall: ReturnType<typeof makeBoundaryHook>;
  afterToolCall: ReturnType<typeof makeOutputGuardHook>;
  blockedToolNames: string[];
}

export function buildTurnStack(input: BuildTurnStackInput): TurnStack {
  const {
    env,
    resolution,
    toolNames,
    broadcastEvents,
    sessionId,
    domain,
    getAnchorMessageId,
    workspaceAnchor,
  } = input;
  const tools: AgentTool[] = [
    ...(env ? [createEnvExecTool(env), createCodeQueryTool(env)] : []),
    createResearchLogTool(workspaceAnchor ?? input.agentDir, {
      loopSessionId: sessionId,
      ...(env ? { envId: env.id } : {}),
    }),
    // 1.4.4 研究档案：显式研究状态的写通道（宿主原生，无条件注册）。
    createArchiveTool({
      getSessionId: () => sessionId,
      getAnchor: () => ({ messageId: getAnchorMessageId() }),
      broadcastFn: broadcast,
    }),
    // 1.1.2 情报横切：宿主侧情报检索，无条件注册（不依赖 env）。
    createIntelSearchTool(),
    // 1.2.1 专家知识层：决策级检索 + 起草通道，同 intel_search 无条件注册。
    createExpertSearchTool(),
    createExpertDraftTool(),
    // 1.3.2 决策面板：request_decision 无条件注册；归属线 = 本 turn 快照线。
    createDecisionTool({ getSessionId: () => sessionId }),
    // 1.4.1 达成宣布：declare_completion 无条件注册。
    createDeclareCompletionTool({ getSessionId: () => sessionId }),
    // 1.5.3 指针取回：recall 无条件注册。
    createRecallTool({ getSessionId: () => sessionId }),
  ];
  if (env) {
    // W1(design-spec §8)— delegate_task 接回生产路径（深度限 1 由 subagent 结构性保证）。
    tools.push(createEnvBgTool(env, broadcastEvents
      ? {
          ownerSessionId: sessionId,
          onLifecycle: (ev) => {
            if (ev.kind === 'started') {
              broadcast('chat:bg-started', { tag: ev.tag, pid: ev.pid, commandPreview: ev.commandPreview, sessionId }, { line: sessionId });
            } else {
              broadcast('chat:bg-finished', {
                tag: ev.tag,
                status: ev.status,
                ...(ev.exitCode !== undefined ? { exitCode: ev.exitCode } : {}),
                sessionId,
              }, { line: sessionId });
              // 1.6.7 R2：完成信号回注 loop——进缓冲，由 turn 起跑 grounding / steering 两个注入点排干。
              input.pendingBgNotes.push({ tag: ev.tag, status: ev.status, exitCode: ev.exitCode });
            }
          },
        }
      : { ownerSessionId: sessionId }));
    // I3：把父线任务状态里的“已排除/下一步”注入子代理提示（只读共享证据）。
    const parentTaskState = loadTaskState(sessionId);
    const sharedSubContext = parentTaskState ? renderDeadEndNudge(parentTaskState, 800) : '';
    tools.push(createDelegateTaskTool({
      env,
      resolution,
      parentAllowedTools: toolNames,
      ...(sharedSubContext ? { sharedContext: sharedSubContext } : {}),
      // 1.1.10(A′)— 子 loop 持久化:与主会话同一 loop-sessions 默认目录。
      storeDir: defaultLoopSessionDir(),
      // 子代理定义(bundled-agents)按会话域收窄。
      agents: filterAgentsByDomain(loadBundledAgents(), domain).map((a) => ({ name: a.name, body: a.body })),
      ...(broadcastEvents
        ? {
            notify: {
              started: (taskId, description) => {
                broadcast('chat:subagent-started', { taskId, description, sessionId }, { line: sessionId });
              },
              finished: (taskId, description, summary, error, childLoopSessionId) => {
                const trimmed = summary.length > 200 ? `${summary.slice(0, 200)}…` : summary;
                broadcast('chat:subagent-finished', {
                  taskId,
                  description,
                  summary: trimmed,
                  status: error ? 'failed' : 'completed',
                  ...(error ? { error } : {}),
                  ...(childLoopSessionId ? { loopSessionId: childLoopSessionId } : {}),
                  sessionId,
                }, { line: sessionId });
              },
            },
            onLoopEvent: (taskId, event) => {
              if (event.type === 'tool-call') {
                broadcast('chat:subagent-tool-use', {
                  subagentId: taskId,
                  id: event.toolCallId,
                  name: event.toolName,
                  input: event.args ?? {},
                  sessionId,
                }, { line: sessionId });
              } else if (event.type === 'tool-result') {
                broadcast('chat:subagent-tool-result-complete', {
                  subagentId: taskId,
                  toolUseId: event.toolCallId,
                  content: toolResultText(event.result),
                  isError: event.isError,
                  sessionId,
                }, { line: sessionId });
              }
            },
          }
        : {}),
    }));
  }
  // 结构性白名单——boundary 据此把幻觉工具(白名单外)拦下并记入缺口埋点。
  const effectiveToolNames = toolNames;
  const registeredTools = tools.filter((t) => effectiveToolNames.includes(t.name));
  const baseBoundary = makeBoundaryHook(env, {
    allowedTools: effectiveToolNames,
    // P2:system-config ask 的归属 = 本 turn 起跑人。
    getRequestedBy: () => originatorForSession(sessionId).name,
    // P3a:system-config ask 挂线 id(additive)。
    getSessionId: () => sessionId,
  });
  // 包装 boundary:记录幻觉工具(白名单外被拦)供 turn 完成点的缺口埋点。
  const blockedToolNames: string[] = [];
  const beforeToolCall: typeof baseBoundary = async (ctx, signal) => {
    const r = await baseBoundary(ctx, signal);
    if (r?.block && !effectiveToolNames.includes(ctx.toolCall.name)) {
      blockedToolNames.push(ctx.toolCall.name);
    }
    return r;
  };
  // recall 取回的内容要钉住（见 recall-pins）：否则下一轮就被窗口置换挤出去。
  const baseAfterToolCall = makeOutputGuardHook();
  const afterToolCall: typeof baseAfterToolCall = async (ctx) => {
    const out = await baseAfterToolCall(ctx);
    if (ctx.toolCall.name === 'recall' && !ctx.isError) {
      const lines = (ctx.toolCall as { arguments?: { lines?: unknown } }).arguments?.lines;
      if (typeof lines === 'string') pinRecallLines(sessionId, lines);
    }
    return out;
  };
  return { tools: registeredTools, beforeToolCall, afterToolCall, blockedToolNames };
}
