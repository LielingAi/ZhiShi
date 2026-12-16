# ZhiShi 架构整改方案（审计 → 迭代 → 技术方案）

> 性质：架构整改计划。依据两轮纯代码审计（未引用产品文档）。
> 目标：消除「同一域多实现 / 多入口 / 多存储」，收敛单一 owner，净删除重复复杂度。

## 0. 状态快照（2026-12-16，W0.5–W7 全部完成）

- **W0.5 完成**：`runtime-ownership.ts` 单一判定（任务/蒸馏同源）；`TaskService` 端口（蒸馏去 Rust management `/api/task` 依赖）；`cron-executor` 外移 + 组合根注入，消除 `scheduler↔cron/routes` 环。
- **W1 完成**：`admin/routes.manifest.ts` 成为「admin 路由 + ACL」单一来源（114 通用 + 18 special = 132 条）；删除 `roles.ts` 手工 `ADMIN_ROUTE_ROLE` 表；`requiredRoleFor` 查 manifest。
- **W2 完成**：`line/line-registry.ts` 提供读投影与写入口（`bindLine/persistLineMapping/removeLineMapping/retargetLineSegment/claimLineOwner/removeLineMappingsForEnv/renameLineMappingsEnvId`）；`restore/switch/fork/headless/reset/createPiSession` 的归属事务化；`chat-engine`/`line-admin`/`admin-api`/`vm-entry-migration` 无 env-sessions 直连写；双读 `assertNoDuplicateLine`；`zhishi line reconcile` + 启动自检。
- **W3 完成**：删除 Rust 任务子系统（`task.rs` / `task_scheduler.rs` / `management_api.rs` / `trust.rs`，约 7k 行）与管理 API 启动/端口注入；Node sidecar 成为唯一任务实现与调度者；删除 Node 的 `management-api.ts` 与孤儿 `loopback-response.ts`；`ZHISHI_TASK_SCHEDULER` 只剩 `node|off`（历史 `rust` 回落 node）。`cargo clippy --lib -- -D warnings` ✅。
- **W4 完成**：SSE 全拆分（routing / replay-cache / priority / transport / format / connection，`sse.ts` 221 行门面）；
  chat-engine 外置 `session-env` / `chat-helpers` / `engine-registry` / `queue-controller` / `prompt-assembler` /
  `turn-tools` / `turn-notes` / `turn-gaps` / `turn-persist` / `turn-runner`（start+run）。
- **W5 完成**：`environment/driver.ts` 统一 docker/vmware/hyperv/vbox 的 `up/down/rm/exec/ps` 与能力声明；`ps` 四源采集走 `defaultEnvironmentPsSources()`；`up` 后处理经 `onStarted` 钩子注入，保持 `environment/*` 不反向依赖 `admin-api`。
- **W6 完成**：`shared/config/*` 域拆分；SSE 事件/payload schema 单一源生成 `sse-events.generated.ts`（含 `SseEventPayloadMap`）与 Go `kinds_gen.go`/`decode_gen.go`（`Decode` 调用 `applyEventPayload`，不再手写字段抽取）；TUI 子状态拆分与 `protocol_test.go`。
- **W7 完成**：删除重复 memory 壳与 Rust 死代码（`sidecar.rs` cron 死块/会话 sidecar）；`.dependency-cruiser.cjs` 方向规则全 error；`cargo clippy --lib -- -D warnings` ✅。
- **测试基线（2.4.1 发版全绿）**：typecheck ✅；eslint(`--max-warnings=0`)+depcruise 680 modules 无违规 ✅；全量 vitest(unit+stateful) **298 files · 3570 passed · 6 skipped**（GUI 55 files / 641 passed）；coverage 60.74% stmt / 83.34% branch（GUI 纳入基数后）/ 84.51% func；Go `build`/`vet`/`test -count=1` + Rust `cargo check`/`clippy -D warnings` ✅；TUI 三探针 + Headless Chrome GUI E2E + Tauri debug 窗口 attach E2E ✅。

## 1. 审计结论

反复出现的四类结构性问题：

1. **同一域多实现**：任务系统 Rust（`task.rs` 2963 + `task_scheduler.rs` 3302 + `management_api.rs` 593）与 Node（`task/store.ts` 1160 + `ops.ts` 1000 + `scheduler.ts` 1332 + `run-ops.ts` 192）各一套，共写 `tasks.jsonl / task_runtime.json / task_runs/`。
   - Node `task/store.ts:27-33` 自述：`tasks.jsonl` 用跨进程 `.lock` 目录，**Rust 侧只有进程内 RwLock，不认该锁** → 无互斥写。
2. **同一能力多后端无接口**：`environment/` 约 1.1 万行，docker / vmware / vbox / hyperv 各自平铺 `envUp / vmEnvUp / vboxEnvUp / hypervEnvUp …`；`vm-dispatch.ts` 仅 45 行 `if` 路由，无统一 Driver。
3. **同一契约多入口**：`index.ts` 126 条 `route ===` + `admin-api.ts` 40+ `handle*` + `auth/roles.ts` 表 + CLI（`src/cli/zhishi.ts` 3127）+ TUI（`adminAPI` 35 方法接口）+ Rust `management_api`。
4. **同一状态多存储**：`env-selection.json`、`env-sessions.json`（三段键+旧键回退）、`line-ownership.json`、`sessions.json` + `sessions/`、`loop-sessions/`（双会话存储）、`memory.db`。

叠加一批 god 文件：`admin-api.ts` 5113、`sidecar.rs` 4893、`chat-engine.ts` 3211、`config-types.ts` 1523、`memory-core/store.ts` 1511、`zhishi.ts` 3127、`update.go` 2371。

## 2. 方案自身的审计（必须先修正）

### 硬伤
- **Rust task 不是死代码**：`memory/distill-runner.ts:165/889/900/917` 仍用 `managementApi('/api/task/*')`，无 Node 兜底；`distill-scheduler.ts` 在 management port 存在时把蒸馏定时器让位给 Rust。直接删 Rust task 会打断蒸馏弧。
- **SSE 不能去门面**：`broadcast` 调用点 `chat-engine` 60 处、`sse` 16 处、`index` 3 处；只能内部拆，对外保留模块级 `broadcast()`。
- **config.json 是跨语言契约**：Rust `i18n.rs / litellm_cache.rs / notification.rs / proxy_config.rs / sidecar.rs / updater.rs` 直接读；config 拆分只能拆代码、冻结 JSON 形状。

### 缺口
- 所有权判断分裂：`task/ownership.ts`（默认 node、忽略 management port）vs `distill-scheduler.rustSchedulerPresent`（management port 存在即让位）——需合并为单一 `RuntimeOwnership`。
- 迁移可观测/回滚（双读指标、快照、flag 生命周期）未定义。
- 抽象净收益门槛缺失（新接口须删除 ≥ N 份重复）。
- Go/Rust 边界无法用 depcruise（仅 TS 图）——需 clippy 可见性 / `internal` 包 / 自定义脚本。
- 性能回归面未纳入验收（冷启动、SSE 吞吐、indirection、TUI 帧/内存）。

## 3. 迭代路线

| 波次 | 目标 | 退出条件 |
|---|---|---|
| W0 护栏 | 依赖图、写者清单、四流程特征测试（env 选/切、reset/restore、task run、SSE 重连）、双读指标 | 一条命令出 import 图；四流程有 characterization test |
| W0.5 所有权统一 | `RuntimeOwnership` 单一判定 + `TaskService` 端口；distill-runner 改调 TaskService | 无 Rust 的 CLI sidecar 下蒸馏任务收集/播种可用；`managementApi('/api/task` 调用=0 |
| W1 Admin 注册表 | `routes.manifest.ts`（纯元数据）+ `routes.impl.ts`（懒加载 handler）；分派/ACL/客户端派生 | 新增操作只改 1 文件；index 无 `route ===`；roles 表删除 |
| W2 LineRegistry | 身份图谱 + `select/reset/restore/fork/share` 事务；旧文件降级投影；启动对账 | envId 与 selection/line 永一致；不变量单测绿化 |
| W3 Task 单 owner | 删 Rust task/scheduler/management task 路由；Node 唯一写者；统一锁 | 任务域一套状态机；`tasks.jsonl` 单写者 |
| W4 ChatEngine + SSE | 抽 TurnRunner/PromptAssembler/QueueController/EngineRegistry/LineSessionStore；SSE 内部拆、保留 broadcast 门面 | chat-engine < ~800 行 facade；无模块级全局注册表 |
| W5 EnvironmentDriver | 先抽 `EnvironmentService`，再定义 Driver + capabilities；统一 GuestProvisioner | 调用方只依赖接口；删除后端平铺命名 |
| W6 Config/Protocol/TUI | 拆 config 代码（JSON 冻结）；协议单源 + TS/Go 生成；TUI 子状态 + 能力接口 | 每域 < ~400 行；生成物 CI 防漂移；Model 拆分 |
| W7 删除/硬化 | 删 memory 壳、重复 updater、dead code；depcruise 升 error | 依赖规则全绿；无多写者/多实现 |

## 3.1 W0.5 详细设计（W3 前置）

- `RuntimeOwnership`：明确 `Tauri app` 与 `CLI standalone` 下任务/蒸馏/timer 各自 owner；合并现有两套判断。
- `TaskService`（Node 实现）：`list/get/create/run/arm/seed`；`distill-runner` 4 处改调它；admin task 路由改调它。
- 过渡：仅 `RuntimeOwnership=rust` 时 TaskService 委托 management API。
- 蒸馏 timer：Node owner 时启动；rust owner 时让位。
- 验收：CLI standalone 蒸馏完整可用；任务写者=1。

> 第一步（已落地）：`src/server/runtime-ownership.ts` 作为唯一判定源；`task/ownership.ts` 与
> `memory/distill-scheduler.ts` 改为消费它，行为保持不变，并新增 `runtime-ownership.unit.test.ts`
> 锁定语义。后续再在 W0.5 内部把行为真正统一（Node 兜底 + Node timer）。
>
> 第二步（已落地）：新增 `src/server/task/service.ts`（TaskService 端口）；`memory/distill-runner.ts`
> 的 task list / create-direct / run 全部改经它——缺省走 Node 侧 `task/store + ops + run-ops`
> （不再直接调用 Rust management `/api/task/*`），仅 `ZHISHI_TASK_SCHEDULER=rust` 时委托。
> 测试：`src/server/task/service.unit.test.ts`。CLI standalone（无 management port）下蒸馏任务
> 收集/播种现已可用。
>
> 收尾（已落地）：蒸馏 timer 让位改为跟随 `taskSchedulerOwner`（仅 `ZHISHI_TASK_SCHEDULER=rust` 让位）；
> `ZHISHI_MANAGEMENT_PORT` 降级为纯诊断信号。新增 `rustSchedulerPresent` 并更新
> `runtime-ownership.unit.test.ts` / `distill-scheduler.unit.test.ts`。**W0.5 完成。**
>
> 边界修正（随第二步）：`cronTurnExecutor` 从 `task/scheduler.ts` 移到 `task/cron-executor.ts`，
> 由 `index.ts` 组合根注入（`getTaskScheduler(store, executor)`）。领域层 `scheduler` 不再依赖
> 传输层 `cron/routes`，消除了 `scheduler → cron/routes → distill-runner → service → run-ops → scheduler`
> 的循环（`npm run lint:deps` 0 error）。

### 3.2 W1 完成（114 条通用路由 + ACL 单一来源；index.ts 仅剩特殊路由）

- 新增 `src/server/admin/routes.manifest.ts`：模型（6）、子代理（5）、环境（34）、档案/claims/报告（7）、
  auto-run/战役/claim/会话（12）、记忆/研究/蒸馏（7）、情报/专家（16）、信任账本（5）、任务中心（14）、
  config（2）、domain（2）、help、`intel/status`、`memory/overview`、`status`、`version` 共 114 条路由的
  `{name, role, handler}` 元数据。
  `handler` 类型为 `keyof typeof import('../admin-api')`——**编译期**校验 handler 名存在；manifest 自身不产生运行时 import。
- `routeAdminApi` 在旧 if 链前先查注册表分派；已迁入路由的旧 `route ===` 分支全部删除（单一来源）。
- 未在 `auth/roles.ts` 登记的 5 条环境 + 4 条 expert + 1 条 task 路由按**当前生效 ACL**（默认 reviewer）
  迁入，保持行为不变；是否放宽角色属安全评审，不在架构迁移内。
- 一致性测试对比 `requiredRoleFor(...)`（生效 ACL，含默认），避免“未登记路由”蒙混过关；ACL 执行仍在 `auth/roles.ts`。
- `index.ts` 现仅剩特殊路由：`line/*`、`auth/*`（静态小模块）、`model/refresh`、`readme/widget`、
  `term/*`（代理需 route 参数）、`persona/*`（退役错误）、`appcraft/*`（前缀错误）、`reload`（取 workspacePath）。
- **ACL 单一化（已落地）**：`requiredRoleFor` 改查 `ADMIN_ROUTE_MAP`，删除 `roles.ts` 的
  `ADMIN_ROUTE_ROLE` 手工表；`AuthRole` 抽到 `auth/role-types.ts`（manifest 只做类型引用，避免运行时环）。
  special 路由（line/auth/term/persona/reload/model-refresh/readme/widget）以 `special:true` 登记角色、
  分派仍由 `index.ts` 特判；`requiredRoleFor` 对未登记 admin 路由仍 fail-closed 到 reviewer。
- 待办：特殊路由的分派归置（可选，不影响 ACL 单一化）；然后进入 W2（LineRegistry）。

### 3.3 W2 进展（第一步：LineRegistry 只读投影 + 对账）

- 新增 `src/server/line/line-registry.ts`：
  - `resolveWorkspaceLine(workspace, {actor}, deps)`：workspace 选择 → envKey → 绑定线（含正/反斜杠双形态兜底），返回 `{workspace, selection, envKey, line?}`；
  - `describeLine(lineId, deps)`：loopSessionId → `{workspace, envKey, owner?, shared, updatedAt}`（解析三段式与旧两段式键）；
  - `reconcileLines(deps)`：报告 `duplicate-line` / `selection-without-line` / `line-without-ownership`。
- 只读、不改任何写入路径；三个存储（selection/env-sessions/line-ownership）经 deps 注入，测试用内存 store。
- 读点收敛（第一步）：`chat-engine.resolveSessionEnvKey` 改为调用 `LineRegistry.resolveWorkspaceSelection`，
  通过注入 `isEnvEntryValid` 保持「env 条目悬空 → 回退另一斜杠形态 → host」的既有语义（行为等价）。
- 新增 `envKeyForLine(workspace, lineId, deps)`（批量反查，可注入已加载的 env-sessions map）；`routes/sessions.ts`
  历史列表的 envKey 注解改经它（不再直接 `findEnvKeyForLoopSession`）。
- 新增只读 admin 路由 `line/reconcile`（`handleLineReconcile` → `reconcileLines()`）：运维可查身份漂移
  （重复绑定/选择悬空/线缺归属）；在 manifest 以 `special:true, role:'readonly'` 登记，分派走既有 `line/*` 静态处理。
- 写侧起步：新增 `persistLineMapping`（env-sessions 写入统一入口，可选补登 owner）；`chat-engine.persistEnvSessionLine`
  改经它（行为等价，含 token actor 才补登 owner 的语义）。另把 reset 的删映射与 share/unshare 的重挂收为
  `removeLineMapping` / `retargetLineSegment`，`chat-engine` / `line-admin` 改经这两个入口（行为等价）。
- 测试：`line-registry.unit.test.ts`（15 条，含双形态兜底、悬空 env 回退、反查、三段/两段键、三类对账）。
- **select/restore 事务化（已落地）**：`restore/switch` 的接线读改为 `resolveBoundLine`；新线铸造改 `claimLineOwner`；
  映射写改 `bindLine`（owner + 归属段决策进 LineRegistry）。`chat-engine` 不再自己算 segment。
  覆盖 headless 铸造 / reset / fork / 懒铸造 / createPiSession 的登归属；`removeLineMapping` 的归属段也由 LineRegistry 计算。
  环境删除/合并的映射批量写（`removeLineMappingsForEnv` / `renameLineMappingsEnvId`）同样统一经 LineRegistry
  （admin-api / vm-entry-migration）。
- **双读窗口（已开启）**：四个写入口（`persistLineMapping` / `removeLineMapping` / `retargetLineSegment` / `bindLine`）
  写后跑 `assertNoDuplicateLine`（默认开；`ZHISHI_LINE_DUAL_READ=0` 可关），违反只 `console.error` 不阻塞。
- **观测面接入**：`zhishi line reconcile`（CLI，`zhishi.ts`）；启动自检 `reconcileLines()`，仅对 `duplicate-line` 告警。
- 待办：① 继续收敛 admin-api / system-prompt 的 identity 读点；② `fork` 等剩余事务；③ 观察稳定后删旧散写。

### 3.4 W3 完成（任务单 owner）

- **Rust 侧删除**：`src-tauri/src/{task.rs,task_scheduler.rs,management_api.rs,trust.rs}`；`lib.rs` 移除模块声明 / `ManagedTaskStore` / 管理 API 启动；`sidecar.rs` 移除 `ZHISHI_MANAGEMENT_PORT` 注入；`provider_intent` 字段随 `ProviderIntent` 移除。经 `cargo check` 与 `cargo clippy --lib -- -D warnings` 验证。
- **Node 单 owner**：`runtime-ownership.ts` 只保留 `node|off`（`rust` 历史值 warn + 回落 node）；`TaskService` 去掉 management 委托；`run-ops` / `scheduler` 移除 rust 分支；删除 `utils/management-api.ts` 与孤儿 `utils/loopback-response.ts`。
- **结果**：任务域只剩一套实现、一个写者；`tasks.jsonl` 不再有跨语言双写与锁不对称。
- 遗留：`sidecar.rs` 中 `execute_cron_task` / `ensure_session_sidecar` 等已无调用者，暂以 `#[allow(dead_code)]` 标注，W7 物删。

### 3.5 W4 起步（SSE 重放策略外置）

- 新增 `src/server/sse/routing.ts`：`routingKeyOf` / `shouldDeliver` / `cacheKeyFor` / `parseCacheKey` /
  `shouldReplayCached`（纯函数；线探针由调用方显式传参，不再闭包读模块全局）。
- `sse.ts` 的 last-value 缓存键构造与重放过滤改经它；行为不变（此前这段内联逻辑正是「切环境后被旧线 status 覆盖 sessionId」的所在）。
- 测试：`src/server/sse/routing.unit.test.ts`（键构造/解析互逆、全局+本线重放、异线不重放）。
- 新增 `src/server/sse/replay-cache.ts`（`ReplayCache`）：last-value 缓存存储独立成类，底层 Map 可注入
  （保留 globalThis 跨 HMR/重载持久化）；`sse.ts` 只做接线。测试 `sse/replay-cache.unit.test.ts`。
- 新增 `src/server/sse/format.ts`：日志摘要/聚合（`summarizePayload`/`recordStreamingLog`/`flushStreamingLogsForBoundary`）、
  `formatSse`、`decodeMessageChunkPayload`、`heartbeatChunk`；`sse.ts` 仅 import（`sse.ts` 944 → ~640 行，原乱码注释已随之清除）。
- 新增 `src/server/sse/transport.ts`：`createSseTransport({ emitImmediate })` 封装 chunk 合并 / 大 payload 外溢 /
  时序尾链；`sse.ts` 注入 `broadcastImmediate` 并保留 `broadcast` 门面（`sse.ts` 944 → ~814 行）。
- 新增 `src/server/sse/priority.ts`：优先级表 `SSE_EVENT_PRIORITIES` + `resolvePriority`（未注册 fail-closed 到 critical）；
  `sse.ts` re-export 保持引用面；对账测试改为解析 `priority.ts`。测试 `sse/priority.unit.test.ts`。
- **探针注入已归位**：`hasLiveEngine` 由 `index.ts`（组合根）通过 `__setLineLiveProbe` 注入 sse；
  `chat-engine` 不再在模块加载期反向注册（去掉隐式初始化顺序耦合）。
- 待办：把 `createSseClient` 内的背压/队列/心跳也抽为连接侧 Transport（`sse.ts` 最终只留门面）；再继续 chat-engine 去中心化。

### 3.6 W4 续（chat-engine 环境解析外置）

- 新增 `src/server/loop/chat-helpers.ts`：`chatSendErrorStatus` / `INTERRUPTED_TURN_NOTE` / `isInterruptedTurnNote` /
  `sameMessageContent` / `PI_NO_PROVIDER_ERROR`；`chat-engine.ts` import + re-export。
- 新增 `src/server/line/session-env.ts`：`resolveSessionEnv` / `resolveInvokeLineEnvFor` /
  `resolveInvokeWorkspace` / `resolveSessionEnvKey` / `envEntryForEnvKey` / `resolveSessionEnvAnchor`。
- `chat-engine.ts` 改为 import + re-export（既有 import 面不变），本地实现删除（约 4.3KB）。
- 验证经既有 `chat-engine.unit` / `invoke-workspace` / `admin-report-export` 用例（128 passed）。
- 待办：SSE 优先级/背压/队列/合并/外溢抽 `SseTransport`；chat-engine 再抽 `EngineRegistry` / `TurnRunner` / `PromptAssembler` / `QueueController`。

### 3.7 W4 续（EngineRegistry 显式化）

- 新增 `src/server/loop/engine-registry.ts`：`EngineRegistry` 拥有 per-line 引擎 Map、per-actor 活跃线指针、启动引擎、
  空闲回收 timer、按线寻址与 `controlLineGate`；只注入 `createEngine: () => EngineHandle` 工厂，其余低层依赖直引，
  避免 `chat-engine ↔ registry` 运行时环。
- `chat-engine.ts` 删除模块级 `engines` / `activeLines` / `bootEngine` / `registryAgentDir` / `evictTimer` 与相关函数实现
  （约 8.6KB），改为 `new EngineRegistry(() => new ChatEngine())` + 薄委托；既有导出面（含 `resolveLoopEngine` /
  `isPiEngine` / `LineAddress`）保持。
- 测试：`loop/engine-registry.unit.test.ts`（假引擎：getOrCreate 缓存/markUsed、sync 重挂键、sweep 跳过 busy、
  controlLine、reset）。
- 待办：chat-engine 的 `TurnRunner` / `PromptAssembler` / `QueueController`；SSE `createSseClient` 连接侧队列/心跳。

### 3.8 W4 续（QueueController 外置）

- 新增 `src/server/loop/queue-controller.ts`：`QueueController<T>`（FIFO + steering：`pushSteering / drainSteering /
  prependFifo / shiftFifo / clear / clearAndDrain / cancel / status`）。
- `chat-engine.ts` 删除 `private queue / steering` 数组，改 `private queues = new QueueController<PiQueueItem>()`；
  stop / cancel / status / reset / promote / steering 注入 / 未赶上转 FIFO 全部改经它（事件广播仍留在引擎）。
- 测试：`loop/queue-controller.unit.test.ts`（5 条）。
- 剩余 W4：`PromptAssembler` / `TurnRunner`（类主体 turn 执行/提示拼装）；SSE `createSseClient` 连接侧队列/心跳。

### 3.9 W4 续（PromptAssembler 外置）

- 新增 `src/server/loop/prompt-assembler.ts`：`assemblePiSystemPrompt(input): Promise<{prompt, sections}>`
  （基座段 + `buildSystemPromptAppend`；输入为 env/scenario/history/precomputed/archiveSessionId + 线的 agentDir/sessionId/
  lineMission/boundSessionMetaId，不持引擎实例）。
- `chat-engine.ts` 删除 `PI_SYSTEM_PROMPT` / `buildBaseSystemPrompt` / `assemblePiSystemPrompt` 实现，方法改为薄委托；
  清理 11 个不再使用的 import。
- 测试：既有 `chat-engine.unit` 系统提示相关用例全绿（117）。
- 剩余 W4：`TurnRunner`（类主体 turn 执行：startPiTurn/runPiTurn/工具与 hook 装配/收尾 promote）；SSE `createSseClient`
  连接侧队列/心跳。

### 3.10 W4 续（TurnRunner 第一步：工具栈装配外置）

- 新增 `src/server/loop/turn-tools.ts`：`buildTurnStack(input)`（工具集 + boundary/output-guard hook 包装 +
  blockedToolNames），输入含 env/resolution/toolNames/broadcastEvents/sessionId/domain/getAnchorMessageId/
  workspaceAnchor + 引擎上下文（agentDir / pendingBgNotes）。
- `chat-engine.ts` 的 `buildTurnStack` 改为薄委托；清理 20 个不再使用的工具构造 import（tool name 常量保留）。
- 测试：chat-engine / multiline 124 passed；全量 unit/stateful 全绿。
- 剩余 W4：`TurnRunner` 主循环（`startPiTurn` / `runPiTurn` / 收尾 promote）；SSE `createSseClient` 连接侧队列/心跳。

### 3.11 W4 续（SSE 连接侧外置 — SSE 拆分收口）

- 新增 `src/server/sse/connection.ts`：`createSseConnection(ctx, onClose, opts)`（原 `createSseClient` 的背压队列 /
  chunk 合并 / 心跳 / 日志重放），全局状态（`clients` / `replayCache` / `metrics` / `bumpDropped`）经 `ctx` 注入。
- `sse.ts` 的 `createSseClient` 改为薄包装（构造 ctx + 委托）；类型 `SseClient` / `SseMetrics` 迁到 connection 并 re-export。
- `sse.ts` **1077 → 221 行**（纯门面：broadcast/broadcastImmediate、clients/metrics/probe、cache 接线）。
- 测试：SSE 全组 41 passed；全量 unit/stateful 全绿。
- 剩余 W4：`TurnRunner` 主循环（`startPiTurn` / `runPiTurn`）。

### 3.12 W4 续（turn 注记 / 缺口记录外置）

- 新增 `src/server/loop/turn-notes.ts`：`formatBgNote` / `drainBgNotes(pending, mode)`（bg 完成文案与排干）。
- 新增 `src/server/loop/turn-gaps.ts`：`recordGapEvents(failed, blockedToolNames, turnSessionId)`（幻觉工具/未知能力 → gap 事件）。
- `chat-engine.ts`：`formatBgNote` 静态方法删除、`drainBgNotes` / `recordGapEvents` 改为薄委托。
- 测试：新增 `turn-notes.unit.test.ts`（4 条）；chat-engine / 全量均绿。
- 剩余 W4：`TurnRunner` 主循环（`startPiTurn` / `runPiTurn` 主体）；它直接读写 ChatEngine 大量 private 字段
  （busy/abort/messages/streamingAssistantId/queues/meta/turn 上下文），需先定义 host 接口或 TurnContext 才能安全外移。

### 3.13 W4 续（轨迹/系统提示落盘外置）

- 新增 `src/server/loop/turn-persist.ts`：`persistTrajectory` / `persistSystemPromptRecord`（一次短退避重试 + sendLog warn）。
- `chat-engine.ts` 删除两函数实现并改 import；清理不再使用的 `sendLog` / `appendLoopSystemPrompt` / `loopSystemPromptHash` /
  `LoopSessionSystemPromptRecord` import。
- 测试：chat-engine / multiline 124 passed；全量 unit/stateful 全绿。
- 剩余 W4：`TurnRunner` 主循环（`startPiTurn` / `runPiTurn`）。已确认其依赖面：29 个 host 成员 + 约 35 个模块 import
  （`runLoop`/`mapLoopEventToSse`/`makeWindowTransform`/`estimateMessagesTokens`/`recomputeContextUsage`/工具名常量等），
  需先定义 `TurnHost` 接口再搬，不能直接 marker 搬运。

### 3.14 W4 完成（TurnRunner 主循环外置）

- 新增 `src/server/loop/turn-runner.ts`：`TurnHost` 接口 + `TurnRunner.start()` / `TurnRunner.run()`（原
  `startPiTurn` + `runPiTurn` 主体），host 通过一次 `this as unknown as TurnHost` 收口，私有字段不外露。
- 新增 `turn-constants.ts`（EMPTY_TURN 续跑常量 / SERIAL_TOOL_CALL_RULE）与 `bg-lifecycle.ts`（bg 回收挂载点），
  chat-engine 只 import/re-export。恢复并修正 `promotePiQueue`（删除脚本误吞，已从 HEAD 取回并改用 QueueController）。
- chat-engine 剥离两者后仅剩状态机/门面与其余方法；全量测试通过。
- 回归：chat-engine 117 + multiline 7；全量 unit 2610 / stateful 2897；typecheck/lint/depcruise 全绿。

- **W5 进行中**：VM 生命周期 up 已统一到 `environment/vm-drivers.ts`（`VmLifecycleDriver` + `vmDriverFor`），
  admin-api 不再手写 vmware/hyperv/vbox 嵌套三元；down/rm/ps/exec 与 GuestProvisioner 待并入。

### 3.15 W5 起步（VM 生命周期驱动接口化）

- 新增 `src/server/environment/vm-drivers.ts`：`VmLifecycleDriver { kind, up, down, rm? }` + `VM_DRIVERS` + `vmDriverFor(kind)`；
  vmware/hyperv/vbox 的 `*EnvUp / *EnvDown / *EnvRm` 收敛为同签名（vmware 不提供 rm——VM 文件是用户真实系统）。
- `admin-api`：`handleEnvironmentUp` 用 `vmDriverFor(driver).up(...)`；`handleEnvironmentDown` 的 vmware/hyperv/vbox 三分支
  合并为 `vmDriverFor(target).down(target === 'vmware' ? vmx : id)`；`handleEnvironmentRm` 直连路径改 `.rm!(id)`。
  可注入测试点（`rmVmEntityOpsImpl`）保持不变。
- 新增测试 `environment/vm-drivers.unit.test.ts`（up/down/rm 能力映射）。
- 待办：ps/exec 并入驱动；抽含 docker 的 `EnvironmentDriver` + capability；统一 `GuestProvisioner`（ssh/plink/keyscan/provision）。

### 3.16 W7 起步（Rust 死代码清理）

- 删除 `src-tauri/src/sidecar.rs` 中因任务子系统移除而失效的 cron 执行块（约 14.8KB）：
  `CronExecutePayload` / `ProviderEnv` / `CronExecuteResponse` / `ScheduledTaskExecute*` / `execute_scheduled_task` /
  `execute_cron_task`（及其残留 derive 属性）。
- `cargo clippy --lib -- -D warnings` ✅ 通过。随后继续清理：删除同样无调用者的 `ensure_session_sidecar`（薄包装，
  保留仍在用的 `ensure_session_sidecar_with_runtime_override`）与 `release_session_sidecar`；`EnsureSidecarResult`
  结构体保留（内部仍用）。`sidecar.rs` 已无 `W3 暂留` 死代码标注（4893 → 4447 行）。
- **memory re-export 壳清理（完成）**：删除纯 re-export 壳 `src/server/memory/{trust,distill,distill-research,store}.ts`，
  40 个文件改为直接引用 `zhishi-memory-core/{store,trust,distill,distill-research}`。
  `store.ts` 的加载副作用（注册 sqlite 路径探测 / expert_refs 校验）显式化为
  `server/memory/register-host-ports.ts`：`server/index.ts` 模块加载时调用；测试经 `vitest.config.ts` 的
  `setupFiles: ['src/test/setup-memory-ports.ts']` 调用。`src/server/memory/` 只剩实际实现（distill-runner/scheduler/recall-injection）与注册模块。
- **方向规则（升 error）**：`.dependency-cruiser.cjs` 新增 6 条边界规则并设为 error：
  `line-domain-no-chat-engine`、`engine-registry-no-chat-engine`、`sse-no-chat-engine`、`sse-no-routes-admin-index`、
  `line-no-transport-admin-index`、`domain-no-entry-admin-routes`。`npm run lint:deps` 0 error
  （仅剩既有 `shared/constants.ts` orphan warning——该文件仍由 `sync-version.js` 维护，不删）。
- **W7 完成**。

### 3.17 W5 续（EnvironmentDriver：docker+VM 统一 down/能力）

- 新增 `src/server/environment/driver.ts`：`EnvironmentDriver { kind, capabilities, down(target) }` +
  `environmentDriverFor(kind)`，统一 docker / vmware / hyperv / vbox；`capabilities` 显式声明差异：
  docker（up/down/rm/exec/ps/rebuild/reset）、vmware（up/down/exec/ps/snapshot/rollback）、hyperv/vbox（up/down/rm/exec/ps）。
- `admin-api.handleEnvironmentDown` 的 VM/docker 分支合并为 `environmentDriverFor(target).down(...)`；
  `__setEnvDownForTests` 转发到 driver 的 `__setDockerDownForTests`（测试注入保持）。
- 测试：`environment/driver.unit.test.ts`。
- 剩余 W5：up/rm/ps/exec 全部并入环境驱动（docker up/rm、ps 聚合仍各自直连）、GuestProvisioner。

### 3.18 W6 起步（config-types 域拆分 — 完成）

- 拆出 5 个域文件（`src/shared/config/`）：`intel.ts`、`auto-run.ts`、`environment.ts`、`provider.ts`
  （PermissionMode/ModelEntity/ModelAliases/Provider/Project/ProviderVerifyStatus/ProxySettings 等）、`app.ts`（AppConfig）。
- `src/shared/config-types.ts` 变为纯 barrel（`export * from './config/*'`，~10 行；原 ~790 行）；既有导入路径不变；
  `environment.ts` 对 `ModelEntity/Provider` 改为直引 `./provider`（无 barrel 环）。
- 注意：`app.ts` 中 `import('../types/agent')` 相对路径随文件搬迁调整为 `../types/agent`。
- 全量 unit / stateful 全绿。剩余 W6：`utils/admin-config.ts` 读写层按域拆、Protocol 单源生成、TUI 子状态。

### 3.19 W6 续（admin-config 存储层拆分）

- 新增 `src/server/utils/config-store.ts`：配置存储底层——路径、锁、`ConfigBusyError`、`AdminAppConfig`/`AgentConfigSlim`/
  `ChannelConfigSlim`/`ProjectSlim`、`loadConfig`、`withConfigLock`、`atomicModifyConfig`、`loadProjects`（含写盘 fsync 助手）。
- `src/server/utils/admin-config.ts` 保留 provider / workspace 解析（`findProvider`、`resolveProviderEnv`、
  `resolveWorkspaceConfig` 等），并 `export * from './config-store'`——既有 `from './utils/admin-config'` 导入零改动。
- 无环：admin-config → config-store（单向下层）。全量 unit/stateful 全绿。

### 3.20 W6 续（admin-config provider / workspace 分家）

- 新增 `src/server/utils/workspace-config.ts`：`findAgentByWorkspacePath` / `decodeProviderEnvSnapshot` /
  `WorkspaceResolvedConfig` / `resolveWorkspaceConfig`（依赖 `config-store` + `admin-config` 的 provider 解析，单向下层）。
- `src/server/utils/admin-config.ts` 只保留 provider 解析（`findProvider` / `getAllEffectiveProviders` / `resolveProviderEnv` 等）；
  消费方 `cron/routes`、`agent-session` 及三处测试改为从 `workspace-config` 导入。
- 文件行数：admin-config 1155 → 352 / workspace-config 325 / config-store 456（三个内聚层）。
- **W6 Config 拆分完成**（`shared/config/*` 域类型 + `config-store` / `admin-config` / `workspace-config`）；剩余 W6：Protocol 单源、TUI 子状态。

### 3.21 W6 续（TUI 子状态化第一刀）

- 新增 `src/tui/internal/app/state_conn.go`（`connState`：Server/Client/Sub/Connected/StreamErr/SessionID/
  SessionTitle/Mission/Bg/SessionSt/LastErr/LastNotice/SubGen）与 `state_stream.go`（`streamState`：Store/Cursor/
  PendingUserEcho/CursorTouched/OnlyFailed/ScrollLines/StreamSeq/NoteSeq/ToolStarted）。
- `Model` 以**匿名嵌入**持有两者（字段提升）：`m.Server` / `m.Store` / `m.ScrollLines` 等既有访问零改动；
  `NewModel` 复合字面量改为构造 `connState{...}` / `streamState{...}`，并把 Bg/PendingUserEcho/ToolStarted/SessionSt 默认值挪入。
- 续（第二刀）：再分三组匿名嵌入——`state_overlay.go`（`overlayState`：Overlays/Choices）、`state_input.go`
  （`inputState`：Input/Menu/PendingImages/PermissionMode/At*/粘贴突发检测/PasteOverflow）、`state_status.go`
  （`statusState`：ModelID/Context*/TurnDuration/EventCounts/UsageTokens/TaskStarted/Now/Ticking/Queued/Subagents/AutoRun）。
  Model 现由 5 个子状态（conn/stream/overlay/input/status）+ 布局/缓存/管理面/生命周期字段组成；`NewModel` 逐项初始化。
- 测试：`state_test.go`（提升读写落到各子状态、默认 map 初始化）。
- 续（第三刀，命令层）：新增 `src/tui/internal/app/commands.go`（~430 行）——`healthCmd` / `newSessionCmd` /
  `subscribeCmd` / `waitForEvent` / `sendCmd` / `stopCmd` / `noticeCmd` / `tickCmd` / `writeTempCmd` / `openCmd` /
  `copyCmd` / `osc52` / `loadEnvironmentsCmd` / `loadSessionsCmd` / `loadTasksCmd` / `loadWireCmd` /
  `modelRefreshCmd` / `loadArchiveCmd` 等纯 cmd 构造与行格式化 helper；`update.go` 2371 → ~1900 行。
- 续（第四刀，事件归约）：新增 `src/tui/internal/app/events.go`（416 行）——`handleWire` / 事件归约段
  （`applyEvent` / `applySnapshot` / `applyWireMessage` / `appendAssistant` / `finalizeAssistant` / `finishTool` /
  `toolExitFailed` / `ensureLive` / `addNotice` / `assistantID` / `thinkingID`）与 `rotAssistantSegment` / `addLocalUserEcho`；
  `update.go` 1928 → 1528 行（剩 Update / 按键 / 鼠标 / 滚动 / 布局 / overlay 打开 / 会话动作）。
- 续（第五刀，按键/鼠标）：`handleKey` 拆到 `key_handler.go`（347 行；原 `keys.go` 是 keymap 定义，保持不动）；
  `handleMouse`/`handleLeftMouse`/`selectedText`/`absInt`/`stripANSI` 拆到 `mouse.go`（168 行）。
  `update.go` 1928 → **1034 行**（剩 `Init`/`Update` 调度、overlay 入口、会话动作、滚动/布局/胶水）。
- 续（第六刀，overlay/流操作）：`openEnvOverlay`…`openHistoryOverlay` + `refreshOpenArchive` 拆到 `overlays_open.go`（59 行）；
  `ensureCursorVisible`…`layout`（含 target/copy/toggle/scroll/paste 拆分/afterLineSwitch/clearTranscript）拆到
  `stream_ops.go`（276 行）。`update.go` 1034 → **719 行**（仅剩 `Init`/`Update` 调度、`reconnect`、`New`/`teaModel`、`bgLabel`）。
- 剩余 W6：Protocol 单一 schema 生成 TS/Go。

### 3.22 W6 收尾（Protocol 事件名单一源 + 生成）

- 单一源 `src/shared/sse-events.json`：36 个 SSE 事件的 `{name, goConst}`。
- 生成器 `scripts/build/gen-sse-events.mjs`（`npm run gen:sse-events`）产出：
  - `src/tui/internal/protocol/kinds_gen.go`（Go `Kind` 常量；`protocol.go` 已删除手写 const 块）；
  - `src/shared/sse-events.generated.ts`（`SSE_EVENT_NAMES` + `SseEventName` 联合类型）。
- `server/sse/priority.ts` 表按 `Record<SseEventName, SseEventPriority>` 强类型标注——事件增删不同步直接编译失败。
- 契约测试 `src/server/sse/sse-events-contract.unit.test.ts`：manifest 唯一性、生成 TS == priority 键集、生成 Go 常量一致、
  `protocol.go` 不再手写 Kind 常量。
- **后续已完成（2.4.0）**：payload 字段逐事件 schema 生成落地——`sse-events.json` 为 36 事件带字段级 schema（类型/必填/可空/嵌套/Go 字段映射），生成 `SseEventPayloadMap` 与 Go `decode_gen.go`（`protocol.go::Decode` 改为 `applyEventPayload`，移除手写字段抽取/`budgetField`/`nestedStrField`）；新增 `protocol_test.go` 与契约断言。

### 3.23 W5 续（exec 统一进 EnvironmentDriver）

- `environment/driver.ts` 增加 `environmentExecDriverFor(entry)`：kind=vm → `vmGuestExec`（guest 通道，
  guestPassword 瞬传）；docker/ssh/local → `execInEnvironment`（统一执行通道）。
  `__setEnvExecForTests` 迁入 driver，admin 同名导出转发（测试注入不变）。
- `admin-api.handleEnvironmentExec` 去掉 vm/非-vm 分支，统一 `environmentExecDriverFor(entry).exec(...)`；
  清理 `vmGuestExec` import。
- 测试：`driver.unit.test.ts` 增加非 VM exec 注入用例。
- **W5 收尾（已完成，见状态快照）**：`up` 配方后处理经 `EnvironmentDriver.up({ onStarted })` 注入；`ps` 四源聚合经 `EnvironmentDriver.ps()` + `defaultEnvironmentPsSources()`；`GuestProvisioner` 相关逻辑已集中在 `vm-adopt.ts`（ssh/plink/keyscan/ensureKeyMaterial）。

### 3.24 W6 续（优先级并入 Protocol 单一源）

- `src/shared/sse-events.json` 每个事件增加 `priority`；生成器产出 `SSE_EVENT_PRIORITIES` + `SseEventPriority`。
- `server/sse/priority.ts` 删除手工优先级表（126 → ~30 行），只保留 `resolvePriority`（未注册 fail-closed）与 re-export。
- `sse-whitelist-crosscheck` 改读 manifest；契约测试新增“生成优先级 == manifest 逐条一致”。
- 全量 unit/stateful 全绿。

## 4. 关键技术方案（接口要点）

### LineRegistry
```ts
interface LineRegistry {
  select(ws: string, envKey: string, actor?: string): Promise<LineId>;
  reset(lineId: LineId): Promise<LineId>;
  restore(ws: string, actor?: string): Promise<LineId | null>;
  fork(lineId: LineId, atMsgId: string): Promise<LineId>;
  share(lineId: LineId): Promise<void>;
  reconcile(): Promise<ReconcileReport>;
}
```
不变量：一条 lineId 只属一个 (workspace, envKey, segment)；selection→line 存在；meta↔line 1:1；切换后 envId==envKey。保留 `selectionPath` 等测试注入点。

### ChatEngine 拆分
`LineSessionStore / TurnRunner / PromptAssembler / QueueController / EngineRegistry / ChatEngine(facade)`；`EngineRegistry` 显式对象注入 `RoutingPolicy`，删除 `__setLineLiveProbe` 反边。

### SSE
`SseTransport`（优先级/背压/合并/外溢）+ `RoutingPolicy`（注入线目录）+ `ReplayCache`（只本线+全局）；对外保留 `broadcast()`。

### EnvironmentDriver
```ts
interface EnvironmentDriver {
  kind: 'docker' | 'vmware' | 'hyperv' | 'vbox';
  capabilities: ReadonlySet<EnvCapability>;
  up(ctx, recipe, inst): Promise<Instance>;
  down(ctx, inst): Promise<void>;
  rm? / reset? / rebuild? / snapshot? / ps(ctx) / exec?(ctx, inst, cmd);
}
```
调用方用 `service.supports(cap)`；新增后端 = 新 Driver 文件。

### Admin 注册表
```ts
interface AdminRoute<P, R> {
  name: string;
  role: 'readonly' | 'operator' | 'reviewer';
  schema: ZodType<P>;
  handler(p: P, ctx: AdminCtx): R | Promise<R>;
  chunk?(): Promise<Module>;
}
```
manifest 供构建脚本生成客户端类型；impl 懒加载保冷启动。

### Protocol
单一 schema → 生成 TS（server/cli）与 Go（tui/protocol）；CI diff 失败即红；`go build` 不依赖 codegen。

## 5. 度量与验收

- owner 数=1、写者数=1、契约源数=1、新增操作改动文件数 1–2。
- stateful 测试占比下降。
- 每波次 净删除行数 ≥ 新增抽象行数。
- 性能：冷启动、SSE 吞吐、TUI 帧/内存基线对比。

## 6. 回滚与风险

- 持久化迁移：文件快照 + 双读窗口 + 单写开关。
- 删除型（W3/W7）：先只读闸 + golden 测试，再删，留一个 release 的 flag。
- 拆分类（W4/W5）：旧导出 re-export 过渡，金丝雀灰度。
- 边界规则（W7）：先 warn 清违例再升 error。

## 7. 首个 Sprint

1. W0：依赖图 + depcruise 方向规则(warn) + 四流程特征测试 + 写者清单。
2. W0.5 起步：定义 `RuntimeOwnership` + `TaskService` 接口；把 `distill-runner` 的 task 调用改到 TaskService（Node 实现）。
3. W1 第一批：Admin manifest/impl 骨架 + 迁 8 个只读路由（model/list、status、config/get、environment/list、agent/list、memory/overview、intel/status、version）。
4. W2 定义：LineRegistry 接口 + 不变量单测（暂不改存储）。

## 8. 范围与限制

- 依据：Rust `src-tauri/src`、`server/{loop,task,memory,environment,auth}`、`cli`、`shared`、`tui` 子包、`.dependency-cruiser.cjs`。
- 未做：Rust 编译/clippy、真实并发压测。落地需可写 agent。
