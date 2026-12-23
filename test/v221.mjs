// 2.21: colour = place on Today's card, the kit as one row under an overtime day, the code list behind a "?" by the month,
// Settings in four groups that search still reaches, line icons instead of emoji on buttons, and today's date readable in
// every look. Made-up people and a made-up kit only. Run: node test/v221.mjs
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
const pack = { format: 'opus-shift-kit', id: 'test-221', title: 'Kit', records: {
  'oncall:em': { type: 'oncall', title: 'EM', short: 'EM', match: ['emergency'], slots: [{ id: 's1', label: '1st', first: true }], rows: [{ from: '2026-11-01', to: '2026-11-30', p: { s1: P('Dr. Sample One', 5) } }] },
  'oncall:kids': { type: 'oncall', title: 'Children', short: 'Children', match: ['pediatric'], slots: [{ id: 's1', label: '1st', first: true }], rows: [{ from: '2026-11-01', to: '2026-11-30', p: { s1: P('Dr. Sample Five', 11) } }] },
  'contact:lead': { type: 'contact', name: 'Dr. Sample Lead', phone: '+966 50 000 0021', group: 'lead' },
  'zone:qd': { type: 'zone', name: 'Fort', codes: ['qd'], pins: [{ label: 'Fort gate', url: 'https://maps.google.com/?q=1,2' }] } } };
let seed = { app: 'mandarin', updatedAt: 1, me: { id: '1', name: 'Dr Test Me' }, rotas: { [gp.id]: gp }, field: { '2026-11-21': { code: 'QD', at: 1 } }, migrated: { from: 'skipped', at: 1 }, settings: { family: true, custom: { preset: 'everything' } } };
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

// --- 1. colour = place on Today's card, the dial and the progress line
{ const { p, errors } = await open();
  const r = await p.evaluate(() => { const hero = document.querySelector('#view-today .card.hero'), tile = document.querySelector('#view-today .week .wd.today'), cs = (e, v) => getComputedStyle(e).getPropertyValue(v).trim();
    return { cls: hero.className, heroPl: cs(hero, '--pl'), tilePl: cs(tile, '--pl'), bar: getComputedStyle(hero.querySelector('.sp-bar i')).backgroundColor, arc: getComputedStyle(hero.querySelector('.dial-shift')).stroke, arcCls: hero.querySelector('.dial-shift').getAttribute('class') }; });
  check(/\bhp\b/.test(r.cls) && /pl-lpv/.test(r.cls), `Today's card carries its place (${r.cls.replace(/\s+/g, ' ')})`);
  check(r.heroPl && r.heroPl === r.tilePl, `the card and today's tile share one colour (${r.heroPl})`);
  check(r.bar === r.arc && /pl-lpv/.test(r.arcCls), `the progress line and the dial's arc are the place's colour (${r.bar})`);
  check(!errors.length, `no page errors on Today (${errors[0] || 'none'})`);
  await p.context().close(); }

// --- 2. an overtime day: your day first, then the kit as one row
{ const { p, errors } = await open({ time: '2026-11-21T10:00:00+03:00' });
  const r = await p.evaluate(() => { const cards = [...document.querySelectorAll('#view-today .card')], hero = cards.findIndex(c => c.classList.contains('hero')), kit = cards.findIndex(c => c.classList.contains('kit-card')), row = document.querySelector('.kit-strip');
    return { hero, kit, heroCls: cards[hero]?.className || '', n: row ? row.children.length : 0, words: row ? [...row.children].map(c => c.textContent.trim()) : [], tel: row?.querySelector('a.kit-oc')?.getAttribute('href') || '', open: !!document.querySelector('.kit-card .row .btn'), h: row ? row.getBoundingClientRect().height : 0, tiles: document.querySelectorAll('.kit-tile').length }; });
  check(r.hero >= 0 && r.kit > r.hero, `on an overtime day the day card comes first, the kit under it (${r.hero}, ${r.kit})`);
  check(/pl-ot/.test(r.heroCls), 'the overtime card takes the overtime colour');
  check(r.n === 4 && /Transfer/.test(r.words[0]) && /^EM/.test(r.words[1]) && /^Peds/.test(r.words[2]) && r.open,   // 2.24: EM and Peds side by side, the map as its pin
    `the kit is one row: ${r.words.join(' | ')}, with Open`);
  check(/^tel:/.test(r.tel) && r.tiles === 0 && r.h <= 72, `the on-call button calls, and the row is ${Math.round(r.h)} px high`);
  await p.click('.kit-card .row .btn'); await sleep(400);
  const inside = await p.evaluate(() => document.querySelector('#view-kit')?.innerText || '');
  check(/Sample Five/.test(inside) && /Sample Lead/.test(inside), 'the children’s on-call and the lead are one tap away under Open');
  check(!errors.length, `no page errors on an overtime day (${errors[0] || 'none'})`);
  await p.context().close(); }

// --- 3. Calendar: the code list waits behind the "?" by the month; today's date reads in every look
for (const [ui, skin] of [['paper', ''], ['paper', 'classic'], ['clean', ''], ['arcade', ''], ['library', ''], ['mariam', '']]) {
  const { p, errors } = await open({ ui, skin }); await tab(p, 'calendar');
  const name = `${ui}${skin ? ' ' + skin : ''}`, c = await contrastOf(p, '#view-calendar .cal .day.today .n');
  check(c >= 4.5, `${name}: today's date reads on its tile (${c?.toFixed(2)}:1)`);
  if (ui === 'paper' && !skin) {
    const r = await p.evaluate(() => ({ card: [...document.querySelectorAll('#view-calendar .card .title')].some(t => /shift codes/i.test(t.textContent)), rows: document.querySelectorAll('#view-calendar .lg-row').length, q: !!document.querySelector('#view-calendar .cal-month .hint'), key: document.querySelectorAll('#view-calendar .cal-key .chip.pl').length }));
    check(!r.card && r.rows === 0 && r.q, 'the Shift codes card is gone from the page, a "?" sits by the month');
    check(r.key >= 2, `the small place legend stays (${r.key} places)`);
    await p.click('#view-calendar .cal-month .hint'); await sleep(300);
    const s = await p.evaluate(() => ({ rows: document.querySelectorAll('.sheet .lg-row').length, title: document.querySelector('.sheet h2')?.textContent }));
    check(s.rows >= 3 && s.title === 'Shift codes', `the "?" opens the code list (${s.rows} rows)`);
  }
  check(!errors.length, `${name}: no page errors in Calendar (${errors[0] || 'none'})`);
  await p.context().close(); }

// --- 4. Settings: four groups, nothing lost, and search reaches each setting
{ const { p, errors } = await open(); await p.click('#btnMore'); await sleep(300);
  const r = await p.evaluate(() => ({ groups: [...document.querySelectorAll('#view-more .set-group > summary b')].map(b => b.textContent), titles: [...document.querySelectorAll('#view-more .card .title')].map(t => t.textContent), open: [...document.querySelectorAll('#view-more .set-group[open]')].map(d => d.id), h: document.documentElement.scrollHeight }));
  check(r.groups.join(', ') === 'Look, My rota, Cards and tabs, Backup', `four groups: ${r.groups.join(', ')}`);
  const want = ['Interface on this device', 'Tools', 'Customise', 'Share Opus with a colleague', 'Google', 'Me', 'Licences', 'Shifts on your calendar', 'Your apps', 'Diagnostics', 'Backup and data'];
  const lost = want.filter(w => !r.titles.includes(w)); check(!lost.length, `no card was lost (${lost.join(', ') || 'all ' + want.length + ' are there'})`);
  const inner = await p.evaluate(() => ({ commute: !!document.querySelector('#set-rota [aria-label^="Commute to"]'), tabs: !!document.querySelector('#set-cards [aria-label="Open on"]'), text: !!document.querySelector('#set-look [aria-label="Text size normal"]'), erase: [...document.querySelectorAll('#set-backup button')].some(b => /Erase this device/.test(b.textContent)) }));
  check(inner.commute && inner.tabs && inner.text && inner.erase, 'commute minutes sit in My rota, tabs in Cards and tabs, text size in Look, erase in Backup');
  check(r.open.join() === 'set-look' && r.h < 1500, `only Look starts open, and the page is ${r.h} px long`);
  for (const [q, label, group] of [['text size', 'Text size', 'set-look'], ['alarm', 'Shifts on your calendar, alarm before a shift', 'set-rota'], ['commute', 'Commute minutes to each site', 'set-rota'], ['licence', 'Licences and their expiry dates', 'set-rota'], ['tabs', 'Tabs: order, hide, start tab', 'set-cards'], ['tools', 'Tools: how much Opus shows', 'set-cards'], ['backup', 'Backup, restore and erase', 'set-backup'], ['google', 'Google sign-in and sync', 'set-backup'], ['diagnostics', 'Diagnostics and version', 'set-backup'], ['look', 'Look of the app', 'set-look']]) {
    await tab(p, 'today'); await p.click('#btnSearch'); await sleep(150); await p.fill('.search input', q); await sleep(200);
    const hit = await p.evaluate((l) => { const it = [...document.querySelectorAll('.search .item')].find(i => i.querySelector('.name')?.textContent === l); if (!it) return false; it.click(); return true; }, label); await sleep(350);
    const at = await p.evaluate(() => ({ view: document.querySelector('section.view.active')?.id, open: [...document.querySelectorAll('#view-more .set-group[open]')].map(d => d.id).join() }));
    check(hit && at.view === 'view-more' && at.open === group, `search "${q}" opens ${group.replace('set-', 'Settings › ')}`);
    if (!hit) await p.keyboard.press('Escape');
  }
  check(!errors.length, `no page errors in Settings (${errors[0] || 'none'})`);
  await p.context().close(); }

// --- 5. no emoji on buttons (the five faces of the shift log stay)
{ const { p, errors } = await open(); const found = [];
  const scan = (where) => p.evaluate((w) => { const re = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{2604}\u{2607}-\u{26FF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}]/u; return [...document.querySelectorAll('section.view.active button, section.view.active a.btn, section.view.active label.btn, .sheet button')].filter(b => !b.closest('.sl-faces, .mood-row, .rate-row, [class*="face"]') && !/^[\u2190-\u2193]$/.test(b.textContent.trim()) && re.test(b.textContent)).map(b => `${w}: ${b.textContent.trim().slice(0, 30)}`); }, where);
  for (const v of ['today', 'calendar', 'team', 'month', 'career']) { await tab(p, v); found.push(...await scan(v)); }
  await p.click('#btnMore'); await sleep(300); await p.evaluate(() => document.querySelectorAll('#view-more .set-group').forEach(d => { d.open = true; })); found.push(...await scan('settings'));
  check(!found.length, `no emoji left on a button (${found.slice(0, 4).join('; ') || 'none'})`);
  const ic = await p.evaluate(() => document.querySelectorAll('#view-more .btn svg.ic').length); check(ic >= 4, `Settings buttons carry line icons (${ic})`);
  check(!errors.length, `no page errors while walking the tabs (${errors[0] || 'none'})`);
  await p.context().close(); }

await browser.close(); server.close();
console.log(bad() ? `${bad()} FAILED` : 'v221: all passed'); process.exit(bad() ? 1 : 0);
