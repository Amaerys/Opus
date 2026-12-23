// Where the table sits in a picture of a schedule (a screenshot, a photo of a screen or of paper, a scanned page). Pure: it takes
// pixels and gives back lines; reading the letters is photo-read.js. Three steps:
//   · straighten: the slope of the long horizontal and vertical edges, and how that slope changes across the picture (a photo
//     taken from the side), then small local shifts (a bent sheet, a curved screen),
//   · the day columns: the longest chain of evenly spaced vertical lines,
//   · the rows and the columns left of the days.
// Everything after `straighten` is in flat coordinates (u, v); `at(u, v)` says where that point is in the picture.

/** RGBA pixels → { w, h, c: Float32Array (rgb, 3 per pixel) }, made smaller by whole steps while it is wider than `max`. */
export function toPic({ data, width: w, height: h }, max = 1e9) {
  const k = Math.max(1, Math.ceil(Math.max(w, h) / max)), W = Math.floor(w / k), H = Math.floor(h / k), c = new Float32Array(W * H * 3);
  if (k === 1) { for (let i = 0, j = 0; j < c.length; i += 4, j += 3) { c[j] = data[i]; c[j + 1] = data[i + 1]; c[j + 2] = data[i + 2]; } return { w, h, c, k }; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let yy = 0; yy < k; yy++) { let i = ((y * k + yy) * w + x * k) * 4; for (let xx = 0; xx < k; xx++, i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; } }
    const j = (y * W + x) * 3, n = k * k; c[j] = r / n; c[j + 1] = g / n; c[j + 2] = b / n;
  }
  return { w: W, h: H, c, k };
}
/** The picture turned by quarter turns (a phone photo lying on its side). */
export function turn(img, q) {
  q = ((q % 4) + 4) % 4; if (!q) return img;
  const { data, width: w, height: h } = img, W = q % 2 ? h : w, H = q % 2 ? w : h, out = new Uint8ClampedArray(W * H * 4), a = new Uint32Array(data.buffer, data.byteOffset, w * h), b = new Uint32Array(out.buffer);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = q === 1 ? h - 1 - y : q === 2 ? w - 1 - x : y, Y = q === 1 ? x : q === 2 ? h - 1 - y : w - 1 - x; b[Y * W + X] = a[y * w + x]; }
  return { data: out, width: W, height: H };
}

/** Edge strength between neighbours along one axis (the largest of the three colours, so blue against black counts too). */
function edges(p) {
  const { w, h, c } = p, ex = new Float32Array(w * h), ey = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, j = i * 3; let mx = 0, my = 0;
    for (let q = 0; q < 3; q++) { const a = Math.abs(c[j + 3 + q] - c[j - 3 + q]), b = Math.abs(c[j + 3 * w + q] - c[j - 3 * w + q]); if (a > mx) mx = a; if (b > my) my = b; }
    ex[i] = mx; ey[i] = my;
  }
  return { ex, ey };
}
/** Keep only edges that go on: `along` pixels to both sides must mostly be edges as well (letters are too short to pass). */
function longEdges(e, w, h, horizontal, along, min) {
  const out = new Float32Array(w * h), n = horizontal ? w : h, m = horizontal ? h : w, step = horizontal ? 1 : w, side = horizontal ? w : 1, sum = new Int32Array(n + 1), need = Math.round((2 * along + 1) * 0.74);
  for (let k = 2; k < m - 2; k++) {
    const base = k * side;
    for (let i = 0; i < n; i++) { const a = base + i * step; sum[i + 1] = sum[i] + (e[a] > min || e[a - side] > min || e[a + side] > min ? 1 : 0); }
    for (let i = 0; i < n; i++) { const v = e[base + i * step]; if (v <= min) continue; const a = Math.max(0, i - along), b = Math.min(n, i + along + 1); if (sum[b] - sum[a] >= need) out[base + i * step] = Math.min(v, 120); }
  }
  return out;
}
function points(E, w, h, cap = 26000) {
  let n = 0; for (let i = 0; i < E.length; i++) if (E[i] > 0) n++;
  const every = Math.max(1, Math.floor(n / cap)), X = [], Y = []; let k = 0;
  for (let i = 0; i < E.length; i++) if (E[i] > 0 && k++ % every === 0) { X.push(i % w); Y.push((i / w) | 0); }
  return { X: Float32Array.from(X), Y: Float32Array.from(Y), n: X.length };
}
/** Best slope a and its change p for lines  main = t + (a + p·(main−cm)/M)·(cross−cc): the one that stacks the points sharpest. */
function slopes(pts, cm, cc, M, main, cross) {
  const n = pts.n, hist = new Float32Array(Math.ceil(M * 1.8) + 8), off = M * 0.4;
  const score = (a, p) => {
    hist.fill(0);
    for (let i = 0; i < n; i++) { const t = main[i] - (a + p * (main[i] - cm) / M) * (cross[i] - cc) + off, k = t | 0, f = t - k; if (k >= 0 && k < hist.length - 1) { hist[k] += 1 - f; hist[k + 1] += f; } }
    let s = 0; for (let k = 1; k < hist.length - 1; k++) { const v = hist[k] + 0.6 * (hist[k - 1] + hist[k + 1]); s += v * v; } return s;
  };
  let a = 0, p = 0, best = score(0, 0);
  for (let t = -0.3; t <= 0.3001; t += 0.004) { const s = score(t, 0); if (s > best) { best = s; a = t; } }
  for (const [sa, sp] of [[0.004, 0.04], [0.002, 0.016], [0.001, 0.006], [0.0005, 0.0025], [0.0002, 0.001]]) for (let it = 0; it < 14; it++) {
    let ok = false;
    for (const [da, dp] of [[sa, 0], [-sa, 0], [0, sp], [0, -sp], [sa, sp], [-sa, -sp], [sa, -sp], [-sa, sp], [0, 3 * sp], [0, -3 * sp]]) { const s = score(a + da, p + dp); if (s > best * 1.00001) { best = s; a += da; p += dp; ok = true; break; } }
    if (!ok) break;
  }
  return { a, p };
}

function sampler(p) {
  const { w, h, c } = p;
  return (x, y, out, o) => {
    if (x < 0) x = 0; else if (x > w - 1.001) x = w - 1.001; if (y < 0) y = 0; else if (y > h - 1.001) y = h - 1.001;
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * w + x0) * 3, k = w * 3, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), d = (1 - fx) * fy, e = fx * fy;
    out[o] = c[i] * a + c[i + 3] * b + c[i + k] * d + c[i + k + 3] * e; out[o + 1] = c[i + 1] * a + c[i + 4] * b + c[i + k + 1] * d + c[i + k + 4] * e; out[o + 2] = c[i + 2] * a + c[i + 5] * b + c[i + k + 2] * d + c[i + k + 5] * e;
  };
}
/** Draw the flat picture through `at`. */
function flatten(p, at) { const out = new Float32Array(p.w * p.h * 3), get = sampler(p); for (let v = 0, o = 0; v < p.h; v++) for (let u = 0; u < p.w; u++, o += 3) { const [x, y] = at(u, v); get(x, y, out, o); } return { w: p.w, h: p.h, c: out }; }

/** Small local shifts that are left after the slopes: each strip's line profile is slid along its neighbour's. → (u, v) => shift */
function localShift(E, w, h, horizontal) {
  const L = horizontal ? w : h, M = horizontal ? h : w, S = 14, B = 9, sw = L / S, R = Math.max(2, Math.round(M / 260));
  const prof = Array.from({ length: S }, () => new Float32Array(M));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = E[y * w + x]; if (v) { const l = horizontal ? x : y, m = horizontal ? y : x; prof[Math.min(S - 1, (l / sw) | 0)][m] += v; } }
  for (const f of prof) { const g = f.slice(); for (let i = 2; i < M - 2; i++) f[i] = 0.4 * g[i] + 0.24 * (g[i - 1] + g[i + 1]) + 0.06 * (g[i - 2] + g[i + 2]); }
  const D = Array.from({ length: S }, () => new Float32Array(B)), mid = S >> 1, half = M / B * 0.9;
  const slide = (f, g, c, base) => {   // how far g has to move to lie on f, around place c
    const lo = Math.max(R + 3, c - half) | 0, hi = Math.min(M - R - 3, c + half) | 0; let e1 = 0, e2 = 0; for (let i = lo; i < hi; i++) { e1 += f[i]; e2 += g[i]; } if (e1 < 60 || e2 < 60) return null;
    const sc = []; let b = 0;
    for (let s = -R; s <= R; s++) { let t = 0; for (let i = lo; i < hi; i++) { const q = i + s + Math.round(base); if (q > 0 && q < M) t += f[i] * g[q]; } sc.push(t); if (t > sc[b]) b = sc.length - 1; }
    if (b === 0 || b === 2 * R) return null; const d = sc[b - 1] - 2 * sc[b] + sc[b + 1]; return b - R + (d ? 0.5 * (sc[b - 1] - sc[b + 1]) / d : 0);
  };
  for (const dir of [1, -1]) for (let s = mid + dir; s >= 0 && s < S; s += dir) {
    const ref = prof[s - dir], raw = [];
    for (let b = 0; b < B; b++) { const c = (b + 0.5) * M / B, base = D[s - dir][b]; const r = slide(ref, prof[s], c, 0); raw.push(r == null ? null : r); }
    const have = raw.filter(v => v != null).sort((x, y) => x - y), med = have.length ? have[have.length >> 1] : 0;
    for (let b = 0; b < B; b++) { const near = [raw[b - 1], raw[b], raw[b + 1]].filter(v => v != null).sort((x, y) => x - y); D[s][b] = D[s - dir][b] + (near.length ? near[near.length >> 1] : med); }
  }
  let big = 0; for (const r of D) for (const v of r) big = Math.max(big, Math.abs(v));
  const at = (l, m) => { let s = l / sw - 0.5, b = m / (M / B) - 0.5; s = Math.max(0, Math.min(S - 1.001, s)); b = Math.max(0, Math.min(B - 1.001, b)); const i = s | 0, j = b | 0, f = s - i, g = b - j; return (D[i][j] * (1 - g) + D[i][j + 1] * g) * (1 - f) + (D[i + 1][j] * (1 - g) + D[i + 1][j + 1] * g) * f; };
  return { at, big };
}

/** → { flat (picture), at(u, v) → [x, y] in the picture `p`, EH, EV (long edges of the flat picture), tilt } */
export function straighten(p, { bend = true } = {}) {
  const { w, h } = p, along = Math.max(9, Math.round(w / 110)), cx = w / 2, cy = h / 2;
  const find = (f) => { const { ex, ey } = edges(f); return { H: longEdges(ey, w, h, true, along, 22), V: longEdges(ex, w, h, false, along, 22) }; };
  let E = find(p); const ph = points(E.H, w, h), pv = points(E.V, w, h);
  // on a tilted picture the "long" test loses vertical and horizontal lines alike, so plain strong edges are used for the slope then
  const H = slopes(ph, cy, cx, h, ph.Y, ph.X), V = slopes(pv, cx, cy, w, pv.X, pv.Y);
  let at = (u, v) => { let x = u, y = v; for (let i = 0; i < 6; i++) { y = v + (H.a + H.p * (y - cy) / h) * (x - cx); x = u + (V.a + V.p * (x - cx) / w) * (y - cy); } return [x, y]; };
  const still = Math.abs(H.a) + Math.abs(V.a) < 0.0006 && Math.abs(H.p) + Math.abs(V.p) < 0.002;
  let flat = still ? p : flatten(p, at); if (still) at = (u, v) => [u, v]; else E = find(flat);
  if (bend) for (let round = 0; round < 2; round++) {
    const sh = localShift(E.H, w, h, true), sv = localShift(E.V, w, h, false); if (Math.max(sh.big, sv.big) < 0.8) break;
    const before = at; at = (u, v) => before(u + sv.at(v, u), v + sh.at(u, v)); const f2 = flatten(p, at), E2 = find(f2), sharp = (M, hor) => { const n = hor ? h : w, s = new Float32Array(n); for (let i = 0; i < M.length; i++) if (M[i]) s[hor ? (i / w) | 0 : i % w] += M[i]; let t = 0; for (const v of s) t += v * v; return t; };
    if (sharp(E2.H, true) * sharp(E2.V, false) <= sharp(E.H, true) * sharp(E.V, false) * 1.01) { at = before; break; }
    flat = f2; E = E2;
  }
  return { flat, at, EH: E.H, EV: E.V, tilt: Math.atan(H.a) * 57.3 };
}

const smooth = (f, r = 1) => { const o = new Float32Array(f.length); for (let i = 0; i < f.length; i++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) if (i + k >= 0 && i + k < f.length) { const w = r + 1 - Math.abs(k); s += f[i + k] * w; n += w; } o[i] = s / n; } return o; };
/** Peaks of a profile, with their place between pixels. */
function peaks(f, min, gap) {
  const all = []; for (let i = 1; i < f.length - 1; i++) if (f[i] > min && f[i] >= f[i - 1] && f[i] > f[i + 1]) { const d = f[i - 1] - 2 * f[i] + f[i + 1]; all.push({ x: i + (d ? 0.5 * (f[i - 1] - f[i + 1]) / d : 0), s: f[i] }); }
  all.sort((a, b) => b.s - a.s); const out = []; for (const q of all) if (!out.some(o => Math.abs(o.x - q.x) < gap)) out.push(q); return out.sort((a, b) => a.x - b.x);
}
/** K evenly spaced lines in a row (twelve for days, six for rows), wherever they stand out most against the middles between them: the seed of the day columns. */
function comb(g, w, K = 12, lo = w / 110, hi = w / 14) {
  const q = new Float32Array(w), all = []; for (let x = 1; x < w - 1; x++) q[x] = Math.sqrt(Math.max(g[x - 1], g[x], g[x + 1])); let top = 0;
  for (let p = lo; p < hi; p *= 1.006) { let best = null; for (let o = 2; o + (K - 1) * p < w - 2; o++) {
    let s = 0; for (let k = 0; k < K; k++) { s += q[Math.round(o + k * p)]; if (k) s -= q[Math.round(o + (k - 0.5) * p)]; if (k === 4 && s < 5) break; }
    if (!best || s > best.s) best = { s, p, o, K };
  } if (best) { all.push(best); top = Math.max(top, best.s); } }
  if (top <= K) return null;
  // twice or three times the true distance fits as well as the distance itself: the smallest that fits well is the one
  const first = all.find(b => b.s > top * 0.86); return all.filter(b => b.p < first.p * 1.09 && b.p >= first.p).reduce((a, b) => (b.s > a.s ? b : a));
}
const bandOf = (prof, b, w, bh) => { const f = new Float32Array(w); for (let k = b.a; k < b.a + b.span; k++) for (let x = 0; x < w; x++) f[x] += prof[k][x]; const g = smooth(f, Math.max(1, Math.round(w / 900))); for (let x = 0; x < w; x++) g[x] /= b.span * bh; return g; };
/** From the seed outwards, line by line: the next one is the strongest line about one column further on. Columns may differ in width
 *  (a hand-made sheet) and drift (a photo from the side); one that cannot be seen is put where it should be. → { xs, t } */
function walk(seed, f, w, thick = 0) {
  const at = (x) => { let b = Math.round(x); for (let i = Math.max(1, Math.round(x - seed.p * 0.17)); i <= Math.min(w - 2, x + seed.p * 0.17); i++) if (f[i] > f[b]) b = i; return b; };
  const teeth = Array.from({ length: seed.K }, (_, k) => at(seed.o + k * seed.p)), pow = teeth.map(x => f[x]), usual = median(pow); if (!(usual > 0)) return { xs: [], t: 0 };
  let i0 = 0; for (let i = 0; i < seed.K - 1; i++) if (Math.min(pow[i], pow[i + 1]) > Math.min(pow[i0], pow[i0 + 1])) i0 = i;
  let all = peaks(f, usual * 0.17, Math.max(2, seed.p * 0.12));
  if (thick) {   // a thick line has two edges: its place is the middle of them
    const left = [...all].sort((a, b) => b.s - a.s), out = []; while (left.length) { const q = left.shift(), m = left.filter(o => Math.abs(o.x - q.x) < seed.p * thick && o.s > q.s * 0.5); if (m.length) { const v = [q, ...m].map(o => o.x); q.x = (Math.min(...v) + Math.max(...v)) / 2; for (const o of m) left.splice(left.indexOf(o), 1); } out.push(q); } all = out.sort((a, b) => a.x - b.x);
  }
  const side = (from, to, dir) => {
    const out = []; let last = to, gaps = [seed.p, seed.p, seed.p, Math.abs(to - from)], miss = 0;
    for (let n = 0; n < 45 && miss < 3; n++) {
      const p = (median(gaps.slice(-7)) * 4 + gaps[gaps.length - 1]) / 5; let best = null;
      for (const q of all) { const r = (q.x - last) * dir / p; if (r < 0.66 || r > 1.4) continue; const v = Math.min(q.s, usual * 1.3) * (1 - 1.1 * Math.abs(r - 1)); if (!best || v > best.v) best = { v, q }; }
      if (best) { gaps.push(Math.abs(best.q.x - last)); last = best.q.x; out.push({ x: last, s: best.q.s }); miss = 0; } else { last += dir * p; if (last < 1 || last > w - 2) break; out.push({ x: last, s: 0 }); miss++; }
    }
    while (out.length && !out[out.length - 1].s) out.pop(); return out;
  };
  const near = (x) => all.reduce((b, q) => (Math.abs(q.x - x) < Math.abs(b.x - x) ? q : b), { x: 1e9, s: 0 }), A = near(teeth[i0]), B = near(teeth[i0 + 1]); if (!(B.x > A.x)) return { xs: [], t: 0 };
  const L = [...side(B.x, A.x, -1).reverse(), A, B, ...side(A.x, B.x, 1)]; let t = 0; for (let i = 0; i < L.length; i++) if (L[i].s) t += Math.sqrt(L[i].s) - (i ? Math.sqrt(f[Math.round((L[i].x + L[i - 1].x) / 2)] || 0) : 0);
  return { xs: L.map(q => q.x), t };
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

/** The day columns: a chain of evenly spaced vertical lines (18 or more; half a month when the sides are cut off), looked for in bands of the picture. → { xs, v0, v1 } or null */
export function dayLines(s) {
  const { w, h } = s.flat, B = 24, bh = h / B, prof = Array.from({ length: B }, () => new Float32Array(w));
  for (let y = 0; y < h; y++) { const f = prof[Math.min(B - 1, (y / bh) | 0)]; for (let x = 0; x < w; x++) f[x] += s.EV[y * w + x]; }
  let best = null;
  for (const [K, min] of [[12, 18], [8, 9]]) for (const span of best ? [] : [16, 11, 7]) for (let a = 0; a + span <= B; a += Math.max(1, span >> 2)) {
    const g = bandOf(prof, { a, span }, w, bh), c = comb(g, w, K); if (!c) continue; const e = walk(c, g, w); if (e.xs.length < min) continue;
    const t = e.t * Math.pow(span, 0.2); if (!best || t > best.t) best = { t, xs: e.xs, a, span };
  }
  // the band where those lines really run: strip by strip, the lines against the middles of the cells
  if (!best) return null; const xs = best.xs, on = (y0, y1) => { let l = 0, m = 0; for (let y = y0; y < y1; y++) for (let k = 0; k < xs.length; k++) { const q = y * w, x = Math.round(xs[k]); l += Math.max(s.EV[q + x - 1] || 0, s.EV[q + x] || 0, s.EV[q + x + 1] || 0); if (k) { const z = Math.round((xs[k] + xs[k - 1]) / 2); m += Math.max(s.EV[q + z - 1] || 0, s.EV[q + z] || 0, s.EV[q + z + 1] || 0); } } return (l - m) / ((y1 - y0) * xs.length); };
  const st = Math.max(3, Math.round(h / 180)), q = []; for (let y = 0; y + st <= h; y += st) q.push(on(y, y + st));
  const top = [...q].sort((a, b) => b - a)[Math.floor(q.length * 0.1)] || 1, ok = q.map(v => v > top * 0.18); let run = null, cur = null, miss = 0;
  const maxMiss = Math.ceil((xs[1] - xs[0]) * 1.6 / st);   // a merged or blacked-out row has no lines of its own
  for (let i = 0; i < ok.length; i++) { if (ok[i]) { cur = cur ? { ...cur, b: i, n: cur.n + 1 } : { a: i, b: i, n: 1 }; miss = 0; } else if (cur && ++miss > maxMiss) { if (!run || cur.n > run.n) run = cur; cur = null; miss = 0; } }
  if (cur && (!run || cur.n > run.n)) run = cur; if (!run) return null;
  return { xs, v0: run.a * st, v1: Math.min(h, (run.b + 1) * st) };
}
/** The horizontal lines between u0 and u1, from v0 to v1: regular rows, with a line that cannot be seen (two black rows) put back. */
export function rowLines(s, u0, u1, v0, v1) {
  const { w, h } = s.flat, f = new Float32Array(h), a = Math.max(0, Math.round(u0)), b = Math.min(w, Math.round(u1)), g0 = Math.max(0, Math.round(v0 - h * 0.03)), g1 = Math.min(h, Math.round(v1 + h * 0.03));
  for (let y = g0; y < g1; y++) { let t = 0; for (let x = a; x < b; x++) t += Math.min(90, s.EH[y * w + x]); f[y] = t / (b - a); }
  const sm = smooth(f, Math.max(1, Math.round(h / 900))), col = (u1 - u0) / 31; let c = null; for (const K of [6, 4]) if (!c) c = comb(sm, h, K, Math.max(5, col * 0.2), Math.max(24, col * 1.9)); if (!c) return [];
  return walk(c, sm, h, 0.4).xs.filter(y => y > g0 - 2 && y < g1 + 2);
}
/** The vertical lines left of the days, inside the rows. */
export function leftLines(s, u0, v0, v1) {
  const { w } = s.flat, f = new Float32Array(w), a = Math.round(v0), b = Math.round(v1); for (let y = a; y < b; y++) for (let x = 0; x < u0 + 3; x++) f[x] += Math.min(90, s.EV[y * w + x]);
  for (let x = 0; x < w; x++) f[x] /= b - a; const sm = smooth(f, Math.max(1, Math.round(w / 900))); let top = 0; for (const v of sm) top = Math.max(top, v);
  return peaks(sm, Math.max(5, top * 0.22), w / 130).map(p => p.x);
}
export { sampler };
