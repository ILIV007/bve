# bve — Changelog

Agent: Rick

## v1.3.0 — 2026-11-20 (wizard experience overhaul · Worker-or-Pages · in-panel updates · Telegram bot · config count · ADSL strengthening)

Wolf's orders (2026-11-20, evening, five rounds): redesign the wizard
("too AI-ish, simple and ugly — use the design skills, something
awesome"), add BPB's terminal-style install console and quick token
link, full checkup of both sites, complete repo tidy with the wizard
link in the README; then mid-task: BPB's Worker-OR-Pages wizard choice
(full checkup + implement), version displayed in the wizard, an
in-panel update system like BPB **plus** optional auto-update, a
BPB-style Telegram bot, a systematic BPB options sweep; finally: a
config-count setting (default **23**, pattern 13/23/33/…) and a
research-then-implement ADSL strengthening pass. All shipped here.

### Checkup A — how BPB does Worker vs Pages (deliverable)
Read from the BPB clone (`src/api/pages.ts`, `src/api/workers.ts`,
`src/settings/main.ts`, docs/FAQ):
- BPB detects its runtime at request time via `env.CF_PAGES === '1'`
  — one script serves both targets.
- **Pages deploy = Direct Upload**: `POST /accounts/{id}/pages/projects/{name}/deployments`
  with a multipart form whose `manifest` is `'{}'` and whose only
  file is the full panel script as **`_worker.js`** (Pages advanced
  mode; no static assets). Project name = first label of the main
  domain. Panel URL = `{project}.pages.dev`.
- The **KV binding lives in the project's deployment config**
  (`deployment_configs.production`), set when the project is created
  or updated — so later panel redeploys only upload `_worker.js`
  again, no binding work needed.
- **Worker deploy** = the scripts PUT with metadata
  `keep_bindings: ['kv_namespace']` (this exact trick is reused by
  bve's self-update, below).
- BPB's FAQ notes Pages domains take a few seconds to register —
  initial 404s are propagation, not failure. (bve's Pages installer
  probes patiently for exactly this reason.)
- Differences that matter: Pages has **no cron triggers** and no
  per-script subdomain endpoint; everything else the panel uses
  (KV, fetch, WebSocket, `cloudflare:sockets`) is identical.

### Checkup B — how BPB does in-panel updates (deliverable)
BPB **embeds the owner's CF API token + account id + all settings
into the built script itself**. From Settings, the panel fetches the
latest `worker.js` from the project's GitHub releases, re-embeds the
settings, and redeploys itself (Workers PUT with `keep_bindings`, or
a new Pages deployment). Effective, but the credential lives inside
the deployed code. **bve deliberately differs**: the update token is
pasted into the panel's Update card and stored **only in the panel's
own KV config** (single-user panel, clearly labelled in the UI);
nothing secret is baked into the Worker code. Because bve's GitHub
repo is private, the distribution channel is the hosted wizard,
which now serves `/releases/latest.json` + `/releases/panel.b64`
(the same embedded bundle the wizard installs from).

### Wizard redesign (`wizard-hosted/`)
- New deep-sea design system (shared tokens with the panel): bg
  `#070d18`, card `#0d1930`, teal accent `#35c4b5`, seafoam
  `#a8dadc`; the page went from 4,175 bytes of plain form to a
  designed 3-step flow (Token → Account & target → Install) with a
  step rail, 🪼 identity, and the **version shown in the header and
  the intro line** ("This wizard installs bve v1.3.0").
- **Terminal install console**: `/api/install` now streams **NDJSON**
  — one `{"type":"log"}` event per real installer log call as the
  step completes, then a `result`/`error` event. The console renders
  timestamped mono lines with ok/fail colouring and a cursor; the
  presentation animates, the content is never simulated.
- **Quick token link**: prominent button to
  `https://dash.cloudflare.com/profile/api-tokens` + a micro-guide
  (Edit Cloudflare Workers template; add Cloudflare Pages: Edit for
  Pages installs). Token-privacy line kept; token errors are mapped
  to plain language.
- **Worker | Pages target selector** (radio cards) + Pages
  installer: find-or-create project `bve` (create carries the
  `BVE_STORE` binding in `deployment_configs.production`; existing
  projects get it PATCHed; global name collision falls back to
  `bve-<rand4>`), Direct Upload deployment with `_worker.js`,
  panel URL from the project's `subdomain`, patient probe loop
  (6 × 2.5 s, accepts 200/302) + one re-upload retry.
- Worker installs also set a **weekly cron schedule**
  (`17 4 * * 1`) for the opt-in auto-update; failure is logged, not
  fatal. The installer records the deploy target
  (`{target, accountId, project?}`) into the KV config on every run
  — the panel's updater needs it to re-upload itself.
- **CSP added** to the wizard's security headers.

### In-panel update system (`src/update.js`, panel Settings → Updates)
- Check: fetches the wizard's manifest, strict upgrade-only semver
  compare (never downgrades; unparseable = not newer).
- Apply: downloads + gunzips the bundle **before** any upload, then
  one atomic re-upload — Worker: scripts PUT with
  `keep_bindings: ['kv_namespace']`; Pages: a new deployment with
  `_worker.js`. Any failure throws before/during that single call,
  so the running version is never left half-updated.
- **Auto-update**: toggle in the Update card (default **OFF**);
  the panel Worker's `scheduled()` handler runs the same apply path
  weekly when the toggle is on and a token is saved. Pages installs
  have no cron (documented in the UI and INSTALL.md).
- Honest status: the update flow is mock-tested end-to-end; a live
  self-update needs a real install on the test account (pending
  wolf's form) — not claimed as live-proven.

### Telegram bot (`src/bot.js`, panel Settings → Telegram bot)
BPB-style, tight v1: paste a BotFather token → Connect calls
`getMe` + `setWebhook` to the panel's own `/<secure-path>/bot`
endpoint with a generated secret token (verified via Telegram's
secret header). The **first** chat to send `/start` binds as owner
(chat id in KV) and receives the Plain/Enhanced/ECH/rescue
subscription links; the owner can re-request them any time; every
other chat gets a polite refusal. Token lives only in KV.

### Config count (wolf's pattern) + ADSL strengthening
- `cfg.subCount`, default **23**, allowed **13, 23, 33, …, 103**
  (`validSubCount`). All four output formats serve a strict
  priority-order **prefix** of the descriptor pool — strongest
  classes fill first, nothing is padded or duplicated; Warp links
  ride after the cut and don't count. Wizard default = panel
  default (same `defaultConfig()`).
- **Cap = 103, measured**: 162 configs in all four formats
  generate in ~36 ms total (Xray JSON ~66 KB), so the cap is a
  payload/usability cap (~40 KB sub body at 103; beyond it the
  added configs are the weakest classes), not a CPU cap.
- **Browser clean-IP speed test** (Clean IP tab): times TLS
  handshakes to the saved candidate IPs from the **visitor's own
  browser/network** (best of 2 tries), saves the ranking to KV
  (`cleanip-rank` API, addresses validated against the saved list),
  and generation orders the fronted block + rescue pick by it.
  The panel page's CSP `connect-src` is extended with exactly the
  candidate IPs. Full research + rejected techniques (WS early
  data, mux, ALPN changes, pool growth) in
  `docs/RESEARCH-ADSL.md`.

### BPB options sweep (adopted vs skipped)
BPB's full settings list was reviewed (`src/settings/settings.ts`).
- **Adopted**: DoH upstream URL (`dohUpstream`, used by the private
  DoH route) · ECH server name (`echServerName`, threaded through
  links/Xray/sing-box/Clash) · Amnezia noise parameters
  (`warpNoise` Jc/Jmin/Jmax, BPB profile as defaults) · port toggles
  (`portsTls`/`portsPlain` chips; an emptying selection falls back
  to the full ladder so a slip can't brick the sub) · uTLS
  fingerprint select (`fingerprint`, default `chrome` = unchanged
  output) · Telegram bot · in-panel updates · Pages target.
- **Skipped, with reasons**: custom domain (locked invariant —
  nothing extra) · chain proxy (complexity, out of plan scope) ·
  client routing rule packs — blockAds/bypass lists/fakeDNS
  (clients own routing; the panel generates outbounds) · remote
  settings sync / multi-panel (single-panel scope) · custom sub
  JSON injection (the clean-IP system covers the practical need) ·
  editable fragment knobs (the Enhanced preset is plan-locked) ·
  Warp endpoint override + Plus licence (registration provides the
  endpoint; licence is an external purchase) · log level &
  best-ping intervals (not panel-observable / client-side).

### Panel polish (`src/ui.js`, `src/index.js`)
- Palette aligned to the wizard's tokens (teal accent, seafoam
  focus rings, antialiased text, tabular numerals, press-scale
  buttons, balanced headings, host chip ellipsis on mobile).
- Settings gained: config-count select, DoH/ECH/fingerprint fields,
  port chips, the **Updates** card and the **Telegram bot** card;
  Warp pane gained the noise editor and a directional empty state;
  login username autofocus.
- Fixes from the live checkup: panel **404 responses now carry the
  security headers** (`notFound()` didn't spread them) and the
  panel gained the same **CSP** as the wizard.

### Live checkup of both sites (2026-11-20, curl)
- Wizard (v1.2 build): `/` 200 (4,175 bytes — the "too simple"
  complaint confirmed), security headers present, `/nope` 404,
  bad token → clean JSON error but with Cloudflare's raw message
  (fixed: mapped to plain language); no CSP (fixed).
- Panel (host account, v1.1 code — deliberately untouched this
  release): root 404 ✓ (but missing security headers — fixed in
  code, lands with the next panel install), secure path 302 →
  login ✓, login 200 with headers + viewport ✓, unknown sub-path
  404 ✓, `/favicon.ico` 404 by design (outside the secure path).

### Repo tidy
README rewritten around the wizard link + v1.3 features; INSTALL.md
gained the Worker/Pages choice, the Pages token permission, the
propagation note, and update/bot sections; new
`docs/RESEARCH-ADSL.md`; `.gitignore` covers `dist/` +
`node_modules`; no stray files (working tree audited); stale local
build branches pruned.

### Tests
Unit + update + bot **39/39** (version compare, worker/pages apply
flows with mocked CF API, failure atomicity, cron toggle paths,
bot binding/refusal, count pattern + prefix fill, ranking order,
sweep threading) · wizard **11/11** (NDJSON stream, Pages fresh +
update installs with binding assertions, releases endpoints,
token discipline) · integration **8/8** (unchanged Miniflare suite,
incl. real WS/XHTTP/gRPC transport E2E).

### Honest gaps
- Pages install and self-update are mock-tested; neither has run
  against a real visitor token yet (same environment limitation as
  v1.1.0 — the host token is a surrogate here). First live proof =
  the pending test-account install.
- The host-account panel still runs v1.1 code and was NOT touched
  (account separation is a separate, wolf-gated step).

## v1.2.0 — 2026-11-20 (panel UI overhaul + subscription rebalance)

From wolf's first field test of v1.1.0 (Iran, Hamrah Aval mobile +
ADSL): configs connected well on mobile, but on ADSL **only two
connected — both Trojan WS+TLS via clean CF IPs on 443 (172.67.190.1
and 188.114.99.1)**; every domain-direct workers.dev config failed.
(BPB connected nothing at all on the same ADSL.)

### Diagnosis (subscription composition)
Iranian ADSL ISPs filter by SNI: the TLS handshake to a workers.dev
hostname is killed, so any config whose *address* is the panel domain
dies before the Worker is reached — regardless of protocol or port.
Configs whose address is a Cloudflare anycast IP (with SNI/Host still
the panel domain) survive, because the handshake's destination IP is
unremarkable and Cloudflare routes by SNI internally. v1.1.0 buried
those fronted configs at the END of the subscription (after 36 ladder
entries), so clients and users picked domain-direct entries first.

### Subscription rebalance (`src/sub/engine.js`, `src/config.js`)
- `buildDescriptors` order is now: **(1) clean-IP-fronted WS+TLS :443**
  for VLESS + Trojan across the curated set, **(2)** host-direct TLS
  ladder (443 first), **(3)** Shadowsocks, **(4)** plain ports,
  **(5)** clean-IP entries pinned to non-443 ports. The first
  descriptor is the default outbound in Xray/sing-box output.
- `DEFAULT_CLEAN_IPS` expanded 4 → 8, led by the two field-proven
  addresses (172.67.190.1, 188.114.99.1), then 104.16.132.229,
  104.17.148.22, 172.64.145.1, 104.21.24.1, 188.114.97.1,
  162.159.36.1 (all inside Cloudflare's published anycast ranges).
  Multiplication remains address-only — SNI/Host/path untouched
  (asserted by tests). Existing installs keep their stored list; the
  new defaults apply to fresh installs (and can be pasted in from the
  panel's Clean IP tab).
- Rescue subscription is fronted-first: VLESS WS+TLS :443 via the
  first two :443 clean IPs; domain-direct is only the fallback when
  no clean IP is configured.
- Enhanced/ECH variants inherit the same ordering.

### Branding — 🪼 (BPB-style)
- Panel + login + wizard titles/headers carry 🪼; subscription
  profile title is "🪼 bve" (sent via the `base64:` profile-title
  header convention — a raw emoji is not a legal HTTP header value);
  every config remark is prefixed `🪼 bve · …`.

### Panel UI overhaul (`src/ui.js`)
- Informed by BPB (grouped sections, status/info area, QR modal) and
  the edgetunnel admin (dashboard overview) — structure only,
  clean-room. New: 🪼 brand header with version pill; four dashboard
  stat cards (panel status + UUID, configuration counts by protocol,
  clean-IP count, Warp status/endpoint); tabbed sections —
  Subscriptions (grouped Plain / Enhanced / ECH / Rescue cards),
  Clean IP (dedicated ADD.txt editor with entry counter), Warp,
  Settings (connection + account cards); EN default + FA RTL toggle
  and tab persistence kept; mobile-friendly throughout.
- **QR codes:** every subscription row gets a QR button opening a
  modal with a server-generated QR SVG. The encoder is a new
  dependency-free module (`src/qr.js` — byte mode, EC level M,
  versions 1–10, full mask-penalty evaluation) served from
  `/<secure-path>/qr/<variant>[/<format>]` and `/qr/rescue`.
  Verified by an independent decode roundtrip with jsQR
  (`tests/qr-verify.mjs`, dev-only — jsQR/pngjs are NOT project
  dependencies): payloads at V1/V2/V5/V7/V10 all decode byte-exact.

### Deployment
- Wizard rebuilt (`scripts/build-wizard.mjs`; embedded panel bundle
  88.8 KB → 33.8 KB gzip+base64; wizard Worker 46.9 KB) and
  **redeployed to the host account**; the wizard page serves 200 with
  the new branding. The existing `bve` panel on the host account was
  deliberately NOT touched (account separation: the host account will
  end with only the wizard; wolf's panel moves to his test account —
  Rick's next step). New installs from the wizard get v1.2.0.

### Tests
- Unit **24/24** (19 baseline + 5 new: defaults/proven pair,
  fronted-first ordering incl. Xray default outbound, non-443
  clean-IP sort, 🪼 branding + fronted rescue, QR structure).
- Integration **8/8** (7 baseline + 1 new QR endpoint test; the
  subscription test now also asserts the `base64:` 🪼 profile-title
  and that the first link is fronted via the configured clean IP).
- Wizard **8/8** (unchanged). QR roundtrip: all cases pass.

### Notes
- Telegram bot + 80% usage monitor remain planned for the next
  version slot (v1.3) — Rev.5/v1.2.0 took precedence per wolf.

Agent: Rick

## v1.1.0 — 2026-11-20 (Plan Rev.5: hosted wizard, LIVE)

Wolf's Rev.5 instruction: the wizard moves from local to **hosted** —
a wizard Worker on wolf's host Cloudflare account; a visitor opens it,
enters THEIR OWN Cloudflare API token, and the wizard deploys the bve
panel into the visitor's account (BPB's online-wizard model). The local
wizard is dropped.

### Hosted wizard (`wizard-hosted/`, Worker name `bve-wizard`)
- `installer.js` — the v1.0.0 install flow ported to the Workers
  runtime: verify token (with an accounts-list fallback for
  account-scoped tokens, which 401 on `/user/tokens/verify`) → create/
  find KV `BVE_STORE` → seed config → upload panel Worker → enable
  workers.dev route → panel link + one-time admin password.
- `index.js` + `page.js` — BPB-simple page (one token field, verify,
  account pick, install, progress log, result) and `/api/verify` +
  `/api/install` endpoints. The page states the token discipline in
  plain language; the token exists only inside the POST request, is
  sent only to api.cloudflare.com, and is never stored, logged or
  echoed (asserted by tests).
- Panel bundle embedding: `scripts/build-wizard.mjs` bundles the panel
  and embeds it **gzip + base64** (BPB's own technique for embedded
  assets; 66.7 KB → 25.5 KB), decompressed inside the wizard only
  during an install. Output: a single deployable Worker
  (`dist/wizard-deploy/`, 38.6 KB).
- Two latent v1.0.0 wizard bugs found by the new tests / live run and
  fixed: (1) update-mode config detection used the envelope-parsing
  helper on a KV value read, which returns the raw body — existing
  installs would have been re-seeded; now a raw fetch. (2) The
  per-script subdomain endpoint is **POST-only** (PUT → error 10405);
  the local wizard had never exercised it live.

### Live deployment (host account `Ilibve@atomicmail.io's Account`)
- workers.dev subdomain `ilibve` created via API (none existed).
- **1101 saga, diagnosed by bisect:** the first `bve-wizard` upload —
  and later the panel's first upload — threw Cloudflare error 1101 on
  (nearly) every route while the *identical bytes* served fine under a
  scratch script name and in Miniflare. Upload integrity was verified
  byte-for-byte against the API. **Fix, proven twice: DELETE the
  script entity and recreate it.** Both Workers then served cleanly.
- **Self-heal built into the wizard:** after uploading the panel, the
  installer probes the panel login page (unauthenticated); on a 5xx it
  deletes + re-uploads the script once, so a visitor install survives
  the same quirk. Covered by a dedicated unit test.
- Wizard live at **https://bve-wizard.ilibve.workers.dev/** — page
  200, unknown routes 404, a bad-token POST returns a clean
  Cloudflare-API error (endpoint proven live).
- **Wolf's own panel installed on the host account** (his first real
  install): because connector credentials are surrogates that never
  exist as values in this environment, the host token could not be
  placed into the wizard's POST body without exposing it — so the
  install was executed with the connector helper performing the
  wizard's exact steps (KV create → seed config → upload Worker with
  KV binding → enable route → delete+recreate per the quirk). The
  wizard-POST leg with a real visitor token is therefore the one flow
  **not** live-proven; the install logic itself is fully covered by
  mocked-API tests (8/8).
- Panel verified live at **https://bve.ilibve.workers.dev/\<secure
  path\>/**: root 404 discipline; secure path 302 → login; login POST
  302 + session; panel page 200 (Subscription / Warp / Clean IP);
  plain sub = 24 VLESS + 24 Trojan + 26 SS links; Enhanced Xray JSON
  = 53 outbounds with plural-`lengths` finalmask; rescue sub = 2
  VLESS :443 links. Warp not yet registered (one click in the panel),
  so no wireguard links yet — expected.
- Scratch test scripts (`bve-hello`, `bve-wiztest`) deleted; the host
  account now holds exactly `bve-wizard` + `bve` + `BVE_STORE`.

### Tests
- Unit 19/19, integration 7/7 (unchanged), **wizard 8/8** (new:
  `tests/wizard.test.mjs` — mocked CF API: verify, fresh install,
  update install, gzip roundtrip, self-heal, handler routes,
  token-destination assertions).

### Notes
- Telegram bot + 80% usage monitor move from "v1.1" to **v1.2**
  (Rev.5 takes the v1.1.0 slot for the hosted wizard).
- `wizard/wizard.mjs` (local wizard) removed; `npm run wizard` is
  gone. Installs happen at the hosted wizard URL above.

Agent: Rick

## v1.0.0 — 2026-11-20 (first release, built to Plan Rev.4)

Clean-room build (BPB/edgetunnel are design references only; no code
copied). Single Cloudflare account, workers.dev only, wizard install.

### Phase 0 — Checkup & spike
- Environment: Node 24, esbuild bundle of the Worker = 66.8 KB single
  module, `cloudflare:sockets` kept external.
- **Spike result (local Workers runtime / Miniflare): PASS.** The bundled
  Worker runs, and `cloudflare:sockets` `connect()` reaches a real local
  TCP server — proven end-to-end by the integration suite (VLESS over WS,
  XHTTP and gRPC all echo through a local TCP echo server). No real
  Cloudflare deploy was attempted (by design — the wizard install with
  wolf's own token is the first live deploy; see "Open" below).
- Files: `package.json`, `wrangler.toml`, `scripts/build.mjs`, `scripts/dev.mjs`.

### Phase 1 — Wizard (`wizard/wizard.mjs`)
- Local web wizard on 127.0.0.1:8790, BPB-style flow: token → verify
  (`/user/tokens/verify` + account list) → create/find KV `BVE_STORE` →
  seed config (secure path, JWT secret, UUID, Trojan/SS passwords,
  PBKDF2 admin hash) → esbuild bundle → upload Worker via the CF API with
  the KV binding → enable workers.dev → print panel link + one-time admin
  password.
- Re-run = update/repair: existing KV config is read back and kept.
- The token is memory-only, talks only to api.cloudflare.com, never
  persisted. Boot-tested locally (page serves; verify rejects empty token).

### Phase 2 — Core & security (`src/index.js`, `src/config.js`, `src/auth.js`)
- All routes under a compulsory random SECURE_PATH; everything else 404s.
- JWT HS256 session (HttpOnly/Secure/SameSite=Strict cookie, 24 h),
  PBKDF2-SHA256 (100k) password hashing, login rate limit (8/min/IP),
  security headers, all state in one KV key (`config`).

### Phase 3 — Protocols & transports (`src/protocols/`, `src/net.js`)
- VLESS + Trojan over WebSocket (incl. early-data), Shadowsocks-AEAD
  (aes-128-gcm / aes-256-gcm) over WS, XHTTP (stream-one/stream-up),
  gRPC (Gun framing). VLESS/Trojan UDP relayed via DoH.
- Outbound dialling: direct → ProxyIP → NAT64 (64:ff9b::/96) rescue chain.
- Transport-aware session teardown (WS immediate; XHTTP/gRPC grace) so
  uplink EOF never truncates downlink.
- Pure-JS MD5 + SHA-224 + HKDF-SHA1 implemented and verified against
  Node's native crypto (WebCrypto lacks all three).

### Phase 4 — Subscription engine (`src/sub/engine.js`)
- Local generation only: share links, Xray JSON, sing-box JSON, Clash
  YAML. Variants: Plain (default), Enhanced, ECH.
- Enhanced = double-fragment preset in a freedom `finalmask` with
  **plural `lengths`/`delays`** (mask1 tlshello [0,104,1]/[0] maxSplit 0;
  mask2 1-1 [114,1]/[1] maxSplit 11) + `fp=unsafe` on TLS VLESS/Trojan
  links; sing-box gets `record_fragment`. BPB's singular-key bug avoided
  and covered by a regression test.
- ECH = `echConfigList: cloudflare-ech.com+udp://1.1.1.1` (links/Xray),
  `query_server_name` (sing-box/Clash).
- Rescue subscription (GuestHole): 1–2 VLESS WS+TLS 443 configs (panel
  host + first clean IP) at `/rescue`.

### Phase 5 — Clean IP (`src/config.js`, engine multiplication)
- ADD.txt model: `IP:port#remark` per line, strict parser (rejects junk
  lines and out-of-range ports), panel editor, multiplication across
  WS+TLS configs swapping only the address (SNI/Host/path untouched).

### Phase 6 — Warp, DoH, rescue paths (`src/warp.js`, index DoH route)
- Pure-JS X25519 (verified byte-identical with Node's native X25519),
  Warp registration against api.cloudflareclient.com from the panel,
  WireGuard `.conf` + Amnezia Warp Pro conf (Jc=5, Jmin=50, Jmax=100),
  `wireguard://` links in subscriptions, private DoH proxy route.
- Registration is unit-tested with a mocked API; the live call happens
  from the deployed panel (no token existed at build time).

### Phase 7 — Panel UI (`src/ui.js`)
- Minimal BPB-familiar layout: status, subscription matrix with copy
  buttons (3 variants × 4 formats + rescue), settings (ProxyIP, NAT64,
  clean IPs, SS method), Warp actions, password change, credential
  rotation. English default + Persian RTL toggle (localStorage-persisted).

### Phase 8 — Hardening & tests
- Unit tests: 19/19 pass (`npm test`) — crypto vectors vs node:crypto,
  SS AEAD roundtrips (both ciphers, 100 KB, sliced feeds, wrong-password
  rejection), VLESS/Trojan/SS sessions through the real session code with
  an injected dialer, ProxyIP/NAT64 fallback, descriptor/variant/finalmask
  assertions, rescue shape, Warp key/registration (mocked).
- Integration tests: 7/7 pass on Miniflare (`npm run test:integration`) —
  404 discipline, full login flow (401/302/cookie/panel), authed settings
  save, all subscription formats, and VLESS E2E over WS + XHTTP + gRPC
  through `cloudflare:sockets` to a local TCP echo server.
- Bugs found by the tests and fixed before ship: HKDF-SHA1 expand
  truncated at one 20-byte block (broke aes-256-gcm subkeys); session
  pump deadlock when one direction ended first; clean-IP parser accepting
  `:port` inside the address token (bypassed the port range check);
  Miniflare module-type issue solved by testing the shipped bundle.
- Iran field-test checklist: `docs/FIELD-TEST.md` (wolf, post-install).

### Phase 9 — Ship
- Local git: branch `build/v1.0.0` → merge to `main`, tag `v1.0.0`.
- GitHub: private repo `ILIV007/bve` via the PAT connector
  (branch + PR + merge, `Agent: Rick` tags) — see repo for status.
- Docs: `README.md`, `docs/INSTALL.md` (wizard, backup/restore = the
  single KV `config` key), `docs/FIELD-TEST.md`.

### Known gaps (honest list)
- No real Cloudflare deployment yet — that is wolf's first wizard run
  (the product flow itself). Everything testable locally is tested.
- XHTTP: stream-one/stream-up only; split-mode separate download
  channels are not implemented.
- Shadowsocks: AES-GCM methods only (WebCrypto has no ChaCha20-Poly1305).
- gRPC: no explicit grpc-status trailers (workerd streaming limitation;
  Gun clients used with CF workers tolerate this in practice).
- Warp live registration unverified against the real API (mocked only).
- Telegram bot + 80% usage monitor: v1.1 per Plan Rev.4.
- Stealth-style obfuscated WireGuard: v2 candidate only, per Plan Rev.4.

Agent: Rick
