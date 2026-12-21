import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  agentList: vi.fn(),
  agentAdd: vi.fn(),
  agentRemove: vi.fn(),
  agentShow: vi.fn(),
  agentEnable: vi.fn(),
  agentDisable: vi.fn(),
  agentSet: vi.fn(),
}));

vi.mock('../client/api', () => apiMocks);
vi.mock('../store/useGuiStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store/useGuiStore')>();
  return { ...actual, getGuiClient: () => ({ fake: true }) };
});

import { AgentTab } from './AgentTab';

beforeEach(() => {
  vi.clearAllMocks();
  apiMocks.agentList.mockResolvedValue({ success: true, data: [] });
  apiMocks.agentAdd.mockResolvedValue({ success: true, data: { agent: { id: 'ws-a' } } });
  apiMocks.agentShow.mockResolvedValue({
    success: true,
    data: { id: 'ws-a', name: '工作区 A', workspacePath: 'C:\\work\\a', effectiveDefaults: { runtime: 'builtin' } },
  });
});

afterEach(() => {
  cleanup();
});

describe('AgentTab（工作区配置 CRUD）', () => {
  it('空态文案明确为工作区配置且不混淆 AI 子代理', async () => {
    render(<AgentTab />);
    expect(await screen.findByText('暂无工作区配置')).toBeTruthy();
    expect(screen.getByText(/不是 AI 子代理/)).toBeTruthy();
  });

  it('新建配置 → agent/add 调用字段正确 → 刷新列表', async () => {
    render(<AgentTab />);
    await screen.findByText('暂无工作区配置');
    fireEvent.click(screen.getByRole('button', { name: '＋ 新建配置' }));
    fireEvent.change(screen.getByLabelText('工作区配置 id'), { target: { value: 'ws-a' } });
    fireEvent.change(screen.getByLabelText('workspacePath'), { target: { value: 'C:\\work\\a' } });
    fireEvent.click(screen.getByRole('button', { name: '创建' }));
    await waitFor(() => expect(apiMocks.agentAdd).toHaveBeenCalledTimes(1));
    expect(apiMocks.agentAdd.mock.calls[0][1]).toMatchObject({
      id: 'ws-a',
      workspacePath: 'C:\\work\\a',
      permissionMode: 'auto',
    });
  });
});
