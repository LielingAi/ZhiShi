package app

import (
	"context"
	"encoding/base64"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"

	"github.com/lielingai/zhishi/tui/internal/client"
	"github.com/lielingai/zhishi/tui/internal/store"
)

// ── 命令（IO 全部在这里落地）────────────────────────────────────────────

func healthCmd(ctx context.Context, c *client.Client) tea.Cmd {
	return func() tea.Msg {
		if c == nil {
			return healthMsg{err: fmt.Errorf("no client")}
		}
		reqCtx, cancel := context.WithTimeout(ctx, client.ShortTimeout)
		defer cancel()
		return healthMsg{err: c.Health(reqCtx)}
	}
}

func newSessionCmd(ctx context.Context, c *client.Client) tea.Cmd {
	return func() tea.Msg {
		if c == nil {
			return newSessionMsg{err: fmt.Errorf("no client")}
		}
		reqCtx, cancel := context.WithTimeout(ctx, client.ShortTimeout)
		defer cancel()
		sessionID, err := c.NewSession(reqCtx)
		return newSessionMsg{sessionID: sessionID, err: err}
	}
}

func subscribeCmd(ctx context.Context, c *client.Client, sessionID string, gen int) tea.Cmd {
	return func() tea.Msg {
		if c == nil {
			return subscribedMsg{err: fmt.Errorf("no client"), gen: gen}
		}
		sub, err := c.Subscribe(ctx, sessionID)
		return subscribedMsg{sub: sub, err: err, gen: gen}
	}
}

// waitForEvent 取一帧。通道读取必须包在 Cmd 里——直接读会卡死消息循环。
func waitForEvent(sub *client.Subscription, gen int) tea.Cmd {
	return func() tea.Msg {
		ev, ok := <-sub.Events
		if ok {
			return EventMsg{Event: ev, Gen: gen}
		}
		err, _ := <-sub.Errs
		return streamEndMsg{err: err, gen: gen}
	}
}

func sendCmd(ctx context.Context, c *client.Client, text string, opts client.SendOptions) tea.Cmd {
	return func() tea.Msg {
		if c == nil {
			return sendMsg{err: fmt.Errorf("no client")}
		}
		reqCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
		res, err := c.Send(reqCtx, text, opts)
		return sendMsg{result: res, err: err}
	}
}

func stopCmd(ctx context.Context, c *client.Client, sessionID string) tea.Cmd {
	return func() tea.Msg {
		if c == nil {
			return stopMsg{err: fmt.Errorf("no client")}
		}
		reqCtx, cancel := context.WithTimeout(ctx, client.ShortTimeout)
		defer cancel()
		return stopMsg{err: c.Stop(reqCtx, sessionID)}
	}
}

func noticeCmd(text string) tea.Cmd {
	return func() tea.Msg { return noticeMsg(text) }
}

// tickCmd 每秒推进一次 m.Now，只为让状态行的时长自己走。
//
// 用 tea.Tick 而不是自己起 goroutine：定时器也归消息循环管，退出时不会
// 留下一个还在跑的 goroutine。
func tickCmd() tea.Cmd {
	return tea.Tick(time.Second, func(t time.Time) tea.Msg { return tickMsg(t) })
}

// writeTempCmd 把正文落到临时文件；落盘是 IO，只能在 Cmd 里做。
func writeTempCmd(name, body string) tea.Cmd {
	return func() tea.Msg {
		path, err := writeTempFile(name, body)
		return openRequestMsg{path: path, err: err}
	}
}

// openCmd 用 tea.ExecProcess 交给外部程序。
//
// ExecProcess 会先释放终端、程序退出后恢复并重绘——这是唯一"能回到 TUI 且
// 不花屏"的官方姿势（自己 fork + Suspend 要手动管终端状态，容易漏）。
// open(path) 只构造 exec.Cmd，不启动进程。
func openCmd(open opener, path string) tea.Cmd {
	if open == nil {
		return noticeCmd("外部打开不可用：没有配置 opener")
	}
	cmd := open(path)
	if cmd == nil {
		return noticeCmd("外部打开不可用：opener 返回 nil")
	}
	return tea.ExecProcess(cmd, func(err error) tea.Msg { return openDoneMsg{err: err} })
}

// writeTempFile 把正文写到 <tmp>/zhishi-tui/<name>.txt 并返回路径。
//
// 用固定文件名（不带时间戳）：重复打开同一个块应该覆盖，而不是在 /tmp 里
// 堆一坨没人清的副本。
func writeTempFile(name, body string) (string, error) {
	dir := filepath.Join(os.TempDir(), "zhishi-tui")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	path := filepath.Join(dir, sanitizeFileName(name)+".txt")
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		return "", err
	}
	return path, nil
}

// blockFileName 给块的正文起个能看懂的文件名。
func blockFileName(b store.Block) string {
	switch b.Kind {
	case store.KindTool:
		return "tool-" + b.Title
	case store.KindUser:
		return "you"
	case store.KindAssistant:
		return "assistant"
	case store.KindThinking:
		return "thinking"
	case store.KindError:
		return "error"
	default:
		return "note"
	}
}

func sanitizeFileName(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9', r == '-', r == '_':
			b.WriteRune(r)
		default:
			b.WriteRune('_')
		}
	}
	out := strings.Trim(b.String(), "_")
	if out == "" {
		return "block"
	}
	return out
}

// copyCmd 优先用 OSC52 把文本交给终端写系统剪贴板（无外部进程、ssh 里也能用）；
// 拿不到终端时退化成临时文件——静默丢弃是最坏的"复制成功"。
func copyCmd(text string) tea.Cmd {
	return func() tea.Msg {
		if text == "" {
			return noticeMsg("没有可复制的内容")
		}
		if !stdoutIsTerminal() {
			// stdout 不是终端（管道/CI/重定向）：OSC52 序列没有接收方。
			path, err := writeTempFile("copy", text)
			if err != nil {
				return noticeMsg("复制失败：" + err.Error())
			}
			return noticeMsg("终端不支持 OSC52，已写到临时文件：" + path)
		}
		// 这是全仓唯一绕过 bubbletea 渲染器直接写 stdout 的地方——OSC52 是
		// 终端控制序列而不是画面内容，走渲染器会被当成文本换行。
		if _, err := io.WriteString(os.Stdout, osc52(text)); err != nil {
			path, werr := writeTempFile("copy", text)
			if werr != nil {
				return noticeMsg("复制失败：" + err.Error())
			}
			return noticeMsg("OSC52 写入失败，已写到临时文件：" + path)
		}
		return noticeMsg(fmt.Sprintf("已复制 %d 字节（OSC52）", len(text)))
	}
}

// osc52 生成 OSC52 序列（终端负责把它翻译成系统剪贴板写入）。
func osc52(text string) string {
	return "\x1b]52;c;" + base64.StdEncoding.EncodeToString([]byte(text)) + "\x07"
}

// stdoutIsTerminal 判断 stdout 是不是字符设备（终端/控制台）。
func stdoutIsTerminal() bool {
	fi, err := os.Stdout.Stat()
	return err == nil && fi.Mode()&os.ModeCharDevice != 0
}

func trimLastRune(s string) string {
	r := []rune(s)
	if len(r) == 0 {
		return s
	}
	return string(r[:len(r)-1])
}

// ── 管理面数据命令 ──────────────────────────────────────────────────────
// 只在这里落地 IO：覆盖层与 view 都拿不到网络；DTO → row 的折算也在命令里
// 完成，覆盖层因此不认识传输层类型。

func loadEnvironmentsCmd(ctx context.Context, a adminAPI) tea.Cmd {
	return func() tea.Msg {
		if a == nil {
			return envListMsg{err: errNoAdmin}
		}
		envs, err := a.Environments(ctx)
		if err != nil {
			return envListMsg{err: err}
		}
		rows := make([]row, 0, len(envs))
		for _, e := range envs {
			rows = append(rows, envRow(e))
		}
		return envListMsg{rows: rows}
	}
}

// envRow 把环境条目折成一行：名字取 name（缺省回 id），描述里给"怎么连"。
func envRow(e client.EnvironmentInfo) row {
	name := e.Name
	if name == "" {
		name = e.ID
	}
	desc := e.Kind
	switch {
	case e.Host != "":
		desc += " " + e.Host
	case e.Container != "":
		desc += " " + e.Container
	case e.Address != "":
		desc += " " + e.Address
	}
	if len(e.CapabilityDomains) > 0 {
		desc += " [" + strings.Join(e.CapabilityDomains, ",") + "]"
	}
	return row{Key: e.ID, Title: name, Desc: desc, Flag: e.User}
}

func selectEnvironmentCmd(ctx context.Context, a adminAPI, workspace, id, currentSessionID string) tea.Cmd {
	return func() tea.Msg {
		if a == nil {
			return envSelectMsg{envID: id, err: errNoAdmin}
		}
		sessionID, err := a.SelectEnvironment(ctx, workspace, id, currentSessionID)
		return envSelectMsg{envID: id, sessionID: sessionID, err: err}
	}
}

func loadSessionsCmd(ctx context.Context, a adminAPI) tea.Cmd {
	return func() tea.Msg {
		if a == nil {
			return sessionsMsg{err: errNoAdmin}
		}
		infos, err := a.Sessions(ctx)
		if err != nil {
			return sessionsMsg{err: err}
		}
		rows := make([]row, 0, len(infos))
		for _, s := range infos {
			rows = append(rows, sessionRow(s))
		}
		return sessionsMsg{rows: rows}
	}
}

// sessionRow 把会话元数据折成一行：标题 + 最后活跃时间 + 消息数。
//
// 不做"当前线"高亮：行的主键是会话 meta id，而当前线只知道 loopSessionId，
// 两者不是一回事（见 README 偏差）；header 里已经显示当前线 id。
func sessionRow(s client.SessionInfo) row {
	title := s.Title
	if title == "" {
		title = s.ID
	}
	desc := trimTimestamp(s.LastActiveAt)
	if n := s.MessageCount(); n > 0 {
		desc += fmt.Sprintf(" · %d 条", n)
	}
	flag := ""
	if s.Archived {
		flag = "已归档"
	}
	return row{Key: s.ID, Ref: s.LoopSessionID, Title: title, Desc: desc, Flag: flag, Dim: s.Archived}
}

// trimTimestamp 把 ISO 时间戳压成 "2026-01-01 00:00"（列表只需要辨识度）。
func trimTimestamp(iso string) string {
	if len(iso) >= 16 {
		return strings.Replace(iso[:16], "T", " ", 1)
	}
	return iso
}

// switchSessionCmd 只改变当前 TUI 的持线；live attach 时由服务端核读权限。
// 不调用旧 /sessions/switch，避免改写其他窗口共享的 actor 活跃指针。
func switchSessionCmd(id string) tea.Cmd {
	return func() tea.Msg { return lineSwitchMsg{sessionID: id} }
}

func loadTasksCmd(ctx context.Context, a adminAPI) tea.Cmd {
	return func() tea.Msg {
		if a == nil {
			return taskListMsg{err: errNoAdmin}
		}
		tasks, err := a.Tasks(ctx)
		if err != nil {
			return taskListMsg{err: err}
		}
		rows := make([]row, 0, len(tasks))
		for _, t := range tasks {
			rows = append(rows, taskRow(t))
		}
		return taskListMsg{rows: rows}
	}
}

func taskRow(t client.TaskInfo) row {
	name := t.Name
	if name == "" {
		name = t.ID
	}
	desc := t.Executor
	if t.DispatchOrigin == "system" {
		desc = "sys · " + desc
	}
	if len(t.Tags) > 0 {
		desc += " #" + strings.Join(t.Tags, " #")
	}
	if len(t.DependsOn) > 0 {
		desc += " deps:" + strings.Join(t.DependsOn, ",")
	}
	return row{Key: t.ID, Title: name, Desc: desc, Flag: t.Status,
		Dim: t.Status == "done" || t.Status == "archived"}
}

// loadWireCmd 拉一条线的 wire 消息（只读回看）。
func loadWireCmd(ctx context.Context, a adminAPI, lineID, title string) tea.Cmd {
	return func() tea.Msg {
		if a == nil {
			return wireMsg{lineID: lineID, title: title, err: errNoAdmin}
		}
		page, err := a.WireMessages(ctx, lineID)
		if err != nil {
			return wireMsg{lineID: lineID, title: title, err: err}
		}
		return wireMsg{lineID: lineID, title: title, page: wirePage{
			messages: page.Messages,
			total:    page.Total,
		}}
	}
}

// modelRefreshCmd 刷新模型目录（用已保存的 key，不重写 key）。
func modelRefreshCmd(ctx context.Context, a adminAPI) tea.Cmd {
	return func() tea.Msg {
		if a == nil {
			return modelRefreshDoneMsg{err: errNoAdmin}
		}
		reqCtx, cancel := context.WithTimeout(ctx, 60*time.Second)
		defer cancel()
		info, err := a.ModelRefresh(reqCtx)
		return modelRefreshDoneMsg{info: info, err: err}
	}
}

func loadArchiveCmd(ctx context.Context, a adminAPI, sessionID string) tea.Cmd {
	return func() tea.Msg {
		if a == nil {
			return archiveMsg{err: errNoAdmin}
		}
		data, err := a.Archive(ctx, sessionID)
		if err != nil {
			return archiveMsg{err: err}
		}
		var brief *client.ArchiveBrief
		if len(data.Brief.Solid)+len(data.Brief.Gaps)+len(data.Brief.Closed) > 0 {
			brief = &data.Brief
		}
		return archiveMsg{groups: groupArchive(data.Entities), ents: data.Entities, brief: brief}
	}
}

// groupArchive 按固定 kind 顺序分组；未知 kind 追加在最后，不丢数据
// （服务端将来加实体类型时，TUI 至少还能把它们显示出来）。
func groupArchive(ents []client.ArchiveEntity) []archiveGroup {
	byKind := make(map[string][]row, len(archiveOrder))
	var unknown []string
	for _, e := range ents {
		r := row{Key: e.ID, Desc: e.Text, Flag: e.Status}
		if e.NeedsReview {
			r.Flag += " 待复核"
			r.Dim = true
		}
		if e.Status == "abandoned" || e.Status == "refuted" {
			r.Dim = true
		}
		if _, seen := byKind[e.Kind]; !seen && !isKnownArchiveKind(e.Kind) {
			unknown = append(unknown, e.Kind)
		}
		byKind[e.Kind] = append(byKind[e.Kind], r)
	}
	out := make([]archiveGroup, 0, len(byKind))
	for _, k := range archiveOrder {
		if rows, ok := byKind[k]; ok {
			out = append(out, archiveGroup{kind: k, rows: rows})
		}
	}
	sort.Strings(unknown)
	for _, k := range unknown {
		out = append(out, archiveGroup{kind: k, rows: byKind[k]})
	}
	return out
}

func isKnownArchiveKind(kind string) bool {
	for _, k := range archiveOrder {
		if k == kind {
			return true
		}
	}
	return false
}

// teaModel 把 app.Model 适配成 bubbletea 的 tea.Model。
//
// 单独一层包装换来的是：测试里可以直接断言 (Model, tea.Cmd)，不用每帧
// 把 tea.Model 断言回 app.Model。
type teaModel struct{ Model }

// New 是 bubbletea 程序的入口。
