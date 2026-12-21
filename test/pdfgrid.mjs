// A schedule that comes as a PDF: the table is rebuilt from where the text sits on the page. Made-up people and numbers; the
// "PDF" is a list of text pieces placed the way a sheet printed to PDF places them. Run: node test/pdfgrid.mjs
import assert from 'node:assert/strict';
const { pdfGrid } = await import('../docs/js/pdf-grid.js');
const { parseRotaGrid, serializeRota } = await import('../docs/js/rota-parser.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log("  ✗", n, "\n    ", e.stack.split("\n").slice(0, 14).join("\n     ")); } };

const H = 5.4, CW = 0.52 * H;                       // letter height and a rough letter width
const centre = (s, cx, y) => ({ x: cx - s.length * CW / 2, y, w: s.length * CW, h: H, s });
const leftAt = (s, x, y) => ({ x, y, w: s.length * CW, h: H, s });
const dayX = (d) => 204 + (d - 1) * 13.3;
const PEOPLE = [
  { sn: '1', id: '', name: 'Dr. Ada Example', title: 'Consultant - EM', mobile: '500000001', days: { 1: 'D', 8: 'D', 29: 'D' } },
  { sn: '2', id: '900002', name: 'Dr. Bo', title: 'Sr. Specialist - EM', mobile: '500000002', days: { 2: 'N', 3: 'N', 23: 'PR', 25: 'PR', 26: 'PR', 31: 'DV' } },
  { sn: '3', id: '900003', name: 'Dr. Cy Sample-Longname Person', title: 'Project Manager', mobile: '500000003', days: Object.fromEntries([1, 2, 3, 6, 7, 30, 31].map(d => [d, 'AB'])) },
  { sn: '4', id: '900004', name: 'Dr. Di Test', title: 'Sr. Specialist - EM', mobile: '500000004', days: { 24: 'AL/EL', 30: 'DV' } },
];
const LEGEND = [['D', '09:00 AM - 09:00 PM', 'FSED'], ['N', '09:00 PM - 09:00 AM', 'FSED'], ['DV', '09:00 AM - 09:00 PM', 'Upper Village'], ['PR', '09:00 AM - 09:00 PM', 'OFF PROJECT'], ['AB', '09:00 AM - 06:30 PM', 'Admin'], ['AL/EL', 'Annual leave / Eid leave', 'OFF']];
/** one page of pieces; `words` cuts every cell into its words, as some PDFs do */
function page({ people = PEOPLE, header = true, top = true, words = false, y0 = 148.6 } = {}) {
  const it = [];
  if (top) {
    it.push(centre('Shift', 28.7, 10.3), centre('Regular Hours', 74.3, 10.3), centre('Location', 131.1, 10.3), centre('Prepared By:', 303, 9.8), centre('Dr. Someone Else', 303, 19.2));
    LEGEND.forEach(([c, hrs, loc], k) => it.push(centre(c, 28.7, 19.4 + k * 9.1), centre(hrs, 74.3, 19.4 + k * 9.1), centre(loc, 131.1, 19.4 + k * 9.1)));
    it.push(centre('HABIB Medical Center DOCTORS', 104, 108.6), centre('UNIT / DEPARTMENT', 58, 117.5), centre('Qiddiya-EMERGENCY', 150, 117.5), centre('Month&Year', 58, 125.1), centre('Dec-26', 150, 125.1));
  }
  if (header) {
    for (let d = 1; d <= 31; d++) it.push(centre(String(d), dayX(d), 133.8), centre(['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'][(d - 1) % 7], dayX(d), 141.3));
    it.push(centre('SN', 6, 136.4), centre('HMG-ID', 28.5, 137), centre('NAME', 74.5, 137), centre('Title', 131, 137), centre('Mobile #', 178, 137));
    ['D', 'N', 'AD', 'TOTAL'].forEach((s, k) => it.push(centre(s, 624.5 + k * 29, 140.2)));
  }
  people.forEach((p, r) => {
    const y = y0 + r * 7.8;
    it.push(centre(p.sn, 6, y), leftAt(p.name, 46.7, y), centre(p.title, 131, y), centre(p.mobile, 178, y));
    if (p.id) it.push(centre(p.id, 28.5, y + 1));                       // the ID sits a hair lower than its line, as in the real file
    for (const [d, c] of Object.entries(p.days)) it.push(centre(c, dayX(+d), y));
    it.push(centre(String(Object.keys(p.days).length), 624.5, y + 1), centre('0', 653.5, y), centre(String(Object.keys(p.days).length), 711.5, y));   // the totals to the right of day 31
  });
  if (!words) return it;
  return it.flatMap(i => { let x = i.x; return i.s.split(' ').map(w => { const o = { ...i, x, w: w.length * CW, s: w }; x += (w.length + 1) * CW; return o; }); });
}
const read = (pages, name = '12-December Emergency Schedule.pdf') => serializeRota(parseRotaGrid(pdfGrid(pages).grid, { sourceName: name }));
const same = (rota, people = PEOPLE) => { assert.equal(rota.people.length, people.length); people.forEach((p, k) => { const q = rota.people[k]; assert.deepEqual([q.sn, q.id, q.name, q.title, q.mobile], [p.sn, p.id, p.name, p.title, p.mobile]); assert.deepEqual(q.days, Object.fromEntries(Object.entries(p.days).map(([d, c]) => [d, c]))); }); };

await t('a one-page schedule: unit, month, every person and every code on its own day; empty days stay empty', () => {
  const r = read([page()]);
  assert.equal(r.id, 'fsed-2026-12'); assert.equal(r.unit, 'Qiddiya-EMERGENCY'); assert.equal(r.weekdayOk, true); assert.equal(r.daysInMonth, 31);
  same(r);
});
await t('the code table is read with its hours and place, and the "Prepared by" block beside it stays out', () => {
  const r = read([page()]);
  assert.deepEqual(r.legendList.map(e => e.code), LEGEND.map(l => l[0]));
  const ab = r.legendList.find(e => e.code === 'AB'); assert.equal(ab.hoursText, '09:00 AM - 06:30 PM'); assert.equal(ab.site, 'Admin');
  assert.ok(!JSON.stringify(r.legendList).includes('Someone'), 'no name from the sign-off block in the legend');
});
await t('a short left-aligned name that does not reach under the word NAME is still the name', () => {
  assert.equal(read([page()]).people[1].name, 'Dr. Bo');
});
await t('the totals to the right of day 31 are never read as shifts', () => {
  for (const p of read([page()]).people) assert.ok(Object.values(p.days).every(v => !/^\d+$/.test(v)));
});
await t('a PDF that cuts each cell into words reads the same', () => { const fit = PEOPLE.filter(p => p.name.length < 20); same(read([page({ people: fit, words: true })]), fit); });
await t('a long name that runs up against the title is still two cells', () => { const r = read([page()]); assert.equal(r.people[2].name, 'Dr. Cy Sample-Longname Person'); assert.equal(r.people[2].title, 'Project Manager'); });
await t('a table that runs onto a second page (with or without its header repeated) is joined', () => {
  const a = PEOPLE.slice(0, 2), b = PEOPLE.slice(2);
  same(read([page({ people: a }), page({ people: b, top: false })]));
  same(read([page({ people: a }), page({ people: b, top: false, header: false, y0: 20 })]));
});
await t('a page with no schedule table gives null, not a guess', () => {
  assert.equal(pdfGrid([[leftAt('Payslip for December', 40, 30), leftAt('Basic 1 2 3 4 5', 40, 50)]]), null);
  assert.equal(pdfGrid([]), null);
});
console.log(fails ? `FAILED ${fails}` : 'pdfgrid: all passed'); process.exit(fails ? 1 : 0);
