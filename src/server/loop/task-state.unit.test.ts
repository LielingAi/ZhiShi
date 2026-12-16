import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { resetMemoryStoreForTest } from 'zhishi-memory-core/store';
import {
  loadTaskState,
  recordTaskNegativeEvidence,
  renderDeadEndNudge,
  renderTaskStateForInjection,
  saveTaskState,
  setTaskVerificationState,
  upsertTaskState,
} from './task-state';

const DIR = mkdtempSync(join(tmpdir(), 'zhishi-task-state-'));

afterEach(() => {
  resetMemoryStoreForTest();
  rmSync(DIR, { recursive: true, force: true });
});

describe('I1 task state', () => {
  it('保存/读取目标、验收、约束；空状态返回 null', () => {
    expect(loadTaskState('ls-1', DIR)).toBeNull();

    upsertTaskState('ls-1', {
      envId: 'env-a',
      target: 'app-x@v1.2',
      goal: '复现上传路径穿越',
      criteria: ['输出 flag{…}'],
      constraints: ['只允许 GET'],
    }, DIR);

    const state = loadTaskState('ls-1', DIR);
    expect(state?.goal).toBe('复现上传路径穿越');
    expect(state?.criteria).toEqual(['输出 flag{…}']);
    expect(state?.version).toBe(1);
  });

  it('负证据追加并进入注入文本', () => {
    upsertTaskState('ls-2', { goal: '复现路径穿越', envId: 'env-a' }, DIR);
    recordTaskNegativeEvidence('ls-2', { attempt: '/upload?file=../../etc/passwd', reason: 'WAF 403' }, DIR);

    const text = renderTaskStateForInjection(loadTaskState('ls-2', DIR)!);
    expect(text).toContain('<task-state>');
    expect(text).toContain('目标：复现路径穿越');
    expect(text).toContain('已排除：');
    expect(text).toContain('WAF 403');
  });

  it('验证状态可写可读；版本冲突返回 false', () => {
    upsertTaskState('ls-3', { goal: 'g' }, DIR);
    const before = loadTaskState('ls-3', DIR)!;
    setTaskVerificationState('ls-3', 'failed', DIR);
    expect(loadTaskState('ls-3', DIR)?.verificationState).toBe('failed');

    expect(saveTaskState({ ...before, goal: 'stale' }, DIR, before.version)).toBe(false);
  });

  it('同一条负证据重复记录不重复计数（防“重复失败”伪装进展）', () => {
    upsertTaskState('ls-neg', { goal: 'g' }, DIR);
    recordTaskNegativeEvidence('ls-neg', { attempt: 'a', reason: 'r' }, DIR);
    recordTaskNegativeEvidence('ls-neg', { attempt: 'a', reason: 'r' }, DIR);
    expect(loadTaskState('ls-neg', DIR)?.negativeEvidence).toHaveLength(1);
  });

  it('renderDeadEndNudge 只取负证据与下一轮约束', () => {
    upsertTaskState('ls-nudge', {
      goal: 'g',
      negativeEvidence: [{ attempt: 'a', reason: 'r', at: 1 }],
      nextConstraints: ['换协议'],
    }, DIR);
    const nudge = renderDeadEndNudge(loadTaskState('ls-nudge', DIR)!);
    expect(nudge).toContain('已排除（勿重复）');
    expect(nudge).toContain('下一步必须满足');
  });
});

describe('I1 task state 注入', () => {
  it('空状态零注入', () => {
    const state = {
      lineId: 'ls-4',
      criteria: [],
      constraints: [],
      negativeEvidence: [],
      nextConstraints: [],
      version: 0,
      updatedAt: 0,
    };
    expect(renderTaskStateForInjection(state)).toBe('');
  });
});
