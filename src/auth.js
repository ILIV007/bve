// bve — auth: PBKDF2 password hashing + JWT (HS256) on WebCrypto. Agent: Rick
import { enc, dec, b64encode, b64decode, concatBytes, bytesEqual, randomBytes, toHex } from './util.js';

function b64url(bytes) { return b64encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64urlDecode(str) { return b64decode(str.replace(/-/g, '+').replace(/_/g, '/')); }

function parseSaltHex(saltHex) {
  // v1.4.1: validate the stored salt instead of trusting String.match.
  // The old `saltHex.match(/../g)` turned any malformed hex into
  // NaN -> 0 bytes, silently verifying against a wrong salt. A bad salt
  // is a corrupt config, not a password to check — throw, and let
  // verifyPassword turn it into a plain "no".
  if (typeof saltHex !== 'string' || !/^[0-9a-fA-F]+$/.test(saltHex) || saltHex.length % 2 !== 0) throw new Error('invalid password salt');
  return Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16)));
}

export async function hashPassword(password, saltHex) {
  const salt = saltHex ? parseSaltHex(saltHex) : randomBytes(16);
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256);
  return { salt: toHex(salt), hash: toHex(new Uint8Array(bits)) };
}
export async function verifyPassword(password, saltHex, expectedHashHex) {
  let hash;
  try { ({ hash } = await hashPassword(password, saltHex)); } catch { return false; }
  const a = enc.encode(hash);
  const b = enc.encode(expectedHashHex || '');
  return a.length === b.length && bytesEqual(a, b);
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function signJwt(payload, secret, ttlSeconds = 24 * 3600) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const body = { ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const data = `${b64url(enc.encode(JSON.stringify(header)))}.${b64url(enc.encode(JSON.stringify(body)))}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(data));
  return `${data}.${b64url(new Uint8Array(sig))}`;
}
export async function verifyJwt(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const data = `${parts[0]}.${parts[1]}`;
  let sig;
  try { sig = b64urlDecode(parts[2]); } catch { return null; }
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), sig, enc.encode(data));
  if (!ok) return null;
  let payload;
  try { payload = JSON.parse(dec.decode(b64urlDecode(parts[1]))); } catch { return null; }
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}
export function sessionCookie(token) {
  return `bve_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=86400`;
}
export function clearCookie() {
  return 'bve_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';
}
export function readSessionCookie(request) {
  const cookie = request.headers.get('Cookie') || '';
  const m = cookie.match(/(?:^|;\s*)bve_session=([^;]+)/);
  return m ? m[1] : null;
}

// Login rate limiter: 8 failures/min/IP.
//
// Primary store is KV (pass env.BVE_STORE as `kv` — the login handler in
// index.js always does), keyed by IP + minute bucket, so the limit holds
// across isolates; keys self-expire via expirationTtl. Caveats, stated
// honestly: KV has no atomic increment, so a simultaneous burst can
// slip a couple of attempts past 8 (read-modify-write race), and a
// burst straddling a minute boundary can reach 8 + 8 in the worst case
// (fixed-window counting). Both are acceptable for a login throttle.
//
// When no KV store is passed (unit tests / KV-less dev only), an
// in-memory per-isolate map is used instead. Entries older than the
// window are evicted on every call, so the table can no longer grow
// without bound — but the limit then holds per isolate only, and a
// burst spread across isolates can exceed 8/min. That fallback is a
// degraded mode, not the production path.
const RATE_LIMIT_MAX = 8;
const RATE_LIMIT_WINDOW_MS = 60_000;
const attempts = new Map();
function rateLimitKey(ip, now = Date.now()) {
  return `ratelimit:login:${Math.floor(now / RATE_LIMIT_WINDOW_MS)}:${encodeURIComponent(ip)}`;
}
function evictStaleAttempts(now) {
  for (const [ip, rec] of attempts) if (now - rec.windowStart > RATE_LIMIT_WINDOW_MS) attempts.delete(ip);
}
export async function loginRateLimited(ip, kv) {
  if (kv) {
    const raw = await kv.get(rateLimitKey(ip));
    return (parseInt(raw || '0', 10) || 0) >= RATE_LIMIT_MAX;
  }
  const now = Date.now();
  evictStaleAttempts(now);
  const rec = attempts.get(ip);
  return !!rec && rec.count >= RATE_LIMIT_MAX;
}
export async function recordLoginFailure(ip, kv) {
  if (kv) {
    const key = rateLimitKey(ip);
    const raw = await kv.get(key);
    const next = (parseInt(raw || '0', 10) || 0) + 1;
    await kv.put(key, String(next), { expirationTtl: 120 });
    return;
  }
  const now = Date.now();
  evictStaleAttempts(now);
  const rec = attempts.get(ip) || { count: 0, windowStart: now };
  if (now - rec.windowStart > RATE_LIMIT_WINDOW_MS) { rec.count = 0; rec.windowStart = now; }
  rec.count += 1;
  attempts.set(ip, rec);
}
export async function recordLoginSuccess(ip, kv) {
  if (kv) {
    if (typeof kv.delete === 'function') await kv.delete(rateLimitKey(ip)).catch(() => {});
    return;
  }
  attempts.delete(ip);
}
export { concatBytes };
