// A picture of a schedule → the same grid of cells the Excel reader gives, with how sure each cell is. Pure (photo-geom.js finds the
// table, photo-net.js reads the letters); photo-work.js runs it off the main thread. What the picture cannot say for certain is
// marked, never guessed quietly: photo-ui.js shows those cells beside their piece of the picture before anything is saved.
import { toPic, turn, straighten, dayLines, rowLines, leftLines, sampler } from './photo-geom.js';
import { sameName, onlyName } from './names.js';
import { run, scoreText, greedy, idsOf, HIGH, CAP } from './photo-net.js';

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const dist = (a, b) => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return Math.sqrt(x * x + y * y + z * z); };
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Codes any schedule may use; the ones of your saved schedules are added to these. */
const CODES = ['D1', 'D2', 'D3', 'D4', 'D5', 'N1', 'N2', 'N3', 'N4', 'N5', 'E1', 'E2', 'E3', 'E4', 'E5', 'D', 'N', 'E', 'DV', 'PR', 'OR', 'AD', 'AB', 'AL', 'EL', 'SL', 'VL', 'AL/EL', 'Em\\L', 'SF', 'NA', 'HQ', 'RUH', 'SPD', 'STC', 'OFF', 'O'];
const BARS = ['Annual Leave', 'Riyadh Season', 'Sick Leave', 'Emergency Leave', 'Eid Leave', 'Maternity Leave', 'Exam Leave', 'Study Leave', 'Business Leave', 'Vacation', 'Orientation', 'Transfer', 'Resigned', 'Off Request', 'Off Project', 'End of Contract', 'Training', 'NA', 'AL', 'SL', 'EL', 'VL', 'AL/EL', 'OFF'];

/** One crop of the picture as the reader wants it: 24 high, capitals 14 high, 0 = background, 1 = letters. */
function inkOf(rgb, w) {
  const e = Math.min(3, Math.floor(w / 6)), bg = [0, 0, 0], col = [];
  for (let q = 0; q < 3; q++) { col.length = 0; for (const [a, b] of [[2, 5], [19, 22]]) for (let y = a; y < b; y++) for (let x = 0; x < w; x++) col.push(rgb[(y * w + x) * 3 + q]); bg[q] = medianMid(col); }
  const far = []; for (let y = 6; y < 18; y++) for (let x = e; x < w - e; x++) { const i = (y * w + x) * 3, a = rgb[i] - bg[0], b = rgb[i + 1] - bg[1], c = rgb[i + 2] - bg[2]; far.push([a * a + b * b + c * c, a, b, c]); }
  far.sort((a, b) => b[0] - a[0]); const k = Math.max(4, Math.floor(far.length * 0.08)), u = [0, 0, 0]; for (let i = 0; i < k && i < far.length; i++) { u[0] += far[i][1] / k; u[1] += far[i][2] / k; u[2] += far[i][3] / k; }
  const n = Math.hypot(...u), out = new Float32Array(HIGH * w); if (n < 1) return { x: out, power: 0 }; const m = n * Math.max(n, 26);
  for (let i = 0; i < out.length; i++) { const j = i * 3, v = ((rgb[j] - bg[0]) * u[0] + (rgb[j + 1] - bg[1]) * u[1] + (rgb[j + 2] - bg[2]) * u[2]) / m; out[i] = v < 0 ? 0 : v > 1.25 ? 1.25 : v; }
  return { x: out, power: n };
}
const medianMid = (a) => { const s = Float32Array.from(a).sort(), m = s.length >> 1; return s.length & 1 ? s[m] : (s[m] + s[m - 1]) / 2; };

class Table {
  constructor(img, net) {
    const max = Math.max(img.width, img.height); this.net = net;
    this.p = toPic(img, 1900); this.fine = this.p.k === 1 ? this.p : toPic(img, Math.max(1900, Math.min(3800, max / Math.max(1, Math.floor(this.p.k / 2)))));
    this.s = straighten(this.p); this.get = sampler(this.fine); this.r = this.p.k / this.fine.k;
  }
  /** colour of the flat picture at (u, v) */
  px(u, v) { const f = this.s.flat, x = Math.max(0, Math.min(f.w - 1, Math.round(u))), y = Math.max(0, Math.min(f.h - 1, Math.round(v))), i = (y * f.w + x) * 3; return [f.c[i], f.c[i + 1], f.c[i + 2]]; }
  /** a line of text centred on (uc, vc), `wide` pixels of the flat picture, never looking outside `box` */
  crop(uc, vc, wide, cap, box, bg = null) {
    const q = cap / CAP, w = Math.max(14, Math.min(420, Math.round(wide / q))), rgb = new Float32Array(HIGH * w * 3), k = this.r, off = (k - 1) / 2;
    for (let j = 0, o = 0; j < HIGH; j++) for (let i = 0; i < w; i++, o += 3) {
      let u = uc + (i - w / 2 + 0.5) * q, v = vc + (j - HIGH / 2 + 0.5) * q; if (bg && (u < box[0] - 0.6 || u > box[1] + 0.6 || v < box[2] - 0.6 || v > box[3] + 0.6)) { rgb[o] = bg[0]; rgb[o + 1] = bg[1]; rgb[o + 2] = bg[2]; continue; } if (u < box[0]) u = box[0]; else if (u > box[1]) u = box[1]; if (v < box[2]) v = box[2]; else if (v > box[3]) v = box[3];
      const [x, y] = this.s.at(u, v); this.get(x * k + off, y * k + off, rgb, o);
    }
    return { ...inkOf(rgb, w), w };
  }
  look(uc, vc, wide, cap, box, bg = null) { const c = this.crop(uc, vc, wide, cap, box, bg); return { ...run(this.net, c.x, c.w), power: c.power }; }
}
/** The colour that most of these pixels agree with. */
function groundOf(px) {
  let bg = px[0] || [255, 255, 255], most = -1; const every = Math.max(1, Math.floor(px.length / 44)), step = Math.max(1, Math.floor(px.length / 220)), N = Math.ceil(px.length / step), F = new Float32Array(N * 3); for (let k = 0; k < N; k++) { const p = px[k * step]; F[k * 3] = p[0]; F[k * 3 + 1] = p[1]; F[k * 3 + 2] = p[2]; }
  for (let i = every >> 1; i < px.length; i += every) { const [a, b, c] = px[i]; let n = 0; for (let k = 0; k < F.length; k += 3) { const x = F[k] - a, y = F[k + 1] - b, z = F[k + 2] - c; if (x * x + y * y + z * z < 676) n++; } if (n > most) { most = n; bg = px[i]; } }
  const near = px.filter(p => dist(p, bg) < 26); return near.length ? [0, 1, 2].map(q => medianMid(near.map(p => p[q]))) : bg;
}
/** The inside of a cell, clear of its frame: from each side inwards while the pixels along that side are mostly not the cell's own
 *  colour (a line runs the whole side, a letter never does). */
function clear(t, u0, u1, v0, v1) {
  const w = u1 - u0, h = v1 - v0, mid = []; for (let y = v0 + h * 0.2; y <= v1 - h * 0.2; y += 1) for (let x = u0 + w * 0.16; x <= u1 - w * 0.16; x += 1) mid.push(t.px(x, y));
  const bg = groundOf(mid), side = (f, a, b, room, skip = 0, need = 0.66) => {
    let last = -1; for (let k = 0; k <= room; k += 0.5) { let n = 0, m = 0; for (let z = a; z <= b; z += 1) { if (skip && z > a + skip && z < b - skip) continue; if (dist(t.px(...f(k, z)), bg) > 26) n++; m++; } if (n / m > need) last = k; else if (last >= 0 ? k - last >= 1 : k > 2.2) break; }
    return last < 0 ? 0.4 : last + 0.8;
  };
  // left and right are judged at their two ends, above and below the letters: the stem of a D is no line
  const e = Math.max(1.2, Math.min(w * 0.08, h * 0.12)), u = [u0 + 2.4, u1 - 2.4], a = side((k, z) => [z, v0 + k], u[0], u[1], h * 0.26, 0, 0.84), b = side((k, z) => [z, v1 - k], u[0], u[1], h * 0.26, 0, 0.84);
  const v = [v0 + a + 0.5, v1 - b - 0.5], l = side((k, z) => [u0 + k, z], v[0], v[1], Math.min(w * 0.2, h * 0.4), e), r = side((k, z) => [u1 - k, z], v[0], v[1], Math.min(w * 0.2, h * 0.4), e);
  return [u0 + l, u1 - r, v0 + a, v1 - b];
}
export { Table, clear, cellLook };
/** What a cell looks like: its background, where its letters are, how strong they are. box: [u0, u1, v0, v1] inside the lines. */
function cellLook(t, box) {
  const [u0, u1, v0, v1] = box, px = [], W = Math.max(2, Math.round(u1 - u0) + 1), H = Math.max(2, Math.round(v1 - v0) + 1); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.push(t.px(u0 + x, v0 + y));
  // the background is the colour that most of the cell agrees with: letters and the edges of lines are many shades, the ground is one
  const bg = groundOf(px); const d = px.map(p => dist(p, bg));
  // letters stand clear of the frame, so what is left of a line along the edge is not looked at
  const ex = Math.max(1, Math.round(Math.min(W * 0.08, H * 0.12))), ey = Math.max(1, Math.round(H * 0.1)), mid = []; let y0 = ey, y1 = H - ey; const full = (y) => { const row = px.slice(y * W + ex, y * W + W - ex), m = [0, 1, 2].map(q => medianMid(row.map(p => p[q]))); return dist(m, bg) > 40 && row.filter(p => dist(p, m) < 36).length > row.length * 0.8; }; while (y0 < H * 0.35 && full(y0)) y0++; while (y1 > H * 0.65 && full(y1 - 1)) y1--;   // a row that is all line
  for (let y = y0; y < y1; y++) for (let x = ex; x < W - ex; x++) mid.push(d[y * W + x]);
  const s = Float32Array.from(mid).sort(), top = s[Math.max(0, s.length - 1 - Math.max(5, Math.round(H * H * 0.055)))], low = s[s.length >> 1], cut = Math.max(top * 0.45, 12); let a = W, b = -1, tall = 0;
  const on = []; for (let x = ex; x < W - ex; x++) { let n = 0; for (let y = y0; y < y1; y++) if (d[y * W + x] > cut) n++; on.push(n); }
  // a thin stroke at the very edge with nothing beside it is what is left of the frame
  const need = Math.max(1.5, H * 0.16), N = on.length; for (const f of [i => i, i => N - 1 - i]) { let k = 0; while (k < 4 && on[f(k)] >= (y1 - y0) * 0.9) k++; if (k && k < 3 && on[f(k)] < need) for (let i = 0; i < k; i++) on[f(i)] = 0; }
  on.forEach((n, i) => { if (n > tall) tall = n; if (n >= need) { a = Math.min(a, ex + i); b = ex + i; } });
  return { bg, power: top, noise: low, tall, a: b < 0 ? null : u0 + a, b: b < 0 ? null : u0 + b };
}

/** exp-normalised scores */
function soft(list) { let m = -Infinity; for (const x of list) m = Math.max(m, x.s); let z = 0; for (const x of list) z += Math.exp(x.s - m); for (const x of list) x.p = Math.exp(x.s - m) / z; return list.sort((a, b) => b.p - a.p); }
/** The codes a line may say, best first: every known code, and the letters as they are when no known code fits (at a price). */
function rank(net, look, words, price = 4.5) {
  const list = words.map(w => ({ w: w.w, s: scoreText(look, w.ids) + (w.bias || 0) })), g = greedy(net, look); if (net.blank && words.blank) list.push({ w: '', s: scoreText(look, []) - 1.5 });   // a smudge or a bit of line, no letters
  if (g.s && !words.some(w => w.w === g.s)) { const ids = idsOf(net, g.s); if (ids) list.push({ w: g.s, s: scoreText(look, ids) - price, free: true }); }
  return soft(list);
}
/** Average of several looks at one line (moved and resized a little): a reading that changes with a nudge is not a sure one. */
function rankMany(net, looks, words) {
  const all = looks.map(l => rank(net, l, words)), sum = new Map(); for (const r of all) for (const x of r) { const o = sum.get(x.w) || { w: x.w, p: 0, free: x.free }; o.p += x.p / all.length; sum.set(x.w, o); } return [...sum.values()].sort((a, b) => b.p - a.p);
}

const FAIL = (code, text) => Object.assign(new Error(text), { code });

/** img: { data (RGBA), width, height }. know: { codes: [], people: [{ id, name, mobile, title }] } from the saved schedules. */
export function readPicture(img, net, know = {}, step = () => {}) {
  let bare = null;
  for (const q of [0, 1, 3, 2]) { step(q ? 'Turning the picture' : 'Finding the table'); const t = new Table(turn(img, q), net), g = findTable(t, know); if (g && !g.nohead?.xs) return { ...readTable(t, g, know, step), turned: q }; if (g && !bare) bare = { t, ...g.nohead }; }
  if (bare) throw Object.assign(FAIL('nohead', 'The day numbers are not in this picture'), { bare });
  throw FAIL('none', 'No schedule table found in this picture');
}

/** Day columns, rows and the line that counts 1, 2, 3 … → geometry, or null */
export function findTable(t, know = {}) {
  const { s, net } = t, d = dayLines(s); if (!d) return null; const xs = d.xs, pitch = median(xs.slice(1).map((x, i) => x - xs[i]));
  const ys = rowLines(s, xs[0], xs[xs.length - 1], d.v0, d.v1); if (ys.length < 4) return null;
  const box = (c, r) => clear(t, xs[c], xs[c + 1], ys[r], ys[r + 1]);
  const days = Array.from({ length: 31 }, (_, i) => ({ w: String(i + 1), ids: idsOf(net, String(i + 1)) }));
  const N = xs.length - 1, heights = ys.slice(1).map((y, i) => y - ys[i]), hm = median(heights);
  let best = null; const rowsTried = Math.min(ys.length - 1, 14);
  const readRow = (r, words, cap) => { const out = []; for (let c = 0; c < N; c++) { const b = box(c, r), k = cellLook(t, b); if (k.a == null || k.power < 14) { out.push(null); continue; } const wide = Math.max(k.b - k.a, cap * 0.6) + cap * 0.8; out.push(rank(net, t.look((k.a + k.b) / 2, (ys[r] + ys[r + 1]) / 2, wide, cap, b, k.bg), words)); } return out; };
  for (let r = 0; r < rowsTried; r++) for (const cap of [0.52, 0.66].map(f => Math.min(f * (ys[r + 1] - ys[r]), hm * 0.8))) {
    const cells = readRow(r, days, cap); const P = cells.map(x => { const m = new Float32Array(32).fill(-7); if (x) for (const q of x) if (!q.free && +q.w) m[+q.w] = Math.max(-7, Math.log(q.p + 1e-9)); return m; });
    for (let off = -23; off <= Math.min(N - 10, 40) || off <= N - 7 && N < 18; off++) { let sum = 0, n = 0, good = 0; for (let c = Math.max(0, off); c < N && c - off < 31; c++) { const v = P[c][c - off + 1]; sum += v + 3.4; n++; if (v > -0.7) good++; } if (good >= Math.min(9, N * 0.7) && good >= n * 0.45 && (!best || sum > best.sum)) best = { sum, r, off, good, n, cap, P }; }
  }
  if (!best) {   // no day numbers: they are taken from the picture before this one (same sheet, scrolled down), or from the owner's word
    const w = s.flat.w, H = know.head; let off = null; if (ys.length < 5) return null;
    if (H?.day) off = 1 - H.day; else if (H?.X) { let b = 0.4 * pitch; for (let o = -20; o < N - 8; o++) { let sum = 0, k = 0; for (let i = 0; i < H.X.length; i++) if (o + i >= 0 && o + i <= N) { sum += Math.abs(xs[o + i] - H.X[i] * w); k++; } if (k > 12 && sum / k < b) { b = sum / k; off = o; } } }
    if (off == null) return { nohead: { xs, ys } }; const n = Math.min(H.n || 31, N - off), first = Math.max(1, 1 - off);
    return { X: Array.from({ length: n + 1 }, (_, i) => xs[off + i] ?? xs[0] + pitch * (off + i)), Y: ys, top: ys[0], under: ys[0], n, first, week: H.week || null, pitch, hm, headGood: 0, nohead: true };
  }
  // the last day: 29, 30 and 31 count only where the header says so
  let n = Math.min(31, N - best.off), loose = false; for (let k = n; k > 28; k--) { const l = best.P[best.off + k - 1], top = Math.max(...l); if (l[k] >= -1.2) break; if (top > -7 && top < -0.35) { loose = true; continue; } if (l[k] < -2.5) n = k - 1; }   // too blurred to read: the month's own length decides (photo-rota.js)
  const first = Math.max(1, 1 - best.off), X = Array.from({ length: n + 1 }, (_, i) => (best.off + i < 0 ? xs[0] - pitch * (-best.off - i) : xs[best.off + i]));   // days before `first` are cut off
  // the weekday line is just under the numbers (or just above): seven ways to read it, the one that fits most columns
  let week = null; const shown = n - first + 1, wids = WEEK.map(w => [w, w.toUpperCase()].map(x => idsOf(net, x)));
  for (const r of [best.r + 1, best.r - 1, best.r + 2]) {
    if (r < 0 || r >= ys.length - 1 || (week && r > best.r + 1)) continue; const h = ys[r + 1] - ys[r]; let top = null;
    for (const cap of [0.42, 0.52, 0.62].map(f => Math.min(f * h, hm * 0.8))) {
      const P = Array.from({ length: n }, (_, i) => { const c = best.off + i; if (c < 0) return null; const b = box(c, r), k = cellLook(t, b); if (k.a == null || k.power < 14) return null; const l = t.look((k.a + k.b) / 2, (ys[r] + ys[r + 1]) / 2, Math.max(k.b - k.a, cap * 1.6) + cap * 0.8, cap, b, k.bg), v = wids.map(q => Math.max(...q.map(ids => scoreText(l, ids)))), g = greedy(net, l); return { p: soft(v.map((s, w) => ({ s, w }))).reduce((o, x) => { o[x.w] = x.p; return o; }, []), like: Math.max(...v) - g.sure }; });
      const fits = WEEK.map((_, f) => ({ first: f, sum: P.reduce((a, x, i) => a + (x ? Math.log(Math.max(0.02, x.p[(f + i) % 7])) : 0), 0), good: P.filter((x, i) => x && x.p[(f + i) % 7] > 0.5).length })).sort((a, b) => b.sum - a.sum), seen = P.filter(Boolean).length;
      if (seen >= shown * 0.6 && fits[0].good >= seen * 0.25 && fits[0].sum - fits[1].sum > shown * 0.7 && (!top || fits[0].sum > top.sum)) top = { ...fits[0], r, gap: fits[0].sum - fits[1].sum };
    }
    if (top && (!week || top.sum > week.sum)) week = top;
  }
  const start = Math.max(best.r, week ? week.r : best.r) + 1, headTop = Math.min(best.r, week ? week.r : best.r);
  return { X, Y: ys.slice(start), top: ys[headTop], under: ys[start], n, loose, first, week, pitch, hm: median(ys.slice(start + 1).map((y, i) => y - ys[start + i])) || hm, headGood: best.good / Math.min(shown, best.n) };
}

/** The letters' size and height in the cells: tried on a sample, the pair the reader is surest with. */
function tuneSize(t, looks, words, hm, seen) {
  const pick = looks.filter(k => k.power > 40).sort((a, b) => b.power - a.power), n = Math.min(26, pick.length); if (!n) return { cap: hm * 0.55, dy: 0 };
  const some = Array.from({ length: n }, (_, i) => pick[Math.floor(i * pick.length / n)]), tryAt = (cap, dy) => { let s = 0; for (const k of some) { const wide = Math.max(k.b - k.a, cap * 0.6) + cap * 0.8, r = rank(t.net, t.look((k.a + k.b) / 2, k.mid + dy, wide, cap, k.box, k.bg), words); s += Math.log(r[0].p + 1e-6) + Math.max(-12, r[0].s) * 0.25; } return s; };
  let best = null; for (const f of seen ? [1, 0.94, 1.06].map(q => q * seen / hm) : [0.42, 0.5, 0.58, 0.67]) { const s = tryAt(hm * f, 0); if (!best || s > best.s) best = { s, cap: hm * f, dy: 0 }; }
  for (const [df, dy] of seen ? [[1, -0.04], [1, 0.04]] : [[1, -0.09], [1, 0.09], [0.93, 0], [1.08, 0]]) { const cap = best.cap * df, y = best.dy + dy * hm, s = tryAt(cap, y); if (s > best.s) best = { s, cap, dy: y }; }
  return best;
}

/** Where the letters stand: their height, and for each row the middle of its line. The lines of a table drawn with thick or coloured
 *  frames can sit a pixel off, the letters of one row never do. */
function lettersAt(t, g, cells) {
  const R = g.Y.length - 1, by = Array.from({ length: R }, () => []), rgb = new Float32Array(3), hs = [], k = t.r, off = (k - 1) / 2;
  for (const c of cells) if (c.a != null && c.power > 55) by[c.r].push(c);
  const all = by.map((row, r) => { const out = [], q = Math.max(1, row.length / 14); for (let i = 0; i < row.length; i += q) {
    const c = row[Math.floor(i)], y0 = g.Y[r] - 1.5, y1 = g.Y[r + 1] + 1.5, n = Math.round((y1 - y0) * 4), xs = [], P = new Float32Array(n + 1); for (let x = c.a; x <= c.b; x += 0.5) xs.push(x);
    const D = []; for (let j = 0; j <= n; j++) { const v = []; for (const x of xs) { const [px, py] = t.s.at(x, y0 + j / 4); t.get(px * k + off, py * k + off, rgb, 0); v.push([rgb[0] - c.bg[0], rgb[1] - c.bg[1], rgb[2] - c.bg[2]]); } D.push(v); }
    const far = []; for (let j = Math.round(n * 0.3); j <= n * 0.7; j++) for (const v of D[j]) far.push(v); far.sort((a, b) => Math.hypot(...b) - Math.hypot(...a)); const top = far.slice(0, Math.max(3, far.length * 0.12 | 0)), u = [0, 1, 2].map(z => top.reduce((a, v) => a + v[z], 0) / top.length), m = u[0] ** 2 + u[1] ** 2 + u[2] ** 2; if (m < 900) continue;
    for (let j = 0; j <= n; j++) { const v = D[j].map(d => Math.max(0, (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / m)).sort((a, b) => b - a), z = Math.max(2, Math.round(v.length * 0.3)); let sum = 0; for (let i = 0; i < z; i++) sum += v[i]; P[j] = sum / z; }
    let s = Math.round(n / 2), peak = 0; for (let j = Math.round(n * 0.3); j <= n * 0.7; j++) if (P[j] > peak) { peak = P[j]; s = j; } let a = s, b = s; while (a > 0 && P[a - 1] > peak * 0.5) a--; while (b < n && P[b + 1] > peak * 0.5) b++; if (a > 0 && b < n) out.push({ h: (b - a + 1) / 4, m: y0 + (a + b) / 8 });
  } out.forEach(o => hs.push(o.h)); return out; });
  if (hs.length < 8) return null; const cap = median(hs), dy = all.map((l, r) => { const v = l.filter(o => Math.abs(o.h - cap) < cap * 0.22).map(o => o.m - (g.Y[r] + g.Y[r + 1]) / 2); return v.length > 1 ? median(v) : null; }), mid = median(dy.filter(v => v != null));
  return { cap, dy: dy.map(v => v == null || Math.abs(v - mid) > cap * 0.45 ? mid : v) };
}

/** How many letters differ between two texts. */
function letterGap(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; }

function readTable(t, g, know, step) {
  const { net, s } = t, { X, Y, n } = g, own = new Set(know.codes || []), F = know.field || [], wordOf = (w, bias) => ({ w, ids: idsOf(net, w), bias }), short = [...new Set([...CODES, ...own])].filter(w => w && w.length <= 9); let words = short.map(w => wordOf(w, own.has(w) ? 0 : -1)).filter(w => w.ids);
  const bars = [...new Set([...BARS, ...(know.bars || [])])].map(w => ({ w, ids: idsOf(net, w) })).filter(w => w.ids);
  const R = Y.length - 1, cells = [], longBars = bars.map(b => b.w).filter(w => w.length >= 8);
  step('Reading the cells');
  for (let r = 0; r < R; r++) for (let d = 1; d <= n; d++) { if (d < g.first) { cells.push({ r, d, box: [X[d - 1], X[d], Y[r], Y[r + 1]], mid: (Y[r] + Y[r + 1]) / 2, a: null, b: null, bg: [255, 255, 255], power: 0, tall: 0, absent: true }); continue; } const box = clear(t, X[d - 1], X[d], Y[r], Y[r + 1]); cells.push({ r, d, box, mid: (Y[r] + Y[r + 1]) / 2, ...cellLook(t, box) }); }
  const at = (r, d) => cells[r * n + d - 1];
  // the letters' own line, then every cell again, cut close round it: what is left of a frame above or below is out of the way
  const at0 = lettersAt(t, g, cells); if (at0) for (const c of cells) { if (c.absent) continue; c.mid += at0.dy[c.r]; const z = at0.cap * 0.5 + 0.9; c.out = c.box; c.box = [c.box[0], c.box[1], c.mid - z, c.mid + z]; Object.assign(c, { a: null, b: null }, cellLook(t, c.box)); }
  // no line between two days: one bar over several days ("Annual Leave")
  const seam = (r, d) => {   // each height for itself: is there something at the edge that is neither the colour just left of it nor just right of it?
    const A = at(r, d).out || at(r, d).box, B = at(r, d + 1).out || at(r, d + 1).box, v0 = Math.max(A[2], B[2]), v1 = Math.min(A[3], B[3]), line = [], turn = [], q = Math.max(3, g.pitch * 0.2);
    for (let y = v0; y <= v1 + 0.01; y += 0.5) { const l = t.px(X[d] - q, y), r2 = t.px(X[d] + q, y); let m = 0; for (const k of [-1, 0, 1]) { const p = t.px(X[d] + k, y); m = Math.max(m, Math.min(dist(p, l), dist(p, r2))); } line.push(m); let c = 1e9; for (const i of [1, 1.7, 2.3]) for (const j of [1, 1.7, 2.3]) c = Math.min(c, dist(t.px(X[d] - q * i, y), t.px(X[d] + q * j, y))); turn.push(c); }
    line.sort((x, y) => x - y); turn.sort((x, y) => x - y); const i = Math.floor(line.length * 0.12); return !line.length || turn[i] > 60 ? 99 : line[i];   // a line runs the whole height, a letter has gaps above, below or in it
  };
  const seams = g.seams = []; for (let r = 0; r < R; r++) for (let d = 1; d < n; d++) seams.push(d < g.first ? 99 : seam(r, d)); const line = median(seams.filter(v => v > 25 && v !== 99)) || 60, open = Math.max(14, Math.min(38, 0.28 * line)), faint = Math.max(open, Math.min(95, 0.5 * line));
  // the overtime sheet has codes of its own (some with stars): told from a sample of the cells, then only those are looked for
  if (F.length) {
    const own2 = new Set(short), fw = F.flatMap(w => [w, `${w}*`, `${w}**`]).map(w => wordOf(w, /\*/.test(w) ? -0.7 : 0)).filter(w => w.ids), some = cells.filter(c => c.a != null && c.power > 40 && c.tall > 2), k = Math.max(1, some.length / 40), h = at0?.cap || g.hm * 0.55; let a = 0, b = 0;
    for (let i = 0; i < some.length; i += k) { const c = some[Math.floor(i)], w = rank(net, t.look((c.a + c.b) / 2, c.mid, Math.max(c.b - c.a, h * 0.6) + h * 0.8, h, c.box, c.bg), [...words, ...fw])[0]; if (w.free) continue; if (own2.has(w.w)) b++; else a++; }
    if (a > 4 && a > b) { words = [...fw, ...['OFF', 'AL'].map(w => wordOf(w, -1))]; g.field = true; }
  }
  words.blank = true;
  const { cap, dy } = tuneSize(t, cells.filter(c => c.a != null), words, g.hm, at0?.cap); g.cap = cap; g.at0 = at0;
  const mid = (c) => c.mid + dy, wideOf = (a, b) => Math.max(b - a, cap * 0.6) + cap * 0.8;
  const empty = Math.max(16, median(cells.filter(c => c.power < 45).map(c => c.power)) * 2.2);
  for (let r = 0; r < R; r++) {
    for (let d = 1; d <= n;) {
      // first the longest stretch without a clear line: it is a bar if it reads as one; else shorter stretches, else day by day
      const reach = (lim) => { let e = d; while (e < n && seams[r * (n - 1) + e - 1] < lim) e++; return e; }, far = reach(faint), e = reach(open);
      if (far > d && bar(r, d, far, true)) { d = far + 1; continue; }
      // a long word can cross the lines' place all the way: a stretch of one strong colour is tried as a bar as well
      const c0 = at(r, d).bg, vivid = Math.max(...c0) - Math.min(...c0) > 60 || Math.max(...c0) < 90; let one = d; if (vivid) while (one < n && dist(at(r, one + 1).bg, c0) < 45) one++;
      if (one > d && one !== far && bar(r, d, one, true)) { d = one + 1; continue; }
      if (e > d && bar(r, d, e, false)) { d = e + 1; continue; }
      single(at(r, d)); d++;
    }
    if (r % 4 === 3) step('Reading the cells', r / R);
  }
  function bar(r, d, e, strict) {
    const box = [X[d - 1] + 2, X[e] - 2, Math.max(at(r, d).box[2], at(r, e).box[2]), Math.min(at(r, d).box[3], at(r, e).box[3])], k = cellLook(t, box), fill = (code, p, alt = []) => { for (let q = d; q <= e; q++) Object.assign(at(r, q), { code, p, alt, bar: [d, e], bg: k.bg }); return true; };
    if (k.a == null || k.power < (strict ? 18 : empty * 0.8)) return strict ? false : fill('', 1);
    const w = k.b - k.a; if (w > cap * 13 || (e - d > 1 && Math.abs((k.a + k.b) / 2 - (X[d - 1] + X[e]) / 2) > g.pitch * 1.2)) return false;   // a bar's words stand in its middle
    const looks = [cap, cap * 1.12, cap * 0.9].map(c => t.look((k.a + k.b) / 2, mid(at(r, d)), wideOf(k.a, k.b), c, box, k.bg)), rk = rankMany(net, looks, bars), b = rk[0]; if (!b) return false;
    const best = b.free || b.p < 0.8 ? closest(rk) : null; if (best) return fill(best, 0.9, [{ w: best, p: 0.9 }, ...rk.slice(0, 2)]);
    if (strict) return !b.free && b.p > 0.8 && (b.w.length > 5 || e - d > 1) ? fill(b.w, b.p, rk.slice(0, 4)) : false;
    if (b.free && (!/[a-z]{3}/.test(b.w) || w < cap * 2.5)) return false;
    return fill(b.w, b.free ? Math.min(b.p, 0.6) : b.p, rk.slice(0, 4));
  }
  /** "Ryadh 5ea10n" → "Riyadh Season": a long word read with a few letters wrong is the known one it is nearest to (and still asked about) */
  function closest(rk) {
    let best = null; for (const x of rk.filter(x => x.free && x.w.length >= 6).slice(0, 4)) for (const w of longBars) { const d = letterGap(x.w.toLowerCase(), w.toLowerCase()) / Math.max(w.length, x.w.length); if (!best || d < best.d) best = { w, d }; } return best && best.d <= 0.42 ? best.w : null;
  }
  function single(c) {
    if (c.absent) { c.code = ''; c.p = 1; return; }
    if (at0 && c.tall < cap * 0.38) { c.code = ''; c.p = 1; c.dirty = c.power >= empty; return; }   // no stroke stands up: the edge of a line, not a letter
    if (c.a == null || c.power < empty) { c.code = ''; c.p = c.power < empty * 0.75 || c.a == null ? 1 : 0.9; return; }
    c.looks = [t.look((c.a + c.b) / 2, mid(c), wideOf(c.a, c.b), cap, c.box, c.bg)]; words.blank = c.tall < cap * 0.62 || c.power < 110; let rk = rank(net, c.looks[0], words);
    if (rk[0].p < 0.985 || rk[0].free) { const m = (c.a + c.b) / 2; for (const [dx, f, y] of [[0.12, 1, 0], [-0.12, 1, 0], [0, 1.1, 0], [0, 0.91, 0], [0, 1, 0.08], [0, 1, -0.08]]) c.looks.push(t.look(m + dx * cap, mid(c) + y * cap, wideOf(c.a, c.b), cap * f, c.box, c.bg)); rk = rankMany(net, c.looks, words); }
    c.rk = rk; c.code = rk[0].w; c.p = rk[0].p; c.free = !!rk[0].free;
  }
  // a coloured cell with nothing readable in it is no day off yet: most empty cells share one background, the others are asked about
  // (black and grey ones only as a stretch: one or two grey days are a weekend)
  const blank = cells.filter(c => !c.code && !c.rk && !c.absent), plain = [0, 1, 2].map(q => median(blank.map(c => c.bg[q]))), odd = (c) => c && !c.code && !c.rk && dist(c.bg, plain) > 70, strong = (c) => { const hi = Math.max(...c.bg), gap = hi - Math.min(...c.bg); return gap > 60 || gap > Math.max(24, hi * 0.2); };
  for (const c of blank) if (c.p > 0.8 && odd(c)) { let k = 1; for (const z of [-1, 1]) for (let d = c.d + z; d >= 1 && d <= n && odd(at(c.r, d)); d += z) k++; if (strong(c) || c.dirty || k > 2) c.ask = true; } for (const c of blank) if (c.ask) { c.p = 0.7; c.alt = []; delete c.ask; }
  // a code has one colour in the whole schedule, so the colour is a second witness: it can settle a doubt or raise one
  const sure = new Map(); for (const c of cells) if (c.rk && c.p > 0.985 && !c.free) { if (!sure.has(c.code)) sure.set(c.code, []); sure.get(c.code).push(c); }
  const spread = Math.max(16, 1.5 * median([...sure.values()].filter(v => v.length > 2).flatMap(v => { const m = [0, 1, 2].map(q => median(v.map(c => c.bg[q]))); return v.map(c => dist(c.bg, m)); })));
  const near = (code, c) => { const v = sure.get(code); if (!v) return null; let m = Infinity, k = 0; for (const o of v) if (o !== c) { m = Math.min(m, dist(o.bg, c.bg)); k++; } return k ? m : null; };
  const plain0 = [0, 1, 2].map(q => median(cells.filter(c => !c.code && !c.absent).map(c => c.bg[q])));
  for (const c of cells) if (c.rk) {
    const list = c.rk.slice(0, 12).filter(x => x.p > 1e-7).map(x => { const m = near(x.w, c); return { w: x.w, free: x.free, s: Math.log(x.p) + (x.w === '' ? (dist(c.bg, plain0) < 40 ? 0 : -3) : m == null ? -2.5 : -Math.min(6, (m / spread) ** 2 / 2)) }; });
    soft(list); c.alt = list.slice(0, 5); c.code = list[0].w; c.p = list[0].free ? Math.min(list[0].p, 0.6) : list[0].p; c.free = !!list[0].free;
    const m = near(c.code, c); if (m != null && m > spread * 3.4) c.p = Math.min(c.p, 0.8);   // the letters say one code, the colour another
    delete c.rk; delete c.looks;
  }
  // a coloured frame (cyan, yellow) round a cell: second physician for a mass-casualty call
  for (const c of cells) if (c.code && !c.bar) c.frame = frameOf(t, X[c.d - 1], X[c.d], Y[c.r], Y[c.r + 1], c.bg);
  step('Reading the names');
  const left = readLeft(t, g, cap, dy, know), top = readTop(t, g, cap);
  return { t, g: { ...g, cap, dy }, cells, rows: R, left, top, tilt: s.tilt };
}
/** The frame of a cell: how many of its four sides are a light, strong colour instead of black or grey. */
function frameOf(t, u0, u1, v0, v1, bg) {
  let hit = 0, all = 0; const side = (pts) => { let n = 0; for (const [u, v, nu, nv] of pts) { let best = 0; for (const k of [-1, 0, 1]) { const c = t.px(u + nu * k, v + nv * k), hi = Math.max(...c), lo = Math.min(...c); if (hi > 150 && hi - lo > 60 && dist(c, bg) > 55) best = 1; } n += best; } all++; if (n / pts.length > 0.6) hit++; };
  const L = (f) => Array.from({ length: 7 }, (_, i) => f(0.2 + i * 0.1)); side(L(k => [u0 + (u1 - u0) * k, v0, 0, 1])); side(L(k => [u0 + (u1 - u0) * k, v1, 0, 1])); side(L(k => [u0, v0 + (v1 - v0) * k, 1, 0])); side(L(k => [u1, v0 + (v1 - v0) * k, 1, 0]));
  return hit / all;
}

/** Lines that go on between the rows of text: digits that stand under each other down a column are no line. */
function realLines(t, xs, Y) {
  const v = xs.map(x => median(Y.slice(1).map((y1, r) => { const h = y1 - Y[r]; return Math.min(...[Y[r] + Math.max(1.6, h * 0.13), y1 - Math.max(1.6, h * 0.13)].map(y => { const l = t.px(x - 3.5, y), q = t.px(x + 3.5, y); let m = 0; for (const k of [-1, 0, 1]) { const p = t.px(x + k, y); m = Math.max(m, Math.min(dist(p, l), dist(p, q))); } return Math.max(m, dist(l, q) * 0.7); })); }))), top = Math.max(0, ...v);
  return xs.filter((x, i) => v[i] > Math.max(18, top * 0.25));
}
/** The columns left of the days: what each one holds is told by what is in it (staff numbers, names, titles, mobiles). */
function readLeft(t, g, cap, dy, know) {
  const { net } = t, { X, Y } = g, xs = realLines(t, leftLines(t.s, X[0], Y[0], Y[Y.length - 1]).filter(x => x < X[0] - g.pitch * 0.4), Y); xs.push(X[0]); const R = Y.length - 1, cols = [];
  for (let c = 0; c < xs.length - 1; c++) {
    if (xs[c + 1] - xs[c] < cap * 0.9) continue; const col = { u0: xs[c], u1: xs[c + 1], cells: [] };
    for (let r = 0; r < R; r++) {
      const box = clear(t, xs[c], xs[c + 1], Y[r], Y[r + 1]), k = cellLook(t, box);
      if (k.a == null || k.power < 18) { col.cells.push(null); continue; }
      col.cells.push({ k, box, see: (f, z = 0) => { const l = t.look((k.a + k.b) / 2, (Y[r] + Y[r + 1]) / 2 + (g.at0 ? g.at0.dy[r] : 0) + z * cap, Math.max(k.b - k.a, cap) + cap * 0.8, cap * f, box, k.bg), q = greedy(net, l); return { l, q }; } });
    }
    // names and numbers may be printed smaller or larger than the codes: the size this column reads best at, tried on a few lines
    const some = col.cells.filter(Boolean), few = some.filter((_, i) => i % Math.max(1, Math.floor(some.length / 7)) === 0); let size = 1, up = 0, top = -Infinity; const per = (q) => q.sure / Math.max(3, q.s.length);
    for (const f of [0.8, 0.9, 1, 1.12, 1.25, 1.4]) for (const z of f === 1 || f === 1.25 ? [-0.14, 0, 0.14] : [0]) { let v = 0; for (const c of few) v += per(c.see(f, z).q); if (v > top) { top = v; size = f; up = z; } } for (const z of [up - 0.12, up + 0.12]) { let v = 0; for (const c of few) v += per(c.see(size, z).q); if (v > top) { top = v; up = z; } }
    for (const c of some) { const looks = [[size, up], [size * 1.06, up], [size * 0.94, up], [size, up + 0.08], [size, up - 0.08]].map(x => c.see(...x)), b = looks.reduce((x, y) => (per(y.q) > per(x.q) ? y : x)); c.s = b.q.s; c.sure = b.q.sure; c.look = b.l; c.looks = looks; }
    const got = col.cells.filter(Boolean), num = got.map(c => greedy(net, c.look, '0123456789').s), dig = got.filter(c => (c.s.replace(/\D/g, '').length >= c.s.length * 0.6)).length / (got.length || 1), len = median(dig > 0.5 ? num.map(v => v.length) : got.map(c => c.s.length));
    col.kind = !got.length ? '' : dig > 0.5 ? (len >= 8 ? 'mobile' : len >= 4 ? 'id' : 'sn') : len >= 6 || (xs[c + 1] - xs[c] > cap * 9) ? 'name' : 'title'; if (['mobile', 'id', 'sn'].includes(col.kind)) got.forEach((c, i) => { c.s = num[i]; }); cols.push(col);
  }
  const names = cols.filter(c => c.kind === 'name').sort((a, b) => (b.u1 - b.u0) - (a.u1 - a.u0)); names.slice(1).forEach(c => { c.kind = 'title'; });
  const pick = (k) => cols.find(c => c.kind === k)?.cells || [], N = pick('name'), I = pick('id'), M = pick('mobile'), T = pick('title'), people = [], seen = new Set();
  const loss = (cell, text) => { if (!cell || !text) return null; const ids = idsOf(net, text); return ids ? Math.max(-25, ...cell.looks.map(({ l, q }) => scoreText(l, ids) - Math.max(q.sure, -8))) : null; };
  for (let r = 0; r < R; r++) {
    if (!N[r] && !I[r]) { people.push(null); continue; }
    const full = (know.people || []).map(p => { const a = loss(I[r], p.id), b = loss(N[r], p.name.replace(/^Dr\. /, 'Dr.')) ?? loss(N[r], p.name), b2 = loss(N[r], p.name), c = loss(M[r], p.mobile), nm = Math.max(b ?? -25, b2 ?? -25); return { p, a: a ?? -9, b: nm, c: c ?? -9, t: Math.max(-14, a ?? -9) + Math.max(-14, nm) + Math.max(-14, c ?? -9) }; }).sort((x, y) => y.t - x.t);
    const b = full[0], two = b && [b.a, b.b, b.c].filter(v => v > -5).length >= 2, fit = b && !seen.has(b.p) && (two || b.t > -16) && (!full[1] || full[1].p.id === b.p.id || b.t - full[1].t > 6); if (fit && !g.field) seen.add(b.p);
    if (g.field) {   // the overtime sheet: only people already on your rota are looked for, by staff number, else by name (then you are asked)
      const near = (k, min) => { const l = full.filter(x => x.p.id || min < -8.5).map(x => ({ p: x.p, v: k(x) })).sort((x, y) => y.v - x.v), o = l.find(x => x.p.id !== l[0]?.p.id); return l[0] && l[0].v > min && (!o || l[0].v - o.v > 6) ? l[0].p : null; }, byId = I[r] ? near(x => x.a, -4) : null, byName = N[r] ? near(x => x.b, -9) : null, only = (f) => { const l = full.filter(x => x.p.id && f(N[r].s, x.p.name) && (!I[r] || x.a > -20)); return l.length === 1 ? l[0].p : null; }, maybe = byId || byName ? null : (I[r] && near(x => x.a, -8.4)) || (N[r] && (only((a, b) => sameName(a, b) === 2) || only(onlyName))) || null, p = byId || byName || maybe;
      const ok = p && !seen.has(p); if (ok && byId) seen.add(p); people.push(ok ? { id: p.id, name: p.name, known: true, sure: !!byId, by: byId ? 'id' : byName ? 'name' : 'maybe', r } : { id: '', name: '', known: false, sure: false, r, text: !!(N[r] || I[r]) }); continue;
    }
    const mob = M[r]?.s || '', newMob = fit && b.c < -9 && /^0?5\d{8}$/.test(mob) && M[r].sure > -1.5;
    people.push(fit ? { ...b.p, known: true, sure: true, ...(newMob ? { mobile: mob, wasMobile: b.p.mobile } : {}), r } : { id: I[r]?.s || '', name: N[r]?.s || '', title: T[r]?.s || '', mobile: mob, known: false, sure: [N[r], I[r]].every(c => c && c.sure / Math.max(4, c.s.length) > -0.05), r });
  }
  return { cols: cols.map(({ u0, u1, kind }) => ({ u0, u1, kind })), people, sn: pick('sn').map(c => c?.s || '') };
}

/** The text above the table (the code table, unit, month) as pieces with their place, for pdf-grid.js `topRows`. */
function readTop(t, g, cap) {
  const { net, s } = t, { w } = s.flat, h = Math.max(0, Math.round(g.top - 1)), out = []; if (h < cap * 2) return out;
  const c = s.flat.c, on = new Uint8Array(w * h), tall = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (s.EH[i] || s.EV[i]) { for (let k = -1; k <= 1; k++) { tall[i + k] = 1; tall[i + k * w] = 1; } } }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, j = i * 3; if (tall[i]) continue; let m = 0; for (let q = 0; q < 3; q++) m = Math.max(m, Math.abs(c[j + 3 + q] - c[j - 3 + q]), Math.abs(c[j + 3 * w + q] - c[j - 3 * w + q])); if (m > 45) on[i] = 1; }
  // letters → words → phrases: marks closer than about a letter are one piece
  const gap = Math.round(cap * 0.95), wide = new Uint8Array(w * h); for (let y = 0; y < h; y++) { let lastX = -1e9; for (let x = 0; x < w; x++) if (on[y * w + x]) { if (x - lastX <= gap) for (let k = lastX + 1; k < x; k++) if (!tall[y * w + k]) wide[y * w + k] = 1; wide[y * w + x] = 1; lastX = x; } }
  const seen = new Uint8Array(w * h), st = []; for (let i0 = 0; i0 < seen.length; i0++) {
    if (!wide[i0] || seen[i0]) continue; let a = w, b = 0, y0 = h, y1 = 0, n = 0; st.push(i0); seen[i0] = 1; while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0; n++; if (x < a) a = x; if (x > b) b = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const k of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) if (k >= 0 && k < seen.length && wide[k] && !seen[k]) { seen[k] = 1; st.push(k); } }
    const H = y1 - y0 + 1, W = b - a + 1; if (H < cap * 0.6 || H > cap * 2.4 || W < cap * 0.35 || W > w * 0.4 || n < cap) continue;
    const box = [Math.max(0, a - 2), Math.min(w - 1, b + 2), y0 - 1.5, y1 + 1.5]; let best = null; for (const f of [H * 0.86, H * 0.74, H * 0.62]) { if (f < 3) continue; for (const dy of [0, -0.1 * H]) { const l = t.look((a + b) / 2, (y0 + y1) / 2 + dy, W + f * 0.8, f, box), q = greedy(net, l), v = q.sure / Math.max(3, q.s.length); if (q.s && (!best || v > best.v)) best = { ...q, v }; } }
    if (best) out.push({ x: a, y: (y0 + y1) / 2, w: W, h: H, s: best.s, sure: best.v });
  }
  return out;
}
