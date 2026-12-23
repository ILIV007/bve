// bve — panel UI (server-rendered shell + small client JS).
import { buildDescriptors, servedDescriptors } from './sub/engine.js';
import { PORT_LADDER_TLS, PORT_LADDER_PLAIN, subCountOptions, validSubCount, SUB_COUNT_DEFAULT } from './config.js';
import { STRINGS, LANGS, validLang, isRtl } from './i18n.js';

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Inline sun/moon glyphs: no network font, no emoji dependence for a control glyph.
const FAVICON = 'data:image/svg+xml,%3Csvg xmlns=%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2714%27 fill=%27%230b0b0d%27/%3E%3Ctext x=%2732%27 y=%2747%27 font-size=%2742%27 text-anchor=%27middle%27 font-family=%27Segoe UI Emoji,Apple Color Emoji,Noto Color Emoji,sans-serif%27%3E%F0%9F%A4%BF%3C/text%3E%3C/svg%3E';
const FAVICON_LINKS = `<link rel="icon" type="image/svg+xml" href="${FAVICON}"><link rel="shortcut icon" href="${FAVICON}">`;
const THEME_SVG = '<svg class="i-moon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="i-sun" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="display:none"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const COPY_SVG = '<svg class="i-copy" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const CHECK_SVG = '<svg class="i-check" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
const THEME_JS = `(function(){var r=document.documentElement;function paint(){var light=r.dataset.theme==='light';document.querySelectorAll('[data-theme-toggle]').forEach(function(b){b.querySelector('.i-moon').style.display=light?'none':'';b.querySelector('.i-sun').style.display=light?'':'none';});}function set(t){r.dataset.theme=t;r.style.colorScheme=t;try{localStorage.setItem('p-theme',t)}catch(e){}paint();}document.querySelectorAll('[data-theme-toggle]').forEach(function(b){b.addEventListener('click',function(){set(r.dataset.theme==='light'?'dark':'light')})});paint();})();`;

const CLIENTS = [
  { platform: 'platformAndroid', icon: '🤖', color: '#3DDC84', items: [
    { name: 'v2rayNG', note: 'noteV2rayNGAndroid', url: 'https://github.com/2dust/v2rayNG', store: 'github' },
    { name: 'Hiddify', note: 'noteHiddifyAndroid', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Karing', note: 'noteKaring', url: 'https://github.com/KaringX/karing', store: 'github' },
    { name: 'Throne', note: 'noteThroneAndroid', url: 'https://github.com/throneproj/ThroneForAndroid', store: 'github' },
    { name: 'SFA', note: 'noteSfa', url: 'https://github.com/SagerNet/sing-box-for-android', store: 'github' },
  ] },
  { platform: 'platformIos', icon: '🍎', color: '#ffffff', items: [
    { name: 'Hiddify', note: 'noteHiddifyIos', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Karing', note: 'noteKaring', url: 'https://github.com/KaringX/karing', store: 'github' },
    { name: 'Streisand', note: 'noteStreisandIos', url: 'https://apps.apple.com/app/streisand/id6450534064', store: 'appstore' },
    { name: 'FoXray', note: 'noteFoxrayIos', url: 'https://apps.apple.com/app/foxray/id6448898396', store: 'appstore' },
    { name: 'Shadowrocket', note: 'noteShadowrocket', url: 'https://apps.apple.com/app/shadowrocket/id932747118', store: 'appstore' },
    { name: 'SFI', note: 'noteSfi', url: 'https://github.com/SagerNet/sing-box-for-apple', store: 'github' },
  ] },
  { platform: 'platformWindows', icon: '🪟', color: '#00ADE9', items: [
    { name: 'v2rayN', note: 'noteV2rayNWindows', url: 'https://github.com/2dust/v2rayN', store: 'github' },
    { name: 'Clash Verge Rev', note: 'noteClashVergeWindows', url: 'https://github.com/clash-verge-rev/clash-verge-rev', store: 'github' },
    { name: 'FlClash', note: 'noteFlclash', url: 'https://github.com/chen08209/FlClash', store: 'github' },
    { name: 'Hiddify', note: 'noteHiddifyWindows', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Karing', note: 'noteKaring', url: 'https://github.com/KaringX/karing', store: 'github' },
    { name: 'Throne', note: 'noteThroneWindows', url: 'https://github.com/throneproj/Throne', store: 'github' },
    { name: 'SFW', note: 'noteSfw', url: 'https://github.com/SagerNet/sing-box/releases', store: 'github' },
  ] },
  { platform: 'platformMacos', icon: '🍏', color: '#a3a3a3', items: [
    { name: 'v2rayN', note: 'noteV2rayNMacos', url: 'https://github.com/2dust/v2rayN', store: 'github' },
    { name: 'Clash Verge Rev', note: 'noteClashVergeMacos', url: 'https://github.com/clash-verge-rev/clash-verge-rev', store: 'github' },
    { name: 'Hiddify', note: 'noteHiddifyMacos', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Throne', note: 'noteThroneMacos', url: 'https://github.com/throneproj/Throne', store: 'github' },
    { name: 'Streisand', note: 'noteStreisandMacos', url: 'https://apps.apple.com/app/streisand/id6450534064', store: 'appstore' },
    { name: 'FoXray', note: 'noteFoxrayMacos', url: 'https://apps.apple.com/app/foxray/id6448898396', store: 'appstore' },
    { name: 'SFM', note: 'noteSfm', url: 'https://github.com/SagerNet/sing-box-for-apple/releases', store: 'github' },
  ] },
  { platform: 'platformLinux', icon: '🐧', color: '#FCC624', items: [
    { name: 'v2rayN', note: 'noteV2rayNLinux', url: 'https://github.com/2dust/v2rayN', store: 'github' },
    { name: 'Clash Verge Rev', note: 'noteClashVergeLinux', url: 'https://github.com/clash-verge-rev/clash-verge-rev', store: 'github' },
    { name: 'FlClash', note: 'noteFlclash', url: 'https://github.com/chen08209/FlClash', store: 'github' },
    { name: 'Hiddify', note: 'noteHiddifyLinux', url: 'https://github.com/hiddify/hiddify-app', store: 'github' },
    { name: 'Karing', note: 'noteKaring', url: 'https://github.com/KaringX/karing', store: 'github' },
    { name: 'Throne', note: 'noteThroneLinux', url: 'https://github.com/throneproj/Throne', store: 'github' },
    { name: 'SFL', note: 'noteSfl', url: 'https://github.com/SagerNet/sing-box/releases', store: 'github' },
  ] },
];

const CSS = `
/* ── OpenClaw-derived token system (aliases keep every selector stable) ── */
:root,html[data-theme="dark"]{color-scheme:dark;
 --oc-bg-page:#101012;--oc-bg-surface:#19191c;--oc-bg-elevated:#202024;
 --oc-text-primary:#ededed;--oc-text-secondary:#bcbcc4;--oc-text-muted:#9a9aa2;
 --oc-accent-primary:#f5654a;--oc-accent-hover:#e05540;--oc-accent-deep:#b23a28;
 --oc-accent-secondary:#f6a94a;--oc-accent-secondary-deep:#c47a1e;
 --oc-border-subtle:#9a9aa22e;--oc-border-strong:#9a9aa259;
 --oc-surface-interactive:#ededed14;--oc-surface-interactive-hover:#ededed29;
 --oc-focus-ring:#f5654ab8;--oc-selection-bg:#f5654a47;
 --bg:var(--oc-bg-page);--bg2:var(--oc-bg-surface);--surface:var(--oc-bg-surface);--surface2:var(--oc-bg-elevated);
 --line:var(--oc-border-subtle);--line2:var(--oc-border-strong);
 --txt:var(--oc-text-primary);--mut:var(--oc-text-secondary);--mut2:var(--oc-text-muted);
 --acc:var(--oc-accent-primary);--acc2:var(--oc-accent-hover);--accink:#101012;
 --ok:#4fc8ae;--warn:#e8b23f;--bad:#f0654d;
 --radius:8px;--radius-lg:12px;--tap:44px;--ease:cubic-bezier(.23,1,.32,1);
 --dot:rgba(237,237,240,.14);--dot-acc:rgba(245,101,74,.42);
 --shadow-sm:0 1px 2px #0000001f;--shadow:0 8px 24px -6px #00000047;
 --mono:ui-monospace,"SF Mono","Fira Code","JetBrains Mono",Menlo,monospace;
 --font-body:"Switzer",system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif; --font-display:"Sentient",Georgia,serif; --font-mono:var(--mono)}
html[data-theme="light"]{color-scheme:light;
 --oc-bg-page:#f6f5f3;--oc-bg-surface:#eceae6;--oc-bg-elevated:#ffffff;
 --oc-text-primary:#17171a;--oc-text-secondary:#46464e;--oc-text-muted:#63636c;
 --oc-accent-primary:#b23a28;--oc-accent-hover:#9c3222;--oc-accent-deep:#7f281b;
 --oc-accent-secondary:#b45309;--oc-accent-secondary-deep:#8f3f07;
 --oc-border-subtle:#17171a24;--oc-border-strong:#17171a3d;
 --oc-surface-interactive:#17171a12;--oc-surface-interactive-hover:#17171a24;
 --oc-focus-ring:#b23a2894;--oc-selection-bg:#b23a2833;--accink:#fff;
 --dot:rgba(23,23,27,.16);--dot-acc:rgba(178,58,40,.30);
 --ok:#0d6a5c;--warn:#8a5a00;--bad:#a52a10}
::selection{background:var(--oc-selection-bg)}
*{box-sizing:border-box}
html,body{margin:0;min-height:100vh;color:var(--txt);font-family:var(--font-body);-webkit-font-smoothing:antialiased;background:var(--bg)}
a.skip{position:absolute;inset-inline-start:-9999px;top:8px;z-index:100;background:var(--acc);color:var(--accink);padding:10px 14px;border-radius:var(--radius);font-weight:700;text-decoration:none}
a.skip:focus{inset-inline-start:16px}
.wrap{max-width:1200px;margin:0 auto;padding:28px 24px 72px}
@media(max-width:600px){.wrap{padding:20px 16px 56px}}

/* ── Backdrop: the wizard's dot layers, same theme (v1.5.9) ──
   Fixed, decorative only, no images. Travel is an exact multiple of the
   background-size so the loop never jumps; reduced-motion stops it. */
.bg{position:fixed;inset:0;z-index:0;overflow:hidden;pointer-events:none}
.bg>*{position:absolute;display:block}
.bg .dots{inset:-30px;background-image:radial-gradient(circle,var(--dot) 1.4px,transparent 2px);background-size:24px 24px;opacity:1;
 -webkit-mask-image:linear-gradient(to bottom,#000 65%,transparent);mask-image:linear-gradient(to bottom,#000 65%,transparent);
 animation:bgDots 34s linear infinite;will-change:transform;backface-visibility:hidden}
.bg .dots2{inset:-90px;background-image:radial-gradient(circle,var(--dot-acc) 2px,transparent 2.8px);background-size:72px 72px;opacity:.6;
 -webkit-mask-image:linear-gradient(to bottom,#000 55%,transparent);mask-image:linear-gradient(to bottom,#000 55%,transparent);
 animation:bgDotsAcc 44s linear infinite reverse;will-change:transform;backface-visibility:hidden}
@keyframes bgDots{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,-24px,0)}}
@keyframes bgDotsAcc{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,-72px,0)}}
@media(max-width:720px){.bg .dots2{animation:none}}
@media(prefers-reduced-motion:reduce){.bg .dots,.bg .dots2{animation:none!important}}
.wrap,.center{position:relative;z-index:1}

/* ── First-run bar (v1.5.9): minimal, bottom of the page, once per browser ── */
.frbar{position:fixed;inset-inline:0;bottom:0;z-index:60;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;
 padding:12px 16px;background:var(--surface);border-top:1px solid var(--line);box-shadow:0 -12px 32px -18px #000000a8;font-size:13px;color:var(--mut)}
.frbar[hidden]{display:none}
.frbar .frtext{max-width:min(760px,70vw);line-height:1.5}
.frbar button{flex:none}
@media(max-width:600px){.frbar{padding:10px 12px;gap:8px}.frbar .frtext{max-width:100%;order:-1}}
/* the Telegram card sits first in Settings and is deliberately hard to miss */
.botcard{border-color:color-mix(in srgb,var(--acc) 45%,var(--line));box-shadow:0 0 0 1px color-mix(in srgb,var(--acc) 16%,transparent),var(--shadow)}

/* ── Header / topbar ── */
header.top{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:16px;margin:0 0 26px;padding:14px 0;border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px);flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:12px}
.badge{width:40px;height:40px;flex:none;border-radius:var(--radius);background:var(--surface);border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:21px}
.logo{font-size:20px;font-weight:700;letter-spacing:-.02em;line-height:1.1}
.tagline{font-size:12px;color:var(--mut2);font-family:var(--mono);margin-top:2px}
.top-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}

/* ── Flat action buttons (no gradient, no colored shadow) ── */
button{display:inline-flex;justify-content:center;align-items:center;gap:8px;min-height:40px;padding:8px 16px;border-radius:var(--radius);border:1px solid transparent;background:var(--acc);color:var(--accink);font:inherit;font-size:14px;font-weight:700;line-height:1.2;cursor:pointer;touch-action:manipulation;transition:background .16s var(--ease),color .16s var(--ease),transform .16s var(--ease),border-color .16s var(--ease)}
button:hover{background:var(--acc2)}
button:active{transform:scale(.995)}
button:disabled{opacity:.45;cursor:default;transform:none}
button.ghost{background:transparent;border-color:var(--line);color:var(--mut)}
button.ghost:hover{background:var(--oc-surface-interactive-hover);color:var(--txt);border-color:var(--line2)}
button.danger{background:transparent;border-color:color-mix(in srgb,var(--bad) 45%,transparent);color:var(--bad)}
button.danger:hover{background:color-mix(in srgb,var(--bad) 12%,transparent);border-color:var(--bad)}
button.sm{padding:6px 12px;min-height:var(--tap);font-size:12.5px;border-radius:6px}
@media(pointer:fine){button.sm{min-height:32px}}
:focus-visible{outline:2px solid var(--oc-focus-ring);outline-offset:3px}
.theme-toggle{flex:0 0 auto;width:36px;min-height:36px;padding:0;background:transparent;border-color:var(--line);color:var(--mut)}
.top-gh{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;gap:6px;width:36px;height:36px;min-height:36px;padding:0;border:1px solid var(--line);border-radius:8px;color:var(--mut);background:transparent}
.top-gh:hover,.top-gh:focus-visible{color:var(--txt);border-color:var(--acc)}
.top-gh.on{width:auto;padding:0 10px;color:var(--txt);border-color:var(--acc)}
.gh-nm{font:600 12px/1 var(--mono);white-space:nowrap;max-width:52vw;overflow:hidden;text-overflow:ellipsis}
.theme-toggle:hover{background:var(--oc-surface-interactive-hover);color:var(--txt)}

/* ── Lang switch ── */
.langswitch{display:inline-flex;border:1px solid var(--line);border-radius:999px;overflow:hidden;background:var(--bg2)}
.langswitch button{background:transparent;border:0;color:var(--mut);font-size:12px;font-weight:600;padding:5px 11px;min-height:var(--tap);border-radius:0;font-family:var(--mono)}
.langswitch button:hover,.langswitch button.on{background:var(--oc-surface-interactive);color:var(--txt)}
.langswitch button.on{background:var(--acc);color:var(--accink)}

/* ── Stats: shared-edge grid (no gap, one border) ── */
.stats{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);border-radius:var(--radius-lg);overflow:hidden;margin:0 0 24px;background:var(--surface)}
.stat{border:0;border-inline-end:1px solid var(--line);border-radius:0;box-shadow:none;background:transparent;padding:18px 20px}
.stat:last-child{border-inline-end:0}
@media(max-width:860px){.stats{grid-template-columns:repeat(2,1fr)}.stat:nth-child(2n){border-inline-end:0}.stat:nth-child(-n+2){border-bottom:1px solid var(--line)}}
@media(max-width:460px){.stats{grid-template-columns:1fr}.stat{border-inline-end:0}.stat:not(:last-child){border-bottom:1px solid var(--line)}}
.stat .k{font-size:12px;color:var(--acc);text-transform:uppercase;letter-spacing:.08em;font-family:var(--mono);font-weight:700;margin-bottom:9px}
.stat .v{font-size:20px;font-weight:700;letter-spacing:-.01em;display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums;margin-bottom:5px}
.stat .s{font-size:12px;color:var(--mut2);line-height:1.6;word-break:break-all;font-family:var(--mono)}
.dot{width:7px;height:7px;border-radius:50%;background:var(--ok);flex:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 18%,transparent)}
.dot.off{background:var(--warn);box-shadow:0 0 0 3px color-mix(in srgb,var(--warn) 18%,transparent)}

/* ── Tabs ── */
.tabs{display:flex;gap:2px;flex-wrap:nowrap;border-bottom:1px solid var(--line);margin:4px 0 22px;overflow-x:auto;scrollbar-width:none}
.tabs::-webkit-scrollbar{display:none}
.tab{background:transparent;border:0;color:var(--mut2);font-size:13.5px;font-weight:600;padding:12px 14px;min-height:var(--tap);cursor:pointer;border-radius:0;white-space:nowrap;position:relative;border-bottom:2px solid transparent;box-shadow:none;transition:color .16s var(--ease),background .16s var(--ease)}
.tab:hover{color:var(--txt)}
.tab.on{color:var(--txt);border-bottom-color:var(--acc)}
.tab:focus-visible{outline-offset:-2px}

/* ── Cards ── */
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-lg);padding:22px;margin:14px 0}
.card:first-child{margin-top:0}
h2{font-size:12px;margin:0 0 12px;color:var(--acc);text-transform:uppercase;letter-spacing:.06em;font-family:var(--mono);font-weight:700;display:flex;align-items:center;gap:8px}
h3{font-size:15.5px;margin:0 0 10px;font-weight:700;letter-spacing:-.01em}
.grouphead{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:6px}
.groupnote{font-size:12px;color:var(--mut2);font-family:var(--mono)}
.sec-head{display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin:0 0 12px}
.sec-head h2{margin:0}

/* ── Reveal card (clean, no lock) ── */
.reveal-card{background:var(--surface);border-style:dashed}
.reveal-card.open{border-style:solid;border-color:color-mix(in srgb,var(--acc) 55%,transparent)}
.reveal-card .eyebrow{font-size:12px;font-family:var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--acc);font-weight:700;margin-bottom:6px}
.reveal-card h2{font-size:21px;text-transform:none;letter-spacing:-.02em;font-family:inherit;color:var(--txt);margin:0 0 6px;font-weight:700}
.reveal-card p{margin:0;color:var(--mut);font-size:13.5px;line-height:1.65;max-width:58ch}
.reveal-btn{margin-top:16px}
#revealBody{animation:none}
@media(prefers-reduced-motion:no-preference){#revealBody:not([hidden]){animation:revealIn .18s var(--ease)}}
@keyframes revealIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}

/* ── Segmented pickers (os-tabs) ── */
.seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;background:var(--bg)}
.seg>*{border:0;border-inline-end:1px solid var(--line);border-bottom:2px solid transparent;background:transparent;color:var(--mut2);font-family:var(--mono);font-size:12.5px;min-height:var(--tap);padding:11px 14px;font-weight:600;cursor:pointer;border-radius:0;box-shadow:none;text-align:center;transition:color .16s var(--ease),background .16s var(--ease)}
.seg>*:last-child{border-inline-end:0}
.seg>*:hover{color:var(--txt);background:var(--oc-surface-interactive)}
.seg>*.on{color:var(--txt);background:var(--oc-surface-interactive);border-bottom-color:var(--acc)}
@media(max-width:620px){.seg{grid-auto-flow:row;grid-auto-columns:auto}.seg>*{border-inline-end:0;border-bottom-width:1px}.seg>*.on{border-bottom-color:var(--acc)}}

.pickrow{display:grid;gap:10px;grid-template-columns:repeat(3,1fr);margin:0 0 14px}
@media(max-width:760px){.pickrow{grid-template-columns:1fr}}
.pick{position:relative;overflow:hidden;text-align:start;background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);padding:13px 15px;cursor:pointer;color:var(--mut)}
.pick:hover{border-color:var(--line2)}
.pick.on{border-color:var(--acc);color:var(--txt)}
.pick.on::after{content:"";position:absolute;inset:auto 0 0;height:64%;pointer-events:none;background:linear-gradient(0deg,color-mix(in srgb,var(--acc) 16%,transparent),transparent 70%)}
.pick b{display:block;font-size:13.5px;font-weight:700;color:var(--txt);position:relative;z-index:1}
.pick span{display:block;font-size:12px;color:var(--mut2);margin-top:3px;line-height:1.5;position:relative;z-index:1}
.linkbox{margin-top:0}

/* ── Code line + real copy button ── */
.code-line{display:flex;align-items:center;gap:8px;background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);padding:4px 6px 4px 12px}
.code-line code{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;line-height:1.7;border:0;background:none;padding:0;font-family:var(--mono);user-select:all}
.copy-btn{flex:0 0 32px;width:32px;min-height:32px;padding:0;background:var(--oc-surface-interactive);color:var(--mut2);opacity:.75;border:0}
.copy-btn:hover,.copy-btn:focus-visible,.copy-btn.copied{opacity:1;background:var(--oc-surface-interactive-hover);color:var(--txt)}
.copy-btn .i-check{display:none}
.copy-btn.copied .i-copy{display:none}
.copy-btn.copied .i-check{display:inline}
.copy-btn.copied{color:var(--ok)}
.copy-btn.copy-failed{color:var(--bad)}
.linkmeta{display:flex;gap:14px;flex-wrap:wrap;margin:12px 2px 0;color:var(--mut2);font-size:12px;font-family:var(--mono)}
.extralinks{margin-top:18px;border-top:1px solid var(--line);padding-top:16px;display:grid;gap:10px}
.minilink{display:flex;align-items:center;justify-content:space-between;gap:12px;background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);padding:11px 14px;flex-wrap:wrap}
.minilink .t{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.minilink .t b{font-size:13px}
.minilink .t span{font-size:12px;color:var(--mut2);line-height:1.5}
.minilink .acts{display:flex;gap:6px;flex:none}

.sub{display:flex;justify-content:space-between;gap:10px;padding:11px 0;border-bottom:1px solid var(--line);align-items:center}
.sub:last-child{border-bottom:0}
.sub .fmt{font-size:13px;font-weight:600;font-family:var(--mono)}
code{background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:3px 8px;font-size:12px;font-family:var(--mono);word-break:break-all}
input,textarea,select{background:var(--bg);border:1px solid var(--line);color:var(--txt);border-radius:var(--radius);padding:10px 12px;font-size:14px;font-family:inherit;width:100%;min-height:42px;transition:border-color .16s var(--ease),box-shadow .16s var(--ease)}
input:focus-visible,textarea:focus-visible,select:focus-visible{border-color:var(--acc);outline:2px solid var(--oc-focus-ring);outline-offset:2px}
textarea{min-height:140px;font-family:var(--mono);font-size:12.5px;line-height:1.6;padding-block:10px}
label{font-size:12.5px;color:var(--mut);display:block;margin:13px 0 6px;font-weight:500}
label:first-child{margin-top:0}
label.check{display:flex;align-items:center;gap:9px;cursor:pointer;margin:0;font-size:13px}
label.check input{width:17px;height:17px;min-width:0;min-height:0;accent-color:var(--acc)}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:700px){.grid{grid-template-columns:1fr}}
.mut{color:var(--mut);font-size:13px;line-height:1.65}
.mut2{color:var(--mut2)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.center{max-width:430px;margin:9vh auto;padding:0 16px}
.center .card{padding:26px}
.center .card h2{font-size:12px}
.err{color:var(--bad);font-size:13.5px;min-height:18px}
pre.out{white-space:pre-wrap;word-break:break-all;font-size:12px;background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);padding:12px;display:none;font-family:var(--mono);line-height:1.6}

.modal{position:fixed;inset:0;background:color-mix(in srgb,var(--bg) 72%,transparent);display:none;align-items:center;justify-content:center;z-index:50;padding:16px;backdrop-filter:blur(6px)}
.modal.open{display:flex}
.modal .box{background:var(--surface);border:1px solid var(--line2);border-radius:var(--radius-lg);padding:22px;max-width:340px;width:100%;text-align:center;box-shadow:var(--shadow)}
.modal img{width:230px;height:230px;background:#fff;border-radius:var(--radius)}
.modal code{display:block;margin-top:12px}

/* ── Clients: shared-edge integration cards ── */
.clients{display:grid;gap:0;border:1px solid var(--line);border-radius:var(--radius-lg);overflow:hidden}
.intcard{background:var(--surface);border:0;border-bottom:1px solid var(--line);border-radius:0}
.intcard:last-child{border-bottom:0}
.intcard>header{display:flex;align-items:center;gap:11px;padding:14px 18px;border-bottom:1px solid var(--line);background:var(--bg)}
.intcard .ic{font-size:19px;width:34px;height:34px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:var(--radius);background:var(--surface);border:1px solid var(--line)}
.intcard h3{margin:0;font-size:14px}
.intcard .sub2{font-size:12px;color:var(--mut2);font-family:var(--mono)}
.introw{display:flex;align-items:center;gap:12px;padding:11px 18px;border-bottom:1px solid var(--line)}
.introw:last-child{border-bottom:0}
.introw .nm{font-size:13.5px;font-weight:600}
.introw .nt{font-size:12px;color:var(--mut2);margin-top:2px;line-height:1.5}
.introw a.gh{margin-inline-start:auto;flex:none;display:inline-flex;align-items:center;gap:5px;color:var(--acc);font-size:12px;font-weight:700;text-decoration:none;border:1px solid var(--line);border-radius:6px;padding:6px 11px;min-height:var(--tap);white-space:nowrap;font-family:var(--mono);transition:border-color .16s var(--ease),background .16s var(--ease),color .16s var(--ease)}
@media(pointer:fine){.introw a.gh{min-height:30px}}
.introw a.gh:hover{border-color:var(--acc);color:var(--acc);background:color-mix(in srgb,var(--acc) 10%,transparent)}

footer{text-align:center;color:var(--mut2);font-size:12px;line-height:1.8;margin-top:28px;font-family:var(--mono)}
[dir=rtl] .stat .k,[dir=rtl] label,[dir=rtl] h2{text-align:right}
[dir=rtl] .code-line code,[dir=rtl] .sub code{direction:ltr;text-align:left}
[dir=rtl] .sec-head .section-link svg{scale:-1 1}
.chip{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--line);border-radius:999px;padding:5px 12px;min-height:var(--tap);font-size:12px;margin:0 6px 6px 0;cursor:pointer;color:var(--txt);font-family:var(--mono)}
.chip input{width:auto;min-width:0;min-height:0;accent-color:var(--acc)}
.chip:has(input:checked){border-color:color-mix(in srgb,var(--acc) 55%,transparent)}
.num{width:112px;display:inline-block;min-height:38px;font-family:var(--mono)}
/* a number field is not a checkbox: undo the label.check sizing for .num */
label.check input.num,input.num{width:112px;height:38px;min-height:38px;padding:8px 10px;text-align:center}
.scanlist{display:grid;grid-template-columns:1fr 1fr;gap:0;margin-top:4px;border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
@media(max-width:640px){.scanlist{grid-template-columns:1fr}}
.scanrow{display:flex;align-items:center;gap:9px;padding:9px 12px;border-bottom:1px solid var(--line);cursor:pointer;margin:0;font-size:13px}
.scanrow:hover{background:var(--oc-surface-interactive)}
.scanrow:nth-child(odd){border-inline-end:1px solid var(--line)}
.scanrow .scanbox{width:16px;height:16px;min-height:0;accent-color:var(--acc);flex:none}
.scanrow code{border:0;background:none;padding:0;font-size:12px}
.scanrow .ms{margin-inline-start:auto;font-family:var(--mono);font-size:12px;color:var(--mut2);white-space:nowrap}
.scanrow:nth-child(-n+3) .ms{color:var(--ok);font-weight:700}
.langmenu{display:inline-block;margin-top:14px}
.langmenu>summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);border-radius:999px;padding:6px 14px;min-height:var(--tap);font-size:12px;font-family:var(--mono);color:var(--mut);font-weight:600}
.langmenu>summary::-webkit-details-marker{display:none}
.langmenu>summary:hover{color:var(--txt);border-color:var(--line2)}
.langmenu[open]>summary{color:var(--txt);border-color:var(--acc)}
.langmenu .langgrid{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:10px;max-width:330px}
.langmenu .langgrid a{display:inline-flex;align-items:center;justify-content:center;min-width:46px;min-height:38px;border:1px solid var(--line);border-radius:7px;color:var(--mut);text-decoration:none;font-size:12px;font-family:var(--mono);font-weight:600;padding:0 8px}
.langmenu .langgrid a:hover{border-color:var(--line2);color:var(--txt)}
.langmenu .langgrid a[aria-current=page]{background:var(--acc);border-color:var(--acc);color:var(--accink)}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}

/* ── Motion contract: one kill-switch, coarse-pointer tap targets ── */
@media(prefers-reduced-motion:reduce){
  *,*::before,*::after{scroll-behavior:auto !important;transition-duration:.01ms !important;animation-duration:.01ms !important;animation-iteration-count:1 !important}
}
@media(pointer:coarse){
  button.sm,.introw a.gh,.langswitch button{min-height:var(--tap)}
  input,select{min-height:var(--tap);font-size:16px}
}
`;


export function loginPage(cfg, error = '') {
  const lang = validLang(cfg && cfg.lang);
  const S = STRINGS[lang];
  return `<!doctype html><html lang="${lang}" dir="${isRtl(lang) ? 'rtl' : 'ltr'}" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>${esc(S.signin)}</title>${FAVICON_LINKS}<script>(function(){try{var t=localStorage.getItem('p-theme');if(t!=='light'&&t!=='dark')t=(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t}catch(e){}})()</script><style>${CSS}</style></head><body>
<div class="bg" aria-hidden="true"><i class="dots"></i><i class="dots2"></i></div><div class="center">
<a class="skip" href="#login-form">${esc(S.signin)}</a>
<div class="brand" style="margin-bottom:18px"><div class="badge" aria-hidden="true">🤿</div><div><div class="logo">${esc(cfg.panelName || 'panel')}</div><div class="tagline">${esc(S.loginNote)}</div></div><button type="button" class="theme-toggle" data-theme-toggle aria-label="${esc(S.themeToggle || 'Switch theme')}" title="${esc(S.themeToggle || 'Switch theme')}" style="margin-inline-start:auto">${THEME_SVG}</button></div>
<div class="card"><h2><span aria-hidden="true">🔑</span> ${esc(S.loginTitle)}</h2>
<form method="post" action="" id="login-form">
<label for="lu">${esc(S.username)}</label><input id="lu" name="username" autocomplete="username" required autofocus>
<label for="lp">${esc(S.passwordLabel)}</label><input id="lp" name="password" type="password" autocomplete="current-password" required>
<div class="err" role="alert">${esc(error)}</div>
<button style="width:100%">${esc(S.signin)}</button></form>
<div style="text-align:center"><details class="langmenu"><summary aria-label="${esc(S.language)}">🌐 <span>${esc(S.language)}</span></summary><div class="langgrid" role="group" aria-label="${esc(S.language)}">${LANGS.map((l) => `<a href="?lang=${l.code}" lang="${l.code}" title="${esc(l.name)}" aria-current="${l.code === lang ? 'page' : 'false'}">${l.code.toUpperCase()}</a>`).join('')}</div></details></div>
</div>
</div></body></html>`;
}

/* v1.5.4b — render memo. The panel page is ~165 KB of HTML and measured ~20 ms
   of CPU on the built bundle, while a Worker isolate rebuilds the identical page
   for the same config on every view. The key is the full config JSON (2.4 KB,
   tens of microseconds to stringify), so any settings change is automatically a
   different key — there is no invalidation logic to get wrong. Four entries ×
   165 KB stays ~0.7 MB inside the 128 MB isolate budget. */
const PAGE_MEMO = new Map();
export function panelPage(cfg, host) {
  const key = host + '\u0000' + JSON.stringify(cfg);
  const hit = PAGE_MEMO.get(key);
  if (hit !== undefined) return hit;
  const out = renderPanelPage(cfg, host);
  if (PAGE_MEMO.size >= 4) PAGE_MEMO.delete(PAGE_MEMO.keys().next().value);
  PAGE_MEMO.set(key, out);
  return out;
}
function renderPanelPage(cfg, host) {
  const lang = validLang(cfg.lang);
  const S = STRINGS[lang];
  const sp = cfg.securePath;
  // GitHub mark: the label is derived from repoUrl and revealed on click.
  // It is never rendered as an href, so the panel never links out to the repo.
  let repoLabel = '';
  if (cfg.repoUrl) {
    try {
      const u = new URL(cfg.repoUrl);
      repoLabel = (u.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '') || u.hostname).slice(0, 64);
    } catch { repoLabel = ''; }
  }
  const q = cfg.subToken ? '?t=' + encodeURIComponent(cfg.subToken) : '';
  const subUrl = (v, f) => `https://${host}/${sp}/sub/${v}${f ? '/' + f : ''}${q}`;
  const qrUrl = (v, f) => `/${sp}/qr/${v}${f ? '/' + f : ''}${q}`;
  const descriptors = buildDescriptors(cfg, host);
  const served = servedDescriptors(cfg, host);
  const count = (p) => served.filter((d) => d.protocol === p).length;
  const subCount = validSubCount(cfg.subCount) || SUB_COUNT_DEFAULT;
  // v1.5.9 (audit): IPv6 entries must keep their full address — the old
  // `split(':')[0]` turned `2606:4700::1` into `2606` and probed a bogus host.
  const candAddr = (e) => {
    if (typeof e !== 'string') return e && e.address ? String(e.address) : '';
    const raw = e.split('#')[0].trim();
    const m = raw.match(/^\[([^\]]+)\](?::\d+)?$/);
    if (m) return m[1];
    if (/^[0-9a-fA-F:]+$/.test(raw) && raw.includes('::')) return raw;
    return raw.split(':')[0];
  };
  const cleanCandidates = [...new Set((cfg.cleanIPs || []).map(candAddr).filter(Boolean))];
  const rankingLine = Array.isArray(cfg.cleanIPRanking) && cfg.cleanIPRanking.length
    ? cfg.cleanIPRanking.map((r) => `${esc(r.address)} · ${r.ms} ms`).join(' &nbsp;·&nbsp; ')
    : '';
  const variants = [
    ['plain', S.plain, 'plainNote'],
    ['enhanced', S.enhanced, 'enhancedNote'],
    ['ech', S.ech, 'echNote'],
  ];
  const formats = [['', S.fmtBase64], ['xray', 'Xray'], ['singbox', 'sing-box'], ['clash', 'Clash']];
  const rescueUrl = `https://${host}/${sp}/rescue${q}`;

  // ONE tidy picker: variant cards + format chips + a single copyable link.
  // The primary (plain) link is rendered as a real anchor so bots that crawl
  // the panel still find a live subscription URL without any JS.
  const pickCards = variants.map(([v, vLabel, noteKey]) =>
    `<button type="button" class="pick${v === 'plain' ? ' on' : ''}" data-variant="${v}" aria-pressed="${v === 'plain'}"><b>${esc(vLabel)}</b><span data-i18n="${noteKey}">${esc(S[noteKey])}</span></button>`).join('');
  const fmtChips = formats.map(([f, fLabel], i) =>
    `<button type="button" class="${i === 0 ? 'on' : ''}" data-format="${f}" aria-pressed="${i === 0}">${esc(fLabel)}</button>`).join('');
  const primaryUrl = subUrl('plain', '');

  let clientsHtml = '';
  for (const g of CLIENTS) {
    const rows = g.items.map((c) => `<div class="introw"><div style="min-width:0"><div class="nm">${esc(c.name)}</div><div class="nt">${esc(S[c.note])}</div></div><a class="gh" href="${esc(c.url)}" target="_blank" rel="noopener">${c.store === 'appstore' ? 'App Store ↗' : 'GitHub ↗'}</a></div>`).join('');
    clientsHtml += `<div class="intcard"><header><div class="ic" aria-hidden="true">${g.icon}</div><div><h3 data-i18n="${g.platform}">${esc(S[g.platform])}</h3><div class="sub2">${g.items.length} apps</div></div></header>${rows}</div>`;
  }

  const cleanText = (cfg.cleanIPs || []).map((e) => (typeof e === 'string' ? e : `${e.address}${e.port ? ':' + e.port : ''}${e.remark ? '#' + e.remark : ''}`)).join('\\n');
  const tokenTail = cfg.updateToken ? esc(String(cfg.updateToken).slice(-4)) : '';
  const runsParts = S.panelRunsVersion.split('{v}');

  return `<!doctype html><html lang="${lang}" dir="${isRtl(lang) ? 'rtl' : 'ltr'}" id="html"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(cfg.panelName || 'panel')} — panel</title>${FAVICON_LINKS}<script>(function(){try{var t=localStorage.getItem('p-theme');if(t!=='light'&&t!=='dark')t=(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t}catch(e){}})()</script><style>${CSS}</style></head><body>
<div class="bg" aria-hidden="true"><i class="dots"></i><i class="dots2"></i></div><div class="wrap">
<a class="skip" href="#main">${esc(S.subs)}</a>
<header class="top">
<div class="brand"><div class="badge" aria-hidden="true">🤿</div><div><div class="logo">${esc(cfg.panelName || 'panel')}</div><div class="tagline" data-i18n="tagline">${esc(S.tagline)}</div></div></div>
<div class="top-actions"><code>${esc(host)}</code>
${repoLabel ? `<button type="button" class="top-gh" id="ghBtn" aria-expanded="false" aria-controls="ghName" aria-label="GitHub" title="GitHub"><svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg><span class="gh-nm" id="ghName" hidden>${esc(repoLabel)}</span></button>` : ''}
<button type="button" class="theme-toggle" data-theme-toggle aria-label="${esc(S.themeToggle || 'Switch theme')}" title="${esc(S.themeToggle || 'Switch theme')}">${THEME_SVG}</button>
<form method="post" action="/${sp}/logout" style="margin:0"><button class="ghost sm" data-i18n="logout">${esc(S.logout)}</button></form></div></header>

<div class="stats">
<div class="stat"><div class="k" data-i18n="status">📡 ${esc(S.status)}</div><div class="v"><span class="dot"></span><span data-i18n="online">${esc(S.online)}</span></div><div class="s">${esc(host)} · v${esc(cfg.version || '')}<br>UUID <code>${esc(cfg.uuid)}</code></div></div>
<div class="stat"><div class="k" data-i18n="configs">🧩 ${esc(S.configs)}</div><div class="v">${served.length + (cfg.warp ? 2 : 0)}</div><div class="s">A ${count('vless')} · B ${count('trojan')} · C ${count('ss')}${cfg.warp ? ' · W 2' : ''}<br>${esc(S.configsSub.replace('{n}', String(descriptors.length)).replace('{m}', String(subCount)))}</div></div>
<div class="stat"><div class="k" data-i18n="cleanips">🧭 ${esc(S.cleanips)}</div><div class="v">${(cfg.cleanIPs || []).length}</div><div class="s">${esc(S.cleanipsSub)}</div></div>
<div class="stat"><div class="k" data-i18n="warpstat">🛡️ ${esc(S.warpstat)}</div><div class="v"><span class="dot${cfg.warp ? '' : ' off'}"></span><span data-i18n="${cfg.warp ? 'configured' : 'notconfigured'}">${cfg.warp ? esc(S.configured) : esc(S.notconfigured)}</span></div><div class="s">${cfg.warp ? esc(cfg.warp.endpoint || '') : '—'}</div></div>
</div>

<nav class="tabs" role="tablist" aria-label="${esc(S.tagline)}">
<button class="tab on" role="tab" aria-selected="true" data-tab="subs" data-i18n="subs">🔗 ${esc(S.subs)}</button>
<button class="tab" role="tab" aria-selected="false" data-tab="cleanip" data-i18n="cleanip">🧭 ${esc(S.cleanip)}</button>
<button class="tab" role="tab" aria-selected="false" data-tab="warp" data-i18n="warp">🛡️ ${esc(S.warp)}</button>
<button class="tab" role="tab" aria-selected="false" data-tab="clients" data-i18n="clients">📱 ${esc(S.clients)}</button>
<button class="tab" role="tab" aria-selected="false" data-tab="settings" data-i18n="settings">⚙️ ${esc(S.settings)}</button>
</nav>

<main id="main" tabindex="-1">
<section data-pane="subs">
<div class="card reveal-card" id="revealCard">
<div class="eyebrow" data-i18n="vaultTitle">${esc(S.vaultTitle)}</div>
<h2 data-i18n="subs">${esc(S.subs)}</h2>
<p id="vaultNote" data-i18n="vaultNote">${esc(S.vaultNote)}</p>
<div class="row reveal-btn"><button id="revealBtn" aria-expanded="false" aria-controls="revealBody" data-i18n="revealLinks">👁️ ${esc(S.revealLinks)}</button><span class="mut" id="revealHint"></span></div></div>

<div id="revealBody" hidden>
<div class="card" style="margin-top:0">
<div class="pickrow" role="group" aria-label="${esc(S.subs)}">${pickCards}</div>
<div class="seg" role="group" aria-label="format" style="margin-bottom:14px">${fmtChips}</div>
<div class="code-line">
<code id="mainLink" tabindex="0" style="cursor:text">${esc(primaryUrl)}</code>
<button type="button" class="copy-btn" id="copyMainBtn" data-copy="${esc(primaryUrl)}" aria-label="${esc(S.copy)}" title="${esc(S.copy)}">${COPY_SVG}${CHECK_SVG}</button>
<button class="ghost sm" id="qrMainBtn" data-qr="${esc(qrUrl('plain', ''))}" data-qrlabel="${esc(S.plain + ' — ' + S.fmtBase64)}" data-qrurl="${esc(primaryUrl)}" aria-label="${esc(S.qr)}" style="flex:none">📷</button>
</div>
<div class="linkmeta"><span id="linkKind">—</span><span data-i18n="subnote">${esc(S.subnote)}</span></div>

<div class="extralinks">
<div class="minilink"><div class="t"><b><span data-i18n="rescue">${esc(S.rescue)}</span></b><span data-i18n="rescueNote">${esc(S.rescueNote)}</span></div><div class="acts"><button class="ghost sm" data-qr="${esc(`/${sp}/qr/rescue${q}`)}" data-qrlabel="${esc(S.rescue)}" data-qrurl="${esc(rescueUrl)}" aria-label="${esc(S.qr)} — ${esc(S.rescue)}" style="flex:none">📷</button><button class="copy-btn" data-copy="${esc(rescueUrl)}" aria-label="${esc(S.copy)} — ${esc(S.rescue)}" title="${esc(S.copy)}">${COPY_SVG}${CHECK_SVG}</button></div></div>
<div class="minilink"><div class="t"><b><span data-i18n="silent">${esc(S.silent || 'Silent')}</span></b><span data-i18n="silentNote">${esc(S.silentNote || 'Stealth — minimal remark, fronted only')}</span></div><div class="acts"><button class="copy-btn" data-copy="${esc(`https://${host}/${sp}/sub/silent${q}`)}" aria-label="${esc(S.copy)} — ${esc(S.silent || 'Silent')}" title="${esc(S.copy)}">${COPY_SVG}${CHECK_SVG}</button></div></div>
<div class="minilink"><div class="t"><b><span data-i18n="rawsub">${esc(S.rawsub)}</span></b><span data-i18n="rawsubNote">${esc(S.rawsubNote)}</span></div><div class="acts"><button class="copy-btn" data-copy="${esc(primaryUrl)}" aria-label="${esc(S.copy)} — ${esc(S.rawsub)}" title="${esc(S.copy)}">${COPY_SVG}${CHECK_SVG}</button></div></div>
</div>
</div>
</div>
</section>

<section data-pane="cleanip" hidden>
<div class="card"><h2>🧭 <span data-i18n="cleanipTitle">${esc(S.cleanipTitle)}</span></h2>
<p class="mut" data-i18n="cleanipNote" id="cleanIPsNote" style="margin-top:0">${esc(S.cleanipNote)}</p>
<textarea id="cleanIPs" spellcheck="false" aria-label="${esc(S.cleanipTitle)}" aria-describedby="cleanIPsNote">${esc(cleanText)}</textarea>
<div class="row" style="margin-top:12px">
<button id="cleanSaveBtn" data-i18n="save">💾 ${esc(S.save)}</button>
<span class="mut"><span id="cleanCount">${(cfg.cleanIPs || []).length}</span> <span data-i18n="entries">${esc(S.entries)}</span></span>
<span class="mut" id="cleanMsg"></span>
</div></div>

<div class="card"><div class="sec-head"><h2>🔍 <span data-i18n="cleanSearch">${esc(S.cleanSearch || 'Search for clean IPs')}</span></h2><span class="groupnote" id="scanStatus" aria-live="polite"></span></div>
<p class="mut" style="margin-top:0" data-i18n="cleanSearchNote">${esc(S.cleanSearchNote || 'Runs entirely in your browser: Cloudflare\'s published ranges are sampled, every IP is timed against your own connection, and nothing is saved until you pick the ones you want.')}</p>
<div class="row">
<label class="check"><span data-i18n="scanDepth">${esc(S.scanDepth || 'Per range')}</span> <input class="num" id="scanDepth" type="number" min="1" max="12" value="3"></label>
<button id="scanBtn">🔍 <span data-i18n="cleanSearch">${esc(S.cleanSearch || 'Search for clean IPs')}</span></button>
<button class="ghost" id="scanClearBtn" hidden>✕ <span data-i18n="close">${esc(S.close)}</span></button>
</div>
<div id="scanResults" hidden style="margin-top:16px">
<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:10px">
<label class="check"><input type="checkbox" id="scanAll" checked> <span data-i18n="cleanSelectAll">${esc(S.cleanSelectAll || 'Select all')}</span></label>
<span class="mut" id="scanPicked"></span>
<button id="scanAddBtn">➕ <span id="scanAddLabel">${esc(S.cleanAddSelected || 'Add selected')}</span></button>
</div>
<div id="scanList" class="scanlist"></div>
</div></div>

<div class="card"><h3 style="margin-top:0">⚡ <span data-i18n="speedTitle">${esc(S.speedTitle)}</span></h3>
<p class="mut" style="margin:3px 0 0" data-i18n="speedNote">${esc(S.speedNote)}</p>
<div class="row" style="margin-top:10px"><button id="speedBtn" data-i18n="speedBtn">🏃 ${esc(S.speedBtn)}</button><button class="ghost" id="rankClearBtn" data-i18n="speedClear">${esc(S.speedClear)}</button><span class="mut" id="speedMsg"></span></div>
<div id="speedOut" style="margin-top:12px">${rankingLine ? `<p class="mut" style="margin:0">${esc(S.savedRanking.replace('{date}', (cfg.cleanIPRankedAt || '').slice(0, 10)))}<br>${rankingLine}</p>` : ''}</div></div>
</section>

<section data-pane="warp" hidden>
<div class="card"><h2>🛡️ <span data-i18n="warp">${esc(S.warp)}</span></h2>
<div class="row"><button id="warpBtn" data-i18n="genwarp">✨ ${esc(S.genwarp)}</button><span class="mut" id="warpMsg">${cfg.warp ? esc(S.warpReady) : esc(S.warpEmpty)}</span></div>
<h3 style="margin-top:18px">🎲 <span data-i18n="noiseTitle">${esc(S.noiseTitle)}</span></h3>
<p class="mut" style="margin:3px 0 0" data-i18n="noiseNote">${esc(S.noiseNote)}</p>
<div class="row" style="margin-top:8px">
<label class="check">Jc <input class="num" id="noiseJc" type="number" min="1" max="10" value="${(cfg.warpNoise || {}).jc ?? 5}"></label>
<label class="check">Jmin <input class="num" id="noiseJmin" type="number" min="10" max="500" value="${(cfg.warpNoise || {}).jmin ?? 50}"></label>
<label class="check">Jmax <input class="num" id="noiseJmax" type="number" min="10" max="1000" value="${(cfg.warpNoise || {}).jmax ?? 100}"></label>
<button class="ghost" id="noiseSaveBtn" data-i18n="save">💾 ${esc(S.save)}</button><span class="mut" id="noiseMsg"></span></div>
<div class="row" style="margin-top:12px"><button class="ghost" id="warpConfBtn" data-i18n="warpconf">📄 ${esc(S.warpconf)}</button><button class="ghost" id="warpProBtn" data-i18n="warppro">🚀 ${esc(S.warppro)}</button></div>
<pre class="out" id="warpOut"></pre></div>
</section>

<section data-pane="clients" hidden>
<p class="mut" data-i18n="clientsNote" style="margin:2px 0 12px">${esc(S.clientsNote)}</p>
<div class="clients">${clientsHtml}</div>
</section>

<section data-pane="settings" hidden>
<div class="card botcard"><h2>🤖 <span data-i18n="botTitle">${esc(S.botTitle)}</span></h2>
<p class="mut" style="margin-top:0">${cfg.botToken ? `${esc(S.botConnectedAs)} <b>@${esc(cfg.botUsername || '')}</b> · ${esc(cfg.botChatId ? S.botOwnerBound : S.botOwnerNotBound)}` : esc(S.botEmpty)}</p>
<label for="botToken" style="margin-top:8px">${esc(S.botTokenLabel)}</label>
<input id="botToken" type="password" autocomplete="off" placeholder="${cfg.botToken ? esc(S.tokenSaved + ' — ' + S.replaceTokenHint) : '123456789:AA…'}">
<div class="row" style="margin-top:12px"><button id="botConnectBtn" data-i18n="botConnect">🔗 ${esc(S.botConnect)}</button><button class="ghost" id="botDisconnectBtn" data-i18n="botDisconnect">✂️ ${esc(S.botDisconnect)}</button><span class="mut" id="botMsg"></span></div>
<p class="mut" style="margin:6px 0 0" data-i18n="botNote">${esc(S.botNote)}</p>
${cfg.botToken && !cfg.botChatId ? `<p class="mut" style="margin:6px 0 0">${esc(S.botBindCodeHint || 'Send any message to @' + (cfg.botUsername || 'your bot') + ': the first private chat to message it becomes the owner.')}</p>` : ''}</div>${cfg.botToken && cfg.botUsername ? `
<p style="margin:10px 0 0"><a href="https://t.me/${esc(cfg.botUsername)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:8px 14px;border:1px solid var(--line);border-radius:8px;color:var(--acc);font-size:13px;font-weight:700;text-decoration:none">✈️ ${esc(S.botOpen)}</a></p>` : ''}
<div class="card"><h2>🔌 <span data-i18n="conn">${esc(S.conn)}</span></h2>
<label for="proxyIP" data-i18n="proxyip">${esc(S.proxyip)}</label><input id="proxyIP" value="${esc(cfg.proxyIP || '')}" placeholder="203.0.113.10 or host:port">
<label class="check" style="margin-top:10px"><input type="checkbox" id="nat64" ${cfg.nat64 === false ? '' : 'checked'}> <span data-i18n="nat64">${esc(S.nat64)}</span></label>
<label class="check" style="margin-top:10px"><input type="checkbox" id="egress" ${cfg.egressPorts === null ? '' : 'checked'}> <span data-i18n="egress">${esc(S.egress || 'Allow only standard web ports')}</span></label>
<label class="check" style="margin-top:10px"><input type="checkbox" id="warpEnabled" ${cfg.warpEnabled === false ? '' : 'checked'}> 🛡️ <span data-i18n="warp">${esc(S.warp)}</span></label>
<label class="check" style="margin-top:10px"><input type="checkbox" id="rescueEnabled" ${cfg.rescueEnabled === false ? '' : 'checked'}> 🛟 <span data-i18n="rescue">${esc(S.rescue)}</span></label>
<label for="ssMethod" style="margin-top:12px" data-i18n="ssmethod">${esc(S.ssmethod)}</label>
<select id="ssMethod"><option ${cfg.ssMethod === 'aes-256-gcm' ? 'selected' : ''}>aes-256-gcm</option><option ${cfg.ssMethod === 'aes-128-gcm' ? 'selected' : ''}>aes-128-gcm</option></select>
<label for="subCount" style="margin-top:12px" data-i18n="subCountLabel">${esc(S.subCountLabel)}</label>
<select id="subCount">${subCountOptions().map((n) => `<option value="${n}" ${subCount === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
<label for="dohUpstream" style="margin-top:12px" data-i18n="dohLabel">${esc(S.dohLabel)}</label>
<input id="dohUpstream" value="${esc(cfg.dohUpstream || 'https://cloudflare-dns.com/dns-query')}">
<label for="echServerName" style="margin-top:12px" data-i18n="echLabel">${esc(S.echLabel)}</label>
<input id="echServerName" value="${esc(cfg.echServerName || 'cloudflare-ech.com')}">
<label for="fingerprint" style="margin-top:12px" data-i18n="fpLabel">${esc(S.fpLabel)}</label>
<select id="fingerprint">${['chrome', 'firefox', 'safari', 'ios', 'android', 'random', 'unsafe'].map((f) => `<option ${cfg.fingerprint === f ? 'selected' : ''}>${f}</option>`).join('')}</select>
<label style="margin-top:12px" data-i18n="portsTlsLabel">${esc(S.portsTlsLabel)}</label>
<div>${PORT_LADDER_TLS.map((p) => `<label class="chip"><input type="checkbox" data-ports-tls value="${p}" ${!cfg.portsTls || cfg.portsTls.includes(p) ? 'checked' : ''}> ${p}</label>`).join('')}</div>
<label style="margin-top:12px" data-i18n="portsPlainLabel">${esc(S.portsPlainLabel)}</label>
<div>${PORT_LADDER_PLAIN.map((p) => `<label class="chip"><input type="checkbox" data-ports-plain value="${p}" ${!cfg.portsPlain || cfg.portsPlain.includes(p) ? 'checked' : ''}> ${p}</label>`).join('')}</div>
<div class="row" style="margin-top:16px"><button id="saveBtn" data-i18n="save">💾 ${esc(S.save)}</button><span class="mut" id="saveMsg"></span></div></div>

<div class="card" style="margin-top:14px"><h2>👤 <span data-i18n="account">${esc(S.account)}</span></h2>
<label style="margin-top:6px" data-i18n="language">${esc(S.language)}</label>
<div class="langswitch" id="langSwitch" role="group" aria-label="${esc(S.language)}" style="display:inline-flex">${LANGS.map((l) => `<button data-lang="${l.code}" class="${l.code === lang ? 'on' : ''}" title="${esc(l.name)}">${l.code}</button>`).join('')}</div>
<h2 style="margin:18px 0 4px">🔑 <span data-i18n="password">${esc(S.password)}</span></h2>
<label for="curPass" data-i18n="current">${esc(S.current)}</label><input id="curPass" type="password" autocomplete="current-password">
<label for="newPass" style="margin-top:10px" data-i18n="next">${esc(S.next)}</label><input id="newPass" type="password" autocomplete="new-password" minlength="14" placeholder="14+">
<div class="row" style="margin-top:14px"><button id="passBtn" data-i18n="change">🔐 ${esc(S.change)}</button><span class="mut" id="passMsg"></span></div>
<p class="mut" style="margin:8px 0 0" data-i18n="passRotatesNote">${esc(S.passRotatesNote || 'Changing the password also retires every subscription link and signs out all devices.')}</p>
<h3 style="margin:20px 0 8px">🔄 <span data-i18n="rotate">${esc(S.rotate)}</span></h3>
<div class="row"><button class="danger" data-rotate="uuid">Key A</button><button class="danger" data-rotate="b">Key B</button><button class="danger" data-rotate="ss">Key C</button></div></div>

<div class="card" style="margin-top:14px"><h2>🔄 <span data-i18n="updateTitle">${esc(S.updateTitle)}</span></h2>
<p class="mut" style="margin-top:0">${esc(runsParts[0] || '')}<b>v${esc(cfg.version || '')}</b>${esc(runsParts[1] || '')} <span id="updLatest"></span></p>
<div class="row" style="margin-top:10px"><button class="ghost" id="updCheckBtn" data-i18n="checkUpdates">🔍 ${esc(S.checkUpdates)}</button><button id="updApplyBtn" disabled data-i18n="updateNow">⬆️ ${esc(S.updateNow)}</button><span class="mut" id="updMsg"></span></div>
<label for="updToken" style="margin-top:12px" data-i18n="tokenLabel">${esc(S.tokenLabel)}</label>
<input id="updToken" type="password" autocomplete="off" placeholder="${cfg.updateToken ? esc(S.tokenSaved + ' ••••' + tokenTail + ' — ' + S.replaceTokenHint) : esc(S.tokenPlaceholder)}">
<p class="mut" style="margin:6px 0 0" data-i18n="tokenNote">${esc(S.tokenNote)}</p>
<div class="row" style="margin-top:12px"><button class="ghost" id="updSaveBtn" data-i18n="save">💾 ${esc(S.save)}</button>
${cfg.updateToken ? `<button class="ghost" id="updRemoveBtn" data-i18n="tokenRemove">🗑️ ${esc(S.tokenRemove)}</button>` : ''}
<label class="check"><input type="checkbox" id="autoUpdate" ${cfg.autoUpdate ? 'checked' : ''}> ${esc(S.autoUpdateWeekly)}</label><span class="mut" id="updSaveMsg"></span></div>
<p class="mut" style="margin:6px 0 0" data-i18n="updateAutoNote">${esc(S.updateAutoNote)}</p></div>

${/* v1.5.9 (abuse posture): the docs card used to hardcode the project's
   public site, which linked every deployment straight to a page that
   explains exactly what the panel does — the strongest attribution
   signal the panel had. It is off unless the owner sets guidesUrl. */
cfg.guidesUrl ? `<!-- optional docs link -->
<div class="card" style="margin-top:14px"><h2>📘 <span data-i18n="guides">${esc(S.guides)}</span></h2>
<p class="mut" style="margin:0 0 10px" data-i18n="guidesNote">${esc(S.guidesNote)}</p>
<a href="${esc(cfg.guidesUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:8px 14px;border:1px solid var(--line);border-radius:8px;color:var(--acc);font-size:13px;font-weight:700;text-decoration:none"><span data-i18n="guides">${esc(S.guides)}</span> ↗</a></div>` : ''}

</main>
<footer>🤿 ${esc(cfg.panelName || 'panel')} — personal panel<br><span data-i18n="channelLine">${esc(S.channelLine)}</span></footer>
</div>

<div class="modal" id="qrModal" role="dialog" aria-modal="true" aria-labelledby="qrLabel"><div class="box">
<div class="fmt" id="qrLabel" style="font-weight:700;margin-bottom:10px"></div>
<img id="qrImg" alt="QR code">
<code id="qrUrl"></code>
<div style="margin-top:14px"><button class="ghost" id="qrClose" data-i18n="close">✕ ${esc(S.close)}</button></div>
</div></div>

<div class="frbar" id="frBar" hidden role="region" aria-label="First run">
<span class="frtext" id="frText" aria-live="polite">${esc(S.firstRunAsk)}</span>
<button id="frRun" data-i18n="firstRunOk">${esc(S.firstRunOk)}</button><button class="ghost" id="frSkip" data-i18n="firstRunSkip">${esc(S.firstRunSkip)}</button>
</div>

<script>
const SP = ${JSON.stringify(sp)};
const HOST = ${JSON.stringify(host)};
const TOKEN_Q = ${JSON.stringify(q)};
const WARP_CONFIGURED = ${cfg.warp ? 'true' : 'false'};
// v1.5.5 (Free-plan CPU): only the ACTIVE language is embedded. The switcher
// already saved the setting and reloaded the page, but the whole 9-language
// dictionary (94 KB) was serialised into every response — measured 4.2 ms of
// CPU on its own, ~40% of the free plan's 10 ms budget, for data the page never
// read. One language is ~10 KB and ~0.4 ms.
const STRINGS = ${JSON.stringify({ [lang]: STRINGS[lang] })};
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
let tab = localStorage.getItem('p-tab') || 'subs';
function applyTab() {
  document.querySelectorAll('[data-tab]').forEach((b) => { const on = b.getAttribute('data-tab') === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
  document.querySelectorAll('[data-pane]').forEach((s) => { s.hidden = s.getAttribute('data-pane') !== tab; });
  localStorage.setItem('p-tab', tab);
}
document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.getAttribute('data-tab'); applyTab(); });
applyTab();

/* ── Subscription picker ── */
const VARIANTS = ${JSON.stringify(variants.map(([v, l]) => [v, l]))};
const FORMATS = ${JSON.stringify(formats.map(([f, l]) => [f, l]))};
let curVariant = 'plain', curFormat = '';
function subUrlOf(v, f) { return 'https://' + HOST + '/' + SP + '/sub/' + v + (f ? '/' + f : '') + TOKEN_Q; }
function qrUrlOf(v, f) { return '/' + SP + '/qr/' + v + (f ? '/' + f : '') + TOKEN_Q; }
function refreshLink() {
  const url = subUrlOf(curVariant, curFormat);
  const el = document.getElementById('mainLink');
  el.textContent = url; el.title = url;
  const qrb = document.getElementById('qrMainBtn');
  if (qrb) { qrb.setAttribute('data-qr', qrUrlOf(curVariant, curFormat)); qrb.setAttribute('data-qrurl', url); qrb.setAttribute('data-qrlabel', VARIANTS.find(([v]) => v === curVariant)[1] + ' — ' + FORMATS.find(([f]) => f === curFormat)[1]); }
  const cb = document.getElementById('copyMainBtn');
  if (cb) cb.setAttribute('data-copy', url);
  const kind = document.getElementById('linkKind');
  if (kind) kind.textContent = VARIANTS.find(([v]) => v === curVariant)[1] + ' · ' + FORMATS.find(([f]) => f === curFormat)[1];
}
document.querySelectorAll('[data-variant]').forEach((b) => b.onclick = () => {
  curVariant = b.getAttribute('data-variant');
  document.querySelectorAll('[data-variant]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
  refreshLink();
});
document.querySelectorAll('[data-format]').forEach((b) => b.onclick = () => {
  curFormat = b.getAttribute('data-format');
  document.querySelectorAll('[data-format]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
  refreshLink();
});
refreshLink();

/* ── Reveal (clean — no lock, never persisted) ── */
(function initReveal() {
  const btn = document.getElementById('revealBtn');
  const body = document.getElementById('revealBody');
  const card = document.getElementById('revealCard');
  const hint = document.getElementById('revealHint');
  if (!btn || !body) return;
  const setOpen = (open) => {
    body.hidden = !open;
    card.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? '🙈 ' + (S().hideLinks || 'Hide links') : '👁️ ' + (S().revealLinks || 'Reveal links');
    if (hint) hint.textContent = open ? (S().hideHint || 'Press Esc to hide again') : '';
    if (open) { const f = body.querySelector('.pick.on') || body.querySelector('#mainLink'); if (f) f.focus({ preventScroll: true }); }
    else btn.focus({ preventScroll: true });
  };
  btn.onclick = () => setOpen(body.hidden);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !body.hidden) setOpen(false); });
})();

async function doCopy(text, btn) {
  const done = () => {
    if (!btn || !btn.classList.contains('copy-btn')) return;
    btn.classList.add('copied');
    setTimeout(() => { btn.classList.remove('copied'); }, 1600);
  };
  try { await navigator.clipboard.writeText(text); done(); }
  catch { if (btn && btn.classList.contains('copy-btn')) btn.classList.add('copy-failed'); }
}
// Header GitHub mark: reveals the repository name only, never navigates to it.
(() => {
  const b = document.getElementById('ghBtn'), n = document.getElementById('ghName');
  if (!b || !n) return;
  b.addEventListener('click', () => {
    const open = n.hidden;
    n.hidden = !open;
    b.classList.toggle('on', open);
    b.setAttribute('aria-expanded', String(open));
  });
})();
// Every copy affordance is a real button with data-copy — one delegated handler.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  const t = b.getAttribute('data-copy') || (document.getElementById('mainLink') || {}).textContent || '';
  doCopy(t, b);
});

const modal = document.getElementById('qrModal');
let lastFocus = null;
const closeModal = () => { if (!modal.classList.contains('open')) return; modal.classList.remove('open'); if (lastFocus) { lastFocus.focus(); lastFocus = null; } };
document.querySelectorAll('[data-qr]').forEach((b) => b.onclick = () => {
  document.getElementById('qrImg').src = b.getAttribute('data-qr');
  document.getElementById('qrLabel').textContent = b.getAttribute('data-qrlabel') || '';
  document.getElementById('qrUrl').textContent = b.getAttribute('data-qrurl') || '';
  lastFocus = b;
  modal.classList.add('open');
  document.getElementById('qrClose').focus();
});
document.getElementById('qrClose').onclick = closeModal;
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
applyLang();
try { ${THEME_JS} } catch (_) {}

async function api(path, body) {
  const r = await fetch('/' + SP + '/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  // v1.5.4: an unauthenticated /api call is a plain 404 now (the 401 was an
  // oracle). No JSON body to parse, so treat it as an expired session.
  if (r.status === 404) { location.href = '/' + SP + '/login'; return { ok: false }; }
  try { return await r.json(); } catch { return { ok: false }; }
}
document.getElementById('saveBtn').onclick = async () => {
  const ports = (sel) => [...document.querySelectorAll(sel)].filter((c) => c.checked).map((c) => Number(c.value));
  const r = await api('settings', {
    proxyIP: document.getElementById('proxyIP').value.trim(), nat64: document.getElementById('nat64').checked, egressAllowAll: !document.getElementById('egress').checked, ssMethod: document.getElementById('ssMethod').value,
    warpEnabled: document.getElementById('warpEnabled').checked, rescueEnabled: document.getElementById('rescueEnabled').checked,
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
document.getElementById('botDisconnectBtn').onclick = async () => {
  const r = await api('bot', { do: 'disconnect' });
  document.getElementById('botMsg').textContent = r.ok ? S().botDisconnected : (r.error || S().genericError);
  if (r.ok) setTimeout(() => location.reload(), 700);
};

/* ── Speed test ── */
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
async function runSpeedTest(list, btn, msgId, outId) {
  const msg = document.getElementById(msgId); const out = document.getElementById(outId);
  btn.disabled = true; const results = [];
  for (let i = 0; i < list.length; i++) {
    msg.textContent = S().speedTesting.replace('{i}', String(i + 1)).replace('{n}', String(list.length)).replace('{ip}', list[i]);
    results.push({ address: list[i], ms: await timeIP(list[i]) });
  }
  results.sort((a, b) => a.ms - b.ms);
  out.replaceChildren();
  const head = document.createElement('p');
  head.className = 'mut'; head.style.margin = '0'; head.textContent = S().speedFastest;
  out.appendChild(head);
  results.forEach((r, i) => {
    const row = document.createElement('div');
    row.className = 'sub';
    const name = document.createElement('div');
    name.className = 'fmt';
    name.textContent = (i + 1) + '. ' + r.address;
    const ms = document.createElement('code');
    ms.textContent = r.ms + ' ms';
    row.append(name, ms);
    out.appendChild(row);
  });
  return results;
}
async function doSpeed() {
  const btn = document.getElementById('speedBtn');
  const results = await runSpeedTest(CANDIDATES, btn, 'speedMsg', 'speedOut');
  const r = await api('cleanip-rank', { results });
  document.getElementById('speedMsg').textContent = r.ok ? S().speedSavedMsg : (r.error || S().speedSaveFailed);
  btn.disabled = false;
  return r;
}
document.getElementById('speedBtn').onclick = () => { doSpeed(); };
document.getElementById('rankClearBtn').onclick = async () => {
  const r = await api('cleanip-rank', { clear: true });
  document.getElementById('speedMsg').textContent = r.ok ? S().speedClearedMsg : (r.error || S().genericError);
  if (r.ok) setTimeout(() => location.reload(), 600);
};

/* ── Find fresh IPs: pull CF ranges, expand, test, merge into textarea ── */
const CF_RANGES = ['172.64.0.0/13','104.16.0.0/13','188.114.96.0/20','162.158.0.0/15','104.24.0.0/14','172.68.0.0/14'];
function expandRanges(ranges, perRange) {
  const out = new Set();
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  for (const r of ranges) {
    const m = r.match(/^(\\d+)\\.(\\d+)\\.(\\d+)\\.(\\d+)\\/(\\d+)$/);
    if (!m) continue;
    const base = m.slice(1, 5).map(Number);
    const bits = Number(m[5]);
    const hostBits = 32 - bits;
    const total = Math.pow(2, hostBits);
    const take = Math.min(perRange, total);
    for (let i = 0; i < take; i++) {
      let off = Math.floor(Math.random() * total);
      const o = base.slice();
      let rem = off;
      for (let k = 3; k >= 0; k--) { const b = rem % 256; rem = Math.floor(rem / 256); o[k] = (o[k] + b) % 256; }
      // keep network+ broadcast roughly sane: avoid .0/.255 last octet mostly
      if (o[3] === 0 || o[3] === 255) o[3] = rnd(1, 254);
      out.add(o.join('.'));
    }
  }
  return [...out];
}
async function fetchCfIps() {
  // Best-effort live list; fall back to expanding the well-known ranges.
  try {
    const r = await fetch('https://www.cloudflare.com/ips-v4', { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    if (r.ok) {
      const t = await r.text();
      const list = t.split(/\\r?\\n/).map((s) => s.trim()).filter((s) => /^\\d+\\.\\d+\\.\\d+\\.\\d+\\/\\d+$/.test(s));
      if (list.length >= 3) return list;
    }
  } catch (_) {}
  return CF_RANGES;
}
/* ── Clean-IP search: browser-only sampling + timing, then explicit opt-in ── */
async function doScan() {
  const btn = document.getElementById('scanBtn');
  const status = document.getElementById('scanStatus');
  const list = document.getElementById('scanList');
  const box = document.getElementById('scanResults');
  const clearBtn = document.getElementById('scanClearBtn');
  const depth = Math.max(1, Math.min(12, Number(document.getElementById('scanDepth').value) || 3));
  btn.disabled = true; box.hidden = false; clearBtn.hidden = false;
  list.replaceChildren();
  status.textContent = S().scanFetching || 'Fetching fresh ranges…';
  const allRanges = await fetchCfIps();
  const ranges = document.getElementById('scanAll').checked ? allRanges : allRanges.slice(0, 4);
  const existing = document.getElementById('cleanIPs').value.split(/\\r?\\n/).map((s) => s.trim()).filter(Boolean);
  const existingSet = new Set(existing.map((s) => s.split('#')[0].split(':')[0]));
  const fresh = expandRanges(ranges, depth).filter((ip) => !existingSet.has(ip));
  let done = 0;
  const hits = [];
  let idx = 0;
  async function worker() {
    while (idx < fresh.length) {
      const ip = fresh[idx++];
      const ms = await timeIP(ip);
      done++;
      if (ms < 4000) {
        hits.push({ address: ip, ms });
        hits.sort((a, b) => a.ms - b.ms);
        paintHits(list, hits.slice(0, 40));
      }
      status.textContent = (S().scanTesting || 'Testing {n} fresh IPs…').replace('{n}', done + '/' + fresh.length);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  hits.sort((a, b) => a.ms - b.ms);
  paintHits(list, hits.slice(0, 40));
  status.textContent = hits.length
    ? (S().scanFound || 'Found {n} answering IPs — tick the ones you trust, then add them.').replace('{n}', String(hits.length))
    : (S().cleanNoHits || 'None of the sampled IPs answered. Run the search again for a different sample.');
  btn.disabled = false;
  syncPicked();
}
document.getElementById('scanBtn').onclick = () => { doScan(); };

function paintHits(list, hits) {
  list.replaceChildren();
  for (const h of hits) {
    const row = document.createElement('label');
    row.className = 'scanrow';
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = true; cb.className = 'scanbox';
    const ip = document.createElement('code');
    ip.textContent = h.address;
    const ms = document.createElement('span');
    ms.className = 'ms';
    ms.textContent = h.ms + ' ms';
    row.append(cb, ip, ms);
    list.appendChild(row);
  }
  syncPicked();
}
function scanSelection() {
  return [...document.querySelectorAll('#scanList .scanrow')]
    .filter((r) => r.querySelector('input').checked)
    .map((r) => r.querySelector('code').textContent);
}
function syncPicked() {
  const n = scanSelection().length;
  const picked = document.getElementById('scanPicked');
  const label = document.getElementById('scanAddLabel');
  if (picked) picked.textContent = n + ' ' + (S().cleanSelected || 'selected');
  if (label) label.textContent = (S().cleanAddSelected || 'Add selected') + (n ? ' (' + n + ')' : '');
}
document.getElementById('scanList').addEventListener('change', syncPicked);
document.getElementById('scanAll').addEventListener('change', (e) => {
  document.querySelectorAll('#scanList input.scanbox').forEach((b) => { b.checked = e.target.checked; });
  syncPicked();
});
document.getElementById('scanClearBtn').onclick = () => {
  document.getElementById('scanResults').hidden = true;
  document.getElementById('scanList').replaceChildren();
  document.getElementById('scanStatus').textContent = '';
  document.getElementById('scanClearBtn').hidden = true;
};
document.getElementById('scanAddBtn').onclick = () => {
  const picked = scanSelection();
  const area = document.getElementById('cleanIPs');
  const existing = area.value.split(/\\r?\\n/).map((s) => s.trim()).filter(Boolean);
  const have = new Set(existing.map((s) => s.split('#')[0].split(':')[0]));
  const added = picked.filter((ip) => !have.has(ip));
  area.value = [...existing, ...added].join('\\n');
  document.getElementById('cleanCount').textContent = String(area.value.split(/\\r?\\n/).filter((l) => l.trim()).length);
  area.dispatchEvent(new Event('input'));
  document.getElementById('scanStatus').textContent = (S().cleanAdded || '{n} IPs added below — press Save to apply.').replace('{n}', String(added.length));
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
// v1.5.4 (CF-review P2-1): opaque action keys. The literal protocol name used
// to be shipped to every visitor in the panel script; the API maps them back.
const ROTATE_API = { uuid: 'uuid', b: 'b2', ss: 's2' };
document.querySelectorAll('[data-rotate]').forEach((b) => b.onclick = async () => {
  const k = b.getAttribute('data-rotate');
  if (!confirm('Regenerate ' + k.toUpperCase() + '? Existing clients must be updated.')) return;
  const r = await api('rotate', { what: ROTATE_API[k] || k });
  if (r.ok) location.reload();
});
document.getElementById('warpBtn').onclick = async () => {
  if (WARP_CONFIGURED && !confirm(S().warpRegenConfirm)) return;
  document.getElementById('warpMsg').textContent = '…';
  const r = await api('warp', WARP_CONFIGURED ? { force: true } : {});
  document.getElementById('warpMsg').textContent = r.ok ? S().warpReady : (r.error || S().genericError);
  if (r.ok) setTimeout(() => location.reload(), 600);
};
async function warpConf(pro) { const r = await fetch('/' + SP + '/api/warp/conf' + (pro ? '?pro=1' : '')); const out = document.getElementById('warpOut'); out.style.display = 'block'; out.textContent = await r.text(); }
document.getElementById('warpConfBtn').onclick = () => warpConf(false);
document.getElementById('warpProBtn').onclick = () => warpConf(true);
/* ── First run in this browser (v1.5.9) ──
   The slow part of a fresh setup is the work only a browser can do: sample
   clean IPs from this connection and rank them. One minimal bar at the bottom
   offers to do all of it in order, once per browser; every step is optional
   and a failing step never stops the rest. */
async function doWarp() {
  const r = await api('warp', {});
  const msg = document.getElementById('warpMsg');
  if (msg) msg.textContent = r.ok ? S().warpReady : (r.error || S().genericError);
  return r;
}
async function firstRunAll() {
  const bar = document.getElementById('frBar');
  const txt = document.getElementById('frText');
  const runBtn = document.getElementById('frRun');
  const skipBtn = document.getElementById('frSkip');
  if (runBtn) runBtn.hidden = true;
  if (skipBtn) skipBtn.hidden = true;
  let saved = 0;
  txt.textContent = S().firstRunScan;
  try { await doScan(); } catch (e) { /* keep going */ }
  try {
    const picked = scanSelection();
    const area = document.getElementById('cleanIPs');
    const existing = area.value.split(/\\r?\\n/).map((s) => s.trim()).filter(Boolean);
    const have = new Set(existing.map((s) => s.split('#')[0].split(':')[0]));
    const added = picked.filter((ip) => !have.has(ip));
    if (added.length) { area.value = existing.concat(added).join('\\n'); saved = added.length; }
  } catch (e) { /* nothing found: fine */ }
  txt.textContent = S().firstRunSpeed;
  try { await doSpeed(); } catch (e) { /* ranking is optional */ }
  txt.textContent = S().firstRunWarp;
  try { if (!WARP_CONFIGURED) await doWarp(); } catch (e) { /* Warp can be retried from its tab */ }
  txt.textContent = S().firstRunRescue;
  try {
    const body = { warpEnabled: true, rescueEnabled: true };
    if (saved) body.cleanIPsText = document.getElementById('cleanIPs').value;
    await api('settings', body);
  } catch (e) { /* settings keep their defaults */ }
  try { localStorage.setItem('p-firstrun', 'done'); } catch (e) {}
  txt.textContent = S().firstRunDone;
  setTimeout(() => { location.reload(); }, 2500);
}
(function firstRunPrompt() {
  const bar = document.getElementById('frBar');
  if (!bar) return;
  let seen = null;
  try { seen = localStorage.getItem('p-firstrun'); } catch (e) {}
  if (seen) return;
  document.getElementById('frText').textContent = S().firstRunAsk;
  document.getElementById('frRun').textContent = S().firstRunOk;
  document.getElementById('frSkip').textContent = S().firstRunSkip;
  bar.hidden = false;
  document.getElementById('frRun').onclick = firstRunAll;
  document.getElementById('frSkip').onclick = () => {
    try { localStorage.setItem('p-firstrun', 'skip'); } catch (e) {}
    bar.hidden = true;
  };
})();
</script></body></html>`;
}
