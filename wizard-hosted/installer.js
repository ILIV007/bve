// bve hosted wizard — installer core (Workers runtime). Agent: Rick
//
// Plan Rev.5: the wizard is a hosted Worker (BPB's online-wizard model).
// A visitor pastes THEIR OWN Cloudflare API token into the wizard page;
// this code uses it — inside this single request only — to install the
// bve panel into the visitor's account, as a Worker OR as a Pages
// project (v1.3.0 — the same Worker-or-Pages choice BPB's wizard
// offers):
//   verify token → create/find KV BVE_STORE → seed panel config →
//   deploy the panel bundle → return panel link + one-time password.
//
// Worker mode: PUT the script, enable its workers.dev route.
// Pages mode: create/find the Pages project with the BVE_STORE KV
// binding in its production deployment config, then a Direct Upload
// deployment whose only file is the panel bundle as `_worker.js`
// (Pages advanced mode — the same shape BPB uses, see CHANGELOG
// v1.3.0 for the checkup notes).
//
// Token discipline (v1.4.0, wolf's explicit decision, superseding the
// v1.3 "never stored" stance): the visitor's token IS saved — into the
// panel's own config in the USER'S OWN KV in their own account — so
// in-panel manual + auto updates work without re-entering it. It is
// sent ONLY to api.cloudflare.com, never logged, never echoed back,
// and never sent anywhere else. The wizard page says this plainly.
import { defaultConfig } from '../src/config.js';
import { hashPassword } from '../src/auth.js';
import { randomToken } from '../src/util.js';

export const API = 'https://api.cloudflare.com/client/v4';
export const PANEL_SCRIPT = 'bve';
export const PAGES_PROJECT = 'bve';
export const KV_TITLE = 'BVE_STORE';
const COMPAT_DATE = '2024-11-01';
const COMPAT_FLAGS = ['nodejs_compat'];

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- shared preparation: KV + config (identical for both targets) ----

async function ensureKv(token, accountId, log) {
  log('Ensuring KV namespace BVE_STORE…');
  const namespaces = await cf(token, 'GET', `/accounts/${accountId}/storage/kv/namespaces?per_page=100`);
  let ns = (namespaces || []).find((n) => n.title === KV_TITLE);
  if (!ns) ns = await cf(token, 'POST', `/accounts/${accountId}/storage/kv/namespaces`, { title: KV_TITLE });
  return ns.id;
}

async function loadOrSeedConfig(token, accountId, nsId, opts, log, deploy) {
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
  let existed = false;
  if (!cfg) {
    cfg = defaultConfig();
    cfg.adminUser = (opts.adminUser || 'admin').trim() || 'admin';
    adminPassword = (opts.adminPassword || '').trim() || randomToken(14);
    const { salt, hash } = await hashPassword(adminPassword);
    cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
    log('Fresh install: generated panel credentials and protocol secrets.');
  } else if (!cfg.installCompleted) {
    existed = true;
    // v1.4.0 — lost-password fix (wolf's real install, 2026-11-21): a
    // config exists but the install never reached its success screen,
    // so the generated password was lost. Regenerate it and SHOW it.
    adminPassword = (opts.adminPassword || '').trim() || randomToken(14);
    const { salt, hash } = await hashPassword(adminPassword);
    cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
    log('Previous install never finished — regenerated the admin password; it will be shown on the success screen.');
  } else {
    existed = true;
    log('Existing install found — updating the code, keeping all settings.');
  }
  // v1.4.0 (B6, wolf's decision): save the visitor's token into the
  // panel's own config in the USER'S KV, so in-panel updates work
  // without re-entering it. Never logged or echoed.
  cfg.updateToken = token;
  // Record how this panel is deployed (v1.3.0): the panel's in-panel
  // updater re-uploads itself and needs target + account (and the
  // Pages project name) — refreshed on every wizard run.
  if (deploy) cfg.deploy = deploy;
  const putRes = await fetch(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
    method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(cfg),
  });
  if (!putRes.ok) throw new Error('KV config write failed: HTTP ' + putRes.status);
  return { cfg, adminPassword, existed };
}

async function putConfig(token, accountId, nsId, cfg) {
  const res = await fetch(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
    method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(cfg),
  });
  if (!res.ok) throw new Error('KV config write failed: HTTP ' + res.status);
}

// ---- Worker target ----

// v1.4.0 (B2): fresh accounts have no workers.dev subdomain — GET
// /workers/subdomain then errors ("You do not have a workers.dev
// subdomain") and the old installer died after seeding config. Now:
// try the GET; if there is no subdomain yet, claim one via PUT
// /workers/subdomain (Cloudflare's create-subdomain call) from
// candidates derived from the account name, then re-read it.
export function subdomainCandidates(accountName, accountId) {
  const base = String(accountName || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const out = [];
  if (base && base.length >= 3) out.push(base);
  if (base && base.length >= 3) out.push(`${base}-bve`);
  out.push(`bve-${String(accountId || 'x').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(-6) || 'panel'}`);
  out.push(`bve-${randomToken(4).toLowerCase()}`);
  return [...new Set(out)];
}

async function ensureSubdomain(token, accountId, accountName, log) {
  try {
    const sub = await cf(token, 'GET', `/accounts/${accountId}/workers/subdomain`);
    if (sub && sub.subdomain) return sub.subdomain;
  } catch (e) {
    log('No workers.dev subdomain on this account yet — claiming one…');
  }
  for (const name of subdomainCandidates(accountName, accountId)) {
    try {
      const created = await cf(token, 'PUT', `/accounts/${accountId}/workers/subdomain`, { subdomain: name });
      if (created && created.subdomain) {
        log(`workers.dev subdomain claimed: ${created.subdomain}.workers.dev`);
        return created.subdomain;
      }
    } catch (e) {
      log(`Subdomain “${name}” unavailable (${e.message}) — trying another…`);
    }
  }
  throw new Error('Could not claim a workers.dev subdomain for this account — create one in the Cloudflare dashboard (Workers & Pages → workers.dev) and re-run the wizard.');
}

async function deployWorker(token, accountId, nsId, cfg, panelCode, log, accountName) {
  const uploadScript = async () => {
    const metadata = {
      main_module: 'worker.js',
      compatibility_date: COMPAT_DATE,
      compatibility_flags: COMPAT_FLAGS,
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

  // Weekly cron for the panel's opt-in auto-update (v1.3.0). Failure is
  // not fatal: manual updates in the panel keep working without it.
  // v1.4.0 (B1): the body is a BARE ARRAY of {cron} — the old
  // {schedules:[...]} wrapper made Cloudflare answer "Could not parse
  // request body" and the cron was never set. Verify with a GET after.
  try {
    await cf(token, 'PUT', `/accounts/${accountId}/workers/scripts/${PANEL_SCRIPT}/schedules`, [{ cron: '17 4 * * 1' }]);
    const current = await cf(token, 'GET', `/accounts/${accountId}/workers/scripts/${PANEL_SCRIPT}/schedules`);
    const crons = (current && current.schedules ? current.schedules : current || []).map((s) => s.cron);
    if (crons.includes('17 4 * * 1')) log('Auto-update schedule set + verified (weekly, Mondays 04:17 UTC — off until enabled in the panel).');
    else log('Auto-update schedule sent but not confirmed on re-read — manual updates still work.');
  } catch (e) {
    log('Could not set the auto-update schedule (' + e.message + ') — manual updates still work.');
  }
  const subdomain = await ensureSubdomain(token, accountId, accountName, log);
  const host = `${PANEL_SCRIPT}.${subdomain}.workers.dev`;
  const panelUrl = `https://${host}/${cfg.securePath}/`;

  // Self-heal: on the Rev.5 host account, a script's FIRST upload twice
  // landed in a state where every route threw error 1101 (identical
  // bytes under a fresh script name served fine; delete + recreate
  // fixed it both times). Probe the panel login page (unauthenticated,
  // no token involved). v1.4.0 (B4): probe patiently first — a fresh
  // upload can 500 briefly while it propagates — retry 3× before
  // recreating, and re-probe with retries after the recreate too.
  const probe = async () => {
    try { const r = await fetch(panelUrl + 'login'); return r.status; } catch { return 0; }
  };
  const probePatiently = async (label) => {
    let status = 0;
    for (let attempt = 1; attempt <= 3; attempt++) {
      status = await probe();
      if (status === 200 || status === 302) return status;
      if (attempt < 3) {
        log(`${label} probe ${attempt}: HTTP ${status} — waiting a moment before retrying…`);
        await sleep(2000);
      }
    }
    return status;
  };
  let probeStatus = await probePatiently('Panel');
  if (probeStatus >= 500 || probeStatus === 0) {
    log('Panel probe failed (HTTP ' + probeStatus + ') after retries — recreating the Worker script once…');
    await cf(token, 'DELETE', `/accounts/${accountId}/workers/scripts/${PANEL_SCRIPT}`).catch(() => {});
    await uploadScript();
    await enableRoute();
    probeStatus = await probePatiently('Panel after recreate');
    log('Panel probe after recreate: HTTP ' + probeStatus + '.');
  }
  return { panelUrl, probeStatus };
}

// ---- Pages target ----
//
// Mirrors BPB's Pages mode (checkup in CHANGELOG v1.3.0): the panel
// script becomes the project's `_worker.js` in a Direct Upload
// deployment (advanced mode, empty manifest — no static assets), and
// the KV binding lives in the project's production deployment config,
// which is why later redeploys only need to upload `_worker.js` again.

function pagesBindingConfig(nsId) {
  return {
    kv_namespaces: { BVE_STORE: { namespace_id: nsId } },
    compatibility_date: COMPAT_DATE,
    compatibility_flags: COMPAT_FLAGS,
  };
}

async function findOrCreateProject(token, accountId, nsId, log) {
  const base = `/accounts/${accountId}/pages/projects`;
  try {
    const existing = await cf(token, 'GET', `${base}/${PAGES_PROJECT}`);
    if (existing && existing.name) {
      log(`Pages project “${existing.name}” found — refreshing its binding config…`);
      await cf(token, 'PATCH', `${base}/${existing.name}`, { deployment_configs: { production: pagesBindingConfig(nsId) } });
      return existing;
    }
  } catch { /* not there yet — create it below */ }
  const create = async (name) => cf(token, 'POST', base, {
    name, production_branch: 'main',
    deployment_configs: { production: pagesBindingConfig(nsId) },
  });
  try {
    const created = await create(PAGES_PROJECT);
    log(`Pages project “${created.name}” created with the BVE_STORE binding.`);
    return created;
  } catch (e) {
    // pages.dev subdomains are globally unique; if plain “bve” is taken
    // by someone else, fall back to a suffixed project name.
    const fallback = `${PAGES_PROJECT}-${randomToken(4).toLowerCase()}`;
    log(`Project name “${PAGES_PROJECT}” unavailable (${e.message}) — trying “${fallback}”…`);
    const created = await create(fallback);
    log(`Pages project “${created.name}” created with the BVE_STORE binding.`);
    return created;
  }
}

async function deployPages(token, accountId, nsId, cfg, panelCode, log) {
  const project = await findOrCreateProject(token, accountId, nsId, log);
  const projectName = project.name;
  const base = `/accounts/${accountId}/pages/projects/${projectName}`;

  const uploadDeployment = async () => {
    const form = new FormData();
    form.append('manifest', '{}');
    form.append('_worker.js', new Blob([panelCode], { type: 'application/javascript' }), '_worker.js');
    return cf(token, 'POST', `${base}/deployments`, form, true);
  };

  log(`Uploading Pages deployment (_worker.js, advanced mode)…`);
  await uploadDeployment();

  const fresh = await cf(token, 'GET', base);
  const subdomain = (fresh && fresh.subdomain) || `${projectName}.pages.dev`;
  const panelUrl = `https://${subdomain}/${cfg.securePath}/`;
  log(`Panel address: ${panelUrl}`);

  // Pages domains take a few seconds to register (BPB's FAQ calls this
  // out for its own Pages installs). Probe with patience; a 404 while
  // the domain propagates is expected, not a failure. Unauthenticated
  // probe — no token involved.
  const probe = async () => {
    try { const r = await fetch(panelUrl + 'login'); return r.status; } catch { return 0; }
  };
  let probeStatus = 0;
  for (let attempt = 1; attempt <= 6; attempt++) {
    probeStatus = await probe();
    if (probeStatus === 200 || probeStatus === 302) break;
    if (attempt < 6) {
      log(`Waiting for Pages to publish… (probe ${attempt}: HTTP ${probeStatus})`);
      await sleep(2500);
    }
  }
  if (probeStatus !== 200 && probeStatus !== 302) {
    log(`Panel still not answering (HTTP ${probeStatus}) — uploading the deployment once more…`);
    await uploadDeployment();
    await sleep(2500);
    probeStatus = await probe();
    log('Panel probe after re-upload: HTTP ' + probeStatus + '.');
  }
  return { panelUrl, probeStatus, project: projectName };
}

// panelCodeB64 = the bundled panel Worker source, gzip+base64 (embedded
// at build time). opts.target: 'worker' (default) | 'pages'.
export async function install(token, accountId, opts, panelCodeB64, log) {
  const target = opts && opts.target === 'pages' ? 'pages' : 'worker';
  const panelCode = await decodePanelCode(panelCodeB64);
  log('Verifying token…');
  await assertToken(token);
  log(target === 'pages' ? 'Install target: Cloudflare Pages.' : 'Install target: Cloudflare Worker.');
  const nsId = await ensureKv(token, accountId, log);
  const deploy = target === 'pages'
    ? { target, accountId, project: PAGES_PROJECT }
    : { target, accountId };
  const { cfg, adminPassword, existed } = await loadOrSeedConfig(token, accountId, nsId, opts || {}, log, deploy);
  const deployed = target === 'pages'
    ? await deployPages(token, accountId, nsId, cfg, panelCode, log)
    : await deployWorker(token, accountId, nsId, cfg, panelCode, log, opts && opts.accountName);
  if (target === 'pages') {
    log('Note: Pages has no cron triggers — auto-update stays manual in the panel (Update card).');
    // findOrCreateProject may have fallen back to a suffixed name;
    // keep the panel's recorded deploy target truthful.
    if (deployed.project && cfg.deploy.project !== deployed.project) {
      cfg.deploy.project = deployed.project;
    }
  }
  // v1.4.0 (B3): mark the install complete ONLY now, at the very end —
  // a config without this flag means a previous run died mid-install.
  if (!cfg.installCompleted) {
    cfg.installCompleted = true;
    await putConfig(token, accountId, nsId, cfg);
  }
  log('Done.');
  return { ...deployed, adminUser: cfg.adminUser, adminPassword, updated: existed, target };
}

// v1.4.0 (B3) — "reset panel password" action on the wizard success
// screen: regenerates the admin password in the panel's own KV and
// returns the new plaintext once, for update installs that lost it.
export async function resetAdminPassword(token, accountId, log = () => {}) {
  await assertToken(token);
  const namespaces = await cf(token, 'GET', `/accounts/${accountId}/storage/kv/namespaces?per_page=100`);
  const ns = (namespaces || []).find((n) => n.title === KV_TITLE);
  if (!ns) throw new Error('No BVE_STORE KV namespace on this account — run the install first.');
  let cfg = null;
  try {
    const res = await fetch(`${API}/accounts/${accountId}/storage/kv/namespaces/${ns.id}/values/config`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (res.ok) cfg = JSON.parse(await res.text());
  } catch { cfg = null; }
  if (!cfg || !cfg.securePath) throw new Error('No panel config found in BVE_STORE — run the install first.');
  const adminPassword = randomToken(14);
  const { salt, hash } = await hashPassword(adminPassword);
  cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
  await putConfig(token, accountId, ns.id, cfg);
  log('Admin password reset — the new password is shown once below.');
  return { adminUser: cfg.adminUser, adminPassword };
}
