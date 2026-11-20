// bve hosted wizard — Worker entry. Agent: Rick
//
// Serves the install page and the two install endpoints. The panel
// Worker bundle is embedded at build time (panel-bundle.js, generated
// by scripts/build-wizard.mjs) because a Worker cannot read the repo.
// A visitor's token exists only inside the POST request that carries
// it: it is never stored, never logged, never echoed back.
import { PAGE } from './page.js';
import { verifyToken, install } from './installer.js';
import { PANEL_CODE_B64 } from './panel-bundle.js';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...SECURITY_HEADERS } });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/') {
      return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS } });
    }
    if (request.method === 'POST' && (url.pathname === '/api/verify' || url.pathname === '/api/install')) {
      let data;
      try { data = await request.json(); } catch { return json({ ok: false, error: 'invalid JSON body' }, 400); }
      const token = typeof data.token === 'string' ? data.token.trim() : '';
      if (!token || token.length < 10) return json({ ok: false, error: 'token required' });
      try {
        if (url.pathname === '/api/verify') {
          const accounts = await verifyToken(token);
          return json({ ok: true, accounts });
        }
        const accountId = typeof data.accountId === 'string' ? data.accountId.trim() : '';
        if (!accountId) return json({ ok: false, error: 'account required' });
        const logs = [];
        const result = await install(token, accountId, data, PANEL_CODE_B64, (m) => logs.push(m));
        return json({ ok: true, log: logs, ...result });
      } catch (e) {
        return json({ ok: false, error: String((e && e.message) || e) });
      }
    }
    return new Response('404 Not Found', { status: 404, headers: { 'content-type': 'text/plain', ...SECURITY_HEADERS } });
  },
};
