package app

import (
	"time"

	"github.com/lielingai/zhishi/tui/internal/client"
	"github.com/lielingai/zhishi/tui/internal/protocol"
)

// statusState 是状态行 / 运行态子状态（TUI 子状态化第二刀）。
type statusState struct {
	// 会话附加信息（状态行用）
	ModelID       string
	ContextUsed   int
	ContextWindow int
	TurnDuration  time.Duration
	EventCounts   map[protocol.Kind]int

	// 状态行数据源
	UsageTokens int                 // message-complete 的 usage 累计（in+out）
	TaskStarted time.Time           // 当前 turn 的起点
	Now         time.Time           // 由 tea.Tick 每秒推进；View 用它算时长
	Ticking     bool                // 是否已有在途的 tick 定时器（避免叠加）
	Queued      []QueueItem         // 队列项 id 集合（按 id 去重，重放不重复计数）
	Subagents   map[string]struct{} // 在跑的子任务 id 集合
	// AutoRun 是当前/最近的自动循环状态（由 auto-run:* 事件维护，不轮询）。
	AutoRun *client.AutoRunInfo
}
