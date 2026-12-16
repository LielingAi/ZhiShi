/**
 * Sidecar-side config storage primitives (W6: split from admin-config.ts):
 * paths, lock, loadConfig / atomicModifyConfig / loadProjects and their types.
 * Higher-level provider/workspace resolution lives in admin-config.ts (which re-exports this module).
 */
import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  existsSync,
  renameSync,
  openSync,
  fsyncSync,
  closeSync,
} from 'fs';
import { resolve } from 'path';
import { getZhiShiDataDir } from './app-dirs';
import { stripBom } from '../../shared/utils';
import type { AutoRunConfig, EnvironmentEntry, VmTemplateEntry } from '../../shared/config-types';
import { ensureDirSync } from './fs-utils';
import { withFileLock, FileBusyError } from './file-lock';

function getConfigDir(): string {

  return getZhiShiDataDir();

}



function getConfigPath(): string {

  return resolve(getConfigDir(), 'config.json');

}



function getProjectsPath(): string {

  return resolve(getConfigDir(), 'projects.json');

}



const CONFIG_LOCK_TIMEOUT_MS = 5000;

const CONFIG_LOCK_STALE_MS = 30000;



export class ConfigBusyError extends Error {

  readonly code = 'CONFIG_BUSY';



  constructor(message = 'Config busy: could not acquire config.json.lock within 5000ms; retry') {

    super(message);

    this.name = 'ConfigBusyError';

  }

}



// ---------------------------------------------------------------------------

// Minimal types (mirrors renderer/config/types.ts — only the fields we touch)

// ---------------------------------------------------------------------------



/** Lightweight AppConfig subset used by admin operations */

export interface AdminAppConfig {

  // Provider

  defaultProviderId?: string;

  defaultModelId?: string;

  /** M4b — 聊天会话引擎('sdk' 缺省 / 'pi' 自研 loop);ZHISHI_LOOP_ENGINE 优先。 */
  loopEngine?: 'sdk' | 'pi';

  providerApiKeys?: Record<string, string>;

  providerVerifyStatus?: Record<string, { status: string; verifiedAt?: string }>;

  providerOrder?: string[];

  disabledProviderIds?: string[];

  // Agent

  agents?: AgentConfigSlim[];

  defaultPermissionMode?: string;

  claudeTranscriptCleanupPeriodDays?: number;

  // 具名环境（安全研究员版 P1 E3 — `zhishi env list/add/remove/open`）

  environments?: EnvironmentEntry[];

  // VM 模板（P2 V6 — `zhishi env adopt` 产出；env up 的 vmBase 回落源）

  vmTemplates?: Record<string, VmTemplateEntry>;

  // auto-run 无人值守循环运行参数（1.7.5 — resolveAutoRunConfig 容错合并）

  autoRun?: AutoRunConfig;

  // Allow passthrough of all other fields

  [key: string]: unknown;

}



/** Minimal Agent config shape for admin operations */

export interface AgentConfigSlim {

  id: string;

  name: string;

  enabled: boolean;

  workspacePath?: string;

  providerId?: string;

  model?: string;

  permissionMode?: string;

  channels?: ChannelConfigSlim[];

  [key: string]: unknown;

}



/** Minimal Channel config shape */

export interface ChannelConfigSlim {

  id: string;

  type: string;

  name?: string;

  enabled: boolean;

  botToken?: string;

  feishuAppId?: string;

  feishuAppSecret?: string;

  dingtalkClientId?: string;

  dingtalkClientSecret?: string;

  [key: string]: unknown;

}



/** Minimal Project shape */

export interface ProjectSlim {

  id: string;

  name: string;

  path: string;

  model?: string;

  permissionMode?: string;

  [key: string]: unknown;

}



// ---------------------------------------------------------------------------

// Config read/write

// ---------------------------------------------------------------------------



export function loadConfig(): AdminAppConfig {

  const configPath = getConfigPath();

  if (!existsSync(configPath)) {

    return {};

  }

  try {

    const raw = readFileSync(configPath, 'utf-8');

    return JSON.parse(stripBom(raw)) as AdminAppConfig;

  } catch {

    // Malformed JSON — try .bak fallback

    const bakPath = configPath + '.bak';

    if (existsSync(bakPath)) {

      try {

        console.warn('[admin-config] config.json parse failed, falling back to .bak');

        return JSON.parse(stripBom(readFileSync(bakPath, 'utf-8'))) as AdminAppConfig;

      } catch { /* bak also corrupt */ }

    }

    console.error('[admin-config] config.json and .bak both unreadable, returning empty config');

    return {};

  }

}



/**

 * Cross-process serialized read-modify-write on config.json.

 * Pattern: lock → read fresh → modify → write .tmp → fsync → backup .bak → rename → fsync dir.

 *

 * Async because acquiring the cross-process lockdir polls with `await delay()` —

 * never a sync busy-wait or `Atomics.wait` (Pattern 5 §5.3.4.a).

 */

export async function withConfigLock(

  modifier: (config: AdminAppConfig) => AdminAppConfig | Promise<AdminAppConfig>

): Promise<AdminAppConfig> {

  const configPath = getConfigPath();

  const configDir = getConfigDir();



  // Ensure directory exists

  if (!existsSync(configDir)) {

    ensureDirSync(configDir);

  }



  try {

    return await withFileLock(

      {

        lockPath: configPath + '.lock',

        timeoutMs: CONFIG_LOCK_TIMEOUT_MS,

        staleMs: CONFIG_LOCK_STALE_MS,

      },

      async () => {

        const config = loadConfig();

        const before = JSON.stringify(config);

        const modified = await modifier(config);



        if (JSON.stringify(modified) === before) {

          return modified;

        }



        const tmpPath = configPath + '.tmp';

        const bakPath = configPath + '.bak';



        writeFileSynced(tmpPath, JSON.stringify(modified, null, 2));

        if (existsSync(configPath)) {

          try { copyFileSync(configPath, bakPath); } catch { /* best-effort backup */ }

        }

        renameSync(tmpPath, configPath);

        fsyncDir(configDir);



        return modified;

      }

    );

  } catch (err) {

    if (err instanceof FileBusyError) {

      throw new ConfigBusyError();

    }

    throw err;

  }

}



export async function atomicModifyConfig(

  modifier: (config: AdminAppConfig) => AdminAppConfig | Promise<AdminAppConfig>

): Promise<AdminAppConfig> {

  return withConfigLock(modifier);

}



function writeFileSynced(path: string, content: string): void {

  const fd = openSync(path, 'w', 0o600);

  try {

    writeFileSync(fd, content, 'utf-8');

    fsyncSync(fd);

  } finally {

    closeSync(fd);

  }

}



function fsyncDir(dir: string): void {

  if (process.platform === 'win32') return;

  let fd: number | null = null;

  try {

    fd = openSync(dir, 'r');

    fsyncSync(fd);

  } finally {

    if (fd !== null) closeSync(fd);

  }

}



// ---------------------------------------------------------------------------

// Projects read/write

// ---------------------------------------------------------------------------



export function loadProjects(): ProjectSlim[] {

  const path = getProjectsPath();

  if (!existsSync(path)) return [];

  try {

    const raw = readFileSync(path, 'utf-8');

    return JSON.parse(raw) as ProjectSlim[];

  } catch {

    return [];

  }

}


// ---------------------------------------------------------------------------

// Provider helpers

// ---------------------------------------------------------------------------



/** Redact sensitive values for display (show first 4 + last 4 chars) */
