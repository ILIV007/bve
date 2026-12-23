// Frontend / UI-UX audit. No browser needed: it renders the real templates and
// measures the things a reviewer would otherwise squint at — duplicate ids,
// unlabelled controls, touch-target sizes, focus visibility, contrast ratios,
// responsive breakpoints, and RTL correctness per language.
import { panelPage, loginPage } from '../src/ui.js';
import { defaultConfig, applyDefaults, VERSION } from '../src/config.js';

const out = [];
const check = (name, ok, detail = '') => out.push([!!ok, name, detail]);

const base = defaultConfig(); applyDefaults(base);
Object.assign(base, { panelName: 'panel', version: VERSION, updateToken: 'tok', botToken: '1:x', botUsername: 'b', botChatId: '', botBindCode: 'AB12CD', warp: null });

// ── WCAG contrast helpers ──
const lum = (hex) => {
  const h = hex.replace('#', '');
  const v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// v1.5.4 (audit P2-3): measure the tokens the page ACTUALLY ships. The old
// table was a hard-coded teal/navy palette that no longer existed, so these
// checks passed while light mode failed AA at 12px.
function cssBlock(css, selector) {
  const at = css.indexOf(selector);
  if (at < 0) return '';
  const close = css.indexOf('}', at);
  return css.slice(at, close < 0 ? css.length : close);
}
// The light theme only overrides the --oc-* palette; the aliases (--txt, --acc,
// --surface) are declared once on :root. So a theme's effective tokens are the
// base block overlaid by the theme block, then alias-resolved.
function tokens(css, themeSelector) {
  const decls = new Map();
  for (const block of [cssBlock(css, ':root,html[data-theme="dark"]'), themeSelector ? cssBlock(css, themeSelector) : '']) {
    for (const m of block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;}]+)/g)) decls.set(m[1], m[2].trim());
  }
  if (!decls.size) return null;
  const hex = (v) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : null);
  const resolve = (name, depth = 0) => {
    const v = decls.get(name);
    if (!v) return null;
    const direct = hex(v);
    if (direct) return direct;
    const alias = v.match(/^var\(--([a-z0-9-]+)\)$/);
    if (alias && depth < 6) return resolve(alias[1], depth + 1);
    return null;
  };
  return {
    text: resolve('txt'), text2: resolve('mut'), text3: resolve('mut2'),
    acc: resolve('acc'), ok: resolve('ok'), warn: resolve('warn'), bad: resolve('bad'),
    surface: resolve('surface') || resolve('bg2') || resolve('card'),
  };
}
const cssSource = panelPage(base, 'panel.example');
for (const [theme, selector] of [['dark', ':root,html[data-theme="dark"]'], ['light', 'html[data-theme="light"]']]) {
  const t = tokens(cssSource, theme === 'dark' ? null : selector);
  if (!t || !t.surface) { check(`${theme}: token block found`, false); continue; }
  const pairs = [
    ['secondary text', t.text2, 4.5],
    ['muted text', t.text3, 4.5],
    ['primary text', t.text, 7],
    ['accent text', t.acc, 4.5],
    ['ok text', t.ok, 4.5],
    ['warn text', t.warn, 4.5],
    ['bad text', t.bad, 4.5],
  ];
  for (const [name, colour, need] of pairs) {
    if (!colour) { check(`${theme}: ${name} token present`, false); continue; }
    const r = ratio(colour, t.surface);
    check(`${theme}: ${name} on surface (≥${need}) ${r.toFixed(2)}`, r >= need, colour);
  }
  if (t.acc) check(`${theme}: accent vs page (≥3, non-text) ${ratio(t.acc, t.surface).toFixed(2)}`, ratio(t.acc, t.surface) >= 3);
}

// ── every language renders and is structurally sound ──
const LANGS = ['en', 'fa', 'ar', 'ru', 'zh', 'es', 'tr', 'de', 'fr'];
for (const lang of LANGS) {
  const cfg = { ...base, lang };
  const html = panelPage(cfg, 'panel.example');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  check(`${lang}: no duplicate ids`, dupes.length === 0, dupes.join(','));
  const rtlOk = ['fa', 'ar'].includes(lang) ? /dir="rtl"/.test(html) && new RegExp(`lang="${lang}"`).test(html)
                                            : /dir="ltr"/.test(html) && new RegExp(`lang="${lang}"`).test(html);
  check(`${lang}: lang/dir correct`, rtlOk);
  const scrubbed = html.replace(/https:\/\/iliv007\.github\.io\/bve\//g, '').split('https://github.com/ILIV007/bve').join('').split('ILIV007/bve').join('');
  check(`${lang}: brand-free chrome`, !/bve|🪼|vless|shadowsocks|xhttp|grpc/i.test(scrubbed));
  check(`${lang}: has the mark`, html.includes('🤿'));
  // controls without any accessible name
  const controls = [...html.matchAll(/<(input|select|textarea|button)\b([^>]*)>/g)];
  const unlabelled = controls.filter(([, tag, attrs]) => {
    if (/type="(hidden|checkbox|radio)"/.test(attrs)) return false;
    if (/aria-label=|aria-labelledby=/.test(attrs)) return false;
    const id = (attrs.match(/\sid="([^"]+)"/) || [])[1];
    if (id && new RegExp(`<label[^>]+for="${id}"`).test(html)) return false;
    // implicit label: the control sits inside a <label> element
    const at = html.indexOf(attrs);
    const opened = html.lastIndexOf('<label', at);
    const closed = html.lastIndexOf('</label>', at);
    if (opened > -1 && opened > closed) return false;
    // a button is named by its visible text
    if (tag === 'button') {
      const end = html.indexOf('</button>', at);
      if (end > -1 && html.slice(at + attrs.length + 1, end).trim().length > 0) return false;
    }
    return true;
  });
  check(`${lang}: all controls labelled`, unlabelled.length === 0, unlabelled.map((m) => m[2].slice(0, 24)).join(' | '));
  // any text smaller than 12px
  const tiny = [...html.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1])).filter((n) => n < 12);
  check(`${lang}: no text under 12px`, tiny.length === 0, tiny.join(','));
}

// ── shared CSS invariants (checked once; the shell is identical per language) ──
const html = panelPage({ ...base, lang: 'en' }, 'panel.example');
check('focus-visible styling present', /:focus-visible/.test(html));
check('reduced-motion respected', /prefers-reduced-motion/.test(html));
check('responsive breakpoints present', (html.match(/@media[^{]*max-width/g) || []).length >= 2);
check('touch target token is >=44px', /--tap:\s*(4[4-9]|[5-9]\d)px/.test(html));
check('no fixed px widths over 440', !/(?<!max-)width:\s*(4[5-9]\d|[5-9]\d\d|1\d{3})px/.test(html));
check('viewport meta present', /name="viewport"/.test(html));
check('no inline event handlers (CSP-friendly)', !/\son(click|load|error)=/.test(html));
check('no innerHTML sinks in the page script', !/\.innerHTML\s*=/.test(html));
check('QR dialog is a labelled dialog', /role="dialog"/.test(html) && /aria-label|aria-labelledby/.test(html));
// v1.5.3: copy affordances are real <button>s (never a CSS ::after pseudo-element),
// so they are in the tab order by construction.
check('subscription copy affordances are real buttons', (html.match(/class="copy-btn"/g) || []).length >= 3 && !html.includes("attr(data-copy)"));
check('subscription link text is selectable by keyboard', /id="mainLink" tabindex="0"/.test(html));

// ── login page ──
for (const lang of ['en', 'fa']) {
  const cfg = { ...base, lang };
  const l = loginPage(cfg);
  check(`login ${lang}: lang/dir`, ['fa'].includes(lang) ? /dir="rtl"/.test(l) : /dir="ltr"/.test(l));
  check(`login ${lang}: password field labelled`, /<label[^>]+for="lp"/.test(l) || /aria-label/.test(l));
  check(`login ${lang}: no brand marker`, !/bve|🪼|vless|trojan/i.test(l));
  check(`login ${lang}: autocomplete set`, /autocomplete="(current-password|username)"/.test(l));
}

let fails = 0;
for (const [ok, name, detail] of out) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`);
}
console.log(`\n${out.length - fails}/${out.length} UI checks passed`);
process.exit(fails ? 1 : 0);
