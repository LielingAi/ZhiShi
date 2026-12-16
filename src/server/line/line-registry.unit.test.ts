/**
 * LineRegistry（W2 第一步：只读投影 + 对账）单测。
 * 不碰真实数据目录：三个存储都注入内存对象。
 */
import { describe, expect, it } from 'vitest';

import { emptyEnvSessionsMap, setEnvSessionLineInMap } from '../environment/env-sessions';
import { emptySelectionStore, setWorkspaceSelection } from '../environment/selection';
import { emptyLineOwnershipStore, upsertLineOwnershipInStore } from '../loop/line-ownership';
import {
  describeLine,
  envKeyForLine,
  lineSegmentFor,
  reconcileLines,
  resolveBoundLine,
  resolveWorkspaceLine,
  resolveWorkspaceSelection,
} from './line-registry';

const TS = '2026-12-14T00:00:00Z';

function stores() {
  return {
    selectionStore: emptySelectionStore(),
    envSessions: emptyEnvSessionsMap(),
    ownership: emptyLineOwnershipStore(),
  };
}

describe('resolveWorkspaceLine', () => {
  it('workspace 选择 → envKey → 绑定线（含 owner）', () => {
    const s = stores();
    s.selectionStore = setWorkspaceSelection(s.selectionStore, 'C:\\proj\\a', { kind: 'env', id: 'fuzz' }, TS);
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\proj\\a', 'env:fuzz', 'loop-1', TS);
    s.ownership = upsertLineOwnershipInStore(s.ownership, 'loop-1', { owner: 'alice' }, TS);

    const r = resolveWorkspaceLine('C:\\proj\\a', {}, s);
    expect(r.envKey).toBe('env:fuzz');
    expect(r.line?.id).toBe('loop-1');
    expect(r.line?.owner).toBe('alice');
    expect(r.line?.workspace).toMatch(/proj[\\/]a$/);
  });

  it('斜杠形态兜底：记录存在另一形态时也能解析', () => {
    const s = stores();
    s.selectionStore = setWorkspaceSelection(s.selectionStore, 'C:/proj/b', { kind: 'env', id: 'x' }, TS);
    const r = resolveWorkspaceLine('C:\\proj\\b', {}, s);
    expect(r.selection).toEqual({ kind: 'env', id: 'x' });
    expect(r.envKey).toBe('env:x');
  });

  it('无选择记录 → host 且无线', () => {
    const r = resolveWorkspaceLine('Z:\\nothing', {}, stores());
    expect(r.envKey).toBe('host');
    expect(r.line).toBeUndefined();
  });

  it('选择存在但环境无绑定线 → envKey 正确、line 为空', () => {
    const s = stores();
    s.selectionStore = setWorkspaceSelection(s.selectionStore, 'C:\\proj\\c', { kind: 'env', id: 'fuzz' }, TS);
    const r = resolveWorkspaceLine('C:\\proj\\c', {}, s);
    expect(r.envKey).toBe('env:fuzz');
    expect(r.line).toBeUndefined();
  });
});

describe('describeLine', () => {
  it('三段式键：从归属段取 owner', () => {
    const s = stores();
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\proj\\d', 'env:fuzz', 'loop-2', TS, 'alice');
    const r = describeLine('loop-2', s);
    expect(r?.envKey).toBe('env:fuzz');
    expect(r?.owner).toBe('alice');
    expect(r?.shared).toBe(false);
  });

  it('shared 归属段 → shared=true', () => {
    const s = stores();
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\proj\\e', 'env:fuzz', 'loop-3', TS, 'shared');
    const r = describeLine('loop-3', s);
    expect(r?.shared).toBe(true);
  });

  it('旧两段式键也能解析', () => {
    const s = stores();
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\proj\\f', 'recipe:inst-1', 'loop-4', TS);
    const r = describeLine('loop-4', s);
    expect(r?.envKey).toBe('recipe:inst-1');
  });

  it('未知线 → undefined', () => {
    expect(describeLine('nope', stores())).toBeUndefined();
  });
});

describe('reconcileLines', () => {
  it('检测同一 loopSessionId 绑在多行（身份违反）', () => {
    const s = stores();
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\a', 'env:x', 'loop-dup', TS);
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\b', 'env:y', 'loop-dup', TS);
    s.ownership = upsertLineOwnershipInStore(s.ownership, 'loop-dup', { owner: 'alice' }, TS);

    const report = reconcileLines(s);
    expect(report.issues.some((i) => i.kind === 'duplicate-line' && i.lineId === 'loop-dup')).toBe(true);
  });

  it('检测“选了环境但没绑定线”', () => {
    const s = stores();
    s.selectionStore = setWorkspaceSelection(s.selectionStore, 'C:\\c', { kind: 'env', id: 'z' }, TS);
    const report = reconcileLines(s);
    expect(report.issues).toContainEqual(
      expect.objectContaining({ kind: 'selection-without-line', workspace: 'C:\\c', envKey: 'env:z' }),
    );
  });

  it('检测“线缺 ownership 记录”', () => {
    const s = stores();
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\d', 'env:x', 'loop-no-owner', TS);
    const report = reconcileLines(s);
    expect(report.issues).toContainEqual(
      expect.objectContaining({ kind: 'line-without-ownership', lineId: 'loop-no-owner' }),
    );
  });

  it('健康数据 → 无 issue', () => {
    const s = stores();
    s.selectionStore = setWorkspaceSelection(s.selectionStore, 'C:\\ok', { kind: 'env', id: 'x' }, TS);
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\ok', 'env:x', 'loop-ok', TS);
    s.ownership = upsertLineOwnershipInStore(s.ownership, 'loop-ok', { owner: 'alice' }, TS);
    const report = reconcileLines(s);
    expect(report.issues).toEqual([]);
  });
});

describe('resolveWorkspaceSelection（悬空 env 回退，等价 chat-engine）', () => {
  it('原形态 env 悬空 → 回退另一斜杠形态的有效选择', () => {
    const s = stores();
    s.selectionStore = setWorkspaceSelection(s.selectionStore, 'C:\\proj\\g', { kind: 'env', id: 'gone' }, TS);
    s.selectionStore = setWorkspaceSelection(s.selectionStore, 'C:/proj/g', { kind: 'env', id: 'ok' }, TS);
    const r = resolveWorkspaceSelection('C:\\proj\\g', {
      selectionStore: s.selectionStore,
      isEnvEntryValid: (id) => id === 'ok',
    });
    expect(r.envKey).toBe('env:ok');
  });

  it('两形态都悬空 → host', () => {
    const s = stores();
    s.selectionStore = setWorkspaceSelection(s.selectionStore, 'C:\\proj\\h', { kind: 'env', id: 'gone' }, TS);
    const r = resolveWorkspaceSelection('C:\\proj\\h', {
      selectionStore: s.selectionStore,
      isEnvEntryValid: () => false,
    });
    expect(r.envKey).toBe('host');
  });
});

describe('envKeyForLine', () => {
  it('按 workspace 反查某 loop 的 envKey；未知 → null', () => {
    const s = stores();
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\proj\\i', 'env:x', 'loop-9', TS, 'alice');
    expect(envKeyForLine('C:\\proj\\i', 'loop-9', s)).toBe('env:x');
    expect(envKeyForLine('C:\\proj\\i', 'nope', s)).toBeNull();
  });
});

describe('resolveBoundLine / lineSegmentFor', () => {
  it('resolveBoundLine：actor 命中私有键，回退共享键', () => {
    const s = stores();
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\proj\\j', 'env:x', 'loop-own', TS, 'alice');
    s.envSessions = setEnvSessionLineInMap(s.envSessions, 'C:\\proj\\j', 'env:x', 'loop-shared', TS, 'shared');
    expect(resolveBoundLine({ workspace: 'C:\\proj\\j', envKey: 'env:x', actor: 'alice' }, s)?.loopSessionId).toBe('loop-own');
    expect(resolveBoundLine({ workspace: 'C:\\proj\\j', envKey: 'env:x', actor: 'bob' }, s)?.loopSessionId).toBe('loop-shared');
    expect(resolveBoundLine({ workspace: 'C:\\proj\\j', envKey: 'env:none', actor: 'alice' }, s)).toBeNull();
  });

  it('lineSegmentFor：shared / owner / 未登记回落操作者', () => {
    const s = stores();
    s.ownership = upsertLineOwnershipInStore(s.ownership, 'loop-shared', { owner: 'alice', shared: true }, TS);
    s.ownership = upsertLineOwnershipInStore(s.ownership, 'loop-own', { owner: 'alice' }, TS);
    expect(lineSegmentFor('loop-shared', 'bob', s.ownership)).toBe('shared');
    expect(lineSegmentFor('loop-own', 'bob', s.ownership)).toBe('alice');
    expect(lineSegmentFor('loop-none', 'bob', s.ownership)).toBe('bob');
  });
});
