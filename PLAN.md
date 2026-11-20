# bve — Personal Cloudflare Panel · Plan Rev.4 FINAL (approved by wolf, 2026-11-20)

Agent: Rick

## Locked invariants
- Single-user, personal panel for wolf. No public signups, no per-user token system. Separate from MeridianFeed/PROXIV3.
- ONE Cloudflare account is fully sufficient — no custom domain, no second host, nothing extra. Panel lives on the account's workers.dev subdomain.
- Name: **bve** everywhere (repo, Worker, KV, panel branding).
- Usage and outputs feel like BPB: easy, familiar panel flow and subscription output layout.
- Wizard is a CORE phase: BPB-style install — user enters a Cloudflare API token in the wizard; the wizard creates Worker + KV + secrets in that one account and returns the panel link. Our wizard runs locally/from the repo: the token only ever talks to the Cloudflare API, is never stored in the panel/KV and never sent to any third party.
- Secrets only via Worker secrets / Secure Vault — never in chat, plain files or the repo.
- Subscription generation is 100% local — no hosted converter ever.
- Free-plan reality: CF-light design (~100k req/day is ample for personal use).

## Decisions taken by Rick (delegated by wolf, 2026-11-20)
- **Clean-room build** — BPB (GPL-3.0) and edgetunnel (GPL-2.0) are design references only; no fork, no copied code. Avoids BPB's fragment bug and Edge's trust costs by construction.
- **UI: English by default + Persian (RTL) toggle** in panel settings.
- **Telegram bot: deferred to v1.1** — v1.0.0 ships panel + wizard first; bot + 80% usage monitor come after live proof.
- References on disk: ~/workspace/repos/external-check/ (BPB-Worker-Panel, edgetunnel, patterniha-*, network-checker, proxy-builder, v2ray-config-modifier, protonvpn-android).

## Design taken from references
From BPB: compulsory random SECURE_PATH for all routes; JWT HS256 auth (HttpOnly/Secure/SameSite cookie, 24h); secrets in KV; local subs for Xray/sing-box/Clash; Warp/Warp Pro (WireGuard/Amnezia noise Jc=5 Jmin=50 Jmax=100); private DoH route; ProxyIP + NAT64 rescue; HTTPS port ladder 443/8443/2053/2083/2087/2096.
AVOID BPB's bug: fragment builder must emit plural `lengths`/`delays` in finalmask (current core shape), never the old singular length/delay.
From edgetunnel (ideas only): Shadowsocks-AEAD inbound; XHTTP and gRPC transports; ADD.txt clean-IP list model (one `IP:port#remark` per line).
From the client layer: subscription variants — (1) Plain (default), (2) Enhanced (double-fragment preset: mask1 tlshello lengths [0,104,1] delays [0] maxSplit 0; mask2 1-1 lengths [114,1] delays [1] maxSplit 11; fp=unsafe baked into TLS VLESS/Trojan links), (3) ECH (echConfigList cloudflare-ech.com + udp://1.1.1.1 style). Clean-IP multiplication swaps ONLY the address across curated CF anycast IPs (SNI/Host/path untouched). fp=unsafe/cipher-suites only where the client parses them.
From ProtonVPN (approved by wolf): rescue subscription (GuestHole pattern — 1–2 maximally-compatible 443/fronted configs on a separate stable path); Stealth-style obfuscated-WireGuard recorded as a v2 candidate next to ECH (NOT v1 scope). Dual-host was approved in Rev.3 and REMOVED in Rev.4 by wolf.

## Phases
- **Phase 0 — Checkup & spike:** environment + reference checkup; feasibility spike for cloudflare:sockets in a Worker build; repo scaffold (private, local git first). Exit: spike result recorded in CHANGELOG.
- **Phase 1 — Wizard:** local wizard (web UI served from the repo) — token in → verify token → create KV → deploy Worker with generated secrets (SECURE_PATH, JWT secret, UUIDs, passwords) → panel link out. Idempotent re-run = update/repair.
- **Phase 2 — Core & security:** Worker skeleton; all routes under SECURE_PATH; JWT login (username = CF account email like BPB, or a wizard-set username); rate-limited login; settings in KV.
- **Phase 3 — Protocols & transports:** VLESS + Trojan over WebSocket; Shadowsocks-AEAD; XHTTP + gRPC transports; port ladder.
- **Phase 4 — Subscription engine:** local generation for Xray / sing-box / Clash-Mihomo; Plain / Enhanced / ECH variants; rescue subscription; BPB-style output layout and copy UX.
- **Phase 5 — Clean IP:** ADD.txt model, panel editor, address multiplication across curated CF anycast IPs.
- **Phase 6 — Warp, DoH, rescue paths:** Warp + Warp Pro configs (Amnezia noise), private DoH route, ProxyIP + NAT64 fallback dialling.
- **Phase 7 — Panel UI:** minimal, clean, BPB-familiar; EN default + FA RTL toggle; mobile + desktop pass.
- **Phase 8 — Hardening & tests:** unit tests for sub generation/variants/auth; security review (auth, KV, headers, logs); local live test (wrangler/miniflare); field-test checklist for Iran (mobile + ADSL) for wolf.
- **Phase 9 — Ship v1.0.0:** CHANGELOG + docs (install via wizard, backup/restore), GitHub repo via PAT connector with `Agent: Rick` tags, branch + PR + merge, version tag v1.0.0, tidy-up.

## Known blocker to surface honestly
Live deployment testing needs a real Cloudflare account token — wolf will enter it in the wizard itself for the first real install (that IS the product flow). Everything up to that point is built and tested locally; no fake "live" claims.

## Status — v1.0.0 (2026-11-20, Agent: Rick)
- [x] Phase 0 — Checkup & spike: PASS locally (Miniflare + sockets E2E).
- [x] Phase 1 — Wizard: built, boot-tested; first real install is wolf's step.
- [x] Phase 2 — Core & security: done, integration-tested.
- [x] Phase 3 — Protocols & transports: done, E2E-tested (WS/XHTTP/gRPC).
- [x] Phase 4 — Subscription engine: done, unit-tested (Plain/Enhanced/ECH + rescue).
- [x] Phase 5 — Clean IP: done, unit-tested.
- [x] Phase 6 — Warp, DoH, rescue paths: done; Warp registration mocked-tested.
- [x] Phase 7 — Panel UI: done (EN + FA RTL toggle).
- [x] Phase 8 — Hardening & tests: unit 19/19, integration 7/7, all green.
- [x] Phase 9 — Ship v1.0.0: local git merge + tag; GitHub via PAT connector.
- [ ] Wolf's first real wizard install + Iran field test (docs/FIELD-TEST.md).
