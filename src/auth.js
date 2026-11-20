// bve — auth: PBKDF2 password hashing + JWT (HS256) on WebCrypto. Agent: Rick
import { enc, dec, b64encode, b64decode, concatBytes, bytesEqual, randomBytes, toHex } from './util.js';

function b64url(bytes) { return b64encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64urlDecode(str) { return b64decode(str.replace(/-/g, '+').replace(/_/g, '/')); }

export async function hashPassword(password, saltHex) {
  const salt = saltHex ? Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16))) : randomBytes(16);
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256);
  return { salt: toHex(salt), hash: toHex(new Uint8Array(bits)) };
}
export async function verifyPassword(password, saltHex, expectedHashHex) {
  const { hash } = await hashPassword(password, saltHex);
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

// Simple login rate limiter: in-memory per-isolate window + KV counter.
const attempts = new Map();
export function loginRateLimited(ip) {
  const now = Date.now();
  const rec = attempts.get(ip) || { count: 0, windowStart: now };
  if (now - rec.windowStart > 60_000) { rec.count = 0; rec.windowStart = now; }
  attempts.set(ip, rec);
  return rec.count >= 8;
}
export function recordLoginFailure(ip) {
  const rec = attempts.get(ip) || { count: 0, windowStart: Date.now() };
  rec.count += 1;
  attempts.set(ip, rec);
}
export function recordLoginSuccess(ip) { attempts.delete(ip); }
export { concatBytes };
