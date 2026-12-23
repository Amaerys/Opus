// Small line icons for buttons, drawn like the tab bar's: 24 × 24, one stroke, no fill, the colour of the text beside them.
// A button says what it does in words; the icon only helps the eye find it. So every icon is aria-hidden.
import { signSvg } from './seventies.js';
const NS = 'http://www.w3.org/2000/svg', el = (t, a, ...kids) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...kids); return e; };

const D = {
  file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  download: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4',
  image: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 16l5-5 4 4 3-3 6 6M15.5 8.5h.01',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  zoom: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4M8 11h6M11 8v6',
  leave: 'M12 21V11M12 11c0-4 3-7 8-7 0 4-3 7-8 7zM12 11c0-4-3-7-8-7 0 4 3 7 8 7zM5 21h14',
  cloud: 'M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1 0 8.5zM12 11v5M9.5 13.5L12 16l2.5-2.5',
  sync: 'M20 11a8 8 0 0 0-14.5-4.500L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.500L20 16M20 20v-4h-4',
  undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3',
  check: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2 2 4-4',
  phone: 'M6 3h3l2 5-2.5 1.500a11 11 0 0 0 6 6L16 13l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z',
  chat: 'M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  camera: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  spark: 'M12 3l2.2 5.800L20 11l-5.8 2.200L12 19l-2.2-5.800L4 11l5.8-2.200z',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12a7 7 0 0 0-.1-1.200l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.1-1.200L14 3h-4l-.5 2.700a7 7 0 0 0-2.1 1.200l-2.3-1-2 3.4 2 1.500a7 7 0 0 0 0 2.400l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.1 1.200L10 21h4l.5-2.700a7 7 0 0 0 2.1-1.200l2.3 1 2-3.4-2-1.500A7 7 0 0 0 19 12z',
  list: 'M9 4h6v3H9zM9 5.500H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.500a1 1 0 0 0-1-1h-3M9 12h6M9 16h4',
  apps: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  open: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  pin: 'M12 21s7-6.2 7-11.500A7 7 0 0 0 5 9.500C5 14.8 12 21 12 21zM12 7.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  swap: 'M7 4L3 8l4 4M3 8h13M17 12l4 4-4 4M21 16H8',
  note: 'M5 4h14a1 1 0 0 1 1 1v10l-5 5H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM15 20v-5h5M8 9h8M8 13h4',
  people: 'M9 4.500a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20a6.5 6.5 0 0 1 13 0M17 6.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM15.5 14.500a5 5 0 0 1 6 5',
  plus: 'M12 5v14M5 12h14',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.500a2.5 2.5 0 1 1 3.7 2.200c-.8.5-1.2 1-1.2 1.800M12 17h.01',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8z',
  share: 'M12 15V3M8 7l4-4 4 4M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2',
};
export const hasIco = (name) => Object.hasOwn(D, name);
/** A line icon as an inline SVG, or null for a name Opus has no drawing for. */
export function ico(name, size = 17) {
  if (!hasIco(name)) return null;
  return el('svg', { viewBox: '0 0 24 24', width: size, height: size, class: `ic ic-${name}`, 'aria-hidden': 'true', focusable: 'false' }, el('path', { d: D[name] }));
}
/** A drawn picture (docs/js/seventies.js) as an element: `key` is a picture's name ('mood-4', 'star', 'moon') or a saved emoji,
 *  which is shown through the art's own map and never rewritten. Beside words it is hidden from screen readers; a picture that
 *  stands alone gets `label`. Only for the screen: text that leaves it (calendar, notifications, shared text) holds no picture. */
export function art(key, { size = 24, label = '', cls = '' } = {}) {
  const box = document.createElement('span'); box.innerHTML = signSvg(key, { size, label, cls }); return box.firstChild;
}
/** Icon then words: what a button holds. */
export const iw = (name, ...words) => [ico(name), ...words];
