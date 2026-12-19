// Local preview harness — runs the REAL panel and wizard bundles on plain
// HTTP so both can be clicked through in a browser before anything is
// deployed to Cloudflare.
//
//   npm run dev:local           # panel :8787, wizard :8788
//   PANEL_PORT=9000 node scripts/local-dev.mjs
//
// The bundles are executed in this Node process with an in-memory KV and a
// tiny fetch bridge, so behaviour matches production JS semantics (the
// workerd harness in miniflare fails on Windows for form-encoded POSTs).
// Nothing here reaches Cloudflare: the only outbound call would be the
// wizard's install API, which needs a real token you do not paste here.
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { defaultConfig } from '../src/config.js';
import { hashPassword } from '../src/auth.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PANEL_PORT = Number(process.env.PANEL_PORT || 8787);
const WIZARD_PORT = Number(process.env.WIZARD_PORT || 8788);
const PASSWORD = process.env.PANEL_PASSWORD || 'local-dev-pass-1';
const PANEL_BUNDLE = process.env.PANEL_BUNDLE || 'dist/.bla-hardened/worker.js';
const WIZARD_BUNDLE = process.env.WIZARD_BUNDLE || 'dist/wizard-deploy/wizard.js';

// Minimal KV: what the panel actually uses (get/put/delete/list).
function memoryKV(seed) {
  const m = new Map(Object.entries(seed || {}));
  return {
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v) { m.set(k, String(v)); },
    async delete(k) { m.delete(k); },
    async list(opts = {}) {
      const prefix = opts.prefix || '';
      return { keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
    _map: m,
  };
}

async function loadWorker(rel) {
  const mod = await import(pathToFileURL(path.join(root, rel)).href);
  return mod.default.fetch;
}

function serve(port, callWorker, label) {
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
    if (!headers.has('cf-connecting-ip')) headers.set('cf-connecting-ip', '127.0.0.1');
    let out;
    try {
      out = await callWorker(new Request(`http://localhost:${port}${req.url}`, {
        method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
      }));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end('worker error: ' + ((e && e.stack) || e));
      return;
    }
    const h = {};
    out.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; });
    const cookies = typeof out.headers.getSetCookie === 'function' ? out.headers.getSetCookie() : [];
    if (cookies.length) h['set-cookie'] = cookies;
    res.writeHead(out.status, h);
    res.end(Buffer.from(await out.arrayBuffer()));
  });
  server.listen(port, '127.0.0.1', () => console.log(`  ${label.padEnd(7)} http://localhost:${port}`));
  return server;
}

const cfg = defaultConfig();
const h = await hashPassword(PASSWORD);
cfg.adminPassSalt = h.salt;
cfg.adminPassHash = h.hash;
cfg.installCompleted = true;
cfg.botToken = '';

const panelFetch = await loadWorker(PANEL_BUNDLE);
const wizardFetch = await loadWorker(WIZARD_BUNDLE);
const kv = memoryKV({ config: JSON.stringify(cfg) });
const panelEnv = { BVE_STORE: kv };
const ctx = { waitUntil: (p) => { if (p && p.catch) p.catch(() => {}); }, passThroughOnException() {} };

console.log('\nlocal preview — real bundles, in-process, no Cloudflare');
console.log('  bundle      ' + PANEL_BUNDLE + (PANEL_BUNDLE.includes('.bla-hardened') ? '  (BLA-hardened)' : ''));
serve(PANEL_PORT, (req) => panelFetch(req, panelEnv, ctx), 'panel');
serve(WIZARD_PORT, (req) => wizardFetch(req, {}, ctx), 'wizard');
console.log('\n  panel login  ' + `http://localhost:${PANEL_PORT}/${cfg.securePath}/login`);
console.log('  panel path   ' + `/${cfg.securePath}   (random per start)`);
console.log('  password     ' + PASSWORD);
console.log('  plain sub    ' + `http://localhost:${PANEL_PORT}/${cfg.securePath}/sub/plain?t=${cfg.subToken}`);
console.log('  subToken     ' + cfg.subToken);
console.log('\n  unknown paths (/wp-login.php, /<path>/vless) → 404 by default;\n  set cfg.softNotFound = true to serve one generic 200 page instead.\n');
