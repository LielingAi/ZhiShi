package app

import "testing"

// 子状态化：Model 匿名嵌入 connState/streamState，字段提升——既有 m.Server /
// m.PendingUserEcho 访问不变，且写入落到对应子状态上。
func TestModelSubStatesEmbedded(t *testing.T) {
	m := NewModel("http://127.0.0.1:1", nil)
	if m.connState.Server != "http://127.0.0.1:1" || m.Server != m.connState.Server {
		t.Fatalf("connState.Server 初始化/提升访问不一致: %q", m.Server)
	}
	if m.connState.SessionSt != "unknown" || m.SessionSt != "unknown" {
		t.Fatalf("connState.SessionSt 应为 unknown, got %q", m.SessionSt)
	}
	m.LastNotice = "hi"
	if m.connState.LastNotice != "hi" {
		t.Fatalf("提升写应落到 connState: %q", m.connState.LastNotice)
	}
	if m.streamState.PendingUserEcho == nil || m.PendingUserEcho == nil {
		t.Fatal("streamState.PendingUserEcho 应在 NewModel 初始化为 map")
	}
	if m.streamState.ToolStarted == nil {
		t.Fatal("streamState.ToolStarted 应在 NewModel 初始化为 map")
	}
	m.OnlyFailed = true
	if !m.streamState.OnlyFailed {
		t.Fatal("提升写应落到 streamState")
	}
	if m.inputState.PermissionMode != "auto" || m.PermissionMode != "auto" {
		t.Fatalf("inputState.PermissionMode 应为 auto, got %q", m.PermissionMode)
	}
	m.PermissionMode = "fullAgency"
	if m.inputState.PermissionMode != "fullAgency" {
		t.Fatal("PermissionMode 提升写应落到 inputState")
	}
	if m.statusState.EventCounts == nil || m.EventCounts == nil {
		t.Fatal("statusState.EventCounts 应在 NewModel 初始化为 map")
	}
	if m.statusState.Subagents == nil || m.Subagents == nil {
		t.Fatal("statusState.Subagents 应在 NewModel 初始化为 map")
	}
	if m.Overlays != nil {
		t.Fatal("overlayState.Overlays 初始应为 nil")
	}
}
