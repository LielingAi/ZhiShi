/**
 * VM 生命周期驱动适配（W5 第一步）。
 *
 * 把 vmware / hyperv / vbox 三个平铺的 `*EnvUp` 统一成 `VmLifecycleDriver`，
 * 调用方按 `resolveVmDriver(recipe)` 取驱动，不再手写嵌套三元。
 * 后续把 down/rm/ps/exec 也并入接口，并让 admin-api 只依赖接口。
 */
import type { EnvironmentRecipe } from './recipes';
import type { VmDriverKind } from './vm-dispatch';
import { vmEnvUp, vmEnvDown, type VmInstance } from './vm-lifecycle';
import { hypervEnvUp, hypervEnvDown, hypervEnvRm, type HypervInstance } from './hyperv-lifecycle';
import { vboxEnvUp, vboxEnvDown, vboxEnvRm, type VboxInstance } from './vbox-lifecycle';

export type VmDriverInstance = VmInstance | HypervInstance | VboxInstance;

export type VmUpResult =
  | { ok: true; instance: VmDriverInstance }
  | { ok: false; error: string };

export type VmDownResult = { ok: true; stopped: string } | { ok: false; error: string };
export type VmRmResult = { ok: true; removed: string } | { ok: false; error: string };

/** up/down 选项（当前只有 vmBase；各驱动的更细选项后续再扩）。 */
export interface VmUpOptions {
  vmBase?: string;
}

export interface VmLifecycleDriver {
  kind: VmDriverKind;
  up(recipe: EnvironmentRecipe, workspace: string, options?: VmUpOptions): Promise<VmUpResult>;
  /** down 目标：vmware = vmx 路径，hyperv/vbox = 实例名。 */
  down(target: string, options?: VmUpOptions): Promise<VmDownResult>;
  /** 回落实体删除（vmware 不提供——VM 文件是用户真实系统，绝不删）。 */
  rm?(target: string, options?: VmUpOptions): Promise<VmRmResult>;
}

const VM_DRIVERS: Record<VmDriverKind, VmLifecycleDriver> = {
  vmware: {
    kind: 'vmware',
    up: (recipe, workspace, options) => vmEnvUp(recipe, workspace, options),
    down: (target, options) => vmEnvDown(target, options),
  },
  hyperv: {
    kind: 'hyperv',
    up: (recipe, workspace, options) => hypervEnvUp(recipe, workspace, options),
    down: (target, options) => hypervEnvDown(target, options),
    rm: (target, options) => hypervEnvRm(target, options),
  },
  vbox: {
    kind: 'vbox',
    up: (recipe, workspace, options) => vboxEnvUp(recipe, workspace, options),
    down: (target, options) => vboxEnvDown(target, options),
    rm: (target, options) => vboxEnvRm(target, options),
  },
};

export function vmDriverFor(kind: VmDriverKind): VmLifecycleDriver {
  return VM_DRIVERS[kind];
}
