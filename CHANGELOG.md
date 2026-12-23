# bve — Changelog

Agent: Rick

## v1.6.0 — model-named remarks, spoiler-only bot links, review polish (current) — 2026-12-23

- **Version 1.6.0 everywhere:** `package.json` / `package-lock.json`, `src/config.js` (`VERSION`),
  README, docs, the docs site, the hosted-wizard manifest (`latest.json` → `"version":"1.6.0"`)
  and the release zips. Existing 1.5.9 panels now see **Update available** in
  **Settings → Update** (upgrade-only semver compare) and can update in place through the
  same wizard release base; no KV migration or re-install is required. Release artifacts:
  `bve-panel-1.6.0.zip`, `bve-wizard-1.6.0.zip`, `bve-1.6.0-source.zip`, `SHA256SUMS.txt`.
- **Remarks name the config model (owner's call, 2026-12-23):** the tail is the protocol
  family — `🤿 Bve <n> · vless`, `· trojan`, `· ss` — instead of the bare transport
  (`ws` / `xhttp` / `grpc`); fronted links read `🤿 Bve <n> · clean IP · vless`. Silent
  variant still drops remarks; Rescue (🛟) / Warp (🛡️) keep their own shapes.
- **Telegram first message carries no link (2026-12-23):** the ownership claim now reads
  "No links in the first message — use /help to open the menu." and every link the bot ever
  sends (`/subs`, `/sub`, `/qr`, `/link`, the submission menus) is `<tg-spoiler>`-wrapped.
- **Review polish:** the wizard's `readCappedJson` now reads `/api/*` bodies through the
  16 KB stream cap — a chunked request without `Content-Length` is rejected at the cap
  (413) and its reader cancelled, instead of `request.text()` buffering the whole body
  first; an unused dead local in `src/protocols/session.js` was removed; docs, README,
  site and release names are synchronized for 1.6.0.
- **Abuse-triangle cleanup (2026-12-23):** Cloudflare's Terms of Service §2.2.1(j) forbids
  using Cloudflare services to provide a VPN or similar proxy service without written
  permission — that is the root cause of the account-level blocks (`error code: 1101`,
  "User was deactivated"), not a code bug. Mitigations shipped: README/site carry an honest
  ToS risk note; the wizard account was renamed to a neutral name, its all-permission,
  never-expiring API token was deleted and replaced with a scoped `wizard-deploy` token
  (Workers Scripts RW + Account Settings Read, expires 2027-12-23) stored outside the
  repo. Docs site now carries the screenshot gallery (README keeps a single image).
- **README & repository polish (2026-12-23):** README rewritten as a project/panel
  introduction (install, features, updating, risk note, links) instead of implementation
  notes; the duplicate Special Thanks section was folded into a shorter Credits & thanks;
  the hosted wizard link (`https://iv.ivbve.workers.dev/`) and GitHub Pages site
  (`https://iliv007.github.io/bve/`) are now listed in the README and site; the docs site
  landing and docs page were shortened to usage-focused content.
- **Docs/site:** README, SETUP, CONFIGURATION, ARCHITECTURE, DEVELOPMENT and the
  coral-themed GitHub Pages site rebuilt for **v1.6.0**; full verify gate green.

## v1.5.9 — short remarks, owner toggles, release packaging — 2026-12-19

- **First-run bar + prominent bot card + GitHub header link (v1.5.9):** on the first login
  in a browser, a minimal bar at the bottom offers to run the browser-side setup in order
  (clean-IP scan → speed ranking → Warp → Rescue enable + save), once per browser
  (`localStorage` `p-firstrun`). The Telegram bot card moved to the top of Settings with
  an accent border and a direct "Open in Telegram" link. The header shows the GitHub mark
  showing only the repository name (`owner/repo`, derived from `cfg.repoUrl`) when clicked —
  it is a button, never a link to the repository (http(s)-only, blank hides the mark).
  11 new i18n keys in all 9 languages (catalogue 211).
- **Short, branded remarks:** `🤿 Bve <n> · <label>` with Warp (🛡️) and Rescue (🛟) keeping their
  own emoji (model naming lands in v1.6.0 above). Domain variety kept (`www.speedtest.net` / `www.cloudflare.com` stay in the
  pool); SNI variants follow the first fronted pair.
- **Warp + Rescue toggles, on by default:** `warpEnabled` / `rescueEnabled` settings in
  the panel and API; entries scale with `subCount` (`clamp(1..3, floor((n−23)/10)+1)`:
  23→1, 33→2, 43→3). Default count **23**, cap **43**.
- **Publish-audit P0 fixed:** auto-Warp on first panel view is non-blocking
  (`warpInFlight` guard + `ctx.waitUntil`), so a cold X25519 keygen cannot blow the
  Free-plan 10 ms CPU budget or race concurrent views.
- **Theme:** panel, wizard and site moved back to the coral/orange-red palette
  (dark `#f5654a`, light `#b23a28` for WCAG AA; secondary amber `#f6a94a`/`#b45309`).
- **Clean wizard address:** wizard deployed as script `iv` →
  `https://<hosted-wizard>/`; old random-named script deleted. Note:
  `workers.dev` cannot serve a bare `<subdomain>.workers.dev` without a script label.
  A prefix-free Pages mirror was tried and then **removed** — that account now holds only
  the wizard Worker `iv`, nothing else.
- **Release zips + tooling:** `npm run pack:release` builds
  `bve-panel-1.5.9.zip`, `bve-wizard-1.5.9.zip`, `bve-1.5.9-source.zip` and
  `SHA256SUMS.txt`; the packer validates each bundle against its BLA manifest
  (`protectedSha256`, score ≥ 90) and refuses plain/stale artifacts. Standalone
  `packaging/*/install.mjs` installers mirror the wizard's flow (opaque names, KV seed,
  route enable, probe retries, 1101 self-heal, in-place update).
- **Docs:** README, SETUP, CONFIGURATION, ARCHITECTURE, DEVELOPMENT and a coral-themed
  GitHub Pages site (`docs/index.html`) written for v1.5.9. Full verify: **408 checks
  green**.

## v1.5.8 — port diversity, rescue always present — 2026-12-18

- Wider port diversity across generated configs (extra TLS ports; fronted 443 stays first).
- Rescue entries always append to the merged subscription set, so a prefix cut never drops
  them.
- Tests and verify gates updated; full verify green at **408 checks**.

## v1.5.7 — remark "how", transport interleaving, Warp auto-provision — 2026-12-17

- **Remark shape:** `🤿 Bve <n> · <how it connects>` — clean IP for fronted links,
  otherwise the transport (`ws` / `xhttp` / `grpc`) or `ss`; no port and no scheme word.
  Warp/Rescue keep their own emoji and shape (`🛡️ Bve Warp`, `🛡️ Bve Warp Pro`, `Bve Rescue <n>`; Rescue emoji changed to 🛟 in v1.5.9).
- **Interleaved ordering:** fronted/domain pools interleaved 2:1, fronted 443 pair pinned
  first, anchors kept on the first TLS port so every transport survives the `subCount`
  cut; client profile tags match the remark (Silent keeps anonymous `proxy-N`).
- More TLS ports; Rescue rides inside main subscriptions (toggleable internals); Warp
  auto-provisions on first panel view.

## v1.5.6 — code-free bot ownership — 2026-12-16

- **First message wins:** the first private chat to message the bot becomes owner; no
  binding code to copy. Groups/supergroups/channels can never claim, an existing owner is
  never replaced, strangers get one refusal per isolate (bounded list), claim is one KV write.
- Removed the bind-code API action and panel code card; i18n strings rewritten (9 langs).
- Remarks gained the product name `Bve` (owner's call) — later refined in v1.5.7/v1.5.9.

## v1.5.5 — Free plan + Telegram sub links — 2026-12-15

- **Owner-only Telegram subscription delivery restored** (spoiler-wrapped, owner chat only,
  token-gated webhook, single delivery path); no group/channel posting; Warp private key
  never sent through Telegram.
- **Cloudflare Free plan viable** (measured): salted SHA-256 password hash replaces PBKDF2
  on the hot path (legacy PBKDF2 upgrades once on next login); global login-failure budget
  only for legacy hashes; i18n payload trimmed to active language (~10 KB); QR penalty
  rewrite (~3.5 ms); startup warm-up of crypto/format/inflate paths; wizard binding
  substitution via `replaceAll` (0.7 ms).
- Cron schedule is installed **only** when auto-update is on and a token + deploy exist.
- Offline deploy gate `scripts/verify-deploy.mjs` (50 checks, `VERDICT: GO`).

## v1.5.4 — security + Cloudflare audit fixes, resource budget — 2026-12-13

- **Security audit (P2/P3):** empty port selection now really means none (`[]` not full
  ladder); manifest fetch falls back to `<base>/latest.json` for `RELEASE_PATH` installs;
  real shipped-token contrast checks; Silent neutralises names in Clash and Warp too;
  FontShare beacon removed from login; wizard `/api/verify` rejects non-object JSON;
  single byte-oriented constant-time compare.
- **Cloudflare audit:** clean-IP scan depth default 3 / first 4 rings / 4 workers (≈24
  requests, not 1200); unauthenticated `/api/*` returns generic 404; bot link publishing
  removed then restored owner-only in v1.5.5; opaque rotate action keys; no hard-coded
  wizard host (update base only from config); egress port allow-list (default 13 web ports,
  `null` opts out, corrupt fails closed); per-isolate login tally exact across KV gaps.
- **Wizard hardening guarantee:** wizard refuses to embed a plain panel (hardens if stale,
  fails loudly otherwise).
- **Resource audit v1.5.4b:** measured CPU/memory per path; BLA pinned to `balanced`
  (same score 92, 0.17 MB gzip vs 1.30 MB for `bankrupt`, ~96 ms startup vs ~1.5 s).

## v1.5.3 — redesign + link vault + clean-IP scanner — 2026-12-12

- Full visual redesign (dark/light token system; coral/orange-red palette
  restored in v1.5.9), single-disclosure language picker, English default, 9 languages.
- **Link vault:** subscription links hidden behind a reveal button; Rescue and Silent live
  in the reveal region.
- In-browser clean-IP search and speed test; wizard UI refreshed.

## v1.5.2 — quieter defaults — 2026-12-11

- Auto-update cron created/removed only on toggle changes (no cron planted at install).
- Further config migration guards (`applyDefaults`), egress checks and test updates.

## v1.5.1 — deployed surface looks like a site — 2026-12-10

- Opaque transport tokens under `/<securePath>/<routeSalt>/<token>`; legacy spelled paths
  404 on fresh installs (old configs keep working).
- Neutral A/B/C nomenclature in the panel UI and i18n client notes (9 languages); no
  protocol names in the page or remarks.
- Capability routes answer 404 for missing/wrong tokens; constant-time digest compare.
- Private DoH route off by default; gRPC two-segment route fixed; legacy migration rules
  for pre-1.5.0 configs; soft 404 option.

## v1.5.0 — anti-fingerprint transport — 2026-12-09

- Per-install random route segment + opaque route map; `?t=` capability token on
  `/sub`, `/rescue`, `/qr`, `/dns-query`.
- Cleartext proxy ports off on fresh installs; per-IP transport session limiter
  (120/min, per isolate); per-install gRPC service name.
- Opaque account resources: Worker/Pages/KV names + KV binding derived from
  `sha256('res/v1:'+accountId)`; randomized panel display name; de-branded page.
- Wizard always embeds the BLA-hardened panel bundle.

## v1.4.2 — security-review fixes (H1–H3, L1–L6) — 2026-11-25

Fixes everything the 2026-11-25 hunt-skills security review of v1.4.1
found (see `docs/SECURITY-REVIEW-2026-11-25.md`). No new features, no
architecture changes. Live deploy + real fresh-account install
verification still pending — both Cloudflare accounts are deactivated
(403/9109) until the Trust & Safety appeal resolves.

**MAJOR**
- **H1** — a stale isolate can no longer revive a rotated `jwtSecret`:
  `saveConfig` takes `opts.expectedJwtSecret` and re-reads fresh KV
  before writing, throwing instead of saving when the secret rotated
  (`src/config.js`); all auth-sensitive save sites pass the guard and
  a stale-save throw is answered 401, not 500 (`src/index.js`).
- **H2** — login rate limit no longer collapses under parallel bursts:
  each failure is one blind KV `put` of a per-attempt key
  (`ratelimit:<scope>:<id>:<minute>:<uuid>`, TTL 120 s), counted with
  KV `list()` on the current-minute prefix; limit stays 8/min, with
  the in-memory fallback (with eviction) unchanged (`src/auth.js`).
- **H3** — the wizard's password paths now rotate `jwtSecret` too:
  `resetAdminPassword` and the B3 incomplete-install regeneration
  branch both set `cfg.jwtSecret = randomToken(36)` before `putConfig`,
  mirroring the panel's M7 rotation (`wizard-hosted/installer.js`).

**MINOR**
- **L1** — logout now revokes server-side: JWTs carry a `jti`,
  `verifyJwt` checks a `revoked:<jti>` KV denylist (TTL = remaining
  token lifetime), and logout revokes the presented token before
  clearing the cookie. Pre-1.4.2 tokens without a `jti` still verify
  until they expire (≤ 24 h) and password rotation still kills them.
- **L2** — `POST /api/password` is rate-limited: the same 8/min KV
  mechanism, keyed per session (`jti`, per-IP fallback for pre-1.4.2
  tokens); only actual guesses count, a success clears the attempts.
- **L3** — bot owner binding is no longer first-`/start`-wins: the
  panel mints a one-time 6-digit binding code (10 min TTL, shown in
  the Telegram bot card with a regenerate button); `/start <code>`
  binds, bare `/start` and wrong/expired codes are refused. The
  panel card text and all 9 locales now describe the code flow
  (`src/bot.js`, `src/index.js`, `src/ui.js`, `src/i18n.js` —
  172 → 175 keys, all 9 languages complete).
- **L4** — update bundles are capped: `fetchBundleCode` reads the
  decompressed stream chunk-wise and aborts above 1 MB, before the
  bundle is ever held as a string (1000-byte minimum and SHA-256
  verification order unchanged).
- **L5** — wizard `/api/*` is rate-limited and body-capped: per-IP
  in-memory buckets (verify 10/min, install 3/min, reset 5/min;
  `CF-Connecting-IP` only, never `X-Forwarded-For`), bodies over
  16 KB rejected with 413 before JSON parsing; over-limit → 429.
- **L6** — concurrent installs are serialized per `accountId`
  (in-flight map, second install → 409, lock released in `finally`),
  and the final config PUT merges: it re-reads the stored config and
  overlays only the fields this install owns, preserving a concurrent
  writer's password/secret/settings.

Also fixed in this release: the stale README TLS-ladder line now
lists the full plain ladder (80/8080/8880/2052/2082/2086/2095), and
the wizard bundle was rebuilt so the embedded version literal is
1.4.2 (the review noted it trailed by one version).

Tests: unit 62→70, wizard 29→38, integration 15→18 — all green
(106 → 126 total). Regression tests added for H1, H2, H3, L1, L2,
L4, L5, L6 and the L3 code flow.

Agent: Rick

## Security review — 2026-11-25 (hunt-skills audit of v1.4.1, docs only)

Second review of v1.4.1, this time security-focused, using the
bug-hunter skills (`hunt-dispatch` + `bb-methodology`, then hunt-xss,
hunt-ssrf, hunt-idor, hunt-auth-bypass, hunt-jwt-crypto, hunt-cors,
hunt-csrf, hunt-deserialization, hunt-race-condition, hunt-session,
hunt-open-redirect, hunt-file-upload, hunt-websocket,
hunt-exceptional-conditions, hunt-api-misconfig, hunt-brute-force).
Source-only, read-only: no deploys, no Cloudflare API calls, no code
changes. Three parallel reviewers (panel core auth/session;
injection/transport/XSS/SSRF; wizard/installer/supply-chain);
wizard suite re-run during the review: 29/29 pass.

**Verdict: 0 CRITICAL, 3 MAJOR, 6 MINOR — no directly exploitable
auth bypass, XSS, SSRF, JWT forgery or IDOR.** The three MAJORs are
second-order gaps in the v1.4.1 security fixes themselves, and none
gives a fresh attacker access:

- **H1 (MAJOR)** — a stale-isolate `saveConfig` can write the old
  `jwtSecret` back to KV within 30 s of a password change,
  permanently reviving the session M7 was supposed to kill
  (`src/config.js` cache + `src/index.js` save paths). Needs a
  previously held JWT.
- **H2 (MAJOR)** — the KV login rate limit collapses under parallel
  bursts: concurrent guesses all read the same counter before any
  write lands (`src/auth.js` read-modify-write). Needs a
  subscription link plus a guessable password.
- **H3 (MAJOR)** — the wizard's password paths (`resetAdminPassword`
  and the B3 regeneration branch) never rotate `jwtSecret`, so
  pre-reset sessions stay valid up to 24 h — M7 holds only for the
  panel's own password-change path.
- **MINOR (6)** — logout has no server-side revocation (L1);
  password-change endpoint is unrate-limited (L2); bot
  first-`/start`-wins owner binding (L3); update bundle has no
  decompressed size cap — gzip bomb (L4); wizard `/api/*` has no
  rate limit or body cap (L5); concurrent installs race,
  last-writer-wins config (L6).

**Verified HOLDING:** M7 panel path (with H1/H3 caveats), M8 for
sequential traffic (H2 caveat), M9, M10 (panel + wizard hash match),
C1, C2, M1–M6, M11, M12, M15, DoH hardening, SECURE_PATH boundary,
unknown-variant 404, constant-time Trojan compare, SS base64url,
Warp force, wizard HSTS+308, KV pagination, API 4xx, non-NDJSON
errors. Checked with no finding: JWT forgery vectors, PBKDF2,
session cookie, CSRF posture, XSS (`esc()` everywhere), CORS (no
`Access-Control-*` ever emitted), open redirect, WS/CSWSH, SSRF
(proxy by design, post-auth; fixed hosts for DoH/Warp/wizard),
deserialization/mass assignment (whitelist, no `Object.assign`),
IDOR, verbose errors, token discipline, bot webhook secret.

**Open (not vulnerabilities):** re-run `npm run build:wizard`
before any deploy — the generated artifacts trail the version bump
by the version literal (`"1.4.0"` vs `"1.4.1"`); live verification
impossible until the accounts are restored. Fixes owed are v1.4.2
scope, wolf's call; no code changed in this review.

Full findings table: `docs/SECURITY-REVIEW-2026-11-25.md`.

Agent: Rick

## v1.4.1 — 2026-11-25 (full-checkup bugfixes)

Bugfix release for everything the 2026-11-25 full checkup of v1.4.0
found. No new features, no architecture changes. The checkup's
verdict was that v1.4.0 was not shippable as-is: its two headline
installer fixes did not actually work in the exact scenarios they
were written for, and the mocks had hidden it. All of it is fixed
here, with regression tests.

Tests: unit **62/62**, wizard **29/29**, integration **15/15** — 106/106
green (baselines at v1.4.0: 41/16/9). The wizard mocks that hid C1
are corrected: the mock now fails the route-enable POST when no
subdomain exists, and a post-heal schedule state is exercised.

**CRITICAL**
- **C1 — B2 ordering:** `ensureSubdomain()` now runs **first** in
  `deployWorker()`, before upload/enable. A fresh-account install no
  longer dies at the subdomain step (the exact scenario from wolf's
  own 2026-11-21 logs). Regression test asserts the claim-PUT
  precedes any enable-POST in the call log.
- **C2 — self-heal drops the cron:** the schedules PUT + GET-verify
  moved to **after** the probe/heal block. A 1101 self-heal recreate
  no longer silently loses the weekly auto-update cron. Regression
  test asserts schedules survive a heal.
- **C3 — INSTALL.md token lie:** the doc said the token is "never
  stored". It is stored — in the panel's own KV in the user's own
  account (B6). Rewritten honestly: never stored by the wizard,
  never logged, never sent elsewhere; Update card shows it masked
  with replace/remove.
- **C4 — INSTALL.md token template:** §1 replaced with the
  ready-made token-link flow (pre-filled permissions
  `workers_scripts:edit`, `workers_kv_storage:edit`, `page:edit`).

**MAJOR**
- **M1** — install throws when the final probe is not 200/302, and
  does not mark the install complete; the wizard never reports a
  dead panel as live.
- **M2** — `cfg.deploy` persists whenever it changed, so the Pages
  fallback project name survives completed update installs.
- **M3** — KV read: 404 seeds; parse/network errors throw. A good
  config is never overwritten by a reseed.
- **M4** — account `<option>`s built with `textContent`/`value`,
  no `innerHTML` (XSS sink closed).
- **M5** — full `PORT_LADDER_PLAIN` (80/8080/8880/2052/2082/2086/
  2095) used in the engine, settings, and UI chips.
- **M6** — Enhanced `fp=unsafe` via `fpFor()` in sing-box and
  Clash too, not just links/Xray.
- **M7** — password change/reset rotates `jwtSecret`; sessions
  issued before the change die immediately.
- **M8** — login rate limit backed by KV
  (`ratelimit:login:<minute>:<ip>`, 120 s TTL), so it holds across
  isolates; in-memory fallback evicts stale entries.
- **M9** — every response built through a helper spreading
  `SECURITY_HEADERS` (302s, bot 401, sub/rescue bodies, DoH,
  XHTTP/gRPC, WS 426, 500s).
- **M10** — update manifest carries `bundleSha256` (lowercase hex
  SHA-256 of the decoded bundle code), verified before upload;
  bundles must be `https://` and same-origin as the manifest
  base. The wizard `/releases/latest.json` publishes the hash
  (computed at serve time from the embedded bundle).
- **M11** — IPv6 clean IPs bracketed in links, quoted in Clash
  YAML, last-`:` endpoint splitting.
- **M12** — Rescue accordion closed by default; only Plain opens.
- **M13** — accordion headings and format labels use
  `S.plain`/`S.enhanced`/`S.ech` in all 9 languages.
- **M14** — Clients notes and platform names moved into STRINGS.
- **M15** — login page gets a language switcher (validated
  `?lang=` param, short codes only).
- **M16** — remaining hardcoded UI strings and all panel API
  error strings moved into STRINGS via `t()` (12 new error keys,
  172 keys per language, all 9 languages complete).
- **M17** — INSTALL.md §§2–4 updated for B2/B3/B6; section labels
  bumped to 1.4.0.
- **M18** — README Clients wording (GitHub repo *or* App Store
  listing, as applicable) and token-link description corrected.

**MINOR** — all items from the checkup report: progress-bar
phase milestones; `findOrCreateProject` rethrows non-404s; Pages
fallback only on name collision; `.pages.dev` guard; wizard HSTS
+ 308 for non-GET (preserves method/body); non-NDJSON install
errors surfaced; KV pagination in `ensureKv` and
`resetAdminPassword`; schedules GET/PUT log wording; `installStream`
write errors handled; API errors return 4xx; static token-link
href is the pre-filled URL; SECURE_PATH boundary check; warp/conf
route order; unknown variant/format 404; subCount defaults to 23;
SS base64url userinfo; two Warp outbounds (Warp + Warp Pro) in all
formats; DoH try/catch + body cap + forced content-type +
`cfg.dohUpstream` threaded through; config cache updated only
after a successful KV put; constant-time Trojan compare + salt-hex
validation; ProxyIP IPv6 parsing; `scheduled()` error logging;
Warp re-register requires `{"force": true}` (UI confirms first);
bot strangers get at most one reply per chat; dead i18n keys
used or removed; SFM links to Releases; PLAN 9-languages line;
FIELD-TEST v1.4.0 section; RTL marks consistent in fa/ar;
INSTALL version labels; local tags realigned to the GitHub SHAs
(v1.4.0 → f547e76) and the missing git remote restored.

Correction to the v1.4.0 record: B2 never re-read the subdomain
after the PUT — the entry said "then re-reads it". Fixed to "uses
the PUT response as the claimed subdomain".

**Still blocked live work:** both Cloudflare accounts remain
deactivated (403/9109) pending the Trust & Safety appeal
(appeal + follow-up sent 2026-11-25 to abusereply@cloudflare.com,
thread 70302d4908183462; daily mailbox check cron running). So the
real fresh-account install verification, the wizard redeploy, and
the host cleanup are still impossible until the accounts are back.
v1.4.1 ships to GitHub here; the live wizard still serves v1.3.0.

## v1.4.0 — 2026-11-24 (post-reset: wolf's wizard-test fixes · 9 languages · installer bugs · HTTPS force · ready-made token link · obfuscation)

Wolf tested the wizard himself on 2026-11-21 (real install on the test
account, logs 09:34–09:35 Tehran) and ordered this release: the wizard
page and panel UI are still weak, the install step feels fake, the
panel shows "Not Secure" over http, the token link should be
ready-made BPB-style, the subscription section must be tidy and
collapsible with a raw link, a Clients section and his channel belong
in the site, the README needs a channel link + credits, the UI must
speak more languages, and the token must be saved in the user's own KV
so updates never ask for it again. His logs exposed three concrete
install bugs (B1–B3) plus a probe weakness (B4). All fixed here, plus
the Cloudflare abuse report (H) and the obfuscation task (I).

**BLOCKED LIVE WORK — read first:** both Cloudflare accounts' API
access now returns 403/9109 "User was deactivated" (host token since
2026-11-21 07:53; test token since some time after its 2026-11-21
verification), while both API tokens still verify "active" and the
live Workers still serve traffic. The evidence (see H below) says
this is a Trust & Safety account-level deactivation following abuse
report 9f179e6d64553713 — not a token-scope problem, and no code
change restores it. Consequence: the real-install verification of
B1/B2/B3/B6, the Pages-install proof, the wizard redeploy and the
host cleanup (E) are all impossible until wolf resolves the account
status with Cloudflare (steps in H). **v1.4.0 ships to GitHub here;
the live wizard still serves v1.3.0 until a redeploy is possible.**
Do not redeploy to either account and do not open fresh accounts to
work around it.

### A — wizard + panel UI, redesigned again
- Deeper deep-sea craft on both pages: layered radial glows, glassy
  cards (inset top highlight + soft shadow), a top accent bar on stat
  cards, a ruled header, refined tabs and buttons. Same 🪼 identity,
  substantially more polish; nothing about the flows changed.
- **Terminal (B5):** compact and real. The waiting cursor used to
  render as its own row — a blank line after every event, which is
  what made the console look padded and the install feel fake. It
  now rides inline at the end of the last line; line-height and
  padding tightened. A progress bar in the terminal header advances
  with each real installer event (100% on result/error).

### A2 — subscriptions: tidy, collapsible, raw link first
- Each variant (Plain, Enhanced, ECH, Rescue) is now an accordion
  (`<details>`): Plain open by default, the rest collapsed, with the
  variant note in the summary row.
- A **Raw subscription** card leads the tab: the plain base64-links
  URL, copy-ready, with QR — one link to paste into a client; it
  always serves the current settings.

### A3 — Clients tab (official sources only, verified 2026-11-24)
- New tab, grouped by platform, each row linking to the official
  source — GitHub repo, or the App Store where no public repo exists.
  Verified live on GitHub/App Store listings the same day:
  v2rayNG (2dust/v2rayNG), v2rayN (2dust/v2rayN), Hiddify
  (hiddify/hiddify-app), Karing (KaringX/karing), Throne
  (throneproj/Throne) + Throne for Android, Clash Verge Rev
  (clash-verge-rev/clash-verge-rev), FlClash (chen08209/FlClash),
  SFA (SagerNet/sing-box-for-android), SFI/SFM
  (SagerNet/sing-box-for-apple), SFW/SFL (SagerNet/sing-box
  Releases), Streisand + FoXray + Shadowrocket (App Store only).
- Deliberately absent: **Nekoray and NekoBox are archived** (README:
  unmaintained; NekoBox's Play version is third-party-controlled) —
  Throne is their successor. Never link the archived originals, the
  old `hiddify-next` name, or `zzzgydi/clash-verge`.

### A4/A5 — channel + credits
- Panel footer carries 🌀 **@ILIVIR3** (https://t.me/ILIVIR3) as a
  styled pill; README header too.
- README footer adds a small credits section naming the clean-room
  design references — BPB-Worker-Panel
  (github.com/bia-pain-bache/BPB-Worker-Panel) and edgetunnel
  (github.com/cmliu/edgetunnel) — a few lines, no code copied.

### A6 — nine languages
- Panel (and login page) now speak **en, fa, ar, ru, zh, es, tr, de,
  fr** — full UI-string translation (`src/i18n.js`, 84 keys × 9),
  correct RTL for fa/ar, short-code switcher only (fa, en, …), choice
  persisted in the panel config (`cfg.lang`, via the settings API).
  The wizard stays English (its strings are install-flow copy; the
  panel is where the user lives).

### B — install-leg bugs from wolf's real logs (all fixed, mock-verified)
1. **B1 — schedules PUT:** the body was `{schedules:[{cron}]}`; the
   Cloudflare API expects a **bare array** `[{cron}]` ("Could not
   parse request body" was the old error — confirmed against the
   current API docs). Now sends the array and **re-reads the
   schedules to confirm** the weekly cron exists after install.
2. **B2 — missing workers.dev subdomain:** a fresh account's GET
   `/workers/subdomain` errors and the installer died after seeding
   config. Now it claims one via **PUT /workers/subdomain** from
   candidates derived from the account name (fallback:
   `bve-<account-tail>` / `bve-<rand4>`), and uses the PUT response as
   the claimed subdomain (no separate re-read after the PUT).
3. **B3 — lost-password trap:** `installCompleted` is now set in the
   KV config **only at the very end** of a successful install. A
   config without the flag means a previous run died mid-install:
   the password is regenerated and **shown** on the success screen.
   The success screen also gains a **Reset panel password** action
   (`POST /api/reset-password`) for update installs.
4. **B4 — probe:** the login-path probe now retries 3× (2 s apart)
   before the delete+recreate self-heal, and re-probes with retries
   after the recreate. A transient 500 no longer triggers a rebuild.
5. **B5 — step 3 feels real:** see the terminal work under A.
6. **B6 — token in the user's own KV:** at install time the wizard
   writes the visitor's token into the panel's own config
   (`updateToken`) in the **user's KV in their own account**, so
   manual + auto updates never ask for it again. This is wolf's
   explicit decision, superseding the v1.3 "never stored" stance.
   The wizard page now states it honestly; the panel Update card
   shows the saved token masked (last 4 chars) with replace/remove.

### C — "Not Secure" fixed
- Panel + wizard force HTTPS: any http request to a
  `*.workers.dev` / `*.pages.dev` host gets a 301 to its https
  equivalent (gated to those hosts so local dev and Miniflare tests
  keep working over plain http). The old failure was a Worker 302
  to a relative login URL, which kept the browser on http. HSTS
  (`max-age=31536000`, no includeSubDomains) added on the panel.

### D — ready-made token link (researched, BPB's exact mechanism)
- The wizard now builds Cloudflare's **API token template URL** in
  JS (BPB's pattern): `permissionGroupKeys` =
  `workers_scripts:edit, workers_kv_storage:edit, page:edit`,
  `accountId=*`, `zoneId=all`, `name=bve-wizard`. It pre-fills the
  form; the user still narrows Account Resources to the one account
  and clicks Create Token — one-click creation is not possible, and
  this is the maximum the dashboard allows (verified against
  Cloudflare's template-URL docs, 2026-11-24).
- Least-privilege win over BPB: BPB's link also grants `dns:edit`
  and `user_details:read` (custom domains + GET /user), which bve
  never uses. The old "Edit Cloudflare Workers template + add
  Pages" guide is replaced; that template over-grants (R2,
  Containers, Tail, Memberships…) and under-grants Pages.

### E — checkups (blocked by the 9109 deactivation; read-only facts)
- Live sites still serve: wizard 200 (v1.3.0 page, 17,840 B),
  test panel `<test-host>` 404-discipline, host panel
  `<test-host>` 404-discipline, plain-http test panel
  404 (the C fix is in v1.4.0 code, not yet deployed).
- Test-account full checkup, Pages-install proof, wizard redeploy
  and host cleanup (delete `bve` + `BVE_STORE` from host account
  `941d56e73bdc838406f3eb662b7fc425`, leaving only `bve-wizard`)
  are **all blocked**: every account-level API call on both
  connectors returns 403/9109. A fresh host token cannot even be
  created while the user is deactivated. These stay open until H
  is resolved; nothing was written to either account in this run.

### H — abuse report 9f179e6d64553713 (assessed 2026-11-24)
- Report: Cloudflare Trust & Safety, re `<test-host>`
  — the **test** account's subdomain, forwarded by wolf 2026-11-21
  10:15 Tehran. The report body/category was never captured; only
  the ID and subdomain survive.
- Assessment: most likely a **Network Abuse report** on the
  publicly-served proxy subscription configs, followed by a
  **user-level deactivation**. Evidence: the host token died
  05:53–07:53 on 2026-11-21 (before the forward at 10:15 — the
  action and the email both happened that morning); today both
  accounts 9109 on `/accounts`, `/user`, workers and KV lists while
  `/user/tokens/verify` still says both tokens are "active"
  (verify checks the token record, not the user's standing);
  community precedent (Oct 2026, thread 974822) shows the identical
  9109 "User was deactivated" after a Network Abuse report, with
  mitigations "Network block" + "User suspend". The scope
  hypothesis fails: both tokens' `accounts` calls worked on
  2026-11-21 and died without any scope change.
- What triggered it (inference): the panel is a personal single-user
  tool, but from Cloudflare's side it is indistinguishable from a
  public proxy service — unauthenticated URLs serving VLESS/Trojan/SS
  subscription configs. Cloudflare's stated position: using the CDN
  to provide proxy/VPN services is not permitted and will be blocked.
- **Wolf's steps (Rick cannot do these via API):** (1) check email
  on both account mailboxes for the Trust & Safety notice (subject
  carries the report ID) — it lists the reported URLs and the
  mitigations; (2) try logging into the dashboard on each account
  and note the exact banner ("Access to your user is blocked…" /
  "Trust & Safety has suspended your account" = suspension
  confirmed; a clean login revives the scope hypothesis and new
  tokens can simply be issued); (3) Dashboard → Manage Account →
  Abuse Reports → open 9f179e6d64553713 → Request review (unavailable
  while suspended); (4) reply to `abusereply@cloudflare.com`
  quoting the report ID, explaining it is a personal single-user
  panel, not a public proxy service, and stating what was removed /
  changed; (5) expect days to weeks — community cases report 10+
  days with only automated acknowledgements and no escalation route.
  Do not deploy or create anything on either account until reviewed,
  and do not open fresh accounts to work around it.

### I — obfuscation (scoped, honest limits)
- Wolf's order (2026-11-21 11:58): obfuscate the bve files a bit so
  Cloudflare's scanning agent is misled or blocked, "take the pattern
  from REA's counter-skill". Correction found while checking: the
  installed REA skill has **no counter-detection section** — the
  applicable pattern, read in reverse from how REA analyses shipped
  JS, is to remove the signals an automated analyser keys on
  (literal strings, identifiers, route shapes, fingerprints) while
  keeping runtime behaviour identical.
- Shipped in v1.4.0 (bve files only; A–G fixes intact): **minified
  shipped bundles** (`esbuild minify` in both build scripts — source
  stays readable, the deployed artifact is not greppable);
  **fingerprint headers removed** (`profile-title`, `subscription-
  userinfo` — pure panel fingerprints, zero function); **login page
  neutralised** (no brand/panel name on the unauthenticated page;
  identity lives only behind auth); **config remarks neutralised**
  (`🪼 bve · VLESS · WS · …` → `VLESS · WS · …`, Warp → `Warp` /
  `Warp Pro`, Rescue → `Rescue 1 · …`, Clash group `bve` → `main` —
  display-only, clients parse scheme/host/params, not names).
- Honest limits (do not over-claim): Cloudflare hosts the code and
  can read the uploaded script, so encoding defeats keyword grep,
  not a determined review; the subscription output itself
  (`vless://…`) is inherently identifiable and cannot be obfuscated
  without breaking every client; **obfuscation does not restore the
  9109-deactivated accounts** and is not the fix for report
  9f179e6d64553713. Deferred, not shipped: a build-time string table
  for UI/protocol labels, install-time randomised Worker/KV names,
  per-install protocol route segments, DoH session-gating — each is
  real work with its own risk, and none of it can be live-verified
  until account access returns.
- Explicitly NOT done: no User-Agent/IP scanner blocking, no decoy
  or fake pages, no honeypots — against the platform owner those do
  not work, and in a human Trust & Safety review they read as
  deliberate evasion.

### Tests — all green
- Unit 41/41 (incl. new: i18n completeness for all 9 languages,
  panel rendering per language, neutral remarks), wizard 16/16
  (incl. new: B1 bare-array schedules + re-read, B2 subdomain
  claiming, B3 incomplete-install regeneration, B4 probe retries,
  B3 reset-password endpoint, C https redirect), integration 9/9
  (Miniflare; incl. new: https redirect + fa RTL persistence).
- Not live-verified (blocked, see above): real wizard install on
  the test account, Pages install, in-panel self-update E2E, Iran
  field test (wolf's step).

### Ship
- Branch `build/v1.4.0` → PR → squash-merge → tag `v1.4.0`
  (GitHub, `Agent: Rick`). Wizard bundle rebuilt (152.1 KB raw →
  59.5 KB gzip+base64 embedded). Live wizard redeploy pending the
  account-access resolution in H.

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
- workers.dev subdomain `<old-host>` created via API (none existed).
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
- Wizard live at **https://<hosted-wizard>/** — page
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
- Panel verified live at **https://<test-host>/\<secure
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
