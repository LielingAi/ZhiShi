package app

import (
	"fmt"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"

	"github.com/lielingai/zhishi/tui/internal/render"
	"github.com/lielingai/zhishi/tui/internal/store"
)

// toggleExpand 切换一个块的折叠态。返回 false 表示块不存在。
// ensureCursorVisible 把视口滚到光标块可见的位置。
//
// 坐标口径：ScrollLines = 从底部往上跳过的行数；块占据的距离区间是
// [below, below+h)（below = 该块之后所有块的高度和）。窗口是
// [ScrollLines, ScrollLines+view)。
func (m *Model) ensureCursorVisible() {
	vb := m.VisibleBlocks()
	if len(vb) == 0 {
		return
	}
	cur := m.effectiveCursor()
	if cur < 0 || cur >= len(vb) {
		return
	}
	width := m.VisibleWidth()
	view := m.StreamHeight()
	below := 0
	for i := cur + 1; i < len(vb); i++ {
		below += m.Cache.Height(vb[i], width)
	}
	h := m.Cache.Height(vb[cur], width)

	const context = 2 // 块上下各留一点上下文，别贴着窗口边缘
	switch {
	case below+h > m.ScrollLines+view:
		// 块在窗口上方（更靠历史）→ 滚上去，让块顶落在窗口内。
		m.ScrollLines = below + h - view + context
	case below < m.ScrollLines:
		// 块在窗口下方（更新）→ 滚回底部方向。
		m.ScrollLines = below - context
	}
	if m.ScrollLines < 0 {
		m.ScrollLines = 0
	}
}

// rotAssistantSegment 封掉当前助手气泡，让下一段增量长成新块。
//
// 与 finalizeAssistant 的区别：那个由 message-complete 触发（turn 结束），
func (m *Model) toggleTargetBlock() tea.Cmd {
	b, ok := m.targetBlock()
	if !ok {
		return noticeCmd("还没有可折叠的块")
	}
	if !render.FoldsByDefault(b.Kind) {
		// 助手正文/用户消息完整显示，不参与折叠（见 render.FoldsByDefault）。
		return noticeCmd(fmt.Sprintf("「%s」是正文，完整显示，不需要折叠", blockLabel(b)))
	}
	lines := bodyLineCount(b.Body)
	if render.FoldedBodyLines(b.Kind, lines) >= lines {
		// 折叠前后一模一样——必须给一句话，否则用户只会以为按键坏了。
		return noticeCmd(fmt.Sprintf("「%s」只有 %d 行，无需折叠", blockLabel(b), lines))
	}
	m.toggleExpand(b.ID)
	state := "已展开"
	if cur, ok := m.Store.Get(b.ID); ok && !cur.Expanded {
		state = "已折叠"
	}
	m.LastNotice = fmt.Sprintf("%s「%s」（%d 行）", state, blockLabel(b), lines)
	return nil
}

// copyTargetBlock 复制当前块正文——Alt+y 与动作中心共用。
func (m *Model) copyTargetBlock() tea.Cmd {
	b, ok := m.targetBlock()
	if !ok {
		return noticeCmd("没有选中的块")
	}
	return copyCmd(b.Body)
}

func (m Model) targetBlock() (store.Block, bool) {
	vb := m.VisibleBlocks()
	if len(vb) == 0 {
		return store.Block{}, false
	}
	return vb[m.effectiveCursor()], true
}

// splitPasteForInput 按 textarea 软上限切分粘贴文本：head 进输入框，
// tail 进 PasteOverflow（发送时拼回）。currentLines 是输入框当前行数。
func splitPasteForInput(currentLines int, text string) (head string, tail []string) {
	lines := strings.Split(text, "\n")
	room := inputLineCap - currentLines
	if room < 0 {
		room = 0
	}
	if len(lines) <= room {
		return text, nil
	}
	return strings.Join(lines[:room], "\n"), lines[room:]
}

// normalizePastedNewlines 把 CRLF / 孤立 CR 归一成 LF。
// bubbles 的清洗器会把 \r 和 \n 各自替换成一次换行——Windows 剪贴板的
// CRLF 于是变成两个换行（粘贴多行时每行之间多一个空行）。
func normalizePastedNewlines(runes []rune) []rune {
	out := make([]rune, 0, len(runes))
	for i := 0; i < len(runes); i++ {
		if runes[i] == '\r' {
			if i+1 < len(runes) && runes[i+1] == '\n' {
				continue // CRLF 的 CR 丢掉，保留后面的 LF
			}
			out = append(out, '\n')
			continue
		}
		out = append(out, runes[i])
	}
	return out
}

// bodyLineCount 数正文行数（与渲染口径一致：去掉尾部空行后按 \n 切）。
func bodyLineCount(body string) int {
	trimmed := strings.TrimRight(body, "\n")
	if trimmed == "" {
		return 0
	}
	return strings.Count(trimmed, "\n") + 1
}

func (m *Model) toggleExpand(id string) bool {
	if _, ok := m.Store.Get(id); !ok {
		return false
	}
	// Expanded 变了要 bump Version：渲染缓存以 version 为唯一脏标记，
	// 不递增就会命中折叠态的旧输出（"展开按了没反应"）。
	m.Store.Mutate(id, func(b *store.Block) bool {
		b.Expanded = !b.Expanded
		return true
	})
	return true
}

func (m *Model) toggleFailedFilter() {
	m.OnlyFailed = !m.OnlyFailed
	m.Cursor = 0
	m.ScrollLines = 0
	if m.OnlyFailed {
		m.LastNotice = "只看失败块（Alt+f 再按一次还原）"
	} else {
		m.LastNotice = "已还原全部块"
	}
}

// scrollBy 改变滚动位置并钳进真实范围。
func (m *Model) scrollBy(lines int) {
	m.ScrollLines += lines
	m.clampScroll()
}

// clampScroll 把 ScrollLines 钳进 [0, maxScroll]。
//
// 之前的实现只在"上一帧滚到过顶"时才知道 maxScroll（Frame.maxScroll），
// 内容不足一屏时永远算不出上界 —— 按一下 ↑ 就把底部几行切掉、再按 ↓ 又回来，
// 看起来像"显示异常"。现在直接按块高度求和算真实总高（高度有缓存，O(块数)
// 的 map 查询），任何内容长度都能立刻夹住。
func (m *Model) clampScroll() {
	if m.ScrollLines < 0 {
		m.ScrollLines = 0
	}
	max := m.maxScrollLines()
	if m.ScrollLines > max {
		m.ScrollLines = max
	}
}

// maxScrollLines 是"还能往上滚多少行"，按当前可见块的总高度算。
func (m Model) maxScrollLines() int {
	blocks := m.VisibleBlocks()
	if len(blocks) == 0 {
		return 0
	}
	width := m.VisibleWidth()
	total := 0
	for _, b := range blocks {
		total += m.Cache.Height(b, width)
	}
	max := total - m.StreamHeight()
	if max < 0 {
		return 0
	}
	return max
}

// indexOfVisible 返回块在"当前可见列表"里的下标（找不到 -1）。
func (m Model) indexOfVisible(id string) int {
	for i, b := range m.VisibleBlocks() {
		if b.ID == id {
			return i
		}
	}
	return -1
}

// ensureTick 在 turn 开跑时挂上秒表（幂等：已有在途 tick 就不重复挂）。
func (m *Model) ensureTick() tea.Cmd {
	if m.Now.IsZero() {
		m.Now = time.Now()
	}
	if m.Ticking {
		return nil
	}
	m.Ticking = true
	return tickCmd()
}

// clearTranscript 只清当前窗口的可视块，不动会话、上下文和事件序号。
// 序号必须保留：在途 SSE 事件/命令回执仍可能落到清屏前的块 id 上。
func (m *Model) clearTranscript() {
	m.Store.Reset()
	m.PendingUserEcho = make(map[string]string)
	m.Cursor = 0
	m.ScrollLines = 0
	m.LastErr = ""
}

// afterLineSwitch 是"线换了"之后的统一善后。
//
// 旧块表必须整份作废：新线的冷历史重放复用同一批 msg:<seq> id，而 Store
// 的 Upsert 按 (id, version) 拒旧——不清理就会留下旧线的正文，看起来像
// "切了环境但内容没变"。
func (m *Model) afterLineSwitch(notice string) tea.Cmd {
	m.Store.Reset()
	m.PendingUserEcho = make(map[string]string)
	m.Cursor = 0
	m.ScrollLines = 0
	m.StreamSeq = 0
	m.NoteSeq = 0
	m.TurnDuration = 0
	m.ContextUsed = 0
	m.ContextWindow = 0
	m.ToolStarted = make(map[string]time.Time)
	m.LastErr = ""
	m.LastNotice = notice
	return m.reconnect()
}

// ── 布局 ────────────────────────────────────────────────────────────────

// layout 按当前终端尺寸重算输入框行数。
//
// stream 的高度是纯派生的（Model.StreamHeight），不需要在这里缓存——虚拟滚动
// 每帧只按它切窗口，没有"viewport 内容"要提前拼好。
func (m *Model) layout() {
	if m.Width <= 0 || m.Height <= 0 {
		return
	}
	// 输入框装在圆角板里：内容宽度 = 总宽 - 左边距 1 - 边框 2 - 内边距 2。
	inner := m.contentWidth() - 4
	if inner < 8 {
		inner = 8
	}
	m.Input.SetWidth(inner)
	m.Input.SetHeight(m.InputLines())
	if n := len(m.VisibleBlocks()); m.Cursor >= n {
		m.Cursor = n - 1
	}
	if m.Cursor < 0 {
		m.Cursor = 0
	}
}
