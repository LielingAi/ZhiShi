import * as api from '../client/api';
import type { GuiSidecarClient } from '../client/sse-client';
import { shortLineId } from '../model/lines';
import {
  ensureSessionTab,
  removeSessionTab,
  saveSessionTabs,
} from '../model/session-tabs';
import type { GuiState } from './useGuiStore';

/** 2.4.x 多标签/多窗口线管理 slice（从 useGuiStore 拆出）。 */
type SliceCtx = {
  get: () => GuiState;
  set: (partial: Partial<GuiState> | ((state: GuiState) => Partial<GuiState>)) => void;
  getClient: () => GuiSidecarClient | null;
  storage: () => Pick<Storage, 'getItem' | 'setItem'> | null | undefined;
};

export function createLineSlice({ get, set, getClient, storage }: SliceCtx): Pick<
  GuiState,
  | 'switchToLine'
  | 'switchSessionTab'
  | 'newSessionTab'
  | 'closeSessionTab'
  | 'shareLine'
  | 'unshareLine'
> {
  return {
  async switchToLine(loopSessionId: string) {
    const c = getClient();
    const state = get();
    if (!c) {
      state.showToast('未连接 sidecar');
      return;
    }
    try {
      const res = await api.switchSession(c, loopSessionId);
      if (!res.success) {
        // busy/越权类错误文案原样展示（服务端裁决,前端不预判——切线无本地闸）。
        state.showToast(`切线失败：${res.error ?? '未知错误'}`);
        return;
      }
      const tabs = ensureSessionTab(state.sessionTabs, loopSessionId);
      saveSessionTabs(tabs, storage());
      set({
        page: 'chat',
        drawer: null,
        overlay: null,
        sessionTabs: tabs,
        activeTabId: loopSessionId,
        currentLineId: loopSessionId,
      });
      get().reconnect();
      void get().refreshSidebar();
      get().showReceipt(`已切到线 ${shortLineId(loopSessionId)}`);
    } catch (err) {
      state.showToast(`切线失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  async switchSessionTab(id) {
    const c = getClient();
    const state = get();
    if (!c) {
      state.showToast('未连接 sidecar');
      return;
    }
    if ((state.sessions[state.currentEnvKey ?? 'host']?.phase ?? 'idle') === 'running') {
      state.showToast('当前 turn 运行中——Esc 中断后再切换标签');
      return;
    }
    if (state.currentLineId === id) {
      saveSessionTabs(ensureSessionTab(state.sessionTabs, id), storage());
      set({ activeTabId: id, sessionTabs: ensureSessionTab(state.sessionTabs, id) });
      return;
    }
    const dropStaleTab = (msg: string) => {
      const tabs = removeSessionTab(state.sessionTabs, id);
      saveSessionTabs(tabs, storage());
      set({ sessionTabs: tabs, activeTabId: state.currentLineId });
      state.showToast(msg);
    };
    try {
      let targetId = id;
      let res = await api.switchSession(c, targetId);
      if (!res.success && /not\s*found/i.test(res.error ?? '')) {
        // 兼容旧标签：持久化里可能存了 metadata UUID（而非 loopSessionId）；
        // 用 /sessions 清单反查一次 loopSessionId 再重试。
        try {
          const list = (await api.fetchSessions(c)) as Array<Record<string, unknown>>;
          const meta = list.find((m) => m.id === id && typeof m.loopSessionId === 'string' && m.loopSessionId);
          if (meta && typeof meta.loopSessionId === 'string') {
            targetId = meta.loopSessionId;
            res = await api.switchSession(c, targetId);
          }
        } catch {
          /* ignore lookup failure */
        }
      }
      if (!res.success) {
        if (/not\s*found/i.test(res.error ?? '')) {
          dropStaleTab('该标签对应的会话已不存在（可能已被清理），已移除标签');
        } else {
          state.showToast(`切换标签失败：${res.error ?? '未知错误'}`);
        }
        return;
      }
      const tabs =
        targetId === id
          ? ensureSessionTab(state.sessionTabs, id)
          : ensureSessionTab(removeSessionTab(state.sessionTabs, id), targetId);
      saveSessionTabs(tabs, storage());
      set({
        page: 'chat',
        drawer: null,
        overlay: null,
        sessionTabs: tabs,
        activeTabId: targetId,
        currentLineId: targetId,
      });
      get().reconnect();
      void get().refreshSidebar();
      get().showReceipt(`已切到标签 ${shortLineId(targetId)}`);
    } catch (err) {
      state.showToast(`切换标签失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  async newSessionTab() {
    const c = getClient();
    const state = get();
    if (!c) {
      state.showToast('未连接 sidecar');
      return;
    }
    if ((state.sessions[state.currentEnvKey ?? 'host']?.phase ?? 'idle') === 'running') {
      state.showToast('当前 turn 运行中——Esc 中断后再新建标签');
      return;
    }
    try {
      const res = await api.sessionNew(c);
      if (!res.success || !res.sessionId) {
        state.showToast(`新建会话失败：${res.error ?? '未知错误'}`);
        return;
      }
      const id = res.sessionId;
      // 先把新标签挂上去，再由 switchSessionTab 走 /sessions/switch + reconnect；
      // 成功 chat:init 到达后会回填 activeTabId/currentLineId（失败则保留旧活跃标签）。
      const tabs = ensureSessionTab(state.sessionTabs, id, `新线 ${shortLineId(id)}`);
      saveSessionTabs(tabs, storage());
      set({ sessionTabs: tabs, page: 'chat' });
      await get().switchSessionTab(id);
    } catch (err) {
      state.showToast(`新建会话失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  closeSessionTab(id) {
    const state = get();
    const tabs = removeSessionTab(state.sessionTabs, id);
    saveSessionTabs(tabs, storage());
    if (state.activeTabId !== id) {
      set({ sessionTabs: tabs });
      return;
    }
    const next = tabs[tabs.length - 1] ?? null;
    set({ sessionTabs: tabs, activeTabId: next?.id ?? null });
    if (next) void get().switchSessionTab(next.id);
  },

  async shareLine(loopSessionId: string) {
    const c = getClient();
    const state = get();
    if (!c) {
      state.showToast('未连接 sidecar');
      return;
    }
    try {
      const res = await api.lineShare(c, loopSessionId);
      if (!res.success) {
        // 权限细化在服务端（403 forbidden）——文案原样 toast,前端不挡。
        state.showToast(`共享失败：${res.error ?? '未知错误'}`);
        return;
      }
      await get().refreshLines();
      get().showReceipt(`已共享线 ${shortLineId(loopSessionId)}`);
    } catch (err) {
      state.showToast(`共享失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  async unshareLine(loopSessionId: string) {
    const c = getClient();
    const state = get();
    if (!c) {
      state.showToast('未连接 sidecar');
      return;
    }
    try {
      const res = await api.lineUnshare(c, loopSessionId);
      if (!res.success) {
        state.showToast(`转私有失败：${res.error ?? '未知错误'}`);
        return;
      }
      await get().refreshLines();
      get().showReceipt(`已转私有 ${shortLineId(loopSessionId)}`);
    } catch (err) {
      state.showToast(`转私有失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },


  };
}
