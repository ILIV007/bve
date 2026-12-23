# Architecture

bve is **two independent Cloudflare Workers** built from one repository:

1. **The panel Worker** (`src/`) — the private single-user dashboard, subscription engine
   and transport endpoints. Installed into its own account with one KV namespace.
2. **The wizard Worker** (`wizard-hosted/`) — a public install page + API. It never stores
   visitor data; its only job is to install the hardened panel into a visitor's account.

They must live in **separate Cloudflare accounts**. One repository produces both; each
release ships pre-built, pre-hardened bundles.

---

## Repository layout

```
src/
  index.js          panel entry: routing, login/session, API, sub/qr/bot/doh/transport dispatch
  config.js         defaults, validation, applyDefaults() migration guards, version
  auth.js           salted SHA-256 verify/hash, JWT HS256 sign/verify, cookies, KV rate limits,
                    server-side revoke denylist, legacy PBKDF2 upgrade path
  ui.js             login + dashboard HTML/CSS/JS (coral theme tokens, 9-language i18n wiring)
  i18n.js           STRINGS dictionary for en/fa/ar/ru/zh/es/tr/de/fr
  sub/engine.js     subscription generator: variants (plain/enhanced/ech/silent/rescue),
                    formats (links/xray/singbox/clash), ordering, remark rules
  protocols/
    session.js      WebSocket/HTTP-Upgrade tunneling + stream buffers + egress policy
    ss.js           AEAD protocol handler (AES-GCM)
  net.js            clean-IP list parsing, helpers
  qr.js             local SVG QR encoder (no external service)
  warp.js           Warp registration, X25519 keygen, WireGuard/Amnezia conf rendering
  update.js         manifest fetch/verify (SHA-256), apply-update re-upload, auto-update cron,
                    schedule sync
  bot.js            Telegram webhook console: first-message ownership, settings, sub links,
                    Warp conf delivery (never the private key), refusal list
  util.js           base64url, UUID v4, tokens, constant-time compare
wizard-hosted/
  index.js          wizard Worker entry: page, /api/verify, /api/install, /api/reset-password,
                    release manifest + panel.b64 endpoints
  installer.js      install core: token verify, names (opaque hash), subdomain, KV ensure,
                    config seed/merge, Worker upload, probe, 1101 self-heal, Pages path
  page.js           wizard HTML/CSS/JS (coral theme tokens, live terminal, token-link builder)
  panel-bundle.js   generated (gitignored): hardened panel bundle base64 embedded in wizard
packaging/
  panel/            install.mjs + README.md for the self-setup panel zip
  wizard/           install.mjs + README.md for the self-setup wizard zip
scripts/
  build.mjs         esbuild → dist/worker.js (minified ESM)
  build-wizard.mjs  rebuild panel if stale → BLA harden if stale → embed → bundle wizard → harden
  pack-release.mjs  write dist/release/ zips + SHA256SUMS (verifies BLA manifests)
  verify-*.mjs      route/final/legacy/wizard/UI/deploy invariants (offline gates)
  dev.mjs           local dev helper
tests/              node:test suites (unit, update, bot, routes, UI polish, integration,
                    wizard, legacy)
docs/               setup, configuration, architecture, development + Pages site
```

`dist/` and `wizard-hosted/panel-bundle.js` are generated and gitignored. `.blarc` pins BLA
to `balanced`.

---

## Panel request flow (`src/index.js`)

1. **Protocol:** plain HTTP on `*.workers.dev` / `*.pages.dev` is redirected to HTTPS (301).
2. **Config load:** `loadConfig(env)` reads `config` from the KV namespace. Missing → `503`.
   KV failure → `500 storage unavailable`.
3. **Boundary check:** only paths equal to `/<securePath>` or under `/<securePath>/…` are
   handled; everything else gets a uniform 404 (no panel fingerprint).
4. **Dispatch on the first segment after the secure path:**

| Segment | Methods | What it does |
| --- | --- | --- |
| `<routeSalt>/<token>[/…]` | GET/Upgrade, POST | Transport sessions (WebSocket/Upgrade, XHTTP, gRPC branches, AEAD). Per-IP session limiter (`120/min` per isolate). Legacy spelled routes 404 on fresh installs. |
| `sub/<variant>[/<format>]` | GET | Subscription body generated locally. Requires `?t=<subToken>` (constant-time), rate-limited; wrong/missing token → 404. Variants: `plain`, `enhanced`, `ech`, `silent`; formats: links, `xray`, `singbox`, `clash`. |
| `rescue` | GET | Rescue-only subscription (max-compatibility fronted :443 set). Same capability token. |
| `qr/<variant>[/<format>]`, `qr/rescue` | GET | SVG QR for the matching capability URL. |
| `dns-query` | GET/POST | Private DoH proxy, **off unless `dohEnabled`**; token-gated; body/param size caps. |
| `bot` | POST | Telegram webhook; authenticated by `X-Telegram-Bot-Api-Secret-Token` constant-time check. Processing is offloaded with `ctx.waitUntil`. |
| `login` | GET/POST | Login page; `?lang=` accepts only valid locales; POST attempts are per-IP rate-limited via KV + global budget while a legacy PBKDF2 hash exists. Success sets the HS256 session cookie and 302s to the panel. |
| `logout` | POST | Revokes session `jti` in KV denylist and clears cookie (GET → 405). |
| `api/<action>` | POST | Session-authenticated owner API: `settings`, `cleanip-rank`, `update`, `bot`, `password`, `rotate`, `warp` (+ `warp/conf` GET). |
| `api/warp/conf` | GET | Authenticated WireGuard/Amnezia config download. |
| `/` (root under secure path) | GET | Dashboard HTML if authenticated, else redirect to `login`. |

5. **Automatic tasks:** `warmStartup()` pre-compiles crypto paths during startup (1 s
   budget). On first panel view, auto-Warp registration runs inside `ctx.waitUntil` behind a
   module-scope `warpInFlight` flag so it never blocks the render.

### Security headers and response discipline

- `SECURITY_HEADERS` on every response (CSP, frame denial, nosniff, no-referrer…),
  `x-robots-tag: noindex` on panel/wizard pages.
- No branded or identifying subscription headers.
- Capability failures answer **404**, never 401/403.
- Token comparisons use digest-then-constant-time compares.
- Request bodies are read through size caps (`readJsonCapped`, `readCappedBody`).
- Panel session cookie: `HttpOnly; Secure; SameSite=Strict` (per `auth.js`), 24 h JWT with `jti`;
  logout writes the `jti` denylist entry; password change rotates `jwtSecret`; `saveConfig`
  refuses to overwrite a rotated secret from a stale isolate.

### KV schema (`BVE_STORE` / generated binding)

| Key | Type | Contents |
| --- | --- | --- |
| `config` | JSON string | Whole panel config (secrets + settings). Written only by the owner/installer/auto-update. |
| rate-limit keys (helper-generated prefixes in `auth.js`) | counters/attempt markers | Login, global legacy-PBKDF2 budget and capability-route limit state with 120 s / 2 h expirations. |
| `revoked:<jti>` | `1` with TTL | Session denylist for logout. |

Everything is inside the owner's own namespace; the panel has no Durable Objects, no R2,
no D1, no external bindings besides KV.

---

## Subscription engine (`src/sub/engine.js`)

- `buildDescriptors(cfg, host)` enumerates connection candidates from clean IPs × transport
  entries × port ladders; `servedDescriptors` applies the configured count and priority.
- **Priority order:** fronted TLS 443 first; SNI-variant entries immediately after the first
  fronted pair; then the remaining ladder.
- **Count:** `validSubCount` accepts `13, 23, 33, 43`; default `23`; invalid stored values
  clamp to the cap.
- **Remarks:** `remarkFor` produces short labels `🤿 Bve <n> · <model>` where `<model>` is
  `vless`, `trojan`, or `ss`; fronted entries prefix `clean IP · `. Silent strips remarks.
- **Extras:** Rescue (🛟) and Warp (🛡️) entries append and scale
  `clamp(1..3, floor((subCount−23)/10)+1)`; controlled by `rescueEnabled` / `warpEnabled` /
  `rescueInSub`.
- **Formats:** share links; Xray JSON object; sing-box outbounds; Clash YAML proxies.
  Everything is produced in-Worker; no converter is ever fetched.
- **Rescue** has its own generator (`generateRescueLinks`) used by `/rescue` and appended to
  main subscriptions when `rescueInSub` is true.

---

## Wizard Worker (`wizard-hosted/`)

| Route | Purpose |
| --- | --- |
| `GET /` | Install page (single HTML document, coral theme, live terminal, token link builder, account picker). `noindex`. |
| `GET /robots.txt` | Disallow all. |
| `POST /api/verify` | Validates the pasted token and returns visible accounts. |
| `POST /api/install` | Runs `install()` and streams/returns the terminal steps + result. Per-IP limits. |
| `POST /api/reset-password` | Lost-password reset for an install in the same account (per-IP limits). |
| `GET /<RELEASE_PATH>/latest.json` | Release manifest `{name, version, bundle, bundleSha256}` for installed panels' **Check for updates**. |
| `GET /<RELEASE_PATH>/panel.b64` | Base64 hardened panel bundle used by manifest-driven self-update. |

`installer.js` resolves resource names as
`sha256('res/v1:' + accountId)` → script/KV title = first 12 hex, KV binding =
`K` + next 10 hex uppercase. It seeds a fresh config (or merges safely on update), uploads
the hardened bundle with `BVE_STORE` replaced by the generated binding, enables the route,
and probes the login URL with backoff. A probe failure is cleaned up (no half-installed
config marked complete); a script `1101` is healed by delete + upload once. The `config` is
marked `installCompleted: true` only at the very end; an incomplete config triggers password
regeneration on the next run. `reset-password` rotates the password + `jwtSecret` in place.

The release prefix comes from the `RELEASE_PATH` plain-text binding; it is not hard-coded.
The panel never embeds a wizard hostname in code — the base is written into each install's
config (`updateBase`).

**Wizard zip** packages this Worker as `wizard.js`; its `install.mjs` uploads it with a
`RELEASE_PATH` binding, default name `wizard` (override `--name`). The **panel zip** ships
the same hardened panel bundle plus a standalone copy of the install flow (`install.mjs`)
that performs the identical steps without contacting the wizard.

---

## Update flow (`src/update.js`)

1. `fetchManifest(base)` fetches `<base>/latest.json`; requires a 64-hex `bundleSha256` and a
   relative `bundle` path.
2. `isNewer(latest.version, VERSION)` gates the offer.
3. `applyUpdate(cfg, fetchFn)` downloads the bundle, enforces `MAX_BUNDLE_BYTES` (16 MiB
   inflated), verifies SHA-256, then uploads it to the account/script recorded in
   `cfg.deploy` using `cfg.updateToken` (Worker script PUT or Pages deployment, matching the
   install target).
4. Auto-update runs only when `autoUpdate === true` **and** deploy + token exist; the weekly
   cron (`17 4 * * 1`) is created/removed by `syncSchedule` (Worker only — Pages has no
   cron). Installs default to **off**.

---

## Build and hardening pipeline

```
src/index.js ──esbuild minify──▶ dist/worker.js
                                   │
                        npx bla-agents harden --intensity balanced --manifest
                                   ▼
                        dist/.bla-hardened/worker.js  (+ manifest: score 92)
                                   │  base64 embedded
                                   ▼
wizard-hosted/panel-bundle.js ──esbuild──▶ wizard bundle ──bla harden──▶
   dist/wizard-deploy/wizard.shielded.js (+ manifest)
                                   │
                   scripts/pack-release.mjs (verifies manifests + SHA)
                                   ▼
   dist/release/bve-panel-<ver>.zip · bve-wizard-<ver>.zip · bve-<ver>-source.zip
```

`build-wizard.mjs` **refuses** to embed a plain panel: if the hardened artifact is missing or
older than `dist/worker.js` it re-runs `bla harden`; if that fails the build fails
(`BLA_ALLOW_PLAIN_PANEL=1` is an explicit dev-only escape hatch). `pack-release.mjs` checks
each bundle against its BLA manifest (`protectedSha256`, `defenseScore ≥ 90`) before zipping.

---

## Threat model in one paragraph

The repo source is **not** hidden from someone determined to read it; what the release ships
is minified and BLA-hardened to raise the cost of automated extraction/analysis and to avoid
greppable identifiers in the deployed artifact. The deployment is Cloudflare-side opaque
(names, routes, tokens), capability URLs answer uniform 404s, and the panel counts as one
owner account. Nothing here claims invisibility to Cloudflare's platform abuse systems,
which act on usage patterns and account reputation — the design instead keeps resource use
inside Free-plan limits, avoids cleartext proxy ports and public DoH defaults, limits
per-IP sessions, and lets the owner disable features they do not need. Details and residual
risks are recorded in [`../SECURITY-POSTURE.md`](../SECURITY-POSTURE.md).
