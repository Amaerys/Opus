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
// ── colleagues on overtime (fieldteam.js)
const FT = await import('../docs/js/fieldteam.js'), MLK = await import('../docs/js/monthlook.js'), PLN = await import('../docs/js/plans.js'), BK = await import('../docs/js/backup-check.js');
const gp2 = { ...gp, people: [...gp.people, { name: 'Dr. Cy Mockley', id: '3', mobile: '500000000', days: {} }, { name: 'Dr. Di Placeholder', id: '4', days: {} }, { name: 'Dr. Diana Placeholder', id: '5', days: {} }] }, crew = { ...withOt, rotas: { [gp.id]: gp2 } };
const sheet = [{ id: '1', name: 'Test Me', days: { 23: 'QD' } }, { id: '3', name: 'Cy Omar Mockley (FT)', days: { 21: 'BL-M', 23: 'QD' } }, { id: '99', name: 'Total Stranger', days: { 23: 'QD' } }, { id: '77', name: 'Di Placeholder', days: { 24: 'QD' } }, { id: '5', name: 'Somebody Else', days: { 25: 'QD' } }];
await t('overtime colleagues: matched by staff number first; a name under another number, or a number under another name, is a question; strangers are skipped', () => {
  const g = FT.matchAll(sheet.slice(1), FT.rotaPeople(crew)); assert.deepEqual(g.people, { 'id:3': { 21: 'BL-M', 23: 'QD' } }); assert.deepEqual(g.ask.map(a => [a.key, a.by]).sort(), [['id:4', 'name'], ['id:5', 'id']]); assert.equal(g.skipped, 1);
  assert.equal(FT.match({ id: '', name: 'Placeholder' }, FT.rotaPeople(crew)), null); assert.ok(!FT.rotaPeople(crew).some(p => p.id === '1'), 'you are not your own colleague');
});
const s2 = FT.put(crew, { year: 2026, month: 12 }, { 'id:3': { 21: 'BL-M', 23: 'QD' }, 'id:99': { 23: 'QD' } });
await t('only the day and its code are kept, and only for people of the rota', () => { assert.deepEqual(Object.keys(s2.fieldTeam['2026-12'].people), ['id:3']); assert.deepEqual(Object.keys(s2.fieldTeam['2026-12']).sort(), ['at', 'people']); assert.ok(!/Stranger|Mockley|5000/.test(JSON.stringify(s2.fieldTeam))); });
await t('with you: same place, same hours; another place is only listed', () => {
  assert.deepEqual(FT.withYou(s2, D(23), FM.fieldOn(s2, D(23))).map(x => x.person.name), ['Dr. Cy Mockley']); const s3 = FT.put(s2, { year: 2026, month: 12 }, { 'id:3': { 23: 'ZO' } }, { from: 23, to: 23 }); assert.equal(FT.withYou(s3, D(23), FM.fieldOn(s3, D(23))).length, 0); assert.equal(FT.teamOn(s3, D(23)).get('id:3').shift.place, 'Zoo');
});
await t('a new reading replaces only the days it shows, and says what changes', () => {
  const ym = { year: 2026, month: 12 }, next = { 'id:3': { 23: 'ZO', 24: 'QD' } }; assert.deepEqual(FT.diff(s2, ym, next, { from: 20, to: 31 }), [{ key: 'id:3', name: 'Dr. Cy Mockley', add: [24], gone: [21], other: [{ d: 23, was: 'QD', now: 'ZO' }] }]);
  assert.deepEqual(FT.put(s2, ym, next, { from: 22, to: 31 }).fieldTeam['2026-12'].people['id:3'], { 21: 'BL-M', 23: 'ZO', 24: 'QD' });
});
await t('a colleague on overtime is busy: not offered as cover, not in the even swaps, listed on the day board', () => {
  const on = (s) => MLK.cover(s, D(21)), a = on(crew), b = on(s2); assert.ok([...a.free, ...a.tight].some(x => x.key === 'id:3')); assert.ok(![...b.free, ...b.tight].some(x => x.key === 'id:3')); assert.deepEqual(b.busy.map(x => x.key), ['id:3']);
  const now = new Date(2026, 11, 1); assert.ok(!PLN.swapOptions(s2, D(21), { now }).options.some(x => x.key === 'id:3'));
  const rows = MLK.rowsOf(s2, gp2), board = MLK.dayBoard(gp2, rows, 23); assert.deepEqual(board.ot.map(x => x.p.name).sort(), ['Dr. Cy Mockley', 'Dr. Test Me']); assert.ok(!board.off.some(x => x.p.id === '3')); assert.equal(rows.find(r => r.key === 'id:3').days[20].ot.code, 'BL-M');
});
await t('it survives a backup and a merge, and never leaves in the .ics or in what other apps read', () => {
  assert.deepEqual(BK.checkBackup(JSON.parse(JSON.stringify(s2))).state.fieldTeam, s2.fieldTeam); assert.ok('fieldTeam' in ST.RECORD_MAPS);
  const out = JSON.stringify([HUB.dayOut(s2, D(23)), HUB.dayOut(s2, D(21))]); assert.ok(!/Mockley/.test(out)); const ics = ICS.shiftsIcs(s2, D(1), 31, { withTeam: true }).text; assert.ok(ics.includes('Overtime') && !/BL-M|Mockley/.test(ics));
});
// ── what the other apps read (hub.js, 2.25)
await t('swaps.json: who took whose shift and the day; never the note, the code, a count or a balance', () => {
  const now = new Date(2026, 11, 20, 10), at = 1;
  const sw = { ...crew, swaps: { '2026-12-22': { code: 'D1', with: 'Dr. Cy Mockley', note: 'a made-up private reason', kind: 'swap', pair: '2026-12-20', at }, '2026-12-20': { code: '', with: 'Dr. Cy Mockley - TL', note: 'x', kind: 'swap', pair: '2026-12-22', at },
    '2026-12-10': { code: 'N1', with: 'Someone Not On A Rota', kind: 'gave', at }, '2026-12-05': { code: '', with: 'Dr. Cy Mockley', kind: 'got', at }, '2026-12-03': { code: 'VL', kind: 'leave', at }, '2026-12-02': { code: 'D2', note: 'rota was wrong', kind: 'fix', at }, '2026-12-01': { code: '', kind: 'cancel', at }, '2026-11-30': { code: 'D1', kind: 'gave', with: '', at } } };
  const f = HUB.buildSwaps(sw, now);
  assert.deepEqual({ app: f.app, kind: f.kind, contract: f.contract }, { app: 'mandarin', kind: 'swaps', contract: 1 });
  assert.deepEqual(f.items, [{ date: '2026-12-22', kind: 'swap', who: 'id:3', name: 'Dr. Cy Mockley' }, { date: '2026-12-20', kind: 'swap', who: 'id:3', name: 'Dr. Cy Mockley' }, { date: '2026-12-10', kind: 'gave', name: 'Someone Not On A Rota' }, { date: '2026-12-05', kind: 'got', who: 'id:3', name: 'Dr. Cy Mockley' }]);
  const text = JSON.stringify(f); assert.ok(!/reason|rota was wrong|"note"|"code"|D1|N1|VL|balance|count|pair/.test(text), 'no note, no shift code, no count');
  assert.deepEqual(Object.keys(f).sort(), ['app', 'contract', 'items', 'kind', 'updatedAt']); assert.deepEqual(HUB.buildSwaps(crew, now).items, []);
  // two people on the rotas with one name: the key names nobody, the name still goes
  const twin = { ...sw, rotas: { ...sw.rotas, extra: { id: 'extra', year: 2026, month: 11, unitKind: 'gp', people: [{ id: '77', name: 'Dr. Cy Mockley', days: { 1: 'D1' } }], legend: {} } } };
  assert.equal(HUB.buildSwaps(twin, now).items[0].who, undefined);
  const old = { ...sw, swaps: { ...sw.swaps, '2025-11-01': { code: '', with: 'Dr. Cy Mockley', kind: 'got', at } } }; assert.ok(!HUB.buildSwaps(old, now).items.some(x => x.date === '2025-11-01'), 'a swap of more than 400 days ago is left out');
});
await t('overtime.json: colleagues by rota key, the day and the code without its stars, the place of each code, and nothing else', () => {
  const now = new Date(2026, 11, 20, 10), off = FT.put(s2, { year: 2026, month: 12 }, { 'id:3': { 24: 'ZL-E**' } }, { from: 24, to: 24 });
  assert.deepEqual(HUB.buildTeamOvertime(off, now).people, {}, 'a colleague with no day on the roster in these weeks is not in shifts.json, so not here either');
  const gp4 = { ...gp2, people: gp2.people.map(p => (p.id === '3' ? { ...p, days: days(d => (d % 2 ? 'D1' : '')) } : p)) }, s3 = { ...off, rotas: { [gp.id]: gp4 } }, ot = HUB.buildTeamOvertime(s3, now);
  assert.deepEqual(ot.people, { 'id:3': { '2026-12-21': 'BL-M', '2026-12-23': 'QD', '2026-12-24': 'ZL-E' } }); assert.deepEqual(ot.months, ['2026-12']); assert.deepEqual([ot.kind, ot.contract, ot.from, ot.to], ['team-overtime', 1, '2026-12-13', '2027-01-31']);
  assert.deepEqual(ot.places.QD, { name: 'Alhessn', short: 'Hessn', icon: 'fort', start: '08:00', end: '20:00' }); assert.deepEqual(Object.keys(ot.places).sort(), ['BL-M', 'QD', 'ZL-E']); assert.equal(ot.places['ZL-E'].end, '02:00');
  assert.ok(!/Mockley|Stranger|500000000|mobile|phone/.test(JSON.stringify(ot)), 'no name and no number');
  assert.ok(Object.keys(ot.people).every(k => HUB.buildShifts(s3, now).roster[k]), 'only keys the roster holds');
  const gone = { ...s3, rotas: { [gp.id]: gp } }; assert.deepEqual(HUB.buildTeamOvertime(gone, now).people, {}, 'someone no longer on a rota you hold is left out');
  const unknown = FT.put(s3, { year: 2026, month: 12 }, { 'id:3': { 25: 'XX' } }, { from: 25, to: 25 }); assert.deepEqual(HUB.buildTeamOvertime(unknown, now).places.XX, { name: 'XX', short: 'XX', icon: '' }, 'a code with no hours has no start or end');
  assert.deepEqual(HUB.buildTeamOvertime(base, now).months, []); assert.deepEqual(HUB.buildTeamOvertime({ ...s2, fieldTeam: {} }, now).people, {});
  assert.ok(!/BL-M/.test(JSON.stringify(HUB.buildShifts(s3, now))), 'shifts.json still carries no colleague\'s overtime');
});
await t('shifts.json: each month\'s GP codes with their place, and the picture of your own day', () => {
  const hq = { code: 'H1', desc: 'SABIC Head Quarter', hours: null, raw: 'SABIC Head Quarter' }, gp3 = { ...gp, legend: { ...gp.legend, H1: hq, AL: { code: 'AL', desc: 'Annual Leave' } } }, jan = { ...gp3, id: 'gp-2027-01', year: 2027, month: 1, legend: { D1: { ...dayRow, desc: 'Lower Village', raw: 'Lower Village' } } };
  const s = { ...withOt, rotas: { [gp3.id]: gp3, [jan.id]: jan } }, now = new Date(2026, 11, 20, 10), sh = HUB.buildShifts(s, now);
  assert.deepEqual(Object.keys(sh.months).sort(), ['2026-12', '2027-01']); assert.deepEqual(sh.months['2026-12'].D1, { place: 'upv', type: 'D', site: 'Upper Village', label: sh.months['2026-12'].D1.label, start: '09:00', end: '21:00' });
  assert.equal(sh.months['2027-01'].D1.place, 'lpv', 'a code that moved to another place in the next month reads right'); assert.ok(!('AL' in sh.months['2026-12']), 'work codes only');
  assert.equal(sh.months['2026-12'].H1.place, 'hq'); assert.ok(!('start' in sh.months['2026-12'].H1), 'a code without hours is there, without a start');
  const day = (k) => sh.days.find(d => d.date === k); assert.equal(day('2026-12-22').icon, 'upv'); assert.equal(day('2026-12-23').icon, 'fort');
  const both = HUB.dayOut(FM.set(base, '2026-12-21', 'QD'), D(21)); assert.equal(both.icon, 'upv'); assert.equal(both.overtime.icon, 'fort');
});
console.log(fails ? `${fails} FAILED` : 'field: all passed'); process.exit(fails ? 1 : 0);
