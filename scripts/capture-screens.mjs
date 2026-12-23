// Regenerates docs/screenshots/* for the README and the project site.
// Dev-only: boots the local preview harness (real hardened bundles, in-memory
// KV, no Cloudflare), drives headless Chrome over CDP and captures the
// wizard and the panel.   Run:  npm run screens
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(root, 'docs', 'screenshots');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const W = 1600, H = 1000, DSF = 2;
const PASSWORD = 'screenshot-pass';
const PORT = 8787, WPORT = 8788, CDP = 9333;

mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1) local panel + wizard
const dev = spawn(process.execPath, [path.join(root, 'scripts', 'local-dev.mjs')], {
  cwd: root,
  env: { ...process.env, PANEL_PORT: String(PORT), WIZARD_PORT: String(WPORT), PANEL_PASSWORD: PASSWORD },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let devOut = '';
dev.stdout.on('data', (d) => { devOut += d; });
dev.stderr.on('data', (d) => { devOut += d; });
for (let i = 0; i < 60 && !/panel path\s+\//.test(devOut); i++) await sleep(250);
const sp = (devOut.match(/panel path\s+\/([^\s]+)/) || [])[1];
if (!sp) { console.error(devOut); throw new Error('local-dev did not print a panel path'); }
console.log('panel path:', sp);

process.on('exit', () => { try { dev.kill(); } catch {} });

// 2) headless Chrome + CDP
const profile = path.join(process.env.TEMP || '/tmp', 'bve-shots-profile');
rmSync(profile, { recursive: true, force: true }); // fresh localStorage every run
let chrome;
process.on('exit', () => { try { chrome && chrome.kill(); } catch {} });
chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--disable-gpu',
  `--window-size=${W},${H}`, 'about:blank',
], { stdio: 'ignore' });
let ver;
for (let i = 0; i < 80; i++) {
  try { ver = await (await fetch(`http://127.0.0.1:${CDP}/json/version`)).json(); break; } catch { await sleep(250); }
}
if (!ver) throw new Error('Chrome did not open its debugging port');
const ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const waiting = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) { const { resolve, reject } = waiting.get(m.id); waiting.delete(m.id); m.error ? reject(new Error(m.error.message)) : resolve(m.result); }
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++seq;
  waiting.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.method === 'Runtime.exceptionThrown') console.log('PAGE EXCEPTION:', JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 400)); if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') console.log('PAGE ERROR:', String(m.params.entry.text).slice(0, 300)); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (method, params) => send(method, params, sessionId);
await S('Page.enable');
await S('Runtime.enable');
await S('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__errs=[];window.addEventListener(\'error\',function(e){window.__errs.push(String(e.message))});' });
await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DSF, mobile: false });
const go = async (url, wait = 1800) => {
  await S('Page.navigate', { url });
  await sleep(wait);
};
const evalJs = async (expression) => (await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const shot = async (name) => {
  await sleep(400);
  const { data } = await S('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64'));
  console.log('wrote docs/screenshots/' + name, Math.round(Buffer.from(data, 'base64').length / 1024) + ' KB');
};

// 3) wizard (fresh, first paint, dark default)
await go(`http://127.0.0.1:${WPORT}/`, 2500);
await shot('wizard.png');

// 4) panel login
await go(`http://127.0.0.1:${PORT}/${sp}/login`);
await shot('panel-login.png');

// 5) panel dashboard: submit the real login form
await evalJs(`(() => { document.querySelector('#lu').value = 'admin'; document.querySelector('#lp').value = ${JSON.stringify(PASSWORD)}; document.querySelector('#login-form').submit(); return true; })()`);
await sleep(2500);
const landed = await evalJs('location.href');
console.log('after login:', landed);
console.log('bar hidden:', await evalJs("document.getElementById('frBar') && document.getElementById('frBar').hidden"));
await shot('panel-firstrun.png');
// dismiss the first-run bar for the clean marketing shots (it is per-browser only)
await evalJs("(() => { const b = document.getElementById('frSkip'); if (b) b.click(); return !!b; })()");
await sleep(400);
await evalJs("(() => { const el = document.querySelector('[data-tab=\"subs\"]'); if (el) el.click(); return !!el; })()");
await sleep(500);
// the subscription links stay hidden until the button is pressed — press it
await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find((x) => /reveal links/i.test(x.textContent)); if (b) b.click(); return !!b; })()`);
await sleep(900);
await shot('panel-dashboard.png');
const clickTab = async (name) => {
  const ok = await evalJs(`(() => { const el = document.querySelector('[data-tab="' + ${JSON.stringify(name)} + '"]'); if (el) el.click(); return !!el; })()`);
  await sleep(900);
  return ok;
};
console.log('clean ip tab:', await clickTab('cleanip'));
await evalJs('window.scrollTo(0, 0); true');
await shot('panel-cleanip.png');
console.log('settings tab:', await clickTab('settings'));
await evalJs('window.scrollTo(0, 0); true');
await shot('panel-settings.png');
const h = await evalJs('document.documentElement.scrollHeight');
console.log('page height px:', h);

ws.close();
dev.kill();
chrome.kill();
console.log('done');
