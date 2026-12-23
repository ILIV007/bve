# Setup guide

This guide covers every supported way to install **bve 1.5.9**, plus first-run use, updates,
Telegram and troubleshooting. For a one-page tour see the [README](../README.md).

> **Golden rule:** keep the **wizard** and every **panel** in **separate Cloudflare accounts**.
> A wizard account should never host a panel. Panels are per-person; the wizard only installs.
>
> **Use a secondary account, not your main one.** Create a separate free Cloudflare account
> for this project so a mistake, a leaked token or an abuse report can never reach the account
> that holds your domains and other services.
>
> **Brand-new account? Open Workers & Pages once before the wizard.** In the new account go to
> **Workers & Pages** in the Cloudflare dashboard and let it create/confirm your
> `*.workers.dev` subdomain (keep that tab open until the domain is created). A fresh account
> has no `workers.dev` subdomain yet, and the wizard needs one to publish the panel. If the
> subdomain is still missing, use **Dashboard → Workers & Pages → your subdomain → Change**,
> or let the installer try to claim one automatically.

---

## 0. Requirements

- A free Cloudflare account (Free plan is the target: 100k requests/day, 10 ms CPU/request,
  1 s startup, 1000 KV writes/day).
- A Cloudflare API token. **Hosted wizard** or **zips** both use the same permissions:
  - **Panel token:** `Account → Workers Scripts:Edit` + `Account → Workers KV Storage:Edit`
    (add `Account → Cloudflare Pages:Edit` only if you choose the Pages target).
  - **Wizard token:** `Account → Workers Scripts:Edit` only (KV is not used by the wizard).
  - Account Resources: **your own account only**.
- For the zip installers: **Node.js 18+** (no `npm install` needed).

### Create the token

1. Cloudflare dashboard → **My Profile → API Tokens → Create Token**.
2. Use **Create Custom Token**:
   - Name: anything (e.g. `bve-install`).
   - Permissions: **Account / Workers Scripts / Edit**, **Account / Workers KV Storage / Edit**.
   - Account Resources: **Include → your account**.
3. Continue → **Create Token** → copy the value once (Cloudflare shows it only once).

> The hosted wizard also offers a one-click **Create token** link that pre-fills these
> permissions with `accountId=*`; narrow the account and create.

---

## 1. Hosted wizard (easiest)

1. Open the wizard address you deployed (or the private address your host shared with you — it is not published in this repo).
2. Paste your API token. The account is detected automatically (pick it if the token sees
   several accounts).
3. Choose the target:
   - **Worker** (recommended): runs on `https://<opaque>.<sub>.workers.dev/...`, supports
     optional weekly auto-update via cron.
   - **Pages**: same panel on `pages.dev`; no cron trigger, so auto-update is manual.
4. Press **Install** and watch the real terminal steps:
   token check → `workers.dev` subdomain → KV namespace → config seed → Worker upload →
   Workers route/subdomain → login probe with retries.
5. Save what the success screen prints:
   - **Panel URL** (`https://<host>/<securePath>/`)
   - **Username** (default `admin`)
   - **Password** (shown once — generated randomly; 20 characters)
   - **Subscription links** (also reachable later inside the panel)
6. If you lose the credentials before saving them, use **Reset password** on the
   wizard success screen (same account + token) to set a fresh password.

The wizard never stores your token or the installed panel's secrets. A token is used only
for the API calls of that install request. The installed panel stores the token in its own
KV config for in-panel updates (you can remove it later in **Settings → Updates**).

### Pages target details

The wizard creates a Pages project under an opaque name and uploads a `_worker.js` with the
hardened panel; the panel is served at `https://<project>.pages.dev/<securePath>/`.
Pages has no cron triggers, so **Auto-update** is not available there; use **Check for updates**
/ **Apply update** manually (the update endpoint rewrites the Pages deployment).

---

## 2. Panel zip — self-setup without the wizard

Download **`bve-panel-1.5.9.zip`** from the [Releases](../../releases) page, unpack it, and run:

```bash
node install.mjs --token YOUR_CLOUDFLARE_API_TOKEN
```

Options:

| Flag | Meaning |
| --- | --- |
| `--token <t>` | Cloudflare API token (or env `CLOUDFLARE_API_TOKEN`) |
| `--account <id>` | Account id (or env `CLOUDFLARE_ACCOUNT_ID`); optional when the token sees one account |
| `--user <name>` | Admin username (default `admin`) |
| `--password <pw>` | 14+ character password (default: random, shown once) |
| `--update-base <url>` | Wizard release base (e.g. `https://your-wizard-host/rel-xxxxxxxx`) for in-panel updates |
| `--help` | Usage text |

What it does, using the **same installer core as the hosted wizard**:

1. Verifies the token and resolves the account.
2. Claims or reads the account's `workers.dev` subdomain.
3. Creates/uses an opaque KV namespace (`12 hex chars` from a hash of the account id).
4. Seeds the KV `config` with fresh random secrets (secure path, route tokens, sub token,
   protocol keys, JWT secret, salted SHA-256 admin password) from `config.template.json`.
5. Uploads the hardened `worker.js` with the KV binding and `workers.dev` route enabled.
6. Probes `/<securePath>/login` with retries; heals a `1101` by recreating the script once.
7. Prints the panel URL, username, one-time password, secure path, sub-link bases and
   version.

**Re-run to update:** run the same command (with the current release zip). Existing settings,
keys and credentials are kept; code and deploy metadata are refreshed. Add `--password` to
rotate the password; add `--update-base` to change the update base.

Store credentials privately; the returned password is shown only once.

---

## 3. Wizard zip — self-host the wizard

Download **`bve-wizard-1.5.9.zip`**, unpack it in a **wizard-only account**, and run:

```bash
node install.mjs --token YOUR_CLOUDFLARE_TOKEN --name wizard
```

- `--name` is the Worker script name and the first label of the URL:
  `https://<name>.<your-subdomain>.workers.dev/` (default `wizard`; e.g. `iv` gives a short URL).
- `--release-path rel-xxxxxxxx` sets the manifest path segment. On re-runs the existing
  `RELEASE_PATH` binding is kept automatically, so manifest links already handed out stay valid.
- Re-run the installer any time to update the wizard code.

The zip contains `wizard.js` (the hardened wizard + embedded hardened panel bundle),
`install.mjs`, `deploy-metadata.json` and a README. The wizard needs only the `RELEASE_PATH`
text binding and no KV namespace or cron trigger.

Visitors open the wizard URL, paste **their own** token, and get a freshly installed panel
in **their own** account. You can share the wizard URL publicly; the wizard code is hardened
and the page carries `noindex`.

---

## 4. First run in the panel

1. Open the **Panel URL** from the success screen and log in.
2. **Subscriptions** opens on the **link vault**: the actual links are hidden until you press
   **Reveal**. Copy the main subscription link or the Xray / sing-box / Clash formats, or show
   a QR code. Rescue (🛟) and Silent variants live in the same revealed region.
3. **Clean IP:** press **Scan** to test clean IPs from **your own browser/network**, then
   **Speed test** to rank them. Saved rankings lead the subscription ordering for your clients.
4. **Settings:**
   - **Config count** — `13`, `23` (default), `33`, `43`. The number of Rescue/Warp entries
     scales with it (23 → 1 each, 33 → 2, 43 → 3).
   - **Rescue in subscriptions** (on by default) and **Warp auto-provision** (on by default).
   - **Ports / TLS ports** — choose a subset of the ladder, or leave defaults. Plain ports are
     **off** by default.
   - **DoH upstream**, **ECH server name**, **TLS fingerprint** (`chrome` default).
   - **Proxy IP / NAT64** rescue dialing, **egress port allow-list**, **session size cap**.
   - **Language** — 9 languages; English default.
5. **Warp:** pressing **Warp** registers a WireGuard profile (or use **Warp Pro** with custom
   noise). The panel serves the `.conf` only to the logged-in owner; **the private key never
   goes through Telegram**. Auto-provision runs non-blockingly on the first panel view; if
   Cloudflare's client API is unreachable the panel reports the failure and Rescue still works.
6. **Telegram bot:** paste a BotFather token and press **Connect**. The first person who
   messages the bot becomes the owner (no pairing code). Manage languages, links, Warp
   delivery (`.conf` served from the authenticated panel only) and status commands from chat.
7. **Updates:** the hosted wizard sets the update base automatically; for a zip install pass
   `--update-base https://<wizard-host>/<releasePath>` to `install.mjs`. Paste a Cloudflare
   token (Workers Scripts:Edit) in **Settings → Updates** so the panel can self-upload. **Check** compares the
   manifest version and SHA-256; **Apply** downloads and verifies the hardened bundle before
   self-uploading. **Auto-update** (Worker only) turns on the weekly cron; turning it off removes
   the schedule.

---

## 5. Updating

| Route | How |
| --- | --- |
| **Hosted wizard** | Re-open the wizard; the success screen or install form re-runs against the same account. Or re-run the installer from the current zip. |
| **Panel zip** | Run `node install.mjs --token …` from the new release zip (settings kept). |
| **In-panel** | Settings → Updates → **Check** → **Apply** (verifies `bundleSha256`, max 16 MiB inflated). |
| **Auto-update** | Worker installs only; weekly cron when the toggle is on. No cron on Pages. |
| **Wizard zip** | Run `node install.mjs --token … --name <existing name>` from the new zip. |

To change the update base later, re-run the panel installer with `--update-base <url>`;
Settings → Updates only manages the upload token and the auto-update toggle.

---

## 6. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| `token … is not valid` / no accounts listed | Token missing scopes or wrong account resource. Recreate with Workers Scripts:Edit (+ KV:Edit for panels). |
| Plain `workers.dev` subdomain missing | Cloudflare sometimes requires you to claim it once: Dashboard → Workers & Pages → your subdomain → Change. The installer tries to claim one automatically. |
| Install ends with `Cloudflare API …: … already exists` (409) | A resource with that name collides; for custom domains or names choose another; re-running the same account is safe (idempotent) unless another install races it. |
| Panel URL shows `error 1101` right after install | Fresh KV propagation can take up to ~60 s; the installer retries and recreates the Worker once. Refresh the panel URL. |
| Login says invalid credentials | Use the one-time password from the installer output. Lost it? Wizard success screen → **Reset password**; zip users: re-run installer with `--password` (this rotates the password for an existing install). |
| Update check says not configured | No `updateBase` in config. Install/update with `--update-base https://<wizard-host>/<releasePath>`, or use the hosted wizard (sets it automatically). |
| Warp registration fails | `api.cloudflareclient.com` not reachable from the Worker at that moment. Retry later; Rescue stays available. |
| Telegram bot does not answer | Check the BotFather token was pasted correctly; **Connect** sets the webhook to `https://<panel-host>/<securePath>/bot` with a secret token. Test with `/start` from a private chat. A second person messaging is refused. |
| Auto-update toggle does not stick | Auto-update needs both a saved Cloudflare token (`updateToken`) and deploy metadata; Pages target never gets cron. |
| Forgot the panel URL path | It is the random secure path printed at install. The installer re-run prints it again (from stored config). |

More at the [project site](index.html), [configuration reference](CONFIGURATION.md),
[architecture](ARCHITECTURE.md), [development](DEVELOPMENT.md), and the historical
[`INSTALL.md`](INSTALL.md) (v1.4-era wizard notes).
