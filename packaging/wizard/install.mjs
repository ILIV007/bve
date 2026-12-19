#!/usr/bin/env node
// bve — wizard auto-setup installer (offline zip edition).
//
// Usage:
//   node install.mjs --token <CLOUDFLARE_API_TOKEN> [--account <ACCOUNT_ID>]
//                    [--name wizard] [--release-path rel-xxxxxxxx]
//
// Env fallbacks: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID.
// Uploads the hardened wizard Worker to YOUR account and prints its URL.
// Keep this wizard in an account with NO panel in it: the wizard is the
// component that installs panels into other accounts, and the separation
// is the point. Re-running updates the code and keeps the existing
// RELEASE_PATH (so update links already handed out keep working) unless
// --release-path overrides it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API = 'https://api.cloudflare.com/client/v4';
const VERSION = JSON.parse(fs.readFileSync(path.join(HERE, 'deploy-metadata.json'), 'utf8')).version || 'dev';
const COMPAT_DATE = '2024-11-01';
const COMPAT_FLAGS = ['nodejs_compat'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) throw new Error(`Missing value for ${a}`);
      out[k] = v; i++;
    } else throw new Error(`Unexpected argument: ${a}`);
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log(`bve wizard auto-setup ${VERSION}

Usage:
  node install.mjs --token <CLOUDFLARE_API_TOKEN> [options]

Options:
  --token <t>          Cloudflare API token (or env CLOUDFLARE_API_TOKEN)
  --account <id>       Cloudflare account id (or env CLOUDFLARE_ACCOUNT_ID;
                       optional when the token sees exactly one account)
  --name <name>        Worker script name → https://<name>.<sub>.workers.dev/
                       (default "wizard"; clean, human-readable)
  --release-path <p>   Release manifest path segment (default: keep an
                       existing one, otherwise rel-<8 hex>)
  --help               Show this help

Required token permissions: Workers Scripts:Edit.
Keep the wizard in a SEPARATE Cloudflare account from every panel.`);
  process.exit(0);
}
const token = args.token || process.env.CLOUDFLARE_API_TOKEN || '';
if (!token) { console.error('Missing Cloudflare API token (use --token or CLOUDFLARE_API_TOKEN).'); process.exit(1); }
const scriptName = (args.name || 'wizard').trim();
if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(scriptName)) throw new Error('--name must be lowercase letters, digits and dashes.');
if (args['release-path'] && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(args['release-path'])) throw new Error('--release-path must be a simple URL path segment.');

async function cf(method, p, body, isForm = false) {
  const res = await fetch(API + p, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(isForm ? {} : body ? { 'content-type': 'application/json' } : {}) },
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { success: false, errors: [{ message: text.slice(0, 300) }] }; }
  if (!res.ok || json.success === false) {
    const msg = (json.errors || []).map((e) => e.message).join('; ') || `HTTP ${res.status}`;
    const err = new Error(`Cloudflare API ${method} ${p.split('?')[0]}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return json.result;
}
async function resolveAccount() {
  try { await cf('GET', '/user/tokens/verify'); } catch { /* scoped tokens can still list accounts */ }
  const accounts = (await cf('GET', '/accounts?per_page=50')) || [];
  const wanted = args.account || process.env.CLOUDFLARE_ACCOUNT_ID || '';
  if (wanted) {
    const hit = accounts.find((a) => a.id === wanted);
    if (accounts.length && !hit) throw new Error(`Account ${wanted} is not visible to this token. Visible: ${accounts.map((a) => `${a.id} (${a.name})`).join(', ')}`);
    return hit || { id: wanted, name: '' };
  }
  if (accounts.length === 1) return accounts[0];
  if (!accounts.length) throw new Error('This token cannot see any Cloudflare account.');
  throw new Error('Token sees multiple accounts — pass --account <id>. Choices:\n' + accounts.map((a) => `  ${a.id}  ${a.name}`).join('\n'));
}
async function ensureSubdomain(accountId, accountName, tag) {
  try {
    const sub = await cf('GET', `/accounts/${accountId}/workers/subdomain`);
    if (sub && sub.subdomain) return sub.subdomain;
  } catch { console.log('No workers.dev subdomain yet — claiming one…'); }
  const base = String(accountName || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  const candidates = [];
  if (base.length >= 3) candidates.push(base);
  candidates.push(tag, `${tag}-${crypto.randomBytes(2).toString('hex')}`);
  for (const name of [...new Set(candidates)]) {
    try {
      const created = await cf('PUT', `/accounts/${accountId}/workers/subdomain`, { subdomain: name });
      if (created && created.subdomain) { console.log(`workers.dev subdomain claimed: ${created.subdomain}.workers.dev`); return created.subdomain; }
    } catch (e) { console.log(`Subdomain "${name}" unavailable (${e.message}) — trying another…`); }
  }
  throw new Error('Could not claim a workers.dev subdomain. Create one in the dashboard (Workers & Pages → workers.dev) and re-run.');
}
async function existingReleasePath(accountId) {
  try {
    const s = await cf('GET', `/accounts/${accountId}/workers/scripts/${scriptName}/settings`);
    const b = (s.bindings || []).find((x) => x.name === 'RELEASE_PATH' && typeof x.text === 'string');
    return b ? b.text : '';
  } catch { return ''; }
}

async function main() {
  console.log(`bve wizard auto-setup ${VERSION}`);
  const account = await resolveAccount();
  const accountId = account.id;
  console.log(`Account: ${account.name || accountId}`);
  const tag = crypto.createHash('sha256').update('wizard-dns/v1:' + accountId).digest('hex').slice(0, 8);
  const subdomain = await ensureSubdomain(accountId, account.name, tag);
  const releasePath = args['release-path'] || (await existingReleasePath(accountId)) || `rel-${crypto.randomBytes(4).toString('hex')}`;
  const host = `${scriptName}.${subdomain}.workers.dev`;

  const metadata = {
    main_module: 'wizard.js',
    compatibility_date: COMPAT_DATE,
    compatibility_flags: COMPAT_FLAGS,
    bindings: [{ type: 'plain_text', name: 'RELEASE_PATH', text: releasePath }],
  };
  const code = fs.readFileSync(path.join(HERE, 'wizard.js'));
  console.log('Uploading the wizard Worker script…');
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('wizard.js', new Blob([code], { type: 'application/javascript+module' }), 'wizard.js');
  await cf('PUT', `/accounts/${accountId}/workers/scripts/${scriptName}`, form, true);
  console.log('Enabling workers.dev route…');
  await cf('POST', `/accounts/${accountId}/workers/scripts/${scriptName}/subdomain`, { enabled: true, previews_enabled: false });

  const waits = [0, 3000, 6000, 10000, 15000, 20000];
  let status = 0;
  for (let i = 0; i < waits.length; i++) {
    if (waits[i]) { console.log(`Wizard probe ${i}: HTTP ${status} — waiting for propagation…`); await sleep(waits[i]); }
    try {
      const r = await fetch(`https://${host}/`, { signal: AbortSignal.timeout(10000) });
      status = r.status;
      if (status >= 200 && status < 400) break;
    } catch { status = 0; }
  }
  if (status < 200 || status >= 400) console.log(`Warning: probe returned HTTP ${status} — DNS can lag a minute after first deploy.`);
  console.log('');
  console.log('================================================================');
  console.log('  bve wizard installed');
  console.log('================================================================');
  console.log('  Wizard URL : https://' + host + '/');
  console.log('  Release    : https://' + host + '/' + releasePath + '/latest.json');
  console.log('  Version    : ' + VERSION);
  console.log('');
  console.log('  Share the Wizard URL with people who should install their own');
  console.log('  panel. They need a Cloudflare API token (Workers Scripts:Edit +');
  console.log('  Workers KV Storage:Edit). Keep this account panel-free.');
  console.log('================================================================');
}
main().catch((e) => { console.error('\nInstall failed: ' + (e && e.message ? e.message : e)); process.exit(1); });
