/**
 * Regression: 报告只导出当前研究线的事件，不能把同 workspace 其他线的
 * research_events 混进报告。
 *
 * 现状 admin-api 只按 workspace 取事件，而档案/transcript 按当前 loop 线，
 * 同 workspace 的其他会话事件会污染报告。
 */
import { afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { EnvironmentEntry } from '../../shared/config-types';
import type { EnvExec } from '../loop/env-exec';
import type { LoopTranscript } from '../loop/transcript';
import type { ResearchEvent } from 'zhishi-memory-core/store';
import { exportReport, computeReportArtifactHash, type ExportReportDeps } from './export';

const WS = mkdtempSync(join(tmpdir(), 'zhishi-report-line-filter-'));
afterAll(() => rmSync(WS, { recursive: true, force: true }));

const NOW = new Date(2026, 7, 21, 10, 30).getTime();

const EVENTS: ResearchEvent[] = [
  { id: 1, ts: 100, workspace: WS, taskKind: 'pentest', outcome: 'success', summary: 'CURRENT-LINE-FACT', loopSessionId: 'line-1' },
  { id: 2, ts: 200, workspace: WS, taskKind: 'pentest', outcome: 'success', summary: 'OTHER-LINE-SECRET', loopSessionId: 'line-2' },
];

const TRANSCRIPT: LoopTranscript = {
  loopSessionId: 'line-1',
  entries: [
    { role: 'tool', toolName: 'env_exec', isError: false, text: 'flag{abc}' },
  ],
  truncated: false,
  totalMessages: 1,
  meta: null,
};

const SSH_ENTRY = { id: 'pwn-vm', kind: 'ssh', host: '192.168.1.10', user: 'root' } as EnvironmentEntry;

describe('exportReport: 按 loop 线过滤事件', () => {
  it('同 workspace 其他线的事件不得进入报告产物', async () => {
    const files: Record<string, string> = {};
    const deps: ExportReportDeps = {
      listWorkspaceEvents: () => EVENTS,
      findLoopSessionId: () => 'line-1',
      loadTranscript: () => TRANSCRIPT,
      requestApproval: async () => true,
      narrate: async () => ({ text: '' }),
      modelId: 'test/model',
      writeOutputs: (_dir, written) => {
        Object.assign(files, written);
      },
      exec: (async () => ({ exitCode: 0, stdout: '', stderr: '' })) satisfies EnvExec,
      now: () => NOW,
    };

    const result = await exportReport({ workspace: WS, env: { envId: 'pwn-vm', entry: SSH_ENTRY } }, deps);
    expect(result.success).toBe(true);

    const all = Object.values(files).join('\n');
    expect(all).toContain('CURRENT-LINE-FACT');
    expect(all).not.toContain('OTHER-LINE-SECRET');

    const meta = JSON.parse(files['meta.json']) as { artifactHash: string };
    expect(meta.artifactHash).toMatch(/^[0-9a-f]{64}$/);
    expect(computeReportArtifactHash(files)).toBe(meta.artifactHash);
    if (!result.success) throw new Error('export failed');
    expect(result.data.artifactHash).toBe(meta.artifactHash);
    expect(result.data.loopSessionId).toBe('line-1');
  });

  it('任务状态（验证/下一步）进入报告产物', async () => {
    const files: Record<string, string> = {};
    const deps: ExportReportDeps = {
      listWorkspaceEvents: () => EVENTS,
      findLoopSessionId: () => 'line-1',
      loadTranscript: () => TRANSCRIPT,
      loadTaskState: () => ({
        lineId: 'line-1',
        goal: '复现',
        criteria: [],
        constraints: [],
        negativeEvidence: [],
        nextConstraints: ['双写绕过 WAF'],
        verificationState: 'failed',
        version: 1,
        updatedAt: 1,
      }),
      requestApproval: async () => true,
      narrate: async () => ({ text: '' }),
      modelId: 'test/model',
      writeOutputs: (_dir, written) => {
        Object.assign(files, written);
      },
      exec: (async () => ({ exitCode: 0, stdout: '', stderr: '' })) satisfies EnvExec,
      now: () => NOW,
    };

    const result = await exportReport({ workspace: WS, env: { envId: 'pwn-vm', entry: SSH_ENTRY } }, deps);
    expect(result.success).toBe(true);
    const all = Object.values(files).join('\n');
    expect(all).toContain('验证：验证失败');
    expect(all).toContain('下一步：双写绕过 WAF');
  });
});
