# bve — Install (via the hosted wizard)

Agent: Rick

bve installs into **one** Cloudflare account. No custom domain, no second
host, nothing extra — the panel lives on the account's `workers.dev`
subdomain.

## 1. Create a Cloudflare API token
Fastest path: the wizard's **⚡ Create a token** button opens
<https://dash.cloudflare.com/profile/api-tokens>. Pick the
**Edit Cloudflare Workers** template — it already carries Workers
Scripts: Edit, Workers KV Storage: Edit, Account Settings: Read and
User Details: Read. Scope it to the single account you want bve on.

Installing as **Pages** instead of a Worker? Add one more permission
to the token: Account · **Cloudflare Pages: Edit**.

## 2. Open the hosted wizard
Go to **https://bve-wizard.ilibve.workers.dev/** and:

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

Your token is used only inside that one request to talk to
`api.cloudflare.com`. It is never stored, never logged, and never sent
anywhere else. (If your account has no workers.dev subdomain yet, open
**Workers & Pages** once in the Cloudflare dashboard first so
Cloudflare creates it. A fresh Pages domain can take a few seconds to
register — the wizard probes patiently; a 404 in the first seconds is
propagation, not failure.)

## 3. Re-running the wizard
Re-running on an installed account is the **update/repair** path: it
redeploys the panel code and keeps every setting and credential.

## 4. Updating from inside the panel (v1.3.0)
Settings → **Updates** shows the running version and checks the wizard
host's release channel (`/releases/latest.json`). To enable **Update
now** (and the optional weekly **auto-update**, off by default), paste
a Cloudflare API token into the Update card once — it is stored only
in the panel's own KV config, never in the Worker code, and is used
solely to re-upload the panel's own script/project. Updates are
strictly upgrade-only, and a failed update leaves the running version
untouched.

## 5. Telegram bot (v1.3.0, optional)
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
