// The windows of Today (2.34): what each can show, small and large. The page itself (moving, sizing, adding) is windows.js, which knows
// nothing about Opus. Everything here is read from what Opus already holds; a window with nothing to say gives null and is not shown.
import { h, keyOf, fromKey, addDays, startOfDay, fmtDateShort, fmtTime, fmtDur, DAY_NAMES, DAY_SHORT, MONTHS, sameDay } from './util.js';
import { dayInfo, myDay, shiftWindow } from './model.js';
import { shiftName, siteName } from './sites.js';
import { zoneOf } from './zones.js';
import { placeCls, placeIcon } from './places.js';
import { commuteFor } from './daymap.js';
import { ico, art } from './icons.js';
import * as TM from './today-model.js';
import * as T from './team.js';
import * as FM from './field.js';
import * as SL from './shiftlog.js';
import * as K from './kit.js';
import * as W from './worknotes.js';
import * as C from './career.js';
import * as CR from './creds.js';
import * as PLN from './plans.js';
import * as D from './daily.js';

// ───────── pure: small answers
const known = (info) => !!info.mine || TM.hasGpRota(info);
/** The next day without a shift, from tomorrow on. → { date, days, leave, free: today is one, run } or { until } when the rota ends first. */
export function nextOff(s, now) {
  const t0 = startOfDay(now), at = (i) => { const d = addDays(t0, i), md = myDay(s, d); return { d, md, known: known(md.info), free: known(md.info) && !md.today && !md.noHours, leave: md.info.mine?.shift.kind === 'leave' && !md.today }; }, t = at(0);
  for (let i = 1; i <= 62; i++) { const x = at(i); if (!x.known) return { until: addDays(t0, i - 1), free: t.free }; if (x.free) { let run = 1; while (run < 30) { const y = at(i + run); if (!y.free) break; run++; } return { date: x.d, days: i, leave: x.leave, free: t.free, run }; } }
  return null;
}
/** The next shift that has not started, with the time to leave home (Opus's own commute and getting-ready minutes). */
export function nextShift(s, now) {
  for (let i = 0; i <= 40; i++) { const d = addDays(startOfDay(now), i), md = myDay(s, d); for (const e of [md.er, md.field].filter(e => e?.window && e.window.start > now).sort((a, b) => a.window.start - b.window.start)) { const go = commuteFor(s.rules || {}, e.shift.site); return { entry: e, date: d, days: i, leave: new Date(e.window.start - go * 60000), go }; } }
  return null;
}
/** Is a shift of yours running, on the rota or overtime (last night's included)? */
export const working = (md, now) => [md.er, md.field, md.overnightTail].find(e => e?.window && now >= e.window.start && now < e.window.end) || null;
/** The other doctors at your site tomorrow. overtime: the sheet names nobody, so nobody is "alone". */
export function withMe(s, now) {
  const d = addDays(startOfDay(now), 1), md = myDay(s, d); if (!known(md.info) && !md.field) return null; if (md.today?.field) return { date: d, overtime: true, entry: md.today, people: [] }; if (!md.today) return { date: d, off: true, leave: md.info.mine?.shift.kind === 'leave', people: [] };
  const rows = TM.teamAtSite(md.info).rows, nm = TM.shortNames(rows.map(r => r.entry.person)), pk = (p) => p.id ? `id:${p.id}` : `name:${String(p.name).toLowerCase()}`;
  return { date: d, entry: md.today, people: rows.map(r => ({ person: r.entry.person, name: nm.get(pk(r.entry.person)) || r.entry.person.name, same: r.same, from: r.entry.shift.hours })) };
}
/** Who is in at the villages and offices this minute (doctors of your rota). */
export function inNow(s, now) { const out = []; for (const i of [-1, 0]) { const d = addDays(startOfDay(now), i), info = dayInfo(s, d); for (const e of info.gp) { const w = e.shift.hours && shiftWindow(d, e.shift); if (w && w.start <= now && now < w.end) out.push(e); } } return out; }
export function monthOvertime(s, now) { const m = FM.monthTotals(s, now.getFullYear(), now.getMonth() + 1), today = keyOf(now); return { ...m, hours: Math.round(m.minutes / 6) / 10, left: m.days.filter(x => x.key >= today).length }; }
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const inDays = (n) => n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days`;
const list = (names, max = 3) => names.length > max ? `${names.slice(0, max).join(', ')} +${names.length - max}` : names.join(', ');

// ───────── the page as it came, written down as windows: the same cards in the same order
export const PHONE = ['hero', 'kit', 'rota', 'rings', 'needs', 'lead', 'more', 'events', 'favs'];
export const WIDE = ['hero', 'month', 'board', 'team', 'oncall', 'kit', 'rota', 'rings', 'needs', 'lead', 'more', 'events', 'favs', 'everyone'];
export const LABEL = { board: 'Shift board', updates: 'Schedule update', brief: 'Briefing', tonight: 'Tonight', log: 'Shift log', team: 'Tomorrow’s team', nurses: 'Nurses', proposals: 'Proposals', contract: 'Contract dates', licences: 'Licences', oncall: 'On call' };

/** c: what only app.js can draw or open. c.ranked(now): the day's cards by score; c.placed(id): is that window on the page? */
export function todayWindows(c) {
  const S = c.S, md = (now) => myDay(S(), now), I = (n) => ico(n, 15), st = (now) => c.status(now), metric = (now, k) => st(now)?.metrics.find(m => m.key === k);
  const card = (title, kids, cls = '') => h('div', { class: `card ${cls}` }, h('div', { class: 'title' }, title), ...kids.filter(Boolean)), row = (a, b, side = null, run = null) => h(run ? 'button' : 'div', { class: `item ${run ? 'clickable' : ''}`, onClick: run }, h('div', { class: 'grow' }, h('div', { class: 'name' }, a), b ? h('div', { class: 'meta' }, b) : null), side);
  const rows = (l) => h('div', { class: 'list' }, l), day = (d) => () => c.daySheet(d), big = (e) => e.field ? zoneOf(e.shift).name || e.code : siteName(e.code, e.shift) || shiftName(e.code, e.shift);
  const ranked = (id) => (now) => c.ranked(now).find(r => r.label === LABEL[id] || (id === 'brief' && r.label === 'Overnight'))?.el || null;
  const shiftLabel = (e) => `${fmtTime(e.window.start)}–${fmtTime(e.window.end)}`, placeSide = (e) => { const i = placeIcon(e.shift, 34); return i ? h('span', { class: 'wt-ic' }, i) : null; };
  const lists = () => { const l = K.all(S(), 'oncall'), { em, peds } = K.barLists(S()); return [...[em, peds].filter(Boolean), ...l.filter(x => x.id !== em?.id && x.id !== peds?.id)]; };
  const dates = (now) => { const s = S(), j = C.currentJob(s), out = CR.dueSoon(s, now, 400).map(x => ({ name: x.name || x.kind, days: x.days, date: fromKey(x.expires), paper: true, run: () => c.go('career', 'creds') })); if (j) for (const u of C.upcoming(j, now, 400)) out.push({ name: u.label, days: u.days, date: fromKey(u.date), run: () => c.go('career') }); return out.sort((a, b) => a.days - b.days); };
  const dateWord = (x) => x.days < 0 ? 'Expired' : x.days < 100 ? inDays(x.days) : `${Math.round(x.days / 30)} months`;
  const onRing = (v, goal, tone = '') => h('span', { class: 'wt-ring' }, c.ringOf(v, goal, tone));
  const zones = () => K.all(S(), 'zone').filter(z => z.pins?.length), hereZone = (now) => { const sh = K.shiftFor(S(), now, 20); return sh ? K.zoneOf(S(), sh.entry.code) : null; };
  return [
    // ── your day
    { id: 'hero', name: 'Your day', about: 'Today’s shift, how far it is, tomorrow and your week', group: 'Shifts', full: (now) => c.hero(now),
      tile: (now) => { const m = md(now), f = TM.heroFocus(now, m, myDay(S(), addDays(now, 1)), dayInfo(S(), addDays(now, -1))); if (f.entry) return { big: big(f.entry), sub: `${f.kind === 'tomorrow' ? 'Tomorrow ' : ''}${shiftLabel(f.entry)}`, cls: placeCls(f.entry.shift) && `wt-pl ${placeCls(f.entry.shift)}`, side: placeSide(f.entry), run: day(f.date) }; return known(m.info) ? { big: m.info.mine?.shift.kind === 'leave' ? 'Leave' : 'Off', sub: m.afterNight ? 'after your night' : 'no shift today', run: day(now) } : null; } },
    { id: 'nextshift', name: 'Next shift', about: 'When and where, and when to leave home', group: 'Shifts', smart: (now) => (now.getHours() >= 18 && nextShift(S(), now)?.days <= 1 && !working(md(now), now) ? 2 : 0), set: [{ id: 'leave', label: 'Show', one: [['leave', 'When to leave'], ['hours', 'The hours']], def: 'leave' }],
      tile: (now, set) => { const n = nextShift(S(), now); if (!n) return null; const e = n.entry; return { big: `${n.days === 0 ? 'Today' : n.days === 1 ? 'Tomorrow' : DAY_SHORT[n.date.getDay()]} ${fmtTime(e.window.start)}`, sub: set.leave === 'hours' ? `${big(e)}, ${shiftLabel(e)}` : `${big(e)}, leave ${fmtTime(n.leave)}`, cls: placeCls(e.shift) && `wt-pl ${placeCls(e.shift)}`, side: placeSide(e), run: day(n.date) }; },
      lines: (now) => { const n = nextShift(S(), now); return n ? [`${DAY_NAMES[n.date.getDay()]} ${fmtDateShort(n.date).slice(4)}, ${shiftLabel(n.entry)}`, `${n.go} min on the way`] : []; } },
    { id: 'nextoff', name: 'Next day off', about: 'How many days until you are free', group: 'Shifts',
      tile: (now) => { const o = nextOff(S(), now); if (!o) return null; if (!o.date) return { big: o.free ? 'Today' : '?', sub: `the rota ends ${fmtDateShort(o.until)}`, icon: I('leave') }; return { big: o.free && o.days > 1 ? 'Today' : inDays(o.days), sub: `${o.free && o.days > 1 ? 'then ' : ''}${fmtDateShort(o.date)}${o.leave ? ', leave' : o.run > 1 ? `, ${o.run} in a row` : ''}`, icon: I('leave'), run: day(o.date) }; } },
    { id: 'week7', name: 'Next seven days', about: 'Your week at a glance, one tile a day', group: 'Shifts', sizes: ['m', 'w'], full: (now) => (S().me ? h('div', { class: 'card' }, h('div', { class: 'title' }, 'Next seven days'), c.weekStrip(now)) : null) },
    { id: 'kit', name: 'Shift kit', about: 'On overtime days: transfer, who to call, the map', group: 'On shift', hide: () => !c.kitOn(), smart: (now) => (working(md(now), now)?.field ? 4 : 0), full: (now) => c.kitCard(now), tile: (now) => (c.kitOn() ? { big: 'Open', sub: 'numbers, zones, files', icon: I('phone'), run: () => c.go('kit') } : null) },
    { id: 'callnow', name: 'On call now', about: 'Emergency and pediatric names for this minute, one press to call', group: 'On shift', hide: () => !c.kitOn(), smart: (now) => (working(md(now), now) ? 3 : 0),
      set: lists().length ? [{ id: 'who', label: 'Lists', many: lists().map(l => [l.id, l.short]), def: lists().slice(0, 2).map(l => l.id) }] : null,
      tile: (now, set) => { const l = c.callNow(now, set.who); if (!l.length) return null; const a = l[0], b = l.slice(1).map(x => `${x.tag} ${x.name}`); return { label: `${a.tag} on call`, big: a.name, sub: b.join(', ') || (a.tel ? 'press to call' : ''), icon: I('phone'), ...(a.tel ? { href: a.tel } : { run: () => c.go('kit') }) }; },
      full: (now, set) => { const l = c.callNow(now, set.who); return l.length ? card('On call now', [rows(l.map(x => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'name' }, x.name), h('div', { class: 'meta' }, x.what)), x.tel ? h('a', { class: 'btn sm primary', href: x.tel, 'aria-label': `Call ${x.name}, ${x.what}` }, I('phone'), 'Call') : null)))]) : null; } },
    { id: 'transfer', name: 'Transfer', about: 'Straight to the transfer steps of your shift kit', group: 'On shift', hide: () => !c.kitOn(), tile: () => (c.kitOn() ? { big: 'Transfer', label: 'Shift kit', sub: 'open the steps', icon: I('open'), run: () => c.kitPart('transfer') } : null), lines: () => [] },
    { id: 'map', name: 'Places map', about: 'The pin of where you work, and of the other places in your kit', group: 'On shift', hide: () => !c.kitOn(),
      tile: (now) => { const z = hereZone(now) || (zones().length === 1 ? zones()[0] : null); if (z?.pins?.length) return { label: 'Map', big: z.name, sub: z.pins[0].label, icon: I('pin'), href: z.pins[0].url }; return zones().length ? { label: 'Map', big: plural(zones().length, 'place'), sub: 'pins in your kit', icon: I('pin'), run: () => c.kitPart('zone') } : null; },
      full: (now) => { const here = hereZone(now), l = zones().sort((a, b) => (b.id === here?.id) - (a.id === here?.id)); return l.length ? card('Places', [h('div', { class: 'wn-pins' }, l.flatMap(z => z.pins.map(p => h('a', { class: `btn sm ${z.id === here?.id ? 'primary' : ''}`, href: p.url, target: '_blank', rel: 'noopener' }, I('pin'), z.pins.length > 1 || !p.label ? `${z.name}${p.label ? `, ${p.label}` : ''}` : z.name))))]) : null; } },
    { id: 'board', name: 'Who’s in, by the hour', about: 'Every site through the day, and who is in now', group: 'People', full: ranked('board'), tile: (now) => { const l = inNow(S(), now); if (!known(dayInfo(S(), now))) return null; return { label: 'In now', big: plural(l.length, 'doctor'), sub: list([...new Set(l.map(e => String(e.shift.site || e.shift.label || '').replace(/ office clinic.*/i, ' clinic')))], 2), icon: I('people'), run: day(now) }; } },
    { id: 'withme', name: 'With me tomorrow', about: 'The other doctors at your site tomorrow', group: 'People', smart: (now) => (now.getHours() >= 18 && withMe(S(), now)?.people.length ? 1 : 0),
      tile: (now) => { const w = withMe(S(), now); if (!w) return null; const base = { label: 'Tomorrow with', icon: I('people'), run: day(w.date) }; if (w.off) return { ...base, label: 'Tomorrow', big: w.leave ? 'Leave' : 'Off', sub: 'no shift' }; if (w.overtime) return { ...base, label: 'Tomorrow', big: big(w.entry), sub: 'overtime, names not in Opus' }; return w.people.length ? { ...base, big: list(w.people.map(p => p.name), 2), sub: big(w.entry) } : { ...base, big: 'Just you', sub: big(w.entry) }; },
      full: (now) => { const w = withMe(S(), now); return w?.people.length ? card('With me tomorrow', [h('div', { class: 'people' }, w.people.map(p => c.pill(p.person, p.name))), h('div', { class: 'small muted' }, `${big(w.entry)}, ${shiftLabel(w.entry)}`)]) : w ? card('With me tomorrow', [h('div', { class: 'small muted' }, w.off ? 'You are off tomorrow.' : w.overtime ? `Overtime at ${big(w.entry)}. The overtime sheet’s names are not kept in Opus.` : `Nobody else at ${big(w.entry)}.`)]) : null; } },
    { id: 'team', name: 'Tomorrow’s team', about: 'In the evening: who you work with next, and the specialists', group: 'People', sizes: ['m', 'w'], full: ranked('team') },
    { id: 'oncall', name: 'Specialists on call', about: 'FSED and the village specialists from your schedules', group: 'People', full: ranked('oncall'), tile: (now) => { const f = c.fsedNow(now); return f.length ? { label: 'FSED now', big: list(f.map(c.first), 2), sub: 'on call', icon: I('phone'), run: day(now) } : null; } },
    { id: 'favs', name: 'With your favourites', about: 'Your next shifts with people you starred', group: 'People', set: [{ id: 'n', label: 'How many', one: [['3', '3'], ['5', '5'], ['10', '10']], def: '5' }], full: (now, set) => c.favCard(now, +set.n), tile: (now) => { const f = T.favShifts(S(), now, 14)[0]; return f ? { label: 'Favourites', big: list(f.favs.map(c.first), 2), sub: `${fmtDateShort(f.date)}, ${f.name}`, icon: art('star', { size: 16 }), run: day(f.date) } : null; } },
    { id: 'nurses', name: 'Nurses', about: 'Who is posted with you', group: 'People', sizes: ['m', 'w'], full: ranked('nurses') },
    // ── numbers
    { id: 'rings', name: 'Hours and shifts', about: 'Up to four rings: this week, the month, nights, how shifts felt', group: 'Numbers', sizes: ['m', 'w'], set: [{ id: 'show', label: 'Rings', many: [['week', 'This week'], ['month', 'Month'], ['nights', 'Nights'], ['felt', 'How shifts felt']] }], full: (now, set) => c.rings(now, set.show) },
    { id: 'weekhours', name: 'Hours this week', about: 'Rota and overtime against your limit', group: 'Numbers', tile: (now) => { const w = metric(now, 'week-hours'); if (!w) return null; const ot = st(now).extra?.weekOvertimeHours || 0, all = Math.round(w.value + ot); return { label: 'This week', big: `${all} h`, sub: ot ? `${Math.round(ot)} overtime` : `of ${w.goal || 48}`, side: onRing(all, Math.max(w.goal || 48, ot ? all : 0), w.value > (w.goal || 48) ? 'over' : ''), run: () => c.go('month') }; } },
    { id: 'monthring', name: 'Month so far', about: 'Shifts done out of all this month', group: 'Numbers', tile: (now) => { const m = c.monthShifts(now); return m?.total ? { label: MONTHS[now.getMonth()], big: `${m.done} of ${m.total}`, sub: `shifts done${m.ot ? `, ${m.ot} overtime` : ''}`, side: onRing(m.done, m.total), run: () => c.go('month') } : null; } },
    { id: 'nights', name: 'Nights this month', about: 'How many nights the month has', group: 'Numbers', tile: (now) => { const n = metric(now, 'nights-month'); return n && TM.hasGpRota(dayInfo(S(), now)) ? { label: 'Nights', big: String(n.value), sub: 'this month', icon: art('moon', { size: 16 }), run: () => c.go('month') } : null; } },
    { id: 'overtime', name: 'Overtime this month', about: 'Hours and shifts, and what is still to come', group: 'Numbers', hide: () => !c.overtimeOn(), tile: (now) => { const o = monthOvertime(S(), now); return o.shifts ? { label: 'Overtime', big: `${o.hours} h`, sub: `${plural(o.shifts, 'shift')}${o.left ? `, ${o.left} to come` : ' this month'}`, icon: I('plus'), run: () => c.go('month') } : null; },
      full: (now) => { const o = monthOvertime(S(), now); return o.shifts ? card(`Overtime in ${MONTHS[now.getMonth()]}`, [h('div', { class: 'wn-sum' }, h('b', {}, `${o.hours} h`), ` in ${plural(o.shifts, 'shift')}`), rows(o.days.filter(x => x.key >= keyOf(now)).slice(0, 4).map(x => row(fmtDateShort(fromKey(x.key)), zoneOf(x.shift).name || x.code, x.shift.hours ? h('span', { class: 'chip' }, fmtDur(x.shift.hours.durationMin)) : null, day(fromKey(x.key)))))]) : null; } },
    { id: 'felt', name: 'How shifts felt', about: 'The month’s average, and your last rated shifts', group: 'Numbers',
      tile: (now) => { const a = SL.monthAverage(S(), now); return a ? { label: 'Shifts felt', big: `${a} of 5`, sub: SL.MOOD_WORDS[Math.round(a) - 1].replace(/^an? /, ''), side: h('span', { class: 'wt-ic' }, art(SL.MOODS[Math.round(a) - 1], { size: 36 })), run: () => c.go('month') } : null; },
      full: (now) => { const l = Object.entries(S().shiftLog || {}).filter(([, v]) => v?.rating).sort(([a], [b]) => b.localeCompare(a)).slice(0, 7), a = SL.monthAverage(S(), now); return l.length ? card('How shifts felt', [h('div', { class: 'wn-moods' }, l.reverse().map(([k, v]) => h('button', { type: 'button', 'aria-label': `${fmtDateShort(fromKey(k.slice(0, 10)))}: ${v.rating} of 5`, onClick: () => c.logSheet(k) }, art(SL.MOODS[v.rating - 1], { size: 30 }), h('small', {}, fmtDateShort(fromKey(k.slice(0, 10))).slice(0, 6))))), a ? h('div', { class: 'small muted' }, `${a} of 5 this month`) : null]) : null; } },
    // ── what needs doing
    { id: 'needs', name: 'Needs you', about: 'At most three things that wait for you, worst first', group: 'To do', urgent: (now) => c.needItems(now).filter(x => x.rank >= 80).map(x => ({ text: x.text, run: x.run })), full: (now) => c.needsCard(now), tile: (now) => { const l = c.needItems(now); return l.length ? { label: 'Needs you', big: plural(l.length, 'thing'), sub: l[0].text, icon: I('check'), run: l[0].run } : null; } },
    { id: 'rota', name: 'Next month’s rota', about: 'From the 22nd, until next month’s rota is in', group: 'To do', sizes: ['m', 'w'], full: (now) => c.rotaCard(now), urgent: (now) => c.rotaUrgent(now) },
    { id: 'proposals', name: 'Proposals', about: 'Postings and swaps waiting to be taken', group: 'To do', sizes: ['m', 'w'], hide: () => c.alone(), full: ranked('proposals') },
    { id: 'updates', name: 'Schedule update', about: 'What changed when a schedule came in again', group: 'To do', sizes: ['m', 'w'], full: ranked('updates') },
    { id: 'log', name: 'Shift log', about: 'After a shift: how was it?', group: 'To do', sizes: ['m', 'w'], full: ranked('log') },
    { id: 'dates', name: 'Licence and contract dates', about: 'The next one to run out, and the ones after it', group: 'To do', by: ['lead', 'more', 'contract'], urgent: (now) => dates(now).filter(x => x.days <= 14 && !x.paper).map(x => ({ text: `${x.name}: ${inDays(x.days).toLowerCase()}`, run: x.run })),
      tile: (now) => { const x = dates(now)[0]; return x ? { label: x.name, big: dateWord(x), sub: `${x.date.getDate()} ${MONTHS[x.date.getMonth()].slice(0, 3)} ${x.date.getFullYear()}`, icon: I('calendar'), run: x.run } : null; },
      full: (now) => { const l = dates(now); return l.length ? card('Licence and contract dates', [rows(l.slice(0, 5).map(x => row(x.name, `${x.date.getDate()} ${MONTHS[x.date.getMonth()]} ${x.date.getFullYear()}`, h('span', { class: `chip ${x.days <= 30 ? 'warn' : ''}` }, dateWord(x)), x.run)))]) : null; } },
    // ── notes and plans
    { id: 'notes', name: 'Work notes', about: 'Your notes on leave, swaps, sign-in, who to ask', group: 'Notes and plans', hide: () => !c.family() && !W.all(S()).length, set: W.topics(S()).length ? [{ id: 'topic', label: 'Topic', one: [['', 'All'], ...W.topics(S()).map(([t]) => [t, t])], def: '' }] : null,
      tile: (now, set) => { const l = W.all(S()).filter(n => !set.topic || n.topic === set.topic); return l.length ? { label: set.topic || 'Work notes', big: plural(l.length, 'note'), sub: l[0].text, icon: I('note'), run: () => c.notes(set.topic) } : null; },
      full: (now, set) => { const l = W.all(S()).filter(n => !set.topic || n.topic === set.topic); return l.length ? card(set.topic || 'Work notes', [rows(l.slice(0, 4).map(n => row(n.text, n.topic, null, () => c.notes(n.topic, n.id)))), l.length > 4 ? h('button', { class: 'btn sm ghost', onClick: () => c.notes(set.topic) }, `All ${l.length}`) : null]) : null; } },
    { id: 'lastnote', name: 'Last shift note', about: 'What you wrote after your last shift', group: 'Notes and plans', tile: () => { const x = lastNote(S()); return x ? { label: 'Last note', big: fmtDateShort(fromKey(x.key.slice(0, 10))), sub: x.note, icon: I('note'), run: () => c.logSheet(x.key) } : null; }, full: () => { const x = lastNote(S()); return x ? card(`Note, ${fmtDateShort(fromKey(x.key.slice(0, 10)))}`, [h('p', { class: 'small wn-note' }, x.note), h('button', { class: 'btn sm ghost', onClick: () => c.logSheet(x.key) }, 'Open')]) : null; } },
    { id: 'leave', name: 'Next leave', about: 'Days until your next leave', group: 'Notes and plans', tile: (now) => { const l = nextLeave(S(), now); return l ? { label: 'Leave', big: l.days <= 0 ? 'Now' : inDays(l.days), sub: `${fmtDateShort(l.from)}, ${plural(l.len, 'day')}`, icon: I('leave'), run: () => c.go('month', 'leave') } : null; } },
    { id: 'cme', name: 'CME hours', about: 'Hours collected out of your target', group: 'Notes and plans', tile: (now) => { if (!Object.keys(S().cme || {}).length) return null; const p = CR.cmeProgress(S(), now), n = p.last12, t = p.target; return { label: 'CME', big: `${n} h`, sub: `of ${t}, last 12 months`, side: onRing(n, t), run: () => c.go('career', 'creds') }; } },
    { id: 'brief', name: 'Also today', about: 'Small things about the day, with Copy my day', group: 'Notes and plans', full: ranked('brief'), tile: (now) => { const l = D.briefing(S(), now); return l.length ? { label: 'Also today', big: plural(l.length, 'thing'), sub: l[l.length - 1].text, icon: I('list'), run: day(now) } : null; } },
    { id: 'tonight', name: 'Tonight', about: 'In the evening: when to sleep for the next shift', group: 'Notes and plans', full: ranked('tonight'), smart: (now) => (now.getHours() >= 20 && !working(md(now), now) ? 1 : 0) },
    { id: 'events', name: 'Calendar today', about: 'Your Google Calendar, with a line to add something', group: 'Notes and plans', hide: () => !c.family(), full: (now) => c.events(now), tile: (now) => { const e = c.nextEvent(now); return e ? { label: 'Calendar', big: e.when, sub: e.title, icon: I('calendar'), run: day(now) } : null; } },
    // ── the changing ones, and the wide screen's big ones
    { id: 'lead', name: 'What matters now', about: 'The one card Opus thinks matters most at this hour', group: 'More', sizes: ['m', 'w'], full: (now) => c.lead(now) },
    { id: 'more', name: 'More for today', about: 'The rest of the day’s cards, folded', group: 'More', sizes: ['m', 'w'], full: (now) => c.more(now) },
    { id: 'month', name: 'The month', about: 'Your calendar, small', group: 'More', sizes: ['m', 'w'], hide: (wide) => !wide, full: () => c.month() },
    { id: 'everyone', name: 'Everyone', about: 'The team list with search', group: 'More', sizes: ['m', 'w'], hide: (wide) => !wide, full: () => c.everyone() },
  ].map(d => ({ ...d, set: d.set || undefined }));
}
export function lastNote(s) { const x = Object.entries(s.shiftLog || {}).filter(([, v]) => v?.note).sort(([a], [b]) => b.localeCompare(a))[0]; return x ? { key: x[0], note: x[1].note } : null; }
/** The next stretch of leave (planned in Opus or written in the rota), the one that is running included. */
export function nextLeave(s, now) {
  const t0 = startOfDay(now), on = (d) => { const m = dayInfo(s, d).mine; return m?.shift.kind === 'leave'; };
  for (let i = 0; i <= 200; i++) { const d = addDays(t0, i); if (i > 62 && !dayInfo(s, d).mine) { const p = PLN.plannedLeave(s).find(r => r.from >= keyOf(d)); return p ? { from: fromKey(p.from), days: Math.round((fromKey(p.from) - t0) / 864e5), len: p.days } : null; } if (!on(d)) continue; let len = 1; while (len < 90 && on(addDays(d, len))) len++; return { from: d, days: i, len }; }
  return null;
}
