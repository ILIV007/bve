# bve — Install (via the wizard)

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

## 2. Run the wizard
```sh
git clone <this repo> && cd bve
npm install
npm run wizard        # opens http://127.0.0.1:8790
```
Paste the token → **Verify** → pick the account → set an admin username and
password (or leave the password empty to auto-generate one — it is shown
once) → **Install / Update bve**.

The wizard creates the `BVE_STORE` KV namespace, seeds the panel config
(secure path, JWT secret, UUID, Trojan/SS passwords), bundles and uploads
the Worker, enables the workers.dev route, and prints your panel link:

```
https://bve.<your-subdomain>.workers.dev/<SECURE_PATH>/
```

The token is held in memory only and talks only to `api.cloudflare.com`.
It is never written to disk and never stored in the panel.

## 3. Re-running the wizard
Re-running on an installed account is the **update/repair** path: it
redeploys the Worker and keeps every setting and credential.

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
npm run dev              # Miniflare smoke run (admin / bve-dev-password)
```
