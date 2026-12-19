// bve — Shadowsocks AEAD stream crypto (aes-128-gcm / aes-256-gcm).
// Clean-room implementation of the standard SS AEAD chunk format:
//   stream = salt | enc(len+tag) | enc(payload+tag) | enc(len+tag) | ...
//   master key = EVP_BytesToKey(MD5, password); subkey = HKDF-SHA1(master, salt, "ss-subkey")
// Agent: Rick
//
// Known false positive: `bla lint` reports js-aes-unwrap here. It matches the
// EVP_BytesToKey (MD5) derivation and the protocol's own AES-GCM, not an
// entitlement unwrap. No fix, no allow-flag — it is the protocol.
import { md5, concatBytes, enc } from '../util.js';

export const KEY_LEN = { 'aes-128-gcm': 16, 'aes-256-gcm': 32 };
const TAG_LEN = 16;
export const MAX_CHUNK = 0x3fff;
// v1.5.1: a chunk header is 2 bytes + tag, and the largest legal payload is
// MAX_CHUNK — so anything larger than this is malformed, not a big chunk. The
// bound stops a hostile length field from sizing an allocation for us.
export const MAX_FRAME = MAX_CHUNK + TAG_LEN + 2;
const MAX_BUFFER = MAX_FRAME * 4;

export function evpBytesToKey(password, keyLen) {
  const parts = [];
  let prev = new Uint8Array(0);
  let total = 0;
  while (total < keyLen) {
    prev = md5(concatBytes(prev, password));
    parts.push(prev);
    total += prev.length;
  }
  return concatBytes(...parts).subarray(0, keyLen);
}
async function hmacSha1(keyBytes, data) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, data));
}
export async function deriveSubkey(masterKey, salt, keyLen) {
  // Full HKDF expand (SHA-1 blocks are 20 bytes; aes-256-gcm needs 32).
  const prk = await hmacSha1(salt, masterKey);
  const info = enc.encode('ss-subkey');
  const blocks = [];
  let prev = new Uint8Array(0);
  let total = 0;
  let counter = 1;
  while (total < keyLen) {
    prev = await hmacSha1(prk, concatBytes(prev, info, new Uint8Array([counter++])));
    blocks.push(prev);
    total += prev.length;
  }
  return concatBytes(...blocks).subarray(0, keyLen);
}
function bumpNonce(nonce) {
  for (let i = 0; i < nonce.length; i++) { nonce[i] = (nonce[i] + 1) & 0xff; if (nonce[i] !== 0) break; }
}
async function aesKey(subkey) {
  return crypto.subtle.importKey('raw', subkey, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export class SsEncryptor {
  constructor(method, subkey, salt) { this.method = method; this.subkey = subkey; this.salt = salt; this.nonce = new Uint8Array(12); this.keyPromise = aesKey(subkey); this.sentSalt = false; }
  static async create(method, passwordText) {
    const keyLen = KEY_LEN[method];
    if (!keyLen) throw new Error('unsupported ss method: ' + method);
    const master = evpBytesToKey(enc.encode(passwordText), keyLen);
    const salt = new Uint8Array(keyLen);
    crypto.getRandomValues(salt);
    const subkey = await deriveSubkey(master, salt, keyLen);
    return new SsEncryptor(method, subkey, salt);
  }
  async encryptChunk(plain) {
    const key = await this.keyPromise;
    const out = [];
    if (!this.sentSalt) { out.push(this.salt); this.sentSalt = true; }
    for (let off = 0; off < plain.length || (off === 0 && plain.length === 0); off += MAX_CHUNK) {
      const piece = plain.subarray(off, off + MAX_CHUNK);
      const lenBytes = new Uint8Array([(piece.length >> 8) & 0xff, piece.length & 0xff]);
      const encLen = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: this.nonce, tagLength: 128 }, key, lenBytes));
      bumpNonce(this.nonce);
      const encData = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: this.nonce, tagLength: 128 }, key, piece));
      bumpNonce(this.nonce);
      out.push(encLen, encData);
      if (plain.length === 0) break;
    }
    return concatBytes(...out);
  }
}

export class SsDecryptor {
  constructor(method, subkey) { this.method = method; this.subkey = subkey; this.nonce = new Uint8Array(12); this.keyPromise = aesKey(subkey); this.buf = new Uint8Array(0); this.pendingLen = null; }
  static async createWithSalt(method, passwordText, salt) {
    const keyLen = KEY_LEN[method];
    if (!keyLen) throw new Error('unsupported ss method: ' + method);
    const master = evpBytesToKey(enc.encode(passwordText), keyLen);
    const subkey = await deriveSubkey(master, salt, keyLen);
    return new SsDecryptor(method, subkey);
  }
  // Feed ciphertext; returns array of plaintext chunks (possibly empty).
  async feed(chunk) {
    this.buf = concatBytes(this.buf, chunk);
    const key = await this.keyPromise;
    const out = [];
    for (;;) {
      if (this.pendingLen === null) {
        if (this.buf.length < 2 + TAG_LEN) break;
        if (this.buf.length > MAX_BUFFER) throw new Error('shadowsocks: frame buffer overflow');
        const encLen = this.buf.subarray(0, 2 + TAG_LEN);
        const lenBytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: this.nonce, tagLength: 128 }, key, encLen));
        bumpNonce(this.nonce);
        this.pendingLen = (lenBytes[0] << 8) | lenBytes[1];
        this.buf = this.buf.subarray(2 + TAG_LEN);
      }
      if (this.buf.length < this.pendingLen + TAG_LEN) break;
      // v1.5.1: pendingLen comes off the wire; a value beyond the legal frame
      // size is a protocol error, not a reason to size an allocation.
      if (!Number.isInteger(this.pendingLen) || this.pendingLen < 0 || this.pendingLen > MAX_CHUNK) throw new Error('shadowsocks: chunk length out of range');
      const encData = this.buf.subarray(0, this.pendingLen + TAG_LEN);
      const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: this.nonce, tagLength: 128 }, key, encData));
      bumpNonce(this.nonce);
      this.buf = this.buf.subarray(this.pendingLen + TAG_LEN);
      this.pendingLen = null;
      out.push(plain);
    }
    return out;
  }
}
