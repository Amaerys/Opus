// The slow part of docs/js/photo-net.js (the picture reader's layers) for WebAssembly with SIMD. Build:
//   clang --target=wasm32 -O3 -msimd128 -nostdlib -Wl,--no-entry -Wl,--export=pw -Wl,--export=conv -Wl,--import-memory -o net.wasm photo-net.c
// and put its base64 in docs/js/photo-wasm.js (tools/photo-wasm.sh does both). Arrays are 32-bit floats; layout: channel, row, column.
#include <wasm_simd128.h>
#define L(p) wasm_v128_load(p)
#define S(p, v) wasm_v128_store(p, v)
#define MUL wasm_f32x4_mul
#define ADD wasm_f32x4_add
/** 1 × 1 layer: y[q][i] = b[q] + Σ w[q][k] · x[k][i]; then nothing below 0 when act is set. */
void pw(const float *x, const float *w, const float *b, float *y, int c, int o, int n, int act) {
  const v128_t zero = wasm_f32x4_splat(0);
  for (int q = 0; q < o; q++, w += c, y += n) {
    int i = 0;
    for (; i + 8 <= n; i += 8) { v128_t s0 = wasm_f32x4_splat(b[q]), s1 = s0; const float *p = x + i; for (int k = 0; k < c; k++, p += n) { v128_t a = wasm_f32x4_splat(w[k]); s0 = ADD(s0, MUL(a, L(p))); s1 = ADD(s1, MUL(a, L(p + 4))); } if (act) { s0 = wasm_f32x4_pmax(zero, s0); s1 = wasm_f32x4_pmax(zero, s1); } S(y + i, s0); S(y + i + 4, s1); }
    for (; i < n; i++) { float s = b[q]; const float *p = x + i; for (int k = 0; k < c; k++, p += n) s += w[k] * *p; y[i] = act && s < 0 ? 0 : s; }
  }
}
/** Layer with a kernel; dw: each channel reads its own, else the one input channel. */
void conv(const float *x, const float *wt, const float *b, float *y, int dw, int o, int h, int w, int H, int W, int kh, int kw, int sh, int sw, int ph, int pad, int act) {
  for (int q = 0; q < o; q++) {
    const float *src = dw ? x + q * h * w : x; float *out = y + q * H * W; for (int i = 0; i < H * W; i++) out[i] = b[q];
    for (int a = 0; a < kh; a++) for (int e = 0; e < kw; e++) {
      const float g = wt[(q * kh + a) * kw + e]; const v128_t G = wasm_f32x4_splat(g); int from = pad - e > 0 ? (pad - e + sw - 1) / sw : 0, last = w - 1 + pad - e, to = last < 0 ? 0 : last / sw + 1; if (to > W) to = W;
      for (int r = 0; r < H; r++) { int yy = r * sh + a - ph; if (yy < 0 || yy >= h) continue; const float *s = src + yy * w + e - pad; float *d = out + r * W; int i = from; if (sw == 1) for (; i + 4 <= to; i += 4) S(d + i, ADD(L(d + i), MUL(G, L(s + i)))); for (; i < to; i++) d[i] += g * s[i * sw]; }
    }
    if (act) for (int i = 0; i < H * W; i++) if (out[i] < 0) out[i] = 0;
  }
}
