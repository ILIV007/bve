// bve — auth: PBKDF2 password hashing + JWT (HS256) on WebCrypto. Agent: Rick
import { enc, dec, b64encode, b64decode, concatBytes, bytesEqual, randomBytes, toHex, uuidv4 } from './util.js';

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
function newJti() {
  // v1.4.2 (L1): every session token carries a unique id so logout can
  // revoke exactly that session. crypto.randomUUID is available in
  // Workers and in Node; uuidv4 (util.js) is the fallback.
  try { if (typeof crypto.randomUUID === 'function') return crypto.randomUUID(); } catch { /* fall through */ }
  return uuidv4();
}
export async function signJwt(payload, secret, ttlSeconds = 24 * 3600) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const body = { ...payload, jti: payload.jti || newJti(), iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const data = `${b64url(enc.encode(JSON.stringify(header)))}.${b64url(enc.encode(JSON.stringify(body)))}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(data));
  return `${data}.${b64url(new Uint8Array(sig))}`;
}
export async function verifyJwt(token, secret, kv) {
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
  // v1.4.2 (L1): a revoked jti (see revokeToken) no longer verifies.
  // `kv` is optional: callers without a store (unit tests) get no
  // denylist check. Tokens issued before v1.4.2 carry no jti at all;
  // they still verify (back-compat — they expire within 24 h and a
  // password change still kills them via the secret rotation).
  if (payload.jti && kv) {
    const revoked = await kv.get(`revoked:${payload.jti}`);
    if (revoked) return null;
  }
  return payload;
}
// v1.4.2 (L1): revoke exactly one session. The token is verified first
// (so a forged payload cannot revoke someone else's jti), then its jti
// is stored in KV with a TTL equal to the token's remaining lifetime —
// the entry self-expires when the token would have expired anyway.
// Returns false when there is nothing revocable (no/invalid token, no
// jti, already expired). Trade-off, chosen deliberately over rotating
// jwtSecret on logout: only this session dies; the owner's other
// sessions stay valid.
export async function revokeToken(token, secret, kv) {
  if (!token || !kv) return false;
  const payload = await verifyJwt(token, secret, kv);
  if (!payload || !payload.jti) return false;
  const ttl = Math.min(86400, Math.max(1, payload.exp - Math.floor(Date.now() / 1000)));
  await kv.put(`revoked:${payload.jti}`, '1', { expirationTtl: ttl });
  return true;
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

// Rate limiter: 8 failures/min per scope+id (login: per IP;
// password-change: per session — see index.js).
//
// v1.4.2 (H2): the primary KV store is now one key PER FAILED
// ATTEMPT (`ratelimit:<scope>:<minute>:<id>:<random>`), counted with
// KV list() — recording a failure is a single blind put, so a parallel
// burst can no longer collapse the counter the way the old
// read-modify-write on one key did (all burst members used to read the
// same value before any write landed). A Durable Object would give an
// atomic counter, but this architecture has none, so per-attempt keys
// are the fix. The limit still holds across isolates; keys self-expire
// via expirationTtl. The fixed-window caveat remains: a burst
// straddling a minute boundary can reach 8 + 8 in the worst case.
//
// A KV store without list() (old test fakes only) falls back to the
// v1.4.1 single-counter key — degraded, and the race returns there,
// but real Cloudflare KV and Miniflare both have list().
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
function bucket(now = Date.now()) { return Math.floor(now / RATE_LIMIT_WINDOW_MS); }
function encId(id) { return encodeURIComponent(String(id)); }
function attemptPrefix(scope, id, now = Date.now()) { return `ratelimit:${scope}:${encId(id)}:${bucket(now)}:`; }
function scopePrefix(scope, id) { return `ratelimit:${scope}:${encId(id)}:`; }
function legacyKey(scope, id, now = Date.now()) { return `ratelimit:${scope}:${bucket(now)}:${encId(id)}`; }
function newAttemptId() {
  try { if (typeof crypto.randomUUID === 'function') return crypto.randomUUID(); } catch { /* fall through */ }
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}
async function countKvKeys(kv, prefix) {
  let total = 0;
  let cursor;
  for (let pages = 0; pages < 10; pages++) {
    const res = await kv.list({ prefix, ...(cursor ? { cursor } : {}) });
    total += (res.keys || []).length;
    if (total >= 1000) return total;
    if (res.list_complete || !res.cursor) return total;
    cursor = res.cursor;
  }
  return total;
}
async function deleteKvKeys(kv, prefix) {
  let cursor;
  for (let pages = 0; pages < 10; pages++) {
    const res = await kv.list({ prefix, ...(cursor ? { cursor } : {}) });
    for (const k of res.keys || []) {
      const name = typeof k === 'string' ? k : k.name;
      if (name && typeof kv.delete === 'function') await kv.delete(name).catch(() => {});
    }
    if (res.list_complete || !res.cursor) return;
    cursor = res.cursor;
  }
}
function evictStaleAttempts(now) {
  for (const [k, rec] of attempts) if (now - rec.windowStart > RATE_LIMIT_WINDOW_MS) attempts.delete(k);
}
export async function rateLimited(scope, id, kv) {
  if (kv) {
    if (typeof kv.list === 'function') return (await countKvKeys(kv, attemptPrefix(scope, id))) >= RATE_LIMIT_MAX;
    const raw = await kv.get(legacyKey(scope, id));
    return (parseInt(raw || '0', 10) || 0) >= RATE_LIMIT_MAX;
  }
  const now = Date.now();
  evictStaleAttempts(now);
  const rec = attempts.get(`${scope}:${id}`);
  return !!rec && rec.count >= RATE_LIMIT_MAX;
}
export async function recordFailure(scope, id, kv) {
  if (kv) {
    if (typeof kv.list === 'function') {
      await kv.put(attemptPrefix(scope, id) + newAttemptId(), '1', { expirationTtl: 120 });
      return;
    }
    const key = legacyKey(scope, id);
    const raw = await kv.get(key);
    const next = (parseInt(raw || '0', 10) || 0) + 1;
    await kv.put(key, String(next), { expirationTtl: 120 });
    return;
  }
  const now = Date.now();
  evictStaleAttempts(now);
  const k = `${scope}:${id}`;
  const rec = attempts.get(k) || { count: 0, windowStart: now };
  if (now - rec.windowStart > RATE_LIMIT_WINDOW_MS) { rec.count = 0; rec.windowStart = now; }
  rec.count += 1;
  attempts.set(k, rec);
}
export async function recordSuccess(scope, id, kv) {
  if (kv) {
    if (typeof kv.list === 'function') { await deleteKvKeys(kv, scopePrefix(scope, id)); return; }
    if (typeof kv.delete === 'function') await kv.delete(legacyKey(scope, id)).catch(() => {});
    return;
  }
  attempts.delete(`${scope}:${id}`);
}
export async function loginRateLimited(ip, kv) { return rateLimited('login', ip, kv); }
export async function recordLoginFailure(ip, kv) { return recordFailure('login', ip, kv); }
export async function recordLoginSuccess(ip, kv) { return recordSuccess('login', ip, kv); }
export { concatBytes };
