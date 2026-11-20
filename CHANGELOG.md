# bve — Changelog

Agent: Rick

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
