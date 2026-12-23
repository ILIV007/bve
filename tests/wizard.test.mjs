// bve hosted wizard — tests against a mocked Cloudflare API. Agent: Rick
// Run `npm run build:wizard` first (generates wizard-hosted/panel-bundle.js),
// then `npm run test:wizard`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { verifyToken, install, resetAdminPassword, decodePanelCode, API, resourceNames } from '../wizard-hosted/installer.js';
import { defaultConfig } from '../src/config.js';
import worker, { __resetApiRateLimits } from '../wizard-hosted/index.js';
import { verifyPassword } from '../src/auth.js';

const TOKEN = 'TESTTOKEN-123456';
// v1.5.0: resources are named per account — tests derive the same token.
const RN = resourceNames('acc1');
const HOST = `${RN.script}.tester.workers.dev`;
const PANEL_SRC = '/* panel bundle marker */ export default { fetch() {} };';
const PANEL_CODE = gzipSync(Buffer.from(PANEL_SRC, 'utf8')).toString('base64');

function makeCfMock({ existingConfig = null, panelDownUntilRecreate = false, panelDownTimes = 0, panelDownAlways = false, noSubdomain = false, pagesDownAlways = false, kvPaginate = false, configGetRaw = undefined, pagesCreateTaken = false, pagesCreateFails = null, pagesCreateStatus = 403, pagesGetFails = null, pagesGetStatus = 403, pagesBareSubdomain = false, verifyFails = false, slowProbeMs = 0, tamperConfigOnScriptPut = null } = {}) {
  const calls = [];
  const store = { config: existingConfig, scriptMeta: null, scriptCode: null, probes: 0, scriptPuts: 0, deleted: false, recreated: false, panelDownUntilRecreate, panelDownTimes, panelDownAlways, noSubdomain, pagesDownAlways, kvPaginate, configGetRaw, pagesCreateTaken, pagesCreateFails, pagesCreateStatus, pagesGetFails, pagesGetStatus, pagesBareSubdomain, verifyFails, slowProbeMs, tamperConfigOnScriptPut, schedules: null, subdomainCreated: null, pagesProject: null, pagesPatch: null, pagesDeployment: null, pagesCreates: 0 };
  const ok = (result) => new Response(JSON.stringify({ success: true, result, errors: [], messages: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
  const fetchImpl = async (url, opts = {}) => {
    const u = String(url);
    calls.push({ url: u, method: opts.method || 'GET', auth: (opts.headers && (opts.headers.authorization || opts.headers.Authorization)) || null });
    if (u.startsWith(`https://${RN.script}.`) && u.includes('.workers.dev')) {
      // Panel self-check probe: must NEVER carry the visitor token.
      assert.equal((opts.headers && (opts.headers.authorization || opts.headers.Authorization)) || null, null);
      const n = ++store.probes;
      // v1.4.2 (L6): a slow probe keeps an install in flight long
      // enough for a concurrent-install test to observe it.
      if (store.slowProbeMs) await new Promise((r) => setTimeout(r, store.slowProbeMs));
      const down = (store.panelDownUntilRecreate && !store.recreated) || (store.panelDownTimes && n <= store.panelDownTimes) || store.panelDownAlways;
      return new Response(down ? 'error code: 1101' : '<html>login</html>', { status: down ? 500 : 200 });
    }
    if (/^https:\/\/[a-z0-9-]+\.pages\.dev/.test(u)) {
      assert.equal((opts.headers && (opts.headers.authorization || opts.headers.Authorization)) || null, null);
      return new Response(null, { status: store.pagesDownAlways ? 500 : 302, headers: { location: '/x/login' } });
    }
    assert.ok(u.startsWith(API), 'installer must only call api.cloudflare.com, got: ' + u);
    const path = u.slice(API.length);
    if (path === '/user/tokens/verify') {
      if (store.verifyFails) return new Response(JSON.stringify({ success: false, errors: [{ code: 9109, message: 'Invalid token' }] }), { status: 401 });
      return ok({ id: 'tok', status: 'active' });
    }
    if (path.startsWith('/accounts?')) {
      if (store.verifyFails) return new Response(JSON.stringify({ success: false, errors: [{ code: 9109, message: 'Invalid token' }] }), { status: 401 });
      return ok([{ id: 'acc1', name: 'Test Account' }]);
    }
    if (path.startsWith('/accounts/acc1/storage/kv/namespaces?')) {
      const page = Number(new URL(u).searchParams.get('page') || 1);
      if (store.kvPaginate && page === 1) return ok(Array.from({ length: 100 }, (_, i) => ({ id: 'ns-x' + i, title: 'OTHER-' + i })));
      return ok(store.config ? [{ id: 'ns1', title: RN.kvTitle }] : []);
    }
    if (path === '/accounts/acc1/storage/kv/namespaces' && opts.method === 'POST') return ok({ id: 'ns1', title: RN.kvTitle });
    if (path === '/accounts/acc1/storage/kv/namespaces/ns1/values/config' && (opts.method || 'GET') === 'GET') {
      if (store.configGetRaw !== undefined) return new Response(store.configGetRaw, { status: 200, headers: { 'content-type': 'application/json' } });
      if (!store.config) return new Response(JSON.stringify({ success: false, errors: [{ code: 10009, message: 'key not found' }] }), { status: 404 });
      return new Response(JSON.stringify(store.config), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (path === '/accounts/acc1/storage/kv/namespaces/ns1/values/config' && opts.method === 'PUT') {
      store.config = JSON.parse(opts.body);
      return new Response(JSON.stringify({ success: true, result: null }), { status: 200 });
    }
    if (path === '/accounts/acc1/workers/scripts/' + RN.script && opts.method === 'PUT') {
      store.scriptPuts++;
      if (store.deleted) store.recreated = true;
      // v1.4.2 (L6): simulate a concurrent writer (e.g. a password
      // reset) changing the stored config mid-install, after the seed
      // PUT and before the install's final PUT.
      if (store.tamperConfigOnScriptPut && store.config) Object.assign(store.config, store.tamperConfigOnScriptPut);
      const meta = opts.body.get('metadata');
      store.scriptMeta = JSON.parse(await meta.text());
      store.scriptCode = await opts.body.get('worker.js').text();
      return ok({ id: RN.script });
    }
    if (path === '/accounts/acc1/workers/scripts/' + RN.script && opts.method === 'DELETE') {
      store.deleted = true;
      return ok({ id: RN.script });
    }
    if (path === '/accounts/acc1/workers/scripts/' + RN.script + '/subdomain' && opts.method === 'POST') {
      // v1.4.1 (C1): the real API fails this call when the account has
      // no workers.dev subdomain — the old mock returned OK and hid
      // the ordering bug.
      if (store.noSubdomain && !store.subdomainCreated) return new Response(JSON.stringify({ success: false, errors: [{ code: 10007, message: 'You do not have a workers.dev subdomain' }] }), { status: 400 });
      return ok({ enabled: true });
    }
    if (path === '/accounts/acc1/workers/scripts/' + RN.script + '/schedules' && opts.method === 'PUT') { store.schedules = JSON.parse(opts.body); return ok({ schedules: store.schedules }); }
    if (path === '/accounts/acc1/workers/scripts/' + RN.script + '/schedules' && (opts.method || 'GET') === 'GET') return ok({ schedules: store.schedules || [] });
    if (path === '/accounts/acc1/workers/subdomain' && (opts.method || 'GET') === 'GET') {
      if (store.noSubdomain && !store.subdomainCreated) return new Response(JSON.stringify({ success: false, errors: [{ code: 10007, message: 'You do not have a workers.dev subdomain' }] }), { status: 400 });
      return ok({ subdomain: store.subdomainCreated || 'tester' });
    }
    if (path === '/accounts/acc1/workers/subdomain' && opts.method === 'PUT') {
      store.subdomainCreated = JSON.parse(opts.body).subdomain;
      return ok({ subdomain: store.subdomainCreated });
    }
    if (path === '/accounts/acc1/pages/projects' && opts.method === 'POST') {
      store.pagesCreates++;
      if (store.pagesCreateTaken && store.pagesCreates === 1) {
        return new Response(JSON.stringify({ success: false, errors: [{ code: 8000007, message: 'Project name already exists' }] }), { status: 409 });
      }
      if (store.pagesCreateFails) {
        return new Response(JSON.stringify({ success: false, errors: [{ code: 8000000, message: store.pagesCreateFails }] }), { status: store.pagesCreateStatus });
      }
      store.pagesProject = JSON.parse(opts.body);
      return ok({ name: store.pagesProject.name, subdomain: store.pagesProject.name + '.pages.dev' });
    }
    if (path.startsWith('/accounts/acc1/pages/projects/')) {
      const rest = path.slice('/accounts/acc1/pages/projects/'.length);
      const [projName, ...tail] = rest.split('/');
      if (tail.length === 0 && (opts.method || 'GET') === 'GET') {
        if (store.pagesGetFails) return new Response(JSON.stringify({ success: false, errors: [{ code: 9109, message: store.pagesGetFails }] }), { status: store.pagesGetStatus });
        if (!store.pagesProject || store.pagesProject.name !== projName) return new Response(JSON.stringify({ success: false, errors: [{ code: 8000002, message: 'Project not found' }] }), { status: 404 });
        return ok({ name: projName, subdomain: store.pagesBareSubdomain ? projName : projName + '.pages.dev' });
      }
      if (tail.length === 0 && opts.method === 'PATCH') { store.pagesPatch = JSON.parse(opts.body); return ok({ name: projName, subdomain: projName + '.pages.dev' }); }
      if (tail.join('/') === 'deployments' && opts.method === 'POST') {
        // v1.4.2 (L6): same mid-install tamper hook as the Worker
        // script PUT above, for the Pages deploy path.
        if (store.tamperConfigOnScriptPut && store.config) Object.assign(store.config, store.tamperConfigOnScriptPut);
        store.pagesDeployment = { manifest: opts.body.get('manifest'), code: await opts.body.get('_worker.js').text() };
        return ok({ id: 'dep1' });
      }
    }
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
  assert.equal(r.panelUrl, `https://${HOST}/${cfg.securePath}/`);
  assert.ok(await verifyPassword(r.adminPassword, cfg.adminPassSalt, cfg.adminPassHash));
  assert.equal(mock.store.scriptMeta.bindings[0].namespace_id, 'ns1');
  assert.equal(mock.store.scriptMeta.bindings[0].name, RN.kvBinding);
  assert.ok(mock.store.scriptCode.includes('panel bundle marker'));
  assert.ok(!JSON.stringify(r).includes(TOKEN), 'token must never be echoed in the result');
});

test('wizard: update install keeps existing config and credentials', async () => {
  const existing = { securePath: 'keepme1234567890', jwtSecret: 's', adminUser: 'admin', adminPassSalt: 'aa', adminPassHash: 'bb', uuid: 'u', installCompleted: true };
  const mock = makeCfMock({ existingConfig: existing });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, () => {}));
  assert.equal(r.updated, true);
  assert.equal(r.adminPassword, null);
  assert.equal(mock.store.config.securePath, 'keepme1234567890');
  assert.equal(mock.store.config.installCompleted, true);
  assert.equal(mock.store.config.updateToken, TOKEN, 'update token refreshed on re-install (B6)');
  assert.equal(r.panelUrl, `https://${HOST}/keepme1234567890/`);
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

test('wizard worker: GET / serves the v1.4 page (token link, terminal, targets, version)', async () => {
  const res = await worker.fetch(new Request('https://bve-wizard.example/'));
  assert.equal(res.status, 200);
  const body = await res.text();
  assert.ok(body.length > 5000, 'wizard page renders');
  // B6: the wizard host itself stores nothing — no tokens, no accounts,
  // no logs. The token is saved only inside the visitor's own panel KV.
  assert.ok(body.includes('wizard itself stores nothing'), 'privacy statement present');
  assert.ok(body.includes('your own panel'), 'token storage explained precisely (B6)');
  assert.ok(body.includes('id="tokenLink" href="https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys='), 'token link pre-fill is in the static href, not JS-only');
  assert.ok(!body.includes("innerHTML = r.accounts.map"), 'account options are not built via innerHTML (M4)');
  assert.ok(body.includes("document.createElement('option')"), 'account options built via DOM textContent/value (M4)');
  assert.ok(body.includes('install request failed'), 'non-NDJSON install errors are surfaced');
  assert.ok(body.includes('not answering'), 'dead-panel warning rendered instead of a success box (M1)');
  assert.ok(body.includes('https://dash.cloudflare.com/profile/api-tokens'), 'quick token link');
  assert.ok(body.includes('pre-filled'), 'ready-made token link');
  assert.ok(body.includes('workers_kv_storage'), 'template pre-fills the 3 least-privilege permissions');
  assert.ok(body.includes('id="term"'), 'terminal console');
  assert.ok(!body.includes('id="progBar"'), 'no leftover progress bar element');
  assert.ok(body.includes('value="pages"'), 'worker/pages target selector');
  const { VERSION } = await import('../src/config.js');
  assert.ok(body.includes('v' + VERSION), 'wizard shows the version it installs');
  assert.ok(res.headers.get('content-security-policy'), 'CSP header present');
  assert.ok(res.headers.get('strict-transport-security'), 'HSTS header present (v1.4.1)');
});

async function readNdjson(res) {
  const text = await res.text();
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

test('wizard worker: POST /api/verify + /api/install stream the full flow as NDJSON', async () => {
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
    assert.match(i.headers.get('content-type'), /ndjson/);
    const events = await readNdjson(i);
    const result = events.find((e) => e.type === 'result');
    assert.ok(result && result.ok, 'result event streamed');
    assert.equal(result.target, 'worker');
    assert.ok(result.panelUrl.startsWith(`https://${HOST}/`));
    assert.ok(result.adminPassword);
    assert.ok(events.filter((e) => e.type === 'log').length >= 6, 'terminal lines streamed from real installer logs');
    assert.ok(events.some((e) => e.type === 'log' && /Auto-update is off, so no schedule was installed/.test(e.msg)), 'the skipped cron step is narrated, not silent');
    assert.ok(!JSON.stringify(events).includes(TOKEN), 'token never echoed in the stream');
    assert.equal(mock.store.schedules, null, 'v1.5.2: no cron is planted while auto-update is off');
    assert.deepEqual(mock.store.config.deploy, { target: 'worker', accountId: 'acc1', script: RN.script, kvBinding: RN.kvBinding });
    assert.equal(mock.store.config.updateToken, TOKEN, 'visitor token saved into the panel KV (B6)');
    assert.equal(mock.store.config.installCompleted, true, 'install marked complete at the end (B3)');
  });
  for (const c of mock.calls) {
    if (c.auth) assert.ok(c.url.startsWith(API), 'token must only ever go to api.cloudflare.com');
    else assert.ok(c.url.startsWith(API) || c.url.startsWith(`https://${HOST}`), 'unexpected unauthenticated call: ' + c.url);
  }
});

test('wizard: pages install creates the project with the KV binding and deploys _worker.js', async () => {
  const mock = makeCfMock();
  const logs = [];
  const r = await withMock(mock, () => install(TOKEN, 'acc1', { adminUser: 'admin', target: 'pages' }, PANEL_CODE, (m) => logs.push(m)));
  assert.equal(r.target, 'pages');
  assert.equal(r.project, RN.project);
  assert.equal(r.panelUrl, `https://${RN.project}.pages.dev/${mock.store.config.securePath}/`);
  assert.ok(logs.some((l) => /Pages project/.test(l)), 'pages steps narrated to the terminal');
  assert.equal(mock.store.pagesProject.deployment_configs.production.kv_namespaces[RN.kvBinding].namespace_id, 'ns1');
  assert.equal(mock.store.pagesDeployment.manifest, '{}');
  assert.ok(mock.store.pagesDeployment.code.includes('panel bundle marker'));
  assert.deepEqual(mock.store.config.deploy, { target: 'pages', accountId: 'acc1', project: RN.project, kvBinding: RN.kvBinding });
  assert.equal(mock.store.scriptCode, null, 'no Worker script uploaded in pages mode');
  assert.ok(r.adminPassword && await verifyPassword(r.adminPassword, mock.store.config.adminPassSalt, mock.store.config.adminPassHash));
});

test('wizard: pages update mode reuses the project and re-attaches the binding', async () => {
  const mock = makeCfMock();
  await withMock(mock, () => install(TOKEN, 'acc1', { target: 'pages' }, PANEL_CODE, () => {}));
  const createsAfterFirst = mock.store.pagesCreates;
  mock.store.pagesPatch = null;
  const r2 = await withMock(mock, () => install(TOKEN, 'acc1', { target: 'pages' }, PANEL_CODE, () => {}));
  assert.equal(r2.updated, true);
  assert.equal(mock.store.pagesCreates, createsAfterFirst, 'no second project created');
  assert.ok(mock.store.pagesPatch, 'binding config refreshed via PATCH');
  assert.equal(mock.store.pagesPatch.deployment_configs.production.kv_namespaces[RN.kvBinding].namespace_id, 'ns1');
});

test('wizard worker: releases endpoints serve the manifest and the real bundle', async () => {
  const m = await worker.fetch(new Request('https://bve-wizard.example/releases/latest.json'));
  assert.equal(m.status, 200);
  const manifest = await m.json();
  const { VERSION } = await import('../src/config.js');
  assert.equal(manifest.version, VERSION);
  assert.equal(manifest.bundle, '/releases/panel.b64');
  // v1.4.1 (M10): the manifest must carry the bundle's SHA-256 (lowercase
  // hex of the decoded bundle code) — the panel refuses a manifest
  // without it, so the wizard must publish the real hash of the bundle
  // it actually serves, not a stale or placeholder value.
  assert.match(manifest.bundleSha256, /^[0-9a-f]{64}$/, 'bundleSha256 is lowercase hex SHA-256');
  const b = await worker.fetch(new Request('https://bve-wizard.example/releases/panel.b64'));
  assert.equal(b.status, 200);
  const code = await decodePanelCode((await b.text()).trim());
  assert.ok(code.length > 10000, 'served bundle decodes to the panel');
  assert.equal(manifest.bundleSha256, createHash('sha256').update(code, 'utf8').digest('hex'), 'manifest hash matches the served bundle');
});

test('wizard worker: rejects missing token and unknown routes', async () => {
  const bad = await worker.fetch(new Request('https://bve-wizard.example/api/verify', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}),
  }));
  assert.equal((await bad.json()).ok, false);
  const nf = await worker.fetch(new Request('https://bve-wizard.example/nope'));
  assert.equal(nf.status, 404);
});

test('wizard: incomplete install regenerates the admin password and shows it (B3)', async () => {
  // Config exists (seeded by a run that died before the success
  // screen) but has no installCompleted flag — the old code went
  // "credentials unchanged" and the password was lost.
  const existing = { securePath: 'unfinished12345678', jwtSecret: 's', adminUser: 'admin', adminPassSalt: 'aa', adminPassHash: 'bb', uuid: 'u' };
  const mock = makeCfMock({ existingConfig: existing });
  const logs = [];
  const r = await withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, (m) => logs.push(m)));
  assert.equal(r.updated, true, 'it is an update install');
  assert.ok(r.adminPassword && r.adminPassword.length >= 10, 'a fresh password is generated and returned');
  assert.ok(await verifyPassword(r.adminPassword, mock.store.config.adminPassSalt, mock.store.config.adminPassHash));
  assert.equal(mock.store.config.installCompleted, true);
  assert.ok(logs.some((l) => /never finished/.test(l)), 'terminal explains the regeneration');
});

test('wizard: fresh account without a workers.dev subdomain gets one claimed (B2)', async () => {
  const mock = makeCfMock({ noSubdomain: true });
  const logs = [];
  const r = await withMock(mock, () => install(TOKEN, 'acc1', { adminUser: 'admin', accountName: 'Test Account' }, PANEL_CODE, (m) => logs.push(m)));
  assert.ok(mock.store.subdomainCreated, 'installer claimed a subdomain via PUT');
  assert.equal(r.panelUrl, `https://${RN.script}.${mock.store.subdomainCreated}.workers.dev/${mock.store.config.securePath}/`);
  assert.equal(mock.store.config.installCompleted, true);
  assert.ok(logs.some((l) => /subdomain claimed/.test(l)));
});

test('wizard: probe retries before recreating — transient 500s do not trigger a rebuild (B4)', async () => {
  const mock = makeCfMock({ panelDownTimes: 2 });
  const logs = [];
  const r = await withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, (m) => logs.push(m)));
  assert.equal(mock.store.scriptPuts, 1, 'no recreate for a probe that heals on retry');
  assert.equal(mock.store.deleted, false);
  assert.equal(r.probeStatus, 200);
  assert.ok(logs.some((l) => /waiting a moment before retrying/.test(l)));
});

test('wizard worker: POST /api/reset-password regenerates the panel password (B3)', async () => {
  const mock = makeCfMock();
  await withMock(mock, async () => {
    await install(TOKEN, 'acc1', { adminUser: 'admin', adminPassword: '' }, PANEL_CODE, () => {});
    const res = await worker.fetch(new Request('https://bve-wizard.example/api/reset-password', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: TOKEN, accountId: 'acc1' }),
    }));
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.ok(j.adminPassword && j.adminPassword.length >= 10);
    assert.ok(await verifyPassword(j.adminPassword, mock.store.config.adminPassSalt, mock.store.config.adminPassHash));
    assert.ok(!JSON.stringify(j).includes(TOKEN), 'token never echoed');
  });
});

test('wizard worker: POST /api/reset-password finds BVE_STORE past page 1 (v1.4.1 pagination)', async () => {
  // kvPaginate: page 1 of the KV list is 100 unrelated namespaces, so
  // BVE_STORE only shows on page 2 — the old single-call list missed
  // it and misreported "no namespace, run the install first".
  const mock = makeCfMock({ kvPaginate: true });
  await withMock(mock, async () => {
    await install(TOKEN, 'acc1', { adminUser: 'admin', adminPassword: '' }, PANEL_CODE, () => {});
    const res = await worker.fetch(new Request('https://bve-wizard.example/api/reset-password', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: TOKEN, accountId: 'acc1' }),
    }));
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.ok(j.adminPassword && j.adminPassword.length >= 10);
    assert.ok(await verifyPassword(j.adminPassword, mock.store.config.adminPassSalt, mock.store.config.adminPassHash));
    assert.ok(!JSON.stringify(j).includes(TOKEN), 'token never echoed');
  });
});

test('wizard worker: http requests redirect to https (C)', async () => {
  const res = await worker.fetch(new Request('http://bve-wizard.w7x2q9v4.workers.dev/'));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://bve-wizard.w7x2q9v4.workers.dev/');
  const local = await worker.fetch(new Request('http://localhost:8787/'));
  assert.equal(local.status, 200, 'local dev over http is not redirected');
  // v1.4.1: a POST keeps its method and body — 308, not 301 (a 301
  // would turn it into a GET and drop the body).
  const post = await worker.fetch(new Request('http://bve-wizard.w7x2q9v4.workers.dev/api/verify', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: TOKEN }),
  }));
  assert.equal(post.status, 308);
  assert.equal(post.headers.get('location'), 'https://bve-wizard.w7x2q9v4.workers.dev/api/verify');
});

test('wizard: fresh account — subdomain is claimed BEFORE any route-enable call (C1)', async () => {
  const mock = makeCfMock({ noSubdomain: true });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', { adminUser: 'admin', accountName: 'Test Account' }, PANEL_CODE, () => {}));
  assert.ok(mock.store.subdomainCreated, 'subdomain claimed');
  const claimIdx = mock.calls.findIndex((c) => c.url.includes('/workers/subdomain') && c.method === 'PUT');
  const enableIdx = mock.calls.findIndex((c) => c.url.includes(`/workers/scripts/${RN.script}/subdomain`) && c.method === 'POST');
  assert.ok(claimIdx >= 0 && enableIdx >= 0, 'both the claim and the enable call happened');
  assert.ok(claimIdx < enableIdx, 'subdomain claimed before the enable POST (old order died here on fresh accounts)');
  assert.equal(r.probeStatus, 200);
});

test('wizard: self-heal keeps the weekly auto-update cron when auto-update is on (C2)', async () => {
  // v1.5.2: the cron is only installed for a config that has autoUpdate on, so
  // this heal test seeds one. A default install plants no schedule at all.
  const seed = { ...defaultConfig(), securePath: 'healpath1', autoUpdate: true, installCompleted: true };
  const mock = makeCfMock({ panelDownUntilRecreate: true, existingConfig: seed });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, () => {}));
  assert.equal(mock.store.deleted, true, 'heal happened');
  assert.equal(r.probeStatus, 200);
  assert.deepEqual(mock.store.schedules, [{ cron: '17 4 * * 1' }], 'schedules present after the heal (auto-update was on)');
  const scriptPuts = mock.calls.map((c, i) => ({ ...c, i })).filter((c) => c.url.endsWith(`/workers/scripts/${RN.script}`) && c.method === 'PUT');
  const schedPut = mock.calls.findIndex((c) => c.url.includes(`/scripts/${RN.script}/schedules`) && c.method === 'PUT');
  assert.ok(schedPut > scriptPuts[scriptPuts.length - 1].i, 'schedules applied after the recreate upload');
});

test('wizard: install fails loudly when the panel never answers (M1, worker)', async () => {
  const mock = makeCfMock({ panelDownAlways: true });
  await assert.rejects(
    withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, () => {})),
    /did not answer/i,
  );
  assert.ok(!mock.store.config.installCompleted, 'failed install is not marked complete');
});

test('wizard: install fails loudly when the Pages panel never answers (M1, pages)', async () => {
  const mock = makeCfMock({ pagesDownAlways: true });
  await assert.rejects(
    withMock(mock, () => install(TOKEN, 'acc1', { target: 'pages' }, PANEL_CODE, () => {})),
    /did not answer/i,
  );
  assert.ok(!mock.store.config.installCompleted, 'failed install is not marked complete');
});

test('wizard: pages fallback name is persisted on a completed update install (M2)', async () => {
  const existing = { securePath: 'keepme1234567890', jwtSecret: 's', adminUser: 'admin', adminPassSalt: 'aa', adminPassHash: 'bb', uuid: 'u', installCompleted: true };
  const mock = makeCfMock({ existingConfig: existing, pagesCreateTaken: true });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', { target: 'pages' }, PANEL_CODE, () => {}));
  assert.equal(r.updated, true);
  assert.ok(r.project && r.project.startsWith(RN.project + '-'), 'fell back to a suffixed project name, got: ' + r.project);
  assert.equal(mock.store.config.deploy.project, r.project, 'recorded deploy target matches the real project');
  assert.deepEqual(mock.store.config.deploy, { target: 'pages', accountId: 'acc1', project: r.project, kvBinding: RN.kvBinding });
  assert.equal(mock.store.config.installCompleted, true);
});

test('wizard: corrupt KV config is never overwritten — install fails instead (M3)', async () => {
  const good = { securePath: 'keepme1234567890', jwtSecret: 's', adminUser: 'admin', adminPassSalt: 'aa', adminPassHash: 'bb', uuid: 'u', installCompleted: true };
  const mock = makeCfMock({ existingConfig: good, configGetRaw: '{"totally": "not a panel config"}' });
  await assert.rejects(
    withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, () => {})),
    /corrupt/i,
  );
  assert.deepEqual(mock.store.config, good, 'stored config untouched');
});

test('wizard: unparseable KV config is never overwritten (M3)', async () => {
  const good = { securePath: 'keepme1234567890', jwtSecret: 's', adminUser: 'admin', adminPassSalt: 'aa', adminPassHash: 'bb', uuid: 'u', installCompleted: true };
  const mock = makeCfMock({ existingConfig: good, configGetRaw: 'not-json{{{' });
  await assert.rejects(
    withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, () => {})),
    /not valid JSON/i,
  );
  assert.deepEqual(mock.store.config, good, 'stored config untouched');
});

test('wizard: KV namespace past the first 100 is found, not duplicated (ensureKv pagination)', async () => {
  const existing = { securePath: 'keepme1234567890', jwtSecret: 's', adminUser: 'admin', adminPassSalt: 'aa', adminPassHash: 'bb', uuid: 'u', installCompleted: true };
  const mock = makeCfMock({ existingConfig: existing, kvPaginate: true });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, () => {}));
  assert.equal(r.probeStatus, 200);
  assert.ok(mock.calls.some((c) => c.url.includes('storage/kv/namespaces?per_page=100&page=2')), 'second page was read');
  assert.equal(mock.calls.filter((c) => c.method === 'POST' && c.url.endsWith('/storage/kv/namespaces')).length, 0, 'no duplicate namespace created');
  assert.equal(mock.store.scriptMeta.bindings[0].namespace_id, 'ns1', 'used the existing KV namespace');
});

test('wizard: pages deploy tolerates a bare subdomain value (no dot)', async () => {
  const mock = makeCfMock({ pagesBareSubdomain: true });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', { target: 'pages' }, PANEL_CODE, () => {}));
  assert.equal(r.panelUrl, `https://${RN.project}.pages.dev/${mock.store.config.securePath}/`);
});

test('wizard: pages create failure that is not a name collision is surfaced, not retried', async () => {
  const mock = makeCfMock({ pagesCreateFails: 'Permission denied', pagesCreateStatus: 403 });
  await assert.rejects(
    withMock(mock, () => install(TOKEN, 'acc1', { target: 'pages' }, PANEL_CODE, () => {})),
    /Permission denied/i,
  );
  assert.equal(mock.store.pagesCreates, 1, 'no suffixed retry after a non-collision failure');
});

test('wizard: pages project lookup failure is not misreported as "not there yet"', async () => {
  const mock = makeCfMock({ pagesGetFails: 'Forbidden', pagesGetStatus: 403 });
  await assert.rejects(
    withMock(mock, () => install(TOKEN, 'acc1', { target: 'pages' }, PANEL_CODE, () => {})),
    /Forbidden/i,
  );
  assert.equal(mock.store.pagesCreates, 0, 'never fell through to create');
});

test('wizard worker: API errors return 4xx, not 200', async () => {
  const bad = await worker.fetch(new Request('https://bve-wizard.example/api/verify', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}),
  }));
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).ok, false);
  const mock = makeCfMock({ verifyFails: true });
  await withMock(mock, async () => {
    const v = await worker.fetch(new Request('https://bve-wizard.example/api/verify', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: TOKEN }),
    }));
    assert.equal(v.status, 401);
    assert.equal((await v.json()).ok, false);
    const rp = await worker.fetch(new Request('https://bve-wizard.example/api/reset-password', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: TOKEN, accountId: 'acc1' }),
    }));
    assert.equal(rp.status, 400);
    assert.equal((await rp.json()).ok, false);
  });
  const noAcct = await worker.fetch(new Request('https://bve-wizard.example/api/install', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: TOKEN }),
  }));
  assert.equal(noAcct.status, 400);
  assert.equal((await noAcct.json()).error, 'account required');
});

// ---- v1.4.2 ----

test('wizard: password reset through the wizard rotates the JWT secret (H3)', async () => {
  const mock = makeCfMock();
  await withMock(mock, async () => {
    await install(TOKEN, 'acc1', { adminUser: 'admin', adminPassword: '' }, PANEL_CODE, () => {});
    const before = mock.store.config.jwtSecret;
    assert.ok(before && before.length >= 30, 'seeded secret present');
    const r = await resetAdminPassword(TOKEN, 'acc1');
    assert.ok(r.adminPassword && r.adminPassword.length >= 10);
    assert.ok(await verifyPassword(r.adminPassword, mock.store.config.adminPassSalt, mock.store.config.adminPassHash));
    assert.notEqual(mock.store.config.jwtSecret, before, 'jwtSecret rotated so pre-reset sessions die');
    assert.ok(mock.store.config.jwtSecret && mock.store.config.jwtSecret.length >= 30);
  });
});

test('wizard: incomplete-install password regeneration also rotates the JWT secret (H3)', async () => {
  const existing = { securePath: 'unfinished12345678', jwtSecret: 'old-secret', adminUser: 'admin', adminPassSalt: 'aa', adminPassHash: 'bb', uuid: 'u' };
  const mock = makeCfMock({ existingConfig: existing });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, () => {}));
  assert.ok(r.adminPassword && r.adminPassword.length >= 10);
  assert.notEqual(mock.store.config.jwtSecret, 'old-secret', 'B3 regeneration rotates jwtSecret (H3)');
  assert.ok(await verifyPassword(r.adminPassword, mock.store.config.adminPassSalt, mock.store.config.adminPassHash));
});

test('wizard worker: /api/verify is rate-limited per IP (L5)', async () => {
  const mock = makeCfMock();
  await withMock(mock, async () => {
    __resetApiRateLimits();
    const ip = '203.0.113.10';
    const call = (cfIp) => worker.fetch(new Request('https://bve-wizard.example/api/verify', {
      method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': cfIp },
      body: JSON.stringify({ token: TOKEN }),
    }));
    for (let i = 0; i < 10; i++) {
      const res = await call(ip);
      assert.equal(res.status, 200, 'verify #' + (i + 1) + ' allowed');
      await res.json();
    }
    const limited = await call(ip);
    assert.equal(limited.status, 429);
    assert.match((await limited.json()).error, /too many requests/);
    // A different IP is unaffected by the first IP's limit.
    const other = await call('203.0.113.99');
    assert.equal(other.status, 200);
    await other.json();
  });
});

test('wizard worker: /api/install is rate-limited per IP (L5)', async () => {
  const mock = makeCfMock();
  await withMock(mock, async () => {
    __resetApiRateLimits();
    const ip = '203.0.113.11';
    const call = () => worker.fetch(new Request('https://bve-wizard.example/api/install', {
      method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
      body: JSON.stringify({ token: TOKEN, accountId: 'acc1', adminUser: 'admin', adminPassword: '' }),
    }));
    for (let i = 0; i < 2; i++) {
      const res = await call();
      assert.match(res.headers.get('content-type'), /ndjson/, 'install #' + (i + 1) + ' allowed');
      const events = await readNdjson(res);
      assert.ok(events.find((e) => e.type === 'result' && e.ok), 'install #' + (i + 1) + ' completed');
    }
    const limited = await call();
    assert.equal(limited.status, 429);
    assert.match((await limited.json()).error, /too many requests/);
  });
});

test('wizard worker: oversized /api bodies are rejected before parsing (L5)', async () => {
  __resetApiRateLimits();
  const ip = '203.0.113.12';
  const big = await worker.fetch(new Request('https://bve-wizard.example/api/verify', {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: JSON.stringify({ token: 'x'.repeat(20000) }),
  }));
  assert.equal(big.status, 413);
  assert.match((await big.json()).error, /too large/);
  // Malformed JSON is still a 400, not a 413.
  const bad = await worker.fetch(new Request('https://bve-wizard.example/api/verify', {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: '{not json',
  }));
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, 'invalid JSON body');
  // v1.6.0: a chunked body with no Content-Length is capped while streaming,
  // never buffered in full first.
  let pulls = 0;
  const chunk = new TextEncoder().encode('{"token":"' + 'x'.repeat(8000) + '"}');
  const stream = new ReadableStream({
    pull(controller) {
      pulls += 1;
      if (pulls > 20) { controller.error(new Error('read past the cap')); return; }
      controller.enqueue(chunk);
    },
  });
  const chunked = await worker.fetch(new Request('https://bve-wizard.example/api/verify', {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.13' },
    body: stream, duplex: 'half',
  }));
  assert.equal(chunked.status, 413);
  assert.ok(pulls < 20, 'reader must cancel near the 16 KB cap, not drain the stream');
});

test('wizard: concurrent installs for the same account are refused (L6)', async () => {
  const mock = makeCfMock({ slowProbeMs: 200 });
  await withMock(mock, async () => {
    const p1 = install(TOKEN, 'acc1', {}, PANEL_CODE, () => {});
    const p2 = install(TOKEN, 'acc1', {}, PANEL_CODE, () => {});
    await assert.rejects(p2, /already running/);
    const r = await p1;
    assert.equal(r.probeStatus, 200, 'first install still completes');
    assert.equal(mock.store.config.installCompleted, true);
    // A failed install must not leave the account locked: after p1
    // finishes, a new install for the same account starts normally.
    const r2 = await install(TOKEN, 'acc1', {}, PANEL_CODE, () => {});
    assert.equal(r2.probeStatus, 200);
  });
});

test('wizard worker: second install for the same account while one runs is a 409 (L6)', async () => {
  const mock = makeCfMock({ slowProbeMs: 300 });
  await withMock(mock, async () => {
    __resetApiRateLimits();
    const ip = '203.0.113.20';
    const req = () => new Request('https://bve-wizard.example/api/install', {
      method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
      body: JSON.stringify({ token: TOKEN, accountId: 'acc1', adminUser: 'admin', adminPassword: '' }),
    });
    const p1 = worker.fetch(req());
    await new Promise((r) => setTimeout(r, 50));
    const second = await worker.fetch(req());
    assert.equal(second.status, 409);
    assert.match((await second.json()).error, /already running/);
    const first = await p1;
    assert.match(first.headers.get('content-type'), /ndjson/);
    const events = await readNdjson(first);
    assert.ok(events.find((e) => e.type === 'result' && e.ok), 'first install still completes');
  });
});

test('wizard: final config PUT merges — a concurrent writer’s fields survive (L6)', async () => {
  // Completed update install whose deploy target changes (Pages
  // fallback name), so the final PUT fires — but this install did NOT
  // regenerate the password, so a concurrent reset's password/secret
  // must survive the merge instead of being overwritten by the
  // install's stale in-memory copy.
  const existing = { securePath: 'keepme1234567890', jwtSecret: 'orig-secret', adminUser: 'admin', adminPassSalt: 'aa', adminPassHash: 'bb', uuid: 'u', installCompleted: true, ownerNote: 'keepme' };
  const mock = makeCfMock({ existingConfig: existing, pagesCreateTaken: true, tamperConfigOnScriptPut: { jwtSecret: 'reset-secret', adminPassSalt: 'cc', adminPassHash: 'dd' } });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', { target: 'pages' }, PANEL_CODE, () => {}));
  assert.ok(r.project && r.project.startsWith(RN.project + '-'), 'fell back to a suffixed project name');
  assert.equal(mock.store.config.jwtSecret, 'reset-secret', 'concurrent reset secret preserved');
  assert.equal(mock.store.config.adminPassHash, 'dd', 'concurrent reset password preserved');
  assert.equal(mock.store.config.deploy.project, r.project, 'recorded deploy target still updated');
  assert.equal(mock.store.config.ownerNote, 'keepme', 'unrelated stored fields preserved');
  assert.equal(mock.store.config.securePath, 'keepme1234567890');
});

test('wizard: final config PUT keeps the install’s own regenerated password over a mid-install change (L6)', async () => {
  // Fresh install: the success screen shows the password this install
  // generated, so the merged final PUT must carry the install's own
  // salt/hash (which verify the returned password), not a racing
  // writer's values.
  const mock = makeCfMock({ tamperConfigOnScriptPut: { jwtSecret: 'reset-secret', adminPassSalt: 'cc', adminPassHash: 'dd' } });
  const r = await withMock(mock, () => install(TOKEN, 'acc1', {}, PANEL_CODE, () => {}));
  assert.ok(r.adminPassword && r.adminPassword.length >= 10);
  assert.ok(await verifyPassword(r.adminPassword, mock.store.config.adminPassSalt, mock.store.config.adminPassHash));
  assert.notEqual(mock.store.config.jwtSecret, 'reset-secret', 'install-owned secret wins on a password-regenerating install');
});

// ---- v1.5.2 (debug P0): install names are per-install, deploy records the binding ----
test('v1.5.2 P0: the install path never touches the shared resource-name globals', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../wizard-hosted/installer.js', import.meta.url), 'utf8');
  // the mutating helper must not be called from the install flow, and the
  // deploy object must carry kvBinding for the in-panel updater
  // the mutating helper stays exported for tests, but no install may use it
  assert.ok(!/= applyResourceNames\(accountId\);/.test(src), 'applyResourceNames must not run inside an install');
  assert.ok(/kvBinding: names\.kvBinding/.test(src), 'deploy must record kvBinding (the updater rewrites BVE_STORE with it)');
  assert.ok(/const names = resourceNames\(accountId\);/.test(src), 'installInner derives its names locally');
  // and the updater really refuses to upload an unrewritten bundle
  const upd = readFileSync(new URL('../src/update.js', import.meta.url), 'utf8');
  // the rewrite is identifier-guarded, so a hostile or malformed binding
  // stored in KV can never inject arbitrary JS into the replacement
  assert.ok(/\^\[A-Za-z_\]\[A-Za-z0-9_\]\*\$/.test(upd), 'updater only substitutes an identifier-safe binding');
});

test('v1.5.2 P0: resourceNames are distinct and stable per account', async () => {
  const a = resourceNames('acct-A'), b = resourceNames('acct-B'), a2 = resourceNames('acct-A');
  assert.deepEqual(a, a2, 'deterministic per account');
  assert.notEqual(a.script, b.script);
  assert.notEqual(a.kvBinding, b.kvBinding);
  assert.notEqual(a.kvTitle, b.kvTitle);
  assert.notEqual(a.project, b.project);
  assert.ok(!/bve/i.test(JSON.stringify(a)), 'no project marker in any derived name');
});

test('v1.5.4 (audit P3-4): a JSON null body is a 400, never an uncaught 500', async () => {
  for (const body of ['null', '[]', '123', '"x"', 'true']) {
    const res = await worker.fetch(new Request('https://bve-wizard.example/api/verify', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body,
    }));
    assert.ok([400, 429].includes(res.status), `${body} must be a client error, got ${res.status}`);
    const doc = await res.json();
    assert.equal(doc.ok, false, `${body} carries a structured error`);
  }
});
