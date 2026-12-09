import { describe, expect, it } from 'vitest';

import { dependencyGraphError, wouldCreateDependencyCycle } from './dep-graph';

describe('I3 dependency graph', () => {
  it('空依赖 / DAG 不报环', () => {
    const byId = new Map([
      ['b', { dependsOn: ['c'] }],
      ['c', {}],
    ]);
    expect(wouldCreateDependencyCycle('a', [], byId)).toBe(false);
    expect(wouldCreateDependencyCycle('a', ['b'], byId)).toBe(false);
  });

  it('自依赖与环', () => {
    const self = new Map([['a', { dependsOn: ['a'] }]]);
    expect(wouldCreateDependencyCycle('a', ['a'], self)).toBe(true);

    const cycle = new Map([
      ['b', { dependsOn: ['a'] }],
      ['a', { dependsOn: ['b'] }],
    ]);
    expect(wouldCreateDependencyCycle('a', ['b'], cycle)).toBe(true);
  });

  it('缺失依赖 / 环分别报错', () => {
    const byId = new Map([['b', { dependsOn: ['a'] }]]);
    expect(dependencyGraphError('a', ['b'], byId)).toContain('循环');
    expect(dependencyGraphError('x', ['missing'], byId)).toContain('不存在');
    expect(dependencyGraphError('x', [], byId)).toBeNull();
  });
});
