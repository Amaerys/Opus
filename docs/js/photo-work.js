// The picture reader's own thread: the app stays usable while it reads. In: { id, img: { data, width, height }, know }.
// Out: { id, step, at } while it works, then { id, read } or { id, error, code }.
import { loadNet } from './photo-net.js';
import { readPicture } from './photo-read.js';
export const NET_FILE = '../vendor/reader/reader.bin';
let net = null;
export async function getNet() { if (!net) { const r = await fetch(new URL(NET_FILE, import.meta.url)); if (!r.ok) throw new Error('The picture reader is not on this device yet. Connect to the internet once and try again'); net = loadNet(await r.arrayBuffer()); } return net; }
/** The straightened picture, for showing pieces of it. */
const flatOf = (t) => { const f = t.s.flat, px = new Uint8ClampedArray(f.w * f.h * 4); for (let i = 0, j = 0; j < px.length; i += 3, j += 4) { px[j] = f.c[i]; px[j + 1] = f.c[i + 1]; px[j + 2] = f.c[i + 2]; px[j + 3] = 255; } return { width: f.w, height: f.h, data: px }; };
/** The reader's answer without its working parts. */
export function plain(r) {
  const cells = r.cells.map(({ r: row, d, code, p, alt, bar, frame, absent }) => ({ r: row, d, code: code || '', p, alt: (alt || []).map(a => ({ w: a.w, p: a.p })), ...(bar ? { bar } : {}), ...(frame ? { frame } : {}), ...(absent ? { absent } : {}) }));
  const { X, Y, top, under, n, loose, first, week, pitch, hm, cap, headGood, field, nohead } = r.g; return { cells, left: r.left, top: r.top, tilt: r.tilt, turned: r.turned, g: { X, Y, top, under, n, loose, first, week, pitch, hm, cap, headGood, field: !!field, nohead: !!nohead }, flat: flatOf(r.t) };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async ({ data }) => {
  try { const read = plain(readPicture(data.img, await getNet(), data.know, (step, at = 0) => self.postMessage({ id: data.id, step, at }))); self.postMessage({ id: data.id, read }, [read.flat.data.buffer]); }
  catch (e) { const b = e.bare ? { X: e.bare.xs, Y: e.bare.ys, flat: flatOf(e.bare.t) } : null; self.postMessage({ id: data.id, error: e.message || String(e), code: e.code || '', bare: b }, b ? [b.flat.data.buffer] : []); }
};
