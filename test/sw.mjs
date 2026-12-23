// The service worker for real: it installs, takes the page, and the page still loads through it (a reload, an offline reload,
// the installed app's start page and an old /index.html start). 2.2.1 shipped a worker whose fetch handler threw, and every
// page showed ERR_FAILED: the other browser tests block service workers, so nothing caught it. Run: node test/sw.mjs
import { chromium, serve, sleep, checker } from './helpers.mjs';
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' }));
await p.goto(url); await p.waitForSelector('.view.active');
const ok = await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise(res => setTimeout(res, 100)); return !!r.active; });
check(ok, 'the worker installs and activates');
await p.reload(); await p.waitForSelector('.view.active', { timeout: 8000 }).catch(() => {});
check(await p.evaluate(() => !!navigator.serviceWorker.controller && !!document.querySelector('.view.active')), 'a reload is served through the worker and the app draws');
const start = new URL('./', url).href;
await p.goto(start); check(!!(await p.waitForSelector('.view.active', { timeout: 8000 }).catch(() => null)), 'the installed app’s start page (./) opens');
await p.goto(new URL('./index.html', url).href); check(!!(await p.waitForSelector('.view.active', { timeout: 8000 }).catch(() => null)), 'an old home-screen icon (/index.html) still opens');
await ctx.setOffline(true);
await p.reload().catch(() => {}); check(!!(await p.waitForSelector('.view.active', { timeout: 8000 }).catch(() => null)), 'offline, the app still opens from the worker’s cache');
await ctx.setOffline(false);
const swErrors = await p.evaluate(async () => { const r = await fetch('./js/app.js'); return r.ok; });
check(swErrors, 'files are answered through the worker');
await p.evaluate(() => { document.querySelector('#btnMore').click(); }); await sleep(600); await p.evaluate(() => document.querySelectorAll('#view-more details').forEach(d => { d.open = true; })); await sleep(900);
const copy = await p.evaluate(() => { const row = [...document.querySelectorAll('#view-more *')].find(e => e.children.length === 0 && /^Offline copy$/.test(e.textContent.trim())); return row?.parentElement?.innerText.replace(/\s+/g, ' ') || ''; });
check(/this release, whole \(\d+ files\)/.test(copy), `Settings says whether the release is whole on the device: "${copy.slice(0, 60)}"`);
check(!errors.length, `no page errors ${errors.join(' | ')}`);
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} FAILED`); process.exit(1); } else console.log('all passed');
