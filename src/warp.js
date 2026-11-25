// bve — WireGuard key generation (pure-JS X25519, RFC 7748) + Cloudflare
// Warp registration + WireGuard / AmneziaWarp config rendering.
// Agent: Rick
import { b64encode, b64decode, randomBytes } from './util.js';

const P = (1n << 255n) - 19n;
function modPow(base, exp, mod) {
  let result = 1n; let b = base % mod; let e = exp;
  while (e > 0n) { if (e & 1n) result = (result * b) % mod; b = (b * b) % mod; e >>= 1n; }
  return result;
}
function decodeLE(bytes) { let n = 0n; for (let i = bytes.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(bytes[i]); return n; }
function encodeLE(n, len = 32) { const out = new Uint8Array(len); let v = n; for (let i = 0; i < len; i++) { out[i] = Number(v & 0xffn); v >>= 8n; } return out; }
export function x25519(scalarBytes, uBytes) {
  const k = Uint8Array.from(scalarBytes);
  k[0] &= 248; k[31] &= 127; k[31] |= 64;
  const x1 = decodeLE(uBytes) & ((1n << 255n) - 1n);
  const a24 = 121665n;
  let x2 = 1n, z2 = 0n, x3 = x1, z3 = 1n, swap = 0n;
  const kInt = decodeLE(k);
  for (let t = 254; t >= 0; t--) {
    const bit = (kInt >> BigInt(t)) & 1n;
    swap ^= bit;
    if (swap === 1n) { [x2, x3] = [x3, x2]; [z2, z3] = [z3, z2]; }
    swap = bit;
    const A = (x2 + z2) % P, AA = (A * A) % P, B = (x2 - z2 + P) % P, BB = (B * B) % P;
    const E = (AA - BB + P) % P, C = (x3 + z3) % P, D = (x3 - z3 + P) % P;
    const DA = (D * A) % P, CB = (C * B) % P;
    x3 = (((DA + CB) % P) ** 2n) % P;
    z3 = (x1 * (((DA - CB + P) % P) ** 2n)) % P;
    x2 = (AA * BB) % P;
    z2 = (E * ((AA + (a24 * E) % P) % P)) % P;
  }
  if (swap === 1n) { [x2, x3] = [x3, x2]; [z2, z3] = [z3, z2]; }
  const res = (x2 * modPow(z2, P - 2n, P)) % P;
  return encodeLE(res);
}
const BASE_POINT = new Uint8Array(32); BASE_POINT[0] = 9;
export function generateWireguardKeypair() {
  const priv = randomBytes(32);
  const pub = x25519(priv, BASE_POINT);
  return { privateKey: b64encode(priv), publicKey: b64encode(pub) };
}
export function wireguardPublicFromPrivate(privateKeyB64) {
  return b64encode(x25519(b64decode(privateKeyB64), BASE_POINT));
}

// Register a device with the Cloudflare Warp API (api.cloudflareclient.com).
// fetchFn is injectable for tests. Returns a warp account object or throws.
export async function registerWarp(fetchFn = fetch) {
  const { privateKey, publicKey } = generateWireguardKeypair();
  const now = new Date().toISOString();
  const res = await fetchFn('https://api.cloudflareclient.com/v0a4000/reg', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'okhttp/3.12.1', 'cf-client-version': 'a-6.11-2223' },
    body: JSON.stringify({
      key: publicKey,
      install_id: '',
      fcm_token: '',
      register_time: now,
      tos: now,
      model: 'PC',
      serial_number: crypto.randomUUID(),
      locale: 'en_US',
    }),
  });
  if (!res.ok) throw new Error(`warp registration failed: HTTP ${res.status}`);
  const json = await res.json();
  const cfg = json.config || {};
  const peer = (cfg.peers || [])[0] || {};
  const reserved = cfg.client_id ? Array.from(b64decode(cfg.client_id)) : [0, 0, 0];
  return {
    privateKey,
    publicKey,
    accountId: json.id || '',
    addressV4: cfg.interface?.addresses?.v4 || '172.16.0.2',
    addressV6: cfg.interface?.addresses?.v6 || '',
    reserved,
    peerPublicKey: peer.public_key || 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
    endpoint: peer.endpoint?.host || 'engage.cloudflareclient.com:2408',
  };
}

// ---- IPv6 / endpoint helpers (v1.4.1, M11) ----
// A bare IPv6 literal must be bracketed wherever it appears as a host
// inside a URL or a `host:port` pair, and an endpoint must be split on
// its LAST colon — splitting on ':' mangles IPv6. A bare IPv6 endpoint
// has no port (it is ambiguous without brackets), so it parses as
// host-only and the caller supplies the default port.
export function isIPv6Address(addr) { return typeof addr === 'string' && addr.includes(':'); }
export function bracketHost(addr) { return isIPv6Address(addr) ? `[${addr}]` : addr; }
export function splitEndpoint(ep) {
  const s = String(ep || '');
  if (s.startsWith('[')) {
    const m = s.match(/^\[([^\]]+)\](?::(\d+))?$/);
    if (m) return { host: m[1], port: m[2] ? Number(m[2]) : null };
    return { host: s, port: null };
  }
  const colons = (s.match(/:/g) || []).length;
  if (colons === 0) return { host: s, port: null };
  if (colons > 1) return { host: s, port: null }; // bare IPv6, no port
  const idx = s.indexOf(':');
  const port = Number(s.slice(idx + 1));
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { host: s, port: null };
  return { host: s.slice(0, idx), port };
}

export function warpConf(warp, { amnezia = false, noise = null } = {}) {
  const lines = ['[Interface]'];
  lines.push(`PrivateKey = ${warp.privateKey}`);
  lines.push(`Address = ${warp.addressV4}/32${warp.addressV6 ? `, ${warp.addressV6}/128` : ''}`);
  lines.push('DNS = 1.1.1.1, 1.0.0.1');
  lines.push('MTU = 1280');
  if (amnezia) {
    // AmneziaWG obfuscation — BPB Warp Pro noise profile; the values are
    // a panel setting since v1.3.0 (defaults keep the BPB profile).
    const n = noise || { jc: 5, jmin: 50, jmax: 100 };
    lines.push(`Jc = ${n.jc}`, `Jmin = ${n.jmin}`, `Jmax = ${n.jmax}`, 'S1 = 0', 'S2 = 0', 'H1 = 1', 'H2 = 2', 'H3 = 3', 'H4 = 4');
  }
  lines.push('', '[Peer]');
  lines.push(`PublicKey = ${warp.peerPublicKey}`);
  lines.push('AllowedIPs = 0.0.0.0/0, ::/0');
  // Render the endpoint through splitEndpoint so an IPv6 endpoint is
  // bracketed ([2001:db8::1]:2408) instead of emitted bare.
  const ep = splitEndpoint(warp.endpoint);
  lines.push(`Endpoint = ${bracketHost(ep.host)}:${ep.port || 2408}`);
  if (warp.reserved && warp.reserved.some((n) => n !== 0)) lines.push(`# reserved: ${warp.reserved.join('-')}`);
  return lines.join('\n') + '\n';
}
export function warpLink(warp, name = 'bve · Warp') {
  const ep = splitEndpoint(warp.endpoint);
  const port = ep.port || 2408;
  const params = new URLSearchParams({
    publickey: warp.peerPublicKey,
    reserved: (warp.reserved || [0, 0, 0]).join('-'),
    address: warp.addressV6 ? `${warp.addressV4}/32,${warp.addressV6}/128` : `${warp.addressV4}/32`,
    mtu: '1280',
  });
  return `wireguard://${encodeURIComponent(warp.privateKey)}@${bracketHost(ep.host)}:${port}?${params.toString()}#${encodeURIComponent(name)}`;
}
