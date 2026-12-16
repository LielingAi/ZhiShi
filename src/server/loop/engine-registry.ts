/**
 * 引擎注册表（W4：从 `loop/chat-engine.ts` 抽出）。
 *
 * 拥有 per-line 引擎 Map、per-actor 活跃线指针、启动引擎、空闲回收 timer 与
 * 按线寻址/控制闸。与 ChatEngine 类的唯一耦合点是一个工厂
 * `createEngine: () => EngineHandle`（避免 chat-engine ↔ registry 运行时环）。
 *
 * 低层依赖（env 解析 / 线归属 / loop-core session / config / actor）直引，
 * 不再回指 chat-engine。
 */
import { existsSync } from 'node:fs';

import { defaultLoopSessionDir, loopSessionFile, newLoopSessionId } from 'zhishi-loop-core/session';

import { currentActor } from '../auth/actor';
import { getEnvSessionLine, loadEnvSessionsMap } from '../environment/env-sessions';
import { claimLineOwner } from '../line/line-registry';
import { resolveSessionEnvKey } from '../line/session-env';
import { loadConfig } from '../utils/admin-config';
import { getLineOwnership } from './line-ownership';

/** chat-engine 需要暴露给注册表的最小引擎面（ChatEngine 结构满足）。 */
export interface EngineHandle {
  getPiSessionId(): string;
  markUsed(): void;
  initForLine(dir: string, loopSessionId: string): void;
  initPiChatEngine(dir: string): Promise<void>;
  getPiAgentState(): { sessionState: string };
  getPiQueueStatus(): Array<{ id: string; messagePreview: string; kind: 'fifo' | 'steering' }>;
  isEngineBusy(): boolean;
  idleMs(now?: number): number;
  resolveLoopEngine(env: NodeJS.ProcessEnv, configLoopEngine?: 'sdk' | 'pi'): 'sdk' | 'pi';
  isPiEngine(env: NodeJS.ProcessEnv): boolean;
}

/** 按线寻址的归属判定:'active' 有 live 引擎(live 视图/控制按今日语义);
 *  'known' 盘上存在的既有线(只读历史视图/惰性起引擎);
 *  'unknown' 无此线(404)。 */
export type LineAddress = 'active' | 'known' | 'unknown';

const DEFAULT_ENGINE_IDLE_EVICT_MINUTES = 30;

function engineIdleEvictMs(): number {
  const envRaw = Number(process.env.ZHISHI_ENGINE_IDLE_EVICT_MINUTES);
  if (Number.isFinite(envRaw) && envRaw > 0) return envRaw * 60_000;
  const configRaw = Number((loadConfig() as { engineIdleEvictMinutes?: unknown }).engineIdleEvictMinutes);
  if (Number.isFinite(configRaw) && configRaw > 0) return configRaw * 60_000;
  return DEFAULT_ENGINE_IDLE_EVICT_MINUTES * 60_000;
}

export class EngineRegistry {
  private readonly engines = new Map<string, EngineHandle>();
  /** per-actor 活跃线指针(actor 名 → loopSessionId)。 */
  private readonly activeLines = new Map<string, string>();
  /** 启动引擎(init 初始化的那台;注册表换键时随之重指)。 */
  private bootEngine: EngineHandle;
  /** 注册表工作区(init 捕获;惰性建引擎的 agentDir)。 */
  private registryAgentDir = '';
  private evictTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly createEngine: () => EngineHandle) {
    this.bootEngine = this.createEngine();
    this.engines.set(this.bootEngine.getPiSessionId(), this.bootEngine);
  }

  /** 测试专用：清空引擎注册表与 per-actor 活跃指针并重铸启动引擎（保留 agentDir）。 */
  resetKeepAgentDir(): void {
    this.engines.clear();
    this.activeLines.clear();
    this.bootEngine = this.createEngine();
    this.engines.set(this.bootEngine.getPiSessionId(), this.bootEngine);
  }

  /** 测试复位：清空注册表与活跃指针 + 清 agentDir。 */
  resetForTests(): void {
    this.resetKeepAgentDir();
    this.registryAgentDir = '';
  }

  get agentDir(): string {
    return this.registryAgentDir;
  }

  /**
   * 某 actor 的当前线:① 显式指针;② 环境分线映射按 actor 归属段解析
   * (私有键 → 共享键 → 旧键);③ 启动线(单用户兜底)。
   */
  activeLineForActor(actorName: string): string {
    const pointed = this.activeLines.get(actorName);
    if (pointed) return pointed;
    if (this.registryAgentDir) {
      const envKey = resolveSessionEnvKey(this.registryAgentDir);
      const line = getEnvSessionLine(loadEnvSessionsMap(), this.registryAgentDir, envKey, { actor: actorName });
      if (line) return line.loopSessionId;
    }
    const bootLine = this.bootEngine.getPiSessionId();
    const bootOwnership = getLineOwnership(bootLine);
    if (bootOwnership?.owner && bootOwnership.owner !== actorName && !bootOwnership.shared) {
      const fresh = newLoopSessionId();
      void claimLineOwner({ lineId: fresh, actorName, actorIsToken: true }).catch(
        (err) => console.warn('[pi-engine] 懒铸造 actor 私有线登记 owner 失败:', err),
      );
      this.activeLines.set(actorName, fresh);
      return fresh;
    }
    return bootLine;
  }

  /** 当前线 id（调用方 actor 的活跃线;无 ALS 帧 = local）。 */
  activeLine(): string {
    return this.activeLineForActor(currentActor().name);
  }

  /** 按线取引擎,没有则惰性创建(盘上有 transcript,initForLine 同步装载)。 */
  getOrCreate(loopSessionId: string): EngineHandle {
    const existing = this.engines.get(loopSessionId);
    if (existing) {
      existing.markUsed();
      return existing;
    }
    const created = this.createEngine();
    created.initForLine(this.registryAgentDir, loopSessionId);
    created.markUsed();
    this.engines.set(loopSessionId, created);
    return created;
  }

  /** 注册表活跃引擎（调用方 actor 的当前线;缺引擎惰性创建）。 */
  getActive(): EngineHandle {
    return this.getOrCreate(this.activeLine());
  }

  hasLive(loopSessionId: string): boolean {
    return this.engines.has(loopSessionId);
  }

  getLive(loopSessionId: string): EngineHandle | undefined {
    return this.engines.get(loopSessionId);
  }

  liveState(loopSessionId: string): {
    sessionState: string;
    queue: Array<{ id: string; messagePreview: string; kind: 'fifo' | 'steering' }>;
  } | undefined {
    const engine = this.engines.get(loopSessionId);
    if (!engine) return undefined;
    return { sessionState: engine.getPiAgentState().sessionState, queue: engine.getPiQueueStatus() };
  }

  /** 换线类操作后重同步注册表键：只重挂本引擎。 */
  sync(engine: EngineHandle): void {
    const current = engine.getPiSessionId();
    for (const [key, value] of Array.from(this.engines.entries())) {
      if (value === engine && key !== current) this.engines.delete(key);
    }
    this.engines.set(current, engine);
  }

  lineAddress(loopSessionId: string): LineAddress {
    if (this.engines.has(loopSessionId)) return 'active';
    return existsSync(loopSessionFile(loopSessionId, defaultLoopSessionDir())) ? 'known' : 'unknown';
  }

  controlLine(sessionId: unknown): string {
    if (typeof sessionId === 'string' && sessionId.trim()) return sessionId.trim();
    return this.activeLine();
  }

  controlLineGate(
    sessionId: unknown,
  ): { error: 'line_not_active'; activeSessionId: string; requestedSessionId: string } | null {
    if (typeof sessionId !== 'string' || sessionId === '') return null;
    const active = this.activeLine();
    if (sessionId === active || this.lineAddress(sessionId) !== 'unknown') return null;
    return { error: 'line_not_active', activeSessionId: active, requestedSessionId: sessionId };
  }

  /** sweep 一轮:闲置超阈值的非 busy 引擎 dispose（返回回收的线 id）。 */
  sweep(now: number = Date.now()): string[] {
    const evictMs = engineIdleEvictMs();
    const evicted: string[] = [];
    for (const [line, engine] of Array.from(this.engines.entries())) {
      if (engine.isEngineBusy()) continue; // turn 进行中永不回收
      if (engine.idleMs(now) < evictMs) continue;
      this.engines.delete(line);
      evicted.push(line);
      console.log(
        `[pi-engine] 空闲回收 loop=${line}(闲置 ${Math.round(engine.idleMs(now) / 60_000)}min ≥ 阈值 ${Math.round(evictMs / 60_000)}min;transcript 在盘上,下次访问惰性重建)`,
      );
    }
    return evicted;
  }

  /** 启动周期 sweep（unref 不拖住事件循环）。 */
  startEvictionTimer(): void {
    if (this.evictTimer) return;
    this.evictTimer = setInterval(() => this.sweep(), 60_000);
    this.evictTimer.unref?.();
  }

  /** 初始化启动引擎并指向 local 活跃线。 */
  async init(dir: string): Promise<void> {
    this.registryAgentDir = dir;
    await this.bootEngine.initPiChatEngine(dir);
    this.sync(this.bootEngine);
    this.activeLines.set('local', this.bootEngine.getPiSessionId());
    this.startEvictionTimer();
  }

  setActiveLine(actorName: string, loopSessionId: string): void {
    this.activeLines.set(actorName, loopSessionId);
  }

  engineForLine(loopSessionId?: string): EngineHandle {
    return loopSessionId ? this.getOrCreate(loopSessionId) : this.getActive();
  }
}
