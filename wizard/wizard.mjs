// bve wizard — BPB-style local installer. Agent: Rick
//
// Run:  npm run wizard   →   open http://127.0.0.1:8790
// Flow: paste a Cloudflare API token → verify → pick the account → install.
// The wizard creates the KV namespace, seeds the panel config, bundles the
// Worker and uploads it — all into that ONE account. The token is held in
// memory only, talks only to api.cloudflare.com, and is never written to
// disk, never stored in the panel, never sent anywhere else.
//
// Token permissions needed: Account · Workers Scripts: Edit,
// Account · Workers KV Storage: Edit, Account · Account Settings: Read,
// User · User Details: Read (email/verify).
import { createServer } from 'node:http';
import { defaultConfig } from '../src/config.js';
import { hashPassword } from '../src/auth.js';

const API = 'https://api.cloudflare.com/client/v4';
const PORT = 8790;

async function cf(token, method, path, body, isForm = false) {
  const res = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(isForm ? {} : body ? { 'content-type': 'application/json' } : {}) },
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { success: false, errors: [{ message: text.slice(0, 300) }] }; }
  if (!res.ok || json.success === false) {
    const msg = (json.errors || []).map((e) => e.message).join('; ') || `HTTP ${res.status}`;
    throw new Error(`Cloudflare API ${method} ${path.split('?')[0]}: ${msg}`);
  }
  return json.result;
}

async function verifyToken(token) {
  await cf(token, 'GET', '/user/tokens/verify');
  const accounts = await cf(token, 'GET', '/accounts?per_page=50');
  return accounts.map((a) => ({ id: a.id, name: a.name }));
}

async function install(token, accountId, opts, log) {
  log('Verifying token…');
  await cf(token, 'GET', '/user/tokens/verify');

  log('Ensuring KV namespace BVE_STORE…');
  const namespaces = await cf(token, 'GET', `/accounts/${accountId}/storage/kv/namespaces?per_page=100`);
  let ns = (namespaces || []).find((n) => n.title === 'BVE_STORE');
  if (!ns) ns = await cf(token, 'POST', `/accounts/${accountId}/storage/kv/namespaces`, { title: 'BVE_STORE' });
  const nsId = ns.id;

  log('Reading existing config (update mode keeps your credentials)…');
  let cfg = null;
  try {
    const raw = await cf(token, 'GET', `/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`);
    if (raw && raw.securePath) cfg = raw;
  } catch { cfg = null; }
  let adminPassword = null;
  if (!cfg) {
    cfg = defaultConfig();
    cfg.adminUser = (opts.adminUser || 'admin').trim() || 'admin';
    adminPassword = opts.adminPassword || '';
    if (!adminPassword) {
      const { randomToken } = await import('../src/util.js');
      adminPassword = randomToken(14);
    }
    const { salt, hash } = await hashPassword(adminPassword);
    cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
    log('Fresh install: generated panel credentials and protocol secrets.');
  } else {
    log('Existing install found — updating the Worker, keeping all settings.');
  }
  // KV value write needs a raw body; do it with a direct fetch.
  const putRes = await fetch(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
    method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(cfg),
  });
  if (!putRes.ok) throw new Error('KV config write failed: HTTP ' + putRes.status);

  log('Bundling Worker…');
  const { build } = await import('esbuild');
  await build({
    entryPoints: [new URL('../src/index.js', import.meta.url).pathname],
    bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
    external: ['cloudflare:sockets'], write: false,
  }).then(async (result) => {
    const code = result.outputFiles[0].text;
    log('Uploading Worker script “bve”…');
    const metadata = {
      main_module: 'worker.js',
      compatibility_date: '2024-11-01',
      compatibility_flags: ['nodejs_compat'],
      bindings: [{ type: 'kv_namespace', name: 'BVE_STORE', namespace_id: nsId }],
    };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
    await cf(token, 'PUT', `/accounts/${accountId}/workers/scripts/bve`, form, true);
  });

  log('Enabling workers.dev subdomain route…');
  await cf(token, 'PUT', `/accounts/${accountId}/workers/scripts/bve/subdomain`, { enabled: true, previews_enabled: false });
  const sub = await cf(token, 'GET', `/accounts/${accountId}/workers/subdomain`);
  const host = `bve.${sub.subdomain}.workers.dev`;
  const panelUrl = `https://${host}/${cfg.securePath}/`;
  log('Done.');
  return { panelUrl, adminUser: cfg.adminUser, adminPassword, updated: !adminPassword };
}

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>bve — install wizard</title><style>
body{font-family:system-ui,sans-serif;background:#0b1220;color:#e6edf7;margin:0}.wrap{max-width:640px;margin:6vh auto;padding:0 16px}
.logo{font-size:30px;font-weight:800}.logo span{color:#3b82f6}
.card{background:#111a2e;border:1px solid #22304d;border-radius:14px;padding:18px;margin:14px 0}
input,select{width:100%;background:#0d1526;border:1px solid #22304d;color:#e6edf7;border-radius:9px;padding:10px;font-size:14px;box-sizing:border-box}
button{background:#3b82f6;color:#fff;border:0;border-radius:9px;padding:11px 18px;font-size:15px;cursor:pointer}button:disabled{opacity:.5}
label{font-size:13px;color:#8fa3bf;display:block;margin:12px 0 5px}pre{background:#0d1526;border-radius:9px;padding:12px;white-space:pre-wrap;font-size:13px;min-height:60px}
.mut{color:#8fa3bf;font-size:13px}.ok{color:#22c55e}code{background:#0d1526;padding:2px 6px;border-radius:6px}
</style></head><body><div class="wrap">
<div class="logo">bve<span>.</span> wizard</div>
<p class="mut">Installs the bve personal panel into <b>one</b> Cloudflare account. Your token is used only against the Cloudflare API from this local page — it is never stored.</p>
<div class="card">
<label>Cloudflare API token (Workers Scripts: Edit · Workers KV Storage: Edit · Account Settings: Read)</label>
<input id="token" type="password" placeholder="cfat_… or v1 token" autocomplete="off">
<label>Account</label><select id="account"><option value="">— verify the token first —</option></select>
<div style="margin:12px 0"><button id="verifyBtn">Verify token</button></div>
<label>Admin username (fresh install)</label><input id="adminUser" value="admin">
<label>Admin password (fresh install — leave empty to auto-generate)</label><input id="adminPassword" type="text" autocomplete="off">
<div style="margin:14px 0"><button id="installBtn" disabled>Install / Update bve</button></div>
<pre id="log">Waiting…</pre>
<div id="result"></div>
</div>
<p class="mut">Re-running the wizard on an installed account updates the Worker and keeps every setting and credential.</p>
</div><script>
const $ = (id) => document.getElementById(id);
async function post(path, body) { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
$('verifyBtn').onclick = async () => {
  $('log').textContent = 'Verifying…';
  const r = await post('/api/verify', { token: $('token').value.trim() });
  if (!r.ok) { $('log').textContent = 'Error: ' + r.error; return; }
  $('account').innerHTML = r.accounts.map((a) => '<option value="' + a.id + '">' + a.name + '</option>').join('');
  $('log').textContent = 'Token OK — ' + r.accounts.length + ' account(s) found.';
  $('installBtn').disabled = false;
};
$('installBtn').onclick = async () => {
  $('installBtn').disabled = true; $('log').textContent = 'Installing…';
  const r = await post('/api/install', { token: $('token').value.trim(), accountId: $('account').value, adminUser: $('adminUser').value, adminPassword: $('adminPassword').value });
  if (!r.ok) { $('log').textContent = 'Error: ' + r.error; $('installBtn').disabled = false; return; }
  $('log').textContent = r.log.join('\\n');
  $('result').innerHTML = '<p class="ok">Installed.</p><p>Panel: <a style="color:#3b82f6" href="' + r.panelUrl + '" target="_blank">' + r.panelUrl + '</a></p>' +
    (r.adminPassword ? '<p>Admin user: <code>' + r.adminUser + '</code> · password: <code>' + r.adminPassword + '</code><br><span class="mut">Save this password now — it is shown only once. You can change it inside the panel.</span></p>' : '<p class="mut">Update complete — credentials unchanged.</p>');
};
</script></body></html>`;

const server = createServer(async (req, res) => {
  const send = (code, obj, type = 'application/json') => { res.writeHead(code, { 'content-type': type }); res.end(typeof obj === 'string' ? obj : JSON.stringify(obj)); };
  if (req.url === '/' && req.method === 'GET') return send(200, PAGE, 'text/html; charset=utf-8');
  if (req.method !== 'POST') return send(404, { ok: false, error: 'not found' });
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', async () => {
    try {
      const data = JSON.parse(body || '{}');
      if (req.url === '/api/verify') {
        if (!data.token) throw new Error('token required');
        const accounts = await verifyToken(data.token);
        return send(200, { ok: true, accounts });
      }
      if (req.url === '/api/install') {
        if (!data.token || !data.accountId) throw new Error('token and account required');
        const logs = [];
        const result = await install(data.token, data.accountId, data, (m) => logs.push(m));
        return send(200, { ok: true, log: logs, ...result });
      }
      return send(404, { ok: false, error: 'not found' });
    } catch (e) {
      return send(200, { ok: false, error: String(e.message || e) });
    }
  });
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`bve wizard → http://127.0.0.1:${PORT}  (local only; token never leaves this machine except to api.cloudflare.com)`);
});
