/**
 * chat-engine 顶部纯 helper（W4：从 chat-engine.ts 抽出）。
 * 不碰引擎实例状态：错误分类、中断注记、消息内容比较。
 */
import type { AgentMessage } from '@earendil-works/pi-agent-core';

/** 配置缺失类发送错误(缺 provider 定义/API key)——/chat/send 据此区分 400。 */
export const PI_NO_PROVIDER_ERROR = '无可用的 provider/model(pi 引擎):缺 provider 定义或 API key';

/**
 * /chat/send 错误文本 → HTTP 状态码(1.3.10 C2):配置类错误(无可用的
 * provider/model)是请求方配置问题 → 400;其余保持 429(既有限流语义,
 * 客户端按 429 退避)。
 */
export function chatSendErrorStatus(error: string): number {
  return error === PI_NO_PROVIDER_ERROR ? 400 : 429;
}

/**
 * 中断轮次的系统注记(⟦⟧ 与 session.ts 的截断注记同一惯例)。恢复/重放
 * 装载时,若最后一条持久化消息是没有 assistant 跟随的 user 消息(进程
 * 被杀/掉电——起跑即落盘的 user 在,模型响应没来得及写),追加本条注记,
 * 让模型与人都看得到「这轮断过」;user role 落盘(持久化只收标准 role,
 * 与空产出续跑的「[系统] …」合成消息同——诚实不伪装)。
 */
export const INTERRUPTED_TURN_NOTE =
  '⟦系统注记：上一轮中断——进程停止或会话被杀，上一条用户消息的模型响应未写入⟧';

/** 判注记本身(幂等依据:尾部已是注记 → 不再追加)。 */
export function isInterruptedTurnNote(m: AgentMessage): boolean {
  const content = (m as { content?: unknown }).content;
  return m.role === 'user' && typeof content === 'string' && content.startsWith('⟦系统注记：上一轮中断');
}

/**
 * 消息内容相等（起跑落盘与收尾去重共用）。
 *
 * 结构化浅比较，避免对含图片块或大文本块的消息做两次 `JSON.stringify`
 * （长跑会话每条 user 消息去重都是 O(n) 序列化，累积开销不可忽视）。
 *   - string 直比；
 *   - 数组逐块比对：先 length，再 type，再 text / (data+mimeType)。
 * 形状异常（非 string 非数组）时回退 `JSON.stringify`，保证语义不变。
 */
export function sameMessageContent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  if (!Array.isArray(a) || !Array.isArray(b)) {
    // 非预期形状：回退序列化比较，保证不丢语义。
    return JSON.stringify(a) === JSON.stringify(b);
  }
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] as { type?: string; text?: string; data?: string; mimeType?: string };
    const y = b[i] as { type?: string; text?: string; data?: string; mimeType?: string };
    if (!x || !y || x.type !== y.type) return false;
    if (x.type === 'text') {
      if (x.text !== y.text) return false;
    } else if (x.type === 'image') {
      if (x.data !== y.data || x.mimeType !== y.mimeType) return false;
    } else {
      // 未知块类型：回退序列化比较该块。
      if (JSON.stringify(x) !== JSON.stringify(y)) return false;
    }
  }
  return true;
}
