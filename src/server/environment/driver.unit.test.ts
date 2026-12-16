/**
 * EnvironmentDriver（W5）：capability 声明 + down 统一面 + docker 测试注入。
 */
import { afterEach, describe, expect, it } from 'vitest';

import { __setDockerDownForTests, __setEnvExecForTests, environmentDriverFor, environmentExecDriverFor } from './driver';

afterEach(() => {
  __setDockerDownForTests(null);
  __setEnvExecForTests(null);
});

describe('environmentDriverFor', () => {
  it('capabilities 区分后端差异', () => {
    const docker = environmentDriverFor('docker');
    expect(docker.capabilities.has('rm')).toBe(true);
    expect(docker.capabilities.has('rebuild')).toBe(true);
    expect(docker.capabilities.has('snapshot')).toBe(false);

    const vmware = environmentDriverFor('vmware');
    expect(vmware.capabilities.has('rm')).toBe(false);
    expect(vmware.capabilities.has('snapshot')).toBe(true);
    expect(vmware.capabilities.has('rollback')).toBe(true);

    for (const kind of ['hyperv', 'vbox'] as const) {
      const d = environmentDriverFor(kind);
      expect(d.capabilities.has('rm')).toBe(true);
      expect(d.capabilities.has('snapshot')).toBe(false);
    }
  });

  it('docker down 经注入点（不真连引擎）', async () => {
    __setDockerDownForTests(async (id) => ({ ok: true as const, stopped: id }));
    const r = await environmentDriverFor('docker').down({ id: 'env-1' });
    expect(r).toEqual({ ok: true, stopped: 'env-1' });
  });

  it('非 VM exec 经注入点（docker/ssh/local 直达通道）', async () => {
    __setEnvExecForTests(async (entry, command) => ({
      ok: true as const,
      stdout: `${entry.id}:${command}`,
      stderr: '',
      exitCode: 0,
      truncated: false,
    }));
    const entry = { id: 'env-x', kind: 'docker' as const } as never;
    const r = await environmentExecDriverFor(entry).exec(entry, 'id');
    expect(r).toEqual({ ok: true, stdout: 'env-x:id', exitCode: 0 });
  });
});
