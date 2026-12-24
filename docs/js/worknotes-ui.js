// Work notes on screen (2.26): the card in Month, the list, one note's sheet, the question "does this still hold?", and taking a
// file of notes in. Every word shown comes from state.workNotes (worknotes.js): none of it is written here.
import * as W from './worknotes.js';
import { dial } from './kit.js';
import { ico } from './icons.js';
import { h, toast, keyOf, fromKey, fmtDateShort, uid } from './util.js';

let S, update, sheet, render;
export function initWorkNotes(x) { ({ S, update, sheet, render } = x); }
const day = (k) => (k ? fmtDateShort(fromKey(k)) + (k.slice(0, 4) === String(new Date().getFullYear()) ? '' : `/${k.slice(0, 4)}`) : '');   // another year is said
const field = (label, input) => h('div', { class: 'field' }, h('label', {}, label), input);
/** "Dr Sample, 12 Dec · until 31 Dec" */
function byLine(n, now = new Date()) {
  const today = keyOf(now), who = [n.from, n.said ? day(n.said) : ''].filter(Boolean).join(', ');
  const till = !n.until ? '' : n.until < today ? ((n.checked || '') > n.until ? '' : `was until ${day(n.until)}: still true?`) : `until ${day(n.until)}`;
  return [who, till].filter(Boolean).join(' · ');
}
/** The people of a note (2.37), under it: a tap calls, or opens WhatsApp where the number has it. */
function peopleRows(n) {
  if (!n.people?.length) return null;
  return h('div', { class: 'wn-people' }, n.people.map(p => { const d = p.phone ? dial(p.phone) : null; return h('div', { class: 'kit-row' },
    h('div', { class: 'grow kit-who' }, h('div', { class: 'kit-name', dir: 'auto' }, p.name), h('div', { class: 'tiny dim', dir: 'auto' }, [p.role, d ? d.show : 'no number'].filter(Boolean).join(' · '))),
    d?.wa ? h('a', { class: 'kit-wa', href: d.wa, target: '_blank', rel: 'noopener', 'aria-label': `WhatsApp ${p.name}` }, 'WhatsApp') : null,
    d ? h('a', { class: 'kit-call', href: d.tel, 'aria-label': `Call ${p.name}, ${d.show}` }, 'Call') : null); }));
}
const isDue = (n, now = new Date()) => !!n.until && n.until < keyOf(now) && (n.checked || '') <= n.until;

/** The card in Month: how many notes, by topic, and the ones to look at again. null when there is nothing to show. */
export function card({ owner = false } = {}) {
  const s = S(), n = W.count(s); if (!n && !owner) return null;
  const due = W.due(s), tp = W.topics(s);
  return h('div', { class: 'card wn-card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Work notes'), h('button', { class: 'btn sm', onClick: () => openList() }, n ? 'Open' : 'Add')),
    n ? h('div', { class: 'chips wn-topics' }, tp.map(([t, c]) => h('button', { class: 'chip', onClick: () => openList(t) }, `${t} ${c}`))) : h('div', { class: 'small muted' }, 'Rules and facts from work that you want at hand: who to ask, how leave and swaps go, the bus. Each one can be changed or removed.'),
    due.length ? h('div', { class: 'small wn-due' }, `${due.length} to look at again: ${due.length === 1 ? 'its' : 'their'} date has passed`) : null);
}
/** For "Needs you" on Today: the note that has waited longest past its date, or null. */
export function need(now = new Date()) {
  const d = W.due(S(), now).sort((a, b) => a.until.localeCompare(b.until))[0]; if (!d) return null;
  return { text: 'Does this note still hold?', sub: `${d.topic}: ${d.text.replace(/\s+/g, ' ').slice(0, 70)}${d.text.length > 70 ? '…' : ''}`, run: () => askSheet(d.id) };
}
/** For the search box: [{ label, meta, run }] */
export function search(q) { return W.search(S(), q).slice(0, 6).map(n => ({ label: n.text.replace(/\s+/g, ' ').slice(0, 60), meta: `work note · ${n.topic}`, run: () => openList(n.topic, n.id) })); }

// ───────── the list
export function openList(topic = '', focusId = '') {
  let pick = topic, q = '';
  const body = h('div', { class: 'wn-list' }), bar = h('div', { class: 'chips wn-pick', role: 'group', 'aria-label': 'Topic' });
  const find = h('input', { type: 'search', placeholder: 'Search your notes', 'aria-label': 'Search your notes', 'data-nodirty': '1', onInput: (e) => { q = e.target.value.trim(); draw(); } });
  const { close, box } = sheet([h('h2', {}, 'Work notes'), find, bar, body,
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { close(); editSheet('', pick); } }, ico('plus'), 'Add a note'), h('button', { class: 'btn', onClick: () => { close(); fileSheet(); } }, 'Add from a file'))]);
  function draw() {
    const s = S(), now = new Date(), every = W.all(s), tp = W.topics(s);
    if (pick && !tp.some(([t]) => t === pick)) pick = '';
    bar.replaceChildren(...(tp.length > 1 ? [['', `All ${every.length}`], ...tp.map(([t, c]) => [t, `${t} ${c}`])].map(([t, l]) => h('button', { class: `chip ${pick === t ? 'active' : ''}`, 'aria-pressed': String(pick === t), onClick: () => { pick = t; draw(); } }, l)) : []));
    find.hidden = every.length < 6;
    const list = (q ? W.search(s, q) : every).filter(n => !pick || n.topic === pick); let last = '';
    body.replaceChildren(...(list.length ? list.flatMap(n => { const head = n.topic !== last && !pick ? [h('h3', { class: 'wn-topic' }, n.topic)] : []; last = n.topic;
      return [...head, h('div', { class: 'wn-item' }, h('button', { class: `wn-note ${isDue(n, now) ? 'due' : ''}`, 'data-id': n.id, onClick: () => { close(); (isDue(n, now) ? askSheet : editSheet)(n.id); } }, h('div', { class: 'wn-text' }, n.text), byLine(n, now) ? h('div', { class: `tiny ${isDue(n, now) ? 'wn-due' : 'dim'}` }, byLine(n, now)) : null), peopleRows(n))]; })
      : [h('div', { class: 'small muted wn-empty' }, every.length ? 'No note has these words.' : 'No notes yet. Add one, or add a file of notes.')]));
  }
  draw();
  if (focusId) setTimeout(() => { const el = [...box.querySelectorAll('.wn-note')].find(e => e.dataset.id === focusId); el?.scrollIntoView({ block: 'center' }); el?.classList.add('found'); }, 60);
}

// ───────── one note
export function editSheet(id = '', topic = '') {
  const cur = id ? W.all(S()).find(n => n.id === id) : null, v = { topic: cur?.topic || topic || 'Other', text: cur?.text || '', from: cur?.from || '', said: cur?.said || (cur ? '' : keyOf(new Date())), until: cur?.until || '' }; let ppl = W.peopleLines(cur?.people);
  const err = h('div', { class: 'tiny field-err', 'aria-live': 'polite' });
  const I = (k, a = {}) => h('input', { value: v[k], onInput: (e) => { v[k] = e.target.value; }, ...a });
  const topics = [...new Set([...W.TOPICS, ...W.topics(S()).map(([t]) => t), v.topic])], listId = `wn-t-${uid()}`;
  const { close } = sheet([h('h2', {}, cur ? 'Edit note' : 'Add a note'),
    field('Note', h('textarea', { rows: 4, maxlength: 1200, class: 'wn-box', value: v.text, placeholder: 'What you want to remember, in your own words', onInput: (e) => { v.text = e.target.value; err.textContent = ''; } })),
    field('People to call (optional)', h('textarea', { rows: ppl ? Math.min(8, ppl.split('\n').length + 1) : 2, class: 'wn-box wn-ppl', dir: 'auto', value: ppl, placeholder: 'Name, role, number: one person on each line', onInput: (e) => { ppl = e.target.value; } })),
    h('div', { class: 'row wrap cr-fields' }, field('Topic', h('input', { value: v.topic, list: listId, maxlength: 30, onInput: (e) => { v.topic = e.target.value; } })), field('Who said it', I('from', { maxlength: 60, placeholder: 'optional' }))),
    h('datalist', { id: listId }, topics.map(t => h('option', { value: t }))),
    h('div', { class: 'row wrap cr-fields' }, field('Said on', I('said', { type: 'date' })), field('Holds until (optional)', I('until', { type: 'date' }))),
    h('div', { class: 'tiny dim' }, 'With a "holds until" day, Opus asks you after that day whether the note is still true.'), err,
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => {
      if (!v.text.trim()) { err.textContent = 'Write the note first.'; return; }
      const nid = id || `n-${uid()}`; update(s => W.put(s, nid, { ...v, people: W.readPeople(ppl), checked: v.until && v.until >= keyOf(new Date()) ? '' : keyOf(new Date()) })); close(); toast(cur ? 'Note changed' : 'Note added', 'ok'); openList(v.topic.trim() || 'Other', nid);
    } }, 'Save'), cur ? h('button', { class: 'btn danger', onClick: () => { const before = S(); update(s => W.remove(s, id)); close(); toast('Note removed', 'ok', { action: { label: 'Undo', run: () => update(s => W.put(s, id, before.workNotes[id])) } }); } }, 'Remove') : null)]);
}
/** The date of a note has passed: does it still hold? */
export function askSheet(id) {
  const n = W.all(S()).find(x => x.id === id); if (!n) return; let until = '';
  const { close } = sheet([h('h2', {}, 'Does this still hold?'), h('div', { class: 'card wn-quote' }, h('div', { class: 'tiny dim' }, n.topic), h('div', { class: 'wn-text' }, n.text), h('div', { class: 'tiny dim' }, [n.from, n.said ? day(n.said) : '', `was until ${day(n.until)}`].filter(Boolean).join(' · '))),
    field('If it does, until when? (leave empty for no date)', h('input', { type: 'date', onInput: (e) => { until = e.target.value; } })),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { update(s => W.keep(s, id, until)); close(); toast('Kept', 'ok'); } }, 'It still holds'),
      h('button', { class: 'btn', onClick: () => { close(); editSheet(id); } }, 'Change it'),
      h('button', { class: 'btn danger', onClick: () => { const before = S(); update(s => W.remove(s, id)); close(); toast('Note removed', 'ok', { action: { label: 'Undo', run: () => update(s => W.put(s, id, before.workNotes[id])) } }); } }, 'Remove'))]);
}

// ───────── a file of notes
export function offer(raw) { const p = W.pending(S(), raw); if (!p) return null; const v = W.preview(S(), p), n = v.add + v.change; return { pack: p, what: `${n} note${n === 1 ? '' : 's'}${v.change ? `, ${v.change} of them changed` : ''}${v.keep ? `. ${v.keep} you changed or removed yourself stay as they are` : ''}` }; }
export function dismiss(pack) { update(s => ({ ...s, inboxLog: { ...(s.inboxLog || {}), [W.fileRef(pack)]: { status: 'dismissed', at: Date.now(), type: 'wnotes' } } })); }
export function take(pack) {
  const before = S(), r = W.apply(before, pack); update(() => r.state);
  toast(r.added || r.updated ? `${r.added + r.updated} work note${r.added + r.updated === 1 ? '' : 's'} added${r.kept ? `. ${r.kept} you changed yourself stayed as they were` : ''}` : 'You already have all of these', 'ok',
    { action: { label: 'Undo', run: () => update(s => ({ ...s, workNotes: before.workNotes || {}, inboxLog: before.inboxLog || {}, deleted: before.deleted || {} })) } });
  openList();
}
function fileSheet() {
  const err = h('div', { class: 'tiny field-err', 'aria-live': 'polite' }), text = h('textarea', { rows: 5, placeholder: 'or paste the file’s text here', 'aria-label': 'Work notes text', 'data-nodirty': '1' });
  const use = (raw) => { const p = W.readFile(raw); if (p.error) { err.textContent = p.error; return; } close(); take(p); };
  const inp = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onChange: async (e) => { const f = e.target.files[0]; if (f) use(await f.text()); } });
  const { close } = sheet([h('h2', {}, 'Add a file of notes'), h('p', { class: 'small muted' }, 'A work notes file adds its notes to yours. A note you changed or removed yourself stays as you left it.'), inp,
    h('button', { class: 'btn primary', onClick: () => inp.click() }, 'Pick the file'), text, err, h('div', { class: 'row sh-foot' }, h('button', { class: 'btn grow', onClick: () => use(text.value) }, 'Add the pasted text'))]);
}
