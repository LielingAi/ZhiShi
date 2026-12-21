/**
 * CLI 输出格式化 helpers——从 3100+ 行 zhishi.ts 拆出。
 */
import { homedir } from 'os';
import { getZhiShiDataDir } from '../shared/app-dirs';

let FORMAT_REMOTE = false;
export function setFormatRemote(v: boolean): void {
  FORMAT_REMOTE = v;
}

export function printTaskCreateResult(data: Record<string, unknown>): void {
  // Handler returns { task, dispatched?, runResult? } — `task` is the full
  // Task record; `dispatched/runResult` appear when the caller passed --run.
  const task = (data?.task as Record<string, unknown>) ?? data;
  const id = String(task?.id ?? '');
  const name = String(task?.name ?? '');
  let displayDocs: string;
  if (FORMAT_REMOTE) {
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
export function printEnvEngines(data: Record<string, unknown>): void {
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
export function printEnvList(environments: Array<Record<string, unknown>>): void {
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
export function printLineList(lines: Array<Record<string, unknown>>): void {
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
export function printEnvRecipes(recipes: Array<Record<string, unknown>>, root?: string): void {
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
export function printEnvInstances(instances: Array<Record<string, unknown>>): void {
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
export function printEnvDiscover(data: {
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
export function printAgentShow(data: Record<string, unknown>): void {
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
export function printTaskDispatchResult(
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
export function printModelList(providers: Array<Record<string, unknown>>): void {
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
export function printAgentList(agents: Array<Record<string, unknown>>): void {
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
export function printStatus(data: Record<string, unknown>): void {
  console.log(`Default provider: ${data.defaultProvider}`);
  console.log(`Agents: ${data.agents}`);
}
export function printTaskList(tasks: Array<Record<string, unknown>>): void {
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
export function printTaskDetail(task: Record<string, unknown>): void {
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
export function formatObject(obj: Record<string, unknown> | undefined, indent = '  '): string {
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
