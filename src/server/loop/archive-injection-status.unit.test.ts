/**
 * Regression: 档案注入不能把 doubtful / overturned 伪装成已确立事实。
 *
 * 现状 `renderArchiveForInjection` 把 status !== 'corrected' 的 finding 全部
 * 归入「已确立结论」，证据也不带状态标记。模型会把存疑结论、已推翻证据
 * 当成成立事实继续推理。期望：非 established / 非 valid 的条目带明确状态标记。
 */
import { describe, expect, it } from 'vitest';

import {
  renderArchiveForInjection,
  type ArchiveEntity,
  type ArchiveSnapshot,
} from './archive';

const NOW = Date.parse('2026-08-21T10:30:00Z');

function entity(
  partial: Partial<ArchiveEntity> & Pick<ArchiveEntity, 'id' | 'kind' | 'status' | 'text'>,
): ArchiveEntity {
  return {
    links: [],
    createdAt: '2026-08-21T00:00:00Z',
    updatedAt: '2026-08-21T00:00:00Z',
    ...partial,
  };
}

function snapshot(entities: ArchiveEntity[]): ArchiveSnapshot {
  return {
    sessionId: 'ls-archive-status',
    entities,
    corrections: [],
    updatedAt: '2026-08-21T00:00:00Z',
  };
}

function sectionOf(out: string, title: string): string {
  const lines = out.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`${title}：`));
  if (start < 0) return '';
  const body: string[] = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.startsWith('  ') && line.endsWith('：')) break;
    body.push(line);
  }
  return body.join('\n');
}

describe('renderArchiveForInjection: 状态必须显式', () => {
  it('doubtful 结论不能以「已确立」身份出现；overturned 证据必须标已推翻', () => {
    const out = renderArchiveForInjection(
      snapshot([
        entity({
          id: 'C#1',
          kind: 'finding',
          status: 'doubtful',
          text: '可能存在的 XSS（尚未复现）',
          links: ['V#1'],
        }),
        entity({
          id: 'V#1',
          kind: 'evidence',
          status: 'overturned',
          text: '后续实验推翻了这条证据',
        }),
      ]),
      4000,
      NOW,
    );

    expect(out).toContain('C#1');
    // 结论必须带“存疑”状态，而不是被当成已确立结论
    expect(out).toMatch(/C#1[^\n]*存疑|存疑[^\n]*C#1/);
    expect(sectionOf(out, '已确立结论')).not.toContain('C#1');
    expect(sectionOf(out, '存疑结论')).toContain('C#1');
    // 证据必须带“已推翻”状态
    expect(out).toMatch(/V#1[^\n]*已推翻|已推翻[^\n]*V#1/);
  });
});
