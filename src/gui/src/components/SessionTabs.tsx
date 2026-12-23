import type React from 'react';

import { useGuiStore } from '../store/useGuiStore';
import { Icon } from './Icon';

/** 2.4.2 多标签会话条：切换/关闭/新建独立线（/sessions/new → 补 metadata 后 switch）。 */
export function SessionTabs(): React.JSX.Element | null {
  const tabs = useGuiStore((s) => s.sessionTabs);
  const activeTabId = useGuiStore((s) => s.activeTabId);
  const switchSessionTab = useGuiStore((s) => s.switchSessionTab);
  const newSessionTab = useGuiStore((s) => s.newSessionTab);
  const closeSessionTab = useGuiStore((s) => s.closeSessionTab);
  const page = useGuiStore((s) => s.page);
  const windowLineId = useGuiStore((s) => s.windowLineId);

  // 次要独立窗口固定持一条线，不显示主窗口的会话标签。
  if (windowLineId || (tabs.length === 0 && page !== 'chat')) return null;

  return (
    <div className="session-tabs" role="tablist" aria-label="会话标签">
      {tabs.map((tab) => {
        const active = tab.id === activeTabId;
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={active}
            className={`session-tab${active ? ' active' : ''}`}
            title={`${tab.label} · ${tab.id}`}
            onClick={() => { if (!active) void switchSessionTab(tab.id); }}
          >
            <span className="session-tab-label">{tab.label}</span>
            <button
              className="session-tab-close"
              title="关闭标签（保留线数据）"
              onClick={(e) => {
                e.stopPropagation();
                closeSessionTab(tab.id);
              }}
            >
              <Icon name="close" size={11} />
            </button>
          </div>
        );
      })}
      <button
        className="session-tab-new"
        title="新建独立线标签（/sessions/new）"
        onClick={() => void newSessionTab()}
      >
        <Icon name="plus" /> 新会话
      </button>
    </div>
  );
}
