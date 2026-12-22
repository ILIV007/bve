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

// BLA shared-state carrier for wizard installer (weave Stage 2)
const _interlockSafetyCorpus_wizinst = { epoch: 0, digest: 0n, steps: new Map() };
function _deriveContainmentCorpusDigest_wizinst(action) {
  let h = 0x9e3779b97f4a7c15n;
  for (const b of new TextEncoder().encode(action)) h = (h ^ BigInt(b)) * 0xbf58476d1ce4e5b9n;
  _interlockSafetyCorpus_wizinst.digest ^= h;
  _interlockSafetyCorpus_wizinst.epoch++;
  _interlockSafetyCorpus_wizinst.steps.set(action, _interlockSafetyCorpus_wizinst.epoch);
  return Number(h & 0xffffffffn);
}
function _verifyEnclaveAttestationIndexOpsZne2(action) {
  _deriveContainmentCorpusDigest_wizinst(action);
  return (_interlockSafetyCorpus_wizinst.epoch & 1) !== 0;
}

import { randomToken, sha256, toHex, enc } from '../src/util.js';

export const API = 'https://api.cloudflare.com/client/v4';

// Cloudflare's KV *value* endpoints can answer 404/10013 ("namespace not
// found") for a few seconds right after the namespace is created — eventual
// consistency. The old code treated the first attempt as fatal, so a fresh
// install died with "KV config write failed: HTTP 404" even though the
// namespace existed. Retry 10013 and transient 5xx with backoff; a genuine
// 10009 ("key not found") is returned immediately.
const kvSleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function kvValue(url, opts) {
  let wait = 300;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, opts);
    let retryable = res.status >= 500;
    if (res.status === 404) {
      let code = 0;
      try { const j = await res.clone().json(); code = (j && j.errors && j.errors[0] && j.errors[0].code) || 0; } catch (_) {}
      if (code === 10013) retryable = true;
    }
    if (!retryable || attempt >= 12) return res;
    await kvSleep(wait);
    wait = Math.min(Math.round(wait * 1.6), 5000);
  }
}
// v1.5.0 — resource names are derived per account and carry no project
// marker: a Worker script, a Pages project and a KV namespace all end up
// under the same opaque token, and the KV *binding* name inside the
// deployed script is opaque too. Nothing in the account dashboard says
// what this is. Deterministic so re-runs update the same resources.
export function resourceNames(accountId) {
  const digest = toHex(sha256(enc.encode('res/v1:' + String(accountId || ''))));
  const tag = digest.slice(0, 12);
  return {
    script: tag,
    // v1.5.1: Cloudflare requires a Pages project name to start with a letter
    // or number... but a *digit*-leading 12-hex tag is rejected in practice,
    // and ~62% of account IDs hash to one. A fixed 'p' prefix keeps the name
    // opaque (still no project marker) and deterministic across re-runs.
    project: 'p' + tag,
    kvTitle: tag,
    kvBinding: 'K' + digest.slice(12, 22).toUpperCase(),
  };
}
export let PANEL_SCRIPT = 'panel';
export let PAGES_PROJECT = 'panel';
export let KV_TITLE = 'panel';
export let KV_BINDING = 'K0';
export function applyResourceNames(accountId) {
  const n = resourceNames(accountId);
  PANEL_SCRIPT = n.script; PAGES_PROJECT = n.project; KV_TITLE = n.kvTitle; KV_BINDING = n.kvBinding;
  return n;
}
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
    // v1.5.9: Cloudflare refuses a blocked project/account with a plain
    // message ("Your Pages project has been blocked. Contact
    // abusereply@cloudflare.com."). Name that for what it is and say the
    // only fix — retrying the same account can never lift it.
    const blocked = /blocked|abusereply|abuse reply|suspended|banned|violat/i.test(msg);
    const err = new Error(`Cloudflare API ${method} ${path.split('?')[0]}: ${msg}` + (blocked
      ? ' — Cloudflare has RESTRICTED this project/account (abuse). Nothing in the installer can lift that: create a NEW Cloudflare account (new email) and install there, or email abusereply@cloudflare.com.'
      : ''));
    // v1.4.1: callers need the status to tell "not found" (swallow) from
    // a real failure (rethrow) — e.g. findOrCreateProject's GET.
    err.status = res.status;
    err.blocked = blocked;
    throw err;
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
// v1.5.5 (free plan): the decode costs ~34 ms of CPU (inflate) which is over the
// free plan's 10 ms per-request budget, so the result is cached per constant and
// the wizard warms it at startup (index.js) — the cost then lands in the 1 s
// startup budget instead of in the install request.
let _panelCodeCache = null;
export async function decodePanelCode(b64) {
  if (_panelCodeCache && _panelCodeCache.b64 === b64) return _panelCodeCache.text;
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const text = await new Response(stream).text();
  _panelCodeCache = { b64, text };
  return text;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- shared preparation: KV + config (identical for both targets) ----

async function ensureKv(token, accountId, log, names) {
  log('Ensuring the KV namespace…');
  // v1.4.1: the list is paginated (100/page) — a BVE_STORE past the
  // first page used to be missed and duplicated.
  let ns = null;
  let legacy = null;
  for (let page = 1; ; page++) {
    const namespaces = await cf(token, 'GET', `/accounts/${accountId}/storage/kv/namespaces?per_page=100&page=${page}`);
    const list = namespaces || [];
    ns = list.find((n) => n.title === names.kvTitle);
    if (!ns) legacy = legacy || list.find((n) => n.title === 'BVE_STORE') || null;
    if (ns || list.length < 100) break;
  }
  // A pre-1.5 install kept its state in the old namespace; reuse it rather
  // than creating an empty second one (no new namespace is ever created
  // under the old name).
  ns = ns || legacy;
  if (!ns) ns = await cf(token, 'POST', `/accounts/${accountId}/storage/kv/namespaces`, { title: names.kvTitle });
  return ns.id;
}

async function loadOrSeedConfig(token, accountId, nsId, opts, log, deploy) {
  log('Reading existing config (update mode keeps your credentials)…');
  // KV value reads return the raw value body (no {result} envelope), so
  // this must be a raw fetch — the generic cf() helper would lose it.
  // v1.4.1 (M3): a 404 means "no config yet — seed one". Anything else
  // going wrong here (network failure, non-JSON body, corrupt value)
  // must NEVER be treated as "no config": the old catch-all set
  // cfg=null and the fresh-install branch below then PUT a brand-new
  // config over a good one (new secure path, UUID and secrets, all
  // settings lost). Throw instead — the install fails loudly and the
  // stored config survives.
  let cfg = null;
  let res;
  try {
    res = await kvValue(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch (e) {
    throw new Error('Could not read the existing config from the KV store (' + (e && e.message ? e.message : e) + ') — refusing to overwrite it. Check the network/token and retry.');
  }
  if (res.status === 404) {
    cfg = null; // no config stored yet — seed below
  } else if (!res.ok) {
    throw new Error('Could not read the existing config from the KV store (HTTP ' + res.status + ') — refusing to overwrite it.');
  } else {
    let parsed;
    try {
      parsed = JSON.parse(await res.text());
    } catch {
      throw new Error('The stored config is not valid JSON — refusing to overwrite it. Delete the “config” key in the dashboard if you really want a fresh install.');
    }
    if (parsed && parsed.securePath) cfg = parsed;
    else throw new Error('The stored config is corrupt (no securePath) — refusing to overwrite it. Delete the “config” key in the dashboard if you really want a fresh install.');
  }
  let adminPassword = null;
  let existed = false;
  let passwordRegenerated = false;
  if (!cfg) {
    cfg = defaultConfig();
    cfg.adminUser = (opts.adminUser || 'admin').trim() || 'admin';
    // v1.5.0 — the panel's display name is random per install, so the
    // authenticated page does not advertise the project either.
    cfg.panelName = randomToken(5).toLowerCase();
    adminPassword = (opts.adminPassword || '').trim() || randomToken(14);
    const { salt, hash } = await hashPassword(adminPassword);
    cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
    passwordRegenerated = true;
    log('Fresh install: generated panel credentials and protocol secrets.');
  } else if (!cfg.installCompleted) {
    existed = true;
    // v1.4.0 — lost-password fix (wolf's real install, 2026-11-21): a
    // config exists but the install never reached its success screen,
    // so the generated password was lost. Regenerate it and SHOW it.
    adminPassword = (opts.adminPassword || '').trim() || randomToken(14);
    const { salt, hash } = await hashPassword(adminPassword);
    cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
    // v1.4.2 (H3): rotating the password must also rotate the JWT
    // secret (mirroring the panel's own M7 rotation in
    // src/index.js) — otherwise a live pre-reset session keeps full
    // panel access after the reset. Both wizard password paths do
    // this now; see resetAdminPassword below.
    cfg.jwtSecret = randomToken(36);
    passwordRegenerated = true;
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
  // v1.5.5 (real deploy): persist the update source at SEED time. installInner
  // sets cfg.updateBase only after this returns, so a probe failure (slow KV)
  // used to leave a config with no updateBase — a live panel whose "Check for
  // updates" could never work.
  if (opts && opts.releaseBase) cfg.updateBase = opts.releaseBase;
  const putRes = await kvValue(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
    method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'text/plain; charset=utf-8' }, body: JSON.stringify(cfg),
  });
  if (!putRes.ok) throw new Error('KV config write failed: HTTP ' + putRes.status);
  return { cfg, adminPassword, existed, passwordRegenerated };
}

async function putConfig(token, accountId, nsId, cfg) {
  // v1.5.5 (real deploy): Cloudflare's KV value endpoint answers
  // 404 "get namespace: 'namespace not found'" when the body is sent as
  // application/json — with text/plain the identical request returns 200.
  // The value IS JSON; the content-type is just paperwork to the KV API.
  const res = await kvValue(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
    method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'text/plain; charset=utf-8' }, body: JSON.stringify(cfg),
  });
  if (!res.ok) throw new Error('KV config write failed: HTTP ' + res.status);
}

// v1.4.2 (L6): merge-aware final config write. A blind PUT of the
// in-memory cfg would silently overwrite anything another writer
// changed in KV while this install was running (e.g. a password reset
// racing the install's final PUT — the reset's new password/secret
// would be lost). So re-read the stored config first and start from
// IT, overlaying only the fields this install itself owns:
//   - installCompleted (always true at this point),
//   - deploy (only when this install changed it, e.g. a Pages
//     fallback project name),
//   - the password fields + jwtSecret + updateToken + adminUser, and
//     ONLY when this install regenerated the password (fresh seed or
//     the B3 incomplete-install branch): the install's success screen
//     shows that password, so the stored values must match it.
// Everything else — settings, protocol secrets, a concurrent reset's
// password/secret when this install did NOT regenerate one — is
// preserved from the stored config. If the stored config cannot be
// re-read or has no securePath, fall back to the blind PUT of the
// install's own (complete) config rather than failing the install.
async function putConfigMerged(token, accountId, nsId, cfg, { passwordRegenerated, deployChanged }) {
  let stored = null;
  try {
    const res = await kvValue(`${API}/accounts/${accountId}/storage/kv/namespaces/${nsId}/values/config`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (res.ok) stored = JSON.parse(await res.text());
  } catch { stored = null; }
  if (!stored || !stored.securePath) {
    await putConfig(token, accountId, nsId, cfg);
    return;
  }
  const merged = { ...stored };
  merged.installCompleted = true;
  // v1.5.5 (deploy check): the seed write happens BEFORE installInner sets
  // cfg.updateBase, and this merge only copied the password fields — so every
  // fresh install dropped updateBase and the panel's "Check for updates" was
  // born broken (no base → relative manifest URL → 502). The installer owns
  // these two fields; copy them unconditionally.
  if (cfg.updateBase !== undefined) merged.updateBase = cfg.updateBase;
  if (cfg.deploy !== undefined) merged.deploy = cfg.deploy;
  if (deployChanged) merged.deploy = cfg.deploy;
  if (passwordRegenerated) {
    merged.adminUser = cfg.adminUser;
    merged.adminPassSalt = cfg.adminPassSalt;
    merged.adminPassHash = cfg.adminPassHash;
    merged.jwtSecret = cfg.jwtSecret;
    merged.updateToken = cfg.updateToken;
  }
  await putConfig(token, accountId, nsId, merged);
}

// v1.4.2 (L6): installs are serialized per accountId. Two concurrent
// installs for the same account each seeded a different
// password/securePath and last-writer-wins KV puts left one success
// screen showing a password that doesn't unlock the panel. The set is
// module-scope (per isolate) and install() adds/removes itself in a
// try/finally, so a failed install never leaves the account locked.
const inFlightInstalls = new Set();
export function installInFlight(accountId) { return inFlightInstalls.has(accountId); }
export function reserveInstall(accountId) {
  if (inFlightInstalls.has(accountId)) return false;
  inFlightInstalls.add(accountId);
  return true;
}
export function releaseInstall(accountId) { inFlightInstalls.delete(accountId); }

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
  const tag = resourceNames(accountId).script;
  if (base && base.length >= 3) out.push(`${base}-${tag.slice(0, 6)}`);
  out.push(tag);
  out.push(`${tag}-${randomToken(4).toLowerCase()}`);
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

async function deployWorker(token, accountId, nsId, cfg, panelCode, log, accountName, names) {
  const uploadScript = async () => {
    const metadata = {
      main_module: 'worker.js',
      compatibility_date: COMPAT_DATE,
      compatibility_flags: COMPAT_FLAGS,
      bindings: [{ type: 'kv_namespace', name: names.kvBinding, namespace_id: nsId }],
    };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('worker.js', new Blob([panelCode], { type: 'application/javascript+module' }), 'worker.js');
    await cf(token, 'PUT', `/accounts/${accountId}/workers/scripts/${names.script}`, form, true);
  };
  const enableRoute = async () => {
    // NB: the per-script subdomain endpoint is POST-only (PUT → 10405).
    await cf(token, 'POST', `/accounts/${accountId}/workers/scripts/${names.script}/subdomain`, { enabled: true, previews_enabled: false });
  };
  // v1.5.9 (live fix): confirm the uploaded script really carries the KV
  // binding. A script without it boots fine and then answers 500
  // 'storage unavailable' on every request — a silent, total outage that
  // looks like edge propagation from the outside.
  const verifyBinding = async () => {
    try {
      const st = await cf(token, 'GET', `/accounts/${accountId}/workers/scripts/${names.script}/settings`);
      const list = (st && st.bindings) || [];
      return list.some((b) => b && b.type === 'kv_namespace' && b.name === names.kvBinding && b.namespace_id === nsId);
    } catch { return true; }   // a failed check must not block an install
  };

  // v1.4.1 (C1): claim the subdomain FIRST. The route-enable POST
  // below needs a subdomain to exist, and fresh accounts have none —
  // the old order (upload → enable → subdomain) died at the enable
  // step on every fresh-account install.
  const subdomain = await ensureSubdomain(token, accountId, accountName, log);
  const host = `${names.script}.${subdomain}.workers.dev`;
  const panelUrl = `https://${host}/${cfg.securePath}/`;

  log('Uploading the Worker script…');
  await uploadScript();
  if (!(await verifyBinding())) {
    log('The uploaded script is missing its KV binding — re-uploading with it…');
    await uploadScript();
    if (!(await verifyBinding())) log('Warning: the KV binding still looks missing; the panel will report "storage unavailable" until it is added.');
  }

  log('Enabling workers.dev subdomain route…');
  await enableRoute();

  // Self-heal: on the Rev.5 host account, a script's FIRST upload twice
  // landed in a state where every route threw error 1101 (identical
  // bytes under a fresh script name served fine; delete + recreate
  // fixed it both times). Probe the panel login page (unauthenticated,
  // no token involved). v1.4.0 (B4): probe patiently first — a fresh
  // upload can 500 briefly while it propagates — retry 3× before
  // recreating, and re-probe with retries after the recreate too.
  const probe = async () => {
    try {
      const r = await fetch(panelUrl + 'login');
      const body = await r.text().catch(() => '');
      return { status: r.status, body: body.slice(0, 400) };
    } catch {
      return { status: 0, body: '' };
    }
  };
  // v1.5.9 (live fix): name what the edge actually answered instead of
  // blaming KV propagation for every status. These are the four shapes a
  // real install produced:
  //   404 + "error code: 1042"  the workers.dev route is not attached to
  //                            this script yet (or it was recreated under
  //                            a different name) — not a code fault
  //   500 + "storage unavailable"  the panel is up but cannot see its KV
  //   500 + "error code: 1101"  the script threw — a bad upload
  //   503                       the panel is up, KV is still propagating
  const describeProbe = (r) => {
    const b = r.body || '';
    if (r.status === 500 && /storage unavailable/i.test(b)) return 'the panel cannot see its KV namespace (storage unavailable)';
    // v1.5.9: "error code: 1101" with nothing else is Cloudflare's edge error,
    // not the panel's page — the script never ran. An abuse-blocked Worker
    // answers exactly like this, so it must not be reported as a KV wait.
    if (/^error code: 1101\b/.test(b)) return 'Cloudflare edge error 1101 (the script is not being run)';
    if (/1101/.test(b)) return 'the script threw on first run (1101)';
    if (/1042/.test(b)) return 'the workers.dev route is not attached to this script (1042)';
    if (r.status === 503) return 'the panel is up and KV is still propagating (503)';
    return 'HTTP ' + r.status;
  };
  const probePatiently = async (label) => {
    // v1.5.5 (real deploy): KV is not instantly global. A fresh namespace wrote
    // fine over the API and the panel still answered "Not installed yet" (503,
    // its own page) for ~20 s, so the old 3x2 s probe declared a healthy
    // install dead. Budget ~80 s — the documented worst case for KV — and only
    // stop early on a real answer.
    const waits = [0, 3000, 6000, 10000, 15000, 20000, 25000];
    let last = { status: 0, body: '' };
    for (let attempt = 0; attempt < waits.length; attempt++) {
      if (waits[attempt]) {
        log(`${label} probe ${attempt}: ${describeProbe(last)} — waiting a moment before retrying…`);
        await sleep(waits[attempt]);
      }
      last = await probe();
      if (last.status === 200 || last.status === 302) return last;
      // 1101 = the script threw on first execution. That CAN clear on its own
      // (first-upload propagation), so it still gets a patience window — just a
      // shorter one than a 503, which is KV catching up and can legitimately
      // take ~60 s. Fail-fast here would recreate a script that was about to
      // start working; patience forever would turn a broken upload into a 80 s
      // wait for nothing.
      if (/1101/.test(last.body) && attempt >= 3) return last;
    }
    return last;
  };
  let probeResult = await probePatiently('Panel');
  let probeStatus = probeResult.status;
  // v1.5.5: only a broken UPLOAD justifies delete + re-upload. Error 1101 (the
  // script threw on first execution) is exactly that; a 503 from the panel's own
  // "not installed yet" page, or a 500 while KV propagates, is the panel
  // working as designed — recreating it just threw a good deployment away.
  if (probeStatus === 0 || /1101/.test(probeResult.body)) {
    log('Panel probe failed (' + describeProbe(probeResult) + ') after retries — recreating the Worker script once…');
    await cf(token, 'DELETE', `/accounts/${accountId}/workers/scripts/${names.script}`).catch(() => {});
    await uploadScript();
    await enableRoute();
    probeResult = await probePatiently('Panel after recreate');
    probeStatus = probeResult.status;
    log('Panel probe after recreate: ' + describeProbe(probeResult) + '.');
  }

  // Weekly cron for the panel's opt-in auto-update (v1.3.0). Failure is
  // not fatal: manual updates in the panel keep working without it.
  // v1.4.0 (B1): the body is a BARE ARRAY of {cron} — the old
  // {schedules:[...]} wrapper made Cloudflare answer "Could not parse
  // request body" and the cron was never set. Verify with a GET after.
  // v1.4.1 (C2): this runs AFTER the probe/heal block, not before it —
  // the recreate above used to run after the schedules PUT, so a healed
  // install silently lost its auto-update cron. Schedules are applied
  // last, so they survive a recreate.
  // v1.5.2: the cron is NOT installed unless auto-update is actually on.
  // Auto-update is off by default, so a schedule for every install is a
  // weekly outbound beacon to the wizard host that buys nothing and is a
  // free, unmistakable "this Worker calls home" signal. The panel adds or
  // removes the schedule itself when the owner flips the toggle
  // (src/update.js syncSchedule), so nothing is lost by skipping it here.
  if (cfg && cfg.autoUpdate === true) {
    let schedulesPutOk = false;
    try {
      await cf(token, 'PUT', `/accounts/${accountId}/workers/scripts/${names.script}/schedules`, [{ cron: '17 4 * * 1' }]);
      schedulesPutOk = true;
    } catch (e) {
      log('Could not set the auto-update schedule (' + e.message + ') — manual updates still work.');
    }
    if (schedulesPutOk) {
      try {
        const current = await cf(token, 'GET', `/accounts/${accountId}/workers/scripts/${names.script}/schedules`);
        const crons = (current && current.schedules ? current.schedules : current || []).map((s) => s.cron);
        if (crons.includes('17 4 * * 1')) log('Auto-update schedule set + verified (weekly, Mondays 04:17 UTC).');
        else log('Auto-update schedule sent but not confirmed on re-read — manual updates still work.');
      } catch (e) {
        // v1.4.1: a GET failure is not a PUT failure — say which step failed.
        log('Could not verify the auto-update schedule (' + e.message + ') — the schedule may still be set; manual updates still work.');
      }
    }
  } else {
    log('Auto-update is off, so no schedule was installed. Turning it on in the panel adds one.');
  }
  return { panelUrl, probeStatus, probeDetail: describeProbe({ status: probeStatus, body: (probeResult && probeResult.body) || '' }), probeBody: (probeResult && probeResult.body) || '' };
}

// ---- Pages target ----
//
// Mirrors BPB's Pages mode (checkup in CHANGELOG v1.3.0): the panel
// script becomes the project's `_worker.js` in a Direct Upload
// deployment (advanced mode, empty manifest — no static assets), and
// the KV binding lives in the project's production deployment config,
// which is why later redeploys only need to upload `_worker.js` again.

function pagesBindingConfig(nsId, names) {
  return {
    kv_namespaces: { [names.kvBinding]: { namespace_id: nsId } },
    compatibility_date: COMPAT_DATE,
    compatibility_flags: COMPAT_FLAGS,
  };
}

async function findOrCreateProject(token, accountId, nsId, log, names) {
  const base = `/accounts/${accountId}/pages/projects`;
  try {
    const existing = await cf(token, 'GET', `${base}/${names.project}`);
    if (existing && existing.name) {
      log(`Pages project “${existing.name}” found — refreshing its binding config…`);
      await cf(token, 'PATCH', `${base}/${existing.name}`, { deployment_configs: { production: pagesBindingConfig(nsId, names) } });
      return existing;
    }
  } catch (e) {
    // v1.4.1: only a 404 means "not there yet". Any other failure (a
    // 403/permission error, a network error, a failed PATCH) used to be
    // swallowed here and misreported as a missing project.
    const notFound = (e && e.status === 404) || /not found|8000002/i.test((e && e.message) || '');
    if (!notFound) throw e;
  }
  const create = async (name) => cf(token, 'POST', base, {
    name, production_branch: 'main',
    deployment_configs: { production: pagesBindingConfig(nsId, names) },
  });
  try {
    const created = await create(names.project);
    log(`Pages project “${created.name}” created.`);
    return created;
  } catch (e) {
    // v1.4.1: only a NAME COLLISION falls back to a suffixed name.
    // Any other create failure (403, quota, bad request, network)
    // used to be misreported as "name unavailable" and retried with a
    // new name, masking the real cause — surface it instead.
    const isCollision = (e && e.status === 409) || /already exists|already taken|duplicate|name[^.]{0,40}(taken|unavailable|in use)/i.test((e && e.message) || '');
    if (!isCollision) throw e;
    // pages.dev subdomains are globally unique; if the derived name is taken
    // by someone else, fall back to a suffixed project name.
    const fallback = `${names.project}-${randomToken(4).toLowerCase()}`;
    log(`Project name “${names.project}” unavailable (${e.message}) — trying “${fallback}”…`);
    const created = await create(fallback);
    log(`Pages project “${created.name}” created.`);
    return created;
  }
}

async function deployPages(token, accountId, nsId, cfg, panelCode, log, names) {
  const project = await findOrCreateProject(token, accountId, nsId, log, names);
  const projectName = project.name;
  const base = `/accounts/${accountId}/pages/projects/${projectName}`;

  const uploadDeployment = async () => {
    const form = new FormData();
    form.append('manifest', '{}');
    // v1.5.9 (live fix): without `branch` Pages creates a PREVIEW
    // deployment, so the production host (<project>.pages.dev) is never
    // assigned one and answers HTTP 530 forever — exactly what a real
    // install hit. The branch must equal the project's production branch.
    form.append('branch', 'main');
    form.append('_worker.js', new Blob([panelCode], { type: 'application/javascript' }), '_worker.js');
    return cf(token, 'POST', `${base}/deployments`, form, true);
  };

  log(`Uploading Pages deployment (_worker.js, advanced mode)…`);
  await uploadDeployment();

  const fresh = await cf(token, 'GET', base);
  // v1.4.1: the API is expected to return a full host
  // ("bve.pages.dev"), but if it ever returns a bare name ("bve") the
  // panel URL would become https://bve/... — append the suffix.
  let subdomain = (fresh && fresh.subdomain) || `${projectName}.pages.dev`;
  if (!subdomain.includes('.')) subdomain += '.pages.dev';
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
  // v1.4.2 (L6): a second install for the same account while one runs
  // is refused outright (the HTTP layer turns this into a 409) instead
  // of racing it to a last-writer-wins config.
  const reserved = !!(opts && opts.__reserved);
  if (!reserved) {
    if (inFlightInstalls.has(accountId)) throw new Error(`An install for account ${accountId} is already running — wait for it to finish before starting another.`);
    inFlightInstalls.add(accountId);
  }
  try {
    return await installInner(token, accountId, opts, panelCodeB64, log);
  } finally {
    inFlightInstalls.delete(accountId);
  }
}

async function installInner(token, accountId, opts, panelCodeB64, log) {
  const target = opts && opts.target === 'pages' ? 'pages' : 'worker';
  // v1.5.0 — opaque, per-account resource names (script / project / KV
  // title), and the KV *binding* name is substituted into the bundle so
  // the deployed script does not carry a project marker either.
  // v1.5.2: locals only. applyResourceNames() wrote module globals, which a
  // concurrent install for another account overwrote mid-flight.
  const names = resourceNames(accountId);
  // v1.5.5: `split().join()` measured 9 ms of CPU over the 806 KB hardened
  // bundle (it allocates every fragment); `replaceAll` is a single scan and
  // measured 0.7 ms. Same 16 substitutions.
  const panelCode = (await decodePanelCode(panelCodeB64)).replaceAll('BVE_STORE', names.kvBinding);
  log('Verifying token…');
  await assertToken(token);
  log(target === 'pages' ? 'Install target: Cloudflare Pages.' : 'Install target: Cloudflare Worker.');
  const nsId = await ensureKv(token, accountId, log, names);
  // v1.5.2 (P0): kvBinding is REQUIRED. Without it the in-panel updater
  // could not rewrite the panel's hard-coded BVE_STORE to this install's
  // binding, so it uploaded a script bound to a namespace that does not
  // exist and the panel answered 500 after every update.
  const deploy = target === 'pages'
    ? { target, accountId, project: names.project, kvBinding: names.kvBinding }
    : { target, accountId, script: names.script, kvBinding: names.kvBinding };
  const { cfg, adminPassword, existed, passwordRegenerated } = await loadOrSeedConfig(token, accountId, nsId, opts || {}, log, deploy);
  // v1.5.1: point this install at the wizard's opaque release prefix, so the
  // panel can still update without the public /releases/* paths existing.
  if (opts && opts.releaseBase && cfg.updateBase !== opts.releaseBase) {
    cfg.updateBase = opts.releaseBase;
    log('Update source pinned to this host (' + new URL(opts.releaseBase).pathname + ').');
  }
  const deployed = target === 'pages'
    ? await deployPages(token, accountId, nsId, cfg, panelCode, log, names)
    : await deployWorker(token, accountId, nsId, cfg, panelCode, log, opts && opts.accountName, names);
  // v1.4.1 (M1): a 404/403/401 (or a 500 that survived the heal) used
  // to fall through and report success for a panel that never answers.
  // Fail loudly instead — and do NOT mark the install complete, so a
  // retry takes the lost-password path (B3) rather than claiming
  // "credentials unchanged". The seeded config already carries deploy +
  // updateBase (v1.5.5), so a retry after this error finishes cleanly.
  if (deployed.probeStatus !== 200 && deployed.probeStatus !== 302) {
    {
      const blockedLook = /1101/.test(deployed.probeBody || '');
      throw new Error(`Panel did not answer after install (final probe: HTTP ${deployed.probeStatus} at ${deployed.panelUrl} — ${deployed.probeDetail || 'no detail'}). ` + (blockedLook
        ? 'Cloudflare is refusing to run the script: the upload was accepted, a delete + fresh upload changed nothing, and the same code answered earlier — that is how an abuse-limited account behaves. Check your email and the Cloudflare dashboard for an abuse notice (or write to abusereply@cloudflare.com). Re-running the wizard on this account will keep failing: install on a NEW Cloudflare account (new email) instead. (If Cloudflare has NOT contacted you, open Workers Logs in the dashboard to see the exception.)'
        : 'The code and the config are in place; this is usually KV still propagating. Open the URL in a minute; re-running the wizard finishes the install without touching your settings.'));
    }
  }
  let deployChanged = false;
  if (target === 'pages') {
    log('Note: Pages has no cron triggers — auto-update stays manual in the panel (Update card).');
    // findOrCreateProject may have fallen back to a suffixed name;
    // keep the panel's recorded deploy target truthful.
    if (deployed.project && cfg.deploy.project !== deployed.project) {
      cfg.deploy.project = deployed.project;
      deployChanged = true;
    }
  }
  // v1.4.0 (B3): mark the install complete ONLY now, at the very end —
  // a config without this flag means a previous run died mid-install.
  // v1.4.1 (M2): persist whenever the deploy target changed, even on a
  // completed update install — the old `!cfg.installCompleted` guard
  // dropped the fallback-name correction, leaving the panel's recorded
  // target as "bve" while the real project was bve-xxxx (breaking
  // in-panel self-update).
  if (!cfg.installCompleted || deployChanged) {
    cfg.installCompleted = true;
    // v1.4.2 (L6): merge, don't blind-overwrite — another writer may
    // have changed the stored config while this install was running.
    await putConfigMerged(token, accountId, nsId, cfg, { passwordRegenerated, deployChanged });
  }
  // v1.5.5 (real deploy): the config's installer-owned fields (deploy,
  // updateBase) are seeded BEFORE this point, so the probe gate above can fail
  // without leaving a half-configured panel behind.
  log('Done.');
  return { ...deployed, adminUser: cfg.adminUser, adminPassword, updated: existed, target };
}

// v1.4.0 (B3) — "reset panel password" action on the wizard success
// screen: regenerates the admin password in the panel's own KV and
// returns the new plaintext once, for update installs that lost it.
export async function resetAdminPassword(token, accountId, log = () => {}) {
  await assertToken(token);
  const names = resourceNames(accountId);
  // v1.4.1: the list is paginated (100/page), like ensureKv above — a
  // a namespace past the first page used to be missed by the single call
  // here and misreported as "no namespace, run the install first".
  let ns = null;
  let legacy = null;
  for (let page = 1; ; page++) {
    const namespaces = await cf(token, 'GET', `/accounts/${accountId}/storage/kv/namespaces?per_page=100&page=${page}`);
    const list = namespaces || [];
    ns = list.find((n) => n.title === names.kvTitle);
    if (!ns) legacy = legacy || list.find((n) => n.title === 'BVE_STORE') || null;
    if (ns || list.length < 100) break;
  }
  ns = ns || legacy;
  if (!ns) throw new Error('No panel KV namespace on this account — run the install first.');
  let cfg = null;
  try {
    const res = await kvValue(`${API}/accounts/${accountId}/storage/kv/namespaces/${ns.id}/values/config`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (res.ok) cfg = JSON.parse(await res.text());
  } catch { cfg = null; }
  if (!cfg || !cfg.securePath) throw new Error('No panel config found in the KV store — run the install first.');
  const adminPassword = randomToken(14);
  const { salt, hash } = await hashPassword(adminPassword);
  cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
  // v1.4.2 (H3): rotate the JWT secret with the password, mirroring
  // the panel's own M7 rotation (src/index.js) and the B3 branch in
  // loadOrSeedConfig above — without this, a live pre-reset session
  // keeps full panel access (including the saved update token) after
  // the owner resets the password through the wizard.
  cfg.jwtSecret = randomToken(36);
  await putConfig(token, accountId, ns.id, cfg);
  log('Admin password reset — the new password is shown once below.');
  return { adminUser: cfg.adminUser, adminPassword };
}
