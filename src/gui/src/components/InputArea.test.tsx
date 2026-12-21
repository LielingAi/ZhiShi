import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { InputArea } from './InputArea';
import { useGuiStore } from '../store/useGuiStore';

beforeEach(() => {
  localStorage.clear();
  useGuiStore.setState({
    refs: [],
    pendingImages: [],
    permissionMode: 'auto',
    overlay: null,
    paletteOpen: false,
    modal: null,
    page: 'chat',
    currentEnvKey: 'local',
    autoRun: null,
  });
});

afterEach(() => {
  cleanup();
});

describe('InputArea（2.4.1 图片附件 + 权限模式）', () => {
  it('权限按钮 auto ↔ fullAgency 切换并持久化 localStorage', () => {
    render(<InputArea />);
    const perm = screen.getByRole('button', { name: /权限：auto/ });
    fireEvent.click(perm);
    expect(useGuiStore.getState().permissionMode).toBe('fullAgency');
    expect(localStorage.getItem('zhishi.permissionMode')).toBe('fullAgency');
    expect(screen.getByRole('button', { name: /权限：fullAgency/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /权限：fullAgency/ }));
    expect(useGuiStore.getState().permissionMode).toBe('auto');
  });

  it('待发送图片渲染缩略 chip，可移除；空输入无图片时发送按钮禁用', () => {
    useGuiStore.setState({
      pendingImages: [{ name: 'shot.png', mimeType: 'image/png', data: 'aGk=' }],
    });
    render(<InputArea />);
    expect(screen.getByText('shot.png')).toBeTruthy();
    const img = document.querySelector('.chip-image img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('data:image/png;base64,aGk=');
    fireEvent.click(document.querySelector('.chip-image .x') as Element);
    expect(useGuiStore.getState().pendingImages).toEqual([]);
    const send = document.querySelector('.send-btn') as HTMLButtonElement;
    expect(send.disabled).toBe(true);
  });

  it('只有图片也可发送（send-btn 可用）', () => {
    useGuiStore.setState({
      pendingImages: [{ name: 'shot.png', mimeType: 'image/png', data: 'aGk=' }],
    });
    render(<InputArea />);
    const send = document.querySelector('.send-btn') as HTMLButtonElement;
    expect(send.disabled).toBe(false);
  });
});
