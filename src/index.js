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
import { loadConfig, saveConfig, parseCleanIPList, cleanIPListToText, cleanIPEntries, validSubCount, VERSION, PORT_LADDER_TLS, PORT_LADDER_PLAIN } from './config.js';
import { verifyPassword, hashPassword, signJwt, verifyJwt, revokeToken, sessionCookie, clearCookie, readSessionCookie, loginRateLimited, recordLoginFailure, recordLoginSuccess, rateLimited, recordFailure, recordSuccess } from './auth.js';
import { t, validLang } from './i18n.js';
import { StreamBuffer, handleProxySession } from './protocols/session.js';
import { generateLinks, generateXray, generateSingbox, generateClash, subscriptionBody, generateRescueLinks, VARIANTS } from './sub/engine.js';
import { registerWarp, warpConf } from './warp.js';
import { loginPage, panelPage } from './ui.js';
import { qrSvg } from './qr.js';
import { fetchManifest, isNewer, applyUpdate, runAutoUpdate } from './update.js';
import { connectBot, disconnectBot, handleBotUpdate, generateBindCode } from './bot.js';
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
// v1.4.1 (M9): every other Response in this file goes through respond(),
// which spreads SECURITY_HEADERS — no response path may construct a
// bare `new Response` any more (the 101 upgrade is the only exception,
// and it carries the headers inline).
function respond(body, status = 200, headers = {}) { return new Response(body, { status, headers: { ...SECURITY_HEADERS, ...headers } }); }

// v1.4.1 (M16): API errors are surfaced verbatim in the panel UI
// (msg.textContent), so literal errors go through t(). Dynamic errors
// (thrown by update/bot/warp internals) are mapped by prefix below —
// known technical messages get a translated key, anything unknown
// passes through verbatim because it is diagnostics, not UI copy.
const API_ERROR_KEYS = [
  ['no update token saved', 'errNoUpdateToken'],
  ['deploy target unknown', 'errDeployTargetUnknown'],
  ['update manifest fetch failed', 'errUpdateManifestFetch'],
  ['update manifest is malformed', 'errUpdateManifestMalformed'],
  ['update bundle fetch failed', 'errUpdateBundleFetch'],
  ['update bundle looks empty', 'errUpdateBundleEmpty'],
  ['update bundle hash mismatch', 'errUpdateBundleHash'],
  ['update bundle URL must use https', 'errUpdateBundleHttps'],
  ['update bundle must be same-origin', 'errUpdateBundleOrigin'],
  ['update manifest bundle must be', 'errUpdateBundleMalformed'],
  ['update bundle URL is malformed', 'errUpdateBundleMalformed'],
  ['paste a bot token first', 'errBotTokenMissing'],
  ['Telegram API', 'errTelegramApi'],
  ['warp registration failed', 'errWarpRegistration'],
  ['Cloudflare API', 'errCloudflareApi'],
];
function apiError(lang, e) {
  const msg = String((e && e.message) || e || '');
  for (const [prefix, key] of API_ERROR_KEYS) if (msg.startsWith(prefix)) return t(lang, key);
  return msg;
}

async function getAuthPayload(request, cfg, env) {
  const token = readSessionCookie(request);
  if (!token) return null;
  // v1.4.2 (L1): the KV store is passed so verifyJwt can check the
  // logout denylist — a revoked jti returns null here.
  const payload = await verifyJwt(token, cfg.jwtSecret, env.BVE_STORE);
  return payload && payload.sub === cfg.adminUser ? payload : null;
}
async function isAuthed(request, cfg, env) {
  return !!(await getAuthPayload(request, cfg, env));
}

// ---------- transports ----------
function handleWebSocket(request, cfg, protocol, ctx) {
  if (request.headers.get('Upgrade') !== 'websocket') return respond('Expected websocket', 426, { 'content-type': 'text/plain' });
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
  // Security headers ride on the 101 too (the one bare `new Response`
  // left in this file — the WebSocket object cannot go through respond()).
  return new Response(null, { status: 101, webSocket: client, headers: SECURITY_HEADERS });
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
  return respond(readable, 200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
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
  return respond(readable, 200, { 'content-type': 'application/grpc', 'cache-control': 'no-store' });
}

// ---------- DoH ----------
// v1.4.1: this route used to proxy arbitrary POST bodies of any size
// with the upstream content-type copied verbatim, and an upstream
// fetch throwing meant an uncaught Worker 500. Now: POST bodies are
// capped (DNS messages are at most 64 KiB), the binary content-type is
// forced to application/dns-message (the ?name= JSON path answers
// application/dns-json explicitly — never a verbatim upstream copy),
// and any upstream failure is a 502 JSON error.
const DOH_MAX_BODY = 65535;
const DOH_MAX_DNS_PARAM = 4096;
async function readCappedBody(body, max) {
  if (!body) return new Uint8Array(0);
  const reader = body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) { try { await reader.cancel(); } catch { /* ignore */ } throw new Error('request body too large'); }
    chunks.push(value);
  }
  return concatBytes(...chunks);
}
async function handleDoh(request, cfg) {
  const url = new URL(request.url);
  // v1.3.0 (BPB sweep): the DoH upstream is a panel setting.
  const upstream = (cfg && cfg.dohUpstream) || 'https://cloudflare-dns.com/dns-query';
  try {
    if (request.method === 'POST') {
      let body;
      try { body = await readCappedBody(request.body, DOH_MAX_BODY); } catch { return json({ error: t(cfg.lang, 'errDohBodyTooLarge') }, 413); }
      const res = await fetch(upstream, { method: 'POST', headers: { 'content-type': 'application/dns-message', accept: 'application/dns-message' }, body });
      return respond(res.body, res.status, { 'content-type': 'application/dns-message', 'cache-control': 'no-store' });
    }
    const dns = url.searchParams.get('dns');
    const name = url.searchParams.get('name');
    if (dns) {
      if (dns.length > DOH_MAX_DNS_PARAM) return json({ error: t(cfg.lang, 'errDohBodyTooLarge') }, 413);
      const res = await fetch(`${upstream}?dns=${encodeURIComponent(dns)}`, { headers: { accept: 'application/dns-message' } });
      return respond(res.body, res.status, { 'content-type': 'application/dns-message', 'cache-control': 'no-store' });
    }
    if (name) {
      const res = await fetch(`${upstream}?name=${encodeURIComponent(name)}&type=${encodeURIComponent(url.searchParams.get('type') || 'A')}`, { headers: { accept: 'application/dns-json' } });
      return respond(res.body, res.status, { 'content-type': 'application/dns-json', 'cache-control': 'no-store' });
    }
    return json({ error: t(cfg.lang, 'errMissingDnsParam') }, 400);
  } catch {
    return json({ error: t(cfg.lang, 'errDohUpstream') }, 502);
  }
}
export { handleDoh };

// ---------- panel API ----------
// `auth` carries what the request authenticated with: the jwtSecret in
// force when the session was verified, and the session id (JWT jti).
// Every save below goes through `save`, which passes the authenticated
// secret to saveConfig's v1.4.2 (H1) guard — a stale isolate cannot
// write a rotated secret back to KV.
async function handleApi(request, cfg, env, rest, auth = {}) {
  const save = (c) => saveConfig(env, c, { expectedJwtSecret: auth.expectedJwtSecret });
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
    // v1.4.1 (M5): the plain ladder is the full PORT_LADDER_PLAIN, not
    // a hardcoded [80, 8080] — the constant was dead code until now.
    if (body.portsPlain !== undefined) cfg.portsPlain = portSel(body.portsPlain, PORT_LADDER_PLAIN);
    if (typeof body.updateToken === 'string' && body.updateToken.trim()) cfg.updateToken = body.updateToken.trim();
    if (body.clearUpdateToken === true) cfg.updateToken = '';
    // v1.4.0 (A6): UI language, persisted in the panel config.
    if (typeof body.lang === 'string' && ['en', 'fa', 'ar', 'ru', 'zh', 'es', 'tr', 'de', 'fr'].includes(body.lang)) cfg.lang = body.lang;
    if (typeof body.autoUpdate === 'boolean') cfg.autoUpdate = body.autoUpdate;
    if (body.subCount !== undefined) { const v = validSubCount(body.subCount); if (v !== null) cfg.subCount = v; }
    await save(cfg);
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
      await save(cfg);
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
    if (!results.length) return json({ ok: false, error: t(cfg.lang, 'errNoMeasurements') }, 400);
    results.sort((a, b) => a.ms - b.ms);
    cfg.cleanIPRanking = results;
    cfg.cleanIPRankedAt = new Date().toISOString();
    await save(cfg);
    return json({ ok: true, saved: results.length });
  }
  if (action === 'update' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (body.do === 'check') {
      try {
        const m = await fetchManifest(fetch);
        return json({ ok: true, current: VERSION, latest: m.version, updateAvailable: isNewer(m.version, VERSION) });
      } catch (e) { return json({ ok: false, error: apiError(cfg.lang, e) }, 502); }
    }
    if (body.do === 'apply') {
      try {
        const r = await applyUpdate(cfg, fetch);
        return json({ ok: true, ...r });
      } catch (e) { return json({ ok: false, error: apiError(cfg.lang, e) }, 502); }
    }
    return json({ ok: false, error: t(cfg.lang, 'errUnknownUpdateAction') }, 400);
  }
  if (action === 'bot' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (body.do === 'connect') {
      if (typeof body.token === 'string' && body.token.trim()) cfg.botToken = body.token.trim();
      try {
        const r = await connectBot(cfg, new URL(request.url).hostname, fetch);
        await save(cfg);
        return json({ ok: true, username: r.username, bindCode: r.bindCode });
      } catch (e) { return json({ ok: false, error: apiError(cfg.lang, e) }, 502); }
    }
    // v1.4.2 (L3): mint a fresh one-time binding code. The owner reads
    // it from the panel card and sends `/start <code>` to the bot; the
    // code is never sent to Telegram or logged anywhere.
    if (body.do === 'bind-code') {
      if (!cfg.botToken) return json({ ok: false, error: t(cfg.lang, 'errBotTokenMissing') }, 400);
      const code = generateBindCode(cfg);
      await save(cfg);
      return json({ ok: true, code });
    }
    if (body.do === 'disconnect') {
      await disconnectBot(cfg, fetch);
      await save(cfg);
      return json({ ok: true });
    }
    return json({ ok: false, error: t(cfg.lang, 'errUnknownBotAction') }, 400);
  }
  if (action === 'password' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (!body.next || String(body.next).length < 8) return json({ ok: false, error: t(cfg.lang, 'errPasswordTooShort') }, 400);
    // v1.4.2 (L2): the same 8/min KV cap as login, reusing the H2
    // per-attempt mechanism, keyed per session (the JWT jti — a stolen
    // token can only guess 8 current passwords a minute before it is
    // locked out of this endpoint, instead of brute-forcing without
    // limit). Sessions from pre-1.4.2 tokens carry no jti; those share
    // a per-IP bucket instead. Only actual password guesses count —
    // the too-short check above does not. A success clears the
    // attempts (the session dies anyway via the rotation below).
    const sessionKey = auth.sessionId || 'no-session';
    if (await rateLimited('password', sessionKey, env.BVE_STORE)) return json({ ok: false, error: t(cfg.lang, 'errTooManyAttempts') }, 429);
    const ok = await verifyPassword(String(body.current || ''), cfg.adminPassSalt, cfg.adminPassHash);
    if (!ok) { await recordFailure('password', sessionKey, env.BVE_STORE); return json({ ok: false, error: t(cfg.lang, 'errCurrentPasswordIncorrect') }, 403); }
    await recordSuccess('password', sessionKey, env.BVE_STORE);
    const { salt, hash } = await hashPassword(String(body.next));
    cfg.adminPassSalt = salt; cfg.adminPassHash = hash;
    // v1.4.1 (M7): rotate the JWT secret on password change. JWTs are
    // signed with this secret (auth.js), so every session issued before
    // the change — including the caller's own — stops verifying at once
    // instead of staying valid for its full 24h. The caller is sent
    // back to the login page on the next request; that is intended.
    // (Note: other isolates may still hold the old secret in their
    // 30s config cache, so invalidation there lags by up to 30s — but
    // v1.4.2 (H1) saveConfig guard means a stale isolate can no longer
    // write the old secret back to KV and revive those sessions.)
    cfg.jwtSecret = randomToken(36);
    await save(cfg);
    return json({ ok: true });
  }
  if (action === 'rotate' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (body.what === 'uuid') cfg.uuid = uuidv4();
    else if (body.what === 'trojan') cfg.trojanPassword = randomToken(20);
    else if (body.what === 'ss') cfg.ssPassword = randomToken(20);
    else return json({ ok: false, error: t(cfg.lang, 'errUnknownCredential') }, 400);
    await save(cfg);
    return json({ ok: true });
  }
  // Warp config download is checked FIRST: the old order matched the
  // POST registration branch before this one, so a POST to the conf
  // URL silently overwrote cfg.warp with a fresh identity.
  if (action === 'warp' && rest[1] === 'conf') {
    if (!cfg.warp) return respond('warp not configured', 404, { 'content-type': 'text/plain' });
    const pro = new URL(request.url).searchParams.get('pro') === '1';
    return respond(warpConf(cfg.warp, { amnezia: pro, noise: cfg.warpNoise }), 200, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
  }
  if (action === 'warp' && request.method === 'POST') {
    // Registration only on the bare /api/warp route (rest.length === 1).
    if (rest.length !== 1) return json({ ok: false, error: t(cfg.lang, 'errUnknownAction') }, 404);
    const body = await request.json().catch(() => ({}));
    // v1.4.1: re-registering overwrites the existing Warp identity, so
    // it requires an explicit force flag. UI contract: the panel sends
    // POST /api/warp with JSON body {"force": true} only after the
    // owner confirms (confirm() in the UI); without force and with an
    // existing identity this answers 409 and changes nothing.
    if (cfg.warp && body.force !== true) return json({ ok: false, error: t(cfg.lang, 'errWarpAlreadyConfigured') }, 409);
    try {
      cfg.warp = await registerWarp(fetch);
      await save(cfg);
      return json({ ok: true });
    } catch (e) { return json({ ok: false, error: apiError(cfg.lang, e) }, 502); }
  }
  return json({ ok: false, error: t(cfg.lang, 'errUnknownAction') }, 404);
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
      return respond(null, 301, { location: `https://${url.host}${url.pathname}${url.search}` });
    }
    const host = url.hostname;
    let cfg;
    try { cfg = await loadConfig(env); } catch { return respond('bve: storage unavailable', 500, { 'content-type': 'text/plain' }); }
    if (!cfg) return html('<h1>bve</h1><p>Not installed yet. Run the wizard to install bve on this account.</p>', 503);
    // v1.4.2 (H1): the jwtSecret this request's session was verified
    // against, captured before any handler mutates cfg (the password
    // change rotates it). handleApi passes it to saveConfig's guard.
    const authJwtSecret = cfg.jwtSecret;
    const prefix = `/${cfg.securePath}`;
    // v1.4.1: the boundary matters — a bare startsWith(prefix) also
    // matched /<secure>sub, /<secure>login, … as if they were under
    // the secure path. Require an exact match or a '/' boundary.
    if (!(url.pathname === prefix || url.pathname.startsWith(prefix + '/'))) return notFound();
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
      if (request.headers.get('x-telegram-bot-api-secret-token') !== cfg.botSecret) return respond('unauthorised', 401, { 'content-type': 'text/plain' });
      const update = await request.json().catch(() => null);
      if (update) ctx.waitUntil(handleBotUpdate(cfg, host, update, fetch, (c) => saveConfig(env, c, { expectedJwtSecret: cfg.jwtSecret })).catch(() => {}));
      return json({ ok: true });
    }

    if (rest[0] === 'qr') {
      // QR code (SVG) for a subscription URL, mirroring the /sub routes:
      // /qr/<variant>[/<format>] and /qr/rescue. Same trust as the sub
      // links themselves (capability URL under the secure path).
      // v1.4.1: an unknown variant/format used to silently default to
      // plain — now it 404s, like /sub.
      const isRescue = rest[1] === 'rescue';
      if (isRescue && rest[2] !== undefined) return notFound();
      if (!isRescue && rest[1] !== undefined && !VARIANTS.includes(rest[1])) return notFound();
      if (rest[2] !== undefined && !['links', 'xray', 'singbox', 'clash'].includes(rest[2])) return notFound();
      if (rest.length > 3) return notFound();
      const target = isRescue
        ? `${prefix}/rescue`
        : `${prefix}/sub/${VARIANTS.includes(rest[1]) ? rest[1] : 'plain'}${rest[2] ? '/' + rest[2] : ''}`;
      try {
        return respond(qrSvg(`https://${host}${target}`), 200, { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'no-store' });
      } catch { return notFound(); }
    }

    if (rest[0] === 'sub' || rest[0] === 'rescue') {
      // v1.4.1: unknown variant/format 404s instead of silently
      // serving plain links (/sub/xyz, /sub/plain/bogus).
      if (rest[0] === 'rescue' && rest.length > 1) return notFound();
      if (rest[0] === 'sub' && rest.length > 3) return notFound();
      if (rest[0] === 'sub' && rest[1] !== undefined && !VARIANTS.includes(rest[1])) return notFound();
      if (rest[0] === 'sub' && rest[2] !== undefined && !['links', 'xray', 'singbox', 'clash'].includes(rest[2])) return notFound();
      const variant = rest[0] === 'rescue' ? 'rescue' : (VARIANTS.includes(rest[1]) ? rest[1] : 'plain');
      const format = rest[0] === 'rescue' ? 'links' : (rest[2] || 'links');
      // v1.4.0 (I): no fingerprint headers on subscription responses.
      // The old profile-title (branded) + subscription-userinfo headers
      // identified the panel to any scanner; they serve no function.
      const headers = { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' };
      if (variant === 'rescue') return respond(b64encodeText(generateRescueLinks(cfg, host).join('\n')), 200, headers);
      if (format === 'xray') return json(generateXray(cfg, host, variant));
      if (format === 'singbox') return json(generateSingbox(cfg, host, variant));
      if (format === 'clash') return respond(generateClash(cfg, host, variant), 200, { ...headers, 'content-type': 'text/yaml; charset=utf-8' });
      return respond(subscriptionBody(cfg, host, variant), 200, headers);
    }

    if (rest[0] === 'login') {
      // v1.4.1 (M15): the login page is unauthenticated, so it cannot
      // use the persisted cfg.lang (changing that needs a session).
      // A validated ?lang= query param picks the login-page language
      // instead — anything outside the 9-language list falls back to
      // 'en' (validLang). The switcher on the page itself is plain
      // ?lang= links, and the POST keeps the query (action=""), so a
      // failed login re-renders in the same language.
      const loginLang = validLang(url.searchParams.get('lang'));
      const loginCfg = { ...cfg, lang: loginLang };
      if (request.method === 'POST') {
        const ip = request.headers.get('CF-Connecting-IP') || 'local';
        // v1.4.1 (M8): the limiter is KV-backed via env.BVE_STORE, so
        // it holds across isolates (see auth.js for the fallback).
        if (await loginRateLimited(ip, env.BVE_STORE)) return html(loginPage(loginCfg, t(loginLang, 'errTooManyAttempts')), 429);
        const form = await request.formData().catch(() => null);
        const username = form?.get('username') || '';
        const password = form?.get('password') || '';
        const okUser = username === cfg.adminUser;
        const okPass = okUser && (await verifyPassword(String(password), cfg.adminPassSalt, cfg.adminPassHash));
        if (!okPass) { await recordLoginFailure(ip, env.BVE_STORE); return html(loginPage(loginCfg, t(loginLang, 'errInvalidLogin')), 401); }
        await recordLoginSuccess(ip, env.BVE_STORE);
        const token = await signJwt({ sub: cfg.adminUser }, cfg.jwtSecret);
        return respond(null, 302, { location: `${prefix}/`, 'set-cookie': sessionCookie(token) });
      }
      if (await isAuthed(request, cfg, env)) return respond(null, 302, { location: `${prefix}/` });
      return html(loginPage(loginCfg));
    }
    if (rest[0] === 'logout') {
      // v1.4.2 (L1): server-side revocation — the session's jti goes
      // on the KV denylist (see auth.js revokeToken), so a copied
      // cookie dies with logout instead of staying usable for up to
      // 24 h. Only this session is revoked; the owner's other sessions
      // stay valid. Logout still clears the cookie even if revocation
      // fails (no token, bad token, or a KV hiccup).
      const token = readSessionCookie(request);
      if (token) { try { await revokeToken(token, cfg.jwtSecret, env.BVE_STORE); } catch { /* cookie is still cleared below */ } }
      return respond(null, 302, { location: `${prefix}/login`, 'set-cookie': clearCookie() });
    }
    if (rest[0] === 'api') {
      const payload = await getAuthPayload(request, cfg, env);
      if (!payload) return json({ ok: false, error: t(cfg.lang, 'errUnauthorised') }, 401);
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      try {
        return await handleApi(request, cfg, env, rest.slice(1), {
          expectedJwtSecret: authJwtSecret,
          // v1.4.2 (L2): per-session key for the password-change cap.
          // Pre-1.4.2 tokens carry no jti, so those fall back to a
          // per-IP bucket for the same endpoint.
          sessionId: payload.jti || `ip:${ip}`,
        });
      } catch (e) {
        // v1.4.2 (H1): a stale-isolate save was refused — the session
        // was killed by a rotation elsewhere, so answer 401 (log in
        // again) instead of an uncaught 500.
        if (String((e && e.message) || '').startsWith('stale config')) return json({ ok: false, error: t(cfg.lang, 'errUnauthorised') }, 401);
        throw e;
      }
    }
    if (rest.length === 0) {
      if (!(await isAuthed(request, cfg, env))) return respond(null, 302, { location: `${prefix}/login` });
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
  // v1.4.1: the outcome is logged — a failing weekly update used to be
  // swallowed silently (runAutoUpdate also logs its own failures).
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runAutoUpdate(env, fetch).then((r) => {
      if (r && r.error) console.error('bve auto-update failed:', r.error);
      else if (r && r.updated) console.log('bve auto-update applied:', r.from, '->', r.to);
      else console.log('bve auto-update skipped:', r && r.skipped);
    }).catch((e) => console.error('bve auto-update failed:', (e && e.message) || e)));
  },
};
export { cleanIPListToText, dec };
