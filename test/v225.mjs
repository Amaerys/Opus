// 2.25 and 2.26: the roster keeps the schedule and the cell size you picked, and your own work notes (kept as data, never in the code).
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

// ───────── the top button (2.26): Sign in when you are signed out, the round arrow when you are signed in, nothing for someone without Google
console.log('The button at the top signs in, or syncs, and leaves people without Google alone');
const GOOGLE = /accounts\.google\.com|googleapis\.com|citrusgrove\.dev|gstatic\.com\/(?!s\/)/;
async function openG({ token = null, family = true } = {}) {
  const { state, ui: u } = seedBig({ ui: { ui: 'library' } }); state.settings.family = family; if (!family) { state.kit = {}; state.field = {}; state.fieldTeam = {}; }
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' });
  const p = await ctx.newPage(), errors = [], asked = []; p.on('pageerror', e => { if (!/sandboxed|about:srcdoc/.test(e.message)) errors.push(e.message); });
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.route(/accounts\.google\.com|www\.googleapis\.com|oauth2\.googleapis\.com|citrusgrove\.dev/, r => { asked.push(r.request().url()); return /accounts\.google\.com/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google</title>' }) : r.fulfill({ status: 200, contentType: 'application/json', body: '{"files":[],"items":[],"changes":[],"status":"none"}' }); });
  await p.clock.install({ time: new Date('2026-12-23T18:30:00+03:00') });
  await p.addInitScript(([s, x, t]) => { if (parent === window && !sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('mandarin.state.v1', JSON.stringify(s)); localStorage.setItem('mandarin.ui', JSON.stringify(x)); if (t) localStorage.setItem('mandarin.google', JSON.stringify(t)); } }, [state, u, token]);
  await p.goto(url); await sleep(1500);
  const top = () => p.evaluate(() => { const a = document.querySelector('#btnReconnect'), b = document.querySelector('#btnRefresh'), vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0, r = a?.getBoundingClientRect(); return { pill: vis(a), arrow: vis(b), word: a?.textContent.trim() || '', w: Math.round(r?.width || 0), h: Math.round(r?.height || 0), wide: document.documentElement.scrollWidth > innerWidth, head: [...document.querySelectorAll('header button, .topbar button')].filter(vis).every(e => e.getBoundingClientRect().right <= innerWidth + 0.5) }; });
  return { p, ctx, errors, asked, top };
}
{ // someone who never used Google (a colleague with the app on one phone)
  const t = await openG({ family: false }), a = await t.top();
  for (const v of ['calendar', 'team', 'month', 'today']) await go(t.p, v); await go(t.p, 'more'); await sleep(400);
  check(!a.pill && !a.arrow, 'someone who never used Google sees neither Sign in nor the round arrow at the top');
  check(!t.asked.length, `and nothing is asked of Google or of the sign-in service${t.asked.length ? ': ' + t.asked[0].slice(0, 80) : ''}`);
  check(!(await t.p.evaluate(() => /Sign in to Google|Tap Sign in/.test(document.querySelector('section.view.active')?.innerText.split('Backup')[0] || ''))), 'no screen tells them to sign in');
  check(!t.errors.length, `no page errors${t.errors.length ? ': ' + t.errors[0] : ''}`); await t.ctx.close(); }
{ // the owner, signed out after having been signed in: the hour ran out and nothing could renew it
  const t = await openG({ token: { access_token: 'old', exp: 1, email: 'someone@example.com' } }), a = await t.top();
  check(a.pill && !a.arrow && a.word === 'Sign in', `signed out, the top shows "${a.word}" where the round arrow was`);
  check(a.w >= 44 && a.h >= 44 && !a.wide && a.head, `it is ${a.w}×${a.h} px and the top row still fits 360 px`);
  const before = t.asked.filter(u => /accounts\.google\.com/.test(u)).length;
  await t.p.evaluate(() => document.querySelector('#btnReconnect').click()); await sleep(1200);
  const went = t.asked.filter(u => /accounts\.google\.com\/o\/oauth2/.test(u)).slice(before).pop() || '', q = went ? new URL(went).searchParams : null;
  check(q && q.get('prompt') !== 'none' && q.get('login_hint') === 'someone@example.com' && /^http:\/\/localhost/.test(q.get('redirect_uri') || ''), `one tap on it goes to Google's own screen, for the same account (prompt: ${q?.get('prompt') || 'not set'})`);
  check(!t.errors.length, `no page errors${t.errors.length ? ': ' + t.errors[0] : ''}`); await t.ctx.close(); }
{ // signed in
  const t = await openG({ token: { access_token: 'good', exp: Date.parse('2026-12-23T19:20:00+03:00'), email: 'someone@example.com' } }), a = await t.top();
  check(a.arrow && !a.pill, 'signed in, the round arrow is there and Sign in is not');
  check(!t.asked.some(u => /accounts\.google\.com/.test(u)), 'and Google\'s sign-in is not asked for anything while the key is good');
  check(!t.errors.length, `no page errors${t.errors.length ? ': ' + t.errors[0] : ''}`); await t.ctx.close(); }

await browser.close(); server.close();
console.log(bad() ? `\n${bad()} check(s) failed` : '\nAll 2.25 checks pass');
process.exit(bad() ? 1 : 0);
