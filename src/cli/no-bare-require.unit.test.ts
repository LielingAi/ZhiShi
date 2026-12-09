/**
 * Regression guard: ESM CLI source must not call bare `require()`.
 *
 * `src/cli/zhishi.ts` runs as ESM (package `"type": "module"`; dev via
 * `node --import tsx/esm`, release via the esbuild bundle). In ESM `require` is
 * undefined unless a banner injects it. The release bundle does inject it via
 * `ESM_INTEROP_BANNER`, but the dev/tsx path does not — so a bare `require()`
 * in source is a latent failure (e.g. `--taskMdFile` reading `require('fs')`).
 *
 * This is a source-level guard, same spirit as the SSE whitelist crosscheck:
 * comments may mention `require(...)`; executable lines must not call it.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readCliSource(): string {
  return readFileSync(new URL('./zhishi.ts', import.meta.url), 'utf8');
}

function executableLines(source: string): Array<{ line: number; text: string }> {
  return source.split(/\r?\n/).flatMap((text, i) => {
    const trimmed = text.trim();
    if (
      trimmed.startsWith('//') ||
      trimmed.startsWith('/*') ||
      trimmed.startsWith('*') ||
      trimmed.startsWith('*/')
    ) {
      return [];
    }
    return [{ line: i + 1, text }];
  });
}

describe('CLI ESM: 禁止裸 require()', () => {
  it('src/cli/zhishi.ts 的可执行行不含裸 require(...)（dev/tsx 下 require 未定义）', () => {
    const offenders = executableLines(readCliSource())
      .map(({ line, text }) => ({ line, match: /(?<![\w.$])require\s*\(/.exec(text) }))
      .filter((x) => x.match !== null)
      .map((x) => `L${x.line}: ${x.match![0]}`);

    expect(offenders).toEqual([]);
  });
});
