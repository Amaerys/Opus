// The roster in numbers (pure): one person's month against the group, everyone on one day by place and part of day, thin days, and who
// could take a shift. What counts as a shift is what counts in your own month: a working day with hours in the rota. Admin, HQ, SF and
// compound shifts have hours, so they count. A posting the rota gives no hours for (a season, a project) is counted apart, as days.
import { dayInfo, isMe } from './model.js';
import { interpretCode } from './rota-parser.js';
import { keyOf } from './util.js';
import { placeOf, siteName, partOf } from './sites.js';
import { isNight, isLate, isOffSite } from './people-logic.js';
import { fieldOn } from './field.js';
import { coverRest } from './plans.js';
import { teamOn } from './fieldteam.js';

const pk = (p) => (p.id ? `id:${p.id}` : `name:${String(p.name).toLowerCase()}`);
const dateOf = (r, d) => new Date(r.year, r.month - 1, d);
/** Every row of a rota with your corrections and swaps applied: [{ p, key, me, days: [{ code, sh, swap }] }] (days[0] is the 1st). */
export function rowsOf(s, r) {
  const fixed = new Map();
  if (r.unitKind === 'gp') for (let d = 1; d <= r.daysInMonth; d++) if (s.swaps?.[keyOf(dateOf(r, d))]) fixed.set(d, new Map(dayInfo(s, dateOf(r, d)).entries.filter(e => e.rota === r).map(e => [e.person, e])));
  const nurse = r.unitKind === 'nurse', team = Array.from({ length: r.daysInMonth }, (_, i) => (nurse ? null : teamOn(s, dateOf(r, i + 1))));   // ot: overtime that day (yours, or a colleague's)
  const ot = (row) => { for (let i = 0; i < row.days.length; i++) { const o = row.me ? (nurse ? null : fieldOn(s, dateOf(r, i + 1))) : team[i]?.get(row.key); if (o) row.days[i].ot = o; } return row; };
  return r.people.map(p => ot({ p, key: pk(p), me: isMe(s, p), days: Array.from({ length: r.daysInMonth }, (_, i) => { const e = fixed.get(i + 1)?.get(p); if (e) return { code: e.code || '', sh: e.shift, swap: !!e.swap }; const code = p.days[i + 1] || ''; return { code, sh: interpretCode(code, r.legend, r.unitKind) }; }) }));
}
export const counts = (sh) => sh.kind === 'work' && !!sh.hours, posted = (sh) => sh.kind === 'work' && !sh.hours;
/** The far-right column: { n: shifts, posted: days on a posting without hours }. */
export const total = (row) => ({ n: row.days.filter(x => counts(x.sh)).length, posted: row.days.filter(x => posted(x.sh)).length });
const placeName = (x) => placeOf(x.sh) || (x.sh.site ? x.sh.site.replace(/\s*-\s*(Morning|Night|Evening) Shift$/i, '') : x.sh.label.replace(/ \(.*\)$/, '')) || x.code;

/** One person's month in numbers. */
export function look(r, row) {
  const o = { shifts: 0, hours: 0, nights: 0, evenings: 0, weekend: 0, off: 0, leave: 0, posted: 0, other: 0, run: 0, offRun: 0, places: [], posts: [], busiest: null }; let run = 0, off = 0; const pl = new Map(), po = new Map(), wk = new Map(), eg = new Map();   // eg: one shift of each place, for its picture and colour
  row.days.forEach((x, i) => {
    const { sh } = x, dow = dateOf(r, i + 1).getDay();
    if (sh.kind === 'work') { run++; off = 0; o.run = Math.max(o.run, run); } else { run = 0; if (sh.kind === 'off') { off++; o.offRun = Math.max(o.offRun, off); } else off = 0; }
    if (counts(sh)) {
      o.shifts++; const h = (sh.hours.durationMin || 0) / 60; o.hours += h; if (isNight(sh)) o.nights++; else if (sh.type === 'E' || isLate(sh)) o.evenings++; if (dow >= 5) o.weekend++;
      const n = placeName(x); pl.set(n, (pl.get(n) || 0) + 1); if (!eg.has(n)) eg.set(n, sh); const w = i + 1 - dow; wk.set(w, (wk.get(w) || 0) + h);
    } else if (posted(sh)) { o.posted++; const n = sh.label || x.code; po.set(n, (po.get(n) || 0) + 1); if (!eg.has(n)) eg.set(n, sh); } else if (sh.kind === 'leave') o.leave++; else if (sh.kind === 'off') o.off++; else o.other++;
  });
  const list = (m) => [...m].map(([name, n]) => ({ name, n, sh: eg.get(name) })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  o.hours = Math.round(o.hours); o.places = list(pl); o.posts = list(po);
  const b = [...wk].sort((x, y) => y[1] - x[1])[0]; if (b) o.busiest = { from: Math.max(1, b[0]), to: Math.min(r.daysInMonth, b[0] + 6), hours: Math.round(b[1]) };
  return o;
}
const KEYS = ['shifts', 'hours', 'nights', 'evenings', 'weekend', 'run', 'off', 'leave'];
/** The average of everyone in this rota who worked at least one shift with hours: { n, shifts, hours, … }. */
export function average(r, rows) {
  const l = rows.map(x => look(r, x)).filter(x => x.shifts), out = { n: l.length }; for (const k of KEYS) out[k] = l.length ? Math.round(l.reduce((a, x) => a + x[k], 0) / l.length * 10) / 10 : 0; return out;
}
/** The one or two things that stand out, in words; '' when the month is an ordinary one. */
export function inWords(o, avg) {
  if (!o.shifts) return o.posted ? `On a posting for ${o.posted} days: ${o.posts.map(x => x.name).join(', ')}.` : o.leave ? 'On leave.' : '';
  const W = [['nights', 'night', 1.5], ['weekend', 'weekend shift', 1.5], ['evenings', 'evening', 2], ['shifts', 'shift', 1.5], ['leave', 'day of leave', 3]];
  const l = W.map(([k, w, min]) => ({ w, d: o[k] - avg[k], min, k })).filter(x => Math.abs(x.d) >= x.min).sort((a, b) => Math.abs(b.d) / b.min - Math.abs(a.d) / a.min).slice(0, 2);
  if (!l.length) return 'Close to the average month.';
  const say = ({ w, d }) => { const n = Math.max(1, Math.round(Math.abs(d))), many = w === 'day of leave' ? 'days of leave' : `${w}s`; return `${n} ${n === 1 ? w : many} ${d > 0 ? 'more' : 'fewer'}`; };
  return `${l.map(say).join(' and ')} than the average.`;
}

/** Everyone on one day: [{ place, parts: [{ part, people: [{ p, code, sh, row }] }] }] busiest place first, then { posted, leave, off }. */
export function dayBoard(r, rows, d) {
  const by = new Map(), out = { places: [], posted: [], leave: [], off: [], ot: [] }, ORD = ['Day', 'Eve', 'Night', ''];
  for (const row of rows) { const x = row.days[d - 1], it = { p: row.p, me: row.me, ...x }; if (x.ot) { out.ot.push(it); if (x.sh.kind === 'off') continue; } if (x.sh.kind === 'leave') out.leave.push(it); else if (x.sh.kind === 'off') out.off.push(it); else if (!counts(x.sh)) out.posted.push(it); else { const k = r.unitKind === 'gp' ? placeName(x) : x.sh.label.replace(/ ·.*/, ''), m = by.get(k) || new Map(), pt = partOf(x.sh); m.set(pt, [...(m.get(pt) || []), it]); by.set(k, m); } }
  out.places = [...by].map(([place, m]) => ({ place, sh: [...m.values()][0][0].sh, n: [...m.values()].flat().length, known: /^(UPV|LPV|UPO|LPO)$/.test(place), parts: [...m].map(([part, people]) => ({ part, people })).sort((a, b) => ORD.indexOf(a.part) - ORD.indexOf(b.part)) })).sort((a, b) => b.known - a.known || b.n - a.n || a.place.localeCompare(b.place));
  return out;
}
/** Doctors on per day at the clinics, those elsewhere (admin, HQ, compounds, postings), and the thin days of THIS month: clearly under its own average. */
export function perDay(r, rows) {
  const gp = r.unitKind === 'gp', on = Array(r.daysInMonth).fill(0), away = Array(r.daysInMonth).fill(0);
  for (const row of rows) row.days.forEach((x, i) => { if (x.sh.kind === 'work') (gp && (isOffSite(x.sh) || posted(x.sh)) ? away : on)[i]++; });
  const avg = on.reduce((a, b) => a + b, 0) / on.length, sd = Math.sqrt(on.reduce((a, b) => a + (b - avg) ** 2, 0) / on.length), cut = Math.min(avg - 1.2 * sd, avg - 1);
  return { on, away, avg: Math.round(avg * 10) / 10, thin: on.map(n => rows.length >= 6 && n <= cut) };
}
export const overtimeOn = (s, date) => fieldOn(s, date);
export const nameOfShift = (x) => (x.sh.kind === 'off' ? 'off' : x.sh.kind === 'leave' ? x.sh.label || 'leave' : [siteName(x.code, x.sh), partOf(x.sh)].filter(Boolean).join(' · '));

/** Who could take your shift on a day. free: off, not on leave, no night the day before or after, 11 h of rest on both sides, no run of
 *  more than six days and a weekly rest left. tight: off, but one of those fails (with the reason). It only looks; nothing is changed or sent. */
export function cover(s, date) {
  const info = dayInfo(s, date), mine = info.mine; if (mine?.shift.kind !== 'work') return { mine, free: [], tight: [], busy: [] };
  const at = (n) => new Map(dayInfo(s, new Date(date.getFullYear(), date.getMonth(), date.getDate() + n)).entries.filter(e => isNight(e.shift)).map(e => [pk(e.person), e])), before = at(-1), after = at(1), free = [], tight = [], team = teamOn(s, date), busy = [];
  const WHY = { rest: 'under 11 h of rest', run: 'more than 6 days in a row', week: 'no 24 h off that week' };
  for (const e of info.off) {
    if (isMe(s, e.person)) continue; const key = pk(e.person), other = info.entries.find(x => x !== e && pk(x.person) === key && x.shift.kind !== 'off'); if (other) continue;   // on leave or working in another schedule
    if (team.has(key)) { busy.push({ person: e.person, key, on: team.get(key) }); continue; }   // off in the rota, but on overtime
    const why = before.has(key) ? 'a night the day before' : after.has(key) ? 'a night the day after' : WHY[coverRest(s, date, key, mine.shift)] || '';
    (why ? tight : free).push({ person: e.person, key, why });
  }
  return { mine, free, tight, busy };
}
