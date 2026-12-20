// Extract the inline stylesheet/script of docs/index.html into shared assets
// and rewire index.html to load them, so every docs page shares one theme.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const file = 'docs/index.html';
let html = readFileSync(file, 'utf8');
mkdirSync('docs/assets', { recursive: true });

const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
if (!styleMatch) throw new Error('no style block');
writeFileSync('docs/assets/site.css', styleMatch[1].trim() + '\n');
html = html.replace(styleMatch[0], '<link rel="stylesheet" href="assets/site.css">');

// the last <script> block is the theme toggle; keep the early inline theme init
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const toggle = scripts[scripts.length - 1];
writeFileSync('docs/assets/site.js', toggle[1].trim() + '\n');
html = html.replace(toggle[0], '<script src="assets/site.js" defer></script>');

// multi-page navigation
html = html.replace(
  '<a class="brand" href="#top">',
  '<a class="brand" href="index.html">'
);
html = html.replace(
  `<nav class="nav" aria-label="Sections">
<a href="#overview">Overview</a>
<a href="#setup">Setup</a>
<a href="#config">Config</a>
<a href="#faq">FAQ</a>
<a href="#docs">Docs</a>`,
  `<nav class="nav" aria-label="Pages">
<a class="on" href="index.html" aria-current="page">Overview</a>
<a href="setup.html">Setup</a>
<a href="config.html">Config</a>
<a href="faq.html">FAQ</a>
<a href="docs.html">Docs</a>`
);
// footer nav -> pages
html = html.replace(
  `<nav aria-label="Footer"><a href="#overview">Overview</a><a href="#setup">Setup</a><a href="#faq">FAQ</a><a href="#docs">Docs</a><a href="https://github.com/ILIV007/bve" rel="noopener noreferrer">GitHub</a></nav>`,
  `<nav aria-label="Footer"><a href="index.html">Overview</a><a href="setup.html">Setup</a><a href="config.html">Config</a><a href="faq.html">FAQ</a><a href="docs.html">Docs</a><a href="https://github.com/ILIV007/bve" rel="noopener noreferrer">GitHub</a></nav>`
);
// inline section links on the home page should point at the dedicated pages
html = html.replace('<a class="btn ghost" href="#setup">Read the setup guide</a>', '<a class="btn ghost" href="setup.html">Read the setup guide</a>');
html = html.replace('<a href="https://github.com/ILIV007/bve/blob/main/docs/CONFIGURATION.md" rel="noopener noreferrer">docs/CONFIGURATION.md</a>', '<a href="config.html">the full configuration page</a>');
// home-page cards now land on the local pages instead of raw markdown
const cardMap = [
  ['https://github.com/ILIV007/bve/blob/main/docs/SETUP.md', 'setup.html', 'docs/SETUP.md', 'setup.html'],
  ['https://github.com/ILIV007/bve/blob/main/docs/CONFIGURATION.md', 'config.html', 'docs/CONFIGURATION.md', 'config.html'],
  ['https://github.com/ILIV007/bve/blob/main/docs/ARCHITECTURE.md', 'docs.html#architecture', 'docs/ARCHITECTURE.md', 'docs.html'],
  ['https://github.com/ILIV007/bve/blob/main/docs/DEVELOPMENT.md', 'docs.html#development', 'docs/DEVELOPMENT.md', 'docs.html'],
];
for (const [from, to, oldLabel, newLabel] of cardMap) {
  html = html.replaceAll(from, to);
  html = html.replace(`<span class="mono">${oldLabel}</span>`, `<span class="mono">${newLabel}</span>`);
}
html = html.replace('<span class="mono">README.md</span>', '<span class="mono">docs.html</span>').replace(
  'href="https://github.com/ILIV007/bve/blob/main/README.md"',
  'href="docs.html"'
);
writeFileSync(file, html);
console.log('ok', html.length);
