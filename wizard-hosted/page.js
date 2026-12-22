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

const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg>';
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12.5 5 5L20 6.5"/></svg>';
const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 13.2A8.5 8.5 0 1 1 10.8 3a6.8 6.8 0 0 0 10.2 10.2Z"/></svg>';
const MARK = '<span aria-hidden="true">🤿</span>';
const FAVICON_LINKS = '<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=3"><link rel="shortcut icon" href="/favicon.svg?v=3"><link rel="apple-touch-icon" href="/favicon.svg?v=3">';

export const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="theme-color" content="#0b0b0d">
<title>install wizard</title>
${FAVICON_LINKS}
<meta name="description" content="Install a panel into your own Cloudflare account.">
<script>(function(){var r=document.documentElement;var t=null;try{t=localStorage.getItem('w-theme')}catch(e){}if(t!=='light'&&t!=='dark')t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';r.dataset.theme=t;r.style.colorScheme=t;})()</script>
<style>
:root,html[data-theme="dark"]{color-scheme:dark;
 --bg:#0b0b0d;--surface:#141418;--surface-2:#1a1a20;--field:#0f0f13;
 --ink:#ededf0;--ink-2:#a6a6b2;--ink-3:#77778a;
 --accent:#ff6b4a;--accent-2:#ffa726;--accent-ink:#12060a;
 --ok:#4fc8ae;--warn:#e8b23f;--bad:#f0654d;
 --line:#26262f;--line-2:#3a3a46;--ring:#ff6b4a80;--glow:rgba(255,107,74,.14);
 --glow-1:rgba(255,107,74,.24);--glow-2:rgba(255,167,38,.14);--glow-3:rgba(79,200,174,.10);
 --grid-op:.5;
 --dot:rgba(237,237,240,.14);--dot-acc:rgba(255,107,74,.42);
 --r:12px;--r-sm:9px;
 --sh:0 1px 0 rgba(255,255,255,.04) inset,0 20px 50px -34px rgba(0,0,0,.9);
 --font:"Inter",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,"Noto Sans",sans-serif,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji";
 --mono:ui-monospace,"SFMono-Regular","SF Mono","JetBrains Mono",Menlo,Consolas,"Liberation Mono",monospace;
}
html[data-theme="light"]{color-scheme:light;
 --bg:#f7f5f2;--surface:#ffffff;--surface-2:#f2eee9;--field:#fffdfb;
 --ink:#17171b;--ink-2:#4d4741;--ink-3:#7a736c;
 --accent:#ff5722;--accent-2:#fb8c00;--accent-ink:#fff;
 --ok:#0c6255;--warn:#8a5a00;--bad:#a72c12;
 --line:#e2dad2;--line-2:#cdc3b8;--ring:#ff572259;--glow:rgba(255,87,34,.10);
 --glow-1:rgba(255,87,34,.17);--glow-2:rgba(251,140,0,.13);--glow-3:rgba(12,98,85,.09);
 --grid-op:.62;
 --dot:rgba(23,23,27,.16);--dot-acc:rgba(255,87,34,.38);
 --sh:0 1px 0 rgba(255,255,255,.9) inset,0 18px 40px -34px rgba(30,18,10,.45);
}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
@media(prefers-reduced-motion:reduce){*,::before,::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
body{margin:0;font-family:var(--font);font-size:16px;line-height:1.6;color:var(--ink);background:var(--bg);background-image:radial-gradient(58% 42% at 50% -6%,var(--glow),transparent 72%);background-repeat:no-repeat;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;text-rendering:optimizeLegibility;overflow-x:hidden;min-height:100vh}
svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;display:block}
a{color:var(--accent);text-decoration:none}
h1,h2,h3{margin:0;letter-spacing:-.022em;line-height:1.2}
p{margin:0}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:8px}
::selection{background:color-mix(in srgb,var(--accent) 30%,transparent)}

/* centred column */
.wrap{position:relative;z-index:1;max-width:560px;margin:0 auto;padding:30px 18px 52px}

/* backdrop — fixed, decorative only, no images to load */
.bg{position:fixed;inset:0;z-index:0;overflow:hidden;pointer-events:none}
.bg>*{position:absolute;display:block}
.bg .dots{inset:-30px;background-image:radial-gradient(circle,var(--dot) 1.4px,transparent 2px);background-size:24px 24px;opacity:1;-webkit-mask-image:linear-gradient(to bottom,#000 65%,transparent);mask-image:linear-gradient(to bottom,#000 65%,transparent);animation:bgDots 34s linear infinite;will-change:transform;backface-visibility:hidden;transform:translateZ(0)}
.bg .dots2{inset:-90px;background-image:radial-gradient(circle,var(--dot-acc) 2px,transparent 2.8px);background-size:72px 72px;opacity:.6;-webkit-mask-image:linear-gradient(to bottom,#000 55%,transparent);mask-image:linear-gradient(to bottom,#000 55%,transparent);animation:bgDotsAcc 44s linear infinite reverse;will-change:transform;backface-visibility:hidden;transform:translateZ(0)}
@keyframes bgDots{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,-24px,0)}}
@keyframes bgDotsAcc{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,-72px,0)}}
@keyframes bgDrift1{from{transform:translate3d(-50%,0,0) scale(1)}to{transform:translate3d(-47%,4vmax,0) scale(1.1)}}
@keyframes bgDrift2{from{transform:translate3d(0,0,0) scale(1)}to{transform:translate3d(-7vmax,5vmax,0) scale(1.1)}}
@keyframes bgDrift3{from{transform:translate3d(0,0,0) scale(1)}to{transform:translate3d(6vmax,-4vmax,0) scale(1.08)}}
@media(max-width:720px){.bg .dots2{animation:none}}
@media(prefers-reduced-motion:reduce){.bg .dots,.bg .dots2{animation:none!important}}

/* header */
header{display:flex;align-items:center;gap:10px;margin-bottom:6px}
.mark{width:28px;height:28px;color:var(--accent);flex:none}
.name{display:flex;align-items:baseline;gap:7px;font-weight:700;font-size:15px;letter-spacing:-.02em}
.hlink{margin-left:auto;display:inline-flex;align-items:center;gap:5px;min-height:38px;padding:0 13px;font-size:12.5px;font-weight:700;color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 42%,transparent);border-radius:999px;background:color-mix(in srgb,var(--accent) 10%,transparent);transition:background .16s,border-color .16s}
.hlink:hover{text-decoration:none;background:color-mix(in srgb,var(--accent) 18%,transparent);border-color:var(--accent)}
.hlink svg{width:13px;height:13px;flex:none}
@media(max-width:400px){.hlink{padding:0 10px;font-size:12px}}
.ver{font-family:var(--mono);font-size:11px;font-weight:600;color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);border-radius:999px;padding:1px 7px}
.theme{margin-left:8px;width:38px;height:38px;display:grid;place-items:center;background:none;border:1px solid var(--line);border-radius:var(--r-sm);color:var(--ink-2);cursor:pointer;padding:0;transition:color .16s,border-color .16s}
.theme:hover{color:var(--accent);border-color:var(--accent)}
.theme svg{width:17px;height:17px}
html[data-theme="light"] .i-moon{display:none}
html[data-theme="dark"] .i-sun{display:none}

.intro{font-size:14px;color:var(--ink-2);margin-top:12px;max-width:44ch}
.intro b{color:var(--ink);font-weight:650}

/* steps — one line */
.steps{display:flex;align-items:center;gap:9px;margin:20px 0 18px;padding:0;list-style:none;flex-wrap:wrap}
.steps li{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:650;color:var(--ink-3)}
.steps li:not(:last-child)::after{content:"";width:14px;height:1px;background:var(--line);margin-left:3px}
.steps .n{width:23px;height:23px;border-radius:7px;display:grid;place-items:center;border:1px solid var(--line);font-family:var(--mono);font-size:12px;font-weight:700;color:var(--ink-3);flex:none;transition:color .2s,border-color .2s,background .2s}
.steps li.on{color:var(--accent)}
.steps li.on .n{color:var(--accent);border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
.steps li.done{color:var(--ink-2)}
.steps li.done .n{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 55%,transparent)}
.steps li.done .n svg{width:11px;height:11px}

/* card */
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:20px;box-shadow:var(--sh)}
.head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.head h2{font-size:14.5px;font-weight:700}
/* token action — text only, no fill */
.tokenlink{display:inline-flex;align-items:center;gap:5px;background:none;border:0;border-radius:0;padding:10px 0;min-height:44px;color:var(--accent);font-size:13px;font-weight:700;text-decoration:none;transition:color .16s,gap .16s}
.tokenlink:hover{color:var(--accent-2);gap:9px;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px}
.tokenlink svg{width:13px;height:13px;flex:none}

.card p.note{font-size:13.5px;color:var(--ink-2);line-height:1.6;margin-top:8px;max-width:60ch}
.card p.note b{color:var(--ink);font-weight:650}

/* fields */
.field{margin-top:16px}
label{display:block;font-size:11.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-3);margin-bottom:6px}
input,select{width:100%;min-height:44px;padding:10px 13px;font:inherit;font-size:14px;color:var(--ink);background:var(--field);border:1px solid var(--line);border-radius:var(--r-sm);transition:border-color .16s}
input::placeholder{color:var(--ink-3)}
input:hover,select:hover{border-color:var(--line-2)}
input:focus-visible,select:focus-visible{border-color:var(--accent);outline:2px solid var(--ring);outline-offset:1px}
input.mono{font-family:var(--mono);font-size:13px}
.hint{font-size:12px;color:var(--ink-3);margin-top:6px}
.err{color:var(--bad);font-size:12.5px;margin-top:8px;line-height:1.5}

fieldset{border:1px solid var(--line);border-radius:var(--r-sm);padding:5px;margin:16px 0 0;background:var(--field)}
legend{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-3);padding:0 6px;margin-left:5px}
.opt{display:flex;gap:10px;align-items:flex-start;padding:11px 12px;border-radius:7px;cursor:pointer;transition:background .15s}
.opt:hover{background:var(--surface-2)}
.opt input{width:16px;height:16px;min-height:0;flex:none;margin:3px 0 0;accent-color:var(--accent);cursor:pointer}
.opt b{display:block;font-size:13.5px;font-weight:650;color:var(--ink)}
.opt small{display:block;font-size:12px;color:var(--ink-2);line-height:1.45;margin-top:1px}
.opt input:checked ~ .t b{color:var(--accent)}

.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}
.actions{display:flex;align-items:center;gap:11px;flex-wrap:wrap;margin-top:18px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 20px;font:inherit;font-size:14px;font-weight:700;color:var(--accent-ink);background:var(--accent);border:1px solid transparent;border-radius:var(--r-sm);cursor:pointer;transition:background .16s,opacity .16s,transform .12s,box-shadow .16s}
.btn:hover:not(:disabled){background:color-mix(in srgb,var(--accent) 88%,#000);box-shadow:0 6px 20px -8px var(--accent)}
.btn:active:not(:disabled){transform:translateY(1px)}
.btn:disabled{opacity:.55;cursor:not-allowed}
.btn.loading::before{content:'';width:13px;height:13px;margin-right:9px;flex:none;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin .7s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.btn.ghost{background:none;color:var(--ink-2);border-color:var(--line)}
.btn.ghost:hover{color:var(--ink);border-color:var(--line-2);background:var(--surface-2)}
.status{font-size:12.5px;font-weight:600;color:var(--ink-3)}

/* terminal */
.term{margin-top:16px;background:#08080a;border:1px solid var(--line);border-radius:var(--r-sm);overflow:hidden}
html[data-theme="light"] .term{background:#14141a}
.term-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid #1e1e28}
.dots{display:flex;gap:5px}
.dots i{width:7px;height:7px;border-radius:50%;display:block}
.dots i:nth-child(1){background:#ff5f56}.dots i:nth-child(2){background:#ffbd2e}.dots i:nth-child(3){background:#27c93f}
.term-title{font-family:var(--mono);font-size:11px;color:#6d6d7c}
.term-body{font-family:var(--mono);font-size:12px;line-height:1.75;padding:11px 13px 14px;max-height:260px;overflow:auto;white-space:pre-wrap;word-break:break-word}
.line{display:flex;gap:8px}
.ts{color:#5a5a6a;flex:none;font-variant-numeric:tabular-nums}
.tm{flex:1;min-width:0;color:#b9b9c6}
.line.cmd .tm{color:#5fd3bb}
.line.ok .tm{color:#63d6a2}
.line.warn .tm{color:#e8b23f}
.line.bad .tm{color:#f0654d}
.caret{display:inline-block;width:6px;height:12px;background:#f5654a;vertical-align:-2px;margin-left:3px;animation:blink 1.1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}

/* result */
.result{margin-top:16px;border:1px solid color-mix(in srgb,var(--ok) 45%,transparent);background:color-mix(in srgb,var(--ok) 7%,var(--surface));border-radius:var(--r-sm);padding:16px}
.result.bad{border-color:color-mix(in srgb,var(--warn) 45%,transparent);background:color-mix(in srgb,var(--warn) 7%,var(--surface))}
.result.bad h3 svg{color:var(--warn)}
.result h3{font-size:14.5px;font-weight:750;display:flex;align-items:center;gap:7px}
.result h3 svg{width:16px;height:16px;color:var(--ok);flex:none}
.result p{font-size:13px;color:var(--ink-2);margin-top:9px;line-height:1.6}
.url{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:12px}
.url a{font-weight:700;font-size:14px;word-break:break-all}
.creds{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px;font-size:13px}
.creds .k{color:var(--ink-3);font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase}
.result code{font-family:var(--mono);font-size:12.5px;background:var(--field);border:1px solid var(--line);border-radius:6px;padding:3px 8px;color:var(--ink);word-break:break-all}
.copy{background:none;border:1px solid var(--line);color:var(--ink-2);border-radius:6px;padding:6px 10px;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;min-height:30px;transition:color .15s,border-color .15s}
.copy:hover{color:var(--accent);border-color:var(--accent)}
.copy:active{transform:translateY(1px)}
@media(prefers-reduced-motion:reduce){.btn.loading::before{animation:none;opacity:.55}}

.foot{margin-top:22px;font-size:11.5px;color:var(--ink-3);line-height:1.7}
.footlink{display:inline-flex;align-items:center;gap:6px;margin-top:12px;min-height:40px;padding:0 14px;font-size:12.5px;font-weight:700;color:var(--ink);background:var(--surface);border:1px solid var(--line-2);border-radius:var(--r-sm);transition:border-color .16s,color .16s}
.footlink:hover{text-decoration:none;color:var(--accent);border-color:var(--accent)}
.footlink svg{width:13px;height:13px;flex:none}

@media(max-width:560px){
 .wrap{padding:22px 15px 44px}
 .grid2{grid-template-columns:1fr}
 .card{padding:17px}
}
</style></head><body><div class="bg" aria-hidden="true"><i class="dots"></i><i class="dots2"></i></div><div class="wrap">
<header>
<span class="mark">${MARK}</span>
<span class="name">install wizard <span class="ver">v${VERSION}</span></span>
<a class="hlink" href="/docs" target="_blank" rel="noopener noreferrer">Docs &amp; guides${ARROW}</a>
<button type="button" class="theme" data-theme-toggle aria-label="Switch colour theme" title="Switch theme">
<span class="i-moon">${MOON}</span><span class="i-sun">${SUN}</span>
</button>
</header>

<p class="intro">Installs a panel into <b>your own</b> Cloudflare account — Worker or Pages, about a minute.</p>

<ol class="steps" id="steps">
<li data-step="1" class="on"><span class="n">1</span><span>Token</span></li>
<li data-step="2"><span class="n">2</span><span>Account</span></li>
<li data-step="3"><span class="n">3</span><span>Install</span></li>
</ol>

<div class="card">
<div class="head">
<h2>Cloudflare API token</h2>
<a class="tokenlink" id="tokenLink" href="${TOKEN_LINK_HREF}" target="_blank" rel="noopener noreferrer">Get token ${ARROW}</a>
</div>
<p class="note">Permissions are pre-filled: <b>Workers Scripts · Edit</b>, <b>Workers KV Storage · Edit</b>, <b>Pages · Edit</b>. Give the token access to <b>one account only</b>.</p>

<div class="field">
<label for="token">API token</label>
<input id="token" class="mono" type="password" placeholder="Paste the token" autocomplete="off" spellcheck="false">
<p class="hint">Used once for this install. Never logged, never stored here.</p>
<p class="err" id="tokenErr" hidden role="alert"></p>
</div>
<div class="actions">
<button class="btn" id="verifyBtn" type="button">Verify token</button>
<span class="status" id="verifyMsg" aria-live="polite"></span>
</div>

<div id="accountBlock" hidden>
<div class="field">
<label for="account">Account</label>
<select id="account"></select>
</div>
<fieldset>
<legend>Install as</legend>
<label class="opt"><input type="radio" name="target" value="worker" checked><span class="t"><b>Worker</b><small>Live in seconds.</small></span></label>
<label class="opt"><input type="radio" name="target" value="pages"><span class="t"><b>Pages</b><small>The same panel on Pages.</small></span></label>
</fieldset>
<div class="grid2">
<div><label for="adminUser">Admin username</label><input id="adminUser" value="admin" autocomplete="off"></div>
<div><label for="adminPassword">Admin password</label><input id="adminPassword" type="text" placeholder="Leave empty to generate" autocomplete="off"></div>
</div>
<div class="actions">
<button class="btn" id="installBtn" type="button">Install panel</button>
</div>
</div>

<div class="term" id="term" hidden>
<div class="term-bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="term-title">install log</span></div>
<div class="term-body" id="termBody" role="log" aria-live="polite" aria-label="Install log"></div>
</div>

<div id="result" aria-live="polite"></div>
</div>

<p class="foot">Personal panel · The wizard itself stores nothing — no tokens, no accounts, no logs. Your token is saved only in your own panel's storage, in your own account.<br>The only thing this page keeps in your browser is your theme choice.<br><a class="footlink" href="/docs" target="_blank" rel="noopener noreferrer">Guides, FAQ &amp; docs${ARROW}</a></p>
</div><script>
(function(){var r=document.documentElement;var b=document.querySelector('[data-theme-toggle]');if(!b)return;
b.addEventListener('click',function(){var t=r.dataset.theme==='light'?'dark':'light';r.dataset.theme=t;r.style.colorScheme=t;try{localStorage.setItem('w-theme',t)}catch(e){}});})();

const $ = (id) => document.getElementById(id);
const ICON_TICK = ${JSON.stringify(TICK)};
let verified = false;
let cursorEl = null;
let lastTm = null;

function stamp() { return new Date().toLocaleTimeString('en-GB'); }
function showTerm() { $('term').hidden = false; }
function tline(text, cls) {
  if (cursorEl) { cursorEl.remove(); cursorEl = null; }
  const row = document.createElement('div');
  row.className = 'line' + (cls ? ' ' + cls : '');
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
    cursorEl = document.createElement('span'); cursorEl.className = 'caret';
    lastTm.appendChild(cursorEl);
    const tb = $('termBody'); tb.scrollTop = tb.scrollHeight;
  }
}
function pending(btn, on, label) {
  if (on) {
    btn.dataset.label = btn.textContent;
    btn.textContent = label;
    btn.classList.add('loading');
    btn.disabled = true;
  } else {
    if (btn.dataset.label) btn.textContent = btn.dataset.label;
    btn.classList.remove('loading');
    btn.disabled = false;
  }
}
function setStep(n) {
  document.querySelectorAll('#steps li').forEach((li) => {
    const s = Number(li.getAttribute('data-step'));
    const done = s < n, on = s === n;
    li.classList.toggle('done', done);
    li.classList.toggle('on', on);
    const num = li.querySelector('.n');
    if (!num) return;
    if (done) { num.innerHTML = ICON_TICK; } else { num.textContent = String(s); }
  });
}
async function post(path, body) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 30000);
  let r;
  try { r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal }); }
  catch (e) { throw new Error(e && e.name === 'AbortError' ? 'request timed out after 30s' : (e && e.message ? e.message : 'network error')); }
  finally { clearTimeout(timer); }
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch (_) {}
  if (!data || typeof data !== 'object') throw new Error('HTTP ' + r.status + ' — the server did not answer with JSON');
  return data;
}
function target() { const el = document.querySelector('input[name="target"]:checked'); return el ? el.value : 'worker'; }
function copyBtn(text) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'copy'; b.textContent = 'Copy';
  b.onclick = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {
      try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (_) {}
    }
    b.textContent = ok ? 'Copied' : 'Copy failed';
    setTimeout(() => { b.textContent = 'Copy'; }, 1400);
  };
  return b;
}

(function buildTokenLink() {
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
  $('tokenErr').hidden = true;
  if (!verified) return;
  verified = false;
  $('accountBlock').hidden = true;
  $('verifyMsg').textContent = '';
  setStep(1);
});
$('token').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); if (!$('verifyBtn').disabled) $('verifyBtn').click(); }
});

$('verifyBtn').onclick = async () => {
  const token = $('token').value.trim();
  $('tokenErr').hidden = true;
  if (token.length < 10) {
    $('tokenErr').textContent = 'That looks too short to be a Cloudflare API token — paste the full value.';
    $('tokenErr').hidden = false;
    return;
  }
  showTerm();
  pending($('verifyBtn'), true, 'Verifying\u2026');
  tline('$ verify-token', 'cmd');
  busy(true);
  const started = Date.now();
  try {
    let r;
    try { r = await post('/api/verify', { token }); }
    catch (netErr) { busy(false); tline('✗ network error: ' + netErr.message, 'bad'); return; }
    busy(false);
    if ($('token').value.trim() !== token) return; // the field changed while we waited — ignore this answer
    if (!r.ok) {
      tline('✗ ' + r.error, 'bad');
      $('tokenErr').textContent = 'Cloudflare rejected that token. Check the permissions — the full message is in the log.';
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
    try { setStep(2); } catch (_) {}
  } catch (e) {
    busy(false);
    tline('✗ ' + e.message, 'bad');
  } finally {
    pending($('verifyBtn'), false);
  }
};

function showResult(r, secs) {
  const box = document.createElement('div');
  box.className = 'result';
  if (r.probeStatus !== undefined && r.probeStatus !== 200 && r.probeStatus !== 302) {
    tline('⚠ panel uploaded but not answering (HTTP ' + r.probeStatus + ')', 'warn');
    box.classList.add('bad');
    const h = document.createElement('h3'); h.textContent = 'Installed, but the panel is not answering';
    box.appendChild(h);
    const p = document.createElement('p');
    p.textContent = 'The code was uploaded, but the panel never answered. It may come up shortly — or re-run the wizard; your settings are kept.';
    box.appendChild(p);
    const row = document.createElement('div'); row.className = 'url';
    const a = document.createElement('a'); a.href = r.panelUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = r.panelUrl;
    row.appendChild(a); row.appendChild(copyBtn(r.panelUrl));
    box.appendChild(row);
    $('result').innerHTML = '';
    $('result').appendChild(box);
    box.scrollIntoView({ block: 'nearest' });
    return;
  }
  tline('✓ panel is live (' + secs + 's)', 'ok');
  tline('  ' + r.panelUrl, 'ok');
  const h = document.createElement('h3');
  h.innerHTML = ICON_TICK;
  h.appendChild(document.createTextNode(r.updated ? 'Updated — your panel is live' : 'Installed — your panel is live'));
  box.appendChild(h);
  const row = document.createElement('div'); row.className = 'url';
  const a = document.createElement('a'); a.href = r.panelUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = r.panelUrl;
  row.appendChild(a); row.appendChild(copyBtn(r.panelUrl));
  box.appendChild(row);
  if (r.adminPassword) {
    const c = document.createElement('div'); c.className = 'creds';
    const ku = document.createElement('span'); ku.className = 'k'; ku.textContent = 'User';
    const cu = document.createElement('code'); cu.textContent = r.adminUser;
    const kp = document.createElement('span'); kp.className = 'k'; kp.textContent = 'Password';
    const cp = document.createElement('code'); cp.textContent = r.adminPassword;
    c.appendChild(ku); c.appendChild(cu); c.appendChild(kp); c.appendChild(cp); c.appendChild(copyBtn(r.adminPassword));
    box.appendChild(c);
    const note = document.createElement('p');
    note.textContent = 'Save this password now — it is shown only once. You can change it inside the panel.';
    box.appendChild(note);
  } else {
    const note = document.createElement('p');
    note.textContent = 'Update complete — your settings and credentials are unchanged.';
    box.appendChild(note);
    const rr = document.createElement('div'); rr.className = 'actions';
    const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'btn ghost'; rb.textContent = 'Reset panel password';
    const rm = document.createElement('span'); rm.className = 'status';
    rb.onclick = async () => {
      rb.disabled = true; rm.textContent = 'resetting…';
      try {
        const res = await post('/api/reset-password', { token: $('token').value.trim(), accountId: $('account').value });
        if (!res.ok) { rm.textContent = res.error || 'reset failed'; rb.disabled = false; return; }
        const c = document.createElement('div'); c.className = 'creds';
        const ku = document.createElement('span'); ku.className = 'k'; ku.textContent = 'User';
        const cu = document.createElement('code'); cu.textContent = res.adminUser;
        const kp = document.createElement('span'); kp.className = 'k'; kp.textContent = 'New password';
        const cc = document.createElement('code'); cc.textContent = res.adminPassword;
        c.appendChild(ku); c.appendChild(cu); c.appendChild(kp); c.appendChild(cc); c.appendChild(copyBtn(res.adminPassword));
        box.appendChild(c);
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
  pending($('installBtn'), true, 'Installing\u2026');
  $('verifyBtn').disabled = true;
  tline('$ install --target ' + t, 'cmd');
  busy(true);
  const started = Date.now();
  try {
    const res = await fetch('/api/install', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: $('token').value.trim(), accountId: $('account').value, accountName: $('account').selectedOptions[0] ? $('account').selectedOptions[0].textContent : '', target: t, adminUser: $('adminUser').value, adminPassword: $('adminPassword').value }) });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('ndjson')) {
      busy(false);
      let msg = 'install request failed (HTTP ' + res.status + ')';
      try { const j = await res.json(); if (j && j.error) msg = j.error; } catch (e) {}
      tline('✗ ' + msg, 'bad');
      return;
    }
    if (!res.body || !res.body.getReader) {
      const text = await res.text();
      busy(false);
      text.split('\\n').filter(Boolean).forEach((line) => { try { const ev = JSON.parse(line); if (ev.type === 'log') tline('▸ ' + ev.msg); } catch (e) {} });
      throw new Error('streaming not supported by this browser — install state unknown, check your Cloudflare dashboard');
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let done = false;
    const handle = (ev) => {
      if (ev.type === 'log') { busy(false); tline('▸ ' + ev.msg, /probe failed|not answering|unavailable/i.test(ev.msg) ? 'warn' : ''); busy(true); }
      else if (ev.type === 'result') { busy(false); showResult(ev, ((Date.now() - started) / 1000).toFixed(1)); done = true; }
      else if (ev.type === 'error') { busy(false); tline('✗ ' + ev.error, 'bad'); done = true; }
    };
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += decoder.decode(chunk.value, { stream: true });
      const lines = buf.split('\\n');
      buf = lines.pop();
      lines.filter(Boolean).forEach((line) => { try { handle(JSON.parse(line)); } catch (e) {} });
    }
    buf += decoder.decode();
    if (buf.trim()) { try { handle(JSON.parse(buf)); } catch (e) { tline('⚠ unreadable log line from the server', 'warn'); } }
    if (!done) { busy(false); tline('✗ the connection closed before the install finished — check your Cloudflare dashboard before retrying.', 'bad'); }
  } catch (e) {
    busy(false);
    tline('✗ ' + e.message, 'bad');
  } finally {
    pending($('installBtn'), false);
    $('verifyBtn').disabled = false;
  }
};
</script></body></html>`;
