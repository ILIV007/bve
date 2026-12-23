// Deploy readiness, end to end, without a real account.
//
// Runs the REAL installer against a mock Cloudflare API (recording every call),
// then boots the exact code the installer uploaded in workerd and walks the whole
// panel. This is the closest thing to a deployment that can be done offline: it
// proves the upload payload, the resource names, the seeded config and every
// feature the owner touches. `npm run verify:deploy`.
import { Miniflare } from 'miniflare';
import { install } from '../wizard-hosted/installer.js';
import { PANEL_CODE_B64 } from '../wizard-hosted/panel-bundle.js';

const out = [];
const check = (n, got, want) => out.push([String(got) === String(want), n, got, want]);
const checkRx = (n, got, rx) => out.push([rx.test(String(got)), n, got, String(rx)]);

// ---------- mock Cloudflare API ----------
const calls = [];
let namespaces = [];
let kvValue = null;
let uploaded = null;
const CF = 'https://api.cloudflare.com/client/v4';
const jsonRes = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
const okRes = (result = {}) => jsonRes({ success: true, result });

globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const method = (init.method || 'GET').toUpperCase();
  calls.push({ method, url: u, init });
  if (u.startsWith(CF)) {
    const p = u.slice(CF.length);
    if (p === '/user/tokens/verify') return okRes({ status: 'active' });
    if (p.startsWith('/accounts?')) return okRes([{ id: 'ACC1', name: 'Main' }]);
    if (/^\/accounts\/ACC1\/storage\/kv\/namespaces\?/.test(p)) return jsonRes({ success: true, result: namespaces, result_info: { total_pages: 1 } });
    if (/^\/accounts\/ACC1\/storage\/kv\/namespaces$/.test(p) && method === 'POST') {
      const body = JSON.parse(init.body);
      namespaces = [{ id: 'NS1', title: body.title }];
      return okRes({ id: 'NS1', title: body.title });
    }
    if (/\/storage\/kv\/namespaces\/NS1\/values\/config$/.test(p)) {
      if (method === 'PUT') { kvValue = init.body; return okRes({}); }
      return kvValue ? new Response(kvValue, { status: 200 }) : new Response('not found', { status: 404 });
    }
    if (/^\/accounts\/ACC1\/workers\/subdomain$/.test(p)) {
      return method === 'GET' ? okRes({ subdomain: 'acct-sub' }) : okRes({});
    }
    if (/^\/accounts\/ACC1\/workers\/scripts\/[^/]+$/.test(p) && method === 'PUT') { uploaded = init.body; return okRes({}); }
    if (/^\/accounts\/ACC1\/workers\/scripts\/[^/]+\/subdomain$/.test(p)) return okRes({});
    if (/^\/accounts\/ACC1\/workers\/scripts\/[^/]+$/.test(p) && method === 'DELETE') return okRes({});
    if (/^\/accounts\/ACC1$/.test(p)) return okRes({ id: 'ACC1', name: 'Main' });
    throw new Error('unmocked Cloudflare call: ' + method + ' ' + p);
  }
  if (u.includes('.workers.dev/')) return new Response('<html>login</html>', { status: 200 });
  throw new Error('unmocked fetch: ' + method + ' ' + u);
};

// ---------- run the installer ----------
const logs = [];
let result;
try {
  result = await install('tok-not-real', 'ACC1', {
    securePath: 'sec-path',
    releaseBase: 'https://wiz.example/rel-7c1f9a2e',
  }, PANEL_CODE_B64, (m) => logs.push(m));
} catch (e) {
  console.log('INSTALL FAILED: ' + (e && e.message));
  for (const l of logs) console.log('   ' + l);
  process.exit(1);
}

// ---------- what was uploaded ----------
const meta = JSON.parse(await uploaded.get('metadata').text());
const code = await uploaded.get('worker.js').text();
const cfg = JSON.parse(kvValue);
const binding = meta.bindings[0].name;
const script = (calls.find((c) => c.method === 'PUT' && /workers\/scripts\/[^/]+$/.test(c.url)).url.split('/').pop());

check('install reports a panel URL', result.panelUrl, 'https://' + script + '.acct-sub.workers.dev/' + cfg.securePath + '/');
check('install completed flag written', cfg.installCompleted, 'true');
check('main module is worker.js', meta.main_module, 'worker.js');
check('compatibility date pinned', /^\d{4}-\d{2}-\d{2}$/.test(meta.compatibility_date), 'true');
check('exactly one binding', meta.bindings.length, 1);
check('binding is a KV namespace', meta.bindings[0].type, 'kv_namespace');
checkRx('script name is opaque', script, /^[0-9a-f]{12}$/);
check('script name carries no brand', /bve|panel|proxy|tunnel/i.test(script), 'false');
check('kv title carries no brand', /bve|panel|proxy|tunnel/i.test(namespaces[0].title), 'false');
check('binding name carries no brand', /bve/i.test(binding), 'false');
check('script and KV title are the same opaque tag', script === namespaces[0].title, 'true');
check('metadata carries no brand', /bve/i.test(JSON.stringify(meta)), 'false');
check('uploaded code replaced the binding', code.includes(binding), 'true');
check('uploaded code has no BVE_STORE left', code.includes('BVE_STORE'), 'false');
checkRx('uploaded code is the hardened bundle', code.length, /^[0-9]{6,}$/);
check('uploaded code is bigger than the plain bundle', code.length > 700 * 1024, 'true');
check('admin password hash is the cheap scheme', /^sha256:[0-9a-f]{64}$/.test(cfg.adminPassHash), 'true');
check('installer returned the password once', typeof result.adminPassword === 'string' && result.adminPassword.length >= 14, 'true');
check('secure path is a single segment', /^[A-Za-z0-9_-]{4,40}$/.test(cfg.securePath), 'true');
check('capability token seeded', /^[A-Za-z0-9]{8,}$/.test(cfg.subToken), 'true');
check('jwt secret seeded', (cfg.jwtSecret || '').length >= 32, 'true');
check('update source pinned to the wizard', cfg.updateBase, 'https://wiz.example/rel-7c1f9a2e');
check('no cron for a fresh install (autoUpdate off)', /cron/i.test(JSON.stringify(meta)), 'false');
check('token only ever sent to api.cloudflare.com', calls.filter((c) => /tok-not-real/.test(JSON.stringify(c.init?.headers || {}))).every((c) => c.url.startsWith(CF)), 'true');
check('no token in the URL', calls.some((c) => c.url.includes('tok-not-real')), 'false');

// ---------- boot the uploaded code ----------
const mf = new Miniflare({ modules: true, script: code, kvNamespaces: [binding], compatibilityDate: '2025-01-01' });
await (await mf.getKVNamespace(binding)).put('config', kvValue);

const base = 'https://p.example';
const hit = async (p, init) => {
  const r = await mf.dispatchFetch(base + p, init);
  return { status: r.status, text: await r.text(), headers: r.headers };
};
const SP = '/' + cfg.securePath;
const token = cfg.subToken;

check('login page answers', (await hit(SP + '/login')).status, 200);
check('panel without cookie redirects', (await hit(SP + '/', { redirect: 'manual' })).status, 302);
check('sub without token is 404', (await hit(SP + '/sub/plain')).status, 404);
check('unknown /api without session is 404', (await hit(SP + '/api/whatever', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 404);

const loginForm = (pw) => { const f = new FormData(); f.set('username', cfg.adminUser); f.set('password', pw); return f; };
const badLogin = await hit(SP + '/login', { method: 'POST', body: loginForm('wrong-password-here'), redirect: 'manual' });
check('wrong password refused', badLogin.status, 401);
const good = await hit(SP + '/login', { method: 'POST', body: loginForm(result.adminPassword), redirect: 'manual' });
check('right password accepted', good.status, 302);
const cookie = (good.headers.get('set-cookie') || '').split(';')[0];
check('session cookie is HttpOnly+Secure+Strict', /HttpOnly/.test(good.headers.get('set-cookie') || '') && /Secure/.test(good.headers.get('set-cookie') || '') && /SameSite=Strict/.test(good.headers.get('set-cookie') || ''), 'true');
const authed = { headers: { cookie } };

const panel = await hit(SP + '/', authed);
check('panel renders for the owner', panel.status, 200);
check('panel has no protocol word', /vless|trojan|shadowsocks|vmess|grpc|xhttp/i.test(panel.text), 'false');
const panelText = panel.text.replace(/https:\/\/iliv007\.github\.io\/bve\//g, '').split('https://github.com/ILIV007/bve').join('').split('ILIV007/bve').join('');
check('panel has no brand', /bve/i.test(panelText), 'false');
check('panel ships the reveal button', /data-reveal|reveal/i.test(panel.text), 'true');

let subOk = 0;
for (const v of ['plain', 'enhanced', 'ech']) {
  for (const f of ['', '/xray', '/singbox', '/clash']) {
    const r = await hit(`${SP}/sub/${v}${f}?t=${token}`);
    if (r.status === 200 && r.text.length > 1000) subOk++;
  }
}
check('all 12 subscription formats answer', subOk, 12);
check('rescue subscription answers', (await hit(`${SP}/rescue?t=${token}`)).status, 200);
for (const v of ['plain', 'enhanced', 'ech', 'rescue']) {
  const r = await hit(`${SP}/qr/${v}?t=${token}`);
  check('qr ' + v + ' is an SVG', r.status === 200 && r.text.startsWith('<svg'), 'true');
}
check('qr without token is 404', (await hit(SP + '/qr/plain')).status, 404);

const settings = await hit(SP + '/api/settings', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ lang: 'fa' }) });
check('settings save works', settings.status, 200);
const fa = await hit(SP + '/?x=1', authed);
check('language switch reaches the page', /dir="rtl"/.test(fa.text), 'true');
const badSkin = await hit(SP + '/api/settings', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: 'null' });
check('null body is a 400, not a 500', badSkin.status, 400);
const wrongCt = await hit(SP + '/api/settings', { method: 'POST', headers: { cookie, 'content-type': 'text/plain' }, body: '{}' });
check('non-JSON POST refused', wrongCt.status, 415);

const logout = await hit(SP + '/logout', { method: 'POST', headers: { cookie }, redirect: 'manual' });
check('logout redirects', logout.status, 302);
check('logout clears the cookie', /bve_session=;|Max-Age=0/.test(logout.headers.get('set-cookie') || ''), 'true');
check('the old cookie is revoked', (await hit(SP + '/', { ...authed, redirect: 'manual' })).status, 302);

await mf.dispose();

// ---------- verdict ----------
let fails = 0;
for (const [ok, n, got, want] of out) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : `  (got ${String(got).slice(0, 60)}, want ${String(want).slice(0, 60)})`}`);
}
console.log(`\n${out.length - fails}/${out.length} deploy checks passed`);
console.log(fails ? 'VERDICT: NO-GO' : 'VERDICT: GO (offline install + full feature walk)');
process.exit(fails ? 1 : 0);
