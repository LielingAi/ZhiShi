/**
 * 宿主端口注册（原 `server/memory/store.ts` 兼容壳的模块加载副作用，W7 显式化）。
 *
 * 两个宿主端口：
 *  - sqlite 打包路径探测（u-disk 的 sqlite-runtime 布局）；
 *  - expert_refs 查证（假引用拒收）。
 * 必须在首次使用 memory-core store 之前调用：server/index.ts 模块加载时调用；
 * 测试由 vitest setupFiles 调用。
 */
import { findMissingExpertEntryIds } from '../expert/store';
import { getBundledSqliteEntryPoint } from '../utils/runtime';
import { setExpertRefValidator, setSqliteEntryPointResolver } from 'zhishi-memory-core/store';

export function registerMemoryHostPorts(): void {
  setSqliteEntryPointResolver(() => getBundledSqliteEntryPoint());
  setExpertRefValidator(findMissingExpertEntryIds);
}
