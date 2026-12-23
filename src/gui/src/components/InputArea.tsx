/**
 * 输入区：chips（@ 引用）+ textarea + 发送按钮。
 *
 * 键盘语义：
 *   Enter（无 overlay）    → 发送；busy 时同样 POST /chat/send（服务端
 *                            裁决进 steering 队列——纠偏语义），按钮变「纠偏」。
 *   Shift+Enter            → 换行
 *   ↑（空输入）            → 历史 overlay
 *   Ctrl+R                 → 历史 overlay
 *   `/` 前缀               → 命令 overlay；Ctrl+K → 命令中枢面板（一门两窗，
 *                            同一执行引擎；`@` 前缀 → 引用 overlay
 *   Esc                    → 交给全局单处理器（useEsc），这里不拦截
 */

import { useEffect, useRef, useState } from 'react';
import type React from 'react';

import { selectCurrentSession, useGuiStore } from '../store/useGuiStore';
import { Icon } from './Icon';
import { isAutoRunActive } from '../model/auto-run';
import { isKnownCommand, parseSlashInput } from '../model/slash-input';

/** @ 引用 chip 的类型徽章（1.5.2 可视化——选择后 @ 变成 chip，得让人看见它是什么）。 */
const REF_TYPE_LABEL: Record<string, string> = {
  env: '环境',
  file: '文件',
  snapshot: '快照',
};

export function InputArea(): React.JSX.Element {
  const [value, setValue] = useState('');
  const taRef = useRef<HTMLTextAreaElement>(null);

  const refs = useGuiStore((s) => s.refs);
  const removeRef = useGuiStore((s) => s.removeRef);
  const pendingImages = useGuiStore((s) => s.pendingImages);
  const addImageFiles = useGuiStore((s) => s.addImageFiles);
  const removeImage = useGuiStore((s) => s.removeImage);
  const permissionMode = useGuiStore((s) => s.permissionMode);
  const setPermissionMode = useGuiStore((s) => s.setPermissionMode);
  const fileRef = useRef<HTMLInputElement>(null);
  const send = useGuiStore((s) => s.send);
  const busy = useGuiStore((s) => selectCurrentSession(s).phase === 'running');
  const overlay = useGuiStore((s) => s.overlay);
  const openOverlay = useGuiStore((s) => s.openOverlay);
  const openPalette = useGuiStore((s) => s.openPalette);
  const closeOverlay = useGuiStore((s) => s.closeOverlay);
  const execSlashCommand = useGuiStore((s) => s.execSlashCommand);
  const inputFill = useGuiStore((s) => s.inputFill);
  const mentionApply = useGuiStore((s) => s.mentionApply);
  const envLabel = useGuiStore((s) => {
    if (!s.currentEnvKey) return '未选环境';
    if (s.currentEnvKey === 'local') return '本机';
    const e = s.envs.find((x) => x.id === s.currentEnvKey);
    return e?.name?.trim() || s.currentEnvKey;
  });
  // 1.4.0 补充修复：未锚定环境（host）时禁发——一切操作都在环境内。
  const hostMode = useGuiStore((s) => s.currentEnvKey === null);
  // 1.4.1：auto loop 运行期锁定——输入区禁用（steering 关闭，仅观察）。
  const autoRunActive = useGuiStore((s) => isAutoRunActive(s.autoRun));
  const locked = hostMode || autoRunActive;

  // 历史 overlay 选中 → 回填输入框。
  useEffect(() => {
    if (inputFill) {
      setValue(inputFill.text);
      taRef.current?.focus();
    }
  }, [inputFill]);

  // 1.3.3 @ 补全选中 → 替换输入框尾部 @token（ref 选择替换为空 = 只摘
  // token，chips 已加；agent/tool/目录选择替换为纯文本/续触发前缀）。
  useEffect(() => {
    if (mentionApply) {
      setValue((v) => v.replace(/@[^\s]*$/, mentionApply.replace));
      taRef.current?.focus();
    }
  }, [mentionApply]);

  const doSend = () => {
    const text = value.trim();
    if (!text && pendingImages.length === 0) return;
    // 1.5.2 实锤修复①：/ 开头先走命令解析——匹配已知命令则执行（含 inline
    // 参数），不匹配才按普通文本发 LLM（防误吞自然语言）。带图片时不走命令。
    const parsed = pendingImages.length === 0 ? parseSlashInput(text) : null;
    if (parsed && isKnownCommand(parsed.name)) {
      setValue('');
      void execSlashCommand(parsed.name, parsed.args);
      return;
    }
    setValue('');
    void send(text);
  };

  const onPickImages = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    void addImageFiles(files);
  };

  const onInput = (raw: string) => {
    setValue(raw);
    const ta = taRef.current;
    if (ta) {
      ta.style.height = '22px';
      ta.style.height = `${Math.min(ta.scrollHeight, 130)}px`;
    }
    const m = /@([\w./-]*)$/.exec(raw);
    if (m) {
      openOverlay('at', m[1]);
      return;
    }
    if (raw.startsWith('/')) {
      openOverlay('slash', raw.slice(1));
      return;
    }
    if (overlay && (overlay.kind === 'at' || overlay.kind === 'slash')) closeOverlay();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // overlay 开着时输入区不抢键：导航/回车/取消交给全局处理器。
    if (overlay) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      doSend();
    } else if (e.key === 'ArrowUp' && !value) {
      e.preventDefault();
      openOverlay('history', '');
    } else if (e.key === 'r' && e.ctrlKey) {
      e.preventDefault();
      openOverlay('history', '');
    } else if (e.key === 'k' && e.ctrlKey) {
      e.preventDefault();
      // V4-S3：Ctrl+K → 命令中枢面板（/ 前缀仍走 overlay——一门两窗，
      // 共用同一候选推导与 execSlashCommand 执行出口）。
      openPalette();
    }
  };

  return (
    <div className="input-area">
      {(refs.length > 0 || pendingImages.length > 0) && (
        <div className="input-chips">
          {pendingImages.map((img, i) => (
            <span className="chip chip-image" key={`img-${i}-${img.name}`} title={`图片：${img.name}`}>
              <img
                src={`data:${img.mimeType};base64,${img.data}`}
                alt={img.name}
                style={{ width: 20, height: 20, objectFit: 'cover', borderRadius: 3 }}
              />
              {img.name}
              <span className="x" onClick={() => removeImage(i)}>✕</span>
            </span>
          ))}
          {refs.map((r, i) => (
            <span className={`chip chip-${r.type}`} key={`${r.type}-${'id' in r ? r.id : i}`} title={`@ 引用（${REF_TYPE_LABEL[r.type] ?? r.type}）——随消息带给模型`}>
              <span className="chip-type">{REF_TYPE_LABEL[r.type] ?? r.type}</span>
              {'id' in r ? r.id : 'name' in r ? r.name : r.path}
              <span className="x" onClick={() => removeRef(i)}>✕</span>
            </span>
          ))}
        </div>
      )}
      <div className="input-tools" style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          multiple
          hidden
          onChange={(e) => {
            onPickImages(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          className="btn small"
          disabled={locked}
          title="添加图片附件（png/jpg/gif/webp，单张 ≤8MB）"
          onClick={() => fileRef.current?.click()}
        >
          <Icon name="image" /> 图片
        </button>
        <button
          className={`btn small${permissionMode === 'fullAgency' ? ' perm-on' : ''}`}
          disabled={locked}
          title={
            permissionMode === 'fullAgency'
              ? '权限：全自主（fullAgency，高危）——越界操作不再确认。点击切回逐项审批'
              : '权限：逐项审批（auto）——越界操作需要你确认。点击切换全自主（高危）'
          }
          onClick={() => setPermissionMode(permissionMode === 'fullAgency' ? 'auto' : 'fullAgency')}
        >
          <Icon name="shield" /> 权限：{permissionMode === 'fullAgency' ? '全自主' : '逐项审批'}
        </button>
      </div>
      <div className={`input-box${hostMode ? ' host' : ''}${autoRunActive && !hostMode ? ' lock' : ''}`} onClick={() => { if (!locked) taRef.current?.focus(); }}>
        <textarea
          ref={taRef}
          rows={1}
          disabled={locked}
          placeholder={autoRunActive
            ? '自动循环运行中，仅观察'
            : hostMode
              ? '先选择环境——研究只发生在环境内（正门选择或新建）'
              : pendingImages.length > 0 && !value
                ? `已附 ${pendingImages.length} 张图片——可补充说明或直接${busy ? '纠偏' : '发送'}`
                : `向「${envLabel}」提问…（/ 命令 · @ 引用 · ${busy ? 'Enter 纠偏' : 'Enter 发送'}）`}
          value={value}
          onChange={(e) => onInput(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={(e) => {
            const files = e.clipboardData?.files;
            if (files && files.length > 0) {
              const images = Array.from(files).filter((f) => f.type.startsWith('image/'));
              if (images.length > 0) {
                e.preventDefault();
                void addImageFiles(images);
              }
            }
          }}
        />
        <button
          className="send-btn"
          disabled={locked || (pendingImages.length === 0 && !value.trim())}
          title={autoRunActive
            ? '自动循环运行中，仅观察'
            : hostMode
              ? '先选择环境'
              : busy
                ? '发送纠偏（当前轮次运行中，将插入下一轮）'
                : '发送'}
          onClick={doSend}
        >
          <Icon name={busy ? 'steer' : 'arrow-up'} size={15} />
        </button>
      </div>
    </div>
  );
}
