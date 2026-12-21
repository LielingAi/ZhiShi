import type { ArchiveEntity, ArchiveSnapshot } from './archive';

export interface ArchiveBriefItem {
  id: string;
  kind: string;
  text: string;
  status: string;
  support: number;
  against: number;
  reason?: string;
}

export interface ArchiveBrief {
  solid: ArchiveBriefItem[];
  gaps: ArchiveBriefItem[];
  closed: ArchiveBriefItem[];
}

function evidenceIds(snapshot: ArchiveSnapshot): Map<string, ArchiveEntity> {
  const map = new Map<string, ArchiveEntity>();
  for (const e of snapshot.entities) {
    if (e.kind === 'evidence') map.set(e.id, e);
  }
  return map;
}

function supportCount(entity: ArchiveEntity, evidence: Map<string, ArchiveEntity>): number {
  return entity.links.filter((id) => evidence.get(id)?.status === 'valid').length;
}

function againstPresent(entity: ArchiveEntity, evidence: Map<string, ArchiveEntity>): number {
  return (entity.against ?? []).filter((id) => evidence.has(id)).length;
}

function lastReason(snapshot: ArchiveSnapshot, targetId: string): string | undefined {
  for (let i = snapshot.corrections.length - 1; i >= 0; i -= 1) {
    const c = snapshot.corrections[i]!;
    if (c.targetId === targetId && c.reason.trim()) return c.reason.trim();
  }
  return undefined;
}

function item(entity: ArchiveEntity, evidence: Map<string, ArchiveEntity>, reason?: string): ArchiveBriefItem {
  return {
    id: entity.id,
    kind: entity.kind,
    text: entity.text,
    status: entity.status,
    support: supportCount(entity, evidence),
    against: againstPresent(entity, evidence),
    ...(reason ? { reason } : {}),
  };
}

/** 研究简报（与 server loop/archive-brief.ts 同口径：只读派生，不修改档案）。 */
export function buildArchiveBrief(snapshot: ArchiveSnapshot): ArchiveBrief {
  const evidence = evidenceIds(snapshot);
  const solid: ArchiveBriefItem[] = [];
  const gaps: ArchiveBriefItem[] = [];
  const closed: ArchiveBriefItem[] = [];

  for (const e of snapshot.entities) {
    if (e.kind === 'finding') {
      const support = supportCount(e, evidence);
      const against = againstPresent(e, evidence);
      if (e.status === 'established' && !e.needsReview && support > 0 && against === 0) {
        solid.push(item(e, evidence));
      } else if (e.status === 'established' && (e.needsReview || against > 0 || support === 0)) {
        const why = e.needsReview ? '待复核' : against > 0 ? `有 ${against} 条反证待评估` : '没有有效支持证据';
        gaps.push(item(e, evidence, why));
      } else if (e.status === 'doubtful') {
        gaps.push(item(e, evidence, '存疑：需要独立复现'));
      } else if (e.status === 'corrected') {
        closed.push(item(e, evidence, lastReason(snapshot, e.id) ?? '已纠正'));
      }
      continue;
    }
    if (e.kind === 'question') {
      if (e.status === 'open') gaps.push(item(e, evidence, '未决问题'));
      else if (e.status === 'abandoned') closed.push(item(e, evidence, lastReason(snapshot, e.id) ?? '已搁置'));
      continue;
    }
    if (e.kind === 'hypothesis') {
      if (e.status === 'falsified' || e.status === 'abandoned') {
        closed.push(
          item(e, evidence, lastReason(snapshot, e.id) ?? (e.status === 'falsified' ? '已证伪' : '已搁置')),
        );
      }
      continue;
    }
    if (e.kind === 'evidence' && e.status === 'overturned') {
      closed.push(item(e, evidence, lastReason(snapshot, e.id) ?? '已被推翻'));
    }
  }

  const bySupport = (a: ArchiveBriefItem, b: ArchiveBriefItem): number =>
    b.support - a.support || a.id.localeCompare(b.id, 'en');
  solid.sort(bySupport);
  gaps.sort((a, b) => {
    const rank = (x: ArchiveBriefItem): number => (x.kind === 'question' ? 0 : 1);
    return rank(a) - rank(b) || a.support - b.support || a.id.localeCompare(b.id, 'en');
  });
  closed.sort((a, b) => a.id.localeCompare(b.id, 'en'));
  return { solid, gaps, closed };
}

/** 研究简报 Markdown 导出（下载/复制用）。 */
export function briefMarkdown(brief: ArchiveBrief): string {
  const section = (title: string, items: ArchiveBriefItem[]): string[] => {
    if (items.length === 0) return [];
    return [
      `## ${title}`,
      '',
      ...items.map((i) => `- ${i.id}：${i.text}${i.reason ? `（${i.reason}）` : ''}`),
      '',
    ];
  };
  const lines = [
    '# 研究简报',
    '',
    `生成时间：${new Date().toISOString()}`,
    '',
    ...section('靠得住的结论', brief.solid),
    ...section('还缺什么', brief.gaps),
    ...section('已排除的路', brief.closed),
  ];
  return `${lines.join('\n').trimEnd()}\n`;
}
