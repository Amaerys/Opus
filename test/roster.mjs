// The roster in numbers (monthlook.js): what counts as a shift, the average, thin days, one day by place, who could take a shift. Made-up people.
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.location = { href: 'https://x/' };
const ML = await import('../docs/js/monthlook.js');
let fails = 0; const t = (n, f) => { try { f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 3).join('\n     ')); } };
const hrs = (a, b, o) => ({ start: a * 60, end: b * 60, overnight: !!o, durationMin: (o ? b + 24 - a : b - a) * 60 }), L = (code, desc, h) => ({ code, desc, raw: desc, hours: h, hoursText: h ? `${h.start / 60}:00-${h.end / 60}:00` : '' });
const legend = { D1: L('D1', 'Upper Village', hrs(9, 21)), N1: L('N1', 'Upper Village', hrs(21, 9, 1)), D2: L('D2', 'Lower Village', hrs(9, 21)), N2: L('N2', 'Lower Village', hrs(21, 9, 1)), AD: L('AD', 'Admin day', hrs(9, 19)), RS: L('RS', 'Season project', null), AL: L('AL', 'Annual Leave', null) };
const days = (o) => { const x = {}; for (const [k, v] of Object.entries(o)) for (const d of v) x[d] = k; return x; };
const r = { id: 'gp-2026-12', unitKind: 'gp', unit: 'GP', year: 2026, month: 12, daysInMonth: 31, legend, people: [
  { id: '1', name: 'Dr. Test Me', days: days({ D1: [1, 2, 3, 17, 18], N1: [10] }) },
  { id: '2', name: 'Dr. Amal One', days: days({ D1: [1, 2], N2: [16], AD: [5] }) },          // a night the day before the 17th
  { id: '3', name: 'Dr. Badr Two', days: days({ D2: [1, 4, 5, 6], AL: [17, 20] }) },          // on leave on the 17th
  { id: '4', name: 'Dr. Carl Three', days: days({ D2: [1, 2, 11, 12] }) },                     // off and rested
  { id: '5', name: 'Dr. Dina Four', days: Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, 'RS'])) },
  { id: '6', name: 'Dr. Eman Five', days: days({ N1: [18], D2: [3] }) },                       // a night the day after
  { id: '7', name: 'Dr. Fadi Six', days: days({ D2: [11, 12, 13, 14, 15, 16] }) },              // would be a seventh day in a row
] }, s = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { [r.id]: r }, swaps: {}, settings: {} }, rows = ML.rowsOf(s, r), at = (id) => rows.find(x => x.p.id === id);

t('a shift is a working day with hours: admin counts, leave and off do not, a posting without hours is counted apart', () => {
  assert.deepEqual(ML.total(at('2')), { n: 4, posted: 0 }); assert.deepEqual(ML.total(at('3')), { n: 4, posted: 0 }); assert.deepEqual(ML.total(at('5')), { n: 0, posted: 31 });
});
t('one month in numbers: hours, nights, weekends (Fri and Sat), places by name, the longest run', () => {
  const o = ML.look(r, at('1')); assert.deepEqual([o.shifts, o.hours, o.nights, o.weekend, o.run], [6, 72, 1, 1, 3]); assert.deepEqual(o.places.map(({ name, n }) => ({ name, n })), [{ name: 'UPV', n: 6 }]);
  const b = ML.look(r, at('3')); assert.deepEqual([b.leave, b.weekend, b.run], [2, 2, 3]);
});
t('the average leaves out people with no shift at all; the words name what stands out', () => {
  const a = ML.average(r, rows); assert.equal(a.n, 6); assert.equal(a.shifts, 4.3); assert.match(ML.inWords(ML.look(r, at('1')), a), /2 shifts more/); assert.match(ML.inWords(ML.look(r, at('5')), a), /posting for 31 days/);
});
t('one day: places first, then part of day; leave, off and postings listed apart', () => {
  const b = ML.dayBoard(r, rows, 1); assert.deepEqual(b.places.map(p => [p.place, p.n]), [['LPV', 2], ['UPV', 2]]); assert.equal(b.posted.length, 1); assert.equal(ML.dayBoard(r, rows, 17).leave[0].p.id, '3');
});
t('people on per day; a thin day is thin against this month', () => {
  const full = { ...r, people: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `Dr. P ${i}`, days: Object.fromEntries(Array.from({ length: 31 }, (_, d) => [d + 1, d === 8 && i > 3 ? '' : 'D1'])) })) }, p = ML.perDay(full, ML.rowsOf({ ...s, rotas: { x: full } }, full));
  assert.equal(p.on[8], 4); assert.deepEqual(p.thin.map((x, i) => x && i + 1).filter(Boolean), [9]);
});
t('who could take the 17th: off, not on leave, no night on either side, rested; the others say why', () => {
  const c = ML.cover(s, new Date(2026, 11, 17)); assert.deepEqual(c.free.map(x => x.person.id), ['4']); assert.deepEqual(Object.fromEntries(c.tight.map(x => [x.person.id, x.why])), { 2: 'a night the day before', 6: 'a night the day after', 7: 'more than 6 days in a row' });
  assert.deepEqual(ML.cover(s, new Date(2026, 11, 20)).free, []);
});
t('a correction of yours changes the grid and the total', () => {
  const z = { ...s, swaps: { '2026-12-01': { code: '', kind: 'cancel', at: 1 } } }, x = ML.rowsOf(z, r).find(q => q.me); assert.equal(ML.total(x).n, 5); assert.equal(x.days[0].sh.kind, 'off');
});
console.log(fails ? `${fails} FAILED` : 'roster: all passed'); process.exit(fails ? 1 : 0);
