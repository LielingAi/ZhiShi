package app

import (
	tea "github.com/charmbracelet/bubbletea"

	"github.com/lielingai/zhishi/tui/internal/protocol"
)

// ── 覆盖层入口 ──────────────────────────────────────────────────────────
// 四个入口被 Alt+字母与命令面板条目共用：两处各写一份一定会漂。

func (m *Model) openEnvOverlay() tea.Cmd {
	ov := newEnvOverlay()
	m.PushOverlay(ov)
	return ov.reload(m)
}

func (m *Model) openLineOverlay() tea.Cmd {
	ov := newLineOverlay()
	m.PushOverlay(ov)
	return ov.reload(m)
}

func (m *Model) openTaskOverlay() tea.Cmd {
	ov := newTaskOverlay()
	m.PushOverlay(ov)
	return ov.reload(m)
}

func (m *Model) openArchiveOverlay() tea.Cmd {
	ov := newArchiveOverlay()
	m.PushOverlay(ov)
	return ov.reload(m)
}

func (m *Model) openHistoryOverlay() tea.Cmd {
	ov := newHistoryOverlay()
	m.PushOverlay(ov)
	return ov.reload(m)
}

// refreshOpenArchive：archive:changed 到来时，若档案面板正开着就自动重载。
//
// 不这么做的话，agent 在别处改了档案，面板会一直显示旧树——用户只能按 Esc 重开
// （而面板连 r 都没有，直到这一版补上）。
func (m *Model) refreshOpenArchive(kind protocol.Kind) tea.Cmd {
	if kind != protocol.KindArchiveChanged {
		return nil
	}
	ov, ok := m.TopOverlay()
	if !ok {
		return nil
	}
	if a, isArchive := ov.(*archiveOverlay); isArchive {
		return a.reload(m)
	}
	return nil
}
