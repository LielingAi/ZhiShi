/**
 * 系统提示组装（W4：从 `loop/chat-engine.ts` 抽出）。
 *
 * 只接收“输入 + 线的少量状态”（agentDir / sessionId / lineMission / boundSessionMetaId），
 * 不持引擎实例；分段字符数通过返回值回传（调用方写入 `lastPromptSections` 观测）。
 */
import type { AgentMessage } from '@earendil-works/pi-agent-core';

import type { EnvironmentEntry } from '../../shared/config-types';
import type { ResearchTaskKind } from '../../shared/research-kinds';
import { getSessionMetadata } from '../SessionStore';
import { envTagForEntry } from '../environment/registry';
import { loadDistilledMemoryForPrompt } from 'zhishi-memory-core/distill';
import { distilledEntryIds, noteInjectedMemory, researchMemoryEntryIds } from '../memory/recall-injection';
import { buildSystemPromptAppend, type InteractionScenario } from '../system-prompt';
import {
  collectResearchMemory,
  collectSecurityCapabilities,
  resolveSessionDomain,
  type SecurityCapabilitiesData,
} from '../system-prompt-security';
import { filterAgentsByDomain, loadBundledAgents } from '../agents/bundled-agents';
import { isMissionKind } from '../../shared/mission';
import { loadArchive, type ArchiveSnapshot } from './archive';
import { collectExpertInjection, lastUserTextOf } from './expert-inject';
import { loadTaskState } from './task-state';

/**
 * 基座身份段:pi 引擎自己的身份 + env_exec 教学 + 当前锚定环境(动态拼,
 * 模型要知道自己在哪)。完整系统提示 = 基座段 + buildSystemPromptAppend
 * 输出,见 assemblePiSystemPrompt。
 */
const PI_SYSTEM_PROMPT =
  '你是安全研究助手,工作在选定的研究环境(隔离 VM/SSH 主机)里。' +
  '查/改环境内的事实必须用 env_exec——命令在环境内部执行,不是宿主机;不要猜测环境事实。' +
  '无法执行的请求(边界规则拦截)如实告知用户。';

/** 基座段:静态身份 + 当前锚定环境的明确信息(env id/kind/address)。 */
function buildBaseSystemPrompt(env: EnvironmentEntry | null): string {
  if (!env) {
    return PI_SYSTEM_PROMPT +
      '当前未锚定研究环境(host 选定):本会话没有 env_exec 工具,涉及环境内事实时请用户先锚定环境。';
  }
  const locator = env.address ?? env.host ?? env.container ?? env.vmName ?? '';
  return PI_SYSTEM_PROMPT +
    `当前锚定环境:${envTagForEntry(env)}(id=${env.id}, kind=${env.kind}${locator ? `, address=${locator}` : ''})` +
    '——env_exec 的命令就在这个环境里执行。';
}

export interface PromptSectionStat {
  name: string;
  chars: number;
}

export interface PromptAssemblyInput {
  env: EnvironmentEntry | null;
  /** B2(1.2.6)：场景由调用方给（cron invoke 可直接传 cron 场景）。 */
  scenario: InteractionScenario;
  /** 最近消息（域判定/专家注入/记忆记账的锚；调用方须并入当前轮用户消息）。 */
  historyMessages?: readonly AgentMessage[];
  /** 调用方已算好 caps/domain 时透传（同一 turn 单一事实源）。 */
  precomputed?: { caps?: SecurityCapabilitiesData; domain?: ResearchTaskKind };
  /** 研究档案按线装载；缺省用 sessionId。 */
  archiveSessionId?: string;
  agentDir: string;
  sessionId: string;
  /** 线态 mission（`lineMissions.get(currentEnvKey)`）。 */
  lineMission?: string;
  /** 绑定 meta id（用于读 meta mission）。 */
  boundSessionMetaId: string | null;
}

export interface PromptAssemblyResult {
  prompt: string;
  sections: PromptSectionStat[];
}

/**
 * 每 turn 组装的完整系统提示 = 基座段 + buildSystemPromptAppend 全量输出。
 * 逐 turn 重组：蒸馏记忆/研究记忆要新鲜；组装失败落回基座段，不阻塞会话。
 */
export async function assemblePiSystemPrompt(input: PromptAssemblyInput): Promise<PromptAssemblyResult> {
  const { env, scenario } = input;
  const historyMessages = input.historyMessages ?? [];
  const sections: PromptSectionStat[] = [];
  const base = buildBaseSystemPrompt(env);
  try {
    const caps = input.precomputed
      ? input.precomputed.caps
      : scenario.type === 'security' || scenario.type === 'auto-run'
        ? await collectSecurityCapabilities(input.agentDir)
        : undefined;
    const domain = input.precomputed
      ? input.precomputed.domain
      : caps ? resolveSessionDomain(historyMessages, caps) : undefined;
    const archiveSession = input.archiveSessionId ?? input.sessionId;
    const taskState = loadTaskState(archiveSession) ?? undefined;
    let researchArchive: ArchiveSnapshot | undefined;
    if (scenario.type === 'security' || scenario.type === 'auto-run') {
      try {
        const loaded = loadArchive(archiveSession);
        researchArchive = loaded.entities.length > 0 ? loaded : undefined;
      } catch (err) {
        console.warn('[pi-engine] 研究档案装载失败,按零注入:', err instanceof Error ? err.message : String(err));
      }
    }
    const expertKnowledge = scenario.type === 'security' || scenario.type === 'auto-run'
      ? collectExpertInjection({
          archive: researchArchive,
          lastUserText: lastUserTextOf(historyMessages),
          domain,
          sessionId: archiveSession,
        })
      : undefined;
    const distilledMemory = loadDistilledMemoryForPrompt();
    const securityResearchMemory = scenario.type === 'security' || scenario.type === 'auto-run'
      ? collectResearchMemory()
      : undefined;
    noteInjectedMemory(
      [...distilledEntryIds(distilledMemory), ...researchMemoryEntryIds(securityResearchMemory)],
      lastUserTextOf(historyMessages),
    );
    const append = buildSystemPromptAppend(scenario, {
      runtime: 'builtin',
      onSection: (name, chars) => sections.push({ name, chars }),
      taskState,
      distilledMemory,
      securityCapabilities: caps,
      securityResearchMemory,
      securityResearchDomain: domain,
      researchArchive,
      expertKnowledge,
      mission: (() => {
        const lineMission = input.lineMission;
        if (lineMission !== undefined) return isMissionKind(lineMission) ? lineMission : undefined;
        if (!input.boundSessionMetaId) return undefined;
        const m = getSessionMetadata(input.boundSessionMetaId)?.mission;
        return isMissionKind(m) ? m : undefined;
      })(),
      subagents: env
        ? filterAgentsByDomain(loadBundledAgents(), domain).map((a) => ({ name: a.name, description: a.description }))
        : undefined,
      cliToolsEnabled: true,
      cliHostShell: false,
    });
    return { prompt: append ? `${base}\n\n${append}` : base, sections };
  } catch (err) {
    console.warn('[pi-engine] 系统提示组装失败,落回基座段:', err);
    return { prompt: base, sections };
  }
}
