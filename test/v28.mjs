// Opus 2.8.0: overtime everywhere it was missing, a missing month said as such, licences for the calendar. Made-up people.
// Run: node test/v28.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
process.env.TZ ||= 'Asia/Riyadh';
const mem = new Map();
globalThis.location = { href: 'https://x/' };
globalThis.localStorage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), get length() { return mem.size; }, key: (i) => [...mem.keys()][i] };
const HUB = await import('../docs/js/hub.js'), P = await import('../docs/js/plans.js'), D = await import('../docs/js/daily.js'), K = await import('../docs/js/creds.js'), RP = await import('../docs/js/rota-parser.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 6).join('\n     ')); } };
const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const legend = { D1: { code: 'D1', desc: 'Upper Village', hoursText: '9:00-21:00', hours: hrs(540, 1260), raw: 'Upper Village' }, N1: { code: 'N1', desc: 'Upper Village', hoursText: '21:00-9:00', hours: hrs(1260, 540, 1), raw: 'Upper Village' } };
const days = (o) => Object.fromEntries(Object.entries(o).flatMap(([c, ds]) => ds.map(d => [d, c])));
const gp = { id: 'gp-2026-12', unitKind: 'gp', year: 2026, month: 12, daysInMonth: 31, legend, legendList: [], importedAt: '2026-12-01', people: [
  { name: 'Dr. Test Me', id: '1', days: days({ D1: [21, 22, 26, 27, 28, 31] }) }, { name: 'Dr. Bo Bright', id: '2', days: days({ D1: [23, 24, 25, 29] }) }] };
const base = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { [gp.id]: gp }, settings: {}, swaps: {}, shiftLog: {}, favs: {}, posts: {}, deleted: {},
  field: { '2026-12-23': { code: 'QD', at: 1 }, '2026-12-24': { code: 'QD', at: 1 }, '2026-12-30': { code: 'QD', at: 1 } },
  creds: { a: { id: 'a', kind: 'scfhs', name: 'My own name for it 12345', number: '99-1', expires: '2027-02-09' }, b: { id: 'b', kind: 'bls', name: 'BLS', expires: '2029-01-01' }, c: { id: 'c', kind: 'acls', name: 'ACLS', expires: '2026-11-01' } } };
const at = (y, m, d, h = 10) => new Date(y, m - 1, d, h);

await t('1 January with no January rota: every app is told "not loaded", never "off" and never "done"', () => {
  const now = at(2027, 1, 1), st = HUB.buildStatus(base, now), sh = HUB.buildShifts(base, now);
  assert.match(st.summary, /January rota not loaded yet/); assert.ok(!/off/.test(st.summary)); assert.equal(st.extra.today, null);
  assert.equal(st.today.done, false); assert.ok(st.pending.includes('January rota not loaded yet'));
  assert.equal(sh.knownTo, '2026-12-31'); assert.ok(sh.days.every(d => d.date <= '2026-12-31'), 'no invented days');
});
await t('knownTo is your own rota: an overtime shift or the seniors’ schedule in January does not move it', () => {
  const s = { ...base, field: { ...base.field, '2027-01-04': { code: 'QD', at: 1 } }, rotas: { ...base.rotas, 'fsed-2027-01': { id: 'fsed-2027-01', unitKind: 'fsed', year: 2027, month: 1, daysInMonth: 31, legend: {}, legendList: [], people: [{ name: 'Dr. Cy', id: '9', days: { 2: 'D' } }] } } };
  const sh = HUB.buildShifts(s, at(2027, 1, 1)); assert.equal(sh.knownTo, '2026-12-31');
  assert.equal(sh.days.find(d => d.date === '2027-01-04').kind, 'work'); assert.equal(sh.days.find(d => d.date === '2027-01-05').kind, 'unknown');
});
await t('overtime hours: beside the rota’s in status.json and in the briefing, with the sum', () => {
  const st = HUB.buildStatus(base, at(2026, 12, 23)); assert.deepEqual([st.extra.weekHours, st.extra.weekOvertimeHours, st.extra.weekTotalHours], [36, 24, 60]);
  assert.match(D.briefing(base, at(2026, 12, 23, 7)).map(l => l.text).join('|'), /36h rostered this week \+ 24h overtime = 60h/);
});
await t('the swap finder never offers a day you are on overtime, nor one with no rest after it', () => {
  const o = P.swapOptions(base, at(2026, 12, 31), { now: at(2026, 12, 20) }).options.find(x => x.key === 'id:2'), got = (o?.gives || []).map(g => g.date);
  assert.ok(!got.includes('2026-12-23') && !got.includes('2026-12-24'), `offered ${got}`);
  const free = P.swapOptions({ ...base, field: {} }, at(2026, 12, 31), { now: at(2026, 12, 20) }).options.find(x => x.key === 'id:2'); assert.ok(free.gives.some(g => g.date === '2026-12-23' || g.date === '2026-12-24'), 'without overtime they are fair trades');
  // overtime until 03:00 on the 24th: a 09:00 start on the 25th is fine, one on the 24th's morning after is not
  const late = { ...base, field: { '2026-12-28': { code: 'BL', at: 1 } } }; assert.ok(!(P.swapOptions(late, at(2026, 12, 31), { now: at(2026, 12, 20) }).options[0]?.gives || []).some(g => g.date === '2026-12-29'));
});
await t('dates: licences of the next 400 days, sorted, with notice; no number, no note, nothing expired', () => {
  const d = HUB.buildStatus(base, at(2026, 12, 23)).dates; assert.equal(d.length, 1);
  assert.deepEqual(d[0], { id: 'opus:cred:a', title: 'SCFHS licence expires', date: '2027-02-09', kind: 'licence', lead: 60, url: 'https://opus.citrusgrove.dev/?do=licences' });
  assert.ok(!JSON.stringify(d).includes('12345')); assert.equal(K.licenceDates({}, at(2026, 12, 23)).length, 0);
});
await t('a schedule without its code table takes the hours from the nearest month, and says which codes', () => {
  const jan = { id: 'gp-2027-01', unitKind: 'gp', year: 2027, month: 1, daysInMonth: 31, legend: {}, legendList: [], people: [{ name: 'Dr. Test Me', id: '1', days: { 3: 'N1', 9: 'D1', 10: 'AL', 11: 'X9' } }] };
  const b = RP.borrowLegend(jan, [gp]); assert.deepEqual(b.borrowed.sort(), ['D1', 'N1']); assert.equal(b.from.id, 'gp-2026-12'); assert.deepEqual(b.missing, ['X9']);
  const sh = RP.interpretCode('N1', b.rota.legend, 'gp'); assert.equal(sh.site, 'Upper Village'); assert.equal(sh.hours.start, 1260);
  assert.equal(RP.borrowLegend(gp, [jan]).rota, gp, 'a complete schedule is left exactly as it is');
  const own = { ...jan, legend: { D1: { code: 'D1', desc: 'Upper Village', hours: hrs(480, 1200), raw: '' } } }; assert.equal(RP.interpretCode('D1', RP.borrowLegend(own, [gp]).rota.legend, 'gp').hours.start, 480, 'its own hours always win');
});
await t('the evening before an overtime day claims no team: who else is there is not known, so never "Alone at …"', async () => {
  const T = await import('../docs/js/team.js'); assert.equal(T.tomorrowTeam(base, at(2026, 12, 22, 22)), null); assert.ok(T.tomorrowTeam(base, at(2026, 12, 25, 20)));
});
await t('the install manifest takes Excel and PDF from the Share menu, and every shortcut opens without a redirect', () => {
  const m = JSON.parse(fs.readFileSync(new URL('../docs/manifest.webmanifest', import.meta.url), 'utf8')), acc = m.share_target.params.files[0].accept;
  assert.equal(m.share_target.method, 'POST'); for (const x of ['.xlsx', '.pdf', 'application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']) assert.ok(acc.includes(x), x);
  assert.ok(m.shortcuts.every(s => !/index\.html/.test(s.url)));
});
console.log(fails ? `FAILED ${fails}` : 'v28: all passed'); process.exit(fails ? 1 : 0);
