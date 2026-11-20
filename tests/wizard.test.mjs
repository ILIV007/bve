// bve hosted wizard — tests against a mocked Cloudflare API. Agent: Rick
// Run `npm run build:wizard` first (generates wizard-hosted/panel-bundle.js),
// then `npm run test:wizard`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { verifyToken, install, decodePanelCode, API } from '../wizard-hosted/installer.js';
import worker from '../wizard-hosted/index.js';
import { verifyPassword } from '../src/auth.js';

const TOKEN = 'TESTTOKEN-123456';
const PANEL_SRC = '/* panel bundle marker */ export default { fetch() {} };';
const PANEL_CODE = gzipSync(Buffer.from(PANEL_SRC, 'utf8')).toString('base64');

function makeCfMock({ existingConfig = null, panelDownUntilRecreate = false } = {}) {
  const calls = [];
  const store = { config: existingConfig, scriptMeta: null, scriptCode: null, probes: 0, scriptPuts: 0, deleted: false, recreated: false, panelDownUntilRecreate };
  const ok = (result) => new Response(JSON.stringify({ success: true, result, errors: [], messages: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
  const fetchImpl = async (url, opts = {}) => {
    const u = String(url);
    calls.push({ url: u, method: opts.method || 'GET', auth: (opts.headers && (opts.headers.authorization || opts.headers.Authorization)) || null });
    if (u.startsWith('https://bve.tester.workers.dev')) {
      // Panel self-check probe: must NEVER carry the visitor token.
      assert.equal((opts.headers && (opts.headers.authorization || opts.headers.Authorization)) || null, null);
      store.probes++;
      const down = store.panelDownUntilRecreate && !store.recreated;
      return new Response(down ? 'error code: 1101' : '<html>login</html>', { status: down ? 500 : 200 });
    }
    assert.ok(u.startsWith(API), 'installer must only call api.cloudflare.com, got: ' + u);
    const path = u.slice(API.length);
    if (path === '/user/tokens/verify') return ok({ id: 'tok', status: 'active' });
    if (path.startsWith('/accounts?')) return ok([{ id: 'acc1', name: 'Test Account' }]);
    if (path === '/accounts/acc1/storage/kv/namespaces?per_page=100') return ok(store.config ? [{ id: 'ns1', title: 'BVE_STORE' }] : []);
    if (path === '/accounts/acc1/storage/kv/namespaces' && opts.method === 'POST') return ok({ id: 'ns1', title: 'BVE_STORE' });
    if (path === '/accounts/acc1/storage/kv/namespaces/ns1/values/config' && (opts.method || 'GET') === 'GET') {
      if (!store.config) return new Response(JSON.stringify({ success: false, errors: [{ code: 10009, message: 'key not found' }] }), { status: 404 });
      return new Response(JSON.stringify(store.config), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (path === '/accounts/acc1/storage/kv/namespaces/ns1/values/config' && opts.method === 'PUT') {
      store.config = JSON.parse(opts.body);
      return new Response(JSON.stringify({ success: true, result: null }), { status: 200 });
    }
    if (path === '/accounts/acc1/workers/scripts/bve' && opts.method === 'PUT') {
      store.scriptPuts++;
      if (store.deleted) store.recreated = true;
      const meta = opts.body.get('metadata');
      store.scriptMeta = JSON.parse(await meta.text());
      store.scriptCode = await opts.body.get('worker.js').text();
      return ok({ id: 'bve' });
    }
    if (path === '/accounts/acc1/workers/scripts/bve' && opts.method === 'DELETE') {
      store.deleted = true;
      return ok({ id: 'bve' });
    }
    if (path === '/accounts/acc1/workers/scripts/bve/subdomain' && opts.method === 'POST') return ok({ enabled: true });
    if (path === '/accounts/acc1/workers/subdomain') return ok({ subdomain: 'tester' });
    throw new Error('mock: unhandled ' + (opts.method || 'GET') + ' ' + path);
  };
  return { fetchImpl, calls, store };
}

async function withMock(mock, fn) {
  const orig = globalThis.fetch;
  globalThis.fetch = mock.fetchImpl;
  try { return await fn(); } finally { globalThis.fetch = orig; }
}

test('wizard: panel bundle gzip+base64 roundtrips through decodePanelCode', async () => {
  assert.equal(await decodePanelCode(PANEL_CODE), PANEL_SRC);
});

test('wizard: verifyToken lists accounts, token only sent to the CF API', async () => {
  const mock = makeCfMock();
  const accounts = await withMock(mock, () => verifyToken(TOKEN));
  assert.deepEqual(accounts, [{ id: 'acc1', name: 'Test Account' }]);
  assert.ok(mock.calls.length >= 2);
  for (const c of mock.calls) assert.equal(c.auth, 'Bearer ' + TOKEN);
});

test('wizard: fresh install seeds config, uploads bound Worker, returns one-time password', async () => {
  const mock = makeCfMock();
  const logs = [];
  const r = await withMock(mock, () => install(TOKEN, 'acc1', { adminUser: 'admin', adminPassword: '' }, PANEL_CODE, (m) => logs.push(m)));
  assert.equal(r.updated, false);
  assert.ok(r.adminPassword && r.adminPassword.length >= 10);
  const cfg = mock.store.config;
  assert.ok(cfg && cfg.securePath && cfg.jwtSecret && cfg.uuid);
  assert.equal(r.panelUrl, `https://bve.tester.workers.dev/${cfg.securePath}/`);
  assert.ok(await verifyPassword(r.adminPassword, cfg.adminPassSalt, cfg.adminPassHash));
  assert.equal(mock.store.scriptMeta.bindings[0].namespace_id, 'ns1');
  assert.equal(mock.store.scriptMeta.bindings[0].name, 'BVE_STORE');
  assert.ok(mock.store.scriptCode.includes('panel bundle marker'));
  assert.ok(!JSON.stringify(r).includes(TOKEN), 'token must never be echoed in the result');
});

test('wizard: update install keeps existing config and credentials', async () => {
  const existing = { securePath: 'keepme1234567890', jwtSecret: 's', adminUser: 'admin', adminPassSalt: 'aa', adminPassHash: 'bb', uuid: 'u' };
  const mock = makeCfMock({ existingConfig: existing });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, () => {}));
  assert.equal(r.updated, true);
  assert.equal(r.adminPassword, null);
  assert.equal(mock.store.config.securePath, 'keepme1234567890');
  assert.equal(r.panelUrl, 'https://bve.tester.workers.dev/keepme1234567890/');
});

test('wizard: install self-heals a 1101 first upload via delete + re-upload', async () => {
  const mock = makeCfMock({ panelDownUntilRecreate: true });
  const logs = [];
  const r = await withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, (m) => logs.push(m)));
  assert.equal(mock.store.deleted, true);
  assert.equal(mock.store.scriptPuts, 2);
  assert.equal(r.probeStatus, 200);
  assert.ok(logs.some((l) => l.includes('recreating')));
});

test('wizard worker: GET / serves the page with the token-privacy line', async () => {
  const res = await worker.fetch(new Request('https://bve-wizard.example/'));
  assert.equal(res.status, 200);
  const body = await res.text();
  assert.ok(body.includes('bve'));
  assert.ok(body.includes('never stored'));
  assert.ok(body.includes('api.cloudflare.com'));
});

test('wizard worker: POST /api/verify + /api/install run the full flow', async () => {
  const mock = makeCfMock();
  await withMock(mock, async () => {
    const v = await worker.fetch(new Request('https://bve-wizard.example/api/verify', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: TOKEN }),
    }));
    const vj = await v.json();
    assert.equal(vj.ok, true);
    assert.equal(vj.accounts[0].id, 'acc1');

    const i = await worker.fetch(new Request('https://bve-wizard.example/api/install', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: TOKEN, accountId: 'acc1', adminUser: 'admin', adminPassword: '' }),
    }));
    const ij = await i.json();
    assert.equal(ij.ok, true, ij.error || '');
    assert.ok(ij.panelUrl.startsWith('https://bve.tester.workers.dev/'));
    assert.ok(ij.adminPassword);
    assert.ok(!JSON.stringify(ij).includes(TOKEN));
  });
  for (const c of mock.calls) {
    if (c.auth) assert.ok(c.url.startsWith(API), 'token must only ever go to api.cloudflare.com');
    else assert.ok(c.url.startsWith(API) || c.url.startsWith('https://bve.tester.workers.dev'), 'unexpected unauthenticated call: ' + c.url);
  }
});

test('wizard worker: rejects missing token and unknown routes', async () => {
  const bad = await worker.fetch(new Request('https://bve-wizard.example/api/verify', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}),
  }));
  assert.equal((await bad.json()).ok, false);
  const nf = await worker.fetch(new Request('https://bve-wizard.example/nope'));
  assert.equal(nf.status, 404);
});
