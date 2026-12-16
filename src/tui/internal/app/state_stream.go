package app

import (
	"time"

	"github.com/lielingai/zhishi/tui/internal/store"
)

// streamState 是消息流 / 滚动子状态（TUI 子状态化第一刀）。
// 作为 Model 的匿名嵌入字段：m.Store / m.Cursor / m.ScrollLines 等访问保持不变。
type streamState struct {
	Store  store.Store
	Cursor int
	// PendingUserEcho 记录"已本地回显、还没被权威回放确认"的用户消息
	// （本地块 ID → 正文）。回放送来同一条时删掉本地块，避免出现两次。
	PendingUserEcho map[string]string
	// CursorTouched 表示用户显式移动过块光标（Alt+j/k 或鼠标点块）。
	// 没动过时，块级操作（Alt+r/y/o）落在**最新一块**上——见 expandTarget。
	CursorTouched bool
	OnlyFailed    bool
	// 滚动：从底部往上滚过的行数（0 = 贴底，跟随新内容）。
	ScrollLines int
	// 流式块的合成 ID 序号。sidecar 的增量事件（message-chunk /
	// thinking-chunk）不带消息 id，只能由前端给"这一段"编号；换段靠
	// message-complete 收尾。
	StreamSeq int
	// NoteSeq 给提示块编号（错误/中断/桩提示）。
	NoteSeq int
	// 工具开始时刻：tool-result-complete 只给终态，duration 只能前端自己量。
	ToolStarted map[string]time.Time
}
