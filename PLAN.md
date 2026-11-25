# bve — Personal Cloudflare Panel · Plan Rev.4 FINAL (approved by wolf, 2026-11-20)

Agent: Rick

## Rev.5 amendment (wolf, 2026-11-20) — HOSTED wizard, shipped as v1.1.0
- The wizard is **hosted**, not local: a Worker named `bve-wizard` on wolf's host Cloudflare account (`Ilibve@atomicmail.io's Account`, subdomain `ilibve`). A visitor opens the wizard URL, enters THEIR OWN Cloudflare API token, and the wizard deploys the panel into the visitor's account — BPB's online-wizard model. The local wizard (`wizard/wizard.mjs`) is removed.
- Invariants unchanged: one account per install, workers.dev only, token memory-only inside the install request and sent only to api.cloudflare.com, panel bundle embedded in the wizard Worker at build time (gzip + base64).
- Live quirks recorded in CHANGELOG v1.1.0: per-script subdomain endpoint is POST-only; KV value reads return the raw body; a script's first upload on the host account twice landed in an all-routes-1101 state healed by delete + recreate — the wizard installer now self-heals (probe → delete → re-upload once).
- Telegram bot + usage monitor: deferred to **v1.3** (v1.2.0 went to the UI overhaul) (was "v1.1" in Rev.4).

## Locked invariants
- Single-user, personal panel for wolf. No public signups, no per-user token system. Separate from MeridianFeed/PROXIV3.
- ONE Cloudflare account is fully sufficient — no custom domain, no second host, nothing extra. Panel lives on the account's workers.dev subdomain.
- Name: **bve** everywhere (repo, Worker, KV, panel branding).
- Usage and outputs feel like BPB: easy, familiar panel flow and subscription output layout.
- Wizard is a CORE phase: BPB-style install — user enters a Cloudflare API token in the wizard; the wizard creates Worker + KV + secrets in that one account and returns the panel link. (Rev.5: the wizard is a hosted Worker — see the amendment above. The token only ever talks to the Cloudflare API. v1.4.0, wolf's decision: the token IS saved into the panel's own KV in the user's own account at install time, so in-panel updates work without re-entering it; the wizard says so plainly. It is never stored by the wizard, never logged, never sent anywhere else.)
- Secrets only via Worker secrets / Secure Vault — never in chat, plain files or the repo.
- Subscription generation is 100% local — no hosted converter ever.
- Free-plan reality: CF-light design (~100k req/day is ample for personal use).

## Decisions taken by Rick (delegated by wolf, 2026-11-20)
- **Clean-room build** — BPB (GPL-3.0) and edgetunnel (GPL-2.0) are design references only; no fork, no copied code. Avoids BPB's fragment bug and Edge's trust costs by construction.
- **UI: 9 languages (en, fa, ar, ru, zh, es, tr, de, fr)** — English
  by default, persisted in the panel config; fa/ar render RTL.
- **Telegram bot: SHIPPED in v1.3.0** (wolf cancelled the deferral mid-task, 2026-11-20) — BPB-style: token in panel Settings, webhook on the panel's own secure path, first /start binds the owner, bot delivers subscription links. The 80% usage monitor remains future work.
- References on disk: ~/workspace/repos/external-check/ (BPB-Worker-Panel, edgetunnel, patterniha-*, network-checker, proxy-builder, v2ray-config-modifier, protonvpn-android).

## Design taken from references
From BPB: compulsory random SECURE_PATH for all routes; JWT HS256 auth (HttpOnly/Secure/SameSite cookie, 24h); secrets in KV; local subs for Xray/sing-box/Clash; Warp/Warp Pro (WireGuard/Amnezia noise Jc=5 Jmin=50 Jmax=100); private DoH route; ProxyIP + NAT64 rescue; HTTPS port ladder 443/8443/2053/2083/2087/2096.
AVOID BPB's bug: fragment builder must emit plural `lengths`/`delays` in finalmask (current core shape), never the old singular length/delay.
From edgetunnel (ideas only): Shadowsocks-AEAD inbound; XHTTP and gRPC transports; ADD.txt clean-IP list model (one `IP:port#remark` per line).
From the client layer: subscription variants — (1) Plain (default), (2) Enhanced (double-fragment preset: mask1 tlshello lengths [0,104,1] delays [0] maxSplit 0; mask2 1-1 lengths [114,1] delays [1] maxSplit 11; fp=unsafe baked into TLS VLESS/Trojan links), (3) ECH (echConfigList cloudflare-ech.com + udp://1.1.1.1 style). Clean-IP multiplication swaps ONLY the address across curated CF anycast IPs (SNI/Host/path untouched). fp=unsafe/cipher-suites only where the client parses them.
From ProtonVPN (approved by wolf): rescue subscription (GuestHole pattern — 1–2 maximally-compatible 443/fronted configs on a separate stable path); Stealth-style obfuscated-WireGuard recorded as a v2 candidate next to ECH (NOT v1 scope). Dual-host was approved in Rev.3 and REMOVED in Rev.4 by wolf.

## Phases
- **Phase 0 — Checkup & spike:** environment + reference checkup; feasibility spike for cloudflare:sockets in a Worker build; repo scaffold (private, local git first). Exit: spike result recorded in CHANGELOG.
- **Phase 1 — Wizard:** hosted wizard Worker (Rev.5; originally local in Rev.4) — token in → verify token → create KV → deploy Worker with generated secrets (SECURE_PATH, JWT secret, UUIDs, passwords) → panel link out. Idempotent re-run = update/repair.
- **Phase 2 — Core & security:** Worker skeleton; all routes under SECURE_PATH; JWT login (username = CF account email like BPB, or a wizard-set username); rate-limited login; settings in KV.
- **Phase 3 — Protocols & transports:** VLESS + Trojan over WebSocket; Shadowsocks-AEAD; XHTTP + gRPC transports; port ladder.
- **Phase 4 — Subscription engine:** local generation for Xray / sing-box / Clash-Mihomo; Plain / Enhanced / ECH variants; rescue subscription; BPB-style output layout and copy UX.
- **Phase 5 — Clean IP:** ADD.txt model, panel editor, address multiplication across curated CF anycast IPs.
- **Phase 6 — Warp, DoH, rescue paths:** Warp + Warp Pro configs (Amnezia noise), private DoH route, ProxyIP + NAT64 fallback dialling.
- **Phase 7 — Panel UI:** minimal, clean, BPB-familiar; EN default + FA RTL toggle; mobile + desktop pass.
- **Phase 8 — Hardening & tests:** unit tests for sub generation/variants/auth; security review (auth, KV, headers, logs); local live test (wrangler/miniflare); field-test checklist for Iran (mobile + ADSL) for wolf.
- **Phase 9 — Ship v1.0.0:** CHANGELOG + docs (install via wizard, backup/restore), GitHub repo via PAT connector with `Agent: Rick` tags, branch + PR + merge, version tag v1.0.0, tidy-up.

## Known blocker to surface honestly
Live deployment testing needs a real Cloudflare account token — wolf will enter it in the wizard itself for the first real install (that IS the product flow). Everything up to that point is built and tested locally; no fake "live" claims. (Rev.5 status: wizard + wolf's own panel ARE live on the host account; the one unproven leg is a wizard POST carrying a real visitor token — see Status v1.1.0.)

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

## Status — v1.4.0 (2026-11-24, Agent: Rick)
- [x] Wolf's post-reset orders implemented (his 2026-11-21 wizard test): wizard + panel UI redesigned (deeper deep-sea craft); terminal made compact (inline waiting cursor, no blank row per event) with a progress bar tied to real installer events; panel subscriptions rebuilt as accordions with a Raw subscription card; Clients tab (official GitHub repos only, verified); 🌀 @ILIVIR3 in the panel footer + README; README credits footer (BPB-Worker-Panel, edgetunnel); panel UI in 9 languages (en, fa, ar, ru, zh, es, tr, de, fr), persisted in config, RTL for fa/ar.
- [x] Install-leg bugs from wolf's real logs fixed + mock-verified: (B1) schedules PUT now sends the bare `[{cron}]` array Cloudflare expects (was `{schedules:[...]}` → "Could not parse request body") and re-reads to confirm; (B2) missing workers.dev subdomain is claimed via PUT /workers/subdomain from derived candidates instead of hard-failing; (B3) `installCompleted` flag set only at the end — a config without it regenerates + shows the password, and the wizard success screen has a reset-password action; (B4) probe retries 3× before the delete+recreate self-heal; (B6) visitor token saved into the panel's own KV at install time (wolf's decision; wizard copy states it honestly; panel Update card shows it masked with replace/remove).
- [x] (C) HTTPS forced on panel + wizard (301 to https on workers.dev/pages.dev hosts; local dev untouched) + HSTS on the panel.
- [x] (D) Ready-made token link — see CHANGELOG v1.4.0 for the researched format.
- [x] (I) Obfuscation per the REA counter-skill — scoped to bve files only, see CHANGELOG v1.4.0.
- [x] Tests: unit 41/41, wizard 16/16, integration 9/9 — all green.
- [ ] Live verification BLOCKED: both Cloudflare accounts' API access returns 403/9109 "User was deactivated" (tokens themselves verify "active"; Workers still serve). The test-account install, Pages-install proof, wizard redeploy and host cleanup all need wolf to check the Cloudflare Trust & Safety abuse report (9f179e6d64553713, re bve.ilivbve.workers.dev) and reactivate/restore API access — see CHANGELOG v1.4.0 (H). v1.4.0 ships to GitHub; the live wizard still serves v1.3.0 until redeploy is possible.
- [ ] Iran field re-test of the fronted-first sub (wolf).

## Status — v1.3.0 (2026-11-20, Agent: Rick)
- [x] Wizard experience overhaul: deep-sea redesign (shared tokens with the panel), 3-step rail, live **terminal console** fed by the installer's real NDJSON log stream, BPB-style quick token link + micro-guide, version displayed (header + "installs bve v1.3.0"), plain-language errors, CSP added.
- [x] **Worker OR Pages install choice** (BPB checkup in CHANGELOG): Pages = Direct Upload of the panel as `_worker.js` (advanced mode, manifest `{}`), KV binding in the project's production deployment config, `bve.pages.dev` URL, patient probe for domain propagation. Worker installs also set the weekly auto-update cron; the installer records the deploy target into the KV config.
- [x] **In-panel updates** served from the wizard host (`/releases/latest.json` + bundle): strict upgrade-only compare, atomic re-upload (Worker `keep_bindings` PUT / Pages deployment), token stored ONLY in panel KV (deliberate difference from BPB, which embeds it in the script). **Auto-update** toggle (default OFF) via the weekly cron — Worker installs only (Pages has no cron).
- [x] **Telegram bot v1** (see Decisions note above).
- [x] **BPB options sweep**: adopted DoH upstream, ECH server name, Amnezia noise params, port toggles, uTLS fingerprint select; skipped list with reasons in CHANGELOG.
- [x] **Config count**: default 23, pattern 13/23/33/…/103 (cap measured — payload/usability, not CPU); strict priority-prefix fill across all formats.
- [x] **ADSL strengthening**: browser-side clean-IP speed test from the owner's own network + saved ranking driving fronted/rescue order; research + rejects in docs/RESEARCH-ADSL.md.
- [x] Full live checkup of both sites (findings in CHANGELOG); panel 404-header + CSP fixes in code; repo tidy (README around the wizard link, INSTALL updated, branches pruned).
- [x] Tests: unit+update+bot 39/39, wizard 11/11, integration 8/8 — all green.
- [x] Ship verified 2026-11-20 ~23:53 Tehran (Agent: Rick, continuation run): GitHub main = PR #4 merge (21e10cb), tag v1.3.0 on GitHub, local tag v1.3.0 created on 62ab4b9 (tree-identical, 35 blobs); live wizard serves v1.3.0 (17.8 KB page, terminal console #term/#termBody, `/releases/latest.json` = 1.3.0, `/releases/panel.b64` 200), `/api/verify` live-checked with a dummy token (clean JSON error; page maps it to plain language, raw message only in the log). Host account holds exactly `bve` + `bve-wizard`.
- [ ] Live-proof pending (needs wolf's test account): wizard Pages install with a real token, in-panel self-update E2E, test-account panel install + host-account cleanup, Iran field re-test.

## Status — v1.2.0 (2026-11-20, Agent: Rick)
- [x] Panel UI overhaul: dashboard stat cards + tabbed sections (Subscriptions / Clean IP / Warp / Settings), QR codes per subscription (dependency-free encoder in `src/qr.js`, jsQR-roundtrip-verified), 🪼 branding in panel/login/wizard/sub profile titles/remarks.
- [x] Subscription rebalance from the ADSL field diagnosis (SNI filtering kills domain-direct workers.dev): fronted-443 block leads all variants; DEFAULT_CLEAN_IPS expanded to 8 led by the field-proven pair; rescue is fronted-first.
- [x] Wizard rebuilt + redeployed on the host account (page verified 200 with new branding); the host account's existing `bve` panel deliberately untouched — it moves to wolf's separate test account (Rick's step), after which the host holds only the wizard.
- [x] Tests: unit 24/24, integration 8/8, wizard 8/8 — all green.
- [ ] Iran field test re-run on the rebalanced subscription (wolf).
- [ ] Telegram bot + usage monitor — moved to v1.3.

## Status — v1.1.0 / Rev.5 (2026-11-20, Agent: Rick)
- [x] Hosted wizard built (`wizard-hosted/`), tested (8/8 mocked-API), deployed: https://bve-wizard.ilibve.workers.dev/
- [x] Host account subdomain `ilibve` created; wizard + panel live on it.
- [x] Wolf's own panel installed on the host account via the connector helper (wizard's exact steps; the wizard-POST leg with a real visitor token is not live-proven — connector tokens are surrogates and cannot be placed in a POST body without exposure).
- [x] Panel verified live: 404 discipline, login flow, panel page, Plain/Enhanced subs, rescue sub.
- [ ] Iran field test (docs/FIELD-TEST.md) — wolf, post-install.
- [ ] Warp registration from the live panel (one click; mocked-tested only).
