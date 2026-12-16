import { useCallback, useEffect, useState } from 'react';
import type React from 'react';

import * as api from '../client/api';
import type { EnvEntry, EnvironmentEnginesReport, Recipe } from '../client/api';
import { getGuiClient, useGuiStore } from '../store/useGuiStore';

/** 环境字段编辑（environment/set）：ssh/vm 条件字段编辑，blank = 清除该字段。 */
export function EnvEditModal({ entry, onClose }: { entry: EnvEntry; onClose: () => void }): React.JSX.Element {
  const showToast = useGuiStore((s) => s.showToast);
  const refreshSidebar = useGuiStore((s) => s.refreshSidebar);
  const [user, setUser] = useState(entry.user ?? '');
  const [host, setHost] = useState(entry.host ?? '');
  const [address, setAddress] = useState(entry.address ?? '');
  const [port, setPort] = useState(entry.port !== undefined ? String(entry.port) : '');
  const [keyPath, setKeyPath] = useState(entry.keyPath ?? '');
  const [passwordRef, setPasswordRef] = useState(entry.passwordRef ?? '');
  const [osFamily, setOsFamily] = useState<'' | 'linux' | 'windows'>(entry.osFamily ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const isSsh = entry.kind === 'ssh';
  const isVm = entry.kind === 'vm';
  const editable = isSsh || isVm;

  const save = async () => {
    const c = getGuiClient();
    if (!c) return;
    if (port.trim() && (!/^\d+$/.test(port.trim()) || Number(port.trim()) < 1 || Number(port.trim()) > 65535)) {
      setErr('端口需为 1-65535');
      return;
    }
    setBusy(true);
    setErr('');
    const v = (s: string): string | null => (s.trim() ? s.trim() : null);
    const payload: api.EnvironmentSetInput = { id: entry.id };
    if (isSsh) {
      payload.host = v(host);
      payload.port = port.trim() ? Number(port.trim()) : null;
    }
    if (isVm) payload.address = v(address);
    payload.user = v(user);
    payload.keyPath = v(keyPath);
    payload.passwordRef = v(passwordRef);
    payload.osFamily = osFamily || null;
    try {
      const res = await api.environmentSet(c, payload);
      if (!res.success) {
        setErr(res.error ?? '保存失败');
        return;
      }
      showToast(`✓ 环境 ${entry.id} 字段已更新`);
      await refreshSidebar();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div className="modal" style={{ width: 'min(560px, 92vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="m-head">
          <span className="m-title">编辑环境 · <b className="m-env-name">{entry.id}</b></span>
          <span className="m-sub">environment/set（留空将清除该字段）</span>
          <button className="m-close" onClick={onClose}>✕</button>
        </div>
        <div className="m-body">
          {!editable && (
            <div className="m-note">
              {entry.kind === 'local'
                ? '本机内置环境字段固定，不可编辑。'
                : 'Docker 环境字段由镜像/配方管理；如需改显示名用「重命名」，换环境用「重建/重置」。'}
            </div>
          )}
          {isSsh && (
            <>
              <div className="f-label">host</div>
              <input className="f-input" value={host} onChange={(e) => setHost(e.target.value)} placeholder="主机 IP / 域名" />
              <div className="f-label">port</div>
              <input className="f-input" value={port} onChange={(e) => setPort(e.target.value)} placeholder="22" />
            </>
          )}
          {isVm && (
            <>
              <div className="f-label">address</div>
              <input className="f-input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="guest 地址" />
            </>
          )}
          {editable && (
            <>
              <div className="f-label">user</div>
              <input className="f-input" value={user} onChange={(e) => setUser(e.target.value)} />
              <div className="f-label">keyPath</div>
              <input className="f-input" value={keyPath} onChange={(e) => setKeyPath(e.target.value)} placeholder="私钥路径（清空 = 删除）" />
              <div className="f-label">passwordRef</div>
              <input className="f-input" value={passwordRef} onChange={(e) => setPasswordRef(e.target.value)} placeholder="env:VAR（密码引用，不落盘）" />
              <div className="f-label">osFamily</div>
              <select className="f-input" value={osFamily} onChange={(e) => setOsFamily(e.target.value as '' | 'linux' | 'windows')}>
                <option value="">（默认 / linux）</option>
                <option value="linux">linux</option>
                <option value="windows">windows</option>
              </select>
            </>
          )}
          {err && <div className="m-error">✗ {err}</div>}
          <div className="m-actions">
            <button className="btn" onClick={onClose}>取消</button>
            <button className="btn primary" disabled={!editable || busy} onClick={() => void save()}>
              {busy ? '保存中…' : '保存'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 环境工具：引擎探测/安装、VM 模板构建、镜像管理、环境文件上传/回收到本机。 */
export function EnvironmentToolsModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const showToast = useGuiStore((s) => s.showToast);
  const refreshSidebar = useGuiStore((s) => s.refreshSidebar);
  const recipes = useGuiStore((s) => s.recipes);
  const images = useGuiStore((s) => s.discoveredImages);
  const currentEnvKey = useGuiStore((s) => s.currentEnvKey);

  const [report, setReport] = useState<EnvironmentEnginesReport | null>(null);
  const [engineBusy, setEngineBusy] = useState(false);
  const [installBusy, setInstallBusy] = useState<string | null>(null);

  const vmRecipes = recipes.filter((r: Recipe) => r.base === 'vm');
  const [buildRecipe, setBuildRecipe] = useState('');
  const [isoPath, setIsoPath] = useState('');
  const [diskGb, setDiskGb] = useState('40');
  const [memMb, setMemMb] = useState('4096');
  const [cpus, setCpus] = useState('4');
  const [buildBusy, setBuildBusy] = useState(false);

  const [removingImage, setRemovingImage] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState<string | null>(null);

  const [envId, setEnvId] = useState(currentEnvKey && currentEnvKey !== 'host' ? currentEnvKey : '');
  const [envPath, setEnvPath] = useState('/tmp/upload.bin');
  const [transferBusy, setTransferBusy] = useState(false);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [transferMsg, setTransferMsg] = useState('');

  const loadEngines = useCallback(async (forceFresh: boolean) => {
    const c = getGuiClient();
    if (!c) return;
    setEngineBusy(true);
    try {
      const res = await api.environmentEngines(c, forceFresh);
      if (!res.success) {
        showToast(`引擎探测失败：${res.error ?? '未知错误'}`);
        return;
      }
      setReport(res.data ?? null);
    } finally {
      setEngineBusy(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadEngines(false);
  }, [loadEngines]);

  useEffect(() => {
    if (!buildRecipe && vmRecipes.length > 0) setBuildRecipe(vmRecipes[0]!.id);
  }, [buildRecipe, vmRecipes]);

  const install = async (kind: api.EngineInstallKind) => {
    const c = getGuiClient();
    if (!c) return;
    setInstallBusy(kind);
    try {
      const res = await api.environmentInstall(c, kind);
      if (!res.success) {
        showToast(`安装失败：${res.error ?? '未知错误'}`);
        return;
      }
      showToast(res.data?.message ?? `✓ ${kind} 安装完成`);
      await loadEngines(true);
    } finally {
      setInstallBusy(null);
    }
  };

  const buildTemplate = async () => {
    const c = getGuiClient();
    if (!c) return;
    if (!buildRecipe) {
      showToast('先选择 VM 配方');
      return;
    }
    setBuildBusy(true);
    try {
      const res = await api.environmentBuild(c, {
        recipe: buildRecipe,
        ...(isoPath.trim() ? { isoPath: isoPath.trim() } : {}),
        diskGb: Number(diskGb) || undefined,
        memMb: Number(memMb) || undefined,
        cpus: Number(cpus) || undefined,
      });
      if (!res.success) {
        showToast(`构建 VM 模板失败：${res.error ?? '未知错误'}`);
        return;
      }
      showToast(`✓ VM 模板已构建${res.data?.address ? `（address ${res.data.address}）` : ''}`);
    } finally {
      setBuildBusy(false);
    }
  };

  const removeImage = async (id: string) => {
    const c = getGuiClient();
    if (!c) return;
    setImageBusy(id);
    try {
      const res = await api.environmentImageRemove(c, id);
      if (!res.success) {
        showToast(`移除镜像失败：${res.error ?? '未知错误'}`);
        return;
      }
      showToast(`✓ 已移除镜像 ${id}`);
      setRemovingImage(null);
      await refreshSidebar();
    } finally {
      setImageBusy(null);
    }
  };

  const uploadLocalFile = async () => {
    const c = getGuiClient();
    if (!c) return;
    if (!envId.trim()) {
      showToast('填写目标 envId');
      return;
    }
    if (!envPath.trim()) {
      showToast('填写环境内目标路径 envPath');
      return;
    }
    if (!pickedFile) {
      showToast('先选择本地文件');
      return;
    }
    setTransferBusy(true);
    setTransferMsg('');
    try {
      const q = new URLSearchParams({
        envId: envId.trim(),
        envPath: envPath.trim(),
        name: pickedFile.name,
      });
      const res = await fetch(`${c.base.replace(/\/+$/, '')}/api/files/upload?${q.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          ...(c.authToken ? { Authorization: `Bearer ${c.authToken}` } : {}),
        },
        body: pickedFile,
      });
      const j = (await res.json().catch(() => null)) as
        | { success?: boolean; error?: string; data?: { refId?: string; sha256?: string; bytes?: number } }
        | null;
      if (!res.ok || !j?.success) {
        const msg = `上传失败：${j?.error ?? `HTTP ${res.status}`}`;
        setTransferMsg(msg);
        showToast(msg);
        return;
      }
      const msg = `✓ 已上传 ${pickedFile.name}（${j.data?.bytes ?? pickedFile.size} 字节，sha256 ${String(j.data?.sha256 ?? '').slice(0, 12)}…）`;
      setTransferMsg(msg);
      showToast(msg);
    } catch (err) {
      const msg = `上传失败：${err instanceof Error ? err.message : String(err)}`;
      setTransferMsg(msg);
      showToast(msg);
    } finally {
      setTransferBusy(false);
    }
  };

  const downloadEnvFile = async () => {
    const c = getGuiClient();
    if (!c) return;
    if (!envId.trim() || !envPath.trim()) {
      showToast('填写 envId 与 envPath');
      return;
    }
    setTransferBusy(true);
    setTransferMsg('');
    try {
      const ex = await api.environmentExtractFile(c, { id: envId.trim(), envPath: envPath.trim() });
      if (!ex.success || !ex.data?.refId) {
        const msg = `回收失败：${ex.error ?? '无 refId'}`;
        setTransferMsg(msg);
        showToast(msg);
        return;
      }
      const refRes = await fetch(`${c.base.replace(/\/+$/, '')}/refs/${encodeURIComponent(ex.data.refId)}`, {
        headers: c.authToken ? { Authorization: `Bearer ${c.authToken}` } : {},
      });
      if (!refRes.ok) {
        const msg = `下载失败：HTTP ${refRes.status}`;
        setTransferMsg(msg);
        showToast(msg);
        return;
      }
      const blob = await refRes.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = ex.data.name || envPath.trim().split(/[\\/]/).pop() || 'download.bin';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      const msg = `✓ 已回收到本机（${blob.size} 字节，ref ${ex.data.refId}）`;
      setTransferMsg(msg);
      showToast(msg);
    } catch (err) {
      const msg = `回收失败：${err instanceof Error ? err.message : String(err)}`;
      setTransferMsg(msg);
      showToast(msg);
    } finally {
      setTransferBusy(false);
    }
  };

  const installButtons: Array<{ kind: api.EngineInstallKind; label: string }> = [
    { kind: 'docker', label: '安装 Docker Engine' },
    { kind: 'hyperv', label: '启用 Hyper-V' },
    { kind: 'msvc-build-tools', label: '安装 MSVC Build Tools' },
    { kind: 'windows-sdk', label: '安装 Windows SDK' },
    { kind: 'windbg', label: '安装 WinDbg' },
  ];

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div className="modal" style={{ width: 'min(760px, 95vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="m-head">
          <span className="m-title">环境工具链</span>
          <span className="m-sub">engines · install · build · image-remove · files/upload · extract-file</span>
          <button className="m-close" onClick={onClose}>✕</button>
        </div>
        <div className="m-body" style={{ maxHeight: '76vh', overflowY: 'auto' }}>
          <div className="sg-title" style={{ marginTop: 0 }}>
            引擎探测（environment/engines）
            <button className="btn small" style={{ marginLeft: 8 }} disabled={engineBusy} onClick={() => void loadEngines(true)}>
              {engineBusy ? '探测中…' : '重新探测'}
            </button>
          </div>
          {report ? (
            <div>
              {report.engines.map((e) => (
                <div className="set-row" key={e.kind} style={{ padding: '4px 0' }}>
                  <div>
                    <div className="sr-label">{e.available ? '✓' : '✗'} {e.kind}{e.version ? ` · ${e.version}` : ''}</div>
                    <div className="sr-desc">{e.detail ?? e.guidance ?? ''}</div>
                  </div>
                </div>
              ))}
              <div className="sr-desc">
                容器引擎 {report.hasContainerEngine ? '可用' : '不可用'} · 虚拟机引擎 {report.hasHypervisor ? '可用' : '不可用'} · SSH {report.hasSsh ? '可用' : '不可用'}
              </div>
            </div>
          ) : (
            <div className="sr-desc">{engineBusy ? '探测中…' : '暂无探测结果'}</div>
          )}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {installButtons.map((b) => (
              <button key={b.kind} className="btn small" disabled={installBusy !== null} onClick={() => void install(b.kind)}>
                {installBusy === b.kind ? '安装中…' : b.label}
              </button>
            ))}
          </div>

          <div className="sg-title" style={{ marginTop: 14 }}>构建 VM 模板（environment/build）</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select className="f-input" style={{ width: 170 }} value={buildRecipe} onChange={(e) => setBuildRecipe(e.target.value)}>
              <option value="">（选择 VM 配方）</option>
              {vmRecipes.map((r) => <option value={r.id} key={r.id}>{r.id} · {r.name}</option>)}
            </select>
            <input className="f-input" style={{ flex: 1, minWidth: 180 }} placeholder="ISO 路径（可选，默认自动下载）" value={isoPath} onChange={(e) => setIsoPath(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            <input className="f-input" style={{ width: 110 }} placeholder="磁盘 GB" value={diskGb} onChange={(e) => setDiskGb(e.target.value)} />
            <input className="f-input" style={{ width: 110 }} placeholder="内存 MB" value={memMb} onChange={(e) => setMemMb(e.target.value)} />
            <input className="f-input" style={{ width: 80 }} placeholder="CPU" value={cpus} onChange={(e) => setCpus(e.target.value)} />
            <button className="btn small primary" disabled={buildBusy || !buildRecipe} onClick={() => void buildTemplate()}>
              {buildBusy ? '构建中（可能数分钟）…' : '构建 VM 模板'}
            </button>
          </div>

          <div className="sg-title" style={{ marginTop: 14 }}>镜像管理（environment/image-remove）</div>
          {images.length === 0 && <div className="sr-desc">未发现 zhishi-env-* 镜像</div>}
          {images.map((img) => (
            <div className="set-row" key={img.id} style={{ padding: '4px 0' }}>
              <div>
                <div className="sr-label">{img.id}</div>
                <div className="sr-desc">配方 {img.recipeId ?? '—'}</div>
              </div>
              <div className="sr-control">
                {removingImage === img.id ? (
                  <>
                    <button className="btn small danger" disabled={imageBusy === img.id} onClick={() => void removeImage(img.id)}>
                      {imageBusy === img.id ? '移除中…' : '确认移除'}
                    </button>
                    <button className="btn small" onClick={() => setRemovingImage(null)}>取消</button>
                  </>
                ) : (
                  <button className="btn small danger" onClick={() => setRemovingImage(img.id)}>移除镜像</button>
                )}
              </div>
            </div>
          ))}

          <div className="sg-title" style={{ marginTop: 14 }}>环境文件传输（/api/files/upload · environment/extract-file）</div>
          <div className="m-note">用于团队大脑远程模式：把本机文件上传进环境，或把环境内文件回收到本机。envId 留空需填写。</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="f-input" style={{ width: 150 }} placeholder="envId（如 pwn）" value={envId} onChange={(e) => setEnvId(e.target.value)} />
            <input className="f-input" style={{ flex: 1 }} placeholder="环境内路径（如 /tmp/upload.bin）" value={envPath} onChange={(e) => setEnvPath(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
            <input type="file" onChange={(e) => setPickedFile(e.target.files?.[0] ?? null)} />
            <button className="btn small primary" disabled={transferBusy || !pickedFile} onClick={() => void uploadLocalFile()}>
              {transferBusy ? '传输中…' : '上传到环境'}
            </button>
            <button className="btn small" disabled={transferBusy} onClick={() => void downloadEnvFile()}>
              回收到本机
            </button>
          </div>
          {transferMsg && <div className="sr-desc" style={{ wordBreak: 'break-all' }}>{transferMsg}</div>}

          <div className="m-actions">
            <button className="btn" onClick={onClose}>关闭</button>
          </div>
        </div>
      </div>
    </div>
  );
}
