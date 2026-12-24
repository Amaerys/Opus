// 2.24: the folded corner really minimizes every card (the old check pressed two cards and missed the ones whose title sits inside
// a row), and the bar on Today calls the adult and the children's on-call side by side on an overtime shift, and only there.
// Made-up people and a made-up kit only. Run: node test/v224.mjs
import { chromium, serve, sleep, checker } from './helpers.mjs';
const { seedBig } = await import('./seed-big.mjs');
const K = await import('../docs/js/kit.js');
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
const ADULT = 'Sample Adultname-Long', CHILD = 'Sample Childname';

async function open({ ui = 'library', skin = '', width = 360, time = '2026-12-23T18:30:00+03:00', change = null } = {}) {
  const { state, ui: u } = seedBig({ ui: { ui, ...(skin ? { skin } : {}) } }); if (change) change(state);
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

// ───────── 1. every folded corner, on every screen, in every look
const VIEWS = [['today'], ['calendar'], ['team', 'Roster grid'], ['team', 'List'], ['team', 'With me'], ['month', 'Overview'], ['month', 'Swaps & covers'], ['month', 'Shift log'], ['career', 'Jobs'], ['career', 'Pay'], ['career', 'Licences'], ['career', 'Next job'], ['more']];
/** Press the corner of every card that has one; → { n, bad: [..] }. Closed = the title's own height, the lines that must not be missed, and the card's padding. */
const pressAll = (p) => p.evaluate(() => {
  const out = { n: 0, bad: [], names: [] };
  for (const c of document.querySelectorAll('section.view.active .card.can-fold')) {
    const b = c.querySelector(':scope > .fold-btn'), t = c.querySelector('.fold-title'), name = (t?.textContent || '').trim().slice(0, 28); if (!b || !t) { out.bad.push(`${name}: no corner or no title`); continue; }
    if (c.classList.contains('folded')) b.click();
    const h1 = c.getBoundingClientRect().height; b.click();
    const h2 = c.getBoundingClientRect().height, th = t.getBoundingClientRect().height, must = c.querySelector('.fold-must')?.getBoundingClientRect().height || 0;
    const shown = [...c.querySelectorAll('*')].filter(e => e.getClientRects().length && !e.closest('.fold-btn, .fold-must') && e !== t && !e.contains(t) && !t.contains(e));
    b.click(); const h3 = c.getBoundingClientRect().height; out.n++; out.names.push(name);
    if (h2 > th + must + 36) out.bad.push(`${name}: closed ${Math.round(h2)} px for a ${Math.round(th)} px title`);
    if (h1 > th + must + 60 && h2 > h1 - 16) out.bad.push(`${name}: ${Math.round(h1)} → ${Math.round(h2)} px, it did not shrink`);
    if (shown.length) out.bad.push(`${name}: ${shown.length} other thing(s) still show when closed, first <${shown[0].tagName.toLowerCase()} class="${shown[0].className}">`);
    if (Math.abs(h3 - h1) > 2) out.bad.push(`${name}: reopens at ${Math.round(h3)} px, was ${Math.round(h1)}`);
  }
  return out;
});
console.log('The folded corner minimizes every card');
for (const [ui, skin, width] of [['library', '', 360], ['library', '', 412], ['paper', 'v3', 360], ['paper', 'classic', 360], ['clean', '', 360], ['arcade', '', 360], ['mariam', '', 360], ['mariam', '', 412]]) {
  const { p, ctx, errors } = await open({ ui, skin, width }); let n = 0; const all = [], names = new Set();
  for (const [v, sub] of VIEWS) { await go(p, v, sub); if (v === 'more') await p.evaluate(() => document.querySelectorAll('#view-more .set-group').forEach(d => { d.open = true; })); const r = await pressAll(p); n += r.n; r.names.forEach(x => names.add(x)); all.push(...r.bad.map(b => `${v}${sub ? ' › ' + sub : ''}: ${b}`)); }
  check(n >= 20 && !all.length, `${ui}${skin ? ' ' + skin : ''} at ${width} px: all ${n} cards close to their title and open again${all.length ? ' — ' + all.slice(0, 4).join(' | ') : ''}`);
  if (ui === 'library' && width === 360) {
    check(names.has('Last schedule update'), 'the walk includes "Last schedule update", the card that did not fold in 2.23');
    await go(p, 'calendar'); const m = await p.evaluate(() => { const c = document.querySelector('#view-calendar .rc-card'), b = c.querySelector(':scope > .fold-btn'), h1 = c.getBoundingClientRect().height; b.click(); const r = { h1, h2: c.getBoundingClientRect().height, btn: !!c.querySelector('.btn')?.getClientRects().length, text: c.innerText.trim() }; b.click(); return r; });
    check(m.h2 < 60 && m.h2 < m.h1 - 40 && !m.btn && m.text === 'Last schedule update', `"Last schedule update" closes from ${Math.round(m.h1)} to ${Math.round(m.h2)} px: the title alone, no History button`);
  }
  check(!errors.length, `no page errors${errors.length ? ': ' + errors[0] : ''}`); await ctx.close();
}
{ // what must not be missed stays on a closed card
  const { p, ctx } = await open({ change: (s) => { for (const k of Object.keys(s.rotaChanges)) s.rotaChanges[k].seen = false; } });
  await go(p, 'calendar'); const m = await p.evaluate(() => { const c = document.querySelector('#view-calendar .rc-card.new'); if (!c) return null; const open = c.innerText; c.querySelector(':scope > .fold-btn').click(); return { open, closed: c.innerText.trim(), h: c.getBoundingClientRect().height, see: !!c.querySelector('.btn')?.getClientRects().length }; });
  check(m && /^Schedule updated\s+\S/.test(m.closed) && m.closed.length < m.open.length && !m.see && m.h < 110, `a schedule update you have not looked at stays readable on the closed card: "${m?.closed.replace(/\s+/g, ' ').slice(0, 70)}"`);
  await ctx.close();
}

// ───────── 2. the lists are found by what they are
console.log('On-call lists are found by what they are, never by position');
{ const { state } = seedBig(), both = K.barLists(state);
  check(both.em?.short === 'EM' && both.peds?.short === 'Pediatric EM', 'the adult list and the children\'s list are told apart by their own words');
  const kind = (short, title = '', match = []) => K.listKind({ short, title, match });
  check(kind('PEM') === 'peds' && kind('Peds') === 'peds' && kind('Children') === 'peds' && kind('Paediatric EM') === 'peds' && kind('EM', 'Emergency', ['pediatric']) === 'peds', 'PEM, Peds, Children, Paediatric EM and a list matched on "pediatric" are the children\'s');
  check(kind('EM') === 'em' && kind('ER') === 'em' && kind('Adult EM') === 'em' && kind('On call', 'Emergency') === 'em', 'EM, ER, Adult EM and "Emergency" are the adult list');
  check(kind('Ortho') === '' && kind('Speedy') === '' && kind('Emerald') === '', 'a list that is neither (Ortho) is never shown as EM or Peds');
  const flip = structuredClone(state); flip.kit['oncall:kids'].order = -5; flip.kit['oncall:em'].order = 9; const f = K.barLists(flip);
  check(K.all(flip, 'oncall')[0].short === 'Pediatric EM' && f.em?.short === 'EM' && f.peds?.short === 'Pediatric EM', 'with the children\'s list first in the kit, EM is still the adult list');
  const noEm = structuredClone(state); delete noEm.kit['oncall:em']; check(K.barLists(noEm).em === null && K.barLists(noEm).peds, 'a kit with only a children\'s list has no adult on-call, not the children\'s doctor in its place');
  check(K.fsedCovers({ place: 'Six Flags', clinic: 'Main' }) && K.fsedCovers({ place: 'Qiddiya', clinic: 'Aqua Arabia' }) && K.fsedCovers({ site: 'Six Flags clinic' }) && !K.fsedCovers({ place: 'Qeddiyah', clinic: 'Alhessn' }) && !K.fsedCovers({ place: 'Brand New Arena' }), 'Six Flags and Aqua Arabia are FSED\'s to cover; Alhessn and a site the app does not know are not');
}

// ───────── 3. the bar on Today
const bar = (p) => p.evaluate(() => { const c = document.querySelector('#view-today .kit-card'), s = c?.querySelector('.kit-strip'); if (!s) return { card: !!c, text: c?.innerText || '' }; const r = s.getBoundingClientRect(), kids = [...s.children].map(k => { const b = k.getBoundingClientRect(); return { tag: k.tagName, top: Math.round(b.top - r.top), w: Math.round(b.width), h: Math.round(b.height), text: k.innerText.replace(/\s+/g, ' ').trim(), aria: k.getAttribute('aria-label') || '', href: k.getAttribute('href') || '' }; });
  return { card: true, h: Math.round(r.height), oneRow: kids.every(k => k.top === kids[0].top), fits: s.scrollWidth <= s.clientWidth + 1 && r.right <= innerWidth, kids, text: c.innerText, tels: [...c.querySelectorAll('a[href^="tel:"]')].map(a => a.getAttribute('aria-label')) }; });
console.log('The bar on Today: EM and Peds side by side on overtime');
let hEmOnly = 0;
{ const { p, ctx } = await open({ change: (s) => { delete s.kit['oncall:kids']; s.kit['oncall:em'].rows[0].p.s1.n = 'Dr. Sample Adultname-Long Withmore'; } }); const b = await bar(p); hEmOnly = b.h; await ctx.close(); }
for (const [ui, skin, width] of [['library', '', 360], ['library', '', 412], ['paper', 'v3', 360], ['paper', 'classic', 360], ['clean', '', 360], ['arcade', '', 360], ['mariam', '', 360]]) {
  const { p, ctx, errors } = await open({ ui, skin, width }), b = await bar(p), em = b.kids?.find(k => /EM on call/.test(k.aria)), pe = b.kids?.find(k => /Pediatric EM on call/.test(k.aria));
  check(b.oneRow && b.fits && b.h <= 48 && b.kids.length === 4, `${ui}${skin ? ' ' + skin : ''} at ${width} px: Transfer, EM, Peds and Map in one row, ${b.h} px high, nothing off the edge`);
  if (ui === 'library' && width === 360) {
    check(b.h <= hEmOnly, `the bar with Peds is no taller than with EM alone (${b.h} px against ${hEmOnly} px)`);
    check(em?.tag === 'A' && em.href.startsWith('tel:') && em.aria === `Call Dr. ${ADULT}, EM on call` && /^EM Sample/.test(em.text), `EM calls the adult on-call: "${em?.aria}"`);
    check(pe?.tag === 'A' && pe.href.startsWith('tel:') && pe.aria === `Call Dr. ${CHILD}, Pediatric EM on call` && /^Peds Sample/.test(pe.text), `Peds calls the children's on-call: "${pe?.aria}"`);
    check(em.href !== pe.href && em.w >= 72 && pe.w >= 72 && em.h >= 44 && b.kids.every(k => k.w >= 40 && k.h >= 44), `each button is big enough to press: ${b.kids.map(k => `${k.w}×${k.h}`).join(', ')}`);
    check(b.kids[3].aria === 'Map' && b.kids[0].text === 'Transfer', 'the map button keeps its name for a screen reader');
  }
  check(!errors.length, `no page errors${errors.length ? ': ' + errors[0] : ''}`); await ctx.close();
}
{ // the children's list first in the kit
  const { p, ctx } = await open({ change: (s) => { s.kit['oncall:kids'].order = -5; s.kit['oncall:em'].order = 9; } }), b = await bar(p);
  check(b.kids.find(k => k.text.startsWith('EM'))?.aria.includes(ADULT) && b.kids.find(k => k.text.startsWith('Peds'))?.aria.includes(CHILD), 'with the children\'s list first in the kit, EM still calls the adult doctor and Peds the children\'s');
  await ctx.close(); }
{ // an overtime site the app has never heard of
  const { p, ctx } = await open({ change: (s) => { s.settings.fieldGuide = { NX: { place: 'Brand New Arena', clinic: '', start: '08:00', end: '20:00' } }; s.field['2026-12-23'] = { code: 'NX', at: 1 }; } }), b = await bar(p);
  check(/Brand New Arena/.test(b.text) && b.tels?.some(t => t.includes(ADULT)) && b.tels?.some(t => t.includes(CHILD)) && b.oneRow && b.h <= 48, 'an overtime site the app does not know (no zone, no pin) shows EM and Peds all the same');
  await ctx.close(); }
{ // the children's list has ended: the 30th, the list stops on the 25th
  const { p, ctx } = await open({ time: '2026-12-30T10:00:00+03:00' }), b = await bar(p), pe = b.kids?.find(k => k.text.startsWith('Peds'));
  check(pe?.tag === 'BUTTON' && /list ended/.test(pe.text) && !b.text.includes('Childname') && !b.tels.some(t => /Child/.test(t)) && /has ended, no name to call/.test(pe.aria), `an ended children's list says so and shows no name: "${pe?.text}"`);
  check(b.tels.some(t => t.includes(ADULT)) && b.oneRow && b.h <= 48, 'the adult on-call beside it still calls, same row and height');
  await pe && p.evaluate(() => [...document.querySelectorAll('#view-today .kit-strip button')].find(k => /Peds/.test(k.innerText)).click()); await sleep(350);
  const kit = await p.evaluate(() => document.querySelector('section.view.active')?.innerText || '');
  check(/Pediatric EM on call/.test(kit) && /This list ended on/.test(kit) && !kit.includes('Childname'), 'pressing it opens the kit, which says the list ended and offers no old name');
  await ctx.close(); }
{ // no children's list at all
  const { p, ctx } = await open({ change: (s) => { delete s.kit['oncall:kids']; } }), b = await bar(p), pe = b.kids?.find(k => k.text.startsWith('Peds'));
  check(pe?.tag === 'BUTTON' && /no list/.test(pe.text) && b.kids.length === 4 && b.oneRow, `a kit without a children's list says "${pe?.text}"`);
  await ctx.close(); }
{ // a list that is neither must not stand in
  const { p, ctx } = await open({ change: (s) => { const l = s.kit['oncall:em']; l.short = 'Ortho'; l.title = 'Orthopaedics'; l.match = ['ortho']; delete s.kit['oncall:kids']; } }), b = await bar(p);
  check(b.card && !b.tels?.length && !b.text.includes('Adultname'), 'a kit whose only list is another specialty shows no name as EM or Peds on the bar');
  await ctx.close(); }

// ───────── 4. where the overtime on-call must never show
console.log('Overtime on-call only on overtime shifts; the park clinics are FSED\'s');
const SPEC = /Spec \w+ [\w-]+/;
const park = (s) => { s.settings.fieldGuide = { SFX: { place: 'Six Flags', clinic: 'Clinic', start: '08:00', end: '20:00' } }; s.field['2026-12-23'] = { code: 'SFX', at: 1 }; };
{ const { p, ctx, errors } = await open({ change: park }), b = await bar(p), f = b.kids?.find(k => /FSED on call/.test(k.aria));
  check(b.card && !b.tels.length && !b.text.includes('Adultname') && !b.text.includes('Childname') && !b.kids.some(k => /^(EM|Peds)\b/.test(k.text)), 'overtime at Six Flags: no overtime on-call name or number on the bar');
  check(f && SPEC.test(f.aria) && b.oneRow && b.h <= 48, `it shows FSED on call from the FSED rota in Opus instead: "${f?.aria}"`);
  await p.evaluate(() => document.querySelector('#view-today .kit-card .row .btn').click()); await sleep(350);
  const k = await p.evaluate(() => { const v = document.querySelector('section.view.active'), vis = [...v.querySelectorAll('.kit-name')].filter(e => e.checkVisibility({ contentVisibilityAuto: true })).map(e => e.textContent); return { text: v.innerText, vis, fold: v.querySelector('details.kit-fold > summary')?.textContent || '', open: !!v.querySelector('details.kit-fold[open]') }; });
  check(/covered by FSED on call/.test(k.text) && !k.vis.some(n => /Adultname|Childname|Sample Two/.test(n)) && k.vis.some(n => SPEC.test(n)), 'the kit screen says FSED covers it and lists who the rota has in, with no overtime on-call name in sight');
  check(/Overtime on-call lists: not for this site/.test(k.text), 'the overtime lists stay reachable there, folded under "not for this site"');
  check(!errors.length, `no page errors${errors.length ? ': ' + errors[0] : ''}`); await ctx.close(); }
{ const { p, ctx } = await open({ change: (s) => { park(s); for (const k of Object.keys(s.rotas)) if (s.rotas[k].unitKind === 'fsed') delete s.rotas[k]; } }), b = await bar(p), f = b.kids?.find(k => /FSED on call/.test(k.aria));
  check(f && /rota not in Opus/.test(f.text) && !b.tels.length && !/Adultname|Childname/.test(b.text), `without an FSED rota it shows no name rather than a wrong one: "${f?.text}"`);
  await ctx.close(); }
{ const { p, ctx } = await open({ change: (s) => { s.settings.fieldGuide = { AQX: { place: 'Aqua Arabia', clinic: '', start: '08:00', end: '20:00' } }; s.field['2026-12-23'] = { code: 'AQX', at: 1 }; } }), b = await bar(p);
  check(b.card && !b.tels.length && !/Adultname|Childname/.test(b.text) && b.kids.some(k => /FSED on call/.test(k.aria)), 'overtime at Aqua Arabia: the same, FSED on call and no overtime name');
  await ctx.close(); }
{ // a rota shift running, the next overtime tomorrow morning: the 22nd, 15:00
  const { p, ctx } = await open({ time: '2026-12-22T15:00:00+03:00' }), t = await p.evaluate(() => ({ text: document.querySelector('#view-today').innerText, tels: [...document.querySelectorAll('#view-today a[href^="tel:"]')].length, strip: !!document.querySelector('#view-today .kit-strip') }));
  check(!t.strip && !t.tels && !/Adultname|Childname/.test(t.text), 'on a rota shift (a village) Today shows no overtime on-call name and no bar, even with overtime tomorrow');
  await p.evaluate(() => document.querySelector('#view-today .kit-card .row .btn')?.click()); await sleep(350);
  const k = await p.evaluate(() => document.querySelector('section.view.active')?.innerText || '');
  check(/You are on a rota shift now, not overtime/.test(k) && /for overtime shifts only/.test(k), 'the kit, opened during a rota shift, says its lists are for overtime shifts only');
  await ctx.close(); }
{ // a rota shift at Six Flags
  const { p, ctx } = await open({ time: '2026-12-22T15:00:00+03:00', change: (s) => { for (const r of Object.values(s.rotas)) if (r.unitKind === 'gp') { r.legend.D3.desc = 'Six Flags clinic'; r.legendList.find(x => x.code === 'D3').desc = 'Six Flags clinic 08:00-20:00'; } } });
  const t = await p.evaluate(() => ({ text: document.querySelector('#view-today').innerText, tels: [...document.querySelectorAll('#view-today a[href^="tel:"]')].length }));
  check(/Six Flags/.test(t.text) && !t.tels && !/Adultname|Childname/.test(t.text), 'a rota shift at Six Flags: Today shows no overtime on-call name');
  await p.evaluate(() => document.querySelector('#view-today .kit-card .row .btn')?.click()); await sleep(350);
  const k = await p.evaluate(() => { const v = document.querySelector('section.view.active'); return { text: v.innerText, first: v.querySelector('.kit-body .card .title')?.textContent || '', pos: [...v.querySelectorAll('.kit-body > .card')].findIndex(c => c.classList.contains('kit-fsed')) }; });
  check(/rota shift at a park clinic now\. FSED on call covers it/.test(k.text) && SPEC.test(k.text) && k.pos >= 0, 'the kit, opened there, puts FSED on call first and says the overtime lists do not apply');
  await ctx.close(); }
{ // a colleague with the app: no kit, nothing of it
  const { p, ctx } = await open({ change: (s) => { s.kit = {}; s.field = {}; s.settings.family = false; } }), t = await p.evaluate(() => ({ kit: !!document.querySelector('.kit-card'), text: document.body.innerText }));
  check(!t.kit && !/on call list|Shift kit|Peds\b/.test(t.text), 'someone with no kit and no overtime sees no bar and no word about it');
  await ctx.close(); }

// ───────── 5. a text box opens with the text that was saved in it
console.log('Saved text is in its box when the box opens');
{ const { p, ctx, errors } = await open({ change: (s) => { s.reviews = { '2026-12-18': { week: { start: '2026-12-18', end: '2026-12-24' }, headline: 'A made-up week', sections: [], focus: [], answers: [], needsYou: [], full: [], followUps: [], seen: true } }; s.settings.loopNote = { '2026-12-18': 'A made-up question for the week?' }; s.settings.labor = { ...(s.settings.labor || {}), holidays: ['2027-03-10', '2027-03-11'] }; } });
  check(await p.evaluate(async () => { const { h } = await import('./js/util.js'); const t = h('textarea', { rows: 2, value: 'kept' }), i = h('input', { value: 'kept too' }); return t.value === 'kept' && i.value === 'kept too' && h('textarea', {}, 'child text').value === 'child text'; }), 'a text box made with a value holds it, like one made with its text inside');
  await go(p, 'month', 'Overview');
  const q = await p.evaluate(() => [document.querySelectorAll('.review-card').length, JSON.parse(localStorage.getItem('mandarin.state.v1')).reviews['2026-12-18']?.headline]);
  check(q[0] === 0 && q[1] === 'A made-up week', `the weekly review is gone from the page and still in the data: ${q}`);
  await p.evaluate(() => [...document.querySelectorAll('#view-month button')].find(b => /Details & settings/.test(b.textContent))?.click()); await sleep(350);
  const hol = await p.evaluate(() => { const f = [...document.querySelectorAll('.sheet .field')].find(x => /Extra public holidays/.test(x.textContent)); f?.closest('details')?.setAttribute('open', ''); return f?.querySelector('textarea')?.value ?? null; });
  check(hol === '2027-03-10\n2027-03-11', `the extra public holidays open with the saved dates: ${JSON.stringify(hol)}`);
  // adding one date keeps the two that were there
  const kept = await p.evaluate(() => { const f = [...document.querySelectorAll('.sheet .field')].find(x => /Extra public holidays/.test(x.textContent)), t = f.querySelector('textarea'); t.value += '\n2027-05-27'; t.dispatchEvent(new Event('change', { bubbles: true })); return JSON.parse(localStorage.getItem('mandarin.state.v1')).settings.labor.holidays; });
  check(kept?.length === 3 && kept.includes('2027-03-10') && kept.includes('2027-05-27'), `adding a date keeps the dates already there: ${kept}`);
  await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(b => b.remove())); await sleep(400);
  check(!errors.length, `no page errors${errors.length ? ': ' + errors[0] : ''}`); await ctx.close(); }

await browser.close(); server.close();
console.log(bad() ? `\n${bad()} check(s) failed` : '\nAll 2.24 checks pass');
process.exit(bad() ? 1 : 0);
