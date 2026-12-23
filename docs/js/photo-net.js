// A small letter reader (about 100 000 weights, made for Opus): one line of printed text, 24 pixels high, → how sure it is of each
// letter along the line. Trained on made-up schedule cells only, never on a real rota. Pure JavaScript, no library, no network.
// The weights are docs/vendor/reader/reader.bin: a JSON line (layers, letters) and the numbers after it as 8-bit steps.
import { WASM } from './photo-wasm.js';
export const HIGH = 24, CAP = 14;   // the height of a line, and of a capital letter in it

export function loadNet(buf) {
  const u8 = new Uint8Array(buf), nl = u8.indexOf(10), head = JSON.parse(new TextDecoder().decode(u8.subarray(0, nl))); let o = nl + 1;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const layers = head.layers.map(l => {
    const per = l.w.length ? l.w.reduce((a, b) => a * b, 1) / l.out : 0, scale = new Float32Array(l.out), b = new Float32Array(l.out);
    for (let i = 0; i < l.out; i++, o += 4) scale[i] = dv.getFloat32(o, true); for (let i = 0; i < l.out; i++, o += 4) b[i] = dv.getFloat32(o, true);
    const w = new Float32Array(per * l.out); for (let i = 0; i < l.out; i++) for (let k = 0; k < per; k++) w[i * per + k] = ((u8[o++] << 24) >> 24) * scale[i];
    return { ...l, w, b };
  });
  const net = { chars: head.chars, layers, blank: !!head.blank }; try { net.fast = fastFor(layers); } catch { net.fast = null; }   // an old phone without SIMD reads the slow way
  return net;
}
/** The same layers in WebAssembly (tools/photo-net.c), about eight times faster. Memory: the weights, then two buffers used in turn. */
function fastFor(layers) {
  if (typeof WebAssembly === 'undefined') return null; const bin = Uint8Array.from(atob(WASM), c => c.charCodeAt(0)), memory = new WebAssembly.Memory({ initial: 200 }), { pw, conv } = new WebAssembly.Instance(new WebAssembly.Module(bin), { env: { memory } }).exports;
  let o = 65536, f = new Float32Array(memory.buffer); const at = layers.map(l => { const w = o; f.set(l.w, o >> 2); o += l.w.length * 4; const b = o; f.set(l.b, o >> 2); o += l.b.length * 4; o = (o + 15) & ~15; return { w, b }; });
  const base = o, size = Math.floor((memory.buffer.byteLength - base) / 3) & ~15, buf = [base, base + size, base + 2 * size];
  return (x, width) => {
    let c = 1, h = HIGH, w = width, cur = 0, keep = -1; f.set(x, buf[0] >> 2);
    for (let q = 0; q < layers.length; q++) {
      const l = layers[q]; if (l.res === 'in') keep = cur; const O = l.out, [sh, sw] = l.stride, [ph, pad] = l.pad, [kh, kw] = l.k, H = Math.floor((h + 2 * ph - kh) / sh) + 1, W = Math.floor((w + 2 * pad - kw) / sw) + 1; if (O * H * W * 4 > size) return null;
      const next = [0, 1, 2].find(i => i !== cur && i !== keep), act = l.act && l.res !== 'out' ? 1 : 0;
      if (l.kind === 'pw') pw(buf[cur], at[q].w, at[q].b, buf[next], c, O, H * W, act); else conv(buf[cur], at[q].w, at[q].b, buf[next], l.kind === 'dw' ? 1 : 0, O, h, w, H, W, kh, kw, sh, sw, ph, pad, act);
      if (l.res === 'out') { const a = buf[next] >> 2, k = buf[keep] >> 2; for (let i = 0; i < O * H * W; i++) { const v = f[a + i] + f[k + i]; f[a + i] = l.act && v < 0 ? 0 : v; } keep = -1; }
      cur = next; c = O; h = H; w = W;
    }
    return { x: f.subarray(buf[cur] >> 2, (buf[cur] >> 2) + c * w * h), c, w };
  };
}
const relu = (a) => { for (let i = 0; i < a.length; i++) if (a[i] < 0) a[i] = 0; return a; };
/** x: Float32Array(HIGH × width), 0 = background, 1 = ink → { T, C, p: log-probabilities (T × C) }. Layout inside: channel, row, column. */
export function run(net, x, width) {
  const q = net.fast?.(x, width); return q ? odds(q.x, q.c, q.w) : slow(net, x, width);
}
export function slow(net, x, width) {
  let c = 1, h = HIGH, w = width, keep = null;
  for (const l of net.layers) {
    if (l.res === 'in') keep = x;
    const O = l.out, [sh, sw] = l.stride, [ph, pw] = l.pad, [kh, kw] = l.k, H = Math.floor((h + 2 * ph - kh) / sh) + 1, W = Math.floor((w + 2 * pw - kw) / sw) + 1, y = new Float32Array(O * H * W), n = H * W;
    if (l.kind === 'pw') {   // 1 × 1: four input channels at a time
      for (let q = 0; q < O; q++) {
        const at = q * n, b = l.b[q], W0 = q * c; for (let i = 0; i < n; i++) y[at + i] = b; let k = 0;
        for (; k + 3 < c; k += 4) { const a0 = l.w[W0 + k], a1 = l.w[W0 + k + 1], a2 = l.w[W0 + k + 2], a3 = l.w[W0 + k + 3], p0 = k * n, p1 = p0 + n, p2 = p1 + n, p3 = p2 + n; for (let i = 0; i < n; i++) y[at + i] += a0 * x[p0 + i] + a1 * x[p1 + i] + a2 * x[p2 + i] + a3 * x[p3 + i]; }
        for (; k < c; k++) { const a = l.w[W0 + k], p = k * n; for (let i = 0; i < n; i++) y[at + i] += a * x[p + i]; }
      }
    } else for (let q = 0; q < O; q++) {   // the first layer reads one channel, a depthwise one reads its own
      const src = l.kind === 'dw' ? q * h * w : 0, at = q * n; for (let i = 0; i < n; i++) y[at + i] = l.b[q];
      for (let a = 0; a < kh; a++) for (let b = 0; b < kw; b++) {
        const g = l.w[(q * kh + a) * kw + b]; if (!g) continue;
        for (let r = 0; r < H; r++) { const yy = r * sh + a - ph; if (yy < 0 || yy >= h) continue; const s0 = src + yy * w + b - pw, o0 = at + r * W; let from = Math.max(0, Math.ceil((pw - b) / sw)), to = Math.min(W, Math.floor((w - 1 + pw - b) / sw) + 1); for (let i = from; i < to; i++) y[o0 + i] += g * x[s0 + i * sw]; }
      }
    }
    if (l.res === 'out') for (let i = 0; i < y.length; i++) y[i] += keep[i];
    x = l.act ? relu(y) : y; c = O; h = H; w = W;
  }
  return odds(x, c, w);
}
function odds(x, c, w) {
  const p = new Float32Array(w * c); for (let t = 0; t < w; t++) { let m = -Infinity, s = 0; for (let k = 0; k < c; k++) m = Math.max(m, x[k * w + t]); for (let k = 0; k < c; k++) s += Math.exp(x[k * w + t] - m); const z = m + Math.log(s); for (let k = 0; k < c; k++) p[t * c + k] = x[k * w + t] - z; }
  return { T: w, C: c, p };
}
const add = (a, b) => (a === -Infinity ? b : b === -Infinity ? a : a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b)));
/** log-probability that the line says exactly these letters (indexes into chars + 1; 0 is "nothing"). */
export function scoreText({ T, C, p }, ids) {
  const L = 2 * ids.length + 1; if (ids.length > T) return -Infinity; let a = new Float64Array(L).fill(-Infinity), b = new Float64Array(L);
  const sym = (s) => (s & 1 ? ids[s >> 1] : 0); a[0] = p[0]; if (L > 1) a[1] = p[sym(1)];
  for (let t = 1; t < T; t++) { for (let s = 0; s < L; s++) { let v = a[s]; if (s) v = add(v, a[s - 1]); if (s > 1 && (s & 1) && sym(s) !== sym(s - 2)) v = add(v, a[s - 2]); b[s] = v === -Infinity ? v : v + p[t * C + sym(s)]; } [a, b] = [b, a]; }
  return L > 1 ? add(a[L - 1], a[L - 2]) : a[0];
}
export const idsOf = (net, s) => { net.index ||= new Map([...net.chars].map((c, i) => [c, i + 1])); const out = []; for (const c of s) { const i = net.index.get(c); if (!i) return null; out.push(i); } return out; };
/** The likeliest letters along the line, read greedily; only: letters allowed (a string), when the column holds just numbers. */
export function greedy(net, { T, C, p }, only = null) {
  let ok = null; if (only) { net.only ||= new Map(); ok = net.only.get(only); if (!ok) { ok = new Uint8Array(C); ok[0] = 1; for (const i of idsOf(net, only)) ok[i] = 1; net.only.set(only, ok); } }
  let s = '', last = 0, sure = 0; for (let t = 0; t < T; t++) { let b = 0, v = -Infinity; for (let k = 0; k < C; k++) if ((!ok || ok[k]) && p[t * C + k] > v) { v = p[t * C + k]; b = k; } sure += v; if (b && b !== last) s += net.chars[b - 1]; last = b; }
  return { s: s.trim(), sure };
}
