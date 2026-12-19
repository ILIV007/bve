// bve — outbound dialling via cloudflare:sockets with rescue fallbacks:
// direct → ProxyIP (settings) → NAT64 (IPv4 literals / resolved A records).
// The sockets module is imported lazily so unit tests can inject a dialer.
// Agent: Rick
import { ipv4ToBytes } from './util.js';
import { parseCleanIPList, egressPortAllowed } from './config.js';

let cachedConnect = null;
export async function defaultDial(hostname, port) {
  if (!cachedConnect) {
    const mod = await import('cloudflare:sockets');
    cachedConnect = mod.connect;
  }
  const socket = cachedConnect({ hostname, port }, { secureTransport: 'off', allowHalfOpen: false });
  await socket.opened;
  return socket;
}

export function nat64Address(ipv4) {
  const b = ipv4ToBytes(ipv4);
  if (!b) return null;
  // Well-known NAT64 prefix 64:ff9b::/96 — embed the IPv4 in the low 32 bits.
  const tail = [...b].map((n) => n.toString(16).padStart(2, '0'));
  return `64:ff9b::${parseInt(tail[0] + tail[1], 16).toString(16)}:${parseInt(tail[2] + tail[3], 16).toString(16)}`;
}

async function resolveA(hostname, fetchFn) {
  try {
    const res = await fetchFn(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=A`, { headers: { accept: 'application/dns-json' } });
    const json = await res.json();
    const rec = (json.Answer || []).find((a) => a.type === 1);
    return rec ? rec.data : null;
  } catch { return null; }
}

// dial(host, port, cfg, deps) — deps.dial overrides the low-level connector
// (tests); deps.fetch overrides fetch (NAT64 DNS resolution).
export async function dialOutbound(host, port, cfg = {}, deps = {}) {
  if (!egressPortAllowed(port, cfg)) throw new Error('egress port not allowed: ' + port);
  const dial = deps.dial || defaultDial;
  const fetchFn = deps.fetch || fetch;
  try {
    return await dial(host, port);
  } catch (directErr) {
    // Rescue 1: ProxyIP — dial the configured proxy IP instead; the proxy
    // terminates the same protocol stream (BPB-style rescue path).
    // v1.4.1: parsed with the same parser as clean IPs, so bracketed
    // IPv6 ([2001:db8::1]:port) and bare IPv6 literals work. The old
    // split(':') dialled a truncated host for any IPv6 proxyIP.
    if (cfg.proxyIP) {
      const entry = parseCleanIPList(String(cfg.proxyIP))[0];
      if (entry) {
        try { return await dial(entry.address, entry.port || port); } catch { /* fall through */ }
      }
    }
    // Rescue 2: NAT64 — for IPv4 literals directly, for domains via A record.
    if (cfg.nat64 !== false) {
      let v4 = ipv4ToBytes(host) ? host : null;
      if (!v4 && !host.includes(':')) v4 = await resolveA(host, fetchFn);
      if (v4) {
        const n64 = nat64Address(v4);
        if (n64) {
          try { return await dial(n64, port); } catch { /* fall through */ }
        }
      }
    }
    throw directErr;
  }
}
