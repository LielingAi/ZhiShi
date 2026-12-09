/**
 * I1 红色用例：没有独立验证状态的完成声明不能通过验收。
 *
 * 现状 precheckCompletionDeclaration 只看条件匹配 + 证据“存在”，
 * 不区分“已验证 / 未验证 / 验证失败”。期望：显式 unverified/failed 必须拒绝；
 * verified 仍然通过；不传状态保持旧语义（给存量调用方迁移窗口）。
 */
import { describe, expect, it } from 'vitest';

import { precheckCompletionDeclaration } from './declare-completion';

const LOCKED = ['输出 flag{…}', 'PoC 稳定复现 3 次'];

const RESOLVERS = {
  resolveEvent: (id: number) => (id === 1 ? { id: 1 } : null),
  loadArchive: () => ({ entities: [{ id: 'V#1' }] }),
};

function precheck(verificationState?: 'verified' | 'unverified' | 'failed') {
  return precheckCompletionDeclaration(
    {
      criteria: ['输出 flag{…}'],
      evidenceRefs: [1],
      ...(verificationState ? { verificationState } : {}),
    } as never,
    LOCKED,
    RESOLVERS,
    'ls-verify',
  );
}

describe('I1 completion: 验证状态闸门', () => {
  it('未验证（unverified）必须拒绝', () => {
    expect(precheck('unverified').ok).toBe(false);
  });

  it('验证失败（failed）必须拒绝', () => {
    expect(precheck('failed').ok).toBe(false);
  });

  it('已验证（verified）仍然通过', () => {
    expect(precheck('verified').ok).toBe(true);
  });

  it('不传状态保持旧语义（迁移窗口）', () => {
    expect(precheck().ok).toBe(true);
  });
});
