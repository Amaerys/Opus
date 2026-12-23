// Opus 2.10.0: a shift is named by its place (UPV, LPV, UPO, LPO) from the month's own legend; what leaves Opus keeps the code.
import assert from 'node:assert/strict';
process.env.TZ = 'Asia/Riyadh'; globalThis.location = { href: 'https://x/' };
const S = await import('../docs/js/sites.js'), RP = await import('../docs/js/rota-parser.js'), RC = await import('../docs/js/rota-codes.js'), HUB = await import('../docs/js/hub.js'), FM = await import('../docs/js/field.js'), T = await import('../docs/js/team.js'), ICS = await import('../docs/js/ics.js');
let fails = 0; const t = (n, f) => { try { f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.message); } };
const hrs = (start, end, overnight = false) => ({ start, end, overnight, durationMin: (end - start + 1440) % 1440 });
const row = (code, desc, h) => ({ code, desc, hours: h || null, hoursText: '', raw: desc });
const legendList = [row('D1/D2', '', hrs(540, 1260)), row('D4/D3', '', hrs(480, 1200)), row('N', '', hrs(1260, 540, true)), row('E', '', hrs(780, 60, true)), row('D1 \\ N1 \\ E1', 'Upper Village'), row('D2 \\ N2 \\ E2', 'Lower Village'), row('D3', 'Upper office clinic 242'), row('D4', 'Lower office clinic 242')];
const D9 = hrs(540, 1260), legend = { D1: row('D1', '', D9), D2: row('D2', '', D9), 'D1/D2': legendList[0], N: legendList[2], E: legendList[3], 'D1 \\ N1 \\ E1': legendList[4], 'D2 \\ N2 \\ E2': legendList[5], D3: row('D3', 'Upper office clinic 242', hrs(480, 1200)), D4: row('D4', 'Lower office clinic 242', hrs(480, 1200)) };
const rota = { id: 'gp-2026-12', unitKind: 'gp', unit: 'GP', year: 2026, month: 12, daysInMonth: 31, legend, legendList, people: [{ name: 'Dr. Test Me', id: '1', days: { 21: 'D1', 22: 'N1', 24: 'D3', 26: 'D2' } }, { name: 'Dr. Bo Bright', id: '2', days: { 21: 'D1', 22: 'E2', 24: 'D4' } }] };
const st = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { [rota.id]: rota }, swaps: {}, settings: {}, favs: { 'id:2': 1 } };
const sh = (c, l = legend, k = 'gp') => RP.interpretCode(c, l, k);

t('all four places, day, night and evening', () => {
  assert.deepEqual(['D1', 'D2', 'D3', 'D4', 'N1', 'N2', 'E1', 'E2'].map(c => S.shiftName(c, sh(c))), ['UPV', 'LPV', 'UPO', 'LPO', 'UPV night', 'LPV night', 'UPV evening', 'LPV evening']);
  assert.deepEqual(['D1', 'N2', 'E1'].map(c => S.siteName(c, sh(c)) + S.markOf(sh(c))), ['UPV', 'LPVN', 'UPVE']);
});
t('the place comes from the month’s own legend, never from the number', () => {
  const other = { D1: row('D1', 'Lower Village', D9), D2: row('D2', 'Upper Village', D9) }; assert.equal(S.shiftName('D1', sh('D1', other)), 'LPV'); assert.equal(S.shiftName('D2', sh('D2', other)), 'UPV');
  assert.equal(S.shiftName('D1', sh('D1', { D1: row('D1', '', D9) })), 'D1', 'no place in the legend: the code stays'); assert.equal(S.shiftName('D7', sh('D7')), 'D7');
});
t('a tile says the part of the day and the hours, also for codes the rota gives only hours', () => {
  assert.deepEqual(['D1', 'E1', 'N2'].map(c => `${S.partOf(sh(c))} ${S.hoursOf(sh(c))}`), ['Day 09–21', 'Eve 13–01', 'Night 21–09']);
  const w = (a, b) => ({ kind: 'work', type: 'A', hours: { start: a, end: b } }); assert.deepEqual([w(420, 1140), w(780, 60), w(1140, 420)].map(S.partOf), ['Day', 'Eve', 'Night']); assert.equal(S.hoursOf(w(1110, 390)), '18:30–06:30');
  assert.equal(S.partOf({ kind: 'work', type: 'X' }), ''); assert.equal(S.hoursOf({ kind: 'off' }), ''); assert.equal(S.partOf({ kind: 'work', field: true, type: 'E', hours: { start: 480, end: 1200 } }), 'Day');
});
t('leave, off, other duty and overtime zones keep their own names', () => {
  assert.equal(S.shiftName('AL', sh('AL')), 'AL'); assert.equal(S.shiftName('', sh('')), ''); assert.equal(S.shiftName('SF', sh('SF')), 'SF'); assert.equal(S.shiftName('D', sh('D', {}, 'fsed')), 'D');
  assert.equal(S.shiftName('QD', { kind: 'work', field: true, site: 'Upper Village', type: 'D' }), 'QD');
  assert.equal(S.shiftName('QD', FM.shiftOf('QD', {})), 'Hessn'); assert.equal(S.siteName('BW-E', FM.shiftOf('BW-E', {})), 'Egypt');   // overtime places: a short real name
});
t('picking a shift says the place; the rota’s code is what is saved', () => {
  const o = RC.codeOptions(rota).flatMap(g => g.items); assert.match(o.find(x => x.code === 'N1').text, /^UPV night · Upper Village/); assert.match(o.find(x => x.code === 'D4').text, /^LPO · Lower office clinic 242/);
  assert.equal(RC.legendRows(rota).rows.find(r => r.codes === 'D3').place, 'UPO'); assert.equal(RC.legendRows(rota).rows.find(r => r.codes === 'D1 / D2').place, '');
});
t('a clash and the coming shifts with a favourite use the names', () => {
  const D = (d) => new Date(2026, 11, d); assert.equal(T.favShifts(st, new Date(2026, 11, 21, 6), 14)[0].name, 'UPV'); assert.equal(T.favShifts(st, new Date(2026, 11, 21, 6), 14)[0].code, 'D1');
  const x = { code: 'N1', shift: sh('N1'), window: { start: D(22), end: D(23) } }, y = { code: 'QD', shift: { kind: 'work', field: true }, window: { start: D(23) - 3600000, end: D(24) } }; assert.match(FM.clash(x, y), /^UPV night and QD overlap/);
});
t('what the other apps read keeps the rota’s codes', () => {
  const out = HUB.buildShifts(st, new Date(2026, 11, 21, 6)), d = out.days.find(x => x.date === '2026-12-21'); assert.equal(d.code, 'D1'); assert.equal(d.site, 'Upper Village'); assert.equal(out.roster['id:2'].days['2026-12-24'], 'D4');
});
t('an hours row for two codes, then a row of its own for the place: both are kept', () => {
  const g = [null, [null, 'Shift', 'Regular Hours', 'Description'], [null, 'D4/D3', '8:00-20:00', null], [null, 'D3', null, 'Upper office clinic 242'], [null, 'D4', null, 'Lower office clinic 242'], [null, 'Month & Year', 'December 2026'],
    [null, 'SN', 'ID', 'NAME', ...Array.from({ length: 31 }, (_, i) => i + 1)], ...[1, 2, 3].map(n => [null, n, String(900 + n), `Dr. Test ${'ABC'[n - 1]}${'abc'[n - 1]}`, ...Array.from({ length: 31 }, (_, i) => i % 3 ? 'D3' : null)])];
  const r = RP.parseRotaGrid(g), x = RP.interpretCode('D3', r.legend, 'gp'); assert.equal(x.site, 'Upper office clinic 242'); assert.equal(x.hours.start, 480); assert.equal(S.shiftName('D3', x), 'UPO'); assert.equal(S.shiftName('D4', RP.interpretCode('D4', r.legend, 'gp')), 'LPO');
});
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
