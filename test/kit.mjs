// Opus 2.9.0: the shift kit's rules, on made-up people and places. Run: node test/kit.mjs
import assert from 'node:assert/strict';
process.env.TZ = 'Asia/Riyadh'; globalThis.location = { href: 'https://x/' };
const K = await import('../docs/js/kit.js');
let fails = 0; const jobs = [], bad = (n, e) => { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 5).join('\n     ')); }, t = (n, f) => { try { const r = f(); if (r?.then) jobs.push(r.then(() => console.log('  ✓', n), (e) => bad(n, e))); else console.log('  ✓', n); } catch (e) { bad(n, e); } };
const P = (n, x) => ({ n, t: '05000000' + String(x).padStart(2, '0') }), at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m);
const em = { type: 'oncall', title: 'EM', short: 'EM', match: ['emergency'], prelim: true, slots: [{ id: 'am', label: '1st, morning', start: '08:00', end: '17:00', first: true }, { id: 'pm', label: '1st, evening', start: '16:00', end: '01:00', first: true }, { id: 'nt', label: '1st, night', start: '00:00', end: '09:00', first: true }, { id: 's2', label: '2nd' }],
  rows: [{ from: '2026-12-12', to: '2026-12-18', p: { am: P('Dr. A', 1), pm: P('Dr. B', 2), nt: P('Dr. C', 3), s2: P('Dr. D', 4) } }, { from: '2026-12-19', to: '2026-12-25', p: { am: P('Dr. E', 5), pm: P('Dr. F', 6), nt: P('Dr. G', 7), s2: P('Dr. H', 8) } }] };
const day = { type: 'oncall', title: 'Children', short: 'Children', match: ['pediatric'], slots: [{ id: 's1', label: '1st', first: true }, { id: 's2', label: '2nd' }], rows: [{ from: '2026-12-19', to: '2026-12-25', p: { s1: P('Dr. K', 11), s2: P('Dr. L', 12) } }, { from: '2026-12-26', to: '2027-01-01', p: { s1: P('Dr. M', 13), s2: P('Dr. L', 12) } }] };
const pack = { format: 'opus-shift-kit', id: 'test-1', title: 'Kit', records: { 'oncall:em': em, 'oncall:kids': day, 'contact:lead': { type: 'contact', name: 'Dr. Lead', phone: '+966 50 000 0021', group: 'lead' },
  'zone:qd': { type: 'zone', name: 'Fort', ar: 'القلعة', codes: ['qd'], match: ['القلعة'], pins: [{ label: 'Fort', url: 'https://maps.google.com/?q=1,2' }] }, 'zone:bl': { type: 'zone', name: 'Park', codes: ['BL'], match: ['بارك سيتي'], pins: [], bus: { out: ['15:00', '17:00'], back: ['01:00', '02:00'] } },
  'bad one': em, 'contact:none': { type: 'contact', name: 'No number' }, 'link:js': { type: 'zone', name: 'Z', pins: [{ label: 'x', url: 'javascript:alert(1)' }] } } };
const p = K.readPack(JSON.stringify(pack)), base = { settings: {}, field: { '2026-12-23': { code: 'QD' }, '2026-12-30': { code: 'QD' } } }, s = K.applyPack(base, p).state;
const first = (l, d) => K.onCall(K.get(s, l), d).first.map(f => f.who.n);

t('a pack is cleaned: no bad ids, no contact without a number, no link that is not https', () => {
  assert.equal(p.error, undefined); assert.deepEqual(p.issues.sort(), ['bad one', 'contact:none']); assert.equal(p.records['link:js'].pins.length, 0); assert.equal(p.records['zone:qd'].codes[0], 'QD');
  assert.ok(K.readPack('{').error); assert.ok(K.readPack({ format: 'other', records: {} }).error); assert.ok(K.readPack({ format: 'opus-shift-kit', id: 'a', records: {} }).error);
});
t('who is on now: overlapping windows name both, the evening one runs past midnight, a night belongs to its own date', () => {
  assert.deepEqual(first('oncall:em', at(23, 13)), ['Dr. E']); assert.deepEqual(first('oncall:em', at(23, 16, 30)), ['Dr. E', 'Dr. F']); assert.deepEqual(first('oncall:em', at(23, 17)), ['Dr. F']);
  assert.deepEqual(first('oncall:em', at(24, 0, 30)), ['Dr. F', 'Dr. G']); assert.deepEqual(first('oncall:em', at(24, 1)), ['Dr. G']); assert.deepEqual(first('oncall:em', at(24, 8, 30)), ['Dr. G', 'Dr. E']);
  assert.deepEqual(K.onCall(K.get(s, 'oncall:em'), at(23, 13)).backup.map(b => b.who.n), ['Dr. H']); assert.deepEqual(first('oncall:kids', at(23, 3)), ['Dr. K']);
});
t('the changeover morning shows last week’s as well; after nine only this week’s', () => {
  const o = K.onCall(K.get(s, 'oncall:em'), at(19, 2)); assert.deepEqual(o.first.map(f => f.who.n), ['Dr. G']); assert.deepEqual(o.previous.map(f => f.who.n), ['Dr. C']);
  assert.deepEqual(K.onCall(K.get(s, 'oncall:kids'), at(26, 7)).previous.map(f => f.who.n), ['Dr. K']); assert.equal(K.onCall(K.get(s, 'oncall:kids'), at(26, 10)).previous.length, 0);
});
t('a list that ended names nobody, and a shift it does not cover is said', () => {
  const o = K.onCall(K.get(s, 'oncall:em'), at(30, 10)); assert.equal(o.state, 'ended'); assert.equal(o.first.length + o.backup.length, 0); assert.equal(o.last, '2026-12-25');
  assert.deepEqual(first('oncall:em', new Date(2026, 11, 26, 0, 30)), ['Dr. F'], 'Friday evening still runs to 01:00'); assert.equal(K.onCall(K.get(s, 'oncall:em'), at(11)).state, 'notyet');
  const g = K.gaps(s, at(23, 13)); assert.deepEqual(g.map(x => [x.list.id, x.key, x.days]), [['oncall:em', '2026-12-30', 7]]);
});
t('later: who takes over before the shift ends', () => assert.deepEqual(K.later(K.get(s, 'oncall:em'), at(23, 13), at(23, 20)).map(x => x.who.n), ['Dr. F']));
t('numbers: mobile, landline, short code, nonsense', () => {
  assert.deepEqual(K.dial('050 000 0021'), { tel: 'tel:+966500000021', wa: 'https://wa.me/966500000021', show: '050 000 0021' }); assert.equal(K.dial('+966 11 000 0000').wa, ''); assert.equal(K.dial('937').tel, 'tel:937'); assert.equal(K.dial('call me'), null);
});
t('the zone of a code (stars and all), and buses that do not fit the shift', () => {
  assert.equal(K.zoneOf(s, 'QD**').name, 'Fort'); assert.equal(K.zoneOf(s, 'XX'), null);
  const l = K.busLines(K.get(s, 'zone:bl'), { start: 900, end: 180, overnight: true }); assert.equal(l.filter(x => x.warn).length, 2); assert.match(l.at(-1).t, /ends at 03:00, after the last listed bus at 02:00/);
  assert.equal(K.busLines(K.get(s, 'zone:bl'), { start: 1020, end: 60, overnight: true }).filter(x => x.warn).length, 0);
});
t('a pasted message of pins: a split link is joined, each goes to its zone, a new name makes a zone', () => {
  const pins = K.readPins('القلعه\nhttps://maps.google.com/?q=3.1\n,4.1\n————-\nبارك سيتي\nhttps://maps.app.goo.gl/abc?g_st=iw\n---\nNew place\nhttps://maps.google.com/?q=5,6\nhttps://evil.example/?q=1'); assert.deepEqual(pins.map(x => x.name), ['القلعه', 'بارك سيتي', 'New place']);
  const r = K.placePins(s, pins); assert.deepEqual(r.placed, ['Fort', 'Park']); assert.deepEqual(r.fresh, ['New place']); assert.equal(K.get(r.state, 'zone:qd').pins[0].url, 'https://maps.google.com/?q=3.1,4.1'); assert.equal(K.get(r.state, 'zone:qd').pins.length, 1);
});
t('what you changed stays when a newer kit comes, but gains the weeks it lacks; the same pack is offered once', () => {
  assert.equal(K.pendingPack(s, pack), null); assert.ok(K.pendingPack(s, { ...pack, id: 'test-2' }));
  const mine = K.put(s, 'contact:lead', { ...K.get(s, 'contact:lead'), phone: '0500000099' }), l = K.get(mine, 'oncall:em'), mine2 = K.put(mine, 'oncall:em', K.withRows(l, [{ from: '2026-12-26', to: '2027-01-01', p: { am: P('Dr. Mine', 31) } }], at(26)));
  const r = K.applyPack(mine2, K.readPack({ ...pack, id: 'test-2', records: { 'contact:lead': pack.records['contact:lead'], 'oncall:em': { ...em, rows: [...em.rows, { from: '2026-12-26', to: '2027-01-01', p: { am: P('Dr. Pack', 32) } }, { from: '2027-01-02', to: '2027-01-08', p: { am: P('Dr. New', 33) } }] } } }));
  assert.deepEqual(r.kept, ['contact:lead']); assert.equal(K.get(r.state, 'contact:lead').phone, '0500000099'); assert.deepEqual(K.get(r.state, 'oncall:em').rows.slice(-2).map(x => x.p.am.n), ['Dr. Mine', 'Dr. New']);
  assert.ok(K.put(s, 'contact:lead', null).deleted['kit:contact:lead']);
});
t('a guide shows only the steps your answers lead to', () => {
  const f = K.cleanRecord({ type: 'flow', asks: [{ id: 'doc', q: '?', opts: [['yes', 'Yes'], ['no', 'No']], def: 'yes' }, { id: 'ins', q: '?', opts: [['yes', 'Yes'], ['no', 'No']], when: { doc: 'yes' } }], blocks: [{ when: { doc: 'yes' }, steps: [{ t: 'one' }] }, { when: { doc: 'yes', ins: 'no' }, steps: [{ t: 'two' }] }, { when: { doc: 'no' }, steps: [{ t: 'three' }] }] });
  const steps = (a) => K.walk(f, a).blocks.flatMap(b => b.steps.map(x => x.t)); assert.deepEqual(steps({}), ['one']); assert.deepEqual(steps({ ins: 'no' }), ['one', 'two']); assert.deepEqual(steps({ doc: 'no', ins: 'no' }), ['three']);
});
t('an on-call PDF: numbers give the grid, names and week dates sit beside them, the year turns over', () => {
  const w = (s, x, y, wd = s.length * 6) => ({ s, x, y, w: wd, h: 12 }), items = [w('Pediatric on call', 300, 20)];
  for (const [i, [a, b, n1, n2]] of [['Dec - 26', 'Jan - 01', 'Dr. M', 'Dr. L'], ['Jan - 02', 'Jan - 08', 'Dr. N', 'Dr. O']].entries()) { const y = 100 + i * 70; items.push(w('Saturday', 20, y), w('Friday', 120, y), w(a, 20, y + 18), w(b, 120, y + 18), w(n1, 300, y), w(n2, 500, y), w('050 000', 280, y + 18), w(`00${40 + i}`, 326, y + 18), w('0500000050', 490, y + 18)); }
  const r = K.readOncall([items], at(23)); assert.deepEqual(r.map(x => [x.from, x.to]), [['2026-12-26', '2027-01-01'], ['2027-01-02', '2027-01-08']]); assert.deepEqual(r[1].people, [{ n: 'Dr. N', t: '0500000041' }, { n: 'Dr. O', t: '0500000050' }]);
  assert.equal(K.listFor(s, 'Pediatric on call', 2).id, 'oncall:kids'); assert.equal(K.listFor(s, 'Pediatric on call', 5), null); assert.deepEqual(K.readOncall([[w('Dr. X', 1, 1)]]), []);
});
t('a backup brings back the overtime shifts, the kit and every other collection', async () => {
  const BC = await import('../docs/js/backup-check.js'), ST = await import('../docs/js/store.js'), all = Object.fromEntries(Object.keys(ST.RECORD_MAPS).map(k => [k, { a: { at: 1 } }]));
  const r = BC.checkBackup({ app: 'mandarin', rotas: {}, ...all }); assert.deepEqual(r.dropped, []); for (const k of Object.keys(all)) assert.ok(r.state[k].a, k); assert.match(BC.describeCounts(r.summary.counts), /1 overtime shift · 1 shift kit entry/);
});
t('cards for the phone’s contacts', () => assert.match(K.vcards([{ name: 'Dr. Lead, X', phone: '0500000021', role: 'Lead' }]), /FN:Dr\. Lead\\, X\r\nTITLE:Lead\r\nTEL;TYPE=CELL:\+966500000021/));
await Promise.all(jobs);
console.log(fails ? `FAILED ${fails}` : 'kit: all passed'); process.exit(fails ? 1 : 0);
