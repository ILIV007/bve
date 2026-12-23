// bve — protocol session core shared by all transports (WS / XHTTP / gRPC).
// A transport supplies: a StreamBuffer of inbound bytes + a send() callback.
// This module parses the protocol header (VLESS / Trojan / Shadowsocks),
// dials the target (with rescue fallbacks) and pumps bytes both ways.
// Agent: Rick
import { concatBytes, dec, bytesEqual, parseUuid, formatAddress, sha224Hex, enc } from '../util.js';
import { dialOutbound } from '../net.js';
import { SsEncryptor, SsDecryptor, KEY_LEN } from './ss.js';

export class StreamBuffer {
  constructor() { this.chunks = []; this.total = 0; this.closed = false; this.waiters = []; }
  push(data) {
    if (this.closed || !data || data.length === 0) return;
    const chunk = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.chunks.push(chunk); this.total += chunk.length; this._wake();
  }
  close() { this.closed = true; this._wake(); }
  _wake() { const w = this.waiters; this.waiters = []; for (const r of w) r(); }
  async _wait() { if (this.total > 0 || this.closed) return; await new Promise((r) => this.waiters.push(r)); }
  _consume(n) {
    const out = new Uint8Array(n);
    let off = 0;
    while (off < n) {
      const head = this.chunks[0];
      const take = Math.min(head.length, n - off);
      out.set(head.subarray(0, take), off);
      off += take;
      this.total -= take;
      if (take === head.length) this.chunks.shift(); else this.chunks[0] = head.subarray(take);
    }
    return out;
  }
  async readExact(n) {
    while (this.total < n) { if (this.closed) return null; await this._wait(); }
    return this._consume(n);
  }
  async readSome(max = 65536) {
    while (this.total === 0) { if (this.closed) return null; await this._wait(); }
    return this._consume(Math.min(this.total, max));
  }
}

// Address reader shared by VLESS/Trojan/SS. style: 'vless' (atyp 2=domain) or 'std' (atyp 3=domain)
async function readAddress(buffer, style) {
  const atypBytes = await buffer.readExact(1);
  if (!atypBytes) return null;
  let atyp = atypBytes[0];
  let type; // 1 v4, 3 domain, 4 v6
  if (style === 'vless') { type = atyp === 1 ? 1 : atyp === 2 ? 3 : atyp === 3 ? 4 : 0; }
  else { type = atyp; }
  if (type === 1) { const b = await buffer.readExact(4); return b && formatAddress(1, b); }
  if (type === 4) { const b = await buffer.readExact(16); return b && formatAddress(4, b); }
  if (type === 3) {
    const lenB = await buffer.readExact(1);
    if (!lenB) return null;
    const b = await buffer.readExact(lenB[0]);
    return b && dec.decode(b);
  }
  return null;
}
async function readPort(buffer) {
  const b = await buffer.readExact(2);
  return b ? (b[0] << 8) | b[1] : null;
}

async function dohExchange(payload, fetchFn, upstream) {
  // v1.4.1: the upstream comes from the panel setting (cfg.dohUpstream),
  // threaded through from handleProxySession — it used to be hardcoded
  // to cloudflare-dns.com here while the panel route honoured the setting.
  const url = upstream || 'https://cloudflare-dns.com/dns-query';
  const res = await fetchFn(url, {
    method: 'POST',
    headers: { 'content-type': 'application/dns-message', accept: 'application/dns-message' },
    body: payload,
  });
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}
export { dohExchange };

// v1.5.2: per-connection byte budget. One TCP connection through a normal
// browser rarely carries 4 GiB; an unlimited pump is what makes a free
// account look like a public proxy. The budget counts BOTH directions and
// is shared by the two pumps of a session. cfg.sessionCapBytes overrides
// it (0 disables) — see config.js. Exceeding it simply ends the session;
// the client reconnects, which is exactly how a latency-bound app behaves.
const SESSION_BYTES_DEFAULT = 4 * 1024 * 1024 * 1024;
function makeMeter(cfg) {
  const cap = cfg && Number(cfg.sessionCapBytes);
  return { limit: cap > 0 ? cap : SESSION_BYTES_DEFAULT, used: 0, exceeded: false };
}
function meterHit(meter, n) {
  if (!meter) return;
  meter.used += n;
  if (meter.used > meter.limit) meter.exceeded = true;
}

// Pump socket -> client. firstPrefix (VLESS response header) goes out once.
async function pumpSocketToClient(socket, send, firstPrefix, meter) {
  const reader = socket.readable.getReader();
  let prefix = firstPrefix;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.length === 0) continue;
      meterHit(meter, value.length || 0);
      if (meter && meter.exceeded) return; // budget spent: end the session
      const chunk = prefix ? concatBytes(prefix, value) : value;
      prefix = null;
      await send(chunk);
    }
  } catch { /* peer closed */ }
  if (prefix) { try { await send(prefix); } catch { /* ignore */ } }
}
async function pumpBufferToSocket(buffer, writer, initial, meter) {
  try {
    if (initial && initial.length) await writer.write(initial);
    for (;;) {
      const data = await buffer.readSome();
      if (data === null) break;
      meterHit(meter, data.length || 0);
      if (meter && meter.exceeded) return; // budget spent: end the session
      await writer.write(data);
    }
  } catch { /* peer closed */ }
  try { await writer.close(); } catch { /* ignore */ }
}

async function handleUdp(buffer, send, firstPrefix, style, deps, cfg) {
  // DNS relay over DoH. VLESS framing: [len:2][payload]. Trojan framing:
  // [addr][port][len:2][CRLF][payload] per datagram.
  const fetchFn = deps.fetch || fetch;
  const upstream = cfg && cfg.dohUpstream;
  let prefix = firstPrefix;
  const emit = async (payload) => {
    const framed = style === 'vless'
      ? concatBytes(new Uint8Array([(payload.length >> 8) & 0xff, payload.length & 0xff]), payload)
      : payload;
    const out = prefix ? concatBytes(prefix, framed) : framed;
    prefix = null;
    await send(out);
  };
  for (;;) {
    let payload;
    if (style === 'vless') {
      const lenB = await buffer.readExact(2);
      if (!lenB) break;
      const len = (lenB[0] << 8) | lenB[1];
      payload = await buffer.readExact(len);
      if (!payload) break;
    } else {
      const host = await readAddress(buffer, 'std');
      if (!host) break;
      const port = await readPort(buffer);
      const lenB = await buffer.readExact(2);
      if (port === null || !lenB) break;
      const crlf = await buffer.readExact(2);
      if (!crlf) break;
      const len = (lenB[0] << 8) | lenB[1];
      const data = await buffer.readExact(len);
      if (!data) break;
      payload = data;
      // Answer with a trojan UDP header pointing back at the DNS resolver.
      const resp = await dohExchange(payload, fetchFn, upstream);
      if (resp) {
        // Trojan UDP header: command 3, IPv4 1.1.1.1, port 53, length, CRLF.
        const head = concatBytes(new Uint8Array([1]), new Uint8Array([1, 1, 1, 1]), new Uint8Array([0, 53, (resp.length >> 8) & 0xff, resp.length & 0xff, 0x0d, 0x0a]));
        await emit(concatBytes(head, resp));
      }
      continue;
    }
    const resp = await dohExchange(payload, fetchFn, upstream);
    if (resp) await emit(resp);
  }
}

// Main entry. protocol: 'vless' | 'trojan' | 'ss'
// opts: { buffer, send, cfg, deps: {dial, fetch}, teardown }
// teardown: 'immediate' (WS — client gone = target gone) or 'grace'
// (XHTTP/gRPC — uplink EOF must not truncate the downlink; the socket is
// closed after a grace period if the target has not finished by then).
export async function handleProxySession({ buffer, send, cfg, deps = {}, protocol, teardown = 'immediate' }) {
  const dial = deps.dial ? (h, p) => deps.dial(h, p) : null;
  const dialFn = (h, p) => dialOutbound(h, p, cfg, { dial: dial || undefined, fetch: deps.fetch });

  if (protocol === 'ss') return handleSsSession({ buffer, send, cfg, dialFn, teardown });

  let firstPrefix = null;
  let command = 1;
  let host, port;

  if (protocol === 'vless') {
    const head = await buffer.readExact(1 + 16 + 1);
    if (!head) return;
    const version = head[0];
    const uuid = head.subarray(1, 17);
    const expected = parseUuid(cfg.uuid);
    if (!expected || !bytesEqual(uuid, expected)) return;
    const addonLen = head[17];
    if (addonLen > 0 && !(await buffer.readExact(addonLen))) return;
    const cmdB = await buffer.readExact(1);
    if (!cmdB) return;
    command = cmdB[0];
    port = await readPort(buffer);
    host = await readAddress(buffer, 'vless');
    if (!host || port === null) return;
    firstPrefix = new Uint8Array([version, 0]);
    if (command === 2) return handleUdp(buffer, send, firstPrefix, 'vless', deps, cfg);
    if (command !== 1) return;
  } else if (protocol === 'trojan') {
    const hashB = await buffer.readExact(56);
    if (!hashB) return;
    // v1.4.1: constant-time compare against the expected SHA-224 hex
    // (VLESS already used bytesEqual; Trojan compared strings with !==).
    // hashB is the raw 56 bytes off the wire; the expected hex is ASCII.
    if (!bytesEqual(hashB, enc.encode(sha224Hex(cfg.trojanPassword)))) return;
    const crlf = await buffer.readExact(2);
    if (!crlf) return;
    const cmdB = await buffer.readExact(1);
    if (!cmdB) return;
    command = cmdB[0];
    host = await readAddress(buffer, 'std');
    port = await readPort(buffer);
    const tail = await buffer.readExact(2);
    if (!host || port === null || !tail) return;
    if (command === 2) return handleUdp(buffer, send, null, 'trojan', deps, cfg);
    if (command !== 1) return;
  } else {
    return;
  }

  const socket = await dialFn(host, port);
  const writer = socket.writable.getWriter();
  await runPumps({ buffer, socket, writer, send, firstPrefix, teardown, meter: makeMeter(cfg) });
}

// Shared pump pair with transport-aware teardown.
async function runPumps({ buffer, socket, writer, send, firstPrefix, teardown, meter }) {
  let timer = null;
  const closeSocket = async () => { try { await socket.close(); } catch { /* ignore */ } };
  const up = pumpBufferToSocket(buffer, writer, undefined, meter).then(async () => {
    if (teardown === 'grace') {
      timer = setTimeout(closeSocket, 10_000);
      if (timer && typeof timer === 'object' && 'unref' in timer) timer.unref();
    } else {
      await closeSocket();
    }
  });
  const down = pumpSocketToClient(socket, send, firstPrefix, meter).then(() => {
    if (timer) clearTimeout(timer);
    buffer.close();
  });
  await Promise.all([up, down]);
}

async function handleSsSession({ buffer, send, cfg, dialFn, teardown = 'immediate' }) {
  const method = cfg.ssMethod || 'aes-256-gcm';
  const keyLen = KEY_LEN[method];
  if (!keyLen) return;
  const salt = await buffer.readExact(keyLen);
  if (!salt) return;
  const decryptor = await SsDecryptor.createWithSalt(method, cfg.ssPassword, salt);
  const encryptor = await SsEncryptor.create(method, cfg.ssPassword);

  // Decrypted plaintext is itself a stream: feed it into a second buffer.
  const plain = new StreamBuffer();
  const feedTask = (async () => {
    for (;;) {
      const chunk = await buffer.readSome();
      if (chunk === null) break;
      try {
        const parts = await decryptor.feed(chunk);
        for (const p of parts) plain.push(p);
      } catch { plain.close(); return; }
    }
    plain.close();
  })();

  const host = await readAddress(plain, 'std');
  const port = await readPort(plain);
  if (!host || port === null) { buffer.close(); await feedTask.catch(() => {}); return; }

  const socket = await dialFn(host, port);
  const writer = socket.writable.getWriter();
  const sendEncrypted = async (chunk) => { await send(await encryptor.encryptChunk(chunk)); };
  const pumps = runPumps({ buffer: plain, socket, writer, send: sendEncrypted, firstPrefix: null, teardown, meter: makeMeter(cfg) })
    .then(() => buffer.close());
  await Promise.all([pumps, feedTask]);
}
