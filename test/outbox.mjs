// What Citrus hands over (outbox.js): a shift note that arrives through Citrus's file or by link, saved once, confirmed back in
// status.json. Made-up people and words only. Run: node test/outbox.mjs
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.location = { href: 'https://x/' };
globalThis.localStorage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), get length() { return mem.size; }, key: (i) => [...mem.keys()][i] };
const OB = await import('../docs/js/outbox.js'), HUB = await import('../docs/js/hub.js'), ST = await import('../docs/js/store.js'), BK = await import('../docs/js/backup-check.js'), FM = await import('../docs/js/field.js'), JL = await import('../docs/js/journal-link.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 3).join('\n     ')); } };

const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const dayRow = { code: 'D1', desc: 'Upper Village', hoursText: '9:00-21:00', hours: hrs(540, 1260), raw: 'Upper Village' }, nRow = { code: 'N1', desc: 'Upper Village', hoursText: '21:00-9:00', hours: hrs(1260, 540, 1), raw: 'Upper Village' };
const days = (f) => Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, f(i + 1)]).filter(([, v]) => v));
// day shifts on 21 and 22, nights on 25 and 26 (so the 26th has a night that ended in the morning and one that starts in the evening), off on 27 after the night, nothing on 10
const gp = { id: 'gp-2026-12', unitKind: 'gp', year: 2026, month: 12, daysInMonth: 31, legend: { D1: dayRow, N1: nRow }, legendList: [],
  people: [{ name: 'Dr. Test Me', id: '1', days: days(d => ([21, 22].includes(d) ? 'D1' : [25, 26].includes(d) ? 'N1' : '')) }, { name: 'Dr. Bo Bright', id: '2', days: days(() => 'D1') }] };
const base = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { [gp.id]: gp }, settings: {}, swaps: {}, field: {}, shiftLog: {}, favs: {}, deleted: {}, fromCitrus: {} };
const item = (id, date, text, more = {}) => ({ id, to: 'mandarin', type: 'shift-note', at: '2026-12-22T19:00:00.000Z', date, ...(more.time ? { time: more.time } : {}), data: { text, ...(more.mood !== undefined ? { mood: more.mood } : {}) }, raw: `shift note ${text}` });
const file = (...items) => ({ app: 'citrus', kind: 'outbox', contract: 1, updatedAt: '2026-12-22T19:00:00.000Z', items });
const NOW = new Date(2026, 11, 23, 10).getTime();
const b64 = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

await t('the file: only items for Opus of a type it knows, each checked; anything else is left alone', () => {
  assert.equal(OB.readFile({ app: 'citrus', kind: 'plan' }), null); assert.equal(OB.readFile(null), null);
  const f = file(item('a1', '2026-12-22', '  Busy but fair.\r\nTwo transfers.  ', { mood: 4, time: '21:10' }), { ...item('a2', '2026-12-22', 'x'), to: 'autolime' }, { ...item('a3', '2026-12-22', 'x'), type: 'fuel' }, item('a4', '2026-13-45', 'x'), item('a5', '2026-12-22', ''),
    item('a6', '2026-12-22', 'y'.repeat(4001)), { ...item('a7', '2026-12-22', 'x'), id: 'has space' }, item('a8', '2026-12-22', 'mood out of range', { mood: 9 }), item('a1', '2026-12-22', 'the same id again'), 'not an item', { ...item('a9', '2026-12-22', 'x'), data: 'text' });
  const got = OB.readFile(f);
  assert.deepEqual(got, [{ id: 'a1', type: 'shift-note', date: '2026-12-22', time: '21:10', text: 'Busy but fair.\nTwo transfers.', mood: 4 }, { id: 'a8', type: 'shift-note', date: '2026-12-22', text: 'mood out of range' }]);
});
await t('a note for a day with one shift goes on that shift, with its mood, and is saved once', () => {
  const it = OB.readFile(file(item('k1', '2026-12-22', 'Calm day, good team.', { mood: 4 })))[0], r = OB.take(base, it, { now: NOW });
  assert.equal(r.rec.s, 'done'); assert.equal(r.rec.key, '2026-12-22'); assert.equal(r.state.shiftLog['2026-12-22'].note, 'Calm day, good team.'); assert.equal(r.state.shiftLog['2026-12-22'].rating, 4);
  assert.equal(OB.take(r.state, it, { now: NOW + 5 }), null, 'a second sync changes nothing'); assert.ok(OB.known(r.state, 'k1'));
  assert.equal(OB.take({ ...base, deleted: { 'cx:cx-k1': NOW } }, it), null, 'something he removed does not come back');
  assert.equal(JL.buildFeed(r.state, new Date(NOW)).entries[0].text, 'Calm day, good team.', 'and it is in the notes Citrus shows beside the journal');
});
await t('a shift that already has a note keeps it: the new words go under it, the mood it has stays', () => {
  const had = { ...base, shiftLog: { '2026-12-22': { key: '2026-12-22', note: 'Written in Opus first.', rating: 2, seen: 31, at: 5 } } };
  const r = OB.take(had, OB.cleanItem(item('k2', '2026-12-22', 'Added from Citrus.', { mood: 5 })), { now: NOW }), log = r.state.shiftLog['2026-12-22'];
  assert.equal(log.note, 'Written in Opus first.\n\nAdded from Citrus.'); assert.equal(log.rating, 2); assert.equal(log.seen, 31); assert.ok(!r.rec.rated && !r.rec.made);
  const back = OB.undo(r.state, 'cx-k2', NOW + 9); assert.equal(back.shiftLog['2026-12-22'].note, 'Written in Opus first.'); assert.equal(back.shiftLog['2026-12-22'].rating, 2); assert.equal(back.shiftLog['2026-12-22'].seen, 31);
  const same = OB.take(had, OB.cleanItem(item('k3', '2026-12-22', 'Written in Opus first.')), { now: NOW }); assert.equal(same.state.shiftLog['2026-12-22'].note, 'Written in Opus first.', 'the same words are not written twice');
  assert.equal(OB.undo(same.state, 'cx-k3').shiftLog['2026-12-22'].note, 'Written in Opus first.', 'and taking that one back leaves his own words');
});
await t('Undo takes the words and the mood off the shift, and the note does not come in again', () => {
  const it = OB.cleanItem(item('k4', '2026-12-21', 'Only this.', { mood: 3 })), r = OB.take(base, it, { now: NOW }), back = OB.undo(r.state, 'cx-k4', NOW + 1);
  assert.equal(back.shiftLog['2026-12-21'], undefined); assert.deepEqual(back.fromCitrus['cx-k4'], { id: 'cx-k4', type: 'shift-note', date: '2026-12-21', s: 'no', why: 'Taken back in Opus', at: NOW + 1 });
  assert.equal(OB.take(back, it, { now: NOW + 2 }), null); assert.ok(!JSON.stringify(back.fromCitrus).includes('Only this'), 'the words are not kept in the record');
  // he wrote more on that shift after it came in: only the words from Citrus go
  const more = { ...r.state, shiftLog: { '2026-12-21': { ...r.state.shiftLog['2026-12-21'], note: 'Only this.\n\nAnd a line of my own.', rating: 5 } } }, b2 = OB.undo(more, 'cx-k4');
  assert.equal(b2.shiftLog['2026-12-21'].note, 'And a line of my own.'); assert.equal(b2.shiftLog['2026-12-21'].rating, 5, 'a mood he changed himself stays');
});
await t('which shift: the night that ended that morning, by the time when two touch the day, and a question when it cannot tell', () => {
  assert.deepEqual(OB.shiftKeys(base, '2026-12-27'), ['2026-12-26'], 'the morning after a night: that night');
  assert.deepEqual(OB.shiftKeys(base, '2026-12-26'), ['2026-12-25', '2026-12-26']); assert.deepEqual(OB.shiftKeys(base, '2026-12-26', '09:30'), ['2026-12-25']); assert.deepEqual(OB.shiftKeys(base, '2026-12-26', '23:10'), ['2026-12-26']);
  assert.deepEqual(OB.shiftKeys(base, '2026-12-10'), []);
  const ot = FM.set(base, '2026-12-23', 'QD'); assert.deepEqual(OB.shiftKeys(ot, '2026-12-23'), ['2026-12-23'], 'an overtime day is a shift too');
  const two = OB.take(base, OB.cleanItem(item('k5', '2026-12-26', 'After the night.')), { now: NOW }); assert.equal(two.rec.s, 'ask'); assert.equal(two.rec.why, 'Two shifts touch that day'); assert.deepEqual(two.state.shiftLog, {});
  const put = OB.resolve(two.state, 'cx-k5', { key: '2026-12-25', now: NOW + 1 }); assert.equal(put.rec.s, 'done'); assert.equal(put.state.shiftLog['2026-12-25'].note, 'After the night.');
  const none = OB.take(base, OB.cleanItem(item('k6', '2026-12-10', 'A day off.')), { now: NOW }); assert.equal(none.rec.why, 'No shift on that day in Opus'); assert.deepEqual(OB.choices(base, '2026-12-23'), ['2026-12-22', '2026-12-21']);
  const far = OB.take(base, OB.cleanItem(item('k7', '2027-03-10', 'No rota yet.')), { now: NOW }); assert.equal(far.rec.why, 'No rota loaded for that day'); assert.deepEqual(OB.asks(far.state).map(r => r.id), ['cx-k7']);
  const gone = OB.dismiss(none.state, 'cx-k6', NOW + 3); assert.deepEqual(gone.fromCitrus['cx-k6'], { id: 'cx-k6', type: 'shift-note', date: '2026-12-10', s: 'no', why: 'Set aside in Opus', at: NOW + 3 }); assert.deepEqual(gone.shiftLog, {});
});
await t('a long number in a note is looked at first, as in Opus’s own note box', () => {
  const r = OB.take(base, OB.cleanItem(item('k8', '2026-12-22', 'Call back 0551234567 tomorrow.')), { now: NOW }); assert.equal(r.rec.s, 'ask'); assert.equal(r.rec.q, 'number'); assert.deepEqual(r.state.shiftLog, {});
  const ok = OB.resolve(r.state, 'cx-k8', { force: true, now: NOW + 1 }); assert.equal(ok.rec.s, 'done'); assert.equal(ok.state.shiftLog['2026-12-22'].note, 'Call back 0551234567 tomorrow.');
  const both = OB.take(base, OB.cleanItem(item('k9', '2026-12-26', 'Ref 123456789.')), { now: NOW }), step = OB.resolve(both.state, 'cx-k9', { force: true }); assert.equal(step.rec.q, 'shift', 'then the shift is asked');
  assert.equal(OB.resolve(step.state, 'cx-k9', { key: '2026-12-26' }).rec.s, 'done', 'and the number is not asked again');
});
await t('by link: the same item, checked the same way; a damaged or foreign link gives nothing', () => {
  const raw = item('L1', '2026-12-22', 'Über die Schicht: gut. ✓', { mood: 5 });
  assert.deepEqual(OB.fromHash(`#item=${b64(raw)}`), { id: 'L1', type: 'shift-note', date: '2026-12-22', text: 'Über die Schicht: gut. ✓', mood: 5 });
  assert.equal(OB.fromHash('#item=AAAAAAAAAAAA'), null); assert.equal(OB.fromHash('#today'), null); assert.equal(OB.fromHash(`#item=${b64({ ...raw, to: 'zest' })}`), null); assert.equal(OB.fromHash(`#item=${b64({ ...raw, type: 'swap' })}`), null);
  const viaLink = OB.take(base, OB.fromHash(`#item=${b64(raw)}`), { now: NOW }); assert.equal(OB.take(viaLink.state, OB.readFile(file(raw))[0], { now: NOW + 9 }), null, 'the copy that later arrives through the file changes nothing');
});
await t('status.json says the outcome back to Citrus, never the words; old ones drop out', () => {
  let s = OB.take(base, OB.cleanItem(item('s1', '2026-12-22', 'A private line.', { mood: 4 })), { now: NOW }).state;
  s = OB.take(s, OB.cleanItem(item('s2', '2026-12-10', 'Another private line.')), { now: NOW }).state; s = OB.take(s, OB.cleanItem(item('s3', '2026-12-21', 'Third.')), { now: NOW }).state; s = OB.undo(s, 'cx-s3', NOW);
  s = { ...s, deleted: { ...s.deleted, 'cx:cx-s4': NOW, 'cx:cx-old': NOW - 61 * 864e5, 'slog:2026-12-01': NOW }, fromCitrus: { ...s.fromCitrus, 'cx-s5': { id: 'cx-s5', type: 'shift-note', date: '2026-10-01', s: 'done', key: '2026-10-01', text: 'x', at: NOW - 61 * 864e5 } } };
  const part = OB.statusPart(s, NOW, 'https://opus.example/');
  assert.deepEqual(part, { contract: 1, accepts: ['shift-note'], taken: { s4: { s: 'no', why: 'Removed in Opus' }, s1: { s: 'done', url: 'https://opus.example/?do=open&id=cx-s1' }, s2: { s: 'ask', why: 'No shift on that day in Opus' }, s3: { s: 'no', why: 'Taken back in Opus' } } });
  assert.deepEqual(OB.statusPart(base, NOW), { contract: 1, accepts: ['shift-note'], taken: {} }, 'written also with nothing taken');
  const st = HUB.buildStatus(s, new Date(NOW), { outbox: part }); assert.deepEqual(st.extra.outbox, part); assert.ok(!/private line/i.test(JSON.stringify(st)), 'no words of a note in status.json');
  const later = OB.take(s, OB.cleanItem(item('s6', '2026-12-22', 'New.')), { now: NOW + 40 * 864e5 }).state; assert.ok(!later.fromCitrus['cx-s5'], 'a record past 90 days is dropped'); assert.ok(later.fromCitrus['cx-s1']);
});
await t('it travels with the rest: record map, tombstones, backup', () => {
  assert.equal(ST.RECORD_MAPS.fromCitrus, 'cx');
  const s = OB.take(base, OB.cleanItem(item('b1', '2026-12-22', 'Kept.')), { now: NOW }).state, bk = BK.checkBackup(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(bk.state.fromCitrus, s.fromCitrus); assert.equal(bk.state.shiftLog['2026-12-22'].note, 'Kept.');
});
console.log(fails ? `outbox: ${fails} FAILED` : 'outbox: all passed'); process.exit(fails ? 1 : 0);
