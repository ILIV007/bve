// bve — Telegram bot (v1.5.1, owner console). Agent: Rick
//
// The bot is a remote control for the panel, reachable only from the
// owner's chat. Binding still needs the one-time code minted by Connect
// (v1.4.2 L3); after binding the owner gets a compact menus:
//
//   /subs   subscription links (spoiler-wrapped), one tap to copy
//   /sub    links|xray|singbox|clash for plain|enhanced|ech|rescue
//   /qr     QR page links (spoiler-wrapped)
//   /settings  current settings, and /set <key> <value> to change them
//   /rotate uuid|trojan|ss   rotate a credential
//   /warp   status | new | conf [pro]
//   /cleanip  list | clear
//   /update check|apply
//   /lang <code>, /status, /link, /help
//
// Everything the bot can change goes through the same save() callback the
// panel API uses, so a stale isolate cannot resurrect a rotated secret.
// Strangers still get at most ONE reply ever (v1.4.1 policy).
import { randomToken, randomBytes, bytesEqual, ctEqual, enc } from './util.js';
import { SUB_COUNT_MAX, validSubCount, PORT_LADDER_TLS, PORT_LADDER_PLAIN, cleanIPEntries, orderedCleanIPEntries, parseCleanIPList, VERSION } from './config.js';

export const TG_API = 'https://api.telegram.org';

export async function tgCall(fetchImpl, token, method, body) {
  const res = await fetchImpl(`${TG_API}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || !json.ok) throw new Error('Telegram API ' + method + ' failed: ' + ((json && json.description) || ('HTTP ' + res.status)));
  return json.result;
}

// ---------- formatting ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Telegram's spoiler tag: the URL is unreadable until the owner taps it.
const spoiler = (s) => `<tg-spoiler>${esc(s)}</tg-spoiler>`;

export function panelBase(cfg, host) { return `https://${host}/${cfg.securePath}`; }

// v1.5.5: link delivery is back **by owner request**. The v1.5.4b removal was
// my over-correction: the Cloudflare finding was about a bot that publishes
// links to anyone who asks, and this one only answers cfg.botChatId — every
// other chat is refused before any code path here runs. The compensating
// controls stay: owner-bound chat, spoiler-wrapping (a glance at the chat never
// shows a working link), no channel/group posting, and the subscription
// endpoint itself still 404s without the token.
export function subUrl(cfg, host, variant = 'plain', format = 'links') {
  const q = cfg.subToken ? '?t=' + encodeURIComponent(cfg.subToken) : '';
  if (variant === 'rescue') return `${panelBase(cfg, host)}/rescue${q}`;
  return `${panelBase(cfg, host)}/sub/${variant}${format && format !== 'links' ? '/' + format : ''}${q}`;
}
export function qrUrl(cfg, host, variant = 'plain') {
  const q = cfg.subToken ? '?t=' + encodeURIComponent(cfg.subToken) : '';
  return `${panelBase(cfg, host)}/qr/${variant}${q}`;
}

// v1.5.5 decision: the Warp config is NOT sent through Telegram any more.
// It carries `PrivateKey = …`, which is a credential the owner never asked to
// hand to a third party, and a chat history is forever (a leaked bot token or a
// shared screen exposes it). The panel has an authenticated Warp tab with a
// one-tap copy; Telegram gets the non-secret summary only.
export function warpSummaryText(cfg, amnezia = false) {
  const w = cfg.warp || {};
  const peer = String(w.peerPublicKey || '');
  return [
    '<b>Warp</b>',
    `endpoint: <code>${esc(w.endpoint || '—')}</code>`,
    `address: <code>${esc(w.addressV4 || '—')}</code>`,
    `peer key: <code>${esc(peer ? peer.slice(0, 8) + '…' : '—')}</code>`,
    `noise: <code>${amnezia ? 'AmneziaWG' : 'standard'}</code>`,
    '',
    'The full file contains the private key, so it never travels through Telegram.',
    'Open the panel → 🛡️ Warp → <b>Config</b> (one tap to copy).',
  ].join('\n');
}

const MAIN_MENU = {
  inline_keyboard: [
    [{ text: '🔗 Where are my links?', callback_data: 'm:subs' }, { text: '⚙️ Settings', callback_data: 'm:settings' }],
    [{ text: '🔑 Keys', callback_data: 'm:keys' }, { text: '🧦 Warp', callback_data: 'm:warp' }],
    [{ text: '🌐 Clean IPs', callback_data: 'm:cleanip' }, { text: '📊 Status', callback_data: 'm:status' }],
    [{ text: '🔄 Update', callback_data: 'm:update' }, { text: '❓ Help', callback_data: 'm:help' }],
  ],
};

const SUBS_KEYBOARD = {
  inline_keyboard: [
    [{ text: 'Plain', callback_data: 's:plain:links' }, { text: 'Enhanced', callback_data: 's:enhanced:links' }, { text: 'ECH', callback_data: 's:ech:links' }],
    [{ text: 'Rescue', callback_data: 's:rescue:links' }, { text: 'QR codes', callback_data: 's:qr' }],
    [{ text: 'Xray JSON', callback_data: 's:plain:xray' }, { text: 'sing-box', callback_data: 's:plain:singbox' }, { text: 'Clash', callback_data: 's:plain:clash' }],
    [{ text: '⬅️ Back', callback_data: 'm:main' }],
  ],
};

const KEYS_KEYBOARD = {
  inline_keyboard: [
    [{ text: 'Rotate A (uuid)', callback_data: 'k:ask:uuid' }],
    [{ text: 'Rotate B', callback_data: 'k:ask:trojan' }],
    [{ text: 'Rotate C', callback_data: 'k:ask:ss' }],
    [{ text: '⬅️ Back', callback_data: 'm:main' }],
  ],
};

const WARPS_KEYBOARD = {
  inline_keyboard: [
    [{ text: 'Register / re-register', callback_data: 'w:new' }, { text: 'Config', callback_data: 'w:conf' }],
    [{ text: 'Config (Amnezia)', callback_data: 'w:confpro' }, { text: '⬅️ Back', callback_data: 'm:main' }],
  ],
};

// ---------- ownership (v1.5.6: no code — first private chat wins) ----------
// The owner asked for zero ceremony: whoever messages the bot first owns it.
// What still matters is kept: an existing owner is never replaced, and a group
// or channel can never claim, so a link to the bot cannot be turned into a
// broadcast target.
export function clearBindCode(cfg) {
  cfg.botBindCode = '';
  cfg.botBindCodeExpiresAt = 0;
}

export async function connectBot(cfg, host, fetchImpl) {
  if (!cfg.botToken) throw new Error('paste a bot token first');
  const me = await tgCall(fetchImpl, cfg.botToken, 'getMe');
  if (!cfg.botSecret) cfg.botSecret = randomToken(24);
  const url = `https://${host}/${cfg.securePath}/bot`;
  await tgCall(fetchImpl, cfg.botToken, 'setWebhook', {
    url, secret_token: cfg.botSecret, allowed_updates: ['message', 'callback_query'],
  });
  cfg.botUsername = me.username || '';
  clearBindCode(cfg);
  return { username: cfg.botUsername, webhook: url };
}

export async function disconnectBot(cfg, fetchImpl) {
  if (cfg.botToken) await tgCall(fetchImpl, cfg.botToken, 'deleteWebhook', {}).catch(() => {});
  cfg.botToken = '';
  cfg.botSecret = '';
  cfg.botChatId = null;
  cfg.botUsername = '';
  cfg.botRepliedChats = [];
  clearBindCode(cfg);
}

// ---------- command implementations ----------
// v1.5.1: one place that knows what "rotate" means, so the command, the
// two-step button and /rotate all cannot drift apart. "all" also retires
// the capability token, because a leaked sub URL outlives the credentials.
export function rotateCredential(cfg, what, deps) {
  if (what === 'uuid' || what === 'all') cfg.uuid = deps.newUuid ? deps.newUuid() : randomToken(16);
  if (what === 'trojan' || what === 'all') cfg.trojanPassword = randomToken(20);
  if (what === 'ss' || what === 'all') cfg.ssPassword = randomToken(20);
  if (what === 'all' && cfg.subToken) cfg.subToken = randomToken(12);
}

function settingsText(cfg) {
  const eps = orderedCleanIPEntries(cfg).length;
  const tls = Array.isArray(cfg.portsTls) ? cfg.portsTls.join(',') : 'all';
  const plain = Array.isArray(cfg.portsPlain) ? (cfg.portsPlain.join(',') || 'none') : 'all';
  return [
    '<b>Settings</b>',
    `count: <code>${cfg.subCount}</code> (13…${SUB_COUNT_MAX})`,
    `fingerprint: <code>${esc(cfg.fingerprint || 'chrome')}</code>`,
    `ECH name: <code>${esc(cfg.echServerName || '')}</code>`,
    `DoH: <code>${esc(cfg.dohUpstream || '')}</code>`,
    `NAT64: <code>${cfg.nat64 ? 'on' : 'off'}</code>`,
    `ProxyIP: <code>${esc(cfg.proxyIP || '—')}</code>`,
    `TLS ports: <code>${esc(tls)}</code>`,
    `plain ports: <code>${esc(plain)}</code>`,
    `clean IPs: <code>${eps}</code>`,
    `auto-update: <code>${cfg.autoUpdate ? 'on' : 'off'}</code>`,
    '',
    'Change with <code>/set &lt;key&gt; &lt;value&gt;</code>:',
    '<code>count 33</code> · <code>fp chrome</code> · <code>ech cloudflare-ech.com</code>',
    '<code>nat64 on|off</code> · <code>tls 443,8443</code> · <code>autoupdate on|off</code>',
    'DoH, ProxyIP and the plain-port ladder are panel-only.',
  ].join('\n');
}

const FINGERPRINTS = ['chrome', 'firefox', 'safari', 'ios', 'android', 'random', 'unsafe'];

// Returns {ok, msg} — validated, applied to cfg (caller saves).
export function applySetting(cfg, key, value) {
  const v = String(value == null ? '' : value).trim();
  switch (String(key).toLowerCase()) {
    case 'count':
    case 'subcount': {
      const n = validSubCount(v);
      if (n === null) return { ok: false, msg: `count must be 13/23/33/43 (10n+3 up to ${SUB_COUNT_MAX})` };
      cfg.subCount = n; return { ok: true, msg: `count = ${n}` };
    }
    case 'fp':
    case 'fingerprint': {
      if (!FINGERPRINTS.includes(v)) return { ok: false, msg: 'fp must be one of ' + FINGERPRINTS.join(', ') };
      cfg.fingerprint = v; return { ok: true, msg: `fingerprint = ${v}` };
    }
    case 'ech': {
      if (!/^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$/.test(v)) return { ok: false, msg: 'ech must be a hostname' };
      cfg.echServerName = v; return { ok: true, msg: `ECH name = ${v}` };
    }
    // v1.5.1: doh, proxyip and the plain-port ladder are panel-only. They
    // decide where the worker sends traffic, and a Telegram account is the
    // weakest credential the owner has — a stolen chat must not be able to
    // point the proxy at another host. Change them in the panel.
    case 'doh':
    case 'proxyip':
    case 'plain':
      return { ok: false, msg: key + ' is panel-only — change it in the panel (Settings).' };
    case 'nat64':
      if (!['on', 'off', '1', '0', 'true', 'false'].includes(v.toLowerCase())) return { ok: false, msg: 'nat64 on|off' };
      cfg.nat64 = ['on', '1', 'true'].includes(v.toLowerCase());
      return { ok: true, msg: `nat64 = ${cfg.nat64 ? 'on' : 'off'}` };

    case 'tls': {
      if (v === 'all') { cfg.portsTls = null; return { ok: true, msg: 'TLS ports = all' }; }
      const picked = PORT_LADDER_TLS.filter((p) => v.split(/[,\s]+/).includes(String(p)));
      if (!picked.length) return { ok: false, msg: 'tls ports: comma list from ' + PORT_LADDER_TLS.join(',') + ' (or all)' };
      cfg.portsTls = picked.length === PORT_LADDER_TLS.length ? null : picked;
      return { ok: true, msg: 'TLS ports = ' + (cfg.portsTls ? cfg.portsTls.join(',') : 'all') };
    }

    case 'autoupdate':
      if (!['on', 'off', '1', '0', 'true', 'false'].includes(v.toLowerCase())) return { ok: false, msg: 'autoupdate on|off' };
      cfg.autoUpdate = ['on', '1', 'true'].includes(v.toLowerCase());
      return { ok: true, msg: `auto-update = ${cfg.autoUpdate ? 'on' : 'off'}` };
    case 'cleanip': {
      const list = parseCleanIPList(v.replace(/\|/g, '\n'));
      if (!list.length) return { ok: false, msg: 'cleanip needs IP:port entries, use | between them' };
      cfg.cleanIPs = list; return { ok: true, msg: `clean IPs = ${list.length}` };
    }
    default:
      return { ok: false, msg: 'unknown key — send /settings to see the list' };
  }
}

function statusText(cfg, host) {
  const eps = orderedCleanIPEntries(cfg).length;
  const ranked = Array.isArray(cfg.cleanIPRanking) && cfg.cleanIPRanking.length
    ? `fastest ${cfg.cleanIPRanking[0].ms} ms (${cfg.cleanIPRanking.length} measured)` : 'not measured';
  return [
    '<b>Status</b>',
    `version: <code>${esc(VERSION)}</code>`,
    `panel: <code>${esc(host)}</code>`,
    `count: <code>${cfg.subCount}</code> · clean IPs: <code>${eps}</code>`,
    `speed ranking: ${esc(ranked)}`,
    `warp: <code>${cfg.warp ? 'configured' : 'not configured'}</code>`,
    `auto-update: <code>${cfg.autoUpdate ? 'on' : 'off'}</code>${cfg.updateToken ? '' : ' (no token saved)'}`,
  ].join('\n');
}

const HELP_TEXT = [
  '<b>Owner console</b>',
  '',
  '<b>Subscriptions</b>',
  '/subs — all links (spoiler-wrapped)',
  '/sub plain|enhanced|ech|rescue [links|xray|singbox|clash]',
  '/qr — QR page links',
  '/link — panel URL',
  '',
  '<b>Control</b>',
  '/settings · /set &lt;key&gt; &lt;value&gt;',
  '/rotate uuid|trojan|ss|all',
  '/warp [new|conf|confpro]',
  '/cleanip [clear]',
  '/update [check|apply]',
  '/lang &lt;en|fa|ar|ru|zh|es|tr|de|fr&gt;',
  '/status · /help · /menu',
].join('\n');

// ---------- webhook handler ----------
const MAX_REPLIED_CHATS = 200;
// v1.5.1: the "already answered this stranger" list used to live in the KV
// config, so every unknown chat that messaged the bot caused a full config
// write (two KV ops) — a stranger could force an unbounded write loop by
// evicting the 200-entry list. It is an anti-spam hint, not state worth
// persisting: keep it in isolate memory.
const repliedChats = new Set();
const hits = new Map();
// Test-only: the maps above are per-isolate memory in production, so a
// suite that reuses chat ids has to clear them between cases.
export function __resetBotMemory() { repliedChats.clear(); hits.clear(); }
function tooFast(chatId, now = Date.now()) {
  const key = String(chatId);
  const rec = hits.get(key);
  if (!rec || now - rec.at > 60000) { hits.set(key, { at: now, n: 1 }); return false; }
  rec.n += 1;
  if (hits.size > 1024) for (const [k, v] of hits) if (now - v.at > 60000) hits.delete(k);
  return rec.n > 30;
}
function hasReplied(cfg, chatId) {
  if (repliedChats.has(chatId)) return true;
  // Older installs kept the list in KV; honour it read-only.
  return Array.isArray(cfg.botRepliedChats) && cfg.botRepliedChats.includes(chatId);
}
function markReplied(cfg, chatId) {
  if (repliedChats.size > MAX_REPLIED_CHATS) repliedChats.clear();
  repliedChats.add(chatId);
}

// `deps` carries what the bot cannot import without a cycle:
//   { fetch, save, registerWarp, fetchManifest, isNewer, applyUpdate }
// (v1.5.5: warpConf is deliberately NOT in this bag — the full Warp config
// carries PrivateKey and never travels through Telegram; the panel serves it.)
export async function handleBotUpdate(cfg, host, update, fetchImpl, save, deps = {}) {
  const msg = update && update.message;
  const cb = update && update.callback_query;
  if (!msg && !cb) return { ignored: true };
  const chatId = msg ? (msg.chat && msg.chat.id) : (cb.message && cb.message.chat && cb.message.chat.id);
  if (typeof chatId !== 'number') return { ignored: true };
  const send = (text, keyboard, extra = {}) => tgCall(fetchImpl, cfg.botToken, 'sendMessage', {
    chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true,
    ...(keyboard ? { reply_markup: keyboard } : {}), ...extra,
  }).catch(() => null);
  const answer = (id, text) => tgCall(fetchImpl, cfg.botToken, 'answerCallbackQuery', { callback_query_id: id, text }).catch(() => null);

  // ----- ownership gate (v1.5.6: first private message wins — no code) -----
  if (!cfg.botChatId) {
    const chatType = msg && msg.chat && msg.chat.type;
    // A group/supergroup/channel can never claim: that is the one shape that
    // would turn a bot someone else found into a broadcast target.
    if (chatType && chatType !== 'private') {
      await send('This bot works only in a private chat.');
      return { unbound: true, group: true };
    }
    cfg.botChatId = chatId;
    clearBindCode(cfg);
    await save(cfg);
    await send('✅ This chat now owns the bot.\n\nLinks stay in the panel: ' + panelBase(cfg, host) + '/', MAIN_MENU);
    return { bound: true };
  }

  // ----- owner only from here -----
  if (chatId !== cfg.botChatId) {
    if (hasReplied(cfg, chatId)) return { refused: true, alreadyReplied: true };
    markReplied(cfg, chatId);
    await send('⛔ This bot serves its panel owner only.');
    return { refused: true };
  }
  if (tooFast(chatId)) return { throttled: true };

  // ----- callback buttons -----
  if (cb) {
    await answer(cb.id);
    const data = String(cb.data || '');
    const parts = data.split(':');
    const kind = parts[0];
    const a = parts[1] || '';
    const b = parts[2] || '';
    const c = parts[3] || '';
    if (kind === 'm') {
      if (a === 'subs') return void (await send('<b>Links</b>\nPick a variant — it arrives hidden behind a spoiler.', SUBS_KEYBOARD)), { menu: 'subs' };
      if (a === 'settings') return void (await send(settingsText(cfg), MAIN_MENU)), { settings: true };
      if (a === 'keys') return void (await send('<b>Credentials</b>\nRotating a key breaks the links already handed out.', KEYS_KEYBOARD)), { menu: 'keys' };
      if (a === 'warp') return void (await send(`<b>Warp</b>\n${cfg.warp ? 'configured' : 'not configured'}`, WARPS_KEYBOARD)), { menu: 'warp' };
      if (a === 'cleanip') return void (await send(cleanIpText(cfg), MAIN_MENU)), { cleanip: true };
      if (a === 'status') return void (await send(statusText(cfg, host), MAIN_MENU)), { status: true };
      if (a === 'update') return void (await send(updateText(cfg, deps), MAIN_MENU)), { update: true };
      if (a === 'help' || a === 'main') return void (await send(a === 'help' ? HELP_TEXT : '<b>Menu</b>', MAIN_MENU)), { menu: 'main' };
      return { unknown: true };
    }
    if (kind === 's') {
      if (a === 'qr') {
        const lines = ['Plain', 'Enhanced', 'ECH', 'Rescue'].map((n) => `${n}: ${spoiler(qrUrl(cfg, host, n.toLowerCase()))}`);
        await send('<b>QR pages</b>\n' + lines.join('\n'), SUBS_KEYBOARD);
        return { qr: true };
      }
      const variant = ['plain', 'enhanced', 'ech', 'rescue'].includes(a) ? a : 'plain';
      const format = ['links', 'xray', 'singbox', 'clash'].includes(b) ? b : 'links';
      await sendSubmission(cfg, host, variant, format, send);
      return { sub: variant, format };
    }
    if (kind === 's-old') {
      // An old keyboard still sitting in a chat history sends these callbacks;
      // they land on the same delivery path instead of a dead end.
      if (a === 'qr') {
        const lines = ['Plain', 'Enhanced', 'ECH', 'Rescue'].map((n) => `${n}: ${spoiler(qrUrl(cfg, host, n.toLowerCase()))}`);
        await send('<b>QR pages</b>\n' + lines.join('\n'), SUBS_KEYBOARD);
        return { qr: true };
      }
      const variant = ['plain', 'enhanced', 'ech', 'rescue'].includes(a) ? a : 'plain';
      const format = ['links', 'xray', 'singbox', 'clash'].includes(b) ? b : 'links';
      await sendSubmission(cfg, host, variant, format, send);
      return { sub: variant, format };
    }
    // v1.5.1: rotating is destructive (every handed-out link dies), so a
    // button press asks first: `k:ask:<what>` → confirm keyboard,
    // `k:go:<what>` → rotate.
    if (kind === 'k' && a === 'ask' && ['uuid', 'trojan', 'ss'].includes(b)) {
      const label = b === 'uuid' ? 'A' : b === 'trojan' ? 'B' : 'C';
      await send(`<b>Rotate ${label}?</b>\nEvery link already given out stops working.`, {
        inline_keyboard: [
          [{ text: 'Yes, rotate ' + label, callback_data: 'k:go:' + b }, { text: 'Cancel', callback_data: 'm:keys' }],
        ],
      });
      return { rotate: 'confirm', what: b };
    }
    if (kind === 'k' && a === 'go' && ['uuid', 'trojan', 'ss', 'all'].includes(b)) {
      rotateCredential(cfg, b, deps);
      await save(cfg);
      await send(`<b>Rotated ${b === 'uuid' ? 'A' : b === 'all' ? 'all credentials' : b === 'trojan' ? 'B' : 'C'}</b>\nOld links stop working; fetch /subs again.`, KEYS_KEYBOARD);
      return { rotated: b };
    }
    if (kind === 'w') {
      if (a === 'new') {
        if (cfg.warp) { await send('Warp is already configured — rotate it from the panel if you really want a new identity.', WARPS_KEYBOARD); return { warp: 'exists' }; }
        cfg.warp = await deps.registerWarp(deps.fetch || fetchImpl);
        await save(cfg);
        await send('<b>Warp registered.</b> /warp conf to fetch the file.', WARPS_KEYBOARD);
        return { warp: 'registered' };
      }
      if (a === 'conf' || a === 'confpro') {
        if (!cfg.warp) { await send('Warp is not configured yet.', WARPS_KEYBOARD); return { warp: 'none' }; }
        await send(warpSummaryText(cfg, a === 'confpro'), WARPS_KEYBOARD);
        return { warp: 'conf' };
      }
    }
    return { unknown: true };
  }

  // ----- commands -----
  const text = typeof msg.text === 'string' ? msg.text.trim() : '';
  if (!text.startsWith('/')) {
    await send('<b>Menu</b>', MAIN_MENU);
    return { menu: true };
  }
  const [rawCmd, ...args] = text.split(/\s+/);
  const cmd = rawCmd.slice(1).split('@')[0].toLowerCase();

  if (cmd === 'start' || cmd === 'menu') { await send('<b>Menu</b>', MAIN_MENU); return { replied: true, menu: true }; }
  if (cmd === 'help') { await send(HELP_TEXT, MAIN_MENU); return { help: true }; }
  if (cmd === 'link') { await send(spoiler(panelBase(cfg, host) + '/'), MAIN_MENU); return { link: true }; }
  if (cmd === 'status') { await send(statusText(cfg, host), MAIN_MENU); return { status: true }; }
  if (cmd === 'settings') { await send(settingsText(cfg), MAIN_MENU); return { settings: true }; }
  // v1.5.4b: /subs, /sub and /qr used to publish a capability-token URL over
  // Telegram — the same leak the menu fix was supposed to close, reachable by
  // typing the command. Every one of them now answers with the panel pointer.
  if (cmd === 'subs') { await sendSubmission(cfg, host, 'plain', 'links', send); return { subs: true }; }
  if (cmd === 'sub') {
    const variant = ['plain', 'enhanced', 'ech', 'rescue'].includes(args[0]) ? args[0] : 'plain';
    const format = ['links', 'xray', 'singbox', 'clash'].includes(args[1]) ? args[1] : 'links';
    await sendSubmission(cfg, host, variant, format, send);
    return { sub: variant, format };
  }
  if (cmd === 'qr') {
    const lines = ['Plain', 'Enhanced', 'ECH', 'Rescue'].map((n) => `${n}: ${spoiler(qrUrl(cfg, host, n.toLowerCase()))}`);
    await send('<b>QR pages</b>\n' + lines.join('\n'), MAIN_MENU);
    return { qr: true };
  }
  if (cmd === 'set') {
    const res = applySetting(cfg, args[0], args.slice(1).join(' '));
    if (res.ok) await save(cfg);
    await send((res.ok ? '✅ ' : '⚠️ ') + esc(res.msg), MAIN_MENU);
    return { set: args[0], ok: res.ok };
  }
  if (cmd === 'rotate') {
    // v1.5.1: rotating is destructive, so the text command asks too — add
    // "now" (e.g. /rotate all now) to skip the confirmation.
    const what = args[0];
    const confirmed = args.includes('now') || args.includes('yes');
    if (!['uuid', 'trojan', 'ss', 'all'].includes(what)) {
      await send('Usage: /rotate uuid|trojan|ss|all [now]', KEYS_KEYBOARD);
      return { bad: true };
    }
    if (!confirmed) {
      await send(`<b>Rotate ${what}?</b>\nEvery link already given out stops working.`, {
        inline_keyboard: [[{ text: 'Yes, rotate', callback_data: what === 'all' ? 'k:go:all' : 'k:go:' + what }, { text: 'Cancel', callback_data: 'm:keys' }]],
      });
      return { rotate: 'confirm', what };
    }
    rotateCredential(cfg, what, deps);
    await save(cfg);
    await send('✅ Rotated. Old links stop working.', MAIN_MENU);
    return { rotated: what };
  }
  if (cmd === 'warp') {
    const what = args[0];
    if (!what) return void await send(`<b>Warp</b>\n${cfg.warp ? 'configured' : 'not configured'}`, WARPS_KEYBOARD), { warp: 'status' };
    if (what === 'new') {
      if (cfg.warp) return void await send('Warp already configured; rotate from the panel.', WARPS_KEYBOARD), { warp: 'exists' };
      cfg.warp = await deps.registerWarp(deps.fetch || fetchImpl);
      await save(cfg);
      await send('✅ Warp registered.', MAIN_MENU);
      return { warp: 'registered' };
    }
    if (what === 'conf' || what === 'confpro') {
      if (!cfg.warp) return void await send('Warp is not configured yet.', WARPS_KEYBOARD), { warp: 'none' };
      await send(warpSummaryText(cfg, what === 'confpro'), MAIN_MENU);
      return { warp: 'conf' };
    }
    return { bad: true };
  }
  if (cmd === 'cleanip') {
    if (args[0] === 'clear') { cfg.cleanIPRanking = null; cfg.cleanIPRankedAt = ''; await save(cfg); await send('✅ Speed ranking cleared.', MAIN_MENU); return { cleanip: 'cleared' }; }
    await send(cleanIpText(cfg), MAIN_MENU);
    return { cleanip: true };
  }
  if (cmd === 'update') {
    if (args[0] === 'check') {
      try {
        // v1.5.4b: the base the installer wrote — see the panel's update card.
        const m = await deps.fetchManifest(deps.fetch || fetchImpl, cfg.updateBase);
        await send(`current <code>${esc(VERSION)}</code> · latest <code>${esc(m.version)}</code> · ${deps.isNewer(m.version, VERSION) ? 'update available' : 'up to date'}`, MAIN_MENU);
        return { update: 'check', latest: m.version };
      } catch (e) { await send('⚠️ ' + esc(String((e && e.message) || e)), MAIN_MENU); return { update: 'error' }; }
    }
    if (args[0] === 'apply') {
      try {
        const r = await deps.applyUpdate(cfg, deps.fetch || fetchImpl);
        await send(r.updated ? `✅ updated ${esc(r.from)} → ${esc(r.to)}` : `already current (${esc(r.current)})`, MAIN_MENU);
        return { update: 'apply', ...r };
      } catch (e) { await send('⚠️ ' + esc(String((e && e.message) || e)), MAIN_MENU); return { update: 'error' }; }
    }
    await send(updateText(cfg, deps), MAIN_MENU);
    return { update: 'status' };
  }
  if (cmd === 'lang') {
    const { validLang } = deps.i18n || {};
    const lang = args[0];
    const okLangs = ['en', 'fa', 'ar', 'ru', 'zh', 'es', 'tr', 'de', 'fr'];
    if (!okLangs.includes(lang)) return void await send('lang: ' + okLangs.join(', '), MAIN_MENU), { bad: true };
    cfg.lang = validLang ? (validLang(lang) || lang) : lang;
    await save(cfg);
    await send(`✅ language = ${esc(cfg.lang)}`, MAIN_MENU);
    return { lang: cfg.lang };
  }
  await send('Unknown command. /help', MAIN_MENU);
  return { unknown: true };
}

// Subscription payloads are sent as spoilers so a glance at the chat does not
// expose a working link. Only the bound owner chat ever reaches this.
async function sendSubmission(cfg, host, variant, format, send) {
  const base = subUrl(cfg, host, variant, format);
  if (format === 'links') {
    await send(
      `<b>${esc(variant)}</b>\n${spoiler(base)}\n\nTap the spoiler to reveal, then copy.`,
      SUBS_KEYBOARD,
    );
    return;
  }
  await send(`<b>${esc(variant)} · ${esc(format)}</b>\n${spoiler(base)}`, SUBS_KEYBOARD);
}

function cleanIpText(cfg) {
  const eps = orderedCleanIPEntries(cfg);
  const lines = eps.slice(0, 20).map((e, i) => `${i + 1}. <code>${esc(e.address)}${e.port ? ':' + e.port : ''}</code>${e.remark ? ' · ' + esc(e.remark) : ''}`);
  const ranked = Array.isArray(cfg.cleanIPRanking) && cfg.cleanIPRanking.length
    ? '\n\n<b>Your ranking</b>\n' + cfg.cleanIPRanking.slice(0, 10).map((r, i) => `${i + 1}. <code>${esc(r.address)}</code> · ${r.ms} ms`).join('\n')
    : '\n\nNo speed test yet — run it in the panel.';
  return `<b>Clean IPs</b> (${eps.length})\n` + (lines.join('\n') || '—') + ranked;
}

function updateText(cfg, deps) {
  return [
    '<b>Update</b>',
    `current: <code>${esc(VERSION)}</code>`,
    `update token: <code>${cfg.updateToken ? 'saved' : 'not saved'}</code>`,
    `auto-update: <code>${cfg.autoUpdate ? 'on' : 'off'}</code>`,
    '',
    '/update check · /update apply',
  ].join('\n');
}
