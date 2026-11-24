// bve — integration tests on Miniflare (local Workers runtime).
// Run: npm run test:integration   (Agent: Rick)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { Miniflare } from 'miniflare';
import { defaultConfig } from '../src/config.js';
import { hashPassword } from '../src/auth.js';
import { enc, dec, concatBytes, parseUuid } from '../src/util.js';

let mf, cfg, echoServer, echoPort;
const BASE = 'http://localhost';

before(async () => {
  echoServer = createServer((sock) => { sock.on('data', (d) => sock.write(d)); });
  await new Promise((r) => echoServer.listen(0, '127.0.0.1', r));
  echoPort = echoServer.address().port;

  cfg = defaultConfig();
  cfg.securePath = 'sp-integration';
  cfg.adminUser = 'admin';
  const { salt, hash } = await hashPassword('integration-password');
  cfg.adminPassSalt = salt; cfg.adminPassHash = hash;

  await import('../scripts/build.mjs');
  mf = new Miniflare({
    modules: true,
    scriptPath: new URL('../dist/worker.js', import.meta.url).pathname,
    compatibilityDate: '2024-11-01',
    compatibilityFlags: ['nodejs_compat'],
    kvNamespaces: ['BVE_STORE'],
  });
  const kv = await mf.getKVNamespace('BVE_STORE');
  await kv.put('config', JSON.stringify(cfg));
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
  let res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/api/settings`, { method: 'POST', body: '{}' });
  assert.equal(res.status, 401);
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
  let res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/plain`);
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

  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/enhanced/xray`);
  const xray = await res.json();
  assert.ok(xray.outbounds.some((o) => o.tag === 'fragment'));
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/ech/singbox`);
  const sb = await res.json();
  assert.ok(sb.outbounds.some((o) => o.tls && o.tls.ech));
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/sub/plain/clash`);
  assert.match(await res.text(), /proxies:/);
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/rescue`);
  assert.equal(res.status, 200);
  const rescue = dec.decode(Uint8Array.from(atob(await res.text()), (c) => c.charCodeAt(0)));
  assert.match(rescue, /vless:\/\//);
});

test('QR endpoint: SVG for sub + rescue URLs', async () => {
  let res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/qr/plain`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /image\/svg\+xml/);
  const svg = await res.text();
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+"/);
  assert.match(svg, /<path d="M/);
  res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/qr/rescue`);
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
  const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/xhttp/vless`, {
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
  const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/grpc/vless/bve/Tun`, {
    method: 'POST', headers: { 'content-type': 'application/grpc' }, body: frame,
  });
  assert.equal(res.status, 200);
  const data = await readUntil(res, 'grpc-ping');
  assert.ok(dec.decode(data).includes('grpc-ping'), 'echo payload must come back over gRPC');
});

test('VLESS over WebSocket end-to-end via cloudflare:sockets to local echo server', async () => {
  const res = await mf.dispatchFetch(`${BASE}/${cfg.securePath}/vless`, { headers: { Upgrade: 'websocket' } });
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
