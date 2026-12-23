// A schedule that arrives as a PDF (the sheet "printed" to PDF, as it is passed round on WhatsApp) → the same grid of cells the
// Excel reader gives, so one parser reads both. Pure: it takes the text pieces of each page with their place on the page
// ({ x, y, w, h, s }, y growing downwards) and rebuilds the table from where things sit:
//   · the line that counts 1, 2, 3 … 28+ from left to right gives the day columns,
//   · the labels beside it (SN, HMG-ID, NAME, Title, Mobile #) give the columns on the left,
//   · every line under it is one person; a code belongs to the day whose column it sits in, so empty days stay empty,
//   · the code table ("Shift | Regular Hours | Location") and the unit and month cells above it are kept as rows too.
// Colours and outlines do not survive in a PDF's text (the MCI outline, the cell colours): the app carries those over itself.
const str = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const median = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const mid = (c) => (c.x + c.x1) / 2;

/** Pieces → lines, top to bottom: a line holds the pieces within `tol` under its first piece. */
function toLines(items, tol) {
  const out = [];
  for (const it of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const L = out[out.length - 1];
    if (L && it.y - L.y <= tol) L.items.push(it); else out.push({ y: it.y, items: [it] });
  }
  for (const L of out) L.items.sort((a, b) => a.x - b.x);
  return out;
}
/** Pieces of one line → cells: pieces closer than `gap` are one cell (a PDF may cut a cell's text into words). A cell keeps
 *  its pieces, so two cells that touch (a long name running up to the title) can be taken apart again. */
function toCells(lineItems, gap) {
  const out = [];
  for (const it of lineItems) {
    const c = out[out.length - 1];
    if (c && it.x - c.x1 < gap) { c.parts.push(it); c.x1 = Math.max(c.x1, it.x1); }
    else out.push({ x: it.x, x1: it.x1, y: it.y, parts: [it] });
  }
  for (const c of out) c.s = joinParts(c.parts);
  return out;
}
const joinParts = (parts) => str(parts.map((p, k) => (k && p.x - parts[k - 1].x1 > (p.h || 6) * 0.08 ? ' ' : '') + p.s).join(''));
const DAY = (i) => /^\d{1,2}$/.test(i.s) && +i.s >= 1 && +i.s <= 31;

/** The header of the table on one page: where each day's column and each label sits. null when the page has no such line. */
function findGeometry(items, h) {
  const tol = h * 0.42, gap = h * 0.7;
  let dayLine = null;
  for (const L of toLines(items.filter(DAY), tol)) {
    const cols = {}; let next = 1;
    for (const i of L.items) if (+i.s === next) { cols[next] = mid(i); next++; }
    if (next - 1 >= 28) { dayLine = { y: L.y, cols, n: next - 1 }; break; }
  }
  if (!dayLine) return null;
  const { cols, n } = dayLine, pitch = median(Array.from({ length: n - 1 }, (_, k) => cols[k + 2] - cols[k + 1])) || 12;
  const left = cols[1] - pitch / 2, right = cols[n] + pitch / 2;
  const inZone = (i) => mid(i) >= left && mid(i) <= right;
  const wd = toLines(items.filter(i => /^(sun|mon|tue|wed|thu|fri|sat)/i.test(i.s) && inZone(i) && Math.abs(i.y - dayLine.y) <= h * 4), tol)
    .filter(L => L.items.length >= 20).sort((a, b) => Math.abs(a.y - dayLine.y) - Math.abs(b.y - dayLine.y))[0] || null;
  const top = Math.min(dayLine.y, wd ? wd.y : dayLine.y), bottom = Math.max(dayLine.y, wd ? wd.y : dayLine.y);
  const labelItems = items.filter(i => i.x1 < left && i.y >= top - h * 1.2 && i.y <= bottom + h * 0.45);
  const labels = toLines(labelItems, tol).flatMap(L => toCells(L.items, gap)).sort((a, b) => a.x - b.x);
  if (!labels.some(l => l.s.toUpperCase() === 'NAME')) return null;
  const weekdays = {};
  if (wd) for (const i of wd.items) { const d = nearestDay(cols, n, mid(i)); if (!weekdays[d]) weekdays[d] = i.s; }
  return { cols, n, left, right, top, bottom, labels, weekdays };
}
function nearestDay(cols, n, x) { let best = 1; for (let d = 2; d <= n; d++) if (Math.abs(cols[d] - x) < Math.abs(cols[best] - x)) best = d; return best; }

/** The people lines of one page, as { left: cells before the days, days: { day: code } }. */
function dataLines(items, geo, h, fromY) {
  const tol = h * 0.42, gap = h * 0.7, out = [];
  for (const L of toLines(items.filter(i => i.y > fromY), tol)) {
    const left = toCells(L.items.filter(i => mid(i) < geo.left), gap), days = {};
    for (const i of L.items) { const x = mid(i); if (x >= geo.left && x <= geo.right) { const d = nearestDay(geo.cols, geo.n, x); days[d] = days[d] ? `${days[d]}${i.s}` : i.s; } }
    if (left.length || Object.keys(days).length) out.push({ left, days });
  }
  return out;
}
/** Which label column each left-hand cell belongs to: the label it sits under. Names are left-aligned and may not reach under
 *  the word NAME, so a second pass uses the span the column's other cells cover; a cell that lies across two columns (a long
 *  name touching the title) is taken apart and each piece goes to the column it mostly sits in. */
function placeLeft(rows, labels) {
  const over = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x, b.x);
  const span = labels.map(l => ({ x: l.x, x1: l.x1 }));
  for (const r of rows) for (const c of r.left) {
    const hit = labels.map((l, k) => k).filter(k => over(c, labels[k]) > 0);
    if (hit.length === 1) { const k = hit[0]; c.col = k; span[k].x = Math.min(span[k].x, c.x); span[k].x1 = Math.max(span[k].x1, c.x1); }
  }
  const best = (c) => {
    let k = -1, o = 0; span.forEach((s, j) => { const v = over(c, s); if (v > o) { o = v; k = j; } });
    if (k < 0) { let d = Infinity; labels.forEach((l, j) => { const dd = Math.abs(mid(l) - mid(c)); if (dd < d) { d = dd; k = j; } }); }
    return k;
  };
  for (const r of rows) {
    const done = [];
    for (const c of r.left) {
      if (c.col !== undefined) { done.push(c); continue; }
      const across = span.filter(s => over(c, s) > 0).length;
      if (across < 2 || c.parts.length < 2) { c.col = best(c); done.push(c); continue; }
      const by = new Map();
      for (const p of c.parts) { const k = best(p); if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
      for (const [k, parts] of by) done.push({ x: parts[0].x, x1: Math.max(...parts.map(p => p.x1)), s: joinParts(parts), col: k, parts });
    }
    r.left = done;
  }
}
/** The code table and the unit / month cells above the header → rows the legend reader understands. */
export function topRows(items, geo, h) {
  const tol = h * 0.42, gap = h * 0.7, rows = [];
  const lines = toLines(items.filter(i => i.y < geo.top - h * 1.2), tol).map(L => toCells(L.items, gap));
  const at = lines.findIndex(cs => cs.some(c => c.s.toLowerCase() === 'shift'));
  if (at >= 0) {
    const head = lines[at], keep = head.map(c => /^shift$|hour|desc|locat|^site/i.test(c.s));
    const order = head.map((c, k) => k).filter(k => keep[k]);
    rows.push([null, ...order.map(k => head[k].s)]);
    for (let r = at + 1; r < lines.length; r++) {
      if (lines[r].some(c => /habib|unit\s*\/|month\s*&/i.test(c.s))) break;
      const vals = {};
      for (const c of lines[r]) { let k = 0; head.forEach((l, j) => { if (Math.abs(mid(l) - mid(c)) < Math.abs(mid(head[k]) - mid(c))) k = j; }); if (keep[k]) vals[k] = vals[k] ? `${vals[k]} ${c.s}` : c.s; }
      if (Object.keys(vals).length) rows.push([null, ...order.map(k => vals[k] || null)]);
    }
    rows.push([null]);
  }
  for (const cs of lines) cs.forEach((c, k) => { if (/^(unit\s*\/\s*department|month\s*&\s*year)$/i.test(c.s) && cs[k + 1]) rows.push([null, c.s, cs[k + 1].s]); });
  return rows;
}

/** pages: [[{ x, y, w, h, s }, …], …] → { grid, people } in the Excel reader's shape (row 0 and column 0 unused), or null when
 *  no page holds a schedule table. A table that runs over several pages is joined. */
export function pdfGrid(pages) {
  const clean = (pages || []).map(items => (items || []).filter(i => str(i.s)).map(i => ({ x: +i.x, y: +i.y, x1: +i.x + (+i.w || 0), h: +i.h || 0, s: str(i.s) })));
  let geo = null, head = null; const rows = [];
  for (const items of clean) {
    const h = median(items.map(i => i.h).filter(v => v > 0)) || 6;
    const g = findGeometry(items, h);
    if (g && !geo) { geo = g; head = topRows(items, g, h); }
    if (!geo) continue;
    const use = g || geo;   // a later page without its own header keeps the first page's columns
    rows.push(...dataLines(items, use, h, g ? g.bottom + h * 0.45 : -Infinity));
  }
  if (!geo) return null;
  placeLeft(rows, geo.labels);
  const k = geo.labels.length, grid = [[null], ...head];
  grid.push([null, ...geo.labels.map(l => l.s), ...Array.from({ length: geo.n }, (_, d) => d + 1)]);
  grid.push([null, ...Array(k).fill(null), ...Array.from({ length: geo.n }, (_, d) => geo.weekdays[d + 1] || null)]);
  for (const r of rows) {
    const row = [null, ...Array(k + geo.n).fill(null)];
    for (const c of r.left) row[1 + c.col] = row[1 + c.col] ? `${row[1 + c.col]} ${c.s}` : c.s;
    for (const [d, v] of Object.entries(r.days)) row[k + (+d)] = v;
    grid.push(row);
  }
  return { grid, people: rows.length };
}
