/**
 * Workspace-level AI config resolution (W6: split from admin-config.ts).
 * resolveWorkspaceConfig / snapshot decoding / agent lookup by workspacePath.
 */
import type { SessionMetadata } from '../types/session';
import { isProviderEnabled } from '../../shared/config-types';
import { loadConfig, loadProjects, type AdminAppConfig, type AgentConfigSlim } from './config-store';
import {
  findEffectiveProvider,
  isProviderDisabled,
  resolveProviderEnv,
  type ResolvedProviderEnv,
} from './admin-config';

/**

 * Find the Agent whose workspacePath matches `agentDir` (cross-platform path normalization).

 * Used by session-snapshot helpers to capture the AgentConfig at session creation time (v0.1.69).

 *

 * Returns the raw on-disk shape — callers cast to AgentConfig at use sites (the session snapshot

 * helpers only read `runtime`/`providerId`/`providerEnvJson`/`model`/`permissionMode`,
 * all of which are documented optional/required on AgentConfig).

 */

export function findAgentByWorkspacePath(agentDir: string): AgentConfigSlim | undefined {

  const config = loadConfig();

  const normalized = agentDir.replace(/\\/g, '/');

  const agents = (config.agents ?? []) as AgentConfigSlim[];

  return agents.find(a =>

    typeof a.workspacePath === 'string' && a.workspacePath.replace(/\\/g, '/') === normalized

  );

}

/**

 * Decode a frozen providerEnv snapshot, enforcing the global enablement gate.

 *

 * Snapshot semantics: sessions / agents / cron tasks freeze provider env at

 * config time, so live edits to baseUrl/apiKey don't break a running session

 * ("snapshot wins"). But "provider globally disabled" must override the

 * snapshot — otherwise cron / IM handover paths silently keep using credentials

 * for a provider the user just turned off.

 *

 * Single source of truth for every snapshot consumer (resolveWorkspaceConfig,

 * cron followAgent, IM handover). Returns undefined when:

 *   - snapshot is missing or malformed

 *   - providerId is known and currently disabled (caller must fail loud)

 */

export function decodeProviderEnvSnapshot(

  snapshotJson: string | null | undefined,

  providerId: string | null | undefined,

  config?: AdminAppConfig,

): ResolvedProviderEnv | undefined {

  if (!snapshotJson) return undefined;

  if (providerId && isProviderDisabled(providerId, config)) return undefined;

  try {

    return JSON.parse(snapshotJson) as ResolvedProviderEnv;

  } catch {

    return undefined;

  }

}



/** Result of self-resolution for a workspace */

export interface WorkspaceResolvedConfig {

  providerEnv: ResolvedProviderEnv | undefined;

  model: string | undefined;

  permissionMode: string;

}



const BUILTIN_PERMISSION_MODES = new Set(['auto', 'fullAgency', 'custom']);



function asBuiltinPermissionMode(value: unknown): string | undefined {

  return typeof value === 'string' && BUILTIN_PERMISSION_MODES.has(value)

    ? value

    : undefined;

}



/**

 * Resolve the complete AI configuration for a workspace by reading source data from disk.

 *

 * This eliminates the dependency on pre-serialized snapshot fields (providerEnvJson)

 * that can fail to save or go stale. The Sidecar calls this during initializeAgent() so IM Bot

 * sessions work correctly without the frontend having been opened first.

 *

 * v0.1.69 — `sessionMeta`: when provided, the session's snapshot fields take priority

 * over the agent's. This is the read-side complement of `snapshotForOwnedSession()` and

 * implements the layered Option-C semantics from PRD §6 (`session ?? agent`). The

 * fallback is field-by-field: a session may have captured `model` but not

 * `permissionMode`, in which case the unset fields lazily resolve via agent —

 * this is a *read-only* fallback (no write-back), per PRD §6.4.

 *

 * IM sessions deliberately don't snapshot model/permission (D4 live-follow), so

 * the session-meta merge is a no-op for them — `meta?.<field>` is undefined and we

 * fall through to the existing agent path. The IM channel-overrides merge happens

 * elsewhere (at the IM bot delivery layer where `channel` context is available).

 */

export function resolveWorkspaceConfig(

  agentDir: string,

  sessionMeta?: SessionMetadata | null,

): WorkspaceResolvedConfig {

  const config = loadConfig();

  // Normalize path separators for cross-platform matching

  const normalizedDir = agentDir.replace(/\\/g, '/');



  // Find matching agent by workspace path

  const agents = (config.agents ?? []) as Array<Record<string, unknown>>;

  const agent = agents.find(a =>

    typeof a.workspacePath === 'string' && a.workspacePath.replace(/\\/g, '/') === normalizedDir

  );

  const project = loadProjects().find(p =>

    typeof p.path === 'string' && p.path.replace(/\\/g, '/') === normalizedDir

  );



  // --- Resolve Provider ---

  // Priority: session.providerId → agent.providerId → config.defaultProviderId → persisted snapshot

  let providerEnv: ResolvedProviderEnv | undefined;

  const providerId = sessionMeta?.providerId

    || (agent?.providerId as string | undefined)

    || (config.defaultProviderId as string | undefined);

  if (providerId) {

    providerEnv = resolveProviderEnv(providerId, config);

  }

  // Snapshot env wins: if the session froze providerEnvJson, prefer that — even if

  // the providerId still resolves cleanly today, the session's intent was the snapshot

  // value (e.g., a custom baseUrl that has since been edited at the agent level).

  // EXCEPT when providerId is globally disabled — decodeProviderEnvSnapshot enforces this.

  //

  // #300 residual: a session whose providerId was changed BEFORE the renderer fix

  // (persistInputOption.ts clears providerEnvJson on providerId change) can hold a

  // providerEnvJson belonging to the OLD provider (e.g. deepseek creds under a

  // skywork-ai providerId). For such pre-fix snapshots this branch still hands the

  // stale env to headless/pre-warm callers. It cannot be auto-distinguished from a

  // legitimately-frozen custom baseUrl (the blob carries no providerId tag), so it is

  // NOT auto-healed here; the session self-heals on its next provider/model change.

  // See issue #300 — a desktop-scoped scrub migration is the follow-up if needed.

  if (sessionMeta?.providerEnvJson) {

    const decoded = decodeProviderEnvSnapshot(sessionMeta.providerEnvJson, providerId, config);

    if (decoded) providerEnv = decoded;

  } else if (!providerEnv && agent?.providerEnvJson) {

    // Backward-compat: legacy sessions without a snapshot fall back to agent's persisted env

    const decoded = decodeProviderEnvSnapshot(agent.providerEnvJson as string, providerId, config);

    if (decoded) providerEnv = decoded;

  }



  // --- Resolve Model ---

  // Priority: session.model → agent.model → provider's primaryModel (if resolved)

  let model = sessionMeta?.model ?? (agent?.model as string | undefined) ?? undefined;

  if (!model && providerId) {

    const provider = findEffectiveProvider(providerId, config);

    if (provider && isProviderEnabled(provider)) {

      model = (provider as Record<string, unknown>).primaryModel as string | undefined;

    }

  }



  // --- Resolve Permission Mode ---

  // Same precedence as renderer Chat/Launcher builtin mode resolution:

  // session snapshot → Agent → Project → global default. Pre-warm uses this

  // before the first user message, so fullAgency cannot rely on a later

  // in-place SDK mode switch.

  // Headless pre-warm for IM/cron sessions defaults to 'auto' (classify,

  // non-blocking). Only reachable on a brand-new empty config; once the UI

  // has run, config.defaultPermissionMode is set.

  const permissionMode = asBuiltinPermissionMode(sessionMeta?.permissionMode)

    ?? asBuiltinPermissionMode(agent?.permissionMode)

    ?? asBuiltinPermissionMode(project?.permissionMode)

    ?? asBuiltinPermissionMode(config.defaultPermissionMode)

    ?? 'auto';



  // Gate on the signals that indicate a real workspace match — NOT permissionMode,

  // which now always resolves to a non-empty string ('auto' fallback) and would

  // make this log fire on every call (incl. no-match). Stay silent when nothing

  // resolved, as before.

  if (providerEnv || model || agent) {

    const source = sessionMeta?.configSnapshotAt ? 'session-snapshot' : 'agent';

    console.log(

      `[admin-config] resolveWorkspaceConfig (${source}): ` +

      `provider=${providerId ?? 'none'}, model=${model ?? 'default'}, ` +

      `permission=${permissionMode}${agent ? '' : ' (no agent match)'}`

    );

  }



  return { providerEnv, model, permissionMode };

}

