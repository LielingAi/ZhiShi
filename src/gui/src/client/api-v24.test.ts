import { describe, expect, it } from 'vitest';

import * as api from './api';
import type { GuiSidecarClient } from './sse-client';

function fakeClient() {
  const calls: Array<{ path: string; body: unknown }> = [];
  const client = {
    adminPost: async (path: string, body?: unknown) => {
      calls.push({ path, body });
      return { success: true };
    },
    postJson: async (path: string, body?: unknown) => {
      calls.push({ path, body });
      return { success: true };
    },
  } as unknown as GuiSidecarClient;
  return { client, calls };
}

describe('2.4 GUI API wrappers（缺口路由封装）', () => {
  it('模型刷新 / 报告导出类型透传', async () => {
    const { client, calls } = fakeClient();
    await api.modelRefresh(client);
    await api.modelRefresh(client, 'relay');
    await api.reportExport(client, { workspace: '/w' });
    expect(calls).toEqual([
      { path: 'model/refresh', body: {} },
      { path: 'model/refresh', body: { id: 'relay' } },
      { path: 'report/export', body: { workspace: '/w' } },
    ]);
  });

  it('专家历史 / 回滚 / 验证', async () => {
    const { client, calls } = fakeClient();
    await api.expertHistory(client, 7);
    await api.expertRollback(client, { id: 7, historyId: 3 });
    await api.expertValidations(client, 7);
    await api.expertValidate(client, { id: 7, taskId: 't1', result: 'pass', note: 'ok', by: 'alice' });
    expect(calls.map((c) => c.path)).toEqual([
      'expert/history',
      'expert/rollback',
      'expert/validations',
      'expert/validate',
    ]);
    expect(calls[1].body).toEqual({ id: 7, historyId: 3 });
    expect(calls[3].body).toEqual({ id: 7, taskId: 't1', result: 'pass', note: 'ok', by: 'alice' });
  });

  it('任务验收 / 治理面封装', async () => {
    const { client, calls } = fakeClient();
    await api.taskAccept(client, { id: 't1', note: '核对' });
    await api.lineReconcile(client);
    await api.memoryOverview(client);
    await api.memorySearch(client, 'heap', 5);
    await api.memoryActiveReminders(client);
    await api.memoryReminderFeedback(client, { text: 'x', action: 'dismiss' });
    await api.trustLedger(client, 10);
    await api.trustResolve(client, true);
    await api.claimList(client, 'ls-1');
    await api.claimForget(client, 'ls-1', 'cl-1');
    await api.authList(client);
    await api.authAdd(client, { name: 'team', role: 'operator' });
    await api.authRevoke(client, 'tok_1');
    await api.authEnable(client);
    await api.authDisable(client);
    expect(calls.map((c) => c.path)).toEqual([
      'task/accept',
      'line/reconcile',
      'memory/overview',
      'memory/search',
      'memory/active-reminders',
      'memory/reminder-feedback',
      'trust/ledger',
      'trust/resolve',
      'claim/list',
      'claim/forget',
      'auth/list',
      'auth/add',
      'auth/revoke',
      'auth/enable',
      'auth/disable',
    ]);
    expect(calls[0].body).toEqual({ id: 't1', note: '核对' });
    expect(calls[3].body).toEqual({ q: 'heap', limit: 5 });
    expect(calls[7].body).toEqual({ accepted: true });
    expect(calls[9].body).toEqual({ sessionId: 'ls-1', id: 'cl-1' });
    expect(calls[11].body).toEqual({ name: 'team', role: 'operator' });
  });

  it('任务中心/环境工具/专家/研究/信任/自动运行/系统封装', async () => {
    const { client, calls } = fakeClient();
    await api.taskCreateDirect(client, { name: 't', workspacePath: '/w' });
    await api.taskUpdate(client, { id: 't1', name: 'n' });
    await api.taskUpdateStatus(client, { id: 't1', status: 'done', message: 'ok' });
    await api.taskRun(client, 't1');
    await api.taskRerun(client, 't1');
    await api.taskArchive(client, { id: 't1' });
    await api.taskDelete(client, 't1');
    await api.taskReadDoc(client, 't1', 'task');
    await api.taskWriteDoc(client, { id: 't1', doc: 'task', content: 'x' });
    await api.taskAppendSession(client, { id: 't1', sessionId: 'ls-1' });
    await api.environmentSet(client, { id: 'e1', host: 'h' });
    await api.environmentEngines(client, true);
    await api.environmentInstall(client, 'docker');
    await api.environmentBuild(client, { recipe: 'pwn-vm' });
    await api.environmentImageRemove(client, 'img');
    await api.environmentExtractFile(client, { id: 'e1', envPath: '/tmp/a' });
    await api.expertUpdate(client, { id: 3, title: 't' });
    await api.expertPromotePrefill(client, 9);
    await api.researchLog(client, { taskKind: 'binary', outcome: 'success', summary: 's' });
    await api.researchDistilled(client);
    await api.distillRun(client, { arc: 'research', workspacePath: '/w' });
    await api.domainCheck(client);
    await api.trustEvent(client, { taskId: 't', taskName: 'n', from: 'a', to: 'b', actor: 'user' });
    await api.trustReset(client);
    await api.trustImport(client, { score: 1 });
    await api.autoRunShow(client, 'r1');
    await api.autoRunClear(client, { id: 'r1' });
    await api.agentList(client);
    await api.agentShow(client, 'a1');
    await api.agentEnable(client, 'a1');
    await api.agentDisable(client, 'a1');
    await api.agentSet(client, { id: 'a1', key: 'model', value: 'm' });
    await api.sessionNew(client);
    await api.configGet(client, 'uiLanguage');
    await api.configSet(client, 'uiLanguage', 'zh');
    await api.systemReload(client);
    await api.systemStatus(client);
    await api.systemVersion(client);
    await api.toolReadme(client, 'widget');
    await api.claimsRead(client, 'ls-1');
    await api.systemHelp(client);
    expect(calls[2].body).toEqual({ id: 't1', status: 'done', message: 'ok', actor: 'user', source: 'ui' });
    expect(calls[6].body).toEqual({ id: 't1' });
    expect(calls[16].body).toEqual({ id: 3, title: 't' });
    expect(calls[17].body).toEqual({ eventId: 9 });
    expect(calls[26].body).toEqual({ id: 'r1' });
    expect(calls[32].path).toBe('/sessions/new');
    expect(calls[38].path).toBe('readme/widget');
    expect(calls[38].body).toEqual({});
    expect(calls[40].path).toBe('help');
    expect(calls.map((c) => c.path)).toContain('environment/engines');
  });
});
