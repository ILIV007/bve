# bve — ADSL strengthening research (v1.3.0)

Agent: Rick · 2026-11-20

Question (wolf): how do we make the configs **stronger**, focus
**ADSL**? Sources: wolf's field test #1 (2026-11-20, the ground
truth), the reference clones in `~/workspace/repos/external-check/`
(BPB-Worker-Panel, edgetunnel, network-checker, v2ray-config-modifier,
patterniha-*), and the v1.2.0 rebalance that already shipped.

## What the field evidence says

On Iranian ADSL, **every** domain-direct `workers.dev` config failed
while clean-IP-fronted WS+TLS :443 configs connected (2/2). Working
diagnosis: SNI-based filtering of the `workers.dev` hostname on ADSL
access networks; mobile (Hamrah Aval) was far more permissive. So for
ADSL the strength order is: (1) fronted :443 with a *good* clean IP,
(2) SNI-hiding tricks (fragment/ECH), (3) everything else.

## Adopted in v1.3.0

1. **Browser-side clean-IP speed test + personal ranking** (the
   standout). Server-side latency checks measure the wrong network —
   the only vantage point that predicts ADSL success is the user's
   own line. network-checker's IP scanners follow the same principle
   (measure from the device). Implementation: the panel's Clean IP
   tab times TLS handshakes to each saved candidate IP from the
   visitor's browser (`fetch` to `https://<ip>/cdn-cgi/trace`,
   `no-cors`; the handshake completes or fails at the transport
   layer, so elapsed time tracks RTT + reachability), takes the best
   of 2 tries per IP, saves the ranking into the panel KV, and
   subscription generation then orders the fronted block — and the
   rescue pick — by the owner's measured ranking. The panel page's
   CSP `connect-src` is extended with exactly those candidate IPs
   and nothing else.
2. **Default subscription count 23** (setting: 13/23/33/…/103).
   With the v1.2 priority order, the first 23 slots are the fronted
   block plus the head of the TLS ladder — i.e. the default sub an
   ADSL user imports is now concentrated on the strongest classes
   instead of diluted across the whole pool. Fill is a strict prefix
   of the priority order; nothing is padded.
3. **uTLS fingerprint setting** (BPB sweep): fingerprint choice can
   matter against DPI fingerprinting; default `chrome` (unchanged
   output), Enhanced keeps its plan-locked `fp=unsafe`.

## Already in place (v1.2.0, confirmed by this pass)

- Fronted-443-first ordering; rescue = fronted VLESS :443.
- Enhanced variant: double-fragment finalmask (SNI fragmentation)
  + `fp=unsafe` — the anti-DPI shape for filtered ADSL.
- ECH variant: hides SNI inside ClientHello (with the caveat that
  ECH config discovery itself can be filtered; it stays opt-in).

## Researched and rejected (with reasons)

- **WS early-data (`?ed=…`)**: saves one RTT, but the payload rides
  in the `Sec-WebSocket-Protocol` header and the panel's WS session
  handler would have to decode and prepend it. Real protocol work
  with breakage risk; deferred to a later version with E2E tests —
  not cargo-culted in.
- **Mux in generated Xray JSON**: BPB doesn't enable it by default
  either; mux commonly *hurts* single-flow throughput and several
  cores handle it inconsistently. Rejected.
- **ALPN changes**: WS needs `http/1.1`; advertising `h2` on WS links
  causes fallback weirdness in clients. No change.
- **Growing the curated clean-IP pool**: more fronted IPs would push
  the ladder out of the default 23 and dilute it; per-user ranking
  of the existing pool is the better lever. Rejected.
- **TCP Fast Open / client knobs**: not expressible portably in
  subscription links; clients own these. Rejected.
- **Server-side (GitHub/Worker) Iran latency checks**: wrong
  vantage point (see MeridianFeed's Gate-IR lessons) — the browser
  test replaces them for a personal panel.

## Cap note for the config count

Measured locally: 162 configs in all four formats generate in
~36 ms total (Xray JSON ~66 KB). The 103 cap is therefore a
payload/usability cap (sub body ≈ 40 KB at 103; beyond it the added
configs are the weakest classes anyway), not a CPU cap.
