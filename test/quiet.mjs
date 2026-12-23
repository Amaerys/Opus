// Google again without a tap (docs/js/quiet.js): a stale key is renewed in a hidden frame at the start; a "no" from Google leaves today's way (a tap). Google is imitated; made-up address only.
import { chromium, serve, page, sleep, checker } from './helpers.mjs';
const { check, bad } = checker(), KEY = 'mandarin.google', { server, url } = await serve(), browser = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] }), time = '2026-12-10T09:30:00+03:00';
async function start(answer) {
  const { p, ctx, errors } = await page(browser, { time }); let asked = 0, last = null, api = 0;
  await p.addInitScript((k) => { if (parent === window && !sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem(k, JSON.stringify({ access_token: 'old', exp: 1, email: 'someone@example.com' })); } }, KEY);
  await p.route(/googleapis\.com/, r => { if (/fonts/.test(r.request().url())) return r.fulfill({ status: 200, body: '' }); if (/Bearer fresh/.test(r.request().headers().authorization || '')) api++; return r.fulfill({ status: 200, contentType: 'application/json', body: '{"files":[],"items":[],"changes":[]}' }); });
  await p.route(/accounts\.google\.com\/o\/oauth2\/v2\/auth/, r => { asked++; const q = last = new URL(r.request().url()).searchParams, back = answer(q); return r.fulfill({ status: 200, contentType: 'text/html', body: back ? `<script>location.replace(${JSON.stringify(q.get('redirect_uri') + '#' + back)})</script>` : '' }); });
  await p.goto(url); await sleep(1500); return { p, ctx, errors, asked: () => asked, last: () => last, api: () => api, key: () => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), KEY) };
}
const yes = (q) => new URLSearchParams({ access_token: 'fresh', expires_in: '3599', state: q.get('state'), scope: q.get('scope') });
console.log('Google says yes');
{ const t = await start(yes), k = await t.key();
  check(t.asked() === 1 && t.last().get('prompt') === 'none' && t.last().get('login_hint') === 'someone@example.com', 'asked once, with no screen, for the same account');
  check(k?.access_token === 'fresh' && k.email === 'someone@example.com', 'the new key is kept, and whose it is'); check(t.api() > 0, 'and used: it syncs by itself');
  check(await t.p.locator('iframe').count() === 0, 'the hidden frame is gone'); check(!/#access_token/.test(t.p.url()), 'nothing in the address');
  check(!(await t.p.getByRole('button', { name: 'Sign in' }).filter({ visible: true }).count()), 'nothing asks for a tap');
  // the clock is moved in small steps near the end: the renewal asks a hidden frame, which needs real time to load, and one jump of
  // 57 minutes could run the frame's own 9-second limit out before its request had left (the check then failed one time in five)
  await t.p.clock.runFor(54 * 60000); for (let i = 0; i < 80 && t.asked() < 2; i++) { await t.p.clock.runFor(3000); await sleep(120); }
  await sleep(300); check(t.asked() === 2, `five minutes before the key ends it fetches the next one (asked ${t.asked()} times)`); check(!t.errors.length, `no page errors ${t.errors.slice(0, 2).join(' | ')}`); await t.ctx.close(); }
console.log('Google says no');
{ const t = await start(q => new URLSearchParams({ error: 'interaction_required', state: q.get('state') })), k = await t.key();
  check(k?.access_token === 'old', 'the old key stays as it was'); check(await t.p.getByRole('button', { name: 'Sign in' }).filter({ visible: true }).count() > 0, 'the app asks for a tap, as before');
  await t.p.clock.runFor(5 * 60000); await sleep(300); check(t.asked() === 1, 'and does not keep asking Google'); check(!t.errors.length, `no page errors ${t.errors.slice(0, 2).join(' | ')}`); await t.ctx.close(); }
console.log('an answer to somebody else’s question');
{ const t = await start(q => new URLSearchParams({ access_token: 'evil', expires_in: '3599', state: 'x', scope: q.get('scope') })); check((await t.key())?.access_token === 'old', 'is refused'); await t.ctx.close(); }
await browser.close(); server.close(); console.log(bad() ? `\n${bad()} FAILED` : '\nall passed'); process.exit(bad() ? 1 : 0);
