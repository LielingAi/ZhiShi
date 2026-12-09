/**
 * Regression: 极短子串不能冒充验收条件达成。
 *
 * 现状 `precheckCompletionDeclaration` 用双向 includes 匹配，声称 "输出"
 * 这类 2 字子串即可命中锁定条件 "输出 flag{…}"，从而把未完成判成完成。
 * 期望：短边过短时不匹配；正常的原样/长句包含仍然通过。
 */
import { describe, expect, it } from 'vitest';

import { precheckCompletionDeclaration } from './declare-completion';

const LOCKED = ['输出 flag{…}', 'PoC 稳定复现 3 次'];

const RESOLVERS = {
  resolveEvent: (id: number) => (id === 1 ? { id: 1 } : null),
  loadArchive: () => ({ entities: [{ id: 'V#1' }] }),
};

function precheck(criteria: string[]) {
  return precheckCompletionDeclaration(
    { criteria, evidenceRefs: [1] },
    LOCKED,
    RESOLVERS,
    'ls-substring',
  );
}

describe('precheckCompletionDeclaration: 极短子串不能冒充达成', () => {
  it('声称 "输出"（锁定条件的 2 字子串）必须失败', () => {
    expect(precheck(['输出']).ok).toBe(false);
  });

  it('原样条件与长句包含仍然通过（保留既有验收语义）', () => {
    expect(precheck(['输出 flag{…}']).ok).toBe(true);
    expect(precheck(['已达成「输出 flag{…}」这条']).ok).toBe(true);
  });
});
