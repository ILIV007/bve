# 🤿 bve

**bve** is a private, single-user panel that runs on Cloudflare Workers. It gives you one clean dashboard for your subscription links, ready-to-use client configs, clean-IP results, Warp & Rescue access and an optional Telegram bot — all inside your own Cloudflare account.

![bve panel — subscription links hidden until revealed](docs/screenshots/panel-dashboard.png)

**Start here:** [🚀 Open the wizard](https://iv.ivbve.workers.dev/) · [🌐 Website & guides](https://iliv007.github.io/bve/) · [📦 Releases](https://github.com/ILIV007/bve/releases) · [📣 Telegram](https://t.me/ILIVIR3)

**Current version: 1.6.0**

---

## What is bve?

bve is a small personal panel for managing your own connection links. You install it once into your Cloudflare account, open the private dashboard on any device, and everything stays yours: your links, your keys, your settings.

- **Private dashboard** — sign in with one password behind your own secure path; 9 languages, light and dark themes, mobile-friendly.
- **Hidden links** — subscription links stay covered until you press **Reveal links**, so they are not sitting in plain sight when you open the panel in public.
- **Ready client configs** — Plain, Enhanced and ECH variants for Xray, sing-box and Clash/Mihomo, with 13, 23, 33 or 43 entries (23 by default).
- **Rescue & Warp** — a compatible recovery entry, one-click Warp / Warp Pro, and private keys that never leave your panel.
- **Clean-IP tools** — scan from your own connection, let bve rank the results and put the fastest addresses first.
- **Telegram bot (optional)** — receive links and manage your panel from Telegram. The first private chat that messages the bot becomes its owner; every link it sends is spoiler-wrapped.
- **In-panel updates** — check and apply new versions from Settings → Update, or enable weekly auto-update on Worker installs.
- **Free-plan friendly** — one Worker, one storage namespace, no build step and no scheduled work unless you turn auto-update on.

---

## Quick start

1. **Open the [wizard](https://iv.ivbve.workers.dev/).**
2. **Create a Cloudflare API token** with `Workers Scripts · Edit` and `Workers KV Storage · Edit` (add `Pages · Edit` only if you choose Pages). Limit it to one account.
3. **Paste the token, choose Worker or Pages, set your password, and press Install.**
4. **Save the panel link and one-time password** the wizard gives you. Sign in and reveal your links.

> **Before you install:** use a **separate, secondary Cloudflare account** for this project — never the account that holds your domains or email. Keep the wizard and every panel in different accounts.
>
> A **brand-new account** needs its `*.workers.dev` subdomain first: open **Workers & Pages** once in the dashboard and let it create one before running the installer.

### Other install options

| Method | Requirements | How |
| --- | --- | --- |
| **Hosted wizard** (easiest) | Browser + token | [Open the wizard](https://iv.ivbve.workers.dev/) |
| **Panel zip** | Node.js 18+ + token | Download `bve-panel-1.6.0.zip` from [Releases](https://github.com/ILIV007/bve/releases), unpack, run `node install.mjs --token <token>` |
| **Your own wizard** | Node.js 18+ + token | Download `bve-wizard-1.6.0.zip`, unpack, run `node install.mjs --token <token> --name <name>` |
| **Manual upload** | Browser | See the [setup guide](https://iliv007.github.io/bve/setup.html) |

Re-running an installer updates the panel in place and keeps your settings, links and password.

---

## Updating

Open **Settings → Update**, press **Check for updates**, then **Apply update**. You can also run the installer again with the same account and token. Auto-update is optional and available on Worker installs.

---

## Good to know

- **Cloudflare Terms of Service:** §2.2.1(j) restricts using Cloudflare services as a VPN or proxy service without permission. An account can be limited or deactivated (`error code: 1101`) at any time. Keep the panel on a secondary account you can afford to lose, don't publish your panel address or links, and keep a backup of anything important.
- **Warp** needs `api.cloudflareclient.com` to be reachable from your Worker; **Rescue** works without it.
- This is a **private personal panel**, not an anonymity service. It hides your panel from casual viewing; it cannot make your account or traffic invisible to Cloudflare.
- See [`SECURITY-POSTURE.md`](SECURITY-POSTURE.md) for the honest security and risk breakdown.

---

## Documentation

- [Website & guides](https://iliv007.github.io/bve/)
- [Setup guide](docs/SETUP.md) · [Configuration](docs/CONFIGURATION.md) · [FAQ](https://iliv007.github.io/bve/faq.html)
- [Changelog](CHANGELOG.md) · [Releases](https://github.com/ILIV007/bve/releases)
- [Privacy & terms](https://iliv007.github.io/bve/policy.html)

---

## Credits & thanks

Thanks to [BPB-Worker-Panel](https://github.com/bia-pain-bache/BPB-Worker-Panel), [edgetunnel](https://github.com/cmliu/edgetunnel), [yonggekkk](https://github.com/yonggekkk), and the open-source client projects behind the config formats.

## License

[MIT](LICENSE)
