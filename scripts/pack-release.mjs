// bve — build the release zip assets (offline, no npm dependencies besides the repo's).
//
// Inputs (all local):
//   dist/.bla-hardened/worker.js           hardened panel bundle (BLA balanced)
//   dist/wizard-deploy/wizard.shielded.js  hardened wizard bundle (BLA balanced)
//   packaging/panel/*  packaging/wizard/*  standalone auto-setup installers + READMEs
//   src/config.js                          defaultConfig() for config.template.json
//
// Outputs (dist/release/):
//   bve-panel-<version>.zip    self-setup panel package
//   bve-wizard-<version>.zip   self-setup wizard package
//   bve-<version>-source.zip   complete source tree (no build artifacts)
//   SHA256SUMS.txt
//
// Usage: npm run pack:release   (requires `npm run build` + `npm run build:wizard` first)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { defaultConfig } from '../src/config.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(fs.readFileSync(ROOT + 'package.json', 'utf8'));
const VERSION = pkg.version;
const OUT = ROOT + 'dist/release/';

// ---------- minimal ZIP writer (deflate, UTF-8 names, standard central dir) ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zip(files) {
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8');
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(useDeflate ? 8 : 0, 8); local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    chunks.push(local, name, body);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(0x031e, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(useDeflate ? 8 : 0, 10); cd.writeUInt16LE(dosTime, 12); cd.writeUInt16LE(dosDate, 14);
    cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(name.length, 28); cd.writeUInt16LE(0, 30); cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34); cd.writeUInt16LE(0, 36); cd.writeUInt32LE(0, 38); cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += local.length + name.length + body.length;
  }
  const cdBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(offset, 16); end.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, cdBuf, end]);
}

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function read(rel) { return fs.readFileSync(ROOT + rel); }

// ---------- sanity checks on inputs ----------
const workerPath = ROOT + 'dist/.bla-hardened/worker.js';
const wizardPath = ROOT + 'dist/wizard-deploy/wizard.shielded.js';
for (const [p, hint] of [
  [workerPath, 'npm run build && npx -y bla-agents@latest harden dist/worker.js --intensity balanced --manifest && npm run build:wizard'],
  [wizardPath, 'npm run build:wizard'],
]) {
  if (!fs.existsSync(p) || fs.statSync(p).size < 100000) {
    console.error(`Missing or unexpectedly small build artifact: ${path.relative(ROOT, p)}\nRun: ${hint}`);
    process.exit(1);
  }
}
for (const s of ['packaging/panel/install.mjs', 'packaging/wizard/install.mjs']) {
  const r = spawnSync(process.execPath, ['--check', ROOT + s], { stdio: 'inherit' });
  if (r.status !== 0) { console.error(`Syntax check failed: ${s}`); process.exit(1); }
}
const worker = read('dist/.bla-hardened/worker.js');
const wizard = read('dist/wizard-deploy/wizard.shielded.js');
if (!worker.includes('BVE_STORE')) {
  console.error('The hardened panel bundle does not contain the BVE_STORE binding marker — refusing to pack.');
  process.exit(1);
}
for (const [artifact, manifest, label] of [
  [worker, workerPath + '.bla-manifest.json', 'panel'],
  [wizard, wizardPath + '.bla-manifest.json', 'wizard'],
]) {
  if (!fs.existsSync(manifest)) {
    console.error(`Missing BLA manifest for the ${label} bundle — refusing to pack. Run: npm run build:wizard`);
    process.exit(1);
  }
  const m = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  if (m.protectedSha256 !== sha256(artifact)) {
    console.error(`The ${label} bundle does not match its BLA manifest (stale artifact) — refusing to pack. Re-run: npm run build:wizard`);
    process.exit(1);
  }
  if (!(Number(m.defenseScore) >= 90) || m.verificationPassed === false) {
    console.error(`The ${label} bundle failed its BLA verification gate (score ${m.defenseScore}) — refusing to pack.`);
    process.exit(1);
  }
}

// ---------- config template (unique values are placeholders; installer generates them) ----------
const tpl = defaultConfig();
Object.assign(tpl, {
  version: VERSION,
  securePath: '__GENERATE__',
  routeSalt: '__GENERATE__',
  routeMap: { vless: '__GENERATE__', trojan: '__GENERATE__', ss: '__GENERATE__', xhttp: '__GENERATE__', grpc: '__GENERATE__' },
  subToken: '__GENERATE__',
  panelName: '__GENERATE__',
  jwtSecret: '__GENERATE__',
  adminUser: 'admin',
  adminPassSalt: '__GENERATE__',
  adminPassHash: '__GENERATE__',
  uuid: '__GENERATE__',
  trojanPassword: '__GENERATE__',
  ssPassword: '__GENERATE__',
  createdAt: '__GENERATE__',
  installCompleted: false,
  deploy: null,
  updateToken: '',
  updateBase: '',
});
const tplText = JSON.stringify(tpl, null, 2);

// ---------- source tree collector ----------
function collectSource(dir, prefix, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = path.relative(ROOT, path.join(dir, ent.name)).replaceAll('\\', '/');
    if (['.git', 'node_modules', 'dist', '.wrangler', '.bla-hardened'].includes(ent.name)) continue;
    if (rel === 'wizard-hosted/panel-bundle.js') continue;
    if (/^patch.*\.mjs$/i.test(ent.name) || /\.log$/i.test(ent.name) || /\.tmp$/i.test(ent.name)) continue;
    if (ent.isDirectory()) collectSource(path.join(dir, ent.name), prefix, out);
    else if (ent.isFile()) out.push({ name: prefix + rel, data: fs.readFileSync(path.join(dir, ent.name)) });
  }
  return out;
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// ---------- 1) panel self-setup zip ----------
const panelFiles = [
  { name: 'README.md', data: read('packaging/panel/README.md') },
  { name: 'install.mjs', data: read('packaging/panel/install.mjs') },
  { name: 'worker.js', data: worker },
  { name: 'config.template.json', data: tplText },
];
const panelZipPath = OUT + `bve-panel-${VERSION}.zip`;
const panelZip = zip(panelFiles);
fs.writeFileSync(panelZipPath, panelZip);

// ---------- 2) wizard self-setup zip ----------
const wizardFiles = [
  { name: 'README.md', data: read('packaging/wizard/README.md') },
  { name: 'install.mjs', data: read('packaging/wizard/install.mjs') },
  { name: 'wizard.js', data: wizard },
  { name: 'deploy-metadata.json', data: JSON.stringify({ version: VERSION, hardened: true, hardenerIntensity: 'balanced' }, null, 2) + '\n' },
];
const wizardZipPath = OUT + `bve-wizard-${VERSION}.zip`;
const wizardZip = zip(wizardFiles);
fs.writeFileSync(wizardZipPath, wizardZip);

// ---------- 3) complete source zip ----------
const sourceFiles = collectSource(ROOT, `bve-${VERSION}/`, []);
sourceFiles.sort((a, b) => a.name.localeCompare(b.name));
const sourceZipPath = OUT + `bve-${VERSION}-source.zip`;
const sourceZip = zip(sourceFiles);
fs.writeFileSync(sourceZipPath, sourceZip);

// ---------- SHA256SUMS ----------
const assets = [
  ['bve-panel-' + VERSION + '.zip', panelZipPath],
  ['bve-wizard-' + VERSION + '.zip', wizardZipPath],
  ['bve-' + VERSION + '-source.zip', sourceZipPath],
];
const sums = assets.map(([name, p]) => `${sha256(fs.readFileSync(p))}  ${name}`).join('\n') + '\n';
fs.writeFileSync(OUT + 'SHA256SUMS.txt', sums);

// ---------- list / verify zips with bsdtar if available ----------
const TAR = process.platform === 'win32' && fs.existsSync('C:/Windows/System32/tar.exe') ? 'C:/Windows/System32/tar.exe' : 'tar';
let listingOk = true;
for (const [name, p] of assets) {
  const r = spawnSync(TAR, ['-tf', name], { encoding: 'utf8', cwd: OUT });
  if (r.status === 0) {
    const entries = r.stdout.trim().split(/\r?\n/).filter(Boolean);
    console.log(`${name}: ${entries.length} entries, ${fs.statSync(p).size} bytes (tar -tf OK)`);
  } else {
    listingOk = false;
    console.log(`${name}: ${fs.statSync(p).size} bytes (tar listing unavailable: ${(r.stderr || r.error || '').toString().trim().slice(0, 80)})`);
  }
}
console.log('\nWrote dist/release/:');
console.log(sums.trim());
console.log(`\nPanel bundle SHA-256 : ${sha256(worker)}`);
console.log(`Wizard bundle SHA-256: ${sha256(wizard)}`);
console.log(`OK: bve ${VERSION} release assets packed${listingOk ? '' : ' (zip listing check skipped)'}.`);
