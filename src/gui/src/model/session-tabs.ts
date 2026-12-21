/** 多标签会话：标签清单纯函数 + localStorage 持久化（最多 12 条）。 */
export interface SessionTab {
  id: string;
  label: string;
}

export const SESSION_TABS_STORAGE_KEY = 'zhishi.sessionTabs';
export const MAX_SESSION_TABS = 12;

export function tabLabelForLine(id: string): string {
  const trimmed = id.trim();
  if (!trimmed) return '新线';
  return `线 ${trimmed.slice(-6)}`;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function loadSessionTabs(storage?: StorageLike | null): SessionTab[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SESSION_TABS_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: SessionTab[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const id = typeof r.id === 'string' ? r.id.trim() : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const label = typeof r.label === 'string' && r.label.trim() ? r.label.trim() : tabLabelForLine(id);
      out.push({ id, label });
      if (out.length >= MAX_SESSION_TABS) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function saveSessionTabs(tabs: SessionTab[], storage?: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.setItem(SESSION_TABS_STORAGE_KEY, JSON.stringify(tabs.slice(0, MAX_SESSION_TABS)));
  } catch {
    /* ignore quota/privacy errors */
  }
}

export function ensureSessionTab(tabs: SessionTab[], id: string, label?: string): SessionTab[] {
  const clean = id.trim();
  if (!clean) return tabs;
  if (tabs.some((t) => t.id === clean)) return tabs;
  if (tabs.length >= MAX_SESSION_TABS) return [...tabs.slice(1), { id: clean, label: label ?? tabLabelForLine(clean) }];
  return [...tabs, { id: clean, label: label ?? tabLabelForLine(clean) }];
}

export function removeSessionTab(tabs: SessionTab[], id: string): SessionTab[] {
  return tabs.filter((t) => t.id !== id);
}

export function renameSessionTab(tabs: SessionTab[], id: string, label: string): SessionTab[] {
  const clean = label.trim();
  return tabs.map((t) => (t.id === id && clean ? { ...t, label: clean } : t));
}
