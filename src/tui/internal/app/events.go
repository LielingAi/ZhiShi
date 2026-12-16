package app

import (
	"fmt"
	"strconv"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"

	"github.com/lielingai/zhishi/tui/internal/protocol"
	"github.com/lielingai/zhishi/tui/internal/store"
)

// handleWire 把 wire 结果落成一个只读回看覆盖层（压在历史列表之上）。
func (m Model) handleWire(msg wireMsg) (Model, tea.Cmd) {
	hist, opened := lastOverlayOf[*historyOverlay](&m)
	if msg.err != nil {
		if opened {
			hist.note = "加载失败：" + msg.err.Error()
		}
		m.LastErr = "回看加载失败：" + msg.err.Error()
		return m, nil
	}
	msgs := msg.page.messages
	total := msg.page.total
	if total < len(msgs) {
		total = len(msgs)
	}
	kept := msgs
	if len(kept) > wireWindow {
		kept = kept[len(kept)-wireWindow:]
	}
	if opened {
		hist.note = ""
	}
	m.PushOverlay(newReplayOverlay(msg.title, msg.lineID, replayWire(kept), replayNote(total, len(kept))))
	return m, nil
}

// handleKey 按 Route 的三段式结果分派。除 ActionInput 外都不碰输入框。

// ── 事件归约 ────────────────────────────────────────────────────────────
// applyEvent 是纯函数式的：只改 Model，不发 IO。

func (m *Model) applyEvent(ev protocol.Event) {
	switch ev.Kind {
	case protocol.KindInit:
		if ev.SessionState != "" {
			m.SessionSt = ev.SessionState
		}
		if ev.SessionID != "" {
			m.SessionID = ev.SessionID
		}
		// agentDir 是本会话的工作目录，管理面 environment/select 的 workspace
		// 只能从这里来——TUI 没有第二个来源。
		if ev.AgentDir != "" {
			m.Workspace = ev.AgentDir
		}
		if ev.EnvID != "" {
			m.EnvironmentID = ev.EnvID
		}

	case protocol.KindStatus:
		if ev.SessionState != "" {
			m.SessionSt = ev.SessionState
		}
		// chat:status 只是本线的状态播报，不能拿它改「当前订阅线」。别的线(或旧线)
		// 的残留状态若带了自己的 sessionId，一旦覆盖 m.SessionID，后续 /chat/send
		// 就会发回旧线(实机：切 local 后 envId 仍 none)。只在尚未接线或同一线时采纳。
		if ev.SessionID != "" && (m.SessionID == "" || m.SessionID == ev.SessionID) {
			m.SessionID = ev.SessionID
		}

	case protocol.KindMessageReplay:
		m.applySnapshot(ev.Snapshot)

	case protocol.KindMessageChunk:
		m.appendAssistant(ev.Text)

	case protocol.KindMessageComplete:
		m.finalizeAssistant()
		if ev.Model != "" {
			m.ModelID = ev.Model
		}
		m.TurnDuration = time.Duration(ev.DurationMS) * time.Millisecond
		// usage 是**每次调用**的量（不是累计），所以累加得到整条会话的消耗。
		m.UsageTokens += ev.InputTokens + ev.OutputTokens
		m.SessionSt = "idle"

	case protocol.KindMessageError:
		m.finalizeAssistant()
		m.addNotice(store.KindError, "error", ev.Text)
		m.SessionSt = "idle"

	case protocol.KindMessageStopped:
		m.finalizeAssistant()
		m.addNotice(store.KindNotice, "stop", "已中断（Esc / Ctrl+C）")
		m.SessionSt = "idle"

	case protocol.KindThinkingStart:
		m.ensureLive(store.Block{ID: m.thinkingID(), Kind: store.KindThinking})

	case protocol.KindThinkingChunk:
		id := m.thinkingID()
		m.ensureLive(store.Block{ID: id, Kind: store.KindThinking})
		m.Store.Mutate(id, func(b *store.Block) bool {
			b.Body += ev.Delta
			b.Live = true
			return true
		})

	case protocol.KindThinkingDone:
		id := m.thinkingID()
		m.Store.Mutate(id, func(b *store.Block) bool {
			b.Live = false
			return true
		})

	case protocol.KindToolUseStart:
		// 关键：调用工具前必须把当前助手气泡"封段"。
		// 一个 turn 里 sidecar 只在最后发 message-complete，中间调工具时没有
		// 分界；不主动换段的话，工具之后的总结会被追加进**工具之前**那条块里，
		// 屏幕上就是"工具输出在最下面，总结跑到上面去了"。
		m.rotAssistantSegment()
		id := "tool:" + ev.ToolID
		m.ToolStarted[ev.ToolID] = time.Now()
		title := ev.ToolName
		if title == "" {
			title = "tool"
		}
		m.ensureLive(store.Block{ID: id, Kind: store.KindTool, Title: title})
		m.SessionSt = "running"

	case protocol.KindToolResult:
		m.finishTool(ev)

	case protocol.KindContextUsage:
		m.ContextUsed = ev.ContextUsed
		m.ContextWindow = ev.ContextWindow

	case protocol.KindSystemInit:
		if ev.SessionID != "" {
			m.SessionID = ev.SessionID
		}

	case protocol.KindQueueAdded:
		// 按 queueId 去重：重连时 sidecar 会把在途队列逐条重放一遍，
		// 盲自增会让"队列 N"越连越大。
		m.queueAdd(ev.QueueID, queuePreview(ev.Text), ev.Status)
		m.addNotice(store.KindNotice, "queue", "消息已排队")

	case protocol.KindQueueCancelled:
		m.queueRemove(ev.QueueID)

	case protocol.KindSubagentStart:
		if ev.TaskID != "" {
			m.Subagents[ev.TaskID] = struct{}{}
		}

	case protocol.KindSubagentDone:
		delete(m.Subagents, ev.TaskID)

	case protocol.KindSteeringAdded:
		// busy 时发消息 = 纠偏（注入运行中的 loop），不是 FIFO 排队。
		m.queueAdd(ev.QueueID, queuePreview(ev.Text), "steering")
		m.LastNotice = "已注入纠偏队列，模型会在本轮之后接住"
		m.SessionSt = "running"

	case protocol.KindSteeringCancelled:
		m.queueRemove(ev.QueueID)

	case protocol.KindBgStarted:
		if m.Bg == nil {
			m.Bg = make(map[string]int)
		}
		m.Bg[ev.Tag] = ev.PID
		m.LastNotice = "后台任务已启动：" + bgLabel(ev)
		m.addNotice(store.KindNotice, "bg", m.LastNotice)

	case protocol.KindBgFinished:
		delete(m.Bg, ev.Tag)
		m.LastNotice = "后台任务结束：" + bgLabel(ev) + " → " + ev.Status
		m.addNotice(store.KindNotice, "bg", m.LastNotice)

	case protocol.KindAutoRunStarted, protocol.KindAutoRunPhase,
		protocol.KindAutoRunTurn, protocol.KindAutoRunCompleted:
		m.applyAutoRunEvent(ev)

	case protocol.KindSessionTitle:
		if ev.Title != "" {
			m.SessionTitle = ev.Title
		}

	case protocol.KindMission:
		m.Mission = ev.Text

	case protocol.KindDecision, protocol.KindDecisionDone,
		protocol.KindBoundaryAsk, protocol.KindBoundaryExpired:
		// 「让人选择」：登记 pending，面板由 EventMsg 那次统一弹（见 autoOpenChoice）。
		m.applyChoiceEvent(ev)
	}
}

// applySnapshot 把重放/live 的 wire 消息落成块。
func (m *Model) applySnapshot(s *protocol.Snapshot) {
	// 权威回放到了用户的同一条消息：删掉发送时的本地回显，避免出现两次。
	if s != nil && s.Role == "user" {
		for id, body := range m.PendingUserEcho {
			if body == s.Content {
				m.Store.Delete(id)
				delete(m.PendingUserEcho, id)
				break
			}
		}
	}
	applyWireMessage(&m.Store, s)
}

// applyWireMessage 把一条 wire 消息折成 Block 写进 dst。
//
// live 重放与只读回看共用这一份实现（`/chat/stream` 的冷历史与
// `/api/loop-session/messages?format=wire` 的形状逐字段对齐），所以抽成
// 接受 *store.Store 的自由函数——回看要灌进自己的 Store，不能碰 m.Store。
func applyWireMessage(dst *store.Store, s *protocol.Snapshot) {
	if s == nil {
		return
	}
	// 只调工具、没说话的助手消息 content 为空：回放时会长出一个空块头
	// （"✻ zhishi" 下面什么都没有）。这类消息不画。
	// 工具消息例外：它靠 Name / OK 表达信息，正文本来就可能是空的。
	if strings.TrimSpace(s.Content) == "" && s.Role != "tool" {
		return
	}
	b := store.Block{
		ID:      "msg:" + s.ID,
		Version: 1,
		Body:    s.Content,
	}
	switch s.Role {
	case "user":
		b.Kind = store.KindUser
	case "tool":
		b.Kind = store.KindTool
		b.Title = s.Name
		if b.Title == "" {
			b.Title = "tool"
		}
		// wire 只给 ok(bool)，没有退出码——只有成功/失败二态。
		if s.OK != nil && !*s.OK {
			b.Failed = true
		}
	case "assistant":
		b.Kind = store.KindAssistant
	default:
		b.Kind = store.KindAssistant
		b.Title = s.Role
	}
	if s.Kind == "decision" {
		b.Title = "decision"
		if s.Choice != "" {
			b.Body = strings.TrimSpace(b.Body + "\n→ " + s.Choice)
		}
	}
	dst.Upsert(b)
}

func (m *Model) appendAssistant(delta string) {
	if delta == "" {
		return
	}
	id := m.assistantID()
	if _, ok := m.Store.Get(id); !ok && strings.TrimSpace(delta) == "" {
		// 只有空白的分段不要长出一个空块头（"✻ zhishi" 下面什么都没有）。
		// 块已经存在时照常追加——段间空行在 markdown 里是有意义的。
		return
	}
	m.ensureLive(store.Block{ID: id, Kind: store.KindAssistant})
	m.Store.Mutate(id, func(b *store.Block) bool {
		b.Body += delta
		b.Live = true
		return true
	})
	m.SessionSt = "running"
}

func (m *Model) finalizeAssistant() {
	id := m.assistantID()
	b, ok := m.Store.Get(id)
	if !ok {
		return
	}
	if b.Live {
		m.Store.Mutate(id, func(b *store.Block) bool {
			b.Live = false
			return true
		})
	}
	// 换段：下一段增量是新的气泡。
	m.StreamSeq++
}

func (m *Model) finishTool(ev protocol.Event) {
	id := "tool:" + ev.ToolUseID
	if _, ok := m.Store.Get(id); !ok {
		// 没有对应的 tool-use-start（重连后只补了结果）：补一个块，
		// 不要把结果丢掉。
		m.Store.Upsert(store.Block{ID: id, Kind: store.KindTool, Version: 1, Title: "tool"})
	}
	start := m.ToolStarted[ev.ToolUseID]
	delete(m.ToolStarted, ev.ToolUseID)
	m.Store.Mutate(id, func(b *store.Block) bool {
		b.Body = ev.ToolOutput
		b.Live = false
		// SSE 只给 isError 布尔值（sse-adapter 的 1.2.8 H2 注释），没有结构化
		// 退出码。但 env_exec 的正文首行固定是 `exit=N`——非 0 就是失败，
		// 不标出来的话 `exit=1`/`exit=123` 的块挂着绿勾，很容易看漏。
		b.Failed = ev.IsError || toolExitFailed(ev.ToolOutput)
		if !start.IsZero() {
			b.Duration = time.Since(start)
		}
		return true
	})
}

// toolExitFailed 从工具正文首行解析 `exit=N`，非 0 视为失败。
//
// 只认首行：env_exec 的格式是 formatEnvExecResult 钉死的（tools.ts），
// 后面 stdout 里出现的 "exit=" 不算。
func toolExitFailed(output string) bool {
	line, _, _ := strings.Cut(output, "\n")
	line = strings.TrimSpace(line)
	if !strings.HasPrefix(line, "exit=") {
		return false
	}
	n, err := strconv.Atoi(strings.TrimSpace(strings.TrimPrefix(line, "exit=")))
	return err == nil && n != 0
}

// ensureLive 幂等地保证块存在并处于 live 态。
func (m *Model) ensureLive(b store.Block) {
	if _, ok := m.Store.Get(b.ID); ok {
		m.Store.Mutate(b.ID, func(cur *store.Block) bool {
			if cur.Live {
				return false
			}
			cur.Live = true
			return true
		})
		return
	}
	b.Version = 1
	b.Live = true
	m.Store.Upsert(b)
}

func (m *Model) addNotice(kind store.Kind, title, body string) {
	if strings.TrimSpace(body) == "" {
		return
	}
	m.NoteSeq++
	m.Store.Upsert(store.Block{
		ID:   fmt.Sprintf("note:%d", m.NoteSeq),
		Kind: kind,
		// 提示块不参与流式，版本恒 1。
		Version: 1,
		Title:   title,
		Body:    body,
	})
}

func (m Model) assistantID() string { return fmt.Sprintf("live:assistant:%d", m.StreamSeq) }
func (m Model) thinkingID() string  { return fmt.Sprintf("live:thinking:%d", m.StreamSeq) }

// ── 折叠 / 过滤 / 滚动（状态变更的单一入口）────────────────────────────


// 这个在工具调用前触发（turn 中间）。段号没变时 appendAssistant 会把新正文
// 追加进旧块——工具前后的文字就会粘在同一块里，顺序错乱。
func (m *Model) rotAssistantSegment() {
	id := m.assistantID()
	b, ok := m.Store.Get(id)
	if !ok {
		return
	}
	if b.Live {
		m.Store.Mutate(id, func(cur *store.Block) bool {
			cur.Live = false
			return true
		})
	}
	m.StreamSeq++
}

// addLocalUserEcho 在发送时立刻画出一条 "› you"。
//
// 权威数据里也有这条消息（wire 的 role=user），但那是重放/重连时才到；不发
// 本地回显的话，用户发完话屏幕上什么都不留，只有一个输入框清空。
func (m *Model) addLocalUserEcho(text string) {
	m.NoteSeq++
	id := fmt.Sprintf("local:user:%d", m.NoteSeq)
	m.Store.Upsert(store.Block{ID: id, Kind: store.KindUser, Version: 1, Body: text})
	if m.PendingUserEcho == nil {
		m.PendingUserEcho = make(map[string]string)
	}
	m.PendingUserEcho[id] = text
	m.ScrollLines = 0
}

// targetBlock 决定块级操作（Alt+r/y/o）作用在哪一块。
//
// 光标没被显式移动过时，作用于**最新一块**——用户刚看完输出，按 Alt+r 想展开的
// 就是它。此前默认 Cursor=0（第一块），按下去改的是屏幕顶上那条消息，看起来
// 就是"展开不了"（而且光标在画面上没有标记，无从判断）。
// toggleTargetBlock 展开/折叠当前块——Alt+r 与动作中心共用这一份逻辑。
