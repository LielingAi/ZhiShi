/**
 * 队列状态机（W4：从 `loop/chat-engine.ts` 抽出）：FIFO 排队 + steering 纠偏队列。
 *
 * 纯数据结构与操作（不广播事件、不持引擎状态）；事件广播/日志由调用方负责。
 * 泛型元素只需 `{ queueId, input: { text } }`。
 */
export interface QueueEntryLike {
  queueId: string;
  input: { text: string };
}

export interface QueueStatusItem {
  id: string;
  messagePreview: string;
  kind: 'fifo' | 'steering';
}

export class QueueController<T extends QueueEntryLike> {
  private fifo: T[] = [];
  private steering: T[] = [];

  get fifoLength(): number {
    return this.fifo.length;
  }

  get steeringLength(): number {
    return this.steering.length;
  }

  pushSteering(item: T): void {
    this.steering.push(item);
  }

  /** 取空 steering 队列（注入点一次拿全部）。 */
  drainSteering(): T[] {
    return this.steering.splice(0, this.steering.length);
  }

  /** 把条目放到 FIFO 队首（steering 未赶上注入时转续跑）。 */
  prependFifo(items: T[]): void {
    this.fifo.unshift(...items);
  }

  shiftFifo(): T | undefined {
    return this.fifo.shift();
  }

  clear(): void {
    this.fifo = [];
    this.steering = [];
  }

  /** 取空并返回两份快照（调用方按 FIFO → steering 顺序广播取消事件）。 */
  clearAndDrain(): { fifo: T[]; steering: T[] } {
    const out = { fifo: this.fifo, steering: this.steering };
    this.fifo = [];
    this.steering = [];
    return out;
  }

  /** 移除指定 queueId（FIFO 优先）；未命中返回 null。 */
  cancel(queueId: string): { kind: 'fifo' | 'steering'; item: T } | null {
    const fi = this.fifo.findIndex((item) => item.queueId === queueId);
    if (fi >= 0) {
      const [item] = this.fifo.splice(fi, 1);
      return { kind: 'fifo', item };
    }
    const si = this.steering.findIndex((item) => item.queueId === queueId);
    if (si >= 0) {
      const [item] = this.steering.splice(si, 1);
      return { kind: 'steering', item };
    }
    return null;
  }

  /** FIFO 在前、steering 在后的队列快照（GUI /chat/queue/status 口径）。 */
  status(): QueueStatusItem[] {
    const preview = (item: T): string => item.input.text.trim().slice(0, 100);
    return [
      ...this.fifo.map((item) => ({ id: item.queueId, messagePreview: preview(item), kind: 'fifo' as const })),
      ...this.steering.map((item) => ({ id: item.queueId, messagePreview: preview(item), kind: 'steering' as const })),
    ];
  }
}
