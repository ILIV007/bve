// bve — QR decode roundtrip verification (DEV-ONLY, not part of `npm test`).
// Requires jsqr + pngjs, which are NOT project dependencies:
//   npm i --no-save jsqr pngjs   (in a scratch checkout)
//   node tests/qr-verify.mjs
// Encodes with src/qr.js, renders PNGs, decodes with jsQR, compares.
// Verified 2026-11-20 for V1/V2/V5/V7/V10 payloads. Agent: Rick
import { qrMatrix } from '../src/qr.js';

let PNG, jsQR;
try {
  ({ PNG } = await import('pngjs'));
  jsQR = (await import('jsqr')).default;
} catch {
  console.error('qr-verify: jsqr/pngjs not installed — run `npm i --no-save jsqr pngjs` first.');
  process.exit(2);
}

const cases = [
  'HELLO WORLD',
  'https://bve.w7x2q9v4.workers.dev/AbCdEfGhIjKlMnOpQrStUv/sub/plain',
  'https://bve.w7x2q9v4.workers.dev/AbCdEfGhIjKlMnOpQrStUv/sub/enhanced/singbox',
  'vless://12345678-1234-1234-1234-123456789abc@172.67.190.1:443?encryption=none&security=tls&sni=bve.w7x2q9v4.workers.dev&fp=chrome&type=ws&host=bve.w7x2q9v4.workers.dev&path=%2Fsp%2Fvless#test',
  'x'.repeat(120),
  'y'.repeat(200),
  '🪼 bve — jellyfish',
];
let fail = 0;
for (const text of cases) {
  const { version, size, modules } = qrMatrix(text);
  const scale = 8, quiet = 4;
  const dim = (size + quiet * 2) * scale;
  const png = new PNG({ width: dim, height: dim });
  for (let y = 0; y < dim; y++) for (let x = 0; x < dim; x++) {
    const mx = Math.floor(x / scale) - quiet, my = Math.floor(y / scale) - quiet;
    const dark = mx >= 0 && my >= 0 && mx < size && my < size && modules[my * size + mx] === 1;
    const o = (y * dim + x) * 4;
    png.data[o] = png.data[o + 1] = png.data[o + 2] = dark ? 0 : 255;
    png.data[o + 3] = 255;
  }
  const code = jsQR(new Uint8ClampedArray(png.data), dim, dim);
  const ok = code && code.data === text;
  if (!ok) fail++;
  console.log(`V${version} size=${size} → ${ok ? 'DECODE OK' : 'FAIL'}`);
}
process.exit(fail ? 1 : 0);
