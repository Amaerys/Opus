// Every screen of Opus as text, from a saved state at a pinned time — for a sandbox with no browser (the Playwright tests
// need Chromium). It runs the real ES modules against jsdom and prints what each tab would show, then any errors.
//   npm i jsdom            (anywhere outside this repo; pass that folder as JSDOM_DIR, or run from it)
//   JSDOM_DIR=/path node tools/screens.mjs <state.json | none> [time, e.g. 2026-12-21T09:30:00+03:00] [width] [tabs,comma]
// The state file is a backup from Settings › Backup or one of Drive's daily backups: real data, never commit it.
process.env.TZ ||= 'Asia/Riyadh';
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(here, '../docs');
const { JSDOM } = createRequire(path.join(process.env.JSDOM_DIR || process.cwd(), 'x.js'))('jsdom');
const [stateFile = 'none', time = new Date().toISOString(), widthArg = '390', only = ''] = process.argv.slice(2), width = +widthArg;
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, '');
const w = new JSDOM(html, { url: 'https://opus.test/', pretendToBeVisual: true }).window, errors = [];
// the clock, pinned
const Real = Date, offset = new Real(time).getTime() - Real.now();
globalThis.Date = w.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + offset); } static now() { return Real.now() + offset; } };
for (const k of ['document', 'location', 'history', 'localStorage', 'sessionStorage', 'Node', 'Element', 'HTMLElement', 'MutationObserver', 'Event', 'KeyboardEvent', 'File', 'Blob', 'getComputedStyle']) globalThis[k] = w[k];
Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true }); globalThis.window = w;
w.innerWidth = globalThis.innerWidth = width;
w.matchMedia = globalThis.matchMedia = (q) => ({ matches: /hover:\s*none|pointer:\s*coarse/.test(q) ? width < 800 : false, addEventListener() {}, removeEventListener() {} });
w.scrollTo = globalThis.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.confirm = globalThis.confirm = () => false; w.prompt = globalThis.prompt = () => null;
globalThis.addEventListener = w.addEventListener.bind(w); globalThis.removeEventListener = w.removeEventListener.bind(w);
globalThis.fetch = w.fetch = async () => { throw Object.assign(new Error('offline'), { network: true }); };
process.on('unhandledRejection', (e) => errors.push(`unhandled: ${e?.stack || e}`));
console.error = (...a) => errors.push('error: ' + a.map(x => x?.stack || String(x)).join(' ')); console.warn = () => {};
w.localStorage.setItem('mandarin.ui', JSON.stringify({ ui: 'paper', opus: 1, size: 'normal' }));
if (stateFile !== 'none') w.localStorage.setItem('mandarin.state.v1', fs.readFileSync(stateFile, 'utf8'));
await import(`file://${ROOT}/js/app.js`); await new Promise(r => setTimeout(r, 400));
const BLOCK = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'LI', 'UL', 'OL', 'SECTION', 'DETAILS', 'SUMMARY', 'TR', 'TABLE', 'BUTTON', 'LABEL', 'PRE']);
function textOf(el) {
  const out = []; let line = ''; const flush = () => { const t = line.replace(/\s+/g, ' ').trim(); if (t) out.push(t); line = ''; };
  (function walk(n) {
    if (n.nodeType === 3) { line += n.nodeValue; return; } if (n.nodeType !== 1 || n.hidden) return;
    const tag = n.tagName.toUpperCase(); if (tag === 'SVG') { const a = n.getAttribute('aria-label'); if (a) line += ` {${a}} `; return; }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) { flush(); out.push(`<${tag.toLowerCase()} ${n.getAttribute('aria-label') || n.placeholder || n.type || ''}>`); return; }
    const blk = BLOCK.has(tag); if (blk) flush(); if (tag === 'BUTTON') line += '['; for (const c of n.childNodes) walk(c); if (tag === 'BUTTON') line += ']'; if (blk) flush();
  })(el); flush(); return out.join('\n');
}
const doc = w.document;
for (const v of only ? only.split(',') : ['today', 'calendar', 'team', 'nurses', 'month', 'career', 'more']) {
  const b = doc.querySelector(`nav.tabs button[data-view="${v}"]`);
  if (v === 'more') doc.querySelector('#btnMore').click(); else if (b && !b.hidden) b.click(); else { console.log(`\n===== ${v}: hidden =====`); continue; }
  await new Promise(r => setTimeout(r, 100)); const sec = doc.querySelector(`#view-${v}`); for (const d of sec.querySelectorAll('details')) d.open = true;
  console.log(`\n===== ${v} @ ${time} · ${width}px =====\n${textOf(sec)}`);
  if (/This screen hit a problem/.test(sec.textContent)) errors.push(`crash card on ${v}`);
}
console.log(`\n===== errors =====\n${errors.length ? errors.join('\n') : 'none'}`); process.exit(errors.length ? 1 : 0);
