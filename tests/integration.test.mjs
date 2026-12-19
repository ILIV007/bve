// bve — integration tests on Miniflare (local Workers runtime).
// Run: npm run test:integration   (Agent: Rick)
import { fileURLToPath } from 'node:url';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { Miniflare } from 'miniflare';
import { defaultConfig } from '../src/config.js';
import { transportPath } from '../src/sub/engine.js';
import { hashPassword } from '../src/auth.js';
import { enc, dec, concatBytes, parseUuid } from '../src/util.js';

let mf, cfg, echoServer, echoPort;
const BASE = 'http://localhost';
// v1.5.1: capability routes require the per-install token, and transports live
// under the per-install salt. Both are derived from the config, never hardcoded.
let CAP = '';
const tp = (proto, transport) => transportPath(cfg, proto, transport);

before(async () => {
  echoServer = createServer((sock) => { sock.on('data', (d) => sock.write(d)); });
  await new Promise((r) => echoServer.listen(0, '127.0.0.1', r));
  echoPort = echoServer.address().port;

  cfg = defaultConfig();
  cfg.securePath = 'sp-integration';
  cfg.adminUser = 'admin';
  const { salt, hash } = await hashPassword('integration-password');
  cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
  // v1.5.4: the egress allow-list blocks the local echo server's ephemeral port
  // by design. These tests exercise the transport, so the filter is opted out
  // here; its own behaviour is asserted separately.
  cfg.egressPorts = null;

  await import('../scripts/build.mjs');
  mf = new Miniflare({
    modules: true,
    // Windows: URL.pathname yields '/V:/C.E/…', which Miniflare cannot open.
    scriptPath: fileURLToPath(new URL('../dist/worker.js', import.meta.url)),
    compatibilityDate: '2024-11-01',
    compatibilityFlags: ['nodejs_compat'],
    kvNamespaces: ['BVE_STORE'],
  });
  const kv = await mf.getKVNamespace('BVE_STORE');
  await kv.put('config', JSON.stringify(cfg));
  CAP = '?t=' + cfg.subToken;
});
after(async () => { await mf.dispose(); echoServer.close(); });

test('unknown root path 404s; login page renders', async () => {
  let res = await mf.dispatchFetch(`${BASE}/`);
  assert.equal(res.status, 404);
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Sign in/);
});

test('login flow: bad password 401, good password 302 + session cookie, panel loads', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'wrong-password');
  let res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  assert.equal(res.status, 401);

  form.set('password', 'integration-password');
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  assert.equal(res.status, 302);
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /bve_session=/);
  assert.match(cookie, /HttpOnly/);

  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/`, { headers: { cookie } });
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /Subscriptions/);
  assert.match(page, new RegExp(cfg.uuid));
});

test('API requires auth; settings save works when authed', async () => {
  // v1.5.1: the content-type gate runs before auth, so a form/body-less POST
  // is 415 regardless. v1.5.4 (CF-review P1-2): an unauthenticated JSON POST is
  // a 404 now — the 401 was the only path that confirmed a live panel without a
  // capability token.
  let res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/settings`, { method: 'POST', body: '{}' });
  assert.equal(res.status, 415);
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/settings`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 404);
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password');
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  const cookie = res.headers.get('set-cookie');
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/settings`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ proxyIP: '198.51.100.7', cleanIPsText: '104.16.0.1:443#edge' }),
  });
  assert.deepEqual(await res.json(), { ok: true });
});

test('http on a workers.dev host redirects to https; language persists and renders RTL (C, A6)', async () => {
  const res = await mf.dispatchFetch(`http://bve.test.workers.dev/${cfg.securePath}/login`, { redirect: 'manual' });
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), `https://bve.test.workers.dev/${cfg.securePath}/login`);

  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie');
  const saved = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/settings`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ lang: 'fa' }),
  });
  assert.deepEqual(await saved.json(), { ok: true });
  const page = await (await mf.dispatchFetch(`${BASE}/${cfg.securePath}/`, { headers: { cookie } })).text();
  assert.match(page, /dir="rtl"/);
  assert.match(page, /اشتراک‌ها/);
  assert.match(page, /data-lang="fa" class="on"/);
  // restore English for the remaining tests
  await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/settings`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ lang: 'en' }),
  });
});

test('subscription endpoints: links, xray, singbox, clash, rescue', async () => {
  let res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/plain${CAP}`);
  assert.equal(res.status, 200);
  // v1.4.0 (I): no fingerprint headers on subscription responses.
  assert.equal(res.headers.get('profile-title'), null);
  assert.equal(res.headers.get('subscription-userinfo'), null);
  const decoded = dec.decode(Uint8Array.from(atob(await res.text()), (c) => c.charCodeAt(0)));
  assert.match(decoded, /vless:\/\//);
  assert.match(decoded, /trojan:\/\//);
  assert.match(decoded, /ss:\/\//);
  // v1.2.0 ordering: the first link is a fronted-443 VLESS via the first
  // configured clean IP (the settings test above set it to 104.16.0.1),
  // with SNI still the panel host — address-only swap.
  const firstLink = decoded.split('\n')[0];
  assert.ok(firstLink.startsWith('vless://'), firstLink);
  assert.match(firstLink, /@104\.16\.0\.1:443\?/);
  assert.match(firstLink, /sni=localhost/);

  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/enhanced/xray${CAP}`);
  const xray = await res.json();
  assert.ok(xray.outbounds.some((o) => o.tag === 'fragment'));
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/ech/singbox${CAP}`);
  const sb = await res.json();
  assert.ok(sb.outbounds.some((o) => o.tls && o.tls.ech));
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/plain/clash${CAP}`);
  assert.match(await res.text(), /proxies:/);
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/rescue${CAP}`);
  assert.equal(res.status, 200);
  const rescue = dec.decode(Uint8Array.from(atob(await res.text()), (c) => c.charCodeAt(0)));
  assert.match(rescue, /vless:\/\//);
});

test('QR endpoint: SVG for sub + rescue URLs', async () => {
  let res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/qr/plain${CAP}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /image\/svg\+xml/);
  const svg = await res.text();
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+"/);
  assert.match(svg, /<path d="M/);
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/qr/rescue${CAP}`);
  assert.equal(res.status, 200);
});

function vlessFrameToEcho(payloadText) {
  return concatBytes(
    new Uint8Array([0]), parseUuid(cfg.uuid),
    new Uint8Array([0, 1, (echoPort >> 8) & 0xff, echoPort & 0xff, 1, 127, 0, 0, 1]),
    enc.encode(payloadText),
  );
}
async function readUntil(res, needle, timeoutMs = 15000) {
  const reader = res.body.getReader();
  let all = new Uint8Array(0);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { done, value } = await Promise.race([
      reader.read(),
      new Promise((r) => setTimeout(() => r({ done: false, value: null, timeout: true }), Math.max(1, deadline - Date.now()))),
    ]);
    if (done) break;
    if (value) { all = concatBytes(all, value); if (dec.decode(all).includes(needle)) break; }
  }
  try { await reader.cancel(); } catch { /* ignore */ }
  return all;
}

test('VLESS over XHTTP (stream-one) end-to-end to local echo server', async () => {
  const res = await mf.dispatchFetch(`${BASE}${tp('vless', 'xhttp')}`, {
    method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: vlessFrameToEcho('xhttp-ping'),
  });
  assert.equal(res.status, 200);
  const data = await readUntil(res, 'xhttp-ping');
  assert.ok(dec.decode(data).includes('xhttp-ping'), 'echo payload must come back over XHTTP');
  assert.deepEqual([...data.subarray(0, 2)], [0, 0]);
});

test('VLESS over gRPC (Gun framing) end-to-end to local echo server', async () => {
  const payload = vlessFrameToEcho('grpc-ping');
  const msg = concatBytes(new Uint8Array([0x0a, payload.length]), payload);
  const frame = new Uint8Array(5 + msg.length);
  frame[0] = 0;
  frame[1] = (msg.length >>> 24) & 0xff; frame[2] = (msg.length >>> 16) & 0xff; frame[3] = (msg.length >>> 8) & 0xff; frame[4] = msg.length & 0xff;
  frame.set(msg, 5);
  const res = await mf.dispatchFetch(`${BASE}${tp('vless', 'grpc')}/Tun`, {
    method: 'POST', headers: { 'content-type': 'application/grpc' }, body: frame,
  });
  assert.equal(res.status, 200);
  const data = await readUntil(res, 'grpc-ping');
  assert.ok(dec.decode(data).includes('grpc-ping'), 'echo payload must come back over gRPC');
});

test('VLESS over WebSocket end-to-end via cloudflare:sockets to local echo server', async () => {
  const res = await mf.dispatchFetch(`${BASE}${tp('vless', 'ws')}`, { headers: { Upgrade: 'websocket' } });
  assert.equal(res.status, 101);
  const ws = res.webSocket;
  assert.ok(ws, 'expected a webSocket in the 101 response');
  ws.accept();
  const hostBytes = enc.encode('127.0.0.1');
  const frame = concatBytes(
    new Uint8Array([0]), parseUuid(cfg.uuid), new Uint8Array([0, 1, (echoPort >> 8) & 0xff, echoPort & 0xff, 1, 127, 0, 0, 1]),
    enc.encode('ping-through-bve'),
  );
  void hostBytes;
  const reply = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ws echo timeout')), 15000);
    ws.addEventListener('message', (event) => { clearTimeout(timer); resolve(new Uint8Array(event.data)); });
    ws.addEventListener('error', (e) => { clearTimeout(timer); reject(new Error('ws error')); });
  });
  ws.send(frame);
  const data = await reply;
  assert.deepEqual([...data.subarray(0, 2)], [0, 0]);
  assert.equal(dec.decode(data.subarray(2)), 'ping-through-bve');
  ws.close();
});

// ---- v1.4.1 regressions (panel core checkup) ----

test('secure-path boundary: /<secure>sub is not under the secure path', async () => {
  // The old startsWith(prefix) check served the subscription for
  // /sp-integrationsub/plain as if it were /sp-integration/sub/plain.
  const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}sub/plain`);
  assert.equal(res.status, 404);
});

test('unknown sub variant/format and QR variant 404 instead of defaulting to plain', async () => {
  for (const path of [`${cfg.securePath}/sub/bogus`, `${cfg.securePath}/sub/plain/bogus`, `${cfg.securePath}/qr/bogus`, `${cfg.securePath}/rescue/extra`, `${cfg.securePath}/sub/plain/links/extra`]) {
    const res = await mf.dispatchFetch(`${BASE}/${path}`);
    assert.equal(res.status, 404, path);
  }
  // The known routes still work.
  assert.equal((await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/plain${CAP}`)).status, 200);
  assert.equal((await mf.dispatchFetch(`${BASE}/${cfg.securePath}/qr/plain${CAP}`)).status, 200);
});

test('security headers ride on 302s, sub bodies and QR (M9)', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  assert.equal(login.status, 302);
  assert.equal(login.headers.get('x-frame-options'), 'DENY');
  assert.equal(login.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(login.headers.get('strict-transport-security'));
  const sub = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/plain${CAP}`);
  assert.equal(sub.headers.get('x-frame-options'), 'DENY');
  assert.equal(sub.headers.get('x-content-type-options'), 'nosniff');
  const qr = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/qr/plain${CAP}`);
  assert.equal(qr.headers.get('x-frame-options'), 'DENY');
  const notFound = await mf.dispatchFetch(`${BASE}/nope`);
  assert.equal(notFound.headers.get('x-frame-options'), 'DENY');
});

test('POST to the warp conf URL does not register a Warp identity', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie');
  // No Warp is configured in this fixture, so conf answers 404 — the
  // point is that the POST must NOT silently register one (the old
  // route order matched the registration branch first).
  const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/warp/conf`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 404);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  const get = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/warp/conf`, { headers: { cookie } });
  assert.equal(get.status, 404, 'still no Warp identity after the POST');
});

test('login rate limit: 8 failures from one IP, then 429 even with the right password (M8)', async () => {
  const ipHeaders = { 'CF-Connecting-IP': '203.0.113.99' };
  for (let i = 0; i < 8; i++) {
    const form = new FormData();
    form.set('username', 'admin'); form.set('password', 'wrong-password');
    const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', headers: ipHeaders, body: form, redirect: 'manual' });
    assert.equal(res.status, 401, `failure ${i + 1} must be a plain 401`);
  }
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password');
  const limited = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', headers: ipHeaders, body: form, redirect: 'manual' });
  assert.equal(limited.status, 429);
});

test('v1.4.2 (H2): parallel login burst is capped — 20 concurrent failures, then 429', async () => {
  const ipHeaders = { 'CF-Connecting-IP': '203.0.113.100' };
  const statuses = await Promise.all(Array.from({ length: 20 }, async () => {
    const form = new FormData();
    form.set('username', 'admin'); form.set('password', 'wrong-password');
    const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', headers: ipHeaders, body: form, redirect: 'manual' });
    return res.status;
  }));
  assert.ok(statuses.filter((s) => s === 401).length >= 8, `at least 8 of the burst must be plain 401s, got ${statuses.join(',')}`);
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password');
  const limited = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', headers: ipHeaders, body: form, redirect: 'manual' });
  assert.equal(limited.status, 429, 'the correct password is 429 once the burst has been counted');
});

test('v1.4.2 (L1): logout revokes the session — the old cookie stops working', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  assert.equal(login.status, 302);
  const cookie = login.headers.get('set-cookie');
  const out = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/logout`, { method: 'POST', headers: { cookie }, redirect: 'manual' });
  assert.equal(out.status, 302);
  assert.match(out.headers.get('set-cookie'), /Max-Age=0/);
  const stale = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/`, { headers: { cookie }, redirect: 'manual' });
  assert.equal(stale.status, 302);
  assert.match(stale.headers.get('location'), /\/login$/);
  // A fresh login still works — revocation killed only that session.
  const form2 = new FormData();
  form2.set('username', 'admin'); form2.set('password', 'integration-password');
  const login2 = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form2, redirect: 'manual' });
  assert.equal(login2.status, 302);
  assert.match(login2.headers.get('set-cookie'), /bve_session=/);
});

test('v1.4.2 (L2): password-change brute force is capped at 8 attempts per session', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  assert.equal(login.status, 302);
  const cookie = login.headers.get('set-cookie');
  for (let i = 0; i < 8; i++) {
    const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/password`, {
      method: 'POST', headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ current: 'wrong-password', next: 'new-password-123' }),
    });
    assert.equal(res.status, 403, `wrong-current attempt ${i + 1} must be 403`);
  }
  const limited = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/password`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ current: 'wrong-password', next: 'new-password-123' }),
  });
  assert.equal(limited.status, 429);
  // The session itself is still valid — only password guessing is capped.
  const panel = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/`, { headers: { cookie }, redirect: 'manual' });
  assert.equal(panel.status, 200);
});

// This test changes the admin password: it MUST stay last — every
// earlier test logs in with 'integration-password'.
test('password change rotates the JWT secret: pre-change session dies (M7)', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  assert.equal(login.status, 302);
  const cookie = login.headers.get('set-cookie');
  const changed = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/password`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ current: 'integration-password', next: 'integration-password-2' }),
  });
  assert.deepEqual(await changed.json(), { ok: true });
  // The pre-change session cookie no longer authenticates.
  const stale = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/`, { headers: { cookie }, redirect: 'manual' });
  assert.equal(stale.status, 302);
  assert.match(stale.headers.get('location'), /\/login$/);
  // The new password logs in.
  const form2 = new FormData();
  form2.set('username', 'admin'); form2.set('password', 'integration-password-2');
  const login2 = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form2, redirect: 'manual' });
  assert.equal(login2.status, 302);
  assert.match(login2.headers.get('set-cookie'), /bve_session=/);
});

// ---- v1.5.1 hardening regressions ----

test('v1.5.1: logout is POST-only (a cross-site GET cannot sign the owner out)', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password-2');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', body: form, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie');
  const get = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/logout`, { headers: { cookie }, redirect: 'manual' });
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  // the session is still valid after the refused GET
  assert.equal((await mf.dispatchFetch(`${BASE}/${cfg.securePath}/`, { headers: { cookie } })).status, 200);
});

test('v1.5.1: the panel honours ?lang= for display without persisting it', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password-2');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.201' }, body: form, redirect: 'manual' });
  assert.equal(login.status, 302, 'login must succeed before this test can judge rendering');
  const cookie = login.headers.get('set-cookie');
  const fa = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/?lang=fa`, { headers: { cookie } });
  assert.equal(fa.status, 200);
  assert.match(await fa.text(), /dir="rtl"/);
  const en = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/?lang=en`, { headers: { cookie } });
  assert.match(await en.text(), /dir="ltr"/);
  // unknown language falls back to the persisted one, it is not echoed
  const bogus = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/?lang=zz`, { headers: { cookie } });
  assert.equal(bogus.status, 200);
});

test('v1.5.1: a DoH proxy is off unless the owner enabled it', async () => {
  // defaultConfig() has dohEnabled: false, so the route is a plain 404 even
  // with a valid capability token — indistinguishable from a wrong token.
  const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/dns-query${CAP}`);
  assert.equal(res.status, 404);
});

// ---- v1.5.4: unbounded request bodies and unbounded clean-IP lists ----

test('v1.5.4: an oversized authenticated API body is refused before it is parsed', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password-2');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.202' }, body: form, redirect: 'manual' });
  assert.equal(login.status, 302);
  const cookie = login.headers.get('set-cookie');
  // 200 KiB of JSON — far past the 64 KiB cap, and pure padding on a key that
  // no handler reads. It must be a 413, never a buffered-then-ignored body.
  const huge = JSON.stringify({ lang: 'en', pad: 'x'.repeat(200 * 1024) });
  const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/settings`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: huge,
  });
  assert.equal(res.status, 413);
  const body = await res.json();
  assert.equal(body.ok, false);
});

test('v1.5.4: a clean-IP list is capped before it multiplies the subscription', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password-2');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.203' }, body: form, redirect: 'manual' });
  assert.equal(login.status, 302);
  const cookie = login.headers.get('set-cookie');
  const lines = Array.from({ length: 400 }, (_, i) => `104.${16 + (i % 8)}.${i % 256}.${(i % 250) + 1}`).join('\n');
  const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/settings`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ cleanIPsText: lines }),
  });
  assert.equal(res.status, 200, 'a legal body under the cap still works');
  const kv = await mf.getKVNamespace('BVE_STORE');
  const stored = JSON.parse(await kv.get('config'));
  assert.equal(stored.cleanIPs.length, 60, 'the list is clamped to MAX_CLEAN_IPS');
});

test('v1.5.4 (audit P2-1): the API stores [] for "no ports" and null for "all ports"', async () => {
  const form = new FormData();
  form.set('username', 'admin'); form.set('password', 'integration-password-2');
  const login = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/login`, { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.204' }, body: form, redirect: 'manual' });
  assert.equal(login.status, 302);
  const cookie = login.headers.get('set-cookie');
  const kv = await mf.getKVNamespace('BVE_STORE');
  const post = (ports) => mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/settings`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ portsPlain: ports }),
  });

  // every box unticked: the owner means "serve none", and that must survive.
  assert.equal((await post([])).status, 200);
  assert.deepEqual(JSON.parse(await kv.get('config')).portsPlain, [], 'an explicit empty selection is stored as []');

  // every box ticked: the compact representation of "the whole ladder".
  const all = (await import('../src/config.js')).PORT_LADDER_PLAIN;
  assert.equal((await post(all)).status, 200);
  assert.equal(JSON.parse(await kv.get('config')).portsPlain, null, 'a full selection is stored as null');

  // a subset round-trips exactly.
  assert.equal((await post([2052, 2086])).status, 200);
  assert.deepEqual(JSON.parse(await kv.get('config')).portsPlain, [2052, 2086]);
});
