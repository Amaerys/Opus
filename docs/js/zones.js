// How an overtime place is NAMED and DRAWN on screen (pure, except zoneIcon). The overtime sheet's codes ("QD") were made for people
// who do not work in Qiddiyah, so a tile shows the place itself: a small picture and a short real name. Read from the place and clinic
// words, never from the code, so a sheet that gives a code to another place still reads right. Codes stay in the data, the search,
// the calendar, .ics and the files other apps read; a place this list does not know keeps a short place name, or its code.
// Pictures are simple shapes drawn for Opus: no logos, no brands.
const Z = (id, re, short, icon, name = '') => ({ id, re, short, icon, name });
const ZONES = [
  Z('hessn', /al\s*-?\s*hess?n|hisn|\bhusn/i, 'Hessn', 'fort', 'Alhessn'),
  Z('world', /blvd\s*world|boulevard\s*world/i, 'World', 'globe'),
  Z('city', /blvd\s*city|boulevard\s*city/i, 'City', 'city'),
  Z('bujairi', /bujairi/i, 'Bujairi', 'palm'), Z('turaif', /turaif/i, 'Turaif', 'palace'), Z('zallal', /zallal/i, 'Zallal', 'cup'),
  Z('zoo', /\bzoo\b/i, 'Zoo', 'paw'), Z('groves', /groo?ves/i, 'Grooves', 'tree'), Z('dera', /winter\s*dera|\bdeera/i, 'Dera', 'snow'),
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

// 24 × 24, one colour, holes by even-odd: they stay readable at 14 px
const D = {
  // a Najdi fort: a tapering round tower and a lower wall, stepped teeth on both, a gate and slit windows
  fort: 'M3.6 22L4.7 8.6V4.6L5.9 2.6 7.1 4.6 8.3 2.6 9.5 4.6 10.7 2.6 11.9 4.6V8.6L12.2 12 13.1 10.4 14.5 12.2 15.9 10.4 17.3 12.2 18.7 10.4 20.1 12.2 21.2 10.4 22 12V22H18.4V18.2A1.9 1.9 0 0 0 14.6 18.2V22ZM7.5 8.4V11.6H9.1V8.4ZM7.3 14.2V17.4H8.9V14.2Z',
  palace: 'M2 22V10H4V8H6V6H9V8H11V10H13V4H15V2H19V4H21V22H14V18H11V22ZM5 12.5V14.5H7V12.5ZM8.5 12.5V14.5H10.5V12.5ZM16 6.5V9H18V6.5ZM16 12V14.5H18V12Z',
  city: 'M2 22V11H8V22ZM9.2 22V3H15V22ZM16.2 22V8H22V22ZM4 13V15H6V13ZM4 17V19H6V17ZM11.2 6V8H13V6ZM11.2 10V12H13V10ZM11.2 14V16H13V14ZM18.2 11V13H20V11ZM18.2 15V17H20V15Z',
  globe: 'M12 2A10 10 0 1 0 12 22 10 10 0 1 0 12 2ZM11 4.4V11H8.1C8.3 8 9.4 5.6 11 4.4ZM13 4.4C14.6 5.6 15.7 8 15.9 11H13ZM7.6 5.4C6.8 7 6.2 8.900 6.100 11H4.100A8 8 0 0 1 7.600 5.400ZM16.400 5.400A8 8 0 0 1 19.900 11H17.900C17.800 8.900 17.200 7 16.400 5.400ZM4.100 13H6.100C6.200 15.100 6.800 17 7.600 18.600A8 8 0 0 1 4.100 13ZM8.100 13H11V19.600C9.400 18.400 8.300 16 8.100 13ZM13 13H15.900C15.700 16 14.600 18.400 13 19.600ZM17.900 13H19.900A8 8 0 0 1 16.400 18.600C17.200 17 17.800 15.100 17.900 13Z',
  palm: 'M11 22C11.6 17.500 11.700 13.500 11.200 9.800 9 10 7.200 11.400 6 14 4.800 10.800 6.200 8.200 9 7.600 6.800 6.600 4.400 7 2 8.800 3 5 6.600 3.600 10 5.300 10.200 3.900 11.500 2.500 13.500 2 13.300 3.200 13.400 4.200 13.800 5 17.200 3 21 4.600 22 8.200 19.600 6.600 17.300 6.500 15.300 7.500 18.200 8.300 19.400 11 18 14 16.900 11.700 15.600 10.300 13.700 9.800 14.300 13.800 14.300 17.800 13.900 22Z',
  cup: 'M4 8H17V9.500H18.500A3.500 3.500 0 0 1 18.500 16.500H16.300A6 6 0 0 1 11.500 20H9.500A5.500 5.500 0 0 1 4 14.500ZM17 11.500V14.500H18.300A1.500 1.500 0 0 0 18.300 11.500ZM7 2H8.800V6H7ZM12 2H13.800V6H12ZM3 21H18V22.800H3Z',
  paw: 'M12 11.500C15 11.500 18.500 15 18.500 18.200 18.500 20.500 16.700 21.500 14.800 21 12.900 20.500 11.100 20.500 9.200 21 7.300 21.500 5.500 20.500 5.500 18.200 5.500 15 9 11.500 12 11.500ZM4 8.500A2 2.700 0 1 0 4 13.900 2 2.700 0 1 0 4 8.500ZM20 8.500A2 2.700 0 1 0 20 13.900 2 2.700 0 1 0 20 8.500ZM8.700 3A2.100 3 0 1 0 8.700 9 2.100 3 0 1 0 8.700 3ZM15.300 3A2.100 3 0 1 0 15.300 9 2.100 3 0 1 0 15.300 3Z',
  tree: 'M12 1.500L18 8.500H15.800L20 14H17L21.500 19H13.500V22.500H10.500V19H2.500L7 14H4L8.200 8.500H6Z',
  snow: 'M11 2H13V5L15 3.500 16.200 5 13 7.500V10.300L15.400 8.900 16 4.900 17.900 5.200 17.600 7.600 20.200 6.100 21.200 7.900 18.600 9.400 20.800 10.300 20.100 12.100 16.400 10.600 14 12 16.400 13.400 20.100 11.900 20.800 13.700 18.600 14.600 21.200 16.100 20.200 17.900 17.600 16.400 17.900 18.800 16 19.100 15.400 15.100 13 13.700V16.500L16.200 19 15 20.500 13 19V22H11V19L9 20.500 7.800 19 11 16.500V13.700L8.600 15.100 8 19.100 6.100 18.800 6.400 16.400 3.800 17.900 2.800 16.100 5.400 14.600 3.200 13.700 3.900 11.900 7.600 13.400 10 12 7.600 10.600 3.900 12.100 3.200 10.300 5.400 9.400 2.800 7.900 3.800 6.100 6.400 7.600 6.100 5.200 8 4.900 8.600 8.900 11 10.300V7.500L7.800 5 9 3.500 11 5Z',
  hand: 'M7.500 12V4.800A1.400 1.400 0 0 1 10.300 4.800V10.500H10.900V2.900A1.400 1.400 0 0 1 13.700 2.900V10.500H14.300V4.200A1.400 1.400 0 0 1 17.100 4.200V11.200H17.700V7.300A1.300 1.300 0 0 1 20.300 7.300V15.500C20.300 19.800 17.500 22.500 13.700 22.500 10.600 22.500 8.900 21 7.300 18.300L3.600 12.800A1.500 1.500 0 0 1 6 11Z',
  glove: 'M7 2H14.500A6 6 0 0 1 20.500 8V11C20.500 13.500 19 15.300 17 16V18H7V16C5 15.500 3.500 13.800 3.500 11.500V9.500A2.500 2.500 0 0 1 6 7H12V9H6.500A1 1 0 0 0 6.500 11H13.500V7.500A1.500 1.500 0 0 0 12 6H4.700A3.500 3.500 0 0 1 7 2ZM7 19.300H17V22.500H7Z',
  octagon: 'M7.900 2H16.100L22 7.900V16.100L16.100 22H7.900L2 16.100V7.900ZM9 4.700L4.700 9V15L9 19.300H15L19.300 15V9L15 4.700Z',
};
export const iconPath = (icon) => D[icon] || '';
/** The picture itself, in the text's own colour. Decoration: the short name is always written beside or under it. */
export function zoneIcon(icon, size = 16) {
  if (!D[icon]) return null; const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', `zi zi-${icon}`);
  p.setAttribute('d', D[icon]); p.setAttribute('fill', 'currentColor'); p.setAttribute('fill-rule', 'evenodd'); s.append(p); return s;
}
/** What an overtime tile holds: the picture over the short name (the tile's own label says it in words). */
export function zoneTile(sh) { const z = zoneOf(sh), a = document.createElement('span'); a.className = 'zt'; const i = zoneIcon(z.icon); if (i) a.append(i); const b = document.createElement('b'); b.className = z.short.length > 5 ? 'long' : ''; b.textContent = z.short; a.append(b); return a; }
