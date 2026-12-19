# Development and release

Everything runs locally; the only network step is the optional `npx bla-agents` hardener
during `npm run build:wizard` (cached after first use), plus live probes in `verify:deploy`.

## Requirements

- Node.js 20+ recommended (the release zips themselves need only Node 18+).
- `npm install` for `esbuild` and `miniflare` dev dependencies.
- For hardening: `npx -y bla-agents@latest` (BLA 3.x). `.blarc` pins
  `intensity: "balanced"`, `minDefenseScore: 90`, `weaveDecoys: true`, `emitManifest: true`,
  `selfSeal: false`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run build` | esbuild minifies `src/index.js` → `dist/worker.js`. |
| `npm run build:wizard` | Rebuilds the panel if `src/` changed; re-runs BLA harden if the hardened artifact is missing/stale; embeds `dist/.bla-hardened/worker.js` as base64; bundles the wizard → `dist/wizard-deploy/wizard.js` (and `.shielded.js`); hardens the wizard. **Fails** rather than embedding a plain panel (`BLA_ALLOW_PLAIN_PANEL=1` escapes for dev only). |
| `npm test` | `node:test` unit + update + bot + routes + UI polish suites (104 checks). |
| `npm run test:integration` | Miniflare end-to-end (24 checks). |
| `npm run test:wizard` | Wizard suite with a mocked Cloudflare API (41 checks). |
| `npm run verify:final` | Final invariant gate (32 checks). |
| `npm run verify:legacy` | Legacy-config migration checks (5 checks). |
| `npm run verify:ui` | Shipped CSS/UI checks: ≥ 89 checks; WCAG AA contrast measured against the real token block. |
| `npm run verify:deploy` | Offline deploy gate (50 checks, `VERDICT: GO`); no network. |
| `npm run verify:routes` | Route-level checks (40 checks). |
| `npm run verify:wizard` | Wizard template/static checks (23 checks). |
| `npm run verify` | Runs all of the above in sequence; must end green before a release. |
| `npm run pack:release` | Writes the three release zips + `SHA256SUMS.txt` into `dist/release/` (validates BLA manifests first). |
| `npm run release:assets` | `build` → `build:wizard` → `pack:release` in one go. |
| `npm run dev` / `dev:local` | Local Miniflare helpers for manual UI checks. |

### Test map (what guards what)

| Area | Suite | Guards |
| --- | --- | --- |
| Config/secrets/sub engine | `tests/unit.test.mjs` | defaults, `validSubCount` 13/23/33/43, remark/ordering/scaling, rescue/warp toggles, config migration guards |
| Update channel | `tests/update.test.mjs` | manifest shape, SHA-256 verify, size cap, version compare, worker/pages apply paths |
| Telegram | `tests/bot.test.mjs` | first-message ownership, refusal list bounds, settings/rotate/link commands, no Warp key in chat |
| HTTP routes | `tests/routes.test.mjs` | capability-token 404s, method gates, 405s, redirects, headers |
| UI polish | `tests/ui-polish.test.mjs` | link vault, reveal flow, i18n surface, theme tokens, no protocol names in UI strings |
| End-to-end | `tests/integration.test.mjs` | Miniflare: login → panel → settings → sub → qr → logout; transports |
| Wizard | `tests/wizard.test.mjs` | install merge/idempotency, probe/self-heal, reset-password, pages target, hardening gate |
| Legacy | `scripts/verify-legacy.mjs` | pre-1.5.0 config behavior stays reachable (5 checks) |
| Deploy safety | `verify-deploy.mjs` | offline invariants of the shipped bundle/wizard (no plain embed, hashes, route names) |
| UI/CSS | `verify-ui.mjs` | token contrast (WCAG AA), no external assets, responsive rules |

## Release procedure

1. Bump the version in **all three places**: `package.json`, `src/config.js`
   (`export const VERSION`), and `scripts/verify-final.mjs` (expected version).
2. Run `npm run verify` — all suites must pass (currently **408 checks**).
3. `npm run release:assets` — builds, hardens (if needed), packs:
   - `dist/release/bve-panel-<version>.zip`
   - `dist/release/bve-wizard-<version>.zip`
   - `dist/release/bve-<version>-source.zip`
   - `dist/release/SHA256SUMS.txt`
4. Sanity-check the zips:
   ```bash
   # Windows (bsdtar; avoids the MSYS GNU tar that cannot read zip)
   C:/Windows/System32/tar.exe -tf dist/release/bve-panel-<version>.zip
   C:/Windows/System32/tar.exe -tf dist/release/bve-wizard-<version>.zip
   C:/Windows/System32/tar.exe -tf dist/release/bve-<version>-source.zip
   ```
   At minimum: unpack each zip, run `node install.mjs --help` from the panel and wizard
   packages, confirm the panel/wizard zips each list 4 entries, and verify
   `SHA256SUMS.txt` matches the three files (`sha256sum -c SHA256SUMS.txt` in `dist/release`, Git Bash).
5. Commit and tag:
   ```bash
   git add -A
   git commit -m "feat: v<version> — …"
   git tag v<version>
   git push origin main --tags
   ```
6. Create the GitHub Release and upload the three zips + `SHA256SUMS.txt` (the API rejects
   an existing tag on a second release; update it instead if re-uploading).
7. Deploy the panel/wizard to their real accounts only after the release assets exist, so
   in-panel **Check for updates** can see the new manifest.
8. Rebuild the owner's local backup zip (outside the repo) after the verify is green.

`.gitignore` keeps `dist/`, `node_modules/`, the generated `wizard-hosted/panel-bundle.js`
and BLA intermediates out of the repository. `.blarc` **is** committed.

## Hardening notes (BLA)

- BLA at `balanced` measured on this project: defense score **92**, raw panel bundle
  **822,365 B** (previous build) / wizard **459,540 B**, cold start ≈ 96 ms, RSS ≈ 55 MB,
  gzip ≈ 164 KB for the panel. `stealth`/`maximum`/`bankrupt` all reported the same score at
  3–13× the size; `bankrupt` would exceed the Workers isolate memory budget. Regenerate at a
  higher preset only if a real deployment confirms it boots inside the Free limits.
- BLA's generated `wizard-hosted/panel-bundle.js` triggers a `plaintext-secret` lint
  false-positive (it is a build artifact, gitignored). `bind-scope` lint remains by design.
- The hardened artifact and its `.bla-manifest.json` must stay in sync; `pack-release.mjs`
  refuses to pack otherwise.
- The panel bundle is minified and hardened; the **repo source** is the reviewable version.
  Never commit `dist/` or the embedded base64.

## Local live checks

- `scripts/verify-deploy.mjs` is fully offline (static checks of the built bundles and
  routing invariants). Use it in CI or before every deploy.
- Real installs are the only real test for Cloudflare behavior: KV propagation, Workers
  routes, Pages deployments, cron, Warp API reachability and Telegram webhooks all differ
  from Miniflare. After a deploy, open the panel login, reveal the vault, load
  `/sub/plain?t=…`, and watch for `1101` / KV lag on the first minute.
- When testing the wizard, use a **throwaway account** and never reuse the panel account:
  installs create resources in the visitor's account and the wizard account must stay
  panel-free.

## GitHub Pages

The public site is `docs/index.html` with `docs/.nojekyll`, self-contained (inline CSS/JS,
no CDN), coral/orange-red theme matching the panel and wizard. It is published from the
repository's `docs/` folder when GitHub Pages is enabled for the repo:
**Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/docs`**.
A private repository on the Free plan cannot publish Pages; either make the repo public or
use a paid plan if the Pages address is required.
