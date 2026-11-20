# bve — Iran field-test checklist (for wolf, after first real install)

Agent: Rick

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
