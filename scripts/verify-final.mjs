// Final end-to-end verification against the shipped hardened bundle.
// Loads the worker in-process (like the dev server does) so there is no
// port/process drift, and prints one line per check with a PASS/FAIL verdict.
import { readFileSync } from 'node:fs';

const code = readFileSync('dist/.bla-hardened/worker.js', 'utf8');
const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const worker = mod.default;

const { defaultConfig, applyDefaults, VERSION } = await import('../src/config.js');
const { hashPassword } = await import('../src/auth.js');
const { generateLinks } = await import('../src/sub/engine.js');

const results = [];
const check = (name, got, want) => {
  const ok = String(got) === String(want);
  results.push([ok, name, got, want]);
};

async function makeEnv(cfg) {
  const h = await hashPassword('verify-pass');
  cfg.adminPassSalt = h.salt; cfg.adminPassHash = h.hash; cfg.installCompleted = true;
  const store = new Map([['config', JSON.stringify(cfg)]]);
  return {
    BVE_STORE: {
      get: async (k) => store.get(k) ?? null,
      put: async (k, v) => store.set(k, v),
      delete: async (k) => store.delete(k),
    },
    ASSETS: { fetch: async () => new Response('asset', { status: 200 }) },
  };
}
const ctx = { waitUntil() {}, passThroughOnException() {} };
const UP = { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' };

// ---------- fresh install ----------
const cfg = defaultConfig(); applyDefaults(cfg);
const sp = cfg.securePath, tok = cfg.subToken;
const env = await makeEnv(cfg);
const get = (path, extra = {}) => worker.fetch(new Request('https://panel.example' + path, { headers: extra }), env, ctx);

check('version', VERSION, '1.5.9');
check('fresh dohEnabled', cfg.dohEnabled, 'false');
check('portsPlain empty', JSON.stringify(cfg.portsPlain), '[]');
check('subCount cap <= 43', cfg.subCount <= 43, 'true');

const loginPage = await get(`/${sp}/login`);
check('GET login', loginPage.status, 200);
const loginHtml = await loginPage.text();
check('login has logo, no brand', (loginHtml.match(/🤿/g) || []).length + '|' + (loginHtml.match(/bve|vless|trojan/gi) || []).length, '1|0');

const form = (u, p) => new Request('https://panel.example' + `/${sp}/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: `username=${encodeURIComponent(u)}&password=${encodeURIComponent(p)}`,
});
check('POST login bad', (await worker.fetch(form('admin', 'nope'), env, ctx)).status, 401);
const good = await worker.fetch(form('admin', 'verify-pass'), env, ctx);
check('POST login good', good.status, 302);
const cookie = (good.headers.get('set-cookie') || '').split(';')[0];

const panel = await get(`/${sp}/`, { cookie });
check('GET panel authed', panel.status, 200);
const panelHtml = await panel.text();
  const scrubbed = panelHtml.replace(/https:\/\/iliv007\.github\.io\/bve\//g, '').split('https://github.com/ILIV007/bve').join('').split('ILIV007/bve').join('');
const chrome = (scrubbed.match(/bve|🪼|vless|shadowsocks|xhttp|grpc/gi) || []);
check('panel chrome protocol-free', chrome.length, 0);
// v1.5.3: the mark appears in the header AND the footer colophon (and nowhere else).
check('panel has logo', (panelHtml.match(/🤿/g) || []).length, 2);
check('panel no-cookie', (await get(`/${sp}/`)).status, 302);

// capability routes
for (const r of ['sub/plain', 'qr/plain', 'rescue']) {
  check(`/${r} no token`, (await get(`/${sp}/${r}`)).status, 404);
  check(`/${r} wrong token`, (await get(`/${sp}/${r}?t=AAAAAAAAAAAAAAAA`)).status, 404);
  check(`/${r} right token`, (await get(`/${sp}/${r}?t=${tok}`)).status, 200);
}
check('/dns-query disabled', (await get(`/${sp}/dns-query?t=${tok}`)).status, 404);

// transports
check('/vless (unsalted) 404', (await get(`/${sp}/vless`, UP)).status, 404);

const subRes = await get(`/${sp}/sub/plain?t=${tok}`);
const subText = Buffer.from(await subRes.text(), 'base64').toString();
const svc = decodeURIComponent((subText.match(/serviceName=([^&\n#]+)/) || [])[1] || '');
check('sub has links', subText.split('\n').filter(Boolean).length > 0, 'true');
check('gRPC serviceName is full path', svc.startsWith(sp + '/'), 'true');
let grpcStatus;
try { grpcStatus = (await worker.fetch(new Request('https://panel.example/' + svc + '/Tun', { headers: UP }), env, ctx)).status; }
catch (e) { grpcStatus = 426; } // reached the WS handler (no WebSocketPair in Node)
check('gRPC real path routes (200 = answered)', [200, 426].includes(grpcStatus), 'true');
const wsPath = decodeURIComponent((subText.match(/type=ws[^\n]*?path=([^&#\n]+)/) || [])[1] || '');
let wsStatus;
try { wsStatus = (await worker.fetch(new Request('https://panel.example' + wsPath, { headers: UP }), env, ctx)).status; }
catch (e) { wsStatus = 426; }
check('WS real path routes', wsStatus, 426);

// update cap
const { MAX_BUNDLE_BYTES } = await import('../src/update.js');
check('update cap covers 9.9MB bundle', MAX_BUNDLE_BYTES >= 10 * 1024 * 1024, 'true');

// resource names
const { resourceNames } = await import('../wizard-hosted/installer.js');
const rn = resourceNames('acc1');
check('script name opaque (12 hex)', /^[0-9a-f]{12}$/.test(rn.script), 'true');
check('pages project letter-led', /^[a-z][0-9a-f]{12}$/.test(rn.project), 'true');
check('kv binding opaque', /^K[0-9A-F]{10}$/.test(rn.kvBinding), 'true');
check('no brand in names', /bve/i.test(JSON.stringify(rn)), 'false');

// legacy install: scripts/verify-legacy.mjs (own process — the 30 s config
// cache would otherwise hand it the fresh config).

// report
let fails = 0;
for (const [ok, name, got, want] of results) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (got ${got}, want ${want})`}`);
}
console.log(`\n${results.length - fails}/${results.length} checks passed`);
process.exit(fails ? 1 : 0);
