import * as api from '../client/api';
import type { GuiSidecarClient } from '../client/sse-client';
import type { GuiState } from './useGuiStore';

/**
 * 任务中心 store slice（从 4400+ 行 useGuiStore 拆出）：
 * acceptTask / taskGetRecord / create* / updateTask / run/rerun / status / archive / delete /
 * read-doc / write-doc / append-session。
 */
type SliceCtx = {
  get: () => GuiState;
  set: (partial: Partial<GuiState> | ((state: GuiState) => Partial<GuiState>)) => void;
  getClient: () => GuiSidecarClient | null;
};

export function createTaskSlice({ get, getClient }: SliceCtx): Pick<
  GuiState,
  | 'acceptTask'
  | 'taskGetRecord'
  | 'createTask'
  | 'createTaskFromAlignment'
  | 'updateTask'
  | 'taskRunOp'
  | 'taskSetStatus'
  | 'taskArchiveOp'
  | 'taskDeleteOp'
  | 'taskAppendSessionOp'
  | 'taskReadDocContent'
  | 'taskWriteDocContent'
> {
  return {
  async acceptTask(id, note) {
    const c = getClient();
    const s = get();
    if (!c) {
      s.showToast('未连接 sidecar');
      return;
    }
    try {
      const res = await api.taskAccept(c, { id, ...(note?.trim() ? { note: note.trim() } : {}) });
      if (!res.success) {
        s.showToast(`验收失败：${res.error ?? '未知错误'}`);
        return;
      }
      s.showToast(`✓ 任务 ${id} 已验收`);
      await get().refreshTasksTab();
    } catch (err) {
      s.showToast(`验收失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  async taskGetRecord(id) {
    const c = getClient();
    if (!c) return null;
    try {
      const data = await api.taskGet(c, id);
      if (!data || typeof data !== 'object') return null;
      const obj = data as Record<string, unknown>;
      const rec = obj.task && typeof obj.task === 'object' ? (obj.task as Record<string, unknown>) : obj;
      return rec;
    } catch (err) {
      get().showToast(`读取任务详情失败：${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  },

  async createTask(input) {
    const c = getClient();
    if (!c) {
      get().showToast('未连接 sidecar');
      return false;
    }
    try {
      const res = await api.taskCreateDirect(c, input);
      if (!res.success) {
        get().showToast(`创建任务失败：${res.error ?? '未知错误'}`);
        return false;
      }
      get().showToast(`✓ 任务已创建：${input.name}`);
      await get().refreshTasksTab();
      return true;
    } catch (err) {
      get().showToast(`创建任务失败：${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  },

  async createTaskFromAlignment(input) {
    const c = getClient();
    if (!c) {
      get().showToast('未连接 sidecar');
      return false;
    }
    try {
      const res = await api.taskCreateFromAlignment(c, input);
      if (!res.success) {
        get().showToast(`创建任务失败：${res.error ?? '未知错误'}`);
        return false;
      }
      get().showToast(`✓ 任务已创建：${input.name}`);
      await get().refreshTasksTab();
      return true;
    } catch (err) {
      get().showToast(`创建任务失败：${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  },

  async updateTask(id, patch) {
    const c = getClient();
    if (!c) return false;
    try {
      const res = await api.taskUpdate(c, { id, ...patch });
      if (!res.success) {
        get().showToast(`更新任务失败：${res.error ?? '未知错误'}`);
        return false;
      }
      get().showToast('✓ 任务已更新');
      await get().refreshTasksTab();
      return true;
    } catch (err) {
      get().showToast(`更新任务失败：${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  },

  async taskRunOp(id, rerun = false) {
    const c = getClient();
    if (!c) return;
    try {
      const res = rerun ? await api.taskRerun(c, id) : await api.taskRun(c, id);
      if (!res.success) {
        get().showToast(`${rerun ? '重跑' : '派发'}任务失败：${res.error ?? '未知错误'}`);
        return;
      }
      get().showToast(`✓ 任务 ${id} 已${rerun ? '重新派发' : '派发'}`);
      await get().refreshTasksTab();
    } catch (err) {
      get().showToast(`${rerun ? '重跑' : '派发'}任务失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  async taskSetStatus(id, status, message) {
    const c = getClient();
    if (!c) return;
    try {
      const res = await api.taskUpdateStatus(c, { id, status, ...(message?.trim() ? { message: message.trim() } : {}) });
      if (!res.success) {
        get().showToast(`状态流转失败：${res.error ?? '未知错误'}`);
        return;
      }
      get().showToast(`✓ 任务 ${id} → ${status}`);
      await get().refreshTasksTab();
    } catch (err) {
      get().showToast(`状态流转失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  async taskArchiveOp(id) {
    const c = getClient();
    if (!c) return;
    try {
      const res = await api.taskArchive(c, { id });
      if (!res.success) {
        get().showToast(`归档失败：${res.error ?? '未知错误'}`);
        return;
      }
      get().showToast(`✓ 任务 ${id} 已归档`);
      await get().refreshTasksTab();
    } catch (err) {
      get().showToast(`归档失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  async taskDeleteOp(id) {
    const c = getClient();
    if (!c) return;
    try {
      const res = await api.taskDelete(c, id);
      if (!res.success) {
        get().showToast(`删除失败：${res.error ?? '未知错误'}`);
        return;
      }
      get().showToast(`✓ 任务 ${id} 已删除`);
      await get().refreshTasksTab();
    } catch (err) {
      get().showToast(`删除失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  async taskAppendSessionOp(id, sessionId) {
    const c = getClient();
    if (!c) return;
    try {
      const res = await api.taskAppendSession(c, { id, sessionId });
      if (!res.success) {
        get().showToast(`关联会话失败：${res.error ?? '未知错误'}`);
        return;
      }
      get().showToast(`✓ 已为任务 ${id} 关联线 ${sessionId}`);
      await get().refreshTasksTab();
    } catch (err) {
      get().showToast(`关联会话失败：${err instanceof Error ? err.message : String(err)}`);
    }
  },

  async taskReadDocContent(id, doc) {
    const c = getClient();
    if (!c) return null;
    try {
      const res = await api.taskReadDoc(c, id, doc);
      if (!res.success) {
        get().showToast(`读取任务文档失败：${res.error ?? '未知错误'}`);
        return null;
      }
      return res.data?.content ?? '';
    } catch (err) {
      get().showToast(`读取任务文档失败：${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  },

  async taskWriteDocContent(id, doc, content) {
    const c = getClient();
    if (!c) return false;
    try {
      const res = await api.taskWriteDoc(c, { id, doc, content });
      if (!res.success) {
        get().showToast(`保存任务文档失败：${res.error ?? '未知错误'}`);
        return false;
      }
      get().showToast(`✓ 任务文档 ${doc} 已保存`);
      await get().refreshTasksTab();
      return true;
    } catch (err) {
      get().showToast(`保存任务文档失败：${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }
  };
}
