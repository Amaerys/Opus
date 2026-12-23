// 2.30 on screen: arrival and swipes, the swap message, the reminder before a quarter, one licence line instead of two.
// Made-up people only. Run: node test/v230ui.mjs
import { chromium, serve, sleep, checker } from './helpers.mjs';
const { seedBig } = await import('./seed-big.mjs');
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
async function open({ ui = 'library', width = 360, time = '2026-12-23T21:20:00+03:00', change = null, empty = false } = {}) {
  const { state, ui: u } = seedBig({ ui: { ui } }); if (change) change(state);
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh', permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => { if (!/sandboxed|about:srcdoc/.test(e.message)) errors.push(e.message); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.clock.install({ time: new Date(time) });
  await p.addInitScript(([s, x, e]) => { if (!localStorage.getItem('mandarin.state.v1')) { localStorage.setItem('mandarin.state.v1', JSON.stringify(e ? { settings: {} } : s)); localStorage.setItem('mandarin.ui', JSON.stringify(x)); } }, [state, u, empty]);
  await p.goto(url); await sleep(700);
  return { p, ctx, errors };
}
const go = async (p, v) => { await p.evaluate((x) => (document.querySelector(`nav.tabs button[data-view=${x}]`) || document.querySelector('#btnMore')).click(), v); await sleep(300); };
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mandarin.state.v1') || 'null'));
const shut = async (p) => { for (let i = 0; i < 4 && await p.locator('.sheet-bg').count(); i++) { await p.keyboard.press('Escape'); await sleep(450); } };
const day = async (p, n) => { await go(p, 'calendar'); await p.evaluate((d) => document.querySelectorAll('#view-calendar .day:not(.pad)')[d - 1].click(), n); await p.waitForSelector('.sheet'); await sleep(250); };
const fits = (p) => p.evaluate(() => { const sh = [...document.querySelectorAll('.sheet')].pop(), b = [...sh.querySelectorAll('button, input, textarea')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()); return { wide: document.documentElement.scrollWidth <= innerWidth && b.every(r => r.right <= innerWidth + 1 && r.left >= -1), low: Math.round(Math.min(...b.map(r => r.height))) }; });
const toastText = (p) => p.evaluate(() => document.querySelector('#toasts')?.innerText.replace(/\s+/g, ' ') || '');

console.log('Arrival and swipes, after an overtime day');
{ const { p, ctx, errors } = await open();
  check(!/missed swipe/i.test(await p.locator('#view-today').innerText()), 'Today says nothing about swipes before one is written');
  await go(p, 'month'); check(!/Arrival and swipes/.test(await p.locator('#view-month').innerText()), 'and Month has no empty card for it');
  await day(p, 23);
  check(await p.locator('.sheet button:has-text("Arrival and swipes")').count() === 1, 'today’s sheet offers Arrival and swipes');
  await p.click('.sheet button:has-text("Arrival and swipes")'); await p.waitForSelector('.sheet .at-times'); await sleep(200);
  const head = await p.locator('.sheet').last().innerText(); check(/Arrival and swipes · Wed 23\/12/.test(head) && /Overtime · Alhessn · 08:00–20:00/.test(head), 'the sheet names the day and its shift');
  const f1 = await fits(p); check(f1.wide && f1.low >= 36, `it fits 360 px, controls at least ${f1.low} px high`);
  await p.fill('.sheet input[aria-label="Arrived"]', '08:25'); await p.click('.sheet .chips button:text-is("In")'); await p.click('.sheet .at-why button:has-text("The transport was late")'); await p.click('.sheet button:text-is("Save")');
  await p.waitForSelector('.sheet textarea.at-form'); await sleep(200);
  const text = await p.locator('.sheet textarea.at-form').inputValue();
  check(text === 'Missed swipe: Wednesday 23/12/2026\nName: Dr Test Me\nShift: Overtime · Alhessn, 08:00–20:00\nSwipe in: missed (arrived 08:25)\nReason: The transport was late', `a missed swipe goes straight to its text: ${text.split('\n')[3]}`);
  const f2 = await fits(p); check(f2.wide, 'the text sheet fits 360 px');
  await p.click('.sheet button:text-is("Copy")'); await sleep(300); check(/Copied/.test(await toastText(p)) && (await p.evaluate(() => navigator.clipboard.readText())) === text, 'Copy puts that text on the clipboard');
  await shut(p); await go(p, 'today');
  const today = await p.locator('#view-today').innerText(); check(/A missed swipe to report/.test(today) && /Wed 23\/12/.test(today), 'until it is reported, Today keeps one line under Needs you');
  await go(p, 'month'); const mo = await p.locator('#view-month .at-card').innerText(); check(/1 day written · 1 late · 1 missed swipe/.test(mo) && /1 to report/.test(mo), `Month has the card: ${mo.replace(/\n/g, ' | ')}`);
  await go(p, 'today'); await p.click('#view-today .ny-row:has-text("missed swipe") button'); await p.waitForSelector('.sheet textarea.at-form'); await p.click('.sheet button:has-text("Mark as reported")'); await sleep(500);
  const s = await state(p); check(s.attend['2026-12-23'].sent > 0 && s.attend['2026-12-23'].in === '08:25' && s.attend['2026-12-23'].missIn === true, 'Mark as reported is kept');
  check(!/missed swipe/i.test(await p.locator('#view-today').innerText()), 'and Today stops asking');
  await day(p, 23); check(/Arrived 08:25 \(25 min late\) · swipe in missed, reported/.test(await p.locator('.sheet').innerText()), 'the day’s sheet shows the times in one line');
  await shut(p); await day(p, 29); check(await p.locator('.sheet button:has-text("Arrival and swipes")').count() === 0, 'a day ahead has no such button');
  await shut(p); check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`); await ctx.close(); }

console.log('The swap message');
{ const { p, ctx, errors } = await open({ time: '2026-12-23T18:30:00+03:00' });
  await day(p, 26); await p.click('.sheet button:has-text("Correct this day")'); await p.waitForSelector('.sheet .sw-kinds'); await sleep(200);
  await p.click('.sheet .sw-kinds button:text-is("Covered for me")'); await sleep(150);
  const who = await p.evaluate(() => { const sel = document.querySelector('.sheet select[aria-label="With"]'); const o = [...sel.options].find(x => x.value && !/Test Me/.test(x.value)); sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); return o.value; }); await sleep(150);
  await p.evaluate(() => { const n = [...document.querySelectorAll('.sheet textarea, .sheet input[type=text]')].find(x => /note|why|reason/i.test(x.placeholder || x.getAttribute('aria-label') || '')); if (n) { n.value = 'a made-up private reason'; n.dispatchEvent(new Event('input', { bubbles: true })); } });
  await p.click('.sheet button:text-is("Save")'); await sleep(300); if (await p.locator('.sheet button:text-is("Save")').count()) { await p.click('.sheet button:text-is("Save")'); }
  check(await p.waitForSelector('.sheet textarea.at-form', { timeout: 4000 }).then(() => true, () => false), 'after a new cover for a day ahead, its message opens by itself');
  const msg = await p.locator('.sheet textarea.at-form').inputValue(), bare = who.replace(/\s*-\s*TL$/, '');
  check(msg.startsWith(`Shift cover: Dr Test Me and ${bare}`) && msg.includes(`Saturday 26/12/2026: ${bare} works Dr Test Me’s shift (UPV 09:00–21:00).`) && msg.endsWith(`${bare}, please confirm by replying to this message.`), `it says who works what: ${msg.split('\n')[2]}`);
  check(!/reason|private/.test(msg), 'the reason is not in it');
  await p.click('.sheet .chip:has-text("has confirmed")'); await sleep(150); check((await p.locator('.sheet textarea.at-form').inputValue()).endsWith(`${bare} has confirmed.`), 'one tap turns the last line into "has confirmed"');
  const f = await fits(p); check(f.wide, 'the message sheet fits 360 px');
  await p.click('.sheet button:text-is("Copy")'); await sleep(300); check((await p.evaluate(() => navigator.clipboard.readText())).endsWith('has confirmed.'), 'Copy takes the text as it stands');
  await shut(p); await day(p, 26); check(await p.locator('.sheet .sw-line button:text-is("Message")').count() === 1, 'the day’s sheet keeps a Message button for later');
  await p.click('.sheet .sw-line button:text-is("Message")'); await p.waitForSelector('.sheet textarea.at-form'); check(/^Shift cover/.test(await p.locator('.sheet textarea.at-form').inputValue()), 'which opens the same message');
  await shut(p); check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`); await ctx.close(); }

console.log('The reminder before a quarter, and the licence said once');
{ const { p, ctx, errors } = await open({ time: '2026-12-23T07:10:00+03:00' });
  const t0 = await p.locator('#view-today').innerText(); check((t0.match(/BLS expires/g) || []).length === 1, `the licence that is due is said once on Today (${(t0.match(/BLS expires/g) || []).length})`);
  check(!/time to ask/.test(t0), 'no reminder about a quarter until it is switched on');
  await go(p, 'month'); await p.click('#view-month button:has-text("Plan leave")'); await p.waitForSelector('.sheet .lp-quarter'); await sleep(200);
  await p.click('.sheet .lp-quarter button[aria-label="Remind me before each quarter"]'); await sleep(250); await p.click('.sheet .lp-quarter button:has-text("2 weeks before")'); await sleep(250);
  const s = await state(p); check(s.settings.leaveRemind.on === true && s.settings.leaveRemind.weeks === 2, 'switched on in Plan leave, two weeks before');
  const f = await fits(p); check(f.wide, 'Plan leave still fits 360 px');
  await shut(p); await go(p, 'today');
  const row = p.locator('#view-today .ny-row:has-text("time to ask")'); check(await row.count() === 1 && /Leave for January to March 2027: time to ask/.test(await row.innerText()) && /starts in 9 days/.test(await row.innerText()), 'nine days before January, Today says so');
  await row.locator('button:text-is("Done")').click(); await sleep(400); check(await p.locator('#view-today .ny-row:has-text("time to ask")').count() === 0 && (await state(p)).settings.leaveRemind.done === '2027-Q1', 'Done ticks it off for that quarter');
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`); await ctx.close(); }

console.log('Someone on the Simple set-up is not shown one more button');
{ const { p, ctx, errors } = await open({ ui: 'mariam', change: (s) => { s.settings = { ...(s.settings || {}), family: false, custom: { preset: 'simple' } }; delete s.migrated; } });
  await day(p, 22); check(await p.locator('.sheet button:has-text("Arrival and swipes")').count() === 0, 'a worked day’s sheet has no Arrival and swipes button on Simple');
  await shut(p); await p.click('header button[aria-label="Search"]'); await sleep(300); await p.keyboard.type('swipe'); await sleep(500);
  check(/Arrival and swipes/.test(await p.evaluate(() => document.body.innerText)), 'the search still finds it');
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`); await ctx.close(); }

console.log('Someone new sees none of it');
{ const { p, ctx, errors } = await open({ ui: 'mariam', empty: true });
  const all = []; for (const v of ['today', 'calendar', 'month']) { await go(p, v); all.push(await p.locator(`#view-${v}`).innerText()); }
  check(!/swipe|time to ask|From Citrus|Work notes/i.test(all.join('\n')), 'an empty Opus shows no swipes, no quarter, nothing from Citrus, no work notes');
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`); await ctx.close(); }
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} 2.30 check(s) FAILED`); process.exit(1); }
console.log('All 2.30 screen checks pass');
