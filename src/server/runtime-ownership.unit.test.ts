/**
 * Runtime ownership（W3）——Rust 任务子系统已删除，只剩 node / off。
 */
import { describe, expect, it } from 'vitest';

import { runtimeOwnership, taskSchedulerOwner } from './runtime-ownership';

describe('taskSchedulerOwner（W3）', () => {
  it('未设置 / 空串 → node', () => {
    expect(taskSchedulerOwner({})).toBe('node');
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: '  ' })).toBe('node');
  });

  it('node / off 原样采纳', () => {
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: 'node' })).toBe('node');
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: 'off' })).toBe('off');
  });

  it('历史 rust 值 → node（Rust 调度器已删除）', () => {
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: 'rust' })).toBe('node');
  });

  it('非法值 → node', () => {
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: 'bogus' })).toBe('node');
  });

  it('management port 不参与判定', () => {
    expect(taskSchedulerOwner({ ZHISHI_MANAGEMENT_PORT: '34567' })).toBe('node');
  });
});

describe('runtimeOwnership', () => {
  it('只暴露 taskScheduler（W3 后无 rust/distill 判定）', () => {
    expect(runtimeOwnership({})).toEqual({ taskScheduler: 'node' });
    expect(runtimeOwnership({ ZHISHI_TASK_SCHEDULER: 'off' })).toEqual({ taskScheduler: 'off' });
  });
});
