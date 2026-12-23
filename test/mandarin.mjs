// Mandarin's own logic on a synthetic rota with made-up people: hub files, the Citrus migration, shift log, swaps and covers,
// team history, licences and CME, payslips, CV, .ics, the Claude inbox, the read-only contact cards, and old rotas' staffing rows.
// Run: node test/mandarin.mjs
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.location = { href: 'https://x/' };
globalThis.localStorage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), get length() { return mem.size; }, key: (i) => [...mem.keys()][i] };
const HUB = await import('../docs/js/hub.js'), MIG = await import('../docs/js/migrate.js'), SL = await import('../docs/js/shiftlog.js'), SW = await import('../docs/js/swaplog.js');
const T = await import('../docs/js/team.js'), K = await import('../docs/js/creds.js'), P = await import('../docs/js/payslips.js'), CV = await import('../docs/js/cv.js'), ICS = await import('../docs/js/ics.js');
const IN = await import('../docs/js/inbox.js'), DIR = await import('../docs/js/directory.js'), RP = await import('../docs/js/rota-parser.js'), ST = await import('../docs/js/store.js'), M = await import('../docs/js/model.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 3).join('\n     ')); } };

const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s });
const legend = { D: { hours: hrs(480, 1200) }, N: { hours: hrs(1200, 480, 1) }, D1: { desc: 'Upper Village' }, N1: { desc: 'Upper Village' }, D2: { desc: 'Lower Village' } };
const mine = {}; for (let d = 1; d <= 30; d++) mine[d] = [5, 6, 12, 13, 19, 20, 26, 27].includes(d) ? '' : [3, 4, 10, 11].includes(d) ? 'N1' : 'D1';
const ann = {}; for (let d = 1; d <= 30; d++) ann[d] = mine[d] || 'D2';
const gp = { id: 'gp-2026-11', unitKind: 'gp', year: 2026, month: 11, daysInMonth: 30, legend, people: [{ name: 'Dr Test Me', id: '1', title: 'GP', mobile: '0501234567', days: mine }, { name: 'Dr Ann Able', id: '2', days: ann }, { name: 'Dr Bo Bright', id: '3', days: Object.fromEntries(Object.keys(mine).map(d => [d, 'D2'])) }], importedAt: '2026-11-01T00:00:00Z' };
const base = { me: { id: '1', name: 'Dr Test Me' }, rotas: { [gp.id]: gp }, settings: {}, swaps: {}, shiftLog: {}, favs: {}, deleted: {} };

await t('hub status.json: summary, today/next, week hours, metrics, deep links; nothing private', () => {
  const st = HUB.buildStatus(base, new Date(2026, 10, 9, 7, 30));
  assert.equal(st.app, 'mandarin'); assert.match(st.summary, /today D1 Upper Village 08:00–20:00/); assert.match(st.summary, /tomorrow N1/);
  assert.ok(st.metrics.some(m => m.key === 'week-hours' && m.goal === 48)); assert.ok(st.actions.every(a => /^https:\/\/opus\.citrusgrove\.dev\//.test(a.url)));
  assert.ok(!/0501234567|salary|basic/i.test(JSON.stringify(st)), 'no phone numbers or pay'); assert.equal(st.today.done, false);
});
await t('hub shifts.json: my days (unknown is not off), roster by rota key, legend with hours', () => {
  const sh = HUB.buildShifts(base, new Date(2026, 10, 9, 12));
  const d9 = sh.days.find(d => d.date === '2026-11-09'); assert.equal(d9.code, 'D1'); assert.equal(d9.start, '08:00'); assert.deepEqual(d9.with, ['Ann']);
  assert.equal(sh.days.find(d => d.date === '2026-11-12').kind, 'off'); assert.ok(!sh.days.some(d => d.date >= '2026-12-01'), 'no December rota: those days are left out, not called off');
  assert.ok(sh.roster['id:2'].days['2026-11-09']); assert.equal(sh.legend.D1.site, 'Upper Village'); assert.ok(!JSON.stringify(sh).includes('0501234567'));
});
await t('migration: takes the work parts of Citrus, leaves Mind/social/media, maps day ratings on work days to shift ratings', () => {
  const citrus = { updatedAt: 5, me: { id: '1', name: 'Dr Test Me' }, rotas: { [gp.id]: gp }, swaps: { '2026-11-21': { code: '', with: 'Dr Ann Able', at: 3 } }, posts: { '2026-11-09:id:9': { site: 'UPV', at: 2 } },
    jobs: { j: { id: 'j', employer: 'Clinic', status: 'current', at: 1 } }, tasks: { x: { title: 'buy milk' } }, friends: { f: { name: 'Pal' } }, media: { m: { title: 'Book' } },
    dayLog: { '2026-11-09': { score: 4, note: 'busy', at: 9 }, '2026-11-12': { score: 2, at: 9 } }, inboxLog: { 'claude:p1': { status: 'accepted', type: 'posting', at: 1 }, 'claude:t1': { status: 'accepted', type: 'task' } },
    settings: { nurseStaffing: { day: { UPV: 4 } }, labor: { on: true }, custom: { tabs: {} } }, deleted: { 'swap:2026-11-02': Date.now(), 'task:z': Date.now() } };
  const { state, counts } = MIG.applyMigration(ST.mergeStates(base, {}), citrus);
  assert.equal(counts.rotas, 1); assert.ok(state.swaps['2026-11-21']); assert.ok(state.posts['2026-11-09:id:9']); assert.ok(state.jobs.j);
  assert.ok(!state.tasks && !state.friends && !state.media, 'Citrus-only data stays in Citrus'); assert.equal(state.shiftLog['2026-11-09'].rating, 4); assert.ok(!state.shiftLog['2026-11-12'], 'a day off is not a shift');
  assert.ok(state.inboxLog['claude:p1'] && !state.inboxLog['claude:t1']); assert.equal(state.settings.nurseStaffing.day.UPV, 4); assert.ok(!state.settings.custom);
  assert.ok(state.deleted['swap:2026-11-02'] && !state.deleted['task:z']); assert.equal(state.migrated.from, 'citrus'); assert.match(MIG.describe(counts), /1 rota · 1 correction/);
});
await t('migration twice is harmless and never loses a newer local edit', () => {
  const local = { ...ST.mergeStates(base, {}), swaps: { '2026-11-21': { code: 'D1', with: '', at: 99 } }, updatedAt: 100 };
  const citrus = { updatedAt: 5, rotas: { [gp.id]: gp }, swaps: { '2026-11-21': { code: '', with: 'Dr Ann Able', at: 3 } } };
  const a = MIG.applyMigration(local, citrus).state, b = MIG.applyMigration(a, citrus).state;
  assert.equal(b.swaps['2026-11-21'].code, 'D1'); assert.equal(Object.keys(b.rotas).length, 1);
});
await t('shift log: rating 1–5, counts 0–300, notes refuse IDs and file numbers; unlogged shifts; month stats with colleagues', () => {
  let s = SL.logShift(base, '2026-11-09', { rating: 4, seen: '23', transfers: 1, note: 'busy morning' });
  assert.equal(s.shiftLog['2026-11-09'].seen, 23); assert.equal(SL.logShift(s, '2026-11-09', { rating: 9 }).shiftLog['2026-11-09'].rating, 4);
  { const long = 'A long day with Ann, Bo and Cara. '.repeat(400).trim(), l = SL.logShift(s, '2026-11-09', { note: long }).shiftLog['2026-11-09'].note; assert.equal(l, long, 'a note is never cut'); assert.ok(SL.checkNote('On 21-12-2026 we saw 23 patients in 12 hours, 4 of 6 went home').ok);
    assert.equal(SL.checkNote('call 055 123 4567').ok, false); assert.equal(SL.logShift(s, '2026-11-09', { note: 'ext 123456', keepNumbers: true }).shiftLog['2026-11-09'].note, 'ext 123456'); }
  assert.equal(SL.checkNote('MRN 1234567 came back').ok, false); assert.equal(SL.logShift(s, '2026-11-09', { note: 'file 0501234567' }).shiftLog['2026-11-09'].note, 'busy morning');
  assert.equal(SL.logShift(s, '2026-11-09', { seen: 99999 }).shiftLog['2026-11-09'].seen, 300);
  s = SL.logShift(s, '2026-11-14', { rating: 5 });
  const un = SL.unlogged(s, new Date(2026, 10, 16, 21), 3).map(x => x.key); assert.deepEqual(un, ['2026-11-16', '2026-11-15'], 'shifts that ended and were not rated');
  assert.equal(SL.askNow(s, new Date(2026, 10, 16, 21))?.key, '2026-11-16');
  const st = SL.monthStats(s, 2026, 11); assert.equal(st.rated, 2); assert.equal(st.avg, 4.5); assert.equal(st.totals.seen, 23); assert.equal(st.withPeople[0].name, 'Dr Ann Able');
  assert.equal(SL.monthAverage(s, new Date(2026, 10, 20)), 4.5); assert.ok(!SL.clearLog(s, '2026-11-09').shiftLog['2026-11-09']);
});
await t('swaps and covers: kinds read from old records, who-owes-whom balance, month counts', () => {
  const s = { ...base, swaps: { '2026-11-07': { code: '', with: 'Dr Ann Able', kind: 'got', at: 1 }, '2026-11-14': { code: 'D1', with: 'Dr Ann Able', kind: 'gave', at: 1 }, '2026-11-15': { code: 'D1', with: 'Dr Ann Able', kind: 'gave', at: 1 }, '2026-11-21': { code: 'N1', with: 'Dr Bo Bright', at: 1 }, '2026-11-22': { code: 'VL', at: 1 } } };
  const l = SW.list(s); assert.equal(l[0].key, '2026-11-22'); assert.equal(l[0].kind, 'leave'); assert.equal(l.find(x => x.key === '2026-11-21').kind, 'swap'); assert.equal(l.find(x => x.key === '2026-11-14').raw, 'D1');
  const b = SW.balances(s), a = b.find(x => x.name === 'Dr Ann Able'); assert.equal(a.balance, 1); assert.equal(a.gave, 2);
  assert.deepEqual(SW.monthCounts(s, 2026, 11), { swap: 1, gave: 2, got: 1, leave: 1, cancel: 0, fix: 0 });
});
await t('team: history from dayInfo (a swap changes who you were with), favourites, tomorrow’s team the evening before', () => {
  const s = T.toggleFav(base, 'id:2'), h = T.history(s, new Date(2026, 10, 9));
  assert.equal(h[0].key, 'id:2'); assert.ok(h[0].fav && h[0].n > 10); assert.ok(!h.some(x => x.key === 'id:3'), 'Bo is at another site');
  assert.equal(T.nextWith(s, 'id:2', new Date(2026, 10, 20), 3)[0].key, '2026-11-21');
  const tt = T.tomorrowTeam(s, new Date(2026, 10, 8, 19)); assert.equal(tt.date.getDate(), 9); assert.equal(tt.favs[0].name, 'Dr Ann Able');
  assert.equal(T.tomorrowTeam(s, new Date(2026, 10, 8, 10)), null, 'not before 16:00');
  const tn = T.tomorrowTeam(s, new Date(2026, 10, 10, 11)); assert.ok(tn.tonight, 'the morning of a night shows tonight');
  assert.ok(!T.isFav(T.toggleFav(s, 'id:2'), 'id:2'));
  const sw = { ...s, swaps: { '2026-11-09': { code: '', with: '', at: 1 } } }; assert.ok(T.history(sw, new Date(2026, 10, 1))[0].n < h[0].n);
});
await t('licences: expiry states, due-soon list, cleaned input; CME progress against your own target', () => {
  let s = K.saveCred(base, { kind: 'bls', expires: '2026-12-01' }); s = K.saveCred(s, { kind: 'scfhs', name: 'SCFHS', expires: '2026-10-01' }); s = K.saveCred(s, { kind: 'acls', expires: '2028-01-01' });
  const due = K.dueSoon(s, new Date(2026, 10, 16), 60); assert.deepEqual(due.map(c => c.kind), ['scfhs', 'bls']); assert.equal(due[0].state, 'expired');
  assert.ok(K.credErrors({ kind: 'bls', issued: '2026-05-01', expires: '2026-01-01' }).expires);
  s = K.saveCme(s, { title: 'ACLS course', hours: 8, date: '2026-06-01' }); s = K.saveCme(s, { title: 'Old', hours: 5, date: '2025-01-01' });
  const p = K.cmeProgress(s, new Date(2026, 10, 16)); assert.equal(p.last12, 8); assert.equal(p.target, 30); assert.equal(K.cmeProgress({ ...s, settings: { career: { cmeTarget: 16 } } }, new Date(2026, 10, 16)).pct, 50);
  assert.ok(K.cmeErrors({ title: '', hours: 0 }).title);
});
await t('payslips: checked against the contract and the rota overtime; missing months listed', () => {
  const s = { ...base, jobs: { j: { id: 'j', employer: 'Clinic', status: 'current', start: '2026-08-01', basic: 10000, housing: 2500, transport: 1000, other: 0, hoursWeek: 48, leave: 30 } }, settings: { labor: { on: true } } };
  const s2 = P.saveSlip(s, '2026-10', { basic: 9000, housing: 2500, transport: 1000, net: 12000 }), c = P.checkSlip(s2, s2.payslips['2026-10']);
  assert.ok(c.lines.some(l => l.level === 'warn' && /Basic 9000/.test(l.msg)));
  const ok = P.checkSlip(P.saveSlip(s, '2026-09', { basic: 10000, housing: 2500, transport: 1000, net: 13000 }), { month: '2026-09', basic: 10000, housing: 2500, transport: 1000, other: 0, overtime: 0, net: 13000 });
  assert.ok(!ok.lines.some(l => /Basic/.test(l.msg)));
  assert.ok(P.slipErrors('2026-10', { basic: 100, net: 5000 }).net, 'net above gross is caught'); assert.ok(P.slipErrors('x', { net: 1 }).month);
  assert.deepEqual(P.slipSummary(s2, new Date(2026, 10, 16)).missing, ['2026-09', '2026-08']);
});
await t('CV: jobs, postings and valid licences, no pay or ratings, HTML escaped; lessons from past jobs speak up', () => {
  const s = { ...base, cv: { name: 'Test <Me>', title: 'GP', education: 'MBBS\nInternship' }, jobs: { a: { id: 'a', employer: 'Tamarind Contracting Co', status: 'past', start: '2024-01-01', end: '2024-06-01', basic: 9999, rating: 1, again: 'no', aspects: { food: 1, housing: 2 } }, b: { id: 'b', employer: 'Clinic', role: 'GP', status: 'current', start: '2025-08-01', basic: 12345 } }, creds: { c: { id: 'c', kind: 'bls', name: 'BLS', expires: '2027-01-01' }, d: { id: 'd', kind: 'acls', name: 'ACLS', expires: '2020-01-01' } } };
  const html = CV.cvHtml(s, new Date(2026, 10, 16)); assert.ok(html.includes('Test &lt;Me&gt;')); assert.ok(html.includes('Tamarind') && html.includes('present')); assert.ok(!/9999|12345/.test(html)); assert.ok(html.includes('BLS') && !html.includes('ACLS'));
  assert.ok(!/<script/i.test(html));
  const l = CV.lessons(s, { employer: 'Tamarind Group' }); assert.ok(l.some(x => x.level === 'warn' && /would not go back/.test(x.text))); assert.ok(l.some(x => /food, living quarters/.test(x.text)));
  assert.equal(CV.lessons(s, { employer: 'Brand New Hospital' }).filter(x => x.level === 'warn').length, 0);
});
await t('.ics: one event per shift with stable UIDs, folded lines, optional alarm', () => {
  const { text, count } = ICS.shiftsIcs(base, new Date(2026, 10, 1), 30, { alarmMin: 60 });
  assert.equal(count, 22); assert.ok(text.includes('UID:mandarin-2026-11-09@')); assert.ok(text.includes('TRIGGER:-PT60M')); assert.ok(text.split('\r\n').every(l => l.length <= 75)); assert.ok(text.startsWith('BEGIN:VCALENDAR'));
});
await t('Claude inbox: posting/swap/nurse only, decided ones never offered again, stale dates dropped', () => {
  // a swap you already did (yesterday, last week) is still offered for a month: it changes your hours and who owes whom (2.4.1);
  // a posting for a past day and a swap older than that are stale
  const claude = { app: 'claude', updatedAt: '2026-11-16T05:00:00Z', inbox: [{ id: 's1', type: 'swap', date: '2026-11-21', code: 'D1', with: 'Dr Bo Bright' }, { id: 't1', type: 'task', title: 'Not for Mandarin' }, { id: 'old', type: 'swap', date: '2026-10-01', code: '' },
    { id: 'yday', type: 'swap', date: '2026-11-15', code: '', with: 'Dr Bo Bright' }, { id: 'oldpost', type: 'posting', date: '2026-11-15', postings: [{ nurse: 'Ann' }] }] };
  const p0 = IN.pending(base, { claude }, new Date(2026, 10, 16)); assert.deepEqual(p0.map(x => x.item.id).sort(), ['s1', 'yday']);
  const y = IN.accept(base, p0.find(x => x.item.id === 'yday')); assert.equal(y.state.swaps['2026-11-15'].code, ''); assert.equal(y.state.swaps['2026-11-15'].kind, 'swap');
  const p = p0.filter(x => x.item.id === 's1');
  const r = IN.accept(base, p[0]); assert.equal(r.state.swaps['2026-11-21'].with, 'Dr Bo Bright'); assert.equal(r.state.swaps['2026-11-21'].kind, 'swap');
  const left = (st) => IN.pending(st, { claude }, new Date(2026, 10, 16)).map(x => x.item.id);
  assert.deepEqual(left(r.state), ['yday']); assert.deepEqual(left(IN.dismiss(base, 'claude:s1')), ['yday']); assert.deepEqual(left(y.state), ['s1']);
});
await t('contact cards are read only, from Clementine or Citrus; reach links prefer the card’s number', () => {
  DIR.ingest({ contacts: { 'id:2': { phone: '0555555555', insta: '@ann' } }, friends: { f: { rotaKey: 'id:2', nick: 'Annie' } } }, 'citrus');
  assert.equal(DIR.contactOf('id:2').nick, 'Annie'); assert.ok(DIR.contactOf('id:2').friend); const r = DIR.reach('id:2', '0500000000'); assert.equal(r.tel, 'tel:+966555555555'); assert.match(r.insta, /instagram\.com\/ann/);
  assert.equal(DIR.reach('id:3', '0500000000').tel, 'tel:+966500000000'); assert.equal(DIR.source(), 'citrus');
});
await t('old rotas: planned-staffing rows move to rota.coverage on load and never show as people', () => {
  const r = { ...gp, people: [...gp.people, { name: 'Upper Village day', id: '', days: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, String(i % 4)])) }] };
  const c = RP.splitCoverage(r); assert.equal(c.people.length, 3); assert.equal(c.coverage['Upper Village day'][2], 1); assert.equal(RP.splitCoverage(gp), gp, 'nothing to move: same object');
  const clean = ST.sanitize({ rotas: { [r.id]: r } }); assert.equal(clean.rotas[r.id].people.length, 3);
});
await t('a working day without hours (Riyadh Season) is work with no window: myDay reports it as noHours', () => {
  const g2 = { ...gp, people: [{ ...gp.people[0], days: { 9: 'Riyadh Season' } }] }, md = M.myDay({ ...base, rotas: { [g2.id]: g2 } }, new Date(2026, 10, 9));
  assert.equal(md.today, null); assert.equal(md.noHours.code, 'Riyadh Season');
  assert.doesNotThrow(() => HUB.buildStatus({ ...base, rotas: { [g2.id]: g2 } }, new Date(2026, 10, 9, 9)));
});
await t('store: new collections merge record by record with tombstones', () => {
  const a = { ...base, updatedAt: 1, payslips: { '2026-10': { net: 1, at: 1 } }, creds: { c: { name: 'BLS', at: 5 } }, favs: { 'id:2': { at: 1 } } };
  const b = { ...base, updatedAt: 2, payslips: { '2026-09': { net: 2, at: 2 } }, creds: {}, deleted: { 'cred:c': 9 }, favs: {} };
  const m = ST.mergeStates(a, b); assert.ok(m.payslips['2026-10'] && m.payslips['2026-09']); assert.ok(!m.creds.c, 'deleted on the other device'); assert.ok(m.favs['id:2'], 'a fav with no tombstone survives');
});

await t('beta T5: one clock — an edit on a device whose clock is behind still wins; tombstones too', () => {
  const ahead = Date.now() + 600000;
  ST.replaceState({ ...base, swaps: { '2026-11-28': { code: 'D1', note: 'A', at: ahead } }, deleted: {} });
  ST.update(s => ({ ...s, swaps: { ...s.swaps, '2026-11-28': { ...s.swaps['2026-11-28'], note: 'C later', at: Date.now() } } }));
  assert.ok(ST.get().swaps['2026-11-28'].at > ahead, 'the later edit is stamped past everything seen');
  const remote = { ...base, updatedAt: ahead, swaps: { '2026-11-28': { code: 'D1', note: 'A', at: ahead } } };
  assert.equal(ST.mergeStates(ST.get(), remote).swaps['2026-11-28'].note, 'C later');
  ST.update(s => { const m = { ...s.swaps }; delete m['2026-11-28']; return { ...s, swaps: m, deleted: ST.tombstone(s, 'swap:2026-11-28') }; });
  assert.ok(!ST.mergeStates(ST.get(), remote).swaps['2026-11-28'], 'a delete on the slow device holds');
});
await t('beta T5: Replace and Undo hold after a sync (tombstones for what went away)', () => {
  const t0 = Date.now();
  ST.replaceState({ ...base, swaps: { a: { code: 'D1', at: t0 }, b: { code: 'D2', at: t0 } }, deleted: {} });
  const other = ST.get(), before = ST.get();
  ST.replaceState({ ...base, swaps: { a: { code: 'D1', at: t0 } } }, { bump: true, exact: before });
  assert.ok(!ST.mergeStates(ST.get(), other).swaps.b, 'a record the backup did not have stays gone');
  const cur = ST.get(); ST.replaceState(before, { bump: true, exact: cur });
  assert.ok(ST.mergeStates(ST.get(), cur).swaps.b, 'Undo brings it back for good');
});
await t('beta T5: imports — Citrus backups are spotted, foreign keys dropped, no Drive folder carried over', async () => {
  assert.ok(MIG.looksLikeCitrus({ rotas: {}, contacts: {} }) && MIG.looksLikeCitrus({ rotas: {} }) && !MIG.looksLikeCitrus({ app: 'mandarin', rotas: {} }));
  const BC = await import('../docs/js/backup-check.js');
  const r = BC.checkBackup({ app: 'mandarin', rotas: {}, swaps: {}, contacts: { x: { phone: '1' } }, memos: {} });
  assert.ok(r.ok && !('contacts' in r.state) && !('memos' in r.state));
  const w = MIG.workPart({ rotas: { [gp.id]: gp }, settings: { driveFolder: 'Citrus Maxima', clientId: 'x' }, inboxLog: { 'claude:sw-dis': { status: 'dismissed', at: 1 } }, deleted: { 'slog:2026-11-10:bio': 5 } });
  assert.ok(!('driveFolder' in (w.part.settings || {})) && !('clientId' in (w.part.settings || {})));
  assert.ok(w.part.inboxLog?.['claude:sw-dis'], 'a dismissed proposal stays dismissed'); assert.ok(!w.part.deleted?.['slog:2026-11-10:bio'], 'Citrus study-log tombstones stay out');
});
await t('beta T5: shifts.json roster carries legend codes or the kind of day, never free text', () => {
  const g2 = { ...gp, people: [...gp.people, { name: 'Dr Free Text', id: '9', days: { 9: 'END OF CONTRACT', 10: 'D1' } }] };
  const sh = HUB.buildShifts({ ...base, rotas: { [g2.id]: g2 } }, new Date(2026, 10, 9, 12));
  assert.equal(sh.roster['id:9'].days['2026-11-10'], 'D1'); assert.ok(!/CONTRACT/.test(JSON.stringify(sh)));
  const st = HUB.buildStatus(base, new Date(2026, 10, 4, 9, 30)); assert.match(st.summary, /today N1/); assert.ok(st.actions.length <= 6 && st.actions.some(a => a.id === 'leave'));
});

await t('a stamp days ahead (a wrong phone clock) never drags the clock, and an edit or delete still beats it', () => {
  const far = Date.now() + 5 * 86400000;
  ST.replaceState({ ...base, swaps: { '2026-11-28': { code: 'D1', note: 'far', at: far } }, deleted: {} });
  assert.ok(ST.clock() < Date.now() + 86400000, 'the clock ignores the far-future stamp');
  ST.update(s => ({ ...s, swaps: { ...s.swaps, '2026-11-28': { ...s.swaps['2026-11-28'], note: 'mine', at: Date.now() } } }));
  assert.ok(ST.get().swaps['2026-11-28'].at > far, 'the edit is stamped after the version it replaces');
  const edited = ST.get().swaps['2026-11-28'].at;
  ST.update(s => { const m = { ...s.swaps }; delete m['2026-11-28']; return { ...s, swaps: m, deleted: ST.tombstone(s, 'swap:2026-11-28') }; });
  assert.ok(ST.get().deleted['swap:2026-11-28'] > edited, 'the delete beats it too');
});

await t('weekly Claude loop: a Fri–Thu packet with no notes or pay, and hostile reviews are cut down or refused', async () => {
  const LOOP = await import('../docs/js/claudeloop.js');
  assert.deepEqual(LOOP.weekOf(new Date(2026, 10, 26)), { start: '2026-11-20', end: '2026-11-26' });
  const st = { ...base, shiftLog: { '2026-11-23:gp': { rating: 2, note: 'SECRET patient story', seen: 30, at: 1 } }, payslips: { '2026-10': { net: 12345, at: 1 } } };
  const pk = LOOP.buildPacket(st, new Date(2026, 10, 25, 12), { version: '2.2.0', note: 'Am I doing too many nights?' });
  const txt = JSON.stringify(pk);
  assert.ok(pk.schema === 1 && pk.app === 'mandarin' && pk.week.start === '2026-11-20' && pk.shifts.length === 7);
  assert.ok(!/SECRET|12345/.test(txt), 'no shift-log notes or pay in the packet');
  assert.ok(pk.questions.some(q => q.kind === 'note'));
  assert.equal(LOOP.parseReview({ app: 'orange', schema: 1, week: { start: '2026-11-20' } }), null, 'another app’s review is refused');
  const r = LOOP.parseReview(JSON.stringify({ app: 'mandarin', schema: 1, week: { start: '2026-11-20', end: '2026-11-26' }, headline: 'x'.repeat(900), score: { value: 300 }, focus: ['a', 'b', 'c', 'd'], answers: [{ q: 'note:2026-11-20', text: 'ok', action: { kind: 'delete-everything' } }], shipped: [{ version: 'evil', what: 'x' }] }));
  assert.ok(r.headline.length === 240 && r.score.value === 100 && r.focus.length === 3 && !('action' in r.answers[0]) && !r.shipped.length);
});
await t('shifts.json days carry the kind of day every app uses (first-night, night, postnight, day, off)', () => {
  const lg = { D1: { code: 'D1', hours: hrs(480, 1200) }, N1: { code: 'N1', hours: hrs(1200, 480, 1) } };
  const r = { id: 'g', unit: 'GP', unitKind: 'gp', year: 2026, month: 11, daysInMonth: 30, legend: lg, people: [{ name: 'Me', id: '1', days: { 1: 'N1', 2: 'N1', 3: '', 4: 'D1' } }] };
  const sh = HUB.buildShifts({ rotas: { g: r }, me: { id: '1', name: 'Me' } }, new Date(2026, 10, 8));
  assert.deepEqual(sh.days.slice(0, 5).map(d => d.dayKind), ['first-night', 'night', 'postnight', 'day', 'off']);
});
await t('a payslip PDF’s text fills only the amounts it names (Arabic digits too)', () => {
  const r = P.parsePayslip('Payslip November 2026\nBasic Salary 8,000.00\nبدل السكن ٢٠٠٠\nTransport 800.00\nGross 11,000.00\nTotal Deductions 780.00\nNet Pay 10,220.00');
  assert.ok(r.basic === 8000 && r.housing === 2000 && r.transport === 800 && r.deductions === 780 && r.net === 10220 && r.month === '2026-11' && r.other === 200 && !r.found.includes('gross'));
});

await t('a legend that lists hours per code and places per group still gives each code its place (Upper vs Lower Village)', () => {
  const lg = { 'D1/D2': { desc: '9:00-21:00', hours: hrs(540, 1260) }, D1: { desc: '9:00-21:00', hours: hrs(540, 1260) }, D2: { desc: '9:00-21:00', hours: hrs(540, 1260) }, 'D1 \\ N1 \\ E1': { desc: 'Upper Village' }, 'D2 \\ N2 \\ E2': { desc: 'Lower Village' }, N1: { desc: 'Upper Village' } };
  assert.equal(RP.interpretCode('D1', lg, 'gp').site, 'Upper Village');
  assert.equal(RP.interpretCode('D2', lg, 'gp').site, 'Lower Village');
  assert.equal(RP.interpretCode('D2', lg, 'gp').hours.start, 540);
  assert.equal(RP.interpretCode('N1', lg, 'gp').site, 'Upper Village');
});

await t('the joined specialists’ schedule (December 2026: no "(FSED)", a Location column, DV and PR) is the FSED rota, never the GP rota', () => {
  // made-up names and numbers, laid out like the real sheet: legend Shift | Regular Hours | Location, unit without "(FSED)"
  const g = [];
  const put = (r, c, v) => { (g[r] ||= [])[c] = v; };
  put(2, 2, 'Shift'); put(2, 3, 'Regular Hours'); put(2, 4, 'Location');
  [['D', '09:00 AM-09:00 PM', 'FSED'], ['N', '09:00 PM-09:00 AM', 'FSED'], ['DV', '09:00 AM-09:00 PM', 'Upper Village'], ['PR', '09:00 AM-09:00 PM', 'OFF PROJECT'],
   ['AD', '09:00 AM-05:00 PM', 'Admin'], ['AL/EL', 'Annual leave / Eid leave', 'OFF']].forEach(([a, b, c], i) => { put(3 + i, 2, a); put(3 + i, 3, b); put(3 + i, 4, c); });
  put(13, 2, 'Unit/Department'); put(13, 4, 'Qiddiya-EMERGENCY'); put(14, 2, 'Month&Year'); put(14, 4, 'December 2026');
  const hdr = ['SN', 'HMG-ID', 'NAME', 'Title', 'Mobile #']; hdr.forEach((v, i) => put(15, 1 + i, v));
  for (let d = 1; d <= 31; d++) { put(15, 5 + d, d); put(16, 5 + d, ['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'][(d - 1) % 7]); }
  const row = (r, sn, id, name, days) => { put(r, 1, sn); put(r, 2, id); put(r, 3, name); put(r, 4, 'Specialist'); put(r, 5, '0500000000'); for (const [d, c] of Object.entries(days)) put(r, 5 + +d, c); };
  row(17, 1, '100001', 'Dr. Test One', { 1: 'D', 2: 'N', 3: 'DV', 4: 'PR', 5: 'AL' });
  row(18, 2, '100002', 'Dr. Test Two', { 1: 'DV', 2: 'AD' });
  for (let r = 0; r < g.length; r++) g[r] ||= [];
  const rota = RP.parseRotaGrid(g, { sourceName: 'test.xlsx' });
  assert.equal(rota.unitKind, 'fsed'); assert.equal(rota.id, 'fsed-2026-12'); assert.deepEqual(rota.covers, ['fsed', 'uv']);
  const lg = RP.serializeRota(rota).legend, at = (c) => RP.interpretCode(c, lg, rota.unitKind);
  assert.equal(at('D').site, 'FSED'); assert.equal(at('N').hours.start, 21 * 60);
  assert.equal(at('DV').kind, 'work'); assert.equal(at('DV').site, 'Upper Village'); assert.equal(at('DV').type, 'D'); assert.equal(at('DV').label, 'Day · Upper Village');
  assert.equal(RP.specKind(rota.unitKind, at('DV')), 'uv'); assert.equal(RP.specKind(rota.unitKind, at('D')), 'fsed');
  assert.equal(at('PR').kind, 'other'); assert.equal(at('AL').kind, 'leave'); assert.equal(at('AD').label, 'Admin day');
  // the GP rota's legend (D1, D2…) stays the GP rota even with a Location column
  assert.equal(RP.specialistKind('gp', { D1: { site: 'Upper Village' }, D: { site: 'FSED' } }).unitKind, 'gp');
  // the old FSED and Upper Village files keep their own kinds
  assert.equal(RP.specialistKind('uv', { D: {} }).unitKind, 'uv');
});
if (fails) { console.log(`${fails} FAILED`); process.exit(1); }
