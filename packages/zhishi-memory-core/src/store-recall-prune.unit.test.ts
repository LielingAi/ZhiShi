/**
 * I3：recall_events 保留策略——只清已结算且超过 180 天的记录。
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { openTrustDb, pruneRecallEvents, resetMemoryStoreForTest } from './store';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zhishi-recall-prune-'));
  resetMemoryStoreForTest();
});

afterEach(() => {
  resetMemoryStoreForTest();
  rmSync(dir, { recursive: true, force: true });
});

describe('I3 recall_events retention', () => {
  it('只删已结算且超期的记录，未结算/新记录保留', () => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const db = openTrustDb(dir);
    const insert = db.prepare(
      'INSERT INTO recall_events (ts, memory_id, query, settled, outcome) VALUES (?, ?, ?, ?, ?)',
    );
    insert.run(now - 200 * day, 'm-old-settled', 'q', 1, 'effective');
    insert.run(now - 200 * day, 'm-old-unsettled', 'q', 0, null);
    insert.run(now - 10 * day, 'm-new-settled', 'q', 1, 'effective');

    expect(pruneRecallEvents({ baseDir: dir, now })).toBe(1);
    const count = db.prepare('SELECT COUNT(*) AS c FROM recall_events').get() as { c: number };
    expect(count.c).toBe(2);
  });
});
