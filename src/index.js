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
import { loadConfig, saveConfig, parseCleanIPList, cleanIPListToText, cleanIPEntries, validSubCount, VERSION, PORT_LADDER_TLS } from './config.js';
import { verifyPassword, hashPassword, signJwt, verifyJwt, sessionCookie, clearCookie, readSessionCookie, loginRateLimited, recordLoginFailure, recordLoginSuccess } from './auth.js';
import { StreamBuffer, handleProxySession } from './protocols/session.js';
import { generateLinks, generateXray, generateSingbox, generateClash, subscriptionBody, generateRescueLinks, VARIANTS } from './sub/engine.js';
import { registerWarp, warpConf } from './warp.js';
import { loginPage, panelPage } from './ui.js';
import { qrSvg } from './qr.js';
import { fetchManifest, isNewer, applyUpdate, runAutoUpdate } from './update.js';
import { connectBot, disconnectBot, handleBotUpdate } from './bot.js';
import { b64encodeText, b64decode, concatBytes, dec, uuidv4, randomToken } from './util.js';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
  // v1.4.0 (C): HSTS for the panel host (no includeSubDomains — the
  // workers.dev parent is shared). The redirect below is the real fix.
  'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
function html(body, status = 200) { return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS } }); }
function json(obj, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...SECURITY_HEADERS } }); }
function notFound() { return new Response('404 Not Found', { status: 404, headers: { 'content-type': 'text/plain', ...SECURITY_HEADERS } }); }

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
async function handleDoh(request, cfg) {
  const url = new URL(request.url);
  // v1.3.0 (BPB sweep): the DoH upstream is a panel setting.
  const upstream = (cfg && cfg.dohUpstream) || 'https://cloudflare-dns.com/dns-query';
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
    // v1.3.0 — BPB options sweep + update-card fields.
    if (typeof body.dohUpstream === 'string' && /^https:\/\/[^\s]+$/.test(body.dohUpstream.trim())) cfg.dohUpstream = body.dohUpstream.trim();
    if (typeof body.echServerName === 'string' && /^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$/.test(body.echServerName.trim())) cfg.echServerName = body.echServerName.trim();
    if (['chrome', 'firefox', 'safari', 'ios', 'android', 'random', 'unsafe'].includes(body.fingerprint)) cfg.fingerprint = body.fingerprint;
    if (body.warpNoise && typeof body.warpNoise === 'object') {
      const clamp = (v, lo, hi, dflt) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : dflt);
      cfg.warpNoise = {
        jc: clamp(body.warpNoise.jc, 1, 10, 5),
        jmin: clamp(body.warpNoise.jmin, 10, 500, 50),
        jmax: clamp(body.warpNoise.jmax, 10, 1000, 100),
      };
      if (cfg.warpNoise.jmax < cfg.warpNoise.jmin) cfg.warpNoise.jmax = cfg.warpNoise.jmin;
    }
    const portSel = (sel, ladder) => {
      if (!Array.isArray(sel)) return undefined;
      const picked = ladder.filter((p) => sel.includes(p));
      return picked.length && picked.length < ladder.length ? picked : null;
    };
    if (body.portsTls !== undefined) cfg.portsTls = portSel(body.portsTls, PORT_LADDER_TLS);
    if (body.portsPlain !== undefined) cfg.portsPlain = portSel(body.portsPlain, [80, 8080]);
    if (typeof body.updateToken === 'string' && body.updateToken.trim()) cfg.updateToken = body.updateToken.trim();
    if (body.clearUpdateToken === true) cfg.updateToken = '';
    // v1.4.0 (A6): UI language, persisted in the panel config.
    if (typeof body.lang === 'string' && ['en', 'fa', 'ar', 'ru', 'zh', 'es', 'tr', 'de', 'fr'].includes(body.lang)) cfg.lang = body.lang;
    if (typeof body.autoUpdate === 'boolean') cfg.autoUpdate = body.autoUpdate;
    if (body.subCount !== undefined) { const v = validSubCount(body.subCount); if (v !== null) cfg.subCount = v; }
    await saveConfig(env, cfg);
    return json({ ok: true });
  }
  if (action === 'cleanip-rank' && request.method === 'POST') {
    // The owner's browser speed-test results (v1.3.0). Only addresses
    // that are in the saved clean-IP list are accepted, timings are
    // clamped to a sane band, and the stored ranking drives the
    // fronted order of every subscription.
    const body = await request.json().catch(() => ({}));
    if (body.clear === true) {
      cfg.cleanIPRanking = null;
      cfg.cleanIPRankedAt = '';
      await saveConfig(env, cfg);
      return json({ ok: true, cleared: true });
    }
    const allowed = new Set(cleanIPEntries(cfg).map((e) => e.address));
    const seen = new Set();
    const results = [];
    for (const r of Array.isArray(body.results) ? body.results : []) {
      if (!r || !allowed.has(r.address) || seen.has(r.address)) continue;
      const ms = Number(r.ms);
      if (!Number.isFinite(ms) || ms <= 0) continue;
      seen.add(r.address);
      results.push({ address: r.address, ms: Math.min(60000, Math.round(ms)) });
      if (results.length >= 64) break;
    }
    if (!results.length) return json({ ok: false, error: 'no usable measurements' }, 400);
    results.sort((a, b) => a.ms - b.ms);
    cfg.cleanIPRanking = results;
    cfg.cleanIPRankedAt = new Date().toISOString();
    await saveConfig(env, cfg);
    return json({ ok: true, saved: results.length });
  }
  if (action === 'update' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (body.do === 'check') {
      try {
        const m = await fetchManifest(fetch);
        return json({ ok: true, current: VERSION, latest: m.version, updateAvailable: isNewer(m.version, VERSION) });
      } catch (e) { return json({ ok: false, error: String(e.message || e) }, 502); }
    }
    if (body.do === 'apply') {
      try {
        const r = await applyUpdate(cfg, fetch);
        return json({ ok: true, ...r });
      } catch (e) { return json({ ok: false, error: String(e.message || e) }, 502); }
    }
    return json({ ok: false, error: 'unknown update action' }, 400);
  }
  if (action === 'bot' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (body.do === 'connect') {
      if (typeof body.token === 'string' && body.token.trim()) cfg.botToken = body.token.trim();
      try {
        const r = await connectBot(cfg, new URL(request.url).hostname, fetch);
        await saveConfig(env, cfg);
        return json({ ok: true, username: r.username });
      } catch (e) { return json({ ok: false, error: String(e.message || e) }, 502); }
    }
    if (body.do === 'disconnect') {
      await disconnectBot(cfg, fetch);
      await saveConfig(env, cfg);
      return json({ ok: true });
    }
    return json({ ok: false, error: 'unknown bot action' }, 400);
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
    return new Response(warpConf(cfg.warp, { amnezia: pro, noise: cfg.warpNoise }), { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });
  }
  return json({ ok: false, error: 'unknown action' }, 404);
}

// ---------- main ----------
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // v1.4.0 (C): force HTTPS. An http:// request used to fall through
    // to the login handler, whose relative 302 kept the browser on
    // plain HTTP ("Not Secure"). Redirect to the https equivalent first.
    // Gated to workers.dev / pages.dev hosts so local dev and Miniflare
    // tests (plain http://localhost) keep working.
    if (url.protocol === 'http:' && (url.hostname.endsWith('.workers.dev') || url.hostname.endsWith('.pages.dev'))) {
      return new Response(null, { status: 301, headers: { location: `https://${url.host}${url.pathname}${url.search}`, ...SECURITY_HEADERS } });
    }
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

    if (rest[0] === 'dns-query') return handleDoh(request, cfg);

    if (rest[0] === 'bot') {
      // Telegram webhook (v1.3.0). Auth = the secret token Telegram
      // echoes in a header (set at Connect time); no session involved.
      if (request.method !== 'POST' || !cfg.botToken || !cfg.botSecret) return notFound();
      if (request.headers.get('x-telegram-bot-api-secret-token') !== cfg.botSecret) return new Response('unauthorised', { status: 401 });
      const update = await request.json().catch(() => null);
      if (update) ctx.waitUntil(handleBotUpdate(cfg, host, update, fetch, (c) => saveConfig(env, c)).catch(() => {}));
      return json({ ok: true });
    }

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
      // v1.4.0 (I): no fingerprint headers on subscription responses.
      // The old profile-title (branded) + subscription-userinfo headers
      // identified the panel to any scanner; they serve no function.
      const headers = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' };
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
      const page = html(panelPage({ ...cfg, version: VERSION }, host));
      // The Clean-IP speed test times TLS handshakes to the owner's own
      // candidate IPs from their browser — allow exactly those origins
      // in this page's CSP connect-src, nothing more.
      const ipOrigins = [...new Set(cleanIPEntries(cfg).map((e) => e.address))].slice(0, 40).map((a) => 'https://' + a).join(' ');
      if (ipOrigins) page.headers.set('content-security-policy', SECURITY_HEADERS['content-security-policy'].replace("connect-src 'self'", `connect-src 'self' ${ipOrigins}`));
      return page;
    }
    return notFound();
  },
  // Weekly auto-update (v1.3.0). The wizard sets the cron schedule for
  // Worker installs; Pages has no cron triggers (manual updates there).
  // Toggle is OFF by default and a no-op without a saved update token.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runAutoUpdate(env, fetch).catch(() => {}));
  },
};
export { cleanIPListToText, dec };
