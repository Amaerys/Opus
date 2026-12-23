// The overtime (field medicine) days of people who are on your own rota (pure). The overtime sheet lists many more people: anyone who
// is not on a rota you loaded is skipped and never stored, and for the ones who are, only the day and its code are kept (the place comes
// from the code): no phone, no ID, no name from that sheet. state.fieldTeam['2026-12'] = { at, from: first day read, to: last day read,
// people: { 'id:123' (the rota's own key): { 5: 'BL-M' } } }. It is for looking inside the app only: never in a shared image, .ics, export or shifts.json.
// One way out (2.25): hub.js writes the day and the code by rota key to overtime.json in the owner's own Drive folder, for their people app.
import { shiftOf, split } from './field.js';
import { keyOf, addDays, atMin, pad2 } from './util.js';
import { sameName } from './names.js';
export { sameName };

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
export const personKey = (p) => (p.id ? `id:${p.id}` : `name:${String(p.name).toLowerCase()}`);
const mine = (s, p) => !!s.me && (s.me.id && p.id ? String(s.me.id) === String(p.id) : p.name.toLowerCase() === String(s.me.name || '').toLowerCase());
export const ymKey = (y, m) => `${y}-${pad2(m)}`;

/** The people an overtime sheet may be matched with: everyone on your loaded rotas (nurses apart), you left out. The rotas nearest to the month count first. */
export function rotaPeople(s, ym = null) {
  const out = new Map(), at = ym ? ym.year * 12 + ym.month : 0;
  for (const r of Object.values(s.rotas || {}).filter(r => r && r.unitKind !== 'nurse').sort((a, b) => (ym ? Math.abs(a.year * 12 + a.month - at) - Math.abs(b.year * 12 + b.month - at) : (b.year * 12 + b.month) - (a.year * 12 + a.month)))) for (const p of r.people || []) { const k = personKey(p); if (p.name && !mine(s, p) && !out.has(k)) out.set(k, { key: k, id: p.id || '', name: p.name, person: p }); }
  return [...out.values()];
}
/**
 * One line of the sheet → { key, sure } or null. By staff number first. A number that fits while the name shares nothing, and a name that
 * fits under another number, are questions, never a match made quietly; two people who fit the same name are a question for each.
 */
export function match(line, people) {
  const id = clean(line.id), byId = id && people.find(p => p.id && String(p.id) === id); if (byId) return { key: byId.key, sure: !clean(line.name) || sameName(line.name, byId.name) > 0, by: 'id' };
  const l = people.filter(p => sameName(line.name, p.name) === 2); return l.length === 1 ? { key: l[0].key, sure: false, by: 'name' } : null;
}
/** lines: [{ id, name, days: { d: code } }] → { people: { key: days } (sure), ask: [{ line, key }], skipped: how many are not on your rota } */
export function matchAll(lines, people) {
  const out = {}, ask = [], used = new Set(); let skipped = 0; const got = lines.map(line => ({ line, m: match(line, people) })).sort((a, b) => !!b.m?.sure - !!a.m?.sure);
  for (const { line, m } of got) { if (!m || used.has(m.key)) { skipped++; continue; } if (!Object.keys(line.days).length) { if (m.sure) { out[m.key] = {}; used.add(m.key); } continue; } if (m.sure) { out[m.key] = line.days; used.add(m.key); } else ask.push({ line, key: m.key, by: m.by }); }
  return { people: out, ask: ask.filter(a => !used.has(a.key)), skipped };
}
/** Every line of an overtime grid (from Excel) with its number, name and days. cols: the day columns, as readMyRow finds them. */
export function linesOf(grid, cols) {
  let head = null; for (const row of grid.slice(0, 40)) { const n = (row || []).findIndex(v => clean(v).toLowerCase() === 'full name'), i = (row || []).findIndex(v => clean(v).toLowerCase() === 'national id'); if (n >= 0) { head = { n, i }; break; } } if (!head) return [];
  const out = []; for (const row of grid) { const name = clean((row || [])[head.n]), id = head.i >= 0 ? clean(row[head.i]) : ''; if (!/[a-z\u0600-\u06ff]{2}/i.test(name) || /^full name$/i.test(name)) continue; const days = {}; cols.forEach((c, k) => { const v = clean(row[c]); if (v && v.length <= 16) days[k + 1] = v; }); out.push({ id, name, days }); } return out;
}

const cleanDays = (days, n) => { const o = {}; for (const [d, c] of Object.entries(days || {})) if (+d >= 1 && +d <= n && clean(c)) o[+d] = clean(c).slice(0, 16); return o; };
/** What a new reading of a month changes: [{ key, name, add: [d], gone: [d], other: [{ d, was, now }] }] — only days inside from…to, only people the reading holds. */
export function diff(s, ym, next, { from = 1, to = 31 } = {}) {
  const old = s.fieldTeam?.[ymKey(ym.year, ym.month)]?.people || {}, names = new Map(rotaPeople(s, ym).map(p => [p.key, p.name])), out = [];
  for (const key of new Set([...Object.keys(next)])) { const a = old[key] || {}, b = next[key] || {}, r = { key, name: names.get(key) || '', add: [], gone: [], other: [] }; for (let d = from; d <= to; d++) { if (a[d] && !b[d]) r.gone.push(d); else if (!a[d] && b[d]) r.add.push(d); else if (a[d] && split(a[d]).base !== split(b[d]).base) r.other.push({ d, was: a[d], now: b[d] }); } if (r.add.length || r.gone.length || r.other.length) out.push(r); }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
/** The state with that reading in: people it holds are replaced on the days it covers; people or days it does not show stay. */
export function put(s, ym, next, { from = 1, to = 31 } = {}, now = Date.now()) {
  const k = ymKey(ym.year, ym.month), n = new Date(ym.year, ym.month, 0).getDate(), old = s.fieldTeam?.[k], ok = new Set(rotaPeople(s, ym).map(p => p.key)), people = {}; for (const [key, days] of Object.entries(old?.people || {})) people[key] = { ...days };
  for (const [key, days] of Object.entries(next)) { if (!ok.has(key)) continue; const d = people[key] || {}; for (let i = from; i <= to; i++) delete d[i]; Object.assign(d, cleanDays(Object.fromEntries(Object.entries(days).filter(([x]) => +x >= from && +x <= to)), n)); if (Object.keys(d).length) people[key] = d; else delete people[key]; }
  const deleted = { ...(s.deleted || {}) }; delete deleted[`fteam:${k}`]; return { ...s, fieldTeam: { ...(s.fieldTeam || {}), [k]: { at: now, people } }, deleted };
}

const cache = new WeakMap();
function monthOf(s, y, m) {
  const rec = s.fieldTeam?.[ymKey(y, m)]; if (!rec?.people || typeof rec.people !== 'object') return null; let c = cache.get(rec); if (c && c.rotas === s.rotas && c.me === s.me) return c;
  c = { rotas: s.rotas, me: s.me, who: new Map(rotaPeople(s, { year: y, month: m }).map(p => [p.key, p.person])) }; cache.set(rec, c); return c;
}
/** Colleagues on overtime on a date: Map key → { key, person, code, shift, window }. Someone no longer on any rota you hold is not shown. */
export function teamOn(s, date) {
  const out = new Map(), c = monthOf(s, date.getFullYear(), date.getMonth() + 1); if (!c) return out; const people = s.fieldTeam[ymKey(date.getFullYear(), date.getMonth() + 1)].people, d = date.getDate();
  for (const [key, days] of Object.entries(people)) { const code = clean(days?.[d]), person = c.who.get(key); if (!code || !person) continue; const shift = shiftOf(code, s), w = shift.hours; out.set(key, { key, person, field: true, code: shift.code + shift.marks, shift, window: w ? { start: atMin(date, w.start), end: w.overnight ? atMin(addDays(date, 1), w.end) : atMin(date, w.end) } : null }); }
  return out;
}
/** Colleagues at your own overtime place at the same time: [entry] by name. mine: your entry (field.js fieldOn). */
export function withYou(s, date, mineOn) {
  if (!mineOn) return []; const p = (x) => (x.shift.place || split(x.code).base).toLowerCase();
  return [...teamOn(s, date).values()].filter(x => p(x) === p(mineOn) && (!x.window || !mineOn.window || (x.window.start < mineOn.window.end && mineOn.window.start < x.window.end))).sort((a, b) => a.person.name.localeCompare(b.person.name));
}
export const hasTeam = (s, date) => !!s.fieldTeam?.[ymKey(date.getFullYear(), date.getMonth() + 1)];
