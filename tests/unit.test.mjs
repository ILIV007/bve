// bve — unit tests. Run: npm test   (Agent: Rick)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';

import { md5, sha224Hex, sha256, toHex, enc, dec, concatBytes, parseUuid, formatUuid, b64decode } from '../src/util.js';
import { parseCleanIPList, cleanIPListToText, defaultConfig, validSubCount, subCountOptions, orderedCleanIPEntries, SUB_COUNT_MAX, KV_KEY, saveConfig, invalidateConfigCache } from '../src/config.js';
import { hashPassword, verifyPassword, signJwt, verifyJwt, revokeToken } from '../src/auth.js';
import { evpBytesToKey, SsEncryptor, SsDecryptor, KEY_LEN } from '../src/protocols/ss.js';
import { StreamBuffer, handleProxySession } from '../src/protocols/session.js';
import { buildDescriptors, servedDescriptors, generateLinks, generateXray, generateSingbox, generateClash, generateRescueLinks, fragmentFinalmask, descriptorToLink, filterLadder, echConfigList } from '../src/sub/engine.js';
import { DEFAULT_CLEAN_IPS } from '../src/config.js';
import { qrMatrix, qrSvg } from '../src/qr.js';
import { generateWireguardKeypair, wireguardPublicFromPrivate, registerWarp, warpConf } from '../src/warp.js';
import { dialOutbound, nat64Address } from '../src/net.js';

const HOST = 'bve.test.workers.dev';
function testCfg() { const c = defaultConfig(); c.securePath = 'sp123'; c.cleanIPs = ['104.16.132.229', '188.114.99.1:8443#fast']; return c; }

test('md5/sha256/sha224 match node:crypto', () => {
  for (const s of ['', 'abc', 'The quick brown fox jumps over the lazy dog', 'x'.repeat(200)]) {
    const b = enc.encode(s);
    assert.equal(toHex(md5(b)), createHash('md5').update(b).digest('hex'));
    assert.equal(toHex(sha256(b)), createHash('sha256').update(b).digest('hex'));
    assert.equal(sha224Hex(s), createHash('sha224').update(s).digest('hex'));
  }
});

test('uuid roundtrip', () => {
  const c = testCfg();
  assert.equal(formatUuid(parseUuid(c.uuid)), c.uuid);
  assert.equal(parseUuid('not-a-uuid'), null);
});

test('clean IP list parse (ADD.txt model)', () => {
  const list = parseCleanIPList('104.16.0.1:443#primary\n\n172.67.1.1\nbad line here\n[2606:4700::1]:8443#v6\n10.0.0.1:99999#badport');
  assert.equal(list.length, 3);
  assert.deepEqual(list[0], { address: '104.16.0.1', port: 443, remark: 'primary' });
  assert.deepEqual(list[1], { address: '172.67.1.1', port: null, remark: '' });
  assert.equal(list[2].address, '2606:4700::1');
  assert.match(cleanIPListToText(list), /104\.16\.0\.1:443#primary/);
});

test('password hash + verify, JWT sign/verify/tamper/expiry', async () => {
  const { salt, hash } = await hashPassword('correct horse');
  assert.ok(await verifyPassword('correct horse', salt, hash));
  assert.ok(!(await verifyPassword('wrong', salt, hash)));
  const token = await signJwt({ sub: 'admin' }, 'secret', 60);
  const payload = await verifyJwt(token, 'secret');
  assert.equal(payload.sub, 'admin');
  assert.equal(await verifyJwt(token, 'other-secret'), null);
  assert.equal(await verifyJwt(token.slice(0, -2) + 'xx', 'secret'), null);
  const expired = await signJwt({ sub: 'admin' }, 'secret', -10);
  assert.equal(await verifyJwt(expired, 'secret'), null);
});

test('SS EVP_BytesToKey: first block is md5(password)', () => {
  const key = evpBytesToKey(enc.encode('password'), 32);
  assert.equal(key.length, 32);
  assert.equal(toHex(key.subarray(0, 16)), createHash('md5').update('password').digest('hex'));
});

test('SS AEAD roundtrip both methods, multi-chunk + large payload', async () => {
  for (const method of ['aes-128-gcm', 'aes-256-gcm']) {
    const keyLen = KEY_LEN[method];
    const encryptor = await SsEncryptor.create(method, 'pw-' + method);
    const plain = new Uint8Array(100_000).map((_, i) => i % 251);
    const wire = await encryptor.encryptChunk(plain);
    const decryptor = await SsDecryptor.createWithSalt(method, 'pw-' + method, wire.subarray(0, keyLen));
    const out = [];
    // feed in awkward slices
    let rest = wire.subarray(keyLen);
    while (rest.length) { const take = rest.subarray(0, 997); out.push(...(await decryptor.feed(take))); rest = rest.subarray(997); }
    assert.deepEqual(concatBytes(...out), plain);
    // wrong password must fail
    const bad = await SsDecryptor.createWithSalt(method, 'nope', wire.subarray(0, keyLen));
    await assert.rejects(() => bad.feed(wire.subarray(keyLen, keyLen + 18)));
  }
});

// ---- session tests with a fake socket ----
function fakeSocket(inboundChunks = []) {
  const written = [];
  let controller;
  const readable = new ReadableStream({ start(c) { controller = c; for (const ch of inboundChunks) c.enqueue(ch); } });
  const writable = new WritableStream({ write(chunk) { written.push(Uint8Array.from(chunk)); } });
  return { socket: { readable, writable, close: async () => { try { controller.close(); } catch {} } }, written, pushInbound: (ch) => controller.enqueue(ch), closeInbound: () => { try { controller.close(); } catch {} } };
}
function vlessFrame(uuid, host, port, payload) {
  const uuidBytes = parseUuid(uuid);
  const hostBytes = enc.encode(host);
  return concatBytes(new Uint8Array([0]), uuidBytes, new Uint8Array([0, 1, (port >> 8) & 0xff, port & 0xff, 2, hostBytes.length]), hostBytes, payload);
}

test('VLESS session: header parsed, payload pumped, response prefixed', async () => {
  const cfg = testCfg();
  const { socket, written, closeInbound } = fakeSocket([enc.encode('world')]);
  const sent = [];
  const buffer = new StreamBuffer();
  buffer.push(vlessFrame(cfg.uuid, 'example.com', 80, enc.encode('hello')));
  buffer.close();
  let dialedTo = null;
  await handleProxySession({ buffer, send: async (c) => sent.push(Uint8Array.from(c)), cfg, protocol: 'vless', deps: { dial: async (h, p) => { dialedTo = [h, p]; return socket; } } });
  closeInbound();
  assert.deepEqual(dialedTo, ['example.com', 80]);
  assert.equal(dec.decode(concatBytes(...written)), 'hello');
  const resp = concatBytes(...sent);
  assert.deepEqual([...resp.subarray(0, 2)], [0, 0]);
  assert.equal(dec.decode(resp.subarray(2)), 'world');
});

test('VLESS session: wrong UUID is dropped', async () => {
  const cfg = testCfg();
  const buffer = new StreamBuffer();
  buffer.push(vlessFrame('11111111-2222-3333-4444-555555555555', 'example.com', 80, enc.encode('x')));
  buffer.close();
  let dialed = false;
  await handleProxySession({ buffer, send: async () => {}, cfg, protocol: 'vless', deps: { dial: async () => { dialed = true; throw new Error('no'); } } });
  assert.equal(dialed, false);
});

test('Trojan session: sha224 auth + pump', async () => {
  const cfg = testCfg();
  const { socket, written } = fakeSocket([]);
  const buffer = new StreamBuffer();
  const hostBytes = enc.encode('example.org');
  const frame = concatBytes(enc.encode(sha224Hex(cfg.trojanPassword)), new Uint8Array([0x0d, 0x0a, 1, 3, hostBytes.length]), hostBytes, new Uint8Array([0x01, 0xbb, 0x0d, 0x0a]), enc.encode('ping'));
  buffer.push(frame); buffer.close();
  let dialedTo = null;
  await handleProxySession({ buffer, send: async () => {}, cfg, protocol: 'trojan', deps: { dial: async (h, p) => { dialedTo = [h, p]; return socket; } } });
  assert.deepEqual(dialedTo, ['example.org', 443]);
  assert.equal(dec.decode(concatBytes(...written)), 'ping');
});

test('SS session: encrypted client stream proxied end-to-end', async () => {
  const cfg = testCfg();
  const clientEnc = await SsEncryptor.create(cfg.ssMethod, cfg.ssPassword);
  const hostBytes = enc.encode('example.net');
  const header = concatBytes(new Uint8Array([3, hostBytes.length]), hostBytes, new Uint8Array([0, 80]));
  const wire = await clientEnc.encryptChunk(concatBytes(header, enc.encode('ss-hello')));
  const buffer = new StreamBuffer();
  buffer.push(wire); buffer.close();
  const { socket, written } = fakeSocket([enc.encode('ss-world')]);
  const sent = [];
  let dialedTo = null;
  await handleProxySession({ buffer, send: async (c) => sent.push(Uint8Array.from(c)), cfg, protocol: 'ss', deps: { dial: async (h, p) => { dialedTo = [h, p]; return socket; } } });
  assert.deepEqual(dialedTo, ['example.net', 80]);
  assert.equal(dec.decode(concatBytes(...written)), 'ss-hello');
  // decrypt server → client stream
  const keyLen = KEY_LEN[cfg.ssMethod];
  const all = concatBytes(...sent);
  const dec2 = await SsDecryptor.createWithSalt(cfg.ssMethod, cfg.ssPassword, all.subarray(0, keyLen));
  const plainParts = await dec2.feed(all.subarray(keyLen));
  assert.equal(dec.decode(concatBytes(...plainParts)), 'ss-world');
});

test('dialOutbound: ProxyIP rescue after direct failure; NAT64 mapping', async () => {
  assert.equal(nat64Address('1.2.3.4'), '64:ff9b::102:304');
  const cfg = { proxyIP: '198.51.100.7', nat64: false };
  const socket = await dialOutbound('example.com', 443, cfg, { dial: async (h) => { if (h === '198.51.100.7') return 'proxy-socket'; throw new Error('blocked'); } });
  assert.equal(socket, 'proxy-socket');
  const cfg2 = { proxyIP: '', nat64: true };
  const s2 = await dialOutbound('203.0.113.9', 443, cfg2, { dial: async (h) => { if (h.startsWith('64:ff9b::')) return 'nat64-socket'; throw new Error('blocked'); } });
  assert.equal(s2, 'nat64-socket');
});

// ---- subscription engine ----
test('descriptors: transports, ladder, clean-IP multiplication keeps SNI', () => {
  const cfg = testCfg();
  const ds = buildDescriptors(cfg, HOST);
  assert.ok(ds.some((d) => d.protocol === 'vless' && d.transport === 'grpc' && d.port === 443));
  assert.ok(ds.some((d) => d.protocol === 'trojan' && d.transport === 'xhttp' && d.port === 2096));
  assert.ok(ds.some((d) => d.protocol === 'ss' && d.transport === 'ws'));
  const multiplied = ds.filter((d) => d.address === '104.16.132.229');
  assert.ok(multiplied.length >= 2);
  for (const d of multiplied) { assert.equal(d.sni, HOST); assert.equal(d.hostHeader, HOST); assert.ok(d.path.includes(cfg.securePath)); }
});

test('variants: plain default fp, enhanced fp=unsafe, ech param', () => {
  const cfg = testCfg();
  const plain = generateLinks(cfg, HOST, 'plain').join('\n');
  const enhanced = generateLinks(cfg, HOST, 'enhanced').join('\n');
  const ech = generateLinks(cfg, HOST, 'ech').join('\n');
  assert.match(plain, /fp=chrome/);
  assert.match(enhanced, /fp=unsafe/);
  assert.match(ech, /ech=cloudflare-ech\.com/);
  assert.match(plain, new RegExp(cfg.uuid));
});

test('fragment finalmask: plural lengths/delays, preset values, no singular keys', () => {
  const fm = fragmentFinalmask();
  assert.deepEqual(fm.tcp[0].settings.lengths, [0, 104, 1]);
  assert.deepEqual(fm.tcp[0].settings.delays, [0]);
  assert.deepEqual(fm.tcp[1].settings.lengths, [114, 1]);
  assert.deepEqual(fm.tcp[1].settings.delays, [1]);
  const s = JSON.stringify(fm);
  assert.ok(!/"length":/.test(s) && !/"delay":/.test(s), 'singular length/delay keys must not appear');
  const xray = generateXray(testCfg(), HOST, 'enhanced');
  const frag = xray.outbounds.find((o) => o.tag === 'fragment');
  assert.ok(frag && frag.settings.finalmask.tcp.length === 2);
  assert.ok(!JSON.stringify(frag).includes('"length":'));
});

test('sing-box ECH uses query_server_name; clash ECH uses ech-opts', () => {
  const cfg = testCfg();
  const sb = generateSingbox(cfg, HOST, 'ech');
  const withEch = sb.outbounds.find((o) => o.tls && o.tls.ech);
  assert.equal(withEch.tls.ech.query_server_name, 'cloudflare-ech.com');
  const clash = generateClash(cfg, HOST, 'ech');
  assert.match(clash, /ech-opts: \{ enable: true, query-server-name: cloudflare-ech\.com \}/);
  assert.match(clash, /proxy-groups:/);
  const sbPlain = generateSingbox(cfg, HOST, 'plain');
  assert.ok(sbPlain.outbounds.some((o) => o.type === 'selector'));
});

test('rescue subscription: 1-2 configs, 443, VLESS WS TLS', () => {
  const cfg = testCfg();
  const links = generateRescueLinks(cfg, HOST);
  assert.ok(links.length >= 1 && links.length <= 2);
  for (const l of links) { assert.ok(l.startsWith('vless://')); assert.match(l, /:443\?/); assert.match(l, /security=tls/); assert.match(l, /type=ws/); }
});

test('descriptor link paths match worker routes', () => {
  const cfg = testCfg();
  const d = buildDescriptors(cfg, HOST).find((x) => x.protocol === 'vless' && x.transport === 'ws' && x.port === 443 && x.address === HOST);
  const link = descriptorToLink(d, cfg, 'plain');
  assert.ok(link.includes(`path=%2F${cfg.securePath}%2Fvless`));
});

// ---- v1.2.0: sub ordering, branding, defaults, QR ----
test('default clean IPs: field-proven pair leads, curated set of 8', () => {
  assert.equal(DEFAULT_CLEAN_IPS[0], '172.67.190.1');
  assert.equal(DEFAULT_CLEAN_IPS[1], '188.114.99.1');
  assert.equal(DEFAULT_CLEAN_IPS.length, 8);
});

test('ordering: fronted-443 block leads, host ladder next, non-443 clean IPs last', () => {
  const cfg = defaultConfig();
  const ds = buildDescriptors(cfg, HOST);
  const n = DEFAULT_CLEAN_IPS.length * 2; // vless + trojan per fronted IP
  const lead = ds.slice(0, n);
  for (const [i, d] of lead.entries()) {
    assert.notEqual(d.address, HOST);
    assert.equal(d.port, 443);
    assert.equal(d.tls, true);
    assert.equal(d.transport, 'ws');
    assert.equal(d.protocol, i % 2 === 0 ? 'vless' : 'trojan');
    assert.equal(d.sni, HOST); // address-only swap
    assert.equal(d.hostHeader, HOST);
  }
  assert.equal(lead[0].address, '172.67.190.1');
  assert.equal(lead[2].address, '188.114.99.1');
  // first host-direct descriptor follows the fronted block, at 443
  const firstHost = ds[n];
  assert.equal(firstHost.address, HOST);
  assert.equal(firstHost.port, 443);
  // every host-direct descriptor comes before nothing fronted; fronted all lead
  const lastFrontedIdx = ds.map((d, i) => (d.address !== HOST ? i : -1)).filter((i) => i >= 0).pop();
  assert.equal(lastFrontedIdx, n - 1);
  // default route of xray output = first (fronted) descriptor
  const xray = generateXray(cfg, HOST, 'plain');
  assert.equal(xray.outbounds[0].settings.vnext[0].address, '172.67.190.1');
});

test('ordering: clean-IP entry pinned to a non-443 port sorts after the ladder', () => {
  const cfg = testCfg(); // entries: 104.16.132.229 (443), 188.114.99.1:8443
  const ds = buildDescriptors(cfg, HOST);
  assert.equal(ds[0].address, '104.16.132.229');
  assert.equal(ds[0].port, 443);
  const idx8443 = ds.findIndex((d) => d.address === '188.114.99.1');
  const idxSs = ds.findIndex((d) => d.protocol === 'ss');
  assert.ok(idx8443 > idxSs, 'non-443 clean IP must come after SS/ladder blocks');
  assert.equal(ds[idx8443].port, 8443);
});

test('remarks are neutral (no brand in link names); rescue fronted via proven IPs (I)', () => {
  const cfg = defaultConfig();
  const links = generateLinks(cfg, HOST, 'plain');
  for (const l of links.slice(0, 6)) {
    const name = decodeURIComponent(l.split('#')[1]);
    assert.ok(name.startsWith('VLESS · WS ·') || name.startsWith('TROJAN · WS ·'), name);
    assert.ok(!name.includes('bve'), name);
  }
  const clash = generateClash(cfg, HOST, 'plain');
  assert.match(clash, /VLESS · WS · 172\.67\.190\.1 · 443/);
  assert.ok(!clash.includes('🪼 bve'), 'no brand in clash output');
  assert.match(clash, /MATCH,main/);
  const rescue = generateRescueLinks(cfg, HOST);
  assert.equal(rescue.length, 2);
  assert.match(rescue[0], /@172\.67\.190\.1:443\?/);
  assert.match(rescue[1], /@188\.114\.99\.1:443\?/);
  const bare = defaultConfig(); bare.cleanIPs = [];
  const rescueBare = generateRescueLinks(bare, HOST);
  assert.equal(rescueBare.length, 1);
  assert.ok(rescueBare[0].includes('@' + HOST + ':443'));
});

test('qr: structure — version/size selection, finder + dark module, svg shape', () => {
  const q1 = qrMatrix('HELLO WORLD');
  assert.equal(q1.version, 1);
  assert.equal(q1.size, 21);
  const at = (q, x, y) => q.modules[y * q.size + x];
  // finder corners: dark centres and rings
  assert.equal(at(q1, 3, 3), 1);
  assert.equal(at(q1, 0, 0), 1);
  assert.equal(at(q1, 1, 1), 0); // finder light ring
  assert.equal(at(q1, q1.size - 4, 3), 1);
  assert.equal(at(q1, 3, q1.size - 4), 1);
  assert.equal(at(q1, 8, q1.size - 8), 1); // dark module
  assert.equal(at(q1, 10, 6), 1); // timing row, even x = dark
  assert.equal(at(q1, 11, 6), 0);
  const qBig = qrMatrix('z'.repeat(150));
  assert.ok(qBig.version >= 8 && qBig.version <= 10);
  assert.equal(qBig.size, qBig.version * 4 + 17);
  const svg = qrSvg('HELLO WORLD');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 29 29"/);
  assert.throws(() => qrMatrix('q'.repeat(300)), /too long/);
});

// ---- warp ----
test('wireguard keypair: public derives from private', () => {
  const kp = generateWireguardKeypair();
  assert.equal(wireguardPublicFromPrivate(kp.privateKey), kp.publicKey);
  assert.equal(b64decode(kp.privateKey).length, 32);
});

test('warp registration parses config; conf renders Amnezia noise', async () => {
  const mockFetch = async (url, opts) => {
    assert.match(url, /api\.cloudflareclient\.com/);
    const body = JSON.parse(opts.body);
    assert.ok(body.key);
    return { ok: true, json: async () => ({ id: 'acc1', config: { peers: [{ public_key: 'peerkey=', endpoint: { host: 'engage.cloudflareclient.com:2408' } }], interface: { addresses: { v4: '172.16.0.2', v6: 'fd01::2' } }, client_id: 'AAAA' } }) };
  };
  const warp = await registerWarp(mockFetch);
  assert.equal(warp.addressV4, '172.16.0.2');
  const conf = warpConf(warp, { amnezia: true });
  assert.match(conf, /Jc = 5/); assert.match(conf, /Jmin = 50/); assert.match(conf, /Jmax = 100/);
  const plainConf = warpConf(warp);
  assert.ok(!/Jc =/.test(plainConf));
});

test('v1.3: subCount pattern is 10n+3 within the cap', () => {
  assert.deepEqual(subCountOptions(), [13, 23, 33, 43, 53, 63, 73, 83, 93, 103]);
  assert.equal(SUB_COUNT_MAX, 103);
  assert.equal(validSubCount(23), 23);
  assert.equal(validSubCount('33'), 33);
  assert.equal(validSubCount(13), 13);
  assert.equal(validSubCount(103), 103);
  assert.equal(validSubCount(24), null);
  assert.equal(validSubCount(3), null);
  assert.equal(validSubCount(113), null);
  assert.equal(validSubCount('abc'), null);
  assert.equal(validSubCount(undefined), null);
  assert.equal(defaultConfig().subCount, 23);
});

test('v1.3: served set is a strict priority prefix of the full pool', () => {
  const cfg = testCfg();
  const all = buildDescriptors(cfg, HOST);
  const served = servedDescriptors(cfg, HOST);
  assert.equal(served.length, Math.min(23, all.length));
  assert.deepEqual(served, all.slice(0, served.length), 'prefix — fill follows priority order, never reorders');
  const links = generateLinks(cfg, HOST, 'plain');
  assert.equal(links.length, served.length, 'links honour the count (no warp in this cfg)');
  assert.equal(generateXray(cfg, HOST, 'plain').outbounds.filter((o) => o.tag.startsWith('proxy-')).length, served.length);
  assert.equal(generateSingbox(cfg, HOST, 'plain').outbounds.filter((o) => o.tag.startsWith('proxy-')).length, served.length);
  assert.ok(generateClash(cfg, HOST, 'plain').split('\n').filter((l) => l.startsWith('  - {')).length >= served.length);
  // Count above the pool size serves everything, unpadded.
  cfg.subCount = 103;
  assert.equal(servedDescriptors(cfg, HOST).length, all.length);
  // The default sub still LEADS with the fronted-443 block.
  cfg.subCount = 23;
  const first = generateLinks(cfg, HOST, 'plain')[0];
  assert.ok(first.includes('104.16.132.229:443') || first.includes('188.114.99.1'), 'fronted first');
});

test('v1.3: clean-IP ranking reorders fronted entries and the rescue pick', () => {
  const cfg = testCfg(); // clean IPs: 104.16.132.229 (443), 188.114.99.1:8443
  cfg.cleanIPs = ['104.16.132.229', '188.114.99.1', '172.67.190.1'];
  assert.deepEqual(orderedCleanIPEntries(cfg).map((e) => e.address), ['104.16.132.229', '188.114.99.1', '172.67.190.1'], 'curated order without a ranking');
  cfg.cleanIPRanking = [{ address: '172.67.190.1', ms: 90 }, { address: '104.16.132.229', ms: 240 }];
  assert.deepEqual(orderedCleanIPEntries(cfg).map((e) => e.address), ['172.67.190.1', '104.16.132.229', '188.114.99.1'], 'measured fastest first, unmeasured keep curated order after');
  const rescue = generateRescueLinks(cfg, HOST);
  assert.ok(rescue[0].includes('172.67.190.1'), 'rescue leads with the owner-measured fastest IP');
  const links = generateLinks(cfg, HOST, 'plain');
  assert.ok(links[0].includes('172.67.190.1:443'), 'subscription leads with the fastest fronted IP');
});

test('v1.3: sweep settings thread through (ECH name, fingerprint, port filter)', () => {
  const cfg = testCfg();
  cfg.echServerName = 'ech.example.com';
  assert.equal(echConfigList(cfg), 'ech.example.com+udp://1.1.1.1');
  const echLinks = generateLinks(cfg, HOST, 'ech');
  assert.ok(echLinks.some((l) => l.includes('ech.example.com')), 'ECH links carry the custom server name');
  cfg.fingerprint = 'firefox';
  assert.ok(generateLinks(cfg, HOST, 'plain').some((l) => l.includes('fp=firefox')), 'fingerprint setting reaches links');
  assert.deepEqual(filterLadder([443, 8443, 2053], [8443]), [8443]);
  assert.deepEqual(filterLadder([443, 8443], []), [443, 8443], 'empty selection falls back to the full ladder');
  assert.deepEqual(filterLadder([443, 8443], [9999]), [443, 8443], 'a selection emptying the ladder falls back');
  cfg.portsTls = [443];
  const ds = buildDescriptors(cfg, HOST);
  assert.ok(ds.filter((d) => d.tls && d.address === HOST).every((d) => d.port === 443 || d.protocol === 'ss'), 'TLS ladder filtered to 443');
});

import { STRINGS, LANGS, LANG_CODES, validLang, isRtl, t } from '../src/i18n.js';
import { panelPage, loginPage } from '../src/ui.js';

test('i18n: all 9 languages carry every panel string; fa/ar are RTL (A6)', () => {
  assert.deepEqual(LANG_CODES, ['en', 'fa', 'ar', 'ru', 'zh', 'es', 'tr', 'de', 'fr']);
  const keys = Object.keys(STRINGS.en);
  assert.equal(keys.length, 175, 'panel string catalogue is complete (84 base + 88 v1.4.1: M13/M14/M16 err + UI + warp + login + 3 v1.4.2 L3 bind-code)');
  for (const l of LANGS) {
    for (const k of keys) assert.ok(STRINGS[l.code][k], `${l.code} is missing ${k}`);
    assert.equal(isRtl(l.code), l.code === 'fa' || l.code === 'ar');
  }
  assert.equal(validLang('xx'), 'en');
  assert.equal(t('fa', 'subs'), 'اشتراک‌ها');
  assert.equal(t('xx', 'subs'), STRINGS.en.subs, 'unknown language falls back to English');
});

test('ui: panel renders in every language with accordion subs, raw card, clients tab, channel footer (A/A2/A3/A4/A6)', () => {
  for (const l of LANGS) {
    const c = testCfg(); c.lang = l.code; c.version = '1.4.0';
    const html = panelPage(c, HOST);
    assert.ok(html.includes('<details class="acc"'), `${l.code}: variant accordions present`);
    assert.ok(html.includes('RAW'), `${l.code}: raw subscription card present`);
    assert.ok(html.includes('data-pane="clients"'), `${l.code}: clients tab present`);
    assert.ok(html.includes('https://t.me/ILIVIR3'), `${l.code}: channel link present`);
    assert.ok(html.includes('github.com/2dust/v2rayNG'), `${l.code}: client repo links present`);
    assert.ok(html.includes(`data-lang="${l.code}" class="on"`), `${l.code}: switcher marks the active language`);
    const lp = loginPage(c);
    assert.ok(lp.includes(`lang="${l.code}"`), `${l.code}: login page language`);
  }
});

test('v1.4.1 (M12/M13/M14/M15/M16): panel strings live in STRINGS, rescue closed, login has a switcher', () => {
  // M16 err keys: translated in every language, never the raw key name.
  const errKeys = ['errDohBodyTooLarge', 'errMissingDnsParam', 'errDohUpstream', 'errNoMeasurements', 'errUnknownUpdateAction', 'errUnknownBotAction', 'errPasswordTooShort', 'errCurrentPasswordIncorrect', 'errUnknownCredential', 'errUnknownAction', 'errWarpAlreadyConfigured', 'errUnauthorised', 'errNoUpdateToken', 'errDeployTargetUnknown', 'errUpdateManifestFetch', 'errUpdateManifestMalformed', 'errUpdateBundleFetch', 'errUpdateBundleEmpty', 'errUpdateBundleHash', 'errUpdateBundleHttps', 'errUpdateBundleOrigin', 'errUpdateBundleMalformed', 'errBotTokenMissing', 'errTelegramApi', 'errWarpRegistration', 'errCloudflareApi', 'errTooManyAttempts', 'errInvalidLogin'];
  for (const k of errKeys) for (const l of LANGS) assert.notEqual(t(l.code, k), k, `${l.code}: ${k} must be translated`);
  assert.equal(t('fa', 'errWarpAlreadyConfigured'), 'وارپ قبلاً پیکربندی شده است');
  assert.equal(t('fa', 'errPasswordTooShort'), 'رمز جدید باید حداقل ۸ کاراکتر باشد');
  // M15: the unauthenticated login page carries its own ?lang= switcher
  // and uses the (previously dead) loginTitle key as its heading.
  const c = testCfg(); c.lang = 'en'; c.version = '1.4.0';
  const lp = loginPage(c);
  for (const l of LANGS) assert.ok(lp.includes(`href="?lang=${l.code}"`), `login switcher links ?lang=${l.code}`);
  assert.ok(lp.includes('<h2>Login</h2>'), 'login heading uses loginTitle');
  assert.ok(!lp.includes('<h2>Sign in</h2>'), 'signin stays on the button only');
  // M12/M13/M14/M16 + M5 UI: rescue closed, Plain open with translated
  // headings, full plain ladder as chips, translated client notes.
  for (const l of LANGS) {
    const cc = testCfg(); cc.lang = l.code; cc.version = '1.4.0';
    const html = panelPage(cc, HOST);
    assert.ok(!html.includes('<details class="acc accent" open>'), `${l.code}: rescue accordion closed by default (M12)`);
    assert.ok(html.includes('<details class="acc" open>'), `${l.code}: plain accordion stays open`);
    assert.ok(html.includes(`<h3>${STRINGS[l.code].plain}</h3>`), `${l.code}: variant heading translated (M13)`);
    for (const p of PORT_LADDER_PLAIN) assert.ok(html.includes(`data-ports-plain value="${p}"`), `${l.code}: plain chip :${p} (M5)`);
    assert.ok(html.includes(STRINGS[l.code].noteV2rayNGAndroid), `${l.code}: client notes translated (M14)`);
    assert.ok(html.includes(STRINGS[l.code].autoUpdateWeekly), `${l.code}: auto-update label translated (M16)`);
    assert.ok(html.includes(STRINGS[l.code].password), `${l.code}: account card uses the password key`);
  }
  const en = panelPage(testCfg(), HOST);
  assert.ok(en.includes('data-ports-plain value="2095"'), 'plain ladder reaches 2095 in the UI');
  assert.ok(en.includes('force: true') && en.includes('warpRegenConfirm'), 'warp re-register confirms and sends force:true');
  assert.ok(en.includes('sing-box-for-apple/releases'), 'SFM links to the Releases page, not the repo root');
  assert.ok(en.includes('Paste a token (Workers Scripts: Edit · KV Storage: Edit)'), 'update-token placeholder comes from tokenPlaceholder');
});
import { loginRateLimited, recordLoginFailure, recordLoginSuccess, rateLimited, recordFailure, recordSuccess } from '../src/auth.js';
import { splitEndpoint, warpLink } from '../src/warp.js';
import { dohExchange } from '../src/protocols/session.js';
import { handleDoh } from '../src/index.js';
import { PORT_LADDER_PLAIN } from '../src/config.js';

test('v1.4.1 (M5): the full plain port ladder is used, not just 80/8080', () => {
  const cfg = testCfg();
  const ds = buildDescriptors(cfg, HOST);
  for (const p of [80, 8080, 8880, 2052, 2082, 2086, 2095]) {
    assert.ok(ds.some((d) => !d.tls && d.port === p && d.protocol === 'vless'), `plain VLESS :${p} present`);
  }
  assert.deepEqual(filterLadder(PORT_LADDER_PLAIN, null), PORT_LADDER_PLAIN);
});

test('v1.4.1 (M6): Enhanced fp=unsafe reaches sing-box and Clash, not just links/Xray', () => {
  const cfg = testCfg();
  const sb = generateSingbox(cfg, HOST, 'enhanced');
  const tlsOut = sb.outbounds.filter((o) => o.tls && o.tls.utls);
  assert.ok(tlsOut.length > 0);
  for (const o of tlsOut) assert.equal(o.tls.utls.fingerprint, 'unsafe');
  const clash = generateClash(cfg, HOST, 'enhanced');
  assert.match(clash, /client-fingerprint: unsafe/);
  assert.ok(!/client-fingerprint: chrome/.test(clash), 'no plain fingerprint leaks into enhanced Clash');
  const sbPlain = generateSingbox(cfg, HOST, 'plain');
  assert.ok(sbPlain.outbounds.some((o) => o.tls && o.tls.utls && o.tls.utls.fingerprint === 'chrome'));
});

test('v1.4.1 (M7): rotating the JWT secret invalidates pre-change sessions', async () => {
  const token = await signJwt({ sub: 'admin' }, 'old-secret');
  assert.ok(await verifyJwt(token, 'old-secret'));
  assert.equal(await verifyJwt(token, 'new-secret-after-password-change'), null, 'a token signed with the old secret must not verify against the rotated secret');
  const fresh = await signJwt({ sub: 'admin' }, 'new-secret-after-password-change');
  assert.ok(await verifyJwt(fresh, 'new-secret-after-password-change'));
});

test('v1.4.1: malformed password salt never verifies (no NaN->0 fallback)', async () => {
  assert.equal(await verifyPassword('anything', 'zz', '00'), false);
  assert.equal(await verifyPassword('anything', 'abc', '00'), false, 'odd-length hex');
  assert.equal(await verifyPassword('anything', '', '00'), false);
  await assert.rejects(() => hashPassword('x', 'zz'), /invalid password salt/);
});

test('v1.4.1 (M8): login rate limit is KV-backed when a store is passed', async () => {
  const store = new Map();
  const kv = { get: async (k) => (store.has(k) ? store.get(k) : null), put: async (k, v) => { store.set(k, v); }, delete: async (k) => { store.delete(k); } };
  const ip = '203.0.113.50';
  assert.equal(await loginRateLimited(ip, kv), false);
  for (let i = 0; i < 7; i++) { await recordLoginFailure(ip, kv); assert.equal(await loginRateLimited(ip, kv), false); }
  await recordLoginFailure(ip, kv);
  assert.equal(await loginRateLimited(ip, kv), true, '8 failures in a minute blocks');
  await recordLoginSuccess(ip, kv);
  assert.equal(await loginRateLimited(ip, kv), false, 'a success clears the counter');
});

test('v1.4.1 (M8): in-memory fallback clears on success and evicts stale entries', async () => {
  const ip = '203.0.113.51';
  assert.equal(await loginRateLimited(ip), false);
  for (let i = 0; i < 8; i++) await recordLoginFailure(ip);
  assert.equal(await loginRateLimited(ip), true);
  await recordLoginSuccess(ip);
  assert.equal(await loginRateLimited(ip), false);
  // Stale-window eviction: 8 failures, then the clock jumps past the window.
  const ip2 = '203.0.113.52';
  for (let i = 0; i < 8; i++) await recordLoginFailure(ip2);
  assert.equal(await loginRateLimited(ip2), true);
  const realNow = Date.now;
  try {
    Date.now = () => realNow() + 61_000;
    assert.equal(await loginRateLimited(ip2), false, 'entries older than the window are evicted, not kept forever');
  } finally { Date.now = realNow; }
});

// ---- v1.4.2 regressions (panel core: H1, H2, L1, L2) ----

// A KV fake with list() — the real Cloudflare KV / Miniflare shape.
// delayMs simulates the async KV round-trip that let the old
// read-modify-write counter collapse under a parallel burst.
function makeListKv(delayMs = 0) {
  const store = new Map();
  const sleep = () => (delayMs ? new Promise((r) => setTimeout(r, delayMs)) : Promise.resolve());
  return {
    store,
    get: async (k) => { await sleep(); return store.has(k) ? store.get(k) : null; },
    put: async (k, v) => { await sleep(); store.set(k, v); },
    delete: async (k) => { await sleep(); store.delete(k); },
    list: async ({ prefix }) => { await sleep(); return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
  };
}

test('v1.4.2 (H2): parallel burst of 20 login failures is counted, not collapsed', async () => {
  const kv = makeListKv(5);
  const ip = '203.0.113.60';
  assert.equal(await loginRateLimited(ip, kv), false);
  // 20 failures fired concurrently — with the old single-counter
  // read-modify-write they collapsed to ~1 and the limit never fired.
  await Promise.all(Array.from({ length: 20 }, () => recordLoginFailure(ip, kv)));
  assert.equal(await loginRateLimited(ip, kv), true, '20 concurrent failures must trip the 8/min limit');
  const listed = await kv.list({ prefix: 'ratelimit:login:' });
  assert.equal(listed.keys.length, 20, 'one KV key per failed attempt');
  assert.ok(listed.keys.every((k) => k.name.startsWith('ratelimit:login:')), 'attempt keys live under the login scope');
  await recordLoginSuccess(ip, kv);
  assert.equal(await loginRateLimited(ip, kv), false, 'a success clears every attempt key');
  assert.equal((await kv.list({ prefix: 'ratelimit:login:' })).keys.length, 0);
});

test('v1.4.2 (H2): per-attempt counting is sequential-identical (8th failure blocks, 7 do not)', async () => {
  const kv = makeListKv();
  const ip = '203.0.113.61';
  for (let i = 0; i < 7; i++) { await recordLoginFailure(ip, kv); assert.equal(await loginRateLimited(ip, kv), false); }
  await recordLoginFailure(ip, kv);
  assert.equal(await loginRateLimited(ip, kv), true);
  // A different IP is unaffected, and a different scope is unaffected.
  assert.equal(await loginRateLimited('203.0.113.62', kv), false);
  assert.equal(await rateLimited('password', 'sess-x', kv), false);
});

test('v1.4.2 (H1): saveConfig refuses to write a rotated jwtSecret back from a stale isolate', async () => {
  const kv = makeListKv();
  const env = { BVE_STORE: kv };
  const seed = defaultConfig();
  seed.securePath = 'sp-h1'; seed.jwtSecret = 'kv-secret';
  kv.store.set(KV_KEY, JSON.stringify(seed));
  invalidateConfigCache();
  try {
    // Stale isolate: authenticated against the old secret, but KV has
    // since rotated — the save must abort and KV must be untouched.
    const stale = { ...seed, jwtSecret: 'old-secret' };
    await assert.rejects(() => saveConfig(env, stale, { expectedJwtSecret: 'old-secret' }), /stale config/);
    assert.equal(JSON.parse(kv.store.get(KV_KEY)).jwtSecret, 'kv-secret', 'aborted save must not touch KV');
    // Password-change path: authenticated against the old secret, KV
    // still holds it, and the new secret is what gets written.
    const rotated = { ...seed, jwtSecret: 'brand-new-secret' };
    await saveConfig(env, rotated, { expectedJwtSecret: 'kv-secret' });
    assert.equal(JSON.parse(kv.store.get(KV_KEY)).jwtSecret, 'brand-new-secret');
    // Callers without the guard (no JWT auth involved) keep the old
    // unguarded behaviour.
    const plain = { ...seed, jwtSecret: 'unguarded-write' };
    await saveConfig(env, plain);
    assert.equal(JSON.parse(kv.store.get(KV_KEY)).jwtSecret, 'unguarded-write');
  } finally { invalidateConfigCache(); }
});

function legacyJwt(secret) {
  // A pre-1.4.2 token: valid HS256 signature, but no jti claim.
  const b64u = (s) => Buffer.from(s).toString('base64url');
  const header = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ sub: 'admin', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 }));
  const data = `${header}.${body}`;
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`;
}

test('v1.4.2 (L1): tokens carry a jti; logout revokes exactly that session', async () => {
  const kv = makeListKv();
  const puts = [];
  const kvSpy = { ...kv, put: async (k, v, opts) => { puts.push({ k, opts }); return kv.put(k, v, opts); } };
  const token = await signJwt({ sub: 'admin' }, 'secret', 3600);
  const payload = await verifyJwt(token, 'secret');
  assert.ok(payload.jti, 'signed tokens carry a jti');
  assert.equal((await verifyJwt(token, 'secret', kv)).jti, payload.jti);
  assert.equal(await revokeToken(token, 'secret', kvSpy), true);
  assert.equal(puts.length, 1, 'one denylist entry');
  assert.ok(puts[0].k.startsWith('revoked:'), 'denylist key prefix');
  assert.ok(puts[0].opts.expirationTtl > 0 && puts[0].opts.expirationTtl <= 3600, 'denylist TTL is the remaining token lifetime');
  assert.equal(await verifyJwt(token, 'secret', kv), null, 'a revoked token no longer verifies against the denylist');
  assert.ok(await verifyJwt(token, 'secret'), 'without a KV store there is no denylist to check');
  const other = await signJwt({ sub: 'admin' }, 'secret', 3600);
  assert.ok(await verifyJwt(other, 'secret', kv), 'revoking one session does not kill another session');
  assert.equal(await revokeToken(token, 'secret', kv), false, 'an already-revoked token cannot be revoked twice');
  // Back-compat: a pre-1.4.2 token without a jti still verifies, and
  // there is nothing to revoke for it (it expires within 24 h and a
  // password change still kills it via the secret rotation).
  assert.ok(await verifyJwt(legacyJwt('secret'), 'secret', kv));
  assert.equal(await revokeToken(legacyJwt('secret'), 'secret', kv), false);
  // A forged token cannot revoke someone else's jti.
  assert.equal(await revokeToken(token.slice(0, -2) + 'xx', 'secret', kv), false);
});

test('v1.4.2 (L2): password-change attempts are rate-limited per session', async () => {
  const kv = makeListKv(5);
  const sess = 'sess-abc';
  assert.equal(await rateLimited('password', sess, kv), false);
  // Parallel burst, like H2: 8 concurrent wrong guesses must all be
  // recorded, so the 9th check trips the cap.
  await Promise.all(Array.from({ length: 8 }, () => recordFailure('password', sess, kv)));
  assert.equal(await rateLimited('password', sess, kv), true, '8 password guesses in a minute block the session');
  assert.equal(await rateLimited('password', 'sess-other', kv), false, 'another session is unaffected');
  assert.equal(await rateLimited('login', sess, kv), false, 'the login scope is a separate counter');
  await recordSuccess('password', sess, kv);
  assert.equal(await rateLimited('password', sess, kv), false, 'a success clears the session attempts');
});

test('v1.4.1 (M11): IPv6 clean IPs are bracketed in links and quoted in Clash', () => {
  const cfg = testCfg();
  cfg.cleanIPs = ['2001:db8::1', '[2606:4700:4700::1111]:8443#v6'];
  cfg.subCount = 103; // the :8443 entry sorts after the ladder, past the default 23-cut
  const links = generateLinks(cfg, HOST, 'plain');
  const v6links = links.filter((l) => l.includes('2001:db8'));
  assert.ok(v6links.length > 0);
  for (const l of v6links) assert.match(l, /@\[2001:db8::1\]:443\?/, l);
  assert.ok(!links.some((l) => l.includes('@2001:db8')), 'no unbracketed IPv6 host in any link');
  const clash = generateClash(cfg, HOST, 'plain');
  assert.match(clash, /server: '2001:db8::1'/);
  assert.match(clash, /server: '2606:4700:4700::1111'/);
});

test('v1.4.1 (M11): warp endpoints split on the last colon; IPv6 bracketed', () => {
  assert.deepEqual(splitEndpoint('engage.cloudflareclient.com:2408'), { host: 'engage.cloudflareclient.com', port: 2408 });
  assert.deepEqual(splitEndpoint('[2001:db8::1]:2408'), { host: '2001:db8::1', port: 2408 });
  assert.deepEqual(splitEndpoint('2001:db8::1'), { host: '2001:db8::1', port: null });
  assert.deepEqual(splitEndpoint('example.com'), { host: 'example.com', port: null });
  const warp = { privateKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', publicKey: 'x', peerPublicKey: 'peerkey=', addressV4: '172.16.0.2', addressV6: '', reserved: [0, 0, 0], endpoint: '[2001:db8::1]:2408' };
  const link = warpLink(warp, 'Warp');
  assert.match(link, /@\[2001:db8::1\]:2408\?/);
  assert.ok(!link.includes('@2001:db8::1:'), 'IPv6 host must be bracketed in the warp link');
});

test('v1.4.1: an invalid subCount falls back to the default 23, not the full pool', () => {
  const cfg = testCfg();
  assert.ok(buildDescriptors(cfg, HOST).length > 23, 'pool is bigger than the default cut');
  for (const bad of [24, 3, 113, 'abc', undefined, null]) {
    cfg.subCount = bad;
    assert.equal(servedDescriptors(cfg, HOST).length, 23, `subCount=${bad}`);
  }
  cfg.subCount = 13;
  assert.equal(servedDescriptors(cfg, HOST).length, 13);
});

test('v1.4.1: SS userinfo is base64url (no / or =)', () => {
  const cfg = testCfg();
  cfg.ssPassword = '????????????????';
  cfg.subCount = 103; // SS descriptors sit past the default 23-cut
  const links = generateLinks(cfg, HOST, 'plain').filter((l) => l.startsWith('ss://'));
  assert.ok(links.length > 0);
  for (const l of links) {
    const userinfo = l.slice('ss://'.length).split('@')[0];
    assert.match(userinfo, /^[A-Za-z0-9_-]+$/, userinfo);
  }
});

test('v1.4.1: Warp counts align — 2 links and 2 outbounds in every format', () => {
  const cfg = testCfg();
  cfg.warp = { privateKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', publicKey: 'x', peerPublicKey: 'peerkey=', accountId: 'a', addressV4: '172.16.0.2', addressV6: 'fd01::2', reserved: [0, 0, 0], endpoint: 'engage.cloudflareclient.com:2408' };
  const links = generateLinks(cfg, HOST, 'plain');
  assert.equal(links.filter((l) => l.startsWith('wireguard://')).length, 2);
  const xray = generateXray(cfg, HOST, 'plain');
  assert.deepEqual(xray.outbounds.filter((o) => o.protocol === 'wireguard').map((o) => o.tag), ['warp', 'warp-pro']);
  const sb = generateSingbox(cfg, HOST, 'plain');
  assert.deepEqual(sb.outbounds.filter((o) => o.type === 'wireguard').map((o) => o.tag), ['warp', 'warp-pro']);
  assert.ok(sb.outbounds.find((o) => o.type === 'selector').outbounds.includes('warp-pro'));
  const clash = generateClash(cfg, HOST, 'plain');
  assert.match(clash, /name: 'Warp'/);
  assert.match(clash, /name: 'Warp Pro'/);
});

test('Trojan session: wrong password is dropped (constant-time compare)', async () => {
  const cfg = testCfg();
  const buffer = new StreamBuffer();
  const hostBytes = enc.encode('example.org');
  const frame = concatBytes(enc.encode(sha224Hex('wrong-password')), new Uint8Array([0x0d, 0x0a, 1, 3, hostBytes.length]), hostBytes, new Uint8Array([0x01, 0xbb, 0x0d, 0x0a]), enc.encode('ping'));
  buffer.push(frame); buffer.close();
  let dialed = false;
  await handleProxySession({ buffer, send: async () => {}, cfg, protocol: 'trojan', deps: { dial: async () => { dialed = true; throw new Error('no'); } } });
  assert.equal(dialed, false);
});

test('v1.4.1: ProxyIP rescue parses bracketed and bare IPv6 (net.js)', async () => {
  const dial = async (h, p) => {
    if (h === 'example.com') throw new Error('blocked');
    return [h, p];
  };
  assert.deepEqual(await dialOutbound('example.com', 443, { proxyIP: '[2001:db8::1]:2408', nat64: false }, { dial }), ['2001:db8::1', 2408]);
  assert.deepEqual(await dialOutbound('example.com', 443, { proxyIP: '2001:db8::2', nat64: false }, { dial }), ['2001:db8::2', 443]);
  assert.deepEqual(await dialOutbound('example.com', 443, { proxyIP: '198.51.100.7:8443', nat64: false }, { dial }), ['198.51.100.7', 8443]);
});

test('v1.4.1: UDP relay DoH uses the configured upstream, not hardcoded cloudflare-dns.com', async () => {
  let gotUrl = null;
  const fetchFn = async (url) => { gotUrl = url; return { ok: true, arrayBuffer: async () => new Uint8Array([9, 9]).buffer }; };
  const out = await dohExchange(new Uint8Array([1, 2, 3]), fetchFn, 'https://dns.example.com/dns-query');
  assert.equal(gotUrl, 'https://dns.example.com/dns-query');
  assert.deepEqual([...out], [9, 9]);
  await dohExchange(new Uint8Array([1]), fetchFn);
  assert.equal(gotUrl, 'https://cloudflare-dns.com/dns-query');
});

test('v1.4.1: DoH route caps bodies, forces content-type, turns upstream failures into 502', async () => {
  const origFetch = globalThis.fetch;
  try {
    // Happy path: the upstream content-type is NOT copied verbatim.
    globalThis.fetch = async () => new Response(new Uint8Array([0, 1]), { status: 200, headers: { 'content-type': 'text/html' } });
    let req = new Request('http://localhost/sp/dns-query', { method: 'POST', body: new Uint8Array([1, 2, 3]) });
    let res = await handleDoh(req, { dohUpstream: 'https://dns.example.com/dns-query', lang: 'en' });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/dns-message');
    // Oversized POST body -> 413.
    req = new Request('http://localhost/sp/dns-query', { method: 'POST', body: new Uint8Array(70000) });
    res = await handleDoh(req, { dohUpstream: 'https://dns.example.com/dns-query', lang: 'en' });
    assert.equal(res.status, 413);
    // Upstream throwing -> 502, not an uncaught Worker 500.
    globalThis.fetch = async () => { throw new Error('upstream down'); };
    req = new Request('http://localhost/sp/dns-query', { method: 'POST', body: new Uint8Array([1]) });
    res = await handleDoh(req, { dohUpstream: 'https://dns.example.com/dns-query', lang: 'en' });
    assert.equal(res.status, 502);
  } finally { globalThis.fetch = origFetch; }
});
