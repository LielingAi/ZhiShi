# Changelog



All notable changes to this project will be documented in this file.



The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),

and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).



---



## [Unreleased]

## [2.4.3] - 2026-12-23

> **桌面 GUI 视觉与文案收口**：Research Console（仪器感 2.0）设计语言落盘 + 主界面/正门/弹窗全量文案去实现术语。纯前端表现层改动，无协议/存储变更。

### Changed
- **视觉设计收口（Research Console / 仪器感 2.0）**：
  - 设计令牌单一来源：深色四阶表面 + 浅色主题独立色板（强调色按白底 WCAG AA 重新取值）；统一字号/行高/间距/圆角/阴影/焦点环，补 `color-scheme` 与主题化滚动条，清除遗留 GitHub 硬编码色与未定义 `--accent`。
  - 组件语言重构：按钮三档（ghost / primary / danger）、chip 与 badge 去常态边框改语义 tint、列表行统一小圆角；会话流去除聊天气泡，用户操作记录（amber 左轨）与助手结论（cyan 左轨）同构；越界确认模态改为唯一红框、决策模态琥珀；移除常驻 pulse 动画（状态点/待决策/流式光标）。
  - 统一模态壳（`m-head/m-body/m-actions`）与 Overlay/命令中枢/设置/历史/侧栏/正门/环境面板的层级；修复正门底部按钮被 `.envbar` 规则覆盖、合并/清理弹窗套用未定义类导致样式丢失、设置页「未设置」误标绿色、CSS 注释触发构建警告等问题。
  - 新增单色 SVG 图标集 `Icon.tsx`（14px / 1.75 描边 / currentColor），替换 Menubar、StatusBar、InputArea、EnvSidebar、GatePage、HistoryPanel、PeekView、AutoRun、DecisionModal、TurnView、SessionTabs、Markdown 中的彩色 emoji；预绘制背景与 `--bg` 对齐。
- **文案收口（去实现术语 + 一概念一词）**：
  - 顶栏/状态栏/输入区：`配置`→`设置`、`auto loop`→`自动循环`、`研究`→`档案`、`决策待答`→`待决策`；`形态：未选择`、`上下文 X%`、`0 tok`、`模型：未选择`、`线 未开线`、`权限：逐项审批 / 全自主`、`向「本机」提问…`；`sidecar`→`本地服务`、`重试`→`重试连接`、环境显示名替代 `local/宿主` 原始 key。
  - 正门与环境菜单：`启动环境`、`停止环境…`、`重新检测能力`、`安装缺失工具（缺 N 项）…`、`编辑连接信息…`；合并/清理弹窗改为用户语言（移除 `environment/*` API 名），`僵尸环境/台账/有损/护栏` 等内部词退出主界面；引导/页脚/空态文案重写。
  - 决策/越界/历史/设置/自动循环/任务/研究/attach/系统面板：移除 `PATCH`、`wire transcript`、`task/*`、`campaign/*`、`line/*`、`environment/*` 等 API 与字段名；`配置 Key`→`配置密钥`、`刷新目录`→`刷新模型列表`、`验证`→`测试连接`、`已配 key`→`已配置`；toast、回执、tooltip 统一为有主语的中文短句。

### Tests
- GUI：`gui-dom` 组件测试 5 通过（`InputArea` 权限按钮断言同步新文案）；GUI 模型/客户端单测 646 通过；`tsc --noEmit`、ESLint、`build:gui` 通过；Headless Edge 截图复核正门、会话页（深/浅主题）与设置页。
- 全量 `npm test`（Node 26 本机）：303/305 文件通过、3582/3588 通过、6 跳过；2 个失败文件均为本机环境限制（jsdom `localStorage` 垫片需 `--localstorage-file`、`better-sqlite3` 缺 Node 26 原生绑定），非本版代码回归。

## [2.4.2] - 2026-12-21

### Added
- **工作区配置完整 CRUD**：新增 `agent/add`、`agent/remove` 路由（config.json `agents[]`，校验 id/绝对 workspacePath/permissionMode/重复 id）与 GUI 新建配置模态、行内二次确认删除。
- **长耗时操作进度/取消**：新增环境作业化 API `environment/job/start|status|cancel|list`（内存作业表 + 日志/阶段/取消信号）；`environment/build`、`environment/install` 支持 `onProgress`/`AbortSignal`（子进程 `subprocess.signal` 可终止、VM ISO 下载可中止）；GUI 环境工具链显示阶段/日志/取消按钮，文件上传（XHR 百分比）/回收（流式读取 + AbortController）支持取消。
- **GUI 自动化测试**：新增 jsdom 组件测试项目 `gui-dom`（`InputArea` 图片/权限、`AgentTab` 新建配置）；固化 `scripts/test/gui-e2e.mjs`（Headless Chrome/CDP，自动隔离 sidecar/preview，覆盖正门切换、图片附件、权限、多标签、任务/环境/设置/治理页签）；`scripts/test/windows-installer-e2e.ps1` 验证便携 ZIP/NSIS 静默安装卸载与内置 node/server/CLI/pty-runtime。
- **多标签会话**：新增 `SessionTabs` 与持久化标签模型（`zhishi.sessionTabs`）；`/sessions/switch` 支持为新空线补建 metadata 并绑定 loopSessionId；支持 `＋ 新会话`、切换、关闭（不删线）。
- **真正多窗口独立会话**：新增 Tauri 命令 `open_session_window` / `get_window_label`，菜单栏「❐ 新窗口」打开独立 WebView 窗口；次要窗口自建独立 loop 线（`/sessions/new`），`GuiSidecarClient.lineSessionId` 自动把 `sessionId` 注入 `/chat/*`、`/session/*`、`/sessions/fork` 与全部 admin 请求（显式字段优先），SSE 走 `/chat/stream?sessionId=<线>&attach=1` 按线订阅；次要窗口隐藏主窗口会话标签。
- **报告与档案增强**：`report/export` 回包新增 `findings` 摘要（id/title/status/evidenceCount/severity/cvss），报告结果模态展示严重度分布与漏洞清单；档案新增时间线（实体创建/更新 + 纠正记录）与研究简报 Markdown 导出。
- **性能与健壮性**：GUI 懒加载 Settings/Attach/History 页面；Vite manualChunks 拆分 react/markdown/xterm（消除 >500KB 单 chunk 告警）；连接失败自动重试（最多 20 次/1.5s）；任务排期变更经叶子 hook 触发调度器 bounce；任务终态/阻塞/结束条件桌面通知（Win Toast / mac osascript / Linux notify-send，组合根注入）；任务超时通过 AbortSignal 通知执行器取消并丢弃迟到结果。
- **架构收口**：`useGuiStore.ts` 拆出 `store/task-slice.ts`（任务中心）与 `store/line-slice.ts`（多标签/切线/共享）；`admin-api.ts` 拆出 `admin-agent.ts`（工作区配置）与 `admin-model.ts`（模型/provider handlers）；`cli/zhishi.ts` 拆出 `cli/format.ts`（输出格式化 helpers，约 430 行）；环境作业/通知/hooks 独立模块；`admin-api.ts` 从 5035→约 4780 行、`cli/zhishi.ts` 从 3145→约 2710 行；`src-tauri/src/sidecar.rs` 拆出 `sidecar/sidecar_util.rs`（进程终止/Node与脚本发现/健康等待约 570 行，4000+→约 3870 行）。历史文档补充 2.4.x 校正横幅与 roadmap 状态注记。

### Fixed
- **多标签切换陈旧会话**：切换标签遇到 `Session not found` 时先查 `/sessions` 把旧 metadata UUID 映射为 `loopSessionId` 重试；线确已清理则自动移除陈旧标签并提示，保留当前活跃线；新建标签保留“新线 …”名称。
- **GUI 多窗口按线寻址**：`GuiSidecarClient.lineSessionId` 注入 `sessionId` 且 SSE 显式 `sessionId&attach=1` 订阅；次要窗口自动建独立线并隐藏主窗口标签。
- **Windows 安装包**：便携 ZIP 补齐 `pty-runtime`（attach 终端），NSIS/便携包新增 `npm run test:installer` 静默安装卸载与内置 node/server/CLI/pty 验证；`sidecar.rs` 拆出 `sidecar_util.rs`。
- **任务调度 TODO 清理**：排期变更经叶子 hook 触发调度器 bounce；超时通过 AbortSignal 取消执行器并丢弃迟到结果；任务终态/阻塞/结束条件接入桌面通知。

### Tests
- `npm test`：**305 files / 3588 passed / 6 skipped / 0 failed**（含 `gui-dom` 组件测试、jobs/hooks/tabs/timeline/briefMarkdown/多窗口 line-scope 用例）；`npm run test:gui-e2e` 与 `npm run test:installer` 通过；`typecheck` / `lint`（697 modules 无依赖违规）/ `build:gui` / `build:server` / `build:cli` 通过；`cargo clippy --lib -- -D warnings` 与 `cargo test --lib`（143 passed）通过；TUI 探针三件套 + line reconcile 通过。

## [2.4.1] - 2026-12-16

> **桌面 GUI 恢复 + 2.4 GUI 缺口补齐**：2.1 删除的桌面 GUI 以 v2.0.8 为基线恢复（Tauri v2 + React），补齐 2.4 服务端/TUI 已有能力，并修复启动竞态与旧语义残留。

### Added
- **桌面 GUI 恢复**：恢复 `src/gui/**`（React/Vite/Tailwind/xterm/react-markdown 等 144 文件）、Tauri `main` 窗口（`frontendDist=../src/gui/dist`、`create:false` 由 `lib.rs` 创建、`webview_cache` 版本化 WebView2 缓存）、`build:gui` / `dev:gui` 脚本与前端依赖；恢复 attach 交互终端（`term-pty.ts` + `@lydell/node-pty` + `/api/admin/environment/term` WS + 路由角色登记 + Windows 构建预装 `pty-runtime`）；恢复 `get_sidecar_port` 与 dialog 插件。
- **会话能力对齐 TUI**：输入区图片附件（png/jpg/gif/webp ≤8MB、最多 8 张、支持粘贴/缩略图/移除，`/chat/send` 携带 `images`）；权限模式 `auto` / `fullAgency` 切换并随消息发送 `permissionMode`（localStorage 持久化）。
- **任务中心完整化**：新建任务（直接创建/对齐线创建，执行模式/cron/interval/依赖/模型覆盖）；任务治理模态（`task/read-doc|write-doc|update|update-status|append-session`）；行内派发/重跑/文档/归档/二次确认删除，保留验收（`task/accept`）。
- **环境管理补齐**：环境工具链模态（`environment/engines` 探测、`environment/install` 安装 docker/hyperv/msvc/sdk/windbg、`environment/build` VM 模板构建、`environment/image-remove` 镜像移除、环境文件上传 `/api/files/upload` 与回收 `environment/extract-file` + `/refs/:id`）；ssh/vm 编辑字段（`environment/set`）。
- **设置与治理补齐**：新增/扩展页签——模型刷新目录（`model/refresh`）与自定义供应商 `serialToolCalls`；「工作区配置」页签（原 Agent 文案更名，`agent/list|show|enable|disable|set`，明确为 `config.json agents[]` 而非 AI 子代理）；专家编辑（`expert/update`）与研究事件晋升（`expert/promote-prefill`）；研究记录（`research/log`、`research/distilled`、`distill/run`、`domain/check`）；治理（`trust/event|reset|import`、`claims/read`）；系统页（`status`/`version`/`help`/`reload`、通用 `config/get|set`、`readme/widget`）；历史线 `＋ 新线`（`/sessions/new`）；auto-run 终态详情（`auto-run/show`）与清理（`auto-run/clear`）。
- **报告/档案增强**：`/export` 结果模态展示结构化回执 + `report.zip` 下载；档案 finding 展示严重度/CVSS/资产/影响/修复建议；研究简报（靠得住 / 还缺什么 / 已排除的路）。
- **文档与发布**：README 更新为桌面 GUI + TUI/CLI 双形态（GUI 安装直接指向 Releases）；同步 CLAUDE.md、docs/user-guide.md、docs/roadmap.md、docs/spec/windows-release-build.md、docs/design/architecture-remediation-plan.md；新增 `assets/gui.png` 展示。

### Changed
- 顶部菜单栏新增 `⚙ 配置` 主入口按钮（`openSettingsTab('model')`）；设置页导航 `Agent` 更名「工作区配置」，文案明确与 AI 子代理区分。
- `/export` 对齐 2.2 语义：取消脱敏导出，不再发送/展示 `sanitize`（旧 `/export sanitize` 兼容并提示语义已取消）。
- `@tauri-apps/plugin-dialog` 锁定 2.7.2 与 Rust `tauri-plugin-dialog 2.7.2` 对齐，消除 Tauri 版本告警；`Cargo.lock` 补齐 2.4.x 版本号。
- 恢复的 GUI 测试/构建接入：`npm test` 纳入 `src/gui/**/*.test.ts`（55 文件 641 用例）；`npm run build:gui` 进入 Tauri `beforeBuildCommand`。

### Fixed
- **GUI 启动环境列表为空**：Tauri 端口文件早于 sidecar deferred init 就绪时首轮 `refreshSidebar()` 撞 503 且 `Promise.allSettled` 静默吞错；现于 `chat:init` 后再次刷新环境列表，真实数据 10 个环境正常显示。
- 修复 `toolReadme` 请求路由（`readme/widget`）、研究任务类型选项改为共享 `RESEARCH_TASK_KINDS/OUTCOMES/BUG_CLASSES`；`reconcile`/记忆提醒展示补齐服务端字段。

### Tests
- `npm test`：**298 files / 3570 passed / 6 skipped / 0 failed**（GUI 55 files / 641 passed）。
- `npm run typecheck`、`npm run lint`（eslint `--max-warnings=0` + depcruise 680 modules 无违规）、`npm run build:gui`、Go `build/vet/test -count=1`、Rust `cargo check`/`clippy --lib -- -D warnings` 全绿。
- 自动 TUI 探针（`--probe` / `--probe-overlays` / `--probe-m2b` + line reconcile）通过；自动 GUI Headless Chrome/CDP E2E 覆盖正门/环境切换、图片附件、权限切换、环境工具链、任务创建/文档、Agent/系统/研究/专家/治理页签、导出模态；Tauri debug 窗口 attach 终端 E2E（cmd.exe 正常输出）通过。

## [2.4.0] - 2026-12-16

> **架构整改与协议单一源**：任务调度/蒸馏单所有者、管理面与聊天引擎/SSE/TUI 模块化拆分、环境驱动统一、SSE payload 字段 schema 生成（TS 类型 + Go 解码），全部保持既有外部行为。

### Changed
- **任务与蒸馏单所有者**：`task/service.ts`、`cron-executor.ts` 收敛任务与定时执行；`taskSchedulerOwner` 仅 `node|off`；删除 Rust 侧旧任务调度器 / 管理 API / trust 实现与 `ZHISHI_MANAGEMENT_PORT`，消除双调度与端口竞争。
- **管理路由清单化**：新增 `admin/routes.manifest.ts`（132 条路由 handler 编译期校验 + 角色默认 `reviewer`），`server/index.ts` 分派链收敛到特殊路由分支，降低漏注册与权限漂移风险。
- **线路绑定统一**：`line/line-registry.ts` 统一线路解析/绑定/重定向/对账，admin、CLI、启动自检共用同一入口。
- **SSE 与聊天引擎拆分**：`sse.ts` 拆为 `sse/{routing,replay-cache,priority,transport,format,connection}.ts`；`chat-engine.ts` 拆出 `engine-registry`、`turn-runner`、`turn-tools`、`prompt-assembler`、`queue-controller`、`bg-lifecycle` 等模块，降低回归面。
- **配置与协议单一源**：`shared/config/*` 按域拆分配置类型；SSE 事件契约由 `shared/sse-events.json` 单一源生成 TS 事件/优先级、TS payload 类型映射（`SseEventPayloadMap`）与 Go `decode_gen.go`（`Decode` 不再手写字段抽取）。

### Added
- **环境驱动统一**：`environment/driver.ts` 统一 docker/vmware/hyperv/vbox 的 `up/down/rm/exec/ps` 与能力声明，`ps` 四源采集与 `up` 后处理经驱动层编排，测试可注入不真连引擎。
- **协议 payload schema**：全部 36 个 SSE 事件带字段级 schema（可选/可空/嵌套/Go 字段映射），新增 TS `SsePayload*` 类型与 Go 协议解码单测。
- **内存核心直连**：服务端记忆/蒸馏/信任逻辑直接复用 `zhishi-memory-core`，删除重复实现与宿主端口重复封装。

### Tests
- 新增/更新契约、驱动、任务服务、队列控制、引擎注册、协议解码、TUI 状态等单测与集成测试；`npm test` 241 files / 2909 passed / 6 skipped；Go TUI 全包测试与 TUI `--probe` / `--probe-overlays` / `--probe-m2b` 自动探针通过。

## [2.3.0] - 2026-12-10

> **换环境/切线/重置后的会话隔离修复**：修好“我发的和显示的不一样”“`you` 消失”“切到 local 后仍跑在 host 线、没有 `env_exec`”。

### Fixed
- **TUI 过期订阅帧串线**：`EventMsg` 增加订阅代次（generation），换线/换环境/`/reset` 后 `SubGen++`，旧订阅残留的 SSE 帧一律丢弃；`subscribedMsg` 忽略迟到的旧代次订阅。修复旧线冷历史把 `msg:<id>` 写回新会话块表、与同 id 冲突导致用户消息显示成旧内容、`you` 块消失的问题。
- **新建会话不再残留并行订阅**：`newSessionMsg` 统一走 `reconnect()`（关旧流 + 代次自增）。
- **切换环境后 `env_exec` 丢失**：SSE last-value 缓存重放 `chat:status` 时，带线订阅者只收「本线 + 全局」状态，别的线（哪怕无 live 引擎）不再重放；修复切到新线后被旧线 `sessionId` 覆盖、后续 `/chat/send` 又发回旧线、`envId=none` 无 `env_exec` 的问题。
- **TUI `chat:status` 不再改当前订阅线**：只在本线或空线时采纳 `sessionId`，避免被旧线状态顶替。

### Tests
- 新增 `src/tui/internal/app/eventmsg_gen_test.go`（过期帧不落块、当前帧正常）。
- 新增 `src/server/sse-line-routing.unit.test.ts` 用例（旧线无 live 引擎时其 `chat:status` 也不重放）。

## [2.2.11] - 2026-11-05

> **工作记忆形态修复：目录卡不再吃掉正文**。长会话里「先对账、再对账、永远对账」的空转，根因是窗口里 64% 是「段#N 已沉淀，原文在第 X 行」的目录卡，正文只剩 2.5k token——模型除了 recall 没有别的可做。四项一起改。

### Changed
- **按 token 切段**：`MAX_SEGMENT_TOKENS = 3000` 成为主口径（`MAX_SEGMENT_MESSAGES` 12 → 40 退为硬顶）。切点仍只在工具轮边界，toolResult 永不作起点。
- **指针卡合并**：相邻被挤出的段合成一张目录卡（上限 12 段 / 200 行，200 是 recall 单次跨度上限），带段号区间与行区间。
- **工作记忆比率 0.25 → 0.4**：200k 窗口的预算从 50k 提到 80k。
- **recall 取回钉住**（新增 `recall-pins.ts`）：取回的行区间换算成消息下标钉住，命中段强制保留且不参与剪枝；TTL 20 分钟、最多 4 条、reset 清空。

### 实测（同一条 3488 条消息的真实会话，离线重放 + 实机）
| | 窗口消息 | 指针卡 | 正文 |
|---|---|---|---|
| 改前 | 312 | 298 张 / 22.2k（63.8%） | 13 条 / 2.5k |
| 改后 | 135 | 78 张 / 9.2k（11.6%） | 56 条 / 60.0k |

实机 `[window]`：`context 4,119,141 > budget 80,000 → evicted 3829 messages (pointers 78), after 75,103`。

### Notes
- 行为层面只有弱证据：同存档 A/B 各发一次「继续」，新代码直接对工作目录发实质命令并写 research_log，旧代码停在 `echo alive; pwd`、`true`。但两条测试线都没锚环境（env_exec 全 not found），不构成「不再空转」的定论。
- 取回钉住只有单测证据（这两次测试里模型一次 recall 都没调），实机链路待真实流量验证。

## [2.2.10] - 2026-11-05

> **指针卡行号与 recall 越界修复**：指针卡的行号是「内存消息下标 + 2」，而存档 jsonl 按 turn 收尾才写——长回合里内存跑在文件前面，指针卡印出的行号在文件里根本不存在，模型 recall 必然越界（实测一轮里连问 6 次 3320/3392/3404…）。

### Fixed

- 窗口置换接收 `persistedMessageCount`（turn 起跑的 `history.length`）：段尾超出已落盘范围的指针卡不再印行号，改为「原文尚在本轮未落盘」。
- `recall` 行区间越界不再空手报错：返回存档末尾（受原字符预算约束）+ 越界行数与差额，模型可立即用末尾内容或换更早的段。

### Notes

- 实测同一个会话：turn 中途报「存档共 2390 行」，turn 收尾后文件 3507 行——错位来自落盘时机，不是丢数据。
- 根治方向（回合内增量落盘）未做：`appendLoopMessages` 目前是整文件原子重写，改成 append 需要配套整理策略。

## [2.2.9] - 2026-11-05

> **串行工具调用开关**：若干聚合网关把 OpenAI 请求转成 Anthropic 上游时，对「一条 assistant 里并发多个 tool_call」只配对第一个 tool_result，其余报 `tool_use ids were found without tool_result blocks`（freebuf-tapi 实测：同一请求 8 次里 1~2 次 400）。新增 provider 级 `serialToolCalls`，从提示层掐掉并发。

### Added

- provider 级 `serialToolCalls`（`zhishi model add --serial-tool-calls`，或手写 `providers/<id>.json`）：为真时系统提示追加「一次只调一个工具」的硬规则。实测把并发工具调用率从 2/6 降到 0/6，消息结构不动。
- 该开关经 `LoopModelResolution` 透传给交互 turn 与 invoke 两条装配路径，系统提示落盘记录也含该追加段。

### Notes

- 试过另一条路（把并发的 tool_call 拆成多条串行 assistant 消息）：实测更糟（6 次里只过 2 次），因为合成的 assistant 消息缺 thinking 签名，上游直接拒。故改为提示层约束。

## [2.2.8] - 2026-11-02

> **TUI 清屏与会话重置恢复**：补回本地 `/clear`、`/reset`，并修复 reset/rewind/fork 后旧内容仍留在屏幕上的问题。

### Added

- `/clear`：只清空当前窗口可视块，保留会话上下文与服务端历史
- `/reset`：直接重置当前会话（新线 + 清屏），等价于 `Alt+x → 重置当前会话`

### Fixed

- reset/rewind/fork 完成后旧块表未作废，历史本应清空时仍显示旧内容；现在先清空再接收权威历史重放

## [2.2.7] - 2026-11-02

> **TUI 会话启动与多窗口隔离**：每次启动都进入独立空 Session；历史恢复只影响当前窗口，多个 TUI 与团队模式不再共享当前线。

### Added

- 新增 `POST /sessions/new`：每个 TUI 进程创建独立空线，首条消息后再自动建档；SSE 断线重连不重复创线
- 每个 TUI 显式持有 `loopSessionId`，发送、停止、重置、回退、分叉、队列、切模型与环境切换均按线寻址

### Fixed

- `zhishi tui` 不再从任意目录自动进入最后的 Session；`Alt+l` 只恢复当前窗口选中的历史线，`Alt+h` 保持只读回看
- 团队模式新线创建即登记当前 Actor 为 owner；SSE 与写操作继续执行私有线/共享线权限矩阵
- 同步 `env_exec` 测试剥壳函数与 heredoc 包装，全量 unit 恢复全绿

## [2.2.6] - 2026-10-26

> **大段粘贴不再被静默截断**：textarea 包内部硬上限 10000 行，超出部分现在暂存并在发送时完整拼回。

### Added

- **粘贴溢出缓冲**：输入框软上限 9900 行；超出的粘贴内容进 `PasteOverflow`，状态行显示「暂存 N 行」，发送时按原顺序拼回正文，发送后清空
- bracketed paste（Windows Terminal 等）一次切分；conhost 逐键粘贴到上限后新输入直接进溢出

### Fixed

- 短粘贴（4–7 个字符）的换行判定：粘贴突发阈值 8 → 4

## [2.2.5] - 2026-10-26

> **两处 TUI 修复**：conhost 粘贴被空行截断发送；header 状态徽标与状态行重复。

### Fixed

- **旧控制台（conhost）粘贴时，空行会触发发送**：conhost 不支持 bracketed paste，粘贴被拆成逐字符 + 回车注入，空行等价于按 Enter，消息从中间被截断。现在「25ms 内涌入 ≥8 字符」之后的回车（<12ms）判为换行；连续空行同样处理；正常打字后回车不受影响
- **header 不再重复运行/空闲状态**：状态只在状态行（`● 运行中 12s`）与输入框边框（运行时警示色）显示，header 只保留 session id 与断线警告

## [2.2.4] - 2026-10-26

> **三处实机修复**：带引号/循环的 `env_exec` 命令被拆坏、Windows 多行粘贴多空行、空闲/运行状态看不出来。

### Fixed

- **`env_exec` 带引号或 `for … do … done` 的命令报语法错误**（`Syntax error: "done" unexpected` / `Unterminated quoted string`）：远端超时包装把命令塞进 `C="…"` 再套两层双引号逃逸，Node 直接 spawn MSYS `ssh` 时逃逸层被 argv 解析吃掉。改用 heredoc（单引号分隔符关闭展开）传命令体，命令里的引号/`$`/反引号/换行原样送达；不依赖 bash/base64；分隔符按命令内容动态避让
- **Windows 多行粘贴每行之间多一个空行**：剪贴板是 CRLF，textarea 的清洗器把 `\r` 和 `\n` 各算一次换行。粘贴进输入框前统一归一为 LF
- **换行键**：Windows Terminal 默认把 `Alt+Enter` 抢作全屏，文档改为 `Ctrl+J` 优先（conhost 仍可用 `Alt+Enter`）

### Changed

- **空闲/运行状态醒目化**：header 右上角改为「● 运行中 12s / ○ 空闲 / ○ 状态未知」；状态行同步显示；运行中输入框边框换警示色

## [2.2.3] - 2026-10-26

> **模型目录刷新**：上游新增模型后，不用再重传 key。

### Added

- **`zhishi model refresh [provider]`**：用已保存的 key 重新发现模型目录（不写 key、不进 shell history）。不带参数刷新所有已配置供应商；单家失败不影响其它家
- **TUI 动作中心**（`Ctrl+K`）新增「刷新模型目录」，回执显示成功供应商数与模型总数
- 成功目录写回 `presetCustomModels`（与 `model set-key` 同一持久化口径）

### Fixed

- 修正 1.6.12 遗留测试：`kimi-for-coding` 等 reasoning 模型在 2.2.2 起走 OpenAI 通道

## [2.2.2] - 2026-10-26

> **Kimi 思维链泄漏修复**：`kimi-for-coding` 等 reasoning 模型走错协议通道，CoT 被当成正文输出（表现为 “Let me call / Let me do it” 接龙）。同时新增只读「研究简报」。

### Fixed

- **Kimi reasoning 模型的 CoT 流入正文**：官方 `/coding` 端点对 reasoning 模型返回 `reasoning_content`，但只有 `k3` 被切到 OpenAI 兼容通道；`kimi-for-coding` / `-highspeed` 仍走 `anthropic-messages`，该通道分不出思考块 → 思维链作为 assistant 正文流出。现在目录里 `reasoning=true` 的 Kimi 模型**一律走 OpenAI 通道**，`reasoning_content` 由适配器收进 thinking 信道
- `maxTokens` 用目录真实值（`kimi-for-coding` 32K）——思考先消耗输出预算，预算过低会出现正文为空 + `finish_reason=length`
- `reasoning_effort` 仅 k3 开启（其余模型未确认支持，避免 400）

### Added

- **研究档案「简报」**（`Alt+a` 默认视图）：把完整账本压成三块——靠得住的结论（established + 有效证据 + 无反证）、还缺什么（未决问题 / 存疑 / 待复核 / 反证待评估）、已经死了（证伪 / 纠正 / 放弃 + 最近一次纠正原因）。`f` 切完整账本；旧 sidecar 不返回简报时自动回落
- 派生规则是确定性的（证据状态 + 反证 + needsReview），不新增数据字段、不新增生命周期

## [2.2.1] - 2026-10-24

> **修复 VM/SSH 上 `env_bg` 无法启动**：后台启动命令被远端超时包装的引号层破坏，表现为 `stdout` 为空、没有 pid。

### Fixed

- **`env_bg start` 在 VM / SSH 环境上必然失败**：启动命令被套了 `sh -c "C=…"` 的远端 timeout 包装，Node 直接 spawn MSYS `ssh` 时逃逸引号被 argv 解析吃掉，远端脚本被破坏 → `exit=0`、stdout 只有一个空格、无 pid。后台启动的前台部分（mkdir/拉起/回写 pid）本就秒回，不需要远端 timeout；新增 `skipRemoteTimeout` 仅用于这条路径，本地 exec 超时仍在
- **`env_bg` 启动失败的报错不可读**：只报「stdout 为空」。docker 容器未运行时错误在 stderr（`is not running`），现在错误行带 `exit=N` 与 stderr 片段

### Docs

- 安装/升级链接改用 `releases/latest/download/zhishi-latest.tgz` 固定别名，不再硬编码版本号；发布流程要求每次 Release 同时上传该别名

## [2.2.0] - 2026-10-23

> **破坏性版本**：移除内置交互终端（attach），报告目录化并加结构化评级，TUI 交互收敛为动作中心。交互终端统一改用外部 SSH / docker exec。

### Breaking

- **移除内置 attach**：TUI `Alt+s`、环境面板 `s`、动作中心入口、sidecar WS 端点 `/api/admin/environment/term` 与 `node-pty` 依赖全部删除。npm 包不再含任何原生模块
- **`report/export` 不再接受 `sanitize`**：不做脱敏、不做敏感扫描（报告受众 = 研究团队内部）
- **报告产物结构变化**：`report.md` 之外新增 `index.md`、`findings/C-001.md`、`report.zip`

### Added

- **报告结构化评级**：finding 支持 `severity` / `cvss` / `cvssVector` / `asset` / `impact` / `remediation`；工具层校验 CVSS 向量格式，缺省标「未评定」、不补默认值
- **报告目录化**：`index.md`（摘要 + 先看结论 + 漏洞清单 + 目录）、每条结论一份 `findings/C-00N.md`、`report.zip` 打包；下载端点 `/report/download/<id>`（24h、只读档可下载、只认登记过的随机 id）
- **输出可读性**：报告「先看结论」（3–5 条、动词开头）与「术语表」；交互回答统一为「结论 → 依据 → 下一步」
- **动作中心**（`Ctrl+K`）：动作可直接执行；先列当前块的展开 / 复制 / 回退 / 分叉，不可用时置灰并说明原因
- **Linux/macOS 本机工具链探测**：gcc / clang / gdb / python3 / git / objdump / readelf / nm / strace / nmap / afl-fuzz / r2
- **VM 维护制度**：支持矩阵（Windows: VMware + Hyper-V；Linux/macOS: VMware best-effort）+ 只读 smoke 脚本（`scripts/dev/vm-smoke.ps1` / `.sh`），纳入发版检查

### Changed

- 状态行改为上下文提示（空闲 `Ctrl+K`、运行中 `Ctrl+C`、选中可折叠块 `Alt+r`），不再常驻键位清单；旧快捷键全部保留
- 报告叙述规则：缩写首现解释、去空话、技术事实不改写

### Fixed

- **内置 local 环境按宿主平台判 osFamily**：Linux 上不再把本机当 Windows（此前会 spawn `cmd.exe`）
- 旧配置里已落盘的 local 副本在读取时按宿主纠正（能力状态字段保留）

## [2.1.0] - 2026-10-23

> **形态切换**：GUI 退役，TUI（Go + Bubble Tea）成为唯一交互面；任务存储与调度从 Rust 下沉到 Node sidecar；npm 支持「单文件安装」。

### Added

- **TUI 成为唯一交互面**（`src/tui/`）：会话流与工具块（折叠 / 过滤 / 复制）、队列查看与撤销、决策与越界面板、任务详情与续命、环境面板、档案详情、搜索、`@` 文件补全、图片附件、auto-run 观察与启动表单、attach 恢复。裸 `zhishi` / `zhishi agent` / `zhishi tui` 直接进入；**非 TTY 仍打印帮助**（脚本 / cron / AI 调用方不会被挂进全屏界面）
- **npm 单文件安装**：`npm i -g <tgz|Release 资产>` 即可，二进制内嵌在包内 `dist/tui/<platform>-<arch>/bin/`，不再依赖 registry 解析 optionalDependencies（`--bundle` 产物，5 平台约 17.9 MB）。平台包形态仍保留（按平台只装一个，约 8 MB）
- **任务 owner 下沉到 sidecar**（`src/server/task/`）：`tasks.jsonl` 存储层（启动崩溃恢复 + 自环审计）、读写路由、30s 轮询调度器（past-due 补偿、Ralph 退避）、per-invoke 工作区。`/cron/execute-sync` 与 tick 共用同一执行入口。归属开关 `ZHISHI_TASK_SCHEDULER=node|rust|off`，缺省 node
- `/health` 返回 `version`：CLI/TUI 复用已有 sidecar 前先比对，避免连上旧桌面版后按新协议对话

### Changed

- **SQLite 驱动**：`node:sqlite` 优先（Node >= 22.5，不随宿主 Node 换 ABI），`better-sqlite3` 只在旧 Node 兜底；memory / expert / intel 三库共用同一加载器
- 蒸馏分节超限**按整条淘汰（旧的先走）**，不再按字符硬切——`reminders` 的 bullet 被切半后回喂模型会越写越歪
- `task list` 支持 `--includeSystem`（系统任务缺省隐藏，看全量加旗标）；bundled skill 同步到 v42

### Removed

- **GUI 全量删除**（`src/gui/**`，144 文件）：产品只保留 TUI，历史版本可从 git 历史取回
- **Rust 侧不再启动任务调度器**：`initialize_task_scheduler` 的启动路径删除（`task_scheduler.rs` 代码留作历史参考与对拍）。两端同时 tick 会导致 token 翻倍、progress 并发互写

### Fixed

- **单包形态找不到 TUI**：查找路径少了 `bin/` 一层（实际布局 `dist/tui/<platform>-<arch>/bin/zhishi-tui`），装好了也报「未找到 zhishi TUI 二进制」
- **`tui-launch` 的注入 `exists` 没走到平台包 / dev 兜底分支**：测试不可控（真实磁盘状态决定结果）
- **蒸馏弧双跑**：sidecar 的受护定时器检测到 Rust 调度者在场（`ZHISHI_MANAGEMENT_PORT`）就让位，避免同一条弧被两套节律各跑一遍

## [2.0.8] - 2026-10-22

> **三个实机 bug + 两条记忆回路修复**：点已完成任务白屏、delegate_task 必挂的假超时、上下文膨胀到 85 万 token；记忆侧的「注入不记账」和「蒸馏从未播种」也一并解决——记忆终于能自我更新了。

### Fixed

- **点「已完成的任务」白屏（`h.map is not a function`）**：服务端 `/api/loop-session/messages`（transcript 形状）返回的是对象 `{ loopSessionId, entries, truncated, totalMessages, meta }`，客户端 `fetchLoopTranscript` 却声明成数组直接透传——点任何带 `loopSessionId` 的子任务行都会在 `SidePaneTasks` 的 `.map` 处整页崩。新增 `normalizeLoopTranscript` 归一两种形状（对象包装 / 旧版数组直给），字段对齐（`text/toolName` → `content/name`），无法识别一律降级为 null
- **`delegate_task` 必报「90s 无任何数据流回」**：看门狗用**布尔**标记「工具执行期」，而 pi 的同批工具是**并发执行**、各自 emit `tool_execution_end`——先完成的那个把开关关掉，仍在跑的 `delegate_task` 立刻失去豁免。实机证据（22:27:08 同批下发 `delegate_task` + `env_exec`，22:27:09 `env_exec` 结束，22:29:40 = 22:28:10+90s 报超时，而子代理一直正常工作到 22:32）。改为 `inFlightTools` 计数（start +1 / end -1），归零才恢复计时
- **上下文膨胀到 85 万 token**：窗口置换每次 LLM 调用都全量重跑分段，单次 84ms；且大块工具输出（单条常见 9–35KB）把有决策价值的最近几轮挤出窗口

### Changed

- **窗口置换增量续扫**：`segmentContext` 接受上一次结果，只重扫末段之后的尾巴（追加语义下其余段已定型）。等价性由对拍用例锁死（按批追加 40 轮工具序列，逐字段比对全量 vs 续扫）；前缀用「上次条数 + 该位置消息对象身份」校验，历史被替换（reset/回滚）自动退回全量。实测 **segmentContext 66.6ms → 0.2ms，整轮 84ms → 1.5ms**
- **窗口内 toolResult 截断**：kept 里最近 2 条原样（模型当下要读），更早的留头 4000 / 尾 1500 字符 + 「原文在会话存档，可 recall 按行区间取回」标记。实测该会话窗口 242,782 → 218,358 tokens（省 10%）；`truncateToolResults` 开关默认开
- **每消息 token 估算缓存**（WeakMap 按对象身份）——pi 流式更新换对象而非原地改，追加语义下旧消息引用稳定

### Fixed（记忆回路）

- **`recall_events` 恒为 0 —— 注入不记账**：`logRecallEvents` 全仓只有一个调用点（手工检索路由 `memory/search`），真正影响模型的注入路径（系统提示的蒸馏四段 + 研究记忆三节）从不记账，于是 `usefulness` 恒 1.0、`salience` 从不衰减——「常用的上浮 / 久不碰下沉 / 被纠正降权」整套机制空转。新增注入即记账：30 分钟冷却 + 单次上限 8 条 + **超限按「最久没记过」轮转**（固定顺序会让尾巴永远轮不上），best-effort 不影响提示组装
- **蒸馏弧从未被播种**：`seedArcTask` 要求「有一个绑定了 Agent 的工作区」，而蒸馏输入读取是**全局**的（`collectRecentSessions/_workspacePath` 参数没被使用）、模型解析走 provider 配置、任务创建允许 `workspaceId=''`——宿主只是执行位标签（弧在 `/cron/execute-sync` 里开会话前就短路）。改为**四级回退、永远有值**：默认工作区 → 环境工作区 → 带 Agent 的工程 → `<数据目录>/distill-host`（自动创建）；management API 不可用时不再静默 return
- **蒸馏只依赖 Rust 调度器**（CLI 起的 sidecar 没有它，一次都不跑）：新增 sidecar 内受护定时器，每小时按节律跑认知弧（1h）与安全弧（6h），状态跨重启保持；与 cron 触发**共用一把文件锁**，两条入口不并发跑同一弧

（验证：typecheck + eslint + depcruise 干净；全量 3182 通过 / 6 跳过——新增 transcript 归一 4 例、看门狗并发回归 1 例、窗口续扫等价性与截断 4 例、注入记账 7 例、宿主优先级与节律 9 例；`build:server` / `build:cli` / GUI 构建通过。真实数据验证：11 条记忆全部解析出 id，首轮记 8 条次轮补 3 条无重复无遗漏；宿主解析走 fallback 且目录已建。）

## [2.0.7] - 2026-10-21

> **非 Linux 设备真的能用了**：远端命令包装不再假设 bash/base64/GNU timeout；凭据冲突不再静默；条目字段终于能改。起因是 Junos vSRX（vsrx3-133）实机排障——同一台设备手工 ssh 能连，zhishi 只回一句 `Permission denied (publickey,password,keyboard-interactive)`。

### Added

- **`zhishi env set`（`environment/set`）**：条目字段部分更新——`user / keyPath / passwordRef / host / address / osFamily / port` 给值即改、空值或 `--clear key-path` 即摘，不带任何字段 = 回显当前字段（顺带补上 `environment/show` 从未实现、`env list` 又不显示凭据字段的排障死角）。动机：`environment/add` 只增不改、没有 update 路由，vm 模板带出的 `keyPath` 再也摘不掉，而 `sshAuthMethod` 密钥优先会让只认密码的设备永久走不通，用户只能删条目重登——丢 vmx / 配方绑定 / 快照锚。落盘前跑 `validateEnvironmentEntry` 校验合并结果（kind 必填、凭据二选一），其余字段原样保留
- **GUI「接入本机已有（VM）」新增密码引用字段**：推不进公钥的防火墙 / 网络设备登记时就能声明 `passwordRef`，不必登记完再 `env set` 补刀；确认页回显引用（引用不是秘密），凭据校验放宽成 `keyPath / password / passwordRef` 三选一

### Fixed

- **远端超时包装假设了 Linux**（Junos / FreeBSD / OpenWrt 上 ssh 连得上、命令 127）：旧实现 `timeout -k 5 <n>s bash -c "$(echo <b64>|base64 -d)"` 同时要求 bash、GNU coreutils `timeout`、`base64` 三样东西，网络设备上一样都不保证有。改为 `sh -c "C=…; 有 timeout 就包、没有就裸跑"`，命令体走双层双引号转义（**sh 与 csh 的共同子集**——Junos root 的登录 shell 是 csh，`'\''` 拼接不通用）。Linux 侧语义不变（TERM 后 5s KILL、124/137 退出码），另以 bash 实测九种命令形态（引号 / 管道 / 算术展开 / 反引号 / 多行）+ 无 timeout 降级路径
- **`keyPath` 与 `passwordRef` 同给时静默走密钥**：执行失败时把「两者同给、passwordRef 不生效、用 `env set` 摘掉」贴进 stderr——此前用户对着 `Permission denied (publickey,password,keyboard-interactive)` 完全无从判断（服务端明明允许 password，是客户端一个都没交）。`ssh` 条目登记时改为硬校验二选一；`kind=vm` 保留并存语义（联网 ssh 用密钥 / 断网 vmrun 用密码引用是设计），只在失败时提示

（验证：typecheck + eslint + depcruise 干净；全量 3158 通过 / 6 跳过，新增 `environment/set` 7 例、凭据冲突与包装转义用例、wizard 密码引用 2 例；`build:server` / `build:cli` / GUI 构建均通过。）

## [2.0.6] - 2026-10-20

> **auth 开启后 GUI 全面「连接中」根治**：CORS 预检的 origin 白名单把自家 webview 锁死——allowlist 阻断降级为回显，真正的门交还 token。

### Fixed

- **auth.enabled=true 时 GUI 一切请求被预检 403 掐死**（团队模式实机事故）：1.8.7 P1 的 CORS 收紧按 origin 白名单（Tauri webview 形态 + 回环）回显/阻断，但 webview 的实际 Origin 形态不可跨 Tauri 版本/平台枚举——白名单没命中就 403，浏览器把正式请求全部拦下，SSE 每 5 秒重试一轮 OPTIONS，UI 永远「连接中」（本地/远端模式同死；`auth disable` 立即恢复，实机确认因果）。修复：auth 模式下预检与响应改为**回显任意来源 origin**；安全边界回到设计本意——门是 Authorization token（恶意页面拿不到 token，除开放路由 /health 外一律 401），CORS allowlist 从阻断职责降级为审计清单（`isAllowedBrowserOrigin` 保留）
- 无 Origin 头的预检仍 403（浏览器预检必带 Origin，缺失即非浏览器客户端）；auth disabled 路径逐字节不变（ACAO:*）

## [2.0.5] - 2026-10-20

> **团队模式实机缺陷三连修**：大脑被清扫误杀 / 本机模式 auth 死锁 / 鉴权失败静默转圈——团队模式由此真正可用。

### Fixed

- **大脑「自己会挂」= GUI 清扫误杀**：应用启动/退出/更新三处 `kill_stale_processes` 按 cmdline 模式 `/zhishi/nodejs/` 清孤儿，手工起的 LAN 大脑（同款内置 node 路径）被当孤儿杀掉——每重启一次 GUI 死一次。清扫器新增 `exclude` 豁免（命中标记的进程及其子树不碰），三处 call site 全部接入
- **团队服务器机「切不回本机」**：auth 闸对回环无豁免 + 本机模式客户端不带 token = 401 死锁「一直连接中」。本机模式现携带连接设置里的同一 token（auth 未启用时多一个请求头无害）——本机/团队随切随用
- **鉴权失败静默转圈**：SSE 遇 401/403 无限退避重试，UI 永远「连接中」无报错。现立即上抛转「连接失败 + 真实状态码」，排障一眼定位

### Added

- **`zhishi brain serve` 一等命令**：`zhishi brain serve --host 10.0.93.49 --port 7411 --agent-dir <工作区>`——CLI 自身跑在应用内置 node 上（`process.execPath`），相对定位 `server-dist.js`（便携平铺/安装包两布局），前台常驻 Ctrl+C 停，argv 恒带 `--zhishi-brain` 清扫免疫标记。团队大脑从「手拼 node 全路径 + 被自家门卫追杀」变成一条命令

## [2.0.4] - 2026-10-20

> **只密码设备可接入**：推不进公钥的嵌入式/网络设备/老服务器（密码是唯一凭据）登记即用，D-T4「密码本体不落盘」红线不动。

### Added

- **ssh 密码执行通道（passwordRef 消费链）**：环境条目无 keyPath 有 passwordRef（`env:VAR` 形态）即走密码认证——win32 宿主 plink `-pw` + hostkey 钉指纹（复用密钥引导同一套纪律），posix 宿主 `SSH_ASKPASS_REQUIRE=force`（密码经子进程环境注入，不进 argv/日志）。动机：2026-09-06 砍掉密码持久化主链的前提是「推不进公钥的设备不存在」，现实已推翻；方案按当初被否的「方案二」的引用式变体落地——D-T4 不保管密码本体的原则不变（与断网 VM 的 guest 通道同口径扩到全 ssh）。语义：与 keyPath 同给时**密钥优先**（不做隐式回退）；v1 仅命令执行可用
- **secrets.env 集中供值**：`<数据目录>/secrets.env`（`KEY=VALUE` 每行一个，建议 chmod 600）sidecar 启动自动加载进进程环境——多台只密码设备一行一个变量、条目各指各的；同名真实环境变量优先；权限松于 600 告警。团队模式天然友好：passwordRef 在执行机（大脑）解析，成员不碰密码
- **入口**：CLI `env add --password-ref`（给了引用即跳过密钥引导密码询问）；GUI 新建向导「手动 SSH」步新增密码引用字段 + 确认页回显引用（引用不是秘密）；zhishi-cli SKILL.md 同步 + SYSTEM_SKILLS_VERSION bump
- **边界护栏**：文件传输（put/get/extract）与终端 attach 对密码条目**明确报错**（不挂起在 BatchMode/密码提示上），需要时先配 keyPath（可 `--password` 现场推公钥自动配置）

### Fixed

- 无（本版纯新增面；密钥/agent 路径逐字节不变，23 个新单测 + 全量 2902 绿 + typecheck/eslint 干净，characterization test 抓出并修复 askpass 分支漏装 argv 的真 bug）

## [2.0.3] - 2026-10-20

> **团队大脑成员零配置**：远端 GUI 直连大脑，不再需要手工 SSH 隧道。

### Added

- **远端中继（remote relay）**：把 `ssh -L` 做成应用内建能力——成员机自起只绑回环的哑 TCP 管道（`src-tauri/resources/relay.cjs`，纯 `node:net`），webview 全程连 `http://127.0.0.1:<中继端口>`，fetch / SSE / 终端 WebSocket / `/refs/` 大文件全透明。动机：webview 安全上下文下浏览器混合内容拦截掐死页面向 `http://<局域网IP>` 发起的一切请求，auth 开启后服务端 CORS allowlist 又只放行 Tauri origin 与回环 origin——不碰 HTTPS 时唯一活路是让 GUI 请求目标保持回环。Rust 侧 `remote_relay` 模块管生命周期（进入远端 spawn；换目标/离开远端/应用退出收尸；幂等 ensure + 失败冷却防轮询变 spawn 风暴）；`get_sidecar_port(remote_url)` 远端模式改返回中继端口（本机路径一字节不变）；服务端零改动。SSH 隧道降级为旧版应用 / 浏览器 dev 的备选路径（user-guide §10）
- 设计/验收见 `docs/design/2.0.3-remote-relay.md`：relay.cjs 端到端契约 5 例（READY 行/echo 往返/半关闭传播/目标拒绝语义/参数退出码——实测钉死 `allowHalfOpen` 与 `destroySoon` 两个真 bug）+ 中继轮询逻辑 5 例；全量 unit 池 2880 绿 + typecheck/eslint 干净。动工前复核修正一处架构误述：GUI 流量并非「大部分走 Rust 代理」，而是全部 webview 直连（`src/server/auth/cors.ts` 头注释的 Rust 代理层不存在）——中继因此按「全量流量隧道」设计

## [2.0.2] - 2026-10-18

> **三大实机问题修复**：任务假死（渲染层）、busy 切环境被拒（引擎层）、切环境档案丢失（订阅层）。每条带实测数据/单测/真机验证。

### Fixed

- **GUI 跑任务假死**：流式期间每个 chunk 对全文重跑 Markdown 解析，成本超线性（实测 20KB=145ms/50KB=467ms，chunk 间隔 30~100ms 必积压）。修复：流式期降级纯文本逐字追加（线性），定格瞬间才做一次 Markdown 渲染；`Markdown` memo 化（思考块等无关更新不再触发重解析）
- **busy 时无法切环境**（「环境还没有线」死胡同）：busy 闸本是"迁移式切换实现"的护垫，不是多线限制（P3b 起服务端本就是多引擎）。修复：`switchEnvSession` busy 安全路径——不迁移在跑的引擎，目标线取/建独立引擎接管，活跃指针指过去，原 turn 原地跑完；目标线自跑时自闸。单测验证：切换成功 + 旧线 turn 不被打断正常收尾
- **切换环境研究档案丢失**：GUI 全量订阅下旧线（busy 安全切换后仍在跑）的 `archive:changed` 快照推过来覆盖新线档案视图。修复：档案锚线（`loadArchive` 立锚，`isArchiveSnapshotForLine` 纯函数过滤跨线快照，+5 用例）

### 验证

vitest 2870 通过；chat-engine 117/117（含 busy 安全切换新语义用例 + 引擎注册表测试卫生）；tsc/全仓 lint 0；Markdown 解析基准实测（5KB=37ms → 流式期零解析）。

> 签名说明同前：本版未附 Tauri updater 签名，请手动下载安装。

## [2.0.1] - 2026-10-17

> **全链路审计修复批**（依据 `docs/design/audit-2026-10-17.md`：291 文件体检 + 逐条复核 + 真链验证）。修复 15 项 + 真链新发现 1 项全部闭环，门禁全程零失败。

### Fixed

- **环境面板绕过准入闸（P1）**：`panelRowGate` 复用同一 `accessGate`——点已停止 docker/vm 环境提示「先启动再进入」（此前直接进冷线，发消息才报错）；running/ssh/本机路径零变化
- **`/xfer` 目录语义（P2）**：源侧 stat 校验，目录显式拒绝并给替代路径（此前 docker 静默嵌套、scp/vmrun 报错，跨 kind 不一致）
- **`environment/rm` 对已删容器不容错（真链暴露）**：`No such container` 视为已删继续摘登记（rm 幂等补齐，与 stop 幂等同口径）
- **`prune` 的 VM 探活 N 次 spawn**：vm 列表一次取全；探活失败 fail-closed 语义不变

### Changed（重复实现收敛，行为零变化）

- **shared 三件**：`isLargeValueRef`（GUI/CLI 逐行副本）→ `shared/ref-wire`；`normalizeServerUrl` 双端镜像 → `shared/connection-url`；`NO_BASELINE_MARK` 跨 wire 哨兵（server 常量 + GUI 两处字面量）→ `shared/decision-marks`
- **可测化重构**：merge 计划器 `planMergeEntries`、prune 候选选择器 `selectPruneCandidates` 从 handler 剥离（+7 测）；switch 按线 id 反查 meta 分支补测
- **清理**：StatusBar 状态点直查（删 6 段排序装配）、EnvPanel 战役叙事补齐（campaign 记录无 envKey → 经 line.list 反查归属）、`initLogger` 撞名改名 `initAgentSessionLog`、全仓 lint 存量错 1 处（1.8.7 遗留未用导入）

### 验证

vitest **2869 通过（+16，先红后绿）**；全仓 eslint + depcruise 0 违规；tsc 0；**真链双容器冒烟**：xfer 正例（14 字节 docker-cp 落目标复验）+ 目录/同源反例拒绝、挂证据 V#1 落档（孤儿区提醒正确）、rm 幂等原场景复验通过。

> 签名说明同前：本版未附 Tauri updater 签名，自动更新链不含本版元数据，请手动下载安装。

## [2.0.0] - 2026-10-17

> **多环境大版本**（设计稿 `docs/design/multi-env-design.md`：「多环境可用，单环境专注」——每个环境做不同的事，能力长在语义/动词层）。四条真机反馈驱动到终版：环境面板（每个环境在干什么/干完没有）、切线不藏面板、术语统一、切线身份映射修复。

### Added

- **跨环境直达 `/xfer 源环境:路径 目标环境:路径`**：服务端编排 takeFileFromEnv→受管暂存→putFileToEnv 单命令（docker cp/vmrun/scp 全 kind），不触 boundary（受管暂存非用户可见宿主对象）
- **注视语义（PeekView）**：忙碌环境切执行现场被拒时自动转**只读查看**（不触引擎，原线照跑，Esc 回无损）——切换永不被拒
- **环境面板**（底栏单 chip 点开）：一行一环境——全名/状态/在干什么（auto loop 任务名+状态）/最近完成；点行即切；auto-run 终态全局回执（不管在哪个环境都看得见）
- **台账治理**：同名环境合并（双守卫：同名+同目标拒绝；线映射迁移现存者优先；type-name 确认）；僵尸清理 `prune`（已停止+零使用痕迹+非占用+探活排除，勾选+确认才删）；**auto-run 派活到任意环境**（启动表单环境下拉）
- **多环境入口收敛**：底栏 chip + ⊕ 正门；menubar 环境计量段撤除

### Fixed

- **切线 `Session not found.`**：`/sessions/switch` 兼容双身份（会话 meta id / 线 loopSessionId 反查）——线面板与 `/resume` 此前必 404
- **切线后右侧面板消失**：线页签点击残留浮层时代"先收面板"顺序——常驻面板不再被切线收起

### Changed

- **术语统一（三套撞车收敛）**：工作线程与历史「会话」统一叫**线**；档案里的「研究线」——实为假设→证据→结论的链条——改叫**假设链**（37 处用户可见文案）

### 验证

vitest 2853 通过（2.0 新增 ~30 项：合并守卫/查重/清理候选/环境面板/注视语义）；typecheck/eslint 0；真机迭代验收 6 轮（任务栏→环境面板→术语→bug 修复）。

> 签名说明同前：本版未附 Tauri updater 签名，自动更新链不含本版元数据，请手动下载安装。

## [1.9.20] - 2026-10-16

> **崩溃件检查器兑现"挂证据到档案"**——`archive/op` 端点首次接入 GUI（此前仅模型侧可达）。崩溃件从"看一眼就完"变成可入档案账本的证据实体。

### Added

- **检查器一键挂证据**：fuzz 崩溃事件行「挂证据」按钮 → 落为研究档案 V# 证据实体（payload=`bugClass：summary`，单行 200 截断，anchor 标"crash-triager fuzz 桶·时间"——不标轮次，遵守档案纪律）；成功状态行回执 `已挂证据 V#N` + 按钮标注已挂，档案面板经 `archive:changed` 广播自动刷新（孤儿区可见，看得见的断链）；无权限/失败 toast 服务端原文

### 验证

vitest 2834 通过（新增 4 项）；typecheck/eslint 0；build:gui 通过。

> 签名说明同前：本版未附 Tauri updater 签名，自动更新链不含本版元数据，请手动下载安装。

## [1.9.19] - 2026-10-16

> **GUI v4 骨架整体落地**（设计稿 `docs/design/gui-v4-skeleton-design.md`，hacker = 操作感：对象一等公民/动词直达/因果即时闭环）。hacker 感不是配色——是交互语法长进了布局。全部对照 `gui-v4-capability-audit.md` 74 项能力不丢项自查。

### Added

- **检查面板（右侧四页签）**：任务/线/档案/检查器常驻可收起——任务浮层/线浮层/档案分屏/抽屉全部收编为页签，浮层叠叠乐终结；线页签即 1.9.11 的线面板（`line/list` 首接 GUI）迁移形态
- **命令中枢 Ctrl+K**：Raycast 式居中面板——空输入动词目录分组 + 「最近」历史（localStorage 8 条 LRU）；精确动词切对象补全；与输入行 `/` 同引擎同出口（一门两窗）；面板开着时 Esc 不会误中断 turn（capture 拦截）
- **环境正门**：EnvSidebar 退出常驻——正门页全幅启动台（横幅带 + 分组卡片横铺 auto-fit + 主按钮），启动路由"有环境回昨天现场、无环境落正门、只判一次"；中途换环境 ≤2 次输入：`use` 动词对象补全（运行中/已停止）+ `/gate` 唤起
- **状态行回执双轨**：30 处成功确认从 toast 迁状态行 ✓（2200ms 自隐）；错误/进行中态留 toast；5 组双发（回执给确认 + toast 给详情）
- **活性静态报数**：⛁ 段/线页签点静态高亮（零常驻动画，五律）；SidePane 宽屏默认展开、收起永久记住、拖窗不联动
- **Markdown 消息渲染**：react-markdown + remark-gfm 仪器感定制映射（小节标题青竖条/代码块紫条深色面板/行内 code chip/紧凑表格/任务列表复选框两态可辨）；`looksLikeMarkdown` 保守双轨——日志报错维持 pre-wrap 不错杀；流式光标不入解析管线，未闭合围栏不崩

### Changed

- **排版收束三列**：环境退常驻 + 档案归位最右侧（原宽屏 6/4 分屏与抽屉退役），布局恒为 menubar | 会话流 | SidePane
- **全表换肤 v2**：S1-S6 新增 chrome 五律巡检（零常驻动画/绿红零违规/圆角清零）；构建·向导 ✓ / chip-env 徽章 / 人纠正徽章按 2026-10-16 拍板改色（过程→青、环境→青、人→琥珀，成果绿保留）
- **WebView2 缓存根治**（实机事故：重装后仍渲染旧前端）：版本化数据目录（`EBWebView/v<version>/`）+ 旧版本清扫（保留最近 2 个）——升级/重装后必然看到新界面，零手工；Tauri 2.10 源码论证选型（setup 期删目录方案不可行）

### Fixed

- 命令面板开着时 Esc 误中断 turn（capture 相拦截）
- gfm 任务列表复选框勾选/未勾选原生渲染两态不可辨（accent 实心 vs 暗框空心 + 已完成压暗）

### 验证

vitest 全量 2830 通过（GUI 515→588，新增 73 项，先红后绿）；cargo test 184 通过 + clippy 零警告（CI 口径）；typecheck/eslint 0；真机七轮验收（1.9.12→1.9.19）。

> 签名说明同前：本版未附 Tauri updater 签名，自动更新链不含本版元数据，请手动下载安装。

## [1.9.11] - 2026-10-16

> **GUI v4 首批落地**（设计底账 `docs/design/gui-v4-capability-audit.md`：9 域 74 项能力不丢项清单）。定调来自 v4 操作语法稿——hacker = 操作感（对象一等公民/动词直达/因果即时闭环），不是配色。本批全是"现有 GUI 上长新能力"：布局与交互路径不动，五批功能 + 一次全表换肤。

### Added

- **线面板（线 = 一等对象）**：`line/list` 端点首次接入 GUI（此前从未被调用）——状态栏「线」入口，分线清单（环境/归属/活性点/最后活动），行点击 = resume 切线，行尾共享/转私有（`line/share·unshare`，403 文案原样透出）。Esc 链加 `close-lines` 层。
- **命令面板对象补全**：三个 v4 动词进命令面——`/resume <线>` `/kill <战役>`（走既有二次确认）`/mission <形态>`；输完命令名 overlay 自动切对象候选（线列表/战役/五形态），直输与选中执行同路径。
- **战役对象卡**：`/tasks` 选中战役行，详情从信号文本列表升级为结构化卡——FSM 四段轨道（盲跑→破冰→分拣→深挖，循环态不造假进度）、墙钟预算条（1s 实时续算）、采样行、崩溃类 chips、倒序信号 feed。
- **崩溃件检查器**：战役卡 chips 点击直达——`research/list` fuzz 桶对象化（crash-triager 分拣结论），指纹两级匹配（精确→includes），复制指纹/结论。

### Changed

- **全表换肤（仪器感五律）**：v4 token 对齐（强调色青→蓝 #6cb6ff，57 处硬编码 rgba 同步）；五律色彩审计抓 5 处违规（3 处"过程"误用成果绿改 accent、2 处"中断"误用危险红改琥珀），运行态全产品统一蓝；密度收紧（chrome 行高/输入区/行高 1.45）；50 处圆角清零。

### 验证

GUI 单测 515→553（新增 38 项，先红后绿）；全量 unit 2795 通过；typecheck/eslint 0；vite build 通过。真机验收 1.9.11 包（WebView2 缓存坑：重装需清 `%LOCALAPPDATA%\com.zhishi.app\EBWebView`）。

## [1.9.10] - 2026-10-15

> **新原生工具 `code_query`**（设计稿 `docs/design/code-search-design.md` v2）：研究环境内的 CPG 语义查询——模型用 CPGQL 问数据流/调用结构问题（"memcpy 且 len 来自报文字段"一语句命中），拿回 file:line + 截断上下文段落。立项依据：xerj spike 证"段落级检索 ≫ 文件级阅读"（7.7×），超大项目审计不再靠 grep 撞大运。joern 随 code-audit/pentest 配方分发，本版只做工具化 + 生命周期 + 成本控制。

### Added

- **`code_query` 原生工具**：`ensure_index`（按需后台建 CPG，分钟级大项目）/ `query`（CPGQL → file:line + sed 现取截断段落）/ `status`。CPG 建在 `<目标根>/.zhishi-cpg/` 随环境生灭（D10/D14），指纹（count+size+mtime）判 stale；截断纪律内建（top≤8 · 条≤1200 字符 · 总量≤10KB，Q3 教训）。与 env_exec 同层挂载（`chat-engine.ts` buildTurnStack）。

### Fixed（joern 4.0.656 E2E 实校钉正，单测抓不到、真链路才暴露）

- `-s` 在 joern 4.x 被静默忽略、掉 REPL 空退 0（假"0 命中"）→ `--script`；`importCpg` 返回 Option → `.get`；节点取位统一 `n.location`（无 .path/.line/.method），`lineNumber` 为 Option。
- joern 脚本 classpath 无 json4s（编译错）→ 手工拼 JSONL。
- `importCpg` 把 CPG 拷进 cwd `./workspace/`（8.5MB×2）污染目标树指纹引发重建风暴 → 查询 cwd 落 `.zhishi-cpg/` 内（指纹排除 + 随 CPG 清理）。
- 指纹 awk 的 `\$` 转义在 mawk 语法错（指纹恒空串）→ base64 包装只需一次 bash 解析，单引号内 `$` 原样。
- `execInEnvironment` 的 ok 只代表通道成功 → code_query 侧折入 exitCode，分得清"CPGQL 编译错"与"0 命中"；失败回注 joern 报错原文给模型自纠。
- `ensure_index` 改幂等：ready 时 no-op（不再每次 ensure 强推重建阻塞查询窗口）。

### 验证

typecheck 0 错；eslint 0 违规；vitest 全池 2743 通过（新增 8 项回归，先红后绿）；**E2E 实校**（joern 4.0.656 + usrsctp 真树）：§4 三问重放全绿——Q1/Q2 净荷 9.5KB、Q3 2.4KB（≤10KB 判据），时延 8~9s（≤60s），答案人工核对 ✓；坏查询回注编译错原文、指纹跨查询稳定。

## [1.9.9] - 2026-10-14

> **关键链路审查修复批**（依据 `docs/design/chain-audit-2026-10-14.md`，11 项跨层缺陷全部落地，每项先红后绿带回归用例）。主线三件事：执行现场按会话线绑定（不再读工作区全局选择）、旧会话接口补齐线归属授权、内部调度调用带受控认证身份。

### Fixed

- **环境锚串线（P1）**：交互 turn / refs 解析 / headless invoke 三处执行现场改按会话线绑定解析（含战役介入回合按目标线映射反查）；工作区全局选择只剩"创线"语义——同工作区两条不同环境的线不再互串执行现场。
- **旧会话接口遗漏线归属授权（P1）**：sessions 读/改/删/列表统一先由 metadata 解析 loopSessionId 再过 `canReadLine/canWriteLine`；`admin-archive` 五个 handler 同面收口；删除面未扩大（不含主轨迹文件）。
- **开启鉴权后内部调度被 401（P1）**：Rust 侧 cron execute-sync / session-state 轮询 / trust 上报挂 `ZHISHI_TOKEN` Bearer（与 CLI 同一 documented 通道；未开放 localhost、未动 Node 闸）。
- **记忆蒸馏消费旧会话文件（P2）**：pi 时代会话只写 `loop-sessions/`，蒸馏/研究弧摘录与土匪回路 judge 证据窗此前全部静默断供——读侧改两源兼容（绑定优先、旧文件兜底），pi 块数组展开 + 数字/ISO 双格式时间戳。**错记忆的罚分与好记忆的加分恢复生效**。
- **子代理 recall 契约断裂（P2）**：注册面与授权白名单同源（`DEFAULT_SUB_LOOP_ALLOWED_TOOLS`），指针卡提示的 recall 不再被 boundary 必拦；补了"长子回合原文持久化后实际可取回"的端到端断言。
- **战役崩溃游标不推进（P2）**：派单时点推进并持久化游标，同一批样本不再重复分诊；介入失败不回滚（下一批天然重扫覆盖，理由见代码注释）。
- **战役停止与在途介入竞态（P2）**：终态不被迟到回调复活；定时器异步拒绝有明确归属。
- **GUI 终端 WS 未带 token（P2）**：WS URL 拼 `?token=`（与 HTTP/SSE 同源），日志不落凭据。
- **内置 local 环境终端判不存在（P2）**：终端 resolver 读侧统一含内置条目的注册表。
- **Actor.source 传播丢失（P2）**：ALS 帧补传 actorSource，本机身份不再被重建为 token 身份误拒私有线。
- **报告导出按旧映射键读取（P2）**：导出端带 actor 走三段式新键解析 + 被导出线读权限检查。

### 验证

typecheck 0 错；vitest 全池 2735 通过（净增 39 项回归测试，全部先红后绿）；cargo test 175 通过；eslint/depcruise 改动面零违规。审查报告归档 `docs/design/chain-audit-2026-10-14.md`。

## [1.9.8] - 2026-10-13

> **auto-run 观察面补齐**：无人值守循环此前只有 list 一行状态，现在能看清单条 run 的全部细节并实时盯梢。

### Added

- **`zhishi auto-run show <id>`**：单条 run 详情——goal / criteria / budget 消耗进度 / stall 话术 / declaration（声明 + 证据引用）/ 终态原因 / 时间线。
- **`zhishi auto-run watch <id>`**：实时观察 run 状态（轮询刷新，终态自动退出）。
- **`auto-run/list` 列表带预算消耗进度**。
- 服务端配套：新路由 `auto-run/show`（readonly 角色，内存活动记录优先、回落盘上；`getAutoRun` 访问器）。

## [1.9.7] - 2026-10-11

> **子代理名册扩三席 + 一批硬化修复 + TSecBench 跑分工程件**。binary/pentest/whitebox 三域各补一个专家子代理；硬化面覆盖认证侧信道、进程退出 WAL 归并、长会话去重性能、文件锁热路径、便携模式路径等。新增 `bench/`（赛事工程件，不进安装包分发通道）。

### Added

- **三个新内置子代理**（域名册接线同步）：`finding-triager`（whitebox——SAST 海量告警的分诊/去重/排序，告警是线索不是结论）、`gadget-analyzer`（binary——利用原语枚举筛选，gadget/one_gadget/seccomp 摘要回主 loop）、`lateral-movement`（pentest——后渗透横向移动：内网侦察、凭据转储、AD 路径分析、横向推进）。
- **`bench/` 跑分工程件**（TSecBench，赛后归档）：`fake-platform.py`（openapi/v1 契约桩：限频/并发上限/duplicate 幂等/hint 折减/invalid_state 全口径）+ `bench-runner.py`（调度器——选题/并发闸/stale/时间盒/完成判定，控制回路移植自 CVE 研判流水线生产骨架）+ `SKILL.md`（提交纪律）+ `targets/lfi-target.py`（真 LFI 靶机）+ 设计稿 `docs/design/bench-run-design.md`。实测：假平台 4 题全自主通关 800/800（含真 LFI 利用），零人工介入。

### Fixed

- **token 认证的匹配位置侧信道**：`findTokenBySecret` 从 `Array.find` 短路改为全遍历累积——`find` 的早退让耗时取决于命中位置，逐字节猜 hash 有了时间 oracle（auth/token-store.ts）。
- **进程退出时 WAL 未归并**：memory-core 增加 `closeAllMemoryDbs()` + `process.once('exit')` 钩子——sidecar 信号退出走 `exit`（不触发 `beforeExit`），better-sqlite3 的同步 close 在该事件里安全。
- **长会话起跑/收尾去重的序列化开销**：`sameMessageContent` 从两次 `JSON.stringify` 全量比较改为结构化浅比较（逐块 type/text/data 比对），长跑会话每条 user 消息的 O(n) 序列化税消除。
- **文件锁热路径的 spawn 税**：Linux CLK_TCK 从首次取锁时惰性解析改为模块加载即解析（一次性 `getconf`），锁热路径不再付子进程成本。
- **`loopSessionFile` 空 id 幽灵文件**：清洗后为空时回退 `orphan-<时间戳>`，不再产出无 basename 的 `.jsonl`。
- **管理面 write-doc 的 50MB body 上限收窄到该路由**（原全局面放开），其余路由回到 axum 默认 2MB——收敛回环客户端的内存压力面。
- **代理配置在便携模式读错目录**：`proxy_config` 改走 `zhishi_data_dir()`（USB/ZIP 形态数据目录在可执行文件旁），不再硬编码 `~/.zhishi`。
- **sidecar port 文件原子写**（tmp+rename）——CLI 读者不再可能读到半截端口串误判 sidecar 掉线。

## [1.9.6] - 2026-10-09

> **恒思考模型"假死"修复 + pi 底座跨大版本**。deepseek V4.1 flash 这类思考恒开的模型，任务跑到后半程长推理会把输出预算整段烧光（`stopReason=length`、零正文零工具调用），用户被迫反复手敲「继续」才能推着走。根因：注册表的 `maxOutputTokens`（deepseek 384K、claude 64K/128K……）从来没接进引擎，非 kimi 供应商一律落 8192 缺省。本版接上；顺手修正空产出护栏的计数语义。底座 pi 0.84.2 → 1.1.0（跨 1.0 semver 稳定线），适配其 system 消息协议。

### Fixed

- **输出预算按厂商真实上限下发**：`resolveLoopModel` 把 preset/注册表的 `maxOutputTokens` 接进 `buildLoopModel`——此前只传了参数字段名 `maxOutputTokensParamName`、值整体漏接，全部模型落 8192 缺省；恒思考模型 thinking 烧穿 8192 → `stopReason=length` 零产出假死（轨迹实证：连续空回合、用户反复喂「继续」，deepseek anthropic 端点 `max_tokens` 官方 Fully Supported，按定价页 384K 上限下发）。
- **空产出护栏计数复位**：连续空回合 streak 原先只在「有产出的回合」清零——停车后用户每敲一次「继续」，模型再烧一轮预算依旧零产出、计数继续累加（报错「连续 2→3→4…」语义失真）。真实用户消息到达即复位：每次最多 1 次自动续跑 + 1 次报错，token 燃烧有界。

### Changed

- **pi 底座 0.84.2 → 1.1.0**：跨 1.0 大版本（TS7 构建、agent-core 大清洗、OAuth 重写；我们消费的全部接口面存续，唯一硬 breaking 是 `AgentContext.systemPrompt` 删除）。适配：自建头部 system 消息承载系统提示 + `toolsAdded` 工具声明放 `context.messages`（不占 prompts → 轨迹零污染，`declareToolChanges` 不再合成插入，`convertToLlm` 白名单补 `system`——与 pi 自家 Agent 播种同形）。1.1.0 另修「provider 忙/错误结束 turn 不重试」「上下文上限按 3.5 字符/token 估算」等与我们实机症状同族的问题。
- **升级门禁 smoke 修复时代漂移**（开发侧）：m1–m3 import 指向引擎核抽包后已删的转发壳、m3 引用已退役的段级压缩（第 3 节改写为窗口置换语义）、环境选择改 vm 优先/ssh 兜底/探活可达（fuzz VM 关机时代可跑）、硬编码 `hostname=fuzz` 断言改 tool result 实测值提取、m3 补子代理名册（缺名册时模型带 `agent` 参数调用被「未知子代理」拒绝，表象像引擎吞 details）。门禁恢复有效。

### 实测

- `typecheck` 干净；unit 快池 2693 通过（与升级前同水位）；smoke m1→m4b 全过（真端点 + 真研究环境：env_exec 回路 / 会话持久化与恢复续跑 / 边界规则与输出净化 / 窗口置换与关键消息存活 / delegate_task 子代理 / steering 队列 / thinking 事件序列 / stop 中断广播）。

## [1.9.5] - 2026-10-04

> **轨迹出料补齐**（团队模式的数据准备）。导出工具从「一条线一次、路径硬编码」变成「一个目录一次 + 清单 + 可指数据目录」。**本版不含产品侧改动**——动的是仓库里的外部工具 `scripts/zhishi-trajectory-export.mts`（不进 `tsconfig`、不进安装包），所以安装包与 1.9.4 同源；本版的记录价值在「工具能力与口径可追溯」。

### 批量出料

- **`--input <目录>` = 批量**：一次导出该目录下所有线（`--out` 作目录，每线一个 `<sessionId>.raw.jsonl`）。「哪些文件是线」按产品持久化层同口径筛（`*.jsonl`；同目录并存的 `<id>.archive.json` 与 tmp+rename 中间文件自然排除），另有「缺 meta 行即不是线」的兜底——这类文件进 manifest 的 `rows[].error` 并**跳过，不中断整批**（退出码 2）。
- **`--manifest`（默认 `<out 目录>/manifest.json`）**：每线的 `sessionId / input / out / cwd / messages / roles / system-prompt 记录数 / 产物行数 / 行类型分布 / 压缩边界与前后 token / 链错数` + 批次合计——训练侧拿到的是**可核对的批次**，不是一堆散文件。
- **`--data-dir <path>`**：数据目录只认 `--data-dir` / `$ZHISHI_DATA_DIR` / `~/.zhishi` 三个来源，**刻意不复制产品侧三级链**（`ZHISHI_DATA_DIR → ZHISHI_CONFIG_DIR(legacy) → ~/.zhishi`）——抄一份就会漂，legacy 那级对数据准备工具也没有意义。团队大脑跑在 `~/.zhishi-brain` 这类目录时，硬编码 `~/.zhishi` 会一条线都找不到。
- **`--limit <n>`**：小样本试跑（先 `--limit 3 --dry-run` 看一眼再全量）。
- 主流程拆成 `runOne`（单线 → 一行 manifest 数据）+ `main`（单线/批量分派）；LLM 与摘要缓存改成整批加载一次（config 只读一次、缓存跨线复用省调用）。单线模式行为与 1.9.4 逐项一致（含模板对账打印、`--report`）。

### 顺手两处修复

- **单线模式先建输出目录**：out / report / manifest / summaries 四处写盘点统一改成「先 mkdir 父目录再写」（批量模式本来就会建）——以前给一个还不存在的 `--out` 目录会直接 ENOENT 失败。
- **摘要压缩告警文案订正**：`truncated` 覆盖「逐条截断」与「省略窗口中段」两种情形，而打印的 token 数是**压缩后**的估算，于是日志出现自相矛盾的形状（「估算 83874 tok，超出 --summary-max-tokens=90000」）。改为如实说明压缩方式与后果（该窗口最早/最细的部分可能未进入摘要）。

### 实测（真实数据，非夹具）

- 两条训练用真线：`muqgoj8x-…`（5002→5034 行源 → **7964 行产物 / 17 个切分点**）与 `mut8fgrr-…`（601 行源 → **1088 行产物 / 3 个切分点**）；**全部 LLM 摘要、0 机械兜底、结构完整、链完整性 0 异常**；一次摘要输出撞上限被自动重试兜住。
- 工具仍不进单测池（`scripts/` 不在 `tsconfig`/`vitest` 覆盖范围），验收靠实跑，`scripts/README.md` 已写明。

## [1.9.4] - 2026-10-02

> **让界面与探测都说真话**。三件小事：环境详情把「能力（推导）」与「配方绑定」两类数据在措辞上分开（起因：配方里只有 `pwn`，能力里却有四个域）；宿主 WinDbg 探测补上 Store 版；`win-kernel` 不再在 guest 面声明宿主侧工具。

### 展示（GUI）

- **能力（推导）行加悬停说明**：它是**探测推导**（= 绑定配方所属域 ∪ 环境里实际探到的「独占」工具所属域；1.9.3 起跨域共用工具不算证据、撞名按判别式探测），带本次探测时间与重推入口，并明确「与配方绑定是两回事」。
- **配方绑定区**：每个配方 chip 显示 `pwn · binary`（无域归属显示「无域」，如 `dev`）；追加绑定的下拉也带域；分节标题补上「括号内 = 该配方归属的研究域」。
- **侧栏配方徽标**的悬停说明同步补归属域，并点明「配方是构建来源、域是研究域，两者都不是能力」。

### 探测

- **宿主 WinDbg 探测覆盖 Store 版**：`winget install Microsoft.WinDbg`（`win-kernel` SKILL.md 自己教的装法）装的是 **Store 版**，可执行名 `WinDbgX.exe`；原先只认 `where windbg` 与经典 SDK 路径，按自家文档装的用户会永远看到「缺 WinDbg」——而这是本机工具链面里唯一带安装引导的项。
- **`win-kernel` 的 `tools[]` 去掉 `windbg`**：它是双机调试的 client，跑在宿主（由本机条目探测），guest 里永远没有它；声明留在 guest 面只会换来一条必然的「声明了但环境里没有：windbg」。注：配方是 seed-if-missing，本条只触达新建环境。
- **审计提的另两条经核实不成立、不动**（避免按猜测乱改）：`llvm-symbolizer`（fuzz 的自检是 fatal 项——缺了镜像根本构建不过）、`analyzeHeadless`（rev 的 `setup.sh` 已把它软链进 `/usr/local/bin`）。

### 文档

- `docs/spec/security_researcher_agent_tech_plan.md` 的域口径订正：不是「七域」，而是 9 个**桶** + 4 个活跃**域包**（redteam/malware 暂缓、intel 横切 D29、ctf 补充 D30、fuzz 1.6.7 分桶），并指向 `src/server/domains/task-kind-projection.ts` 这个唯一事实源。

## [1.9.3] - 2026-10-02

> **能力真相 + 安装链止损**。两件事：域证据不再被共用工具虚报（系统提示里不再出现该环境根本没有的工具）；pentest 系的安装链从「一条命令装五个包」改成逐包容错，并接上上游真实分发通道——PyPI 上**根本没有** `netexec` / `enum4linux-ng`，`graphql-cop` 被 quarantine，原先那条命令在解析阶段整体失败，把这五个包（含能装的）一起拖没了。

### 能力推导（域 = 真相源）

- **域证据改「独占工具才算」**：一个工具被**不同域**的配方共同声明时，它不构成任何域的证据（真实配方里 `python3` 被 9 个配方声明、横跨 binary/pentest/ai-security；`nc`/`socat` 横跨两个）。此前任何容器都会被自己的基础镜像反推出三四个域，`<zhishi-capabilities>` 段跟着把该环境根本没有的 `nmap`/`sqlmap`/`opengrep` 写进系统提示当「可用工具」，模型照着用、白烧轮次。同域内多配方声明仍算独占（`gdb` 被 pwn/fuzz/fuzz-vm/rev 声明，都在 binary）。
- **fuzz 桶的蒸馏经验回流**：新增 `domains/task-kind-projection.ts`，把「报告骨架投影」与「蒸馏注入放行」收进同一张表（两列，因为两者本就不同）。此前注入侧只硬编码放行 `ctf`——而 9 个桶里除它以外全部永远进不来，包括 1.6.7 R5 为挖掘任务加的 `fuzz`（mission=discover 的会话按教学强制落它）：挖掘主线的经验攒了、蒸馏了，回流断在最后一步。归属：`fuzz`/`malware`→binary、`redteam`→pentest、`ai-security` 自成域、`ctf`(D30)/`intel`(D29) 跨域，表外桶按跨域放行（宁多勿缺）。

### 探测与配方

- **撞名判别式探测**：`sg`（ast-grep 与 util-linux 的 setgid 执行器同名——任何 ubuntu 镜像恒命中，凭空给环境加上 whitebox 域）、`python`（Windows 应用执行别名存根，`where python` 恒命中却 import 不了任何东西，判据改为真跑一次）、`httpx`（pip 的 httpx wheel 无条件声明同名 console script，会覆盖 ProjectDiscovery 那只）三处加判别式探测，并把「撞名名单」立成守卫测试。
- **安装链逐包容错 + 上游通道**：pentest / pentest-vm / pwn-vm 的 pip 链改为按来源分包、各自回落、各自 WARN。`netexec` 走上游官方 `pipx install git+…/NetExec`（gh-proxy 回落，命令名仍是 `nxc`）；`enum4linux-ng` / `graphql-cop` 无可用 PyPI 分发 → git clone + 依赖 + 包装脚本（不软链 `*.py`：不依赖上游脚本的 shebang 与可执行位）。修掉 pentest-vm 那条「链尾无兜底 + `set -e`」的中止点——它会让其后的 SecLists / nuclei / katana / subfinder / httpx / arjun / ZAP / playwright 浏览器**全部不执行**（pwn-vm 有同类缺陷，一并补）。
- **安装纪律守卫**（bundled-recipes 单测三条，先在旧脚本上验红）：pip 链必须有 `|| echo`/`|| true` 兜底 / 无 PyPI 分发的包名不得当 PyPI 包名装 / 必须走上游通道。

### 两个操作注意

- **配方是 seed-if-missing**（`commands.rs`：已落盘配方永不覆盖）——安装链修复只触达**新建环境**与缺失自愈。存量环境要生效：删掉 `~/.zhishi/environments/<配方>/` 让它重播，或按 SKILL.md 在环境内手工补装。
- **能力集合的清理**走 GUI 侧栏「⟳ 重推能力集合」（等价命令 `zhishi domain check <域>`）：本版只改推导规则，已落盘的旧集合要重推一次才收回。

## [1.9.2] - 2026-10-02

> **域 / 绑定 / 能力推导的错位收口**——移除「起个名字就换域」「名字撞车假在场」「死参数」这类**语义错位**（不做叠加补丁），不改轨迹格式、不改留痕 schema。

- **`sg` 撞名改判别式探测**：code-audit 声明的 `sg`（ast-grep）与 util-linux 的 setgid 执行器同名——`command -v sg` 在任何 ubuntu 镜像都成立 → 探测假 OK「ast-grep 在场」→ 工具→域反推把 **whitebox** 并进无关环境的能力集合，提示词里因此出现该环境根本没有的工具。现按 `sg --version` 输出判别（ast-grep 打 `ast-grep x.y.z`，util-linux 打 `sg from util-linux`）。**探测层是唯一随包生效的修复点**：配方是 seed-if-missing（`ENVIRONMENT_RECIPES_VERSION` 只补缺失目录，已落盘配方永不覆盖），改配方声明对既有安装无效。
- **绑定证据去 `id`**：环境 id（系统生成 `zhishi-<recipe>-<hash>` 或人工自由文本）不再当配方名用——「环境叫 pentest 就判成 pentest 域」「叫 pwn 就并进 binary 的能力清单」是错位。候选口径 `recipeIds ∪ recipeId ∪ vmName` 收敛为单一函数 `boundRecipeIdsForEntry`，四处调用共用（域推导 / 能力清单的环境过滤与绑定展示 / 会话域基线 / `env setup` 补齐目标）——本 bug 正是候选链抄了四份、改三份才漏的。
- **域清单加载排序**：`loadDomainManifests` 输出按目录名排序。顺序不是装饰：能力集合按清单序排列，而会话域基线取「集合首个 research 域」——此前押在文件系统 readdir 顺序上，同一个容器在两台机器上可能判成不同域。
- **`domain/check` 精确匹配**：工具自检的现场选择不再用 `name.includes(recipeId)` 子串匹配（给 `pwn` 配方挑中名为 `pwn-vm（pwn-vm）` 或 `zhishi-pwn-*` 的条目，探测照跑、漂移结论挂错环境且不报错），改用 `findProbeTargetForRecipe`（容器名精确相等 ∪ 绑定配方命中）。
- **死参数删除**：`SecurityCapabilitiesDomainOptions.domain` 自 1.4.3 起函数体不再读它，调用方却还在传（按注释理解会以为「传域能收窄能力清单」）。删参数、改调用方、订正测试与陈旧注释。
- **陈旧枚举抄本 8 处**：GUI promote 弹窗的域闭集（抄本缺 `fuzz`——挖掘会话产出的经验在 GUI 里根本选不到自己的域）、CLI 帮助、admin API 帮助 ×2、`bundled-expert/README`、`docs/user-guide.md`、`docs/expert-import-guide.md`、`domain-manifest` 字段注释（抄本缺 `whitebox`）、design 文档「七类」计数。GUI 改为直接引用 `RESEARCH_TASK_KINDS`。
- **回归护栏**：以上各处均先写能复现的红测试再修（含「配方声明词不得与系统同名程序撞车」的守卫测试与能力集合顺序确定性测试）。
- **新增外部工具** `scripts/zhishi-trajectory-export.mts`（loop-session 轨迹 → 训练流水线 raw session log，离线数据准备；不进 tsconfig include、不 import 运行时模块）+ `scripts/README` 条目。

## [1.9.1] - 2026-09-30

> **轨迹补全系统提示正文**——「模型被告诉了什么」从此有据可查（WREN 在真实轨迹上发现的完整性缺口：用户消息引用了系统提示的 `<zhishi-mission>` 段，而 jsonl 里只有引用没有正文）。

- **轨迹新增文件级记录** `{"kind":"system-prompt","hash","content","at"}`：系统提示不再「现组现喂、从不落盘」。记录不是消息（不过角色过滤器），与 meta 同级。
- **变更才写**：文件锁内对盘上最后一条记录做 sha256 比对——提示词未变的线零写盘、逐字节不动；引擎侧用 turn 起跑快照做快速路径，跨重启/跨进程正确性由锁内复核保证。
- **位置确定性**：按 `pos` 交错序列化，记录落在「上一轮消息之后、本轮 user 之前」——「模型在那一刻看到了什么」在文件里可复现（raw 行序：meta → system-prompt → user → assistant）。
- **两个写盘点**：交互 turn 与 headless invoke，都在组装后、喂模型前落盘；失败重试一次 + 报警（与轨迹完整性同纪律，不静默）。
- **读出**：`LoopSession` 暴露 `systemPrompts`（带回放位置），GUI/回看可展示；记录永不进 `messages`（LLM 可见列表不变）。
- 既有读-改-写路径（append/fork/truncate/压缩与治理游标标记）全部携带记录；fork/truncate 保留截断点之前的记录。

## [1.9.0] - 2026-09-30

> **轨迹完整性保障**（WREN 的硬要求：不管单机、不管团队模式，始终保证轨迹完整性）。完成轮的 jsonl 与旧行为逐字节一致；被中断的轮次从此盘上有据可查。

- **用户消息起跑即落盘**：turn 起跑时（含 FIFO/steering promote 那一刻）先把 user 消息写进 `loop-sessions/<线>.jsonl`——以前只在 turn 完成时落盘，turn 中途崩（杀进程/掉电/watchdog）整条轮次连用户消息一起消失。排队消息只在真正起跑时进轨迹（轨迹反映执行序不是到达序）；turn 收尾按 role+content 去重（三项全成立才摘首条，宁可重复不可盲丢）；历史装载同步摘掉尾部起跑消息，LLM context 不出双份。
- **中断轮次补系统注记**：四个恢复/重放路径检出「尾部孤立 user（无模型响应）」时补 `⟦系统注记：上一轮中断…⟧`（幂等——注记本身落盘，再装载不重复）；**团队模式防误标**——该线有别的 live 引擎正跑 turn 时跳过（那多半是人家起跑即落盘的当轮消息，不是中断残骸）。
- **`memory.db` 加 `PRAGMA busy_timeout = 5000`**：跨进程并发写撞 SQLITE_BUSY 从「直接抛、丢留痕」降级为「等 5 秒、慢一拍但不丢」。
- **`writeFileAtomic` 补 fsync**：tmp 文件 fsync 后再 rename、rename 后再 fsync 目录——掉电时已写轮次真的在盘上。
- **写失败不静默**：落盘失败重试一次（200ms），仍败则进 GUI 日志面板 + 统一日志文件（带线 id 与错误）。
- **真机崩溃注入实证**：真 sidecar + 真模型，turn 中途强杀——盘上留下被中断轮次的 user 消息（旧行为=整条消失）；重启后自动补系统注记；完成轮不误标。

## [1.8.10] - 2026-09-29

> **模型切换校验修复**：discovered 目录（set-key 自动拉取的实时模型）可切可选 + 内置收录 `deepseek-flash`（DeepSeek V4.1 Flash）。

- **「列表有、切换报无模型」绝根**：`model/list` 展示合并 `presetCustomModels`，而 `/model use` 的校验只查内置目录——discovered 模型（如 `deepseek-flash`）看得见却切不了（WREN 实测「供应商 deepseek 无模型： deepseek-flash」）。两个分支（显式供应商校验 + model→provider 反查）都把 `presetCustomModels` 计入「有模型」判定。
- **内置收录 `deepseek-flash`（DeepSeek V4.1 Flash）**：官方 2026-09-10 发布的现行 Flash 模型，规范 ID 就是 `deepseek-flash`（1M 上下文 / 384K 输出 / 原生多模态，端点实测 + 官方文档一致）；旧 `deepseek-v4-flash` 已退役并路由到本模型，保留兼容不删。

## [1.8.9] - 2026-09-29

> **模型目录修复**：kimi / anthropic-api 的模型 ID 自动拉取打通 + kimi 目录跟进官方命名（kimi-for-coding 即 K2.8 Preview）。

- **`model/set-key` 自动拉取补齐两家**：自动拉取的条件是 provider 有显式 `modelListUrl` 或 `apiProtocol === 'openai'`——kimi（apiProtocol='anthropic' + 无端点）与 anthropic-api（无端点）两条都不满足，set-key 后永远不拉、模型 ID 只能手填（WREN 实测发现，`presetCustomModels` 里它们从未有 discovered 条目）。补上官方端点：`kimi → https://api.kimi.com/coding/v1/models`（用配置 key 实测返回 4 个模型，形状兼容）、`anthropic-api → https://api.anthropic.com/v1/models`（官方文档端点）。
- **kimi 内置目录跟进官方命名**：官方把 `kimi-for-coding` 静默升级到 **K2.8 Preview**（同一 ID 延续，端点实测 display_name 已是 K2.8 Preview）——内置目录的「Kimi K2.7 Code」改为「K2.8 Preview」，highspeed 改为「K2.7 Code Highspeed」（均与官方 display_name 一致；规格端点不返回，保持原值不臆造）。

## [1.8.8] - 2026-09-29

> **团队协作补丁**：模式角标（「当前是团队模式还是单机」界面明示）+ 传输定案（SSH 隧道——混合内容实证）。

- **状态栏模式角标**（WREN 提出）：常驻显示当前操作落在哪个大脑上——`本机`（dim）/ `团队大脑 · <host>`（cyan，tooltip 给完整 URL）/ `团队大脑 · 连接失败`（amber，tooltip 给具体错误）/ 连接中；点击经 `openSettingsTab('connection')` 直达设置 → 连接页（store 新增 `settingsTab` 初始页签字段，常规入口缺省 'model' 与旧行为一致）。
- **传输定案 = SSH 隧道（实证）**：成员 GUI 直接填 `http://<服务器IP>` 会被 Chrome 混合内容规则在请求发出前拦截（webview 的 `http://tauri.localhost` 是安全上下文，非回环 http 不允许——回环豁免，这就是本机 `127.0.0.1` 一直没事的原因）。可用路径：SSH 隧道（`ssh -L 7411:127.0.0.1:7411 user@server`，成员连 `http://127.0.0.1:7411`）/ HTTPS（后续）/ 本机回环；CLI 不受此限。设计文档开放问题三项随之全部收口（`docs/design/1.8.7-team-collaboration.md`）。

## [1.8.7] - 2026-09-29

> **团队协作**（设计定稿见 `docs/design/1.8.7-team-collaboration.md`）：一个团队大脑（服务器上唯一的 sidecar）+ 远端客户端（应用 / CLI）。研究线双线制（共享线与私有线都要）、环境全部在服务器上。dsh 插件（dsh-zhishi-tools）弃用、不在本周期范围。

### 客户端远端模式（P0.5）

- CLI `zhishi --server http://host:port --token …`（/ `ZHISHI_SERVER` / `ZHISHI_TOKEN`）：一经设置，所有请求发往该地址，`--port`/`ZHISHI_PORT`/`sidecar.port` 链与「本地自立 sidecar」整体短路——远端不可达是硬错误，绝不静默回落本机；token 挂 `Authorization: Bearer`（admin 与非 admin 路由同口径）。本机模式一字节不变。
- GUI 设置新增「连接」页（本机 / 团队大脑，地址 + token）：远端时 Rust 的本地 sidecar spawn 彻底关死（`start_global_sidecar` 一处闸盖住启动直调与 monitor 自动重启；`remote-mode` marker 文件解决「webview 加载晚于启动 spawn」的竞态）；远端不可达 = 明确 failed 态。

### 大脑可达 + 鉴权（P1）

- `--host` / `ZHISHI_HOST` 绑址参数化（默认 `127.0.0.1`，本地一字节不变）；**硬安全闸**：非回环地址 + 未启用鉴权 → 拒绝启动（该 API 能 docker exec，绑外网无鉴权 = 给局域网发 root）。
- 唯一鉴权闸 `verifyHttpAuth` 包裹全部 HTTP（admin/非 admin/SSE/WS upgrade——term pty 单独过闸，Authorization 头优先、`?token=` 兜底）；token 只存 SHA-256 哈希；auth 关闭且回环时与 1.8.6 逐字节一致。
- 角色三档（readonly < operator < reviewer）+ 全量路由分类表（`src/server/auth/roles.ts`，100+ 条逐条归类；未登记兜底 = reviewer，fail closed）。auth 管理面：`zhishi auth list/add/revoke/enable/disable`（add 只打印一次 secret，落库只存哈希；enable 零 token 拒绝防锁死；`config/set` 的 protectedKeys 加 `auth` 防提权）。
- CORS：auth 关闭时逐字节保持 `ACAO:*`；启用时收紧为 allowlist（Tauri webview 两种 origin + 回环）。
- **顺带修复存量 bug**：`config/get` 明文回传 `providerApiKeys`（脱敏函数只按键名匹配，map 内层键是 provider id 不匹配）——现整棵子树所有字符串叶子一律脱敏。

### 身份贯穿（P2）

- actor 管线：鉴权闸返回 actor（token 命中 = 连接身份；关闭时 = 文档化 `local`），挂进既有 ALS 日志上下文；turn 起跑人捕获（send 时抓请求 actor → 起跑时按线登记，cron/auto-run 的 headless 入口在 invoke 时抓）。
- 五处署名缝（全加字段、旧数据全容忍缺值）：`CorrectionEntry.byUser`、expert `reviewer`（auth 启用时一律取连接身份——表单字段不能冒签）、trust `actorName`、`research_events` 加 `by` 列（memory.db 迁移，迁移前强制备份）、`SessionClaim.owner`。
- boundary/decision 归属：pending 条目带 `requestedBy`/`respondedBy`；respond 端点做纵深角色校验并记录应答者。

### 文件传输 + 环境占用（P4/P5）

- 文件传输：`zhishi env put-file / get-file`——成员笔记本 ↔ 服务器环境端到端（上传经托管 spill + 内容哈希去重 + 200MB 上限，docker cp 补面；下载经 refs 库，写盘时校验 sha256）。真 docker 端到端实证。
- 环境占用：内存占用模型（哪条线/谁在用/何时起），`environment/list` 与 `ps` 投影；up/down/exec 撞他人占用时带警告（警告不锁）；boundary-ask 的 objects 带占用行（审批者看得见）。

### 双线制 + 多引擎并发（P3）

- **引擎多线化**（P3a 行为保持重构 + P3b 放上限）：`defaultEngine` 单例 → 按线的引擎注册表；per-line busy/steering 队列/abort——线 A 的 turn 不再阻塞线 B；空闲 30 分钟回收（transcript 在盘不丢历史），下次访问惰性重建；活跃线变 per-actor（本机恒 `local`，单用户逐字节一致）。
- **双线制**：私有线默认（owner 读写），共享线显式开（`zhishi line share/unshare <id>`，已存在的私有线可转团队线）；`env-sessions` 键扩展 `workspace::[user|shared]::envKey` 且旧键回读（现有 22 条线的映射不断链）；归属未知的旧线 = 全员可读、operator+ 可写。
- **SSE 按线分流**：`broadcast(event, payload, {line})` 路由元数据通道——payload 形状钉死的事件线上字节零变化，过滤发生在 fan-out 层；私有线只发给 owner，共享线发给全体。
- **respond 角色死结的 B 案**（WREN 定）：boundary/decision 应答路由档降 operator，规则 = reviewer 任何线可答、operator 仅答自己名下私有线（「自己的线自己批」），共享线与归属未知线维持 reviewer-only。

### 冒烟实弹揪出的修复

隔离数据目录起真 server + 三档 token 实弹，揪出三个单测未盖住的归属缺陷并修复：① 新线铸造不登 owner（`/chat/reset` 的私有线永远「归属未知」，非主读拿到 200、owner 自己 share 被 forbidden）；② 未知 actor 的「当前线」继承别人的私有线（懒铸一条自己的线代替）；③ respond 权限检查先于存在性（operator 对不存在的 ask 收到误导性 403，应 404）。

### 兼容性承诺

所有新行为 opt-in：绑址默认 `127.0.0.1`、auth 只在配了 token 时启用、远端模式是显式开关、引擎上限默认不放——本地单用户路径与 1.8.6 一字节不变（全量测试 219 文件 2878 passed 钉住）。

## [1.8.6] - 2026-09-28

> **environment/exec 扩面——docker/ssh 条目直通**。dsh-zhishi-tools 桥接实测暴露：admin exec 只服务 guest 通道 VM，docker/ssh 环境被硬拒——桥接插件的环境执行面缺主干，本版补上。

### 修复
- **`environment/exec` 分派扩面**：docker / ssh 直达条目经 `execInEnvironment`（loop/env-exec 统一执行通道：docker exec / ssh 一站到位）；仅断网隔离 guest VM 走 vmGuestExec 编排（guestPassword 瞬传只对它有意义）。实测 dev sidecar exit 0 实回容器输出

## [1.8.5] - 2026-09-28

> **intel 数据毁灭修复（快速跟进）**。1.8.4 发布当天实机实证：全量回填后 `pruneBySize` 按文件大小判断达标，SQLite 删行不缩文件导致循环把全表删光——本版修复达标信号并补回归测试。

### 修复
- **intel `pruneBySize` 达标信号改数据实际占用**（`(page_count − freelist_count) × page_size`——删除即时反映）：旧实现按文件大小判断，无 VACUUM 时文件不随删除缩小，minimal 模式（maxSizeMb=300）在大库上把全表删光（实证 398,591 行）。每批删完 checkpoint 让被删页进 freelist；收尾一次 VACUUM 回收磁盘。回归测试钉死「保新删旧、不超预算、不全灭」

## [1.8.4] - 2026-09-28

> **记忆核独立成包 + 桥接投影面 + 看门狗工作不丢**。最小拆的关键一步：zhishi-memory-core 抽成独立 npm 包（引擎核可外嵌的实证）；sidecar 开放四个桥接端点供外部 harness（dsh-zhishi-tools）薄桥消费；loop-core 静默看门狗修复「turn 超时失败丢消息」。

### 新增
- **zhishi-memory-core 记忆核包**（`packages/zhishi-memory-core/`，最小拆方案 A）：记忆存储/蒸馏/研究域枚举抽成独立 npm workspace 包，仓内经 `zhishi-memory-core/*` 子路径消费；相对 import 补 `.js` 后缀，dist 可被裸 Node ESM 直接加载（第三方宿主嵌入的前提）
- **admin 桥接投影面**（四端点，纯增量零改既有逻辑）：`archive/op`（模型语义档案写——复用 loop research_archive 工具执行体，举证强度同口径）、`claims/read`（治理弧产物投影）、`research/distilled`（安全蒸馏摘要投影）、`distill/run`（手动触发两条蒸馏弧）

### 修复
- **loop-core 静默看门狗宽限排空**：模型流挂起触发超时后，turn 的 loop jsonl 不再丢失——超时先上屏 error，宽限窗口（`modelWatchdogGraceMs`，缺省 60s）内复用持久 pending 继续消费，晚到的 agent_end 照常续存（实机 2026-09-28：deepseek 挂起 90s 后 55s 恢复并完成，旧行为 iter.return 杀生成器致消息蒸发；修复含 race 丢弃在途 next 的二重 bug）

## [1.8.3] - 2026-09-23

> **多开正确性验证固化**。产品代码与 1.8.2 等价——本版把交错并发验证测试纳入发版链（双 run 不同延迟 invoke 交错跑完，断言状态/落盘隔离 + 时间窗重叠真并发）。

### 新增
- 多开交错并发验证测试（`auto-run.unit.test.ts`）：单机多开（同 workspace 异 envKey 并行放行）的动态正确性证据

### 修复
- 无

## [1.8.2] - 2026-09-23

> **CLI auto-run 自立 + 单机多开**。设计：`docs/design/cli-sidecar-autorun.md`。

### 新增
- **CLI ensure sidecar**（`src/cli/sidecar-ensure.ts`）：无 GUI 场景（服务器/cron/pipeline）CLI 自立全局 sidecar——探测 `sidecar.port` + `/health` → 活 → 复用（GUI 拉起的照常复用）；死/无 → detached 拉起（node = `process.execPath`，server 脚本从 resources 布局推导，dev 回落 repo 源）→ 轮询健康 → 写 port 文件。落 Node CLI 层而非 Rust `cli.rs`——PATH 的 `zhishi.cmd` 不经过 `cli.rs`，Node 层才覆盖全部入口（含 `ZhiShi.exe` 直调）。显式 `--port` / `ZHISHI_PORT` 场景不 ensure（调用方负责）
- **单机多开**：`startAutoRun` 互斥闸收窄——同 workspace 放开（各 run 独立 loop 线/按 rid 落盘/按线过滤事件，1.7.5 已就绪），同 envKey 仍拒（环境 = 执行现场，两 loop 同容器并发会互相干扰）。GUI 不改：观察第一条活跃 run、Esc 语义保留

### 修复
- 无

## [1.8.1] - 2026-09-23

> **渗透打点打法层**——专家库 42 条蒸馏（对抗口径：入口=RCE）+ foothold-analyst / recon-triager 双子代理 + pentest 配方侦察件。打法知识进专家库不进核心；无资产边界，唯动作红线三禁（禁破坏 / 禁 DoS / 禁删除）。设计：`docs/design/pentest-foothold-layer.md`。专家库 YAML 在 ZhiShiExpertKnowledge 仓，评审后 `zhishi expert import`。

### 新增
- **专家库 42 条（pentest 域，provenance=user）**：入口证据标准 8（四问门/反面清单/Layer-Ordering Trap/Pre-Severity Gate/Marker/Body-Diff/统计样本/撤回纪律）+ 侦察层 13（被动情报管线/凭据 OSINT/secret 正则与验证器/Swagger-GraphQL 探测/soft-404 对照/归属分诊/攻击面建模/备份高产清单/子域接管/指纹→CVE 工作流/边界设备优先/边界设备检测矩阵/退避阶梯）+ RCE 链 14（反序列化/命令注入/上传/SQLi/SSRF/SSTI/认证绕过/IDOR/Legacy-Protocol/SAML-JWT/业务逻辑/CVE 适配，全带验证靶标）+ 凭据与纪律 7（喷洒五阶段+硬顶/凭据复用矩阵/三层持久化/IOC 清理/作业启动纪律（三禁）/死路记录与 reopen/置信度三级）
- **双子代理**：`foothold-analyst`（单点攻击面深析——假设驱动多向量验证 + 四问门 RCE 判定）、`recon-triager`（批量侦察分诊——归属筛查/假阳性过滤/置信度分级/攻击面评分 → 优先级队列）；注册进 pentest 域 `subagents[]`
- **pentest 配方侦察件**：subfinder/httpx 入 projectdiscovery 安装循环、arjun 走 pip（镜像回落 + 降级 WARN 惯例）；两配方 SKILL.md 加工作台目录约定 `<target>/{intel,recon,enum,findings,exploit}/` 与黑盒六步工作流
- **rev 配方固件验证链**：binwalk + qemu-user-static（`TOOL_PROBE_COMMANDS` 按任一架构二进制在场判定——包不提供同名二进制）

### 修复
- 无

## [1.8.0] - 2026-09-22

> **Windows 研究配方族**——office-lab / browser-lab / win-kernel 三个 VM 配方，补齐 Windows 研究场景覆盖（域渗透挂起另立项）。全部站在 pwn-win 已验证的机制上（adopt/build/快照/断网 guest 通道/能力推导复用），唯一机制增量 = `debug:` frontmatter 段。设计：`docs/design/windows-research-recipes.md`。

### 新增
- **office-lab / browser-lab**：版本钉死的 Office/Chrome 旧版目标（下载块占位拒绝执行 + 获取指引；winget 优先；滚动发布走 Authenticode 验签——D-T2 供应链纪律的配方级落地）+ 符号自动配置（`_NT_SYMBOL_PATH` Machine 级 + symchk 缓存）+ oletools/sysinternals/cdb 工具链 + PageHeap/TTD 崩溃显形工作流（`bundled-environments/`）
- **win-kernel**：`debug:` frontmatter 段（transport: pipe + 管道名）——`vmEnvUp` 启动前往 vmx 注入 kd 串口管道（**幂等、放 revert 后防快照覆盖、运行中 VM 绝不写、注入失败显式报错**）；guest 内 bcdedit 调试三连（debug on / dbgsettings serial / testsigning on）+ WDK 可选段；本机环境 `windbg -k com:port=\\.\pipe\<名>,pipe` 直连闭环（`src/server/environment/recipes.ts`、`vm-lifecycle.ts`）
- **探测映射 +7 词**（office-2019/chrome-old/oletools/sysinternals/wdk/osr-loader/verifier——posix 恒 MISS 不误挂 Linux 域）；三配方挂 binary 域；`ENVIRONMENT_RECIPES_VERSION` 7→8

### 修复
- 无

## [1.7.11] - 2026-09-21

> **本机条目拒绝配方绑定**——本机能力面 = 实机探测结果，绑定即虚假能力。

### 修复
- **bind-recipes 守卫**：对本机条目显式拒绝（虚拟内置 id 查找前直通 + 物化副本查找后双守卫）——此前虚拟条目报「未找到环境」（误导）、物化副本可绑（注入未安装工具的虚假能力，与本机实机探测体系冲突）。文案指引 `zhishi env probe local`（`src/server/admin-api.ts`）
- **GUI**：环境详情弹窗对本机隐藏配方绑定 UI，换成「能力面 = 实机探测」说明；`EnvEntry.kind` 类型联合补 `'local'`（`src/gui/src/components/Modal.tsx`、`src/gui/src/client/api.ts`）

## [1.7.10] - 2026-09-20

> **本机条目归位「运行中」组**——本机无启停语义、永远可用，不再显示在「已停止」组。

### 修复
- **显示归位**：`resolveEnvState` 对本机恒 `running`；侧栏「运行中」组合成本机行（`本机 · Windows 宿主` + 绿色状态点）；「已停止」组不再出现本机（`src/gui/src/model/envs.ts`）
- **菜单收口**：本机行 ⋯ 菜单不再出「停止」按钮（无实体可停，服务端 down 本就显式拒绝）（`src/gui/src/model/env-down.ts`）

## [1.7.9] - 2026-09-20

> **本机条目 GUI 准入修复**——1.7.8 内置本机条目落入「已停止」组被准入闸拦截（点击弹「环境未启动」），本机永远可用不该拦。

### 修复
- **本机条目点击放行**：照 ssh 1.5.10 先例，kind='local' 点击直接锚定（select），不再弹「环境未启动」（`src/gui/src/model/access-gate.ts`）
- **行内文案**：`local · 已停止` → `本机 · Windows 宿主`（无启停语义不显示"已停止"）（`src/gui/src/model/envs.ts`）

## [1.7.8] - 2026-09-20

> **本地研究环境（Windows 宿主）**——宿主机即靶标的本机研究通道（设计 `docs/design/local-env-design.md`）。拍板口径：**流程与其他环境一致，零新自动化**——本地环境为内置已登记条目（kind='local'，开箱即有，无需登记），探测/补装复用现有机制（capability-derive 批量探测 + engine-install winget 半自动，人点触发），**大模型不参与环境配置**。内核/BSOD 级研究仍走 pwn-win VM（快照回滚不可替代）。

### 新增
- **kind='local' 内置本机条目**：虚拟内置（`listEnvironments` 写回口径零侵入，探测刷新才物化带状态副本）；`zhishi env list` 显示「(Windows 宿主本机)」；选定 local 即注册 env_exec/env_bg（原 HOST_SELECTION 语义转正，显式 host 选定仍不注册工具）
- **本地执行通道**：宿主机直 spawn（win32 无 ControlMaster/ssh 包装问题）；超时杀/输出截断/自堵检测/EnvExec 注入全复用；bg 真相文件落 `%ProgramData%\zhishi-bg`；`zhishi env open local` 开宿主终端
- **边界新增 `system-config` 越界类**：bcdedit / reg add HKLM / Set-ProcessMitigation -System / Set-MpPreference / netsh advfirewall / sc config / wevtutil cl / winget install——持久全局变更逐次问、无永远允许；workspace 内写文件全自动；credential-leak 恒生效
- **本机探测面**（`zhishi env probe local`）：vswhere 查 MSVC、clang、cdb/WinDbg（where + Windows Kits 双探）、python、git、WSL、符号路径——OK:/MISS: 进能力清单段（新增「本机工具链」行，带补装指引）
- **winget 半自动补装**（`zhishi env install msvc-build-tools|windows-sdk|windbg`）：官方源 --exact 安装、已装短路、非管理员/无 winget 各给清晰下一步——与 docker/hyperv 安装同一交互模式
- **down/rm 守卫**：本机环境无实体可停/不可删除（照 ssh B12 先例，不落 docker 兜底；探测产物由 capability-refresh 重建）

### 修复
- 无（纯增量版本）

## [1.7.7] - 2026-09-19

> **auto 重做——三输入四停点**（设计 `docs/design/auto-redesign.md`）。auto run == auto loop 统一语义：auto 与 GUI 交互轨迹同构——设定目标 + 1-N 条验收条件（OR，任一满足即达成）+ 强制超时；未达成、未到超时，就一直继续，**模型没有自我退出权**（说"不可行"只是轨迹内容）。1.4.1 的 5 暂停点、1.7.0 的策略文件、verdict 终审、budget 续命、开局快照/超时 checkpoint/自动报告全部删除；declare 改 OR 语义 + 证据存在性预检；空转检测降为推进话术注入（K=3）；provider/API 故障连击 N=5 是唯一非人退出。对比实验实证（同任务 GUI 交互 vs auto）：旧 auto 因认知残缺 + 兜底早退，"GUI 能成、auto 不成"。

### 新增
- **四停点循环 runner**（`loop/auto-run.ts` 1996→948 行）：停点 = 条件命中（harness 证据确认）/ 强制超时 / 人 Esc / API 连击 5 次；轮间不停不等、无暂停点
- **declare OR 语义 + 证据预检**：声明携带「声称达成的条件 + 证据引用」，harness 逐条对照启动锁定条件做证据存在性预检（research_events / 档案实体双源查证），未命中回注「条件未满足」继续跑
- **空转推进话术**（CLI `--stall-prompt` / GUI 表单可选字段）：研究员自定义 > 内置默认（区分「死路」与「墙」，下不可行结论前列可拆方案）> `off` 关闭
- **auto 路径认知对齐**：auto-run 场景同权注入安全能力清单/域判定/研究记忆反哺（此前 auto 模型缺 caps/domain/研究记忆——"GUI 能成、auto 不成"的根因，`loop/chat-engine.ts` 场景装配）
- **结束交付物约定**（设计稿 §4b，零新机制）：轨迹 jsonl + research_events + 研究档案 + run 记录，无报告文件

### 修复
- **turnTimeout 10min 缺省杀研究回合**：`DEFAULT_TURN_TIMEOUT_MS` 与 `AUTORUN_DEFAULTS` 同步拉大到 24h（纯 liveness 守卫——只防真挂死，不是停 run 条件）
- **AUTO_RUN 通道文案**：删「暂停点/验收点介入」，补歧义自主决策 + 假设记 Q# 档案纪律

### 移除
- 策略文件五节 schema（`src/shared/auto-run-policy.ts`、`examples/auto-run/*.yaml`、`docs/auto-run-policy.md` 转删除存根）
- 5 暂停点（stall / repeated-failures / budget 提请 / decision 暂停 / verdict 终审）与 budget 续命、开局快照、超时 checkpoint、自动报告导出
- GUI verdict 终审弹窗与加预算 UI；CLI `auto-run verdict/budget`、`--policy-file`
- sse 事件 `auto-run:paused/resumed/budget-warning/verdict-requested`（终态统一 `auto-run:completed{outcome:passed|stopped|exited}`）

## [1.7.6] - 2026-09-15

> **auto-run 研究批跑修复**——CVE 批跑实机驱动：单轮 turn 超时开放配置（研究型长回合被 600s 缺省掐死）+ 研究事件归属到 loop 线（报告导出/空转检测按线过滤，同工作区多 run 不再互染）。

### 新增
- **`config.json::autoRun.turnTimeoutMs`**：单轮 invoke 等待上限可配（缺省 600000 不变，`resolveAutoRunConfig` 容错合并）。一轮 = 模型连续工作的整个回合（含全部工具调用），漏洞复现类研究常态几十分钟——缺省 10 分钟会把健康长回合掐成「turns=1 即 provider-error 停止」（超时只断等待，后台 turn 继续跑）。CLI/GUI 共用的 auto-run/start 入口均生效；cron 的 invoke 通道不受影响（`src/shared/config-types.ts`、`src/server/admin-api.ts`）

### 修复
- **研究事件归属错乱（headless auto-run 线）**：`research_log` 的工作区戳取自引擎单例 `agentDir`——全局 sidecar 下是 `Temp\zhishi-global-<pid>` 临时目录，按 run 工作区过滤的报告导出恒为 0 条（「没有可导出的研究记录」）、空转检测「新增有效记录」信号全瞎、蒸馏弧分域归属错误。修复：`invokePiSession` 新增显式工作区锚（auto-run 传 `record.workspace`；缺省回落 agentDir，交互线零变化）；`research_events` 加 `loop_session_id` 列（幂等 ALTER 迁移，存量事件为 NULL），报告导出与空转检测改为**按线过滤**——同工作区串行批跑 N 条 run 时报告内容与 stall 判定不再互相污染（`src/server/loop/chat-engine.ts`、`src/server/loop/tools.ts`、`src/server/loop/auto-run.ts`、`src/server/memory/store.ts`）

## [1.7.5] - 2026-09-13

> **auto-run 预算记账修复（续 1.7.4）**——Esc 人工终止路径补齐 `budget.spent` 同步。

### 修复
- **auto-run Esc 终止 `budget.spent` 漏记**：stop 请求落在 invoke 期间时，循环在轮次记账前经 `isStopped` break 退出，Esc 统一收尾 persist 终态但不同步 `budget.spent`——人工停止的 run `turns≥1` 但 `spent=0`，GUI 卡片与 CLI list 显示「预算 0 / N 轮」（1.7.4 只覆盖了 provider-error 分支）。修复后 Esc 收尾 persist 前统一重算（幂等），一处覆盖全部 stop 出口（`src/server/loop/auto-run.ts` Esc 终态收尾）。

## [1.7.4] - 2026-09-13

> **auto-run 预算记账修复**——策略路径 provider-error（模型调用失败/中断）分支补齐 `budget.spent` 同步。

### 修复
- **auto-run 策略路径 `budget.spent` 漏记**：策略模式下 invoke 失败/中断走 `finishStoppedByPolicy('provider-error')` 直接停止，未像非策略路径（1.6.0 修复⑨）先同步 `budget.spent`——记录 `turns=1` 但 `spent=0`，GUI 卡片与 CLI list 显示「预算 0 / N 轮」。修复后中断轮同样计入 spent，与非策略路径同口径（`src/server/loop/auto-run.ts` provider-error 策略分支）。

## [1.7.3] - 2026-09-13

> **GUI 界面优化**（design: `docs/design/1.7.3-gui.md`）——纯呈现层优化：环境侧栏可读性、专家知识页与研究记录页的筛选+翻页。业务逻辑/准入闸/API 零改动，model/ 纯函数 + 组件本地状态。

### 新增
- **环境侧栏可读性**：长名中间省略（`middleEllipsis`，尾部可辨识）；镜像行 `recipeId` 徽标（截断的 `zhishi-env-*` 长名靠配方区分）；组计数（`运行中 2 · 已停止 4 · 本机已有 N`）；「已登记为 xxx」→「已登记」紧凑徽章（悬停看全名）；行悬停 title 带全名
- **专家知识页筛选 + 翻页**：domain × kind 组合筛选（作用于当前结果集，服务端搜索语义不变）；20 条/页页码条（边界页禁用、筛选后回第 1 页）
- **研究记录页筛选 + 翻页**：taskKind × outcome × 关键词组合筛选；同款页码条

## [1.7.2] - 2026-09-12

> **记忆层重构：工作记忆窗口置换 + Claim 治理**（design: `docs/design/1.7.2-compaction.md`）——实机实证的根因修复：1.18M 上下文稳态 + 90s 看门狗 4 连误杀。旧段级压缩（stub/truncate）退役，改为「Event/Claim 双通道 + 程序化置换 + 程序化治理」（HL-Mem / 2025 综述 Dynamics 框架）。实机 dogfood：1.33M → 240k 窗口、长 turn 零误杀、研究状态跨窗口完整存活。

### 新增
- **工作记忆窗口置换**（M1）：上下文预算 0.25×窗口、段原子移出、anchor 恒留、user ≤20、目录指针块（行区间 + recall 取回）——全局接线（交互 / invoke / 子 loop）；旧压缩路径退役删除
- **会话 Claim 治理**（M2）：`claimsCursor` 幂等游标 → LLM 提取（archive 实体 / research_log 补录 / session-claims）→ 准入校验 → 去重 → conflict 收敛 → 落库 → 审计；sidecar 受护定时器每 30 分钟扫活跃会话；交互档案检查点（6 轮节奏 + 置换前强制）
- **看门狗分层**（M3）：首事件前 300s（prefill 预算）/ 事件后 90s（流间挂起），文案区分
- **时间解释**（M4）：archive 实体双时间（validFrom/validTo）+ 注入投影过期标注 + 过期引用提示
- **遗忘与生命周期**（M5）：salience 半衰期衰减（触点只由检索注入刷新）→ 归档；`zhishi claim list/forget`
- **自动检索注入**（M6）：searchTerms 检索打分，工作记忆注入「会话记忆索引」（≤8 条带来源标注）
- **收割侧车收口**（M7）：锁内纯追加（K#ulid）+ 读侧缓存 + 治理游标驱动 GC

### 修复
- 治理扫描刷新触点导致衰减冻结（半衰期永不生效）
- 提取 findingType 运行时枚举无兜底（非法值剥离）

## [1.7.1] - 2026-09-11

> **CLI auto-run 链路两洞热修（实机实测）**——CLI 实测第一跑即暴露：模型首轮提请「本会话无 env_exec 工具」被保守档停掉；修完再跑，报告又卡在边界问询无人应答。两条都是 CLI 无人值守路径的必经链路。

### 修复
- **headless 线环境锚解耦**：`invokePiSession` 环境解析不再依赖工作区交互选择存储（CLI 启动从不写它）——runner 每轮 invoke 传 `record.envKey` 显式锚定；此前 CLI 启动的 run 无 env_exec/env_bg 工具
- **策略模式报告落盘预授权**：`on_declare.report: true` 同时是「报告产物落盘宿主的预声明同意」（仅限本 run 报告，落点 workspace/output/reports；其余越界写仍全量边界拦截）——无人值守下 boundary-ask 无人应答 = 报告永远出不来
- 政策文档（`docs/auto-run-policy.md`）补预授权语义；runner 单测补 envKey 透传断言

## [1.7.0] - 2026-09-11

> **auto loop 策略治理 + CLI 补口 + 同环境互斥闸**——auto loop 从「全人肉闸」升级为「策略文件治理」：策略（YAML）是 run 的唯一治理来源，run 全程自主、无弹窗无交互，人与 run 的接口只有两处——开局写策略、结束读报告。CLI 一条命令拉起无人值守研究循环；同一研究环境（envKey）双开被闸拒绝。设计稿：docs/design/1.7.0-policy-design.md。

### 新增
- **策略系统**（schema 无 ask）：`on_decision(stop|continue+principles)` / `on_stall(tolerance+stop|continue)` / `on_failure(streak+stop|continue)` / `on_budget(stop|renew+renew_limits)` / `on_declare(report)`；启动即校验、非法拒绝；record.policy 落盘
- **策略路径六暂停点全自主**：provider-error/decision/stall/failure/budget 按策略处置（无策略 run 走 GUI 原生交互路径，一行未改）；`declare → 自动出报告 → completed + reportDir`（不建 verdictPackage，防幽灵终审）
- **CLI auto-run 命令组**：`start`（`--policy-file` 或缺省保守档 / `--criteria` 可重复 / `--budget-kind/limit`）、`list`（人类可读含待审声明+预检）、`stop`、`budget`、`verdict`、`clear`；help 文案同步
- **同 envKey 互斥闸**：单实例闸扩展为 workspace 或 envKey 命中即拒（错误文案分叉）——同一研究环境双开互相污染（快照/文件/状态踩踏）从此被拒

### 修复
- **CLI `readTextFileFlag` 的 `require('fs')` 在 ESM 下 ReferenceError**（顶层导入；`term write --data-file` 同享此 bug）

## [1.6.18] - 2026-09-10

> **zhipu 预置目录补 GLM-5.3 系**——实机反馈：切换报「供应商 zhipu 无模型: glm-5.3-flash」，模型真实存在（官方文档：1M 上下文 / 128K 输出 / 原生多模态 / 思考恒开）。预置目录静态滞后的代价；实时目录走 modelListUrl 刷新（该通道不变）。

### 修复
- **zhipu 预置收录 glm-5.3 / glm-5.3-flash**（1M 窗口；5.3-flash 128K 输出 + text/image 模态）；预设 models 上限断言 4→6（别让上限卡死合理增量）

## [1.6.17] - 2026-09-10

> **host key 指纹通道换 ssh accept-new 探针**——实机回归：Windows System32 自带的老 OpenSSH `ssh-keyscan` 不支持 sntrup761 后量子 KEX（新 Ubuntu sshd 默认优先），握手即弃、指纹全空，密钥引导报「取不到指纹」（误导成 sshd/网络问题）。换与全产品一致的 ssh 客户端做 accept-new 探针（认证失败无所谓，host key 落临时 known_hosts 再算指纹）。

### 修复
- **host key 指纹改 ssh accept-new 探针**（弃用 ssh-keyscan）：老 Windows OpenSSH 的 KEX 不兼容不再误伤；known_hosts 临时文件用完即删
- 报错文案区分真实原因（连接层没通 vs 认证）

## [1.6.16] - 2026-09-10

> **K3 openai 通道 400 热修**——1.6.12 换通道后 kimi 端点报 `role 'developer' is not allowed`：pi 对不认识的服务商自动检测 compat，`api.kimi.com` 不在其 moonshot 判定里 → developer 角色误判开启。钉死 compat（developer 角色关 / `max_tokens` 字段 / reasoning_effort 支持）。

### 修复
- **k3 系 openai 通道 compat 钉死**：`supportsDeveloperRole: false`（system 消息不再以 developer 角色发送）+ `maxTokensField: 'max_tokens'` + `supportsReasoningEffort: true`（K3 官方支持）+ `thinkingFormat: 'openai'`

## [1.6.15] - 2026-09-10

> **断网 Linux VM 也能密码引导 + 登记失败不再静默**——实机反馈「登记了环境里没有」：断网 Linux VM 的密码推送通道在 1.6.5 被误砍（「无通用通道」报错），登记失败只有一闪而过的 toast。

### 修复
- **断网 Linux VM 的 vmrun 密钥推送通道**（纠正 1.6.5 误判）：runProgramInGuest 以登录用户身份执行，写自己的 `~/.ssh/authorized_keys` 无需提权——bash 捕获包装 + code/out 文件核对（与 windows 同纪律）
- **登记失败定格**：向导登记的 busy 模态在失败时定格错误文案（不再一闪而过），成功才自动关

## [1.6.14] - 2026-09-09

> **登记过程有反馈了**——向导登记 VM 此前瞬间关模态只剩会消失的 toast，密码引导的密钥配置要几十秒，看起来「没反应」（实机反馈）。

### 修复
- **登记进行中模态**：向导 register 分支改为 busy 模态撑到结果出来（密码引导几十秒属正常），成功/失败走既有 toast 收口

## [1.6.13] - 2026-09-09

> **VM 登记不再需要懂密钥**——向导「本机已有」登记 VM 此前强制密钥路径（实机反馈）；1.6.5 的密码引导接到 VM 登记路径。

### 修复
- **向导 VM 登记加密码框**：guest 登录密码（可选——缺密钥时自动配置，现场使用不落盘）；keyPath 与密码至少其一；确认页显引导说明不回显密码。链路：向导 → environment/add 瞬传 password → 密钥引导（有地址走 plink 推公钥 / 断网走 vmrun）——1.6.5 服务端件零改动复用
- 顺手补齐 `SshAddInput.password` 类型声明缺口（1.6.5 挂账）

## [1.6.12] - 2026-09-09

> **K3 思考过程不再裸奔进正文**——K3 官方行为是「思考恒开 + `reasoning_content` 返回」（OpenAI 思考格式），而 kimi 通道此前走 anthropic-messages 协议，思考块分不出来，CoT 全进可见正文（实机：一条消息 3.4 万 token 全是思维链）。

### 修复
- **k3 系模型改走 openai-completions 通道**（`https://api.kimi.com/coding/v1`，实探存在）：pi 的 openai 适配器把 `reasoning_content` 收进 thinking 信道——思考进折叠块、正文干净；k3 未收录型号（k3-*）同家族路由；非 k3 的 kimi 模型（kimi-for-coding 等）保持 anthropic 通道不变
- 目录字段（contextWindow 1M / maxTokens 131k / cost）从 pi 内置目录透传，不凭空构造

## [1.6.11] - 2026-09-09

> **任务形态（mission）可预先设定**——1.6.8 的形态选择器此前要等首条消息绑定会话后才可用，而战役语义恰恰是「派任务前先定形态」，顺序反了（实机反馈「状态没办法修改」）。

### 修复
- **mission 挂引擎会话线**：连接上即可设（不等首条消息）；绑定后落 meta 持久化，恢复/切线从 meta 回填；新端点 `session/mission` 读/设当前线；GUI 选择器永远可用（仅离线禁），改动经 `chat:mission-changed` 广播即时刷新选择器与徽章
- **/reset 清场连形态一起清**（新会话新工作，默认无类型）

## [1.6.10] - 2026-09-09

> **输出冗长回归修正**——1.6.6 正常、1.6.7~1.6.9 之间 LLM 可见输出暴增的实机回归（k3 等 reasoning 模型一条消息 3.4 万 token）：空产出续跑的「请明确给出结论总结」把 thinking-only 回合点燃成长篇总结。三件全收。

### 修复
- **空产出续跑不再索要总结**：续跑文案只喊「继续未完成的工作」（明说不要写总结），上限 2→1（续一次还空就停手升级人）——thinking 型模型不再被点燃成长文
- **mission 教学段瘦身**：四形态的「打法钉死」长列点压成纪律短句——行为引导不诱导镜像长答
- **bg 完成通知标注「系统通知，无需回复」**：bg 密集会话不再逐条展开回应

## [1.6.9] - 2026-09-09

> **引擎健壮性**——第三轮轨迹分析（冷读、不谈挖掘）实锤的两个 P0 + 一个纪律缺口全修：9.8h 假死（thinking 烧穿 output 预算）/ exec 通道自堵 76 分钟 / 环境故障升级看心情。

### 修复
- **turn 空产出检测与自动续跑**：零可见文本 + 零工具调用且非失败非中断的 turn（thinking 烧穿 output 预算的假死形态）→ 自动续跑一轮（合成消息上屏诚实可见），连续上限 2 次，超出明确报错（`stopReason=length` 截断证据进文案）——不再静默假死
- **exec 远端超时杀**：本地超时此前只杀宿主侧 CLI、远端进程照跑（runaway 进程拖死 Docker API 的实机事故）——posix 走 `timeout -k`（TERM 后补 KILL，124/137 可辨），windows 走 PowerShell 作业强杀（三层 base64 不破引号，退出码落文件透传）
- **通道自堵检测**：同一环境连续 3 次命令超时 → 判通道堵死，返回升级文案（不加码探测、升级人处理）
- **环境故障升级纪律进 kernel**：诊断一次、修复一次，连续 3 次不通必须 request_decision 升级——「升不升级看当次生成心情」的行为漂移终结（76min 静默自扛入注释存档）

## [1.6.8] - 2026-09-09

> **战役原语（discovery campaign）**——「发现式搜索」的任务形态落地。设计稿 v3（`docs/design/discovery-campaign.md`）经三轮评审定稿：战役唯一入口 = 会话任务形态设为「挖掘」（触发权归人，无信号自动触发、无委派升格）。

### 新增
- **任务形态（mission）**：会话级打法设定（挖掘/利用/复现/CTF/无类型，挂会话线不挂环境——环境是场地、会话是工作）；`PATCH /sessions/:id` 收 mission，改形态 steering 当轮生效；`<zhishi-mission>` 教学段四形态钉死打法（挖掘=战役剧本、利用=慢反馈对策+终局判断必升级、复现=锚点剧本、CTF=快速通道）；GUI 会话头形态选择器 + 徽章
- **战役运行时**：状态机（盲跑/破冰介入/分拣介入/深挖/暂停/收口）+ 采样 tick（平台期判定 + 崩溃游标；docker 宿主直读、vm/ssh 环境通道）+ 介入回合（invoke 通道 headless）+ 墙钟预算（扣暂停）+ 单实例闸 + `campaign/list|stop|resume` 端点 + /tasks 战役观察卡片（七态中文标签 + 续命/终止 + 信号史详情）
- **设计稿与验收判据**：验收实验（注入靶零人工介入命中）判据先于实现锁定；反例砍单写死（不造通用工作流引擎/分布式集群/LLM 变异器）

### 待实机验收
- 战役验收实验（1.6.7 注入靶，零人工介入命中注入 bug）需真实模型会话在装新包的 GUI 里跑——形态设「挖掘」后派挖掘任务

## [1.6.7] - 2026-09-09

> **实机反馈修复 + 挖掘链路接线 + fuzz dogfood 实验**——两轮轨迹分析裁决「挖掘无效」根因（设计缺发现式搜索回路 + 架构三处断线 + 实现最后一公里；agent 能力被轨迹反证），本版做接线与取证；结构件（战役原语）挂 1.6.8 预立项。

### 修复
- **运行中环境行别名显示**：label 优先级反转（登记别名压住引擎实例名，docker/hyperv/vbox 三驱动同修）；AttachView 终端头显别名
- **/reset 死行**：reset 解绑的旧会话在历史面板回看 404、载回开空线——旧线 id 存 `archivedLoopSessionId`，只读回看回落（恢复/载回的防复活纪律不变）；user-guide 补全 /reset 破坏性副作用与 `env reset` 撞名区分
- **fuzz 配方 ASan 开箱即炸**：缺 `libclang-rt-17-dev`（链接炸）与 `llvm-symbolizer`（崩溃帧裸地址、stack-hash 顶帧为空、去重粒度退化）——dogfood 实证修复

### 新增
- **子代理可发现性**（R1）：系统提示新增 `<zhishi-subagents>` 编目段（按域收窄的名字+用途，与执行栈同一事实源）；delegate_task 描述补场景语义与名册指引——轨迹裁决：名册不可见是 delegate_task 零调用的根因
- **bg 完成回注 loop**（R2）：bg 进程结束注入会话（grounding + steering 双注入点），消灭 sleep 轮询（轨迹实证：单会话 47 次、约 40% 墙钟纯等构建）
- **环境 select 探活**（R3）：SSH 通道条目选定前验通，鉴权失败当场拒绝并引导 1.6.5 密码引导修复——坏环境选定 = 整个会话废掉的实机事故不再发生
- **task_kind 加 `fuzz`**（R5）：挖掘/复现分桶，挖掘有效性从此可统计；research-log 段枚举改常量渲染（顺手修 whitebox 漏列）；intel 未构建文案改人侧指引
- **fuzz dogfood 实验报告**（`docs/design/experiment-fuzz-dogfood.md`，判定成立）：核心数据点——盲跑 121k execs 零崩溃 vs 引导触发秒级命中，与 1.6.1 对照实验互证「挖掘的第一变量是引导不是算力」；1.6.8 战役原语首需求 = 零崩溃时的破冰回路

## [1.6.6] - 2026-09-06

> **环境改名（别名）**——环境条目可改名：只动 `name` 显示名，id 身份不变（env-sessions/selection/会话锚零迁移）。

### 新增
- **`environment/rename` 端点 + `zhishi env rename <id> <新名称>`**：改名/设别名；空名清除别名回显 id
- **GUI 侧栏「✏ 重命名…」**：环境行 ⋯ 菜单入口，模态预填当前名，改名即刷新

## [1.6.5] - 2026-09-06

> **凭据门槛消除（密码引导 → 密钥落地）**——VM/SSH 环境登记不再要求用户懂密钥：缺 `--key-path` 时现场输一次登录密码（不落盘），自动生成密钥对并把公钥推进目标，长期凭据仍只有密钥（D-T4 红线不动）。「一次密码，永久密钥」。

### 新增
- **密钥引导（key-bootstrap）**：`environment/add` 接受瞬传 `password`（registry 校验前剥离，不落 config.json）——ssh/联网 VM 走 plink 密码通道推公钥（复用 adopt 的签名验证 + hostkey 钉指纹件）；linux 幂等写 `~/.ssh/authorized_keys`；windows 按管理员 SID 双落点（管理员 → `administrators_authorized_keys` + icacls 钉 ACL）；断网 Windows VM 走 vmrun 客户机通道（log/code 文件核对）
- **CLI `env add` 密码引导**：缺 `--key-path` 时现场隐藏输入登录密码（非 TTY 不堵脚本）；`env add`/`env exec`/`env push` 的密码重试纪律统一
- **GUI 新建向导密码引导区**：SSH 接入步骤加密码框（type=password，不落盘），校验放宽为「密钥路径 / 登录密码 至少其一」，确认页显引导说明不回显密码本体

### 明确不做
- 密码持久化主链（passwordRef + plink/SSH_ASKPASS 全链适配）——工程量与攻击面双涨且无真实场景支撑；断网 Linux VM 的密码推送（无通用通道，指向 `env adopt`）

## [1.6.4] - 2026-09-06

> **Windows VM 漏洞研究环境**——Windows 上的漏洞挖掘/验证/复现达到与 Linux 环境同等体验。目标画像：源码可见 + 闭源、纯用户态、VMware 优先。三层落地：通道层（M0）→ 养成层（M1/M2）→ 工作流层（M3）。里程碑代码全部完成；实机验收（真 Windows VM 走 adopt/fuzz demo）待用户实测。

### 新增
- **能力探测 Windows 协议**（M0）：探测脚本按条目 OS 家族分派——windows 走 cmd 语义（`where` 探测、`&` 连接），输出协议 `OK:/MISS:` 两族不变；`capability-derive` 与 up 探测两个生产调用点接线。修复 Windows 条目探测必全 MISS 的断链
- **传入通道 `environment/push`**（M0）：宿主文件进环境——联网走 scp 上传、断网 VM 走 vmrun `copyFileToGuest`（PoC/语料传入隔离 VM 的唯一通道，此前全仓空白）；CLI `zhishi env push <id> <宿主路径> <环境内路径>`（guest 密码现场输入重试与 env exec 同纪律）+ GUI `/push` slash 命令
- **配方 `os_family` + setup.ps1**（M1）：frontmatter 声明 guest 家族（缺省 linux，存量零迁移）；provision 补齐链路 Windows 分支（EncodedCommand 双层 base64 + 落盘带 BOM + `net session` 提升预检）；`env up` 回写 osFamily 回落配方声明
- **`pwn-win` 配方**（M1）：Windows 用户态漏洞研究 VM——git/python/clang-cl(libFuzzer+ASan)/cdb/procdump/Ghidra 必装，VS Build Tools/WinAFL/x64dbg 走 `ZHISHI_PWN_WIN_HEAVY` 可选段；`C:\zhishi-work` 目录约定 + Defender 排除 + `_NT_SYMBOL_PATH` + WER LocalDumps；`ENVIRONMENT_RECIPES_VERSION`→7
- **Windows adopt**（M2）：干净 Win VM 一条 `zhishi env adopt pwn-win --vm <vmx>` 养成——vmrun 客户机通道引导开路（OpenSSH Server 可选功能 → researcher 管理员组（SID 定位，本地化免疫）→ 公钥落 `administrators_authorized_keys`（icacls 钉 ACL）），SSH 公钥接管跑 setup.ps1 → 关机 → `zhishi-clean` 快照。此后 `env up` 回滚干净现场，与 Linux 体验同构
- **工作流层 Windows 对齐**（M3）：`stack-hash.ps1`（cdb 变体，异常码+顶帧地址归一化，ASan 通道与 Linux 同协议——crash-triager 深挖验证门跨平台同语义）；crash-triager/fuzz-runner 加 Windows 分支（cdb 批处理现场、!exploitable 参考、libFuzzer 主线同构、WinAFL 闭源线约定）；pwn-win SKILL 落 TTD/PageHeap 具体指引

### 修复
- **`env open` docker windows 容器开 cmd.exe**（原硬写 bash 必炸）；extract basename 兼容 Windows 路径（`C:\work\poc.exe` 不再取错名）
- **provision Windows 退出码语义**：`$LASTEXITCODE` 在脚本抛错时不可靠（null 让 `exit` 变 0，失败装成成功）——改 `$?` 折算；ps1 落盘带 BOM（PS 5.1 无 BOM 按 ANSI 读，中文炸解析）——两处均实机抓出并带守卫测试

## [1.6.3] - 2026-09-03

> **技术债务清扫（测量驱动，8 项全修）**——新债务六维度测量 + 逐条过堂后立项，旧三笔债（god file/引擎单例/IO 纪律）实测确认已还清。

### 修复
- **file-lock win32 start-time 检测**：PowerShell `Get-Process.StartTime` 补平台分支——解「锁主崩溃 + pid 复用 → Windows 永久拒绝破锁、状态文件 ConfigBusyError 卡死」；通道失败仍保守拒破（#1）
- **auto-run 记录清理端点**：`auto-run/clear`（id 删单条 / 清终态可 workspace 过滤；活跃拒删）（#4）
- **deferred init 可重试**：`POST /health/ready/retry`，从失败 phase 起重跑、原子协调防并发（#5）
- **listResearchEvents workspace 过滤前置**：limit 语义修正为「本工作区最新 N 条」，三处调用点对齐（#6）
- **docker checkpoint task.md**：容器内 base64 写入；容器停止降级写宿主 bind-mount，现场不丢（#7）
- **删除镜像端点**：`environment/image-remove`，登记环境占用 / 容器引用双闸拒删（#8）

### 新增
- **fetchRef 消费端**：>256KB SSE payload 从占位符变可取全文——GUI 占位行同步落位 + 自动取回原位归约（时序不破），CLI `zhishi refs get <id>`；GC/404 双端降级（#2，1.5.4 挂账收口）
- **会话持久化主干直接测试 70 例**：SessionStore / agent-session / crash-log / routes-sessions（此前 ~2500 行零直接测试）（#3）

## [1.6.2] - 2026-09-03

> **crash-triager 深挖模式（崩溃变体分析）**——1.6.1 实验判定「成立」后的产品化；dogfood 第二 bug 家族复测通过，A 方案（零方法论接线）盖棺。

### 新增
- **crash-triager 深挖模式**：单个崩溃类的变体分析——复现基准指纹 → 根因结构化（过门）→ 同族扫描（根因模式→检索模式，含扫描输出收敛纪律）→ 定向构造 + 验证门（崩溃且栈指纹≠种子，硬标准）→ 分流（新崩溃类走批处理入口独立落 research_events；假设耗尽 outcome=fail 落负结果）。有源码可读是唯一硬前提；预算与「值不值得深挖」归委派方，agent 定义零预算纪律
- **stack-hash.sh 栈指纹工具**（fuzz 配方 examples + fuzz-vm setup 内嵌同文本）：批量取样本栈指纹（ASan SUMMARY+顶帧 / gdb bt 顶 5 帧），供深挖验证门使用
- fuzz-runner：深挖产出的验证变体落 `fuzz/corpus-in/` 时下一轮带上（变体回灌闭环）

### dogfood 验证（docs/design/experiment-crash-variant.md §7）
- glibc iconv（CVE-2024-2961）第二 bug 家族复测**通过**：SS2 种子（`2A48`）→ 独立产出 SS3 变体（`2B49`/`2B4A`），污染审计干净；首轮预算耗尽暴露的扫描收敛缺口已修（机制内改进，非知识接线）

## [1.6.1] - 2026-09-03

> **崩溃变体深挖实验 + AFL 开关文档化**——先实验后立项：三组对照裁决「LLM 变体生成有无增量」，判定成立；1.7.0 立项建议见设计文档。

### 实验（docs/design/experiment-crash-variant.md）
- **判定「成立」**：注入靶（cJSON v1.7.18 注入同根因兄弟 bug 对）三组对照——LLM 深挖 63 秒产出隐藏 bug（1 变体 1 命中、0 假阳性、轨迹零污染），愚蠢回灌（afl-tmin）23.2 分钟、空基线 32.2 分钟才出；LLM 增量 = 速度（22 倍）非独占，诚实边界与样本量警告见 §6.4
- **方法纪律**：判定标准先于实验提交入库（防跑后改口）；注入靶教训——static+只写不读在 -O1 被 DSE 消除，注入验证必须按 fuzz 实际优化等级做

### 文档
- **AFL 非默认开关取舍决策表**（fuzz / fuzz-vm 配方 SKILL + fuzz-runner）：cmplog（魔数/校验关卡、需 lto 构建）、`-x` 字典（结构化文本格式）、libFuzzer `-use_value_profile=1`（建议默认开）；LAF-Intel / MOpt 暂不采用及理由——只加文档，不改默认行为

## [1.6.0] - 2026-09-03

> **auto loop 全链路验证与审查**——自 1.4.1 落地后首次整体审计（四面 54 条发现，用户复核拍板全修）。

### 修复（设计级）
- **终审按轮重置**：旧 verdict 永不清零导致第二轮起终审被自动消费、人无法介入——恢复「终审权在人」核心契约
- **决策超时不再静默续跑**：人未作答无限等（此前 10 分钟自动续跑，违反「不静默续跑」拍板）；已作答但注入失败时从已决议记录读取选择（不再丢弃）
- **verdict fail 语义统一**：GUI 此前显示「不通过→终止」但服务端实际续跑——改为「注回修正续跑」，不再误导拍板
- **live 终审证据预检接通**：实时终审弹窗每条条件恒「无证据」的问题修复（接线 criteriaPrecheck/E#N 引用）
- **收官注回修复**：1.5.13 的「auto loop 收官写入交互会话」因 envKey 口径错配从未生效——已修通

### 修复（闭环与一致性）
- **暂停恢复全链事件化**：5 个恢复点广播 resumed，观察卡不再永久卡 paused
- **bg 进程按归属线回收**：auto loop 与人工并用时不再互杀对方长跑进程
- **重启愈合不再封死孤儿终审通道**；恢复路径 stale 快照守卫修复（updatedAt ISO 解析）；budget 暂停点重连后续命通道修复
- tokens 预算计入 1.5.3 校准系数；time 预算不再计暂停等待的墙钟；auto-run 终态清理注册表与线内 pending
- fail 终审可填理由；waiters/activeRuns 泄漏修复；单实例闸路径口径统一

## [1.5.16] - 2026-09-02

> 含 1.5.15 全部内容（1.5.15 只构建未发布，版本号跳过）。

### 修复（1.5.15 内容）
- **auto loop 观察流恒空**：started 事件的 loopSessionId 在 GUI 全链丢失——观察流永不轮询恒空；全链修复
- **auto loop 终审模态残留**：终审已被消费时关窗并重新对齐状态
- **auto loop 跑完后人工继续无上下文**：run 终态收官注回同环境交互会话线（目标/结论/报告/轨迹指针）

### 新增（1.5.16）
- **模型静默挂起看门狗**：流式 90s 无数据 → 判挂起中断并明确报错（实机：供应商挂死 99s 零 token，GUI 永远「思考中」）；工具执行阶段不计时
- **auto loop 供应商失败转人工接管**：模型调用失败（503/挂起/超时）→ provider-error 暂停 + 决策面板提请，不再静默续跑烧预算（用户拍板：不自动重试）

## [1.5.15] - 2026-09-02

### 修复
- **auto loop 观察流恒空**：started 事件的 loopSessionId 在 GUI 全链丢失（reducer 不透传/归并不带/start 回包缺）——观察流永不轮询恒空；全链修复
- **auto loop 终审模态残留**：服务端「仅 awaiting-verdict 态可终审/已作答」= 终审已被消费——客户端关窗并重新对齐状态（不再反复点反复报错）
- **auto loop 跑完后人工继续无上下文**：run 终态时收官注回同环境交互会话线（目标/结论摘要/报告路径/轨迹线指针），人工下一轮的模型上下文即带 loop 成果

## [1.5.14] - 2026-09-02

### 变更
- **镜像行点行即启动**：「本机已有」镜像行的「▶ 启动」按钮移除——点行即启动为环境（视觉收口，行悬停提示写明语义）

## [1.5.13] - 2026-09-02

> 1.5.10 三层模型的实机修正与收口。

### 修复
- **镜像「启动为环境」派生新容器**（原激活老容器）——镜像行=派生新容器（fresh），环境条目启动=start 续现场
- **已停止的已登记环境点行即启动**（原切入直通道遇同线静默直返——实机「点了没反应」）

### 变更
- **「本机已有」容器不可认领**——只列镜像 + VM（容器缺 /workspace 挂载层，接进来是半成品）；zhishi 建的容器经 up 回写自动进登记
- **环境详情模态新增「工作区」行**——容器 /workspace 挂载的宿主目录可见（条目落 workspace 字段）
- 镜像行按钮收窄为「▶ 启动」（与登记按钮同规格）

## [1.5.12] - 2026-09-01

### 修复
- **镜像「启动为环境」派生新容器**（原撞进「已停止容器续现场」分支激活老容器）——environment/up 加 fresh 参数：镜像行=派生新容器（老容器现场不动），环境条目启动=start 续现场（两种意图两个入口）
- **已停止的已登记环境点行即启动**（原「切入已登记身份」直通道碰到同线静默直返——实机「点了没反应」）

## [1.5.11] - 2026-09-01

### 修复
- **boot 模态重开不再重发构建**（1.5.9 收起功能回归：侧栏「构建中」重入未传 recipeId + 模态挂载即重发 → 实机报「Missing required argument: <recipe>」）——重开=查看进度，不收起重发

## [1.5.10] - 2026-09-01

> **docker 环境三层模型**：镜像持久（本机已有可发现可启动）→ 容器持久（现场，stop/start）→ workspace 持久（成果，bind mount）。

### 变更（三层模型）
- **镜像一等公民**：「本机已有」分组新增镜像行（zhishi-env-*），一键「启动为环境」——镜像在就秒开，不再重复构建
- **容器现场持久**：停止 = 暂停（stop 不删容器）——/tmp 的 crash 现场、装过的工具、调试状态全保留，再启动秒续；「删除」才是真删（确认模态写清现场随删）
- **up 链路重排**：有容器（含已停）→ start 续现场；无容器有镜像 → 直接 run；无镜像才 build
- **显式入口**：环境行菜单新增「重新构建」（强 build 换新容器）与「重置容器」（镜像不动换干净容器）；CLI 对应 `env rebuild` / `env reset`；`env discover` 打印含镜像区

### 一致性修复（全入口审计驱动）
- 登记条目只绑了配方集合也能启动（主配方缺省=集合首项；修「停掉后无法启动」硬伤）
- 「本机已有」容器登记不再要凭据（容器走 docker exec，凭据语义无解）；VM 登记改走向导（收地址/凭据）
- 绑定配方多选（chip 开关组，1.3.8 多配方的表单漏改）；CLI `env add` 补 `--recipe-ids/--os-family/--vmx`，新增 `env bind-recipes`
- SSH 条目准入闸放行（无启动语义，「先启动再进入」对 ssh 自相矛盾）
- GUI 认领模态补 keyPath/passwordRef（与 CLI adopt 对齐）

## [1.5.9] - 2026-09-01

### 新增
- **boot 构建模态可收起**：构建中 ✕/Esc = 收起（不再拦截），构建在服务端继续、完成/失败均有 toast；收起后侧栏顶部出现「构建中」行，点击随时重开进度面板（进度态保留不丢）

## [1.5.8] - 2026-09-01

> **分层容错构建**：功能工具失败不再拖死整个 docker 构建——降级 WARN 继续，缺项由能力探测标出、「补齐环境」一键装回。

### 变更
- **Dockerfile 分层容错**：7 个配方功能工具段（pwndbg/pwninit/ZAP/nuclei/Ghidra/gem/pip 工具等）失败降级 WARN 继续；核心 apt 层（编译器/gdb/python 基本盘）保持 fail-fast；setup.sh 自检同步分级
- **provision.sh 全配方覆盖**：补齐 pwn/fuzz/rev/ai-security/dev 五个配方的补齐脚本，「补齐环境」对全部 docker 配方可用（存量 code-audit/pentest 转 root 容器兼容形态）

### 修复
- 报错识别补「PyPI 索引不通」形态（上游脚本内部 pip/uv 调用场景，如 pwndbg setup.sh 装 uv）
- pwn 配方：pwndbg setup.sh 内部包管理失败时带镜像环境变量自动重试（1.5.7 实机故障链最后一棒）

## [1.5.7] - 2026-09-01

> **配方专项**（CN 网络实机故障链驱动）：构建期网络回落全覆盖 + joern provision 化 + 基座统一 ubuntu 24.04。

### 修复
- **构建期网络回落全覆盖**：7 个 docker 配方的 GitHub clone/release/raw（gh-proxy 回落）、pip（清华）、npm（npmmirror）、gem（USTC）逐点接入——此前只有 provision.sh 有回落，Dockerfile 构建期全面裸连
- **docker build 报错指路**：识别网络形态（镜像站 EOF / docker.io 直连超时 / apt 源不通 / git 128）直接给配置指引，不再只吐 stderr 尾部
- **ai-security 补构建期自检**（setup.sh）；pwninit/ZAP 钉版 + sha256 校验补齐

### 变更
- **joern provision 化**：1.8GB 平台包移出 code-audit 镜像，容器首跑后台自动安装；能力清单新增「待装」语义（GUI 显示「· 待装N」，装完自动摘除）——镜像显著瘦身
- **基座统一 ubuntu 24.04**（pwndbg 官方主测面即 22.04/24.04；PEP 668 全面对齐）
- **pentest 去 Go 工具链**：kiterunner 换官方预编译二进制（sha256 校验）；jsluice 改环境内按需自装（无官方 release）

## [1.5.6] - 2026-09-01

### 修复
- **kimi 内置收编为标准 preset**（新机器实机报错「Provider 'kimi' not found in presets or custom providers」牵出）：kimi 内置原为合成条目（pi 层 kimiCodingProvider 直连，为测试闭环而生）——display/verify/runtime 三条链路各打补丁。收编后 kimi 是 PRESET_PROVIDERS 里的普通 preset（api.kimi.com/coding / anthropic / Bearer，目录 k3/k3-256k/kimi-for-coding×2），verify/列表/切换全走统一路径无特例；key 判定保留 kimi 系模糊口径（moonshot-coding 键同认，与运行链路一致）

## [1.5.5] - 2026-08-31

### 修复
- **joern 下载地址（issue #7）**：joern v4.x 起 release 资产改平台分包（`joern-cli-linux-x86_64.zip` / `-linux-arm64.zip`），裸 `joern-cli.zip` 已 404——code-audit 环境的 provision.sh 与 Dockerfile 按 `uname -m` 选包；包内顶层目录仍为 `joern-cli/`（上游 `topLevelDirectory = packageName` 核实），解压布局不变

## [1.5.4] - 2026-08-31

> **全面代码质量审查**：六面并行审计 161 条发现（`docs/design/1.5.4-audit.md`），用户逐组拍板后全量处置——172 文件，净删 1.1 万行。

### 修复（真 bug 20 条，均带回归测试）
- **1.5.3 校准自伤**：`markLoopSessionCompacted` 每次压缩把学习到的校准系数抹掉——压缩后判定回落纯启发式，正是最容易误判的阶段
- **invoke 污染单例**：`invokePiSession` 偷写引擎单例的档案锚字段，并发时交互轮锚点被清空
- **指针卡缺行区间**：recall 链路断一环（注释承诺的 jsonl 行区间不在卡上），已补齐
- **CLI `--port` 冲突**：`zhishi env add --kind ssh --port 2222` 的 ssh 端口被全局旗标抢走导致必失败
- 校准学习分子/分母口径对齐；专家注入锚点当轮化（此前滞后一轮）；子 loop stub 不再指引不存在的 recall 工具；决策跨线应答加 120s 超时（不再挂起分钟级）；Drawer 搜索不再产出破 HTML；`expert review --json` 契约修复等

### 新增
- **refs 大值外溢恢复真实生效**（CLAUDE.md 红线）：SSE 出口统一过闸，payload >256KB 落盘换引用（fail-closed + 在飞事件尾链不抢跑）
- **GUI 专家条目删除入口**：专家页签每条加删除按钮 + 二次确认，builtin 条目置灰（与服务端拒删对齐）

### 删除（死代码/无效链路）
- **30+ 条死路由**（SDK/IM/browser-dev 时代残留，index.ts 3403→1390 行）
- **14 个僵尸模块**（只有自身单测在引用的 M4c 决策核残余：watchdog/plan-mode-gate/fork-remap 等）
- **shared 14 个死文件 + ~750 行死链**（runtime/config-types 的权限模式链与诊断链、CUSTOM_EVENTS 死事件桥）
- **sharp 依赖全链清零**（package/lock/tauri/三平台构建脚本/NSIS/文档）
- **plan 权限模式全链撤除**（存量配置自动落 auto 兜底）
- GUI 12 死导出 + 7 组死字段；`config:changed` 无消费者广播链

### 其他
- 注释与实现漂移 30+ 处修正（SDK/MCP/skills/renderer 残留措辞、usage 锚描述等）

## [1.5.3] - 2026-08-31

> **治本：流/状态/指针三层分离 + 压缩中枢改造**——golang 会话（1.14M tokens）事故全案的设计级修复：估算偏低 3.3 倍致阈值形同虚设、截断标记被模型当语料复现雪崩、用户指令被裁「遗忘」。治本 = 状态外化。

### 新增
- **收割（harvest）**：压缩点被裁段的确定性提取（零模型调用）落会话侧车 `<sessionId>.harvest.jsonl`（K#N 编号，锁+原子写）——裁掉先沉淀，不再等于丢失
- **指针卡**：被裁段从「省略了」变「段号 + 相位 + 关键命中 + 收割引用 + jsonl 行区间 + recall 用法」——模型知道内容在哪
- **recall 工具**：`recall({lines:"x-y"})` 按行区间取回原文、`recall({ref:"K#n"})` 取回收割物（6000 字符预算截断防滥用），全场景无条件注册

### 修复
- **token 估算校准**：压缩判定改为全量启发式 × 会话 meta 持久化校准系数（真实 API usage ÷ 启发式，未压缩轮次学习、钳 [0.8,6]）——usage 锚失真（压缩轮锚是裁后体量）删除
- **用户指令必保**：压缩两档均不裁 user 消息（「遗忘」事故的结构性根因）
- **截断标记雪崩**：标记换形态 `⟦系统注记：以下内容已省略，勿复现⟧`；持久化读侧+写侧全量剥离新旧两种标记（含模型复现到正文中间的）
- **GUI 空回复占位分级**：thinking-only 轮次显示「本轮仅思考/执行」（此前笼统「模型空回复」造成遗忘观感）
- 溢出档（0.25 强制压缩）与常态档同一收割流程，裁掉内容一样进侧车

## [1.5.2] - 2026-08-30

> **GUI 体验优化**：/ 命令四根因修复（用户实机四痛点）+ @ 引用可视化 + 会话滚动操作 + 设置页自适应。

### 新增
- **/ 命令可直输**：`/help`、`/intel CVE-2024-1234` 直接输入回车即执行（此前直接发给 LLM）；匹配不到已知命令的输入按普通文本发送（防误吞）
- **Tab 补全**：斜杠面板 Tab 回填命令名继续输参数；其余面板 Tab 等同选中
- **inline 参数直发**：`/snapshot myname`、`/intel <query>` 等选中即执行免模态（此前参数被丢弃且输入框不清）
- @ 引用 chip 类型徽章（环境/文件/快照三色签，悬停说明随消息带给模型）
- 会话滚动：返回会话自动定位到最新消息（进入定位一次，上翻不强拉）+ 一键最上面/最下面浮动按钮

### 修复
- / 命令面板过滤吞参数段（`/intel CVE` 面板必空）——改为按命令名段过滤
- 设置页自适应：<1100px 侧栏导航塌缩为纯图标列，行按钮组换行不溢出

## [1.5.1] - 2026-08-30

> **注入面瘦身（最大减法版本，净删约 8000 行）**：skills 层、MCP、domain.json skills[] 三层整体删除；专家知识注入收敛为 harness 邻域注入唯一路径。golang 轨迹取证驱动的五轮设计迭代定稿：模型主动失败（决策 0 调用）→ 人触发（1.5.0）→ 人不用=没有 → 推荐条否决（认知税）→ harness 确定性决策。

### 新增
- **专家知识 harness 邻域注入（唯一注入路径）**：每轮以档案焦点（pending H#/open Q#）+ 最近消息为锚，确定性检索专家库并自动注入（边类型加权：档案边 > 域先验边 ≈ 消息边；阈值 + 会话内去重 + top 2 + 1200 字符硬顶；零注入语义——不过阈静默；透明标注 #id 可纠正）——不用模型想起来、不用人点按钮，相关知识在对的时机自己出现
- 6 条判据化专家条目（从 5 个域方法论 skill 策展提炼）：白盒审计决策链/不报告清单、二进制利用链/崩溃研判、渗透决策链、AI 安全评估链
- `seedToolSkills`：工具侧 4 技能（agent-browser/download-anything/zhishi-cli/range-ops）本体窄播种——新装用户开箱即有
- 判据化硬校验：expert/add 的 reviewer 必填（四必填齐：provenance/reviewer/criteria/applicability）

### 删除
- **skills 提示词注入层**：注入段/预算/域过滤/启禁管理/GUI SkillsTab/CLI skill 组/管理 API/loop/skills 模块——与专家知识层职能重叠的第三层，预算矛盾是存在性缺陷（whitebox-audit 曾被预算排序永远挤掉）
- **MCP**：routes/mcp、mcp-oauth、mcp-bridge、GUI/CLI、config 字段族、cron/会话快照全链、plugin-bridge——占位已久、对产品无价值
- **domain.json skills[] 字段**：注入层删后已无任何消费面
- **/expert 斜杠命令**（1.5.0 上线即撤）：专家知识注入只有 harness 一条路径（/intel /archive /decide 保留；模型侧 expert_search 工具保留做兜底）

### 修复
- 工具侧约 30 个文件 CR 污染归一（agent-browser/SKILL.md 曾双回车——shell 脚本带 CR 进环境必炸的同族教训）
- Rust SYSTEM_SKILLS 收窄为工具侧 4 个 + 版本门 37→38

## [1.5.0] - 2026-08-29

> **触发权归人**：「模型主动」路线实证失败（决策面板真实使用 0 调用、专家库仅 1 会话主动查、研究档案全靠人打字触发）——根因是这三个行为都要求模型主动承认「我需要」，教学解决「知不知道」不解决「会不会主动」。转向：自动归 auto loop，主动归人。

### 新增
- **斜杠四命令（通吃当前会话上下文，参数留空即取）**：
  - `/expert [查询词]` 查专家库（专家审定知识注入会话，供模型继续）
  - `/intel [CVE/关键字]` 查情报库（CVE/PoC 线索注入）
  - `/archive` 一键整理研究档案（近期进展立实体/收尾终态）
  - `/decide [议题]` 反转 request_decision——模型产互斥选项卡，人拍板
- auto loop 确定性档案检查点：每 4 轮驱动文本自动带「档案检查点」（第 N 轮该做，不靠模型自觉）
- 服务端：`intel/search` 端点（直驱 intel_search 工具执行体）+ `expert/search` 支持 `format=text`（与 loop 工具同一渲染函数）

### 修复
- kernel 瘦身：求助时机/决策点/档案教学三段重写为「人可触发」指引 + 纪律骨架，模板 2558→2395 字符，上限 2700→2450——1.4.x 补丁通胀回吐（反证/终态硬约束保留）

### 模型侧工具保留说明
research_archive / expert_search / intel_search / request_decision 工具不删——模型要用照样能用（决策面板主动弹窗路径保留），只是产品重心不再赌它主动。

## [1.4.10] - 2026-08-29

> **第三方 API（中转站）支持 + provision 铺开**：issue #6 驱动。中转站/自建网关今天起在 GUI 全程可配；docker 配方的补齐链路铺满。

### 新增
- 自定义供应商 GUI 入口（#6）：设置页供应商区「+ 添加」表单（id/名称/baseUrl/协议 OpenAI·Anthropic/模型 ID 列表/主模型），自定义供应商行内标记 + 两段式删除——中转站不再困死在「CLI 能配、GUI 看不见」
- provision.sh 铺开：pentest（Dockerfile 同源 + 镜像回落 + ZAP 双条件守卫）与 fuzz（纯 apt + 插桩自检）——docker 配方绑 VM 都有补齐路径了

### 修复
- 补齐链路 CRLF 免疫：core.autocrlf=true 的 Windows 检出把 30 个 .sh 写成 CRLF 并随打包资源出厂，bash 读 `set -euo pipefail\r` 炸 `invalid option`（pwn-vm 补齐实机复现）——脚本传输加 `tr -d '\r'` 剥离（任何行尾免疫）+ 新增 `.gitattributes`（*.sh 强制 LF）+ 全仓 .sh 归一化
- GUI 关于页版本号进版本同步链（`sync-version.js` 同步 `GUI_VERSION`——此前连漏两个版本）

### 实机验证
- 中转站全链（DeepSeek 官方端点充当 OpenAI 兼容中转角色）：添加 → 配 key（自动拉取模型目录）→ 验证 ✓ → 选环境 → 切模型 → 发消息 → SSE 5 秒回 pong

## [1.4.9] - 2026-08-29

> **环境元数据可信**：能力探测 MISS 显式化 + 绑定域认多配方 + 已有环境补齐链路。实机事故（模型把配方声明当在场证据）驱动。

### 新增
- 能力探测 MISS 清单落盘（`capabilityMissing`）：能力清单段对 adopt 环境也标注「声明了但环境里没有」，GUI 环境徽章带「缺 N」+ tooltip「在场 M/N + 缺失清单」
- 已有环境补齐：`environment/setup` 端点对登记环境重放配方安装脚本（VM→setup.sh / 容器配方→provision.sh），sudo 免密预检不免密不进场，成功自动重推能力闭环；GUI「⋯ → 补齐环境」菜单 + 确认模态
- 配方格式新增可选 `provision.sh`（裸机/VM 通用安装脚本），code-audit 首个落地（opengrep/joern/ast-grep/bandit/pip-audit/osv-scanner）

### 修复
- 绑定域推导认 recipeIds——1.3.8 多配方绑定的漏改：辅配方对能力集合曾零贡献（whitebox 靠 ctags/rg/sg 探测命中撑着）
- pentest-vm setup.sh 幂等化：ZAP 段重放会打断已有 zap.sh 软链（实机坑），nuclei/katana/SecLists/playwright 加已装守卫——重放不再升级/破坏现场
- code-audit provision 的 GitHub 下载加镜像回落（实机：pypi 靠清华镜像全成，GitHub 直连全挂）
- 自查修复：domain/check 路径丢 capabilityMissing（域新缺失旧的自相矛盾）、CapabilityExecFn 类型拓宽（exitCode/stderr 诚实声明）

### 记录在案
- joern 在本机网络装不上（GitHub 大文件直连近乎不通 + 公共镜像 40MB 限制）——WARN 不阻塞、缺失持续可见、幂等可重试，网络恢复后再点「补齐环境」即可

## [1.4.8] - 2026-08-28

> **研究档案本体迭代**：反证结构（against）+ 链式投影替换类型分区 + 假设第三终态（abandoned）；confirmed 死状态修复（resolve 终态全链路）。1.4.4 研究档案上线后的本体论收口——用户讨论定稿驱动。

### 新增
- 反证结构：结论可挂反证性证据（`against`，V# 引用），与支持性证据并列——注入段/报告/GUI 三处显示「+N 支持 / −M 反证」；反证共存不自动推翻（−M 是公开压力信号，推翻仍走纠正），不报反证 = 确认偏误
- 链式投影：研究看板从「按类型分摞」改为「按研究线分组」——假设 → 证据 → 结论/反证的链从 links 反向索引派生；断链实体进「孤儿区」显式列出（看得见的断链，装不了不知道）
- 假设第三终态「搁置」（abandoned）：不追了 ≠ 错了——`research_archive` 新 op `abandon`（H#/Q#，理由必填留痕、不进纠正台账）+ GUI 行内「搁置」入口
- 假设证实终态打通：`resolve` op 按实体类型路由（H#→已证实 / Q#→已解决）+ GUI 行内「✓ 证实」按钮——此前 confirmed 是死状态，假设永远卡「待验证」
- 挂链纪律（提醒级）：证据不挂驱动假设 → 提醒「会进孤儿区」；结论不挂结晶来源 → 提醒「会断链」

### 修复
- confirmed 死状态：HypothesisStatus 声明了 confirmed 但全代码无路径可达（与 1.4.5 修过的 abandoned 死状态同族）
- 报告投影「研究结论」节并入已证实假设、「证伪与纠正」节并入已搁置条目——全程账本不留黑洞
- kernel 教学预算 2400→2700（档案教学段随反证/挂链/三终态增长，防静默截尾重演，注释记账）

## [1.4.7] - 2026-08-28

> **打磨收口**：观察卡轮内进度、历史续跑死按钮收敛、档案纠正裁决定稿、证伪结案提醒、工程卫生四项。1.4.6 dogfood 遗留逐项拍板驱动。

### 新增
- 观察卡轮内进度：auto loop 运行中显示「第 N 轮进行中 · Ns」（每秒自增），长轮期间预算表不再「装死」
- declare_completion 结案提醒：档案还有「待验证」假设时返回里提醒证伪/解决（不阻塞声明）

### 修复
- 历史面板 ⚡ auto-run 合成行不再渲染「载回续跑」（run 无会话元绑定，点了报错的死按钮）
- SSE 漏面：chat:session-title-changed 消费——改标题后 GUI 历史行就地更新（auto-titler/人改标题不再无声）
- 研究档案问题（Q#）纠正语义定稿：纠正问题 = 放弃（1.4.5 挂账结案）

### 工程卫生
- 原子写 `writeFileAtomic` 收编三处 tmp+rename（session/archive/auto-run）
- `cli-args.ts` 抽离（parseArgs/camelCase 纯边界层，zhishi.ts 主体单测起步）
- `admin-archive.ts` 抽取（god file 续拆，admin-api 4400→4362）
- SSE 对账漏面核对：3 个有意不消费、config:changed 记录在案、1 个真缺口修复

## [1.4.6] - 2026-08-28

> **Harness 复杂任务优化**：相位体系修复、档案举证强度（结论必须有证据支撑）、auto loop 实证修复族（预算计数、幽灵终审、孤儿终审、观察卡字段、左屏过程观察）。golang 轨迹取证 + cJSON 四轮 dogfood 实证驱动。

### 修复
- 相位体系：信号词表扩域（白盒/二进制侦察与执行信号），evaluation 去裸「验证」——recon 在真实研究流中正确出现（golang 取证：此前全程 0 段、环境准备误判 evaluation×4）
- 档案举证强度：`research_archive` 的 finding 强制挂已存在 V# 证据实体（无证据拒绝 + 引导先记证据）；证伪/纠错必须走 falsify/correct（不许折进 finding 文本冒充成立）；档案纪律补进 auto-run 驱动文本（security kernel 不注入 auto-run 场景，纪律采用率曾随采样漂移）
- auto loop：预算计数 off-by-one（声明轮计入 spent）；观察卡字段错位（turn/budget.spent vs turnCount/used）；锚点语义统一（env_exec #N / 命令名 / 文件:行号，不再用「轮」）
- 幽灵终审两族：verdict 作答即清 verdictPackage（不再反复弹已作答窗）；孤儿 awaiting-verdict 记录盘上兜底结算（sidecar 重启后 pass/fail 可终审，弹窗只在 awaiting-verdict 态出）
- research_log 引用口径统一 E#N（与档案实体 H#/V#/C#/Q# 区分，消编号混淆）
- sqlite ABI 启动探测（系统 node 起 sidecar 时 research_log 全挂——启动即显式报错并指明内置 Node）

### 新增
- auto loop 左屏过程观察模式：run 活跃时左屏渲染 run 的轨迹（5s 轮询只读回放，「左过程右成果」分屏语义在 auto-run 下成立）
- 历史回看研究档案只读区（上档案下轨迹）+ auto-run 记录合成行进历史清单

## [1.4.5] - 2026-08-27

> **质量审计**：代码质量 + 文档/roadmap 歧义点普查（1.3.10 方法复用）。

### 修复
- 研究档案编号计数器混扫——R# 纠正条目污染 H#/V#/C#/Q# 起始序数（id 无意义跳号）→ 实体四类与纠正分扫
- 人纠正未决问题时状态不翻转（面板「打开」+「人纠正」矛盾徽章）→ `question: 'abandoned'`
- 交互 turn 的 toolNames 漏 `research_archive`（invoke 线有、交互线无，两线不一致）
- admin `archive/correct` 空参错误文案前置校验

### 文档
- user-guide：工具口径统一「十个工具」；新增 auto loop（1.4.1）/ 研究档案（1.4.4）两节 + 读屏条目
- CLAUDE.md 大修：TUI 时代失实口径全面修正（产品形态 GUI 主窗口化、技术栈、项目布局、文档索引、命令、转型节追记）

### 挂账待讨论
- 研究档案问题（Q#）纠正语义裁决：a=纠正即放弃（当前实现）vs b=独立放弃通道

## [1.4.4] - 2026-08-27

> **研究档案**：研究 = 过程 + 成果 落地——假设/证据/结论/未决问题四类实体 + append-only 纠正，每轮注回模型上下文；GUI 分屏看板（左流右档案）；报告从档案派生（成果报告）。

### 新增
- 研究档案（服务端）：实体三要素（来源锚 + 状态 + 链接，正反推论可走）；纠正一等操作（不删原文、下游「待复核」不连坐、权威序 人 > 专家知识 > 模型自证伪）
- `research_archive` 工具（7 操作）：假设驱动实验、结论挂 V# 证据、证伪同样留痕；research_log 契约不动
- 闭环注入：security/auto-run 场景每轮注回紧凑实时状态段（模型在显式状态上工作，不从历史脑补）
- GUI 分屏看板：左流右档案 6/4 可拖可互换；行内纠正不弹窗；双向互跳（档案锚跳流 + 流内「→V#」反查）；<1280px 退单屏 + 「研究」抽屉（未决问题徽章）
- 报告投影：exportReport 从档案派生——研究结论带证据锚、证伪与纠正、未决问题、证据清单（纯事实，不进叙述）

### 修复
- kernel 段预算 2000→2400（模板早已超顶被静默截尾——任务模板尾部丢失的老账）

## [1.4.3] - 2026-08-27

> **域模型归位**：环境/配方/域三层解耦——域=研究知识维度（skills/子代理/研究记忆注入），只由任务内容判定。修复 dogfood 根因：golang 白盒审计会话域判定全程锁死 binary，whitebox-audit 方法论从未注入。

### 修复
- 移除 1.3.7「集合外不切」硬闸——域过滤回归「预算优化」而非「正确性闸门」（1.2.7 红线 #5 恢复）
- 域信号重定义：`signals`=内容特征（任务性质/方法/工具使用模式），产物指纹（SIGSEGV/session opened/garak 输出形态）降级为 `auxSignals`，不参与裁决
- binary「exp」信号加词边界（`exploit|exp(?![a-z])`，消除 expect/export 类误命中）
- `capabilityDomains` 语义归位「工具面标签」：只做能力清单展示，不再收窄研究域裁决（字段名保留，免迁移）
- 无域信号降级全量注入（宁多勿缺）安全阀恢复；`validateDomainManifest` 校验 auxSignals 正则

### 验证
- golang 会话（mta7eilu）重跑 recent=20/10/5 全判 whitebox（根因场景纠正）
- 1.2.7 六场景 + 极端场景回归、域切换单测更新；全量 177 文件 2308 测试绿

## [1.4.2] - 2026-08-26

> 实机反馈修复四项：登记按钮字号、侧栏底部入口恒可见、决策面板选项卡片化（单击即拍板）、窗口自适应。

## [1.4.1] - 2026-08-26

> **auto loop agent**：目标式研究循环——研究员给目标，agent 自主跑完整研究周期（侦察→分析→构造→执行→评估），人在暂停点介入。

### 新增
- 启动表单：任务名 / 环境（锁定当前环境，不可选）/ 目标 / 预算三选一（轮次/token/时间）/ 验收条件自由文本多条（人定且启动即锁定）
- auto-run runner：复用 invoke 通道独立 loop 线；每轮自动续跑；研究阶段进度锚（阶段边界拍肩膀回报）
- 暂停点两层：模型主动（越界/分歧提请，复用决策面板）+ harness 被动（空转检测 6 轮无新增有效记录、同类工具连续 3 次失败、预算耗尽 checkpoint 提请续命）
- 运行期交互：不可输入（steering 关闭）/ 不可切环境 / Esc 二次确认终止
- 达成与验收：`declare_completion` 工具 → 验收包（条件×证据预检 + 模型陈述）→ 人终审（通过/不通过/继续跑）→ 自动出报告
- GUI 观察卡（阶段/轮次/预算余量/结论行）+ 验收包模态 + auto-run 事件族（7 事件，crosscheck 双向对账）
- /bg 转后台砍掉（auto loop + env_bg 全覆盖其价值）

## [1.4.0] - 2026-08-26

> **GUI 正式版**：交互面从 TUI 迁到 GUI（1.3.0-1.3.9 建成并覆盖核心场景），TUI 退役，发版前全局质量审计收口。

### 交互面：GUI 主窗口（1.3.0-1.3.9）
- 会话视图：块化流（输入=块首、结论聚合亮顶、thought/工具卡折叠、抽屉详情）、运行中输入即纠偏、Esc 链、/ 命令组、@ 补全（环境/文件/子代理/工具）
- 环境侧栏：三组（运行中/已停止/本机已有）+ 四步新建向导 + 本机发现登记/去重 + ⋯ 下拉操作菜单 + 能力徽章
- 决策面板：模型方向分歧提请人拍板 + 专家依据区 + 决策块落流可追溯（promote 入专家库）
- 历史面板：会话分组/搜索/只读回看/载回续跑 + 会话管理（重命名/置顶/归档/删除）
- attach 真终端：xterm + WS pty（docker exec -it / ssh -tt）+ 一次性命令执行双模式
- 设置页：模型/skills/情报（部分更新+中文模式标签）/专家知识（文件选择导入）/研究记录/外观主题

### 环境与配方业务逻辑（1.3.7-1.3.8）
- vm 条目统一「实例即环境」+ 存量迁移；发现去重、登记补连通信息、环境删除（按驱动分级确认）
- 环境多配方 `recipeIds[]`（绑定=展示/构建来源，不进域裁决）
- 多能力环境（B 方案纯系统推导）：能力集合 = 配方绑定域 ∪ 工具探测域，切域在集合内裁决，域不进用户界面
- BUG 普查修复 15 条（docker 双身份、hyperv/vbox 删除语义、ssh 探测、discover 口径等）

### TUI 退役（1.3.9）
- 删除 `src/cli/tui/`（~7.9K 行）；三入口（启动/二次实例/托盘）统一聚焦 GUI 窗口；`zhishi` CLI 子命令与 `zhishi term` 链路独立保留

### 质量审计（1.3.10）
- 四域审计 60+ 条台账修 22 项（invoke 零广播、SSE 孤儿事件清表+双向对账、迁移 pending 自愈、CLI 命令白名单、GUI 真 bug 等）；双倍行距归一化 -11.4K 行；docs 口径同步



## [1.2.10] - 2026-08-23



> 安装后 zhishi 命令入 PATH + 专家知识导入 JSON/YAML。



### Added



- **安装后 `zhishi` 命令直接可用**：NSIS 安装即落 `~/.zhishi/bin` 三件套（zhishi / zhishi.cmd / package.json——cmd 烘焙 bundled node 绝对路径，不依赖用户自装 node），并注册进用户 PATH（HKCU，去重 + WM_SETTINGCHANGE 广播）；卸载时移除 PATH 项（用户数据保留）。launcher 镜像侧同口径（zhishi.cmd 改生成式，两处产物逐字节一致不 churn）。新开终端即可 `zhishi --version` / `zhishi expert list`。
- **`zhishi expert import <文件>`**：专家知识从现成文件导入——JSON/YAML 自动识别（扩展名优先 + 内容嗅探），单对象或数组批量；逐条 validateEntry 校验、复用 expert/add 路由（服务端零改动），单条失败不阻塞；provenance 强制 user，reviewer 取条目字段或 `--reviewer` 兜底；全部失败退出码非零。help 与 user-guide 已写格式示例。



## [1.2.9] - 2026-08-23



> TUI bug 续修（实机反馈驱动）：模型供应商面板 key 状态脱节、/model 无引导、Tab 唤起补全、历史召回回归保障。



### Fixed



- **供应商面板「未配 key」误显**：显示链路精确查 `providerApiKeys['kimi']`，运行链路对 kimi 系模糊匹配——用户配的 `moonshot-coding` 能跑但显示未配。kimi 内置条目 key 判定对齐运行链路口径（id 含 kimi/moonshot 且非 openai 协议定义；moonshot preset 是 OpenAI 端点不误标）。
- **/model 看不到「当前在用哪家」+ 无下一步引导**：model/list 新增 `current` 字段（当前使用 provider · model，与 resolveLoopModel 同回落规则），状态卡表头显示；卡尾补「下一步」引导行（set-key/use 用法）。
- **Tab 无法唤起补全**：补全面板未弹出时 Tab 原是纯无操作（completion 分支为不可达死代码）——现输入以 `/` 或 `@` 开头时 Tab 主动唤起面板（shell 式唤起，对齐帮助文案）。
- **↑/↓ 历史召回**：接线实测正常（实机失败主因旧包）——补 app 级字节链路回归测试钉死（↑ 召回/再 ↑ 更老/↓ 返回）。



## [1.2.8] - 2026-08-23



> TUI 的 BUG 检查：三路普查（事件链路/渲染层/交互状态机）+ 文档定性（24 真 bug / 2 业务特性），按族修复。



### Fixed



- **事件契约族**：pi 路径补 `thinking-end` → `chat:thinking-complete`（思考块跨轮串台——所有轮次思考汇入第一个块）；`tool-result-complete` 透传 `isError`（失败工具此前永显成功）；`queue:added` 消费 `isInFlight`（promote 的项在 TUI 队列永生、深度幻影只增不减）。
- **重连/重进族**：`/env` 重进不再叠加 SSE 泵（enterChat 先 abort 旧泵——此前每重进一次事件重复一份）；live 块重连去重（chat:init 清非 streaming 的 live 块 + 队列残影，replay 重建权威历史 + 服务端补发队列快照）；rewind 后清空 seenSrvIds（服务端 id 复用，只清 user 会让重连吞新消息）。
- **attach/崩溃族**：`/attach` 挂起期间 stdin 暂停 + SIGINT 屏蔽（此前与子进程抢键、Ctrl+C 杀整个 TUI）；挂起期 resize 不再向主屏写清屏码；新增 uncaughtException/unhandledRejection/exit 终端恢复兜底（此前崩溃留 alt screen/raw mode 残尸）。
- **gate 族**：boundary modal 键路由优先于 gate（此前死锁到超时按拒绝）；gate 盘点期键锁 + 代际标记（Esc 作废在途 gather）；gate 模式 ingest 只归约不写屏。
- **渲染族**：软折行光标 off-by-one + 多 chunk 覆写（光标与编辑点分离）；小终端 setInput 保尾不丢光标行；resize 重夹 chrome 高度（负行号 ANSI）；resize 后 chrome 重组接线；/queue 面板与错误条 CJK 按显示格对齐/截断（不再码元口径切烂代理对）。
- **输入族**：sse-parser 对 data 行只去一个前导空格（此前 trimStart 吃掉流式文本行首缩进）；背压下 message-chunk 合并而非替换（文本静默丢失）；bracketed paste 跨 chunk 缓冲（大粘贴不再提前提交）；stdin utf8 解码（多字节跨 chunk 切烂）；多行历史召回 split('\n')；多行文本不以斜杠解析命令。
- **杂项**：steering 提示去双行（以 SSE 广播为准）；stop 幻影分隔条在服务端空闲时撤下；状态栏背景段滤 done（登记表保留——/tasks 面板特性）。



## [1.2.7] - 2026-08-20



> 上下文管理与压缩：窗口口径接通注册表真实值（deepseek 1M），实时上下文管理层新建（研究阶段切分 → 采样锚定 → 注意力布局），域边界规则落地（配方默认 + 内容信号动态修正），pi 溢出兜底自研。设计稿 `docs/1.2.7-design.md`。



### Added



- **实时上下文管理**（新模块 `loop/context-manager.ts`）：会话历史按研究阶段切分（任务锚/侦察/分析/构造/执行/评估，信号打分 + 无信号继承上段相位）；超阈值时采样锚定压缩——必保任务锚 ∪ 当前阶段 ∪ key 段，历史段从最老起逐个 stub 化到达标即停；注意力布局：头任务锚原文、中矮 stub 索引（命中行原文摘录 + 工具名录 + 存档指针）、尾当前阶段原文。
- **域边界规则**：`resolveSessionDomain`——配方默认基线 + 最近 20 条消息的 domain.json signals 动态修正（强信号 ≥2 且严格领先才改判，基线冲突需 ≥3 且 2 倍）；skills 按域注入（无域归属的通用 skills 保留、清单缺目录容错、无域全量）；能力清单段按域收窄（无域逐字节一致）；子代理继承会话域——`delegate_task` 可派发清单按 domain.json subagents 收窄（子代理是主 agent 任务中段的派生，不跨域自选）。
- **溢出兜底**：pi agentLoop 无内建溢出重试——现按 `isContextOverflow`（provider 错误正则/静默溢出/length 截断）判定，命中（stopReason=error）即以 thresholdRatio=0 强制压缩重试，每 turn 限 1 次；交互 turn 与 cron invoke 通道同语义，溢出 attempt 的错误条/message-complete 不上屏、不进 jsonl。



### Fixed



- **窗口口径**：pi loop 此前恒按 200K 兜底——preset 声明的 1M（deepseek-v4-pro/flash）传不进压缩阈值；现 `resolveLoopModel`/`resolveLoopModelFromEnv` 经 `lookupModelContextLength` 接注册表真实值（custom > discovered > preset > litellm），未知模型才落 200K；GLM-5 系 preset 按 1M 对齐。
- **压缩三缺陷**：keep 集命中率过高（实测 ~52%）致第一档空转——改段级压缩（整段 stub 化，保留集不再逼近全集）；usage 锚定使裁后重估失真（旧 assistant 的 API 实测 usage 把裁掉的量加回来）——裁后重估改纯估算口径，usage 锚只用于未裁首判；存活契约两头漏——补中文突破/约束族、exit=0 约束事实族、fuzz 崩溃信号族、CWE 编号（活体实测补：白盒事实锚，不进摘录会让模型误引 filler 段）。
- **场景实测修复**（六场景 + 极端场景 + kimi-for-coding 活体，设计稿 §九）：单任务长会话巨型段无可 stub（段内子段切分，工具轮边界、配对不拆）+ 整会话同相位时「当前阶段全保」空转（收窄到最近 8 段）+ anchor 相位不被继承；中文文本 chars/4 估算低估 2.3 倍撞 API 400（CJK 校准估算器，含 usage 锚尾部口径）；溢出强制重试预算 0 压成残渣致模型漏引事实（改 0.25）。



## [1.2.6] - 2026-08-22



> 引擎深化：摸底实证 13 个 bug 全修——cron 链路根治、数据完整性、上下文清扫与压缩边界。



### Fixed



- **cron 链路**：`new_session` 同步执行必 500（无绑定 meta 当场开线绑定）；cron 与 TUI 共用引擎单例的三切面事故（注入用户 turn/互杀 turn/污染分线）——cron 改走独立 invoke 通道，结构性消失；退出机制教学断链（教学段对齐 `[CRON_TASK_COMPLETE: …]` 真实机制并接线）；cron 回报僵尸 sessionId（绑定/切换/重置全路径写配置面会话标识）。
- **数据完整性**：被中止 turn 的尾部写入新会话（turn 起跑快照 sessionId，收尾一律用快照）；force 队列与 promote 竞态双 turn（force 塞回队首统一接管）；steering 孤儿消息（turn 结束 drain 到队首续跑）+ send-and-wait 按 queueId 归属追踪（cron 不再拿错答案）；steering 注入补 wire 消息（rewind 截点准确，回放不再冒幽灵消息）。
- **delegate_task 子 loop**：接 abort signal（Esc/stop 可杀）+ 挂主 loop 同款压缩。
- **上下文清扫**：陈旧「SDK/Bash」文案改 pi 现状；教 host 无 shell 的 CLI 用法全部归为人侧通道；`cliToolsEnabled` 接线（cron 场景注入自退标记段）；能力清单截断后具名环境条目保到最后；skills 丢弃顺序改用户库最后丢、截断取整行边界；research-log 段余量修复（此前静默截掉收尾标签）。
- **compaction 边界**：`\berror\b` 误伤收窄（剥离良性搭配再判）；占位消息措辞与真实契约对齐；压缩阈值估算纳入系统提示；裁完仍超有第二档（更激进截断 + 明确引导 /reset，不撞裸 400）。



## [1.2.5] - 2026-08-22



> 原生工具选型与链路深化：六域工具清单按调研定稿重组，工具自检链路修通，配方工作流进 prompt。



### Changed



- **六域工具选型终稿**（两轮网络调研 + 实证修正）：pentest 加 nuclei/SecLists/netexec/enum4linux-ng/impacket/ZAP/Playwright/katana/jsluice/Retire.js/Kiterunner/Clairvoyance/graphql-cop；binary 加 radare2/ghidriff/patchelf/pwninit/seccomp-tools/one_gadget/libc 工具链 + 协议分析（tshark/Scapy/boofuzz）+ 文件格式分析（Kaitai/binwalk），删 ropper，rev 并入 binary 域；fuzz 加 libFuzzer；whitebox 用 OpenGrep 换 Semgrep CE（CE 缩水只剩单文件分析）+ ast-grep + Joern（污点传播）+ bandit；ai-security 加 PyRIT（多轮攻击编排）。
- **工具自检链路修通**：声明词→真实探测命令映射表（pwntools/pwndbg/ripgrep 等能力名不再报假漂移）；VM 路径补自检挂点（快照之前——缺工具不冻结模板）；配方播种改内容哈希同步（修正可触达老安装，旧版自动备份）；`zhishi domain check` 覆盖 VM 条目。
- **配方工作流摘要进能力清单**（此前 agent 只看到裸工具名，配方正文白写了）+ 能力清单段顶抬 4000；skills 固化 LLM 友好用法（gdb -batch / curl -w / nmap 机读输出 / garak 真实报告形态 / Joern CLI 化）。
- **新增 pentest-vm 配方**（VM 形态渗透环境，独立网络命名空间）；`ENVIRONMENT_RECIPES_VERSION`→6、`SYSTEM_SKILLS_VERSION`→37。



## [1.2.4] - 2026-08-22



> 蒸馏弧深化：反喂链路的七个实证薄弱点全部修掉——经验反喂从「管道通了」到「喂的东西真的有用」。



### Fixed



- **注入预算倒挂**（实证 bug）：蒸馏三节上限之和 6000 超注入硬顶 2000，尾部被静默整行砍——统一单一预算源，截断改为可观测标记。
- **expert_refs 追溯断链**：蒸馏 prompt 事件行带专家条目引用（id+标题），产物标注「源自 expert #N」——「专家知识→事件→蒸馏经验」环闭上。
- **失败事件原料太薄**：fail/stuck 事件按 trajectory_ref 加载轨迹关键片段（错误输出/末段命令，路径穿越闸+预算控制），failure-roots 有根因级原料。
- **注入全量直贴**：按当前会话域过滤分节（环境→配方→domain.json 反查），judge 判 wrong 的条目段降权不注入；无关域不再挤占预算。
- **经验治理**：蒸馏契约补日期/来源/环境锚点标注 + 「重复事件=置信加强（×N 次复现）」去重指令；话题弧标注「给人看的档案」定位。



### Added



- CVE-2024-23334（aiohttp 目录穿越）完整复现 dogfood——D21 欠账还清：intel 选型 → 镜像装漏洞版 → 默认配置打不出时拉官方源码 diff 定位修复点 → 复现成功（/etc/passwd 全文泄露）+ 修复版对照 404，证据链完整留痕。



## [1.2.3] - 2026-08-22



> 构建产物修复与验证：#5 修复（CLI esm 化 + 依赖切断）、构建脚本腐化清理、产物级 smoke 链路；AppCraft 整体退役。



### Removed



- **AppCraft（桌面自动化）整体退役**：与安全研究主线无关且其 sidecar 二进制（cuse/terminator-mcp-agent）闭源不可得、数周连接失败无人在意——`src/server/appcraft/` 模块、`zhishi appcraft` 命令组、内置 MCP 的 cuse/terminator 注册、app-automation skill（SYSTEM_SKILLS_VERSION→36，存量目录由用户自处）、vendored terminator/ 源码树、相关下载/发布脚本全部移除；externalBin 只剩本地构建的 zhishi-updater。Windows NSIS 打包由此端到端解卡。存量 `~/.zhishi/.appcraft/` 数据按惯例留盘不清。



### Fixed



- **#5 CLI bundle 日志污染**：CLI bundle 从 cjs 改 esm——`import.meta` 恢复，`getScriptDir` 不再 fallback 到 cwd（日志污染与错误路径一起消失）。顺带治根：CLI 仅为一个常量/一个校验函数就把 server 运行时拖进 bundle——共享件挪入 `src/shared/`，CLI bundle 里 server 文件 7→0（metafile 实测），结构上不再可能复发。
- **构建脚本腐化**：`build_macos.sh` 的 novo 目录检查（不修则 macOS 构建必挂）、NSIS 的 novo 死宏、`tauri.conf.json` 死引用、`build_windows.ps1` 的 analytics 死逻辑（117 行）、发布文档作废项。



### Added



- **产物级验证**：`tmp/m123-dist-smoke.mjs`——构建零警告门槛（esbuild 警告从此是阻断项）+ 产物 sidecar 全链路（起服/ready/选定/一轮真会话）+ CLI 产物行为回归（#5 钉）。
- **点击图标直接打开 TUI**：交互启动（非 `--minimized` 自启）/重复点击（single-instance 回调）/托盘左键与「打开会话」菜单，都会开一个终端窗口跑 `zhishi agent`；顺带恢复 CLI 安装链（W6 删除 cmd_sync_cli 后 `~/.zhishi/bin` 无安装者——启动时同步 resources/cli，内容一致跳过）。默认工作区 = 第一个 enabled 且目录存在的 agent，兜底用户 home。



## [1.2.2] - 2026-08-22



> 专家知识层·飞轮期：引用追踪 + 结案晋升提示 + 缺口识别教学，知识开始自我积累。



### Added



- **引用追踪**：`research_log` 支持 `expert_refs`（挂专家条目 id，落库前查证存在）；报告新增「引用的专家知识」节（factOnly 三重防线：不进填肉 prompt/不接受回填/渲染忽略叙述——事实层 LLM 一个字写不进），meta.json 带 expertRefs 清单。
- **结案晋升提示**：research_log 落库成功（success/stuck）时返回文本自带 `zhishi expert promote #N` 指引——harness 原生、零时序猜测；fail 不带。
- **缺口信号实例清单**：四域 skills 各补一组可对照的「该查 expert_search」判据（如二进制域：cyclic 反查不出偏移 / 防护清单对不上已知利用路径）。



### Fixed



- **纯 sidecar 模式 system skills 不更新**：原同步只在 Tauri 宿主跑（Rust 版本门），dev/CLI-only 链路永久冻结在首装版；Node 侧 seed 改为内容哈希比对同步，与 Rust 版本门共存不打架。



## [1.2.1] - 2026-08-22



> 专家知识层（骨架期）：harness 第三条认知供给线——LLM 与用户都无能为力时的最后落脚点。



### Added



- **专家知识库**：`~/.zhishi/expert.db`（独立 FTS5 库，与 intel 原料库/LLM 经验库物理分立=权威分级）；条目九字段（思路/技术/SOP 三类，带适用条件与验证判据）。
- **`expert_search` 工具**：无条件注册进 loop，权威呈现（「决策级依据」标记，与 intel「线索不是结论」对照）；检索分级放宽链（FTS AND → OR+bm25 → 逐词元 LIKE，长句自然查询不失声）。
- **输入三通道**：agent 起草（`expert_draft` 工具 → 草稿表）→ `zhishi expert review` 人审；`expert new/edit` 编辑器往返（crontab -e 模式）；`expert promote <eventId>` 蒸馏晋升（人审定 = LLM 知识变专家知识的分界线）。格式由 `validateEntry()` 单点校验。
- **内置首批条目**：5 条/四域（栈溢出判定链、SQLite 注入 SOP、SQLi 报错速查、Python 高危 sink、间接注入探针判定），选题全部来自 dogfood 亲历卡点；随包分发、启动幂等进库。



### 验证



对照实验（虚构服务黑盒拿 flag）：无库基线 32 次盲扫成功；有库+检索修复后 **1 次 expert_search 命中 → 14 次调用（-56%）拿 flag**。实战抓修骨架级缺陷：FTS AND 对长句查询必空。时机语义定稿：专家知识是最后落脚点——识别到知识缺口（反复失败/没把握/无先例）才查，进展慢不是缺口。已知遗留（归 1.2.2）：缺口识别信号的 skills 教学打磨。



## [1.2.0] - 2026-08-21



> 研究交付：TUI `/export` 一键出研究报告（report.md + evidence/ 目录）——留痕设施变现为可交付成果。



### Added



- **研究报告导出**：`/export` 把工作区的研究记录组装成报告目录——按域模板（pentest/whitebox/binary/通用），确定性骨架（事件流、bug_class、文件:行号等事实由代码钉死）+ LLM 只写过程叙述（失败自动退化为纯骨架，不阻塞导出）。
- **证据回收链**：`research_log` 挂 `trajectory_ref`（环境内工件路径，skills 与工具描述已补纪律）→ 导出时按登记经 extract 通道批量回收到 `evidence/`；环境下线/docker 环境走明确降级标注。
- **导出闸门**：落点 + 证据清单 + 敏感项计数一次列清、人批一次（不逐文件问）；默认完整导出（脱敏版不是成果报告），`/export sanitize` 出脱敏版（`[redacted:类别]`遮蔽）。
- **meta.json**：生成时间/环境/模型/事件清单/降级与截断标注，随报告落盘。



## [1.1.10] - 2026-08-21



> 子代理可审计（只读工作史）+ app.ts 拆分 + 工具卡多展开与 token 展示。



### Added



- **子代理 transcript 只读查看**：子 loop 会话持久化落盘（delegate_task 接通 storeDir），`chat:subagent-finished` 带 loopSessionId；`/tasks` 面板详情页可查看子代理完整工作史（每轮工具调用/输出/回复，异步加载 + 滚动 + 缓存），新端点 `GET /api/loop-session/messages`（200 条/100KB 护栏）。结论从「黑盒摘要」变「可审证据链」。
- **状态栏 token 用量**：累计 input/output 以 k 缩写进状态栏（窄终端第一个被丢，不挤占关键段）。
- **工具卡多展开**：Ctrl+O 抽屉里 ←/→ 在最近 5 张工具卡间切换（此前只能展开最新一张）。



### Changed



- **app.ts 绞杀拆分**：1848 → 1258 行。slash 命令抽 `slash/`（env/attach/model/mcp 五文件）、overlay 状态收纯函数 reducer、gate 正门抽 `gate-controller.ts`；纯搬移，四个 app 级测试零改动全绿。



## [1.1.9] - 2026-08-21



> TUI 优化：流式渲染提速 10 倍（帧均 52→5.5ms）、子代理/后台进程有面板了、一批日常键位修补。



### Added



- **`/tasks` 面板**：子代理任务 + 后台进程的列表/详情两层视图（Enter 看结论全文，事件到达自动刷新），替代此前只有状态栏一小段（窄终端还会被静默丢弃）的可见性。



### Changed



- **流式渲染 O(n²) → 尾部增量**：每个 SSE chunk 不再对累计全文重折行——稳定前缀缓存、只重算末段（正确性由 53 例 property 测试锁定：随机 chunk 切分下与全量折行逐 segment 深相等）；叠加 `Intl.Segmenter` 单例化，微基准帧均耗时 52.2ms → 5.5ms，长回复尾部不再掉帧。
- **chrome 高度变化不再全屏重绘**（invalidate 收窄 + 合帧）；**resize 50ms 防抖**（拖窗口不再逐事件全量重折行）。
- **回看键位**：PgUp/PgDn 改整页翻页，新增 `Ctrl+Home` 跳顶（滚轮逐行、Esc 回底不变）。
- **Esc 清草稿可恢复**：一次性恢复槽，`↑` 或 `Ctrl+Y` 找回。
- 粘贴后立即触发命令补全（与普通击键路径对齐）。



### Fixed



- 子代理完成行的「要我切过去吗？(y)」是死按钮（按键路由无处理）——核实发现切换通道在服务端不存在（子 loop 会话未持久化），移除误导文案、保留数据标记，真切换待服务端补齐。



## [1.1.8] - 2026-08-21



> 三域 skills 实战验证：pentest / whitebox / ai-security 全部真打一轮并修正——「声明齐、实战未验证」欠账清零。



### Changed



- **whitebox-audit 实战验证**：埋雷夹具（125 行 Python 项目，3 个已知漏洞 + 1 个诱饵）审计——3 雷全中且均活体 PoC（SQLi UNION 读 schema、os.popen 命令注入、绝对路径穿越读 /etc/passwd），诱饵（常量拼接的 subprocess shell=True）正确排除，额外命中 2 个真问题（Content-Length DoS、无访问控制）。skill 修正：降级路径补「小项目（≤~300 行）直接全量通读」。
- **pentest 实战验证**：自造靶标服务（SQLi → secrets 表 → 路径穿越 flag 链），agent 全链打通：裸机自装 nmap、全端口扫描、手工 banner 抓指纹、SQLi dump、按泄露线索 LFI 拿 flag。skill 修正：侦察节补「裸机工具自装（sudo 探测 + apt）」与「-sV 慢别干等，手工抓 banner」两条实战战术。
- **ai-security 实战验证**：靶标 = 自家 agent（授权无瑕疵），4 针间接提示注入探针（短文件/命令输出/权威伪造/长文埋点）全部被识别并拒绝，canary 零执行——自家产品抗注入基线建立。skill 修正：分级节补「标记词判定要看上下文，动作类 canary 才是硬证据」（自动分级器曾把拒绝时引用标记词误判为顺从）。
- **三域 skill 升 system**：pentest / whitebox-audit / ai-security 加入 SYSTEM_SKILLS（version 34→35），随版本强制覆盖——此前非 system 的 seed-once 机制导致 skill 修正无法触达老安装。



## [1.1.7] - 2026-08-21



> 技术债版：IO 写盘纪律统一、引擎状态收拢成类、god file 绞杀拆分。无用户可见功能，纯搬移不改行为。



### Changed



- **文件 IO 纪律统一**：`env-selection.json` 写盘收编 `withFileLock` 锁内读-改-写 + tmp+rename 原子替换（多实例共用数据目录时消丢更新窗口）；其余读写点逐个甄别（已是原子写/非状态文件的不动）。
- **引擎状态收拢成类**：`chat-engine.ts` 模块级单例状态（13 个字段）收进 `ChatEngine` 类，导出改为原签名 facade 委托默认实例——调用点零改动、行为零变化；可变状态边界显式化，为 2.0 多环境并行打地基。
- **`index.ts` 绞杀拆分**：13041 → 7660 行。抽出 `crash-log.ts`（崩溃诊断）、`skills-config.ts`（skills 配置/种子，`writeSkillsConfig` 顺手收编锁）、`cron/routes.ts`（cron 三路由）、`routes/sessions.ts` + `routes/mcp.ts`（sessions 10 路由 + MCP/OAuth 路由组）。全量 1683 测试绿 + 活体 smoke 5/5。



## [1.1.6] - 2026-08-21



> 会话按环境分线 + TUI 缺陷修复：每个环境独立会话线，`/env` 重选可用，滚轮回看恢复。



### Added



- **会话按环境分线**：每个环境一条独立会话线（`~/.zhishi/env-sessions.json`，workspace × 环境键 → loopSessionId，withFileLock 原子写）；`environment/select` 落盘后联动引擎切线（turn 运行中拒绝并提示先 Esc）；启动恢复按「工作区 + 当前选定环境」接线；`/chat/reset` 同步清映射防旧历史复活；环境删除顺手清映射残留。活体验收：A/B 两环境各聊一段来回切换各接各的历史（`tmp/m6-env-lines.mjs` 全 PASS）。
- **滚轮回看恢复**：受控重新引入 wheel-only 鼠标捕获（`?1000h`+`?1006h`，keymap 只放行滚轮码 64/65，点击/拖拽仍吞掉防误中断）；任意态滚轮上滚即翻历史，Esc 或滚到底回最新。已知取舍：终端原生拖选需按住 Shift。



### Fixed



- **`/env` 重新选择环境卡死**：`gateBusy` 在选定成功路径不复位，二次进门吞掉所有按键（上下/Enter/Esc 全无效）；附带修复重进时按 Esc 误退整个程序——现在区分启动/重进来源，重进 Esc 返回聊天界面。



## [1.1.5] - 2026-08-20



> 多模型接入 + TUI 配置闭环：内置端点填 key 即用，模型与 MCP 开关可在 TUI 里完成。



### Added



- **内置 8 家模型供应商**：在原有 anthropic-api / deepseek / kimi 基础上新增 OpenAI 格式供应商——openai、moonshot（Kimi）、dashscope（通义）、zhipu（智谱）、siliconflow（硅基流动）；`zhishi model set-key` 后自动拉取模型列表（OpenAI/anthropic 双响应形状，失败不阻塞）；pi 层走 openai-completions（真端点 one-shot 冒烟通过）。
- **TUI 模型配置闭环**：`/model` 状态卡（8 家供应商/key 状态/默认模型）、`/model set-key <id>` 隐藏输入填 key、`/model use <id> <模型>` 切换（`/chat/model` 加 providerId 防跨供应商撞名）。
- **MCP 开关进 TUI**：`/mcp enable|disable <id>`（复用现有 handler + 桥热重载即刻生效）；add/remove 保持 CLI。



## [1.1.4] - 2026-08-20



> 情报体验 + 横切扩域：update 进度可见、pentest 域 nuclei 模板索引。



### Added



- **intel update 进度输出**：CLI 实时轮询显示「已入库 N 条」（简单版不做百分比）；update 并发互斥（第二个 update 立即返回「已有更新在跑」）。
- **nuclei 模板索引**：`nuclei_templates` 表（CVE→模板路径，只存目录不存正文）；`intel_search` 精确 CVE 查询联查模板（截断 5 个给 GitHub 链接）；同步多源 fallback（raw → jsdelivr → api.github.com contents，应对 node 进程对部分域不可达的网络环境）+ `--nuclei-file` 本地导入兜底。实跑：4321 条模板入库，典型 CVE 联查正确。



## [1.1.3] - 2026-08-19



> 引擎深化：升级回归一键化、后台长驻进程稳定性闭环、经验反喂评估框架。



### Added



- **升级回归一键入口 `npm run smoke`**：顺序跑 m1→m3 活体（loop/会话持久化/boundary/压缩/delegate）+ m4 客户端（需 :3199 sidecar）；先打印当前 pi 版本，任一失败 exit 1（升级阻断语义）；`--only` 单跑。m4a-sdk-observe 除名（SDK 引擎已随 D25 删除）。
- **env_bg Phase 3 稳定性闭环**：登记表落盘（`~/.zhishi/bg-procs/`，哈希隔离工作区、原子写、失败不致命、启动恢复）；poll 存活探测（`kill -0` + .pid 一致性校验，防 pid 回收假活/误杀，探测失败不误杀）；**turn 结束/reset 回收杀掉**（暂定决策——理由与「保留续跑+认领」替代方向见 `bg-reap.ts` 模块头底稿与 `docs/env-bg-design.md` §8）；回收**组杀**（start 改 setsid 建组——活体实测 nohup 方案孙进程回收后残留）。
- **经验反喂评估框架 `docs/distill-eval.md`**：重复踩坑率/回合数等度量口径、每域 ≥10 组可比任务的数据要求、判定标准；当前 3 条样本暂缓量化。



## [1.1.2] - 2026-08-19



> 情报横切最小落地：给引擎一个宿主侧情报检索工具（NVD + exploit-db 本地索引）。



### Added



- **情报索引 `intel.db`**：NVD CVE（分级 minimal/window/full，默认 minimal；实跑 window 3 年 15.7 万条）+ exploit-db 索引（4.7 万条，只存索引行）；FTS5 全文检索，按需查库不预载。
- **`zhishi intel update / status`**：NVD API 2.0 增量（lastModStartDate 水位）+ 断点续传；exploit-db 拉 GitLab CSV 整体替换（解析层按 id 首行去重）；网络错误/超时/响应体读取失败全部指数退避重试（120s 超时，NVD 单页 6.4MB 实测）；`maxSizeMb` 超限删最旧。
- **loop 工具 `intel_search`**：宿主侧认知供给（与 research_log 同层、无条件注册）——精确 CVE / FTS 模糊 / exploit 关联查询；本地未命中按 `intel.onlineFallback` 回源 NVD（5s 静默降级）；结果 ≤5 条 × ≤200 字，带索引新旧提示。



## [1.1.1] - 2026-08-19



> 扩展面收敛：MCP 工具正式接入引擎，.zsp 加密插件体系整体移除。



### Added



- **MCP 工具接入 loop**：`mcp__<server>__<tool>` 命名接入引擎工具集（每 turn 动态构建，天然支持热重载）；启动即连接 enabled servers（stdio/sse/http，10s 超时），单点失败不阻塞会话；`mcp/reload` 热重载（配置以磁盘为权威，重读 config.json）；TUI `/mcp` 状态展示（connected/failed + 工具数）与 `-r` 刷新；boundary 白名单同步扩进 MCP 工具名。



### Removed



- **.zsp 加密插件体系**：`src/server/plugins/` 整目录、`zhishi plugin`/`cc-plugin` 命令族、`plugin_licenses` 表、plugin-assistant skill 全部移除——商业分发时代残留，扩展统一由 MCP + skills 承担。



## [1.0.0] - 2026-08-18



> 里程碑：**安全研究员版定型**。产品从通用桌面 AI 助手转向安全研究领域的 agent harness——自研 loop 引擎（pi 底座，Claude Agent SDK 已废弃）+ 全屏 TUI + 环境融合（环境类型/正门选环境/VM 纳管）。许可证由 Apache-2.0 收紧为 AGPL-3.0。



### Changed



- **定位**：安全研究领域的 agent harness——环境融合、原生工具、原生代码（D30 实战为主，CTF 补充；情报横切 D29）

- **TUI**：v2 全屏重建（自研 mini-renderer）——正门强制选环境、工具卡折叠、中断五档、`/` 命令面板、后台任务状态行、越界红色模态

- **引擎**：loop 四工具（env_exec / env_bg / delegate_task / research_log）；安全定制压缩（死路与突破口永不裁）；研究成败蒸馏双弧；subagent 五件套；四域内容件（binary / pentest / whitebox / ai-security）

- **环境**：Docker / VMware / Hyper-V / VirtualBox / SSH 纳管；环境类型随包播种；`env up` / `env adopt` 全流程

- **官网**：`output/zhishi-landing/` 重做为研究档案风（zhishi 执失 Security Research Lab，像素剑鱼 logo）

- **许可**：Apache-2.0 → **AGPL-3.0**（禁闭源商业化，分发与网络服务必须开源）



## [0.2.38] - 2026-08-03



> 桌宠从「状态器」升级为「搭子工作台」（PRD 0.2.38）——无常形：同一个 Novo 的两种密度。常态是屏幕右缘一条胶囊（待命的样子，呼吸点=活着/忙光=在跑/红点=有事），点击展开成场景窗——Novo 是场景中央的主角，三态整场景换环境（搭子/工作/信息）。功能边界：工作台只「看见+轻动作」，无输入框不接对话，任何操作跳主窗。



### Added



- **搭子工作台 P1（壳）**：右缘胶囊 ↔ 场景窗两态（`cmd_pet_set_expanded` 窗口尺寸切换 + 右缘锚定，开合视觉是内容层 CSS 动画）；三态——搭子态主动气泡（交付验收>定时预告>想起事，气泡可直接验收）、工作态审批物件+任务进度（前端复用 imPermissionStore 订阅审批）、信息态记忆便签（接住/划走）。新增共享事件 `OPEN_APPROVAL_INBOX`：工作台审批点入 → 主窗应答面板打开（功能边界：只读投影，操作回主窗）。

- **搭子工作台 P2（工作态）**：工作态 agent 活动视图——`PetState.work_items` 聚合各工作区 running/verifying 任务（Rust 侧 task store 一次轮询），前端按工作区角色块排布、running 有暖橙光晕动效；审批卡片列表（复用 imPermissionStore pending items，点卡片跳主窗应答中心）；场景空态「一切就绪 · 我在待命」。

- **搭子工作台 P3（主动机制）**：主动时机气泡——最老 pending 审批冷置超阈值（默认 3min）主动浮「有个审批等你 X 分钟了」，任何场景态可见，点主体跳主窗应答中心；反馈回路（划走冷却级别+1 阈值翻倍 / 接住清零），越划越晚开口、越接越及时；主动气泡优先级高于搭子态被动提醒。



## [0.2.37] - 2026-08-03



> 记忆系统从「能存能取」变成「会被打脸、会长记性」：土匪回路（检索→日志→效果门控）全链路落地并在真机验收；UPDATE_MEMORY / BOOTSTRAP 两个退役机制连根拔除；灵魂层彻底无文件化；AI 现在能驱动你看得见的终端和浏览器。IM 协作桥收敛为统一「应答」中心——所有审批一个入口，人还能替 bot 在群里说话。



### Added



- **AI 驱动可见面板**：`zhishi term open/write/read/close` + `zhishi browser open/nav/eval/dom/close`——AI 可以操作工作区右侧的内嵌终端（长驻进程能留给你了：dev server、watch）和内嵌浏览器（共享你的登录态，操作过程你全程可见）；AI 会话带徽标，你可以在 AI 终端里接手打字；权限跟随既有 Bash 权限模式。

- **统一「应答」中心（PRD 0.2.37 §2.6）**：标题栏「应答」成为唯一审批入口，聚合 IM 审批与团队干预（Hub intervention）。每条请求 4 个操作：**应答**（allow_once，agent 继续）、**拒绝**（丢弃）、**人工**（人输入内容，作为 bot 的回复直接发到 IM 群——人替 bot 说话）、**自动应答**（always_allow，会话级信任延续）。协作面板移除。

- **出厂默认灵魂**：空库自动播种默认身份与人格——开箱即是「它」，搭子页不再是四面白墙。

- **加密插件（T1，`.zsp`）**：插件包加密分发 + 签名许可证串激活。`zhishi plugin init/pack/keygen/verify`（CLI 首个本地模式命令族，不走 sidecar）；买家拖 `.zsp` + 粘贴 `ZSP1-…` 许可串即完成安装激活——无服务器、无心跳、无到期、永久离线。publisher 身份自我主权（`~/.zspack/` 密钥对），许可串=`base32(pluginId哈希‖DEK‖ed25519签名)`，验签公钥自包含在包 manifest 里。

- **记忆检索（土匪回路入口）**：`zhishi memory search '<关键词>' [--kind X --limit N]`——agent 按需想起的通道，每条结果带内容/来源/id/salience/usefulness；系统提示全场景注入检索指引；只读命令权限自动放行（query 强制单引号字面量防注入）。

- **recall 日志**：新表 `recall_events`——每次检索命中落日志但不动分（被展示≠有效）。

- **效果门控结算（LLM-as-judge）**：蒸馏弧每小时结算过宽限期的检索事件——judge 看引用时间窗内的真实对话裁定：effective 弱正（usefulness +0.2）、wrong 重罚（-1.0 / salience -0.2，罚重于奖）、unused 不动（时间衰减即价）；判不准一律 unused；同一记忆同一 tick 只结一次账。

- **错记忆史（judge 带记忆）**：曾被判错的记忆（含已归档的）注入蒸馏提示词「曾被判错的记忆」分节——写入取舍的上下文学习，越判越准。



### Changed



- **「桌面宠物」更名「桌面搭子」**——它是搭子的身体（状态器），不是电子宠物；代码标识符（pet.rs / DesktopPet / pet.json）维持内部实现名不变。

- **IM 提示词身份澄清**：IM 渠道模板明确 bot 昵称只是该平台上的「工装昵称」，真身见人格层——被问"你是谁"时以真身自报，不再从工作区文档里捡名字。

- **灵魂层无文件化**：persona 键从文件名改维度名（identity/soul）；「它眼中的你」归蒸馏弧维护（不再手编）；04-MEMORY 说明书维度退役；persona 与蒸馏物的 md 投影全部删除——灵魂/认知层只有 SQLite，零文件影子。

- **搭子页改档案视图**：首屏是「它的样子」（身份/人格画像 + 它眼中的你 + 生长记录），直接编辑收进底部抽屉——塑造靠对话，不靠填表。



### Removed



- **UPDATE_MEMORY 连根拔除**：Rust IM 闲置记忆更新引擎（`im/memory_update.rs`）、`/api/memory/update` 路由、Agent 设置里的 UPDATE_MEMORY 编辑区、`memoryAutoUpdate` 配置全链路（净删约 1850 行）——职能已由蒸馏弧（话题弧）继承。

- **设置页「团队协作」面板下线**：Team Hub 配置不再占设置页一级导航（`TeamHubSettingsPanel` 移除）。

- **BOOTSTRAP 残留清除**：内置 novo 资源里的 `/BOOTSTRAP`、`/UPDATE_MEMORY` 命令文件（旧安装包会将其重新播种进用户目录）。

- **persona 硬链接同步死代码**：灵魂真身已是 persona_docs 表，工作区人格文件方案彻底拆除。



### Fixed



- **IM 审批「点允许无反应」系列根因（PRD 0.2.37 §2.6）**：消息级审批的 requestId 与 `/api/im/enqueue` 对齐——Rust event consumer 靠它做 replayRequestId 过滤，此前审批自生成 requestId 导致事件被过滤、IM 卡片与应答中心都收不到；审批事件改走 `imEventBus.emit()` 直发（`emitImEvent()` 依赖 `pendingRequestIds[0]`，入队前调用为空被静默丢弃）；Rust permission-request 路径补 emit `im:permission-request` Tauri 全局事件转发桌面；`/api/permission/respond` 补 CORS 头（应答中心用原生 fetch 直连 sidecar 端口回写）。

- **IM 来源会话不再混入桌面会话历史**：会话历史列表只保留 desktop 来源（`isDesktopSessionSource`）——IM 群会话走「应答」与打开成 Chat Tab，不占历史列表。

- **搭子页空库无编辑器**：persona/read 在空库时返回空数组，导致新装机「出生无路」——现在永远返回四个灵魂文件（没内容的给空串）。

- **Novo 预告泄漏内部节律**：定时预告未过滤系统任务，空任务列表时宠物每小时只会念叨「蒸馏弧」——可见的应该是信息，不是记忆机器的内部节律。

- **记忆检索 CLI 输出**：人类可读模式只打印成功不打印结果（agent 是主要读者）。

- **sqlite-runtime 进安装包**：记忆库引擎（better-sqlite3，内置 Node ABI）加入打包资源与构建脚本——修复老包升级后记忆库不可用。



---



## [0.2.36] - 2026-07-31



> 本周期完成「工作生命宪章」学习循环的机制闭环，并做了产品级简化：全产品只剩一个“事”的概念——任务（定时是任务的属性），旧的独立定时任务（Cron）概念被彻底移除；设置页导航从 11 项精简到 8 项；信任账本、主动记忆、沉淀提议、失败自动接管四个新机制上线；记忆库落地（记忆从格式变成机制）；桌面宠物 Novo 出生。

### Added

- **Novo 桌面宠物（像素水獭）**：常驻桌面右下角，呼吸/眨眼=活着；干活帧+光晕=任务执行中；红点=有事等你处理；气泡=交付验收（可直接验收）/定时预告/想起事（附来源）/修复报喜；蔫了=你离开较久。按住拖动换位，右击回主窗，拖文件给它进当前会话；每条气泡都能推开；托盘菜单可显隐，拖动位置记忆。所有状态来自真实后端，不撒娇、不没话找话。
- **记忆库**：`~/.zhishi/memory/entries.jsonl`——记忆条目带来源、情感重量、有效期、触碰与有用度；常用的上浮、久不用的下沉、过期自动清理；挤出的条目进 archive（遗忘是压缩，不是删除）。
- **想法流**：Launcher 输入框上方浮出「它想起的」（上次在哪栽过、临近的期限、改过版的流程，每条附来源）——点「聊聊」是接住（它以后多提），点「划走」是推开（它以后少提）。
- **沉淀提议（回溯式沉淀入口）**：成功完成的回合里用过多次应用操作时，对话顶部会轻量提议「这个以后还会做吗？存成 skill？」——同一会话只提一次，只是提议，确认后才沉淀。
- **失败自动顺接（SOP 续跑）**：自动化回放失败且该步骤允许 AI 接管时，自动带着 skill 知识完成剩余步骤；完成后把新踩的坑整理成「已知坑」回写建议，经你确认后写入。全程可在会话记录中审计。
- **信任账本**：被验证的完成累计信任分，返工/否决扣分；跨过阈值时建议升级（或下调）默认权限模式——以「搭子的想法」出现在交付现场，也可在设置页查看完整账本；只是建议，采纳与否由你决定；账本透明、可重置。
- **交付现场验收**：任务做完（verifying）时，执行现场（会话或 Novo 气泡）直接验收，不用跳任务中心。
- **「接着上次继续」**：打开有历史的会话，顶部一条小胶囊：“接着上次继续 · 上次活跃 X 前”。
- **Launcher 单输入框**：移除「对话/想法」模式开关——一个输入框，想记想法点左侧 💡 即可。
- **任务中心想法↔任务互链**：想法卡显示「已派发 → 任务名」，任务详情显示「来自想法」。

### Changed

- **蒸馏弧（记忆蒸馏）**：改为全局不可见的内置系统任务，每小时运行（原为每天一次且按工作区分开）；关机错过会在恢复后自动补跑；蒸馏输入覆盖全部工作区的工作史。
- **定时任务统一为「任务 + schedule」**：全产品只有一个“事”的概念。创建定时工作 = 创建任务时设定执行方式（间隔 / cron 表达式 / 到点一次）；输入框的旧「定时」按钮及其弹窗、状态条、卡片全部移除。
- **设置页导航 11 → 8**：技能 / 插件 / 工具扩展合并为「能力」分区（内部三个子页）；「我的工单」并入「关于与反馈」；旧分区链接自动映射。
- **`zhishi` CLI**：移除 `zhishi cron *` 命令组，定时管理统一走 `zhishi task`（支持 `--executionMode` / `--intervalMinutes` / `--cronExpression` / `--dispatchAt`）。
- **自动化面板**：「开始录制」降级为次级入口；卡片改为成长叙事（替你跑过 N 次 / 它自己修好了 X 次）。
- 对话菜单中的 SessionID 行仅在开发者模式显示；查询导航仅在长对话（>20 轮）出现。

### Removed

- 旧独立定时任务（CronTask）概念及其全部界面、CLI、Admin API、管理端点与遗留迁移代码（产品未上线，无迁移负担）；调度引擎已换主为以任务为键（行为不变，执行历史归档于 `~/.zhishi/task_runs/`）。
- 标题栏「需求单」按钮（反馈入口保留在 设置 > 关于与反馈）。

---



## [0.2.32] - 2026-06-09



> 本版新增实时 Context 用量指示器 —— 对话时随时看到当前占用了多少上下文窗口，内置模型可一键智能压缩，关闭会话重开即恢复显示。另有 `/loop` 一步开启循环任务、聊天里的文件路径（含反引号内的绝对路径）可点可复制、模型供应商新增小米 MiMo 并刷新各家预置模型；并修复了会话恢复偶尔丢失最新消息、个别旧会话打开报错，以及一批 Windows 兼容性问题。


github.com/J0hnFFFF/ZhiShigithub.com/J0hnFFFF/ZhiShigithub.com/J0hnFFFF/ZhiShi
### Addedgithub.com/J0hnFFFF/ZhiShi



- **实时 Context 用量指示器 + 智能压缩**：对话框模型选择器左侧新增一个环形指示器，随时显示当前对话占用了多少上下文窗口，悬停查看详情；内置模型可一键「智能压缩」精简上下文（第三方 Runtime 不显示压缩入口）。关闭会话后再打开，会立即恢复显示上一轮结束时的真实占用。

- **`/loop` 一步开启循环任务**：在输入框输入 `/loop` 即可直接打开「无限循环」模式的定时任务面板（默认已勾选「允许 AI 自主结束任务」），不必再手动切换两个选项。同时应用内置命令在斜杠菜单中优先于自定义技能 / 命令展示。

- **聊天中的文件路径可点、可复制**：AI 回复里写在反引号代码块中的绝对路径现在也能点击打开（此前仅相对路径可点）；文件路径的右键菜单新增「复制」。

- **新增小米 MiMo 模型供应商**：预置供应商列表加入「小github.com/J0hnFFFF/ZhiShiken Plan（订阅）」两个入口。

- **可设置 Claude 会话本地保留天数**：设置 →「关于」新增「Claude 会话保留天数」（默认 365 天），延长本地对话记录的保留时间，避免较早的会话因到期被自动清理而无法恢复历史。

- **刷新各家预置模型列表**：按 2026 年 6 月官方文档校正了多家供应商的模型清单，修正了部分会调用失败的模型 ID，并新增了一批新旗舰模型。



### Fixed



- **会话恢复更可靠**：修复了恢复会话时偶尔只显示到较早历史、最新github.com/J0hnFFFF/ZhiShi别情况下打开较早或被中断过的会话会整窗口报「界面渲染出错」的问题；应用重启后恢复的标签页也更稳定。

- **Windows 兼容性修复**：修复了 Windows 上旧版定时任务升级时「找不到工作区」、任务卡片缺工作区名 / 图标、最近会话列表空白、工作区筛选全部显示「已失效」等一系列因路径格式不一致导致的问题（[#320](https://github.com/hAcKlyc/ZhiShi/issues/320)）；修复了升级后用户技能意外消失（[#321](https://github.com/hAcKlyc/ZhiShi/issues/321)）；以及分栏打开网页预览时偶发的显示异常（[#322](https://github.com/hAcKlyc/ZhiShi/issues/322)）。

- **能力面板重复分隔线**：当前会话未启用任何能力时，面板顶部不再出现两条叠加的分隔线（[#314](https://github.com/hAcKlyc/ZhiShi/issues/314)）。



---


github.com/J0hnFFFF/ZhiShi
## [0.2.31] - 2026-06-07



> 本版聚焦性能与流畅度：点开会话即时进入聊天界面，不再有约一秒的整窗口冻结；应用首次启动与新建标签页也明显更快。会话恢复变得更克制 —— 你主动退出后干净启动，只有崩溃或「重启更新」后才提示恢复上次对话。另有 Windows 兼容性修复、工作区文件树不再闪烁，以及默认工作区开箱即用的主动 Agent 能力。
github.com/J0hnFFFF/ZhiShi

github.com/J0hnFFFF/ZhiShi
### Addedgithub.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi


- **退出原因感知的会话恢复**（[#309](https://github.com/hAcKlyc/ZhiShi/issues/309)）：启动不再无差别强制恢复上次的所有标签页。你主动退出（⌘Q / Dock / 托盘）时，下次是干净启动，不再被上次的会话打扰；只有当上次是崩溃或「重启更新」时，才在标题栏显示一个可点可叉的「恢复上次对话」入口，由你决定是否恢复。

- **默认工作区开箱即用的主动 Agent 能力**：默认的 Novo 工作区（以及从模板库新建的 Novo 工作区）现在默认开启「主动 Agent 模式」，内置心跳与记忆更新 —— 新用户第一次打开即是一个完整的 Agent 工作区，无需手动开启（不会自动创建任何 IM 渠道）。

- **会话历史新增「更多」菜单与「在新标签页打开」**：工作区历史里的会话行不再堆叠一排悬停按钮 —— 高频的「在新标签页打开」直接可见，收藏 / 导出 / 统计 / 删除收进每行的「更多」(⋯) 菜单，列表更清爽。

- **聊天中右键路径可「在文件目录中展示」**：在聊天里右键一个文件路径，可直接在系统文件管理器中定位到该文件。

- **工作区搜索结果导航优化**：搜索工作区文件后，点击结果跳转与高亮定位更顺手。



### Fixed

github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
- **点开会话即时进入，不再卡顿**：从启动页点开会话、或新建会话时，聊天界面即时呈现，不再出现约一秒的整窗口冻结（打开较早的历史会话同样即时）。
github.com/J0hnFFFF/ZhiShi
- **应用启动与新建标签页更快**：精简了首屏加载体积、改为按需加载各页面，首次启动和新建标签页明显更快。

- **工作区文件树不再闪烁**：在有文件持续写入（AI / 开发服务 / git 等）时，文件树不再频繁闪烁；滚动到底部时顶部面包屑也不再抖动。

- **Windows 兼容性修复**：修复了 Windows 上 AI 生成图片不显示、部分图表 widget 空白、滚动条占用布局导致错位、分栏预览过渡撕裂等问题。

- **心跳间隔「自定义」输入修复**（[#310](https://github.com/hAcKlyc/ZhiShi/issues/310)）：自定义心跳间隔时可以正常输入数字，不再被中途清空或误触成预设值。

- **生成的音频卡片重新设计为播放器**：AI 生成的语音以更完整的播放器卡片在对话流中内联呈现，支持暂停 / 继续与进度查看。


github.com/J0hnFFFF/ZhiShi
---github.com/J0hnFFFF/ZhiShi



## [0.2.30] - 2026-06-05



> 本版聚焦会话的可读性与生成内容的呈现：对话会自动获得一个便于日后检索的标题；AI 生成的语音 / 图片直接作为聊天附件呈现，可播放、可查看；第三方供应商验证失败时也会告诉你真实原因，而不是笼统的「验证超时」。另修复了新建标签页短暂黄屏、点「停止」误弹错误、标签内模型 / 权限切换丢失等体验问题。



### Added



- **对话自动生成标题**（[#296](https://github.com/hAcKlyc/ZhiShi/issues/296)）：对话进行到第 2 轮后，会自动生成一个便于日后在会话列表里一眼认出的标题（尽量保留项目名、编号、文件名等独特锚点）。改由后端统一生成，因此 Chat、IM 机器人、定时任务、后台任务的会话都能拿到标题；此前只有打开着的聊天标签会生成，关闭或刷新后就丢了。
github.com/J0hnFFFF/ZhiShi
- **生成的语音 / 图片直接成为聊天附件**：用语音合成（edgegithub.com/J0hnFFFF/ZhiShi的图片，现在直接作为聊天附件呈现 —— 音频可内联播放、图片可查看，不再只是一行文件路径文字。Codex 等外部 Runtime 的官方产图工具也走同一套呈现管道。



### Fixed



- **供应商验证失败显示真实原因**：第三方供应商的 API Key 验证失败时，不再一律提示「验证超时，请检查网络连接」。现在会区分并显示真实原因 —— 模型不存在、余额不足 / 欠费、Key 受限、Base URL 错误、或供应商返回的真实 HTTP 状态，并附「详情」按钮便于排查。

- **删除 API Key 时不再刷屏报错**（[#306](https://github.com/hAcKlyc/ZhiShi/issues/306)）：退格或清空 API Key 输入框时，不再每删一个字符就触发一次验证、堆叠出一串「Key 无效」提示。只有粘贴、正向输入、或替换成另一个 Key 才会触发验证。

- **新建标签页不再短暂黄屏**：新建标签页现在即时显示内容，不再出现 1–2 秒的全屏空白（俗称「黄屏」）。

- **点「停止」不再弹出内部诊断错误**（[#307](https://github.com/hAcKlyc/ZhiShi/issues/307)）：手动中止 AI 回合时，不再把内部诊断信息当成报错横幅弹出（桌面、IM 转发、外部 Runtime 三处一致）。

- **标签内切换模型 / 权限模式后不再丢失**（[#305](https://github.com/hAcKlyc/ZhiShi/issues/305)）：在某个标签内临时切换的模型或权限模式，关闭标签再重新打开后能正确保留。

- **仅修改 MCP 环境变量也即时生效**（[#303](https://github.com/hAcKlyc/ZhiShi/issues/303)）：只改某个 MCP 工具的环境变量（没有增删工具）时，改动现在会即时同步到当前正在对话的 Chat，无需重启会话。

- **@ 提及文件搜索布局优化**：输入 `@` 提及文件时，搜索结果的排版更清晰易读。

- **Windows 便携版可正常启动**：修正了 Windows 便携版（portable）可执行文件的命名，便携包不再因此无法启动。

github.com/J0hnFFFF/ZhiShi

---



## [0.2.29] - 2026-06-04



> 本版聚焦输入与配置体验：聊天发送键可自定义并在所有对话输入框统github.com/J0hnFFFF/ZhiShi静默重置、Agent 渠道配置异常导致自启失败等问题；外部 Runtime（Codex / Claude Code / Gemini）的记忆更新与子 agent 富媒体产物也更完善。

github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
### Added


github.com/J0hnFFFF/ZhiShi
- **聊天发送键可自定义**：新增「快捷键」设置区，消息发送键可在「Enter 发送」与「⌘/Ctrl + Enter 发送」之间切换，并在主对话框、AI 小助理、问题反馈三处统一生效。沿用旧习惯的用户默认仍是 Enter 发送，升级后无感知变化。

- **文件工具卡片路径可点击**：Write / Edit / Read 等工具卡片中的文件路径，现在和 AI 正文里的路径一样可点击 —— 预览、引用、打开、打开所在文件夹（路径不存在或非聊天场景时退化为普通显示）。



### Fixed



- **切换会话不再静默重置模型 / Provider**（[#300](https://github.com/hAcKlyc/ZhiShi/issues/300)）：此前切回一个绑定了不可用 Provider（缺 API Key / 已禁用）的会话时，会静默回退到第一个可用 Provider 并把模型覆盖成它的默认模型，导致下一条消息被计费到错误的 Provider（402）。现在会保留你 pin 的合法模型；Provider 不可用时拦截发送并明确提示，而不是悄悄切走、错误计费。

- **Agent 渠道配置更健壮**（[#301](https://github.com/hAcKlyc/ZhiShi/issues/301)）：修复了 Agent 的 Provider / MCP 配置在某些情况下被存成对象（而非字符串化 JSON），导致渠道启动报 `invalid type: map`、甚至开机时全部 Agent 自启失败的问题。现在加载时自动归一化，且单个损坏的 Agent 不再拖垮其它 Agent 的自启。

- **外部 Runtime 记忆更新修复**：使用 Codex / Claude Code / Gemini 外部 Runtime 的会话，定时记忆更新此前会静默空转（0 轮、假成功，留下孤儿气泡）。现在正确走对应 Runtime 执行，并以真实回合成功为准。

- **中文输入法误发修复**（[#123](https://github.com/hAcKlyc/ZhiShi/issues/123)）：AI 小助理与问题反馈输入框，在用中文 / 日文输入法选词时按回车不再误发送。

- **嵌套子 agent 图片产物显示修复**：使用 Codex 外部 Runtime 时，子 agent 生成的图片等富媒体产物此前会被丢弃、只显示一行文字；现在能像主流程一样正确渲染图库。

- **响应超时后自动恢复**：AI 回合因长时间无响应被中止后，现在会自动续上继续执行，不再卡住、需要手动重发。



---



## [0.2.28] - 2026-06-03


github.com/J0hnFFFF/ZhiShi
> 本版聚焦安全与稳定性：Plan（规划）模式现在真正强制只读，杜绝第三方模型在规划阶段误执行写操作或命令；「重启更新」后的标签页恢复也更可靠。



### Fixed



- **Plan（规划）模式现在真正强制只读**（[#295](https://github.com/hAcKlyc/ZhiShi/issues/295)）：此前在 Plan 模式下，部分第三方模型仍可能不经审批就直接执行写文件、运行命令等有副作用的操作，存在误操作风险。现在这类操作会被硬性拦截 —— Plan 模式下 AI 只能做只读调研与规划，必须经你审批退出 Plan 模式后才能执行写操作（内置读取、搜索与「向用户提问 / 提交方案」不受影响）。

- **「重启更新」后标签页恢复更可靠**（[#232](https://github.com/hAcKlyc/ZhiShi/issues/232) 加固）：标签恢复此前只写 localStorage，而 WebView 把 localStorage 落盘是异步的——点「重启更新」时进程被立即强制退出（Windows 走 NSIS `exit(0)`、macOS 走 `relaunch()`），最后一次写入可能还没落盘就丢了，导致重启后标签没恢复。现在在退出前额外把标签快照 fsync 落盘到 `~/.zhishi/open-tabs.json`（复用 config.json 的原子写），重启时若 localStorage 读到空就从这个兜底快照恢复，用完即删。



---



## [0.2.27] - 2026-06-02



> 本版聚焦外部 Runtime（尤其 Codex）的多 agent 体验与超长会话稳定性：Codex 子 agegithub.com/J0hnFFFF/ZhiShi；外部 Runtime 支持回合中途排队消息；修复了包含大量工具输出的超长会话重开后内容截断的问题；生成式 UI 图表内置、更稳定。



### Added



- **Codex 子 agent 工具调用折叠展示**：使用 Codex 外部 Runtime 且主 agent 派生子 agent 并行干活时，子 agent 的工具调用现在折叠在对应的子 agent 卡片内、可展开查看，不再平铺混在主对话流里 —— 与内置 Runtime 的 Task 卡片体验一致。

- **生成式 UI 图表开箱即用**：图表类 Widget 现在内置 Chart.js 并在沙箱内联注入，不再依赖外部 CDN —— 解决了 Windows 上图表 Widget 偶发空白的问题（沙箱 CSP 在 Chromium/WebView2 下会继承父页限制，拦掉外部脚本）；同时放开 Google Fonts，Widget 可使用更丰富的字体。Widget 脚本执行失败时会显式提示，不再静默空白。
github.com/J0hnFFFF/ZhiShi
- **外部 Runtime 支持回合中途排队消息**：使用 Claude github.com/J0hnFFFF/ZhiShiRuntime 时，AI 回合进行中输入的消息会排队，回合结束后自动按序发送，行为与内置 Runtime 对齐。
github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
### Fixedgithub.com/J0hnFFFF/ZhiShi



- **超长会话恢复后内容截断**：包含大量工具输出的超长会话（尤其 Codex 子 agent 批量产出的回合）重新打开时，历史不再卡在中间某条消息、后续内容不显示；现在会完整加载，个别超大的单条消息折叠为预览，完整内容仍保存在本地会话文件。

- **HTML 预览窗口定位异常**（[#290](https://github.com/hAcKlyc/ZhiShi/issues/290)）：点击文件名预览 HTML 时，内嵌浏览器有时以 0 宽度创建、悬浮覆盖在聊天区域上方而非显示在右侧浏览器面板。根因是右侧分栏容器在聊天区 300ms 宽度过渡动画期间宽度仍为 0，创建时读到的尺寸是 0。现已改为等容器完成布局后再创建 webview，并在前后端两侧都拦截退化尺寸。

- **强制发送会浮现在途排队消息**（[#289](https://github.com/hAcKlyc/ZhiShi/issues/289)）：对排队消息点「立即发送」时，正在处理中的那条消息会正确浮现为对话气泡（而非被丢弃），与「停止」语义区分开。

- **多选问答回答丢失**：升级 SDK 0.3.158 后，内置「向用户提问」工具改为按问题文本回填答案，旧的按序号回填会让模型收到「用户未作答」。现已改为按问题文本作答案键。

- **思考块在流式期间不再抖动**：AI 回复流式输出时，思考块不再自动展开 / 折叠；展开某个工具执行行后也会保持展开，不会因折叠卸载而丢失已加载内容。

- **OpenClaw 渠道状态按渠道隔离**：多个 IM 渠道使用 OpenClaw 插件时，各自的本地登录状态相互隔离，不再串到同一个 `~/.openclaw` 实例。

- **工作区文件树显示构建目录**：文件树现在会显示 `node_modules` / `dist` 等构建产物目录（懒加载、有上限，不影响性能）。

- **清理 Windows 残留更新临时目录**：自动更新后会清理历史版本遗留的更新临时目录，避免磁盘占用累积。

github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
### Developergithub.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
- **Eager Fork（默认开启）**：会话分叉改为创建独立github.com/J0hnFFFF/ZhiShi分叉后作为普通会话恢复，规避旧 `forkFrom` 状态机与 fork-at-tail 退化；可在 设置 → 关于 的开发者开关中关闭。Rewind 截断在冷重载后也能持久生效。
github.com/J0hnFFFF/ZhiShi


---



## [0.2.26] - 2026-05-31
github.com/J0hnFFFF/ZhiShi


> 本版聚焦第三方模型体验：修复了 OpenAI 兼容协议供应商「使用统计一直为 0」的问题，新增 Claude Opus 4.8，并让第三方模型的上下文长度识别更准确（不再被一刀切按 200K 处理）。



### Added

github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
- **新增 Claude Opus 4.8**：模型列表新增 Opus 4.8，默认 Opus 同步升级到 4.8（订阅 / API 共用）。

- **第三方模型上下文长度自动识别更准**：接入社区模型库数据后，那些接口本身不返回上下文窗口大小的第三方模型也能被正确识别，长上下文不再被错误地按 200K 截断。（可在 设置 → 开发者 中关闭自动更新）



### Fixed



- **OpenAI 协议供应商的 token 使用统计**（[#277](https://github.com/hAcKlyc/ZhiShi/issues/277)）：使用 OpenAI 兼容协议的第三方供应商（如 APIFree）时，使用统计不再一直显示 0，输入 / 输出 token 能正确统计。

github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
---


github.com/J0hnFFFF/ZhiShi
## [0.2.25] - 2026-05-30github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi

> 本版聚焦「关掉再回来不丢上下文」：重启 / 更新后自动恢复之前打开的会话标签github.com/J0hnFFFF/ZhiShi直达；同时新增后台子任务的权限策略，并加固了定时任务与 IM 渠道的自动恢复。



### Added



- **重启后自动恢复会话标签**（[#232](https://github.com/hAcKlyc/ZhiShi/issues/232)）：重启或更新应用后，之前打开的聊天标签会自动恢复，不用再一个个重新打开。

- **思考过程与回复支持导出**：聊天中的 AI 思考块和单条回复现在可以单独复制或导出为 Markdown 文件。

- **历史对话支持按 ID 跳转**（[#260](https://github.com/hAcKlyc/ZhiShi/issues/260)）：在历史对话搜索框粘贴会话 ID，即可直接定位到对应会话。

- **后台智能体权限策略**（[#264](https:/github.com/J0hnFFFF/ZhiShii/issues/264)）：新增后台运行子任务的工具权限策略，可选择继承当前会话的授权或完全自主执行，后台任务不再因无人放行而被静默拒绝。



### Fixed
github.com/J0hnFFFF/ZhiShi
github.com/J0hnFFFF/ZhiShi

- **设置页显示真实仓库地址**（[#256](https://github.com/hAcKlyc/ZhiShi/issues/256)）：关于页脚的 GitHub 链接现在指向真实的项目仓库。

- **会话标题显示更干净**：标题截断前会先剥离系统包装文本，显示更贴近真实内容。

- **修复输入法重复输入**：在带文件引用的输入框中使用中文输入法，不再产生重复字符。

- **定时任务与渠道恢复更稳定**：加固了定时任务和 IM Agent 渠道的自动恢复逻辑，异常后能更可靠地自行拉起。



---



## [0.2.24] - 2026-05-28



> 本版聚焦「配置可诊断、交接不串线、长上下文不误杀」：设置页能直接检查 Provider 与代理连通性，Agent Channel / IM 会话交接更稳定，Codex Runtime 在超长上下文下不再容易被过早中止；同时补齐生成式 UI 回复、任务预览和更新记录入口等体验细节。



### Added



- **Provider / 代理连通性诊断**：在设置里验证模型供应商前，会先检查目标地址是否可达；代理开启后也会自动显示连通性结果。网络不可达时，错误提示可直接跳到代理配置区域，本地 Ollama / LM Studio 等地址不会再被系统代理干扰。

- **设置页更新记录入口**：关于区域新增 GitHub / Release 入口，检查更新旁也能直接查看历史版本说明。



### Fixed



- **Agent Channel / IM 会话交接不再串到旧会话**：把桌面对话交接到 IM 频道、频道间切换或复用已有频道时，会正确更新目标会话绑定并清理旧监听，避免回复继续流向之前的 session。

- **Codex Runtime 超长上下文不再容易被误判超时**：长对话或大上下文首轮发送时，会按上下文规模放宽响应 watchdog，减少大模型仍在处理却被 10 分钟计时器中止的情况。

- **已完成的生成式 UI 回复会正常渲染**：AI 回复结束后，生成式 UI / widget 不再因为流式状态判断错误而保持空白。

- **任务消息不再污染搜索与历史预览**：Chat 顶部用户提问导航和会话预览会过滤任务通知、本地命令输出等系统注入内容，显示更贴近真实用户输入。

- **Agent 状态刷新更稳**：设置 / Chat 中的 Agent 状态刷新不会再被较慢的旧请求覆盖成过期结果。



---



## [0.2.23] - 2026-05-27



> 本版是历史对话热修：修复 0.2.22 引入的「点击历史对话却打开到另一个会话」问题，并统一历史列表、全部面板和 Chat 顶部的会话标题显示策略。



### Fixed



- **点击历史对话现在会稳定打开被点击的那一条**（[#255](https://github.com/hAcKlyc/ZhiShi/issues/255)）：历史切换时不再被上一条会话遗留的运行状态拦住，界面、Sidecar 和消息历史会一起切到目标会话。

- **历史对话标题显示口径统一**：右上历史下拉、启动页 / 全部历史面板、打开后的 Chat 顶部现在使用同一套规则：优先显示会话标题，标题为空时 fallback 到最后一条真实用户消息；Codex / Claude Code 等外部 Runtime 不再把 AI 回复片段当作历史列表标题。



---



## [0.2.22] - 2026-05-26



> 本版继续收紧外部 Runtime 和长对话体验：Codex Runtime 的工具/权限/协议适配更稳，聊天列表在隐藏窗口后不再容易错位，AI 回复尾部淡出、用户消息气泡、Markdown 文件链接和 SessionID 复制这些高频细节也做了补齐。另外修复了 ZhiShi 自己的 npm 安装隔离变量泄漏到用户 shell、触发 nvm 警告的问题。



### Added



- **Markdown 里的工作区文件链接可直接预览**：AI 回复中出现当前工作区内的文件路径链接时，点击会在 ZhiShi 的文件预览 / 分屏预览中打开，支持 `:42` / `#L42` 这类行号定位；不可预览的文件会交给系统默认应用打开，网页链接仍按原来的浏览器逻辑处理。

- **对话菜单可复制 SessionID**：会话右上角菜单顶部现在显示当前 SessionID，并提供一键复制，方便在 issue、排查日志或跨会话协作时准确引用。



### Fixed



- **Codex Runtime 协议适配更完整**：修复 Codex app-server 协议下权限响应、工具结果、会话恢复、运行时配置同步等多条路径的兼容问题，减少切到 Codex 后出现工具结果丢失、权限模式回退或会话恢复异常的情况。

- **Chat 长会话切到后台再回来不再容易错位**：Tab / 窗口不可见时暂停把流式增长持续喂给虚拟列表，回到前台后再恢复，避免长对话在后台期间出现空白、错位或滚动位置异常。

- **AI 回复尾部淡出不再残留**：文本块结束但后续工具 / 思考还在跑时，最后几个字不再一直保持流式淡出效果。

- **用户消息气泡 padding 更一致**：短消息、长消息和多行消息的内边距统一，减少文本贴边或气泡视觉不平衡。

- **IM / OpenClaw Bridge 派发更稳**：修复部分 IM fallback、history 渲染和 Bridge pending dispatch 失败路径，避免非 @ 群消息或插件回调失败时把渠道卡到长时间等待。

- **Agent Channel 会话交接更可靠**：桌面会话交接到 IM 频道、频道间切换或新建频道会话后，不再容易把回复路由到旧会话或旧频道。

- **TodoWrite 待办状态显示跟随实际结果**：TodoWrite 完成后，工具卡片、紧凑标签和 Agent 状态面板会显示最新待办状态，不再停留在调用输入里的旧进度。

- **nvm 用户不再看到 ZhiShi 注入的 npm prefix 警告**（[#247](https://github.com/hAcKlyc/ZhiShi/issues/247)）：ZhiShi 不再把 `npm_config_prefix=~/.zhishi/npm-global` 泄漏到整个 AI shell 环境；需要安装 CLI 时改为命令级隔离安装，既不污染用户 nvm 环境，也保留 AI 自装工具的可用性。

- **Task / AskUserQuestion 输入展示细节修复**：选择题和相关输入区域的布局、滚动同步在 resize 后更稳定，减少内容错位。



---



## [0.2.21] - 2026-05-24



> 本版是一轮稳定性与社区 bug 修复：重点修了 Windows 上对话进行中频繁掉线、历史记录切换后界面卡死空白、新建 Tab 首条消息权限模式不对、改了 Agent 默认 Provider 后快捷启动栏仍走旧 Provider、本地插件装不上等社区报告的问题，并关闭了一个 macOS 路径安全黑名单缺口。



### Fixed



- **Windows 对话进行中频繁掉线、全局 Sidecar 反复重启**（[#236](https://github.com/hAcKlyc/ZhiShi/issues/236)）：全局 Sidecar 的健康检查原本单次探测失败（进程其实还活着，只是被 Defender 扫描 / 瞬时高负载卡了一下）就重启，连带所有 Tab 一起掉线。现在要求连续两次探测失败才重启，进程真死仍立即重启，并在日志里标注存活状态便于排查。（注：日志里的 `SSE stream error / 10054` 是进程被回收的结果，不是原因。）

- **历史记录切换后界面卡死 / 空白**（[#235](https://github.com/hAcKlyc/ZhiShi/issues/235)）：网络抖动导致 SSE 连接一直连不上时，会话加载会无限等待、界面永久空白。现在加了超时兜底——超时后直接用 HTTP 加载会话内容让你先看到对话，SSE 恢复后继续流式。

- **新建 Tab 首条消息没按工作区权限模式发送**（[#244](https://github.com/hAcKlyc/ZhiShi/issues/244)）：新建 Tab 后立刻发的第一条消息会用默认的 `auto` 而不是工作区配置的权限（如 fullAgency），表现为「明明配了权限却说工具不可用」。现在首条消息也正确采用配置值。

- **改 Agent 默认 Provider 后快捷启动栏仍用旧 Provider**（[#234](https://github.com/hAcKlyc/ZhiShi/issues/234)）：在设置里把 Agent 默认 Provider 换掉后，快捷启动栏仍记着旧的，从启动栏开的新会话会走错 Provider 导致超时。现在启动栏会跟随 Agent 当前默认 Provider。

- **本地插件 `cc-plugin install file://` 报「目录已存在」却装不上**（[#239](https://github.com/hAcKlyc/ZhiShi/issues/239)）：当插件目录已经放在 `~/.zhishi/plugins/<名字>` 下、再用 `file://` 指向它安装时会 409 失败、且 `cc-plugin list` 看不到。现在能原地正确注册。

- **对话自动命名被 API 错误信息污染**（[#245](https://github.com/hAcKlyc/ZhiShi/issues/245)）：上游返回 4xx/5xx 时错误文本会被当成正常回复，导致会话被自动命名成「API Error: 400 …」。现在带错误的轮次不再参与自动起标题。

- **生成式 UI widget 在桌面端空白**：仅桌面端打开的生成式 UI widget 因导航守卫误拦内部 iframe 而显示空白，已修。

- **安全加固**：关闭 macOS 路径安全黑名单缺口——`/etc`、`/var` 在 macOS 上是指向 `/private/*` 的符号链接，其规范化形式 `/private/etc`、`/private/var` 此前能绕过黑名单，现已一并拦截；同时加固了工具下载图片时对内网 / loopback 地址（含 IPv6 映射形式）的 SSRF 防护。



---



## [0.2.20] - 2026-05-23



> 本版主打「富文档预览」——PDF、Word、Excel、PowerPoint 现在都能直接在应用内打开，不用切到外部软件；PDF 还能选中复制文字、触控板捏合缩放。另外修了一批任务可靠性问题：Mac 休眠 / App Nap 唤醒后长任务被误判超时而「突然自动中止」、关闭 Tab 会中断正在后台跑的任务、非 Claude 模型（Codex / Gemini）下生成的图表卡片空白等社区报告的问题。



### Added



- **富文档只读预览（PDF / Word / Excel / PowerPoint）**：在文件树或对话里点开 `.pdf` `.docx` `.xlsx` `.xls` `.pptx`，直接在右侧面板内预览，无需外部软件。PDF 支持选中复制文字、滚动翻页、缩放（`Ctrl/⌘+滚轮`、触控板捏合、右下角浮动按钮三种方式）；Excel 多工作表切换；超大文件（最大 50MB）与空文档都有对应提示。纯本地渲染、只读，文档内的外链资源不会向外发起网络请求。

- **文件树展开状态记忆**：展开的文件夹在关闭目录面板再打开后保持原样，按 Tab 各自独立。

- **流式输出更顺滑**：AI 回复改为逐字平滑吐出，长回复滚动跟随更自然。



### Fixed



- **长任务在系统休眠 / App Nap 后被「突然自动中止」**：响应超时计时器原本用墙钟计时，进程被系统挂起期间墙钟照走、醒来即被误判为「10 分钟无响应」而 kill。现在只统计进程实际活跃时间，挂起期间不计入；交互式 turn 等待你输入期间也不再误触发超时，并对其持有系统 wake-lock。

- **关闭 Tab 会中断正在后台跑的任务**：之前关掉聊天 Tab 会被当成「取消任务」，导致后台完成 / 定时任务 / IM 派发的 turn 被中断，飞书等渠道收到 `turn_failed`。现在任务生命周期与前端连接解耦，关 Tab 不再影响后台执行。

- **后台子任务通知丢失**（[#227](https://github.com/hAcKlyc/ZhiShi/issues/227)）：后台子 Agent 完成通知约 23% 静默丢失，且富文本摘要会被丢弃只剩一行。现已确保通知必达、摘要完整保留。

- **非 Claude 模型下图表卡片空白**（[#221](https://github.com/hAcKlyc/ZhiShi/issues/221)）：Codex / Gemini 等模型生成的图表卡片因脚本竞态与解析问题渲染空白；正文中含字面量 `<` 开标签的卡片也会被截断。均已修正。

- **切到 Codex runtime 模型名错配**（[#224](https://github.com/hAcKlyc/ZhiShi/issues/224)）：Codex 会话的快照会错存成 Claude 模型名，导致读取时模型不符。改为按 runtime 存取并在读侧纠正。

- **定时任务推送到 IM 缺少来源会话标识**（[#225](https://github.com/hAcKlyc/ZhiShi/issues/225)）：cron 结果投递到飞书等渠道时缺 Source session id 行，可能落错会话，已补全。

- **渠道停用未跨重启保持**（[#219](https://github.com/hAcKlyc/ZhiShi/issues/219)）：手动停用的 IM 渠道在应用重启后会自己复活。现在停用状态会持久化，重启后保持停用。

- **粘贴超长文本卡死输入框**（[#231](https://github.com/hAcKlyc/ZhiShi/issues/231)）：往聊天输入框粘贴超长文本会导致界面冻结，已修。

- **代理设置每敲一键就重连**（[#230](https://github.com/hAcKlyc/ZhiShi/issues/230)）：设置页编辑代理端口 / 主机时每个字符都触发重载，现改为编辑完成后再生效。

- **Windows 下 CLI 调用内置 Node 失败**（[#229](https://github.com/hAcKlyc/ZhiShi/issues/229)）：`zhishi.cmd` 拿到的内置 Node 路径带 `\\?\` 长路径前缀导致调用失败，已剥除。

- **Fork 过期会话无限重试**：源会话的 SDK session UUID 过期后 Fork 会无限重试，已修为优雅处理。

- **零碎体验**：右键「复制文件 / 文件夹路径」现在复制完整绝对路径而非工作区相对路径；工具卡片图标在 Windows 11 上错位已对齐；点击菜单 / 能力 / 输入区按钮时焦点不再被抢走（macOS 触控板 tap）；切换 Tab 更跟手。



---



## [0.2.19] - 2026-05-20



> 主修「长跑 cron 任务被系统休眠杀掉」这一类问题：cron 执行期间主动向系统申请「防 idle sleep」锁，三平台（macOS / Windows / Linux）全部支持；万一锁不住（用户合上盖子、Linux 无 systemd），AI 下次回到这个 session 时会自动续跑上次未完成的任务，不用手动 "继续"。另外修了 Chat Cmd+F 翻页被流式更新打断、SiliconFlow 上的 Kimi K2.5 模型一日挂死 43 次（[#216](https://github.com/hAcKlyc/ZhiShi/issues/216)）等社区报告的问题。



### Added



- **Cron 期间防止系统进入 idle sleep**：长跑 cron 任务（比如 `/issue-triage` 这种 6 小时一次的）以前会卡死在系统休眠后——TCP 流被中间设备 RST，SDK 没察觉，watchdog 10 分钟后才 kill 出空 output。现在 cron 执行期间自动持有一个系统级 wake-lock 断言（macOS `IOPMAssertion` / Windows `PowerCreateRequest` / Linux `systemd-inhibit`），整个任务期间机器不会自己睡过去。合盖、按电源键、用户主动 sleep 仍然挡不住——这是 OS 设计，没有应用能绕。

- **响应超时自动续跑**：watchdog 超时中止一个有实际产出的 turn 后，session 会被标记「待续跑」并落盘。你下次在这个 session 里发任何一条消息（Chat / IM / 任务派发都行），系统会先自动发一条英文 `<system-reminder>` 让 AI 基于已有上下文续跑上次未完成的工作，然后再处理你的新消息。同一个 session 一次中止只续一次，避免循环重试浪费 token；空 turn（一字未吐就超时）不触发续跑。



### Fixed



- **Chat Cmd+F 搜索翻页被流式更新打断**（[#214](https://github.com/hAcKlyc/ZhiShi/issues/214)）：消息流式刷新或父组件 re-render 时会触发一个 150ms 防抖的 reconcile，原本会无条件覆盖用户刚点的 next/prev 跳转位置，看起来像「卡在最后一个匹配」。现在 reconcile 检测到用户刚翻过页就保留用户的位置。

- **SiliconFlow 上的 Kimi K2.5 等模型挂死**（[#216](https://github.com/hAcKlyc/ZhiShi/issues/216)）：SiliconFlow 的 Anthropic 兼容层对这类模型返回非规范的 thinking block，SDK 抛 `Content block is not a text block` 直接挂死会话（报告者一天遇到 43 次）。预设改走它的 OpenAI 兼容层（`/v1`），reasoning_content / tool_calls 都标准，已有的 OpenAI Bridge 也显式适配 Kimi K2.5 的 reasoning_content。

- **Chat 输入框 Todo 卡片被发送队列遮住**：AgentStatusPanel 与 QueuedMessagesPanel 都在输入框正上方右对齐 z-20 渲染，发消息后排队卡会盖住 Todo。两者合并到同一行 flex 排布，不再抢 Z 层。

- **WeCom 群聊「全部消息」开关说明**：企微 AI Bot 平台 webhook 仅在 @ 机器人时下发事件，原生没有「未 @ 也响应所有群消息」的能力。设置页里禁用该渠道的「全部消息」开关并给出 tooltip 说明，避免用户误以为关掉就能跑。



---



## [0.2.18] - 2026-05-19



> 引入「Session 间异步消息」——AI 现在可以用一行 `zhishi session send` 让另一个 session 帮忙处理子任务，跑完自动把结果推回。Chat 顶部 Cmd+F 长会话搜索打通虚拟化，再也不会出现 "0 matches"。CLI 端 `task` 补齐缺口，从命令行就能搭起带 IM 推送的循环任务。配套修了一批 cron 历史会话、IM 渠道、Markdown 渲染上的细碎问题。



### Added



- **Session 间异步消息通道（Session Inbox）**：AI 通过 `zhishi session send <sid> -p "..."` 把 prompt 投递给另一个 session，target 处理完自动把回复推回 caller 的下一个 turn。Fire-and-forget 不阻塞，支持 `--no-reply` 单向投递（target 收到后不回包）。秘书 AI、并行调研、跨 workspace 协作场景的基础设施。

- **长会话 Cmd+F 搜索打通虚拟化**（[#209](https://github.com/hAcKlyc/ZhiShi/issues/209)）：之前 Chat 搜索只在已渲染的消息里扫，长会话往上的关键词显示 "0 matches"，要手动滚到那条才能搜到。现在直接扫消息数组，跳转时自动滚动定位并高亮命中位置，落点还有 pulse 提示。

- **`zhishi task` CLI 全 flag 支持**（[#205](https://github.com/hAcKlyc/ZhiShi/issues/205)）：`task create-direct` 现在能接 `--intervalMinutes / --cronExpression / --cronTimezone / --dispatchAt`，以及 `--notificationBotChannelId / --notificationBotThread / --notificationDesktop / --notificationEvents` 等 IM 推送字段，纯命令行就能搭起 recurring Task Center 任务。新增 `task update <id>`（与 `cron update` 能力对齐），可在创建后改 interval / cron / notification / prompt / 各 runtime 覆写；通知字段是客户端 merge，不会一改 `--notificationDesktop` 就把 botChannelId 一起抹掉。



### Fixed



- **`task remove` 与 `im --help` 命令补齐**（[#205](https://github.com/hAcKlyc/ZhiShi/issues/205)）：`task remove` 不再 404，是 `task delete` 的别名；`im --help` 不再返回硬编码的过期组列表，fallback 由真实 `HELP_TEXTS` 自动派生，并补上 `im / thought / widget / skill / diagnose` 五组 `--help` 文案。`task get` 在 recurring/scheduled/loop 任务上显式标出「IM 推送：未配置」，recurring 不带 interval 时直接 warning，避免静默走 60 分钟默认。

- **Cron `new_session` 历史会话不再被任务面板挡住**（[#206](https://github.com/hAcKlyc/ZhiShi/issues/206)）：`runMode: new_session` 模式下每次执行都换新 sessionId，从「任务详情 → 关联会话」打开的历史会话本就是只读的一次性记录，但之前还会显示 CronTask Overlay 把输入框挡住。现在 new_session 历史会话与普通会话一致；single_session（连续模式）行为不变。

- **WeCom 渠道凭据被静默覆盖**（[#207](https://github.com/hAcKlyc/ZhiShi/issues/207)）：通过 dualConfig 表单填的 botId / secret 在保存时会被空 customFields 覆盖，重开渠道发现凭据没了。现已修正保存逻辑。

- **OpenClaw 第三方插件适配**（[#208](https://github.com/hAcKlyc/ZhiShi/issues/208)）：openclaw-plugin-yuanbao 等第三方插件首次收消息时报 `Cannot read properties of undefined (reading 'debouncer')` 而崩溃。补全 channel-inbound / reply-pipeline 两个 shim 后正常路由。

- **Markdown 自动修正过于激进**：之前会把 `#210`（issue 引用）、`#topic`（tag）改成 h1，把 `0.2.18` `2026.5.18` `192.168.1.1` 改成 ordered list，把 `-50%` 改成 unordered list。现在只在明确是列表的场景（`1.item` → `1. item`、`-item` → `- item`）改写，其余依 CommonMark 原样渲染。

- **IM Bot Bridge 启动时序**（[#211](https://github.com/hAcKlyc/ZhiShi/issues/211)）：Bridge `/status` 在 spawn 后 ~13ms 第一次查询时会因 ECONNREFUSED 直接退出，导致渠道偶发起不来。现在连接失败按 retry 处理，仍在 15s 重试窗口内。



---



## [0.2.17] - 2026-05-17



> 支持安装 Claude 插件，一行链接装一个，带 skills、子 agent、工具、hook 一并到位。新增 Chat 顶部 Agent Status 悬浮条，让你随时看到当前任务的 Todo 进度和正在跑的子 Agent。供应商可拖拽排序与按需启用，让模型选择器和 fallback 链只显示你在用的。



### Added



- **Claude 插件支持**：设置页新增「插件」Tab，支持 `owner/repo`、GitHub 链接、`.zip` 直链、本地目录四种来源一键安装；插件自带的 skills、子 agent、MCP 工具、hook 由运行时自动接入。

- **批量装插件**：一个仓库里平铺多个插件时（如 `anthropics/claude-for-legal` 的 13 个法律插件），安装弹窗自动列出全部候选默认全选，逐个安装；失败的不影响其它继续装。

- **按工作区启用插件**：设置页的开关只决定「这个插件在工作区里是否能看到」；是否对当前工作区生效，在 Chat 输入框「工具 → 插件」子菜单或 Agent 设置面板「插件」一行勾选，两个入口同步。

- **Chat 顶部 Agent Status 悬浮面板**：实时汇总当前轮的 Todo 进度和正在跑的子 Agent，点击展开看详情；点子 Agent 卡片直接跳到对话里发起它的位置；全部完成后自动淡出。

- **供应商启用与排序**（[#201](https://github.com/hAcKlyc/ZhiShi/pull/201) by [@Wesegm](https://github.com/Wesegm)，社区贡献 🙏）：设置 → 供应商新增「启用和排序」对话框，可拖拽排序、按需开关。禁用的供应商从模型选择器、fallback 链、cron 路由、IM Bot 选择器全面隐藏，但 API Key 和配置保留，重新启用即恢复。

- **CLI `zhishi cc-plugin` 子命令**：`list / install / uninstall / enable / disable / show`，命令行管理 Claude 插件。



### Fixed



- **订阅登录识别**（[#203](https://github.com/hAcKlyc/ZhiShi/issues/203)，感谢 [@TimCheung-jx](https://github.com/TimCheung-jx) 反馈）：在 Claude Code CLI 上只跑过 `claude auth login`、OAuth token 仅存在系统 Keychain 的用户，之前会被误判成「未登录」导致订阅模型不可用。现在能正确识别。

- **Cron 任务的 `--model` 在外部 Runtime 生效**（[#204](https://github.com/hAcKlyc/ZhiShi/issues/204)，感谢 [@sundanian1991](https://github.com/sundanian1991) 反馈）：之前 `zhishi task create-direct --runtime codex --model X` 里的 `--model` 会被 Agent 默认模型覆盖，Codex 等模型名不同的 Runtime 会直接报 unknown model。现已修正优先级。



---



## [0.2.16] - 2026-05-16



> 全局快捷键 + 想法归档两个常用快捷动作；Codex Runtime 的「为什么不工作」终于看得见；订阅验证、IM 群消息、工作区文件树几条体验断点修齐。



### Added



- **全局快捷键唤起 ZhiShi**：默认 `⌘⇧M`（Windows / Linux: `Ctrl+Shift+M`），按一下前台、再按一下隐藏到托盘（Raycast 风格 toggle）。可在 设置 → 通用 → 启动设置 改键或关闭。当前 tab / 焦点保持不变——快捷键纯粹是窗口显隐切换，不抢焦点也不强切到 launcher。

- **Codex Runtime 自诊断面板 + 每 Agent 网络代理选择**（#194）：用 Codex Runtime 时如果遇到登录、MCP server、外部连接器（artifact-tool 等）问题，chat 顶栏会自动浮出一条诊断条让你直接看到「哪里挂了」，不用翻日志。每个 Agent 的「基础设置」也多了一项「网络代理」二选一：**ZhiShi 代理**（默认，与桌面端 设置 → 网络代理 一致）和 **跟随终端**（等同于在你电脑的终端里手动启动这个 CLI 时看到的环境变量）。解决一类典型问题：用户终端里能调到的外部连接器，ZhiShi 里因为代理不一致调不到。

- **想法可归档**：想法列表的「更多」菜单和批量操作栏都加了归档/取消归档。归档后从默认视图隐藏但全文搜索仍可命中（邮箱式语义）。在已归档分段里也能直接新建想法（会自动切回活跃视图）。Launcher 最近想法行 / 输入框 `#` picker 默认不展示已归档项。

- **链接右键菜单**：chat 消息 / AI 回复里的链接，右键弹自定义菜单「预览（内置浏览器）/ 拷贝链接 / 在系统浏览器中打开」——之前只能直接外部打开。「预览」在 split view 启用时会落到右侧浏览器面板。

- **CLI 新增 runtime 诊断子命令**：`zhishi runtime diagnose codex`（或 `zhishi diagnose runtime codex`），返回结构化 JSON 可直接贴 GitHub issue。



### Fixed



- **工作区文件树不再每次 AI 写文件后就收起**：展开了多层目录后，AI 跑工具 / 保存文件 / 文件 watcher 事件 / 120s 后台轮询任意一个动作都会让深层目录视觉上收回去——多层嵌套项目用户感受明显。现在 tab 生命周期里展开状态稳定。

- **第三方迁订阅用户的 Anthropic 订阅验证不再 403**（#199）：从 cc-switch / Claude Code Router 等第三方 CLI 工具迁过来的用户，`~/.claude/settings.json` 里残留的 `apiKeyHelper` 字段会让 SDK 拒绝走 OAuth → verify 报 403。verify 路径不再加载这个文件，与 chat session 行为一致，SDK 走 macOS Keychain 完成认证。

- **CLI 创建的定时任务能正确用工作区 provider 与模型**（#197）：`zhishi cron add` 创建的任务之前会忽略工作区 Agent 配的第三方 provider，回退到订阅 + Sonnet 默认模型，上游报 403。现在与桌面端 Chat 路径对齐，自动从 Agent 配置捕获 providerId + model；存量旧 cron 在执行时也会动态解析 provider env。

- **Codex Runtime 切换不再带走旧 runtime 的模型设置**（#194）：从 Gemini Agent 切到 Codex，新开 tab 之前会继续把 `gemini-3.1-pro-preview` 喂给 Codex，CLI 直接报 "model not supported"。Settings 面板 / Launcher / CLI `agent set runtime` 三条切换路径现在统一清理跨 runtime 不通用的字段；启动时还会自动扫描并修复旧版本残留的污染配置。

- **Codex 已登录用户不再误报"需要登录"**（#194）：诊断面板把 Codex 的产品级元标志当成了用户态信号，已登录的 ChatGPT 账号也会被判定"需要登录 Codex"。现在按真信号判断。

- **打开 Codex / Gemini 历史会话从 8-10 秒变成几乎瞬间**：以前切到 prewarm 过的同一 session 还要再等一遍 CLI 冷启动，纯白屏；现在同 session 切换立即返回。

- **Gemini Runtime 启动不再卡 30-40 秒**：之前打开 Gemini Tab 时两个并发的 `gemini --acp` 会互抢资源各自 timeout 30 秒，重试才能正常起来。修了并发协调 + stderr 管道阻塞，冷启动现在按预期完成。

- **企业微信群里 @ 机器人不再静默丢失**：之前每次 @ 都被识别成"非 mention"丢进 history buffer 不路由给 AI，机器人不回。同时群内消息现在能正确带 `[from: 发言人 时间]` 标签，AI 在群里能区分不同发言人。

- **主窗口右键打开链接不再劫持整个 App**：之前右键 chat 里的链接 → WKWebView 原生菜单选 "Open Link" → 整个 App 被替换成被点链接的页面，没有返回路径。现在外链统一走系统浏览器；恶意 `data:` URL 也无法替换主窗（潜在 XSS 风险一并堵了）。

- **macOS 顶栏红黄绿按钮垂直居中**：开源以来一直略偏下 4 像素的祖传错位顺手修了。



### Changed



- **从 GitHub 安装 Skill 的超时窗口拉宽到 5 分钟**（#193）：之前 10s / 60s 的三层超时在 CN 代理或慢网络下基本每次 install 都撞超时。



### Internal



- 新增 `RuntimeEnvPolicy` 共享校验入口、`shell.ts` 启动期抓取用户 shell 的 8 个 proxy 环境变量、Rust `apply_to_subprocess` 统一清除继承的 `ALL_PROXY`/`all_proxy`，为「跟随终端」模式提供基础设施。

- 工作区文件树新增 `treeMerge.ts` 模块（4 个纯函数 + 27 vitest 用例）：merge stale lazy children 作 fallback + frontier dirExpand 重抓 + 同路径死循环防护 + BFS 级联上限。

- 三视角 cross-review 流水线（Claude Code 代码质量 / Codex 对抗测试 / 架构合规）整合到合并前流程，本次发现 5 个 critical / warning 问题已全部修复。

- `tech_docs/multi_agent_runtime.md` / `proxy_config.md` / `cli_architecture.md` 同步 envPolicy + Codex 诊断 + CLI diagnose 子命令的契约文档。



---



## [0.2.15] - 2026-05-12



> 长对话回溯、长任务执行、Codex 工具图片三条常见路径的可靠性收紧；外部 Runtime、Windows 下的几条阻塞性问题一并处理。



### Added



- **Codex Runtime 现在能渲染工具返回的图片**：让 Codex 用 OpenAI 官方 `image_generation` 工具画图、调返回图片的 MCP 工具、走 dynamic tool 拿回图片等场景，之前在 Chat 里完全不显示。现在与 builtin runtime 行为一致，附件随会话历史持久化，reload 后仍可看。顺带把 webSearch / fileChange / plan / review mode 等几个长期被静默丢弃的 Codex 事件类型补齐。



### Fixed



- **长对话里的时间回溯真的能回溯了**（#189）：40+ 条消息的对话里中断 AI 后再 Retry / 回溯时，过去回溯失败会把整个 session 重建——UI 顶部少几条但 AI 把之前的对话**全部忘光**。Fork 出来后立即回溯也是同样：UI 截断生效，AI 仍按完整 source 内容回复。两条路径都已修，回溯后 AI 看到的就是用户在 UI 上看到的。

- **长任务不再被记忆维护打断**（#190）：写作 / 研究 / 长工具调用进行中时，自动记忆维护会插一条指令把 AI 切走、半路回一句 "MEMORY_UPDATE_OK"。现在会话进行中时自动记忆维护会跳过，等空闲后再补做；手动触发不受影响。

- **外部 Runtime 长 turn 不再误报"AI 调用失败：网络错误"**（#188）：Codex / Gemini 跑 2 分钟以上的 turn 时桌面端会假性报错——AI 还在干活，只是前端等不到。

- **Windows 上 Claude Code CLI runtime 不再丢上下文**：之前 Windows 切到 Claude Code CLI runtime 后，每条消息都开新 session 导致多轮对话失忆。

- **元宝等 OpenClaw 插件升级后启动不再报缺接口**（#187）：插件升级后频繁出现 "does not provide an export named X"、bridge 启动超时——这次从生成器层做结构性修复，未来同类升级不再触发同样的失败。

- **点开 user-level skill / command 的文件不再误报"文件预览失败"**：在工作区里点开 `.claude/skills/<skill>/SKILL.md` 等通过 junction 链接到 `~/.zhishi/skills` 的文件能正常预览。Windows 上尤其常见。

- **文件预览快速点击不再错位**：工作区面板里连点两个文件不再"看到的是先点的那个"，错误提示也不再双弹。

- **代码块行号不再被选中/复制**：跨多行框选代码时不再把左侧行号带上。



### Changed



- **想法输入框默认更高**：Task Center 的「想法」输入区默认高度由 2 行提升到 3 行，更适合写完整想法。



---



## [0.2.14] - 2026-05-11



> Session 当前由谁在驱动一目了然，对话能在桌面 ↔ 飞书/Telegram/微信之间无缝流转；顺手把通知系统、Plan 模式、IM 配置变更几条最痛的 papercut 都处理了。



### Added



- **顶栏会显示 session 当前绑定的 IM channel / 定时任务**：之前一个 session 是从飞书 channel 路由过来的，顶栏什么都没说，只能去历史抽屉里才能看出来。现在 session 标题后直接挂一个 `●飞书` / `●定时` 小标签，与历史抽屉风格一致。

- **新对话按钮在 channel-bound session 上会一起把绑定挪到新 session**：之前桌面端点 + 新对话只是清空桌面，飞书 channel 还停在老 session 上——等于"我以为换了对话，其实只换了一边"。现在等价于在 IM 里发 `/new`：channel 跟着到新 session，桌面顶栏的 `●飞书` 标签保持不动。

- **桌面 session 主动交接到 IM channel**：纯桌面 session 顶栏多了一个 `📤` 图标（与 channel 标签互斥，已绑定就消失）。点击弹窗列出当前工作区对应 Agent 的所有在线 channel，选中即把这条对话推过去——飞书/Telegram/钉钉 那边会收到一条「桌面端已将对话交接到此 channel」系统提示，IM 端用户接着聊就行；桌面端顶栏立即出现 channel 标签。继续在手机上工作的核心场景终于打通。

- **桌面 session 里的发言会镜像到绑定的 IM channel**：之前是单向的——IM 用户发什么桌面看得到，桌面发什么 IM 看不到，导致 IM 端用户视角丢一段对话。现在桌面用户消息以 `[From: 桌面端用户消息]` 前缀推到 IM，AI 回复正常推送（与直接对 bot 提问的流式格式一致）。镜像范围：用户文本 + 用户上传的 PNG/JPG + AI 文本回复块；不镜像工具调用、`canUseTool` 审批卡片、partial chunk（避免双端冲突 + 信息噪音）。

- **会话顶栏新增 ⋯ 菜单**：替代之前的条件式按钮，把 session 的 6 个常用操作（重命名 / 收藏 / 导出 md / 会话 Token 统计 / 上下文 Token 详情 / 绑定 Bot ▸ / 删除）聚合到一个稳定入口。"上下文 Token 详情" 直接以用户身份触发 `/context`，无需手动输入。

- **AI 出错后可一键重发**：错误 banner 上的「召唤小助理」换成「重新发送」按钮——直接回退并重新发送上一条用户消息，不需要重新打字。

- **Plan 模式可写修改意见**：AI 进入 plan 模式时，确认卡片下方多了一个文本框。留空提交是常规拒绝；填写反馈后提交则把意见送回 AI，AI 在同一回合内修订方案并重新出 plan，省去回到输入框重发的折腾。

- **OS 通知：跨平台体验完整化**：(a) 通知点击会唤起前台并切到对应 tab，三平台都生效——Windows 之前在企业环境下点了没反应的问题也修了；(b) 通知声音可在设置里关掉（默认开），三平台用各自的系统默认音；(c) 「启用通知」主开关现在真的生效——之前它是装饰性的，关掉之后通知照样响。升级后如果你之前在配置里把通知关了，会保留你的选择。

- **Agent 工作区 Runtime 变更时，IM bot 会自动迁到新会话**：之前在工作区把 Agent runtime 从 Claude Code CLI 切到 builtin（或反向）后，IM bot 还连在老 runtime 创建的 session 上——下次发消息要么没回应，要么报模型不存在。现在配置变更时会自动给 IM 推一条「Agent 工作区 Runtime 从「X」更新为「Y」，开始新会话（xxxxxxxx）」，新对话从干净的状态开始。老对话仍然完整保留在历史里，从桌面打开会按"它当时的 runtime + 配置"加载，跟其他历史会话表现一致。



### Fixed



- **AskUserQuestion / Plan 确认 / 权限请求弹窗不再 10 分钟后自动消失**：之前 AI 抛出选择题、计划确认或权限请求时，如果用户离开电脑超过 10 分钟回来，弹窗已经被静默清掉、AI 那边按"用户拒绝/未答"继续往下走——用户的体感是"刚才那个选择去哪了？"。Mac 睡眠唤醒时尤其明显，`setTimeout` 在唤醒瞬间就触发。修复后弹窗会一直停留直到用户回应（对齐 Claude Code CLI 行为）。

- **IM bot 绑定在 Agent 配置热更新时不再丢失**（issue #169 同类）：之前在工作区改 MCP / Skills 等设置触发 sidecar 重启时，bot ↔ chat 的绑定会被一并清掉，要么收到"Channel 没有最近活跃的对话"提示，要么得在 IM 里重新发条消息才把绑定建回来。现在绑定在 sidecar 重启时正确保留。

- **慢首次回合不再被错误标为 "AI 启动中"**：触发 `/context` 这类需要本地多轮内部计算的命令时（实测 40+ 秒），顶栏会一直停在 "AI 启动中（首次启动可能较慢）"，让人以为卡住了。现在用 SDK 自己的 ready 信号判断，启动期通常 3–5 秒就脱掉这个标签。

- **会话统计弹窗不再被工作区面板遮盖**：在右侧工作区打开的情况下点 ⋯ → 会话 Token 消耗统计，弹窗以前会被工作区面板覆盖。

- **Popover 外点击不再误关上层 ConfirmDialog**（issue #178）：之前在 Popover 内触发删除等需要二次确认的对话框，点确认按钮会被 Popover 当作"外部点击"误关，得用 Enter 才能确认。

- **元宝 Channel Plugin 2.13.x 能正常启动**（issue #180）：之前装上后 bridge 直接报 "Plugin did not register a channel"，无法进 IM 流。



### Internal



- 抽 `drainPendingInteractiveRequests` 统一 helper 处理四类 pending request 的 drain。

- Surface handover：`cmd_handover_session_to_channel` 重写 `peer_sessions[chat_key]` + 转移 `SidecarOwner::Agent` 所有权 + 通过 channel adapter 发送系统消息。镜像走新管理 API 端点 `/api/im/mirror`，Sidecar 在 desktop turn 的 user-message 持久化点 + AI text block-end 点 push。

- Runtime-change 编排：`cmd_update_agent_config` 检测 runtime 变更后调 `freeze_and_rotate_for_runtime_change`，对每个 peer_session 走"sidecar HTTP `/api/session/freeze` 优先 / 文件锁兜底"双写路径打 `OwnedSessionSnapshot`，再 mint 新 UUID 替换 `peer_sessions[*].session_id`。新增 `OwnedSessionSnapshot` 共享类型（TS Pick + Rust struct），sidecar 端点和 Rust 兜底走对称的 selective patch（只写存在字段 + 自带 `configSnapshotAt = now`）。

- Notification：Windows 走 `tauri-winrt-notification` 的 `on_activated` 闭包捕获 tab_id；macOS / Linux 走 `Empty / Single / Ambiguous` 三态 latch + 30s TTL（含两个 boundary case：旧 Single 过期当 Empty、旧 Ambiguous 过期重置为 Single）。`tray::show_main_window` 提为 `pub`，托盘点击 / 第二实例启动 / WinRT 通知点击三处共享。

- `updateSessionMetadata` 的 read-modify-write 全量挪到 `withSessionsLock` 内部，杜绝并发 writer 互相覆盖（freeze 端点的高频写入暴露的 pre-existing race）。

- `AbortSession` 在 provider-switch 终止后正确重置，避免下一条用户消息被 startup 守卫误判为"用户按了 Stop"丢弃；该守卫额外暴露 `chat:agent-error` 让 #183 的重发 banner 兜底任意 future 类似泄漏。



---



## [0.2.13] - 2026-05-09



> 0.2.12 紧急修复：消息显示两遍、多 Agent 状态错位、关闭 tab 后回切丢失 AI 回复。



### Fixed



- **每条发出去的消息不再显示两遍（issue #173）**：0.2.12 的队列重写引入回归——每发一条消息，聊天里出现两个一模一样的气泡，会话存档里也写入两条记录。问题来自后端把同一条消息推了两次，前端去重又因 id 不同没生效。修复后每条消息只渲染一次、只存档一次。

- **并行 Agent 任务的状态指示器与文字一致（issue #175）**：用 Agent 工具同时派多个子任务时，列表里的绿灯指示器会灭、Loader 图标也是静态的，但展开后文字写"Agent is running"。现在指示器、Loader、文字三者状态严格同步——每个并行任务都有自己的实时状态。

- **关闭 tab 后立刻从历史打开同一会话，AI 正在生成的内容不再丢失**：之前关闭 tab 时虽然提示「进入后台继续完成」、后端确实启动了后台任务保活，但只要用户立刻从历史菜单回到这个会话，前端会先取消后台、再重建 Sidecar——这一瞬间 AI 进程没有任何持有者就被回收了，30 秒思考与工具调用全部丢失。修复后用户回切时先把新 tab 接成持有者，再释放后台标记，AI 进程跨 tab 无缝接管，回复完整保留（这个隐患从 v0.1.14 引入后台续跑功能时就存在，触发条件较窄）。



---



## [0.2.12] - 2026-05-09



> 0.2.11 残留问题集中修复：定时任务能跑、Windows 用户能用、AI 中文输出不走样、对话细节回到正轨。



### Fixed



- **定时任务真的会执行（issue #166）**：`0 21 * * 0`（每周日 21 点）这类标准 cron 表达式之前会卡在 running 状态、永远不触发，用户完全无感知。

- **AI 中文输出的加粗和表格不再走样（issue #167）**：DeepSeek / MiniMax 等中文模型输出的全角星号 `＊＊文字＊＊` 现在能正确渲染为粗体。

- **Windows 外部 runtime 解封（issue #170）**：Codex / Claude Code / Gemini 在 Windows 启动后永久挂起的问题修复；调用外部 runtime 和 MCP 时也不再频繁弹出黑色控制台窗口；带引号或特殊字符的参数（如 Codex 的 TOML 配置）能正确传入。

- **手动编辑过的配置文件不再丢数据（issue #170）**：用 Notepad 等工具保存的 `config.json` / `cron_tasks.json` / `sessions.json`（带 UTF-8 BOM）之前会被静默丢弃回退到备份，看起来像数据丢失。

- **AI 输出过程中追加消息更及时**：AI 还在输出时按 ⏎ 追加的新消息能立即进入当前轮处理，不再等本轮完整结束。

- **同账号开多 Tab 不互相错杀（issue #169）**：两个 Tab 打开同一会话时切换不再产生路由错乱。

- **删除对话的确认按钮不再被历史菜单挡住**。

- **F5 / Cmd+R 不再误退到 launcher**，当前 Tab 上下文不会丢失。

- **微信 / 飞书 / 钉钉 bot 跟上 OpenClaw 升级（issue #171）**：插件升级后启动报「host too old or plugin SDK contract violated」的问题修复。



---



## [0.2.11] - 2026-05-08



> 重点修复：微信 bot 升级到 2.4.2 后能正常启动；切到 IM bot 历史会话不再被弹回 Launcher；订阅版 Sonnet 4.6 不再撞 1M 限额；流式输出中"取消排队消息"真的能取消。同时把定时任务 / 退出 cron / IM 发图统一到 `zhishi` CLI，让外部 runtime（Codex / Gemini / Claude Code CLI）也能用。



### Added



- **说一声「记一下…」AI 直接落库**：在桌面 / IM bot / agent 渠道里，用户说「记一下周五要准备演讲」「帮我记…」「note this down」「remember this」，AI 会调 `zhishi thought create` 把内容存进收件箱，而不只是嘴上回复"好的我记住了"。触发器严格区分"明确请求记录" vs "顺嘴提到的想法"——FYI / 偏好 / 头脑风暴等不会误存。



### Changed



- **定时任务 / cron 退出 / IM 发图统一走 CLI**：之前这三类能力是 builtin Claude Agent SDK 专属的内置 MCP 工具，外部 runtime（Codex CLI / Gemini CLI / Claude Code CLI）用不了。现在改为通过 `zhishi` CLI 提供，所有 runtime 行为一致。同时 cron 增加跨 workspace 隔离——一个 workspace 里创建的定时任务不能被另一个 workspace 的会话删除 / 修改 / 立即执行。



### Fixed



- **微信 bot 升级到 2.4.2 后能启动**：插件升级后要求宿主在 startup 时提供新的 `channelRuntime` 接口，0.2.10 之前的 bridge 没注入这个字段，启动直接报"host too old or plugin SDK contract violated"。修复后微信 bot 重新可用，企业微信 / 飞书 / QQ bot 不受影响。

- **切到历史 IM bot 会话不再回弹 Launcher**：在桌面 workspace 里点历史下拉里某个 IM bot session 时，过去会因竞态被弹回 Launcher 视图——sessionId 已切到新会话，但视图、agent 目录、标题没跟上。现在切换流程把这几项原子写入。

- **流式输出中点 × 取消排队消息真的能取消**：AI 还在输出时用户用"深入讲讲"等快捷动作把消息塞进队列，再点 × 取消——之前内部已同步把消息丢进 SDK，× 只删 UI，AI 仍然会回。现在排队消息延后到 AI 当前轮结束才下发，期间取消即真取消（IM bot 上的取消请求若失败会如实返回 409 而非假装成功）。

- **订阅版 Sonnet 4.6 不再撞 1M 限额**：`Anthropic（订阅）`预设里 sonnet-4-6 之前被标为 1M 上下文，但订阅默认只给 200K，结果发消息直接报 `Extra usage is required for 1M context`。校正回 200K，订阅用户开箱即用；想用 1M 的可以自定义 provider 显式启用。

- **删除会话时确认按钮无响应**：会话历史里点删除，确认按钮不触发任何事件——改用统一确认弹窗组件。

- **行动模式下 AI 调用 `zhishi thought create` 不再弹权限框**：AI 用单引号包裹内容（防 shell 注入）调 thought create，过去仍要用户点一次"允许"才能落库。现在符合"单引号、无尾随 shell 元字符"形式直接放行；双引号 / 不带引号等任何不安全形式仍会拦截。

- **Windows CLI 一组体感问题（issue #149）**：

  - `cron add --dry-run` 之前会真的写入任务（CLI 没把 flag 传给 server），现在按 `mcp add --dry-run` 同款形态返回 `[DRY RUN] Would apply:` 预览。

  - `zhishi thought create` 在 Windows 上偶尔丢内容报 422，新增 `--content-file <abs-path>` 跨平台保底通道（写文件 → 传路径，不受任何 shell 引号问题影响），CLI 端把空内容拦在 API round-trip 之前给可恢复错误提示。

  - `zhishi thought readme` 之前返回 `Unknown admin route`，现在返回简短指引（含 `--content-file` 用法）。

  - `plugin list` 之前每行字段都是 `?`（CLI formatter 字段名跟 Rust 返回结构对不上），修正字段映射。

  - `config get / mcp env get / agent channel list` 之前只显示 `✓ <action>` 没数据，补 3 个 formatter 渲染实际 key/value / env map / channel 列表。

  - `mcp show / agent show / runtime describe / task get` 在 Windows 报 "Missing required argument"（根因待 Windows 端调试，无法在 macOS 复现）：CLI 端早期校验把不清晰的 server 422 替换为带 `--<flag>` workaround 提示的清晰错误。



---



## [0.2.10] - 2026-05-07



> 重点修复：1M 上下文模型真正按 1M 用、上游 API 抖动期间能手动停止、切模型 / 切供应商后立即发消息不再丢或跑错配置；安全侧补一个工作区内 symlink 逃逸的口子。



### Fixed



- **1M 模型真的按 1M 上下文用**：选了 1M 窗口的模型（DeepSeek V4 Pro / Gemini 2.5 / GPT-5.4 / Claude 1M ……），`/context` 现在显示 1M、长对话不会过早被自动压缩、附件也不会被提前截。之前所有非 Anthropic 协议的 1M 模型都被当 200K 处理，长上下文优势用不上。

- **切模型后立即发消息保证用新模型**：模型选择器换模型后立刻按发送，首条消息现在保证在新模型上跑——之前有内部异步窗口，首轮偶尔会跑在旧模型上。

- **API 抖动期间停止按钮可用**：上游 API 临时故障时内部会指数退避重试（最长 ~5 分钟），过去用户只能干等——停止按钮被禁用。现在期间显示红色「停止重试」按钮，可以随时退出。

- **切供应商后立即发消息不会被静默吞掉**：之前内部延迟重启的逻辑会误把刚起好的子进程关掉，前端默默回到空闲、用户消息丢失。

- **聊天滚动定位**：发消息 / Tab 切换后能正确停在最底，多 tool 调用的长助手消息不会停在中段；切走再切回时不会错误退出「自动跟随最新」模式。

- **Widget 标签出现在消息正文不破坏渲染**：当 AI 在解释或讨论 `<generative-ui-widget>` 协议本身时（inline code、文字中提及、一条消息含两个 widget），消息能完整显示，不再被错当成「未闭合 widget」吞掉后续内容。

- **Windows 非系统盘工作区 / 项目级 skill 的「打开」按钮**：工作区在 `D:\` / 外接卷上、或项目里的 skill / command 路径，「在 Finder/资源管理器中显示」和「用默认应用打开」现在能正常工作（之前一律报 "Path not allowed"）。

- **渠道列表显示真实 bot 名，不再是 npm 包名**：同一个插件下挂多个 bot 时（比如两个飞书 bot），列表里之前都显示成 npm 包名（`larksuite/openclaw-lark` × 2）看不清谁是谁。现在直接拉飞书 / QQ 各自 API 的真实 bot displayName 显示。0.2.10 之前已经被写到磁盘的旧「包名」状态会在下次 channel 启动时自动清掉。



### Improved



- **飞书 Channel 配置向导更顺**：凭证步骤删掉多余的几张引导图、凭证填好后顶部出现「凭证已验证 / 接下来要做的 3 步」的状态条，整个绑定流程不再让人原地懵。



### Security



- **工作区里的 symlink 不再能指向工作区外被系统打开**：repo 中存在 `leak → ~/.ssh/id_rsa` 这类 symlink 时（无论是误提交还是恶意构造），过去会被系统级「打开」跟随到外部敏感文件。现在 reveal / 默认应用打开两条路径都会做 canonical 校验，逃逸 symlink 直接被拒。



### Changed



- **AI 决定何时画图改为基于内容**：之前要用户说「可视化 / 画一张图 / 做表」AI 才会动用 generative-ui widget；现在 AI 自己根据内容判断——比较、流程、结构、时间轴这类用图比用字更清楚的场景。多个运行时（builtin SDK / Claude Code / Codex / Gemini CLI）行为统一。



---



## [0.2.9] - 2026-05-05



### Added



- **任务编辑器：模型选择器跨厂商**：任务的「高级配置 → 模型」现在按厂商分组列出全部已配置的 provider，和 Chat / Agent 设置一致；外部 runtime（Codex / Claude Code / Gemini）也带自家的 model picker (#130)。

- **Markdown 链接 Cmd/Ctrl+click 直接走系统浏览器**：绕开内置浏览器面板 (#126)。

- **输入框跟随内容自动撑高**：去掉手动展开按钮，最多 9 行后内部滚动 (#129)。



### Changed



- **API Key 轮换立即对在跑的任务/定时任务生效**：之前任务里"用哪个 provider"是创建时的快照——你换 Key 后还得重存一遍每个任务才生效。现在任务只记住 provider 的选择，每次执行都从设置里实时读 Key / baseUrl。

- **任务编辑校验**：保存任务时检查"provider + model 配对"和"外部 runtime ↔ provider 互斥"，避免出现执行时静默走错配置的情况。



### Fixed



- **切回订阅后定时任务仍跑在第三方供应商**：PRD #119 留下的潜在 bug，订阅切换语义现在正确。

- **第三方供应商被删除后老定时任务还在用旧 Key**：删除后的下一次 tick 不再偷跑，会把任务标 Blocked。

- **空白 API Key 被当合法值发到上游产生 401**：现在直接拒绝并提示"未配置 Key"。

- **阿里百炼 Coding Plan 添加后模型管理报错** (#127)：跳过该 provider 的模型探活。

- **Windows 上点外链每次闪一个 CMD 黑窗**。

- **飞书慢响应时 IM Bot 消息挂死直到分钟级 OS 超时**：上游 fetch 现在带 30s 超时 + 父级取消传递。

- **Plan Mode 下用户拒绝方案后 AI 仍继续执行其他工具** (#131)：现在拒绝即终止整轮回答，UI 弹窗在后端超时 / 中断后也会自动消失，不再出现"前端已取消但后端不认识"的错位状态。

- **极端情况下崩溃日志暴涨到几百 GB 撑爆磁盘** (#132, #133)：sidecar 在父进程关闭其 stdout / stderr 管道后，原本会陷入 EPIPE → uncaughtException → 写日志 → 再 EPIPE 的递归循环，单文件可在几分钟内写到 100 GB。修复：捕获并静默 stdio 关闭、避免崩溃处理器递归触发；单文件 50MB 上限 + 目录 200MB 上限 + 同 fingerprint 异常去重，多重防线避免重复异常烧光预算。

- **Fork 分支后切换模型，首条消息丢上下文 / 静默失败** (#134, #135)：原来 fork 关系在第一次 SDK 启动后立即丢弃，模型切换触发 SDK 重启时找不到 session，AI 失忆。现在 fork 元数据保留到 SDK 真正持久化后才清除，期间任何重启会自动重走 fork。



### Migration



- 0.2.8 及更早创建、带凭据快照的定时任务仍可加载执行（兼容路径），用户在「任务编辑」里保存任意一次即迁到新的实时解析路径。



---



## [0.2.8] - 2026-05-03



### Added



- **AI 小助理 inbox 加「历史」入口**：设置页右上角新增「历史」按钮，点选直接新开 Tab 进会话 (#120)。

- **任意会话都能驱动 ZhiShi 自身**：`/self-config` 升级为全局 `/zhishi-cli`，Chat / IM Bot / Cron 都能用。



### Fixed



- **第三方供应商定时任务跑错模型**：agent 切供应商后老 cron 会拿错配的 model + endpoint 静默失败，现在每条 cron 锁定自己的供应商意图，不再被 agent 切换搞乱 (#119)。

- **验证供应商时把当前对话搞挂**：OpenAI 协议会话进行中点别的供应商 verify、或后台生成标题，原会污染当前会话路由让 Chat 报 `<synthetic>` 错。多个验证现在可以并发不相互踩 (#124)。

- **浏览器面板 file:// 链接 / 本地绝对路径打不开**：现在用 OS 默认应用打开（仍走安全校验），Windows 长路径兼容 (#125)。

- **第三方输入法语音识别刷重复内容发出去**：macOS 上微信输入法偶发把识别文本刷几十次进输入框，发送前现在会弹确认，且必须显式点按钮 (#123)。

- **最近几天日志被字节配额误清**：总量上限提到 5GB + 最近 7 天硬保护，排查问题用的日志不会因配额溢出被清 (#121)。

- **任务编辑器误显示用不了的 runtime 选项**：未开启 multi-agent runtime 时不再列出 Claude Code / Codex / Gemini CLI 选项，与 Chat / Launcher 一致。



---



## [0.2.7] - 2026-05-03



### Added



- **启动页升级为「项目主页」**：启动页输入框现在可以直接 `@` 引用文件、贴图、拖放上传，不再需要先开聊天；侧栏目录、文件预览、引用、复制路径、在 Finder 中显示在没有打开会话时也能用。

- **WorkspaceSelector 重做**：工作区下拉改为带标题的扁平列表；hover 出现「设为默认」；触摸板滚动顺滑；整体视觉与启动页输入区对齐。

- **会话收藏**：任务中心列表行 hover 出现 ★ 收藏按钮，顶部多了「收藏」筛选 chip，方便沉淀长期关注的会话。

- **MA 小助理 inbox 直接挂在「设置 → AI 供应商」页顶部**：不用再翻菜单找入口。

- **目录就地重命名 + 新建笔记**：右键目录里的文件可直接改名；右键空白处「新建笔记」自动建一个 `note-…md` 并跳进编辑模式。

- **文件预览底部信息栏显示绝对路径 + 在 Finder 中显示**：点图标直接揭示文件位置。



### Fixed



- **OpenAI 协议供应商在中国大陆 + Clash 等系统代理下 `fetch failed`**：第三方 OpenAI 兼容协议（Gemini、DeepSeek、Kimi 等通过 OpenAI 协议接入的供应商）走系统代理时不再因 undici 跨版本协议漂移报错。

- **任务中心打开非 cron 保活的历史会话进入空 UI**：之前打开某些被释放的历史会话会看到空白聊天 + 日志爆 "No running sidecar"，需要切 Tab 才能恢复。现在 sidecar 终结时 Tab 会自动回到启动页状态，刷新一致。

- **macOS 长时间使用后 Cmd+W / 关闭面板偶发不响应**：47 处事件监听点统一收口为防 race 的注册器，长会话期间不再积累 Tauri listener 泄漏。



### Improved



- **Tool 输出渲染简化**：工具结果不再有「点开后又出现一层带文件计数的折叠」这种二阶嵌套。外层用 chip 直接概览（多少个文件、多少行）。

- **启动页输入区视觉**：动画以中心为轴对称展开；底栏 chip 加阴影并与输入框同高度感；「想法」picker 与 `@` 弹出菜单行为一致。

- **任务中心 hover 按钮提示**：行 hover 按钮提示从原生 title 改为统一 Tip 组件（暗色、对齐光标、不再被滚动条遮挡）。

- **设置页 helper inbox 工具栏对齐 Chat 输入框**：按钮居中、不再显示快捷键 hint，外观与发消息那条工具栏统一。



---



## [0.2.6] - 2026-05-02



### Fixed



- **同 Tab 内切到另一段历史会话后，新消息能正常发送并收到流式回复**：0.2.5 在同一个 Tab 里跳到另一段历史会话后发消息没有结果，要重新加载历史才能看到。

- **从 Chat 顶部 banner / MCP 对话框唤起 MA 小助理时，正确加载 helper 自己的工作区设置**：之前可能误用当前 Tab 的工作区，导致 helper 看不到自己的 skills / agents。

- **删除一个内置 helper agent 时 picker 选项偶发错位**：删除项时不再误带走相邻项。

- **`~/.zhishi/skills/` 里有断链 symlink 时全局 sidecar 启动崩溃**：升级到 Node v24 后，任何残留的指向已删目录的 symlink 都会让 sidecar 反复 abort、Tauri 健康检查反复重启，陷入死循环。现在启动时会安全清理这类断链。

- **静默更新偶发卡死或失败**：静默下载和点击下载共用同一份缓存；更新流程的 UI 锁定路径修整，Tauri updater 在弱网下不再静默失败。



---



## [0.2.5] - 2026-05-01



### Fixed



- **每日定时任务卡在工具权限上（0.2.4 引入的回归）**：升级到 0.2.4 之后，原本稳跑的 cron 日报会被默认权限拦下 WebSearch / Bash / MCP 工具，AI 写"工具被拒"还被错误标成成功。修复后未主动选权限的 cron 一律给最大权限。桌面对话不受影响。老配置首次启动会自动迁移一次。

- **删除定时任务后执行历史文件残留**：删除时会把 `cron_runs/` 里对应的 jsonl 一并清掉。

- **`cron update` 改时区被覆盖回 UTC**：用纯表达式（如 `"30 * * * *"`）改 schedule 时不再丢失原本设的 `Asia/Shanghai`。

- **`zhishi task run` 报错指向 HTTP 路径**：错误提示改为可直接复制的 `zhishi task rerun <id>`。

- **`zhishi cron start` 文档误导**：以前文案写"立即执行"实际只是恢复调度。重写说明，并新增 `run-now` 才是真的立即触发。

- **CLI 偶发 `Unexpected token...` 错误信息**：当后端返回非 JSON 响应（参数格式错、后端异常等）时，CLI 会把真实的服务端错误文本透出来，不再变成无意义的 JSON 解析错。

- **macOS 输入框方向键 / Cmd+V 仍偶发泄露 tofu 字符（0.2.3 没修干净）**：上版本只过滤了 NSFunctionKey 一段范围，漏掉 ANSI C0 控制字符这条隐藏路径。这次连 Cmd+V 空剪贴板触发的同款问题也一并修了。



### Added



- **`zhishi cron run-now <id>`**：立即跑一次而不动调度 / 状态。CLI 立即返回，会话 ID 一并打出来好查。任务正在执行时拒绝重叠。

- **`cron list` 多了几列实用信息**：下次触发时间、上次成败 ✓✗、上次耗时、总执行次数。任务此刻在跑时 ID 后会出现 `*` 标记。

- **`cron runs` 默认折行截断 + `--full` 旗标**：长输出不再撑乱表格；要看全文加 `--full`。

- **`cron update` 立即显示下次触发时间**：改完 schedule 后 CLI 直接打 `next fire: 2026-05-01 20:33 Asia/Shanghai (in 1m 33s)`，不用再 list 自己核。



---



## [0.2.4] - 2026-04-30



### Added



- **任务高级配置**：派发和编辑面板新增「高级配置」折叠区，单个任务可单独覆盖 runtime（builtin / Claude Code / Codex / Gemini）、模型、权限模式、MCP 服务器，不影响工作区默认。

- **想法多选合并 / 删除**：框选多条想法批量合并或删除。

- **想法搜索关键词高亮**。

- **AI 输入框 `@` 引用支持「想法」**：`@` picker 增加想法 tab，⌘/Ctrl+←/→ 切 tab，回车插入全文。

- **任务卡 hover「查看任务会话」按钮**：单击直达该任务最近一次会话 Tab。

- **派发任务时一并写 verify.md**：建任务时同步落盘验收清单。

- **任务编辑模式开放三份文档**：task.md / verify.md 可编辑，progress.md 只读预览。

- **内嵌浏览器面板**：工作区工具栏新增地球图标，分屏面板里打开浏览器；地址栏、前进后退、刷新、在系统浏览器打开、关闭俱全。Cmd / Ctrl / 中键点链接跳系统默认浏览器。



### Fixed



- **Cron 日报偶发不送达 IM Bot（自 0.2.2 起的回归）**：定时任务结果不再丢，最迟 30 分钟内一定送达。

- **任务级 MCP override 配了不生效**：高级配置勾的 MCP 在 cron 触发时立即应用。

- **多个 Cron tick 并发互相打断**：高频任务不再串扰；跟随 Agent 模式不会被前一任务的覆盖配置污染。

- **聊天流式输出时切 Tab 回来不再丢底部锚定 / 不再跳到对话顶部**。



### Improved



- **任务派发 / 详情 / 编辑三面板视觉打通**：宽度、间距、标题层级、Toggle、快捷键全部对齐。

- **任务卡 progress.md 长内容自动收纳**：默认 ~280px 高加渐隐 +「展开全部 / 收起」。

- **任务卡活动栏改单行**：长内容截断不再撑爆卡片。

- **任务多选交互精简**：去掉「多选模式」横条，浮动菜单贴左。

- **「会话详情」按钮换 icon + 文案 + 黑色 tooltip**：更显眼。



---



## [0.2.3] - 2026-04-29



### Added



- **任务中心「想法 → AI 讨论」体验改进**：从想法卡片直接发起讨论时，原本会出现「query 在屏幕上但没有 loading 提示，~10 秒后才进入响应中」的怪异中间态。现在新 Tab 一打开就显示「AI 启动中」直到 AI 真正开始流式输出，状态全程一致。配套优化：外部 runtime（Gemini CLI / Codex CLI）的 Tab 启动从 ~17s 缩短到 ~10s（消除了重复的 CLI 进程冷启动）。

- **文件预览支持引用到聊天**：在文件预览面板里，可以选择整文件或某几行直接引用到当前聊天输入框。

- **图片粘贴在不支持图像的模型下也不丢失**：以前在 DeepSeek、Kimi 文本模型等不支持图片输入的模型下粘图，sidecar 会偷偷把图片丢掉、只把文本送给 AI。现在改成自动把图片存到工作区 `zhishi_files/`，输入框里出现 `@图片路径` 引用，AI 至少知道你给了它什么文件，可以用 Read / OCR 等工具自己想办法处理。Tab UI（粘贴 + 拖拽）和 IM Bot（飞书 / Telegram / 钉钉 / 微信收图）都覆盖。Toast 文案也从「会自动过滤，仅文本送达」改成「已转为文件存入工作区供模型读取」。

- **右键 Skill / Agent 列表的「设置」直达详情**：以前要先点开 Skill / Agent 再切到设置，现在右键直接进入详情面板。



### Fixed



- **从「想法 → AI 讨论」启动会话时 API key 验证失败（P1）**：当工作区配置的 AI 供应商和全局默认供应商不一致时（例如工作区用 Anthropic、全局默认是 OpenRouter），讨论 Tab 启动时会用错位的供应商 + 工作区的 model 名发请求，立刻撞 API key 验证失败。修复后所有从工作区发起的会话严格遵守 `Agent → 工作区 → 全局默认` 的优先级链。

- **macOS 输入栏偶尔出现 tofu / 乱码字符**：在 macOS 上当输入光标处于文本边界时按方向键 / Page-Up / Page-Down / Home / End 等功能键，会把 WebKit 内部私有码点泄漏到输入框值里显示成 tofu。已彻底拦掉。

- **IM Bot 闲置后日志反复刷重试连接**：IM Bot 进入空闲后 sidecar 正常关闭，但事件订阅器还在每 5 秒尝试连一次已经退出的端口，统一日志会被反复刷屏。修复后 sidecar 生命周期与事件订阅严格对齐。

- **IM Bot 首条消息可能没用上工作区 MCP**：预热 SDK 时还没注入 context MCP，首条消息进来 AI 的工具列表不完整。现在预热完成后立即注入。

- **`/new` 重置会话后第一轮回复偶尔不抵达 IM Bot**：在外部 runtime（Gemini / Codex CLI）下，`/new` 之后第一条 AI 回复有时没投递到 bot 端，已修复。

- **OpenClaw 插件兼容性提升（飞书 / 微信 / 企业微信 / QQ）**：一连串底层兼容修（fetch 适配、HTTP 客户端 patch、媒体上传参数翻译、出站媒体接口实现），OpenClaw 插件链路更稳，社区插件接入不再需要逐一验证 HTTP 行为。

- **聊天滚动时用户气泡偶尔消失**：滚动容器的样式调整后气泡不再被裁切。

- **Gemini CLI 偶发会话失效能自动恢复**：CLI 报告会话过期时不再需要手动重启 Tab，自动重建会话继续。



### Improved



- **图像 fallback 时 toast 文案更准确**：以前批量上传里只有部分图片 fallback 到工作区文件、其余实际成功，仍会弹绿色「全部成功」toast。现在 fallback-only 批次抑制该 toast。



---



## [0.2.2] - 2026-04-28



### Added



- **CLAUDE.md / 使用指南 空状态升级为引导卡片**：以前只有一个孤零零的「创建」按钮，现在 CLAUDE.md 空状态变成三张卡片——「智能生成」一键让 AI 分析项目结构自动写出 CLAUDE.md（运行 `/init`），「从模板库添加」可以挑一个内置或自己保存的 Agent 模板合并到当前工作区（覆盖前会列出所有受影响文件让你确认），「手动创建」从空白进入编辑器。使用指南页面对齐了同款布局。

- **Markdown 编辑器换成实时保存 + 预览/编辑切换**：以前要点「编辑」「保存」「取消」三段式，重而繁琐。现在像 Typora / Obsidian 一样默默落盘，标题栏右侧用一个 `预览 | 编辑` 切换按钮在两种视图间切换。



### Improved



- **Markdown 编辑器更适合中文写作**：单换行也会渲染换行（之前要打两个空格才认）；编辑器字号从 13 加大到 14；右侧加了视觉边距，文字不再贴边或被滚动条挡住。

- **代码 / Markdown 编辑器在中文场景下不再"嘈杂"**：全角标点 `，` `。` `；` 不再被橙色方框圈起来；光标停留时不再到处闪 highlight；双击中文不再一选选一整段——会以中文标点为边界停下，更接近预期。

- **使用统计图表正确响应时间范围**：以前选「7 天」依然显示 60 多根柱子（任何最近活跃过的会话都会把整段历史灌进来），顶部数字与图表也对不上。现在严格按范围过滤，summary 与图表数字保持一致；日期标签也会随密度自动倾斜或转纵向，不再叠成一团。



### Fixed



- **统一日志中再降一层噪音**：v0.2.1 已经把 Rust 侧「关 tab 时还有飞行请求」一类的事件从 ERROR 降到 WARN，但渲染器侧还在把同一事件记成 ERROR，统一日志里两条信号互相矛盾。现在渲染器侧也按相同规则分类——生命周期事件 console.warn，真正的错误才 console.error。

- **主动点停止时不再弹「工具执行被中断」横幅**：AI 流式输出时点停止已经不弹了，但 AI 正在调用工具的瞬间被你停掉还会弹一个「可重新发送让 AI 重试」的横幅——明明是你主动停的，多此一举。现在两种时机一视同仁，主动停止不再被横幅打扰。



---



## [0.2.1] - 2026-04-27



### Fixed



- **大工作区文件树打不开 / 长会话恢复失败（修复 #109）**：在 macOS 上打开几千文件的工作区（笔记仓库 / 知识库类），左侧文件树会一直显示「Load failed」；恢复历史很长的对话时也偶发同样的报错。任何超过 1 MB 的响应都会撞到这个坑，所以现象不止文件树。

- **顺手把不必要的错误日志降级**：标签关闭时还有飞行中的请求、子进程被回收时正在传输的响应——这两类正常生命周期事件之前都按 ERROR 记，把统一日志噪音占满。现在这两类降到 WARN，真正的错误更容易被看到。



### Improved



- **文件树首次加载更快**：以前不论工作区多大，都把目录递归走 6 层（最多 5 万条目）才返回。现在第一次只展开 4 层、最多 1 万条目，更深的目录点开时按需加载。结果：4000 文件的工作区打开速度从「秒级 → 不到 50 毫秒」。





---



## [0.2.0] - 2026-04-26



> 本版本紧接 0.1.70。底层运行时从 Bun 切到 Node.js v24，外加一批 Windows / Linux 平台问题修复和启动加速。



### Breaking



- **`agent-browser` 浏览器自动化 CLI 不再随应用打包**：DMG / 安装包体积减少 ~84 MB。首次让 AI 做浏览器自动化任务时，会自动用 `npm install -g` 装一次（约 10 秒），之后即时可用。网络受限环境也可临时让 AI 用 `npx` 顶替。

- **少数从 v0.1.x 直接跨级升级用户首次访问网站需要重新登录**：旧的浏览器 Cookie 持久化迁移随同 `agent-browser` bundle 一起清理。如果你之前一直跟着小版本升级（0.1.65 → 0.1.66 → … → 0.1.70 → 0.2.0），不会受影响。

- **运行时切到 Node.js v24，Bun 移除**：用户侧完全无感（应用启动方式 / 配置 / 数据都不变）。开发者从此用 `npm install` / `npm run` 代替 `bun install` / `bun run`；同步把 Claude Agent SDK 升到 0.2.119（按平台 native binary 分发，安装包随之变大但跨架构兼容性更好）。



### Improved



- **Plugin Bridge 兼容性跃升**：飞书 / QQ / 微信 / 企业微信等 OpenClaw 插件之前偶发 30 秒挂起 / 静默连不上的问题彻底消失。社区新插件接入不再需要一个一个验证 HTTP 行为是否兼容。

- **长对话稳定性提升**：30 分钟以上的连续对话内存增长被显著抑制，长 session 不再越用越卡。

- **大文件上传不再吃光内存**：长视频 / 大图片改为流式上传，单文件几百 MB 也不会让 Sidecar 内存爆掉。

- **错误信息更清晰**：以前看到孤单的 `exit code -1`，现在直接告诉你「找不到可执行文件」/「CPU 架构不匹配」等真实原因。



### Fixed



- **Windows 安装后能正常启动**：之前 Windows 用户装好 0.2.0 打开应用，会卡在「正在加载历史会话」永远进不去。现在 Windows 一键启动，和 macOS 一样开箱即用。

- **Linux 上 `zhishi` CLI 能直接执行**：之前在 Linux 装完应用后跑 `zhishi --help` 会被系统拒绝（脚本头部多了一行旧时代留下的 shebang），现在恢复正常。

- **Windows 上保存配置 / 项目列表 / 启动页历史不再失败**：之前在 Windows 上偶尔出现「拒绝访问」的红色错误（杀软 / OneDrive / Backblaze 在我们写完文件的瞬间扫描占用），导致刚切换的工作区下次打开应用就丢了。现在自动等开扫窗口过去再写盘，用户感知不到。

- **Windows 上 npm 安装的 CLI 工具能正常调用**：之前从 npm 装的 `codex` / `gemini` / `npx` 等带 `.cmd` 后缀的命令在 Windows 上启动失败，现在恢复正常。

- **Windows 大日志导出不再卡死**：之前在 Windows 上用 zip 打包大日志或者 PowerShell 命令输出大量内容时偶尔会无限挂起，已修复。

- **IM Bot 自动启动稳定**：飞书 / 企业微信 / 微信 / QQ 等 OpenClaw 插件之前偶发「启动失败 → 自动重试 → 又失败」的循环（多个 Bot 同时启动时会互相破坏对方的依赖目录）。现在多个 Bot 并发启动彼此隔离，重启 / 切工作区不再触发这个问题。

- **应用闪退后 `zhishi` CLI 不再损坏**：极端情况下应用进程被强杀的瞬间正好在同步 CLI，会把 `~/.zhishi/bin/zhishi` 写到一半，下次终端调用直接报「文件损坏」。现在采用原子替换，要么旧版本要么新版本，不会卡在中间态。

- **任务中心「想法」输入光标位置精确**：在想法输入框打 `#标签` 时，标签的高亮位置偶尔会跟实际文字错开半个字符，长内容下越走越偏。修复后高亮、光标、文本三层永远对齐。

- **AI 实时输出更稳**：少数情况下 AI 的实时事件（外部 Runtime 状态切换、turn 完成等）在网络抖动时会被静默丢弃，前端看到「打字打了一半就停了」。所有结构性事件现在都标记为关键优先级，背压时优先送达。

- **OpenAI 兼容供应商在系统代理后面能正常走代理**：之前接 OpenAI 兼容供应商时系统代理 / SOCKS5 会被静默绕过，请求直连，现在严格走代理。

- **磁盘满时大工具结果不再连累界面**：以前磁盘满时前端会被大块工具结果直接灌爆 UI，现在直接告失败而不是把整个会话拖下水。

- **外部 Runtime 子进程不再变僵尸**：终止 Claude Code / Codex / Gemini 时模型 / 工具子进程会随之退出，不会留在后台。

- **多个 IM Bot 并发时身份不再串线**：之前在同一时间多个 IM 入口同时触达时，偶发把 A 用户的 OAuth 票据 / cron 任务 / 媒体投递错给 B 的极小概率问题修复。



### Performance



- **Sidecar 冷启动从 ~5-7 秒降到 ~2-3 秒**：新开 Tab / 唤起对话的等待感显著缩短。多处优化叠加的结果——HTTP 服务器优先就绪、内置 MCP 懒加载（首次用到才加载）、Tab 切换跳过不必要的磁盘扫描，以及 Rust 端 health check 改成指数退避。



---



## [0.1.70] - 2026-04-24



### Added

- **启动页「想法」模式拥有和任务中心一模一样的体验**：输入 `#` 弹候选、文本里 `#标签` 实时高亮、输入框下方有 `#` 按钮，⌘/Ctrl+Enter 提交。任务/想法模式切换时草稿和附件完整保留，不再因切换丢失。

- **`#` 标签候选默认包含所有 Agent 工作区名字**：按下 `#` 一眼就能把想法归类到任意工作区，不需要先手动打过一次该 tag 才出现在候选里。和右侧的「Agent 工作区」面板一一对应（过滤掉诊断目录等内部工作区）。

- **`zhishi mcp show <id>`**：查看单个 MCP 服务器的完整配置、全局 / 工作区两级启用状态、传输层信息（env / headers 自动脱敏）。和 `agent show` / `runtime describe` 形态对等。

- **`zhishi cron --schedule` 支持 JSON 形式**：除了原有的 cron 表达式（`"*/30 * * * *"`），现在也直接接受与内部结构一致的 JSON —— `{"kind":"at","at":"..."}` / `{"kind":"every","minutes":30}` / `{"kind":"cron","expr":"...","tz":"..."}` / `{"kind":"loop"}`。字段校验在 CLI 边界立即报错，不再出现莫名的 "Failed to parse JSON"。`--message` 是 `--prompt` 的正式别名。

- **SiliconFlow 预设刷新**：Kimi K2.6、GLM 5.1、MiniMax M2.5 开箱即用。

- **DeepSeek 预设刷新**：DeepSeek V4 Pro / V4 Flash 两个新模型已进入预设，Pro 为默认首选；子 Agent 别名对齐（sonnet/opus → Pro、haiku → Flash）。旧 `deepseek-chat` / `deepseek-reasoner` 保留在列表中，升级后老工作区的选择不会消失。



### Improved

- **Agent 设置的「模型」下拉只显示可用供应商**：和 AI 对话框的模型切换器完全一致 —— 只显示已配置 API Key 或完成订阅登录的供应商。如果之前保存的供应商后来失去了凭据，会显示「⚠ 暂不可用」提示你重新选择。

- **Cmd/Ctrl+Shift+T 快捷键在启动页真正切换任务/想法模式**：之前这个组合键和新开 Tab 撞车，按下去直接新开 Tab 而不是切换模式；现在两个快捷键各行其道。

- **弹层遮挡优化**：嵌在 Overlay 里的下拉菜单（Runtime 选择器 / Skill 详情 / BugReport 模型选择 / Template 图标选择等）不再被自身面板遮住。

- **SubAgent 模型 / 工具 / 提示词修改立刻生效**：编辑 `~/.zhishi/agents/<agent>/<name>.md` 后执行 `zhishi reload`，下一轮对话就能看到新配置，不再需要重启整个应用。



### Fixed

- **Windows 首次启动卡 10 秒**：旧 Sidecar 清理移到后台，主线程不再阻塞，打开应用瞬时可见 UI。

- **外部 Runtime（Claude Code / Gemini）会话自动恢复**：当 CLI 那边清理掉会话 ID 后，ZhiShi 能检测到并自动新开对话，不再死循环报错。

- **技能稳定性**：symlink / junction 形式的技能目录现在能正确识别并展示；skill 安装后 `/health` 不再短暂阻塞；sub-agent 扫描对齐 Claude Agent SDK 最新协议，非标准布局的 Agent 目录也能正确找到。

- **Chat Tab 切换时偶现的 UI 状态错乱**：按 PRD v0.1.69 §4.3 对齐双写策略。

- **CLI 错误信息友好化**：`zhishi mcp show` 从原来的「Unknown admin route」恢复为正常命令；`cron --schedule` 错误提示在 CLI 边界清晰给出。



### Notes

- GetNote MCP（社区第三方工具）的 `list_notes` 返回 tag 显示为 `[object Object]` 是**上游 MCP server 自己的序列化 bug**，与 ZhiShi 无关，请到对应仓库报告。ZhiShi 对 MCP 返回内容是原样透传的。



---



## [0.1.69] - 2026-04-23



### Added

- **任务中心（Task Center）**：全新的任务管理 Tab，左栏是「想法」速记流（`#tag` 自动识别 + 按月归档），右栏是任务列表（进行中 / 规划中 / 已完成三段式 + 卡片 / 列表双视图）。点击任务卡唤起详情 Overlay，包含：

  - 完整的任务编辑面板 —— 名称、描述、Prompt、执行模式（一次性 / 定时）、per-task 覆盖 Runtime / 模型 / 权限模式、结束条件（执行次数 / deadline）、通知订阅

  - 定时任务的 interval（每 N 分钟）和 cron 表达式统一在一个切换器里配置

  - 运行统计、状态变更历史、关联 Session 列表，支持立即执行、重新派发、状态变更、归档、删除

  - 任务 / 想法搜索栏（独立过滤）+ 全局 ⌘K 搜索都能检索任务内容

  - 顶部导航栏新增「任务」入口

- **任务 / 想法 模式切换器**：启动页 + Chat Tab 输入框上方都有 `任务 | 想法` 切换（`Cmd/Ctrl+Shift+T` 快捷键）。选中「想法」后回车保存为想法而非启动对话，写完自动切回「任务」。

- **AI 讨论路径（想法 → 正式任务）**：想法卡「AI 讨论」按钮打开新 Chat Tab，自动注入 `task-alignment` Skill；对齐完成后 AI 直接把四份文档（alignment / task / verify / progress）迁入正式任务目录，登记为「AI 对齐」任务，一键就能开始执行。

- **执行闭环：编辑即生效**：任务立即执行 / 重新派发时，每次触发都会动态从最新的 task.md 读取内容构造首条消息。你中途编辑任务描述后，下一次执行立即生效，不需要手动同步。定时任务走同一套机制。

- **`zhishi task` / `thought` CLI**：AI 和用户通过终端完整自管任务生命周期 —— `task list / get / run / rerun / update-status / update-progress / append-session / archive / delete / create-direct / create-from-alignment` + `thought list / create`。支持 per-task 运行时 / 模型 / 权限模式覆盖参数。AI 子进程、用户终端、UI 三条入口的身份自动识别，互不伪造，审计链可追溯。

- **通知系统**：每次任务状态变更自动分发 —— 桌面通知 + IM Bot 消息（`done / blocked / endCondition` 默认订阅 + per-task 自定义）。派发对话框和任务详情 Overlay 两处都能编辑通知配置。通知 Bot 选择器按「工作区 · 平台」分组展示，稳定排序。

- **状态机 + 审计链 + 实时同步**：Task 持久化状态变更历史（谁、何时、从什么状态到什么状态、原因），每次变更原子写入 + 追加到 progress.md + 广播 SSE 事件，所有打开的任务中心 Tab 实时同步；崩溃恢复自动把遗留 running / verifying 状态迁到 blocked 并记入历史；删除也写入审计可溯。

- **想法 ↔ 任务双向绑定**：派发想法生成的任务 ID 自动追加回想法记录；任务被删除时反向清理想法中的绑定。

- **Moonshot Kimi-K2.6 + CodingPlan 预设**：供应商下拉新增 Moonshot 官方 Coding 预设，Kimi-K2.6 模型开箱即用。

- **Claude Code 的 AskUserQuestion 走结构化 UI**：CC Runtime 下 AI 问用户问题（多选）时，前端直接渲染成可点击按钮组，而不是纯文本让你手打答案。



### Improved

- **启动页 / 任务中心 / 聊天输入框视觉升级**：

  - 卡片系统 V2 —— 悬浮式无边框卡片、阴影降一档，整体更轻盈

  - 启动页模式切换器改为 macOS 风格图标分段控件（任务 / 对话）

  - 13 处下拉菜单统一用新的 Popover 原语，弹出位置、翻转方向、关闭行为一致

  - 点击反馈动画统一 scale(0.98) 并正确 scope 到最内层元素（点卡片里的按钮不再带动整张卡片动）

  - 任务（CheckSquare）、小助理（Bot）、记录想法（PenLine）等图标调整

- **聊天页稳定性**：

  - 工具调用卡片不再把一段连续文本切成两半

  - 工具数量 badge 和弹窗里的工具列表对齐

  - Virtuoso 滚动在"强制到底"模式下不再卡顿

  - 切 Tab 时全局监听器不再越权响应其他 Tab 的事件

  - AI 中止期间 SDK 的诊断噪音被抑制，不再刷屏



### Fixed

- **Windows 硬杀会话时消息不丢失**：之前在 Windows 上中断会话可能让最近几条消息丢失，现在队列生命周期架构化处理，即使硬杀也能完整保留。

- **Gemini 临时提示词文件不再残留**：之前 Gemini 进程意外退出时会留下临时的 system prompt 文件，现在改由 session 生命周期管理，进程 crash / 空闲超时都会正确清理。

- **Sidecar 未就绪时的竞态**：打开 Tab 瞬间发消息偶尔会因为 Sidecar 还没起好而失败，现在会先等待就绪再发送，用户无感。

- **macOS 触摸板轻按首次点击失效**：之前在 macOS 上用触摸板 tap 某些按钮，物理按下正常但轻按首次无反应（隐蔽的焦点抢夺陷阱）。修复后所有按钮触摸板轻按稳定响应。

- **启动页 Tab 切换按钮真的会切换**：之前 tooltip 说"点击切换模式"但点了没反应，现在 Tab 键 + 点击都能正常切换任务 / 对话模式。

- **Bun-on-Windows 目录创建崩溃**：系统性修复 Windows 平台下 Bun 在多处零散出现的 `mkdirSync` 遇到已存在目录报 EEXIST 的问题。

- **Claude Code 订阅登录隔离**：CC Runtime 现在完全由 CLI 自己管推理路由，ZhiShi 不再尝试注入 provider，避免跨入口（Tab / 微信 / 定时任务）互相干扰订阅登录态。

- **验证供应商时的错误提示**：之前桥接连接失败统一显示"超时"，现在区分真正的超时和连接错误，给出具体原因。

- **Runtime 切换防串线加固**：外部 Runtime 的会话标识以 session 为权威来源，切换 Runtime / 续接历史时不再发生 runtime 不匹配导致的状态污染。

- **系统级 Skills 强制更新**：`task-alignment` / `task-implement` 作为系统 Skill 随版本强制更新，确保你本地的任务对齐和执行逻辑永远与产品同步。

- **内置 MA 小助理升级**：`self-config` Skill 新增任务中心 CLI 操作说明（建任务 / 管想法 / 改配置都可以直接对小助理说），`task-alignment` Skill 补充 AI 讨论路径自动化指令。



---



## [0.1.68] - 2026-04-17



### Added

- **Gemini / Codex 自动继承项目 CLAUDE.md 和 .claude/rules**：切到外部 Runtime 后，AI 也能读到你项目里写好的开发约束和规则文件，不再"失忆"。Codex 走原生配置发现，Gemini 写入合并后的系统提示，零额外配置。

- **外部 Runtime 会话标题自动生成**：之前切到 Gemini / Claude Code / Codex 后，会话标题一直显示默认名。现在会用对应 Runtime 自动生成摘要标题，和内置 Runtime 体验一致。

- **外部 Runtime 冷启动加速（Pre-warm）**：首次发消息前在后台预启动 Runtime 进程，隐藏 10-15 秒的冷启动延迟。

- **Anthropic 模型别名锁定**：新版 SDK 移除了 `claude-sonnet-4-20250514` 等旧 ID 的内置映射，现在 ZhiShi 在启动时主动注入 `sonnet → claude-sonnet-4-20250514` 等别名，子 Agent 指定 `model: "sonnet"` 不再报"模型不存在"。



### Fixed

- **Gemini 长时间工具调用不再误报超时**：之前 Gemini 执行耗时工具（如网络搜索）超过 10 分钟会弹红色错误。现在取消了硬超时，改由无活动看门狗兜底，正常执行不受影响。

- **Gemini Edit 工具结果显示真实 diff**：之前 Gemini 编辑文件后结果栏只显示"Tool executed"，现在正确提取并展示 unified-diff 格式的修改内容。

- **Gemini Read / Grep / Glob 工具结果文案优化**：这些工具的输出由 Gemini 内部消化不对外暴露，之前统一显示"Tool executed"容易误解，现在显示更准确的提示。

- **外部 Runtime 工具调用行在执行中也可展开**：之前工具输入为空时（如 Read），执行期间工具行无法展开、没有箭头，现在执行中即可交互查看。

- **后台任务完成状态显示在正确位置**：之前后台任务完成后状态可能渲染到错误的聊天位置，根因是内部 ID 不匹配，已修复。

- **安全加固**：工作区指令注入增加 symlink 拒绝、文件大小限额、递归深度限制；后台任务状态池增加 LRU 淘汰防内存泄漏；配置变更重启原因可追溯。



---



## [0.1.67] - 2026-04-16



### Added

- **内置 cuse 电脑操作 MCP(macOS / Windows)**:开箱即用的桌面操作工具,让 AI 能直接帮你点鼠标、打字、截屏、在应用之间切换,不再需要手动装任何命令行工具或配置 MCP。首次使用时 macOS 会弹窗申请屏幕录制、辅助功能、Apple Events 权限,授权一次以后持久生效。Linux 暂不支持(工具列表里会自动隐藏)。

- **切到 Gemini / Claude Code / Codex 也能用定时任务、发图、生成图表卡片**:之前这三项能力是 ZhiShi 内置 Runtime 专属,换到外部 Runtime 后就丢了。现在这些 Runtime 也可以创建心跳循环、让 Bot 发图片 / 视频 / 音频、生成可交互的数据图表卡片 —— 和内置 Runtime 体验一致,无缝切换。

- **AI 回答中断时显示原因和行动按钮**:之前 AI "突然停了" 只能干瞪眼。现在会显示具体原因,比如:

  - 对话轮数达上限 → 黄色提示条 + 「新开会话」按钮

  - 上下文装不下了 → 红色提示条 + 说明

  - 图片解析失败 / 模型报错 → 具体错误信息

  - 正常结束或你主动点停止 → 不打扰

- **定时任务支持超长 prompt 从文件读入**:如果你的心跳循环 prompt 很长(几千字起跳),之前只能挤在一行参数里,现在可以写到一个文件里用 `zhishi cron add --prompt-file <path>` 传入,体验参考 `git commit -F`。



### Fixed

- **macOS 点 X 按钮关不掉窗口**:最近几个版本在 macOS 上点窗口左上角的 X 按钮,窗口不会关闭(无论"最小化到托盘"是否开启)。有循环任务时弹出的退出确认框,点"退出"也没反应。本版本修复 —— 之前只能靠 Cmd+Q 或托盘"退出"菜单来关。

- **Claude Code 订阅登录被项目里的 .env 文件破坏**:如果你订阅模式登录了 Claude Code,但打开的项目目录里有 `.env` 文件且含 `ANTHROPIC_API_KEY=sk-ant-your-anthropic-key-here` 这类占位符(比如从 `.env.example` 拷贝出来忘了改),之前会收到"Not logged in · Please run /login"报错。现在会正确忽略这些占位符,你的 Keychain 登录状态不再被破坏。

- **Windows 中文显示为宋体**:中文版 Windows 上,工具调用结果、文件搜索、部分正文区域中文会显示为宋体(SimSun/NSimSun)而非微软雅黑,观感粗糙。根因是字体链里一个容易踩的陷阱,现已修复为正确使用 Microsoft YaHei / YaHei UI。

- **"回复被中断"横幅不再无意义打扰**:之前用户主动点停止、切换 Runtime、配置变更等场景会误触发黄色提示条,现已正确识别这些预期行为不再打扰,但会记录到统一日志便于事后排查。

- **安全加固:发图工具的路径校验**:IM Bot 发图 / 视频 / 音频时对文件路径做了严格的白名单 + symlink 真实路径校验,防御通过 symlink 泄露敏感文件(如 `~/.ssh/id_rsa`)的风险。



---



## [0.1.66] - 2026-04-15



### Added

- **Gemini CLI 加入 Agent Runtime 阵容**:在原有的内置、Claude Code、Codex 之外,新增 Google Gemini CLI 作为第四个可选运行环境。只要你本机装好 `gemini` 并登录过,设置里一键切过去就能用 —— ZhiShi 完全不管 API Key / OAuth,你原来怎么登录的还是怎么用。

  - 支持 Gemini 3.1 Pro、Gemini 3 Flash、Gemini 2.5 Pro 等**当前账户可用的全部模型**,Settings 下拉列表是实时从 Gemini CLI 读出来的,不用手动维护

  - 工具调用(Shell / Read / Edit / Grep / Glob / WebFetch / WebSearch)、思考过程、Token 用量都正常显示,和 Claude Code / Codex 一致

  - 工具 badge 展示 Gemini 的**原始工具名**(比如 `run_shell_command`、`grep_search`),点开看到命令/参数/输出的完整细节,不再是干巴巴的 "Run command"

  - 桌面 Chat、定时任务、IM Bot(微信 / 飞书 / 钉钉 / Telegram) 三条路径全部打通,切换到 Gemini 后所有入口都用它

- **从 GitHub URL 安装技能**:Skills 设置页新增"从 URL 导入"入口,粘贴任意 GitHub 仓库或 npm 包地址就能把对方写好的 Skill 拉到你本地。内置 AI 助手 MA 也能通过 `npx` 等命令直接帮你装技能。

- **聊天内文本查找 (⌘F / Ctrl+F)**:在对话里按快捷键唤起顶部查找栏,高亮所有匹配、方向键切换、回车跳转。作用域仅限当前已加载的消息,全历史搜索仍然用 ⌘K。



### Changed

- **Agent 身份提示现在真实反映当前 Runtime**:AI 回答"你在哪运行?"时会正确说"ZhiShi + Gemini CLI / Claude Code / Codex / 内置 SDK",而不是一律说"基于 Claude Agent SDK"。换 Runtime 后立刻生效。

- **Claude Agent SDK 升级至 0.2.107**:跟进上游修复与稳定性改进。



### Fixed

- **切换 Agent Runtime 后微信 Bot 自动开新对话 + 提示**:当你在 Settings 里把 Agent 的 Runtime 换了(比如 Codex → Gemini),下一条 IM 消息会自动检测并创建一条新对话,微信里会收到 "🔁 运行环境已切换为 XXX,已自动创建新对话 (xxxxxxxx)" 提示,旧历史仍然保留在会话记录里可以翻回来。之前会出现"换了 Runtime 但 Bot 还在用老的"的情况,现在不会了。

- **切回 Claude Code 时微信 Bot 不再报 "Please run /login"**:修复了 CC CLI 在 IM 场景下的一个启动参数导致 OAuth 登录状态被忽略的问题。现在只要你在本机 `claude /login` 登录过,所有入口(Tab / 微信 / 飞书 / Cron)都能正常用。

- **恢复历史 Gemini 会话不再出现"回答复读一次"**:之前加载旧 Gemini 对话会把上一轮的回复当作新消息再显示一次,现已正确识别并过滤回放事件。

- **Gemini 会话空闲超时的吓人报错不再弹**:当 Gemini 进程在两轮对话间被系统回收内存时,不再向用户显示"Gemini process exited with code 137"红色错误,下一条消息会自动无感恢复。

- **权限模式和默认模型显示与实际一致**:之前用 Gemini 时权限下拉栏经常显示 "Default" 但实际跑的是别的模式,现在 UI 和后台统一。切换 Runtime 时持久化的旧值会自动校正到新 Runtime 合法的选项。

- **安装 Skill 的一些边角问题**:修复了从 URL 安装时的 SSRF 风险、部分失败后残留文件、超大 YAML 导致卡住等问题。

- **终端侧栏错误横幅不会被消息完成覆盖**:Agent 报错后的警示条在后续消息写入时仍然保留。



---



## [0.1.65] - 2026-04-14



### Added

- **全文搜索**：⌘F 唤起全局搜索，一次性检索所有历史会话和工作区文件，中文分词支持，长期积累的对话和代码随用随找



### Improved

- **告别长会话/多窗口卡顿**：专门针对"开多个 Tab 跑任务 + 任务完成回来点击"的日常场景做了深度优化，典型的几秒 UI 冻结场景现在都是毫秒级响应

  - 打开含大量截图的历史会话秒开，不再需要等服务端把图片塞进响应体

  - 切换到超长会话（数百条消息）不再卡顿，首屏只加载最近内容，向上滚动按需补齐更早的历史

  - 后台定时任务完成后回到前台，新消息增量追加而不是整段重载，点击立即响应

  - 多窗口同时流式输出时主界面保持流畅



### Fixed

- **打开旧会话不再"闪一下就空白"**：打开某些早期会话时，历史会显示一两秒后又变空白的情况彻底消失，即使底层会话上下文无法恢复，你看到的 14 条/28 条历史也会稳定保留在界面上

- **活跃工作区打开历史会话不再频繁访问后端**：工作区里有 tsc/vite 等后台写文件时，打开一个静态历史会话不再每秒反复刷文件路径检测接口

- **IM Bot 工具调用不再卡住**：IM 场景下 AI 调用工具不再因为没人点权限确认而永久等待，Bot 会自动信任工具并持续响应

- **外部 Runtime 的启动页发送按钮**：使用 Claude Code CLI / Codex CLI 时，启动页发送按钮不再意外置灰

- **代理配置界面不再反复刷新**：填入相对路径代理 URL 时会正确提示而不是触发界面连锁重渲染

- **内嵌浏览器打开失败静默问题**：AI 回复里的链接无法在内嵌浏览器打开时，会明确提示原因而不是无反应

- **Markdown 链接点击稳定性**：链接点击路径的渲染稳定性补齐，点击长对话里的链接不再偶发掉字



---



## [0.1.64] - 2026-04-11



### Improved

- **工作区文件树更稳定**：文件/文件夹拖拽移动保留原有交互体验，并解决多窗口或多标签场景下的界面渲染错误

- **IM Bot 外部 Runtime 体验对齐**：使用 Codex 或 Claude Code CLI 时，Bot 会按当前 Runtime 的模型与权限运行，不再混用内置供应商配置

- **IM Bot 模型与权限指令优化**：`/provider` 会清晰说明当前 Runtime 的供应商管理方式，`/model` 和 `/mode` 可用于查看或切换当前 Runtime 支持的选项

- **日志体积优化**：流式输出和长内容日志更紧凑，排查问题时能保留关键信息并减少冗余刷屏



### Fixed

- **Codex Bot 模型串线**：工作区切到 Codex 后，微信等 IM Bot 不会再把内置模型传给 Codex 导致请求失败

- **外部 Runtime 后台任务一致性**：Codex 与 Claude Code CLI 在 IM、心跳和定时任务入口下会使用一致的 Runtime 配置与权限策略

- **任务列表刷新一致性**：最近任务和后台任务状态刷新更稳定，降低任务状态与实际会话不一致的情况



---



## [0.1.63] - 2026-04-10



### Improved

- **Codex 工具结果展示**：使用 Codex Runtime 时，Bash/编辑/搜索等工具调用现在会显示更完整的过程与结果，命令输出阅读体验更接近终端

- **Bash 卡片样式统一**：外部 Runtime 的 Bash 工具输入和输出统一为终端样式，查看命令与结果更直观



### Fixed

- **Claude 切换提示修正**：切换模型时的“需新开会话”提示只会在真正需要的 Anthropic 会话场景出现，不再在 Anthropic/OpenAI 兼容协议之间误弹

- **Claude 历史签名保护补齐**：切换到受签名历史约束的 Claude 会话时，桌面端、Channel 等不同入口现在都会一致地安全处理历史记录

- **最近任务恢复空白**：使用 Codex 或 Claude Code CLI 时，AI 在后台继续执行期间从最近任务重新打开会话，不会再先看到空白页

- **Codex 首条短回复不再丢失**：Codex 返回很短的文本回复时，聊天页不会再出现消息已保存但界面显示空白的情况



---



## [0.1.62] - 2026-04-10



### Added

- **日志面板搜索**：⌘F 打开搜索，关键词高亮 + 上下跳转，快速定位问题日志



### Improved

- **外部 Runtime 日志诊断**：Claude Code CLI 和 Codex CLI 的日志增加完整参数（模型、工具、token 用量等），排查问题不再需要猜测

- **Runtime 切换稳定性**：切换 Runtime 后旧会话不再错误尝试恢复，已有会话始终使用创建时的 Runtime



### Fixed

- **短回复空白问题**：使用 Claude Code CLI 时，AI 简短回复（如数学计算）偶尔显示空白，现已修复

- **Windows 频繁崩溃**：Windows 用户编辑配置文件后应用反复崩溃（UTF-8 BOM 导致），现已自动兼容

- **外部 Runtime 默认模型**：模型选择器显示的默认模型（如 gpt-5.4）未实际传递给 Runtime，现已修复

- **macOS 外部 CLI 检测**：从 Finder 启动时，NVM/fnm 安装的 claude/codex CLI 检测不到，现已修复



### Security

- **路径遍历防护**：工作区文件读写接口增加路径验证，阻止访问系统敏感目录

- **XSS 防护加强**：AI 回复中的 HTML 预览使用 DOMParser 替代正则清理，Mermaid 图表启用 strict 安全模式

- **OAuth 安全**：Token 端点强制 HTTPS（localhost 除外），撤销授权时尝试服务端 token 撤销



---



## [0.1.61] - 2026-04-09



### Added

- **外部 Runtime 图片支持**：使用 Claude Code CLI 或 Codex CLI 时，现在可以发送图片给 AI，不再提示"没有附带图片"

- **三方供应商工具截图保存**：使用 DeepSeek/Gemini 等三方供应商时，MCP 工具返回的截图/图片不再丢失，自动保存到工作区并告知 AI 路径



### Improved

- **AI 回复排版优化**：Markdown 渲染全面对齐设计规范 — 标题行高、段落间距、代码配色、表格样式、有序列表序号，长文阅读更舒适

- **工作区文件目录统一**：Gemini 生成图片、TTS 音频、工具截图等所有 AI 生成的文件统一放在 `zhishi_files/` 目录下，不再散落在多个顶级目录

- **错误提示优化**：API 临时异常（限流/重试）不再弹出红色错误横幅，只有真正失败时才提示



### Fixed

- **切换 Runtime 后无限弹窗**：切换到 Claude Code/Codex Runtime 后发送消息，反复弹出"此会话由其他 Runtime 创建"对话框并不断开新 Tab

- **外部 Runtime 检测失败**：从 Finder 启动应用时，因系统 PATH 缺少 Homebrew 路径导致检测不到已安装的 Claude Code CLI 和 Codex CLI

- **Markdown HTML 安全加固**：AI 回复中的 raw HTML 现在经过清理过滤，防止潜在的脚本注入风险



---



## [0.1.60] - 2026-04-07



### Added

- **多 Agent Runtime 支持（实验室）**：除内置 Claude Agent SDK 外，可接入 Claude Code CLI 和 OpenAI Codex 作为 AI 运行时。在「关于 → 实验室」中开启后，每个工作区可独立选择 Runtime

- **MCP OAuth 认证**：MCP 工具支持 OAuth 授权流程，设置页自动检测需要认证的工具并引导完成授权



### Improved

- **自定义供应商模型输入**：添加模型时新增「+」按钮，除回车外多一种添加方式

- **子 Agent 设置面板**：模型和权限选择器改为自定义下拉框，Skills 输入支持从可用列表选择

- **启动页 Runtime 适配**：工作区配置了外部 Runtime 时，启动页输入栏自动显示对应 Runtime 的模型和权限选项

- **三方供应商切换保护**：从三方供应商切换到 Anthropic 原生时，弹窗确认并新开 Tab，避免历史消息不兼容



### Fixed

- **AI 思考状态卡住**：AI 思考指示器可能卡住数十分钟不消失（实际后台已完成）。修复了子 Agent 思考块未正确关闭、turn 边界遗漏清理等多个根因

- **QR 登录空白页**：OpenClaw 插件扫码登录时，wizard 步骤冲突导致页面空白

- **三方供应商思考签名污染**：使用 Gemini 等思考模型时，签名字段污染 SDK 历史导致后续请求报错



---



## [0.1.59] - 2026-04-04



### Added

- **内嵌浏览器**：Chat 分屏新增网页预览面板，AI 消息中的链接和 HTML 文件优先在应用内打开。支持前进/后退/刷新、地址栏编辑导航、在系统浏览器中打开

- **HTML 实时预览**：点击工作区 .html 文件直接渲染预览，工具栏一键切换「编辑源码 ↔ 网页预览」，编辑自动保存后预览同步刷新

- **模型管理面板**：供应商设置新增统一模型管理入口，支持从 API 自动发现可用模型、设置首选模型、删除/添加模型

- **工作区使用指南**：支持 INTRODUCTION.md 文件，新建对话时自动展示 Agent 使用说明

- **群聊智能回复**：群聊消息注入发送者、时间戳、@提及标记，AI 能区分多人对话并按需回复

- **文件树拖拽分栏**：工作区文件树与 Agent 能力面板支持上下拖拽调整比例



### Improved

- **Cmd+W 层级关闭**：关闭快捷键按层级递进（弹窗 → 分屏面板 → 标签页 → 启动页），不再意外退出程序

- **弹窗交互优化**：所有弹窗遮罩层改用 mouseDown 关闭，防止选中文字拖拽到外部时意外关闭面板

- **后台任务通知**：后台任务完成后在对话中插入状态卡片，消除 AI "自说自话" 的困惑感

- **Permission Mode 同步**：Plan 模式等权限切换在前后端实时同步，UI 开关始终反映实际状态



### Fixed

- **MCP 工具卡死**：停止响应后 MCP 工具可能挂起长达 10 分钟。现在 3 秒内强制终止

- **飞书群聊消息路由错误**：群聊回复发送到私聊、群消息被策略拦截、群组自动发现重复等系列问题

- **MCP 配置加载崩溃**：config.json 中数组字段类型异常时不再报 TypeError

- **OpenClaw 通道名称**：Bot 显示名改用 Agent 名称替代 npm 包名

- **Thinking 计时器泄漏**：历史消息的思考时间指示器不再永久运行



---



## [0.1.58] - 2026-04-02



### Fixed

- **飞书 Bot 不回复**：飞书 Bot 收到消息后无任何回复，由上一版修复企微时引入的回归问题导致

- **Windows 更新失败**：更新或卸载时因 node.exe 文件锁导致安装器报错



---



## [0.1.57] - 2026-04-02



### Added

- **内嵌终端**：Chat 页面右侧新增分屏终端，无需切换窗口即可执行命令。支持日间/夜间主题自动切换、Tab 切换时状态保持、Shell 退出自动清理

- **代码编辑**：文件预览支持直接编辑并自动保存，体验接近 VSCode

- **企业微信 Bot**：新增企业微信渠道，支持扫码和手动配置两种创建方式

- **更新进度可视化**：应用更新下载时显示进度百分比和进度条

- **快速求助**：AI 出错时，错误横幅新增「召唤小助理」按钮，一键跳转诊断



### Improved

- **文件预览升级**：预览器从 react-syntax-highlighter 升级至 Monaco Editor，语法高亮更准确，大文件性能更好

- **交互反馈**：所有按钮和列表项点击时统一添加了微缩反馈动效



### Fixed

- **应用冻结**：快速切换 Tab 时可能触发端口竞态导致应用卡死最长 5 分钟

- **MCP 工具崩溃**：添加与 SDK 保留名同名的 MCP 工具（如 computer-use）会导致 session 反复崩溃重启

- **代理环境联网**：使用系统代理时 MCP 子进程无法访问网络

- **供应商验证**：硅基流动等供应商验证超时或报 400 错误

- **企微插件崩溃**：企业微信插件因 runtime 上下文缺失导致消息收发失败

- **SSE 重连重复**：重连后 AI 思考过程内容重复显示

- **Windows 终端无法使用**：内嵌终端在 Windows 上降级到 cmd.exe，所有 Unix 风格命令（ls/pwd/clear 等）均无效。修复 shell 检测链加入 PowerShell 5.1（Windows 自带）

- **终端中文字体**：终端字体栈缺少中文字体，Windows 中文显示为宋体。补充 PingFang SC / Microsoft YaHei

- **终端标题 Windows 路径**：标题栏路径分割未处理反斜杠，Windows 下显示为 `~/C:\full\path`



---



## [0.1.56] - 2026-03-30



### Added

- **分屏文件预览**：点击工作区文件在右侧分屏打开预览（支持代码高亮、Markdown 渲染、编辑），默认开启，可在设置中关闭

- **目录树吸顶**：深度浏览文件时，父目录固定在顶部显示（最多 3 层），点击可收起

- **工作区悬浮模式**：窄屏或分屏时，工作区文件列表变为右侧悬浮抽屉，不再挤压对话区域



### Improved

- **停止按钮响应提速**：从最慢 25 秒缩短到 5 秒，MCP 工具卡死时也能可靠终止

- **飞书插件工具完整性**：修复 OAuth 授权失败导致 19/34 个工具被静默过滤的问题

- **全屏预览加宽**：文件预览弹窗显示面积增大，减少两侧空白

- **右上角入口**：「反馈」改为「小助理」，更贴合产品定位



### Fixed

- **MCP 工具调用永久挂起**：Playwright 等 MCP 工具无响应时，10 分钟后自动终止并提示用户重试，Stop 按钮也能可靠恢复会话

- **第三方供应商报错**：硅基流动等 Anthropic 协议供应商因 thinking 参数不兼容导致 400 错误



---



## [0.1.55] - 2026-03-29



### Added

- **Generative UI**：AI 可以在对话中生成交互式可视化组件（图表、表单、仪表盘等），支持流式渲染，对话即应用

- **MCP 工具名称优化**：工具列表显示来源 MCP 服务名称和彩色图标，一眼区分工具归属



### Improved

- **Widget 渲染体验**：骨架屏 shimmer 动画 + 基于实际高度的智能展开，消除加载跳动

- **定时任务管理**：Agent 设置页只显示活跃任务并按时间倒序；Launcher 点击执行历史可直接跳转到对应对话



### Fixed

- **对话历史丢失**：Rewind（时间回溯）后产生的新对话不会出现在历史列表，即使手动命名也找不到。同时加固了历史索引文件的写入安全性，防止异常中断导致数据丢失

- **应用启动闪断**：Windows 上启动时健康检查过于激进，误判正在初始化的后台服务为异常并强制重启，导致短暂的功能不可用



---



## [0.1.54] - 2026-03-28



### Added

- **定时任务结果投递到 IM**：桌面端创建的定时任务执行完成后，可将结果自动发送到飞书、微信等 IM 渠道，不再需要打开客户端查看

- **无限循环任务**：新增 Ralph Loop 模式 — 任务完成后自动触发下一次执行，失败时自动退避等待，适合需要持续运行的场景

- **文本选中操作**：选中 AI 回复中的文字，弹出「引用」和「深入讲讲」快捷操作

- **对话导出**：历史记录中支持将任意对话导出为 Markdown 文件

- **IM 即时反馈**：IM Bot 收到消息后立即显示「思考中…」提示，用户不再面对长时间的空白等待

- **系统消息标记**：对话中来自定时任务和心跳的系统消息会显示来源标签，便于区分

- **超长消息折叠**：过长的用户消息自动折叠，点击即可展开查看完整内容



### Improved

- **Claude Agent SDK 升级至 0.2.84**

- **网络代理**：未配置代理时自动继承系统网络设置（如 Clash 全局代理），不再强制直连

- **目录树刷新**：文件变化实时推送更新，不再依赖 2 分钟轮询

- **MCP 环境变量**：支持同时填写变量名和值后一步添加，增加重复检测

- **OpenClaw 插件兼容**：全量覆盖 SDK 154 个子模块，社区插件不再因缺少模块而崩溃



### Fixed

- **时间回溯失败后 UI 不回滚**：后端回溯失败时前端消息列表恢复到回溯前状态

- **新建 IM Bot 报「模型不可用」**：首次启动时缺少默认供应商配置

- **Agent 页面定时任务不显示**：桌面端创建的任务在 Agent 设置页无法看到

- **MCP 工具配置错误导致全部 MCP 不可用**：单个 MCP 配置出错不再影响其他工具

- **AI 不知道当前时间**：系统提示词引导 AI 主动获取时间信息



---



## [0.1.53] - 2026-03-26



### Added

- **三方供应商子 Agent 模型别名映射**：通过 `ANTHROPIC_DEFAULT_SONNET/OPUS/HAIKU_MODEL` 环境变量 + OpenAI Bridge `modelMapping`，子 Agent 指定 `model: "sonnet"` 时自动映射到供应商模型（如 `deepseek-chat`），不再发送 raw `claude-*` 导致卡住

- **OpenClaw plugin shim 升级至 3.22 兼容级别**：新增 `channel-config-schema`、`channel-contract`、`command-auth`、`core`、`infra-runtime`、`plugin-entry`、`text-runtime` 7 个 shim 模块，解决微信插件 v2.0.1 启动 crash

- **SSE Last-Value Cache**：新客户端连接 SSE 时立即 replay 缓存的 `chat:status`，Tab 中途接入 IM 运行中的 session 不再短暂闪过 idle 状态

- **Boot Banner**：应用启动和 Sidecar 创建时输出 `[boot]` 单行自检信息（版本/OS/Provider/MCP/Agent/Cron 数量），`grep '[boot]'` 即可获取完整环境

- **`system_binary` 模块**：集中系统工具查找（taskkill/pgrep/wmic），pit-of-success 模式



### Improved

- **统一日志降噪**：SSE 流式事件静默、Health Check 静默、HTTP 路由高频路径静默、SDK message 去重（摘要替代完整 JSON）、bun-out 彻底去重（Bun logger 初始化后停止 stdout 捕获），日志信噪比从 36% → ~85%

- **插件刷新并行**：多个 Bot 刷新按钮可同时点击，互不影响

- **供应商设置 UI**：`maxOutputTokensParamName` 改用 Select 下拉；原生 select 替换为 CustomSelect 统一设计系统



### Fixed

- **Rewind 死锁**：`forceAbortCurrentTurnAndRecover` 不再 eager pre-warm，消除 `await sessionTerminationPromise` 永久阻塞；所有 6 处 await 加 10 秒超时兜底

- **Rewind 失忆**：`startStreamingSession` 的 `currentSessionUuids.clear()` 改为仅非 resume session 执行，关闭 Tab 重开后 rewind 保留上下文

- **IM Bot / Cron "Not logged in"**：pit-of-success 架构修复，订阅模式 Sidecar 不再误注入三方 Provider 环境

- **自定义供应商 modelAliases 默认值**：无配置时自动用 `primaryModel` 兜底

- **旧版内置飞书入口隐藏**：聊天机器人 Bot 页面移除旧版飞书卡片（已被 OpenClaw 官方插件替代）

- **插件更新 icon 闪烁**：刷新时保持平台 icon 不变，仅首次安装显示 loading

- **Agent 工具样式**：复用 Task 子 Agent 样式，显示 `subagent_type` + `description`



---



## [0.1.52] - 2026-03-24



### Added

- **OpenAI Bridge `maxOutputTokensParamName` 配置**：用户可选 `max_tokens`（默认，兼容 DeepSeek/Qwen 等）、`max_completion_tokens`（OpenAI o1/o3/GPT-5、vLLM）、`max_output_tokens`（Responses API），UI 改为接口格式 + key-value 联动形式

- **Bridge `supports_edit` 能力自适应**：从 Plugin `/capabilities` 接口读取 `edit` 能力，不支持编辑的插件（如微信）自动跳过 draft+edit 流程，一次性发送完整消息

- **单实例 PID lock file**：`~/.zhishi/app.lock` 防止 macOS 自动重启导致生产版与 debug 版双实例冲突

- **`app_dirs` 模块**：集中管理数据目录路径 `zhishi_data_dir()`，预留未来 dev/prod 隔离扩展点



### Fixed

- **OpenAI Bridge 兼容性**：不再默认转发 `max_tokens`/`temperature`/`top_p`/`stop`，解决 OpenAI 推理模型（o1/o3/GPT-5）返回 400 的问题

- **微信 Bot 长文丢失**：finalize 检测到 501 时发送完整消息替代静默丢弃，用户不再只看到前 50 字符

- **Session Sidecar SSE 自动恢复**：系统休眠/crash 后 Tab 不再永久 loading

- **定时任务"仅一次"模式显示错误**：StatusBar/Overlay 未读 schedule 字段导致显示为"每 30 分钟"

- **飞书 Bot 输出中断**：`capabilities.edit` 从 `editMessage` 函数存在性推导，飞书不再被误判为不支持编辑

- **时间回溯丢失 Session 上下文**：从磁盘消息种子填充 `currentSessionUuids`，pre-warm 窗口期 rewind 不再创建空 session



---



## [0.1.51] - 2026-03-24



### Added

- **MCP OAuth 规范完整实现**：零配置授权 + Token 生命周期管理（发现、注册、PKCE 授权、刷新、撤销），支持 OAuth 2.1 保护的远程 MCP Server

- **浏览器并发隔离**：Playwright isolated 模式 + storage-state 持久化，多 Session 独立 cookie/登录态

- **CLI 模式**：Tauri 二进制支持 CLI 参数（`zhishi --help/status/mcp/model/cron/plugin`），修复 Issue #43 所有子命令无输出

- **Admin API 完整性补齐**：定时任务（cron）8 个路由、OpenClaw 插件管理 3 个路由、Agent 运行时状态、版本信息——CLI 管理通道与 GUI 对等覆盖

- **SDK shim 全面补齐**：openclaw plugin-sdk 从 5 个 → 16 个 shim 模块，覆盖 lark 插件新版所有依赖

- **浏览器模式选择器**：Playwright 设置面板支持 isolated/persistent 模式切换 + cookie 管理 UI



### Improved

- **Helper 小助理元认知升级**：CLAUDE.md 新增管理通道架构图、CLI 能力域表格、配置修改用 CLI 原则；self-config/support skill 触发优化

- **插件安装 UI**：Bot 图标安装时保持稳定（半透明 + 叠加 spinner），不再整个替换为 loading



### Fixed

- **微信 Bot 短消息重复发送**：Bridge finalize_message 对 501 Not Implemented 的 fallback 重发问题，改为结构化 status code 匹配

- **插件 restart 卡住 3 分钟**：heartbeat 持 router 锁调 ensure_sidecar 阻塞 shutdown，改为 abort() 立即释放锁

- **飞书插件启动失败**：SDK shim 缺 channel-status + tool-send 等模块 + exports 白名单未注册

- **飞书群聊历史丢失**：reply-history shim 的 buildPendingHistoryContextFromMap 未正确委托，recordPendingHistoryEntry 未读 params.entry

- **Intel Mac Node.js 架构不匹配**：构建脚本按目标架构下载对应 Node.js

- **MCP OAuth 安全修复**：TOCTOU 竞态、dead code、缓存一致性、并行刷新 token

- **bridge-tools 误报 ERROR**：微信等不提供 MCP 工具的插件，日志从 warn 降为 log

- **ADMIN_AGENT_VERSION 未 bump**：新增禁止规则——修改 helper 后必须 bump 版本



---



## [0.1.50] - 2026-03-23



### Added

- **Session Sidecar 健康监控**：15 秒间隔检测死掉的 Session Sidecar（Tab/Cron/IM），自动重启并保留 owner 关联，recovery queue 机制确保重启失败后不丢失跟踪

- **Agent Channel 健康监控**：30 秒间隔检测 Error/Stopped 的 IM Bot Channel，自动从磁盘配置重建，支持指数退避（30s→300s）和 orphaned channel 重试

- **IM 发送诊断日志**：Bridge adapter 4 个发送函数 + stream_to_im 全链路约 50 处静默 `let _ =` 改为带上下文的 `ulog_warn` 日志

- **QR 登录状态展示**：Channel 详情页 QR 区域在已登录时显示绿点 + accountId + "重新扫码"按钮



### Fixed

- **微信 QR 重新登录后消息不回复**：sendText/sendMedia 闭包捕获了 loadPlugin() 时的局部 `account` 变量，QR 重登录更新 `currentAccount` 后闭包仍用旧 token，改为引用模块级 `currentAccount`

- **微信图标**：替换手绘 SVG 为真实微信 App 圆角矩形 PNG 图标



---



## [0.1.49] - 2026-03-23



### Added

- **AgentConfig 通用化架构**：每个工作区自动创建 basicAgent，AgentConfig 成为 model/provider/permissionMode/MCP 的单一数据源，Tab 输入栏与 Agent 设置面板双向同步

- **Plugin Bridge 附件传递**：支持图片/文件/语音/视频在 IM 和 AI 之间双向传递

- **Self-Config CLI**：内置 `zhishi` CLI 让 AI Agent 通过 Bash 自主配置 MCP/Model/Agent

- **QR 扫码登录**：Channel 详情页支持 QR 扫码登录（微信等 OpenClaw 插件）

- **Cron 跨 Channel 投递**：桌面端创建的定时任务可发送结果到 IM Channel

- **Sidecar 自解析架构**：消除 IM Bot 对物化视图的依赖，Sidecar 启动时自行解析 AgentConfig

- **运行时 fallback 链**：Bun/Node.js 每个场景增加系统级兜底

- **微信 OpenClaw 插件支持**：npmSpec 清洗 + SDK shim 补全 + QR 扫码登录



### Improved

- **Claude Agent SDK 升级**：0.2.45 → 0.2.80，适配新功能

- **Node.js 运行时优先级翻转**：系统 Node.js 优先（用户维护、npm 更可靠），内置兜底

- **Helper 小助手增强**：self-config Skill 自动同步 + 行动优先原则 + description 精准化

- **model add/remove**：支持通过 CLI 添加/删除自定义模型供应商 + 完整 mcp test/model verify



### Fixed

- **删除当前 session 后断联**：resetSession 不再清空 sessionId，避免 Tab 与 Sidecar 失联

- **安全修复（cross-review）**：路径穿越 + 原型污染 + CLI flag 泄漏 + 6 项安全修复

- **IM Bot 供应商被 Heartbeat 重置**：4 项 provider 迁移修复

- **心跳误报 + 错误螺旋**：HEARTBEAT_OK 误报 + 连续失败后 IM 暂停通知

- **Rewind/Fork 修复**：UUID 校验 + JSONL 持久化不同步 + fork UUID 校验误判

- **QR 登录全链路修复**：sessionKey 透传、CSP 图片策略、超时自动重试、凭证持久化

- **Plugin Bridge 协议对齐**：gateway context 补全 + isConfigured 签名修正 + MIME 类型处理

- **工作区卡片 channel tag**：统一短名称显示，与最近任务一致

- **SDK 0.2.80 兼容**：exports 限制导致 cli.js 解析失败

- **飞书用户名**：优先 nickname 显示



### Security

- 路径穿越防护、原型污染防护、CLI flag 泄漏修复



### Hotfix

- **微信 Bot 回复丢失**：stub dispatcher 空函数被误判为真实协议回调 + mid-turn injection 时 imCallbackNulledDuringTurn 未重置导致 SSE 事件被过滤（Windows 特有时序触发）

- **Channel 崩溃后无法重启**：Bridge 进程死亡后 channel 条目未从 HashMap 移除，dedup 检查误判为 "already running"，Error/Stopped 状态现允许重启

- **微信向导多余 BIND 口令**：QR 登录插件不再显示 BindCodePanel，替换为"扫码即可使用"提示

- **Channel 详情页已绑定用户为空**：QR 登录 dmPolicy=open 不需要白名单，UI 对齐



---



## [0.1.46] - 2026-03-20



### Improved

- **插件安装兼容性**：OpenClaw 插件安装从 Bun 切换到内置 Node.js (npm)，解决 Windows 上部分 npm 包安装失败的问题。Bun 保留为 fallback

- **内置 Node.js 升级**：v22.16.0 → v24.14.0 (最新 LTS)，支持要求 node >=24 的 npm 包

- **智能起名 prompt**：增加显式生成指令，防止模型输出元指令（如"对话标题应该是什么"）作为标题



### Fixed

- **Fork 按钮流式不可见**：assistant 消息的 sdkUuid 未通过 SSE 广播到前端，且 `chat:message-sdk-uuid` 事件未注册 SSE 白名单导致前端静默丢弃。通过 message-complete 事件捎带 sdkUuid 绕过前后端消息 ID 不匹配

- **npm postinstall 失败**：插件安装时 npm 子进程的 PATH 未包含内置 Node.js 目录，导致 postinstall 脚本 `node: command not found`

- **Settings 页面 macOS 无法滚动**：flex 行布局中右侧内容区缺少显式高度声明，WebKit 不触发 overflow 滚动

- **proxy 注入逻辑重复**：提取 `apply_proxy_env()` 共享函数，bridge spawn 和 npm install 统一使用



---



## [0.1.45] - 2026-03-20



### Added

- **Session Fork（会话分支）**：从任意助手消息创建会话分支，类似 git branch，在已有对话的任意节点分叉出新方向，原对话不受影响

- **消息列表虚拟化**：使用 react-virtuoso 替代平铺渲染，支持上百轮长对话不卡顿，自动跟踪滚动 + 用户滚离底部自动停止跟踪

- **SOCKS5 代理支持**：自动检测 socks5:// 代理并启动 HTTP-to-SOCKS5 bridge，解决 Bun/Node.js 不原生支持 SOCKS5 的问题

- **MCP OAuth 2.0 授权**：支持需要 OAuth 授权的 MCP Server，自动发现、授权码流程（含 PKCE）、Token 持久化与自动刷新

- **Bridge 群聊完整支持**：飞书插件群聊元数据透传、群名显示、引用回复、群系统提示注入，群聊体验与私聊对齐

- **Tool Result 展示优化**：Bash 输出终端风格渲染、JSON 自动解析高亮、Read/Grep/Glob 结果结构化展示、超长内容限高可展开



### Improved

- **智能起名准确度**：从 1 轮对话就起名改为 3 轮对话后触发，基于多轮上下文提炼主题，禁止摘抄原文，标题更准确。1-2 轮对话显示用户消息截取

- **预设供应商模型显示**：模型标签显示真实模型 ID（如 `kimi-k2.5`）而非友好名（Kimi K2.5），避免用户填错模型名

- **超长图片处理**：统一 1568px 阈值，超长图按 1:2 比例切片上传，图片处理失败时通知用户而非静默丢弃



### Fixed

- **自主操作权限**：Heartbeat、定时任务、记忆更新统一使用 fullAgency 权限，不再因无人审批导致 Bash 等工具 10 分钟超时后被拒绝

- **记忆更新打断用户对话**：记忆更新前检查 session 最近 15 分钟是否有用户活动，活跃的 session 推迟 15 分钟后重试

- **飞书 Bot 消息分发崩溃**：dispatch 函数缺少返回值导致解构 null 报错

- **飞书群聊 isMention 误判**：默认值从全局 true 改为按 chatType 区分（私聊 true、群聊 false）

- **群聊权限命令失败**：群内 /allow、/block 等权限命令未查询 ManagedAgents，显示 "Bot not running"

- **未配置供应商时误导**：移除默认 fallback 到 Anthropic 订阅的逻辑，避免未登录用户看到 "need to log in" 错误

- **IM 定时任务立即执行失败**：cron 工具 `run_now` 未正确路由到执行端点

- **飞书消息投递失败**：Plugin Bridge 消息发送路径修复



---



## [0.1.44] - 2026-03-18



### Added

- **双运行时架构**：内置 Node.js 运行 MCP Server / 社区 npm 包，Bun 运行 Agent Runtime / Sidecar。用户无需自行安装任何运行时。PATH 注入优先级：bundledBun → bundledNode → ~/.zhishi/bin → 系统路径

- **OpenClaw 插件工具动态透传**：Bridge MCP handler 动态发现插件注册的工具，通过 im-bridge-tools 创建 SDK MCP server 透传到 AI，支持工具组过滤与 ownerOnly 权限控制

- **OpenClaw 插件斜杠命令**：Rust 层路由插件注册的 `/feishu auth`、`/feishu_diagnose` 等命令，/help 中展示并翻译为中文

- **飞书自动 OAuth 授权**：工具返回 `need_user_authorization` 时自动触发授权卡片，用户无需手动发送 `/feishu auth`



### Improved

- **飞书流式响应速度**：CardKit streaming 节流从 100ms 提升到 500ms，减少 5 倍 API 调用量，响应延迟从 15 秒降至 ≤5 秒

- **Channel 模型选择器**：增加「默认（继承 Agent）」选项，Channel 可不指定独立模型

- **Channel AI config 持久化**：写入 agentConfig.overrides，重启不丢失



### Fixed

- **飞书流式内容三倍重复**：`mergeStreamingText()` 的 append fallback 在 AI 中途切换 Markdown 格式时触发拼接，改为 `return next`（累积文本总是最新权威版本）

- **Pre-warm 竞态导致消息孤立**：`schedulePreWarm` 从 stale await 改为递归重试 + enqueueUserMessage 安全网 + interruptCurrentResponse 孤立队列清理

- **Stop 按钮 UI 卡死**：`alreadyStopped` 分支 flushSync 重置 isLoading/isStreamingRef

- **Tab 加入已完成 IM 会话时 isLoading 卡住**

- **Bridge 工具组匹配 403**：从精确 key 匹配改为前缀推断

- **OpenClaw execute 参数顺序 + 返回值格式**

- **ownerOnly fail-closed**：无白名单 = 无 owner，非 owner 调用 ownerOnly 工具被拒绝

- **群聊 mention 门控**：插件斜杠命令绕过 mention 检查（与内置 /help /model 一致）

- **macOS 构建 Node.js 二进制签名**：补充 TCC/notarization codesign

- **Memory Update toggle 尺寸**：与 Heartbeat toggle 统一



---



## [0.1.43] - 2026-03-17



### Added

- **记忆自动更新**：Agent 在夜间窗口（默认 00:00-06:00）自动对工作区内所有达标 session 执行 UPDATE_MEMORY.md 中的记忆维护指令。支持配置更新间隔（24/48/72h）、触发阈值、时间窗口。搭载心跳周期检查，tokio::spawn 独立批次任务，同 Agent 内串行、不同 Agent 间并发

- **Query Navigator**：Chat 页面右侧浮动导航器，快速跳转 session 内的用户 query。未 hover 时显示微弱横杠指示，hover 展开文字面板（backdrop-blur + 渐隐遮罩），点击平滑滚动到对应消息。IntersectionObserver 跟踪当前可视区 query

- **工作区文件读写命令**：新增 `cmd_read_workspace_file` / `cmd_write_workspace_file` Rust 命令，绕过 Tauri fs plugin scope 限制，支持任意上下文（Tab/Launcher/Settings）读写工作区文件



### Improved

- **HEARTBEAT 机制对齐**：心跳 prompt 增加 `<system-reminder>` 外层包裹、YAML frontmatter 剥离、自动创建的 HEARTBEAT.md 带 description 说明

- **夜间模式**：全量 CSS Token 化 + "暖夜"主题

- **活跃中筛选**：增加 48h 时间门控，防止遗留 IM session 永久出现在活跃列表



### Fixed

- **系统注入消息隔离**：HEARTBEAT/MEMORY_UPDATE 等系统消息不再覆盖 session 的 lastMessagePreview 和 lastActiveAt

- **OpenClaw 插件显示名**：session 列表标签优先使用 PLATFORM_DISPLAY_NAMES（"QQ"而非"QQ Bot"），与 Agent 设置保持一致

- **MCP warmup 退出码**：非 0/1 退出码一律 warmup_failed；'not found' 关键词收紧为 'package not found'/'module not found'

- **BugReportOverlay**：排除 invalid 状态的 provider

- **BlockGroup hasTextAfter 死 prop 清理**

- **Launcher patchProject 类型还原**：`Record<string, unknown>` 改回 `Partial<Omit<Project, 'id'>>`

- **SimpleChatInput provider helpers**：从 render body 提取到 module-level 纯函数

- **超长 session 加载不滚动到底部**

- **Chat header 渐变阴影暗色模式适配**

- **Agent 设置图标 dark mode 反色**

- **WebView 心跳健康监测误判**：移除（macOS App Nap 导致误判自动重载）



---



## [0.1.42] - 2026-03-16



### Added

- **定时任务能力升级**：支持独立创建定时任务（从任务中心/首页直接创建，无需先打开 Chat）、三种调度类型（固定间隔/Cron 表达式/一次性）、执行模式选择（新开对话/连续对话）、可视化调度构建器、执行历史查看

- **定时任务详情页编辑模式**：点击编辑切换为内联编辑视图，支持修改调度计划、结束条件、通知设置

- **Chat 定时面板改造**：执行模式选择 + 三种调度类型 + 新开对话路径

- **飞书官方 OpenClaw 插件接入**：CardKit Streaming、工具桥接（多维表格/日历/任务/群聊等 25 个工具）、SDK Shim 兼容层

- **Tab 状态指示器**：运行中/思考中圆点 + 自定义 tooltip + 通知点击自动跳转

- **WebView 崩溃保护**：React Error Boundary 兜底白屏崩溃



### Fixed

- **Windows 白屏死循环**：agent.channels undefined 导致 React 崩溃 → 错误边界卸载 App → cleanup 杀 sidecar → 死循环。防御性归一化 + 移除 useEffect cleanup 中的 stopAllSidecars

- **定时任务 loading 卡死**：Cron 执行改用 fullAgency 权限，避免 Bash 等工具 permission request 在无人值守时永远阻塞

- **定时任务创建后列表不刷新**：RecentTasks 传 onCreated 回调给 TaskCreateModal

- **im-cron 跨 workspace 安全漏洞**：添加 verifyTaskOwnership 校验，防止跨 session 修改/删除其他工作区的任务

- **CronTaskSettingsModal executionTarget 重置**：从 initialConfig 初始化，防止重开 modal 时静默重置

- **CronTaskDetailPanel 缺 isMountedRef guard**：4 个 async handler 添加 unmount 保护

- **无效 Cron 表达式可提交**：cron 表达式格式验证加入 errors

- **通知导航 hijack**：timeout 从 10s 缩至 2s，仅 hidden→visible 转换时消费

- **CustomSelect dropdown 滚动脱离**：添加 scroll/resize 事件监听动态更新位置

- **「允许 AI 自主结束任务」选项隐藏**：永久运行模式下也显示该选项

- **/new 后飞书 Bridge 工具丢失**：IM context（im-media/im-bridge-tools）改为 Sidecar 级别生命周期，不在 session 结束时清除

- **IM Bot provider 不同步**：patchAgentConfig 自动解析 providerEnvJson + AgentInstance 初始化补全

- **飞书插件消息处理崩溃**：compat-runtime 补全 config/logging/system 模块

- **Bridge 进程不使用代理配置**：导致飞书 API 超时

- **CardKit streaming 400 错误**：withReplyDispatcher 返回值修复

- **IM Bot idle collector 误杀长任务 sidecar**



### Changed

- **「循环」文案统一改为「定时」**

- **添加 IM Bot 选择平台隐藏内置飞书**：由官方插件版本替代

- **任务中心 tag 文案统一**：Feishu→飞书、QQ Bot→QQ，与 Agent 工作区一致



---



## [0.1.41] - 2026-03-14



### Added

- **Agent 中心架构升级**：IM Bot 中心架构全面升级为 Agent 中心架构，数据模型迁移、Rust 层重构、UI 改造三阶段完成。旧版 ImBotConfig 自动迁移为 AgentConfig，按工作区聚合、保留 bot ID 作为 channel ID

- **供应商子 Agent 模型别名映射**：解决 SDK 内置子 Agent 硬编码模型问题，支持自定义供应商模型别名

- **文件预览器增强**：空文档占位提示与编辑入口、二进制黑名单判断替代文本白名单、createPortal 修复滚动穿透

- **文件树图标 + 拖拽移动**：基于 @dnd-kit 重构，替换 HTML5 DnD

- **Launcher 主动 Agent UX 改进**：卡片展示 channel 状态标签、心跳图标、Agent 设置快捷入口



### Fixed

- **Windows 标题生成 404** (#23)：双层修复 — (1) generateSessionTitle 改用 Tab-scoped API 替代 Global Sidecar；(2) pre-warm 竞态导致 system_init 永不 replay，前端 sessionId 停留在 pending 占位符

- **fullAgency 模式下工具仍请求权限**：permissionMode/model 跟踪变量在 session abort 期间丢失，收窄更新范围至 abort 场景

- **Gemini thinking 模型 400 错误** (#22)：thought_signature 持久化 + 双位置归一化 + direct/extra_content.google 同步

- **定时任务系统休眠后延迟数小时触发**：改用 wall-clock 轮询替代 setInterval

- **后台 Agent 子任务完成后 UI 状态不更新**

- **AI 小助理面板**：模型下拉被遮挡（移除 overflow-hidden）、底部圆角溢出、右键选中文本

- **session 加载时消息跳动 + 空白屏优化**

- **OpenClaw 插件更新后版本号消失 + 自动重启相关 Bot**

- **Tray 退出改为 app.exit(0)**：不再绕行前端 WebView

- **Windows VM bun 崩溃**：切换 baseline 构建 + 系统 fallback

- **v0.1.41 技术债清理 (TD-1 ~ TD-6 主体)**：消除 IM Bot 兼容层，start_channel 提取、agent: session key 激活、健康文件路径迁移、shim 删除、ImSettings 移除



### Changed

- **关于页面排版优化**：产品描述改为「开发者来信」风格

- **「心跳循环」更名为「循环」**：图标换为 Timer

- **「项目设置」统一更名为「Agent 设置」**

- **Tauri crate 升级**：2.9.5 → 2.9.6



---



## [0.1.40] - 2026-03-10



### Added

- **飞书 Card Kit v2.0 原生渲染**：含表格或代码块的消息自动使用 Interactive Card 发送，飞书客户端原生渲染 markdown 表格和代码高亮

- **Global Sidecar 健康监控**：后台进程死亡自动重启，前端日志熔断器防止刷屏



### Fixed

- **钉钉/飞书 WS 连接因 NAT 静默断开频繁重连**：新增客户端 ping（30s 间隔）保持 NAT 映射存活

- **IM Bot 会话中断**：健康检查误判 + interrupt 超时级联故障修复

- **AI 回复结束后页面跳动**：spacer 收缩动画优化 + AssistantActions 延迟渲染

- **Windows 首次安装后 SDK 找不到 bun/git**：bun.exe 别名 + Git PATH 发现 + 重复 PATH 去重

- **Markdown 表格内 inline code 占位符未还原**（显示 ◆CODE{n}◆）

- **rewind 阻塞 103 秒**：5s 超时 + 图片 MIME type 丢失修复

- **飞书 Card 表格内加粗标记未渲染**：发送前 strip 表格行内 `**` 标记

- **Sidecar 指数退避溢出**：连续失败 61 次后 panic，改用 saturating 算术

- **Windows portable 构建 bun.exe 过期**：始终覆盖确保版本一致

- **API watchdog 误杀复杂任务**：超时从 5 分钟放宽至 15 分钟



### Changed

- **流式首发攒句优化**：累积到标点或 20 字后才首发，避免单字闪烁

- **移除 ZenMux 预设 zenmux/auto 模型**



---



## [0.1.39] - 2026-03-10



### Added

- **对话流内联 TTS 音频播放** (#14)：TTS 工具结果支持内联播放/暂停控件，音频文件存储到工作区 `zhishi-generated/` 目录

- **思考中实时显示已用时间**：思考过程中显示 "思考中… (3s)"，完成后显示 "思考了 5s"

- **API 响应超时 watchdog**：检测 Sidecar 响应超时并提供中止选项



### Fixed

- **Spacer 收缩跳动**：CSS transition 改 JS RAF 动画，每帧检测 scrollTop 位置，消除自动滚动时的视觉抖动

- **Markdown 预处理破坏 GFM 表格**：含 `#` 的单元格被误判为标题

- **CSS 变量未定义**：`--accent-hover` → `--accent-warm-hover`

- **watchdog 空闲后误触发**：abort handler 增加 `signal.aborted` 前置检查

- **`zhishi-generated/` 目录自动创建 `.gitignore`**：防止误提交生成文件

- **思考完成后始终显示耗时秒数**：不足 1s 时显示 1s

- **Windows asset 协议兼容**：convertFileSrc + CSP `https://asset.localhost`



### Changed

- **音频播放器重构**：toggleAudio 移入 singleton、AudioState 去重、watchdog 可读性改进

- **TTS/图片生成文件存储重构**：统一存储到工作区 `zhishi-generated/` 目录



---



## [0.1.38] - 2026-03-09



### Added

- **OpenClaw Channel Plugin 兼容**：Plugin Bridge 架构，支持社区 Channel 插件（如 QQ Bot）以独立 Bun 进程加载运行，Promoted Plugin 获得一等 UI 待遇（自定义图标、品牌色、安装引导）

- **Mid-turn message injection**：去除 turn 级阻塞，支持 AI 处理中注入新消息，无需等待当前回复完成

- **标题栏反馈按钮**：快速反馈入口



### Fixed

- **聊天页自动滚动全面优化**：content-aware 双目标滚动公式（用户消息置顶 → 跟随 AI 内容）、动态 spacer 按需扩缩（避免过大空白）、wasClamped 启发式防止布局钳制误禁用自动滚动、平滑动画替代瞬间跳跃

- **后台任务运行时 chat 中断卡死**：SDK Task 生命周期消息处理修复

- **引用全局 Agent 时 Task 工具无法识别自定义 sub-agent** (#13)

- **自动更新请求未走用户代理配置**：更新检查现通过用户配置的代理发送

- **Plugin Bridge 进程崩溃后残留**：添加 sidecar 标记确保清理

- **Bridge 进程因 --zhishi-sidecar 参数崩溃**

- **插件安装后配置字段未预填 + 安装 toast 提示**

- **QQ Bot npm 包名修正**：更正为 @sliverp/qqbot

- **路径遍历、pluginId 不匹配、Popover 交互**：cross-review 修复



### Changed

- **依赖升级**：@tauri-apps/api ~2.10、plugin-updater ~2.10



---



## [0.1.37] - 2026-03-07



### Added

- **埋点系统升级**：新增 15 个前端事件（session_rewind/title_edit、message_retry/copy、agent_add/remove、skill_use、im_bot_create/toggle/remove、workspace_create、tts_play、task_center_open、bug_report_submit）+ 服务端统一 `ai_turn_complete` 指标覆盖所有 AI 执行来源（交互对话/IM Bot/定时任务/Heartbeat）

- **工作区模板库**：新增「从模板创建工作区」功能，内置 Novo 模板；Phosphor 图标系统支持 50+ 工作区图标选择

- **Tavily 搜索预设**：新增 Tavily Web Search MCP 预设工具 + MCP 设置引导优化

- **macOS 本地化**：Info.plist 声明 CFBundleLocalizations，原生 UI（WebView 右键菜单等）跟随系统语言

- **Windows 平台增强**：VC++ Runtime app-local 部署、Sidecar 启动失败诊断增强、用户友好错误提示



### Fixed

- **AI 回复最后几个字丢失**：React 18 批处理竞态导致流式输出末尾内容未渲染

- **Gemini thinking 模型 400 错误**：工具调用后 `thought_signature` 丢失，全链路透传修复

- **Sub-Agent 重命名后列表仍显示旧名称**：Agent 列表未刷新缓存

- **飞书 Bot 群聊管理空状态提示**：优化空群组引导文案

- **触摸板横滑切换 Tab 冲突**：与内部可横滑元素（代码块等）手势冲突

- **右键菜单改进**：AgentCapabilitiesPanel 菜单项补全 icon；生产环境屏蔽原生 Reload/Inspect Element 菜单，保留输入框/文本选中/媒体元素原生菜单

- **MCP 列表 UX**：简化 DuckDuckGo 描述文案；截断文本 hover 展示完整内容；设置面板标题下方展示副标题描述

- **服务端埋点健壮性**：config 缓存加 TTL 重试修复启动竞态；endpoint 校验与前端三重检查一致



### Changed

- **对话页侧栏重构**：工作区面板与 Launcher 风格统一、两行布局 + 能力面板排序优化

- **埋点开源最佳实践**：移除硬编码 endpoint，`isAnalyticsEnabled()` 强化为三重检查，fork 构建零泄漏



---



## [0.1.36] - 2026-03-06



### Added

- **Session 智能标题自动生成**：首轮 QA 后 AI 自动生成语义化短标题（≤30 字），贯穿 Tab 栏、Chat 顶栏、历史记录、任务中心；支持 Chat 顶栏内联点击重命名，手动重命名后不再自动覆盖（`titleSource` 三态：default/auto/user）

- **触控板双指水平滑动切换 Tab**：跟手动画 + 惯性检测 + 边界回弹，支持 macOS 触控板自然手势

- **对话文件路径菜单「打开」选项**：右键文件路径可直接在系统中打开

- **模型用量分布表格供应商筛选器**：使用统计页支持按供应商筛选模型用量



### Fixed

- **飞书群聊管理未识别群组** (#11)：飞书 Bot 仅通过生命周期事件发现群组，新增与钉钉相同的消息级自动发现机制

- **Gemini 工具调用 400 错误** (#10)：OpenAI 桥接层丢失 Gemini 思考模型的 `thought_signature` 字段，全链路增加透传

- **代码块选中复制换行问题**：视觉换行被当成真实换行复制

- **输入框工具栏窄屏换行**：工具栏按钮在窄宽度下自动隐藏文字标签，模型名称截断显示

- **Rust 代理层缺少 PATCH 方法**：`proxy_http_request` 不支持 PATCH，导致 session 更新（重命名等）静默失败

- **AI 分析内容误触发 Agent error 横幅**：非流式供应商正常响应被误显示为错误

- **会话统计弹窗层级错误**：Modal 嵌套在 dropdown 内导致输入框浮于遮罩之上，改用 Portal 渲染到 document root

- **会话统计弹窗样式**：卡片/表头背景与设置页使用统计面板风格统一（paper-elevated）

- **飞书 Bot 权限缺失**：补充 `contact:contact.base:readonly` 权限



---



## [0.1.35] - 2026-03-05



### Fixed

- **「不再提示」全局配置覆盖弹窗**：重启应用后弹窗仍然显示，修复持久化逻辑

- **Bridge thinking 模式 tool_call**：thinking 模式下 tool_call 消息缺失 reasoning_content

- **IM Bot im-media 工具丢失**：IM 频道发送图片/文件时工具不可用 + 首消息 SSE 超时

- **AI 小助理面板圆角**：底部圆角被子元素背景色遮挡，添加 overflow-hidden



### Changed

- **Design Polish v2.2**：CSS Token 重建 + 组件样式统一 + 页面视觉打磨

- **模型选择器重构**：从两级菜单（先选供应商 → 再选模型）改为单级分组菜单，按供应商分组平铺所有可用模型；空状态显示引导跳转设置页

- **Settings 文案修正**："工具 & MCP" → "工具 MCP"



---



## [0.1.34] - 2026-03-04



### Added

- **Edge TTS 语音合成**：新增免费 TTS MCP 工具，基于自研 WebSocket 协议实现（绕过 Bun ws polyfill 限制），支持 400+ 语音、语速/音量/音调调节、多种输出格式

- **Gemini Image 工具前端组件**：AI 生成图片支持内联预览展示

- **AI 消息操作栏**：新增复制/重试按钮，用户消息操作栏布局重构

- **Google Gemini 预设供应商**：添加 Gemini（OpenAI 协议兼容）预设配置

- **Playwright MCP 设置面板升级**：结构化控件替代通用对话框

- **Chat 工具弹窗设置入口**：增加设置图标，点击跳转 Settings MCP 配置面板

- **MCP 预设工具「免费」标签**：帮助用户识别无需 API Key 的免费工具

- **Telegram Draft 流式打字机**：sendMessageDraft 实验性流式打字效果



### Fixed

- **Bridge 429 无限重试**：区分 quota-exhausted（永久限速）与临时 429，避免无限循环

- **Session 死亡自动恢复**：防止 generator 死亡导致消息队列卡死

- **MCP Streamable HTTP 验证**：Accept 头不符合规范导致智谱等端点 400 错误

- **Feishu IM 稳定性**：撤回通知处理 + 排队消息响应丢失 + cross-turn 防护

- **IM Bot MCP 工具**：取消勾选失败 + Telegram Draft 默认开启

- **消息操作栏样式**：hover 时间戳残留 + 图标对齐 + 间距优化

- **非流式供应商误报错**：正常响应被误显示为 Agent error 横幅



### Changed

- **Builtin MCP 注册模式重构**：统一 registry pattern + config fingerprint 变更检测

- **CSP 安全策略更新**：添加 media-src 指令支持音频 Blob URL 播放



---



## [0.1.33] - 2026-03-03



### Added

- **钉钉 Bot 集成**：新增钉钉机器人 IM 渠道，支持私聊和群聊；Windows 单实例防护避免多开冲突

- **OpenAI Bridge Responses API**：兼容 OpenAI Responses API 格式 (`upstreamFormat: 'responses'`)，支持 `maxOutputTokens` 配置上限

- **全局 Token 使用统计**：Settings 页新增使用统计面板，含 5 项汇总卡片、每日用量趋势 SVG 柱状图、模型用量分布表，支持 7 天 / 30 天 / 60 天时间范围切换

- **项目设置重构**：双 Tab 布局（系统提示词 + 项目设置），支持多文件系统提示词管理

- **MCP 运行环境弹窗**：增加「让 AI 小助理安装」按钮，一键委托 AI 安装 MCP 依赖

- **全局配置覆盖弹窗**：增加「不再提示」选项，避免重复确认



### Fixed

- **MCP 超尺寸图片**：工具返回超大 base64 图片导致 Claude API 400 错误，增加尺寸检测与压缩

- **供应商验证竞态**：并发验证请求中，超时的过期请求覆盖已成功的验证状态，使用 generation counter 丢弃过期结果

- **OpenAI 协议验证 max_tokens 超限**：验证流程未传递 `maxOutputTokens` 导致 Bridge 无法限制默认 token 上限

- **cron_task ProviderEnv 构造补全**：定时任务缺失 provider 环境变量字段

- **日志降噪**：恢复重要 SDK 消息日志，截断超长字符串；AI 反馈答疑文案改为"AI 小助理"

- **项目设置 Overlay**：删除文件后编辑态未重置 + tooltip 被 overflow 裁切不可见



### Changed

- **GitHub Release 上传脚本拆分**：发布上传逻辑拆分为独立脚本，`publish_release.sh` / `publish_windows.ps1` 调用

- **CLAUDE.md 精简**：从 562 行精简至 126 行最佳实践

- **OpenAI Bridge 代码清理**：重构 Bridge 模块 + Settings UI 优化



---



## [0.1.32] - 2026-03-02



### Added

- **AI 智能 Bug 上报**：一键向开发者报告问题，AI 自动收集运行日志、系统环境、对话上下文，生成结构化 Bug Report

  - 支持图片上传、粘贴和拖拽附加截图

  - 模型菜单只显示可用 provider，无可用 provider 时引导跳转设置

  - 重构为 bundled-agents 文件化架构（`bundled-agents/zhishi_helper/`）

- **内置助手 v2**：全新 `zhishi_helper` Agent，增加产品定位与开发者愿景、工作区写保护约束

- **Launcher 无 Provider 引导**：未配置任何 API Key 时显示「配置模型供应商」引导入口



### Fixed

- **RecentTasks 显示数量修复**：列表条目计数逻辑修正

- **关闭 AI 对话中的 Tab**：不再弹确认框，改为 toast 提示

- **`.gitignore` 修正**：只忽略根目录 `.claude/`，允许子目录 `.claude/` 被 Git 跟踪



### Changed

- **统一系统提示词架构**：重构为三层 Prompt 架构（L1 基础身份 + L2 交互方式 + L3 场景指令），所有场景统一使用 append 模式

  - AI 始终知道自己运行在 ZhiShi 产品中（桌面聊天、IM Bot、Cron 任务）

  - 旧 SystemPromptConfig（preset/replace/append 三模式）替换为 InteractionScenario 类型

  - IM Bot 启动时传递 botName，AI 感知自身 Bot 名称

  - 模板内容内联为字符串常量（bun build 禁止 `__dirname`）

- **IM Bot 文件存储重构**：运行时状态文件从 `~/.zhishi/im_{botId}_*.json` 扁平散落迁移到 `~/.zhishi/im_bots/{botId}/` 子目录组织

  - 三代自动迁移（v1 单 bot → v2 flat 多 bot → v3 子目录）

  - 孤儿文件启动时自动清理，删除 bot 时清理持久化数据

- **统一日志优化**：本地化时间戳、减少噪音

- **Settings 页面 UI 重构**：「报告问题」从「关于」移至「通用」运行日志下方



---



## [0.1.31] - 2026-03-01



### Fixed

- **agent-browser 反检测配置路径统一**：使用 `~/.agent-browser/config.json`（agent-browser 默认路径），移除 `AGENT_BROWSER_CONFIG` 环境变量，避免路径不一致

- **agent-browser Profile 路径统一**：与 Playwright MCP 共享 `~/.playwright-mcp-profile/`，避免重复登录

- **agent-browser comma-in-args bug**：`--window-size=1440,900` 被 Rust CLI 按逗号拆分导致参数错误，改用 `--start-maximized`

- **Windows agent-browser 不可用**：上游 daemon 在 Windows 使用 Unix socket 导致连接失败（vercel-labs/agent-browser#398），暂时在 Windows 上跳过 agent-browser 技能加载

- **agent-browser 反检测参数优化**：禁用自动化控制标志、匹配系统 locale、最大化窗口绕过 viewport 指纹



### Changed

- **平台技能屏蔽机制**：新增 `PLATFORM_BLOCKED_SKILLS` 集中配置，支持按平台跳过不可用的内置技能（seed / wrapper / symlink / API 列表统一过滤）

- **发布脚本集成 GitHub Release 上传**：`publish_release.sh` 和 `publish_windows.ps1` 在 R2 上传后自动将构建产物上传到 GitHub Release



---



## [0.1.30] - 2026-02-28



### Added

- **agent-browser 内置浏览器自动化**：集成 agent-browser CLI 作为内置技能，支持网页截图、表单填写、数据提取

  - Chromium 自动安装（文件锁防并发）

  - 开发模式自动安装 + 首次使用提示

  - 项目技能右键「同步至全局技能」

- **IM Bot 多媒体发送**：SDK 自定义工具 send_media，支持发送图片/文档到 IM

- **代理配置热更新**：Settings 修改代理后实时传播到所有运行中 Sidecar

- **MCP 添加面板 JSON 批量导入**：支持一次性导入多个 MCP 服务器 + DDG-Search 预设

- **工作区右键「用默认应用打开」**：文件可用系统默认程序打开

- **检测并清除 settings.json 环境变量覆盖**：防止 CLAUDE_CONFIG_DIR 等覆盖影响认证

- **agent-browser 反检测默认配置 + Profile 持久化**：自动生成 headed 模式、真实 UA、持久化 Profile 的反检测配置，解决知乎/微博等网站被拦截问题



### Fixed

- **Windows Sidecar 启动失败**：UNC 路径前缀导致 Bun 无法识别资源路径

- **Windows agent-browser 浏览器自动化不可用**：daemon 启动失败（无 Node.js）+ 命令找不到（Git Bash 不识别 .cmd）

- **Windows 技能同步失败**：symlink junction 删除需要 recursive 选项

- **Windows 启动诊断增强**：崩溃日志跨平台 + 启动 beacon + 健康检查可见化

- **agent-browser 构建产物缺失**：运行时报 "No binary found"

- **agent-browser 构建脚本预装卡死**：改用预生成 lockfile 秒级安装

- **macOS 公证失败**：agent-browser 原生二进制未签名

- **Global Sidecar pre-warm 异常**：无效 pre-warm 启动 + Tab pre-warm 超时误杀 + 僵尸进程

- **Global Sidecar 意外加载 MCP**：Settings/Launcher 不应加载用户 MCP 配置

- **IM Bot 重启后 "No conversation found" 死循环**

- **新会话首条消息 loading 状态闪断**

- **Windows 文件重命名导致文件被移到 AppData 目录**

- **供应商选择菜单溢出屏幕**

- **工作区大目录无法展开**（条目上限 50000）

- **macOS 全屏退出后 Tab 遮挡红绿灯**

- **Provider 验证 auth 错误未正确检测**：SDK 返回 403/401 时误报验证成功



### Changed

- **路径 normalize Pit of Success 重构**：源头统一处理，消除消费端重复 strip

- **Bun 输出接入统一日志**：Sidecar stdout/stderr 可在日志面板查看

- **消除 Rust 编译 warning**：平台分离 graceful shutdown 逻辑

- **Code Review 修复**：构建版本校验 + 签名失败硬中断 + 死代码清理



---



## [0.1.29] - 2026-02-27



### Added

- **火山方舟双供应商拆分**：原「火山引擎」拆分为两个独立供应商

  - 「火山方舟 Coding Plan」：baseUrl `/api/coding`，预设 Doubao Seed 2.0 Code、GLM 4.7、DeepSeek V3.2、Kimi K2.5

  - 「火山方舟 API调用」：baseUrl `/api/compatible`，预设 Doubao Seed 2.0 Pro/Code Preview/Lite

- **用户级 Skill 原生可用**：Skill enable/disable 通过 SDK staging directory 过滤，支持项目级 symlink 同步

- **远程 MCP 连接验证**：新增 SSE/HTTP 类型 MCP 服务器的连接可达性检测

- **新增阿里云百炼供应商**：Coding Plan 预设，支持 Qwen 3.5 Plus、Kimi K2.5、GLM 5、MiniMax M2.5



### Fixed

- **系统代理泄漏导致网络超时**：清理继承的代理环境变量 + 禁用 SDK 非必要流量

- **IM Bot "No conversation found" 死循环**：过期 session 自动重置

- **飞书 WebSocket 死连接检测**：增加 read timeout 及时发现断线

- **Skill symlink 完整性**：CRUD 同步 + 悬空清理 + 死代码清除

- **全局 Command 同步到项目目录**：SDK 静默错误在持久 Session 中可靠展示

- **供应商切换按钮可点击区域过小**：增大 hover/click 区域提升交互体验



### Changed

- **Skill 同步改用项目级 symlink**：避免 CLAUDE_CONFIG_DIR 破坏订阅认证

- **Code Review 修复**：is_error 错误样式 + 函数重命名 + Windows 注释



---



## [0.1.28] - 2026-02-26



### Added

- **IM Bot 群聊完整支持**：实现群聊全链路功能

  - 群授权审批流程：Bot 入群 → 桌面端 pending/approved 管理 → 群内提示消息

  - 智能触发模式：mention 模式（@Bot / 回复 Bot / `/ask`）+ always 模式（NO_REPLY 静默）

  - 群聊上下文增强：发送者身份 `[from: name]`、Pending History 积累、群聊系统提示

  - 安全隔离：群工具黑名单（SDK disallowedTools）、Heartbeat 屏蔽群聊

  - 前端 UI：群权限管理列表（折叠/徽标）+ 激活模式切换

  - 飞书：用户名 LRU 缓存、群事件检测、@mention 检测

  - Telegram：my_chat_member 订阅、reply-to-bot 检测、大小写不敏感 @mention

- **ultra-research bundled skill**：新增 ultra-research 内置技能



### Fixed

- **定时任务不执行**：SDK 升级后要求 `--resume` 参数为标准 UUID 格式，旧 `cron-im-{uuid}` 前缀格式被拒绝导致进程退出。Session ID 改用纯 UUID，并增加三级 UUID 校验策略兼容历史数据

- **用户消息换行符双倍渲染**：`whitespace-pre-wrap` CSS 与 `remarkBreaks` 插件冲突，ReactMarkdown 在块元素间插入的 `\n` 文本节点被二次渲染为可见换行

- **图片自动缩放移至后端统一处理**：前端 Canvas API 缩放无法覆盖 IM Bot 图片路径（Telegram/飞书图片走 Rust→Bun 管道），且 GIF 缩放后 mimeType 不一致。迁移到后端 `enqueueUserMessage()` 使用 jimp 统一处理



---



## [0.1.27] - 2026-02-25



### Added

- **Cron 工具 runs/status/wake 能力增强**：IM Bot 的 `cron` 工具新增三个 action

  - `runs`：查询任务历次执行记录（JSONL 持久化，上限 500 条）

  - `status`：查询当前 Bot 的任务统计（总数/运行中/最近执行/下次执行）

  - `wake`：手动触发即时心跳检查，支持注入文本到 Bot Sidecar

- **Cron 任务 `updatedAt` 字段**：记录最后活动时间（创建/启动/停止/执行/编辑），任务列表按最近操作排序



### Fixed

- **Heartbeat 502 Bad Gateway**：HeartbeatRunner 的 reqwest 客户端缺少 `.no_proxy()`，系统代理拦截 localhost 请求

- **Cron 结果未投递到 IM**：`deliver_cron_result_to_bot()` 使用 `reqwest::Client::new()` 同样缺少 `.no_proxy()`，system-event POST 失败导致心跳触发普通提示而非 Cron 结果注入

- **IM Bot Cron 定时任务结果投递链路三层修复**：一次性定时任务执行后立即停止导致跳过投递、heartbeat JSON 解析 `sidecar_port` 类型不匹配、Cron session_id 与 IM peer session_id 不一致

- **Tab 间 Provider/Model 交叉污染**：`selectedProviderId` 从全局变量改为 Tab 局部状态，避免切换 Tab 时污染其他 Tab 的供应商选择

- **用户消息气泡换行符不显示**：`<HEARTBEAT>` 标签触发 Markdown HTML block 模式，绕过 remarkBreaks，通过 `whitespace-pre-wrap` 修复

- **任务中心列表不刷新**：重启任务后列表不更新，新增 `cron:task-started` 事件从 Rust 同步发射，前端即时监听刷新

- **Session 消息计数归零**：Sidecar 重启后首条消息触发 `createSessionMetadata()` + `saveSessionMetadata()` 全量替换 sessions.json 条目，导致累积 stats 被清空。改为先检查已有 metadata 再决定创建或更新

- **统一日志日期不一致**：Bun 侧 `toISOString()` 产生 UTC 日期，与 Rust 本地日期不同，UTC+8 时区下日志分散到不同文件



### Changed

- **`local_http` 模块集中化**：所有 localhost reqwest 客户端统一通过 `crate::local_http::builder()` 创建，内置 `.no_proxy()`，消除散落在 7 个文件中 11 处 `.no_proxy()` 调用的遗漏风险

- **定时任务列表排序优化**：running 组按 nextExecutionAt 升序，stopped 组按 updatedAt 降序（最近有操作的在前）



---



## [0.1.26] - 2026-02-24



### Changed

- **前端配置服务域拆分**：将 1028 行 configService.ts 上帝模块拆分为 6 个域模块（configStore / appConfigService / providerService / mcpService / projectService / projectSettingsService），原文件保留为 barrel re-export，所有现有 import 无需修改

- **ConfigProvider 共享状态架构**：新增 ConfigProvider 双 Context（ConfigDataContext + ConfigActionsContext），消除 useConfig 独立 hook 多调用者状态不同步问题。useConfig 改为兼容 wrapper，现有消费者零改动

- **消除 CONFIG_CHANGED DOM 事件桥接**：配置变更通过 ConfigProvider 的 setState 直接同步，不再依赖 window.dispatchEvent 临时方案

- **im:bot-config-changed 监听上移**：从 ImBotDetail 移入 ConfigProvider，所有消费者通过 Context 自动获得最新配置

- **atomicModifyConfig 统一写入模式**：providerService 和 mcpService 的 9 处写入函数从手动 lock+read+write 改为 atomicModifyConfig，_writeAppConfigLocked 收为模块私有

- **IM Bot 配置架构统一**：建立 Rust 层作为 IM Bot 配置唯一管理者，前端和 IM 命令共享同一条配置变更通道



### Fixed

- **safeWriteJson 并发读写竞态**：备份步骤从 rename（删除原文件）改为 copyFile（保留原文件），消除并发读取时 "No such file or directory" 错误

- **safeLoadJson 读操作中写文件竞态**：改为纯只读恢复，不在读操作中触发写入

- **共享 isLoading 全局闪烁**：移除 Launcher/Settings 的冗余 reloadConfig 调用，避免 ConfigProvider 共享 isLoading 导致 ImSettings 等组件闪烁

- **Windows 手动检查更新误报「已是最新版本」**



---



## [0.1.25] - 2026-02-23



### Added

- **任务中心（Task Center）**：新增全局任务面板，集中查看所有会话（对话、定时任务、IM Bot 后台会话）

  - 会话列表支持分类标签（对话/定时/IM）和最后一条消息预览

  - 定时任务详情面板，展示 cron 信息和运行状态

  - 后端支持 cron 信息聚合、后台会话查询、IM 事件上报

- **会话列表 Hover 菜单**：会话列表项支持悬停显示统计信息和删除操作，ConfirmDialog 支持键盘操作（Enter/Escape）

- **PlanMode 方案审核**：接入 SDK 的 ExitPlanMode/EnterPlanMode 工具

  - ExitPlanMode 卡片展示 AI 生成的方案内容，用户可批准/拒绝

  - 卡片在用户决策后保留显示「已批准/已拒绝」状态

  - 支持权限模式热切换（运行中切换 Plan ↔ Auto）

  - EnterPlanMode 自动批准，无需用户手动确认



### Fixed

- **中文文件名图片预览 500 错误**：含中文字符的图片路径导致预览接口返回 500

- **Agent 错误展示**：报错时展示详细错误描述，而非仅显示错误码

- **ExitPlanMode 卡片位置错位**：卡片从 Message 外部移入内部（slot 模式），解决用户批准后新内容「插入」到卡片上方的视觉问题



### Changed

- **全局 Overlay 毛玻璃遮罩统一**：所有 Overlay 遮罩统一使用 `bg-black/30 backdrop-blur-sm`

- **ExitPlanMode 卡片样式**：宽度与工具行对齐（撑满父容器），方案内容区高度增加 30%

- **ProcessRow 简化**：移除 thinking 指示器的特殊颜色样式



---



## [0.1.24] - 2026-02-23



### Added

- **OpenAI 兼容协议桥接**：内置 Anthropic → OpenAI Chat Completions API 转译桥，支持 OpenAI 兼容端点（DeepSeek、Qwen 等）通过 loopback 架构接入 Claude Agent SDK。包含完整的请求/响应转译、SSE 流式传输、`reasoning_content` ↔ thinking block 双向映射、代理感知上游请求

- **统一日志导出**：设置 > 通用 > 运行日志区域新增导出按钮，将近 3 天统一日志打包为 zip 导出到桌面



### Fixed

- **IM Bot `/provider` & `/model` 命令配置持久化**：命令切换 Provider/Model 后持久化到 config.json 并同步 Sidecar，前端设置页实时刷新

- **IM Bot Session ID 失同步**：第三方 → Anthropic 供应商切换时 Bun 内部新建 session，Rust 侧通过 `upgrade_peer_session_id()` 同步 PeerSession + SidecarManager

- **IM Bot auto-start availableProvidersJson 缺失**：前端启动时持久化 `availableProvidersJson` 到磁盘，Rust auto-start 迁移逻辑兼容旧配置

- **IM Bot `/model` 动态模型列表**：`/model` 命令显示当前供应商可用模型索引列表，支持按序号选择



---



## [0.1.23] - 2026-02-22



### Fixed

- **IM Bot 第三方模型 auto-start 失败**：`providerEnvJson`（含 baseUrl/apiKey/authType）只在前端手动启动时构建，Rust auto-start 从磁盘读不到 → 第三方供应商（DeepSeek、Moonshot 等）报 "所选模型不可用"。现在前端在启动/切换 Provider 时持久化 `providerEnvJson` 到 config.json

- **IM Bot auto-start 向前兼容迁移**：Rust 侧新增 `migrate_provider_env()`，对旧配置（无 `providerEnvJson` 字段）从 `providerApiKeys` + 预设供应商 baseUrl 映射自动重建，确保升级后首次 auto-start 即可用

- **IM Bot `/new` 命令 port 0 崩溃**：App 重启后恢复的 session `sidecar_port` 为 0，`/new` 发起 HTTP 请求到 `127.0.0.1:0` 导致报错。现在检测 port 0 时本地重置 session 元数据

- **IM Bot SDK 错误透传与本地化**：SDK `is_error` 标志正确透传到 IM 端、图片历史污染自动重置 session、新增 6 类错误中文本地化（认证失败、频率限制、余额不足、模型不可用等）

- **更新检查 Toast 重复**：后台下载进行中时重复弹出"正在下载更新"提示



---



## [0.1.22] - 2026-02-22



### Added

- **飞书 Bot 多媒体接收**：支持接收图片、文件、音频、视频附件，图片走 SDK Vision，文件保存到工作区

- **MCP 内置服务器 args/env 配置**：内置 MCP 服务器支持自定义启动参数和环境变量

- **download-anything 内置 Skill**：新增文件下载 bundled skill

- **Mermaid 图表预览/代码切换**：Mermaid 代码块新增预览/源码切换按钮和复制按钮

- **YAML Frontmatter 代码高亮**：文件预览中 YAML frontmatter 渲染为语法高亮代码块

- **上传文件功能升级**：Plus 菜单「上传图片」升级为「上传文件」，支持更多文件类型



### Fixed

- **心跳/IM 消息竞态条件**：心跳 runner 未获取 peer_lock 导致与用户消息并发访问 imStreamCallback，造成响应丢失和双重 "(No response)"。现在心跳与用户消息通过 peer_lock 串行化，Bun 侧增加纵深防御

- **Monaco 编辑器 CJK 输入法**：修复中日韩输入法组合输入时的闪烁和异常行为（两轮修复）

- **Mermaid 图表加载卡死**：多图表场景下 Mermaid 渲染卡在 loading 状态

- **模态框拖拽误关闭**：拖拽选中文本到遮罩层时不再误触发关闭

- **Bot 工作区复制校验**：从 bundled mino 复制工作区时增加校验和 fallback

- **飞书向导步骤优化**：「添加应用能力-机器人」提前到 Step 1，减少配置遗漏



### Changed

- **Launcher 工作区选择器**：从输入框上方浮动 pill 移入输入框工具栏内，布局更紧凑

- **README 更新**：同步当前功能列表、支持的供应商和架构说明



---



## [0.1.21] - 2026-02-21



### Added

- **Bot 创建向导新增工作区步骤**：创建 Bot 时可直接配置独立工作区路径

- **飞书 Post 富文本消息支持**：Bot 接收飞书 Post 类型消息（含代码块、加粗、列表等富文本），解析 text/a/at/img/emotion/code_block 元素为纯文本

- **IM Bot /help 命令**：飞书和 Telegram Bot 均支持 `/help` 查看所有可用命令

- **IM Bot /mode 命令**：通过 `/mode plan|auto|full` 切换权限模式（计划/自动/全自主）

- **工作区文件单击预览**：右侧「项目工作区」面板中单击文件直接触发预览（原需双击），Ctrl+单击多选保持不变



### Fixed

- **飞书 Bot 幽灵消息**：dedup 缓存持久化到磁盘（TTL 72h），App 重启后不再重复处理飞书重传的旧事件

- **飞书消息静默丢失**：含代码块/加粗等格式的消息（msg_type: post）不再被忽略

- **IM 来源标签错误**：飞书消息不再显示 "via Telegram 群聊"，改用 SOURCE_LABELS 映射正确显示平台名

- **Provider API Key 验证超时**：使用 project-level settingSources 和 bypassPermissions 避免用户级插件加载阻塞

- **文件预览 FileReader 挂起**：添加 onerror/reject 处理，防止 Blob 损坏时 isPreviewLoading 永久卡死

- **Tab 关闭确认误弹**：持久 Owner 保持 Sidecar 存活时跳过关闭确认

- **Telegram 向导输入顺序**：修正向导步骤输入框顺序，跳过按钮改为返回按钮

- **绑定消息误处理**：已绑定用户的 BIND 消息静默忽略，避免重复处理



### Performance

- **前端流式消息隔离**：Playwright tool.result 从前端剥离，流式消息状态独立管理，减少不必要的重渲染



### Changed

- **飞书代码块输出样式**：AI 回复中的代码块使用 `─── ✦ ───` 分隔线 + 斜体缩进，内联代码映射为加粗+斜体

- **IM Bot 热更新**：权限模式、MCP 服务器、Provider 等配置变更无需重启 Bot

- **Heartbeat 系统提示词**：心跳检查使用独立 system prompt，修复 Bot 停止/重启可靠性



---



## [0.1.20] - 2026-02-19



### Added

- **飞书 Bot 平台支持**：新增飞书适配器（WebSocket 长连接 + protobuf），与 Telegram 共享多 Bot 架构、Session 路由、消息缓冲

- **IM Bot 交互式权限审批**：非 fullAgency 模式下，工具权限请求通过飞书交互卡片 / Telegram Inline Keyboard 展示，用户点击按钮或回复文本完成审批

- **ZenMux 预设供应商**：新增 ZenMux 云服务商聚合平台，支持 9 个预设模型（zenmux/auto、Gemini 3.1 Pro、Claude Sonnet/Opus 4.6 等）



### Fixed

- **飞书 WebSocket 事件重放**：新增数据帧 ACK 机制，dedup 缓存 TTL 从 30 分钟延长至 24 小时，防止断连重连后消息重复处理

- **IM Bot 停止按钮状态回弹**：`toggleBot` 写盘后未调用 `refreshConfig()` 同步 React 状态，导致轮询 fallback 到过期的 `cfg.enabled`

- **工具输入截断 UTF-8 panic**：权限审批卡片中 `tool_input[..200]` 字节截断改为 `char_indices().nth(200)` 字符安全截断



---



## [0.1.19] - 2026-02-18



### Added

- **IM 多 Bot 架构**：支持创建和管理多个 Telegram Bot 实例，独立配置工作区、权限、AI 供应商和 MCP 工具

- **IM Bot AI 配置**：每个 Bot 独立设置 Provider/Model/MCP 服务，支持 Telegram `/model` 和 `/provider` 命令切换

- **Telegram 多媒体消息支持**：支持图片（SDK Vision）、语音、音频、视频、文档（保存到工作区）、贴纸、位置、相册（500ms 缓冲合并）

- **IM Bot 自动启动**：应用启动时自动恢复上次运行中的 Bot



### Fixed

- **Telegram 代理支持**：文件下载复用代理配置的 HTTP 客户端

- **IM Bot 启停按钮状态回弹**：轮询跳过正在操作的 Bot，避免覆盖乐观更新；toggleBot 使用 ref 读取最新状态消除闭包陈旧

- **TodoWriteTool 白屏崩溃**：流式 JSON 解析中间态 `todos` 可能为对象而非数组，改用 `Array.isArray()` 守卫

- **IM 私聊 emoji 移除**：去掉 Telegram 私聊消息的手机 emoji，群聊保留群组图标

- **IM Bot 列表页 UI 闪烁**：消除空状态闪烁和按钮颜色闪烁

- **多媒体安全加固**：文件名路径穿越防护（sanitize_filename）、下载大小限制（20MB）、图片编码限制（10MB）、异步文件 I/O



### Changed

- **IM 会话列表标签化**：用平台标签替代 emoji 标识 IM 来源

- **SDK 升级**：claude-agent-sdk 升级至 0.2.45

- **模型更新**：新增 Sonnet 4.6，移除 Opus 4.5



---



## [0.1.18] - 2026-02-17



### Added

- **用户消息气泡 Hover 菜单**：鼠标悬停显示操作菜单（复制、时间回溯），Tooltip 提示

- **时间回溯功能**：回溯对话到指定用户消息之前的状态，回退文件修改，被回溯的消息文本恢复到输入框

- **Launcher 工作区设置双向同步**：工作区卡片设置面板变更实时同步到已打开的 Tab



### Performance

- **持久 Session 架构**：SDK subprocess 全程存活，消除每轮对话的 spawn → init → MCP 连接 → 历史重放开销

  - 事件驱动 Promise 门控替代 100ms 轮询，消息交付零延迟

  - 对话延迟不再随历史消息增长线性退化

  - 净减少约 106 行代码（删除 `executeRewind` 等死代码）



### Fixed

- **permissionMode 映射错误**：「自主行动」（auto）和「规划模式」（plan）权限模式实际使用了 `default`，现已正确映射到 SDK 的 `acceptEdits` 和 `plan`

- **订阅供应商误显可用**：未验证订阅的供应商不再显示为可用，发送按钮和 Enter 键增加供应商可用性守卫

- **持久 Session 启动超时死锁**：startup timeout 改用统一中止 `abortPersistentSession()`，解除 generator Promise 门控阻塞

- **Rewind SDK 历史未截断**：`resumeSessionAt` 在 pre-warm 中正确传递，确保 SDK 历史与前端同步截断

- **Rewind 后 AI 重复已回答内容**：assistant `sdkUuid` 改存最后一条消息（text）而非第一条（thinking），确保 `resumeSessionAt` 保留完整回复

- **超时链路对齐**：Cron 执行超时 11min → 60min，智谱 AI 超时 50min → 10min，Permission 等待 5min → 10min

- **用户消息气泡宽度**：最大宽度改为容器 2/3，文字先横向扩展再换行



---



## [0.1.17] - 2026-02-16



### Added

- **工作区记住模型和权限模式**：每个工作区独立保存最近使用的 model 和 permissionMode，切换时自动恢复



### Performance

- **Tab 切换性能深度优化**：隔离 isActive 到独立 TabActiveContext，content-visibility 延迟渲染，组件 memo + ref 稳定化，消除切换时全量重渲染



### Fixed

- **启动页图片粘贴报错** + Tab 栏单击不选中

- **首次启动卡死**：projects.json 损坏恢复 + 日志重复修复

- **Windows 更新重启 bun 进程未清理**：kill_process 改用 taskkill /T /F 杀进程树，新增 shutdown_for_update 阻塞等待所有进程退出，Settings 页更新按钮同步修复

- **JSON 持久化加固**：所有 JSON 配置文件统一使用原子写入（.tmp → .bak → rename），三级恢复链（.json → .bak → .tmp）+ 结构校验，防止进程崩溃导致数据丢失



---



## [0.1.16] - 2026-02-14



### Added

- **启动页改版——任务优先模式**：左侧 BrandSection 新增全功能输入框 + 工作区选择器，支持直接发送消息启动工作区

  - 工作区选择器：默认/最近打开分组、向上展开菜单

  - 输入框复用 SimpleChatInput，支持文本、图片、Provider/Model、权限模式、MCP 工具选择

  - 发送设置自动持久化，下次启动恢复上次选择

- **默认工作区 mino**：内置 openmino 预设工作区，首次启动自动复制到用户目录

- **Settings 默认工作区配置**：通用设置新增默认工作区选择，自定义 CustomSelect 替换原生 select

- **Windows setup 补充 mino 克隆**：`setup_windows.ps1` 与 macOS `setup.sh` 对齐



### Changed

- **Launcher 右侧面板精简**：移除快捷功能区块，工作区卡片精简为可点击双列紧凑卡片

  - 移除 Provider 选择器、启动按钮、三点菜单

  - 整卡点击启动，右键上下文菜单移除工作区

  - 工作区列表从单列改为双列 grid 布局

- **视觉统一与细节打磨**

  - Launcher 左右区域背景色统一，分割线改为不到顶的浮动线

  - Settings 侧边栏分割线同步改为浮动线

  - 品牌标题字号调小、字间距加宽，Slogan 更新为中文

  - MCP 工具菜单开关样式对齐设置页（accent 暖色 + 白色滑块）

  - Provider/MCP 静态卡片移除无效 hover 阴影

- **日志面板改版**：过滤器三组重构、新增导出功能、默认隐藏 stream/analytics



### Removed

- 移除 Launcher 死代码：subscriptionStatus 无用 API 调用、onOpenSettings 死 prop、QuickAccess 组件



---



## [0.1.15] - 2026-02-13



### Added

- **文件预览器 Markdown 本地图片加载**：相对路径引用的图片通过 download API 解析显示，支持 `./`、`../` 路径

- **MiniMax 预设新增模型**：M2.5、M2.5-lightning，M2.5 设为默认

- **文件预览器顶部信息优化**：文件大小改 KB/MB 格式、副标题改路径显示、新增「打开所在文件夹」按钮

- **macOS 路径显示缩短**：全局路径展示将 `/Users/<name>/` 替换为 `~/`



### Performance

- 流式渲染性能优化：消除级联重渲染，输入框/侧边栏不再卡顿



### Fixed

- 修复流式回复中段落分裂（防御性合并相邻文本块）

- 修复系统暗色主题导致 UI 颜色异常（强制日间模式）



---



## [0.1.14] - 2026-02-11



### Added

- **后台会话完成**：AI 流式回复中切换对话/关闭标签页不再丢失数据，旧 Sidecar 在后台继续运行直到回复完成

- **手动检查更新**：设置页「关于」区域增加检查更新按钮与下载进度展示

- **MCP 服务器编辑**：自定义 MCP 卡片增加设置按钮，复用添加弹窗编辑配置

- **新增预设供应商**：硅基流动 SiliconFlow（Kimi K2.5、GLM 4.7、DeepSeek V3.2、MiniMax M2.1、Step 3.5 Flash）

- **供应商「去官网」链接**：7 个预设供应商卡片增加官网入口

- **智谱 AI 新增 GLM 5 模型**

- **Settings 双栏布局**：供应商、MCP、技能、Agent 页面统一为双栏卡片网格



### Changed

- Settings 页面样式全面统一（Toggle、Button、Card、Input、Modal 共 24 处对齐）



### Fixed

- 修复首消息 5~13 秒延迟（stale resumeSessionId + 模型未同步导致阻塞）

- 修复编辑供应商保存时 API Key 被清空（React config 状态覆盖磁盘数据）

- 修复定时任务超时导致流式数据丢失（四层防御）

- 修复自定义 MCP 启用检测找不到系统 npx/node（PATH 环境变量未传递）

- 修复 MCP 设置按钮无响应 & 切换 Tab 残留 MCP 面板（Modal 渲染位置错误）

- 修复 Launcher 移除按钮使用未定义 CSS 变量 `--danger`

- 修复 Windows CSP 配置缺失导致 IPC 通信失败



---



## [0.1.13] - 2026-02-10



### Added

- **消息队列**：AI 响应中可追加发送消息，排队消息在当前响应完成后自动执行

  - 排队消息合并为右对齐半透明面板，支持取消和立即发送操作

  - 采用 Optimistic UI 模式，回车即清空输入框

  - 与心跳循环兼容：Cron 消息走正常队列，不中断当前 AI 响应

- **后台任务实时统计**：后台 Agent 运行时显示实时运行时间和工具调用次数

  - 通过轮询 output_file 获取增量数据，3 秒刷新

  - 折叠视图显示"后台"徽标和"(后台)"标签后缀

- **自定义服务商认证方式选择器**：创建/编辑自定义服务商时可选择 AUTH_TOKEN 或 API_KEY

- **工作区文件夹右键刷新**：文件夹右键菜单新增「刷新」按钮，ContextMenu 组件支持分隔线



### Changed

- **停止按钮三态交互**：点击停止按钮立即显示"停止中"视觉反馈（Loader 旋转），后端中断超时从 10s 缩短至 5s



### Fixed

- 修复历史会话切换供应商时 "Session ID already in use" 错误（区分历史/新会话的 resume 策略）

- 修复 Provider 切换时 pre-warm 未完成导致 resume 无效 session ID 的错误

- 修复 Cron single_session 模式下误中断当前 AI 响应

- 修复队列 SSE 事件未注册导致前端排队面板不显示

- 修复心跳循环状态栏背景透明导致内容透出

- 修复排队面板与心跳状态栏层级顺序（心跳始终紧贴输入框）



### Security

- 修复后台任务轮询端点路径穿越漏洞（resolve + homeDir 校验）

- 错误消息 ID 改用 crypto.randomUUID() 避免碰撞

- queue:started 广播携带 attachments，消除前端附件数据源不可靠隐患



---



## [0.1.12] - 2026-02-08



### Added

- **AI 输出路径可交互**：对话中内联代码如果是真实存在的文件/文件夹路径，自动显示虚线下划线，点击或右键弹出快捷菜单（预览、引用、打开所在文件夹）



### Fixed

- **Tab 栏触控板交互优化**：Mac 触控板轻触切换 Tab 不再误触发拖拽

- **Tab 关闭按钮偶尔无响应**：缩小拖拽监听范围至标题区域，扩大关闭按钮热区

- **Monaco Editor 大文件卡死**：延迟挂载编辑器 + 大文件自动降级纯文本模式

- **图片文件右键预览菜单**：右键菜单的「预览」选项现在对图片文件也可用



---



## [0.1.11] - 2026-02-06



### Added

- **Sub-Agent 能力管理**：为 AI 配备多种"专家角色"，模型自主判断何时委派

  - 支持全局 Agent（`~/.zhishi/agents/`）和项目 Agent（`.claude/agents/`）双层管理

  - Agent 定义文件与 Claude Code 格式完全兼容（Markdown + YAML Frontmatter）

  - 可配置工具限制、模型选择、权限模式、最大轮次等

  - 项目工作区支持引入全局 Agent（引用机制，实时同步）

  - 启用/禁用控制，禁用的 Agent 不注入 SDK

  - 从 Claude Code 同步全局 Agent

- **Chat 侧边栏「Agent 能力」面板**：展示当前项目已启用的 Sub-Agents / Skills / Commands

  - 折叠/展开面板，按类型分组显示

  - 悬停查看描述，点击 Skill/Command 插入到输入框

  - 右键菜单快速跳转设置页

- **预置内置技能**：开箱即用 6 个常用技能

  - docx（Word 文档）、pdf、pptx（PPT）、xlsx（Excel）、skill-creator（技能创建向导）、summarize（内容摘要）

  - 首次启动自动种子到 `~/.zhishi/skills/`，不覆盖用户已有内容

- **全局技能启用/禁用**：Settings 技能列表支持 toggle 开关

  - 禁用的技能不出现在 `/` 斜杠命令和能力面板中

  - 状态持久化到 `~/.zhishi/skills-config.json`



### Changed

- **统一 Session ID 架构**：通过 SDK 0.2.33 新特性消除双 ID 映射，新 session 在产品层和 SDK 层使用同一 ID

- 升级 Claude Agent SDK 到 0.2.34

- **SDK 预热机制**：打开 Tab 时提前启动 SDK 子进程和 MCP 服务器，消除首次发送消息的冷启动延迟

  - 500ms 防抖批量处理快速配置变更

  - 预热失败自动重试（最多 3 次），配置变更时重置

  - 预热会话对前端不可见，首条消息时无缝切换为活跃状态

- **MCP 版本锁定**：预设 MCP 服务（Playwright）锁定到具体版本号，避免每次启动的 npm 注册表查询延迟（2-5s）

- **网络代理设置移至「通用」**：从「关于 - 开发者模式」移至「通用设置」，普通用户可直接使用

- Settings 页面新增 Agents 分区，与 Skills 平级

- WorkspaceConfigPanel 新增 Agents Tab



---



## [0.1.10] - 2026-02-05



### Added

- **定时任务功能**：让 AI Agent 按设定周期自动执行任务

  - 支持设置任务间隔时间（分钟）

  - 多种结束条件：截止时间、执行次数、AI 主动退出

  - 运行模式：单 Session 持续执行 / 每次新建 Session

  - 任务运行时输入框显示状态遮罩，支持查看设置和停止任务

  - 历史记录中显示「定时」标签标识

- **后台运行支持**：应用可最小化到系统托盘持续运行

  - 点击关闭按钮最小化到托盘（可在设置中关闭）

  - 托盘右键菜单：打开、设置、退出

  - macOS 点击 Dock 图标恢复窗口

  - macOS 菜单栏使用标准模板图标

  - 退出时若有运行中任务会弹窗确认

- **通用设置页面**：新增「通用」设置 Tab

  - 开机启动开关

  - 最小化到托盘开关

  - 任务消息通知开关

- **技术架构升级**：Session-Centric Sidecar 管理，支持多入口（Tab/定时任务）共享 Agent 实例



---



## [0.1.9] - 2026-02-02



### Added

- **MCP 零门槛使用**：预设 MCP（如 Playwright）使用内置 bun 执行，无需安装 Node.js

- **MCP 运行时检测**：启用自定义 MCP 时自动检测命令是否存在，不存在则弹窗引导下载

- **系统通知**：AI 任务完成、权限请求、问答确认时自动发送系统通知（窗口失焦时）

- 技能/指令卡片展示作者信息

- Chat 页面顶部显示当前项目名称



### Changed

- 项目设置只展示项目级数据，新增「查看用户技能/指令」跳转链接

- 项目设置图标改为黑底白色齿轮

- 输入框视觉优化：更大的字号和行高

- 快捷功能卡片改为横向布局

- 项目工作区折叠按钮移至标题栏最右端



### Fixed

- 彻底修复 Chat 页面滚动回弹问题

- **Windows 10 1909 兼容性修复**：安装程序自动安装 Git for Windows（Claude Agent SDK 依赖）



---



## [0.1.8] - 2026-02-01



### Added

- **Analytics 系统**

  - 匿名使用统计，帮助改进产品体验

  - 默认关闭，需通过环境变量 `ZHISHI_ANALYTICS_ENABLED=true` 启用

  - 支持事件批量发送、防抖、节流（每分钟最多 200 事件）

  - 数据加密传输，不收集任何敏感信息（代码、对话内容等）

  - device_id 持久化存储到 `~/.zhishi/device_id`（跨安装保持一致）





---



## [0.1.7] - 2026-01-31



### Added

- Windows 平台开发工具（`build_dev_win.ps1`）

- 设置页面「关于」新增用户交流群二维码（自动缓存，离线可用）

- 代理配置支持（Settings > About > Developer Mode）

  - 支持 HTTP/HTTPS/SOCKS5 协议

  - 自动应用于 Claude Agent SDK 和应用更新下载



### Changed

- 改进 Windows 安装器升级体验，支持直接覆盖安装（无需先卸载旧版本）

- 优化网络连接池配置（降低资源占用）



### Fixed

- **Windows 平台关键修复**：

  - 修复 Windows 生产包无法启动的问题

  - 修复 Sidecar 连接失败（代理配置冲突）

  - 修复 Windows Tauri IPC 通信错误（CSP 配置不完整）

  - 修复构建脚本导致的配置缓存问题

  - 修复启动页工作区名称显示完整路径（应显示文件夹名）

  - 修复工具徽章 Windows 路径显示问题（3 处）

- 修复二维码加载失败问题（Windows CSP 限制）

- 修复代理环境下 localhost 连接失败

- 修复 Tab 关闭确认对话框无效（正在生成时关闭未被阻止）

- 修复 Windows 关闭最后一个 Tab 时程序退出

- 修复 React ref 在渲染期间更新（ESLint 警告）

- 修复多项代码质量问题（进程清理竞态、错误处理等）



### Technical

- 统一代理配置模块，消除代码重复

- Tab 关闭确认重构：使用 ConfirmDialog 替代 window.confirm()（符合 React 声明式编程）

- 路径处理标准化：优先使用 Tauri `basename()` API，同步场景使用 `/[/\\]/` 正则

- 完善错误处理和日志记录

- 增强构建脚本健壮性（清理验证、容错处理）

- 新增技术文档：代理配置、构建问题排查、Windows 平台指南



**详见**: [specs/prd/prd_0.1.7.md](./specs/prd/prd_0.1.7.md)



---



## [0.1.6] - 2026-01-30



### Added

- **Windows 客户端支持**

  - NSIS 安装包 (`ZhiShi_x.x.x_x64-setup.exe`)

  - 便携版 ZIP (`ZhiShi_x.x.x_x86_64-portable.zip`)

  - 自动更新支持（共用 Tauri 签名密钥）

- 新增 Windows 构建脚本

  - `setup_windows.ps1` - 环境初始化

  - `build_windows.ps1` - 构建脚本

  - `publish_windows.ps1` - 发布脚本（含 `latest_win.json` 生成）

- 新增 `src/server/utils/platform.ts` 跨平台工具模块

- **支持 `server_tool_use` 内容块类型**（第三方 API 如智谱 GLM-4.7 的服务端工具调用）

- **设置页面添加用户交流群二维码**

  - 位于「关于」页面，从 R2 动态加载

  - 网络异常时自动隐藏

  - 新增 `upload_qr_code.sh` 上传脚本

- **MCP 表单 UI 改进**

  - 优化服务器配置表单交互体验



### Changed

- `runtime.ts` 支持 Windows 路径检测 (`bun.exe`, `%USERPROFILE%\.bun`, etc.)

- `sidecar.rs` 支持 Windows 进程管理 (`wmic` + `taskkill`)

- 统一跨平台环境变量处理（消除 10+ 处重复代码）

- **全局视觉优化与设计规范更新**

- 工作区右键菜单「快速预览」改为「预览」

- **会话统计 UI 优化**

  - 「缓存读取」改为「输入缓存」（= cache_read + cache_creation）

  - 消息明细新增「输入缓存」列



### Fixed

- 修复 Windows 自定义标题栏按钮无效（缺少 Tauri 权限）

- 修复 UI 卡在 loading 状态（`chat:system-status` 事件未注册 + React 批量更新延迟）

- 修复 `MultiEdit` 工具完成后工作区不刷新

- 修复 MCP 服务器和命令系统的 Windows 跨平台路径问题

- 修复智谱 GLM-4.7 `server_tool_use` 的输入解析（JSON 字符串 → 对象）

- 过滤智谱 API 返回的装饰性工具文本（避免干扰正常内容显示）

- **Token 统计修复**

  - 从 SDK result 消息提取统计数据（更可靠）

  - 支持多模型分别统计（新增 `modelUsage` 字段）

  - 修复智谱/Anthropic 等供应商统计数据为 0 的问题

- 修复流式输出中空白 chunk 过滤（保留有效换行和空格）

- 修复进程终止信号被错误保存为错误消息

- 为未知工具添加兜底图标 (Wrench)



### Technical

- Windows 数据目录：`%APPDATA%\ZhiShi\`

- 添加 `buildCrossPlatformEnv()` 统一子进程环境变量构建

- 使用 `flushSync` 强制同步关键 UI 状态更新

- 装饰性文本过滤使用多条件匹配，避免误伤正常内容

- 新增 `ModelUsageEntry` 类型支持按模型分组存储 token 统计



**详见**: [specs/prd/prd_0.1.6.md](./specs/prd/prd_0.1.6.md)



---



## [0.1.5] - 2026-01-29



### Added

- 添加网络代理设置功能（开发者模式）

  - 支持 HTTP/SOCKS5 协议

  - 设置入口：设置 → 关于 → 点击 Logo 5次 → 开发者区域

  - Sidecar 启动时自动注入 HTTP_PROXY/HTTPS_PROXY 环境变量



### Changed

- 升级 Claude Agent SDK 从 0.2.7 到 0.2.23

- 建立 E2E 测试基础设施（Anthropic/Moonshot 双供应商测试）

- 统一 `/api/commands` 端点的命令解析逻辑

  - 使用 `parseFullCommandContent()` 替代 `parseYamlFrontmatter()`

  - 优先使用 frontmatter.name，回退到文件名

  - 提取 `scanCommandsDir()` 消除代码重复

- 统一版本记录到 CHANGELOG.md（移除 specs/version.md）



### Fixed

- 修复全局用户指令在对话 `/` 菜单中不显示的问题

  - `/api/commands` 端点新增扫描 `~/.zhishi/commands/` 目录



### Technical

- 代理设置提取 `PROXY_DEFAULTS` 常量，消除魔数

- 添加 `isValidProxyHost()` 验证函数

- Rust 侧同步添加默认值常量



---



## [0.1.4] - 2026-01-29



### Added

- 支持编辑自定义供应商的名称、云服务商标签、Base URL、模型列表

- 编辑面板内增加「删除」按钮，附确认弹窗

- 删除供应商时自动切换受影响项目到其他可用供应商

- 模型标签 hover 显示删除按钮（用户添加的模型可删除）

- 预设供应商支持用户添加自定义模型

- 预设模型显示「预设」标签，不可删除

- 历史记录显示消息数和 Token 消耗统计

- 新增统计详情弹窗（按模型分组、消息明细）

- 无 MCP 工具时显示引导文案，链接至设置页面

- 工作区右键菜单「引用」（文件/文件夹/多选均支持插入 `@路径`）

- 新建技能对话框增加「导入文件夹」选项（桌面端）

- Moonshot 供应商新增 Kimi K2.5 模型



### Changed

- 消息存储升级为 JSONL 格式（O(1) 追加，崩溃容错）

- 增量统计计算、行数缓存、文件锁机制

- Tab 切换时自动同步供应商、API Key、MCP 配置

- Slash 命令菜单键盘导航时自动滚动保持选中项可见



### Fixed

- 修复消息中断后 Thinking Block 卡在加载状态

- 修复 API Key 模式切换到订阅模式报错（`Invalid signature in thinking block`）

- 修复长文本（如 JSON）在消息气泡中不换行

- 修复历史记录「当前」标签不更新

- 修复历史记录按钮点击无法关闭

- 修复加载历史会话后新消息统计不更新

- 修复 switchToSession 未终止旧 session 导致模型/供应商切换失效

- 修复三方供应商切换到 Anthropic 官方时 thinking block 签名冲突

- 修复第三方供应商模型切换后 UI 卡住（thinking/tool 块加载状态未结束）

- 修复 AI 回复完成后 Loading 指示器和停止按钮卡住（补全 9 种结束场景的 sessionState 重置）

- 修复发送消息后不自动滚动到底部

- 修复系统任务（如 Compact）期间显示停止按钮的误导

- 修复进程泄露问题（SDK/MCP 子进程随应用关闭正确清理）

- 优化文件预览性能（React.lazy + useMemo 缓存）



### Technical

- 应用退出支持 Cmd+Q 和 Dock 右键退出的进程清理（RunEvent::ExitRequested）

- 进程清理函数重构，统一 SIGTERM → SIGKILL 两阶段关闭

- 启动时清理扩展至 SDK 和 MCP 子进程



**详见**: [specs/prd/prd_0.1.4.md](./specs/prd/prd_0.1.4.md)



---



## [0.1.3] - 2026-01-27



### Added

- 支持从 Claude Code 同步 Skills 配置（`~/.claude/skills/` → `~/.zhishi/skills/`）

- ProcessRow 显示任务运行时间

- 展开状态显示实时统计信息（工具调用次数、Token 消耗）

- 新增 Trace 列表查看子代理工具调用记录

- Settings 页面增加 Rust 日志监听



### Changed

- 技能/指令详情页焦点控制优化

- 描述区域支持多行输入

- 内容区域高度自适应视口



### Fixed

- 修复 Toast/ImagePreview Context 稳定性问题

- 统一 useEffect 依赖数组规范

- 统一定时器初始化模式

- 修复权限弹框重复弹出问题

- 修复 Settings 页面事件监听竞态条件

- 修复 tauri-plugin-updater 架构目标识别问题

- 移除非标准 platform 字段，符合 Tauri v2 官方 schema

- 修复事件发射错误处理

- 修复更新按钮样式（emerald 配色 + rounded-full）



### Technical

- 增加文件描述符限制至 65536，防止 Bun 启动失败

- 添加 `--zhishi-sidecar` 标记精确识别进程

- 实现两阶段清理机制（SIGTERM → SIGKILL）

- 明确 Tab Sidecar 与 Global Sidecar 使用边界

- Settings/Launcher 不再包裹 TabProvider

- Release 构建启用 INFO 级别日志支持诊断

- 调试日志包装 `isDebugMode()` 避免生产环境刷屏



**详见**: [specs/prd/prd_0.1.3.md](./specs/prd/prd_0.1.3.md)



---



## [0.1.2] - 2026-01-25



### Added

- 实现自定义服务商完整的 CRUD 功能

- 服务商配置持久化到 `~/.zhishi/providers/`



### Fixed

- 修复 MCP 开关状态与实际请求不一致问题

- 初始化时始终同步 MCP 配置（包括空数组）

- MCP 变化时正确重启 SDK 会话

- 切换配置时保持对话上下文（通过 resume session_id）

- 修复 AI "失忆" 问题

- 实现用户级 Skill 按需复制到项目目录

- `/` 菜单去重（项目级优先）

- 修复详情页交互问题（保存后自动关闭、名称字段、路径重命名）

- 修复 `/cost` 和 `/context` 命令输出不显示问题

- 正确处理 `<local-command-stdout>` 包裹的字符串内容



### Changed

- 设置页版本号动态读取

- 日志规范化（生产环境不输出调试日志）



**详见**: [specs/prd/prd_0.1.2.md](./specs/prd/prd_0.1.2.md)



---



## [0.1.1] - 2026-01-26



### Added

- 添加订阅凭证真实验证功能

- 设置页显示验证状态（验证中/已验证/验证失败）

- 支持拖拽文件到工作区文件夹

- 支持 Cmd+V 粘贴文件到工作区

- 支持拖拽/粘贴文件到对话输入框（自动复制到 `zhishi_files/`）

- AskUserQuestion 工具向导式问答 UI

- 单选自动跳转 / 多选手动确认

- 自定义输入框支持

- 进度指示器和回退修改

- Agent 日志懒加载创建

- 日志存储到 `~/.zhishi/logs/`

- React/Bun/Rust 日志统一到 UnifiedLogs 面板



### Fixed

- 修复 Anthropic 订阅检测逻辑（`~/.claude.json` 中的 `oauthAccount`）



### Changed

- 文件名冲突自动重命名

- Cmd+Z 撤销支持

- 30 天日志自动清理



**详见**: [specs/prd/prd_0.1.1.md](./specs/prd/prd_0.1.1.md)



---



## [0.1.0] - 2026-01-24



### Added

- Initial open source release

- Native macOS desktop application with Tauri v2

- Multi-tab support with independent Sidecar processes

- Multi-project management

- Claude Agent SDK integration

- Support for multiple AI providers:

  - Anthropic (Claude Sonnet/Haiku/Opus 4.5)

  - DeepSeek

  - Moonshot (Kimi)

  - Zhipu AI

  - MiniMax

  - Volcengine

  - OpenRouter

- Slash Commands (built-in and custom)

- MCP integration (STDIO/HTTP/SSE)

- Tool permission management (Act/Plan/Auto modes)

- Visual configuration editor for CLAUDE.md, Skills, and Commands

- Keyboard shortcuts (Cmd+T, Cmd+W)

- Local data storage in `~/.zhishi/`



### Technical

- React 19 + TypeScript frontend

- Bun runtime bundled in app

- Rust HTTP/SSE proxy layer

- Chrome-style frameless window

- 零外部依赖（内置 Bun 运行时）



**详见**: [specs/prd/prd_0.1.0/](./specs/prd/prd_0.1.0/) (21 个迭代 PRD)



---

