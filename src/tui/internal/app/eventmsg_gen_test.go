package app

import (
	"testing"

	"github.com/lielingai/zhishi/tui/internal/protocol"
)

// 换线/换环境/重置后，旧订阅残留的一帧（Gen 与当前 SubGen 不一致）必须被丢弃，
// 不能写进新会话的块表。否则旧线冷历史把 msg:<id> 写回，和新会话同 id 冲突，
// 表现为“我发的和显示的不一样”“you 消失”。
func TestStaleStreamEventDroppedByGeneration(t *testing.T) {
	m := testModel()
	m.SubGen = 3

	// 过期订阅（gen=2）旧线的用户消息重放，不得落块。
	stale, _ := m.Update(EventMsg{Gen: 2, Event: protocol.Event{
		Kind:     protocol.KindMessageReplay,
		Snapshot: &protocol.Snapshot{ID: "0", Role: "user", Content: "测试"},
	}})
	if got := len(stale.Store.List()); got != 0 {
		t.Fatalf("过期订阅的事件不应落块，实际 %d 块", got)
	}

	// 当前代次（gen=3）的用户消息正常落块，且内容正确。
	cur, _ := stale.Update(EventMsg{Gen: 3, Event: protocol.Event{
		Kind:     protocol.KindMessageReplay,
		Snapshot: &protocol.Snapshot{ID: "0", Role: "user", Content: "分析 /home/fuzz"},
	}})
	blocks := cur.Store.List()
	if len(blocks) != 1 {
		t.Fatalf("当前代次事件应落 1 块，实际 %d", len(blocks))
	}
	if blocks[0].Body != "分析 /home/fuzz" {
		t.Fatalf("块内容应为当前消息，实际 %q", blocks[0].Body)
	}
}
