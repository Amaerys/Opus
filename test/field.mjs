// Overtime (field medicine): the second schedule beside the ER rota, on synthetic data with made-up people. Run: node test/field.mjs
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.location = { href: 'https://x/' };
globalThis.localStorage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), get length() { return mem.size; }, key: (i) => [...mem.keys()][i] };
const Z = await import('../docs/js/zones.js'), PLC = await import('../docs/js/places.js'), FM = await import('../docs/js/field.js'), M = await import('../docs/js/model.js'), HUB = await import('../docs/js/hub.js'), ICS = await import('../docs/js/ics.js');
const IN = await import('../docs/js/inbox.js'), ST = await import('../docs/js/store.js'), CP = await import('../docs/js/cloudparts.js'), L = await import('../docs/js/labor.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 3).join('\n     ')); } };

const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const dayRow = { code: 'D1', desc: 'Upper Village', hoursText: '9:00-21:00', hours: hrs(540, 1260), raw: 'Upper Village' }, nRow = { code: 'N1', desc: 'Upper Village', hoursText: '21:00-9:00', hours: hrs(1260, 540, 1), raw: 'Upper Village' };
const days = (f) => Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, f(i + 1)]).filter(([, v]) => v));
const gp = { id: 'gp-2026-12', unitKind: 'gp', year: 2026, month: 12, daysInMonth: 31, legend: { D1: dayRow, N1: nRow, D: dayRow, N: nRow }, legendList: [],
  people: [{ name: 'Dr. Test Me', id: '1', days: days(d => [21, 22, 26].includes(d) ? 'D1' : '') }, { name: 'Dr. Bo Bright', id: '2', days: days(() => 'D1') }] };
const base = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { [gp.id]: gp }, settings: {}, swaps: {}, field: {}, shiftLog: {}, favs: {}, deleted: {} };
const D = (d) => new Date(2026, 11, d);
const withOt = FM.set(FM.set(FM.set(base, '2026-12-23', 'QD'), '2026-12-24', 'QD'), '2026-12-30', 'QD');

await t('the code guide: 20 codes, hours as the sheet gives them, shifts past midnight are overnight', () => {
  const g = Object.fromEntries(FM.guide({}).map(x => [x.code, x.hours.durationMin / 60]));
  assert.equal(Object.keys(g).length, 20);
  assert.deepEqual([g.BL, g['BL-M'], g.BW, g['BW-S'], g['BJ-M'], g['BJ-E'], g.TR, g['ZL-M'], g['ZL-E'], g.QD, g.ZO, g.GR, g.WD, g.PS, g.Zu, g.UFC], [12, 12, 11, 11, 8, 10, 10, 8, 10, 12, 10, 11, 10, 8, 12, 10]);
  const ps = FM.shiftOf('PS'); assert.equal(ps.hours.overnight, true); assert.equal(ps.hours.end, 0);
  assert.equal(FM.guideLine(FM.guide({}).find(x => x.code === 'QD')), 'QD · Qeddiyah · Alhessn · 08:00–20:00 · 12h');
});
await t('a starred cell keeps its stars and takes the code’s hours; an unknown code is work with no hours', () => {
  const s = FM.shiftOf('zl-e**'); assert.equal(s.code, 'ZL-E'); assert.equal(s.marks, '**'); assert.equal(s.hours.durationMin, 600); assert.equal(s.label, 'Overtime · Zallal · Evening');
  const u = FM.shiftOf('XX'); assert.equal(u.kind, 'work'); assert.equal(u.hours, null);
  const e = FM.fieldOn(FM.set(base, '2026-12-05', 'XX'), D(5)); assert.equal(e.window, null); assert.equal(M.myDay(FM.set(base, '2026-12-05', 'XX'), D(5)).today, null, 'no hours: never a shift with a null window');
});
await t('screens name the place, never the sheet’s code: every code of the guide, an unknown one, a code given to another place', () => {
  const z = (c, s = {}) => Z.zoneOf(FM.shiftOf(c, s));
  assert.deepEqual(z('QD'), { id: 'hessn', short: 'Hessn', name: 'Alhessn', sub: 'Qeddiyah', icon: 'fort' }); assert.equal(FM.shiftOf('QD', {}).label, 'Overtime · Alhessn'); assert.equal(FM.shiftOf('QD', {}).out, 'Overtime · Qeddiyah · Alhessn');
  for (const g of FM.guide({})) { const x = z(g.code); assert.ok(x.short && x.short.length <= 7 && x.name && PLC.hasIcon(x.icon), g.code); }
  assert.equal(z('BW-A').short, 'America'); assert.equal(z('BW').short, 'World'); assert.deepEqual([z('XQ').short, z('XQ').icon], ['XQ', '']);
  const moved = { settings: { fieldGuide: { QD: { place: 'Arena', clinic: 'Gate 2', start: '08:00', end: '20:00' } } } }; assert.deepEqual([z('QD', moved).short, z('QD', moved).icon], ['Arena', '']);
  assert.equal(HUB.dayOut(withOt, D(23)).label, 'Overtime · Qeddiyah · Alhessn');   // what the other apps read has not changed
});
await t('on a day the rota leaves free the overtime shift is the day’s shift; the rota’s own day is untouched', () => {
  const md = M.myDay(withOt, D(23)); assert.equal(md.today.code, 'QD'); assert.equal(md.today.field, true); assert.equal(md.er, null);
  assert.equal(md.today.window.start.getHours(), 8); assert.equal(md.today.window.end.getHours(), 20); assert.equal(md.info.mine.shift.kind, 'off');
  assert.equal(M.myDay(withOt, D(22)).today.code, 'D1'); assert.equal(M.myDay(withOt, D(22)).field, null); assert.equal(M.myDay(withOt, D(25)).today, null);
});
await t('overtime beside a rota shift: the rota shift leads, the overtime rides along, and a clash is said', () => {
  const s = FM.set(base, '2026-12-21', 'BJ-E'), md = M.myDay(s, D(21));
  assert.equal(md.today.code, 'D1'); assert.equal(md.field.code, 'BJ-E'); assert.equal(md.er.code, 'D1');
  assert.match(FM.clash(md.er, md.field), /overlap by 5h/);
  assert.equal(FM.clash(M.myDay(withOt, D(22)).er, M.myDay(withOt, D(23)).field), '', '21:00 to 08:00 is 11h: fine');
  assert.match(FM.clash(M.myDay(s, D(22)).er, FM.fieldOn(s, D(21))), /Only 7h between Bujairi and UPV/);
});
await t('an overtime shift that ends after midnight leaves a tail the next morning', () => {
  const s = FM.set(base, '2026-12-27', 'BL'), md = M.myDay(s, D(28));
  assert.equal(md.overnightTail.code, 'BL'); assert.equal(md.overnightTail.window.end.getHours(), 3); assert.equal(md.afterNight, true); assert.equal(md.isNight, false);
});
await t('the weekly limit counts the rota only; overtime minutes are counted apart, split at midnight', () => {
  const ws = D(20), we = D(27); let mins = 0; for (const w of L.windows(withOt, ws, we)) mins += (Math.min(w.end, we) - Math.max(w.start, ws)) / 60000;
  assert.equal(mins, 36 * 60); assert.equal(FM.minutesIn(withOt, ws, we), 24 * 60);
  assert.equal(FM.minutesIn(FM.set(base, '2026-12-26', 'BL'), ws, we), 9 * 60, '15:00 to midnight falls in this week, 3h in the next');
  const mt = FM.monthTotals(withOt, 2026, 12); assert.equal(mt.shifts, 3); assert.equal(mt.minutes, 36 * 60);
});
await t('other apps see a working day: shifts.json carries the overtime shift, .ics has an event for it', () => {
  const d = HUB.dayOut(withOt, D(23)); assert.equal(d.kind, 'work'); assert.equal(d.code, 'QD'); assert.equal(d.start, '08:00'); assert.equal(d.end, '20:00'); assert.equal(d.minutes, 720); assert.equal(d.overtime, true);
  const both = HUB.dayOut(FM.set(base, '2026-12-21', 'BJ-E'), D(21)); assert.equal(both.code, 'D1'); assert.equal(both.overtime.code, 'BJ-E');
  assert.equal(HUB.dayOut(withOt, D(25)).kind, 'off');
  const sh = HUB.buildShifts(withOt, new Date(2026, 11, 21, 10)); assert.equal(sh.days.find(x => x.date === '2026-12-24').dayKind, 'day');
  const ics = ICS.shiftsIcs(withOt, D(20), 12).text; assert.ok(ics.includes('SUMMARY:QD · Overtime · Qeddiyah · Alhessn')); assert.ok(ics.includes('UID:mandarin-2026-12-23@'));
  const two = ICS.shiftsIcs(FM.set(base, '2026-12-21', 'BJ-E'), D(21), 1); assert.equal(two.count, 2); assert.ok(two.text.includes('UID:mandarin-ot-2026-12-21@'));
});
await t('Claude inbox: an overtime proposal adds all its days in one go, is offered until its last day, and never twice', () => {
  const claude = { app: 'claude', updatedAt: '2026-12-21T05:00:00Z', inbox: [{ id: 'ot', type: 'field', days: [{ date: '2026-12-30', code: 'QD' }, { date: '2026-12-23', code: 'qd' }, { date: 'x', code: 'QD' }, { date: '2026-12-24', code: '' }] }, { id: 'none', type: 'field', days: [] }] };
  const p = IN.pending(base, { claude }, new Date(2026, 11, 26)); assert.deepEqual(p.map(x => x.item.id), ['ot']); assert.deepEqual(p[0].item.days.map(x => x.date), ['2026-12-23', '2026-12-30']);
  const r = IN.accept(base, p[0]); assert.equal(r.placed, 2); assert.equal(M.myDay(r.state, D(23)).today.code, 'QD'); assert.equal(IN.pending(r.state, { claude }, new Date(2026, 11, 26)).length, 0);
});
await t('store: overtime shifts survive a rota import, merge record by record, and a removal wins over an older copy', () => {
  const again = { ...withOt, rotas: { [gp.id]: { ...gp, importedAt: '2026-12-28T00:00:00Z' } } }; assert.equal(M.myDay(again, D(30)).today.code, 'QD');
  const a = ST.sanitize({ ...base, updatedAt: 5, field: { '2026-12-23': { code: 'QD', at: 10 }, bad: 'x' } }), b = ST.sanitize({ ...base, updatedAt: 9, field: { '2026-12-24': { code: 'QD', at: 20 } } });
  assert.equal(a.field.bad, undefined); const m = ST.mergeStates(a, b); assert.deepEqual(Object.keys(m.field).sort(), ['2026-12-23', '2026-12-24']);
  const gone = FM.set(m, '2026-12-23', '', '', 30); assert.ok(gone.deleted['field:2026-12-23']); assert.equal(ST.mergeStates(gone, a).field['2026-12-23'], undefined);
  assert.ok(CP.COLLS.includes('field'), 'saved to Drive with the other records');
});
await t('a field medicine sheet: only your own row is read, found by your ID, with the sheet’s own guide', () => {
  const head1 = ['', '#', 'Full name', 'National ID', 'Phone', ...['TUE', 'WED', 'THU']], head2 = ['', '', '', '', '', ...Array.from({ length: 31 }, (_, i) => i + 1)];
  const row = (n, name, id, phone, cells) => ['', n, name, id, phone, ...Array.from({ length: 31 }, (_, i) => cells[i + 1] || '')];
  const grid = [['December / 2026'], head1, head2, row(1, 'Other One', 111, '0500000001', { 1: 'BJ-E', 23: 'BW-M' }), row(2, 'Test Me Person', 1, '0500000002', { 23: 'QD', 24: 'QD', 30: 'ZL-E**' }), row(3, 'Third One', 333, '0500000003', { 23: 'GR' }),
    [], ['CODE GUIDE'], ['Color + Code', 'Location and clinic', 'Shift time', 'Hours'], ['QD', 'Qeddiyah - Alhessn', '8 AM - 8 PM', '12 hrs'], ['NEW', 'New Place - Gate 2', '2 PM - 11 PM', '9 hrs'], ['BJ-M', 'Bujairi - Bujairi M (morning)', '8 AM - 4 PM', '8 hrs']];
  assert.equal(FM.isFieldGrid(grid), true); assert.equal(FM.isFieldGrid([['SN', 'NAME', 'Title', 'Mobile #']]), false);
  const r = FM.readMyRow(grid, { id: '1', name: 'Dr. Test Me' }); assert.deepEqual(r.days, { 23: 'QD', 24: 'QD', 30: 'ZL-E**' }); assert.equal(r.row, 'found by ID'); assert.equal(r.daysInMonth, 31);
  assert.deepEqual(r.guide.NEW, { place: 'New Place', clinic: 'Gate 2', start: '14:00', end: '23:00' }); assert.deepEqual(r.guide['BJ-M'], { place: 'Bujairi', clinic: 'Morning', start: '08:00', end: '16:00' });
  assert.equal(FM.readMyRow(grid, { id: '', name: 'Dr. Test Me' }).row, 'found by name'); assert.match(FM.readMyRow(grid, { id: '9', name: 'Dr. Nobody Here' }).error, /not found/);
  assert.equal(FM.shiftOf('NEW', { settings: { fieldGuide: r.guide } }).hours.durationMin, 540);
  assert.ok(!JSON.stringify(r).includes('0500000001') && !JSON.stringify(r).includes('Other One'), 'nobody else’s name or phone leaves the sheet');
});
console.log(fails ? `${fails} FAILED` : 'field: all passed'); process.exit(fails ? 1 : 0);
