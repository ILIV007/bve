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

const ICON = {
  layers: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 3 7.5l9 4.5 9-4.5L12 3Z"/><path d="m3 12 9 4.5L21 12"/><path d="m3 16.5 9 4.5 9-4.5"/></svg>',
  key: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="4"/><path d="m11 11 9 9"/><path d="m17 17 2-2"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 13.2A8.5 8.5 0 1 1 10.8 3a6.8 6.8 0 0 0 10.2 10.2Z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v6c0 4.4 3 7.9 7 9 4-1.1 7-4.6 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  gauge: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 14.5 16 10"/></svg>',
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12.5 5 5L20 6.5"/></svg>',
};

export const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="theme-color" content="#0c0c0e">
<title>install wizard</title>
<meta name="description" content="Install a private panel into your own Cloudflare account — Worker or Pages, about a minute, no build step.">
<script>(function(){var r=document.documentElement;var t=null;try{t=localStorage.getItem('w-theme')}catch(e){}if(t!=='light'&&t!=='dark')t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';r.dataset.theme=t;r.style.colorScheme=t;})()</script>
<style>
/* ── token layer ─────────────────────────────────────────────── */
:root,html[data-theme="dark"]{color-scheme:dark;
 --bg:#0b0b0d;--bg-2:#0f0f13;--surface:#141418;--surface-2:#1a1a20;
 --ink:#ededf0;--ink-2:#a6a6b2;--ink-3:#77778a;
 --accent:#f5654a;--accent-2:#f6a94a;--accent-ink:#12060a;
 --ok:#4fc8ae;--warn:#e8b23f;--bad:#f0654d;
 --line:#26262f;--line-2:#3a3a46;
 --ring:#f5654a80;--glow:rgba(245,101,74,.16);
 --r:12px;--r-sm:9px;--r-lg:18px;
 --sh:0 1px 0 rgba(255,255,255,.04) inset,0 20px 50px -30px rgba(0,0,0,.9);
 --font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
 --mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace;
 --mesh:radial-gradient(60% 40% at 15% 0%,rgba(245,101,74,.13),transparent 70%),radial-gradient(50% 40% at 88% 4%,rgba(246,169,74,.10),transparent 72%),radial-gradient(44% 36% at 50% 100%,rgba(79,200,174,.07),transparent 70%);
}
html[data-theme="light"]{color-scheme:light;
 --bg:#f7f5f2;--bg-2:#fffdfb;--surface:#ffffff;--surface-2:#f2eee9;
 --ink:#17171b;--ink-2:#4d4741;--ink-3:#7a736c;
 --accent:#b23a28;--accent-2:#a35708;--accent-ink:#fff;
 --ok:#0c6255;--warn:#8a5a00;--bad:#a72c12;
 --line:#e2dad2;--line-2:#cdc3b8;
 --ring:#b23a2859;--glow:rgba(178,58,40,.10);
 --sh:0 1px 0 rgba(255,255,255,.9) inset,0 18px 40px -32px rgba(30,18,10,.45);
 --mesh:radial-gradient(58% 40% at 12% 0%,rgba(178,58,40,.10),transparent 70%),radial-gradient(50% 40% at 90% 2%,rgba(163,87,8,.08),transparent 70%),radial-gradient(46% 34% at 50% 100%,rgba(12,98,85,.06),transparent 70%);
}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,::before,::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
body{margin:0;font-family:var(--font);font-size:16px;line-height:1.6;color:var(--ink);background:var(--bg);background-image:var(--mesh);background-repeat:no-repeat;-webkit-font-smoothing:antialiased;overflow-x:hidden}
a{color:var(--accent);text-decoration:none}
h1,h2,h3,h4{margin:0;letter-spacing:-.022em;line-height:1.18;text-wrap:balance}
p{margin:0}
svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;display:block}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:8px}
::selection{background:color-mix(in srgb,var(--accent) 30%,transparent)}
.skip{position:absolute;left:-9999px}
.skip:focus{left:16px;top:12px;z-index:60;background:var(--surface);border:1px solid var(--accent);color:var(--ink);padding:10px 16px;border-radius:var(--r-sm)}
.shell{max-width:1080px;margin:0 auto;padding:0 20px}

/* ── top bar ─────────────────────────────────────────────────── */
.bar-top{position:sticky;top:0;z-index:40;backdrop-filter:blur(14px) saturate(140%);background:color-mix(in srgb,var(--bg) 82%,transparent);border-bottom:1px solid var(--line)}
.bar-in{max-width:1080px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;gap:12px}
.mark{width:30px;height:30px;color:var(--accent);flex:none}
.name{display:flex;align-items:baseline;gap:8px;font-weight:700;font-size:15px;letter-spacing:-.02em;color:var(--ink)}
.ver{font-family:var(--mono);font-size:11px;font-weight:600;color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);border-radius:999px;padding:1px 8px;letter-spacing:.01em}
.bar-nav{margin-left:auto;display:flex;align-items:center;gap:2px}
.bar-nav a{color:var(--ink-2);font-size:13px;font-weight:600;padding:9px 12px;border-radius:var(--r-sm);min-height:40px;display:inline-flex;align-items:center;transition:color .16s,background .16s}
.bar-nav a:hover{color:var(--ink);background:var(--surface)}
.icon-btn{width:40px;height:40px;display:grid;place-items:center;background:none;border:1px solid var(--line);border-radius:var(--r-sm);color:var(--ink-2);cursor:pointer;padding:0;min-height:40px;transition:color .16s,border-color .16s}
.icon-btn:hover{color:var(--accent);border-color:var(--accent)}
.icon-btn svg{width:18px;height:18px}
html[data-theme="light"] .i-moon{display:none}
html[data-theme="dark"] .i-sun{display:none}

/* ── hero ────────────────────────────────────────────────────── */
.hero{padding:56px 0 8px;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:44px;align-items:center}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);margin-bottom:18px}
.eyebrow i{width:6px;height:6px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px var(--glow);display:block}
h1{font-size:clamp(30px,4.4vw,46px);font-weight:800;letter-spacing:-.035em}
h1 em{font-style:normal;color:var(--accent)}
.lede{margin-top:16px;font-size:16.5px;color:var(--ink-2);max-width:46ch}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:22px;padding:0;list-style:none}
.chips li{font-size:12px;font-weight:600;color:var(--ink-2);border:1px solid var(--line);border-radius:999px;padding:5px 11px;display:inline-flex;align-items:center;gap:6px;background:color-mix(in srgb,var(--surface) 70%,transparent)}
.chips li svg{width:13px;height:13px;color:var(--ok);flex:none}

/* hero side card */
.side{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:20px;box-shadow:var(--sh)}
.side h2{font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);margin-bottom:14px}
.side ol{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.side li{display:flex;gap:11px;align-items:flex-start;font-size:13.5px;color:var(--ink-2);line-height:1.5}
.side li b{color:var(--ink);font-weight:650}
.side .dot{flex:none;width:22px;height:22px;border-radius:7px;display:grid;place-items:center;background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);font-family:var(--mono);font-size:11px;font-weight:700;margin-top:1px}

/* ── stats ───────────────────────────────────────────────────── */
.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:var(--r-lg);overflow:hidden;margin:44px 0 0}
.stat{background:var(--surface);padding:18px 20px}
.stat b{display:block;font-size:22px;font-weight:800;letter-spacing:-.03em;color:var(--ink)}
.stat span{font-size:12px;color:var(--ink-3);font-weight:600}

/* ── sections ────────────────────────────────────────────────── */
.sec{padding:64px 0 0}
.sec-head{max-width:60ch;margin-bottom:26px}
.sec-head h2{font-size:clamp(22px,2.6vw,29px);font-weight:780}
.sec-head p{margin-top:10px;font-size:15px;color:var(--ink-2)}
.tag{display:inline-block;font-family:var(--mono);font-size:11px;font-weight:600;color:var(--ink-3);letter-spacing:.1em;text-transform:uppercase;margin-bottom:12px}

/* bento */
.bento{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.cell{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:20px;display:flex;flex-direction:column;gap:10px;box-shadow:var(--sh);transition:border-color .18s,transform .18s}
.cell:hover{border-color:var(--line-2)}
.cell .ic{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;color:var(--accent);background:color-mix(in srgb,var(--accent) 11%,transparent);margin-bottom:2px}
.cell .ic svg{width:17px;height:17px}
.cell h3{font-size:14.5px;font-weight:700}
.cell p{font-size:13px;color:var(--ink-2);line-height:1.6}
.cell.wide{grid-column:span 3;flex-direction:row;align-items:center;gap:20px}
.cell.wide .txt{flex:1}

/* ── install ─────────────────────────────────────────────────── */
.steps{display:flex;align-items:center;gap:10px;margin:0 0 20px;padding:0;list-style:none;flex-wrap:wrap}
.steps li{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:650;color:var(--ink-3)}
.steps .n{width:24px;height:24px;border-radius:8px;display:grid;place-items:center;border:1px solid var(--line);font-family:var(--mono);font-size:12px;font-weight:700;color:var(--ink-3);flex:none;transition:color .2s,border-color .2s,background .2s}
.steps li:not(:last-child)::after{content:"";width:14px;height:1px;background:var(--line);margin-left:4px}
.steps li.on{color:var(--accent)}
.steps li.on .n{color:var(--accent);border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
.steps li.done{color:var(--ink-2)}
.steps li.done .n{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 55%,transparent)}
.steps li.done .n svg{width:12px;height:12px}

.panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);box-shadow:var(--sh);overflow:hidden}
.panel-top{display:flex;align-items:center;gap:12px;padding:16px 22px;border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--surface-2) 60%,transparent)}
.panel-top h2{font-size:15px;font-weight:700}
.panel-top .hint{margin-left:auto;font-size:12px;color:var(--ink-3);font-weight:600}
.panel-body{padding:22px}
.panel-body > p{font-size:13.5px;color:var(--ink-2);line-height:1.65;max-width:62ch}
.panel-body p b{color:var(--ink);font-weight:650}

/* token action — text only, no fill */
.getrow{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:18px}
.getrow h3{font-size:14.5px;font-weight:700}
.tokenlink{display:inline-flex;align-items:center;gap:6px;background:none;border:0;border-radius:0;padding:10px 0;min-height:44px;color:var(--accent);font-size:13.5px;font-weight:700;text-decoration:none;transition:color .16s,gap .16s}
.tokenlink:hover{color:var(--accent-2);gap:10px;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px}
.tokenlink:active{transform:translateY(1px)}
.tokenlink svg{width:14px;height:14px;flex:none}

/* form */
.field{margin-top:16px}
label{display:block;font-size:11.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-3);margin-bottom:7px}
input,select{width:100%;min-height:46px;padding:11px 14px;font:inherit;font-size:14px;color:var(--ink);background:var(--bg-2);border:1px solid var(--line);border-radius:var(--r-sm);transition:border-color .16s,background .16s}
input::placeholder{color:var(--ink-3)}
input:hover,select:hover{border-color:var(--line-2)}
input:focus-visible,select:focus-visible{border-color:var(--accent);outline:2px solid var(--ring);outline-offset:1px}
input.mono{font-family:var(--mono);font-size:13px;letter-spacing:.02em}
.hintline{font-size:12px;color:var(--ink-3);margin-top:7px}
.err{color:var(--bad);font-size:12.5px;margin-top:8px;line-height:1.5}

fieldset{border:1px solid var(--line);border-radius:var(--r-sm);padding:6px;margin:18px 0 0;background:var(--bg-2)}
legend{font-size:11.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-3);padding:0 6px;margin-left:6px}
.opt{display:flex;gap:11px;align-items:flex-start;padding:12px 13px;border-radius:var(--r-sm);cursor:pointer;transition:background .15s}
.opt + .opt{margin-top:2px}
.opt:hover{background:color-mix(in srgb,var(--surface-2) 80%,transparent)}
.opt input{width:17px;height:17px;min-height:0;flex:none;margin:2px 0 0;accent-color:var(--accent);cursor:pointer}
.opt .t{flex:1;min-width:0}
.opt b{display:block;font-size:13.5px;font-weight:650;color:var(--ink)}
.opt small{display:block;font-size:12.5px;color:var(--ink-2);line-height:1.5;margin-top:2px}
.opt input:checked ~ .t b{color:var(--accent)}

.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px}
.actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:22px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:11px 22px;font:inherit;font-size:14px;font-weight:700;color:var(--accent-ink);background:var(--accent);border:1px solid transparent;border-radius:var(--r-sm);cursor:pointer;transition:background .16s,transform .12s,opacity .16s}
.btn:hover{background:color-mix(in srgb,var(--accent) 88%,#000)}
.btn:active{transform:translateY(1px)}
.btn:disabled{opacity:.5;cursor:not-allowed;transform:none}
.btn svg{width:15px;height:15px}
.btn.ghost{background:none;color:var(--ink-2);border-color:var(--line)}
.btn.ghost:hover{color:var(--ink);border-color:var(--line-2);background:var(--surface-2)}
.status{font-size:12.5px;font-weight:600;color:var(--ink-3)}

/* terminal */
.term{margin-top:22px;background:#08080a;border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
html[data-theme="light"] .term{background:#14141a}
.term-bar{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #1e1e28}
.dots{display:flex;gap:5px}
.dots i{width:8px;height:8px;border-radius:50%;background:#33333d;display:block}
.dots i:nth-child(1){background:#ff5f56}.dots i:nth-child(2){background:#ffbd2e}.dots i:nth-child(3){background:#27c93f}
.term-title{font-family:var(--mono);font-size:11px;color:#6d6d7c}
.term-body{font-family:var(--mono);font-size:12px;line-height:1.8;padding:12px 14px 16px;max-height:280px;overflow:auto;white-space:pre-wrap;word-break:break-word}
.line{display:flex;gap:9px}
.ts{color:#5a5a6a;flex:none;font-variant-numeric:tabular-nums}
.tm{flex:1;min-width:0;color:#b9b9c6}
.line.cmd .tm{color:#5fd3bb}
.line.ok .tm{color:#63d6a2}
.line.warn .tm{color:#e8b23f}
.line.bad .tm{color:#f0654d}
.caret{display:inline-block;width:7px;height:13px;background:#f5654a;vertical-align:-2px;margin-left:4px;animation:blink 1.1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}

/* result */
.result{margin-top:22px;border:1px solid color-mix(in srgb,var(--ok) 45%,transparent);background:color-mix(in srgb,var(--ok) 7%,var(--surface));border-radius:var(--r);padding:20px}
.result.bad{border-color:color-mix(in srgb,var(--warn) 45%,transparent);background:color-mix(in srgb,var(--warn) 7%,var(--surface))}
.result h3{font-size:15.5px;font-weight:750;color:var(--ink);display:flex;align-items:center;gap:8px}
.result h3 svg{width:17px;height:17px;color:var(--ok);flex:none}
.result p{font-size:13.5px;color:var(--ink-2);margin-top:10px;line-height:1.6}
.result .url{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:14px;padding:10px 12px;background:var(--bg-2);border:1px solid var(--line);border-radius:var(--r-sm)}
.result .url a{font-weight:700;font-size:14.5px;word-break:break-all}
.result .creds{display:grid;grid-template-columns:auto 1fr auto;gap:8px 12px;align-items:center;margin-top:14px;font-size:13.5px}
.result .creds span{color:var(--ink-3);font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase}
.result code{font-family:var(--mono);font-size:12.5px;background:var(--bg-2);border:1px solid var(--line);border-radius:7px;padding:4px 9px;color:var(--ink);word-break:break-all}
.copy{background:none;border:1px solid var(--line);color:var(--ink-2);border-radius:7px;padding:8px 12px;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;min-height:38px;transition:color .15s,border-color .15s}
.copy:hover{color:var(--accent);border-color:var(--accent)}

/* faq */
.faq{display:grid;gap:8px;margin-top:8px}
details{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
details[open]{border-color:var(--line-2)}
summary{display:flex;align-items:center;gap:12px;padding:15px 18px;font-size:14px;font-weight:650;color:var(--ink);cursor:pointer;list-style:none;min-height:52px;transition:color .15s}
summary::-webkit-details-marker{display:none}
summary:hover{color:var(--accent)}
summary .plus{margin-left:auto;width:16px;height:16px;color:var(--ink-3);flex:none;transition:transform .2s}
details[open] summary .plus{transform:rotate(45deg)}
details .ans{padding:0 18px 16px;font-size:13.5px;color:var(--ink-2);line-height:1.65;max-width:70ch}

/* footer */
.foot{margin-top:64px;border-top:1px solid var(--line);padding:26px 0 44px}
.foot-in{display:flex;gap:18px;flex-wrap:wrap;align-items:center;font-size:12.5px;color:var(--ink-3)}
.foot-in nav{margin-left:auto;display:flex;gap:16px;flex-wrap:wrap}
.foot-in a{color:var(--ink-3);font-weight:600}
.foot-in a:hover{color:var(--accent)}
.foot p{margin-top:12px;font-size:11.5px;color:var(--ink-3);line-height:1.7;max-width:78ch;font-family:var(--mono)}

/* ── responsive ──────────────────────────────────────────────── */
@media(max-width:900px){
 .hero{grid-template-columns:1fr;gap:30px;padding-top:40px}
 .stats{grid-template-columns:1fr 1fr}
 .bento{grid-template-columns:1fr 1fr}
 .cell.wide{grid-column:span 2;flex-direction:column;align-items:flex-start}
}
@media(max-width:640px){
 .bar-nav a{display:none}
 .bento{grid-template-columns:1fr}
 .cell.wide{grid-column:span 1}
 .grid2{grid-template-columns:1fr}
 .panel-body{padding:18px}
 .stat{padding:14px 16px}
 .stat b{font-size:19px}
 h1{font-size:29px}
 .result .creds{grid-template-columns:1fr auto}
}
</style></head><body>
<a class="skip" href="#install">Skip to the installer</a>

<div class="bar-top"><div class="bar-in">
<span class="mark">${ICON.layers}</span>
<span class="name">install wizard <span class="ver">v${VERSION}</span></span>
<nav class="bar-nav" aria-label="Sections">
<a href="#features">Features</a>
<a href="#install">Installer</a>
<a href="#faq">FAQ</a>
<button type="button" class="icon-btn" data-theme-toggle aria-label="Switch colour theme" title="Switch theme">
<span class="i-moon">${ICON.moon}</span><span class="i-sun">${ICON.sun}</span>
</button>
</nav>
</div></div>

<main class="shell">
<section class="hero">
<div>
<span class="eyebrow"><i></i>Cloudflare Workers · Pages</span>
<h1>Your own private panel, in <em>your own</em> account.</h1>
<p class="lede">Paste one API token. The wizard uploads a single hardened Worker, seeds your settings and hands you the login. It runs for about a minute and never keeps your token.</p>
<ul class="chips">
<li>${ICON.check} No build step</li>
<li>${ICON.check} Free plan friendly</li>
<li>${ICON.check} Worker or Pages</li>
<li>${ICON.check} Re-runs update in place</li>
</ul>
</div>
<aside class="side" aria-label="How it works">
<h2>Three moves</h2>
<ol>
<li><span class="dot">1</span><div><b>Connect.</b> Create a token with three edit permissions and paste it. Nothing is stored on this host.</div></li>
<li><span class="dot">2</span><div><b>Choose.</b> Pick the account and whether you want a Worker or a Pages project.</div></li>
<li><span class="dot">3</span><div><b>Install.</b> Watch the live log. You get the address and a one-time password.</div></li>
</ol>
</aside>
</section>

<section aria-label="At a glance">
<div class="stats">
<div class="stat"><b>≈60s</b><span>end to end</span></div>
<div class="stat"><b>1</b><span>Worker script</span></div>
<div class="stat"><b>0</b><span>trackers or cookies</span></div>
<div class="stat"><b>43</b><span>configs max</span></div>
</div>
</section>

<section class="sec" id="features">
<div class="sec-head">
<span class="tag">What you get</span>
<h2>Small surface, deliberate defaults.</h2>
<p>Every choice below exists to keep one panel quiet: no markers in names, no tokens in URLs you share by accident, and nothing that trips a free-plan limit.</p>
</div>
<div class="bento">
<article class="cell"><span class="ic">${ICON.layers}</span><h3>Opaque resource names</h3><p>Script and namespace names are derived hashes, not words. Nothing in your dashboard spells out what the panel is.</p></article>
<article class="cell"><span class="ic">${ICON.key}</span><h3>Capability links</h3><p>Share links carry their own random token. A wrong or missing token gets a plain 404, never a hint.</p></article>
<article class="cell"><span class="ic">${ICON.eye}</span><h3>Link vault</h3><p>Subscriptions stay behind a reveal button, so a shoulder-surfer never sees them on the first screen.</p></article>
<article class="cell"><span class="ic">${ICON.shield}</span><h3>Recovery baked in</h3><p>A rescue profile and an auto-repair pass mean a single failed deploy is not a dead end.</p></article>
<article class="cell"><span class="ic">${ICON.moon}</span><h3>Silent profile</h3><p>A low-noise variant is available for networks that react badly to chattier transports.</p></article>
<article class="cell"><span class="ic">${ICON.gauge}</span><h3>Tuned for free</h3><p>Startup warm-up, a hashed password and no scheduled work unless you ask for auto-update.</p></article>
<article class="cell wide"><div class="ic">${ICON.check}</div><div class="txt"><h3>Two installers, same result</h3><p>A Worker gives you an address in seconds. A Pages project gives you the same panel on a different host nameshape. Re-running either one updates your copy and keeps every setting and credential.</p></div></article>
</div>
</section>

<section class="sec" id="install">
<div class="sec-head">
<span class="tag">Installer</span>
<h2>Three fields and a button.</h2>
<p>Your token is used once, in memory, for the API calls that create your own resources.</p>
</div>

<ol class="steps" id="steps">
<li data-step="1" class="on"><span class="n">1</span><span>Token</span></li>
<li data-step="2"><span class="n">2</span><span>Account</span></li>
<li data-step="3"><span class="n">3</span><span>Install</span></li>
</ol>

<div class="panel">
<div class="panel-top"><h2>Cloudflare API token</h2><span class="hint">3 permissions · 1 account</span></div>
<div class="panel-body">
<div class="getrow">
<h3>Create the token</h3>
<a class="tokenlink" id="tokenLink" href="${TOKEN_LINK_HREF}" target="_blank" rel="noopener noreferrer">Pre-filled token page ${ICON.arrow}</a>
</div>
<p>Cloudflare opens with the permissions pre-filled: <b>Workers Scripts · Edit</b>, <b>Workers KV Storage · Edit</b>, <b>Pages · Edit</b>. Give it access to <b>one account only</b>, then copy the value back here.</p>

<div class="field">
<label for="token">API token</label>
<input id="token" class="mono" type="password" placeholder="Paste the token from Cloudflare" autocomplete="off" spellcheck="false" aria-describedby="tokenHint">
<p class="hintline" id="tokenHint">Sent once to Cloudflare from this request. Never logged, never stored here.</p>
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
<label class="opt"><input type="radio" name="target" value="worker" checked><span class="t"><b>Worker</b><small>An address on your account subdomain, live within seconds.</small></span></label>
<label class="opt"><input type="radio" name="target" value="pages"><span class="t"><b>Pages</b><small>The same panel served from a Pages project instead.</small></span></label>
</fieldset>
<div class="grid2">
<div><label for="adminUser">Admin username</label><input id="adminUser" value="admin" autocomplete="off"></div>
<div><label for="adminPassword">Admin password</label><input id="adminPassword" type="text" placeholder="Leave empty to generate one" autocomplete="off"></div>
</div>
<div class="actions">
<button class="btn" id="installBtn" type="button">Install panel</button>
<span class="status">Re-running updates your copy and keeps the settings.</span>
</div>
</div>

<div class="term" id="term" hidden>
<div class="term-bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="term-title">install log</span></div>
<div class="term-body" id="termBody" role="log" aria-live="polite" aria-label="Install log"></div>
</div>

<div id="result" aria-live="polite"></div>
</div>
</div>
</section>

<section class="sec" id="faq">
<div class="sec-head">
<span class="tag">Questions</span>
<h2>The short answers.</h2>
</div>
<div class="faq">
<details><summary>Where does my token end up?<span class="plus">${ICON.arrow}</span></summary><div class="ans">It is used in memory to call Cloudflare for this one install, then saved only in your own panel's storage, inside your account. The wizard itself stores nothing — no tokens, no accounts, no logs.</div></details>
<details><summary>Do I need a paid plan?<span class="plus">${ICON.arrow}</span></summary><div class="ans">No. The defaults are chosen to sit inside free limits: one script, one namespace, a warm start and no scheduled work unless you enable auto-update yourself.</div></details>
<details><summary>Can I run it twice?<span class="plus">${ICON.arrow}</span></summary><div class="ans">Yes. A second run detects the existing panel, uploads the newer code and keeps your settings, links and password. You can also reset the password from the success screen.</div></details>
<details><summary>What if the panel does not answer?<span class="plus">${ICON.arrow}</span></summary><div class="ans">The install probes the login page and retries. If a brand-new script refuses the first upload, it is recreated once automatically. If it still fails, re-run — nothing is lost.</div></details>
<details><summary>Which account should I use?<span class="plus">${ICON.arrow}</span></summary><div class="ans">One dedicated account per panel, and never the account that hosts this wizard. Keeping them apart means a problem in one place cannot reach the other.</div></details>
<details><summary>How do I remove it later?<span class="plus">${ICON.arrow}</span></summary><div class="ans">Delete the Worker script and its KV namespace in your dashboard. Names are opaque hashes with no markers, so use the panel address from your install result to find them.</div></details>
</div>
</section>
</main>

<footer class="foot"><div class="shell">
<div class="foot-in">
<span>Built for a single owner, not a crowd.</span>
<nav aria-label="Footer"><a href="#features">Features</a><a href="#install">Installer</a><a href="#faq">FAQ</a></nav>
</div>
<p>No cookies, no analytics, no logs on this host. Compiled for the free tier — one script, one namespace, no build step.</p>
</div></footer>

<script>
(function(){var r=document.documentElement;var b=document.querySelector('[data-theme-toggle]');if(!b)return;
var moon=b.querySelector('.i-moon'),sun=b.querySelector('.i-sun');
function paint(t){r.dataset.theme=t;r.style.colorScheme=t;if(moon)moon.style.display=t==='light'?'none':'block';if(sun)sun.style.display=t==='light'?'block':'none';}
paint(r.dataset.theme==='light'?'light':'dark');
b.addEventListener('click',function(){var t=r.dataset.theme==='light'?'dark':'light';paint(t);try{localStorage.setItem('w-theme',t)}catch(e){}});})();

const $ = (id) => document.getElementById(id);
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
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12.5 5 5L20 6.5"/></svg>';
function setStep(n) {
  document.querySelectorAll('#steps li').forEach((li) => {
    const s = Number(li.getAttribute('data-step'));
    const done = s < n, on = s === n;
    li.classList.toggle('done', done);
    li.classList.toggle('on', on);
    const num = li.querySelector('.n');
    if (done) { num.innerHTML = TICK; } else { num.textContent = String(s); }
  });
}
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
function target() { const el = document.querySelector('input[name="target"]:checked'); return el ? el.value : 'worker'; }
function copyBtn(text) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'copy'; b.textContent = 'Copy';
  b.onclick = async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch (_) { b.textContent = 'Select manually'; } setTimeout(() => { b.textContent = 'Copy'; }, 1400); };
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
    $('tokenErr').textContent = 'That looks too short to be a Cloudflare API token — paste the full value.';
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
  h.innerHTML = TICK;
  h.appendChild(document.createTextNode(r.updated ? 'Updated — your panel is live' : 'Installed — your panel is live'));
  box.appendChild(h);
  const row = document.createElement('div'); row.className = 'url';
  const a = document.createElement('a'); a.href = r.panelUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = r.panelUrl;
  row.appendChild(a); row.appendChild(copyBtn(r.panelUrl));
  box.appendChild(row);
  if (r.adminPassword) {
    const c = document.createElement('div'); c.className = 'creds';
    const lu = document.createElement('span'); lu.textContent = 'User';
    const cu = document.createElement('code'); cu.textContent = r.adminUser;
    c.appendChild(lu); c.appendChild(cu); c.appendChild(document.createElement('span'));
    const lp = document.createElement('span'); lp.textContent = 'Password';
    const cp = document.createElement('code'); cp.textContent = r.adminPassword;
    c.appendChild(lp); c.appendChild(cp); c.appendChild(copyBtn(r.adminPassword));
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
        const lu = document.createElement('span'); lu.textContent = 'User';
        const cu = document.createElement('code'); cu.textContent = res.adminUser;
        c.appendChild(lu); c.appendChild(cu); c.appendChild(document.createElement('span'));
        const lp = document.createElement('span'); lp.textContent = 'New password';
        const cc = document.createElement('code'); cc.textContent = res.adminPassword;
        c.appendChild(lp); c.appendChild(cc); c.appendChild(copyBtn(res.adminPassword));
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
    if (buf.trim()) { try { handle(JSON.parse(buf)); } catch (e) {} }
    if (!done) { busy(false); tline('✗ the connection closed before the install finished — check your Cloudflare dashboard before retrying.', 'bad'); }
  } catch (e) {
    busy(false);
    tline('✗ ' + e.message, 'bad');
  } finally {
    $('installBtn').disabled = false; $('verifyBtn').disabled = false;
  }
};
</script></body></html>`;
