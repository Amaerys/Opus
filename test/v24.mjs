// Opus 2.4.0: the fixes from the December 2026 review, on synthetic rotas with made-up people. Run: node test/v24.mjs
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.location = { href: 'https://x/' };
globalThis.localStorage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), get length() { return mem.size; }, key: (i) => [...mem.keys()][i] };
const RP = await import('../docs/js/rota-parser.js'), RC = await import('../docs/js/rota-codes.js'), SW = await import('../docs/js/swaplog.js'), M = await import('../docs/js/model.js');
const HUB = await import('../docs/js/hub.js'), U = await import('../docs/js/util.js'), TM = await import('../docs/js/today-model.js'), D = await import('../docs/js/daily.js');
const N = await import('../docs/js/nurses.js'), PU = await import('../docs/js/people-ui.js'), ST = await import('../docs/js/store.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 3).join('\n     ')); } };

const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
// December 2026's legend shape: hours on combined rows with no words ("D1/D2"), places on group rows ("D1 \ N1 \ E1 → Upper Village")
const dayRow = { code: 'D1/D2', desc: '', hoursText: '9:00-21:00', hours: hrs(540, 1260), raw: '9:00-21:00' }, clinicRow = { code: 'D4/D3', desc: '', hoursText: '8:00-20:00', hours: hrs(480, 1200), raw: '8:00-20:00' };
const nRow = { code: 'N', desc: '', hoursText: '21:00-9:00', hours: hrs(1260, 540, 1), raw: '21:00-9:00' };
const uv = { code: 'D1 \\ N1 \\ E1', desc: 'Upper Village', hoursText: '', raw: 'Upper Village' }, lvRow = { code: 'D2 \\ N2 \\ E2', desc: 'Lower Village', hoursText: '', raw: 'Lower Village' };
const legend = { 'D1/D2': dayRow, D1: dayRow, D2: dayRow, 'D4/D3': clinicRow, D4: clinicRow, D3: clinicRow, N: nRow, 'D1 \\ N1 \\ E1': uv, N1: uv, E1: uv, 'D2 \\ N2 \\ E2': lvRow, N2: lvRow, E2: lvRow };
const legendList = [dayRow, clinicRow, nRow, { code: '', desc: 'MCI 2nd Physician', hoursText: '', raw: '' }, uv, lvRow].map(({ code, desc, hoursText, raw }) => ({ code, desc, hoursText, raw }));
const days = (f) => Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, f(i + 1)]).filter(([, v]) => v));
const gp = { id: 'gp-2026-12', unitKind: 'gp', year: 2026, month: 12, daysInMonth: 31, legend, legendList, people: [
  { name: 'Dr. Test Me', id: '1', days: days(d => d <= 20 ? (d % 7 < 4 ? 'D1' : '') : d === 21 ? 'D1' : d === 26 ? 'D2' : '') },
  { name: 'Dr. Ahmed Able', id: '2', days: days(() => 'D1') }, { name: 'Dr. Ahmed Bright', id: '3', days: days(() => 'D2') },
  { name: 'Dr. zed', id: '4', days: days(d => d === 21 ? 'N1' : 'D2') }, { name: 'Dr. Cover Me', id: '5', days: days(d => d === 23 ? 'N1' : '') }] };
const base = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { [gp.id]: gp }, settings: {}, swaps: {}, shiftLog: {}, favs: {}, posts: {}, deleted: {} };

await t('the month of a schedule: its cell, else the file name, else a plain refusal (never "undefined-undefined")', () => {
  const now = new Date(2026, 11, 21);
  assert.deepEqual(RP.monthFromText('January 2027', now), { year: 2027, month: 1 }); assert.deepEqual(RP.monthFromText('Jan-27', now), { year: 2027, month: 1 });
  assert.deepEqual(RP.monthFromText('01/2027', now), { year: 2027, month: 1 }); assert.deepEqual(RP.monthFromText('2027-01 GP rota.xlsx', now), { year: 2027, month: 1 });
  assert.deepEqual(RP.monthFromText('1-January Emergency Schedule.xlsx', now), { year: 2027, month: 1 }, 'no year in December: January is next year’s');
  assert.deepEqual(RP.monthFromText('12-December Emergency Schedule.xlsx', now), { year: 2026, month: 12 }); assert.equal(RP.monthFromText('GP rota.xlsx', now), null);
  // a grid like the GP rota's: title block, legend, header row, weekday row, one person
  const grid = (monthCell) => { const g = [[], [null, 'Unit/Department', 'Qiddiya-EMERGENCY'], [null, 'Month & Year', monthCell], [null, 'Shift', 'Regular Hours'], [null, 'D1/D2', '9:00-21:00'], [],
    [null, 'SN', 'ID', 'NAME', ...Array.from({ length: 31 }, (_, i) => i + 1)], [null, null, null, null, ...Array.from({ length: 31 }, (_, i) => ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'][i % 7])],
    [null, 1, '900', 'Dr. Test Me', ...Array.from({ length: 31 }, (_, i) => i % 3 || i === 30 ? 'D1' : null)]]; return g; };
  const jan = RP.parseRotaGrid(grid('January 2027')); assert.equal(jan.id, 'gp-2027-01'); assert.equal(jan.weekdayOk, true); assert.equal(jan.weekday1, undefined);
  const viaName = RP.parseRotaGrid(grid('??'), { sourceName: '2027-01 GP rota.xlsx' }); assert.equal(viaName.id, 'gp-2027-01');
  assert.throws(() => RP.parseRotaGrid(grid('??'), { sourceName: 'schedule.xlsx' }), /which month/);
  // last month's cell left in: flagged, with the weekday the sheet shows; forced to the right month it reads clean, day 31 included
  const stale = RP.parseRotaGrid(grid('December 2026')); assert.equal(stale.id, 'gp-2026-12'); assert.equal(stale.weekdayOk, false); assert.equal(stale.weekday1, 'Fri');
  const fixed = RP.parseRotaGrid(grid('December 2026'), { force: { year: 2027, month: 1 } }); assert.equal(fixed.id, 'gp-2027-01'); assert.equal(fixed.weekdayOk, true); assert.equal(fixed.people[0].days[31], 'D1');
});
await t('Shift codes: a combined hours row is not given the first code’s site, and equal hours are said once', () => {
  const rows = RC.legendRows(gp).rows, r = (c) => rows.find(x => x.codes === c);
  assert.equal(r('D1 / D2').what, 'Day', 'D2 is Lower Village: the row must not say Upper Village'); assert.equal(r('D1 / D2').hours, '09–21');
  assert.equal(r('D4 / D3').what, 'Day'); assert.equal(r('D4 / D3').hours, '08–20');
  assert.equal(r('D1 / N1 / E1').what, 'Upper Village'); assert.match(r('D1 / N1 / E1').hours, /09–21 \/ 21–09/);
  assert.deepEqual(RC.legendRows(gp).marks, ['MCI 2nd Physician']);
});
await t('counts read right at one: "1 cover I did", "2 covers I did"', () => {
  assert.equal(SW.countWords('gave', 1), '1 cover I did'); assert.equal(SW.countWords('gave', 2), '2 covers I did'); assert.equal(SW.countWords('swap', 1), '1 swap'); assert.equal(SW.countWords('cancel', 1), '1 cancelled'); assert.equal(SW.countWords('fix', 3), '3 fixes');
});
await t('"I covered": the colleague you covered is off that day; a swap still hands them your shift', () => {
  const day = new Date(2026, 11, 23);   // rota: me off, Dr. Cover Me on N1
  const gave = M.dayInfo({ ...base, swaps: { '2026-12-23': { code: 'N1', with: 'Dr. Cover Me', kind: 'gave', at: 1 } } }, day);
  assert.equal(gave.mine.code, 'N1'); assert.ok(gave.off.some(e => e.person.id === '5'), 'covered colleague is off'); assert.ok(!gave.working.some(e => e.person.id === '5'));
  const d26 = new Date(2026, 11, 26);   // rota: me D2; a swap with Able (D1): they take my D2
  const swap = M.dayInfo({ ...base, swaps: { '2026-12-26': { code: 'D1', with: 'Dr. Ahmed Able', kind: 'swap', at: 1 } } }, d26);
  assert.equal(swap.mine.code, 'D1'); assert.equal(swap.entries.find(e => e.person.id === '2').code, 'D2');
  // covering someone on a day you were rostered elsewhere never moves them onto your old shift
  const gave2 = M.dayInfo({ ...base, swaps: { '2026-12-26': { code: 'D1', with: 'Dr. Ahmed Able', kind: 'gave', at: 1 } } }, d26);
  assert.equal(gave2.entries.find(e => e.person.id === '2').shift.kind, 'off');
});
await t('"shifts left this month" stops counting today’s shift once it has ended', () => {
  const left = (h) => HUB.buildStatus(base, new Date(2026, 11, 21, h, 30)).metrics.find(m => m.key === 'shifts-left').value;
  assert.equal(left(9), 2, 'on shift at 09:30: today and the 26th'); assert.equal(left(20), 2); assert.equal(left(21), 1, 'ended at 21:00: only the 26th is left');
});
await t('names: lower-case rota names get their capital, same first names are told apart, long site names fit a chip', () => {
  assert.equal(U.firstName('Dr. zed'), 'Zed'); assert.equal(U.firstName('Dr. McKay Jones'), 'McKay'); assert.equal(U.capName('al-amin'), 'Al-amin');
  const names = TM.shortNames(gp.people); assert.equal(names.get('id:2'), 'Ahmed A.'); assert.equal(names.get('id:3'), 'Ahmed B.'); assert.equal(names.get('id:4'), 'Zed');
  assert.equal(U.siteShort('Upper office clinic 242'), 'Upper clinic'); assert.equal(U.siteShort('SABIC Compound - Morning Shift'), 'SABIC Morning'); assert.equal(U.siteShort('SF shift (13:00–01:00)'), 'SF shift'); assert.equal(U.siteShort('Lower Village'), 'Lower Village');
  const long = U.siteShort('SABIC Technology & Innovation Center - Riyadh'); assert.ok(long.length <= 21 && long.endsWith('…') && !/\s…$/.test(long), long);
  // the briefing names the MCI 2nd doctors so they can be told apart
  const g2 = { ...gp, people: gp.people.map(p => p.id === '3' || p.id === '4' ? { ...p, flags: { 21: 'mci' } } : p) };
  const lines = D.briefing({ ...base, rotas: { [g2.id]: g2 } }, new Date(2026, 11, 21, 9, 30)).map(l => l.text).join(' | ');
  assert.match(lines, /With you: Ahmed A\./); assert.match(lines, /MCI 2nd today: Ahmed B\., Zed/);
});
await t('"Nurses not posted yet" only when it is true: a sheet for that month, somebody still open, nobody confirmed', () => {
  const dn = { D: { hours: hrs(480, 1200) } };
  const nurseNov = { id: 'nurse-2026-11', unitKind: 'nurse', year: 2026, month: 11, daysInMonth: 30, legend: dn, people: [{ name: 'Nina Nurse', id: 'n1', group: 'pool', days: { 9: 'D' } }] };
  const nurseDec = { ...nurseNov, id: 'nurse-2026-12', month: 12, daysInMonth: 31, people: [{ name: 'Nina Nurse', id: 'n1', group: 'pool', days: { 21: 'D' } }] };
  let s = { ...base, rotas: { ...base.rotas, [nurseNov.id]: nurseNov } };
  PU.initPeople({ S: () => s, personKeyOf: (p) => p.id ? `id:${p.id}` : `name:${p.name.toLowerCase()}` });
  const now = new Date(2026, 11, 21, 9, 30);   // on D1 at Upper Village
  assert.equal(PU.postingNeed(now), null, 'only November’s nurse sheet is loaded: nothing to post in December');
  s = { ...base, rotas: { ...base.rotas, [nurseDec.id]: nurseDec } };
  const need = PU.postingNeed(now); assert.equal(need?.when, 'today'); assert.equal(need.n, 1); assert.equal(need.site, 'UPV');
  s = N.setPost(s, new Date(2026, 11, 21), 'id:n1', 'UPV'); assert.equal(PU.postingNeed(now), null, 'posted: nothing left to ask');
  s = { ...base, rotas: { ...base.rotas, [nurseDec.id]: nurseDec } }; assert.equal(PU.postingNeed(new Date(2026, 11, 22, 10)), null, 'a day off: no nudge');
});
await t('Erase this device: the store can empty its durable copy and stops saving', async () => {
  assert.equal(typeof ST.eraseDevice, 'function'); await ST.eraseDevice();
  mem.clear(); ST.update(x => ({ ...x, me: { id: '9', name: 'Dr. After Erase' } })); assert.equal(mem.get('mandarin.state.v1'), undefined, 'nothing is written back after an erase');
});
console.log(fails ? `\nFAILED: ${fails}` : '\nv24: all passed'); process.exit(fails ? 1 : 0);
