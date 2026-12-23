// Shared helpers: dates (dd/mm/yyyy), ids, DOM.
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const pad2 = (n) => String(n).padStart(2, '0');
/** Hand a file to its owner. An iPhone gets the share sheet (Save to Files, WhatsApp …): a plain download inside an app on its Home
 *  Screen opens a preview with no way back until the app is closed (WebKit bug 290847). Call it straight from a tap. → 'saved' | 'shared' | '' */
export async function saveFile(blob, name) {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && navigator.canShare) {
    for (const [n, type] of [[name, blob.type], ...(/json/.test(blob.type) ? [[`${name}.txt`, 'text/plain']] : [])]) {   // a backup the phone will not share as .json goes as plain text
      const file = new File([blob], n, { type }); if (!navigator.canShare({ files: [file] })) continue;
      try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return ''; break; }
    }
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return 'saved';
}
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// ISO key YYYY-MM-DD in local time
export function keyOf(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
export function fromKey(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
export function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
export function sameDay(a, b) { return keyOf(a) === keyOf(b); }
export function fmtDate(d) { return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`; }
export function fmtDateShort(d) { return `${DAY_SHORT[d.getDay()]} ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`; }
export function fmtTime(d) { return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
export function fmtMin(min) { const h = Math.floor(min / 60) % 24; return `${pad2(h)}:${pad2(min % 60)}`; }
export function fmtDur(min) { const h = Math.floor(min / 60), m = min % 60; return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`; }
export function minsOf(d) { return d.getHours() * 60 + d.getMinutes(); }
export function atMin(dayDate, min) { const x = startOfDay(dayDate); x.setMinutes(min); return x; }
export function monthKey(y, m) { return `${y}-${pad2(m)}`; }
export function relDay(d, today = new Date()) {
  const diff = Math.round((startOfDay(d) - startOfDay(today)) / 86400000);
  if (diff === 0) return 'Today'; if (diff === 1) return 'Tomorrow'; if (diff === -1) return 'Yesterday';
  return fmtDateShort(d);
}

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sv == null) continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    // a text box takes its text as a property: as an attribute it stays empty, so saved text opened as an empty box and the
    // first letter typed replaced it (2.24)
    else if (k === 'value' && /^textarea$/i.test(tag)) el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  // a row that opens something works from the keyboard and reads as a button, like a real <button> (beta T6-01)
  if (attrs?.onClick && !/^(button|a|input|select|textarea|label|summary|option)$/i.test(tag) && !el.hasAttribute('tabindex') && /\b(clickable|dir-item|tw-row|sw-opt|np-who)\b/.test(el.className)) {
    // a row that holds its own buttons (call, WhatsApp) can't be a button itself: its main part is, and a tap there opens the row
    const inner = el.querySelector('button, a[href], input, select, textarea');
    const target = inner ? ([...el.children].find(c => c.classList.contains('grow') && !c.querySelector('button, a[href], input')) || [...el.children].find(c => !c.matches('button, a, input') && !c.querySelector('button, a[href], input'))) : el;
    if (target) {
      target.tabIndex = 0; if (!target.hasAttribute('role')) target.setAttribute('role', 'button');
      target.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === target) { e.preventDefault(); target.click(); } });
    }
  }
  return el;
}
// Only http(s) links from outside data (app status files) may become hrefs
export function safeUrl(u) { if (u == null || String(u).trim() === '') return ''; try { const x = new URL(String(u || ''), location.href); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } }

/** A short message at the bottom. { action: { label, run } } adds one tappable button (Undo, Backup…) and keeps it up longer. */
export function toast(msg, kind = '', { action = null, ms = action ? 6000 : 3200 } = {}) {
  let host = document.getElementById('toasts');
  if (!host) { host = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(host); }
  // one Undo at a time: a newer action replaces an older one, whose snapshot may no longer be true (beta T3-01, T3-02)
  if (action) for (const old of host.querySelectorAll('.toast.act')) old.remove();
  const t = h('div', { class: `toast ${kind} ${action ? 'act' : ''}` }, h('span', { class: 't-msg' }, msg));
  const drop = () => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); };
  if (action) t.append(h('button', { class: 't-btn', type: 'button', onClick: () => { drop(); action.run(); } }, action.label));
  host.append(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(drop, ms);
  return t;
}

export function telLink(mobile) {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (!digits) return null;
  const intl = digits.startsWith('966') ? `+${digits}` : digits.startsWith('0') ? `+966${digits.slice(1)}` : `+966${digits}`;
  return { tel: `tel:${intl}`, wa: `https://wa.me/${intl.replace('+', '')}`, display: intl };
}

/** A name word the rota typed in lower case ("zed") gets its capital back; anything else is left exactly as written. */
export const capName = (w) => typeof w === 'string' && /^[a-z]/.test(w) && w === w.toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w;
/** A site name short enough for a chip: "Upper office clinic 242" → "Upper clinic", "SABIC Compound - Morning Shift" → "SABIC Morning",
 *  "SF shift (13:00–01:00)" → "SF shift"; anything still long is cut at a word, never mid-word. */
export function siteShort(name, max = 20) {
  let t = String(name || '').replace(/\s*\(\d\d:\d\d\s*[–-]\s*\d\d:\d\d\)/, '').replace(/ office clinic(\s+\d+)?/i, ' clinic').replace(/\s+shift$/i, (m, i, all) => /^SF\b/i.test(all) ? m : '').replace(/^SABIC Compound\s*-\s*/i, 'SABIC ').replace(/\s+-\s+/g, ' · ').trim();
  if (t.length > max) { const cut = t.slice(0, max), sp = cut.lastIndexOf(' '); t = (sp >= 8 ? cut.slice(0, sp) : cut).replace(/[\s·&-]+$/, '') + '…'; }
  return t;
}
export function firstName(name) {
  return capName(String(name || '').replace(/^Dr\.?\s*/i, '').split(/\s+/)[0] || name);
}

// Safety net: the DOM prints null/undefined/false as the words "null"/"undefined"/"false" when passed to append(), prepend() or replaceChildren().
// Drop them instead, so `cond ? el : null` is always safe.
if (typeof Element !== 'undefined' && !Element.prototype.__citrusSafe) {
  for (const k of ['append', 'prepend', 'replaceChildren']) { const orig = Element.prototype[k]; Element.prototype[k] = function (...c) { return orig.apply(this, c.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false)); }; }
  Object.defineProperty(Element.prototype, '__citrusSafe', { value: true });
}
