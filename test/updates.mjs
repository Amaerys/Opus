// A release takes over only when every file of it is here and is the right one (docs/sw.js, 2.27). In the minute after a deploy the
// host can answer with old files beside new ones: the worker must wait for the right ones, or keep the release it has. Your data and
// the photo reader's numbers stay through every update. A copy of docs/ in a temp folder plays three releases. Run: node test/updates.mjs
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { sleep, checker, here } from './helpers.mjs';
const { check, bad } = checker(), repo = path.resolve(here, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opus-rel-'));
fs.cpSync(path.join(repo, 'docs'), path.join(tmp, 'docs'), { recursive: true }); fs.copyFileSync(path.join(repo, 'scripts-bump.sh'), path.join(tmp, 'scripts-bump.sh'));
const docs = path.join(tmp, 'docs'), css = path.join(docs, 'css/app.css'), bump = () => /mandarin-([0-9a-f]{10})/.exec(execFileSync('sh', [path.join(tmp, 'scripts-bump.sh')]).toString())[1];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.bin': 'application/octet-stream' };
// the host: `stale` holds files it still answers the old way ({ path: { body, left } }, left = how many more times), `hits` counts requests
const stale = {}, hits = {};
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]); let p = path.join(docs, rel); if (p.endsWith('/')) p += 'index.html'; hits[rel] = (hits[rel] || 0) + 1;
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  const old = stale[rel]; res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  if (old && old.left > 0) { old.left--; return res.end(old.body); }
  fs.createReadStream(p).pipe(res);
}).listen(0);
await new Promise(r => server.on('listening', r)); const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' }), p = await ctx.newPage(), errors = [];
p.on('pageerror', e => errors.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' }));
const caches = () => p.evaluate(async () => (await caches.keys()).filter(k => /^mandarin-[0-9a-f]{10}$/.test(k)));
const cached = (file) => p.evaluate(async (f) => { const r = await caches.match(f); return r ? (await r.text()).slice(-40) : null; }, file);
const waitFor = async (fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(400); } return false; };
const up = () => p.waitForSelector('.view.active', { timeout: 10000 }).then(() => true, () => false);

// release A, and something of yours on the device
const A = bump(); await p.goto(url); await up();
await p.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 60 && !navigator.serviceWorker.controller; i++) await new Promise(r => setTimeout(r, 100)); const s = JSON.parse(localStorage.getItem('mandarin.state.v1') || '{}'); s.shiftLog = { '2026-12-19': { rating: 4, note: 'kept through updates', at: 1 } }; localStorage.setItem('mandarin.state.v1', JSON.stringify(s)); });
check((await caches()).join() === `mandarin-${A}` && !!(await cached('./vendor/reader/reader.bin')), `release A is on the device, with the photo reader's file`);
const readerHits = hits['/vendor/reader/reader.bin'] || 0;

// release B comes out, and for a while the host still answers app.css the old way
const oldCss = fs.readFileSync(css); fs.appendFileSync(css, '\n/* release B */\n'); const B = bump(); stale['/css/app.css'] = { body: oldCss, left: 3 };
await p.reload(); await up();
check(await waitFor(async () => (await caches()).join() === `mandarin-${B}`), 'release B takes over, after waiting for the right file');
check(stale['/css/app.css'].left === 0 && /release B/.test(await cached('./css/app.css') || ''), 'the old answer was refused three times; the copy on the device is the new one');
check((hits['/vendor/reader/reader.bin'] || 0) === readerHits && !!(await cached('./vendor/reader/reader.bin')), 'the photo reader\'s file came over from the release before, without being fetched again');
await p.reload(); check(await up() && await p.evaluate(() => JSON.parse(localStorage.getItem('mandarin.state.v1')).shiftLog?.['2026-12-19']?.note === 'kept through updates'), 'the app opens on release B and what you saved is still there');

// release C never arrives whole: one file stays the old one for as long as the worker asks
const cssB = fs.readFileSync(css); fs.appendFileSync(css, '\n/* release C */\n'); const C = bump(); stale['/css/app.css'] = { body: cssB, left: 1e6 };
const before = stale['/css/app.css'].left; await p.reload(); await up();
check(await waitFor(async () => before - stale['/css/app.css'].left >= 6, 70000), 'release C: the worker asked for the file six times and never got the right one');
await sleep(1500);
check((await caches()).join() === `mandarin-${B}` && C !== B, 'an incomplete release is not taken: the device keeps release B, whole');
await p.reload(); check(await up() && /release B/.test(await cached('./css/app.css') || '') && !/release C/.test(await cached('./css/app.css') || ''), 'the app still opens, every file from release B');
await ctx.setOffline(true); await p.reload().catch(() => {}); check(await up(), 'offline too'); await ctx.setOffline(false);
// the host catches up: the next start takes release C
stale['/css/app.css'].left = 0; await p.reload(); await up();
check(await waitFor(async () => (await caches()).join() === `mandarin-${C}`), 'once the host answers with the right file, the next start takes release C');
await p.reload(); check(await up() && await p.evaluate(() => JSON.parse(localStorage.getItem('mandarin.state.v1')).shiftLog?.['2026-12-19']?.rating === 4), 'and your data is as it was');
check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`);

// the start guard: a page whose app file cannot be read tries once by itself, then says so plainly, and never shows nothing
{ const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), q = await c2.newPage(); let n = 0;
  await q.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' }));
  await q.route(/\/js\/app\.js/, r => { n++; return r.fulfill({ status: 200, contentType: 'text/javascript', body: 'import { nothingLikeThis } from "./util.js";' }); });
  await q.addInitScript(() => localStorage.setItem('mandarin.state.v1', JSON.stringify({ me: { id: '1', name: 'Dr Test Me' } })));
  await q.goto(url); const said = await q.waitForSelector('#bootMsg', { timeout: 15000 }).then(() => true, () => false);
  const t = await q.evaluate(() => ({ text: document.querySelector('#bootMsg')?.innerText || '', data: !!localStorage.getItem('mandarin.state.v1') }));
  check(said && n === 2 && /could not start/.test(t.text) && /Try again/.test(t.text) && t.data, `a broken start tries again once by itself, then says "${t.text.replace(/\s+/g, ' ').slice(0, 60)}" and leaves your data alone`);
  await c2.close(); }
await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true });
if (bad()) { console.log(`${bad()} FAILED`); process.exit(1); } else console.log('all passed');
