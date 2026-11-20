// bve — panel UI (server-rendered shell + small client JS). English by
// default with a Persian (RTL) toggle. Minimal and clean, BPB-familiar.
// Agent: Rick
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

const CSS = `
:root{--bg:#0b1220;--card:#111a2e;--line:#22304d;--txt:#e6edf7;--mut:#8fa3bf;--acc:#3b82f6;--ok:#22c55e}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;background:var(--bg);color:var(--txt)}
.wrap{max-width:880px;margin:0 auto;padding:20px 16px 48px}
header{display:flex;align-items:center;justify-content:space-between;margin:8px 0 18px}
.logo{font-size:26px;font-weight:800;letter-spacing:.5px}.logo span{color:var(--acc)}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:12px 0}
h2{font-size:15px;margin:0 0 10px;color:var(--mut);text-transform:uppercase;letter-spacing:.6px}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
input,textarea,select{background:#0d1526;border:1px solid var(--line);color:var(--txt);border-radius:9px;padding:9px 11px;font-size:14px;width:100%}
textarea{min-height:110px;font-family:ui-monospace,monospace;font-size:13px}
button{background:var(--acc);color:#fff;border:0;border-radius:9px;padding:9px 14px;font-size:14px;cursor:pointer}
button.ghost{background:transparent;border:1px solid var(--line);color:var(--txt)}
button:disabled{opacity:.5}
code{background:#0d1526;border:1px solid var(--line);border-radius:7px;padding:3px 7px;font-size:12px;word-break:break-all}
.sub{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px dashed var(--line);align-items:center}
.sub:last-child{border-bottom:0}
.mut{color:var(--mut);font-size:13px}.ok{color:var(--ok)}
label{font-size:13px;color:var(--mut);display:block;margin:10px 0 5px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:640px){.grid{grid-template-columns:1fr}}
.center{max-width:400px;margin:12vh auto;padding:0 16px}
.err{color:#f87171;font-size:14px;min-height:18px}
[dir=rtl] label,[dir=rtl] h2{text-align:right}
`;

const I18N = {
  en: { subs: 'Subscriptions', settings: 'Settings', cleanip: 'Clean IPs (one per line: IP:port#remark)', proxyip: 'ProxyIP (rescue dial, host or host:port)', nat64: 'NAT64 rescue', save: 'Save', warp: 'Warp', genwarp: 'Generate Warp', warppro: 'Warp Pro config (Amnezia)', password: 'Change admin password', logout: 'Logout', copy: 'Copy', copied: 'Copied', lang: 'فارسی', current: 'Current password', next: 'New password', change: 'Change', status: 'Status', panel: 'Panel', rotate: 'Regenerate credentials', subnote: 'Share links update automatically when settings change.' },
  fa: { subs: 'اشتراک‌ها', settings: 'تنظیمات', cleanip: 'آی‌پی‌های تمیز (هر خط: IP:port#توضیح)', proxyip: 'پروکسی‌آی‌پی (شماره‌گیری نجات)', nat64: 'نجات NAT64', save: 'ذخیره', warp: 'وارپ', genwarp: 'ساخت وارپ', warppro: 'کانفیگ وارپ پرو (آمنزیا)', password: 'تغییر رمز مدیر', logout: 'خروج', copy: 'کپی', copied: 'کپی شد', lang: 'English', current: 'رمز فعلی', next: 'رمز جدید', change: 'تغییر', status: 'وضعیت', panel: 'پنل', rotate: 'بازسازی اعتبارنامه‌ها', subnote: 'لینک‌های اشتراک با تغییر تنظیمات خودکار به‌روز می‌شوند.' },
};

export function loginPage(cfg, error = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>bve — login</title><style>${CSS}</style></head><body>
<div class="center"><div class="logo">bve<span>.</span></div>
<div class="card"><h2>Login</h2>
<form method="post" action="">
<label>Username</label><input name="username" autocomplete="username" required>
<label>Password</label><input name="password" type="password" autocomplete="current-password" required>
<div class="err">${esc(error)}</div>
<button style="width:100%">Sign in</button></form></div>
<p class="mut">Personal panel — authorised use only.</p></div></body></html>`;
}

export function panelPage(cfg, host) {
  const sp = cfg.securePath;
  const origin = `https://${host}`;
  const subUrl = (v, f) => `${origin}/${sp}/sub/${v}${f ? '/' + f : ''}`;
  const variants = [['plain', 'Plain'], ['enhanced', 'Enhanced (fragment)'], ['ech', 'ECH']];
  const formats = [['', 'Base64 links'], ['xray', 'Xray JSON'], ['singbox', 'sing-box'], ['clash', 'Clash']];
  let subRows = '';
  for (const [v, vLabel] of variants) for (const [f, fLabel] of formats) {
    const url = subUrl(v, f);
    subRows += `<div class="sub"><div><div>${vLabel} — ${fLabel}</div><code>${esc(url)}</code></div><button class="ghost" data-copy="${esc(url)}" data-i18n="copy">Copy</button></div>`;
  }
  const rescueUrl = `${origin}/${sp}/rescue`;
  subRows += `<div class="sub"><div><div>Rescue subscription</div><code>${esc(rescueUrl)}</code></div><button class="ghost" data-copy="${esc(rescueUrl)}" data-i18n="copy">Copy</button></div>`;

  return `<!doctype html><html lang="en" id="html"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>bve — panel</title><style>${CSS}</style></head><body>
<div class="wrap">
<header><div class="logo">bve<span>.</span></div>
<div class="row"><button class="ghost" id="langBtn">فارسی</button>
<form method="post" action="/${sp}/logout" style="margin:0"><button class="ghost" data-i18n="logout">Logout</button></form></div></header>

<div class="card"><h2 data-i18n="status">Status</h2>
<div class="row"><span class="ok">●</span><span class="mut">${esc(host)} · v${esc(cfg.version || '1.0.0')} · UUID <code>${esc(cfg.uuid)}</code></span></div>
<p class="mut" data-i18n="subnote">Share links update automatically when settings change.</p></div>

<div class="card"><h2 data-i18n="subs">Subscriptions</h2>${subRows}</div>

<div class="card"><h2 data-i18n="settings">Settings</h2>
<label data-i18n="proxyip">ProxyIP</label><input id="proxyIP" value="${esc(cfg.proxyIP || '')}" placeholder="203.0.113.10 or host:port">
<label><input type="checkbox" id="nat64" style="width:auto" ${cfg.nat64 === false ? '' : 'checked'}> <span data-i18n="nat64">NAT64 rescue</span></label>
<label data-i18n="cleanip">Clean IPs</label><textarea id="cleanIPs">${esc((cfg.cleanIPs || []).map((e) => (typeof e === 'string' ? e : `${e.address}${e.port ? ':' + e.port : ''}${e.remark ? '#' + e.remark : ''}`)).join('\n'))}</textarea>
<label>Shadowsocks method</label>
<select id="ssMethod"><option ${cfg.ssMethod === 'aes-256-gcm' ? 'selected' : ''}>aes-256-gcm</option><option ${cfg.ssMethod === 'aes-128-gcm' ? 'selected' : ''}>aes-128-gcm</option></select>
<div class="row" style="margin-top:12px"><button id="saveBtn" data-i18n="save">Save</button><span class="mut" id="saveMsg"></span></div></div>

<div class="grid">
<div class="card"><h2 data-i18n="warp">Warp</h2>
<div class="row"><button id="warpBtn" data-i18n="genwarp">Generate Warp</button><span class="mut" id="warpMsg">${cfg.warp ? 'Warp is configured.' : 'Not configured yet.'}</span></div>
<div class="row" style="margin-top:8px"><button class="ghost" id="warpConfBtn">WireGuard .conf</button><button class="ghost" id="warpProBtn" data-i18n="warppro">Warp Pro config (Amnezia)</button></div>
<pre id="warpOut" style="white-space:pre-wrap;word-break:break-all;font-size:12px"></pre></div>

<div class="card"><h2 data-i18n="password">Change admin password</h2>
<label data-i18n="current">Current password</label><input id="curPass" type="password">
<label data-i18n="next">New password</label><input id="newPass" type="password">
<div class="row" style="margin-top:12px"><button id="passBtn" data-i18n="change">Change</button><span class="mut" id="passMsg"></span></div>
<h2 style="margin-top:18px" data-i18n="rotate">Regenerate credentials</h2>
<div class="row"><button class="ghost" data-rotate="uuid">UUID</button><button class="ghost" data-rotate="trojan">Trojan</button><button class="ghost" data-rotate="ss">Shadowsocks</button></div></div>
</div>
<p class="mut" style="text-align:center">bve — personal panel · Agent: Rick</p>
</div>
<script>
const SP = ${JSON.stringify(sp)};
const I18N = ${JSON.stringify(I18N)};
let lang = localStorage.getItem('bve-lang') || 'en';
function applyLang() {
  document.getElementById('html').lang = lang === 'fa' ? 'fa' : 'en';
  document.getElementById('html').dir = lang === 'fa' ? 'rtl' : 'ltr';
  document.getElementById('langBtn').textContent = I18N[lang].lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { const k = el.getAttribute('data-i18n'); if (I18N[lang][k]) el.textContent = I18N[lang][k]; });
  localStorage.setItem('bve-lang', lang);
}
document.getElementById('langBtn').onclick = () => { lang = lang === 'en' ? 'fa' : 'en'; applyLang(); };
applyLang();
document.querySelectorAll('[data-copy]').forEach((b) => b.onclick = async () => { await navigator.clipboard.writeText(b.getAttribute('data-copy')); b.textContent = I18N[lang].copied; setTimeout(() => b.textContent = I18N[lang].copy, 1200); });
async function api(path, body) { const r = await fetch('/' + SP + '/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); return r.json(); }
document.getElementById('saveBtn').onclick = async () => {
  const r = await api('settings', { proxyIP: document.getElementById('proxyIP').value.trim(), nat64: document.getElementById('nat64').checked, cleanIPsText: document.getElementById('cleanIPs').value, ssMethod: document.getElementById('ssMethod').value });
  document.getElementById('saveMsg').textContent = r.ok ? '✓' : (r.error || 'error');
};
document.getElementById('passBtn').onclick = async () => {
  const r = await api('password', { current: document.getElementById('curPass').value, next: document.getElementById('newPass').value });
  document.getElementById('passMsg').textContent = r.ok ? '✓' : (r.error || 'error');
};
document.querySelectorAll('[data-rotate]').forEach((b) => b.onclick = async () => { if (!confirm('Regenerate ' + b.getAttribute('data-rotate') + '? Existing clients must be updated.')) return; const r = await api('rotate', { what: b.getAttribute('data-rotate') }); if (r.ok) location.reload(); });
document.getElementById('warpBtn').onclick = async () => { document.getElementById('warpMsg').textContent = '…'; const r = await api('warp', {}); document.getElementById('warpMsg').textContent = r.ok ? '✓' : (r.error || 'error'); };
async function warpConf(pro) { const r = await fetch('/' + SP + '/api/warp/conf' + (pro ? '?pro=1' : '')); document.getElementById('warpOut').textContent = await r.text(); }
document.getElementById('warpConfBtn').onclick = () => warpConf(false);
document.getElementById('warpProBtn').onclick = () => warpConf(true);
</script></body></html>`;
}
