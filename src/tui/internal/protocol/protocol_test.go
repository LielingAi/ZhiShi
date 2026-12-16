package protocol

import (
	"encoding/json"
	"testing"
)

func TestDecodeInitNestedEnvironment(t *testing.T) {
	ev := Decode(Envelope{
		Event: string(KindInit),
		Data:  json.RawMessage(`{"agentDir":"/work","sessionId":"ls-1","sessionState":"idle","hasInitialPrompt":true,"loopEngine":"pi","environment":{"kind":"env","id":"env-1","name":"靶场","type":"docker"}}`),
	})
	if ev.AgentDir != "/work" || ev.SessionID != "ls-1" || ev.SessionState != "idle" {
		t.Fatalf("unexpected init decode: %+v", ev)
	}
	if ev.EnvID != "env-1" {
		t.Fatalf("nested environment.id not decoded: %+v", ev)
	}
}

func TestDecodeStringPayloads(t *testing.T) {
	chunk := Decode(Envelope{Event: string(KindMessageChunk), Data: json.RawMessage(`"hello"`)})
	if chunk.Text != "hello" {
		t.Fatalf("chunk text = %q", chunk.Text)
	}
	errEv := Decode(Envelope{Event: string(KindMessageError), Data: json.RawMessage(`"boom"`)})
	if errEv.Text != "boom" {
		t.Fatalf("error text = %q", errEv.Text)
	}
	stopped := Decode(Envelope{Event: string(KindMessageStopped), Data: json.RawMessage(`null`)})
	if stopped.Kind != KindMessageStopped || stopped.Text != "" {
		t.Fatalf("unexpected stopped decode: %+v", stopped)
	}
}

func TestDecodeToolUseAndResult(t *testing.T) {
	use := Decode(Envelope{
		Event: string(KindToolUseStart),
		Data:  json.RawMessage(`{"id":"t1","name":"Bash","input":{"command":"id"},"streamIndex":2,"sessionId":"ls-1"}`),
	})
	if use.ToolID != "t1" || use.ToolName != "Bash" || use.SessionID != "ls-1" {
		t.Fatalf("unexpected tool-use decode: %+v", use)
	}
	if string(use.ToolInput) != `{"command":"id"}` {
		t.Fatalf("tool input raw = %s", use.ToolInput)
	}
	res := Decode(Envelope{
		Event: string(KindToolResult),
		Data:  json.RawMessage(`{"toolUseId":"t1","content":"ok","isError":true,"sessionId":"ls-1"}`),
	})
	if res.ToolUseID != "t1" || res.ToolOutput != "ok" || !res.IsError {
		t.Fatalf("unexpected tool-result decode: %+v", res)
	}
}

func TestDecodeAutoRunBudgetAndStatus(t *testing.T) {
	started := Decode(Envelope{
		Event: string(KindAutoRunStarted),
		Data:  json.RawMessage(`{"id":"r1","name":"打穿","envKey":"env-1","goal":"get shell","budget":{"kind":"turns","limit":100,"spent":3},"criteriaCount":2}`),
	})
	if started.AutoRunID != "r1" || started.Name != "打穿" || started.EnvKey != "env-1" || started.Goal != "get shell" {
		t.Fatalf("unexpected auto-run started decode: %+v", started)
	}
	if started.BudgetKind != "turns" || started.BudgetLimit != 100 || started.BudgetSpent != 3 || started.CriteriaN != 2 {
		t.Fatalf("unexpected budget decode: %+v", started)
	}
	if started.Status != "running" {
		t.Fatalf("expected derived status running, got %q", started.Status)
	}
	turn := Decode(Envelope{
		Event: string(KindAutoRunTurn),
		Data:  json.RawMessage(`{"id":"r1","turn":7,"phase":"exploit","status":"running","budget":{"limit":100,"spent":7}}`),
	})
	if turn.Turn != 7 || turn.Phase != "exploit" || turn.Status != "running" || turn.BudgetSpent != 7 {
		t.Fatalf("unexpected auto-run turn decode: %+v", turn)
	}
}

func TestDecodeBoundaryAskAndDecision(t *testing.T) {
	ask := Decode(Envelope{
		Event: string(KindBoundaryAsk),
		Data:  json.RawMessage(`{"askId":"ask-1","kind":"host-write","objects":["a","b"],"toolName":"environment/extract","toolDescription":"写宿主","options":["批准","拒绝"],"requestedBy":"wren","sessionId":"ls-1"}`),
	})
	if ask.RequestID != "ask-1" || ask.BoundaryKind != "host-write" || len(ask.Objects) != 2 || len(ask.Options) != 2 {
		t.Fatalf("unexpected boundary-ask decode: %+v", ask)
	}
	if ask.ToolName != "environment/extract" || ask.ToolDescription != "写宿主" || ask.RequestedBy != "wren" {
		t.Fatalf("unexpected boundary-ask metadata: %+v", ask)
	}
	dec := Decode(Envelope{
		Event: string(KindDecision),
		Data:  json.RawMessage(`{"decisionId":"dec-1","question":"选哪个？","options":["A","B"],"expertHits":["E#1"],"requestedBy":"wren","sessionId":"ls-1"}`),
	})
	if dec.RequestID != "dec-1" || dec.Question != "选哪个？" || len(dec.Options) != 2 || dec.RequestedBy != "wren" {
		t.Fatalf("unexpected decision decode: %+v", dec)
	}
}

func TestDecodeMessageReplaySnapshot(t *testing.T) {
	ev := Decode(Envelope{
		Event: string(KindMessageReplay),
		Data:  json.RawMessage(`{"message":{"id":"1","role":"tool","content":"out","timestamp":"2026-01-01T00:00:00Z","name":"Bash","ok":true,"kind":"decision","choice":"A"},"replayKind":"cold-history","sessionId":"ls-1"}`),
	})
	if ev.Snapshot == nil {
		t.Fatal("expected snapshot")
	}
	if ev.Snapshot.ID != "1" || ev.Snapshot.Role != "tool" || ev.Snapshot.Name != "Bash" || ev.Snapshot.Kind != "decision" || ev.Snapshot.Choice != "A" {
		t.Fatalf("unexpected snapshot: %+v", ev.Snapshot)
	}
	if ev.Snapshot.OK == nil || !*ev.Snapshot.OK {
		t.Fatalf("snapshot ok not decoded: %+v", ev.Snapshot.OK)
	}
	if ev.ReplayKind != "cold-history" || ev.SessionID != "ls-1" {
		t.Fatalf("unexpected replay fields: %+v", ev)
	}
}

func TestDecodeUnknownEventKeepsRawAndLenientFields(t *testing.T) {
	raw := json.RawMessage(`{"anything":1}`)
	unknown := Decode(Envelope{Event: "future:event", Data: raw})
	if unknown.Kind != "future:event" || string(unknown.Raw) != string(raw) || unknown.SessionID != "" {
		t.Fatalf("unexpected unknown decode: %+v", unknown)
	}
	malformed := Decode(Envelope{
		Event: string(KindStatus),
		Data:  json.RawMessage(`{"sessionState":123,"sessionId":"ls-ok"}`),
	})
	if malformed.SessionState != "123" || malformed.SessionID != "ls-ok" {
		t.Fatalf("tolerant decode mismatch: %+v", malformed)
	}
}
