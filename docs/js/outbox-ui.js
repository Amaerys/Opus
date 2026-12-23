// What Citrus hands over, on screen (2.29): the one quiet line when a note came in (with Undo), the sheet for a note that needs an
// answer (which shift, or a long number to look at), and the sheet for a note that came by link, which waits for a tap.
// The rules are in outbox.js; every word of a note shown here is the owner's own, from Citrus.
import * as OB from './outbox.js';
import * as SL from './shiftlog.js';
import { h, toast, fromKey, fmtDateShort } from './util.js';

let S, update, sheet, render, shiftLabel, logSheet;
export function initOutbox(x) { ({ S, update, sheet, render, shiftLabel, logSheet } = x); }
const day = (k) => fmtDateShort(fromKey(k));
const run = (fn) => { let out = null; update(s => { const r = fn(s); if (!r) return s; out = r.rec; return r.state; }); return out; };
const undoAll = (ids) => ({ label: 'Undo', run: () => { update(s => ids.reduce((x, id) => OB.undo(x, id), s)); render(); toast(ids.length > 1 ? 'Taken back: the notes are off their shifts' : 'Taken back: the note is off that shift'); } });
const quote = (r) => [h('div', { class: 'wn-note ob-quote' }, h('div', { class: 'wn-text' }, r.text)), r.mood ? h('div', { class: 'small muted' }, `Mood: ${r.mood} of 5, ${SL.MOOD_WORDS[r.mood - 1]}`) : null];

function said(done, ask) {
  if (done.length) toast(done.length === 1 ? `From Citrus: your note is on the shift of ${day(done[0].key)}` : `From Citrus: ${done.length} notes are on their shifts`, 'ok', { action: undoAll(done.map(r => r.id)) });
  else if (ask.length) toast(ask.length === 1 ? 'From Citrus: a note needs your answer' : `From Citrus: ${ask.length} notes need your answer`, '', { action: { label: 'Look', run: () => askSheet(ask[0].id) } });
}
/** Items read from Citrus's own file: he confirmed them there, so they are saved without asking. → how many were new. */
export function arrive(items) {
  const done = [], ask = [];
  for (const it of items || []) { const rec = run(s => OB.take(s, it)); if (rec) (rec.s === 'done' ? done : ask).push(rec); }
  if (done.length + ask.length) { said(done, ask); render(); }
  return done.length + ask.length;
}
/** For "Needs you" on Today: the note that has waited longest, or null. */
export function need() {
  const r = OB.asks(S())[0]; if (!r) return null;
  return { text: r.q === 'number' ? 'A note from Citrus holds a long number' : 'A note from Citrus needs a shift', sub: `${day(r.date)} · ${r.why}`, run: () => askSheet(r.id) };
}
/** A note that waits: put it on a shift, keep its number, or set it aside. */
export function askSheet(rid) {
  const r = S().fromCitrus?.[rid]; if (!r || r.s !== 'ask') return toast('That note is no longer waiting');
  const after = (rec) => { box.close(); render(); if (rec?.s === 'done') toast(`Saved on the shift of ${day(rec.key)}`, 'ok', { action: undoAll([rec.id]) }); else if (rec?.s === 'ask') setTimeout(() => askSheet(rid), 350); };
  const aside = h('button', { class: 'btn ghost', onClick: () => { update(s => OB.dismiss(s, rid)); box.close(); render(); toast('Set aside: nothing was saved'); } }, 'Set aside');
  let body;
  if (r.q === 'number') body = [h('p', { class: 'small' }, SL.checkNote(r.text).msg || 'The note holds a long number.'),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => after(run(s => OB.resolve(s, rid, { force: true }))) }, 'Keep it and save'), aside)];
  else { const two = OB.shiftKeys(S(), r.date, r.time), keys = two.length ? two : OB.choices(S(), r.date);
    body = [keys.length ? h('div', { class: 'list ob-pick' }, keys.map(k => h('button', { class: 'btn grow', onClick: () => after(run(s => OB.resolve(s, rid, { key: k }))) }, `Put it on ${shiftLabel(k)}`)))
      : h('p', { class: 'small' }, 'Opus has no shift of yours near that day. Load that month’s rota, then open this again from Today.'), h('div', { class: 'row wrap sh-foot' }, aside)]; }
  const box = sheet([h('h2', {}, 'From Citrus'), h('p', { class: 'small muted' }, `Your note of ${day(r.date)}${r.time ? `, ${r.time}` : ''}. ${r.why}.`), ...quote(r), ...body]);
}
/** A note that came by link only: shown filled in, saved on a tap. Closing it saves nothing, and the link can be opened again. */
export function linkSheet(item) {
  const keys = OB.shiftKeys(S(), item.date, item.time);
  const box = sheet([h('h2', {}, 'From Citrus'), h('p', { class: 'small muted' }, 'This note came by a link, and anyone can write such a link. Nothing is saved until you tap Save.'),
    ...quote(item), h('p', { class: 'small' }, keys.length === 1 ? `It goes on the shift of ${shiftLabel(keys[0])}.` : `For ${day(item.date)}. Opus asks which shift after you save.`),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { const rec = run(s => OB.take(s, item)); box.close(); render(); if (rec?.s === 'done') toast(`Saved on the shift of ${day(rec.key)}`, 'ok', { action: undoAll([rec.id]) }); else if (rec?.s === 'ask') setTimeout(() => askSheet(rec.id), 350); } }, 'Save'),
      h('button', { class: 'btn ghost', onClick: () => box.close() }, 'Not now'))]);
}
/** A link arrived. `inFile`: the same id stands in Citrus's own file, so he confirmed it there and it is saved without asking. */
export function takeLink(item, { inFile = false } = {}) {
  if (!item) return toast('That link from Citrus is damaged or not for Opus', 'err');
  if (OB.known(S(), item.id)) return toast('That note from Citrus is already in Opus');
  if (inFile) arrive([item]); else linkSheet(item);
}
/** ?do=open&id=cx-…: the shift's note, or the question that still waits. */
export function open(rid) {
  const r = S().fromCitrus?.[rid];
  if (r?.s === 'done' && S().shiftLog?.[r.key]) logSheet(r.key); else if (r?.s === 'ask') askSheet(rid); else toast('That note is no longer in Opus');
}
