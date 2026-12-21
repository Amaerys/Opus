// A two-day swap in one step (2.7.0): you give one day and take another with the same colleague. Made-up people.
// Run: node test/swap2.mjs
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.location = { href: 'https://x/' };
globalThis.localStorage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), get length() { return mem.size; }, key: (i) => [...mem.keys()][i] };
const SW = await import('../docs/js/swaplog.js'), M = await import('../docs/js/model.js'), ST = await import('../docs/js/store.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 6).join('\n     ')); } };

const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const dayRow = { code: 'D1', desc: 'Upper Village', hoursText: '9:00-21:00', hours: hrs(540, 1260), raw: 'Upper Village' }, nRow = { code: 'N1', desc: 'Upper Village', hoursText: '21:00-9:00', hours: hrs(1260, 540, 1), raw: 'Upper Village' };
const days = (f) => Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, f(i + 1)]).filter(([, v]) => v));
// me: D1 on 20, 21, 26; Dr. Bo Bright: D1 on 21, 22, N1 on 26; Dr. Cy Calm: D1 every day
const gp = { id: 'gp-2026-12', unitKind: 'gp', year: 2026, month: 12, daysInMonth: 31, legend: { D1: dayRow, N1: nRow }, legendList: [],
  people: [{ name: 'Dr. Test Me', id: '1', days: days(d => [20, 21, 26].includes(d) ? 'D1' : '') }, { name: 'Dr. Bo Bright', id: '2', days: days(d => [21, 22].includes(d) ? 'D1' : d === 26 ? 'N1' : '') }, { name: 'Dr. Cy Calm', id: '3', days: days(() => 'D1') }] };
const base = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { [gp.id]: gp }, settings: {}, swaps: {}, field: {}, shiftLog: {}, favs: {}, deleted: {} };
const D = (d) => new Date(2026, 11, d);
const shiftOf = (s, d, id) => { const e = M.dayInfo(s, D(d)).entries.find(x => x.person.id === id && x.rota.unitKind === 'gp'); return e?.shift?.kind === 'work' ? e.shift.code : ''; };
const apply = (s, recs) => ({ ...s, swaps: { ...s.swaps, ...recs } });

await t('what the rota says for the two of you on a day', () => {
  assert.deepEqual(SW.rotaPair(base, D(20), 'Dr. Bo Bright'), { mine: 'D1', theirs: '', known: true });
  assert.deepEqual(SW.rotaPair(base, D(22), 'Dr. Bo Bright'), { mine: '', theirs: 'D1', known: true });
  assert.equal(SW.rotaPair(base, D(20), 'Dr. Nobody').known, false);
});
await t('the days offered for the other half: only days where your shifts differ, never the day itself, never a month with no rota', () => {
  const keys = SW.pairDays(base, D(20), 'Dr. Bo Bright').map(o => o.key);
  assert.ok(keys.includes('2026-12-22') && keys.includes('2026-12-26'), 'their D1 on the 22nd and the D1/N1 day are offered');
  assert.ok(!keys.includes('2026-12-20') && !keys.includes('2026-12-21') && !keys.includes('2026-12-23'), 'not the day itself, not a day you both work D1, not a day you are both off');
  assert.ok(keys.every(k => k.startsWith('2026-12-')), 'November and January have no rota here');
  assert.deepEqual(SW.pairDays(base, D(20), ''), []);
});
await t('one save writes both days: you are off on the day you gave and work their shift on the day you took', () => {
  const made = SW.pairSwap(base, D(20), D(22), 'Dr. Bo Bright', 'agreed', 1000);
  assert.deepEqual(made.recs['2026-12-20'], { code: '', with: 'Dr. Bo Bright', note: 'agreed', kind: 'swap', pair: '2026-12-22', at: 1000 });
  assert.deepEqual(made.recs['2026-12-22'], { code: 'D1', with: 'Dr. Bo Bright', note: 'agreed', kind: 'swap', pair: '2026-12-20', at: 1000 });
  const s = apply(base, made.recs);
  assert.equal(M.myDay(s, D(20)).today, null, 'off on the 20th'); assert.equal(M.myDay(s, D(22)).today.code, 'D1');
  assert.equal(shiftOf(s, 20, '2'), 'D1', 'the colleague works your 20th'); assert.equal(shiftOf(s, 22, '2'), '', 'and is off on the 22nd');
  assert.equal(shiftOf(s, 20, '3'), 'D1', 'nobody else moves');
});
await t('it works from either day, and a day-for-night trade swaps the codes', () => {
  const a = SW.pairSwap(base, D(22), D(20), 'Dr. Bo Bright', '', 5).recs, b = SW.pairSwap(base, D(20), D(22), 'Dr. Bo Bright', '', 5).recs;
  assert.deepEqual(a, b);
  const s = apply(base, SW.pairSwap(base, D(20), D(26), 'Dr. Bo Bright').recs);
  assert.equal(M.myDay(s, D(26)).today.code, 'N1'); assert.equal(shiftOf(s, 26, '2'), 'D1');
});
await t('refused with a plain reason: no colleague, the same day twice, a day the rota gives you both the same, a day with no rota', () => {
  assert.match(SW.pairSwap(base, D(20), D(22), '').error, /who/);
  assert.match(SW.pairSwap(base, D(20), D(20), 'Dr. Bo Bright').error, /different day/);
  assert.match(SW.pairSwap(base, D(20), D(21), 'Dr. Bo Bright').error, /21\/12/);
  assert.match(SW.pairSwap(base, D(20), new Date(2027, 0, 3), 'Dr. Bo Bright').error, /3\/1/);
});
await t('the two days know each other, so removing one can remove both; an old single correction has no partner', () => {
  const s = apply(base, SW.pairSwap(base, D(20), D(22), 'Dr. Bo Bright').recs);
  assert.equal(SW.pairOf(s, '2026-12-20'), '2026-12-22'); assert.equal(SW.pairOf(s, '2026-12-22'), '2026-12-20');
  const gone = ST.revert(s, 'swaps', 'swap', '2026-12-22', undefined); assert.equal(SW.pairOf(gone, '2026-12-20'), '', 'the partner was removed on its own');
  assert.equal(SW.pairOf({ ...base, swaps: { '2026-12-20': { code: '', with: 'Dr. Bo Bright', kind: 'swap' } } }, '2026-12-20'), '');
  assert.equal(SW.monthCounts(s, 2026, 12).swap, 2); assert.equal(SW.balances(s)[0].balance, 0, 'a swap owes nobody anything');
});
console.log(fails ? `FAILED ${fails}` : 'swap2: all passed'); process.exit(fails ? 1 : 0);
