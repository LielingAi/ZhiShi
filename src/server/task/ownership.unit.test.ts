/**
 * 任务调度归属（W3）：Rust 调度器已删除，Node sidecar 是唯一调度者。
 * 合法值只剩 node / off；历史值 rust 回落 node（warn 一次）。
 */
import { describe, expect, it } from 'vitest';

import { taskSchedulerOwner } from './ownership';

describe('taskSchedulerOwner', () => {
  it('未设置 → node', () => {
    expect(taskSchedulerOwner({})).toBe('node');
  });

  it('空串/纯空白同样按未设置处理', () => {
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: '' })).toBe('node');
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: '   ' })).toBe('node');
  });

  it('显式 node / off 原样采纳（大小写与空白不敏感）', () => {
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: 'node' })).toBe('node');
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: ' OFF ' })).toBe('off');
  });

  it('历史值 rust → 回落 node（Rust 调度器已删除）', () => {
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: 'rust' })).toBe('node');
  });

  it('非法值 → 回落 node', () => {
    expect(taskSchedulerOwner({ ZHISHI_TASK_SCHEDULER: 'bogus' })).toBe('node');
  });

  it('ZHISHI_MANAGEMENT_PORT 不参与判定（该端口已随管理 API 删除）', () => {
    expect(taskSchedulerOwner({ ZHISHI_MANAGEMENT_PORT: '34567' })).toBe('node');
  });
});
