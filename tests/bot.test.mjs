// bve — Telegram bot tests (v1.3.0) with a mocked Telegram API:
// connect flow (getMe + setWebhook under the secure path with the
// secret token), first-/start owner binding, owner subscription
// delivery, and stranger refusal. Agent: Rick
import test from 'node:test';
import assert from 'node:assert/strict';
import { connectBot, disconnectBot, handleBotUpdate, __resetBotMemory } from '../src/bot.js';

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
  // v1.5.6: no code is minted — the first private chat to write becomes the owner.
  assert.equal(r.bindCode, undefined, 'connect no longer hands out a code');
});

test('disconnectBot deletes the webhook and clears the binding', async () => {
  const tg = mockTg();
  const cfg = { ...baseCfg(), botChatId: 42, botUsername: 'x', botRepliedChats: [5, 6], botBindCode: '123456', botBindCodeExpiresAt: Date.now() + 600000 };
  await disconnectBot(cfg, tg);
  assert.ok(tg.calls.some((c) => c.method === 'deleteWebhook'));
  assert.equal(cfg.botToken, '');
  assert.equal(cfg.botChatId, null);
  assert.deepEqual(cfg.botRepliedChats, [], 'disconnect clears the replied-chats list for a fresh bind');
});

test('v1.5.6: the first private chat to message the bot owns it — no code', async () => {
  __resetBotMemory();
  const tg = mockTg();
  const cfg = baseCfg();
  let saved = null;
  const save = async (c) => { saved = JSON.parse(JSON.stringify(c)); };
  assert.equal(cfg.botChatId, null);

  // Any first message claims it — not just /start.
  let r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7, type: 'private' }, text: 'hello' } }, tg, save);
  assert.equal(r.bound, true);
  assert.equal(cfg.botChatId, 7);
  assert.equal(saved.botChatId, 7, 'the claim is persisted');
  const claim = tg.calls.filter((c) => c.method === 'sendMessage').pop();
  assert.equal(claim.body.chat_id, 7);
  assert.match(claim.body.text, /owns the bot/);
  assert.ok(claim.body.reply_markup, 'the menu comes with the claim');
  // v1.5.9: the first message never carries a link at all (not the panel URL,
  // not a subscription URL) — links only arrive spoiler-wrapped on request.
  assert.ok(!/https?:\/\//.test(claim.body.text), 'no link in the claim message');
  assert.ok(!claim.body.text.includes('/sp123/'), 'the claim does not point at the panel');
  assert.ok(!claim.body.text.includes('/sub/'), 'no subscription URL in the claim message');

  // Owner commands work immediately.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7, type: 'private' }, text: '/start' } }, tg, save);
  assert.equal(r.replied, true);

  // A second chat is a stranger: one refusal, and the owner is never replaced.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 99, type: 'private' }, text: '/start' } }, tg, save);
  assert.equal(r.refused, true);
  assert.equal(cfg.botChatId, 7);
  const refusal = tg.calls.filter((c) => c.method === 'sendMessage').pop();
  assert.ok(refusal.body.text.includes('owner only'));

  // Non-message updates are ignored.
  r = await handleBotUpdate(cfg, 'h', { callback_query: {} }, tg, save);
  assert.equal(r.ignored, true);
});

test('v1.5.6: a group or channel can never claim the bot', async () => {
  __resetBotMemory();
  const tg = mockTg();
  const cfg = baseCfg();
  let saved = null;
  const save = async (c) => { saved = JSON.parse(JSON.stringify(c)); };
  for (const type of ['group', 'supergroup', 'channel']) {
    const r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 50, type }, text: '/start' } }, tg, save);
    assert.equal(r.unbound, true, type + ' must not bind');
    assert.equal(r.group, true);
    assert.equal(cfg.botChatId, null);
    assert.equal(saved, null, 'no KV write for a group claim attempt');
  }
  // A private chat still can.
  const r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 51, type: 'private' }, text: 'hi' } }, tg, save);
  assert.equal(r.bound, true);
  assert.equal(cfg.botChatId, 51);
});

test('v1.5.6: the old binding-code fields are gone — a claim is direct', async () => {
  // v1.5.6: first private message wins, no code needed. A leftover code
  // from an older config is inert and never written back.
  __resetBotMemory();
  const tg = mockTg();
  const cfg = { ...baseCfg(), botBindCode: '123456', botBindCodeExpiresAt: Date.now() + 600000 };
  const saved = [];
  const r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 8, type: 'private' }, text: '/start 123456' } }, tg, async (c) => { saved.push({ ...c }); });
  assert.equal(r.bound, true, 'a private /start claims the bot regardless of text');
  assert.equal(cfg.botChatId, 8);
  assert.equal(saved[0].botChatId, 8, 'the claim is persisted');
  // A clean config carries no bind-code fields at all — they were removed.
  const clean = baseCfg();
  assert.equal('botBindCode' in clean, false, 'no bind-code field on a fresh config');
  assert.equal('botBindCodeExpiresAt' in clean, false, 'no expiry field on a fresh config');
});

test('v1.5.6: once claimed, a stranger is answered at most once per chat', async () => {
  __resetBotMemory();
  const tg = mockTg();
  const cfg = baseCfg();
  const save = async () => {};
  const sentCount = () => tg.calls.filter((c) => c.method === 'sendMessage').length;

  // Claim first.
  let r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7, type: 'private' }, text: 'hi' } }, tg, save);
  assert.equal(r.bound, true);
  const afterClaim = sentCount();

  // Two different strangers, one reply each.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 5, type: 'private' }, text: 'hello' } }, tg, save);
  assert.equal(r.refused, true);
  assert.equal(sentCount(), afterClaim + 1);
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 6, type: 'private' }, text: 'hi' } }, tg, save);
  assert.equal(r.refused, true);
  assert.equal(sentCount(), afterClaim + 2);

  // The same stranger again: silence.
  const before = sentCount();
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 5, type: 'private' }, text: 'spam' } }, tg, save);
  assert.equal(r.refused, true);
  assert.equal(r.alreadyReplied, true);
  assert.equal(sentCount(), before, 'no second refusal is ever sent to the same chat');
});

// ---------- v1.5.1 owner console ----------
import { subUrl, applySetting } from '../src/bot.js';
import { defaultConfig, SUB_COUNT_MAX } from '../src/config.js';

function ownerCfg() {
  const cfg = defaultConfig();
  cfg.securePath = 'sp123';
  cfg.botToken = 'tok';
  cfg.botSecret = 'sec';
  cfg.botChatId = 7;
  cfg.subToken = 'tok123';
  return cfg;
}

test('subscription links carry the capability token and are spoiler-wrapped', async () => {
  const cfg = ownerCfg();
  assert.equal(subUrl(cfg, 'h', 'plain'), 'https://h/sp123/sub/plain?t=tok123');
  assert.equal(subUrl(cfg, 'h', 'ech', 'xray'), 'https://h/sp123/sub/ech/xray?t=tok123');

  const tg = mockTg();
  const r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/subs' } }, tg, async () => {});
  assert.equal(r.subs, true);
  const body = tg.calls.filter((c) => c.method === 'sendMessage').pop().body;
  assert.match(body.text, /<tg-spoiler>https:\/\/h\/sp123\/sub\/plain\?t=tok123<\/tg-spoiler>/);
  assert.equal(body.parse_mode, 'HTML');
  assert.ok(body.reply_markup, 'menu keyboard attached');
});

test('v1.5.5: the Warp private key never travels through Telegram', async () => {
  // Decision (owner delegated it): the full WireGuard file contains
  // PrivateKey, which is a credential, and a chat history outlives the bot
  // token. The bot sends the non-secret summary; the panel serves the file.
  const cfg = ownerCfg();
  cfg.warp = { endpoint: 'engage.cloudflareclient.com:2408', privateKey: 'PRIVATEKEYMATERIAL'.padEnd(43, 'x'), peerPublicKey: 'b'.repeat(43), addressV4: '172.16.0.2', reserved: [1, 2, 3] };
  const updates = [
    { message: { chat: { id: 7 }, text: '/warp conf' } },
    { message: { chat: { id: 7 }, text: '/warp confpro' } },
    { callback_query: { id: '1', data: 'w:conf', message: { chat: { id: 7 } } } },
    { callback_query: { id: '2', data: 'w:confpro', message: { chat: { id: 7 } } } },
  ];
  for (const update of updates) {
    const tg = mockTg();
    await handleBotUpdate(cfg, 'h', update, tg, async () => {});
    const sent = tg.calls.filter((c) => c.method === 'sendMessage').map((c) => c.body.text).join('\n');
    assert.ok(!sent.includes(cfg.warp.privateKey), 'private key leaked: ' + JSON.stringify(update));
    assert.ok(!/PrivateKey\s*=/i.test(sent), 'wireguard file leaked: ' + JSON.stringify(update));
    assert.ok(sent.includes('engage.cloudflareclient.com'), 'the summary still names the endpoint');
  }
});

test('v1.5.5: the owner can pull every variant from the bot, a stranger gets nothing', async () => {
  // The v1.5.4b removal was an over-correction: the risk was a bot that answers
  // anyone, and this one refuses every chat except the bound owner. This test
  // pins both halves — delivery for the owner, silence for everyone else.
  const cfg = ownerCfg();
  const owner = [
    { message: { chat: { id: 7 }, text: '/sub enhanced links' } },
    { message: { chat: { id: 7 }, text: '/sub plain xray' } },
    { message: { chat: { id: 7 }, text: '/qr' } },
    { callback_query: { id: '1', data: 'm:subs', message: { chat: { id: 7 } } } },
    { callback_query: { id: '2', data: 's:ech:links', message: { chat: { id: 7 } } } },
    { callback_query: { id: '3', data: 's:qr', message: { chat: { id: 7 } } } },
    { callback_query: { id: '4', data: 's-old:plain:clash', message: { chat: { id: 7 } } } },
  ];
  for (const update of owner) {
    const tg = mockTg();
    await handleBotUpdate(cfg, 'h', update, tg, async () => {});
    const sent = tg.calls.filter((c) => c.method === 'sendMessage').map((c) => c.body.text).join('\n');
    const kb = JSON.stringify(tg.calls.filter((c) => c.method === 'sendMessage').map((c) => c.body.reply_markup || {}));
    if (update.callback_query && update.callback_query.data === 'm:subs') {
      assert.ok(kb.includes('s:plain:links'), 'the menu offers the variants');
      continue;
    }
    assert.ok(sent.includes('sp123/sub/') || sent.includes('sp123/qr/'), 'owner gets a link: ' + JSON.stringify(update));
    assert.ok(sent.includes('<tg-spoiler>'), 'and it is hidden behind a spoiler: ' + JSON.stringify(update));
  }

  const asStranger = (u) => {
    const copy = JSON.parse(JSON.stringify(u));
    if (copy.message) copy.message.chat.id = 99;
    if (copy.callback_query) copy.callback_query.message.chat.id = 99;
    return copy;
  };
  for (const update of owner) {
    const tg = mockTg();
    const r = await handleBotUpdate(cfg, 'h', asStranger(update), tg, async () => {});
    assert.equal(r.refused, true, 'stranger refused: ' + JSON.stringify(update));
    const sent = tg.calls.filter((c) => c.method === 'sendMessage').map((c) => c.body.text).join('\n');
    assert.ok(!sent.includes(cfg.subToken), 'a stranger never sees the token');
    assert.ok(!sent.includes('sub/'), 'a stranger never sees a link');
  }
});

test('menu, settings, status and help all answer the owner', async () => {
  const cfg = ownerCfg();
  for (const [cmd, key] of [['/menu', 'menu'], ['/settings', 'settings'], ['/status', 'status'], ['/help', 'help'], ['/link', 'link']]) {
    const tg = mockTg();
    const r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: cmd } }, tg, async () => {});
    assert.equal(r[key], true, cmd);
    assert.ok(tg.calls.some((c) => c.method === 'sendMessage'), cmd);
  }
});

test('/set validates and persists through save()', async () => {
  const cfg = ownerCfg();
  let saved = 0;
  const save = async () => { saved++; };
  const tg = mockTg();

  let r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: `/set count ${SUB_COUNT_MAX}` } }, tg, save);
  assert.equal(r.ok, true);
  assert.equal(cfg.subCount, 43);
  assert.equal(saved, 1);

  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/set count 44' } }, tg, save);
  assert.equal(r.ok, false);
  assert.equal(saved, 1, 'a rejected value is not written');

  // v1.5.1: traffic-steering settings (plain ports, DoH, ProxyIP) are
  // panel-only — a stolen Telegram chat must not be able to point the
  // worker at another host.
  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/set plain none' } }, tg, save);
  assert.equal(r.ok, false);
  assert.equal(saved, 1, 'a panel-only key is not written from chat');

  r = await handleBotUpdate(cfg, 'h', { message: { chat: { id: 7 }, text: '/set tls 443,8443' } }, tg, save);
  assert.equal(r.ok, true);
  assert.deepEqual(cfg.portsTls, [443, 8443]);
});

test('applySetting rejects nonsense instead of writing it', () => {
  const cfg = defaultConfig();
  assert.equal(applySetting(cfg, 'count', 'abc').ok, false);
  assert.equal(applySetting(cfg, 'fp', 'curl').ok, false);
  assert.equal(applySetting(cfg, 'doh', 'https://x').ok, false, 'doh is panel-only');
  assert.equal(applySetting(cfg, 'proxyip', 'evil:443').ok, false, 'proxyip is panel-only');
  assert.equal(applySetting(cfg, 'plain', 'all').ok, false, 'plain ports are panel-only');
  assert.equal(applySetting(cfg, 'tls', '9999').ok, false);
  assert.equal(applySetting(cfg, 'nope', 'x').ok, false);
  assert.equal(applySetting(cfg, 'nat64', 'on').ok, true);
  assert.equal(cfg.nat64, true);
});

test('rotate buttons ask first, then rotate on confirm', async () => {
  const cfg = ownerCfg();
  const before = cfg.uuid;
  const tg = mockTg();
  const deps = { newUuid: () => 'new-uuid-1' };

  let r = await handleBotUpdate(cfg, 'h', { callback_query: { id: 'q1', data: 'k:ask:uuid', message: { chat: { id: 7 } } } }, tg, async () => {}, deps);
  assert.equal(r.rotate, 'confirm');
  assert.equal(cfg.uuid, before, 'nothing rotated on the first tap');
  const ask = tg.calls.filter((c) => c.method === 'sendMessage').pop().body;
  assert.match(ask.text, /Rotate A\?/);

  r = await handleBotUpdate(cfg, 'h', { callback_query: { id: 'q2', data: 'k:go:uuid', message: { chat: { id: 7 } } } }, tg, async () => {}, deps);
  assert.equal(r.rotated, 'uuid');
  assert.equal(cfg.uuid, 'new-uuid-1');
});

test('callbacks from a stranger are ignored, never answered', async () => {
  const cfg = ownerCfg();
  const tg = mockTg();
  const r = await handleBotUpdate(cfg, 'h', { callback_query: { id: 'q1', data: 'm:settings', message: { chat: { id: 99 } } } }, tg, async () => {});
  assert.equal(r.refused, true);
  assert.ok(!tg.calls.some((c) => c.method === 'answerCallbackQuery'), 'no answer to a stranger');
});
