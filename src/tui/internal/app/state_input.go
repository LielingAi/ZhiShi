package app

import (
	"time"

	"github.com/charmbracelet/bubbles/textarea"

	"github.com/lielingai/zhishi/tui/internal/client"
)

// inputState 是输入框 / 补全 / 权限模式子状态（TUI 子状态化第二刀）。
type inputState struct {
	Input textarea.Model
	// Menu 是输入 `/` 时的命令候选（nil = 不显示）。只由输入内容派生，
	// 不持久：Tab/Enter 接受后立刻清空。
	Menu *slashMenu
	// PendingImages 是下一次发送附带在 images 里的图片（Alt+i 添加，发送后清空）。
	PendingImages []client.ChatImage
	// PermissionMode 是发送时带的权限模式：auto（默认，越界要审批）|
	// fullAgency（后台全自主）。在会话操作面板里切换。
	PermissionMode string
	// At 是输入 `@` 时的文件补全候选；AtFiles 是一整个会话共用的文件表。
	At        *atMenu
	AtFiles   []client.WorkspaceFile
	AtLoaded  bool
	AtLoading bool
	// 粘贴突发检测：老 conhost 没有 bracketed paste，粘贴会被拆成逐字符 +
	// 回车注入。用「短间隔内到达大量字符」把随后的 Enter 判成换行，而不是发送。
	LastKeyAt time.Time
	FastChars int
	// PasteOverflow 是超出输入框容量的粘贴内容（textarea 包内部硬上限
	// 10000 行）。输入框继续可编辑，溢出行原样保存，发送时拼在正文后面。
	PasteOverflow []string
}
