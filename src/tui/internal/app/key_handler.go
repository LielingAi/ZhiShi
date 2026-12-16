package app

import (
	"fmt"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"

	"github.com/lielingai/zhishi/tui/internal/client"
)

func (m Model) handleKey(msg tea.KeyMsg) (Model, tea.Cmd) {
	action := Route(m, msg)
	switch action {
	case ActionInput:
		var cmd tea.Cmd
		// 粘贴突发统计（见 Model.pasteEnter）：只统计普通字符事件，bracketed
		// paste 是原子事件，直接清空计数。
		now := m.nowTime()
		if msg.Paste {
			m.FastChars = 0
			m.LastKeyAt = now
		} else if msg.Type == tea.KeyRunes {
			if !m.LastKeyAt.IsZero() && now.Sub(m.LastKeyAt) < 25*time.Millisecond {
				m.FastChars += len(msg.Runes)
			} else {
				m.FastChars = len(msg.Runes)
			}
			m.LastKeyAt = now
		}
		// textarea 的硬上限是 10000 行：超出部分进 PasteOverflow，发送时拼回。
		// bracketed paste 可以一次切分；无 bracketed paste（conhost）逐键到达，
		// 到了软上限后新输入直接进溢出。
		if msg.Type == tea.KeyRunes && len(msg.Runes) > 0 {
			if msg.Paste && strings.Contains(string(msg.Runes), "\n") {
				head, tail := splitPasteForInput(m.Input.LineCount(), string(msg.Runes))
				if len(tail) > 0 {
					m.PasteOverflow = append(m.PasteOverflow, tail...)
					msg.Runes = []rune(head)
				}
			} else if !msg.Paste && m.Input.LineCount() >= inputLineCap {
				m.PasteOverflow = append(m.PasteOverflow, strings.Split(string(msg.Runes), "\n")...)
				m.Menu = buildSlashMenu(m.Input.Value())
				m.layout()
				return m, nil
			}
		}
		// Windows 剪贴板是 CRLF：bubbles 的清洗器会把 \r 和 \n 各自替换成
		// 换行，粘贴出来每行之间多一个空行。先归一成 LF 再交给 textarea。
		if len(msg.Runes) > 1 {
			msg.Runes = normalizePastedNewlines(msg.Runes)
		}
		m.Input, cmd = m.Input.Update(msg)
		// 候选完全由输入内容派生：每敲一个字符重算一次（模板只有 20 来条，
		// 比"维护一份可见性状态机"便宜得多，也不会出现状态不同步）。
		m.Menu = buildSlashMenu(m.Input.Value())
		atCmd := m.refreshAt()
		m.layout()
		if atCmd != nil {
			return m, tea.Batch(cmd, atCmd)
		}
		return m, cmd

	case ActionMenuUp:
		m.Menu.move(-1)
		return m, nil

	case ActionMenuDown:
		m.Menu.move(1)
		return m, nil

	case ActionMenuAccept:
		m.acceptSlashMenu()
		return m, nil

	case ActionAtUp:
		m.At.move(-1)
		return m, nil

	case ActionAtDown:
		m.At.move(1)
		return m, nil

	case ActionAtAccept:
		m.applyAt()
		return m, nil

	case ActionChoices:
		if len(m.Choices) == 0 {
			return m, noticeCmd("当前没有待答的选择")
		}
		if top, ok := m.TopOverlay(); ok {
			if _, isChoice := top.(*choiceOverlay); isChoice {
				return m, nil
			}
		}
		m.PushOverlay(newChoiceOverlay(m.Choices[0].id))
		return m, nil

	case ActionToggleMouse:
		// 鼠标上报被程序接管时，终端的原生拖选是失效的（拖拽事件被我们吃掉）。
		// 关掉捕获，终端就能选字复制；再按一次恢复滚轮/点块头。
		m.MouseOn = !m.MouseOn
		if m.MouseOn {
			m.LastNotice = "鼠标已接管：滚轮/点块头可用（此时拖选不可用）；Alt+m/F2 交还"
			return m, tea.EnableMouseCellMotion
		}
		m.LastNotice = "鼠标已交还终端：直接拖选复制；Alt+m/F2 恢复滚轮/点块头"
		return m, tea.DisableMouse

	case ActionOverlayKey:
		// 栈顶那一层独占按键；它返回的 Cmd 仍然由 update 执行。
		ov, ok := m.TopOverlay()
		if !ok {
			return m, nil
		}
		return m, ov.Handle(&m, msg)

	case ActionCursorUp, ActionCursorDown:
		n := len(m.VisibleBlocks())
		if n == 0 {
			return m, nil
		}
		if action == ActionCursorUp {
			m.Cursor--
		} else {
			m.Cursor++
		}
		if m.Cursor < 0 {
			m.Cursor = 0
		}
		if m.Cursor >= n {
			m.Cursor = n - 1
		}
		m.CursorTouched = true
		// 光标移出视口时必须跟着滚：屏幕不动的话，往上翻十几下就完全看不到
		// 自己在选哪一块了（"移过去了但屏幕没动"就是这么来的）。
		m.ensureCursorVisible()
		return m, nil

	case ActionToggleExpand:
		return m, m.toggleTargetBlock()

	case ActionCopy:
		return m, m.copyTargetBlock()

	case ActionOpenExternal:
		b, ok := m.targetBlock()
		if !ok {
			return m, noticeCmd("没有选中的块")
		}
		if strings.TrimSpace(b.Body) == "" {
			return m, noticeCmd("这个块没有正文")
		}
		return m, writeTempCmd(blockFileName(b), b.Body)

	case ActionFilterFailed:
		m.toggleFailedFilter()
		return m, nil

	case ActionCommandPalette:
		m.PushOverlay(newPaletteOverlay())
		return m, nil

	case ActionActionLayer:
		m.PushOverlay(newNoticeOverlay("动作层", "M2a 空壳：动作层尚未接入。Esc 关闭。"))
		return m, nil

	case ActionHelp:
		m.PushOverlay(&helpOverlay{})
		return m, nil

	case ActionSession:
		m.PushOverlay(newSessionOverlay(&m))
		return m, nil

	case ActionQueue:
		m.PushOverlay(newQueueOverlay())
		return m, nil

	case ActionSearch:
		m.PushOverlay(newSearchOverlay())
		return m, nil

	case ActionDropImage:
		if len(m.PendingImages) == 0 {
			return m, noticeCmd("没有待发送的附图")
		}
		last := m.PendingImages[len(m.PendingImages)-1]
		m.PendingImages = m.PendingImages[:len(m.PendingImages)-1]
		m.LastNotice = fmt.Sprintf("已移除附图 %s（剩 %d 张）", last.Name, len(m.PendingImages))
		return m, nil

	case ActionImage:
		m.PushOverlay(newPromptOverlay("附加图片", "图片路径（可把文件拖进终端，或粘贴路径）",
			func(m *Model, path string) tea.Cmd {
				return loadImageCmd(path)
			}))
		return m, nil

	case ActionAutoRun:
		ov := newAutoRunOverlay()
		m.PushOverlay(ov)
		return m, loadAutoRunCmd(m.Ctx, m.Admin, m.AutoRun)

	case ActionEnvOverlay:
		return m, m.openEnvOverlay()

	case ActionLineOverlay:
		return m, m.openLineOverlay()

	case ActionTaskOverlay:
		return m, m.openTaskOverlay()

	case ActionArchiveOverlay:
		return m, m.openArchiveOverlay()

	case ActionHistoryOverlay:
		return m, m.openHistoryOverlay()

	case ActionTabComplete:
		// 斜杠候选在场时 Tab = 接受（路由已先行拦截）；否则仍是桩：
		// 普通补全要接 sidecar 的补全源。
		if m.MenuRows() > 0 {
			m.acceptSlashMenu()
			return m, nil
		}
		return m, noticeCmd("补全（Tab）在 M1 未实现")

	case ActionCloseOverlay:
		// Esc 的优先级：先收候选，再退覆盖层。两层一起关会让人少一次撤销。
		if _, overlayOpen := m.TopOverlay(); m.Menu != nil && !overlayOpen {
			m.Menu = nil
			m.layout()
			return m, nil
		}
		m.PopOverlay()
		return m, nil

	case ActionSend:
		// 老 conhost 的粘贴是逐字符+回车注入：紧跟大量字符的 Enter 要当换行，
		// 否则粘贴会被从中间截断发送（空行尤其明显）。
		if m.pasteEnter() {
			if m.Input.LineCount() >= inputLineCap {
				m.PasteOverflow = append(m.PasteOverflow, "")
			} else {
				m.Input.InsertString("\n")
			}
			m.LastKeyAt = m.nowTime()
			m.layout()
			return m, nil
		}
		// @ 候选在场时 Enter = 接受补全，不发送（和斜杠菜单同一套手感）。
		if m.AtRows() > 0 {
			m.applyAt()
			return m, nil
		}
		text := strings.TrimSpace(m.composeInput())
		// 只有图片没有文字也是合法消息（服务端允许）。
		if text == "" && len(m.PendingImages) == 0 {
			return m, nil
		}
		// 候选在场且没完全敲成选中项 → Enter 先补全（/mod → /model ），
		// 再按一次才执行。完全一致时直接执行，免得单命令（/status）要多按一下。
		if it, ok := m.Menu.selected(); ok && m.MenuRows() > 0 {
			if strings.TrimSpace(it.Insert) != text {
				m.acceptSlashMenu()
				return m, nil
			}
		}
		m.Input.Reset()
		m.Menu = nil
		m.PasteOverflow = nil
		m.FastChars = 0
		m.LastKeyAt = time.Time{}
		m.layout()
		m.ScrollLines = 0 // 自己发的消息一定要看得到
		// 以 / 开头 = 本地命令或 CLI 子命令（见 slash.go）；否则是会话消息。
		if args, isSlash := parseSlash(text); isSlash {
			return m, m.startSlash(args)
		}
		// 本地先回显一条用户消息：流里只有助手输出，不回显的话自己发了什么
		// 在画面上完全消失（对照 Warp / Claude Code 的对话结构）。
		images := m.PendingImages
		echo := text
		if len(images) > 0 {
			names := make([]string, 0, len(images))
			for _, img := range images {
				names = append(names, "["+img.Name+"]")
			}
			echo = strings.TrimSpace(echo + "  " + strings.Join(names, " "))
		}
		m.addLocalUserEcho(echo)
		m.clearPendingImages()
		return m, sendCmd(m.Ctx, m.Client, text, client.SendOptions{
			SessionID:      m.SessionID,
			PermissionMode: m.PermissionMode,
			Refs:           m.extractRefs(text),
			Images:         images,
		})

	case ActionNewline:
		m.Input.InsertString("\n")
		m.layout()
		return m, nil

	case ActionScrollLineUp:
		// 键盘方向键一次一行；滚轮（走鼠标事件）才用 mouseScroll 步长。
		m.scrollBy(1)
		return m, nil

	case ActionScrollLineDown:
		m.scrollBy(-1)
		return m, nil

	case ActionScrollPageUp:
		m.scrollBy(m.StreamHeight() - pageScroll)
		return m, nil

	case ActionScrollPageDown:
		m.scrollBy(-(m.StreamHeight() - pageScroll))
		return m, nil

	case ActionScrollBottom:
		m.ScrollLines = 0
		return m, nil

	case ActionQuitOrInterrupt:
		// 跑着就中断；空转时两次 Ctrl+C 退出（第一次只是示警）——
		// 单次 Ctrl+C 立刻退出会让人把"想中断 turn"和"想退出"混在一起。
		if m.Running() {
			// 中断本身就是一次完整动作，不顺手武装退出：否则"中断后想继续
			// 观察"会被下一次误按直接杀掉。
			return m, stopCmd(m.Ctx, m.Client, m.SessionID)
		}
		if m.QuitArmed {
			m.Quit = true
			return m, tea.Quit
		}
		m.QuitArmed = true
		m.LastNotice = "再按一次 Ctrl+C 退出"
		return m, nil
	}
	return m, nil
}
