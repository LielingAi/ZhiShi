/**
 * 报告下载/验收登记表。
 *
 * 产物路径在工作区里，下载只认随机 id——不给请求方任意路径能力。
 * 2.1：进程内 24h TTL / 最多 20 条。
 * I3：落盘到 `<dataDir>/report-artifacts.json`，重启后仍能按线自动关联验收哈希；
 * 测试/自定义路径可传 `{ baseDir }`，不碰真实数据目录。
 */

import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { writeFileAtomic } from 'zhishi-loop-core/file-lock';

import { getZhiShiDataDir } from '../utils/app-dirs';

export interface ReportArtifact {
  id: string;
  /** zip 的宿主绝对路径。 */
  path: string;
  reportDir: string;
  createdAt: number;
  /** I3：报告文档哈希（同 meta.json.artifactHash）。 */
  artifactHash?: string;
  /** I3：导出对应的 loop 线（任务验收自动关联用）。 */
  loopSessionId?: string;
}

interface ArtifactOptions {
  baseDir?: string;
}

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 20;
const FILE_NAME = 'report-artifacts.json';

const artifacts = new Map<string, ReportArtifact>();
let loadedDir: string | undefined;

function baseDirOf(options?: ArtifactOptions): string {
  return options?.baseDir ?? getZhiShiDataDir();
}

function ensureLoaded(dir: string): void {
  if (loadedDir === dir) return;
  artifacts.clear();
  loadedDir = dir;
  try {
    const parsed = JSON.parse(readFileSync(join(dir, FILE_NAME), 'utf-8')) as unknown;
    if (!Array.isArray(parsed)) return;
    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') continue;
      const a = raw as Partial<ReportArtifact>;
      if (
        typeof a.id === 'string'
        && typeof a.path === 'string'
        && typeof a.reportDir === 'string'
        && typeof a.createdAt === 'number'
      ) {
        artifacts.set(a.id, {
          id: a.id,
          path: a.path,
          reportDir: a.reportDir,
          createdAt: a.createdAt,
          ...(typeof a.artifactHash === 'string' ? { artifactHash: a.artifactHash } : {}),
          ...(typeof a.loopSessionId === 'string' ? { loopSessionId: a.loopSessionId } : {}),
        });
      }
    }
  } catch {
    /* absent/corrupt → start empty; next register rewrites */
  }
}

function persist(dir: string): void {
  try {
    mkdirSync(dir, { recursive: true });
    writeFileAtomic(join(dir, FILE_NAME), `${JSON.stringify([...artifacts.values()])}\n`);
  } catch {
    /* best-effort: 下载登记失败不影响本次导出 */
  }
}

function prune(now: number): void {
  for (const [id, art] of artifacts) {
    if (now - art.createdAt > TTL_MS) artifacts.delete(id);
  }
  while (artifacts.size > MAX_ENTRIES) {
    const oldest = artifacts.keys().next().value;
    if (oldest === undefined) break;
    artifacts.delete(oldest);
  }
}

/** 登记一次导出产物，返回下载 id（8 字节 hex）。 */
export function registerReportArtifact(
  input: {
    path: string;
    reportDir: string;
    artifactHash?: string;
    loopSessionId?: string;
  },
  now: number = Date.now(),
  options?: ArtifactOptions,
): string {
  const dir = baseDirOf(options);
  ensureLoaded(dir);
  prune(now);
  let id = randomBytes(6).toString('hex');
  while (artifacts.has(id)) id = randomBytes(6).toString('hex');
  artifacts.set(id, {
    id,
    path: input.path,
    reportDir: input.reportDir,
    createdAt: now,
    ...(input.artifactHash ? { artifactHash: input.artifactHash } : {}),
    ...(input.loopSessionId ? { loopSessionId: input.loopSessionId } : {}),
  });
  prune(now);
  persist(dir);
  return id;
}

export function getReportArtifact(
  id: string,
  now: number = Date.now(),
  options?: ArtifactOptions,
): ReportArtifact | undefined {
  const dir = baseDirOf(options);
  ensureLoaded(dir);
  prune(now);
  return artifacts.get(id);
}

/** I3：按 loop 线找最近一次导出（用于 task accept 自动带 artifactHash）。 */
export function findLatestReportArtifactForLine(
  loopSessionId: string,
  now: number = Date.now(),
  options?: ArtifactOptions,
): ReportArtifact | undefined {
  const dir = baseDirOf(options);
  ensureLoaded(dir);
  prune(now);
  let latest: ReportArtifact | undefined;
  for (const art of artifacts.values()) {
    if (art.loopSessionId === loopSessionId) latest = art;
  }
  return latest;
}

/** 测试用：清空内存缓存（不改磁盘；下次读取会重新加载）。 */
export function resetReportArtifacts(): void {
  artifacts.clear();
  loadedDir = undefined;
}
