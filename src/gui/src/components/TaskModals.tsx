import { useCallback, useEffect, useState } from 'react';
import type React from 'react';

import { useGuiStore } from '../store/useGuiStore';

const EXEC_MODES = ['once', 'scheduled', 'recurring', 'loop'] as const;
const DOC_KINDS = ['task', 'verify', 'progress', 'alignment'] as const;
const STATUSES = ['todo', 'running', 'verifying', 'done', 'blocked', 'stopped', 'archived'] as const;

function parseList(raw: string): string[] | undefined {
  const list = raw.split(',').map((s) => s.trim()).filter(Boolean);
  return list.length > 0 ? list : undefined;
}

/** 任务中心：新建任务（直接创建 / 由对齐会话创建）。 */
export function TaskCreateModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const workspace = useGuiStore((s) => s.currentEnvKey !== null ? s.workspace : null);
  const createTask = useGuiStore((s) => s.createTask);
  const createTaskFromAlignment = useGuiStore((s) => s.createTaskFromAlignment);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [workspacePath, setWorkspacePath] = useState(workspace ?? '');
  const [workspaceId, setWorkspaceId] = useState('');
  const [taskMd, setTaskMd] = useState('');
  const [executionMode, setExecutionMode] = useState<(typeof EXEC_MODES)[number]>('once');
  const [intervalMinutes, setIntervalMinutes] = useState('');
  const [cronExpression, setCronExpression] = useState('');
  const [dependsOn, setDependsOn] = useState('');
  const [model, setModel] = useState('');
  const [alignmentSessionId, setAlignmentSessionId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!name.trim()) {
      setErr('任务名称必填');
      return;
    }
    if (!workspacePath.trim()) {
      setErr('workspacePath 必填');
      return;
    }
    if (executionMode === 'recurring' && intervalMinutes.trim() && !Number.isFinite(Number(intervalMinutes))) {
      setErr('intervalMinutes 必须是数字');
      return;
    }
    setBusy(true);
    setErr('');
    const base = {
      name: name.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
      workspacePath: workspacePath.trim(),
      ...(workspaceId.trim() ? { workspaceId: workspaceId.trim() } : {}),
      ...(taskMd.trim() ? { taskMdContent: taskMd } : {}),
      executionMode,
      ...(intervalMinutes.trim() ? { intervalMinutes: Number(intervalMinutes) } : {}),
      ...(cronExpression.trim() ? { cronExpression: cronExpression.trim() } : {}),
      ...(parseList(dependsOn) ? { dependsOn: parseList(dependsOn) } : {}),
      ...(model.trim() ? { model: model.trim() } : {}),
    };
    const ok = alignmentSessionId.trim()
      ? await createTaskFromAlignment({ ...base, alignmentSessionId: alignmentSessionId.trim() })
      : await createTask(base);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div className="modal" style={{ width: 'min(720px, 94vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="m-head">
          <span className="m-title">新建任务</span>
          <span className="m-sub">task/create-direct · task/create-from-alignment</span>
          <button className="m-close" onClick={onClose}>✕</button>
        </div>
        <div className="m-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
          <div className="f-label">任务名称 *</div>
          <input className="f-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="例：验证栈溢出可利用性" autoFocus />
          <div className="f-label">描述</div>
          <input className="f-input" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <div className="f-label">workspacePath *</div>
              <input className="f-input" value={workspacePath} onChange={(e) => setWorkspacePath(e.target.value)} placeholder="工作区绝对路径" />
            </div>
            <div style={{ flex: 1 }}>
              <div className="f-label">workspaceId（可选）</div>
              <input className="f-input" value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)} />
            </div>
          </div>
          <div className="f-label">task.md 正文（可选）</div>
          <textarea className="f-input" rows={5} value={taskMd} onChange={(e) => setTaskMd(e.target.value)} placeholder="任务目标、约束与验收标准…" />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <div className="f-label">executionMode</div>
              <select className="f-input" value={executionMode} onChange={(e) => setExecutionMode(e.target.value as (typeof EXEC_MODES)[number])}>
                {EXEC_MODES.map((m) => <option value={m} key={m}>{m}</option>)}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <div className="f-label">intervalMinutes（recurring）</div>
              <input className="f-input" value={intervalMinutes} onChange={(e) => setIntervalMinutes(e.target.value)} placeholder="如 60" />
            </div>
            <div style={{ flex: 1 }}>
              <div className="f-label">cronExpression（可选）</div>
              <input className="f-input" value={cronExpression} onChange={(e) => setCronExpression(e.target.value)} placeholder="0 9 * * *" />
            </div>
          </div>
          <div className="f-label">dependsOn（逗号分隔任务 id）</div>
          <input className="f-input" value={dependsOn} onChange={(e) => setDependsOn(e.target.value)} />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <div className="f-label">模型覆盖（可选）</div>
              <input className="f-input" value={model} onChange={(e) => setModel(e.target.value)} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="f-label">alignmentSessionId（可选——由对齐线创建）</div>
              <input className="f-input" value={alignmentSessionId} onChange={(e) => setAlignmentSessionId(e.target.value)} placeholder="留空 = create-direct" />
            </div>
          </div>
          {err && <div className="m-error">✗ {err}</div>}
          <div className="m-actions">
            <button className="btn" onClick={onClose}>取消</button>
            <button className="btn primary" disabled={busy} onClick={() => void submit()}>
              {busy ? '创建中…' : '创建任务'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 任务中心：文档读写 + 状态流转 + 属性编辑 + 关联线。 */
export function TaskDocsModal({ taskId, onClose }: { taskId: string; onClose: () => void }): React.JSX.Element {
  const taskReadDocContent = useGuiStore((s) => s.taskReadDocContent);
  const taskWriteDocContent = useGuiStore((s) => s.taskWriteDocContent);
  const taskSetStatus = useGuiStore((s) => s.taskSetStatus);
  const taskAppendSessionOp = useGuiStore((s) => s.taskAppendSessionOp);
  const taskGetRecord = useGuiStore((s) => s.taskGetRecord);
  const updateTask = useGuiStore((s) => s.updateTask);
  const [doc, setDoc] = useState<(typeof DOC_KINDS)[number]>('task');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('todo');
  const [statusMsg, setStatusMsg] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [workspacePath, setWorkspacePath] = useState('');
  const [model, setModel] = useState('');
  const [dependsOn, setDependsOn] = useState('');

  const loadDoc = useCallback(async (kind: (typeof DOC_KINDS)[number]) => {
    setBusy(true);
    const text = await taskReadDocContent(taskId, kind);
    setContent(text ?? '');
    setBusy(false);
  }, [taskId, taskReadDocContent]);

  useEffect(() => {
    void loadDoc(doc);
  }, [doc, loadDoc]);

  useEffect(() => {
    void (async () => {
      const rec = await taskGetRecord(taskId);
      if (!rec) return;
      setName(String(rec.name ?? ''));
      setDescription(String(rec.description ?? ''));
      setWorkspacePath(String(rec.workspacePath ?? ''));
      setModel(String(rec.model ?? ''));
      setDependsOn(Array.isArray(rec.dependsOn) ? rec.dependsOn.join(', ') : '');
      const st = String(rec.status ?? 'todo');
      if ((STATUSES as readonly string[]).includes(st)) setStatus(st as (typeof STATUSES)[number]);
    })();
  }, [taskId, taskGetRecord]);

  const writable = doc === 'task' || doc === 'verify';

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div className="modal" style={{ width: 'min(760px, 95vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="m-head">
          <span className="m-title">任务治理 · <b className="m-env-name">{taskId}</b></span>
          <span className="m-sub">task/read-doc · write-doc · update · update-status · append-session</span>
          <button className="m-close" onClick={onClose}>✕</button>
        </div>
        <div className="m-body" style={{ maxHeight: '74vh', overflowY: 'auto' }}>
          <div className="sg-title" style={{ marginTop: 0 }}>任务文档</div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            {DOC_KINDS.map((k) => (
              <button key={k} className={`btn small${doc === k ? ' primary' : ''}`} onClick={() => setDoc(k)}>
                {k}.md
              </button>
            ))}
            <button className="btn small" disabled={busy} onClick={() => void loadDoc(doc)}>重载</button>
          </div>
          <textarea
            className="f-input"
            rows={9}
            value={content}
            readOnly={!writable}
            onChange={(e) => setContent(e.target.value)}
            placeholder={writable ? `（${doc}.md 内容）` : `${doc}.md 为只读文档（由 AI / 对齐技能写入）`}
            style={{ fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}
          />
          {writable ? (
            <div style={{ marginTop: 4 }}>
              <button
                className="btn small primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await taskWriteDocContent(taskId, doc, content);
                  setBusy(false);
                }}
              >
                保存 {doc}.md
              </button>
            </div>
          ) : (
            <div className="m-note">{doc}.md 由执行/对齐流程写入，只读展示。</div>
          )}

          <div className="sg-title" style={{ marginTop: 14 }}>状态流转（task/update-status）</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select className="f-input" style={{ width: 130 }} value={status} onChange={(e) => setStatus(e.target.value as (typeof STATUSES)[number])}>
              {STATUSES.map((s) => <option value={s} key={s}>{s}</option>)}
            </select>
            <input className="f-input" style={{ flex: 1, minWidth: 160 }} placeholder="流转备注（可选）" value={statusMsg} onChange={(e) => setStatusMsg(e.target.value)} />
            <button
              className="btn small primary"
              onClick={() => {
                void taskSetStatus(taskId, status, statusMsg);
                setStatusMsg('');
              }}
            >
              流转状态
            </button>
          </div>

          <div className="sg-title" style={{ marginTop: 14 }}>任务属性（task/update）</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <div className="f-label">名称</div>
              <input className="f-input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="f-label">模型覆盖</div>
              <input className="f-input" value={model} onChange={(e) => setModel(e.target.value)} />
            </div>
          </div>
          <div className="f-label">描述</div>
          <input className="f-input" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <div className="f-label">workspacePath</div>
              <input className="f-input" value={workspacePath} onChange={(e) => setWorkspacePath(e.target.value)} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="f-label">dependsOn（逗号分隔）</div>
              <input className="f-input" value={dependsOn} onChange={(e) => setDependsOn(e.target.value)} />
            </div>
          </div>
          <div style={{ marginTop: 4 }}>
            <button
              className="btn small primary"
              onClick={() => {
                const patch: Record<string, unknown> = {};
                if (name.trim()) patch.name = name.trim();
                if (description.trim()) patch.description = description.trim();
                if (workspacePath.trim()) patch.workspacePath = workspacePath.trim();
                if (model.trim()) patch.model = model.trim();
                patch.dependsOn = parseList(dependsOn) ?? [];
                void updateTask(taskId, patch);
              }}
            >
              保存属性
            </button>
          </div>

          <div className="sg-title" style={{ marginTop: 14 }}>关联线（task/append-session）</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="f-input" style={{ flex: 1 }} placeholder="loop sessionId" value={sessionId} onChange={(e) => setSessionId(e.target.value)} />
            <button
              className="btn small"
              disabled={!sessionId.trim()}
              onClick={() => {
                void taskAppendSessionOp(taskId, sessionId.trim());
                setSessionId('');
              }}
            >
              关联到任务
            </button>
          </div>
          <div className="m-actions">
            <button className="btn" onClick={onClose}>关闭</button>
          </div>
        </div>
      </div>
    </div>
  );
}
