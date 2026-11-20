// bve — Telegram bot (v1.3.0, BPB-style subscription delivery).
// Agent: Rick
//
// Tight v1: the owner pastes a BotFather token in the panel's Telegram
// card; Connect points the bot's webhook at this panel's own
// /<secure-path>/bot endpoint (with a secret token Telegram echoes
// back in a header, which the endpoint verifies). The FIRST chat to
// send /start becomes the owner (chat id stored in the KV config);
// the bot answers the owner with the subscription links and politely
// refuses everyone else. The bot token lives only in the KV config.
import { randomToken } from './util.js';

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
  return { username: cfg.botUsername, webhook: url };
}

export async function disconnectBot(cfg, fetchImpl) {
  if (cfg.botToken) await tgCall(fetchImpl, cfg.botToken, 'deleteWebhook', {}).catch(() => {});
  cfg.botToken = '';
  cfg.botSecret = '';
  cfg.botChatId = null;
  cfg.botUsername = '';
}

// Webhook update handler. `save(cfg)` persists binding changes.
// Returns a small summary for tests/logs; never throws to Telegram.
export async function handleBotUpdate(cfg, host, update, fetchImpl, save) {
  const msg = update && update.message;
  if (!msg || !msg.chat || typeof msg.chat.id !== 'number') return { ignored: true };
  const chatId = msg.chat.id;
  const text = typeof msg.text === 'string' ? msg.text.trim() : '';
  const send = (body) => tgCall(fetchImpl, cfg.botToken, 'sendMessage', { chat_id: chatId, text: body, disable_web_page_preview: true }).catch(() => null);

  if (!cfg.botChatId) {
    if (text.startsWith('/start')) {
      cfg.botChatId = chatId;
      await save(cfg);
      await send('👋 Bound to this chat as the bve panel owner.\n\n' + subscriptionMessage(cfg, host));
      return { bound: true };
    }
    await send('This is a private panel bot. Send /start to bind it to the panel owner.');
    return { unbound: true };
  }
  if (chatId !== cfg.botChatId) {
    await send('⛔ This bot serves its panel owner only.');
    return { refused: true };
  }
  await send(subscriptionMessage(cfg, host));
  return { replied: true };
}
