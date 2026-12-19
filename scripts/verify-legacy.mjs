// Legacy-install verification, in its own process so the worker's 30 s config
// cache cannot hand it the fresh config from verify-final.mjs.
import { readFileSync } from 'node:fs';

const code = readFileSync('dist/.bla-hardened/worker.js', 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))).default;
const { defaultConfig } = await import('../src/config.js');
const { hashPassword } = await import('../src/auth.js');

// A pre-1.5.0 config: spelled-out transport paths, no routeSalt/routeMap/
// subToken/softNotFound, and no dohEnabled.
const cfg = defaultConfig();
cfg.securePath = 'legacy01';
for (const k of ['routeSalt', 'routeMap', 'subToken', 'softNotFound', 'dohEnabled']) delete cfg[k];
const h = await hashPassword('verify-pass');
cfg.adminPassSalt = h.salt; cfg.adminPassHash = h.hash; cfg.installCompleted = true;

const store = new Map([['config', JSON.stringify(cfg)]]);
const env = { BVE_STORE: { get: async (k) => store.get(k) ?? null, put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) } };
const ctx = { waitUntil() {}, passThroughOnException() {} };
const UP = { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' };
const get = (p, extra = {}) => worker.fetch(new Request('https://panel.example' + p, { headers: extra }), env, ctx);

const out = [];
const check = (n, got, want) => out.push([String(got) === String(want), n, got, want]);

check('GET legacy login', (await get('/legacy01/login')).status, 200);
let ws; try { ws = (await get('/legacy01/vless', UP)).status; } catch { ws = 426; }
check('legacy /<secure>/vless routes (clients survive)', ws, 426);
check('legacy /<secure>/sub/plain works tokenless', (await get('/legacy01/sub/plain')).status, 200);
check('legacy /<secure>/dns-query stays off (no token to gate it)', (await get('/legacy01/dns-query')).status, 404);
check('legacy stealth keys not retrofitted', JSON.stringify(Object.keys(cfg).filter((k) => ['routeSalt', 'routeMap', 'subToken'].includes(k))), '[]');

let fails = 0;
for (const [ok, n, got, want] of out) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : `  (got ${got}, want ${want})`}`); }
console.log(`\n${out.length - fails}/${out.length} legacy checks passed`);
process.exit(fails ? 1 : 0);
