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

export const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="theme-color" content="#f5654a">
<title>bve · install wizard</title>
<meta name="description" content="Install a personal Cloudflare Worker panel into your own account — Worker or Pages, about a minute.">
<script>(function(){var r=document.documentElement;var t=localStorage.getItem('p-theme');if(t!=='light'&&t!=='dark')t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';r.dataset.theme=t;r.style.colorScheme=t;var b=document.querySelector('[data-theme-toggle]');if(b)b.textContent=t==='light'?'☀️':'🌙';r.style.setProperty('--accent-swatch',t==='light'?'#b23a28':'#f5654a');})()</script>
<style>
/* OpenClaw-derived token layer — coral/orange-red, clean and quiet. */
:root,html[data-theme="dark"]{color-scheme:dark;
 --oc-bg-page:#0c0c0e;--oc-bg-surface:#141418;--oc-bg-elevated:#1a1a1f;
 --oc-text:#ececee;--oc-text-2:#a8a8b2;--oc-muted:#7d7d89;
 --oc-accent:#f5654a;--oc-accent-hover:#e05540;--oc-accent-ink:#0e0e10;
 --oc-secondary:#f6a94a;--oc-border:#2d2d36;--oc-border-hover:#444450;
 --oc-ok:#4fc8ae;--oc-bad:#f0654d;--oc-warn:#e8b23f;
 --oc-sea:#4fc8ae;
 --oc-radius:10px;--oc-radius-sm:8px;
 --oc-focus:#f5654a94;
 --oc-shadow:0 24px 60px -24px rgba(0,0,0,.6);
 --font-sans:system-ui,-apple-system,Segoe UI,Roboto,'Helvetica Neue',Arial,sans-serif;
 --font-mono:ui-monospace,'SF Mono','Fira Code',Menlo,Consolas,monospace;
}
html[data-theme="light"]{
 --oc-bg-page:#f7f4f1;--oc-bg-surface:#efe8e2;--oc-bg-elevated:#ffffff;
 --oc-text:#1a1a1e;--oc-text-2:#524d48;--oc-muted:#7f7871;
 --oc-accent:#b23a28;--oc-accent-hover:#9c3222;--oc-accent-ink:#ffffff;
 --oc-secondary:#b45309;--oc-border:#d9d0c6;--oc-border-hover:#c7bcad;
 --oc-ok:#0d6a5c;--oc-bad:#a52a10;--oc-warn:#8a5a00;
 --oc-sea:#14806e;
 --oc-focus:#b23a2894;
 --oc-shadow:0 24px 60px -30px rgba(20,12,6,.25);
}
*,*::before,*::after{box-sizing:border-box}
html{scroll-behavior:smooth}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,::before,::after{transition-duration:.01ms!important;animation-duration:.01ms!important}}
body{margin:0;font-family:var(--font-sans);color:var(--oc-text);background:var(--oc-bg-page);line-height:1.55;min-height:100vh;-webkit-font-smoothing:antialiased}
a{color:var(--oc-accent);text-decoration:none}
a:hover{text-decoration:underline}
:focus-visible{outline:3px solid var(--oc-focus);outline-offset:3px;border-radius:6px}
::selection{background:color-mix(in srgb,var(--oc-accent) 35%,transparent)}

.wrap{max-width:560px;margin:0 auto;padding:34px 18px 60px}
.scope{max-width:500px}

/* header */
header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}
.brand{display:flex;align-items:center;gap:10px;color:var(--oc-text);text-decoration:none;font-weight:750;font-size:20px;letter-spacing:-.02em}
.brand .mark{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:linear-gradient(135deg,var(--oc-accent),var(--oc-secondary));color:var(--oc-accent-ink);font-size:18px;box-shadow:0 0 0 1px rgba(255,255,255,.08) inset}
.brand .name .ver{font-size:12px;font-weight:550;color:var(--oc-accent);margin-left:6px;font-family:var(--font-mono)}
.theme-toggle{width:36px;height:36px;min-height:0;padding:0;background:var(--oc-bg-surface);border:1px solid var(--oc-border);color:var(--oc-text-2);border-radius:10px;cursor:pointer;font-size:15px;line-height:1}
.theme-toggle:hover{border-color:var(--oc-border-hover);background:var(--oc-bg-elevated)}

/* intro */
.intro{font-size:14px;color:var(--oc-text-2);margin:2px 0 6px;max-width:40ch}
.intro b{color:var(--oc-text);font-weight:600}

/* steps — one clean line, no fake connector line */
.steps{display:flex;gap:16px;margin:26px 0 4px;padding:0;list-style:none;align-items:center}
.steps li{display:flex;align-items:center;gap:8px;color:var(--oc-muted);font-size:12px;font-weight:600;letter-spacing:.01em}
.steps .n{flex:none;width:26px;height:26px;border-radius:9px;display:grid;place-items:center;background:var(--oc-bg-surface);border:1px solid var(--oc-border);color:var(--oc-muted);font-family:var(--font-mono);font-size:13px;font-weight:700}
.steps li.on{color:var(--oc-accent)}
.steps li.on .n{border-color:var(--oc-accent);color:var(--oc-accent);background:color-mix(in srgb,var(--oc-accent) 12%,transparent)}
.steps li.done{color:var(--oc-text-2)}
.steps li.done .n{background:var(--oc-bg-surface);border-color:var(--oc-ok);color:var(--oc-ok)}
.progress{height:3px;background:var(--oc-border);border-radius:999px;overflow:hidden;margin:8px 0 24px}
.progress i{display:block;height:100%;width:0%;background:var(--oc-accent);border-radius:999px;transition:width .35s cubic-bezier(.2,1,.3,1)}

/* cards */
.card{background:var(--oc-bg-surface);border:1px solid var(--oc-border);border-radius:var(--oc-radius);padding:24px;margin:0 0 20px;box-shadow:var(--oc-shadow)}
.card h2{margin:0 0 12px;font-size:17px;font-weight:700;color:var(--oc-text);letter-spacing:-.01em}
.card p{margin:0 0 14px;font-size:13.5px;color:var(--oc-text-2);line-height:1.65}
.card b{color:var(--oc-text);font-weight:600}

.linkrow{display:flex;gap:10px;align-items:center;margin-bottom:14px}
.tokenlink{display:flex;align-items:center;gap:8px;background:color-mix(in srgb,var(--oc-accent) 12%,transparent);border:1px solid color-mix(in srgb,var(--oc-accent) 35%,transparent);color:var(--oc-accent);border-radius:var(--oc-radius-sm);padding:10px 14px;font-size:13px;font-weight:650;text-decoration:none;transition:all .16s ease}
.tokenlink:hover{background:color-mix(in srgb,var(--oc-accent) 20%,transparent);border-color:var(--oc-accent)}
.tokenlink svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}

/* form */
label{display:block;font-size:12px;font-weight:600;color:var(--oc-text-2);margin:16px 0 6px;text-transform:uppercase;letter-spacing:.04em}
input,select{width:100%;background:var(--oc-bg-page);border:1px solid var(--oc-border);color:var(--oc-text);border-radius:var(--oc-radius-sm);padding:11px 14px;font-size:14px;min-height:44px;transition:border-color .16s ease,box-shadow .16s ease;font-family:inherit}
input.mono{font-family:var(--font-mono);font-size:13px}
input::placeholder{color:var(--oc-muted)}
input:focus-visible,select:focus-visible{border-color:var(--oc-accent);outline:2px solid var(--oc-focus);outline-offset:2px}
.err{color:var(--oc-bad);font-size:12.5px;line-height:1.5;margin:9px 0 0}

/* target choice */
.fieldset{margin:18px 0 0;padding:14px;border:1px solid var(--oc-border);border-radius:var(--oc-radius-sm);background:color-mix(in srgb,var(--oc-bg-surface) 85%,var(--oc-bg-page))}
.fieldset legend{font-size:11.5px;font-weight:600;color:var(--oc-muted);padding:0 6px;text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px}
.target{display:flex;align-items:center;gap:10px;border:1px solid var(--oc-border);border-radius:var(--oc-radius-sm);padding:12px 14px;margin:0 0 10px;cursor:pointer;transition:border-color .16s ease,background .16s ease}
.target:last-child{margin-bottom:0}
.target:hover{border-color:var(--oc-border-hover);background:color-mix(in srgb,var(--oc-bg-surface) 60%,var(--oc-bg-page))}
.target input{width:18px;height:18px;min-height:0;flex:none;margin-top:2px;accent-color:var(--oc-accent)}
.target .t{flex:1;min-width:0}
.target b{display:block;font-size:14px;color:var(--oc-text);font-weight:650;margin-bottom:2px}
.target span{font-size:12.5px;color:var(--oc-text-2);line-height:1.5}
.target input:checked + .t b{color:var(--oc-accent)}
.target input:checked{border-color:var(--oc-accent);background:var(--oc-accent)}

/* buttons */
.bar{display:flex;gap:10px;align-items:center;margin-top:22px;flex-wrap:wrap}
button{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:var(--oc-accent);color:var(--oc-accent-ink);border:1px solid transparent;border-radius:var(--oc-radius-sm);padding:10px 18px;min-height:44px;font:inherit;font-size:14px;font-weight:700;cursor:pointer;touch-action:manipulation;transition:background .16s ease,transform .14s ease}
button:hover{background:var(--oc-accent-hover)}
button:active{transform:scale(.99)}
button:disabled{opacity:.55;cursor:default;transform:none}
button.ghost{background:transparent;border-color:var(--oc-border);color:var(--oc-text-2)}
button.ghost:hover{border-color:var(--oc-border-hover);background:var(--oc-bg-elevated);color:var(--oc-text)}
button.secondary{background:transparent;border-color:var(--oc-border);color:var(--oc-text-2)}
button.secondary:hover{border-color:var(--oc-accent);color:var(--oc-accent)}

/* privacy */
.privacy{border:1px solid color-mix(in srgb,var(--oc-ok) 45%,transparent);background:color-mix(in srgb,var(--oc-ok) 8%,var(--oc-bg-surface));border-radius:var(--oc-radius-sm);padding:12px 14px;font-size:12.5px;color:var(--oc-ok);line-height:1.7;margin-top:14px}
.privacy.warnhost{border-color:color-mix(in srgb,var(--oc-warn) 45%,transparent);background:color-mix(in srgb,var(--oc-warn) 10%,var(--oc-bg-surface));color:var(--oc-warn)}
.privacy b{color:var(--oc-text);font-weight:600}

/* terminal */
.term{margin-top:16px;background:#0b0b0d;border:1px solid var(--oc-border);border-radius:var(--oc-radius-sm);overflow:hidden}
.termbar{display:flex;align-items:center;gap:10px;padding:9px 12px;border-bottom:1px solid var(--oc-border);background:#111114}
.tdots{display:flex;gap:6px}
.tdots i{width:8px;height:8px;border-radius:50%;background:#3a3a42;display:block}
.tdots i:nth-child(1){background:#ff5f56}.tdots i:nth-child(2){background:#ffbd2e}.tdots i:nth-child(3){background:#27c93f}
.termtitle{font-family:var(--font-mono);font-size:11.5px;color:var(--oc-muted);margin-left:8px}
.prog{flex:1;height:3px;background:#2a2a32;border-radius:999px;overflow:hidden;margin-left:12px}
.prog i{display:block;height:100%;width:0%;background:var(--oc-accent);border-radius:999px;transition:width .35s ease}
.termbody{font-family:var(--font-mono);font-size:12px;line-height:1.75;padding:12px 14px 14px;max-height:300px;overflow:auto;white-space:pre-wrap;word-break:break-word}
.tl{display:flex;gap:9px;padding:1px 0}
.ts{color:var(--oc-muted);font-variant-numeric:tabular-nums;flex:none}
.tm{flex:1;min-width:0}
.tl.cmd .tm{color:var(--oc-sea)}
.tl.ok .tm{color:var(--oc-ok)}
.tl.warn .tm{color:var(--oc-warn)}
.tl.bad .tm{color:var(--oc-bad)}
.cursor{display:inline-block;width:7px;height:14px;background:var(--oc-accent);vertical-align:-2px;margin-left:4px;animation:blink 1.1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}

/* result */
.result{margin-top:18px;border:1px solid color-mix(in srgb,var(--oc-ok) 45%,transparent);background:color-mix(in srgb,var(--oc-ok) 8%,var(--oc-bg-surface));border-radius:var(--oc-radius-sm);padding:18px}
.result h3{margin:0 0 12px;font-size:16px;color:var(--oc-ok);font-weight:700}
.result p{margin:0 0 12px;font-size:13.5px;color:var(--oc-text-2)}
.urlrow{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px}
.result a.panel{color:var(--oc-accent);font-weight:700;font-size:15px;word-break:break-all}
.result code{background:var(--oc-bg-page);border:1px solid var(--oc-border);border-radius:8px;padding:4px 10px;font-size:12.5px;font-family:var(--font-mono);color:var(--oc-text)}
.copy{margin-left:auto;background:transparent;border:1px solid var(--oc-border);color:var(--oc-text-2);border-radius:8px;padding:5px 11px;font-size:12px;cursor:pointer}
.copy:hover{border-color:var(--oc-accent);color:var(--oc-accent)}
.save{border:1px dashed var(--oc-border);border-radius:var(--oc-radius-sm);padding:14px;margin-top:12px;background:color-mix(in srgb,var(--oc-text) 4%,transparent)}
.save p{margin:0 0 8px;font-size:13px;color:var(--oc-text-2)}
.save code{background:var(--oc-bg-page);border:1px solid var(--oc-border);border-radius:8px;padding:3px 8px;font-size:12.5px;font-family:var(--font-mono);color:var(--oc-text)}

/* footer */
.foot{color:var(--oc-muted);font-size:11.5px;line-height:1.7;text-align:center;margin-top:26px;font-family:var(--font-mono)}
.foot a{color:var(--oc-muted);border-bottom:1px solid transparent}
.foot a:hover{border-bottom-color:currentColor}
.result .row{margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
</style></head><body><div class="wrap">
<header>
<a class="brand" href="#" aria-label="bve home"><span class="mark">🤿</span><div class="name">bve <span class="ver">wizard · v${VERSION}</span></div></a>
<button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch theme" title="Switch theme">🌙</button>
</header>

<p class="intro">Installs a personal panel into <b>your</b> Cloudflare account — Worker or Pages. About a minute, start to finish.</p>

<ol class="steps" id="steps">
<li data-step="1" class="on"><span class="n">1</span><span>Token</span></li>
<li data-step="2"><span class="n">2</span><span>Account</span></li>
<li data-step="3"><span class="n">3</span><span>Install</span></li>
</ol>
<div class="progress"><i id="progBar"></i></div>

<p class="privacy warnhost" id="hostNote" hidden></p>

<div class="card">
<div class="linkrow">
<h2>Cloudflare API token</h2>
<a class="tokenlink" id="tokenLink" href="${TOKEN_LINK_HREF}" target="_blank" rel="noopener">Get token ↗</a>
</div>
<p>Create a token in Cloudflare — permissions are pre-filled: <b>Workers Scripts · Edit</b>, <b>Workers KV Storage · Edit</b>, <b>Pages · Edit</b>. Give it access to <b>one account only</b>.</p>
<label for="token">API token</label>
<input id="token" class="mono" type="password" placeholder="Paste your Cloudflare API token" autocomplete="off" spellcheck="false">
<p class="err" id="tokenErr" hidden></p>
<div class="bar">
<button id="verifyBtn">Verify token</button>
<span class="mut" id="verifyMsg" style="font-size:12.5px;color:var(--oc-text-2)"></span>
</div>

<div id="accountBlock" hidden>
<label for="account">Account</label>
<select id="account"></select>
<fieldset class="fieldset">
<legend>Install as</legend>
<label class="target"><input type="radio" name="target" value="worker" checked><div class="t"><b>Worker</b><span>Panel at <i>panel.your-account.workers.dev</i> — classic, live in seconds.</span></div></label>
<label class="target"><input type="radio" name="target" value="pages"><div class="t"><b>Pages</b><span>Same panel on Cloudflare Pages.</span></div></label>
</fieldset>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px">
<div><label for="adminUser">Admin username</label><input id="adminUser" value="admin" autocomplete="off"></div>
<div><label for="adminPassword">Admin password</label><input id="adminPassword" type="text" placeholder="Leave empty — we generate one" autocomplete="off"></div>
</div>
<div class="bar">
<button id="installBtn">Install panel</button>
<span class="mut">Re-running updates the panel and keeps your settings.</span>
</div>
</div>
</div>

<div class="term" id="term" hidden>
<div class="termbar"><span class="tdots"><i></i><i></i><i></i></span><span class="termtitle">install log (live)</span><span class="prog"><i id="progBarT"></i></span></div>
<div class="termbody" id="termBody"></div>
</div>

<div id="result"></div>

<p class="foot">Personal panel · The wizard itself stores nothing — no tokens, no accounts, no logs. Your token is saved only in your own panel's KV, in your own account.</p>
</div><script>
(function(){var r=document.documentElement;var b=document.querySelector('[data-theme-toggle]');if(!b)return;b.addEventListener('click',function(){var t=r.dataset.theme==='light'?'dark':'light';r.dataset.theme=t;r.style.colorScheme=t;r.style.setProperty('--accent-swatch',t==='light'?'#b23a28':'#f5654a');b.textContent=t==='light'?'☀️':'🌙';try{localStorage.setItem('p-theme',t)}catch(e){}})})();

const $ = (id) => document.getElementById(id);
let verified = false;
let cursorEl = null;
let lastTm = null;
let progress = 0;
const PHASE_PROGRESS = [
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
function setProgress(done) { const bar = $('progBar'); const barT = $('progBarT'); const v = done ? 100 : Math.min(90, progress); if (bar) bar.style.width = v + '%'; if (barT) barT.style.width = v + '%'; }
function stamp() { return new Date().toLocaleTimeString('en-GB'); }
function showTerm() { $('term').hidden = false; }
function tline(text, cls) {
  if (cursorEl) { cursorEl.remove(); cursorEl = null; }
  const row = document.createElement('div');
  row.className = 'tl' + (cls ? ' ' + cls : '');
  const ts = document.createElement('span'); ts.className = 'ts'; ts.textContent = stamp();
  const tm = document.createElement('span'); tm.className = 'tm'; tm.textContent = text;
  row.appendChild(ts); row.appendChild(tm);
  const tb = $('termBody'); tb.appendChild(row);
  lastTm = tm;
  tb.scrollTop = tb.scrollHeight;
}
function busy(on) {
  if (cursorEl) { cursorEl.remove(); cursorEl = null; }
  if (on && lastTm) {
    cursorEl = document.createElement('span'); cursorEl.className = 'cursor';
    lastTm.appendChild(cursorEl);
    const tb = $('termBody'); tb.scrollTop = tb.scrollHeight;
  }
}
function setStep(n) {
  document.querySelectorAll('#steps li').forEach((li) => {
    const s = Number(li.getAttribute('data-step'));
    li.classList.toggle('done', s < n);
    li.classList.toggle('on', s === n);
    li.querySelector('.n').textContent = s < n ? '✓' : String(s);
  });
}
async function post(path, body) { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
function target() { const el = document.querySelector('input[name="target"]:checked'); return el ? el.value : 'worker'; }
function copyBtn(text) {
  const b = document.createElement('button');
  b.className = 'copy'; b.textContent = 'Copy';
  b.onclick = async () => { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1300); };
  return b;
}
(function buildTokenLink() {
  try {
    const hn = location.hostname;
    const shared = /\.(workers|pages)\.dev$/i.test(hn);
    const el = document.getElementById('hostNote');
    if (el) {
      el.textContent = shared
        ? 'Served from ' + hn + ' — a shared name. A custom domain keeps the wizard out of the common pool.'
        : 'Served from ' + hn + ' — your own domain.';
      if (shared) el.classList.add('warnhost');
      el.hidden = false;
    }
  } catch (_) {}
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
    $('tokenErr').textContent = 'That looks too short to be a Cloudflare API token — paste the full token.';
    $('tokenErr').hidden = false;
    return;
  }
  showTerm();
  setProgress(false);
  $('verifyBtn').disabled = true;
  tline('$ verify-token', 'cmd');
  busy(true);
  const started = Date.now();
  try {
    const r = await post('/api/verify', { token });
    busy(false);
    if (!r.ok) {
      tline('✗ ' + r.error, 'bad');
      $('tokenErr').textContent = 'Cloudflare rejected that token. Check permissions — full API message is in the log above.';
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

function showResult(r, secs) {
  const box = document.createElement('div');
  box.className = 'result';
  if (r.probeStatus !== undefined && r.probeStatus !== 200 && r.probeStatus !== 302) {
    setProgress(true);
    tline('⚠ panel uploaded but not answering (HTTP ' + r.probeStatus + ')', 'warn');
    const h = document.createElement('h3'); h.textContent = '⚠ Installed, but the panel is not answering';
    box.appendChild(h);
    const p = document.createElement('p'); p.className = 'mut'; p.style.margin = '8px 0 0';
    p.textContent = 'The code was uploaded, but the panel never answered. It may still come up in a minute — or re-run the wizard; your settings are kept.';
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
  const h = document.createElement('h3'); h.textContent = r.updated ? '✓ Updated — your panel is live' : '✓ Installed — your panel is live';
  box.appendChild(h);
  const row = document.createElement('div'); row.className = 'urlrow';
  const a = document.createElement('a'); a.className = 'panel'; a.href = r.panelUrl; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.panelUrl;
  row.appendChild(a); row.appendChild(copyBtn(r.panelUrl));
  box.appendChild(row);
  if (r.adminPassword) {
    const p = document.createElement('p'); p.style.margin = '14px 0 0'; p.style.fontSize = '14px';
    p.appendChild(document.createTextNode('Admin user '));
    const u = document.createElement('code'); u.textContent = r.adminUser; p.appendChild(u);
    p.appendChild(document.createTextNode(' · password '));
    const pw = document.createElement('code'); pw.textContent = r.adminPassword; p.appendChild(pw);
    p.appendChild(document.createTextNode(' ')); p.appendChild(copyBtn(r.adminPassword));
    box.appendChild(p);
    const note = document.createElement('p'); note.className = 'mut'; note.style.margin = '10px 0 0';
    note.textContent = 'Save this password now — it is shown only once. You can change it inside the panel.';
    box.appendChild(note);
  } else {
    const note = document.createElement('p'); note.className = 'mut'; note.style.margin = '10px 0 0';
    note.textContent = 'Update complete — your settings and credentials are unchanged.';
    box.appendChild(note);
    const rr = document.createElement('div'); rr.className = 'row';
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
      try { const j = await res.json(); if (j && j.error) msg = j.error; } catch {}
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
