/**
 * 轨迹/系统提示落盘（W4：从 chat-engine 抽出）。
 * 写纪律：一次短退避重试；仍败 sendLog warn（不静默吞）。
 */
import type { AgentMessage } from '@earendil-works/pi-agent-core';

import {
  appendLoopMessages,
  appendLoopSystemPrompt,
  loopSystemPromptHash,
  type LoopSessionSystemPromptRecord,
} from 'zhishi-loop-core/session';

import { sendLog } from '../logger';

/**
 * 轨迹持久化(带一次短退避重试):写失败不再静默吞——重试仍败则 sendLog
 * warn(GUI 日志面板/log history/统一日志文件三路可见,带线 id 与错误)。
 * 返回是否最终成功(调用方据此决定收尾去重:起跑写失败则不去重——宁可
 * 文件里重复一条 user,也不丢用户消息)。
 */
export async function persistTrajectory(
  sessionId: string,
  messages: AgentMessage[],
  meta: { model?: string; providerId?: string; tokenCalibration?: number } | undefined,
  label: string,
): Promise<boolean> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await appendLoopMessages(sessionId, messages, meta);
      return true;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 200));
    }
  }
  const errText = lastErr instanceof Error ? lastErr.message : String(lastErr);
  sendLog('warn', `[pi-engine] 轨迹持久化失败(${label},重试一次后仍失败) line=${sessionId}: ${errText}`);
  return false;
}

/**
 * 系统提示落盘(轨迹完整性):记录模型当轮实际看到的完整系统提示,先于本批消息
 * 写入(pos = 当轮 user 消息之前的下标)。hash 与起跑装载的文件快照末条相同
 * → 不变不写(快路径;appendLoopSystemPrompt 锁内还会对文件真相再核一遍)。
 */
export async function persistSystemPromptRecord(
  sessionId: string,
  content: string,
  knownRecords: LoopSessionSystemPromptRecord[] | undefined,
  pos: number,
): Promise<boolean> {
  const hash = loopSystemPromptHash(content);
  const lastKnown = knownRecords?.[knownRecords.length - 1];
  if (lastKnown?.hash === hash) return false;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await appendLoopSystemPrompt(sessionId, content, { pos });
      return true;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 200));
    }
  }
  const errText = lastErr instanceof Error ? lastErr.message : String(lastErr);
  sendLog('warn', `[pi-engine] 系统提示落盘失败(重试一次后仍失败) line=${sessionId}: ${errText}`);
  return false;
}
