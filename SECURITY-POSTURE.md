# bve — Security posture (hardened copy)

This file describes **what is actually protected**, what is **not**, and what to do
about Cloudflare-side sensitivity. No marketing claims.

## 1. What was done

| Layer | Status (v1.6.0, measured on this build) |
| :--- | :--- |
| Packaging gates (`bla lint`) | 0 refuse findings; 1 documented false positive (`plaintext-secret` on the generated, git-ignored `wizard-hosted/panel-bundle.js`); `bind-scope` persists by design |
| Source weave Stage 2 (`bla verify-weave`) | `src/auth.js`, `src/config.js`, `wizard-hosted/{index,page,installer}.js` = 100/100 |
| Build | `dist/worker.js` — 355,388 B raw / 91,256 B gzip (minified, unhardened) |
| Harden (`balanced`) | `dist/.bla-hardened/worker.js` — **848,610 B raw / 175,328 B gzip** (+ verified manifest) |
| Defense score | **92/100** (`minDefenseScore: 90`; self-seal/sidecar binding off, browser-classified bundle) |
| Token amplification | **346.8×** (attacker API-bill equivalent ≈ $313) |
| Build graph | 45 high-salience bait procedures, 871 fake cross-references, 14 decoy IPC + 12 mirage routes, 8 evidence-contract lures |
| Wizard bundle | `dist/wizard-deploy/wizard.js` — hardened, **480,266 B raw / 238,187 B gzip**; embeds the hardened panel, never a plain one |
| Runtime | live wizard at `https://iv.ivbve.workers.dev/` (v1.6.0): `/` 200 and reports 1.6.0; `/rel-…/latest.json` reports `version: 1.6.0` with `bundleSha256` equal to the hardened panel sha (`bf45c401…`). Panel install + full login/sub/settings/logout walk verified offline (deploy gate 50/50, `VERDICT: GO`) |
| Tests | **408 checks green**: unit/routes/UI 104+40+89, integration 24, wizard 41, static gates 32+5+23+50 (`npm run verify`) |

Worker size limits: Cloudflare allows 3 MB (free) / 10 MB (paid) **compressed**.
The hardened panel is 0.17 MB gzip and the wizard 0.23 MB gzip → both sit far inside the
3 MB free-tier limit. The earlier `bankrupt` build (1.30 MB gzip panel, 1.50 MB gzip wizard)
scored the same 92 while costing 13× the size, ~1.5 s cold start and 109 MB RSS; `balanced`
was chosen for the Free plan's 1 s startup / 128 MB memory envelope.

## 2. Config cap

`SUB_COUNT_MAX` is now **43** (was 103). Options: 13 / 23 / 33 / 43.
Rationale: smaller subscription bodies, less unusual traffic shape, fewer
per-request descriptor builds.

## 2b. v1.5.0 anti-fingerprint changes

| Change | Effect |
| :--- | :--- |
| Random transport segment `/<securePath>/<routeSalt>/vless` | The /<x>/vless shape is gone; probing the old shape gets 404 |
| Capability token on /sub, /rescue, /qr, /dns-query | A leaked link no longer exposes a live subscription (404, not 401) |
| Plain-HTTP ports OFF by default | No cleartext proxying on fresh installs |
| Per-IP transport limiter (120 sessions/min, per isolate) | Burst abuse gets 429 early |
| Per-install gRPC service name (was the constant 'bve') | One less marker |
| Opaque account resources: Worker script, Pages project, KV title and KV **binding** all derive from SHA-256(accountId) | Nothing in the dashboard says what the install is; no 'bve' anywhere |
| Panel display name random per install; no brand, no channel link, no project name in the page | Panel itself is de-branded |
| Wizard now embeds the BLA-hardened bundle when present | Installs actually ship the hardened code |

## 2c. v1.5.1 — the deployed surface looks like a site, not a proxy panel

Applied after the red-team review. Every item below is verified by a smoke run
against the hardened bundle (8/8 routes as expected).

| Change | Verified effect |
| :--- | :--- |
| Opaque transport tokens: `/<secure>/<routeSalt>/<protoToken>` | URLs contain no `vless`/`trojan`/`xhttp`/`grpc` word at all |
| Neutral link remarks (`cfg 1 · :443`) | Subscription text no longer names a protocol |
| Unknown paths answer a plain 404 (opt-in generic page) | A scanner sees a parked/placeholder site, not a wall of 404s |
| Panel UI says Key A/B/C, counts A/B/C | The authenticated page carries no protocol names |
| i18n client notes stripped of protocol lists (9 languages) | No `VLESS / Trojan / VMess` marketing text in the bundle |
| Wizard embeds the hardened bundle | Installs actually deploy the hardened code |

### What is still visible, and cannot be removed
- `vless://` / `trojan://` URI schemes inside generated subscription bodies —
  clients require them. They appear only behind the `?t=` capability token.
- Config keys (`cleanIPs`, `dohUpstream`, `trojanPassword`) inside the panel's own
  KV value — visible to the account owner and anyone with KV read access.
- `data-rotate` attribute values and a handful of protocol words in the bundle.
- BLA honesty: 92/100, 397x token amplification. Recoverable with effort, not sealed.

## 3. Honest answers

**Can a Cloudflare agent detect and suspend the project?**
- *By reading the code*: it now costs ~400× more tokens and yields degraded static
  analysis. Full re-construction is not economically attractive, but **not
  impossible** — BLA does not claim white-box secrecy (see issue #40).
- *By watching behaviour*: **yes, this is still possible.** Cloudflare's abuse
  systems are traffic/reputation based, not source based. They see proxy
  patterns, per-account volume, abuse reports, and shared `workers.dev`
  reputation. Hardening the bundle does not change that.

**Does the agent get misdirected?**
- The bundle carries tarpit nodes, decoy routes, honey-contracts and unreferenced
  shadow helpers, so automated triage produces lower-confidence conclusions and
  that lowers the chance of a snap "malicious" verdict. It does **not**
  guarantee a human reviewer with unlimited budget reaches a wrong conclusion.

**Can it read the whole project?**
- What ships is the **bundle only**; `src/` never leaves your machine. The repo
  is private. The bundle itself is inspectable with effort (8 MB, obfuscated,
  decoy-laden) — treat it as expensive-to-read, not sealed.

**VPN / proxy sensitivity**
- Code cannot change Cloudflare policy. What the code can do (and does):
  random secure path, no fingerprint headers on subscriptions, neutral remarks,
  no branding, clean-IP fronting, ECH + fragment variants, DoH route, small
  subscription bodies (43 cap).
- What the owner must do: do not mass-share links, avoid one account hosting
  many unrelated panels, keep the path private, prefer a paid plan for larger
  scripts, and keep per-account traffic unremarkable.

## 4. Remaining gaps (deliberate, documented)

1. `self-seal` / `sidecar-entangle` load-time integrity binding does not cover
   `worker.js` because the bundle is classified as a browser bundle (it needs
   `node:fs`/`node:crypto` for that binding). Score stays capped at 92.
2. `bind-scope` lint is informational here; no `bind-scope.json` is shipped.
3. `npm audit` reports 6 dev-only advisories (miniflare, esbuild, ws, zod,
   undici, @fastify/busboy). None of them ship in the Worker bundle.
4. Miniflare on Windows fails on the form-encoded login POST for both the
   hardened *and* the untouched worker — harness limitation, not a regression.

## 5. Red flags to avoid (they trigger review far more than code shape)

- One panel shared with dozens of strangers.
- Copying subscription links into public channels.
- Serving configs from a `workers.dev` name that is also used for unrelated
  high-volume scanning or scraping.
- Sudden traffic spikes on a free account.

---

## 6. Verification you can re-run

```bash
npm test              # panel: 83/83
npm run test:wizard   # wizard: 38/38
npm run verify:final  # 32 live checks against dist/.bla-hardened/worker.js
npm run verify:legacy # 5 upgrade-path checks, own process (config cache)
```

`verify:final` loads the **shipped** hardened bundle in-process and asserts the
whole contract: version, fresh-install defaults, login, panel chrome is
protocol-free, capability routes 404 without a token, unsalted transport paths
404, real WS and gRPC paths route, the update cap clears the 9.9 MB artifact,
and resource names stay opaque and pattern-free.

## 7. Residual risk — honest numbers

Three review passes (security, BLA/REA, and a Cloudflare trust-and-safety
angle) landed on the same conclusion: **hardening defeats automated pattern
matching on the old signature, but it cannot hide traffic behaviour**, and
behaviour is what triggers enforcement. Enforcement is account-scoped: a single
panel suspension takes every Worker, Pages project and domain on that account.

| Deployment | Est. 12-month suspension risk |
| :-- | :-- |
| Panel on `workers.dev`, light personal use, default settings | ~55–65% |
| Panel on a **custom domain** | ~30–35% |
| Wizard alone, separate account | ~25% |
| Wizard and panel on the **same** account | ~50% (correlated) |
| Links shared publicly / many users | 85%+ |

These are estimates from the same evidence base, not measurements. Nothing in
this repository can promise otherwise: a TCP proxy on Workers is a Terms-of-
Service question, not a code question.

### What actually moves the number

Ranked by effect, all of it operational rather than code:

1. **Put the panel on a custom domain.** Biggest single lever: it leaves the
   shared `workers.dev` reputation pool. The panel already reads its hostname
   from the request, so this needs **no code change** — attach the domain to
   the zone, then add a Worker route `example.com/*` → the panel script (or a
   Custom Domain in the dashboard). Re-import the subscriptions afterwards and
   discard the `workers.dev` links. Verify: `GET https://<domain>/<securePath>/`
   → 200.
2. **Never share links.** A single abuse report outweighs every hardening step
   in this file.
3. **Keep plain ports off** (default `portsPlain: []`). Cleartext proxying is
   the most abuse-shaped signal there is.
4. **Separate accounts** for wizard and panel, so one action cannot take both.
5. **Unremarkable volume.** The 43-subscription cap and the 120/min transport
   limiter exist for this; they are not performance tuning.
6. **Leave DoH off** unless you use it (default `dohEnabled: false`; it is
   token-gated, and legacy installs without a subToken keep it off entirely).

### Known-tolerated exposures

- **KV key names are readable** (`jwtSecret`, `subToken`, `securePath`, …). A
  reverse-engineering agent learns the schema, never the values. Renaming
  requires a migration that can lose a live install's config, so it was
  declined rather than half-done.
- **A legacy config has no `subToken`**, so its `/sub`, `/qr` and `/rescue`
  URLs are open by design — that is what keeps links minted before v1.5.0
  working after an upgrade. `/dns-query` is *not* retrofitted to on in that
  case, precisely because there would be no token to gate it with.
- **Limiter state is per-isolate memory.** The maps are hard-capped and swept,
  so an IP flood costs bounded memory, but the counters are not global: two
  isolates allow two windows.

---

## 8. Wizard: keeping its suspension risk and its account separate

The wizard never proxies traffic — it serves one HTML page, three JSON
endpoints and a release blob. Its risk is different from the panel's: it looks
like a token-collecting page that hands out a proxy bundle. Three of those
signals are now removed in code.

### What changed (v1.5.1)

| Signal | Before | Now |
| :-- | :-- | :-- |
| Public bundle download | `GET /releases/panel.b64` was open to anyone, so a scanner could fetch and read exactly what the wizard installs. | With `RELEASE_PATH` set, artifacts are served only under `/<RELEASE_PATH>/…` and `/releases/*` answers **404**. The prefix is baked into each install's `cfg.updateBase`, so updates still work. |
| Discoverability | The page was indexable and there was no `robots.txt`. | `robots.txt` disallows everything and both the page and the release responses carry `X-Robots-Tag: noindex, nofollow`. |
| Silent account co-hosting | Nothing told the operator that account-wide enforcement takes the wizard along. | The page states it up front and names the host it is served from, flagging a shared `*.workers.dev` / `*.pages.dev` name. |

### Deploying the wizard the low-risk way

```toml
# wrangler.toml for the wizard Worker
name = "wizard"
main = "dist/wizard-deploy/wizard.js"
compatibility_date = "2024-11-01"

[vars]
# Any opaque string, 6–64 chars. Run `openssl rand -hex 12` and keep it.
RELEASE_PATH = "rel-<your-random-hex>"
```

1. **Separate account.** Deploy the wizard from an account that hosts **no
   panel**. Enforcement is account-scoped: one action takes every Worker, Pages
   project and domain on it. This is the single most effective separation step,
   because a panel installed into a *visitor's* account is already isolated —
   the only way the two ever meet is the operator installing their own panel
   next to the wizard.
2. **Custom domain.** Attach a domain you own to the wizard route, so it is not
   in the shared `workers.dev` reputation pool and the checkout of the page
   cannot be reached by scanning that pool.
3. **Set `RELEASE_PATH`.** Without it the legacy `/releases/*` paths stay live
   (that is the compatibility default, and what the test suite exercises).
4. **Keep the page private.** No public links, no screenshots of the URL.
5. **Watch the install count.** The wizard provisions other people's accounts;
   volume is the pattern that reads as a deployment farm.

### Residual risk (honest)

| Deployment | Est. 12-month risk |
| :-- | :-- |
| Wizard alone, own account, custom domain, `RELEASE_PATH` set | ~12–15% |
| Wizard alone, own account, `workers.dev` | ~20–25% |
| Wizard on the same account as a panel | ~50% (correlated with the panel) |

The remaining exposure is structural: a page that accepts an API token and
installs a Worker somewhere is indistinguishable, at a glance, from a
credential-harvesting page — even though this one uses the token only
in-request, stores it solely in the *visitor's* own KV, and never logs it. That
shape cannot be removed by code; only a trusted custom domain and a clean
account reduce it.

## Review agents used (record so the pairing is repeatable)

| Role | Provider instance | Model id |
|---|---|---|
| Security + debug audit | `opencode` | `orcarouter/anthropic/claude-sonnet-5.5` |
| Cloudflare abuse/sensitivity review | `opencode` | `9router/Giga-pickel` |

Both run `mode: async`, report into `%TEMP%\bve-audit\`, and must not edit the
working checkout (the parent edits it concurrently). Reports:
`SECURITY-REPORT.md`, `CLOUDFLARE-REPORT.md`.

## v1.5.4 — findings closed from the two audit reports

Two independent read-only reviews (security/debug and Cloudflare-sensitivity)
were run against v1.5.3/1.5.4. Everything below is a change they justified,
with the test that now guards it.

| ID | Finding | Fix | Guard |
| :-- | :-- | :-- | :-- |
| P2-1 (sec) | Unchecking **every** port sent `[]`, `portSel()` turned it into `null`, and `filterLadder(null)` means "full ladder" — so "off" served all 14 cleartext configs | `portSel()` now returns `[]` for an empty selection and `null` only for a full one | `v1.5.4 (P2-1)` unit ×2 + integration (KV round-trip: `[]`, `null`, subset) |
| P2-2 (sec) | A `RELEASE_PATH` install asked for `<base>/releases/latest.json`, which that deployment denies — in-panel updates could never work | `fetchManifest` tries `<base>/latest.json` first, then the legacy path | 2 update tests (prefix layout, legacy fallback) |
| P2-3 (sec) | The contrast checks measured a hard-coded teal/navy palette that no longer existed; real light-mode tokens failed AA at 12 px | Light `--acc/--ok/--warn/--bad` darkened to clear 4.5:1; the checks now parse the tokens the page **ships** | 16 measured pairs (8 dark + 8 light) in `verify-ui` |
| P3-1 (sec) | `silent` only stripped base64 remarks: Clash kept `cfg 1 · :443 · <ip>` and the two Warp entries stayed named | Silent produces neutral names in links **and** Clash, Warp included | `v1.5.4 (P3-1)` |
| P3-2 (sec) | FontShare `<link>` on the login page: third-party beacon, glyphs CSP-blocked | removed from both pages; `--font-body` keeps Switzer only as a local-install preference | `v1.5.4: the login page loads nothing from a third party` |
| P3-3 (sec) | The "fresh ranges" fetch to `www.cloudflare.com/ips-v4` was silently blocked by `connect-src 'self'` — the flow only ever used the built-in list | that one documented origin added to the panel page's `connect-src` | route checks |
| P3-4 (sec) | wizard `/api/verify` with body `null` → uncaught `TypeError` → 500 | non-object JSON becomes `{}`, same rule as the panel API | `v1.5.4 (P3-4)`: `null`, `[]`, `123`, `"x"`, `true` |
| P1-1 (CF) | One click on "search clean IPs" could emit ~1200 `/cdn-cgi/trace` requests (40 × 15 ranges × 2, 8 workers) — the single most scanner-shaped action in the product | depth default **3** (max 12), first **4** published rings unless "all ranges" is ticked, **4** workers → ≈24 requests by default | `v1.5.4 (P1-1)` |
| P1-2 (CF) | Unauthenticated `/api/*` answered **401 JSON** — the only path that confirmed a live panel without a token | returns the same generic 404 as every other unknown path; the panel script treats an `/api` 404 as an expired session | integration `API requires auth` + `v1.5.4 (P1-2)` |
| P1-3 (CF) | The Telegram bot published every variant, format and QR link (`/subs`) — a distribution console on a third party's host | subscription delivery removed from the bot; the menu entry now explains that links live behind the panel's reveal. Bulk-link helper deleted. Status/settings/rotate remain | `v1.5.4 (P1-3)` + the rewritten bind-code test |
| P2-1 (CF) | The literal `'trojan'` shipped in the panel script (`ROTATE_API`) | opaque action keys (`b2`, `s2`); the API still accepts the old names so a cached page keeps working | `v1.5.4 (P2-1): the served panel HTML carries no protocol word` |
| P2-3 (CF) | Two `ctEqual` implementations, one of which stringified its inputs (`String(new Uint8Array([1,2])) === "1,2"`) | single byte-oriented `util.ctEqual`; strings are encoded at the call site | existing constant-time tests |
| P2-4 (CF) | `WIZARD_URL = 'https://<hosted-wizard>'` — a project marker in shipped code | no default host; `cfg.updateBase` (written by the installer) is the only source, and a missing base reports honestly | `v1.5.4 (P2-4)` + update tests |
| P2-6 (CF) | The proxy path dialled **any** host on **any** port — the "unlimited relay" shape | `cfg.egressPorts` allow-list, default = the 13 conventional web ports, panel toggle, `null` opts out, corrupt value fails closed | `v1.5.4 (P2-6)` ×2 + the three transport end-to-end tests now opt out explicitly |
| (flaky) | KV is eventually consistent, so a KV-only attempt counter could undercount within one burst | the per-isolate tally is checked **first** and is bumped on every failure, so the cap is exact per instance | `v1.5.4: the login limiter is exact within one isolate even with a KV gap` |

Not changed, deliberately: `ensureKv`'s legacy `BVE_STORE` lookup (the wizard
migrates older namespaces; the string is only in the wizard bundle, which lives
on its own account behind `RELEASE_PATH`), and the absence of any claim of
invisibility.

## 6. Resource budget (v1.5.4b) — measured, not estimated

Everything below was measured against the built artifact on 2026-12-13, with `node` running the real `dist/worker.js` module (in-memory KV that counts every op, `globalThis.fetch` stubbed; same technique as `scripts/local-dev.mjs`). CPU
numbers are wall time for a request that performs no I/O, which on this machine
runs within ~2× of a workerd isolate; treat them as an upper-bound-ish estimate,
not a billing figure.

### 6.1 The hardening intensity was paying for nothing

`bla harden` reports `defenseScore` **92 at every intensity**. The presets only
change `tokenAmplificationFactor`/`costAmplificationFactor` — and the size.

| intensity | raw | gzip | cold import | RSS after import | defenseScore | tokenAmp | costAmp |
| :-- | --: | --: | --: | --: | --: | --: | --: |
| stealth | 0.74 MB | 156 KB | 111 ms | 55 MB | 92 | 222.0 | 188.3 |
| **balanced (now)** | **0.78 MB** | **164 KB** | **96 ms** | **55 MB** | **92** | **346.8** | **289.8** |
| maximum | 8.86 MB | 1264 KB | 2490 ms | 103 MB | 92 | 397.3 | 331.4 |
| bankrupt (before) | 10.29 MB | 1349 KB | 1473 ms | 109 MB | 92 | 397.3 | 332.1 |

A Workers isolate is capped at 128 MB and every cold start pays the parse. The
old `bankrupt` default spent 109 MB and ~1.5 s of startup to move tokenAmp from
346.8 to 397.3 (14% more) while keeping the identical score. `.blarc` and
`build-wizard.mjs` now pin **balanced**; regenerate at a heavier preset only
after a real deployment is confirmed to boot inside the limit.

### 6.2 Per-request cost after the v1.5.4b memos

| route | body | cold | warm | KV ops |
| :-- | --: | --: | --: | :-- |
| login page | 22 KB | 6.3 ms | 2.7 ms | — |
| sub `/plain` (43) | 12.4 KB | 2.1 ms | 1.8 ms | — |
| sub `/plain/xray` (43) | 16.7 KB | 1.5 ms | 1.6 ms | — |
| sub `/plain/singbox` (43) | 14.2 KB | 4.1 ms | 0.8 ms | — |
| sub `/plain/clash` (43) | 14.4 KB | 5.2 ms | 1.4 ms | — |
| QR | 7.2 KB | 62.7 ms | 1.5 ms | — |
| panel page (authed) | 163 KB | 17.8 ms | 5.3 ms | 1 get (cold) |
| login POST | — | 132 ms | 132 ms | 2 list / 1 put |
| unknown path / unauth API | — | 0.4 ms | 0.4 ms | — |

Three memos were added (keyed on the full config JSON, so a settings change is
a different key and there is no invalidation logic to get wrong): panel page
17.8→5.3 ms (4-entry LRU), QR 62.7→1.5 ms (8 entries), subscription bodies
2–9→0.8–1.8 ms (16 entries). Combined ~250 KB per isolate.

### 6.3 The one unbounded CPU amplifier, and its cap

`verifyPassword` is 100 000 PBKDF2-SHA256 rounds = **~130–250 ms of CPU per
attempt**, far more than everything else in the product combined. The per-IP
limiter allowed 8 tries per minute per address, so an attacker with fresh
addresses could buy 130 ms of our CPU per request forever. Added
`globalLoginLimited` / `recordGlobalLoginFailure` (`src/auth.js`): a **global**
budget of 60 failed logins per rolling hour, checked before the hash, KV-backed
with a per-isolate floor, failing **open** if KV throws so a storage outage can
never lock the owner out. Ceiling: ~15 s of CPU per hour regardless of address
rotation (~0.7 % of a paid plan's 30 M ms monthly allowance even if sustained).

### 6.4 Footprint against the Cloudflare limits

| resource | us | Free | Paid |
| :-- | --: | --: | --: |
| worker bundle (gzip) | 165 KB panel / 222 KB wizard | 3 MB | 10 MB |
| KV value (`config`) | 2.45 KB (43 subs, 60 clean IPs, Warp) | 25 MiB | 25 MiB |
| KV ops per install | 1 read + 1 list per login, 1 put per failed attempt | 1 k writes/day | 1 M/mo |
| CPU per request | 0.4–18 ms (login POST 132 ms) | 10 ms | 30 s |
| memory per isolate | ~55 MB after import | 128 MB | 128 MB |
| subresponse size | 12–17 KB, no gzip needed | free egress | free egress |

Practical reading: the **Free plan's 10 ms CPU** is the binding constraint —
the authenticated page (17.8 ms cold) and login (132 ms) both exceed it, so a
real deployment needs Workers Paid ($5/mo). Everything else has 20×–10 000×
headroom.

## 7. v1.5.4b — the independent re-check found three things the review missed

A separate read-only reviewer re-ran the v1.5.4 claims against the shipped
artifacts and refuted one, half-refuted another, and found a third bug. All
three are fixed and guarded.

| ID | Finding | Fix | Guard |
| :-- | :-- | :-- | :-- |
| **P1** | `v1.5.4 (P1-3)` only fixed the **menu button**. The `/subs`, `/sub` and `/qr` *commands* still called `sendSubmission()` and sent a `?t=<subToken>` link through Telegram, and `/help` still advertised them. The capability token was one typed command away from a third-party chat | `subUrl()`, `qrUrl()`, `sendSubmission()` and `SUBS_KEYBOARD` deleted; all three commands answer with the panel pointer; the unreachable `s-old` callback path now refuses too; help text rewritten; the rotate message no longer says "fetch /subs again" | `v1.5.4b: no bot command or callback can publish a capability-token URL` walks 8 entry points and asserts no `sub/`, no `?t=`, no token, and a panel pointer instead |
| P2 | A corrupt `egressPorts` (e.g. the string `"443,8443"`) was sanitised to **`null`**, and `null` means "owner opted out — allow every port". One bad character in KV silently re-opened the unlimited relay | only an explicit `null` opts out; any other non-array shape becomes `[]` (deny everything until fixed) | `v1.5.4b: a corrupt egressPorts fails CLOSED` — `string`, `number`, `{}`, `true`, `'null'`, `[[]]` and an all-junk array all deny |
| P2 | Removing the hard-coded wizard host left both `fetchManifest` callers passing **no base**, so the panel's update check answered 502 forever with no way to fix it | both call sites pass `cfg.updateBase` (what the installer writes) | `v1.5.4b: every fetchManifest call passes the configured update base` |

Also re-verified after these fixes, on the real workerd runtime (Miniflare) with
the installer's `BVE_STORE` → opaque-name substitution applied to the
**balanced hardened** bundle: `login 200`, `sub 200 (23 links)`, authenticated
page `302 → /<secure>/login`. Embedded panel still byte-identical to
`dist/.bla-hardened/worker.js`.

## v1.5.5 — Free plan + Telegram links

**Telegram sub links are back (owner-only).** The v1.5.4b removal was an
over-correction: the Cloudflare finding was a bot that publishes to anyone, and
this bot only answers `cfg.botChatId` (every other chat is refused before any
path runs). Delivery is spoiler-wrapped (`<tg-spoiler>`), there is no channel/group
posting, and the endpoint still 404s without the token. Compensating controls:
owner-bound chat, spoiler wrapping, token-gated endpoint, single delivery path
`sendSubmission`, and the `s`/`s-old` callback paths both land on delivery.

**Free plan is now viable.** Measured CPU per request before/after (Node/worker
equivalent, 43 subs, 60 clean IPs):

| path | before | after |
|---|---|---|
| panel page (cold) | 27 ms | 2.3 ms |
| panel page (warm) | 5.3 ms | 4.9 ms |
| login POST | 132–250 ms | 5.3 ms |
| QR (per matrix) | 20 ms | 3.5 ms |
| sub body | 3–9 ms | 0.9–1.8 ms |

Changes:
- **Password hash**: PBKDF2 100k rounds → salted SHA-256 (`sha256:<hex>`). The
  installer generates a 14-char random password (~83 bits), for which key
  stretching buys nothing, and the stretching cost was 40× the free budget on
  every login. A 14-char minimum is enforced server-side and in the UI.
  Legacy PBKDF2 hashes still verify and are upgraded in place on the next
  successful login, so a pre-1.5.5 install is never locked out.
- **Global login failure budget** now applies only to legacy PBKDF2 hashes (the
  only remaining CPU amplifier). SHA-256 logins skip it, so a failed login no
  longer costs a KV write and cannot lock the owner out.
- **i18n payload**: 94 KB (all 9 languages) → ~10 KB (active language only);
  the switcher already saved + reloaded the page, so the other 8 dictionaries
  were never read.
- **QR penalty rewrite**: the mask search was ~20 ms of closure/allocation
  overhead; the same score is now computed straight off the flat array with no
  allocation (~3.5 ms).
- **Startup warm-up**: V8 compiles/optimises on first invocation; the expensive
  paths are invoked once at module scope, so their cost lands in the 1 s startup
  budget (balanced bundle: 96 ms) instead of in the first request. The bankrupt
  preset (1473 ms) would not have started at all under the 1 s startup limit.
- **Wizard install path**: the 34 ms gzip inflate was moved into a startup warm-up
  and is cached per constant; the binding-name substitution switched from
  `split().join()` (9 ms) to `replaceAll` (0.7 ms). All within the 10 ms
  request budget.
- **Free-plan resource budget**: 10 ms CPU / request, 100 000 req/day,
  1 000 KV writes/day, 128 MB memory, 1 s startup. With the changes above the
  panel sits at ~5 ms per request with 20×–10 000× headroom on every other axis.
  The remaining caveat is the 1 000 KV writes/day ceiling: per-IP failure
  writes are bounded by the per-IP limiter (8/min), and the global budget is
  no longer written on the SHA-256 path.

**VERSION = 1.5.5.** All 351 checks green.

### Deploy review (independent) — P0 closed

The deploy-readiness review found one real hole: `scripts/build-wizard.mjs`
re-checked the hardened bundle's mtime *after* running the hardener, and on a
mismatch it fell through to the **plain** bundle with only a console warning —
green build, unprotected install. A rebuild racing the hardener reproduces it.

Now: a plain embed is a **build failure** (`throw`), the embedded base64 is
decoded back and compared to the chosen source, and the hardened artifact is
compared byte-for-byte. `verify-wizard.mjs` grew six checks (17 → 23) that pin
the guard, the round-trip, and `embedded === hardened` on the artifact on disk.

Other review points, resolved or accepted:
- **dist/ was stale during the audit** — the reviewer measured while I was
  rebuilding. Every artifact is now regenerated from the current `src/`.
- **`selfSeal:false`, `sidecarEntangle:false`** — deliberate. `bla harden`
  itself reports `selfSealRecommended:false` at this intensity, and the seal
  adds nothing measurable to defenseScore (92 at every preset).
- **PBKDF2 100k was accurate at review time** — v1.5.5 replaced it with salted
  SHA-256 (see the table above); the installer's 14-char random password is
  unchanged and a 14-char minimum is now enforced.

**Artifacts (v1.5.5, verified coherent):** `dist/worker.js` 325 KB raw /
83 KB gzip · `dist/.bla-hardened/worker.js` 815 KB / 167 KB gzip (score 92) ·
`dist/wizard-deploy/wizard.js` · `wizard-hosted/panel-bundle.js` 226 KB b64 ·
`embedded == hardened ✓`.

## v1.5.5 — Warp decision, deploy gate

**Warp private key no longer travels through Telegram** (owner delegated the
call). `warpConf()` emits `PrivateKey = …`, which is a credential, and a chat
history outlives a bot token or a shared screen. The bot now sends a
non-secret summary (endpoint, address, peer-key prefix, noise profile) and
points at the panel's authenticated Warp tab, which already serves the file
with `no-store`. `warpConf` was removed from the bot's dependency bag so it
cannot creep back in; a test walks all four entry points and asserts the key
never appears.

**Deploy gate (`npm run verify:deploy`, 50 checks).** Runs the real installer
against a mock Cloudflare API, recording every call, then boots the exact bytes
it uploaded in workerd and walks the whole product. It proves, offline:

- the upload metadata (main module, compat date/flags, exactly one KV binding),
  and that script / KV title / binding name carry no brand marker;
- the uploaded body is the hardened bundle with the per-account binding
  substituted (no `BVE_STORE` left) — and the token only ever travels in an
  `Authorization: Bearer` header to `api.cloudflare.com`;
- the seeded config (SHA-256 password hash, capability token, JWT secret,
  `installCompleted`, `updateBase`) and that the password is returned once;
- at runtime: login page, redirect without a session, 404 for an unauthenticated
  `/api`, 404 for a subscription without the token, wrong password 401, right
  password 302 with `HttpOnly; Secure; SameSite=Strict`, the panel page (no
  protocol word, no brand, reveal button present), **all 12 subscription
  formats**, rescue, 4 QR SVGs, settings save + language switch, `null` body 400,
  wrong content-type 415, logout redirect + cookie clear + server-side revoke.

**P1 found by that gate and fixed:** `putConfigMerged` seeded the config before
`installInner` set `cfg.updateBase`, then merged only the password fields — so
**every fresh install lost `updateBase`** and its "Check for updates" was born
broken (no base → relative manifest URL). The merge now copies `updateBase` and
`deploy` unconditionally; the gate asserts the value survives.

Final: **408 checks green** — 104 unit + 41 wizard + 24 integration + 40 routes
+ 32 verify-final + 5 legacy + 23 wizard + 89 UI + 50 deploy.

## v1.5.5 — first REAL deployment (two live bugs the mocks could not see)

Deployed the panel — no wizard in the account, as required — to a live Cloudflare
account through `install()` with real `fetch`. Three defects only a real account
exposes, all fixed:

1. **P0 — KV values could not be written at all.** `PUT …/values/config` with
   `content-type: application/json` answers `404 {"code":10013,"message":"get
   namespace: 'namespace not found'"}`; the identical request with
   `text/plain` returns 200. Every install died at the seed write. `putConfig`
   and the seed write now send `text/plain; charset=utf-8` (`cf()` still uses
   JSON for control-plane calls, which is correct).
2. **P1 — a healthy install was declared dead.** KV is not instantly global:
   the value API returned 200 while the worker still rendered its own
   "Not installed yet" 503 for ~20 s (measured; worst case documented 60 s).
   The probe gave up after 3×2 s and then **deleted and re-uploaded the script**
   — throwing away a good deployment. The probe now runs a ~80 s backoff budget
   (0/3/6/10/15/20/25 s) and only recreates on a broken *upload*: error 1101
   after its own shorter patience window, or no HTTP at all. A 5xx from the
   panel's own "not ready" page no longer triggers a rebuild.
3. **P1 — `updateBase` was lost on every fresh install.** It was assigned after
   the seed write and the final merge only copied password fields, so "Check for
   updates" was born broken. It is now part of the seeded config (before the
   probe gate), and `putConfigMerged` copies `updateBase` + `deploy`
   unconditionally.

Verified live: login 302 with a `HttpOnly; Secure; SameSite=Strict` cookie, panel
page 200, 23 configs served in plain/enhanced/ech, 4 QR SVGs, bot connected
(setWebhook accepted, owner bind code issued). **408 checks green** after the
fixes, wizard rebuilt (`embedded == hardened ✓`).

## v1.5.6 — code-free bot ownership, branded remarks (owner's calls)

**Bot ownership: no binding code.** The owner asked for zero ceremony — the
first private chat to message the bot owns it, and `generateBindCode` /
`verifyBindCode` / the code throttle are gone (the `bind-code` API action and
the panel's code card with it). The guards that still earn their place are
kept: a group/supergroup/channel can never claim (that is the one shape that
would turn a found bot into a broadcast target), an existing owner is never
replaced, strangers still get exactly one refusal per isolate, and the claim
is still a single KV write.

**Remarks carry the product name.** Owner's explicit call, overriding the v1.4.0
neutral-remark rule: every config is `<emoji> Bve <n>` — emoji encodes
protocol+transport, no port and no address in the label (the three things that
made the list noisy). Warp: `🛡️ Bve Warp` / `🛡️ Bve Warp Pro`; rescue:
`🆘 Bve Rescue <n>`. Residual: a shared link now advertises the name — that is a
label, not a fingerprint, and the owner accepted the trade.

**i18n**: `botNote`, `botOwnerNotBound` and `botBindCodeHint` rewritten in all 9
languages to describe "first message wins"; key count stays 199 (the two dead
code-label keys are inert).

Deployed live as an in-place update (same script, same KV namespace, same
binding): upload 200, login 302, panel 200 at v1.5.6, 23 configs served with
`⚡️ Bve 1 … 🌀 Bve 2`, rescue `🆘 Bve Rescue 1/2`, `botChatId: null` so the next
message can claim. **408 checks green** before the upload.

## v1.5.7 — the mask, the "how", and a real mix of transports

**Remark shape**: `🤿 Bve <n> · <how it connects>`. The mask is the house mark
(same glyph as the footer), the tail is never empty — the clean IP for a fronted
link, otherwise the transport it uses (`ws`, `xhttp`, `grpc`) or `ss`. Still no
port and no scheme word. Warp and Rescue keep their own emoji and their own
shape: `🛡️ Bve Warp`, `🛡️ Bve Warp Pro`, `🆘 Bve Rescue <n>`.

**Ordering was the real bug.** With 11 clean IPs the pool put every fronted link
first, so `subCount` (23) cut the list before a single domain link — every
transport the panel supports was invisible, and the owner's v2rayN showed 22
IP-only profiles and one domain one. `buildDescriptors` now builds two pools
(fronted / domain-direct) and interleaves them 2:1, keeps the proven fronted
443 pair in slots 1–2, and pins Shadowsocks to the first TLS port so the only
non-VLESS protocol survives the prefix cut. Result for 23: 11 vless, 11 trojan,
1 ss — 16 IP links, and ws/xhttp/grpc over the domain.

**Client tags**: xray and sing-box now tag outbounds with the same remark, so a
client's list reads the same whichever format is imported. The `silent` variant
keeps the anonymous `proxy-N` tags, which is the whole point of that variant.

## v1.5.8 — port diversity, rescue always present

- Port ladder diversity across descriptors expanded (fronted TLS 443 is always first, a
  wider TLS mix follows so configs are not all the same port); Rescue entries always ride in
  the merged subscription set so a cut prefix never removes them.
- Tests and `verify` gates updated; full verify green at **408 checks**.

## v1.6.0 — current release (model-named remarks, spoiler-only bot links, review polish)

**Version promotion and update path:** `package.json`, `package-lock.json`,
`src/config.js` `VERSION`, README, docs, docs site, hosted-wizard manifest and release zips
all read **1.6.0**. Existing 1.5.9 panels compare the wizard manifest version
(`1.5.9 < 1.6.0`) and show **Update available** in **Settings → Update**; the in-place
updater verifies the manifest `bundleSha256` before replacing the script — no KV migration
or re-install needed. Release artifacts: `bve-panel-1.6.0.zip`, `bve-wizard-1.6.0.zip`,
`bve-1.6.0-source.zip`, `SHA256SUMS.txt`.

**Remarks name the config model (owner's call, 2026-12-23):** `🤿 Bve <n> · <model>` — the
tail is `vless` / `trojan` / `ss`; fronted links read `clean IP · <model>`. Transport tags
(`ws` / `xhttp` / `grpc`) are no longer printed in remarks. Silent drops remarks; Rescue
(🛟) and Warp (🛡️) keep their own shapes.

**Telegram bot never puts a link in the first message (2026-12-23):** the ownership claim
reads "No links in the first message — use /help to open the menu." Every link the bot
sends (`/subs`, `/sub`, `/qr`, `/link`, submission menus) is `<tg-spoiler>`-wrapped, so
capability URLs never appear in chat history un-hidden.

**Wizard API body cap is now streamed:** `readCappedJson` cancelled the reader as soon as
the 16 KB cap is crossed instead of buffering `request.text()` first; a chunked request
with no `Content-Length` now returns 413 without reading the rest. An unused dead local
in `src/protocols/session.js` was removed.

## v1.5.9 — short remarks, owner toggles, publish + release hardening

**Remarks are short and branded:** `🤿 Bve <n> · <label>`; fronted entries read
`clean IP · <label>`. WireGuard/Warp (🛡️) and Rescue (🛟) own their emoji and are the only
extra entries (model naming lands in v1.6.0 above). Domain variety is kept (both fronting
domains remain in the pool).

**Warp and Rescue are separately toggleable, on by default, and scale:**
`warpEnabled` / `rescueEnabled` default `true` and both panels + installer accept them.
Entry count per type scales with `subCount`: `clamp(1..3, floor((subCount−23)/10)+1)`
→ **23 → 1, 33 → 2, 43 → 3**. Default config count stays **23**; cap **43**.

**Publish-audit P0 fixed:** auto-Warp registration on first panel view ran a cold X25519
keygen and could blow the 10 ms CPU budget. Now guarded by module-scope
`warpInFlight = false` and executed inside `ctx.waitUntil`, so the first panel view never
blocks and concurrent views do not race registration.

**UI/theme:** the panel, wizard and site use the coral/orange-red palette again
(dark primary `#f5654a` / light primary `#b23a28` for WCAG AA), replacing the blue/purple
theme. All contrast checks rerun against the real shipped tokens (89/89 UI checks).

**Clean wizard address:** the wizard Worker is deployed under the literal script name
`iv` → `https://<hosted-wizard>/` (clean, no random letters); the old random-named
script `a556772a13d9` was deleted from the account. Because `workers.dev` always routes
`<script>.<account-subdomain>.workers.dev`, a bare hostname cannot be produced on
`workers.dev`. A prefix-free Pages mirror (`<test-host>.pages.dev`) was created during testing and
**has since been deleted** — that Cloudflare account now contains only the wizard Worker
`iv` (verified: 0 Pages projects, 1 Worker script).

**Offline release zips (v1.5.9):** `scripts/pack-release.mjs` packs:
`bve-panel-1.5.9.zip` (standalone `install.mjs` + hardened `worker.js` + config template),
`bve-wizard-1.5.9.zip` (standalone `install.mjs` + hardened `wizard.js`), and
`bve-1.5.9-source.zip`. The packer refuses stale bundles by checking each artifact
against its BLA manifest (`protectedSha256`, defense score ≥ 90). Installers mirror the
wizard's install core: opaque resource names, KV seeding with fresh random secrets, route
enable, login probe with retries, `1101` self-heal, and in-place update on re-run.

**Still true (no overclaim):** BLA raises reverse-engineering cost; it is not invisibility.
The deployed surface is de-branded and token-gated, but generated client configs must carry
their standard URI schemes (visible only behind the capability token), and account hygiene
+ token secrecy remain the owner's responsibility. Warp registration still depends on
`api.cloudflareclient.com` reachability from the Worker.


## Wizard account audit (2026-12-23)

Checked live through the Cloudflare API (the wizard account):

- **Contents:** 1 Worker script (`iv`), 0 KV namespaces, 0 Pages projects, 0 R2 buckets,
  0 D1 databases, 0 queues, 0 cron schedules, 1 member (Super Administrator), 1 plain-text
  binding (`RELEASE_PATH=rel-4cba5948`), `workers_dev` on, strong response headers on the
  live page (CSP, HSTS, COOP/CORP, Permissions-Policy, `x-robots-tag: noindex`).
- **Fixed during the audit:** the account name was renamed from the email/project name to a
  neutral one; the API token that had *every* account permission, no expiry, and was used
  during testing was **deleted**; a scoped `wizard-deploy` token (Workers Scripts Read +
  Write, Account Settings Read; account-scoped; expires 2027-12-23) replaced it and is kept
  outside the repository; the hosted wizard URL was removed from the README, docs site,
  repository description/homepage and release notes.
- **Still the owner's to do:** enable 2FA on the Cloudflare login (the account reports
  `enforce_twofactor: false`); Cloudflare refuses to change an existing `workers.dev`
  subdomain via API (`10036`), so the account's existing subdomain stays in the hostname — it is no longer
  published anywhere.
- **Root cause cannot be fixed in code:** ToS §2.2.1(j) prohibits using Cloudflare services
  to provide a VPN or similar proxy service. A Worker-based proxy can be restricted or its
  account deactivated at any time; publishing the Worker address, sharing subscription
  links, or running traffic through other people's connections only makes that sooner.
