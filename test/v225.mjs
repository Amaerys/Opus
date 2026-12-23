// 2.25: the roster keeps the schedule and the cell size you picked, and your own work notes (kept as data, never in the code).
// Made-up people and made-up notes only. Run: node test/v225.mjs
import { chromium, serve, sleep, checker } from './helpers.mjs';
const { seedBig } = await import('./seed-big.mjs');
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();

async function open({ ui = 'library', width = 360, time = '2026-12-23T18:30:00+03:00', change = null } = {}) {
  const { state, ui: u } = seedBig({ ui: { ui } }); if (change) change(state);
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => { if (!/sandboxed|about:srcdoc/.test(e.message)) errors.push(e.message); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.clock.install({ time: new Date(time) });
  await p.addInitScript(([s, x]) => { if (!localStorage.getItem('mandarin.state.v1')) { localStorage.setItem('mandarin.state.v1', JSON.stringify(s)); localStorage.setItem('mandarin.ui', JSON.stringify(x)); } }, [state, u]);
  await p.goto(url); await sleep(700);
  return { p, ctx, errors };
}
const go = async (p, v, sub) => {
  await p.evaluate((x) => (document.querySelector(`nav.tabs button[data-view=${x}]`) || document.querySelector('#btnMore')).click(), v); await sleep(250);
  if (sub) { await p.evaluate((s) => [...document.querySelectorAll('section.view.active .seg button, section.view.active .tabs2 button')].find(x => x.textContent.trim() === s)?.click(), sub); await sleep(250); }
};

console.log('The roster stays the way you left it');
{ const { p, ctx, errors } = await open();
  await go(p, 'team', 'Roster grid');
  const view = () => p.evaluate(() => ({ unit: [...document.querySelectorAll('#view-team .chip.active, #view-team .rg-units .active, #view-team button[aria-pressed="true"]')].map(b => b.textContent.trim()).join(' | '), names: document.querySelectorAll('#view-team .rg-who').length, big: !!document.querySelector('#view-team .rg.zoom, #view-team .rg-scroll.zoom, #view-team .zoom') }));
  const first = await view();
  await p.evaluate(() => [...document.querySelectorAll('#view-team button')].find(b => /^FSED specialists/.test(b.textContent.trim())).click()); await sleep(250);
  await p.evaluate(() => [...document.querySelectorAll('#view-team button')].find(b => /Big cells/.test(b.textContent)).click()); await sleep(250);
  const picked = await view(); await p.reload(); await sleep(800); await go(p, 'team', 'Roster grid'); const after = await view();
  check(first.names === 30 && picked.names === 11 && picked.big, `picking the specialists' schedule and Big cells: ${first.names} names, then ${picked.names}, big ${picked.big}`);
  check(after.names === 11 && after.big, `both are still picked after the app restarts: ${after.names} names, big ${after.big}`);
  check(!errors.length, `no page errors${errors.length ? ': ' + errors[0] : ''}`); await ctx.close(); }

await browser.close(); server.close();
console.log(bad() ? `\n${bad()} check(s) failed` : '\nAll 2.25 checks pass');
process.exit(bad() ? 1 : 0);
