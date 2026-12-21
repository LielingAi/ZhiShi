import { describe, expect, it } from 'vitest';

import {
  ensureSessionTab,
  loadSessionTabs,
  MAX_SESSION_TABS,
  removeSessionTab,
  saveSessionTabs,
  tabLabelForLine,
} from './session-tabs';

function memStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
}

describe('session-tabs 多标签会话模型', () => {
  it('ensure/remove/dedupe + 最大标签数淘汰最旧', () => {
    let tabs = ensureSessionTab([], 'ls-a');
    expect(tabs).toEqual([{ id: 'ls-a', label: '线 ls-a' }]);
    expect(ensureSessionTab(tabs, 'ls-a')).toBe(tabs);
    tabs = ensureSessionTab(tabs, 'ls-b', '自定义B');
    expect(tabs.map((t) => t.id)).toEqual(['ls-a', 'ls-b']);
    expect(removeSessionTab(tabs, 'ls-a').map((t) => t.id)).toEqual(['ls-b']);
    let many = tabs;
    for (let i = 0; i < MAX_SESSION_TABS + 2; i += 1) many = ensureSessionTab(many, `ls-${i}`);
    expect(many).toHaveLength(MAX_SESSION_TABS);
    expect(many.some((t) => t.id === 'ls-a')).toBe(false);
  });

  it('load/save 持久化容错（坏 JSON/重复/超长）', () => {
    const st = memStorage();
    saveSessionTabs([{ id: 'ls-1', label: '线 1' }, { id: 'ls-1', label: 'dup' }], st);
    expect(loadSessionTabs(st)).toEqual([{ id: 'ls-1', label: '线 1' }]);
    st.setItem('zhishi.sessionTabs', '{bad');
    expect(loadSessionTabs(st)).toEqual([]);
    st.setItem('zhishi.sessionTabs', JSON.stringify([null, { id: '' }, { id: 'x' }]));
    expect(loadSessionTabs(st)).toEqual([{ id: 'x', label: tabLabelForLine('x') }]);
    expect(loadSessionTabs(null)).toEqual([]);
  });
});
