import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

type AdminApi = typeof import('./admin-api');

let dataDir = '';
let prevDataDir: string | undefined;
let api: AdminApi;

beforeAll(async () => {
  prevDataDir = process.env.ZHISHI_DATA_DIR;
  dataDir = mkdtempSync(join(tmpdir(), 'zhishi-agent-crud-'));
  process.env.ZHISHI_DATA_DIR = dataDir;
  const { vi } = await import('vitest');
  vi.resetModules();
  api = await import('./admin-api');
}, 60_000);

afterAll(() => {
  if (prevDataDir === undefined) delete process.env.ZHISHI_DATA_DIR;
  else process.env.ZHISHI_DATA_DIR = prevDataDir;
  rmSync(dataDir, { recursive: true, force: true });
});

describe('agent/* 工作区配置 CRUD', () => {
  it('add → list/show → set/enable → remove', async () => {
    const ws = join(dataDir, 'workspace');
    const added = await api.handleAgentAdd({
      id: 'ws-a',
      name: '工作区 A',
      workspacePath: ws,
      model: 'deepseek-v4',
      providerId: 'deepseek',
      permissionMode: 'auto',
    });
    expect(added.success).toBe(true);

    const dup = await api.handleAgentAdd({ id: 'ws-a', workspacePath: ws });
    expect(dup.success).toBe(false);
    expect(String(dup.error)).toContain('already exists');

    const badId = await api.handleAgentAdd({ id: '../escape', workspacePath: ws });
    expect(badId.success).toBe(false);
    const relPath = await api.handleAgentAdd({ id: 'ws-b', workspacePath: 'relative/path' });
    expect(relPath.success).toBe(false);
    const badPerm = await api.handleAgentAdd({ id: 'ws-b', workspacePath: ws, permissionMode: 'plan' });
    expect(badPerm.success).toBe(false);

    const list = api.handleAgentList();
    expect(list.success).toBe(true);
    expect((list.data as Array<{ id: string }>).map((a) => a.id)).toEqual(['ws-a']);

    await api.handleAgentDisable({ id: 'ws-a' });
    const shown = api.handleAgentShow({ id: 'ws-a' });
    expect(shown.success).toBe(true);
    expect((shown.data as { enabled: boolean }).enabled).toBe(false);
    await api.handleAgentSet({ id: 'ws-a', key: 'model', value: 'gpt-5' });
    const shown2 = api.handleAgentShow({ id: 'ws-a' });
    expect((shown2.data as { effectiveDefaults: { model: string } }).effectiveDefaults.model).toBe('gpt-5');

    const removed = await api.handleAgentRemove({ id: 'ws-a' });
    expect(removed.success).toBe(true);
    expect(api.handleAgentList().data).toEqual([]);
    const missing = await api.handleAgentRemove({ id: 'ws-a' });
    expect(missing.success).toBe(false);
  });
});
