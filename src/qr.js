// bve — compact QR encoder (byte mode, EC level M, versions 1–10) with an
// SVG renderer. Clean-room implementation from the QR specification
// (ISO/IEC 18004): GF(256) Reed–Solomon, block interleaving, mask
// evaluation by the standard penalty rules. No dependencies — used for
// the panel's per-subscription QR codes. Correctness is covered by a
// decode roundtrip check (tests/qr-verify.mjs, jsQR — dev-only, not
// shipped) plus structural unit tests.
// Agent: Rick

// ---- GF(256), primitive polynomial 0x11d ----
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}
const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

// ---- EC block table, level M: [ecCodewordsPerBlock, [[blocks, dataCodewordsPerBlock], ...]] ----
const BLOCKS_M = [
  null,
  [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]],
  [24, [[2, 43]]], [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]],
  [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]],
];
const ALIGN_CENTERS = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const REMAINDER_BITS = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];
const totalDataCodewords = (v) => BLOCKS_M[v][1].reduce((s, [n, d]) => s + n * d, 0);

// Reed–Solomon generator polynomial (descending coefficients, leading 1).
function rsGenerator(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i++) {
    const a = EXP[i];
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], a);
    }
    poly = next;
  }
  return poly;
}
function rsRemainder(data, gen) {
  const res = new Array(gen.length - 1).fill(0);
  for (const b of data) {
    const factor = b ^ res.shift();
    res.push(0);
    for (let i = 0; i < res.length; i++) res[i] ^= gfMul(gen[i + 1], factor);
  }
  return res;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x, y) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// Encode text → { version, size, modules: Uint8Array (1 = dark) }
export function qrMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  let version = 0;
  for (let v = 1; v <= 10; v++) {
    const capBits = totalDataCodewords(v) * 8;
    const lenBits = v <= 9 ? 8 : 16;
    if (4 + lenBits + bytes.length * 8 <= capBits) { version = v; break; }
  }
  if (!version) throw new Error('qr: input too long (max 213 bytes at V10-M)');

  // ---- data bitstream ----
  const bits = [];
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(0b0100, 4); // byte mode
  push(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  const capBits = totalDataCodewords(version) * 8;
  push(0, Math.min(4, capBits - bits.length)); // terminator
  while (bits.length % 8) bits.push(0);
  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) dataBytes.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; dataBytes.length < totalDataCodewords(version); pad ^= 0xec ^ 0x11) dataBytes.push(pad);

  // ---- blocks, EC, interleave ----
  const [ecLen, groups] = BLOCKS_M[version];
  const gen = rsGenerator(ecLen);
  const blocks = [];
  let off = 0;
  for (const [count, per] of groups) for (let k = 0; k < count; k++) {
    const data = dataBytes.slice(off, off + per); off += per;
    blocks.push({ data, ec: rsRemainder(data, gen) });
  }
  const codewords = [];
  const maxData = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.data.length) codewords.push(b.data[i]);
  for (let i = 0; i < ecLen; i++) for (const b of blocks) codewords.push(b.ec[i]);
  const allBits = [];
  for (const b of codewords) for (let i = 7; i >= 0; i--) allBits.push((b >>> i) & 1);
  for (let i = 0; i < REMAINDER_BITS[version]; i++) allBits.push(0);

  // ---- function patterns on a base matrix; data cells tracked separately ----
  const size = version * 4 + 17;
  const base = new Int8Array(size * size).fill(-1);
  const idx = (x, y) => y * size + x;
  const set = (x, y, v) => { if (x >= 0 && x < size && y >= 0 && y < size) base[idx(x, y)] = v; };
  for (let i = 0; i < size; i++) { set(i, 6, i % 2 === 0 ? 1 : 0); set(6, i, i % 2 === 0 ? 1 : 0); }
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      set(cx + dx, cy + dy, d !== 2 && d !== 4 ? 1 : 0);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const centers = ALIGN_CENTERS[version];
  const first = centers[0], lastC = centers[centers.length - 1];
  for (const cy of centers) for (const cx of centers) {
    // Skip the three corner pairs that overlap the finder patterns.
    if ((cx === first && cy === first) || (cx === lastC && cy === first) || (cx === first && cy === lastC)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0);
    }
  }
  set(8, size - 8, 1); // dark module
  // reserve format-info cells (values drawn per mask candidate)
  for (let i = 0; i <= 8; i++) { if (base[idx(i, 8)] === -1) base[idx(i, 8)] = 0; if (base[idx(8, i)] === -1) base[idx(8, i)] = 0; }
  for (let i = 0; i < 8; i++) { if (base[idx(size - 1 - i, 8)] === -1) base[idx(size - 1 - i, 8)] = 0; if (base[idx(8, size - 1 - i)] === -1) base[idx(8, size - 1 - i)] = 0; }
  if (version >= 7) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { set(i, size - 11 + j, 0); set(size - 11 + j, i, 0); }

  // data placement (zigzag from bottom-right, skipping column 6)
  const dataCells = new Set();
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (base[idx(x, y)] === -1) {
          base[idx(x, y)] = bitIdx < allBits.length ? allBits[bitIdx] : 0;
          dataCells.add(idx(x, y));
          bitIdx++;
        }
      }
    }
  }

  const formatBits = (mask) => {
    const data = mask; // EC level M → level bits 0b00, so data = mask
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  };
  const drawFormat = (m, mask) => {
    const bits = formatBits(mask);
    const bit = (i) => (bits >>> i) & 1;
    for (let i = 0; i <= 5; i++) m[idx(i, 8)] = bit(i);
    m[idx(7, 8)] = bit(6); m[idx(8, 8)] = bit(7); m[idx(8, 7)] = bit(8);
    for (let i = 9; i < 15; i++) m[idx(8, 14 - i)] = bit(i);
    for (let i = 0; i < 8; i++) m[idx(size - 1 - i, 8)] = bit(i);
    for (let i = 8; i < 15; i++) m[idx(8, size - 15 + i)] = bit(i);
    m[idx(8, size - 8)] = 1; // dark module
  };
  const drawVersion = (m) => {
    if (version < 7) return;
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const b = (bits >>> i) & 1;
      m[idx(size - 11 + (i % 3), Math.floor(i / 3))] = b;
      m[idx(Math.floor(i / 3), size - 11 + (i % 3))] = b;
    }
  };
  const penalty = (m) => {
    const g = (x, y) => m[idx(x, y)];
    let score = 0;
    const runPenalty = (line) => {
      let s = 0, run = 1;
      for (let i = 1; i <= line.length; i++) {
        if (i < line.length && line[i] === line[i - 1]) run++;
        else { if (run >= 5) s += 3 + run - 5; run = 1; }
      }
      return s;
    };
    for (let y = 0; y < size; y++) score += runPenalty(Array.from({ length: size }, (_, x) => g(x, y)));
    for (let x = 0; x < size; x++) score += runPenalty(Array.from({ length: size }, (_, y) => g(x, y)));
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      const v = g(x, y);
      if (g(x + 1, y) === v && g(x, y + 1) === v && g(x + 1, y + 1) === v) score += 3;
    }
    const pat = [1, 0, 1, 1, 1, 0, 1];
    const patPenalty = (line) => {
      let s = 0;
      for (let i = 0; i + 7 <= line.length; i++) {
        if (!pat.every((p, j) => line[i + j] === p)) continue;
        const before = i >= 4 && line.slice(i - 4, i).every((v) => v === 0);
        const after = i + 11 <= line.length && line.slice(i + 7, i + 11).every((v) => v === 0);
        if (before || after) s += 40;
      }
      return s;
    };
    for (let y = 0; y < size; y++) score += patPenalty(Array.from({ length: size }, (_, x) => g(x, y)));
    for (let x = 0; x < size; x++) score += patPenalty(Array.from({ length: size }, (_, y) => g(x, y)));
    let dark = 0;
    for (const v of m) if (v === 1) dark++;
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    if (k > 0) score += k * 10;
    return score;
  };

  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    const trial = Int8Array.from(base);
    for (const cell of dataCells) if (MASKS[mask](cell % size, Math.floor(cell / size))) trial[cell] ^= 1;
    drawFormat(trial, mask);
    drawVersion(trial);
    const s = penalty(trial);
    if (!best || s < best.score) best = { score: s, modules: trial };
  }
  const out = new Uint8Array(size * size);
  for (let i = 0; i < out.length; i++) out[i] = best.modules[i] === 1 ? 1 : 0;
  return { version, size, modules: out };
}

// Render a QR SVG (with 4-module quiet zone) for the given text.
export function qrSvg(text) {
  const { size, modules } = qrMatrix(text);
  const total = size + 8;
  let d = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (modules[y * size + x]) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
