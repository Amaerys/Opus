// What was read in a picture (photo-read.js) → a rota like the one an Excel file gives, and the list of things only the owner can
// settle. Pure: no screen, no storage. The rule here is that nothing doubtful is decided quietly: a cell the reader is not sure of,
// a new name, a month that does not fit its weekdays and hours that differ from last month's all come back as questions.
import { parseRotaGrid, parseLegend, interpretCode, serializeRota, monthFromText } from './rota-parser.js';
import { topRows } from './pdf-grid.js';

export const SURE = 0.97;   // under this a cell is shown to the owner
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const str = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const norm = (n) => str(n).toLowerCase().replace(/^dr\.?\s*/, '').replace(/[^a-z\u0600-\u06ff0-9]+/g, ' ').trim();
const letters = (n) => norm(n).replace(/ /g, '');

/** What the reader may lean on: the codes, bars and people of the schedules already in the app. */
export function knownFrom(rotas) {
  const codes = new Set(), bars = new Set(), people = new Map();
  for (const r of Object.values(rotas || {}).sort((a, b) => (a.year * 12 + a.month) - (b.year * 12 + b.month))) {
    if (!r || r.unitKind === 'nurse') continue;
    for (const p of r.people || []) { for (const c of Object.values(p.days || {})) { const v = str(c); if (!v) continue; if (v.length <= 5) codes.add(v); else if (v.length <= 24) bars.add(v); } if (p.name) people.set(p.id || norm(p.name), { id: p.id || '', name: p.name, title: p.title || '', mobile: p.mobile || '' }); }
    for (const e of r.legendList || []) for (const c of str(e.code).split(/\s*[\\/]\s*/)) if (/^[A-Z]{1,3}\d?$/.test(c)) codes.add(c);
  }
  return { codes: [...codes], bars: [...bars], people: [...people.values()] };
}

/** The month: what is written above the table, checked against the weekdays and the number of days. → { year, month, sure, others } */
export function monthOfPicture(read, name = '', now = new Date()) {
  const n = read.g.n, first = read.g.week ? read.g.week.first : null, all = (y, m) => new Date(y, m, 0).getDate(), fits = (y, m) => (n >= 28 ? all(y, m) === n || (read.g.loose && all(y, m) < n) : true) && (first == null || new Date(y, m - 1, 1).getDay() === first), near = [];
  for (let k = -14; k <= 14; k++) { const d = new Date(now.getFullYear(), now.getMonth() + k, 1); if (fits(d.getFullYear(), d.getMonth() + 1)) near.push({ year: d.getFullYear(), month: d.getMonth() + 1, k }); }
  near.sort((a, b) => Math.abs(a.k - 0.4) - Math.abs(b.k - 0.4));
  const said = []; for (const x of [...(read.top || [])].sort((a, b) => b.sure - a.sure)) { if (x.s.length > 22 || !/\d\d/.test(x.s)) continue; const g = monthFromText(x.s, now); if (g) said.push(g); }
  const file = monthFromText(name, now); if (file) said.push(file);
  const hit = said.find(g => fits(g.year, g.month)) || said.find(g => all(g.year, g.month) > n && first != null && new Date(g.year, g.month - 1, 1).getDay() === first);   // the last days may be cut off
  if (hit) return { ...hit, sure: first != null, others: near.slice(0, 4) };
  if (first != null && near.length) return { year: near[0].year, month: near[0].month, sure: !said.length && n >= 28 && Math.abs(near[0].k) <= 1, others: near.slice(0, 4) };
  const g = said[0] || near[0] || { year: now.getFullYear(), month: now.getMonth() + 1 }; return { year: g.year, month: g.month, sure: false, others: near.slice(0, 4) };
}

/** Which kind of schedule: the one whose people are in the picture; a first schedule goes by its codes. */
export function kindOf(read, rotas) {
  const ids = new Set(read.left.people.filter(p => p?.known).map(p => p.id || norm(p.name))), score = {};
  for (const r of Object.values(rotas || {})) if (r && r.unitKind !== 'nurse') { const n = (r.people || []).filter(p => ids.has(p.id || norm(p.name))).length; if (n > (score[r.unitKind]?.n || 0)) score[r.unitKind] = { n, r }; }
  const best = Object.entries(score).sort((a, b) => b[1].n - a[1].n)[0]; if (best && best[1].n >= Math.max(2, ids.size * 0.4)) return best[0];
  const codes = read.cells.filter(c => c.code && c.p > 0.9).map(c => c.code); return codes.filter(c => /^[DNE]\d$/.test(c)).length >= codes.filter(c => /^(D|N|DV|PR)$/.test(c)).length ? 'gp' : 'fsed';
}
const nearestRota = (rotas, kind, year, month) => Object.values(rotas || {}).filter(r => r && r.unitKind === kind && Object.keys(r.legend || {}).length).sort((a, b) => Math.abs(a.year * 12 + a.month - year * 12 - month) - Math.abs(b.year * 12 + b.month - year * 12 - month))[0] || null;
const legendRowsOf = (list) => [[null, 'Shift', 'Regular Hours', 'Description', 'Location'], ...(list || []).map(e => [null, e.code || null, e.hoursText || null, e.desc || null, e.site || null]), [null], [null]];

/** "9: O0-21:00" → "9:00-21:00": in a text that is plainly hours, letters that look like digits are digits. */
export const tidyHours = (t) => (/[\dOoIl]\s?[:.]\s?[\dOo]{2}/.test(t) ? t.replace(/([\dOoIl]{1,2})\s?[:.]\s?([\dOoIl]{2})/g, (m, a, b) => `${a}:${b}`.replace(/[Oo]/g, '0').replace(/[Il]/g, '1')) : t);
/** The code table seen in the picture → { CODE: { hours, hoursText, desc, site, sure } } */
export function legendSeen(read) {
  const items = (read.top || []).filter(i => i.sure > -1.2).map(i => ({ x: i.x, y: i.y, x1: i.x + i.w, h: i.h, s: tidyHours(i.s), sure: i.sure })); if (!items.length) return {};
  const hs = items.map(i => i.h).sort((a, b) => a - b), rows = topRows(items, { top: read.g.top + 1e6 }, hs[hs.length >> 1] || 6), { legend } = parseLegend([[null], ...rows, [null], [null]]);
  const out = {}; for (const [k, e] of Object.entries(legend)) { const w = items.find(i => i.s === e.hoursText); out[k] = { ...e, sure: !!w && w.sure > -0.05 }; } return out;
}

/**
 * read: the reader's answer. ctx: { rotas (saved ones), name (file), now, me }.
 * → { year, month, kind, rows: [{ r, person, known, days: { d: cell } }], ask: { month, cells, people, hours }, prev, mine }
 */
export function understand(read, { rotas = {}, name = '', now = new Date(), me = null, month = null } = {}) {
  const guess = monthOfPicture(read, name, now), when = month ? { ...guess, ...month, sure: true } : guess, kind = kindOf(read, rotas), N = read.g.n, n = Math.min(N, new Date(when.year, when.month, 0).getDate()), prev = rotas[`${kind}-${when.year}-${String(when.month).padStart(2, '0')}`] || null;
  const rows = []; read.left.people.forEach((p, r) => {
    if (!p) return; const cells = read.cells.slice(r * N, r * N + n), any = cells.some(c => c.code); if (!p.known && !any && letters(p.name).length < 3) return;
    if (!p.known && !/[a-z]{2}/i.test(p.name || '')) return;
    rows.push({ r, person: { sn: String(rows.length + 1), id: p.id || '', name: p.name, title: p.title || '', mobile: p.mobile || '' }, known: !!p.known, checked: !!p.sure, newMobile: p.wasMobile ? { was: p.wasMobile, now: p.mobile } : null, cells });
  });
  const isMine = (p) => !!me && ((me.id && p.id === me.id) || (!me.id && norm(p.name) === norm(me.name))), mine = rows.find(x => isMine(x.person)) || null;
  // cells to look at: the doubtful ones, one entry for a bar that runs over several days
  const doubt = []; for (const x of rows) { let skip = 0; for (const c of x.cells) { if (c.d <= skip) continue; if (c.bar) skip = c.bar[1]; if (c.p < SURE) doubt.push({ row: x, cell: c, from: c.bar ? c.bar[0] : c.d, to: c.bar ? c.bar[1] : c.d }); } }
  const base = nearestRota(rotas, kind, when.year, when.month), seen = legendSeen(read), used = [...new Set(rows.flatMap(x => x.cells.map(c => c.code)).filter(Boolean))], hours = [];
  const usual = new Set(base ? [...Object.keys(base.legend), ...base.people.flatMap(p => Object.values(p.days || {}).map(c => str(c).toUpperCase()))] : []), baseHas = (c) => base && interpretCode(c, base.legend, kind);
  for (const c of used) {
    const inPic = seen[c.toUpperCase()] ? interpretCode(c, seen, kind) : null, b = baseHas(c), work = (inPic || b || interpretCode(c, {}, kind)).kind === 'work'; if (!work) continue;
    if (b?.hours) { if (inPic?.hours && seen[c.toUpperCase()].sure && (inPic.hours.start !== b.hours.start || inPic.hours.end !== b.hours.end)) hours.push({ code: c, was: b.hours, now: inPic.hours }); }
    else if (inPic?.hours || !(usual.has(c.toUpperCase()) || c.length > 5)) hours.push({ code: c, was: null, now: inPic?.hours || null, desc: inPic?.site || seen[c.toUpperCase()]?.desc || '' });
  }
  return { ...when, kind, n, rows, prev, mine, base, seen, ask: { month: !when.sure, cells: doubt, people: rows.filter(x => !x.known),  hours } };
}

const hoursText = (h) => { const t = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; return `${t(h.start)} - ${t(h.end)}`; };
/** Days of the month no picture shows (cut off at a side): never taken as days off. → [{ from, to }] or null */
export const daysMissing = (u) => { const t = new Date(u.year, u.month, 0).getDate(), out = []; const at = (d) => d > u.n || u.rows.every(x => x.cells[d - 1]?.absent); for (let d = 1; d <= t; d++) if (at(d)) { const l = out[out.length - 1]; if (l && l.to === d - 1) l.to = d; else out.push({ from: d, to: d }); } return out.length ? out : null; };
/**
 * The answers put in → the rota to save. u: understand()'s answer after the owner's corrections (cells carry the settled code),
 * hours: { CODE: {start, end} } picked by the owner. A picture that shows only part of the schedule changes only that part: people
 * and days it does not show stay as they were.
 */
export function buildRota(u, { name = '', hours = {} } = {}) {
  const n = u.n, list = [...(u.base ? u.base.legendList || [] : [])], have = new Set(list.flatMap(e => str(e.code).toUpperCase().split(/\s*[\\/]\s*/)));
  for (const e of new Set(Object.values(u.seen || {}))) if (e.code && !str(e.code).toUpperCase().split(/\s*[\\/]\s*/).every(c => have.has(c)) && (!u.base || /^[A-Z]{1,3}\d?$/i.test(str(e.code)))) list.push({ code: e.code, hoursText: e.hoursText, desc: e.desc, site: e.site });
  for (const [code, h] of Object.entries(hours)) { const row = { code, hoursText: hoursText(h), desc: list.find(e => str(e.code).toUpperCase() === code.toUpperCase())?.desc || '' }; const at = list.findIndex(e => str(e.code).toUpperCase() === code.toUpperCase()); if (at >= 0) list[at] = { ...list[at], ...row }; else list.unshift(row); }
  const grid = [[null], ...legendRowsOf(list)], out = [], first = new Date(u.year, u.month - 1, 1).getDay(), total = new Date(u.year, u.month, 0).getDate(), D = Array.from({ length: total }, (_, i) => i + 1);
  grid.push([null, 'UNIT / DEPARTMENT', u.base?.unit || (u.kind === 'fsed' ? 'Qiddiya-EMERGENCY (FSED)' : 'Qiddiya-EMERGENCY')]);
  grid.push([null, 'SN', 'HMG-ID', 'NAME', 'Title', 'Mobile #', ...D]); grid.push([null, null, null, null, null, null, ...D.map(d => WEEK[(first + d - 1) % 7])]);
  for (const x of u.rows) { const p = x.person, r = grid.length, code = (d) => { const c = x.cells[d - 1]; return !c || c.absent ? (u.prev ? null : '?') : c.code || null; }; grid.push([null, p.sn, p.id, p.name, p.title, p.mobile, ...D.map(code)]); out[r] = []; for (const c of x.cells) if (c.code && (c.frame || 0) > 0.9) out[r][5 + c.d] = 'PICTURE'; }
  const rota = serializeRota(parseRotaGrid(grid, { sourceName: name, force: { year: u.year, month: u.month } }, out)); rota.fromPicture = true;
  if (u.kind !== rota.unitKind) { rota.unitKind = u.kind; rota.id = `${u.kind}-${u.year}-${String(u.month).padStart(2, '0')}`; if (u.base?.covers) rota.covers = u.base.covers; }
  const prev = u.prev; if (!prev) return rota;
  const key = (p) => p.id || norm(p.name), inPic = new Map(u.rows.map(x => [key(x.person), x])), shown = (p, d) => { const c = inPic.get(key(p))?.cells[d - 1]; return !!c && !c.absent; }, seenP = new Map(rota.people.map(p => [key(p), p])), people = [];
  for (const o of prev.people) { const p = seenP.get(key(o)); if (!p) { people.push(o); continue; } seenP.delete(key(o)); const days = {}, flags = {}; for (let d = 1; d <= total; d++) { const src = shown(p, d) ? p : o; if (src.days[d]) { days[d] = src.days[d]; if (src.flags?.[d]) flags[d] = src.flags[d]; } } people.push({ ...o, name: p.name, title: p.title || o.title, mobile: p.mobile || o.mobile, days, flags }); }
  for (const p of rota.people) if (seenP.has(key(p))) people.push(p);
  return { ...rota, people, ...(prev.coverage ? { coverage: prev.coverage } : {}), ...(prev.driveId ? { driveId: prev.driveId, driveModified: prev.driveModified } : {}) };
}

export function isFieldPicture(read, fieldCodes) {
  if (read.g.field) return true;
  const F = new Set(fieldCodes.map(c => c.toUpperCase())), got = read.cells.filter(c => c.code && c.p > 0.8 && !c.bar).map(c => c.code.toUpperCase().replace(/\*+$/, '')); return got.length >= 8 && got.filter(c => F.has(c)).length > got.length * 0.5;
}
/**
 * Two or three pictures that make up one sheet → one reading. A person seen twice is one row; a day seen in one picture only comes from
 * that one; a day the two disagree on is asked about. A picture of the right half with no names goes by the order of its rows, when it has
 * as many as the first. Each cell keeps which picture (k) and which row of it (pr) it came from, so its piece can be shown.
 */
export function combine(reads) {
  const n = Math.max(...reads.map(r => r.g.n)), rows = [], at = new Map(); let lost = 0;
  reads.forEach((read, k) => {
    const m = read.g.n, R = read.g.Y.length - 1, named = read.left.people.some(p => p && (p.known || p.name || p.text)), byOrder = k > 0 && !named && R === reads[0].g.Y.length - 1; if (k > 0 && !named && !byOrder) lost++;
    for (let r = 0; r < R; r++) {
      const p = read.left.people[r], mine = read.cells.slice(r * m, r * m + m).map(c => ({ ...c, k, pr: r })), key = p ? (p.id ? `id:${p.id}` : p.name ? norm(p.name) : '') : '', old = byOrder ? rows[r] : key ? at.get(key) : null;
      if (!old) { const row = { p, k, r, cells: Array.from({ length: n }, (_, i) => mine[i] || { r, d: i + 1, code: '', p: 1, absent: true, k, pr: r }) }; rows.push(row); if (key) at.set(key, row); continue; }
      if (p?.sure && !old.p?.sure) old.p = p;
      mine.forEach((c, i) => { const o = old.cells[i]; if (c.absent) return; if (o.absent) { old.cells[i] = c; return; } if (o.code === c.code) { if (c.p > o.p) old.cells[i] = c; return; } const [hi, lo] = o.p >= c.p ? [o, c] : [c, o]; old.cells[i] = { ...hi, bar: null, p: hi.p >= 0.97 && lo.p < 0.8 ? hi.p : Math.min(hi.p, 0.6), alt: [{ w: hi.code, p: hi.p }, { w: lo.code, p: lo.p }, ...(hi.alt || [])].filter((x, j, l) => x.w && l.findIndex(y => y.w === x.w) === j) }; });
    }
  });
  const head = [...reads].sort((a, b) => !!b.g.week - !!a.g.week || a.g.first - b.g.first)[0]; rows.forEach((x, i) => { x.cells = x.cells.map(c => ({ ...c, r: i })); });
  let first = n; for (const r of reads) first = Math.min(first, r.g.first || 1);
  return { ...head, g: { ...head.g, n, first, field: reads.some(r => r.g.field) }, cells: rows.flatMap(x => x.cells), left: { ...head.left, people: rows.map(x => x.p) }, at: rows.map(x => ({ k: x.k, r: x.r })), top: reads.flatMap(r => r.top || []), pics: reads, lost };
}
/**
 * An overtime picture: your line, and the lines of people who are on your rota already (people: fieldteam.js rotaPeople). The reader looks
 * for nobody else, so no other name, number or phone of that sheet ever gets here. → { year, month, n, from, mine, mates, ask }
 */
export function understandField(read, { name = '', now = new Date(), me = null, month = null, myRow = null } = {}) {
  const guess = monthOfPicture(read, name, now), when = month ? { ...guess, ...month, sure: true } : guess, N = read.g.n, n = Math.min(N, new Date(when.year, when.month, 0).getDate()), own = (p) => p && me && ((me.id && p.id === String(me.id)) || (!me.id && norm(p.name) === norm(me.name)));
  const row = (p, r) => ({ r, person: p, known: true, by: p.by, cells: read.cells.slice(r * N, r * N + n) }); let i = myRow; if (i == null) { i = read.left.people.findIndex(own); if (i < 0) i = null; }
  const mine = i == null ? null : row(read.left.people[i] && own(read.left.people[i]) ? read.left.people[i] : { ...(read.left.people[i] || {}), id: me?.id || '', name: me?.name || '', by: 'you', sure: true }, i);
  const mates = read.left.people.map((p, r) => (p?.known && r !== i && !own(p) ? { ...row(p, r), ok: !!p.sure } : null)).filter(x => x && x.cells.some(c => c.code));
  const doubt = (x) => x.cells.filter(c => c.p < SURE && !c.absent).map(c => ({ row: x, cell: c, from: c.d, to: c.d }));
  return { ...when, field: true, n, from: read.g.first || 1, rows: mine ? [mine, ...mates] : mates, mine, mates, prev: null, ask: { month: !when.sure, cells: [...(mine ? doubt(mine) : []), ...mates.flatMap(doubt)], people: mates.filter(x => !x.ok), hours: [] } };
}
