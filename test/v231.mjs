// 2.31: a file for each licence or paper, kept on the device; papers stay out of the CV and are named by kind in what other apps read.
// Made-up people and a made-up file only. Run: node test/v231.mjs
import assert from 'node:assert/strict';
import { chromium, serve, sleep, checker } from './helpers.mjs';
const { seedBig } = await import('./seed-big.mjs');
const mem = new Map(); globalThis.location ||= { href: 'https://x/' };
globalThis.localStorage ||= { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const K = await import('../docs/js/creds.js'), CV = await import('../docs/js/cv.js'), HUB = await import('../docs/js/hub.js');
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();

console.log('Papers beside the licences');
{ const now = new Date(2026, 11, 23, 10); let s = { me: { name: 'Dr Test Me', id: '1' }, rotas: {}, settings: {}, creds: {}, deleted: {} };
  s = K.saveCred(s, { id: 'p1', kind: 'passport', name: 'Passport 123456789', number: 'X1234567', expires: '2027-01-15' }); s = K.saveCred(s, { id: 'p2', kind: 'paper', name: 'Bank letter 99887766', expires: '2027-01-20' }); s = K.saveCred(s, { id: 'l1', kind: 'bls', name: 'BLS', expires: '2027-01-10' });
  const html = CV.cvHtml(s, now); check(/BLS/.test(html) && !/Passport|Bank letter|X1234567|99887766/.test(html), 'a passport or another paper never goes into the CV; a licence still does');
  const st = JSON.stringify(HUB.buildStatus(s, now)); check(/Passport expires/.test(st) && /Document expires/.test(st) && !/123456789|X1234567|99887766|Bank letter/.test(st), 'what other apps read names a paper by its kind, never by the name or number you typed');
  check(K.dueSoon(s, now, 30).map(c => c.id).join() === 'l1,p1,p2', 'its expiry is warned about like a licence’s');
  check(K.docOk({ type: 'image/jpeg', size: 5000 }) && K.docOk({ type: 'application/pdf', size: 5000 }) && !K.docOk({ type: 'application/zip', size: 5000 }) && !K.docOk({ type: 'image/png', size: K.DOC_MAX + 1 }) && !K.docOk({ type: 'image/png', size: 0 }), 'only a photo or a PDF up to 20 MB is taken'); }

console.log('The file of a licence, at phone size');
{ const { state, ui: u } = seedBig({ ui: { ui: 'library' } });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => { if (!/sandboxed|about:srcdoc/.test(e.message)) errors.push(e.message); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' })); await p.clock.install({ time: new Date('2026-12-23T18:30:00+03:00') });
  await p.addInitScript(([s, x]) => { if (!localStorage.getItem('mandarin.state.v1')) { localStorage.setItem('mandarin.state.v1', JSON.stringify(s)); localStorage.setItem('mandarin.ui', JSON.stringify(x)); }
    window.__shared = []; navigator.canShare = (d) => !!d?.files?.length; navigator.share = async (d) => { window.__shared.push({ title: d.title || '', files: (d.files || []).map(f => ({ name: f.name, type: f.type, size: f.size })) }); }; }, [state, u]);
  await p.goto(url); await sleep(700);
  const creds = async () => { await p.evaluate(() => (document.querySelector('nav.tabs button[data-view=career]') || document.querySelector('#btnMore')).click()); await sleep(300); await p.evaluate(() => [...document.querySelectorAll('#view-career .seg button')].find(b => b.textContent.trim() === 'Licences').click()); await sleep(400); };
  await creds();
  check(await p.locator('#view-career .cred-share').count() === 0 && !/file on this phone/.test(await p.locator('#view-career').innerText()), 'before a file is attached the list is as it was');
  await p.click('#view-career .item.cred:has-text("BLS")'); await p.waitForSelector('.sheet .cred-doc'); await sleep(300);
  check(/It stays on this phone only: not in your backup, not in your Drive/.test(await p.locator('.sheet .cred-doc').innerText()), 'the sheet says where the file stays');
  await p.setInputFiles('.sheet .cred-doc input[type=file]', { name: 'archive.zip', mimeType: 'application/zip', buffer: Buffer.from('PK made up') }); await sleep(400);
  check(/Only a photo or a PDF fits here/.test(await p.evaluate(() => document.querySelector('#toasts')?.innerText || '')), 'another kind of file is refused in plain words');
  const pdf = Buffer.from('%PDF-1.4 a made-up card, nothing real ' + 'x'.repeat(3000));
  await p.setInputFiles('.sheet .cred-doc input[type=file]', { name: 'bls-card.pdf', mimeType: 'application/pdf', buffer: pdf }); await sleep(700);
  const block = await p.locator('.sheet .cred-doc').innerText(); check(/bls-card\.pdf · 3 KB/.test(block) && /Share/.test(block) && /Open/.test(block) && /Replace/.test(block) && /Remove file/.test(block), `attached: ${block.split('\n').slice(1, 2).join(' ')}`);
  const fit = await p.evaluate(() => { const sh = document.querySelector('.sheet'), b = [...sh.querySelectorAll('.cred-doc button')].map(x => x.getBoundingClientRect()); return document.documentElement.scrollWidth <= innerWidth && b.every(r => r.right <= innerWidth + 1 && r.height >= 36); }); check(fit, 'its buttons fit 360 px');
  await p.click('.sheet .cred-doc button:has-text("Share")'); await sleep(300);
  let sh = await p.evaluate(() => window.__shared); check(sh.length === 1 && sh[0].files[0].name === 'bls-card.pdf' && sh[0].files[0].type === 'application/pdf' && sh[0].files[0].size === pdf.length, 'Share hands the phone that very file');
  check(!JSON.stringify(await p.evaluate(() => localStorage.getItem('mandarin.state.v1'))).includes('made-up card'), 'the file is not in the app’s saved data');
  await p.keyboard.press('Escape'); await sleep(500); await creds();
  check(/file on this phone/.test(await p.locator('#view-career .cred-row').innerText()) && await p.locator('#view-career .cred-share').count() === 1, 'the list marks it and offers its file in one tap');
  const r = await p.locator('#view-career .cred-share').boundingBox(); check(r.width >= 44 && r.height >= 44 && r.x + r.width <= 360, `the share button is ${Math.round(r.width)}×${Math.round(r.height)} px and inside the screen`);
  await p.click('#view-career .cred-share'); await sleep(300); sh = await p.evaluate(() => window.__shared); check(sh.length === 2 && sh[1].files[0].name === 'bls-card.pdf', 'one tap from the list shares it');
  await p.reload(); await sleep(900); await creds(); check(await p.locator('#view-career .cred-share').count() === 1, 'it is still there after the app restarts');
  await p.click('#view-career .item.cred:has-text("BLS")'); await p.waitForSelector('.sheet .cred-doc'); await sleep(300); await p.click('.sheet .cred-doc button:has-text("Remove file")'); await sleep(500);
  check(/Attach a photo or PDF/.test(await p.locator('.sheet .cred-doc').innerText()) && /File removed from this phone/.test(await p.evaluate(() => document.querySelector('#toasts')?.innerText || '')), 'Remove file takes it off the phone, with Undo');
  await p.click('#toasts button:has-text("Undo")'); await sleep(600); check(/bls-card\.pdf/.test(await p.locator('.sheet .cred-doc').innerText()), 'Undo brings it back');
  await p.keyboard.press('Escape'); await sleep(400);
  await p.evaluate(() => [...document.querySelectorAll('#view-career button')].find(b => /Add$/.test(b.textContent.trim()) && b.closest('.card')?.textContent.includes('Licences')).click()); await p.waitForSelector('.sheet select'); await sleep(200);
  const kinds = await p.evaluate(() => [...document.querySelector('.sheet select').options].map(o => o.textContent)); check(['Passport', 'Contract', 'Other document'].every(k => kinds.includes(k)) && /Save it first/.test(await p.locator('.sheet').innerText()), `papers can be added: ${kinds.slice(-4).join(', ')}`);
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`); await ctx.close(); }
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} 2.31 check(s) FAILED`); process.exit(1); }
console.log('All 2.31 checks pass');
