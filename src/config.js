// bve — configuration model. All state lives in the single KV namespace
// (BVE_STORE) under key "config", seeded by the wizard at install time.
// Agent: Rick
import { uuidv4, randomToken } from './util.js';

export const VERSION = '1.2.0';
export const KV_KEY = 'config';
export const PORT_LADDER_TLS = [443, 8443, 2053, 2083, 2087, 2096];
export const PORT_LADDER_PLAIN = [80, 8080, 8880, 2052, 2082, 2086, 2095];
// Curated Cloudflare anycast addresses for clean-IP fronting (v1.2.0).
// The first two are FIELD-PROVEN from Iran/ADSL (wolf's test, 2026-11-20:
// the only two configs that connected on ADSL were Trojan WS+TLS :443 via
// these addresses); the rest are well-known addresses inside Cloudflare's
// published anycast ranges (104.16.0.0/13, 172.64.0.0/13, 188.114.96.0/20,
// 162.158.0.0/15). Order matters: subscriptions lead with these, and the
// rescue subscription uses the first entries.
export const DEFAULT_CLEAN_IPS = [
  '172.67.190.1', '188.114.99.1',
  '104.16.132.229', '104.17.148.22', '172.64.145.1', '104.21.24.1',
  '188.114.97.1', '162.159.36.1',
];
export const SS_METHODS = ['aes-128-gcm', 'aes-256-gcm'];

export function defaultConfig() {
  return {
    version: VERSION,
    securePath: randomToken(16),
    jwtSecret: randomToken(36),
    adminUser: 'admin',
    adminPassSalt: '',
    adminPassHash: '',
    uuid: uuidv4(),
    trojanPassword: randomToken(20),
    ssPassword: randomToken(20),
    ssMethod: 'aes-256-gcm',
    proxyIP: '',
    nat64: true,
    cleanIPs: [...DEFAULT_CLEAN_IPS],
    warp: null,
    createdAt: new Date().toISOString(),
  };
}

let cache = { value: null, at: 0 };
export async function loadConfig(env, force = false) {
  const now = Date.now();
  if (!force && cache.value && now - cache.at < 30_000) return cache.value;
  const raw = await env.BVE_STORE.get(KV_KEY);
  if (!raw) return null;
  cache = { value: JSON.parse(raw), at: now };
  return cache.value;
}
export async function saveConfig(env, cfg) {
  cache = { value: cfg, at: Date.now() };
  await env.BVE_STORE.put(KV_KEY, JSON.stringify(cfg));
}
export function invalidateConfigCache() { cache = { value: null, at: 0 }; }

// Parse the ADD.txt-style clean-IP list: one `IP:port#remark` per line,
// port and remark optional. Returns [{address, port, remark}].
export function parseCleanIPList(text) {
  const out = [];
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const [addrPart, ...remarkParts] = line.split('#');
    const remark = remarkParts.join('#').trim();
    const token = addrPart.trim();
    let address = null;
    let portStr = null;
    const bracket = token.match(/^\[([0-9a-fA-F:]+)\](?::(\d{1,5}))?$/);
    if (bracket) {
      address = bracket[1];
      portStr = bracket[2] || null;
    } else {
      const colons = (token.match(/:/g) || []).length;
      if (colons === 1) {
        const idx = token.indexOf(':');
        address = token.slice(0, idx);
        portStr = token.slice(idx + 1);
        if (!/^\d{1,5}$/.test(portStr)) continue;
      } else if (colons === 0) {
        address = token;
      } else {
        address = token; // bare IPv6 literal, no port
        if (!/^[0-9a-fA-F:]+$/.test(address)) continue;
      }
    }
    // Reject anything that is not an IP literal or a plain hostname token.
    if (!address || (!/^[0-9a-fA-F.:-]+$/.test(address) && !/^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$/.test(address))) continue;
    if (/\.\./.test(address) || address.startsWith('.') || address.endsWith('.')) continue;
    const port = portStr ? Number(portStr) : null;
    if (port !== null && (port < 1 || port > 65535)) continue;
    out.push({ address, port, remark });
  }
  return out;
}
export function cleanIPListToText(list) {
  return (list || []).map((e) => (typeof e === 'string' ? e : `${e.address}${e.port ? ':' + e.port : ''}${e.remark ? '#' + e.remark : ''}`)).join('\n');
}
// Normalise stored clean IPs (strings or objects) to entry objects.
export function cleanIPEntries(cfg) {
  return (cfg.cleanIPs || []).map((e) => (typeof e === 'string' ? parseCleanIPList(e)[0] : e)).filter(Boolean);
}
