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
import { loadConfig, defaultConfig, saveConfig, parseCleanIPList, cleanIPEntries, validSubCount, VERSION, PORT_LADDER_TLS, PORT_LADDER_PLAIN, EGRESS_PORTS_DEFAULT } from './config.js';
import { verifyPassword, hashPassword, hashNeedsUpgrade, PASSWORD_MIN_LEN, signJwt, verifyJwt, revokeToken, sessionCookie, clearCookie, readSessionCookie, loginRateLimited, recordLoginFailure, recordLoginSuccess, rateLimited, recordFailure, recordSuccess, globalLoginLimited, recordGlobalLoginFailure } from './auth.js';
import { t, validLang } from './i18n.js';
import { StreamBuffer, handleProxySession } from './protocols/session.js';
import { generateLinks, generateXray, generateSingbox, generateClash, subscriptionBody, generateRescueLinks, VARIANTS } from './sub/engine.js';
import { registerWarp, warpConf, generateWireguardKeypair } from './warp.js';
import { loginPage, panelPage } from './ui.js';
import { qrSvg } from './qr.js';
import { fetchManifest, isNewer, applyUpdate, runAutoUpdate, syncSchedule } from './update.js';
import { connectBot, disconnectBot, handleBotUpdate } from './bot.js';
import { b64encodeText, b64decode, bytesEqual, concatBytes, dec, enc, uuidv4, randomToken, ctEqual } from './util.js';

const transportHits = new Map();

// v1.5.1: compare with fixed work. Both inputs are folded into a 64-byte
// window, the loop always runs the same number of iterations, and the length
// difference is mixed into the result — so neither the match position nor the
// input length is observable from timing.
// v1.5.4 (CF-review P2-3): the byte-exact compare lives in util.js only. This
// file used to carry a twin that stringified its inputs, so a Uint8Array passed
// through the string path would have compared '1,2' — a footgun one call-site
// change away from a real bug. Strings are encoded at the call site instead.
const ctEqualStr = (a, b) => ctEqual(enc.encode(String(a)), enc.encode(String(b)));

// v1.5.1: /sub, /qr, /rescue and /dns-query had no limiter at all. A per-IP
// window stops a leaked capability URL from being used as a free amplifier.
const subHits = new Map();
// v1.5.1: sweep on the INSERT path too. The eviction used to live after the
// early return, so a flood of first-seen IPs never reached it and the map grew
// without bound inside one 60 s window.
function sweepHits(map, now, ttl, cap) {
  if (map.size <= cap) return;
  for (const [k, v] of map) if (now - (v.at || 0) > ttl) map.delete(k);
  while (map.size > cap) map.delete(map.keys().next().value);
}
function subLimited(ip, now = Date.now()) {
  const rec = subHits.get(ip);
  if (!rec || now - rec.at > 60000) {
    subHits.set(ip, { at: now, n: 1 });
    sweepHits(subHits, now, 60000, 1024);
    return false;
  }
  rec.n += 1;
  return rec.n > 120;
}

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  // Nothing here should ever land in a search index.
  'x-robots-tag': 'noindex, nofollow, noarchive',
  'cache-control': 'no-store',
  // v1.4.0 (C): HSTS for the panel host (no includeSubDomains — the
  // workers.dev parent is shared). The redirect below is the real fix.
  'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  // v1.5.9 (audit): header parity with the wizard. COOP/CORP stop a panel
  // page from being opened as a window opener or read cross-origin, and the
  // permissions policy denies every device/permission API the panel never
  // uses — a compromised or injected page gets nothing to escalate with.
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), interest-cohort=()',
};
function html(body, status = 200) { return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS } }); }
function json(obj, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...SECURITY_HEADERS } }); }
// v1.5.1: a public worker with proxy traffic answering 404 everywhere is a
// shape of its own. Unknown paths get a generic placeholder page instead.
const PLACEHOLDER = '<!doctype html><html><head><meta charset="utf-8"><title>Welcome</title></head><body><h1>Welcome</h1><p>This page is not available.</p></body></html>';
let activeCfg = null;
// v1.5.9: one in-flight background auto-Warp registration per isolate.
let warpInFlight = false;
// v1.5.4b — subscription bodies are pure functions of (cfg, host, variant,
// format) that measured 3–9 ms of CPU each, and clients re-fetch the exact same
// URL for hours. Keyed on the full config JSON so an entry is never stale; 16
// entries × ~15 KB stays ~240 KB. The rescue list is a real body here (it used
// to be base64 of the join, which is what subscriptionBody already returns for
// the links format)… kept separate so the two shapes cannot drift.
const SUB_MEMO = new Map();
function subBody(cfg, host, variant, format) {
  const key = variant + '|' + format + '|' + host + '|' + JSON.stringify(cfg);
  const hit = SUB_MEMO.get(key);
  if (hit !== undefined) return hit;
  let body;
  if (variant === 'rescue') body = b64encodeText(generateRescueLinks(cfg, host).join('\n'));
  else if (format === 'xray') body = JSON.stringify(generateXray(cfg, host, variant));
  else if (format === 'singbox') body = JSON.stringify(generateSingbox(cfg, host, variant));
  else if (format === 'clash') body = generateClash(cfg, host, variant);
  else body = subscriptionBody(cfg, host, variant);
  if (SUB_MEMO.size >= 16) SUB_MEMO.delete(SUB_MEMO.keys().next().value);
  SUB_MEMO.set(key, body);
  return body;
}
function notFound(cfg) {
  cfg = cfg || activeCfg;
  if (cfg && cfg.softNotFound) return html(PLACEHOLDER, 200);
  return new Response('404 Not Found', { status: 404, headers: { 'content-type': 'text/plain', ...SECURITY_HEADERS } });
}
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
// v1.5.4: the authenticated API had no body cap at all — `request.json()`
// buffered whatever arrived (a session holder could push 100 MB into the
// isolate, and `cleanIPsText` had no length bound either). 64 KiB is far
// more than any real settings payload (the whole clean-IP list is ~2 KB).
const API_MAX_BODY = 64 * 1024;
// Reads a JSON body under a hard cap. Returns { body } on success (always an
// object), { tooLarge: true } when the cap is exceeded, { invalid: true } when
// the JSON is not an object. Never throws and never buffers past the cap.
async function readJsonCapped(request, max = API_MAX_BODY) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > max) {
    // Drain the inbound body before answering 413 — an unread body resets
    // the connection on some runtimes. Drain, never buffer: request.text()
    // here would allocate the whole oversized body inside a 128 MB isolate.
    try { await drainBody(request.body); } catch { /* best effort */ }
    return { tooLarge: true };
  }
  let bytes;
  try { bytes = await readCappedBody(request.body, max); } catch { return { tooLarge: true }; }
  if (bytes === null) return { tooLarge: true };
  let text = new TextDecoder().decode(bytes);
  if (typeof text !== 'string') return { body: {} };
  if (text.length > max) return { tooLarge: true };
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { body: {} }; }
  // JSON `null`/arrays/numbers parse fine and then explode on the first
  // property read, so only a plain object is ever handed to a handler.
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { invalid: true };
  return { body: parsed };
}
// Reads and discards a body without keeping it — used when a 413 must be sent.
async function drainBody(body) {
  if (!body) return;
  const reader = body.getReader();
  for (;;) { const { done } = await reader.read(); if (done) return; }
}
async function readCappedBody(body, max) {
  if (!body) return new Uint8Array(0);
  const reader = body.getReader();
  const chunks = [];
  let total = 0, over = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) { over = true; continue; }   // never cancel: an unread body resets the connection
    if (!over) chunks.push(value);
  }
  return over ? null : concatBytes(...chunks);
}
async function handleDoh(request, cfg) {
  const url = new URL(request.url);
  // v1.3.0 (BPB sweep): the DoH upstream is a panel setting.
  const upstream = (cfg && cfg.dohUpstream) || 'https://cloudflare-dns.com/dns-query';
  try {
    if (request.method === 'POST') {
      const body = await readCappedBody(request.body, DOH_MAX_BODY);
      if (body === null) return json({ error: t(cfg.lang, 'errDohBodyTooLarge') }, 413);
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
  const ctx = auth.ctx || { waitUntil() {} };
  const save = (c) => saveConfig(env, c, { expectedJwtSecret: auth.expectedJwtSecret });
  const action = rest[0];
  if (action === 'settings' && request.method === 'POST') {
    const read = await readJsonCapped(request);
    if (read.tooLarge) return json({ ok: false, error: 'body too large' }, 413);
    if (read.invalid) return json({ ok: false, error: 'expected a JSON object' }, 400);
    const body = read.body;
    // v1.5.1: JSON `null` parses without throwing, so the catch above never
    // fired and the next body.x read raised a TypeError -> 500. Only a plain
    // object is accepted; anything else is treated as an empty body.
    if (typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'expected a JSON object' }, 400);
    if (typeof body.proxyIP === 'string') cfg.proxyIP = body.proxyIP.trim();
    if (typeof body.nat64 === 'boolean') cfg.nat64 = body.nat64;
    // v1.5.9: Warp and Rescue in the subscription are separately toggleable.
    if (typeof body.warpEnabled === 'boolean') cfg.warpEnabled = body.warpEnabled;
    if (typeof body.rescueEnabled === 'boolean') cfg.rescueEnabled = body.rescueEnabled;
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
    // v1.5.4 (audit P2-1): three distinct states, and they must survive a
    // round-trip. `null` = the owner wants the full ladder (all boxes ticked),
    // `[]` = the owner unchecked every port (serve none), a subset = exactly
    // that subset. The old version collapsed "none" into `null`, so an
    // explicit "turn off every cleartext port" re-enabled all 14 — a
    // fail-open on exactly the surface that matters. `undefined` leaves the
    // stored value untouched.
    const portSel = (sel, ladder) => {
      if (!Array.isArray(sel)) return undefined;
      const picked = ladder.filter((p) => sel.includes(p));
      if (picked.length === 0) return [];
      return picked.length === ladder.length ? null : picked;
    };
    if (body.portsTls !== undefined) cfg.portsTls = portSel(body.portsTls, PORT_LADDER_TLS);
    // v1.4.1 (M5): the plain ladder is the full PORT_LADDER_PLAIN, not
    // a hardcoded [80, 8080] — the constant was dead code until now.
    if (body.portsPlain !== undefined) cfg.portsPlain = portSel(body.portsPlain, PORT_LADDER_PLAIN);
    // v1.5.9 (audit): the UI sends egressAllowAll but nothing read it — the
    // checkbox silently did nothing. Coarse gate wins over the per-port lists.
    if (typeof body.egressAllowAll === 'boolean') cfg.egressPorts = body.egressAllowAll ? null : [...EGRESS_PORTS_DEFAULT];
    if (typeof body.updateToken === 'string' && body.updateToken.trim()) cfg.updateToken = body.updateToken.trim();
    if (body.clearUpdateToken === true) cfg.updateToken = '';
    // v1.4.0 (A6): UI language, persisted in the panel config.
    if (typeof body.lang === 'string' && ['en', 'fa', 'ar', 'ru', 'zh', 'es', 'tr', 'de', 'fr'].includes(body.lang)) cfg.lang = body.lang;
    const autoUpdateFlipped = typeof body.autoUpdate === 'boolean' && body.autoUpdate !== cfg.autoUpdate;
    if (typeof body.autoUpdate === 'boolean') cfg.autoUpdate = body.autoUpdate;
    if (body.subCount !== undefined) { const v = validSubCount(body.subCount); if (v !== null) cfg.subCount = v; }
    await save(cfg);
    // v1.5.2: the installer no longer plants a cron on every install, so a
    // flip of the toggle is what adds or removes it. Best-effort and off the
    // response path: a bad token must not fail the save the owner just made.
    if (autoUpdateFlipped && cfg.deploy && cfg.updateToken) {
      ctx.waitUntil(syncSchedule(cfg, fetch).catch(() => {}));
    }
    return json({ ok: true });
  }
  if (action === 'cleanip-rank' && request.method === 'POST') {
    // The owner's browser speed-test results (v1.3.0). Only addresses
    // that are in the saved clean-IP list are accepted, timings are
    // clamped to a sane band, and the stored ranking drives the
    // fronted order of every subscription.
    const read = await readJsonCapped(request);
    if (read.tooLarge) return json({ ok: false, error: 'body too large' }, 413);
    if (read.invalid) return json({ ok: false, error: 'expected a JSON object' }, 400);
    const body = read.body;
    // v1.5.1: JSON `null` parses without throwing, so the catch above never
    // fired and the next body.x read raised a TypeError -> 500. Only a plain
    // object is accepted; anything else is treated as an empty body.
    if (typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'expected a JSON object' }, 400);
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
    const read = await readJsonCapped(request);
    if (read.tooLarge) return json({ ok: false, error: 'body too large' }, 413);
    if (read.invalid) return json({ ok: false, error: 'expected a JSON object' }, 400);
    const body = read.body;
    // v1.5.1: JSON `null` parses without throwing, so the catch above never
    // fired and the next body.x read raised a TypeError -> 500. Only a plain
    // object is accepted; anything else is treated as an empty body.
    if (typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'expected a JSON object' }, 400);
    if (body.do === 'check') {
      try {
        // v1.5.4b: pass the base the installer wrote. Without it fetchManifest
        // throws ('no update base configured') and this endpoint answered 502
        // forever — the alert said "check failed" with no way to fix it.
        const m = await fetchManifest(fetch, cfg.updateBase);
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
    const read = await readJsonCapped(request);
    if (read.tooLarge) return json({ ok: false, error: 'body too large' }, 413);
    if (read.invalid) return json({ ok: false, error: 'expected a JSON object' }, 400);
    const body = read.body;
    // v1.5.1: JSON `null` parses without throwing, so the catch above never
    // fired and the next body.x read raised a TypeError -> 500. Only a plain
    // object is accepted; anything else is treated as an empty body.
    if (typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'expected a JSON object' }, 400);
    if (body.do === 'connect') {
      if (typeof body.token === 'string' && body.token.trim()) cfg.botToken = body.token.trim();
      try {
        const r = await connectBot(cfg, new URL(request.url).hostname, fetch);
        await save(cfg);
        // v1.5.6: no binding code — the first private chat to message the bot owns it.
        return json({ ok: true, username: r.username });
      } catch (e) { return json({ ok: false, error: apiError(cfg.lang, e) }, 502); }
    }
    if (body.do === 'disconnect') {
      await disconnectBot(cfg, fetch);
      await save(cfg);
      return json({ ok: true });
    }
    return json({ ok: false, error: t(cfg.lang, 'errUnknownBotAction') }, 400);
  }
  if (action === 'password' && request.method === 'POST') {
    const read = await readJsonCapped(request);
    if (read.tooLarge) return json({ ok: false, error: 'body too large' }, 413);
    if (read.invalid) return json({ ok: false, error: 'expected a JSON object' }, 400);
    const body = read.body;
    // v1.5.1: JSON `null` parses without throwing, so the catch above never
    // fired and the next body.x read raised a TypeError -> 500. Only a plain
    // object is accepted; anything else is treated as an empty body.
    if (typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'expected a JSON object' }, 400);
    if (!body.next || String(body.next).length < PASSWORD_MIN_LEN) return json({ ok: false, error: t(cfg.lang, 'errPasswordTooShort') }, 400);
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
    // v1.5.1: a password change means "assume the old links leaked" — the
    // capability token goes with the sessions.
    if (cfg.subToken) cfg.subToken = randomToken(12);
    await save(cfg);
    return json({ ok: true });
  }
  if (action === 'rotate' && request.method === 'POST') {
    const read = await readJsonCapped(request);
    if (read.tooLarge) return json({ ok: false, error: 'body too large' }, 413);
    if (read.invalid) return json({ ok: false, error: 'expected a JSON object' }, 400);
    const body = read.body;
    // v1.5.1: JSON `null` parses without throwing, so the catch above never
    // fired and the next body.x read raised a TypeError -> 500. Only a plain
    // object is accepted; anything else is treated as an empty body.
    if (typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'expected a JSON object' }, 400);
    // v1.5.4: 'b2'/'s2' are the opaque keys the panel script now sends; the
    // spelled-out names stay accepted so a cached page keeps working.
    if (body.what === 'uuid') cfg.uuid = uuidv4();
    else if (body.what === 'b2' || body.what === 'trojan') cfg.trojanPassword = randomToken(20);
    else if (body.what === 's2' || body.what === 'ss') cfg.ssPassword = randomToken(20);
    else if (body.what === 'all') {
      // v1.5.1: "rotate everything" also retires the capability token, so a
      // sub URL that leaked from a chat or a screenshot stops working too.
      cfg.uuid = uuidv4();
      cfg.trojanPassword = randomToken(20);
      cfg.ssPassword = randomToken(20);
      if (cfg.subToken) cfg.subToken = randomToken(12);
    } else return json({ ok: false, error: t(cfg.lang, 'errUnknownCredential') }, 400);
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
    const read = await readJsonCapped(request);
    if (read.tooLarge) return json({ ok: false, error: 'body too large' }, 413);
    if (read.invalid) return json({ ok: false, error: 'expected a JSON object' }, 400);
    const body = read.body;
    // v1.5.1: JSON `null` parses without throwing, so the catch above never
    // fired and the next body.x read raised a TypeError -> 500. Only a plain
    // object is accepted; anything else is treated as an empty body.
    if (typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'expected a JSON object' }, 400);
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
// ---------- startup warm-up (v1.5.5, free plan) ----------
// Workers Free allows 10 ms of CPU per request and Paid allows 30 s, so the
// free tier is decided by first-call cost: V8 compiles and optimises a function
// on its first invocation, and that one invocation is what measured 22 ms for
// the panel page and 60 ms for a QR code — both fatal on Free and invisible on
// Paid. Startup has its own 1 second budget and is charged to nobody, so every
// expensive path is invoked once here on a throwaway config. Request cost after
// this is the measured warm number: page 2.3 ms, QR 3.5 ms, sub body 1.8 ms.
// Failures are swallowed — a warm-up must never be able to break the worker.
function warmStartup() {
  // Warm with the LARGEST realistic shape, not a toy config: the per-request
  // cost of the page and of a subscription body scales with the number of
  // configs and clean IPs, and warming a 4-entry config left the real 43-entry
  // render at 12 ms (the measured cold number). These are the same defaults
  // applyDefaults() would build for a full install.
  const base = { ...defaultConfig() };
  base.subCount = 43;
  base.cleanIPs = Array.from({ length: 60 }, (_, i) => `104.${16 + (i % 8)}.${i % 250}.${(i % 200) + 1}:${i % 2 ? 8443 : 443}`);
  base.warp = { endpoint: 'engage.cloudflareclient.com:2408', privateKey: 'a'.repeat(43), peerPublicKey: 'b'.repeat(43), addressV4: '172.16.0.2', reserved: [1, 2, 3] };
  const warmCfg = { ...base, lang: 'en' };
  panelPage(warmCfg, 'warmup.invalid');
  loginPage(warmCfg, '');
  qrSvg('https://warmup.invalid/path/sub/plain?t=warmup000000');
  for (const [v] of VARIANTS) {
    try { subBody(base, 'warmup.invalid', v, 'links'); } catch { /* variant not ready */ }
  }
  for (const f of ['xray', 'singbox', 'clash']) {
    try { subBody(base, 'warmup.invalid', 'plain', f); } catch { /* format not ready */ }
  }
  try { subBody(base, 'warmup.invalid', 'rescue', 'links'); } catch { /* rescue not ready */ }
  // Fire-and-forget: compiles the salted-SHA-256 verify path. Not awaited so a
  // slow crypto backend cannot delay startup; the result is irrelevant.
  verifyPassword('warmup-password', '00'.repeat(16), 'sha256:' + '0'.repeat(64)).catch(() => {});
  // v1.5.9 (publish audit P0): auto-Warp registration on the owner's first
  // panel view runs an X25519 keypair — measured ~6.4 ms warm and materially
  // worse cold, which can blow the Free plan's 10 ms per-request CPU budget.
  // Compile the crypto here, in the 1 s startup budget, not in that request.
  try { generateWireguardKeypair(); } catch { /* warm-up must never break boot */ }
  try { warpConf(base.warp, { amnezia: true, noise: base.warpNoise }); } catch { /* format path */ }
}
try { warmStartup(); } catch { /* never break the worker for a warm-up */ }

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
    try { cfg = await loadConfig(env); } catch { return respond('storage unavailable', 500, { 'content-type': 'text/plain' }); }
    if (!cfg) return html('<h1>panel</h1><p>Not installed yet.</p>', 503);
    // v1.4.2 (H1): the jwtSecret this request's session was verified
    // against, captured before any handler mutates cfg (the password
    // change rotates it). handleApi passes it to saveConfig's guard.
    activeCfg = cfg;
    const authJwtSecret = cfg.jwtSecret;
    const prefix = `/${cfg.securePath}`;
    // v1.4.1: the boundary matters — a bare startsWith(prefix) also
    // matched /<secure>sub, /<secure>login, … as if they were under
    // the secure path. Require an exact match or a '/' boundary.
    if (!(url.pathname === prefix || url.pathname.startsWith(prefix + '/'))) return notFound();
    const rest = url.pathname.slice(prefix.length).split('/').filter(Boolean);

    // v1.5.0 transport limiter, per isolate: 120 new sessions per IP per
    // minute. Sliding minute buckets, evicted lazily.
    function transportLimited(ip, now = Date.now()) {
      const window = Math.floor(now / 60000);
      const key = `${ip}:${window}`;
      const n = ((transportHits.get(key) || {}).n || 0) + 1;
      transportHits.set(key, { at: now, n });
      // v1.5.1: acknowledge that the table is a Map and not an unbounded log.
      if (transportHits.size > 4096) {
        for (const [k, v] of transportHits) if (now - v.at > 60000) transportHits.delete(k);
        while (transportHits.size > 512) transportHits.delete(transportHits.keys().next().value);
      }
      return n > 120;
    }

    // ----- transports (v1.5.0): every transport lives under a per-install
    // random segment /<securePath>/<routeSalt>/…, so probing for the old
    // /<x>/vless shape finds nothing. Panel routes (login, api, sub, qr)
    // stay where they are; the salt is applied to transports only.
    const salt = cfg.routeSalt || '';
    let seg = null;
    if (salt) {
      if (rest[0] === salt) seg = rest.slice(1).filter(Boolean);
      else if (['vless', 'trojan', 'ss', 'xhttp', 'grpc'].includes(rest[0])) return notFound();
    } else {
      // v1.5.1: a config written before 1.5.0 has no salt. Its links say
      // /<secure>/vless, so those exact paths must keep working after an
      // update — applyDefaults deliberately does not retrofit a salt.
      if (['vless', 'trojan', 'ss', 'xhttp', 'grpc'].includes(rest[0])) seg = rest;
    }
    if (seg) {
      // v1.5.1: map the opaque per-install tokens back to protocol/transport.
      const m = cfg.routeMap || {};
      const nameOf = (tok) => {
        if (tok === (m.xhttp || 'xhttp')) return 'xhttp';
        if (tok === (m.grpc || 'grpc')) return 'grpc';
        for (const k of ['vless', 'trojan', 'ss']) if (tok === (m[k] || k)) return k;
        return null;
      };
      seg = seg.map(nameOf).filter(Boolean);
      if (!seg.length) return notFound();
    }
    if (seg) {
      // v1.5.0: cheap per-isolate transport limiter — a single IP opening
      // hundreds of proxy sessions a minute is the shape of an attack, and
      // answering 429 early is cheaper than serving it.
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      if (transportLimited(ip)) return respond('too many sessions', 429, { 'content-type': 'text/plain' });
      if (seg.length === 1 && ['vless', 'trojan', 'ss'].includes(seg[0])) return handleWebSocket(request, cfg, seg[0], ctx);
      if (seg.length === 2 && seg[0] === 'xhttp' && ['vless', 'trojan'].includes(seg[1])) return handleXhttp(request, cfg, seg[1], ctx);
      // v1.5.1: gRPC was unreachable — transportPath emits two segments
      // (<grpcTok>/<protoTok>) but this required three, so every gRPC link
      // answered the placeholder. Accept the canonical two-segment form and
      // also the gRPC-style trailing service/Tun segments clients append.
      if (seg.length >= 2 && seg[0] === 'grpc' && ['vless', 'trojan'].includes(seg[1])) return handleGrpc(request, cfg, seg[1], ctx);
      return notFound();
    }

    // v1.5.0: /sub, /rescue, /qr and /dns-query are capability URLs — they
    // require ?t=<cfg.subToken>. Without it they answer 404 (not 401/403),
    // so a leaked link reveals nothing about the panel.
    // v1.5.1: compare in constant time. A leaked link is bad enough; a
    // timing oracle on the capability token would be worse.
    // v1.5.1: digest both sides first, so the comparison is fixed-length and
    // the length precheck can no longer act as an oracle.
    const tokenOk = (u) => {
      if (!cfg.subToken) return true;
      const given = u.searchParams.get('t') || '';
      if (!given) return false;
      return ctEqualStr(given, cfg.subToken);
    };

    // v1.5.1: capability routes are rate-limited per IP as well as token-gated.
    const capIp = request.headers.get('CF-Connecting-IP') || 'local';
    if (['sub', 'rescue', 'qr', 'dns-query'].includes(rest[0]) && subLimited(capIp)) {
      return respond('too many requests', 429, { 'content-type': 'text/plain' });
    }

    if (rest[0] === 'dns-query') {
      // v1.5.1: off unless enabled — the same 404 as a wrong token, so a
      // disabled route is indistinguishable from a nonexistent one.
      if (!cfg.dohEnabled) return notFound();
      return tokenOk(url) ? handleDoh(request, cfg) : notFound();
    }

    if (rest[0] === 'bot') {
      // Telegram webhook (v1.3.0). Auth = the secret token Telegram
      // echoes in a header (set at Connect time); no session involved.
      if (request.method !== 'POST' || !cfg.botToken || !cfg.botSecret) return notFound();
      const givenSecret = request.headers.get('x-telegram-bot-api-secret-token') || '';
      if (!givenSecret || !ctEqual(enc.encode(givenSecret), enc.encode(cfg.botSecret))) return respond('unauthorised', 401, { 'content-type': 'text/plain' });
      // v1.5.4: Telegram updates are small; a capped read keeps a hostile
      // caller from buffering an arbitrary body before the secret is even
      // known to be good (the secret check above already gates it).
      const botRead = await readJsonCapped(request, 256 * 1024);
      const update = botRead.tooLarge || botRead.invalid ? null : botRead.body;
      // v1.5.1: the bot is a full owner console — it needs the same
      // helpers the panel API uses (warp, update, lang) instead of
      // duplicating them, and it saves through the same guarded writer.
      const botDeps = {
        fetch,
        newUuid: uuidv4,
        registerWarp: (f) => registerWarp(f),
        fetchManifest: (f, base) => fetchManifest(f, base),
        isNewer,
        applyUpdate: (c, f) => applyUpdate(c, f),
        i18n: { validLang },
      };
      if (update) ctx.waitUntil(handleBotUpdate(cfg, host, update, fetch, (c) => saveConfig(env, c, { expectedJwtSecret: cfg.jwtSecret }), botDeps).catch(() => {}));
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
      if (!tokenOk(url)) return notFound();
      const q = cfg.subToken ? '?t=' + encodeURIComponent(cfg.subToken) : '';
      const target = isRescue
        ? `${prefix}/rescue${q}`
        : `${prefix}/sub/${VARIANTS.includes(rest[1]) ? rest[1] : 'plain'}${rest[2] ? '/' + rest[2] : ''}${q}`;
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
      if (!tokenOk(url)) return notFound();
      const variant = rest[0] === 'rescue' ? 'rescue' : (VARIANTS.includes(rest[1]) ? rest[1] : 'plain');
      const format = rest[0] === 'rescue' ? 'links' : (rest[2] || 'links');
      // v1.4.0 (I): no fingerprint headers on subscription responses.
      // The old profile-title (branded) + subscription-userinfo headers
      // identified the panel to any scanner; they serve no function.
      const headers = { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' };
      if (variant === 'rescue') return respond(subBody(cfg, host, 'rescue', 'links'), 200, headers);
      if (format === 'xray') return respond(subBody(cfg, host, variant, 'xray'), 200, { ...headers, 'content-type': 'application/json' });
      if (format === 'singbox') return respond(subBody(cfg, host, variant, 'singbox'), 200, { ...headers, 'content-type': 'application/json' });
      if (format === 'clash') return respond(subBody(cfg, host, variant, 'clash'), 200, { ...headers, 'content-type': 'text/yaml; charset=utf-8' });
      return respond(subBody(cfg, host, variant, 'links'), 200, headers);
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
        // v1.5.4b: the global failure budget — see auth.js. Bounds the ~250 ms
        // PBKDF2 verify no matter how many source addresses are rotated.
        // v1.5.5: the global budget exists ONLY to bound the legacy PBKDF2 hash
        // (132–250 ms of CPU per guess). A salted SHA-256 verify costs ~0.2 ms,
        // so charging KV reads and writes — and an owner lockout — for it would
        // buy nothing. The per-IP limiter still bounds guessing.
        const legacyHash = hashNeedsUpgrade(cfg.adminPassHash);
        if (legacyHash && await globalLoginLimited(env.BVE_STORE)) return html(loginPage(loginCfg, t(loginLang, 'errTooManyAttempts')), 429);
        const declaredLen = Number(request.headers.get('content-length') || 0);
        if (Number.isFinite(declaredLen) && declaredLen > 8192) return html(loginPage(loginCfg), 413);
        const form = await request.formData().catch(() => null);
        const username = form?.get('username') || '';
        const password = form?.get('password') || '';
        // v1.5.1: verify unconditionally. Short-circuiting on the username
        // made "valid user, wrong password" ~8x slower than "no such user"
        // (~120 ms vs ~14 ms), a clean username-enumeration oracle.
        const okUser = username === cfg.adminUser;
        const passOk = await verifyPassword(String(password), cfg.adminPassSalt, cfg.adminPassHash);
        const okPass = okUser && passOk;
        if (!okPass) { if (legacyHash) await recordGlobalLoginFailure(env.BVE_STORE); await recordLoginFailure(ip, env.BVE_STORE); return html(loginPage(loginCfg, t(loginLang, 'errInvalidLogin')), 401); }
        // v1.5.5: a hash made before the SHA-256 scheme is replaced here, once,
        // on the first successful login — a legacy install upgrades itself
        // instead of needing a reinstall (and on the free plan the old PBKDF2
        // verify is the last 130 ms of CPU this install will ever pay).
        if (hashNeedsUpgrade(cfg.adminPassHash)) {
          try {
            const up = await hashPassword(String(password));
            // Re-read before writing so a setting changed in another tab
            // between this request's load and now is not clobbered.
            const fresh = await loadConfig(env, true);
            fresh.adminPassSalt = up.salt; fresh.adminPassHash = up.hash;
            await saveConfig(env, fresh);
          } catch { /* login still succeeds */ }
        }
        await recordLoginSuccess(ip, env.BVE_STORE);
        const token = await signJwt({ sub: cfg.adminUser }, cfg.jwtSecret);
        return respond(null, 302, { location: `${prefix}/`, 'set-cookie': sessionCookie(token) });
      }
      if (await isAuthed(request, cfg, env)) return respond(null, 302, { location: `${prefix}/` });
      return html(loginPage(loginCfg));
    }
    if (rest[0] === 'logout') {
      // v1.5.1: POST only. The panel's logout control is already a form, but a
      // GET handler let any cross-site <img src=…/logout> sign the owner out
      // (and write a KV denylist entry) with no interaction.
      if (request.method !== 'POST') return respond('method not allowed', 405, { allow: 'POST', 'content-type': 'text/plain' });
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
      // v1.5.1: a state-changing API call must be JSON. The session cookie is
      // SameSite=Strict, so a cross-site form post already fails, but a
      // content-type gate closes any future same-site form/multipart path.
      if (request.method === 'POST') {
        const ct = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (ct !== 'application/json') return json({ ok: false, error: 'unsupported media type' }, 415);
      }
      const payload = await getAuthPayload(request, cfg, env);
      // v1.5.4 (CF-review P1-2): this used to answer 401 JSON, which is the only
      // path on the whole worker that confirmed "a live panel exists here"
      // without a capability token or a cookie. Every other unknown path gets
      // the same generic 404, so this one does too. The panel script treats a
      // 404 from /api as "session expired" and bounces to login.
      if (!payload) return notFound();
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      try {
        return await handleApi(request, cfg, env, rest.slice(1), {
          expectedJwtSecret: authJwtSecret,
          // v1.4.2 (L2): per-session key for the password-change cap.
          // Pre-1.4.2 tokens carry no jti, so those fall back to a
          // per-IP bucket for the same endpoint.
          sessionId: payload.jti || `ip:${ip}`,
          ctx,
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
      // v1.5.8: Warp rides in every subscription, so its identity is provisioned
      // once, automatically, on the owner's first panel view — no separate
      // activation step and no button. Registration makes ONE outbound call to
      // Cloudflare's WARP signup (the same class of identity every warp client
      // generates), is persisted to KV, and never recurs. A failure records a
      // cooldown timestamp so a flaky network cannot turn panel loads into a
      // signup loop. Only an authenticated owner view can trigger this.
      if (!cfg.warp && !warpInFlight) {
        const lastAttempt = Number(cfg.warpAttemptAt || 0);
        if (!lastAttempt || Date.now() - lastAttempt > 24 * 60 * 60 * 1000) {
          // v1.5.9: never block the owner's panel render on the signup fetch —
          // run it after the response. A slow or unreachable signup endpoint
          // used to hang the first panel view; ctx.waitUntil lets the page
          // paint immediately and the identity join on the next load.
          warpInFlight = true;
          cfg.warpAttemptAt = Date.now();
          const run = (async () => {
            try {
              const saved = await registerWarp(fetch);
              // v1.5.9 (audit): re-read KV now instead of saving a stale
              // snapshot — a settings change in another tab must not be
              // clobbered (same lost-update class as the v1.4.2 H1 fix).
              const fresh = await loadConfig(env, true);
              fresh.warp = saved;
              fresh.warpAttemptAt = Date.now();
              await saveConfig(env, fresh);
            } catch {
              try {
                const fresh = await loadConfig(env, true);
                fresh.warp = null;
                fresh.warpAttemptAt = Date.now();
                await saveConfig(env, fresh);
              } catch { /* ignore */ }
            }
            finally { warpInFlight = false; }
          })();
          try {
            if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(run);
            else await run;
          } catch { warpInFlight = false; }
        }
      }
      // v1.5.1: the login page already honours ?lang=; the panel silently
      // ignored it, so a Persian owner landed on an English panel. Display
      // only — cfg.lang (the persisted choice) is untouched.
      const viewLang = url.searchParams.get('lang');
      const page = html(panelPage({ ...cfg, version: VERSION, ...(viewLang && validLang(viewLang) !== cfg.lang ? { lang: validLang(viewLang) } : {}) }, host));
      // The Clean-IP speed test times TLS handshakes to the owner's own
      // candidate IPs from their browser — allow exactly those origins
      // in this page's CSP connect-src, nothing more. v1.5.4 (audit P3-3):
      // the "fresh ranges" button fetches Cloudflare's published list, which
      // connect-src 'self' silently blocked (the flow only ever fell back to
      // the built-in ranges). That one documented GET is allowed here.
      const ipOrigins = [...new Set(cleanIPEntries(cfg).map((e) => e.address))].slice(0, 40).map((a) => 'https://' + a).join(' ');
      const connectSrc = ["'self'", 'https://www.cloudflare.com', ipOrigins].filter(Boolean).join(' ');
      page.headers.set('content-security-policy', SECURITY_HEADERS['content-security-policy'].replace("connect-src 'self'", `connect-src ${connectSrc}`));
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
      if (r && r.error) console.error('auto-update failed:', r.error);
      else if (r && r.updated) console.log('auto-update applied:', r.from, '->', r.to);
      else console.log('auto-update skipped:', r && r.skipped);
    }).catch((e) => console.error('auto-update failed:', (e && e.message) || e)));
  },
};
