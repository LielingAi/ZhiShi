/**
 * zhishi — Self-Configuration CLI for ZhiShi
 *
 * A thin wrapper that parses CLI arguments and forwards them as HTTP requests
 * to the Sidecar's Admin API. All business logic lives in the Sidecar.
 *
 * Environment:
 *   ZHISHI_PORT   — Sidecar port (injected by buildClaudeSessionEnv)
 *   ZHISHI_SERVER — 远端 sidecar base URL（1.8.7 P0.5 团队大脑；设置后不再
 *                   探测/拉起本机 sidecar，ZHISHI_PORT 链失效）
 *   ZHISHI_TOKEN  — 远端鉴权 Bearer token（只进 Authorization 头，不打印）
 *
 * No shebang here. `npm run build:cli` (esbuild) injects `#!/usr/bin/env node`
 * through `--banner:js` so the *built* `zhishi.js` artifact is what carries
 * the shebang. A leftover `#!/usr/bin/env bun` on this source file used to
 * stack with the banner and produced a TWO-shebang artifact (issue #107):
 * bun parses the first line as shebang, the second line `#!/usr/bin/env node`
 * is then read as JS and rejected as a syntax error. Same outcome under node.
 */
import { homedir } from 'os';
import { readFileSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Agent, fetch as undiciFetch } from 'undici';
import { getZhiShiDataDir } from '../shared/app-dirs';
import {
  isResearchBugClass,
  isResearchOutcome,
  isResearchTaskKind,
  RESEARCH_BUG_CLASSES,
  RESEARCH_OUTCOMES,
  RESEARCH_TASK_KINDS,
} from '../shared/research-kinds';
import { INTEL_POLL_INTERVAL_MS, startIntelProgressPolling } from './intel-progress';
import { collectRefs, fetchRefBody, formatRefHints, isValidRefId, type RefFetch } from './ref';
// 1.8.7 P4 团队大脑——env put-file / get-file（客户端磁盘 ↔ 服务器侧环境）。
import { downloadRefToFile, uploadFileToServer, type TransferFetch } from './file-transfer';
import { isSidecarPortOverride, parseArgs } from './cli-args';
import { runBrainCommand } from './brain';
import { probeRemoteHealth, resolveRemoteServer, resolveRemoteToken } from './remote';
import { ensureCliSidecar } from './sidecar-ensure';
import { launchTui } from './tui-launch';
import { buildExpertDoc, expertEditRoundTrip, parseExpertDoc } from './expert-edit';
import { importExpertEntries, parseExpertImport } from './expert-import';
import { EXPERT_ENTRY_KINDS, EXPERT_PROVENANCES, validateEntry, type ValidateResult } from '../shared/expert-validate';
// ---------------------------------------------------------------------------
// Port discovery
// ---------------------------------------------------------------------------
// Port is resolved after arg parsing (--port flag can override env)
let PORT = process.env.ZHISHI_PORT ?? '';
let BASE = '';
// 远端模式状态（1.8.7 P0.5）：REMOTE=已配置 --server/ZHISHI_SERVER；
// ROOT_BASE=sidecar 根 base（admin 之外的 /refs/:id 等非 admin 路由用）；
// TOKEN 全局生效（--token/ZHISHI_TOKEN），所有请求挂 Authorization: Bearer。
let REMOTE = false;
let ROOT_BASE = '';
let TOKEN = '';
// ---------------------------------------------------------------------------
// Argument parsing
// ---------------------------------------------------------------------------
const rawArgs = process.argv.slice(2);
/**
 * Reject flags that arrived without a value (parser fell back to `true`
 * when the next token was another `--flag`). Surfaces a clear, exit(2)
 * CLI error BEFORE any HTTP call — prevents the downstream handler from
 * seeing a bool where it expected a string and returning an opaque
 * "transport/parse failed" error to the AI caller.
 */
function assertStringFlag(value: unknown, flagName: string): asserts value is string | undefined {
  if (value === true) {
    console.error(`Error: --${flagName} requires a value (e.g. --${flagName} foo or --${flagName}=foo)`);
    process.exit(2);
  }
}
/**
 * Demand a positional argument BEFORE issuing an API call. Issue #149: on
 * Windows some commands' positional args were getting silently dropped
 * before reaching the server, surfacing as a server-side "Missing required
 * argument" or "missing field" — which makes the AI think the CLI itself
 * is at fault. This shortcut exits at the CLI boundary with a concrete
 * usage hint so the AI's recovery path is clearer than parsing a server
 * 422.
 *
 * If `value` is non-empty, returns it (narrowed to `string`). If empty,
 * exits 1 with a `zhishi <command>` usage line for the AI to follow.
 *
 * `flagAlternative` documents the `--<flag>` form a caller can use as a
 * workaround when shell quoting drops a positional.
 */
function requirePositional(
  value: string | undefined,
  argName: string,
  command: string,
  flagAlternative?: string,
): string {
  const v = (value ?? '').trim();
  if (v) return v;
  console.error(`Error: ${command} requires <${argName}>.`);
  console.error(`  Usage: zhishi ${command} <${argName}>${flagAlternative ? ` (or --${flagAlternative} <${argName}>)` : ''}`);
  process.exit(1);
}
// ---------------------------------------------------------------------------
// Help text
// ---------------------------------------------------------------------------
const TOP_HELP = `zhishi — ZhiShi Self-Configuration CLI
Usage: zhishi [command] [options]        # 裸命令 = 交互式 TUI
Commands:
  tui       Interactive TUI (default when stdin is a TTY; extra flags are forwarded, e.g. --probe)
  model     Manage model providers (list / set-key / refresh / verify / set-default / add / remove)
  agent     Manage agents (+ 'agent show <id>' for effective defaults)
            会话引擎: pi(M4c 起唯一引擎,SDK 已删除);
            ZHISHI_LOOP_ENGINE/loopEngine=sdk 仅兼容读取,告警并回落 pi
  env       Named environments (list/add/remove/open) + recipes (recipes/up/down/ps) + engine probe
  domain    域包清单（list / check <域>——就绪自检：引用完整性+验收清单）
  task      Manage Task Center tasks (list/get/update-status/run/rerun ...)
  research  Research outcome signals (log/list) — security researcher edition
  intel     Intel index (update/status) — NVD + exploit-db 本地情报索引（1.1.2）
  memory    长期记忆检索（search）——distill 蒸馏产物 + 主动沉淀的记忆，按需想起
  expert    专家知识库（list/show/new/edit/rm/search/review/promote/import）——专家审定，决策级依据（1.2.1）
term      Drive embedded terminal (open/write/read/close)
  refs      大 payload 外溢占位取回（refs get <id>）——SSE 超大事件的全文（1.6.3）
  widget    Generative UI widget design guidelines (readme)
config    Read/write application config
  auth      团队大脑鉴权 token 管理（1.8.7 P1：list / add --name X --role Y / revoke <id> / enable / disable）
  line      研究线双线制（1.8.7 P3b：list [--workspace W] / share <loopSessionId> / unshare <loopSessionId> / reconcile）
status    Show app running state
  version   Show app version
  reload    Hot-reload configuration
Global flags:
  --help      Show help for any command
  --json      Output as JSON
  --dry-run   Preview changes without applying
  --port NUM  Override Sidecar port (default: $ZHISHI_PORT；env add 的 --port 是目标主机端口，不在此列)
  --server URL  连接远端 sidecar/团队大脑，如 http://10.0.0.8:7411（default: $ZHISHI_SERVER；
                设置后所有请求发往该地址，不再探测/拉起本机 sidecar，--port/$ZHISHI_PORT 失效）
  --token TKN 远端鉴权 Bearer token（default: $ZHISHI_TOKEN；只进请求头，不打印不落盘）
Examples:
  zhishi model list
  zhishi model set-key deepseek sk-xxx
  zhishi model refresh deepseek        # 用已保存的 key 重新拉模型目录（不重写 key）
  zhishi env engines                        # probe docker/hypervisors/ssh + install guidance
  zhishi env install docker|hyperv          # auto-install a missing engine (download + verify + launch / dism)
  zhishi env install msvc-build-tools|windows-sdk|windbg
                                            # 1.7.8 本机工具链补装（winget 官方源半自动，人点触发；宿主选定 local 后的缺失项）
  zhishi env probe local                    # 1.7.8 重推环境能力（本机 = vswhere MSVC/clang/cdb/WinDbg/python/git/WSL/符号路径）
  zhishi env list                           # named environments (id/kind/target/user)——含内置本机条目 local
  zhishi env add --kind ssh --id dev-box --host 10.0.0.8 --user root --key-path ~/.ssh/id_ed25519
                                            # 1.5.10 起还可透传 --recipe-ids a,b --os-family linux|windows --vmx <模板.vmx>
                                            # 1.6.5：缺 --key-path 时现场输入一次登录密码即可自动配置密钥（密码不落盘）
                                            # 2.0.4 只密码设备（推不进公钥）：--password-ref env:VAR 登记密码引用
                                            #   （执行机环境变量/<数据目录>/secrets.env 供值；与 --key-path 同给则密钥优先）
  zhishi env set vsrx-133 --clear key-path --password-ref env:VSRX_PW
                                            # 2.0.6 改条目字段（唯一能摘 keyPath 的路）：--user/--host/
                                            #   --address/--port/--os-family 同用；不带参数 = 回显当前字段
  zhishi env open dev-box                   # open env in embedded terminal (term open --cmd)
  zhishi env remove dev-box
  zhishi env rename dev-box "旧靶机"       # 改名/别名（1.6.6：只动显示名，id 不变；空名清除别名）
  zhishi env bind-recipes dev-box --recipes pwn,fuzz
                                            # 整体替换环境的多配方绑定集合（主配方恒在，1.5.10）
  zhishi env recipes                        # environment recipes (valid + invalid reasons)
  zhishi brain serve [--host 10.0.0.8] [--port 7411] [--agent-dir <工作区>]
                                            # 2.0.5 团队大脑一等命令：内置 node 直起 server-dist（前台常驻，
                                            # Ctrl+C 停）；自动带清扫免疫标记，GUI 重启/退出不再误杀；
                                            # 绑非回环前须先 zhishi auth enable
  zhishi env up web-recon                   # build + start a recipe container (workspace mounted)
  zhishi env up pwn-vm --vm-base "C:\\VMs\\ubuntu\\ubuntu.vmx" --user researcher
                                            # VM recipe: direct to the real VM via vmrun (D22: revert snapshot, no copy)
                                            # vm recipe frontmatter 可加 vm_engine: vmware|hyperv|virtualbox（缺省 vmware；
                                            # hyperv 模板 = Export-VM 导出目录，virtualbox 模板 = 已注册 VM 名）
  zhishi env adopt pwn-vm --vm "C:\\VMs\\ubuntu\\ubuntu.vmx"
                                            # adopt existing VM as template (auto-provision + snapshot)
  zhishi env build pwn-vm --disk-gb 60 --mem-mb 4096 --cpus 4
                                            # build VM template from scratch (unattended Ubuntu ISO install)
  zhishi env ps                             # running recipe instances (docker label / vmrun list)
  zhishi env down <container-id|env-id|vmx>   # stop + remove (docker) / stop soft (VM; VM files kept)
  zhishi env rebuild <recipe>               # 强制重建镜像并换容器（docker 配方；镜像+容器全换新，1.5.10）
  zhishi env reset <env-id> [--cwd PATH]    # 镜像不动，给 docker 环境换干净容器（现场重置，1.5.10）
  zhishi env discover                       # 只读发现本机环境（docker 容器/镜像 + VM；1.5.10 起含 zhishi-env-* 镜像区）
  zhishi env exec <env-id> -- <command...>  # isolated VM one-shot exec via vmrun guest channel (P2)
  zhishi env push <env-id> <host-file> <guest-path> [--guest-user u]
                                            # push a host file into env (1.6.4): scp for networked envs,
                                            # vmrun copyFileToGuest for isolated VMs (guest password prompted)
  zhishi env put-file <env-id> <local-file> <env-path>
                                            # upload a CLIENT-local file into a (possibly remote) env (1.8.7 P4)
  zhishi env get-file <env-id> <env-path> <local-file>
                                            # download a file from a (possibly remote) env to client disk (1.8.7 P4)
  zhishi agent list                          # agent 清单（1.3.9 起交互会话迁至 GUI；agent 仅子命令）
  zhishi agent show <agent-id>              # effective defaults for a workspace
  zhishi task list
  zhishi task get <taskId>            # returns metadata + docs paths
                                        # (task.md / verify.md / progress.md /
                                        #  alignment.md — read/edit them with
                                        #  standard Read/Edit/Write tools)
  zhishi task update-status <taskId> running --message "starting work"
  zhishi task update-status <taskId> verifying
  zhishi task update-status <taskId> done --message "bundle size dropped 40%"
  zhishi task append-session <taskId> <sessionId>
  zhishi task run <taskId>
  zhishi task rerun <taskId>
  zhishi task create-direct --name "review PR" \\
      --workspaceId proj --workspacePath /path/to/proj \\
      --taskMdContent "Review this PR and file findings in progress.md" \\
      --model claude-sonnet-4-6
    # Per-task model override — omit to inherit the agent workspace default.
    # --dependsOn <taskId,taskId>：前置任务全部 done 后调度器才放行；
    #   依赖缺失/自依赖/成环会在创建或更新时直接拒绝。
  zhishi task create-from-alignment <alignmentSessionId> --name "新任务"
    # Backend auto-inherits workspaceId / workspacePath / sourceThoughtId
    # from the alignment session's metadata (set when 「AI 讨论」 launched).
    # Pass --run to dispatch immediately in the same call.
    # Pass --json for machine-readable output (task_id + docs_path).
    # Same per-task override flags as create-direct apply here.
  zhishi memory search <关键词> [--kind kind1,kind2] [--limit N]
    # 检索长期记忆库（distill 蒸馏产物 + 主动沉淀的记忆），按需想起。
    # 返回按有效分排序的记忆条目，命中即记 recall 事件（影响后续排序）。
  zhishi research log --task-kind binary --outcome success \
      --bug-class uaf --summary "hacknote fastbin dup 拿 flag" [--trajectory-ref traj/hacknote.md]
    # 记录一条研究成败信号（安全蒸馏闭环原料）。枚举：--task-kind binary/pentest/
    # ai-security/redteam/malware/whitebox/intel/fuzz/ctf；--outcome success/fail/stuck。
  zhishi research list [--task-kind binary] [--outcome stuck] [--limit N]
  zhishi intel update [--mode minimal|window|full] [--nuclei-file <本地 cves.json 路径>]
# 更新本地情报索引（NVD 全量/增量 + exploit-db 整体替换）。
# nuclei 阶段数据源鲁棒：本地文件（--nuclei-file）→ raw.githubusercontent
    # → jsdelivr CDN → api.github.com contents（网络不通时在宿主机 curl 下载
    # cves.json 后喂进来手动导入）。
# 首次无水位时按发布时间倒序分段拉全量（耗时较长，断点可续）。
zhishi intel status
# 索引状态：mode / 最后更新 / CVE 与 exploit 计数 / NVD 增量水位。
zhishi expert list [--domain binary] [--kind sop]   # 专家知识库（决策级依据）条目摘要
  zhishi expert show <id>                             # 单条全文（适用条件/判据/正文）
  zhishi expert search "fastbin" [--domain binary]    # FTS 检索（≤5 条）
  zhishi expert new <标题> [--reviewer <审定人>]       # 编辑器往返新建（$EDITOR，Windows 缺省 notepad）
  zhishi expert edit <id>                             # 编辑器往返修改
  zhishi expert review                                # 逐条交互审批 agent 草稿（[a]批准/[e]编辑/[d]丢弃/[s]跳过）
    # 非 TTY：zhishi expert review --approve <draftId> --reviewer <审定人> / --discard <draftId>
  zhishi expert promote <eventId> [--reviewer <审定人>]  # 研究事件晋升为专家知识（人审即跨界）
  zhishi expert import <file.json|.yaml> [--reviewer <审定人>]  # 批量导入（单对象或数组；逐条校验，单条失败不阻塞）
    # 字段：title/kind/domain/applicability/content/criteria 必填，tags/reviewer 可选；
    # provenance 强制 user，reviewer 取条目字段或 --reviewer 兜底（皆无 → 该条报错跳过）。
zhishi term open --cwd /path/to/proj --rows 40 --cols 120 [--cmd "<命令>"] [--env <tag>]
    # 打开内嵌终端（AI 驱动），返回 terminalId 供 write/read/close 使用。
    # --cmd 让终端直接运行指定命令（如 "ssh user@target"、"docker exec -it <c> bash"），
    # 缺省起默认 shell。
    # --env 打 D14 边界标记（host / docker:<c> / vm:<name> / range:<host>）；
    # env≠host 的终端后续 write/read 界内自动放行（zhishi env open 会自动带标记）。
  zhishi term list                            # 列出终端及其 env 标记
  zhishi term write <terminalId> 'ls -la'   # 批量/换行输入用 --data-file <path>
  zhishi term read <terminalId> [--cursor N]
  zhishi term close <terminalId>
zhishi auto-run start [--name <任务名>] --goal "目标" --env-key <已登记环境> \
      --criteria "验收条件1" --criteria "验收条件2" \
      --budget-kind turns --budget-limit 30 [--stall-prompt "…|off"] [--workspace <路径>] \
      [--verify-cmd "命令" [--verify-exit 0] [--verify-contains "…"] [--verify-timeout-ms 120000]] \
      [--verify-baseline-env <已登记环境> [--verify-baseline-exit 1]]
    # 无人值守研究循环:每轮自动继续;任一验收条件达成(declare 附证据,系统预检)
    # → completed;预算耗尽/超时 → stopped;provider 连击 5 次 → exited。
    # --stall-prompt 空转推进话术(缺省=内置通用话术;off=关闭,纯继续)。
    # --verify-cmd 独立验证(harness 在环境内执行;模型不可改);给 --verify-baseline-env
    #   即为差分验证:vuln 命中默认 exit 0、baseline 命中默认 exit 1 才算 verified。
  zhishi auto-run list [--workspace <路径>]     # run 记录（含预算消耗进度）
  zhishi auto-run show <id>                     # 单条 run 详情（goal/criteria/budget/declaration）
  zhishi auto-run watch <id>                    # 实时观察 run 状态（轮询，终态自动退出）
  zhishi auto-run stop <id>                    # Esc 语义终止
  zhishi auto-run clear [--id <id>] [--workspace <路径>]   # 清终态记录（活跃拒绝）
zhishi claim list <sessionId>       # 会话记忆快照（治理提取的 fact/decision/dead-end/todo）
  zhishi claim forget <sessionId> <claimId>   # 遗忘单条 Claim（置 archived,审计保留）
zhishi version
  zhishi reload
Run 'zhishi <command> --help' for details on a specific command.`;
// ---------------------------------------------------------------------------
// HTTP client
// ---------------------------------------------------------------------------
// adopt/build 等环境操作是分钟级长任务，全局 fetch（undici）默认
// headersTimeout 300s 会把仍在正常执行的服务端请求掐断（2026-08-15 实测：
// adopt 跑了 9 分钟，客户端 5 分钟报 HeadersTimeoutError，服务端还在跑）。
// CLI 对 admin API 一律不设 header/body 超时——慢由服务端自己的错误面表达。
// 注意必须用 undici 自己的 fetch：Node 全局 fetch 不接受自定义 dispatcher
// （报 invalid onRequestStart，2026-08-16 实测）。
const adminDispatcher = new Agent({ headersTimeout: 0, bodyTimeout: 0 });
async function callApi(route: string, body: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  try {
    const resp = await undiciFetch(`${BASE}/${route}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // 1.8.7 P0.5：--token/ZHISHI_TOKEN 全局生效（本机/远端同口径）。
        ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
      },
      body: JSON.stringify(body),
      dispatcher: adminDispatcher,
    });
    // Non-JSON error bodies (e.g. axum 4xx returns plain text like
    // "Failed to deserialize query string: missing field `doc`") would
    // crash `resp.json()` with a SyntaxError — translate to an
    // AdminResponse-shaped error so the caller can surface it cleanly.
    const contentType = resp.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      const text = await resp.text();
      return {
        success: false,
        error: text.trim() || `HTTP ${resp.status} ${resp.statusText}`,
      };
    }
    return await resp.json() as Record<string, unknown>;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('ECONNREFUSED') || msg.includes('fetch failed')) {
      console.error('Error: Cannot connect to ZhiShi. Is the app running?');
      if (process.env.CODEX_SANDBOX || process.env.CODEX_SANDBOX_NETWORK_DISABLED === '1') {
        console.error('  This command appears to be running inside the Codex sandbox.');
        console.error('  If ZhiShi is running on localhost, switch Codex to no-restrictions or run the command from your normal terminal.');
      }
      process.exit(3);
    }
    throw err;
  }
}
// ---------------------------------------------------------------------------
// Output formatting
// ---------------------------------------------------------------------------
function printResult(group: string, action: string, result: Record<string, unknown>, jsonMode: boolean, _flags: Record<string, unknown> = {}): void {
  printResultBody(group, action, result, jsonMode, _flags);
  // 1.6.3 refs 大值外溢（debt #2）：响应里嵌 {kind:'ref'} 占位时打取回指引
  // （stderr——stdout 留给数据/json 管线；GUI 走 SSE 自动取回，CLI 靠
  // `zhishi refs get <id>` 按需取）。
  const refs = collectRefs(result);
  if (refs.length > 0) {
    for (const line of formatRefHints(refs)) console.error(line);
  }
}
function printResultBody(group: string, action: string, result: Record<string, unknown>, jsonMode: boolean, _flags: Record<string, unknown> = {}): void {
  if (jsonMode) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
if (!result.success) {
    console.error(`Error: ${result.error}`);
    // Structured recovery hint (v0.1.69+): print `→ Run: <command>   <message>`
    // below the error line in human mode so a downstream AI reader has a
    // concrete next step, not just a rejection. JSON mode preserves the full
    // shape via the `JSON.stringify` branch above.
    const hint = result.recoveryHint as { recoveryCommand?: string; message?: string } | undefined;
    if (hint && typeof hint === 'object') {
      if (hint.recoveryCommand) {
        const suffix = hint.message ? `   ${hint.message}` : '';
        console.error(`  \u2192 Run: ${hint.recoveryCommand}${suffix}`);
      } else if (hint.message) {
        console.error(`  ${hint.message}`);
      }
    }
    return;
  }
// Dry-run
  if (result.dryRun) {
    console.log('[DRY RUN] Would apply:');
    console.log(formatObject(result.preview as Record<string, unknown>));
    console.log('\nRun without --dry-run to apply.');
    return;
  }
// Group-specific formatting
  if (group === 'model' && action === 'refresh') {
    const data = (result.data as { results?: Array<{ id: string; modelsFetched?: number; error?: string }> }) ?? {};
    for (const r of data.results ?? []) {
      if (r.error) console.log('✗ ' + r.id + '  ' + r.error);
      else console.log('✓ ' + r.id + '  ' + (r.modelsFetched ?? 0) + ' 个模型');
    }
    return;
  }
  if (group === 'model' && action === 'list') {
    printModelList(result.data as Array<Record<string, unknown>>);
    return;
  }
  if (group === 'agent' && action === 'list') {
    printAgentList(result.data as Array<Record<string, unknown>>);
    return;
  }
  if (group === 'task' && action === 'list') {
    printTaskList(result.data as Array<Record<string, unknown>>);
    return;
  }
  if (group === 'task' && action === 'get') {
    printTaskDetail(result.data as Record<string, unknown>);
    return;
  }
  if (group === 'version') {
    console.log((result.data as { version: string })?.version ?? 'Unknown');
    return;
  }
  if (group === 'config' && action === 'get') {
    // Issue #149: was falling through to `✓ get` (id-only generic
    // formatter). Now show the actual key + (possibly redacted) value.
    const data = (result.data as Record<string, unknown>) ?? {};
    const key = data.key ?? '';
    const value = data.value;
    if (typeof value === 'object' && value !== null) {
      console.log(`${key}:`);
      console.log(formatObject(value as Record<string, unknown>));
    } else {
      console.log(`${key}: ${value === undefined ? '(unset)' : String(value)}`);
    }
    return;
  }
  if (group === 'agent' && action === 'show') {
    printAgentShow(result.data as Record<string, unknown>);
    return;
  }
  if (group === 'env' && action === 'engines') {
    printEnvEngines(result.data as Record<string, unknown>);
    return;
  }
  if (group === 'env' && action === 'install') {
    // 引擎安装引导结果（P1 E1b）：已就绪 / 安装器路径 + 面向人的说明。
    const data = (result.data as { engine?: string; alreadyAvailable?: boolean; installerPath?: string; message?: string }) ?? {};
    if (data.alreadyAvailable) console.log(`${String(data.engine ?? '')}: 已就绪`);
    if (data.installerPath) console.log(`installer: ${String(data.installerPath)}`);
    if (data.message) console.log(String(data.message));
    return;
  }
  if (group === 'env' && action === 'probe') {
    // 1.7.8 能力重推结果：能力集合 + 本机工具链 OK/MISS（local 条目）。
    const data = (result.data as {
      id?: string;
      capabilityDomains?: string[];
      capabilityDerivedAt?: string;
      localToolchain?: { present: string[]; missing: string[] };
    }) ?? {};
    console.log(`env: ${String(data.id ?? '')}（探测于 ${String(data.capabilityDerivedAt ?? '?')}）`);
    if (Array.isArray(data.capabilityDomains)) {
      console.log(`能力集合: ${data.capabilityDomains.join(' · ') || '（空）'}`);
    }
    if (data.localToolchain) {
      console.log(`本机工具链在场: ${data.localToolchain.present.join('、') || '（无）'}`);
      console.log(`本机工具链缺失: ${data.localToolchain.missing.join('、') || '（无）'}`);
    }
    return;
  }
  if (group === 'env' && action === 'list') {
    const data = (result.data as { environments?: Array<Record<string, unknown>> }) ?? {};
    printEnvList(data.environments ?? []);
    return;
  }
  if (group === 'env' && action === 'set') {
    // 2.0.6：条目字段回显（同时也是「看单条」的入口——environment/show 一直
    // 没有实现，env list 又不显示凭据字段，排障时看不到 keyPath/passwordRef）。
    const data = (result.data as { entry?: Record<string, unknown>; changed?: boolean }) ?? {};
    const entry = data.entry ?? {};
    const kind = String(entry.kind ?? '');
    const target = kind === 'vm'
      ? (entry.address ?? entry.vmName)
      : kind === 'ssh'
        ? entry.host
        : (entry.container ?? entry.vmName);
    console.log(`id: ${String(entry.id ?? '')}`);
    console.log(`kind: ${kind}`);
    if (target !== undefined) console.log(`target: ${String(target)}`);
    console.log(`user: ${String(entry.user ?? '（未设——按执行机当前用户名）')}`);
    console.log(`keyPath: ${String(entry.keyPath ?? '（无）')}`);
    console.log(`passwordRef: ${String(entry.passwordRef ?? '（无）')}`);
    if (entry.port !== undefined) console.log(`port: ${String(entry.port)}`);
    if (entry.osFamily !== undefined) console.log(`osFamily: ${String(entry.osFamily)}`);
    if (data.changed === false) console.log('（未改动——仅回显）');
    return;
  }
  if (group === 'line' && action === 'list') {
    // 1.8.7 P3b 研究线清单：* = 调用方当前线;归属段(shared/私有 owner/
    // legacy 旧线)+ live/busy 标记。
    const data = (result.data as { activeLoopSessionId?: string; lines?: Array<Record<string, unknown>> }) ?? {};
    printLineList(data.lines ?? []);
    return;
  }
  if (group === 'line' && action === 'reconcile') {
    // W2：身份对账（只读）——重复绑定 / 选择悬空 / 线缺归属。
    const data = (result.data as {
      checkedWorkspaces?: number;
      checkedLines?: number;
      issues?: Array<Record<string, unknown>>;
    }) ?? {};
    const issues = data.issues ?? [];
    console.log(`workspaces: ${data.checkedWorkspaces ?? 0}  lines: ${data.checkedLines ?? 0}  issues: ${issues.length}`);
    for (const i of issues) {
      const bits = [String(i.kind ?? 'issue'), String(i.detail ?? '')];
      if (i.workspace) bits.push(`ws=${String(i.workspace)}`);
      if (i.envKey) bits.push(`env=${String(i.envKey)}`);
      if (i.lineId) bits.push(`line=${String(i.lineId)}`);
      console.log(`- ${bits.join(' ')}`);
    }
    return;
  }
  if (group === 'env' && action === 'open') {
    // 与 term open 一致：terminalId 显眼打印（后续 write/read/close 要带它），
    // 附带解析出的接入命令，便于 AI 核对落点。
    const data = (result.data as Record<string, unknown>) ?? {};
    console.log(`terminalId: ${String(data.terminalId ?? '')}`);
    if (data.envTag) console.log(`envTag: ${String(data.envTag)}`);
    if (data.cmd) console.log(`command: ${String(data.cmd)}`);
    return;
  }
  if (group === 'env' && action === 'recipes') {
    const data = (result.data as { recipes?: Array<Record<string, unknown>>; root?: string }) ?? {};
    printEnvRecipes(data.recipes ?? [], data.root);
    return;
  }
  if (group === 'env' && action === 'ps') {
    const data = (result.data as { instances?: Array<Record<string, unknown>> }) ?? {};
    printEnvInstances(data.instances ?? []);
    return;
  }
  if (group === 'env' && action === 'discover') {
    // D28 只读发现面：docker 容器区 / docker 镜像区（1.5.10 新增，zhishi-env-*
    // 镜像是一等成员）/ VM 区。引擎缺席由 server 侧降级为空数组，这里照打。
    const data = (result.data as {
      docker?: Array<Record<string, unknown>>;
      images?: Array<Record<string, unknown>>;
      vm?: Array<Record<string, unknown>>;
    }) ?? {};
    printEnvDiscover(data);
    return;
  }
  if (group === 'env' && action === 'up') {
    // 实例名/容器 id 显眼打印（env down / docker exec 要带它们）；
    // VM 实例附带 guest 地址（env open 走 SSH 的落点）。
    const data = (result.data as { instance?: Record<string, unknown> }) ?? {};
    const instance = data.instance ?? {};
    console.log(`instance: ${String(instance.name ?? '')}`);
    if (instance.id && instance.id !== instance.name) {
      console.log(`containerId: ${String(instance.id)}`);
    }
    if (instance.address) console.log(`address: ${String(instance.address)}`);
    if (instance.vmx) console.log(`vmx: ${String(instance.vmx)}`);
    if (instance.workspace) console.log(`workspace: ${String(instance.workspace)}`);
    return;
  }
  if (group === 'env' && action === 'down') {
    const data = (result.data as { removed?: string }) ?? {};
    console.log(`removed: ${String(data.removed ?? '')}`);
    return;
  }
  if (group === 'env' && action === 'rm') {
    const data = (result.data as { removed?: string }) ?? {};
    console.log(`removed: ${String(data.removed ?? '')}（VM 环境只摘登记，VM 文件不动；hyperv/vbox 派生实例已删）`);
    return;
  }
  if (group === 'env' && action === 'adopt') {
    // 模板认领成功：模板路径/用户/快照显眼打印，提示 env up 已免 --vm-base。
    const data = (result.data as { template?: Record<string, unknown>; address?: string; channel?: string }) ?? {};
    const template = data.template ?? {};
    console.log(`template: ${String(template.vmx ?? '')}`);
    console.log(`user: ${String(template.user ?? '')}`);
    console.log(`keyPath: ${String(template.keyPath ?? '')}`);
    console.log(`snapshot: ${String(template.snapshot ?? '')}`);
    if (data.address) console.log(`address: ${String(data.address)}`);
    if (data.channel) console.log(`channel: ${String(data.channel)}`);
    return;
  }
  if (group === 'env' && action === 'build') {
    // 模板构建成功（P2 V7）：模板路径/用户/快照/地址显眼打印，与 adopt 同形态。
    const data = (result.data as { template?: Record<string, unknown>; address?: string }) ?? {};
    const template = data.template ?? {};
    console.log(`template: ${String(template.vmx ?? '')}`);
    console.log(`user: ${String(template.user ?? '')}`);
    console.log(`keyPath: ${String(template.keyPath ?? '')}`);
    console.log(`snapshot: ${String(template.snapshot ?? '')}`);
    if (data.address) console.log(`address: ${String(data.address)}`);
    return;
  }
  if (group === 'env' && action === 'exec') {
    // guest-exec（P2 B2）：stdout 原样输出（可被管道/AI 消费）；guest 命令
    // 非零退出不算通道失败（上方错误分支已截），打到 stderr 并把 CLI 退出码
    // 置 1（走自然退出，process.exitCode 生效）。
    const data = (result.data as { stdout?: string; exitCode?: number }) ?? {};
    const stdout = typeof data.stdout === 'string' ? data.stdout : '';
    if (stdout) process.stdout.write(stdout.endsWith('\n') ? stdout : `${stdout}\n`);
    const exitCode = typeof data.exitCode === 'number' ? data.exitCode : 0;
    if (exitCode !== 0) {
      console.error(`guest 命令退出码: ${exitCode}`);
      process.exitCode = 1;
    }
    return;
  }
  if (group === 'status') {
    printStatus(result.data as Record<string, unknown>);
    return;
  }
  if (group === 'help') {
    console.log((result.data as { text: string })?.text ?? '');
    return;
  }
// Tool readmes: any `widget ...` form returns a raw text body in
  // result.data.text. Print it as-is — no padding,
  // no status line, no ticks — so AI can consume it directly as context.
  if (action === 'readme' || group === 'widget') {
    console.log((result.data as { text: string })?.text ?? '');
    return;
  }
// Task create-* — AI-facing flow: print task_id + docs path + next-step
  // hint + any override echo so the caller doesn't have to guess the id via
  // `ls -lt ~/.zhishi/tasks/`. JSON mode above returns the full payload.
  // Both `create-direct` and `create-from-alignment` go through the same
  // `enrichTaskCreateResponse` server-side, so one printer covers both.
  if (group === 'task' && (action === 'create-direct' || action === 'create-from-alignment')) {
    printTaskCreateResult(result.data as Record<string, unknown>);
    return;
  }
// Task run — print the engine/model the task will execute on, plus the
  // task_id echo so the caller has observability on what was dispatched.
  if (group === 'task' && (action === 'run' || action === 'rerun')) {
    printTaskDispatchResult(action, result.data as Record<string, unknown>);
    return;
  }
// Memory search：agent 是主要读者——每条记忆一行，内容先行，评分随行
  // （它需要内容来引用，需要 id/分值来判断置信度）。空结果也要明说，
  // 否则 agent 会把静默当成命令失败。
  if (group === 'memory' && action === 'search') {
    const results = (((result.data as Record<string, unknown>)?.results) ?? []) as Array<Record<string, unknown>>;
    if (results.length === 0) {
      console.log('（无命中记忆）');
      return;
    }
    for (const r of results) {
      const date = typeof r.lastTouchedAt === 'number' ? new Date(r.lastTouchedAt).toISOString().slice(0, 10) : '?';
      const source = typeof r.source === 'string' && r.source ? `（来源：${r.source}）` : '';
      console.log(`- [${String(r.kind)}] ${String(r.content)}${source}  <id=${String(r.id)} | 触于 ${date} | salience ${String(r.salience)} | usefulness ${String(r.usefulness)}>`);
    }
    return;
  }
// Domain（域包清单层 P2）：list 一域一行;check 列引用问题+验收清单。
  if (group === 'domain') {
    const data = (result.data as Record<string, unknown>) ?? {};
    if (action === 'list') {
      const domains = (Array.isArray(data.domains) ? data.domains : []) as Array<Record<string, unknown>>;
      if (domains.length === 0) {
        console.log('（无域包——bundled-domains/<域>/domain.json 新建）');
        return;
      }
      for (const d of domains) {
        const recipes = Array.isArray(d.recipes) ? (d.recipes as string[]).join(',') : '';
        // 服务端 1.5.1 起返回 kind/name/recipes/subagents/signalCount/acceptance
        // （skills 字段已删）——读 subagents，不是 skills。
        const subagents = Array.isArray(d.subagents) ? (d.subagents as string[]).join(',') : '';
        console.log(`- ${String(d.kind)}（${String(d.name)}）  类型:${recipes || '无'}  subagents:${subagents || '无'}  信号:${String(d.signalCount ?? 0)} 条`);
      }
      return;
    }
    if (action === 'check') {
      const one = data.kind ? data : undefined; // 单域形态
      const domains = one
        ? [one]
        : (Array.isArray(data.domains) ? (data.domains as Array<Record<string, unknown>>) : []);
      for (const d of domains) {
        const ok = d.ok === true;
        console.log(`${ok ? '✓' : '✗'} ${String(d.kind)}（${String(d.name)}）`);
        const issues = Array.isArray(d.issues) ? (d.issues as Array<Record<string, unknown>>) : [];
        for (const i of issues) {
          console.log(`    ${i.level === 'error' ? '✗' : '⚠'} ${String(i.message)}`);
        }
        const acc = Array.isArray(d.acceptance) ? (d.acceptance as string[]) : [];
        if (acc.length) {
          console.log('    验收清单:');
          for (const a of acc) console.log(`      · ${a}`);
        }
      }
      return;
    }
  }
  // Research（安全研究员版 P1 D1）——agent 是主要读者：log 打一行确认
  // （带事件 id），list 一行一个事件（taskKind/outcome/bugClass + summary + 轨迹指针）。
  if (group === 'research') {
    const data = (result.data as Record<string, unknown>) ?? {};
    if (action === 'log') {
      const ev = (data.event ?? {}) as Record<string, unknown>;
      console.log(`✓ 已记录研究事件 #${String(ev.id ?? '?')}（${String(ev.taskKind ?? '')} / ${String(ev.outcome ?? '')}）`);
      return;
    }
    if (action === 'list') {
      const results = (Array.isArray(data.results) ? data.results : []) as Array<Record<string, unknown>>;
      if (results.length === 0) {
        console.log('（无研究事件）');
        return;
      }
      for (const r of results) {
        const date = typeof r.ts === 'number' ? new Date(r.ts).toISOString().slice(0, 10) : '?';
        const bug = typeof r.bugClass === 'string' && r.bugClass ? ` [${r.bugClass}]` : '';
        const traj = typeof r.trajectoryRef === 'string' && r.trajectoryRef ? `  轨迹：${r.trajectoryRef}` : '';
        console.log(`- [${String(r.taskKind)}/${String(r.outcome)}]${bug} ${String(r.summary)}${traj}  <#${String(r.id)} | ${date}>`);
      }
      return;
    }
  }
// Intel（1.1.2）——update 打印一行摘要（含警告）；status 打印索引水位
  // 与计数；未初始化时给明确指引（agent 读得到下一步）。
  if (group === 'intel') {
    const data = (result.data as Record<string, unknown>) ?? {};
    if (action === 'update') {
      const r = (data.result ?? {}) as Record<string, unknown>;
      const pruned = (Number(r.prunedByWindow) || 0) + (Number(r.prunedBySize) || 0);
      console.log(`✓ 情报索引已更新 mode=${String(r.mode)} nvd+${String(r.nvdAdded)} exploits=${String(r.exploitCount)} nuclei=${String(r.nucleiCount)} pruned=${pruned} 更新于 ${String(r.lastUpdateAt ?? '').slice(0, 10)}`);
      const warnings = Array.isArray(r.warnings) ? (r.warnings as string[]) : [];
      for (const w of warnings) console.log(`  ⚠ ${w}`);
      return;
    }
    if (action === 'status') {
      const s = (data.status ?? {}) as Record<string, unknown>;
      if (s.dbExists !== true) {
        console.log('情报索引尚未构建。运行 zhishi intel update 初始化。');
        return;
      }
      const mb = Number(s.dbFileSizeBytes) > 0 ? ` ${(Number(s.dbFileSizeBytes) / 1024 / 1024).toFixed(1)}MB` : '';
      console.log(`mode=${String(s.mode)}  更新于 ${String(s.lastUpdateAt ?? '?').slice(0, 10)}  cves=${String(s.cveCount)}  exploits=${String(s.exploitCount)}  nuclei=${String(s.nucleiCount)}${mb}`);
      console.log(`nvdWatermark=${String(s.nvdWatermark ?? '（无——下次 update 做全量回填）')}`);
      return;
    }
  }
// term（AI 驱动内嵌终端）——AI 是主要读者：open 把 id 显眼
  // 打印（后续每条命令都要带它）；read 原样输出内容、不加任何装饰，
  // 因为那就是给 AI 看的终端输出。write/close 落到通用 ✓ 确认。
  if (group === 'term') {
    const data = (result.data as Record<string, unknown>) ?? {};
    if (action === 'open') {
      console.log(`terminalId: ${String(data.terminalId ?? '')}`);
      if (typeof data.envTag === 'string' && data.envTag) console.log(`envTag: ${data.envTag}`);
      return;
    }
    if (action === 'list') {
      // AI 是主要读者：一行一个终端，envTag 缺省视为 host（D14 边界标记）。
      const terminals = Array.isArray(data.terminals) ? data.terminals : [];
      for (const t of terminals) {
        const term = t as Record<string, unknown>;
        console.log(`${String(term.terminalId ?? '')}  env=${String(term.envTag ?? 'host')}`);
      }
      return;
    }
    if (action === 'read') {
      if (typeof data.text === 'string') process.stdout.write(data.text);
      if (data.closed) console.error('[term] terminal already closed — 该终端已退出，请勿再 write');
      return;
    }
  }
  // auto-run（1.7.7）：AI 与人是双读者——start 显眼打印 id + loopSessionId；
  // list 一行一 run。
  if (group === 'auto-run') {
    const data = (result.data as Record<string, unknown>) ?? {};
    if (action === 'start') {
      console.log(`run: ${String(data.id ?? '')}`);
      console.log(`loopSessionId: ${String(data.loopSessionId ?? '')}`);
      return;
    }
    if (action === 'list') {
      const records = Array.isArray(data.records) ? (data.records as Array<Record<string, unknown>>) : [];
      if (records.length === 0) {
        console.log('（无 auto run 记录）');
        return;
      }
      for (const r of records) {
        const reason = typeof r.pauseReason === 'string' && r.pauseReason ? `  原因: ${r.pauseReason}` : '';
        const budget = (r.budget ?? {}) as { kind?: string; limit?: number; spent?: number };
        const spent = typeof budget.spent === 'number' ? budget.spent : 0;
        const limit = typeof budget.limit === 'number' ? budget.limit : 0;
        const budgetStr = limit > 0 ? `  budget=${spent.toFixed(0)}/${limit} ${budget.kind}` : '';
        console.log(`- ${String(r.status)}  ${String(r.id)}  「${String(r.name)}」  env=${String(r.envKey)}  turns=${String(r.turns ?? 0)}${budgetStr}${reason}`);
      }
      return;
    }
    if (action === 'show') {
      const r = (data.record ?? {}) as Record<string, unknown>;
      if (Object.keys(r).length === 0) {
        console.log('（无记录）');
        return;
      }
      console.log(`id:       ${String(r.id ?? '')}`);
      console.log(`name:     ${String(r.name ?? '')}`);
      console.log(`status:   ${String(r.status ?? '')}`);
      console.log(`env:      ${String(r.envKey ?? '')}`);
      console.log(`turns:    ${String(r.turns ?? 0)}`);
      const budget = (r.budget ?? {}) as { kind?: string; limit?: number; spent?: number };
      if (budget.kind) {
        const spent = typeof budget.spent === 'number' ? budget.spent : 0;
        const limit = typeof budget.limit === 'number' ? budget.limit : 0;
        console.log(`budget:   ${spent.toFixed(0)} / ${limit} ${budget.kind}`);
      }
      console.log(`goal:     ${String(r.goal ?? '')}`);
      const criteria = Array.isArray(r.criteria) ? (r.criteria as unknown[]) : [];
      if (criteria.length > 0) {
        console.log(`criteria:`);
        for (const [i, c] of criteria.entries()) console.log(`  ${i + 1}. ${String(c)}`);
      }
      if (typeof r.stallPrompt === 'string' && r.stallPrompt) {
        console.log(`stall:    ${r.stallPrompt === 'off' ? '关闭' : r.stallPrompt}`);
      }
      const verification = r.verification as { command?: string; expectExitCode?: number; baselineEnvKey?: string } | undefined;
      if (verification?.command) {
        const baseline = verification.baselineEnvKey ? `; baseline env=${verification.baselineEnvKey}` : '';
        console.log(`verify:   ${verification.command}${baseline}`);
      }
      const decl = (r.declaration ?? {}) as { statement?: string; criteria?: string[]; evidenceRefs?: Array<number | string> };
      if (decl.statement) {
        console.log(`declaration: ${decl.statement}`);
        if (Array.isArray(decl.criteria) && decl.criteria.length > 0) {
          console.log(`  criteria: ${decl.criteria.join(' | ')}`);
        }
        if (Array.isArray(decl.evidenceRefs) && decl.evidenceRefs.length > 0) {
          console.log(`  evidence: ${decl.evidenceRefs.join(', ')}`);
        }
      }
      if (typeof r.pauseReason === 'string' && r.pauseReason) {
        console.log(`reason:   ${r.pauseReason}`);
      }
      console.log(`created:  ${String(r.createdAt ?? '')}`);
      console.log(`updated:  ${String(r.updatedAt ?? '')}`);
      return;
    }
    if (action === 'clear') {
      const removed = Array.isArray(data.removed) ? data.removed : [];
      console.log(`removed: ${removed.length > 0 ? removed.join(', ') : '（无终态记录）'}`);
      return;
    }
    // stop → 落到下方通用 ✓ 确认。
  }
  // claim（1.7.2 M5：会话记忆快照的人侧入口）
  if (group === 'claim') {
    const data = (result.data as Record<string, unknown>) ?? {};
    if (action === 'list') {
      const claims = Array.isArray(data.claims) ? (data.claims as Array<Record<string, unknown>>) : [];
      if (claims.length === 0) {
        console.log('（无 Claim——治理任务尚未覆盖本会话,或会话 id 不活跃）');
        return;
      }
      for (const c of claims) {
        const range = typeof c.lineStart === 'number' ? `  行 ${c.lineStart}-${c.lineEnd}` : '';
        const expired = typeof c.validTo === 'string' && Date.parse(c.validTo) < Date.now() ? ' [已过期]' : '';
        console.log(`- ${String(c.status)}  ${String(c.id)}  [${String(c.kind)}] ${String(c.text).slice(0, 120)}${expired}${range}`);
      }
      return;
    }
    if (action === 'forget') {
      console.log(`forgotten: ${String(data.id ?? '')}`);
      return;
    }
  }
  // 团队大脑鉴权管理（1.8.7 P1）：add 必须打 secret（只此一次）；list 打
  // enabled 状态 + token 元信息（无哈希）。enable/disable/revoke 落通用 ✓ 行。
  if (group === 'auth') {
    const data = (result.data as Record<string, unknown>) ?? {};
    if (action === 'list') {
      console.log(`auth: ${data.enabled ? '已启用（所有请求需 Bearer token）' : '未启用（默认回环零鉴权）'}`);
      const tokens = Array.isArray(data.tokens) ? (data.tokens as Array<Record<string, unknown>>) : [];
      if (tokens.length === 0) {
        console.log('（无 token——`zhishi auth add --name <名字> --role <readonly|operator|reviewer>` 创建）');
        return;
      }
      for (const t of tokens) {
        const lastUsed = typeof t.lastUsedAt === 'string' ? `  last-used ${t.lastUsedAt}` : '';
        console.log(`- ${String(t.id)}  ${String(t.name)}  [${String(t.role)}]  created ${String(t.createdAt)}${lastUsed}`);
      }
      return;
    }
    if (action === 'add') {
      console.log(`✓ token 已创建: ${String(data.id ?? '')}  ${String(data.name ?? '')}  [${String(data.role ?? '')}]`);
      console.log(`secret: ${String(data.secret ?? '')}`);
      console.log('⚠ secret 仅此一次显示（服务端只存 SHA-256 哈希）——请立即保存；客户端经 --token / ZHISHI_TOKEN 携带。');
      return;
    }
  }
  // Generic success output
  const symbol = '\u2713'; // ✓
  const hint = result.hint ? ` ${result.hint}` : '';
  const id = (result.data as Record<string, unknown>)?.id ?? '';
  console.log(`${symbol} ${action} ${id}${hint}`);
}
/**
 * Format output for `task create-from-alignment` (and eventually `task create-direct`).
 *
 * AI scripts need at minimum the `task_id` of the newly minted task so they
 * can call `task run <id>` next. Also surfaces `docs_path` because the AI
 * often wants to tell the human "I wrote the task docs to X" and having
 * that string in the CLI output saves a re-lookup.
 *
 * Plaintext shape deliberately mirrors what `--json` produces so readers
 * can mentally switch between the two without re-learning fields:
 *
 *   ✓ Task created
 *     task_id:   <uuid>
 *     name:      <string>
 *     docs_path: ~/.zhishi/tasks/<uuid>/
 *     next:      zhishi task run <uuid>
 */
function printTaskCreateResult(data: Record<string, unknown>): void {
  // Handler returns { task, dispatched?, runResult? } — `task` is the full
  // Task record; `dispatched/runResult` appear when the caller passed --run.
  const task = (data?.task as Record<string, unknown>) ?? data;
  const id = String(task?.id ?? '');
  const name = String(task?.name ?? '');
  let displayDocs: string;
  if (REMOTE) {
    // 远端模式（R5 审计 #2）：tasks 落在服务器盘上，本机 getZhiShiDataDir()
    // 拼出的路径是错的——远端只标形态 + 归属，不展示本机数据目录（直接读写
    // 等 P4 文件传输）。
    displayDocs = `~/.zhishi/tasks/${id}/（远端 sidecar 本机路径——本机不可直接读写）`;
  } else {
    const dataDir = getZhiShiDataDir();
    const absDocs = `${dataDir}/tasks/${id}/`;
    const home = homedir();
    displayDocs = absDocs.startsWith(home)
      ? `~${absDocs.slice(home.length)}`
      : absDocs;
  }
console.log('\u2713 Task created');
  if (id) console.log(`  task_id:   ${id}`);
  if (name) console.log(`  name:      ${name}`);
  console.log(`  docs_path: ${displayDocs}`);
// Surface which model override actually landed on the
  // persisted task (read from the server-returned Task record, not echoed
  // from the request). Visible here — not buried in --json — because the AI
  // needs to confirm "the override I specified stuck" before dispatching.
  // A mismatch between `overridesRequested` and `overridden` indicates the
  // server silently dropped a field, which the AI should flag to the user.
  const overridden = (data?.overridden as string[] | undefined) ?? [];
  const overridesRequested = (data?.overridesRequested as string[] | undefined) ?? [];
  const overrides = (data?.overrides as Record<string, unknown> | undefined) ?? {};
  if (overridden.length > 0) {
    console.log(`  overrides: ${overridden.join(', ')}`);
    for (const field of overridden) {
      const v = overrides[field];
      if (v !== null && v !== undefined && v !== '') {
        const display = typeof v === 'object' ? JSON.stringify(v) : String(v);
        console.log(`    ${field.padEnd(14)} = ${display}`);
      }
    }
  } else {
    console.log('  overrides: (none — inherits workspace defaults)');
  }
  // Drift warning: requested override didn't reach the persisted task.
  const droppedFields = overridesRequested.filter(f => !overridden.includes(f));
  if (droppedFields.length > 0) {
    console.log('');
    console.log(`  \u26A0 warning: requested overrides were NOT persisted: ${droppedFields.join(', ')}`);
    console.log('    This likely indicates a server-side deserialization gap — please report.');
  }
const nextSteps = data?.nextSteps as Record<string, string> | undefined;
  const dispatch = nextSteps?.dispatch ?? (id ? `zhishi task run ${id}` : '');
  if (dispatch) console.log(`  next:      ${dispatch}`);
// If --run was bundled with create, the backend also dispatched; echo
  // the dispatch summary inline so the caller sees both in one output.
  const runResult = data?.runResult as Record<string, unknown> | undefined;
  if (runResult) {
    console.log('');
    printTaskDispatchResult('run', runResult);
  }
}
/**
 * Format `zhishi env engines` output (P1 E1): one line per engine
 * (✓ + version / ✗ + install guidance) plus the aggregate has* summary.
 */
function printEnvEngines(data: Record<string, unknown>): void {
  const engines = (data.engines as Array<Record<string, unknown>> | undefined) ?? [];
  for (const engine of engines) {
    const mark = engine.available ? '✓' : '✗';
    const version = engine.version ? `  ${String(engine.version)}` : '';
    console.log(`${mark} ${String(engine.kind)}${version}`);
    if (!engine.available && engine.guidance) {
      console.log(`    → ${String(engine.guidance)}`);
    } else if (engine.available && engine.detail) {
      console.log(`    ${String(engine.detail)}`);
    }
  }
  console.log('');
  const yn = (v: unknown) => (v ? 'yes' : 'no');
  console.log(
    `container engine: ${yn(data.hasContainerEngine)}   hypervisor: ${yn(data.hasHypervisor)}   ssh: ${yn(data.hasSsh)}`,
  );
}
/**
 * Format `zhishi env list` output (P1 E3): one row per named environment —
 * id / kind / 接入目标 / user。target 按 kind 取：ssh→host、docker→container、
 * vm→vmName（有 address 时附上）。
 */
function printEnvList(environments: Array<Record<string, unknown>>): void {
  const pad = (s: string, n: number) => s.padEnd(n);
  if (environments.length === 0) {
    console.log('(no environments — add one: zhishi env add --kind ssh --id <id> --host <host>)');
    return;
  }
  console.log(pad('ID', 18) + pad('KIND', 9) + pad('TARGET', 30) + 'USER');
  for (const env of environments) {
    const kind = String(env.kind ?? '');
    const target = kind === 'local'
      ? '(Windows 宿主本机)'
      : kind === 'vm'
      ? `${String(env.vmName ?? '')}${env.address ? ` (${String(env.address)})` : ''}`
      : String(env.host ?? env.container ?? '');
    console.log(
      pad(String(env.id ?? ''), 18) + pad(kind, 9) + pad(target, 30) + String(env.user ?? ''),
    );
  }
}
/** 1.8.7 P3b `zhishi line list`：一行一线——* = 调用方当前线;归属
 *  (shared / 私有 owner / legacy 旧线)+ live/busy 标记。 */
function printLineList(lines: Array<Record<string, unknown>>): void {
  const pad = (s: string, n: number) => s.padEnd(n);
  if (lines.length === 0) {
    console.log('(no lines — 环境选定后首个 turn 开线；zhishi env list 看环境)');
    return;
  }
  console.log('  ' + pad('LOOP-SESSION', 40) + pad('ENV', 22) + pad('LINE', 18) + 'STATE');
  for (const line of lines) {
    const marker = line.active === true ? '*' : ' ';
    const ownership = line.shared === true
      ? 'shared'
      : typeof line.owner === 'string' && line.owner
        ? `private:${String(line.owner)}`
        : 'legacy(归属未知)';
    const state = [line.live === true ? 'live' : '', line.busy === true ? 'busy' : '']
      .filter(Boolean)
      .join(',');
    console.log(
      `${marker} ${pad(String(line.loopSessionId ?? ''), 40)}${pad(String(line.envKey ?? ''), 22)}${pad(ownership, 18)}${state}`,
    );
  }
}
/**
 * Format `zhishi env recipes` output (P1 E4): one row per recipe —
 * id / base / 状态（✓ valid / ✗ + invalid 原因）/ 工具清单。
 */
function printEnvRecipes(recipes: Array<Record<string, unknown>>, root?: string): void {
  const pad = (s: string, n: number) => s.padEnd(n);
  if (recipes.length === 0) {
    console.log(`(no environment recipes${root ? ` under ${root}` : ''} — 环境类型随 bundled-environments 播种)`);
    return;
  }
  console.log(pad('ID', 18) + pad('BASE', 8) + pad('OK', 4) + 'TOOLS');
  for (const recipe of recipes) {
    const tools = Array.isArray(recipe.tools) ? (recipe.tools as string[]).join(', ') : '';
    console.log(
      pad(String(recipe.id ?? ''), 18) + pad(String(recipe.base ?? '?'), 8) + pad(recipe.valid ? '✓' : '✗', 4) + tools,
    );
    if (!recipe.valid && Array.isArray(recipe.invalidReasons)) {
      for (const reason of recipe.invalidReasons as string[]) {
        console.log(`    → ${reason}`);
      }
    }
  }
}
/**
 * Format `zhishi env ps` output (P1 E4): one row per running instance —
 * 容器短 id / 实例名 / 配方 / workspace / status。
 */
function printEnvInstances(instances: Array<Record<string, unknown>>): void {
  const pad = (s: string, n: number) => s.padEnd(n);
  if (instances.length === 0) {
    console.log('(no running environment instances — start one: zhishi env up <recipe>)');
    return;
  }
  console.log(pad('ID', 15) + pad('NAME', 30) + pad('DRIVER', 8) + pad('RECIPE', 16) + pad('STATUS', 18) + 'WORKSPACE');
  for (const inst of instances) {
    console.log(
      pad(String(inst.id ?? ''), 15)
      + pad(String(inst.name ?? ''), 30)
      + pad(String(inst.driver ?? 'docker'), 8)
      + pad(String(inst.recipe ?? ''), 16)
      + pad(String(inst.status ?? ''), 18)
      + String(inst.workspace ?? ''),
    );
  }
}
/**
 * Format `zhishi env discover` output（D28 只读发现面）：三个分区——
 * docker 容器（含已退出）/ docker 镜像（1.5.10 新增：zhishi-env-* 镜像逐行
 * recipeId + 镜像名，「本机已有」接入镜像）/ VM（vmware/hyperv/vbox 全量）。
 * 空分区打印「（无）」而非静默——agent 读得到「该侧确实扫过但没有」。
 */
function printEnvDiscover(data: {
  docker?: Array<Record<string, unknown>>;
  images?: Array<Record<string, unknown>>;
  vm?: Array<Record<string, unknown>>;
}): void {
  const docker = data.docker ?? [];
  const images = data.images ?? [];
  const vm = data.vm ?? [];
  console.log('docker 容器（仅展示——1.5.10 起容器不可认领，环境由镜像派生）:');
  if (docker.length === 0) {
    console.log('  （无）');
  }
  for (const c of docker) {
    const managed = c.managed === true ? '  (zhishi 管理)' : '';
    console.log(`  ${String(c.id ?? '')}  ${String(c.name ?? '')}  ${String(c.image ?? '')}  ${String(c.status ?? '')}${managed}`);
  }
  console.log('docker 镜像（zhishi-env-*）:');
  if (images.length === 0) {
    console.log('  （无）');
  }
  for (const img of images) {
    console.log(`  ${String(img.recipeId ?? '')}  ${String(img.name ?? img.image ?? '')}`);
  }
  console.log('VM:');
  if (vm.length === 0) {
    console.log('  （无）');
  }
  for (const v of vm) {
    console.log(`  ${String(v.driver ?? '')}  ${String(v.name ?? '')}  ${String(v.state ?? '')}`);
  }
}
/**
 * Format `zhishi agent show <id>` output.
 *
 * Exposes the resolved defaults an AI would need to decide whether a task
 * override is meaningful or a no-op. Keys are printed one-per-line with
 * `(inherits provider / workspace default)` for null/empty values so the
 * reader doesn't have to guess what an absent field means.
 */
function printAgentShow(data: Record<string, unknown>): void {
  if (!data) {
    console.log('No agent data.');
    return;
  }
  console.log(`Agent:       ${String(data.name ?? '')}`);
  console.log(`  id:        ${String(data.id ?? '')}`);
  console.log(`  enabled:   ${data.enabled ? 'yes' : 'no'}`);
  if (data.workspacePath) console.log(`  workspace: ${String(data.workspacePath)}`);
  const channelCount = data.channelCount;
  if (typeof channelCount === 'number') console.log(`  channels:  ${channelCount}`);
  console.log('');
  console.log('Effective defaults:');
  const defaults = (data.effectiveDefaults as Record<string, unknown>) ?? {};
  const fmt = (v: unknown): string => {
    if (v === null || v === undefined || v === '') return '(inherits default)';
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
  };
  console.log(`  runtime:        ${fmt(defaults.runtime)}`);
  console.log(`  model:          ${fmt(defaults.model)}`);
  console.log(`  permissionMode: ${fmt(defaults.permissionMode)}`);
  console.log(`  providerId:     ${fmt(defaults.providerId)}`);
  if (defaults.runtimeConfig) {
    console.log(`  runtimeConfig:  ${JSON.stringify(defaults.runtimeConfig)}`);
  }
  console.log('');
}
/**
 * Format output for `task run` / `task rerun`.
 *
 * Answers the "what will this actually run on?" question so the AI caller
 * can relay engine/model back to the human in chat. `runtime` and `model`
 * are read from the updated Task record — both can be null/undefined
 * (meaning "use agent default" / "use provider default"); we explicitly
 * label that case rather than hiding it.
 */
function printTaskDispatchResult(
  action: string,
  data: Record<string, unknown>,
): void {
  const task = (data?.task as Record<string, unknown>) ?? data;
  const id = String(task?.id ?? '');
  const runtime = (task?.runtime as string) || 'builtin';
  const model = (task?.model as string) || '(agent default)';
console.log(`\u2713 Task ${action === 'rerun' ? 'redispatched' : 'dispatched'}`);
  if (id) console.log(`  task_id:  ${id}`);
  console.log(`  runtime:  ${runtime}`);
  console.log(`  model:    ${model}`);
}
function printModelList(providers: Array<Record<string, unknown>>): void {
  if (!providers || providers.length === 0) {
    console.log('No model providers configured.');
    return;
  }
  const pad = (s: string, n: number) => s.padEnd(n);
  console.log(pad('ID', 24) + pad('Status', 12) + 'Name');
  for (const p of providers) {
    // Disabled providers retain their verify status but the disabled label
    // overrides — they can't be used until re-enabled in Settings.
    const status = p.enabled === false ? 'disabled' : String(p.status);
    console.log(pad(String(p.id), 24) + pad(status, 12) + String(p.name));
    // 模型目录（预设 ∪ set-key 拉取发现）。聚合平台 /models 可达数百条，
    // 展示前 8 条 + 总数，完整目录走 admin API 的 model/list models 字段。
    const models = Array.isArray(p.models) ? (p.models as Array<Record<string, unknown>>) : [];
    if (models.length > 0) {
      const MAX_SHOWN = 8;
      const shown = models.slice(0, MAX_SHOWN).map(m => String(m.model)).join(', ');
      const suffix = models.length > MAX_SHOWN ? ` … (+${models.length - MAX_SHOWN})` : '';
      console.log(pad('', 24) + pad('', 12) + `  ${shown}${suffix}`);
    }
  }
}
function printAgentList(agents: Array<Record<string, unknown>>): void {
  if (!agents || agents.length === 0) {
    console.log('No agents configured.');
    return;
  }
  const pad = (s: string, n: number) => s.padEnd(n);
  console.log(pad('ID', 38) + pad('Status', 10) + pad('Channels', 10) + 'Name');
  for (const a of agents) {
    const status = a.enabled ? 'enabled' : 'disabled';
    console.log(pad(String(a.id).slice(0, 36), 38) + pad(status, 10) + pad(String(a.channelCount), 10) + String(a.name));
  }
}
function printStatus(data: Record<string, unknown>): void {
  console.log(`Default provider: ${data.defaultProvider}`);
  console.log(`Agents: ${data.agents}`);
}
function printTaskList(tasks: Array<Record<string, unknown>>): void {
  if (!tasks || tasks.length === 0) {
    console.log('(no tasks)');
    return;
  }
  console.log(`Tasks (${tasks.length}):`);
  for (const t of tasks) {
    const status = String(t.status ?? '?');
    const mode = String(t.executionMode ?? 'once');
    const origin = String(t.dispatchOrigin ?? 'direct');
    console.log(`  ${t.id}  [${status}]  ${t.name}`);
    const deps = Array.isArray(t.dependsOn) ? (t.dependsOn as string[]) : [];
    console.log(
      `     mode=${mode}  origin=${origin}  workspace=${t.workspaceId}  sessions=${
        Array.isArray(t.sessionIds) ? (t.sessionIds as string[]).length : 0
      }${deps.length > 0 ? `  deps=${deps.join(',')}` : ''}`,
    );
  }
}
function printTaskDetail(task: Record<string, unknown>): void {
  if (!task) {
    console.log('(task not found)');
    return;
  }
// Identity + top-line state
  console.log(`Task: ${task.name ?? '(unnamed)'}`);
  console.log(`  ID:             ${task.id}`);
  const statusLine = String(task.status ?? '?');
  const updatedAt = typeof task.updatedAt === 'number' ? new Date(task.updatedAt).toISOString() : undefined;
  console.log(`  Status:         ${statusLine}${updatedAt ? ` (updated ${updatedAt})` : ''}`);
  console.log(`  Executor:       ${task.executor ?? '?'}`);
  console.log(`  Execution mode: ${task.executionMode ?? '?'}`);
  console.log(`  Dispatch:       ${task.dispatchOrigin ?? '?'}`);
  if (task.workspacePath || task.workspaceId) {
    console.log(`  Workspace:      ${task.workspacePath ?? task.workspaceId}`);
  }
  if (task.description) console.log(`  Description:    ${task.description}`);
  if (task.runMode) console.log(`  Run mode:       ${task.runMode}`);
  if (task.runtime) console.log(`  Runtime:        ${task.runtime}`);
  if (task.model) console.log(`  Model override: ${task.model}`);
  if (task.permissionMode) console.log(`  Permission:     ${task.permissionMode}`);
  if (Array.isArray(task.dependsOn) && (task.dependsOn as string[]).length > 0) {
    console.log(`  Depends on:     ${(task.dependsOn as string[]).join(', ')}`);
  }
  if (Array.isArray(task.tags) && (task.tags as string[]).length > 0) {
    console.log(`  Tags:           ${(task.tags as string[]).join(', ')}`);
  }
// Docs paths — the highlight of `task get`. AI consumers read these
  // files with standard Read/Edit/Write tools; there are no separate
  // `show-doc` / `write-doc` CLIs (removed v0.1.69+).
  const docs = task.docs as Record<string, string | undefined> | undefined;
  if (docs) {
    console.log('\nDocs (read/edit/write these directly — they are YOUR workspace):');
    if (docs.dir) console.log(`  Dir:            ${docs.dir}`);
    if (docs.taskMd) console.log(`  task.md:        ${docs.taskMd}`);
    if (docs.verifyMd) console.log(`  verify.md:      ${docs.verifyMd}`);
    if (docs.progressMd) console.log(`  progress.md:    ${docs.progressMd}`);
    if (docs.alignmentMd) console.log(`  alignment.md:   ${docs.alignmentMd}`);
  }
// Schedule — only for scheduled / recurring / loop tasks
  const mode = String(task.executionMode ?? 'once');
  if (mode !== 'once') {
    console.log('\nSchedule:');
    if (task.cronExpression) {
      console.log(
        `  Cron:           ${task.cronExpression}${task.cronTimezone ? ` (${task.cronTimezone})` : ''}`,
      );
    } else if (task.intervalMinutes) {
      console.log(`  Interval:       every ${task.intervalMinutes} minute(s)`);
    } else if (task.dispatchAt) {
      const when = typeof task.dispatchAt === 'number' ? new Date(task.dispatchAt).toISOString() : String(task.dispatchAt);
      console.log(`  Dispatch at:    ${when}`);
    }
    if (task.lastExecutedAt) {
      const last = typeof task.lastExecutedAt === 'number' ? new Date(task.lastExecutedAt).toISOString() : String(task.lastExecutedAt);
      console.log(`  Last executed:  ${last}`);
    }
  }
// End conditions — when present, they're decision-relevant
  const end = task.endConditions as Record<string, unknown> | undefined;
  if (end && (end.deadline || end.maxExecutions || end.aiCanExit === false)) {
    console.log('\nEnd conditions:');
    if (end.deadline) {
      const dl = typeof end.deadline === 'number' ? new Date(end.deadline).toISOString() : String(end.deadline);
      console.log(`  Deadline:       ${dl}`);
    }
    if (end.maxExecutions) console.log(`  Max executions: ${end.maxExecutions}`);
    if (end.aiCanExit === false) console.log(`  AI can exit:    no (must run to end conditions)`);
  }
// Sessions
  const sessionIds = Array.isArray(task.sessionIds) ? (task.sessionIds as string[]) : [];
  if (sessionIds.length > 0) {
    console.log(`\nSessions:         ${sessionIds.join(', ')} (${sessionIds.length} total)`);
  }
// Recent status changes — last 5, with counter
  const hist = task.statusHistory as Array<Record<string, unknown>> | undefined;
  if (hist && hist.length > 0) {
    const last5 = hist.slice(-5);
    console.log(`\nRecent changes (${last5.length} of ${hist.length}):`);
    for (const h of last5) {
      const at = typeof h.at === 'number' ? new Date(h.at).toISOString() : String(h.at ?? '');
      const actor = String(h.actor ?? '?');
      const source = h.source ? `/${h.source}` : '';
      const from = h.from ?? '—';
      const msg = h.message ? `   "${h.message}"` : '';
      console.log(`  ${at}  ${actor}${source}  ${from} → ${h.to}${msg}`);
    }
  }
// Footer — next-step hints so the AI / user doesn't have to guess
  console.log('\nNext steps:');
  console.log('  zhishi task update-status <id> <status> [--message ...]  # transition state machine');
  console.log('  zhishi task run <id>                                     # dispatch immediately');
  console.log('  zhishi task rerun <id>                                   # re-arm stopped/blocked task');
  console.log('  zhishi task --help                                       # full Task CLI reference');
}
function formatObject(obj: Record<string, unknown> | undefined, indent = '  '): string {
  if (!obj) return `${indent}(empty)`;
  return Object.entries(obj)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => {
      if (Array.isArray(v)) return `${indent}${k}: ${v.join(' ')}`;
      if (typeof v === 'object') return `${indent}${k}: ${JSON.stringify(v)}`;
      return `${indent}${k}: ${v}`;
    })
    .join('\n');
}
// ---------------------------------------------------------------------------
// Command routing
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Expert（1.2.1 专家知识层）——命令组
// ---------------------------------------------------------------------------
//
// 编辑器往返 / 逐条审批是多步交互链路，不是「一次 API 调用」，所以整组不进
// 通用 buildRoute / callApi / printResult 管线，由 runExpertCommand 自处理
// （jsonMode 时原样打印 API 响应）。编辑部逻辑在 ./expert-edit（依赖注入可测）。
type ExpertApiResult = Record<string, unknown>;
/** 打印错误并返回失败结果（main 据 success=false 置退出码 1）。 */
function expertFail(error: string): ExpertApiResult {
  console.error(`Error: ${error}`);
  return { success: false, error };
}
/** 打印 API 结果：json 模式原样输出；人类模式失败打 Error、成功走 printHuman。 */
function printExpertApiResult(
  res: ExpertApiResult,
  jsonMode: boolean,
  printHuman: (data: Record<string, unknown>) => void,
): ExpertApiResult {
  if (jsonMode) {
    console.log(JSON.stringify(res, null, 2));
    return res;
  }
  if (!res.success) {
    console.error(`Error: ${String(res.error ?? 'unknown error')}`);
    return res;
  }
  printHuman((res.data ?? {}) as Record<string, unknown>);
  return res;
}
/** 普通回显输入（reviewer、审批动作选择）。非 TTY 返回空串——调用方按「未提供」处理。 */
function promptLine(question: string): Promise<string> {
  if (!process.stdin.isTTY) return Promise.resolve('');
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}
/** 编辑器校验失败后的「重新编辑？(y/n)」决策（expertEditRoundTrip 的 confirmRetry）。 */
async function confirmRetryExpertEdit(): Promise<boolean> {
  const ans = (await promptLine('重新编辑？(y/n) ')).trim().toLowerCase();
  return ans === 'y' || ans === 'yes';
}
/** 解析编辑器文件 + 服务端同款单点校验（provenance 由通道固定，不接受文件输入）。 */
function validateExpertDoc(raw: string, provenance: unknown, sourceEventId?: number): ValidateResult {
  const parsed = parseExpertDoc(raw);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  return validateEntry({ ...parsed.fields, content: parsed.content, provenance, sourceEventId });
}
/** 解析正整数 id 参数（容许 "#5" 写法——research_log 结案提示里的 promote 命令带 #）；非法时打印 usage 并返回 null（调用方返回失败结果即可，勿重复打印）。 */
function parseExpertIdArg(raw: string | undefined, usage: string): number | null {
  const id = Number(raw?.replace(/^#/, ''));
  if (raw === undefined || !Number.isInteger(id) || id <= 0) {
    console.error(`Error: ${usage}`);
    return null;
  }
  return id;
}
/** 条目/草稿全文打印（show / review 逐条展示共用；草稿无 enabled 字段，缺省不显示）。 */
function printExpertEntryFull(e: Record<string, unknown>): void {
  const id = e.id !== undefined ? `#${String(e.id)} ` : '';
  console.log(`${id}[${String(e.domain)}/${String(e.kind)}] ${String(e.title)}`);
  const reviewer = `reviewer=${e.reviewer ? String(e.reviewer) : '—'}`;
  const tags = typeof e.tags === 'string' && e.tags ? `  tags=${e.tags}` : '';
  const src = e.sourceEventId ? `  sourceEvent=#${String(e.sourceEventId)}` : '';
  console.log(`provenance=${String(e.provenance)}  ${reviewer}${tags}${src}`);
  if (typeof e.createdVia === 'string' && e.createdVia) console.log(`createdVia=${e.createdVia}`);
  if (typeof e.updatedAt === 'number') console.log(`更新于 ${new Date(e.updatedAt).toISOString()}`);
  console.log(`\n适用条件：\n${String(e.applicability)}\n\n判据：\n${String(e.criteria)}\n\n正文：\n${String(e.content)}`);
}
/** 草稿一行摘要（非 TTY review 列表）。 */
function printExpertDraftRows(drafts: Array<Record<string, unknown>>): void {
  if (drafts.length === 0) {
    console.log('（无待审草稿）');
    return;
  }
  for (const d of drafts) {
    const date = typeof d.createdAt === 'number' ? new Date(d.createdAt).toISOString().slice(0, 10) : '?';
    console.log(`#${String(d.id)}  [${String(d.domain)}/${String(d.kind)}]  ${String(d.title)}  via=${String(d.createdVia ?? '?')}  ${date}`);
  }
}
async function runExpertCommand(
  action: string,
  rest: string[],
  flags: Record<string, unknown>,
  jsonMode: boolean,
): Promise<ExpertApiResult> {
  const flagStr = (v: unknown): string | undefined =>
    typeof v === 'string' && v.trim() ? v.trim() : undefined;
  if (action === 'list') {
    const domain = flagStr(flags.domain);
    const kind = flagStr(flags.kind);
    const provenance = flagStr(flags.provenance);
    if (domain !== undefined && !isResearchTaskKind(domain)) {
      return expertFail(`--domain 非法 "${domain}"（允许：${RESEARCH_TASK_KINDS.join(' / ')}）`);
    }
    if (kind !== undefined && !(EXPERT_ENTRY_KINDS as readonly string[]).includes(kind)) {
      return expertFail(`--kind 非法 "${kind}"（允许：${EXPERT_ENTRY_KINDS.join(' / ')}）`);
    }
    if (provenance !== undefined && !(EXPERT_PROVENANCES as readonly string[]).includes(provenance)) {
      return expertFail(`--provenance 非法 "${provenance}"（允许：${EXPERT_PROVENANCES.join(' / ')}）`);
    }
    const res = await callApi('expert/list', { domain, kind, provenance });
    return printExpertApiResult(res, jsonMode, (data) => {
      const entries = (Array.isArray(data.entries) ? data.entries : []) as Array<Record<string, unknown>>;
      if (entries.length === 0) {
        console.log('（无专家知识条目）');
        return;
      }
      for (const e of entries) {
        const disabled = e.enabled === false ? '  (disabled)' : '';
        console.log(`#${String(e.id)}  [${String(e.domain)}/${String(e.kind)}]  ${String(e.title)}  reviewer=${e.reviewer ? String(e.reviewer) : '—'}  provenance=${String(e.provenance)}${disabled}`);
        if (typeof e.contentPreview === 'string' && e.contentPreview) console.log(`    ${e.contentPreview}`);
      }
    });
  }
  if (action === 'show') {
    const id = parseExpertIdArg(rest[0], 'usage: zhishi expert show <id>');
    if (id === null) return { success: false, error: 'usage' };
    const res = await callApi('expert/show', { id });
    return printExpertApiResult(res, jsonMode, (data) => {
      printExpertEntryFull((data.entry ?? {}) as Record<string, unknown>);
    });
  }
  if (action === 'history') {
    const id = parseExpertIdArg(rest[0], 'usage: zhishi expert history <id>');
    if (id === null) return { success: false, error: 'usage' };
    const res = await callApi('expert/history', { id, limit: flags.limit });
    return printExpertApiResult(res, jsonMode, (data) => {
      const history = (Array.isArray(data.history) ? data.history : []) as Array<Record<string, unknown>>;
      if (history.length === 0) {
        console.log('（无历史版本）');
        return;
      }
      for (const h of history) {
        const snap = (h.snapshot ?? {}) as Record<string, unknown>;
        const at = typeof h.replacedAt === 'number' ? new Date(h.replacedAt).toISOString() : '?';
        console.log(`#${String(h.historyId)}  ${at}  ${String(snap.title ?? '')}  hash=${String(snap.contentHash ?? '')}`);
      }
    });
  }
  if (action === 'rollback') {
    const id = parseExpertIdArg(rest[0], 'usage: zhishi expert rollback <id> [--historyId N]');
    if (id === null) return { success: false, error: 'usage' };
    const historyId = flags.historyId !== undefined ? Number(flags.historyId) : undefined;
    if (historyId !== undefined && (!Number.isInteger(historyId) || historyId <= 0)) {
      return expertFail('--historyId 必须是正整数');
    }
    const res = await callApi('expert/rollback', {
      id,
      ...(historyId !== undefined ? { historyId } : {}),
    });
    return printExpertApiResult(res, jsonMode, (data) => {
      printExpertEntryFull((data.entry ?? {}) as Record<string, unknown>);
    });
  }
  if (action === 'validate') {
    const id = parseExpertIdArg(rest[0], 'usage: zhishi expert validate <id> --task <taskId> --result pass|fail');
    if (id === null) return { success: false, error: 'usage' };
    const taskId = typeof flags.task === 'string' ? flags.task.trim() : '';
    const result = flags.result === 'pass' || flags.result === 'fail' ? flags.result : undefined;
    if (!taskId || !result) {
      return expertFail('usage: zhishi expert validate <id> --task <taskId> --result pass|fail [--note "..."]');
    }
    const res = await callApi('expert/validate', {
      id,
      taskId,
      result,
      ...(typeof flags.note === 'string' ? { note: flags.note } : {}),
    });
    return printExpertApiResult(res, jsonMode, (data) => {
      const s = (data.summary ?? {}) as { total?: number; passed?: number; failed?: number };
      console.log(`✓ 条目 #${id} 验证已记录：task=${taskId} ${result}；汇总 ${s.passed ?? 0}/${s.total ?? 0} pass, ${s.failed ?? 0} fail`);
    });
  }
  if (action === 'validations') {
    const id = parseExpertIdArg(rest[0], 'usage: zhishi expert validations <id>');
    if (id === null) return { success: false, error: 'usage' };
    const res = await callApi('expert/validations', { id });
    return printExpertApiResult(res, jsonMode, (data) => {
      const list = (Array.isArray(data.validations) ? data.validations : []) as Array<Record<string, unknown>>;
      const s = (data.summary ?? {}) as { total?: number; passed?: number; failed?: number };
      console.log(`汇总：${s.passed ?? 0}/${s.total ?? 0} pass, ${s.failed ?? 0} fail`);
      for (const v of list) {
        console.log(`#${String(v.id)}  ${String(v.taskId)}  ${String(v.result)}  ${v.by ? String(v.by) : '—'}`);
      }
    });
  }
  if (action === 'enable' || action === 'disable') {
    const id = parseExpertIdArg(rest[0], `usage: zhishi expert ${action} <id>`);
    if (id === null) return { success: false, error: 'usage' };
    const enabled = action === 'enable';
    // I3：启用门——至少一条验证且无失败；--force 跳过。
    if (enabled && !flags.force) {
      const check = await callApi('expert/validations', { id });
      if (check.success) {
        const s = (check.data as { summary?: { total?: number; failed?: number } } | undefined)?.summary;
        if (!s || !s.total || (s.failed ?? 0) > 0) {
          return expertFail(
            '启用前需要至少一条通过的验证且无失败；先 `zhishi expert validate <id> --task <taskId> --result pass`，或加 --force 跳过',
          );
        }
      }
    }
    const res = await callApi('expert/update', { id, enabled });
    return printExpertApiResult(res, jsonMode, (data) => {
      const entry = (data.entry ?? {}) as Record<string, unknown>;
      console.log(`✓ 条目 #${id} 已${enabled ? '启用' : '停用'}（enabled=${entry.enabled !== false}）`);
    });
  }
  if (action === 'rm') {
    const id = parseExpertIdArg(rest[0], 'usage: zhishi expert rm <id>');
    if (id === null) return { success: false, error: 'usage' };
    // builtin 条目服务端拒删（随包分发）——错误原样透传。
    const res = await callApi('expert/rm', { id });
    return printExpertApiResult(res, jsonMode, () => console.log(`✓ 条目 #${id} 已删除`));
  }
  if (action === 'search') {
    const query = rest.join(' ').trim() || flagStr(flags.query) || '';
    if (!query) return expertFail('usage: zhishi expert search <query> [--domain X]');
    const domain = flagStr(flags.domain);
    if (domain !== undefined && !isResearchTaskKind(domain)) {
      return expertFail(`--domain 非法 "${domain}"（允许：${RESEARCH_TASK_KINDS.join(' / ')}）`);
    }
    const res = await callApi('expert/search', { query, domain });
    return printExpertApiResult(res, jsonMode, (data) => {
      const results = (Array.isArray(data.results) ? data.results : []) as Array<Record<string, unknown>>;
      if (results.length === 0) {
        console.log('（无命中——专家知识库无相关条目；未命中≠不存在，标注库边界后继续）');
        return;
      }
      for (const e of results) {
        console.log(`#${String(e.id)}  [${String(e.domain)}/${String(e.kind)}]  ${String(e.title)}  reviewer=${e.reviewer ? String(e.reviewer) : '—'}  provenance=${String(e.provenance)}`);
        console.log(`    适用条件：${String(e.applicability)}`);
      }
    });
  }
  // --- 编辑器往返通道（crontab -e 模式）：未动/退出码非零/校验放弃均不落库 ---
  if (action === 'new') {
    const title = rest.join(' ').trim();
    if (!title) return expertFail('usage: zhishi expert new <标题> [--reviewer <审定人>]');
    const reviewer = flagStr(flags.reviewer);
    const doc = buildExpertDoc({ title, ...(reviewer ? { reviewer } : {}) }, '');
    const trip = await expertEditRoundTrip(doc, (raw) => validateExpertDoc(raw, 'user'), { confirmRetry: confirmRetryExpertEdit });
    if (trip.status !== 'ok') return expertFail(`未落库：${trip.reason}`);
    const v = validateExpertDoc(trip.raw, 'user');
    if (!v.ok) return expertFail(`校验失败：${v.errors.join('；')}`); // 理论不可达（round trip 已校验）
    const res = await callApi('expert/add', {
      domain: v.value.domain,
      kind: v.value.kind,
      title: v.value.title,
      applicability: v.value.applicability,
      content: v.value.content,
      criteria: v.value.criteria,
      reviewer: v.value.reviewer,
      tags: v.value.tags,
    });
    return printExpertApiResult(res, jsonMode, (data) => {
      const entry = (data.entry ?? {}) as Record<string, unknown>;
      console.log(`✓ 专家知识已入库 #${String(entry.id)}  [${String(entry.domain)}/${String(entry.kind)}] ${String(entry.title)}`);
    });
  }
  if (action === 'edit') {
    const id = parseExpertIdArg(rest[0], 'usage: zhishi expert edit <id>');
    if (id === null) return { success: false, error: 'usage' };
    const showRes = await callApi('expert/show', { id });
    if (!showRes.success) return printExpertApiResult(showRes, jsonMode, () => {});
    const entry = ((showRes.data as Record<string, unknown> | undefined)?.entry ?? {}) as Record<string, unknown>;
    const doc = buildExpertDoc({
      domain: String(entry.domain ?? ''),
      kind: String(entry.kind ?? ''),
      title: String(entry.title ?? ''),
      applicability: String(entry.applicability ?? ''),
      criteria: String(entry.criteria ?? ''),
      ...(entry.reviewer ? { reviewer: String(entry.reviewer) } : {}),
      ...(typeof entry.tags === 'string' && entry.tags ? { tags: entry.tags } : {}),
    }, String(entry.content ?? ''));
    // provenance 不可变（服务端 update 也沿用原值）；builtin 条目 reviewer 非必填。
    const provenance = entry.provenance;
    const srcId = typeof entry.sourceEventId === 'number' ? entry.sourceEventId : undefined;
    const trip = await expertEditRoundTrip(doc, (raw) => validateExpertDoc(raw, provenance, srcId), { confirmRetry: confirmRetryExpertEdit });
    if (trip.status !== 'ok') return expertFail(`未落库：${trip.reason}`);
    const v = validateExpertDoc(trip.raw, provenance, srcId);
    if (!v.ok) return expertFail(`校验失败：${v.errors.join('；')}`); // 理论不可达
    const res = await callApi('expert/update', {
      id,
      domain: v.value.domain,
      kind: v.value.kind,
      title: v.value.title,
      applicability: v.value.applicability,
      content: v.value.content,
      criteria: v.value.criteria,
      reviewer: v.value.reviewer,
      tags: v.value.tags,
    });
    return printExpertApiResult(res, jsonMode, () => console.log(`✓ 条目 #${id} 已更新`));
  }
  if (action === 'promote') {
    const eventId = parseExpertIdArg(rest[0], 'usage: zhishi expert promote <eventId> [--reviewer <审定人>]');
    if (eventId === null) return { success: false, error: 'usage' };
    const pre = await callApi('expert/promote-prefill', { eventId });
    if (!pre.success) return printExpertApiResult(pre, jsonMode, () => {});
    const prefill = ((pre.data as Record<string, unknown> | undefined)?.prefill ?? {}) as Record<string, unknown>;
    const sourceEventId = Number(prefill.sourceEventId);
    const reviewer = flagStr(flags.reviewer);
    const doc = buildExpertDoc({
      domain: String(prefill.domain ?? ''),
      kind: String(prefill.kind ?? ''),
      title: String(prefill.title ?? ''),
      applicability: String(prefill.applicability ?? ''),
      criteria: String(prefill.criteria ?? ''),
      ...(reviewer ? { reviewer } : {}),
      ...(typeof prefill.tags === 'string' && prefill.tags ? { tags: prefill.tags } : {}),
    }, String(prefill.content ?? ''));
    // 编辑器里保存 = 审定动作：provenance=promoted + sourceEventId 关联（晋升即跨界）。
    const trip = await expertEditRoundTrip(doc, (raw) => validateExpertDoc(raw, 'promoted', sourceEventId), { confirmRetry: confirmRetryExpertEdit });
    if (trip.status !== 'ok') return expertFail(`未落库：${trip.reason}`);
    const v = validateExpertDoc(trip.raw, 'promoted', sourceEventId);
    if (!v.ok) return expertFail(`校验失败：${v.errors.join('；')}`); // 理论不可达
    const res = await callApi('expert/add', {
      domain: v.value.domain,
      kind: v.value.kind,
      title: v.value.title,
      applicability: v.value.applicability,
      content: v.value.content,
      criteria: v.value.criteria,
      reviewer: v.value.reviewer,
      tags: v.value.tags,
      provenance: 'promoted',
      sourceEventId,
    });
    return printExpertApiResult(res, jsonMode, (data) => {
      const entry = (data.entry ?? {}) as Record<string, unknown>;
      console.log(`✓ 已晋升入库 #${String(entry.id)}  [${String(entry.domain)}/${String(entry.kind)}] ${String(entry.title)}（provenance=promoted，来源事件 #${eventId}）`);
    });
  }
  if (action === 'review') {
    // 非交互用法（脚本 / 非 TTY）：--approve <draftId> [--reviewer X] | --discard <draftId>
    if (flags.approve !== undefined || flags.discard !== undefined) {
      if (flags.approve !== undefined && flags.discard !== undefined) {
        return expertFail('--approve 与 --discard 只能二选一');
      }
      if (flags.approve !== undefined) {
        const draftId = parseExpertIdArg(
          flags.approve === true ? rest[0] : String(flags.approve),
          'usage: zhishi expert review --approve <draftId> --reviewer <审定人>',
        );
        if (draftId === null) return { success: false, error: 'usage' };
        const reviewer = flagStr(flags.reviewer);
        const res = await callApi('expert/review', {
          draftId,
          action: 'approve',
          ...(reviewer ? { edited: { reviewer } } : {}),
        });
        return printExpertApiResult(res, jsonMode, (data) => {
          const entry = (data.entry ?? {}) as Record<string, unknown>;
          console.log(`✓ 草稿 #${draftId} 已批准入库 #${String(entry.id)}`);
        });
      }
      const draftId = parseExpertIdArg(
        flags.discard === true ? rest[0] : String(flags.discard),
        'usage: zhishi expert review --discard <draftId>',
      );
      if (draftId === null) return { success: false, error: 'usage' };
      const res = await callApi('expert/review', { draftId, action: 'discard' });
      return printExpertApiResult(res, jsonMode, () => console.log(`✓ 草稿 #${draftId} 已丢弃`));
    }
    const draftsRes = await callApi('expert/drafts', {});
    if (!draftsRes.success) return printExpertApiResult(draftsRes, jsonMode, () => {});
    const drafts = (Array.isArray((draftsRes.data as Record<string, unknown> | undefined)?.drafts)
      ? (draftsRes.data as Record<string, unknown>).drafts
      : []) as Array<Record<string, unknown>>;
    // 非 TTY：列草稿 + 给非交互用法（交互逐条审批需要终端）。
    if (!process.stdin.isTTY) {
      // --json 契约在非 TTY 路径同样成立：原样输出 drafts 响应的 JSON 形态，
      // 不混人类可读的草稿行/用法提示（1.5.4 审计 A2-9）。
      if (jsonMode) return printExpertApiResult(draftsRes, jsonMode, () => {});
      printExpertDraftRows(drafts);
      if (drafts.length > 0) {
        console.log('非交互用法：zhishi expert review --approve <draftId> --reviewer <审定人> / --discard <draftId>');
      }
      return { success: true };
    }
    if (drafts.length === 0) {
      console.log('（无待审草稿）');
      return { success: true };
    }
    // reviewer 启动时问一次、全程沿用（--reviewer 可预填）。
    let reviewer = flagStr(flags.reviewer) ?? '';
    if (!reviewer) {
      reviewer = (await promptLine('审定人 reviewer（本次 review 全程沿用，写入每条批准）: ')).trim();
      if (!reviewer) return expertFail('reviewer 必填——权威性的来源是人审这个动作');
    }
    console.log(`共 ${drafts.length} 条待审草稿（reviewer=${reviewer}）`);
    let approved = 0;
    let discarded = 0;
    let skipped = 0;
    for (const draft of drafts) {
      console.log('\n────────────────────────────────────────');
      printExpertEntryFull(draft);
      for (;;) {
        const ans = (await promptLine('[a]批准 / [e]编辑后批准 / [d]丢弃 / [s]跳过 : ')).trim().toLowerCase();
        if (ans === 'a') {
          const r = await callApi('expert/review', { draftId: draft.id, action: 'approve', edited: { reviewer } });
          if (r.success) {
            approved++;
            const entry = ((r.data as Record<string, unknown> | undefined)?.entry ?? {}) as Record<string, unknown>;
            console.log(`✓ 草稿 #${String(draft.id)} 已批准入库 #${String(entry.id)}`);
          } else {
            console.error(`Error: ${String(r.error)}`);
          }
          break;
        }
        if (ans === 'e') {
          const srcId = typeof draft.sourceEventId === 'number' ? draft.sourceEventId : undefined;
          const doc = buildExpertDoc({
            domain: String(draft.domain ?? ''),
            kind: String(draft.kind ?? ''),
            title: String(draft.title ?? ''),
            applicability: String(draft.applicability ?? ''),
            criteria: String(draft.criteria ?? ''),
            reviewer: draft.reviewer ? String(draft.reviewer) : reviewer,
            ...(typeof draft.tags === 'string' && draft.tags ? { tags: draft.tags } : {}),
          }, String(draft.content ?? ''));
          const trip = await expertEditRoundTrip(doc, (raw) => validateExpertDoc(raw, draft.provenance, srcId), { confirmRetry: confirmRetryExpertEdit });
          if (trip.status !== 'ok') {
            console.log(`（${trip.reason}——回到草稿 #${String(draft.id)} 的操作选择）`);
            continue;
          }
          const v = validateExpertDoc(trip.raw, draft.provenance, srcId);
          if (!v.ok) {
            console.error(`Error: 校验失败：${v.errors.join('；')}`);
            continue;
          }
          const edited = {
            domain: v.value.domain,
            kind: v.value.kind,
            title: v.value.title,
            applicability: v.value.applicability,
            content: v.value.content,
            criteria: v.value.criteria,
            reviewer: v.value.reviewer ?? reviewer,
            tags: v.value.tags,
          };
          const r = await callApi('expert/review', { draftId: draft.id, action: 'approve', edited });
          if (r.success) {
            approved++;
            const entry = ((r.data as Record<string, unknown> | undefined)?.entry ?? {}) as Record<string, unknown>;
            console.log(`✓ 草稿 #${String(draft.id)} 已批准（编辑后）入库 #${String(entry.id)}`);
          } else {
            console.error(`Error: ${String(r.error)}`);
          }
          break;
        }
        if (ans === 'd') {
          const c = (await promptLine(`确认丢弃草稿 #${String(draft.id)}？不可恢复 (y/n) `)).trim().toLowerCase();
          if (c === 'y' || c === 'yes') {
            const r = await callApi('expert/review', { draftId: draft.id, action: 'discard' });
            if (r.success) {
              discarded++;
              console.log(`✓ 草稿 #${String(draft.id)} 已丢弃`);
            } else {
              console.error(`Error: ${String(r.error)}`);
            }
          }
          break;
        }
        if (ans === 's' || ans === '') {
          skipped++;
          break;
        }
        console.log('请输入 a / e / d / s');
      }
    }
    console.log(`\nreview 完成：批准 ${approved} / 丢弃 ${discarded} / 跳过 ${skipped}`);
    return { success: true };
  }
  // --- 批量导入通道（1.2.10）：JSON/YAML 文件逐条校验逐条入库，复用 expert/add ---
  if (action === 'import') {
    const file = rest[0]?.trim();
    if (!file) return expertFail('usage: zhishi expert import <file.json|.yaml> [--reviewer <审定人>]');
    const reviewer = flagStr(flags.reviewer);
    let raw: string;
    try {
      raw = readFileSync(file, 'utf-8');
    } catch (err) {
      return expertFail(`读取导入文件失败（${file}）：${err instanceof Error ? err.message : String(err)}`);
    }
    const parsed = parseExpertImport(raw, file);
    if (!parsed.ok) return expertFail(parsed.error);
    const result = await importExpertEntries(parsed.entries, {
      ...(reviewer ? { reviewer } : {}),
      post: callApi,
    });
    // 全部失败 → success=false（main 置退出码 1）；部分成功算成功（失败明细已列出）。
    const res: ExpertApiResult = result.ok.length > 0
      ? { success: true, data: result }
      : { success: false, error: '全部条目导入失败', data: result };
    if (jsonMode) {
      console.log(JSON.stringify(res, null, 2));
      return res;
    }
    for (const o of result.ok) {
      console.log(`✓ #${o.index} ${o.title}${o.id !== undefined ? ` → 入库 #${o.id}` : ''}`);
    }
    for (const f of result.failed) {
      console.error(`✗ #${f.index} ${f.title}：${f.error}`);
    }
    console.log(`导入完成：成功 ${result.ok.length} 条 / 失败 ${result.failed.length} 条`);
    if (!res.success) console.error(`Error: ${String(res.error)}`);
    return res;
  }
  return expertFail(`未知 expert 子命令 "${action}"（允许：list / show / new / edit / rm / search / review / promote / import；详见 zhishi expert --help）`);
}
async function main(): Promise<void> {
  // `env exec <id> -- <cmd...>`（P2 B2 guest-exec）：`--` 之后的一切原样透传
  // 为 guest 命令。parseArgs 不识别 `--` 分隔符（会把首个命令词吞成空名
  // flag 的值），所以在解析前切出；只作用于 env exec，不影响其他命令。
  const isEnvExec = rawArgs[0] === 'env' && rawArgs[1] === 'exec';
  const dashDash = isEnvExec ? rawArgs.indexOf('--') : -1;
  const passthroughArgs = dashDash >= 0 ? rawArgs.slice(dashDash + 1) : [];
  const { positional, flags } = parseArgs(dashDash >= 0 ? rawArgs.slice(0, dashDash) : rawArgs);
  const jsonMode = !!flags.json;
// 交互式 TUI（2.1 起唯一交互面）：裸 `zhishi` / 裸 `zhishi agent` / 显式
  // `zhishi tui`。非 TTY（脚本 / cron / AI 调用方）下裸命令仍打印帮助——
  // 不能让一次管道调用挂进全屏界面等输入。
  const explicitTui = positional[0] === 'tui';
  const bareInteractive =
    positional.length === 0 || (positional[0] === 'agent' && positional.length === 1);
  const wantsTui =
    !flags.help && !jsonMode &&
    (explicitTui || (bareInteractive && !!process.stdin.isTTY && !!process.stdout.isTTY));
// Top-level help (no args, or bare --help)
  if (positional.length === 0 && !wantsTui) {
    console.log(TOP_HELP);
    return;
  }
// 远端模式（1.8.7 P0.5 团队大脑）：--server/ZHISHI_SERVER 一经设置，端口链
// （--port/ZHISHI_PORT/sidecar.port 文件）与 CLI 自立 sidecar 整体短路——远端
// 不可达是硬错误，绝不回落本机（「以为连着团队大脑、实际在操作本机空
// sidecar」的静默分叉比报错更糟）。本机模式（未设 server）下方链路一字节不变。
  assertStringFlag(flags.server, 'server');
  assertStringFlag(flags.token, 'token');
  TOKEN = resolveRemoteToken(flags) ?? '';
  let remoteServer: string | undefined;
  try {
    remoteServer = resolveRemoteServer(flags);
  } catch {
    console.error(`Error: --server "${String(flags.server ?? process.env.ZHISHI_SERVER ?? '')}" 不是合法 URL（例：http://10.0.0.8:7411 或 10.0.0.8:7411）。`);
    process.exit(2);
  }
  if (remoteServer) {
    const probe = await probeRemoteHealth(remoteServer, TOKEN || undefined);
    if (!probe.ok) {
      console.error(`Error: 无法连接远端 ZhiShi sidecar：${remoteServer}（${probe.error}）。`);
      console.error('  remote mode: no local sidecar will be started——请确认远端 sidecar 已启动、地址端口可达（内网 / SSH 隧道），需要鉴权时 --token/ZHISHI_TOKEN 已正确设置。');
      process.exit(3);
    }
    REMOTE = true;
    BASE = `${remoteServer}/api/admin`;
    ROOT_BASE = remoteServer;
    // token 值不打印——只说「已启用」。
    console.error(`[zhishi] 远端模式：${remoteServer}${TOKEN ? '（Bearer token 已启用）' : ''}`);
  } else {
// Resolve port: --port / ZHISHI_PORT 显式指定优先；否则交给 ensureCliSidecar
// 统一处理——它读 sidecar.port、探 /health、比对版本，都活且同版本才复用，
// 否则自立一个。1.4.0 那版直接读 port 文件就信，会连到已漂移/已死的旧
// sidecar（2.1 起版本探测必须在复用之前）。
// 例外：`env add --kind ssh --port N` 的 --port 是目标主机端口（进请求体），
// 不做 sidecar 覆盖（1.5.4 审计 A1-4：曾无条件覆盖导致该用法必然
// ECONNREFUSED）。
  if (isSidecarPortOverride(positional)) {
    PORT = (flags.port as string) || PORT;
  }
  if (!PORT) {
    const ensured = await ensureCliSidecar({ log: (m) => console.error(m) });
    if (ensured) PORT = String(ensured);
  }
  if (!PORT) {
    console.error('Error: 无法连接 ZhiShi 引擎（没有可复用的 sidecar，且 CLI 自立 sidecar 失败）。');
    console.error('  排查：① 确认 Node >= 22.5（node -v）；② 确认包内 dist/server-dist.js 存在（npm i -g @lielingai/zhishi 重装）；');
    console.error('        ③ 看 <data-dir>/logs 下最近一次启动日志；④ 或设 --server 连远端团队大脑。');
    process.exit(3);
  }
  BASE = `http://127.0.0.1:${PORT}/api/admin`;
  ROOT_BASE = `http://127.0.0.1:${PORT}`;
  }
// TUI：sidecar 地址已解析（本地自立 / 远端复用）→ 前台交给 Go 二进制。
  // 退出码原样透传（Ctrl-C 由 TUI 自己收尾，本层只做状态回传）。
  if (wantsTui) {
    const serverUrl = remoteServer ?? `http://127.0.0.1:${PORT}`;
    const extraArgs = explicitTui ? rawArgs.slice(1) : [];
    process.exitCode = await launchTui({
      server: serverUrl,
      ...(TOKEN ? { token: TOKEN } : {}),
      extraArgs,
    });
    return;
  }
// Help flag for sub-commands
  if (flags.help) {
    const result = await callApi('help', { path: positional });
    printResult('help', 'help', result, jsonMode);
    return;
  }
const group = positional[0];
  const action = positional[1] || 'list';
// 专家知识层（1.2.1）：编辑器往返 / 逐条审批是多步交互链路，不是单次
  // API 调用——整组不进通用 buildRoute/callApi 管线，由 runExpertCommand
  // 自处理（含打印），此处只据 success 置退出码。
  if (group === 'expert') {
    const expertResult = await runExpertCommand(action, positional.slice(2), flags, jsonMode);
    if (!expertResult.success) process.exit(1);
    return;
  }
// refs 大值外溢（1.6.3 debt #2）：SSE 超大事件的全文取回。/refs/:id 在
  // sidecar 根路径（非 /api/admin），GET 原文直接写 stdout（原是事件
  // payload 的 JSON 文本，可管道给 jq）；404 = 缺失/GC/TTL 过期 → 降级提示。
  if (group === 'refs' || group === 'ref') {
    if (action !== 'get') {
      console.error(`Error: unknown refs action "${action}"（仅支持 get）。`);
      console.error('  Usage: zhishi refs get <id>');
      process.exit(2);
    }
    const id = requirePositional(positional[2], 'id', 'refs get');
    if (!isValidRefId(id)) {
      console.error(`Error: 非法 ref id "${id}"（应为 8–32 位小写十六进制，见 {kind:'ref'} 占位的 id 字段）。`);
      process.exit(2);
    }
    const res = await fetchRefBody(
      ROOT_BASE,
      id,
      undiciFetch as unknown as RefFetch,
      adminDispatcher,
      // /refs/:id 是 sidecar 根路径（非 /api/admin），鉴权头单独带。
      TOKEN ? { Authorization: `Bearer ${TOKEN}` } : undefined,
    );
    if (!res.ok) {
      if (res.status === 404) {
        console.error(`Error: ref ${id} 不存在或已过期（refs GC 回收，默认 TTL 1h）——占位里的 preview 是仅存内容。`);
        process.exit(1);
      }
      if (res.status === 0 && (res.error.includes('ECONNREFUSED') || res.error.includes('fetch failed'))) {
        console.error('Error: Cannot connect to ZhiShi. Is the app running?');
        process.exit(3);
      }
      console.error(`Error: 取回 ref ${id} 失败：${res.error}`);
      process.exit(1);
    }
    process.stdout.write(res.body.endsWith('\n') ? res.body : `${res.body}\n`);
    return;
  }
// 文件传输（1.8.7 P4 团队大脑）：zhishi env put-file / get-file——客户端
  // 磁盘 ↔ 服务器侧环境（远端模式下「本地路径」是客户端机器的，不能走
  // environment/push 的 sidecar 本机路径语义）。二进制流不进通用 JSON 管线，
  // 与 refs 组同理由自处理（含打印与退出码）。
  if (group === 'env' && (action === 'put-file' || action === 'get-file')) {
    const transferDeps = {
      base: ROOT_BASE,
      token: TOKEN || undefined,
      fetchImpl: undiciFetch as unknown as TransferFetch,
      dispatcher: adminDispatcher,
    };
    if (action === 'put-file') {
      const envId = requirePositional(positional[2], 'env-id', 'env put-file');
      const localPath = requirePositional(positional[3], 'local-file', 'env put-file');
      const envPath = requirePositional(positional[4], 'env-path', 'env put-file');
      const res = await uploadFileToServer(transferDeps, { envId, localPath, envPath });
      if (!res.ok) {
        console.error(`Error: ${res.error}`);
        process.exit(1);
      }
      if (jsonMode) {
        console.log(JSON.stringify({ success: true, data: res.data }, null, 2));
      } else {
        console.log(`✓ ${localPath} → ${res.data.envId}:${res.data.envPath}（${res.data.bytes} 字节，sha256 ${res.data.sha256.slice(0, 12)}…，via ${res.data.via ?? '?'}）`);
      }
      return;
    }
    // get-file：extract-file 拿 ref → /refs/:id 流式落盘 → sha256 校验。
    const envId = requirePositional(positional[2], 'env-id', 'env get-file');
    const envPath = requirePositional(positional[3], 'env-path', 'env get-file');
    const localPath = requirePositional(positional[4], 'local-file', 'env get-file');
    const prep = await callApi('environment/extract-file', { id: envId, envPath });
    if (!prep.success) {
      console.error(`Error: ${String(prep.error)}`);
      process.exit(1);
    }
    const meta = prep.data as { refId: string; name: string; bytes: number; sha256: string };
    const dl = await downloadRefToFile(transferDeps, { refId: meta.refId, destPath: localPath, expectedSha256: meta.sha256 });
    if (!dl.ok) {
      console.error(`Error: ${dl.error}`);
      process.exit(1);
    }
    if (jsonMode) {
      console.log(JSON.stringify({ success: true, data: { envId, envPath, localPath, name: meta.name, bytes: dl.bytes, sha256: dl.sha256 } }, null, 2));
    } else {
      console.log(`✓ ${envId}:${envPath} → ${localPath}（${dl.bytes} 字节，sha256 ${dl.sha256.slice(0, 12)}… 已校验）`);
    }
    return;
  }
  // 2.0.5 团队大脑一等命令：本地 spawn server-dist（不经 admin API、不
  // 拉本地 sidecar——它自己就是 sidecar）。缺子命令打用法。
  if (group === 'brain') {
    process.exit(await runBrainCommand(positional[1], flags));
  }
  // Simple commands (no subcommand)
  let result: Record<string, unknown>;
  if (group === 'status') {
    result = await callApi('status');
    printResult('status', 'status', result, jsonMode);
  } else if (group === 'reload') {
    result = await callApi('reload', { workspacePath: flags.workspacePath });
    printResult('reload', 'reload', result, jsonMode);
  } else if (group === 'version') {
    result = await callApi('version');
    printResult('version', 'version', result, jsonMode);
  } else {
    // Build request body based on group/action
    const restArgs = positional.slice(2);
    const body = buildRequestBody(group, action, restArgs, flags, passthroughArgs);
    const route = buildRoute(group, action, restArgs);
// `env add` 密钥引导（1.6.5）：ssh/vm 条目缺 --key-path 时现场隐藏输入
    // 登录密码 → 服务端推公钥（密码瞬传不落盘；回车跳过=维持旧行为，登记
    // 一个无 keyPath 的条目）。非 TTY 不询问（脚本场景不堵）。
    if (
      group === 'env' &&
      action === 'add' &&
      body &&
      ((body as Record<string, unknown>).kind === 'ssh' || (body as Record<string, unknown>).kind === 'vm') &&
      !(body as Record<string, unknown>).keyPath &&
      // 2.0.4：--password-ref（只密码设备，推不进公钥）是显式的免引导声明——
      // 别再问引导密码（问了也推不进，徒增困惑）。
      !(body as Record<string, unknown>).passwordRef &&
      process.stdin.isTTY
    ) {
      const bootstrapPw = await promptHiddenInput('未提供 --key-path。输入登录密码以自动配置密钥（生成密钥对并推公钥进目标；密码现场使用不落盘，直接回车跳过）: ');
      if (bootstrapPw) (body as Record<string, unknown>).password = bootstrapPw;
    }
// `task update` notification merge (issue #205 cross-review): Rust
    // `TaskStore::update` REPLACES `notification` wholesale when the field
    // is present, so a partial CLI patch like `--notificationDesktop false`
    // would clear sibling keys. Read the current notification
    // and merge the user's flags on top so partial updates are non-
    // destructive. Limited to the `task update` path — `create-direct`
    // doesn't need merging since there's nothing to preserve. The fetch
    // round-trip is unconditional on this path (only fires when a
    // --notification* flag was actually passed) so it costs nothing in the
    // common "interval-only" patch case.
    if (
      group === 'task'
      && action === 'update'
      && body
      && (body as Record<string, unknown>).notification !== undefined
    ) {
      const idForFetch = (body as Record<string, unknown>).id as string | undefined;
      if (idForFetch) {
        const fetched = await callApi(`task/get`, { id: idForFetch });
        if (fetched.success && fetched.data) {
          const existing =
            ((fetched.data as Record<string, unknown>).task as Record<string, unknown> | undefined)
            ?? (fetched.data as Record<string, unknown>);
          const existingNotif = (existing.notification as Record<string, unknown> | undefined) ?? {};
          const userNotif = (body as Record<string, unknown>).notification as Record<string, unknown>;
          // Order matters: spread existing first so user values win.
          (body as Record<string, unknown>).notification = { ...existingNotif, ...userNotif };
        }
        // Best-effort: if the get fails (rare — task ids are local), fall
        // through with the partial. Rust will surface the real error on the
        // subsequent update call.
      }
    }
// `intel update` 是分钟级长任务：发请求后并发每 3s 轮询 intel/status，
    // 实时刷一行进度（⏳ 情报更新中…）；update 响应回来（成功/失败）打断
    // 轮询并清掉进度行，随后 printResult 打印最终结果。json 模式不轮询
    // （stdout 要留纯 JSON）。
// `auto-run watch <id>` — 轮询 auto-run/show 观察 run 状态变化，终态退出。
    // 轮询间隔 2s（auto-run 单轮含 LLM 调用，2s 足够实时）。
    // 注意：AutoRunRecord 不持久化 phase（phase 只在 SSE auto-run:phase-changed
    // 中广播），所以 watch 只显示 status/turns/budget/reason，不显示 phase。
    // --json 模式退化为单次 show 输出 JSON（脚本可自行轮询）。
    if (group === 'auto-run' && action === 'watch') {
      const watchId = (body as Record<string, unknown> | undefined)?.id as string | undefined;
      if (!watchId) {
        console.error('usage: zhishi auto-run watch <id>');
        process.exit(1);
      }
      if (jsonMode) {
        // JSON 模式：单次查询输出纯 JSON，方便脚本自行轮询
        const r = await callApi('auto-run/show', { id: watchId });
        console.log(JSON.stringify(r, null, 2));
        process.exit(r.success ? 0 : 1);
      }
      let lastTurns = -1;
      let lastStatus = '';
      let printedHeader = false;
      const cleanup = () => { process.stdout.write('\n'); };
      process.once('SIGINT', () => { cleanup(); process.exit(130); });
      while (true) {
        const r = await callApi('auto-run/show', { id: watchId });
        if (!r.success) {
          console.error(`\n${String(r.error ?? 'unknown error')}`);
          process.exit(1);
        }
        const rec = ((r.data as Record<string, unknown> | undefined)?.record ?? {}) as Record<string, unknown>;
        const status = String(rec.status ?? '');
        const turns = typeof rec.turns === 'number' ? rec.turns : 0;
        const budget = (rec.budget ?? {}) as { kind?: string; limit?: number; spent?: number };
        const spent = typeof budget.spent === 'number' ? budget.spent : 0;
        const limit = typeof budget.limit === 'number' ? budget.limit : 0;
        const reason = typeof rec.pauseReason === 'string' ? rec.pauseReason : '';
        const budgetStr = limit > 0 ? `  budget=${spent.toFixed(0)}/${limit} ${budget.kind}` : '';
        const reasonStr = reason ? `  reason=${reason}` : '';
        if (status !== lastStatus || turns !== lastTurns) {
          // 首次状态变化行前缀 name，方便同时 watch 多个 run 时区分
          const namePrefix = !printedHeader ? `「${String(rec.name ?? '')}」 ` : '';
          process.stdout.write(`\r[${new Date().toLocaleTimeString()}] ${namePrefix}${status}  turns=${turns}${budgetStr}${reasonStr}\x1b[K\n`);
          lastStatus = status;
          lastTurns = turns;
          printedHeader = true;
        } else {
          process.stdout.write(`\r[${new Date().toLocaleTimeString()}] ${status}  turns=${turns}${budgetStr}${reasonStr}\x1b[K`);
        }
        if (status === 'completed' || status === 'stopped' || status === 'exited') {
          process.stdout.write('\n');
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      return; // 已输出终态，不进 printResult
    }
    if (group === 'intel' && action === 'update' && !jsonMode) {
      const updatePromise = callApi(route, body);
      const poller = startIntelProgressPolling({
        statusFn: () => callApi('intel/status', {}),
        intervalMs: INTEL_POLL_INTERVAL_MS,
        write: (line) => process.stdout.write(`\r${line}\x1b[K`),
      });
      try {
        result = await updatePromise;
      } finally {
        poller.stop(); // 打断轮询；曾写过进度行时补一个空写 → \r\x1b[K 清行
      }
    } else {
      result = await callApi(route, body);
    }
// `env adopt` 公钥不通 → 现场隐藏输入 guest 密码，带 password 重试一次
    // （P2 V6：密码不落盘、不进 shell 历史、不进命令行参数）。
    // 1.6.4 Windows adopt：vmrun 引导通道只认管理员密码——错误带
    // 「guest 密码」标记，同样现场询问重试。
    if (
      group === 'env' &&
      action === 'adopt' &&
      !result.success &&
      typeof result.error === 'string' &&
      (result.error.includes('公钥登录不通') || result.error.includes('guest 密码')) &&
      process.stdin.isTTY
    ) {
      const password = await promptHiddenInput('公钥登录不通。输入 guest 登录密码（现场使用，不落盘；直接回车放弃）: ');
      if (password) {
        result = await callApi(route, { ...(body as Record<string, unknown>), password });
      }
    }
// `env exec` / `env push` 缺 guest 密码 / 认证失败 → 现场隐藏输入 guest 密码，
    // 带 guestPassword 重试一次（P2 B2 / 1.6.4：vmrun 客户机通道只认密码；
    // 密码不落盘、不进 shell 历史、不进命令行参数）。
    if (
      group === 'env' &&
      (action === 'exec' || action === 'push') &&
      !result.success &&
      typeof result.error === 'string' &&
      result.error.includes('guest 密码') &&
      process.stdin.isTTY
    ) {
      const guestPassword = await promptHiddenInput('输入 guest 密码（现场使用，不落盘；直接回车放弃）: ');
      if (guestPassword) {
        result = await callApi(route, { ...(body as Record<string, unknown>), guestPassword });
      }
    }
// --run bundled with `task create-from-alignment`: chain immediately
    // into /task/run using the fresh task_id. Saves the caller one round
    // trip and removes the "which id did I just get?" parsing step.
    // Only fires on success and only when the response actually carries
    // a task.id (older backends without the enriched payload fall
    // through without the run — graceful degradation).
    if (
      group === 'task' &&
      action === 'create-from-alignment' &&
      flags.run &&
      result.success &&
      result.data
    ) {
      const data = result.data as Record<string, unknown>;
      const task = (data.task as Record<string, unknown>) ?? data;
      const newTaskId = task?.id as string | undefined;
      if (newTaskId) {
        const runResult = await callApi('task/run', { id: newTaskId });
        if (!runResult.success) {
          // Flag the failure in the top-level result so exit code reflects
          // it, but keep the successful create payload visible so the user
          // can manually `task run <id>` next. Stick the run error in a
          // distinct field to avoid clobbering the create data.
          result.success = false;
          result.error = `created ${newTaskId} but run failed: ${String(runResult.error ?? 'unknown error')}`;
        } else {
          // Bundle the run result alongside create so printTaskCreateResult
          // can show both sections (task_id + docs_path + runtime/model).
          (result.data as Record<string, unknown>).runResult = runResult.data;
        }
      }
    }
printResult(group, action, result, jsonMode, flags);
  }
// Exit with proper code: 0 = success, 1 = business error
  if (result && !result.success) process.exit(1);
}
function buildRoute(group: string, action: string, _rest: string[]): string {
  // Tool readmes: `zhishi widget ...` — the server returns a brief readme
  // (or the widget design contract) as raw text.
  if (action === 'readme' && group === 'widget') {
    return `readme/${group}`;
  }
  // `widget` only exists for readme lookup — any form of invocation
  // (`zhishi widget`, `zhishi widget chart`, `zhishi widget readme chart`)
  // routes to the same handler. The handler parses modules from the payload.
  if (group === 'widget') {
    return 'readme/widget';
  }
  // `task remove` is an alias for `task delete` — the cron CLI uses `remove`
  // for the same operation, so AI / users who generalize the verb hit a real
  // route instead of the previous opaque "Unknown admin route" 404 (issue
  // #205 gap #4). buildRequestBody already treats them as the same shape.
  if (group === 'task' && action === 'remove') {
    return 'task/delete';
  }
  // `zhishi env engines` — admin routes live under environment/* (P1 E1).
  // 1.3.10 审计 #2：`env remove` 是历史别名——唯一删除语义在 `environment/rm`
  // （旧 `environment/remove` 弱实现死路由已删除）。
  if (group === 'env' && action === 'remove') {
    return 'environment/rm';
  }
  // 1.7.8：`env probe <id>` = 能力重推（environment/capability-refresh 的
  // CLI 正门——本机条目 local 的 vswhere/工具链探测入口）。
  if (group === 'env' && action === 'probe') {
    return 'environment/capability-refresh';
  }
  if (group === 'env') {
    return `environment/${action}`;
  }
  // `zhishi help` 任意形态 → 服务端精确 `help` 路由（无 help/<sub> 分派；
  // `--help`/`-h` 旗标由 is_cli_mode 在 Rust 侧覆盖）。
  if (group === 'help') {
    return 'help';
  }
  return `${group}/${action}`;
}
/**
 * 隐藏输入读取（env adopt 的 guest 密码）。不回显；非 TTY 返回空串，
 * 调用方按「未提供密码」处理。密码只活在内存里传给本次 API 调用。
 */
function promptHiddenInput(question: string): Promise<string> {
  if (!process.stdin.isTTY) return Promise.resolve('');
  return new Promise((resolve) => {
    // 提示语必须先直接写出——下面的 _writeToOutput 置空会连 rl.question
    // 的 query 一起吞掉（2026-08-15 实测：用户看到「卡住」，其实在等密码）。
    process.stdout.write(question);
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    (rl as unknown as { _writeToOutput?: (s: string) => void })._writeToOutput = () => {};
    rl.question('', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}
// Read a --*-file flag payload (term write --data-file)：1 MB 上限 + NUL
// 检查 + actionable error。这类旗标为绕过 Windows shell-quoting 丢失而存在
// ——AI 把负载写盘后传路径，而不是可能被改写/丢弃的内联参数。
function readTextFileFlag(flagName: string, filePath: string): string {
  try {
    // 顶层导入（1.7.0 修复：原 lazy `require('fs')` 在 ESM 下 ReferenceError——
    // term write --data-file 同享此 bug）。
    const MAX_BYTES = 1024 * 1024; // 1 MB — pathological for a terminal/script payload
    const stat = statSync(filePath);
    if (stat.size > MAX_BYTES) {
      console.error(`Error: --${flagName} "${filePath}" is ${stat.size} bytes, exceeds ${MAX_BYTES} (1 MB) limit`);
      process.exit(1);
    }
    const raw = readFileSync(filePath, 'utf-8');
    if (raw.includes('\0')) {
      console.error(`Error: --${flagName} "${filePath}" contains NUL bytes (is this a binary file?)`);
      process.exit(1);
    }
    return raw;
  } catch (err) {
    console.error(`Error: failed to read --${flagName} "${filePath}": ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
function buildRequestBody(
  group: string,
  action: string,
  rest: string[],
  flags: Record<string, unknown>,
  passthrough: string[] = [],
): Record<string, unknown> {
  // 域包清单层（P2 多域抽象层）
  if (group === 'domain') {
    if (action === 'check') {
      return { id: rest[0] ?? flags.id };
    }
    return {};
  }
  // 研究线双线制（1.8.7 P3b）：list 带 workspace（缺省进程 cwd）；
  // share/unshare 带 loopSessionId。
  if (group === 'line') {
    if (action === 'share' || action === 'unshare') {
      return { loopSessionId: rest[0] ?? flags.id };
    }
    return { workspace: flags.workspace ? String(flags.workspace) : process.cwd() };
  }
  // Memory（记忆库检索：agent 按需想起的通道）
  if (group === 'memory') {
    if (action === 'search') {
      return {
        q: rest.join(' ') || flags.query,
        kinds: flags.kind ? String(flags.kind).split(',') : undefined,
        limit: flags.limit ? Number(flags.limit) : undefined,
      };
    }
  }
  // Research（安全研究员版 P1 D1：研究成败信号）。枚举在 CLI 侧校验
  // （§4 输出侧本体）——非法值直接拒绝，不发给 server。
  if (group === 'research') {
    if (action === 'log') {
      const taskKind = String(flags.taskKind ?? '');
      const outcome = String(flags.outcome ?? '');
      const summary = String(flags.summary ?? '');
      const bugClass = flags.bugClass ? String(flags.bugClass) : undefined;
      if (!isResearchTaskKind(taskKind)) {
        console.error(`Error: --task-kind 非法 "${taskKind}"（允许：${RESEARCH_TASK_KINDS.join(' / ')}）`);
        process.exit(1);
      }
      if (!isResearchOutcome(outcome)) {
        console.error(`Error: --outcome 非法 "${outcome}"（允许：${RESEARCH_OUTCOMES.join(' / ')}）`);
        process.exit(1);
      }
      if (bugClass !== undefined && !isResearchBugClass(bugClass)) {
        console.error(`Error: --bug-class 非法 "${bugClass}"（允许：${RESEARCH_BUG_CLASSES.join(' / ')}）`);
        process.exit(1);
      }
      if (!summary.trim()) {
        console.error('Error: research log requires --summary "<成败/卡点的一句话>"');
        process.exit(1);
      }
      return {
        workspace: flags.workspace ? String(flags.workspace) : process.cwd(),
        taskKind,
        outcome,
        summary,
        bugClass,
        trajectoryRef: flags.trajectoryRef ? String(flags.trajectoryRef) : undefined,
      };
    }
    if (action === 'list') {
      const taskKind = flags.taskKind ? String(flags.taskKind) : undefined;
      const outcome = flags.outcome ? String(flags.outcome) : undefined;
      if (taskKind !== undefined && !isResearchTaskKind(taskKind)) {
        console.error(`Error: --task-kind 非法 "${taskKind}"（允许：${RESEARCH_TASK_KINDS.join(' / ')}）`);
        process.exit(1);
      }
      if (outcome !== undefined && !isResearchOutcome(outcome)) {
        console.error(`Error: --outcome 非法 "${outcome}"（允许：${RESEARCH_OUTCOMES.join(' / ')}）`);
        process.exit(1);
      }
      return {
        taskKind,
        outcome,
        limit: flags.limit ? Number(flags.limit) : undefined,
      };
    }
  }
  // Intel（1.1.2 情报横切）：update 的 mode 枚举在 CLI 侧校验（§4 输出侧
  // 本体）——非法值直接拒绝，不发 server。status 无参。
  if (group === 'intel') {
    if (action === 'update') {
      const mode = flags.mode ? String(flags.mode) : undefined;
      if (mode !== undefined && mode !== 'minimal' && mode !== 'window' && mode !== 'full') {
        console.error(`Error: --mode 非法 "${mode}"（允许：minimal / window / full）`);
        process.exit(1);
      }
      return { mode, nucleiFile: flags.nucleiFile ? String(flags.nucleiFile) : undefined };
    }
    if (action === 'status') {
      return {};
    }
  }
// ===== 内嵌终端（AI-driven embedded terminal）=====
  if (group === 'term') {
    if (action === 'open') {
      // 没有显式 --cwd 时回退到进程 cwd，保证 workspacePath 始终存在，
      // 否则 Rust 端反序列化会 422 "missing field `workspacePath`"。
      const workspacePath = String(flags.cwd || process.cwd()).trim();
      return {
        workspacePath,
        rows: flags.rows ? Number(flags.rows) : undefined,
        cols: flags.cols ? Number(flags.cols) : undefined,
        // --cmd：在终端里直接运行指定命令（ssh/docker exec 等），缺省走默认 shell。
        cmd: flags.cmd ? String(flags.cmd) : undefined,
        // --env：D14 边界标记（host/docker:<c>/vm:<name>/range:<host>），
        // env≠host 的终端后续 write/read 走界内自动放行（boundary 门控）。
        env: flags.env ? String(flags.env) : undefined,
      };
    }
    if (action === 'write') {
      const terminalId = requirePositional(rest[0], 'terminalId', 'term write');
      // --data-file：Windows 下 AI 发的
      // 带引号/换行的 positional 可能被 shell 吃掉；写文件传路径最稳。
      let data = rest.slice(1).join(' ');
      if (flags.dataFile && typeof flags.dataFile === 'string') {
        data = readTextFileFlag('data-file', flags.dataFile);
      }
      // 提示词约定：AI 用字面量 "\n" 表示换行。CLI 在此把它还原成真实的
      // 换行符（0x0A），否则 panel-api 会原样写入 PTY，终端把它当成普通
      // 文本而非回车。Rust 端是 as_bytes 直写，不负责转义。
      data = data.replace(/\\n/g, '\n');
      if (!data) {
        console.error('Error: term write requires non-empty data. Pass it as a positional arg or --data-file <path>.');
        console.error('  → Tip: 换行用 \\n 表示（CLI 会自动转成真实换行）或把整段输入写进文件后传 --data-file。');
        process.exit(1);
      }
      return { terminalId, data };
    }
    if (action === 'read') {
      return {
        terminalId: requirePositional(rest[0], 'terminalId', 'term read'),
        cursor: flags.cursor !== undefined ? Number(flags.cursor) : undefined,
      };
    }
    if (action === 'close') {
      return { terminalId: requirePositional(rest[0], 'terminalId', 'term close') };
    }
    return {};
  }
// Model commands
  if (group === 'model') {
    if (action === 'set-key') return { id: rest[0] || flags.id, apiKey: rest[1] || flags.apiKey };
    if (action === 'refresh') return { id: rest[0] || flags.id };
    if (action === 'verify') return { id: rest[0] || flags.id, model: flags.model };
    if (action === 'set-default') return { id: rest[0] || flags.id };
    if (action === 'add') {
      // Structure the provider object from flags
      const provider: Record<string, unknown> = {
        id: flags.id,
        name: flags.name,
        baseUrl: flags.baseUrl,
        models: flags.models,           // array (repeatable)
        modelNames: flags.modelNames,   // array (repeatable)
        modelSeries: flags.modelSeries,
        primaryModel: flags.primaryModel,
        authType: flags.authType,
        apiProtocol: flags.protocol,    // --protocol maps to apiProtocol
        upstreamFormat: flags.upstreamFormat,
        maxOutputTokens: flags.maxOutputTokens,
        // 串行工具调用（见 Provider.serialToolCalls）
        serialToolCalls: flags.serialToolCalls === true || flags.serialToolCalls === 'true',
        vendor: flags.vendor,
        websiteUrl: flags.websiteUrl,
        timeout: flags.timeout,
        disableNonessential: flags.disableNonessential,
      };
      // Build aliases from --aliases sonnet=model-id,opus=model-id
      if (typeof flags.aliases === 'string') {
        const aliases: Record<string, string> = {};
        for (const pair of (flags.aliases as string).split(',')) {
          const [k, v] = pair.split('=');
          if (k && v) aliases[k.trim()] = v.trim();
        }
        provider.aliases = aliases;
      }
      return { provider, dryRun: flags.dryRun };
    }
    if (action === 'remove') return { id: rest[0] || flags.id };
    return {};
  }
// Agent commands
  if (group === 'agent') {
    if (action === 'enable' || action === 'disable') return { id: rest[0] || flags.id };
    if (action === 'show') return { id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'agent-id', 'agent show', 'id') };
    if (action === 'set') return { id: rest[0], key: rest[1], value: tryParseJson(rest[2]) };
    return {};
  }
// Environment engine probe (P1 E1): `zhishi env engines [--fresh]`.
  // Pure query — `--fresh` bypasses the server-side 30s detect cache.
  // Named environments (P1 E3): list / add / remove / open.
  // Environment recipes + docker lifecycle (P1 E4): recipes / up / down / ps.
  if (group === 'env') {
    if (action === 'engines') return { forceFresh: flags.fresh === true };
    if (action === 'install') {
      // 引擎自动安装引导（P1 E1b）：zhishi env install docker|hyperv
      // 1.7.8：+ msvc-build-tools|windows-sdk|windbg（本机工具链 winget 补装）。
      return { engine: requirePositional(rest[0] ?? (flags.engine as string | undefined), 'engine', 'env install', 'engine') };
    }
    if (action === 'probe') {
      // 1.7.8 能力重推：zhishi env probe <id>（本机 = local）。
      return { id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'id', 'env probe', 'id') };
    }
    if (action === 'list') return {};
    if (action === 'recipes') return {};
    if (action === 'ps') return {};
    if (action === 'up') {
      // 与 env open 一致：无 --cwd 时回退进程 cwd，保证 workspace 存在。
      // vm 配方另需 --vm-base（模板 .vmx）；--user/--key-path 可选（回写 env
      // 条目用，env open 走 SSH 时消费）。
      return {
        recipe: requirePositional(rest[0] ?? (flags.recipe as string | undefined), 'recipe', 'env up', 'recipe'),
        workspace: String(flags.cwd || process.cwd()).trim(),
        vmBase: flags.vmBase,
        user: flags.user,
        keyPath: flags.keyPath,
      };
    }
    if (action === 'down') {
      return { id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'instance-id', 'env down', 'id') };
    }
  if (action === 'rm') {
      return { id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'instance-id', 'env rm', 'id') };
    }
    if (action === 'exec') {
      // guest-exec 通道（P2 B2）：zhishi env exec <env-id> [--guest-user u] -- <command...>
      // `--` 之后的部分原样拼成 guest 命令；guest 密码不走 flag（防 shell 历史
      // 泄漏）——缺密码/认证失败时由主流程现场隐藏输入后带 guestPassword 重试。
      if (passthrough.length === 0) {
        console.error('Error: env exec requires `--` followed by the guest command.');
        console.error('  Usage: zhishi env exec <env-id> [--guest-user <user>] -- <command...>');
        process.exit(1);
      }
      return {
        id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'env-id', 'env exec', 'id'),
        command: passthrough.join(' '),
        guestUser: flags.guestUser,
      };
    }
    if (action === 'push') {
      // 传入通道（1.6.4 M0）：zhishi env push <env-id> <宿主路径> <环境内路径>
      // [--guest-user u]。联网环境走 scp；断网 VM 走 vmrun copyFileToGuest
      // （只认 guest 密码——不走 flag 防 shell 历史泄漏，缺密码/认证失败由主
      // 流程现场隐藏输入后带 guestPassword 重试，与 env exec 同一纪律）。
      // workspace 与 env up 一致：无 --cwd 回退进程 cwd（相对宿主路径在
      // server 侧按它解析）。
      return {
        id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'env-id', 'env push', 'id'),
        hostPath: requirePositional(rest[1], 'host-file', 'env push', 'host-file'),
        guestPath: requirePositional(rest[2], 'guest-path', 'env push', 'guest-path'),
        guestUser: flags.guestUser,
        workspace: String(flags.cwd || process.cwd()).trim(),
      };
    }
    if (action === 'adopt') {
      // 模板认领（P2 V6）：zhishi env adopt pwn-vm --vm <模板.vmx> [--user]
      // [--key-path] [--password-ref env:VAR]。密码不走 flag（防 shell 历史
      // 泄漏）——公钥不通时由主流程现场隐藏输入后带 password 重试；
      // passwordRef 是引用不是本体（D-T4），可以走 flag。
      return {
        recipe: requirePositional(rest[0] ?? (flags.recipe as string | undefined), 'recipe', 'env adopt', 'recipe'),
        vmx: flags.vm,
        user: flags.user,
        keyPath: flags.keyPath,
        passwordRef: flags.passwordRef,
      };
    }
    if (action === 'build') {
      // 模板构建（P2 V7）：zhishi env build pwn-vm [--iso <路径>]
      // [--disk-gb N] [--mem-mb N] [--cpus N]。数字收敛在 server 侧做。
      return {
        recipe: requirePositional(rest[0] ?? (flags.recipe as string | undefined), 'recipe', 'env build', 'recipe'),
        isoPath: flags.iso,
        diskGb: flags.diskGb,
        memMb: flags.memMb,
        cpus: flags.cpus,
      };
    }
    if (action === 'add') {
      // 参数式：--kind ssh --id xxx --host ...（校验在 server 侧统一做）
      // 1.5.10 一致性补齐：--recipe-ids（逗号分隔多值）/--os-family/--vmx 透传——
      // 服务端 environment/add 已支持（registry.ts OPTIONAL_STRING_FIELDS +
      // recipeIds 数组校验），CLI 此前把这三个旗标静默丢弃。
      return {
        id: rest[0] ?? flags.id,
        kind: flags.kind,
        name: flags.name,
        host: flags.host,
        container: flags.container,
        vmName: flags.vmName,
        address: flags.address,
        user: flags.user,
        keyPath: flags.keyPath,
        // 2.0.4 只密码设备：密码引用透传（引用不是本体，D-T4 可以走 flag；
        // 与 --key-path 同给时由 sshAuthMethod 定序——keyPath 优先）。
        passwordRef: flags.passwordRef,
        port: flags.port,
        recipeIds: typeof flags.recipeIds === 'string'
          ? (flags.recipeIds as string).split(',').map(s => s.trim()).filter(Boolean)
          : undefined,
        osFamily: flags.osFamily,
        vmx: flags.vmx,
      };
    }
    if (action === 'set') {
      // 2.0.6 条目改字段：zhishi env set <id> [--key-path P|--password-ref env:VAR]
      // [--user U] [--host H] [--address A] [--port N] [--os-family F]
      // [--clear key-path,password-ref]；不带任何字段 = 只读回显。
      const body: Record<string, unknown> = {
        id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'id', 'env set', 'id'),
      };
      for (const field of ['user', 'keyPath', 'passwordRef', 'host', 'address', 'osFamily', 'port']) {
        if (flags[field] !== undefined) body[field] = flags[field];
      }
      if (flags.clear !== undefined) body.clear = String(flags.clear);
      return body;
    }
    if (action === 'bind-recipes') {
      // 1.5.10 一致性补齐：zhishi env bind-recipes <id> --recipes a,b,c →
      // environment/bind-recipes { id, recipeIds }（服务端整体替换语义，
      // 主配方恒在——空集合/不含主配方由 server 拒绝）。
      return {
        id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'env-id', 'env bind-recipes', 'id'),
        recipeIds: typeof flags.recipes === 'string'
          ? (flags.recipes as string).split(',').map(s => s.trim()).filter(Boolean)
          : undefined,
      };
    }
    if (action === 'rebuild') {
      // 1.5.10：zhishi env rebuild <recipe> → environment/rebuild { recipe, workspace }
      // （强制重建镜像 + 换容器）。workspace 与 env up 一致：无 --cwd 回退进程 cwd。
      return {
        recipe: requirePositional(rest[0] ?? (flags.recipe as string | undefined), 'recipe', 'env rebuild', 'recipe'),
        workspace: String(flags.cwd || process.cwd()).trim(),
      };
    }
    if (action === 'reset') {
      // 1.5.10：zhishi env reset <id> → environment/reset { id, workspace? }
      // （镜像不动、换干净容器）。workspace 可选——缺省由 server 沿用旧容器
      // 登记的 workspace（envReset 回落），CLI 不擅自塞 cwd。
      return {
        id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'env-id', 'env reset', 'id'),
        workspace: flags.cwd ? String(flags.cwd).trim() : undefined,
      };
    }
    if (action === 'remove') {
      return { id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'env-id', 'env remove', 'id') };
    }
    if (action === 'rename') {
      // 1.6.6 改名（别名）：zhishi env rename <id> <新名称>（空串清除别名；
      // 只动 name 显示名，id 身份不改）
      return {
        id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'env-id', 'env rename', 'id'),
        name: rest[1] ?? '',
      };
    }
    if (action === 'open') {
      // 与 term open 一致：无 --cwd 时回退进程 cwd，保证 workspacePath 存在。
      return {
        id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'env-id', 'env open', 'id'),
        workspacePath: String(flags.cwd || process.cwd()).trim(),
        rows: flags.rows ? Number(flags.rows) : undefined,
        cols: flags.cols ? Number(flags.cols) : undefined,
      };
    }
    return {};
  }
// Generative UI widget readme. Accept any of:
  //   zhishi widget                         → action='list',    rest=[]           → modules=[]
  //   zhishi widget readme                  → action='readme',  rest=[]           → modules=[]
  //   zhishi widget readme chart            → action='readme',  rest=['chart']    → modules=['chart']
  //   zhishi widget readme chart interactive → rest=['chart','interactive']       → modules=['chart','interactive']
  //   zhishi widget chart                   → action='chart',   rest=[]           → modules=['chart']
  //   zhishi widget chart interactive       → action='chart',   rest=['interactive'] → modules=['chart','interactive']
  // Modules = positional args AFTER `widget`, minus any leading `readme`/`list` keyword.
  if (group === 'widget') {
    const candidates = [action, ...rest].filter(Boolean);
    const modules = candidates[0] === 'readme' || candidates[0] === 'list'
      ? candidates.slice(1)
      : candidates;
    return { modules };
  }
// Config commands
  if (group === 'config') {
    if (action === 'get') return { key: rest[0] || flags.key };
    if (action === 'set') return { key: rest[0] || flags.key, value: tryParseJson(rest[1] ?? String(flags.value ?? '')), dryRun: flags.dryRun };
    return {};
  }
// Task Center (v0.1.69) — covers all `zhishi task <action>` subcommands.
  //
  // The `actor` / `source` trust fields are NOT settable via the CLI; the
  // admin-api handler derives them from the calling process environment
  // (ZHISHI_PORT present → agent subprocess; otherwise user terminal).
  if (group === 'task') {
    if (action === 'list') {
      return {
        workspaceId: flags.workspaceId,
        status: flags.status,
        tag: flags.tag,
        includeDeleted: flags.includeDeleted,
        // 服务端 task/list 一直支持 includeSystem（Rust 同口径），但 CLI 此前
        // 没转发过这个标志 —— `--includeSystem` 会被解析成 flag 再被丢掉，
        // 于是系统内置任务（蒸馏弧等）在 CLI 视角下永远不可见。
        includeSystem: flags.includeSystem,
      };
    }
    if (action === 'get') return { id: requirePositional(rest[0] ?? (flags.id as string | undefined), 'task-id', 'task get', 'id') };
    if (action === 'accept') {
      return {
        id: rest[0],
        note: flags.note,
        artifactHash: flags.artifactHash,
      };
    }
    if (action === 'update-status') {
      return {
        id: rest[0],
        status: rest[1],
        message: flags.message,
      };
    }
    if (action === 'append-session') {
      return { id: rest[0], sessionId: rest[1] || flags.sessionId };
    }
    if (action === 'archive') return { id: rest[0], message: flags.message };
    // `remove` is the cron-side vocabulary for the same operation; before this
    // alias the CLI accepted `task remove` and forwarded to a non-existent
    // /api/admin/task/remove route, leaving the user with an opaque "Unknown
    // admin route" error (issue #205 gap #4). Accept both so AI / users who
    // generalized from `cron remove` don't hit a dead end.
    if (action === 'delete' || action === 'remove') return { id: rest[0] };
    if (action === 'create-direct') {
      assertStringFlag(flags.name, 'name');
      // Resolve task.md body: `--taskMdFile` (industry-standard for long
      // text — avoids shell-escape hell for multi-line / backtick / quoted
      // markdown) takes precedence over `--taskMdContent` when both are
      // set. Mirrors the `cron add --prompt-file` pattern above.
      const taskMdContent = resolveTaskMdContent(flags);
      const executionMode = (flags.executionMode as string | undefined) ?? 'once';
      maybeWarnRecurringWithoutInterval(executionMode, flags);
      return {
        name: rest[0] || flags.name,
        executor: flags.executor ?? 'agent',
        description: flags.description,
        workspaceId: flags.workspaceId,
        workspacePath: flags.workspacePath,
        taskMdContent,
        executionMode,
        runMode: flags.runMode,
        sourceThoughtId: flags.sourceThoughtId,
        tags: typeof flags.tags === 'string'
          ? (flags.tags as string).split(',').map(s => s.trim()).filter(Boolean)
          : undefined,
        dependsOn: typeof flags.dependsOn === 'string'
          ? (flags.dependsOn as string).split(',').map(s => s.trim()).filter(Boolean)
          : undefined,
        // Scheduling-detail fields the Rust TaskCreateDirectInput already
        // accepts. Before issue #205 only the create-from-alignment path
        // (which inherits them from the alignment session) could populate
        // these; the CLI parser dropped them on create-direct, forcing every
        // recurring task to default to 60 min and every cron / dispatchAt
        // schedule to be set via GUI afterward.
        intervalMinutes: parseIntervalMinutesFlag(flags.intervalMinutes),
        cronExpression: flags.cronExpression,
        cronTimezone: flags.cronTimezone,
        dispatchAt: parseDispatchAtFlag(flags.dispatchAt),
        notification: buildNotificationFromFlags(flags),
        // Per-task model override (D20: runtime/permissionMode/runtimeConfig
        // overrides were removed with the external runtimes).
        model: flags.model,
      };
    }
    if (action === 'update') {
      // Patch shape mirrors `create-direct`: the same flag set, but every
      // field is optional. Rust `TaskUpdateInput` treats `None` as
      // "leave unchanged" except for the explicit clear-override flag
      // (`clearProviderOverride`), which the CLI
      // exposes for the AI's "reset to follow Agent" intent.
      const id = requirePositional(rest[0] ?? (flags.id as string | undefined), 'task-id', 'task update', 'id');
      // `--taskMdFile` / `--taskMdContent` map to TaskUpdateInput.prompt
      // (Rust writes the body to task.md atomically under the row's write
      // lock). Reuse the create-side helper so size / NUL / file-not-found
      // errors stay consistent.
      const promptFromTaskMd =
        flags.taskMdFile !== undefined || flags.taskMdContent !== undefined
          ? resolveTaskMdContent(flags)
          : undefined;
      const executionMode = flags.executionMode as string | undefined;
      if (executionMode) maybeWarnRecurringWithoutInterval(executionMode, flags);
      const body: Record<string, unknown> = { id };
      if (flags.name !== undefined) body.name = flags.name;
      if (flags.executor !== undefined) body.executor = flags.executor;
      if (flags.description !== undefined) body.description = flags.description;
      if (executionMode !== undefined) body.executionMode = executionMode;
      if (flags.runMode !== undefined) body.runMode = flags.runMode;
      if (flags.intervalMinutes !== undefined) body.intervalMinutes = parseIntervalMinutesFlag(flags.intervalMinutes);
      if (flags.cronExpression !== undefined) body.cronExpression = flags.cronExpression;
      if (flags.cronTimezone !== undefined) body.cronTimezone = flags.cronTimezone;
      if (flags.dispatchAt !== undefined) body.dispatchAt = parseDispatchAtFlag(flags.dispatchAt);
      if (flags.model !== undefined) body.model = flags.model;
      if (flags.providerId !== undefined) body.providerId = flags.providerId;
      if (flags.clearProviderOverride) body.clearProviderOverride = true;
      if (typeof flags.tags === 'string') {
        body.tags = (flags.tags as string).split(',').map(s => s.trim()).filter(Boolean);
      }
      if (typeof flags.dependsOn === 'string') {
        body.dependsOn = (flags.dependsOn as string).split(',').map(s => s.trim()).filter(Boolean);
      }
      const notification = buildNotificationFromFlags(flags);
      // CLI merges with existing notification before sending — see the
      // notification-merge block in main() so partial patches like
      // `--notificationDesktop false` don't clobber sibling keys.
      if (notification !== undefined) body.notification = notification;
      if (promptFromTaskMd !== undefined) body.prompt = promptFromTaskMd;
      return body;
    }
    if (action === 'create-from-alignment') {
      // First positional MUST be the alignmentSessionId. Use --name for the
      // task title (to avoid ambiguity when the user writes a task name that
      // happens to parse as a sessionId). An empty alignmentSessionId will be
      // rejected by the Rust layer's `validate_safe_id`.
      assertStringFlag(flags.name, 'name');
      return {
        name: flags.name,
        executor: flags.executor ?? 'agent',
        description: flags.description,
        workspaceId: flags.workspaceId,
        workspacePath: flags.workspacePath,
        alignmentSessionId: flags.alignmentSessionId ?? rest[0],
        executionMode: flags.executionMode ?? 'once',
        runMode: flags.runMode,
        sourceThoughtId: flags.sourceThoughtId,
        tags: typeof flags.tags === 'string'
          ? (flags.tags as string).split(',').map(s => s.trim()).filter(Boolean)
          : undefined,
        dependsOn: typeof flags.dependsOn === 'string'
          ? (flags.dependsOn as string).split(',').map(s => s.trim()).filter(Boolean)
          : undefined,
        // Identical override contract to create-direct above — keep these two
        // in lockstep.
        model: flags.model,
      };
    }
    if (action === 'run' || action === 'rerun') {
      return { id: rest[0] || flags.id };
    }
    return {};
  }
  // Auto loop（1.7.7 收敛：三输入 + 可选空转话术，无策略文件）。
  // criteria 是可重复旗标（cli-args），数组直传；--stall-prompt 缺省 = 内置
  // 通用话术，off = 关闭（纯继续）。
  if (group === 'auto-run') {
    if (action === 'start') {
      return {
        name: rest[0] ?? flags.name,
        goal: flags.goal,
        envKey: flags.envKey,
        criteria: flags.criteria,
        budget: {
          kind: flags.budgetKind,
          limit: flags.budgetLimit !== undefined ? Number(flags.budgetLimit) : undefined,
        },
        ...(flags.stallPrompt !== undefined ? { stallPrompt: flags.stallPrompt } : {}),
        ...(typeof flags.verifyCmd === 'string' && flags.verifyCmd.trim()
          ? {
              verification: {
                command: flags.verifyCmd.trim(),
                ...(flags.verifyExit !== undefined ? { expectExitCode: Number(flags.verifyExit) } : {}),
                ...(typeof flags.verifyContains === 'string' ? { expectContains: flags.verifyContains } : {}),
                ...(flags.verifyTimeoutMs !== undefined ? { timeoutMs: Number(flags.verifyTimeoutMs) } : {}),
                ...(typeof flags.verifyBaselineEnv === 'string' ? { baselineEnvKey: flags.verifyBaselineEnv } : {}),
                ...(flags.verifyBaselineExit !== undefined ? { baselineExpectExitCode: Number(flags.verifyBaselineExit) } : {}),
                ...(typeof flags.verifyBaselineContains === 'string' ? { baselineExpectContains: flags.verifyBaselineContains } : {}),
              },
            }
          : {}),
        workspace: flags.workspace,
      };
    }
    if (action === 'stop') return { id: rest[0] ?? flags.id };
    if (action === 'show') return { id: rest[0] ?? flags.id };
    if (action === 'watch') return { id: rest[0] ?? flags.id };
    if (action === 'list' || action === 'clear') {
      return { workspace: flags.workspace, id: flags.id };
    }
    return {};
  }
  // Claim（1.7.2 M5：会话级记忆快照的人侧入口——列表/遗忘）
  if (group === 'claim') {
    if (action === 'list') return { sessionId: rest[0] ?? flags.sessionId };
    if (action === 'forget') return { sessionId: rest[0], id: rest[1] ?? flags.id };
    return {};
  }
  // 团队大脑鉴权管理（1.8.7 P1）：role 枚举在 CLI 侧校验——非法值直接拒绝，
  // 不发 server。secret 只存在于 add 的响应里（服务端只存哈希）。
  if (group === 'auth') {
    if (action === 'add') {
      const role = String(flags.role ?? '');
      if (!['readonly', 'operator', 'reviewer'].includes(role)) {
        console.error(`Error: --role 非法 "${role}"（允许：readonly / operator / reviewer）`);
        process.exit(1);
      }
      return { name: rest[0] ?? flags.name, role };
    }
    if (action === 'revoke') return { id: rest[0] ?? flags.id };
    return {};
  }
return flags;
}
/** Try to parse a string as JSON, otherwise return as-is */
function tryParseJson(value: string | undefined): unknown {
  if (value === undefined) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
/** Hard cap for `--taskMdContent` (inline string). Mirrors the `--taskMdFile`
 *  1 MB cap so neither ingress path can ship a pathologically large body
 *  through to Rust, where it would bloat `.task/<id>/task.md` without bound. */
const TASK_MD_MAX_BYTES = 1024 * 1024;
/**
 * Resolve `task create-direct --taskMdFile` / `--taskMdContent` into a
 * single `taskMdContent` string.
 *
 * Precedence (both flags set → `--taskMdFile` wins):
 *   1. `--taskMdFile <path>` — read the file (size + NUL guarded).
 *      Chosen as primary because inline markdown on the shell is hostile to
 *      backticks, quotes, and newlines.
 *   2. `--taskMdContent <string>` — raw inline content (size-guarded).
 *
 * Earlier revisions silently joined trailing positional args as a "legacy"
 * fallback — that was undocumented surface area and a fat-fingered positional
 * could silently become task body. Removed after cross-review (v0.1.69).
 */
function resolveTaskMdContent(
  flags: Record<string, unknown>,
): string | undefined {
  const filePath = flags.taskMdFile;
  if (filePath !== undefined && filePath !== '') {
    if (typeof filePath !== 'string') {
      console.error('Error: --taskMdFile must be a file path string');
      process.exit(2);
    }
    try {
      // 顶层 import（与 readTextFileFlag 同款）：ESM 下裸 require 未定义。
      const stat = statSync(filePath);
      if (stat.size > TASK_MD_MAX_BYTES) {
        console.error(`Error: --taskMdFile "${filePath}" is ${stat.size} bytes, exceeds ${TASK_MD_MAX_BYTES} (1 MB) limit`);
        process.exit(1);
      }
      const raw = readFileSync(filePath, 'utf-8');
      if (raw.includes('\0')) {
        console.error(`Error: --taskMdFile "${filePath}" contains NUL bytes (is this a binary file?)`);
        process.exit(1);
      }
      return raw;
    } catch (err) {
      console.error(`Error: failed to read --taskMdFile "${filePath}": ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }
  }
  const contentFlag = flags.taskMdContent;
  if (typeof contentFlag === 'string' && contentFlag !== '') {
    // Byte-length cap — a 1 MB inline arg on the shell is almost always a
    // copy-paste gone wrong, and downstream JSON serialisation / logging
    // would otherwise choke silently.
    const byteLen = Buffer.byteLength(contentFlag, 'utf-8');
    if (byteLen > TASK_MD_MAX_BYTES) {
      console.error(`Error: --taskMdContent is ${byteLen} bytes, exceeds ${TASK_MD_MAX_BYTES} (1 MB) limit. Use --taskMdFile for large content.`);
      process.exit(1);
    }
    return contentFlag;
  }
  return undefined;
}
/**
 * Build a `notification` sub-object from the `--notification*` flags so the
 * Rust `TaskCreateDirectInput.notification` / `TaskUpdateInput.notification`
 * field (`Option<NotificationConfig>`) round-trips cleanly.
 *
 * Returns `undefined` when no notification flag was set — the Rust update
 * path treats `None` as "leave unchanged", and create-direct already defaults
 * to `{ desktop: true }` via serde so omitting it is the right behavior.
 *
 * Flags supported:
 *   --notificationDesktop true|false        Toggle desktop notification (default true)
 *   --notificationEvents done,blocked,...   Comma-separated event filter
 */
function buildNotificationFromFlags(
  flags: Record<string, unknown>,
): Record<string, unknown> | undefined {
  const desktop = flags.notificationDesktop;
  const events = flags.notificationEvents;
  if (
    desktop === undefined
    && events === undefined
  ) {
    return undefined;
  }
  const out: Record<string, unknown> = {};
  if (desktop !== undefined) {
    // Accept `true` / `false` strings (CLI parser leaves un-quoted bools as
    // strings) and any truthy/falsy value; explicit `false` MUST disable.
    if (typeof desktop === 'boolean') {
      out.desktop = desktop;
    } else if (typeof desktop === 'string') {
      const v = desktop.toLowerCase();
      if (v === 'false' || v === '0' || v === 'no' || v === 'off') {
        out.desktop = false;
      } else {
        out.desktop = true;
      }
    } else {
      out.desktop = !!desktop;
    }
  }
  if (events !== undefined) {
    if (typeof events !== 'string') {
      console.error('Error: --notificationEvents must be a comma-separated string (e.g. done,blocked,endCondition)');
      process.exit(2);
    }
    const eventsList = events.split(',').map(s => s.trim()).filter(Boolean);
    if (eventsList.length === 0) {
      // Empty list would silently mean "subscribe to nothing" — almost
      // certainly a typo (`--notificationEvents=,,,` or empty string).
      console.error('Error: --notificationEvents resolved to an empty list. Pass at least one event (e.g. done,blocked,endCondition) or omit the flag to use the default set.');
      process.exit(2);
    }
    out.events = eventsList;
  }
  return out;
}
/**
 * Parse `--dispatchAt` flag into milliseconds since epoch. Accepts either a
 * raw epoch-ms integer (what Rust persists) or an ISO 8601 / RFC 3339 string
 * (what humans type). Bails with a precise error on unparseable input — a
 * silent fall-through would later become a confusing "task never fires"
 * because Rust treats `None` as "no schedule".
 */
function parseDispatchAtFlag(raw: unknown): number | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    console.error('Error: --dispatchAt must be a number (epoch ms) or an ISO 8601 timestamp');
    process.exit(2);
  }
  const trimmed = raw.trim();
  // Pure-integer path: epoch-ms (the Rust wire format). `parseInt` would
  // silently chop `"123abc"`; require the whole string to be digits to
  // surface typos.
  if (/^-?\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) {
    console.error(`Error: --dispatchAt "${raw}" is not a valid timestamp (try epoch ms or ISO 8601, e.g. 2026-06-01T09:00:00+08:00)`);
    process.exit(2);
  }
  return ms;
}
/**
 * Recurring tasks with no explicit interval / cron silently default to 60min
 * on the Rust side (`schedule_from_task` falls through to
 * `interval_minutes.unwrap_or(60).max(5)`). Surface this so the AI / user
 * doesn't ship a "let me poll every minute" task that quietly runs hourly.
 * Print to stderr so JSON output stays parseable.
 */
function maybeWarnRecurringWithoutInterval(
  executionMode: string,
  flags: Record<string, unknown>,
): void {
  if (executionMode !== 'recurring') return;
  if (flags.intervalMinutes !== undefined || flags.cronExpression !== undefined) {
    return;
  }
  console.error(
    'Warning: --executionMode recurring without --intervalMinutes or --cronExpression — '
    + 'task will run every 60 minutes (Rust default). Add --intervalMinutes <n> to set the cadence.',
  );
}
/**
 * Parse `--intervalMinutes` into a positive integer. Without this validator
 * `Number("abc")` produces `NaN`, which `JSON.stringify` emits as `null`,
 * which Rust serde drops via `#[serde(default)]` → the task silently falls
 * back to the 60-minute default with no error surfaced to the user.
 * Codex review (issue #205) caught this as a class-of-bug pattern.
 */
function parseIntervalMinutesFlag(raw: unknown): number | undefined {
  if (raw === undefined) return undefined;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
    console.error(`Error: --intervalMinutes must be a positive integer (got: ${JSON.stringify(raw)})`);
    process.exit(2);
  }
  if (n < 5) {
    // The Rust scheduler clamps to .max(5), so anything lower would silently
    // be ignored. Reject so the user knows their "every 2 min" turned into
    // "every 5 min" before they ship a misconfigured cadence.
    console.error(`Error: --intervalMinutes minimum is 5 (got: ${n}). The scheduler enforces this floor; lower values are silently clamped.`);
    process.exit(2);
  }
  return n;
}
// ---------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------
main().catch(err => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
