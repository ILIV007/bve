// Router reachability matrix against the SHIPPED hardened bundle: every route
// shape × method, with and without a session, with and without a capability
// token. Flags anything that 500s or is reachable when it should not be.
import { readFileSync } from 'node:fs';

const code = readFileSync('dist/.bla-hardened/worker.js', 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))).default;
const { defaultConfig, applyDefaults } = await import('../src/config.js');
const { hashPassword } = await import('../src/auth.js');

const cfg = defaultConfig(); applyDefaults(cfg);
const h = await hashPassword('pw'); cfg.adminPassSalt = h.salt; cfg.adminPassHash = h.hash; cfg.installCompleted = true;
const store = new Map([['config', JSON.stringify(cfg)]]);
const env = { BVE_STORE: { get: async (k) => store.get(k) ?? null, put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) } };
const ctx = { waitUntil() {}, passThroughOnException() {} };
const sp = cfg.securePath, tok = cfg.subToken;
const liveTok = () => JSON.parse(store.get('config')).subToken;

const call = async (path, method = 'GET', headers = {}, body) => {
  try {
    const r = await worker.fetch(new Request('https://h.example' + path, { method, headers, body }), env, ctx);
    return r.status;
  } catch (e) {
    return 'THROW:' + (e && e.message || '').slice(0, 30);
  }
};

// log in once
const loginRes = await call(`/${sp}/login`, 'POST', { 'content-type': 'application/x-www-form-urlencoded' }, 'username=admin&password=pw');
const cookie = 'bve_session=' + 'x';
// obtain a real cookie by re-running the login through fetch and reading headers
const raw = await worker.fetch(new Request('https://h.example' + `/${sp}/login`, {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'username=admin&password=pw',
}), env, ctx);
const session = (raw.headers.get('set-cookie') || '').split(';')[0];

const rows = [];
const add = (label, path, method, headers, ok) => rows.push([label, path, method, ok]);

const authRoutes = [];
const publicRoutes = [
  ['/login GET', `/${sp}/login`, 'GET', {}, [200]],
  ['/login HEAD', `/${sp}/login`, 'HEAD', {}, [200, 405]],
  ['/login POST bad', `/${sp}/login`, 'POST', { 'content-type': 'application/x-www-form-urlencoded' }, [401], 'username=admin&password=nope'],
  ['/api no ct', `/${sp}/api/settings`, 'POST', {}, [415], '{}'],
  // v1.5.4 (CF-review P1-2): unauthenticated /api is a generic 404, not a 401 —
  // the "a panel exists here" oracle is gone. OPTIONS is 415 (the JSON gate
  // still runs before auth for a request that never reaches it).
  ['/api json no cookie', `/${sp}/api/settings`, 'POST', { 'content-type': 'application/json' }, [404], '{}'],
  ['/api OPTIONS', `/${sp}/api/settings`, 'OPTIONS', { 'content-type': 'application/json' }, [404, 405, 415]],
  ['sub no token', `/${sp}/sub/plain`, 'GET', {}, [404]],
  ['sub bad token', `/${sp}/sub/plain?t=zzzz`, 'GET', {}, [404]],
  ['sub HEAD', `/${sp}/sub/plain?t=${tok}`, 'HEAD', {}, [200, 405]],
  ['sub silent variant', `/${sp}/sub/silent?t=${tok}`, 'GET', {}, [200]],
  // a capability URL is a read, so POST is served identically. Harmless, and
  // rejecting it would only break clients that mislabel the method.
  ['sub POST', `/${sp}/sub/plain?t=${tok}`, 'POST', {}, [200]],
  ['qr no token', `/${sp}/qr/plain`, 'GET', {}, [404]],
  ['dns-query off', `/${sp}/dns-query?t=${tok}`, 'GET', {}, [404]],
  ['unknown path', `/${sp}/nope`, 'GET', {}, [404]],
  ['unsalted transport', `/${sp}/vless`, 'GET', {}, [404]],
  ['traversal', `/${sp}/../api/settings`, 'POST', { 'content-type': 'application/json' }, [400, 404, 401], '{}'],
  ['double slash', `/${sp}//login`, 'GET', {}, [200, 404]],
  ['long segment', `/${sp}/` + 'a'.repeat(2000), 'GET', {}, [404, 414]],
  ['triple dot', `/${sp}/%2e%2e%2flogin`, 'GET', {}, [200, 404]],
  ['empty token', `/${sp}/sub/plain?t=`, 'GET', {}, [404]],
  ['root outside', '/', 'GET', {}, [404]],
  ['truncated prefix', `/${sp}sub/plain`, 'GET', {}, [404]],
];

const authedRoutes = [
  ['panel', `/${sp}/`, 'GET', {}, [200]],
  ['panel fa', `/${sp}/?lang=fa`, 'GET', {}, [200]],
  ['panel bogus lang', `/${sp}/?lang=zz`, 'GET', {}, [200]],
  ['api settings', `/${sp}/api/settings`, 'POST', { 'content-type': 'application/json' }, [200], '{}'],
  ['api wrong type', `/${sp}/api/settings`, 'POST', { 'content-type': 'application/json' }, [200, 400], '{"subCount":"abc"}'],
  ['api null body', `/${sp}/api/settings`, 'POST', { 'content-type': 'application/json' }, [200, 400], 'null'],
  ['api array body', `/${sp}/api/settings`, 'POST', { 'content-type': 'application/json' }, [200, 400], '[]'],
  ['sub', `/${sp}/sub/plain?t=${liveTok()}`, 'GET', {}, [200]],
  ['qr', `/${sp}/qr/plain?t=${liveTok()}`, 'GET', {}, [200]],
  ['xray', `/${sp}/sub/plain/xray?t=${liveTok()}`, 'GET', {}, [200]],
  ['clash', `/${sp}/sub/plain/clash?t=${liveTok()}`, 'GET', {}, [200]],
  ['singbox', `/${sp}/sub/plain/singbox?t=${liveTok()}`, 'GET', {}, [200]],
  ['rescue', `/${sp}/rescue?t=${liveTok()}`, 'GET', {}, [200]],
  ['bogus format', `/${sp}/sub/plain/bogus?t=${liveTok()}`, 'GET', {}, [404]],
  // mutating calls last: rotation invalidates the old token by design
  ['api rotate all', `/${sp}/api/rotate`, 'POST', { 'content-type': 'application/json' }, [200], '{"what":"all"}'],
  ['old token dead after rotate', `/${sp}/sub/plain?t=${tok}`, 'GET', {}, [404]],
  ['logout GET', `/${sp}/logout`, 'GET', {}, [405]],
  ['logout POST', `/${sp}/logout`, 'POST', {}, [302]],
];

let fails = 0;
for (const [label, path, method, headers, want, body] of publicRoutes) {
  const got = await call(path, method, headers, body);
  const ok = want.includes(got);
  if (!ok) { fails++; console.log(`FAIL ${label.padEnd(20)} ${method} ${path} -> ${got} (want ${want})`); }
}
for (const [label, path, method, headers, want, body] of authedRoutes) {
  const got = await call(path, method, { ...headers, cookie: session }, body);
  const ok = want.includes(got);
  if (!ok) { fails++; console.log(`FAIL ${label.padEnd(20)} ${method} ${path} -> ${got} (want ${want})`); }
}
console.log(fails ? `\n${fails} failing route checks` : `\nall ${publicRoutes.length + authedRoutes.length} route checks passed`);
process.exit(fails ? 1 : 0);
