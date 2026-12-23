// A made-up Opus shaped like a busy real one, for the browser tests that walk the whole app: a GP rota of thirty people with
// village, office, compound and admin codes, a specialists' rota, overtime days with a made-up shift kit, a schedule update,
// a two-day swap, a rated shift, a job with a notice date and a licence about to run out. Every name and number is invented.
globalThis.location ||= { href: 'https://opus.test/' };   // kit.js checks a pin's address against the page it runs on
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const K = await import('../docs/js/kit.js'), RC = await import('../docs/js/changes.js');
const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const L = [['D1', 'Upper Village', 540, 1260], ['D2', 'Lower Village', 540, 1260], ['D3', 'Upper office clinic 242', 480, 1200], ['D4', 'Lower office clinic 242', 480, 1200], ['D5', 'SABIC Compound - Morning Shift', 360, 1080],
  ['E1', 'Upper Village', 600, 1320], ['N1', 'Upper Village', 1260, 540, 1], ['N2', 'Lower Village', 1260, 540, 1], ['N5', 'SABIC Compound - Night Shift', 1080, 360, 1], ['AD', 'Admin day', 540, 1140]];
const legend = Object.fromEntries(L.map(([code, desc, a, b, o]) => [code, { code, desc, hours: hrs(a, b, o) }]));
legend.AL = { code: 'AL', desc: 'Annual Leave' };
const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const legendList = [...L.map(([code, desc, a, b]) => ({ code, desc: `${desc} ${hm(a)}-${hm(b)}` })), { code: 'AL', desc: 'Annual Leave' }];
const FIRST = ['Ann', 'Bo', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ida', 'Jo', 'Kit', 'Lu', 'Max', 'Nell', 'Oz', 'Pat', 'Quin', 'Ray', 'Sal', 'Tess', 'Uma', 'Val', 'Wes', 'Xan', 'Yul', 'Zed', 'Abe', 'Bea', 'Cal'];
const LAST = ['Able', 'Bright', 'Carver', 'Dunmore', 'Ellery', 'Fairweather-Longbottom', 'Grove', 'Hale'];
const cycle = ['D1', 'D2', '', 'N1', 'N2', '', '', 'D3', 'D4', 'E1', '', 'D5', 'N5', '', 'AD', 'D2', 'D1', ''];
/** One month of the made-up GP rota; `shift` moves a few people's days, the way an updated file does. */
export function gpRota(year, month, { shift = 0 } = {}) {
  const dim = new Date(year, month, 0).getDate(), mine = {};
  // "me": villages by day, a pair of nights, an office day, leave at the end; the 20th, 23rd, 24th and 30th stay free for the swap and the overtime
  for (let d = 1; d <= dim; d++) mine[d] = [20, 23, 24, 30].includes(d) ? '' : d >= 27 && d <= 29 ? 'AL' : d % 7 === 0 ? '' : d % 9 === 0 ? 'N1' : d % 11 === 0 ? 'D3' : d % 2 ? 'D2' : 'D1';
  const people = [{ name: 'Dr Test Me', id: '1', title: 'General practitioner', days: mine }];
  FIRST.forEach((f, i) => { const days = {}; for (let d = 1; d <= dim; d++) days[d] = cycle[(d + i * 3 + (i < 6 ? shift : 0)) % cycle.length]; people.push({ name: `Dr ${f} ${LAST[i % LAST.length]}`, id: String(100 + i), title: i % 5 ? 'General practitioner' : 'Senior GP', days }); });
  return { id: `gp-${year}-${String(month).padStart(2, '0')}`, unit: 'GP', unitKind: 'gp', year, month, daysInMonth: dim, legend, legendList, people, sourceName: `made-up-rota-${month}.xlsx`, importedAt: `${year}-${String(month).padStart(2, '0')}-01T00:00:00Z` };
}
export function seedBig({ year = 2026, month = 12, ui = {} } = {}) {
  const pad = (n) => String(n).padStart(2, '0'), ym = `${year}-${pad(month)}`, gp = gpRota(year, month), dim = gp.daysInMonth;
  const sLegend = { ER: { code: 'ER', desc: 'Emergency 24h', hours: hrs(480, 480, 1) } }, spec = { id: `fsed-${ym}`, unit: 'FSED', unitKind: 'fsed', year, month, daysInMonth: dim, legend: sLegend, legendList: [{ code: 'ER', desc: 'Emergency 08:00-08:00' }],
    people: Array.from({ length: 11 }, (_, i) => ({ name: `Dr Spec ${FIRST[i]} ${LAST[(i + 3) % LAST.length]}`, id: String(500 + i), title: 'Emergency specialist', days: Object.fromEntries(Array.from({ length: dim }, (_, d) => [d + 1, (d + i) % 11 === 0 ? 'ER' : ''])) })), sourceName: 'made-up-specialists.xlsx', importedAt: `${ym}-01T00:00:00Z` };
  const P = (n, x) => ({ n, t: '05000000' + pad(x) }), wk = (from, to, p) => ({ from: `${ym}-${pad(from)}`, to: `${ym}-${pad(to)}`, p });
  const pack = { format: 'opus-shift-kit', id: 'made-up-kit', title: 'Kit', records: {
    'oncall:em': { type: 'oncall', title: 'Emergency', short: 'EM', match: ['emergency'], slots: [{ id: 's1', label: '1st', first: true }, { id: 's2', label: '2nd' }], rows: [wk(1, dim, { s1: P('Dr. Sample Adultname-Long', 5), s2: P('Dr. Sample Two', 6) })] },
    'oncall:kids': { type: 'oncall', title: 'Pediatric emergency', short: 'Pediatric EM', match: ['pediatric'], slots: [{ id: 's1', label: '1st', first: true }], rows: [wk(1, 25, { s1: P('Dr. Sample Childname', 11) })] },
    'contact:lead': { type: 'contact', name: 'Dr. Sample Lead', phone: '+966 50 000 0021', group: 'lead' },
    'zone:qd': { type: 'zone', name: 'Fort', codes: ['qd'], pins: [{ label: 'Fort gate', url: 'https://maps.google.com/?q=1,2' }] } } };
  let s = { app: 'mandarin', updatedAt: 1, me: { id: '1', name: 'Dr Test Me' }, rotas: { [gp.id]: gp, [spec.id]: spec },
    field: { [`${ym}-23`]: { code: 'QD', at: 1 }, [`${ym}-24`]: { code: 'QD', at: 1 }, [`${ym}-30`]: { code: 'QD', at: 1 } },
    swaps: { [`${ym}-21`]: { code: '', with: 'Dr Ann Able', note: 'swap', at: 5 } },
    shiftLog: { [`${ym}-19`]: { rating: 4, note: 'A steady day', at: 6 } },
    jobs: { j1: { id: 'j1', employer: 'Test Clinic', role: 'GP', status: 'current', start: '2025-03-02', end: '2027-03-01', renews: true, renewNoticeDays: 60, basic: 9000, housing: 2000, hoursWeek: 48, leave: 30, at: 1 } },
    creds: { c1: { id: 'c1', kind: 'bls', name: 'BLS', expires: `${year + 1}-01-12`, at: 1 } },
    migrated: { from: 'skipped', at: 1 }, settings: { family: true, custom: { preset: 'everything' } } };
  s = K.applyPack(s, K.readPack(JSON.stringify(pack))).state;
  // an updated file came in: a schedule change is on record, already looked at ("Last schedule update")
  const d = RC.diffRota(s, gpRota(year, month, { shift: 2 }), gp, new Date(year, month - 1, 10));
  s = RC.recordChanges(s, { ...d, at: Date.parse(`${ym}-22T09:00:00Z`) }); for (const k of Object.keys(s.rotaChanges || {})) s.rotaChanges[k].seen = true;
  return { state: s, ui: { ui: 'paper', opus: 1, size: 'normal', ...ui } };
}
