# bve — Iran field-test checklist (for wolf, after first real install)

Agent: Rick

Version: v1.4.0 — items 1–8 are the pre-v1.3 core checklist; items 9–15
cover the v1.4.0 additions (Raw subscription, Clients tab, speed test,
config-count selector, in-panel updates, Telegram bot, 9 languages).

Run on both **mobile data** and **ADSL**, after installing via the wizard.

1. Panel opens at the wizard-printed link; login works; session persists.
2. Import the **Plain** subscription into v2rayNG / Streisand / Hiddify:
   - VLESS WS 443 connects; a web page loads through it.
   - Trojan WS 443 connects.
   - One Clean-IP config connects (address is a CF IP, SNI is the panel host).
3. Import the **Enhanced** variant: connection works on an ISP where Plain
   fails (fragment). Note which ISP.
4. Import the **ECH** variant in a client with ECH support (Hiddify /
   Streisand): connects; note result.
5. Open the **rescue** subscription in a second client: connects on 443.
6. Generate Warp in the panel; import the .conf in WireGuard/Amnezia:
   connects; check IP shows a Cloudflare egress.
7. DoH: point the client DNS at `https://<panel-host>/<SECURE_PATH>/dns-query`
   — name resolution works.
8. Record per-item pass/fail + ISP + client + version in the project
   CHANGELOG field-test section.

## v1.4.0 additions

9. **Raw subscription:** the RAW card link imports into v2rayNG /
   Streisand / Hiddify in one paste and serves the current settings
   (change a setting in the panel, re-import — the link is unchanged
   and the content follows).
10. **Clients tab:** every recommended app opens its official GitHub
    repo or App Store listing (Streisand, FoXray, Shadowrocket are App
    Store; SFM opens the sing-box-for-apple Releases page). Note any
    dead or wrong link.
11. **Speed test:** Run speed test on the Clean IP tab from your own
    network — the ranking saves ("Your saved ranking (date):" shows),
    and subscriptions then lead with your fastest IPs. Clear my
    ranking removes it.
12. **Config-count selector:** Settings → Configs per subscription —
    try 13 and 103: the subscription serves exactly that many configs
    (or fewer if fewer exist), strongest first, never padded.
13. **In-panel updates:** Settings → Updates shows the running
    version; Check for updates reaches the wizard host's release
    channel, and the saved install token is shown masked with
    replace/remove (no re-paste needed).
14. **Telegram bot:** connect a @BotFather bot in Settings; the first
    /start binds you as owner and the bot delivers the subscription
    links; a stranger's /start is politely refused and gets at most
    one reply per chat.
15. **9 languages:** switch the panel language (en, fa, ar, ru, zh,
    es, tr, de, fr) — fa/ar render RTL; the login page has its own
    ?lang= switcher before sign-in. Note any untranslated string.
