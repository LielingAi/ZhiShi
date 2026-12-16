/**
 * 发送 / 纠偏语义单测。
 */

import { describe, expect, it } from 'vitest';

import {
  buildSendBody,
  classifySendResponse,
  imageMimeFromName,
  MAX_IMAGE_BYTES,
  validateImageAttachment,
} from './send';

describe('buildSendBody', () => {
  it('trim 文本；空 refs 不带字段（服务端 additive 语义）', () => {
    expect(buildSendBody('  hello  ', [])).toEqual({ text: 'hello' });
  });

  it('带 refs 时透传', () => {
    expect(buildSendBody('查一下', [{ type: 'env', id: 'pwn@docker' }])).toEqual({
      text: '查一下',
      refs: [{ type: 'env', id: 'pwn@docker' }],
    });
  });
});

describe('classifySendResponse（服务端裁决的 steering 契约）', () => {
  it('steering:true → 纠偏（busy 时服务端自动进 steering 队列）', () => {
    expect(classifySendResponse({ queued: true, steering: true, isInFlight: false })).toBe(
      'steering',
    );
  });

  it('isInFlight → 直接开跑', () => {
    expect(classifySendResponse({ queued: false, isInFlight: true })).toBe('started');
  });

  it('queued 且无 steering → FIFO 排队', () => {
    expect(classifySendResponse({ queued: true, steering: false, isInFlight: false })).toBe('fifo-queued');
  });

  it('缺省视为 started（服务端正常回包形状）', () => {
    expect(classifySendResponse({})).toBe('started');
  });
});

describe('ChatImage / permissionMode 发送契约', () => {
  it('images 与 permissionMode 仅在提供时进入 send body', () => {
    const img = { name: 'shot.png', mimeType: 'image/png', data: 'aGk=' };
    expect(buildSendBody('', [], [img], 'auto')).toEqual({
      text: '',
      images: [img],
      permissionMode: 'auto',
    });
    expect(buildSendBody('hello', [], [img], 'fullAgency')).toEqual({
      text: 'hello',
      images: [img],
      permissionMode: 'fullAgency',
    });
    expect(buildSendBody('hello', [])).toEqual({ text: 'hello' });
  });

  it('图片 MIME 校验：扩展名/剪贴板 type，拒绝 svg 与 >8MB', () => {
    expect(imageMimeFromName('A.PNG')).toBe('image/png');
    expect(imageMimeFromName('a.jpeg')).toBe('image/jpeg');
    expect(imageMimeFromName('a.webp')).toBe('image/webp');
    expect(imageMimeFromName('a.svg')).toBeNull();
    expect(validateImageAttachment({ name: 'shot.png', type: '', size: 10 })).toEqual({
      ok: true,
      mimeType: 'image/png',
    });
    expect(validateImageAttachment({ name: 'blob', type: 'image/png', size: 10 })).toEqual({
      ok: true,
      mimeType: 'image/png',
    });
    expect(validateImageAttachment({ name: 'x.svg', type: 'image/svg+xml', size: 10 }).ok).toBe(false);
    expect(validateImageAttachment({ name: 'big.png', type: 'image/png', size: MAX_IMAGE_BYTES + 1 }).ok).toBe(false);
    expect(validateImageAttachment({ name: 'ok.gif', type: '', size: MAX_IMAGE_BYTES }).ok).toBe(true);
  });
});
