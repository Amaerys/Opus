// Opus 2.7.0: next month's rota reminder (the rule), on made-up rotas. Run: node test/v27.mjs
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.location = { href: 'https://x/' };
globalThis.localStorage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), get length() { return mem.size; }, key: (i) => [...mem.keys()][i] };
const TM = await import('../docs/js/today-model.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 6).join('\n     ')); } };
const rota = (kind, y, m, people) => ({ id: `${kind}-${y}-${String(m).padStart(2, '0')}`, unitKind: kind, year: y, month: m, daysInMonth: 31, legend: {}, legendList: [], people });
const me = { name: 'Dr. Test Me', id: '1', days: { 1: 'D1' } }, senior = { name: 'Dr. Sam Senior', id: '9', days: { 1: 'D' } };
const dec = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { 'gp-2026-12': rota('gp', 2026, 12, [me]), 'fsed-2026-12': rota('fsed', 2026, 12, [senior]) } };
const at = (d, h = 9) => new Date(2026, 11, d, h);

await t('quiet before the 22nd and with no rota at all; from the 22nd it says how many days are left', () => {
  assert.equal(TM.rotaNudge(dec, at(21)), null); assert.equal(TM.rotaNudge({ rotas: {} }, at(25)), null);
  const r = TM.rotaNudge(dec, at(22)); assert.equal(r.daysLeft, 10); assert.equal(r.kind, 'gp'); assert.equal(r.urgent, false); assert.equal(r.snoozeDays, 3);
  assert.equal(r.month.getFullYear(), 2027); assert.equal(r.month.getMonth(), 0);
});
await t('the seniors’ January schedule does not silence it: your own rota is the one that counts', () => {
  const s = { ...dec, rotas: { ...dec.rotas, 'fsed-2027-01': rota('fsed', 2027, 1, [senior]) } };
  const r = TM.rotaNudge(s, at(23)); assert.ok(r); assert.equal(r.others, 1);
  assert.equal(TM.rotaNudge({ ...s, rotas: { ...s.rotas, 'gp-2027-01': rota('gp', 2027, 1, [me]) } }, at(23)), null, 'your January rota is in: nothing to say');
});
await t('"Later" sleeps it and it comes back; in the last three days it sleeps one day only', () => {
  const until = at(22).getTime() + 3 * 86400000;
  assert.equal(TM.rotaNudge(dec, at(24), until), null); assert.ok(TM.rotaNudge(dec, at(25, 10), until), 'back after three days');
  const late = TM.rotaNudge(dec, at(29)); assert.equal(late.daysLeft, 3); assert.equal(late.urgent, true); assert.equal(late.snoozeDays, 1);
  assert.equal(TM.rotaNudge(dec, at(31)).daysLeft, 1);
  assert.ok(TM.rotaNudge(dec, at(26), 1), 'an old "dismissed for good" mark (1) no longer silences it');
});
await t('with no row picked, any schedule for next month counts, as before', () => {
  const s = { rotas: dec.rotas }; assert.ok(TM.rotaNudge(s, at(22)));
  assert.equal(TM.rotaNudge({ rotas: { ...dec.rotas, 'fsed-2027-01': rota('fsed', 2027, 1, [senior]) } }, at(22)), null);
});
console.log(fails ? `FAILED ${fails}` : 'v27: all passed'); process.exit(fails ? 1 : 0);
