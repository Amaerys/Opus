// Team › Roster grid: everyone × every day. Press a shift and its row and column light up with the name, the date and the shift in words;
// press and hold a name (or press its total) for that person's month in numbers; press a date for everyone on that day; on your own
// shift, see who could take it. Names, dates and totals stay put while the grid scrolls. Rules in monthlook.js.
import { hint } from './hint.js';
import { onHold } from './hold.js';
import { ico } from './icons.js';
import { h, keyOf, fromKey, fmtDur, startOfDay, DAY_NAMES, DAY_SHORT, MONTHS } from './util.js';
import { siteName, mark, partOf, hoursOf } from './sites.js';
import { placeCls, placeIcon, placeKey, placeWords } from './places.js';
import { zoneOf, zoneIcon, zoneFull } from './zones.js';
import { isMe, dayInfo } from './model.js';
import { interpretCode } from './rota-parser.js';
import * as N from './nurses.js';
import * as PL from './people-logic.js';
import * as DIR from './directory.js';
import * as T from './team.js';
import * as ML from './monthlook.js';
import { nurseDate, showNurseDay, renderNurses, cellSheet, steadySheet, stCls, UNIT_LABELS, keyName, hoursShort, shiftLine } from './people-ui.js';

let ctx = null, month = null, unit = '', query = '', zoom = false, sel = null, at = { id: '', left: null, top: 0 };
// the schedule you picked (GP, FSED…) and Big cells stay after a refresh, on this device
try { const v = JSON.parse(localStorage.getItem('mandarin.rosterView')) || {}; if (typeof v.unit === 'string') unit = v.unit; zoom = !!v.zoom; } catch {}
export function initRoster(c) { ctx = c; }
// Nurses live in Team since 2.14: who is posted where on one day (the board), or their whole month in the grid
let nurseDay = true, asked = false, keyOpen = false, sideDay = { id: '', d: 0 };
/** From 1500 px the grid takes the whole width and the chosen day stands beside it; under that nothing changes. */
const roomy = () => globalThis.innerWidth >= 1500; let wasRoomy = roomy(); globalThis.addEventListener?.('resize', () => { if (roomy() === wasRoomy) return; wasRoomy = roomy(); if (document.querySelector('.view.active .rg')) ctx.render(); });
/** Everything that used to open the Nurses tab lands here; the board's day is set by people-ui (goNurses / nursesNow). */
export function openNurses() { unit = 'nurse'; nurseDay = true; asked = true; sel = null; const d = nurseDate(); month = new Date(d.getFullYear(), d.getMonth(), 1); if (!nursesIn(month)) unit = ''; }
const nursesIn = (m) => N.nurseRotaFor(S(), m);
const S = () => ctx.S();
const bare = (n) => String(n).replace(/^Dr\.?\s*/i, '').replace(/\s*-\s*TL$/, '');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const closeSheets = () => document.querySelectorAll('.sheet-bg').forEach(e => e.remove());
const dayWords = (date, long) => `${(long ? DAY_NAMES : DAY_SHORT)[date.getDay()]} ${date.getDate()} ${long ? MONTHS[date.getMonth()] : MONTHS[date.getMonth()].slice(0, 3)}`;

export function renderRoster() {
  const s = S(), rotas = Object.values(s.rotas); if (unit === 'nurse' && nurseDay && rotas.length) { const d = nurseDate(); month = new Date(d.getFullYear(), d.getMonth(), 1); }
  if (!rotas.length) return [h('div', { class: 'card empty' }, 'No schedules loaded', h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '10px' } }, ctx.importButton('Import schedules')))];
  const nowD = new Date(); if (!month) month = new Date(nowD.getFullYear(), nowD.getMonth(), 1);
  const y = month.getFullYear(), mo = month.getMonth() + 1, ofMonth = rotas.filter(r => r.year === y && r.month === mo), goTo = (d) => { month = d; sel = null; ctx.render(); };
  // the unit you picked (GP / Nurses / FSED…) stays picked when you change month
  const nav = h('div', { class: 'row', style: { marginBottom: '8px' } }, h('button', { class: 'btn icon sm', 'aria-label': 'Previous month', onClick: () => goTo(new Date(y, mo - 2, 1)) }, '‹'), h('b', { class: 'grow', style: { textAlign: 'center' } }, `${MONTHS[mo - 1]} ${y}`), h('button', { class: 'btn icon sm', 'aria-label': 'Next month', onClick: () => goTo(new Date(y, mo, 1)) }, '›'));
  if (!ofMonth.length) {
    const near = [...rotas].sort((a, b) => Math.abs((a.year * 12 + a.month) - (y * 12 + mo)) - Math.abs((b.year * 12 + b.month) - (y * 12 + mo)))[0];
    return [nav, h('div', { class: 'card empty' }, h('div', {}, `No schedule loaded for ${MONTHS[mo - 1]} ${y}`), h('div', { class: 'row wrap', style: { justifyContent: 'center', marginTop: '10px' } }, h('button', { class: 'btn', onClick: () => goTo(new Date(near.year, near.month - 1, 1)) }, `Go to ${MONTHS[near.month - 1]} ${near.year}`), ctx.importButton('Import schedules')))];
  }
  try { localStorage.setItem('mandarin.rosterView', JSON.stringify({ unit: unit === 'nurse' ? '' : unit, zoom })); } catch {}
  const r = ofMonth.find(x => x.unitKind === unit) || ofMonth.find(x => x.unitKind === 'gp') || ofMonth[0];
  const seg = r.unitKind === 'nurse' ? h('div', { class: 'seg', role: 'group', 'aria-label': 'Nurses' }, [[true, 'One day'], [false, 'Whole month']].map(([v, l]) => h('button', { class: nurseDay === v ? 'active' : '', 'aria-pressed': String(nurseDay === v), onClick: () => { nurseDay = v; sel = null; if (v) showNurseDay(month); ctx.render(); } }, l))) : null;
  // no nurse schedule this month: a quiet way to add one; said out loud only when you came here for the nurses
  const noNurses = nursesIn(month) || (!asked && !rotas.some(x => x.unitKind === 'nurse')) ? null : asked ? h('div', { class: 'card row wrap rg-non' }, h('div', { class: 'grow small' }, `No nurse schedule for ${MONTHS[mo - 1]} ${y} yet.`), ctx.importButton('Import it')) : null; asked = false;
  const picker = ofMonth.length > 1 ? h('div', { class: 'chips', style: { marginBottom: '8px' } }, ofMonth.map(x => h('button', { class: `chip ${x.id === r.id ? 'sel' : ''}`, onClick: () => { unit = x.unitKind; sel = null; if (unit === 'nurse' && nurseDay) showNurseDay(month); ctx.render(); } }, `${UNIT_LABELS[x.unitKind] || x.unit} · ${x.people.length}`))) : null;
  if (r.unitKind === 'nurse' && nurseDay) return [picker, seg, ...[renderNurses()].flat()];
  const nurseMap = r.unitKind === 'nurse' ? new Map(N.nurses(s).map(n => [ctx.personKeyOf(n), n])) : new Map(), all = ML.rowsOf(s, r);
  // same matcher as the list (name, title, unit, clinic, group, saved note/handles, number); its own text, so the two boxes never leak into each other
  const rows = all.filter(({ p, key }) => PL.matches(query, { p, units: [r.unitKind], clinic: nurseMap.get(key)?.clinic || p.clinic, group: N.GROUPS[p.group]?.label, contact: DIR.contactOf(key) }));
  const input = h('input', { type: 'search', placeholder: 'Filter this roster', value: query, class: 'dir-search rg-search', 'aria-label': 'Filter this roster', onInput: (e) => { query = e.target.value; ctx.render(); const i = document.querySelector('.view.active .rg-search'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } });
  const big = h('button', { class: `chip ${zoom ? 'sel' : ''}`, 'aria-pressed': String(zoom), title: 'Bigger cells, easier to tap', onClick: () => { zoom = !zoom; at.left = null; ctx.render(); } }, ico('zoom'), 'Big cells');
  const todayN = nowD.getFullYear() === y && nowD.getMonth() + 1 === mo ? nowD.getDate() : 0, cols = r.daysInMonth, gp = r.unitKind === 'gp', used = new Map(), cells = [], rowEls = [];
  const dateAt = (d) => new Date(y, mo - 1, d), dow = (d) => dateAt(d).getDay(), pd = ML.perDay(r, all), names = PL.shortNames(r.people.map(x => x.name)), short = new Map(r.people.map((p, i) => [p, names[i]]));
  const head = [h('span', { class: 'rg-name rg-corner' }), ...Array.from({ length: cols }, (_, i) => h('button', { class: `rg-h ${dow(i + 1) >= 5 ? 'we' : ''} ${todayN === i + 1 ? 'today' : ''}`, dataset: { day: i + 1 }, 'aria-label': `${dayWords(dateAt(i + 1), true)}: everyone on that day` }, h('small', {}, 'SMTWTFS'[dow(i + 1)]), i + 1)), h('span', { class: 'rg-tot rg-toth', title: 'Shifts this month' }, h('small', {}, 'Total'), 'Σ')];
  let lastGroup = null;
  rows.forEach((row, ri) => {
    const { p, me } = row;
    // a sticky label inside the full-width bar, so the group name stays in view when the grid scrolls sideways
    if (r.unitKind === 'nurse' && p.group !== lastGroup) { lastGroup = p.group; cells.push(h('div', { class: 'rg-sec', style: { gridColumn: `1 / span ${cols + 2}` } }, h('span', { class: 'rg-sec-l' }, N.GROUPS[p.group]?.label || ''))); }
    const name = h('button', { class: `rg-name rg-who ${me ? 'me' : ''}`, title: `${p.name}: hold or right click for call, WhatsApp and the month in numbers`, onClick: () => ctx.personSheet(p) }, h('span', { class: 'rg-nm' }, short.get(p)), h('span', { class: 'rg-nm rg-full' }, bare(p.name)));
    onHold(name, () => ctx.personMenu(p, [{ icon: 'list', label: 'Month in numbers', run: () => lookSheet(r, all, row) }])); cells.push(name); const els = [name]; rowEls.push(els);
    const t = ML.total(row), tot = h('button', { class: `rg-tot ${t.n ? '' : 'none'}`, 'aria-label': `${bare(p.name)}: ${plural(t.n, 'shift')}${t.posted ? `, ${plural(t.posted, 'day')} on a posting` : ''} this month. Open the month in numbers`, onClick: () => lookSheet(r, all, row) }, t.n || (t.posted ? '•' : '–'));
    const whole = PL.wholeMonth(r, p);
    if (whole && !me) { const sh = interpretCode(whole, r.legend, r.unitKind); used.set(whole, sh); cells.push(h('button', { class: `rg-c rg-span t-${PL.tClass(sh)} ${placeCls(sh)}`, style: { gridColumn: `span ${cols}` }, 'aria-label': `${p.name}: ${sh.label} all month`, onClick: () => ctx.personSheet(p) }, h('span', { class: 'rg-span-l' }, placeIcon(sh, 14), `${sh.label} · all month`)), tot); return; }
    for (let d = 1; d <= cols; d++) {
      const { code, sh, swap } = row.days[d - 1], ot = row.days[d - 1].ot || null, free = sh.kind === 'off';
      if (code && !free) used.set(code, sh); const nm = free ? '' : sh.kind === 'leave' ? 'L' : siteName(code, sh);
      const c = h('button', { class: `rg-c t-${ot && free ? 'fm' : PL.tClass(sh)} ${ot && free ? placeCls(ot.shift) : placeCls(sh) || stCls(code)} ${dow(d) >= 5 ? 'we' : ''} ${todayN === d ? 'today' : ''} ${swap ? 'swapped' : ''} ${ot && !free ? 'has-ot' : ''}`, dataset: { row: ri, d }, 'aria-label': `${p.name}, ${d} ${MONTHS[mo - 1]}: ${shiftLine(sh)}${ot ? `, overtime at ${zoneFull(ot.shift)}` : ''}${swap ? ', corrected by you' : ''}` }, ot && free ? zoneIcon(zoneOf(ot.shift).icon, 14) || 'OT' : [zoom ? placeIcon(sh, 15) : null, nm.length > 3 ? (zoom && placeIcon(sh, 1) ? '' : '•') : nm], ot && free ? null : mark(sh));
      cells.push(c); els[d] = c;
    }
    cells.push(tot); els.tot = tot;
  });
  if (!rows.length) cells.push(h('div', { class: 'rg-none', style: { gridColumn: `1 / span ${cols + 2}` } }, h('span', {}, `Nobody in this roster matches “${query}”`)));
  // how many are on per day (the whole rota, whatever the filter shows); thin days are thin for this month, not against a rule
  else {
    cells.push(h('span', { class: 'rg-name rg-foot', title: gp ? 'Doctors on at the clinics each day' : 'On duty each day' }, gp ? 'Doctors on' : 'On duty'), ...pd.on.map((n, i) => h('button', { class: `rg-f ${pd.thin[i] ? 'thin' : ''} ${todayN === i + 1 ? 'today' : ''}`, dataset: { day: i + 1 }, 'aria-label': `${dayWords(dateAt(i + 1), true)}: ${n} on${pd.thin[i] ? ', a thin day' : ''}` }, n || '')), h('span', { class: 'rg-tot rg-f', title: 'Average per day' }, `~${Math.round(pd.avg)}`));
    if (pd.away.some(Boolean)) cells.push(h('span', { class: 'rg-name rg-foot rg-f2', title: 'Admin days, HQ, compounds, projects and postings' }, 'Elsewhere'), ...pd.away.map(n => h('span', { class: 'rg-f rg-f2' }, n || '')), h('span', { class: 'rg-tot rg-f rg-f2' }));
  }
  if (gp && S().me) head.slice(1, cols + 1).forEach((el, i) => onHold(el, () => ctx.dayMenu(dateAt(i + 1))));
  const grid = h('div', { class: `rg ${zoom ? 'zoom' : ''}`, style: { '--cols': cols } }, ...head, ...cells), box = h('div', { class: 'rg-scroll' }, grid), say = h('div', { class: 'rg-say', 'aria-live': 'polite' }), side = roomy() ? h('aside', { class: 'rw-side', 'aria-label': 'The chosen day' }, say, h('div', { class: 'rw-day' })) : null;

  // ── the pressed shift
  const lit = []; const light = (el, c) => { if (el) { el.classList.add(c); lit.push([el, c]); } };
  const show = () => {
    for (const [el, c] of lit.splice(0)) el.classList.remove(c); const ri = sel && sel.id === r.id ? rows.findIndex(x => x.key === sel.key) : -1, d = sel?.d, els = rowEls[ri];
    if (side) { const n = els?.[d] ? d : sideDay.id === r.id ? sideDay.d : todayN || 1; side.querySelector('.rw-day').replaceChildren(...dayParts(r, all, n).flat().filter(Boolean)); [head[n], grid.querySelector(`.rg-f[data-day="${n}"]`)].forEach(e => light(e, 'sd')); }
    grid.classList.toggle('lit', !!els?.[d]); if (!els?.[d]) { say.classList.remove('on'); say.replaceChildren(); return; }   // nothing pressed: no line over the grid (2.23); the how-to waits behind the "?" beside the filter
    els.forEach(e => light(e, 'hl')); light(els.tot, 'hl'); rowEls.forEach(e => light(e[d], 'hl')); light(head[d], 'hl'); light(grid.querySelector(`.rg-f[data-day="${d}"]`), 'hl'); light(els[d], 'hx');
    const row = rows[ri], x = row.days[d - 1], date = dateAt(d), ot = x.ot || null, what = x.sh.kind === 'off' ? (ot ? '' : 'Off') : x.sh.kind === 'leave' ? x.sh.label || 'Leave' : [[siteName(x.code, x.sh), placeWords(placeKey(x.sh))].filter((w, i, a) => w && a.indexOf(w) === i).join(' · '), partOf(x.sh), hoursOf(x.sh)].filter(Boolean).join(', ');
    const future = startOfDay(date) >= startOfDay(nowD), mine = row.me && gp && x.sh.kind === 'work' && future;
    const face = ot && x.sh.kind === 'off' ? ot.shift : x.sh, pi = face.field ? zoneIcon(zoneOf(face).icon, 24) : placeIcon(face, 24);
    say.classList.add('on'); say.replaceChildren(pi ? h('span', { class: `rg-pic ${placeCls(face)}` }, pi) : '', h('div', { class: 'grow' }, h('b', {}, `${row.me ? 'You' : bare(row.p.name)}, ${dayWords(date)}`), h('div', { class: 'small' }, [what, ot ? `Overtime at ${zoneOf(ot.shift).name}, ${hoursOf(ot.shift)}` : '', x.swap ? 'corrected by you' : ''].filter(Boolean).join(' · '))),
      mine ? h('button', { class: 'btn sm primary', onClick: () => coverSheet(date) }, 'Who’s free?') : null, h('button', { class: 'btn sm ghost', onClick: () => cellSheet(r, row.p, d, x) }, 'More'), h('button', { class: 'btn sm ghost rg-x', 'aria-label': 'Clear', onClick: () => { sel = null; show(); } }, '✕'));
  };
  grid.addEventListener('click', (e) => {
    const c = e.target.closest('.rg-c[data-d]'), dy = e.target.closest('[data-day]');
    if (c) { const key = rows[+c.dataset.row].key, d = +c.dataset.d; sel = sel?.id === r.id && sel.key === key && sel.d === d ? null : { id: r.id, key, d }; sideDay = { id: r.id, d }; show(); }
    else if (dy && side) { sideDay = { id: r.id, d: +dy.dataset.day }; sel = null; show(); }
    else if (dy) daySheet(r, all, +dy.dataset.day); else if (sel && !e.target.closest('button')) { sel = null; show(); }
  });
  show(); clearWhenOutside(() => { if (sel) { sel = null; show(); } }, box, side || say);
  // opens at today (two days before it in view), then stays where you left it
  box.addEventListener('scroll', () => { if (box.isConnected) at = { id: `${r.id}${zoom}`, left: box.scrollLeft, top: box.scrollTop }; }, { passive: true });
  const place = () => { if (!box.isConnected || !box.clientWidth) return false; if (at.id === `${r.id}${zoom}` && at.left != null) { box.scrollLeft = at.left; box.scrollTop = at.top; } else { const w = head[2] ? head[2].offsetLeft - head[1].offsetLeft : 30; box.scrollLeft = todayN ? Math.max(0, (todayN - 3) * w) : 0; } return true; };
  requestAnimationFrame(() => { if (!place()) setTimeout(place, 120); });
  const legend = [...used.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).slice(0, 24).map(([code, sh]) => h('span', { class: `rg-key` }, h('i', { class: `rg-sw t-${PL.tClass(sh)} ${placeCls(sh) || stCls(code)}`, 'aria-hidden': 'true' }, placeIcon(sh, 14)), h('b', {}, keyName(code, sh)), ' ', sh.kind === 'work' ? [sh.label.replace(/ \(.*\)$/, ''), sh.hours ? ` ${hoursShort(sh)}` : ''] : sh.label));
  // 2.23: nothing sits over the grid until a shift is pressed. The how-to waits behind the "?" beside the filter, and the key under the
  // grid is closed until it is opened (it stays as you left it while Opus is open).
  const how = hint('How to use the roster', [h('p', {}, 'Press a shift to see whose it is and what it means.'), h('p', {}, 'Press a name for the card. Hold it, or right click, for call, WhatsApp and the month in numbers.'), gp ? h('p', {}, 'Press a date for everyone on that day. Hold it for your own day’s short menu.') : null]);
  const key = h('details', { class: 'rg-keyfold', open: keyOpen, onToggle: (e) => { keyOpen = e.currentTarget.open; } }, h('summary', {}, h('span', { class: 'grow' }, `${rows.length} ${rows.length === 1 ? 'person' : 'people'}`), h('span', { class: 'rg-keyword' }, 'Key'), h('span', { class: 'set-chev', 'aria-hidden': 'true' }, '›')),
    legend.length ? h('div', { class: 'rg-legend' }, legend) : null,
    h('div', { class: 'tiny dim', style: { margin: '8px 2px 2px' } }, `Colour is the place: a deeper shade is an evening, the deepest a night.${gp ? ' Σ counts shifts with hours; leave, days off and postings without hours (•) are not in it.' : ''}`));
  if (side) return [noNurses, h('div', { class: 'rw' }, h('div', { class: 'rw-main' }, h('div', { class: 'rw-bar' }, nav, picker, seg, h('div', { class: 'row rg-tools' }, input, big, how)), box, key, nursesIn(month) ? null : h('div', { class: 'row', style: { justifyContent: 'flex-end' } }, ctx.importButton('Add the nurse schedule'))), side)];
  return [nav, noNurses, picker, seg, h('div', { class: 'row rg-tools' }, input, big, how), say, box, key,
    nursesIn(month) ? null : h('div', { class: 'row', style: { justifyContent: 'flex-end' } }, ctx.importButton('Add the nurse schedule'))];
}
let outside = null;
function clearWhenOutside(run, ...keep) { if (outside) document.removeEventListener('click', outside); outside = (e) => { if (!keep[0].isConnected) { document.removeEventListener('click', outside); return; } if (e.target.isConnected && !keep.some(k => k.contains(e.target)) && !e.target.closest('.sheet-bg, .tabs')) run(); }; document.addEventListener('click', outside); }

// ───────── one person's month in numbers
/** From a person's own sheet: the month on screen there. */
export function openLook(r, key) { const all = ML.rowsOf(S(), r), row = all.find(x => x.key === key); if (row) lookSheet(r, all, row); }
function lookSheet(r, all, row) {
  const s = S(), o = ML.look(r, row), avg = ML.average(r, all), gp = r.unitKind === 'gp', prefix = `${r.year}-${String(r.month).padStart(2, '0')}`, withMe = row.me || !s.me ? null : [...T.daysWith(s, row.key)].filter(k => k.startsWith(prefix)).sort();
  const bar = (label, v, a, max, unitW = '') => { const m = Math.max(max, v, a, 1); return h('div', { class: 'lk-row', role: 'img', 'aria-label': `${label}: ${v}${unitW}, average ${a}${unitW}` }, h('span', { class: 'lk-l' }, label), h('b', {}, `${v}${unitW}`), h('span', { class: 'lk-bar' }, h('i', { style: { width: `${v / m * 100}%` } }), h('em', { style: { left: `${a / m * 100}%` } })), h('span', { class: 'tiny dim' }, `avg ${a}`)); };
  const mx = {}; for (const x of all) { const l = ML.look(r, x); for (const k of ['shifts', 'hours', 'nights', 'evenings', 'weekend', 'run']) mx[k] = Math.max(mx[k] || 0, l[k]); }
  const strip = h('div', { class: 'lk-strip', 'aria-hidden': 'true' }, row.days.map((x, i) => h('i', { class: `t-${PL.tClass(x.sh)} ${placeCls(x.sh)}`, title: `${i + 1}: ${ML.nameOfShift(x)}` })));
  const ot = row.me ? row.days.map((_, i) => ML.overtimeOn(s, new Date(r.year, r.month - 1, i + 1))).filter(Boolean) : [], chips = (l) => h('div', { class: 'chips' }, l.map(p => h('span', { class: `chip ${placeCls(p.sh).replace(/pp-./, 'pp-D')}` }, placeIcon(p.sh, 14), `${p.name} × ${p.n}`)));
  steadySheet([h('h2', {}, row.me ? 'Your month' : bare(row.p.name)), h('div', { class: 'small muted' }, `${MONTHS[r.month - 1]} ${r.year} · ${UNIT_LABELS[r.unitKind] || r.unit}`),
    h('p', { class: 'lk-say' }, ML.inWords(o, avg)), strip,
    o.shifts ? h('div', { class: 'lk' }, bar('Shifts', o.shifts, avg.shifts, mx.shifts), bar('Hours', o.hours, avg.hours, mx.hours, 'h'), bar('Nights', o.nights, avg.nights, mx.nights), bar('Evenings', o.evenings, avg.evenings, mx.evenings), bar('Fri and Sat', o.weekend, avg.weekend, mx.weekend), bar('Longest run', o.run, avg.run, mx.run, ' d')) : null,
    h('div', { class: 'lk-facts' }, [[o.off, 'days off'], [o.leave, 'leave'], withMe ? [withMe.length, 'shifts with you'] : null, o.offRun > 1 ? [o.offRun, 'longest rest'] : null, o.posted ? [o.posted, 'days posted'] : null, ot.length ? [ot.length, 'overtime'] : null].filter(Boolean).map(([n, l]) => h('div', {}, h('b', {}, n), h('span', {}, l)))),
    o.places.length ? [h('div', { class: 'title' }, 'Where'), chips(o.places)] : null, o.posts.length ? chips(o.posts) : null,
    o.busiest ? h('p', { class: 'small muted' }, `Fullest week: ${o.busiest.from} to ${o.busiest.to} ${MONTHS[r.month - 1].slice(0, 3)}, ${o.busiest.hours}h.`) : null,
    withMe?.length ? [h('div', { class: 'title' }, 'With you on'), h('div', { class: 'chips' }, withMe.map(k => h('button', { class: 'chip', onClick: () => { closeSheets(); ctx.openDay(fromKey(k)); } }, dayWords(fromKey(k)).replace(/ \w+$/, ''))))] : null,
    h('p', { class: 'tiny dim' }, `Counted: every working day with hours in the rota (clinics, SF, admin, HQ, compound). Not counted: leave, days off, and postings without hours. Average: the ${avg.n} ${gp ? 'doctors' : 'people'} with at least one shift. From the rota loaded here${gp ? ', with your corrections' : ''}.`),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn grow', onClick: () => { closeSheets(); ctx.personSheet(row.p); } }, row.me ? 'Open your rota' : 'Open their rota'))]);
}

// ───────── everyone on one day
function daySheet(r, all, d) { steadySheet(dayParts(r, all, d)); }
/** Everyone on that day, by place. In a sheet, or beside the grid on a wide screen (2.33). */
function dayParts(r, all, d) {
  const date = new Date(r.year, r.month - 1, d), b = ML.dayBoard(r, all, d), pd = ML.perDay(r, all), who = (x, extra = '') => h('button', { class: `chip ${x.me ? 'sel' : ''}`, onClick: () => { closeSheets(); ctx.personSheet(x.p); } }, x.me ? 'You' : bare(x.p.name).split(' ').slice(0, 2).join(' '), extra ? h('small', { class: 'dim' }, ` ${extra}`) : null);
  const quiet = (label, l, extra) => (l.length ? h('details', { class: 'rd-more' }, h('summary', {}, `${label} (${l.length})`), h('div', { class: 'chips' }, l.map(x => who(x, extra?.(x))))) : null);
  return [h('h2', {}, dayWords(date, true)), h('div', { class: 'small muted' }, `${pd.on[d - 1]} on${r.unitKind === 'gp' ? ' at the clinics' : ''}, ${pd.avg} on an average day${pd.thin[d - 1] ? ' · a thin day this month' : ''}`),
    b.places.map(pl => h('div', { class: 'card rd-place' }, h('div', { class: `title ${placeCls(pl.sh).replace(/^pl /, '')} pl-ink` }, placeIcon(pl.sh, 20), `${pl.place} · ${pl.n}`), pl.parts.map(pt => h('div', { class: 'rd-part' }, h('span', { class: `rd-l ${{ Day: 'D', Eve: 'E', Night: 'N' }[pt.part] || ''}` }, pt.part || 'On', h('small', {}, hoursOf(pt.people[0].sh))), h('div', { class: 'chips' }, pt.people.map(x => who(x))))))),
    b.places.length ? null : h('p', { class: 'muted' }, 'Nobody on that day in this rota.'),
    b.ot.length ? h('div', { class: 'card fm-card' }, h('div', { class: 'title' }, `On overtime · ${b.ot.length}`), h('div', { class: 'chips' }, b.ot.map(x => who(x, zoneOf(x.ot.shift).name)))) : null,
    quiet('On a posting', b.posted, x => x.sh.label), quiet('On leave', b.leave), quiet('Off', b.off),
    h('div', { class: 'row' }, h('button', { class: 'btn grow', onClick: () => { closeSheets(); ctx.openDay(date); } }, 'Open that day'))];
}

// ───────── who could take your shift
function coverSheet(date) {
  const c = ML.cover(S(), date); if (!c.mine) return;
  const who = (x) => h('button', { class: 'item clickable', onClick: () => { closeSheets(); ctx.personSheet(x.person); } }, h('div', { class: 'grow' }, h('div', { class: 'name' }, bare(x.person.name)), x.why ? h('div', { class: 'meta' }, x.why) : null));
  steadySheet([h('h2', {}, 'Who could take it?'), h('div', { class: 'small muted' }, `Your ${ML.nameOfShift({ code: c.mine.code, sh: c.mine.shift })} on ${dayWords(date, true)}, ${hoursOf(c.mine.shift)}. This only looks: nobody is told and nothing changes.`),
    h('div', { class: 'title', style: { marginTop: '12px' } }, `Off and rested (${c.free.length})`), c.free.length ? h('div', { class: 'list' }, c.free.map(who)) : h('p', { class: 'small muted' }, 'Nobody is off with enough rest on both sides.'),
    c.tight.length ? h('details', { class: 'rd-more' }, h('summary', {}, `Off, but tight (${c.tight.length})`), h('div', { class: 'list' }, c.tight.map(who))) : null,
    c.busy.length ? h('p', { class: 'small muted' }, `On overtime that day: ${c.busy.map(x => `${bare(x.person.name)} (${zoneOf(x.on.shift).name})`).join(', ')}.`) : null,
    h('p', { class: 'tiny dim' }, 'Rested means: no night the day before or after, 11 hours between shifts, at most 6 days in a row and a free 24 hours that week.'),
    h('button', { class: 'btn', onClick: () => { closeSheets(); ctx.cover(date); } }, 'Even swaps and messages')]);
}
