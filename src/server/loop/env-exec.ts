/**
 * M1 — 环境执行通道（「工具执行体挂环境层」本体）。
 *
 * 把一条 shell 命令送进选定的研究环境（EnvironmentEntry）执行：
 *
 *   EnvironmentEntry(kind vm/ssh, address/host, user, keyPath, port)
 *     → ssh target 解析（resolveSshTarget；vm 缺 address → 「环境未就绪」）
 *     → ssh argv 组装（buildSshArgv，纯函数）
 *     → 可注入 exec 执行（EnvExec，照 vm-lifecycle 的 VmExec 模式，
 *       单测绝不真碰 ssh）
 *     → 输出截断（head+tail 各 ~15KB，中间标 [truncated]）
 *
 * SSH 持久连接用 ControlMaster（ControlPersist=10m），避免 agent loop
 * 里每命令一次 TCP+握手——但仅 POSIX 宿主启用；Windows OpenSSH 的 mux
 * 实现不稳（实测 master 即建即断、首个会话 stdout 被吞），win32 默认
 * 每命令一次握手（见 buildSshArgv 注释）。BatchMode 禁交互、
 * accept-new 免首次主机确认。
 * 凭据纪律（D-T4）：keyPath 引用私钥 / passwordRef 引用密码（env:VAR），
 * 本体永不落盘。2.0.4 起 ssh 通道支持只密码设备（推不进公钥的嵌入式/
 * 网络设备/老服务器）：无 keyPath 有 passwordRef → 密码执行通道
 * （win32 plink -pw / posix SSH_ASKPASS，见 sshAuthMethod 与
 * execInEnvironment 密码分支）；文件传输暂不支持（明确报错，
 * 见 sshFileChannelUnsupported）。
 *
 * kind=docker 的条目走 docker exec 通道（resolveExecTarget 分派，
 * buildDockerExecArgv 组参）——2026-08-17 接通,不再是 M1 断点。
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';

import { getZhiShiDataDir } from '../../shared/app-dirs';
import type { EnvironmentEntry } from '../../shared/config-types';
import {
  buildPlinkArgs,
  ensurePlinkAvailable,
  resolveHostKeyFingerprints,
} from '../environment/vm-adopt';
import { vmGuestExec } from '../environment/vm-guest-exec';
import { osFamilyOf, psEmbedCommand, psEncode, psShellWrapper } from '../environment/os-family';
import type { VmExec } from '../environment/vm-lifecycle';
import { loadConfig } from '../utils/admin-config';
import { augmentedProcessEnv, resolveCommand } from '../utils/env-utils';
import { spawn as spawnSubprocess } from '../utils/subprocess';

export type EnvResult<T> = ({ ok: true } & T) | { ok: false; error: string };

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface EnvExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  /** true = stdout 或 stderr 被截断（见 truncateOutput）。 */
  truncated: boolean;
}

/** 与 vm-lifecycle 的 VmExec 同形：argv + 超时 → 进程结果。 */
export interface EnvExecProcessResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  /** spawn 级错误（ENOENT 等，进程根本没起来）或超时。 */
  error?: string;
}

export type EnvExec = (
  argv: string[],
  timeoutMs: number,
  /** 2.0.4：密码引用通道的额外子进程环境（SSH_ASKPASS 三件套）——
   * 缺省 undefined = 与既有调用逐字节同形。 */
  opts?: { env?: Record<string, string> },
) => Promise<EnvExecProcessResult>;

export interface EnvExecOptions {
  exec?: EnvExec;
  /** 单命令超时（默认 DEFAULT_TIMEOUT_MS；工具层可被参数覆盖）。 */
  timeoutMs?: number;
  /** 输出截断阈值（每侧字节数，默认 OUTPUT_LIMIT_BYTES）。 */
  maxOutputBytes?: number;
  /** 显式覆盖 ControlMaster 开关（默认：win32 关、POSIX 开，见 buildSshArgv）。 */
  controlMaster?: boolean;
  /**
   * 2.2.1：跳过远端 `timeout` 包装（默认 false = 包装）。
   * 只给「设计上立即返回」的命令用（env_bg start：后台进程已脱离，
   * 前台 pid 回写秒回）。包装层是 `sh -c "C=\"…\""` 的逃逸引号形态，
   * 在 Node 直接 spawn MSYS ssh 时会被引号解析吃掉；即时命令不需要它。
   */
  skipRemoteTimeout?: boolean;
  /** 测试注入:guest 通道(断网 VM)的 vmrun exec(绝不真调 vmrun)。 */
  guestExec?: VmExec;
  /**
   * 2.0.4 密码通道测试注入（生产缺省走真实实现）：
   * - passwordStrategy 显式选 plink/askpass（缺省 win32→plink、其余→askpass）；
   * - sshPasswordChannel 覆盖 plink 可用性/hostkey 指纹/askpass 脚本路径。
   */
  passwordStrategy?: 'plink' | 'askpass';
  sshPasswordChannel?: {
    ensurePlink(): Promise<{ ok: true; path: string } | { ok: false; error: string }>;
    resolveHostKeyFingerprints(host: string): Promise<string[] | undefined>;
    askpassScriptPath(): string;
  };
}

export interface SshTarget {
  /** user@host 或 host（user 缺省时用本机用户名，与 `env open` 语义一致）。 */
  destination: string;
  host: string;
  user?: string;
  port?: number;
  keyPath?: string;
  /**
   * 2.0.4 只密码设备：密码引用（D-T4，引用不落盘）。语义（sshAuthMethod）：
   * 有 keyPath → 密钥认证（passwordRef 对 ssh 通道不生效，VM 条目可借此
   * 双通道共存）；无 keyPath 有 passwordRef → 密码执行通道；两者皆无 →
   * 走 ssh 缺省（agent/默认密钥）。
   */
  passwordRef?: string;
}

export const DEFAULT_TIMEOUT_MS = 120_000;
/** head+tail 各保留的字节数（超出部分中间标 [truncated]）。 */
export const OUTPUT_LIMIT_BYTES = 15 * 1024;
/** ControlMaster 控制连接空闲保活时间。 */
export const CONTROL_PERSIST = '10m';

// ---------------------------------------------------------------------------
// Pure — target resolution / argv assembly / truncation
// ---------------------------------------------------------------------------

/**
 * EnvironmentEntry → 执行通道。
 * - kind local：宿主机直 spawn（win32 无 ControlMaster/ssh 问题；design
 *   §2 本地研究环境）——命令经 OS 家族包装（windows → powershell
 *   EncodedCommand，与 ssh 通道的远端包装同一口径）。
 * - kind ssh：host 必填（registry 校验保证；防御性再查一次）。
 * - kind vm：有 address → ssh；无 address（断网隔离）→ guest 通道
 *   （vmrun runProgramInGuest,经 vmGuestExec）。两者都没有 → 「环境未就绪」。
 * - kind docker：container 必填；执行走 docker exec(无 ssh)。
 */
export type ExecTarget =
  | { channel: 'local' }
  | { channel: 'ssh'; target: SshTarget }
  | { channel: 'docker'; container: string }
  | { channel: 'guest'; entry: EnvironmentEntry };

export function resolveExecTarget(entry: EnvironmentEntry): EnvResult<{ execTarget: ExecTarget }> {
  if (entry.kind === 'local') {
    return { ok: true, execTarget: { channel: 'local' } };
  }
  if (entry.kind === 'docker') {
    if (!entry.container) {
      return { ok: false, error: `环境 "${entry.id}" 缺少 container 字段(docker 条目的定位锚)` };
    }
    return { ok: true, execTarget: { channel: 'docker', container: entry.container } };
  }
  if (entry.kind === 'vm' && !entry.address) {
    // 断网隔离 VM:guest-exec 是唯一通道(vmrun 客户机通道,不依赖网络)。
    if (entry.vmName || entry.vmx) {
      return { ok: true, execTarget: { channel: 'guest', entry } };
    }
    return { ok: false, error: `环境 "${entry.id}" 未就绪:VM 无可达地址且无 vmx/vmName 定位锚(guest-exec 也够不到)` };
  }
  const ssh = resolveSshTarget(entry);
  if (!ssh.ok) return ssh;
  return { ok: true, execTarget: { channel: 'ssh', target: ssh.target } };
}

/**
 * guest 密码外部引用解析(D-T4:不落盘、不存本体)。v1 只支持 `env:VAR_NAME`
 * ——从宿主进程环境现场取（secrets.env 启动加载后同样命中）。无引用/
 * 变量未设/空值 → null(调用方给指引)。
 */
export function resolvePasswordRef(ref: string | undefined): string | null {
  if (!ref) return null;
  const m = /^env:([A-Za-z_][A-Za-z0-9_]*)$/.exec(ref.trim());
  if (!m) return null;
  const v = process.env[m[1]];
  return v ? v : null;
}

// ---------------------------------------------------------------------------
// 2.0.4 只密码设备 —— ssh 密码执行通道（纯函数层）
// ---------------------------------------------------------------------------

/**
 * ssh 通道认证方式分派（纯函数）：
 * - key：有 keyPath——密钥认证（passwordRef 存在也不生效；VM 条目的
 *   passwordRef 是 guest 通道的，双通道共存合法）；
 * - password：无 keyPath 有 passwordRef——只密码设备，走密码执行通道；
 * - agent：两者皆无——ssh 缺省（agent / 默认密钥），行为与 2.0.4 前一致。
 *
 * 注意「key 优先」对 kind=vm 是**设计**（断网时走 vmrun 的密码引用、联网时
 * 走密钥），不是可以随手改的默认值；但对只认密码的目标它就是坑——所以
 * 冲突要有声音，见 authConflictHint / registry 的 ssh 条目校验。
 */
export function sshAuthMethod(target: SshTarget): 'key' | 'password' | 'agent' {
  if (target.keyPath) return 'key';
  if (target.passwordRef) return 'password';
  return 'agent';
}

/**
 * 密钥与密码引用同时在场时的诊断句（null = 不冲突 / 非 ssh 目标）。
 * 执行失败时贴进 stderr：用户对着「Permission denied (publickey...)」不会
 * 想到是条目里一个自己没填过的 keyPath 在生效。
 */
export function authConflictHint(target: SshTarget | null): string | null {
  if (!target || !target.keyPath || !target.passwordRef) return null;
  return (
    '（zhishi 提示：该条目同时配了 keyPath 与 passwordRef——ssh 通道密钥优先，passwordRef 不生效。' +
    '目标若只认密码，先用 `zhishi env set <id> --clear key-path` 摘掉密钥引用。）'
  );
}

/** ASKPASS 脚本读取的密码环境变量名（子进程注入，不进 argv/日志）。 */
export const SSH_ASKPASS_PASSWORD_ENV = 'ZHISHI_SSH_ASKPASS_PASSWORD';

/**
 * 幂等落盘 SSH_ASKPASS 助手脚本（posix 密码通道用）：ssh 无 TTY 时经
 * SSH_ASKPASS 收集密码，脚本只负责把本次执行注入的环境变量打出来。
 * 脚本本身不含任何秘密——秘密在每次 spawn 的子进程环境里。
 */
export function ensureAskpassScript(dataDir: string): string {
  const path = join(dataDir, 'ssh-askpass.sh');
  const content =
    '#!/bin/sh\n' +
    '# ZhiShi SSH_ASKPASS helper（2.0.4 密码引用通道）：打印本次执行注入的密码环境变量。\n' +
    `printf '%s' "$${SSH_ASKPASS_PASSWORD_ENV}"\n`;
  try {
    let current: string | null = null;
    try {
      current = readFileSync(path, 'utf-8');
    } catch {
      current = null; // 缺失或断链——重写（writeFileSync 跟随 symlink 的失败形态可接受：数据目录本机可信）
    }
    if (current !== content) writeFileSync(path, content, { mode: 0o700 });
  } catch {
    // best-effort：写不进时 spawn 会给出清晰错误（ENOENT/权限）。
  }
  return path;
}

/** posix 密码通道的子进程环境三件套（SSH_ASKPASS / REQUIRE=force / 密码载体）。 */
export function buildSshPasswordEnv(password: string, askpassScriptPath: string): Record<string, string> {
  return {
    SSH_ASKPASS: askpassScriptPath,
    SSH_ASKPASS_REQUIRE: 'force',
    [SSH_ASKPASS_PASSWORD_ENV]: password,
  };
}

/** OS 家族分派的远端命令包装（buildSshArgv / buildSshPasswordArgv 同口径）。 */
function wrapRemoteCommand(command: string, family?: 'linux' | 'windows'): string {
  return family === 'windows'
    ? `powershell -NoProfile -EncodedCommand ${psEncode(psShellWrapper(command))}`
    : command;
}

/**
 * posix 宿主的密码执行 argv（纯函数）：与 buildSshArgv 的差别——
 * 无 BatchMode（BatchMode=yes 会让 ssh 拒绝一切交互，ASKPASS 永不被
 * 咨询），加 NumberOfPasswordPrompts=1（密码错时一次即败，不循环问），
 * 无 -i（密码通道不携带密钥）。accept-new / ConnectTimeout / ControlMaster
 * 平台缺省与远端包装与 buildSshArgv 严格同口径。
 */
export function buildSshPasswordArgv(
  target: SshTarget,
  command: string,
  opts?: { controlMaster?: boolean; osFamily?: 'linux' | 'windows' },
): string[] {
  const controlMaster = opts?.controlMaster ?? process.platform !== 'win32';
  const argv = [
    'ssh',
    '-o', 'NumberOfPasswordPrompts=1',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ConnectTimeout=10',
  ];
  if (controlMaster) {
    argv.push(
      '-o', 'ControlMaster=auto',
      '-o', `ControlPath=${join(controlSocketDir(), '%r@%h:%p')}`,
      '-o', `ControlPersist=${CONTROL_PERSIST}`,
    );
  }
  if (target.port) argv.push('-p', String(target.port));
  argv.push(target.destination, wrapRemoteCommand(command, opts?.osFamily));
  return argv;
}

/**
 * win32 宿主的密码执行 argv（纯函数）：plink 密码通道（与密钥引导同一
 * 套纪律：-batch 禁交互 + -hostkey 钉指纹）。user 缺省取当前用户名
 * （与 ssh 的 destination 语义对齐）。buildPlinkArgsWithPort 的同构
 * 实现（避免 loop → key-bootstrap 的反向依赖），改动须同步两处。
 */
export function buildPlinkPasswordArgv(
  plinkPath: string,
  target: SshTarget,
  command: string,
  password: string,
  hostkeyFingerprints: string[],
): string[] {
  const user = target.user ?? userInfo().username;
  const args = buildPlinkArgs(plinkPath, user, target.host, password, command, hostkeyFingerprints);
  if (target.port !== undefined) {
    const targetIdx = args.indexOf(`${user}@${target.host}`);
    if (targetIdx > 0) args.splice(targetIdx, 0, '-P', String(target.port));
  }
  return args;
}

/**
 * 文件传输的密码通道护栏：v1 只密码设备仅命令执行可用，
 * scp（双向）对密码条目给**明确错误**而不是默默挂起在
 * BatchMode/密码提示上。返回 null = 不受限；否则为错误文案。
 */
export function sshFileChannelUnsupported(target: SshTarget, what: string): string | null {
  if (sshAuthMethod(target) !== 'password') return null;
  return (
    `该环境走密码引用认证（D-T4），${what}暂不支持密码通道（v1 仅命令执行）。\n` +
    '方案：给条目配 keyPath（zhishi env add 可现场输一次密码自动推公钥），' +
    `或先用「环境内命令」完成任务后再取结果。`
  );
}

/** docker 执行 argv:docker exec <container> bash -lc <command>(配方镜像的
 *  WORKDIR 即 /workspace,不加 -w 强写,尊重配方)。非交互(-i 免,命令经
 *  argv 单参数传入,不读 stdin)。 */
export function buildDockerExecArgv(container: string, command: string): string[] {
  return ['docker', 'exec', container, 'bash', '-lc', command];
}

/**
 * 1.7.8 本机执行 argv（kind='local'，纯函数）：宿主机直 spawn，无 ssh。
 * OS 家族分派与 buildSshArgv 的远端包装完全同一口径——windows →
 * powershell -EncodedCommand(psShellWrapper：cmd /c + $LASTEXITCODE 透传)；
 * linux → bash -c（本地研究环境定位是 Windows 宿主，linux 分支只为
 * 家族函数的完备性）。
 *
 * 与 ssh/docker 通道不同：local 的 argv 直接就是 spawn 参数表，**超时杀
 * 包装在此内部按 argv 组装**（buildWindowsTimeoutEncodedCommand 的载荷
 * 作 -EncodedCommand 值）——不能复用 ssh 通道「整条命令行塞进末位元素、
 * 远端 shell 再解析」的口径（那会把 wrapper 当成 powershell 的一个参数）。
 * timeoutMs 缺省 = 不包（调用方测试/裸用）。
 */
export function buildLocalExecArgv(
  command: string,
  family: 'linux' | 'windows' = 'windows',
  timeoutMs?: number,
): string[] {
  if (family === 'windows') {
    if (timeoutMs !== undefined) {
      return [
        'powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass',
        '-EncodedCommand', buildWindowsTimeoutEncodedCommand(command, timeoutMs),
      ];
    }
    return ['powershell', '-NoProfile', '-EncodedCommand', psEncode(psShellWrapper(command))];
  }
  if (timeoutMs !== undefined) {
    return ['bash', '-c', buildRemoteTimeoutWrapper(command, timeoutMs, 'linux')];
  }
  return ['bash', '-c', command];
}

// ---------------------------------------------------------------------------
// Pure — 交互终端(pty attach)argv 组装(1.3.3)
// ---------------------------------------------------------------------------

/** linux 交互 shell 脚本:优先 bash,缺失回退 sh(`[ -x ]` 探测,先探测
 *  后 exec——探测失败时 stderr 干净,不脏用户终端首屏)。 */
export const LINUX_INTERACTIVE_SHELL_SCRIPT = '[ -x /bin/bash ] && exec /bin/bash; exec sh';

/**
 * 交互 shell 选择(OS 家族分派,1.3.3 attach):
 * - linux → sh 包装的 bash 回退链(容器可能是 alpine 系,没有 bash);
 * - windows → cmd.exe(所有 Windows 容器/主机都必有;powershell 在
 *   nanoserver 系容器缺席,不做默认)。
 * 返回值按通道有两种用法:docker 拆成 argv 元素(`sh -c <script>`),
 * ssh 作为**单元素**远端命令(远端登录 shell 解释,与 buildSshArgv 同口径)。
 */
export function interactiveShellScript(family: 'linux' | 'windows'): string {
  return family === 'windows' ? 'cmd.exe' : LINUX_INTERACTIVE_SHELL_SCRIPT;
}

/**
 * docker 交互终端 argv（不含程序名——调用方以 spec.file 单独传，与
 * node-pty spawn(file, args) 契约一致）：`exec -it <container> <shell...>`。
 * `-it` 分配 TTY + 保持 stdin——真终端的先决条件(与 resolveEnvOpenCommand
 * 的 `docker exec -it ... bash` 同语义,但 shell 带 sh 回退链)。
 * linux 形态 shell 拆为 argv 元素(sh -c <script>);windows 形态直接 cmd.exe。
 */
export function buildPtyDockerExecArgv(container: string, family: 'linux' | 'windows' = 'linux'): string[] {
  if (family === 'windows') {
    return ['exec', '-it', container, 'cmd.exe'];
  }
  return ['exec', '-it', container, 'sh', '-c', LINUX_INTERACTIVE_SHELL_SCRIPT];
}

/**
 * ssh 交互终端 argv（不含程序名——调用方以 spec.file 单独传，与
 * node-pty spawn(file, args) 契约一致）：与 buildSshArgv 同口径
 * (BatchMode/accept-new/ConnectTimeout/ControlMaster 平台缺省/keyPath/
 * port),差别:
 * - `-tt` 强制远端分配 TTY(缺了远端 shell 不带终端,vim/top 不可用);
 * - 命令位是交互 shell 脚本(单元素),不是一次性命令。
 * BatchMode=yes 保持(D-T4:keyPath 认证,禁交互密码提示——attach 若
 * 密钥未配置会立即失败并回显,不会卡在密码输入)。
 */
export function buildPtySshArgv(
  target: SshTarget,
  family: 'linux' | 'windows' = 'linux',
  opts?: { controlMaster?: boolean },
): string[] {
  const controlMaster = opts?.controlMaster ?? process.platform !== 'win32';
  const argv = [
    '-tt',
    '-o', 'BatchMode=yes',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ConnectTimeout=10',
  ];
  if (controlMaster) {
    argv.push(
      '-o', 'ControlMaster=auto',
      '-o', `ControlPath=${join(controlSocketDir(), '%r@%h:%p')}`,
      '-o', `ControlPersist=${CONTROL_PERSIST}`,
    );
  }
  if (target.keyPath) argv.push('-i', target.keyPath);
  if (target.port) argv.push('-p', String(target.port));
  argv.push(target.destination, interactiveShellScript(family));
  return argv;
}

/** pty.spawn 的宿主二进制 + argv(纯函数,file 是裸命令名——调用方经
 *  resolveCommand 解析全路径,与 defaultEnvExec 同一口径)。 */
export interface PtySpawnSpec {
  file: string;
  args: string[];
  /** guest shell 家族(调用方选择 pty 语义/终端名时用)。 */
  family: 'linux' | 'windows';
}

/**
 * EnvironmentEntry → 交互终端 spawn 规格(1.3.3 attach)。
 * 分派口径与 execInEnvironment 的 resolveExecTarget 完全一致:
 * - docker → `docker exec -it`(buildPtyDockerExecArgv);
 * - vm/ssh → `ssh -tt`(buildPtySshArgv);
 * - guest(断网隔离 VM)→ 明确拒绝:vmrun 客户机通道无 TTY,交互终端
 *   结构性不存在(与 environment/exec 的 guest 一次性通道不同级)。
 */
export function buildPtySpawnSpec(
  entry: EnvironmentEntry,
  opts?: { controlMaster?: boolean },
): EnvResult<{ spec: PtySpawnSpec }> {
  const resolved = resolveExecTarget(entry);
  if (!resolved.ok) return resolved;

  const family = osFamilyOf(entry);
  if (resolved.execTarget.channel === 'guest') {
    return {
      ok: false,
      error:
        `环境 "${entry.id}" 是断网隔离 VM——guest-exec 通道(vmrun)没有 TTY,` +
        '交互终端结构性不可用。给 VM 配好网络并补 address 后走 SSH 通道 attach。',
    };
  }
  if (resolved.execTarget.channel === 'docker') {
    return {
      ok: true,
      spec: { file: 'docker', args: buildPtyDockerExecArgv(resolved.execTarget.container, family), family },
    };
  }
  if (resolved.execTarget.channel === 'local') {
    // 1.7.8：宿主 PTY（design §2——交互式 WinDbg/cdb 会话的落点）。
    // windows 家族直接 cmd.exe（无参数即交互 shell）；linux 家族走
    // bash 回退链（与 docker linux 容器同形状，单元素脚本）。
    if (family === 'windows') {
      return { ok: true, spec: { file: 'cmd.exe', args: [], family } };
    }
    return { ok: true, spec: { file: 'sh', args: ['-c', LINUX_INTERACTIVE_SHELL_SCRIPT], family } };
  }
  if (resolved.execTarget.channel === 'ssh') {
    // 2.0.4：只密码设备的 attach 暂不支持（v1 仅命令执行）——明确报错，
    // 不让 BatchMode 密钥 argv 挂在密码提示上。
    const blocked = sshFileChannelUnsupported(resolved.execTarget.target, '交互终端 attach');
    if (blocked) return { ok: false, error: blocked };
  }
  return {
    ok: true,
    spec: { file: 'ssh', args: buildPtySshArgv(resolved.execTarget.target, family, opts), family },
  };
}


/**
 * EnvironmentEntry → ssh target。
 * - kind ssh：host 必填（registry 校验保证；防御性再查一次）。
 * - kind vm：address 即可达地址；缺省 = VM 未拿到网络 → 「环境未就绪」。
 * - kind docker：不走 ssh（调用方应先用 resolveExecTarget 分派）。
 */
export function resolveSshTarget(entry: EnvironmentEntry): EnvResult<{ target: SshTarget }> {
  if (entry.kind === 'docker') {
    return { ok: false, error: `环境 "${entry.id}" 是 docker 类型——走 docker exec 通道(resolveExecTarget),不走 ssh` };
  }
  if (entry.kind === 'local') {
    return { ok: false, error: `环境 "${entry.id}" 是本机条目——宿主机直 spawn(resolveExecTarget 的 local 通道),不走 ssh` };
  }
  const host = entry.kind === 'vm' ? entry.address : entry.host;
  if (!host) {
    return {
      ok: false,
      error: entry.kind === 'vm'
        ? `环境 "${entry.id}" 未就绪：VM 尚无可达地址（先 env up 并确认网络/Tools）`
        : `环境 "${entry.id}" 缺少 host`,
    };
  }
  const port = entry.port !== undefined && entry.port !== null ? Number(entry.port) : undefined;
  return {
    ok: true,
    target: {
      destination: entry.user ? `${entry.user}@${host}` : host,
      host,
      user: entry.user,
      port: Number.isFinite(port) ? port : undefined,
      keyPath: entry.keyPath,
      passwordRef: entry.passwordRef,
    },
  };
}

/** ControlPath 目录（每进程确保存在；Windows 下 OpenSSH 也走此目录）。 */
export function controlSocketDir(): string {
  return join(tmpdir(), 'zhishi-ssh');
}

/**
 * 组装 ssh argv（纯函数）。命令作为单参数挂在最后，由远端 shell 解释。
 * ControlMaster=auto：有活控制连接则复用，没有则本命令建立并保活。
 * 注意（实测怪癖）：Windows OpenSSH 的 mux 支持不稳——master 建立后即
 * "read from master failed: Connection reset by peer"，首个会话的 stdout
 * 可能被吞。故 win32 宿主默认不加 Control* 参数（每命令一次握手，
 * 功能优先），POSIX 宿主才启用复用；可用 opts.controlMaster 显式覆盖。
 */
export function buildSshArgv(
  target: SshTarget,
  command: string,
  opts?: { controlMaster?: boolean; osFamily?: 'linux' | 'windows' },
): string[] {
  const controlMaster = opts?.controlMaster ?? process.platform !== 'win32';
  const argv = [
    'ssh',
    '-o', 'BatchMode=yes',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ConnectTimeout=10',
  ];
  if (controlMaster) {
    argv.push(
      '-o', 'ControlMaster=auto',
      '-o', `ControlPath=${join(controlSocketDir(), '%r@%h:%p')}`,
      '-o', `ControlPersist=${CONTROL_PERSIST}`,
    );
  }
  if (target.keyPath) argv.push('-i', target.keyPath);
  if (target.port) argv.push('-p', String(target.port));
  argv.push(target.destination, wrapRemoteCommand(command, opts?.osFamily));
  return argv;
}

/**
 * 组装 scp 回收 argv（纯函数）：把环境内单个文件/目录拉回宿主目录。
 * `environment/extract`（admin-api）与报告导出的批量证据回收
 * （report/evidence.ts）共用此构造——两条路径的 scp 形态必须一致
 * （accept-new 免首次确认、BatchMode 禁交互、D-T4 只用 keyPath）。
 */
export function buildScpArgv(target: SshTarget, guestPath: string, destDir: string): string[] {
  return [
    'scp',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'BatchMode=yes',
    ...(target.keyPath ? ['-i', target.keyPath] : []),
    ...(target.port ? ['-P', String(target.port)] : []),
    `${target.destination}:${guestPath}`,
    destDir,
  ];
}

/**
 * 1.6.4 传入通道（联网环境分支）：宿主文件 scp 进环境。旗标形态与
 * buildScpArgv 严格同构（accept-new / BatchMode / D-T4 只用 keyPath）——
 * 两个方向只差参数顺序。Windows guest 的 guestPath 建议正斜杠
 * （C:/work/poc.exe——远端 scp 解析反斜杠路径不稳）。
 */
export function buildScpUploadArgv(target: SshTarget, hostPath: string, guestPath: string): string[] {
  return [
    'scp',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'BatchMode=yes',
    ...(target.keyPath ? ['-i', target.keyPath] : []),
    ...(target.port ? ['-P', String(target.port)] : []),
    hostPath,
    `${target.destination}:${guestPath}`,
  ];
}

export interface TruncatedOutput {
  text: string;
  truncated: boolean;
}

/** head+tail 截断：两侧各留 limit 字节，中间标 [truncated N bytes]。 */
export function truncateOutput(text: string, limit: number = OUTPUT_LIMIT_BYTES): TruncatedOutput {
  if (text.length <= limit * 2) return { text, truncated: false };
  const omitted = text.length - limit * 2;
  return {
    text: `${text.slice(0, limit)}\n[truncated ${omitted} bytes]\n${text.slice(-limit)}`,
    truncated: true,
  };
}

// ---------------------------------------------------------------------------
// I/O — default exec（照 defaultVmrunExec 的形状）
// ---------------------------------------------------------------------------

export async function defaultEnvExec(
  argv: string[],
  timeoutMs: number,
  opts?: { env?: Record<string, string> },
): Promise<EnvExecProcessResult> {
  // ControlPath 目录需预先存在（ssh 不会自建多级目录）。
  try { mkdirSync(controlSocketDir(), { recursive: true }); } catch { /* best-effort */ }

  const proc = spawnSubprocess([resolveCommand(argv[0]), ...argv.slice(1)], {
    env: { ...augmentedProcessEnv(), ...opts?.env },
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
    windowsHide: true,
  });

  const stdoutPromise = new Response(proc.stdout).text();
  const stderrPromise = new Response(proc.stderr).text();

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    proc.kill();
  }, timeoutMs);

  try {
    const exitCode = await proc.exited;
    const [stdout, stderr] = await Promise.all([stdoutPromise, stderrPromise]);
    if (timedOut) {
      return { exitCode: -1, stdout, stderr, error: `timed out after ${timeoutMs}ms` };
    }
    if (proc.error) {
      return { exitCode, stdout, stderr, error: proc.error.message };
    }
    return { exitCode, stdout, stderr };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Entry — execute a command inside an environment
// ---------------------------------------------------------------------------

/**
 * 在指定环境里执行 shell 命令。
 *
 * 错误面：
 * - 目标解析失败 / 进程级失败（ssh 不存在、连接超时、spawn 错误）
 *   → { ok:false, error }（环境/通道问题，不是命令本身失败）。
 * - 远端命令非零退出 → { ok:true, exitCode≠0, stdout, stderr }
 *   （命令语义失败，原样回传，由调用方/模型解读）。
 */
// ---------------------------------------------------------------------------
// 1.6.9 #2 — 连续超时自堵检测（模块级计数；成功即清零）
// ---------------------------------------------------------------------------

/** 连续超时上限——达到即判通道自堵（返回升级文案，不再放行探测）。 */
export const EXEC_TIMEOUT_STREAK_LIMIT = 3;

const execTimeoutStreaks = new Map<string, number>();

/**
 * 记一次执行结果。返回 true = 已达自堵阈值（调用方据此升级）。
 * 超时常态（探测/长命令各自有预算）不计——只计「命令在预算内没跑完」。
 */
export function noteExecOutcome(envId: string, timedOut: boolean): boolean {
  if (!timedOut) {
    execTimeoutStreaks.delete(envId);
    return false;
  }
  const n = (execTimeoutStreaks.get(envId) ?? 0) + 1;
  execTimeoutStreaks.set(envId, n);
  return n >= EXEC_TIMEOUT_STREAK_LIMIT;
}

/** 测试钩子：清计数。 */
export function resetExecTimeoutStreaksForTests(): void {
  execTimeoutStreaks.clear();
}

/**
 * 1.6.9 #2：远端超时杀包装——本地超时只杀宿主侧 ssh/docker CLI，远端进程
 * 继续跑（实机事故：堆喷 d8 在容器里跑飞，docker API 被拖到无响应，通道
 * 自堵 76 分钟）。在环境内侧包一层：deadline 到了远端进程被强杀，与通道
 * 死活无关。
 *
 * posix：外层 `sh -c`，内层按远端能力降级（有 coreutils timeout 就
 * TERM 后 5s 补 KILL，没有就裸跑）——**不再假设 bash / base64**，
 * 见 buildRemoteTimeoutWrapper 的注释。超时退出码 124/137——调用方按
 * 「命令语义失败」原样带回，文案可辨。
 * windows：powershell 作业 Wait-Job -Timeout + Stop-Job 强杀（cmd /c 无超时
 * 语义），退出码经 $LASTEXITCODE 透传；超时按 1 标记并打标记行。
 * guest 通道（vmrun runProgramInGuest 等 Tools 自然终结）不包。
 */
/**
 * windows 超时杀包装的 -EncodedCommand 载荷（utf16le-b64 的引导脚本）。
 * 三层 base64（os-family 双封装纪律的延伸）——任何引号层都不破：
 * ① 用户命令 base64 嵌进作业体；② 作业体整体 base64（$LASTEXITCODE 必须
 * 到作业内才解析，外层的 PS 字符串插值会提前吃掉它）；③ 引导脚本整体
 * utf16le-base64 给 -EncodedCommand。作业不传播子进程退出码——退出码由
 * 作业体落临时文件，外侧读回透传（PS 5.1 无 ??，别走 ChildJobs.ExitCode）。
 * 独立成函数：local 通道直 spawn 时按 argv 组装（buildLocalExecArgv），
 * 不走 ssh 的「整条命令行一个元素」口径。
 */
export function buildWindowsTimeoutEncodedCommand(command: string, timeoutMs: number): string {
  const secs = Math.max(1, Math.ceil(timeoutMs / 1000));
  const codeFile = `C:\\Windows\\Temp\\zhishi-exec-${Math.random().toString(36).slice(2, 10)}.code`;
  const jobBody =
    `$b='${psEmbedCommand(command)}';` +
    '$c=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b));' +
    'cmd /c $c;' +
    `[IO.File]::WriteAllText('${codeFile}', "$LASTEXITCODE")`;
  const inner =
    `$body=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${psEmbedCommand(jobBody)}'));` +
    '$j=Start-Job -ScriptBlock ([ScriptBlock]::Create($body));' +
    `if (Wait-Job $j -Timeout ${secs}) { Receive-Job $j; Remove-Job $j -Force; if (Test-Path '${codeFile}') { exit [int](Get-Content '${codeFile}') } else { exit 0 } } ` +
    `else { Stop-Job $j; Remove-Job $j -Force; Write-Output '[zhishi-timeout] 远端超时被强杀'; exit 1 }`;
  return psEncode(inner);
}

/**
 * 远端超时杀包装。
 *
 * 2.2.3 重写（实机：带引号/循环的命令 `sh: Syntax error: "done" unexpected`）：
 * 旧实现把命令塞进 `C="…"` 再套两层双引号逃逸。经 Node 直接 spawn MSYS
 * `ssh.exe` 时，这层逃逸引号在 argv 解析里被吃掉——`for … do … done`、
 * 含 `"` 的命令都会被拆坏（env_bg 启动失败是同一根因）。
 *
 * 新形态：**heredoc 传命令体**，单引号分隔符关闭一切展开：
 *
 *   if command -v timeout …; then timeout -k 5 <n>s sh; else sh; fi <<'EOF'
 *   <用户命令原样>
 *   EOF
 *
 * 命令里无论有单/双引号、`$`、反引号、换行，都原样送达；不再依赖 bash 或
 * base64（Junos/FreeBSD/OpenWrt 兼容），也不再有可被 argv 吃掉的转义层。
 * 分隔符按命令内容动态避开（命令里恰好有一行等于分隔符时换一个）。
 */
export function buildRemoteTimeoutWrapper(command: string, timeoutMs: number, family: 'linux' | 'windows' = 'linux'): string {
  const secs = Math.max(1, Math.ceil(timeoutMs / 1000));
  if (family === 'windows') {
    return `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${buildWindowsTimeoutEncodedCommand(command, timeoutMs)}`;
  }
  const delimiter = pickHeredocDelimiter(command);
  return (
    `if command -v timeout >/dev/null 2>&1; then timeout -k 5 ${secs}s sh; else sh; fi <<'${delimiter}'\n` +
    `${command}\n` +
    `${delimiter}`
  );
}

/** heredoc 分隔符：避开命令里恰好独占一行的同名行。 */
function pickHeredocDelimiter(command: string): string {
  const lines = new Set(command.split('\n').map((l) => l.trim()));
  let delimiter = 'ZHISHI_CMD_EOF';
  let i = 0;
  while (lines.has(delimiter)) {
    i += 1;
    delimiter = `ZHISHI_CMD_EOF_${i}`;
  }
  return delimiter;
}

export async function execInEnvironment(
  entry: EnvironmentEntry,
  command: string,
  options: EnvExecOptions = {},
): Promise<EnvResult<EnvExecResult>> {
  const resolved = resolveExecTarget(entry);
  if (!resolved.ok) return resolved;

  const exec = options.exec ?? defaultEnvExec;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const { execTarget } = resolved;

  // guest 通道(断网隔离 VM):vmGuestExec 自带编排(校验/包装/取回),
  // 不走 argv exec 注入——它有独立的 exec 注入点(options 透传)。
  if (execTarget.channel === 'guest') {
    const password = resolvePasswordRef(execTarget.entry.passwordRef);
    if (!password) {
      return {
        ok: false,
        error:
          `环境 "${entry.id}" 是断网隔离 VM,guest-exec 需要 guest 密码引用(D-T4 不落盘)。\n` +
          `给条目配 passwordRef(如 env:ZHISHI_VM_PW)并设好该环境变量后重试。`,
      };
    }
    try {
      const r = await vmGuestExec(execTarget.entry, command, { guestPassword: password }, {
        templates: loadConfig().vmTemplates,
        ...(options.guestExec ? { exec: options.guestExec } : {}),
      });
      if (!r.ok) return { ok: false, error: r.error };
      const stdout = truncateOutput(r.stdout, options.maxOutputBytes);
      return { ok: true, stdout: stdout.text, stderr: '', exitCode: r.exitCode, truncated: stdout.truncated };
    } catch (err) {
      return { ok: false, error: `guest-exec 异常:${err instanceof Error ? err.message : String(err)}` };
    }
  }

  const family = osFamilyOf(entry);
  // 1.7.8：local 通道的超时杀包装在 buildLocalExecArgv 内部按 argv 组装
  // （见该函数注释——直 spawn 没有「远端 shell 再解析一步」的口径可用），
  // 故 local 跳过下方 ssh/docker 的末位替换。
  const isLocal = execTarget.channel === 'local';

  // 2.0.4 只密码设备：ssh 密码执行通道（D-T4：passwordRef 现场解析，本体
  // 不落盘/不进 argv 日志——posix 走 SSH_ASKPASS 子进程环境，win32 走
  // plink -pw + hostkey 钉指纹，与密钥引导同一套纪律）。密码 argv 的远端
  // 命令在此自带超时杀包装（两个通道的命令都在末位，同一替换口径）。
  let execEnv: Record<string, string> | undefined;
  let passwordArgv: string[] | null = null;
  if (execTarget.channel === 'ssh' && sshAuthMethod(execTarget.target) === 'password') {
    const target = execTarget.target;
    const password = resolvePasswordRef(target.passwordRef);
    if (!password) {
      return {
        ok: false,
        error:
          `环境 "${entry.id}" 是只密码设备（ssh 密码引用认证，D-T4 不落盘），但引用解析不到密码。\n` +
          `passwordRef=${target.passwordRef ?? '（空）'}——确认执行机（团队大脑 = 服务器侧）已设该环境变量，` +
          '或集中维护 <数据目录>/secrets.env（启动自动加载）后重试。',
      };
    }
    const wrappedCommand = buildRemoteTimeoutWrapper(command, timeoutMs, family);
    const strategy = options.passwordStrategy ?? (process.platform === 'win32' ? 'plink' : 'askpass');
    if (strategy === 'plink') {
      const channel = options.sshPasswordChannel;
      const plink = channel ? await channel.ensurePlink() : await ensurePlinkAvailable(exec);
      if (!plink.ok) return { ok: false, error: plink.error };
      const fps = channel
        ? await channel.resolveHostKeyFingerprints(target.host)
        : await resolveHostKeyFingerprints(exec, target.host);
      if (!fps || fps.length === 0) {
        return {
          ok: false,
          error:
            `取不到 ${target.host}:${target.port ?? 22} 的 host key 指纹——` +
            '设备 sshd 在跑且网络可达吗？（密码通道的 plink -batch 必须钉指纹，取不到就只能干等超时）',
        };
      }
      passwordArgv = buildPlinkPasswordArgv(plink.path, target, wrappedCommand, password, fps);
    } else {
      const scriptPath = options.sshPasswordChannel
        ? options.sshPasswordChannel.askpassScriptPath()
        : ensureAskpassScript(getZhiShiDataDir());
      execEnv = buildSshPasswordEnv(password, scriptPath);
      passwordArgv = buildSshPasswordArgv(target, wrappedCommand, {
        controlMaster: options.controlMaster,
        osFamily: family,
      });
    }
  }

  const argv = passwordArgv ?? (execTarget.channel === 'docker'
    ? buildDockerExecArgv(execTarget.container, command)
    : isLocal
      ? buildLocalExecArgv(command, family, timeoutMs)
      : buildSshArgv(execTarget.target, command, {
          controlMaster: options.controlMaster,
          osFamily: family,
        }));

  // 1.6.9 #2：远端超时杀——本地超时只杀宿主 CLI，远端进程照跑（实机事故：
  // 容器内 runaway 进程拖死 docker API，通道自堵 76 分钟）。远端侧包装让
  // 进程到点即死；本地超时留 +10s 余量（远端先答，本地兜底）。
  // 1.7.8：local 通道同一包装语义——windows 作业包装的 Start-Job 脱离
  // 调用会话，宿主话里跑的 runaway 一样到点被杀（组装点见上）。
  const wrappedArgv = passwordArgv !== null
    ? passwordArgv
    : isLocal
      ? argv
      : options.skipRemoteTimeout
        ? argv
        : (() => {
          const wrappedCommand = buildRemoteTimeoutWrapper(command, timeoutMs, family);
          const next = [...argv];
          next[next.length - 1] = wrappedCommand; // ssh/docker builder 的命令都在末位
          return next;
        })();

  let result: EnvExecProcessResult;
  try {
    result = await exec(wrappedArgv, timeoutMs + 10_000, execEnv ? { env: execEnv } : undefined);
  } catch (err) {
    noteExecOutcome(entry.id, true);
    return { ok: false, error: `环境执行异常：${err instanceof Error ? err.message : String(err)}` };
  }

  // 1.6.9 #2：连续超时自堵检测。超时形态：本地 timed out（exitCode<0）/
  // 远端 124/137（posix timeout 的 TERM/KILL 退出码）/ windows 标记行。
  const timedOut =
    (result.exitCode < 0 && /timed out/.test(result.error ?? '')) ||
    result.exitCode === 124 || result.exitCode === 137 ||
    /\[zhishi-timeout\]/.test(result.stdout ?? '');
  if (noteExecOutcome(entry.id, timedOut)) {
    return {
      ok: false,
      error:
        `环境 "${entry.id}" 连续 ${EXEC_TIMEOUT_STREAK_LIMIT} 次命令超时——通道可能已被残留进程堵死或环境已过载。` +
        '不要再加码超时探测；请升级人处理（request_decision / 向用户说明环境状态），' +
        '或在环境内排查残留进程（docker 场景可 env down/up 重启容器）。',
    };
  }

  if (result.error && result.exitCode < 0) {
    return { ok: false, error: `环境执行失败：${result.error}` };
  }

  const stdout = truncateOutput(result.stdout, options.maxOutputBytes);
  const stderr = truncateOutput(result.stderr, options.maxOutputBytes);
  // 凭据冲突提示（2026-10 vsrx 实机）：条目同时配了 keyPath 与 passwordRef
  // 时 ssh 通道恒走密钥，passwordRef 静默失效——对着只认密码的设备，用户
  // 看到的就是「密码错了」。失败时把这句话贴到 stderr，别再让人猜。
  const conflictHint = authConflictHint(execTarget.channel === 'ssh' ? execTarget.target : null);
  const stderrText = result.exitCode !== 0 && conflictHint ? `${stderr.text}\n${conflictHint}` : stderr.text;
  return {
    ok: true,
    stdout: stdout.text,
    stderr: stderrText,
    exitCode: result.exitCode,
    truncated: stdout.truncated || stderr.truncated,
  };
}
