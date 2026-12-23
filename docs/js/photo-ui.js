// A schedule that comes as a picture (screenshot, photo, scanned PDF): read on this device, checked by you, then saved like any
// other rota. The picture never leaves the phone and is not kept. What the reader is not sure of is shown beside its own piece of
// the picture; your own row is always shown whole, because one wrong day there is a missed shift.
import { h, toast, MONTHS, DAY_SHORT, pad2, fmtMin, firstName } from './util.js';
import * as PR from './photo-rota.js';
import * as FT from './fieldteam.js';
let ctx = null;
export function initPhoto(c) { ctx = c; }
export const isPicture = (f) => /^image\//.test(f.type || '') || /\.(jpe?g|png|webp|bmp|gif|heic|heif|avif)$/i.test(f.name || '');

// ── pixels ──
const MAX = 3600;
function pixels(src, w, h0) { const k = Math.min(1, MAX / Math.max(w, h0)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h0 * k); const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height); c.width = c.height = 0; return { data: d.data, width: d.width, height: d.height }; }
async function fromFile(f) {
  let b; try { b = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { throw new Error('This picture cannot be opened on this device. Send it as a JPG or PNG, or take a screenshot of it'); }
  const img = pixels(b, b.width, b.height); b.close?.(); return img;
}
async function* fromPdf(buf) {
  const { pdfDoc } = await import('./pdftext.js'), doc = await pdfDoc(buf);
  try { for (let i = 1; i <= Math.min(doc.numPages, 4); i++) { const page = await doc.getPage(i), v1 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: Math.min(5, 2600 / Math.max(v1.width, v1.height)) }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); await page.render({ canvasContext: c.getContext('2d'), viewport: v, background: '#fff' }).promise; yield pixels(c, c.width, c.height); c.width = c.height = 0; } } finally { doc.destroy(); }
}

// ── the reader's thread ──
let worker = null, seq = 0; const waiting = new Map();
function readOff(img, know, step) {
  if (!worker) {
    worker = new Worker(new URL('./photo-work.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const w = waiting.get(data.id); if (!w) return; if (data.step) return w.step(data.step, data.at); waiting.delete(data.id); if (data.read) w.ok(data.read); else w.no(Object.assign(new Error(data.error), { code: data.code, bare: data.bare })); };
    worker.onerror = (e) => { e.preventDefault?.(); for (const w of waiting.values()) w.no(new Error('The picture reader could not start. Connect to the internet once and try again')); waiting.clear(); worker = null; };
  }
  return new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no, step }); worker.postMessage({ id, img, know }, [img.data.buffer]); });
}
const stop = () => { worker?.terminate(); worker = null; waiting.clear(); };
/** The thread takes a lot of memory for one picture: it is let go once the answer is in. */
const rest = () => { if (!waiting.size) stop(); };

/**
 * Pictures of one schedule, or a scanned PDF's bytes → what to save, once you have checked it: { rota, me } or { field: { year, month, days,
 * team, from, to } }; null when you close it without saving. files: one or more; pictures of different sheets are checked one after the other.
 */
export async function importPictures(files, buf = null) {
  const out = [], groups = []; for (const x of await readAll(files, buf) || []) { const g = groups.find(q => q.field === x.field && (!q.when || !x.when || (q.when.year === x.when.year && q.when.month === x.when.month))); if (g) { g.reads.push(x.read); g.names.push(x.name); g.when ||= x.when; } else groups.push({ field: x.field, when: x.when, reads: [x.read], names: [x.name] }); }
  for (const g of groups) { const got = await review(g.reads, g.names.find(Boolean) || ''); if (got) out.push(got); } return out;
}
function knowNow(head = null) {
  const s = ctx.S(), know = PR.knownFrom(s.rotas), me = s.me; know.field = ctx.fieldCodes(); if (me && !know.people.some(p => p.id === me.id)) know.people.push({ id: me.id || '', name: me.name, mobile: '', title: '' }); if (head) know.head = head; return know;
}
/** Read every picture. One without day numbers is read again with the columns of one that has them, or with the day you name. → [{ read, name, field, when }] or null when stopped */
async function readAll(files, buf = null, like = null) {
  const say = h('p', { class: 'small', role: 'status' }, 'Opening the picture'), fill = h('i', { style: { width: '4%' } }); let shut = false;
  const wait = hold(ctx.sheet([h('h2', {}, 'Reading the schedule'), say, h('div', { class: 'ph-bar' }, fill), h('p', { class: 'tiny dim' }, 'On this device only. It can take a minute on a phone.'), h('div', { class: 'row sh-foot' }, h('button', { class: 'btn ghost grow', onClick: () => wait.close() }, 'Stop'))]), () => { if (!shut) { shut = true; for (const w of waiting.values()) w.no(Object.assign(new Error('stopped'), { code: 'stopped' })); stop(); } });
  const total = files.length; let i = 0; const step = (t, at) => { say.textContent = `${t}${total > 1 ? ` (${i + 1} of ${total})` : ''}`; fill.style.width = `${(i * 100 + ({ 'Finding the table': 12, 'Turning the picture': 14, 'Reading the cells': 25 + 55 * at, 'Reading the names': 86 }[t] || 10)) / total}%`; };
  const headOf = (r) => ({ X: r.g.X.map(x => x / r.flat.width), n: r.g.n, week: r.g.week }), got = [], bare = [];
  const add = (read, name) => { const w = PR.monthOfPicture(read, name); got.push({ read, name, field: PR.isFieldPicture(read, ctx.fieldCodes()), when: w.sure ? { year: w.year, month: w.month } : null }); };
  try {
    if (buf) { let last = null; for await (const img of fromPdf(buf)) { if (shut) return null; try { add(await readOff(img, knowNow(), step), files[0]?.name || ''); } catch (e) { last = e; if (e.code !== 'none' && e.code !== 'nohead') throw e; } } if (!got.length) throw last || new Error('No page could be read'); }
    else for (; i < files.length; i++) { try { add(await readOff(await fromFile(files[i]), knowNow(), step), files[i].name || ''); } catch (e) { if (e.code !== 'nohead') throw e; bare.push({ f: files[i], e }); } if (shut) return null; }
    i = 0; for (const { f, e } of bare) {
      let read = null; const seen = [like, ...got.filter(x => !x.read.g.nohead).map(x => headOf(x.read))].find(Boolean);
      if (seen) try { read = await readOff(await fromFile(f), knowNow(seen), step); } catch (x) { if (x.code !== 'nohead') throw x; }
      if (!read && !shut) { const day = await askDay(e.bare); if (!day) continue; read = await readOff(await fromFile(f), knowNow({ day }), step); }
      if (shut) return null; if (read) add(read, f.name || '');
    }
    shut = true; wait.close(); rest(); return got;
  } catch (e) { if (e.code === 'stopped') return null; shut = true; wait.close(); rest(); throw e; }
}
/** No day numbers in view: which day is the first column? */
const askDay = (bare) => new Promise((done) => {
  let day = 0; const c = document.createElement('canvas'), x0 = Math.max(0, bare.X[0] - (bare.X[1] - bare.X[0]) * 3), x1 = Math.min(bare.flat.width, bare.X[Math.min(5, bare.X.length - 1)]), y0 = bare.Y[0], y1 = bare.Y[Math.min(6, bare.Y.length - 1)], w = Math.min(340, innerWidth - 60), k = w * 2 / (x1 - x0); c.className = 'ph-cut'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'The first day columns of the picture'); c.width = w * 2; c.height = (y1 - y0) * k; c.style.width = `${w}px`; c.style.height = `${c.height / 2}px`;
  const src = document.createElement('canvas'); src.width = bare.flat.width; src.height = bare.flat.height; src.getContext('2d').putImageData(new ImageData(bare.flat.data, bare.flat.width, bare.flat.height), 0, 0); const g = c.getContext('2d'); g.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height); g.lineWidth = 6; g.strokeStyle = '#ff7a1a'; g.strokeRect((bare.X[0] - x0) * k, 3, (bare.X[1] - bare.X[0]) * k, c.height - 6);
  const sel = h('select', { 'aria-label': 'Day of the marked column', 'data-nodirty': '', onChange: (e) => { day = +e.target.value; go.disabled = !day; } }, h('option', { value: '' }, 'Pick the day'), ...Array.from({ length: 31 }, (_, i) => h('option', { value: i + 1 }, i + 1))), go = h('button', { class: 'btn primary grow', disabled: true, onClick: () => { const d = day; day = -1; sh.close(); done(d); } }, 'Go on');
  const sh = hold(ctx.sheet([h('h2', {}, 'Which day is this column?'), h('p', { class: 'small muted' }, 'The day numbers are not in this picture, so Opus can’t tell.'), c, h('div', { class: 'row', style: { marginTop: '10px' } }, sel, go)]), () => { if (day !== -1) done(0); });
});
/** A sheet that a stray tap beside it does not close; onGone runs when it closes in any way. */
function hold(sh, onGone) {
  const bg = sh.box.parentElement; bg.addEventListener('click', (e) => { if (e.target === bg) e.stopImmediatePropagation(); }, true); bg.dataset.dirty = '1';
  const mo = new MutationObserver(() => { if (!bg.isConnected) { mo.disconnect(); onGone(); } }); mo.observe(document.body, { childList: true }); return sh;
}

// ── the check ──
function review(reads, name) {
  return new Promise((done) => {
    let read = PR.combine(reads), myRow = null; const kept = new Map();
    const S = ctx.S(), fieldPic = PR.isFieldPicture(read, ctx.fieldCodes()); let me = S.me, month = null, u = null, saved = null;
    const settled = new Set(), hoursPick = {}; let mineOk = false, monthOk = false; const key = (row, d) => `${row.r}|${d}`;
    const srcs = []; const draw = () => { for (let k = srcs.length; k < read.pics.length; k++) { const f = read.pics[k].flat, c = document.createElement('canvas'); c.width = f.width; c.height = f.height; c.getContext('2d').putImageData(new ImageData(f.data, f.width, f.height), 0, 0); srcs.push(c); } }; draw();
    const Gs = (k) => read.pics[k].g, top = h('div'), list = h('div'), foot = h('div', { class: 'ph-foot' });
    const sh = hold(ctx.sheet(h('div', { class: 'ph' }, top, list, foot)), () => { for (const c of srcs) c.width = 0; done(saved); });
    const think = () => { u = fieldPic ? PR.understandField(read, { name, me, month, myRow }) : PR.understand(read, { rotas: S.rotas, name, me, month }); };
    /** a piece of the picture, u0…u1 × v0…v1, drawn `wide` CSS pixels wide */
    const piece = (k0, parts, wide, tall, mark = null, alt = '') => { const src = srcs[k0];
      const k = Math.min(3, window.devicePixelRatio || 1), c = h('canvas', { class: 'ph-cut', role: 'img', 'aria-label': alt, style: { width: `${wide}px`, height: `${tall}px` } }); c.width = wide * k; c.height = tall * k; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; const all = parts.reduce((t, p) => t + p[3] - p[2], 0); let y = 0;
      for (const [a, b, v0, v1] of parts) { const hh = (v1 - v0) / all * c.height; g.drawImage(src, a, v0, b - a, v1 - v0, 0, y, c.width, hh); if (mark && mark.v0 >= v0 - 1 && mark.v0 < v1) { const x0 = (mark.a - a) / (b - a) * c.width, x1 = (mark.b - a) / (b - a) * c.width, y0 = y + (mark.v0 - v0) / (v1 - v0) * hh, y1 = y + (mark.v1 - v0) / (v1 - v0) * hh; g.lineWidth = 3 * k; g.strokeStyle = '#ff7a1a'; g.strokeRect(x0 - k, y0 - k, x1 - x0 + 2 * k, y1 - y0 + 2 * k); } y += hh; } return c;
    };
    const vOf = (c) => [Gs(c.k).Y[c.pr], Gs(c.k).Y[c.pr + 1]], wide = Math.min(660, sh.box.clientWidth - 36), dayName = (d) => DAY_SHORT[new Date(u.year, u.month - 1, d).getDay()];
    const text = (code) => (code ? (fieldPic ? ctx.zoneName(code) : ctx.codeText(code, u.base)) : 'Off');
    const setCell = (row, c, code) => { const from = c.bar ? c.bar[0] : c.d, to = c.bar ? c.bar[1] : c.d; for (let d = from; d <= to; d++) { const x = row.cells[d - 1]; x.code = code; x.p = 1; if (x.bar) { x.bar = null; } settled.add(key(row, d)); } };
    const oneCell = (row, d, code) => { const x = row.cells[d - 1]; if (x.bar) { const b = x.bar; for (let q = b[0]; q <= b[1]; q++) row.cells[q - 1].bar = null; } x.code = code; x.p = 1; settled.add(key(row, d)); };
    const allCodes = () => { const m = new Map(); for (const x of u.rows) for (const c of x.cells) if (c.code && c.p >= PR.SURE) m.set(c.code, (m.get(c.code) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
    /** every code to choose from, for one day */
    const picker = (row, d) => {
      const box = h('input', { type: 'text', maxlength: 24, placeholder: 'Another code, as written', 'aria-label': 'Another code', 'data-nodirty': '' }), put = (code) => { pk.close(); oneCell(row, d, code); paint(); }, c = row.cells[d - 1], G = Gs(c.k), a = Math.max(0, d - 3), b = Math.min(G.n, d + 2), [v0, v1] = vOf(c);
      const pk = ctx.sheet([h('h2', {}, `${dayName(d)} ${d}`), c.absent ? null : piece(c.k, [[G.X[a], G.X[b], v0 - 2, v1 + 2]], Math.min(wide, 340), 52, { a: G.X[d - 1], b: G.X[d], v0, v1 }, `The picture around day ${d}`), h('div', { class: 'ph-opts', style: { marginTop: '10px' } }, ...allCodes().slice(0, 24).map(c => h('button', { class: 'btn', onClick: () => put(c) }, h('b', {}, c), text(c) !== c ? h('small', {}, text(c)) : null)), h('button', { class: 'btn', onClick: () => put('') }, 'Off, no shift')), h('div', { class: 'row', style: { marginTop: '10px' } }, box, h('button', { class: 'btn', onClick: () => { const v = box.value.trim(); if (v) put(v); } }, 'Use'))]);
    };
    const addMore = (label) => { const input = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, 'data-nodirty': '', onChange: async (e) => { const fs = [...e.target.files]; if (!fs.length) return; try { const full = read.pics.find(p => !p.g.nohead), got = await readAll(fs, null, full ? { X: full.g.X.map(x => x / full.flat.width), n: full.g.n, week: full.g.week } : null); if (!got?.length) return; const same = got.filter(x => x.field === fieldPic); if (same.length < got.length) toast('That picture is another kind of schedule: import it on its own', 'err'); if (same.length) { reads.push(...same.map(x => x.read)); read = PR.combine(reads); if (read.lost) toast('One picture shows neither names nor the same rows, so it could not be placed', 'err'); draw(); settled.clear(); mineOk = false; myRow = null; think2(); } } catch (x) { toast(x.message, 'err'); } } }); return h('span', {}, input, h('button', { class: 'btn', onClick: () => input.click() }, label)); };
    /** every line of the picture, to point at your own when its name and number are cut off or unreadable */
    const pickMine = () => { const pk = ctx.sheet([h('h2', {}, 'Which line is yours?'), h('p', { class: 'small muted' }, 'Tap your line in the picture.'), ...read.at.map((x, i) => [x, i]).filter(([, i]) => read.cells.slice(i * read.g.n, i * read.g.n + read.g.n).some(c => c.code)).map(([x, i]) => { const G = Gs(x.k), v = [G.Y[x.r], G.Y[x.r + 1]], x0 = read.pics[x.k].left.cols[0]?.u0 ?? G.X[(G.first || 1) - 1], w = Math.min(wide, 640); return h('button', { class: 'ph-line', 'aria-label': `Line ${i + 1}`, onClick: () => { myRow = i; pk.close(); think2(); } }, piece(x.k, [[x0, G.X[G.n], v[0] - 1, v[1] + 1]], w - 20, Math.max(16, (w - 20) * (v[1] - v[0]) / (G.X[G.n] - x0)), null, '')); })]); };
    const mineCard = () => {
      if (!u.mine) return !me && !fieldPic ? h('div', { class: 'card ph-card' }, h('b', {}, 'Which row is you?'), h('p', { class: 'small muted' }, 'So you can check your own shifts before anything is saved.'), h('select', { 'aria-label': 'Your row', 'data-nodirty': '', onChange: (e) => { const x = u.rows[+e.target.value]; if (x) { me = { name: x.person.name, id: x.person.id }; think2(); } } }, h('option', { value: '' }, 'Pick your name'), ...u.rows.map((x, i) => h('option', { value: i }, x.person.name))))
        : h('div', { class: 'card ph-card' }, h('b', {}, fieldPic ? 'Your line was not found' : 'Your row is not in this picture'), h('p', { class: 'small muted' }, fieldPic ? 'Your name or staff number is cut off or too small to read. Tap your line, or add a picture that shows it.' : `Opus has you as ${me?.name || 'nobody yet'}${me?.id ? ` (ID ${me.id})` : ''}. Your shifts will not change.`), fieldPic ? h('div', { class: 'row wrap' }, h('button', { class: 'btn primary', onClick: pickMine }, 'Tap my line'), addMore('Add a picture')) : null);
      const row = u.mine, size = wide < 480 ? 8 : 11, strips = []; let cur = null;   // eight days a strip; a new one where another picture goes on
      for (const c of row.cells) { if (c.absent) { cur = null; continue; } if (!cur || cur.k !== c.k || cur.cells.length >= size) strips.push(cur = { k: c.k, cells: [] }); cur.cells.push(c); }
      return h('div', { class: 'card ph-card' }, h('b', {}, `Your row: ${row.person.name}`), h('p', { class: 'small muted' }, 'Compare it with the picture. Tap a day to change it.'),
        ...strips.map(({ k, cells }) => { const G = Gs(k), a = cells[0].d, b = cells[cells.length - 1].d, [v0, v1] = vOf(cells[0]), w = Math.round(wide * cells.length / size) - 24, head = G.nohead ? [] : [[G.X[a - 1], G.X[b], G.top, G.under]]; return h('div', { class: 'ph-week' }, piece(k, [...head, [G.X[a - 1], G.X[b], v0 - 1, v1 + 1]], w, head.length ? 66 : 30, null, `Days ${a} to ${b} of your row in the picture`), h('div', { class: 'ph-days', style: { width: `${w}px`, gridTemplateColumns: `repeat(${cells.length}, 1fr)` } }, ...cells.map(c => h('button', { class: `ph-day ${c.code ? 'on' : ''} ${c.p < PR.SURE ? 'ask' : ''}`, 'aria-label': `${dayName(c.d)} ${c.d}: ${c.code || 'off'}`, onClick: () => picker(row, c.d) }, G.nohead || fieldPic ? h('small', {}, c.d) : null, c.code ? short(c.code) : '·')))); }),
        missing(row), h('button', { class: `btn ${mineOk ? '' : 'primary'}`, style: { marginTop: '10px', width: '100%' }, 'aria-pressed': String(mineOk), onClick: () => { mineOk = !mineOk; paint(); } }, mineOk ? '✓ My row is right' : 'My row is right'));
    };
    const short = (c) => (c.length <= 5 ? c : c.split(/\s+/).map(w => w[0]).join('').toUpperCase());
    const missing = () => { const m = PR.daysMissing({ ...u, rows: u.mine ? [u.mine] : u.rows }); return m ? h('div', {}, h('p', { class: 'small late' }, `Not in ${read.pics.length > 1 ? 'these pictures' : 'this picture'}: day${m.length === 1 && m[0].from === m[0].to ? '' : 's'} ${m.map(x => (x.from === x.to ? x.from : `${x.from} to ${x.to}`)).join(', ')}. ${fieldPic || u.prev ? 'They stay as they were.' : 'They will show “?”, not off.'}`), addMore('Add the rest of the sheet')) : null; };
    const cellCard = ({ row, cell, from, to }) => {
      const G = Gs(cell.k), a = Math.max(0, from - 3), b = Math.min(G.n, to + 2), [v0, v1] = vOf(cell), w = Math.min(wide - 24, Math.max(200, (b - a) * 44)), put = (code) => { setCell(row, cell, code); paint(); };
      const was = u.prev?.people.find(p => p.id ? p.id === row.person.id : p.name === row.person.name)?.days?.[from], bare = (c) => (fieldPic ? c.replace(/\*+$/, '') : c), opts = [...new Set([...(cell.alt || []).filter((x, i, l) => x.w && x.p > 0.004 && l.findIndex(y => bare(y.w) === bare(x.w)) === i).slice(0, 3).map(x => x.w), ...(cell.code ? [cell.code] : [])])];
      return h('div', { class: 'card ph-card' }, h('div', { class: 'small' }, h('b', {}, `${dayName(from)} ${from}${to > from ? ` to ${to}` : ''}`), ` · ${row.person.name}`), piece(cell.k, [...(G.nohead ? [] : [[G.X[a], G.X[b], G.top, G.under]]), [G.X[a], G.X[b], v0 - 2, v1 + 2]], w, G.nohead ? 40 : 70, { a: G.X[from - 1], b: G.X[to], v0, v1 }, 'This cell in the picture'),
        h('div', { class: 'ph-opts' }, ...opts.map(c => h('button', { class: 'btn', onClick: () => put(c) }, h('b', {}, c), text(c) !== c ? h('small', {}, text(c)) : null)), h('button', { class: 'btn', onClick: () => put('') }, 'Off'), h('button', { class: 'btn ghost', onClick: () => picker(row, from) }, 'Other')), was !== undefined ? h('div', { class: 'tiny dim' }, `Saved now: ${was}`) : null);
    };
    const personCard = (row) => {
      const f = (k, label, mode) => h('label', { class: 'ph-f' }, h('span', { class: 'tiny dim' }, label), h('input', { type: 'text', inputmode: mode || 'text', value: row.person[k] || '', 'data-nodirty': '', onInput: (e) => { row.person[k] = e.target.value.trim(); } })), { k, r } = read.at[row.r], G = Gs(k), v0 = G.Y[r], v1 = G.Y[r + 1], x0 = read.pics[k].left.cols[0]?.u0 ?? 0;
      return h('div', { class: 'card ph-card' }, h('b', { class: 'small' }, 'New name'), piece(k, [[x0, G.X[0], v0 - 1, v1 + 1]], wide - 24, Math.max(24, Math.round((wide - 24) * (v1 - v0) / (G.X[0] - x0))), null, 'This name in the picture'), f('name', 'Name'), h('div', { class: 'row' }, f('id', 'Staff ID', 'numeric'), f('mobile', 'Mobile', 'tel')),
        h('button', { class: 'btn', onClick: () => { if (!row.person.name) return toast('Type the name first', 'err'); row.checked = true; paint(); } }, 'This is right'));
    };
    /** overtime: a line that looks like someone on your rota, but not for certain */
    const mateCard = (row) => {
      const { k, r } = read.at[row.r], G = Gs(k), v0 = G.Y[r], v1 = G.Y[r + 1], x0 = read.pics[k].left.cols[0]?.u0 ?? 0;
      return h('div', { class: 'card ph-card' }, h('b', { class: 'small' }, `Is this ${row.person.name}?`), piece(k, [[x0, G.X[0], v0 - 1, v1 + 1]], wide - 24, Math.max(24, Math.round((wide - 24) * (v1 - v0) / (G.X[0] - x0))), null, 'This line in the picture'), h('p', { class: 'tiny dim' }, row.person.id ? `Staff number on your rota: ${row.person.id}` : ''),
        h('div', { class: 'ph-opts' }, h('button', { class: 'btn', onClick: () => { kept.set(row.r, true); think2(); } }, 'Yes'), h('button', { class: 'btn', onClick: () => { kept.set(row.r, false); think2(); } }, 'No, leave them out')));
    };
    const changesCard = () => { const l = changeLines(ctx.S(), answer()); return l.length ? h('div', { class: 'card ph-card' }, h('b', {}, 'What this changes'), ...l.map(x => h('div', { class: 'small' }, x))) : null; };
    const answer = () => ({ year: u.year, month: u.month, from: u.from, to: u.n, days: u.mine ? Object.fromEntries(u.mine.cells.filter(c => c.code).map(c => [c.d, c.code])) : null, team: Object.fromEntries(u.mates.filter(x => x.ok).map(x => [FT.personKey(x.person), Object.fromEntries(x.cells.filter(c => c.code).map(c => [c.d, c.code]))])) });
    const hourCard = (x) => {
      const t = (m) => (m ? `${fmtMin(m.start)}–${fmtMin(m.end)}` : ''), use = (v) => { hoursPick[x.code] = v; paint(); };
      return h('div', { class: 'card ph-card' }, h('b', { class: 'small' }, `${x.code}: the hours look different`), h('div', { class: 'ph-opts' }, h('button', { class: 'btn', onClick: () => use(x.was) }, `Keep ${t(x.was)}`), h('button', { class: 'btn', onClick: () => use(x.now) }, `Use ${t(x.now)} from the picture`)));
    };
    /** hours of codes no saved schedule knows: all on one card, one tap when they are right */
    const typedHours = new Map(), newHours = (list) => {
      const m = (v) => { const [p, q] = v.split(':').map(Number); return p * 60 + q; }, rows = list.map(x => { const o = typedHours.get(x.code) || (x.now ? [fmtMin(x.now.start), fmtMin(x.now.end)] : ['', '']); typedHours.set(x.code, o); const box = (i, what) => h('input', { type: 'time', value: o[i], 'aria-label': `${x.code} ${what}`, 'data-nodirty': '', onInput: (e) => { o[i] = e.target.value; } }); return h('div', { class: 'ph-hr' }, h('b', {}, x.code), box(0, 'starts'), h('span', { class: 'tiny dim' }, 'to'), box(1, 'ends')); });
      return h('div', { class: 'card ph-card' }, h('b', {}, 'Shift hours'), h('p', { class: 'small muted' }, 'Read from the picture. Your alarms and totals use them, so compare them once. Leave a line empty if it has no hours.'), ...rows,
        h('button', { class: 'btn', style: { width: '100%', marginTop: '10px' }, onClick: () => { for (const x of list) { const [a, b] = typedHours.get(x.code); hoursPick[x.code] = a && b ? { start: m(a), end: m(b) } : null; } paint(); } }, 'These hours are right'));
    };
    const monthCard = () => {
      const opts = [...(u.others || [])], now = new Date(); for (let k = -2; k <= 12; k++) { const d = new Date(now.getFullYear(), now.getMonth() + k, 1), o = { year: d.getFullYear(), month: d.getMonth() + 1 }; if (!opts.some(x => x.year === o.year && x.month === o.month)) opts.push(o); } if (!opts.some(x => x.year === u.year && x.month === u.month)) opts.unshift({ year: u.year, month: u.month });
      const sel = h('select', { 'aria-label': 'Month', 'data-nodirty': '', onChange: (e) => { const [y, m] = e.target.value.split('-').map(Number); month = { year: y, month: m }; monthOk = true; think2(); } }, ...opts.sort((a, b) => a.year - b.year || a.month - b.month).map(o => h('option', { value: `${o.year}-${o.month}`, selected: o.year === u.year && o.month === u.month }, `${MONTHS[o.month - 1]} ${o.year}`)));
      return u.ask.month && !monthOk ? h('div', { class: 'card ph-card' }, h('b', {}, 'Which month is this?'), h('p', { class: 'small muted' }, 'The month could not be read for certain.'), h('div', { class: 'row' }, sel, h('button', { class: 'btn', onClick: () => { month = { year: u.year, month: u.month }; monthOk = true; think2(); } }, 'Right'))) : null;
    };
    const think2 = () => { const typed = new Map((u?.rows || []).map(x => [x.r, x])); think(); if (fieldPic) { for (const [r, yes] of kept) { const x = u.mates.find(m => m.r === r); if (x) x.ok = yes; } const no = (x) => kept.get(x.r) === false || (!x.ok && u.mates.some(m => m !== x && m.ok && m.person.id === x.person.id)); const out = new Set(u.mates.filter(no)); u.mates = u.mates.filter(x => !out.has(x)); u.rows = u.rows.filter(x => !out.has(x)); u.ask.people = u.mates.filter(x => !x.ok); u.ask.cells = u.ask.cells.filter(x => !out.has(x.row)); } for (const x of u.rows) { const o = typed.get(x.r); if (o?.checked) { x.checked = true; x.person = o.person; } } paint(); };
    const newcomers = () => { const x = u.rows.filter(r => !r.known && r.checked); return x.length && u.prev ? h('p', { class: 'small muted' }, `New in this picture: ${x.map(r => r.person.name).join(', ')}.`) : null; };
    const missingNow = () => PR.daysMissing({ ...u, rows: u.mine ? [u.mine] : u.rows });
    let shown = 12;
    function paint() {
      const cells = u.ask.cells.filter(x => !settled.has(key(x.row, x.from))), my = cells.filter(x => x.row === u.mine), rest = cells.filter(x => x.row !== u.mine), ppl = u.ask.people.filter(x => !x.checked), hrs = u.ask.hours.filter(x => !(x.code in hoursPick)), blur = u.ask.cells.length > read.cells.length * 0.22;
      const left = my.length + rest.length + ppl.length + hrs.filter(x => x.was).length + (hrs.some(x => !x.was) ? 1 : 0) + (u.ask.month && !monthOk ? 1 : 0) + (u.mine && !mineOk ? 1 : 0), y = sh.box.scrollTop, gone = fieldPic && !u.mine && !u.mates.length;
      top.replaceChildren(h('h2', {}, `${fieldPic ? 'Overtime' : 'Check'} ${MONTHS[u.month - 1]} ${u.year}`), h('p', { class: 'small muted' }, fieldPic ? `${u.mine ? `Your line${u.mates.length ? ` and ${u.mates.length} from your rota` : ''}` : u.mates.length ? `${u.mates.length} from your rota, not you yet` : 'Nobody from your rota yet'}. Nobody else on the sheet is kept. ${left ? `${left} left to check.` : 'Everything is checked.'}` : `${u.rows.length} people read from the picture. ${left ? `${left} thing${left === 1 ? '' : 's'} to check, then it can be saved.` : 'Everything is checked.'}`), blur ? h('p', { class: 'small late' }, `This picture is hard to read: ${u.ask.cells.length} cells are unsure. A sharper one, or the Excel file, saves you the checking.`) : null);
      list.replaceChildren(monthCard(), mineCard(), ...my.map(cellCard), ...hrs.filter(x => x.was).map(hourCard), hrs.some(x => !x.was) ? newHours(hrs.filter(x => !x.was)) : null, ...ppl.slice(0, shown).map(fieldPic ? mateCard : personCard), newcomers(), fieldPic && !left ? changesCard() : null,
        rest.length ? h('div', { class: 'title', style: { margin: '14px 0 4px' } }, `Other people’s days (${rest.length})`) : null, ...rest.slice(0, shown).map(cellCard),
        rest.length > shown || ppl.length > shown ? h('button', { class: 'btn', style: { width: '100%' }, onClick: () => { shown += 24; paint(); } }, 'Show more') : null,
        rest.length > 3 ? h('button', { class: 'btn ghost', style: { width: '100%' }, onClick: () => { for (const x of rest) setCell(x.row, x.cell, x.cell.code); toast(`${rest.length} days saved as the reader’s best guess. They are other people’s, not yours.`, '', { ms: 6000 }); paint(); } }, `Take the best guess for these ${rest.length}`) : null, fieldPic && !missingNow() && u.mine ? h('div', { style: { marginTop: '10px' } }, addMore('Add another picture of this sheet')) : null);
      foot.replaceChildren(h('button', { class: 'btn ghost', onClick: () => sh.close() }, 'Don’t save'), h('button', { class: 'btn primary grow', disabled: left > 0 || gone, onClick: () => save() }, gone ? 'Nobody to save yet' : left ? `${left} left to check` : fieldPic && !u.mine ? 'Save without my line' : `Save ${MONTHS[u.month - 1]}`));
      sh.box.scrollTop = y;
    }
    function save() {
      if (fieldPic) saved = { field: answer() };
      else saved = { rota: PR.buildRota(u, { name, hours: Object.fromEntries(Object.entries(hoursPick).filter(([, v]) => v)) }), me: S.me ? null : me };
      sh.close();
    }
    think(); paint();
  });
}

const daysText = (l) => l.sort((a, b) => a - b).join(', ');
/** In words, what a new reading of an overtime month changes: yours first, then the people of your rota. f: { year, month, from, to, days, team } */
export function changeLines(s, f) {
  const out = [], pre = `${f.year}-${pad2(f.month)}-`, M = MONTHS[f.month - 1].slice(0, 3), name = (c) => ctx.zoneName(c), had = (s.fieldTeam?.[FT.ymKey(f.year, f.month)]) || Object.keys(s.field || {}).some(k => k.startsWith(pre));
  if (f.days) { const add = [], gone = [], other = []; for (let d = f.from; d <= f.to; d++) { const a = s.field?.[`${pre}${pad2(d)}`]?.code || '', b = f.days[d] || ''; if (!a && b) add.push(d); else if (a && !b) gone.push(d); else if (a && a.replace(/\*+$/, '') !== b.replace(/\*+$/, '')) other.push(`${d}: ${name(a)} becomes ${name(b)}`); }
    const l = [add.length ? `${M} ${daysText(add)} added` : '', gone.length ? `${M} ${daysText(gone)} removed` : '', ...other.map(x => `${M} ${x}`)].filter(Boolean); out.push(l.length ? `You: ${l.join('; ')}.` : 'You: nothing changes.'); }
  const ch = FT.diff(s, f, f.team || {}, f); if (!had && ch.length) out.push(`Overtime added for ${ch.length} ${ch.length === 1 ? 'person' : 'people'} from your rota: ${ch.map(x => x.name.replace(/^Dr\.?\s*/, '')).join(', ')}.`);
  else for (const x of ch) out.push(`${x.name}: ${[x.add.length ? `${M} ${daysText(x.add)} added` : '', x.gone.length ? `${M} ${daysText(x.gone)} removed` : '', ...x.other.map(o => `${M} ${o.d}: ${name(o.was)} becomes ${name(o.now)}`)].filter(Boolean).join('; ')}.`);
  return out;
}
/** The overtime sheet as an Excel file: doubtful names are asked and a replaced month is shown before it is saved. ask: fieldteam.js matchAll. → the answer to save, or null */
export function confirmField(f, ask) {
  const s = ctx.S(), again = !!s.fieldTeam?.[FT.ymKey(f.year, f.month)]; if (!ask.length && !again) return Promise.resolve(f);
  return new Promise((done) => {
    let ok = null; const open = [...ask], names = new Map(FT.rotaPeople(s, f).map(p => [p.key, p.name])), body = h('div');
    const sh = hold(ctx.sheet(h('div', { class: 'ph' }, h('h2', {}, `Overtime ${MONTHS[f.month - 1]} ${f.year}`), body)), () => done(ok));
    const paint = () => body.replaceChildren(...open.map(a => h('div', { class: 'card ph-card' }, h('b', { class: 'small' }, `Is “${a.line.name}” your colleague ${names.get(a.key)}?`), h('p', { class: 'tiny dim' }, a.by === 'id' ? 'The staff number fits, the name does not.' : 'The name fits, the staff number does not.'), h('div', { class: 'ph-opts' }, h('button', { class: 'btn', onClick: () => { f.team[a.key] = a.line.days; open.splice(open.indexOf(a), 1); paint(); } }, 'Yes'), h('button', { class: 'btn', onClick: () => { open.splice(open.indexOf(a), 1); paint(); } }, 'No, leave them out')))),
      ...(open.length ? [] : [h('div', { class: 'card ph-card' }, h('b', {}, 'What this changes'), ...(changeLines(s, f).map(x => h('div', { class: 'small' }, x))))]),
      h('div', { class: 'ph-foot' }, h('button', { class: 'btn ghost', onClick: () => sh.close() }, 'Don’t save'), h('button', { class: 'btn primary grow', disabled: open.length > 0, onClick: () => { ok = f; sh.close(); } }, open.length ? `${open.length} left to check` : `Save ${MONTHS[f.month - 1]}`)));
    paint();
  });
}
