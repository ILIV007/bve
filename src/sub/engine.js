// bve — subscription engine. 100% local generation (no hosted converter).
// Variants: plain (default) · enhanced (double-fragment + fp=unsafe) · ech.
// Clean-IP multiplication swaps ONLY the address; SNI/Host/path untouched.
// Agent: Rick
import { b64encodeText, b64urlText, enc } from '../util.js';
import { PORT_LADDER_TLS, PORT_LADDER_PLAIN, SUB_COUNT_DEFAULT, orderedCleanIPEntries, validSubCount } from '../config.js';
import { warpLink, splitEndpoint, bracketHost } from '../warp.js';

export const VARIANTS = ['plain', 'enhanced', 'ech'];
export const ECH_CONFIG_LIST = 'cloudflare-ech.com+udp://1.1.1.1';
// v1.3.0 (BPB sweep): the ECH server name is a panel setting.
export function echServerName(cfg) { return (cfg && cfg.echServerName) || 'cloudflare-ech.com'; }
export function echConfigList(cfg) { return echServerName(cfg) + '+udp://1.1.1.1'; }
export const GRPC_SERVICE = 'bve';

// v1.3.0 (BPB sweep): optional port-ladder subsets from panel settings.
// null/empty = full ladder; a subset that would empty the ladder falls
// back to the full ladder so a settings slip can never brick the sub.
export function filterLadder(ladder, sel) {
  if (!Array.isArray(sel) || !sel.length) return ladder;
  const f = ladder.filter((p) => sel.includes(p));
  return f.length ? f : ladder;
}

// BPB-style double-fragment preset, current core shape: PLURAL lengths/delays
// inside finalmask (BPB's old singular length/delay bug is NOT reproduced).
export function fragmentFinalmask() {
  return {
    tcp: [
      { type: 'fragment', settings: { packets: 'tlshello', lengths: [0, 104, 1], delays: [0], maxSplit: 0 } },
      { type: 'fragment', settings: { packets: '1-1', lengths: [114, 1], delays: [1], maxSplit: 11 } },
    ],
  };
}

function transportPath(cfg, protocol, transport) {
  const sp = cfg.securePath;
  if (transport === 'ws') return `/${sp}/${protocol}`;
  if (transport === 'xhttp') return `/${sp}/xhttp/${protocol}`;
  if (transport === 'grpc') return `/${sp}/grpc/${protocol}`;
  return `/${sp}/${protocol}`;
}

// One descriptor per endpoint the panel serves.
//
// ORDER (v1.2.0, from wolf's Iran field test): on ADSL every domain-direct
// workers.dev config failed (SNI filtering of the workers.dev hostname),
// while clean-IP-fronted WS+TLS :443 configs connected. So subscriptions
// LEAD with the fronted-443 block (VLESS + Trojan via curated CF anycast
// addresses, SNI/Host still the panel domain), then the host-direct TLS
// ladder starting at 443, then SS, then plain-HTTP ports, and only then
// clean-IP entries pinned to non-443 ports. The first descriptor is also
// the default outbound in Xray/sing-box outputs.
export function buildDescriptors(cfg, host) {
  const out = [];
  const push = (protocol, transport, port, tls, address = host) => {
    // v1.4.0 (I): remarks are neutral — no brand, no panel name — so a
    // leaked/shared link does not advertise the panel. The remark is
    // display-only; clients parse scheme/host/params, not the name.
    out.push({
      name: `${protocol.toUpperCase()} · ${transport.toUpperCase()} · ${address === host ? '' : address + ' · '}${port}`,
      protocol, transport, address, port, tls,
      sni: host, hostHeader: host,
      path: transportPath(cfg, protocol, transport),
      serviceName: GRPC_SERVICE,
    });
  };
  const entries = orderedCleanIPEntries(cfg);
  const fronted443 = entries.filter((e) => (e.port || 443) === 443);
  const frontedOther = entries.filter((e) => (e.port || 443) !== 443);
  // 1 — clean-IP-fronted WS+TLS :443 (the ADSL-proven shape)
  for (const entry of fronted443) {
    push('vless', 'ws', 443, true, entry.address);
    push('trojan', 'ws', 443, true, entry.address);
  }
  // 2 — host-direct TLS port ladder (443 first)
  for (const port of filterLadder(PORT_LADDER_TLS, cfg.portsTls)) {
    push('vless', 'ws', port, true);
    push('trojan', 'ws', port, true);
    push('vless', 'xhttp', port, true);
    push('trojan', 'xhttp', port, true);
    push('vless', 'grpc', port, true);
    push('trojan', 'grpc', port, true);
  }
  // 3 — Shadowsocks
  push('ss', 'ws', 443, true);
  push('ss', 'ws', 8443, true);
  // 4 — plain (no TLS) WS ports. v1.4.1 (M5): the full plain ladder
  // (PORT_LADDER_PLAIN) is used, not just [80, 8080] — the extra
  // fallbacks (8880, 2052, 2082, 2086, 2095) now appear in subscriptions.
  for (const port of filterLadder(PORT_LADDER_PLAIN, cfg.portsPlain)) {
    push('vless', 'ws', port, false);
    push('trojan', 'ws', port, false);
  }
  // 5 — clean-IP entries pinned to non-443 ports
  for (const entry of frontedOther) {
    for (const protocol of ['vless', 'trojan']) {
      push(protocol, 'ws', entry.port, true, entry.address);
    }
  }
  return out;
}

function fpFor(cfg, d, variant) {
  if (variant === 'enhanced' && d.tls && (d.protocol === 'vless' || d.protocol === 'trojan')) return 'unsafe';
  return cfg.fingerprint || 'chrome';
}

export function descriptorToLink(d, cfg, variant = 'plain') {
  const q = new URLSearchParams();
  const name = encodeURIComponent(d.name);
  // v1.4.1 (M11): IPv6 addresses are bracketed in URLs ([2001:db8::1]:443).
  const host = bracketHost(d.address);
  if (d.protocol === 'vless') {
    q.set('encryption', 'none');
    q.set('security', d.tls ? 'tls' : 'none');
    if (d.tls) { q.set('sni', d.sni); q.set('fp', fpFor(cfg, d, variant)); }
    if (variant === 'ech' && d.tls) q.set('ech', echConfigList(cfg));
    q.set('type', d.transport);
    if (d.transport === 'ws') { q.set('host', d.hostHeader); q.set('path', d.path); }
    if (d.transport === 'xhttp') { q.set('host', d.hostHeader); q.set('path', d.path); q.set('mode', 'stream-one'); }
    if (d.transport === 'grpc') { q.set('serviceName', d.serviceName); q.set('authority', d.hostHeader); }
    return `vless://${cfg.uuid}@${host}:${d.port}?${q.toString()}#${name}`;
  }
  if (d.protocol === 'trojan') {
    q.set('security', d.tls ? 'tls' : 'none');
    if (d.tls) { q.set('sni', d.sni); q.set('fp', fpFor(cfg, d, variant)); }
    if (variant === 'ech' && d.tls) q.set('ech', echConfigList(cfg));
    q.set('type', d.transport);
    if (d.transport === 'ws' || d.transport === 'xhttp') { q.set('host', d.hostHeader); q.set('path', d.path); if (d.transport === 'xhttp') q.set('mode', 'stream-one'); }
    if (d.transport === 'grpc') { q.set('serviceName', d.serviceName); q.set('authority', d.hostHeader); }
    return `trojan://${encodeURIComponent(cfg.trojanPassword)}@${host}:${d.port}?${q.toString()}#${name}`;
  }
  // Shadowsocks over WebSocket via v2ray-plugin style link.
  // v1.4.1: SIP002 base64url userinfo — standard base64 can emit '/'
  // and '=', which are not valid in a URI userinfo component.
  const userinfo = b64urlText(`${cfg.ssMethod}:${cfg.ssPassword}`);
  const plugin = `v2ray-plugin;mode=websocket;host=${d.hostHeader};path=${d.path}${d.tls ? ';tls' : ''}`;
  return `ss://${userinfo}@${host}:${d.port}?plugin=${encodeURIComponent(plugin)}#${name}`;
}

// The served descriptor set: the full priority-ordered pool, cut to
// the owner's config count (v1.3.0). The cut is a pure prefix — fill
// follows priority order exactly, so weaker classes never jump ahead
// of stronger ones, and nothing is ever padded or duplicated. Warp
// links/outbounds are appended after the cut and do not count.
// v1.4.1: an invalid subCount used to fail open to the FULL pool; it
// now falls back to the default (23), matching what the UI displays.
export function servedDescriptors(cfg, host) {
  const all = buildDescriptors(cfg, host);
  return all.slice(0, validSubCount(cfg.subCount) || SUB_COUNT_DEFAULT);
}

export function generateLinks(cfg, host, variant = 'plain') {
  const links = servedDescriptors(cfg, host).map((d) => descriptorToLink(d, cfg, variant));
  if (cfg.warp) {
    links.push(warpLink(cfg.warp, 'Warp'));
    links.push(warpLink(cfg.warp, 'Warp Pro'));
  }
  return links;
}
export function subscriptionBody(cfg, host, variant = 'plain') {
  return b64encodeText(generateLinks(cfg, host, variant).join('\n'));
}

// Rescue subscription (GuestHole pattern): 1–2 maximally-compatible configs
// on the normal secure path but a fixed, minimal set. v1.2.0: fronted-first
// — VLESS WS+TLS :443 via the first two clean-IP entries with effective
// port 443 (defaults lead with the field-proven 172.67.190.1 /
// 188.114.99.1); the domain-direct host config is only the fallback when
// no clean IP is configured, because domain-direct workers.dev is what
// ADSL SNI filtering kills.
export function generateRescueLinks(cfg, host) {
  const base = { protocol: 'vless', transport: 'ws', tls: true, sni: host, hostHeader: host, path: transportPath(cfg, 'vless', 'ws'), serviceName: GRPC_SERVICE };
  const fronted = orderedCleanIPEntries(cfg).filter((e) => (e.port || 443) === 443).slice(0, 2);
  if (!fronted.length) {
    return [descriptorToLink({ ...base, name: 'Rescue · direct', address: host, port: 443 }, cfg, 'plain')];
  }
  return fronted.map((e, i) => descriptorToLink({ ...base, name: `Rescue ${i + 1} · ${e.address}`, address: e.address, port: 443 }, cfg, 'plain'));
}

// ---- Xray JSON ----
function xrayStreamSettings(d, cfg, variant) {
  const ss = { network: d.transport };
  if (d.tls) {
    ss.security = 'tls';
    ss.tlsSettings = { serverName: d.sni, fingerprint: fpFor(cfg, d, variant), alpn: ['http/1.1'] };
    if (variant === 'ech') ss.tlsSettings.echConfigList = echConfigList(cfg);
  } else ss.security = 'none';
  if (d.transport === 'ws') ss.wsSettings = { path: d.path, headers: { Host: d.hostHeader } };
  if (d.transport === 'xhttp') ss.xhttpSettings = { path: d.path, host: d.hostHeader, mode: 'stream-one' };
  if (d.transport === 'grpc') ss.grpcSettings = { serviceName: d.serviceName, authority: d.hostHeader };
  return ss;
}
export function generateXray(cfg, host, variant = 'plain') {
  const descriptors = servedDescriptors(cfg, host);
  const outbounds = descriptors.map((d, i) => {
    const tag = `proxy-${i + 1}`;
    const streamSettings = xrayStreamSettings(d, cfg, variant);
    if (variant === 'enhanced' && d.tls) streamSettings.sockopt = { dialerProxy: 'fragment' };
    if (d.protocol === 'vless') return { tag, protocol: 'vless', settings: { vnext: [{ address: d.address, port: d.port, users: [{ id: cfg.uuid, encryption: 'none' }] }] }, streamSettings };
    if (d.protocol === 'trojan') return { tag, protocol: 'trojan', settings: { servers: [{ address: d.address, port: d.port, password: cfg.trojanPassword }] }, streamSettings };
    return { tag, protocol: 'shadowsocks', settings: { servers: [{ address: d.address, port: d.port, method: cfg.ssMethod, password: cfg.ssPassword }] }, streamSettings };
  });
  if (variant === 'enhanced') outbounds.push({ tag: 'fragment', protocol: 'freedom', settings: { finalmask: fragmentFinalmask() } });
  if (cfg.warp) {
    // v1.4.1: TWO warp outbounds (Warp + Warp Pro), matching the two
    // links generateLinks appends. The Pro entry is the same WireGuard
    // identity under its own tag — the Amnezia noise profile only
    // applies to the .conf download, not to Xray/sing-box/Clash, so
    // the two entries are intentionally identical except for the tag.
    // (Before: links counted +2, Xray/sing-box/Clash counted +1.)
    for (const tag of ['warp', 'warp-pro']) {
      outbounds.push({
        tag, protocol: 'wireguard',
        settings: {
          secretKey: cfg.warp.privateKey,
          address: [cfg.warp.addressV4 + '/32', ...(cfg.warp.addressV6 ? [cfg.warp.addressV6 + '/128'] : [])],
          peers: [{ publicKey: cfg.warp.peerPublicKey, endpoint: cfg.warp.endpoint, allowedIPs: ['0.0.0.0/0', '::/0'] }],
          reserved: cfg.warp.reserved || [0, 0, 0],
        },
      });
    }
  }
  outbounds.push({ tag: 'direct', protocol: 'freedom' }, { tag: 'block', protocol: 'blackhole' });
  return {
    log: { loglevel: 'warning' },
    inbounds: [
      { tag: 'socks', port: 10808, protocol: 'socks', settings: { udp: true } },
      { tag: 'http', port: 10809, protocol: 'http' },
    ],
    outbounds,
    routing: { domainStrategy: 'AsIs', rules: [{ type: 'field', outboundTag: 'proxy-1', network: 'tcp,udp' }] },
  };
}

// ---- sing-box JSON ----
export function generateSingbox(cfg, host, variant = 'plain') {
  const descriptors = servedDescriptors(cfg, host);
  const outbounds = [];
  const tags = [];
  descriptors.forEach((d, i) => {
    const tag = `proxy-${i + 1}`;
    tags.push(tag);
    const tls = d.tls ? {
      enabled: true, server_name: d.sni,
      // v1.4.1 (M6): Enhanced uses fp=unsafe here too (was chrome).
      utls: { enabled: true, fingerprint: fpFor(cfg, d, variant) },
      ...(variant === 'enhanced' ? { record_fragment: true } : {}),
      ...(variant === 'ech' ? { ech: { enabled: true, query_server_name: echServerName(cfg) } } : {}),
    } : undefined;
    const transport = d.transport === 'ws' ? { type: 'ws', path: d.path, headers: { Host: d.hostHeader } }
      : d.transport === 'grpc' ? { type: 'grpc', service_name: d.serviceName }
      : { type: 'httpupgrade', path: d.path, host: d.hostHeader };
    if (d.protocol === 'vless') outbounds.push({ type: 'vless', tag, server: d.address, server_port: d.port, uuid: cfg.uuid, tls, transport });
    else if (d.protocol === 'trojan') outbounds.push({ type: 'trojan', tag, server: d.address, server_port: d.port, password: cfg.trojanPassword, tls, transport });
    else outbounds.push({ type: 'shadowsocks', tag, server: d.address, server_port: d.port, method: cfg.ssMethod, password: cfg.ssPassword, plugin: 'v2ray-plugin', plugin_opts: `mode=websocket;host=${d.hostHeader};path=${d.path}${d.tls ? ';tls' : ''}` });
  });
  if (cfg.warp) {
    // v1.4.1: TWO warp outbounds (Warp + Warp Pro), matching the two
    // links — see the Xray note above. The endpoint is split on its
    // last colon (splitEndpoint), so an IPv6 endpoint is not mangled.
    const ep = splitEndpoint(cfg.warp.endpoint);
    for (const tag of ['warp', 'warp-pro']) {
      outbounds.push({
        type: 'wireguard', tag, address: [cfg.warp.addressV4 + '/32', ...(cfg.warp.addressV6 ? [cfg.warp.addressV6 + '/128'] : [])],
        private_key: cfg.warp.privateKey, peers: [{ address: ep.host, port: ep.port || 2408, public_key: cfg.warp.peerPublicKey, reserved: cfg.warp.reserved || [0, 0, 0], allowed_ips: ['0.0.0.0/0', '::/0'] }],
      });
      tags.push(tag);
    }
  }
  outbounds.push({ type: 'selector', tag: 'proxy', outbounds: tags, default: tags[0] });
  outbounds.push({ type: 'direct', tag: 'direct' }, { type: 'block', tag: 'block' });
  return {
    log: { level: 'warn' },
    inbounds: [{ type: 'mixed', tag: 'mixed-in', listen: '127.0.0.1', listen_port: 2080 }],
    outbounds,
    route: { final: 'proxy' },
  };
}

// ---- Clash / Mihomo YAML ----
function yamlStr(s) { return `'${String(s).replace(/'/g, "''")}'`; }
export function generateClash(cfg, host, variant = 'plain') {
  const descriptors = servedDescriptors(cfg, host);
  const names = [];
  const lines = ['proxies:'];
  for (const d of descriptors) {
    names.push(d.name);
    // v1.4.1 (M11): the server is single-quoted — a bare IPv6 literal
    // (2001:db8::1) is not valid unquoted YAML here.
    const parts = [`name: ${yamlStr(d.name)}`, `server: ${yamlStr(d.address)}`, `port: ${d.port}`];
    if (d.protocol === 'vless') { parts.push('type: vless', `uuid: ${cfg.uuid}`, 'udp: true'); }
    if (d.protocol === 'trojan') { parts.push('type: trojan', `password: ${yamlStr(cfg.trojanPassword)}`, 'udp: true'); }
    if (d.protocol === 'ss') { parts.push('type: ss', `cipher: ${cfg.ssMethod}`, `password: ${yamlStr(cfg.ssPassword)}`, 'udp: true', `plugin: v2ray-plugin`, `plugin-opts: { mode: websocket, host: ${d.hostHeader}, path: ${d.path}${d.tls ? ', tls: true' : ''} }`); }
    if (d.tls && d.protocol !== 'ss') {
      // v1.4.1 (M6): Enhanced uses fp=unsafe here too (was chrome).
      parts.push('tls: true', `servername: ${d.sni}`, 'client-fingerprint: ' + fpFor(cfg, d, variant));
      if (variant === 'ech') parts.push('ech-opts: { enable: true, query-server-name: ' + echServerName(cfg) + ' }');
    }
    if (d.transport === 'ws' && d.protocol !== 'ss') parts.push(`network: ws`, `ws-opts: { path: ${d.path}, headers: { Host: ${d.hostHeader} } }`);
    if (d.transport === 'grpc' && d.protocol !== 'ss') parts.push(`network: grpc`, `grpc-opts: { grpc-service-name: ${d.serviceName} }`);
    if (d.transport === 'xhttp' && d.protocol !== 'ss') parts.push(`network: xhttp`, `xhttp-opts: { path: ${d.path}, host: ${d.hostHeader}, mode: stream-one }`);
    lines.push(`  - { ${parts.join(', ')} }`);
  }
  if (cfg.warp) {
    // v1.4.1: TWO warp entries (Warp + Warp Pro), matching the two links
    // — see the Xray note above. Server is quoted (IPv6-safe) and the
    // endpoint is split on its last colon.
    const ep = splitEndpoint(cfg.warp.endpoint);
    for (const warpName of ['Warp', 'Warp Pro']) {
      names.push(warpName);
      lines.push(`  - { name: ${yamlStr(warpName)}, type: wireguard, server: ${yamlStr(ep.host)}, port: ${ep.port || 2408}, private-key: ${cfg.warp.privateKey}, public-key: ${cfg.warp.peerPublicKey}, ip: ${cfg.warp.addressV4}, udp: true, mtu: 1280, reserved: [${(cfg.warp.reserved || [0, 0, 0]).join(', ')}] }`);
    }
  }
  lines.push('proxy-groups:');
  lines.push(`  - { name: main, type: select, proxies: [${names.map(yamlStr).join(', ')}] }`);
  lines.push('rules:', '  - MATCH,main');
  return lines.join('\n') + '\n';
}
export { enc };
