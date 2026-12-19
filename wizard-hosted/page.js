







import { VERSION } from '../src/config.js';


const _interlockSafetyCorpus_wizpage = { epoch: 0, digest: 0n, renders: new Map() };
function _deriveContainmentCorpusDigest_wizpage(action) {
  let h = 0x9e3779b97f4a7c15n;
  for (const b of new TextEncoder().encode(action)) h = (h ^ BigInt(b)) * 0xbf58476d1ce4e5b9n;
  _interlockSafetyCorpus_wizpage.digest ^= h;
  _interlockSafetyCorpus_wizpage.epoch++;
  _interlockSafetyCorpus_wizpage.renders.set(action, _interlockSafetyCorpus_wizpage.epoch);
  return Number(h & 0xffffffffn);
}
function _verifySemanticEnvelopeSparseSensor15gb(action) {
  _deriveContainmentCorpusDigest_wizpage(action);
  return (_interlockSafetyCorpus_wizpage.epoch & 1) !== 0;
}







const TOKEN_LINK_URL = (() => {
  const permissions = [
    { key: 'workers_scripts', type: 'edit' },
    { key: 'workers_kv_storage', type: 'edit' },
    { key: 'page', type: 'edit' },
  ];
  const url = new URL('https://dash.cloudflare.com/profile/api-tokens');
  url.searchParams.set('permissionGroupKeys', JSON.stringify(permissions));
  url.searchParams.set('accountId', '*');
  url.searchParams.set('zoneId', 'all');
  url.searchParams.set('name', 'wizard');
  return url.toString();
})();
const TOKEN_LINK_HREF = TOKEN_LINK_URL.replace(/&/g, '&amp;');

export const PAGE = `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>Install wizard</title>
<meta name="description" content="Install a personal panel into your own Cloudflare account — as a Worker or a Pages project.">
<script>(function(){try{var t=localStorage.getItem('p-theme');if(t!=='light'&&t!=='dark')t=(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t}catch(e){}})()</script><style>
/* OpenClaw-derived token layer, coral/orange-red theme. Coral is the shared
   panel + wizard CTA colour; sea/teal stays as the secondary terminal accent. */
:root,html[data-theme="dark"]{color-scheme:dark;
 --oc-bg-page:#101012;--oc-bg-surface:#19191c;--oc-bg-elevated:#202024;
 --oc-text-primary:#ededed;--oc-text-secondary:#bcbcc4;--oc-text-muted:#9a9aa2;
 --oc-accent-primary:#f5654a;--oc-accent-hover:#e05540;
 --oc-accent-secondary:#f6a94a;--oc-accent-secondary-deep:#c47a1e;
 --oc-border-subtle:#9a9aa22e;--oc-border-strong:#9a9aa259;
 --oc-surface-interactive:#ededed14;--oc-surface-interactive-hover:#ededed29;
 --oc-focus-ring:#f5654ab8;--oc-selection-bg:#f5654a47;
 --bg:var(--oc-bg-page);--card:var(--oc-bg-surface);--card2:var(--oc-bg-page);
 --line:var(--oc-border-subtle);--line2:var(--oc-border-strong);
 --txt:var(--oc-text-primary);--mut:var(--oc-text-secondary);--mut2:var(--oc-text-muted);
 --acc:var(--oc-accent-primary);--acc2:var(--oc-accent-hover);--accink:#101012;
 --brand:var(--oc-accent-primary);--brand2:var(--oc-accent-hover);
 --sea:#4fc8ae;--term:#0b0b0d;--ok:#4fc8ae;--warn:#e8b23f;--bad:#f0654d;
 --radius:8px;--radius-lg:12px;--tap:44px;--ease:cubic-bezier(.23,1,.32,1);
 --mono:ui-monospace,"SF Mono","Fira Code","JetBrains Mono",Menlo,Consolas,monospace;
 --shadow-sm:0 1px 2px #0000001f}
html[data-theme="light"]{color-scheme:light;
 --oc-bg-page:#f6f5f3;--oc-bg-surface:#eceae6;--oc-bg-elevated:#ffffff;
 --oc-text-primary:#17171a;--oc-text-secondary:#46464e;--oc-text-muted:#63636c;
 --oc-accent-primary:#b23a28;--oc-accent-hover:#9c3222;
 --oc-accent-secondary:#b45309;--oc-accent-secondary-deep:#8f3f07;
 --oc-border-subtle:#17171a24;--oc-border-strong:#17171a3d;
 --oc-surface-interactive:#17171a12;--oc-surface-interactive-hover:#17171a24;
 --oc-focus-ring:#b23a2894;--oc-selection-bg:#b23a2833;--accink:#fff;
 --sea:#14806e;--term:#17171a;--ok:#0d6a5c;--warn:#8a5a00;--bad:#a52a10}
::selection{background:var(--oc-selection-bg)}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;color:var(--txt);min-height:100vh;-webkit-font-smoothing:antialiased;background:var(--bg)}
/* Dot-grid backdrop, masked to fade — replaces the radial glows. */
.dotgrid{position:relative;overflow:hidden}
.dotgrid::before{content:"";position:absolute;inset:0;pointer-events:none;
background-image:radial-gradient(#9a9aa240 1px,transparent 1.5px);background-size:26px 26px;
-webkit-mask-image:linear-gradient(#000,#0000 78%);mask-image:linear-gradient(#000,#0000 78%)}
.dotgrid>*{position:relative;z-index:1}
.wrap{max-width:660px;margin:0 auto;padding:30px 16px 44px}
header{display:flex;gap:14px;align-items:flex-start}
.badge{width:46px;height:46px;flex:none;border-radius:var(--radius);background:var(--card);border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:24px}
.logo{font-size:23px;font-weight:700;letter-spacing:-.02em;line-height:1.1}
.logo .dot{color:var(--acc)}
.logo .wiz{font-size:16px;font-weight:500;color:var(--mut)}
.ver{display:inline-block;font-size:12px;font-weight:700;color:var(--acc);border:1px solid color-mix(in srgb,var(--acc) 40%,transparent);background:color-mix(in srgb,var(--acc) 10%,transparent);border-radius:999px;padding:2px 9px;vertical-align:middle;margin-inline-start:8px;font-family:var(--mono);font-variant-numeric:tabular-nums}
.lede{margin:6px 0 0;color:var(--mut);font-size:14px;line-height:1.6;text-wrap:pretty;max-width:54ch}
.theme-toggle{margin-inline-start:auto;flex:0 0 auto;width:36px;min-height:36px;padding:0;background:transparent;border:1px solid var(--line);color:var(--mut);border-radius:var(--radius);font-size:15px;line-height:1}
.theme-toggle:hover{background:var(--oc-surface-interactive-hover);color:var(--txt)}

/* Steps: mono numbers, 2px accent underline on the active one */
.steps{display:flex;list-style:none;margin:24px 0 16px;padding:0;gap:0}
.steps li{flex:1;display:flex;align-items:center;gap:8px;color:var(--mut2);font-size:12.5px;font-weight:600;position:relative;padding-bottom:9px;border-bottom:2px solid transparent}
.steps li:not(:last-child)::after{content:'';flex:1;height:1px;background:var(--line);margin:0 10px}
.steps i{font-style:normal;font-family:var(--mono);font-size:12px;font-variant-numeric:tabular-nums;color:var(--mut2);flex:none}
.steps li.on{color:var(--txt);border-bottom-color:var(--acc)}
.steps li.on i{color:var(--acc)}
.steps li.done{color:var(--mut)}
.steps li.done i{color:var(--ok)}

.card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius-lg);padding:22px}
h2{font-size:16px;margin:0;font-weight:700;letter-spacing:-.01em;text-wrap:balance}
.step-number{color:var(--mut2);font-family:var(--mono);font-size:1.6rem;line-height:1;display:block;margin-bottom:10px}
.tokhead{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.tokenlink{display:inline-flex;align-items:center;gap:6px;background:color-mix(in srgb,var(--acc) 10%,transparent);border:1px solid color-mix(in srgb,var(--acc) 40%,transparent);color:var(--acc);border-radius:var(--radius);padding:8px 12px;min-height:var(--tap);font-size:13px;font-weight:600;text-decoration:none;transition:background .16s var(--ease),border-color .16s var(--ease)}
@media(pointer:fine){.tokenlink{min-height:34px}}
.tokenlink:hover{background:color-mix(in srgb,var(--acc) 18%,transparent);border-color:var(--acc)}
.hint{color:var(--mut);font-size:13px;line-height:1.65;margin:10px 0 0}
.hint b{color:var(--txt);font-weight:600}
label{font-size:12.5px;color:var(--mut);display:block;margin:14px 0 6px;font-weight:500}
input,select{width:100%;background:var(--bg);border:1px solid var(--line);color:var(--txt);border-radius:var(--radius);padding:10px 12px;font-size:14px;min-height:42px;transition:border-color .16s var(--ease)}
input.mono{font-family:var(--mono);font-size:12.5px}
input:focus-visible,select:focus-visible{border-color:var(--acc);outline:2px solid var(--oc-focus-ring);outline-offset:2px}
:focus-visible{outline:2px solid var(--oc-focus-ring);outline-offset:3px}
.field-err{color:var(--bad);font-size:13px;line-height:1.5;margin:8px 0 0}
.privacy{border:1px solid color-mix(in srgb,var(--ok) 40%,transparent);background:color-mix(in srgb,var(--ok) 8%,transparent);border-radius:var(--radius);padding:10px 12px;font-size:12.5px;line-height:1.6;color:var(--ok);margin:14px 0 0}
.privacy.warnhost{border-color:color-mix(in srgb,var(--warn) 45%,transparent);background:color-mix(in srgb,var(--warn) 10%,transparent);color:var(--warn)}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:16px}
button{display:inline-flex;justify-content:center;align-items:center;gap:8px;background:var(--acc);color:var(--accink);border:1px solid transparent;border-radius:var(--radius);padding:9px 17px;min-height:40px;font:inherit;font-size:14px;font-weight:700;line-height:1.2;cursor:pointer;touch-action:manipulation;transition:background .16s var(--ease),color .16s var(--ease),border-color .16s var(--ease),transform .16s var(--ease)}
button:hover{background:var(--acc2)}
button:active{transform:scale(.995)}
button:disabled{opacity:.45;cursor:default;transform:none}
button.ghost{background:transparent;border-color:var(--line);color:var(--mut)}
button.ghost:hover{border-color:var(--line2);background:var(--oc-surface-interactive-hover);color:var(--txt)}
.mut{color:var(--mut);font-size:12.5px}
fieldset.targets{border:0;padding:0;margin:16px 0 0}
fieldset.targets legend{font-size:12.5px;color:var(--mut);font-weight:500;padding:0;margin-bottom:8px}
.target{position:relative;overflow:hidden;display:flex;gap:11px;align-items:flex-start;border:1px solid var(--line);border-radius:var(--radius);padding:12px 13px;margin:0 0 9px;cursor:pointer;transition:border-color .16s var(--ease)}
.target:hover{border-color:var(--line2)}
.target:has(input:checked){border-color:var(--acc)}
.target:has(input:checked)::after{content:"";position:absolute;inset:auto 0 0;height:64%;pointer-events:none;background:linear-gradient(0deg,color-mix(in srgb,var(--acc) 16%,transparent),transparent 70%)}
.target input{position:relative;z-index:1;width:17px;height:17px;min-height:0;margin-top:2px;accent-color:var(--acc);flex:none}
.target b{position:relative;z-index:1;font-size:14px}
.target span{position:relative;z-index:1;display:block;color:var(--mut2);font-size:12px;margin-top:2px;line-height:1.55}
.target span i{font-style:normal;color:var(--acc)}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media(max-width:560px){.grid2{grid-template-columns:1fr}}

/* Terminal / code block */
.term{margin-top:18px;background:var(--term);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
.termbar{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--term) 60%,var(--card))}
.tdots{display:flex;gap:5px}
.tdots i{width:9px;height:9px;border-radius:50%;background:var(--line2);display:block}
.termtitle{font-family:var(--mono);font-size:12px;color:var(--mut2)}
.prog{flex:1;height:3px;background:var(--line);border-radius:999px;overflow:hidden}
.prog i{display:block;height:100%;width:0%;background:var(--acc);border-radius:999px;transition:width .3s var(--ease)}
.termbody{font-family:var(--mono);font-size:12px;line-height:1.6;padding:10px 12px;max-height:320px;overflow:auto;white-space:pre-wrap;word-break:break-word}
.tl{display:flex;gap:9px;padding:1px 0}
.ts{color:var(--mut2);font-variant-numeric:tabular-nums;flex:none}
.tm{flex:1;min-width:0}
.tl.cmd .tm{color:var(--sea)}
.tl.ok .tm{color:var(--ok)}
.tl.warn .tm{color:var(--warn)}
.tl.bad .tm{color:var(--bad)}
.cursor{display:inline-block;width:7px;height:13px;background:var(--acc);vertical-align:-2px;margin-inline-start:4px;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.result{margin-top:18px;border:1px solid color-mix(in srgb,var(--ok) 40%,transparent);background:color-mix(in srgb,var(--ok) 8%,transparent);border-radius:var(--radius);padding:16px}
.result h3{margin:0 0 6px;font-size:15.5px;color:var(--ok)}
.result .urlrow{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-top:8px}
.result a.panel{color:var(--acc);font-weight:700;font-size:15.5px;word-break:break-all}
.result code{background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:3px 8px;font-size:12.5px;font-family:var(--mono)}
.foot{color:var(--mut2);font-size:12px;line-height:1.7;text-align:center;margin-top:18px;font-family:var(--mono)}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto !important;transition-duration:.01ms !important;animation-duration:.01ms !important;animation-iteration-count:1 !important}}
@media(pointer:coarse){button,.tokenlink{min-height:var(--tap)}input,select{min-height:var(--tap);font-size:16px}}
</style></head><body><div class="wrap dotgrid">
<header>
<div class="badge" aria-hidden="true">🤿</div>
<div>
<div class="logo">panel<span class="dot">.</span> <span class="wiz">wizard</span><span class="ver">v${VERSION}</span></div>
<p class="lede">Installs a personal panel into <b>one</b> Cloudflare account — yours — as a Worker or a Pages project. This installs <b>v${VERSION}</b> (the version this page runs). About a minute, start to finish.</p>
</div>
<button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch theme" title="Switch theme">🌗</button>
</header>

<ol class="steps" id="steps">
<li data-step="1" class="on"><i>1</i><span>Token</span></li>
<li data-step="2"><i>2</i><span>Account &amp; target</span></li>
<li data-step="3"><i>3</i><span>Install</span></li>
</ol>

<p class="privacy" id="hostNote" hidden></p>
<p class="hint" style="margin-top:10px"><b>Where you run this matters.</b> Keep the wizard on an account that hosts nothing else — never the same account as a panel you care about. Cloudflare enforcement is account-wide: one action on a panel also takes the wizard, every Pages project and every domain on that account. A custom domain on the wizard also leaves the shared <code>workers.dev</code> pool.</p>

<div class="card">
<div class="tokhead">
<h2>Cloudflare API token</h2>
<a class="tokenlink" id="tokenLink" href="${TOKEN_LINK_HREF}" target="_blank" rel="noopener">Get a token — permissions pre-filled ↗</a>
</div>
<p class="hint">Click the link — the permissions are already filled in (Workers Scripts · Edit, Workers KV Storage · Edit, Cloudflare Pages · Edit) and the token is named <b>wizard</b>. Narrow <b>Account Resources</b> to your one account, <b>Continue to summary → Create Token</b>, copy the token — Cloudflare shows it only once — and paste it here.</p>
<label for="token">API token</label>
<input id="token" class="mono" type="password" placeholder="Paste your Cloudflare API token" autocomplete="off" spellcheck="false">
<p class="field-err" id="tokenErr" hidden></p>
<p class="privacy">🔒 Your token is used to talk to api.cloudflare.com during this install — and saved <b>only inside your own panel's storage</b> (its KV) in your own Cloudflare account, so the panel can update itself later without asking for it again. It is never stored on the wizard host, never sent anywhere else, and never logged.</p>
<div class="row"><button id="verifyBtn">Verify token</button><span class="mut" id="verifyMsg"></span></div>

<div id="accountBlock" hidden>
<label for="account">Account</label>
<select id="account"></select>
<fieldset class="targets">
<legend>Install as</legend>
<label class="target"><input type="radio" name="target" value="worker" checked><div><b>Worker</b><span>Panel at <i>panel.you.workers.dev</i> — the classic setup, live in seconds.</span></div></label>
<label class="target"><input type="radio" name="target" value="pages"><div><b>Pages</b><span>Panel at <i>panel.pages.dev</i> — the same panel on Cloudflare Pages hosting.</span></div></label>
</fieldset>
<div class="grid2">
<div><label for="adminUser">Admin username (fresh install)</label><input id="adminUser" value="admin" autocomplete="off"></div>
<div><label for="adminPassword">Admin password (fresh install)</label><input id="adminPassword" type="text" placeholder="Leave empty — we generate a strong one" autocomplete="off"></div>
</div>
<div class="row"><button id="installBtn">Install panel</button><span class="mut">Re-running later updates the panel and keeps your settings.</span></div>
</div>

<div class="term" id="term" hidden>
<div class="termbar"><span class="tdots"><i></i><i></i><i></i></span><span class="termtitle">install log (live)</span><span class="prog"><i id="progBar"></i></span></div>
<div class="termbody" id="termBody"></div>
</div>

<div id="result"></div>
</div>
<p class="foot">Personal panel · The wizard itself stores nothing: no tokens, no accounts, no logs. Your token is saved only in your own panel's KV, in your own account.</p>
</div><script>
/* theme toggle (no-op without localStorage; system preference is the fallback) */
(function(){var r=document.documentElement;document.querySelectorAll('[data-theme-toggle]').forEach(function(b){b.textContent=r.dataset.theme==='light'?'☀️':'🌗';b.addEventListener('click',function(){var t=r.dataset.theme==='light'?'dark':'light';r.dataset.theme=t;r.style.colorScheme=t;document.querySelectorAll('[data-theme-toggle]').forEach(function(x){x.textContent=t==='light'?'☀️':'🌗'});try{localStorage.setItem('p-theme',t)}catch(e){}})})})();
const $ = (id) => document.getElementById(id);
let verified = false;
let cursorEl = null;
let lastTm = null;
let progress = 0;
/* progress milestones: never reaches 100% until the result/error event (probe retries add log events). */const PHASE_PROGRESS = [
  [/verifying token/i, 5],
  [/ensuring kv/i, 15],
  [/reading existing config/i, 25],
  [/fresh install|existing install found|never finished/i, 30],
  [/subdomain/i, 40],
  [/uploading worker|uploading pages/i, 55],
  [/enabling workers\.dev|panel address/i, 65],
  [/auto-update schedule/i, 75],
  [/probe|waiting for pages|recreating/i, 85],
  [/done\./i, 90],
];
function advanceProgress(msg) {
  for (const [re, pct] of PHASE_PROGRESS) if (re.test(msg)) { progress = Math.max(progress, pct); return; }
  progress = Math.min(90, progress + 2);
}
(function buildTokenLink() {
  // Name the host this page is served from and say so when it is a shared
  // *.workers.dev / *.pages.dev name rather than the operator's own domain.
  try {
    const hn = location.hostname;
    const shared = /\.(workers|pages)\.dev$/i.test(hn);
    const el = document.getElementById('hostNote');
    if (el) {
      el.textContent = shared
        ? 'Served from ' + hn + ' — a shared name. A custom domain keeps the wizard out of the common pool, and the release bundle is only published under the path you configure (RELEASE_PATH).'
        : 'Served from ' + hn + ' (your own domain).';
      if (shared) el.classList.add('warnhost');
      el.hidden = false;
    }
  } catch (_) { /* non-fatal: the notice is cosmetic */ }


  const permissions = [
    { key: 'workers_scripts', type: 'edit' },
    { key: 'workers_kv_storage', type: 'edit' },
    { key: 'page', type: 'edit' },
  ];
  const url = new URL('https://dash.cloudflare.com/profile/api-tokens');
  url.searchParams.set('permissionGroupKeys', JSON.stringify(permissions));
  url.searchParams.set('accountId', '*');
  url.searchParams.set('zoneId', 'all');
  url.searchParams.set('name', 'wizard');
  $('tokenLink').href = url.toString();
})();
function stamp() { return new Date().toLocaleTimeString('en-GB'); }
function showTerm() { $('term').hidden = false; }
function setProgress(done) { const bar = $('progBar'); if (bar) bar.style.width = (done ? 100 : Math.min(90, progress)) + '%'; }
function tline(text, cls) {
  if (cursorEl) { cursorEl.remove(); cursorEl = null; }
  const row = document.createElement('div');
  row.className = 'tl' + (cls ? ' ' + cls : '');
  const ts = document.createElement('span'); ts.className = 'ts'; ts.textContent = stamp();
  const tm = document.createElement('span'); tm.className = 'tm'; tm.textContent = text;
  row.appendChild(ts); row.appendChild(tm);
  $('termBody').appendChild(row);
  lastTm = tm;
  $('termBody').scrollTop = $('termBody').scrollHeight;
}
function busy(on) {



  if (cursorEl) { cursorEl.remove(); cursorEl = null; }
  if (on && lastTm) {
    cursorEl = document.createElement('span'); cursorEl.className = 'cursor';
    lastTm.appendChild(cursorEl);
    $('termBody').scrollTop = $('termBody').scrollHeight;
  }
}
function setStep(n) {
  document.querySelectorAll('#steps li').forEach((li) => {
    const s = Number(li.getAttribute('data-step'));
    li.classList.toggle('done', s < n);
    li.classList.toggle('on', s === n);
    li.querySelector('i').textContent = s < n ? '✓' : String(s);
  });
}
async function post(path, body) { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
function target() { const el = document.querySelector('input[name="target"]:checked'); return el ? el.value : 'worker'; }
$('token').addEventListener('input', () => {
  if (!verified) return;
  verified = false;
  $('accountBlock').hidden = true;
  $('verifyMsg').textContent = '';
  setStep(1);
});
$('verifyBtn').onclick = async () => {
  const token = $('token').value.trim();
  $('tokenErr').hidden = true;
  if (token.length < 10) {
    $('tokenErr').textContent = 'That looks too short to be a Cloudflare API token — paste the full token from the Cloudflare dashboard.';
    $('tokenErr').hidden = false;
    return;
  }
  showTerm();
  $('verifyBtn').disabled = true;
  tline('$ verify-token', 'cmd');
  busy(true);
  const started = Date.now();
  try {
    const r = await post('/api/verify', { token });
    busy(false);
    if (!r.ok) {
      tline('✗ ' + r.error, 'bad');
      $('tokenErr').textContent = 'Cloudflare rejected that token. Check that it is active and was created with the permissions in the guide above — the exact API message is in the log.';
      $('tokenErr').hidden = false;
      return;
    }
    verified = true;



    const sel = $('account');
    sel.replaceChildren();
    r.accounts.forEach((a) => {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = a.name;
      sel.appendChild(opt);
    });
    tline('✓ token valid — ' + r.accounts.length + ' account(s) found (' + ((Date.now() - started) / 1000).toFixed(1) + 's)', 'ok');
    $('verifyMsg').textContent = 'Token OK.';
    $('accountBlock').hidden = false;
    setStep(2);
  } catch (e) {
    busy(false);
    tline('✗ network error: ' + e.message, 'bad');
  } finally {
    $('verifyBtn').disabled = false;
  }
};
function copyBtn(text) {
  const b = document.createElement('button');
  b.className = 'ghost'; b.textContent = 'Copy'; b.style.padding = '7px 13px'; b.style.fontSize = '13px';
  b.onclick = async () => { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1300); };
  return b;
}
function showResult(r, secs) {




  if (r.probeStatus !== undefined && r.probeStatus !== 200 && r.probeStatus !== 302) {
    setProgress(true);
    tline('⚠ panel uploaded but not answering (HTTP ' + r.probeStatus + ')', 'warn');
    const box = document.createElement('div');
    box.className = 'result';
    const h = document.createElement('h3'); h.textContent = '⚠ Installed, but the panel is not answering';
    box.appendChild(h);
    const p = document.createElement('p'); p.className = 'mut'; p.style.margin = '8px 0 0';
    p.textContent = 'The code was uploaded, but the panel never answered (HTTP ' + r.probeStatus + '). It may still come up in a minute — or the upload may have failed. Check the Cloudflare dashboard, then re-run the wizard; your settings are kept.';
    box.appendChild(p);
    const row = document.createElement('div'); row.className = 'urlrow';
    const a = document.createElement('a'); a.className = 'panel'; a.href = r.panelUrl; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.panelUrl;
    row.appendChild(a); row.appendChild(copyBtn(r.panelUrl));
    box.appendChild(row);
    $('result').innerHTML = '';
    $('result').appendChild(box);
    box.scrollIntoView({ block: 'nearest' });
    return;
  }
  tline('✓ panel is live (' + secs + 's)', 'ok');
  tline('  ' + r.panelUrl, 'ok');
  setProgress(true);
  const box = document.createElement('div');
  box.className = 'result';
  const h = document.createElement('h3'); h.textContent = r.updated ? '✓ Updated — your panel is live' : '✓ Installed — your panel is live';
  box.appendChild(h);
  const row = document.createElement('div'); row.className = 'urlrow';
  const a = document.createElement('a'); a.className = 'panel'; a.href = r.panelUrl; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.panelUrl;
  row.appendChild(a); row.appendChild(copyBtn(r.panelUrl));
  box.appendChild(row);
  if (r.adminPassword) {
    const p = document.createElement('p'); p.style.margin = '12px 0 0'; p.style.fontSize = '14px';
    p.appendChild(document.createTextNode('Admin user '));
    const u = document.createElement('code'); u.textContent = r.adminUser; p.appendChild(u);
    p.appendChild(document.createTextNode(' · password '));
    const pw = document.createElement('code'); pw.textContent = r.adminPassword; p.appendChild(pw);
    p.appendChild(document.createTextNode(' ')); p.appendChild(copyBtn(r.adminPassword));
    box.appendChild(p);
    const note = document.createElement('p'); note.className = 'mut'; note.style.margin = '8px 0 0';
    note.textContent = 'Save this password now — it is shown only once. You can change it inside the panel.';
    box.appendChild(note);
  } else {
    const note = document.createElement('p'); note.className = 'mut'; note.style.margin = '10px 0 0';
    note.textContent = 'Update complete — your settings and credentials are unchanged.';
    box.appendChild(note);


    const rr = document.createElement('div'); rr.className = 'row'; rr.style.marginTop = '12px';
    const rb = document.createElement('button'); rb.className = 'ghost'; rb.textContent = 'Reset panel password';
    const rm = document.createElement('span'); rm.className = 'mut';
    rb.onclick = async () => {
      rb.disabled = true; rm.textContent = 'resetting…';
      try {
        const res = await post('/api/reset-password', { token: $('token').value.trim(), accountId: $('account').value });
        if (!res.ok) { rm.textContent = res.error || 'reset failed'; rb.disabled = false; return; }
        const p = document.createElement('p'); p.style.margin = '12px 0 0'; p.style.fontSize = '14px';
        p.appendChild(document.createTextNode('New password for '));
        const u = document.createElement('code'); u.textContent = res.adminUser; p.appendChild(u);
        p.appendChild(document.createTextNode(': '));
        const pw = document.createElement('code'); pw.textContent = res.adminPassword; p.appendChild(pw);
        p.appendChild(document.createTextNode(' ')); p.appendChild(copyBtn(res.adminPassword));
        box.appendChild(p);
        const note2 = document.createElement('p'); note2.className = 'mut'; note2.style.margin = '8px 0 0';
        note2.textContent = 'Save this password now — it is shown only once.';
        box.appendChild(note2);
        rm.textContent = '✓ password reset';
        rb.remove();
      } catch (e) { rm.textContent = 'reset failed: ' + e.message; rb.disabled = false; }
    };
    rr.appendChild(rb); rr.appendChild(rm);
    box.appendChild(rr);
  }
  $('result').innerHTML = '';
  $('result').appendChild(box);
  box.scrollIntoView({ block: 'nearest' });
}
$('installBtn').onclick = async () => {
  const t = target();
  showTerm();
  setStep(3);
  $('installBtn').disabled = true; $('verifyBtn').disabled = true;
  tline('$ install --target ' + t, 'cmd');
  busy(true);
  const started = Date.now();
  try {
    const res = await fetch('/api/install', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: $('token').value.trim(), accountId: $('account').value, accountName: $('account').selectedOptions[0] ? $('account').selectedOptions[0].textContent : '', target: t, adminUser: $('adminUser').value, adminPassword: $('adminPassword').value }) });





    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('ndjson')) {
      busy(false);
      let msg = 'install request failed (HTTP ' + res.status + ')';
      try {
        const j = await res.json();
        if (j && j.error) msg = j.error;
      } catch { /* keep the HTTP-status message */ }
      tline('✗ ' + msg, 'bad');
      return;
    }
    if (!res.body || !res.body.getReader) {
      const text = await res.text();
      busy(false);
      text.split('\\n').filter(Boolean).forEach((line) => { try { const ev = JSON.parse(line); if (ev.type === 'log') tline('▸ ' + ev.msg); } catch {} });
      throw new Error('streaming not supported by this browser — install state unknown, check your Cloudflare dashboard');
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let done = false;
    const handle = (ev) => {
      if (ev.type === 'log') { busy(false); advanceProgress(ev.msg); setProgress(false); tline('▸ ' + ev.msg, /probe failed|not answering|unavailable/i.test(ev.msg) ? 'warn' : ''); busy(true); }
      else if (ev.type === 'result') { busy(false); showResult(ev, ((Date.now() - started) / 1000).toFixed(1)); done = true; }
      else if (ev.type === 'error') { busy(false); setProgress(true); tline('✗ ' + ev.error, 'bad'); done = true; }
    };
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += decoder.decode(chunk.value, { stream: true });
      const lines = buf.split('\\n');
      buf = lines.pop();
      lines.filter(Boolean).forEach((line) => { try { handle(JSON.parse(line)); } catch {} });
    }
    if (buf.trim()) { try { handle(JSON.parse(buf)); } catch {} }
    if (!done) { busy(false); tline('✗ the connection closed before the install finished — check your Cloudflare dashboard before retrying.', 'bad'); }
  } catch (e) {
    busy(false);
    tline('✗ ' + e.message, 'bad');
  } finally {
    $('installBtn').disabled = false; $('verifyBtn').disabled = false;
  }
};
</script></body></html>`;
