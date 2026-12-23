// bve — subscription engine. 100% local generation (no hosted converter).
// Variants: plain (default) · enhanced (double-fragment + fp=unsafe) · ech.
// Clean-IP multiplication swaps ONLY the address; SNI/Host/path untouched.
// Agent: Rick
import { b64encodeText, b64urlText, enc } from '../util.js';
import { PORT_LADDER_TLS, PORT_LADDER_PLAIN, SUB_COUNT_DEFAULT, orderedCleanIPEntries, validSubCount } from '../config.js';
import { warpLink, splitEndpoint, bracketHost } from '../warp.js';

export const VARIANTS = ['plain', 'enhanced', 'ech', 'silent'];
export const ECH_CONFIG_LIST = 'cloudflare-ech.com+udp://1.1.1.1';
// v1.3.0 (BPB sweep): the ECH server name is a panel setting.
export function echServerName(cfg) { return (cfg && cfg.echServerName) || 'cloudflare-ech.com'; }
export function echConfigList(cfg) { return echServerName(cfg) + '+udp://1.1.1.1'; }
export const GRPC_SERVICE = 'svc';

// v1.3.0 (BPB sweep): optional port-ladder subsets from panel settings.
// null/empty = full ladder; a subset that would empty the ladder falls
// back to the full ladder so a settings slip can never brick the sub.
// v1.5.0: an explicit selection is respected — null/undefined means the
// full ladder, [] means none. No silent fallback that re-enables ports a
// user turned off.
export function filterLadder(ladder, sel) {
  if (sel === null || sel === undefined) return ladder;
  // v1.5.2: a non-array selection (a string from a hand-edited config) used to
  // fall through to the whole ladder — every port ON. Fail closed: nothing.
  if (!Array.isArray(sel)) return [];
  return ladder.filter((p) => sel.includes(p));
}
// Per-install gRPC service name. A gRPC client sends the service name as
// the request PATH, so with the v1.5.1 opaque routes the name has to be the
// whole path (securePath/salt/grpc-token/protocol-token) — otherwise the
// client dials /<salt>-<protocol>/Tun and the router 404s. The constant
// 'bve' it used to be was also a fingerprint.
export function serviceNameFor(cfg, protocol) {
  // v1.5.1: always derive from transportPath, including for a legacy config
  // with no salt. The old fallback returned the bare constant ('svc'), which
  // no route accepts — the router maps seg[0]==='grpc' against the real path,
  // so a legacy gRPC link pointed at a service that answered 404.
  return transportPath(cfg, protocol, 'grpc').replace(/^\//, '');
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

// v1.5.1: the URL carries no protocol word at all. When the install has a
// routeMap, both the transport and the protocol segment are per-install
// opaque tokens; legacy configs fall back to the spelled-out names.
export function transportPath(cfg, protocol, transport) {
  const sp = cfg.securePath;
  const m = cfg && cfg.routeMap;
  const base = cfg.routeSalt ? `/${sp}/${cfg.routeSalt}` : `/${sp}`;
  const p = (name) => (m && m[name]) || name;
  if (transport === 'xhttp') return `${base}/${p('xhttp')}/${p(protocol)}`;
  if (transport === 'grpc') return `${base}/${p('grpc')}/${p(protocol)}`;
  return `${base}/${p(protocol)}`;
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
// v1.5.9 (owner's call, updated): SHORT and clean — "🤿 Bve <n> · <model>".
// No raw IP, no port, no domain. The tail names the protocol family the client
// will use — vless / trojan / ss — instead of the bare transport ("ws"), which
// said nothing about what the config actually is. Fronted entries keep their
// "clean IP" marker in front of the family so the two shapes stay distinct.
const MASK = '🤿';
function remarkFor(index, d, host) {
  const proto = d.protocol === 'ss' ? 'ss' : d.protocol;
  const where = d.address !== host ? `clean IP · ${proto}` : proto;
  return `${MASK} Bve ${index} · ${where}`;
}

export function buildDescriptors(cfg, host) {
  const push = (list, protocol, transport, port, tls, address = host) => {
    list.push({
      protocol, transport, address, port, tls,
      sni: host, hostHeader: host,
      path: transportPath(cfg, protocol, transport),
      serviceName: serviceNameFor(cfg, protocol),
    });
  };
  const entries = orderedCleanIPEntries(cfg);
  const fronted443 = entries.filter((e) => (e.port || 443) === 443);
  const frontedOther = entries.filter((e) => (e.port || 443) !== 443);

  // A — clean-IP-fronted (the ADSL-proven shape): what the network really needs
  // when the domain is flaky.
  const ip = [];
  // v1.5.9: SNI variety for the fronted shape. The panel used one SNI for every
  // fronted link, so a network that filtered that hostname killed the whole
  // fronted class at once. Two extra links reuse the first fronted IP with a
  // different SNI (Cloudflare edge routes by HTTP Host, so the handshake can
  // wear a familiar face while the request still lands on this worker), and they
  // sit right after the first pair so they survive the prefix cut.
  // TLS only — SNI without TLS is a lie the handshake cannot tell.
  const fronting = Array.isArray(cfg.frontingDomains) ? cfg.frontingDomains.filter((x) => typeof x === 'string' && x.includes('.')) : [];
  fronted443.forEach((entry, i) => {
    push(ip, 'vless', 'ws', 443, true, entry.address);
    push(ip, 'trojan', 'ws', 443, true, entry.address);
    if (i === 0 && fronting.length) {
      for (const domain of fronting.slice(0, 2)) {
        ip.push({
          protocol: 'vless', transport: 'ws', address: entry.address, port: 443, tls: true,
          sni: domain, hostHeader: host,
          path: transportPath(cfg, 'vless', 'ws'),
          serviceName: serviceNameFor(cfg, 'vless'),
        });
      }
    }
  });
  for (const entry of frontedOther) {
    for (const protocol of ['vless', 'trojan']) push(ip, protocol, 'ws', entry.port, true, entry.address);
  }

  // B — domain-direct, arranged so a prefix cut still shows variety: the 443
  // core first (every transport + Shadowsocks), then the other TLS ports, then
  // the rest of the matrix, then cleartext. Ordering by port only would mean the
  // 23-slot prefix never reached 2053 or 2096.
  const direct = [];
  const tlsLadder = filterLadder(PORT_LADDER_TLS, cfg.portsTls);
  const core443 = tlsLadder.includes(443) ? 443 : tlsLadder[0];
  const restPorts = tlsLadder.filter((p) => p !== core443);
  if (core443) {
    // 1) the proven pair, 2) one entry per other port so EVERY open port shows
    // up inside a 23-config cut, 3) Shadowsocks, 4) the exotic transports on 443.
    push(direct, 'vless', 'ws', core443, true);
    push(direct, 'trojan', 'ws', core443, true);
    for (const port of restPorts) push(direct, 'vless', 'ws', port, true);
    push(direct, 'ss', 'ws', core443, true);
    if (tlsLadder.includes(8443)) push(direct, 'ss', 'ws', 8443, true);
    push(direct, 'vless', 'xhttp', core443, true);
    push(direct, 'vless', 'grpc', core443, true);
  }
  // Deeper: the trojan twins, then xhttp/grpc on the other ports.
  for (const port of [core443, ...restPorts]) {
    if (!port) continue;
    push(direct, 'trojan', 'xhttp', port, true);
    push(direct, 'trojan', 'grpc', port, true);
  }
  // Plain (no TLS) WS ports — v1.4.1 (M5): the full plain ladder, not just 80/8080.
  for (const port of filterLadder(PORT_LADDER_PLAIN, cfg.portsPlain)) {
    push(direct, 'vless', 'ws', port, false);
    push(direct, 'trojan', 'ws', port, false);
  }

  // v1.5.7: interleave instead of ``all IPs, then everything else``. The old layout
  // meant an install with 11 clean IPs filled all 23 slots with IP links and never
  // served a single domain link. v1.5.8 alternates after the leading proven pair,
  // so a 23-config subscription covers several ports and transports at once.
  const out = [];
  const take = (from, n) => { for (let i = 0; i < n && from.length; i++) out.push(from.shift()); };
  take(ip, 2);
  while (ip.length || direct.length) {
    take(direct, 1);
    take(ip, 1);
    if (!ip.length) take(direct, 2);
  }
  const named = out.map((d, i) => ({ ...d, name: remarkFor(i + 1, d, host) }));
  return named;
}

function fpFor(cfg, d, variant) {
  if (variant === 'enhanced' && d.tls && (d.protocol === 'vless' || d.protocol === 'trojan')) return 'unsafe';
  return cfg.fingerprint || 'chrome';
}

export function descriptorToLink(d, cfg, variant = 'plain') {
  const q = new URLSearchParams();
  // v1.5.3 silent: no fragment at all — the client falls back to host:port,
  // which is the whole point (no remark, no protocol word, no panel name).
  const name = variant === 'silent' ? '' : encodeURIComponent(d.name);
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

// v1.5.8: the rescue pair rides along with every subscription by default, so the
// owner never has to keep a second link around for the day the domain dies. Like
// Warp, it is appended AFTER the count cut and does not consume a slot.
// `cfg.rescueInSub === false` is the only way out, and it is opt-out only.
// v1.5.9: scale Rescue entries with subCount (23→1, 33→2, 43→3)
export function rescueDescriptors(cfg, host) {
  if (cfg.rescueEnabled === false) return [];
  const base = {
    protocol: 'vless', transport: 'ws', tls: true, sni: host, hostHeader: host,
    path: transportPath(cfg, 'vless', 'ws'), serviceName: serviceNameFor(cfg, 'vless'),
  };
  const fronted = orderedCleanIPEntries(cfg).filter((e) => (e.port || 443) === 443);
  if (!fronted.length) return [{ ...base, address: host, port: 443, name: '🛟 Bve Rescue' }];
  const rescueCount = Math.max(1, Math.min(3, Math.floor(((validSubCount(cfg.subCount) || SUB_COUNT_DEFAULT) - 23) / 10) + 1));
  return fronted.slice(0, rescueCount).map((e, i) => ({ ...base, address: e.address, port: 443, name: `🛟 Bve Rescue ${i + 1}` }));
}

function withRescue(cfg, host) {
  const base = servedDescriptors(cfg, host);
  if (cfg.rescueInSub === false) return base;
  return [...base, ...rescueDescriptors(cfg, host)];
}

export function generateLinks(cfg, host, variant = 'plain') {
  const links = withRescue(cfg, host).map((d) => descriptorToLink(d, cfg, variant));
  if (cfg.warp && cfg.warpEnabled !== false) {
    // v1.5.4 (audit P3-1): silent must be silent in every link, including the
    // Warp entries — otherwise the promise "clients show the address only"
    // is false the moment Warp is configured.
    // v1.5.9: scale Warp entries with subCount (23→1, 33→2, 43→3)
    const bare = variant === 'silent';
    const warpCount = Math.max(1, Math.min(3, Math.floor(((validSubCount(cfg.subCount) || SUB_COUNT_DEFAULT) - 23) / 10) + 1));
    for (let i = 1; i <= warpCount; i++) {
      links.push(warpLink(cfg.warp, bare ? '' : `🛡️ Bve Warp${i > 1 ? ' ' + i : ''}`));
    }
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
  return rescueDescriptors(cfg, host).map((d) => descriptorToLink(d, cfg, 'plain'));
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
  const descriptors = withRescue(cfg, host);
  const outbounds = descriptors.map((d, i) => {
    // v1.5.7: the tag is what the client's UI shows, and the owner wants the
    // same name there as in the plain link list. Silent keeps the anonymous
    // tag — that variant exists precisely to show nothing.
    const tag = variant === 'silent' ? `proxy-${i + 1}` : d.name;
    const streamSettings = xrayStreamSettings(d, cfg, variant);
    if (variant === 'enhanced' && d.tls) streamSettings.sockopt = { dialerProxy: 'fragment' };
    if (d.protocol === 'vless') return { tag, protocol: 'vless', settings: { vnext: [{ address: d.address, port: d.port, users: [{ id: cfg.uuid, encryption: 'none' }] }] }, streamSettings };
    if (d.protocol === 'trojan') return { tag, protocol: 'trojan', settings: { servers: [{ address: d.address, port: d.port, password: cfg.trojanPassword }] }, streamSettings };
    return { tag, protocol: 'shadowsocks', settings: { servers: [{ address: d.address, port: d.port, method: cfg.ssMethod, password: cfg.ssPassword }] }, streamSettings };
  });
  if (variant === 'enhanced') outbounds.push({ tag: 'fragment', protocol: 'freedom', settings: { finalmask: fragmentFinalmask() } });
  if (cfg.warp && cfg.warpEnabled !== false) {
    const warpCount = Math.max(1, Math.min(3, Math.floor(((validSubCount(cfg.subCount) || SUB_COUNT_DEFAULT) - 23) / 10) + 1));
    const warpTags = ['warp', 'warp-pro', 'warp-pro-2'];
    for (let i = 0; i < warpCount; i++) {
      const tag = warpTags[i];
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
    routing: { domainStrategy: 'AsIs', rules: [{ type: 'field', outboundTag: (outbounds[0] && outbounds[0].tag) || 'direct', network: 'tcp,udp' }] },
  };
}

// ---- sing-box JSON ----
export function generateSingbox(cfg, host, variant = 'plain') {
  const descriptors = withRescue(cfg, host);
  const outbounds = [];
  const tags = [];
  descriptors.forEach((d, i) => {
    // v1.5.9 (audit): sing-box/mihomo have no xhttp transport. An
    // xhttp descriptor maps to httpupgrade (the closest single-request
    // upgrade transport) so the config stays structurally equivalent to
    // the Xray output; the mapping is explicit and documented here.
    const xhttpMapped = d.transport === 'xhttp';
    const tag = variant === 'silent' ? `proxy-${i + 1}` : d.name;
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
    if (xhttpMapped) transport.type = 'httpupgrade';
    if (d.protocol === 'vless') outbounds.push({ type: 'vless', tag, server: d.address, server_port: d.port, uuid: cfg.uuid, tls, transport });
    else if (d.protocol === 'trojan') outbounds.push({ type: 'trojan', tag, server: d.address, server_port: d.port, password: cfg.trojanPassword, tls, transport });
    else outbounds.push({ type: 'shadowsocks', tag, server: d.address, server_port: d.port, method: cfg.ssMethod, password: cfg.ssPassword, plugin: 'v2ray-plugin', plugin_opts: `mode=websocket;host=${d.hostHeader};path=${d.path}${d.tls ? ';tls' : ''}` });
  });
  if (cfg.warp && cfg.warpEnabled !== false) {
    const warpCount = Math.max(1, Math.min(3, Math.floor(((validSubCount(cfg.subCount) || SUB_COUNT_DEFAULT) - 23) / 10) + 1));
    const warpTags = ['warp', 'warp-pro', 'warp-pro-2'];
    const ep = splitEndpoint(cfg.warp.endpoint);
    for (let i = 0; i < warpCount; i++) {
      const tag = warpTags[i];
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
  const descriptors = withRescue(cfg, host);
  const names = [];
  const lines = ['proxies:'];
  // v1.5.4 (audit P3-1): silent means silent here too — a Clash profile that
  // still says 'cfg 1 · :443 · <ip>' defeats the point.
  const nameOf = (d) => (variant === 'silent' ? d.address + ':' + d.port : d.name);
  for (const d of descriptors) {
    names.push(nameOf(d));
    // v1.4.1 (M11): the server is single-quoted — a bare IPv6 literal
    // (2001:db8::1) is not valid unquoted YAML here.
    const parts = [`name: ${yamlStr(nameOf(d))}`, `server: ${yamlStr(d.address)}`, `port: ${d.port}`];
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
  if (cfg.warp && cfg.warpEnabled !== false) {
    const warpCount = Math.max(1, Math.min(3, Math.floor(((validSubCount(cfg.subCount) || SUB_COUNT_DEFAULT) - 23) / 10) + 1));
    const warpBases = ['Warp', 'Warp Pro', 'Warp Pro 2'];
    const ep = splitEndpoint(cfg.warp.endpoint);
    for (let i = 0; i < warpCount; i++) {
      const base = warpBases[i];
      const warpName = variant === 'silent' ? ep.host + ':' + (ep.port || 2408) : base;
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
