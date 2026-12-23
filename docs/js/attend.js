// When you really arrived and left, and swipes that were missed (pure). For the days it matters: the transport was late, the reader
// was down. state.attend[dateKey] = { in: 'HH:MM', out: 'HH:MM', missIn, missOut, why, sent, at }, keyed by the day the shift
// started on. `form()` writes one plain text per day to send to whoever asks for it; Opus knows no workplace's rules or forms,
// and the text holds no staff number: that is yours to add where it is asked for.
import { myDay } from './model.js';
import { fromKey, fmtDate, DAY_NAMES } from './util.js';
import { shiftName } from './sites.js';
import { zoneOf } from './zones.js';

export const WHY = ['The transport was late', 'The reader did not work', 'I did not have my card'];
const DAY = /^\d{4}-\d\d-\d\d$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3), hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const of = (s, key) => s.attend?.[key] || null;
const empty = (r) => !r.in && !r.out && !r.missIn && !r.missOut && !r.why;

/** Save or change a day. patch: { in, out, missIn, missOut, why, sent }. A bad time is ignored; a day left with nothing is removed. */
export function put(s, key, patch, now = Date.now()) {
  if (!DAY.test(key)) return s;
  const next = { ...(s.attend?.[key] || {}), key };
  for (const f of ['in', 'out']) if (patch[f] !== undefined) { if (TIME.test(patch[f] || '')) next[f] = patch[f]; else if (!patch[f]) delete next[f]; }
  for (const f of ['missIn', 'missOut']) if (patch[f] !== undefined) { if (patch[f]) next[f] = true; else delete next[f]; }
  if (patch.why !== undefined) { const w = String(patch.why || '').replace(/\s+/g, ' ').trim().slice(0, 160); if (w) next.why = w; else delete next.why; }
  if (patch.sent !== undefined) { if (patch.sent) next.sent = patch.sent === true ? now : +patch.sent || now; else delete next.sent; }
  if (!next.missIn && !next.missOut) delete next.sent;   // nothing to report: nothing was sent
  if (empty(next)) return remove(s, key, now);
  next.at = now;
  const deleted = { ...(s.deleted || {}) }; delete deleted[`att:${key}`];
  return { ...s, attend: { ...(s.attend || {}), [key]: next }, deleted };
}
export function remove(s, key, now = Date.now()) {
  if (!s.attend?.[key]) return s; const m = { ...s.attend }; delete m[key];
  return { ...s, attend: m, deleted: { ...(s.deleted || {}), [`att:${key}`]: now } };
}
/** The shift of that day → { label, start: 'HH:MM', end: 'HH:MM' } or null. */
export function shiftOf(s, key) {
  const md = myDay(s, fromKey(key)), e = md.today || md.noHours || md.field; if (!e) return null;
  const label = md.er || md.noHours ? `${e.shift.label || shiftName(e.code, e.shift)}` : `Overtime · ${zoneOf(e.shift).name || e.code}`;
  return { label, ...(e.window ? { start: hm(e.window.start), end: hm(e.window.end) } : {}) };
}
/** Minutes late (arrived after the start) and minutes early (left before the end), 0 when on time or unknown. A shift that ends
 *  after midnight is left the next morning, so only a leaving time after noon is compared for a shift that ends before noon. */
export function gaps(s, key) {
  const r = of(s, key), sh = shiftOf(s, key); if (!r || !sh?.start) return { late: 0, early: 0 };
  const late = r.in ? Math.max(0, mins(r.in) - mins(sh.start)) : 0, overnight = mins(sh.end) <= mins(sh.start);
  const early = r.out && !overnight ? Math.max(0, mins(sh.end) - mins(r.out)) : r.out && overnight && mins(r.out) < mins(sh.end) ? mins(sh.end) - mins(r.out) : 0;
  return { late: late > 600 ? 0 : late, early: early > 600 ? 0 : early };
}
/** Days with a missed swipe that was not reported yet, oldest first. */
export const pending = (s) => Object.values(s.attend || {}).filter(r => r && DAY.test(r.key || '') && (r.missIn || r.missOut) && !r.sent).sort((a, b) => a.key.localeCompare(b.key));
/** Every day of a month, newest first, and the month in numbers. */
export function month(s, y, m) {
  const p = `${y}-${String(m).padStart(2, '0')}`, days = Object.values(s.attend || {}).filter(r => r?.key?.startsWith(p)).sort((a, b) => b.key.localeCompare(a.key));
  return { days, late: days.filter(r => gaps(s, r.key).late > 0).length, missed: days.filter(r => r.missIn || r.missOut).length, toReport: days.filter(r => (r.missIn || r.missOut) && !r.sent).length };
}
/** "arrived 08:20 (20 min late) · left 20:05 · swipe in missed, not reported yet" */
export function line(s, key) {
  const r = of(s, key); if (!r) return ''; const g = gaps(s, key), miss = [r.missIn ? 'in' : '', r.missOut ? 'out' : ''].filter(Boolean).join(' and ');
  return [r.in ? `arrived ${r.in}${g.late ? ` (${g.late} min late)` : ''}` : '', r.out ? `left ${r.out}${g.early ? ` (${g.early} min early)` : ''}` : '', miss ? `swipe ${miss} missed, ${r.sent ? 'reported' : 'not reported yet'}` : ''].filter(Boolean).join(' · ');
}
/** One plain text for one day: what to send when a swipe was missed, or the real times when you were late. */
export function form(s, key) {
  const r = of(s, key); if (!r) return ''; const d = fromKey(key), sh = shiftOf(s, key), miss = r.missIn || r.missOut;
  const swipe = (missed, t, verb) => (missed ? `missed${t ? ` (${verb} ${t})` : ''}` : t || '');
  return [`${miss ? 'Missed swipe' : 'Arrival and leaving times'}: ${DAY_NAMES[d.getDay()]} ${fmtDate(d)}`, s.me?.name ? `Name: ${s.me.name}` : '', sh ? `Shift: ${sh.label}${sh.start ? `, ${sh.start}–${sh.end}` : ''}` : '',
    swipe(r.missIn, r.in, 'arrived') ? `${miss ? 'Swipe in' : 'Arrived'}: ${swipe(r.missIn, r.in, 'arrived')}` : '', swipe(r.missOut, r.out, 'left') ? `${miss ? 'Swipe out' : 'Left'}: ${swipe(r.missOut, r.out, 'left')}` : '', r.why ? `Reason: ${r.why}` : ''].filter(Boolean).join('\n');
}
