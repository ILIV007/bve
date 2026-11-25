// bve — configuration model. All state lives in the single KV namespace
// (BVE_STORE) under key "config", seeded by the wizard at install time.
// Agent: Rick
import { uuidv4, randomToken } from './util.js';

export const VERSION = '1.4.2';
export const KV_KEY = 'config';
// The hosted wizard doubles as the public update source (the GitHub
// repo is private): panels fetch the release manifest + bundle from it.
export const WIZARD_URL = 'https://bve-wizard.ilibve.workers.dev';
// Subscription config count (v1.3.0, wolf's pattern): 13, 23, 33, …
// (10n+3). Cap rationale (measured, CHANGELOG v1.3.0): generating 162
// configs in all four formats takes ~36 ms total and ~66 KB of Xray
// JSON, so CPU/size do not bind until far past 103; 103 is the cap
// because beyond it the extra configs are the weakest classes, client
// selector lists get unwieldy, and the sub body passes ~40 KB. The
// count NEVER pads: fewer available configs than the count simply
// serves what exists, in priority order.
export const SUB_COUNT_DEFAULT = 23;
export const SUB_COUNT_MAX = 103;
export function validSubCount(v) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 13 && n <= SUB_COUNT_MAX && n % 10 === 3 ? n : null;
}
export function subCountOptions() {
  const out = [];
  for (let n = 13; n <= SUB_COUNT_MAX; n += 10) out.push(n);
  return out;
}
export const PORT_LADDER_TLS = [443, 8443, 2053, 2083, 2087, 2096];
export const PORT_LADDER_PLAIN = [80, 8080, 8880, 2052, 2082, 2086, 2095];
// Curated Cloudflare anycast addresses for clean-IP fronting (v1.2.0).
// The first two are FIELD-PROVEN from Iran/ADSL (wolf's test, 2026-11-20:
// the only two configs that connected on ADSL were Trojan WS+TLS :443 via
// these addresses); the rest are well-known addresses inside Cloudflare's
// published anycast ranges (104.16.0.0/13, 172.64.0.0/13, 188.114.96.0/20,
// 162.158.0.0/15). Order matters: subscriptions lead with these, and the
// rescue subscription uses the first entries.
export const DEFAULT_CLEAN_IPS = [
  '172.67.190.1', '188.114.99.1',
  '104.16.132.229', '104.17.148.22', '172.64.145.1', '104.21.24.1',
  '188.114.97.1', '162.159.36.1',
];
export const SS_METHODS = ['aes-128-gcm', 'aes-256-gcm'];

export function defaultConfig() {
  return {
    version: VERSION,
    securePath: randomToken(16),
    jwtSecret: randomToken(36),
    adminUser: 'admin',
    adminPassSalt: '',
    adminPassHash: '',
    uuid: uuidv4(),
    trojanPassword: randomToken(20),
    ssPassword: randomToken(20),
    ssMethod: 'aes-256-gcm',
    proxyIP: '',
    nat64: true,
    cleanIPs: [...DEFAULT_CLEAN_IPS],
    warp: null,
    // v1.3.0 — BPB options sweep adoptions (defaults preserve v1.2 output).
    dohUpstream: 'https://cloudflare-dns.com/dns-query',
    echServerName: 'cloudflare-ech.com',
    fingerprint: 'chrome',
    warpNoise: { jc: 5, jmin: 50, jmax: 100 },
    portsTls: null, // null = full ladder; otherwise a subset of PORT_LADDER_TLS
    portsPlain: null,
    // v1.3.0 — in-panel updates. The token lives ONLY in this KV config
    // (single-user panel); it is never baked into the Worker code.
    updateToken: '',
    autoUpdate: false,
    // Filled by the wizard at install: {target:'worker'|'pages',
    // accountId, project?} — the panel needs it to re-upload itself.
    deploy: null,
    // v1.3.0 — Telegram bot (BPB-style subscription delivery).
    botToken: '',
    botSecret: '',
    botChatId: null,
    botUsername: '',
    // v1.4.1 — chats the bot has already refused once (stranger-reply
    // policy in bot.js). Bounded to 200 entries, oldest evicted first.
    botRepliedChats: [],
    // v1.3.0 — subscription config count + the owner's own measured
    // clean-IP ranking (browser speed test in the Clean IP tab).
    subCount: SUB_COUNT_DEFAULT,
    cleanIPRanking: null, // [{address, ms}] ascending, from the speed test
    cleanIPRankedAt: '',
    // v1.4.0 — UI language (en|fa|ar|ru|zh|es|tr|de|fr), persisted in
    // this config; fa/ar render RTL. installCompleted is set by the
    // wizard only at the very end of a successful install (v1.4.0,
    // lost-password fix): a config without it means the install never
    // finished, so the next run regenerates + shows the password.
    lang: 'en',
    installCompleted: false,
    createdAt: new Date().toISOString(),
  };
}

// Fill v1.3.0 fields on configs seeded by older wizards, without
// touching any secret or user setting already present.
export function applyDefaults(cfg) {
  const d = defaultConfig();
  for (const k of ['dohUpstream', 'echServerName', 'fingerprint', 'warpNoise', 'portsTls', 'portsPlain', 'updateToken', 'autoUpdate', 'deploy', 'botToken', 'botSecret', 'botChatId', 'botUsername', 'botRepliedChats', 'subCount', 'cleanIPRanking', 'cleanIPRankedAt', 'lang', 'installCompleted']) {
    if (cfg[k] === undefined) cfg[k] = d[k];
  }
  return cfg;
}

let cache = { value: null, at: 0 };
export async function loadConfig(env, force = false) {
  const now = Date.now();
  if (!force && cache.value && now - cache.at < 30_000) return cache.value;
  const raw = await env.BVE_STORE.get(KV_KEY);
  if (!raw) return null;
  cache = { value: applyDefaults(JSON.parse(raw)), at: now };
  return cache.value;
}
export async function saveConfig(env, cfg, opts = {}) {
  // v1.4.1: the KV put happens BEFORE the in-memory cache is updated —
  // a failed put used to leave the cache ahead of KV. Note the cache is
  // still per-isolate: other isolates keep serving the previous config
  // for up to the 30s loadConfig TTL. That cross-isolate staleness is
  // inherent to the cache, not something a save can fix.
  //
  // v1.4.2 (H1): the guard. A stale isolate whose 30s cache still holds
  // the pre-rotation jwtSecret used to write that old secret back to KV
  // on any saveConfig, permanently reviving a session the password
  // change had killed. Approach chosen: a secret-generation check on
  // save, not a re-read + re-verify of the JWT before every save —
  // the check lives in this one place, so no call site can forget it,
  // and it cannot break the settings/password flows (it compares
  // against the secret the request authenticated with, not the secret
  // the request is about to write). When opts.expectedJwtSecret is
  // given, the fresh KV value is re-read (bypassing the cache) and the
  // save aborts unless KV's jwtSecret still equals the one the request
  // authenticated against. A password change passes: it authenticated
  // against the old secret, KV still holds the old secret, and the new
  // secret is what gets written. Any other save from a stale isolate
  // after a rotation throws instead of reviving the dead secret. The
  // caller (index.js) turns the throw into a 401 — the owner just logs
  // in again. Callers without opts (no JWT auth involved) keep the old
  // unguarded behaviour.
  if (opts.expectedJwtSecret !== undefined && env && env.BVE_STORE) {
    let raw = null;
    try { raw = await env.BVE_STORE.get(KV_KEY); } catch { raw = null; }
    if (raw) {
      let stored = null;
      try { stored = JSON.parse(raw); } catch { stored = null; }
      if (stored && typeof stored.jwtSecret === 'string' && stored.jwtSecret !== opts.expectedJwtSecret) {
        throw new Error('stale config: jwtSecret rotated — refusing to save');
      }
    }
  }
  await env.BVE_STORE.put(KV_KEY, JSON.stringify(cfg));
  cache = { value: cfg, at: Date.now() };
}
export function invalidateConfigCache() { cache = { value: null, at: 0 }; }

// Parse the ADD.txt-style clean-IP list: one `IP:port#remark` per line,
// port and remark optional. Returns [{address, port, remark}].
export function parseCleanIPList(text) {
  const out = [];
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const [addrPart, ...remarkParts] = line.split('#');
    const remark = remarkParts.join('#').trim();
    const token = addrPart.trim();
    let address = null;
    let portStr = null;
    const bracket = token.match(/^\[([0-9a-fA-F:]+)\](?::(\d{1,5}))?$/);
    if (bracket) {
      address = bracket[1];
      portStr = bracket[2] || null;
    } else {
      const colons = (token.match(/:/g) || []).length;
      if (colons === 1) {
        const idx = token.indexOf(':');
        address = token.slice(0, idx);
        portStr = token.slice(idx + 1);
        if (!/^\d{1,5}$/.test(portStr)) continue;
      } else if (colons === 0) {
        address = token;
      } else {
        address = token; // bare IPv6 literal, no port
        if (!/^[0-9a-fA-F:]+$/.test(address)) continue;
      }
    }
    // Reject anything that is not an IP literal or a plain hostname token.
    if (!address || (!/^[0-9a-fA-F.:-]+$/.test(address) && !/^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$/.test(address))) continue;
    if (/\.\./.test(address) || address.startsWith('.') || address.endsWith('.')) continue;
    const port = portStr ? Number(portStr) : null;
    if (port !== null && (port < 1 || port > 65535)) continue;
    out.push({ address, port, remark });
  }
  return out;
}
export function cleanIPListToText(list) {
  return (list || []).map((e) => (typeof e === 'string' ? e : `${e.address}${e.port ? ':' + e.port : ''}${e.remark ? '#' + e.remark : ''}`)).join('\n');
}
// Normalise stored clean IPs (strings or objects) to entry objects.
export function cleanIPEntries(cfg) {
  return (cfg.cleanIPs || []).map((e) => (typeof e === 'string' ? parseCleanIPList(e)[0] : e)).filter(Boolean);
}

// Clean-IP entries ordered for subscription generation (v1.3.0): when
// the owner has run the in-panel browser speed test, entries measured
// from THEIR network lead (fastest first — the true vantage point for
// ADSL); unmeasured entries keep their curated relative order after
// the measured ones. Without a ranking this is the curated order.
export function orderedCleanIPEntries(cfg) {
  const entries = cleanIPEntries(cfg);
  const ranking = Array.isArray(cfg.cleanIPRanking) ? cfg.cleanIPRanking : null;
  if (!ranking || !ranking.length) return entries;
  const ms = new Map(ranking.filter((r) => r && typeof r.address === 'string' && Number.isFinite(r.ms)).map((r) => [r.address, r.ms]));
  if (!ms.size) return entries;
  return entries
    .map((e, i) => ({ e, i, t: ms.has(e.address) ? ms.get(e.address) : null }))
    .sort((a, b) => (a.t === null ? 1 : 0) - (b.t === null ? 1 : 0) || (a.t !== null && b.t !== null ? a.t - b.t : 0) || a.i - b.i)
    .map((x) => x.e);
}
