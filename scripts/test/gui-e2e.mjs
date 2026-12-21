#!/usr/bin/env node
/**
 * 固化版 GUI 自动化端到端测试（Headless Chrome + CDP）。
 *
 * 前提：已构建 GUI（npm run build:gui）。脚本自起隔离 sidecar + Vite preview，
 * 用临时 Chrome profile 驱动真实页面；不触碰 ~/.zhishi 真实数据。
 *
 * 用法：npm run test:gui-e2e
 * 环境变量：CHROME_PATH（默认探测常见 Chrome/Edge 安装路径）
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
import { spawnSync } from 'node:child_process';
function killTree(child) {
  if (!child?.pid) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGKILL');
  } catch { /* ignore */ }
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? null;
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolvePort(port));
    });
  });
}

async function waitHttp(url, timeoutMs = 30000) {
  const start = Date.now();
  for (;;) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      /* retry */
    }
    if (Date.now() - start > timeoutMs) throw new Error(`waitHttp timeout: ${url}`);
    await sleep(150);
  }
}

async function main() {
  const chromePath = findChrome();
  if (!chromePath) {
    console.log('SKIP gui-e2e: no Chrome/Edge found (set CHROME_PATH)');
    return 0;
  }
  const dist = join(root, 'src/gui/dist/index.html');
  if (!existsSync(dist)) {
    throw new Error('src/gui/dist missing — run `npm run build:gui` first');
  }

  const tempRoot = mkdtempSync(join(tmpdir(), 'zhishi-gui-e2e-'));
  const dataDir = join(tempRoot, 'data');
  const agentDir = join(tempRoot, 'agent');
  const profileDir = join(tempRoot, 'chrome');
  const pngPath = join(tempRoot, 'dot.png');
  mkdirSync(profileDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(agentDir, { recursive: true });
  writeFileSync(pngPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zb1sAAAAASUVORK5CYII=', 'base64'));
  const sidecarPort = await freePort();
  const previewPort = await freePort();
  const debugPort = await freePort();

  const sidecar = spawn(process.execPath, ['--import', 'tsx/esm', 'src/server/index.ts', '--port', String(sidecarPort), '--agent-dir', agentDir], {
    cwd: root,
    env: { ...process.env, ZHISHI_DATA_DIR: dataDir },
    stdio: 'ignore',
  });
  const preview = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'], {
    cwd: join(root, 'src/gui'),
    stdio: 'ignore',
  });
  let chrome = null;
  let ws = null;
  try {
    await waitHttp(`http://127.0.0.1:${sidecarPort}/health`, 60000);
    await waitHttp(`http://127.0.0.1:${previewPort}/`, 30000);

    chrome = spawn(chromePath, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${profileDir}`, `--remote-debugging-port=${debugPort}`,
      '--remote-allow-origins=*', '--window-size=1440,900',
      `http://127.0.0.1:${previewPort}/?port=${sidecarPort}`,
    ], { stdio: 'ignore' });

    let target = null;
    for (let i = 0; i < 120; i += 1) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
        target = list.find((t) => t.type === 'page' && t.url.includes(String(previewPort)));
        if (target?.webSocketDebuggerUrl) break;
      } catch {
        /* retry */
      }
      await sleep(200);
    }
    if (!target?.webSocketDebuggerUrl) throw new Error('CDP target not found');

    const WebSocket = (await import('ws')).default;
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.on('open', res);
      ws.on('error', rej);
    });
    let seq = 0;
    const pending = new Map();
    const pageErrors = [];
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) p.reject(new Error(m.error.message));
        else p.resolve(m.result);
        return;
      }
      if (m.method === 'Runtime.exceptionThrown') {
        const text = m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text ?? '';
        if (!/AbortError/.test(text)) pageErrors.push(text);
      }
    });
    const send = (method, params = {}) =>
      new Promise((resolveSend, reject) => {
        const id = ++seq;
        pending.set(id, { resolve: resolveSend, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'eval failed');
      return r.result?.value;
    };
    const waitFor = async (desc, expr, timeoutMs = 15000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        try {
          if (await evalJs(expr)) return true;
        } catch {
          /* retry */
        }
        await sleep(250);
      }
      let body = '';
      try {
        body = await evalJs("document.body ? document.body.innerText.slice(0,500) : ''");
      } catch {
        /* ignore */
      }
      throw new Error(`waitFor timeout: ${desc} | ${body}`);
    };
    const clickText = (sel, text) =>
      evalJs(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => (e.innerText || '').includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`);
    const closeModal = async () => {
      await evalJs(`(() => { const b = document.querySelector('.modal-backdrop.open .m-close'); if (b) b.click(); return !!b; })()`);
      await sleep(200);
    };
    const check = (name, ok) => {
      if (!ok) throw new Error(`CHECK failed: ${name}`);
      console.log(`CHECK ${name}`);
    };

    await send('Runtime.enable');
    await send('DOM.enable');
    await waitFor('app', `(() => { const t = document.body.innerText || ''; return t.includes('选择工作环境') || !!document.querySelector('.input-area textarea'); })()`);
    await sleep(2600); // 等首轮 SSE chat:init + 环境刷新
    for (let i = 0; i < 12; i += 1) {
      if (!(await evalJs(`(document.body.innerText || '').includes('选择工作环境')`))) break;
      await evalJs(`(() => { const row = [...document.querySelectorAll('.eb-item')].find((e) => (e.innerText || '').includes('本机')); if (row) row.click(); return !!row; })()`);
      await sleep(700);
    }
    await waitFor('chat compositor', `(() => { const ta = document.querySelector('.input-area textarea'); return !!ta && !ta.disabled; })()`);

    const doc = await send('DOM.getDocument');
    const inputNode = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '.input-area input[type=file]' });
    check('image_input_exists', !!inputNode.nodeId);
    await send('DOM.setFileInputFiles', { nodeId: inputNode.nodeId, files: [pngPath] });
    const tabsBefore = await evalJs(`document.querySelectorAll('.session-tab').length`);
    await evalJs(`(() => { const b = document.querySelector('.session-tab-new'); if (b) b.click(); return !!b; })()`);
    await waitFor('session new tab', `(() => { const n = document.querySelectorAll('.session-tab').length; const active = document.querySelector('.session-tab.active'); return n > ${tabsBefore} && !!active; })()`);
    check('session_tab_new', true);
    await waitFor('chat ready after tab', `(() => { const ta = document.querySelector('.input-area textarea'); return !!ta && !ta.disabled; })()`);
    await waitFor('image chip', `(() => { const c = document.querySelector('.chip-image'); return !!c && (c.innerText || '').includes('dot.png'); })()`);
    check('image_attachment_chip', true);
    await clickText('.input-tools button', '权限：');
    await waitFor('permission fullAgency', `(document.body.innerText || '').includes('权限：fullAgency')`);
    check('permission_toggle', true);
    await clickText('.input-tools button', '权限：');
    await evalJs(`(() => { const x = document.querySelector('.chip-image .x'); if (x) x.click(); return !!x; })()`);

    await evalJs(`(() => { const el = document.querySelector('.mode-badge'); if (el) el.click(); return !!el; })()`);
    await waitFor('settings', `!!document.querySelector('.settings-page')`);
    for (const tab of ['模型', '工作区配置', '系统', '研究记录', '专家知识', '治理']) {
      const ok = await clickText('.set-nav-item', tab);
      await sleep(500);
      if (tab === '模型') {
        await waitFor('model tab', `(() => { const t = document.body.innerText || ''; return t.includes('刷新目录') && t.includes('自定义供应商'); })()`);
        await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find((e) => (e.innerText || '').includes('+ 添加')); if (b) b.click(); return !!b; })()`);
        await waitFor('custom provider serial toggle', `(document.body.innerText || '').includes('串行工具调用')`);
        await closeModal();
      } else if (tab === '工作区配置') {
        await waitFor('workspace config tab', `(() => { const t = (document.body.innerText || '').toLowerCase(); return t.includes('工作区默认配置') && t.includes('agent/list'); })()`);
        await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find((e) => (e.innerText || '').includes('新建配置')); if (b) b.click(); return !!b; })()`);
        await waitFor('workspace config create modal', `(document.body.innerText || '').includes('agent/add')`);
        await closeModal();
      } else if (tab === '系统') {
        await waitFor('system tab', `(document.body.innerText || '').includes('系统状态') && (document.body.innerText || '').includes('通用配置')`);
      } else if (tab === '研究记录') {
        await waitFor('research extras', `(document.body.innerText || '').includes('蒸馏与研究自检') && (document.body.innerText || '').includes('手工记录研究事件')`);
      } else if (tab === '治理') {
        await waitFor('governance extras', `(document.body.innerText || '').includes('线路对账') && (document.body.innerText || '').includes('记录信任迁移')`);
      }
      check(`settings_tab_${tab}`, ok);
    }
    check('no_page_exceptions', pageErrors.length === 0);
    console.log('GUI_E2E_PASS');
    return 0;
  } finally {
    try { ws?.close(); } catch { /* ignore */ }
    killTree(chrome); killTree(preview); killTree(sidecar);
    await sleep(600);
    try { rmSync(tempRoot, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main()
  .then((code) => process.exit(code ?? 0))
  .catch((err) => {
    console.error('GUI_E2E_FAIL:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
