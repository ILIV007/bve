// bve — panel UI (server-rendered shell + small client JS).
// v1.4.0 redesign: deeper deep-sea craft (layered glow, glassy cards,
// accordion subscriptions, raw-subscription card, Clients tab, channel
// footer), 9 languages from src/i18n.js (server-rendered, persisted
// in cfg.lang; fa/ar RTL), short-code language switcher.
// Clean-room implementation; structure ideas only from BPB/edgetunnel.
// Agent: Rick
import { buildDescriptors, servedDescriptors } from './sub/engine.js';
import { PORT_LADDER_TLS, PORT_LADDER_PLAIN, subCountOptions, validSubCount, SUB_COUNT_DEFAULT } from './config.js';
import { STRINGS, LANGS, validLang, isRtl } from './i18n.js';

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Recommended clients (A3) — official repos / App Store listings only,
// verified 2026-11-24 (see CHANGELOG v1.4.0). Nekoray and NekoBox are
// ARCHIVED and deliberately absent (their successor is Throne);
// Streisand, FoXray and Shadowrocket have no public repo, so they link
// to the App Store. `store` picks the link label (GitHub / App Store).
const CLIENTS = [
  { platform: 'platformAndroid', items: [
    { name: 'v2rayNG', note: 'noteV2rayNGAndroid', url: 'https://github.com/2dust/v2rayNG', store: 'github' },
    { name: 'Hiddify', note: 'noteHiddifyAndroid', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Karing', note: 'noteKaring', url: 'https://github.com/KaringX/karing', store: 'github' },
    { name: 'Throne for Android', note: 'noteThroneAndroid', url: 'https://github.com/throneproj/ThroneForAndroid', store: 'github' },
    { name: 'SFA', note: 'noteSfa', url: 'https://github.com/SagerNet/sing-box-for-android', store: 'github' },
  ] },
  { platform: 'platformIos', items: [
    { name: 'Hiddify', note: 'noteHiddifyIos', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Karing', note: 'noteKaring', url: 'https://github.com/KaringX/karing', store: 'github' },
    { name: 'Streisand', note: 'noteStreisandIos', url: 'https://apps.apple.com/app/streisand/id6450534064', store: 'appstore' },
    { name: 'FoXray', note: 'noteFoxrayIos', url: 'https://apps.apple.com/app/foxray/id6448898396', store: 'appstore' },
    { name: 'Shadowrocket', note: 'noteShadowrocket', url: 'https://apps.apple.com/app/shadowrocket/id932747118', store: 'appstore' },
    { name: 'SFI', note: 'noteSfi', url: 'https://github.com/SagerNet/sing-box-for-apple', store: 'github' },
  ] },
  { platform: 'platformWindows', items: [
    { name: 'v2rayN', note: 'noteV2rayNWindows', url: 'https://github.com/2dust/v2rayN', store: 'github' },
    { name: 'Clash Verge Rev', note: 'noteClashVergeWindows', url: 'https://github.com/clash-verge-rev/clash-verge-rev', store: 'github' },
    { name: 'FlClash', note: 'noteFlclash', url: 'https://github.com/chen08209/FlClash', store: 'github' },
    { name: 'Hiddify', note: 'noteHiddifyWindows', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Karing', note: 'noteKaring', url: 'https://github.com/KaringX/karing', store: 'github' },
    { name: 'Throne', note: 'noteThroneWindows', url: 'https://github.com/throneproj/Throne', store: 'github' },
    { name: 'SFW', note: 'noteSfw', url: 'https://github.com/SagerNet/sing-box/releases', store: 'github' },
  ] },
  { platform: 'platformMacos', items: [
    { name: 'v2rayN', note: 'noteV2rayNMacos', url: 'https://github.com/2dust/v2rayN', store: 'github' },
    { name: 'Clash Verge Rev', note: 'noteClashVergeMacos', url: 'https://github.com/clash-verge-rev/clash-verge-rev', store: 'github' },
    { name: 'Hiddify', note: 'noteHiddifyMacos', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Throne', note: 'noteThroneMacos', url: 'https://github.com/throneproj/Throne', store: 'github' },
    { name: 'Streisand', note: 'noteStreisandMacos', url: 'https://apps.apple.com/app/streisand/id6450534064', store: 'appstore' },
    { name: 'FoXray', note: 'noteFoxrayMacos', url: 'https://apps.apple.com/app/foxray/id6448898396', store: 'appstore' },
    { name: 'SFM', note: 'noteSfm', url: 'https://github.com/SagerNet/sing-box-for-apple/releases', store: 'github' },
  ] },
  { platform: 'platformLinux', items: [
    { name: 'v2rayN', note: 'noteV2rayNLinux', url: 'https://github.com/2dust/v2rayN', store: 'github' },
    { name: 'Clash Verge Rev', note: 'noteClashVergeLinux', url: 'https://github.com/clash-verge-rev/clash-verge-rev', store: 'github' },
    { name: 'FlClash', note: 'noteFlclash', url: 'https://github.com/chen08209/FlClash', store: 'github' },
    { name: 'Hiddify', note: 'noteHiddifyLinux', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Throne', note: 'noteThroneLinux', url: 'https://github.com/throneproj/Throne', store: 'github' },
    { name: 'SFL', note: 'noteSfl', url: 'https://github.com/SagerNet/sing-box/releases', store: 'github' },
  ] },
];

const CSS = `
:root{--bg:#060b16;--bg2:#0a1428;--card:#0d1930;--card2:#0a1428;--line:#1d2f4d;--line2:#2a4470;--txt:#e9f1fb;--mut:#93a7c4;--mut2:#5f7492;--acc:#35c4b5;--acc2:#2aa79a;--accink:#03211d;--sea:#a8dadc;--ok:#7ee2a8;--warn:#f5c169;--bad:#f28b7d;--radius:16px}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;color:var(--txt);min-height:100vh;-webkit-font-smoothing:antialiased;
background:
radial-gradient(1000px 480px at 18% -160px,#0f3d3a66 0%,transparent 60%),
radial-gradient(900px 520px at 88% -120px,#12294f66 0%,transparent 60%),
radial-gradient(1200px 600px at 50% 115%,#0a1a2e 0%,var(--bg) 70%)}
.wrap{max-width:1040px;margin:0 auto;padding:24px 16px 56px}
header.top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:2px 0 20px;padding-bottom:16px;border-bottom:1px solid #16283f}
header.top .row code{max-width:44vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;word-break:normal}
.brand{display:flex;align-items:center;gap:13px}
.badge{width:48px;height:48px;border-radius:14px;background:linear-gradient(145deg,#134741,#0d1c38);border:1px solid var(--line2);display:flex;align-items:center;justify-content:center;font-size:27px;box-shadow:0 0 28px #35c4b52e, inset 0 1px 0 #ffffff14}
.logo{font-size:28px;font-weight:800;letter-spacing:.4px;line-height:1}
.logo span{color:var(--acc)}
.tagline{font-size:12.5px;color:var(--mut);margin-top:3px}
.pill{display:inline-block;font-size:11px;color:var(--mut);border:1px solid var(--line);border-radius:999px;padding:2px 8px;margin-inline-start:8px;vertical-align:middle}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
button{background:var(--acc);color:var(--accink);border:0;border-radius:10px;padding:10px 16px;font-size:14px;cursor:pointer;font-weight:600;transition:background-color .15s ease,transform .1s ease,box-shadow .15s ease;box-shadow:0 2px 10px #00000040}
button:hover{background:var(--acc2)}
button:active{transform:scale(.97)}
:focus-visible{outline:2px solid var(--sea);outline-offset:2px}
button.ghost{background:transparent;border:1px solid var(--line);color:var(--txt);font-weight:500;box-shadow:none}
button.ghost:hover{border-color:var(--line2);background:#ffffff08}
button.danger{background:transparent;border:1px solid #5b2b2b;color:var(--bad);font-weight:500;box-shadow:none}
button.sm{padding:6px 11px;font-size:13px}
.langswitch{display:inline-flex;border:1px solid var(--line);border-radius:999px;overflow:hidden}
.langswitch button{background:transparent;border:0;color:var(--mut);font-size:12px;font-weight:700;padding:6px 9px;border-radius:0;box-shadow:none;letter-spacing:.3px}
.langswitch button:hover{background:#ffffff08;color:var(--txt)}
.langswitch a{background:transparent;color:var(--mut);font-size:12px;font-weight:700;padding:6px 9px;text-decoration:none;letter-spacing:.3px}
.langswitch a:hover{background:#ffffff08;color:var(--txt)}
.langswitch a.on{background:var(--acc);color:var(--accink)}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:0 0 18px}
@media(max-width:860px){.stats{grid-template-columns:repeat(2,1fr)}}
@media(max-width:460px){.stats{grid-template-columns:1fr}}
.stat{background:linear-gradient(180deg,#0f1d38,var(--card2));border:1px solid var(--line);border-radius:var(--radius);padding:15px 16px;box-shadow:inset 0 1px 0 #ffffff0a, 0 8px 24px #0000002e;position:relative;overflow:hidden}
.stat::before{content:'';position:absolute;inset:0 0 auto 0;height:2px;background:linear-gradient(90deg,transparent,#35c4b566,transparent)}
.stat .k{font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.8px;margin-bottom:8px}
.stat .v{font-size:19px;font-weight:700;display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums}
.stat .s{font-size:12.5px;color:var(--mut);margin-top:6px;line-height:1.55;word-break:break-all}
.dot{width:9px;height:9px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 4px #22c55e22;flex:none}
.dot.off{background:var(--warn);box-shadow:0 0 0 4px #f59e0b22}
.tabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid var(--line);margin:2px 0 18px}
.tab{background:transparent;border:0;color:var(--mut);font-size:14.5px;font-weight:600;padding:11px 15px;cursor:pointer;border-bottom:2px solid transparent;border-radius:8px 8px 0 0;box-shadow:none}
.tab:hover{color:var(--txt);background:#ffffff06}
.tab.on{color:var(--txt);border-bottom-color:var(--acc)}
.card{background:linear-gradient(180deg,#0e1a33,var(--card2));border:1px solid var(--line);border-radius:var(--radius);padding:18px;margin:12px 0;box-shadow:inset 0 1px 0 #ffffff0a, 0 8px 24px #00000026}
.card.accent{border-color:#3d2f10;background:linear-gradient(180deg,#1a1508,var(--card2))}
.card.raw{border-color:#1d5a52;background:linear-gradient(180deg,#0c2422,var(--card2))}
.card.raw .rawpill{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.8px;color:var(--accink);background:var(--acc);border-radius:6px;padding:3px 8px;margin-inline-end:8px}
h2{font-size:12.5px;margin:0 0 12px;color:var(--mut);text-transform:uppercase;letter-spacing:.8px}
h3{font-size:15.5px;margin:0;text-wrap:balance}
.chip{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:13px;margin:0 6px 6px 0;cursor:pointer;color:var(--txt)}
.chip input{width:auto;margin:0;accent-color:var(--acc)}
.num{width:90px;display:inline-block}
.grouphead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px}
.groupnote{font-size:12.5px;color:var(--mut)}
.sub{display:flex;justify-content:space-between;gap:10px;padding:11px 0;border-bottom:1px dashed #1a2c48;align-items:center}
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
.mut{color:var(--mut);font-size:13px;line-height:1.6}.ok{color:var(--ok)}
.center{max-width:410px;margin:11vh auto;padding:0 16px}
.err{color:var(--bad);font-size:14px;min-height:18px}
pre.out{white-space:pre-wrap;word-break:break-all;font-size:12px;background:var(--bg2);border:1px solid var(--line);border-radius:9px;padding:10px;display:none}
.modal{position:fixed;inset:0;background:#04070dd9;display:none;align-items:center;justify-content:center;z-index:50;padding:16px}
.modal.open{display:flex}
.modal .box{background:var(--card);border:1px solid var(--line2);border-radius:16px;padding:20px;max-width:340px;width:100%;text-align:center}
.modal img{width:250px;height:250px;background:#fff;border-radius:10px}
.modal code{display:block;margin-top:10px}
details.acc{margin:12px 0}
details.acc summary{list-style:none;cursor:pointer;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;padding:14px 18px;border:1px solid var(--line);border-radius:var(--radius);background:linear-gradient(180deg,#0e1a33,var(--card2));transition:border-color .15s ease}
details.acc summary::-webkit-details-marker{display:none}
details.acc summary:hover{border-color:var(--line2)}
details.acc[open ] summary{border-bottom-left-radius:0;border-bottom-right-radius:0;border-bottom-color:transparent}
details.acc summary .chev{margin-inline-start:auto;color:var(--mut);transition:transform .18s ease;font-size:13px}
details.acc[open ] summary .chev{transform:rotate(90deg);color:var(--acc)}
details.acc .accbody{border:1px solid var(--line);border-top:0;border-radius:0 0 var(--radius) var(--radius);padding:4px 18px 10px;background:linear-gradient(180deg,var(--card2),var(--card2))}
details.acc.accent summary{border-color:#3d2f10;background:linear-gradient(180deg,#1a1508,var(--card2))}
details.acc.accent .accbody{border-color:#3d2f10}
.clientrow{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px dashed #1a2c48;align-items:center}
.clientrow:last-child{border-bottom:0}
.clientrow .nm{font-size:14.5px;font-weight:700}
.clientrow .nt{font-size:12.5px;color:var(--mut);margin-top:2px;line-height:1.5}
.clientrow a.gh{flex:none;color:var(--sea);font-size:13px;font-weight:600;text-decoration:none;border:1px solid var(--line2);border-radius:8px;padding:7px 12px;white-space:nowrap}
.clientrow a.gh:hover{border-color:var(--acc);color:var(--acc)}
footer{text-align:center;color:var(--mut2);font-size:12.5px;line-height:1.8;margin-top:28px}
footer a.chan{display:inline-flex;align-items:center;gap:6px;color:var(--sea);font-weight:700;text-decoration:none;border:1px solid var(--line2);border-radius:999px;padding:5px 13px;font-size:13px;background:#35c4b50d}
footer a.chan:hover{border-color:var(--acc)}
[dir=rtl] label,[dir=rtl] h2,[dir=rtl] .stat .k{text-align:right}
[dir=rtl] .sub code{direction:ltr;text-align:left}
[dir=rtl] details.acc summary .chev{transform:scaleX(-1)}
[dir=rtl] details.acc[open ] summary .chev{transform:scaleX(-1) rotate(90deg)}
`;

export function loginPage(cfg, error = '') {
  const lang = validLang(cfg && cfg.lang);
  const S = STRINGS[lang];
  // v1.4.0 (I): the login page is unauthenticated and public, so it
  // carries no brand, no panel name, no tagline — just a sign-in form.
  // The 🪼 bve identity lives only behind auth (panel page).
  return `<!doctype html><html lang="${lang}" dir="${isRtl(lang) ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(S.signin)}</title><style>${CSS}</style></head><body>
<div class="center">
<div class="row" style="justify-content:center;margin-bottom:12px"><span class="langswitch">${LANGS.map((l) => `<a href="?lang=${l.code}" class="${l.code === lang ? 'on' : ''}" title="${esc(l.name)}">${l.code}</a>`).join('')}</span></div>
<div class="card"><h2>${esc(S.loginTitle)}</h2>
<form method="post" action="">
<label>${esc(S.username)}</label><input name="username" autocomplete="username" required autofocus>
<label>${esc(S.passwordLabel)}</label><input name="password" type="password" autocomplete="current-password" required>
<div class="err">${esc(error)}</div>
<button style="width:100%">${esc(S.signin)}</button></form></div>
<p class="mut">${esc(S.loginNote)}</p></div></body></html>`;
}

export function panelPage(cfg, host) {
  const lang = validLang(cfg.lang);
  const S = STRINGS[lang];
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
    ['plain', S.plain, 'plainNote'],
    ['enhanced', S.enhanced, 'enhancedNote'],
    ['ech', S.ech, 'echNote'],
  ];
  const formats = [['', S.fmtBase64], ['xray', 'Xray JSON'], ['singbox', 'sing-box'], ['clash', 'Clash']];
  const rowsFor = (v, vLabel) => formats.map(([f, fLabel]) => {
    const url = subUrl(v, f);
    return `<div class="sub"><div style="min-width:0"><div class="fmt">${vLabel} — ${fLabel}</div><code title="${esc(url)}">${esc(url)}</code></div>
<div class="row" style="flex:none"><button class="ghost sm" data-qr="${esc(qrUrl(v, f))}" data-qrlabel="${esc(vLabel + ' — ' + fLabel)}" data-qrurl="${esc(url)}" data-i18n="qr">QR</button><button class="ghost sm" data-copy="${esc(url)}" data-i18n="copy">Copy</button></div></div>`;
  }).join('');
  let subGroups = '';
  for (const [v, vLabel, noteKey] of groups) {
    const open = v === 'plain' ? ' open' : '';
    subGroups += `<details class="acc"${open}><summary><h3>${vLabel}</h3><span class="groupnote" data-i18n="${noteKey}">${esc(S[noteKey])}</span><span class="chev">▸</span></summary><div class="accbody">${rowsFor(v, vLabel)}</div></details>`;
  }
  const rescueUrl = `${origin}/${sp}/rescue`;
  subGroups += `<details class="acc accent"><summary><h3>🛟 <span data-i18n="rescue">${esc(S.rescue)}</span></h3><span class="groupnote" data-i18n="rescueNote">${esc(S.rescueNote)}</span><span class="chev">▸</span></summary><div class="accbody">
<div class="sub"><div style="min-width:0"><div class="fmt">${esc(S.rescue)} — ${esc(S.fmtBase64)}</div><code title="${esc(rescueUrl)}">${esc(rescueUrl)}</code></div>
<div class="row" style="flex:none"><button class="ghost sm" data-qr="/${sp}/qr/rescue" data-qrlabel="${esc(S.rescue)}" data-qrurl="${esc(rescueUrl)}" data-i18n="qr">QR</button><button class="ghost sm" data-copy="${esc(rescueUrl)}" data-i18n="copy">Copy</button></div></div></div></details>`;
  const rawUrl = subUrl('plain', '');
  const rawCard = `<div class="card raw"><div class="grouphead"><h3><span class="rawpill">RAW</span><span data-i18n="rawsub">${esc(S.rawsub)}</span></h3></div>
<p class="mut" style="margin:0 0 10px" data-i18n="rawsubNote">${esc(S.rawsubNote)}</p>
<div class="sub" style="border-bottom:0;padding:0"><div style="min-width:0"><code title="${esc(rawUrl)}">${esc(rawUrl)}</code></div>
<div class="row" style="flex:none"><button class="ghost sm" data-qr="${esc(qrUrl('plain', ''))}" data-qrlabel="${esc(S.rawsub)}" data-qrurl="${esc(rawUrl)}" data-i18n="qr">QR</button><button class="ghost sm" data-copy="${esc(rawUrl)}" data-i18n="copy">Copy</button></div></div></div>`;

  let clientsHtml = '';
  for (const g of CLIENTS) {
    const rows = g.items.map((c) => `<div class="clientrow"><div style="min-width:0"><div class="nm">${esc(c.name)}</div><div class="nt">${esc(S[c.note])}</div></div><a class="gh" href="${esc(c.url)}" target="_blank" rel="noopener">${c.store === 'appstore' ? 'App Store ↗' : 'GitHub ↗'}</a></div>`).join('');
    clientsHtml += `<div class="card"><h2>${esc(S[g.platform])}</h2>${rows}</div>`;
  }

  const cleanText = (cfg.cleanIPs || []).map((e) => (typeof e === 'string' ? e : `${e.address}${e.port ? ':' + e.port : ''}${e.remark ? '#' + e.remark : ''}`)).join('\n');
  const tokenTail = cfg.updateToken ? esc(String(cfg.updateToken).slice(-4)) : '';
  // v1.4.1 (M16): panelRunsVersion is a "{v}" template so RTL/tricky
  // word orders (fa, tr, …) keep the version in the right place.
  const runsParts = S.panelRunsVersion.split('{v}');

  return `<!doctype html><html lang="${lang}" dir="${isRtl(lang) ? 'rtl' : 'ltr'}" id="html"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>🪼 bve — panel</title><style>${CSS}</style></head><body>
<div class="wrap">
<header class="top">
<div class="brand"><div class="badge">🪼</div><div><div class="logo">bve<span>.</span><span class="pill">v${esc(cfg.version || '')}</span></div><div class="tagline" data-i18n="tagline">${esc(S.tagline)}</div></div></div>
<div class="row"><code>${esc(host)}</code><span class="langswitch" id="langSwitch">${LANGS.map((l) => `<button data-lang="${l.code}" class="${l.code === lang ? 'on' : ''}" title="${esc(l.name)}">${l.code}</button>`).join('')}</span>
<form method="post" action="/${sp}/logout" style="margin:0"><button class="ghost sm" data-i18n="logout">${esc(S.logout)}</button></form></div></header>

<div class="stats">
<div class="stat"><div class="k" data-i18n="status">${esc(S.status)}</div><div class="v"><span class="dot"></span><span data-i18n="online">${esc(S.online)}</span></div><div class="s">${esc(host)} · v${esc(cfg.version || '')}<br>UUID <code>${esc(cfg.uuid)}</code></div></div>
<div class="stat"><div class="k" data-i18n="configs">${esc(S.configs)}</div><div class="v">${served.length + (cfg.warp ? 2 : 0)}</div><div class="s">VLESS ${count('vless')} · Trojan ${count('trojan')} · SS ${count('ss')}${cfg.warp ? ' · Warp 2' : ''}<br>${esc(S.configsSub.replace('{n}', String(descriptors.length)).replace('{m}', String(subCount)))}</div></div>
<div class="stat"><div class="k" data-i18n="cleanips">${esc(S.cleanips)}</div><div class="v">${cleanCount}</div><div class="s">${esc(S.cleanipsSub)}</div></div>
<div class="stat"><div class="k" data-i18n="warpstat">${esc(S.warpstat)}</div><div class="v"><span class="dot${cfg.warp ? '' : ' off'}"></span><span data-i18n="${cfg.warp ? 'configured' : 'notconfigured'}">${cfg.warp ? esc(S.configured) : esc(S.notconfigured)}</span></div><div class="s">${cfg.warp ? esc(cfg.warp.endpoint || '') : '—'}</div></div>
</div>

<nav class="tabs">
<button class="tab on" data-tab="subs" data-i18n="subs">${esc(S.subs)}</button>
<button class="tab" data-tab="cleanip" data-i18n="cleanip">${esc(S.cleanip)}</button>
<button class="tab" data-tab="warp" data-i18n="warp">${esc(S.warp)}</button>
<button class="tab" data-tab="clients" data-i18n="clients">${esc(S.clients)}</button>
<button class="tab" data-tab="settings" data-i18n="settings">${esc(S.settings)}</button>
</nav>

<section data-pane="subs">
<p class="mut" data-i18n="subnote" style="margin:2px 0 10px">${esc(S.subnote)}</p>
${rawCard}
${subGroups}
</section>

<section data-pane="cleanip" hidden>
<div class="card"><h2 data-i18n="cleanipTitle">${esc(S.cleanipTitle)}</h2>
<p class="mut" data-i18n="cleanipNote" style="margin-top:0">${esc(S.cleanipNote)}</p>
<textarea id="cleanIPs" spellcheck="false">${esc(cleanText)}</textarea>
<div class="row" style="margin-top:12px"><button id="cleanSaveBtn" data-i18n="save">${esc(S.save)}</button><span class="mut"><span id="cleanCount">${cleanCount}</span> <span data-i18n="entries">${esc(S.entries)}</span></span><span class="mut" id="cleanMsg"></span></div>
<h3 style="margin-top:20px">⚡ <span data-i18n="speedTitle">${esc(S.speedTitle)}</span></h3>
<p class="mut" style="margin:4px 0 0" data-i18n="speedNote">${esc(S.speedNote)}</p>
<div class="row" style="margin-top:10px"><button id="speedBtn" data-i18n="speedBtn">${esc(S.speedBtn)}</button><button class="ghost" id="rankClearBtn" data-i18n="speedClear">${esc(S.speedClear)}</button><span class="mut" id="speedMsg"></span></div>
<div id="speedOut" style="margin-top:10px">${rankingLine ? `<p class="mut" style="margin:0">${esc(S.savedRanking.replace('{date}', (cfg.cleanIPRankedAt || '').slice(0, 10)))}<br>${rankingLine}</p>` : ''}</div></div>
</section>

<section data-pane="warp" hidden>
<div class="card"><h2 data-i18n="warp">${esc(S.warp)}</h2>
<div class="row"><button id="warpBtn" data-i18n="genwarp">${esc(S.genwarp)}</button><span class="mut" id="warpMsg">${cfg.warp ? esc(S.warpReady) : esc(S.warpEmpty)}</span></div>
<h3 style="margin-top:16px" data-i18n="noiseTitle">${esc(S.noiseTitle)}</h3>
<p class="mut" style="margin:4px 0 0" data-i18n="noiseNote">${esc(S.noiseNote)}</p>
<div class="row" style="margin-top:8px">
<label style="margin:0">Jc <input class="num" id="noiseJc" type="number" min="1" max="10" value="${(cfg.warpNoise || {}).jc ?? 5}"></label>
<label style="margin:0">Jmin <input class="num" id="noiseJmin" type="number" min="10" max="500" value="${(cfg.warpNoise || {}).jmin ?? 50}"></label>
<label style="margin:0">Jmax <input class="num" id="noiseJmax" type="number" min="10" max="1000" value="${(cfg.warpNoise || {}).jmax ?? 100}"></label>
<button class="ghost" id="noiseSaveBtn" data-i18n="save">${esc(S.save)}</button><span class="mut" id="noiseMsg"></span></div>
<div class="row" style="margin-top:10px"><button class="ghost" id="warpConfBtn" data-i18n="warpconf">${esc(S.warpconf)}</button><button class="ghost" id="warpProBtn" data-i18n="warppro">${esc(S.warppro)}</button></div>
<pre class="out" id="warpOut"></pre></div>
</section>

<section data-pane="clients" hidden>
<p class="mut" data-i18n="clientsNote" style="margin:2px 0 10px">${esc(S.clientsNote)}</p>
${clientsHtml}
</section>

<section data-pane="settings" hidden>
<div class="grid">
<div class="card"><h2 data-i18n="conn">${esc(S.conn)}</h2>
<label data-i18n="proxyip">${esc(S.proxyip)}</label><input id="proxyIP" value="${esc(cfg.proxyIP || '')}" placeholder="203.0.113.10 or host:port">
<label><input type="checkbox" id="nat64" style="width:auto" ${cfg.nat64 === false ? '' : 'checked'}> <span data-i18n="nat64">${esc(S.nat64)}</span></label>
<label data-i18n="ssmethod">${esc(S.ssmethod)}</label>
<select id="ssMethod"><option ${cfg.ssMethod === 'aes-256-gcm' ? 'selected' : ''}>aes-256-gcm</option><option ${cfg.ssMethod === 'aes-128-gcm' ? 'selected' : ''}>aes-128-gcm</option></select>
<label data-i18n="subCountLabel">${esc(S.subCountLabel)}</label>
<select id="subCount">${subCountOptions().map((n) => `<option value="${n}" ${subCount === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
<label data-i18n="dohLabel">${esc(S.dohLabel)}</label>
<input id="dohUpstream" value="${esc(cfg.dohUpstream || 'https://cloudflare-dns.com/dns-query')}">
<label data-i18n="echLabel">${esc(S.echLabel)}</label>
<input id="echServerName" value="${esc(cfg.echServerName || 'cloudflare-ech.com')}">
<label data-i18n="fpLabel">${esc(S.fpLabel)}</label>
<select id="fingerprint">${['chrome', 'firefox', 'safari', 'ios', 'android', 'random', 'unsafe'].map((f) => `<option ${cfg.fingerprint === f ? 'selected' : ''}>${f}</option>`).join('')}</select>
<label data-i18n="portsTlsLabel">${esc(S.portsTlsLabel)}</label>
<div>${PORT_LADDER_TLS.map((p) => `<label class="chip"><input type="checkbox" data-ports-tls value="${p}" ${!cfg.portsTls || cfg.portsTls.includes(p) ? 'checked' : ''}> ${p}</label>`).join('')}</div>
<label data-i18n="portsPlainLabel">${esc(S.portsPlainLabel)}</label>
<div>${PORT_LADDER_PLAIN.map((p) => `<label class="chip"><input type="checkbox" data-ports-plain value="${p}" ${!cfg.portsPlain || cfg.portsPlain.includes(p) ? 'checked' : ''}> ${p}</label>`).join('')}</div>
<div class="row" style="margin-top:14px"><button id="saveBtn" data-i18n="save">${esc(S.save)}</button><span class="mut" id="saveMsg"></span></div></div>

<div class="card"><h2 data-i18n="account">${esc(S.account)}</h2>
<h3 style="margin:0 0 4px" data-i18n="password">${esc(S.password)}</h3>
<label data-i18n="current">${esc(S.current)}</label><input id="curPass" type="password">
<label data-i18n="next">${esc(S.next)}</label><input id="newPass" type="password">
<div class="row" style="margin-top:12px"><button id="passBtn" data-i18n="change">${esc(S.change)}</button><span class="mut" id="passMsg"></span></div>
<h2 style="margin-top:20px" data-i18n="rotate">${esc(S.rotate)}</h2>
<div class="row"><button class="danger" data-rotate="uuid">UUID</button><button class="danger" data-rotate="trojan">Trojan</button><button class="danger" data-rotate="ss">Shadowsocks</button></div></div>
</div>

<div class="card" style="margin-top:16px"><h2>🔄 <span data-i18n="updateTitle">${esc(S.updateTitle)}</span></h2>
<p class="mut" style="margin-top:0">${esc(runsParts[0] || '')}<b>v${esc(cfg.version || '')}</b>${esc(runsParts[1] || '')} <span id="updLatest"></span></p>
<div class="row"><button class="ghost" id="updCheckBtn" data-i18n="checkUpdates">${esc(S.checkUpdates)}</button><button id="updApplyBtn" disabled data-i18n="updateNow">${esc(S.updateNow)}</button><span class="mut" id="updMsg"></span></div>
<label data-i18n="tokenLabel">${esc(S.tokenLabel)}</label>
<input id="updToken" type="password" autocomplete="off" placeholder="${cfg.updateToken ? esc(S.tokenSaved + ' ••••' + tokenTail + ' — ' + S.replaceTokenHint) : esc(S.tokenPlaceholder)}">
<p class="mut" style="margin:6px 0 0" data-i18n="tokenNote">${esc(S.tokenNote)}</p>
<div class="row" style="margin-top:10px"><button class="ghost" id="updSaveBtn" data-i18n="save">${esc(S.save)}</button>
${cfg.updateToken ? `<button class="ghost" id="updRemoveBtn" data-i18n="tokenRemove">${esc(S.tokenRemove)}</button>` : ''}
<label style="margin:0"><input type="checkbox" id="autoUpdate" style="width:auto" ${cfg.autoUpdate ? 'checked' : ''}> ${esc(S.autoUpdateWeekly)}</label><span class="mut" id="updSaveMsg"></span></div>
<p class="mut" style="margin:6px 0 0" data-i18n="updateAutoNote">${esc(S.updateAutoNote)}</p></div>

<div class="card" style="margin-top:16px"><h2>🤖 <span data-i18n="botTitle">${esc(S.botTitle)}</span></h2>
<p class="mut" style="margin-top:0">${cfg.botToken ? `${esc(S.botConnectedAs)} <b>@${esc(cfg.botUsername || '')}</b> · ${esc(cfg.botChatId ? S.botOwnerBound : S.botOwnerNotBound)}` : esc(S.botEmpty)}</p>
<label>${esc(S.botTokenLabel)}</label>
<input id="botToken" type="password" autocomplete="off" placeholder="${cfg.botToken ? esc(S.tokenSaved + ' — ' + S.replaceTokenHint) : '123456789:AA…'}">
<div class="row" style="margin-top:10px"><button id="botConnectBtn" data-i18n="botConnect">${esc(S.botConnect)}</button><button class="ghost" id="botDisconnectBtn" data-i18n="botDisconnect">${esc(S.botDisconnect)}</button><span class="mut" id="botMsg"></span></div>
<p class="mut" style="margin:6px 0 0" data-i18n="botNote">${esc(S.botNote)}</p>
${cfg.botToken && !cfg.botChatId && cfg.botBindCode ? `<p class="mut" style="margin:6px 0 0">${esc(S.botBindCodeLabel || 'Binding code:')}</p><div class="row" style="margin-top:6px"><code id="botBindCode" style="font-size:18px;letter-spacing:2px">${esc(cfg.botBindCode)}</code><button class="ghost" id="botBindCodeBtn">${esc(S.botBindCodeRegen || 'New code')}</button><span class="mut" id="botBindCodeMsg"></span></div><p class="mut" style="margin:6px 0 0">${esc(S.botBindCodeHint || 'Send /start followed by this code to your bot within 10 minutes. A new code invalidates the old one.')}</p>` : ''}</div>
</section>

<footer>🪼 bve — personal panel · <a class="chan" href="https://t.me/ILIVIR3" target="_blank" rel="noopener">🌀 @ILIVIR3</a><br><span data-i18n="channelLine">${esc(S.channelLine)}</span></footer>
</div>

<div class="modal" id="qrModal"><div class="box">
<div class="fmt" id="qrLabel" style="font-weight:700;margin-bottom:12px"></div>
<img id="qrImg" alt="QR code">
<code id="qrUrl"></code>
<div style="margin-top:14px"><button class="ghost" id="qrClose" data-i18n="close">${esc(S.close)}</button></div>
</div></div>

<script>
const SP = ${JSON.stringify(sp)};
const WARP_CONFIGURED = ${cfg.warp ? 'true' : 'false'};
const STRINGS = ${JSON.stringify(STRINGS)};
let lang = ${JSON.stringify(lang)};
const S = () => STRINGS[lang] || STRINGS.en;
function applyLang() {
  const html = document.getElementById('html');
  html.lang = lang;
  html.dir = (lang === 'fa' || lang === 'ar') ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => { const k = el.getAttribute('data-i18n'); if (S()[k]) el.textContent = S()[k]; });
}
document.querySelectorAll('#langSwitch [data-lang]').forEach((b) => b.onclick = async () => {
  const next = b.getAttribute('data-lang');
  if (next === lang) return;
  const r = await api('settings', { lang: next });
  if (r.ok) location.reload();
});
let tab = localStorage.getItem('bve-tab') || 'subs';
function applyTab() {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-tab') === tab));
  document.querySelectorAll('[data-pane]').forEach((s) => { s.hidden = s.getAttribute('data-pane') !== tab; });
  localStorage.setItem('bve-tab', tab);
}
document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.getAttribute('data-tab'); applyTab(); });
applyTab();
applyLang();
document.querySelectorAll('[data-copy]').forEach((b) => b.onclick = async () => { await navigator.clipboard.writeText(b.getAttribute('data-copy')); const old = b.textContent; b.textContent = S().copied; setTimeout(() => b.textContent = old, 1200); });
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
  document.getElementById('saveMsg').textContent = r.ok ? S().savedMsg : (r.error || S().genericError);
  if (r.ok) setTimeout(() => location.reload(), 700);
};
document.getElementById('noiseSaveBtn').onclick = async () => {
  const r = await api('settings', { warpNoise: { jc: Number(document.getElementById('noiseJc').value), jmin: Number(document.getElementById('noiseJmin').value), jmax: Number(document.getElementById('noiseJmax').value) } });
  document.getElementById('noiseMsg').textContent = r.ok ? '✓' : (r.error || S().genericError);
};
document.getElementById('updCheckBtn').onclick = async () => {
  const msg = document.getElementById('updMsg'); msg.textContent = S().checkingMsg;
  const r = await api('update', { do: 'check' });
  if (!r.ok) { msg.textContent = r.error || S().checkFailed; return; }
  document.getElementById('updLatest').textContent = S().latestAvailable.replace('{v}', r.latest);
  document.getElementById('updApplyBtn').disabled = !r.updateAvailable;
  msg.textContent = r.updateAvailable ? S().updateAvailMsg : S().latestMsg;
};
document.getElementById('updApplyBtn').onclick = async () => {
  const msg = document.getElementById('updMsg'); msg.textContent = S().updatingMsg;
  const r = await api('update', { do: 'apply' });
  if (!r.ok) { msg.textContent = r.error || S().updateFailedMsg; return; }
  msg.textContent = r.updated ? S().updatedMsg.replace('{v}', r.to) : S().latestMsg;
};
document.getElementById('updSaveBtn').onclick = async () => {
  const r = await api('settings', { updateToken: document.getElementById('updToken').value.trim(), autoUpdate: document.getElementById('autoUpdate').checked });
  document.getElementById('updSaveMsg').textContent = r.ok ? '✓' : (r.error || S().genericError);
  if (r.ok) setTimeout(() => location.reload(), 700);
};
const updRemoveBtn = document.getElementById('updRemoveBtn');
if (updRemoveBtn) updRemoveBtn.onclick = async () => {
  const r = await api('settings', { clearUpdateToken: true });
  document.getElementById('updSaveMsg').textContent = r.ok ? '✓' : (r.error || S().genericError);
  if (r.ok) setTimeout(() => location.reload(), 700);
};
document.getElementById('botConnectBtn').onclick = async () => {
  const msg = document.getElementById('botMsg'); msg.textContent = S().checkingMsg;
  const r = await api('bot', { do: 'connect', token: document.getElementById('botToken').value.trim() });
  msg.textContent = r.ok ? S().botConnectedMsg.replace('{username}', r.username) : (r.error || S().botConnectFailed);
  if (r.ok) setTimeout(() => location.reload(), 1200);
};
const botBindCodeBtn = document.getElementById('botBindCodeBtn');
if (botBindCodeBtn) botBindCodeBtn.onclick = async () => {
  const r = await api('bot', { do: 'bind-code' });
  if (r.ok && r.code) { document.getElementById('botBindCode').textContent = r.code; document.getElementById('botBindCodeMsg').textContent = '✓'; }
  else document.getElementById('botBindCodeMsg').textContent = r.error || S().genericError;
};
document.getElementById('botDisconnectBtn').onclick = async () => {
  const r = await api('bot', { do: 'disconnect' });
  document.getElementById('botMsg').textContent = r.ok ? S().botDisconnected : (r.error || S().genericError);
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
    msg.textContent = S().speedTesting.replace('{i}', String(i + 1)).replace('{n}', String(CANDIDATES.length)).replace('{ip}', CANDIDATES[i]);
    results.push({ address: CANDIDATES[i], ms: await timeIP(CANDIDATES[i]) });
  }
  results.sort((a, b) => a.ms - b.ms);
  out.innerHTML = '<p class="mut" style="margin:0">' + S().speedFastest + '</p>' + results.map((r, i) => '<div class="sub"><div class="fmt">' + (i + 1) + '. ' + r.address + '</div><code>' + r.ms + ' ms</code></div>').join('');
  const r = await api('cleanip-rank', { results });
  msg.textContent = r.ok ? S().speedSavedMsg : (r.error || S().speedSaveFailed);
  btn.disabled = false;
};
document.getElementById('rankClearBtn').onclick = async () => {
  const r = await api('cleanip-rank', { clear: true });
  document.getElementById('speedMsg').textContent = r.ok ? S().speedClearedMsg : (r.error || S().genericError);
  if (r.ok) setTimeout(() => location.reload(), 700);
};
const cleanArea = document.getElementById('cleanIPs');
cleanArea.addEventListener('input', () => { document.getElementById('cleanCount').textContent = cleanArea.value.split(/\\r?\\n/).filter((l) => l.trim()).length; });
document.getElementById('cleanSaveBtn').onclick = async () => {
  const r = await api('settings', { cleanIPsText: cleanArea.value });
  document.getElementById('cleanMsg').textContent = r.ok ? '✓' : (r.error || S().genericError);
  if (r.ok) setTimeout(() => location.reload(), 600);
};
document.getElementById('passBtn').onclick = async () => {
  const r = await api('password', { current: document.getElementById('curPass').value, next: document.getElementById('newPass').value });
  document.getElementById('passMsg').textContent = r.ok ? '✓' : (r.error || S().genericError);
};
document.querySelectorAll('[data-rotate]').forEach((b) => b.onclick = async () => { if (!confirm('Regenerate ' + b.getAttribute('data-rotate') + '? Existing clients must be updated.')) return; const r = await api('rotate', { what: b.getAttribute('data-rotate') }); if (r.ok) location.reload(); });
document.getElementById('warpBtn').onclick = async () => {
  // v1.4.1: re-registering overwrites the existing Warp identity, and
  // the API refuses it without {"force": true} (409) — so an existing
  // identity always asks first, and only a confirmed click sends force.
  if (WARP_CONFIGURED && !confirm(S().warpRegenConfirm)) return;
  document.getElementById('warpMsg').textContent = '…';
  const r = await api('warp', WARP_CONFIGURED ? { force: true } : {});
  document.getElementById('warpMsg').textContent = r.ok ? S().warpReady : (r.error || S().genericError);
  if (r.ok) setTimeout(() => location.reload(), 600);
};
async function warpConf(pro) { const r = await fetch('/' + SP + '/api/warp/conf' + (pro ? '?pro=1' : '')); const out = document.getElementById('warpOut'); out.style.display = 'block'; out.textContent = await r.text(); }
document.getElementById('warpConfBtn').onclick = () => warpConf(false);
document.getElementById('warpProBtn').onclick = () => warpConf(true);
</script></body></html>`;
}
