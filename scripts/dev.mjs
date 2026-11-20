// bve — local smoke runner on Miniflare: seeds a config into local KV and
// exercises the panel routes without any Cloudflare account. Agent: Rick
import { Miniflare } from 'miniflare';
import { defaultConfig } from '../src/config.js';
import { hashPassword } from '../src/auth.js';

const cfg = defaultConfig();
cfg.adminUser = 'admin';
const { salt, hash } = await hashPassword('bve-dev-password');
cfg.adminPassSalt = salt; cfg.adminPassHash = hash;

await import('./build.mjs');
const mf = new Miniflare({
  modules: true,
  scriptPath: new URL('../dist/worker.js', import.meta.url).pathname,
  compatibilityDate: '2024-11-01',
  compatibilityFlags: ['nodejs_compat'],
  kvNamespaces: ['BVE_STORE'],
});
const kv = await mf.getKVNamespace('BVE_STORE');
await kv.put('config', JSON.stringify(cfg));

const base = 'http://localhost';
console.log('secure path:', cfg.securePath);
let res = await mf.dispatchFetch(`${base}/`);
console.log('GET / ->', res.status, '(expect 404)');
res = await mf.dispatchFetch(`${base}/${cfg.securePath}/login`);
console.log('GET login ->', res.status, '(expect 200)');
res = await mf.dispatchFetch(`${base}/${cfg.securePath}/sub/plain`);
console.log('GET sub ->', res.status, '(expect 200)', (await res.text()).slice(0, 40) + '…');
await mf.dispose();
console.log('smoke done. Dev credentials: admin / bve-dev-password (local only)');
