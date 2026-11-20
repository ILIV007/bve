// bve hosted wizard — installer core (Workers runtime). Agent: Rick
//
// Plan Rev.5: the wizard is a hosted Worker (BPB's online-wizard model).
// A visitor pastes THEIR OWN Cloudflare API token into the wizard page;
// this code uses it — inside this single request only — to install the
// bve panel into the visitor's account:
//   verify token → create/find KV BVE_STORE → seed panel config →
//   upload the panel Worker (bundle embedded at build time) →
//   enable the workers.dev route → return panel link + one-time
//   admin password.
//
// Token discipline: the token lives only in this request's memory. It is
// sent ONLY to api.cloudflare.com, never stored (no KV, no logs, no
// response echo) and never sent anywhere else.
import { defaultConfig } from '../src/config.js';
import { hashPassword } from '../src/auth.js';
import { randomToken } from '../src/util.js';

export const API = 'https://api.cloudflare.com/client/v4';
export const PANEL_SCRIPT = 'bve';
export const KV_TITLE = 'BVE_STORE';

export async function cf(token, method, path, body, isForm = false) {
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

// Account-scoped tokens 401 on /user/tokens/verify by design; fall back
// to listing accounts, which proves the token works just as well.
export async function assertToken(token) {
  try {
    await cf(token, 'GET', '/user/tokens/verify');
  } catch {
    await cf(token, 'GET', '/accounts?per_page=1');
  }
}

export async function verifyToken(token) {
  await assertToken(token);
  const accounts = await cf(token, 'GET', '/accounts?per_page=50');
  return (accounts || []).map((a) => ({ id: a.id, name: a.name }));
}

// The panel bundle is embedded gzip+base64 (see scripts/build-wizard.mjs
// for why); decode it back to the Worker source. Runs only at install.
export async function decodePanelCode(b64) {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

// panelCodeB64 = the bundled panel Worker source, gzip+base64 (embedded
// at build time).
export async function install(token, accountId, opts, panelCodeB64, log) {
  const panelCode = await decodePanelCode(panelCodeB64);
  log('Verifying token…');
  await assertToken(token);

  log('Ensuring KV namespace BVE_STORE…');
  const namespaces = await cf(token, 'GET', `/accounts/${accountId}/storage/kv/namespaces?per_page=100`);
  let ns = (namespaces || []).find((n) => n.title === KV_TITLE);
  if (!ns) ns = await cf(token, 'POST', `/accounts/${accountId}/storage/kv/namespaces`, { title: KV_TITLE });
  const nsId = ns.id;

  log('Reading existing config (update mode keeps your credentials)…');
  // KV value reads return the raw value body (no {result} envelope), so
  // this must be a raw fetch — the generic cf() helper would lose it.
  let cfg = null;
  try {
    const res = await fetch(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const parsed = JSON.parse(await res.text());
      if (parsed && parsed.securePath) cfg = parsed;
    }
  } catch { cfg = null; }
  let adminPassword = null;
  if (!cfg) {
    cfg = defaultConfig();
    cfg.adminUser = (opts.adminUser || 'admin').trim() || 'admin';
    adminPassword = (opts.adminPassword || '').trim() || randomToken(14);
    const { salt, hash } = await hashPassword(adminPassword);
    cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
    log('Fresh install: generated panel credentials and protocol secrets.');
  } else {
    log('Existing install found — updating the Worker, keeping all settings.');
  }
  const putRes = await fetch(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
    method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(cfg),
  });
  if (!putRes.ok) throw new Error('KV config write failed: HTTP ' + putRes.status);

  const uploadScript = async () => {
    const metadata = {
      main_module: 'worker.js',
      compatibility_date: '2024-11-01',
      compatibility_flags: ['nodejs_compat'],
      bindings: [{ type: 'kv_namespace', name: 'BVE_STORE', namespace_id: nsId }],
    };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('worker.js', new Blob([panelCode], { type: 'application/javascript+module' }), 'worker.js');
    await cf(token, 'PUT', `/accounts/${accountId}/workers/scripts/${PANEL_SCRIPT}`, form, true);
  };
  const enableRoute = async () => {
    // NB: the per-script subdomain endpoint is POST-only (PUT → 10405).
    await cf(token, 'POST', `/accounts/${accountId}/workers/scripts/${PANEL_SCRIPT}/subdomain`, { enabled: true, previews_enabled: false });
  };

  log('Uploading Worker script “bve”…');
  await uploadScript();

  log('Enabling workers.dev subdomain route…');
  await enableRoute();
  const sub = await cf(token, 'GET', `/accounts/${accountId}/workers/subdomain`);
  const host = `${PANEL_SCRIPT}.${sub.subdomain}.workers.dev`;
  const panelUrl = `https://${host}/${cfg.securePath}/`;

  // Self-heal: on the Rev.5 host account, a script's FIRST upload twice
  // landed in a state where every route threw error 1101 (identical
  // bytes under a fresh script name served fine; delete + recreate
  // fixed it both times). Probe the panel login page (unauthenticated,
  // no token involved); on a 5xx, recreate the script once.
  const probe = async () => {
    try { const r = await fetch(panelUrl + 'login'); return r.status; } catch { return 0; }
  };
  let probeStatus = await probe();
  if (probeStatus >= 500 || probeStatus === 0) {
    log('Panel probe failed (HTTP ' + probeStatus + ') — recreating the Worker script once…');
    await cf(token, 'DELETE', `/accounts/${accountId}/workers/scripts/${PANEL_SCRIPT}`).catch(() => {});
    await uploadScript();
    await enableRoute();
    probeStatus = await probe();
    log('Panel probe after recreate: HTTP ' + probeStatus + '.');
  }
  log('Done.');
  return { panelUrl, adminUser: cfg.adminUser, adminPassword, updated: !adminPassword, probeStatus };
}
