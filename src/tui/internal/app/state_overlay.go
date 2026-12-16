package app

// overlayState 是覆盖层栈与待答请求子状态（TUI 子状态化第二刀）。
type overlayState struct {
	// Overlays 是覆盖层栈（栈顶独占按键，Esc 逐层退）。
	Overlays []Overlay
	// Choices 是待答的决策/越界请求（服务端 pending 的本地镜像，按 id 去重）。
	Choices []*choiceRequest
}
