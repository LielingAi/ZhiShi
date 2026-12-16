package app

import (
	"fmt"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"

	"github.com/lielingai/zhishi/tui/internal/client"
	"github.com/lielingai/zhishi/tui/internal/protocol"
	"github.com/lielingai/zhishi/tui/internal/store"
)

// mouseScroll / pageScroll 是滚动的步长。
const (
	mouseScroll = 3
	pageScroll  = 2 // 页滚时留两行重叠，方便接着读
)

// errNoAdmin 是"没有管理面客户端"的统一报错（离线启动/测试构造时会出现）。
var errNoAdmin = fmt.Errorf("没有可用的管理面客户端")

// ── 消息 ────────────────────────────────────────────────────────────────
// 消息只携带数据，不带可执行逻辑：Cmd 回来以后 Update 仍然是一次纯归约。

type (
	// EventMsg 是取回的一帧 SSE 事件。
	//
	// 导出是因为非 TTY 探针（cmd/zhishi-tui --probe）要复用同一个归约器：
	// 探针不跑 bubbletea 循环，只把事件喂进 Update，保证"验证过的路径"就是
	// 真实前端跑的那条。
	EventMsg struct {
		Event protocol.Event
		// Gen 是产生这帧的订阅代次。换线/换环境/重置后 SubGen++，旧订阅残留的
		// 帧因 Gen 不匹配被丢弃，不能再写进新会话的块表。
		Gen int
	}
	// streamEndMsg 是 SSE 通道结束（正常关闭或异常）。gen 用来丢弃过期订阅
	// 的收尾消息——重连后旧通道关闭会晚一步到达。
	streamEndMsg struct {
		err error
		gen int
	}
	// subscribedMsg 是订阅建立结果。
	subscribedMsg struct {
		sub *client.Subscription
		err error
		gen int
	}
	// healthMsg 是探活结果。
	healthMsg struct{ err error }
	// newSessionMsg 是当前 TUI 进程启动时创建独立空线的结果。
	newSessionMsg struct {
		sessionID string
		err       error
	}
	// sendMsg 是 /chat/send 的结果。
	sendMsg struct {
		result client.SendResult
		err    error
	}
	// stopMsg 是 /chat/stop 的结果。
	stopMsg struct{ err error }
	// noticeMsg 是本地提示（桩功能/剪贴板等），只更新状态行。
	noticeMsg string
	// tickMsg 每秒推进一次"当前时刻"，只服务状态行的时长显示。
	tickMsg time.Time
	// openRequestMsg 是正文已落盘、等待外部打开。
	openRequestMsg struct {
		path string
		err  error
	}
	// openDoneMsg 是外部程序退出后的回执。
	openDoneMsg struct{ err error }

	// envListMsg 是 environment/list 的结果（已折成行）。
	envListMsg struct {
		rows []row
		err  error
	}
	// envSelectMsg 是 environment/select 的结果。
	envSelectMsg struct {
		envID     string
		sessionID string
		err       error
	}
	// sessionsMsg 是 GET /sessions 的结果。
	sessionsMsg struct {
		rows []row
		err  error
	}
	// lineSwitchMsg 是当前 TUI 本地切换持线的结果。
	lineSwitchMsg struct {
		sessionID string
		err       error
	}
	// taskListMsg 是 task/list 的结果。
	taskListMsg struct {
		rows []row
		err  error
	}
	// archiveMsg 是 archive/list 的结果（已按 kind 分组）。
	archiveMsg struct {
		groups []archiveGroup
		ents   []client.ArchiveEntity
		brief  *client.ArchiveBrief
		err    error
	}
	// modelRefreshDoneMsg 是 model/refresh 的结果。
	modelRefreshDoneMsg struct {
		info client.ModelRefreshInfo
		err  error
	}
	// wireMsg 是只读回看的 wire 消息加载结果。
	wireMsg struct {
		lineID string
		title  string
		page   wirePage
		err    error
	}
)

// Init 只"声明"IO 不执行它：探活并创建本窗口独立空线，成功后才订阅。
// SSE 断线重连只走 reconnect，不会重复创建空线。
func (m Model) Init() tea.Cmd {
	if m.Client == nil {
		return nil
	}
	return tea.Batch(healthCmd(m.Ctx, m.Client), newSessionCmd(m.Ctx, m.Client))
}

// Update 是唯一发起 IO 的地方。
func (m Model) Update(msg tea.Msg) (Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.Width, m.Height = msg.Width, msg.Height
		m.layout()
		return m, nil

	case tea.KeyMsg:
		return m.handleKey(msg)

	case tea.MouseMsg:
		return m.handleMouse(msg)

	case subscribedMsg:
		if msg.err != nil {
			m.StreamErr = msg.err.Error()
			m.Connected = false
			return m, nil
		}
		if msg.gen < m.SubGen {
			// 迟到的旧订阅（已过代次）：关掉它，别让它顶替当前订阅。
			if msg.sub != nil {
				msg.sub.Close()
			}
			return m, nil
		}
		m.Sub = msg.sub
		m.SubGen = msg.gen
		m.Connected = true
		m.StreamErr = ""
		return m, waitForEvent(msg.sub, msg.gen)

	case EventMsg:
		if msg.Gen != m.SubGen {
			// 过期订阅（旧线/旧会话/重置前）遗留的一帧：直接丢弃。
			// 否则旧线的冷历史 chat:message-replay 会把 msg:<id> 写回新块表，
			// 与新会话同 id 冲突，表现为“我发的和显示的不一样”、you 消失。
			return m, nil
		}
		ev := msg.Event
		m.EventCounts[ev.Kind]++
		wasRunning := m.Running()
		m.applyEvent(ev)
		if m.Running() && !wasRunning {
			// turn 起点只在 idle→running 那一次记：之后每个 chunk 都不该重置秒表。
			m.TaskStarted = time.Now()
			m.TurnDuration = 0
		}
		// 「让人选择」的请求到了就弹面板（已有面板时不抢焦点，排队等前一个答完）。
		m.autoOpenChoice()
		archiveCmd := m.refreshOpenArchive(ev.Kind)
		var cmds []tea.Cmd
		if archiveCmd != nil {
			cmds = append(cmds, archiveCmd)
		}
		if m.Running() {
			if c := m.ensureTick(); c != nil {
				cmds = append(cmds, c)
			}
		}
		if m.Sub != nil {
			cmds = append(cmds, waitForEvent(m.Sub, m.SubGen))
		}
		return m, tea.Batch(cmds...)

	case streamEndMsg:
		if msg.gen != m.SubGen {
			return m, nil // 旧订阅的收尾，忽略
		}
		m.Connected = false
		if msg.err != nil {
			m.StreamErr = msg.err.Error()
		}
		return m, nil

	case healthMsg:
		if msg.err != nil {
			m.LastErr = "sidecar 不可达：" + msg.err.Error()
			return m, nil
		}
		return m, nil

	case newSessionMsg:
		if msg.err != nil {
			m.LastErr = "创建空会话失败：" + msg.err.Error()
			return m, nil
		}
		if msg.sessionID == "" {
			m.LastErr = "创建空会话失败：sidecar 未返回 sessionId"
			return m, nil
		}
		m.SessionID = msg.sessionID
		m.SessionTitle = ""
		m.Store.Reset()
		// 旧订阅必须作废（关流 + 代次自增），否则旧线的冷历史仍会灌进新会话的块表。
		return m, m.reconnect()

	case sendMsg:
		switch {
		case msg.err != nil:
			m.LastErr = "发送失败：" + msg.err.Error()
		case !msg.result.Success:
			m.LastErr = "发送被拒：" + msg.result.Error
		case msg.result.Queued:
			m.LastNotice = "已入队"
		default:
			m.LastErr = ""
		}
		return m, nil

	case imageLoadedMsg:
		if msg.err != nil {
			m.LastErr = "附加图片失败：" + msg.err.Error()
			return m, nil
		}
		m.addPendingImage(msg.img)
		return m, nil

	case searchResultMsg:
		if ov, ok := m.TopOverlay(); ok {
			if s, isSearch := ov.(*searchOverlay); isSearch {
				s.loading = false
				if msg.err != nil {
					s.note = "检索失败：" + msg.err.Error()
				} else {
					s.hits = msg.hits
					s.sel = 0
					s.note = fmt.Sprintf("%d 条命中（Enter 展开）", len(msg.hits))
				}
			}
		}
		return m, nil

	case sessionWriteDoneMsg:
		if msg.err != nil {
			m.LastErr = "会话操作失败：" + msg.err.Error()
			return m, nil
		}
		m.LastNotice = map[string]string{
			"archive": "已更新归档状态",
			"rename":  "已重命名会话",
			"delete":  "已删除会话",
		}[msg.op]
		if ov, ok := m.TopOverlay(); ok {
			if l, isLine := ov.(*lineOverlay); isLine {
				return m, l.reload(&m)
			}
		}
		return m, nil

	case archiveOpDoneMsg:
		if msg.err != nil {
			m.LastErr = "档案操作失败：" + msg.err.Error()
			return m, nil
		}
		m.LastNotice = map[string]string{
			"resolve": "已证实/解决：" + msg.id,
			"correct": "已记录纠正：" + msg.id,
			"abandon": "已搁置：" + msg.id,
		}[msg.op]
		if ov, ok := m.TopOverlay(); ok {
			if a, isArchive := ov.(*archiveOverlay); isArchive {
				a.note = m.LastNotice
				return m, a.reload(&m)
			}
		}
		return m, nil

	case envOpDoneMsg:
		if msg.err != nil {
			m.LastErr = "环境操作失败：" + msg.err.Error()
			return m, nil
		}
		m.LastNotice = map[string]string{
			"down":   "已停止环境",
			"rm":     "已删除环境",
			"rename": "已重命名环境",
		}[msg.op]
		if ov, ok := m.TopOverlay(); ok {
			if e, isEnv := ov.(*envOverlay); isEnv {
				return m, e.reload(&m)
			}
		}
		return m, nil

	case recipesLoadedMsg:
		if ov, ok := m.TopOverlay(); ok {
			if r, isRecipes := ov.(*recipesOverlay); isRecipes {
				if msg.err != nil {
					r.state = loadFailed
					r.err = msg.err.Error()
				} else {
					r.rows = msg.rows
					r.state = loadReady
				}
			}
		}
		return m, nil

	case modelRefreshDoneMsg:
		if msg.err != nil {
			m.LastErr = "刷新模型目录失败：" + msg.err.Error()
			return m, nil
		}
		ok, models := 0, 0
		failed := make([]string, 0, len(msg.info.Results))
		for _, r := range msg.info.Results {
			if r.Error != "" {
				failed = append(failed, r.ID)
				continue
			}
			ok++
			models += r.ModelsFetched
		}
		m.LastNotice = fmt.Sprintf("模型目录已刷新：%d 个供应商 / %d 个模型", ok, models)
		if len(failed) > 0 {
			m.LastNotice += "（失败：" + strings.Join(failed, "、") + "）"
		}
		return m, nil

	case reportExportDoneMsg:
		if msg.err != nil {
			m.LastErr = "导出失败：" + msg.err.Error()
			return m, nil
		}
		m.LastNotice = fmt.Sprintf(
			"报告已生成：结论 %d 条 · 证据 %d 项 → %s",
			msg.info.FindingCount, msg.info.EvidenceCount, msg.info.ReportDir,
		)
		body := "目录: " + msg.info.ReportDir +
			"\n入口: index.md（摘要 + 漏洞清单）" +
			"\n结论文件: " + fmt.Sprintf("%d 份（findings/）", msg.info.FindingCount) +
			"\n证据回收: " + fmt.Sprintf("%d 项（evidence/）", msg.info.EvidenceCount)
		if msg.info.ArchivePath != "" {
			body += "\n打包: " + msg.info.ArchivePath
		}
		if msg.info.DownloadID != "" {
			body += "\n下载: " + strings.TrimSuffix(m.Server, "/") + "/report/download/" + msg.info.DownloadID +
				"\n  （开鉴权时浏览器需带 token；curl 用 Authorization: Bearer）"
		}
		if len(msg.info.Degraded) > 0 {
			body += "\n降级 " + fmt.Sprintf("%d 项:", len(msg.info.Degraded)) +
				"\n  " + strings.Join(msg.info.Degraded, "\n  ")
		}
		m.addNotice(store.KindNotice, "report", body)
		return m, nil

	case autoRunRefreshedMsg:
		if msg.err != nil {
			if ov, ok := m.TopOverlay(); ok {
				if a, isAuto := ov.(*autoRunOverlay); isAuto {
					a.err = msg.err.Error()
				}
			}
			return m, nil
		}
		if msg.record != nil {
			m.AutoRun = msg.record
		} else if msg.records != nil {
			if ov, ok := m.TopOverlay(); ok {
				if a, isAuto := ov.(*autoRunOverlay); isAuto {
					a.records = msg.records
				}
			}
		}
		return m, nil

	case autoRunStartDoneMsg:
		if msg.err != nil {
			m.LastErr = "启动失败：" + msg.err.Error()
			return m, nil
		}
		m.LastNotice = "自动循环已启动：" + msg.id
		return m, loadAutoRunCmd(m.Ctx, m.Admin, m.AutoRun)

	case autoRunStopDoneMsg:
		if msg.err != nil {
			m.LastErr = "终止失败：" + msg.err.Error()
			return m, nil
		}
		m.LastNotice = "已终止自动循环"
		if m.AutoRun != nil && m.AutoRun.ID == msg.id {
			m.AutoRun.Status = "stopped"
		}
		if ov, ok := m.TopOverlay(); ok {
			if a, isAuto := ov.(*autoRunOverlay); isAuto {
				a.note = "已终止"
			}
		}
		return m, nil

	case queueCancelDoneMsg:
		if msg.err != nil {
			m.LastErr = "撤销失败：" + msg.err.Error()
			return m, nil
		}
		m.queueRemove(msg.id)
		m.LastNotice = "已撤销排队消息"
		if ov, ok := m.TopOverlay(); ok {
			if q, isQueue := ov.(*queueOverlay); isQueue {
				q.note = "已撤销"
				if q.sel >= len(m.Queued) {
					q.sel = len(m.Queued) - 1
				}
				if q.sel < 0 {
					q.sel = 0
				}
			}
		}
		return m, nil

	case sessionOpDoneMsg:
		if msg.err != nil {
			m.LastErr = "会话操作失败：" + msg.err.Error()
			return m, nil
		}
		m.LastNotice = map[string]string{
			"reset":  "会话已重置",
			"rewind": "已回退，正在重新载入历史",
			"fork":   "已分叉，正在重新载入历史",
		}[msg.op]
		if msg.sessionID != "" {
			m.SessionID = msg.sessionID
		}
		// reset/fork/rewind 都会改变历史：旧块表整份作废后重连，避免残留已截断内容。
		return m, m.afterLineSwitch(m.LastNotice)

	case modelSwitchDoneMsg:
		if msg.err != nil {
			m.LastErr = "切模型失败：" + msg.err.Error()
			return m, nil
		}
		m.ModelID = msg.model
		m.LastNotice = "已切换到 " + msg.model
		return m, nil

	case atLoadedMsg:
		m.AtLoaded = true
		m.AtLoading = false
		if msg.err == nil {
			m.AtFiles = msg.files
		}
		m.At = buildAtMenu(m.Input.Value(), m.AtFiles)
		return m, nil

	case modelsLoadedMsg:
		ov, ok := m.TopOverlay()
		if !ok {
			return m, nil
		}
		mo, isModel := ov.(*modelOverlay)
		if !isModel {
			return m, nil
		}
		if msg.err != nil {
			mo.fail(msg.err)
			return m, nil
		}
		rows := make([]row, 0, len(msg.options))
		for _, o := range msg.options {
			r := row{Key: o.ProviderID + "|" + o.Model, Title: o.Model, Desc: o.Provider}
			if o.Status != "" && o.Status != "valid" {
				r.Desc += "  key:" + o.Status
				r.Dim = true
			}
			if o.Current {
				r.Flag = "当前"
			}
			rows = append(rows, r)
		}
		mo.setRows(rows)
		return m, nil

	case taskDetailMsg:
		if msg.err != nil {
			m.LastErr = "任务详情加载失败：" + msg.err.Error()
			return m, nil
		}
		m.PushOverlay(newDetailOverlay("任务 · "+msg.detail.ID, taskDetailBody(msg.detail)))
		return m, nil

	case taskOpDoneMsg:
		if msg.err != nil {
			m.LastErr = "任务操作失败：" + msg.err.Error()
			return m, nil
		}
		if msg.op == "rerun" {
			m.LastNotice = "已重新武装任务"
		} else {
			m.LastNotice = "已终止任务"
		}
		if ov, ok := m.TopOverlay(); ok {
			if t, isTask := ov.(*taskOverlay); isTask {
				return m, t.reload(&m)
			}
		}
		return m, nil

	case choiceRespondedMsg:
		if msg.err != nil {
			m.LastErr = "应答失败：" + msg.err.Error()
			return m, nil
		}
		m.removeChoice(msg.id)
		if top, ok := m.TopOverlay(); ok {
			if o, isChoice := top.(*choiceOverlay); isChoice && o.id == msg.id {
				m.PopOverlay()
			}
		}
		m.LastNotice = "已应答"
		// 还有排队的选择就把下一个弹出来。
		if len(m.Choices) > 0 {
			m.PushOverlay(newChoiceOverlay(m.Choices[0].id))
		}
		return m, nil

	case cliResultMsg:
		body := msg.out
		if strings.TrimSpace(body) == "" {
			body = "(无输出)"
		}
		if _, ok := m.Store.Get(msg.id); ok {
			m.Store.Mutate(msg.id, func(b *store.Block) bool {
				b.Body = body
				b.Failed = !msg.ok
				b.Live = false
				b.Duration = msg.dur
				return true
			})
		} else {
			// 极端情况（重连后块表被换掉）：别把结果丢掉。
			m.addNotice(store.KindTool, "zhishi", body)
		}
		m.ScrollLines = 0
		return m, nil

	case stopMsg:
		if msg.err != nil {
			m.LastErr = "中断失败：" + msg.err.Error()
		} else {
			m.LastNotice = "已请求中断"
		}
		return m, nil

	case noticeMsg:
		m.LastNotice = string(msg)
		return m, nil

	case tickMsg:
		m.Now = time.Time(msg)
		if m.Running() {
			return m, tickCmd()
		}
		// turn 结束：停表，避免空转的定时器把 CPU 一直叫醒。
		m.Ticking = false
		return m, nil

	case openRequestMsg:
		if msg.err != nil {
			m.LastErr = "外部打开失败：" + msg.err.Error()
			return m, nil
		}
		m.LastNotice = "已写到临时文件：" + msg.path
		return m, openCmd(m.Open, msg.path)

	case openDoneMsg:
		if msg.err != nil {
			m.LastErr = "外部程序退出异常：" + msg.err.Error()
			return m, nil
		}
		m.LastNotice = "已从外部程序返回"
		return m, nil

	case envListMsg:
		// 回包写回**它自己那一层**：用户在加载途中可能又开了别的面板。
		if ov, ok := lastOverlayOf[*envOverlay](&m); ok {
			ov.apply(msg.rows, msg.err)
			ov.syncSelection(&m) // 光标落在第一条上，Alt+s 立刻有目标
		}
		return m, nil

	case envSelectMsg:
		ov, opened := lastOverlayOf[*envOverlay](&m)
		if msg.err != nil {
			if opened {
				ov.note = "切换失败：" + msg.err.Error()
			}
			m.LastErr = "环境切换失败：" + msg.err.Error()
			return m, nil
		}
		if opened {
			m.PopOverlay()
		}
		m.EnvironmentID = msg.envID
		m.SelectedEnvID = msg.envID
		if msg.sessionID != "" {
			m.SessionID = msg.sessionID
		}
		return m, m.afterLineSwitch("已切到环境 " + msg.envID)

	case sessionsMsg:
		// 线面板与历史回看用同一份数据源（GET /sessions），两层各自持有状态，
		// 谁在场就喂谁——不能只认其中一种，否则另一层永远停在"加载中"。
		if ov, ok := lastOverlayOf[*lineOverlay](&m); ok {
			ov.apply(msg.rows, msg.err)
		}
		if ov, ok := lastOverlayOf[*historyOverlay](&m); ok {
			ov.apply(msg.rows, msg.err)
		}
		return m, nil

	case lineSwitchMsg:
		ov, opened := lastOverlayOf[*lineOverlay](&m)
		if msg.err != nil {
			if opened {
				ov.note = "切线失败：" + msg.err.Error()
			}
			m.LastErr = "切线失败：" + msg.err.Error()
			return m, nil
		}
		if opened {
			m.PopOverlay()
		}
		m.SessionID = msg.sessionID
		return m, m.afterLineSwitch("已切换会话线")

	case taskListMsg:
		if ov, ok := lastOverlayOf[*taskOverlay](&m); ok {
			ov.apply(msg.rows, msg.err)
		}
		return m, nil

	case archiveMsg:
		if ov, ok := lastOverlayOf[*archiveOverlay](&m); ok {
			ov.apply(msg.groups, msg.err, msg.ents, msg.brief)
		}
		return m, nil

	case wireMsg:
		return m.handleWire(msg)
	}
	return m, nil
}

// reconnect 丢掉旧订阅并重新订阅。
//
// SubGen++ 让旧通道的收尾消息（streamEndMsg）作废——否则旧通道关闭会在
// 新订阅刚建立之后把 Connected 改回 false。
//
// 不改提示文案：调用方刚做了什么它自己最清楚（切线/切环境的提示不能被
// "正在重连…"顶掉）。
func (m *Model) reconnect() tea.Cmd {
	if m.Sub != nil {
		m.Sub.Close()
		m.Sub = nil
	}
	m.Connected = false
	m.StreamErr = ""
	m.SubGen++
	return subscribeCmd(m.Ctx, m.Client, m.SessionID, m.SubGen)
}

func New(m Model) tea.Model { return teaModel{m} }

func (t teaModel) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	m, cmd := t.Model.Update(msg)
	return teaModel{m}, cmd
}

func (t teaModel) View() string { return t.Model.View() }

// bgLabel 拼后台任务的展示文案：tag + (pid) + 命令预览。
func bgLabel(ev protocol.Event) string {
	label := ev.Tag
	if label == "" {
		label = "bg"
	}
	if ev.PID > 0 {
		label += fmt.Sprintf(" (pid %d)", ev.PID)
	}
	if ev.Text != "" {
		label += "  " + truncateWidth(ev.Text, 60)
	}
	return label
}
