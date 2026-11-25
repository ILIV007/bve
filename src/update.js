// bve — in-panel self-update (v1.3.0). Agent: Rick
//
// How BPB does it (checkup, CHANGELOG v1.3.0): the owner's Cloudflare
// API token and account id are EMBEDDED into the built script, and the
// panel redeploys itself from Settings — fetching the latest worker.js
// from the project's GitHub releases and re-uploading it with
// keep_bindings metadata. bve deliberately differs on the credential:
// the token is NEVER baked into code here. The owner pastes it into
// the panel's Update card once; it lives only in the panel's own KV
// config (single-user panel), and the wizard recorded the deploy
// target (worker script / pages project + account) in the config at
// install time.
//
// Distribution: the GitHub repo is private, so the hosted wizard is
// the public update source — it serves /releases/latest.json and the
// same embedded panel bundle it installs from.
//
// Safety: strict upgrade-only version compare; the new script is
// fetched and decoded BEFORE any upload, and a Worker script PUT is
// atomic — a failed update leaves the running version untouched.
import { VERSION, WIZARD_URL } from './config.js';
import { enc, dec, concatBytes, bytesEqual, toHex } from './util.js';

const API = 'https://api.cloudflare.com/client/v4';

// v1.4.2 (L4): maximum decompressed update-bundle size. A legitimate
// panel bundle is far below this (tens of KB); anything larger is a
// gzip bomb or a wrong file, and is rejected before it is held as a
// string.
export const MAX_BUNDLE_BYTES = 1024 * 1024;

// Read a stream to text, aborting as soon as `max` bytes have arrived.
async function readCappedText(stream, max) {
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > max) {
        try { await reader.cancel(); } catch { /* already closed */ }
        throw new Error('update bundle too large — aborting');
      }
      chunks.push(value);
    }
  } finally {
    try { reader.releaseLock(); } catch { /* already released */ }
  }
  return dec.decode(concatBytes(...chunks));
}

export function parseVersion(v) {
  const m = String(v || '').trim().replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)$/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

// Strict semver-ish compare: true only when `latest` is a valid version
// strictly greater than `current`. Anything unparseable is NOT newer.
export function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

export async function fetchManifest(fetchImpl, base = WIZARD_URL) {
  const res = await fetchImpl(base.replace(/\/$/, '') + '/releases/latest.json');
  if (!res.ok) throw new Error('update manifest fetch failed: HTTP ' + res.status);
  const m = await res.json();
  // v1.4.1 (M10): the manifest must carry the bundle's SHA-256
  // (bundleSha256, lowercase hex of the decoded bundle code) — the
  // panel refuses to deploy a bundle it cannot verify. The wizard host
  // must publish this field (see applyUpdate); a manifest without it
  // is malformed.
  if (!m || !parseVersion(m.version) || typeof m.bundle !== 'string' || typeof m.bundleSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(m.bundleSha256)) throw new Error('update manifest is malformed');
  return m;
}

// Resolve the manifest's bundle reference to a fetchable URL. Absolute
// URLs must be https:// AND same-origin as the manifest base — a
// compromised or misdirected wizard host (or a hand-edited
// cfg.updateBase) must not be able to point the panel at an arbitrary
// http:// host or a third-party https:// host serving attacker code.
// Relative references must be absolute paths ("/releases/…").
export function resolveBundleUrl(manifest, base) {
  const bundle = manifest.bundle;
  if (/^https?:\/\//i.test(bundle)) {
    let u;
    try { u = new URL(bundle); } catch { throw new Error('update bundle URL is malformed'); }
    if (u.protocol !== 'https:') throw new Error('update bundle URL must use https');
    if (u.origin !== new URL(base).origin) throw new Error('update bundle must be same-origin as the manifest');
    return bundle;
  }
  if (bundle.startsWith('/')) return base + bundle;
  throw new Error('update manifest bundle must be an absolute path or https URL');
}

export async function fetchBundleCode(fetchImpl, url, expectedSha256) {
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error('update bundle fetch failed: HTTP ' + res.status);
  const b64 = (await res.text()).trim();
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  // v1.4.2 (L4): cap the DECOMPRESSED bundle at ~1 MB while streaming
  // it in, so a gzip bomb can never be held as a giant string in the
  // isolate. The read aborts (and the reader is cancelled) as soon as
  // the cap is passed, before the 1000-byte minimum and the SHA-256
  // check below — size first, then hash, then upload, as before.
  const code = await readCappedText(stream, MAX_BUNDLE_BYTES);
  if (!code || code.length < 1000) throw new Error('update bundle looks empty — aborting');
  // v1.4.1 (M10): verify the SHA-256 of the decoded code against the
  // manifest BEFORE any upload. A tampered or swapped bundle aborts
  // here, while the running version is still untouched.
  if (expectedSha256) {
    const digest = await crypto.subtle.digest('SHA-256', enc.encode(code));
    const actual = toHex(new Uint8Array(digest));
    if (!bytesEqual(enc.encode(actual), enc.encode(String(expectedSha256).toLowerCase()))) throw new Error('update bundle hash mismatch — aborting');
  }
  return code;
}

async function cfApi(fetchImpl, token, method, path, body, isForm = false) {
  const res = await fetchImpl(API + path, {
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

// Apply an update if the wizard's manifest is strictly newer than the
// running VERSION. Returns {updated:false, current, latest} when
// already current; {updated:true, from, to} after a successful upload.
// Throws on any failure — in every failure path the throw happens
// before or during the single atomic upload call, so the running
// version is never left half-updated.
export async function applyUpdate(cfg, fetchImpl) {
  const token = cfg.updateToken;
  const deploy = cfg.deploy;
  if (!token) throw new Error('no update token saved — paste a Cloudflare API token in the Update card first');
  if (!deploy || !deploy.accountId) throw new Error('deploy target unknown — re-run the wizard once so it can record how this panel was installed');
  const base = (cfg.updateBase || WIZARD_URL).replace(/\/$/, '');
  const manifest = await fetchManifest(fetchImpl, base);
  if (!isNewer(manifest.version, VERSION)) return { updated: false, current: VERSION, latest: manifest.version };
  const bundleUrl = resolveBundleUrl(manifest, base);
  const code = await fetchBundleCode(fetchImpl, bundleUrl, manifest.bundleSha256);
  if (deploy.target === 'pages') {
    const project = deploy.project || 'bve';
    const form = new FormData();
    form.append('manifest', '{}');
    form.append('_worker.js', new Blob([code], { type: 'application/javascript' }), '_worker.js');
    await cfApi(fetchImpl, token, 'POST', `/accounts/${deploy.accountId}/pages/projects/${project}/deployments`, form, true);
  } else {
    const metadata = {
      main_module: 'worker.js',
      compatibility_date: '2024-11-01',
      compatibility_flags: ['nodejs_compat'],
      keep_bindings: ['kv_namespace'],
    };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
    await cfApi(fetchImpl, token, 'PUT', `/accounts/${deploy.accountId}/workers/scripts/bve`, form, true);
  }
  return { updated: true, from: VERSION, to: manifest.version };
}

// Cron entry (weekly schedule set by the wizard for Worker installs;
// Pages has no cron triggers, so Pages panels never reach this with a
// schedule — manual updates only there). Toggle OFF by default.
export async function runAutoUpdate(env, fetchImpl) {
  const { loadConfig } = await import('./config.js');
  const cfg = await loadConfig(env, true);
  if (!cfg) return { skipped: 'not installed' };
  if (!cfg.autoUpdate) return { skipped: 'auto-update off' };
  if (!cfg.updateToken) return { skipped: 'no update token' };
  try {
    return await applyUpdate(cfg, fetchImpl);
  } catch (e) {
    // v1.4.1: a failing weekly update used to vanish silently. Log it
    // so it shows up in Workers logs (the caller in index.js logs it
    // too); the returned {error} shape is unchanged.
    console.error('bve auto-update failed:', String((e && e.message) || e));
    return { error: String((e && e.message) || e) };
  }
}
