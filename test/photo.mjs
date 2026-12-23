// A rota or an overtime sheet that comes as a picture: read from its pixels, checked against what was drawn. The pictures in
// test/pictures are made up (people, numbers and shifts), drawn by a browser. Run: node test/photo.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib';
const at = (f) => new URL(`./pictures/${f}`, import.meta.url), json = (f) => JSON.parse(fs.readFileSync(at(f)));
const { loadNet, run, slow } = await import('../docs/js/photo-net.js'), { readPicture } = await import('../docs/js/photo-read.js'), { plain } = await import('../docs/js/photo-work.js');
const PR = await import('../docs/js/photo-rota.js'), FM = await import('../docs/js/field.js'), FT = await import('../docs/js/fieldteam.js'), { turn } = await import('../docs/js/photo-geom.js');
let fails = 0; const t = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.stack.split('\n').slice(0, 4).join('\n     ')); } };

/** PNG (8 bit, no interlace) → { data: RGBA, width, height } */
function png(buf) {
  let o = 8, w = 0, h0 = 0, type = 0, pal = null, idat = []; while (o < buf.length) { const n = buf.readUInt32BE(o), k = buf.toString('latin1', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + n); if (k === 'IHDR') { w = d.readUInt32BE(0); h0 = d.readUInt32BE(4); type = d[9]; assert.equal(d[8], 8, '8 bit'); } else if (k === 'PLTE') pal = d; else if (k === 'IDAT') idat.push(d); o += 12 + n; }
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], raw = zlib.inflateSync(Buffer.concat(idat)), st = w * ch, px = Buffer.alloc(st * h0), out = new Uint8ClampedArray(w * h0 * 4);
  for (let y = 0; y < h0; y++) { const f = raw[y * (st + 1)]; for (let i = 0; i < st; i++) { const a = i >= ch ? px[y * st + i - ch] : 0, b = y ? px[(y - 1) * st + i] : 0, c = y && i >= ch ? px[(y - 1) * st + i - ch] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); px[y * st + i] = raw[y * (st + 1) + 1 + i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]; } }
  for (let i = 0; i < w * h0; i++) { const v = px[i * ch]; if (type === 3) { out[i * 4] = pal[v * 3]; out[i * 4 + 1] = pal[v * 3 + 1]; out[i * 4 + 2] = pal[v * 3 + 2]; } else for (let q = 0; q < 3; q++) out[i * 4 + q] = ch < 3 ? v : px[i * ch + q]; out[i * 4 + 3] = 255; }
  return { data: out, width: w, height: h0 };
}
const net = loadNet(fs.readFileSync(new URL('../docs/vendor/reader/reader.bin', import.meta.url))), pic = (f) => png(fs.readFileSync(at(f))), read = (img, know = {}) => plain(readPicture(img, net, know));
const same = (a, b) => String(a || '').toUpperCase().replace(/\s/g, '') === String(b || '').toUpperCase().replace(/\s/g, '');
/** cells right, and cells that are wrong though the reader called them sure */
function score(r, people) { const n = r.g.n, o = { all: 0, ok: 0, bad: [] }; people.forEach((p, i) => { for (let d = 1; d <= n; d++) { const c = r.cells[i * n + d - 1]; o.all++; if (same(c.code, p.days[d])) o.ok++; else if (c.p >= PR.SURE) o.bad.push(`${i + 1}/${d}: ${p.days[d] || 'off'} read as ${c.code || 'off'}`); } }); return o; }

const T = json('rota.json'), O = json('overtime.json'), first = pic('rota.png'); let R = null;
await t('the fast layers (WebAssembly) and the plain ones give the same answer', () => { assert.ok(net.fast, 'no WebAssembly here'); const x = new Float32Array(24 * 70).map((_, i) => ((i * 7919) % 97) / 97), a = run(net, x, 70), b = slow(net, x, 70); assert.ok(a.p.every((v, i) => Math.abs(v - b.p[i]) < 1e-3)); });
await t('a screenshot of a rota: every row and day found, at least 97 in 100 cells right, nothing wrong that it calls sure', () => {
  R = read(first); assert.equal(R.g.n, 31); assert.equal(R.g.Y.length - 1, T.people.length); const s = score(R, T.people); assert.ok(s.ok >= s.all * 0.97, `${s.ok} of ${s.all}`); assert.deepEqual(s.bad, []);
  assert.deepEqual(PR.monthOfPicture(R, '', new Date(2027, 1, 20)) && [PR.monthOfPicture(R, '', new Date(2027, 1, 20)).year, PR.monthOfPicture(R, '', new Date(2027, 1, 20)).month], [2027, 3]);
});
const rotaOf = (people) => ({ id: 'fsed-2027-02', unitKind: 'fsed', unit: 'FSED', year: 2027, month: 2, daysInMonth: 28, legend: {}, legendList: [], people: people.map(p => ({ ...p, days: { 1: 'D' }, flags: {} })) });
await t('people of a saved rota are recognised by number and name, and the picture becomes a rota with their shifts', () => {
  const rotas = { a: rotaOf(T.people) }, r = PR.combine([read(first, { ...PR.knownFrom(rotas), codes: ['D', 'N', 'DV', 'PR', 'AD', 'OR'] })]), me = { id: T.people[2].id, name: T.people[2].name }, u = PR.understand(r, { rotas, now: new Date(2027, 1, 20), me });
  assert.equal(u.rows.filter(x => x.known).length, T.people.length); assert.equal(u.mine.person.id, me.id); assert.equal(u.kind, 'fsed');
  for (const x of u.ask.cells) for (let d = x.from; d <= x.to; d++) x.row.cells[d - 1].code = T.people[x.row.r].days[d] || '';   // the owner settles what is unsure
  const out = PR.buildRota(u, { name: 'x.png' }); assert.deepEqual([out.year, out.month, out.people.length], [2027, 3, T.people.length]); out.people.forEach((p, i) => { for (let d = 1; d <= 31; d++) assert.ok(same(p.days[d], T.people[i].days[d]), `${p.name} ${d}: ${p.days[d]} / ${T.people[i].days[d]}`); });
});
await t('a photo lying on its side is turned', () => { const s = score(read(turn(first, 1)), T.people); assert.ok(s.ok >= s.all * 0.95, `${s.ok} of ${s.all}`); });
await t('a picture with no schedule in it is refused in words', () => { assert.throws(() => read({ data: new Uint8ClampedArray(400 * 300 * 4).fill(255), width: 400, height: 300 }), /No schedule table/); });

const people = T.people.map(p => ({ id: p.id, name: p.name, mobile: '', title: '' })), know = { ...PR.knownFrom({ a: rotaOf(T.people) }), field: FM.guide({}).map(g => g.code) }, me = { id: O.me, name: people.find(p => p.id === O.me).name }; let F1 = null;
await t('an overtime screenshot: told by its codes; only people of the rota are named, nobody else’s name or number comes back', () => {
  F1 = read(pic('overtime-1.png'), know); assert.ok(PR.isFieldPicture(F1, know.field)); const got = F1.left.people.filter(p => p?.name).map(p => p.id).sort(), there = O.people.slice(0, F1.g.Y.length - 1).filter(p => p.known).map(p => p.id).sort(); assert.deepEqual(got, there);
  const say = JSON.stringify(F1.left.people); for (const p of O.people.filter(p => !p.known)) assert.ok(!say.includes(p.id) && !say.includes(p.name), p.name);
});
await t('two pictures of one sheet: the second, without day numbers, takes the columns of the first; my own row and the others are whole', () => {
  let bare = null; try { read(pic('overtime-2.png'), know); } catch (e) { bare = e; } assert.equal(bare?.code, 'nohead');
  const two = read(pic('overtime-2.png'), { ...know, head: { X: F1.g.X.map(x => x / F1.flat.width), n: F1.g.n, week: F1.g.week } }), all = PR.combine([F1, two]), u = PR.understandField(all, { now: new Date(2027, 1, 20), me });
  assert.deepEqual([u.year, u.month], [2027, 3]); assert.deepEqual(u.mine.cells.filter(c => c.code).map(c => `${c.d}:${c.code}`), ['3:QD', '4:QD', '29:QD']); assert.equal(u.mates.length, O.people.filter(p => p.known && p.id !== O.me).length);
  let ok = 0, n = 0; for (const x of u.mates) { const p = O.people.find(q => q.id === x.person.id); for (const c of x.cells) { n++; const good = same(c.code.replace(/\*/g, ''), (p.days[c.d] || '').replace(/\*/g, '')); if (good) ok++; else assert.ok(c.p < PR.SURE, `${c.d}: ${p.days[c.d] || 'off'} read as ${c.code}, sure`); } } assert.ok(ok >= n * 0.96, `${ok} of ${n}`);
});
await t('the day you name for the first column works too', () => { const r = read(pic('overtime-2.png'), { ...know, head: { day: 1 } }); assert.equal(r.g.n, 31); });
console.log(fails ? `${fails} FAILED` : 'photo: all passed'); process.exit(fails ? 1 : 0);
