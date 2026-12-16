/**
 * VM 驱动映射（W5 第一步）：三后端统一到 VmLifecycleDriver。
 */
import { describe, expect, it } from 'vitest';

import { vmDriverFor } from './vm-drivers';

describe('vm-drivers', () => {
  it('按 kind 返回对应驱动，且 up/down 可调用', () => {
    for (const kind of ['vmware', 'hyperv', 'vbox'] as const) {
      const driver = vmDriverFor(kind);
      expect(driver.kind).toBe(kind);
      expect(typeof driver.up).toBe('function');
      expect(typeof driver.down).toBe('function');
    }
    // vmware 不提供实体删除（VM 文件是用户真实系统）
    expect(vmDriverFor('vmware').rm).toBeUndefined();
    expect(typeof vmDriverFor('hyperv').rm).toBe('function');
    expect(typeof vmDriverFor('vbox').rm).toBe('function');
  });

  it('未知 kind 返回 undefined（调用方按 resolveVmDriver 收敛，不应发生）', () => {
    expect(vmDriverFor('unknown' as never)).toBeUndefined();
  });
});
