// Your corrections, swaps and covers as a history (pure). A correction lives in state.swaps[dateKey] = {code, with, note, kind, at}.
// kind: 'swap' (you traded shifts with someone) · 'gave' (you covered someone's shift: they owe you one) ·
//       'got' (someone covered yours: you owe them) · 'leave' · 'cancel' (shift cancelled) · 'fix' (the rota was wrong).
// Older records have no kind: it is read from the record (a colleague → swap, a leave code → leave, else fix).
import { interpretCode } from './rota-parser.js';
import { dayInfo } from './model.js';
import { fromKey, keyOf, fmtDate, DAY_NAMES } from './util.js';
import { shiftName } from './sites.js';

export const KINDS = [['swap', 'Swap', 'You traded shifts'], ['gave', 'I covered', 'You worked their shift: they owe you one'], ['got', 'Covered for me', 'They worked yours: you owe them'], ['leave', 'Leave', ''], ['cancel', 'Cancelled', 'The shift did not happen'], ['fix', 'Rota fix', 'The rota had it wrong']];
export const KIND_LABEL = Object.fromEntries(KINDS.map(([k, l]) => [k, l]));
export const COUNT_WORD = { swap: 'swaps', gave: 'covers I did', got: 'covered for me', leave: 'leave', cancel: 'cancelled', fix: 'fixes' };   // "3 covers I did", never "3 i covered" (T2-16)
const COUNT_ONE = { swap: 'swap', gave: 'cover I did', got: 'cover for me', leave: 'leave day', cancel: 'cancelled', fix: 'fix' };
/** "1 cover I did", "3 covers I did": the count with the right word. */
export const countWords = (kind, n) => `${n} ${(n === 1 ? COUNT_ONE[kind] : COUNT_WORD[kind]) || KIND_LABEL[kind]?.toLowerCase() || kind}`;
export function kindOf(x) {
  if (x?.kind && KIND_LABEL[x.kind]) return x.kind;
  if (interpretCode(x?.code || '', {}, 'gp').kind === 'leave') return 'leave';
  return x?.with ? 'swap' : 'fix';
}
/** Every correction, newest first: [{key, date, kind, code, raw, with, note}]. `raw` is what the rota said (when it is loaded). */
export function list(s) {
  return Object.entries(s.swaps || {}).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && v).map(([key, v]) => {
    const date = fromKey(key), info = dayInfo(s, date), raw = info.mine ? String(info.mine.person.days[date.getDate()] || '') : null;
    return { key, date, kind: kindOf(v), code: v.code || '', raw, with: v.with || '', note: v.note || '', at: v.at || 0 };
  }).sort((a, b) => b.key.localeCompare(a.key));
}
/** Who owes whom: + they owe you (you covered them), − you owe them. Only colleagues with a non-zero balance or any swap. */
export function balances(s) {
  const by = new Map();
  for (const x of list(s)) {
    if (!x.with) continue;
    const nm = String(x.with).replace(/\s*[-–]\s*(TL|team leader|in ?charge|IC)\s*$/i, '').trim(), id = nm.toLowerCase();   // " - TL" is a role, not another person (T2-17)
    const b = by.get(id) || { name: nm, gave: 0, got: 0, swaps: 0, last: null };
    if (x.kind === 'gave') b.gave++; else if (x.kind === 'got') b.got++; else if (x.kind === 'swap') b.swaps++;
    if (!b.last || x.key > keyOf(b.last)) b.last = x.date;
    by.set(id, b);
  }
  return [...by.values()].map(b => ({ ...b, balance: b.gave - b.got })).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance) || b.swaps - a.swaps);
}
/** Counts for the month: {swap, gave, got, leave, cancel, fix} */
export function monthCounts(s, y, m) {
  const p = `${y}-${String(m).padStart(2, '0')}`, out = { swap: 0, gave: 0, got: 0, leave: 0, cancel: 0, fix: 0 };
  for (const x of list(s)) if (x.key.startsWith(p)) out[x.kind]++;
  return out;
}

// ───────── a two-day swap in one step (2.7.0): you give one day and take another, with the same colleague
const UP = (c) => String(c || '').toUpperCase();
const gpOf = (info) => info.rotas.find(r => r.unitKind === 'gp') || info.mine?.rota || null;
/** What the rota itself says for you and for `withName` on `date`: { mine, theirs, known } ('' = off; known = both are in that day's rota). */
export function rotaPair(s, date, withName) {
  const info = dayInfo(s, date), gp = gpOf(info), d = date.getDate();
  const them = gp?.people.find(p => p.name === withName), me = info.mine?.person;
  return { mine: me ? String(me.days[d] || '') : '', theirs: them ? String(them.days[d] || '') : '', known: !!(them && me) };
}
/** The days you could trade with `withName` around `date` (31 days each way, never `date` itself): the days where the rota gives
 *  the two of you different shifts. → [{ date, key, mine, theirs }] oldest first. */
export function pairDays(s, date, withName, span = 31) {
  const out = [];
  if (!withName) return out;
  for (let i = -span; i <= span; i++) {
    if (!i) continue;
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + i), r = rotaPair(s, d, withName);
    if (r.known && UP(r.mine) !== UP(r.theirs)) out.push({ date: d, key: keyOf(d), mine: r.mine, theirs: r.theirs, overtime: s.field?.[keyOf(d)]?.code || '' });
  }
  return out;
}
/** The two corrections of a two-day swap: on each day you take what the rota gave `withName` (their shift, or off).
 *  → { recs: { [key]: rec, [key]: rec } } or { error } when a day is unknown or nothing would change on it. */
export function pairSwap(s, dateA, dateB, withName, note = '', now = Date.now()) {
  if (!withName) return { error: 'Pick who the swap is with.' };
  const ka = keyOf(dateA), kb = keyOf(dateB);
  if (ka === kb) return { error: 'Pick a different day for the other half of the swap.' };
  const recs = {};
  for (const [date, key, other] of [[dateA, ka, kb], [dateB, kb, ka]]) {
    const r = rotaPair(s, date, withName), day = `${date.getDate()}/${date.getMonth() + 1}`;
    if (!r.known) return { error: `No rota with both of you for ${day}.` };
    if (UP(r.mine) === UP(r.theirs)) return { error: `Nothing to swap on ${day}: the rota gives you both the same that day.` };
    recs[key] = { code: r.theirs, with: withName, note: String(note || '').slice(0, 200), kind: 'swap', pair: other, at: now };
  }
  return { recs };
}
/** The other day of a two-day swap this correction belongs to (its key), when that day still points back; else ''. */
export const pairOf = (s, key) => { const p = s.swaps?.[key]?.pair; return p && s.swaps?.[p]?.pair === key ? p : ''; };


// ───────── the message that tells the team about a swap or a cover (2.30)
const hm2 = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const bareName = (n) => String(n || '').replace(/\s*[-–]\s*(TL|team leader|in ?charge|IC)\s*$/i, '').trim();
/** "UPV day 09:00–21:00" for a rota code on that day; '' when the code is off or unknown. */
function shiftWords(s, date, code) {
  if (!code) return ''; const rota = gpOf(dayInfo(s, date)), sh = interpretCode(code, rota?.legend || {}, 'gp'); if (sh.kind !== 'work') return '';
  return `${shiftName(code, sh) || code}${sh.hours ? ` ${hm2(sh.hours.start)}–${hm2(sh.hours.end)}` : ''}`;
}
/** Who works what on each day of the swap or cover `key` belongs to, as a message for the group or the team leader, with the line
 *  that asks the colleague to confirm (or says they have). Never the note: a reason is private and is yours to add.
 *  → { title, them, text } or null when that day is no swap or cover with a colleague. */
export function message(s, key, { confirmed = false } = {}) {
  const rec = s.swaps?.[key], kind = rec ? kindOf(rec) : ''; if (!rec?.with || !['swap', 'gave', 'got'].includes(kind)) return null;
  const me = s.me?.name || 'Me', them = bareName(rec.with), keys = [key, pairOf(s, key)].filter(Boolean).sort();
  const lines = keys.map(k => {
    const r = s.swaps[k], kd = kindOf(r), date = fromKey(k), rp = rotaPair(s, date, r.with), day = `${DAY_NAMES[date.getDay()]} ${fmtDate(date)}`;
    const now = shiftWords(s, date, r.code), was = shiftWords(s, date, rp.mine), paren = (w) => (w ? ` (${w})` : '');
    if (kd === 'got') return `${day}: ${them} works ${me}’s shift${paren(was)}.`;
    if (kd === 'gave') return `${day}: ${me} works ${them}’s shift${paren(now)}.`;
    if (now && was) return `${day}: ${me} works ${now}; ${them} works ${was}.`;
    if (now) return `${day}: ${me} works ${them}’s shift${paren(now)}; ${them} is off.`;
    return `${day}: ${them} works ${me}’s shift${paren(was)}; ${me} is off.`;
  });
  const title = kind === 'swap' ? 'Shift swap' : 'Shift cover';
  return { title, them, text: `${title}: ${me} and ${them}\n\n${lines.join('\n')}\n\n${confirmed ? `${them} has confirmed.` : `${them}, please confirm by replying to this message.`}` };
}
