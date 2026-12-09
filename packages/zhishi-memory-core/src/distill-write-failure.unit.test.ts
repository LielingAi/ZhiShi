/**
 * Regression (characterization) tests: distill write failure MUST be observable.
 *
 * Bug being characterized: writeDistilled / writeResearchDistilled swallow store
 * write errors internally (console.warn only) and return void. distill-runner
 * then unconditionally marks the input events as distilled — so a failed DB write
 * permanently loses research experience.
 *
 * These tests fail on the current code and turn green only when a write failure
 * is surfaced (throw) or explicitly reported (return false).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { writeDistilled, type DistilledMemory } from './distill';
import { writeResearchDistilled, type ResearchDistilledMemory } from './distill-research';
import { resetMemoryStoreForTest } from './store';

const DISTILLED: DistilledMemory = {
  userModel: 'user model body',
  selfModel: '',
  routines: '',
  reminders: '',
};

const RESEARCH: ResearchDistilledMemory = {
  successPaths: 'success body',
  failureRoots: 'failure body',
  toolCombos: 'tool body',
};

let root: string;
let blockedBaseDir: string;

beforeEach(() => {
  resetMemoryStoreForTest();
  root = mkdtempSync(join(tmpdir(), 'zhishi-distill-write-fail-'));
  // A regular file where the store expects a directory: every mkdir under it
  // fails with EEXIST/ENOTDIR, deterministically forcing the store write path
  // to throw.
  blockedBaseDir = join(root, 'not-a-dir');
  writeFileSync(blockedBaseDir, 'x');
});

afterEach(() => {
  resetMemoryStoreForTest();
  rmSync(root, { recursive: true, force: true });
});

describe('distill write failure must not be silent', () => {
  it('writeDistilled: store 写失败必须可感知（抛错或返回 false）', () => {
    let threw = false;
    let result: unknown;
    try {
      result = writeDistilled(DISTILLED, blockedBaseDir);
    } catch {
      threw = true;
    }
    expect(threw || result === false).toBe(true);
  });

  it('writeResearchDistilled: store 写失败必须可感知（抛错或返回 false）', () => {
    let threw = false;
    let result: unknown;
    try {
      result = writeResearchDistilled(RESEARCH, blockedBaseDir);
    } catch {
      threw = true;
    }
    expect(threw || result === false).toBe(true);
  });
});
