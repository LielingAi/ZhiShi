import { describe, expect, it } from 'vitest';

import { GuiSidecarClient, type GuiFetch, type GuiFetchInit, type GuiFetchResponse } from './sse-client';

function fakeFetch(calls: Array<{ url: string; init?: GuiFetchInit }>): GuiFetch {
  return async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true }),
      text: async () => '{"success":true}',
      body: null,
    } as GuiFetchResponse;
  };
}

describe('多窗口独立会话：GuiSidecarClient lineSessionId 注入', () => {
  it('chat/session/admin 自动注入 sessionId，显式字段优先', async () => {
    const calls: Array<{ url: string; init?: GuiFetchInit }> = [];
    const c = new GuiSidecarClient({ base: 'http://127.0.0.1:1', fetchImpl: fakeFetch(calls) });
    c.lineSessionId = 'ls-window';
    await c.postJson('/chat/send', { text: 'hi' });
    await c.postJson('/chat/stop', {});
    await c.postJson('/session/mission', { mission: 'ctf' });
    await c.postJson('/sessions/fork', { messageId: 'm1' });
    await c.adminPost('archive/list', {});
    await c.postJson('/sessions/switch', { sessionId: 'ls-target' });
    await c.postJson('/sessions/new', {});
    const bodies = calls.map((x) => JSON.parse(x.init?.body ?? '{}'));
    expect(bodies[0]).toEqual({ text: 'hi', sessionId: 'ls-window' });
    expect(bodies[1]).toEqual({ sessionId: 'ls-window' });
    expect(bodies[2]).toEqual({ mission: 'ctf', sessionId: 'ls-window' });
    expect(bodies[3]).toEqual({ messageId: 'm1', sessionId: 'ls-window' });
    expect(bodies[4]).toEqual({ sessionId: 'ls-window' });
    expect(bodies[5]).toEqual({ sessionId: 'ls-target' });
    expect(bodies[6]).toEqual({});
  });

  it('未绑定线（主窗口）不注入，保持旧请求体', async () => {
    const calls: Array<{ url: string; init?: GuiFetchInit }> = [];
    const c = new GuiSidecarClient({ base: 'http://127.0.0.1:1', fetchImpl: fakeFetch(calls) });
    await c.postJson('/chat/send', { text: 'hi' });
    await c.adminPost('archive/list', {});
    expect(JSON.parse(calls[0]!.init?.body ?? '{}')).toEqual({ text: 'hi' });
    expect(JSON.parse(calls[1]!.init?.body ?? '{}')).toEqual({});
  });
});
