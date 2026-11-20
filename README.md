# bve

**bve** is a personal, single-user Cloudflare Worker panel — a clean-room
build inspired by the best of BPB-Worker-Panel and edgetunnel (design
references only; no code copied). It runs entirely inside **one**
Cloudflare account on its `workers.dev` subdomain: no custom domain, no
second host, nothing extra.

> Agent: Rick — see `CHANGELOG.md` for the full build record and
> `PLAN.md` for the locked Plan Rev.4 + Rev.5 amendment.

## What it does
- **Hosted wizard install (BPB-style, Plan Rev.5):** open
  [bve-wizard.ilibve.workers.dev](https://bve-wizard.ilibve.workers.dev/),
  paste your own Cloudflare API token, and the wizard creates the KV
  store, seeds secrets, deploys the Worker into your account and hands
  you the panel link. The token is used only inside that request
  against `api.cloudflare.com` and is never stored or logged.
- **Panel** under a compulsory random secure path, JWT (HS256) session
  cookie, rate-limited login. English UI with a Persian (RTL) toggle.
- **Protocols:** VLESS, Trojan, Shadowsocks-AEAD (aes-128/256-gcm) over
  WebSocket, XHTTP and gRPC transports. HTTPS port ladder
  443/8443/2053/2083/2087/2096.
- **Subscriptions generated 100% locally** (never a hosted converter) for
  share links, Xray, sing-box and Clash/Mihomo — in three variants:
  **Plain** (default), **Enhanced** (double-fragment finalmask with plural
  `lengths`/`delays` + `fp=unsafe`) and **ECH** (`cloudflare-ech.com`).
- **Rescue subscription:** 1–2 maximally-compatible 443 configs on a
  stable path (GuestHole pattern).
- **Clean IPs:** ADD.txt-style list (`IP:port#remark` per line), edited in
  the panel; configs are multiplied across the list with only the address
  swapped — SNI/Host/path untouched.
- **Warp / Warp Pro:** one-click Warp registration from the panel,
  WireGuard `.conf` plus an Amnezia variant (Jc=5, Jmin=50, Jmax=100).
- **Private DoH** route and **ProxyIP + NAT64** rescue dialling when a
  direct connection fails.

## Quick start
See [docs/INSTALL.md](docs/INSTALL.md). TL;DR: open
**https://bve-wizard.ilibve.workers.dev/**, paste a Cloudflare API
token for the one account you want bve on, click Install.

## Development
```sh
npm test                  # unit tests
npm run test:integration  # Miniflare integration tests
npm run test:wizard       # hosted-wizard tests (mocked CF API)
npm run build             # bundle dist/worker.js
npm run build:wizard      # bundle the hosted wizard Worker
```

## Scope notes (honest list)
- XHTTP support covers stream-one / stream-up (single-request streaming);
  split-mode separate download channels are not implemented.
- Shadowsocks supports the AES-GCM methods (WebCrypto has no
  ChaCha20-Poly1305); the panel offers aes-128-gcm / aes-256-gcm.
- Stealth-style obfuscated WireGuard is recorded as a **v2 candidate**
  (Plan Rev.4), not in v1.
- The Telegram bot + usage monitor are **v1.3** (Rev.5 took v1.1.0;
  v1.2.0 is the panel UI overhaul + subscription rebalance).
- Live since v1.1.0: the hosted wizard and a first panel are deployed
  and verified on the host account — see `CHANGELOG.md`. The Iran field
  test ([docs/FIELD-TEST.md](docs/FIELD-TEST.md)) remains the owner's
  post-install step.

## Licence
Personal project of the owner. Reference projects keep their own licences
(BPB: GPL-3.0, edgetunnel: GPL-2.0); bve is a clean-room implementation and
contains no code from them.
