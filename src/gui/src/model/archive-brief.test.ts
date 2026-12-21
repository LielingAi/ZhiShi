import { describe, expect, it } from 'vitest';

import { applyArchiveChanged, type ArchiveSnapshot } from './archive';
import { briefMarkdown, buildArchiveBrief } from './archive-brief';
import { archiveTimeline } from './archive';

function snap(): ArchiveSnapshot {
  return {
    sessionId: 's-1',
    updatedAt: 't',
    corrections: [
      { id: 'R#1', targetId: 'H#2', by: 'human', reason: '长度已校验', createdAt: 't' },
    ],
    entities: [
      { id: 'H#1', kind: 'hypothesis', text: '栈溢出可控', status: 'pending', links: [], createdAt: 't', updatedAt: 't' },
      { id: 'V#1', kind: 'evidence', text: '崩溃复现', status: 'valid', links: ['H#1'], createdAt: 't', updatedAt: 't' },
      { id: 'V#2', kind: 'evidence', text: '远程未复现', status: 'valid', links: ['H#1'], createdAt: 't', updatedAt: 't' },
      { id: 'C#1', kind: 'finding', text: '可靠栈溢出', status: 'established', links: ['V#1'], createdAt: 't', updatedAt: 't' },
      { id: 'C#2', kind: 'finding', text: '有反证结论', status: 'established', links: ['V#1'], against: ['V#2'], createdAt: 't', updatedAt: 't' },
      { id: 'C#3', kind: 'finding', text: '存疑结论', status: 'doubtful', links: ['V#1'], createdAt: 't', updatedAt: 't' },
      { id: 'Q#1', kind: 'question', text: '是否存在 ASLR？', status: 'open', links: [], createdAt: 't', updatedAt: 't' },
      { id: 'H#2', kind: 'hypothesis', text: '证伪假设', status: 'falsified', links: [], createdAt: 't', updatedAt: 't' },
      { id: 'V#3', kind: 'evidence', text: '被推翻证据', status: 'overturned', links: [], createdAt: 't', updatedAt: 't' },
    ],
  };
}

describe('2.2.1 研究简报（GUI 同口径派生）', () => {
  it('靠得住 / 缺口 / 已排除 三分组与排序', () => {
    const brief = buildArchiveBrief(snap());
    expect(brief.solid.map((i) => i.id)).toEqual(['C#1']);
    expect(brief.solid[0]).toMatchObject({ support: 1, against: 0 });
    expect(brief.gaps.map((i) => i.id)).toEqual(['Q#1', 'C#2', 'C#3']);
    expect(brief.gaps.find((i) => i.id === 'C#2')?.reason).toContain('反证');
    expect(brief.gaps.find((i) => i.id === 'C#3')?.reason).toContain('存疑');
    expect(brief.closed.map((i) => i.id)).toEqual(['H#2', 'V#3']);
    expect(brief.closed.find((i) => i.id === 'H#2')?.reason).toBe('长度已校验');
  });

  it('严重度 / CVSS / 资产 / 影响 / 修复字段归一化', () => {
    const s = applyArchiveChanged({
      sessionId: 's-1',
      updatedAt: 't',
      entities: [
        {
          id: 'C#9',
          kind: 'finding',
          text: 'RCE',
          status: 'established',
          links: [],
          severity: 'high',
          cvss: 8.8,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H',
          asset: '10.0.0.5:8080',
          impact: '远程代码执行',
          remediation: '升级到 2.4.1',
          createdAt: 't',
          updatedAt: 't',
        },
      ],
    });
    expect(s.entities[0]).toMatchObject({
      severity: 'high',
      cvss: 8.8,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H',
      asset: '10.0.0.5:8080',
      impact: '远程代码执行',
      remediation: '升级到 2.4.1',
    });
  });
});


describe('2.4.2 档案时间线 + 简报导出', () => {
  it('archiveTimeline 倒序合并实体与纠正记录', () => {
    const s = snap();
    s.entities[0]!.createdAt = '2026-01-01T00:00:00Z';
    s.entities[0]!.updatedAt = '2026-01-02T00:00:00Z';
    s.corrections[0]!.createdAt = '2026-01-03T00:00:00Z';
    const tl = archiveTimeline(s);
    expect(tl[0]!.kind).toBe('correction');
    expect(tl[0]!.id).toBe('H#2');
    expect(tl.some((i) => i.label === '假设·创建')).toBe(true);
  });
  it('briefMarkdown 分节输出且省略空节', () => {
    const md = briefMarkdown({ solid: [], gaps: [boot()], closed: [] });
    expect(md).toContain('# 研究简报');
    expect(md).toContain('## 还缺什么');
    expect(md).not.toContain('## 靠得住的结论');
    expect(md).toContain('Q#1：是否存在 ASLR？（未决问题）');
  });
});

function boot() {
  return { id: 'Q#1', kind: 'question', text: '是否存在 ASLR？', status: 'open', support: 0, against: 0, reason: '未决问题' };
}
