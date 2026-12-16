/**
 * turn 注记 helper（W4：从 chat-engine 抽出）：bg 完成通知文案 + 排干缓冲。
 */
import type { BgNote } from './turn-tools';

/** 1.6.7 R2：bg 完成通知的统一文案（grounding 与 steering 两通道同一句）。 */
export function formatBgNote(n: BgNote): string {
  return `[后台进程完成] env_bg 任务 tag=${n.tag} 已结束（status=${n.status}` +
    `${n.exitCode !== undefined ? `，exitCode=${n.exitCode}` : ''}）。` +
    // 1.6.10：标注「系统通知，无需回复」——否则模型逐条展开回应，构建密集
    // 会话话密（实机回归教训）；等它的工作才接。
    '（系统通知，无需回复——除非你正在等这个结果；查看输出用 env_bg 的 log 动作。）';
}

/**
 * 1.6.7 R2：排干 bg 完成缓冲。grounding 模式返回合成文本块（进 prompt 不进
 * 气泡）；steering 模式返回逐条文本（调用方负责 wire/replay 纪律）。
 */
export function drainBgNotes(pending: BgNote[], mode: 'grounding'): string;
export function drainBgNotes(pending: BgNote[], mode: 'steering'): string[];
export function drainBgNotes(pending: BgNote[], mode: 'grounding' | 'steering'): string | string[] {
  if (pending.length === 0) return mode === 'grounding' ? '' : [];
  const drained = pending.splice(0, pending.length);
  const texts = drained.map((n) => formatBgNote(n));
  return mode === 'grounding' ? texts.join('\n') : texts;
}
