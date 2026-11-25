// bve — Telegram bot (v1.3.0, BPB-style subscription delivery).
// Agent: Rick
//
// Tight v1: the owner pastes a BotFather token in the panel's Telegram
// card; Connect points the bot's webhook at this panel's own
// /<secure-path>/bot endpoint (with a secret token Telegram echoes
// back in a header, which the endpoint verifies). The owner is bound
// with a ONE-TIME CODE (v1.4.2, L3): Connect generates a 6-digit code,
// shown in the authenticated panel's Telegram card; the owner sends
// `/start <code>` to the bot and only the correct, unexpired code
// binds the chat. A bare /start, a wrong code, or an expired code
// never binds. The code lives in cfg.botBindCode (+ expiry in
// cfg.botBindCodeExpiresAt) and is cleared on bind and on Disconnect.
// The bot token lives only in the KV config.
import { randomToken, randomBytes, bytesEqual, enc } from './util.js';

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

export function subscriptionMessage(cfg, host) {
  const base = `https://${host}/${cfg.securePath}`;
  return [
    '🪼 bve — your subscription links',
    '',
    'Plain: ' + base + '/sub/plain',
    'Enhanced: ' + base + '/sub/enhanced',
    'ECH: ' + base + '/sub/ech',
    '🛟 Rescue: ' + base + '/rescue',
    '',
    'Send /start any time to see them again.',
  ].join('\n');
}

// v1.4.2 (L3) — one-time owner-binding code.
//
// Field names (the panel reads the same fields to DISPLAY the code —
// see .tmp-l3-panel-snippet.md):
//   cfg.botBindCode          — the 6-digit code as a string, '' when none
//   cfg.botBindCodeExpiresAt — epoch ms the code stops working, 0 when none
// Code lifetime is 10 minutes. A fresh code is generated on every
// Connect (invalidating any previous unbound code); the code is cleared
// when it binds an owner and when the bot is disconnected. Configs
// seeded before v1.4.2 simply lack the fields — every reader below
// treats a missing/empty code as "no code set", never as a match.
export const BIND_CODE_TTL_MS = 10 * 60 * 1000;
export function generateBindCode(cfg) {
  const bytes = randomBytes(3);
  const n = 100000 + (((bytes[0] << 16) | (bytes[1] << 8) | bytes[2]) % 900000);
  const code = String(n);
  cfg.botBindCode = code;
  cfg.botBindCodeExpiresAt = Date.now() + BIND_CODE_TTL_MS;
  return code;
}
export function clearBindCode(cfg) {
  cfg.botBindCode = '';
  cfg.botBindCodeExpiresAt = 0;
}
export function verifyBindCode(cfg, code) {
  const stored = typeof cfg.botBindCode === 'string' ? cfg.botBindCode : '';
  const expiresAt = Number(cfg.botBindCodeExpiresAt) || 0;
  if (!stored || !code) return false;
  if (Date.now() > expiresAt) return false;
  // Constant-time compare on the encoded bytes (short secret, but the
  // habit is free here).
  return bytesEqual(enc.encode(stored), enc.encode(String(code).trim()));
}

// Connect flow (panel API): validate the token via getMe, make sure a
// webhook secret exists, then point the webhook at this panel.
export async function connectBot(cfg, host, fetchImpl) {
  if (!cfg.botToken) throw new Error('paste a bot token first');
  const me = await tgCall(fetchImpl, cfg.botToken, 'getMe');
  if (!cfg.botSecret) cfg.botSecret = randomToken(24);
  const url = `https://${host}/${cfg.securePath}/bot`;
  await tgCall(fetchImpl, cfg.botToken, 'setWebhook', {
    url, secret_token: cfg.botSecret, allowed_updates: ['message'],
  });
  cfg.botUsername = me.username || '';
  // v1.4.2 (L3): every Connect mints a fresh binding code and
  // invalidates any previous one. The panel shows it in the Telegram
  // card (see .tmp-l3-panel-snippet.md); the caller saves cfg.
  const bindCode = generateBindCode(cfg);
  return { username: cfg.botUsername, webhook: url, bindCode };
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

// Webhook update handler. `save(cfg)` persists binding changes.
// Returns a small summary for tests/logs; never throws to Telegram.
//
// Stranger policy (v1.4.1): a stranger chat gets a reply AT MOST ONCE,
// ever (tracked in cfg.botRepliedChats, bounded to 200 entries). Before
// binding that one reply is the "send /start + code" pointer; after
// binding it is the "owner only" refusal; every later message from that
// chat is silently ignored. The old behaviour answered EVERY stranger
// message, which confirmed the bot exists and let anyone make it send
// messages at will.
//
// Binding (v1.4.2, L3): the first-/start-wins race is GONE. An
// unbound chat binds ONLY by sending `/start <code>` with the current
// one-time code from the panel (see generateBindCode). A bare /start,
// a wrong code, or an expired code never binds. One subtlety: the
// code check runs BEFORE the one-reply gate, so an owner who mistyped
// once is not locked out — their correct-code retry still binds (and
// still gets the bound reply), while wrong-code guesses stay capped
// at one reply per chat, which also caps code-guessing noise.
const MAX_REPLIED_CHATS = 200;
function hasReplied(cfg, chatId) { return Array.isArray(cfg.botRepliedChats) && cfg.botRepliedChats.includes(chatId); }
async function markReplied(cfg, chatId, save) {
  if (!Array.isArray(cfg.botRepliedChats)) cfg.botRepliedChats = [];
  if (!cfg.botRepliedChats.includes(chatId)) {
    cfg.botRepliedChats.push(chatId);
    if (cfg.botRepliedChats.length > MAX_REPLIED_CHATS) cfg.botRepliedChats.splice(0, cfg.botRepliedChats.length - MAX_REPLIED_CHATS);
    await save(cfg);
  }
}
export async function handleBotUpdate(cfg, host, update, fetchImpl, save) {
  const msg = update && update.message;
  if (!msg || !msg.chat || typeof msg.chat.id !== 'number') return { ignored: true };
  const chatId = msg.chat.id;
  const text = typeof msg.text === 'string' ? msg.text.trim() : '';
  const send = (body) => tgCall(fetchImpl, cfg.botToken, 'sendMessage', { chat_id: chatId, text: body, disable_web_page_preview: true }).catch(() => null);

  if (!cfg.botChatId) {
    if (text.startsWith('/start')) {
      // v1.4.2 (L3): only a correct, unexpired one-time code binds.
      // The code check comes first, ahead of the one-reply gate, so a
      // mistyped owner can still bind on retry.
      const arg = text.split(/\s+/)[1] || '';
      if (arg && verifyBindCode(cfg, arg)) {
        cfg.botChatId = chatId;
        clearBindCode(cfg);
        await save(cfg);
        await send('👋 Bound to this chat as the bve panel owner.\n\n' + subscriptionMessage(cfg, host));
        return { bound: true };
      }
      if (hasReplied(cfg, chatId)) return { unbound: true, alreadyReplied: true };
      await markReplied(cfg, chatId, save);
      if (arg) await send('⛔ That binding code is wrong or expired. Generate a fresh code in the panel and send /start followed by the code.');
      else await send('This is a private panel bot. To bind it, send /start followed by the binding code shown in your panel (Telegram card).');
      return { unbound: true, codeRequired: true };
    }
    if (hasReplied(cfg, chatId)) return { unbound: true, alreadyReplied: true };
    await markReplied(cfg, chatId, save);
    await send('This is a private panel bot. Send /start followed by the binding code shown in your panel to bind it to the panel owner.');
    return { unbound: true };
  }
  if (chatId !== cfg.botChatId) {
    if (hasReplied(cfg, chatId)) return { refused: true, alreadyReplied: true };
    await markReplied(cfg, chatId, save);
    await send('⛔ This bot serves its panel owner only.');
    return { refused: true };
  }
  await send(subscriptionMessage(cfg, host));
  return { replied: true };
}
