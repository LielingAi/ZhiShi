/**
 * turn 缺口事件记录（W4：从 chat-engine 抽出）：幻觉工具 / 未知能力 → memory gap 事件。
 */
export function recordGapEvents(failed: string | null, blockedToolNames: string[], turnSessionId: string): void {
  const gaps: Array<{ gapKey: string; detail: string }> = [];
  for (const name of blockedToolNames) {
    gaps.push({ gapKey: `hallucinated-tool:${name}`, detail: `模型调用了未注册工具 "${name}"(boundary 白名单拦截)` });
  }
  if (failed) {
    const unknownCap = /unknown\s+(skill|tool)\s*[:\s]\s*([^\s;.'"()]+)/i.exec(failed);
    const toolNotFound = /tool\s+not\s+found/i.test(failed);
    if (unknownCap) {
      gaps.push({ gapKey: `unknown-${unknownCap[1].toLowerCase()}:${unknownCap[2]}`, detail: failed.slice(0, 500) });
    } else if (toolNotFound) {
      gaps.push({ gapKey: `tool-not-found:${failed.slice(0, 60)}`, detail: failed.slice(0, 500) });
    }
  }
  for (const gap of gaps) {
    void import('zhishi-memory-core/store')
      .then((m) => m.logGapEvent({
        gapKey: gap.gapKey,
        detail: gap.detail,
        context: turnSessionId,
        resolution: 'abandoned',
      }))
      .catch(() => { /* 缺口记录失败静默——主流程优先 */ });
  }
}
