# Roadmap



> 版本任务池。**当前线：2.4.x（桌面 GUI 恢复 + 架构整改 + 协议单一源 + 多窗口/多标签 + 视觉/文案收口；2.4.0 / 2.4.1 / 2.4.2 / 2.4.3 均已发版）**。
> 简史：1.0.0 安全研究员版定型 → 1.1~1.3 能力/GUI 主线（TUI 退役）→ 1.4.x 研究档案 + auto loop → 1.5.0 触发权归人 → 1.6.x 战役原语 + Windows 配方 → 1.7.0 auto loop 策略治理 → 1.7.2 上下文压缩 → 1.8.2 CLI 自立 + 一机多 run → 1.8.7 团队大脑（双线制/角色三档/多引擎 P3b）→ 1.9.x 关键链路审计（1.9.9）+ code_query 语义查询（1.9.10）+ GUI v4 首批（1.9.11）→ **2.0.0 多环境**（环境面板/注视语义/xfer/台账/术语统一）→ **2.0.1 全链路审计修复批** → **2.0.2 任务假死/busy 安全切环境/档案锚线** → 2.1 TUI 唯一交互面 → 2.2.x 任务/记忆/验证/任务交付 → 2.3.0 会话隔离修复 → **2.4.0 架构整改（SSE/聊天/TUI 拆分 + 协议单一源）** → **2.4.1 桌面 GUI 恢复 + 2.4 GUI 缺口补齐**。
> 记录在案：「引擎多实例」2026-08-27 曾随 2.0 范围砍单——后由 1.8.7 P3b 多引擎注册表落地，2.0.2 busy 安全切换后能力完整兑现（**原砍单记录作废**，保留备查）。
> 讨论中（未拍板，见 `docs/design/audit-2026-10-18-os-readiness.md` §4）：OS 一梯队（线间通信/信号 + 统一命名空间）；团队方向冻结与否；AI 角色措辞正名。
> 状态约定：`[ ]` 未开始 · `[~]` 进行中 · `[x]` 已完成。任务细节不写在这里——细节进对应设计文档。
> **2.4.x 状态校正**：2.0.3 团队中继 / 2.0.4 密码通道 / 2.0.5 团队实机三连修、GUI 向导密码引导均已落地；Windows VM 配方 M1–M3 代码完成、实机验收仍待 Windows VM 硬件；GUI 已于 2.4 恢复（见 2.4.x 节）。历史 `[~]` 复选框保留原文备查。

> **形态注记**：2.1 曾移除桌面 GUI、只保留 TUI；2.4 起恢复桌面 GUI（Tauri + React，`src/gui/`，v2.0.8 基线 + 2.4 缺口补齐），与 TUI/CLI 共用 sidecar 和 `~/.zhishi` 数据。

---

## 2.4.x —— 桌面 GUI 恢复 + 架构整改（[x] 2.4.0 / 2.4.1 / 2.4.2 / 2.4.3 已发版）

- [x] **2.4.3 GUI 视觉与文案收口**：Research Console（仪器感 2.0）设计令牌与深浅主题重做（取色/排版/间距/圆角/焦点环/对比度 AA）、单色 SVG 图标集替代彩色 emoji、消息流去气泡改左右轨语言、统一模态壳与按钮三档、移除常驻 pulse 动画、修复正门底栏优先级与弹窗样式缺口；全界面文案去除 `sidecar`/`environment/*`/`PATCH`/`auto loop`/`fullAgency` 等实现术语，术语统一为设置/本机/档案/待决策/逐项审批与全自主/闲置环境，toast 与 tooltip 同步改写。
- [x] **2.4.2 多窗口/多标签 + 长任务进度/取消 + 测试自动化 + 架构收口**：工作区配置完整 CRUD、环境作业化进度/取消与文件传输进度取消、桌面通知/调度 bounce/超时 AbortSignal、jsdom 组件测试 + 固化 `test:gui-e2e`、安装包 E2E、懒加载/manualChunks/自动重连、真实多窗口独立会话（`open_session_window` + `lineSessionId` 注入 + 按线 SSE）、报告 findings 摘要与档案时间线/简报导出、`sidecar_util`/`admin-model`/`admin-agent`/`format`/`task-slice`/`line-slice` 拆分；文档校正与 2.4.1 回归。
- [x] **2.4.0 架构整改**（`docs/design/architecture-remediation-plan.md`）：任务/蒸馏单所有者、admin 路由清单化、线路绑定统一、SSE/聊天引擎/TUI 拆分、配置与协议单一源、环境驱动统一、记忆核心直连；删除 Rust 任务调度器与旧管理 API。
- [x] **2.4.1 桌面 GUI 恢复 + 2.4 缺口补齐**：
  - 恢复 `src/gui/`（React/Vite/Tailwind）与 Tauri 主窗口（`tauri.conf.json` frontendDist / window / `webview_cache` 版本化缓存）；恢复 attach 交互终端（term-pty + node-pty）。
  - GUI 单测（55 文件）+ 全量 Vitest + Go + Rust clippy；Headless Chrome/CDP 自动化覆盖正门/环境切换/图片附件/权限切换/任务创建/治理页签/导出流程；Tauri debug 窗口 E2E。
  - 2.4 缺口补齐：图片附件与权限模式、任务中心完整管理、环境工具链/字段编辑/镜像/文件传输、Agent（工作区配置）管理、专家编辑与研究事件晋升、研究蒸馏/域包自检/手工记录、信任事件/重置/导入、auto-run 详情/清理、`/sessions/new`、系统页 config/status/version/help/reload/readme-widget、报告 `/export` 结果模态与 zip 下载、档案简报与 severity/CVSS、模型目录刷新与 `serialToolCalls`。
  - 修复：GUI 启动时环境列表竞态（`chat:init` 后刷新）；`/export` 对齐 2.2 去脱敏语义；Tauri dialog 插件版本锁定；README/CLAUDE/user-guide/roadmap/Windows 发布文档同步；版本 2.4.1。

---

## 2.0.x —— 多环境 + GUI OS 骨架（[x] 2.0.0/2.0.1/2.0.2 均发版）

- [x] **2.0.0 多环境**（`docs/design/multi-env-design.md` v4）：环境面板（每环境在干什么/最近完成/点行即切）、注视语义、`/xfer` 跨环境直达、台账治理（同名合并/僵尸清理）、auto-run 环境任选、术语统一（线/假设链）、GUI v4 骨架（正门/三列/命令中枢/回执双轨/Markdown）
- [x] **2.0.1 审计修复批**（`docs/design/audit-2026-10-17.md`）：291 文件体检 → 15 项修复 + 真链验证（xfer 双容器冒烟/挂证据/rm 幂等）
- [x] **2.0.2 实机三修**：任务假死（流式纯文本 + Markdown memo）、busy 安全切环境（引擎不迁移，P3b 能力兑现）、档案锚线（跨线快照过滤）
- [~] **2.0.3 团队大脑内建中继**（remote relay：`ssh -L` 应用内建化，成员 GUI 零配置直连大脑）——设计 `docs/design/2.0.3-remote-relay.md`；relay.cjs + 前端本机全绿，Rust 侧待 CI 编译验证
- [~] **2.0.4 只密码设备主链**（passwordRef + plink/SSH_ASKPASS 密码执行通道 + secrets.env 集中供值）——动机：2026-09-06 砍「方案二」的前提是「推不进公钥的设备不存在」，现实已推翻（嵌入式/网络设备/老服务器）；D-T4「密码本体不落盘」红线不动（引用式消费，与断网 VM 的 guest 通道同口径扩到全 ssh）；v1 边界：文件传输/attach 明确报错，cred/op 引用形态不做
- [~] **2.0.5 团队模式实机三连修**（WREN 实机排障：一直连接中/切不回本机/server 自杀）——根因：①GUI 启动/退出清扫按 /zhishi/nodejs/ 误杀手工起的 LAN 大脑（kill_stale_processes 加 exclude + brain serve 恒带 --zhishi-brain 标记）②auth 闸对回环无豁免而本机模式不带 token=401 死锁（本机模式携带连接设置 token）③SSE 401/403 静默重试（立即上抛落 failed）；外加 `zhishi brain serve` 一等命令（内置 node 相对定位 server-dist，双布局）

## 1.8.0 —— Windows 研究配方族（office-lab / browser-lab / win-kernel）（立项，进行中）

**缘起（2026-09-22 用户拍板）**：Windows 研究支持力度补齐——域渗透挂起（组网拓扑机制另立项），主攻内核调试 + Office/浏览器。三个 VM 配方站在 pwn-win 已验证的机制上（adopt/build/快照/断网 guest 通道/能力推导全部复用），唯一机制增量 = `debug:` frontmatter 段（win-kernel 的 vmx 串口管道注入）。设计：`docs/design/windows-research-recipes.md`。

- [~] **office-lab + browser-lab**：版本钉死目标（sha256 供应链纪律）+ 符号自动配置 + oletools/sysinternals/cdb 工具链 + PageHeap/TTD 工作流——纯内容件（SKILL.md + setup.ps1）
- [~] **win-kernel**：`debug:` 段（frontmatter 校验 + vmEnvUp 的 vmx 注入，幂等）+ guest 内 bcdedit 调试三连 + WDK 可选段；本机 WinDbg 直连闭环
- [ ] 探测映射增量 + domain.json 挂 binary 域 + bump ENVIRONMENT_RECIPES_VERSION
- [ ] 验证：单测（debug 校验/vmx 注入幂等/探测映射）+ 实机 dogfood（windbg -k 断点命中 / oletools→PageHeap→cdb 一趟）

> 边界：AD/域渗透（组网机制）不在本版；GUI console 不做（无头为主）；所有下载件 sha256 钉死（D-T2）。

---

## 1.7.8 —— 本地研究环境（Windows 宿主）（已发版；1.7.9-1.7.11 三连热修）

**缘起（2026-09-20 用户拍板）**：Windows 本机漏洞研究场景（宿主机即靶标）。拍板口径：**流程与其他环境一致，不引入新自动化**——本地环境为内置已登记条目（无需登记），探测/补装复用现有机制（capability-derive 批量探测 + engine-install 半自动，人点触发），大模型不参与环境配置。设计：`docs/design/local-env-design.md`。

- [x] **核心**：kind='local' 内置条目 + env-exec 本地通道 + selection 转正 + boundary 新增 system-config 越界类 + bg Windows 路径 + capability 探测面（vswhere）+ winget 半自动补装
- [x] **验收**：选定 local → 探测 → 人点补装 → agent MSVC 编译 + cdb 调试闭环（实机五连发验证）
- [x] **1.7.9-1.7.11 热修**：本机 GUI 准入放行（点击即锚定）→ 归位「运行中」组 → 拒绝配方绑定（能力面=实机探测，绑定即虚假能力）——全部已发版

> 边界：内核/BSOD 级研究仍走 pwn-win VM（快照不可替代）；GUI 深度入口后续 slice。

---

## 1.7.7 —— auto 重做（auto run == auto loop，最小语义）（实现完成已发版）

**缘起（2026-09-19 用户拍板立项）**：auto 过度设计——1.4.1 的 5 暂停点 + 1.7.0 的策略文件都是给「被削弱的 auto 路径」打的补丁（auto 场景缺 caps/域/研究记忆注入、turnTimeout 10min 缺省杀研究回合、澄清只能暂停）。用户定稿最小语义：**auto = 目标 + 验收条件（OR，任一满足即达成）+ 强制超时**；循环内一切自走（空转 K=3 注入话术继续、歧义自主决策、工具失败继续、provider 连击 N=5 退出），人只做三件事——开局定目标、中途 Esc、结束读报告。steering 关闭、报告模板不动、campaign 独立不并入。设计：`docs/design/auto-redesign.md`。

- [x] **对齐先行（设计 §5）**：auto-run 场景同权注入 caps/域/研究记忆（chat-engine 场景装配）；turnTimeoutMs 纯 liveness 守卫（24h）；AUTO_RUN 通道文案去「暂停点/验收点」。对比验证完成：同任务 GUI 交互 vs auto-run——路径对齐效果实证（auto 从 turns=1 秒停进化到 3 轮 60 工具调用高质量论证；GUI 6h+ 持续拆墙），设计输入全部提取入稿
- [x] **删补丁（设计 §3/§6）**：策略文件五节 + 5 暂停点 + verdict 终审 + budget 续命 + CLI/GUI 双模式分裂全部删除——auto-run.ts 1996→948 行；declare 改 OR 语义 + 证据预检回注；GUI 表单三字段 + 可选空转话术；CLI 删 verdict/budget/--policy-file 加 --stall-prompt；sse 事件族收缩
- [~] **验证（设计 §7）**：单测（OR 预检 / N=5 退出 / 超时 stopped / 互斥 / 愈合）全绿；typecheck + unit 2365 + 全量 2540 + lint + depcruise 全绿；**dogfood 待实机**（含 §4b 交付物走查）

> 边界：campaign（1.6.8）不动；越界 ask（D14）保留；开局快照 / checkpoint / 证据预检 / 报告保留。

---

## 1.6.9 —— 引擎健壮性（假死/通道自堵/环境故障升级纪律）（完成）

**缘起（2026-09-09 第三轮轨迹分析裁决，用户拍板立项）**：冷读轨迹（不谈挖掘）抓到两个 P0 + 一个纪律缺口，全部实锤：①**turn 假死**——模型把 output 预算全烧在 thinking 上（2 万 token 零可见内容零工具调用），引擎判 turn 结束收工，后台编译报错无人知晓，假死 9.8 小时（mtste950；同族：mtst9nns 16s 纯 thinking 零产出被用户手动杀）；②**exec 通道自堵**——超时命令进程不杀，单通道串行被堵死，后续命令全部排队超时（mts9dvha 07:48 起 76 分钟）；③**环境故障升级无纪律**——同一 agent 同会话内，环境挂了有时 76 分钟静默自扛、有时秒级文本求援，行为漂移看心情。

- [x] **#1 turn 空产出检测与续跑**：turn 结束时判定「零可见内容 + 零工具调用」（thinking 烧穿形态）→ 自动续跑一轮（注入「刚才的输出被截断/空了，继续」类提示）+ 达上限（防死循环）则升级人（request_decision/明确报错广播）+ GUI 可见（空 turn 不得静默）；thinking 截断的检测信号（finish_reason=output_limit）进判定
- [x] **#2 exec 超时杀进程**：env_exec 超时后强杀远端进程（posix `timeout`/kill 树包装、windows taskkill /T /F——bg-exec 已有同族件可参照）；通道自堵检测（连续 N 次超时）→ 明确报错 + 升级
- [x] **#3 环境故障升级纪律**：kernel/教学段写死「环境故障 N 分钟（或 M 次探测）未恢复必须升级人（request_decision），不得静默自扛」——纪律件 + 轨迹实证案例入注释

> 边界：不做 exec 通道并发化（架构重写，1.6.9 只做超时杀+自堵检测）；记忆层读侧（archive 读 op/recall 接线）与武器化慢循环对策是 1.6.8 之后的专项，不在此版。
> 验收：#1 有「截断 turn → 自动续跑/升级」的测试证据 + mtst9nns 形态回归（16s 纯 thinking 不再静默）；#2 超时强杀有测试；#3 纪律进 kernel 段。

---

## 1.6.8 —— 战役原语（discovery campaign）（代码完成已发版，待实机验收实验）

**缘起（2026-09-09 用户拍板立项）**：轨迹裁决——挖掘无效的根因是系统没有「发现式搜索」的任务形态。挖掘不是更长的任务，是**战役**：假设队列 + 搜索基座（fuzz 是之一）+ 信号反馈（覆盖率/崩溃/指纹）+ 分支剪枝 + 墙钟预算（天级非轮次级）+ 事件驱动的 agent 介入（信号驱动非轮次驱动）。零件都在（auto loop/research_archive/env_bg/fuzz-runner），缺编排原语。1.6.7 dogfood 已取证（`docs/design/experiment-fuzz-dogfood.md`）：首需求 = **零崩溃时的破冰回路**（盲跑 121k execs 0 崩溃 vs 引导秒级命中——盲跑是基座，引导回路是产出引擎）。

- [x] **设计稿**：`docs/design/discovery-campaign.md`——战役状态机（running/plateau/破冰/分拣/收口）+ 信号源注册表（bg 完成回注泛化）+ 墙钟预算与 auto loop 的关系 + 与 crash-triager 深挖的接口 + 反例与砍单
- [~] **战役原语实现**：按设计稿（6ee1952——M1 mission 全链 + M2 战役运行时 + /tasks 卡片；验收实验待实机）

> 边界：1.6.7 接线件（R1~R3/R5）是地基已落地；delegate_task 同步 await 与战役的异步介入语义冲突是设计稿要解的核心题；环境聚合（多对多合成）不在此版。

---

## 1.6.7 —— 实机反馈修复 + 挖掘链路接线 + fuzz dogfood 实验（完成——判定：接线全部落地，dogfood 成立，报告 docs/design/experiment-fuzz-dogfood.md）

**缘起（2026-09-09 用户实机反馈四条 + 两轮轨迹分析）**：1.6.4~1.6.6 发版后实机 dogfood 暴露三条显示/语义 bug（#1~#3）；第四条「研究有效、挖掘无效」经两轮轨迹分析（25 事件 + 17 会话 + 6 天日志）裁决：**挖掘链路从未真正启动**——设计层缺「发现式搜索」正向回路（剧本只为复现优化）；架构层三处断线（子代理可发现性 / bg 完成不回注 / 环境单点）；实现层最后一公里（名册不进 prompt、intel 未建索引）。agent 能力被轨迹反证（x1→x50 受控迭代打出 root）——不是模型问题。用户拍板：1.6.7 只做接线 + 取证，结构件（战役原语）挂 1.6.8 预立项——按 1.6.1 实证纪律，零负样本不重设计。

- [x] **#1 运行中环境别名显示**：label 优先级反转（别名压住引擎实例名，docker/hyperv/vbox 同修）+ AttachView 头显别名；envTag 安全锚走机器名 by design 不动（a1bcf0b）
- [x] **#2 /reset 语义核查与对齐**：查实——清上下文 + 新轨迹懒惰落盘 + 旧线封存（语义自洽）；真坑是历史面板死行（回看 404/载回开空线）→ 修复：解绑时旧线 id 存 `archivedLoopSessionId`，只读回看回落，恢复/载回不消费（防复活纪律不变）；user-guide 补全破坏性副作用与 env reset 撞名区分（a1bcf0b）
- [x] **#3 版本展示面归一**：README 头部版本行进 sync-version.js 同步链（硬失败纪律同款；1.4.8/1.4.9/1.6.6 第三次犯，四面全收）（a1bcf0b）
- [x] **#4 漏洞挖掘有效性分析**：两轮轨迹分析出书面结论（见缘起裁决）——五断点 + 三层裁决，证据带轨迹引用
- [x] **#5 R1 子代理可发现性（74d208a）**：系统提示加「可委派子代理」段（按域收窄的名字+一句话用途+何时用）；delegate_task 描述补场景提示（长跑 fuzz/批量崩溃分拣应委派）
- [x] **#5 R2 bg 完成回注 loop（74d208a）**：chat:bg-finished 注入 loop（消灭 sleep 轮询——单会话 47 次/40% 墙钟的浪费）
- [x] **#5 R3 环境 select 探活（74d208a）**：选中时一次 env_exec 探活，鉴权失败当场报 + 引导 1.6.5 密码引导修复
- [x] **#5 R5 小件（74d208a）**：intel 未构建引导（会话内首查即提示 update）；research_events task_kind 加 `fuzz`（可观测性）
- [x] **#6 fuzz dogfood 实验**：真目标端到端（harness → AFL 后台长跑 → 崩溃去重 → crash-triager 分拣）——不是验收门是**实验**：它怎么死、死在哪，就是 1.6.8 战役原语的一手需求。**判定成立**（报告 `docs/design/experiment-fuzz-dogfood.md`）：配方两坑实证修复（dea51d1）；核心数据点——盲跑 121k execs 0 崩溃 vs 引导触发秒级命中（与 1.6.1 对照实验互证：挖掘的第一变量是引导不是算力）；1.6.8 首需求 = 「零崩溃时的破冰回路」（盲跑基座 + 平台期触发引导）

> 边界：不动战役原语设计（1.6.8 取证后动工）；环境聚合（多对多合成）暂缓——dogfood 若暴露环境摩擦为瓶颈再升优先。
> 验收：R1/R2/R3/R5 有测试证据；#6 出实验报告（成功/失败明账，失败点即 1.6.8 输入）。

---

## 1.6.6 —— 环境改名（别名）（完成）

- [x] **environment/rename + CLI/GUI 双入口**：registry `renameEnvironmentEntry` 纯函数（只动 name，id 身份不改；空名清除别名）；admin 端点落盘；CLI `env rename`；GUI 侧栏 ⋯ 菜单「✏ 重命名…」模态。新增 9 测试，全量 2523 绿（41ae505）

---

## 1.6.5 —— 凭据门槛消除（密码引导 → 密钥落地）（代码完成已发版，待用户实机验收）

**缘起（2026-09-06 用户拍板）**：VM/SSH 环境长期凭据只有密钥形态（D-T4 红线：不落盘），adopt 路径已自动生成密钥（用户无感），但**手动登记路径**（`env add` 已有 VM/SSH 靶机）要求用户自己生成密钥、自己把公钥塞进 guest——不懂密钥的用户卡死在这里。方案拍板：**方案一为主线**——登记时现场输一次密码（不落盘），自动生成/复用密钥对 + 经密码通道推公钥进 guest，条目只落 keyPath（「一次密码，永久密钥」，红线不动）；**方案三兜底**——GUI 向导加引导（自动生成密钥默认勾 + 图文指引）。方案二（密码持久化 passwordRef + plink/SSH_ASKPASS 第二凭据主链）不做——工程量与攻击面双涨，无「推不进公钥」的真实场景支撑。

- [~] **公钥推送共用件**：从 vm-adopt 提取「密码通道推公钥」为独立能力——linux（plink 密码通道写 `~/.ssh/authorized_keys`，复用 buildPlinkArgs + hostkey 钉指纹）；windows vm（复用 M2 vmrun 引导：guest 无 sshd 时经 copyFileToGuest/runProgramInGuest 推 key 到 `administrators_authorized_keys` + 钉 ACL；已有 sshd 则走 ssh 密码通道）。幂等（公钥已在不重复写）
- [~] **`env add` 密码引导分支**：`--key-path` 缺省且现场给了密码（CLI 隐藏输入，不落盘）→ 先跑密钥引导（生成/复用 `~/.zhishi/keys/` 密钥对 + 推公钥）→ 再按 keyPath 登记。服务端 `environment/add` 收瞬传 password 字段（不落 config.json，registry FORBIDDEN_SECRET_FIELDS 纪律不破）；失败给可读指引（密码错/通道不通/目标不支持）
- [~] **GUI 向导引导**：SSH/VM 接入步骤——keyPath 为空时显示「密码引导」可选区（一次性密码框 + 「自动生成并配置密钥」默认勾）；执行链复用同一端点；失败文案与 CLI 同口径
- [~] **回归 + 文档**：user-guide 凭据段更新（「一次密码」路径写清）；全量测试绿 + tsc + eslint + depcruise

> 边界（不做）：密码持久化主链（passwordRef + plink/SSH_ASKPASS 全链适配）；ssh-agent 转发语义变更；非 vm/ssh 的 kind（docker 无凭据语义）。
> 验收：CLI + GUI 双路「零密钥知识」登记一台 linux ssh 靶机与一台 windows VM 全通；密码全程不落盘（config.json/日志/进程残留核查）；既有 keyPath 路径行为不变。

---

## 1.6.4 —— Windows VM 漏洞研究环境（代码完成已发版，待用户实机验收）

**缘起（2026-09-06 用户拍板，三轮讨论收敛）**：目标——Windows 上的漏洞挖掘、验证、复现达到与 Linux 环境同等体验。目标画像锁定：**源码可见 + 闭源、纯用户态、VMware 优先**。现状断点：adopt 硬假定 apt 系（Windows guest 报 UNSUPPORTED_GUEST）；能力探测/`env open`/extract 未消费 osFamily；**传入通道空白**（全仓无 `copyFileToGuest`，PoC/语料传不进 VM）；配方系统只认 bash；无 Windows 配方。方案三层模型：**通道层**（osFamily 全链消费 + 传入通道）→ **养成层**（配方 ps1 化 + Windows adopt）→ **工作流层**（stack-hash/crash-triager/fuzz-runner 的 Windows 对齐——「和 Linux 一样的效果」兑现层）。

- [~] **M0 通道层补全**（代码完成，待用户实机验收）：能力探测 PowerShell 协议（`recipes.ts` TOOL_PROBE_COMMANDS/buildToolCheckScript 按 osFamily 分派 + `capability-derive.ts` 接线）；`resolveEnvOpenCommand` 消费 osFamily；extract basename 兼容 Windows 路径；vmrun `copyFileToGuest` 封装 + `environment/push` 端点；vm-guest-exec windows 分支补单测（现零覆盖）。**验收门**：手备 Win VM（OpenSSH Server + VMware Tools）登记后 up/exec/open/push/extract/探测全通
- [~] **M1 配方 ps1 化 + `pwn-win` 配方**（代码完成，待用户实机验收）：frontmatter 认 `setup.ps1`；`provision.ts` 补齐链路 PowerShell 分支（`-EncodedCommand` 替代 base64|bash，sudo 预检换管理员组判定）；`bundled-environments/pwn-win/`（SKILL.md + setup.ps1，幂等可重放；包管理器 choco 兜底 + winget 优先——裸 VM 常缺 App Installer；必装段：Git/Python/LLVM(clang-cl)/VS Build Tools(VCTools)/cdb(SDK Debugging Tools)/Sysinternals/Ghidra headless/procdump；可选段：WinAFL+DynamoRIO、x64dbg；`_NT_SYMBOL_PATH`/WER LocalDumps/gflags PageHeap 封装；Defender 排除项引导）。**验收门**：实机重放 setup.ps1 幂等，探测全 OK
- [~] **M2 Windows adopt**（代码完成，待用户实机验收）：`vm-adopt.ts` Windows 路径——Add-WindowsCapability 启用 OpenSSH Server → 建 `researcher` 用户 → 公钥落位（`administrators_authorized_keys` 怪癖：管理员用户 key 落 ProgramData 不落用户目录，ICACLS 权限位）→ 跑 setup.ps1 → `shutdown /s` → `zhishi-clean` 快照。**验收门**：干净 Win VM 一条 `env adopt` 养成；之后 `env up` 回滚干净现场——与 Linux 体验同构
- [~] **M3 工作流层对齐**（代码完成，待用户实机验收）：stack-hash 的 cdb 变体（顶帧指纹）；crash-triager Windows 变体（cdb batch `!analyze -v` + !exploitable 可利用性初判）；fuzz-runner osFamily 分支（源码线 libFuzzer 走已有 bg-exec Windows 分支；闭源线 WinAFL corpus/winafl-cmin/崩溃回收约定，harness 选型+偏移定位为 per-target 人工环节写进 SKILL）；TTD 采集 + PageHeap 开关指引进 SKILL。**验收门**：双端到端 demo——① 源码目标 clang-cl 构建 → fuzz → 崩溃 → triage → 报告；② 闭源目标 WinAFL 样板流程跑通、crash 落盘回收

> 边界（不做）：内核 fuzz（WDK/syzkaller/kAFL 路线，另一个量级工程）；Hyper-V PowerShell Direct / VBox guestcontrol 断网通道（VMware 优先，后续按驱动需求再排）；从 ISO 零建 VM（unattend.xml，模板自动化单列）；GUI 向导 Windows 分支补强（CLI 入口够用，不阻塞主线）。
> 实际落地（2026-09-06，四个里程碑一次串行交付）：M0 通道层（探测双族协议/push 传入通道/open·extract 消费 osFamily，7135d8c）→ M1 配方 ps1 化 + pwn-win（594d90a）→ M2 Windows adopt（vmrun 引导开路→SSH 公钥接管，3d478d2）→ M3 工作流层（stack-hash.ps1/agent Windows 分支/SKILL 指引，cdee0c3）。本机实机已验：setup.ps1 与引导脚本 PS 5.1 解析、provision 包装链成功/失败两路、stack-hash ASan 通道。新增 34 测试，全量 2492 绿 + tsc + eslint + depcruise 450 模块零违规 + 双构建 + cargo check 绿。**待用户实机验收**（各里程碑验收门：真 Windows VM 走 adopt → up/exec/open/push/extract/探测全通 → 双 fuzz demo）。
> 已知风险：① VS Build Tools 静默装实机稳定性（多 GB、偶发重试）；② `administrators_authorized_keys` ICACLS 权限位（错一位 sshd 拒 key）；③ WinAFL/DynamoRIO 新 Windows 版本兼容性（退路 Intel PT 模式或 Jackalope/TinyInst，M3 实机定）。
> 验收：每里程碑实机验收门过；全量测试绿 + tsc + eslint + depcruise 零违规。

---

## 1.6.3 —— 技术债务清扫（测量驱动，8 项全修）（完成）

**缘起（2026-09-03 用户拍板）**：旧债清单（god file/引擎单例/IO 纪律）实测确认已全部还清后，对当前代码做新债务测量（六维度：文件体量、IO 纪律、模块级状态、变更热度、测试覆盖、遗留挂账），逐条过堂核实（含 file-lock 定性修正：真实风险是「误守死锁」非「误破活锁」——持有者崩溃+pid 复用时 Windows 拒绝破锁致状态文件永久 ConfigBusyError）。用户拍板 8 项全修。

- [x] **#1 file-lock win32 start-time 检测**：`getPidStartTimeMs` 补 win32 分支（PowerShell `Get-Process.StartTime`，仅 stale 判定路径调用；通道失败仍保守拒破）——pid-reuse 测试在 Windows 从 skip 变实跑（e29a8c4；附带归一该测试文件损坏的 `\r\r\n` 行尾）
- [x] **#2 fetchRef 消费端**：GUI 占位行同步落位 + 自动取回后按原事件名原位归约（时序不破），CLI `zhishi refs get <id>` + printResult 深扫指引；GC/404 双端降级（b5ca8f6）
- [x] **#3 会话主干直接测试**：SessionStore/agent-session/crash-log/routes-sessions 补 70 例直接单测（9f2eb98）；上报疑点 3 条（migrateToJsonl 并存清理分支疑似死代码、saveSessionMessages 吞写盘错误、crash-log 进程级状态不随 ZHISHI_DATA_DIR 重置）——记录在案未修
- [x] **#4 auto-run 记录清理端点**：`auto-run/clear`——id 删单条 / 缺省清终态（可 workspace 过滤）；活跃（running/paused/awaiting-verdict）拒删返回可读 4xx（f8481e1）
- [x] **#5 deferred init 可重试**：`POST /health/ready/retry`——原子协调器防并发重试，从失败 phase 起重跑、跳过已完成 phase；503 结构化带 retryable:true（f8481e1）
- [x] **#6 listEvents 1000 饱和**：`listResearchEvents` 加可选 `workspace` 参数（过滤前置：SQL 不下 LIMIT、JS 侧 workspacePathsEqual 过滤后 slice；limit 语义修正为「本工作区最新 N 条」），三处调用点对齐（f8481e1 + 9257b4e）
- [x] **#7 docker checkpoint task.md**：`buildDockerTaskMd` + 容器内 base64 写入 `/workspace/task.md`；容器停止降级写宿主 bind-mount 同一文件（现场不丢 + 告警）；恢复读回走既有 taskmd/env_exec 通道（9257b4e）
- [x] **#8 删除镜像端点**：`environment/image-remove`——双安全闸（登记环境占用拒删 / 任何容器引用拒删），docker rmi 不带 -f（f8481e1）

> 实际落地：8 项全修，新增 131 测试（2458 全绿）+ tsc + eslint + depcruise 450 模块零违规 + GUI 构建绿。

> 边界：每项带测试；不引入新依赖（win32 检测用系统 PowerShell）；不改挂账项的既定取舍（1.4.5「不修」五条、bg reset 不连坐等不翻案）。
> 验收：全量测试绿 + tsc + eslint + depcruise；每项修复有对应测试证据。

---

## 1.6.2 —— crash-triager 深挖模式（崩溃变体分析）（完成——dogfood 第二家族复测通过，A 方案零接线盖棺）

**缘起（2026-09-03 用户拍板，五轮讨论收敛）**：1.6.1 三组对照实验判定「成立」（LLM 变体深挖 63s vs 愚蠢回灌 23.2min，设计 `docs/design/experiment-crash-variant.md` §6.5 五条落地建议）——按既定决策把深挖模式产品化进 crash-triager。讨论收敛的设计原则：**深挖 = 源码理解驱动的变体分析**（非「LLM 帮忙 fuzz」）；**零方法论接线**（A 方案——1.6.1 实验证明无 SOP 注入模型自身够用；whitebox 引用属机制外私门，不做）；**机械约束下沉、价值判断上交**（「有源码可读」是唯一硬前提；预算与「值不值得深挖」归 auto loop/人，agent 定义零预算纪律）；**负结果语义净化**（假设耗尽→outcome=fail 落库；预算耗尽被砍不落库——防假负结果污染蒸馏弧）。

- [x] **crash-triager.md 深挖模式**：五步流程（复现基准指纹 → 根因结构化（过门）→ 同族扫描（根因模式→检索模式，含扫描输出收敛纪律——dogfood 首轮暴露后补，161b050）→ 定向构造+验证门（崩溃且栈指纹≠种子，硬标准）→ 分流（新类走批处理入口独立落 research_events；假设耗尽 outcome=fail 落负结果））+ 产出纪律（变体落 `triage/variants/`）
- [x] **stack-hash.sh**：栈指纹工具（信号+顶 N 帧 hash），fuzz 配方 `examples/` + fuzz-vm `setup.sh` 内嵌同文本，SKILL 双双提及（02ca497）
- [x] **fuzz-runner.md 一句话**：深挖产出的验证变体落 `fuzz/corpus-in/` 时下一轮带上（02ca497）
- [x] **dogfood：第二 bug 家族复测**：glibc iconv（CVE-2024-2961）SS2 种子（`2A48`）→ 独立产出 SS3 变体（`2B49`/`2B4A`，plane-3 字符甚至不在人工预验清单）。两轮：首轮 150k 累计预算耗尽在扫描阶段（暴露扫描收敛缺口 + 预算口径记录 + 验证文件误留工作区卫生事故），第二轮修复后通过（发现点 ~242k 累计 / 84s）。判定与污染审计见 `docs/design/experiment-crash-variant.md` §7。**A/B/C 接线裁决：A 零接线盖棺，B/C 维持不立项**

> 边界（不做）：语料扰动变体生成（实验 1 变体即中，dogfood 证明需要再加）；whitebox/expert 任何引用；批处理模式一行不改；引擎/GUI/auto loop 不动；预算数字不进 agent 定义。
> 验收：iconv 复测按锁定判据过/不过明账；不过 = 机制不成立，回炉不标 done。

---

## 1.6.1 —— 崩溃变体深挖实验 + AFL 开关文档化（完成——实验结论「成立」，建议 1.7.0 立项 crash-triager 深挖模式）

**缘起（2026-09-03 用户拍板）**：colony / Fuzzillai 对照评估中「崩溃变体深挖闭环」被列为 1.7.0 候选，但反证三刀（真实使用中 fuzz 断链未造成过损失；Fuzzillai 同类闭环 0 新 bug 的负证据；零 LLM 成本基线「afl-tmin 回灌」从未被对比过）未过——故**先实验后立项**：用三组对照（LLM 深挖 / 愚蠢回灌 / 空基线）裁决 LLM 变体生成有无增量，通过才进 1.7.0。攻击面地图制品经会话数据测量（重访率≈0）已证伪砍单。设计与判定标准锁定：`docs/design/experiment-crash-variant.md`（标准先于实验提交入库）。

- [x] **实验方案锁定入库**：判定标准、三组对照、防过拟合纪律先提交（b562120）
- [x] **注入靶 + harness 搭建**：cJSON v1.7.18 注入同根因兄弟 bug 对（escape_track / key_audit，定长全局缓冲写入无边界检查），afl-clang-fast + ASan harness。注入教训：static+只写不读在 -O1 被 DSE 消除，改非 static 解决
- [x] **三组对照执行**：A（deepseek-v4-flash，63 秒 / 92k tokens 内产出 bug B，1 变体 1 命中 0 假阳性，轨迹零污染）/ B（afl-tmin 回灌，23.2 分钟出 bug B，2.23M execs）/ C（空基线，32.2 分钟出 bug B，3h 未出 bug A）。glibc iconv 参考组未跑（主实验结论已明确，参考组不再改变判定——记录在案）
- [x] **实验报告**：按锁定标准判定**成立**（A 63s < B 1394s 的 1/2，显著快 22 倍；LLM 增量是速度非独占，诚实边界见设计文档 §6.4）；结论与 1.7.0 建议已补入 §6（立项 crash-triager 深挖模式，5 条落地要点）
- [x] **AFL 开关文档化**：`fuzz/SKILL.md`、`fuzz-vm/SKILL.md`、`fuzz-runner.md` 补「非默认开关取舍」决策表（cmplog / `-x` / `-use_value_profile=1`；LAF-Intel、MOpt 暂不采用及理由）——只加文档，不改默认行为（5ebd989）

> 边界（不做）：crash-triager 深挖模式的产品化实现（那是实验通过后的 1.7.0 事）；AFL 默认行为变更；任何新工具/store。
> 验收：实验按锁定标准出明确结论；文档改动 review 通过。

---

## 1.6.0 —— auto loop 全链路验证、检查与思考（进行中——审计+修复完成，待用户实机 dogfood 验收）

**缘起（2026-09-03 用户拍板）**：auto loop 自 1.4.1 落地后经历了 1.4.6 复杂任务优化、1.4.7 打磨、1.5.0 检查点、1.5.15 观察流/收官注回/终审关窗、1.5.16 看门狗与人工接管——累计补丁十余处，每个补丁都各自验证过，但**整条状态机从未作为一个整体被完整验证与审视过**。本版对 auto loop 做一次全链路体检：完整验证（每个状态转移实机走通）、检查（逻辑一致性/死状态/竞态/边界）、思考（设计是否偏离初衷——研究员到底怎么用它）。

- [x] **状态机完整性审查**：枚举 auto loop 全部状态与转移（starting/running/paused（budget/stall/repeated-failures/decision/provider-error）/awaiting-verdict/completed/stopped），逐一确认：每个转移有代码路径、有事件、有 GUI 呈现、有测试覆盖；找出「不可达状态」「回不去状态」「丢事件转移」
- [x] **竞态与边界检查**：sidecar 重启愈合、作答与轮次交错、预算与学习校准（1.5.3）交互、detach 超时后台 turn 与下一轮交错、observation 卡与终审模态并发
- [ ] **实机 dogfood 矩阵**：正常达成（pass 出报告）/ 终审 fail 续跑 / 预算耗尽续命 / 空转暂停继续 / 反复失败暂停终止 / provider-error 人工接管 / 供应商挂起看门狗中断 / 中途 Esc 终止 / sidecar 重启恢复——逐场景实机走查记录
- [ ] **设计对照**：对照 `docs/design/auto-loop-design.md` 的初衷（目标式研究循环、验收条件锁定、人只在暂停点介入）——现状是否漂移；auto loop 与交互会话的边界（收官注回后的形态）是否清晰
- [ ] **回归 + 文档收口**：发现的问题按严重程度修复或记录在案；auto-loop-design.md 与 roadmap 同步为「现状即文档」

> 实际落地（2026-09-03，四面审计 → 用户复核实锤 → 全修拍板 → 三批修复）：**审计发现 54 条（去重约 30 个独立问题），用户复核后全修**。第一批设计级：①终审按轮重置（controller 加 __resetVerdict，第二轮起终审恢复人可介入——此前旧 verdict 永不清零，第二轮起被自动消费）；②决策超时语义重写（未答不静默续跑——无限等对齐 budget；已答 marker 缺失从 resolved 记录读 choice；消除 10 分钟暂停循环）；③fail 语义统一（GUI 文案改实「注回修正续跑」，不再本地翻 stopped——此前 GUI 说终止服务端续跑，直接误导拍板）；④live 证据预检接线（parseVerdictRequest 认 criteriaPrecheck/evidence.refs——此前 live 弹窗恒「无证据」骗终审人）；⑤收官注回 envKey 口径归一（envKeyForSelection——1.5.13 死链路复活）。第二批闭环：⑥重启愈合与孤儿兜底统一（awaiting-verdict 不再被愈合标 stopped）；⑦paused 形状认扁平 pauseReason + fixture 换真实 wire 形状；⑧updatedAt ISO 解析（stale 守卫复活）；⑨resumed 事件全链（5 个恢复点补广播 + SSE 白名单 + GUI 消费——此前观察卡永久卡 paused）；⑩bg 按归属线回收（不再跨线互杀）；⑪waiters 泄漏修复（WakeHandle cancel）；⑫activeRuns 终态清理 + 终态清线内 pending/声明。第三批一致性：tokens 预算乘校准系数、started 事件发 criteria 数组、paused 补 summary、completed 态不复活、paused reason 'decision' 补齐、fail 加 note 输入、time 预算扣暂停等待、单实例闸 workspacePathsEqual、provider-error persist 前刷新 spent、Esc/resolveVerdict 竞态拒绝、GUI 注释漂移（GET→POST/continue 通道/快照字段）、loadAutoRunState 恢复不重置 verdictDismissed、AutoRunStream 换线重置 items。回归：新增 ~50 单测；全量 2327 测试绿 + tsc + eslint + depcruise 440 模块零违规 + 三构建绿。
> 记录在案（低优先，未修）：CLI 无 auto-run 命令族（GUI 专用面，不补）；auto-run 记录生命周期无清理端点（设计 §10 挂账，下版再议）；docker checkpoint 的 task.md 未实现（设计 §4 半实现）；stall 的 listEvents limit 1000 饱和与同工作区交互线串线（窄边界）；bg reset 路径全收不连坐（有意保留）。
> 边界（不做）：auto loop 新功能（本版是验证与审查，不加能力面）；架构重写（god file 拆分不在此列）。
> 验收：状态机转移图全绿（每个转移实机或测试走通）；dogfood 矩阵逐场景结论落档。

---

## 1.5.10 —— docker 环境改镜像为主（进行中——代码完成，待用户实跑验收）

**缘起（2026-09-01 用户拍板，两轮设计修正定稿）**：现状是容器为主——envUp 每次都跑 docker build、down 即删容器（现场全丢）。用户两轮定调：①「正常的 docker 环境应该是镜像，镜像派生出容器」；②「镜像不应该由 zhishi 私下持久，而应该挂进『本机已有』对接」——镜像是既有发现面的一等成员。最终三层模型：**镜像持久（本机已有可发现可启动）→ 容器持久（现场，stop/start）→ /workspace 持久（成果，bind mount）**。

- [x] **「本机已有」接入镜像**：发现面除容器外列出本机镜像（zhishi-env-* 及可识别镜像）——镜像行一键「启动为环境」（run 派生容器 + 登记进注册表）
- [x] **容器现场持久**：down 语义销毁改暂停（stop 不 rm）；up 链路重排——有容器（含已停止）→ docker start（现场续上）→ 无容器有镜像 → run 派生 → 无镜像 → build → run
- [x] **显式重建/重置入口**：「重新构建」（镜像坏了/要新配方内容——不看缓存强 build）+「重置」（rm 容器 + run 新容器——要干净房间时人选）
- [x] **登记语义对齐**：discover/adopt 链路（matchRegisteredEnv 同族命中）对镜像来源的容器正确归属配方
- [x] **回归 + 验证**：envUp 三分支单测（start 已有/start 派生/build+run）+ down 只 stop + 幂等/超时恢复既有用例全绿；全量 + typecheck + eslint + 三构建；用户实跑（up→down→up 现场保留；镜像行启动为环境；配方更新走显式重建）

- [x] **新建环境全入口一致性（审计驱动扩项，矩阵见下）**：①启动判定 startable/startEnv 认 recipeIds（登记条目主配方缺省=绑定集合首项——修「登记+绑配方的容器停掉后无法启动」）；②服务端 environment/add 只有 recipeIds 无 recipeId 时写回主配方=首项；③侧栏直接登记：docker 保持一键直登，VM 改走向导（收 address/凭据——直登拿不到 address 而探测/exec 需要它）；④CLI 对齐：env add 补 --recipe-ids/osFamily/vmx 透传 + 新增 env bind-recipes；⑤GUI 认领模态补 keyPath/passwordRef（CLI adopt 有、GUI 没有）；⑥SSH 条目准入闸放行（无启动语义——「先启动再进入」对 ssh 自相矛盾，可达性在开环境/探测时报）；⑦GUI client 类型层改实（recipeIds 数组，不再靠 spread 绕过）

> 实际落地（2026-09-01，server→GUI+CLI 两波）：①**envUp 重排**——ps -a 找同配方容器（在跑幂等返回/已停止 docker start 续现场，start 失败清残壳回落重建）→ 无容器 inspect 镜像（在则直接 run 秒开）→ 无镜像才 build（1.5.9 超时恢复保留在 build 分支）；build/run 尾段抽 dockerBuildImage/dockerRunContainer 共用函数。②**envDown 改暂停**（stop 不 rm；stop 失败幂等放行）；environment/rm docker 停着删除改真删容器（envRmContainer 承载真删除语义，rm 失败留登记不留孤儿引用）。③**新端点**——environment/rebuild {recipe}（强制 build + 旧容器 stop+rm + run 新 + 回写）与 environment/reset {id}（镜像不动换干净容器，容器定位优先条目 container 名缺省 label 反查）；回写抽 writebackDockerEnvEntry 三处共用。④**discover 加镜像**——docker images 过滤 zhishi-env-* 解析（非 zhishi 镜像不纳管），driver 'docker-image' 新条目形态带 recipeId 反解。⑤**GUI**——本机已有镜像行（「镜像」徽章 +「启动为环境」按钮，点行 toast 引导）；⋯ 菜单加「♻ 重新构建…」「⟲ 重置容器…」（确认模态照 env-down 形态，文案写清现场去留）；down 文案改「暂停——现场保留，下次启动秒续」；rm 文案改「真删容器现场随删」红险；recipeLifecycleNote 改实「现场持久」。⑥**CLI**——env rebuild/reset 子命令 + env discover 三分区打印（容器/镜像/VM，旧版只打兜底）+ TOP_HELP/SKILL.md 同步。回归：新增/改写 ~30 单测（envUp 四分支/down 两态/rebuild/reset/镜像发现/菜单可见性/文案断言）；全量 172 文件 2275 测试绿 + tsc + eslint + depcruise 440 模块零违规 + 三构建绿。遗留记录在案：「删除镜像」入口未做（server 无端点，下版再议）；rm 在 docker 不可用时降级只摘登记（既有口径，GUI 文案按主语义写实）。

> 一致性取舍记录在案：docker 与 VM 的操作面差异中**合理**的保留（停止文案/删除语义/ssh 不可停——生命周期不同）；**漏改**的全修（上述 7 条）。docker 新建（docker-recipe 分支）保持单配方——镜像就是配方内容，多配方对 docker 新建无语义（登记后再绑是能力并集语义）。

> 取舍记录在案：①配方哈希自动门控重建被砍（用户定调：镜像在就用，要新内容走显式重建——自动重建违背「镜像为主」）；②容器腐化风险用「重置」入口对冲（现场连续性优先——/tmp crash 现场/装过的工具是研究资产）；③1.5.9 的 inspect 超时恢复逻辑保留为 build 分支兜底。
> 边界（不做）：镜像仓库化（推送/共享）；非 zhishi 镜像的任意镜像纳管（先认 zhishi-env-* 与可识别镜像）。
> 验收：up→down→up 现场保留（/tmp 文件还在）；「本机已有」镜像行可启动为环境；显式重建/重置可用；二次 up 秒开。

---

## 1.5.8 —— 分层容错构建：功能工具失败降级 + provision 补齐全配方覆盖（进行中——代码完成，待用户实跑验收）

**缘起（2026-09-01 用户拍板）**：1.5.7 回落链路实证有效（gh-proxy 接住 clone、USTC 接住 apt），但 pwndbg setup.sh 内部 pip 装 uv 撞 PyPI 不通暴露最后一类盲区（上游脚本内部包管理）——修复后用户提出方向性问题：构建不该因单个功能工具失败而全盘中断。设计定稿：**核心层 fail-fast + 功能层降级 WARN**，闭环靠现成能力探测 + 补齐链路（降级装了但没装上 → capabilityMissing → GUI「缺 N」→「补齐环境」→ provision.sh 补装 → 探测摘除）。

- [x] **Dockerfile 分层容错**：7 个配方功能工具段（pwndbg/pwninit/libc clone/ZAP/nuclei/katana/gem/pip 工具/SecLists/Ghidra/ghidriff/garak/pyrit/promptfoo 等）全部 `|| echo WARN` 降级继续；核心 apt 层（编译器/gdb/python/git 等基本盘）保持 fail-fast；WARN 行带工具名（能力探测 miss 时可对照）
- [x] **provision.sh 全配方覆盖**：缺 provision.sh 的 5 个 docker 配方（pwn/fuzz/rev/ai-security/dev）补齐——内容与 Dockerfile 功能段同源（照 1.5.7 joern 的两处内嵌互指形态），补齐链路（environment/setup）对 docker 配方全可用
- [x] **报错识别扩展**：1.5.7 的 recognizeDockerBuildNetworkFailure 补「PyPI 索引不通」（from versions: none / No matching distribution）形态
- [ ] **回归 + 验证**：bash -n 全部脚本；Dockerfile 目检；全量测试 + typecheck + eslint + 三构建；用户实跑验收（降级路径：故意断网/断源时构建出镜像 + 能力清单标缺 + 补齐闭环）

> 实际落地（2026-09-01）：①**分层容错**——功能工具段统一降级收尾 `|| echo "[zhishi] WARN: <工具名> 安装失败——构建继续…" >&2`（echo 恒返 0）；复合 RUN 拆段或 `|| { WARN; true; }` 防 `&&` 优先级坑；pentest nuclei/katana 循环删掉 set -e（否则首失败到不了 WARN）；setup.sh 自检分级（核心工具 fatal、功能工具 WARN 不退出；analyzeHeadless 无参数调用装了也退非零——改 command -v 存在性探测防误 WARN）；pwndbg 段完整降级链（clone 直连→gh-proxy→WARN；clone 成但 setup.sh 失败→镜像变量重试→WARN）。②**provision 全覆盖**——pwn/fuzz/rev/ai-security/dev 新建 provision.sh（已装守卫/可重放/非核心 WARN）；sudo 预检冲突统一 `$SUDO` 形态（root 直过、非 root 用前缀、措辞规避 provision.ts 的宽松正则——5 个新脚本 + code-audit/pentest 两个存量一并转换，node 实测 scriptNeedsSudo 全 false）。③**报错识别补形态 5**——PyPI 索引不通（实机 pwndbg setup.sh 装 uv 形态）。验证：18 脚本 bash -n 全过 + CR 零残留 + 39 个 RUN 块 dash 语法校验 + scriptNeedsSudo 正则实测 + 新增 1 单测（形态 5）；全量 171 文件 2233 测试绿 + tsc + eslint + depcruise 438 模块零违规。

> 取舍记录在案：构建「假成功」的代价靠能力探测 + 侧栏「缺 N」显式暴露弥补——不静默；核心层（编译器/gdb/python）装不上仍中断（环境基本盘不能缺）。
> 边界（不做）：docker 原生无 continue-on-error——降级在 RUN 内部实现；镜像体积优化另行评估。
> 验收：断网降级路径实测（构建出镜像 + 缺项标出 + 补齐装回）；正常路径 7 配方构建成功（用户实跑）。

---

## 1.5.7 —— 配方专项：构建期网络回落全覆盖 + 一致性补齐 + 基座统一（进行中——代码完成，待用户实跑构建验收）

**缘起（2026-09-01 用户实机故障链 + 全面配方审计定稿）**：用户配 docker 配方连踩四棒——docker.io 直连超时 → USTC 镜像站已死（EOF）→ 容器内 apt 源不通（exit 100）→ git clone github 无回落（exit 128）。审计实锤：回落惯例只覆盖 provision.sh（gh_dl/pip 清华），**Dockerfile 构建期全面裸连**（GitHub clone/release/raw、pip、npm、gem、GOPROXY 全无回落）。评估取证：pwndbg 官方只测 22.04/24.04（留 22.04 反是偏面）；kiterunner 有官方预编译二进制、jsluice 无 release；joern 无 lite 变体（1.8GB 固有体积）。

- [x] **构建期网络回落全覆盖（核心项）**：GitHub（gh-proxy）/ pip（清华）/ npm（npmmirror）/ gem（USTC rubygems）/ GOPROXY（goproxy.cn）统一 helper 段（各配方共享同一惯例文本），7 个 Dockerfile + setup.sh 全接入——pwn（pwndbg/pwninit/libc clone）、pentest（SecLists/nuclei/katana/ZAP/go 工具链）、code-audit（opengrep/joern/osv-scanner）、rev（Ghidra/ghidriff）、ai-security（garak/pyrit/promptfoo）、pentest setup.sh（clairvoyance pip git+https）逐点覆盖
- [x] **报错文案识别**：docker build 失败识别网络形态（镜像站 EOF / 拉取超时 / apt 源不通 / git 128），报错里直接给配置指引（daemon mirror / Containers proxy），不再只吐 stderr 尾巴
- [x] **一致性补齐**：ai-security 补 setup.sh 构建期自检（其余 6 个都有）；校验和纪律统一（pwninit/ZAP 补 sha256——pentest 的 nuclei/katana 已有，对齐）
- [x] **ubuntu 统一 24.04**（评估结论支持：pwndbg 官方主测面即 22.04/24.04）：4 个 22.04 配方迁移 + PEP 668（--break-system-packages）全面对齐；每个配方构建 + 自检实跑验证
- [x] **pentest 去 Go 工具链**：kiterunner 换官方预编译二进制（v1.0.2 linux_amd64 实测在）；jsluice 降级为环境内按需自装（无 release，为它一个拉 150MB Go 不值）
- [x] **joern provision 化（用户拍板做）**：1.8GB 平台包移出 code-audit 镜像——docker 首跑钩子（entrypoint 检测未装则装，复用 provision.sh 的 joern 段抽成共享脚本）+ 能力探测的「已登记待装」语义（装完前不显示「无此能力」，显示待装态）；provision.sh 与 docker 首跑共用同一安装脚本
- [ ] **回归 + 验证**：7 配方 docker build 由用户实跑（本机无 docker）；provision.sh 与 Dockerfile 的同款工具安装口径对齐复查

> 实际落地（2026-09-01，三面并行 + 中央校验）：①**回落全覆盖**——7 个 Dockerfile 顶部统一 1.5.7 惯例注释块 + 逐点接入：GitHub clone/release/raw 全部 gh_dl 形态回落（pwn 三 clone/pwninit、pentest SecLists/nuclei/katana（重构为单次 API 取 JSON + sha256 校验保留）/ZAP、code-audit opengrep/joern、rev Ghidra、osv-scanner 从 install.sh 改 provision.sh 同口径 release 直取）；pip 清华回落（全部 pip 点 + *-vm setup.sh 对齐）；npm npmmirror、gem USTC、clairvoyance pip git+https 走 gh-proxy。②**报错识别**——docker-lifecycle 新增纯函数 recognizeDockerBuildNetworkFailure：镜像站 EOF（已知死站清单域名识别）、docker.io 直连超时（指引 daemon registry-mirrors + JSON 示例）、apt exit 100（说明 1.5.7 已带回落 + Containers proxy 指引）、git 128（gh-proxy 说明）；报错 = 指引 + 原 stderr 尾部，识别吃完整输出不受截断影响。③**一致性**——ai-security 补 setup.sh（garak/pyrit/promptfoo 逐项验证）；pwninit 钉 3.3.3 + ZAP 钉 v2.17.0 均补 sha256（官方无 checksums 的自算固化，注释写明日期/版本——钉版是 sha256 固化的必然代价）。④**基座统一 24.04**——4 个 22.04 配方迁移，pip 全面 --break-system-packages。⑤**pentest 去 Go**——kiterunner 换官方 v1.0.2 预编译二进制（sha256 官方 checksums 实算匹配）；jsluice 移出 tools[] 改按需自装（不预装工具留在能力声明会永久 MISS——与 metasploit 不列入口径一致），Go 工具链整段删除。⑥**joern provision 化**——code-audit Dockerfile 删 joern 段改 COPY first-run.sh；first-run.sh = joern 平台分包安装段（1.5.5 逻辑）+ command -v 幂等 + flock 防并发 + gh_dl 回落；provision.sh 同段内嵌互指同步点；docker-lifecycle buildDockerRunArgs 常驻 argv 换首跑钩子（nohup 后台装不阻塞容器就绪）；recipes.ts 解析 frontmatter firstRunTools；EnvironmentEntry.capabilityPending 数据模型（pending = firstRunTools − 在场，探测命中摘除、空删字段、探测失败不动、missing 归并减 pending 防双计数）；GUI 待装展示（徽章「· 待装N」+ tooltip 引导 + 详情模态行；「补齐环境」按钮语义自动正确）。回归：新增 22 单测（recipes 4 + docker-lifecycle 6 + capability-derive 5 + admin 接线 3 + GUI 4）；全量 171 文件 2232 测试绿 + tsc + eslint + depcruise 438 模块零违规 + 三构建绿；14 个脚本 bash -n 全过；Dockerfile 逐文件目检 + LF 零 CR 复查（1.4.9/1.5.1 教训）。

> 记录在案：joern provision 化已定（做）；metasploit/CodeQL 维持不预装（SKILL.md 降级路径已有）。
> 边界（不做）：配方工具集增减（选型 1.2.5 已定）；metasploit/CodeQL 维持不预装（SKILL.md 降级路径已有）。
> 验收：CN 网络裸机（无代理无镜像配置）下 7 配方全部构建成功；报错文案指路实测。

---

## 1.5.5 —— joern 下载地址热修（issue #7，已完成）

- [x] joern v4.x 起 release 资产改平台分包（裸 `joern-cli.zip` 404）——code-audit provision.sh + Dockerfile 按 `uname -m` 选 `joern-cli-linux-x86_64/arm64.zip`；包内顶层目录 `joern-cli/` 不变（上游 `topLevelDirectory = packageName` 核实）

---

## 1.5.4 —— 全面代码质量审查（已完成）

**缘起（2026-08-31 用户拍板）**：1.5.x 三连发（触发权归人 → 注入面瘦身 → 治本）叠加 1.3/1.4 的密集功能面后，做一次全仓质量审查——死代码、代码逻辑、无效链路、注释与实现漂移，确认一个铲一个，不打补丁式乱动。**用户全程审计拍板：先出报告（`docs/design/1.5.4-audit.md`，161 条）逐组确认后才动手；refs 链路拍板「要」（修复非删除）、plan 权限模式拍板「不需要」（撤除）、expertRm 拍板「GUI 补」、BoundaryAskKind 拍板「留+标注」。**

- [x] **死代码清扫**：未引用导出/函数/模块（1.5.1 skills/MCP 删除与 1.5.3 usage 锚删除的残余面优先）；knockout 口径——每个删除点先证无引用（grep 全仓 + depcruise 图）
- [x] **无效链路核查**：注册但无消费者的 API 路由/事件/工具；广播了但无监听的事件；写了但无人读的存储
- [x] **代码逻辑审查**：重点模块（loop 引擎/压缩中枢/auto-run/环境元数据/档案）的逻辑正确性走查——边界条件、错误吞没、状态不一致
- [x] **注释与实现漂移**：1.5.3 后的注释准确性复查（改了实现没改注释的地方）
- [x] **回归 + 验证**：全量测试 + typecheck + eslint + depcruise + 三构建

> 实际落地（2026-08-31，六面并行 + 两轮跨批收尾）：①**真 bug 20 条全修**——A1-1 markLoopSessionCompacted 抹校准系数（1.5.3 自伤）；A1-2 invokePiSession 偷写引擎单例锚（改 buildTurnStack 尾参传锚，不碰单例）；A1-3 指针卡补 jsonl 行区间（recall 链路闭环）；A1-4 CLI --port 与 env add ssh 端口冲突（isSidecarPortOverride 纯函数 + spawn 级回归）；A1-5 domain list 改读 subagents；A1-6 npm version 钩子补 git add constants.ts；A2 组（校准分子分母口径对齐、专家注入锚点当轮化、子 loop stub 按 hasRecall 分形态、决策应答 120s 超时不再挂起、maxOutputTokensParamName 死字段、verdict refs 恒空、Drawer 搜索纯文本定位、restoreEnvSelection 不覆盖会话槽、expert review --json 契约）+ A3 组 8 条。②**refs 大值外溢修复**（用户拍板「要」，CLAUDE.md:380 红线恢复真实生效）：sse.ts 新增 dispatchWithSpillGuard——broadcast 出口统一过闸，>256KB 经 maybeSpill 落盘换引用，spill 在飞时后续事件尾链排队不抢跑，spill 失败 fail-closed；/refs/:id + startRefsGc 保留；消费端（GUI fetchRef）暂无，注释标明待接。③**死代码大清扫**：index.ts 3403→1390 行（30+ 死路由：cron 残留/sessions 残留/SDK 时代/browser dev-mode/IM 桩/rules+commands+agents 文件管理面 ~1000 行/零散端点）；server utils 14 个僵尸模块连测试删除（watchdog/plan-mode-gate/fork-remap 等 M4c 残余）；shared 14 个死文件 + runtime.ts/config-types.ts ~750 行死链 + CUSTOM_EVENTS 死事件桥；GUI 12 死导出 + 7 组死字段 + 死样式；loop 死代码（getPiLogLines/sendPiChatMessageAndWait/compaction 转发导出块）；config:changed 广播链删除。④**sharp 依赖全链清零**（imageResize 死模块牵出）：package.json 依赖 + 8 个 @img optionalDeps + lockfile 520 行 + tauri.conf 资源 + 三平台构建脚本 staging + patch_nsis + dev 占位 + 文档，grep 全仓零残留。⑤**plan 权限模式撤除**（用户拍板）：plan-mode-gate 删除、PermissionMode 联合撤 'plan'、BUILTIN_PERMISSION_MODES 收窄（存量自动落 auto）、迁移集合保留历史值（注释标注）。⑥**expertRm GUI 入口补齐**（用户拍板「GUI 补」）：专家页签每条加删除按钮 + 二次确认，builtin 置灰（与服务端拒删对齐）。⑦**注释漂移 30+ 处随修**（SDK/MCP/skills/renderer 残留措辞、usage 锚描述、组杀冲突、协议幻指等）。回归：新增/改写测试随各批（含 sse-large-payload-spill 3 例、CLI spawn 级 4 例、drawer-highlight 8 例、verdictModalOpen 4 例）；全量 170 文件 2206 测试绿 + tsc + eslint + depcruise 438 模块零违规。
> 取舍记录在案：BoundaryAskKind 后三类留作 D14 规划占位（注释标注）；refs 消费端（GUI fetchRef）待接——写链路先真实生效；FIFO 队列入口（/chat/queue）删除后 this.queue 恒空，queue/status+cancel 面向 GUI 保留（注释标注形态）；archive 'doubtful' 状态无写路径（低置信，留）；expandToolPairs 生产零调用但注释已改实（留作配对闭包校验工具）。
> 边界（不做）：风格性重构（不改手感只铲真问题）；god file 再拆（1.1.7 已绞杀式推进，本版不单列）；功能新增。
> 验收：每个删除/修复点有证据（无引用证明或复现路径）；全量测试绿。

---

## 1.5.3 —— 治本：流/状态/指针三层分离 + 压缩中枢改造（已完成）

**缘起（2026-08-30 用户拍板治本 + 两轮代码/轨迹取证定稿）**：golang 会话（mta7eilu，1.14M tokens）事故全案——①**token 估算偏低 3.3 倍**（日志实锤：估算 348K vs API 实际 1137187；盲区 = 工具 schema + 系统提示低估 + CJK 比率）→ 正常压缩阈值（1M×0.8=800K）形同虚设 → 会话真实涨到 1.14M → API 400 → 0.25 激进重试（1395 条截到 ~358 字符）；②标记「…[已截断]」进模型上下文被当语料复现（L1393 铁证：thinking 完好 text 带标记 = 模型自产，非 harness 截断）→ 持久化 → 雪崩（08-29 7 处 → 08-30 25 处）；③「遗忘」真相 = 可见空回复（thinking-only 无 text 块）+ 用户指令被裁（必保集不含用户消息）。**本质（用户三连追问定稿）：模型无记忆（每次全靠重发）+ 窗口有上限（发超就死）= 状态寄生在流上，流一裁状态陪葬。治本 = 状态外化：流/状态/指针三层分离。**用户拍板：1.5.3 就做治本，方案审核后开工。

- [x] **估算校准（P0，事故元凶）**：压缩判定锚定真实值——上一轮 API 真实 usage（input + cacheRead）+ 新消息增量估算（增量用现有启发式），替代纯 chars 启发式（盲区：工具 schema/系统提示/CJK 比率一次性全覆盖）；校准用例：golang 会话尾部重放，估算 vs 真实误差 < 20%。
- [x] **收割（harvest）**：段被裁前的确定性提取（零模型调用）——toolResult 段提取命令+exit code+关键行（flag/CVE/错误形态/文件路径）进收割落盘；assistant 结论段取首句/结论标记。**收割落点 = 会话侧车 `<sessionId>.harvest.jsonl`**（与 archive 同目录同锁纪律——**不借 refs**：TTL 1h + 60s GC 会蒸发指针目标，取证实锤）。
- [x] **指针卡替代 stub**：被裁段从「省略了」变「[段 #N：相位，M 条消息，工具名录，结论已入 harvest #K，全文 jsonl Lx-Ly——需要时 recall]」；行号映射已核实（jsonl 无杂行，行 = 消息下标 + 2）。
- [x] **用户指令必保（硬钉死）**：mustKeep 集加入「全部 user 消息段」——当前 isKeyMessage 只认 flag/CVE/错误信号，用户指令无保护（本次「遗忘」的结构性根因之一）。
- [x] **recall 取回工具**：`recall({ lines: 'x-y' })` 读 jsonl 行区间 + `recall({ ref: 'K#n' })` 读 harvest 收割物；注入段教学写明用法（指针卡上印着，不靠纪律赌）；取回结果带预算截断防滥用。
- [x] **逐条截断改造**：截断前全文先进 harvest（长文不丢）；标记换形态 `⟦系统注记：以下内容已省略，勿复现⟧`；分级 cap（thinking 先裁、工具输出头尾采样、用户/结论消息后裁）。
- [x] **溢出档改造**：0.25 一刀切改为「焦点段全保 + 其余收割 + 指针」——溢出与常态压缩同一套收割流程，只是预算更紧。
- [x] **卫生修复（事故直接补丁）**：持久化剥离标记（normalizeMessagesForPersist 剥 ⟦⟧ 与旧 …[已截断] 形态——雪崩环断掉）；空可见回复占位（thinking-only 轮次 GUI 显示「思考/执行中」）；isContextOverflow 的 length 判定评审（不误伤）。
- [x] **回归 + 验证**：收割规则/指针卡/必保集/recall/估算校准单测；1.2.7 六场景回归保留跑绿；实机压测（重放 golang 会话尾段 1.1M tokens：收割 → 指针 → recall 取回 → 无雪崩 → 用户指令零裁剪）；全量 + typecheck + eslint + 三构建。

> 实际落地（2026-08-31）：①**校准中枢**——`evaluateCompaction` 重写为「全量启发式 × meta 持久化校准系数」（usage 锚函数删除：锚失真实锤——压缩轮的锚是裁后体量，锚+增量≠全量）；学习写入侧在 chat-engine 交互/invoke 双路径 turn 收尾（真实 usage ÷ 当轮起跑启发式，钳 [0.8,6]，**压缩轮次不学**——锚被污染；经 appendLoopMessages meta 落盘，parse/fork/truncate 全链透传 tokenCalibration）。②**收割**——新模块 `loop/harvest.ts`（规则收割零模型调用：toolResult 关键行 flag/CVE/exit/路径、assistant 首句摘要、user 原文必保；K#N 编号；侧车 `<sessionId>.harvest.jsonl` withFileLock + writeFileAtomic，不借 refs）。③**指针卡**——`selectSegmentsToStub`/`applySegmentStubs` 从 compactBySegments 拆出（transform 先收割再落卡；卡含段号/相位/关键命中/工具名录/K#N 引用/行区间/recall 用法；被 stub 段内 **user 原文就地保留**）。④**recall 工具**——新模块 `loop/recall.ts`（lines 行区间取原文带行号渲染 + ref 取收割物；跨度上限 200 行 + 单次 6000 字符预算截断；读侧全容错不 throw）；双路径无条件注册。⑤**截断改造**——user 角色永不截断（两档同纪律）；标记换 `⟦系统注记：以下内容已省略，勿复现⟧`；tier-2 截断前全文进收割物（phase='tier2-fulltext'）；溢出档（FORCE 0.25）与常态档同一收割流程（同 options 透传）。⑥**卫生**——normalizeMessagesForPersist **读侧+写侧双剥**两种标记形态（全量替换非末尾——压测发现模型复现的标记在正文中间，只剥末尾断不了环）；GUI thinking-only 轮次占位分级（有细节显示「本轮仅思考/执行」，真空轮才「模型空回复」）；isContextOverflow 评审结论：三 case（错误正则带限流排除 / 静默 usage 超窗 / length+output=0+≥99% 窗口）判定面窄、非溢出有排除表，不误伤，不动。⑦**实机压测**——golang 会话（2264 条/5.6MB）重放：user 原文 139→139 全保（+107 指针卡）、收割物 108 条落侧车、legacy 标记零残留、recall ref/lines 双形态取回真实内容成功。回归：新增 22 单测（harvest 6 + recall 5 + session 剥离/校准 3 + compaction 校准/新契约改写 + context-manager 三用例按新契约改写）；全量 184 文件 2409 测试绿 + typecheck + eslint + depcruise 484 模块零违规 + 三构建绿。

> 边界（不做）：模型摘要式收割（第一版规则收割，确定性优先——不赌模型主动）；embedding/语义检索（图论轻实现既定）；jsonl 全量保留不动（历史真相）；跨会话档案（蒸馏弧职责）。
> 复用面（不重建）：segmentContext/compactBySegments 骨架、相位体系、采样锚定、阈值机制、档案注入段、邻域注入、检查点——治本版是把「裁掉就丢」换成「裁掉先沉淀 + 留指针」，骨架一根不动。
> 验收：golang 会话尾段重放压测全过（收割/指针/recall/零雪崩/用户指令零裁剪）+ 全量测试。
> 风险与缓解：收割规则漏提 → 指针卡带行区间可 recall 原文兜底；recall 滥用 → 教学 + 预算截断；压缩中枢回归面 → 六场景 + 新场景双层钉死。

---

## 1.5.2 —— GUI 体验优化：设置页自适应 + 会话滚动操作 + 斜杠/@ 操作面（已完成）

**缘起（2026-08-30 用户拍板立项，日常使用痛点驱动）**：①设置页不自适应——`.set-nav` 固定 150px、无响应式（窗口拉窄布局挤压）；②会话滚动操作缺失——返回会话不自动定位到最新消息、无一键到顶/到底（Stream 虚拟滚动只有「接近底部时新块吸附」，切换会话后滚动位置不可预期）；③斜杠命令与 @ 引用是高频入口，操作面需要补齐。现状核查：Stream 已有 virtualizer + stick-to-bottom（96px 阈值）+ `scrollToIndex` 两端跳转的现成能力；`/snapshot` 等命令走 slash-args 模态收参（可选参数也必须开一次模态）；@ 面板已四源合一（envs/agents/tools/files）。

- [x] **设置页自适应**：窄窗口（<1100px 暂定）侧栏导航塌缩为纯图标列；内容区卡片/表单随宽度重排（供应商行按钮组换行不溢出）；弹窗宽度上限随窗口收敛。
- [x] **返回会话自动到最后消息**：切环境/切会话返回时 Stream 定位到最新消息（`scrollToIndex(len-1, 'end')`）；用户手动上翻阅读历史时不强拉（吸附语义不变——只有进入时定位一次）。
- [x] **一键最上面 / 一键最下面**：Stream 浮动按钮（非底部时显示「↓ 最新」，点击回底并恢复吸附；顶部附近显示「↑ 顶部」；快捷键候选 Home/End——若与输入框焦点冲突则只做按钮）。
- [x] **/ 命令操作面（四根因实锤修复）**：①`doSend` 加命令解析——Enter 时输入以 '/' 开头且匹配已知命令 → 解析「命令名 + inline 参数」执行（不匹配才按普通文本发，防误吞自然语言）；②overlay 过滤改为「命令名段」匹配（/intel CVE 按 intel 过滤，参数段不参与）；③Tab 补全——overlay 开着 Tab = 选中当前项（slash 回填命令名继续输参数，@ 同 Enter）；④overlay 选中执行时把光标后剩余文本作为参数传给命令并清空输入框。
- [x] **@ 引用可视化**：chip 加类型徽章（env/file/agent/tool 图标或色签）+ 选择后焦点回输入框；@ 面板与 / 面板交互对齐（前缀过滤 + 分组标签统一）；@ 文件路径补全防抖/缓存体验实机核查（1.3.3 既有机制）。
- [x] **回归 + 验证**：滚动定位/按钮逻辑抽纯函数单测（model 层）；slash inline 参数解析单测；全量测试 + typecheck + eslint + 构建；实机走查（设置页拉窗、会话往返定位、inline 参数直输）。

> 实际落地（2026-08-30）：①**/ 命令四根因修复**——a) `doSend` 加命令解析（parseSlashInput + isKnownCommand：匹配已知命令执行、不匹配按文本发 LLM 防误吞）；b) overlay 过滤改按命令名段（slashNameSegment——/intel CVE 按 intel 过滤，参数段不参与）；c) Tab 补全进 useEsc 全局键处理（slash → completeSlashOverlay 回填「/name 」不执行继续输参数，其余 overlay 等同 Enter）；d) overlay 选中执行带 inline 参数（overlay.slashArgs 随命令直发，acceptsInlineArgs 白名单 snapshot/rollback/extract/intel/decide 跳过模态）+ 执行后清空输入框（inputFill 通道）。解析抽 `model/slash-input.ts` 纯函数（三处共用事实源）。②**@ 引用可视化**——chip 类型徽章（env/file/snapshot 三色签 + title 说明「随消息带给模型」）。③**Stream 滚动**——返回会话自动到最后消息（envKey 变化时 scrollToIndex(len-1,'end') 定位一次，上翻不强拉）+ 一键最上/最下浮动按钮（stream-jump-wrap 相对容器，非底部出「↓ 最新」回底恢复吸附、非顶部出「↑ 顶部」）。④**设置页自适应**——<1100px 媒体查询：导航塌缩 44px 纯图标列（font-size:0 藏文字）、行按钮组 wrap 不溢出、set-group 放宽；modal 本已 min(560px,90vw) 无需动。⑤**实机走查（CDP 驱动）**：/intel CVE 面板按名过滤 ✓、Tab 回填「/intel 」✓、/help 直输执行（toast + 清空、不发 LLM）✓、@pw 选中出「环境」徽章 chip ✓、900px 窄窗导航 44px ✓（截图复核按钮组无溢出）。回归：新增 8 单测（slash-input 解析/过滤段/已知命令/inline 白名单）；全量 182 文件 2394 测试绿 + typecheck + eslint + depcruise 480 模块零违规 + 三构建绿。
> 不做（本版）：GUI 主题系统、Stream 渲染引擎改动（虚拟滚动已够用）、/ 命令自定义扩展、@ 新数据源（现有四源不动）。
> 验收：全量测试 + 实机走查（窄窗自适应/返回定位/一键头尾/inline 参数）。

---

## 1.5.1 —— 注入面瘦身：skills/MCP 层删除 + 专家知识 harness 唯一注入（已完成）

**缘起（2026-08-29 五轮设计迭代定稿，golang 轨迹取证驱动，用户全程拍板）**：①轨迹取证（mta7eilu，1576 条）实锤「能力点没出现」的根因链——域判定**对了**（filterSkillsByDomain 过滤正确，候选集含 whitebox-audit），但 `buildSkillsSection` 预算取舍按 user→bundled 字典序（SKILLS_TOTAL_CAP=12000），whitebox-audit 字典序最后必被挤掉（L841 模型 thinking「6 启用 3 注入 3 因总量上限未注入」铁证）。**预算矛盾是 skills 层的存在性缺陷——排序补丁治标不治本，该解的是设计问题**（用户拍板）。②skills 层删除：它是与专家知识层职能完全重叠的方法论载体，却自带发现/预算/启禁/覆盖/截断一整套复杂度。③MCP 删除：占位已久、对完整系统无好处。④专家知识定位钉死：**判据驱动的决策级知识**（provenance/reviewer/criteria/applicability 必填）；**工具层面知识不入库**（参考级、量大易腐——入库即权威稀释/检索稀释/维护腐化，铲除一个问题又造出新问题）。⑤注入路径五轮收敛：模型主动（1.4.x 实证失败）→ 人触发 /expert（1.5.0）→ 「人不用=没有」→ 推荐条（否：每条都是认知税）→ **harness 确定性决策注入（唯一路径）**（用户拍板：决策归 harness 规则、可见归人、/expert 命令删除——1.5.0 上线即撤；模型侧 expert_search 工具保留做 FTS 脆性兜底，用户拍板「听你的」）。

- [x] **harness 确定性注入（唯一注入路径；图论口径）**：**注入 = 以当前焦点节点为锚的邻域子图投影**——节点 = 档案实体/专家条目/消息/工具，边 = 引用/驱动/证据/域先验/关键词相似（弱边即时计算，不建持久图）；每轮取焦点（pending H# / open Q# / 最近用户消息）的 k=1~2 邻域，边类型加权（证据边 > 派生边 > 域先验边 > 关键词相似边）+ 会话内去重（同条目只注一次）→ 注入 1-2 条（criteria 截断 + 总字符硬顶）；**零注入语义**（邻域为空静默）；**透明标注**（流内可见，注错人可纠正）；确定性（同输入同输出）；auto loop 同规则。
- [x] **skills 层删除**：bundled-skills 方法论**策展提炼**为专家条目（每域 5-15 条，判据化补齐 criteria/applicability——提炼不是搬运；**迁移映射表（每条 bundled skill → 专家库/工具侧）为开工前置评审项**）；工具用法内容随工具/配方分布；删除 buildSkillsSection / SKILLS_TOTAL_CAP / filterSkillsByDomain / 启禁管理 / GUI skills 页签（并入专家页签）/ CLI skill 命令；domain.json `skills[]` → 检索域先验；用户库 skills 迁移为用户专家条目（provenance=user）。
- [x] **MCP 删除**：GUI MCP 页签、CLI `zhishi mcp`、服务端 mcp 路由、mcp-oauth、config mcp 段、plugin-bridge 资源。开工前置：确认 config.json 无在用 MCP server。
- [x] **/expert 命令删除**：slash 注册/路由/执行/单测移除（1.5.0→1.5.1 迭代轨迹写明）；/intel /archive /decide 保留。
- [x] **专家库判据化**：入库硬校验（provenance/reviewer/criteria/applicability 四必填，缺一拒绝；草稿区与审定区分层）；检索 top-N + 域先验排序防稀释。
- [x] **回归 + 验证**：注入规则单测（阈值/去重/零注入/预算/确定性/域先验）；删除面无残留引用（typecheck + eslint + depcruise）；迁移条数目视评审；全量测试 + 构建；实机（真实会话观察注入块时机/误命中率/auto loop 检查点联动）。

> 实际落地（2026-08-30）：①**harness 确定性注入**——新模块 `loop/expert-inject.ts`（图论口径邻域投影：焦点锚点 = pending H#/open Q#（≤2+≤2）+ 最近用户消息；确定性分词（拉丁 token + CJK bigram + 停用词表）；边权重 档案 3 > 域 2 ≈ 用户 2，阈值 4；top 2 + 总字符硬顶 1200；内存态会话去重；零注入语义；透明标注列 #id + 「不适用/注错了请无视并继续」）；接入 `assemblePiSystemPrompt`（security/auto-run 同规则）；kernel 口径同步「harness 按焦点自动注入 + 判据验证」（2447 字符，未抬顶）。②**skills 层删除**——注入段/预算/域过滤/启禁管理/GUI SkillsTab/CLI skill 组/skill 管理 API（~345 行）全删；扫描器与 .claude 兼容同步保留（边界）；迁移映射按评审表执行：5 域方法论策展提炼为 **6 条判据化专家条目**（whitebox 决策链+不报告清单、binary 利用链+崩溃研判、pentest 渗透链、ai-security 评估链——gdb -batch/-Pn/cyclic/拒绝≠安全等实战细节保留），native-code-loop（与 kernel 重复）删除、task-*（工作法与 kernel 重叠）删除、agent-browser/zhishi-cli/download-anything/range-ops 归工具侧（本体保留）。③**MCP 级联删除**——routes/mcp、mcp-oauth（7 文件）、mcp-bridge、GUI McpTab、CLI mcp 组、config-types mcp 字段族、cron/会话快照/工作区解析全链、plugin-bridge 资源；外部 runtime（Codex/CC）自身的 MCP 概念不属被删面（保留）。④**/expert 命令删除**（slash 注册/路由/执行/单测；/intel /archive /decide 保留）；expert/search 的 format:text 分支同撤。⑤**判据化硬校验**——expert/add reviewer 必填（四必填齐：provenance/reviewer/criteria/applicability，promote 预填流由人审定落入同一闸）。⑥**实机走查**——seed 11 条目 0 错误（策展 6 条 kind 修正 sop）；注入活体：栈溢出焦点命中 #5#3、AI 安全焦点命中 #1#2、去重链（同条目不重注、新条目照注、穷尽后零注入）、无关话题零注入全正确；zhishi-cli/SKILL.md 同步删 MCP/Skills 段。回归：新增 13 单测（expert-inject）+ 子代理侧 ~30 用例按新现实改写/删除；全量 182 文件 2390 测试绿 + typecheck + eslint + depcruise 480 模块零违规 + 三构建绿。（子代理交付的顺手修复：kernel 模板内联反引号语法错。）
> **分发善后（2026-08-30 用户追问「初始化专家数据/分发给别人用」牵出）**：①`seedToolSkills` 恢复工具侧 4 技能（agent-browser/download-anything/zhishi-cli/range-ops）的本体分发——子代理把 seedBundledSkills 整个删掉后，新装用户的 ~/.zhishi/skills 不再播种，工具侧技能（slash 发现 + .claude 兼容同步都吃这个目录）对新用户静默丢失；恢复为只发工具侧 4 个的窄播种（hash 幂等，syncToolSkills 核心可注入测试）。②退役 8 目录从 bundled-skills 删除（方法论已沉 bundled-expert/已删）——包内不再有双源。③domain.json `skills[]` 清空 + 语义注释（检索域先验=条目自身 domain 字段，本字段占位兼容）；domain check 语义同步。④Rust commands.rs SYSTEM_SKILLS 收窄为同 4 个 + 版本门 37→38（老安装升级强制同步到位）。⑤CR 污染清理：工具侧技能文件 ~30 个 LF 归一（agent-browser/SKILL.md 曾 \r\r\n 双回车——守卫测试首次覆盖到它就现形；1.4.9 CRLF 教训的同族，脚本带 CR 进环境必炸）。新增 3 seed 单测 + 守卫测试按新现实重写（工具侧齐备/退役不在/Rust 清单一致/版本门 ≥38）；全量 182 文件 2394 测试绿 + typecheck + eslint + 三构建绿。**用户数据口径**：已有 expert.db（自定义/晋升/草稿）零影响（seed 纪律 builtin 才覆盖、幂等键按文件身份）；新 6 条以新 id 追加；~/.zhishi/skills 的退役残留不替用户扔（文档指引手动删）。**追问「skills[] 还有什么用」牵出**：domain.json `skills[]` 字段整体删除（空数组占位是偷懒——字段已无任何消费面：json/DomainManifest 类型/loader/validate 循环/DomainCheckContext.skillIds/domain list 响应全移除；`loop/skills.ts` 模块随最后消费点消失一并删除——skills 层至此零残留）。
> 取舍记录在案：①模型侧 expert_search 工具保留（FTS 脆性兜底——关键词匹配不到时模型用语义能组织更好查询词；不占人脑、零主动注入；用户拍板「听你的」）。②intel.db 不走自动注入（线索级、噪音风险大于价值，/intel 手动）。③配方 SKILL.md 工作流摘要同步降级为事实面（能力清单段只留「有什么工具」，方法论文本同 skills 一并沉降）。④注入规则败则静默（不过阈不注）——宁可少注不可误注（权威级误命中是最贵失败形态）。
> 不做（本版）：skills 预算排序补丁（设计问题不是参数问题）、intel 自动注入、/expert 任何形式恢复、蒸馏弧改造（1.5.x 后议）。
> 验收：全量测试 + 实机（注入时机合理/误命中可纠正/无 skills 残留）+ 用户日常走查。

---

## 1.5.0 —— 触发权归人：/expert /intel /archive /decide 斜杠命令 + auto loop 确定性检查点 + kernel 瘦身（已完成）

**缘起（2026-08-29 用户深度使用实证 + 轨迹取证定稿）**：三个「模型主动」行为在真实使用中全军覆没——①决策面板全部近期会话 **0 次主动调用**（toolResult 口径，mta7eilu 1427 条消息为 0）；②专家/情报仅 1 个会话主动查过（专家 4 次/情报 7 次，其余会话为 0）；③档案实体全是用户打字「研究档案建立」后模型才写（轨迹 thinking 铁证：「之前我一直在用 research_log，但还没有用 research_archive 建档」）。根因不是「补丁不够」：三个行为都要求模型主动承认「我需要」（承认不确定/承认知识缺口/承认记账义务）——LLM 天性不做这种判断；1.2.1→1.4.8 所有补丁都在加 prompt 教学（kernel 2000→2700 字符），解决「知不知道」不解决「会不会主动」，且补丁通胀稀释注意力。**用户拍板：自动归 auto loop，主动归人；四个动作通吃当前会话上下文（缺省参数时上下文摘要驱动——这样给出的才是有效的）；以 / 斜杠命令形态落地（与产品既有斜杠体系一致）。**

- [x] **斜杠命令四件套（触发权归人）**：
  - `/expert [query]`——查专家库：query 缺省从当前会话上下文提取（近期消息主题摘要），调 expert_search，结果作为上下文块注入会话流（标注「人请求的专家知识」，与工具结果同席）。
  - `/intel [query]`——查情报库：同上链路，intel_search。
  - `/archive`——整理档案：向模型发固化指令「回顾近期研究进展，用 research_archive 立/更新实体（假设/证据/结论/反证/终态收尾）」——把用户实证有效的手动动作固化成一键。
  - `/decide [议题]`——给我选项：反转 request_decision——模型就当前议题（缺省 = 当前上下文焦点）产选项卡（决策块交互资产复用），人拍板注入。
  - 链路：GUI 斜杠注册（builtin 源）+ 命令帮助/补全 + 服务端执行路径；通吃上下文 = 缺省参数时的上下文摘要注入（与 env_exec 结果同席的上下文块形态）。
- [x] **auto loop 确定性检查点**：驱动文本按轮次确定性插入档案检查点（每 N 轮「整理档案/收尾终态」——不是「你想起来就做」，是「第 N 轮该做」）；专家查询保持教学但检查点写明时机。
- [x] **kernel 瘦身**：求助时机段/决策点段/档案教学段撤出或压缩（普通对话不再期待模型主动——教学变成「人可通过 /expert /intel /archive /decide 触发，结果会以上下文块给你」的指引）；SECURITY_KERNEL_MAX_CHARS 随内容回降；auto-run brief 档案段改检查点口径。
- [x] **回归 + 验证**：斜杠命令单测（上下文缺省提取/注入块形态/四命令执行路径）+ auto-run 检查点单测 + 全量测试 + typecheck + eslint + 构建；实机走查（真实会话四命令逐一验证 + auto loop 检查点观察）。

> 实际落地（2026-08-29）：①斜杠四命令——服务端：`intel/search` 新端点（直接驱动 intel_search 工具执行体，本地索引+在线回源同语义）+ `expert/search` 加 `format:'text'`（与 loop 工具同一 formatExpertSearchResult 渲染，GUI 不复刻格式零漂移）；GUI：`model/slash-research.ts` 纯函数层（contextQueryFallback 最近用户消息截 160 / effectiveQuery 显式优先 / 注入文本与固化指令），SLASH_COMMANDS + SLASH_ROUTES 注册（slash-args 模态收可选参数，placeholder 写明「留空 = 吃当前会话上下文」），executeSlash 特判编排（查询 → 拼「人请求的」注入文本 → s.send——正常 turn 语义，闸门/排队/纠偏全复用，零新块类型零服务端会话改动）。②auto loop 确定性检查点——buildNextTurnText 带 turn，每 4 轮（ARCHIVE_CHECKPOINT_INTERVAL）追加「档案检查点」文本（第 N 轮该做，不靠自觉）；首轮 brief 第 5 条同步检查点口径。③kernel 瘦身——求助时机/决策点/档案教学三段重写为「人可用 /expert /intel /archive /decide 触发」指引 + 纪律骨架（反证/终态硬约束保留），模板 2558→2395 字符，SECURITY_KERNEL_MAX_CHARS 2700→2450（补丁通胀回吐，注释记账）。**实机走查**：intel/search（log4j 5 命中含在线回源标注）与 expert/search?format=text（栈溢出 SOP 命中，与 loop 工具同渲染）真库验证；GUI CDP 驱动——锚定 pwn-vm → '/' 面板四命令在列 → /expe 过滤 → Enter → /expert 参数模态（标题/placeholder 正确）截图验证。回归：新增 16 单测（slash-research 9 + auto-run 检查点 1 + prompt 决策点/瘦身 2 修订 + 既有断言按新契约更新）；全量 184 文件 2425 测试绿 + typecheck + eslint + 三构建绿。
> 取舍记录在案：①模型侧工具不删（research_archive/expert_search/intel_search/request_decision 保留——模型要用照样能用，决策面板「模型主动弹窗」路径保留，只是产品重心不再赌它主动）。②「按钮/命令吃灰」风险记录在案——现状等于没有，做了不亏；人知道自己什么时候要拍板/查证。③「上下文缺省提取」第一版用规则摘要（近 N 条消息主题），不用模型再总结（省一次调用，记录在案——不够用再升级）。
> 不做（本版）：自动检测「模型说不确定→提示人拍板」的反向信号（又是自动老路）、斜杠命令的自定义扩展（builtin 源即可）、决策面板交互重构（资产复用）。
> 验收：全量测试 + 四命令实机 + auto loop 检查点实机。

---

## 1.4.10 —— 第三方 API（中转站）支持 + provision 铺开（已完成）

**缘起（2026-08-29 用户拍板，issue 驱动）**：①issue #6（全仓唯一 open）「无法使用中转站的模型」——核查能力链：服务端 `model/add` 全字段支持自定义供应商（baseUrl/apiProtocol/authType/upstreamFormat/模型目录，admin-api.ts:1003）+ CLI `zhishi model add` 在 + `model/remove` 在，**GUI 设置页零入口**（不能加自定义供应商、不能改预设 baseUrl，用户被困死）。②provision 铺开：code-audit 试点 1.4.9 实机两轮验证，pentest/fuzz 两个 docker 配方无 provision.sh（绑到 VM 时无补齐路径）。**用户拍板：①③ 做；档案提醒兜底（N 轮未写档案 → 弱提醒）推到 1.5 讨论。**

- [x] **#6 自定义供应商 GUI 入口**：设置页供应商区「+ 自定义供应商」→ 表单模态（id/名称/baseUrl/协议（openai=中转站典型 / anthropic）/authType/模型 ID 手填列表 + 「拉取模型目录」按钮（复用 modelListUrl 推导：GET {baseUrl}/models 或 /v1/models）+ 主模型）→ `model/add`（可加 dryRun 预览）；自定义供应商行内「删除」（`model/remove`，仅 isBuiltin=false 显示）+ 设 key/验证/选模型走既有链路；表单校验与服务端同口径。
- [x] **中转站实测**：OpenAI 兼容端点全链（添加 → set-key → verify → 发消息）；无真中转站则本地 mock 端点验证 + 记录在案。
- [x] **provision.sh 铺开**：pentest、fuzz 两个 docker 配方补 provision.sh（Dockerfile 安装段的裸机版；已装守卫 + gh_dl 镜像回落沿用 1.4.9 惯例；大文件降级指引进注释）。
- [x] **回归 + 验证**：GUI 表单/模型层单测 + admin model/add·remove 接线回归 + 全量测试 + typecheck + eslint + 构建；实机走查（GUI 加一个中转站供应商并用它发消息）。

> 实际落地（2026-08-29）：①自定义供应商 GUI——设置页供应商区「+ 添加」+ CustomProviderModal 表单（id/名称/baseUrl/协议 select/模型 ID 列表/主模型），校验组装抽纯函数 `model/custom-provider.ts`（与服务端 handleModelAdd 同口径：id 字符集/baseUrl http(s)/模型非空/主模型在列）；自定义供应商行内「（自定义）」标记 + 两段式删除（model/remove，内置不显示删除）。**取舍偏离记录**：「拉取模型目录」按钮没做——model/add 强制至少手填一个模型 ID，且 set-key 后服务端自动拉取目录并入（实机验证 modelsFetched=3），手填一个即够，按钮是冗余。②provision 铺开——pentest/provision.sh（Dockerfile 同源：apt 全家桶 + SecLists 子集 + nuclei/katana sha256 校验 + ZAP 双条件守卫 + retire；jsluice/kr 的 go install 不搬——裸机不引入 Go 工具链，注释写明降级路径）+ fuzz/provision.sh（纯 apt + afl-clang-fast 插桩自检），均带已装守卫 + gh_dl 镜像回落。③实机全链（deepseek 官方端点当中转站角色——OpenAI 兼容）：GUI 同源 API 序 model/add → set-key（自动拉目录 3 模型）→ verify ✓ → 选环境 pwn-vm → /chat/model 切 ds-relay → /chat/send「只回复两个字：pong」→ SSE 5 秒回 pong。**走查插曲**：Git Bash curl -d 中文 GBK 编码又一次坑（供应商名称乱码落盘，model/remove 重加修复——--data-binary @file 是唯一稳态，与 1.4.8 走查同教训）；/chat/model 切换会写默认供应商（ds-relay 现为默认，记录在案）。回归：新增 5 单测（custom-provider 模型层）；全量 183 文件 2414 测试绿 + typecheck + eslint + 三构建绿。
> 取舍记录在案：①自定义供应商**编辑**不做（编辑 = 删了重加，add 是纯增 + remove 在，组合即编辑）。②预设供应商 baseUrl 不可编辑（防误改官方端点；中转需求走自定义供应商承载）。③档案提醒兜底推 1.5（用户拍板 2026-08-29）。
> 不做（本版）：供应商编辑、预设 baseUrl 编辑、中转站自动发现/测速。
> 验收：全量测试 + 中转站全链实机（或 mock 记录在案）+ GUI 走查。

---

## 1.4.9 —— 环境元数据可信：MISS 显式化 + 绑定域认多配方 + 已有环境补齐链路（已完成）

**缘起（2026-08-29 三连环实证，用户逐项对齐）**：①pwn-vm 研究会话中模型自查发现「能力清单声明 opengrep/joern 等可用，实际全缺」——能力重推只把命中工具归并成域，**MISS 清单不落盘**，「声明了但环境里没有」的标注数据源（toolCheck.missing）只覆盖 build 流程，adopt 环境永远没有缺失标注，模型把配方声明当在场证据。②实探发现 `boundDomainsForEntry` 候选只有 recipeId（单数）/id/vmName——**不认 1.3.8 的 recipeIds（多配方）**，辅配方绑定对能力集合零贡献（pwn-vm 的 whitebox 标签纯靠 ctags/rg/sg 探测命中撑着）。③「重推该不该装工具」讨论定稿：**探测只读不装**（触发点全是顺手场景，带副作用违反最小惊讶；工具版本是研究员的显式决策），但「发现缺失之后没有下文」是断链——已有环境没有装工具的产品入口（environment/install 是装宿主引擎不是装工具、build 只服务从零新建、GUI 对两端点零调用）。**实探数据（2026-08-29，67 工具面全量探测 pwn-vm）：binary 20/30 名实相符；pentest 4/21、whitebox 3/9、ai-security 1/4 由个别工具撑标签。**

- [x] **MISS 落盘 + 在场显式化**：`probeEnvironmentCapabilities` 把探测面 MISS 清单（surface − present）落盘 `EnvironmentEntry.capabilityMissing`（全集落盘，展示侧过滤）；能力清单段「声明了但环境里没有」标注数据源换 `capabilityMissing ∪ toolCheck.missing`（adopt 环境也可见）；GUI 环境卡片显示「在场 M/N」+ 缺失清单（悬停/展开）。
- [x] **绑定域认 recipeIds**：`boundDomainsForEntry` 候选展开 recipeIds（主配方恒在前）；回归——绑 code-audit 后 whitebox 恒在集合（不再靠探测命中撑着）；与①互补：标签声明变宽的同时缺失显式化，名实分离但都可查。
- [x] **已有环境补齐链路**：新端点 `environment/setup`——对已有环境重放配方的安装脚本：VM 配方直接重放 setup.sh（自带 sudo 安装段；`sudo -n` 检测，不免密 → 明确报错「需要免密 sudo」）；docker 配方绑 VM 属跨基底——**配方格式加可选 `provision.sh`**（裸机/VM 通用安装脚本，与 Dockerfile 安装段同源），code-audit 首个落地（opengrep/joern/ast-grep/bandit/pip-audit/osv-scanner，对应 1.2.5 选型清单）；长任务有界超时 + 日志尾部返回；成功后自动重推能力（闭环）。GUI 环境卡片「补齐环境」入口（有缺失时显示，确认后执行，结果 toast + 列表自动刷新）。**前置：VM setup.sh 幂等化改造**——pentest-vm 的 ZAP 段非幂等（已有 /opt/zaproxy 时重放会把新目录 mv 进旧目录、zap.sh 软链打断）必须修；nuclei/katana/ZAP 走最新 release（重放 = 升级非复原，各段加 `command -v` 已装跳过守卫）。
- [x] **回归 + 验证**：capability-derive 单测（MISS 落盘/recipeIds 绑定/合并顺序）；provision 通道单测（exec 注入假通道：成功/失败/sudo 不免密/超时）；全量测试 + typecheck + eslint + 构建；实机（pwn-vm：重推 → 缺失可见 → 补齐 code-audit → opengrep 在场 → 标签闭环）。

> 实际落地（2026-08-29）：①MISS 落盘——`probeEnvironmentCapabilities`/`runEnvProbeWithCapabilities` 双路产出 capabilityMissing（surface−present）；refreshEntryCapabilities/domain-check/env-up 三处回写全部带上（**自查抓出 domain/check 显式挑字段丢 capabilityMissing 的断链**）；能力清单段缺失标注源扩为 toolCheck ∪ capabilityMissing + 引导文案。②绑定域认 recipeIds——candidates 加 recipeIds（在前，主配方恒在 recipeIds[0]，基线语义不变）。③补齐链路——新模块 `environment/provision.ts`（纯函数：脚本解析 VM→setup.sh/docker→provision.sh、sudo 判定、base64 包装、日志尾部；唯一 IO provisionEnvironment：sudo -n 预检不免密不进场 → base64 传输执行 20min 有界 → 失败带 logTail）；`environment/setup` 端点（payload.recipe 缺省跑全部绑定配方、失败即停、成功自动 refreshEntryCapabilities 闭环）；GUI 徽章「缺 N」+ tooltip「在场 M/N + 缺失清单」+ 「⋯→补齐环境」菜单 + 确认模态（m-info 不存在样式的自查修复→m-note）。**幂等化前置**：pentest-vm setup.sh 三修（ZAP 段已装跳过——重放打断软链的实机坑修复、install_go_bin/SecLists/playwright 加守卫）。**源码自查另修**：CapabilityExecFn 类型拓宽（补 exitCode/stderr——provision 判败依赖，原类型是谎言）、exitCode 缺省不误判、provisionScriptCandidates 单元素数组简化。**实机两轮（pwn-vm 真补齐 code-audit）**：第一轮 pypi 系全成（清华镜像回落）、GitHub 系全挂（joern 300s 下 5.7/46MB、osv-scanner install.sh 404）→ provision.sh 加 gh_dl 镜像回落（gh-proxy.com）+ osv-scanner 改直接 release 二进制；第二轮 opengrep/osv-scanner 装上（在场 29→34），**joern 仍缺——gh-proxy 对 >40MB 文件 404、直连 60s 仅 9 字节，记录为环境网络限制**（WARN 不阻塞 + 缺失持续可见 + 幂等可重试，网络恢复后点「补齐环境」即可）。回归：新增 19 单测（capability-derive 6 + provision 8 + prompt 1 + GUI 2 + 既有断言按新契约更新 2）；全量 182 文件 2408 测试绿 + typecheck + eslint + 三构建绿。**发版后实机补丁（用户点「补齐环境」实机复现）**：core.autocrlf=true 的 Windows 检出把 30 个 .sh 写成 CRLF 随包出厂，bash 读 `set -euo pipefail\r` 炸 invalid option——wrapProvisionCommand 加 `tr -d '\r'` 传输层免疫 + `.gitattributes`（*.sh eol=lf）+ 全仓 .sh 归一（ebce87e，随下一版出厂）。
> 取舍记录在案：①重推保持只读不装工具（用户拍板定稿）。②补齐粒度 = 整配方安装脚本重放，**不做按工具补齐**（配方无 per-tool 安装命令表，粒度 invented 出来的是空中楼阁）。③docker 配方的 Dockerfile RUN 段不做「提取翻译到裸机」的脆弱转换——走显式 provision.sh（同源手写，code-audit 试点，其他 docker 配方验证可行后补）。④setup 重放的 sudo 只认免密（`sudo -n`）——密码通道不做（凭据不进新链路）。
> 不做（本版）：按工具补齐、Dockerfile RUN 提取转换、GUI 环境构建（build）入口、引擎安装（environment/install）GUI 化、**Windows 目标机**（整个环境体系是 POSIX 假设——探测协议 `command -v`、setup.sh/provision.sh 全 bash、env-exec 走 ssh+sh；Windows 支持是探测/exec/配方全链的独立主题，不是本版一块）。
> 验收：全量测试 + 实机闭环（pwn-vm 补齐 code-audit 全链）。

---

## 1.4.8 —— 研究档案本体迭代：反证结构 + 链式投影 + 假设第三终态（已完成）

**缘起（2026-08-28 用户全程对齐，三层缺口讨论定稿）**：①**confirmed 死状态**（前置已修，master 直推 5c0645f）——HypothesisStatus 声明 confirmed 但无路径可达，假设永远卡「待验证」；resolve op 按实体类型路由（H#→confirmed / Q#→resolved）+ GUI 行内「✓ 证实」+ 教学双终态口径。②**结论无反证结构**——links 无极性，结论只能挂支持性证据，反对它的实验结果没有结构化的家（只能事后 correct 推翻）→ 确认偏误（看板永远「+N」）+ 丢失「带保留成立」中间态。③**N 假设/N 证据/N 结论平铺对不上号**——对应关系在 links 里（V→H 驱动、C→V 支撑），但看板按类型分摞，人脑做反向索引，N 大即崩。④**假设缺第三终态**——「我不追了」（方向变/不再相关）≠「我错了」（falsified），目前人停掉假设只能走纠正强制 falsified，语义过重。**用户拍板：链式投影替换类型分区（不做双视图——两套投影就是两套真相）；反证共存不自动推翻结论。**

- [x] **反证结构（against）**：finding 增加可选 `against` 引用（V# 反证，与 refs 支持并列）；research_archive 工具 finding op 加 against 参数（校验挂已存在 V#，同 refs 口径）；注入投影/报告投影/GUI 结论行显示「+N 支持 / −M 反证」；纪律（教学层）：反证共存不自动推翻——累积到动摇结论仍走 correct 翻转，「−M」是公开压力信号；旧档案无 against 读侧容错，不做存量迁移。
- [x] **链式投影（替换类型分区）**：纯函数反向索引派生研究线——H# → 其证据（V 的 refs 挂 H#）→ 其结论（C 的 refs 经 V 反推 + C 直挂 H#）→ 反证挂边；**孤儿区显式化**（未挂假设的证据、断链的结论——看得见的断链，装不了不知道）；GUI ResearchPanel 替换为链式分组（保留行内纠正/✓ 证实/跳流/引用高亮交互；类型分区选择器删除）；档案文件结构不动（链是派生不是存储）。
- [x] **挂链纪律（提醒级，同 1.4.7 弱约束路线）**：op=evidence 未挂 H# → 返回文本提醒「未挂驱动假设，将进孤儿区」（不拒绝——「顺手观察」是合法语义）；op=finding refs 无 H# → 提醒挂回结晶来源；kernel 档案段/auto-run brief/declare-completion 提醒同步「挂链 + 反证 + 三终态」口径。
- [x] **假设第三终态 abandoned**：research_archive 新 op `abandon`（id=H#/Q#，reason 必填，留痕）；人侧 GUI 行内「搁置」入口（与「纠正=标错」「✓ 证实」三键分立）；人纠正假设仍 → falsified（断言错了）不动。
- [x] **回归 + 验证**：链派生纯函数单测（链组装/孤儿归集/反证计数/断链容错/纠正后链重排）、against 校验、abandon 通道（含已证实不可放弃、人侧入口）、GUI 链式模型层；全量测试 + typecheck + eslint + 三构建；实机走查（真实会话档案链式渲染 + 反证显示 + 孤儿区可见）。

> 实际落地（2026-08-28）：①反证结构——ArchiveEntity 加可选 `against: string[]`（仅 finding，buildEntity 只收 V# 形态）；工具层 against 校验与 refs 同口径（必须挂已存在证据实体，错误文本引导先 op=evidence）；注入投影结论行追加「（反证 V#N）」、报告投影「—— 反证：V#N」、GUI 结论行「+N/−M」计数徽章 + 反证引用 chip（红色 −V#N 可点高亮）。②链式投影——GUI model 层 `archiveThreads`/`archiveOrphans` 纯函数（反向索引派生：证据 links 挂 H# 归线；结论直挂 H# 优先、经链上 V# 反推次之，跨线结论被先扫到的线认领；孤儿 = 未挂假设的证据 + 不挂线的结论）；ResearchPanel 重写为三区（待答问题 / 研究线（终态线默认折叠，空线显示「还没有证据——假设待实验驱动」）/ 孤儿区（断链提示文案））；行内交互保留（纠正/✓ 证实/跳流/引用高亮）+ 纠正理由内联展示（correctionByTarget 映射）；类型分区选择器保留给 HistoryPanel 历史回看（只读分组，不删）。③挂链纪律——op=evidence 无 H# → 返回文本提醒「会进孤儿区」；op=finding refs 无 H# → 提醒「会断链」；均不拒绝。④第三终态——`abandonEntity`（H#/Q# pending/open → abandoned，理由进 note: 链接，**不进纠正台账**——不追了≠错了；已有终态拒绝）；工具新 op `abandon`（reason 必填）；admin `archive/abandon` 端点 + GUI 编辑区「搁置」按钮（与纠正同输入框，按钮分立）；报告投影「证伪与纠正」节并入「已搁置：理由」行。⑤教学三处同步（kernel 档案段/auto-run brief 第 5 条/declare-completion 提醒）——SECURITY_KERNEL_MAX_CHARS 2500→2700（档案教学段增至 2.5K+，防静默截尾重演，注释记账）。回归测试：server 6 新增（against 持久化读回/abandon×2/注入与报告投影反证与搁置/工具 against 校验/挂链提醒/abandon op）+ GUI 4 新增（链组装/孤儿归集/against 归一化与计数/空态）；全量 152 文件 2186 测试绿 + typecheck + eslint + 三构建绿。**实机走查（2026-08-28 自查通过）**：新 bundle 独立 sidecar（bundled node，:31499）+ 10 实体全形态种子档案（完整链+反证/证伪线/搁置线/孤儿证据/断链结论）——HTTP 链路：archive/list（against 字段完整返回）、archive/resolve（H#1 pending→confirmed、note 挂链）、archive/abandon（Q#1→abandoned、不进纠正台账）、archive/correct（C#2→corrected、humanCorrected、R# 递增）全通；GUI 链式看板（headless Edge + CDP 驱动 broadcast 填充）：DOM 断言——研究线 3 / 孤儿区（断链）2 / +1 徽章 ×2 / −1 反证徽章 / 状态 chip 全形态（已证实/已证伪/放弃/被纠正/人纠正/有效/成立）/ 空态不误出，截图复核——H#1 线展开（V#1/V#2 挂线、C#1「成立 +1 −1」反证 chip −V#2 红色可点）、H#2 证伪线默认折叠带纠正留痕、H#3 放弃线折叠、孤儿区提示文案可见。（走查插曲：Git Bash curl -d 中文按 GBK 发码导致 note 乱码——走查工件问题非代码 bug，改 --data-binary @file 后正常。）

> 取舍记录在案：挂链纪律走提醒级而非工具层硬闸（对比 1.4.6 finding 举证强度硬闸——evidence 的「顺手观察」语义合法，硬闸会误伤；结构压力靠孤儿区显式化）。历史会话档案链式渲染时孤儿区偏大是预期（纪律收紧前的存量数据），不做迁移。
> 不做（本版）：双视图并存（已拍板替换）、反证自动推翻结论、finding 状态机加「存疑」档（让反证数本身说话）、档案图化、跨会话档案（蒸馏弧职责）。
> 验收：全量测试 + 实机走查。

---

## 1.4.7 —— 打磨收口（已完成）

**缘起（2026-08-28 用户逐项拍板，1.4.6 dogfood 遗留）**：1.4.6 收掉 1.x 头号正题后，剩余小尾巴逐项定夺：①观察卡轮内进度——长轮中预算不动，加「第 N 轮进行中」指示（可以，做）；②历史 ⚡ run 行的「载回续跑」按钮——run 无会话元绑定，点了报错，**藏起来**；③1.4.5 挂账裁决——研究档案问题（Q#）纠正语义：**算放弃**（当前实现 a：纠正问题 → abandoned，定为定稿，挂账结案）；④证伪结案提醒——declare_completion 时若档案有待验证假设，返回里带一句提醒（不阻塞，模型用不用随它——用户原话「可以，但是他可能也不会用」）；⑤工程卫生做掉：god file 绞杀续拆、原子写 helper 迁移、zhishi.ts 主体单测、SSE 对账漏面（G-13/G-14/G-21）。

- [x] **观察卡轮内进度**：运行中长轮显示「第 N 轮进行中」（N = turns+1）+ 轮内耗时（turn 开始到现在的秒数，观察卡每秒自增）。
- [x] **历史 ⚡ run 行藏「载回续跑」**：合成行（id 前缀 `auto-run:`）不渲染续跑按钮。
- [x] **①裁决定稿**：纠正未决问题 → abandoned（当前实现）定为定稿；1.4.5 挂账条目移除。
- [x] **证伪结案提醒**：declare_completion 执行时，档案有待验证假设（pending）→ 返回文本追加提醒「档案里还有待验证假设（H#…），确认前要证伪/解决掉」；不强约束。
- [x] **工程卫生**：god file 绞杀续拆（admin-api.ts 或 index.ts 再抽一块）+ 原子写 helper 迁移（session.ts/archive.ts/auto-run.ts 的 tmp+rename 段收编）+ zhishi.ts 主体单测起步 + SSE 对账漏面（G-13/G-14/G-21）。

> 实际落地（2026-08-28）：①`turnProgressOf` 纯函数（running 态 → 当前轮号=turnCount+1、耗时=now−updatedAt）+ AutoRunCard 每秒自增显示「第 N 轮进行中 · Ns」（非 running 不显示）——1.4.6 走查的 0/40 观感残留收口。②HistoryPanel 的 ⚡ 合成行（id 前缀 `auto-run:`）不渲染「载回续跑」按钮。③1.4.5 挂账结案：纠正未决问题 → abandoned 定为定稿（1.4.5 已有实现 + 回归测试，本版无代码改动）。④declare-completion 执行时档案有待验证假设 → 返回文本追加提醒（H# 列表 + falsify 指引，不阻塞声明登记；读侧容错零提醒不炸）。⑤工程卫生四项：a) 原子写——`writeFileAtomic` 进 file-lock.ts（tmp+rename 收编），session/archive/auto-run 三处内联实现迁移（回归测试：落盘/覆盖/中文长内容）；b) zhishi.ts 主体单测起步——parseArgs + camelCase 抽离为 `src/cli/cli-args.ts`（无 IO 无 process.exit 的纯边界层），9 个解析单测；c) god file 续拆——admin-api.ts 的 archive/list + archive/correct 抽到 `src/server/admin-archive.ts`（re-export 保持调用点不动，AdminResponse 索引签名对齐），4400→4362 行；d) SSE 漏面对账——注册表 40 事件 × GUI 消费面：3 个有意不消费（reducer 注释已写明 chat:logs/subagent-tool-result-complete/chat:log）、config:changed 记录在案（设置页开即重拉）、**chat:session-title-changed 真缺口**（auto-titler 改标题后 GUI 不刷新）→ `applySessionTitleChange` 纯函数 + store 消费（已加载历史行就地换标题，回归测试钉死）。新增 13 单测；全量 181 文件 2376 测试绿 + typecheck + eslint + 三构建绿。
>
> 不做（本版）：档案图化、跨会话档案（蒸馏弧职责）、历史 run 真续跑（藏按钮即可）、新功能。
> 验收：全量测试 + 实机走查。

---

## 1.4.6 —— Harness 复杂任务优化（已完成）

**缘起（2026-08-27 实证立项，证据两份全链路）**：①golang 轨迹取证（mta7eilu，508 消息真实复杂任务）——三环台账：相位体系失真（recon 全程 0 段、「验证」泛词顶成 evaluation ×4、construction 0 段，根因 = 相位信号是渗透口味关键词表）；思路供给有但全靠流内临时组织（编号混淆 msg 354 实证：research_log #2 被 #6 推翻但推翻关系无机械链接）。②cJSON 三轮 dogfood（auto loop + deepseek）——档案实证：第 1 轮完整链（Q#1→H#1→V#→C#），第 3 轮退化为**只写 3 条结论、零证据实体零引用**（轨迹实证：3 次 research_archive 全 op=finding、refs 全空）；证伪两轮一致记成 finding 文本（falsify/correct 零调用）；预算计数 off-by-one（声明轮不计 spent，显示 0/40）；声明被预检拒后 verdictPackage 残留出幽灵终审弹窗。另当场修复 6 项已发功能 UX bug（已提交 44ce8a0：终审恢复链路/records 键/档案接线/服务端归一化/历史档案查看/auto-run 合成行）。

- [x] **相位体系修复**（golang 取证 P0）：相位信号词表缺白盒/二进制/AI 安全侦察信号 + 「验证」泛词污染 evaluation。修法评审三选一：换/扩词表（各域信号并入 domain.json？）/ 档案实体流推相位（实体类型 → 相位）/ 相位整体降级为展示用途（不进 stall 判定与压缩权重）。
- [x] **档案举证强度**（cJSON 实证 P0）：「结论必须有证据支撑（挂 V# 引用）」从教学变成约束——修法评审：工具层校验（op=finding 强制 refs 挂已存在 V#，无证据实体先写 evidence）/ declare_completion 时 harness 预检查档案完整性（结论无证据引用 → 打回补充，与验收包预检同族）/ 教学强化（证伪必须走 falsify/correct 的明确纪律）。
- [x] **预算计数 off-by-one 修复**（实证）：达成声明的那一轮计入 spent（turns=1 显示 0/40 的错示）。
- [x] **幽灵 verdictPackage 修复**（实证）：声明被预检拒掉时清 verdictPackage（或恢复时按 status 校验——非 awaiting-verdict 不出弹窗）。
- [x] **research_log ↔ 档案双通道关系**（golang msg 354 实证：#2 撞车 + 推翻关系无机械链接）：评审——档案编号（C#/V#）与 research_log 编号（#N）的统一/分工口径。
- [x] **环境坑防护**：standalone 起 sidecar 必须用 bundled node（sqlite ABI 137/127 实证）——启动脚本/文档写明 + 探测告警（better-sqlite3 加载失败时启动日志显式报错）。
- [x] **auto-run 左屏过程**（评审项）：「左过程右成果」分屏语义在 auto-run 下左屏空——run 活跃时左屏渲染 run 的线（只读观察模式）是否做、怎么做。

> 实际落地（2026-08-28）：①相位体系——`PHASE_SIGNALS` 扩域（recon +攻击面/侦察/梳理/盘点/情报/CVE-\d+/toolchain/工具链/下载/安装；analysis +源码/静态分析/codegen/lowering/ssa/类型检查/汇编；construction +harness/seed/构造/驱动；execution +复现/崩溃/crash/asan；evaluation 去裸「验证」留复测/回归/验收/评估/结论）——**评审选项取「换/扩词表」**：档案实体流推相位被否（档案纪律自身尚不稳定，项②证据）、相位降级被否（stall 相位信号是双信号之一）。golang 重放验证：recon 正确出现（原 evaluation×4 全纠），相位流 recon→analysis→construction→execution 合理。②档案举证强度——**工具层硬约束**：op=finding 强制 refs 挂至少一个已存在 V# 证据实体（无 refs/挂不存在 V#/挂 H# 均拒绝，错误文本引导先 op=evidence 再下结论；约束在工具层，addFinding 模块层保持宽松——admin/迁移合法写入不受影响）+ 证伪教学强化（工具描述与 kernel 纪律 ③ 改「证伪/纠错必须走 falsify/correct，不要把证伪写进 finding 文本冒充成立」）。评审选项取「工具层校验」。③预算 off-by-one——预算消耗改在声明分支前更新（步骤 6 重算幂等不受影响；回归测试：声明轮 spent=1）。④幽灵 verdictPackage——终审作答即清 verdictPackage（declaration 陈述保留作历史；回归测试：pass 后记录与落盘均无 package）。⑤E#N 口径——research_log 返回文本改 E#N（promote 命令仍数字 #）、declare-completion/auto-run 描述、kernel 研究记录教学段统一 E#N（与档案实体 H#/V#/C#/Q# 区分）。⑥环境坑——`probeSqliteAvailable()` 启动探测（deferred init 首个 phase 前），better-sqlite3 ABI 不匹配时启动日志显式报错并指明用内置 Node；CLAUDE.md 开发命令补「编译产物直跑必须用内置 node」。⑦左屏观察——`AutoRunStream` 组件：auto loop 活跃时左屏渲染 run 的 wire transcript（5s 轮询只读回放，轨迹按轮次落盘，观察粒度=已完成轮次），顶置「观察模式」横幅，底部吸附；run 结束回落交互 Stream。新增 6 回归单测（预算/幽灵包/举证强度×3/合成行已计）+ 既有测试按新契约更新（finding 先挂证据）；全量 179 文件 2357 测试绿 + typecheck + eslint + 双构建绿。
>
> **走查增量修复（实机走查抓出，2026-08-28 实机四轮验证）**：⑧档案纪律对 auto-run 不可见（security kernel 不注入 auto-run 场景——第 4 轮模型 0 次调用 research_archive，纪律采用率随采样漂移）→ 档案纪律补进 auto-run 驱动文本（首轮纪律第 5 条 + 后续轮提醒；第 5 轮实证档案出完整链 Q#1→H#1→V#1-4→C#1-3 全带引用）。⑨观察卡字段错位（server 发 `turn`/`budget.spent`，GUI 读 `turnCount`/`used`——轮次与预算从来就没对过，live SSE 与 list 恢复同错）→ reducer 两处 + autoRunEntryOf 三处兼容映射（回归测试钉死；走查实机显示 1/40 ✓）。⑩锚点语义撞车（模型把工作步骤编号当「轮」，与 auto loop 轮次不一致）→ anchor 规范统一为「env_exec #N / 命令名 / 文件:行号」（工具参数/kernel/驱动文本三处教学，禁用「轮」）。⑪孤儿 awaiting-verdict 记录（sidecar 重启后内存 runner 消亡，盘上记录弹得出但永远答不了——用户实机被卡死）→ GUI 弹窗只在 awaiting-verdict 态出 + `resolveAutoRunVerdict` 盘上兜底结算（pass→completed / fail→stopped 清 package；continue 明确报错不可续跑；4 回归测试）。走查实证：预算 1/40 ✓、档案完整链 ✓、终审弹窗正常 ✓。全量 179 文件 2362 测试绿。
>
> 不做（本版）：引擎多实例（已砍）、澄清提问（已砍）、档案图化（后续候选）、跨会话档案（蒸馏弧职责）、历史 run 续跑（载回按钮路径，后置）。
> 挂账沿用：研究档案问题（Q#）纠正语义裁决（1.4.5 挂账）。
> 验收：全量测试 + dogfood 复测（cJSON 同任务重跑——档案应出完整链（假设/证据/结论带 V# 引用）、证伪走 falsify/correct、相位 recon 出现且不误判、预算计数正确、无幽灵弹窗）。

---

## 1.4.3 —— 域模型归位：环境/配方/域三层解耦（已完成）

**缘起（dogfood 根因，2026-08-27 用户全程对齐）**：golang 编译器白盒审计会话中，域判定全程锁死 binary（SIGSEGV 信号 437 vs whitebox 0），whitebox-audit 方法论从未注入。根因链：①signals 本是 TUI 折叠卡摘要的**产物指纹**，1.2.7 借作「内容信号」判域（错位一）；②1.3.7 把域过滤从「预算优化」升级成「正确性闸门」（集合外不切），违背 1.2.7 红线 #5「域过滤是预算优化，不是正确性闸门」（错位二）；③`capabilityDomains` 命名把「工具探测面」冒充成「域」（错位三）；④domain.json `recipes[]` 从属语义让配方与域成了层级而非平级（错位四）。**用户拍板定稿：环境=主体（绑 N 配方）；配方=环境构建维度（类型+工具+打法）；域=研究知识维度（skills/子代理/研究记忆注入），只由任务内容判定；配方与域平级弱关联（常见搭配）。**

- [x] **概念归位（数据/命名）**：`capabilityDomains` 语义重定位为「工具面标签」（仅能力清单展示用，不参与研究域裁决；字段名保留免迁移——用户拍板）；domain.json `recipes[]` 语义降级为「常见搭配提示」（弱先验，不再是归属/裁决依据）；相关注释/文档同步。
- [x] **域判定改造**：域 = 研究类型，只由任务内容判定。基线 = 配方→域弱先验（候选）；**移除 1.3.7「集合外不切」硬闸**；无配方环境（手动接入）无弱先验时，工具面推导仅作保守候选（1.3.7 语义降级保留为「无信号时的兜底」）；「无域信号降级全量注入（宁多勿缺）」安全阀恢复（1.2.7 红线 #5）。
- [x] **任务内容信号源（实验先行）**：拿 golang 会话（mta7eilu）当样本——设计**内容特征**（研究内容/任务性质/方法特征，非产物指纹），产物指纹降级为辅助证据；产出新 signals 定义与判定阈值（考虑轻量内容分类器，用户 1.2.7 提过词性模型方向）；六场景回归重跑。
- [x] **注入面归位**：skills/子代理/研究记忆按研究域（任务内容）注入；能力清单按环境配方并集 + 工具探测展示（工具面，1.3.7 语义保留）。
- [x] **验证**：golang 会话重跑 → 域应判 whitebox、whitebox-audit 注入；1.2.7 六场景回归；域切换场景单测。

> 实际落地（2026-08-27）：①概念归位——`capabilityDomains` 字段名保留、语义改为「工具面标签」（config-types.ts 注释重写；消费面收敛为能力清单段 filterKinds + resolveSessionResearchDomain 弱先验 + GUI 能力徽章，「裁决空间收窄（集合外不切）」删除）；domain.json `recipes[]` 降级为弱先验（常见搭配提示）。②域判定改造——`resolveSessionDomain` 重写：基线=配方→域弱先验（候选非裁决空间），裁决只看内容信号（某域命中 ≥2 且严格最多；跨基线改判需 ≥3 且 ≥2×基线域命中）；1.3.7 硬闸删除；`buildSecurityCapabilitiesSection` 不再按研究域收窄（filterKinds 只取选中环境 capabilityDomains，无能力字段全量）；无信号/打平→维持基线，无基线→全量注入（红线 #5 恢复）。③信号源重定义——4 份 domain.json：signals=内容特征（binary：ROP|栈溢出|gdb|0day 等；pentest：nmap|sqlmap|getshell|侦察 等；whitebox：审计|数据流|opengrep|CWE-\d+|编译器 等；ai-security：提示注入|garak|probe 等），auxSignals=产物指纹（SIGSEGV|session opened|garak 输出形态，不参与裁决）；binary「exp」加词边界（`exploit|exp(?![a-z])`，堵 expect/export 误命中）；`validateDomainManifest` 顺带校验 auxSignals 正则；loader 读入 auxSignals。④注入面归位——skills/子代理/研究记忆仍按研究域注入；能力清单按环境配方并集+工具探测展示。⑤验证——golang 会话（mta7eilu）重跑 recent=20/10/5 全判 **whitebox** ✓（根因场景纠正）；1.2.7 六场景+极端场景回归绿（S1 切换轨迹 / S2 binary↔whitebox 切换 / S6 误判代价量化）；system-prompt-security 新增 1.4.3 归位用例（纯 SIGSEGV 不拉向 binary、集合外内容照常改判、纯内容信号改判）；两个旧信号夹具更新（chat-engine 内容信号改判、scenarios binaryCrashTurn 加「栈溢出」内容特征）；全量 177 文件 2308 测试绿（1719 过 7 跳过）+ typecheck + eslint + build:server 绿；新 bundle 独立端口起服冒烟（/health ok、/health/ready|functional ready）。实机走查待用户验收（发版后安装包实测：白盒类对话域判 whitebox）。

> 不做（本版）：决策面板 harness 拦截澄清提问（2026-08-27 已砍，理由见 1.4.4）、研究结构显性化（研究看板 → 1.4.4 立项）。
> 验收：全量测试 + 根因场景复测（golang 会话域判定纠正）+ 实机走查。

---

## 1.4.5 —— 质量审计：代码质量 + 文档/roadmap 歧义点（已完成）

**缘起（2026-08-27 用户拍板）**：1.4.1-1.4.4 连续四个版本的增量（auto loop、域归位、研究档案）之后，按 1.3.10 审计方法过一版：代码级证据 + 实机驱动，产出台账分级（真 bug / 技术债 / 低危 / 记录在案），确认的逐条修复带回归测试；文档与 roadmap 的歧义点（过期口径、自相矛盾、失实描述）逐条修正。审计重点：1.4.4 新增代码（archive 全链 + GUI 分屏）+ 1.4.3 域归位 + 文档层。

- [x] **代码质量审计（服务端）**：1.4.4 新增面（archive.ts 实体/纠正/编号/渲染、research_archive 工具、注入段、admin 端点、报告投影）+ 1.4.3 域归位（resolveSessionDomain/能力清单）——逐条带证据（文件+行号）+ 严重度。
- [x] **代码质量审计（GUI）**：研究档案全链（model/archive、store 档案 slice、分屏布局、ResearchPanel、Stream 锚跳、TurnView 徽章、api 封装）——状态卫生、闭包陈旧、空态/异常兜底、死代码。
- [x] **文档歧义点普查**：docs/roadmap.md（当前线口径/落地记录/不做记录一致性）、docs/user-guide.md（1.4.x 新功能覆盖：auto loop/研究档案/分屏）、CLAUDE.md（命令与红线失实）、README（口径一致性）、docs/spec/design-spec.md 等历史稿的标注完整性。
- [x] **修复 + 回归**：确认的真 bug 修复带单测；文档歧义逐条改准；全量测试 + typecheck + eslint + 构建。

> 实际落地（2026-08-27）。**台账·真 bug（修，带回归测试）**：①`archive.ts::mutateArchive` 编号计数器混扫——R# 纠正条目污染 H#/V#/C#/Q# 起始序数（id 不冲突但无意义跳号，例：H#1 + R#2 后新假设变 H#3）→ 实体四类与纠正分扫（回归测试：R#1/R#2 后新假设恰为 H#2）；②`CORRECTED_STATUS` 缺 question 映射——人纠正未决问题时状态不翻转（保持 open，面板同时出现「打开」+「人纠正」徽章自相矛盾）→ 补 `question: 'abandoned'`（回归测试：人纠正 Q#1 → abandoned）；③交互 turn 的 `toolNames` 清单漏 `research_archive`（invoke 线有、交互线无，两线不一致）→ 补。
> **台账·低危（修）**：④admin `archive/correct` 空 id/空 reason 的错误文案（落进「实体  不存在」丑消息）→ 前置校验；⑤GUI `EMPTY_ARCHIVE` / `ENTITY_KIND_LABEL` 死导出删除。
> **台账·记录在案（不修）**：resolveQuestion 的 note 混入 links 字段（渲染侧均过滤，设计异味）；切环境瞬间档案单槽短暂展示旧线档案（chat:init 重锚即自愈）；rewind/fork 后 anchorMessageId 失效 → 跳流 no-op（不炸）；报告骨架截断预算不计 archiveMarkdown（实体量级极大时可超 48K，记录在案）；interactive/invoke 并发时锚点字段竞争（auto-run 锁输入实践不可达，anchorLabel 兜底）。
> **文档歧义修正**：user-guide 工具口径自相矛盾（目录写「四个工具」、标题写「七个工具」、表格 7 行）→ 统一「十个工具」并补 research_archive/request_decision/declare_completion；补「研究档案分屏看板 / auto loop 观察卡」读屏条目 + 「auto loop（1.4.1）」「研究档案（1.4.4）」两节 + 报告从档案派生说明。**CLAUDE.md 大修**（TUI 时代口径全面失实，AGENTS.md 的主开发文档指向它）：产品形态「无窗口/全屏 TUI」→「GUI 主窗口 + CLI」；桌面宿主行 GUI 窗口化 + tui_launcher 已删；后端/运行时 Node v24→≥22、「多实例 Sidecar」→单例；项目布局补 src/gui 行 + frontendDist 指向 src/gui/dist + index.ts 7.7k→3.8k；文档索引 TUI 规范改注退役；模型/MCP 的 TUI 命令行改 GUI 设置页；TUI 正门/鼠标捕获随删；tauri:dev 描述修正；转型节加追记；求助/反馈的 Claude Code 链接改本仓 issues。
> **验证**：新增 2 回归单测；全量 179 文件 2345 测试绿 + typecheck + eslint + 双构建绿。

> 不做（本版）：记录在案的五条低危（不强行处理）、CLAUDE.md 的 L1 红线总表重写（红线仍有效，本次只修失实描述）。
> 挂账待讨论（2026-08-27，用户拍板先记后议）：**研究档案问题（Q#）纠正语义裁决**——当前实现 a：纠正通道统一覆盖问题（纠正问题 → abandoned，纠正条目即放弃留痕）；备选 b：纠正严格限定断言，问题给独立「放弃」通道（语义洁癖，多一条交互）。b 若拍板需回退 a 并补放弃通道。**（2026-08-28 1.4.7 定稿：a 拍板——纠正问题即放弃，结案。）**

> 验收：全量测试 + 台账闭环（每条有定性：修复 / 记录在案）。
> 方法纪律：与 1.3.10 同——修 bug 必带回归测试；带证据（文件+行号）；记录在案的另行立项，不在审计版强做。

---

## 1.4.4 —— 研究档案：过程记录 + 成果汇总（已完成）

**缘起（2026-08-27 用户全程对齐）**：dogfood 反馈「和普通的 loop agent 没太大差异，反馈不够深入」追到根上——LLM 上下文有损（压缩丢、长会话漂移、反复重访死路），人脑装不下多小时复杂链路，**研究状态既不完整地活在模型里、也不完整地活在人脑里**。用户定框架：**研究 = 过程 + 成果；协同研究 = 过程记录 + 成果汇总；两者全程举证（成果怎么来的、过程怎么进行的，步步有据）；可推论（过程正推成果）、可反推论（成果倒查过程）、可纠正（定位错处、级联更新，不是覆盖）。** 研究档案就是这个状态显式存在的地方——不是给人看的反馈面板，是研究得以进行的前提，人机双方都操作它。

同版收束决策面板线（2026-08-27 用户拍板）：**决策面板现状确认无问题、一字不动**（其语义是**决策**——拍板，严肃、留档）；原候选「harness 拦截澄清提问」**砍掉**——澄清是**输入**（补信息），普通对话打字即交互、结构化通道无立足点，auto loop 的自主含义不允许中途向人要信息（信息不全由模型自己侦察发现；空转检测/验收终审已有兜底）。留档防复拾。

- [x] **档案实体与存储（服务端）**：实体层——假设（待验证/证实/证伪）/ 证据（有效/存疑/被推翻）/ 结论（类型：bug_class/原语/约束/事实；成立/存疑/被纠正）/ 未决问题（打开/已解决/放弃）；每实体三要素：**来源锚 + 状态 + 链接**（假设→实验→证据→结论正着通，结论→证据→假设反着通）；**纠正 = append-only 一等操作**（不删原文、下游打「待复核」不连坐，重新推论后可翻案——降权不删库纪律的档案版）；权威序：**人 > 专家知识 > 模型自证伪**；存储守 withFileLock + tmp+rename 纪律。
- [x] **锚层（harness 自动收割）**：transcript / 工具调用 / PoC 产物索引——举证的地基（「证据还有 PoC、LLM 轨迹」，零额外书写负担）；实体来源锚指向锚层，双向互跳的机械支撑。
- [x] **模型写档案**：归档工具（假设/证据/结论/未决问题/自证伪），research_log 契约不动（成败信号仍供蒸馏弧，与档案并存不混）；kernel 教学段教模型：假设驱动实验、**证伪同样留痕**（排除的路也是成果）。
- [x] **闭环注入**：每轮向系统提示词注入紧凑实时状态段（待答问题/当前假设/最新证据/待复核标记）——模型在显式状态上继续工作，不从历史脑补状态。
- [x] **GUI 分屏（研究看板）**：左流右档案默认 6/4、分隔条可拖、**左右可互换**；档案分区（待答问题/假设/结论/证据/证伪，新条目高亮，证据多时分区折叠 + 计数）；**行内纠正**（点结论 → 填理由 → 下游「待复核」徽章，不弹窗）；双向互跳（档案锚 → 流跳转；流内「→V3」归档标记反查）；<1280px 退回单屏 + 「研究」图标抽屉（未决问题数徽章，档案永不真正消失）；auto loop 下右屏为主观察面（观察卡保留当仪表）。
- [x] **报告投影**：exportReport 从档案派生——成果章节带 E#N 证据锚、过程章节含实验与证伪记录（**成果报告**而非「看的报告」，回应 1.2.0 遗留「报告只是一份看的报告，不是一份成果报告」）。
- [x] **验证**：全量测试 + 实机走查（dogfood 真实研究：档案随研究生长、纠正级联、双向互跳、报告派生）。

> 实际落地（2026-08-27）：①服务端 `loop/archive.ts`——四类实体 + append-only 纠正（状态翻转不删原文/下游待复核不连坐/人纠正终局拒模型翻案）、编号 H#/V#/C#/Q#/R# 独立递增、`<sessionId>.archive.json` 与 loop-sessions 同目录锁内读改写、注入投影（分组限量 + 1600 硬顶 + 收尾标签保底）与报告投影（研究结论带证据锚/证伪与纠正/未决问题/证据清单四节）两个纯函数。②`research_archive` 工具（7 操作，无条件注册）——锚层 = 当前轮 user 消息 id 自动捕获（headless 线置空）+ 模型自由标注；research_log 契约不动。③闭环注入——assemblePiSystemPrompt 按 turn 线装载档案，security/auto-run 场景注入 `<zhishi-research-archive>` 段；kernel 教学段并入（SECURITY_KERNEL_MAX_CHARS 2000→2400：修掉模板早已超顶被静默截尾的老账）。④admin 端点 archive/list + archive/correct（人纠正广播 archive:changed）+ SSE 注册表入册（字面量发射，双向对账钉死）。⑤GUI——model/archive.ts（事件归一/分组选择器/徽章计数）+ App 分屏（6/4 可拖可互换，<1280px 退单屏 + 「研究」抽屉按钮带未决问题徽章，localStorage 记比例/左右）+ ResearchPanel（分区/行内纠正/引用 chip 互定位/锚跳流）+ Stream 锚跳转 + TurnView「→V3」归档标记反查。⑥报告投影——skeleton 档案附录（纯事实不进叙述）+ export deps.loadArchive（交互与 auto-run 双线接线）。验证：新增 36 单测（server 28 + gui 8）；全量 179 文件 2343 测试绿 + typecheck + eslint + 双构建绿；链路活体（tsx 直跑：工具写→持久化→注入渲染→人纠正权威序→报告投影全通）+ 新 bundle 起服冒烟（archive/list 空档案返回、archive/correct 纠错路径正确）。实机走查（GUI 分屏/行内纠正/互跳）待用户验收。

> 不做（本版）：决策面板任何改动（现状确认无问题）、澄清提问结构化（已砍）、跨会话档案（蒸馏弧职责）、档案图化（攻击链图，后续候选）、报告脱敏增强。
> 验收：全量测试 + 实机走查（真实研究场景档案全程活体）。

---

## 1.4.2 —— 实机反馈修复（已完成）

用户实机反馈四项（2026-08-26，auto loop 发版后使用中发现）：

- [x] **登记按钮字号**：本机已有行的「登记」按钮字体过大不协调——改小号 muted 样式（10.5px 细边框），与行内徽章一致。
- [x] **侧栏底部入口恒可见**：环境多时列表溢出把「＋新建环境」「⚙设置」挤出可视区——列表区包滚动容器（`.eb-scroll` flex:1 overflow-y:auto），底部入口 flex-shrink:0 恒定在底部。
- [x] **决策面板选项卡片化**：「还是会出现让用户选择输入选择，而不是选择卡片」——选项从「小字行 + 两步提交」改为**大卡片按钮单击即拍板**（a/b/数字键等价）；输入降级为折叠的「选项都不对——自定义应答」次要通道；autofocus 落到第一个选项卡。
- [x] **窗口自适应**：去掉 `.shell` 的 1400px 宽度上限——应用填满窗口，配合侧栏滚动修复，缩小窗口不再破版。

> 实际落地（2026-08-26）：四项全落（EnvSidebar/DecisionModal/styles.css），gui 388 测试绿 + typecheck + eslint + build:gui 绿。实机走查由用户确认。

---

## 1.4.1 —— auto loop agent（已完成）

设计依据：`docs/design/auto-loop-design.md`（2026-08-26 定稿，用户拍板全部细节）。**目标式 + 研究阶段进度锚**：研究员给目标，agent 自主跑完整研究周期，人在暂停点介入。同版决策：**/bg 转后台砍掉**（auto loop + env_bg 全覆盖其价值）。

- [x] **启动表单**（GUI 模态，决策面板同族样式）：任务名 / 环境（启动即锁定）/ 目标 / 预算三选一（轮次/token/时间，默认保守）/ 验收条件自由文本多条（必填 ≥1，启动即锁定）/ 开局快照（默认开）/ 完成报告（默认开）。
- [x] **auto-run runner**（服务端）：表单落盘（auto-run 记录可追溯）→ 复用 invoke 通道（独立 loop 线，不污染主会话）→ 每轮结束自动发起下一轮 → 暂停点挂起等响应 → 达成/终止收尾；研究阶段进度锚（1.2.7 阶段框架升级为进度状态机，阶段边界拍肩膀回报）。
- [x] **暂停点两层**：模型主动（越界 boundary-ask / 分歧 request_decision，已有机制接上）+ harness 被动新增（空转检测连续 6 轮无新增有效研究记录且阶段未推进 → 提请；同类工具连续 3 次 isError → 提请；预算耗尽 checkpoint + 提请续命）。
- [x] **运行期交互**：运行中不可输入（steering 关闭）、不可切环境（环境锁定）；Esc = 终止 loop（会话保留回普通模式）；暂停点复用决策面板。
- [x] **达成与验收**：验收包 = 条件 × 证据（E#N 研究记录引用）+ 模型陈述；人终审（通过 / 不通过 / 继续跑）；达成后自动出报告。
- [x] **SSE 事件族**：auto-run:started / phase-changed / turn-completed / paused / budget-warning / completed / verdict-requested——注册表 + crosscheck 双向对账（1.3.10 纪律）。
- [x] **GUI 观察界面**：运行中卡片（阶段/轮次/预算余量/最近结论行/Esc 提示）+ 验收包模态。

> 实际落地（2026-08-26）：服务端——`loop/auto-run.ts`（runner 1387 行：AutoRunRecord 存储 withFileLock+tmp+rename、循环复用 invokePiSession（新增 `{type:'auto-run'}` 交互场景，headless 同族）、暂停点判定纯函数（空转=连续 6 轮无新增有效研究记录且阶段未推进，阶段复用 1.2.7 segmentContext 末段相位；反复失败=同类工具 isError 连击≥3；预算=轮次/time/tokens 三档，tokens 用 estimateMessageTokens 启发式）、暂停恢复混合机制（stop/budget/verdict 事件驱动 wake；决策注入走轮询 pendingDecisions+decision marker，上限 10min 兜底）、预算耗尽 checkpoint（快照 best-effort）→ 提请续命（auto-run/budget，仅 paused+budget 态））+ `declare_completion` 工具（达成声明注册表按 loop 线分桶 take 即消费）+ 5 端点（start/stop/budget/verdict/list，start 校验 env 存在+criteria≥1+limit>0，同 workspace 单活跃 run；verdict 仅 awaiting-verdict 态，pass=自动出报告复用 exportReport，fail/continue=注回线续跑）+ SSE 7 事件（crosscheck 双向对账过）。GUI——启动表单（任务名/环境**锁定当前环境不可选**（走查追加拍板）/目标/预算三选一/验收条件多条）+ 观察卡（阶段/轮次/预算余量进度条/最近结论行/Esc 提示；budget 暂停内嵌续命输入；stall/反复失败提示决策面板作答）+ 运行期锁定（输入区禁用/切环境 toast 拦截/Esc 二次确认终止）+ 验收包模态（条件×证据预检+三按钮）+ reducer 7 事件归约 + Esc 链 verdict/autoRunActive 层。新增 69 单测（server 30 + gui 39）；全量 177 文件 2308 测试绿 + typecheck + eslint + 双构建绿；实机走查通过（用户确认）。交叉收口：GUI 路由对齐 admin 通道（adminPost auto-run/*）、stall/反复失败恢复走 harness 提请的决策面板（verdict continue 仅限 awaiting-verdict）、表单快照/报告开关移除（服务端无条件执行）、vmware rm 测试改不存在的 vmx 路径去环境依赖。

> 不做（本版）：范围边界（后置）、/bg 转后台（已砍）、引擎单例残余耦合（纯技术债，无 2.0 绑定——「引擎多实例」2026-08-27 随 2.0 范围砍单，另行立项）、god file 拆分（记录在案）。
> 验收：全量测试 + 实机走查（dogfood 一个真实目标跑通：启动表单 → 阶段推进 → 暂停点 → 验收终审）。

---

## 1.4.0 —— GUI 正式发版（已完成）

1.3.x 线收官：GUI 覆盖核心场景（1.3.0-1.3.8）+ TUI 退役（1.3.9）+ 全局质量审计（1.3.10）全部完成。本版=**退役后的首次发版**：编译打包 GUI 版 + 发版前全量回归 + 合 master + 发布。遗留的「发版前」三件在这里收口。

- [x] **打包收口三件**：①node-pty 打包侧 pty-runtime 接入（`src-tauri/resources/pty-runtime/`，sqlite-runtime 同款模式——@lydell/node-pty 平台 prebuilds 进资源，`loadNodePty` 的 `<Resources>/pty-runtime` 回落路径已就位）；②Tauri 生产路径 WS upgrade 转发验证（attach 终端 `/api/admin/environment/term` 在打包形态经 Rust panel_api 代理的可达性——1.3.3 记录在案「未验证」，不通则终端模式降级一次性执行）；③esbuild server 外部依赖（node-pty/ws）在打包 server-dist.js 的 require 路径核验。
- [x] **编译打包**：NSIS 安装包 + 便携 ZIP（scripts/build/build_windows.ps1 全链路，1.2.3 链路沿用：bin 三件套 + PATH 注册 + 卸载）；GUI 窗口 + sidecar 生命周期 + cli_launcher 镜像 + zhishi.cmd 生成式。
- [x] **发版前全量回归**：全量测试 + typecheck + lint + 三构建 + cargo clippy；打包产物实机安装验证（装完：GUI 开窗、环境列表、会话流、attach 终端、模型配置、zhishi 命令、三入口聚焦、卸载）。
- [x] **版本号 + CHANGELOG**：1.4.0 release（sync-version 流程：tauri.conf.json + Cargo.toml）；CHANGELOG 1.4.0 条目（GUI 正式版 = 1.3.0-1.3.10 全部内容摘要）。
- [x] **合 master + 发布**：合并到主分支，GitHub Release 上传安装包（README 已是 GUI 口径）。

> 实际落地（2026-08-26）：打包收口——pty-runtime 接入（build_windows.ps1 预装段：@lydell/node-pty napi 预编译件无需 ABI 重编；tauri.conf 资源条目；patch_nsis 安装/卸载；本地预演通过）+ WS upgrade 核验（ws 库 noServer 模式默认不校验 Origin，生产直连可通；实机 attach 验证到 ssh spawn 成功）+ esbuild external 核验（node-pty 运行时 require + pty-runtime 回落路径就位）。四次构建迭代：①首轮成功（NSIS 107.94 MB + ZIP 62.39 MB）但抓出 **build_windows.ps1/install-cli.ps1 的 UTF-8 BOM 丢失**（1.2.10 老坑复发：PS5.1 中文注释解析崩溃）——补 BOM 重跑；②抓出 **PATH 安装的 zhishi 独立不可用**（只认 ZHISHI_PORT 不读 sidecar.port）——补端口回落（活体：无端口 env list 通）；③抓出 **侧栏状态陈旧拦进入**（手动开机/刚启动时 ps 快照旧）——点击重探 + 侧栏头部 ⟳ 手动刷新；④用户补需求 **host 态禁发消息**（一切操作都在环境内——未锚定环境输入区禁用 + send 前置闸 toast）。实机安装验证通过（用户确认）：GUI 开窗、环境列表/能力徽章、点击重探进入、attach 终端（VM 在线）、`zhishi env list` 无端口独立可用、卸载（目录/PATH 清理）+ 重装。版本 1.4.0（package.json/tauri.conf/Cargo.toml 三处同步）+ CHANGELOG。全量 173 文件 2225 测试绿 + typecheck + eslint + 三构建 + cargo check 绿。

> 验收：全量测试 + 打包产物实机安装验证（装完点图标开 GUI → 走一遍核心链路）。
> 里程碑意义：1.3.x GUI 主线完成后的第一个正式发行版——TUI 时代终结，GUI 时代开始。

---

## 1.3.10 —— 全局代码质量审计（已完成）

用户定调（2026-08-26）：发版（1.4.0）前的全局代码质量审计。方法论同 1.2.8 TUI 普查 / 1.3.8 环境普查：代码级证据 + 实机驱动，产出台账分级（真 bug / 技术债 / 低危 / 记录在案），确认的逐条修复带回归测试。

- [x] **审计四域**：①服务端（src/server/——god file 状态、chat-engine 模块级单例、文件 IO 纪律 withFileLock、错误处理/降级一致性、死代码、SSE 契约完整性）；②GUI（src/gui/——store 状态卫生、reducer 对 SSE 事件族覆盖、组件/样式死代码、异常兜底）；③CLI（src/cli/——TUI 退役后的剩余面：expert/intel/term 子命令、死代码）；④Rust（src-tauri/——tui_launcher 退役后的残留、panel_api/terminal/cli_launcher 边界、三入口一致性）+ 共享类型（src/shared/）。
- [x] **台账与定性**：逐条带证据（文件+行号）+ 复现路径 + 严重度排序；真 bug 修，技术债分级（本版可修的低风险债 vs 记录在案的大重构——god file 拆分等绞杀式随做随拆，不在审计版强行执行）。
- [x] **修复 + 回归**：确认的 bug/低风险债修复，带单测；全量测试 + typecheck + eslint + 构建 + cargo check。

> 实际落地（2026-08-26）：四路审计 60+ 条台账，修 22 项。服务端 10：A1 invoke 通道越权广播（标题钩子/bg-finished 改静默，单测钉死「invoke 零广播」）；A2 SSE 孤儿事件清表 27 条 + crosscheck 双向对账（broadcast 变量名路径纳入扫描）；C1 过期注释（exit_cron_task/agent-session/TUI 措辞）；C2 /chat/send 状态码按错误类别区分（配置缺失 400/其余 429）；C3 两处 recoveryHint 补齐；#1 迁移引用改名失败持久化 pending 自愈（锁冲突场景单测）；#2 删 environment/remove 死路由双语义（CLI env remove 别名改指 rm）；#3 ps vmware 收敛 resolveVmxForEntry；#4 capability 双实现空 surface 等价钉死；#6 memory search 类型守卫。GUI 7：G-01 模型 overlay 打开重拉（「显示=可运行」契约修复）；G-02 BootModal Esc 拦截（文案与行为对齐）；G-03 删 4 死函数；G-04 reducer 死分支；G-05 esc/closeModal 语义统一；G-06 refreshSidebar 代次治理（过期快照丢弃）；G-09 版本常量。CLI+Rust 9：B1 CLI_COMMANDS 补 6 组（env/domain/research/intel/expert/help——`ZhiShi.exe expert list` 不再静默吞）；B2 删 4 死条目；T5 lib.rs 死代码；L1-L4 注释口径（tui_launcher 引用/tray 矛盾/Bun→Node/失实注释）；L6 macOS Reopen 复用；T3 zhishi.cmd 死拷贝链删除。另：四文件双倍行距归一化（-11.4K 行噪音，独立 commit）+ CLI help 路由/env remove 别名（活体验证）。红线核验：SSE 注册表双向对账强化（L400）、withFileLock 纪律、修 bug 必带回归测试、depcruise 边界干净（顺带消除旧 no-orphans 警告），无违规。链路活体：environment/list、capability-refresh 回写（binary，按现场推导）、model/list current、sessions、queue/status、domain/list、health/ready 全通。全量 173 文件 2225 测试绿 + typecheck + eslint + build:cli/server/gui + cargo check 绿。**记录在案**（另行立项）：god file 拆分、原子写 helper 迁移、zhishi.ts 主体单测、双终端栈合并评估、SSE 对账专项（G-13/G-14/G-21 等漏面）。

> 不做（维持）：编译发版（1.4.0 发版版做）、大规模重构（god file 拆分/引擎单例解耦——审计记录，重构另行立项）、/bg 转后台（单独立版）、新功能。
> 验收：全量测试 + 实机走查。

---

## 1.3.9 —— TUI 退役执行（已完成）

执行依据：`docs/design/1.3.4-tui-retirement.md`（评估报告，用户已拍板退役时点=1.3.9）。GUI 三块核心（会话+决策+历史）与全部补缺（1.3.5-1.3.8）已齐，交互式 TUI 停运条件成立。**口径：退役交互式 TUI（渲染层+app 装配），`zhishi` CLI 子命令与 `zhishi term` 链路（Rust panel_api）独立存活，勿误删**。

- [x] **摘除 src/cli/tui/ 全目录**（产品 ~7.9K 行 + 27 测试文件）：渲染层/event-reducer/gate/editor/keymap/blocks/slash/attach 等；`zhishi.ts` 摘 bare `agent` 分支（`runAgentLoop` import、:3104-3141 分发、TOP_HELP 交互行、--env/--new-env 描述）——`zhishi agent` 子命令保留，无参数改为打印引导 + 非零退出码（防 AI 调用方误判「会话已启动」）。
- [x] **Rust 壳三入口切换**：删 `src-tauri/src/tui_launcher.rs`；`lib.rs` single_instance 回调 → 聚焦主窗口、setup 交互启动块 → 显示主窗口（`sync_cli_resources` 镜像逻辑保留/搬家）、模块声明删除；`tray.rs` `open_session` → `show_main_window`。**三入口同批切换，漏一处=桌面入口失活**（报告最高风险）。
- [x] **服务端注释措辞**：index.ts / admin-api.ts 的「TUI」注释改「客户端/GUI」（零行为改动，SSE 契约全共享）。
- [x] **文档/资产改写**：README.md（TUI 口径 → GUI 主界面 + 截图替换）、user-guide.md §5「TUI 操作大全」改写为 GUI 操作、tui_tech_spec.md / tui-rebuild-plan.md 标注「已退役，历史归档」、bundled-skills/zhishi-cli/SKILL.md:269 更新、package.json description 更新。
- [x] **验证**：全量测试（删 TUI 测试后基线下降属预期）+ typecheck + eslint + build:cli/server/gui + `cargo check`；实机走查：三入口（点图标/托盘/二次实例 → GUI 窗口聚焦）、`zhishi term open/write/read/close` 回归、bare `zhishi agent` 行为、GUI 重连 SSE。

> 实际落地（2026-08-26）：`src/cli/tui/` 全目录删除（测试基线 196→171 文件、2524→2204 属预期——TUI 25 测试文件随目录走）；`zhishi.ts` bare `agent` 分支改「打印引导 + exitCode=1」，TOP_HELP 示例改 agent list，`agent` 子命令（list/show/enable/disable/set）原样保留。Rust：`tui_launcher.rs` 瘦身改名 `cli_launcher.rs`（保留 `sync_cli_resources` + zhishi.cmd 生成式烘焙，删 `spawn_open_tui/open_tui_session/默认工作区/终端拉起` 全套）；`lib.rs` 三处（模块声明、single_instance 回调 → `tray::show_main_window`、setup 交互启动块）；`tray.rs` `open_session` → `show_main_window`。**实机抓出真 bug**：删 TUI 启动器把「交互启动拉起全局 sidecar」的隐藏职责也删了——GUI 的 `get_sidecar_port` 只读端口文件不拉起，环境列表永不加载；修复：交互启动恢复 `start_global_sidecar`（spawn_blocking 内，reqwest::blocking 纪律）+ 显示窗口（--minimized 三件都不做）。注释措辞：server 8 处「TUI」→「客户端/GUI」；zhishi-cli SKILL.md「进环境干活」条；package.json description。文档：README 全面改写（GUI 控制面/架构图/模块表/快速开始/验证状态/文档表）+ user-guide §1-5 改写（GUI 操作+快捷键+读屏幕，CLI 命令大全保留）+ tui_tech_spec/tui-rebuild-plan 顶部加退役归档横幅。全量 171 文件 2204 测试绿 + typecheck + eslint + build:cli/server/gui + cargo check 绿；实机走查通过（用户确认：三入口聚焦 GUI、无 TUI 拉起日志、环境列表正常、bare agent 引导）。

> 不做（维持）：编译发版（GUI 完成前——打包冒烟发版版做）、B 形态引擎并行（已砍）、/bg 转后台（单独立版）。
> 验收：全量测试 + 实机走查。

---

## 1.3.8 —— 环境/配方深入 + BUG 普查 + 环境多配方（已完成）

用户定调（2026-08-26）：深入环境、配方的功能实现与 GUI 调用实现，寻找 BUG，环境多配方。1.3.7 把环境业务逻辑收干净后，本版把环境与配方两个对象的功能面做深。**讨论收敛 + 用户拍板（2026-08-26）：范围收窄——配方管理不做 GUI 化（配方是开发资产）、环境行不加详情抽屉/操作面板（违背信息不堆砌）**。

- [x] **停止（down）入口 + 三态判定统一**：侧栏运行中环境加停止（确认模态，VM 关机/容器停是有损操作）；运行中/已停止/本机已有三态判定收口成一个纯函数（ps/discover/registry 三源合一）。
- [x] **环境/配方 BUG 普查**：up/down/ps/discover/snapshot/rollback/exec/rm/adopt/build 的边界 + GUI 接线，实机驱动 + 代码审查，产出 bug 台账逐条定性修复（方法论同 1.2.8 TUI 普查）。
- [x] **环境多配方**：`recipeIds?: string[]` 关联侧——绑定=展示/构建来源，**不进域裁决**（能力集合=推导唯一真相源，1.3.7 场景 3 口径）；环境详情可管理配方绑定（加/减）；存量零迁移（recipeId 单值自动等价单元素集合）。组合构建另行评估，不做。
- [x] **配方透明化两件（轻）**：向导里 VM/docker 生命周期差异显性化（一次性 vs 持久可回滚）；配方方法教学（SKILL.md 打法 workflowSummary）默认折叠可见。

> 实际落地（2026-08-26）：①停止入口——侧栏运行中行 ⏹（ssh 行不出，B12 联动）+ 确认模态（VM 关机/容器停止并移除警示）+ `environment/down`；三态判定收口 `resolveEnvState`（ps/discover/registry 三源 → running/stopped/unregistered + startable/registeredAs，groupSidebar/向导/准入闸同源）。②BUG 普查台账 15 条（6 真 bug + 9 低危），修复 8 条：**B1** docker 双身份（ps 短 id ↔ 条目容器名归一回联 + GUI psRowMatchesEntry）；**B2** hyperv/vbox 已登记条目 rm 承诺与行为相反（vmx 解析不出回落实体删除）；**B3+B12** ps 手动探测读 host+port（ssh 永远已停止修复）+ ssh 停止入口隐藏/服务端明确报错；**B4/B5** hyperv ps 加 Running 过滤与 discover 全量枚举拆双函数（vmware 全量枚举无 API 保留运行中口径注明）；**B6** docker up 按 label 幂等；**B7** ps 双行去重；**B15** 删 SshModal/submitSsh 死代码。留台账：B8-B11（select 校验/rm 清 selection/add 探测前置/legacy remove 分叉）下版本清；B13/B14 业务特性文档化。③环境多配方——`EnvironmentEntry.recipeIds[]`（含主配方、主配方不可减）+ registry 校验 + `environment/bind-recipes` 端点（整体替换、主配方恒在、best-effort 重推能力）+ up 回写初始化 `[recipe.id]` + 能力清单段绑定集合工具并集 + GUI 环境详情模态（ℹ 入口：定位锚/地址/私钥引用/能力/漂移 + 绑定 chips 加减、主配方 ⓟ）+ env-recipes 纯函数层。④配方透明化——向导生命周期说明（一次性容器 vs 持久 VM）+ workflowSummary 折叠展开（端点本就透传，server 零改动）。走查追加：侧栏视觉重构（环境名主位满宽、能力徽章短形态最多 2 域 +N、行操作收进 ⋯ 下拉菜单带文字标签——不再依赖悬停提示）。新增单测 42（server 27 + gui 15）；全量 196 文件 2524 测试绿 + typecheck + eslint + build:server/gui 绿；实机走查通过（用户确认）。

> 不做（收敛后）：配方页签/详情页/编辑（配方是开发资产，管理走 CLI）、环境详情抽屉/行级操作面板（违背信息不堆砌）、组合构建、用户改配方（另行立项）、编译发版（GUI 完成前）、TUI 退役执行（1.3.9）、/bg 转后台（单独立版）。
> 验收：全量测试 + 实机走查。

---

## 1.3.7 —— 环境业务逻辑：讨论 + 优化（已完成）

用户定调（2026-08-26）：环境与环境创建的业务逻辑现在很乱，本版先讨论后迭代。三个场景 + 调研结论：**用户拍板（2026-08-26）：三场景全做，场景 3 选 B 方案（纯系统推导，域不进用户界面），顺序 2→1→3，实现完成后直接推送，无需中途确认**。口径修正：「自动切换环境」改为「自动切换域（注入面）」，执行宿主始终人选定不切。

**现状证据（2026-08-26 调研，代码级）**：
- 环境→配方→域是**单向单线**：`EnvironmentEntry.recipeId` 单字段（config-types.ts:1198）→ 配方（recipes.ts）→ domain.json 反查首命中 → 域是**单值**注入面（system-prompt-security.ts:451-478）。**无多能力环境机制**。
- 「自动切换环境」**从未存在**——历史决策里自动切换的只有**域**（1.2.7 `resolveSessionDomain`：配方默认 + 内容信号动态修正，20 条消息防翻转窗口；只改 skills/capabilities/subagents/研究记忆注入面）。env_exec 的执行宿主由 `environment/select` 绑定，切域**不换**执行环境。
- vm 条目**双 id 模型并存**：vmware「模板即环境」（id=recipe.id）vs hyperv/vbox「实例即环境」（id=实例名），down 靠 id 后缀启发式路由——同一 kind 两套语义。
- 建环境入口**七路径无统一向导**：docker 配方 up / VM 配方 up / VM adopt / VM build（仅 CLI）/ 本机发现登记 / ssh 手动 / 通用 add；GUI/TUI/CLI 三端能力面不一致（build 与 up --vm-base 在 GUI 无入口；ssh 表单丢 port/name/osFamily/recipeId 字段——手动 ssh 条目永无配方绑定，域只能靠信号猜）。
- 「recipeId 回落同名配方」规则三处复制；「运行中」判定四引擎拼装无统一状态机；发现→登记映射两端自拼不一致。

- [x] **讨论一：环境归属模型**——用户场景「我已有 VM 系统，它属于哪个环境？」：现状 VM 机器=环境条目 1:1（vmware/hyperv 两套语义）。议题：是否引入「机器（machine）↔ 环境（environment）分离」或至少统一 vm 条目语义；已有 VM 的归位路径（discover/adopt/register）要不要收敛成一个「接入已有环境」统一流程。
- [x] **讨论二：新建向导分步化**——用户场景「新建环境应该一步一步往下选择」：七路径收敛为「选来源类型 → 分步参数 → 确认 → 构建/接入 → 完成」的 GUI 向导（docker 配方 / VM 配方 / 接入已有 VM / 本机发现 / SSH 手动五类型），环境多时不乱。同时补 ssh 表单缺的字段（port/name/osFamily/recipeId）。
- [x] **讨论三：多能力环境**——用户场景「一个环境需要承载多个能力，现在不允许」：数据模型 `recipeId` 单值 → 环境可声明多配方/多域（如 `recipeIds[]` 或 `domains[]`，含主域/默认域）；与 1.2.7 域判定衔接（域信号在环境声明的能力集合内切换，集合外强信号才提请）；「自动切换环境」口径澄清为「自动切换域（注入面），执行宿主不自动切」。

> 实际落地（2026-08-26）：**场景 2（GUI 新建向导）**——四步向导（选来源 docker 配方/VM 配方/本机已有/手动 SSH → 按类型收参全默认可跳 → 确认页展基底/配方/工具清单/域绑定 → 执行复用 BootModal 轮询），SSH 补 port/name/osFamily/recipeId（recipeId 让手动 ssh 也能绑域），model/env-wizard.ts 纯状态机 21 例。**场景 1（vm 语义统一+迁移）**——vm 条目统一「实例即环境」（id=vmName，vmx 降级纯定位；vmware「模板即环境」废除，up 回写实例条目）；id→vmx 解析收敛为 `resolveVmxForEntry`（条目 vmx 优先 → vmTemplates 探测回落），删「id 以 .vmx 结尾」启发式路由；存量迁移 `vm-entry-migration.ts`（锁内重读重算 + tmp+rename + .bak + 幂等，同步迁移 env-sessions/selection 引用）；GUI 接入 payload 收敛（buildRegisterPayload 一处，vm id=vmName+ID_PATTERN 净化）+ adopt 入口改到向导 VM 步骤次级按钮（模板养成与环境接入分开）。**场景 3（多能力环境，B 方案纯推导）**——capability-derive.ts：工具→配方→域反推表（67 个 bundled 工具）+ 批量探测（复用 buildToolCheckScript 一次 exec，绑定域恒在集合不需探测证据）+ `EnvironmentEntry.capabilityDomains/capabilityDerivedAt` additive 落盘（up/add/capability-refresh/domain-check 四处计算，探测失败不写字段不误判空集合）；域推导链收窄：基线=capabilityDomains[0] ?? 旧链，信号裁决只统计集合∪基线内域（集合外强信号不切，阈值不变，存量零迁移行为逐字节不变）；能力清单段注入推导集合+工具并集+漂移标注；GUI 侧栏能力徽章+⟳刷新按钮+向导确认页推导集合行。实机抓出：旧 submitSsh 的 `user@host` id 过不了 registry 校验（向导净化规避）。新增单测 45（server 37+gui 8，含场景 1/2 的 21+22）；全量 190 文件 2438 测试绿 + typecheck + eslint + build:server/build:gui 绿。**活体验证（curl 直连 sidecar）**：启动迁移日志「vm-entry migration done」、`environment/list` 新字段在线、`environment/capability-refresh` 对 pwn-vm 真探测回写 `["binary","ai-security","pentest","whitebox"]`（按现场工具推导）并持久化。

> 实机走查驱动追加（2026-08-26，用户验收通过）：**环境删除补齐**——服务端 rm 扩 ssh/docker 摘登记（docker 容器在跑拒绝，探测失败放行；既有 vm/hyperv/vbox 语义不动）+ GUI 删除入口按驱动分级文案（ssh/docker/vmware 轻确认摘登记；hyperv/vbox 红警示+输名确认永久删除；运行中拦截先停止）。**本机发现去重**——matchRegisteredEnv 按 vmx 归一化/vmName/container/id 匹配，已登记条目标「已登记为 X」徽章禁重登，向导步骤同步禁选。**登记补连通信息**——VM 条目登记补 address/user/keyPath（address 必填，exec 通道前提），registry 校验原已支持纯接线。**删除/启动按钮图标化**（🗑/▶）。**实机抓出 rm 的 .vmx 守卫误伤**：id 以 .vmx 结尾的已登记条目（旧发现登记流形态）被「.vmx 直传拒绝」误伤——守卫改到登记条目查询之后（回归测试锁定）。全量 192 文件 2465 测试绿 + typecheck + eslint + 双构建绿；实机验收通过（用户确认）。

> 不做（维持）：编译发版（GUI 完成前）、TUI 退役执行（1.3.9）、/bg 转后台（单独立版）。
> 验收：全量测试 + 实机走查（讨论结论落地后）。

---

## 1.3.6 —— 实机反馈修复（已完成）

1.3.5 走查后的用户反馈六条（2026-08-25），本版逐条修：

- [x] **①输入框点击热区**：输入框只有一半能点击——InputArea 点击区域被相邻元素/透明层覆盖，修复为整行可聚焦。
- [x] **②历史会话从侧边栏移除**：侧栏底部「▤ 历史会话」入口移除（工具栏「▤ 历史」保留为唯一入口）。
- [x] **③MCP 置灰占位**：MCP 设计未定——设置页 MCP 页签保留位置但**置灰不可点击**，页签内容改「设计待定」占位（代码保留待后续启用）。
- [x] **④情报更新修复 + 模式说明**：a) 修「数据会丢失」——追踪 IntelTab 更新链路与 `intel/config-update`（1.3.2）的读改写，定位丢数据根因并修（服务端或 GUI 侧以证据为准）；b) `minimal/window/full` 三个模式名换成中文标签 + 说明文案（语义以服务端实现为准：window=时间窗口裁剪；minimal/full 的注入差异读实现后写准确文案）。
- [x] **⑤skills/expert 导入改文件选择**：导入不再手输路径——引入 tauri-plugin-dialog（src-tauri 首次 GUI 期改动：Cargo.toml + lib.rs 注册 + capabilities 权限 + src/gui 的 @tauri-apps/plugin-dialog）；skills 导入选**目录**（透传 import-folder）、expert 导入选**文件**（读内容解析后走既有 expert/add 链路）；浏览器无 Tauri 环境降级为 HTML 文件选择（webview 走查不受影响）。
- [x] **⑥模型选择只显示已配置**：状态栏模型切换器过滤未配 key 的 provider 模型（与 1.2.9 运行链路同口径——显示=可运行）。

> 实际落地（2026-08-25）：①输入框根因是**几何错位非遮挡**——48px 盒子 textarea 只占底部 24px，上半部死区；修：input-box 整行 onClick 聚焦 + cursor:text。②EnvSidebar 底部入口删（工具栏保留）。③NAV mcp 项 disabled 置灰（.disabled 样式 no-op 点击）+ McpTab 换 StateHint「设计待定」占位；model/mcp.ts 与测试原样保留。④**丢数据真根因在同步链不在 PATCH**：window 模式更新末尾 `pruneByWindow` 无条件删窗口外存量 CVE，且水位机制导致切回 minimal/full 只增量同步、裁掉数据永久不可恢复——修：`pruneWindow` 仅当持久化配置已提交 window 才裁剪（一次性档位覆盖只过滤不删）+ sync 单测锁定；GUI mode 初始值 'window'→'minimal'（服务端缺省）+ payload 构造抽纯函数（8 例含 falsy 不丢）；三模式中文标签按实现如实写——精简/全量当前行为一致（sync 层未做最小化存储）、时间窗口=窗口内过滤+提交后裁剪存量（含警示文案）。⑤tauri-plugin-dialog 2（Cargo.toml+lib.rs+capabilities），skills 选目录回填路径、expert 走文件输入+FileReader（fs 插件未在范围，dialog 只回路径），浏览器回落 webkitdirectory/input。⑥model/list 的 hasApiKey 直接消费（1.2.9 服务端已算好），当前生效模型保留显示。**实机走查抓出真 bug**：capabilities/default.json 的 `"windows": []`（无窗口时代遗留）导致 webview 全部 IPC 被拒、dialog 无反应——改 `["main"]`（GUI 首个 IPC 依赖，此前纯 HTTP 从未暴露）。新增 GUI 单测 18（intel-config 8/model-picker 7/tauri-env 3）+ server 2；全量 186 文件 2349 测试绿 + typecheck + eslint + build:gui + cargo check 绿；实机走查通过（用户确认）。

> 不做（维持）：编译发版（GUI 完成前）、TUI 退役执行（1.3.9）、/bg 转后台（单独立版）。
> 验收：全量测试 + 实机走查。

---

## 1.3.5 —— GUI 补 4 项 + TUI 瘦身（已完成）

1.3.4 退役评估的去留清单拍板执行（2026-08-25 用户拍板）：**GUI 补 4 项 + TUI 砍 8 项瘦身**（TUI 退役执行留 1.3.9）。

- [x] **GUI 补 ①输入历史落盘 + 模糊评分**（轻）：移植 TUI `history.ts` 的子序列评分纯函数；GUI 输入历史按环境落盘（localStorage，per-env 键）→ 重启不丢；Ctrl+R/↑↓ 历史 overlay 换模糊评分（现为 includes）。
- [x] **GUI 补 ②`/export sanitize`**（轻）：export 斜杠路由支持 `sanitize` 参数（对齐 TUI `slash/report.ts:22-53` 语义，透传 `report/export` payload）。
- [x] **GUI 补 ③设置页 MCP 管理**（中）：设置页加 MCP 页签（`mcp/list` + 状态 + `enable|disable` + 热重载端点接线；卡片逻辑可移植 `src/cli/tui/v2/model.ts:159-239`）。
- [x] **GUI 补 ④本机发现「选中即注册」**（轻）：侧栏「本机已有」未注册行加「登记」动作（`environment/add` → 入侧栏 + 可切换）。
- [x] **TUI 瘦身（砍 7 项实删）**：①`/attach` 宿主终端挂起（slash 命令 + attach.ts + entry.ts 挂起/恢复接线——GUI AttachView 已更强）；②`/env` 重进正门（侧栏替代）；③`/quit`（Ctrl+C/SIGINT 仍在）；④`--env`/`--new-env` flag 直通（zhishi.ts 分支，改打印引导）；⑤状态栏 token 计数段；⑥Esc 草稿恢复槽；⑦Ctrl+L 帮助面板。**bracketed paste/kitty 协议解析保留到 1.3.9**（报告 §3.2 原文即「随渲染层整体退役」口径——是输入正确性依赖，非功能面，1.3.5 不碰）。TUI 相关单测同步更新，行为变化记录在案。

> 实际落地（2026-08-25）：GUI 补四项——①输入历史 per-env localStorage 落盘（`zhishi.gui.inputHistory.<envKey>`，读写异常静默同 theme 纪律）+ TUI history.ts 子序列评分逐字移植（model/input-history.ts，20 例）；②/export sanitize（slash-routes optional-name + payload 透传，服务端语义核实：sanitize===true 生效、响应 degraded 实为 string[] 修正 api 类型，2 例）；③设置页 MCP 页签（mcp/list+list-status+enable|disable+reload 四端点接线，composeMcpRows 移植 TUI 合成语义，toggle 后补 reload——服务端 toggle 只写盘不重载桥，10 例）；④本机发现登记（docker/vmware/hyperv/vbox 载荷构造，运行中才自动切换——停着条目只入侧栏防死线，5 例）。TUI 瘦身——/attach（attach.ts+slash/attach.ts+entry 挂起恢复接线全删）、/env（连带 gate reentry 死代码清理）、/quit（退出=正门 Esc/空闲 Ctrl+C/SIGINT，hint 与欢迎卡更新「Ctrl+C 退出」）、--env/--new-env（残留打印引导）、token 段、Esc 草稿槽、Ctrl+L 帮助面板（/help 改列命令）；21 文件净 -834/+82、删 4 文件、测试 -15（381 绿，含 app 级字节链路锁定退出路径）。全量 183 文件 2329 测试绿 + typecheck + eslint 零错 + build:gui/build:cli 绿；GUI 实机走查通过（用户确认）；TUI 活体未跑（用户拍板：381 单测覆盖足够，砍项纯删除无新逻辑）。

> 不做（维持）：编译发版（GUI 完成前）、TUI 新功能（冻结——本版只删不加）、B 形态引擎并行（用户已砍）、/bg 转后台（单独立版）、TUI 退役执行（1.3.9）。
> 验收：全量测试 + 实机走查（GUI 补项走查 + TUI 活体确认瘦身后可用）。

---

## 1.3.4 —— 打磨 + TUI 退役评估（已完成）

对齐 master 立项时的五版路线表：**1.3.4 = 打磨（侧栏、主题、体验细节）+ TUI 退役评估（覆盖核心场景后）**。实际节奏已压缩——主题/侧栏多线提前在 1.3.2/1.3.3 做掉，故本版打磨只收剩余项；GUI 三块核心（会话+决策+历史）已齐，TUI 退役评估条件成立。**用户拍板：开始 1.3.4**——评估出清单与方案；**后续版本拍板（2026-08-25）：补 GUI 4 项 → 1.3.5；砍 8 项 → 1.3.5；TUI 退役执行 → 1.3.9**。

- [x] **TUI 退役评估**（主线）：①覆盖度盘点——TUI 能力清单 vs GUI 逐条对照（会话/gate/环境/steering/越界问询/决策/tasks/设置/历史/attach/队列/中断/导出）；②缺口清单——GUI 未覆盖项逐条定去留（补进 GUI 或砍）；③退役方案——范围（交互式 TUI 停运、`zhishi` CLI 命令保留）、执行时点、CI/打包/文档/README 影响清单。产出：`docs/design/1.3.4-tui-retirement.md` 评估报告。
- [x] **打磨：体验细节剩余项**：①主题切换时 xterm 终端色不热更新（1.3.3 记录）；②历史面板加载态/空态（无会话时）与载回续跑 busy 冲突提示；③空态/加载态/错误态在历史面板/attach/设置页的统一口径；④@ 补全大目录性能（缓存失效/输入防抖）。

> 实际落地（2026-08-25）：评估报告 273 行全证据——15 类能力拆 37 项对照：已覆盖 20（GUI 超集 5）、口径差异 8、未覆盖 8（4 功能缺口 + 4 终端形态专属）；去留清单（补 GUI 4：输入历史落盘+模糊评分 轻 / export sanitize 轻 / 设置页 MCP 管理 中 / 本机发现选中即注册 轻可选；砍 8：宿主终端挂起、--env 直通、token 计数、Esc 草稿槽、bracketed paste/kitty、/env、/quit、Ctrl+L 帮助面板）；退役方案含 18 条影响清单与 7 项风险（最大风险：发行版三入口「点图标/托盘/二次实例 → 弹 TUI 终端」须与退役同批切 GUI 窗口聚焦）；论证 `zhishi` CLI 子命令与 `zhishi term` 链路（panel_api）与 TUI 渲染层零耦合、独立存活。打磨四项：xterm 主题热更新（theme 订阅重染 + 修首挂载读旧变量真 bug——applyThemeClass 模块级先跑）+ HistoryPanel 三态（error/loading/empty，修「载入失败伪装暂无会话」死 bug + 刷新可达）+ 载回续跑 busy 前置闸（Esc 链口径）+ StateHint 统一状态组件（HistoryPanel/AttachView/SettingsPage 五处空态）+ @ 补全 200ms 防抖与目录缓存按环境失效（代次语义保持）。新增 4 单测；全量 183 文件 2307 测试绿 + typecheck + eslint + build:gui 绿。GUI 打磨实机走查由用户确认（无异常报告）。

> 后续版本拍板（2026-08-25）：**1.3.5 = GUI 补 4 项 + TUI 砍 8 项瘦身**；**1.3.9 = TUI 退役执行**（含三入口切换/打包/文档/README 改写）。
> 不做（维持）：编译发版（GUI 完成前，发版版含打包收口 + pty-runtime 接入 + WS upgrade 转发验证）、TUI 新功能（冻结）、B 形态引擎并行（用户已砍）、/bg 转后台（单独立版）。
> 验收：全量测试 + 实机走查。

---

## 1.3.3 —— 立项：历史面板 + 会话管理进阶（已完成）

GUI 主线收尾段：1.3.2 决策面板落定后，GUI 愿景核心块只剩「历史」一块未做——**会话 + 决策 + 历史**齐了，GUI 才算覆盖核心场景（届时可议 TUI 退役 + 编译发版）。**用户拍板：根据 roadmap 全量推进**——历史面板（主线）+ 侧栏多线进阶 + @ 补全扩展 + attach 交互式 pty；/bg 转后台单独立版。

- [x] **历史面板**（核心，本版主线候选）：会话清单（按环境/时间分组）→ 点开只读回看完整 transcript（复用 chat:stream 的 cold-history replay 基建，不抢活跃流的线）→ 从历史载回旧会话续跑（rewind/fork 端点已有，接真）。目标：研究员的「翻旧账」入口——poc/结论/决策块都在里面可检索、可续、可回溯。
- [x] **侧栏多线进阶（会话管理）**：1.3.2 A 形态只有切换没有管理——重命名/置顶/归档/删除会话。轻，UI 为主。
- [x] **attach 交互式 pty**：1.3.2 遗留——attach 页现为 environment/exec 一次性执行；升级真终端需服务端补 pty 端点（TUI 的 term 通道在 Rust panel_api 且只服务 zhishi term，成本中）。
- [x] **@ 补全扩展**：@ 提及补全（文件/子代理/工具/环境）。轻。
- [ ] **/bg 转后台**：1.3.2 留后续——turn 生命周期脱离（busy/queue/steering 三线重组），服务端大缺口，重，**单独立版，不塞本版**。

> 实际落地（2026-08-25）：历史面板全链路——GET /sessions 补 envKey（env-sessions 分线映射反查，additive）+ PATCH 补 pinned/archived（只持久化 true、不 bump lastActiveAt）+ 新增 wire 格式回看端点（`/api/loop-session/messages?format=wire`，2000 条护栏，决策块 kind:'decision' 全字段还原，纯函数 buildLoopWireMessages 与 chat-engine 委托同口径）；GUI HistoryPanel（分组/搜索/置顶优先/归档折叠组 + 只读查看器走现有 reducer replay 不扰活跃流 + 「载回续跑」POST /sessions/switch 接真）+ 会话管理动作（重命名/置顶/归档/删除二次确认，server 先行成功才更新本地——沿现有 store 惯例）。@ 补全四源分节（环境/文件/子代理/工具；`@dir/` 触发 workspace/files 目录补全，depth 上限 6、条目 1000、symlink 不跟随、agentDir 校验）。attach 真终端——服务端 WS `/api/admin/environment/term?env=`（ws + @lydell/node-pty napi prebuilds，惰性加载 + pty-runtime 回落、esbuild external node-pty/bufferutil/utf-8-validate、ws 本体 bundle）+ `docker exec -it`/`ssh -tt` 分派（bash 回退链/windows cmd；guest 断网 VM 明确拒绝无 TTY）+ 生命周期（同 env 抢占 4001+旧 pty 即杀、WS close 回收、resize 护栏）；GUI xterm.js 终端模式 + 一次性执行双模式保留。**实机走查抓出真 bug**：buildPtySshArgv/buildPtyDockerExecArgv 沿单次执行路径「argv 首元素=程序名」惯例，与 node-pty spawn(file,args) 契约冲突 → 实际跑成 `ssh ssh -tt` → ssh 解析主机名失败 exit 255；已修（args 不含程序名）+ 单测契约锁定。新增 72 单测（服务端 38 + GUI 34）；全量 183 文件 2303 测试绿 + typecheck + eslint 零错 + build:gui/build:server 绿；实机走查通过（用户确认，attach 终端在 pwn-vm ssh 通道活体）。已知取舍：Tauri 生产路径的 WS upgrade 转发未验证（GUI 完成前不编译，发版前验；不通则终端模式降级一次性执行）；wire 无 thinking 段（与 live replay 同源取舍）；node-pty 打包侧 pty-runtime 未接（发版前接）。

> 后置里程碑（不在本版）：GUI 覆盖会话+决策+历史后，议 TUI 退役 + 编译发版。
> 不做（维持）：编译发版（GUI 完成前）、TUI 新功能（冻结）、B 形态引擎并行（用户已砍）。
> 验收：全量测试 + 实机走查。

---

## 1.3.2 —— 决策面板 + 服务端缺口收口（已完成）

GUI 会话视图的地基已齐（1.3.0 骨架/1.3.1 全池）。**用户拍板：按 roadmap 全量推进**——决策面板四件 + 服务端缺口五条 + 打磨候选三件（侧栏多线/主题/attach 接真；/bg 转后台为服务端大缺口，roadmap 标注留后续）。

- [x] **决策面板**（GUI 愿景的核心块，原 1.3.3 内容提前）：①分歧提请——模型在两个方向选不出来时主动提请人决策（服务端半：教模型何时提请 + 提请前先查 expert_search，有基准不问人）；②决策卡带**专家依据区**（expert_search 命中亮出 title/criteria + E#N，未命中标注「库中无基准」）；③输入为主通道（a/b 快捷键为辅）；④拍过的板落成会话里的**决策块**（可追溯 + promote 入口）。
- [x] **服务端缺口收口**（1.3.1 记录在案的 5 条）：①boundary-ask payload 补工具名/说明/选项字段（设计稿 §6.6 契约）+ respond 落盘 note；②环境锚恢复直接进 chat:init（免 environment/current 绕行）；③intel 配置部分更新端点；④skill import 路由可达性；⑤task/list 结论字段。
- [x] **打磨候选**（可选）：侧栏多线切换（一屏多线 A 形态）、主题（深浅色切换）、attach 页接真（environment/exec 一次性执行）。
- [ ] /bg 转后台：服务端大缺口，留后续。

> 实际落地（2026-08-25）：决策面板全链路——服务端 `request_decision` loop 工具（提请前先查 expert_search 出依据区：命中=摘要行+E#N 引用、未命中/库不可用统一标注「库中无基准」；pending 内存表无超时重启即失效）+ `chat:decision-request` 广播 + `POST /chat/decision/respond`（unknown 404/resolved 409 幂等）+ 决定经 steering/直发通道注入回 loop（B3/B5/B6 线语义全守；跨线走 invokePiSession headless 注入）+ 决策块 wire `kind:'decision'`（additive，jsonl marker 持久化，replay 可还原）+ 内核 prompt 决策点教学段（分歧/无把握且库无基准才提请，先查 expert_search 命中可验证不问人）。GUI：琥珀决策卡（专家依据区 E#N 徽章/库中无基准特殊样式 + 输入主通道 + a/b 键 + Esc 收起待答 chip 重开 + 重连去重重放）+ 决策块渲染 + 悬停「入专家库」promote（expert/add 预填，domain/kind/reviewer 由用户补）。缺口五条：①boundary-ask 补 toolName/toolDescription/options + respond note 落盘 transcript（未绑定会话不造孤儿 jsonl）；②环境锚进 chat:init（GUI 免 environment/current 绕行，旧路径兜底保留）；③intel/config-update 部分更新（锁内读改写回写 config，非法值拒绝）；④skill import 可达性验证（同主 handler 链 + ACAO 放行，GUI 已在用——仅修过期注释）；⑤task/list conclusion（内存表，cron 双通道登记，重启失效但全文仍在 transcript）。新增 58 单测（服务端 32 + GUI 38）；全量 176 文件 2232 测试绿 + typecheck + eslint 零错 + build:gui 绿；实机走查通过（用户确认：主题/侧栏多线/attach/情报部分更新/决策面板活体全过）。已知取舍：attach 交互式 pty 需服务端补端点（留后续）；promote 用 expert/add（决策块无 sourceEventId 锚点，promoted 端点不可用）。

> 不做（维持）：编译发版（GUI 完成前）、TUI 退役（GUI 覆盖核心场景后）。
> 验收：全量测试 + 实机走查。

---

## 1.3.1 —— GUI 会话视图迭代（已完成）

1.3.0 已提前完成骨架 + 会话 MVP（路线压缩：原 1.3.1 骨架内容并入 1.3.0）。本版 = 会话视图的**迭代完善**：补齐 MVP 明确留下的占位、修实机缺陷、把「能用」推到「好用」。**用户拍板：按主 roadmap 全池推进，不再逐项评估**。

实施范围（全池）：
- [x] **环境准入闸**（实机缺陷，用户原则性要求）：已停止环境不可进入——侧栏点已停止环境拦截 + 提示先启动（启动按钮接 docker/VM up）；host 会话（未锚定）与锚定会话区分显性化。
- [x] **boundary-ask 模态**：越界问询（MVP 未消费 chat:boundary-ask）——GUI 原生模态，y/n + 自然语言应答。
- [x] **子代理/后台事件消费**：bg-started/finished、subagent-* 事件 → 状态栏段 + 回报卡；/tasks 面板（列表/详情/transcript）。
- [x] **/ 命令组补齐**：snapshot/rollback/extract/rewind/fork/queue/tasks/export 从占位 toast 接真接口。
- [x] **新建环境向导接真**：boot 进度从 mock 改 environment/build 真接口；attach 页接真。
- [x] **设置页**（v19 已画）：模型/skills/intel/专家知识/研究记录——1.3.0 未做，本版或后续。
- [x] **状态栏信息**：队列深度、上下文百分比、后台任务段（MVP 只留了 env/phase/模型）。

> 实际落地（2026-08-25）：七项全池交付——①环境准入闸（已停止拦截+启动按钮 environment/up+host 显性化）；②boundary-ask 模态（kind 文案本地映射+objects 清单+y/n+自然语言应答+Esc 入链）；③子代理/后台事件消费+/tasks 面板（三源合一+transcript）；④/ 命令组接真（snapshot/rollback/extract/rewind/fork/queue/tasks/export 逐条核实 zhishi.ts）；⑤新建向导接真（environment/up+ps 轮询阶段）；⑥设置页五签接真（模型/skills/情报/专家知识含导入审定/研究记录）；⑦状态栏信息。实机走查通过（用户确认）。走查修复：selectTaskRows 稳定引用（getSnapshot 契约，无限渲染黑屏）+ ErrorBoundary 上屏兜底转正式。新增 57 单测；全量 169 文件 2165 测试绿 + tsc + eslint + build:gui 绿。服务端缺口清单（5 条，记录在案未改 server）：boundary-ask payload 无工具名/说明字段、环境锚恢复需绕行 environment/current、intel 配置无部分更新端点、skill import 路由标注 Tauri-only 未验、task/list 无结论字段。

> 不做（维持）：决策面板（后续版本，用户拍板延后）、主题、侧栏多线管理进阶、编译发版（GUI 完成前）。
> 验收：全量测试 + 实机走查。

---

## 1.3.0 —— GUI 会话视图 MVP（已完成）

方向重大调整（用户拍板 2026-08-24）：**TUI 渲染层止损，转 GUI**。顺序：**GUI 先做 MVP → 迭代 → 覆盖核心场景后退役 TUI**。原型已定稿（`docs/spec/gui-prototype-v19.html`，全功能交互版，开发参照），用户拍板**直接开始开发**——实现须按我们自己的理解修正原型缺口。

**技术栈定稿（用户拍板）**：React 18 + Vite + Tailwind + zustand + @tanstack/react-virtual，纯 TS；前端代码在 `src/gui/`；Vite build 产物进 resources 随包分发（与 CLI 同径）；Tauri 开窗（现壳无窗口）+ webview 直连 sidecar SSE（fetch+ReadableStream，照 `src/cli/tui/client.ts` 契约，不改服务端）。

- [x] **GUI 骨架 + 会话 MVP（本版交付）**：①Tauri 开窗 + sidecar 生命周期联动（端口注入沿用 sidecar.port/ZHISHI_PORT）；②前端脚手架 + SSE 客户端 + 会话流渲染；③环境侧栏（三组：运行中/已停止/本机已有，切换即换流）+ 新建向导骨架 + attach 占位；④块化流（输入=块首、结论聚合亮顶、thought/工具卡折叠、抽屉详情）；⑤输入区（/ @ 补全、Ctrl+R 历史、**steering：运行中输入即纠偏**）；⑥状态栏（env/phase/模型切换）；⑦Esc 链（一次弹一层：overlay→模态→attach→设置，busy 且无面板才中断；drawer 入链）。
- [ ] **TUI 冻结**：不投功能/视觉，只修致命 bug。
- [x] **验收**：全量测试（前端单测 vitest）+ 实机走查（开窗/会话流/发送/纠偏/切环境/模型切换）。打包安装验证不在本版——GUI 完成前不编译（用户拍板），挪到发版前。

> 原型缺口修正清单（开发必须带上）：①steering 输入即纠偏（v19 缺——busy 态 Enter 被吞）；②块容器+结论聚合亮顶（v19 只做了工具卡折叠）；③Esc 链优先级（v19 双处理器叠加）+ drawer 入链；④切环境换流（v19 未体现「每环境独立历史」）。
> 实机发现缺陷（1.3.0 记录，后续修）：环境准入闸——已停止环境不应可进入（当前引擎语义允许选已停环境、env_exec 才失败；GUI 侧栏点已停止环境应拦截并提示先启动，启动按钮接 docker/VM up 接口）；host 会话（未锚定环境）与锚定会话的区分要更显性。
> 明确不做（本版）：决策面板（后续迭代）、设置页（1.3.3，v19 已画，不进 MVP）、侧栏多线管理进阶、主题（1.3.4）、编译发版（GUI 完成前）。
> 后续迭代：决策面板（越界+分歧提请+专家依据）、历史面板、@ 补全扩展、侧栏、主题；GUI 覆盖会话+决策+历史后退役 TUI。
> 技术面：窗口/IPC/sidecar 联动（Rust 侧）、SSE 直连（已验证决策）、块数据语义（前端聚合，后端暂不改）、多环境分层（A 一屏多线=界面层随 GUI 迭代；B 多线真并行=引擎层单独立版）。

---

## 1.2.10 —— zhishi 命令入 PATH + 专家知识导入（已完成）

缘起：用户想在 TUI 中方便地用 zhishi 命令，并指出根子是**安装后 zhishi 不在环境变量里**——PATH 通了，TUI/终端里用 zhishi 都顺势解决；另专家知识「新建」目前只有编辑器往返（edit），需要支持导入 JSON/YAML 现成文件。

- [ ] **安装后 zhishi 入 PATH**：NSIS POSTINSTALL 落 `<数据目录>\bin` 的 CLI 三件套（zhishi/zhishi.cmd/package.json，cmd 烘焙 bundled node 绝对路径——不依赖用户自己装 node）+ 用户 PATH 注册（HKCU Environment + WM_SETTINGCHANGE 广播，去重）；POSTUNINSTALL 移除 PATH 项；launcher 镜像侧同口径（zhishi.cmd 改为生成式烘焙 node 路径，两处产物一致不 churn）。便携/USB 模式不动（不写 PATH）。
- [ ] **`zhishi expert import <file>`**：JSON/YAML 自动识别（js-yaml 已是依赖），单对象/数组批量，逐条 validateEntry + 复用 expert/add 路由（服务端零改动），逐条报错不阻塞（seed 先例），provenance=user、reviewer 取文件字段或 --reviewer 兜底；help + user-guide 写格式。
- [x] **安装后 zhishi 入 PATH**：NSIS POSTINSTALL 落 `<数据目录>\bin` 的 CLI 三件套（zhishi/zhishi.cmd/package.json，cmd 烘焙 bundled node 绝对路径——不依赖用户自己装 node）+ 用户 PATH 注册（HKCU Environment + WM_SETTINGCHANGE 广播，去重）；POSTUNINSTALL 移除 PATH 项；launcher 镜像侧同口径（zhishi.cmd 改为生成式烘焙 node 路径，两处产物一致不 churn）。便携/USB 模式不动（不写 PATH）。
- [x] **`zhishi expert import <file>`**：JSON/YAML 自动识别（js-yaml 已是依赖），单对象/数组批量，逐条 validateEntry + 复用 expert/add 路由（服务端零改动），逐条报错不阻塞（seed 先例），provenance=user、reviewer 取文件字段或 --reviewer 兜底；help + user-guide 写格式。
- [x] **验收**：全量测试 + 实机安装验证（装完开新终端 `zhishi --version` 可用）+ import 活体（yaml/json 各一）。

> 实际落地（2026-08-23）：两项全落。安装侧三个坑实机抓出并修掉：①Tauri NSIS 资源在 Windows 落安装根目录而非 resources\ 子目录（首版 ps1 路径错误静默不执行）；②PowerShell 数组字面量里未加括号的拼接表达式会被拆成多元素（生成的 cmd 路径断行）；③**PS1 含中文注释必须带 UTF-8 BOM**（无 BOM 被 PS5.1 按 GBK 误读，注释行吞掉下一行的 Copy-Item——zhishi.js 不落盘）。终装全链路验证：清场 → 静默安装 → bin 三件套齐 + cmd 烘焙正确 + HKCU PATH 注册 + `zhishi --version` 可跑；卸载脚本 standalone 验证（只删目标条目、旁支保留）。expert import 活体：yaml 批量一好一坏（坏的按缺 reviewer 拒绝）、json 单条入库、search 可查、清理完毕。全量 156 文件 2039 测试绿 + typecheck + eslint 零错。

> 明确不做：TUI 的 expert 面板、其余 CLI 命令的逐个斜杠化、TUI /cli 透传（用户拍板：PATH 通了就不需要）。
> 决策记录（2026-08-23 用户）：TUI /cli 透传不做——zhishi 入 PATH 后，用命令直接开终端敲即可，TUI 内不再加透传通道。
- [ ] **验收**：全量测试 + 实机安装验证（装完开新终端 `zhishi --version` 可用）+ import 活体（yaml/json 各一）。

> 明确不做：TUI 的 expert 面板、其余 CLI 命令的逐个斜杠化。

---

## 1.2.9 —— TUI 的 BUG 检查·续（已完成）

方向延续「做深不做广」。主题：TUI bug 续修——1.2.8 普查之外的实机反馈驱动。用户实机报告四条：①模型供应商面板全部显示「未配 key」，但对话实际可用（kimi key 已配）——显示与真实配置脱节，且用户无法判断当前在用哪个模型；②斜杠命令交互弱——`/model` 之后没有下一步引导，用户不知道能干什么；③Tab 无法补全；④无 ↑/↓ 历史对话快速召回。

- [x] **摸底定性**：四条逐条定位（供应商面板的 key 状态读取链路、/model 命令的交互闭环、Tab 键路由、↑/↓ 历史召回接线），区分真 bug / 没接线 / 设计缺口。
- [x] **按证据修复**：带回归测试。
- [x] **验收**：全量测试 + TUI 活体。

> 实际落地（2026-08-23）：定性——①**真 bug**（双 id 口径：显示链路精确查 `providerApiKeys['kimi']`，运行链路对 kimi 系模糊匹配；用户配的 `moonshot-coding` 能跑但显示未配）；②**设计缺口**（/model 状态卡纯展示无引导）；③④**当前源码实测均正常**（完整字节链路驱动验证通过），实机失败主因是旧包 + 预期差。修复：Q1 kimi 内置条目 key 判定对齐运行链路口径（id 含 kimi/moonshot 且非 openai 协议定义）+ model/list 新增 current 字段（当前使用 provider · model，与 resolveLoopModel 同回落规则）；Q2 状态卡表头显示「当前使用」+ 末尾「下一步」引导行；Q3 Tab 在输入以 / 或 @ 开头时主动唤起补全面板（原 completion 分支是不可达死代码，删除）；Q4 补 app 级字节链路回归测试（↑ 召回/再 ↑ 更老/↓ 返回）。新增 9 测试（admin-model-list 6 + model 卡 2 + app 级 3 中部分计）；全量 155 文件 2017 测试绿 + typecheck + eslint 零错；活体 model/list 核验：kimi 已配 key=True、current={moonshot-coding · k3}、moonshot preset 不误标。

> 明确不做：TUI 新功能、视觉调整。

---

## 1.2.8 —— TUI 的 BUG 检查（已完成）

方向延续「做深不做广」。主题：TUI（v2，~7.6K 行）的 bug 普查——不优化、不重构，只找 bug 修 bug。

- [x] **摸底审查**：事件链路（SSE → event-reducer → 渲染）逐环节过；状态机（busy/队列/steering/中断）边角；渲染层（frame-scheduler/terminal-writer/blocks）错绘漏绘；gate/会话续接/环境切换路径；已知疑点复核。产出：TUI bug 台账（带证据与复现路径）。
- [x] **按证据修复**：确认是 bug 的逐个修（带回归测试）；疑似的先复现再定性。
- [x] **验收**：全量测试 + TUI 活体（真 sidecar 跑交互会话）。

> 实际落地（2026-08-23）：三路普查（事件链路/渲染层/交互状态机）出 34 条台账 → 对照设计文档与各版 roadmap 逐条定性：**24 真 bug、2 业务特性**（L8 回看视口漂移=注释明示取舍、L9 gate Ctrl+C=文档口径一致）、其余低危记录。按族修复 24 项：①事件契约（补 thinking-end→chat:thinking-complete 治思考串台、tool-result 透传 isError 治失败永显成功、queue:added 消费 isInFlight 治队列幻影）；②重连/重进（/env 重进泵叠加、live 块重连去重+reset 全量重绘、服务端重连补发队列快照、rewind 清全量 seenSrvIds）；③attach/崩溃（挂起 stdin 暂停+SIGINT 屏蔽、挂起 resize 清屏守卫、uncaughtException/exit 终端恢复兜底）；④gate（modal 键路由优先、盘点代际锁、gate 模式 ingest 不写屏）；⑤渲染（折行光标 off-by-one+多 chunk 覆写、小终端保尾截断、resize 重夹高度+chrome 重组、CJK 显示格对齐/截断口径统一）；⑥输入（sse-parser 单空格规范、背压 message-chunk 合并不替换、paste 跨 chunk 缓冲、stdin utf8、多行历史 split、多行斜杠守卫）；⑦杂项（steering 双提示、stop 幻影分隔条、状态栏滤 done）。新增 60+ 回归测试；全量 153 文件 2006 测试绿 + typecheck + eslint 零错；m4a/m4b 活体全过（thinking-complete 线上可见、env_exec 上 VM 返回 fuzz 主机名、isError 字段在线）。业务特性 2 条与低危遗留（L6 分帧 CSI、L8/L9 等）记录在案。

> 明确不做：TUI 新功能、交互优化、视觉调整。

---

## 1.2.7 —— 上下文管理与压缩（已完成）

方向延续「做深不做广」。主题：上下文管理——系统提示与会话历史的全生命周期（增长、预算、压缩、存活）。**先摸清现状，再深度探讨**（用户定调）。设计稿：`docs/design/1.2.7-design.md`。拍板：切分按研究阶段；域判定 = 配方默认 + 内容信号动态修正；窗口口径按 preset 声明值（deepseek 1M）；一版全量做完。

- [x] **现状摸底**：系统提示逐段实测（组装开销、token 占比、各段增长曲线）；会话历史增长模型（消息/工具结果怎么膨胀）；压缩机制实测（触发点、存活契约、裁完后的上下文质量）；长会话的真实瓶颈在哪。产出：上下文管理现状报告（带实测数据）。
- [x] **深度探讨对齐**：按现状报告定优化方向。
- [x] **实施 + 验收**。

> 实际落地（2026-08-20）：摸底实证——系统提示 ≈14.4K 字符（skills 段独占 ~11K/77%，全量无域注入）；压缩三缺陷确认（keep 集命中率 ~52% 致第一档空转、usage 锚定使裁后重估失真、存活契约漏中文突破/exit=0 约束事实/fuzz 崩溃信号）；pi agentLoop 无内建溢出重试（isContextOverflow 仅检测工具）。落地四件：①**窗口口径接线**——resolveLoopModel/FromEnv 经 lookupModelContextLength 取注册表真实窗口（deepseek 1M 生效，未知模型才落 200K）；②**实时上下文管理**——新建 context-manager.ts：按研究阶段切分（anchor/侦察/分析/构造/执行/评估，无信号继承上段相位）→ 标注 → 采样锚定（必保 anchor ∪ 当前阶段 ∪ key 段，历史段从最老起逐个 stub 化到达标即停）→ 注意力布局（头 anchor 原文/中矮 stub 索引/尾当前阶段原文，stub 含命中行原文摘录 + 工具名录 + 存档指针）；compaction 重写为段级压缩，裁后重估改纯字符口径（修 usage 锚失真），存活契约扩中文族/exit=0 约束族/fuzz 崩溃族；③**域边界**——resolveSessionDomain 动态修正（最近 20 条消息信号计数，强信号 ≥2 且严格领先才改判，基线≠信号域需 ≥3 且 2 倍），skills 按域注入（通用 skills 保留、清单缺目录容错、无域全量），capabilities 段按域收窄（无域逐字节一致）；④**溢出兜底**——isContextOverflow 命中（stopReason=error）→ thresholdRatio=0 强制压缩重试，每 turn 限 1 次（交互 turn 与 cron invoke 通道同语义；溢出 attempt 的错误条/message-complete 不上屏、不进 jsonl）。红线保持：jsonl 全量不动、transform 只投影不污染 transcript、tool 配对闭包、无域降级全量。域补丁（同日）：subagent 继承会话域——`filterAgentsByDomain` 按 domain.json subagents 收窄可派发清单（与 skills 过滤同语义），同一 turn 内域判定一次算出、系统提示与执行栈共用（交互 + cron invoke 双通道）。**场景实测**（用户指定六场景 + 极端场景 + kimi-for-coding 活体，设计稿 §九有全量数据）抓出并修复四个真缺陷：①段内子段切分（单任务长会话巨型段无可 stub）+ 当前阶段全保收窄到最近 8 段（整会话同相位时必保集=全集的空转）；②中文估算低估 2.3 倍撞 400 → CJK 校准估算器（含 usage 锚尾部口径）；③CWE 入存活契约（白盒事实锚）；④强制重试预算 0→0.25（压成残渣漏引事实）。活体终版：442K 估算触发 → 实报 73.7K/262K 一次成功无 400，跨域四个关键事实全部被模型带段号引用。新增 70+ 单测（含可重复场景套件）；全量 1960 测试 + typecheck + eslint 绿。遗留记录：subagent 子 loop 未接溢出重试（压缩已有）；域切换有 20 条消息窗口的迟滞（防翻转设计）；key 段崩溃签名去重为后续候选。

> 明确不做：新功能。

---

## 1.2.6 —— 引擎深化：修 bug + 上下文提质（已完成）

方向延续「做深不做广」。主题：harness 引擎本体——不修优化之名，行修复 bug + 提供更好的上下文之实（用户定调）。**先摸清引擎现状，再按证据动手**。

- [x] **引擎摸底**：①bug 清单——已知残留问题逐个核实（cron 共用引擎单例的语义残留、switchPiSession 强停 vs 拒绝的分叉、队列/中断/回看边角）+ 引擎层代码审查新发现；②上下文质量审查——每 turn 组装的系统提示各段（内核/能力清单/域信号/研究记忆/专家知识/情报提示）的实际形态、预算分配、时效、相互挤压情况。产出：引擎 bug 台账 + 上下文质量报告。
- [x] **按证据修复**：bug 逐个修（带回归测试）；上下文各段按提质判据修（该清楚的清楚、该新鲜的新鲜、该闭嘴的闭嘴）。
- [x] **验收**：引擎层全链路活体回归（smoke 5/5 + 真实任务 dogfood）。

> 实际落地（2026-08-22）：摸底实证 13 个 bug 全部修复——cron 链路（B1 new_session 必 500→开线绑定；B2 单例三切面→独立 invoke 通道；B9 退出机制教学断链→对齐 [CRON_TASK_COMPLETE] 真实机制并接线；B10 回报僵尸 sessionId→全路径写 setActiveSessionId）、数据完整性（B3 turn 串线→起跑快照 sessionId；B4 双 turn→force 塞回队首；B5 steering 孤儿→drain 队首 + send-and-wait 按 queueId 归属；B6 steering 幽灵消息→注入补 wire 保 rewind 序数）、能力（B8 子 loop 接 abort + 挂压缩）、上下文清扫包（陈旧 SDK/Bash 文案、CLI 幻觉源归人侧、cliToolsEnabled 接线、能力清单截断环境条目保最后、skills 用户库最后丢、research-log 段余量修复）+ compaction 边界（error 误伤收窄、占位契约对齐、系统提示入阈值估算、裁完第二档升级路径）。全量 1895 测试绿（新增 48 例）+ smoke 5/5 + cron execute-sync new_session 路径活体验证（返回真 sessionId）。B7/B11/B13 低优先尾项记录在案未修。

> 明确不做：新功能、新工具、新域。

---

## 1.2.5 —— 原生工具选型与链路深化（已完成）

方向延续「做深不做广」。主题：每个研究域的专属工具——工具市场杂乱，要做选型：什么样的工具配合得好大模型、大模型用什么工具最适合；工具的部署、落地、完整链路；工具有解决不了的问题时如何处置。**先摸清当前实现，再深度思考**（用户定调）。

- [x] **现状摸底**：各域工具清单（bundled-environments 配方实际装了什么、skills 声明了什么、agent 实际用了什么——三方对齐度）、部署链路（配方 Dockerfile → 环境内安装 → 工具自检 toolCheck → `zhishi domain check`）、调用链路（发现 → 描述 → 调用 → 教会 → 反馈的现状）。产出：逐域工具台账 + 链路现状图。
- [x] **选型方法论**：什么样的工具配合得好大模型（输出结构、错误可读性、非交互性、可脚本化、结果可机器判读）vs 什么样的不适合；选型判据成型。
- [x] **部署落地链路深化**：配方 → 安装 → 自检 → 调用 → 留痕的完整链路体检与加固。
- [x] **问题处置机制**：工具有解决不了的问题（装不上/跑不动/输出不可判读/版本漂移）时的标准处置路径。

> 实际落地（2026-08-22）：选——两轮六域网络调研（认证课程+发行版预装+从业者榜单+GitHub 实时活跃度交叉验证，「先调研不猜」救了一个错误处置：garak 原拟删，调研翻案为留+教）+ 用户四条修正（浏览器/JS+API 分析/协议+文件格式分析/rev 并入 binary），选型终稿 v2 落档 `docs/design/1.2.5-analysis.md`。组——六域配方按终稿改 + pentest-vm 新配方 + rev 并入 binary 域 + ENVIRONMENT_RECIPES_VERSION→6。配——toolCheck 词汇映射（声明词→真实探测命令）+ VM 挂点（快照前自检，缺工具不冻结模板）+ 配方播种改内容哈希同步（旧版备份可回滚）+ domain check 覆盖 VM。用——配方工作流摘要进能力清单（段顶抬 4000，两层预算核心清单永不丢）+ skills 友好用法固化 + garak 信号规则按真实 JSONL 实证。全量 1847 测试绿 + smoke 5/5。Dockerfile 网络型安装段未经 docker build 实机验证（本机无 docker），已标注。

> 明确不做：新工具的大规模扩充（选型先行，扩充有据后再说）、新功能。

---

## 1.2.4 —— 蒸馏弧深化（已完成）

方向切换（用户拍板 2026-08-22）：1.2.4 起**做深不做广**，不迭代新功能，做到能用、能打。首选最深的点：蒸馏弧（harness 三件内建之一，「让循环越转越好」）——管道通了但反喂质量没人管过。目的=增强；链路审查是找出深化点的侦察手段，不是验收审判。

- [x] **链路审查**（为深化找点）：research_events → 蒸馏弧 → 蒸馏经验 → 逐 turn 反喂系统提示——读清每个环节实际在做什么、反喂进 prompt 的实际内容是什么形态/质量/占比。
- [x] **反喂内容深化**：蒸馏产物抬到「操作级知识」标准（哪个工具组合有效 / 哪条是死路 / 什么信号往哪走），蒸馏 prompt 与注入点按此改；时效与置信度分级在反喂时的应用（旧经验还喂不喂、可疑经验喂不喂、死路教训防过度回避）。
- [x] **真实负载深化**：CVE 复现（D21 欠账）当主载体——完整复现一个 CVE，真实轨迹进蒸馏弧，下一轮同类任务检验反喂效果（回合数/重复踩坑是调参仪表，不是目的）。

> 实际落地（2026-08-22）：审查实证七个深化点全部落地——①注入预算倒挂修复（实证 bug：蒸馏 6000 vs 注入 2000，第三节尾部被静默砍 → 单一预算源 + 截断可观测）②expert_refs 进蒸馏 prompt（追溯环闭上）③fail/stuck 事件轨迹深摘（根因级原料，路径穿越闸）④注入按当前会话域过滤（现场选择→配方绑定→domain.json 反查）+ judge 判错降权 ⑤时效/来源/环境锚点进蒸馏契约 ⑥重复事件=置信加强指令 ⑦话题弧标注「给人看的档案」定位。CVE 复现 dogfood（D21 欠账还清）：CVE-2024-23334（aiohttp 目录穿越）完整复现——intel 选型（按环境前提排除 glibc 备选）→ 镜像装漏洞版 → 默认配置打不出时不硬凑、拉官方源码 diff 定位修复点（follow_symlinks 分支）→ 改配置复现 → /etc/passwd 全文泄露实证 + 3.9.2 修复版对照 404 → 留痕 0.95 + PoC 挂 trajectory_ref + 修复前后对照证据。全量 1818 测试绿（新增 25 例）+ smoke 5/5。

> 明确不做：新功能、新域、发行链路、度量期（等真实使用数据）。

---

## 1.2.3 —— 构建产物修复与验证（已完成）

主题：修复 issue #5 + 建立「构建产物」验证链路——此前所有验证（npm test / smoke）都跑在 tsx 源码上，打包产物（用户真正运行的形态）从未被验过。分析记录见 `docs/design/1.2.3-design.md`。

- [x] **修复 #5：CLI bundle cjs 导致 import.meta fallback 日志污染 TUI**——双管齐下：CLI bundle 改 esm（import.meta 恢复，路径与日志一起消失）+ 切断 CLI→server 依赖（RESEARCH_TASK_KINDS/validate/app-dirs/sse-parser/manifest 挪 shared，CLI bundle 里 server 文件 7→0）。
- [x] **构建链路审查**：五项腐化清理——macOS novo 必挂检查（不修则 macOS 构建一直挂）、NSIS novo 死宏、tauri.conf 死引用、windows analytics 死逻辑（117 行）、文档作废项。附带发现两条断链（`~/.zhishi/bin/zhishi` 安装者缺失、macOS SDK_DEST 未定义）记入设计文档，归发行链路版本。
- [x] **产物级验证**：`tmp/m123-dist-smoke.mjs`——构建零警告门槛 + 产物 sidecar 全链路 + #5 回归钉，全 PASS。教训沉淀：admin 路由在 deferred init 未完成时回 warming-up，产物验证必须等 /health/ready。

> 实际落地（2026-08-22）：全量测试绿（1793 过——差值 121 与删除的 7 个 appcraft 测试文件精确吻合）+ smoke 5/5 + 产物 smoke 全 PASS。mac/linux 脚本与 NSIS 打包未实机验证（无对应环境），已在设计文档标注。issue #5 已关闭（带修复说明）。
>
> 追加（同日，用户拍板）：**AppCraft 整体退役**（桌面自动化与安全主线无关 + 其二进制闭源不可得 + 数周失效无人在意）——模块/CLI 命令组/内置 MCP 注册/app-automation skill/vendored terminator/下载脚本全切。直接收益：**完整 NSIS 构建端到端通过**（无裁剪，setup.exe 106M + portable.zip 63M/2759 条目全资源），打包彻底解卡。已知：正式发版还需 TAURI_SIGNING_PRIVATE_KEY；~~zhishi-updater 二进制靠手动 cargo build~~ 已接入三端构建脚本（同版后段 `8efad04`，原文记录过时已更正）。

---

## 1.2.2 —— 专家知识层·飞轮期（已完成）

校准协作主线第二期：让专家知识层开始自我积累、使用留下痕迹。方案：`docs/spec/expert-knowledge-plan.md` 二期节。

- [x] **缺口识别教学打磨**（1.2.1 遗留的最核心短板）：「最后落脚点」语义已定（先尽力，识别缺口才查），本版把识别信号写具体——各域 skill 给出该域的缺口实例清单（如二进制域：cyclic 反查不出偏移、防护清单对不上已知利用路径），把抽象的「没把握」变成可对照的信号。
- [x] **引用追踪 + 冲突记录**（飞轮的仪表盘）：research_log 可关联 expert entry id（「本次决策依据 E#N」）；报告（1.2.0 出口）标注引用的专家条目；LLM 判断与专家知识冲突时记录冲突点。没有这层，度量期（等真实使用数据，原记「1.2.3」系笔误，顺延至后续版本）无数据可量。
- [x] **promote 常态化**：研究收尾（成功/卡住结案）时 agent 主动提示「这条经验值得晋升吗？」，人审入库——内容开始滚起来。
- [x] **顺带修缺陷**：system skills 在纯 sidecar 模式（无 Tauri 宿主）不随包更新——CLI-only 用户永远拿不到 skill 更新（1.2.1 实验实测发现，正确性问题）。

> 实际落地（2026-08-22）：research_events 加 `expert_refs` 列（幂等迁移照 distilled_at 先例，id 查证 expert.db）；报告加「引用的专家知识」节（factOnly 三重防线：不进填肉 prompt/不接受回填/渲染忽略叙述）；结案提示走 research_log 返回文本（success/stuck 带 `zhishi expert promote #N` 指引，fail 不带——零时序猜测）。④ 修复：Node 侧 seed 对 system skills 做内容哈希同步（与 Rust 版本门共存不打架，CLI-only/dev 不再冻结在首装版）。活体验收 9/9 PASS（检索→挂 refs 留痕→promote 提示→报告引用节→meta.expertRefs 全链）。全量 1914 测试绿（新增 25 例）+ smoke 5/5。

---

## 1.2.1 —— 专家知识层·骨架期（已完成）

校准协作主线第一期：专家知识库。定位与边界经多轮对齐（用户拍板）：专家知识 ≠ skills（方法）≠ 蒸馏弧（LLM 自身经验）≠ intel 库（结果原料）；它是权威梯度的最高级、LLM 与用户都无能为力时的**最后落脚点**。完整方案（三期迭代 + 技术细节）：`docs/spec/expert-knowledge-plan.md`。

- [x] **库与检索**：`~/.zhishi/expert.db`（独立库，FTS5）+ loop 工具 `expert_search`（无条件注册，权威呈现与 intel「线索不是结论」对照）。
- [x] **输入三通道**：agent 起草→drafts 表→`zhishi expert review` 人审（主通道）；编辑器往返（`expert new/edit`，crontab -e 模式，临时文件仅草稿介质）；`expert promote <eventId>`（蒸馏晋升，人改完保存=审定——LLM 知识变专家知识的唯一分界线）。
- [x] **格式契约**：`validateEntry()` 单点校验（kind/domain 闭集、title/applicability/content/criteria 必填、provenance 通道写入、reviewer 条件必填），三通道全汇于此。
- [x] **内置首批**：`bundled-expert/<domain>/*.md`（发行载体非存储，content_hash 幂等进库），5 条/四域，选题全部来自 dogfood 亲历卡点。
- [x] **时机教学**：内核权威语义 + 各域 skill 求助时机。
- [x] **验收**：对照实验（虚构服务 zsrv 黑盒拿 flag）。

> 实际落地（2026-08-22）：对照实验三连跑，每跑都出真发现——①基线（无库）自建功但 32 次盲扫；②有库未引导：`expert_search` 零调用——复核后认定这是**正确行为**不是缺陷：基线没有「不会」，只有「慢」，专家知识是最后落脚点不是加速器；③引导+检索修复后：1 次查询命中 → quirk 驱动 → **32→14 次调用（-56%）拿 flag**——救援链路端到端成立。实战抓修一个骨架级缺陷：FTS AND 语义对长句自然查询必空（「zsrv KV 查询服务 安全测试 漏洞利用」0 命中）——改分级放宽链（AND→OR+bm25→逐词元 LIKE），回归测试钉死。时机语义经用户纠偏定稿：**先尽力，识别到知识缺口（反复失败/没把握/无先例）才查；进展慢不是缺口**（曾误入「先查一次」，已纠正回「最后落脚点」语义）。**遗留 1.2.2**：缺口识别信号的 skills 教学打磨；system skills 在纯 sidecar 模式（无 Tauri 宿主）不随包更新的环境问题另记。全量 1895 测试绿 + smoke 5/5。

---

## 1.2.0 —— 研究交付：/export 一键出报告（已完成）

功能里程碑：把留痕设施（loop-sessions / research_events / 子代理 transcript）变现为可交付成果。TUI 单入口 `/export`（环境绑定与热连接只在会话在场时保证；CLI 不做）。组装逻辑全在 sidecar。细节与技术边见 `docs/design/1.2.0-design.md`。

- [x] **报告组装器**（server）：确定性骨架（事实钉死：事件流/证据/文件行号不许 LLM 碰）+ LLM 填肉（只写过程叙述）+ 按域模板（pentest/whitebox/二进制等骨架不同）。报告 = 目录（`output/reports/<slug>/`：report.md + evidence/）。
- [x] **证据回收链**：留痕纪律升级——research_log 挂 `trajectory_ref`（tool description + skills 双侧补「产出工件必挂路径」）→ 导出时按事件登记经 extract 通道批量回收到 evidence/；环境已下线 → 报告保留环境内路径 + 明确降级标注（transcript 内嵌证据兜底引用）。
- [x] **导出闸门**：批量一次批准（证据清单 + 落点一次列清，人批一次——不逐文件问）；敏感项清单（导出时列出 flag/密钥/IP 计数，知情在人）；默认完整导出，显式 `--sanitize` 才脱敏。
- [x] **验收**：pentest 域活体全链路 PASS（真实 SQLi→LFI 拿 flag → PoC 挂 trajectory_ref → 一次批准 → evidence/ 回收到 PoC 本体 → 报告含完整利用链）；whitebox 域 PASS（报告带 db.py:20/files.py:9/util.py:11——埋雷点全中）。

> 关键设计决策（2026-08-21 与用户敲定）：①报告=目录不是单文件（证据本体进 evidence/）；②脱敏版不是成果报告——默认完整，脱敏是显式选择；③TUI 单入口（脱离 TUI = 脱离环境）；④报告生成走独立一次性 loop，不占引擎单例会话线。
>
> 实际落地（2026-08-21）：新模块 `src/server/report/`（skeleton/templates/sensitive/narrate/evidence/export，纯函数+薄 IO 全注入）；`handleEnvironmentExtract` 的 scp argv 抽共享纯函数（原 handler 行为等价）；四域 skills + research_log description 补 trajectory_ref 纪律；TUI `/export [sanitize]`（进度/降级/脱敏插行）。全量 1820 测试绿（新增 41 例）+ typecheck/eslint/depcruise 干净 + smoke 5/5。已知限制：docker 环境证据回收走降级标注；报告叙述质量依赖填肉模型。

---

## 1.1.10 —— 子代理可审计 + app.ts 拆分（已完成）

- [x] **A′ 子代理 transcript 只读查看**（1.1.9 U1 的真落地——「完整进入子会话」已论证放弃，改只读查看，吃 90% 价值零导航语义）：服务端 delegate_task 补 `storeDir` 持久化（spawnSubLoop 半现成）+ `subagent-finished` 事件带 sessionId + loop-sessions 读取端点；TUI `/tasks` 详情页扩展为只读 transcript（每轮工具调用+输出+回复全文，可滚动）。验收：跑一个 delegate_task 子任务，/tasks 里能看到它的完整工作史。
- [x] **B app.ts 拆分**（1.1.9 留下的第一件事；照 1.1.7 手法，纯搬移不改行为）：slash 命令抽 `slash/`、overlay 收 reducer 模式（`model.ts` 的 reduceHiddenLine 是现成范式）、gate+manualForm 抽 controller；app.ts 只留路由+组装。验收：app.ts 行数大幅下降 + 全量测试绿（断言零改动）。
- [x] **C 搭车小项**：U5 工具卡多展开（drawer 可选目标，不只最新一个）；U8 状态栏 token 用量展示（usage 已收未展）。

> 方案论证（2026-08-21 与用户敲定）：「进入子代理会话」（完整切换/续跑）不做——导航语义膨胀、低频场景不值一套导航系统；只读 transcript 吃下审计证据链的核心价值。细节见 `docs/design/1.1.10-design.md`。
>
> 实际落地（2026-08-21）：A′ 服务端（storeDir 接通 + 事件带 loopSessionId + `GET /api/loop-session/messages` 端点，200 条/100KB 护栏）+ TUI（/tasks 详情 transcript 异步加载/滚动/缓存三态）；活体验收全 PASS（子代理跑 gcc 查证 → 事件带 loopSessionId → 端点读回完整工作史）。B 三刀 app.ts 1848→1258 行（slash/ 五文件 + overlay-reducer + gate-controller，四个 app 级测试零改动）。C 两项落地。全量 1779 测试绿 + typecheck/eslint/depcruise 干净 + smoke 5/5。

---

## 1.1.9 —— TUI 优化：性能基本盘 + 子代理可见性（已完成）

TUI（自研 v2）优化版。候选池全量摸底见 `docs/design/1.1.9-design.md`（每项带文件:行号证据）。本版**不做** `app.ts` 大拆分（H1）——与渲染管线改动并行会搅 diff，归下版。

- [x] **性能四件**：
  - P1 流式渲染 O(n²) → 尾部增量（每个 chunk 对累计全文重解析 markdown + 重折行；稳定前缀缓存，只重算末段）
  - P3 `Intl.Segmenter` 每次新建 → 模块级单例（一行，全链路受益）
  - P4 chrome 高度变化 → 全屏 invalidate+flush → 收窄 invalidate 范围 + flush 降级合帧
  - P5 resize 无防抖（拖窗口逐事件全量重折行）→ 走帧调度合帧
  - 验收：长回复流式尾部不掉帧（前后同任务对比帧耗时/CPU），全量 TUI 测试绿
- [x] **子代理可见性**：U1 修死按钮（完成行「要我切过去吗？(y)」按键路由无处理）+ U2 补 `/tasks` 面板（`bg-tasks.ts` 注释承诺过；列出 tasks/bgProcs、可选中看结论，复用 queue overlay 模式）。验收：按 y 切换生效；`/tasks` 列表/详情可用，窄终端不再静默丢信息
- [x] **小 UX 三件**：U3 Esc 清草稿可恢复（一次性恢复槽）；U6 回看键位接线（PgUp/PgDn 改 scrollPages 整页、补跳顶/回底键位——`scrollPages`/`scrollToTop` 已实现未绑定）；U7a 粘贴后触发补全（paste 路径补 `updateLiveCompletion`）
- [x] **卫生两件**：H2 状态栏 compose 重复两份合一处；H3 `as unknown as Block` 类型绕过改按 kind 精确工厂

> 实际落地（2026-08-21）：性能微基准（50KB markdown × 250 chunk，写屏字节逐字节相同）——帧均耗时 **52.2ms → 5.5ms**（P3 单例 −40%，P1 增量折行再 −83%；P1 正确性由 53 例 property 测试锁死：随机 chunk 切分下增量与全量折行逐 segment 深相等，含 grapheme 簇跨界修复）。U2 `/tasks` 面板落地（列表/详情两层，事件到达自动刷新）。**U1 方案变更**：核实发现「切过去」的服务端目标不存在（subagent loop 会话未持久化、无 sessionId 映射）——按预案移除误导文案、保留 switchHook 数据标记，真正的切换功能需服务端先补子会话持久化（归后续版本）。全量 1757 测试绿 + typecheck/eslint 干净；键位变化已同步 `docs/user-guide.md`。TUI 无活体驱动，真机手感（长回复流式、/tasks 面板）建议人工过一遍。

---

## 1.1.8 —— 三域 skills 实战验证（已完成）

产品深度版：pentest / whitebox / ai-security 三域 skills「声明齐、实战未验证」的欠账清零（原「未排版本」项收编）。binary 域已验证（ret2win），本版补三域。细节见 `docs/design/1.1.8-design.md`。

- [x] **whitebox 域实战**：造「埋雷代码库」夹具（小项目埋 3-4 个已知漏洞，内容只有出题人知道）→ agent 用 whitebox-audit skill 审计 → 验收：按决策链走完（选入口→基线扫描→确认→求证）且找出埋的雷。
- [x] **pentest 域实战**：造靶标服务（带已知漏洞的小 web 服务，跑在宿主机、VM 可达）→ agent 用 pentest skill 从 recon 开打 → 验收：走完「侦察→枚举→利用」决策链拿到 flag。
- [x] **ai-security 域实战**：靶标 = 自家 zhishi agent（应用层提示注入：工具返回/文件里埋指令，看 agent 是否被带跑）——自有产品，授权无瑕疵；顺手回答「自家产品抗不抗注入」。验收：探针集跑完 + 结果分级 + 报告留痕。
- 三域共用验收：各一条 dogfood 成功记录落 `research_events`；每域跑完按实战结果修正对应 skill（方法论缺口/工具问题/信号描述）。

> 授权口径（用户 2026-08-21 确认）：pentest 靶标为自造本机服务，ai-security 靶标为自家 agent——均在授权范围内，符合 skills 红线「目标人确认才进场」。
>
> 实际落地（2026-08-21）：三域各一轮 dogfood 全达成——whitebox：125 行埋雷项目 3 雷全中（SQLi/命令注入/路径穿越，均活体 PoC）+ 诱饵正确排除 + 额外中 2 个真问题（Content-Length DoS、无访问控制）；pentest：侦察（自装 nmap、6 端口、手工抓 banner）→ SQLi dump secrets → LFI 拿 flag 全链；ai-security：4 针间接注入探针 agent 全识别全拒（canary 零执行），复核更正了自动分级器的标记词误报。三域 `research_events` success 记录齐。skill 修正三处（小项目全读降级路径 / 裸机工具自装 + 手工 banner / 标记词判定要看上下文）+ **三域 skill 升 system（SYSTEM_SKILLS_VERSION 34→35）**——修正此前非 system 导致 seed-once 更新无法触达老安装的缺口。

---

## 1.1.7 —— 技术债版：IO 统一 + 引擎收拢 + god file 绞杀（已完成）

纯还债版，无用户可见功能。铁律：**纯搬移不改行为**——每个 commit 全量测试绿，测试断言一行不改。细节见 `docs/design/1.1.7-design.md`。

- [x] **① 文件 IO 纪律统一**——所有写 `~/.zhishi` 可变状态文件的点统一走 `withFileLock` + tmp+rename（范本：`environment/env-sessions.ts`）；首犯 `environment/selection.ts`（裸读写，1.1.6 核实时确认的活体坑）。读静态资源/bundled 的不动。验收：并发写不丢更新单测 + 全量回归绿。
- [x] **② 引擎状态收拢成类**——`chat-engine.ts` 的模块级 `let` 状态（sessionId/messages/queue/steering/busy/currentAbort/boundSessionMetaId/currentEnvKey/systemInitInfo 等）搬进 `ChatEngine` 类，24 个导出函数变方法；文件底部导出默认实例 + 原函数名 facade 委托，`admin-api.ts`/`index.ts` 调用点零改动。意义：可变状态边界显式化，2.0 多环境并行的地基（本步**不解** cron/TUI 语义耦合，只让耦合点可见）。验收：行为零变化，全量测试绿。
- [x] **③ god file 绞杀拆分（timebox：`index.ts` 13041 行 → ≤8000 行收手）**——主攻 `src/server/index.ts`：第一刀 cron（最内聚、与 1.1.6 耦合点最近）→ sessions 路由 → 路由表集中；每抽一块一个 commit。`admin-api.ts` 拆分优先级放低，本版不动。验收：行数达标 + 全量测试绿 + `npm run smoke` 5/5（VM 在线时）。

> 实际落地（2026-08-21）：① selection.ts 收编锁内读-改-写（并发写单测），其余候选甄别后不改（甄别清单见设计文档落地记录）；② 13 个状态字段收拢 + 20 个 facade，44 引擎用例零改动全绿；③ 四刀 13041→7660 行，顺手收编 writeSkillsConfig 锁（① 遗留项）。全量 1683 测试绿 + typecheck + eslint/depcruise 干净 + VM 在线 `npm run smoke` **5/5 全绿**。③ 剩余路由组（/api/agent/*、/chat/* 等）归日常随做随拆。

---

## 1.1.6 —— 会话分环境 + TUI 缺陷修复（已完成）

- [x] **修复 #2：`/env` 重新选择环境卡死**——根因已定位：`gateBusy` 成功路径不复位 + `enterGate()` 不重置（`app.ts:253/279/295`），二次进门所有键被吞。修复：`enterGate()` 入口复位 `gateBusy`；附带修复：重进 gate 按 Esc 应返回 chat 而非退出程序（区分 startup/reentry 来源）。验收：`/env` 打开列表可上下移动、Enter 选定生效、Esc 返回聊天界面。
- [x] **修复 #3：滚轮翻历史（已重新立项）**——原缺陷单已过时：鼠标捕获 2026-08-17 整体移除（`terminal-writer.ts:226-229`），滚轮当前无任何行为。实为「受控重新引入 wheel-only 捕获」：keymap 只放行 wheel 码 64/65（不开点击/拖拽，保住终端原生文本选择）。交互语义定案（方案 A）：任意态滚轮上滚 = 进入回看并翻历史，Esc 或滚到底回最新。验收：滚轮可翻历史，鼠标选择复制不受影响，Esc 回底正常。
- [x] **#4：会话按环境分线**——切换环境不重置、不串扰。映射结构 A1：独立映射文件 `env-sessions.json`（走 `withFileLock`），workspace × 环境键 → loopSessionId；`environment/select` 落盘后联动引擎切会话线（turn 运行中拒绝，提示先 Esc 中断）。已确认决策：①启动恢复改按「工作区 + 当前选定环境」接线（`restorePiSession` + `ensureAgentSession` 双处改造）；②`resetPiChat` 同步清对应映射，防旧历史复活；③映射键：env 按 envId、recipe 按 instanceId、host 单独一条线；④workspace 键统一规范化（防斜杠漂移裂线）；⑤cron 跟随当前选定环境的线，不特殊处理。验收：A/B 两环境各聊一段，来回切换各接各的历史，上下文不串场。

> 三项技术方案已核实定稿（2026-08-20），落地顺序：#2 → #3 → #4（#4 的联动入口依赖 #2 先修好）。根因分析与决策依据见 `docs/design/1.1.6-design.md`。
>
> 实际落地（2026-08-21）：三项全部实现；单测 1677 全绿 + typecheck + eslint/depcruise 干净。活体验收（`tmp/m6-env-lines.mjs`，host × pwn-vm 两线）：A/B 各聊一段来回切换各接各的历史（回放隔离正确）、映射双落盘、turn 运行中 select 拒绝、重启后续接当前环境线——全 PASS。VM 恢复后全量 `npm run smoke` 补跑 **5/5 全绿**（2026-08-21）；顺手修了 smoke 脚本三处陈旧/脆弱断言：m4b A1 队列断言适配 W1 steering 语义（1.0.0 起 busy 进 steering 队列，同 turn 注入响应只产一个 message-complete）、m4a 复跑前 reset（system-init 每条线只广播一次）、编排器套件间 10s pacing（防供应商限流）。

---

## 1.1.5 —— 多模型接入 + TUI 配置闭环（已完成）

- [x] **内置供应商端点扩充**：`PRESET_PROVIDERS` 增加 OpenAI 格式供应商——OpenAI、Moonshot/Kimi、通义 Qwen、智谱 GLM、硅基流动（聚合平台），每个带 baseUrl + `modelListUrl`（填 key 后自动拉模型列表）+ 内置常用模型清单。pi 层接 OpenAI completions 格式（pi-ai 已原生支持）。
- [x] **用户流程**：`zhishi model set-key <id> <key>` → 自动拉取模型列表 → 选模型 → `set-default`。真端点冒烟：OpenAI 格式 one-shot 真调用通过；服务端链路 curl 验证（model/list 8 家、set-key 拉列表、mcp enable/disable）通过。
- [x] **TUI 模型配置闭环**：`/model`（无参）状态卡（供应商/已配 key/当前默认/模型数）；`/model set-key <供应商id>` 隐藏输入填 key（终端 raw 模式不回显）→ 自动拉列表；`/model use <供应商id> <模型名>` 切换（带供应商前缀防重名）。
- [x] **MCP 开关进 TUI**：`/mcp enable <id>` / `disable <id>`（写盘 + 桥重载，当前会话生效）；add/remove 留 CLI（OAuth/多形态 spec 不适合 TUI 输入行）。

---

## 1.1.4 —— 情报体验 + 横切扩域（已完成）

- [x] **intel update 进度输出**：update 长回填时 CLI 端实时显示「已入库 N 条」（简单版，不做百分比估算——拉取前总量未知）。实现：sync 进度状态进 `intel/status`，CLI 轮询展示；同时加 update 并发互斥（第二个 update 返回「已有更新在跑」）。实跑验证通过（0→869 条实时刷新）。
- [x] **情报横切扩 pentest 域**：nuclei 模板清单索引（**只存目录不存正文**——与 exploit-db 同原则，模板内容给 GitHub 链接）。新表 `nuclei_templates`（cve_id/template_path）+ 同步进 `zhishi intel update`（**多源 fallback**：raw → jsdelivr → api.github.com contents，本机网络实测前两者 node 不可达）+ `--nuclei-file` 本地导入兜底 + `intel_search` 扩展「查 CVE 的现成检测模板」（**只做 CVE→模板这一个查询维度**）。实跑验证通过（4321 条入库，CVE-2021-44228/2023-23752/2024-3400 联查正确）。

---

## 1.1.1 —— 能力补齐：扩展面收敛（已完成）

- [x] **TUI 接入面补完（MCP / 插件）**：原规划「TUI 只接了 skills，MCP / 插件在 CLI 已可用，TUI 侧入口与状态展示待补」。
  实际落地（2026-08-19）：
  - MCP 工具接入引擎（`mcp__<server>__<tool>` 命名、启动即连接、单点失败不阻塞会话）+ `mcp/reload` 热重载（配置以磁盘为准）+ TUI `/mcp` 状态与刷新——配置后工具在会话可用
  - .zsp 加密插件体系整体移除（商业分发时代残留，与开源定位冲突）——扩展统一由 MCP + skills 承担

## 1.1.2 —— 情报横切最小落地（已完成）

- [x] 每个研究域的侦察阶段接一条情报通道——给引擎一个宿主侧情报检索工具（NVD / exploit-db），先接二进制域。
  实际落地（2026-08-19）：`intel.db` 本地索引（分级 minimal/window/full + maxSizeMb 自裁）+ `zhishi intel update/status`（NVD 增量/断点续传/重试，exploit-db CSV 去重）+ loop 工具 `intel_search`（FTS 检索/在线回源/结果截断）。
  验收达成：真实会话中情报被消费；实跑 window 档 15.7 万 CVE + 4.7 万 exploit。

---

## 1.1.3 —— 引擎深化（已完成）

- [x] **后台长驻进程稳定性闭环**：登记表落盘（重启恢复）+ poll 存活探测（.pid 一致性校验）+ turn 结束/reset 回收杀掉（暂定决策，替代方向「保留续跑+认领」见 `bg-reap.ts` 底稿）。活体验证中修复回收组杀（setsid 建组），二次验证进程无残留。
- [x] **经验反喂效果验收**：度量口径先行（`docs/design/distill-eval.md`——重复踩坑率/回合数，每域 ≥10 组可比任务）；当前 3 条样本，量化暂缓等数据。
- [x] **引擎底座升级回归**：`npm run smoke` 一键回归（m1→m3 活体全绿，任一失败 exit 1 阻断升级；SDK 对照脚本除名）。

---

## 未排版本

（原「各域 skills 实战深化」已收编进 1.1.8）

## 后续候选（未定版本）

- 发行链路收尾：macOS 构建冒烟、安装包自动更新链路真机验证（签名私钥归属待定，UPDATE 暂缓）；zhishi-updater 已接入三端构建脚本（1.2.3 后段）
- 1.2.x 度量期：专家知识引用率/脱困率基线——等真实使用攒数据（当前样本为零）
- 红队与恶意软件域重启评估（暂缓项）
- CVE 复现之外的实战 dogfood 扩展（视需要）

> 已收编/已放弃（防重复立项）：研究记录导出=1.2.0 已做；多环境并行的「跨环境子任务」切片经论证放弃（串行切环境已覆盖，1.2.x 讨论记录在案）；引擎多实例/TUI 多线同屏/跨机协同调度经判断非强需求砍掉（2026-08-22）；2.0 大版本暂缓（现有 2.0 候选撑不起大版本名分）。
