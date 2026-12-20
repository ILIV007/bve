# bve — self-setup panel package

This zip installs the bve panel into **your own Cloudflare account** without the hosted wizard:
one hardened Worker script, one KV namespace, opaque resource names derived from the account id.

Contents:

| File | Purpose |
| --- | --- |
| `install.mjs` | Standalone installer (Node.js 18+; built-in `fetch`, no npm dependencies). |
| `worker.js` | Hardened panel Worker bundle (minified, BLA-hardened). |
| `config.template.json` | Default panel configuration with unique placeholders for generated secrets. |

## Setup

1. Create a Cloudflare API token at **My Profile → API Tokens → Create Token → Custom token** with:
   - **Account → Workers Scripts → Edit**
   - **Account → Workers KV Storage → Edit**
   - Account Resources: **your own account only**.
2. Run the installer:

   ```bash
   node install.mjs --token YOUR_CLOUDFLARE_API_TOKEN
   ```

   Add `--account <ACCOUNT_ID>` if the token can see more than one account.
   Optional flags: `--user <name>`, `--password <14+ chars>` (default: random, printed once),
   `--update-base https://your-wizard-host/rel-xxxxxxxx` (enables **Updates** inside the panel).

3. Save the **Panel URL**, **Username**, **Password** printed at the end.
   The password is shown once; the stored config keeps only a salted SHA-256 hash.

Re-running the installer **updates the code in place**: all settings, keys and credentials are
kept, unless you pass `--password` to rotate the admin password.

## What gets created in your account

- A Worker script whose name is **opaque** (12 hex chars; no "bve" in the name).
- A KV namespace with the same opaque title, bound to the Worker.
- A `workers.dev` route `https://<opaque>.<your-subdomain>.workers.dev/<securePath>/`.

No cron trigger is created while Auto-update is off (the default). If you turn Auto-update on,
the panel installs a weekly cron schedule only when it has a valid update base.

## What the panel does

- Subscription links for all supported protocols and transports (WebSocket/HTTP Upgrade, XHTTP,
  gRPC, and the AEAD fallback) served from your own Worker; Cloudflare sees only TLS to your
  `workers.dev` hostname.
- Clean-IP scanner for Iran route selection, Rescue transport, Warp-over-WireGuard auto-provisioning
  (no private key ever sent to Telegram), link vault, QR, 9 UI languages.
- Default subscription count is **23** configs (allowed values: 13, 23, 33, 43).
- Web panel protected by password + signed HttpOnly cookie, separate secure path and sub token.
- Optional Telegram bot (@BotFather token) — the first person to message the bot becomes owner;
  the bot never receives the Warp private key, only subscription links.

## Security notes

- `worker.js` is a **hardened** bundle produced with BLA at the `balanced` intensity
  (`bla-agents harden ... --intensity balanced`). Plain source is not shipped in this zip;
  the source lives in the repository.
- The token you pass is used only against `api.cloudflare.com` and stored in your own KV config
  so the panel can self-update; nothing is sent anywhere else by this installer.
- Credentials and tokens are generated locally with `crypto.randomBytes`; the password hashing
  mirrors the panel (`sha256:` + salted SHA-256, 16-byte salt).
- Keep this panel account separate from the account hosting the wizard, and never reuse the
  wizard account for a panel.

## Manual / no-Node path

The installer has a `--manual` mode that makes no API calls at all: it prints the config JSON and the exact dashboard steps (KV namespace → `config` key → Worker → `worker.js` → `BVE_STORE` binding).

You can also deploy with Wrangler: create a KV namespace, bind it under any binding name,
replace the `BVE_STORE` literal in `worker.js` with that binding name, put it in a Wrangler
project as a module (`main = "worker.js"`), deploy, then open the panel once to complete seeding.
The installer automates that flow and is recommended.

## Updating

- Offline: run `node install.mjs` again with a fresh token.
- Online: set an **Update base** in the panel settings and click **Check for updates** /
  turn on Auto-update (panel also verifies the bundle SHA-256 before installing).
