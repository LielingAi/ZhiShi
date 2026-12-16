/**
 * turn-notes（W4 抽出）：bg 完成文案 + 排干缓冲双模式。
 */
import { describe, expect, it } from 'vitest';

import { drainBgNotes, formatBgNote } from './turn-notes';

describe('turn-notes', () => {
  it('formatBgNote 含 tag/status/exitCode 与「无需回复」', () => {
    const s = formatBgNote({ tag: 't1', status: 'exited', exitCode: 0 });
    expect(s).toContain('tag=t1');
    expect(s).toContain('status=exited');
    expect(s).toContain('exitCode=0');
    expect(s).toContain('无需回复');
  });

  it('drainBgNotes：空缓冲 → grounding 空串 / steering 空数组', () => {
    expect(drainBgNotes([], 'grounding')).toBe('');
    expect(drainBgNotes([], 'steering')).toEqual([]);
  });

  it('drainBgNotes：grounding 合成一行、steering 逐条，且都清空缓冲', () => {
    const pending = [
      { tag: 'a', status: 'exited', exitCode: 0 },
      { tag: 'b', status: 'failed' },
    ];
    expect(drainBgNotes(pending, 'grounding')).toContain('tag=a');
    expect(pending).toEqual([]);

    const pending2 = [
      { tag: 'a', status: 'exited', exitCode: 0 },
      { tag: 'b', status: 'failed' },
    ];
    const arr = drainBgNotes(pending2, 'steering');
    expect(arr).toHaveLength(2);
    expect(arr[1]).toContain('tag=b');
    expect(pending2).toEqual([]);
  });
});
