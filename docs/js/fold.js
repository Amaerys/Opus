// The folded corner of a card is a button (2.23): press it and the card shrinks to its title, press again and it opens.
// "To its title" is meant literally (2.24): only the title itself stays, wherever it sits in the card. A card that keeps its title
// in a row beside its text and a button (Last schedule update) used to keep that whole row, so nothing shrank.
// Which cards were left closed is remembered on this device (never synced: it is how this screen is arranged, not data).
// A closed card still shows what must not be missed: a deadline coming up, a warning, anything over a limit, an error.
// The Silver look draws no folded corner, so there the same button is a small chevron in the same corner.
import { h } from './util.js';

const KEY = 'mandarin.folded';
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } };
const save = (set) => { try { localStorage.setItem(KEY, JSON.stringify([...set].slice(-80))); } catch {} };
// the cards that carry the corner: the top-level ones of a screen (the same list the corner's own style uses)
const CARDS = ':scope > .card, :scope .cols > div > .card, :scope .grid3 > div > .card, :scope .col3 > div > .card, :scope .win-in > .card, :scope .win-in > div > .card';
// what stays in view on a closed card
const MUST = '.ny-t, .rc-card.new .row .small, .lw-flag.bad, .lw-flag.warn, .cr-key.soon, .chip.lw-warn, .cal-note.warn, .wn-due, .late, .err, [role="alert"]';
const titleOf = (card) => card.querySelector(':scope > .title, :scope > .row > .title, :scope > .row > .grow > .title, :scope > .grow > .title');
const words = (el) => { const c = el.cloneNode(true); c.querySelectorAll('.hint, button, .chip').forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
// one name per card and screen; a month or a number in the title ("December in numbers") must not make it a new card every month
const idOf = (view, title) => `${view}:${title.toLowerCase().replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b|\d+/g, '').replace(/[^a-z]+/g, ' ').trim()}`;

function paint(card, shut, name) {
  card.classList.toggle('folded', shut);
  const b = card.querySelector(':scope > .fold-btn'); b.setAttribute('aria-expanded', String(!shut)); b.setAttribute('aria-label', `${shut ? 'Open' : 'Minimize'} ${name}`); b.title = shut ? 'Open' : 'Minimize';
  card.querySelector(':scope > .fold-must')?.remove();
  if (!shut) return;
  // what must not be missed stays, one line each and three at most, so a closed card is still clearly a closed card (2.24: four
  // long warnings kept "Saudi labour law check" 245 px tall when closed)
  const all = [...card.querySelectorAll(MUST)].filter(e => !e.closest('.fold-must')).map(e => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean), must = all.length > 3 ? [...all.slice(0, 2), `and ${all.length - 2} more: open the card`] : all;
  if (must.length) card.append(h('div', { class: 'fold-must', role: 'status' }, ...must.map(t => h('div', { title: t }, t))));
}
/** Give every titled top-level card of a screen its fold button, and close the ones that were left closed. */
export function applyFolds(viewEl, view) {
  if (!viewEl) return; const shut = load();
  for (const card of viewEl.querySelectorAll(CARDS)) {
    if (card.classList.contains('hero') || card.classList.contains('wt') || card.querySelector(':scope > .fold-btn')) continue;
    const t = titleOf(card); if (!t) continue; const name = words(t); if (!name) continue; const id = idOf(view, name);
    // the title keeps its place; everything beside it, at every level between it and the card, is what closes
    t.classList.add('fold-title'); for (let n = t.parentElement; n && n !== card; n = n.parentElement) n.classList.add('fold-path');
    const btn = h('button', { type: 'button', class: 'fold-btn', onClick: (e) => { e.stopPropagation(); const s = load(), now = !card.classList.contains('folded'); now ? s.add(id) : s.delete(id); save(s); paint(card, now, name); } }, h('i', { 'aria-hidden': 'true' }));
    card.append(btn); card.classList.add('can-fold'); paint(card, shut.has(id), name);
  }
}
