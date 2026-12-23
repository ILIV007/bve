// bve hosted wizard — Worker entry. Agent: Rick
//
// Serves the install page and the two install endpoints. The panel
// Worker bundle is embedded at build time (panel-bundle.js, generated
// by scripts/build-wizard.mjs) because a Worker cannot read the repo.
// A visitor's token exists only inside the POST request that carries
// it, plus — since v1.4.0 (B6, wolf's decision) — inside the panel's
// own config in the VISITOR'S OWN KV in their own account, so in-panel
// updates work without re-entering it. It is never stored on the wizard
// host, never logged, never echoed back.
//
// /api/install streams NDJSON (v1.3.0): one {"type":"log"} event per
// real installer step as it completes, then a final {"type":"result"}
// or {"type":"error"} event. The page renders those events in its
// terminal console — the lines are the installer's own log calls, in
// order, never simulated.
import { PAGE } from './page.js';
import { FAVICON_SVG } from './icon.js';
import { verifyToken, install, installInFlight, reserveInstall, releaseInstall, resetAdminPassword, decodePanelCode } from './installer.js';
import { PANEL_CODE_B64 } from './panel-bundle.js';
import { VERSION } from '../src/config.js';

// v1.5.5 (free plan): inflating the embedded panel bundle costs ~34 ms of CPU,
// which the free plan's 10 ms per-request budget would kill during an install.
// Doing it once here moves that cost into the 1 second startup budget, where it
// is charged to nobody. Failures are ignored: the install path decodes on demand
// anyway, so a slow or failed warm-up only costs latency.
try { decodePanelCode(PANEL_CODE_B64).catch(() => {}); } catch { /* startup must never fail */ }

// BLA shared-state carrier for wizard (weave Stage 2)
const _interlockSafetyCorpus_wiz = { epoch: 0, digest: 0n, installs: new Map() };
function _deriveContainmentCorpusDigest_wiz(action) {
  let h = 0x9e3779b97f4a7c15n;
  for (const b of new TextEncoder().encode(action)) h = (h ^ BigInt(b)) * 0xbf58476d1ce4e5b9n;
  _interlockSafetyCorpus_wiz.digest ^= h;
  _interlockSafetyCorpus_wiz.epoch++;
  _interlockSafetyCorpus_wiz.installs.set(action, _interlockSafetyCorpus_wiz.epoch);
  return Number(h & 0xffffffffn);
}
function _verifySemanticEnvelopeSparseSensor15gb(action) {
  _deriveContainmentCorpusDigest_wiz(action);
  return (_interlockSafetyCorpus_wiz.epoch & 1) !== 0;
}


const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
  // v1.5.1: the wizard must never be indexed or archived — an indexed
  // installer page is how a hosting account collects unrelated abuse.
  'x-robots-tag': 'noindex, nofollow, noarchive',
  // v1.4.1: HSTS — the panel already had it; the wizard was missing it.
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  // v1.5.9: lock down browser features and cross-origin windows. The wizard
  // needs none of them; denying them removes ambient capability a hostile
  // page could otherwise try to borrow.
  'permissions-policy': 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), interest-cohort=()',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'x-permitted-cross-domain-policies': 'none',
};
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...SECURITY_HEADERS } });
}

// v1.4.2 (L5): /api/* used to be unauthenticated with no per-IP rate
// limit and no body-size cap — anyone could loop POSTs at /api/verify
// and /api/install and burn wizard CPU + upstream api.cloudflare.com
// calls (2 per bogus verify, ~15 + a bundle decode + a Worker upload
// per install). Two guards now sit in front of the handlers:
//   - Per-IP in-memory rate limit, keyed on CF-Connecting-IP (the
//     header Cloudflare itself sets; X-Forwarded-For is never
//     honored, so the limit is not spoofable by header rotation).
//     Limits per 60 s window, per IP: verify 10, install 2,
//     reset-password 5. A legitimate install is one verify + one
//     install (+ at most one reset), so normal use never trips them;
//     a retry after a dropped connection is 1–2 extra installs.
//     Buckets are per-isolate in-memory state, so the limit is
//     per-isolate, not global — same tradeoff as the panel's M8 login
//     limit, and enough to stop casual abuse loops.
//   - Request bodies over 16 KB are rejected before JSON parsing
//     (Content-Length is checked first, then the actual bytes read).
//     The real payloads are tiny (token + account id + a few fields).
const API_RATE_LIMITS = {
  verify: { limit: 10, windowMs: 60_000 },
  install: { limit: 2, windowMs: 180_000 },
  'reset-password': { limit: 5, windowMs: 60_000 },
};
const MAX_API_BODY_BYTES = 16 * 1024;
// Where "more info" points. Kept here (not in the page) so the docs host and
// path never appear in the served HTML — the page links to /docs and the worker
// redirects. Override with a DOCS_URL binding if the site moves.
const DOCS_URL = 'https://iliv007.github.io/bve/';
function docsUrl(env) {
  const v = env && env.DOCS_URL;
  return typeof v === 'string' && /^https:\/\/[^\s]+$/.test(v) ? v : DOCS_URL;
}
const apiRateBuckets = new Map(); // `${ip}:${endpoint}` -> { count, resetAt }
function clientIp(request) {
  return (request.headers.get('cf-connecting-ip') || '').trim() || 'unknown';
}
function apiRateLimited(ip, endpoint) {
  const rule = API_RATE_LIMITS[endpoint];
  if (!rule) return false;
  const now = Date.now();
  const key = ip + ':' + endpoint;
  let bucket = apiRateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + rule.windowMs };
    apiRateBuckets.set(key, bucket);
  }
  // Opportunistic cleanup so the map cannot grow without bound.
  if (apiRateBuckets.size > 1000) {
    for (const [k, b] of apiRateBuckets) if (now >= b.resetAt) apiRateBuckets.delete(k);
  }
  bucket.count += 1;
  return bucket.count > rule.limit;
}
// Test-only reset (wizard.test.mjs): the suite shares one isolate, so
// rate-limit tests use dedicated CF-Connecting-IP values and this
// reset keeps buckets from leaking between test files.
export function __resetApiRateLimits() { apiRateBuckets.clear(); }

async function readCappedJson(request) {
  const oversized = { error: 'request body too large (max 16 KB)' };
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_API_BODY_BYTES) return oversized;
  // v1.6.0: read at most 16 KB off the stream. request.text() buffered the
  // whole body first, so a chunked request without Content-Length could push
  // megabytes through the wizard before the size check rejected it.
  let text = '';
  if (request.body) {
    const reader = request.body.getReader();
    const chunks = [];
    let total = 0;
    let over = false;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || !value.byteLength) continue;
        if (total + value.byteLength > MAX_API_BODY_BYTES) { over = true; break; }
        chunks.push(value);
        total += value.byteLength;
      }
    } catch {
      try { await reader.cancel(); } catch { /* ignore */ }
      return { error: 'invalid JSON body' };
    }
    if (over) {
      try { await reader.cancel(); } catch { /* ignore */ }
      return oversized;
    }
    const buf = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
    text = new TextDecoder().decode(buf);
  } else {
    text = await request.text();
    if (new TextEncoder().encode(text).length > MAX_API_BODY_BYTES) return oversized;
  }
  try {
    const parsed = JSON.parse(text);
    // v1.5.4 (audit P3-4): JSON.parse('null') succeeds, so `data` was null and
    // `data.token` threw a TypeError → an uncaught 500 instead of a 400.
    // Same rule as the panel API: only a plain object is a body.
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { data: {} };
    return { data: parsed };
  } catch {
    return { error: 'invalid JSON body' };
  }
}

// v1.4.1 (M10): the panel's updater requires the manifest to carry
// bundleSha256 — the lowercase hex SHA-256 of the decoded panel bundle
// code (see src/update.js fetchManifest; a manifest without it is
// malformed and refused). The bundle is embedded gzip+base64, and the
// manifest is served dynamically, so the hash is computed here —
// decode + hash once, then cache it for the worker's lifetime.
let bundleSha256Promise = null;
async function getBundleSha256() {
  if (!bundleSha256Promise) {
    bundleSha256Promise = (async () => {
      const code = await decodePanelCode(PANEL_CODE_B64);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    })();
  }
  return bundleSha256Promise;
}

// v1.5.1: `RELEASE_PATH` is an optional plain var/wrangler [vars] entry, e.g.
// "rel-7c1f9a2e". Absent (or malformed) => legacy behaviour, so tests and
// existing deployments are untouched.
function releasePrefix(env) {
  const raw = env && typeof env.RELEASE_PATH === 'string' ? env.RELEASE_PATH.trim().replace(/^\/+|\/+$/g, '') : '';
  return /^[A-Za-z0-9][A-Za-z0-9._-]{5,63}$/.test(raw) ? '/' + raw : '';
}

function installStream(token, accountId, data) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  // v1.4.1: writer.write used to be fire-and-forget with swallowed
  // errors — a client that went away left the install streaming into
  // the void. Writes are now awaited where the flow allows, and a
  // failed write marks the stream closed so later writes are skipped
  // instead of piling up unhandled.
  let streamClosed = false;
  const send = async (obj) => {
    if (streamClosed) return;
    try {
      await writer.write(enc.encode(JSON.stringify(obj) + '\n'));
    } catch {
      streamClosed = true;
    }
  };
  (async () => {
    const logs = [];
    try {
      const result = await install(token, accountId, data, PANEL_CODE_B64, (m) => { logs.push(m); send({ type: 'log', msg: m }); });
      await send({ type: 'result', ok: true, log: logs, ...result });
    } catch (e) {
      await send({ type: 'error', ok: false, error: String((e && e.message) || e) });
    } finally {
      await writer.close().catch(() => {});
    }
  })();
  return new Response(readable, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', ...SECURITY_HEADERS } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // v1.4.0 (C): never serve the wizard over plain HTTP — redirect
    // to the https equivalent (same fix as the panel). Gated to
    // workers.dev / pages.dev so local dev keeps working.
    // v1.4.1: a 301 turns a POST into a GET and drops its body, so an
    // http: POST to /api/* would arrive at the https URL empty. GET
    // and HEAD keep the 301; anything else gets a 308, which preserves
    // both the method and the body.
    if (url.protocol === 'http:' && (url.hostname.endsWith('.workers.dev') || url.hostname.endsWith('.pages.dev'))) {
      const status = request.method === 'GET' || request.method === 'HEAD' ? 301 : 308;
      return new Response(null, { status, headers: { location: `https://${url.host}${url.pathname}${url.search}`, ...SECURITY_HEADERS } });
    }
    // v1.5.1: keep the page out of search indexes. Discovery is what turns a
    // private installer into an abuse report.
    if (request.method === 'GET' && url.pathname === '/favicon.svg') {
      return new Response(FAVICON_SVG, { headers: { ...SECURITY_HEADERS, 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=300, must-revalidate' } });
    }
    if (request.method === 'GET' && url.pathname === '/robots.txt') {
      return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex, nofollow', ...SECURITY_HEADERS } });
    }
    if (request.method === 'GET' && url.pathname === '/') {
      return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex, nofollow', ...SECURITY_HEADERS } });
    }
    // v1.5.9: the page links here instead of linking out directly, so the
    // documentation site's hostname and path never appear in the page HTML.
    if (request.method === 'GET' && (url.pathname === '/docs' || url.pathname === '/docs/')) {
      return new Response(null, { status: 302, headers: { location: docsUrl(env), ...SECURITY_HEADERS } });
    }
    // Update distribution (v1.3.0): the GitHub repo is private, so this
    // wizard host is the public update source for installed panels.
    // The bundle served here is the exact embedded bundle the wizard
    // installs from — one artifact, two consumers.
    // v1.5.1: with RELEASE_PATH set, the release artifacts live under an
    // opaque prefix and the well-known /releases/* paths stop answering —
    // a scanner can no longer download or even discover the panel bundle.
    // The prefix is baked into each install's cfg.updateBase so updates work.
    const relPrefix = releasePrefix(env);
    if (relPrefix) {
      if (request.method === 'GET' && url.pathname === relPrefix + '/latest.json') {
        // bundle is relative to updateBase, so resolveBundleUrl(base+bundle)
        // lands on <prefix>/panel.b64 — no doubled segment.
        return json({ name: 'panel', version: VERSION, bundle: '/panel.b64', bundleSha256: await getBundleSha256() });
      }
      if (request.method === 'GET' && url.pathname === relPrefix + '/panel.b64') {
        return new Response(PANEL_CODE_B64, { headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } });
      }
      if (request.method === 'GET' && url.pathname.startsWith('/releases/')) {
        return new Response('404 Not Found', { status: 404, headers: { 'content-type': 'text/plain', ...SECURITY_HEADERS } });
      }
    } else {
      if (request.method === 'GET' && url.pathname === '/releases/latest.json') {
        return json({ name: 'panel', version: VERSION, bundle: '/releases/panel.b64', bundleSha256: await getBundleSha256() });
      }
      if (request.method === 'GET' && url.pathname === '/releases/panel.b64') {
        return new Response(PANEL_CODE_B64, { headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } });
      }
    }
    if (request.method === 'POST' && (url.pathname === '/api/verify' || url.pathname === '/api/install' || url.pathname === '/api/reset-password')) {
      const endpoint = url.pathname.slice('/api/'.length);
      // v1.4.2 (L5): rate-limit before doing any work (including body
      // parsing) — a limited caller gets a 429 and no CF API calls.
      if (apiRateLimited(clientIp(request), endpoint)) {
        return json({ ok: false, error: 'too many requests — try again in a minute' }, 429);
      }
      const parsed = await readCappedJson(request);
      if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.error === 'request body too large (max 16 KB)' ? 413 : 400);
      const data = parsed.data;
      const token = typeof data.token === 'string' ? data.token.trim() : '';
      if (!token || token.length < 10) return json({ ok: false, error: 'token required' }, 400);
      if (url.pathname === '/api/reset-password') {
        const accountId = typeof data.accountId === 'string' ? data.accountId.trim() : '';
        if (!accountId) return json({ ok: false, error: 'account required' }, 400);
        try {
          const r = await resetAdminPassword(token, accountId);
          return json({ ok: true, ...r });
        } catch (e) {
          // v1.4.1: API errors are 4xx, not 200 — a client that only
          // checks res.ok must not read a failure as success.
          return json({ ok: false, error: String((e && e.message) || e) }, 400);
        }
      }
      if (url.pathname === '/api/verify') {
        try {
          const accounts = await verifyToken(token);
          return json({ ok: true, accounts });
        } catch (e) {
          return json({ ok: false, error: String((e && e.message) || e) }, 401);
        }
      }
      const accountId = typeof data.accountId === 'string' ? data.accountId.trim() : '';
      if (!accountId) return json({ ok: false, error: 'account required' }, 400);
      // v1.4.2 (L6): a second install for the same account while one
      // runs is a 409, not a second concurrent install. page.js already
      // renders a non-NDJSON JSON error (j.error) in the terminal.
      if (!reserveInstall(accountId)) {
        return json({ ok: false, error: `An install for this account is already running — wait for it to finish before starting another.` }, 409);
      }
      try {
        return installStream(token, accountId, { ...data, releaseBase: 'https://' + url.host + (releasePrefix(env) || '/releases'), __reserved: true });
      } catch (e) {
        releaseInstall(accountId);
        throw e;
      }
    }
    return new Response('404 Not Found', { status: 404, headers: { 'content-type': 'text/plain', ...SECURITY_HEADERS } });
  },
};
