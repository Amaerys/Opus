// How an overtime place is NAMED and DRAWN on screen (pure, except zoneTile). The overtime sheet's codes ("QD") were made for people
// who do not work in Qiddiyah, so a tile shows the place itself: a small picture and a short real name. Read from the place and clinic
// words, never from the code, so a sheet that gives a code to another place still reads right. Codes stay in the data, the search,
// the calendar, .ics and the files other apps read; a place this list does not know keeps a short place name, or its code.
// Pictures: places.js.
import { icon } from './places.js';
const Z = (id, re, short, icon, name = '') => ({ id, re, short, icon, name });
const ZONES = [
  Z('hessn', /al\s*-?\s*hess?n|hisn|\bhusn/i, 'Hessn', 'fort', 'Alhessn'),
  Z('world', /blvd\s*world|boulevard\s*world/i, 'World', 'globe'),
  Z('city', /blvd\s*city|boulevard\s*city/i, 'City', 'city'),
  Z('bujairi', /bujairi/i, 'Bujairi', 'bujairi'), Z('turaif', /turaif/i, 'Turaif', 'turaif'), Z('zallal', /zallal/i, 'Zallal', 'cup'),
  Z('zoo', /\bzoo\b/i, 'Zoo', 'paw'), Z('groves', /groo?ves/i, 'Grooves', 'grove'), Z('dera', /winter\s*dera|\bdeera/i, 'Dera', 'snow'),
  Z('slap', /power\s*slap/i, 'Slap', 'hand'), Z('boxing', /boxing/i, 'Boxing', 'glove'), Z('ufc', /\bufc\b/i, 'UFC', 'octagon'),
];
const CLINIC = /^(Egypt|America|Sham)$/i;   // the countries inside BLVD World are where you really stand
/** An overtime shift → { short: what fits a tile, name: the title, sub: the smaller line, icon }. Never empty: at worst the code. */
export function zoneOf(sh) {
  const place = String(sh?.place || '').trim(), clinic = String(sh?.clinic || '').trim(), code = String(sh?.code || '').trim(), t = `${place} ${clinic}`, z = place ? ZONES.find(x => x.re.test(t)) : null;
  if (z?.name) return { id: z.id, short: z.short, name: z.name, sub: z.re.test(place) ? clinic : place, icon: z.icon };
  const short = z ? (CLINIC.test(clinic) ? clinic : z.short) : place && place !== code && place.length <= 7 ? place : code;
  return { id: z?.id || '', short, name: place || code, sub: clinic, icon: z?.icon || '' };
}
/** "Overtime · Alhessn", "Overtime · BLVD World · Egypt": one line for a list or a sentence. */
export const zoneLabel = (sh) => { const z = zoneOf(sh); return ['Overtime', z.name, z.id === 'hessn' ? '' : z.sub].filter(Boolean).join(' · '); };
/** "Alhessn, Qeddiyah": the full place, for a screen reader and a heading. */
export const zoneFull = (sh) => { const z = zoneOf(sh); return [z.name, z.sub].filter(Boolean).join(', '); };

/** The picture of an overtime place (drawn in places.js, in the same style as the rota's own places). */
export const zoneIcon = icon;
/** What an overtime tile holds: the picture over the short name (the tile's own label says it in words). */
export function zoneTile(sh) { const z = zoneOf(sh), a = document.createElement('span'); a.className = 'zt'; const i = zoneIcon(z.icon); if (i) a.append(i); const b = document.createElement('b'); b.className = z.short.length > 5 ? 'long' : ''; b.textContent = z.short; a.append(b); return a; }
