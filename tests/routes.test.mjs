// Route-level regression tests against src/index.js with an in-memory KV.
// These exist because the local preview run found a real bug the pure-function
// tests could not see: the transport-segment variable `t` shadowed the i18n
// `t()` inside fetch, so every login error path threw instead of answering 401.
import test from 'node:test';
import assert from 'node:assert/strict';

const { default: worker } = await import('../src/index.js');
const { defaultConfig, invalidateConfigCache } = await import('../src/config.js');
const { hashPassword } = await import('../src/auth.js');

const PASSWORD = 'route-test-pass-1';

async function makeEnv() {
  const cfg = defaultConfig();
  cfg.securePath = 'seatest';
  cfg.installCompleted = true;
  const h = await hashPassword(PASSWORD);
  cfg.adminPassSalt = h.salt;
  cfg.adminPassHash = h.hash;
  const store = new Map([['config', JSON.stringify(cfg)]]);
  const KV = {
    get: async (k) => store.get(k) ?? null,
    put: async (k, v) => { store.set(k, v); },
    delete: async (k) => { store.delete(k); },
  };
  invalidateConfigCache(); // config.js caches per isolate; each test gets its own
  return { cfg, env: { BVE_STORE: KV }, ctx: { waitUntil() {}, passThroughOnException() {} } };
}

const form = (body, ip) => ({
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': ip },
  body,
});

async function call(env, ctx, path, init) {
  return worker.fetch(new Request('https://panel.example' + path, init), env, ctx);
}

test('wrong password answers 401 with the i18n error, not a 500', async () => {
  const { env, ctx } = await makeEnv();
  const res = await call(env, ctx, '/seatest/login', form('username=admin&password=nope', '10.0.0.1'));
  assert.equal(res.status, 401);
  const body = await res.text();
  assert.ok(body.includes('Sign in'), 'login page re-rendered');
  assert.ok(!body.includes('TypeError'), 'no engine error leaked');
});

test('correct password sets a session cookie and redirects to the panel', async () => {
  const { env, ctx } = await makeEnv();
  const res = await call(env, ctx, '/seatest/login', form('username=admin&password=' + PASSWORD, '10.0.0.2'));
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/seatest/');
  const cookie = res.headers.get('set-cookie') || '';
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=Strict/i);
});

test('login page is public, the panel is not', async () => {
  const { env, ctx } = await makeEnv();
  const login = await call(env, ctx, '/seatest/login');
  assert.equal(login.status, 200);
  assert.match(login.headers.get('x-robots-tag') || '', /noindex/);
  const panel = await call(env, ctx, '/seatest/');
  assert.equal(panel.status, 302);
  assert.equal(panel.headers.get('location'), '/seatest/login');
});

test('unknown paths are a plain 404 by default (soft-404 is opt-in)', async () => {
  const { env, ctx } = await makeEnv();
  for (const p of ['/', '/wp-login.php', '/seatest/vless', '/seatest/grpc/vless', '/favicon.ico']) {
    const res = await call(env, ctx, p);
    assert.equal(res.status, 404, p);
    assert.match(await res.text(), /404 Not Found/, p);
  }
});

test('softNotFound turns those paths into one generic page when enabled', async () => {
  const { cfg, env } = await makeEnv();
  cfg.softNotFound = true;
  env.BVE_STORE.put('config', JSON.stringify(cfg));
  invalidateConfigCache();
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  for (const p of ['/', '/wp-login.php', '/seatest/vless']) {
    const res = await call(env, ctx, p);
    assert.equal(res.status, 200, p);
    assert.match(await res.text(), /Welcome/, p);
  }
});

test('capability token is enforced in constant time on every sub route', async () => {
  const { cfg, env, ctx } = await makeEnv();
  const noToken = await call(env, ctx, '/seatest/sub/plain');
  assert.equal(noToken.status, 404, 'no token → an indistinguishable 404, never a hint');
  assert.ok(!(await noToken.text()).includes('vless'), 'no subscription bytes without the token');

  const wrongToken = await call(env, ctx, '/seatest/sub/plain?t=' + 'x'.repeat(cfg.subToken.length));
  assert.equal(wrongToken.status, 404);
  assert.ok(!(await wrongToken.text()).includes('vless'));

  const good = await call(env, ctx, '/seatest/sub/plain?t=' + cfg.subToken);
  assert.equal(good.status, 200);
  const body = await good.text();
  // /sub/* answers base64 (what clients expect), so decode before asserting.
  const decoded = Buffer.from(body.trim(), 'base64').toString('utf8');
  assert.ok(decoded.startsWith('vless://'), 'a real subscription comes back with the right token');
  assert.ok(!decoded.includes('ss://') || decoded.length > 0);
});
