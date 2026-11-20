// bve — personal Cloudflare Worker panel. Clean-room build. Agent: Rick
//
// Route map (everything lives under /<SECURE_PATH>/):
//   GET  /                        panel (or login redirect)
//   GET|POST /login, POST /logout session auth (JWT cookie)
//   GET  /sub[/<variant>[/<format>]]  subscriptions (plain|enhanced|ech × links|xray|singbox|clash)
//   GET  /rescue                  rescue subscription (base64 links)
//   GET|POST /dns-query           private DoH proxy
//   WS   /vless /trojan /ss       WebSocket transports
//   POST /xhttp/<proto>           XHTTP (stream-one / stream-up)
//   POST /grpc/<proto>/<service>/Tun   gRPC (Gun) transport
//   /api/*                        panel API (session required)
import { loadConfig, saveConfig, parseCleanIPList, cleanIPListToText, VERSION } from './config.js';
import { verifyPassword, hashPassword, signJwt, verifyJwt, sessionCookie, clearCookie, readSessionCookie, loginRateLimited, recordLoginFailure, recordLoginSuccess } from './auth.js';
import { StreamBuffer, handleProxySession } from './protocols/session.js';
import { generateLinks, generateXray, generateSingbox, generateClash, subscriptionBody, generateRescueLinks, VARIANTS } from './sub/engine.js';
import { registerWarp, warpConf } from './warp.js';
import { loginPage, panelPage } from './ui.js';
import { qrSvg } from './qr.js';
import { b64encodeText, b64decode, concatBytes, dec, uuidv4, randomToken } from './util.js';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};
function html(body, status = 200) { return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS } }); }
function json(obj, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...SECURITY_HEADERS } }); }
function notFound() { return new Response('404 Not Found', { status: 404, headers: { 'content-type': 'text/plain' } }); }

async function isAuthed(request, cfg) {
  const token = readSessionCookie(request);
  if (!token) return false;
  const payload = await verifyJwt(token, cfg.jwtSecret);
  return !!payload && payload.sub === cfg.adminUser;
}

// ---------- transports ----------
function handleWebSocket(request, cfg, protocol, ctx) {
  if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected websocket', { status: 426 });
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  server.accept();
  const buffer = new StreamBuffer();
  // v2ray-style early data rides in the first Sec-WebSocket-Protocol value.
  const early = request.headers.get('sec-websocket-protocol');
  if (early) {
    try { buffer.push(b64decode(early.replace(/-/g, '+').replace(/_/g, '/'))); } catch { /* ignore */ }
  }
  server.addEventListener('message', (event) => {
    buffer.push(event.data instanceof ArrayBuffer ? new Uint8Array(event.data) : event.data);
  });
  server.addEventListener('close', () => buffer.close());
  server.addEventListener('error', () => buffer.close());
  const send = async (chunk) => { try { server.send(chunk); } catch { /* closed */ } };
  ctx.waitUntil(handleProxySession({ buffer, send, cfg, protocol }).catch(() => {}).finally(() => { try { server.close(); } catch { /* ignore */ } }));
  return new Response(null, { status: 101, webSocket: client });
}

function handleXhttp(request, cfg, protocol, ctx) {
  const buffer = new StreamBuffer();
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const send = async (chunk) => { await writer.write(chunk); };
  ctx.waitUntil((async () => {
    if (request.body) {
      const reader = request.body.getReader();
      try { for (;;) { const { done, value } = await reader.read(); if (done) break; buffer.push(value); } } catch { /* ignore */ }
    }
    buffer.close();
  })());
  ctx.waitUntil(handleProxySession({ buffer, send, cfg, protocol, teardown: 'grace' }).catch(() => {}).finally(async () => { try { await writer.close(); } catch { /* ignore */ } }));
  return new Response(readable, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
}

// gRPC Gun framing helpers
function encodeVarint(n) { const out = []; let v = n; do { let b = v % 128; v = Math.floor(v / 128); if (v) b |= 0x80; out.push(b); } while (v); return new Uint8Array(out); }
function wrapGrpcMessage(data) {
  const msg = concatBytes(new Uint8Array([0x0a]), encodeVarint(data.length), data);
  const frame = new Uint8Array(5 + msg.length);
  frame[0] = 0;
  frame[1] = (msg.length >>> 24) & 0xff; frame[2] = (msg.length >>> 16) & 0xff; frame[3] = (msg.length >>> 8) & 0xff; frame[4] = msg.length & 0xff;
  frame.set(msg, 5);
  return frame;
}
function unwrapGrpcPayload(payload, buffer) {
  // payload = protobuf Hunk { bytes data = 1; } — tolerate raw payloads too.
  let off = 0;
  let pushed = false;
  while (off < payload.length) {
    const tag = payload[off];
    if (tag === 0x0a) {
      let len = 0; let shift = 0; let i = off + 1;
      for (;;) { const b = payload[i++]; len |= (b & 0x7f) * Math.pow(2, shift); shift += 7; if (!(b & 0x80)) break; if (i > off + 6) return; }
      const data = payload.subarray(i, i + len);
      if (data.length !== len) return;
      buffer.push(data);
      pushed = true;
      off = i + len;
    } else if ((tag & 0x07) === 2) {
      let len = 0; let shift = 0; let i = off + 1;
      for (;;) { const b = payload[i++]; len |= (b & 0x7f) * Math.pow(2, shift); shift += 7; if (!(b & 0x80)) break; if (i > off + 6) return; }
      off = i + len; // skip unknown length-delimited field
    } else break;
  }
  if (!pushed && payload.length) buffer.push(payload);
}
function handleGrpc(request, cfg, protocol, ctx) {
  const buffer = new StreamBuffer();
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const send = async (chunk) => { await writer.write(wrapGrpcMessage(chunk)); };
  ctx.waitUntil((async () => {
    if (request.body) {
      const reader = request.body.getReader();
      let pending = new Uint8Array(0);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          pending = concatBytes(pending, value);
          while (pending.length >= 5) {
            const len = (pending[1] * 0x1000000) + ((pending[2] << 16) | (pending[3] << 8) | pending[4]);
            if (pending.length < 5 + len) break;
            unwrapGrpcPayload(pending.subarray(5, 5 + len), buffer);
            pending = pending.subarray(5 + len);
          }
        }
      } catch { /* ignore */ }
    }
    buffer.close();
  })());
  ctx.waitUntil(handleProxySession({ buffer, send, cfg, protocol, teardown: 'grace' }).catch(() => {}).finally(async () => { try { await writer.close(); } catch { /* ignore */ } }));
  return new Response(readable, { headers: { 'content-type': 'application/grpc', 'cache-control': 'no-store' } });
}

// ---------- DoH ----------
async function handleDoh(request) {
  const url = new URL(request.url);
  const upstream = 'https://cloudflare-dns.com/dns-query';
  let res;
  if (request.method === 'POST') {
    res = await fetch(upstream, { method: 'POST', headers: { 'content-type': 'application/dns-message', accept: 'application/dns-message' }, body: request.body });
  } else {
    const dns = url.searchParams.get('dns');
    const name = url.searchParams.get('name');
    if (dns) res = await fetch(`${upstream}?dns=${encodeURIComponent(dns)}`, { headers: { accept: 'application/dns-message' } });
    else if (name) res = await fetch(`${upstream}?name=${encodeURIComponent(name)}&type=${encodeURIComponent(url.searchParams.get('type') || 'A')}`, { headers: { accept: 'application/dns-json' } });
    else return json({ error: 'missing dns/name parameter' }, 400);
  }
  return new Response(res.body, { status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/dns-message', 'cache-control': 'no-store' } });
}

// ---------- panel API ----------
async function handleApi(request, cfg, env, rest) {
  const action = rest[0];
  if (action === 'settings' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (typeof body.proxyIP === 'string') cfg.proxyIP = body.proxyIP.trim();
    if (typeof body.nat64 === 'boolean') cfg.nat64 = body.nat64;
    if (typeof body.cleanIPsText === 'string') cfg.cleanIPs = parseCleanIPList(body.cleanIPsText);
    if (body.ssMethod === 'aes-128-gcm' || body.ssMethod === 'aes-256-gcm') cfg.ssMethod = body.ssMethod;
    await saveConfig(env, cfg);
    return json({ ok: true });
  }
  if (action === 'password' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (!body.next || String(body.next).length < 8) return json({ ok: false, error: 'password too short (min 8)' }, 400);
    const ok = await verifyPassword(String(body.current || ''), cfg.adminPassSalt, cfg.adminPassHash);
    if (!ok) return json({ ok: false, error: 'current password incorrect' }, 403);
    const { salt, hash } = await hashPassword(String(body.next));
    cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
    await saveConfig(env, cfg);
    return json({ ok: true });
  }
  if (action === 'rotate' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (body.what === 'uuid') cfg.uuid = uuidv4();
    else if (body.what === 'trojan') cfg.trojanPassword = randomToken(20);
    else if (body.what === 'ss') cfg.ssPassword = randomToken(20);
    else return json({ ok: false, error: 'unknown credential' }, 400);
    await saveConfig(env, cfg);
    return json({ ok: true });
  }
  if (action === 'warp' && request.method === 'POST') {
    try {
      cfg.warp = await registerWarp(fetch);
      await saveConfig(env, cfg);
      return json({ ok: true });
    } catch (e) { return json({ ok: false, error: String(e.message || e) }, 502); }
  }
  if (action === 'warp' && rest[1] === 'conf') {
    if (!cfg.warp) return new Response('warp not configured', { status: 404 });
    const pro = new URL(request.url).searchParams.get('pro') === '1';
    return new Response(warpConf(cfg.warp, { amnezia: pro }), { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });
  }
  return json({ ok: false, error: 'unknown action' }, 404);
}

// ---------- main ----------
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const host = url.hostname;
    let cfg;
    try { cfg = await loadConfig(env); } catch { return new Response('bve: storage unavailable', { status: 500 }); }
    if (!cfg) return html('<h1>bve</h1><p>Not installed yet. Run the wizard to install bve on this account.</p>', 503);
    const prefix = `/${cfg.securePath}`;
    if (!url.pathname.startsWith(prefix)) return notFound();
    const rest = url.pathname.slice(prefix.length).split('/').filter(Boolean);

    // proxy transports (credential = protocol secret itself)
    if (rest.length === 1 && ['vless', 'trojan', 'ss'].includes(rest[0])) return handleWebSocket(request, cfg, rest[0], ctx);
    if (rest.length === 2 && rest[0] === 'xhttp' && ['vless', 'trojan'].includes(rest[1])) return handleXhttp(request, cfg, rest[1], ctx);
    if (rest.length >= 3 && rest[0] === 'grpc' && ['vless', 'trojan'].includes(rest[1])) return handleGrpc(request, cfg, rest[1], ctx);

    if (rest[0] === 'dns-query') return handleDoh(request);

    if (rest[0] === 'qr') {
      // QR code (SVG) for a subscription URL, mirroring the /sub routes:
      // /qr/<variant>[/<format>] and /qr/rescue. Same trust as the sub
      // links themselves (capability URL under the secure path).
      const isRescue = rest[1] === 'rescue';
      const target = isRescue
        ? `${prefix}/rescue`
        : `${prefix}/sub/${VARIANTS.includes(rest[1]) ? rest[1] : 'plain'}${rest[2] ? '/' + rest[2] : ''}`;
      try {
        return new Response(qrSvg(`https://${host}${target}`), { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'no-store' } });
      } catch { return notFound(); }
    }

    if (rest[0] === 'sub' || rest[0] === 'rescue') {
      const variant = rest[0] === 'rescue' ? 'rescue' : (VARIANTS.includes(rest[1]) ? rest[1] : 'plain');
      const format = rest[0] === 'rescue' ? 'links' : (rest[2] || 'links');
      // profile-title uses the base64: convention so the 🪼 title survives
      // HTTP header encoding (raw non-Latin1 values are rejected by fetch).
      const headers = { 'content-type': 'text/plain; charset=utf-8', 'profile-title': 'base64:' + b64encodeText('🪼 bve'), 'subscription-userinfo': 'upload=0; download=0; total=0; expire=0', 'cache-control': 'no-store' };
      if (variant === 'rescue') return new Response(b64encodeText(generateRescueLinks(cfg, host).join('\n')), { headers });
      if (format === 'xray') return json(generateXray(cfg, host, variant));
      if (format === 'singbox') return json(generateSingbox(cfg, host, variant));
      if (format === 'clash') return new Response(generateClash(cfg, host, variant), { headers: { ...headers, 'content-type': 'text/yaml; charset=utf-8' } });
      return new Response(subscriptionBody(cfg, host, variant), { headers });
    }

    if (rest[0] === 'login') {
      if (request.method === 'POST') {
        const ip = request.headers.get('CF-Connecting-IP') || 'local';
        if (loginRateLimited(ip)) return html(loginPage(cfg, 'Too many attempts — wait a minute.'), 429);
        const form = await request.formData().catch(() => null);
        const username = form?.get('username') || '';
        const password = form?.get('password') || '';
        const okUser = username === cfg.adminUser;
        const okPass = okUser && (await verifyPassword(String(password), cfg.adminPassSalt, cfg.adminPassHash));
        if (!okPass) { recordLoginFailure(ip); return html(loginPage(cfg, 'Invalid username or password.'), 401); }
        recordLoginSuccess(ip);
        const token = await signJwt({ sub: cfg.adminUser }, cfg.jwtSecret);
        return new Response(null, { status: 302, headers: { location: `${prefix}/`, 'set-cookie': sessionCookie(token) } });
      }
      if (await isAuthed(request, cfg)) return new Response(null, { status: 302, headers: { location: `${prefix}/` } });
      return html(loginPage(cfg));
    }
    if (rest[0] === 'logout') {
      return new Response(null, { status: 302, headers: { location: `${prefix}/login`, 'set-cookie': clearCookie() } });
    }
    if (rest[0] === 'api') {
      if (!(await isAuthed(request, cfg))) return json({ ok: false, error: 'unauthorised' }, 401);
      return handleApi(request, cfg, env, rest.slice(1));
    }
    if (rest.length === 0) {
      if (!(await isAuthed(request, cfg))) return new Response(null, { status: 302, headers: { location: `${prefix}/login` } });
      return html(panelPage({ ...cfg, version: VERSION }, host));
    }
    return notFound();
  },
};
export { cleanIPListToText, dec };
