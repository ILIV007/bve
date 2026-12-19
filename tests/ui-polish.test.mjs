import { panelPage, loginPage } from '../src/ui.js';
import { defaultConfig } from '../src/config.js';
import { STRINGS } from '../src/i18n.js';
import { execFileSync } from 'node:child_process';

const c = defaultConfig(); c.version = '1.5.1'; c.subToken = 'E70b6KNWEetN8Il';
const fail = [];
const ok = (cond, msg) => { if (!cond) fail.push(msg); };

// login page
for (const lang of ['en', 'fa', 'ar']) {
  const cc = { ...c, lang };
  const lp = loginPage(cc);
  ok(lp.includes('for="lu"') && lp.includes('id="lu"'), lang + ': login label/for username');
  ok(lp.includes('for="lp"') && lp.includes('id="lp"'), lang + ': login label/for password');
  ok(!/class="langswitch"[^<]*<a[^>]*>\s*(en|fa|ar)\s*</.test(lp), lang + ': login switcher shows names');
  const html = panelPage(cc, 'localhost:8787');
  ok(html.includes('<html lang="' + lang + '"'), lang + ': html lang');
  ok((html.match(/role="dialog"/g) || []).length === 1, lang + ': qr dialog role');
  ok(html.includes('aria-modal="true"') && html.includes('aria-labelledby="qrLabel"'), lang + ': qr aria');
  ok(!html.includes('outline:none'), lang + ': no focus kill');
  ok(!html.includes('type="checkbox" style="width:auto"'), lang + ': cb no zero size');
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  ok(new Set(ids).size === ids.length, lang + ': unique ids (' + ids.filter((x, i) => ids.indexOf(x) !== i).join(',') + ')');
  ok(html.includes('</main>'), lang + ': main closed');
  ok(html.includes('role="tablist"') && html.includes('aria-selected="true"'), lang + ': tablist');
  for (const f of ['proxyIP', 'ssMethod', 'subCount', 'dohUpstream', 'echServerName', 'fingerprint', 'curPass', 'newPass', 'updToken', 'botToken']) {
    ok(new RegExp('for="' + f + '"').test(html), lang + ': label for ' + f);
  }
  const s = html.indexOf('<script>');
  const code = html.slice(s + 8, html.indexOf('</script>', s));
  fs(code, lang);
}

function fs(code, lang) {
  const stubs = new Map();
  const el = (id) => {
    if (!stubs.has(id)) stubs.set(id, { id, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, style: {}, value: '', checked: false, disabled: false, textContent: '', innerHTML: '', setAttribute() {}, getAttribute() { return null; }, focus() {} });
    return stubs.get(id);
  };
  const doc = { getElementById: el, querySelectorAll: () => [], addEventListener() {} };
  try {
    new Function('document', 'localStorage', 'navigator', 'fetch', 'performance', 'AbortSignal', 'setTimeout', 'location', 'confirm', code)(doc, { getItem: () => null, setItem() {} }, { clipboard: { writeText() {} } }, () => {}, {}, {}, () => {}, {}, () => false);
  } catch (e) { fail.push(lang + ': script runtime ' + e.message); }
}

// ---- v1.5.3: subscription links are opt-in, and the design is tokenised ------
{
  const vcfg = defaultConfig(); vcfg.panelName = 'p';
  const html = panelPage(vcfg, 'h.example');
  const cut = html.indexOf('<div id="revealBody" hidden>');
  const before = html.slice(0, cut);
  const inside = html.slice(cut);
  ok(cut > 0, 'reveal: the link region starts closed (<div id="revealBody" hidden>)');
  ok(/id="revealBtn" aria-expanded="false" aria-controls="revealBody"/.test(html), 'reveal: button reports the closed state to AT');
  ok(/id="vaultNote"/.test(html), 'reveal: the behaviour is stated in plain words');
  ok(!before.includes(vcfg.subToken), 'reveal: the capability token never renders above the fold');
  ok(!/sub\/plain/.test(before), 'reveal: no subscription URL above the fold');
  ok(!/qr\//.test(before), 'reveal: no QR URL above the fold');
  ok(/sub\/plain/.test(inside), 'reveal: subscription URLs live inside the region');
  ok(/rescue/.test(inside), 'reveal: the rescue link is inside too');
  ok(!/localStorage\.setItem\([^)]*reveal/i.test(html), 'reveal: the open state is never persisted');
  ok(html.includes("key === 'Escape'"), 'reveal: Escape re-closes it');
  for (const l of Object.keys(STRINGS)) {
    ok(STRINGS[l].revealLinks && STRINGS[l].hideLinks && STRINGS[l].vaultNote && STRINGS[l].hideHint, 'reveal: ' + l + ' carries every reveal string');
    ok(STRINGS[l].revealLinks !== STRINGS[l].hideLinks, 'reveal: ' + l + ' labels differ');
  }
  const fa = STRINGS.fa.revealLinks;
  const faCfg = defaultConfig(); faCfg.panelName = 'p'; faCfg.lang = 'fa';
  ok(panelPage(faCfg, 'h.example').includes(fa), 'reveal: fa renders its own label');
  // v1.5.3 design system: OpenClaw token layer, flat actions, real copy buttons.
  ok(html.includes('--oc-accent-primary'), 'design: OpenClaw token layer present');
  ok(html.includes('html[data-theme="light"]'), 'design: light theme block present');
  ok(html.includes("localStorage.getItem('p-theme')"), 'design: theme chosen before first paint');
  ok(html.includes('data-theme-toggle'), 'design: theme toggle is reachable');
  ok(html.includes('prefers-reduced-motion:reduce'), 'design: motion has a kill switch');
  ok(!html.includes('outline:none'), 'design: focus is never killed');
  ok((html.match(/class="copy-btn"/g) || []).length >= 3, 'design: copy affordances are real buttons');
  ok(!html.includes('attr(data-copy)'), 'design: no CSS-attr copy affordance');
}

// wizard page: built output must not carry the bve comment
execFileSync(process.execPath, ['-e', `
import('esbuild').then(async ({ build }) => {
  const out = await build({ entryPoints:['wizard-hosted/page.js'], bundle:true, write:false, minify:true, format:'esm', platform:'neutral' });
  const code = out.outputFiles[0].text;
  const t = ['bve','🪼','vless','trojan','shadowsocks','xhttp','grpc','dns-query'];
  console.log(JSON.stringify(Object.fromEntries(t.map((k) => [k, code.split(k).length - 1]))));
});
`], { cwd: process.cwd(), stdio: 'inherit' });

console.log(fail.length ? 'FAIL:\n' + fail.join('\n') : 'ALL UI CHECKS PASS');
process.exitCode = fail.length ? 1 : 0;

