// bve — Telegram bot tests (v1.3.0) with a mocked Telegram API:
// connect flow (getMe + setWebhook under the secure path with the
// secret token), first-/start owner binding, owner subscription
// delivery, and stranger refusal. Agent: Rick
import test from 'node:test';
import assert from 'node:assert/strict';
import { connectBot, disconnectBot, handleBotUpdate, subscriptionMessage, generateBindCode, verifyBindCode, clearBindCode } from '../src/bot.js';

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
  // v1.4.2 (L3): Connect mints a fresh one-time binding code.
  assert.match(r.bindCode, /^\d{6}$/, 'connect returns a 6-digit bind code');
  assert.equal(cfg.botBindCode, r.bindCode);
  assert.ok(cfg.botBindCodeExpiresAt > Date.now());
});

test('disconnectBot deletes the webhook and clears the binding', async () => {
  const tg = mockTg();
  const cfg = { ...baseCfg(), botChatId: 42, botUsername: 'x', botRepliedChats: [5, 6], botBindCode: '123456', botBindCodeExpiresAt: Date.now() + 600000 };
  await disconnectBot(cfg, tg);
  assert.ok(tg.calls.some((c) => c.method === 'deleteWebhook'));
  assert.equal(cfg.botToken, '');
  assert.equal(cfg.botChatId, null);
  assert.deepEqual(cfg.botRepliedChats, [], 'disconnect clears the replied-chats list for a fresh bind');
  assert.equal(cfg.botBindCode, '', 'disconnect clears the bind code');
  assert.equal(cfg.botBindCodeExpiresAt, 0);
});

test('subscription message carries all four links', () => {
  const text = subscriptionMessage(baseCfg(), 'h.workers.dev');
  for (const frag of ['/sp123/sub/plain', '/sp123/sub/enhanced', '/sp123/sub/ech', '/sp123/rescue']) assert.ok(text.includes(frag), frag);
});

test('binding needs the one-time code: bare /start and wrong codes never bind (L3)', async () => {
  const tg = mockTg();
  const cfg = baseCfg();
  let saved = null;
  const save = async (c) => { saved = JSON.parse(JSON.stringify(c)); };

  // Unbound chatter before /start: no binding.
  let r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: 'hello' } }, tg, save);
  assert.equal(r.unbound, true);
  assert.equal(cfg.botChatId, null);

  // The code the panel shows (Connect mints it; generateBindCode here
  // stands in for that step).
  const code = generateBindCode(cfg);
  assert.match(code, /^\d{6}$/);

  // Wrong code from a fresh chat: refused with the code message, not bound.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 8 }, text: '/start 000000' } }, tg, save);
  assert.equal(r.unbound, true);
  assert.equal(r.codeRequired, true);
  assert.equal(cfg.botChatId, null);
  const wrongMsg = tg.calls.filter((c) => c.method === 'sendMessage').pop();
  assert.equal(wrongMsg.body.chat_id, 8);
  assert.match(wrongMsg.body.text, /wrong or expired/);

  // Bare /start: told to send the code, not bound.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 9 }, text: '/start' } }, tg, save);
  assert.equal(r.unbound, true);
  assert.equal(r.codeRequired, true);
  assert.equal(cfg.botChatId, null);
  const pointer = tg.calls.filter((c) => c.method === 'sendMessage').pop();
  assert.equal(pointer.body.chat_id, 9);
  assert.ok(pointer.body.text.includes('binding code'));

  // Correct code binds — even for chat 7, whose one stranger reply was
  // already used: the code check runs ahead of the one-reply gate, so a
  // mistyped owner is not locked out. The code is cleared on bind.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/start ' + code } }, tg, save);
  assert.equal(r.bound, true);
  assert.equal(cfg.botChatId, 7);
  assert.equal(cfg.botBindCode, '');
  assert.equal(saved.botChatId, 7);
  assert.equal(saved.botBindCode, '');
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

test('generateBindCode mints a 6-digit code with a 10-minute expiry; verify enforces both (L3)', async () => {
  const cfg = baseCfg();
  const before = Date.now();
  const code = generateBindCode(cfg);
  assert.match(code, /^\d{6}$/);
  assert.equal(cfg.botBindCode, code);
  assert.ok(cfg.botBindCodeExpiresAt - before >= 9 * 60 * 1000 && cfg.botBindCodeExpiresAt - before <= 10 * 60 * 1000, 'expiry ~10 minutes out');
  assert.equal(verifyBindCode(cfg, code), true);
  assert.equal(verifyBindCode(cfg, '000000'), false, 'wrong code refused');
  assert.equal(verifyBindCode(cfg, ''), false, 'empty code refused');
  assert.equal(verifyBindCode({}, code), false, 'no code set never matches');
  // A fresh code invalidates the previous one.
  let code2 = generateBindCode(cfg);
  if (code2 === code) code2 = generateBindCode(cfg);
  assert.notEqual(code2, code);
  assert.equal(verifyBindCode(cfg, code), false, 'old code dead after regeneration');
  assert.equal(verifyBindCode(cfg, code2), true);
  clearBindCode(cfg);
  assert.equal(cfg.botBindCode, '');
  assert.equal(cfg.botBindCodeExpiresAt, 0);
  assert.equal(verifyBindCode(cfg, code2), false, 'cleared code never matches');
});

test('expired binding codes are refused and never bind (L3)', async () => {
  const tg = mockTg();
  const cfg = baseCfg();
  const save = async () => {};
  const code = generateBindCode(cfg);
  cfg.botBindCodeExpiresAt = Date.now() - 1000; // expired
  assert.equal(verifyBindCode(cfg, code), false);
  const r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/start ' + code } }, tg, save);
  assert.equal(r.unbound, true);
  assert.equal(r.codeRequired, true);
  assert.equal(cfg.botChatId, null);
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

  // Bind the owner (with the code), then a stranger gets one refusal and no more.
  const code = generateBindCode(cfg);
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/start ' + code } }, tg, save);
  assert.equal(r.bound, true);
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 99 }, text: '/start' } }, tg, save);
  assert.equal(r.refused, true);
  const before = sentCount();
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 99 }, text: 'spam' } }, tg, save);
  assert.equal(r.refused, true);
  assert.equal(r.alreadyReplied, true);
  assert.equal(sentCount(), before, 'no second refusal is ever sent to the same chat');
});
