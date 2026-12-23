// A file shared to Opus must not get lost when the start had to try again (a new release coming in, or the start guard): by then
// the address no longer says "shared". Files shared in the last ten minutes are taken anyway; older ones are left for a real share.
// Run: node test/shared.mjs
import { chromium, serve, sleep, checker, page } from './helpers.mjs';
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
const put = (p, ageMin, name) => p.evaluate(async ([age, n]) => { const c = await caches.open('mandarin-share'); await c.put(new Request(`./shared/${Date.now() - age * 60000}-0/${encodeURIComponent(n)}`), new Response(new Blob(['not a rota'], { type: 'text/plain' }), { headers: { 'Content-Type': 'text/plain' } })); }, [ageMin, name]);
const left = (p) => p.evaluate(async () => (await (await caches.open('mandarin-share')).keys()).length);
const toasts = (p) => p.evaluate(() => document.querySelector('#toasts')?.innerText || '');
{
  const { p, errors } = await page(browser, { width: 390 });
  await p.goto(url); await p.waitForSelector('#view-today.active');
  await put(p, 1, 'notes.txt'); await p.goto(url); await p.waitForSelector('#view-today.active'); await sleep(900);   // the address says nothing about a share
  check(await left(p) === 0 && /Only Excel \(\.xlsx\), PDF or picture/.test(await toasts(p)), 'a file shared a minute ago is taken although the address was already cleaned');
  await put(p, 30, 'old.txt'); await p.goto(url); await p.waitForSelector('#view-today.active'); await sleep(900);
  check(await left(p) === 1 && !/Only Excel/.test(await toasts(p)), 'a file from half an hour ago is not read at a plain start');
  await p.goto(`${url}?shared=1`); await p.waitForSelector('#view-today.active'); await sleep(900);
  check(await left(p) === 0 && /Only Excel/.test(await toasts(p)) && !/shared=1/.test(p.url()), 'with the share in the address it is taken, and the address is cleaned');
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`);
}
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} shared check(s) FAILED`); process.exit(1); }
console.log('All shared-file checks pass');
