// bve — panel UI (server-rendered shell + small client JS). English by
// default with a Persian (RTL) toggle.
// v1.2.0 redesign: dashboard stat cards + tabbed sections, informed by
// the BPB panel (grouped sections, status/info area, QR modal) and the
// edgetunnel admin (dashboard overview cards, tidy grouping) — structure
// and ideas only, clean-room implementation.
// Agent: Rick
import { buildDescriptors, servedDescriptors } from './sub/engine.js';
import { PORT_LADDER_TLS, subCountOptions, validSubCount, SUB_COUNT_DEFAULT } from './config.js';

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

const CSS = `
:root{--bg:#070d18;--bg2:#0a1428;--card:#0d1930;--card2:#0a1428;--line:#1d2f4d;--line2:#2a4470;--txt:#e9f1fb;--mut:#93a7c4;--mut2:#5f7492;--acc:#35c4b5;--acc2:#2aa79a;--accink:#03211d;--sea:#a8dadc;--ok:#7ee2a8;--warn:#f5c169;--bad:#f28b7d;--radius:14px}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;background:radial-gradient(1200px 500px at 50% -120px,#0e2f33 0%,var(--bg) 55%);color:var(--txt);min-height:100vh;-webkit-font-smoothing:antialiased}
.wrap{max-width:1020px;margin:0 auto;padding:22px 16px 56px}
header.top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:4px 0 20px}
header.top .row code{max-width:44vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;word-break:normal}
.brand{display:flex;align-items:center;gap:12px}
.badge{width:46px;height:46px;border-radius:13px;background:linear-gradient(145deg,#11403c,#0d1c38);border:1px solid var(--line2);display:flex;align-items:center;justify-content:center;font-size:26px}
.logo{font-size:27px;font-weight:800;letter-spacing:.4px;line-height:1}
.logo span{color:var(--acc)}
.tagline{font-size:12px;color:var(--mut);margin-top:3px}
.pill{display:inline-block;font-size:11px;color:var(--mut);border:1px solid var(--line);border-radius:999px;padding:2px 8px;margin-inline-start:8px;vertical-align:middle}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
button{background:var(--acc);color:var(--accink);border:0;border-radius:9px;padding:9px 15px;font-size:14px;cursor:pointer;font-weight:600;transition:background-color .15s ease,transform .1s ease}
button:hover{background:var(--acc2)}
button:active{transform:scale(.96)}
:focus-visible{outline:2px solid var(--sea);outline-offset:2px}
button.ghost{background:transparent;border:1px solid var(--line);color:var(--txt);font-weight:500}
button.ghost:hover{border-color:var(--line2);background:#ffffff08}
button.danger{background:transparent;border:1px solid #5b2b2b;color:var(--bad);font-weight:500}
button.sm{padding:6px 11px;font-size:13px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:0 0 18px}
@media(max-width:860px){.stats{grid-template-columns:repeat(2,1fr)}}
@media(max-width:460px){.stats{grid-template-columns:1fr}}
.stat{background:linear-gradient(180deg,var(--card),var(--card2));border:1px solid var(--line);border-radius:var(--radius);padding:14px 16px}
.stat .k{font-size:11.5px;color:var(--mut);text-transform:uppercase;letter-spacing:.7px;margin-bottom:7px}
.stat .v{font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums}
.stat .s{font-size:12.5px;color:var(--mut);margin-top:5px;word-break:break-all}
.dot{width:9px;height:9px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 4px #22c55e22;flex:none}
.dot.off{background:var(--warn);box-shadow:0 0 0 4px #f59e0b22}
.tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--line);margin:2px 0 18px}
.tab{background:transparent;border:0;color:var(--mut);font-size:14.5px;font-weight:600;padding:10px 14px;cursor:pointer;border-bottom:2px solid transparent;border-radius:0}
.tab:hover{color:var(--txt);background:transparent}
.tab.on{color:var(--txt);border-bottom-color:var(--acc)}
.card{background:linear-gradient(180deg,var(--card),var(--card2));border:1px solid var(--line);border-radius:var(--radius);padding:18px;margin:12px 0}
.card.accent{border-color:#3d2f10;background:linear-gradient(180deg,#191407,var(--card2))}
h2{font-size:13px;margin:0 0 12px;color:var(--mut);text-transform:uppercase;letter-spacing:.7px}
h3{font-size:15px;margin:0;text-wrap:balance}
.chip{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:13px;margin:0 6px 6px 0;cursor:pointer;color:var(--txt)}
.chip input{width:auto;margin:0;accent-color:var(--acc)}
.num{width:90px;display:inline-block}
.grouphead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px}
.groupnote{font-size:12.5px;color:var(--mut)}
.sub{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px dashed var(--line);align-items:center}
.sub:last-child{border-bottom:0}
.sub .fmt{font-size:14px;font-weight:600}
.sub code{display:block;margin-top:3px;max-width:520px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
code{background:var(--bg2);border:1px solid var(--line);border-radius:7px;padding:3px 7px;font-size:12px;word-break:break-all}
input,textarea,select{background:var(--bg2);border:1px solid var(--line);color:var(--txt);border-radius:9px;padding:9px 11px;font-size:14px;width:100%}
input:focus,textarea:focus,select:focus{outline:none;border-color:var(--acc)}
textarea{min-height:150px;font-family:ui-monospace,monospace;font-size:13px;line-height:1.55}
label{font-size:13px;color:var(--mut);display:block;margin:12px 0 5px}
label:first-child{margin-top:0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:700px){.grid{grid-template-columns:1fr}}
.mut{color:var(--mut);font-size:13px}.ok{color:var(--ok)}
.center{max-width:410px;margin:11vh auto;padding:0 16px}
.err{color:var(--bad);font-size:14px;min-height:18px}
pre.out{white-space:pre-wrap;word-break:break-all;font-size:12px;background:var(--bg2);border:1px solid var(--line);border-radius:9px;padding:10px;display:none}
.modal{position:fixed;inset:0;background:#04070dd9;display:none;align-items:center;justify-content:center;z-index:50;padding:16px}
.modal.open{display:flex}
.modal .box{background:var(--card);border:1px solid var(--line2);border-radius:16px;padding:20px;max-width:340px;width:100%;text-align:center}
.modal img{width:250px;height:250px;background:#fff;border-radius:10px}
.modal code{display:block;margin-top:10px}
footer{text-align:center;color:var(--mut2);font-size:12.5px;margin-top:26px}
[dir=rtl] label,[dir=rtl] h2,[dir=rtl] .stat .k{text-align:right}
[dir=rtl] .sub code{direction:ltr;text-align:left}
`;

const I18N = {
  en: {
    tagline: 'Personal Cloudflare panel', online: 'Online', status: 'Panel status', configs: 'Configurations', cleanips: 'Clean IPs', warpstat: 'Warp',
    subs: 'Subscriptions', cleanip: 'Clean IP', warp: 'Warp', settings: 'Settings',
    plain: 'Plain', enhanced: 'Enhanced', ech: 'ECH', rescue: 'Rescue',
    plainNote: 'Default — fronted :443 first (ADSL-proven order)', enhancedNote: 'Double-fragment preset + fp=unsafe', echNote: 'ECH variant (cloudflare-ech.com)', rescueNote: 'GuestHole — 1–2 fronted :443 lifelines',
    copy: 'Copy', copied: 'Copied', qr: 'QR', close: 'Close',
    cleanipTitle: 'Clean IP list — ADD.txt model', cleanipNote: 'One entry per line: IP:port#remark. Entries on port 443 lead every subscription (address-only fronting; SNI/Host stay the panel domain). The first entries feed the rescue subscription.',
    proxyip: 'ProxyIP (rescue dial, host or host:port)', nat64: 'NAT64 rescue', ssmethod: 'Shadowsocks method', save: 'Save',
    genwarp: 'Generate Warp', warppro: 'Warp Pro config (Amnezia)', warpconf: 'WireGuard .conf', configured: 'Configured', notconfigured: 'Not configured',
    password: 'Change admin password', current: 'Current password', next: 'New password', change: 'Change',
    rotate: 'Regenerate credentials', conn: 'Connection', account: 'Account', logout: 'Logout', lang: 'فارسی',
    subnote: 'Share links update automatically when settings change.', entries: 'entries',
  },
  fa: {
    tagline: 'پنل شخصی کلادفلر', online: 'آنلاین', status: 'وضعیت پنل', configs: 'کانفیگ‌ها', cleanips: 'آی‌پی‌های تمیز', warpstat: 'وارپ',
    subs: 'اشتراک‌ها', cleanip: 'آی‌پی تمیز', warp: 'وارپ', settings: 'تنظیمات',
    plain: 'ساده', enhanced: 'پیشرفته', ech: 'ECH', rescue: 'نجات',
    plainNote: 'پیش‌فرض — اول فرانت‌شده‌های ۴۴۳ (ترتیب اثبات‌شده روی ADSL)', enhancedNote: 'پریست دابل‌فرگمنت + fp=unsafe', echNote: 'واریانت ECH ‏(cloudflare-ech.com)', rescueNote: 'GuestHole — یک-دو راه نجات فرانت‌شده روی ۴۴۳',
    copy: 'کپی', copied: 'کپی شد', qr: 'QR', close: 'بستن',
    cleanipTitle: 'لیست آی‌پی تمیز — مدل ADD.txt', cleanipNote: 'هر خط یک ورودی: IP:port#توضیح. ورودی‌های پورت ۴۴۳ اول همه‌ی اشتراک‌ها میان (فرانتینگ فقط با تعویض آدرس؛ SNI/Host دامنه‌ی پنل می‌مونه). اولین ورودی‌ها اشتراک نجات رو می‌سازن.',
    proxyip: 'پروکسی‌آی‌پی (شماره‌گیری نجات)', nat64: 'نجات NAT64', ssmethod: 'متد شدوساکس', save: 'ذخیره',
    genwarp: 'ساخت وارپ', warppro: 'کانفیگ وارپ پرو (آمنزیا)', warpconf: 'فایل WireGuard', configured: 'پیکربندی شده', notconfigured: 'پیکربندی نشده',
    password: 'تغییر رمز مدیر', current: 'رمز فعلی', next: 'رمز جدید', change: 'تغییر',
    rotate: 'بازسازی اعتبارنامه‌ها', conn: 'اتصال', account: 'حساب', logout: 'خروج', lang: 'English',
    subnote: 'لینک‌های اشتراک با تغییر تنظیمات خودکار به‌روز می‌شوند.', entries: 'ورودی',
  },
};

export function loginPage(cfg, error = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>🪼 bve — login</title><style>${CSS}</style></head><body>
<div class="center"><div class="brand" style="margin-bottom:14px"><div class="badge">🪼</div>
<div><div class="logo">bve<span>.</span></div><div class="tagline">Personal Cloudflare panel</div></div></div>
<div class="card"><h2>Login</h2>
<form method="post" action="">
<label>Username</label><input name="username" autocomplete="username" required autofocus>
<label>Password</label><input name="password" type="password" autocomplete="current-password" required>
<div class="err">${esc(error)}</div>
<button style="width:100%">Sign in</button></form></div>
<p class="mut">Personal panel — authorised use only.</p></div></body></html>`;
}

export function panelPage(cfg, host) {
  const sp = cfg.securePath;
  const origin = `https://${host}`;
  const subUrl = (v, f) => `${origin}/${sp}/sub/${v}${f ? '/' + f : ''}`;
  const qrUrl = (v, f) => `/${sp}/qr/${v}${f ? '/' + f : ''}`;
  const descriptors = buildDescriptors(cfg, host);
  const served = servedDescriptors(cfg, host);
  const count = (p) => served.filter((d) => d.protocol === p).length;
  const cleanCount = (cfg.cleanIPs || []).length;
  const subCount = validSubCount(cfg.subCount) || SUB_COUNT_DEFAULT;
  const cleanCandidates = [...new Set((cfg.cleanIPs || []).map((e) => (typeof e === 'string' ? e.split('#')[0].split(':')[0] : e.address)))];
  const rankingLine = Array.isArray(cfg.cleanIPRanking) && cfg.cleanIPRanking.length
    ? cfg.cleanIPRanking.map((r) => `${esc(r.address)} · ${r.ms} ms`).join(' &nbsp;·&nbsp; ')
    : '';
  const groups = [
    ['plain', 'Plain', 'plainNote'],
    ['enhanced', 'Enhanced', 'enhancedNote'],
    ['ech', 'ECH', 'echNote'],
  ];
  const formats = [['', 'Base64 links'], ['xray', 'Xray JSON'], ['singbox', 'sing-box'], ['clash', 'Clash']];
  let subGroups = '';
  for (const [v, vLabel, noteKey] of groups) {
    let rows = '';
    for (const [f, fLabel] of formats) {
      const url = subUrl(v, f);
      rows += `<div class="sub"><div style="min-width:0"><div class="fmt">${vLabel} — ${fLabel}</div><code title="${esc(url)}">${esc(url)}</code></div>
<div class="row" style="flex:none"><button class="ghost sm" data-qr="${esc(qrUrl(v, f))}" data-qrlabel="${esc(vLabel + ' — ' + fLabel)}" data-qrurl="${esc(url)}" data-i18n="qr">QR</button><button class="ghost sm" data-copy="${esc(url)}" data-i18n="copy">Copy</button></div></div>`;
    }
    subGroups += `<div class="card"><div class="grouphead"><h3>${vLabel}</h3><span class="groupnote" data-i18n="${noteKey}"></span></div>${rows}</div>`;
  }
  const rescueUrl = `${origin}/${sp}/rescue`;
  subGroups += `<div class="card accent"><div class="grouphead"><h3>🛟 <span data-i18n="rescue">Rescue</span></h3><span class="groupnote" data-i18n="rescueNote"></span></div>
<div class="sub"><div style="min-width:0"><div class="fmt">Rescue — Base64 links</div><code title="${esc(rescueUrl)}">${esc(rescueUrl)}</code></div>
<div class="row" style="flex:none"><button class="ghost sm" data-qr="/${sp}/qr/rescue" data-qrlabel="Rescue" data-qrurl="${esc(rescueUrl)}" data-i18n="qr">QR</button><button class="ghost sm" data-copy="${esc(rescueUrl)}" data-i18n="copy">Copy</button></div></div></div>`;

  const cleanText = (cfg.cleanIPs || []).map((e) => (typeof e === 'string' ? e : `${e.address}${e.port ? ':' + e.port : ''}${e.remark ? '#' + e.remark : ''}`)).join('\n');

  return `<!doctype html><html lang="en" id="html"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>🪼 bve — panel</title><style>${CSS}</style></head><body>
<div class="wrap">
<header class="top">
<div class="brand"><div class="badge">🪼</div><div><div class="logo">bve<span>.</span><span class="pill">v${esc(cfg.version || '')}</span></div><div class="tagline" data-i18n="tagline">Personal Cloudflare panel</div></div></div>
<div class="row"><code>${esc(host)}</code><button class="ghost sm" id="langBtn">فارسی</button>
<form method="post" action="/${sp}/logout" style="margin:0"><button class="ghost sm" data-i18n="logout">Logout</button></form></div></header>

<div class="stats">
<div class="stat"><div class="k" data-i18n="status">Panel status</div><div class="v"><span class="dot"></span><span data-i18n="online">Online</span></div><div class="s">${esc(host)} · v${esc(cfg.version || '')}<br>UUID <code>${esc(cfg.uuid)}</code></div></div>
<div class="stat"><div class="k" data-i18n="configs">Configurations</div><div class="v">${served.length + (cfg.warp ? 2 : 0)}</div><div class="s">VLESS ${count('vless')} · Trojan ${count('trojan')} · SS ${count('ss')}${cfg.warp ? ' · Warp 2' : ''}<br>${descriptors.length} available · ${subCount} per subscription</div></div>
<div class="stat"><div class="k" data-i18n="cleanips">Clean IPs</div><div class="v">${cleanCount}</div><div class="s">:443 fronted first</div></div>
<div class="stat"><div class="k" data-i18n="warpstat">Warp</div><div class="v"><span class="dot${cfg.warp ? '' : ' off'}"></span><span data-i18n="${cfg.warp ? 'configured' : 'notconfigured'}">${cfg.warp ? 'Configured' : 'Not configured'}</span></div><div class="s">${cfg.warp ? esc(cfg.warp.endpoint || '') : '—'}</div></div>
</div>

<nav class="tabs">
<button class="tab on" data-tab="subs" data-i18n="subs">Subscriptions</button>
<button class="tab" data-tab="cleanip" data-i18n="cleanip">Clean IP</button>
<button class="tab" data-tab="warp" data-i18n="warp">Warp</button>
<button class="tab" data-tab="settings" data-i18n="settings">Settings</button>
</nav>

<section data-pane="subs">
<p class="mut" data-i18n="subnote" style="margin:2px 0 10px">Share links update automatically when settings change.</p>
${subGroups}
</section>

<section data-pane="cleanip" hidden>
<div class="card"><h2 data-i18n="cleanipTitle">Clean IP list — ADD.txt model</h2>
<p class="mut" data-i18n="cleanipNote" style="margin-top:0"></p>
<textarea id="cleanIPs" spellcheck="false">${esc(cleanText)}</textarea>
<div class="row" style="margin-top:12px"><button id="cleanSaveBtn" data-i18n="save">Save</button><span class="mut"><span id="cleanCount">${cleanCount}</span> <span data-i18n="entries">entries</span></span><span class="mut" id="cleanMsg"></span></div>
<h3 style="margin-top:20px">⚡ Speed test — from YOUR connection</h3>
<p class="mut" style="margin:4px 0 0">Your browser times the TLS handshake to each saved clean IP over <b>your own network</b> — the only vantage point that matters (on ADSL, the best IP is the one fastest from your line). The ranking is saved to the panel and subscriptions then lead with your fastest fronted IPs. Save list changes first, then test.</p>
<div class="row" style="margin-top:10px"><button id="speedBtn">Run speed test</button><button class="ghost" id="rankClearBtn">Clear my ranking</button><span class="mut" id="speedMsg"></span></div>
<div id="speedOut" style="margin-top:10px">${rankingLine ? `<p class="mut" style="margin:0">Your saved ranking (${esc((cfg.cleanIPRankedAt || '').slice(0, 10))}):<br>${rankingLine}</p>` : ''}</div></div>
</section>

<section data-pane="warp" hidden>
<div class="card"><h2 data-i18n="warp">Warp</h2>
<div class="row"><button id="warpBtn" data-i18n="genwarp">Generate Warp</button><span class="mut" id="warpMsg">${cfg.warp ? 'Warp is configured.' : 'No Warp identity yet — Generate registers a fresh WireGuard identity with Cloudflare, then Warp + Warp Pro join every subscription.'}</span></div>
<h3 style="margin-top:16px">Warp Pro noise (AmneziaWG)</h3>
<p class="mut" style="margin:4px 0 0">Obfuscation values used by the Warp Pro config. Defaults are the BPB profile.</p>
<div class="row" style="margin-top:8px">
<label style="margin:0">Jc <input class="num" id="noiseJc" type="number" min="1" max="10" value="${(cfg.warpNoise || {}).jc ?? 5}"></label>
<label style="margin:0">Jmin <input class="num" id="noiseJmin" type="number" min="10" max="500" value="${(cfg.warpNoise || {}).jmin ?? 50}"></label>
<label style="margin:0">Jmax <input class="num" id="noiseJmax" type="number" min="10" max="1000" value="${(cfg.warpNoise || {}).jmax ?? 100}"></label>
<button class="ghost" id="noiseSaveBtn">Save noise</button><span class="mut" id="noiseMsg"></span></div>
<div class="row" style="margin-top:10px"><button class="ghost" id="warpConfBtn" data-i18n="warpconf">WireGuard .conf</button><button class="ghost" id="warpProBtn" data-i18n="warppro">Warp Pro config (Amnezia)</button></div>
<pre class="out" id="warpOut"></pre></div>
</section>

<section data-pane="settings" hidden>
<div class="grid">
<div class="card"><h2 data-i18n="conn">Connection</h2>
<label data-i18n="proxyip">ProxyIP</label><input id="proxyIP" value="${esc(cfg.proxyIP || '')}" placeholder="203.0.113.10 or host:port">
<label><input type="checkbox" id="nat64" style="width:auto" ${cfg.nat64 === false ? '' : 'checked'}> <span data-i18n="nat64">NAT64 rescue</span></label>
<label data-i18n="ssmethod">Shadowsocks method</label>
<select id="ssMethod"><option ${cfg.ssMethod === 'aes-256-gcm' ? 'selected' : ''}>aes-256-gcm</option><option ${cfg.ssMethod === 'aes-128-gcm' ? 'selected' : ''}>aes-128-gcm</option></select>
<label>Configs per subscription</label>
<select id="subCount">${subCountOptions().map((n) => `<option value="${n}" ${subCount === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
<label>DoH upstream (private DNS route)</label>
<input id="dohUpstream" value="${esc(cfg.dohUpstream || 'https://cloudflare-dns.com/dns-query')}">
<label>ECH server name</label>
<input id="echServerName" value="${esc(cfg.echServerName || 'cloudflare-ech.com')}">
<label>TLS fingerprint (uTLS)</label>
<select id="fingerprint">${['chrome', 'firefox', 'safari', 'ios', 'android', 'random', 'unsafe'].map((f) => `<option ${cfg.fingerprint === f ? 'selected' : ''}>${f}</option>`).join('')}</select>
<label>Ports in subscriptions (TLS ladder)</label>
<div>${PORT_LADDER_TLS.map((p) => `<label class="chip"><input type="checkbox" data-ports-tls value="${p}" ${!cfg.portsTls || cfg.portsTls.includes(p) ? 'checked' : ''}> ${p}</label>`).join('')}</div>
<label>Plain (no-TLS) ports</label>
<div>${[80, 8080].map((p) => `<label class="chip"><input type="checkbox" data-ports-plain value="${p}" ${!cfg.portsPlain || cfg.portsPlain.includes(p) ? 'checked' : ''}> ${p}</label>`).join('')}</div>
<div class="row" style="margin-top:14px"><button id="saveBtn" data-i18n="save">Save</button><span class="mut" id="saveMsg"></span></div></div>

<div class="card"><h2 data-i18n="account">Account</h2>
<label data-i18n="current">Current password</label><input id="curPass" type="password">
<label data-i18n="next">New password</label><input id="newPass" type="password">
<div class="row" style="margin-top:12px"><button id="passBtn" data-i18n="change">Change</button><span class="mut" id="passMsg"></span></div>
<h2 style="margin-top:20px" data-i18n="rotate">Regenerate credentials</h2>
<div class="row"><button class="danger" data-rotate="uuid">UUID</button><button class="danger" data-rotate="trojan">Trojan</button><button class="danger" data-rotate="ss">Shadowsocks</button></div></div>
</div>

<div class="card" style="margin-top:16px"><h2>🔄 Updates</h2>
<p class="mut" style="margin-top:0">This panel runs <b>v${esc(cfg.version || '')}</b>. <span id="updLatest"></span></p>
<div class="row"><button class="ghost" id="updCheckBtn">Check for updates</button><button id="updApplyBtn" disabled>Update now</button><span class="mut" id="updMsg"></span></div>
<label>Cloudflare API token — for updates only</label>
<input id="updToken" type="password" autocomplete="off" placeholder="${cfg.updateToken ? 'Saved — paste a new token to replace it' : 'Paste a token (Workers Scripts: Edit · KV Storage: Edit)'}">
<p class="mut" style="margin:6px 0 0">Stored <b>only</b> in this panel's own KV config — never inside the Worker code. It lets the panel re-upload its own script when you update. Updates are served by the wizard host and only ever move to a <b>newer</b> version.</p>
<div class="row" style="margin-top:10px"><button class="ghost" id="updSaveBtn">Save update settings</button>
<label style="margin:0"><input type="checkbox" id="autoUpdate" style="width:auto" ${cfg.autoUpdate ? 'checked' : ''}> Auto-update weekly</label><span class="mut" id="updSaveMsg"></span></div>
<p class="mut" style="margin:6px 0 0">Auto-update uses a weekly cron — Worker installs only; Cloudflare Pages has no cron triggers, so Pages installs update manually here.</p></div>

<div class="card" style="margin-top:16px"><h2>🤖 Telegram bot</h2>
<p class="mut" style="margin-top:0">${cfg.botToken ? `Connected as <b>@${esc(cfg.botUsername || '')}</b> · ${cfg.botChatId ? 'owner chat bound ✓' : 'owner not bound yet — send /start to your bot'}` : 'Not connected. Create a bot with @BotFather, paste its token, and connect — the bot delivers your subscription links on /start.'}</p>
<label>Bot token (from @BotFather)</label>
<input id="botToken" type="password" autocomplete="off" placeholder="${cfg.botToken ? 'Saved — paste a new token to replace it' : '123456789:AA…'}">
<div class="row" style="margin-top:10px"><button id="botConnectBtn">Connect bot</button><button class="ghost" id="botDisconnectBtn">Disconnect</button><span class="mut" id="botMsg"></span></div>
<p class="mut" style="margin:6px 0 0">The token lives only in this panel's KV. The first chat to send /start becomes the owner; everyone else is politely refused.</p></div>
</section>

<footer>🪼 bve — personal panel · Agent: Rick</footer>
</div>

<div class="modal" id="qrModal"><div class="box">
<div class="fmt" id="qrLabel" style="font-weight:700;margin-bottom:12px"></div>
<img id="qrImg" alt="QR code">
<code id="qrUrl"></code>
<div style="margin-top:14px"><button class="ghost" id="qrClose" data-i18n="close">Close</button></div>
</div></div>

<script>
const SP = ${JSON.stringify(sp)};
const I18N = ${JSON.stringify(I18N)};
let lang = localStorage.getItem('bve-lang') || 'en';
function applyLang() {
  const html = document.getElementById('html');
  html.lang = lang === 'fa' ? 'fa' : 'en';
  html.dir = lang === 'fa' ? 'rtl' : 'ltr';
  document.getElementById('langBtn').textContent = I18N[lang].lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { const k = el.getAttribute('data-i18n'); if (I18N[lang][k]) el.textContent = I18N[lang][k]; });
  localStorage.setItem('bve-lang', lang);
}
document.getElementById('langBtn').onclick = () => { lang = lang === 'en' ? 'fa' : 'en'; applyLang(); };
let tab = localStorage.getItem('bve-tab') || 'subs';
function applyTab() {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-tab') === tab));
  document.querySelectorAll('[data-pane]').forEach((s) => { s.hidden = s.getAttribute('data-pane') !== tab; });
  localStorage.setItem('bve-tab', tab);
}
document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.getAttribute('data-tab'); applyTab(); });
applyTab();
applyLang();
document.querySelectorAll('[data-copy]').forEach((b) => b.onclick = async () => { await navigator.clipboard.writeText(b.getAttribute('data-copy')); const old = b.textContent; b.textContent = I18N[lang].copied; setTimeout(() => b.textContent = old, 1200); });
const modal = document.getElementById('qrModal');
document.querySelectorAll('[data-qr]').forEach((b) => b.onclick = () => {
  document.getElementById('qrImg').src = b.getAttribute('data-qr');
  document.getElementById('qrLabel').textContent = b.getAttribute('data-qrlabel') || '';
  document.getElementById('qrUrl').textContent = b.getAttribute('data-qrurl') || '';
  modal.classList.add('open');
});
document.getElementById('qrClose').onclick = () => modal.classList.remove('open');
modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.classList.remove('open'); });
async function api(path, body) { const r = await fetch('/' + SP + '/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); return r.json(); }
document.getElementById('saveBtn').onclick = async () => {
  const ports = (sel) => [...document.querySelectorAll(sel)].filter((c) => c.checked).map((c) => Number(c.value));
  const r = await api('settings', {
    proxyIP: document.getElementById('proxyIP').value.trim(), nat64: document.getElementById('nat64').checked, ssMethod: document.getElementById('ssMethod').value,
    subCount: Number(document.getElementById('subCount').value),
    dohUpstream: document.getElementById('dohUpstream').value.trim(), echServerName: document.getElementById('echServerName').value.trim(),
    fingerprint: document.getElementById('fingerprint').value,
    portsTls: ports('[data-ports-tls]'), portsPlain: ports('[data-ports-plain]'),
  });
  document.getElementById('saveMsg').textContent = r.ok ? '✓ saved — subscriptions rebuilt' : (r.error || 'error');
  if (r.ok) setTimeout(() => location.reload(), 700);
};
document.getElementById('noiseSaveBtn').onclick = async () => {
  const r = await api('settings', { warpNoise: { jc: Number(document.getElementById('noiseJc').value), jmin: Number(document.getElementById('noiseJmin').value), jmax: Number(document.getElementById('noiseJmax').value) } });
  document.getElementById('noiseMsg').textContent = r.ok ? '✓' : (r.error || 'error');
};
document.getElementById('updCheckBtn').onclick = async () => {
  const msg = document.getElementById('updMsg'); msg.textContent = 'checking…';
  const r = await api('update', { do: 'check' });
  if (!r.ok) { msg.textContent = r.error || 'check failed'; return; }
  document.getElementById('updLatest').textContent = 'Latest available: v' + r.latest + '.';
  document.getElementById('updApplyBtn').disabled = !r.updateAvailable;
  msg.textContent = r.updateAvailable ? 'Update available ✓' : 'You are on the latest version ✓';
};
document.getElementById('updApplyBtn').onclick = async () => {
  const msg = document.getElementById('updMsg'); msg.textContent = 'updating — do not close…';
  const r = await api('update', { do: 'apply' });
  if (!r.ok) { msg.textContent = r.error || 'update failed — running version untouched'; return; }
  msg.textContent = r.updated ? ('Updated to v' + r.to + ' ✓ reload the page') : 'Already current ✓';
};
document.getElementById('updSaveBtn').onclick = async () => {
  const r = await api('settings', { updateToken: document.getElementById('updToken').value.trim(), autoUpdate: document.getElementById('autoUpdate').checked });
  document.getElementById('updSaveMsg').textContent = r.ok ? '✓' : (r.error || 'error');
};
document.getElementById('botConnectBtn').onclick = async () => {
  const msg = document.getElementById('botMsg'); msg.textContent = 'connecting…';
  const r = await api('bot', { do: 'connect', token: document.getElementById('botToken').value.trim() });
  msg.textContent = r.ok ? ('✓ connected as @' + r.username + ' — now send /start to your bot') : (r.error || 'connect failed');
  if (r.ok) setTimeout(() => location.reload(), 1200);
};
document.getElementById('botDisconnectBtn').onclick = async () => {
  const r = await api('bot', { do: 'disconnect' });
  document.getElementById('botMsg').textContent = r.ok ? '✓ disconnected' : (r.error || 'error');
  if (r.ok) setTimeout(() => location.reload(), 700);
};
const CANDIDATES = ${JSON.stringify(cleanCandidates)};
async function timeIP(ip) {
  let best = Infinity;
  for (let i = 0; i < 2; i++) {
    const t0 = performance.now();
    try { await fetch('https://' + ip + '/cdn-cgi/trace', { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(4000) }); }
    catch (e) { /* cert/transport errors still time the handshake */ }
    best = Math.min(best, performance.now() - t0);
  }
  return Math.round(best);
}
document.getElementById('speedBtn').onclick = async () => {
  const btn = document.getElementById('speedBtn'); const msg = document.getElementById('speedMsg'); const out = document.getElementById('speedOut');
  btn.disabled = true; const results = [];
  for (let i = 0; i < CANDIDATES.length; i++) {
    msg.textContent = 'testing ' + (i + 1) + '/' + CANDIDATES.length + ' — ' + CANDIDATES[i] + '…';
    results.push({ address: CANDIDATES[i], ms: await timeIP(CANDIDATES[i]) });
  }
  results.sort((a, b) => a.ms - b.ms);
  out.innerHTML = '<p class="mut" style="margin:0">Fastest from <b>your</b> connection first:</p>' + results.map((r, i) => '<div class="sub"><div class="fmt">' + (i + 1) + '. ' + r.address + '</div><code>' + r.ms + ' ms</code></div>').join('');
  const r = await api('cleanip-rank', { results });
  msg.textContent = r.ok ? '✓ ranking saved — subscriptions now lead with your fastest IPs (re-import your sub)' : (r.error || 'could not save ranking');
  btn.disabled = false;
};
document.getElementById('rankClearBtn').onclick = async () => {
  const r = await api('cleanip-rank', { clear: true });
  document.getElementById('speedMsg').textContent = r.ok ? '✓ ranking cleared' : (r.error || 'error');
  if (r.ok) setTimeout(() => location.reload(), 700);
};
const cleanArea = document.getElementById('cleanIPs');
cleanArea.addEventListener('input', () => { document.getElementById('cleanCount').textContent = cleanArea.value.split(/\\r?\\n/).filter((l) => l.trim()).length; });
document.getElementById('cleanSaveBtn').onclick = async () => {
  const r = await api('settings', { cleanIPsText: cleanArea.value });
  document.getElementById('cleanMsg').textContent = r.ok ? '✓' : (r.error || 'error');
  if (r.ok) setTimeout(() => location.reload(), 600);
};
document.getElementById('passBtn').onclick = async () => {
  const r = await api('password', { current: document.getElementById('curPass').value, next: document.getElementById('newPass').value });
  document.getElementById('passMsg').textContent = r.ok ? '✓' : (r.error || 'error');
};
document.querySelectorAll('[data-rotate]').forEach((b) => b.onclick = async () => { if (!confirm('Regenerate ' + b.getAttribute('data-rotate') + '? Existing clients must be updated.')) return; const r = await api('rotate', { what: b.getAttribute('data-rotate') }); if (r.ok) location.reload(); });
document.getElementById('warpBtn').onclick = async () => { document.getElementById('warpMsg').textContent = '…'; const r = await api('warp', {}); document.getElementById('warpMsg').textContent = r.ok ? '✓' : (r.error || 'error'); if (r.ok) setTimeout(() => location.reload(), 600); };
async function warpConf(pro) { const r = await fetch('/' + SP + '/api/warp/conf' + (pro ? '?pro=1' : '')); const out = document.getElementById('warpOut'); out.style.display = 'block'; out.textContent = await r.text(); }
document.getElementById('warpConfBtn').onclick = () => warpConf(false);
document.getElementById('warpProBtn').onclick = () => warpConf(true);
</script></body></html>`;
}
