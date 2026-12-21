import { afterEach, describe, expect, it } from 'vitest';

import {
  __resetEnvironmentJobsForTests,
  cancelEnvironmentJob,
  getEnvironmentJob,
  listEnvironmentJobs,
  startEnvironmentJob,
} from './jobs';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  __resetEnvironmentJobsForTests();
});

describe('环境长任务作业（environment/job/*）', () => {
  it('进度日志 + 完成结果', async () => {
    const job = startEnvironmentJob('build', async (report) => {
      report('准备 ISO');
      report('准备 ISO', 'elapsed=15s');
      await sleep(20);
      return { success: true, data: { template: 'pwn-vm' } };
    });
    expect(job.status).toBe('running');
    expect(job.logs.some((l) => l.stage === '准备 ISO')).toBe(true);
    await sleep(80);
    const done = getEnvironmentJob(job.id);
    expect(done?.status).toBe('done');
    expect(done?.result).toEqual({ template: 'pwn-vm' });
    expect(listEnvironmentJobs().some((j) => j.id === job.id)).toBe(true);
  });

  it('失败错误态', async () => {
    const job = startEnvironmentJob('install', async () => ({ success: false, error: '需要管理员权限' }));
    await sleep(20);
    const after = getEnvironmentJob(job.id);
    expect(after?.status).toBe('error');
    expect(after?.error).toContain('管理员');
  });

  it('取消：状态 cancelled + AbortSignal 传给执行器', async () => {
    let aborted = false;
    const job = startEnvironmentJob('build', async (_report, signal) => {
      await new Promise<void>((resolve) => {
        signal.addEventListener('abort', () => {
          aborted = true;
          resolve();
        });
      });
      return { success: true, data: { ignored: true } };
    });
    await sleep(10);
    const cancelled = cancelEnvironmentJob(job.id);
    expect(cancelled?.status).toBe('cancelled');
    await sleep(20);
    expect(aborted).toBe(true);
    const after = getEnvironmentJob(job.id);
    expect(after?.status).toBe('cancelled');
    expect(after?.result).toBeUndefined();
  });

  it('异常抛出也进入 error 态；未知 id 返回 null', async () => {
    const job = startEnvironmentJob('install', async () => {
      throw new Error('boom');
    });
    await sleep(20);
    expect(getEnvironmentJob(job.id)?.status).toBe('error');
    expect(getEnvironmentJob(job.id)?.error).toContain('boom');
    expect(getEnvironmentJob('missing')).toBeNull();
    expect(cancelEnvironmentJob('missing')).toBeNull();
  });
});
