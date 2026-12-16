// vitest 全局 setup：显式注册 memory 宿主端口（原 server/memory/store 壳的加载副作用）。
import { registerMemoryHostPorts } from '../server/memory/register-host-ports';

registerMemoryHostPorts();
