> **Historical (v1.4-era) notes.** For the current **v1.6.0** install flow use the hosted wizard,
> the self-setup zips, and [`SETUP.md`](SETUP.md). This file is kept for project history.

# bve — Install (via the hosted wizard)

Agent: Rick

bve installs into **one** Cloudflare account. No custom domain, no second
host, nothing extra — the panel lives on the account's `workers.dev`
subdomain.

## 1. Create a Cloudflare API token
Click the wizard's **Get a token — permissions pre-filled ↗** link. It
opens Cloudflare's token page with everything already filled in: the
permissions `workers_scripts:edit`, `workers_kv_storage:edit` and
`page:edit`; `accountId=*`; `zoneId=all`; name `bve-wizard`. Narrow
**Account Resources** to the one account you want bve on, **Continue
to summary → Create Token**, copy the token — Cloudflare shows it only
once — and paste it into the wizard.

Installing as **Pages** instead of a Worker? The `page:edit`
permission in the link already covers it — nothing extra to add.

## 2. Open the hosted wizard
Open the [hosted wizard](https://iv.ivbve.workers.dev/) (or deploy `bve-wizard-1.6.0.zip` yourself) and:

1. Paste your token → **Verify token** → pick your account.
2. Choose the install target: **Worker** (panel on `workers.dev`) or
   **Pages** (panel on `pages.dev`). Same panel either way; the one
   functional difference is that Pages has no cron triggers, so the
   panel's weekly auto-update is Worker-only (manual updates work on
   both).
3. Set an admin username and password (or leave the password empty to
   auto-generate one — it is shown **once**, save it).
4. **Install / Update bve** and watch the terminal: every step is a
   real installer step, streamed as it completes.

The wizard creates the `BVE_STORE` KV namespace in your account, seeds
the panel config (secure path, JWT secret, UUID, Trojan/SS passwords),
deploys the panel, checks that it answers, and prints your panel link:

```
https://bve.<your-subdomain>.workers.dev/<SECURE_PATH>/   (Worker)
https://bve.pages.dev/<SECURE_PATH>/                      (Pages)
```

Your token is used only inside that one install request to talk to
`api.cloudflare.com`, and it is saved **only in the panel's own KV
config (`BVE_STORE` → `config`) in your own account**, so the panel
can update itself later without asking for it again. It is never
stored by the wizard host, never logged, and never sent anywhere
else. The panel's Update card shows it masked (`••••` + last 4
characters), with paste-to-replace and a remove button.

If your account has no workers.dev subdomain yet, the wizard claims
one for you automatically (from candidates derived from your account
name) — no dashboard step needed. A fresh Pages domain can take a
few seconds to register — the wizard probes patiently; a 404 in the
first seconds is propagation, not failure.)

## 3. Re-running the wizard
Re-running on an installed account is the **update/repair** path: it
redeploys the panel code and keeps every setting and credential. If a
previous install never reached its success screen, its generated
password was lost — the wizard detects the unfinished install
(`installCompleted` is only set at the very end of a successful run),
regenerates the admin password, and shows the new one on the success
screen. The success screen also has a **Reset panel password** action
for update installs that lost the password.

## 4. Updating from inside the panel (v1.4.0)
Settings → **Updates** shows the running version and checks the wizard
host's release channel (`/releases/latest.json`). To enable **Update
now** (and the optional weekly **auto-update**, off by default), the
panel needs a Cloudflare API token — the one you used at install is
already saved there: the Update card shows it masked (`••••` + last 4),
with paste-to-replace and a remove button. The token lives only in the
panel's own KV config, never in the Worker code, and is used solely to
re-upload the panel's own script/project. Updates are strictly
upgrade-only, and a failed update leaves the running version
untouched.

## 5. Telegram bot (v1.4.0, optional)
Settings → **Telegram bot**: paste a @BotFather token and Connect.
The bot's webhook points at the panel itself; the first chat to send
`/start` becomes the owner and receives the subscription links.
Everyone else is politely refused.

> Quirk seen live on the Rev.5 host account (2026-11-20): a Worker's
> first upload can land in a state where every route throws error
> 1101. The wizard already self-heals this (it probes the panel and
> recreates the script once if needed). If a manual deploy ever hits
> it: delete the script in the dashboard and run the wizard again.

## Backup / restore
All panel state is one KV key: `BVE_STORE` → `config` (JSON). Back it up
from the Cloudflare dashboard (KV → BVE_STORE → view `config`) or via API.
Restore = write that JSON back under the same key. The Worker itself is
stateless and can always be redeployed by the wizard.

## Local development (no Cloudflare account)
```sh
npm install
npm test                 # unit tests
npm run test:integration # Miniflare integration tests (incl. WS proxy E2E)
npm run test:wizard      # hosted-wizard tests (mocked Cloudflare API)
npm run build:wizard     # rebuild the deployable wizard Worker
npm run dev              # Miniflare smoke run (admin / bve-dev-password)
```
