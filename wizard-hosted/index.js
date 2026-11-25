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
import { verifyToken, install, resetAdminPassword, decodePanelCode } from './installer.js';
import { PANEL_CODE_B64 } from './panel-bundle.js';
import { VERSION } from '../src/config.js';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
  // v1.4.1: HSTS — the panel already had it; the wizard was missing it.
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...SECURITY_HEADERS } });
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
  async fetch(request) {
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
    if (request.method === 'GET' && url.pathname === '/') {
      return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS } });
    }
    // Update distribution (v1.3.0): the GitHub repo is private, so this
    // wizard host is the public update source for installed panels.
    // The bundle served here is the exact embedded bundle the wizard
    // installs from — one artifact, two consumers.
    if (request.method === 'GET' && url.pathname === '/releases/latest.json') {
      return json({ name: 'bve', version: VERSION, bundle: '/releases/panel.b64', bundleSha256: await getBundleSha256() });
    }
    if (request.method === 'GET' && url.pathname === '/releases/panel.b64') {
      return new Response(PANEL_CODE_B64, { headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } });
    }
    if (request.method === 'POST' && (url.pathname === '/api/verify' || url.pathname === '/api/install' || url.pathname === '/api/reset-password')) {
      let data;
      try { data = await request.json(); } catch { return json({ ok: false, error: 'invalid JSON body' }, 400); }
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
      return installStream(token, accountId, data);
    }
    return new Response('404 Not Found', { status: 404, headers: { 'content-type': 'text/plain', ...SECURITY_HEADERS } });
  },
};
