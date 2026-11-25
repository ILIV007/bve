// bve — Telegram bot tests (v1.3.0) with a mocked Telegram API:
// connect flow (getMe + setWebhook under the secure path with the
// secret token), first-/start owner binding, owner subscription
// delivery, and stranger refusal. Agent: Rick
import test from 'node:test';
import assert from 'node:assert/strict';
import { connectBot, disconnectBot, handleBotUpdate, subscriptionMessage } from '../src/bot.js';

function mockTg() {
  const calls = [];
  const fn = async (url, init = {}) => {
    const method = String(url).split('/').pop();
    const body = JSON.parse(init.body || '{}');
    calls.push({ method, body });
    if (method === 'getMe') return { ok: true, json: async () => ({ ok: true, result: { id: 1, username: 'bve_panel_bot' } }) };
    return { ok: true, json: async () => ({ ok: true, result: true }) };
  };
  fn.calls = calls;
  return fn;
}

const baseCfg = () => ({ securePath: 'sp123', botToken: 'tok', botSecret: '', botChatId: null, botUsername: '' });

test('connectBot validates the token and sets the webhook under the secure path', async () => {
  const tg = mockTg();
  const cfg = baseCfg();
  const r = await connectBot(cfg, 'bve.example.workers.dev', tg);
  assert.equal(r.username, 'bve_panel_bot');
  const wh = tg.calls.find((c) => c.method === 'setWebhook');
  assert.ok(wh);
  assert.equal(wh.body.url, 'https://bve.example.workers.dev/sp123/bot');
  assert.ok(wh.body.secret_token && wh.body.secret_token.length >= 16);
  assert.equal(cfg.botSecret, wh.body.secret_token);
  assert.equal(cfg.botUsername, 'bve_panel_bot');
});

test('disconnectBot deletes the webhook and clears the binding', async () => {
  const tg = mockTg();
  const cfg = { ...baseCfg(), botChatId: 42, botUsername: 'x', botRepliedChats: [5, 6] };
  await disconnectBot(cfg, tg);
  assert.ok(tg.calls.some((c) => c.method === 'deleteWebhook'));
  assert.equal(cfg.botToken, '');
  assert.equal(cfg.botChatId, null);
  assert.deepEqual(cfg.botRepliedChats, [], 'disconnect clears the replied-chats list for a fresh bind');
});

test('subscription message carries all four links', () => {
  const text = subscriptionMessage(baseCfg(), 'h.workers.dev');
  for (const frag of ['/sp123/sub/plain', '/sp123/sub/enhanced', '/sp123/sub/ech', '/sp123/rescue']) assert.ok(text.includes(frag), frag);
});

test('first /start binds the owner and receives the links; strangers are refused', async () => {
  const tg = mockTg();
  const cfg = baseCfg();
  let saved = null;
  const save = async (c) => { saved = JSON.parse(JSON.stringify(c)); };

  // Unbound chatter before /start: no binding.
  let r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: 'hello' } }, tg, save);
  assert.equal(r.unbound, true);
  assert.equal(cfg.botChatId, null);

  // First /start binds chat 7 and saves.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/start' } }, tg, save);
  assert.equal(r.bound, true);
  assert.equal(cfg.botChatId, 7);
  assert.equal(saved.botChatId, 7);
  const bindMsg = tg.calls.filter((c) => c.method === 'sendMessage').pop();
  assert.equal(bindMsg.body.chat_id, 7);
  assert.ok(bindMsg.body.text.includes('/sub/plain'));

  // Owner again: links.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/start' } }, tg, save);
  assert.equal(r.replied, true);

  // Stranger: polite refusal, binding unchanged.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 99 }, text: '/start' } }, tg, save);
  assert.equal(r.refused, true);
  assert.equal(cfg.botChatId, 7);
  const refusal = tg.calls.filter((c) => c.method === 'sendMessage').pop();
  assert.equal(refusal.body.chat_id, 99);
  assert.ok(refusal.body.text.includes('owner only'));

  // Non-message updates are ignored.
  r = await handleBotUpdate(cfg, 'h', { callback_query: {} }, tg, save);
  assert.equal(r.ignored, true);
});

test('strangers are answered at most once per chat (v1.4.1)', async () => {
  const tg = mockTg();
  const cfg = baseCfg();
  let saved = null;
  const save = async (c) => { saved = JSON.parse(JSON.stringify(c)); };
  const sentCount = () => tg.calls.filter((c) => c.method === 'sendMessage').length;

  // First message from a stranger: the one pointer reply.
  let r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 5 }, text: 'hello' } }, tg, save);
  assert.equal(r.unbound, true);
  assert.equal(r.alreadyReplied, undefined);
  assert.equal(sentCount(), 1);
  assert.deepEqual(saved.botRepliedChats, [5]);
  // Second message from the same chat: silence, no second send.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 5 }, text: 'hello again' } }, tg, save);
  assert.equal(r.unbound, true);
  assert.equal(r.alreadyReplied, true);
  assert.equal(sentCount(), 1);
  // A different stranger still gets its one reply.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 6 }, text: 'hi' } }, tg, save);
  assert.equal(r.unbound, true);
  assert.equal(sentCount(), 2);

  // Bind the owner, then a stranger gets one refusal and no more.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/start' } }, tg, save);
  assert.equal(r.bound, true);
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 99 }, text: '/start' } }, tg, save);
  assert.equal(r.refused, true);
  const before = sentCount();
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 99 }, text: 'spam' } }, tg, save);
  assert.equal(r.refused, true);
  assert.equal(r.alreadyReplied, true);
  assert.equal(sentCount(), before, 'no second refusal is ever sent to the same chat');
});
