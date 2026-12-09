import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  findLatestReportArtifactForLine,
  registerReportArtifact,
  resetReportArtifacts,
} from './artifacts';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zhishi-report-artifacts-'));
  resetReportArtifacts();
});

afterEach(() => {
  resetReportArtifacts();
  rmSync(dir, { recursive: true, force: true });
});

describe('I3 report artifacts', () => {
  it('按 loop 线取最近一次导出（带 artifactHash）', () => {
    const opts = { baseDir: dir };
    registerReportArtifact(
      { path: '/a.zip', reportDir: '/a', artifactHash: 'a'.repeat(64), loopSessionId: 'ls-1' },
      Date.now(),
      opts,
    );
    registerReportArtifact(
      { path: '/b.zip', reportDir: '/b', artifactHash: 'b'.repeat(64), loopSessionId: 'ls-1' },
      Date.now(),
      opts,
    );
    registerReportArtifact(
      { path: '/c.zip', reportDir: '/c', artifactHash: 'c'.repeat(64), loopSessionId: 'ls-2' },
      Date.now(),
      opts,
    );

    expect(findLatestReportArtifactForLine('ls-1', Date.now(), opts)?.artifactHash).toBe('b'.repeat(64));
    expect(findLatestReportArtifactForLine('ls-2', Date.now(), opts)?.artifactHash).toBe('c'.repeat(64));
    expect(findLatestReportArtifactForLine('ls-3', Date.now(), opts)).toBeUndefined();
  });

  it('落盘后清空内存仍能按线取回（重启语义）', () => {
    const opts = { baseDir: dir };
    registerReportArtifact(
      { path: '/a.zip', reportDir: '/a', artifactHash: 'a'.repeat(64), loopSessionId: 'ls-1' },
      Date.now(),
      opts,
    );

    resetReportArtifacts(); // 只清内存，磁盘保留
    expect(findLatestReportArtifactForLine('ls-1', Date.now(), opts)?.artifactHash).toBe('a'.repeat(64));
  });
});
