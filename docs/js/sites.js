// How a shift is NAMED on screen: by its place (UPV, LPV, UPO, LPO), not by the rota's code (D1, D2, D3, D4). The place comes
// from this month's own legend through interpretCode (shift.site), so a month that shuffles its codes still reads right, and a
// code whose legend names none of the four places keeps its code. Names only: stored codes, parsing, the calendar, .ics and the
// files other apps read all keep the rota's code. Pure functions, except mark().
import { interpretCode } from './rota-parser.js';
import { zoneOf } from './zones.js';
import { PLACES, placeId } from './sites-id.js';
import { placeKey, icon, hasIcon } from './places.js';

export { PLACES, placeId };
/** The place of a worked rota shift, or ''. Overtime has its own places (zones.js). */
export const placeOf = (sh) => sh && sh.kind === 'work' && !sh.field ? placeId(sh.site) : '';
/** Where Day / Night is said or drawn beside it: "UPV", an overtime place ("Hessn"), else the code. */
export const siteName = (code, sh) => placeOf(sh) || (sh?.field && sh.place ? zoneOf(sh).short : '') || String(code || '');
const WORD = { N: ' night', E: ' evening' };
/** On its own in a sentence: "UPV", "UPV night", "UPV evening", else the code. */
export const shiftName = (code, sh) => { const p = placeOf(sh); return p ? p + (WORD[sh.type] || '') : siteName(code, sh); };
/** The same for a bare code of a rota (a correction, a colleague's day). */
export const codeName = (code, rota) => shiftName(code, interpretCode(code, rota?.legend || {}, rota?.unitKind || 'gp'));
/** The GP rota that covers a day, to read a bare code of that day. */
export const gpOf = (s, date) => Object.values(s?.rotas || {}).find(r => r.unitKind === 'gp' && r.year === date.getFullYear() && r.month === date.getMonth() + 1) || null;
export const codeNameOn = (s, date, code) => codeName(code, gpOf(s, date));
/** 'N' | 'E' | '' : the small moon or low sun a tile needs, because UPV alone no longer says which shift it is. */
export const markOf = (sh) => placeOf(sh) && WORD[sh.type] ? sh.type : '';
/** The moon / low sun itself, drawn in the text's own colour (css .mk). Decoration: every tile also has the words in its label. */
export function mark(sh) { const m = markOf(sh); if (!m) return null; const i = document.createElement('i'); i.className = `mk mk-${m}`; i.setAttribute('aria-hidden', 'true'); return i; }
/** The part of the day a worked shift belongs to: 'Day' | 'Eve' | 'Night' | ''. The rota's own D / N / E first, else its hours. */
export function partOf(sh) {
  if (sh?.kind !== 'work') return ''; const w = { D: 'Day', E: 'Eve', N: 'Night' }[sh.type]; if (w && !sh.field) return w;
  if (!sh.hours) return ''; const a = sh.hours.start; return a >= 1080 || a < 240 ? 'Night' : a >= 720 ? 'Eve' : 'Day';
}
/** "10–22", "18:30–06": the hours as short as a tile needs; '' when the rota gives none. */
export function hoursOf(sh) { const f = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''}`; return sh?.kind === 'work' && sh.hours ? `${f(sh.hours.start)}–${f(sh.hours.end)}` : ''; }
/** What a day tile holds for a rota shift: the place's picture over its short name, with the moon or low sun; just the name when Opus has no picture. */
export function siteTile(name, sh, size = 18) { const k = placeKey(sh), pic = hasIcon(k) ? icon(k, size) : null, b = document.createElement('b'), a = document.createElement('span'); a.className = 'zt'; b.textContent = name; if (name.length > 4) b.className = 'long'; a.append(...[pic, b, mark(sh)].filter(Boolean)); return a; }
