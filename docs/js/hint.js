// The small "?" that keeps a card short: the card shows its headline, its number and its date, and the sentences that explain
// them wait behind a round button. One component for the whole app, so every "?" looks and behaves the same in every look.
//   · a press opens it, another press (or a press anywhere else, or Escape) closes it
//   · with a mouse it also opens while the pointer rests on it, and with a keyboard when the button takes focus
//   · a screen reader hears the words when it opens (aria-live) and the button says whether it is open (aria-expanded)
// Deadlines, warnings, anything over a limit and errors never go in here: those stay on the card.
import { h } from './util.js';
import { ico } from './icons.js';

let open = null, seq = 0;
const canHover = () => { try { return matchMedia('(hover: hover) and (pointer: fine)').matches; } catch { return false; } };

/** Close the open "?" (the app calls this before it redraws a view). */
export function closeHints() { if (!open) return; const o = open; open = null; clearTimeout(o.timer); o.pop.remove(); o.btn.setAttribute('aria-expanded', 'false'); }

function place(btn, pop) {
  const r = btn.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight, gap = 8, w = Math.min(340, vw - 24);
  pop.style.width = `${w}px`; pop.style.maxHeight = '';
  const below = vh - r.bottom - gap - 12, above = r.top - gap - 12, need = pop.offsetHeight, up = need > below && above > below;
  pop.style.maxHeight = `${Math.max(120, Math.min(up ? above : below, vh * 0.7))}px`;
  const left = Math.max(12, Math.min(vw - w - 12, r.left + r.width / 2 - w / 2)), ph = pop.offsetHeight;
  const fixed = pop.classList.contains('in-sheet'), sx = fixed ? 0 : window.scrollX, sy = fixed ? 0 : window.scrollY;
  pop.style.left = `${left + sx}px`;
  pop.style.top = `${(up ? Math.max(12, r.top - gap - ph) : r.bottom + gap) + sy}px`;
  pop.style.setProperty('--tip-x', `${Math.max(14, Math.min(w - 14, r.left + r.width / 2 - left))}px`);
  pop.classList.toggle('up', up);
}
function show(btn, label, body, pinned) {
  if (open?.btn === btn) { if (pinned) open.pinned = true; return; }
  closeHints();
  const kids = typeof body === 'function' ? body() : body;
  const pop = h('div', { class: 'hint-pop', id: btn.getAttribute('aria-controls'), role: 'note', 'aria-live': 'polite', 'aria-label': label },
    ...[kids].flat(Infinity).filter(x => x != null && x !== false).map(k => typeof k === 'string' ? h('p', {}, k) : k));
  // a sheet is a modal dialog: the words have to sit inside it, or its focus trap and its backdrop would hide them from a keyboard
  (btn.closest('.sheet-bg') || document.body).append(pop);
  if (btn.closest('.sheet-bg')) pop.classList.add('in-sheet');
  btn.setAttribute('aria-expanded', 'true');
  open = { btn, pop, pinned, timer: 0 };
  place(btn, pop);
  pop.addEventListener('mouseenter', () => clearTimeout(open?.timer));
  pop.addEventListener('mouseleave', () => leave(btn));
}
function leave(btn) { if (open?.btn !== btn || open.pinned) return; clearTimeout(open.timer); open.timer = setTimeout(() => { if (open?.btn === btn && !open.pinned) closeHints(); }, 220); }

/**
 * A "?" button. `label` names what it explains ("About overtime hours"); `body` is a string, a node, a list of them, or a
 * function that builds them when it opens. `opts.sheet` is for a long answer (a list of codes): the press opens that instead.
 */
export function hint(label, body, opts = {}) {
  const id = `hint-${++seq}`;
  const btn = h('button', { type: 'button', class: `hint ${opts.cls || ''}`, 'aria-label': label, 'aria-expanded': 'false', ...(opts.sheet ? { 'aria-haspopup': 'dialog' } : { 'aria-controls': id }), title: opts.sheet ? label : undefined }, ico('help', 18) || '?');
  if (opts.sheet) { btn.addEventListener('click', (e) => { e.stopPropagation(); closeHints(); opts.sheet(); }); return btn; }
  let byTouch = false;
  btn.addEventListener('pointerdown', (e) => { byTouch = e.pointerType !== 'mouse'; });
  btn.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); if (open?.btn === btn && open.pinned) closeHints(); else show(btn, label, body, true); });
  btn.addEventListener('mouseenter', () => { if (canHover()) show(btn, label, body, false); });
  btn.addEventListener('mouseleave', () => leave(btn));
  btn.addEventListener('focus', () => { let kb = false; try { kb = btn.matches(':focus-visible'); } catch {} if (kb && !byTouch) show(btn, label, body, false); });
  btn.addEventListener('blur', () => { if (open?.btn === btn && !open.pinned) closeHints(); });
  return btn;
}
/** A headline with its "?" beside it: `titled('Overtime', 'About overtime', '…')`. */
export const hinted = (words, label, body, opts) => h('span', { class: 'hinted' }, ...[words].flat(), hint(label, body, opts));

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => { if (open && !open.pop.contains(e.target) && !open.btn.contains(e.target)) closeHints(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { const b = open.btn; closeHints(); e.stopPropagation(); e.preventDefault(); try { b.focus({ preventScroll: true }); } catch {} } }, true);
  // the words belong to the button: when the page under them moves (not the words themselves), they go
  document.addEventListener('scroll', (e) => { if (open && e.target !== open.pop && !(e.target instanceof Node && open.pop.contains(e.target))) { if (open.pop.classList.contains('in-sheet') || e.target !== document) closeHints(); } }, true);
  addEventListener('resize', closeHints); addEventListener('hashchange', closeHints);
}
