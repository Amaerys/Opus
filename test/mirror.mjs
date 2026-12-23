// Two things only a real browser shows (2.8.0): the shift mirror in Google Calendar over a month's edge, with overtime, and a file
// shared from WhatsApp (share_target POST) reaching the import. Made-up people, in-memory Google. Run: node test/mirror.mjs
import { chromium, serve, sleep, checker } from './helpers.mjs';
import { createFakeGoogle } from './fake-google.mjs';
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const legend = { D1: { code: 'D1', desc: 'Upper Village', hours: hrs(540, 1260) }, N1: { code: 'N1', desc: 'Upper Village', hours: hrs(1260, 540, 1) } };
const rota = (y, m, days) => ({ id: `gp-${y}-${String(m).padStart(2, '0')}`, unit: 'GP', unitKind: 'gp', year: y, month: m, daysInMonth: 31, legend, legendList: [], people: [{ name: 'Dr Test Me', id: '1', days }, { name: 'Dr Ann Able', id: '2', days: { 1: 'D1' } }], importedAt: '2026-12-20T00:00:00Z' });
const dec = rota(2026, 12, { 28: 'D1', 31: 'N1' }), jan = rota(2027, 1, { 1: 'D1', 2: 'D1' });
// January first on purpose: until 2.8.0 December's turn came last and deleted the shift on the 1st
const seed = { app: 'mandarin', updatedAt: 5, me: { id: '1', name: 'Dr Test Me' }, rotas: { [jan.id]: jan, [dec.id]: dec }, field: { '2026-12-30': { code: 'QD', at: 1 }, '2027-02-03': { code: 'QD', at: 1 } }, settings: { pushShifts: true }, migrated: { from: 'skipped', at: 1 }, google: { connected: true } };
const g = createFakeGoogle(); g.path(['My Apps', 'hub', 'mandarin']);
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' }); await g.attach(ctx);
const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' })); await p.clock.install({ time: new Date('2026-12-28T08:00:00+03:00') });
await p.addInitScript((st) => { if (localStorage.getItem('t')) return; localStorage.setItem('t', '1'); localStorage.setItem('mandarin.google', JSON.stringify({ access_token: 'tok', exp: Date.now() + 3600e3, email: 'tester@example.com' })); localStorage.setItem('mandarin.state.v1', JSON.stringify(st)); }, seed);
await p.goto(url); await p.waitForSelector('.view.active');
const idle = async () => { for (let i = 0; i < 100; i++) { await sleep(150); if (!(await p.evaluate(() => window.__mandarin.rt.syncing))) return; } };
const sync = async () => { await idle(); await p.evaluate(() => { window.__mandarin.refreshAll(true); }); await sleep(300); await idle(); };
const cal = () => [...g.calendars.values()].find(c => c.summary === 'Opus Shifts'), starts = () => [...(cal()?.events.values() || [])].map(e => `${e.summary.split(' ')[0]} ${new Date(e.start.dateTime).toLocaleString('sv-SE', { timeZone: 'Asia/Riyadh' }).slice(0, 16)}`).sort();
const want = ['D1 2026-12-28 09:00', 'D1 2027-01-01 09:00', 'D1 2027-01-02 09:00', 'N1 2026-12-31 21:00', 'QD 2026-12-30 08:00', 'QD 2027-02-03 08:00'];
await sync(); check(JSON.stringify(starts()) === JSON.stringify(want), `every shift is mirrored, the 1st and the overtime in a month with no rota included: ${starts().join(', ')}`);
const ids = [...cal().events.keys()].join(); await sync(); check([...cal().events.keys()].join() === ids, 'a second sync deletes and creates nothing');
await p.evaluate(() => { const s = window.__mandarin.store; s.update(x => { const field = { ...x.field }; delete field['2027-02-03']; return { ...x, field, deleted: { ...x.deleted, 'field:2027-02-03': Date.now() } }; }); });
await sync(); check(!starts().some(x => x.includes('2027-02')), 'removing the only overtime shift of a month takes it off the calendar');
check(!errors.length, `no page errors ${errors.join(' | ')}`); await ctx.close();

console.log('a file shared from WhatsApp');
const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' }), q = await c2.newPage();
await q.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' })); await q.goto(new URL('./', url).href); await q.waitForSelector('.view.active');
await q.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise(r => setTimeout(r, 100)); });
await q.evaluate(() => { const f = Object.assign(document.createElement('form'), { method: 'post', enctype: 'multipart/form-data', action: './share' }), i = Object.assign(document.createElement('input'), { type: 'file', name: 'files', id: 'shf' }); f.append(i); document.body.append(f); });
await q.setInputFiles('#shf', { name: '1-January GP Rota.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('not a real sheet') });
await Promise.all([q.waitForNavigation(), q.evaluate(() => document.querySelector('#shf').form.submit())]);
let said = ''; for (let i = 0; i < 40 && !said; i++) { await sleep(150); said = await q.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).find(t => t.includes('1-January GP Rota.xlsx')) || ''); }
check(!!said, `the shared file reaches the import, with its own name (a broken one is refused by name): “${said}”`); check(/#calendar$/.test(q.url()), 'and Opus is on the Calendar');
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} FAILED`); process.exit(1); } else console.log('all passed');
