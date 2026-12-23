// What Citrus hands over (pure). The owner types one line in Citrus, confirms it there, and the part for Opus arrives here: for now
// one type, 'shift-note' (a few words and a mood for the shift of a day). It comes through Citrus's own file (outbox.json, read at
// each sync) or by link (?do=take#item=…, shown first and saved on a tap: anyone can write such a link).
// Each item is kept once as state.fromCitrus['cx-<id>'] = { id, s: 'done' | 'ask' | 'no', type, date, time, text, mood, key, why, at }:
// a record or a tombstone with that id means "already dealt with", so a second device, a second sync or the same link saves nothing
// twice and nothing he removed comes back. `taken()` is what status.json says back to Citrus: the outcome, never the words.
import * as SL from './shiftlog.js';
import { myDay, dayInfo } from './model.js';
import { fromKey, keyOf, addDays } from './util.js';

export const CONTRACT = 1, ACCEPTS = ['shift-note'], FILE = 'outbox.json', KEEP_DAYS = 60;
const DAY = /^\d{4}-\d\d-\d\d$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/, ID = /^[A-Za-z0-9_-]{1,40}$/, MAX_TEXT = 4000, DAY_MS = 864e5;
export const ridOf = (id) => `cx-${id}`;

/** One item as Citrus writes it → { id, type, date, time, text, mood } or null (not for Opus, unknown type, or malformed). */
export function cleanItem(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  if (x.to !== 'mandarin' || !ACCEPTS.includes(x.type) || typeof x.id !== 'string' || !ID.test(x.id) || typeof x.date !== 'string' || !DAY.test(x.date) || keyOf(fromKey(x.date)) !== x.date) return null;   // 2026-13-45 is not a day
  const d = x.data && typeof x.data === 'object' && !Array.isArray(x.data) ? x.data : {}, text = typeof d.text === 'string' ? d.text.replace(/\r\n?/g, '\n').trim() : '';
  if (!text || text.length > MAX_TEXT) return null;
  const mood = Number.isInteger(d.mood) && d.mood >= 1 && d.mood <= 5 ? d.mood : 0;
  return { id: x.id, type: x.type, date: x.date, ...(typeof x.time === 'string' && TIME.test(x.time) ? { time: x.time } : {}), text, ...(mood ? { mood } : {}) };
}
/** outbox.json → the items for Opus (at most 200), or null when it is not that file. */
export function readFile(j) {
  if (!j || j.app !== 'citrus' || j.kind !== 'outbox' || !Array.isArray(j.items)) return null;
  const seen = new Set(), out = [];
  for (const x of j.items.slice(0, 2000)) { const it = cleanItem(x); if (it && !seen.has(it.id)) { seen.add(it.id); out.push(it); if (out.length >= 200) break; } }
  return out;
}
/** The item of a link's address (`#item=<base64url of its JSON>`) → cleaned item or null. */
export function fromHash(hash) {
  const m = /[#&]item=([\w-]{8,12000})/.exec(String(hash || '')); if (!m) return null;
  try { const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), bytes = Uint8Array.from(bin, c => c.charCodeAt(0)); return cleanItem(JSON.parse(new TextDecoder().decode(bytes))); } catch { return null; }
}
export const known = (s, id) => !!(s.fromCitrus?.[ridOf(id)] || s.deleted?.[`cx:${ridOf(id)}`]);

const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/** The shift a note of `date` belongs to → its keys (the day a shift started on). One key is an answer; none or two is a question.
 *  A night that ended that morning counts: with a time, the shift that had started by then wins; without one, both are offered. */
export function shiftKeys(s, date, time = '') {
  const d = fromKey(date), md = myDay(s, d), own = md.today || md.noHours || md.field ? date : '', tail = md.overnightTail ? keyOf(addDays(d, -1)) : '';
  if (own && tail) { const start = md.today?.window?.start || md.field?.window?.start; if (time && start) return [time < hm(start) ? tail : own]; return [tail, own]; }
  return own ? [own] : tail ? [tail] : [];
}
/** Shifts near that day to choose from when none fits: three days back to one ahead, nearest first. */
export function choices(s, date) {
  const d = fromKey(date), out = [];
  for (const i of [0, -1, 1, -2, -3]) { const x = addDays(d, i), md = myDay(s, x); if (md.today || md.noHours || md.field) out.push(keyOf(x)); }
  return out;
}
const rotaKnown = (s, date) => { const i = dayInfo(s, fromKey(date)); return !!(i.mine || i.field || i.hasRota); };

function place(s, rid, src, { now, key = '', force = false }) {
  const base = { id: rid, type: 'shift-note', date: src.date, ...(src.time ? { time: src.time } : {}), text: src.text, ...(src.mood ? { mood: src.mood } : {}), at: now };
  const put = (rec) => ({ state: { ...s, fromCitrus: { ...(s.fromCitrus || {}), [rid]: rec } }, rec });
  if (!force && !SL.checkNote(src.text).ok) return put({ ...base, s: 'ask', q: 'number', why: 'The note holds a long number: have a look first' });
  const keys = key ? [key] : shiftKeys(s, src.date, src.time);
  if (keys.length !== 1) return put({ ...base, s: 'ask', q: 'shift', ...(force ? { numbersOk: true } : {}), why: keys.length ? 'Two shifts touch that day' : rotaKnown(s, src.date) ? 'No shift on that day in Opus' : 'No rota loaded for that day' });
  const k = keys[0], cur = s.shiftLog?.[k], had = String(cur?.note || '').trim(), dup = had.includes(src.text), rate = !!src.mood && !cur?.rating;
  const next = SL.logShift(s, k, { note: dup ? had : had ? `${had}\n\n${src.text}` : src.text, keepNumbers: true, ...(rate ? { rating: src.mood } : {}) });
  const rec = { ...base, s: 'done', key: k, ...(cur ? {} : { made: true }), ...(rate ? { rated: true } : {}), ...(dup ? { dup: true } : {}) };
  return { state: { ...next, fromCitrus: { ...(next.fromCitrus || {}), [rid]: rec } }, rec };
}
/** Take one item in. → { state, rec } or null when it is already dealt with (a record or a tombstone holds its id). */
export function take(s, item, { now = Date.now(), key = '', force = false } = {}) {
  if (!item || known(s, item.id)) return null;
  return place(prune(s, now), ridOf(item.id), item, { now, key, force });
}
/** Answer one that waits: put it on the shift `key` (or the one that fits by now), `force` after he looked at the number. */
export function resolve(s, rid, { now = Date.now(), key = '', force = false } = {}) {
  const r = s.fromCitrus?.[rid]; if (!r || r.s !== 'ask') return null;
  return place(s, rid, r, { now, key, force: force || !!r.numbersOk });
}
const closed = (r, why, now) => ({ id: r.id, type: r.type, date: r.date, s: 'no', why, at: now });   // the words go: only the outcome stays
/** Set one aside without saving it. */
export function dismiss(s, rid, now = Date.now()) { const r = s.fromCitrus?.[rid]; if (!r || r.s !== 'ask') return s; return { ...s, fromCitrus: { ...s.fromCitrus, [rid]: closed(r, 'Set aside in Opus', now) } }; }
/** Take a saved one back: its words leave the shift's note (and the mood, when it set it), and it does not come in again. */
export function undo(s, rid, now = Date.now()) {
  const r = s.fromCitrus?.[rid]; if (!r || r.s !== 'done') return s;
  let x = s; const log = s.shiftLog?.[r.key];
  if (log) {
    const note = String(log.note || ''), at = r.dup ? -1 : note.lastIndexOf(r.text);
    const left = at < 0 ? note : (note.slice(0, at).replace(/\n+$/, '') + (note.slice(at + r.text.length).trim() ? `\n\n${note.slice(at + r.text.length).trim()}` : '')).trim();
    const unrate = r.rated && log.rating === r.mood, counts = SL.COUNTS.some(([k]) => log[k] !== undefined);
    if (r.made && !left && (unrate || !log.rating) && !counts) x = SL.clearLog(x, r.key);
    else x = SL.logShift(x, r.key, { note: left, keepNumbers: true, ...(unrate ? { rating: null } : {}) });
  }
  return { ...x, fromCitrus: { ...(x.fromCitrus || {}), [rid]: closed(r, 'Taken back in Opus', now) } };
}
/** Those that wait for an answer, oldest first. */
export const asks = (s) => Object.values(s.fromCitrus || {}).filter(r => r?.s === 'ask').sort((a, b) => (a.at || 0) - (b.at || 0));
/** Records older than 90 days go (Citrus drops an item after 60, so it cannot come back). No tombstone: there is nothing to keep out. */
export function prune(s, now = Date.now()) {
  const old = Object.entries(s.fromCitrus || {}).filter(([, r]) => !r || now - (r.at || 0) > 90 * DAY_MS); if (!old.length) return s;
  const m = { ...s.fromCitrus }; for (const [k] of old) delete m[k]; return { ...s, fromCitrus: m };
}
/** What status.json tells Citrus (extra.outbox): the types this version takes, and the outcome of each item of the last 60 days. */
export function statusPart(s, now = Date.now(), base = '') {
  const taken = {}, fresh = (t) => now - (t || 0) <= KEEP_DAYS * DAY_MS;
  for (const [k, t] of Object.entries(s.deleted || {})) if (k.startsWith('cx:cx-') && fresh(t)) taken[k.slice(6)] = { s: 'no', why: 'Removed in Opus' };
  for (const r of Object.values(s.fromCitrus || {})) { if (!r?.id?.startsWith('cx-') || !fresh(r.at)) continue;
    taken[r.id.slice(3)] = { s: r.s, ...(r.s !== 'done' && r.why ? { why: String(r.why).slice(0, 80) } : {}), ...(r.s === 'done' && base ? { url: `${base}?do=open&id=${r.id}` } : {}) }; }
  return { contract: CONTRACT, accepts: ACCEPTS, taken };
}
