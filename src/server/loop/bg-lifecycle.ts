/**
 * bg 进程回收挂载点（W4：从 chat-engine 抽出）：turn 结束 / 会话 reset。
 * 薄接线：把登记表单例 / config 环境解析 / envBgReap / SSE 广播接进可注入的
 * reapAllBgProcesses（编排本体在 bg-reap.ts 被单测钉死）。
 */
import { broadcast } from '../sse';
import { findEnvironmentEntry, listEnvironmentsWithBuiltin } from '../environment/registry';
import { loadConfig } from '../utils/admin-config';
import { envBgReap } from './bg-exec';
import { getBgRegistry } from './bg-registry';
import { reapAllBgProcesses } from './bg-reap';

/**
 * 回收登记表里全部 bg 进程。
 *
 * broadcast 开关:invoke 通道(headless)传 false——回收照做(杀进程/清登记不变),
 * 但 chat:bg-finished 不广播(契约:headless 不往客户端发事件)。
 * ownerSessionId:turn-end 传调用方线 id,只回收该线发起的 bg;reset 不传=全收。
 */
export async function reapBgOnLifecyclePoint(
  reason: 'turn-end' | 'reset',
  opts: { broadcast?: boolean; ownerSessionId?: string } = {},
): Promise<void> {
  const registry = getBgRegistry();
  if (!registry) return;
  // 1.7.8：含内置本机条目——local 线上起的 bg 进程回收时按 id 找得到条目。
  const envList = listEnvironmentsWithBuiltin(loadConfig());
  const doBroadcast = opts.broadcast ?? true;
  await reapAllBgProcesses({
    registry,
    findEnv: (envId) => findEnvironmentEntry(envList, envId) ?? null,
    reap: (entry, tag, pid) => envBgReap(entry, tag, pid),
    onFinished: (tag, status) => {
      if (doBroadcast) broadcast('chat:bg-finished', { tag, status });
    },
    onWarn: (msg) => console.warn(`[pi-engine] ${msg}`),
    onLog: (msg) => console.log(`[pi-engine] ${msg}(${reason})`),
    ...(opts.ownerSessionId ? { ownerSessionId: opts.ownerSessionId } : {}),
  });
}
