// bve — subscription engine. 100% local generation (no hosted converter).
// Variants: plain (default) · enhanced (double-fragment + fp=unsafe) · ech.
// Clean-IP multiplication swaps ONLY the address; SNI/Host/path untouched.
// Agent: Rick
import { b64encodeText, b64urlText, enc } from '../util.js';
import { PORT_LADDER_TLS, PORT_LADDER_PLAIN, cleanIPEntries } from '../config.js';
import { warpLink } from '../warp.js';

export const VARIANTS = ['plain', 'enhanced', 'ech'];
export const ECH_CONFIG_LIST = 'cloudflare-ech.com+udp://1.1.1.1';
export const GRPC_SERVICE = 'bve';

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
export function buildDescriptors(cfg, host) {
  const out = [];
  const push = (protocol, transport, port, tls, address = host) => {
    out.push({
      name: `bve · ${protocol.toUpperCase()} · ${transport.toUpperCase()} · ${address === host ? '' : address + ' · '}${port}`,
      protocol, transport, address, port, tls,
      sni: host, hostHeader: host,
      path: transportPath(cfg, protocol, transport),
      serviceName: GRPC_SERVICE,
    });
  };
  for (const port of PORT_LADDER_TLS) {
    push('vless', 'ws', port, true);
    push('trojan', 'ws', port, true);
    push('vless', 'xhttp', port, true);
    push('trojan', 'xhttp', port, true);
    push('vless', 'grpc', port, true);
    push('trojan', 'grpc', port, true);
  }
  push('ss', 'ws', 443, true);
  push('ss', 'ws', 8443, true);
  for (const port of [80, 8080]) {
    push('vless', 'ws', port, false);
    push('trojan', 'ws', port, false);
  }
  // Clean-IP multiplication: WS+TLS fronted configs across curated CF IPs.
  for (const entry of cleanIPEntries(cfg)) {
    for (const protocol of ['vless', 'trojan']) {
      push(protocol, 'ws', entry.port || 443, true, entry.address);
    }
  }
  return out;
}

function fpFor(cfg, d, variant) {
  if (variant === 'enhanced' && d.tls && (d.protocol === 'vless' || d.protocol === 'trojan')) return 'unsafe';
  return 'chrome';
}

export function descriptorToLink(d, cfg, variant = 'plain') {
  const q = new URLSearchParams();
  const name = encodeURIComponent(d.name);
  if (d.protocol === 'vless') {
    q.set('encryption', 'none');
    q.set('security', d.tls ? 'tls' : 'none');
    if (d.tls) { q.set('sni', d.sni); q.set('fp', fpFor(cfg, d, variant)); }
    if (variant === 'ech' && d.tls) q.set('ech', ECH_CONFIG_LIST);
    q.set('type', d.transport);
    if (d.transport === 'ws') { q.set('host', d.hostHeader); q.set('path', d.path); }
    if (d.transport === 'xhttp') { q.set('host', d.hostHeader); q.set('path', d.path); q.set('mode', 'stream-one'); }
    if (d.transport === 'grpc') { q.set('serviceName', d.serviceName); q.set('authority', d.hostHeader); }
    return `vless://${cfg.uuid}@${d.address}:${d.port}?${q.toString()}#${name}`;
  }
  if (d.protocol === 'trojan') {
    q.set('security', d.tls ? 'tls' : 'none');
    if (d.tls) { q.set('sni', d.sni); q.set('fp', fpFor(cfg, d, variant)); }
    if (variant === 'ech' && d.tls) q.set('ech', ECH_CONFIG_LIST);
    q.set('type', d.transport);
    if (d.transport === 'ws' || d.transport === 'xhttp') { q.set('host', d.hostHeader); q.set('path', d.path); if (d.transport === 'xhttp') q.set('mode', 'stream-one'); }
    if (d.transport === 'grpc') { q.set('serviceName', d.serviceName); q.set('authority', d.hostHeader); }
    return `trojan://${encodeURIComponent(cfg.trojanPassword)}@${d.address}:${d.port}?${q.toString()}#${name}`;
  }
  // Shadowsocks over WebSocket via v2ray-plugin style link.
  const userinfo = b64encodeText(`${cfg.ssMethod}:${cfg.ssPassword}`);
  const plugin = `v2ray-plugin;mode=websocket;host=${d.hostHeader};path=${d.path}${d.tls ? ';tls' : ''}`;
  return `ss://${userinfo}@${d.address}:${d.port}?plugin=${encodeURIComponent(plugin)}#${name}`;
}

export function generateLinks(cfg, host, variant = 'plain') {
  const links = buildDescriptors(cfg, host).map((d) => descriptorToLink(d, cfg, variant));
  if (cfg.warp) {
    links.push(warpLink(cfg.warp, 'bve · Warp'));
    links.push(warpLink(cfg.warp, 'bve · Warp Pro'));
  }
  return links;
}
export function subscriptionBody(cfg, host, variant = 'plain') {
  return b64encodeText(generateLinks(cfg, host, variant).join('\n'));
}

// Rescue subscription (GuestHole pattern): 1–2 maximally-compatible configs
// on the normal secure path but a fixed, minimal set — VLESS WS+TLS 443 via
// the panel host and via the first clean IP.
export function generateRescueLinks(cfg, host) {
  const base = { protocol: 'vless', transport: 'ws', tls: true, sni: host, hostHeader: host, path: transportPath(cfg, 'vless', 'ws'), serviceName: GRPC_SERVICE };
  const links = [descriptorToLink({ ...base, name: 'bve · Rescue · direct', address: host, port: 443 }, cfg, 'plain')];
  const entries = cleanIPEntries(cfg);
  if (entries.length) links.push(descriptorToLink({ ...base, name: 'bve · Rescue · clean-ip', address: entries[0].address, port: entries[0].port || 443 }, cfg, 'plain'));
  return links;
}

// ---- Xray JSON ----
function xrayStreamSettings(d, cfg, variant) {
  const ss = { network: d.transport };
  if (d.tls) {
    ss.security = 'tls';
    ss.tlsSettings = { serverName: d.sni, fingerprint: fpFor(cfg, d, variant), alpn: ['http/1.1'] };
    if (variant === 'ech') ss.tlsSettings.echConfigList = ECH_CONFIG_LIST;
  } else ss.security = 'none';
  if (d.transport === 'ws') ss.wsSettings = { path: d.path, headers: { Host: d.hostHeader } };
  if (d.transport === 'xhttp') ss.xhttpSettings = { path: d.path, host: d.hostHeader, mode: 'stream-one' };
  if (d.transport === 'grpc') ss.grpcSettings = { serviceName: d.serviceName, authority: d.hostHeader };
  return ss;
}
export function generateXray(cfg, host, variant = 'plain') {
  const descriptors = buildDescriptors(cfg, host);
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
    outbounds.push({
      tag: 'warp', protocol: 'wireguard',
      settings: {
        secretKey: cfg.warp.privateKey,
        address: [cfg.warp.addressV4 + '/32', ...(cfg.warp.addressV6 ? [cfg.warp.addressV6 + '/128'] : [])],
        peers: [{ publicKey: cfg.warp.peerPublicKey, endpoint: cfg.warp.endpoint, allowedIPs: ['0.0.0.0/0', '::/0'] }],
        reserved: cfg.warp.reserved || [0, 0, 0],
      },
    });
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
  const descriptors = buildDescriptors(cfg, host);
  const outbounds = [];
  const tags = [];
  descriptors.forEach((d, i) => {
    const tag = `proxy-${i + 1}`;
    tags.push(tag);
    const tls = d.tls ? {
      enabled: true, server_name: d.sni,
      utls: { enabled: true, fingerprint: 'chrome' },
      ...(variant === 'enhanced' ? { record_fragment: true } : {}),
      ...(variant === 'ech' ? { ech: { enabled: true, query_server_name: 'cloudflare-ech.com' } } : {}),
    } : undefined;
    const transport = d.transport === 'ws' ? { type: 'ws', path: d.path, headers: { Host: d.hostHeader } }
      : d.transport === 'grpc' ? { type: 'grpc', service_name: d.serviceName }
      : { type: 'httpupgrade', path: d.path, host: d.hostHeader };
    if (d.protocol === 'vless') outbounds.push({ type: 'vless', tag, server: d.address, server_port: d.port, uuid: cfg.uuid, tls, transport });
    else if (d.protocol === 'trojan') outbounds.push({ type: 'trojan', tag, server: d.address, server_port: d.port, password: cfg.trojanPassword, tls, transport });
    else outbounds.push({ type: 'shadowsocks', tag, server: d.address, server_port: d.port, method: cfg.ssMethod, password: cfg.ssPassword, plugin: 'v2ray-plugin', plugin_opts: `mode=websocket;host=${d.hostHeader};path=${d.path}${d.tls ? ';tls' : ''}` });
  });
  if (cfg.warp) {
    outbounds.push({
      type: 'wireguard', tag: 'warp', address: [cfg.warp.addressV4 + '/32', ...(cfg.warp.addressV6 ? [cfg.warp.addressV6 + '/128'] : [])],
      private_key: cfg.warp.privateKey, peers: [{ address: String(cfg.warp.endpoint).split(':')[0], port: Number(String(cfg.warp.endpoint).split(':')[1] || 2408), public_key: cfg.warp.peerPublicKey, reserved: cfg.warp.reserved || [0, 0, 0], allowed_ips: ['0.0.0.0/0', '::/0'] }],
    });
    tags.push('warp');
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
  const descriptors = buildDescriptors(cfg, host);
  const names = [];
  const lines = ['proxies:'];
  for (const d of descriptors) {
    names.push(d.name);
    const parts = [`name: ${yamlStr(d.name)}`, `server: ${d.address}`, `port: ${d.port}`];
    if (d.protocol === 'vless') { parts.push('type: vless', `uuid: ${cfg.uuid}`, 'udp: true'); }
    if (d.protocol === 'trojan') { parts.push('type: trojan', `password: ${yamlStr(cfg.trojanPassword)}`, 'udp: true'); }
    if (d.protocol === 'ss') { parts.push('type: ss', `cipher: ${cfg.ssMethod}`, `password: ${yamlStr(cfg.ssPassword)}`, 'udp: true', `plugin: v2ray-plugin`, `plugin-opts: { mode: websocket, host: ${d.hostHeader}, path: ${d.path}${d.tls ? ', tls: true' : ''} }`); }
    if (d.tls && d.protocol !== 'ss') {
      parts.push('tls: true', `servername: ${d.sni}`, 'client-fingerprint: chrome');
      if (variant === 'ech') parts.push('ech-opts: { enable: true, query-server-name: cloudflare-ech.com }');
    }
    if (d.transport === 'ws' && d.protocol !== 'ss') parts.push(`network: ws`, `ws-opts: { path: ${d.path}, headers: { Host: ${d.hostHeader} } }`);
    if (d.transport === 'grpc' && d.protocol !== 'ss') parts.push(`network: grpc`, `grpc-opts: { grpc-service-name: ${d.serviceName} }`);
    if (d.transport === 'xhttp' && d.protocol !== 'ss') parts.push(`network: xhttp`, `xhttp-opts: { path: ${d.path}, host: ${d.hostHeader}, mode: stream-one }`);
    lines.push(`  - { ${parts.join(', ')} }`);
  }
  if (cfg.warp) {
    names.push('bve · Warp');
    const [wh, wp] = String(cfg.warp.endpoint).split(':');
    lines.push(`  - { name: ${yamlStr('bve · Warp')}, type: wireguard, server: ${wh}, port: ${wp || 2408}, private-key: ${cfg.warp.privateKey}, public-key: ${cfg.warp.peerPublicKey}, ip: ${cfg.warp.addressV4}, udp: true, mtu: 1280, reserved: [${(cfg.warp.reserved || [0, 0, 0]).join(', ')}] }`);
  }
  lines.push('proxy-groups:');
  lines.push(`  - { name: bve, type: select, proxies: [${names.map(yamlStr).join(', ')}] }`);
  lines.push('rules:', '  - MATCH,bve');
  return lines.join('\n') + '\n';
}
export { enc };
