// logoplay.js for opus: made by the logo task from one source. Do not edit it here; ask there for changes.
// Opus, the rota: the page comes closer and the shift hops through the week, day, evening and night, until it stands on today again.
const SCENE = { below: 3, play({ m, E, an, pin, group, add, $, $$, zoom, press }) {
  const T = 2000, page = group([...m.children]), today = $('.g-today'), cells = $$('.g-cells rect'), S = 2.3; if (!today) return 1;
  zoom(page, S, T, .13, .86);
  if (press % 4 === 3) {   // now and then: a page is torn off and the next month lies under it
    const sheet = page.cloneNode(true); page.after(sheet); [...sheet.querySelectorAll('.g-head')].forEach((x) => x.remove()); zoom(sheet, S, T, .13, .86); const w = group(sheet), lid = group($('.g-head').cloneNode(true)); w.after(lid); zoom(lid, S, T, .13, .86); pin(w, 16, 9);
    an(w, [{ transform: 'none', opacity: 1, offset: 0 }, { transform: 'none', opacity: 1, offset: .2 }, { transform: 'translate(1px,3px) skewX(-7deg) rotate(3deg)', opacity: 1, offset: .32 }, { transform: 'translate(34px,26px) rotate(38deg) scale(.8)', opacity: 1, offset: .56 }, { transform: 'translate(62px,54px) rotate(80deg) scale(.6)', opacity: 0, offset: .74 }, { transform: 'translate(62px,54px) rotate(80deg)', opacity: 0, offset: 1 }], T, 0, E.line);
    cells.forEach((c, i) => an(c, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: .34 + i * .06 }, { opacity: 1, offset: .42 + i * .06 }, { opacity: 1, offset: 1 }], T)); pin(today, 16, 21); an(today, [{ transform: 'scale(0)', offset: 0 }, { transform: 'scale(0)', offset: .7, easing: E.back }, { transform: 'none', offset: .82 }, { transform: 'none', offset: 1 }], T); return T;
  }
  const stops = [[-7.5, -6.5], [0, -6.5], [7.5, -6.5], [-7.5, 0], [0, 0], [0, 0]], hue = ['#f7bd3b', '#e4572e', '#4a5a9a', '#f7bd3b', null, null], fr = [{ transform: 'none', offset: 0 }, { transform: 'none', offset: .12, easing: E.out }]; let o = .12;
  stops.slice(0, 5).forEach(([x, y], i) => { const p = i ? stops[i - 1] : [0, 0]; fr.push({ transform: `translate(${(x + p[0]) / 2}px,${Math.min(y, p[1]) - 4}px) scale(1.1,.95)`, offset: +(o + .055).toFixed(3), easing: E.in }, { transform: `translate(${x}px,${y + .5}px) scale(1.18,.72)`, offset: +(o + .11).toFixed(3), easing: E.out }, { transform: `translate(${x}px,${y}px)`, offset: +(o + .135).toFixed(3), easing: E.out }); o += .14; });
  fr.push({ transform: 'none', offset: 1 }); pin(today, 16, 21); an(today, fr, T, 0, E.line);
  cells.forEach((c, i) => { const n = i < 3 ? i : i === 3 ? 3 : -1; if (n < 0) return; const own = c.style.fill, t = .12 + n * .14 + .1; an(c, [{ fill: own, offset: 0 }, { fill: own, offset: t }, { fill: hue[n], offset: t + .02 }, { fill: hue[n], offset: .84 }, { fill: own, offset: 1 }], T, 0, E.line); });
  // a sun crosses the head of the page and is a moon on the other side
  const sky = add('<circle class="su" cx="6.5" cy="6" r="1.7" fill="#f7bd3b"/>', page); an(sky.firstChild, [{ transform: 'translateX(0)', opacity: 0, fill: '#f7bd3b', offset: 0 }, { transform: 'translateX(1px)', opacity: 1, fill: '#f7bd3b', offset: .14 }, { transform: 'translateX(10px)', opacity: 1, fill: '#f58a1f', offset: .45 }, { transform: 'translateX(18px)', opacity: 1, fill: '#fff4dc', offset: .76 }, { transform: 'translateX(19px)', opacity: 0, fill: '#fff4dc', offset: .86 }, { transform: 'translateX(19px)', opacity: 0, fill: '#fff4dc', offset: 1 }], T, 0, E.line);
  return T;
} };

// The moving logo and the way home. One drawing layer over the page: it takes no taps, moves nothing on the page and is gone when it ends.
// In the page: <button data-lp="logo"> round the logo's <svg>, <button data-lp="name"> round the app's name. See README.md.
const EASE = { out: 'cubic-bezier(.2,.8,.2,1)', in: 'cubic-bezier(.6,0,.9,.4)', io: 'cubic-bezier(.45,0,.4,1)', back: 'cubic-bezier(.3,1.5,.5,1)', line: 'linear' };
const NS = 'http://www.w3.org/2000/svg';
const COPY = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'display', 'shape-rendering'];
let opt = {}, now = null, presses = 0;

const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 ? r : null; };
const markOf = (b) => [...b.querySelectorAll('svg')].find((s) => visible(s)) || null;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (({ motion, effects }) => motion === 'off' || effects === 'off')(document.documentElement.dataset) || document.documentElement.classList.contains('nomotion') || !!opt.still?.();
const el = (name, at = {}) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };

/** A copy of the logo that keeps today's colours, whatever theme gave them. */
function copyOf(svg) {
  const g = el('g'); for (const c of svg.childNodes) if (c.nodeType === 1) g.append(c.cloneNode(true));
  const from = [...svg.querySelectorAll('*')], to = [...g.querySelectorAll('*')];
  from.forEach((f, i) => {
    const s = getComputedStyle(f), t = to[i].style, busy = f.getAnimations().length > 0;
    for (const p of COPY) t.setProperty(p, s.getPropertyValue(p));
    if (!busy) { t.opacity = s.opacity; t.strokeDasharray = s.strokeDasharray; }
    t.setProperty('animation', 'none', 'important'); t.setProperty('transition', 'none', 'important');
  });
  return g;
}

export function stopLogo() {
  if (!now) return; const n = now; now = null;
  clearTimeout(n.timer); for (const a of n.anims) { try { a.cancel(); } catch { /* gone */ } }
  n.stage.remove(); delete document.documentElement.dataset.lpOn;
}
/** Where the logo stands now; the layer goes with it. False when it is no longer there or something lies over it. */
function place(first) {
  if (!now) return false; const n = now;
  let b = n.button; if (!b.isConnected) b = n.button = [...document.querySelectorAll('[data-lp="logo"]')].find(visible) || b;
  const svg = b.isConnected && markOf(b), r = svg && svg.getBoundingClientRect(); if (!r) return false;
  const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!first && !(over && b.contains(over))) return false;
  n.cam.setAttribute('transform', `translate(${r.left} ${r.top}) scale(${n.k}) translate(${-n.vb.x} ${-n.vb.y})`); return true;
}

/** While it plays: it follows the bar, and stops when the page is hidden, turned, or something opens over the logo. */
let watching = false;
function watch() {
  if (watching) return; watching = true; const check = () => { if (now && !place()) stopLogo(); };
  addEventListener('scroll', check, { passive: true, capture: true }); addEventListener('click', () => { if (now) requestAnimationFrame(check); }, true);
  addEventListener('resize', stopLogo); addEventListener('pagehide', stopLogo); document.addEventListener('visibilitychange', () => { if (document.hidden) stopLogo(); });
}
/** Plays the logo in this button from its start. A second press starts it again. */
export function playLogo(button = [...document.querySelectorAll('[data-lp="logo"]')].find(visible)) {
  watch(); stopLogo(); const svg = button && markOf(button); if (!svg || document.hidden || !svg.animate) return false;
  if (calm()) { svg.animate({ opacity: [1, 0.55, 1] }, { duration: 260 }); return true; }   // no movement: one short dim says that the press landed
  const r = svg.getBoundingClientRect(), v = svg.viewBox.baseVal, vb = v && v.width ? { x: v.x, y: v.y, w: v.width, h: v.height } : { x: 0, y: 0, w: r.width, h: r.height };
  const k = r.width / vb.w, W = document.documentElement.clientWidth, H = Math.min(innerHeight, Math.round(r.bottom + (SCENE.below ?? 2.4) * r.height));
  const stage = el('svg', { width: W, height: H, 'aria-hidden': 'true', focusable: 'false' });
  stage.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;pointer-events:none;z-index:9999;margin:0;contain:strict;display:block`;
  const cam = el('g'), back = el('g'), m = copyOf(svg), front = el('g'); cam.append(back, m, front); stage.append(cam);
  document.documentElement.append(stage); document.documentElement.dataset.lpOn = '';
  const n = now = { button, stage, cam, k, vb, anims: [], timer: 0 }; place(true);
  const nameEl = [...document.querySelectorAll('[data-lp="name"]')].find(visible), nr = nameEl?.getBoundingClientRect();
  const X = (px) => (px - r.left) / k + vb.x, Y = (px) => (px - r.top) / k + vb.y, hour = new Date().getHours();
  const kit = {
    m, E: EASE, vb, k, press: presses++, hour, night: hour >= 18 || hour < 5,
    box: { l: X(0), t: Y(0), r: X(W), b: Y(H) }, name: nr ? { l: X(nr.left), r: X(nr.right), t: Y(nr.top), b: Y(nr.bottom) } : null,
    $: (s) => m.querySelector(s), $$: (s) => [...m.querySelectorAll(s)],
    /** One movement: one per element and property. at and ms in milliseconds. The easing is for each step between two frames, never for the whole, so an offset is a real moment. */
    an(e, frames, ms, at = 0, ease = EASE.io, more) { const f = Array.isArray(frames) ? frames.map((x) => ({ easing: ease, ...x })) : { easing: ease, ...frames }, a = e.animate(f, { duration: ms, delay: at, fill: 'both', ...more }); n.anims.push(a); return a; },
    pin(e, x, y) { e.style.transformBox = 'view-box'; e.style.transformOrigin = `${x}px ${y}px`; return e; },
    /** A group round these parts, in their place, so that they can move together. */
    group(...parts) { const g = el('g'); parts = parts.flat().filter(Boolean); parts[0].before(g); g.append(...parts); return g; },
    add(html, where = front) { const g = el('g'); g.innerHTML = html; where.append(g); return g; }, back, front,
    /** The logo comes closer and goes back. It stays inside the screen. */
    zoom(e, s, ms, inAt = 0.14, outAt = 0.84) {
      const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2, dx = Math.max(0, X(3) - (cx - vb.w / 2 * s)), dy = Math.max(0, Y(3) - (cy - vb.h / 2 * s)), far = `translate(${dx}px,${dy}px) scale(${s})`;
      kit.pin(e, cx, cy); return kit.an(e, [{ transform: 'none', easing: EASE.out }, { transform: far, offset: inAt }, { transform: far, offset: outAt, easing: EASE.io }, { transform: 'none' }], ms, 0, EASE.line);
    },
  };
  let ms = 0; try { ms = SCENE.play(kit); } catch (err) { console.warn('logo', err); stopLogo(); return false; }   // a drawing that changed never costs the logo
  n.timer = setTimeout(stopLogo, ms + 20); return true;
}

// ---- a quick box on a page (keep: a selector for boxes that stand once on their page, never one that belongs to a card, a person or a question) ----
const typed = new Map(); let held = [], asked = 0;
const sign = (f) => [f.id, f.className, f.placeholder, f.getAttribute('aria-label')].join('|');
function holdTyped() {
  document.activeElement?.blur?.();   // a field that saves when you leave it saves now
  if (opt.keep) for (const [f, v] of typed) if (f.isConnected && f.value === v && v && f.getClientRects().length) held = [...held.filter((x) => x.s !== sign(f)), { s: sign(f), v }];
  typed.clear();
}
function giveBack() {
  if (held.length) for (const f of document.querySelectorAll(opt.keep)) { if (f.value || !f.getClientRects().length) continue; const i = held.findIndex((x) => x.s === sign(f)); if (i < 0) continue; f.value = held.splice(i, 1)[0].v; f.dispatchEvent(new Event('input', { bubbles: true })); }
}

function press(e) {
  const b = e.target.closest?.('[data-lp]');
  if (!b) { if (held.length) setTimeout(giveBack, 80); return; }
  if (b.dataset.lp === 'logo') { playLogo(b); return; }
  if (b.dataset.lp !== 'name') return;
  e.preventDefault(); if (now) stopLogo();
  if (opt.atHome?.()) { (opt.top || (() => scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })))(); return; }
  const open = Date.now() - asked > 6000 && opt.unsaved?.(); if (open) { asked = Date.now(); e.stopImmediatePropagation(); opt.tell?.(open); return; }   // words that only live on this page: say so, a second press leaves
  holdTyped(); opt.home?.();
}
/** home: opens the app's home page. unsaved: a sentence when something typed here would be lost, shown by tell. atHome: true when it is open (then the name goes to its top). still: true when the app's own motion switch is off. */
export function startLogoPlay(o = {}) {
  const again = !!opt.home; opt = o; if (again) return;
  document.addEventListener('click', press, true);
  document.addEventListener('input', (e) => { if (e.isTrusted && opt.keep && e.target.matches?.(opt.keep)) typed.set(e.target, e.target.value); }, true);
  addEventListener('popstate', () => setTimeout(giveBack, 80));
}
