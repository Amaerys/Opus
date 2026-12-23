// 2.31.1: a folded corner only where pressing it does something, no button half under a corner, and an update bar that uses the
// screen's width. Walked as a new user and with a busy made-up month, in every look, at phone widths. Run: node test/v2311.mjs
import { chromium, serve, sleep, checker } from './helpers.mjs';
const { seedBig } = await import('./seed-big.mjs');
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
const LOOKS = [['library', ''], ['mariam', ''], ['paper', 'v3'], ['paper', 'classic'], ['clean', ''], ['arcade', '']];
for (const empty of [true, false]) {
  const dead = [], under = [], bars = []; let cards = 0;
  for (const [ui, skin] of LOOKS) for (const width of empty ? [375] : [360, 412]) {
    const { state, ui: u } = seedBig({ ui: { ui, ...(skin ? { skin } : {}) } });
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' }), p = await ctx.newPage();
    await p.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' })); await p.clock.install({ time: new Date('2026-12-23T18:30:00+03:00') });
    await p.addInitScript(([s, x, e]) => { localStorage.setItem('mandarin.state.v1', JSON.stringify(e ? { settings: {} } : s)); localStorage.setItem('mandarin.ui', JSON.stringify(x)); }, [state, u, empty]); await p.goto(url); await sleep(700);
    const views = await p.evaluate(() => [...document.querySelectorAll('nav.tabs button[data-view]')].map(b => b.dataset.view));
    for (const v of views) {
      await p.evaluate((x) => document.querySelector(`nav.tabs button[data-view=${x}]`)?.click(), v); await sleep(300);
      const subs = await p.evaluate(() => [...document.querySelectorAll('section.view.active .seg.view-mode button, section.view.active .tabs2 button')].map(b => b.textContent.trim()));
      for (const sub of subs.length ? subs : ['']) {
        if (sub) { await p.evaluate((t) => [...document.querySelectorAll('section.view.active .seg.view-mode button, section.view.active .tabs2 button')].find(b => b.textContent.trim() === t)?.click(), sub); await sleep(250); }
        const r = await p.evaluate(() => { const vis = (e) => !!e.offsetParent, all = [...document.querySelectorAll('section.view.active .card')].filter(vis), dead = [], under = [];
          for (const c of all) { const a = getComputedStyle(c, '::after'); if (!c.classList.contains('can-fold') && a.content !== 'none' && parseFloat(a.width) > 4 && /gradient/.test(a.backgroundImage)) dead.push(c.className.split(' ').slice(0, 3).join('.'));
            const f = c.querySelector(':scope > .fold-btn'); if (!f) continue; const B = f.getBoundingClientRect();
            for (const b of c.querySelectorAll('button:not(.fold-btn), a.btn, select, input')) { if (!vis(b)) continue; const A = b.getBoundingClientRect(); if (!(A.right <= B.left + 2 || B.right <= A.left || A.bottom <= B.top + 2 || B.bottom <= A.top)) under.push(`${(b.textContent || b.getAttribute('aria-label') || b.tagName).trim().slice(0, 20)} in ${c.querySelector('.fold-title')?.textContent.trim().slice(0, 24)}`); } }
          return { n: all.filter(c => c.classList.contains('can-fold')).length, dead, under }; });
        cards += r.n; for (const d of r.dead) dead.push(`${ui}${skin} ${width} ${v}${sub ? ` › ${sub}` : ''}: ${d}`); for (const d of r.under) under.push(`${ui}${skin} ${width} ${v}${sub ? ` › ${sub}` : ''}: ${d}`);
      } }
    await p.evaluate(() => { const m = window.__mandarin; m.rt.updateReady = { state: 'installed', postMessage() {} }; m.renderUpdate(); }); await sleep(150);
    for (const w of [width, 500]) { await p.setViewportSize({ width: w, height: 800 }); await sleep(150); const b = await p.evaluate(() => { const r = document.querySelector('.update-bar').getBoundingClientRect(); return { h: r.height, in: r.left >= 0 && r.right <= innerWidth }; }); if (b.h > 84 || !b.in) bars.push(`${ui}${skin} at ${w}: ${Math.round(b.h)} px high`); }
    await ctx.close(); }
  const who = empty ? 'a new user' : 'a busy month';
  check(!dead.length, `${who}: no card draws a corner that cannot be pressed${dead.length ? `: ${[...new Set(dead)].slice(0, 5).join(' | ')}` : ''}`);
  check(!under.length, `${who}: no button sits under a corner (${cards} folding cards looked at)${under.length ? `: ${[...new Set(under)].slice(0, 6).join(' | ')}` : ''}`);
  check(!bars.length, `${who}: "A new version is ready" is at most two lines at phone width and at 500 px${bars.length ? `: ${bars.slice(0, 4).join(' | ')}` : ''}`);
}
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} 2.31.1 check(s) FAILED`); process.exit(1); }
console.log('All 2.31.1 checks pass');
