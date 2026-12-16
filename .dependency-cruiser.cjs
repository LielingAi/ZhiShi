// ZhiShi architectural-boundary lint via dependency-cruiser.
//
// This file holds the "module-graph" rules that ESLint can't express:
// "module A is not allowed to import from module B." Each rule below
// codifies a structural invariant from CLAUDE.md so violations fail at
// `npm run lint:deps` instead of being caught (or missed) during review.
//
// LLM reader convention: each rule's `comment` field MUST explain BOTH
// the bug that arises if you violate (so you can match your situation
// to the failure mode) AND the correct path. See eslint.config.js header
// for the same convention.
//
// Run:  npx depcruise --config .dependency-cruiser.cjs src
// Or via npm script: `npm run lint:deps`

module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment:
        'Circular dependencies cause init-order surprises (one side sees `undefined` instead of an export at module-eval time, then fails at first call) and bloat bundles. Refactor to extract the shared interface into a third leaf module both sides can depend on.',
      from: {},
      to: { circular: true }
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      comment:
        'Orphan modules (no other file imports them) are usually leftovers from deleted features that nobody noticed. They still get type-checked and bundled. Either delete the file or wire it back into the entry it should serve. Excludes config files, declaration files, and entry points which are legitimately not imported.',
      from: {
        orphan: true,
        pathNot: [
          '(^|/)\\.[^/]+\\.(?:js|cjs|mjs|ts|json)$', // dotfiles like .eslintrc
          '\\.d\\.ts$',
          '(^|/)tsconfig\\.json$',
          '(^|/)(babel|nodemon|jest|vitest|webpack|esbuild|vite|tailwind|postcss|stylelint)\\.config\\.(js|cjs|mjs|ts)$',
          '^src/server/index\\.ts$', // sidecar entry
          '^src/cli/zhishi\\.ts$', // CLI entry
          '^src/gui/src/main\\.tsx$', // GUI entry（由 index.html 引用，非 TS 图）
          '^src-tauri/', // Rust files: depcruise sees them only via fs walk; not part of TS graph
          // Type-only files. Since we set tsPreCompilationDeps:false, dep-cruiser
          // doesn't track `import type {...}` edges, so these files look orphan
          // even though `import type`-consumers exist throughout the codebase.
          // Patterns:
          //   types/<x>.ts  — `src/**/types/foo.ts`
          //   types.ts      — `src/**/types.ts`
          //   *Types.ts     — `src/**/treeTypes.ts`, `src/**/AgentTypes.ts`, etc.
          '(/|^)types/[^/]+\\.ts$',
          '(/|^)types\\.ts$',
          '(/|^)[^/]+[Tt]ypes\\.ts$'
        ]
      },
      to: {}
    },
    {
      // CLAUDE.md red-line: builtin MCP files (`src/server/tools/*.ts`)
      // run inside Sidecar but MUST stay isolated from the agent-session
      // module — they're loaded lazily at MCP-server-creation time, and
      // pulling in agent-session's transitive deps (SDK, zod, session
      // store, IM bus, …) would either re-trigger the cold-start tax that
      // the lazy-load is designed to avoid, OR create a circular dep
      // (agent-session imports from tools/ to register them).
      name: 'tools-no-import-agent-session',
      severity: 'error',
      comment:
        'src/server/tools/* MUST NOT import agent-session — would either re-trigger the cold-start singleton tax that the lazy-load architecture avoids, or create a circular import (agent-session is the one that calls into tools/ to register MCP servers). Restructure: pass any data the tool needs through the createXxxServer() factory args, not a top-level import.',
      from: { path: '^src/server/tools/[^/]+\\.ts$' },
      to: { path: '^src/server/agent-session\\.ts$' }
    },
    {
      // Builtin MCP factory isolation: tools shouldn't import each other
      // either. They're standalone factories registered into a single
      // registry. Cross-tool imports would couple their lazy-load
      // lifecycles and risk re-introducing eager-load bugs.
      // The registry + meta files are the legitimate cross-tool surface.
      name: 'tools-no-cross-imports',
      severity: 'error',
      comment:
        'Builtin MCP tool files in src/server/tools/ MUST NOT import each other — each is an independent lazy-loaded factory, cross-imports would couple their cold-start lifecycles and could resurrect the eager-load tax (~500–1000ms per tool) that the createXxxServer() pattern is designed to defer. Use src/server/tools/builtin-mcp-registry.ts or builtin-mcp-meta.ts as the shared surface.',
      from: {
        path: '^src/server/tools/[^/]+\\.ts$',
        pathNot: [
          '^src/server/tools/builtin-mcp-registry\\.ts$',
          '^src/server/tools/builtin-mcp-meta\\.ts$'
        ]
      },
      to: {
        path: '^src/server/tools/[^/]+\\.ts$',
        pathNot: [
          '^src/server/tools/builtin-mcp-registry\\.ts$',
          '^src/server/tools/builtin-mcp-meta\\.ts$'
        ]
      }
    },
    {
      // Shared/ exists specifically to be the dependency target for both
      // CLI AND sidecar (types, pure utilities, constants). It
      // therefore MUST stay free of process-specific imports — anything
      // it pulls in would itself become "shared" and break the boundary
      // for the side that doesn't have those modules.
      name: 'shared-stays-pure',
      severity: 'error',
      comment:
        'src/shared is consumed by BOTH cli and sidecar — it must stay free of process-specific imports. A sidecar-only or cli-only dep would either crash on the other side at bundle time or sneak the wrong runtime code into the wrong bundle (e.g. fs in a pure module). If you need to share something process-specific, put it in src/server/shared or src/cli/shared instead.',
      from: { path: '^src/shared/' },
      to: { path: '^src/(server|cli)/' }
    },
    {
      // W4/W5 之后的方向边界：身份领域（line/*）是 chat-engine 的下层——
      // 反向 import 会形成 chat-engine ↔ line 循环，恢复"身份读写散落回引擎"
      // 的老问题。取引擎能力应经参数/回调传入，不直连 chat-engine。
      name: 'line-domain-no-chat-engine',
      severity: 'error',
      comment:
        'src/server/line/* is consumed by chat-engine / engine-registry / routes / admin-api. It MUST NOT import chat-engine (would create a cycle and re-couple identity resolution back into the engine hub). Pass engine data in as arguments/callbacks; keep line/* depending only on environment/* + loop/line-ownership + shared.',
      from: { path: '^src/server/line/' },
      to: { path: '^src/server/loop/chat-engine\\.ts$' }
    },
    {
      // W4：EngineRegistry 只通过注入的 createEngine 工厂拿到引擎——若直接
      // import chat-engine 就会和 chat-engine 形成运行时环（chat-engine 构造
      // registry 时才注入工厂）。新增引擎能力应加进 TurnHost/EngineHandle 接口。
      name: 'engine-registry-no-chat-engine',
      severity: 'error',
      comment:
        'src/server/loop/engine-registry.ts MUST NOT import chat-engine.ts at runtime — chat-engine imports the registry and injects `() => new ChatEngine()` as the factory; a reverse import creates an init-order cycle (one side sees undefined at module-eval). Extend the EngineHandle interface instead.',
      from: { path: '^src/server/loop/engine-registry\\.ts$' },
      to: { path: '^src/server/loop/chat-engine\\.ts$' }
    },
    {
      // W4：SSE 是底层传输，按线分流探针由组合根 index.ts 注入（__setLineLiveProbe）。
      // 若 sse 直接 import chat-engine 就会形成 chat-engine → sse → chat-engine 环，
      // 并让"谁提供 live 判定"再次变成隐式模块副作用。
      name: 'sse-no-chat-engine',
      severity: 'error',
      comment:
        'sse.ts / sse/* MUST NOT import loop/chat-engine.ts — chat-engine is a producer on top of SSE; a reverse import creates a cycle and re-introduces implicit init-order coupling for the line-live probe. The composition root (server/index.ts) injects the probe via __setLineLiveProbe.',
      from: { path: '^src/server/(sse\\.ts|sse/)' },
      to: { path: '^src/server/loop/chat-engine\\.ts$' }
    },
    {
      // W4：SSE 是传输层，不依赖 HTTP 路由/管理面/入口——否则路由层改动会
      // 反向牵扯传输层，且容易把请求作用域状态带进全局客户端集合。
      name: 'sse-no-routes-admin-index',
      severity: 'error',
      comment:
        'sse.ts / sse/* MUST NOT import server/index.ts, admin-api.ts or routes/* — SSE sits below the HTTP/route layer (routes and index both call into SSE). A reverse dependency couples transport to request handling and risks pulling route-only modules into low-level callers. Keep SSE depending only on sse/* helpers, shared/* and leaf utils.',
      from: { path: '^src/server/(sse\\.ts|sse/)' },
      to: { path: '^src/server/(index\\.ts|admin-api\\.ts|routes/)' }
    },
    {
      // 身份领域是纯下层：不得依赖传输层 / 管理 API / 进程入口。
      name: 'line-no-transport-admin-index',
      severity: 'error',
      comment:
        'src/server/line/* is a domain module (identity resolution/persistence); it MUST NOT import SSE, admin-api, routes or the process entry — those layers depend on line/*, not the other way round. Keep line/* on environment/* + loop/line-ownership + zhishi-* packages + shared.',
      from: { path: '^src/server/line/' },
      to: { path: '^src/server/(sse\\.ts|sse/|admin-api\\.ts|index\\.ts|routes/)' }
    },
    {
      // 领域层（loop/environment/memory/task/auth）不得反向依赖进程入口 /
      // 管理 API / HTTP 路由——入口与路由是组合根/适配层，依赖方向只能向内。
      // （auth/roles 查 admin/routes.manifest 是路由元数据目录，不在禁止面内。）
      name: 'domain-no-entry-admin-routes',
      severity: 'error',
      comment:
        'Domain modules under src/server/{loop,environment,memory,task,auth} MUST NOT import server/index.ts, admin-api.ts or routes/* — the entry/admin/routes layers compose domain modules, never the reverse. A reverse edge turns the domain into a request-scoped module and risks init-order cycles through the entry. Pass data via arguments/callbacks instead.',
      from: { path: '^src/server/(loop|environment|memory|task|auth)/' },
      to: { path: '^src/server/(index\\.ts|admin-api\\.ts|routes/)' }
    }
  ],
  options: {
    doNotFollow: {
      path: ['node_modules']
    },
    exclude: {
      // GUI 构建产物（vite dist）不进依赖图——孤儿/循环规则对它无意义。
      path: '^src/gui/dist/'
    },
    // tsPreCompilationDeps: false → skip `import type` and other
    // type-only imports. Those are erased at compile time and don't
    // create a runtime dependency, so they shouldn't trigger boundary
    // rules. Without this, every shared type that lives in the wrong
    // directory shows up as a false-positive architectural violation.
    tsPreCompilationDeps: false,
    tsConfig: {
      fileName: 'tsconfig.json'
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      mainFields: ['module', 'main', 'types', 'typings']
    }
  }
};
