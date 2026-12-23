// Every place has one small picture and one colour, the same on each screen: the calendar, the week, the roster grid, a colleague's
// month, the day sheet, the legend and the picture you share. The place of a shift is read from the rota's own legend, never from a
// code that a later month could reuse; codes stay in the data, the search and the files other apps read. The colours live in app.css
// (.pl-upv …), the part of the day is told by the moon or low sun and by how deep the colour is.
// Pictures are simple shapes drawn for Opus: buildings as silhouettes, no logos and no brands.
import { placeId } from './sites-id.js';

const RULES = [['hq', /head\s*quarter/i], ['spd', /technology\s*(&|and)\s*innovation/i], ['stc', /sabic\s*technology/i], ['compound', /compound/i], ['airport', /air\s*port/i], ['plant', /nair[iy]/i], ['season', /riyadh\s*season/i], ['sf', /six\s*flags/i]];
const BY_TYPE = { SF: 'sf', AD: 'admin', AB: 'admin' };
/** The picture-and-colour key of a rota shift: 'upv', 'hq', 'leave'… or '' when Opus has none for it. Overtime is 'ot'. */
export function placeKey(sh) {
  if (!sh) return ''; if (sh.field) return 'ot'; if (sh.kind === 'leave') return 'leave'; if (sh.kind !== 'work') return '';
  const id = placeId(sh.site); if (id) return id.toLowerCase();
  const t = `${sh.site || ''} ${sh.label || ''}`; return RULES.find(([, re]) => re.test(t))?.[0] || BY_TYPE[sh.type] || (/^admin\b/i.test(sh.label || '') ? 'admin' : '');
}
const NAMES = { upv: 'Upper Village', lpv: 'Lower Village', upo: 'Upper Office', lpo: 'Lower Office', sf: 'Six Flags', hq: 'SABIC headquarters', spd: 'SABIC Technology & Innovation', stc: 'SABIC Technology Center', compound: 'SABIC Compound', airport: 'King Khaled Airport', plant: 'Nairyiah project', season: 'Riyadh Season', admin: 'Admin day', leave: 'Leave', ot: 'Overtime' };
export const placeWords = (key) => NAMES[key] || '';
/** Classes for anything that stands for a shift: its colour (pl-…) and how deep it is (pp-D / pp-E / pp-N). '' when there is no place. */
export function placeCls(sh) { const k = placeKey(sh); return k ? `pl pl-${k} pp-${partKey(sh)}` : ''; }
/** D, E or N: the rota's own letter, else from the hours (late and overnight shifts read as evening or night). */
export function partKey(sh) { if (/^[DEN]$/.test(sh?.type) && !sh.field) return sh.type; const a = sh?.hours?.start; return a == null ? 'D' : a >= 1080 || a < 240 ? 'N' : a >= 720 ? 'E' : 'D'; }

// 24 × 24, one colour, holes by even-odd, so they stay readable at 14 px. An array adds a line: [shape, line, line width].
const P = {
  // one lonely house on a cold hill: thin moon, snow, a bare tree
  upv: ['M1 22.5C5 18.2 8.5 16.8 12.2 16.8S19.5 18.2 23 22.5ZM7.8 12.3L12 8 16.2 12.3V13.1H15V17H9V13.1H7.8ZM11 12.9V15H13V12.9ZM6.2 1.5A4.3 4.3 0 1 0 9.7 8.1 3.7 3.7 0 0 1 6.2 1.5ZM1.5999999999999999 13.2A.8 .8 0 1 0 3.2 13.2 .8 .8 0 1 0 1.5999999999999999 13.2ZM4.8 15.6A.8 .8 0 1 0 6.3999999999999995 15.6 .8 .8 0 1 0 4.8 15.6ZM13.399999999999999 3.6A.8 .8 0 1 0 15 3.6 .8 .8 0 1 0 13.399999999999999 3.6Z', 'M19.8 18.8V10.5M19.8 14.8L17.2 12M19.8 13L22.3 10.2M19.8 11L18.2 8.2', 1.1],
  // three houses close together, lit windows, bunting, a smoking chimney
  lpv: ['M1 22.5V15L4.6 11.3 8.2 15V22.5ZM8.9 22.5V12.2L12.3 8.5 15.7 12.2V22.5ZM16.4 22.5V14.8L19.7 11.3 20.9 12.6V9.6H22.4V14.2L23 14.8V22.5ZM3.6 16.2V18.4H5.6V16.2ZM10.4 13.4V15.4H11.9V13.4ZM12.8 13.4V15.4H14.3V13.4ZM11.3 18V22.5H13.3V18ZM18.7 16.2V18.4H20.7V16.2ZM20.6 7.3A1 1 0 1 0 22.6 7.3 1 1 0 1 0 20.6 7.3ZM19.049999999999997 4.7A1.35 1.35 0 1 0 21.75 4.7 1.35 1.35 0 1 0 19.049999999999997 4.7ZM1.8 3.9L4.6 4.7 2.8 7.3ZM5.6 5L8.5 5.3 7 8ZM9.7 5.2L12.5 4.6 11.5 7.2ZM13.5 4.3L16 3.2 15.5 5.9Z', 'M.8 3.2C5.5 5.6 11 5.6 17 2.2', 0.9],
  // a crooked old office with one lit window, and somebody who never left
  upo: ['M1.8 22.5L2.6 5 5.8 3.4 6.3 4.7 12.9 3 14.4 22.5ZM5 8.7L9 7.6 9.7 11.4 5.5 12.2ZM4.6 15.2L6.2 15 6.3 16.9 4.5 17ZM8.6 22.5V18H11.2V22.5ZM15.9 20.4V11.6A3.6 3.6 0 0 1 23.1 11.6V20.4L21.9 19.1 20.7 20.4 19.5 19.1 18.3 20.4 17.1 19.1ZM17.349999999999998 12A.85 .85 0 1 0 19.05 12 .85 .85 0 1 0 17.349999999999998 12ZM20.049999999999997 12A.85 .85 0 1 0 21.75 12 .85 .85 0 1 0 20.049999999999997 12ZM18.7 14.3H20.4V15.7H18.7Z', 'M7 8.2L7.5 11.8', 0.8],
  // a very straight office: the clock on top, a tie for a door
  lpo: 'M2.5 1.5H21.5V3.5H2.5ZM3.8 4.3H20.2V22.5H3.8ZM8.1 9.3A3.9 3.9 0 1 0 15.9 9.3 3.9 3.9 0 1 0 8.1 9.3ZM11.4 6.3H12.6V9H14.9V10.1H11.4ZM5.3 6V8.4H6.6V6ZM5.3 10.2V12.6H6.6V10.2ZM5.3 14.4V16.8H6.6V14.4ZM17.4 6V8.4H18.7V6ZM17.4 10.2V12.6H18.7V10.2ZM17.4 14.4V16.8H18.7V14.4ZM8.7 22.5V14.5H15.3V22.5ZM10.9 14.9H13.1L12.7 16.3 13.6 20.7 12 22.3 10.4 20.7 11.3 16.3Z',
  // our own looping coaster
  sf: ['M4 13.5H5V22.5H4ZM7.4 6H8.4V22.5H7.4ZM10.6 15H11.6V22.5H10.6ZM15.5 20.5H16.5V22.5H15.5ZM20.5 21H21.5V22.5H20.5Z', 'M1 20.3C4.6 20.3 4.2 3.3 7.9 3.3S10.8 19.2 16 19.2A4.7 4.7 0 1 0 11.6 14.3C11.6 18 14 20.4 23 20.4', 2],
  // the arch-shaped headquarters, its teeth and tall opening
  hq: 'M1.8 22.5V2.5H22.2V22.5H15.6V11.5H8.4V22.5ZM5.8 22.5V8.3H18.2V22.5H17.1V9.4H6.9V22.5ZM4.6 4.2V6.5H5.8V4.2ZM7 4.2V6.5H8.2V4.2ZM9.4 4.2V6.5H10.6V4.2ZM13.4 4.2V6.5H14.6V4.2ZM15.8 4.2V6.5H17V4.2ZM18.2 4.2V6.5H19.4V4.2ZM3.1 9.5V11.3H4.4V9.5ZM19.6 9.5V11.3H20.900000000000002V9.5ZM3.1 13V14.8H4.4V13ZM19.6 13V14.8H20.900000000000002V13ZM3.1 16.5V18.3H4.4V16.5ZM19.6 16.5V18.3H20.900000000000002V16.5Z',
  // a lab under a sloping solar roof
  spd: 'M2 22.5V13.5L22 6.5V22.5ZM9.7 13.2H14.3V14.4H13.6V16.3L16.3 20.8H7.7L10.4 16.3V14.4H9.7ZM11.2 17.5L10.3 19.2H13.7L12.8 17.5ZM3.8 15.5V17.5H5.6V15.5ZM18.4 12.5V14.5H20.2V12.5ZM18.4 16.5V18.5H20.2V16.5ZM3.5 9.9L8.6 8.1 9.2 9.6 4.1 11.4ZM10.4 7.5L15.5 5.7 16.1 7.2 11 9Z',
  // a plant hall with a gear
  stc: 'M2 22.5V10H8.5V6.5L15 10V6.5L22 10V22.5ZM3.5 3H6.3V8.8H3.5ZM8.3 16A3.7 3.7 0 1 0 15.7 16 3.7 3.7 0 1 0 8.3 16ZM10.6 16A1.4 1.4 0 1 0 13.4 16 1.4 1.4 0 1 0 10.6 16ZM7 15.1L8.5 15.1 8.5 16.9 7 16.9ZM15.5 15.1L17 15.1 17 16.9 15.5 16.9ZM9.1 11.83L10.16 12.89 8.89 14.16 7.83 13.1ZM15.11 17.84L16.17 18.9 14.9 20.17 13.84 19.11ZM12.9 11L12.9 12.5 11.1 12.5 11.1 11ZM12.9 19.5L12.9 21 11.1 21 11.1 19.5ZM16.17 13.1L15.11 14.16 13.84 12.89 14.9 11.83ZM10.16 19.11L9.1 20.17 7.83 18.9 8.89 17.84Z',
  // housing blocks and a gate barrier
  compound: 'M1 22.5V15.5H9.5V22.5ZM14.5 22.5V15.5H23V22.5ZM2.5 14.5V9H9.5V14.5ZM14.5 14.5V6H21.5V14.5ZM10.2 22.5V17.5H11.4V18.6H13.8V19.8H11.4V22.5ZM4 10.5V12.5H5.6V10.5ZM6.7 10.5V12.5H8.3V10.5ZM16 7.8V9.8H17.6V7.8ZM18.7 7.8V9.8H20.3V7.8ZM16 11.2V13.2H17.6V11.2ZM18.7 11.2V13.2H20.3V11.2ZM3.5 18V19.1H7V18ZM17 18V19.1H20.5V18Z',
  // shell-roof terminals, the control tower, a plane
  airport: 'M.8 22.5C3 20.5 4.7 17.5 5.7 14 6.7 17.5 8.3 20.5 10.5 22.5ZM8 19.3C9 17.9 9.9 16 10.5 14 11.4 17.5 13 20.5 15.3 22.5H11.3C10 21.7 8.9 20.7 8 19.3ZM17.8 22.5L18.3 9H20.5L21 22.5ZM16.3 4.7H22.5L21.6 8.2H17.2ZM18.9 2H19.9V4.7H18.9ZM1 9.2L3 8.7 4.3 9.6 7 8.7 4 5.3 5.7 4.8 10.2 7.7 13 6.8C14.2 6.5 14.8 7.8 13.6 8.3L4.2 11.3 2.5 11.1Z',
  // chimneys and a pylon, far out in the desert
  plant: ['M2.3 22.5L3.3 8H6.7L7.7 22.5ZM8.5 22.5L9.2 11H12.3L13 22.5ZM13.8 22.5V16H18.5V22.5ZM3.9000000000000004 5.2A1.5 1.5 0 1 0 6.9 5.2 1.5 1.5 0 1 0 3.9000000000000004 5.2ZM6.1 3A1.9 1.9 0 1 0 9.9 3 1.9 1.9 0 1 0 6.1 3ZM10.3 8A1.2 1.2 0 1 0 12.7 8 1.2 1.2 0 1 0 10.3 8ZM12.3 6.1A1.5 1.5 0 1 0 15.3 6.1 1.5 1.5 0 1 0 12.3 6.1Z', 'M19 22.5L21.2 9 23.4 22.5M18.8 12H23.6M19 15.5H23.3M20 19L22.9 15.5M22.5 19L19.5 15.5', 0.9],
  // the big wheel
  season: ['M10.9 11H13.1L16.8 22.5H14.8L12 13.5 9.2 22.5H7.2ZM10.3 1.8A1.7 1.7 0 1 0 13.7 1.8 1.7 1.7 0 1 0 10.3 1.8ZM16.1 4.2A1.7 1.7 0 1 0 19.5 4.2 1.7 1.7 0 1 0 16.1 4.2ZM18.5 10A1.7 1.7 0 1 0 21.9 10 1.7 1.7 0 1 0 18.5 10ZM16.1 15.8A1.7 1.7 0 1 0 19.5 15.8 1.7 1.7 0 1 0 16.1 15.8ZM10.3 18.2A1.7 1.7 0 1 0 13.7 18.2 1.7 1.7 0 1 0 10.3 18.2ZM4.5 15.8A1.7 1.7 0 1 0 7.9 15.8 1.7 1.7 0 1 0 4.5 15.8ZM2.0999999999999996 10A1.7 1.7 0 1 0 5.5 10 1.7 1.7 0 1 0 2.0999999999999996 10ZM4.5 4.2A1.7 1.7 0 1 0 7.9 4.2 1.7 1.7 0 1 0 4.5 4.2Z', 'M12 3.3A6.7 6.7 0 1 0 12.01 3.3M12 3.3V16.7M5.3 10H18.7M7.26 5.26L16.74 14.74M16.74 5.26L7.26 14.74', 1],
  // a checklist
  admin: 'M4 4H8.5V2H15.5V4H20V22.5H4ZM10 3.5V6H14V3.5ZM10.5 9.3V10.700000000000001H17.5V9.3ZM10.5 13.3V14.700000000000001H17.5V13.3ZM10.5 17.3V18.7H17.5V17.3ZM6 9.7L7 8.7 7.8 9.5 9 8 9.8 8.8 7.8 11.2ZM6 13.7L7 12.7 7.8 13.5 9 12 9.8 12.8 7.8 15.2ZM6 17.7L7 16.7 7.8 17.5 9 16 9.8 16.8 7.8 19.2Z',
  // a suitcase
  leave: 'M8 7V3.5H16V7H22V21H2V7ZM10 5.5V7H14V5.5ZM6 9V19H7.5V9ZM16.5 9V19H18V9Z',
  // a Najdi fort: tapering tower, stepped teeth, a gate and slit windows
  fort: 'M3.6 22L4.7 8.6V4.6L5.9 2.6 7.1 4.6 8.3 2.6 9.5 4.6 10.7 2.6 11.9 4.6V8.6L12.2 12 13.1 10.4 14.5 12.2 15.9 10.4 17.3 12.2 18.7 10.4 20.1 12.2 21.2 10.4 22 12V22H18.4V18.2A1.9 1.9 0 0 0 14.6 18.2V22ZM7.5 8.4V11.6H9.1V8.4ZM7.3 14.2V17.4H8.9V14.2Z',
  // At-Turaif: mud-brick palaces with triangle windows
  turaif: 'M1.5 22.5V12.5L2.8 10.5 4.1 12.5 5.4 10.5 6.7 12.5 8 10.5V5.5L9.5 3 11 5.5 12.5 3 14 5.5 15.5 3 17 5.5V8.5L18.3 6.7 19.6 8.5 20.9 6.7 22.5 8.5V22.5H14.7V18.5L12.5 16.5 10.3 18.5V22.5ZM11.2 9.6L12.5 7 13.8 9.6ZM9.5 13.9L10.8 11.3 12.100000000000001 13.9ZM12.899999999999999 13.9L14.2 11.3 15.5 13.9ZM3.5 17.1L4.8 14.5 6.1 17.1ZM18.4 13.6L19.7 11 21 13.6ZM18.4 18.1L19.7 15.5 21 18.1Z',
  // the terrace: palm and toothed wall
  bujairi: 'M1 22.5V17.5L2.5 15.5 4 17.5 5.5 15.5 7 17.5 8.5 15.5 10 17.5V22.5ZM11.3 22.5C12 19 12.2 15 11.9 10.2 9.7 10.3 8 11.5 6.9 14 5.8 11 7.1 8.5 9.8 8 7.7 7 5.3 7.3 3 9.1 4 5.3 7.5 4 10.8 5.7 11 4.3 12.3 2.9 14.3 2.4 14.1 3.6 14.2 4.6 14.6 5.4 18 3.4 21.5 5 22.6 8.6 20.2 7 18 6.9 16 7.9 18.9 8.7 20 11.4 18.7 14.3 17.6 12 16.3 10.7 14.4 10.2 15 14.5 15.2 18.5 14.9 22.5ZM16.3 22.5V19.5H23V22.5Z',
  // towers of screens
  city: 'M2 22.5V11H8V22.5ZM9.2 22.5V3H15V22.5ZM16.2 22.5V8H22V22.5ZM3.8 13V15H6.199999999999999V13ZM3.8 17V19H6.199999999999999V17ZM10.7 5V10.5H13.5V5ZM10.7 12.5V14.5H13.5V12.5ZM10.7 16.5V18.5H13.5V16.5ZM17.7 10V14H20.5V10ZM17.7 16.5V18.5H20.5V16.5Z',
  // the world
  globe: 'M2.5 11A9.5 9.5 0 1 0 21.5 11 9.5 9.5 0 1 0 2.5 11ZM11 3.6V10H8.1C8.3 7.2 9.4 4.8 11 3.6ZM13 3.6C14.6 4.8 15.7 7.2 15.9 10H13ZM7.6 4.6C6.8 6.2 6.2 8 6.1 10H4.1A8 8 0 0 1 7.6 4.6ZM16.4 4.6A8 8 0 0 1 19.9 10H17.9C17.8 8 17.2 6.2 16.4 4.6ZM4.1 12H6.1C6.2 14 6.8 15.9 7.6 17.5A8 8 0 0 1 4.1 12ZM8.1 12H11V18.5C9.4 17.3 8.3 14.9 8.1 12ZM13 12H15.9C15.7 14.9 14.6 17.3 13 18.5ZM17.9 12H19.9A8 8 0 0 1 16.4 17.5C17.2 15.9 17.8 14 17.9 12ZM6.5 21.3H17.5V22.8H6.5Z',
  // coffee
  cup: 'M4 8H17V9.5H18.5A3.5 3.5 0 0 1 18.5 16.5H16.3A6 6 0 0 1 11.5 20H9.5A5.5 5.5 0 0 1 4 14.5ZM17 11.5V14.5H18.3A1.5 1.5 0 0 0 18.3 11.5ZM7 2H8.8V6H7ZM12 2H13.8V6H12ZM3 21H18V22.8H3Z',
  // the zoo
  paw: 'M12 11.5C15 11.5 18.5 15 18.5 18.2 18.5 20.5 16.7 21.5 14.8 21 12.9 20.5 11.1 20.5 9.2 21 7.3 21.5 5.5 20.5 5.5 18.2 5.5 15 9 11.5 12 11.5ZM4 8.5A2 2.7 0 1 0 4 13.9 2 2.7 0 1 0 4 8.5ZM20 8.5A2 2.7 0 1 0 20 13.9 2 2.7 0 1 0 20 8.5ZM8.7 3A2.1 3 0 1 0 8.7 9 2.1 3 0 1 0 8.7 3ZM15.3 3A2.1 3 0 1 0 15.3 9 2.1 3 0 1 0 15.3 3Z',
  // a park tree with lights
  grove: 'M10.8 22.5V17.5H6.5C3.5 17.5 1.5 15.4 1.5 13 1.5 11 2.8 9.4 4.6 8.8 4.3 5.9 6.5 3.8 9 3.9 10 2.3 13.2 1.8 14.7 3.7 17.5 3.3 19.8 5.5 19.4 8.5 21.3 9.2 22.5 10.9 22.5 13 22.5 15.5 20.5 17.5 17.5 17.5H13.2V22.5ZM7 8A1 1 0 1 0 9 8 1 1 0 1 0 7 8ZM11.5 6.3A1 1 0 1 0 13.5 6.3 1 1 0 1 0 11.5 6.3ZM15.2 9A1 1 0 1 0 17.2 9 1 1 0 1 0 15.2 9ZM5 12.8A1 1 0 1 0 7 12.8 1 1 0 1 0 5 12.8ZM10.2 11.8A1 1 0 1 0 12.2 11.8 1 1 0 1 0 10.2 11.8ZM14.5 13.7A1 1 0 1 0 16.5 13.7 1 1 0 1 0 14.5 13.7ZM18.400000000000002 12.5A.9 .9 0 1 0 20.2 12.5 .9 .9 0 1 0 18.400000000000002 12.5Z',
  // winter
  snow: 'M11 2H13V5L15 3.5 16.2 5 13 7.5V10.3L15.4 8.9 16 4.9 17.9 5.2 17.6 7.6 20.2 6.1 21.2 7.9 18.6 9.4 20.8 10.3 20.1 12.1 16.4 10.6 14 12 16.4 13.4 20.1 11.9 20.8 13.7 18.6 14.6 21.2 16.1 20.2 17.9 17.6 16.4 17.9 18.8 16 19.1 15.4 15.1 13 13.7V16.5L16.2 19 15 20.5 13 19V22H11V19L9 20.5 7.8 19 11 16.5V13.7L8.6 15.1 8 19.1 6.1 18.8 6.4 16.4 3.8 17.9 2.8 16.1 5.4 14.6 3.2 13.7 3.9 11.9 7.6 13.4 10 12 7.6 10.6 3.9 12.1 3.2 10.3 5.4 9.4 2.8 7.9 3.8 6.1 6.4 7.6 6.1 5.2 8 4.9 8.6 8.9 11 10.3V7.5L7.8 5 9 3.5 11 5Z',
  // a slap
  hand: 'M7.5 12V4.8A1.4 1.4 0 0 1 10.3 4.8V10.5H10.9V2.9A1.4 1.4 0 0 1 13.7 2.9V10.5H14.3V4.2A1.4 1.4 0 0 1 17.1 4.2V11.2H17.7V7.3A1.3 1.3 0 0 1 20.3 7.3V15.5C20.3 19.8 17.5 22.5 13.7 22.5 10.6 22.5 8.9 21 7.3 18.3L3.6 12.8A1.5 1.5 0 0 1 6 11Z',
  // boxing
  glove: 'M7 2H14.5A6 6 0 0 1 20.5 8V11C20.5 13.5 19 15.3 17 16V18H7V16C5 15.5 3.5 13.8 3.5 11.5V9.5A2.5 2.5 0 0 1 6 7H12V9H6.5A1 1 0 0 0 6.5 11H13.5V7.5A1.5 1.5 0 0 0 12 6H4.7A3.5 3.5 0 0 1 7 2ZM7 19.3H17V22.5H7Z',
  // the cage
  octagon: 'M7.9 2H16.1L22 7.9V16.1L16.1 22H7.9L2 16.1V7.9ZM9 4.7L4.7 9V15L9 19.3H15L19.3 15V9L15 4.7Z',
};
export const hasIcon = (icon) => Object.hasOwn(P, icon);
/** { fill, line, width } of a picture, for the shared month picture and the 24-hour ring. */
export const iconShape = (icon) => { const p = P[icon]; return !p ? null : Array.isArray(p) ? { fill: p[0], line: p[1], width: p[2] } : { fill: p, line: '', width: 0 }; };
export const RAINBOW = ['#ff5b5b', '#ff9f43', '#ffd93d', '#3fcf6d', '#3d9bff', '#a970ff'];
const NS = 'http://www.w3.org/2000/svg', el = (t, a, ...kids) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...kids); return e; };
/** Each picture is drawn once, in a hidden sheet, and only pointed at from the tiles: a month grid holds hundreds of them. */
function sheet() {
  if (document.getElementById('pi-sheet')) return;
  const s = el('svg', { id: 'pi-sheet', width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute;pointer-events:none' }, el('defs', {}, el('linearGradient', { id: 'pi-rainbow', gradientUnits: 'userSpaceOnUse', x1: 1, x2: 23, y1: 0, y2: 0 }, ...RAINBOW.map((c, i) => el('stop', { offset: i / 5, 'stop-color': c })))));
  for (const k in P) { const p = iconShape(k), rb = k === 'sf'; s.append(el('symbol', { id: `pi-${k}`, viewBox: '0 0 24 24' }, el('path', { d: p.fill, fill: 'currentColor', 'fill-rule': 'evenodd', ...(rb ? { opacity: .5 } : {}) }), ...(p.line ? [el('path', { d: p.line, fill: 'none', stroke: rb ? 'url(#pi-rainbow)' : 'currentColor', 'stroke-width': p.width, 'stroke-linecap': 'round' })] : []))); }
  document.body.append(s);
}
/** The picture itself, in the text's own colour. Decoration: the short name always stands beside or under it. */
export function icon(name, size = 16) { if (!hasIcon(name)) return null; sheet(); return el('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', class: `zi zi-${name}` }, el('use', { href: `#pi-${name}` })); }
export const placeIcon = (sh, size) => icon(placeKey(sh), size);
