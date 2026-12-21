import { defineConfig } from 'vitest/config';

// Two test projects, split by what a test TOUCHES — so the dev loop gets a
// fast, parallel pure-logic pool while the stateful integration-ish tests keep
// their (required) serial isolation.
//
//  - `unit`     : pure logic. No module-level singletons, no fixed ports, no
//                 real SDK, no shared disk path → safe to run in PARALLEL forks.
//                 Target: < 5s, run on every save (`npm run test:unit`).
//  - `stateful` : touches `agent-session.ts` / `index.ts` / `external-session.ts`
//                 module-level globals, binds a sidecar port, writes under
//                 ~/.zhishi, or runs the real SDK. MUST stay singleFork serial
//                 (the original reason vitest was configured singleFork).
//
// Routing rule: shared/* is pure today → `unit`. Server tests default to
// `stateful`; a NEW pure server test opts INTO the fast pool by naming itself
// `*.unit.test.ts`. If a `unit` test ever flakes under parallelism (turns out
// to import a stateful module), move it to `stateful` — correctness over speed.
export default defineConfig({
  test: {
    // Coverage is aggregated across projects. No hard % threshold on purpose —
    // we ratchet per changed file rather than chase a global number (which
    // invites filler tests). Run with `npm run coverage`.
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'json-summary'],
      include: ['src/**'],
      exclude: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'src/**/__tests__/**', 'src/test/**'],
    },
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          setupFiles: ['src/test/setup-memory-ports.ts'],
          include: [
            'src/shared/**/*.test.ts',
            'src/server/**/*.unit.test.ts',
            'src/cli/**/*.unit.test.ts',
            'src/gui/**/*.test.ts',
            // 跨层产物测试（如 src-tauri/resources/relay.cjs 的端到端契约），
            // 纯 loopback、OS 分配端口、无共享状态，与 unit 池约束一致。
            'tests/**/*.test.ts',
            // 抽包后的 workspace 测试（zhishi-loop-core / zhishi-memory-core）。
            // 包内测试都是纯逻辑（真 IO 用 mkdtemp，不碰模块级单例/端口），
            // 归 unit 池；若将来包内出现 stateful 测试，需另行加进 stateful 的 include。
            'packages/**/*.test.ts',
          ],
          // Fast pure tests — a tight timeout surfaces accidental real I/O.
          testTimeout: 10_000,
          hookTimeout: 10_000,
          pool: 'forks',
          // parallel (vitest default) — no singleFork
        },
      },
      {
        test: {
          name: 'gui-dom',
          environment: 'jsdom',
          include: ['src/gui/**/*.test.tsx'],
          testTimeout: 15_000,
          pool: 'forks',
        },
      },
      {
        test: {
          name: 'stateful',
          environment: 'node',
          setupFiles: ['src/test/setup-memory-ports.ts'],
          include: ['src/server/**/*.test.ts'],
          exclude: ['src/server/**/*.unit.test.ts', '**/node_modules/**'],
          testTimeout: 120_000,
          hookTimeout: 120_000,
          pool: 'forks',
          poolOptions: { forks: { singleFork: true } },
        },
      },
    ],
  },
});
