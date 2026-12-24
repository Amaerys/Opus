// The shift kit's screens: the card on Today, the kit itself (Now · Transfer · Incident · Zone · Files), and the small sheets that keep
// it current. Made for one hand on a phone: call buttons on the right, the five parts along the bottom. All content is data (kit.js).
import * as K from './kit.js';
import { ico } from './icons.js';
import { zoneOf, zoneFull } from './zones.js';
import * as KF from './kit-files.js';
import * as G from './google.js';
import { pdfItems, pdfDoc } from './pdftext.js';
import { revert } from './store.js';
import { dayInfo, shiftWindow } from './model.js';
import { h, toast, keyOf, fromKey, addDays, fmtDate, fmtDateShort, fmtTime, fmtDur, uid } from './util.js';

let S, update, sheet, render, go, family, personSheet;
export function initKit(x) { ({ S, update, sheet, render, go, family, personSheet } = x); KF.load().then(() => { if (KF.have.size) render(); }); }
const ui = { tab: 'now', zone: '', at: 'now', ans: {}, level: '', called: null, open: new Set(), busy: '', failed: new Map() };
const TABS = [['now', 'Now'], ['transfer', 'Transfer'], ['incident', 'Incident'], ['zone', 'Zone'], ['files', 'Files']];
/** Open the kit on a part ('transfer', 'zone', …). */
export function openPart(tab, { zone = '' } = {}) { ui.tab = TABS.some(t => t[0] === tab) ? tab : 'now'; ui.zone = zone; ui.at = 'now'; go('kit'); }
const setTab = (t) => { ui.tab = t; render(); window.scrollTo(0, 0); };

// ───────── small pieces
const ICON = { call: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z', map: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5' };
function icon(name) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('kit-ic'); p.setAttribute('d', ICON[name]); s.append(p); return s; }
const linkBtn = (cls, url, ...kids) => h('a', { class: cls, href: url, target: '_blank', rel: 'noopener' }, ...kids);
/** A tap on Call that the "no answer in 5 minutes" rule is about starts its clock. */
function noteCall(id) { const w = K.all(S(), 'levels')[0]?.wait; if (w && w.from === id) { ui.called = { id, at: Date.now() }; setTimeout(render, 300); } }
function callBtn(who, { id = '', label = 'Call', cls = '' } = {}) {
  const d = K.dial(who.t || who.phone); if (!d) return null;
  return h('a', { class: `kit-call ${cls}`, href: d.tel, 'aria-label': `Call ${who.n || who.name}, ${d.show}`, onClick: () => { if (id) noteCall(id); } }, icon('call'), label);
}
function row(who, { id = '', role = '', sub = '', edit = null, strong = false, text = '' } = {}) {
  const d = K.dial(who.t || who.phone), name = who.n || who.name; if (!d) return null;
  return h('div', { class: `kit-row ${strong ? 'strong' : ''}` }, h(edit ? 'button' : 'div', { class: 'grow kit-who', onClick: edit }, h('div', { class: 'kit-role' }, role), h('div', { class: 'kit-name' }, name), h('div', { class: 'tiny dim' }, [sub, d.show].filter(Boolean).join(' · '))),
    d.wa ? linkBtn('kit-wa', d.wa + (text ? `?text=${encodeURIComponent(text)}` : ''), 'WhatsApp') : null, callBtn(who, { id }));
}
/** A fold that stays the way you left it when the screen redraws. */
function fold(key, title, ...kids) { return h('details', { class: 'kit-fold', open: ui.open.has(key) ? '' : null, onToggle: (e) => { e.currentTarget.open ? ui.open.add(key) : ui.open.delete(key); } }, h('summary', {}, title), ...kids); }
const day = (k) => fmtDateShort(fromKey(k));
function source(r) { const f = r.file && K.get(S(), r.file); return r.src ? h('div', { class: 'kit-src tiny dim' }, `From ${r.src}${r.srcDate ? `, ${fmtDate(fromKey(r.srcDate))}` : ''}`, f ? h('button', { class: 'kit-link', onClick: () => openFile(r.file) }, 'Open') : null) : null; }
/** Whether you sign in at this overtime zone, and how: the how is the kit's own text, never written here. */
function clockLine(z) {
  const c = z?.clock || { state: 'unknown', text: '' }, how = c.text || (c.state === 'yes' ? 'needed here.' : c.state === 'no' ? 'none here.' : 'not known for this zone.');
  return h('div', { class: `kit-clock ${c.state}` }, h('b', {}, 'Overtime sign-in: '), how);
}
const inGroup = (c, g) => c.group.split(' ').includes(g);   // one person can stand in two places: the supervisor is also the first backup of the transfer line
const placeOf = (e) => (e.shift.place ? zoneFull(e.shift) : e.code);
const lines = (list) => list.map(l => h('div', { class: `small kit-line ${l.warn ? 'late' : ''}` }, l.t));
/** Map buttons, the pin of your own clinic first (BW-E: the one named Egypt). */
function pinBtns(z, e = null) { const c = String(e?.shift.clinic || '').toLowerCase(), l = [...(z?.pins || [])].sort((a, b) => (c && b.label.toLowerCase().includes(c) ? 1 : 0) - (c && a.label.toLowerCase().includes(c) ? 1 : 0)); return l.map((p, i) => linkBtn(`btn ${i ? '' : 'kit-map'}`, p.url, icon('map'), l.length > 1 ? p.label : 'Map')); }
function parkingLines(z) { return (z?.parking || []).map(p => h('div', { class: 'small kit-line' }, `Parking: ${p.text} `, p.url ? h('a', { class: 'kit-link', href: p.url, target: '_blank', rel: 'noopener' }, p.link || 'Map') : null)); }

// ───────── the card on Today
/** On an overtime day: the four calls you may need, before the shift the way there. null when the kit has nothing to say today. */
export function todayCard(now = new Date()) {
  const s = S(); if (K.isEmpty(s)) return null;
  const sh = K.shiftFor(s, now, 1); if (!sh || (sh.when === 'next' && sh.entry.window.start - now > 20 * 3600000)) return null;
  const z = K.zoneOf(s, sh.entry.code), on = sh.when === 'now', quick = h('div', { class: 'kit-quick' }, h('button', { class: 'btn', onClick: () => openPart('transfer') }, 'Transfer'), h('button', { class: 'btn', onClick: () => openPart('incident') }, 'Incident'), ...(on ? pinBtns(z, sh.entry).slice(0, 1) : []));
  const card = h('div', { class: 'card kit-card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, `Shift kit · ${zoneOf(sh.entry.shift).name || sh.entry.code}`), h('button', { class: 'btn sm', onClick: () => openPart('now') }, 'Open')));
  if (!on) card.append(h('div', { class: 'small muted' }, `${keyOf(now) === sh.key ? 'Today' : 'Tomorrow'} ${fmtTime(sh.entry.window.start)}–${fmtTime(sh.entry.window.end)}`), ...parkingLines(z), ...lines(K.busLines(z, sh.entry.shift.hours)), clockLine(z), z?.pins.length ? h('div', { class: 'row wrap kit-pins' }, ...pinBtns(z, sh.entry)) : h('div', { class: 'small muted' }, 'No map pin saved for this zone yet.'), quick);
  else {
    // on the shift (2.21, 2.24): one row under your day, never taller than one button. Transfer, then who to call, then the map. On
    // overtime that is the adult emergency on-call and the children's one side by side (families come to the overtime sites; the
    // villages and offices on the rota are workers), each found by what the list is. At a park clinic FSED covers, so no overtime
    // name shows there. Every name and number is the owner's own data.
    const row = [h('button', { class: 'btn', onClick: () => openPart('transfer') }, 'Transfer')];
    if (K.fsedCovers(sh.entry.shift, z)) row.push(fsedBtn(s, now));
    else { const { em, peds } = K.barLists(s); if (em || peds) row.push(ocBtn(em, 'EM', now), ocBtn(peds, 'Peds', now)); }
    row.push(...pinBtns(z, sh.entry).slice(0, 1).map(a => { if (row.length > 2) { a.classList.add('kit-map-i'); a.setAttribute('aria-label', 'Map'); } return a; }));
    card.classList.add('kit-row-card'); card.append(h('div', { class: 'kit-strip' }, ...row));
  }
  return card;
}
const bare = (n) => String(n || '').replace(/^(dr|prof)\.?\s+/i, '');
/** One on-call call button of the bar: a short tag ("EM", "Peds") and the name, two lines at most. The name is only ever the one the
 *  list gives for this minute; a list that is missing, ended or has no name for now says so, and the tap opens the kit instead. */
function ocBtn(l, tag, now) {
  const o = l ? K.onCall(l, now) : null, one = o && o.first.length === 1 ? o.first[0].who : null, d = one ? K.dial(one.t || one.phone) : null, what = l ? `${l.short} on call` : `${tag} on call`;
  const lab = (text, cls = '') => h('span', { class: `kit-oc-2 ${cls}` }, h('small', {}, ico('phone', 11), tag), h('b', {}, text));
  if (d) return h('a', { class: 'btn kit-oc two', href: d.tel, 'aria-label': `Call ${one.n || one.name}, ${what}` }, lab(bare(one.n || one.name)));
  const say = !l ? 'no list' : o.first.length ? o.first.map(f => bare(f.who.n)).join(' or ') : o.state === 'ended' ? 'list ended' : o.state === 'notyet' ? 'list not started' : 'no name now';
  return h('button', { class: `btn kit-oc two ${o?.first.length ? '' : 'none'}`, 'aria-label': `${what}: ${o?.first.length ? `${say}, open the kit to call` : !l ? 'no list in your kit' : o.state === 'ended' ? 'the list has ended, no name to call' : 'no name for now'}`, onClick: () => openPart('now') }, lab(say));
}
/** Who the imported FSED rota has in at this minute (last night's tail included): the people Opus already calls "FSED on call". */
export function fsedNow(s, now) { const out = []; for (const dt of [addDays(now, -1), now]) for (const e of dayInfo(s, dt).fsed || []) { const w = shiftWindow(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()), e.shift); if (w && w.start <= now && now < w.end && !out.some(x => x.person.name === e.person.name)) out.push(e); } return out; }
const hasFsedRota = (s, now) => Object.values(s.rotas || {}).some(r => r.unitKind === 'fsed' && r.year === now.getFullYear() && r.month === now.getMonth() + 1);
/** At a park clinic: FSED on call, from the FSED rota in Opus. No rota for the month, or nobody in now: no name rather than a wrong one. */
function fsedBtn(s, now) {
  const on = fsedNow(s, now), say = on.length ? on.map(e => bare(e.person.name)).join(', ') : hasFsedRota(s, now) ? 'no name now' : 'rota not in Opus';
  return h('button', { class: `btn kit-oc two ${on.length ? '' : 'none'}`, 'aria-label': `FSED on call: ${say}`, onClick: () => (on.length === 1 && personSheet ? personSheet(on[0].person) : openPart('now')) }, h('span', { class: 'kit-oc-2' }, h('small', {}, 'FSED on call'), h('b', {}, say)));
}
/** Who to call this minute, for the On call window: the lists asked for, each with the one name its list gives now. At a park clinic
 *  FSED covers, so its name stands there and no overtime one. → [{ tag, what, name, tel }] */
export function callNow(now, ids = []) {
  const s = S(), sh = K.shiftFor(s, now, 1), z = sh ? K.zoneOf(s, sh.entry.code) : null, tag = (l) => ({ em: 'EM', peds: 'Peds' }[K.listKind(l)] || l.short);
  if (sh?.when === 'now' && K.fsedCovers(sh.entry.shift, z)) return fsedNow(s, now).map(e => ({ tag: 'FSED', what: 'FSED on call', name: bare(e.person.name), tel: '' }));
  return ids.map(id => K.all(s, 'oncall').find(l => l.id === id)).filter(Boolean).map(l => { const o = K.onCall(l, now), one = o.first.length === 1 ? o.first[0].who : null, d = one ? K.dial(one.t || one.phone) : null;
    return { tag: tag(l), what: `${l.short} on call`, name: one ? bare(one.n || one.name) : o.first.length ? o.first.map(f => bare(f.who.n)).join(' or ') : o.state === 'ended' ? 'list ended' : o.state === 'notyet' ? 'list not started' : 'no name now', tel: d?.tel || '' }; });
}
/** The same on the kit screen, with the reason. */
function fsedCard(s, now, lead) {
  const on = fsedNow(s, now);
  return h('div', { class: 'card kit-fsed' }, h('div', { class: 'title' }, 'FSED on call'), h('div', { class: 'small kit-line' }, lead),
    ...on.map(e => h('button', { class: 'kit-row strong kit-fsed-who', onClick: () => personSheet?.(e.person) }, h('div', { class: 'grow kit-who' }, h('div', { class: 'kit-role' }, e.shift.label || 'FSED'), h('div', { class: 'kit-name' }, e.person.name)), h('span', { class: 'tiny dim' }, 'Open'))),
    on.length ? null : h('div', { class: 'kit-none' }, h('b', {}, hasFsedRota(s, now) ? 'The FSED rota in Opus has nobody in at this hour.' : 'Opus has no FSED rota for this month, so it shows no name.'), h('div', { class: 'small' }, hasFsedRota(s, now) ? 'Call FSED itself.' : 'Import it under Team, or call FSED itself.')));
}
/** Your own rota shift at this minute, if one is running: { shift, date } or null. */
function rotaNow(s, now) { for (const dt of [now, addDays(now, -1)]) { const d0 = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()), m = dayInfo(s, d0).mine, w = m && m.shift?.kind === 'work' ? shiftWindow(d0, m.shift) : null; if (w && w.start <= now && now < w.end) return { shift: m.shift, date: d0 }; } return null; }
/** For "Needs you" on Today: the nearest overtime shift, at most 3 days off, that an on-call list does not cover. */
export function listNeed(now = new Date()) { const g = K.gaps(S(), now, 3)[0]; return g ? { text: `No ${g.list.short} on-call list for ${day(g.key)}`, sub: `The one you have ends ${g.list.rows.length ? day(g.list.rows[g.list.rows.length - 1].to) : 'nowhere'}`, run: () => listSheet(g.list.id) } : null; }

// ───────── the kit
export function renderKit() {
  const s = S(), now = new Date();
  if (K.isEmpty(s)) return [h('h1', {}, 'Shift kit'), h('div', { class: 'card' }, h('div', { class: 'name' }, 'Your shift kit is empty.'), h('p', { class: 'small muted' }, 'It holds who to call on an overtime shift, your zones, the guides and the forms. ' + (family?.() === false ? 'Add one if a colleague sends you a kit file.' : 'When Claude has sent one, it waits on Today under Proposals.')), h('button', { class: 'btn', onClick: importSheet }, 'Add a kit file'))];
  const sh = K.shiftFor(s, now), z = ui.zone ? K.get(s, ui.zone) : sh ? K.zoneOf(s, sh.entry.code) : null;
  const left = sh?.when === 'now' ? `until ${fmtTime(sh.entry.window.end)}, ${fmtDur(Math.max(1, Math.round((sh.entry.window.end - now) / 60000)))} left` : sh ? `next: ${day(sh.key)}, ${fmtTime(sh.entry.window.start)}–${fmtTime(sh.entry.window.end)}` : 'no overtime shift ahead';
  const body = { now: partNow, transfer: partTransfer, incident: partIncident, zone: partZone, files: partFiles }[ui.tab] || partNow;
  return h('div', { class: 'kit' }, h('div', { class: 'row kit-head' }, h('button', { class: 'btn sm ghost', onClick: () => go('today') }, '‹ Today'), h('div', { class: 'grow' }, h('h1', {}, 'Shift kit'), h('div', { class: 'small muted' }, [sh ? placeOf(sh.entry) : '', left].filter(Boolean).join(' · ')))),
    h('div', { class: 'kit-body' }, ...[body(s, now, sh, z)].flat().filter(Boolean)),
    h('div', { class: 'kit-nav', role: 'tablist', 'aria-label': 'Parts of the shift kit' }, TABS.map(([id, l]) => h('button', { role: 'tab', 'aria-selected': String(ui.tab === id), class: ui.tab === id ? 'active' : '', onClick: () => setTab(id) }, l))));
}

// ── Now: where you are, then who to call, nearest need first
function partNow(s, now, sh, z) {
  const out = [], on = sh?.when === 'now', soon = sh && !on && sh.entry.window.start - now < 36 * 3600000, ending = on && sh.entry.window.end - now < 3 * 3600000, fresh = on && now - sh.entry.window.start < 2 * 3600000;
  const at = soon && ui.at === 'shift' ? new Date(+sh.entry.window.start + 60000) : now;
  if (sh) {
    const recApp = K.all(s, 'steps');
    out.push(h('div', { class: 'card' }, h('div', { class: 'row wrap kit-pins' }, ...pinBtns(z, sh.entry).slice(0, 4), ...recApp.filter(v => v.url).map(v => linkBtn('btn', v.url, v.short || v.title, ico('open', 14))), z ? h('button', { class: 'btn ghost', onClick: () => setTab('zone') }, 'Zone details') : null),
      z ? clockLine(z) : h('div', { class: 'small muted' }, `No zone saved for ${sh.entry.code} yet.`),
      on && !fresh ? null : parkingLines(z), !on || ending ? lines(K.busLines(z, sh.entry.shift.hours)) : null,
      recApp.map(v => fold(`st:${v.id}`, `${v.title}: ${v.items.length} steps`, h('ol', { class: 'kit-ol' }, v.items.map(i => h('li', {}, i.t, i.who ? h('span', { class: 'tiny dim' }, ` · ${i.who}`) : null))), v.note ? h('div', { class: 'small muted' }, v.note) : null, source(v)))));
  }
  if (soon) out.push(h('div', { class: 'kit-seg', role: 'group', 'aria-label': 'Who is on call' }, [['now', 'Right now'], ['shift', `${day(sh.key)} at ${fmtTime(sh.entry.window.start)}`]].map(([k, l]) => h('button', { class: ui.at === k ? 'active' : '', 'aria-pressed': String(ui.at === k), onClick: () => { ui.at = k; render(); } }, l))));
  const by = (g) => K.all(s, 'contact').filter(c => inGroup(c, g)), rows = (l) => l.map(c => row(c, { id: c.id, role: c.role, sub: c.note, edit: () => contactSheet(c.id) }));
  if (by('line').length) out.push(h('div', { class: 'card' }, ...rows(by('line')), by('line2').length ? fold('line2', 'If the doctor on this line runs into difficulties', ...rows(by('line2'))) : null));
  // whose lists these are (2.24): the overtime on-call lists are for overtime shifts. At a park clinic FSED on call covers, so they
  // fold away under a line that says so; on a rota shift with no overtime running they stay, under a line that says what they are.
  const cards = K.all(s, 'oncall').map(l => listCard(s, l, at, sh)), rota = on ? null : rotaNow(s, now), park = sh && (on || soon) && K.fsedCovers(sh.entry.shift, z);
  if (park) out.push(fsedCard(s, at, 'Six Flags and Aqua Arabia are covered by FSED on call, not by the overtime on-call lists.'), cards.length ? fold('otlists', 'Overtime on-call lists: not for this site', ...cards) : null);
  else {
    if (rota && K.fsedCovers(rota.shift)) out.push(fsedCard(s, now, 'You are on a rota shift at a park clinic now. FSED on call covers it; the lists below are for overtime shifts only.'));
    else if (rota && cards.length) out.push(h('div', { class: 'card kit-note small' }, h('b', {}, 'You are on a rota shift now, not overtime. '), 'The on-call lists below are for overtime shifts only. Who covers your rota shift is on Today, under On call.'));
    out.push(...cards);
  }
  if (by('lead').length) out.push(h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Trouble at the clinic'), h('button', { class: 'btn sm', onClick: () => setTab('incident') }, 'Incident guide')), ...rows(by('lead')), z?.security ? row(z.security, { role: 'Security here' }) : null));
  const own = K.all(s, 'contact').filter(c => !['line', 'line2', 'lead'].some(g => inGroup(c, g)));
  out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'Your own numbers'), ...rows(own), h('button', { class: 'btn', onClick: () => contactSheet('') }, '＋ Add a number')));
  return out;
}
function listCard(s, l, at, sh) {
  const o = K.onCall(l, at), card = h('div', { class: 'card' }, h('div', { class: 'title' }, `${l.short} on call`));
  const lastDay = l.rows.length ? day(l.rows[l.rows.length - 1].to) : '';
  if (o.state !== 'on') card.append(h('div', { class: 'kit-none' }, h('b', {}, o.state === 'ended' ? `This list ended on ${lastDay}.` : o.state === 'notyet' ? `This list starts on ${day(l.rows[0].from)}.` : 'This list has no names for today.'), h('div', { class: 'small' }, 'Ask for the new one in the group, then add it here.')));
  for (const f of o.first) card.append(row(f.who, { role: f.slot.label, sub: f.until ? `until ${fmtTime(f.until)}` : 'all day', strong: true }) || '');
  if (o.first.length > 1) card.append(h('div', { class: 'tiny dim' }, 'Both are on call in this hour: the shifts overlap.'));
  if (o.previous.length) card.append(h('div', { class: 'kit-none small' }, 'The week changes today, and the list does not say at what hour. If there is no answer, try last week’s:'), ...o.previous.map(p => row(p.who, { role: `${p.slot.label}, last week` })));
  const next = sh ? K.later(l, at, sh.entry.window.end > at ? sh.entry.window.end : addDays(at, 1)).slice(0, 3) : K.later(l, at, addDays(at, 1)).slice(0, 2);
  if (next.length) card.append(h('div', { class: 'small kit-line' }, 'Later: ', next.map(n => `${n.who.n} from ${fmtTime(n.from)}`).join(', ')));
  if (o.backup.length) card.append(fold(`b:${l.id}`, `No answer? ${o.backup.map(b => b.slot.label.replace(/ on.?call.*/i, '')).join(', ')} on call`, ...o.backup.map(b => row(b.who, { role: b.slot.label }))));
  const gap = K.gaps(s, new Date()).find(g => g.list.id === l.id);
  if (gap) card.append(h('div', { class: 'row kit-gap' }, h('div', { class: 'grow small' }, `Your shift on ${day(gap.key)} is not on this list${lastDay && o.state === 'on' ? `, which ends ${lastDay}` : ''}.`), h('button', { class: 'btn sm', onClick: () => listSheet(l.id) }, 'Add the new list')));
  if (l.prelim) card.append(h('div', { class: 'tiny dim' }, 'Marked preliminary in the file you were sent.'));
  if (l.note) card.append(h('div', { class: 'tiny dim' }, l.note));
  card.append(source(l) || ''); return card;
}

// ── Transfer: answer a question or two, see only the steps that apply
function partTransfer(s) {
  const flows = K.all(s, 'flow'); if (!flows.length) return h('div', { class: 'card muted' }, 'No transfer guide in this kit.');
  return flows.map(f => {
    const w = K.walk(f, ui.ans); let n = 0;
    const step = (x) => { const c = x.call && K.get(s, x.call), fl = x.file && K.get(s, x.file), d = x.dial && K.dial(x.dial);
      return h('li', { class: x.warn ? 'late' : '' }, h('div', { class: 'row' }, x.plain ? null : h('span', { class: 'kit-n' }, String(++n)), h('div', { class: 'grow' }, x.t), c ? callBtn(c, { id: c.id, label: 'Call' }) : null, d ? callBtn({ n: x.dial, t: x.dial }, { label: d.show }) : null), fl ? h('button', { class: 'btn sm kit-form', onClick: () => openFile(x.file) }, icon('file'), fl.title) : null); };
    return h('div', {}, h('div', { class: 'card kit-asks' }, w.asks.map(a => h('div', { class: 'kit-ask' }, h('div', { class: 'small' }, a.q), h('div', { class: 'kit-seg', role: 'group', 'aria-label': a.q }, a.opts.map(([v, l]) => h('button', { class: a.value === v ? 'active' : '', 'aria-pressed': String(a.value === v), onClick: () => { ui.ans = { ...ui.ans, [a.id]: v }; render(); } }, l)))))),
      ...w.blocks.map(b => h('div', { class: 'card' }, b.title ? h('div', { class: 'title' }, b.title) : null, h('ol', { class: 'kit-steps' }, b.steps.map(x => step({ ...x, plain: b.plain }))))),
      w.asks.some(a => !a.value) ? h('div', { class: 'small muted kit-hint' }, `Pick an answer above to see the ${n ? 'rest' : 'steps'}.`) : null, f.note ? h('div', { class: 'small muted kit-hint' }, f.note) : null, source(f));
  });
}

// ── Incident: how bad is it, then what to do and who to tell
function partIncident(s, now, sh, z) {
  const g = K.all(s, 'levels')[0]; if (!g) return h('div', { class: 'card muted' }, 'No incident guide in this kit.');
  const l = g.levels.find(x => x.n === ui.level), out = [];
  if (g.first.length) out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'First'), h('ul', { class: 'kit-ul' }, g.first.map(t => h('li', {}, t)))));
  out.push(h('div', { class: 'kit-levels' }, g.levels.map((x, i) => h('button', { class: `kit-lv lv${Math.min(4, i + 1)} ${l === x ? 'active' : ''}`, 'aria-pressed': String(l === x), onClick: () => { ui.level = l === x ? '' : x.n; render(); } }, h('b', {}, `${x.n} ${x.name}`), h('span', {}, x.looks)))));
  if (l) {
    const contact = (w) => { const c = w.ref && K.get(s, w.ref); return c ? row(c, { id: c.id, role: w.when, strong: w.now, text: `${c.name}, this is an update from ${sh ? placeOf(sh.entry) : 'the field clinic'} at ${fmtTime(now)}. Level ${l.n} (${l.name}): ` })
      : w.label && z?.security ? row(z.security, { role: `${w.label} · ${w.when}`, strong: w.now }) : h('div', { class: `kit-row ${w.now ? 'strong' : ''}` }, h('div', { class: 'grow' }, h('div', { class: 'kit-role' }, w.when), h('div', { class: 'kit-name' }, w.label)), z ? h('button', { class: 'btn sm', onClick: () => securitySheet(z.id) }, 'Add number') : null); };
    out.push(h('div', { class: `card kit-lvcard lv${Math.min(4, g.levels.indexOf(l) + 1)}` }, h('div', { class: 'title' }, `Level ${l.n} · ${l.name}`), h('ul', { class: 'kit-ul' }, l.act.map(t => h('li', {}, t))), ...l.who.map(contact)));
  }
  if (g.wait) {
    const to = K.get(s, g.wait.to), c = ui.called && ui.called.id === g.wait.from ? ui.called : null, due = c && c.at + g.wait.min * 60000;
    out.push(h('div', { class: `card ${c && Date.now() >= due ? 'warn' : ''}` }, h('div', { class: 'small' }, c ? `You called ${K.get(s, c.id)?.name || ''} at ${fmtTime(new Date(c.at))}. No answer by ${fmtTime(new Date(due))}? Call ${to?.name || 'the manager'}.` : g.wait.text), c && to ? row(to, { id: to.id, role: to.role, strong: Date.now() >= due }) : null));
  }
  if (g.rules.length) out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'Always'), h('ul', { class: 'kit-ul' }, g.rules.map(t => h('li', {}, t)))));
  out.push(source(g)); return out;
}

// ── Zone: the way there, parking, sign-in; every other zone one tap away
function partZone(s, now, sh, z) {
  const zones = K.all(s, 'zone'), out = [];
  if (z) out.push(h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, z.name), z.ar ? h('div', { class: 'small muted', dir: 'auto' }, z.ar) : null), h('button', { class: 'btn sm', onClick: () => zoneSheet(z.id) }, 'Edit')),
    z.pins.length ? h('div', { class: 'row wrap kit-pins' }, ...pinBtns(z)) : h('div', { class: 'small muted' }, 'No map pin for this zone yet.'), z.pins.filter(p => p.note).map(p => h('div', { class: 'tiny dim' }, `${z.pins.length > 1 ? `${p.label}: ` : ''}${p.note}`)),
    clockLine(z), parkingLines(z), lines(K.busLines(z, sh && K.zoneOf(s, sh.entry.code)?.id === z.id ? sh.entry.shift.hours : null)), z.recApp ? h('div', { class: 'small kit-line' }, `In ${K.all(s, 'steps')[0]?.short || 'the records app'}’s zone list: ${z.recApp}`) : null, z.notes.map(t => h('div', { class: 'small kit-line' }, t)),
    z.security ? row(z.security, { role: 'Security here', edit: () => securitySheet(z.id) }) : h('button', { class: 'btn sm', onClick: () => securitySheet(z.id) }, '＋ Security number'), source(z)));
  out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'All zones'), h('div', { class: 'kit-zones' }, zones.map(x => h('button', { class: x.id === z?.id ? 'active' : '', onClick: () => { ui.zone = x.id; render(); window.scrollTo(0, 0); } }, h('b', {}, x.name), h('span', { class: 'tiny' }, x.pins.length ? `${x.pins.length} pin${x.pins.length > 1 ? 's' : ''}` : 'no pin yet')))),
    h('p', { class: 'small muted' }, 'New pins in the group? Copy the whole message there and paste it here. Each link goes to its zone.'), h('div', { class: 'row wrap' }, h('button', { class: 'btn', onClick: () => pinsSheet('') }, 'Paste map links'), h('button', { class: 'btn ghost', onClick: () => zoneSheet('') }, '＋ Zone'))));
  return out;
}

// ── Files, and everything that keeps the kit current
function partFiles(s) {
  const files = K.all(s, 'file'), size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n ? `${Math.max(1, Math.round(n / 1024))} KB` : ''), missing = files.filter(f => !held(f));
  const out = [h('div', { class: 'card' }, h('div', { class: 'title' }, 'Forms and guides'), files.map(f => h('div', { class: 'kit-row' }, h('button', { class: 'grow kit-who', onClick: () => openFile(f.id) }, h('div', { class: 'kit-name' }, f.title), h('div', { class: 'tiny dim' }, [held(f) ? 'opens offline' : ui.failed.get(f.id) || 'not on this device yet', size(f.size), f.note].filter(Boolean).join(' · '))), h('button', { class: 'btn sm', onClick: () => openFile(f.id) }, 'Open'))),
    ui.busy ? h('div', { class: 'small', role: 'status' }, ui.busy) : missing.length ? h('div', { class: 'row kit-gap' }, h('div', { class: 'grow small' }, `${missing.length} file${missing.length > 1 ? 's are' : ' is'} not on this device yet.`), h('button', { class: 'btn sm', onClick: () => ensureFiles(true) }, 'Get them')) : null,
    h('button', { class: 'btn', onClick: addFile }, '＋ Add a file'))];
  out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'On-call lists'), K.all(s, 'oncall').map(l => h('div', { class: 'kit-row' }, h('div', { class: 'grow' }, h('div', { class: 'kit-name' }, l.title), h('div', { class: 'tiny dim' }, l.rows.length ? `${day(l.rows[0].from)} to ${day(l.rows[l.rows.length - 1].to)}` : 'no weeks yet')), h('button', { class: 'btn sm', onClick: () => listSheet(l.id) }, 'Add weeks'))),
    h('p', { class: 'small muted' }, 'A new list came on WhatsApp? Open it, tap Share and pick Opus. Lists with real text are read for you; for a picture, Opus shows it and you type the names.')));
  const people = () => K.all(S(), 'contact').map(c => ({ name: c.name, phone: c.phone, role: c.role }));
  out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'The kit itself'), h('div', { class: 'row wrap' }, h('button', { class: 'btn', onClick: () => giveFile(new File([K.vcards(people())], 'shift-kit-contacts.vcf', { type: 'text/vcard' })) }, 'Save numbers to my contacts'), h('button', { class: 'btn', onClick: importSheet }, 'Add a kit file'), h('button', { class: 'btn ghost danger', onClick: removeKit }, 'Remove the kit')),
    h('p', { class: 'tiny dim' }, 'The kit lives on your devices and in your own Google Drive, never in the app’s code. Keep patient details and passwords out of it.')));
  return out;
}

// ───────── files on this device
const revOf = (f) => f.rev || f.driveId || 'own';
const held = (f) => KF.have.has(f.id) && (!f.driveId || KF.have.get(f.id) === revOf(f) || KF.have.get(f.id) === 'own');
let ensuring = null;
/** Fetch the kit's files this device does not hold yet from your Drive, and send up the ones you added here. */
export function ensureFiles(loud = false) { return (ensuring ||= ensureOnce(loud).catch(e => console.warn('kit files', e)).finally(() => { ensuring = null; })); }
async function ensureOnce(loud) {
  await KF.load(); const files = K.all(S(), 'file'), want = files.filter(f => f.driveId && !held(f)), send = files.filter(f => !f.driveId && KF.have.has(f.id));
  if (!want.length && !send.length) return;
  if (!G.isSignedIn() || navigator.onLine === false) { if (loud) toast(navigator.onLine === false ? 'You are offline. Opus gets the files when you are back.' : 'Sign in to Google in Settings first, then the files come from your Drive.', 'err'); return; }
  let ok = 0;
  for (const [i, f] of want.entries()) {
    ui.busy = `Getting file ${i + 1} of ${want.length}…`; paint();
    try { const buf = await G.downloadFile(f.driveId); if (!buf?.byteLength || (f.mime === 'application/pdf' && !KF.isPdf(buf)) || (f.size && buf.byteLength !== f.size)) throw new Error('came through damaged, tap Get them again'); await KF.put(f.id, buf, { rev: revOf(f), mime: f.mime, name: f.name }); ui.failed.delete(f.id); ok++; }
    catch (e) { ui.failed.set(f.id, `could not be fetched (${String(e.message).slice(0, 60)})`); }
  }
  for (const f of send) try { const x = await KF.get(f.id), r = await G.uploadKitFile(S().settings.driveFolder, f.name, new Blob([x.buf], { type: f.mime })); await KF.put(f.id, x.buf, { rev: r.id, mime: f.mime, name: f.name }); update(s => { const { id, ...rec } = K.get(s, f.id) || {}; return rec.type ? K.put(s, f.id, { ...rec, driveId: r.id, rev: '' }) : s; }); } catch (e) { console.warn('kit file upload', e.message); }
  ui.busy = ''; paint();
  if (want.length && (loud || ok)) toast(ok === want.length ? `${ok} file${ok > 1 ? 's' : ''} saved on this device: they open offline` : `${ok} of ${want.length} files saved. The rest are marked in Files.`, ok === want.length ? 'ok' : 'err');
}
const paint = () => { if (document.querySelector('#view-kit.active') && !document.querySelector('.sheet-bg')) render(); };
const save = (blob, name) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
/** Hand a file to the phone: its Share sheet where there is one (Contacts, WhatsApp, Print…), else a download. */
async function giveFile(file, { share = true } = {}) { if (share && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e?.name === 'AbortError') return; } } save(file, file.name); }

/** A file on screen, drawn by Opus itself: phones often have no PDF viewer that works offline. */
export async function openFile(id) {
  const f = K.get(S(), id); if (!f) return toast('That file is not in the kit any more', 'err');
  await KF.load(); let x = await KF.get(id).catch(() => null);
  if (!x) { await ensureFiles(true); x = await KF.get(id).catch(() => null); if (!x) return; }
  viewer(f.title, x.buf, { mime: f.mime, name: f.name });
}
function viewer(title, buf, { mime = 'application/pdf', name = 'file.pdf', below = null } = {}) {
  const pages = h('div', { class: 'kit-pages' }, h('div', { class: 'small muted' }, 'Opening…')), file = () => new File([buf], name, { type: mime });
  let zoom = 1, doc = null, run = 0;
  const bar = h('div', { class: 'row kit-vbar' }, h('h2', { class: 'grow ellipsis' }, title), h('button', { class: 'btn sm', 'aria-label': 'Smaller', onClick: () => draw(zoom / 1.4) }, '−'), h('button', { class: 'btn sm', 'aria-label': 'Bigger', onClick: () => draw(zoom * 1.4) }, '＋'));
  const { box, close } = sheet([bar, pages, below, h('div', { class: 'row kit-vfoot' }, h('button', { class: 'btn grow', onClick: () => giveFile(file()) }, navigator.canShare ? 'Share or print' : 'Save'), navigator.canShare ? h('button', { class: 'btn', onClick: () => giveFile(file(), { share: false }) }, 'Save') : null)]);
  box.classList.add('kit-viewer');
  async function draw(z) {
    zoom = Math.max(1, Math.min(5, z)); const mine = ++run, w = Math.max(240, pages.clientWidth || 340);
    if (/^image\//.test(mime)) { pages.replaceChildren(h('img', { src: URL.createObjectURL(file()), alt: title, style: { width: `${w * zoom}px` } })); return; }
    try {
      doc ||= await pdfDoc(buf); if (mine !== run) return; const done = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i), v1 = page.getViewport({ scale: 1 }), dpr = Math.min(2.5, window.devicePixelRatio || 1), vp = page.getViewport({ scale: Math.min(4096 / v1.width, (w * zoom * dpr) / v1.width) });
        const c = h('canvas', { width: Math.floor(vp.width), height: Math.floor(vp.height), role: 'img', 'aria-label': `Page ${i} of ${doc.numPages}`, style: { width: `${w * zoom}px` } });
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; if (mine !== run || !box.isConnected) return; done.push(c); if (i === 1) pages.replaceChildren(c); else pages.append(c);
      }
    } catch (e) { console.warn(e); pages.replaceChildren(h('div', { class: 'small late' }, 'Opus could not draw this file. Use Share or Save below to open it in another app.')); }
  }
  requestAnimationFrame(() => draw(1)); return { close, box };
}
function addFile() {
  const inp = h('input', { type: 'file', accept: '.pdf,application/pdf,image/*', style: { display: 'none' }, onChange: async (e) => { const f = e.target.files[0]; inp.remove(); if (f) keepFile(await f.arrayBuffer(), f.name, f.type); } }); document.body.append(inp); inp.click();
}
async function keepFile(buf, name, mime = 'application/pdf', { title = '' } = {}) {
  if (buf.byteLength > 20 * 1048576) return toast('That file is over 20 MB', 'err'); mime ||= KF.isPdf(buf) ? 'application/pdf' : 'application/octet-stream';
  const id = `file:own-${uid().slice(0, 10)}`, t = title || name.replace(/\.[a-z0-9]{2,5}$/i, '');
  try { await KF.put(id, buf, { rev: 'own', mime, name }); } catch (e) { toast(e.message, 'err'); return ''; }
  update(s => K.put(s, id, { type: 'file', title: t, name, mime, size: buf.byteLength, order: 50 })); toast(`${t} is in your kit`, 'ok'); ensureFiles(); return id;
}

// ───────── taking a pack in
/** The kit waiting in the Claude inbox (not taken, not dismissed), as { pack, what } or null. */
export function offer(raw) { const p = K.pendingPack(S(), raw); return p ? { pack: p, what: K.describe(p.records), again: !K.isEmpty(S()) } : null; }
export function dismiss(pack) { update(s => ({ ...s, inboxLog: { ...(s.inboxLog || {}), [K.packRef(pack)]: { status: 'dismissed', at: Date.now(), type: 'kit' } } })); }
export async function take(pack) {
  const before = S(), r = K.applyPack(before, pack), ids = Object.keys(pack.records);
  for (const [id, b64] of Object.entries(pack.files)) try { const rec = pack.records[id]; await KF.put(id, KF.fromB64(b64), { rev: rec.driveId ? revOf(rec) : 'own', mime: rec.mime, name: rec.name }); } catch (e) { ui.failed.set(id, 'could not be saved'); }
  update(() => r.state);
  toast(r.added || r.updated ? `Shift kit ${r.added ? 'added' : 'updated'}${r.kept.length ? `. ${r.kept.length} thing${r.kept.length > 1 ? 's' : ''} you changed yourself stayed as they were` : ''}` : 'You already have all of this', 'ok', { action: { label: 'Undo', run: () => update(s => { let x = s; for (const id of ids) if (before.kit?.[id] !== r.state.kit?.[id]) x = revert(x, 'kit', 'kit', id, before.kit?.[id]); const log = { ...(x.inboxLog || {}) }; delete log[K.packRef(pack)]; return { ...x, inboxLog: log }; }) } });
  ui.zone = ''; openPart('now'); ensureFiles();
}
function importSheet() {
  const err = h('div', { class: 'tiny field-err', 'aria-live': 'polite' }), text = h('textarea', { rows: 5, placeholder: 'or paste the kit’s text here', 'aria-label': 'Kit text', 'data-nodirty': '1' });
  const use = (t) => { const p = K.readPack(t); if (p.error) { err.textContent = p.error; return; } close(); take(p); };
  const inp = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onChange: async (e) => { const f = e.target.files[0]; if (f) use(await f.text()); } });
  const { close } = sheet([h('h2', {}, 'Add a kit file'), h('p', { class: 'small muted' }, 'A shift-kit.json file. What you changed yourself in Opus stays.'), inp, h('button', { class: 'btn block', onClick: () => inp.click() }, 'Pick the file'), h('div', { class: 'field' }, text), err, h('div', { class: 'row sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => use(text.value) }, 'Add to Opus'))]);
}
function removeKit() {
  const before = S();
  const { close } = sheet([h('h2', {}, 'Remove the shift kit?'), h('p', { class: 'small' }, `This takes ${K.describe(before.kit)} out of Opus on all your devices. Your shifts stay.`), h('div', { class: 'row sh-foot' }, h('button', { class: 'btn danger grow', onClick: () => { close(); update(s => Object.keys(s.kit || {}).reduce((x, id) => K.put(x, id, null), s)); go('today');
    toast('Shift kit removed', 'ok', { ms: 9000, action: { label: 'Undo', run: () => update(s => Object.keys(before.kit).reduce((x, id) => revert(x, 'kit', 'kit', id, before.kit[id]), s)) } }); } }, 'Remove'), h('button', { class: 'btn ghost', onClick: () => close() }, 'Keep it'))]);
}

// ───────── small editors
const input = (label, value, attrs = {}) => { const el = h('input', { value: value || '', maxlength: 300, 'aria-label': label, ...attrs }); return { el, field: h('div', { class: 'field' }, h('label', {}, label), el) }; };
function contactSheet(id) {
  const c = id ? K.get(S(), id) : null, name = input('Name', c?.name), phone = input('Number', c ? K.dial(c.phone)?.show : '', { type: 'tel', inputmode: 'tel' }), role = input('What for', c?.role), err = h('div', { class: 'tiny field-err', 'aria-live': 'polite' });
  const { close } = sheet([h('h2', {}, c ? c.name : 'Add a number'), name.field, phone.field, role.field, err, h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => {
    if (!name.el.value.trim() || !K.dial(phone.el.value)) { err.textContent = name.el.value.trim() ? 'This number can’t be dialled.' : 'Give it a name.'; return; }
    const { id: _i, ...old } = c || {}; update(s => K.put(s, id || `contact:own-${uid().slice(0, 10)}`, { group: 'own', order: 50, ...old, type: 'contact', name: name.el.value, phone: phone.el.value, role: role.el.value })); close(); toast('Saved', 'ok'); } }, 'Save'),
    c ? h('button', { class: 'btn', onClick: () => giveFile(new File([K.vcards([c])], `${c.name.replace(/[^\p{L}\p{N} .-]/gu, '')}.vcf`, { type: 'text/vcard' })) }, 'To my contacts') : null,
    c ? h('button', { class: 'btn ghost danger', onClick: () => { const prev = S().kit[id]; update(s => K.put(s, id, null)); close(); toast('Removed', 'ok', { action: { label: 'Undo', run: () => update(s => revert(s, 'kit', 'kit', id, prev)) } }); } }, 'Remove') : null)]);
}
function securitySheet(zid) {
  const z = K.get(S(), zid); if (!z) return; const name = input('Who answers', z.security?.n || 'Security'), phone = input('Number', z.security ? K.dial(z.security.t)?.show : '', { type: 'tel', inputmode: 'tel' });
  const { close } = sheet([h('h2', {}, `Security at ${z.name}`), h('p', { class: 'small muted' }, 'The guides you were sent give no security number. Ask at the start of a shift and keep it here.'), name.field, phone.field, h('div', { class: 'row sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { if (phone.el.value.trim() && !K.dial(phone.el.value)) return toast('This number can’t be dialled', 'err'); const { id: _i, ...r } = z; update(s => K.put(s, zid, { ...r, security: phone.el.value.trim() ? { n: name.el.value.trim() || 'Security', t: phone.el.value } : null })); close(); toast('Saved', 'ok'); } }, 'Save'))]);
}
function zoneSheet(zid) {
  const z = zid ? K.get(S(), zid) : { name: '', ar: '', codes: [], pins: [], parking: [], clock: { state: 'unknown', text: '' }, notes: [], match: [] }; if (!z) return;
  const name = input('Name', z.name), codes = input('Overtime codes (like QD, BL-M)', z.codes.join(', ')), park = input('Parking', z.parking[0]?.text), ctext = input('How to sign in', z.clock.text), err = h('div', { class: 'tiny field-err', 'aria-live': 'polite' });
  const clock = h('select', { 'aria-label': 'Overtime sign-in' }, [['unknown', 'Not known'], ['yes', 'Yes, sign in here'], ['no', 'None here']].map(([v, l]) => h('option', { value: v, selected: z.clock.state === v ? '' : null }, l)));
  const pins = [...z.pins, { label: '', url: '' }].map(p => ({ p, label: input('Pin name', p.label), url: input('Map link', p.url, { type: 'url', inputmode: 'url', maxlength: 500 }) }));
  const { close } = sheet([h('h2', {}, z.name || 'New zone'), name.field, codes.field, ...pins.map(x => h('div', { class: 'kit-pinrow' }, x.label.field, x.url.field)), h('div', { class: 'field' }, h('label', {}, 'Overtime sign-in'), clock), ctext.field, park.field, err,
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => {
      if (!name.el.value.trim()) { err.textContent = 'Give the zone a name.'; return; } const bad = pins.find(x => x.url.el.value.trim() && !/^https:\/\//i.test(x.url.el.value.trim())); if (bad) { err.textContent = 'A map link starts with https://'; return; }
      const { id: _i, ...r } = z; update(s => K.put(s, zid || `zone:own-${uid().slice(0, 10)}`, { order: 90, ...r, type: 'zone', name: name.el.value, codes: codes.el.value.split(/[\s,;]+/).filter(Boolean), pins: pins.map(x => ({ label: x.label.el.value.trim() || name.el.value, url: x.url.el.value.trim(), note: x.url.el.value.trim() === x.p.url ? x.p.note : '' })).filter(p => p.url), clock: { state: clock.value, text: ctext.el.value }, parking: park.el.value.trim() ? [{ ...(z.parking[0] || {}), text: park.el.value }, ...z.parking.slice(1)] : z.parking.slice(1) }));
      close(); toast('Zone saved', 'ok'); } }, 'Save'), zid ? h('button', { class: 'btn ghost danger', onClick: () => { const prev = S().kit[zid]; ui.zone = ''; update(s => K.put(s, zid, null)); close(); toast(`${z.name} removed`, 'ok', { action: { label: 'Undo', run: () => update(s => revert(s, 'kit', 'kit', zid, prev)) } }); } }, 'Remove') : null)]);
}
/** Paste (or share) the group's message of zone names and map links. */
export function pinsSheet(text) {
  const box = h('textarea', { rows: 7, placeholder: 'Paste the message with the map links', 'aria-label': 'Message with map links', dir: 'auto', 'data-nodirty': '1' }, text || ''), out = h('div', { class: 'small', 'aria-live': 'polite' });
  const show = () => { const p = K.readPins(box.value); out.replaceChildren(box.value.trim() ? h('div', {}, p.length ? `${p.length} link${p.length > 1 ? 's' : ''}: ${p.map(x => x.name).join(', ')}` : 'No map links found in this text.') : ''); return p; };
  box.addEventListener('input', show);
  const { close } = sheet([h('h2', {}, 'Map links from the group'), h('p', { class: 'small muted' }, 'In WhatsApp, open the whole message with Read more, hold it, tap Copy, and paste it here.'), h('div', { class: 'field' }, box), out, h('div', { class: 'row sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { const p = show(); if (!p.length) return; const before = S().kit || {}, r = K.placePins(S(), p); update(() => r.state); close(); ui.tab = 'zone'; go('kit');
    toast([r.placed.length ? `Pins saved for ${r.placed.join(', ')}` : '', r.fresh.length ? `new: ${r.fresh.join(', ')}` : ''].filter(Boolean).join('; '), 'ok', { ms: 7000, action: { label: 'Undo', run: () => update(s => Object.keys({ ...before, ...r.state.kit }).filter(id => before[id] !== r.state.kit[id]).reduce((x, id) => revert(x, 'kit', 'kit', id, before[id]), s)) } }); } }, 'Save the pins'))]);
  show();
}
/** Weeks for an on-call list, typed by hand; the names already known fill their number in. `file`: the PDF or picture to copy from. */
export function listSheet(lid, { buf = null, name = '', mime = '' } = {}) {
  const l = K.get(S(), lid); if (!l) return; const last = l.rows[l.rows.length - 1], from0 = last ? keyOf(addDays(fromKey(last.to), 1)) : keyOf(new Date()), book = K.known(S()), dl = 'kn-' + uid().slice(0, 6);
  const from = input('From', from0, { type: 'date' }), to = input('To', keyOf(addDays(fromKey(from0), 6)), { type: 'date' }), err = h('div', { class: 'tiny field-err', 'aria-live': 'polite' });
  from.el.addEventListener('change', () => { if (from.el.value) to.el.value = keyOf(addDays(fromKey(from.el.value), 6)); });
  // the third and fourth on call are often the same people every week: start from last week's where two weeks agree
  const prev = l.rows[l.rows.length - 2], rows = l.slots.map(sl => { const same = last?.p[sl.id] && prev?.p[sl.id]?.t === last.p[sl.id].t ? last.p[sl.id] : null, n = input('Name', same?.n, { class: 'inp', list: dl, placeholder: 'Dr. …' }), t = input('Number', same ? K.dial(same.t)?.show : '', { class: 'inp', type: 'tel', inputmode: 'tel', placeholder: '05…' });
    n.el.addEventListener('input', () => { const k = book.get(n.el.value.trim()); if (k) t.el.value = K.dial(k)?.show || k; }); return { sl, n, t, el: h('div', { class: 'kit-slot' }, h('div', { class: 'small' }, h('b', {}, sl.label), sl.start ? ` ${sl.start}–${sl.end}` : ''), h('div', { class: 'row' }, n.el, t.el)) }; });
  const keep = (again) => {
    const p = {}; for (const r of rows) { const n = r.n.el.value.trim(), t = r.t.el.value.trim(); if (!n && !t) continue; if (!n || !K.dial(t)) { err.textContent = `${r.sl.label}: ${n ? 'this number can’t be dialled' : 'the name is missing'}.`; return; } p[r.sl.id] = { n, t }; }
    if (!Object.keys(p).length || !from.el.value || !to.el.value || to.el.value < from.el.value) { err.textContent = 'Fill in the dates and at least one name.'; return; }
    update(s => { const { id, ...cur } = K.withRows(K.get(s, lid), [{ from: from.el.value, to: to.el.value, p }]); return K.put(s, lid, { ...cur, prelim: false, src: /typed in/.test(cur.src) ? cur.src : `${cur.src || 'no file'}, and weeks you typed in` }); }); close(); toast(`${l.short}: ${day(from.el.value)} to ${day(to.el.value)} saved`, 'ok'); if (again) listSheet(lid, { buf, name, mime });
  };
  const { close } = sheet([h('h2', {}, `${l.short}: add a week`), h('p', { class: 'small muted' }, 'A list with real text can be read for you: share its PDF to Opus, or pick it here.'),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn sm', onClick: () => pickPdf((b, n) => { close(); takePdf(b, n, { want: lid }); }) }, 'Read a PDF'), buf ? h('button', { class: 'btn sm', onClick: () => viewer(name || 'The list', buf, { mime: mime || 'application/pdf', name }) }, 'Look at the list') : null),
    h('datalist', { id: dl }, [...book.keys()].map(n => h('option', { value: n }))), h('div', { class: 'row kit-dates' }, from.field, to.field), ...rows.map(r => r.el), err,
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => keep(false) }, 'Save'), h('button', { class: 'btn grow', onClick: () => keep(true) }, 'Save and add the next week'))]);
}
function pickPdf(cb) { const inp = h('input', { type: 'file', accept: '.pdf,application/pdf', style: { display: 'none' }, onChange: async (e) => { const f = e.target.files[0]; inp.remove(); if (f) cb(await f.arrayBuffer(), f.name); } }); document.body.append(inp); inp.click(); }

/** A PDF shared or picked: an on-call list is read and shown before it is saved; a picture of one opens the form beside it.
 *  → true when it was handled here, false when it is something else (a rota). */
export async function takePdf(buf, name, { want = '' } = {}) {
  if (K.isEmpty(S())) return false;
  let pages; try { pages = await pdfItems(buf.slice(0)); } catch { if (want) toast('This PDF could not be read', 'err'); return false; }
  const text = pages.flat().map(i => i.s).join(' ');
  if (!text.trim()) { pictureSheet(buf, name, want); return true; }
  const rows = K.readOncall(pages, new Date()), cols = rows[0]?.people.length || 0, l = rows.length ? (want && K.get(S(), want)?.slots.length === cols ? K.get(S(), want) : K.listFor(S(), text, cols)) : null;
  if (!l) { if (want) { toast('Opus could not read the weeks in this PDF, so type them in beside it.', 'err', { ms: 6000 }); listSheet(want, { buf, name }); return true; } return false; }
  const good = rows.filter(r => r.people.length === l.slots.length);
  const { close } = sheet([h('h2', {}, `${l.title}`), h('p', { class: 'small muted' }, `${good.length} week${good.length > 1 ? 's' : ''} read from ${name}. Check a line against the file before you save.`),
    ...good.map(r => h('div', { class: 'kit-read' }, h('b', {}, `${day(r.from)} to ${day(r.to)}`), r.people.map((p, i) => h('div', { class: 'small' }, `${l.slots[i].label}: ${p.n} · ${K.dial(p.t)?.show}`)))),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: async () => { close(); const prev = S().kit[l.id], fid = await keepFile(buf, name); update(s => { const { id, ...cur } = K.withRows(K.get(s, l.id), good); return K.put(s, l.id, { ...cur, prelim: /prelim/i.test(name), src: name, srcDate: keyOf(new Date()), ...(fid ? { file: fid } : {}) }); }); toast(`${l.short}: ${good.length} week${good.length > 1 ? 's' : ''} saved`, 'ok', { action: { label: 'Undo', run: () => update(s => revert(s, 'kit', 'kit', l.id, prev)) } }); openPart('now'); } }, 'Save this list'), h('button', { class: 'btn', onClick: () => viewer(name, buf, { name }) }, 'Look at the file'), h('button', { class: 'btn ghost', onClick: () => close() }, 'Cancel'))]);
  return true;
}
function pictureSheet(buf, name, want) {
  const lists = K.all(S(), 'oncall');
  const { close } = sheet([h('h2', {}, 'This PDF is a picture'), h('p', { class: 'small' }, `Opus can’t read names out of ${name}. If it is an on-call list, type the weeks in with the picture one tap away.`),
    ...(want ? lists.filter(l => l.id === want) : lists).map(l => h('button', { class: 'btn block kit-gapb', onClick: () => { close(); listSheet(l.id, { buf, name }); } }, `It is the ${l.short} on-call list`)), h('button', { class: 'btn block kit-gapb', onClick: () => { close(); keepFile(buf, name).then(() => openPart('files')); } }, 'Keep it with my files'), h('button', { class: 'btn ghost block', onClick: () => close() }, 'Cancel')]);
}
/** A PDF that is no rota: offer to keep it in the kit instead of only refusing it. */
export function offerKeep(buf, name, why) {
  if (K.isEmpty(S())) return false;
  const { close } = sheet([h('h2', {}, 'Not a schedule'), h('p', { class: 'small' }, `${name}: ${why}`), h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { close(); keepFile(buf, name).then(() => openPart('files')); } }, 'Keep it in the shift kit'), h('button', { class: 'btn ghost', onClick: () => close() }, 'Cancel'))]); return true;
}
/** For the search box: [{label, meta, run}] */
export function search(q) {
  const s = S(), hit = (...t) => t.some(x => String(x || '').toLowerCase().includes(q)), out = [];
  for (const c of K.all(s, 'contact')) if (hit(c.name, c.role)) out.push({ label: c.name, meta: [c.role, K.dial(c.phone)?.show].filter(Boolean).join(' · '), run: () => contactSheet(c.id) });
  for (const z of K.all(s, 'zone')) if (hit(z.name, z.ar, ...z.match)) out.push({ label: z.name, meta: 'zone · map and parking', run: () => openPart('zone', { zone: z.id }) });
  for (const f of K.all(s, 'file')) if (hit(f.title, f.name)) out.push({ label: f.title, meta: 'shift kit file', run: () => openFile(f.id) });
  if (!K.isEmpty(s)) for (const [w, tab] of [['shift kit', 'now'], ['on call', 'now'], ['transfer', 'transfer'], ['incident', 'incident'], ['security', 'incident'], ['parking', 'zone'], ['files', 'files']]) if (q.length > 2 && w.includes(q)) out.push({ label: `Shift kit: ${w}`, meta: 'open', run: () => openPart(tab) });
  return out.slice(0, 6);
}
