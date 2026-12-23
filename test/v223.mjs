// 2.23: explanations behind the shared "?", the roster without a line over it and with its key folded, holds and right clicks
// on a day and on a colleague, swipes that change the month, and the folded corner that minimizes a card.
// Made-up people only. Run: node test/v223.mjs
import { chromium, serve, sleep, checker } from './helpers.mjs';
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
globalThis.location ||= { href: 'https://opus.test/' };   // kit.js checks a pin's address against the page it runs on
const K = await import('../docs/js/kit.js');
const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const legend = { D1: { code: 'D1', desc: 'Upper Village', hours: hrs(480, 1200) }, D2: { code: 'D2', desc: 'Lower Village', hours: hrs(540, 1260) }, N1: { code: 'N1', desc: 'Upper Village', hours: hrs(1260, 540, 1) } };
const days = {}; for (let d = 1; d <= 30; d++) days[d] = [7, 14, 21, 22, 28].includes(d) ? '' : d % 5 === 0 ? 'N1' : d % 2 ? 'D2' : 'D1';
days[16] = 'D2'; days[17] = 'D1'; days[15] = '';
const gp = { id: 'gp-2026-11', unit: 'GP', unitKind: 'gp', year: 2026, month: 11, daysInMonth: 30, legend, legendList: [{ code: 'D1', desc: 'Upper Village 08:00-20:00' }, { code: 'D2', desc: 'Lower Village 09:00-21:00' }, { code: 'N1', desc: 'Upper Village 21:00-09:00' }], people: [{ name: 'Dr Test Me', id: '1', days }, { name: 'Dr Ann Able', id: '2', days }, { name: 'Dr Bo Bright', id: '3', days: { 16: 'D1', 17: 'D2' } }], importedAt: '2026-11-01T00:00:00Z' };
const P = (n, x) => ({ n, t: '05000000' + String(x).padStart(2, '0') });
const pack = { format: 'opus-shift-kit', id: 'test-223', title: 'Kit', records: {
  'oncall:em': { type: 'oncall', title: 'EM', short: 'EM', match: ['emergency'], slots: [{ id: 's1', label: '1st', first: true }], rows: [{ from: '2026-11-01', to: '2026-11-30', p: { s1: P('Dr. Sample One', 5) } }] },
  'oncall:kids': { type: 'oncall', title: 'Children', short: 'Children', match: ['pediatric'], slots: [{ id: 's1', label: '1st', first: true }], rows: [{ from: '2026-11-01', to: '2026-11-30', p: { s1: P('Dr. Sample Five', 11) } }] },
  'contact:lead': { type: 'contact', name: 'Dr. Sample Lead', phone: '+966 50 000 0021', group: 'lead' },
  'zone:qd': { type: 'zone', name: 'Fort', codes: ['qd'], pins: [{ label: 'Fort gate', url: 'https://maps.google.com/?q=1,2' }] } } };
let seed = { app: 'mandarin', updatedAt: 1, me: { id: '1', name: 'Dr Test Me' }, rotas: { [gp.id]: gp }, field: { '2026-11-21': { code: 'QD', at: 1 } }, jobs: { j1: { id: 'j1', employer: 'Test Clinic', role: 'GP', status: 'current', start: '2025-02-02', end: '2027-02-01', renews: true, renewNoticeDays: 60, basic: 9000, housing: 2000, hoursWeek: 48, leave: 30, at: 1 } }, migrated: { from: 'skipped', at: 1 }, settings: { family: true, custom: { preset: 'everything' } } };
seed = K.applyPack(seed, K.readPack(JSON.stringify(pack))).state;

async function open({ ui = 'paper', skin = '', width = 390, time = '2026-11-16T10:00:00+03:00' } = {}) {
  const mobile = width < 800, ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.clock.install({ time: new Date(time) });
  await p.addInitScript(([s, u]) => { if (!localStorage.getItem('mandarin.state.v1')) { localStorage.setItem('mandarin.state.v1', JSON.stringify(s)); localStorage.setItem('mandarin.ui', JSON.stringify(u)); } }, [seed, { ui, opus: 1, size: 'normal', ...(skin ? { skin } : {}) }]);
  await p.goto(url); await sleep(700);
  return { p, ctx, errors };
}
const tab = async (p, v) => { await p.evaluate((x) => (document.querySelector(`nav.tabs button[data-view=${x}]`) || document.querySelector('#btnMore')).click(), v); await sleep(300); };
// WCAG contrast of an element's text against the first solid background under it
const contrastOf = (p, sel) => p.evaluate((q) => {
  const el = document.querySelector(q); if (!el) return null;
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const px = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const lin = (c) => (c /= 255) <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, lum = (c) => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
  let bg = null; for (let n = el; n && !bg; n = n.parentElement) { const b = px(getComputedStyle(n).backgroundColor); if (b[3] > 250) bg = b; }
  const fg = px(getComputedStyle(el).color), [a, b] = [lum(fg), lum(bg || [255, 255, 255])].sort((x, y) => y - x);
  return (a + .05) / (b + .05);
}, sel);


const hold = (p, sel, ms = 650) => p.evaluate(async ([q, t]) => { const el = typeof q === 'string' ? document.querySelector(q) : null; if (!el) return false; const r = el.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, pointerType: 'touch', pointerId: 1, isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', o)); await new Promise(z => setTimeout(z, t)); el.dispatchEvent(new PointerEvent('pointerup', o)); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return true; }, [sel, ms]);
const swipe = (p, sel, from, to) => p.evaluate(([q, a, b]) => { const el = document.querySelector(q); if (!el) return false; const r = el.getBoundingClientRect(), y = r.top + Math.min(200, r.height / 2), mk = (x, yy) => new Touch({ identifier: 7, target: el, clientX: x, clientY: yy });
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(a, y)], changedTouches: [mk(a, y)] })); el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [mk((a + b) / 2, y + 3)], changedTouches: [mk((a + b) / 2, y + 3)] })); el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(b, y + 5)] })); return true; }, [sel, from, to]);
const sheets = (p) => p.evaluate(() => document.querySelectorAll('.sheet-bg').length);
const closeAll = async (p) => { await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(b => b.remove())); await sleep(400); };   // a closed sheet steps back in history: let that settle
const menu = (p) => p.evaluate(() => [...document.querySelectorAll('.menu-sheet .menu-row b')].map(b => b.textContent));

// --- 1. the "?": a headline stays, its explanation opens on a press, closes on Escape or a press outside, and says so to a screen reader
{ const { p, errors } = await open(); await tab(p, 'month');
  const before = await p.evaluate(() => { const box = document.querySelector('#view-month .fm-month'); return { head: box?.querySelector('b')?.textContent || '', words: box?.innerText || '', q: !!box?.querySelector('.hint'), size: (() => { const b = box?.querySelector('.hint'); if (!b) return 0; const r = b.getBoundingClientRect(), a = getComputedStyle(b, '::after'); return Math.min(r.width + 16, r.height + 16); })() }; });
  check(/1 overtime shift/.test(before.head) && !/Counted apart/.test(before.words) && before.q, `Month: the overtime box keeps its headline (${before.head}) and hides its sentences`);
  check(before.size >= 44, `the "?" can be pressed with a thumb (${before.size} px with its halo)`);
  await p.click('#view-month .fm-month .hint'); await sleep(200);
  const open1 = await p.evaluate(() => { const b = document.querySelector('#view-month .fm-month .hint'), pop = document.querySelector('.hint-pop'); const r = pop?.getBoundingClientRect(); return { exp: b.getAttribute('aria-expanded'), text: pop?.innerText || '', live: pop?.getAttribute('aria-live'), id: pop?.id === b.getAttribute('aria-controls'), inView: !!r && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 }; });
  check(open1.exp === 'true' && /Counted apart/.test(open1.text) && open1.live === 'polite' && open1.id && open1.inView, 'a press opens it inside the screen, with aria-expanded and aria-live');
  await p.keyboard.press('Escape'); await sleep(100);
  check(await p.evaluate(() => !document.querySelector('.hint-pop') && document.querySelector('#view-month .fm-month .hint').getAttribute('aria-expanded') === 'false'), 'Escape closes it');
  await p.click('#view-month .fm-month .hint'); await sleep(150); await p.evaluate(() => document.querySelector('#view-month h1').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await sleep(100);
  check(await p.evaluate(() => !document.querySelector('.hint-pop')), 'a press outside closes it');
  const lim = await p.evaluate(() => { const b = [...document.querySelectorAll('#view-month .mr .cr-key')].find(x => /weekly limit|overtime this month|over the limit/i.test(x.textContent)); return { ok: !!b, q: !!b?.querySelector('.hint'), chip: b?.querySelector('.chip')?.textContent || '', long: /Under the weekly limit in every/.test(b?.innerText || '') }; });
  check(lim.ok && lim.q && lim.chip && !lim.long, `the weekly-limit box keeps its verdict (${lim.chip}) in view and its sentence behind the "?"`);
  check(!errors.length, `no page errors in Month (${errors[0] || 'none'})`);
  await p.context().close(); }
{ const { p, errors } = await open({ width: 1280 }); await tab(p, 'month');   // a mouse and a keyboard
  await p.hover('#view-month .fm-month .hint'); await sleep(250);
  check(await p.evaluate(() => /Counted apart/.test(document.querySelector('.hint-pop')?.innerText || '')), 'with a mouse it opens while the pointer rests on it');
  await p.mouse.move(5, 5); await sleep(450);
  check(await p.evaluate(() => !document.querySelector('.hint-pop')), 'and closes when the pointer leaves');
  await p.evaluate(() => document.querySelector('#view-month .seg button').focus()); for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); if (await p.evaluate(() => document.activeElement?.classList.contains('hint'))) break; } await sleep(200);
  check(await p.evaluate(() => document.activeElement?.classList.contains('hint') && !!document.querySelector('.hint-pop')), 'keyboard focus opens it');
  await p.context().close(); }

// --- 2. Career: the notice date stays with its date and days left; "renews automatically" is said once
{ const { p, errors } = await open(); await tab(p, 'career'); await sleep(200);
  const r = await p.evaluate(() => { const card = document.querySelector('#view-career .cr-now'), key = [...(card?.querySelectorAll('.cr-key') || [])].find(k => /notice not to renew/i.test(k.textContent)); return { key: !!key, when: key?.querySelector('.cr-when')?.innerText.replace(/\s+/g, ' ') || '', soon: key?.classList.contains('soon'), q: !!key?.querySelector('.hint'), why: /After this the contract renews/.test(key?.innerText || ''), renews: (card?.innerText.match(/renews automatically/gi) || []).length + (card?.innerText.match(/After this the contract renews/gi) || []).length }; });
  check(r.key && /\d{4}/.test(r.when) && /\bin \d+/.test(r.when), `the notice deadline keeps its date and days left in view (${r.when})`);
  check(r.q && !r.why && r.renews === 0, 'why it matters waits behind the "?", and "renews automatically" is not repeated under it');
  await p.click('#view-career .cr-now .cr-key .hint'); await sleep(200);
  check(await p.evaluate(() => /After this the contract renews/.test(document.querySelector('.hint-pop')?.innerText || '')), 'the "?" says it once');
  await p.keyboard.press('Escape');
  check(!errors.length, `no page errors in Career (${errors[0] || 'none'})`);
  await p.context().close(); }

// --- 2b. a closed card still shows what must not be missed
{ const { p, errors } = await open({ ui: 'clean' });
  const f = await p.evaluate(() => { const card = document.querySelector('#view-today .card.needs-you'), b = card?.querySelector(':scope > .fold-btn'); if (!b) return null; const first = card.querySelector('.ny-t')?.textContent || ''; b.click(); return { first, folded: card.classList.contains('folded'), must: card.querySelector('.fold-must')?.innerText || '', btns: [...card.querySelectorAll('.btn')].filter(x => x.getBoundingClientRect().width).length, label: b.getAttribute('aria-label'), exp: b.getAttribute('aria-expanded') }; });
  check(f && f.folded && f.exp === 'false' && f.label === 'Open Needs you' && f.btns === 0, `Today: the corner minimizes Needs you (${f?.label})`);
  check(f && f.first && f.must.includes(f.first), `closed, it still says what needs you (${(f?.must || '').replace(/\s+/g, ' ').slice(0, 60)})`);
  await p.evaluate(() => document.querySelector('#view-today .card.needs-you > .fold-btn').click());
  await tab(p, 'calendar');
  const w = await p.evaluate(() => { const card = [...document.querySelectorAll('#view-calendar .card.can-fold')].find(c => /sources/i.test(c.querySelector('.title')?.textContent || '')); const flag = document.createElement('div'); flag.className = 'lw-flag warn'; flag.textContent = 'A made-up warning for the test'; card.append(flag); card.querySelector(':scope > .fold-btn').click(); const out = card.querySelector('.fold-must')?.innerText || ''; card.querySelector(':scope > .fold-btn').click(); return out; });
  check(/made-up warning/.test(w), 'a warning inside a closed card stays in view');
  check(!errors.length, `no page errors (${errors[0] || 'none'})`);
  await p.context().close(); }

// --- 3. the folded corner in every look: a press closes a card to its title, the next opens it, and the choice is remembered
for (const [ui, skin] of [['paper', ''], ['paper', 'classic'], ['clean', ''], ['arcade', ''], ['library', ''], ['mariam', '']]) {
  const { p, errors } = await open({ ui, skin }); await tab(p, 'calendar'); const name = `${ui}${skin ? ' ' + skin : ''}`;
  const find = `(() => [...document.querySelectorAll('#view-calendar .card.can-fold')].find(c => /sources/i.test(c.querySelector('.title')?.textContent || '')))()`;
  const a = await p.evaluate((f) => { const c = eval(f), b = c?.querySelector(':scope > .fold-btn'); if (!b) return null; const r = b.getBoundingClientRect(), cr = c.getBoundingClientRect(), h0 = cr.height; const inner = [...c.querySelectorAll('button:not(.fold-btn), a')].map(x => x.getBoundingClientRect()).filter(x => x.width); const hit = (x) => Math.max(0, Math.min(r.right, x.right) - Math.max(r.left, x.left)) * Math.max(0, Math.min(r.bottom, x.bottom) - Math.max(r.top, x.top)); return { w: r.width, h: r.height, corner: Math.abs(r.right - cr.right) <= 10 && Math.abs(r.top - cr.top) <= 10, overlap: Math.max(0, ...inner.map(hit)), h0 }; }, find);
  check(a && a.w >= 34 && a.h >= 34 && a.corner, `${name}: the corner is a button of ${a?.w} × ${a?.h} px`);
  check(a && a.overlap <= 120, `${name}: it does not sit on the card's own buttons (${a?.overlap} px² shared)`);
  const box = await p.evaluate((f) => { const c = eval(f); c.scrollIntoView({ block: 'center' }); const r = c.querySelector(':scope > .fold-btn').getBoundingClientRect(); return { x: r.right - 12, y: r.top + 12 }; }, find);
  await p.mouse.click(box.x, box.y); await sleep(150);   // a real press on the corner itself
  const b = await p.evaluate((f) => { const c = eval(f); return { folded: c.classList.contains('folded'), h: c.getBoundingClientRect().height, title: getComputedStyle(c.querySelector('.title')).display !== 'none', btns: [...c.querySelectorAll('.btn')].filter(x => x.getBoundingClientRect().width).length, saved: localStorage.getItem('mandarin.folded') }; }, find);
  check(b.folded && b.h < 90 && b.title && b.btns === 0 && /sources/.test(b.saved || ''), `${name}: Sources shrinks to its title (${Math.round(b.h)} px, was ${Math.round(a.h0)})`);
  await tab(p, 'today'); await tab(p, 'calendar');
  check(await p.evaluate((f) => eval(f).classList.contains('folded'), find), `${name}: it is still closed after leaving the screen`);
  await p.evaluate((f) => eval(f).querySelector(':scope > .fold-btn').click(), find); await sleep(100);
  check(await p.evaluate((f) => { const c = eval(f); return !c.classList.contains('folded') && c.querySelectorAll('.btn').length > 0 && localStorage.getItem('mandarin.folded') === '[]'; }, find), `${name}: a second press opens it`);
  check(!errors.length, `${name}: no page errors (${errors[0] || 'none'})`);
  await p.context().close(); }

// --- 4. the roster: nothing over the grid, the key folded under it, a pressed shift says what it means, solid sticky rows
{ const { p, errors } = await open(); await tab(p, 'team'); await sleep(300);
  const r = await p.evaluate(() => { const v = document.querySelector('#view-team'), say = v.querySelector('.rg-say'), key = v.querySelector('.rg-keyfold'), foot = v.querySelector('.rg-f.today'), head = v.querySelector('.rg-h.today'); const solid = (e) => { if (!e) return false; const cs = getComputedStyle(e), m = /rgba?\(([^)]+)\)/.exec(cs.backgroundColor), a = m ? (m[1].split(',')[3] === undefined ? 1 : +m[1].split(',')[3]) : 0; return a === 1; };
    return { say: say ? getComputedStyle(say).display : 'gone', text: /Press a shift to see|Hold a name|Press a date/.test(v.innerText), key: !!key, open: key?.open, legendShown: !!v.querySelector('.rg-legend')?.checkVisibility({ contentVisibilityAuto: true }), sigma: [...v.querySelectorAll('.rg-keyfold .tiny')].some(e => e.checkVisibility({ contentVisibilityAuto: true })), how: !!v.querySelector('.rg-tools .hint'), foot: solid(foot), head: solid(head), people: key?.querySelector('summary')?.innerText.replace(/\s+/g, ' ') || '' }; });
  check(r.say === 'none' && !r.text, 'no line of text sits over the grid');
  check(r.key && !r.open && !r.legendShown && !r.sigma, `the key under the grid is closed until it is opened (${r.people})`);
  check(r.how, 'the how-to waits behind the "?" beside the filter');
  check(r.foot && r.head, 'the date row and the "Doctors on" row are solid on today’s column');
  await p.click('#view-team .rg-keyfold summary'); await sleep(150);
  check(await p.evaluate(() => { const v = document.querySelector('#view-team'); return v.querySelector('.rg-legend').checkVisibility({ contentVisibilityAuto: true }) && /Σ counts shifts/.test(v.querySelector('.rg-keyfold').textContent) && v.querySelectorAll('.rg-key').length >= 2; }), 'a press on Key opens the codes and the small print');
  await p.evaluate(() => document.querySelector('#view-team .rg-c[data-d="16"][data-row="0"]').click()); await sleep(200);
  const s = await p.evaluate(() => { const say = document.querySelector('#view-team .rg-say'), r = say.getBoundingClientRect(), g = document.querySelector('#view-team .rg-scroll').getBoundingClientRect(); return { on: say.classList.contains('on'), text: say.innerText.replace(/\s+/g, ' '), pos: getComputedStyle(say).position, below: r.top > g.top + 100 }; });
  check(s.on && /Lower Village/.test(s.text) && /Day/.test(s.text) && /09/.test(s.text), `a pressed shift says whose it is and what it means (${s.text.slice(0, 60)})`);
  check(s.pos === 'fixed' && s.below, 'its line sits above the tab bar, clear of the grid’s top rows');
  check(!errors.length, `no page errors in Team (${errors[0] || 'none'})`);
  await p.context().close(); }

// --- 5. hold or right click a day and a colleague; every row of the menu is also one ordinary press away
{ const { p, errors } = await open(); await tab(p, 'calendar');
  const day = '#view-calendar .cal .day.today';
  await hold(p, day); await sleep(250);
  let rows = await menu(p);
  check(rows.includes('Who’s on') && rows.some(x => /Swap or correct/.test(x)) && rows.some(x => /Overtime shift/.test(x)) && await sheets(p) === 1, `hold a day: ${rows.join(' | ')} (and the day sheet does not open behind it)`);
  await p.evaluate(() => [...document.querySelectorAll('.menu-row')].find(b => /Swap or correct/.test(b.textContent)).click()); await sleep(250);
  check(await p.evaluate(() => document.querySelectorAll('.sheet-bg').length === 1 && !document.querySelector('.menu-sheet') && !!document.querySelector('.sheet h2')), 'a row closes the menu and opens its sheet');
  await closeAll(p); await sleep(600);
  await p.evaluate((q) => { const el = document.querySelector(q), r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.left + 5, clientY: r.top + 5 })); }, day); await sleep(250);
  rows = await menu(p); const prevented = await p.evaluate((q) => { const el = document.querySelector(q), e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }); document.querySelectorAll('.sheet-bg').forEach(b => b.remove()); el.dispatchEvent(e); return e.defaultPrevented; }, day);
  check(rows.includes('Who’s on') && prevented, 'a right click opens the same menu, and the browser’s own menu stays away');
  await closeAll(p);
  check(await p.evaluate((q) => { const cs = getComputedStyle(document.querySelector(q)); return (cs.userSelect === 'none' || cs.webkitUserSelect === 'none') && cs.touchAction !== 'auto'; }, day), 'holding selects no text');
  await p.click(day); await sleep(250);
  const sheetWords = await p.evaluate(() => [...document.querySelectorAll('.sheet button')].map(b => b.textContent.trim()).join(' | '));
  check(/Correct this day|Edit correction/.test(sheetWords) && /Overtime shift/.test(sheetWords), 'an ordinary press still opens the day sheet, which has the same actions');
  await closeAll(p);
  await hold(p, day, 120); await sleep(250);
  check(await menu(p).then(m => m.length === 0) && await sheets(p) === 1, 'a short press is not a hold'); await closeAll(p);
  // Today's week strip
  await tab(p, 'today'); await hold(p, '#view-today .week .wd.today'); await sleep(250);
  check((await menu(p)).includes('Who’s on'), 'hold a day in Today’s week: the same menu'); await closeAll(p);
  // a colleague: the roster's names and the list
  await tab(p, 'team'); await sleep(300);
  await hold(p, '#view-team .rg-who:not(.me)'); await sleep(250); rows = await menu(p);
  check(rows.includes('Their month') && rows.includes('Month in numbers'), `hold a name in the roster: ${rows.join(' | ')}`); await closeAll(p);
  await p.evaluate(() => [...document.querySelectorAll('#view-team .seg button')].find(b => b.textContent === 'List').click()); await sleep(300);
  await hold(p, '#view-team .dir-item'); await sleep(250); rows = await menu(p);
  check(rows.includes('Their month') && await sheets(p) === 1, `hold a colleague in the list: ${rows.join(' | ')}`); await closeAll(p);
  await p.evaluate(() => document.querySelector('#view-team .dir-item').click()); await sleep(300);
  check(await p.evaluate(() => !!document.querySelector('.sheet .prota')), 'an ordinary press still opens their card, with their month');
  check(!errors.length, `no page errors with holds (${errors[0] || 'none'})`);
  await p.context().close(); }

// --- 6. swipe sideways: the month changes; not from the screen's edge, not on a slow drag, not inside the grid that scrolls sideways
{ const { p, errors } = await open(); await tab(p, 'calendar'); const month = () => p.evaluate(() => document.querySelector('section.view.active h2')?.textContent.replace(/\s+/g, ' ').trim());
  await swipe(p, '#view-calendar .cal-card', 300, 110); await sleep(250); check(/December 2026/.test(await month()), `Calendar: a swipe to the left goes to the next month (${await month()})`);
  await swipe(p, '#view-calendar .cal-card', 90, 300); await sleep(250); check(/November 2026/.test(await month()), 'a swipe to the right goes back');
  await swipe(p, '#view-calendar .cal-card', 10, 250); await sleep(250); check(/November 2026/.test(await month()), 'a swipe that starts at the screen’s edge is left to the phone’s Back gesture');
  await swipe(p, '#view-calendar .cal-card', 300, 260); await sleep(250); check(/November 2026/.test(await month()), 'a short slide changes nothing');
  check(await p.evaluate(() => getComputedStyle(document.querySelector('#view-calendar .cal-card')).touchAction === 'pan-y'), 'the page still scrolls up and down under the finger');
  await tab(p, 'month'); await swipe(p, '#view-month .mr', 300, 110); await sleep(250); check(/December 2026/.test(await month()), 'Month: the same swipe');
  await tab(p, 'team'); await sleep(300); const before = await month();
  await p.evaluate(() => { const g = document.querySelector('#view-team .rg'), mk = (x) => new Touch({ identifier: 9, target: g, clientX: x, clientY: g.getBoundingClientRect().top + 60 }); g.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(300)], changedTouches: [mk(300)] })); g.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(100)] })); }); await sleep(200);
  check(await month() === before, 'the roster grid keeps its own sideways scrolling');
  check(!errors.length, `no page errors with swipes (${errors[0] || 'none'})`);
  await p.context().close(); }

await browser.close(); server.close();
console.log(bad() ? `${bad()} FAILED` : 'v223: all passed'); process.exit(bad() ? 1 : 0);
