# bve — self-setup wizard package

This zip deploys the **hardened wizard Worker** to your own Cloudflare account. The wizard
hosts an install page; visitors paste their own Cloudflare API token and the wizard installs
a hardened bve panel into the visitor's account. The token goes only to `api.cloudflare.com`.

Contents:

| File | Purpose |
| --- | --- |
| `install.mjs` | Standalone installer (Node.js 18+; no npm dependencies). |
| `wizard.js` | Hardened wizard Worker bundle (BLA `balanced`). |
| `deploy-metadata.json` | Version and build info. |

## Setup

1. Create a Cloudflare API token with **Account → Workers Scripts → Edit** for your own account.
2. Run:

   ```bash
   node install.mjs --token YOUR_CLOUDFLARE_API_TOKEN --name wizard
   ```

   - `--name` sets the first label of the URL: `https://wizard.<your-subdomain>.workers.dev/`
     (default `wizard`; use `iv` for a short link, or any lowercase name).
   - `--account <ACCOUNT_ID>` if the token sees more than one account.
   - `--release-path rel-xxxxxxxx` to pin the manifest path segment. On re-runs the existing
     `RELEASE_PATH` is kept automatically, so update links already handed out keep working.

3. Open the printed **Wizard URL**. The page contains:
   - a one-click link to create the exact Cloudflare API token,
   - the token/account form and an Install button that provisions the panel end to end,
   - the generated panel URL, credentials, and release manifest URL.

## Account separation (important)

Keep the wizard in an account with **no panel**. Visitors who install a panel get a **new**
account/subdomain of their own; the wizard stores nothing about visitor installs. The wizard
refuses to ship a plain panel: its embedded panel is the hardened bundle.

## What is embedded

`wizard.js` embeds the same hardened panel bundle as the panel release (`bve-panel-<version>.zip`),
plus the installer/hardening/probe logic. Each install creates opaque resource names in the
visitor's account (no "bve" marker in the dashboard), seeds a fresh config with random
securePath / route salts / sub token / admin password, uploads the Worker, enables the route,
probes login with retries, recreates on `1101`, and prints the credentials once.

## Notes

- The wizard never stores visitor tokens; it only uses them for the install request.
- No cron triggers are created.
- Re-running `install.mjs` updates the wizard code in place and keeps the release path.
- The wizard is a Cloudflare Worker using the Free plan resource envelope: no Durable Objects,
  no external bindings beyond the text `RELEASE_PATH` variable.
