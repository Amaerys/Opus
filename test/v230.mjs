// 2.30, the pure parts: the swap message, the arrival and swipe log, the reminder before a quarter. Made-up people only.
// Run: node test/v230.mjs
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.location = { href: 'https://x/' };
globalThis.localStorage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), get length() { return mem.size; }, key: (i) => [...mem.keys()][i] };
const SW = await import('../docs/js/swaplog.js'), AT = await import('../docs/js/attend.js'), P = await import('../docs/js/plans.js'), FM = await import('../docs/js/field.js'), ST = await import('../docs/js/store.js'), BK = await import('../docs/js/backup-check.js'), HUB = await import('../docs/js/hub.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 3).join('\n     ')); } };
const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const dayRow = { code: 'D1', desc: 'Upper Village', hoursText: '9:00-21:00', hours: hrs(540, 1260), raw: 'Upper Village' }, nRow = { code: 'N1', desc: 'Upper Village', hoursText: '21:00-9:00', hours: hrs(1260, 540, 1), raw: 'Upper Village' };
const days = (f) => Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, f(i + 1)]).filter(([, v]) => v));
const gp = { id: 'gp-2026-12', unitKind: 'gp', year: 2026, month: 12, daysInMonth: 31, legend: { D1: dayRow, N1: nRow }, legendList: [],
  people: [{ name: 'Dr. Test Me', id: '1', days: days(d => ([20, 26].includes(d) ? 'D1' : d === 27 ? 'N1' : '')) }, { name: 'Dr. Bo Bright - TL', id: '2', days: days(d => ([22, 26].includes(d) ? 'D1' : d === 24 ? 'N1' : '')) }] };
const base = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { [gp.id]: gp }, settings: {}, swaps: {}, field: {}, shiftLog: {}, favs: {}, deleted: {}, attend: {} };
const D = (d) => new Date(2026, 11, d);

await t('the swap message: both days, who works what, a line for the colleague to confirm, and never the note', () => {
  const made = SW.pairSwap(base, D(20), D(22), 'Dr. Bo Bright - TL', 'a made-up private reason', 5); assert.ok(!made.error, made.error);
  const s = { ...base, swaps: made.recs }, m = SW.message(s, '2026-12-22');
  assert.equal(m.title, 'Shift swap'); assert.equal(m.them, 'Dr. Bo Bright');
  assert.equal(m.text, 'Shift swap: Dr. Test Me and Dr. Bo Bright\n\nSunday 20/12/2026: Dr. Bo Bright works Dr. Test Me’s shift (UPV 09:00–21:00); Dr. Test Me is off.\nTuesday 22/12/2026: Dr. Test Me works Dr. Bo Bright’s shift (UPV 09:00–21:00); Dr. Bo Bright is off.\n\nDr. Bo Bright, please confirm by replying to this message.');
  assert.equal(SW.message(s, '2026-12-20').text, m.text, 'the same message from either day');
  assert.ok(/Dr\. Bo Bright has confirmed\.$/.test(SW.message(s, '2026-12-20', { confirmed: true }).text)); assert.ok(!/reason|private/.test(m.text));
});
await t('a cover is one day, said the right way round; a leave day or a rota fix has no message', () => {
  const gave = { ...base, swaps: { '2026-12-24': { code: 'N1', with: 'Dr. Bo Bright - TL', kind: 'gave', note: 'x', at: 1 } } };
  assert.equal(SW.message(gave, '2026-12-24').text, 'Shift cover: Dr. Test Me and Dr. Bo Bright\n\nThursday 24/12/2026: Dr. Test Me works Dr. Bo Bright’s shift (UPV night 21:00–09:00).\n\nDr. Bo Bright, please confirm by replying to this message.');
  const got = { ...base, swaps: { '2026-12-20': { code: '', with: 'Dr. Bo Bright - TL', kind: 'got', at: 1 } } };
  assert.ok(SW.message(got, '2026-12-20').text.includes('Sunday 20/12/2026: Dr. Bo Bright works Dr. Test Me’s shift (UPV 09:00–21:00).'));
  const both = { ...base, swaps: { '2026-12-27': { code: 'D1', with: 'Someone Else', kind: 'swap', at: 1 } } }; assert.ok(SW.message(both, '2026-12-27').text.includes('Dr. Test Me works UPV 09:00–21:00; Someone Else works UPV night 21:00–09:00.'), 'a colleague who is not on the rota: no guess about their day, the two shifts are named');
  assert.equal(SW.message({ ...base, swaps: { '2026-12-10': { code: 'VL', kind: 'leave', at: 1 } } }, '2026-12-10'), null); assert.equal(SW.message({ ...base, swaps: { '2026-12-10': { code: 'D1', kind: 'fix', at: 1 } } }, '2026-12-10'), null); assert.equal(SW.message(base, '2026-12-10'), null);
});
await t('arrival and leaving: kept per day, bad times ignored, minutes late and early against the shift', () => {
  let s = AT.put(base, '2026-12-20', { in: '09:20', out: '20:45' }, 10);
  assert.deepEqual(s.attend['2026-12-20'], { key: '2026-12-20', in: '09:20', out: '20:45', at: 10 }); assert.deepEqual(AT.gaps(s, '2026-12-20'), { late: 20, early: 15 });
  assert.equal(AT.line(s, '2026-12-20'), 'arrived 09:20 (20 min late) · left 20:45 (15 min early)');
  s = AT.put(s, '2026-12-20', { in: '25:99', out: '' }, 11); assert.equal(s.attend['2026-12-20'].in, '09:20'); assert.equal(s.attend['2026-12-20'].out, undefined);
  s = AT.put(s, '2026-12-20', { in: '08:50' }, 12); assert.deepEqual(AT.gaps(s, '2026-12-20'), { late: 0, early: 0 });
  const night = AT.put(base, '2026-12-27', { in: '21:10', out: '08:30' }, 1); assert.deepEqual(AT.gaps(night, '2026-12-27'), { late: 10, early: 30 }, 'a night is left the next morning');
  const ot = AT.put(FM.set(base, '2026-12-23', 'QD'), '2026-12-23', { in: '08:25' }, 1); assert.equal(AT.shiftOf(ot, '2026-12-23').label, 'Overtime · Alhessn'); assert.equal(AT.gaps(ot, '2026-12-23').late, 25);
  assert.deepEqual(AT.gaps(AT.put(base, '2026-12-10', { in: '10:00' }, 1), '2026-12-10'), { late: 0, early: 0 }, 'a day without a shift has nothing to be late for');
  const gone = AT.put(s, '2026-12-20', { in: '' }, 13); assert.equal(gone.attend['2026-12-20'], undefined); assert.equal(gone.deleted['att:2026-12-20'], 13, 'a day left with nothing is removed, with a tombstone');
  assert.equal(AT.put(gone, '2026-12-20', { in: '09:00' }, 14).deleted['att:2026-12-20'], undefined);
});
await t('a missed swipe: one text per day, waits until it is marked as sent', () => {
  let s = AT.put(FM.set(base, '2026-12-23', 'QD'), '2026-12-23', { in: '08:25', missIn: true, why: '  The transport   was late ' }, 1); s = AT.put(s, '2026-12-20', { missOut: true, out: '21:05' }, 2);
  assert.deepEqual(AT.pending(s).map(r => r.key), ['2026-12-20', '2026-12-23']);
  assert.equal(AT.form(s, '2026-12-23'), 'Missed swipe: Wednesday 23/12/2026\nName: Dr. Test Me\nShift: Overtime · Alhessn, 08:00–20:00\nSwipe in: missed (arrived 08:25)\nReason: The transport was late');
  assert.equal(AT.form(s, '2026-12-20'), 'Missed swipe: Sunday 20/12/2026\nName: Dr. Test Me\nShift: Day · Upper Village, 09:00–21:00\nSwipe out: missed (left 21:05)');
  assert.equal(AT.line(s, '2026-12-23'), 'arrived 08:25 (25 min late) · swipe in missed, not reported yet');
  s = AT.put(s, '2026-12-23', { sent: true }, 99); assert.equal(s.attend['2026-12-23'].sent, 99); assert.deepEqual(AT.pending(s).map(r => r.key), ['2026-12-20']); assert.ok(AT.line(s, '2026-12-23').endsWith('swipe in missed, reported'));
  s = AT.put(s, '2026-12-23', { missIn: false }, 100); assert.equal(s.attend['2026-12-23'].sent, undefined, 'no missed swipe left: nothing was sent');
  assert.equal(AT.form(s, '2026-12-23').split('\n')[0], 'Arrival and leaving times: Wednesday 23/12/2026'); assert.ok(AT.form(s, '2026-12-23').includes('Arrived: 08:25'));
  assert.deepEqual((({ late, missed, toReport, days }) => ({ late, missed, toReport, n: days.length }))(AT.month(s, 2026, 12)), { late: 1, missed: 1, toReport: 1, n: 2 });
});
await t('it travels with the rest and stays out of what other apps read', () => {
  assert.equal(ST.RECORD_MAPS.attend, 'att'); const s = AT.put(base, '2026-12-20', { in: '09:20', missIn: true, why: 'The reader did not work' }, 1);
  assert.deepEqual(BK.checkBackup(JSON.parse(JSON.stringify(s))).state.attend, s.attend);
  const out = JSON.stringify([HUB.buildStatus(s, new Date(2026, 11, 21, 10)), HUB.buildShifts(s, new Date(2026, 11, 21, 10))]); assert.ok(!/09:20|reader|missIn|attend/.test(out));
});
await t('the reminder before a quarter: off until switched on, within the weeks chosen, ticked off once per quarter', () => {
  const now = new Date(2026, 11, 23, 10); assert.equal(P.quarterNudge(base, now), null);
  const on = P.setQuarterRemind(base, { on: true, weeks: 2 }); assert.deepEqual(P.quarterNudge(on, now), { id: '2027-Q1', label: 'January to March 2027', days: 9, start: '2027-01-01' });
  assert.equal(P.quarterNudge(on, new Date(2026, 11, 10)), null, 'three weeks ahead with two chosen: not yet'); assert.equal(P.quarterNudge(P.setQuarterRemind(on, { weeks: 4 }), new Date(2026, 11, 10)).days, 22);
  const done = P.setQuarterRemind(on, { done: '2027-Q1' }); assert.equal(P.quarterNudge(done, now), null); assert.equal(P.quarterNudge(done, new Date(2027, 2, 25)).id, '2027-Q2', 'the next quarter asks again');
  assert.equal(P.quarterNudge(on, new Date(2026, 8, 25)).label, 'October to December 2026');
});
console.log(fails ? `v230: ${fails} FAILED` : 'v230: all passed'); process.exit(fails ? 1 : 0);
