# bve — Changelog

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
