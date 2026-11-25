// bve hosted wizard — install page. Agent: Rick
//
// v1.3.0 redesign (design skills pass — see CHANGELOG): deep-sea token
// system shared with the panel, a real 3-step rail (token → account →
// install), a BPB-style quick token link with a micro-guide, and a
// terminal console that renders the installer's own NDJSON log events
// as they complete. Nothing in the console is simulated: every line is
// a server log call or a labelled client action.
import { VERSION } from '../src/config.js';

// Pre-filled Cloudflare token-template URL (v1.4.0 D), built once here
// so the static href below already carries the pre-fill — the inline
// script rewrites it to the identical URL, so the link works with JS
// disabled too. The href is &amp;-escaped for the HTML attribute; the
// parsed URL is identical either way.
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
  url.searchParams.set('name', 'bve-wizard');
  return url.toString();
})();
const TOKEN_LINK_HREF = TOKEN_LINK_URL.replace(/&/g, '&amp;');

export const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>🪼 bve — install wizard</title>
<meta name="description" content="Install the 🪼 bve personal panel into your own Cloudflare account — as a Worker or a Pages project.">
<style>
:root{--bg:#070d18;--card:#0d1930;--card2:#0a1428;--line:#1d2f4d;--line2:#2a4470;--txt:#e9f1fb;--mut:#93a7c4;--mut2:#5f7492;--acc:#35c4b5;--acc2:#2aa79a;--accink:#03211d;--sea:#a8dadc;--ok:#7ee2a8;--warn:#f5c169;--bad:#f28b7d;--term:#05090f}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;color:var(--txt);min-height:100vh;-webkit-font-smoothing:antialiased;
background:
radial-gradient(900px 420px at 50% -140px,#0d2b33 0%,var(--bg) 60%),
radial-gradient(700px 400px at 90% 110%,#0a1a2e 0%,transparent 60%)}
.wrap{max-width:700px;margin:0 auto;padding:34px 16px 48px}
header{display:flex;gap:15px;align-items:flex-start}
.badge{width:56px;height:56px;flex:none;border-radius:17px;background:linear-gradient(145deg,#134741,#0c1e3a);border:1px solid var(--line2);display:flex;align-items:center;justify-content:center;font-size:31px;box-shadow:0 0 34px #35c4b526, inset 0 1px 0 #ffffff14}
.logo{font-size:33px;font-weight:800;letter-spacing:.3px;line-height:1.05}
.logo .dot{color:var(--acc)}
.logo .wiz{font-size:19px;font-weight:600;color:var(--mut);letter-spacing:0}
.ver{display:inline-block;font-size:12px;font-weight:700;color:var(--acc);border:1px solid #35c4b555;background:#35c4b514;border-radius:999px;padding:3px 10px;vertical-align:middle;margin-inline-start:9px;font-variant-numeric:tabular-nums}
.lede{margin:7px 0 0;color:var(--mut);font-size:14.5px;line-height:1.55;text-wrap:pretty;max-width:52ch}
.steps{display:flex;list-style:none;margin:26px 0 16px;padding:0;gap:0}
.steps li{flex:1;display:flex;align-items:center;gap:9px;color:var(--mut2);font-size:13.5px;font-weight:600;position:relative}
.steps li:not(:last-child)::after{content:'';flex:1;height:1px;background:var(--line);margin:0 10px}
.steps i{width:26px;height:26px;flex:none;border-radius:50%;border:1px solid var(--line2);display:flex;align-items:center;justify-content:center;font-style:normal;font-size:12.5px;font-variant-numeric:tabular-nums;color:var(--mut)}
.steps li.on{color:var(--txt)}
.steps li.on i{border-color:var(--acc);color:var(--acc);box-shadow:0 0 0 3px #35c4b522}
.steps li.done{color:var(--mut)}
.steps li.done i{background:var(--acc);border-color:var(--acc);color:var(--accink)}
.card{background:linear-gradient(180deg,var(--card),var(--card2));border:1px solid var(--line);border-radius:18px;padding:22px;box-shadow:inset 0 1px 0 #ffffff0a, 0 12px 32px #00000030}
h2{font-size:16.5px;margin:0;text-wrap:balance}
.tokhead{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.tokenlink{background:#35c4b514;border:1px solid #35c4b555;color:var(--acc);border-radius:9px;padding:8px 13px;font-size:13.5px;font-weight:700;text-decoration:none;transition:background-color .15s ease,transform .1s ease}
.tokenlink:hover{background:#35c4b526}
.tokenlink:active{transform:scale(.96)}
.hint{color:var(--mut);font-size:13.5px;line-height:1.6;margin:10px 0 0}
.hint b{color:var(--txt);font-weight:600}
label{font-size:13px;color:var(--mut);display:block;margin:14px 0 6px;font-weight:600}
input,select{width:100%;background:#081120;border:1px solid var(--line);color:var(--txt);border-radius:10px;padding:11px 12px;font-size:14px}
input.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}
input:focus,select:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px #35c4b52b}
:focus-visible{outline:2px solid var(--sea);outline-offset:2px}
.field-err{color:var(--bad);font-size:13px;line-height:1.5;margin:8px 0 0}
.privacy{border:1px solid #1d4d3a;background:#081a12;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.55;color:#b9e8cd;margin:14px 0 0}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:16px}
button{background:var(--acc);color:var(--accink);border:0;border-radius:10px;padding:11px 19px;font-size:14.5px;font-weight:700;cursor:pointer;transition:background-color .15s ease,transform .1s ease}
button:hover{background:var(--acc2)}
button:active{transform:scale(.96)}
button:disabled{opacity:.45;cursor:default;transform:none}
button.ghost{background:transparent;border:1px solid var(--line2);color:var(--txt);font-weight:600}
button.ghost:hover{border-color:var(--acc);background:#35c4b50d}
.mut{color:var(--mut);font-size:13px}
fieldset.targets{border:0;padding:0;margin:16px 0 0}
fieldset.targets legend{font-size:13px;color:var(--mut);font-weight:600;padding:0;margin-bottom:8px}
.target{display:flex;gap:11px;align-items:flex-start;border:1px solid var(--line);border-radius:12px;padding:12px 13px;margin:0 0 9px;cursor:pointer;transition:border-color .15s ease,background-color .15s ease}
.target:hover{border-color:var(--line2)}
.target:has(input:checked){border-color:var(--acc);background:#35c4b50d}
.target input{width:auto;margin-top:3px;accent-color:var(--acc)}
.target b{font-size:14.5px}
.target span{display:block;color:var(--mut);font-size:12.5px;margin-top:2px;line-height:1.5}
.target span i{font-style:normal;color:var(--sea)}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media(max-width:560px){.grid2{grid-template-columns:1fr}}
.term{margin-top:20px;background:var(--term);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.termbar{display:flex;align-items:center;gap:10px;padding:9px 13px;border-bottom:1px solid #101d33;background:#081120}
.tdots{display:flex;gap:6px}
.tdots i{width:10px;height:10px;border-radius:50%;background:#22385c;display:block}
.tdots i:first-child{background:#3d5a85}
.termtitle{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;color:var(--mut2)}
.prog{flex:1;height:3px;background:#101d33;border-radius:999px;overflow:hidden}
.prog i{display:block;height:100%;width:0%;background:var(--acc);border-radius:999px;transition:width .3s ease}
.termbody{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.5;padding:10px 12px;max-height:320px;overflow:auto;white-space:pre-wrap;word-break:break-word}
.tl{display:flex;gap:9px;padding:1px 0}
.ts{color:var(--mut2);font-variant-numeric:tabular-nums;flex:none}
.tm{flex:1;min-width:0}
.tl.cmd .tm{color:var(--sea)}
.tl.ok .tm{color:var(--ok)}
.tl.warn .tm{color:var(--warn)}
.tl.bad .tm{color:var(--bad)}
.cursor{display:inline-block;width:7px;height:13px;background:var(--acc);vertical-align:-2px;margin-inline-start:4px;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion: reduce){.cursor{animation:none}button,.tokenlink,.target{transition:none}}
.result{margin-top:20px;border:1px solid #1d4d3a;background:#081a12;border-radius:12px;padding:16px}
.result h3{margin:0 0 6px;font-size:16px;color:var(--ok)}
.result .urlrow{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-top:8px}
.result a.panel{color:var(--sea);font-weight:700;font-size:16.5px;word-break:break-all}
.result code{background:#0a2417;border:1px solid #1d4d3a;border-radius:7px;padding:3px 8px;font-size:13px}
.foot{color:var(--mut2);font-size:12.5px;line-height:1.6;text-align:center;margin-top:18px}
</style></head><body><div class="wrap">
<header>
<div class="badge">🪼</div>
<div>
<div class="logo">bve<span class="dot">.</span> <span class="wiz">wizard</span><span class="ver">v${VERSION}</span></div>
<p class="lede">Installs your personal 🪼 bve panel into <b>one</b> Cloudflare account — yours — as a Worker or a Pages project. This wizard installs <b>bve v${VERSION}</b> (the version this page runs). About a minute, start to finish.</p>
</div>
</header>

<ol class="steps" id="steps">
<li data-step="1" class="on"><i>1</i><span>Token</span></li>
<li data-step="2"><i>2</i><span>Account &amp; target</span></li>
<li data-step="3"><i>3</i><span>Install</span></li>
</ol>

<div class="card">
<div class="tokhead">
<h2>Cloudflare API token</h2>
<a class="tokenlink" id="tokenLink" href="${TOKEN_LINK_HREF}" target="_blank" rel="noopener">Get a token — permissions pre-filled ↗</a>
</div>
<p class="hint">Click the link — the permissions are already filled in (Workers Scripts · Edit, Workers KV Storage · Edit, Cloudflare Pages · Edit) and the token is named <b>bve-wizard</b>. Narrow <b>Account Resources</b> to your one account, <b>Continue to summary → Create Token</b>, copy the token — Cloudflare shows it only once — and paste it here.</p>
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
<label class="target"><input type="radio" name="target" value="worker" checked><div><b>Worker</b><span>Panel at <i>bve.you.workers.dev</i> — the classic setup, live in seconds.</span></div></label>
<label class="target"><input type="radio" name="target" value="pages"><div><b>Pages</b><span>Panel at <i>bve.pages.dev</i> — the same panel on Cloudflare Pages hosting.</span></div></label>
</fieldset>
<div class="grid2">
<div><label for="adminUser">Admin username (fresh install)</label><input id="adminUser" value="admin" autocomplete="off"></div>
<div><label for="adminPassword">Admin password (fresh install)</label><input id="adminPassword" type="text" placeholder="Leave empty — we generate a strong one" autocomplete="off"></div>
</div>
<div class="row"><button id="installBtn">Install bve</button><span class="mut">Re-running later updates the panel and keeps your settings.</span></div>
</div>

<div class="term" id="term" hidden>
<div class="termbar"><span class="tdots"><i></i><i></i><i></i></span><span class="termtitle">bve — install log (live)</span><span class="prog"><i id="progBar"></i></span></div>
<div class="termbody" id="termBody"></div>
</div>

<div id="result"></div>
</div>
<p class="foot">🪼 bve — personal panel · The wizard itself stores nothing: no tokens, no accounts, no logs. Your token is saved only in your own panel's KV, in your own account.</p>
</div><script>
const $ = (id) => document.getElementById(id);
let verified = false;
let cursorEl = null;
let lastTm = null;
// v1.4.1 — progress is an honest estimate, not a measurement. The
// installer streams one log event per real step, but probe retries add
// extra events, so the old "eventCount * 7%" saturated at 15 events
// while the install was still running. Each recognised phase now maps
// to a fixed milestone and unrecognised lines only nudge the bar; it
// never reaches 100% until the result/error event arrives.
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
// v1.4.0 (D): ready-made token link — Cloudflare's API token template
// URL, built exactly like BPB's wizard does (URLSearchParams over the
// permission list). It pre-fills the 3 permissions bve needs (least
// privilege — no DNS, no User Details, no Workers Routes, which BPB's
// template over-grants) + the name; the user still confirms the account
// scope and clicks Create Token — one-click creation is not possible,
// and this is the maximum the dashboard allows.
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
  url.searchParams.set('name', 'bve-wizard');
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
  // The waiting cursor rides INLINE at the end of the last line —
  // never its own row (a lone cursor row read as a blank line after
  // every event and made the console look padded/fake).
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
  tline('$ bve verify-token', 'cmd');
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
    // v1.4.1 (M4): account names come from the Cloudflare API and are
    // user-settable — build the <option>s via textContent/value, never
    // innerHTML, so a crafted account name cannot inject markup.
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
  // v1.4.1 (M1): never render a dead panel as live. install() throws on
  // a bad final probe, so a result with a non-200/302 probeStatus
  // should not arrive — but if one ever does, show a warning, not a
  // success box.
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
    // v1.4.0 (B3): lost your panel password? Reset it right here —
    // the new one is generated in your own KV and shown once.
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
  tline('$ bve install --target ' + t, 'cmd');
  busy(true);
  const started = Date.now();
  try {
    const res = await fetch('/api/install', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: $('token').value.trim(), accountId: $('account').value, accountName: $('account').selectedOptions[0] ? $('account').selectedOptions[0].textContent : '', target: t, adminUser: $('adminUser').value, adminPassword: $('adminPassword').value }) });
    // v1.4.1: /api/install answers NDJSON on success, but a plain JSON
    // error (e.g. {"ok":false,"error":"account required"} when the
    // account select is empty) is not NDJSON — check the content-type
    // before streaming, or the user only ever sees "connection closed
    // before the install finished" instead of the real error.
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
