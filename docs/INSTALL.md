# bve — Install (via the hosted wizard)

Agent: Rick

bve installs into **one** Cloudflare account. No custom domain, no second
host, nothing extra — the panel lives on the account's `workers.dev`
subdomain.

## 1. Create a Cloudflare API token
In the Cloudflare dashboard: **My Profile → API Tokens → Create Token →
Create Custom Token**, with:

- Account · **Workers Scripts: Edit**
- Account · **Workers KV Storage: Edit**
- Account · **Account Settings: Read**
- User · **User Details: Read**

Scope it to the single account you want bve on.

## 2. Open the hosted wizard
Go to **https://bve-wizard.ilibve.workers.dev/** and:

1. Paste your token → **Verify token** → pick your account.
2. Set an admin username and password (or leave the password empty to
   auto-generate one — it is shown **once**, save it).
3. **Install / Update bve**.

The wizard creates the `BVE_STORE` KV namespace in your account, seeds
the panel config (secure path, JWT secret, UUID, Trojan/SS passwords),
uploads the panel Worker, enables the workers.dev route, checks that
the panel answers, and prints your panel link:

```
https://bve.<your-subdomain>.workers.dev/<SECURE_PATH>/
```

Your token is used only inside that one request to talk to
`api.cloudflare.com`. It is never stored, never logged, and never sent
anywhere else. (If your account has no workers.dev subdomain yet, open
**Workers & Pages** once in the Cloudflare dashboard first so
Cloudflare creates it.)

## 3. Re-running the wizard
Re-running on an installed account is the **update/repair** path: it
redeploys the Worker and keeps every setting and credential.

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
