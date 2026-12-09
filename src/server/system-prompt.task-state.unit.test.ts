import { describe, expect, it } from 'vitest';

import { buildSystemPromptAppend } from './system-prompt';
import type { TaskState } from './loop/task-state';

const TASK_STATE: TaskState = {
  lineId: 'ls-prompt',
  envId: 'env-a',
  target: 'app-x@v1.2',
  goal: '复现上传路径穿越',
  criteria: ['输出 flag{…}'],
  constraints: ['只允许 GET'],
  negativeEvidence: [{ attempt: '/upload?file=../../etc/passwd', reason: 'WAF 403', at: 1 }],
  nextConstraints: ['尝试双写绕过 WAF'],
  verificationState: 'unverified',
  version: 1,
  updatedAt: 1,
};

describe('I1 system prompt: 任务状态段', () => {
  it('有任务状态时注入 <task-state>', () => {
    const prompt = buildSystemPromptAppend({ type: 'security' }, { taskState: TASK_STATE });
    expect(prompt).toContain('<task-state>');
    expect(prompt).toContain('目标：复现上传路径穿越');
    expect(prompt).toContain('已排除：');
    expect(prompt).toContain('验证：未验证');
  });

  it('无任务状态时不注入', () => {
    const prompt = buildSystemPromptAppend({ type: 'security' });
    expect(prompt).not.toContain('<task-state>');
  });
});
