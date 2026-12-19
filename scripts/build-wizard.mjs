// bve — build the HOSTED wizard Worker. Agent: Rick
//
// 1. Bundle the panel Worker (src/index.js) exactly like scripts/build.mjs.
// 2. Embed that bundle as a string module (wizard-hosted/panel-bundle.js,
//    generated + gitignored) — a Worker cannot read the repo at runtime.
// 3. Bundle the wizard Worker (wizard-hosted/index.js) into a single
//    deployable module and stage a deploy dir under dist/wizard-deploy/
//    (wizard.js + deploy-metadata.json) for the connector upload flow.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync, existsSync, readFileSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

// 1 — panel bundle: the wizard ships the BLA-hardened panel. Always.
//
// v1.5.0: the hardened build (dist/.bla-hardened/worker.js) is what the wizard
// embeds — the plain bundle is never what an install gets.
// v1.5.4: that used to be a silent fallback — a missing or stale hardened
// artifact meant `build:wizard` embedded the PLAIN bundle and every install
// shipped unhardened. The wizard build now guarantees it: it rebuilds the
// plain bundle when src/ moved, re-runs `bla harden` when the hardened
// artifact is missing or older than the plain bundle, and fails loudly if
// that fails. BLA_ALLOW_PLAIN_PANEL=1 is the only escape hatch (dev/CI).
const plainPath = root + 'dist/worker.js';
const hardenedPath = root + 'dist/.bla-hardened/worker.js';
const allowPlain = process.env.BLA_ALLOW_PLAIN_PANEL === '1';

function newestMtime(dir) {
  let newest = 0;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = dir + ent.name;
    if (ent.isDirectory()) newest = Math.max(newest, newestMtime(p + '/'));
    else newest = Math.max(newest, statSync(p).mtimeMs);
  }
  return newest;
}
// plain bundle: rebuild when missing or older than anything under src/
const srcNewest = newestMtime(root + 'src/');
if (!existsSync(plainPath) || statSync(plainPath).mtimeMs < srcNewest) {
  await build({
    entryPoints: [root + 'src/index.js'],
    bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
    minify: true, // v1.4.0 (I): shipped bundle is minified, source stays readable
    external: ['cloudflare:sockets'], outfile: plainPath,
  });
  console.log('rebuilt dist/worker.js (src/ changed)');
}
// hardened bundle: re-run the hardener when missing or older than the plain one
// v1.5.4b: intensity pinned to 'balanced' on purpose. Measured on this project:
// stealth / balanced / maximum / bankrupt ALL report defenseScore 92, while
// bankrupt costs 10.29 MB raw, 1349 KB gzip, ~1.5 s cold start and 109 MB RSS
// versus balanced at 0.78 MB, 164 KB, 96 ms and 55 MB. A Workers isolate is
// capped at 128 MB, so the big presets spend the entire memory budget for the
// same score; balanced keeps tokenAmp 346.8 of bankrupt's 397.3 (87%) at 1/13
// of the deploy size. Regenerate at a higher preset only if a real deployment
// is confirmed to boot inside the limit.
const HARDEN_INTENSITY = 'balanced';
const HARDEN_CMD = 'npx -y bla-agents@latest harden "' + plainPath + '" --intensity ' + HARDEN_INTENSITY + ' --manifest --json';
const hardenedStale = !existsSync(hardenedPath) || statSync(hardenedPath).mtimeMs < statSync(plainPath).mtimeMs;
if (hardenedStale && !allowPlain) {
  console.log('hardening the panel bundle for the wizard (bla harden --intensity ' + HARDEN_INTENSITY + ')…');
  try {
    const { execSync } = await import('node:child_process');
    execSync(HARDEN_CMD, { stdio: 'inherit', cwd: root, shell: true });
  } catch (e) {
    throw new Error('BLA hardening of the panel bundle failed — the wizard refuses to ship a plain panel. Run it manually: ' + HARDEN_CMD + '  (cause: ' + ((e && e.message) || e) + ')');
  }
  if (!existsSync(hardenedPath)) throw new Error('bla harden produced no dist/.bla-hardened/worker.js — refusing to embed a plain panel');
}
const useHardened = !allowPlain && existsSync(hardenedPath) && statSync(hardenedPath).mtimeMs >= statSync(plainPath).mtimeMs;
// v1.5.5 (deploy review P0): this used to fall through to the plain bundle with
// only a console warning, so a rebuild that raced the hardener shipped a panel
// with no BLA layer at all and the build still exited 0. A plain panel is now a
// build failure unless BLA_ALLOW_PLAIN_PANEL=1 says so out loud.
if (!useHardened && !allowPlain) {
  throw new Error(
    'refusing to embed a PLAIN panel: ' +
    (existsSync(hardenedPath)
      ? 'dist/.bla-hardened/worker.js is older than dist/worker.js — something rebuilt the plain bundle while the hardener was running. Re-run: npm run build:wizard'
      : 'dist/.bla-hardened/worker.js is missing') +
    '  (set BLA_ALLOW_PLAIN_PANEL=1 only if you really mean to ship it unhardened)',
  );
}
if (!useHardened) console.warn('WARN: BLA_ALLOW_PLAIN_PANEL=1 — embedding the PLAIN (unhardened) panel bundle');
const panelCode = useHardened ? readFileSync(hardenedPath, 'utf8') : readFileSync(plainPath, 'utf8');
console.log(useHardened ? 'using the BLA-hardened panel bundle' : 'using the PLAIN panel bundle (opt-out)');

// 2 — embed, gzip + base64 (the technique BPB uses for its embedded
// assets). Embedding the raw 66.7 KB bundle as a JS string literal made
// production workerd throw error 1101 on request handling (verified by
// bisect deploy 2026-11-20: identical wizard with a stub string served
// fine). The compressed form is ~3x smaller, pure base64 alphabet, and
// is decompressed inside the wizard only during an install.
const { gzipSync } = await import('node:zlib');
const panelB64 = gzipSync(Buffer.from(panelCode, 'utf8')).toString('base64');
writeFileSync(root + 'wizard-hosted/panel-bundle.js',
  '// GENERATED by scripts/build-wizard.mjs — do not edit, do not commit.\n' +
  '// Panel Worker bundle, gzip-compressed and base64-encoded.\n' +
  'export const PANEL_CODE_B64 = ' + JSON.stringify(panelB64) + ';\n');
console.log(`embedded panel bundle: ${(panelCode.length / 1024).toFixed(1)} KB raw → ${(panelB64.length / 1024).toFixed(1)} KB gzip+base64`);
// v1.5.5: prove what was actually embedded, by decoding the file back. A silent
// mismatch here is the difference between a hardened install and a plain one.
{
  const { gunzipSync } = await import('node:zlib');
  const back = gunzipSync(Buffer.from(panelB64, 'base64')).toString('utf8');
  if (back !== panelCode) throw new Error('embedded bundle does not round-trip — refusing to ship');
  const expect = useHardened ? readFileSync(hardenedPath, 'utf8') : null;
  if (expect !== null && expect !== back) throw new Error('embedded bundle is not the hardened artifact');
  console.log(useHardened ? 'verified: embedded == hardened ✓' : 'verified: embedded == plain (opt-out)');
}

// 3 — wizard bundle + deploy dir
mkdirSync(root + 'dist/wizard-deploy', { recursive: true });
const wiz = await build({
  entryPoints: [root + 'wizard-hosted/index.js'],
  bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
  minify: true, // v1.4.0 (I): shipped bundle is minified, source stays readable
  external: ['cloudflare:sockets'], write: false,
});
const wizCode = wiz.outputFiles[0].text;
writeFileSync(root + 'dist/wizard-deploy/wizard.js', wizCode);
const pkg = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
writeFileSync(root + 'dist/wizard-deploy/deploy-metadata.json', JSON.stringify({
  version: pkg.version,
  main_module: 'wizard.js',
  compatibility_date: '2024-11-01',
  compatibility_flags: ['nodejs_compat'],
}, null, 2) + '\n');
console.log(`built dist/wizard-deploy/wizard.js: ${(wizCode.length / 1024).toFixed(1)} KB`);

// 4 — harden the wizard bundle (BLA balanced, same trade-off as the panel:
// identical defenseScore, 1/13 the bytes and >1 s off cold start). The HTML
// page and privacy copy stay outside this bundle and remain readable on
// purpose — only the code is woven. The build never fails on the hardener: an
// unhardenable wizard still works, while a broken build is worse than a
// readable bundle.
if (!process.env.BLA_SKIP_WIZARD_HARDEN) {
  try {
    const { execSync } = await import('node:child_process');
    const cmd = 'npx -y bla-agents@latest defend "' + root + 'dist/wizard-deploy/wizard.js" --intensity balanced';
    execSync(cmd, { stdio: 'inherit', cwd: root, shell: true });
    const { copyFileSync } = await import('node:fs');
    copyFileSync(root + 'dist/wizard-deploy/wizard.shielded.js',
                 root + 'dist/wizard-deploy/wizard.js');
    console.log('hardened dist/wizard-deploy/wizard.js (BLA balanced)');
  } catch (e) {
    console.warn('WARN: wizard hardening skipped:', (e && e.message) || e);
  }
}
