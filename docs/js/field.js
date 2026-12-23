// Field medicine: the overtime schedule that runs beside the ER rota (pure). The app calls it "Overtime", the owner's own word for it. It has its own sheet, its own codes and its own hours,
// so it is kept as a second schedule: state.field[dateKey] = {code, note, at}. A day can hold an ER shift, a field shift, both or
// neither, and importing a rota never touches it. Only YOUR days are kept: the field sheet's other rows (names, IDs, phones) never are.
import { shiftName } from './sites.js';
import { zoneLabel } from './zones.js';
import { keyOf, addDays, atMin, pad2 } from './util.js';

/** The code guide of the December 2026 field medicine schedule: code, place, clinic, start, end (24 h). */
const RAW = [
  ['BL', 'BLVD City', 'Main and Clinic 2', '15:00', '03:00'], ['BL-M', 'BLVD City', 'Main', '15:00', '03:00'], ['BL-C', 'BLVD City', 'Clinic 2', '15:00', '03:00'],
  ['BW', 'BLVD World', 'Main, Egypt, America and Sham', '15:00', '02:00'], ['BW-M', 'BLVD World', 'Main', '15:00', '02:00'], ['BW-E', 'BLVD World', 'Egypt', '15:00', '02:00'],
  ['BW-A', 'BLVD World', 'America', '15:00', '02:00'], ['BW-S', 'BLVD World', 'Sham', '15:00', '02:00'],
  ['BJ-M', 'Bujairi', 'Morning', '08:00', '16:00'], ['BJ-E', 'Bujairi', 'Evening', '16:00', '02:00'],
  ['TR', 'Turaif', '', '16:00', '02:00'],
  ['ZL-M', 'Zallal', 'Morning', '08:00', '16:00'], ['ZL-E', 'Zallal', 'Evening', '16:00', '02:00'],
  ['QD', 'Qeddiyah', 'Alhessn', '08:00', '20:00'],
  ['ZO', 'Zoo', '', '08:00', '18:00'], ['GR', 'Grooves', '', '15:00', '02:00'], ['WD', 'Winter Dera', '', '15:00', '01:00'],
  ['PS', 'Power Slap', '', '16:00', '00:00'], ['Zu', 'Zuffa Boxing', '', '13:00', '01:00'], ['UFC', 'UFC Fight Night', '', '15:00', '01:00'],
];
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const mins = (t) => { const m = TIME.exec(String(t || '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
const hoursOf = (start, end) => { const a = mins(start), b = mins(end); if (a == null || b == null) return null; const overnight = b <= a; return { start: a, end: b, overnight, durationMin: (overnight ? b + 1440 : b) - a }; };
const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** A code as written in a cell → { base, marks }: the sheet marks some cells with stars ("ZL-E**") that its guide does not explain,
 *  so the stars are kept as written and the hours come from the code itself. */
export function split(code) { const t = clean(code, 16), m = /^(.*?)(\*+)$/.exec(t); return m ? { base: m[1].trim(), marks: m[2] } : { base: t, marks: '' }; }

/** The guide in use: the built-in codes, then any a field sheet you imported added or changed (settings.fieldGuide). → [{code, place, clinic, start, end, hours}] */
export function guide(state) {
  const out = new Map(RAW.map(([code, place, clinic, start, end]) => [code.toUpperCase(), { code, place, clinic, start, end }]));
  const own = state?.settings?.fieldGuide;
  if (own && typeof own === 'object') for (const [code, g] of Object.entries(own)) { const c = clean(code, 12); if (c && g && typeof g === 'object' && hoursOf(g.start, g.end)) out.set(c.toUpperCase(), { code: c, place: clean(g.place, 40) || c, clinic: clean(g.clinic, 60), start: g.start, end: g.end }); }
  return [...out.values()].map(g => ({ ...g, hours: hoursOf(g.start, g.end) }));
}
const hm = (m) => `${pad2(Math.floor(m / 60) % 24)}:${pad2(m % 60)}`;
/** "QD · Qeddiyah · Alhessn · 08:00–20:00 · 12h": one line of the guide. */
export const guideLine = (g) => `${g.code} · ${[g.place, g.clinic].filter(Boolean).join(' · ')} · ${hm(g.hours.start)}–${hm(g.hours.end)} · ${Math.round(g.hours.durationMin / 6) / 10}h`;

/** A field code → the same shape the rota's shifts have ({kind, label, site, hours, type}), so every screen can draw it.
 *  A code the guide does not know is still a working day, with no hours. */
export function shiftOf(code, state) {
  const { base, marks } = split(code), g = guide(state).find(x => x.code.toUpperCase() === base.toUpperCase());
  if (!g) return { code: base, kind: 'work', field: true, marks, label: `Overtime · ${base}`, site: '', place: '', clinic: '', hours: null, type: '' };
  // morning starts read as a day shift, afternoon starts as an evening: none is a rota "night", though many end after midnight
  // `label` is what the screens say; `out` is what the calendar, .ics and the other apps have always been given
  return { code: g.code, kind: 'work', field: true, marks, label: zoneLabel(g), out: `Overtime · ${[g.place, g.clinic].filter(Boolean).join(' · ')}`, site: g.place, place: g.place, clinic: g.clinic, hours: g.hours, type: g.hours.start >= 720 ? 'E' : 'D' };
}
export const FIELD_ROTA = Object.freeze({ id: 'field', unitKind: 'field', unit: 'Field medicine', legend: {}, people: [] });
/** Your field shift on a date as an entry like the rota's ({code, shift, person, rota, window}), or null. */
export function fieldOn(state, date) {
  const rec = state?.field?.[keyOf(date)]; if (!rec || typeof rec !== 'object' || !clean(rec.code, 16)) return null;
  const shift = shiftOf(rec.code, state), w = shift.hours;
  const window = w ? { start: atMin(date, w.start), end: w.overnight ? atMin(addDays(date, 1), w.end) : atMin(date, w.end) } : null;
  return { field: true, code: shift.code + shift.marks, shift, note: clean(rec.note, 200), window, rota: FIELD_ROTA, person: { name: state.me?.name || 'Me', id: state.me?.id || '', days: {} } };
}
/** Every field shift, oldest first: [{key, code, shift, note}] */
export function list(state) {
  return Object.entries(state?.field || {}).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && v && clean(v.code, 16)).map(([key, v]) => ({ key, code: clean(v.code, 16), shift: shiftOf(v.code, state), note: clean(v.note, 200) })).sort((a, b) => a.key.localeCompare(b.key));
}
/** A month's field work: { shifts, minutes, noHours (shifts whose code has no hours), days: [...] } */
export function monthTotals(state, y, m) {
  const p = `${y}-${pad2(m)}`, days = list(state).filter(x => x.key.startsWith(p));
  return { shifts: days.length, minutes: days.reduce((n, x) => n + (x.shift.hours?.durationMin || 0), 0), noHours: days.filter(x => !x.shift.hours).length, days };
}
/** Minutes of field work inside [from, to), counting an overnight shift's hours on the days they fall. */
export function minutesIn(state, from, to) {
  let n = 0;
  for (let d = addDays(from, -1); d < to; d = addDays(d, 1)) { const f = fieldOn(state, d); if (f?.window) n += Math.max(0, Math.min(f.window.end, to) - Math.max(f.window.start, from)) / 60000; }
  return Math.round(n);
}
/** state with a field shift set on dateKey (code '' removes it). The tombstone is cleared so it merges as a new record. */
export function set(state, dateKey, code, note = '', now = Date.now()) {
  const field = { ...(state.field || {}) }, deleted = { ...(state.deleted || {}) }, c = clean(code, 16);
  if (!c) { if (field[dateKey]) { delete field[dateKey]; deleted[`field:${dateKey}`] = now; } return { ...state, field, deleted }; }
  field[dateKey] = { code: c, note: clean(note, 200), at: now }; delete deleted[`field:${dateKey}`];
  return { ...state, field, deleted };
}
/** Two of your shifts on one day that overlap, or leave under 8 hours between them: a sentence, or ''. a, b: entries with a window. */
export function clash(a, b) {
  if (!a?.window || !b?.window) return '';
  const [x, y] = a.window.start <= b.window.start ? [a, b] : [b, a], gap = (y.window.start - x.window.end) / 60000;
  if (gap < 0) return `${shiftName(x.code, x.shift)} and ${shiftName(y.code, y.shift)} overlap by ${Math.round(Math.min(-gap, (y.window.end - y.window.start) / 60000) / 6) / 10}h.`;
  return gap < 480 ? `Only ${Math.round(gap / 6) / 10}h between ${shiftName(x.code, x.shift)} and ${shiftName(y.code, y.shift)}.` : '';
}

// ── reading a field medicine sheet (a grid of cells from the .xlsx): only your own row is read ──
const cell = (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
/** Is this grid a field medicine schedule? It has a "Full name" / "National ID" header (the ER rota has "NAME" / "Mobile #"). */
export function isFieldGrid(grid) {
  let name = false, nid = false;
  for (const row of (grid || []).slice(0, 40)) for (const v of row || []) { const t = cell(v).toLowerCase(); if (t === 'full name') name = true; else if (t === 'national id') nid = true; }
  return name && nid;
}
const to24 = (t) => { const m = /^(\d{1,2})(?::(\d\d))?\s*(AM|PM)$/i.exec(cell(t)); if (!m) return ''; let hh = +m[1] % 12; if (/pm/i.test(m[3])) hh += 12; return `${pad2(hh)}:${m[2] || '00'}`; };
/** The sheet's own code guide, where it is on the sheet: rows of [code, "Place - Clinic", "3 PM - 2 AM", hours] under a "Shift time" header. → {CODE: {place, clinic, start, end}} */
export function readGuide(grid) {
  const out = {};
  for (let r = 0; r < (grid || []).length; r++) {
    const row = grid[r] || [], ti = row.findIndex(v => /^shift time$/i.test(cell(v))); if (ti < 0) continue;
    const li = row.findIndex(v => /^location/i.test(cell(v))), ci = row.findIndex(v => /code/i.test(cell(v)));
    if (li < 0 || ci < 0) continue;
    for (let q = r + 1; q < grid.length; q++) {
      const g = grid[q] || [], code = cell(g[ci]), tm = /^(.+?)\s*[-–]\s*(.+)$/.exec(cell(g[ti])); if (!code) break; if (!tm) continue;
      const start = to24(tm[1]), end = to24(tm[2]); if (!start || !end || code.length > 12) continue;
      const [place, ...rest] = cell(g[li]).split(/\s+-\s+/), tail = rest.join(' - ').replace(/\s*\(general code\)\s*$/i, ''), part = /\((morning|evening)\)/i.exec(tail);
      const clinic = part ? part[1][0].toUpperCase() + part[1].slice(1).toLowerCase() : tail.toLowerCase() === place.toLowerCase() ? '' : tail;
      out[code] = { place: clean(place, 40), clinic: clean(clinic, 60), start, end };
    }
  }
  return out;
}
/**
 * Your row of a field medicine grid. me: {id, name}. year/month: from the caller (the sheet's title or its file name).
 * The row is found by your ID in the "National ID" column, else by your full name; the day columns are the row of 1…28+ in a line.
 * → { days: {dayNumber: code}, daysInMonth, row: 'found by ID' | 'found by name', guide } or { error }
 */
export function readMyRow(grid, me) {
  if (!isFieldGrid(grid)) return { error: 'This is not a field medicine schedule.' };
  if (!me || !(me.id || me.name)) return { error: 'Pick your row in the ER rota first, so Opus knows which line of the field schedule is yours.' };
  let cols = null;
  for (const row of grid.slice(0, 60)) {
    for (let c = 0; c < (row || []).length && !cols; c++) {
      if (cell(row[c]) !== '1') continue;
      let n = 1; while (cell(row[c + n]) === String(n + 1)) n++;
      if (n >= 28) cols = Array.from({ length: Math.min(n, 31) }, (_, i) => c + i);
    }
    if (cols) break;
  }
  if (!cols) return { error: 'Could not find the row of day numbers (1 to 31) in this field schedule.' };
  const left = (row) => (row || []).slice(0, cols[0]).map(cell), id = cell(me.id), words = (t) => cell(t).toLowerCase().replace(/^dr\.?\s*/, '').split(/[^a-z\u0600-\u06ff]+/).filter(Boolean);
  // the ID is looked for in the "National ID" column (a row number in "#" must never pass for an ID)
  let idCol = -1; for (const row of grid.slice(0, 40)) { idCol = (row || []).findIndex(v => cell(v).toLowerCase() === 'national id'); if (idCol >= 0) break; }
  let mine = id && idCol >= 0 ? grid.find(row => cell((row || [])[idCol]) === id) : null, how = 'found by ID';
  if (!mine) {
    // by name: every word of the shorter name must be in the longer one ("Dr. Sam" never matches on one word alone)
    const w = words(me.name); how = 'found by name';
    const hits = w.length >= 2 ? grid.filter(row => left(row).some(v => { const x = words(v); return x.length >= 2 && w.every(k => x.includes(k)); })) : [];
    if (hits.length === 1) mine = hits[0];
    else return { error: hits.length > 1 ? 'More than one line of this field schedule matches your name.' : `Your line was not found in this field schedule${id ? ` (ID ${id})` : ''}.` };
  }
  const days = {}; cols.forEach((c, i) => { const v = cell(mine[c]); if (v && v.length <= 16) days[i + 1] = v; });
  return { days, daysInMonth: cols.length, row: how, guide: readGuide(grid), cols };
}
