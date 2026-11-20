// bve — self-update tests (v1.3.0): version compare, manifest parsing,
// worker/pages apply flows with a mocked Cloudflare API + wizard host,
// failure atomicity, and the cron path with the toggle on/off.
// Agent: Rick
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { parseVersion, isNewer, fetchManifest, applyUpdate, runAutoUpdate } from '../src/update.js';
import { VERSION } from '../src/config.js';

const BUNDLE_CODE = '// fake panel bundle ' + 'x'.repeat(2000);
const B64 = Buffer.from(gzipSync(Buffer.from(BUNDLE_CODE))).toString('base64');

test('version compare is strict and upgrade-only', () => {
  assert.deepEqual(parseVersion('1.3.0'), [1, 3, 0]);
  assert.deepEqual(parseVersion('v2.0.1'), [2, 0, 1]);
  assert.equal(parseVersion('1.3'), null);
  assert.equal(parseVersion('junk'), null);
  assert.equal(isNewer('1.3.1', '1.3.0'), true);
  assert.equal(isNewer('1.4.0', '1.3.9'), true);
  assert.equal(isNewer('2.0.0', '1.9.9'), true);
  assert.equal(isNewer('1.3.0', '1.3.0'), false);
  assert.equal(isNewer('1.2.9', '1.3.0'), false);
  assert.equal(isNewer('junk', '1.3.0'), false);
  assert.equal(isNewer('1.3.1', 'junk'), false);
});

function mockFetch({ manifestVersion = '9.9.9', failAt = null } = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, method: init.method || 'GET', body: init.body });
    if (failAt && u.includes(failAt)) throw new Error('network down');
    if (u.endsWith('/releases/latest.json')) return { ok: true, json: async () => ({ name: 'bve', version: manifestVersion, bundle: '/releases/panel.b64' }) };
    if (u.endsWith('/releases/panel.b64')) return { ok: true, text: async () => B64 };
    if (u.includes('api.cloudflare.com')) return { ok: true, text: async () => JSON.stringify({ success: true, result: {} }) };
    throw new Error('unexpected url ' + u);
  };
  fn.calls = calls;
  return fn;
}

const baseCfg = () => ({ updateToken: 'tok', deploy: { target: 'worker', accountId: 'acc1' } });

test('applyUpdate: worker flow uploads with keep_bindings when newer', async () => {
  const f = mockFetch();
  const r = await applyUpdate(baseCfg(), f);
  assert.equal(r.updated, true);
  assert.equal(r.from, VERSION);
  assert.equal(r.to, '9.9.9');
  const put = f.calls.find((c) => c.method === 'PUT' && c.url.includes('/workers/scripts/bve'));
  assert.ok(put, 'script PUT happened');
  const meta = JSON.parse(await put.body.get('metadata').text());
  assert.deepEqual(meta.keep_bindings, ['kv_namespace']);
  const code = await put.body.get('worker.js').text();
  assert.equal(code, BUNDLE_CODE);
});

test('applyUpdate: no upload when already current (never downgrades)', async () => {
  const f = mockFetch({ manifestVersion: VERSION });
  const r = await applyUpdate(baseCfg(), f);
  assert.equal(r.updated, false);
  assert.equal(f.calls.some((c) => c.url.includes('api.cloudflare.com')), false);
  const f2 = mockFetch({ manifestVersion: '0.0.1' });
  const r2 = await applyUpdate(baseCfg(), f2);
  assert.equal(r2.updated, false);
  assert.equal(f2.calls.some((c) => c.url.includes('api.cloudflare.com')), false);
});

test('applyUpdate: pages flow posts a deployment with _worker.js', async () => {
  const f = mockFetch();
  const cfg = { updateToken: 'tok', deploy: { target: 'pages', accountId: 'acc1', project: 'bve' } };
  const r = await applyUpdate(cfg, f);
  assert.equal(r.updated, true);
  const post = f.calls.find((c) => c.method === 'POST' && c.url.includes('/pages/projects/bve/deployments'));
  assert.ok(post);
  assert.equal(await post.body.get('_worker.js').text(), BUNDLE_CODE);
  assert.equal(post.body.get('manifest'), '{}');
});

test('applyUpdate: failures abort before any upload (running version untouched)', async () => {
  const f = mockFetch({ failAt: 'panel.b64' });
  await assert.rejects(() => applyUpdate(baseCfg(), f), /network down/);
  assert.equal(f.calls.some((c) => c.url.includes('api.cloudflare.com')), false);
  await assert.rejects(() => applyUpdate({ deploy: { target: 'worker', accountId: 'a' } }, mockFetch()), /no update token/);
  await assert.rejects(() => applyUpdate({ updateToken: 't' }, mockFetch()), /deploy target unknown/);
});

test('fetchManifest rejects malformed manifests', async () => {
  await assert.rejects(() => fetchManifest(async () => ({ ok: true, json: async () => ({ version: 'x' }) })), /malformed/);
  await assert.rejects(() => fetchManifest(async () => ({ ok: false, status: 500 })), /HTTP 500/);
});

test('runAutoUpdate: toggle off / no token are clean skips; on applies', async () => {
  const store = new Map();
  const env = { BVE_STORE: { get: async () => store.get('config') || null, put: async (k, v) => store.set(k, v) } };
  store.set('config', JSON.stringify({ securePath: 'sp' }));
  assert.deepEqual(await runAutoUpdate(env, mockFetch()), { skipped: 'auto-update off' });
  store.set('config', JSON.stringify({ securePath: 'sp', autoUpdate: true }));
  assert.deepEqual(await runAutoUpdate(env, mockFetch()), { skipped: 'no update token' });
  store.set('config', JSON.stringify({ securePath: 'sp', autoUpdate: true, updateToken: 't', deploy: { target: 'worker', accountId: 'a' } }));
  const f = mockFetch();
  const r = await runAutoUpdate(env, f);
  assert.equal(r.updated, true);
});
