// Wizard-side verification: release-artifact gating, noindex, and the
// guarantee that the legacy paths still work when RELEASE_PATH is unset.
import { readFileSync } from 'node:fs';

const code = readFileSync('dist/wizard-deploy/wizard.js', 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))).default;

const out = [];
const check = (n, got, want) => out.push([String(got) === String(want), n, got, want]);

const req = (path, env = {}) => worker.fetch(new Request('https://wiz.example' + path), env, { waitUntil() {} });

// ── without RELEASE_PATH (legacy / local dev) ──
check('legacy /releases/latest.json', (await req('/releases/latest.json')).status, 200);
const legacyManifest = await (await req('/releases/latest.json')).json();
check('legacy manifest bundle path', legacyManifest.bundle, '/releases/panel.b64');
check('legacy /releases/panel.b64', (await req('/releases/panel.b64')).status, 200);

// ── with RELEASE_PATH ──
const env = { RELEASE_PATH: 'rel-7c1f9a2e' };
// ── docs redirect ──
const docsRes = await req('/docs', env);
check('/docs redirects', docsRes.status, 302);
check('/docs location is https', /^https:\/\//.test(docsRes.headers.get('location') || ''), 'true');
const docsOverride = await req('/docs', { DOCS_URL: 'https://docs.example/x/' });
check('DOCS_URL binding overrides', docsOverride.headers.get('location'), 'https://docs.example/x/');
const badDocs = await req('/docs', { DOCS_URL: 'javascript:alert(1)' });
check('non-https DOCS_URL ignored', badDocs.headers.get('location'), 'https://iliv007.github.io/bve/');
check('/releases/latest.json hidden', (await req('/releases/latest.json', env)).status, 404);
check('/releases/panel.b64 hidden', (await req('/releases/panel.b64', env)).status, 404);
const gatedManifest = await req('/rel-7c1f9a2e/latest.json', env);
check('gated manifest served', gatedManifest.status, 200);
const gm = await gatedManifest.json();
check('gated bundle is relative', gm.bundle, '/panel.b64');
check('gated panel.b64 served', (await req('/rel-7c1f9a2e/panel.b64', env)).status, 200);
check('gated body is not empty', (await (await req('/rel-7c1f9a2e/panel.b64', env)).text()).length > 1000, 'true');

// the panel resolves base + bundle, so the fetchable URL must be the gated one
const { resolveBundleUrl } = await import('../src/update.js');
const resolved = resolveBundleUrl(gm, 'https://wiz.example/rel-7c1f9a2e');
check('panel resolves the gated URL', resolved, 'https://wiz.example/rel-7c1f9a2e/panel.b64');
check('resolved URL is fetchable', (await req(new URL(resolved).pathname, env)).status, 200);

// ── discovery hygiene ──
const robots = await req('/robots.txt');
check('robots.txt disallows all', (await robots.text()).includes('Disallow: /'), 'true');
check('robots.txt noindex header', (robots.headers.get('x-robots-tag')||'').includes('noindex'), 'true');
check('page is noindex', ((await req('/', {})).headers.get('x-robots-tag')||'').includes('noindex'), 'true');
const page = await (await req('/')).text();
check('page has no brand marker', /bve|🪼/i.test(page), 'false');
check('page is not indexed-max', /<meta[^>]+robots[^>]+index/i.test(page), 'false');

// ── malformed RELEASE_PATH falls back to legacy (fail-safe) ──
const bad = await req('/releases/latest.json', { RELEASE_PATH: '../etc' });
check('malformed RELEASE_PATH ignored', bad.status, 200);

// ── the build may never ship an unhardened panel (deploy review P0) ──
// The wizard embeds whatever build-wizard.mjs last put in panel-bundle.js. That
// step used to fall through to the PLAIN bundle with only a console warning when
// the hardener's output looked older than a just-rebuilt plain bundle, so a
// raced build produced a green build with no BLA layer at all.
const buildWizardSrc = readFileSync(new URL('../scripts/build-wizard.mjs', import.meta.url), 'utf8');
check('plain panel is a build failure, not a warning', /if \(!useHardened && !allowPlain\) \{\s*throw new Error\(/.test(buildWizardSrc), 'true');
check('embedded bundle is proven to round-trip', /embedded bundle does not round-trip/.test(buildWizardSrc), 'true');
check('embedded bundle is byte-identical to the hardened artifact', /embedded bundle is not the hardened artifact/.test(buildWizardSrc), 'true');

// and the artifact on disk must actually be the hardened one
{
  const { gunzipSync } = await import('node:zlib');
  const { PANEL_CODE_B64 } = await import('../wizard-hosted/panel-bundle.js');
  const embedded = gunzipSync(Buffer.from(PANEL_CODE_B64, 'base64')).toString('utf8');
  const hardened = readFileSync(new URL('../dist/.bla-hardened/worker.js', import.meta.url), 'utf8');
  const plain = readFileSync(new URL('../dist/worker.js', import.meta.url), 'utf8');
  check('shipped wizard embeds the hardened panel', embedded === hardened, 'true');
  check('shipped wizard does not embed the plain panel', embedded === plain, 'false');
  check('embedded panel is hardened (BLA markers)', embedded.length > plain.length * 1.5, 'true');
}

let fails = 0;
for (const [ok, n, got, want] of out) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : `  (got ${got}, want ${want})`}`);
}
console.log(`\n${out.length - fails}/${out.length} wizard checks passed`);
process.exit(fails ? 1 : 0);
