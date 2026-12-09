/**
 * I2：SQLite 层基线——关键索引存在、synchronous=NORMAL、批量标记是单条原子更新。
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  listUndistilledResearchEvents,
  markResearchEventsDistilled,
  openTrustDb,
  recordResearchEvent,
  resetMemoryStoreForTest,
} from './store';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zhishi-store-i2-'));
});

afterEach(() => {
  resetMemoryStoreForTest();
  rmSync(dir, { recursive: true, force: true });
});

describe('I2 sqlite', () => {
  it('research_events 关键索引存在 + synchronous=NORMAL', () => {
    delete process.env.ZHISHI_SQLITE_SYNCHRONOUS;
    const db = openTrustDb(dir);
    const names = (
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='research_events'")
        .all() as Array<{ name: string }>
    ).map((r) => r.name);

    expect(names).toEqual(
      expect.arrayContaining([
        'idx_research_events_env',
        'idx_research_events_line',
        'idx_research_events_workspace',
        'idx_research_events_workspace_norm',
        'idx_research_events_undistilled',
      ]),
    );

    const sync = db.prepare('PRAGMA synchronous').get() as Record<string, number>;
    expect(Object.values(sync)[0]).toBe(1);
  });

  it('markResearchEventsDistilled 批量标记后未蒸馏队列清空', () => {
    const a = recordResearchEvent(
      { workspace: 'E:/w', taskKind: 'binary', outcome: 'success', summary: 'a' },
      dir,
    );
    const b = recordResearchEvent(
      { workspace: 'E:/w', taskKind: 'binary', outcome: 'fail', summary: 'b' },
      dir,
    );
    expect(listUndistilledResearchEvents({ limit: 10, baseDir: dir })).toHaveLength(2);

    markResearchEventsDistilled([a.id, b.id], dir);
    expect(listUndistilledResearchEvents({ limit: 10, baseDir: dir })).toHaveLength(0);
  });
});
