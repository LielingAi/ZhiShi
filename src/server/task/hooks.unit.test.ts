import { afterEach, describe, expect, it } from 'vitest';

import {
  requestSchedulerBounce,
  setSchedulerBounceHook,
  shouldNotifyTask,
} from './hooks';

afterEach(() => {
  setSchedulerBounceHook(null);
});

describe('task hooks（排期 bounce + 通知策略）', () => {
  it('bounce hook 注册/调用/失败兜底', async () => {
    expect(await requestSchedulerBounce('t1')).toBe(false);
    const seen: string[] = [];
    setSchedulerBounceHook((id) => {
      seen.push(id);
    });
    expect(await requestSchedulerBounce('t2')).toBe(true);
    expect(seen).toEqual(['t2']);
    setSchedulerBounceHook(async () => {
      throw new Error('bounce-fail');
    });
    expect(await requestSchedulerBounce('t3')).toBe(false);
    setSchedulerBounceHook(null);
    expect(await requestSchedulerBounce('t4')).toBe(false);
  });

  it('通知策略：desktop=false 或事件不在列表则不通知', () => {
    expect(shouldNotifyTask({ id: 't', name: 'n' }, 'done')).toBe(true);
    expect(shouldNotifyTask({ id: 't', name: 'n', notification: { desktop: false } }, 'done')).toBe(false);
    expect(shouldNotifyTask({ id: 't', name: 'n', notification: { desktop: true, events: ['blocked'] } }, 'done')).toBe(false);
    expect(shouldNotifyTask({ id: 't', name: 'n', notification: { desktop: true, events: ['blocked'] } }, 'blocked')).toBe(true);
  });
});
