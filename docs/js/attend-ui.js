// Arrival and swipes on screen (2.30): one sheet per day for the real times and a missed swipe, the text to send for that day,
// the line under "Needs you" while a missed swipe is not reported, and the card in Month. The rules are in attend.js.
import * as A from './attend.js';
import { h, toast, keyOf, fromKey, fmtDateShort, MONTHS } from './util.js';

let S, update, sheet, render, family;
export function initAttend(x) { ({ S, update, sheet, render, family } = x); }
const day = (k) => fmtDateShort(fromKey(k)), field = (label, ...kids) => h('div', { class: 'field grow' }, h('label', {}, label), ...kids);
const nowHm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied', 'ok'); } catch { toast('Could not copy: select the text and copy it', 'err'); } }
/** Whether that day can have real times: today or earlier, with a shift of yours (or something already written). */
export const canLog = (key) => key <= keyOf(new Date()) && !!(A.shiftOf(S(), key) || A.of(S(), key));
/** Whether a day's sheet offers it. Someone on the Simple set-up who never wrote a day is not shown one more button; the search
 *  ("swipe", "arrival") still opens it, and once a day is written it is offered everywhere. */
export const offered = (key) => canLog(key) && !!(A.of(S(), key) || family?.() || Object.keys(S().attend || {}).length || S().settings?.custom?.preset !== 'simple');
export const line = (key) => A.line(S(), key);

/** The day's sheet: when you arrived and left, a missed swipe, why. */
export function open(key) {
  const s = S(), cur = A.of(s, key) || {}, v = { in: cur.in || '', out: cur.out || '', missIn: !!cur.missIn, missOut: !!cur.missOut, why: cur.why || '' }, sh = A.shiftOf(s, key), today = key === keyOf(new Date());
  const time = (f, label) => { const i = h('input', { type: 'time', value: v[f], 'aria-label': label, onInput: (e) => { v[f] = e.target.value; } }); return field(label, h('div', { class: 'row at-time' }, i, today ? h('button', { class: 'btn sm', type: 'button', onClick: () => { v[f] = nowHm(); i.value = v[f]; } }, 'Now') : null)); };
  const flip = (f, label) => h('button', { type: 'button', class: `chip ${v[f] ? 'sel' : ''}`, 'aria-pressed': v[f] ? 'true' : 'false', onClick: (e) => { v[f] = !v[f]; e.currentTarget.classList.toggle('sel', v[f]); e.currentTarget.setAttribute('aria-pressed', v[f] ? 'true' : 'false'); } }, label);
  const why = h('input', { type: 'text', value: v.why, maxlength: 160, placeholder: 'Why, in a few words (optional)', 'aria-label': 'Why', onInput: (e) => { v.why = e.target.value; } });
  const save = () => { update(x => A.put(x, key, v)); box.close(); render(); const r = A.of(S(), key);
    if (r && (r.missIn || r.missOut) && !r.sent) setTimeout(() => form(key), 350); else toast(r ? 'Saved' : 'Nothing to keep for that day', r ? 'ok' : ''); };
  const box = sheet([h('h2', {}, `Arrival and swipes · ${day(key)}`), h('div', { class: 'small muted' }, sh ? `${sh.label}${sh.start ? ` · ${sh.start}–${sh.end}` : ''}. For the days it matters: fill in only what you need.` : 'No shift of yours on that day in Opus.'),
    h('div', { class: 'row wrap at-times' }, time('in', 'Arrived'), time('out', 'Left')),
    h('div', { class: 'field' }, h('label', {}, 'Swipe missed'), h('div', { class: 'chips' }, flip('missIn', 'In'), flip('missOut', 'Out'))),
    h('div', { class: 'field' }, h('label', {}, 'Why'), h('div', { class: 'chips at-why' }, A.WHY.map(w => h('button', { type: 'button', class: 'chip', onClick: () => { v.why = w; why.value = w; } }, w))), why),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: save }, 'Save'),
      A.of(s, key) ? h('button', { class: 'btn', onClick: () => { box.close(); setTimeout(() => form(key), 350); } }, 'Text to send') : null,
      A.of(s, key) ? h('button', { class: 'btn danger', onClick: () => { const was = A.of(S(), key); update(x => A.remove(x, key)); box.close(); render(); toast('Removed', 'ok', { action: { label: 'Undo', run: () => { update(x => A.put(x, key, was)); render(); } } }); } }, 'Remove') : null)]);
}
/** The text for one day, to copy or share, and the tick when a missed swipe was reported. */
export function form(key) {
  const r = A.of(S(), key); if (!r) return toast('Nothing is written for that day');
  const miss = r.missIn || r.missOut, ta = h('textarea', { rows: 7, class: 'inp at-form', 'aria-label': 'Text to send' }, A.form(S(), key));
  const box = sheet([h('h2', {}, miss ? `Missed swipe · ${day(key)}` : `Times · ${day(key)}`), h('div', { class: 'small muted' }, 'One text for this day. Change it as you like before you send it: Opus knows no form of your workplace and adds no staff number.'), ta,
    h('div', { class: 'row wrap sh-foot' }, navigator.share ? h('button', { class: 'btn primary grow', onClick: () => navigator.share({ text: ta.value }).catch(() => {}) }, 'Share') : null, h('button', { class: `btn grow ${navigator.share ? '' : 'primary'}`, onClick: () => copy(ta.value) }, 'Copy'),
      miss ? h('button', { class: 'btn', onClick: () => { const on = !A.of(S(), key)?.sent; update(x => A.put(x, key, { sent: on })); box.close(); render(); toast(on ? 'Marked as reported' : 'Marked as not reported yet', 'ok'); } }, r.sent ? 'Not reported yet' : 'Mark as reported') : null,
      h('button', { class: 'btn ghost', onClick: () => { box.close(); setTimeout(() => open(key), 350); } }, 'Change'))]);
}
/** For "Needs you" on Today: missed swipes that were not reported yet. */
export function need() {
  const p = A.pending(S()); if (!p.length) return null;
  return { text: p.length === 1 ? 'A missed swipe to report' : `${p.length} missed swipes to report`, sub: `${day(p[0].key)}${p.length > 1 ? ' is the oldest' : ''}`, run: () => form(p[0].key) };
}
/** The card in Month: the month in numbers and its days. Only once something was written, so nobody meets an empty card. */
export function card(y, m) {
  const s = S(); if (!Object.keys(s.attend || {}).length) return null;
  const mo = A.month(s, y, m), bits = [mo.days.length ? `${mo.days.length} day${mo.days.length === 1 ? '' : 's'} written` : `nothing in ${MONTHS[m - 1]}`, mo.late ? `${mo.late} late` : '', mo.missed ? `${mo.missed} missed swipe${mo.missed === 1 ? '' : 's'}` : ''].filter(Boolean);
  return h('div', { class: 'card at-card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Arrival and swipes'), h('button', { class: 'btn sm', onClick: () => list(y, m) }, 'Open')),
    h('div', { class: 'small muted' }, bits.join(' · ')), mo.toReport ? h('div', { class: 'small wn-due' }, `${mo.toReport} to report`) : null);
}
/** A month's days, newest first; each opens its sheet. */
export function list(y, m) {
  const mo = A.month(S(), y, m), today = keyOf(new Date());
  const box = sheet([h('h2', {}, `Arrival and swipes · ${MONTHS[m - 1]}`),
    mo.days.length ? h('div', { class: 'wn-list' }, mo.days.map(r => h('button', { class: `wn-note ${(r.missIn || r.missOut) && !r.sent ? 'due' : ''}`, onClick: () => { box.close(); setTimeout(() => open(r.key), 350); } }, h('div', { class: 'wn-text' }, h('b', {}, day(r.key)), ` · ${A.line(S(), r.key)}`), r.why ? h('div', { class: 'tiny dim' }, r.why) : null)))
      : h('p', { class: 'small muted' }, 'Nothing written for this month.'),
    A.shiftOf(S(), today) ? h('div', { class: 'row sh-foot' }, h('button', { class: 'btn grow', onClick: () => { box.close(); setTimeout(() => open(today), 350); } }, 'Write today’s times')) : h('div', { class: 'tiny dim', style: { marginTop: '8px' } }, 'To write a day: open it in the Calendar and tap “Arrival and swipes”.')]);
}
