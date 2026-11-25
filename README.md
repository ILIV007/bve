# 🪼 bve

**bve** is a personal, single-user Cloudflare panel — a clean-room build
inspired by the best of BPB-Worker-Panel and edgetunnel (design
references only; no code copied). It runs entirely inside **one**
Cloudflare account: no custom domain, no second host, nothing extra.

> ### 🚀 Install yours in about a minute → **[bve-wizard.ilibve.workers.dev](https://bve-wizard.ilibve.workers.dev/)**
> Open the wizard, paste your own Cloudflare API token, pick **Worker**
> or **Pages**, and watch the live terminal install your panel.

**Current version: 1.4.2** — see `CHANGELOG.md` for the full record and
`PLAN.md` for the plan. Agent: Rick.

> 🌀 News & updates: **[@ILIVIR3](https://t.me/ILIVIR3)**

## The wizard

- **Hosted install (BPB-style):** the wizard creates the `BVE_STORE` KV
  namespace, seeds your secrets, deploys the panel into **your**
  account and hands you the panel link + a one-time password. Your
  token is used only against `api.cloudflare.com` during the install
  and is saved **only inside your own panel's storage** (its KV) in
  your own account, so the panel can update itself later — never sent
  anywhere else, never logged, and never stored by the wizard itself.
  A lost password can be reset from the wizard's success screen.
- **Worker or Pages:** install the panel as a Worker on
  `workers.dev`, or as a Pages project on `pages.dev` — same panel,
  same config, your choice (the wizard explains the one difference:
  Pages has no cron, so auto-update is manual there).
- **Live terminal console:** installation streams its real steps —
  token check, KV, config, upload, probe — as compact terminal lines
  while they happen, with a progress bar tied to the events. Nothing
  is simulated.
- **Quick token link:** a one-click, ready-made Cloudflare
  token-template URL — permissions (`workers_scripts:edit`,
  `workers_kv_storage:edit`, `page:edit`), `accountId=*`, name
  `bve-wizard` pre-filled; you only narrow Account Resources to your
  one account and click Create Token.

## The panel

- Random **secure path**, PBKDF2 password, JWT (HS256) session,
  rate-limited login. **HTTPS is forced** (plain-HTTP requests are
  redirected). UI in **9 languages** (en, fa, ar, ru, zh, es, tr, de,
  fr) with correct RTL for Persian and Arabic; the choice is saved in
  the panel config.
- **Subscriptions, tidy and collapsible:** each variant (Plain,
  Enhanced, ECH, Rescue) is an accordion, and a **Raw subscription**
  card at the top gives you the one link to paste into your client.
- **Clients tab:** recommended apps per platform, each linked to its
  official GitHub repo or App Store listing, as applicable.
- **Protocols:** VLESS, Trojan, Shadowsocks-AEAD (aes-128/256-gcm)
  over WebSocket, XHTTP and gRPC. TLS port ladder
  443/8443/2053/2083/2087/2096 (+ plain 80/8080/8880/2052/2082/2086/2095).
- **Subscriptions generated 100% locally** (never a hosted converter):
  share links, Xray, sing-box and Clash/Mihomo, in **Plain**,
  **Enhanced** (double-fragment finalmask + `fp=unsafe`) and **ECH**
  variants — ordered **fronted-443-first**, the order proven on
  Iranian ADSL (see `docs/FIELD-TEST.md`).
- **Config count setting:** 13 / 23 / 33 / … / 103 per subscription
  (default **23**), filled strictly by priority — strongest first,
  never padded.
- **⚡ Clean-IP speed test:** one click in the panel times the clean
  IPs from **your own browser and network**, saves your personal
  ranking, and your subscriptions lead with your fastest IPs.
- **Clean IPs:** ADD.txt-style list (`IP:port#remark`), multiplied
  across configs with only the address swapped.
- **Rescue subscription:** 1–2 maximally-compatible fronted :443
  configs on a stable path (GuestHole pattern).
- **Warp / Warp Pro:** one-click registration, WireGuard `.conf` +
  Amnezia variant with editable noise (Jc/Jmin/Jmax).
- **In-panel updates:** check/apply from the wizard host's release
  channel; optional **weekly auto-update** (off by default, Worker
  installs). Your update token lives only in the panel's KV — never
  in the Worker code.
- **Telegram bot:** connect a BotFather bot in Settings; the first
  /start binds you as owner and the bot delivers your subscription
  links (BPB-style).
- **Private DoH** route, **ProxyIP + NAT64** rescue dialling, and a
  BPB-sweep settings set (DoH upstream, ECH server name, uTLS
  fingerprint, port toggles).

## Docs

- [docs/INSTALL.md](docs/INSTALL.md) — install, Worker vs Pages, updates
- [docs/FIELD-TEST.md](docs/FIELD-TEST.md) — the Iran field-test record
- [docs/RESEARCH-ADSL.md](docs/RESEARCH-ADSL.md) — ADSL strengthening research
- [CHANGELOG.md](CHANGELOG.md) · [PLAN.md](PLAN.md)

## Development

```sh
npm test                  # unit + update + bot tests
npm run test:wizard       # hosted-wizard tests (mocked CF API)
npm run test:integration  # Miniflare integration tests
npm run build             # bundle dist/worker.js
npm run build:wizard      # bundle the hosted wizard Worker
```

## Scope notes (honest list)

- XHTTP covers stream modes; SS covers AES-GCM methods only.
- Stealth-style obfuscated WireGuard is a recorded **v2 candidate**.
- The wizard's install leg and the in-panel self-update are
  mock-tested end-to-end; a live install with a real visitor token
  on a fresh account remains the owner's first-run experience (the
  v1.1.0 host-account install was performed with the wizard's exact
  steps — see CHANGELOG).

## Licence

Personal project of the owner. Reference projects keep their own
licences (BPB: GPL-3.0, edgetunnel: GPL-2.0); bve is a clean-room
implementation and contains no code from them.

---

🌀 News & updates: **[@ILIVIR3](https://t.me/ILIVIR3)**

### Credits

bve is a clean-room build, designed with inspiration from
[BPB-Worker-Panel](https://github.com/bia-pain-bache/BPB-Worker-Panel)
and [edgetunnel](https://github.com/cmliu/edgetunnel) — thanks to
their authors and communities for showing how a personal panel should
feel. No code was copied from either project.
