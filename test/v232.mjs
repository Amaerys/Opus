// 2.32: the logo at the top plays its own short act, and the app's name goes home (Today), or to the top when Today is open.
// At phone width and on a wide screen, in every look, with less motion too. Run: node test/v232.mjs
import { chromium, serve, sleep, checker } from './helpers.mjs';
const { seedBig } = await import('./seed-big.mjs');
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
async function open({ ui = 'library', skin = '', width = 360, height = 800, empty = false, calm = false } = {}) {
  const { state, ui: u } = seedBig({ ui: { ui, ...(skin ? { skin } : {}) } });
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 800, hasTouch: width < 800, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh', reducedMotion: calm ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => { if (!/sandboxed|about:srcdoc/.test(e.message)) errors.push(e.message); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.addInitScript(([s, x, e]) => { if (!localStorage.getItem('mandarin.state.v1')) { localStorage.setItem('mandarin.state.v1', JSON.stringify(e ? { settings: {} } : s)); localStorage.setItem('mandarin.ui', JSON.stringify(x)); } }, [state, u, empty]);
  await p.goto(url); await sleep(700); return { p, ctx, errors };
}
const brand = (wide) => (wide ? '.rail-brand' : '.topbar .brand');
const tab = (p, v) => p.evaluate((x) => (document.querySelector(`nav.tabs button[data-view=${x}]`) || document.querySelector('#btnMore')).click(), v);
const active = (p) => p.evaluate(() => document.querySelector('section.view.active')?.id);
/** what really gets the tap at a point: the element under it, walked up to its button */
const hit = (p, sel, dy = 0) => p.evaluate(([s, d]) => { const b = document.querySelector(s); if (!b) return 'missing'; const r = b.getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2 + d); return el?.closest('[data-lp]')?.dataset.lp || el?.tagName || 'nothing'; }, [sel, dy]);

console.log('At phone width, in every look');
{ const slow = [], low = [], wide = [], homes = [], errs = [];
  for (const [ui, skin] of [['library', ''], ['mariam', ''], ['paper', 'v3'], ['paper', 'classic'], ['clean', ''], ['arcade', '']]) {
    const { p, ctx, errors } = await open({ ui, skin }), B = brand(false), name = `${ui}${skin}`;
    const g = await p.evaluate((b) => { const bar = document.querySelector('.topbar').getBoundingClientRect(), l = document.querySelector(`${b} [data-lp=logo]`), n = document.querySelector(`${b} [data-lp=name]`); return { bar: Math.round(bar.height), over: document.documentElement.scrollWidth > innerWidth, logo: !!l && l.tagName === 'BUTTON', name: n?.textContent.trim(), right: Math.round(n?.getBoundingClientRect().right || 0), next: Math.round([...document.querySelectorAll('.topbar > *')].filter(e => e.offsetParent && !e.classList.contains('brand') && e.getBoundingClientRect().width > 0)[0]?.getBoundingClientRect().left || 9999) }; }, B);
    if (!g.logo || g.name !== 'Opus' || g.over || g.right > g.next + 1 || g.bar > 64) wide.push(`${name}: ${JSON.stringify(g)}`);
    for (const which of ['logo', 'name']) for (const dy of [-20, 0, 20]) { const h = await hit(p, `${B} [data-lp=${which}]`, dy); if (h !== which) low.push(`${name}: ${which} at ${dy} px gives ${h}`); }
    // the act: it starts, nothing moves on the page, taps go through, it ends by itself
    await tab(p, 'calendar'); await sleep(250); const y0 = await p.evaluate(() => scrollY);
    await p.click(`${B} [data-lp=logo]`); await sleep(250); const on = await p.evaluate(() => document.documentElement.hasAttribute('data-lp-on'));
    await p.click(`${B} [data-lp=logo]`); await sleep(200);   // a second press starts it again
    const through = await p.evaluate(() => { const d = document.querySelector('#view-calendar .day:not(.pad)'), r = d.getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!el?.closest('.day'); });
    const still = await active(p) === 'view-calendar' && await p.evaluate((y) => scrollY === y, y0);
    let ended = false; for (let i = 0; i < 40 && !ended; i++) { await sleep(150); ended = !(await p.evaluate(() => document.documentElement.hasAttribute('data-lp-on'))); }
    const back = await p.evaluate((b) => getComputedStyle(document.querySelector(`${b} [data-lp=logo] svg`)).opacity !== '0', B);
    if (!on || !through || !still || !ended || !back) slow.push(`${name}: started ${on}, taps through ${through}, page still ${still}, ended ${ended}, logo back ${back}`);
    // the name: home from another tab, and to the top on Today
    await tab(p, 'month'); await sleep(250); await p.click(`${B} [data-lp=name]`); await sleep(350); const home = await active(p);
    await p.evaluate(() => scrollTo(0, 600)); await sleep(150); const down = await p.evaluate(() => scrollY); await p.click(`${B} [data-lp=name]`); await sleep(900); const up = await p.evaluate(() => scrollY);
    if (home !== 'view-today' || !(down > 100) || up > 5) homes.push(`${name}: from Month to ${home}, scrolled ${down} then ${up}`);
    if (errors.length) errs.push(`${name}: ${errors[0]}`); await ctx.close(); }
  check(!wide.length, `two real buttons, logo and name, in a bar no higher than before and nothing pushed sideways at 360 px${wide.length ? `: ${wide.slice(0, 3).join(' | ')}` : ''}`);
  check(!low.length, `each takes a tap 20 px above and below its middle (44 px to press)${low.length ? `: ${low.slice(0, 4).join(' | ')}` : ''}`);
  check(!slow.length, `the logo plays, twice in a row too; the page does not move, taps still reach it, and the logo is back at the end${slow.length ? `: ${slow.slice(0, 3).join(' | ')}` : ''}`);
  check(!homes.length, `the name opens Today from another tab, and on Today it goes to the top${homes.length ? `: ${homes.slice(0, 3).join(' | ')}` : ''}`);
  check(!errs.length, `no page errors${errs.length ? `: ${errs.slice(0, 2).join(' | ')}` : ''}`); }

console.log('The rest');
{ const { p, ctx, errors } = await open({ calm: true }); const B = brand(false);
  await p.click(`${B} [data-lp=logo]`); await sleep(200);
  const moved = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && (a.effect?.getComputedTiming().duration || 0) > 400).length);
  check(moved === 0, `with the phone set to less motion nothing moves (${moved} running)`);
  await sleep(1200); check(!(await p.evaluate(() => document.documentElement.hasAttribute('data-lp-on'))) && !errors.length, 'and the logo is itself again'); await ctx.close(); }
{ const { p, ctx, errors } = await open({ width: 1280, height: 800 }); const B = brand(true);
  const g = await p.evaluate((b) => { const r = document.querySelector(b)?.getBoundingClientRect(), t = document.querySelector('.topbar .brand'); return { shown: !!r && r.width > 40, x: Math.round(r?.left || 0), y: Math.round(r?.top || 0), topHidden: !t?.offsetParent, name: document.querySelector(`${b} [data-lp=name]`)?.textContent.trim() }; }, B);
  check(g.shown && g.topHidden && g.name === 'Opus' && g.x < 60 && g.y < 60, `on a wide screen the brand above the side tabs is real: ${JSON.stringify(g)}`);
  check(await hit(p, `${B} [data-lp=logo]`) === 'logo' && await hit(p, `${B} [data-lp=name]`) === 'name', 'and both parts take a click there');
  await tab(p, 'team'); await sleep(250); await p.click(`${B} [data-lp=name]`); await sleep(350); check(await active(p) === 'view-today', 'the name opens Today');
  await p.click(`${B} [data-lp=logo]`); await sleep(250); check(await p.evaluate(() => document.documentElement.hasAttribute('data-lp-on')), 'the logo plays');
  // a sheet covers it: the brand is under the sheet's shade, so a press there closes nothing by accident
  await p.keyboard.press('t'); await p.waitForSelector('.sheet'); await sleep(300); check(await p.evaluate((b) => { const r = document.querySelector(`${b} [data-lp=name]`).getBoundingClientRect(), el = document.elementFromPoint(r.left + 4, r.top + r.height / 2); return !el?.closest('[data-lp]'); }, B), 'while a sheet is open the brand is behind it');
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`); await ctx.close(); }
{ const { p, ctx, errors } = await open({ ui: 'mariam', empty: true, width: 375 }); const B = brand(false);
  await p.click(`${B} [data-lp=logo]`); await sleep(300); await tab(p, 'calendar'); await sleep(200); await p.click(`${B} [data-lp=name]`); await sleep(350);
  check(await active(p) === 'view-today' && !errors.length, 'someone new gets the same two buttons, and nothing else changes for them'); await ctx.close(); }
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} 2.32 check(s) FAILED`); process.exit(1); }
console.log('All 2.32 checks pass');
