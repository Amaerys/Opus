// What Citrus hands over, in the browser: a shift note by link waits for a tap; the same note in Citrus's own file is saved without
// asking, once; a note with no shift asks which one; status.json tells Citrus the outcome and never the words.
// Made-up people and words only. Run: node test/outboxui.mjs
import { chromium, serve, sleep, checker, page } from './helpers.mjs';
import { createFakeGoogle } from './fake-google.mjs';

const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const legend = { D1: { code: 'D1', desc: 'Upper Village', hoursText: '9:00-21:00', hours: hrs(540, 1260), raw: 'Upper Village' } };
const days = {}; for (let d = 1; d <= 30; d++) days[d] = [5, 6, 12, 13, 19, 20, 26, 27].includes(d) ? '' : 'D1';
const gp = { id: 'gp-2026-11', unit: 'GP', unitKind: 'gp', year: 2026, month: 11, daysInMonth: 30, legend, legendList: [], people: [{ name: 'Dr Test Me', id: '1', days }, { name: 'Dr Ann Able', id: '2', days }], importedAt: '2026-11-01T00:00:00Z' };
const seed = { me: { id: '1', name: 'Dr Test Me' }, rotas: { [gp.id]: gp }, settings: {} };
const item = (id, date, text, mood) => ({ id, to: 'mandarin', type: 'shift-note', at: '2026-11-16T06:00:00.000Z', date, data: { text, ...(mood ? { mood } : {}) }, raw: `shift note ${text}` });
const b64 = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const link = (it) => `${url}?do=take&from=citrus#item=${b64(it)}`;
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mandarin.state.v1') || 'null'));
const until = async (p, fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await sleep(150); } return false; };
const toastText = (p) => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => t.innerText.replace(/\s+/g, ' ')).join(' | '));

console.log('by link, on a phone without Google');
{
  const { p, errors } = await page(browser, { width: 360, seed });
  const one = item('n1', '2026-11-15', 'A calm Sunday.\nGood hand-over from the night.', 4);
  await p.goto(link(one)); await p.waitForSelector('.sheet h2');
  const txt = await p.locator('.sheet').innerText();
  check(/From Citrus/.test(txt) && /A calm Sunday\./.test(txt) && /Nothing is saved until you tap Save/.test(txt) && /4 of 5/.test(txt), 'the note is shown filled in, and says it waits for a tap');
  check(/It goes on the shift of Sun 15\/11 · UPV/.test(txt), `it names the shift it goes on: ${txt.split('\n').find(l => /goes on/.test(l))}`);
  check(!/item=|do=take/.test(p.url()), `the address is wiped: ${p.url().replace(url, '')}`);
  let s = await state(p); check(!s.shiftLog?.['2026-11-15'] && !Object.keys(s.fromCitrus || {}).length, 'nothing is saved before the tap');
  const fit = await p.evaluate(() => { const sh = document.querySelector('.sheet'), b = [...sh.querySelectorAll('button')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()); return { wide: document.documentElement.scrollWidth <= innerWidth, low: Math.min(...b.map(r => r.height)) }; });
  check(fit.wide && fit.low >= 40, `fits 360 px, buttons ${Math.round(fit.low)} px high`);
  await p.click('.sheet button:has-text("Save")'); await sleep(500);
  s = await state(p); check(s.shiftLog['2026-11-15']?.note === 'A calm Sunday.\nGood hand-over from the night.' && s.shiftLog['2026-11-15'].rating === 4 && s.fromCitrus['cx-n1']?.s === 'done', 'Save puts the words and the mood on that shift');
  check(/Saved on the shift of Sun 15\/11/.test(await toastText(p)), `one quiet line with Undo: "${await toastText(p)}"`);
  await p.click('#toasts .toast button:has-text("Undo")'); await sleep(400);
  s = await state(p); check(!s.shiftLog['2026-11-15'] && s.fromCitrus['cx-n1']?.s === 'no' && !JSON.stringify(s.fromCitrus).includes('calm'), 'Undo takes it off the shift and keeps no words');
  await p.goto(link(one)); await sleep(900);
  check(/already in Opus/.test(await toastText(p)) && !(await p.locator('.sheet').count()) && !(await state(p)).shiftLog['2026-11-15'], 'the same link again saves nothing');
  // a day off: which shift?
  await p.goto(link(item('n2', '2026-11-12', 'Written on my day off.'))); await p.waitForSelector('.sheet h2');
  check(/Opus asks which shift after you save/.test(await p.locator('.sheet').innerText()), 'a note for a day without a shift says it will ask');
  await p.click('.sheet button:has-text("Save")'); await p.waitForSelector('.sheet .ob-pick'); await sleep(200);
  const ask = await p.locator('.sheet').innerText(); check(/No shift on that day in Opus/.test(ask) && /Put it on Wed 11\/11/.test(ask) && /Put it on Tue 10\/11/.test(ask) && /Set aside/.test(ask), 'it offers the shifts near that day, and Set aside');
  await p.keyboard.press('Escape'); await sleep(500); await p.evaluate(() => document.querySelector('.sheet-bg')?.remove()); await sleep(400);
  const today = await p.locator('#view-today').innerText(); check(/A note from Citrus needs a shift/.test(today), 'closed without an answer, it waits under Needs you on Today');
  await p.click('#view-today .ny-row:has-text("A note from Citrus") button'); await p.waitForSelector('.sheet .ob-pick');
  await p.click('.sheet .ob-pick button:has-text("Wed 11/11")'); await sleep(500);
  s = await state(p); check(s.shiftLog['2026-11-11']?.note === 'Written on my day off.' && s.fromCitrus['cx-n2'].s === 'done' && s.fromCitrus['cx-n2'].key === '2026-11-11', 'picked: the note is on that shift');
  check(!/A note from Citrus/.test(await p.locator('#view-today').innerText()), 'and Today no longer asks');
  // a new version is ready while a link's sheet is open: its Update button would reload and lose the note, so it waits
  await p.goto(link(item('n4', '2026-11-10', 'Arrived together with an update.'))); await p.waitForSelector('.sheet h2');
  await p.evaluate(() => { const m = window.__mandarin; m.rt.updateReady = { state: 'installed', postMessage() {} }; m.renderUpdate(); }); await sleep(200);
  const barShown = () => p.evaluate(() => { const b = document.querySelector('.update-bar'); return !!b && getComputedStyle(b).display !== 'none'; });
  check(await p.locator('.update-bar').count() === 1 && !(await barShown()), '"A new version is ready" stays out of the way while the note waits for its tap');
  await p.click('.sheet button:has-text("Save")'); await sleep(900);
  check((await state(p)).shiftLog['2026-11-10']?.note === 'Arrived together with an update.' && await barShown(), 'saved first; then the update is offered');
  await p.evaluate(() => { const m = window.__mandarin; m.rt.updateReady = null; m.renderUpdate(); });
  // a link that is not one
  await p.goto(`${url}?do=take&from=citrus#item=${b64({ ...item('n3', '2026-11-15', 'x'), to: 'zest' })}`); await sleep(900);
  check(/damaged or not for Opus/.test(await toastText(p)) && !(await p.locator('.sheet').count()), 'a link for another app, or a broken one, is refused in plain words');
  await p.goto(`${url}?do=open&id=cx-n2&from=citrus`); await p.waitForSelector('.sheet h2'); check(/Shift log/.test(await p.locator('.sheet h2').innerText()) && (await p.locator('.sheet textarea').inputValue()) === 'Written on my day off.', 'Citrus’s "open" link shows that shift’s note');
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`);
  await p.context().close();
}

console.log('through Citrus’s own file, signed in');
{
  const g = createFakeGoogle();
  const dir = g.path(['My Apps', 'hub', 'citrus']);
  const f1 = item('f1', '2026-11-15', 'From the file: steady shift.', 5), f2 = item('f2', '2026-11-13', 'From the file: no shift that day.'), other = { id: 'z9', to: 'autolime', type: 'fuel', date: '2026-11-15', data: { sar: 80 }, raw: 'fuel 80' };
  const file = (...items) => ({ app: 'citrus', kind: 'outbox', contract: 1, updatedAt: new Date().toISOString(), items });
  const ob = g.put('outbox.json', dir, file(f1, f2, other));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' });
  await g.attach(ctx);
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.clock.install({ time: new Date('2026-11-16T09:30:00+03:00') });
  await p.addInitScript((s) => { if (!localStorage.getItem('mandarin.state.v1')) { localStorage.setItem('mandarin.state.v1', JSON.stringify({ ...s, settings: { family: true, custom: { preset: 'everything' } } })); localStorage.setItem('mandarin.google', JSON.stringify({ access_token: 'tok', exp: Date.now() + 3600e3, email: 'tester@example.com' })); } }, seed);
  await p.goto(url); await p.waitForSelector('#view-today.active');
  const sync = async () => { await until(p, () => !window.__mandarin.rt.syncing); await p.evaluate(() => window.__mandarin.refreshAll(true)); await until(p, () => !window.__mandarin.rt.syncing); await sleep(300); };
  check(await until(p, () => !!JSON.parse(localStorage.getItem('mandarin.state.v1') || '{}').fromCitrus?.['cx-f1']), 'the note in the file comes in at the sync, without a tap');
  let s = await state(p); check(s.shiftLog['2026-11-15']?.note === 'From the file: steady shift.' && s.shiftLog['2026-11-15'].rating === 5 && s.fromCitrus['cx-f1'].s === 'done', 'it is on its shift with its mood');
  check(s.fromCitrus['cx-f2']?.s === 'ask' && !Object.keys(s.fromCitrus).some(k => /z9/.test(k)), 'the one without a shift waits; the item for another app is left alone');
  check(await until(p, () => /From Citrus: your note is on the shift of Sun 15\/11/.test(document.querySelector('#toasts')?.innerText || ''), 3000) || /A note from Citrus/.test(await p.locator('#view-today').innerText()), 'one quiet line says so');
  await sync(); await sync();
  s = await state(p); check(s.shiftLog['2026-11-15'].note === 'From the file: steady shift.', 'two more syncs: the words stand there once');
  const read = () => g.readJsonAt(['My Apps', 'hub', 'mandarin'], 'status.json');
  check(await (async () => { const t0 = Date.now(); while (Date.now() - t0 < 12000) { if (read()?.extra?.outbox?.taken?.f1) return true; await sleep(300); } return false; })(), 'status.json is written with what was taken');
  const st = read(), o = st.extra.outbox;
  check(o.contract === 1 && JSON.stringify(o.accepts) === '["shift-note"]' && o.taken.f1.s === 'done' && /\?do=open&id=cx-f1$/.test(o.taken.f1.url) && o.taken.f2.s === 'ask' && o.taken.f2.why === 'No shift on that day in Opus' && !o.taken.z9, `Citrus is told the outcome: ${JSON.stringify(o.taken)}`);
  check(!/steady shift|no shift that day/i.test(JSON.stringify(st)), 'and never the words of a note');
  check(JSON.stringify(g.readJsonAt(['My Apps', 'hub', 'citrus'], 'outbox.json').items.map(x => x.id)) === '["f1","f2","z9"]', 'Citrus’s own file is untouched');
  // by link while the same item stands in the file: saved without asking; a link that borrows the id with other words waits
  const f3 = item('f3', '2026-11-14', 'Typed in Citrus, opened by link.', 3), f4 = item('f4', '2026-11-11', 'The real words.');
  ob.content = Buffer.from(JSON.stringify(file(f1, f2, other, f3, f4))); ob.modifiedTime = new Date(Date.now() + 5000).toISOString();
  await p.goto(link(f3)); await p.waitForSelector('#view-today.active');
  check(await until(p, () => JSON.parse(localStorage.getItem('mandarin.state.v1') || '{}').shiftLog?.['2026-11-14']?.note === 'Typed in Citrus, opened by link.'), 'a link whose item is in Citrus’s file is saved at once');
  check(!(await p.locator('.sheet').count()), 'with no sheet to tap');
  await p.goto(link({ ...f4, data: { text: 'Other words under a borrowed id.' } })); await p.waitForSelector('#view-today.active');
  check(await until(p, () => /Nothing is saved until you tap Save/.test(document.querySelector('.sheet')?.innerText || '')), 'the same id with other words is shown and waits');
  check(!(await state(p)).shiftLog['2026-11-11'], 'and nothing of it is saved');
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`);
  await ctx.close();
}
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} outbox check(s) FAILED`); process.exit(1); }
console.log('All outbox screen checks pass');
