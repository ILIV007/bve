// bve hosted wizard — Worker entry. Agent: Rick
//
// Serves the install page and the two install endpoints. The panel
// Worker bundle is embedded at build time (panel-bundle.js, generated
// by scripts/build-wizard.mjs) because a Worker cannot read the repo.
// A visitor's token exists only inside the POST request that carries
// it: it is never stored, never logged, never echoed back.
//
// /api/install streams NDJSON (v1.3.0): one {"type":"log"} event per
// real installer step as it completes, then a final {"type":"result"}
// or {"type":"error"} event. The page renders those events in its
// terminal console — the lines are the installer's own log calls, in
// order, never simulated.
import { PAGE } from './page.js';
import { verifyToken, install, resetAdminPassword } from './installer.js';
import { PANEL_CODE_B64 } from './panel-bundle.js';
import { VERSION } from '../src/config.js';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...SECURITY_HEADERS } });
}

function installStream(token, accountId, data) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const send = (obj) => writer.write(enc.encode(JSON.stringify(obj) + '\n')).catch(() => {});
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
    if (url.protocol === 'http:' && (url.hostname.endsWith('.workers.dev') || url.hostname.endsWith('.pages.dev'))) {
      return new Response(null, { status: 301, headers: { location: `https://${url.host}${url.pathname}${url.search}`, ...SECURITY_HEADERS } });
    }
    if (request.method === 'GET' && url.pathname === '/') {
      return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS } });
    }
    // Update distribution (v1.3.0): the GitHub repo is private, so this
    // wizard host is the public update source for installed panels.
    // The bundle served here is the exact embedded bundle the wizard
    // installs from — one artifact, two consumers.
    if (request.method === 'GET' && url.pathname === '/releases/latest.json') {
      return json({ name: 'bve', version: VERSION, bundle: '/releases/panel.b64' });
    }
    if (request.method === 'GET' && url.pathname === '/releases/panel.b64') {
      return new Response(PANEL_CODE_B64, { headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } });
    }
    if (request.method === 'POST' && (url.pathname === '/api/verify' || url.pathname === '/api/install' || url.pathname === '/api/reset-password')) {
      let data;
      try { data = await request.json(); } catch { return json({ ok: false, error: 'invalid JSON body' }, 400); }
      const token = typeof data.token === 'string' ? data.token.trim() : '';
      if (!token || token.length < 10) return json({ ok: false, error: 'token required' });
      if (url.pathname === '/api/reset-password') {
        const accountId = typeof data.accountId === 'string' ? data.accountId.trim() : '';
        if (!accountId) return json({ ok: false, error: 'account required' });
        try {
          const r = await resetAdminPassword(token, accountId);
          return json({ ok: true, ...r });
        } catch (e) {
          return json({ ok: false, error: String((e && e.message) || e) });
        }
      }
      if (url.pathname === '/api/verify') {
        try {
          const accounts = await verifyToken(token);
          return json({ ok: true, accounts });
        } catch (e) {
          return json({ ok: false, error: String((e && e.message) || e) });
        }
      }
      const accountId = typeof data.accountId === 'string' ? data.accountId.trim() : '';
      if (!accountId) return json({ ok: false, error: 'account required' });
      return installStream(token, accountId, data);
    }
    return new Response('404 Not Found', { status: 404, headers: { 'content-type': 'text/plain', ...SECURITY_HEADERS } });
  },
};
