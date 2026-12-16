package app

import (
	"fmt"
	"regexp"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
)

// handleMouse 处理滚轮与点击。
//
// 点击只认"块头那一行"：块体大部分是正文，误点就折叠会让选择文本变得不可
// 能；而块头是稳定的窄目标（strix 的 eventSpan 也是按块边界命中的）。
func (m Model) handleMouse(msg tea.MouseMsg) (Model, tea.Cmd) {
	logMouseEvent("raw", msg, m)
	if _, open := m.TopOverlay(); open {
		return m, nil // 面板打开时鼠标不作用于底稿
	}
	// 松开事件的 Button 是 MouseButtonNone（bubbletea 的解析：X10 把 release 报成
	// button 3）——所以必须先按 Action 判，不能按 Button 分派，否则拖选永远收不了尾。
	if msg.Action == tea.MouseActionRelease && (m.Sel.down || m.Sel.active) {
		return m.handleLeftMouse(msg)
	}
	switch msg.Button {
	case tea.MouseButtonWheelUp:
		if msg.Action == tea.MouseActionPress {
			m.scrollBy(mouseScroll)
		}
		return m, nil
	case tea.MouseButtonWheelDown:
		if msg.Action == tea.MouseActionPress {
			m.scrollBy(-mouseScroll)
		}
		return m, nil
	case tea.MouseButtonLeft:
		return m.handleLeftMouse(msg)
	default:
		return m, nil
	}
}

// handleLeftMouse 区分两种手势：
//   - 按下不拖 → 点块头折叠（原行为）
//   - 按住拖动 → 应用层选字，松开即复制
//
// 为什么要在应用层做选字：终端一旦向上报鼠标（滚轮要用），原生拖选就被吃掉。
// 想要"既能滚又能选"只有自己算选中范围这一条路——`F2` 释放鼠标仍是原生选择的
// 备用通道。
func (m Model) handleLeftMouse(msg tea.MouseMsg) (Model, tea.Cmd) {
	if m.Frame == nil || m.Frame.width != m.Width || m.Frame.height != m.Height {
		logMouseEvent("no-frame", msg, m)
		return m, nil // 投影与当前尺寸不符（还没渲染过 / 刚 resize）
	}
	switch msg.Action {
	case tea.MouseActionPress:
		m.Sel = selState{down: true, sx: msg.X, sy: msg.Y, ex: msg.X, ey: msg.Y}
		// 点块头：立即折叠，并且这次手势不再当拖选。
		if row := msg.Y - m.Frame.streamTop; row >= 0 && row < len(m.Frame.rows) {
			hit := m.Frame.rows[row]
			if hit.ID != "" && hit.Head {
				m.Sel.down = false
				if m.toggleExpand(hit.ID) {
					if i := m.indexOfVisible(hit.ID); i >= 0 {
						m.Cursor = i
						m.CursorTouched = true
					}
				}
			}
		}
		return m, nil
	case tea.MouseActionMotion:
		if !m.Sel.down {
			return m, nil
		}
		m.Sel.ex, m.Sel.ey = msg.X, msg.Y
		if absInt(msg.X-m.Sel.sx)+absInt(msg.Y-m.Sel.sy) >= 2 {
			m.Sel.active = true
		}
		return m, nil
	case tea.MouseActionRelease:
		if !m.Sel.down {
			return m, nil
		}
		// 有些终端/驱动不投递 motion（或中途丢了），松手的坐标才是准的——
		// 用它补终点，并按"确实移动过"判定是不是拖选。
		m.Sel.ex, m.Sel.ey = msg.X, msg.Y
		if absInt(m.Sel.ex-m.Sel.sx)+absInt(m.Sel.ey-m.Sel.sy) >= 2 {
			m.Sel.active = true
		}
		active := m.Sel.active
		m.Sel.down, m.Sel.active = false, false
		if !active {
			return m, nil
		}
		text := m.selectedText()
		if strings.TrimSpace(text) == "" {
			m.LastNotice = "没有选中文本（拖到正文上再松开）"
			return m, nil
		}
		m.LastNotice = fmt.Sprintf("已复制 %d 行（拖选）", strings.Count(text, "\n")+1)
		return m, copyCmd(text)
	}
	return m, nil
}

func absInt(n int) int {
	if n < 0 {
		return -n
	}
	return n
}

// ansiRe 匹配 SGR 颜色/样式序列——抽选中的文本时要去掉，否则复制出去是乱码。
var ansiRe = regexp.MustCompile("\x1b\\[[0-9;]*[a-zA-Z]")

func stripANSI(s string) string { return ansiRe.ReplaceAllString(s, "") }

// selectedText 按拖选的起止坐标从当前帧抽文本（行优先、跨行拼接）。
//
// 列坐标按**字符**近似（宽字符占两列时会有 1 格偏差）——比按显示宽度做
// 全量换算便宜得多，选中文/表格时最多少选半个字。
func (m Model) selectedText() string {
	if m.Frame == nil || len(m.Frame.lines) == 0 {
		return ""
	}
	y1, x1 := m.Sel.sy-m.Frame.streamTop, m.Sel.sx
	y2, x2 := m.Sel.ey-m.Frame.streamTop, m.Sel.ex
	if y1 > y2 || (y1 == y2 && x1 > x2) {
		y1, y2, x1, x2 = y2, y1, x2, x1
	}
	if y1 < 0 {
		y1, x1 = 0, 0
	}
	if y2 >= len(m.Frame.lines) {
		y2 = len(m.Frame.lines) - 1
	}
	// 从输入框/状态行往上拖：起点不在 stream 里，夹到最后一行，别把整段丢空。
	if y1 >= len(m.Frame.lines) {
		y1 = len(m.Frame.lines) - 1
	}
	if y2 < 0 {
		y2 = 0
	}
	var out []string
	for y := y1; y <= y2 && y < len(m.Frame.lines); y++ {
		runes := []rune(stripANSI(m.Frame.lines[y]))
		start, end := 0, len(runes)
		if y == y1 {
			start = x1
		}
		if y == y2 {
			end = x2
		}
		if start < 0 {
			start = 0
		}
		if end > len(runes) {
			end = len(runes)
		}
		if start >= end {
			continue
		}
		out = append(out, strings.TrimRight(string(runes[start:end]), " "))
	}
	return strings.TrimSpace(strings.Join(out, "\n"))
}
