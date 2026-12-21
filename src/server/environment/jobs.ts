/**
 * 长耗时环境作业（environment/build · environment/install）的作业化包装。
 *
 * 目的：阻塞 HTTP 改为「启动作业 → 轮询进度/日志 → 取消」，避免 GUI 长时间
 * 挂起与网关超时；取消经 AbortSignal 传到 exec 子进程（subprocess.signal）。
 */
import { randomUUID } from 'node:crypto';

export type EnvironmentJobKind = 'build' | 'install';
export type EnvironmentJobStatus = 'running' | 'done' | 'error' | 'cancelled';

export interface EnvironmentJobLogEntry {
  at: number;
  stage: string;
  detail?: string;
  level: 'info' | 'error';
}

export interface EnvironmentJobSnapshot {
  id: string;
  kind: EnvironmentJobKind;
  status: EnvironmentJobStatus;
  createdAt: number;
  finishedAt?: number;
  stage: string;
  logs: EnvironmentJobLogEntry[];
  result?: unknown;
  error?: string;
}

export interface EnvironmentJobRunnerResult {
  success: boolean;
  error?: string;
  data?: unknown;
}

export type EnvironmentJobRunner = (
  report: (stage: string, detail?: string) => void,
  signal: AbortSignal,
) => Promise<EnvironmentJobRunnerResult>;

interface JobEntry {
  job: EnvironmentJobSnapshot;
  controller: AbortController;
}

const MAX_LOG_ENTRIES = 200;
const KEEP_FINISHED_MS = 60 * 60_000;
const MAX_FINISHED_JOBS = 40;

const jobs = new Map<string, JobEntry>();

function snapshot(entry: JobEntry): EnvironmentJobSnapshot {
  return { ...entry.job, logs: entry.job.logs.map((l) => ({ ...l })) };
}

function appendLog(entry: JobEntry, stage: string, detail: string | undefined, level: 'info' | 'error' = 'info'): void {
  const logs = entry.job.logs;
  const last = logs[logs.length - 1];
  // 连续相同的进度（如轮询 elapsed）只保留最后一条，避免日志爆炸。
  if (last && last.stage === stage && level === 'info' && last.detail !== detail) {
    entry.job.stage = stage;
    last.at = Date.now();
    last.detail = detail;
    return;
  }
  if (last && last.stage === stage && last.detail === detail && level === 'info') return;
  entry.job.stage = stage;
  logs.push({ at: Date.now(), stage, ...(detail ? { detail } : {}), level });
  if (logs.length > MAX_LOG_ENTRIES) logs.splice(0, logs.length - MAX_LOG_ENTRIES);
}

function pruneFinished(now = Date.now()): void {
  const finished = [...jobs.values()]
    .filter((e) => e.job.status !== 'running')
    .sort((a, b) => (b.job.finishedAt ?? b.job.createdAt) - (a.job.finishedAt ?? a.job.createdAt));
  for (let i = 0; i < finished.length; i += 1) {
    const e = finished[i]!;
    const old = now - (e.job.finishedAt ?? e.job.createdAt) > KEEP_FINISHED_MS;
    if (old || i >= MAX_FINISHED_JOBS) jobs.delete(e.job.id);
  }
}

/** 启动一个环境作业；立即返回快照，后台推进。 */
export function startEnvironmentJob(
  kind: EnvironmentJobKind,
  runner: EnvironmentJobRunner,
): EnvironmentJobSnapshot {
  pruneFinished();
  const id = `envjob_${randomUUID().slice(0, 8)}`;
  const controller = new AbortController();
  const entry: JobEntry = {
    controller,
    job: {
      id,
      kind,
      status: 'running',
      createdAt: Date.now(),
      stage: '排队中',
      logs: [],
    },
  };
  jobs.set(id, entry);
  const report = (stage: string, detail?: string): void => {
    if (entry.job.status !== 'running') return;
    appendLog(entry, stage, detail);
  };
  appendLog(entry, '排队中', undefined);
  void (async () => {
    try {
      const res = await runner(report, controller.signal);
      if (entry.job.status !== 'running') return; // 已被取消
      if (res.success) {
        entry.job.status = 'done';
        entry.job.result = res.data ?? null;
        appendLog(entry, '完成', undefined);
      } else {
        entry.job.status = 'error';
        entry.job.error = res.error ?? '未知错误';
        appendLog(entry, '失败', entry.job.error, 'error');
      }
    } catch (err) {
      if (entry.job.status !== 'running') return;
      const aborted = controller.signal.aborted || (err instanceof Error && err.name === 'AbortError');
      if (aborted) {
        entry.job.status = 'cancelled';
        appendLog(entry, '已取消', undefined, 'error');
      } else {
        entry.job.status = 'error';
        entry.job.error = err instanceof Error ? err.message : String(err);
        appendLog(entry, '失败', entry.job.error, 'error');
      }
    } finally {
      entry.job.finishedAt = Date.now();
      pruneFinished();
    }
  })();
  return snapshot(entry);
}

export function getEnvironmentJob(id: string): EnvironmentJobSnapshot | null {
  const entry = jobs.get(id);
  return entry ? snapshot(entry) : null;
}

export function cancelEnvironmentJob(id: string): EnvironmentJobSnapshot | null {
  const entry = jobs.get(id);
  if (!entry) return null;
  if (entry.job.status === 'running') {
    entry.job.status = 'cancelled';
    entry.job.finishedAt = Date.now();
    appendLog(entry, '已取消', undefined, 'error');
    entry.controller.abort();
  }
  return snapshot(entry);
}

export function listEnvironmentJobs(): EnvironmentJobSnapshot[] {
  return [...jobs.values()].map(snapshot).sort((a, b) => b.createdAt - a.createdAt);
}

export function __resetEnvironmentJobsForTests(): void {
  for (const e of jobs.values()) {
    if (e.job.status === 'running') e.controller.abort();
  }
  jobs.clear();
}
