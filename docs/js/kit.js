// The shift kit (pure): what you need on an overtime (field medicine) shift, in one place. Who to call right now, your zone, the
// transfer and incident guides, how a visit is recorded, and the forms. This file is only the machinery: every name, number, pin and
// hospital step is DATA in state.kit (your own copy, on your devices and your Drive). The code is public, so none of it may ever
// be written here, in the tests or in a commit message.
//   state.kit[id] = { type, …, at }   types: contact · oncall · zone · flow · levels · steps · file
// It arrives as a "pack" (shift-kit.json in the Claude inbox folder, a file, or pasted text) that you add with one tap; a record you
// changed yourself carries `mine` and a later pack never overwrites it.
import { keyOf, fromKey, addDays, atMin, safeUrl, pad2 } from './util.js';
import * as FM from './field.js';

export const TYPES = ['contact', 'oncall', 'zone', 'flow', 'levels', 'steps', 'file'];
export const PACK_FORMAT = 'opus-shift-kit';
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, n = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/[ \t]+/g, ' ').trim().slice(0, n);
const arr = (v, n = 40) => (Array.isArray(v) ? v.slice(0, n) : []);
const strs = (v, n = 20, len = 300) => arr(v, n).map(x => str(x, len)).filter(Boolean);
const isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || '') && keyOf(fromKey(v)) === v;
const hhmm = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : '');
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
const https = (u) => { const x = safeUrl(u); return /^https:/.test(x) ? x : ''; };
export const okId = (id) => /^[a-z0-9][a-z0-9:_-]{0,59}$/.test(id || '');

/** A Saudi or international number as digits ("055 123 4567" → "0551234567"), or '' when it can't be dialled. Short codes (three to five digits) pass. */
export function phone(v) {
  const t = str(v, 30).replace(/[^\d+]/g, ''), d = t.replace(/\D/g, '');
  return d.length >= 3 && d.length <= 15 ? (t.startsWith('+') || t.startsWith('00') ? '+' + d.replace(/^00/, '') : d) : '';
}
/** Links for a number: { tel, wa ('' for a landline or a short code), show }. */
export function dial(v) {
  const p = phone(v); if (!p) return null;
  const d = p.replace(/^\+/, '');
  if (!p.startsWith('+') && d.length <= 5) return { tel: `tel:${d}`, wa: '', show: d };
  const intl = p.startsWith('+') || d.startsWith('966') ? d : d.startsWith('0') ? '966' + d.slice(1) : d.length === 9 ? '966' + d : d;
  const local = intl.startsWith('966') ? '0' + intl.slice(3) : '+' + intl;
  return { tel: `tel:+${intl}`, wa: /^9665\d{8}$/.test(intl) ? `https://wa.me/${intl}` : '', show: /^0\d{9}$/.test(local) ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : local };
}
const person = (p) => { const n = str(p?.n ?? p?.name, 60), t = phone(p?.t ?? p?.phone); return n && t ? { n, t } : null; };
const src = (r) => ({ src: str(r.src, 120), srcDate: isKey(r.srcDate) ? r.srcDate : '' });

// ───────── cleaning one record: never trust the shape
const CLEAN = {
  contact: (r) => { const p = person(r); return p && { name: p.n, phone: p.t, role: str(r.role, 80), note: str(r.note, 300), check: str(r.check, 200), group: str(r.group, 20), order: +r.order || 0, ...src(r) }; },
  oncall: (r) => {
    const slots = arr(r.slots, 10).map(s => { const start = hhmm(s?.start), end = hhmm(s?.end); return okId(s?.id) ? { id: s.id, label: str(s.label, 40), first: !!s.first, ...(start && end ? { start, end } : {}) } : null; }).filter(Boolean);
    const rows = arr(r.rows, 60).map(w => {
      if (!isKey(w?.from) || !isKey(w?.to) || w.to < w.from) return null;
      const p = {}; for (const s of slots) { const x = person(w.p?.[s.id]); if (x) p[s.id] = x; }
      return Object.keys(p).length ? { from: w.from, to: w.to, p } : null;
    }).filter(Boolean).sort((a, b) => a.from.localeCompare(b.from));
    return slots.length ? { title: str(r.title, 80) || 'On call', short: str(r.short, 20) || 'On call', match: strs(r.match, 6, 40), slots, rows, note: str(r.note, 300), prelim: !!r.prelim, file: okId(r.file) ? r.file : '', order: +r.order || 0, ...src(r) } : null;
  },
  zone: (r) => {
    const pins = arr(r.pins, 12).map(p => { const url = https(p?.url); return url ? { label: str(p.label, 60) || 'Map', url, note: str(p.note, 160) } : null; }).filter(Boolean);
    const win = (w) => { const a = hhmm(w?.[0]), b = hhmm(w?.[1]); return a && b ? [a, b] : null; }, out = win(r.bus?.out), back = win(r.bus?.back), sec = person(r.security);
    return { name: str(r.name, 60) || 'Zone', ar: str(r.ar, 60), codes: strs(r.codes, 12, 12).map(c => c.toUpperCase()), match: strs(r.match, 12, 40), pins, parking: arr(r.parking, 6).map(p => { const t = str(p?.text, 300); return t ? { text: t, url: https(p.url), link: str(p.link, 40) } : null; }).filter(Boolean),
      bus: out || back ? { out, back, from: str(r.bus.from, 80), to: str(r.bus.to, 80) } : null, clock: { state: ['yes', 'no'].includes(r.clock?.state) ? r.clock.state : 'unknown', text: str(r.clock?.text, 300) }, recApp: str(r.recApp, 60), security: sec, notes: strs(r.notes, 8), order: +r.order || 0, ...src(r) };
  },
  flow: (r) => {
    const when = (w) => (isObj(w) ? Object.fromEntries(Object.entries(w).slice(0, 6).map(([k, v]) => [str(k, 20), str(v, 20)])) : {});
    const asks = arr(r.asks, 8).map(a => { const opts = arr(a?.opts, 5).map(o => [str(o?.[0], 20), str(o?.[1], 40)]).filter(o => o[0] && o[1]); return okId(a?.id) && opts.length > 1 ? { id: a.id, q: str(a.q, 80), opts, def: opts.some(o => o[0] === a.def) ? a.def : '', when: when(a.when) } : null; }).filter(Boolean);
    const blocks = arr(r.blocks, 24).map(b => ({ when: when(b?.when), title: str(b?.title, 80), plain: !!b?.plain, steps: arr(b?.steps, 12).map(s => (str(s?.t, 300) ? { t: str(s.t, 300), call: okId(s.call) ? s.call : '', file: okId(s.file) ? s.file : '', dial: phone(s.dial), warn: !!s.warn } : null)).filter(Boolean) })).filter(b => b.steps.length);
    return blocks.length ? { title: str(r.title, 60) || 'Guide', asks, blocks, note: str(r.note, 400), file: okId(r.file) ? r.file : '', order: +r.order || 0, ...src(r) } : null;
  },
  levels: (r) => {
    const levels = arr(r.levels, 6).map(l => ({ n: str(l?.n, 4), name: str(l?.name, 30), looks: str(l?.looks, 240), act: strs(l?.act, 10), who: arr(l?.who, 6).map(w => ({ ref: okId(w?.ref) ? w.ref : '', label: str(w?.label, 60), when: str(w?.when, 100), now: !!w?.now })).filter(w => w.ref || w.label) })).filter(l => l.n && l.name);
    return levels.length ? { title: str(r.title, 60) || 'Incident', levels, first: strs(r.first, 8), rules: strs(r.rules, 12), wait: isObj(r.wait) && +r.wait.min > 0 ? { min: Math.min(60, +r.wait.min), from: okId(r.wait.from) ? r.wait.from : '', to: okId(r.wait.to) ? r.wait.to : '', text: str(r.wait.text, 240) } : null, file: okId(r.file) ? r.file : '', order: +r.order || 0, ...src(r) } : null;
  },
  steps: (r) => { const items = arr(r.items, 20).map(i => (str(i?.t, 200) ? { t: str(i.t, 200), who: str(i.who, 60) } : null)).filter(Boolean); return items.length ? { title: str(r.title, 60) || 'Steps', short: str(r.short, 20), url: https(r.url), items, note: str(r.note, 400), file: okId(r.file) ? r.file : '', order: +r.order || 0, ...src(r) } : null; },
  file: (r) => (str(r.name, 120) ? { title: str(r.title, 80) || str(r.name, 80), name: str(r.name, 120), mime: str(r.mime, 80) || 'application/pdf', size: Math.max(0, +r.size || 0), driveId: /^[\w-]{10,120}$/.test(r.driveId || '') ? r.driveId : '', rev: str(r.rev, 80), note: str(r.note, 200), group: str(r.group, 20), order: +r.order || 0, ...src(r) } : null),
};
/** A clean copy of one record, or null. Keeps `mine` (you changed it) and `at`. */
export function cleanRecord(r) {
  if (!isObj(r) || !CLEAN[r.type]) return null;
  const c = CLEAN[r.type](r); return c ? { type: r.type, ...c, ...(r.mine ? { mine: true } : {}), at: +r.at || 0 } : null;
}
/** Everything in the kit, cleaned: [{ id, …record }] of one type, in order. A damaged record is left out, never thrown on. */
export function all(state, type) {
  return Object.entries(state?.kit || {}).filter(([id, r]) => okId(id) && r?.type === type).map(([id, r]) => { const c = cleanRecord(r); return c && { id, ...c }; }).filter(Boolean)
    .sort((a, b) => a.order - b.order || String(a.title || a.name).localeCompare(String(b.title || b.name)));
}
export const get = (state, id) => { const r = state?.kit?.[id], c = r && cleanRecord(r); return c ? { id, ...c } : null; };
export const isEmpty = (state) => !Object.keys(state?.kit || {}).length;
/** state with a record set (null removes it, with a tombstone so other devices drop it too). A set record is yours: packs leave it alone. */
export function put(state, id, rec, { mine = true, now = Date.now() } = {}) {
  const kit = { ...(state.kit || {}) }, deleted = { ...(state.deleted || {}) };
  if (!rec) { if (kit[id]) { delete kit[id]; deleted[`kit:${id}`] = now; } return { ...state, kit, deleted }; }
  const { id: _i, ...r } = rec, c = okId(id) ? cleanRecord({ ...r, mine, at: now }) : null; if (!c) return state;
  if (!mine) delete c.mine;
  kit[id] = { ...c, at: now }; delete deleted[`kit:${id}`];
  return { ...state, kit, deleted };
}

// ───────── packs
/** Text or JSON → { id, title, made, records, files (inline contents by record id), issues } or { error }. */
export function readPack(input) {
  let j = input; if (typeof j === 'string') { try { j = JSON.parse(j); } catch { return { error: 'This is not a shift kit (it isn’t JSON).' }; } }
  if (!isObj(j) || j.format !== PACK_FORMAT || !isObj(j.records)) return { error: 'This is not a shift kit.' };
  const id = str(j.id, 40).toLowerCase(); if (!okId(id)) return { error: 'This shift kit has no id.' };
  const records = {}, files = {}, issues = [];
  for (const [rid, r] of Object.entries(j.records).slice(0, 200)) {
    const c = okId(rid) ? cleanRecord(r) : null; if (!c) { issues.push(rid); continue; }
    delete c.mine; records[rid] = c;
    if (c.type === 'file' && typeof r.data === 'string' && r.data.length < 20e6) files[rid] = r.data;
  }
  return Object.keys(records).length ? { id, title: str(j.title, 80) || 'Shift kit', made: str(j.made, 40), records, files, issues } : { error: 'This shift kit is empty.' };
}
export const packRef = (pack) => `kit:${pack.id}`;
/** A pack waiting in the inbox that you have not taken or dismissed yet, else null. */
export function pendingPack(state, raw) { if (!raw) return null; const p = readPack(raw); return p.error || state?.inboxLog?.[packRef(p)] ? null : p; }
const same = (a, b) => { const x = { ...a }, y = { ...b }; for (const o of [x, y]) { delete o.at; delete o.mine; } return JSON.stringify(x) === JSON.stringify(y); };
/** Take a pack in. What you changed yourself stays. → { state, added, updated, kept } */
export function applyPack(state, pack, now = Date.now()) {
  let s = state, added = 0, updated = 0; const kept = [];
  for (const [id, r] of Object.entries(pack.records)) {
    const cur = s.kit?.[id];
    if (cur?.mine && !same(cleanRecord(cur) || {}, r)) {
      // yours stays, and only what it lacks is added: weeks your list does not have, pins for a zone you have none for
      const own = cleanRecord(cur), more = own && own.type === r.type ? (r.type === 'oncall' && own.slots.length === r.slots.length ? { ...own, rows: [...own.rows, ...r.rows.filter(n => !own.rows.some(o => o.from <= n.to && n.from <= o.to))].sort((a, b) => a.from.localeCompare(b.from)) } : r.type === 'zone' && !own.pins.length && r.pins.length ? { ...own, pins: r.pins } : own) : own;
      if (more && !same(own, more)) { s = put(s, id, more, { now }); updated++; } else kept.push(id);
      continue;
    }
    if (cur && same(cleanRecord(cur) || {}, r)) continue;
    s = put(s, id, r, { mine: false, now }); cur ? updated++ : added++;
  }
  return { state: { ...s, inboxLog: { ...(s.inboxLog || {}), [packRef(pack)]: { status: 'accepted', at: now, type: 'kit' } } }, added, updated, kept };
}
/** "2 on-call lists, 9 zones, 8 files": what a pack or a kit holds. */
export function describe(records) {
  const n = {}; for (const r of Object.values(records || {})) if (r) n[r.type] = (n[r.type] || 0) + 1;
  const w = [['oncall', 'on-call list'], ['contact', 'number'], ['zone', 'zone'], ['file', 'file']], out = w.filter(([k]) => n[k]).map(([k, t]) => `${n[k]} ${t}${n[k] === 1 ? '' : 's'}`);
  const g = (n.flow || 0) + (n.levels || 0) + (n.steps || 0); if (g) out.push(`${g} guide${g === 1 ? '' : 's'}`);
  return out.join(', ');
}

// ───────── on-call lists
const rowOn = (list, k) => list.rows.find(r => r.from <= k && k <= r.to) || null;
/** The slot's hours when it is worked on `date` (an all-day slot: the calendar day). */
function span(slot, date) {
  if (!slot.start) return [atMin(date, 0), atMin(addDays(date, 1), 0)];
  const a = mins(slot.start), b = mins(slot.end); return [atMin(date, a), b <= a ? atMin(addDays(date, 1), b) : atMin(date, b)];
}
/**
 * Who a list names at a moment. The first on-call can be split into windows that overlap (both people are then on) and the last one
 * can run past midnight; a window belongs to the day it starts on.
 * → { state: 'on' | 'ended' | 'notyet' | 'gap' | 'empty', first: [{slot, who, until}], backup: [{slot, who}], last: 'YYYY-MM-DD',
 *     previous: [{slot, who}] }   `previous`: on a changeover morning, last week's people, because the list does not say at what hour the week turns
 */
export function onCall(list, at) {
  const rows = list?.rows || []; if (!rows.length) return { state: 'empty', first: [], backup: [], last: '', previous: [] };
  const today = keyOf(at), first = [], backup = [], previous = [], last = rows[rows.length - 1].to;
  for (const d of [addDays(at, -1), at]) {
    const row = rowOn(list, keyOf(d)); if (!row) continue;
    for (const slot of list.slots) {
      const who = row.p[slot.id]; if (!who) continue;
      const [a, b] = span(slot, d); if (at < a || at >= b) continue;
      if (slot.first) first.push({ slot, who, until: slot.start ? b : null }); else backup.push({ slot, who });
    }
  }
  const row = rowOn(list, today);
  if (row && row.from === today && at.getHours() < 9) {
    const old = rowOn(list, keyOf(addDays(at, -1)));
    if (old && old !== row) for (const slot of list.slots) { const who = old.p[slot.id]; if (!who || !slot.first) continue; const [a, b] = span(slot, at); if (at >= a && at < b && ![...first].some(f => f.who.t === who.t)) previous.push({ slot, who }); }
  }
  const state = first.length || backup.length ? 'on' : today > last ? 'ended' : today < rows[0].from ? 'notyet' : 'gap';
  return { state, first: first.sort((a, b) => (a.until || 0) - (b.until || 0)), backup, last, previous };
}
/** First on-call windows that start after `at` and before `until`: [{slot, who, from}] */
export function later(list, at, until) {
  const out = [];
  for (let d = atMin(at, 0); d < until; d = addDays(d, 1)) { const row = rowOn(list, keyOf(d)); if (row) for (const slot of list.slots) { if (!slot.first || !slot.start || !row.p[slot.id]) continue; const [a] = span(slot, d); if (a > at && a < until) out.push({ slot, who: row.p[slot.id], from: a }); } }
  return out.sort((a, b) => a.from - b.from);
}
/** The first day of a window the list has no names for ('' = covered). */
export function missingDay(list, from, to) {
  for (let d = atMin(from, 0); d < to; d = addDays(d, 1)) if (!rowOn(list, keyOf(d))) return keyOf(d);
  return '';
}
// ── Who the bar on Today calls (2.24). A list is found by what it is, read from its own short name, title and match words, and never
// by where it sits in the kit: a kit whose first list is the children's must not show a children's doctor as the adult on-call.
const KIDS = /\bpa?ediatrics?\b|\bpa?eds?\b|\bpem\b|\bpicu\b|\bchild(ren)?\b|\bkids?\b/i, GROWN = /\b(em|er|ed)\b|\bemergency\b|\badults?\b/i;
/** 'peds' · 'em' · '' (neither: a list the bar does not call from). */
export function listKind(l) { const t = [l?.short, l?.title, ...(l?.match || [])].join(' '); return KIDS.test(t) ? 'peds' : GROWN.test(t) ? 'em' : ''; }
/** The adult emergency list and the children's one, each null when the kit holds none. Of two adult lists the one named plainly "EM" wins. */
export function barLists(state) {
  const lists = all(state, 'oncall'), rank = (l) => (/^(em|er|ed)$/i.test(l.short.trim()) ? 0 : /^(em|er|ed)\b/i.test(l.short) ? 1 : 2);
  return { em: lists.filter(l => listKind(l) === 'em').sort((a, b) => rank(a) - rank(b))[0] || null, peds: lists.find(l => listKind(l) === 'peds') || null };
}
/** The park clinics are covered by FSED on call, not by the overtime on-call lists (owner, 23/12/2026): true for a shift, overtime or
 *  rota, whose place says Six Flags or Aqua Arabia. There the bar and the kit show no overtime name at all. */
const PARKS = /\bsix\s*flags\b|\baqua(\s*arabia)?\b/i;
export function fsedCovers(shift, zone = null) { return PARKS.test([shift?.place, shift?.clinic, shift?.site, shift?.label, zone?.name].filter(Boolean).join(' ')); }
/** Coming overtime shifts (today's included, until it ends) that a list does not cover: [{ list, key (the shift's day), missing, days (until it) }] */
export function gaps(state, now = new Date(), ahead = 21) {
  const out = [], lists = all(state, 'oncall'); if (!lists.length) return out;
  for (let i = -1; i <= ahead; i++) {
    const d = addDays(atMin(now, 0), i), f = FM.fieldOn(state, d); if (!f?.window || f.window.end <= now) continue;
    if (fsedCovers(f.shift, zoneOf(state, f.code))) continue;   // FSED covers that shift: no overtime list is missing for it
    for (const list of lists) { const missing = missingDay(list, f.window.start > now ? f.window.start : now, f.window.end); if (missing) out.push({ list, key: keyOf(d), missing, days: Math.max(0, i) }); }
  }
  return out;
}

// ───────── the overtime shift the kit is about, and its zone
/** The running overtime shift, else the next one within `ahead` days: { entry, key, when: 'now' | 'next', date } or null. */
export function shiftFor(state, now = new Date(), ahead = 60) {
  for (let i = -1; i <= ahead; i++) { const d = addDays(atMin(now, 0), i), e = FM.fieldOn(state, d); if (e?.window && e.window.end > now) return { entry: e, key: keyOf(d), date: d, when: e.window.start <= now ? 'now' : 'next' }; }
  return null;
}
export function zoneOf(state, code) { const c = String(code || '').replace(/\*+$/, '').toUpperCase(); return c ? all(state, 'zone').find(z => z.codes.includes(c)) || null : null; }
/** The staff buses against a shift's hours: plain sentences, a warning first where the bus does not fit. hours: {start, end, overnight} in minutes. */
export function busLines(zone, hours) {
  const b = zone?.bus; if (!b) return [];
  const out = []; const abs = (t, ref) => { const m = mins(t); return m < ref - 720 ? m + 1440 : m; };
  if (b.out) { const [a, z] = b.out; out.push({ t: `Staff bus there: ${a}–${z}${b.from ? ` from ${b.from}` : ''}` }); if (hours && mins(a) >= hours.start) out.push({ warn: true, t: `The first listed bus is at ${a}, and your shift starts at ${hm(hours.start)}.` }); }
  if (b.back) {
    const [a, z] = b.back; out.push({ t: `Staff bus back: ${a}–${z}${b.to ? ` to ${b.to}` : ''}` });
    if (hours) { const end = hours.overnight ? hours.end + 1440 : hours.end, lastBus = abs(z, end); if (lastBus < end) out.push({ warn: true, t: `Your shift ends at ${hm(hours.end)}, after the last listed bus at ${z}.` }); else if (lastBus === end) out.push({ warn: true, t: `Your shift ends at ${hm(hours.end)}, when the last listed bus time ends.` }); }
  }
  return out;
}
const hm = (m) => `${pad2(Math.floor(m / 60) % 24)}:${pad2(m % 60)}`;

// ───────── the guides
const fits = (when, ans) => Object.entries(when).every(([k, v]) => ans[k] === v);
/** A flow for your answers so far: { asks (the questions that apply, each with `value`), blocks (the steps that apply) }. */
export function walk(flow, answers = {}) {
  const ans = {}, asks = [];
  for (const a of flow.asks) { if (!fits(a.when, ans)) continue; const v = a.opts.some(o => o[0] === answers[a.id]) ? answers[a.id] : a.def; if (v) ans[a.id] = v; asks.push({ ...a, value: v }); }
  return { asks, blocks: flow.blocks.filter(b => fits(b.when, ans)), answers: ans };
}

// ───────── reading what the group sends
const fold = (t) => String(t || '').normalize('NFKC').toLowerCase().replace(/[\u064B-\u0652\u0640\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ڤ/g, 'ف').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** A pasted message of place names and map links ("name", then its link) → [{ name, url }]. */
export function readPins(text) {
  const out = []; let name = '';
  const joined = String(text || '').replace(/(https?:\/\/[^\s]+)\s*\n\s*(,[-\d.]+)/g, '$1$2');
  for (const raw of joined.split(/\r?\n/)) {
    const m = /(https?:\/\/\S+)/.exec(raw), url = m && https(m[1]), line = raw.replace(/https?:\/\/\S+/g, ' ').replace(/[-_–—*•.:]{2,}/g, ' ').replace(/^[\s\-–—•:.]+|[\s\-–—•:]+$/g, '').trim();
    if (line) name = line.slice(0, 60);
    if (url && /(^|\.)(google\.[a-z.]+|goo\.gl)$/.test(new URL(url).hostname)) { out.push({ name: name || 'Map', url }); name = ''; }
  }
  return out;
}
/** Put pins where they belong: a zone whose `match` words the name holds gets the pin (replacing the one with the same label), any other
 *  name becomes a zone of its own. → { state, placed: [zone name], fresh: [name] } */
export function placePins(state, pins, now = Date.now()) {
  let s = state; const placed = [], fresh = [];
  for (const p of pins) {
    const n = fold(p.name), zones = all(s, 'zone');
    let best = null, len = 0;
    for (const z of zones) for (const w of [...z.match, z.ar, z.name]) { const f = fold(w); if (f.length >= 3 && f.length > len && (` ${n} `.includes(` ${f} `) || n === f)) { best = z; len = f.length; } }
    if (best) {
      const old = best.pins.find(x => fold(x.label) === n) || (best.pins.length === 1 && best.pins[0]) || null;
      if (best.pins.some(x => x.url === p.url)) { placed.push(best.name); continue; }
      const label = old && fold(old.label) === n ? old.label : p.name, several = best.match.includes('*several');
      const next = old && !(several && fold(old.label) !== n) ? best.pins.map(x => (x === old ? { ...x, label, url: p.url, note: '' } : x)) : [...best.pins, { label, url: p.url, note: '' }];
      s = put(s, best.id, { ...best, pins: next }, { now }); placed.push(best.name);
    } else { let id = `zone:own-${Math.abs([...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)).toString(36)}`; s = put(s, id, { type: 'zone', name: p.name, pins: [{ label: p.name, url: p.url }], order: 90 }, { now }); fresh.push(p.name); }
  }
  return { state: s, placed: [...new Set(placed)], fresh };
}

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Dates like "Dec - 26", "Sat Dec 05", "2 Jan" in a text; the year is the one that puts the date nearest to `near`. → ['2026-12-26', …] */
export function readDates(text, near = new Date()) {
  const out = [], re = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*[-–./]?\s*(\d{1,2})\b|\b(\d{1,2})\s*[-–./]?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi;
  for (let m; (m = re.exec(text));) {
    const mo = MON.indexOf((m[1] || m[4]).toLowerCase().slice(0, 3)), d = +(m[2] || m[3]); if (d < 1 || d > 31) continue;
    const c = [-1, 0, 1].map(i => new Date(near.getFullYear() + i, mo, d)).sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
    if (c.getDate() === d) out.push(keyOf(c));
  }
  return out;
}
/**
 * An on-call list from a PDF's text pieces (pdftext.js pdfItems: [[{x, y, w, h, s}]]): the phone numbers give the grid, each one's name
 * is the text right above (or below) it in the same column, and the week is the pair of dates on that line.
 * → [{ from, to, people: [{n, t}, …left to right] }], [] when there is no such table (a scanned picture has no text at all).
 */
export function readOncall(pages, near = new Date()) {
  const rows = [];
  for (const items of pages || []) {
    // pieces that touch on one line are one text ("053", "957 8032")
    const line = [...items].sort((a, b) => a.y - b.y || a.x - b.x), cells = [];
    for (const it of line) { const c = cells.find(q => Math.abs(q.y - it.y) < Math.max(3, it.h * 0.4) && it.x - (q.x + q.w) < Math.max(6, it.h * 0.9) && it.x >= q.x - 1); if (c) { c.s += (it.x - (c.x + c.w) > it.h * 0.15 ? ' ' : '') + it.s; c.w = it.x + it.w - c.x; c.h = Math.max(c.h, it.h); } else cells.push({ ...it }); }
    const mid = (c) => c.x + c.w / 2, tel = cells.filter(c => /^\+?[\d\s-]{9,17}$/.test(c.s.trim()) && /^(05\d{8}|5\d{8}|9665\d{8}|0\d{9})$/.test(c.s.replace(/\D/g, '')));
    const bands = []; for (const t of tel.sort((a, b) => a.y - b.y)) { const b = bands.find(q => Math.abs(q.y - t.y) < Math.max(8, t.h * 1.4)); if (b) b.tel.push(t); else bands.push({ y: t.y, tel: [t] }); }
    for (let i = 0; i < bands.length; i++) {
      const b = bands[i], gap = Math.min(...[bands[i - 1], bands[i + 1]].filter(Boolean).map(q => Math.abs(q.y - b.y)), 200) / 2;
      const people = b.tel.sort((p, q) => p.x - q.x).map(t => {
        const name = cells.filter(c => /\p{L}{2}/u.test(c.s) && Math.abs(mid(c) - mid(t)) < Math.max(c.w, t.w) / 2 + 4 && Math.abs(c.y - t.y) < gap + 4 && c !== t).sort((p, q) => Math.abs(p.y - t.y) - Math.abs(q.y - t.y))[0];
        return person({ n: name ? name.s.replace(/\s+/g, ' ').replace(/^dr\.?\s*/i, 'Dr. ') : '', t: t.s });
      });
      if (people.some(p => !p)) continue;
      const left = Math.min(...b.tel.map(t => t.x)), dates = readDates(cells.filter(c => mid(c) < left && Math.abs(c.y - b.y) < gap + 4).sort((p, q) => p.x - q.x).map(c => c.s).join(' | '), near);
      if (dates.length >= 2 && dates[1] >= dates[0] && people.length) rows.push({ from: dates[0], to: dates[1], people });
    }
  }
  return rows;
}
/** The list in the kit that a file's words and shape fit: its `match` words are in the text and it has as many people a week. */
export function listFor(state, text, columns) { const t = fold(text); return all(state, 'oncall').filter(l => l.slots.length === columns && l.match.every(w => t.includes(fold(w)))).sort((a, b) => b.match.length - a.match.length)[0] || null; }
/** The list with new weeks put in: a week replaces the ones it overlaps, and weeks long past are dropped. people → slots, left to right. */
export function withRows(list, rows, now = new Date()) {
  const add = rows.map(r => ({ from: r.from, to: r.to, p: r.p || Object.fromEntries(list.slots.map((s, i) => [s.id, r.people[i]]).filter(([, v]) => v)) }));
  const old = keyOf(addDays(now, -45)), keep = list.rows.filter(r => r.to >= old && !add.some(a => a.from <= r.to && r.from <= a.to));
  return { ...list, rows: [...keep, ...add].sort((a, b) => a.from.localeCompare(b.from)) };
}
/** Everyone the lists know, name → number (for filling a week in by hand). */
export function known(state) { const m = new Map(); for (const l of all(state, 'oncall')) for (const r of l.rows) for (const p of Object.values(r.p)) m.set(p.n, p.t); return m; }

/** Contact cards for the phone's own address book (vCard 3.0). people: [{name, phone, role}] */
export function vcards(people) {
  const e = (t) => String(t || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, ' ');
  return people.map(p => { const d = dial(p.phone); if (!d) return ''; return ['BEGIN:VCARD', 'VERSION:3.0', `N:;${e(p.name)};;;`, `FN:${e(p.name)}`, p.role ? `TITLE:${e(p.role)}` : '', `TEL;TYPE=${d.wa ? 'CELL' : 'WORK'}:${d.tel.slice(4)}`, 'END:VCARD'].filter(Boolean).join('\r\n'); }).filter(Boolean).join('\r\n') + '\r\n';
}
