// Work notes (pure, 2.26): the small facts of a workplace that live in chats and in people's heads. How leave is asked for, what the
// rule for a swap is, who to ask about what, when the bus leaves. state.workNotes[id] = { topic, text, people, from (who said it), said (the
// day it was said), until (the day after which it is asked about again), checked (the day you last said it still holds), mine, at }.
// Every word of a note is the owner's own data: it comes from what they type or from a file they add, and never from this code.
// Many of these facts are temporary, so every note can be edited and removed, and one with an "until" day asks, once that day has
// passed, whether it still holds.
import { keyOf } from './util.js';
import { dial } from './kit.js';

export const FORMAT = 'opus-work-notes';
/** Suggested topics; a note may carry any other word. */
export const TOPICS = ['Leave', 'Swaps', 'Sign-in', 'Who to ask', 'Transport', 'Reminders', 'Other'];
const DATE = /^\d{4}-\d\d-\d\d$/, ID = /^[a-z0-9][a-z0-9._:-]{0,59}$/i;
const txt = (v, n) => String(v ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const line = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const day = (v) => (DATE.test(String(v || '')) ? String(v) : '');
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
export const okId = (id) => typeof id === 'string' && ID.test(id);

// 2.37: a note can carry people to call: people: [{ name, role, phone }]. A number that can't be dialled is left out, the person stays.
const NUM = /^\+?[\d\s()-]{3,}$/;
const person = (p) => { if (!isObj(p)) return null; const name = line(p.name, 60), phone = line(p.phone, 30); return name ? { name, role: line(p.role, 80), phone: NUM.test(phone) && dial(phone) ? phone : '' } : null; };
const people = (v) => (Array.isArray(v) ? v.slice(0, 40).map(person).filter(Boolean) : []);
/** People as lines to type or change, "name, role, number", and back. The number is the last part that is one; without it the person has none. */
export const peopleLines = (l) => people(l).map(p => [p.name, p.role, p.phone && dial(p.phone).show].filter(Boolean).join(', ')).join('\n');
export function readPeople(t) {
  return String(t || '').split('\n').map(l => { const w = l.split(/[,،]/).map(x => x.trim()).filter(Boolean), i = w.length > 1 && NUM.test(w[w.length - 1]) ? w.length - 1 : -1; return person({ name: w[0], role: w.slice(1, i > 0 ? i : undefined).join(', '), phone: i > 0 ? w[i] : '' }); }).filter(Boolean).slice(0, 40);
}

/** One note, cleaned: null when it has no text. Links stay text: a note is read, never followed. */
export function clean(r) {
  if (!isObj(r)) return null; const text = txt(r.text, 1200); if (!text) return null;
  const c = { topic: line(r.topic, 30) || 'Other', text, from: line(r.from, 60), said: day(r.said), until: day(r.until), checked: day(r.checked), at: +r.at || 0 };
  const l = people(r.people); if (l.length) c.people = l;
  if (r.mine) c.mine = true; if (r.pack && okId(String(r.pack))) c.pack = String(r.pack);
  return c;
}
/** Every note, by topic (the suggested ones first, in their order), the newest first inside a topic: [{ id, …note }] */
export function all(state) {
  const rank = (t) => { const i = TOPICS.findIndex(x => x.toLowerCase() === t.toLowerCase()); return i < 0 ? TOPICS.length - 1.5 : i; };
  return Object.entries(state?.workNotes || {}).map(([id, r]) => { const c = clean(r); return c ? { id, ...c } : null; }).filter(Boolean)
    .sort((a, b) => rank(a.topic) - rank(b.topic) || a.topic.localeCompare(b.topic) || (b.said || '').localeCompare(a.said || '') || b.at - a.at);
}
export const count = (state) => all(state).length;
/** Topics in use with how many notes each: [[topic, n]] */
export function topics(state) { const m = new Map(); for (const n of all(state)) m.set(n.topic, (m.get(n.topic) || 0) + 1); return [...m.entries()]; }
/** Notes whose "until" day has passed and that have not been looked at since: the ones to ask about. */
export function due(state, now = new Date()) { const today = keyOf(now); return all(state).filter(n => n.until && n.until < today && (n.checked || '') <= n.until); }
/** Notes that stop holding within `days`: a quiet heads-up, not a question yet. */
export function soon(state, now = new Date(), days = 7) { const today = keyOf(now), d = new Date(now); d.setDate(d.getDate() + days); const lim = keyOf(d); return all(state).filter(n => n.until && n.until >= today && n.until <= lim); }

/** Add or change a note by hand (it becomes yours: a later file does not overwrite it). */
export function put(state, id, rec, now = Date.now()) {
  const c = okId(id) ? clean({ ...rec, mine: true, at: now }) : null; if (!c) return state;
  const deleted = { ...(state.deleted || {}) }; delete deleted[`wnote:${id}`];
  return { ...state, workNotes: { ...(state.workNotes || {}), [id]: { ...c, at: now } }, deleted };
}
export function remove(state, id, now = Date.now()) {
  if (!state.workNotes?.[id]) return state; const workNotes = { ...state.workNotes }; delete workNotes[id];
  return { ...state, workNotes, deleted: { ...(state.deleted || {}), [`wnote:${id}`]: now } };
}
/** "It still holds": remembered as looked at today, with a new "until" day or none. */
export function keep(state, id, until = '', now = new Date()) {
  const r = state.workNotes?.[id]; if (!r) return state;
  return { ...state, workNotes: { ...state.workNotes, [id]: { ...r, until: day(until), checked: keyOf(now), at: +now } } };
}

// ───────── a file of notes
/** Text or JSON → { id, title, notes: { id: note } } or { error }. */
export function readFile(input) {
  let j = input; if (typeof j === 'string') { try { j = JSON.parse(j); } catch { return { error: 'This is not a work notes file (it isn’t JSON).' }; } }
  if (!isObj(j) || j.format !== FORMAT || !Array.isArray(j.notes)) return { error: 'This is not a work notes file.' };
  const id = line(j.id, 40).toLowerCase(); if (!okId(id)) return { error: 'This work notes file has no id.' };
  const notes = {}; for (const r of j.notes.slice(0, 300)) { const nid = line(r?.id, 60), c = okId(nid) ? clean(r) : null; if (c) { delete c.mine; delete c.checked; notes[nid] = { ...c, pack: id }; } }
  return Object.keys(notes).length ? { id, title: line(j.title, 80) || 'Work notes', notes } : { error: 'This work notes file is empty.' };
}
export const fileRef = (pack) => `wnotes:${pack.id}`;
const same = (a, b) => ['topic', 'text', 'from', 'said', 'until'].every(k => (a[k] || '') === (b[k] || '')) && JSON.stringify(people(a.people)) === JSON.stringify(people(b.people));
/** What taking a file would do: { add, change, keep (ones you edited or removed yourself, left alone), same } as counts. */
export function preview(state, pack) {
  const out = { add: 0, change: 0, keep: 0, same: 0 };
  for (const [id, n] of Object.entries(pack.notes)) { const cur = state.workNotes?.[id]; if (!cur) { if (state.deleted?.[`wnote:${id}`]) out.keep++; else out.add++; } else if (same(cur, n)) out.same++; else if (cur.mine) out.keep++; else out.change++; }
  return out;
}
/** A file waiting that still has something for you (not dismissed, and not all in already), else null. */
export function pending(state, raw) { if (!raw) return null; const p = readFile(raw); if (p.error || state?.inboxLog?.[fileRef(p)]) return null; const v = preview(state, p); return v.add || v.change ? p : null; }
/** Take a file in. A note you edited yourself stays as you left it, and one you removed stays removed. → { state, added, updated, kept } */
export function apply(state, pack, now = Date.now()) {
  const workNotes = { ...(state.workNotes || {}) }; let added = 0, updated = 0, kept = 0;
  for (const [id, n] of Object.entries(pack.notes)) {
    const cur = workNotes[id];
    if (!cur) { if (state.deleted?.[`wnote:${id}`]) { kept++; continue; } workNotes[id] = { ...n, at: now }; added++; }
    else if (same(cur, n)) continue;
    else if (cur.mine) kept++;
    else { workNotes[id] = { ...n, checked: '', at: now }; updated++; }
  }
  return { state: { ...state, workNotes, inboxLog: { ...(state.inboxLog || {}), [fileRef(pack)]: { status: 'accepted', at: now, type: 'wnotes' } } }, added, updated, kept };
}
/** Notes that hold every word of the search: [{ id, …note }] */
export function search(state, q) { const w = String(q || '').toLowerCase().split(/\s+/).filter(x => x.length >= 2); if (!w.length) return []; return all(state).filter(n => { const t = `${n.topic} ${n.text} ${n.from} ${(n.people || []).map(p => `${p.name} ${p.role}`).join(' ')}`.toLowerCase(); return w.every(x => t.includes(x)); }); }
