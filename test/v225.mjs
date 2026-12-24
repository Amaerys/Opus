// 2.25 and 2.26: the roster keeps the schedule and the cell size you picked, and your own work notes (kept as data, never in the code).
// Made-up people and made-up notes only. Run: node test/v225.mjs
import { chromium, serve, sleep, checker } from './helpers.mjs';
const { seedBig } = await import('./seed-big.mjs');
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();

async function open({ ui = 'library', width = 360, time = '2026-12-23T18:30:00+03:00', change = null } = {}) {
  const { state, ui: u } = seedBig({ ui: { ui } }); if (change) change(state);
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => { if (!/sandboxed|about:srcdoc/.test(e.message)) errors.push(e.message); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.clock.install({ time: new Date(time) });
  await p.addInitScript(([s, x]) => { if (!localStorage.getItem('mandarin.state.v1')) { localStorage.setItem('mandarin.state.v1', JSON.stringify(s)); localStorage.setItem('mandarin.ui', JSON.stringify(x)); } }, [state, u]);
  await p.goto(url); await sleep(700);
  return { p, ctx, errors };
}
const go = async (p, v, sub) => {
  await p.evaluate((x) => (document.querySelector(`nav.tabs button[data-view=${x}]`) || document.querySelector('#btnMore')).click(), v); await sleep(250);
  if (sub) { await p.evaluate((s) => [...document.querySelectorAll('section.view.active .seg button, section.view.active .tabs2 button')].find(x => x.textContent.trim() === s)?.click(), sub); await sleep(250); }
};

console.log('The roster stays the way you left it');
{ const { p, ctx, errors } = await open();
  await go(p, 'team', 'Roster grid');
  const view = () => p.evaluate(() => ({ unit: [...document.querySelectorAll('#view-team .chip.active, #view-team .rg-units .active, #view-team button[aria-pressed="true"]')].map(b => b.textContent.trim()).join(' | '), names: document.querySelectorAll('#view-team .rg-who').length, big: !!document.querySelector('#view-team .rg.zoom, #view-team .rg-scroll.zoom, #view-team .zoom') }));
  const first = await view();
  await p.evaluate(() => [...document.querySelectorAll('#view-team button')].find(b => /^FSED specialists/.test(b.textContent.trim())).click()); await sleep(250);
  await p.evaluate(() => [...document.querySelectorAll('#view-team button')].find(b => /Big cells/.test(b.textContent)).click()); await sleep(250);
  const picked = await view(); await p.reload(); await sleep(800); await go(p, 'team', 'Roster grid'); const after = await view();
  check(first.names === 30 && picked.names === 11 && picked.big, `picking the specialists' schedule and Big cells: ${first.names} names, then ${picked.names}, big ${picked.big}`);
  check(after.names === 11 && after.big, `both are still picked after the app restarts: ${after.names} names, big ${after.big}`);
  check(!errors.length, `no page errors${errors.length ? ': ' + errors[0] : ''}`); await ctx.close(); }

// ───────── the top button (2.26): Sign in when you are signed out, the round arrow when you are signed in, nothing for someone without Google
console.log('The button at the top signs in, or syncs, and leaves people without Google alone');
const GOOGLE = /accounts\.google\.com|googleapis\.com|citrusgrove\.dev|gstatic\.com\/(?!s\/)/;
async function openG({ token = null, family = true } = {}) {
  const { state, ui: u } = seedBig({ ui: { ui: 'library' } }); state.settings.family = family; if (!family) { state.kit = {}; state.field = {}; state.fieldTeam = {}; }
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' });
  const p = await ctx.newPage(), errors = [], asked = []; p.on('pageerror', e => { if (!/sandboxed|about:srcdoc/.test(e.message)) errors.push(e.message); });
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.route(/accounts\.google\.com|www\.googleapis\.com|oauth2\.googleapis\.com|citrusgrove\.dev/, r => { asked.push(r.request().url()); return /accounts\.google\.com/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google</title>' }) : r.fulfill({ status: 200, contentType: 'application/json', body: '{"files":[],"items":[],"changes":[],"status":"none"}' }); });
  await p.clock.install({ time: new Date('2026-12-23T18:30:00+03:00') });
  await p.addInitScript(([s, x, t]) => { if (parent === window && !sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('mandarin.state.v1', JSON.stringify(s)); localStorage.setItem('mandarin.ui', JSON.stringify(x)); if (t) localStorage.setItem('mandarin.google', JSON.stringify(t)); } }, [state, u, token]);
  await p.goto(url); await sleep(1500);
  const top = () => p.evaluate(() => { const a = document.querySelector('#btnReconnect'), b = document.querySelector('#btnRefresh'), vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0, r = a?.getBoundingClientRect(); return { pill: vis(a), arrow: vis(b), word: a?.textContent.trim() || '', w: Math.round(r?.width || 0), h: Math.round(r?.height || 0), wide: document.documentElement.scrollWidth > innerWidth, head: [...document.querySelectorAll('header button, .topbar button')].filter(vis).every(e => e.getBoundingClientRect().right <= innerWidth + 0.5) }; });
  return { p, ctx, errors, asked, top };
}
{ // someone who never used Google (a colleague with the app on one phone)
  const t = await openG({ family: false }), a = await t.top();
  for (const v of ['calendar', 'team', 'month', 'today']) await go(t.p, v); await go(t.p, 'more'); await sleep(400);
  check(!a.pill && !a.arrow, 'someone who never used Google sees neither Sign in nor the round arrow at the top');
  check(!t.asked.length, `and nothing is asked of Google or of the sign-in service${t.asked.length ? ': ' + t.asked[0].slice(0, 80) : ''}`);
  check(!(await t.p.evaluate(() => /Sign in to Google|Tap Sign in/.test(document.querySelector('section.view.active')?.innerText.split('Backup')[0] || ''))), 'no screen tells them to sign in');
  check(!t.errors.length, `no page errors${t.errors.length ? ': ' + t.errors[0] : ''}`); await t.ctx.close(); }
{ // the owner, signed out after having been signed in: the hour ran out and nothing could renew it
  const t = await openG({ token: { access_token: 'old', exp: 1, email: 'someone@example.com' } }), a = await t.top();
  check(a.pill && !a.arrow && a.word === 'Sign in', `signed out, the top shows "${a.word}" where the round arrow was`);
  check(a.w >= 44 && a.h >= 44 && !a.wide && a.head, `it is ${a.w}×${a.h} px and the top row still fits 360 px`);
  const before = t.asked.filter(u => /accounts\.google\.com/.test(u)).length;
  await t.p.evaluate(() => document.querySelector('#btnReconnect').click()); await sleep(1200);
  const went = t.asked.filter(u => /accounts\.google\.com\/o\/oauth2/.test(u)).slice(before).pop() || '', q = went ? new URL(went).searchParams : null;
  check(q && q.get('prompt') !== 'none' && q.get('login_hint') === 'someone@example.com' && /^http:\/\/localhost/.test(q.get('redirect_uri') || ''), `one tap on it goes to Google's own screen, for the same account (prompt: ${q?.get('prompt') || 'not set'})`);
  check(!t.errors.length, `no page errors${t.errors.length ? ': ' + t.errors[0] : ''}`); await t.ctx.close(); }
{ // signed in
  const t = await openG({ token: { access_token: 'good', exp: Date.parse('2026-12-23T19:20:00+03:00'), email: 'someone@example.com' } }), a = await t.top();
  check(a.arrow && !a.pill, 'signed in, the round arrow is there and Sign in is not');
  check(!t.asked.some(u => /accounts\.google\.com/.test(u)), 'and Google\'s sign-in is not asked for anything while the key is good');
  check(!t.errors.length, `no page errors${t.errors.length ? ': ' + t.errors[0] : ''}`); await t.ctx.close(); }

// ───────── work notes (2.27): the owner's own facts about work, each one editable, removable and able to run out
console.log('Work notes');
globalThis.location ||= { href: 'https://opus.test/' };
const W = await import('../docs/js/worknotes.js'), ST = await import('../docs/js/store.js'), BK = await import('../docs/js/backup-check.js');
const FILE = { format: 'opus-work-notes', id: 'made-up-notes', title: 'Notes', notes: [
  { id: 'leave-1', topic: 'Leave', text: 'Made-up rule: ask for leave four weeks ahead.', from: 'Dr Sample Lead', said: '2026-12-01' },
  { id: 'bus-1', topic: 'Transport', text: 'Made-up fact: the staff bus leaves at 07:10 this month.', from: 'A made-up group chat', said: '2026-12-05', until: '2026-12-20' },
  { id: 'ask-1', topic: 'Who to ask', text: 'Made-up fact: swaps go to the rota lead.', said: '2026-12-10', until: '2027-01-31' },
  { id: 'bad', topic: 'Leave', text: '   ' }, { topic: 'No id', text: 'ignored' }] };
{ const now = new Date('2026-12-23T18:30:00+03:00'), pack = W.readFile(JSON.stringify(FILE)), a = W.apply({ workNotes: {}, deleted: {} }, pack, 5);
  check(!pack.error && Object.keys(pack.notes).length === 3 && a.added === 3 && W.count(a.state) === 3, 'a file of notes: the three real notes come in, an empty one and one without an id do not');
  check(W.readFile('{"format":"opus-shift-kit"}').error && W.readFile('not json').error && W.readFile({ format: W.FORMAT, id: 'x', notes: [] }).error, 'a kit file, plain text or an empty file is refused with a sentence');
  check(W.due(a.state, now).map(n => n.id).join() === 'bus-1' && W.soon(a.state, new Date('2027-01-27T10:00:00+03:00')).map(n => n.id).join() === 'ask-1', 'a note whose "until" day has passed is asked about; one that ends within a week is a heads-up');
  const kept = W.keep(a.state, 'bus-1', '', now); check(!W.due(kept, now).length && kept.workNotes['bus-1'].until === '' && kept.workNotes['bus-1'].checked === '2026-12-23', '"It still holds" stops the question and can drop the date');
  const mine = W.put(a.state, 'leave-1', { ...a.state.workNotes['leave-1'], text: 'My own wording.' }, 9), gone = W.remove(mine, 'ask-1', 10), again = W.apply(gone, pack, 11);
  check(again.state.workNotes['leave-1'].text === 'My own wording.' && !again.state.workNotes['ask-1'] && again.kept === 2 && again.added === 0, 'the same file again: a note you reworded keeps your words, and one you removed stays removed');
  const raw2 = JSON.stringify({ ...FILE, id: 'made-up-notes-2', notes: [{ ...FILE.notes[1], text: 'Made-up fact: the staff bus leaves at 07:25 now.', until: '2027-02-01' }] }), v2 = W.readFile(raw2), up = W.apply(a.state, v2, 12);
  check(up.updated === 1 && /07:25/.test(up.state.workNotes['bus-1'].text) && !W.due(up.state, now).length && W.pending(up.state, raw2) === null && W.pending(a.state, raw2), 'a newer file changes a note you left as it came, and is offered only while it has something new');
  check(W.search(a.state, 'bus 07').length === 1 && W.search(a.state, 'rota lead')[0].id === 'ask-1' && !W.search(a.state, 'zzz').length, 'the search finds a note by its words');
  check('workNotes' in ST.RECORD_MAPS && JSON.stringify(BK.checkBackup(JSON.parse(JSON.stringify({ ...a.state, app: 'mandarin', rotas: {} }))).state.workNotes) === JSON.stringify(a.state.workNotes), 'notes merge between devices record by record and survive a backup');
  // 2.37: people to call in a note
  const PF = { format: W.FORMAT, id: 'made-up-people', notes: [{ id: 'who-1', topic: 'Who to ask', text: 'Made-up desk', people: [{ name: 'Dr Sample One', role: 'desk lead', phone: '+966 50 000 0001' }, { name: 'Sample Two', role: 'nights, weekends', phone: 'ask' }, { role: 'nobody' }] }] };
  const pp = W.apply({ workNotes: {}, deleted: {} }, W.readFile(PF), 5).state, ln = W.peopleLines(pp.workNotes['who-1'].people);
  check(pp.workNotes['who-1'].people.length === 2 && pp.workNotes['who-1'].people[1].phone === '' && ln === 'Dr Sample One, desk lead, 050 000 0001\nSample Two, nights, weekends', 'a note carries people to call; one without a real number stays, without a call button');
  check(JSON.stringify(W.readPeople(ln).map(x => [x.name, x.role])) === '[["Dr Sample One","desk lead"],["Sample Two","nights, weekends"]]' && W.readPeople(ln)[0].phone === '050 000 0001' && !W.readPeople(' \n').length, 'the lines you edit read back as the same people');
  check(W.pending(pp, { ...PF, id: 'b' }) === null && W.pending(pp, { ...PF, id: 'b', notes: [{ ...PF.notes[0], people: [{ name: 'Dr Sample One', role: 'desk lead', phone: '0500000009' }] }] }) && W.search(pp, 'sample two').length === 1, 'a changed number is offered as news, and a name finds its note');
  check(JSON.stringify(BK.checkBackup(JSON.parse(JSON.stringify({ ...pp, app: 'mandarin', rotas: {} }))).state.workNotes) === JSON.stringify(pp.workNotes), 'the people survive a backup');
  const src = (await import('node:fs')).readFileSync(new URL('../docs/js/worknotes.js', import.meta.url), 'utf8') + (await import('node:fs')).readFileSync(new URL('../docs/js/worknotes-ui.js', import.meta.url), 'utf8');
  check(!/hospital|clinic rule|swipe machine|07:\d\d/i.test(src), 'no workplace fact is written in the code: every note is data');
}
{ const { p, ctx, errors } = await open({ change: (s) => { Object.assign(s, W.apply(s, W.readFile(JSON.stringify(FILE)), 5).state); } });
  const today = await p.evaluate(() => document.querySelector('#view-today').innerText);
  check(/Does this note still hold\?/.test(today) && /Transport: Made-up fact: the staff bus/.test(today), 'Today asks about the note whose date has passed');
  await go(p, 'month', 'Overview');
  const card = await p.evaluate(() => { const c = document.querySelector('#view-month .wn-card'); return c ? { text: c.innerText.replace(/\s+/g, ' '), w: document.documentElement.scrollWidth <= innerWidth && c.getBoundingClientRect().right <= innerWidth } : null; });
  check(card && /Work notes/.test(card.text) && /Leave 1/.test(card.text) && /Transport 1/.test(card.text) && /1 to look at again/.test(card.text) && card.w, `Month has the card: "${card?.text.slice(0, 80)}"`);
  await p.evaluate(() => document.querySelector('#view-month .wn-card .btn').click()); await sleep(350);
  const list = await p.evaluate(() => { const s = document.querySelector('.sheet'); return { notes: [...s.querySelectorAll('.wn-note')].map(n => n.innerText.replace(/\s+/g, ' ')), heads: [...s.querySelectorAll('.wn-topic')].map(h => h.textContent), wide: s.scrollWidth > s.clientWidth + 1, small: [...s.querySelectorAll('button')].filter(b => b.getClientRects().length && b.getBoundingClientRect().height < 36).length }; });
  check(list.notes.length === 3 && list.heads.join() === 'Leave,Who to ask,Transport' && /Dr Sample Lead, Tue 01\/12/.test(list.notes[0]) && /until Sun 31\/01\/2027/.test(list.notes[1]) && /still true\?/.test(list.notes[2]) && !list.wide && !list.small, `the list shows each note with who said it and when, by topic: ${list.heads.join(', ')}`);
  // change one
  await p.evaluate(() => [...document.querySelectorAll('.sheet .wn-note')][0].click()); await sleep(350);
  const box = await p.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(), t = s.querySelector('textarea'); return { title: s.querySelector('h2').textContent, text: t.value, topic: s.querySelector('input[list]').value, dates: [...s.querySelectorAll('input[type=date]')].map(i => i.value) }; });
  check(box.title === 'Edit note' && /four weeks ahead/.test(box.text) && box.topic === 'Leave' && box.dates[0] === '2026-12-01', 'a note opens for editing with its text, topic and dates filled in');
  await p.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(), t = s.querySelector('textarea'); t.value = 'Made-up rule: ask six weeks ahead.'; t.dispatchEvent(new Event('input', { bubbles: true })); const u = s.querySelectorAll('input[type=date]')[1]; u.value = '2027-06-30'; u.dispatchEvent(new Event('input', { bubbles: true })); [...s.querySelectorAll('button')].find(b => b.textContent.trim() === 'Save').click(); }); await sleep(400);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('mandarin.state.v1')).workNotes['leave-1']);
  check(/six weeks/.test(saved.text) && saved.until === '2027-06-30' && saved.mine === true && saved.from === 'Dr Sample Lead', 'saving keeps the change, who said it, and marks the note as yours');
  // the question about the one that ran out
  await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(b => b.remove())); await sleep(450); await go(p, 'today');
  await p.evaluate(() => [...document.querySelectorAll('#view-today .ny-row')].find(r => /still hold/.test(r.innerText)).querySelector('button:last-of-type').click()); await sleep(350);
  const ask = await p.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(); return { title: s.querySelector('h2').textContent, text: s.innerText, btns: [...s.querySelectorAll('.sh-foot button')].map(b => b.textContent.trim()) }; });
  check(ask.title === 'Does this still hold?' && /staff bus leaves at 07:10/.test(ask.text) && ask.btns.join() === 'It still holds,Change it,Remove', `the question shows the note and three answers: ${ask.btns.join(', ')}`);
  await p.evaluate(() => [...[...document.querySelectorAll('.sheet')].pop().querySelectorAll('button')].find(b => b.textContent.trim() === 'Remove').click()); await sleep(400);
  const after = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mandarin.state.v1')); return { has: !!s.workNotes['bus-1'], tomb: !!s.deleted['wnote:bus-1'], today: document.querySelector('#view-today').innerText, undo: !!document.querySelector('.toast button, .toast .btn') }; });
  check(!after.has && after.tomb && !/still hold/.test(after.today) && after.undo, 'Remove takes the note away for good (with Undo for a moment) and Today stops asking');
  // the search on top
  await p.evaluate(() => document.querySelector('#btnSearch').click()); await sleep(300);
  const hit = await p.evaluate(async () => { const inp = document.querySelector('.search input, input[type=search]'); inp.value = 'rota lead'; inp.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); return [...document.querySelectorAll('.search .item, .search button, .search [role=option]')].map(x => x.textContent.trim()).filter(t => /work note/.test(t)).join(' | '); });
  check(/swaps go to the rota lead/.test(hit) && /Who to ask/.test(hit), `the search on top finds a note by its words: "${hit.slice(0, 70)}"`);
  check(!errors.length, `no page errors${errors.length ? ': ' + errors[0] : ''}`); await ctx.close(); }
{ // somebody else with the app: no card, no word of it
  const { p, ctx } = await open({ change: (s) => { s.settings.family = false; s.kit = {}; s.field = {}; s.fieldTeam = {}; } }); await go(p, 'month', 'Overview');
  const t = await p.evaluate(() => ({ card: !!document.querySelector('.wn-card'), text: document.querySelector('#view-month').innerText + document.querySelector('#view-today').innerText }));
  check(!t.card && !/Work notes|still hold/.test(t.text), 'someone who keeps no notes and is not the owner sees no Work notes card and no question'); await ctx.close(); }

await browser.close(); server.close();
console.log(bad() ? `\n${bad()} check(s) failed` : '\nAll 2.25 checks pass');
process.exit(bad() ? 1 : 0);
