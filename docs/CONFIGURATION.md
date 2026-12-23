# Configuration reference

Every setting lives in one KV value, `config`, inside your own KV namespace. The installer
generates unique secrets on install; the owner edits user settings from the panel UI
(**Settings** tabs) or via the panel API (authenticated session required).

---

## Generated secrets (do not share)

| Field | Meaning |
| --- | --- |
| `securePath` | Random path prefix for the whole panel (`/<securePath>/…`). Capability links and panel UI live under it. |
| `routeSalt` + `routeMap` | Per-install random segments and opaque tokens for the transport routes. Old-style spelled routes answer 404 on fresh installs. |
| `subToken` | Capability token required as `?t=…` by `/sub/*`, `/rescue`, `/qr/*`, `/dns-query`. A missing or wrong token answers **404** (not 401/403). Constant-time compared. |
| `jwtSecret` | HS256 signing key for the session cookie. Rotated on password change; old sessions die with it. |
| `adminUser`, `adminPassSalt`, `adminPassHash` | Login credentials. Hash format: `sha256:` + hex(SHA-256(salt_bytes ‖ UTF-8 password)), 16-byte random salt. Legacy PBKDF2 hashes upgrade automatically on next successful login. |
| `uuid`, protocol password fields | Credentials used when building subscription clients (generated per install). |
| `updateToken` | Cloudflare API token used only for self-update uploads. Stored in KV only; never baked into the Worker. |
| `botSecret` | Random secret echoed by Telegram in `X-Telegram-Bot-Api-Secret-Token` to authenticate webhook calls. |
| `panelName`, `createdAt`, `deploy` | Install metadata (`deploy = {target:'worker'|'pages', accountId, script?, project?}`). |

Password rules: **14+ characters** for new passwords; change-password requires the current
password; all comparisons are constant-time.

---

## Subscription settings

| Setting (UI) | Config key | Default | Allowed / notes |
| --- | --- | --- | --- |
| Config count | `subCount` | `23` | `13`, `23`, `33`, `43` (cap 43). Invalid values fall back fail-closed to the cap. |
| Rescue in subscription | `rescueInSub` | `true` | Appends the Rescue (🛟) configs to the main subscriptions. |
| Warp entries | `warpEnabled` | `true` | Adds Warp (🛡️) entries when a Warp profile exists. |
| Rescue entries | `rescueEnabled` | `true` | Adds Rescue (🛟) entries to subscriptions. |
| — scaling | — | — | Extra entries scale with `subCount`: **23 → 1 each, 33 → 2 each, 43 → 3 each** (`clamp(1..3, floor((n−23)/10)+1)`). |
| Clean IPs | `cleanIPs` | built-in list | `IP:port#remark` lines, max **60** entries. Parsed strictly; invalid lines dropped (fail closed). |
| Clean IP ranking | `cleanIPRanking`, `cleanIPRankedAt` | `null` | Written by the in-browser speed test; fastest address leads subscriptions. |
| Remark style | — | — | Short remarks only: `🤿 Bve <n> · <vless | trojan | ss>`; fronted links read `🤿 Bve <n> · clean IP · <model>`. **Silent** variant drops remarks entirely. |

### Subscription variants and formats

- **Variants:** `plain`, `enhanced` (fragment/double-fragment finalmask + realistic TLS
  fingerprint), `ech`, `silent` (no remarks), plus the separate `rescue` subscription.
- **Formats:** share links (`links`), `xray` JSON, `singbox` JSON, `clash` YAML.
- **Order:** fronted TLS 443 first; SNI-variant links follow the first fronted pair; then
  remaining clean IPs/ports by measured preference.
- Endpoints: `/<securePath>/sub/<variant>[/<format>]?t=<subToken>`,
  `/<securePath>/rescue?t=<subToken>`, `/<securePath>/qr/<variant>[/<format>]?t=<subToken>`
  (SVG), `/<securePath>/qr/rescue?t=<subToken>`.

---

## Transport / network settings

| Setting (UI) | Config key | Default | Notes |
| --- | --- | --- | --- |
| TLS ports | `portsTls` | `null` (full ladder) | Ladder: `443, 8443, 2053, 2083, 2087, 2096`. `null` = all; `[]` = none; subset = exactly selected. |
| Plain ports | `portsPlain` | `[]` (all off) | Ladder: `80, 8080, 8880, 2052, 2082, 2086, 2095`. Empty by default (cleartext proxying is abuse-shaped). |
| Fingerprint | `fingerprint` | `chrome` | One of `chrome`, `firefox`, `safari`, `ios`, `android`, `random`, `unsafe`. |
| ECH server name | `echServerName` | `cloudflare-ech.com` | Hostname-validated. |
| DoH upstream | `dohUpstream` | `https://cloudflare-dns.com/dns-query` | Must be `https://…`. |
| Private DoH route | `dohEnabled` | `false` | Off by default; when on, `/<securePath>/dns-query?t=…` proxies DoH (GET `?dns=` / `?name=`, or POST `application/dns-message`), size-capped. |
| Proxy IP | `proxyIP` | built-in | Rescue fallback destination for blocked direct dials. |
| NAT64 | `nat64` | `false` | Enables NAT64 prefix fallback. |
| Egress port allow-list | `egressPorts` | standard TLS/plain ladder set | Subset array; `null` opts out (allows any egress port); malformed values fail closed to `[]`. |
| Session cap | `sessionCapBytes` | `4294967296` (4 GiB) | Per-stream buffer cap; protects memory. |
| Fronting domains | `frontingDomains` | `www.speedtest.net`, `www.cloudflare.com` | TLS SNI/WS host fronting list; defaults preserved by owner preference. |
| Warp noise | `warpNoise` | `{jc:5, jmin:50, jmax:100}` | Amnezia-style obfuscation: `jc` 1–10, `jmin` 10–500, `jmax` 10–1000 (`jmax ≥ jmin`). |

Route shape (fresh installs): transports live at
`/<securePath>/<routeSalt>/<token>[/…]`, where the token maps through `routeMap` to the
handler; unknown segments answer 404. Per-IP limiters guard transport sessions (120 new
sessions/min per isolate), capability routes, and login.

---

## Updates, bot, UI

| Setting | Config key | Default | Notes |
| --- | --- | --- | --- |
| Update base | `updateBase` | set by wizard / `--update-base`; else empty | URL prefix of the release channel (`https://host/rel-xxxxxxxx`). Manifest at `<base>/latest.json` with `bundle` and `bundleSha256`. |
| Auto-update | `autoUpdate` | `false` | When true **and** `updateToken` + Worker deploy exist, a weekly cron (`17 4 * * 1`) runs `runAutoUpdate`. Not available on Pages. Turning it off removes the schedule. |
| Telegram bot token | `botToken` | `''` | BotFather token; **Connect** validates it and sets the webhook. |
| Bot owner | `botChatId` | `null` | **First person who messages the bot** becomes owner. No pairing code. |
| Bot helpers | `botUsername`, `botRepliedChats` | `''`, `[]` | Username cache and bounded refusal list (max 200). |
| Language | `lang` | `en` | `en`, `fa`, `ar`, `ru`, `zh`, `es`, `tr`, `de`, `fr` (RTL for `fa`, `ar`). Login page accepts `?lang=` for unauthenticated language switching. |
| Soft 404 | `softNotFound` | `false` | When enabled, unknown/legacy paths answer the same neutral 404 as wrong tokens; fresh installs above already use uniform 404s for capability routes. |

Warp profile (`warp`) is written by `POST /api/warp` (register or rotate) and served as a
config download only to the authenticated owner (`/api/warp/conf`). The private key never
leaves your account except in that authenticated download.

---

## Migration and reset

- **Panel state:** all settings and secrets live in one KV object (`config`). To back up,
  copy this JSON manually from the Cloudflare dashboard (Workers → KV → your namespace → `config`)
  or via API; store it privately. The panel has **no backup/restore UI or API**.
- **Migrate to a new account:** install a fresh panel, then overwrite its KV `config` with your
  saved JSON (keeping the new `deploy` object if you want self-update to upload into the new
  account) and reload the panel.
- **Forgot password:** wizard users use **Reset password** on the wizard success screen (same
  account + token); zip users re-run `install.mjs --password '<new>'`; or edit
  `adminPassHash`/`adminPassSalt` via a fresh installer run.
- **Rotate sub token / route tokens:** edit the config fields in KV and reload; old links
  immediately answer 404.
- **Delete a panel:** delete its Worker script and KV namespace (opaque names, no markers).

---

## Free-plan resource budget (what the defaults assume)

| Cloudflare Free limit | How bve stays inside it |
| --- | --- |
| 10 ms CPU / request | Salted SHA-256 login (no PBKDF2 on the hot path; legacy upgrades once), module-scope warm-up compiles crypto paths during the 1 s startup, auto-Warp runs in `waitUntil` guarded by `warpInFlight`. |
| 1000 KV writes / day | Config writes only on explicit owner actions; login limiter writes only on failures; updates/cron off by default. |
| 100k requests / day | Subscriptions are cached in the client; QR/sub generation is local; no polling from the panel; Auto-update off by default. |
| 1 s startup, 128 MiB memory | BLA intensity `balanced`: panel bundle ≈ 0.8 MB raw (≈ 0.34 MB minified source), wizard ≈ 0.46 MB; ≈ 55 MB RSS measured. |

For the measured numbers and history, see [`../SECURITY-POSTURE.md`](../SECURITY-POSTURE.md).
