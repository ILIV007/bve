#!/usr/bin/env node
// bve — panel auto-setup installer (offline zip edition).
//
// Usage:
//   node install.mjs --token <CLOUDFLARE_API_TOKEN> [--account <ACCOUNT_ID>]
//                    [--user admin] [--password <14+ chars>]
//                    [--update-base https://<wizard-host>/<release-path>]
//
// Env fallbacks: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID.
// This is the same install flow the hosted wizard runs: verify token →
// workers.dev subdomain → KV namespace → seed config → upload Worker →
// enable route → probe login. Resource names are opaque and derived from
// the account id (no project marker in the Cloudflare dashboard).
// The token is sent only to api.cloudflare.com, never logged, and stored
// only inside your own account's KV config so in-panel updates work.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API = 'https://api.cloudflare.com/client/v4';
const VERSION = JSON.parse(fs.readFileSync(path.join(HERE, 'config.template.json'), 'utf8')).version;
const COMPAT_DATE = '2024-11-01';
const COMPAT_FLAGS = ['nodejs_compat'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--manual') out.manual = true;
    else if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) throw new Error(`Missing value for ${a}`);
      out[k] = v; i++;
    } else throw new Error(`Unexpected argument: ${a}`);
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log(`bve panel auto-setup ${VERSION}

Usage:
  node install.mjs --token <CLOUDFLARE_API_TOKEN> [options]

Options:
  --token <t>          Cloudflare API token (or env CLOUDFLARE_API_TOKEN)
  --account <id>       Cloudflare account id (or env CLOUDFLARE_ACCOUNT_ID;
                       optional when the token sees exactly one account)
  --user <name>        Admin username (default "admin")
  --password <pw>      14+ character password (default: random, shown once)
  --update-base <url>  Wizard release base for in-panel updates
                       (e.g. https://your-wizard-host/<release-path>)
  --manual             No API calls, no token: print the config JSON and
                       dashboard steps for a hand-uploaded Worker
  --help               Show this help

Required token permissions: Workers Scripts:Edit, Workers KV Storage:Edit.`);
  process.exit(0);
}
const token = args.token || process.env.CLOUDFLARE_API_TOKEN || '';
if (!token && !args.manual) { console.error('Missing Cloudflare API token (use --token or CLOUDFLARE_API_TOKEN).'); process.exit(1); }

// ---- tiny utilities ----
function randomToken(bytes = 18) {
  // mirrors src/util.js randomToken(): base64, non-alphanumerics stripped
  return crypto.randomBytes(bytes).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, bytes + 6);
}
function uuidv4() {
  const b = crypto.randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function hashPassword(password) {
  // mirrors src/auth.js: "sha256:" + hex(sha256(salt_bytes || utf8(password)))
  const salt = crypto.randomBytes(16);
  const digest = crypto.createHash('sha256').update(salt).update(Buffer.from(String(password), 'utf8')).digest('hex');
  return { salt: salt.toString('hex'), hash: 'sha256:' + digest };
}
function resourceNames(accountId) {
  // mirrors wizard-hosted/installer.js resourceNames(): opaque, deterministic
  const digest = crypto.createHash('sha256').update('res/v1:' + String(accountId || '')).digest('hex');
  const tag = digest.slice(0, 12);
  return { script: tag, kvTitle: tag, kvBinding: 'K' + digest.slice(12, 22).toUpperCase() };
}

// ---- Cloudflare API ----
async function cf(method, p, body, isForm = false) {
  const res = await fetch(API + p, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(isForm ? {} : body ? { 'content-type': 'application/json' } : {}) },
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { success: false, errors: [{ message: text.slice(0, 300) }] }; }
  if (!res.ok || json.success === false) {
    const msg = (json.errors || []).map((e) => e.message).join('; ') || `HTTP ${res.status}`;
    const err = new Error(`Cloudflare API ${method} ${p.split('?')[0]}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return json.result;
}
async function assertToken() {
  try { await cf('GET', '/user/tokens/verify'); }
  catch { await cf('GET', '/accounts?per_page=1'); }
}
async function resolveAccount() {
  await assertToken();
  const accounts = (await cf('GET', '/accounts?per_page=50')) || [];
  const wanted = args.account || process.env.CLOUDFLARE_ACCOUNT_ID || '';
  if (wanted) {
    const hit = accounts.find((a) => a.id === wanted);
    if (accounts.length && !hit) throw new Error(`Account ${wanted} is not visible to this token. Visible: ${accounts.map((a) => `${a.id} (${a.name})`).join(', ')}`);
    return hit || { id: wanted, name: '' };
  }
  if (accounts.length === 1) return accounts[0];
  if (!accounts.length) throw new Error('This token cannot see any Cloudflare account.');
  throw new Error('Token sees multiple accounts — pass --account <id>. Choices:\n' + accounts.map((a) => `  ${a.id}  ${a.name}`).join('\n'));
}
async function ensureSubdomain(accountId, accountName, names) {
  try {
    const sub = await cf('GET', `/accounts/${accountId}/workers/subdomain`);
    if (sub && sub.subdomain) return sub.subdomain;
  } catch { console.log('No workers.dev subdomain yet — claiming one…'); }
  const base = String(accountName || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  const candidates = [];
  if (base.length >= 3) candidates.push(base, `${base}-${names.script.slice(0, 6)}`);
  candidates.push(names.script, `${names.script}-${randomToken(4).toLowerCase()}`);
  for (const name of [...new Set(candidates)]) {
    try {
      const created = await cf('PUT', `/accounts/${accountId}/workers/subdomain`, { subdomain: name });
      if (created && created.subdomain) { console.log(`workers.dev subdomain claimed: ${created.subdomain}.workers.dev`); return created.subdomain; }
    } catch (e) { console.log(`Subdomain "${name}" unavailable (${e.message}) — trying another…`); }
  }
  throw new Error('Could not claim a workers.dev subdomain. Create one in the dashboard (Workers & Pages → workers.dev) and re-run.');
}
async function ensureKv(accountId, names) {
  console.log('Ensuring the KV namespace…');
  let ns = null, legacy = null;
  for (let page = 1; ; page++) {
    const list = (await cf('GET', `/accounts/${accountId}/storage/kv/namespaces?per_page=100&page=${page}`)) || [];
    ns = list.find((n) => n.title === names.kvTitle);
    if (!ns) legacy = legacy || list.find((n) => n.title === 'BVE_STORE') || null;
    if (ns || list.length < 100) break;
  }
  ns = ns || legacy;
  if (!ns) ns = await cf('POST', `/accounts/${accountId}/storage/kv/namespaces`, { title: names.kvTitle });
  return ns.id;
}
async function kvGetConfig(accountId, nsId) {
  let res;
  try {
    res = await fetch(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, { headers: { authorization: `Bearer ${token}` } });
  } catch (e) {
    throw new Error('Could not read the existing config from KV — refusing to overwrite it. ' + (e && e.message ? e.message : e));
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Could not read the existing config from KV (HTTP ${res.status}) — refusing to overwrite it.`);
  let parsed;
  try { parsed = JSON.parse(await res.text()); } catch { throw new Error('The stored config is not valid JSON — refusing to overwrite it.'); }
  if (!parsed || !parsed.securePath) throw new Error('The stored config is corrupt (no securePath) — refusing to overwrite it.');
  return parsed;
}
async function kvPutConfig(accountId, nsId, cfg) {
  // KV values API requires text/plain for this body shape (application/json
  // answers 404 "namespace not found").
  const res = await fetch(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'text/plain; charset=utf-8' },
    body: JSON.stringify(cfg),
  });
  if (!res.ok) throw new Error(`KV config write failed: HTTP ${res.status}`);
}

function seedConfig(accountId, names, deploy) {
  const tpl = JSON.parse(fs.readFileSync(path.join(HERE, 'config.template.json'), 'utf8'));
  let password = (args.password || '').trim() || randomToken(14);
  if (password.length < 14) throw new Error('Password must be at least 14 characters.');
  const { salt, hash } = hashPassword(password);
  Object.assign(tpl, {
    version: VERSION,
    securePath: randomToken(16),
    routeSalt: randomToken(6),
    routeMap: { vless: randomToken(4), trojan: randomToken(4), ss: randomToken(4), xhttp: randomToken(4), grpc: randomToken(4) },
    subToken: randomToken(12),
    panelName: randomToken(5).toLowerCase(),
    jwtSecret: randomToken(36),
    adminUser: (args.user || 'admin').trim() || 'admin',
    adminPassSalt: salt,
    adminPassHash: hash,
    uuid: uuidv4(),
    trojanPassword: randomToken(20),
    ssPassword: randomToken(20),
    updateToken: token,
    updateBase: args['update-base'] || '',
    deploy,
    installCompleted: true,
    createdAt: new Date().toISOString(),
  });
  return { cfg: tpl, password, regenerated: true };
}

async function uploadScript(accountId, names, nsId, code) {
  const metadata = {
    main_module: 'worker.js',
    compatibility_date: COMPAT_DATE,
    compatibility_flags: COMPAT_FLAGS,
    bindings: [{ type: 'kv_namespace', name: names.kvBinding, namespace_id: nsId }],
  };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
  await cf('PUT', `/accounts/${accountId}/workers/scripts/${names.script}`, form, true);
}

function manualConfig() {
  // no-token path: seed exactly what seedConfig() would, with deploy/update
  // fields left empty so the owner fills them in the dashboard (or later).
  const tpl = JSON.parse(fs.readFileSync(path.join(HERE, 'config.template.json'), 'utf8'));
  const password = (args.password || '').trim() || randomToken(14);
  if (password.length < 14) throw new Error('Password must be at least 14 characters.');
  const { salt, hash } = hashPassword(password);
  Object.assign(tpl, {
    version: VERSION,
    securePath: randomToken(16),
    routeSalt: randomToken(6),
    routeMap: { vless: randomToken(4), trojan: randomToken(4), ss: randomToken(4), xhttp: randomToken(4), grpc: randomToken(4) },
    subToken: randomToken(12),
    panelName: randomToken(5).toLowerCase(),
    jwtSecret: randomToken(36),
    adminUser: (args.user || 'admin').trim() || 'admin',
    adminPassSalt: salt,
    adminPassHash: hash,
    uuid: uuidv4(),
    trojanPassword: randomToken(20),
    ssPassword: randomToken(20),
    deploy: null,
    updateToken: '',
    updateBase: '',
    installCompleted: true,
    createdAt: new Date().toISOString(),
  });
  return { cfg: tpl, password };
}

if (args.manual) {
  const { cfg, password } = manualConfig();
  console.log(`bve panel manual setup ${VERSION}

No API calls were made. Follow these steps in the Cloudflare dashboard:

  1. Storage & Databases -> KV -> Create a namespace (any name).
  2. Inside that namespace: Add entry — Key: config
     Value: the JSON below (copy it exactly, one object).
  3. Workers & Pages -> Create -> Create Worker (any name) -> Deploy,
     then Edit code: replace everything with the contents of worker.js
     from this zip. In Settings -> Bindings add a KV namespace binding
     named  BVE_STORE  pointing at the namespace from step 1, and in
     Settings -> Runtime set compatibility date 2024-11-01 and add the
     nodejs_compat flag.
  4. Open https://<worker-name>.<your-subdomain>.workers.dev/<securePath>/
     and sign in with the username and password below.

  Sign-in URL path : /${cfg.securePath}/
  Admin username   : ${cfg.adminUser}
  Admin password   : ${args.password ? '(the one you passed with --password)' : password}

----- config JSON (KV key: config) -----
${JSON.stringify(cfg, null, 2)}
----- end config -----`);
  process.exit(0);
}

async function main() {
  console.log(`bve panel auto-setup ${VERSION}`);
  const account = await resolveAccount();
  const accountId = account.id;
  const names = resourceNames(accountId);
  console.log(`Account: ${account.name || accountId}`);
  const subdomain = await ensureSubdomain(accountId, account.name, names);
  const nsId = await ensureKv(accountId, names);
  const deploy = { target: 'worker', accountId, script: names.script, kvBinding: names.kvBinding };

  console.log('Reading existing config (update mode keeps your credentials)…');
  const stored = await kvGetConfig(accountId, nsId);
  let cfg, password = null, regenerated = false;
  if (!stored) {
    ({ cfg, password, regenerated } = seedConfig(accountId, names, deploy));
    console.log('Fresh install: generated panel credentials and protocol secrets.');
  } else if (!stored.installCompleted) {
    cfg = stored;
    password = (args.password || '').trim() || randomToken(14);
    if (password.length < 14) throw new Error('Password must be at least 14 characters.');
    const { salt, hash } = hashPassword(password);
    cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
    cfg.adminUser = (args.user || cfg.adminUser || 'admin').trim() || 'admin';
    cfg.jwtSecret = randomToken(36);
    cfg.updateToken = token;
    cfg.updateBase = args['update-base'] || cfg.updateBase || '';
    cfg.deploy = deploy;
    cfg.installCompleted = true;
    regenerated = true;
    console.log('Previous install never finished — regenerated the admin password.');
  } else {
    cfg = stored;
    cfg.updateToken = token;
    if (args['update-base']) cfg.updateBase = args['update-base'];
    cfg.deploy = deploy;
    if (args.password) {
      const pw = args.password.trim();
      if (pw.length < 14) throw new Error('Password must be at least 14 characters.');
      const { salt, hash } = hashPassword(pw);
      cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
      cfg.jwtSecret = randomToken(36);
      password = pw; regenerated = true;
      console.log('Existing install — password rotated as requested.');
    } else {
      console.log('Existing install found — updating the code, keeping all settings and credentials.');
    }
  }
  console.log('Writing config to KV…');
  await kvPutConfig(accountId, nsId, cfg);

  const raw = fs.readFileSync(path.join(HERE, 'worker.js'), 'utf8');
  const code = raw.replaceAll('BVE_STORE', names.kvBinding);
  const host = `${names.script}.${subdomain}.workers.dev`;
  const panelUrl = `https://${host}/${cfg.securePath}/`;

  console.log('Uploading the Worker script…');
  await uploadScript(accountId, names, nsId, code);
  console.log('Enabling workers.dev route…');
  await cf('POST', `/accounts/${accountId}/workers/scripts/${names.script}/subdomain`, { enabled: true, previews_enabled: false });

  const probe = async () => {
    try {
      const r = await fetch(panelUrl + 'login', { signal: AbortSignal.timeout(10000) });
      const body = await r.text().catch(() => '');
      return { status: r.status, body: body.slice(0, 400) };
    } catch { return { status: 0, body: '' }; }
  };
  const probePatiently = async (label) => {
    const waits = [0, 3000, 6000, 10000, 15000, 20000, 25000];
    let last = { status: 0, body: '' };
    for (let i = 0; i < waits.length; i++) {
      if (waits[i]) {
        console.log(`${label} probe ${i}: HTTP ${last.status} — KV may still be propagating, waiting…`);
        await sleep(waits[i]);
      }
      last = await probe();
      if (last.status === 200 || last.status === 302) return last;
      if (/1101/.test(last.body) && i >= 3) return last;
    }
    return last;
  };
  let result = await probePatiently('Panel');
  if (result.status === 0 || /1101/.test(result.body)) {
    console.log(`Panel probe failed (HTTP ${result.status}) — recreating the Worker script once…`);
    await cf('DELETE', `/accounts/${accountId}/workers/scripts/${names.script}`).catch(() => {});
    await uploadScript(accountId, names, nsId, code);
    await cf('POST', `/accounts/${accountId}/workers/scripts/${names.script}/subdomain`, { enabled: true, previews_enabled: false });
    result = await probePatiently('Panel after recreate');
  }
  if (result.status !== 200 && result.status !== 302) {
    throw new Error(`Panel did not answer after install (last probe HTTP ${result.status}). The code and config are in place; KV can take up to a minute to propagate — open the panel URL in a moment, or re-run this installer.`);
  }
  if (cfg.autoUpdate === true) {
    try {
      await cf('PUT', `/accounts/${accountId}/workers/scripts/${names.script}/schedules`, [{ cron: '17 4 * * 1' }]);
      console.log('Auto-update schedule set (weekly, Mondays 04:17 UTC).');
    } catch (e) { console.log('Could not set auto-update schedule (' + e.message + ') — manual updates still work.'); }
  } else {
    console.log('Auto-update is off (default), so no cron schedule was installed.');
  }

  console.log('');
  console.log('================================================================');
  console.log('  bve panel installed');
  console.log('================================================================');
  console.log('  Panel URL : ' + panelUrl);
  console.log('  Username  : ' + cfg.adminUser);
  if (regenerated && password) console.log('  Password  : ' + password + '   (shown once — save it now)');
  else console.log('  Password  : (unchanged — existing credential kept)');
  console.log('  Secure path: ' + cfg.securePath);
  console.log('  Version   : ' + VERSION);
  console.log('');
  console.log('  Subscriptions live inside the panel (reveal button). Sub links:');
  console.log('  ' + panelUrl + 'sub/plain?t=' + cfg.subToken);
  console.log('  ' + panelUrl + 'sub/enhanced?t=' + cfg.subToken);
  console.log('  ' + panelUrl + 'rescue?t=' + cfg.subToken);
  console.log('  Update base: ' + (cfg.updateBase || '(not configured — set later in panel Settings)'));
  console.log('================================================================');
}
main().catch((e) => { console.error('\nInstall failed: ' + (e && e.message ? e.message : e)); process.exit(1); });
