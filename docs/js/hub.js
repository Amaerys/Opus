// What Opus tells the other apps (pure, no DOM). Two small files in My Apps/hub/mandarin:
//  - status.json  (HUB.md contract v2): the one-line summary, today, next, metrics, pending items and deep links Citrus shows.
//  - shifts.json  your shifts for the coming weeks and the roster by rota key, so Citrus, Clementine and Calamansi can plan
//                 around work without parsing rotas themselves. Opus is the only app that owns rota data.
//  - overtime.json (2.25) colleagues' overtime days by rota key, for the people app only, so a friend on overtime does not read as
//                 free. A file of its own: shifts.json, which every app copies, stays without it.
// No file carries pay, contracts, phone numbers or anything about patients, and nothing of the shift kit.
import { dayInfo, myDay } from './model.js';
import { interpretCode } from './rota-parser.js';
import { keyOf, addDays, startOfDay } from './util.js';
import * as L from './labor.js';
import * as SL from './shiftlog.js';
import * as K from './creds.js';
import * as N from './nurses.js';
import * as FM from './field.js';
import { shiftOn } from './journal-link.js';
import * as FT from './fieldteam.js';
import { zoneOf } from './zones.js';
import { placeKey } from './places.js';
import * as SW from './swaplog.js';

export const SITE_URL = 'https://opus.citrusgrove.dev/';
export const CONTRACT = 2;
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`;
const fn = (name) => String(name || '').replace(/^Dr\.?\s*/i, '').split(/\s+/)[0] || '';

/** One day of yours as the other apps see it. null = no rota for that day (unknown, never "off"). */
export function dayOut(s, date) {
  const out = rotaDayOut(s, date), f = dayInfo(s, date).field;
  // place and part of the day as Opus says them (UPV, Night) and who was on with you: for the journal page of that day
  if (out?.kind === 'work') { const x = shiftOn(s, date); if (x) Object.assign(out, { place: x.place, part: x.part }, x.team.length ? { team: x.team } : {}); }
  if (!f) return out;
  // overtime (field medicine): on a day the rota leaves free it IS the day's work, so every app sees a working day;
  // beside a rota shift it rides along as `overtime`
  const fo = { code: f.code, label: f.shift.out || f.shift.label, type: f.shift.type || '', site: f.shift.site || '', ...(f.shift.hours ? { start: hm(f.shift.hours.start), end: hm(f.shift.hours.end), overnight: !!f.shift.hours.overnight, minutes: f.shift.hours.durationMin || 0 } : {}) };
  { const zi = zoneOf(f.shift).icon; if (zi) fo.icon = zi; }   // the overtime place's picture ('fort'…), where Opus has one (2.25)
  if (out && (out.kind === 'work' || out.kind === 'leave')) return { ...out, overtime: fo };
  return { date: keyOf(date), kind: 'work', ...fo, ...(({ place, part }) => ({ place, part }))(shiftOn(s, date) || {}), overtime: true, ...(out?.corrected ? { corrected: true } : {}) };
}
function rotaDayOut(s, date) {
  const info = dayInfo(s, date), mine = info.mine;
  if (!mine) return info.hasRota && s.me ? { date: keyOf(date), kind: 'unknown' } : null;
  const sh = mine.shift, out = { date: keyOf(date), kind: sh.kind, code: mine.code || '' };
  if (sh.kind === 'work') {
    Object.assign(out, { label: sh.label, type: sh.type || '', site: sh.site || '' });
    { const pk = placeKey(sh); if (pk) out.icon = pk; }   // the picture of the place (places.js key): 'upv', 'hq', 'admin'… (2.25)
    if (sh.hours) Object.assign(out, { start: hm(sh.hours.start), end: hm(sh.hours.end), overnight: !!sh.hours.overnight, minutes: sh.hours.durationMin || 0 });
    if (mine.mci) out.mci = true;
    const team = info.withMe.map(e => fn(e.person.name)).filter(Boolean); if (team.length) out.with = team.slice(0, 8);
  } else if (sh.kind === 'leave') out.label = sh.label;
  if (mine.swap) out.corrected = true;
  return out;
}

/** Your year in Citrus: shifts, hours, nights and overtime days for each month of this year and last whose rota is here. A month counts
 *  whole, the days still to come included. { 'YYYY-MM': { shifts, hours, nights, overtime } } */
export function buildMonths(s, now = new Date()) {
  const out = {}, from = now.getFullYear() - 1, yms = new Set(Object.keys(s.field || {}).map(k => k.slice(0, 7)));
  for (const r of Object.values(s.rotas || {})) if (r?.unitKind !== 'nurse') yms.add(`${r.year}-${String(r.month).padStart(2, '0')}`);
  for (const ym of yms) { const [y, m] = ym.split('-').map(Number); if (!(y >= from && m >= 1 && m <= 12)) continue; const x = { shifts: 0, hours: 0, nights: 0, overtime: 0 };
    for (let d = new Date(y, m - 1, 1, 12); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) { const o = dayOut(s, new Date(d)); if (!o) continue;
      if (o.kind === 'work') { x.shifts++; x.hours += (o.minutes || 0) / 60; if (o.overnight) x.nights++; } if (o.overtime) { x.overtime++; x.hours += (o.overtime.minutes || 0) / 60; } }
    x.hours = Math.round(x.hours); if (x.shifts) out[ym] = x; }
  return out;
}
/** shifts.json: your days from 7 days back to 42 ahead, plus who works when (by rota key) for the same window. */
export function buildShifts(s, now = new Date()) {
  const from = addDays(startOfDay(now), -7), days = [];
  for (let i = 0; i < 50; i++) { const d = dayOut(s, addDays(from, i)); if (d) days.push(d); }
  // the kind of each day, worked out once here so every app agrees (Calamansi, Bergamot and Zest each derived it themselves):
  // day · evening · first-night · night · postnight · leave · off · unknown (names as Calamansi's day.js dayKind)
  const byKey = Object.fromEntries(days.map(d => [d.date, d])), isN = (d) => d?.kind === 'work' && !!d.overnight;
  for (const d of days) {
    const prev = byKey[keyOf(addDays(new Date(`${d.date}T12:00:00`), -1))];
    d.dayKind = d.kind === 'work' ? (isN(d) ? (isN(prev) ? 'night' : 'first-night') : (d.start && d.start >= '12:00' ? 'evening' : 'day'))
      : isN(prev) ? 'postnight' : d.kind === 'leave' ? 'leave' : d.kind === 'unknown' ? 'unknown' : 'off';
  }
  const roster = {}, first = keyOf(from), last = keyOf(addDays(from, 49));
  for (const r of Object.values(s.rotas || {})) {
    for (const p of r.people || []) {
      const key = p.id ? `id:${p.id}` : `name:${String(p.name).toLowerCase()}`;
      for (const [d, code] of Object.entries(p.days || {})) {
        const k = `${r.year}-${String(r.month).padStart(2, '0')}-${String(d).padStart(2, '0')}`; if (k < first || k > last || !code) continue;
        const row = (roster[key] ||= { name: p.name, unit: r.unitKind, days: {} });
        // a code from the legend, or only what kind of day it is: free text like "END OF CONTRACT" or "PULL OUT - <name>" is HR detail other apps don't need (T5-17)
        const c = String(code).trim(); row.days[k] = r.legend?.[c] ? c.slice(0, 12) : (() => { const kd = interpretCode(c, r.legend || {}, r.unitKind).kind; return kd === 'work' || kd === 'leave' || kd === 'off' ? kd : 'other'; })();
      }
    }
  }
  const legend = {};
  for (const r of Object.values(s.rotas || {})) if (r.unitKind === 'gp') for (const code of Object.keys(r.legend || {})) { if (legend[code]) continue; const sh = interpretCode(code, r.legend, r.unitKind); if (sh.kind === 'work' && sh.hours) legend[code] = { label: sh.label, site: sh.site || '', type: sh.type || '', start: hm(sh.hours.start), end: hm(sh.hours.end) }; }
  // months (2.25): what each GP code means in each month of the window, with its place. `legend` above holds one meaning per code for
  // all months and skips codes without hours, so a month that reuses a code, or an HQ day, read wrong in the other apps.
  const months = {}, ymOf = (k) => k.slice(0, 7);
  for (const r of Object.values(s.rotas || {})) { if (r.unitKind !== 'gp') continue; const ym = `${r.year}-${String(r.month).padStart(2, '0')}`; if (ym < ymOf(first) || ym > ymOf(last)) continue;
    const m = (months[ym] ||= {}); for (const code of Object.keys(r.legend || {})) { const sh = interpretCode(code, r.legend, r.unitKind); if (sh.kind !== 'work') continue; m[code.slice(0, 12)] = { place: placeKey(sh), type: sh.type || '', site: sh.site || '', label: sh.label || '', ...(sh.hours ? { start: hm(sh.hours.start), end: hm(sh.hours.end) } : {}) }; } }
  // knownTo: the last day your own rota covers. A day after it is "rota not loaded", never "off" (it is also simply absent from `days`)
  const known = days.filter(d => d.kind !== 'unknown' && !(d.kind === 'work' && d.overtime === true && !dayInfo(s, new Date(`${d.date}T12:00:00`)).mine)), knownTo = known.length ? known[known.length - 1].date : null;
  return { app: 'mandarin', contract: CONTRACT, updatedAt: now.toISOString(), knownTo, me: s.me ? { name: s.me.name, key: s.me.id ? `id:${s.me.id}` : `name:${String(s.me.name).toLowerCase()}` } : null, days, roster, legend, months };
}
/** overtime.json: the overtime days of colleagues on your rota, for the people app. { people: { 'id:123': { '2026-12-24': 'QD' } },
 *  places: { QD: { name, short, icon, start, end } } }. Only rota keys that shifts.json's roster holds in the same window, only the
 *  day and the code without its stars: never a name, a phone or anything from the overtime sheet beyond that, and nothing of the kit. */
export function buildTeamOvertime(s, now = new Date(), shifts = buildShifts(s, now)) {
  const from = addDays(startOfDay(now), -7), people = {}, places = {};
  for (let i = 0; i < 50; i++) { const d = addDays(from, i), k = keyOf(d);
    for (const [key, e] of FT.teamOn(s, d)) { if (!shifts.roster[key]) continue; const code = FM.split(e.code).base.slice(0, 12); if (!code) continue; (people[key] ||= {})[k] = code;
      if (!places[code]) { const z = zoneOf(e.shift), h = e.shift.hours; places[code] = { name: z.name || code, short: z.short || code, icon: z.icon || '', ...(h ? { start: hm(h.start), end: hm(h.end) } : {}) }; } } }
  const months = Object.keys(s.fieldTeam || {}).filter(k => /^\d{4}-\d{2}$/.test(k) && s.fieldTeam[k]?.people && Object.keys(s.fieldTeam[k].people).length).sort();
  return { app: 'mandarin', kind: 'team-overtime', contract: 1, updatedAt: now.toISOString(), from: keyOf(from), to: keyOf(addDays(from, 49)), months, people, places };
}

/** "D1 Upper Village 08:00–20:00" */
const shiftWords = (d) => d.kind === 'work' ? `${d.code}${d.site ? ' ' + d.site.replace(/ office clinic.*$/i, ' clinic') : ''}${d.start ? ` ${d.start}–${d.end}` : ''}` : d.kind === 'leave' ? (d.label || 'leave') : 'off';

/** status.json for Citrus (HUB.md v2). `extra`: things only the app knows at run time (pending inbox count…). */
export function buildStatus(s, now = new Date(), extra = {}) {
  const today = dayOut(s, startOfDay(now)), tmr = dayOut(s, addDays(startOfDay(now), 1)), md = myDay(s, startOfDay(now));
  const tail = md.overnightTail && now < md.overnightTail.window.end ? md.overnightTail : null;
  const bits = [];
  if (tail) bits.push(`on ${tail.code} until ${hm(tail.window.end.getHours() * 60 + tail.window.end.getMinutes())}`);
  if (today) bits.push(`today ${shiftWords(today)}`); else if (!s.me) bits.push('pick your row in Opus'); else bits.push(`${MONTH[now.getMonth()]} rota not loaded yet`);
  const nightToday = today?.kind === 'work' && today.type === 'N';
  if (tmr) bits.push(nightToday && tmr.kind !== 'work' ? `tomorrow post-night (off from ${today.end || 'morning'})` : `tomorrow ${shiftWords(tmr)}`);
  // this Sunday–Saturday week against the weekly limit
  const ws = addDays(startOfDay(now), -startOfDay(now).getDay()), we = addDays(ws, 7); let mins = 0;
  for (const w of L.windows(s, ws, we)) mins += Math.max(0, Math.min(w.end, we) - Math.max(w.start, ws)) / 60000;
  const cap = L.settings(s).weeklyH || 48, weekH = Math.round(mins / 6) / 10;
  // nights this month, shifts left this month
  let nights = 0, left = 0; const y = now.getFullYear(), m = now.getMonth(), dim = new Date(y, m + 1, 0).getDate();
  for (let d = 1; d <= dim; d++) { const x = dayOut(s, new Date(y, m, d)); if (x?.kind === 'work') { if (x.type === 'N') nights++; if (x.date > keyOf(now) || (x.date === keyOf(now) && !(md.today && now >= md.today.window.end))) left++; } }   // today's shift is no longer "left" once it has ended
  const pending = [], inbox = [];
  const unlogged = SL.unlogged(s, now, 3); if (unlogged.length) pending.push(`${unlogged.length} shift${unlogged.length > 1 ? 's' : ''} to log`);
  for (const c of K.dueSoon(s, now, K.WARN_DAYS)) pending.push(`${K.publicName(c)} ${K.dueWords(c.days)}`);
  if (extra.unposted) pending.push(`${extra.unposted} nurses not posted for tomorrow`);
  if (extra.inbox) pending.push(`${extra.inbox} proposal${extra.inbox > 1 ? 's' : ''} waiting in Opus`);
  // the month you are in: from the 1st the file is late, and every app that plans around work should say so instead of "off"
  if (s.me && (!today || today.kind === 'unknown')) pending.push(`${MONTH[now.getMonth()]} rota not loaded yet`);
  if (extra.nextMonthMissing) pending.push(`${extra.nextMonthMissing} rota not loaded yet`);
  const next = tail ? { title: `Finish ${tail.code}`, minutes: Math.max(0, Math.round((tail.window.end - now) / 60000)) }
    : today?.kind === 'work' && md.today && now < md.today.window.end ? { title: `${today.code} ${today.site || ''}`.trim(), minutes: today.minutes || 0, at: md.today.window.start.toISOString() }
    : tmr?.kind === 'work' ? { title: `Tomorrow ${tmr.code} ${tmr.site || ''}`.trim(), minutes: tmr.minutes || 0 } : null;
  const otH = Math.round(FM.minutesIn(s, ws, we) / 6) / 10;   // overtime (field medicine): a schedule of its own, outside the weekly limit, but your hours all the same
  const metrics = [
    { key: 'week-hours', label: 'Rostered this week', value: weekH, goal: cap, unit: 'h', date: keyOf(now) },
    { key: 'nights-month', label: 'Nights this month', value: nights, unit: 'nights', date: keyOf(now) },
    { key: 'shifts-left', label: 'Shifts left this month', value: left, unit: 'shifts', date: keyOf(now) },
  ];
  const avg = SL.monthAverage(s, now); if (avg) metrics.push({ key: 'shift-rating', label: 'Shift rating (month)', value: avg, goal: 5, unit: '/5', date: keyOf(now) });
  const base = SITE_URL;
  // icons are names from the family's list (Citrus draws them), never a character: no emoji in what apps write for each other
  const actions = [
    { id: 'today', label: 'Today at work', url: `${base}#today`, icon: 'shift' },
    { id: 'calendar', label: 'Calendar', url: `${base}#calendar`, icon: 'date' },
    { id: 'nurses', label: 'Post nurses', url: `${base}#nurses`, icon: 'people', minutes: 5 },
    { id: 'log', label: 'Log last shift', url: `${base}#log`, icon: 'log', minutes: 2 },
    { id: 'leave', label: 'Plan leave', url: `${base}?do=leave`, icon: 'plan' },
    { id: 'month', label: 'This month', url: `${base}#month`, icon: 'chart' },
  ];
  const doneToday = !!today && today.kind !== 'unknown' && today.kind !== 'work' || (md.today && now >= md.today.window.end && !!s.shiftLog?.[keyOf(now)]);
  return {
    app: 'mandarin', title: 'Opus', icon: 'shift', color: '#8a919c', url: base, contract: CONTRACT,
    drive: { byTag: true },   // Opus finds its folders by appProperties.citrusApp: Citrus may move them (claude/drive-layout.md)
    updatedAt: now.toISOString(),
    summary: bits.join(' · ').slice(0, 140),
    today: { date: keyOf(now), done: !!doneToday },
    next, metrics, pending: pending.slice(0, 10), inbox, actions, dates: K.licenceDates(s, now, `${base}?do=licences`),
    extra: { months: buildMonths(s, now), weekHours: weekH, weekCap: cap, weekOvertimeHours: otH, weekTotalHours: Math.round((weekH + otH) * 10) / 10, today, tomorrow: tmr, postNightUntil: nightToday ? `${keyOf(addDays(startOfDay(now), 1))}T${today.end || '08:00'}` : (tail ? tail.window.end.toISOString() : null), nurses: N.nurseRotas(s).length > 0, ...(extra.outbox ? { outbox: extra.outbox } : {}) },   // outbox: what Citrus handed over and what became of it (outbox.js)
  };
}

/** swaps.json (2.28), for the people app: the shifts you and a colleague took for each other, from your own corrections. Each item is
 *  the day, which way round ('swap' you traded, 'gave' you worked theirs, 'got' they worked yours) and who: the rota key when that
 *  name is on a rota you hold, and the name as you picked it. Never the note, the shift code, a count or a balance; leave, cancelled
 *  shifts and rota fixes are not in it, nor is a cover with nobody named. The last 400 days and everything ahead. */
export function buildSwaps(s, now = new Date()) {
  const keys = new Map(), low = (n) => String(n || '').trim().toLowerCase(), bare = (n) => String(n || '').replace(/\s*[-–]\s*(TL|team leader|in ?charge|IC)\s*$/i, '').trim();
  for (const r of Object.values(s.rotas || {})) for (const p of r.people || []) { const key = p.id ? `id:${p.id}` : `name:${low(p.name)}`; for (const n of [low(p.name), low(bare(p.name))]) { if (!n) continue; const had = keys.get(n); keys.set(n, had && had !== key ? '?' : key); } }   // a name two people share names nobody
  const items = [], from = keyOf(addDays(startOfDay(now), -400));   // the last 400 days and everything ahead
  for (const x of SW.list(s)) { if (!['swap', 'gave', 'got'].includes(x.kind) || !x.with) continue; const name = bare(x.with).slice(0, 80); if (!name) continue;
    if (x.key < from) continue; const k = keys.get(low(x.with)) || keys.get(low(name)) || ''; items.push({ date: x.key, kind: x.kind, ...(k && k !== '?' ? { who: k.slice(0, 80) } : {}), name }); if (items.length >= 1000) break; }
  return { app: 'mandarin', kind: 'swaps', contract: 1, updatedAt: now.toISOString(), items };
}
