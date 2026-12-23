// bve — self-update tests (v1.3.0): version compare, manifest parsing,
// worker/pages apply flows with a mocked Cloudflare API + wizard host,
// failure atomicity, and the cron path with the toggle on/off.
// Agent: Rick
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { parseVersion, isNewer, fetchManifest, fetchBundleCode, resolveBundleUrl, applyUpdate, runAutoUpdate, MAX_BUNDLE_BYTES } from '../src/update.js';
import { VERSION } from '../src/config.js';

const BUNDLE_CODE = '// fake panel bundle ' + 'x'.repeat(2000);
const BUNDLE_SHA256 = createHash('sha256').update(BUNDLE_CODE).digest('hex');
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

function mockFetch({ manifestVersion = '9.9.9', failAt = null, manifest = null } = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, method: init.method || 'GET', body: init.body });
    if (failAt && u.includes(failAt)) throw new Error('network down');
    // v1.5.4: fetchManifest asks for <base>/latest.json first (RELEASE_PATH
    // layout), then falls back to the legacy /releases/latest.json.
    if (u.endsWith('/releases/latest.json') || u.endsWith('/latest.json')) return { ok: true, json: async () => manifest || ({ name: 'bve', version: manifestVersion, bundle: '/releases/panel.b64', bundleSha256: BUNDLE_SHA256 }) };
    if (u.endsWith('/releases/panel.b64')) return { ok: true, text: async () => B64 };
    if (u.includes('api.cloudflare.com')) return { ok: true, text: async () => JSON.stringify({ success: true, result: {} }) };
    throw new Error('unexpected url ' + u);
  };
  fn.calls = calls;
  return fn;
}

// v1.5.4: there is no hard-coded fallback host any more — an install always
// carries the wizard base the installer recorded.
const baseCfg = () => ({ updateToken: 'tok', updateBase: 'https://wizard.example', deploy: { target: 'worker', accountId: 'acc1', script: 'k9x2m4' } });

test('applyUpdate: worker flow uploads with keep_bindings when newer', async () => {
  const f = mockFetch();
  const r = await applyUpdate(baseCfg(), f);
  assert.equal(r.updated, true);
  assert.equal(r.from, VERSION);
  assert.equal(r.to, '9.9.9');
  const put = f.calls.find((c) => c.method === 'PUT' && c.url.includes('/workers/scripts/k9x2m4'));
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
  const cfg = { updateToken: 'tok', updateBase: 'https://wizard.example', deploy: { target: 'pages', accountId: 'acc1', project: 'bve' } };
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
  // v1.5.4: with no base configured, fetchManifest says so instead of calling a
  // hard-coded host; every other case below passes an explicit base.
  await assert.rejects(() => fetchManifest(async () => ({ ok: true, json: async () => ({ version: 'x' }) })), /no update base/);
  const WB = 'https://wizard.example';
  await assert.rejects(() => fetchManifest(async () => ({ ok: true, json: async () => ({ version: 'x' }) }), WB), /malformed/);
  await assert.rejects(() => fetchManifest(async () => ({ ok: false, status: 500 }), WB), /HTTP 500/);
  // v1.4.1 (M10): a manifest without the bundle hash is malformed.
  await assert.rejects(() => fetchManifest(async () => ({ ok: true, json: async () => ({ version: '9.9.9', bundle: '/releases/panel.b64' }) }), WB), /malformed/);
  await assert.rejects(() => fetchManifest(async () => ({ ok: true, json: async () => ({ version: '9.9.9', bundle: '/releases/panel.b64', bundleSha256: 'not-a-hash' }) }), WB), /malformed/);
});

test('applyUpdate rejects a tampered bundle: hash mismatch aborts before upload (M10)', async () => {
  const f = mockFetch({ manifest: { name: 'bve', version: '9.9.9', bundle: '/releases/panel.b64', bundleSha256: '0'.repeat(64) } });
  await assert.rejects(() => applyUpdate(baseCfg(), f), /hash mismatch/);
  assert.equal(f.calls.some((c) => c.url.includes('api.cloudflare.com')), false, 'no upload after a failed hash check');
});

test('applyUpdate rejects http:// and cross-origin bundle URLs (M10)', async () => {
  const http = mockFetch({ manifest: { name: 'bve', version: '9.9.9', bundle: 'http://evil.example/panel.b64', bundleSha256: BUNDLE_SHA256 } });
  await assert.rejects(() => applyUpdate(baseCfg(), http), /must use https/);
  assert.equal(http.calls.some((c) => c.url.includes('api.cloudflare.com')), false);
  const xorig = mockFetch({ manifest: { name: 'bve', version: '9.9.9', bundle: 'https://evil.example/panel.b64', bundleSha256: BUNDLE_SHA256 } });
  await assert.rejects(() => applyUpdate(baseCfg(), xorig), /same-origin/);
  assert.equal(xorig.calls.some((c) => c.url.includes('api.cloudflare.com')), false);
  assert.throws(() => resolveBundleUrl({ bundle: 'releases/panel.b64' }, 'https://bve-wizard.w7x2q9v4.workers.dev'), /absolute path or https URL/);
});

test('applyUpdate accepts a same-origin absolute https bundle URL (M10)', async () => {
  const f = mockFetch({ manifest: { name: 'bve', version: '9.9.9', bundle: 'https://wizard.example/releases/panel.b64', bundleSha256: BUNDLE_SHA256 } });
  const r = await applyUpdate(baseCfg(), f);
  assert.equal(r.updated, true);
  assert.equal(r.to, '9.9.9');
});

test('fetchBundleCode verifies the hash when one is given (M10)', async () => {
  const okFetch = async () => ({ ok: true, text: async () => B64 });
  assert.equal(await fetchBundleCode(okFetch, 'https://x/releases/panel.b64', BUNDLE_SHA256), BUNDLE_CODE);
  await assert.rejects(() => fetchBundleCode(okFetch, 'https://x/releases/panel.b64', 'f'.repeat(64)), /hash mismatch/);
  // No expected hash: legacy behaviour (length check only) still works.
  assert.equal(await fetchBundleCode(okFetch, 'https://x/releases/panel.b64'), BUNDLE_CODE);
});

test('v1.5.1: the update bundle cap is above the shipped hardened bundle', async () => {
  // The cap was 1 MiB when the bundle was "tens of KB". v1.5.0 ships a
  // BLA-hardened bundle (~9.9 MB raw) and the wizard embeds the raw text, so
  // a 1 MiB cap made every in-panel update fail with "too large".
  assert.equal(MAX_BUNDLE_BYTES, 16 * 1024 * 1024);
  assert.ok(MAX_BUNDLE_BYTES > 10 * 1024 * 1024, 'cap must clear Cloudflare\'s 10 MB script limit');
  const big = 'y'.repeat(MAX_BUNDLE_BYTES + 1);
  const bigB64 = Buffer.from(gzipSync(Buffer.from(big))).toString('base64');
  const fetchBig = async () => ({ ok: true, text: async () => bigB64 });
  await assert.rejects(() => fetchBundleCode(fetchBig, 'https://x/releases/panel.b64', createHash('sha256').update(big).digest('hex')), /too large/);
  // The size cap fires before the hash check: even a wrong hash still
  // reports "too large", and no oversized code is ever returned.
  await assert.rejects(() => fetchBundleCode(fetchBig, 'https://x/releases/panel.b64', '0'.repeat(64)), /too large/);
  // Boundary: exactly the cap passes (hash verified); cap + 1 fails.
  const exact = 'z'.repeat(MAX_BUNDLE_BYTES);
  const exactB64 = Buffer.from(gzipSync(Buffer.from(exact))).toString('base64');
  assert.equal(await fetchBundleCode(async () => ({ ok: true, text: async () => exactB64 }), 'https://x/releases/panel.b64', createHash('sha256').update(exact).digest('hex')), exact);
  const over = 'z'.repeat(MAX_BUNDLE_BYTES + 1);
  const overB64 = Buffer.from(gzipSync(Buffer.from(over))).toString('base64');
  await assert.rejects(() => fetchBundleCode(async () => ({ ok: true, text: async () => overB64 }), 'https://x/releases/panel.b64', createHash('sha256').update(over).digest('hex')), /too large/);
  // A gzip bomb that expands past the cap is stopped early even though its
  // compressed form is tiny.
  const bomb = 'w'.repeat(MAX_BUNDLE_BYTES + 1);
  const bombB64 = Buffer.from(gzipSync(Buffer.from(bomb))).toString('base64');
  assert.ok(bombB64.length < 25_000, 'bomb fixture really is tiny compressed');
  await assert.rejects(() => fetchBundleCode(async () => ({ ok: true, text: async () => bombB64 }), 'https://x/releases/panel.b64', createHash('sha256').update(bomb).digest('hex')), /too large/);
});

test('runAutoUpdate: toggle off / no token are clean skips; on applies', async () => {
  const store = new Map();
  const env = { BVE_STORE: { get: async () => store.get('config') || null, put: async (k, v) => store.set(k, v) } };
  store.set('config', JSON.stringify({ securePath: 'sp' }));
  assert.deepEqual(await runAutoUpdate(env, mockFetch()), { skipped: 'auto-update off' });
  store.set('config', JSON.stringify({ securePath: 'sp', autoUpdate: true }));
  // (auto-update also needs the recorded wizard base — v1.5.4)
  assert.deepEqual(await runAutoUpdate(env, mockFetch()), { skipped: 'no update token' });
  store.set('config', JSON.stringify({ securePath: 'sp', autoUpdate: true, updateToken: 't', updateBase: 'https://wizard.example', deploy: { target: 'worker', accountId: 'a' } }));
  const f = mockFetch();
  const r = await runAutoUpdate(env, f);
  assert.equal(r.updated, true);
});

// ---- v1.5.4 (audit P2-2): a RELEASE_PATH install must be able to update ----
test('v1.5.4: fetchManifest finds the manifest at the prefix root (RELEASE_PATH layout)', async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(String(url));
    // This deployment serves ONLY <prefix>/latest.json — the legacy
    // /releases/ subtree is denied by RELEASE_PATH.
    if (String(url).endsWith('/rel-abc123/latest.json')) {
      return { ok: true, json: async () => ({ name: 'bve', version: '9.9.9', bundle: '/panel.b64', bundleSha256: BUNDLE_SHA256 }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const m = await fetchManifest(fetchImpl, 'https://w.example/rel-abc123');
  assert.equal(m.version, '9.9.9');
  assert.equal(seen[0], 'https://w.example/rel-abc123/latest.json', 'the prefix-root path is tried first');
});

test('v1.5.4: fetchManifest still supports the legacy /releases/ layout', async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(String(url));
    if (String(url).endsWith('/releases/latest.json')) {
      return { ok: true, json: async () => ({ name: 'bve', version: '9.9.9', bundle: '/releases/panel.b64', bundleSha256: BUNDLE_SHA256 }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const m = await fetchManifest(fetchImpl, 'https://w.example');
  assert.equal(m.version, '9.9.9');
  assert.equal(seen.length, 2, 'both layouts are tried before failing');
});
