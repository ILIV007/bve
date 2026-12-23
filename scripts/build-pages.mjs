// Generates the multi-page GitHub Pages site from one shared shell.
// Run: node scripts/build-pages.mjs   (outputs docs/{setup,config,faq,docs}.html)
import { writeFileSync } from 'node:fs';

const V = '1.5.9';
const RELEASES = 'https://github.com/ILIV007/bve/releases';
const REPO = 'https://github.com/ILIV007/bve';

const HEAD = (title, desc) => `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#0b0b0d">
<title>${title} · bve v${V}</title>
<meta name="description" content="${desc}">
<meta property="og:title" content="${title} — bve">
<meta property="og:description" content="${desc}">
<meta property="og:type" content="website">
<link rel="icon" type="image/svg+xml" href="favicon.svg?v=3">
<link rel="shortcut icon" href="favicon.svg?v=3">
<link rel="apple-touch-icon" href="favicon.svg?v=3">
<link rel="stylesheet" href="assets/site.css">
<script>
(function(){var r=document.documentElement;var t=null;try{t=localStorage.getItem('bve-theme')}catch(e){}if(t!=='light'&&t!=='dark')t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';r.dataset.theme=t;r.style.colorScheme=t;})();
</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
`;

const NAV = (active) => `
<header class="top"><div class="top-in">
<a class="brand" href="index.html"><span aria-hidden="true">🤿</span>bve <span class="tag-v">v${V}</span></a>
<nav class="nav" aria-label="Pages">
<a${active === 'index' ? ' class="on" aria-current="page"' : ''} href="index.html">Overview</a>
<a${active === 'setup' ? ' class="on" aria-current="page"' : ''} href="setup.html">Setup</a>
<a${active === 'config' ? ' class="on" aria-current="page"' : ''} href="config.html">Config</a>
<a${active === 'faq' ? ' class="on" aria-current="page"' : ''} href="faq.html">FAQ</a>
<a${active === 'docs' ? ' class="on" aria-current="page"' : ''} href="docs.html">Docs</a>
<a${active === 'policy' ? ' class="on" aria-current="page"' : ''} href="policy.html">Policy</a>
<button type="button" class="icon-btn" id="themeBtn" aria-label="Switch colour theme" title="Switch theme">
<span class="i-moon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 13.2A8.5 8.5 0 1 1 10.8 3a6.8 6.8 0 0 0 10.2 10.2Z"/></svg></span>
<span class="i-sun"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg></span>
</button>
</nav>
</div></header>
`;

const FOOT = `
<footer class="foot"><div class="shell">
<div class="foot-in">
<span>bve — a single-owner panel for Cloudflare Workers.</span>
<nav aria-label="Footer"><a href="index.html">Overview</a><a href="setup.html">Setup</a><a href="config.html">Config</a><a href="faq.html">FAQ</a><a href="docs.html">Docs</a><a href="policy.html">Policy</a><a href="${REPO}" rel="noopener noreferrer">GitHub</a></nav>
</div>
<p>MIT licensed · No analytics, no cookies, no external fonts · Free-plan friendly by default · Theme choice is kept in your browser only</p>
<p class="credits">Built on the ideas of <a href="https://github.com/bia-pain-bache/BPB-Worker-Panel" rel="noopener noreferrer">BPB-Worker-Panel</a>, <a href="https://github.com/cmliu/edgetunnel" rel="noopener noreferrer">edgetunnel</a> and the <a href="https://openclaw.ai/" rel="noopener noreferrer">openclaw</a> visual language — full credits in the <a href="https://github.com/ILIV007/bve#credits--thanks" rel="noopener noreferrer">README</a>.</p>
<p class="news">News &amp; updates: <a href="https://t.me/ILIVIR3" rel="noopener noreferrer">@ILIVIR3</a></p>
</div></footer>
<script src="assets/site.js" defer></script>
</body>
</html>
`;

const CRUMB = (label) => `<div class="crumb"><a href="index.html">Home</a><span>/</span>${label}</div>`;

const page = ({ active, file, title, desc, crumb, kicker, h1, lede, subnav, body }) => {
  writeFileSync(
    `docs/${file}`,
    HEAD(title, desc) +
      NAV(active) +
      `<main id="main" class="shell" tabindex="-1">
<header class="phead">
${CRUMB(crumb)}
<span class="kicker">${kicker}</span>
<h1>${h1}</h1>
<p class="lede">${lede}</p>
${subnav ? `<nav class="subnav" aria-label="On this page" style="margin-top:22px">${subnav}</nav>` : ''}
</header>
${body}
</main>
${FOOT}`
  );
  console.log('wrote docs/' + file);
};

/* ───────────────────────── setup.html ───────────────────────── */
page({
  active: 'setup',
  file: 'setup.html',
  title: 'Setup',
  desc: 'Step-by-step bve setup: create a Cloudflare API token, install with the hosted wizard, the release-zip installer, a manual Cloudflare dashboard upload, or host your own wizard.',
  crumb: 'Setup',
  kicker: 'Setup guide',
  h1: 'Install it your way.',
  lede: 'Four complete paths to a working panel: the hosted wizard, the release-zip installer, a hand-uploaded Worker in the Cloudflare dashboard, or your own copy of the wizard. Pick one — they all end at the same panel.',
  subnav: `<a href="#before">Before you start</a><a href="#token">1 · Token</a><a href="#choose">Choose a method</a><a href="#wizard">Wizard</a><a href="#zip">Zip + installer</a><a href="#manual">Manual upload</a><a href="#wizardzip">Own wizard</a><a href="#firstrun">First run</a><a href="#updates">Updates</a><a href="#trouble">Troubleshooting</a>`,
  body: `
<section class="block" id="before">
<h2>Before you start</h2>
<p class="sub">What you need, and the one rule worth keeping.</p>
<div class="two">
<div class="card"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v6c0 4.4 3 7.9 7 9 4-1.1 7-4.6 7-9V6l-7-3Z"/></svg></span><h3>A Cloudflare account — preferably a secondary one</h3><p>A free account is enough. No paid plan, no custom domain. Use a <b>separate, non-primary</b> account for this project, not the account that holds your domains or other services.</p></div>
<div class="card"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M4 9h16"/></svg></span><h3>One of: a browser or Node 18+</h3><p>The hosted wizard needs only a browser. The zip installer and the manual method need Node 18 or newer — no <code>npm install</code>, no dependencies.</p></div>
</div>
<div class="prose" style="margin-top:16px">
<div class="tip"><b>Terms of Service — read this first.</b> Cloudflare's Terms of Service §2.2.1(j) forbid using Cloudflare services to provide a VPN or other similar proxy service without written permission. A Worker-based proxy can be restricted — or its account deactivated with <code>error code: 1101</code> — at any time. Keep the panel on a secondary account you can lose, never publish your Worker address or share links, and rotate keys if a link leaks.</div>
<div class="tip"><b>Golden rule: separate accounts.</b> Keep the wizard in one Cloudflare account and every panel in another. A mistake, a leaked token or a complaint against one then cannot reach the other. Both accounts are free.</div>
<div class="tip"><b>Use a secondary account, not your main one.</b> Create a dedicated free Cloudflare account for this project. A mistake, a leaked token or an abuse report then stays away from the account holding your domains and other services.</div>
<div class="tip"><b>Brand-new account? Open Workers &amp; Pages once first.</b> In the new account, open <b>Workers &amp; Pages</b> in the Cloudflare dashboard and let it create/confirm your <code>*.workers.dev</code> subdomain — keep that tab open until the domain is created. A fresh account has no <code>workers.dev</code> subdomain yet, and the wizard needs one to publish the panel. You can also set it from <b>Dashboard → Workers &amp; Pages → your subdomain → Change</b>.</div>
</div>
</section>

<section class="block" id="token">
<h2>Step 1 · Create the API token</h2>
<p class="sub">Methods A, B and D talk to the Cloudflare API with a token you create. Method C (manual upload) needs no token at all.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Permission</th><th>Level</th><th>Why</th></tr></thead>
<tbody>
<tr><td>Workers Scripts</td><td>Edit</td><td>Upload the panel script and read its settings</td></tr>
<tr><td>Workers KV Storage</td><td>Edit</td><td>Create the single namespace that stores your config</td></tr>
<tr><td>Pages</td><td>Edit</td><td>Only if you pick a Pages project instead of a Worker</td></tr>
</tbody>
</table>
</div>
<div class="prose" style="margin-top:14px">
<ol>
<li>Open <a href="https://dash.cloudflare.com/profile/api-tokens" rel="noopener noreferrer">dash.cloudflare.com/profile/api-tokens</a> and choose <b>Create Token</b> → <b>Create Custom Token</b>.</li>
<li>Add the three permissions above. Leave the rest untouched.</li>
<li>Under <b>Account Resources</b> pick <b>Include → one account only</b>. If the token can see several accounts, the installer will ask you which one to use.</li>
<li>Create the token and copy it. It is shown once. The installer never logs it, and the wizard never stores it.</li>
</ol>
</div>
</section>

<section class="block" id="choose">
<h2>Step 2 · Choose a method</h2>
<p class="sub">All four produce the same panel. They differ in what you need and how much happens automatically.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Method</th><th>Needs</th><th>Automates</th><th>Best for</th></tr></thead>
<tbody>
<tr><td><a href="#wizard">A · Hosted wizard</a></td><td>Browser + token</td><td>Everything</td><td>Fastest path; works from a phone</td></tr>
<tr><td><a href="#zip">B · Zip + installer</a></td><td>Node 18+ + token</td><td>Everything</td><td>Seeing the code; scripted or repeated installs</td></tr>
<tr><td><a href="#manual">C · Manual upload</a></td><td>Browser + Node (once)</td><td>Only secret generation</td><td>You want no API token at all and to click every step yourself</td></tr>
<tr><td><a href="#wizardzip">D · Own wizard</a></td><td>Node 18+ + token</td><td>Everything</td><td>Hosting the wizard yourself</td></tr>
</tbody>
</table>
</div>
</section>

<section class="block" id="wizard">
<h2>Method A · Wizard zip (self-host)</h2>
<p class="sub">Download the wizard zip, deploy it into a spare Cloudflare account once, and keep its address private. The wizard then verifies your token, lists the accounts it can reach, and creates the Worker or Pages project for you.</p>
<div class="paths">
<article class="path">
<h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg> Deploy the wizard zip</h3>
<pre class="cmd">node install.mjs --token &lt;token&gt; --name wizard</pre>
<span class="meta">Node 18+ · one command · keep the address private</span>
</article>
<article class="path">
<h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v6c0 4.4 3 7.9 7 9 4-1.1 7-4.6 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></svg> What it creates</h3>
<p>One Worker script with an opaque name, one KV namespace, one <code>config</code> object. You get back the panel address, the admin username and a one-time password.</p>
<span class="meta">worker or pages · same panel either way</span>
</article>
</div>
<div class="prose" style="margin-top:16px">
<ol>
<li>Paste the token and press <b>Verify token</b>. The accounts it can see appear in a list.</li>
<li>Pick one account, choose <b>Worker</b> or <b>Pages</b>, and set the admin username and password (14+ characters).</li>
<li>Press <b>Install panel</b>. The live log shows each Cloudflare API call; the result card prints the address and the password once.</li>
<li>Open the address, sign in, and save the password somewhere safe. Nothing is stored on the wizard side.</li>
</ol>
</div>
</section>

<section class="block" id="zip">
<h2>Method B · Release zip + installer</h2>
<p class="sub">Download the panel zip from <a href="${REPO}/releases" rel="noopener noreferrer">Releases</a>, unpack it, run one command. The installer does exactly what the wizard does, from your own terminal.</p>
<div class="prose">
<pre class="cmd">unzip bve-panel-${V}.zip
cd bve-panel-${V}
node install.mjs --token &lt;api-token&gt;</pre>
<p>The zip contains four files:</p>
<ul>
<li><code>install.mjs</code> — the installer (Node 18+, zero dependencies)</li>
<li><code>worker.js</code> — the hardened panel bundle that gets uploaded</li>
<li><code>config.template.json</code> — the config shape with placeholder secrets; the installer fills them in</li>
<li><code>README.md</code> — the same steps in short form</li>
</ul>
<div class="tip"><b>What the installer does:</b> verifies the token → claims or reuses a workers.dev subdomain → creates the KV namespace → generates every secret (share token, salt, route map, admin password hash) → writes the <code>config</code> object → uploads <code>worker.js</code> with the KV binding → enables the route → probes the login page until it answers.</div>
<p>All options:</p>
</div>
<div class="tablewrap">
<table>
<thead><tr><th>Flag</th><th>What it does</th></tr></thead>
<tbody>
<tr><td>--token</td><td>Cloudflare API token (or environment variable <code>CLOUDFLARE_API_TOKEN</code>)</td></tr>
<tr><td>--account</td><td>Account id to install into, when the token sees more than one</td></tr>
<tr><td>--user</td><td>Admin username for the panel login (default <code>admin</code>)</td></tr>
<tr><td>--password</td><td>Admin password, 14+ characters. Omit it and a strong one is generated and printed once</td></tr>
<tr><td>--update-base</td><td>Release base the panel checks for in-panel updates (for example the wizard's opaque release path)</td></tr>
<tr><td>--manual</td><td>No API calls: print the config JSON and dashboard steps (see Method C)</td></tr>
<tr><td>--help</td><td>Print the usage summary</td></tr>
</tbody>
</table>
</div>
<div class="prose" style="margin-top:14px">
<p>When it finishes, the installer prints the panel address, the username and the one-time password. Open the address and sign in. Running the same command again later is an update — it keeps your settings, links and password.</p>
</div>
</section>

<section class="block" id="manual">
<h2>Method C · Manual upload in the Cloudflare dashboard</h2>
<p class="sub">No API token and no API calls. You create the KV namespace, the Worker and the binding by hand; the installer's <code>--manual</code> mode only generates the secrets so you do not have to invent them.</p>
<div class="prose">
<h3>C-1 · Prepare the files</h3>
<pre class="cmd">unzip bve-panel-${V}.zip
cd bve-panel-${V}
node install.mjs --manual --user admin --password 'your-14-plus-char-password'</pre>
<p>It prints a JSON object (the value for the KV key <code>config</code>), the sign-in path and a reminder of the username. Keep that terminal open — you will paste the JSON in step C-3. Nothing is sent anywhere.</p>

<h3>C-2 · Create the KV namespace and the Worker</h3>
<ol>
<li>In the Cloudflare dashboard open <b>Storage &amp; Databases → Workers KV</b> and choose <b>Create namespace</b>. Any name works.</li>
<li>Open <b>Workers &amp; Pages → Create → Create Worker</b> (also fine to use <b>Upload from dashboard</b> if offered), name it anything, and deploy the starter.</li>
<li>Choose <b>Edit code</b>. Select everything in the editor and replace it with the full contents of <code>worker.js</code> from the zip. Deploy.</li>
</ol>

<h3>C-3 · Add the config to KV</h3>
<ol>
<li>Open your KV namespace → <b>Add entry</b>.</li>
<li>Key: <code>config</code>. Value: paste the JSON printed in C-1 exactly, one object, no edits. Save.</li>
</ol>
<div class="tip"><b>Why one object?</b> The whole panel — settings, share tokens, password hash — is that single KV value. There is no database and nothing else to create.</div>

<h3>C-4 · Bind the namespace and set the runtime</h3>
<ol>
<li>Open the Worker → <b>Settings → Bindings</b> → <b>Add</b> → <b>KV namespace</b>. Name the variable exactly <code>BVE_STORE</code> and pick the namespace from C-2.</li>
<li>In <b>Settings → Runtime</b> set the compatibility date to <code>2024-11-01</code> and add the compatibility flag <code>nodejs_compat</code>.</li>
<li>Deploy again if the dashboard asks you to.</li>
</ol>
<div class="tip"><b>Binding name matters.</b> The bundled <code>worker.js</code> looks for the namespace under the name <code>BVE_STORE</code>. The token-based installers rename it to a random binding; the manual path keeps the literal so the file works unedited.</div>

<h3>C-5 · Open the panel</h3>
<ol>
<li>Open <code>https://&lt;worker-name&gt;.&lt;your-subdomain&gt;.workers.dev&lt;securePath&gt;/</code> — the exact secure path was printed in C-1 (the root of the Worker has nothing to show).</li>
<li>Sign in with the username and password from C-1. Change the password inside the panel if you want a different one.</li>
</ol>
<p>To update a manually installed panel later, download the newer zip, replace the code with the new <code>worker.js</code> (same binding name), and keep the KV <code>config</code> you already have. Your settings and links survive.</p>
</div>
</section>

<section class="block" id="wizardzip">
<h2>Method D · Host your own wizard</h2>
<p class="sub">Install the wizard itself into another account. Useful if the public one is unreachable where you are, or you want a private entry point.</p>
<div class="prose">
<pre class="cmd">unzip bve-wizard-${V}.zip
cd bve-wizard-${V}
node install.mjs --token &lt;api-token&gt; --name &lt;script-name&gt;</pre>
</div>
<div class="tablewrap">
<table>
<thead><tr><th>Flag</th><th>What it does</th></tr></thead>
<tbody>
<tr><td>--name</td><td>Script name for the wizard Worker — pick something neutral</td></tr>
<tr><td>--release-path</td><td>Opaque prefix for the release artifacts installed panels fetch their updates from</td></tr>
<tr><td>--account</td><td>Account id, when the token sees more than one</td></tr>
<tr><td>--token</td><td>Your Cloudflare API token</td></tr>
</tbody>
</table>
</div>
<div class="prose" style="margin-top:14px">
<p>Remember the golden rule: the wizard lives in its own account, panels live in other accounts. Never install a panel into the account that hosts the wizard.</p>
</div>
</section>

<section class="block" id="firstrun">
<h2>Step 3 · First run</h2>
<p class="sub">You are signed in. Five minutes of setup, all optional.</p>
<div class="prose">
<ol>
<li><b>Save the password.</b> It was printed once. You can change it under Settings → Password at any time; changing it also retires existing share links.</li>
<li><b>Pick your language</b> in Settings → Account if English is not your default.</li>
<li><b>Check the share variants.</b> Plain, Enhanced, ECH and Silent are all available; the share list defaults to 23 entries (max 43).</li>
<li><b>Set your clean IPs</b> if you have a preferred list, or run the in-browser speed test to rank the default eight.</li>
<li><b>Optional — Telegram bot.</b> Paste a BotFather token in Settings → Bot, then message the bot once. The first private chat becomes the owner; there is no pairing code. The bot can send share links, never a WARP private key.</li>
<li><b>Optional — automatic updates.</b> Off by default. Turning it on is the only thing that schedules a cron trigger on the Worker.</li>
</ol>
<div class="tip"><b>Keep the address.</b> The panel only answers under its secure path with a random segment, and both the script name and namespace name are opaque hashes. Save the full address from the result card.</div>
</div>
</section>

<section class="block" id="updates">
<h2>Updating and passwords</h2>
<p class="sub">Re-running any installer is safe.</p>
<div class="prose">
<ul>
<li><b>Updating:</b> run the wizard or the zip installer again against the same account (or re-upload <code>worker.js</code> in the dashboard for Method C). It finds the existing panel and keeps your settings, share links and password.</li>
<li><b>Rolling back:</b> download the previous release zip and run the same installer, or upload the older <code>worker.js</code>.</li>
<li><b>Forgot the password:</b> the wizard can reset the admin password for a panel in the same account, generating a new one and showing it once.</li>
<li><b>Auto-update:</b> leave it off unless you want the Worker to fetch new bundles itself; the update base is written by the installer that knows your release host.</li>
</ul>
</div>
</section>

<section class="block" id="trouble">
<h2>Troubleshooting</h2>
<p class="sub">The failures that actually happen, and what to do.</p>
<div class="faq">
<details><summary>A brand-new script's first upload returned an error<span class="plus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span></summary><div class="ans">Cloudflare sometimes rejects the very first upload of a brand-new script name. The installer deletes the empty script and tries once more. If it still fails, run it again — the second run is a normal update.</div></details>
<details><summary>The installer says the panel is not answering<span class="plus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span></summary><div class="ans">A new workers.dev name can take a few seconds to resolve on some networks, and KV writes take up to a minute to propagate. The installer retries the probe. If it gives up, open the printed address in a browser; if that works, nothing is wrong.</div></details>
<details><summary>The token is rejected with "unauthorized"<span class="plus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span></summary><div class="ans">Check the three permissions are set to Edit and that Account Resources covers the account you picked. A token copied with trailing spaces fails the same way; paste it again cleanly.</div></details>
<details><summary>The address opens a 404<span class="plus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span></summary><div class="ans">A panel only answers under its secure path; the root of the Worker has nothing to show. Use the full address from the result card (or C-1 for a manual install), including the random path segment.</div></details>
<details><summary>Manual install signs in but settings do not save<span class="plus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span></summary><div class="ans">That is the KV binding. Check Settings → Bindings has a KV namespace binding whose <b>variable name</b> is exactly <code>BVE_STORE</code>, spelled in capitals, pointing at the namespace that holds the <code>config</code> key. Redeploy after changing it.</div></details>
<details><summary>The manual install page shows an error about a missing module<span class="plus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span></summary><div class="ans">Set the compatibility date to <code>2024-11-01</code> and add the <code>nodejs_compat</code> compatibility flag under Settings → Runtime, then deploy again.</div></details>
</div>
</section>

<div class="callout">
<div class="txt">
<h2>Token ready?</h2>
<p>Grab the release zips: the wizard zip self-hosts the installer, the panel zip installs with one command.</p>
</div>
<a class="btn" href="${RELEASES}" rel="noopener noreferrer">Get the release zips <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></a>
</div>`,
});

/* ───────────────────────── config.html ───────────────────────── */
page({
  active: 'config',
  file: 'config.html',
  title: 'Configuration',
  desc: 'Every bve setting with its default, allowed values and what it changes — subscription count, variants, rescue, warp, fronting domains and more.',
  crumb: 'Configuration',
  kicker: 'Configuration',
  h1: 'The settings worth knowing.',
  lede: 'All state is one JSON object named config in your Cloudflare KV namespace. These are the keys people change first; the reference below is the complete set you can touch from the panel.',
  subnav: `<a href="#subs">Subscriptions</a><a href="#transport">Transport</a><a href="#network">Network</a><a href="#panel">Panel</a><a href="#updates">Updates</a><a href="#bot">Bot</a><a href="#budget">Free plan</a>`,
  body: `
<section class="block" id="subs">
<h2>Subscriptions</h2>
<p class="sub">What a share list contains and how big it is.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Key</th><th>Default</th><th>Notes</th></tr></thead>
<tbody>
<tr><td>subCount</td><td>23</td><td>How many client entries a share list carries. Allowed values step by ten: 13, 23, 33, 43. 43 is the hard cap.</td></tr>
<tr><td>rescueInSub</td><td>true</td><td>Appends a recovery pair to every share list, so one working route survives a bad edit.</td></tr>
<tr><td>rescueEnabled</td><td>true</td><td>Toggles the recovery entry on its own. Disable it and the rescue share path stops working.</td></tr>
<tr><td>warpEnabled</td><td>true</td><td>Adds a WARP-backed entry. Off removes it from every list and from the panel's generate action.</td></tr>
<tr><td>variants</td><td>plain, enhanced, ech, silent</td><td>Four share profiles. <code>plain</code> is the classic shape; <code>enhanced</code> adds obfuscation and junk parameters; <code>ech</code> uses encrypted SNI; <code>silent</code> is the lowest-noise profile for networks that react to chattier transports.</td></tr>
<tr><td>formats</td><td>links, xray, singbox, clash</td><td>Output formats for a share list. <code>links</code> returns plain base64 URIs; the others return ready-made client JSON.</td></tr>
</tbody>
</table>
</div>
<div class="prose" style="margin-top:14px"><p>Counts never pad. If fewer configs are available than the count asks for, the list serves what exists, in priority order. Each entry scales with the count: 23 entries carry one rescue, 33 carry two, 43 carry three.</p></div>
</section>

<section class="block" id="transport">
<h2>Transport</h2>
<p class="sub">How a client reaches the edge and how it looks on the wire.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Key</th><th>Default</th><th>Notes</th></tr></thead>
<tbody>
<tr><td>portsTls</td><td>null</td><td><code>null</code> means the full TLS ladder: 443, 8443, 2053, 2083, 2087, 2096. Or set a subset array to narrow it.</td></tr>
<tr><td>portsPlain</td><td>[]</td><td>Cleartext HTTP ports. Empty on fresh installs — plaintext proxying is the most abuse-shaped thing a panel can expose.</td></tr>
<tr><td>frontingDomains</td><td>www.speedtest.net, www.cloudflare.com</td><td>Hostnames used as SNI fronts so a connection looks like ordinary traffic to a large site.</td></tr>
<tr><td>fingerprint</td><td>chrome</td><td>TLS fingerprint to imitate.</td></tr>
<tr><td>echServerName</td><td>cloudflare-ech.com</td><td>Server name used by the <code>ech</code> variant.</td></tr>
<tr><td>warpNoise</td><td>jc 5, jmin 50, jmax 100</td><td>Packet-junking range applied to WARP entries.</td></tr>
<tr><td>egressPorts</td><td>13 ports</td><td>Destination-port allow-list for the proxy path: 443, 8443, 2053, 2083, 2087, 2096, 80, 8080, 8880, 2052, 2082, 2086, 2095.</td></tr>
<tr><td>nat64</td><td>false</td><td>Optional NAT64 mapping for reaching IPv4 destinations over IPv6. Off by default.</td></tr>
</tbody>
</table>
</div>
</section>

<section class="block" id="network">
<h2>Clean IPs and DNS</h2>
<p class="sub">Which edge addresses lead a list, and the optional DNS helper.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Key</th><th>Default</th><th>Notes</th></tr></thead>
<tbody>
<tr><td>cleanIPs</td><td>8 curated addresses</td><td>Edge addresses that lead each list. Hard ceiling of 60 entries; the in-browser clean-IP test ranks them by measured latency.</td></tr>
<tr><td>cleanIPRanking</td><td>null</td><td>Your own measured ranking from the panel's speed test. Null until you run it.</td></tr>
<tr><td>dohEnabled</td><td>false</td><td>Turns on the private DNS-over-HTTPS route. Off by default; when on it is token-gated like every other capability route.</td></tr>
<tr><td>dohUpstream</td><td>https://cloudflare-dns.com/dns-query</td><td>Resolver the DoH route forwards to.</td></tr>
<tr><td>sessionCapBytes</td><td>4294967296 (4 GiB)</td><td>Per-connection byte budget. <code>0</code> means unlimited.</td></tr>
<tr><td>proxyIP</td><td>empty</td><td>Optional upstream for non-standard destinations.</td></tr>
</tbody>
</table>
</div>
</section>

<section class="block" id="panel">
<h2>Panel and privacy</h2>
<p class="sub">Everything about how the dashboard itself behaves.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Key</th><th>Default</th><th>Notes</th></tr></thead>
<tbody>
<tr><td>lang</td><td>en</td><td>Interface language: en, fa, ar, ru, zh, es, tr, de, fr. Persian and Arabic render right-to-left.</td></tr>
<tr><td>panelName</td><td>random per install</td><td>Display name shown on the login page and dashboard.</td></tr>
<tr><td>softNotFound</td><td>false</td><td>When on, an unknown path answers a harmless generic page instead of a 404. Off by default.</td></tr>
<tr><td>adminUser</td><td>admin</td><td>Login username. Set during install.</td></tr>
<tr><td>subToken, routeSalt, routeMap</td><td>random per install</td><td>Capability values that make share links unguessable. Regenerate from the panel if a link leaks.</td></tr>
</tbody>
</table>
</div>
<div class="prose" style="margin-top:14px"><p>Secrets — the admin password hash and salt, session secret, tokens and the WARP private key — live in that same single KV object and never leave it. Password checks use a salted hash; the session cookie is signed HS256.</p></div>
</section>

<section class="block" id="updates">
<h2>Updates</h2>
<p class="sub">Off unless you ask for them.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Key</th><th>Default</th><th>Notes</th></tr></thead>
<tbody>
<tr><td>autoUpdate</td><td>false</td><td>The only switch that schedules anything. While off the Worker registers no cron trigger at all.</td></tr>
<tr><td>updateToken</td><td>empty</td><td>Stored only in your KV config, never baked into the Worker code.</td></tr>
<tr><td>updateBase</td><td>set by the installer</td><td>Opaque release prefix the panel checks for a new bundle.</td></tr>
<tr><td>deploy</td><td>set by the installer</td><td>Where the panel re-uploads itself when an update runs.</td></tr>
</tbody>
</table>
</div>
</section>

<section class="block" id="bot">
<h2>Telegram bot</h2>
<p class="sub">Owner-only delivery, nothing public.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Key</th><th>Default</th><th>Notes</th></tr></thead>
<tbody>
<tr><td>botToken</td><td>empty</td><td>From BotFather. Without it the bot features stay dormant.</td></tr>
<tr><td>botChatId, botUsername</td><td>empty</td><td>Filled the first time you message the bot — the first chat becomes the owner. There is no pairing code to copy.</td></tr>
</tbody>
</table>
</div>
<div class="prose" style="margin-top:14px"><p>The bot can deliver a share link to its owner on request. It never sends a WARP private key, and any other chat that messages it is refused once and then ignored.</p></div>
</section>

<section class="block" id="budget">
<h2 id="freeplan">What it costs on the free plan</h2>
<p class="sub">By design the panel is cheap: one script, one namespace, no cron.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Operation</th><th>What it touches</th><th>Frequency</th></tr></thead>
<tbody>
<tr><td>Page load</td><td>1 KV read, 1 response</td><td>When you open the dashboard</td></tr>
<tr><td>Sign-in</td><td>1 KV read, 1 KV write (session marker)</td><td>Once per sign-in</td></tr>
<tr><td>Share list</td><td>1 KV read, generated in memory</td><td>Each client refresh</td></tr>
<tr><td>Settings save</td><td>1 KV write</td><td>Only when you press save</td></tr>
<tr><td>Cron</td><td>none</td><td>Registered only when autoUpdate is on</td></tr>
</tbody>
</table>
</div>
<div class="prose" style="margin-top:14px"><p><a href="docs.html#architecture">Architecture</a> explains the route table and the storage layout; <a href="${REPO}/blob/main/docs/CONFIGURATION.md" rel="noopener noreferrer">docs/CONFIGURATION.md</a> has the machine-readable reference including internal keys.</p></div>
</section>`,
});

/* ───────────────────────── faq.html ───────────────────────── */
const FAQ = (q, a) =>
  `<details><summary>${q}<span class="plus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span></summary><div class="ans">${a}</div></details>`;

page({
  active: 'faq',
  file: 'faq.html',
  title: 'FAQ',
  desc: 'Answers to the questions people actually ask about bve: accounts, tokens, free plan limits, updates, privacy, the bot and removal.',
  crumb: 'FAQ',
  kicker: 'Questions',
  h1: 'Questions people actually ask.',
  lede: 'Straight answers, including the ones that make the product look less magical than a landing page would.',
  subnav: `<a href="#install">Install</a><a href="#limits">Limits</a><a href="#privacy">Privacy</a><a href="#recovery">Recovery</a><a href="#bot">Bot</a>`,
  body: `
<section class="block" id="install">
<h2>Install and accounts</h2>
<div class="faq">
${FAQ('Where does my API token go?', 'Into your own Cloudflare account — the installer calls the Cloudflare API once to create the Worker and its namespace, then stores the token in <b>your</b> panel\'s storage. The hosted wizard keeps nothing: no tokens, no accounts, no logs.')}
${FAQ('Can the wizard and the panel share an account?', 'Technically yes with the zip installer, but do not. Keep the wizard in one Cloudflare account and panels in another. Both are free, and separating them means a problem in one cannot reach the other.')}
${FAQ('Should I use my main Cloudflare account?', 'No — use a <b>secondary, non-primary</b> account created just for this project. If anything goes wrong with a token, a leak or an abuse report, your domains and other services on the main account are unaffected.')}
${FAQ('I just created a brand-new account — anything to do first?', 'Yes. Open <b>Workers &amp; Pages</b> once in the new account and let it create/confirm your <code>*.workers.dev</code> subdomain (keep that tab open until the domain is created). A fresh account has no workers.dev subdomain yet, and the wizard needs one to publish the panel.')}
${FAQ('Can I run more than one panel?', 'Use one account per panel. Script and namespace names are opaque hashes, and the installer expects a single panel per account, so a second panel belongs in a second account.')}
${FAQ('Do I need a custom domain?', 'No. The installer gives you a workers.dev address (or a pages.dev address if you chose Pages). A custom domain is optional and not handled by the wizard.')}
${FAQ('Can I re-run the installer?', 'Yes. A second run finds the existing panel, uploads the newer code and keeps your settings, share links and password. It is also how you update or roll back.')}
</div>
</section>

<section class="block" id="limits">
<h2>Free plan and limits</h2>
<div class="faq">
${FAQ('Do I need a paid plan?', 'No. The defaults are picked to sit inside the free limits: one script, one namespace, warm module start, and no cron unless auto-update is on. A login costs one read, and a share list is served from the same object.')}
${FAQ('Why is the config count capped at 43?', 'Generating more costs almost nothing in CPU or bytes; 43 is the cap because past it the extra entries are the weakest classes, client selector lists get unwieldy, and the share body stops being small. Counts never pad — fewer available configs simply means a shorter list.')}
${FAQ('What happens if the panel does not answer?', 'The installer probes the login page and retries. If a brand-new script refuses its first upload, it is deleted and recreated once automatically. If it still fails, re-run — nothing is lost.')}
${FAQ('Does it register a cron trigger?', 'Only when autoUpdate is turned on. With the default settings the Worker has no scheduled handler at all, so idle days cost nothing.')}
</div>
</section>

<section class="block" id="privacy">
<h2>Privacy and risk</h2>
<div class="faq">
${FAQ('How private is it, really?', 'Honest answer: hardening raises the cost of reading the bundle and removes obvious fingerprints, but Cloudflare still sees your account\'s traffic and the panel is still reachable at its address. It is a private panel, not an invisible one.')}
${FAQ('Why does a wrong link return 404 instead of 401?', 'A 401 confirms that something interesting lives at that path. The panel answers a plain 404 for a missing or wrong capability token, so a scanner learns nothing from the response.')}
${FAQ('Is the wizard indexed by search engines?', 'No. It answers <code>robots.txt</code> with Disallow all, sends <code>x-robots-tag: noindex, nofollow</code>, and the page itself is a single installer screen with no marketing copy.')}
${FAQ('What does the wizard store about me?', 'Nothing. No KV namespace, no logs, no analytics. The token is used for the API calls of that one install and is not written anywhere on the wizard side.')}
</div>
</section>

<section class="block" id="recovery">
<h2>Recovery and updates</h2>
<div class="faq">
${FAQ('How do backups work?', 'There is no backup button, and the docs do not pretend otherwise. All state is one JSON object named <code>config</code> in your Cloudflare KV namespace; copy it from the dashboard if you want a copy. To migrate, install a fresh panel and overwrite that object.')}
${FAQ('I forgot the password. What now?', 'Use the wizard\'s reset-password action for a panel in the same account: it generates a new admin password and shows it once. The panel\'s own settings page can also change it while you are signed in.')}
${FAQ('How do I update?', 'Run the wizard or the zip installer again against the same account, or flip autoUpdate on and let the panel fetch the next release itself. Re-running is safe and keeps everything.')}
${FAQ('How do I remove a panel?', 'Delete the Worker script and its KV namespace in the Cloudflare dashboard. Both names are opaque hashes with no markers, so use the panel address from your install result to find them.')}
</div>
</section>

<section class="block" id="bot">
<h2>Bot and sharing</h2>
<div class="faq">
${FAQ('Is the Telegram bot required?', 'No. If you set a bot token, the first person who messages the bot becomes the owner — there is no pairing code to copy. Any other chat is refused once and then ignored.')}
${FAQ('Does the bot send secrets?', 'It can deliver a share link to its owner on request. It never sends the WARP private key.')}
${FAQ('Why are share links hidden behind a button?', 'So they are not sitting on the first screen when you open the panel in public. The reveal button is a UI step, not a security boundary — treat the link itself as the secret.')}
${FAQ('What are the four share variants?', '<code>plain</code>, <code>enhanced</code>, <code>ech</code> and <code>silent</code>. They are different profiles of the same panel; silent is the low-noise one for networks that react to chattier transports.')}
</div>
</section>

<div class="callout">
<div class="txt">
<h2>Still stuck?</h2>
<p>The setup guide covers the token, both installers and the four things that actually go wrong.</p>
</div>
<a class="btn" href="setup.html">Open the setup guide <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></a>
</div>`,
});

/* ───────────────────────── docs.html ───────────────────────── */
page({
  active: 'docs',
  file: 'docs.html',
  title: 'Docs',
  desc: 'The bve documentation index: architecture, routes, storage, development, releases and the security posture — plus links to the full markdown in the repo.',
  crumb: 'Docs',
  kicker: 'Documentation',
  h1: 'Everything else, in one place.',
  lede: 'The short versions live on this site. The full reference ships with the source, and these links open it in the repository.',
  subnav: `<a href="#files">Documents</a><a href="#architecture">Architecture</a><a href="#routes">Routes</a><a href="#development">Development</a><a href="#releases">Releases</a>`,
  body: `
<section class="block" id="files">
<h2>The documents</h2>
<p class="sub">Every page below is versioned with the code and updated in the same commit as the change.</p>
<div class="docs">
<a class="doc" href="${REPO}/blob/main/README.md" rel="noopener noreferrer"><h3>README <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></h3><p>The short tour: what it is, how to install, how it is laid out.</p><span class="mono">README.md</span></a>
<a class="doc" href="${REPO}/blob/main/docs/SETUP.md" rel="noopener noreferrer"><h3>Setup guide <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></h3><p>Token creation, wizard flow, zip flags, first-run settings, updates and troubleshooting.</p><span class="mono">docs/SETUP.md</span></a>
<a class="doc" href="${REPO}/blob/main/docs/CONFIGURATION.md" rel="noopener noreferrer"><h3>Configuration <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></h3><p>Every setting, its default, allowed values and the free-plan budget table.</p><span class="mono">docs/CONFIGURATION.md</span></a>
<a class="doc" href="${REPO}/blob/main/docs/ARCHITECTURE.md" rel="noopener noreferrer"><h3>Architecture <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></h3><p>Routes, auth model, KV schema, wizard flow and the threat model.</p><span class="mono">docs/ARCHITECTURE.md</span></a>
<a class="doc" href="${REPO}/blob/main/docs/DEVELOPMENT.md" rel="noopener noreferrer"><h3>Development <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></h3><p>Build, harden, test, pack and release procedure — plus the test map.</p><span class="mono">docs/DEVELOPMENT.md</span></a>
<a class="doc" href="${REPO}/blob/main/CHANGELOG.md" rel="noopener noreferrer"><h3>Changelog <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></h3><p>What changed in each version, from 1.5.0 to 1.5.9, with the reasoning.</p><span class="mono">CHANGELOG.md</span></a>
<a class="doc" href="${REPO}/blob/main/SECURITY-POSTURE.md" rel="noopener noreferrer"><h3>Security posture <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></h3><p>What is hardened, what is measured, and the residual risks stated plainly.</p><span class="mono">SECURITY-POSTURE.md</span></a>
<a class="doc" href="${REPO}/releases" rel="noopener noreferrer"><h3>Releases <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></h3><p>Panel zip, wizard zip, full source and a SHA-256 list for each release.</p><span class="mono">releases</span></a>
<a class="doc" href="${REPO}" rel="noopener noreferrer"><h3>Source <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></h3><p>MIT licensed. Issues and pull requests are welcome in the repository.</p><span class="mono">github.com/ILIV007/bve</span></a>
</div>
</section>

<section class="block" id="architecture">
<h2>Architecture in one screen</h2>
<p class="sub">Two Workers, never in the same account.</p>
<div class="prose">
<p><b>The panel</b> serves the dashboard under a random path, generates share lists locally from config, and handles transport sessions. <b>The wizard</b> is a separate Worker that verifies a Cloudflare token, installs the panel into the account the owner picks, and serves the release artifacts that installed panels check for updates.</p>
<p>All panel state is one KV object, <code>config</code>. There is no database and no Durable Object. Secrets are part of that object and never leave it: the admin password is a salted hash, the session cookie is HS256, and the WARP private key is only used for outbound WARP traffic.</p>
<div class="tip"><b>Why 404 and not 401?</b> Capability routes answer a plain 404 when the token is wrong or missing. A 401 would confirm the path exists. Every capability route — share lists, QR, rescue, DoH — is gated the same way.</div>
<p>Transport sessions are per-install paths derived from a random salt and token, so nothing in a URL spells out what the panel does. Legacy spelled-out paths answer 404 on fresh installs.</p>
</div>
<div class="tablewrap" style="margin-top:14px">
<table>
<thead><tr><th>Store</th><th>What lives there</th></tr></thead>
<tbody>
<tr><td>KV · config</td><td>The whole panel config: settings, secrets, share tokens, bot fields, deploy info</td></tr>
<tr><td>KV · rate-limit keys</td><td>Login and capability-route counters with short expirations</td></tr>
<tr><td>Worker · bundle</td><td>Code only. No token is baked into the Worker</td></tr>
</tbody>
</table>
</div>
</section>

<section class="block" id="routes">
<h2>Route reference</h2>
<p class="sub">The shape of the public surface. Random segments are shown as words.</p>
<div class="tablewrap">
<table>
<thead><tr><th>Route</th><th>Method</th><th>Purpose</th></tr></thead>
<tbody>
<tr><td>/&lt;securePath&gt;/login</td><td>GET, POST</td><td>Sign-in page. Localized via a validated language parameter; attempts are rate-limited</td></tr>
<tr><td>/&lt;securePath&gt;/</td><td>GET</td><td>Dashboard when signed in, redirect to login otherwise</td></tr>
<tr><td>/&lt;securePath&gt;/api/&lt;action&gt;</td><td>POST</td><td>Owner API: settings, clean-IP rank, update, bot, password, rotate, warp</td></tr>
<tr><td>/sub/&lt;variant&gt;[/&lt;format&gt;]</td><td>GET</td><td>Share list. Requires the capability token; wrong token answers 404</td></tr>
<tr><td>/qr/&lt;variant&gt;[/&lt;format&gt;]</td><td>GET</td><td>SVG QR for the matching capability URL</td></tr>
<tr><td>/rescue</td><td>GET</td><td>Recovery share list</td></tr>
<tr><td>/dns-query</td><td>GET, POST</td><td>Private DoH proxy — off unless enabled, token-gated</td></tr>
<tr><td>/&lt;routeSalt&gt;/&lt;token&gt;</td><td>GET, Upgrade</td><td>Transport sessions. Per-IP session limiter</td></tr>
</tbody>
</table>
</div>
<div class="prose" style="margin-top:14px"><p>Variants: <code>plain</code>, <code>enhanced</code>, <code>ech</code>, <code>silent</code>. Formats: links (default), <code>xray</code>, <code>singbox</code>, <code>clash</code>. The <a href="${REPO}/blob/main/docs/ARCHITECTURE.md" rel="noopener noreferrer">full architecture document</a> lists every header, limiter and storage key.</p></div>
</section>

<section class="block" id="development">
<h2>Development</h2>
<p class="sub">Build, harden, test and pack from a clean checkout.</p>
<div class="prose">
<pre class="cmd">npm install
npm run build           # bundles + BLA harden of the panel
npm run build:wizard    # bundles + BLA harden of the wizard
npm test                # unit, wizard, integration
npm run verify          # full gate: routes, legacy, deploy, UI, offline install
npm run pack:release    # panel.zip, wizard.zip, source.zip + SHA256SUMS</pre>
<p>The offline gate is the one to watch: it installs the packed panel into a local Miniflare, walks every feature, and prints <code>VERDICT: GO</code> only when all checks pass.</p>
<p>Release artifacts: <code>bve-panel-${V}.zip</code>, <code>bve-wizard-${V}.zip</code>, <code>bve-${V}-source.zip</code> and <code>SHA256SUMS.txt</code>. The packer refuses to emit a bundle whose hardening manifest does not verify.</p>
</div>
</section>

<section class="block" id="releases">
<h2>Release assets</h2>
<p class="sub">Every release carries the same four files.</p>
<div class="tablewrap">
<table>
<thead><tr><th>File</th><th>Contents</th><th>Use</th></tr></thead>
<tbody>
<tr><td>bve-panel-${V}.zip</td><td>Hardened panel bundle, installer, config template, README</td><td>Self-setup install with Node 18+</td></tr>
<tr><td>bve-wizard-${V}.zip</td><td>Hardened wizard bundle, installer, README</td><td>Host your own wizard</td></tr>
<tr><td>bve-${V}-source.zip</td><td>Full source tree</td><td>Read, audit, build from source</td></tr>
<tr><td>SHA256SUMS.txt</td><td>SHA-256 of the three zips</td><td>Verify a download before running it</td></tr>
</tbody>
</table>
</div>
</section>

<div class="callout">
<div class="txt">
<h2>Start with the setup guide.</h2>
<p>Token, install, first run — the whole path on one page.</p>
</div>
<a class="btn" href="setup.html">Read setup <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></a>
</div>`,
});

/* ───────────────────────── policy.html ───────────────────────── */
page({
  active: 'policy',
  file: 'policy.html',
  title: 'Privacy & terms',
  desc: 'What bve collects, where it goes, and your rights — in plain words, matched to what the code actually does.',
  crumb: 'Privacy & terms',
  kicker: 'Privacy & terms',
  h1: 'Privacy & terms, in plain words.',
  lede: 'This page describes what bve stores, where it is stored, who receives it, and what you can delete — matched to what the code actually does, nothing more.',
  subnav: '<a href="#data">Data &amp; storage</a><a href="#collection">What is collected</a><a href="#receives">Who receives it</a><a href="#cookies">Cookies &amp; local storage</a><a href="#analytics">Analytics &amp; SDKs</a><a href="#rights">Your rights</a><a href="#terms">Terms of service</a><a href="#contact">Contact</a>',
  body: `<section class="block" id="data">
<h2>Data &amp; storage</h2>
<p class="sub">One object, one namespace, one account — yours.</p>
<div class="prose">
<p><b>Everything the panel stores is a single JSON object named <code>config</code> inside a single Cloudflare Workers KV namespace that lives in your own Cloudflare account.</b> It contains: settings (language, share count, variant preferences), secrets (salted admin password hash, session secret, capability tokens, route salts, subscription token), deploy information (worker name, binding name) and optional bot fields if you add a Telegram bot.</p>
<p>The object is only ever read or written by your own Worker scripts — by you when you save settings, and by the panel itself when it builds a share list. Cloudflare KV keeps the object replicated within Cloudflare's infrastructure; nothing is stored on any third-party server.</p>
<div class="tip"><b>The wizard stores nothing on its side.</b> It makes API calls during install and reads back the result for the live log. No token, no account id and no panel address is written to the wizard's own storage.</div>
</div>
</section>
<section class="block" id="collection">
<h2>What is collected</h2>
<p class="sub">The panel never asks you for anything it does not need.</p>
<div class="tablewrap"><table><thead><tr><th>Item</th><th>Stored?</th><th>Where</th><th>Purpose</th></tr></thead><tbody>
<tr><td>Admin username</td><td>Yes</td><td>KV · config</td><td>Login identifier</td></tr>
<tr><td>Admin password</td><td>No — only a salted hash</td><td>KV · config</td><td>Password verification at login</td></tr>
<tr><td>Session</td><td>Yes — short-lived signed cookie</td><td>Your browser only</td><td>Keep you signed in during a browsing session</td></tr>
<tr><td>Capability tokens</td><td>Yes</td><td>KV · config</td><td>Share lists and QR links answer only with a valid token</td></tr>
<tr><td>Clean-IP rankings</td><td>Optional</td><td>KV · config</td><td>Your own browser speed test; written only when you run it</td></tr>
<tr><td>Telegram bot token / chat id</td><td>Optional</td><td>KV · config</td><td>Owner-only share-link delivery on your request</td></tr>
<tr><td>Personal data</td><td>Never</td><td>—</td><td>No names, emails, phone numbers or device IDs are collected anywhere</td></tr>
</tbody></table></div>
</section>
<section class="block" id="receives">
<h2>Who receives it</h2>
<p class="sub">Two parties, only.</p>
<div class="prose"><ul>
<li><b>You</b> — through the panel login page and the settings you save.</li>
<li><b>Cloudflare</b> — the Worker runs on Cloudflare Workers and the KV namespace is a Cloudflare service, so Cloudflare routes and stores the object as part of its infrastructure. No other provider receives data.</li>
<li><b>Telegram</b> — only if you configure a bot token, and only the messages you explicitly send to your bot.</li>
</ul>
<p>There is no analytics script, no crash reporter, no marketing email provider and no CDN for assets. Every request the panel serves goes to <b>your</b> address on <b>your</b> Workers dev domain.</p>
</div>
</section>
<section class="block" id="cookies">
<h2>Cookies &amp; local storage</h2>
<p class="sub">No tracking cookies.</p>
<div class="prose"><ul>
<li>The login form creates <b>one</b> signed session cookie (domain-scoped to your panel). It identifies your signed-in session only and expires when you sign out.</li>
<li>No cookie carries an advertising or analytics identifier.</li>
<li>The theme toggle stores one choice — <code>dark</code> or <code>light</code> — in this browser's <code>localStorage</code>. It never leaves your device.</li>
<li>Because there are no third-party trackers, no cookie banner is needed.</li>
</ul></div>
</section>
<section class="block" id="analytics">
<h2>Analytics &amp; third-party SDKs</h2>
<p class="sub">None.</p>
<div class="prose">
<p>The site and the panel load no fonts, images, scripts or trackers from other hosts. All icons are inline SVG; the theme font is the browser's system font stack. No pixel, no SDK, no data leaves your browser except what you type into your own panel's forms.</p>
</div>
</section>
<section class="block" id="rights">
<h2>Your rights</h2>
<p class="sub">Delete anything, from inside the product or by deleting the account resources.</p>
<div class="prose"><ul>
<li><b>Delete your panel.</b> Remove the Worker script and its KV namespace in the Cloudflare dashboard. Both names are opaque hashes; use the panel address from your install result to find them. Deleting the namespace removes <code>config</code> entirely.</li>
<li><b>Delete your password.</b> Change it in Settings → Password, which overwrites the hash; the previous hash is not kept.</li>
<li><b>Delete your data.</b> Resetting the panel config deletes settings, tokens and bot fields in one KV write.</li>
<li><b>No account to close elsewhere.</b> There is no bve-hosted account, no registration and no mailing list to unsubscribe from.</li>
</ul></div>
</section>
<section class="block" id="terms">
<h2>Terms of service</h2>
<p class="sub">Honest, short, no dark patterns.</p>
<div class="prose"><ul>
<li><b>What you get:</b> a single-owner panel you run in your own Cloudflare account on the free plan. Nothing is sold; there is no subscription, no checkout and no hidden fee.</li>
<li><b>What you keep:</b> your own Cloudflare resources, your own config object, your own data. If you stop using bve, delete the Worker script and namespace.</li>
<li><b>Limitations:</b> free-plan friendly by design (one script, one namespace, no cron unless you switch automatic updates on). We make no claims about speed, invisibility or guaranteed connectivity on any network.</li>
<li><b>Termination:</b> you may stop at any time by deleting the resources. Cloudflare's own terms govern their services; we add nothing on top.</li>
<li><b>Reviews &amp; testimonials:</b> none are shown anywhere; nothing is AI-generated or incentivized.</li>
</ul></div>
</section>
<section class="block" id="contact">
<h2>Contact</h2>
<p class="sub">Operator: <b>ILIV007</b> — contact via <a href="https://github.com/ILIV007/bve/issues" rel="noopener noreferrer">GitHub Issues</a>. No phone, no email address is published.</p>
<div class="prose">
<p>This is educational documentation, not legal advice. Which laws apply depends on where you and your users are; if you are unsure about obligations under any regime (GDPR, CCPA, CAN-SPAM, app-store rules), take this page to a lawyer before going public.</p>
<p>The product name and logo have not been trademark-searched in every market; check locally before building marketing around them.</p>
</div>
</section>
`,
});
console.log('done');
