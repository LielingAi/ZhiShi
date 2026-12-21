/**
 * 1.2.0 — 报告导出编排（exportReport）。
 *
 * 状态机（admin handler 的组织顺序即此）：
 *
 *   组装（骨架）
 *     → 一次边界批准（落点 + N 个证据文件，全列清）
 *     → 证据回收（已批准前提下的批量 scp；失败/docker/不可达 → 降级标注）
 *     → LLM 填肉（一次性 loop；不可用/失败 → 整份退化为纯骨架）
 *     → 落盘（report.md + meta.json）
 *
 * 任一前置失败（无记录/无历史/批准拒绝）→ 直接 error 返回，不落盘。
 * 回收与填肉的失败是「降级」不是「失败」——报告必须出得来。
 *
 * 纯编排 + 注入：所有 IO（事件查询/transcript/批准/回收/填肉/写盘）都是
 * deps，单测全假；真实接线在 admin-api.ts::handleReportExport。
 */

import { createHash } from 'node:crypto';
import { join } from 'node:path';

import type { EnvironmentEntry } from '../../shared/config-types';
import type { ArchiveSnapshot } from '../loop/archive';
import type { EnvExec } from '../loop/env-exec';
import type { LoopTranscript } from '../loop/transcript';
import type { ResearchEvent } from 'zhishi-memory-core/store';
import { loadTaskState as loadTaskStateFromStore, type TaskState } from '../loop/task-state';
import { recoverEvidenceBatch } from './evidence';
import { renderFindingDocs, renderReportIndex } from './findings';
import { buildNarrationPrompt, NARRATION_SYSTEM_PROMPT, parseNarratedSections } from './narrate';
import {
  buildReportSkeleton,
  formatReportTimestamp,
  renderReportMarkdown,
  truncateSkeleton,
  withEvidenceResults,
} from './skeleton';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ReportEnvContext {
  /** 目录名/meta 用的环境标识（无锚定 → 'host'）。 */
  envId: string;
  /** 当前锚定的环境条目（证据回收目标；null → 回收整批降级）。 */
  entry: EnvironmentEntry | null;
}

export interface NarrationOutcome {
  text?: string;
  error?: string;
}

/**
 * I3：报告文档哈希（不含 meta.json / report.zip）。
 * 按文件路径排序后对 `path\0content\0` 取 SHA-256；验收可绑定该哈希。
 */
export function computeReportArtifactHash(files: Record<string, string>): string {
  const hash = createHash('sha256');
  for (const key of Object.keys(files).sort()) {
    if (key === 'meta.json') continue;
    hash.update(`${key}\0${files[key]}\0`, 'utf8');
  }
  return hash.digest('hex');
}

export interface ExportReportDeps {
  /** workspace 的研究事件（调用方负责按 workspace 过滤；任意序）。 */
  listWorkspaceEvents(workspace: string): ResearchEvent[];
  /** 当前环境线的 loopSessionId（env-sessions 映射；无映射 → undefined）。 */
  findLoopSessionId(workspace: string): string | undefined;
  loadTranscript(loopSessionId: string): LoopTranscript | null;
  /**
   * 1.4.4 研究档案装载（按 loop 线；缺省 undefined = 不注入档案投影，
   * 报告零变化——向后兼容）。读侧容错：IO 失败按 undefined 降级。
   */
  loadArchive?: (loopSessionId: string) => ArchiveSnapshot | undefined;
  /** I1：按线加载任务状态（目标/验证/下一步/负证据）；缺省走全局 task-state store。 */
  loadTaskState?: (loopSessionId: string) => TaskState | null;
  /** 一次边界批准（host-write）；objects 已列全，拒绝/超时 → false。 */
  requestApproval(objects: string[]): Promise<boolean>;
  /** 一次性叙述 loop（无工具、独立 session）；不可用/失败 → { error }。 */
  narrate(prompt: string, systemPrompt: string): Promise<NarrationOutcome>;
  /** meta.json 的模型标识（如 'provider/model'；无可用模型 → null）。 */
  modelId: string | null;
  /** 落盘（report.md / index.md / findings/*.md / meta.json；目录由实现侧 mkdir -p）。 */
  writeOutputs(reportDir: string, files: Record<string, string>): void;
  /**
   * 2.1 打包：把已落盘的报告目录压成 report.zip（实现侧负责排除旧 zip）。
   * 缺省不打包（单测/无 zip 依赖的宿主保持原行为）。
   */
  createArchive?: (reportDir: string) => void;
  /** 证据回收 exec 注入（测试）；缺省 defaultEnvExec。 */
  exec?: EnvExec;
  /** 时钟注入（测试钉目录名与生成时间）。 */
  now?: () => number;
  /**
   * 专家条目查证（1.2.2 引用追踪）：事件 expert_refs → title/kind。
   * 缺省/查不到 → 引用节按「条目已删除或不可考」渲染，不阻塞导出。
   */
  lookupExpertEntry?: (id: number) => { title: string; kind: string } | null;
}

export interface ExportReportInput {
  workspace: string;
  env: ReportEnvContext;
}

export interface ExportReportData {
  reportDir: string;
  /** I3：报告文档哈希（meta.json 同值；可用于任务验收绑定）。 */
  artifactHash: string;
  /** I3：导出对应的 loop 线（任务验收自动关联用；无映射时 undefined）。 */
  loopSessionId?: string;
  /** 成功回收到 evidence/ 的文件数（去重后）。 */
  evidenceCount: number;
  /** 2.1：档案结论（C#n）转成的单漏洞文件数。 */
  findingCount: number;
  /** 2.4.2：结论摘要（供 GUI 报告结果模态展示严重度分布/清单）。 */
  findings: Array<{
    id: string;
    title: string;
    status: string;
    evidenceCount: number;
    severity?: string;
    cvss?: number;
  }>;
  /** 2.1：打包产物路径（未打包时 undefined）。 */
  archivePath?: string;
  /** 2.1：下载登记 id（host 层登记后回填；无 zip 时 undefined）。 */
  downloadId?: string;
  /** 降级标注（回收失败/docker/不可达/未润色……），同步进 meta.json。 */
  degraded: string[];
}

export type ExportReportResult =
  | { success: true; data: ExportReportData }
  | { success: false; error: string };

const NO_RECORDS_ERROR = '没有可导出的研究记录（当前工作区无研究事件或无会话历史）';

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

export async function exportReport(
  input: ExportReportInput,
  deps: ExportReportDeps,
): Promise<ExportReportResult> {
  const now = deps.now ?? Date.now;

  // ---- 1. 组装 ---------------------------------------------------------
  const allEvents = deps.listWorkspaceEvents(input.workspace);
  if (allEvents.length === 0) return { success: false, error: NO_RECORDS_ERROR };

  const loopSessionId = deps.findLoopSessionId(input.workspace);
  // 报告是“当前研究线”的成果：只收本线事件。历史/存量事件没有
  // loopSessionId（claim 治理产物等），按兼容语义保留。
  const events = loopSessionId
    ? allEvents.filter((e) => !e.loopSessionId || e.loopSessionId === loopSessionId)
    : allEvents;
  if (events.length === 0) return { success: false, error: NO_RECORDS_ERROR };

  const transcript = loopSessionId ? deps.loadTranscript(loopSessionId) : null;
  const taskState = loopSessionId
    ? (deps.loadTaskState ? deps.loadTaskState(loopSessionId) : loadTaskStateFromStore(loopSessionId))
    : null;
  if (!transcript || transcript.entries.length === 0) {
    return { success: false, error: NO_RECORDS_ERROR };
  }

  // 1.4.4 研究档案交付投影：按 loop 线装载（读侧容错，失败按无档案降级）。
  let archive: ArchiveSnapshot | undefined;
  if (loopSessionId && deps.loadArchive) {
    try {
      archive = deps.loadArchive(loopSessionId);
    } catch (err) {
      console.warn('[report] 研究档案装载失败,报告按无档案投影:', err instanceof Error ? err.message : String(err));
    }
  }

  let skeleton = buildReportSkeleton({
    workspace: input.workspace,
    envId: input.env.envId,
    events,
    transcript,
    now: now(),
    ...(deps.lookupExpertEntry ? { lookupExpertEntry: deps.lookupExpertEntry } : {}),
    ...(archive && archive.entities.length > 0 ? { archive } : {}),
    ...(taskState ? { taskState } : {}),
  });
  skeleton = truncateSkeleton(skeleton);

  const reportDir = join(
    input.workspace,
    'output',
    'reports',
    `${formatReportTimestamp(skeleton.generatedAt)}-${input.env.envId}`,
  );
  const evidenceDir = join(reportDir, 'evidence');

  // ---- 2. 一次边界批准（落点 + 全部证据文件）--------------------------
  const objects: string[] = [
    `报告落点：${reportDir}`,
    ...(skeleton.evidenceRefs.length === 0
      ? ['证据回收：无（无 trajectory_ref 登记）']
      : [
          `证据回收：${skeleton.evidenceRefs.length} 个文件 → ${evidenceDir}`,
          ...skeleton.evidenceRefs.map((ref) => `  #${ref.eventId} ${ref.guestPath}`),
        ]),
  ];
  const approved = await deps.requestApproval(objects);
  if (!approved) {
    return { success: false, error: '导出已被拒绝或超时（写宿主需人批准）' };
  }

  const degraded: string[] = [];

  // ---- 4. 证据回收（已批准前提；失败一律降级不炸）-----------------------
  let evidenceCount = 0;
  if (skeleton.evidenceRefs.length > 0) {
    const results = await recoverEvidenceBatch(input.env.entry, skeleton.evidenceRefs, evidenceDir, deps.exec);
    skeleton = withEvidenceResults(skeleton, results);
    evidenceCount = new Set(
      results.filter((r) => r.status === 'recovered').map((r) => r.guestPath),
    ).size;
    for (const r of results) {
      if (r.status === 'degraded') degraded.push(`证据 #${r.eventId} ${r.guestPath}：${r.note}`);
    }
  }

  // ---- 5. LLM 填肉（失败 → 纯骨架 + 未经润色标注）-----------------------
  let narration: Map<string, string> | undefined;
  const headerNotes: string[] = [];
  if (!deps.modelId) {
    degraded.push('模型不可用——报告未经叙述润色（纯事实骨架）');
  } else {
    const outcome = await deps.narrate(buildNarrationPrompt(skeleton), NARRATION_SYSTEM_PROMPT);
    if (outcome.error !== undefined || outcome.text === undefined) {
      degraded.push(`叙述润色失败（${outcome.error ?? '无文本产出'}）——报告未经叙述润色（纯事实骨架）`);
    } else {
      narration = parseNarratedSections(outcome.text, skeleton);
    }
  }
  const unpolished = degraded.find((d) => d.includes('未经叙述润色'));
  if (unpolished) headerNotes.push(unpolished);
  if (skeleton.truncated) headerNotes.push('骨架超预算已截断：事件层完整保留，transcript 原始摘录从尾部裁减');

  // ---- 6. 落盘（目录化：index + report + 单结论文件 + meta + zip）--------
  const findingDocs = renderFindingDocs(archive);
  const markdown = renderReportMarkdown(skeleton, {
    ...(narration ? { narration } : {}),
    headerNotes,
  });
  const indexMarkdown = renderReportIndex({
    skeleton,
    findings: findingDocs,
    ...(narration ? { narration } : {}),
    headerNotes,
  });

  const docFiles: Record<string, string> = {
    'index.md': indexMarkdown,
    'report.md': markdown,
  };
  for (const doc of findingDocs) {
    docFiles[doc.filename] = doc.markdown;
  }
  const artifactHash = computeReportArtifactHash(docFiles);

  const meta = {
    generatedAt: new Date(skeleton.generatedAt).toISOString(),
    workspace: input.workspace,
    envId: input.env.envId,
    model: deps.modelId,
    artifactHash,
    eventIds: skeleton.eventIds,
    findings: {
      count: findingDocs.length,
      ids: findingDocs.map((f) => f.id),
    },
    ...(skeleton.expertRefs.length > 0
      ? {
          expertRefs: skeleton.expertRefs.map((c) => ({
            entryId: c.entryId,
            ...(c.title !== undefined ? { title: c.title } : {}),
            ...(c.kind !== undefined ? { kind: c.kind } : {}),
            eventIds: c.eventIds,
          })),
        }
      : {}),
    degraded,
    truncated: skeleton.truncated,
    evidence: {
      recovered: evidenceCount,
      degraded: skeleton.evidenceRefs.length - (skeleton.evidenceResults ?? []).filter((r) => r.status === 'recovered').length,
    },
  };

  const files: Record<string, string> = {
    ...docFiles,
    'meta.json': `${JSON.stringify(meta, null, 2)}\n`,
  };

  deps.writeOutputs(reportDir, files);
  let archivePath: string | undefined;
  if (deps.createArchive) {
    deps.createArchive(reportDir);
    archivePath = join(reportDir, 'report.zip');
  }

  return {
    success: true,
    data: {
      reportDir,
      artifactHash,
      ...(loopSessionId ? { loopSessionId } : {}),
      evidenceCount,
      findingCount: findingDocs.length,
      findings: findingDocs.map((f) => ({
        id: f.id,
        title: f.title,
        status: f.status,
        evidenceCount: f.evidenceCount,
        ...(f.severity ? { severity: f.severity } : {}),
        ...(typeof f.cvss === 'number' ? { cvss: f.cvss } : {}),
      })),
      ...(archivePath ? { archivePath } : {}),
    ...(skeleton.taskState
      ? {
          taskState: {
            goal: skeleton.taskState.goal ?? null,
            verificationState: skeleton.taskState.verificationState ?? null,
            nextConstraints: skeleton.taskState.nextConstraints,
            negativeEvidence: skeleton.taskState.negativeEvidence,
          },
        }
      : {}),
    degraded,
    },
  };
}
