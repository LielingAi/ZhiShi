/**
 * 环境驱动统一面（W5）：docker + vmware/hyperv/vbox 的 down 与能力声明。
 *
 * - `capabilities` 显式表达各后端能力差异，调用方可 `driver.capabilities.has(...)`；
 * - docker 的 down 经可变注入点 `__setDockerDownForTests`（原 admin-api 的
 *   `__setEnvDownForTests` 转发至此），保持测试不真连引擎；
 * - VM 后端复用 `vm-drivers.ts` 的 `vmDriverFor`。
 */
import type { EnvironmentEntry } from '../../shared/config-types';
import { execInEnvironment } from '../loop/env-exec';
import { loadConfig } from '../utils/admin-config';
import type { VmDriverKind } from './vm-dispatch';
import { vmDriverFor, type VmDriverInstance } from './vm-drivers';
import { vmGuestExec } from './vm-guest-exec';
import { vmEnvPs } from './vm-lifecycle';
import { hypervEnvPs, type HypervInstance } from './hyperv-lifecycle';
import { vboxEnvPs, type VboxInstance } from './vbox-lifecycle';
import {
  envDown,
  envPs,
  envUp,
  type EnvInstance,
  type EnvResult,
} from './docker-lifecycle';
import type { EnvironmentRecipe } from './recipes';

export type EnvironmentKind = VmDriverKind | 'docker';

export type EnvironmentCapability =
  | 'up'
  | 'down'
  | 'rm'
  | 'exec'
  | 'ps'
  | 'rebuild'
  | 'reset'
  | 'snapshot'
  | 'rollback';

export interface EnvironmentTarget {
  id: string;
  /** vmware 专属：vmx 路径（缺省用 id 兜底，由 vm 驱动判定）。 */
  vmx?: string;
}

export type EnvironmentDownResult = { ok: true; stopped: string } | { ok: false; error: string };

export type EnvironmentExecResult =
  | { ok: true; stdout: string; exitCode: number }
  | { ok: false; error: string };

export interface EnvironmentExecInput {
  guestUser?: string;
  guestPassword?: string;
}

export interface EnvironmentUpOptions {
  vmBase?: string;
  logDir?: string;
  fresh?: boolean;
  /** up 成功后的登记/探测后处理（admin 注入，避免 environment 反向依赖 admin）。 */
  onStarted?: (instance: EnvInstance | VmDriverInstance) => Promise<void>;
}

export type EnvironmentUpResult =
  | { ok: true; instance: EnvInstance }
  | { ok: true; instance: VmDriverInstance }
  | { ok: false; error: string };

export type EnvironmentPsResult =
  | { ok: true; kind: 'docker'; instances: EnvInstance[] }
  | { ok: true; kind: 'vmware'; vmxes: string[] }
  | { ok: true; kind: 'hyperv'; instances: HypervInstance[] }
  | { ok: true; kind: 'vbox'; instances: VboxInstance[] }
  | { ok: false; error: string };

export interface EnvironmentDriver {
  kind: EnvironmentKind;
  capabilities: ReadonlySet<EnvironmentCapability>;
  up(recipe: EnvironmentRecipe, workspace: string, options?: EnvironmentUpOptions): Promise<EnvironmentUpResult>;
  down(target: EnvironmentTarget): Promise<EnvironmentDownResult>;
  ps(): Promise<EnvironmentPsResult>;
}

/** ps 四源采集（生产 = 各 driver 实查；admin 模块级可替换注入假源）。 */
export interface EnvironmentPsSources {
  dockerPs: () => Promise<EnvResult<{ instances: EnvInstance[] }>>;
  vmPs: () => Promise<EnvResult<{ vmxes: string[] }>>;
  hypervPs: () => Promise<EnvResult<{ instances: HypervInstance[] }>>;
  vboxPs: () => Promise<EnvResult<{ instances: VboxInstance[] }>>;
}

export function defaultEnvironmentPsSources(): EnvironmentPsSources {
  const collect = async <T extends { ok: true } | { ok: false; error: string }>(
    kind: EnvironmentKind,
  ): Promise<T> => {
    const r = await environmentDriverFor(kind).ps();
    if (!r.ok) return r as T;
    const { kind: _k, ...data } = r;
    return data as unknown as T;
  };
  return {
    dockerPs: () => collect<EnvResult<{ instances: EnvInstance[] }>>('docker'),
    vmPs: () => collect<EnvResult<{ vmxes: string[] }>>('vmware'),
    hypervPs: () => collect<EnvResult<{ instances: HypervInstance[] }>>('hyperv'),
    vboxPs: () => collect<EnvResult<{ instances: VboxInstance[] }>>('vbox'),
  };
}

const DOCKER_CAPABILITIES: ReadonlySet<EnvironmentCapability> = new Set([
  'up',
  'down',
  'rm',
  'exec',
  'ps',
  'rebuild',
  'reset',
]);

const VM_CAPABILITIES: Record<VmDriverKind, ReadonlySet<EnvironmentCapability>> = {
  vmware: new Set(['up', 'down', 'exec', 'ps', 'snapshot', 'rollback']),
  hyperv: new Set(['up', 'down', 'rm', 'exec', 'ps']),
  vbox: new Set(['up', 'down', 'rm', 'exec', 'ps']),
};

let dockerDownImpl: typeof envDown = envDown;

/** docker down 测试注入点（admin 的 __setEnvDownForTests 转发到此处）。 */
export function __setDockerDownForTests(fn: typeof envDown | null): void {
  dockerDownImpl = fn ?? envDown;
}

let directExecImpl: typeof execInEnvironment = execInEnvironment;

/** 非 VM 直达 exec 测试注入点（admin 的 __setEnvExecForTests 转发到此处）。 */
export function __setEnvExecForTests(fn: typeof execInEnvironment | null): void {
  directExecImpl = fn ?? execInEnvironment;
}

export interface EnvironmentExecDriver {
  exec(entry: EnvironmentEntry, command: string, input?: EnvironmentExecInput): Promise<EnvironmentExecResult>;
}

/**
 * 按条目种类选执行通道：
 *  - kind=vm → guest-exec 编排（vmGuestExec，guestPassword 瞬传只对它有意义）；
 *  - docker / ssh / local → execInEnvironment（loop/env-exec 统一通道）。
 */
export function environmentExecDriverFor(entry: EnvironmentEntry): EnvironmentExecDriver {
  if (entry.kind === 'vm') {
    return {
      exec: async (e, command, input = {}) => {
        const guest: { guestUser?: string; guestPassword?: string } = {};
        if (input.guestUser) guest.guestUser = input.guestUser;
        if (input.guestPassword) guest.guestPassword = input.guestPassword;
        const result = await vmGuestExec(e, command, guest, { templates: loadConfig().vmTemplates });
        return result.ok
          ? { ok: true, stdout: result.stdout, exitCode: result.exitCode }
          : { ok: false, error: result.error };
      },
    };
  }
  return {
    exec: async (e, command) => {
      const r = await directExecImpl(e, command, { timeoutMs: 600_000 });
      return r.ok
        ? { ok: true, stdout: r.stdout, exitCode: r.exitCode }
        : { ok: false, error: r.error };
    },
  };
}

export function environmentDriverFor(kind: EnvironmentKind): EnvironmentDriver {
  if (kind === 'docker') {
    return {
      kind,
      capabilities: DOCKER_CAPABILITIES,
      up: async (recipe, workspace, options = {}) => {
        const r = await envUp(recipe, workspace, {
          ...(options.logDir ? { logDir: options.logDir } : {}),
          ...(options.fresh === true ? { fresh: true } : {}),
        });
        if (!r.ok) return r;
        await options.onStarted?.(r.instance);
        return { ok: true, instance: r.instance };
      },
      down: (target) => dockerDownImpl(target.id),
      ps: async () => {
        const r = await envPs();
        return r.ok ? { ok: true, kind, instances: r.instances } : r;
      },
    };
  }
  const vm = vmDriverFor(kind);
  return {
    kind,
    capabilities: VM_CAPABILITIES[kind],
    up: async (recipe, workspace, options = {}) => {
      const r = await vm.up(recipe, workspace, { vmBase: options.vmBase });
      if (!r.ok) return r;
      await options.onStarted?.(r.instance);
      return { ok: true, instance: r.instance };
    },
    down: (target) => vm.down(target.vmx ?? target.id),
    ps: async () => {
      if (kind === 'vmware') {
        const r = await vmEnvPs();
        return r.ok ? { ok: true, kind, vmxes: r.vmxes } : r;
      }
      if (kind === 'hyperv') {
        const r = await hypervEnvPs();
        return r.ok ? { ok: true, kind, instances: r.instances } : r;
      }
      const r = await vboxEnvPs();
      return r.ok ? { ok: true, kind, instances: r.instances } : r;
    },
  };
}
