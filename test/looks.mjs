// The Midnight Library look: text stays readable and the kinds of day stay as easy to tell apart as in Clean. Node only.
import assert from 'node:assert/strict'; import fs from 'node:fs';
let fails = 0; const t = (name, fn) => { try { fn(); console.log('  ✓ ' + name); } catch (e) { fails++; console.log('  ✗ ' + name + ': ' + e.message); } };
const css = fs.readFileSync(new URL('../docs/css/app.css', import.meta.url), 'utf8');
const block = (re) => Object.fromEntries([...(re.exec(css)?.[1] || '').matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const base = block(/^:root \{([\s\S]*?)\n\}/m), lib = { ...base, ...block(/:root\[data-ui="library"\] \{([\s\S]*?)\n\}/) };
const rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), lin = (c) => (c /= 255) <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
const lum = (c) => c.map(lin).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0), ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const mix = (a, b, p) => rgb(a).map((v, i) => v * p + rgb(b)[i] * (1 - p));
const lab = (c) => { const [r, g, b] = c.map(lin), l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; };
const far = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i])) * 100;
t('text, muted and small text reach 4.5:1 on every surface', () => { for (const fg of ['--text', '--muted', '--dim', '--orange2', '--day', '--night', '--eve', '--red', '--green']) for (const bg of ['--bg', '--bg2', '--card', '--card2']) { const r = ratio(rgb(lib[fg]), rgb(lib[bg])); assert.ok(r >= 4.5, `${fg} on ${bg}: ${r.toFixed(2)}`); } });
const tiles = { day: mix(lib['--day'], lib['--card'], .15), evening: mix(lib['--eve'], lib['--card'], .20), night: rgb('#2b2f7d'), leave: mix(lib['--red'], lib['--card'], .13), off: rgb(lib['--card2']) };
t('day numbers read on every kind of tile', () => { for (const [k, bg] of Object.entries(tiles)) { const r = ratio(rgb(k === 'night' ? '#dfe3ff' : lib['--muted']), bg); assert.ok(r >= 4.5, `${k}: ${r.toFixed(2)}`); } });
t('day, evening, night, leave and off are told apart by the tile itself (in Clean the tiles are all one colour)', () => { const k = Object.keys(tiles); for (const a of k) for (const b of k) if (a < b) assert.ok(far(tiles[a], tiles[b]) >= 4, `${a} / ${b}: ${far(tiles[a], tiles[b]).toFixed(1)}`); });
t('the two villages and a day off look different', () => { const upv = mix('#bd90ff', lib['--card'], .25), lpv = mix('#ff4a5f', lib['--card'], .25), off = tiles.off; for (const [n, a, b] of [['UPV/LPV', upv, lpv], ['UPV/off', upv, off], ['LPV/off', lpv, off]]) { const clean = { 'UPV/LPV': far(mix('#b07cff', base['--card'], .2), mix('#ff4a5f', base['--card'], .2)), 'UPV/off': far(mix('#b07cff', base['--card'], .2), rgb(base['--card2'])), 'LPV/off': far(mix('#ff4a5f', base['--card'], .2), rgb(base['--card2'])) }[n]; console.log(`      ${n} ${far(a, b).toFixed(1)} (Clean ${clean.toFixed(1)})`); assert.ok(far(a, b) >= clean * .95, n); } });
t('the default look is still Silver', () => assert.match(fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8'), /u = \{ \.\.\.u, ui: 'paper', opus: 1 \}/));
console.log(fails ? `${fails} FAILED` : 'looks: all passed'); process.exit(fails ? 1 : 0);
