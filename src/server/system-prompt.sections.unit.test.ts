import { describe, expect, it } from 'vitest';

import { buildSystemPromptAppend } from './system-prompt';

describe('I0 prompt 分段计量', () => {
  it('onSection 按段落报字符数，且总和不超过总长度', () => {
    const sections: Array<{ name: string; chars: number }> = [];
    const prompt = buildSystemPromptAppend(
      { type: 'security' },
      { onSection: (name, chars) => sections.push({ name, chars }) },
    );

    expect(sections.map((s) => s.name)).toEqual(
      expect.arrayContaining(['base', 'channel', 'output_style', 'security_kernel']),
    );
    const sum = sections.reduce((n, s) => n + s.chars, 0);
    expect(sum).toBeGreaterThan(0);
    expect(sum).toBeLessThanOrEqual(prompt.length);
  });
});
