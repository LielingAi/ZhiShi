/**
 * QueueController（W4 抽出）单测：FIFO + steering 队列的纯数据操作。
 */
import { describe, expect, it } from 'vitest';

import { QueueController } from './queue-controller';

type Item = { queueId: string; input: { text: string }; grounding?: string };
const item = (id: string, text: string): Item => ({ queueId: id, input: { text } });

describe('QueueController', () => {
  it('steering：push / length / drain 取空', () => {
    const q = new QueueController<Item>();
    q.pushSteering(item('s1', 'one'));
    q.pushSteering(item('s2', 'two'));
    expect(q.steeringLength).toBe(2);
    expect(q.drainSteering().map((x) => x.queueId)).toEqual(['s1', 's2']);
    expect(q.steeringLength).toBe(0);
    expect(q.drainSteering()).toEqual([]);
  });

  it('FIFO：prepend 到队首 / shift 取头', () => {
    const q = new QueueController<Item>();
    q.prependFifo([item('a', 'a'), item('b', 'b')]);
    q.prependFifo([item('s', 's')]);
    expect(q.fifoLength).toBe(3);
    expect(q.shiftFifo()?.queueId).toBe('s');
    expect(q.shiftFifo()?.queueId).toBe('a');
    expect(q.shiftFifo()?.queueId).toBe('b');
    expect(q.shiftFifo()).toBeUndefined();
  });

  it('cancel：能精确移除 FIFO 或 steering 项，未命中返回 null', () => {
    const q = new QueueController<Item>();
    q.prependFifo([item('f1', 'fifo')]);
    q.pushSteering(item('st1', 'steer'));
    expect(q.cancel('f1')).toEqual({ kind: 'fifo', item: item('f1', 'fifo') });
    expect(q.cancel('st1')?.kind).toBe('steering');
    expect(q.cancel('nope')).toBeNull();
    expect(q.fifoLength + q.steeringLength).toBe(0);
  });

  it('status：FIFO 在前、steering 在后；preview 截 100 字', () => {
    const q = new QueueController<Item>();
    q.prependFifo([item('f1', '  hello  ')]);
    q.pushSteering(item('s1', 'x'.repeat(200)));
    const st = q.status();
    expect(st[0]).toEqual({ id: 'f1', messagePreview: 'hello', kind: 'fifo' });
    expect(st[1]).toMatchObject({ id: 's1', kind: 'steering' });
    expect(st[1].messagePreview.length).toBe(100);
  });

  it('clearAndDrain 返回快照并清空；clear 直接清空', () => {
    const q = new QueueController<Item>();
    q.prependFifo([item('f1', 'fifo')]);
    q.pushSteering(item('s1', 'steer'));
    const drained = q.clearAndDrain();
    expect(drained.fifo.map((x) => x.queueId)).toEqual(['f1']);
    expect(drained.steering.map((x) => x.queueId)).toEqual(['s1']);
    expect(q.fifoLength + q.steeringLength).toBe(0);

    q.pushSteering(item('s2', 'steer'));
    q.clear();
    expect(q.steeringLength).toBe(0);
  });
});
