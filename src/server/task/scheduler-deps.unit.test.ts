import { describe, expect, it } from 'vitest';

import { unmetDependencyIds } from './scheduler';
import type { TaskStatus } from './store';

function dep(status: TaskStatus, deleted = false) {
  return { status, deleted };
}

describe('I3 task dependencies', () => {
  it('无依赖 → 空', () => {
    expect(unmetDependencyIds(undefined, new Map())).toEqual([]);
    expect(unmetDependencyIds([], new Map())).toEqual([]);
  });

  it('只有 done 算满足', () => {
    const byId = new Map([['a', dep('done')]]);
    expect(unmetDependencyIds(['a'], byId)).toEqual([]);
  });

  it('running / blocked / deleted / missing 都算未完成', () => {
    const byId = new Map([
      ['running', dep('running')],
      ['blocked', dep('blocked')],
      ['deleted', dep('done', true)],
    ]);
    expect(unmetDependencyIds(['running', 'blocked', 'deleted', 'missing'], byId)).toEqual([
      'running',
      'blocked',
      'deleted',
      'missing',
    ]);
  });
});
