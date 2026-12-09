import { emitPerfTrace } from '../utils/perf-trace';

export interface PromptSectionMetric {
  name: string;
  chars: number;
}

export interface TurnMetricsInput {
  turnId: string;
  scenario: string;
  envId: string;
  providerId: string;
  modelId: string;
  status: 'ok' | 'error' | 'skipped';
  durationMs: number;
  historyMessages: number;
  newMessages: number;
  toolCalls: number;
  promptChars: number;
  assembleMs: number;
  historyLoadMs: number;
  compacted: boolean;
  emptyTurn: boolean;
  continued: boolean;
  hitOutputLimit: boolean;
  domain?: string;
  usage?: { input: number; output: number; cacheRead: number; cacheWrite: number };
  sections: PromptSectionMetric[];
}

/**
 * I0 观测：每轮一条 `[perf] trace=turn` 结构化日志。
 *
 * 目的不是“好看”，而是给后续迭代一个可对照的基线：
 * - promptChars + section.*：本轮到底给模型喂了多少、各段占比；
 * - historyMessages/newMessages/toolCalls：会话规模与工具密度；
 * - assembleMs/historyLoadMs/durationMs：每轮固定开销；
 * - usage：真实 token（来自 provider），用于校准估算。
 *
 * 只读、只在 turn 结束调用，不改变任何决策。
 */
export function emitTurnMetrics(m: TurnMetricsInput): void {
  const detail: Record<string, string | number | boolean> = {
    scenario: m.scenario,
    envId: m.envId,
    providerId: m.providerId,
    modelId: m.modelId,
    historyMessages: m.historyMessages,
    newMessages: m.newMessages,
    toolCalls: m.toolCalls,
    promptChars: m.promptChars,
    assembleMs: m.assembleMs,
    historyLoadMs: m.historyLoadMs,
    compacted: m.compacted,
    emptyTurn: m.emptyTurn,
    continued: m.continued,
    hitOutputLimit: m.hitOutputLimit,
  };
  if (m.domain) detail.domain = m.domain;
  if (m.usage) {
    detail.usageInput = m.usage.input;
    detail.usageOutput = m.usage.output;
    detail.usageCacheRead = m.usage.cacheRead;
    detail.usageCacheWrite = m.usage.cacheWrite;
  }
  for (const s of m.sections) detail[`section.${s.name}`] = s.chars;

  emitPerfTrace({
    trace: 'turn',
    phase: 'complete',
    turnId: m.turnId,
    sessionId: m.turnId,
    status: m.status,
    durationMs: m.durationMs,
    count: m.toolCalls,
    detail,
  });
}
