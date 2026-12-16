/**
 * 发送 / 纠偏（steering）语义（纯函数）。
 *
 * 关键契约（读 src/server/loop/chat-engine.ts 核实，2026-08）：
 *   - POST /chat/send 的 body **没有** steering 字段——`PiSendInput` 只有
 *     { text, images?, model?, providerEnv?, permissionMode?, refs? }。
 *   - 纠偏是**服务端裁决**的：busy 时 /chat/send 自动进 steering 队列
 *     （W1 语义，design-spec §6.1），响应回 { queued: true, steering: true,
 *     queueId }；空闲时直接开 turn，回 { isInFlight: true }。
 *   - 客户端在 busy 时按 Enter 就是「纠偏」语义：照常 POST /chat/send，
 *     由响应里的 steering 标记决定视觉（纠偏徽标 + toast），不做任何
 *     特殊 body。
 *
 * 本模块把「请求构造 + 响应分类」抽成纯函数供单测。
 */

/** 对话图片附件：base64 直传 payload.images（与 TUI Alt+i 同形态）。 */
export interface ChatImage {
  name: string;
  mimeType: string;
  data: string;
}

/** 与 TUI `state_input.go` 同语义：auto=越界要审批（默认）；fullAgency=后台全自主（高危）。 */
export type PermissionMode = 'auto' | 'fullAgency';

/** @ 引用（对齐 PiSendInput.refs 的 additive 形态）。 */
export type Ref =
  | { type: 'env'; id: string }
  | { type: 'file'; path: string }
  | { type: 'snapshot'; name: string };

export interface SendBody {
  text: string;
  refs?: Ref[];
  images?: ChatImage[];
  permissionMode?: PermissionMode;
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

/** 按扩展名判 MIME（浏览器 File.type 可能为空；剪贴板无名图看 file.type）；不支持返回 null。 */
export function imageMimeFromName(name: string): string | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  return IMAGE_MIME_BY_EXT[ext] ?? null;
}

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGE_COUNT = 8;

/** 校验单个图片附件（与 TUI image.go 同口径：png/jpg/gif/webp，≤8MB）。 */
export function validateImageAttachment(file: {
  name?: string;
  type?: string;
  size: number;
}): { ok: true; mimeType: string } | { ok: false; error: string } {
  const byExt = IMAGE_MIME_BY_EXT[(file.name ?? '').toLowerCase().split('.').pop() ?? ''];
  const mimeType = byExt ?? (file.type && ALLOWED_IMAGE_MIMES.has(file.type) ? file.type : null);
  if (!mimeType) {
    return { ok: false, error: `不支持的图片格式（png/jpg/gif/webp）：${file.name ?? '未知文件'}` };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: `图片太大（${(file.size / (1 << 20)).toFixed(1)}MB > 8MB）：${file.name ?? '未知文件'}`,
    };
  }
  return { ok: true, mimeType };
}

/** 构造 /chat/send body；refs/images 空数组时不带字段（服务端 additive 语义）。 */
export function buildSendBody(
  text: string,
  refs: Ref[],
  images: ChatImage[] = [],
  permissionMode?: PermissionMode,
): SendBody {
  const body: SendBody = { text: text.trim() };
  if (refs.length > 0) body.refs = refs;
  if (images.length > 0) body.images = images;
  if (permissionMode) body.permissionMode = permissionMode;
  return body;
}

export type SendOutcome = 'started' | 'steering' | 'fifo-queued';

/** /chat/send 响应 → 去向分类。 */
export function classifySendResponse(res: {
  queued?: boolean;
  steering?: boolean;
  isInFlight?: boolean;
}): SendOutcome {
  if (res.steering === true) return 'steering';
  if (res.isInFlight === true) return 'started';
  if (res.queued === true) return 'fifo-queued';
  return 'started';
}
