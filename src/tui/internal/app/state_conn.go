package app

import (
	"github.com/lielingai/zhishi/tui/internal/client"
)

// connState 是连接 / 会话身份子状态（TUI 子状态化第一刀）。
// 作为 Model 的匿名嵌入字段：m.Server / m.SessionID / m.SubGen 等访问保持不变。
type connState struct {
	Server    string
	Client    *client.Client
	Sub       *client.Subscription
	Connected bool
	StreamErr string
	SessionID string
	// SessionTitle 是 sidecar 自动生成的标题（chat:session-title-changed）。
	SessionTitle string
	// Mission 是当前线的任务形态标签（chat:mission-changed 的 label）。
	Mission string
	// Bg 记录在跑的后台进程（tag → pid），chat:bg-started/finished 维护。
	Bg         map[string]int
	SessionSt  string
	LastErr    string
	LastNotice string
	// SubGen 是订阅代次。重连时旧通道的收尾消息会晚一步到，靠代次把它丢掉，
	// 免得把新订阅刚建立的 Connected 又改回 false。
	SubGen int
}
