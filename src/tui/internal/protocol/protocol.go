// Package protocol 只做一件事：把 sidecar 的 SSE 线格式翻译成前端可消费的
// 事件。不碰网络、不碰 UI——纯解码，因此可以单测。
//
// 形状全部以服务端为准，不要在这里"补"字段：
//   - 帧格式见 src/server/sse.ts 的 formatSse / heartbeatChunk；
//   - 事件名与负载见 packages/zhishi-loop-core/src/sse-adapter.ts（turn 事件）
//     与 src/server/loop/chat-engine.ts（会话事件）。
package protocol

import (
	"encoding/json"
	"strings"
)

// Envelope 是一帧原始 SSE：事件名 + data 原文。
//
// data 保留 RawMessage 而不是先解码成 any：formatSse 对字符串负载按行拆成
// 多条 `data:`，语义是"拼接后仍是原始文本"，先走 map 会丢掉这层区别。
type Envelope struct {
	Event string
	Data  json.RawMessage
}

// Kind 是事件名。sidecar 的事件名是契约的一部分，客户端按名路由。
type Kind string

// Snapshot 是 wire 消息快照——/chat/stream 冷历史重放与 live 共用同一形状
// （src/server/loop/wire-replay.ts 的 LoopWireMessage）。
type Snapshot struct {
	ID        string `json:"id"`
	Role      string `json:"role"`
	Content   string `json:"content"`
	Timestamp string `json:"timestamp"`
	Name      string `json:"name,omitempty"`
	OK        *bool  `json:"ok,omitempty"`
	Kind      string `json:"kind,omitempty"`
	Choice    string `json:"choice,omitempty"`
}

// Event 是归一化事件：Kind 决定哪些字段有意义，其余留零值。
//
// M0 只解 TUI 真的要渲染的字段；边界 ask / 决策面板留 Raw 给上层做桩，
// 免得"猜"一个还没定稿的形状。
type Event struct {
	Kind      Kind
	SessionID string

	// chat:message-chunk / chat:message-error 的裸文本负载（string，不是对象）
	Text string

	// chat:thinking-start / chat:thinking-chunk / chat:thinking-complete
	Index int
	Delta string

	// chat:tool-use-start
	ToolID    string
	ToolName  string
	ToolInput json.RawMessage

	// chat:tool-result-complete
	ToolUseID  string
	ToolOutput string
	IsError    bool

	// chat:message-complete
	Model      string
	DurationMS int64
	ToolCount  int
	// chat:message-complete 的 usage。用于状态行的 token 累计——snapshot 里
	// 的 contextTokens 只是"最近一次调用的占用"，不是累计消耗。
	InputTokens  int
	OutputTokens int

	// queue:added / queue:cancelled 的队列项 id。
	QueueID string
	// chat:subagent-started / chat:subagent-finished 的子任务 id。
	TaskID string

	// chat:status / chat:init
	SessionState string
	// chat:init 的 agentDir。管理面 environment/select 要它当 workspace，
	// 是 TUI 唯一能拿到本会话工作目录的来源。
	AgentDir string
	// chat:init 的 environment.id（当前锚定的环境/配方）。attach 的
	// "当前环境"就取它。
	EnvID string

	// chat:context-usage
	ContextUsed   int
	ContextWindow int

	// chat:message-replay
	Snapshot   *Snapshot
	ReplayKind string

	// chat:decision-request / chat:boundary-ask ——「让人选择」的两类请求。
	//
	// RequestID 在决策里是 decisionId、在越界里是 askId；两者都由服务端生成，
	// 应答时必须原样带回（应答接口按 id 查 pending）。
	RequestID string
	Question  string   // 决策的问题正文
	Options   []string // 决策选项（越界的 options 也落这里）
	// 越界请求的语义标签（shell / file-write / network …）与对象清单。
	BoundaryKind string
	Objects      []string
	// 越界请求里"哪个工具、想干什么"——人工判断的关键信息。
	ToolDescription string
	// 谁提的（P2 署名）。空 = 未署名。
	RequestedBy string

	// chat:session-title-changed / chat:mission-changed
	Title   string
	Mission string
	// chat:bg-started / chat:bg-finished
	Tag      string
	PID      int
	Status   string
	ExitCode int

	// auto-run:* —— 自动循环的 id / 名字 / 阶段 / 轮次 / 预算 / 终态。
	AutoRunID   string
	Name        string
	Phase       string
	PrevPhase   string
	Turn        int
	Goal        string
	EnvKey      string
	Outcome     string
	Reason      string
	BudgetKind  string
	BudgetLimit int64
	BudgetSpent int64
	CriteriaN   int

	// 未解帧的原始负载
	Raw json.RawMessage
}

// LineParser 按行累积一帧 SSE。
//
// 只认 formatSse 实际会写的四种行：`event:`、`data:`、空行（帧边界）、
// `: ...`（心跳注释）。`id:`/`retry:` 服务端不发，按 SSE 规范忽略即可。
// 显式不用 bufio.Scanner 在内部读：把"行"留给调用方，解析逻辑才能纯测。
type LineParser struct {
	event   string
	data    []string
	hasData bool
}

// Feed 喂一行（不含换行符）。返回 true 表示凑满一帧。
func (p *LineParser) Feed(line string) (Envelope, bool) {
	line = strings.TrimSuffix(line, "\r")
	switch {
	case line == "":
		return p.flush()
	case strings.HasPrefix(line, ":"):
		return Envelope{}, false // 心跳（`: ping`）：不产生帧
	case strings.HasPrefix(line, "event:"):
		p.event = strings.TrimSpace(strings.TrimPrefix(line, "event:"))
	case strings.HasPrefix(line, "data:"):
		p.data = append(p.data, strings.TrimPrefix(strings.TrimPrefix(line, "data:"), " "))
		p.hasData = true
	}
	return Envelope{}, false
}

// Reset 丢掉半帧——连接重连时用，避免半截 data 拼到新连接的帧里。
func (p *LineParser) Reset() {
	p.event, p.data, p.hasData = "", nil, false
}

func (p *LineParser) flush() (Envelope, bool) {
	if p.event == "" && !p.hasData {
		return Envelope{}, false
	}
	env := Envelope{Event: p.event}
	if p.hasData {
		env.Data = json.RawMessage(strings.Join(p.data, "\n"))
	}
	p.Reset()
	return env, true
}

// Decode 把帧翻译成 Event。未知事件名照样返回一个只带 Raw 的 Event（上层
// 记数即可），永不返回错误——一条不认识的帧不值得掐断整条流。
func Decode(env Envelope) Event {
	ev := Event{Kind: Kind(env.Event), Raw: env.Data}
	// 字段映射由 sse-events.json 的 payload schema 生成（decode_gen.go）。
	applyEventPayload(&ev, env.Data)
	// 少数非负载字段的派生默认值保留在解码器里。
	if ev.Kind == KindAutoRunStarted {
		ev.Status = "running"
	}
	return ev
}

// frame 是 object 负载的宽松视图。字段按需取，取不到就是零值——上游加字段
// 不应该让老客户端报错。
type frame map[string]json.RawMessage

func parseObject(data json.RawMessage) frame {
	if len(data) == 0 || data[0] != '{' {
		return nil
	}
	var f frame
	if json.Unmarshal(data, &f) != nil {
		return nil
	}
	return f
}

func strField(data json.RawMessage, key string) string {
	f := parseObject(data)
	if f == nil {
		return ""
	}
	return strValue(f[key])
}

func strValue(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}
	var s string
	if json.Unmarshal(raw, &s) == nil {
		return s
	}
	// 不是 JSON 字符串就按原文返回：宁可显示带引号的脏文本，也不吞内容。
	return strings.Trim(string(raw), "\"")
}

func intField(data json.RawMessage, key string) int {
	f := parseObject(data)
	if f == nil {
		return 0
	}
	var n float64
	if json.Unmarshal(f[key], &n) != nil {
		return 0
	}
	return int(n)
}

func boolField(data json.RawMessage, key string) bool {
	f := parseObject(data)
	if f == nil {
		return false
	}
	var b bool
	if json.Unmarshal(f[key], &b) != nil {
		return false
	}
	return b
}

// strSliceField 取字符串数组字段（决策的 options、越界的 objects）。
func strSliceField(data json.RawMessage, key string) []string {
	raw := rawField(data, key)
	if len(raw) == 0 {
		return nil
	}
	var out []string
	if json.Unmarshal(raw, &out) != nil {
		return nil
	}
	return out
}

func rawField(data json.RawMessage, key string) json.RawMessage {
	f := parseObject(data)
	if f == nil {
		return nil
	}
	return f[key]
}
