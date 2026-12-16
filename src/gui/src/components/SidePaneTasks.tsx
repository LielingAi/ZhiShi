/**
 * SidePane「任务」页签内容（V4-S2：原 /tasks 浮层 TasksPanel 换壳迁入——
 * overlay backdrop/✕ 壳退役，内容体原样落位：清单行（status/结论）+ 选中看
 * transcript/CampaignCard 对象卡，行内战役「续命/终止」动作零改动）。
 * Esc 语义：页签不占 Esc 链（SidePane ✕/分割条收起）。
 *
 * 数据节奏沿用浮层时代「开面板重拉」——切到本页签由 openSidePane/
 * setSidePaneTab('tasks') 触发 refreshTasksTab（task/list + campaign/list），
 * 页签头 ⟳ 手动刷新走同一路径。
 *
 * 行装配在 model/tasks.ts::buildTaskRows（纯函数，已单测）；本组件只读
 * 存储（selectTaskRows 选择器）与渲染。transcript 行支持
 * user/assistant/tool 三态展示。
 */

import { useState } from 'react';
import type React from 'react';

import { selectTaskRows, useGuiStore } from '../store/useGuiStore';
import { campaignActionOf, type CampaignState } from '../model/campaign';
import { CampaignCard } from './CampaignCard';
import { TaskCreateModal, TaskDocsModal } from './TaskModals';
import type { LoopTranscriptLine } from '../client/api';

/** transcript 单行渲染（user / assistant / tool，前 400 字截断）。 */
function TranscriptLine({ line, i }: { line: LoopTranscriptLine; i: number }): React.JSX.Element {
  const role = line.role ?? 'unknown';
  const text =
    typeof line.content === 'string'
      ? line.content
      : line.content !== undefined
        ? JSON.stringify(line.content)
        : '';
  const clipped = text.length > 400 ? `${text.slice(0, 400)}…` : text;
  if (role === 'user') {
    return (
      <div className="tk-line user" key={i}>
        <span className="tk-role">你</span> {clipped}
      </div>
    );
  }
  if (role === 'tool' || role === 'toolResult') {
    return (
      <div className="tk-line tool" key={i}>
        <span className="tk-role">{line.name ?? 'tool'}</span>
        <span className={line.isError ? 'tk-err' : 'tk-ok'}>{line.isError ? ' ✗' : ' ✓'}</span>{' '}
        {clipped}
      </div>
    );
  }
  return (
    <div className="tk-line assistant" key={i}>
      <span className="tk-role">assistant</span> {clipped}
    </div>
  );
}

export function SidePaneTasks(): React.JSX.Element {
  const rows = useGuiStore(selectTaskRows);
  const selected = useGuiStore((s) => s.tasksSelected);
  const selectTaskRow = useGuiStore((s) => s.selectTaskRow);
  const backToList = useGuiStore((s) => s.backToList);
  const refreshTasksTab = useGuiStore((s) => s.refreshTasksTab);
  // 1.6.8 M2：战役卡片行内动作（终止二次确认 / 暂停续命）。
  const requestCampaignStop = useGuiStore((s) => s.requestCampaignStop);
  const resumeCampaign = useGuiStore((s) => s.resumeCampaign);
  // 第三批 v4：选中战役行按 campaignId 取 record 渲染对象卡（找不到回落 transcript）。
  const campaigns = useGuiStore((s) => s.campaigns);
  const acceptTask = useGuiStore((s) => s.acceptTask);
  const taskRunOp = useGuiStore((s) => s.taskRunOp);
  const taskArchiveOp = useGuiStore((s) => s.taskArchiveOp);
  const taskDeleteOp = useGuiStore((s) => s.taskDeleteOp);
  const [acceptingKey, setAcceptingKey] = useState<string | null>(null);
  const [acceptNote, setAcceptNote] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [docsTaskId, setDocsTaskId] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const campaignRecord = selected?.campaignId
    ? (campaigns.find((r) => r.id === selected.campaignId) ?? null)
    : null;

  return (
    <div className="sp-tasks">
      <div className="sp-lines-head">
        <span className="sp-lines-title">子任务与后台进程</span>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <button
            className="ln-icon"
            title="新建任务（task/create-direct）"
            onClick={() => setCreateOpen(true)}
          >
            ＋
          </button>
          <button
            className="ln-icon"
            title="刷新任务与战役清单（task/list + campaign/list）"
            onClick={() => void refreshTasksTab()}
          >
            ⟳
          </button>
        </div>
      </div>
      {selected ? (
        <div className="tp-transcript">
          <div className="tp-head">
            <div className="tp-mid">
              <div className="tp-name">{selected.title}</div>
              <div className="tp-detail">{selected.detail}</div>
            </div>
            <button className="tp-close" onClick={backToList}>
              ← 列表
            </button>
          </div>
          <div className="tp-body">
            {campaignRecord ? (
              <CampaignCard record={campaignRecord} />
            ) : (
              <>
                {selected.transcript === null && (
                  <div className="ov-empty">该行无 transcript（后台进程只有事件快照）</div>
                )}
                {selected.transcript && selected.transcript.length === 0 && (
                  <div className="ov-empty">transcript 为空</div>
                )}
                {selected.transcript?.map((l, i) => <TranscriptLine line={l} i={i} key={i} />)}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="tp-list sp-tasks-list">
          {rows.length === 0 && (
            <div className="ov-empty">
              暂无子任务/后台进程——agent 用 env_bg / delegate_task 时出现
            </div>
          )}
          {rows.map((r) => (
            <div className={`tp-item ${r.source}`} key={r.key} onClick={() => void selectTaskRow(r.key)}>
              <span className={`tp-status ${r.status === '运行中' || r.source === 'campaign' && r.campaignState === 'running' ? 'running' : ''}`}>{r.status}</span>
              <div className="tp-mid">
                <div className="tp-name">{r.name}</div>
                {r.detail && <div className="tp-detail">{r.detail}</div>}
                {r.dependsOn && r.dependsOn.length > 0 && (
                  <div className="tp-detail">依赖：{r.dependsOn.join('、')}</div>
                )}
                {r.conclusion && <div className="tp-conclusion">{r.conclusion}</div>}
                {r.acceptance && (
                  <div className="tp-conclusion">
                    验收：{r.acceptance.by ?? '—'}
                    {r.acceptance.note ? ` · ${r.acceptance.note}` : ''}
                  </div>
                )}
              </div>
              {/* 1.6.8 M2：战役行内动作——paused「续命」；盲跑/介入态「终止」
                  （二次确认模态）；终态只读。 */}
              {r.campaignId && campaignActionOf(r.campaignState as CampaignState) === 'resume' && (
                <button
                  className="btn small"
                  title="campaign/resume——预算耗尽暂停续命（重置墙钟起算）"
                  onClick={(e) => {
                    e.stopPropagation();
                    void resumeCampaign(r.campaignId!);
                  }}
                >
                  续命
                </button>
              )}
              {r.campaignId && campaignActionOf(r.campaignState as CampaignState) === 'stop' && (
                <button
                  className="btn small danger"
                  title="campaign/stop——人终止战役（二次确认）"
                  onClick={(e) => {
                    e.stopPropagation();
                    requestCampaignStop({ id: r.campaignId!, goal: r.name });
                  }}
                >
                  终止
                </button>
              )}
              {r.source === 'server' && r.serverTaskId && (
                <>
                  {r.status === 'todo' && (
                    <button
                      className="btn small primary"
                      title="task/run——派发任务（todo → running）"
                      onClick={(e) => { e.stopPropagation(); void taskRunOp(r.serverTaskId!); }}
                    >
                      派发
                    </button>
                  )}
                  {['blocked', 'stopped', 'done', 'archived'].includes(r.status) && (
                    <button
                      className="btn small"
                      title="task/rerun——重新派发（blocked/stopped/done/archived）"
                      onClick={(e) => { e.stopPropagation(); void taskRunOp(r.serverTaskId!, true); }}
                    >
                      重跑
                    </button>
                  )}
                  <button
                    className="btn small"
                    title="任务文档 / 属性 / 状态流转"
                    onClick={(e) => { e.stopPropagation(); setDocsTaskId(r.serverTaskId!); }}
                  >
                    文档
                  </button>
                  {!['archived', 'deleted'].includes(r.status) && (
                    <button
                      className="btn small"
                      title="task/archive——归档任务"
                      onClick={(e) => { e.stopPropagation(); void taskArchiveOp(r.serverTaskId!); }}
                    >
                      归档
                    </button>
                  )}
                  {r.status !== 'deleted' && (
                    deletingKey === r.key ? (
                      <span style={{ display: 'flex', gap: 4 }} onClick={(e) => e.stopPropagation()}>
                        <button
                          className="btn small danger"
                          onClick={() => {
                            void taskDeleteOp(r.serverTaskId!);
                            setDeletingKey(null);
                          }}
                        >
                          确认删除
                        </button>
                        <button className="btn small" onClick={() => setDeletingKey(null)}>取消</button>
                      </span>
                    ) : (
                      <button
                        className="btn small danger"
                        title="task/delete——软删除任务"
                        onClick={(e) => { e.stopPropagation(); setDeletingKey(r.key); }}
                      >
                        删除
                      </button>
                    )
                  )}
                </>
              )}
              {r.source === 'server' && r.status === 'verifying' && r.serverTaskId && (
                acceptingKey === r.key ? (
                  <span style={{ display: 'flex', gap: 4, alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
                    <input
                      className="f-input"
                      style={{ width: 110, padding: '2px 6px' }}
                      placeholder="验收备注（可选）"
                      value={acceptNote}
                      onChange={(e) => setAcceptNote(e.target.value)}
                      autoFocus
                    />
                    <button
                      className="btn small primary"
                      onClick={() => {
                        void acceptTask(r.serverTaskId!, acceptNote);
                        setAcceptingKey(null);
                        setAcceptNote('');
                      }}
                    >
                      确认
                    </button>
                    <button
                      className="btn small"
                      onClick={() => {
                        setAcceptingKey(null);
                        setAcceptNote('');
                      }}
                    >
                      取消
                    </button>
                  </span>
                ) : (
                  <button
                    className="btn small primary"
                    title="task/accept——verifying → done（记录验收人/备注/产物哈希）"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAcceptingKey(r.key);
                      setAcceptNote('');
                    }}
                  >
                    验收
                  </button>
                )
              )}
              {r.transcriptable && <span className="tp-caret">›</span>}
            </div>
          ))}
        </div>
      )}
      {createOpen && <TaskCreateModal onClose={() => setCreateOpen(false)} />}
      {docsTaskId && <TaskDocsModal taskId={docsTaskId} onClose={() => setDocsTaskId(null)} />}
    </div>
  );
}
