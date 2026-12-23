# 🤿 bve

**bve** is a personal, single-user Cloudflare Worker panel for subscription links and
privacy tooling. It runs inside **one Cloudflare account** (a Worker + one KV namespace)
with no custom domain required. The source is open in this repository; every release ships
**pre-hardened, self-setup zips** so you do not have to build anything to install it.

![bve panel — subscriptions, links revealed](docs/screenshots/panel-dashboard.png)

*The panel at v1.5.9 — same dot-grid theme as the wizard, status strip, and subscription
links that stay hidden until you press **Reveal links**.*

> **Before you start — two recommendations**
> 1. **Use a secondary Cloudflare account, not your main one.** Sign up a separate free
>    account just for this project, so a mistake, a leaked token or an abuse report can never
>    touch the account that holds your domains or other services.
> 2. **Brand-new account? Open Workers & Pages once first.** In the new account, go to
>    **Workers & Pages** in the dashboard and let it create/confirm your `*.workers.dev`
>    subdomain (keep that tab open until the domain is created). A fresh account has no
>    `workers.dev` subdomain yet, and the wizard needs one to publish the panel.

> ### 🚀 Install yours in about a minute
> Download **`bve-wizard-1.5.9.zip`** from [Releases](../../releases), unpack it and run
> `node install.mjs --token <your-token> --name wizard`. Open the address it prints, paste
> your own Cloudflare API token, press **Install**, and the wizard creates the KV namespace,
> seeds unique secrets, deploys the hardened panel Worker and gives you the panel URL + a
> one-time password.
>
> The owner's hosted wizard lives on a private address and is deliberately **not published
> here**: a live `workers.dev` URL next to a project like this is the fastest way to get a
> Cloudflare account flagged by an abuse scan.

**Current version: 1.5.9** — see [`CHANGELOG.md`](CHANGELOG.md) for the full version history,
[`SECURITY-POSTURE.md`](SECURITY-POSTURE.md) for the hardening record, and
[`docs/`](docs/) for setup, configuration, architecture and development guides.

> 🌀 News & updates: **[@ILIVIR3](https://t.me/ILIVIR3)**

---

## Install

Three supported ways — all install the **same hardened panel**. Keep the wizard and every
panel in **separate Cloudflare accounts**, and prefer a **secondary account** (not the one
that holds your domains). For a newly created account, open **Workers & Pages** once and let
it create your `*.workers.dev` subdomain before running the wizard.

| Path | What you need | Where to start |
| --- | --- | --- |
| **1. Wizard zip** (self-host the wizard — recommended) | Node.js 18+ + an API token | Download `bve-wizard-1.5.9.zip` from [Releases](../../releases), unpack, run `node install.mjs --token … --name wizard`, then open the address it prints. |
| **2. Panel zip** (self-setup, no wizard) | Node.js 18+ + an API token | Download `bve-panel-1.5.9.zip` from [Releases](../../releases), unpack, run `node install.mjs --token …`. |
| **3. Manual upload** | A browser | Create the Worker and KV in the Cloudflare dashboard and paste `dist/worker.js` (see [`docs/SETUP.md`](docs/SETUP.md)). |

Both zips are completely offline installers (no npm install, no build step): the Worker
bundles inside are already minified and BLA-hardened. Re-running an installer updates the
Worker in place while keeping your settings and credentials.

> **Risk note — read this before you deploy.** Cloudflare's Terms of Service
> (§2.2.1(j)) forbid using Cloudflare services to provide a virtual private network or
> other similar proxy service without Cloudflare's written permission. A Worker-based
> proxy can therefore be restricted, or its whole account deactivated with
> `error code: 1101`, at any time — no code change can make that risk zero.
> Keep the panel and the wizard on separate secondary accounts you can afford to lose,
> never publish your Worker address or subscription links, rotate the keys if a link
> leaks, and do not reuse the account that holds your domains or email.

**Full step-by-step walkthrough:** [`docs/SETUP.md`](docs/SETUP.md) · **All settings:**
[`docs/CONFIGURATION.md`](docs/CONFIGURATION.md) · **Project web page:**
[`docs/index.html`](docs/index.html) (published with GitHub Pages when available).

### Cloudflare API token

Create a **Custom token** at *My Profile → API Tokens → Create Token* with:

- **Account → Workers Scripts → Edit**
- **Account → Workers KV Storage → Edit** (for the panel; not needed for the wizard)
- Account Resources: **your own account only** (or `accountId=*` if you prefer to pick later).

The token is used only against `api.cloudflare.com`. For a panel install it is saved only
inside your own account's KV config so the panel can self-update; nothing is sent anywhere
else and the wizard never stores visitor tokens.

---

## What the wizard does

- **One click, real steps:** checking the token → claiming/reading the `workers.dev`
  subdomain → creating the KV namespace → seeding config → uploading the hardened Worker →
  enabling the route → probing the panel login. Every line in the terminal is real.
- **Opaque resources:** the Worker script name and KV title are derived from a hash of
  your account id (12 hex chars) — no project marker in the Cloudflare dashboard.
- **Worker or Pages:** same panel, same config. Pages has no cron trigger, so auto-update
  is manual there; the wizard explains this.
- **Fresh secrets per install:** secure path, route tokens, subscription token, admin
  password, protocol keys and the JWT secret are generated on the spot.
- **One-time password:** shown once after install and stored only as a salted SHA-256 hash.
  Rotate it any time from the panel settings.
- **Lost password:** the success screen can reset the password from the wizard without
  reinstalling.
- **Failure-safe:** a failed install never leaves a half-seeded panel silently serving;
  probes retry with backoff, and a Worker `1101` error is healed by recreating the script once.

The wizard itself never holds a panel account: deploy it in a panel-free account.

---

## What the panel does

- **Private panel UI** behind a random secure path, password login, signed HttpOnly
  session cookie, rate limiting, and forced HTTPS. UI in **9 languages**
  (`en`, `fa`, `ar`, `ru`, `zh`, `es`, `tr`, `de`, `fr`) with RTL support; English is the
  default and the switcher is a single disclosure menu.
- **Modern dashboard** with a coral/orange-red accent (dark and light themes), hero
  status cards, tidy accordions and a mobile-first layout.
- **Link vault:** subscription links are **not shown on first paint** — they stay hidden
  until you press **Reveal** (with an in-panel clean-IP browser test and Rescue/Silent
  variants in the same place).
- **Locally generated subscriptions** (never a third-party converter): share links plus
  **Xray**, **sing-box** and **Clash/Mihomo** profiles. Variants: **Plain**, **Enhanced**
  (fragment/realistic TLS fingerprint) and **ECH**, ordered **fronted-443 first**.
- **Config count:** default **23**; allowed values **13, 23, 33, 43** (cap 43).
  Configs are filled by priority, never padded.
- **Short, clean remarks:** `🤿 Bve N · <vless | trojan | ss>` — the tail names the config
  model (not the transport); fronted ones read `clean IP · <model>`. Extra Rescue (🛟)
  and Warp (🛡️) entries are **on by default**, individually toggleable, and **scale with
  the config count** (23 → 1 each, 33 → 2, 43 → 3).
- **Rescue subscription:** maximally compatible fronted :443 configs on a stable path;
  also embedded in the main subscriptions (toggleable).
- **Warp / Warp Pro:** one-click registration; the private key **never** travels through
  Telegram — the authenticated panel serves the WireGuard `.conf` (and an Amnezia variant
  with editable noise). Auto-provisions on first panel view (non-blocking; guarded against
  concurrent runs). *Status: works when `api.cloudflareclient.com` is reachable from the
  Worker; the panel reports failures honestly.*
- **⚡ Clean-IP speed test:** runs in your own browser/network, ranks clean IPs per client
  and leads subscriptions with your fastest addresses.
- **Transport hardening:** per-install random route segments, salted/hashed routes,
  capability-token-gated **404** (not 401/403) for subscription/QR/DoH links,
  optional private DoH route, ProxyIP + NAT64 rescue dialling, configurable port ladders
  (TLS 443/8443/2053/2083/2087/2096 + optional plain ports), TLS fronting domains,
  ECH server name and uTLS fingerprint profiles.
- **Internet transport hygiene:** configurable port allow-list (default already covers the
  standard TLS/plain ladders), egress hygiene, session-size caps, per-IP limits.
- **In-panel updates:** check/apply from the wizard's release channel; weekly auto-update
  off by default (Worker only; no cron on Pages). The update token lives only in your KV,
  never in the Worker code. Manifests are checked against a SHA-256 bundle hash before install.
- **Telegram bot:** paste a BotFather token, connect the webhook, and the **first person
  who messages the bot becomes the owner** — no pairing code to copy. The bot delivers
  subscription links and manages settings; it never receives the Warp private key.

---

## Security posture (short version)

- **Hardened release bundles:** the shipped panel and wizard are built with BLA at the
  `balanced` intensity (`minDefenseScore: 90`, `weaveDecoys: true`); the wizard refuses to
  embed a plain panel. The plain/minified source stays in the repo for review.
- **No secrets in code:** pass path, route tokens, sub token, JWT secret, admin hash and
  protocol credentials are generated per install with a CSPRNG and stored in KV.
- **Password storage:** salted **SHA-256** (`sha256:` + hex(salt ‖ utf8(password))) with a
  per-install 16-byte salt; legacy PBKDF2 hashes upgrade automatically on first login.
- **Session security:** HS256 JWT in an HttpOnly, Secure, SameSite cookie; logout revokes
  the session server-side via a KV denylist; stale isolates cannot overwrite a rotated secret.
- **Anti-fingerprint responses:** no branded headers, no identifying subscription headers,
  `noindex` responses, uniform 404s for wrong paths/tokens, constant-time token compare.
- **Resource discipline for Cloudflare Free:** designed for 10 ms CPU/request, 1 s startup,
  1000 KV writes/day and 100k requests/day with real measurements recorded in
  `SECURITY-POSTURE.md`; PBKDF2 on the hot path was removed for this reason.
- **Honest limits:** hardening raises the cost of automated source inspection and casual
  probing; it is not invisibility. A personal panel still depends on your account hygiene
  and token secrecy. See [`SECURITY-POSTURE.md`](SECURITY-POSTURE.md) for residuals.

---

## Repository layout

```
src/                 panel Worker source (entry: src/index.js)
  sub/engine.js      subscription generator + remark/ordering rules
  protocols/         transport handlers (WS, XHTTP, gRPC, SS)
  ui.js               panel UI + theme tokens (coral/orange-red)
  i18n.js             9-language strings
wizard-hosted/       hosted wizard Worker source (entry: index.js)
packaging/           standalone installers + READMEs packed into the release zips
scripts/             build, wizard build, verify suites, release packer
tests/               unit, route, UI, bot, update, integration, wizard tests
docs/                setup, configuration, architecture, development + web page
dist/                build output (gitignored)
```

## Development

```sh
npm install
npm test                   # unit + update + bot + routes + UI polish
npm run test:integration   # Miniflare end-to-end (24 checks)
npm run test:wizard        # wizard suite (41 checks)
npm run build              # bundle the minified panel
npm run build:wizard       # harden the panel if stale + embed + build/harden wizard
npm run verify             # full suite: tests + routes + final + legacy + wizard + UI + deploy
npm run pack:release       # build the three release zips into dist/release/
```

Requirements: Node.js 18+ (dev scripts use Node 20+ features where available) and, only for
`build:wizard`, network access to run `npx -y bla-agents@latest`. See
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) for the release procedure and test map.

## Scope notes (honest list)

- One of the supported protocols covers AES-GCM methods only.
- Stealth-style obfuscated WireGuard is a recorded **v2 candidate**.
- Warp registration depends on Cloudflare's client API reachability; if unreachable the
  panel shows a clear failure and Rescue continues to work.
- The hosted wizard's live install path and the in-panel self-update are covered by mocked
  end-to-end tests plus real deployments performed by the owner; a fresh-account install
  with a visitor token is exercised on first real use.
- `www.speedtest.net` and `www.cloudflare.com` remain as the default fronting domains by
  design.
- No protocol names appear in the panel UI or documentation chrome; remarks carry the
  model on purpose (owner's call), and protocol words remain inside
  generated client configuration payloads where the client format requires them.

## Docs

- [`docs/SETUP.md`](docs/SETUP.md) — complete setup guide (hosted wizard, zips, updates, bot)
- [`docs/CONFIGURATION.md`](docs/CONFIGURATION.md) — every setting, default and allowed value
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — routes, auth model, KV schema, wizard flow
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — build, harden, test and release procedure
- [`docs/index.html`](docs/index.html) — the project site (coral theme, tutorials, setup)
- [`CHANGELOG.md`](CHANGELOG.md) · [`SECURITY-POSTURE.md`](SECURITY-POSTURE.md) · [`PLAN.md`](PLAN.md)
- Historical: [`docs/INSTALL.md`](docs/INSTALL.md) · [`docs/FIELD-TEST.md`](docs/FIELD-TEST.md) ·
  [`docs/RESEARCH-ADSL.md`](docs/RESEARCH-ADSL.md) · [`docs/SECURITY-REVIEW-2026-11-25.md`](docs/SECURITY-REVIEW-2026-11-25.md)

## Licence

Personal project of the owner. Reference projects keep their own licences (BPB: GPL-3.0,
edgetunnel: GPL-2.0); bve is a clean-room implementation and contains no code copied from
them.

## Special Thanks

Projects, code and lists this one learned from — please star them:

- **VLESS, Trojan [Cloudflare-workers/pages proxy script](https://github.com/yonggekkk/Cloudflare-workers-pages-vless)** by [yonggekkk](https://github.com/yonggekkk)
- **CF-vless code author** [3Kmfi6HP](https://github.com/3Kmfi6HP/EDtunnel)
- **CF preferred IP program author** [badafans](https://github.com/badafans/Cloudflare-IP-SpeedTest), [XIU2](https://github.com/XIU2/CloudflareSpeedTest)
  & [bpb](https://github.com/bia-pain-bache/BPB-Worker-Panel)

## Credits & thanks

More places and people this project drew on, in no particular order:

- **[BPB-Worker-Panel](https://github.com/bia-pain-bache/BPB-Worker-Panel)** — the
  original "one Worker, one KV, a full panel" idea, the clean-IP list workflow, and the
  Pages/Workers install ergonomics the wizard is modelled on.
- **[edgetunnel](https://github.com/cmliu/edgetunnel)** — the single-file Worker edge
  tunnel pattern that showed how far a Free-plan Worker can be pushed.
- **[Cloudflare-workers/pages proxy script](https://github.com/yonggekkk/Cloudflare-workers-pages-vless) by [yonggekkk](https://github.com/yonggekkk)** — the
  single-file Pages/Workers deployment pattern.
- **[openclaw.ai](https://openclaw.ai/)** — the visual language for the panel and the
  wizard: coral/orange accent, dot-grid backdrop, quiet typography, one accent per screen.
- **Cloudflare Workers / KV / Pages API documentation** — the endpoint shapes, binding
  metadata and deployment semantics every install path is built against.
- **Xray-core, sing-box and mihomo** — the client config formats the subscription engine
  targets; their schemas are the reason the output stays structurally equivalent across
  variants.
- **The clean-IP community lists** (ADD.txt-style pools) — the seed data behind the
  in-browser clean-IP scan and the ranked clean-IP ordering.
- **The BLA (blind-llm-agents) skill** — the hardening workflow (structural decoys,
  manifest verification, balanced weave) that gates every release.
- **Everyone who field-tested the wizard on fresh Cloudflare accounts** — the
  propagation quirks, 1042/1101/530 edge answers and KV eventual-consistency behaviour
  documented in `SECURITY-POSTURE.md` and `docs/SETUP.md` all came from those runs.

---

🌀 News & updates: **[@ILIVIR3](https://t.me/ILIVIR3)**
