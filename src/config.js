// bve — configuration model. All state lives in the single KV namespace
// (BVE_STORE) under key "config", seeded by the wizard at install time.
// Agent: Rick
import { uuidv4, randomToken } from './util.js';


export const VERSION = '1.5.9';
export const KV_KEY = 'config';
// v1.5.4 (CF-review P2-4): no hard-coded wizard host. The old constant was a
// project marker shipped in the bundle to anyone who fetched it, and the
// operator's wizard lives on their own account anyway. The update base is
// whatever the installer wrote into cfg.updateBase; an empty base means
// "updates are not configured", which the panel reports honestly instead of
// calling a stranger's host.
export const WIZARD_URL = '';
// Subscription config count (v1.3.0, wolf's pattern): 13, 23, 33, …
// (10n+3). Cap rationale (measured, CHANGELOG v1.3.0): generating 162
// configs in all four formats takes ~36 ms total and ~66 KB of Xray
// JSON, so CPU/size do not bind until far past 43; 43 is the cap
// because beyond it the extra configs are the weakest classes, client
// selector lists get unwieldy, and the sub body stays small. The
// count NEVER pads: fewer available configs than the count simply
// serves what exists, in priority order.
export const SUB_COUNT_DEFAULT = 23;
export const SUB_COUNT_MAX = 43;
// v1.5.4: hard ceiling on the clean-IP list. Subscriptions lead with these
// (each entry multiplies the descriptor set), so an unbounded list is both a
// self-DoS inside the Worker CPU budget and an "unlimited proxy" shape.
export const MAX_CLEAN_IPS = 60;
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
    // v1.5.0 — per-install, unguessable transport path segment. Panels
    // no longer share /<secure>/vless, so scanning for that shape finds
    // nothing. Subscriptions emit the same segment.
    routeSalt: randomToken(6),
    // v1.5.1 — per-install URL tokens for each protocol/transport. Paths used
    // to spell out /vless and /trojan; now they are opaque, so neither a
    // scanner nor a log reader sees a protocol name in the URLs. Legacy
    // configs without this map keep the spelled-out paths.
    routeMap: { vless: randomToken(4), trojan: randomToken(4), ss: randomToken(4), xhttp: randomToken(4), grpc: randomToken(4) },
    // v1.5.0 — capability token for /sub, /rescue, /qr and /dns-query.
    // Without it those routes 404, so a leaked or shared link does not
    // expose a live subscription endpoint.
    subToken: randomToken(12),
    // v1.5.0 — display name; the wizard sets a random one per install.
    panelName: 'panel',
    // v1.5.1 — an unknown path can answer a harmless generic page instead
    // of a 404. Ships OFF: a catch-all that returns identical 200 HTML for
    // every path is itself a fingerprint (cloaking fronts do exactly this),
    // and both reviews judged soft-404 roughly neutral for abuse detection.
    // Owners who prefer a parked-site look can flip it in Settings.
    softNotFound: false,
    jwtSecret: randomToken(36),
    adminUser: 'admin',
    adminPassSalt: '',
    adminPassHash: '',
    uuid: uuidv4(),
    trojanPassword: randomToken(20),
    ssPassword: randomToken(20),
    ssMethod: 'aes-256-gcm',
    proxyIP: '',
    // v1.5.2: NAT64 rescue is opt-in. It maps arbitrary IPv4 targets into
    // 64:ff9b::/96 so a connection can reach a v4 destination over v6 — useful
    // for a few blocked hosts, and a free extra egress shape for anything that
    // wants to look like an open relay. Off by default; the panel and the bot
    // both toggle it.
    nat64: false,
    // v1.5.4 (CF-review P2-6): destination-port allow-list for the proxy path.
    // null = any port (owner opted out); an array restricts egress to it.
    egressPorts: [...EGRESS_PORTS_DEFAULT],
    // v1.5.2: per-connection byte budget in bytes (0 = unlimited). 4 GiB is far
    // beyond normal browsing and still bounded.
    sessionCapBytes: 4 * 1024 * 1024 * 1024,
    cleanIPs: [...DEFAULT_CLEAN_IPS],
    warp: null,
    frontingDomains: ['www.speedtest.net', 'www.cloudflare.com'], // v1.5.9: SNI-fronting variety for the first clean IPs

    rescueInSub: true, // v1.5.8: rescue pair rides in every sub by default
    // v1.5.9: enable/disable Warp and Rescue in subscriptions independently
    warpEnabled: true,
    rescueEnabled: true,
    // v1.3.0 — BPB options sweep adoptions (defaults preserve v1.2 output).
    dohUpstream: 'https://cloudflare-dns.com/dns-query',
    // v1.5.1: the private DoH proxy is off until the owner enables it. It was
    // always on, which handed every install one more abuse-shaped route.
    dohEnabled: false,
    echServerName: 'cloudflare-ech.com',
    fingerprint: 'chrome',
    warpNoise: { jc: 5, jmin: 50, jmax: 100 },
    portsTls: null, // null = full ladder; otherwise a subset of PORT_LADDER_TLS
    // v1.5.0 — plain-HTTP proxy ports are OFF on fresh installs: cleartext
    // proxying is the single most abuse-shaped thing a panel can do.
    portsPlain: [],
    // v1.3.0 — in-panel updates. The token lives ONLY in this KV config
    // (single-user panel); it is never baked into the Worker code.
    updateToken: '',
    // v1.5.9 (abuse posture): empty = the docs card is not rendered at
    // all. A hardcoded public project URL linked every deployment to a
    // page describing exactly what the panel is.
    guidesUrl: '',
    // v1.5.9: the GitHub mark in the header. Only owner/repo is derived from it
    // and revealed on click — it is never emitted as an anchor/href.
    repoUrl: 'https://github.com/ILIV007/bve',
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
  // v1.5.1: a config written before 1.5.0 has no routeMap. Retrofitting the
  // stealth keys onto it would mint a subToken and a routeSalt that the
  // links already in the owner's phone do not carry — every existing client
  // would break on upgrade. Legacy installs keep the old (spelled-out)
  // routes; only fresh installs get the opaque ones.
  const legacy = cfg.routeMap === undefined && cfg.securePath !== undefined;
  const stealth = ['routeSalt', 'subToken', 'routeMap', 'softNotFound'];
  // v1.5.1: a config written before dohEnabled existed had the route live,
  // but a pre-1.5.0 config also has no subToken, and tokenOk() allows every
  // capability route when the token is absent — that would leave a DoH proxy
  // open to anyone. Keep it only where it can actually be gated.
  if (cfg.dohEnabled === undefined) cfg.dohEnabled = !!cfg.subToken;
  for (const k of ['nat64', 'dohUpstream', 'echServerName', 'fingerprint', 'frontingDomains', 'warpNoise', 'warpAttemptAt', 'rescueInSub', 'repoUrl', 'warpEnabled', 'rescueEnabled', 'portsTls', 'portsPlain', 'updateToken', 'autoUpdate', 'deploy', 'botToken', 'botSecret', 'botChatId', 'botUsername', 'botRepliedChats', 'subCount', 'cleanIPRanking', 'cleanIPRankedAt', 'lang', 'installCompleted', 'panelName', 'guidesUrl']) {
    if (cfg[k] === undefined) cfg[k] = d[k];
  }
  if (!legacy) for (const k of stealth) if (cfg[k] === undefined) cfg[k] = d[k];
  // A count above the cap (installs made when the cap was 103) is clamped
  // rather than silently ignored — otherwise the panel quietly serves 23.
  if (!validSubCount(cfg.subCount)) cfg.subCount = SUB_COUNT_MAX;
  // v1.5.9 (audit): guidesUrl lands in an href. Only http(s) is ever kept,
  // so a hand-edited KV value cannot put a javascript: URL in the page.
  if (typeof cfg.guidesUrl !== 'string' || !/^https?:\/\//i.test(cfg.guidesUrl.trim())) cfg.guidesUrl = '';
  else cfg.guidesUrl = cfg.guidesUrl.trim();
  // v1.5.9: GitHub mark in the header. Same rule: http(s) only, or absent.
  if (typeof cfg.repoUrl !== 'string' || !/^https?:\/\//i.test(cfg.repoUrl.trim())) cfg.repoUrl = '';
  else cfg.repoUrl = cfg.repoUrl.trim();
  // v1.5.2: a stored config with a wrong TYPE must not take the panel down.
  // A non-array cleanIPs used to reach (.cleanIPs || []).map() and 500 every
  // subscription and the authenticated page while QR/API kept working.
  if (!Array.isArray(cfg.cleanIPs)) cfg.cleanIPs = [...d.cleanIPs];
  if (!Array.isArray(cfg.cleanIPRanking)) cfg.cleanIPRanking = [];
  // filterLadder treats a non-array selection as "the whole ladder": a string
  // portsPlain would therefore enable every cleartext port. Fail closed.
  if (cfg.portsPlain !== undefined && cfg.portsPlain !== null && !Array.isArray(cfg.portsPlain)) cfg.portsPlain = [];
  if (cfg.portsTls !== undefined && cfg.portsTls !== null && !Array.isArray(cfg.portsTls)) cfg.portsTls = [];
  // v1.5.4b + v1.5.9 (audit): a missing egressPorts (pre-1.5.4 installs)
  // now defaults to the standard ladder — `undefined` previously became
  // `null`, which egressPortAllowed treats as "allow every port", the
  // fail-open the v1.5.4 fix was meant to close. Only an explicit null,
  // set through the panel toggle (the owner opted out of the restriction),
  // keeps the unlimited relay. Anything not a usable list becomes [] —
  // nothing dials until the owner fixes it.
  if (cfg.egressPorts === undefined) cfg.egressPorts = [...EGRESS_PORTS_DEFAULT];
  else if (cfg.egressPorts !== null) {
    if (!Array.isArray(cfg.egressPorts)) cfg.egressPorts = [];
    else cfg.egressPorts = [...new Set(cfg.egressPorts.map(Number).filter((p) => Number.isInteger(p) && p >= 1 && p <= 65535))];
  }
  // Duplicate routeMap tokens make nameOf() resolve a segment to whichever
  // kind is checked first, silently 404ing most links. Regenerate a broken
  // map instead of serving a half-dead subscription set.
  if (cfg.routeMap && typeof cfg.routeMap === 'object' && !Array.isArray(cfg.routeMap)) {
    const toks = Object.values(cfg.routeMap);
    const seen = new Set();
    let dup = false;
    for (const t of toks) { if (typeof t !== 'string' || !t || seen.has(t)) { dup = true; break; } seen.add(t); }
    if (dup) cfg.routeMap = d.routeMap;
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
    // v1.5.4: the list is multiplicative — every entry adds one descriptor per
    // protocol/transport/port combination to EVERY subscription, and the panel
    // generates those in one request inside a 10 ms CPU budget. 60 is already
    // far beyond what any client needs (the curated ADD.txt is a handful).
    if (out.length >= MAX_CLEAN_IPS) break;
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

// v1.5.4 (CF-review P2-6): a destination-port allow-list. Before this, the
// proxy path dialled any host on any port — the "unlimited relay" shape, which
// is the first thing an abuse reviewer reads. The list is what real clients
// actually use (HTTPS on the conventional alternatives); an owner who genuinely
// needs another destination can set `cfg.egressPorts = null` to opt out.
// egressPortAllowed(null) === true keeps the previous behaviour opt-in only.
export const EGRESS_PORTS_DEFAULT = Object.freeze([443, 8443, 2053, 2083, 2087, 2096, 80, 8080, 8880, 2052, 2082, 2086, 2095]);
export function egressPortAllowed(port, cfg = {}) {
  const list = cfg.egressPorts === undefined ? EGRESS_PORTS_DEFAULT : cfg.egressPorts;
  if (list === null) return true;
  if (!Array.isArray(list)) return false;
  if (!list.length) return false;
  return list.includes(Number(port));
}


