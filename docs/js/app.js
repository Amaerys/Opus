// Opus — Scheduler & Work. Rotas (GP, specialists, nurses), calendar and day sheet, team and nurses, leave and the labour-law
// check, the after-shift log, and career. Split out of Citrus Maxima (16/11/2026): Opus owns every rota and work record;
// Citrus reads hub/mandarin/status.json and shifts.json. Vanilla ES modules, no build step.
import { siteName, shiftName, codeName, codeNameOn, placeId, placeOf, mark, partOf, hoursOf, siteTile } from './sites.js';
import { zoneOf, zoneFull, zoneIcon, zoneTile } from './zones.js';
import { placeCls, placeIcon, placeKey, placeWords, icon, iconShape, hasIcon } from './places.js';
import { ico, iw, art } from './icons.js';
import { hint, hinted, closeHints } from './hint.js';
import { onHold, onSwipe } from './hold.js';
import { applyFolds } from './fold.js';
import { createBoard } from './windows.js';
import { todayWindows, PHONE, WIDE, LABEL } from './today-windows.js';
import * as store from './store.js';
import { mergeStates } from './store.js';
import * as G from './google.js';
import { createFeedback, openFix, about } from './feedback.js';
import { parseRotaFile, parseRotaPdf, serializeRota, borrowLegend, interpretCode, fileGrids, monthFromText } from './rota-parser.js';
import { dayInfo, myDay, allPeople, isMe, isNurseRota, sharedShifts, monthSummary, shiftWindow, UNIT_LABEL } from './model.js';
import { legendRows, codeOptions, codeText, hoursShort } from './rota-codes.js';
import { dayBusy } from './daymap.js';
import { boardModel, overlapModel } from './board.js';
import * as LU from './labor-ui.js';
import * as RU from './career-ui.js';
import * as CP from './career-plus-ui.js';
import * as XU from './plans-ui.js';
import * as PLN from './plans.js';
import * as DU from './daily-ui.js';
import * as RC from './changes.js';
import * as CHU from './changes-ui.js';
import * as PU from './people-ui.js';
import { initRoster, openNurses } from './roster-ui.js';
import * as N from './nurses.js';
import * as L from './labor.js';
import * as TM from './today-model.js';
import * as CZ from './custom.js';
import * as HUB from './hub.js';
import * as JL from './journal-link.js';
import * as MIG from './migrate.js';
import * as DIR from './directory.js';
import * as IN from './inbox.js';
import * as T from './team.js';
import * as SL from './shiftlog.js';
import * as SW from './swaplog.js';
import * as OB from './outbox.js';
import * as OBU from './outbox-ui.js';
import * as ATU from './attend-ui.js';
import * as FM from './field.js';
import * as FT from './fieldteam.js';
import * as KU from './kit-ui.js';
import * as WN from './worknotes-ui.js';
import * as KF from './kit-files.js';
import * as PHO from './photo-ui.js';
import * as MOOD from './moods.js';
import * as CLOUD from './cloudparts.js';
import * as CRED from './creds.js';
import * as LOOP from './claudeloop.js';
import * as MV from './month-ui.js';
import * as TV from './team-ui.js';
import { shiftsIcs } from './ics.js';
import { checkBackup, describeCounts } from './backup-check.js';
import { startLogoPlay } from './logoplay.js';
import { keepTyping, holdTyping, giveBack } from './typing.js';
import { drawSign } from './syncsign.js';
import { h, toast, keyOf, fromKey, addDays, startOfDay, sameDay, fmtDate, fmtDateShort, fmtTime, fmtMin, fmtDur, relDay, pad2, DAY_SHORT, DAY_NAMES, MONTHS, telLink, firstName, capName, siteShort, atMin, minsOf, uid, saveFile } from './util.js';

export const VERSION = '2.35.0';
/** Uses the owner's other apps (Citrus, the Claude inbox)? Someone using Opus on its own never sees Citrus buttons or wording. */
const family = () => !!(rt.fromCitrus || S().settings.family || (S().migrated && S().migrated.from !== 'skipped'));
const alone = () => !family();
/** One phone, no Google: Opus is complete like this, so nothing asks for a sign-in or shows a sync state. */
const solo = () => alone() && !G.wasSignedIn();
/** The shift kit exists only where there is something in it: a colleague's Opus has no kit screen, card, search hit or link to one. */
const kitOn = () => family() || Object.keys(S().kit || {}).length > 0;
/** Overtime (field medicine) is shown to whoever has some, or asked for it in Settings; a colleague starts without it. */
const overtimeOn = () => family() || !!S().settings.overtime || Object.keys(S().field || {}).length > 0;
/** How a rota gets from WhatsApp into Opus: an iPhone cannot share a file into a web app. */
const rotaHow = () => isIOS() ? 'When it comes on WhatsApp: open the file, tap Share, Save to Files, then import it here.' : 'When it comes on WhatsApp: open the file, tap Share and pick Opus. Or import it here.';
const CITRUS_URL = 'https://citrus.citrusgrove.dev/';   // apps moved to Cloudflare Pages, 09/12/2026 (claude/cloudflare-move.md)
const CLEMENTINE_URL = 'https://sudachi.citrusgrove.dev/';   // the people app (Sudachi, was Clementine)

// ---------------- runtime state (not persisted) ----------------
const rt = {
  view: 'today',
  rotaMonth: null,        // Date (1st of month)
  rotaSel: null,          // selected date in the calendar
  events: {},             // dateKey -> events[] (from Google Calendar)
  eventsLoaded: {},       // monthKey -> true
  calendars: [],
  syncing: false,
  online: navigator.onLine,
  hub: { claude: null, citrusPlan: null },   // other apps' files Opus reads (never writes)
  fromCitrus: false,      // opened from Citrus (?from=citrus): show "← Citrus"
};

const $ = (s, el = document) => el.querySelector(s);
const S = () => store.get();

// ---------------- boot ----------------
// ── updates: a new version downloads in the background, verified whole, and waits; one tap on the banner switches to it
// (never a reload in the middle of something). The app checks for one when it comes back to the screen.
function watchUpdates(reg) {
  const offer = (w) => { if (!w || !navigator.serviceWorker.controller) return; rt.updateReady = w; renderUpdate(); };
  if (reg.waiting) offer(reg.waiting);
  reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (rt.updateTapped && !reloading) { reloading = true; location.reload(); } });
}
function renderUpdate() {
  document.querySelector('.update-bar')?.remove();
  if (!rt.updateReady) return;
  const bar = h('div', { class: 'update-bar', role: 'status' }, h('span', {}, 'A new version of Opus is ready.'),
    h('button', { class: 'btn sm primary', onClick: async (e) => {
      e.currentTarget.disabled = true; rt.updateTapped = true; if (rt.saveDirty && G.isSignedIn()) await saveStateNow().catch(() => {});
      // sw.js takes over as soon as it has installed, so by the time you tap the new version is usually in charge already and no
      // "controllerchange" will ever come: reload now (until 2.5.1 the tap did nothing and the old version stayed on screen).
      // Only a worker that is really still waiting is told to take over, with a reload as the fallback.
      // a version may have come out after this one was downloaded: take the newest now, so one tap is enough
      try { const reg = await navigator.serviceWorker.getRegistration(); await reg?.update(); const nw = reg?.installing; if (nw) await new Promise(ok => { const t = setTimeout(ok, 9000); nw.addEventListener('statechange', () => { if (nw.state !== 'installing') { clearTimeout(t); rt.updateReady = nw; ok(); } }); }); } catch {}
      const w = rt.updateReady; if (w?.state === 'installed') { w.postMessage('SKIP_WAITING'); setTimeout(() => location.reload(), 4000); } else location.reload();
    } }, 'Update'),
    h('button', { class: 'btn sm ghost', 'aria-label': 'Later', onClick: () => bar.remove() }, 'Later'));
  document.body.append(bar);
}
// idle power budget: html.idle pauses every animation after 20 s without input or while hidden (Mephisto 13.10.0)
(function idleBudget() {
  let t = null; const root = document.documentElement;
  const wake = () => { root.classList.remove('idle'); clearTimeout(t); t = setTimeout(() => root.classList.add('idle'), 20000); };
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']) addEventListener(ev, wake, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(t); root.classList.add('idle'); } else wake(); });
  wake();
})();
addEventListener('error', (e) => LOOP.logError(e.error || e.message, `${(e.filename || '').split('/').pop()}:${e.lineno || ''}`, VERSION));
addEventListener('unhandledrejection', (e) => LOOP.logError(e.reason, 'promise', VERSION));
async function boot() {
  await store.init().catch(e => console.warn('device store', e));   // IndexedDB's copy (two slots, other tabs) before the first screen
  G.loadSeen(Object.keys(S().rotas || {}).length > 0 && !store.needsMerge());
  // simple by default for someone new (not using the owner's other apps): Nurses and Career start hidden
  if (!S().settings.custom && !family() && !Object.keys(S().rotas || {}).length) store.update(x => CZ.applyPreset(x, 'simple'), { remote: false });   // which Drive files this device already holds
  applyTheme(); watchSheets();
  rt.rotaMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  for (const b of document.querySelectorAll('nav.tabs button')) b.addEventListener('click', () => go(b.dataset.view));
  $('#btnRefresh').addEventListener('click', topPress); $('#btnReconnect').addEventListener('click', topPress);
  $('#btnMore').addEventListener('click', () => show('more'));
  $('#btnSearch').addEventListener('click', () => openSearch());
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
    // Escape closes only the top layer: the search box sits above any sheet
    if (e.key === 'Escape') { const sr = document.querySelector('.search'); if (sr) { sr.remove(); e.stopImmediatePropagation(); return; } if (!closeTopSheet() && WB.editing()) { WB.stop(); render(); } return; }
    if (typing) return;
    if (e.key === '/' && !document.querySelector('.search')) { openSearch(); e.preventDefault(); return; }
    if (document.querySelector('.sheet-bg, .search')) return;   // tab shortcuts never switch the page behind a sheet
    const tabs = CZ.visibleTabs(S());
    if (/^[1-6]$/.test(e.key) && tabs[+e.key - 1]) { show(tabs[+e.key - 1]); e.preventDefault(); }
    else if (e.key === 'r' && !solo()) topPress();
    else if (e.key === ',') show('more');
    else if (e.key === 't') { rt.rotaMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1); daySheet(startOfDay(new Date())); }
    else if (e.key === '?') { shortcutsSheet(); e.preventDefault(); }
  });
  window.addEventListener('online', () => { rt.online = true; renderSync(); flushOutbox().then(render).catch(() => {}); });
  window.addEventListener('offline', () => { rt.online = false; renderSync(); });
  const sub = { S, update: (fn) => store.update(fn), sheet, render: () => render(), go: (v, sub2) => go(v, sub2), openDay: (d) => daySheet(d), personSheet, family, solo, menuSheet, personMenu, dayMenu };
  LU.initLabor(sub); RU.initCareer(sub); CP.initCareerPlus(sub); XU.initPlans(sub); CHU.initChanges(sub); PHO.initPhoto({ ...sub, fieldCodes: () => FM.guide(S()).map(g => g.code), zoneName: (c) => zoneFull(FM.shiftOf(c, S())) || c, codeText: (c, base) => { const n = shiftName(c, interpretCode(c, base?.legend || {}, base?.unitKind || 'gp')); return n || c; } }); DU.initDaily(sub); WN.initWorkNotes(sub); ATU.initAttend(sub); OBU.initOutbox({ ...sub, logSheet: (k) => DU.logSheet(k), shiftLabel: (k) => { const d = fromKey(k), md = myDay(S(), d), e = md.today || md.noHours || md.field; return `${fmtDateShort(d)}${e ? ` · ${md.er || md.noHours ? shiftName(e.code, e.shift) : zoneOf(e.shift).name || 'Overtime'}` : ''}`; } }); MV.initMonth({ ...sub, swapSheet, swapHelper, reviewCard, workNotesCard: () => WN.card({ owner: family() }), attendCard: (y, m) => ATU.card(y, m) }); TV.initTeam({ ...sub, personKeyOf, importButton });
  initRoster({ ...sub, personKeyOf, importButton, cover: swapHelper });
  PU.initPeople({ ...sub, apps: () => ({}), personKeyOf, shiftChip, importButton, inbox: () => inboxItems(), acceptInbox, dismissInbox: (p) => store.update(s => IN.dismiss(s, p.ref)), cardUrl: () => DIR.source() === 'clementine' ? CLEMENTINE_URL : `${CITRUS_URL}#social` });
  KU.initKit(sub);
  store.subscribe(() => { render(); publishSoon(); });
  try { const on = kitOn() ? '1' : ''; if ((localStorage.getItem('mandarin.kitIcon') || '') !== on) { on ? localStorage.setItem('mandarin.kitIcon', on) : localStorage.removeItem('mandarin.kitIcon'); const l = document.querySelector('link[rel=manifest]'); if (l) l.href = on ? 'manifest-kit.webmanifest' : 'manifest.webmanifest'; } } catch {}   // the icon's "Shift kit" shortcut
  store.onRemoteSync(scheduleRemoteSave);
  loadCachedEvents();
  const coming = G.takeRedirect().catch(e => ({ ok: false, message: e.message })); renderSync();   // back from Google? Its answer leaves the address at once; the app opens meanwhile
  handleIncoming();
  const hashView = location.hash.replace('#', '');
  if (!rt.view || rt.view === 'today') show(hashView || CZ.custom(S()).start);
  const swReg = 'serviceWorker' in navigator ? navigator.serviceWorker.register('sw.js').then((reg) => { takeSharedFiles(); watchUpdates(reg); return reg; }).catch(() => null) : Promise.resolve(null);
  try { window.opusUp?.(); } catch {}   // the page's start guard (index.html): the app is up
  const cid = S().settings.clientId;
  G.onAuthChange(() => { renderSync(); render(); if (G.isSignedIn()) restoreFromCitrus(); });
  G.renewOnTap(() => { render(); refreshAll(false); });   // the hourly token renews on your next tap (phones only allow Google's window inside a tap)
  renderSync();
  G.init(cid); G.stayFresh(() => { render(); refreshAll(false); });   // also when the app was opened without a connection
  const back = await coming; renderSync();
  swReg.then(reg => reg?.update()).catch(() => {});   // ask for a new release at every start (a browser puts its own look off when the app is opened often), and only once Google's answer is in
  if (back) toast(back.ok ? 'Signed in' : back.message, back.ok ? 'ok' : 'err');
  if (cid && rt.online && !solo()) {
    await G.renewQuietly();   // no tap needed while one of the Citrus apps is signed in on this device
    if (G.isSignedIn()) refreshAll(back?.ok);
    else if (G.wasSignedIn()) { G.auth.needsSignIn = true; render(); }
  }
  restoreFromCitrus(true);
  navigator.storage?.persist?.().then(ok => { rt.storagePersisted = ok; }).catch(() => {});
  navigator.storage?.estimate?.().then(e => { rt.storageEst = e; }).catch(() => {});
  setInterval(() => {
    const busy = document.querySelector('.sheet-bg, .search') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if ((rt.view === 'today' || rt.view === 'kit') && document.visibilityState === 'visible' && !busy) render();
  }, 60000);
  // keep fresh: a cheap changes check when the app comes back (one request if nothing moved), every few minutes while open,
  // and save right away when it goes to the background
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { rt.hidAt = Date.now(); store.flushDevice(); flushRemoteSave(); return; }
    if (rt.view === 'today' && Date.now() - (rt.hidAt || 0) > 5 * 60000) WB.open();   // back after a while counts as opening the page
    if (G.isSignedIn() && Date.now() - (S().google.lastSync || 0) > 2 * 60000) refreshAll(false);
    render();
  });
  window.addEventListener('pagehide', () => { store.flushDevice(); flushRemoteSave(); });
  setInterval(() => { if (document.visibilityState === 'visible' && G.isSignedIn() && rt.online && Date.now() - (S().google.lastSync || 0) > 5 * 60000) refreshAll(false); }, 60000);
  renderSync();
}

// Arriving from another app or a link: ?from=citrus shows "← Citrus"; ?do=<action> (or #view) jumps straight there;
// ?title&text&url from the phone's Share menu; shared .xlsx files arrive through the service worker (share_target, POST).
const DO = { today: ['today'], calendar: ['calendar'], nurses: ['nurses'], team: ['team'], month: ['month'], career: ['career'], log: ['today', 'log'], kit: ['kit'], leave: ['month', 'leave'], pay: ['career', 'pay'], licences: ['career', 'creds'] };
// ── setup link (Calamansi 1.2.0): …/Mandarin/#setup=<base64url JSON> opens a proposal; nothing is saved until it is tapped, and
// the fragment is wiped from the address (it never reaches a server). Used to start a colleague with their row and look.
const b64u = { enc: (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: (t) => JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/'))))) };
export function setupLink(cfg) { return `${HUB.SITE_URL}#setup=${b64u.enc(cfg)}`; }
function takeSetup() {
  const m = /[#&]setup=([\w-]+)/.exec(location.hash || ''); if (!m) return;
  history.replaceState(null, '', location.pathname + location.search + '#today');
  let c; try { c = b64u.dec(m[1]); } catch { return toast('That setup link is damaged. Ask for a new one.', 'err'); }
  if (!c || typeof c !== 'object') return;
  const me = c.me && typeof c.me === 'object' && String(c.me.name || '').trim() ? { name: String(c.me.name).slice(0, 80), id: String(c.me.id || '').slice(0, 20) } : null;
  const preset = CZ.PRESETS[c.preset] ? c.preset : null, ui = ['paper', 'clean', 'arcade', 'library', 'mariam'].includes(c.ui) ? c.ui : null;
  const lines = [me ? `You: ${me.name}${me.id ? ` (ID ${me.id})` : ''}` : null, preset ? `Tools: ${CZ.PRESETS[preset].label}` : null, ui ? `Look: ${{ paper: 'Silver', clean: 'Clean', arcade: 'Arcade', library: 'Midnight Library', mariam: 'Mariam' }[ui]}` : null].filter(Boolean);
  if (!lines.length) return;
  // an iPhone opens links in the browser, and the Home Screen app does not share what is saved there: setting up the browser would be lost
  if (isIOS() && !isStandalone()) { sheet([h('h2', {}, 'Welcome to Opus'), h('p', { class: 'small' }, 'On an iPhone, first put Opus on your Home Screen (the steps are on this page). Then open it from there, import your rota and pick your row', me ? h('b', {}, `: ${me.name}`) : '', '.'), h('div', { class: 'row', style: { marginTop: '12px' } }, h('button', { class: 'btn primary grow', onClick: () => topSheet()?.remove() }, 'Show me the steps'))]); return; }
  const { close } = sheet([h('h2', {}, 'Set up Opus for you'), h('p', { class: 'small muted' }, 'Someone sent you a setup link. Nothing is saved until you tap Use this.'),
    h('ul', { class: 'small' }, lines.map(l => h('li', {}, l))),
    h('div', { class: 'row', style: { gap: '8px', marginTop: '12px' } },
      h('button', { class: 'btn primary grow', onClick: () => { if (preset) store.update(x => CZ.applyPreset(x, preset)); if (me) store.update(x => ({ ...x, me })); if (ui) setUi({ ui }); close(); render(); toast('All set. Now import your rota file.', 'ok'); } }, 'Use this'),
      h('button', { class: 'btn grow', onClick: () => close() }, 'Not now'))]);
}
/** Settings: make a setup link for a colleague from the rota (their row, Simple tools, the Silver look). */
function setupLinkSheet() {
  const people = mePeople(); let q = '';
  const list = h('div', { class: 'list setup-pick' });
  const draw = () => { list.replaceChildren(...people.filter(p => !q || p.name.toLowerCase().includes(q)).slice(0, 60).map(p => h('button', { class: 'item', onClick: async () => {
    const link = setupLink({ me: { name: p.name, id: p.id || '' }, preset: 'simple', ui: 'paper' });
    try { await navigator.clipboard.writeText(link); toast(`Link for ${firstName(p.name)} copied: send it to them`, 'ok'); } catch { prompt('Copy this link', link); }
  } }, h('div', { class: 'grow' }, h('div', { class: 'name' }, p.name), h('div', { class: 'tiny dim' }, p.id ? `ID ${p.id}` : '')), h('span', { class: 'tiny' }, 'Copy link')))); };
  sheet([h('h2', {}, 'Setup link for a colleague'), h('p', { class: 'small muted' }, 'Pick their row. The link opens Opus with their row chosen, Simple tools and the Silver look. It holds only their name and ID, nothing of yours.'),
    h('input', { type: 'search', placeholder: 'Search the rota', onInput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } }), list]);
  draw();
}
function handleIncoming() {
  try { takeSetup(); } catch (e) { console.warn('setup link', e); }
  try {
    const q = new URLSearchParams(location.search);
    const from = String(q.get('from') || '').toLowerCase(), action = String(q.get('do') || '').toLowerCase();
    if (action === 'restore' && /^[\w-]{3,}$/.test(q.get('file') || '')) { try { sessionStorage.setItem(RESTORE, q.get('file')); } catch {} history.replaceState(null, '', location.pathname + '#more'); rt.handled = true; go('more', 'backup'); return; }
    if (from === 'citrus') { rt.fromCitrus = true; try { sessionStorage.setItem('mandarin.fromCitrus', '1'); } catch {} }
    else { try { if (sessionStorage.getItem('mandarin.fromCitrus')) rt.fromCitrus = true; } catch {} }   // kept over a reload (T5-19)
    if (q.get('shared') === '1') rt.sharedPending = true;
    // ?do=take&from=citrus#item=…: one thing typed in Citrus, by link. The address is wiped first; it is saved without asking only
    // when the same id stands in Citrus's own file, else it is shown and waits for a tap (anyone can write such a link).
    if (action === 'take') { const item = OB.fromHash(location.hash); history.replaceState(null, '', location.pathname + '#today'); rt.handled = true; go('today'); setTimeout(() => takeFromCitrus(item), 300); return; }
    if (action === 'open' && /^cx-[\w-]{1,40}$/.test(q.get('id') || '')) { const id = q.get('id'); history.replaceState(null, '', location.pathname + '#today'); rt.handled = true; go('today'); setTimeout(() => OBU.open(id), 300); return; }
    const target = DO[action] || DO[location.hash.replace('#', '')] || null;
    if (q.toString()) history.replaceState(null, '', location.pathname + (target ? `#${target[0]}` : location.hash || '#today'));
    if (target) { rt.view = ''; go(target[0], target[1]); }
    const logDay = /^\d{4}-\d\d-\d\d$/.test(q.get('date') || '') ? q.get('date') : '';   // a note opened from the journal
    if (target?.[1] === 'log') setTimeout(() => { if (logDay) return DU.logSheet(logDay); const a = SL.unlogged(S(), new Date(), 3)[0]; if (a) DU.logSheet(a.key); else toast('No shift waiting to be logged'); }, 300);
    const text = [q.get('title'), q.get('text')].filter(Boolean).join('\n');
    // a WhatsApp posting message shared to Opus: open Paste postings with it (never saved without a tap)
    if (text && rt.sharedPending) rt.sharedText = text;   // shared with files: the caption is only the file's description (T5-12)
    else if (text && kitOn() && /https:\/\/(maps\.|www\.google\.[a-z.]+\/maps|goo\.gl)/i.test(text)) setTimeout(() => KU.pinsSheet(text), 400);   // the overtime group's zone pins
    else if (text && /\b(UPV|LPV|UPO|LPO|upper|lower|village|office clinic|posting|posted)\b/i.test(text)) setTimeout(() => { go('nurses'); PU.pasteFromShare(text); }, 400);
  } catch (e) { console.warn('incoming', e); }
}
/** Files shared to Opus from WhatsApp or Files (Web Share Target): the service worker keeps them for one read. */
async function takeSharedFiles() {
  // a rota opened with Opus from the Files app (manifest file_handlers, desktop)
  if ('launchQueue' in window) window.launchQueue.setConsumer(async (p) => { const files = await Promise.all((p.files || []).map(f => f.getFile())); if (files.length) { go('calendar'); importFiles(files); } });
  if (!('caches' in window)) return;
  try {
    // files shared a moment ago are taken even when the address no longer says so: a start that had to try again (index.html's
    // guard, or a new release coming in) has already cleaned it (2.27)
    const c = await caches.open('mandarin-share'), keys = await c.keys(), files = [], recent = keys.some(k => Date.now() - (+(/\/shared\/(\d+)-/.exec(k.url)?.[1]) || 0) < 600000);
    if (!rt.sharedPending && !recent) return;
    rt.sharedPending = false;
    for (const k of keys) { const r = await c.match(k); if (r) { const b = await r.blob(); files.push(new File([b], decodeURIComponent(new URL(k.url).pathname.split('/').pop() || 'rota.xlsx'), { type: b.type })); } await c.delete(k); }
    const xlsx = files.filter(f => /\.(xlsx|pdf)$/i.test(f.name) || /spreadsheet|application\/pdf/.test(f.type) || PHO.isPicture(f));
    const text = rt.sharedText; rt.sharedText = '';
    if (!files.length && text && /\b(UPV|LPV|UPO|LPO|upper|lower|village|office clinic|posting|posted)\b/i.test(text)) { go('nurses'); PU.pasteFromShare(text); return; }
    if (xlsx.length) { go('calendar'); importFiles(xlsx); } else if (files.length) toast('Only Excel (.xlsx), PDF or picture rota files can be shared to Opus', 'err');
  } catch (e) { console.warn('shared files', e); toast('Could not read the shared file', 'err'); }
}

// Shown at the top of every screen when the Google session needs a tap to come back
async function reconnect() { try { const going = G.signIn(); renderSync(); await going; renderSync(); toast('Signed in', 'ok'); refreshAll(true); } catch (e) { renderSync(); toast(e.message, 'err'); } }
/** The button at the top (and the r key): signs in when you are signed out, syncs when you are signed in. */
function topPress() { const t = renderSync(); if (t.act === 'signin') reconnect(); else if (t.act === 'sync' || !rt.online || rt.syncing) refreshAll(true); }
function authBanner() {
  if (!G.auth.needsSignIn || !rt.online) return null;
  return h('div', { class: 'banner' }, h('span', { class: 'grow' }, 'Google needs a tap to reconnect — nothing is lost, sync resumes after.'),
    h('button', { class: 'btn sm primary', onClick: reconnect }, 'Sign in'));
}
/** "← Citrus" while you came from Citrus: one tap back, and Citrus toasts "Back from Opus" and refreshes its hub. */
function backBar() {
  if (!rt.fromCitrus) return null;
  return h('div', { class: 'back-bar' }, h('a', { class: 'btn sm ghost', href: `${CITRUS_URL}?from=mandarin` }, '← Citrus'), h('button', { class: 'btn sm ghost', 'aria-label': 'Hide', onClick: () => { rt.fromCitrus = false; render(); } }, '✕'));
}

const VIEWS = ['today', 'calendar', 'team', 'month', 'career', 'more', 'kit'];   // kit has no tab: it opens from Today, an overtime day, search or the app icon
const VIEW_NAMES = { today: 'Today', calendar: 'Calendar', team: 'Team', month: 'Month', career: 'Career', more: 'Settings', kit: 'Shift kit' };
const OLD = { rota: 'calendar', work: 'calendar', people: 'team', log: 'today', leave: 'month' };
/** Bottom tabs / rail in your order; hidden ones disappear (Settings › Customise › Tabs). Today and Settings always stay. */
function applyTabs(c) {
  const nav = document.querySelector('nav.tabs'); if (!nav) return;
  for (const id of c.tabs.order) { const b = nav.querySelector(`button[data-view="${id}"]`); if (b) nav.insertBefore(b, nav.querySelector('button[data-view="more"]')); }
  for (const b of nav.querySelectorAll('button[data-view]')) b.hidden = c.tabs.hidden.includes(b.dataset.view);
  nav.style.setProperty('--tabs', String(CZ.TABS.length - c.tabs.hidden.length));
}
/** Open a tab, and optionally a part of it: go('career', 'pay'), go('month', 'leave'). go('nurses', date) opens the nurses inside Team. */
function go(view, part) {
  if (view === 'career' && part) RU.careerTab(part);
  if (view === 'month' && part) MV.monthPart(part);
  if (view === 'nurses' && part instanceof Date) PU.goNurses(part);
  if (view === 'team' && part) TV.teamPart(part);
  if (view === 'more' && part) return openSetting(part);
  show(view);
  if (view === 'month' && part === 'leave') setTimeout(() => XU.leaveSheet(), 50);
}
function show(view, { pop = false } = {}) {
  view = OLD[view] || view;
  if (view === 'nurses') { PU.nursesNow(); PU.showRosterOnce(); TV.teamPart('people'); openNurses(); view = 'team'; }   // the old tab, its links and its shares
  if (!VIEWS.includes(view) || (view === 'kit' && !kitOn())) view = 'today';
  const prev = rt.shown; rt.view = view; rt.shown = view; WB.stop(); if (view === 'today' && prev !== view) WB.open();
  for (const s of document.querySelectorAll('section.view')) s.classList.toggle('active', s.id === `view-${view}`);
  for (const b of document.querySelectorAll('nav.tabs button')) { b.classList.toggle('active', b.dataset.view === view); if (b.dataset.view === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  // each tab you move to is a step Back can undo (Galen 7.1.0); the first screen replaces the entry it opened on
  if (!pop) { if (prev && prev !== view && !topSheet()) history.pushState({ mView: view }, '', `#${view}`); else history.replaceState({ ...(history.state || {}), mView: view }, '', `#${view}`); }
  render();
  window.scrollTo(0, 0);
}
function render() {
  closeHints();
  applyTabs(CZ.custom(S()));
  const fn = { today: renderToday, calendar: renderRota, team: TV.renderTeam, month: MV.renderMonth, career: RU.renderCareer, more: renderMore, kit: KU.renderKit }[rt.view] || renderToday;
  const el = $(`#view-${rt.view}`); if (!el || (rt.view === 'today' && WB.busy())) return;   // a window under your finger: the redraw waits for the drop
  const typing = holdTyping(el);   // a redraw while you type leaves the box as it is
  let body;
  try { body = fn(); } catch (e) { console.error(e); body = crashCard(e); }   // one broken screen never blanks the app
  el.replaceChildren(...[backBar(), authBanner(), body].flat().filter(Boolean));
  if (rt.view === 'today') try { WB.after(el); } catch (e) { console.warn('windows', e); }
  fb();   // what waits to go to his Drive goes by itself
  try { applyFolds(el, rt.view); } catch (e) { console.warn('folds', e); }   // the folded corner minimizes a card (2.23)
  if (!el.querySelector('h1')) el.prepend(h('h1', { class: 'sr-only' }, VIEW_NAMES[rt.view] || 'Opus'));
  const pt = document.getElementById('pageTitle'), d = new Date(); if (pt) pt.textContent = `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  typing(); giveBack(el);
}
/** "Needs a fix or an idea" (feedback.js) goes to the owner's own Drive; someone using Opus on its own never sees it. */
let fbk = null; const fb = () => (family() ? (fbk ||= createFeedback({ key: 'mandarin.feedback', app: 'mandarin', name: 'Opus', version: VERSION, screen: () => VIEW_NAMES[rt.view] || rt.view, signedIn: () => G.isSignedIn(), api: (u, o) => G.gfetch(u, o), note: 'Leave out anything about patients.' })) : null);
function crashCard(e) {
  return h('div', { class: 'card warn' }, h('div', { class: 'title' }, 'This screen hit a problem'), h('div', { class: 'small' }, `Your data is safe. Try another tab${solo() ? '' : ' or sync'}. ${family() ? 'If it stays, send it as a fix' : 'If it stays, download a backup and tell the person who gave you Opus'}, with what you tapped.`),
    h('div', { class: 'tiny dim', style: { marginTop: '6px' } }, String(e?.message || e).slice(0, 160)),
    h('div', { class: 'row wrap', style: { marginTop: '8px' } }, h('button', { class: 'btn sm', onClick: () => location.reload() }, 'Reload'), fb() ? h('button', { class: 'btn sm', onClick: () => openFix({ kind: 'fault', id: String(e?.message || e), title: 'This screen hit a problem' }) }, ico('chat'), 'Send it as a fix') : null, h('button', { class: 'btn sm', onClick: downloadBackup }, ico('download'), 'Backup')));
}

// Interfaces (Orange 8.12 pattern): Arcade / Clean / Paper + text size, chosen per device (localStorage, never synced); index.html applies them before first paint.
const UI_KEY = 'mandarin.ui';
// Opus (26/11/2026): the light silver look is the default; every device switches to it once, then keeps its own choice
try { const q = new URLSearchParams(location.search).get('skin'); if (q === 'v3' || q === 'classic') { const u0 = JSON.parse(localStorage.getItem('mandarin.ui') || '{}') || {}; localStorage.setItem('mandarin.ui', JSON.stringify({ ...u0, skin: q })); } } catch {}
function getUi() { let u = {}; try { u = JSON.parse(localStorage.getItem(UI_KEY) || '{}') || {}; } catch {} if (!u.opus) { u = { ...u, ui: 'paper', opus: 1 }; try { localStorage.setItem(UI_KEY, JSON.stringify(u)); } catch {} } if (!u.ui) u.ui = 'paper'; if (!u.size) u.size = 'normal'; return u; }
function setUi(patch) {
  const u = { ...getUi(), ...patch }; try { localStorage.setItem(UI_KEY, JSON.stringify(u)); } catch {} applyTheme(); render();
  // the control you just tapped stays where your finger is, even when a bigger text size grows the page (beta T09-18)
  if (rt.view === 'more') document.querySelector('#view-more .ui-pick')?.scrollIntoView({ block: 'nearest' });
}
const SKIN_DEFAULT = 'v3';   // the 2026 look for Silver (2.6.0): one colour per kind of day on every screen; 'classic' in Settings brings the old one back
function applyTheme() { const u = getUi(), r = document.documentElement; r.dataset.ui = u.ui; r.dataset.skin = (u.skin || SKIN_DEFAULT) === 'v3' ? 'v3' : ''; r.dataset.size = u.size; r.dataset.theme = u.ui === 'paper' || u.ui === 'mariam' ? 'light' : 'dark'; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = u.ui === 'paper' ? '#F3F4F9' : u.ui === 'arcade' ? '#12141F' : u.ui === 'library' ? '#170d1f' : u.ui === 'mariam' ? '#f3ede1' : '#0e0f13'; }

// ---------------- sync ----------------
function renderSync() {
  const dot = $('#syncDot'), txt = $('#syncText');
  const signed = G.isSignedIn(), top = G.showTop($('#btnReconnect'), $('#btnRefresh'), { signedIn: signed, before: G.wasSignedIn(), syncing: rt.syncing });
  { const off = solo(); dot.hidden = off; txt.hidden = off; if (off) { $('#btnRefresh').hidden = true; $('#btnReconnect').hidden = true; } }   // on one phone without Google: nothing of Google's at the top
  drawSign(dot, txt, { online: rt.online, signed, before: G.wasSignedIn(), syncing: rt.syncing || top.word === 'Syncing…', saving: !!saving, dirty: rt.saveDirty, waiting: (S().outbox || []).length, problems: rt.lastProblems || [] }, S().google.email || 'Google');
  return top;
}

// ---------------- Drive sync ----------------
// state.json is written at most every 2.5 s, only when its content changed, and only if no other device wrote it since we
// read it — otherwise Opus pulls, merges and writes the merged copy. Drive answers "anything new?" through its changes
// feed, so a sync where nothing moved is a single request; only what changed is read again.
let saveTimer = null, saving = null;
// "Waiting to send to Drive" survives closing the app (Zest/Autolime): an edit made in the 2.5 s before closing would
// otherwise never reach Drive, because the changes feed reports nothing new and the next sync skips the save.
const DIRTY_KEY = 'mandarin.dirty';
function markDirty(on) { rt.saveDirty = on; try { on ? localStorage.setItem(DIRTY_KEY, '1') : localStorage.removeItem(DIRTY_KEY); } catch {} }
try { if (localStorage.getItem(DIRTY_KEY)) rt.saveDirty = true; } catch {}
function scheduleRemoteSave() {
  if (!G.wasSignedIn()) return;
  markDirty(true);
  renderSync();
  clearTimeout(saveTimer);
  if (!G.isSignedIn() || !rt.online) return;   // stays dirty: the next sync saves it
  saveTimer = setTimeout(() => saveStateNow().catch(e => console.warn('remote save failed', e.message)), 2500);
}
function flushRemoteSave() { if (rt.saveDirty && G.isSignedIn() && rt.online) { clearTimeout(saveTimer); saveStateNow().catch(() => {}); } }
async function saveStateNow() {
  if (saving) { await saving.catch(() => {}); if (!rt.saveDirty) return; }
  saving = (async () => {
    const root = S().settings.driveFolder;
    rt.saveDirty = false;
    if (store.needsMerge()) await pullState(true);              // a copy recovered from damage never goes out before Drive's is merged in
    try { await G.saveRemoteState(root, stripForRemote(S())); }
    catch (e) {
      if (!e.conflict) { rt.saveDirty = true; throw e; }
      await pullState(true);                                   // someone else saved first: take theirs in, then write the union
      try { await G.saveRemoteState(root, stripForRemote(S()), { force: true }); } catch (e2) { rt.saveDirty = true; throw e2; }
    }
    rt.lastSave = Date.now(); if (!rt.saveDirty) markDirty(false);
  })().finally(() => { saving = null; renderSync(); }); renderSync();
  return saving;
}
// what goes to Drive: everything except what belongs to this device (sync bookkeeping, calendar outbox, app cache)
function stripForRemote(s) { const { outbox, google, ...rest } = s; return rest; }
const comparable = (s) => G.fingerprint(stripForRemote(s || {}), ['updatedAt']);

/** Read state.json and merge it in. Writes back only if the merged copy holds something Drive doesn't. */
async function pullState(fromConflict = false) {
  const got = await G.loadRemoteState(S().settings.driveFolder, { all: store.needsMerge() });
  if (!got) { store.merged(); scheduleRemoteSave(); return false; }
  if (got._unchanged && !fromConflict && !store.needsMerge()) return false;
  if (got._unchanged) { store.merged(); return false; }
  const { _partial: partial, _salvaged: salvaged, _layout: layout, _parts: partsRead = 0, ...remote } = got;
  if (!remote.rotas || typeof remote.rotas !== 'object') throw new Error('state.json on Drive is unreadable — kept your copy (backups are in your Opus folder › backups)');
  if (layout < 2) scheduleRemoteSave();   // a Drive copy from before the split: the next save writes core + parts
  // same content, or the same edit time (this copy already holds that save; device-only tweaks don't bump the time,
  // and two devices must never bounce those back and forth)
  // (after a conflict the merge always runs: someone else's save is known to be missing here)
  const force = fromConflict || store.needsMerge(); store.merged();
  // the edit-time shortcut only holds for the core: a part another device changed never bumps state.json's updatedAt
  if ((!force && !partsRead && (remote.updatedAt || 0) === (S().updatedAt || 0)) || comparable(remote) === comparable(S())) return false;
  let merged = mergeStates(S(), remote);
  // mass-delete stop (cloud model): a pull that would remove 25 or more records and a fifth of them at once asks first
  const had = CLOUD.recordCount(S()), lost = had - CLOUD.recordCount(merged);
  if (lost >= 25 && lost / Math.max(1, had) >= 0.2) {
    const then = S(), keep = await massDeleteAsk(then, merged, lost);
    if (keep) merged = keep;
    if (S() !== then) merged = mergeStates(S(), merged);   // what you changed while the question stood there stays
  }
  // a merge that holds something Drive doesn't is a new version: one past both, so every other device sees it as new
  merged.updatedAt = Math.max(S().updatedAt || 0, remote.updatedAt || 0) + (comparable({ ...merged, updatedAt: 0 }) !== comparable({ ...remote, updatedAt: 0 }) ? 1 : 0);
  store.replaceState(merged);
  if (partial || comparable(merged) !== comparable(remote)) { if (fromConflict) rt.saveDirty = true; else scheduleRemoteSave(); }   // unchanged files are never uploaded again (fingerprints)
  rt.lastPull = Date.now();
  return true;
}

/** Another device removed a lot at once: keep a Drive copy first, then ask. → the state to keep (records brought back) or null. */
async function massDeleteAsk(before, merged, lost) {
  // the copy is made first, and the question only says it exists when it does (it used to be promised while still on its way)
  const copied = await Promise.race([G.backupBefore(S().settings.driveFolder, stripForRemote(before), 'mass-delete').then(() => true, e => { console.warn('backup before mass delete', e.message); return false; }), new Promise(r => setTimeout(() => r(false), 8000))]);
  return new Promise((resolve) => {
    let done = false, ui = null; const finish = (v) => { if (done) return; done = true; ui?.close(); resolve(v); };
    const bringBack = () => {
      // every removed record comes back with a fresh edit time, so it beats the tombstone on every device too
      const t = store.clock(merged); let st = { ...merged, deleted: { ...(merged.deleted || {}) } };
      for (const coll of CLOUD.COLLS) {
        const a = before[coll] || {}, b = { ...(st[coll] || {}) }, pre = coll === 'rotas' ? 'rota' : store.RECORD_MAPS[coll];
        for (const [k, v] of Object.entries(a)) if (!(k in b)) { b[k] = coll === 'rotas' ? { ...v, importedAt: new Date(t).toISOString() } : { ...v, at: t }; delete st.deleted[`${pre}:${k}`]; }
        st[coll] = b;
      }
      toast(`Brought back ${lost} item${lost === 1 ? '' : 's'}`, 'ok'); finish(st);
    };
    ui = sheet([h('h2', {}, `Another device removed ${lost} items`),
      h('p', { class: 'small' }, 'That is a lot at once, so Opus is asking before it removes them here too. ' + (copied ? 'A copy of everything is already on your Drive (backups).' : 'It could not put a safety copy on your Drive just now, so if you are not sure, bring them back.')),
      h('div', { class: 'row', style: { gap: '8px', marginTop: '12px' } }, h('button', { class: 'btn primary grow', onClick: bringBack }, 'Bring them back'), h('button', { class: 'btn grow', onClick: () => finish(null) }, 'Keep them removed'))]);
    const mo = new MutationObserver(() => { if (!ui.box.isConnected) { mo.disconnect(); finish(null); } }); mo.observe(document.body, { childList: true });   // closed any other way: keep them removed
  });
}

// where Opus listens in the changes feed (persisted, so the first sync after a reload can be incremental too)
const WATCH_KEY = 'mandarin.drive.watch';
function loadWatch() { try { const w = JSON.parse(localStorage.getItem(WATCH_KEY) || 'null'); return w && w.root === S().settings.driveFolder ? w : null; } catch { return null; } }
function saveWatch(w) { rt.watch = w; try { w ? localStorage.setItem(WATCH_KEY, JSON.stringify(w)) : localStorage.removeItem(WATCH_KEY); } catch {} }

async function syncCalendar(force) {
  if (!force && Date.now() - (rt.calendarAt || 0) < 4 * 60000) return;   // calendar has no cheap "anything new?", so it's throttled
  rt.calendars = await G.listCalendars();
  const now = new Date();
  await Promise.all([loadEvents(new Date(now.getFullYear(), now.getMonth(), 1), true), loadEvents(new Date(now.getFullYear(), now.getMonth() + 1, 1), true)]);
  rt.calendarAt = Date.now();
}

async function refreshAll(manual, { full = false } = {}) {
  if (!rt.online && manual) { toast('Offline — Opus syncs when you are back online'); return; }   // the real problem first (beta T09-25)
  if (!G.isSignedIn()) { if (manual) toast(G.wasSignedIn() ? 'Tap Sign in at the top' : S().settings.clientId ? 'Tap Sign in at the top' : 'Add your Google client ID in Settings'); render(); return; }
  if (!rt.online) { if (manual) toast('You are offline'); return; }
  if (rt.syncing) { if (manual) toast('Already syncing…'); return; }   // one sync at a time (r key, foreground, timer can overlap)
  rt.syncing = true; renderSync();
  const root = S().settings.driveFolder;
  const problems = [];
  const step = async (label, fn) => { try { await fn(); } catch (e) { problems.push(`${label}: ${e.message}`); } };
  const t0 = performance.now();
  try {
    // 1. what moved on Drive since last time?
    let watch = loadWatch(), plan = null, newToken = '';
    const stale = !watch?.token || Date.now() - (watch.fullAt || 0) > 12 * 3600000;   // a full pass at least twice a day, whatever the feed says
    if (!full && !manual && !stale) {
      try {
        const ch = await G.changesSince(watch.token);
        if (ch) { newToken = ch.token; plan = classifyChanges(ch.changes, watch); if (ch.more) plan = null; }
      } catch (e) { if (e.auth) throw e; }
    }
    if (!plan) {   // full pass: mark "now" in the feed first so nothing that changes during the pass is missed
      G.reverify();
      newToken = await G.startToken().catch(() => '');
      plan = { full: true, state: true, rotas: true, hub: true };
    }
    if (!G.seenStateRev() && !rt.stateLoaded) plan.state = true;   // read state.json once per app session at least
    rt.syncMode = plan.full ? 'full' : plan.state || plan.rotas || plan.hub ? 'changes' : 'nothing new';
    // 2. state first (the merge decides what everything else shows), then the rest in parallel
    if (plan.state) await step('state', async () => { await pullState(); rt.stateLoaded = true; });
    await Promise.all([
      step('account', async () => { if (!S().google.email) { const u = await G.userInfo(); store.update(s => ({ ...s, google: { ...s.google, email: u.email } }), { remote: false, silent: true }); } }),
      plan.rotas ? step('rotas', pullRotasFromDrive) : null,
      plan.hub || !rt.hub.at ? step('hub', () => syncHub({ full: plan.full })) : null,
      step('calendar', () => syncCalendar(manual || plan.full)),
    ]);
    // 3. queued calendar writes, unsaved local changes, shift mirror
    await step('outbox', flushOutbox);
    if (rt.saveDirty) await step('save', saveStateNow);
    if (S().settings.pushShifts && (plan.full || plan.rotas || plan.state)) await step('shift push', pushShiftsToCalendar);
    // 4. remember where we are in the feed — only when everything worked, so a failed step is retried next time
    if (!problems.length && newToken) {
      const next = { ...(watch || {}), root, token: newToken };
      if (plan.full) { Object.assign(next, await G.watchedFolders(root).catch(() => ({})), { fullAt: Date.now() }); }
      saveWatch(next);
    }
    // 5. a daily snapshot of your state on Drive (14 kept) — the undo for a bad merge or a wrong tap; then tell the other apps
    if (!problems.length) G.backupDaily(root, stripForRemote(S()), keyOf(new Date())).catch(e => console.warn('backup', e.message));
    await step('publish', publish);
    if (!problems.length) await step('claude loop', claudeLoop);
    KU.ensureFiles();
    store.update(s => ({ ...s, google: { ...s.google, lastSync: Date.now() } }), { remote: false, silent: true });
    rt.lastProblems = problems; rt.lastSyncMs = Math.round(performance.now() - t0);
    if (manual) toast(problems.length ? 'Synced with issues — see Settings › Backup › Diagnostics' : 'Synced', problems.length ? 'err' : 'ok');
    else if (problems.length) console.warn(problems);
  } catch (e) {
    rt.lastProblems = [e.message];
    if (manual) toast(e.message, 'err');
  } finally { rt.syncing = false; renderSync(); render(); }
}

/** Turn a page of Drive changes into the smallest sync that covers them. null = can't tell, do a full pass. */
function classifyChanges(changes, w) {
  const plan = { state: false, rotas: false, hub: false };
  const roots = new Set([w.rotas, w.hub, w.me].filter(Boolean));
  const knownRotas = new Set(Object.values(S().rotas).map(r => r.driveId).filter(Boolean));
  for (const c of changes) {
    if (roots.has(c.id) && (c.removed || c.trashed || !(c.parents || []).length)) { G.forgetFolders(); return null; }   // one of our folders vanished: rebuild
    const par = c.parents || [];
    if (par.includes(w.rotas) || knownRotas.has(c.id)) plan.rotas = true;
    if (par.includes(w.me) && (c.name === 'state.json' || G.isPart(c.name)) && (c.props?.rev || '') !== G.seenRev(c.name)) plan.state = true;
    // the files Opus reads: the Claude inbox, Citrus's plan (and its state, for the read-only contact cards)
    if ((w.claude && par.includes(w.claude) && (c.name === 'status.json' || c.name === KIT_FILE || c.name === NOTES_FILE)) || (w.citrus && par.includes(w.citrus) && c.name === 'plan.json')) plan.hub = true;
    if (par.includes(w.hub) && c.mimeType === 'application/vnd.google-apps.folder' && (c.name === 'claude' || c.name === 'citrus' || c.name === 'clementine') && c.id !== w.claude && c.id !== w.citrus) return null;   // a folder Opus reads appeared: full pass
  }
  return plan;
}

// ---------------- backups, scan & repair (Settings › Drive) ----------------
async function backupsSheet() {
  let list = [];
  try { list = await G.listBackups(S().settings.driveFolder); } catch (e) { return toast(e.message, 'err'); }
  const { close } = sheet([h('h2', {}, 'Restore a daily backup'),
    h('p', { class: 'small muted' }, `Opus keeps one snapshot of your rotas, corrections, postings, logs and career per day on Drive (${alone() ? '' : 'hub/mandarin/backups, '}newest 14). Restoring replaces this copy and syncs it to your other devices.`),
    list.length ? h('div', { class: 'list' }, ...list.map(b => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'name' }, fmtDate(fromKey(b.date))), h('div', { class: 'meta' }, `${Math.max(1, Math.round(b.size / 1024))} KB`)),
      h('button', { class: 'btn sm', onClick: async () => {
        try {
          const j = await G.readBackup(b.id); close(); restoreSheet(j, { source: `Drive backup of ${fmtDate(fromKey(b.date))}` });
        } catch (e) { toast(e.message, 'err'); }
      } }, 'Restore')))) : h('div', { class: 'muted small' }, 'No backups yet — the first is made after today\'s sync.')]);
}
// ---------------- restore: check, show, confirm, keep an undo copy (beta T09-02, T10-11, T10-12) ----------------
const PRE_KEY = 'mandarin.preRestore';
function preRestore() { if (rt.preRestore) return rt.preRestore; try { return JSON.parse(localStorage.getItem(PRE_KEY) || 'null'); } catch { return null; } }
/** The copy taken just before a restore. On this device only; if storage is full it lives in memory until the app closes. */
function keepPreRestore() { const snap = { at: Date.now(), state: S() }; rt.preRestore = snap; try { localStorage.setItem(PRE_KEY, JSON.stringify(snap)); return true; } catch { return false; } }
function dropPreRestore() { rt.preRestore = null; try { localStorage.removeItem(PRE_KEY); } catch {} }
/** Draw every main screen off-page; a restored state that throws anywhere is rolled back before anyone sees an empty app. */
function smokeRender() { for (const fn of [renderToday, renderRota, TV.renderTeam, PU.renderNurses, MV.renderMonth, RU.renderCareer, CP.renderPay, CP.renderCreds]) fn(); }
const when = (t) => t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'unknown date';
const RESTORE = 'mandarin.restore';   // a Drive file id, for this visit only: it survives the trip to Google's sign-in
/** Citrus › Backup sends you here with its dated file of every app: the usual preview, and nothing changes before you choose. */
async function restoreFromCitrus(say = false) {
  let id = ''; try { id = sessionStorage.getItem(RESTORE) || ''; } catch {} if (!id) return;
  if (!G.isSignedIn()) { if (say) toast('Sign in to Google first, then the backup opens here'); return; }
  try { sessionStorage.removeItem(RESTORE); } catch {}
  try { restoreSheet(await G.readBackup(id), { source: 'Your one backup from Citrus' }); } catch (e) { toast(e.message, 'err'); }
}
function restoreSheet(json, { source = 'Backup file' } = {}) {
  const chk = checkBackup(json); if (!chk.ok) { toast(`${source}: ${chk.error}`, 'err'); return; }
  const sm = chk.summary, cur = checkBackup(S()).summary, older = sm.savedAt && (S().updatedAt || 0) > sm.savedAt;
  const empty = solo() && !Object.keys(S().rotas || {}).length && !S().me;   // a new phone: nothing here to keep, one button
  const kv = (rows) => h('div', { class: 'kv' }, ...rows.flatMap(([a, b]) => [h('b', {}, a), h('span', {}, b)]));
  const { close } = sheet([h('h2', {}, 'Restore this backup?'), h('div', { class: 'small muted', style: { marginBottom: '10px' } }, source),
    h('div', { class: 'rs-cols' },
      h('div', { class: 'card rs-in' }, h('div', { class: 'title' }, 'In the backup'), kv([['Saved', when(sm.savedAt)], ['Holds', describeCounts(sm.counts)], ['Rotas', sm.rotas.join(', ') || 'none'], ['Me', sm.me || 'not set']])),
      empty ? null : h('div', { class: 'card' }, h('div', { class: 'title' }, 'On this device now'), kv([['Saved', when(S().updatedAt)], ['Holds', describeCounts(cur.counts)], ['Me', cur.me || 'not set']]))),
    older && !empty ? h('div', { class: 'small late', style: { margin: '8px 0' } }, 'This backup is older than the data on this device. “Merge into mine” keeps your newer changes.') : null,
    chk.dropped.length ? h('div', { class: 'card warn' }, h('div', { class: 'title' }, `Left out: ${chk.dropped.length} damaged part${chk.dropped.length > 1 ? 's' : ''}`), h('div', { class: 'tiny' }, chk.dropped.slice(0, 8).join(' · '), chk.dropped.length > 8 ? ` · +${chk.dropped.length - 8} more` : '')) : null,
    empty ? null : h('p', { class: 'small muted' }, solo() ? 'Replace puts the backup in place of everything here. Merge keeps both: for each item the newest edit wins. Either way you can undo.' : 'Replace puts the backup in place of everything here, then on your other devices. Merge keeps both: for each item the newest edit wins. Either way Opus keeps a copy of your data as it is now, so you can undo.'),
    h('div', { class: 'row wrap' },
      h('button', { class: `btn ${empty ? 'primary' : 'danger'} grow`, onClick: () => { close(); applyRestore(chk.state, { merge: false }); if (empty) { noteBackup({ at: Date.now(), months: gpMonths() }); render(); } } }, empty ? 'Restore' : 'Replace everything'),
      empty ? null : h('button', { class: 'btn primary grow', onClick: () => { close(); applyRestore(chk.state, { merge: true }); } }, 'Merge into mine'),
      h('button', { class: 'btn ghost', onClick: () => close() }, 'Cancel'))]);
}
function applyRestore(next, { merge = false } = {}) {
  const before = S(), kept = keepPreRestore();
  backupBefore(merge ? 'merge' : 'restore');
  const target = merge ? { ...mergeStates(before, next), updatedAt: Math.max(before.updatedAt || 0, next.updatedAt || 0) } : { ...next, outbox: before.outbox, google: before.google };
  try { store.replaceState(target); smokeRender(); }
  catch (e) { console.warn('restore rolled back', e); store.replaceState(before); dropPreRestore(); render(); toast(`That backup would break the app (${String(e.message).slice(0, 60)}). Nothing was changed.`, 'err'); return false; }
  store.replaceState(S(), { bump: true, exact: merge ? null : before });   // only a state that draws is sent on to your other devices
  render();
  toast(h('span', {}, merge ? 'Merged' : 'Restored', kept ? '' : ' (undo copy kept until you close the app)', ' · ', h('button', { class: 'linkish', onClick: undoRestore }, 'Undo')), 'ok');
  return true;
}
function undoRestore() {
  const snap = preRestore(); if (!snap?.state) { toast('Nothing to undo'); return; }
  store.replaceState(snap.state, { bump: true, exact: S() }); dropPreRestore(); render(); toast(`Back to your data from ${when(snap.at)}`, 'ok');
}
async function repairSheet() {
  const body = h('div', {}, h('div', { class: 'muted small' }, 'Looking through Drive › ' + S().settings.driveFolder + '…'));
  const { close } = sheet([h('h2', {}, 'Check Drive'), body]);
  let rep;
  try { rep = await G.scanDrive(S().settings.driveFolder); } catch (e) { body.replaceChildren(h('div', { class: 'small' }, e.message)); return; }
  const issues = [...rep.twinFolders, ...rep.twinFiles].filter(t => t.fixable).length;
  body.replaceChildren(...[
    h('div', { class: 'small' }, `${rep.folders} folders · ${rep.files} files · ${issues ? `${issues} duplicate${issues > 1 ? 's' : ''}` : 'no duplicates'}`),
    ...rep.twinFolders.map(t => h('div', { class: 'small', style: { marginTop: '6px' } }, t.fixable ? `▸ ${t.path} ×${t.items.length} — contents will be merged into the oldest` : `▸ ${t.path} ×${t.items.length} — belongs to its own app; open that app to tidy it`)),
    ...rep.twinFiles.filter(t => t.fixable).map(t => h('div', { class: 'small', style: { marginTop: '6px' } }, `· ${t.path} ×${t.items.length} — newest kept, others to the trash`)),
    rep.strayRoots.length ? h('div', { class: 'small muted', style: { marginTop: '6px' } }, `Old folder “${rep.strayRoots.map(r => r.name).join(', ')}” is still in My Drive. No app uses it any more — check it and delete it yourself if it's empty.`) : null,
    h('pre', { class: 'tiny', style: { background: 'var(--bg2)', padding: '10px', borderRadius: '10px', overflow: 'auto', marginTop: '10px', maxHeight: '40vh' } }, rep.tree.join('\n') || '(empty)'),
    issues ? h('button', { class: 'btn primary', style: { marginTop: '10px' }, onClick: async (e) => {
      e.target.disabled = true; e.target.textContent = 'Fixing…';
      try { const r = await G.repairDrive(rep); saveWatch(null); close(); toast(`Fixed: ${r.moved} moved, ${r.trashed} to the trash (restorable for 30 days)`, 'ok'); refreshAll(false, { full: true }); }
      catch (err) { toast(err.message, 'err'); e.target.disabled = false; e.target.textContent = 'Fix duplicates'; }
    } }, 'Fix duplicates') : null].filter(Boolean));
}

async function loadEvents(monthDate, force = false) {
  const mk = `${monthDate.getFullYear()}-${pad2(monthDate.getMonth() + 1)}`;
  if (rt.eventsLoaded[mk] && !force) return;
  if (!G.isSignedIn()) return;
  const from = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1), to = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1);
  const ids = S().settings.calendarIds?.length ? S().settings.calendarIds : ['primary'];
  const all = [];
  for (const id of ids) { try { all.push(...await G.listEvents(id, from, to)); } catch (e) { console.warn('cal', id, e.message); } }
  // clear month then fill
  for (const k of Object.keys(rt.events)) if (k.startsWith(mk)) delete rt.events[k];
  for (const ev of all) {
    if (ev.tag === 'shift' || ev.citrus === 'shift') continue; // the shift mirror (Opus's, or Citrus's old one)
    const k = keyOf(ev.start);
    (rt.events[k] ||= []).push(ev);
  }
  rt.eventsLoaded[mk] = true;
  cacheEvents();
}
function cacheEvents() {
  try { localStorage.setItem('mandarin.events', JSON.stringify(rt.events, (k, v) => v instanceof Date ? v.toISOString() : v)); } catch {}
}
function loadCachedEvents() {
  try {
    const raw = JSON.parse(localStorage.getItem('mandarin.events') || '{}');
    for (const [k, list] of Object.entries(raw)) rt.events[k] = list.map(e => ({ ...e, start: new Date(e.start), end: new Date(e.end) }));
  } catch {}
}

async function pullRotasFromDrive() {
  const files = await G.listRotaFiles(S().settings.driveFolder);
  const known = S().rotas;
  let added = 0;
  for (const f of files) {
    const already = Object.values(known).find(r => r.driveId === f.id && r.driveModified === f.modifiedTime);
    if (already) continue;
    const removedAt = S().deleted?.[`drive:${f.id}`];
    if (removedAt && removedAt >= Date.parse(f.modifiedTime)) continue;   // you removed this rota; only a newer version of the file brings it back
    try {
      const buf = await G.downloadRota(f);
      const rota = withHours(await settleMonth(serializeRota(await parseRotaFile(buf, f.name)), f.name, (force) => parseRotaFile(buf, f.name, force)), f.name);
      rota.driveId = f.id; rota.driveModified = f.modifiedTime;
      const prev = S().rotas[rota.id], diff = prev ? RC.diffRota(S(), prev, rota) : null;
      store.update(s => { const st = { ...s, rotas: { ...s.rotas, [rota.id]: rota } }; return diff ? RC.recordChanges(st, diff) : st; }, { silent: true });
      if (diff && (diff.total || diff.added.length || diff.removed.length)) toast(`${f.name} updated: ${RC.headline(diff)}`, 'ok');
      added++;
    } catch (e) { console.warn('rota parse failed', f.name, e.message); toast(`Could not read ${f.name}: ${e.message}`, 'err'); }
  }
  if (added) { toast(`Imported ${added} rota file${added > 1 ? 's' : ''} from Drive`, 'ok'); autoPickMe(); }
}

async function pushShiftsToCalendar() {
  const s = S();
  if (!s.me) return;
  let calId = s.settings.shiftCalendarId;
  if (!calId) { calId = await G.ensureCalendar('Opus Shifts'); store.update(x => ({ ...x, settings: { ...x.settings, shiftCalendarId: calId } }), { remote: false, silent: true }); }
  // month by month: every month with a GP rota or an overtime shift (also one whose last overtime shift was just removed), from last
  // month on: older months never change, and asking Google about each of them on every sync only cost time. Each event belongs to
  // the month it STARTS in (syncTaggedEvents), so the 1st is never deleted by the month before it.
  const oldest = keyOf(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)).slice(0, 7), months = new Set();
  for (const r of Object.values(s.rotas)) if (r.unitKind === 'gp') months.add(`${r.year}-${pad2(r.month)}`);
  for (const k of [...Object.keys(s.field || {}), ...Object.keys(s.deleted || {}).filter(x => x.startsWith('field:')).map(x => x.slice(6))]) if (/^\d{4}-\d\d-\d\d$/.test(k)) months.add(k.slice(0, 7));
  for (const mk of [...months].filter(x => x >= oldest).sort()) {
    const [y, mo] = mk.split('-').map(Number), from = new Date(y, mo - 1, 1), to = new Date(y, mo, 1), wanted = [];
    for (let date = from; date < to; date = addDays(date, 1)) {
      const info = dayInfo(s, date), w = info.mine?.shift.kind === 'work' && info.mine.rota.unitKind === 'gp' ? shiftWindow(date, info.mine.shift) : null;
      if (w) { const with_ = info.withMe.map(e => firstName(e.person.name)).join(', '); wanted.push({ title: `${info.mine.code} · ${info.mine.shift.label}`, start: w.start, end: w.end, location: info.mine.shift.site, description: with_ ? `With: ${with_}` : '', reminders: shiftAlarm() }); }
      const f = info.field; if (f?.window) wanted.push({ title: `${f.code} · ${f.shift.out || f.shift.label}`, start: f.window.start, end: f.window.end, location: [f.shift.place, f.shift.clinic].filter(Boolean).join(', '), description: '', reminders: shiftAlarm() });
    }
    await G.syncTaggedEvents(calId, 'shift', from, to, wanted);
  }
}

// Calendar writes that could not be sent are kept and retried on the next sync / when back online
/** → { how: 'cal', event } when Google has it, { how: 'queued' } when it waits in the outbox. quiet: the caller toasts once itself. */
async function calendarCreate(calendarId, payload, meta = {}, { quiet = false } = {}) {
  const queue = () => { queueOutbox({ type: 'create', calendarId, payload, meta }, { quiet }); return { how: 'queued', event: null }; };
  if (!rt.online || !G.isSignedIn()) return queue();
  try { return { how: 'cal', event: await G.createEvent(calendarId, payload) }; }
  catch (e) { if (e.network || /expired|not signed/i.test(e.message)) return queue(); throw e; }
}
const QUEUED_TXT = 'will reach your calendar when online';
function queueOutbox(op, { quiet = false } = {}) { store.update(s => ({ ...s, outbox: [...(s.outbox || []), { ...op, id: uid(), at: Date.now() }] }), { silent: true, remote: false }); if (!quiet) toast(`Saved — ${QUEUED_TXT}`); }
let flushing = null;
function flushOutbox() { if (!flushing) flushing = flushOutboxOnce().finally(() => { flushing = null; }); return flushing; }
async function flushOutboxOnce() {
  const ops = S().outbox || []; if (!ops.length || !G.isSignedIn() || !rt.online) return;
  const done = new Set();
  for (const op of ops) {
    try {
      if (op.type === 'create') {
        // a create whose answer was lost may already be in the calendar: look for it by its key before sending it again
        const payload = { ...op.payload, start: new Date(op.payload.start), end: new Date(op.payload.end), key: op.id };
        let ev = op.tried ? await G.findEventByKey(op.calendarId, op.id, addDays(payload.start, -1), addDays(payload.end, 1)).catch(() => null) : null;
        if (!ev) { store.update(s => ({ ...s, outbox: (s.outbox || []).map(o => o.id === op.id ? { ...o, tried: true } : o) }), { silent: true, remote: false }); ev = await G.createEvent(op.calendarId, payload); }
      } else if (op.type === 'delete') await G.deleteEvent(op.calendarId, op.eventId);
      done.add(op.id);
    } catch (e) {
      if (e.status && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429) done.add(op.id);   // rejected for good: don't retry forever
    }
  }
  // remove only what was sent — anything queued during the flush stays
  store.update(s => ({ ...s, outbox: (s.outbox || []).filter(op => !done.has(op.id)) }), { silent: true, remote: false });
}

// Who "me" is decides every shift Opus calls yours, so it is never guessed (an early version guessed it from a name, beta T10-01):
// after the first import Opus asks, and keeps the answer.
function autoPickMe() {
  if (S().me || !mePeople().length || topSheet()?.querySelector('.me-pick')) return;
  mePicker({ first: true });
}
/** Everyone who can be "me": people in the doctor rotas (GP, FSED, specialists), grouped by unit. Nurses' rows don't drive shifts, so they're left out. */
function mePeople() {
  const order = ['gp', 'fsed', 'uv', 'lv'];
  return allPeople(S()).filter(p => p.units.some(u => order.includes(u))).map(p => ({ ...p, unit: order.find(u => p.units.includes(u)) }))
    .sort((a, b) => order.indexOf(a.unit) - order.indexOf(b.unit) || a.name.localeCompare(b.name));
}
function setMe(p) {
  store.update(s => ({ ...s, me: p ? { name: p.name, id: p.id || '' } : null }));
  render();
  if (p) toast(`Hi ${firstName(p.name)}: Today now shows your shifts`, 'ok');
}
/** "Which one is you?": a searchable list of the rota rows, grouped by unit. */
function mePicker({ first = false } = {}) {
  const s = S(), all = mePeople(); if (!all.length) { toast('Import a rota first'); return; }
  const q = h('input', { type: 'search', placeholder: 'Type your name or staff ID', 'aria-label': 'Search the rota for your name', autocomplete: 'off', 'data-nodirty': '' });
  const list = h('div', { class: 'me-list', role: 'list' });
  const paint = () => {
    const t = q.value.trim().toLowerCase(), hits = all.filter(p => !t || p.name.toLowerCase().includes(t) || String(p.id || '').includes(t) || (p.title || '').toLowerCase().includes(t));
    const groups = {}; for (const p of hits) (groups[p.unit] ||= []).push(p);
    list.replaceChildren(...Object.entries(groups).flatMap(([u, ps]) => [h('div', { class: 'me-unit tiny dim' }, `${UNIT_LABEL[u] || u} · ${ps.length}`),
      ...ps.map(p => h('button', { class: `me-row ${isMe(s, p) ? 'sel' : ''}`, role: 'listitem', onClick: () => { topSheet()?.remove(); setMe(p); } },
        h('span', { class: 'av' }, initials(p.name)), h('span', { class: 'grow' }, h('b', {}, p.name), h('small', {}, [p.title, p.id ? `ID ${p.id}` : ''].filter(Boolean).join(' · '))), isMe(s, p) ? h('span', { class: 'chip sel' }, 'you') : null))]),
      hits.length ? null : h('div', { class: 'muted small', style: { padding: '10px 2px' } }, 'Nobody by that name in the loaded rotas.'));
  };
  q.addEventListener('input', paint); paint();
  sheet(h('div', { class: 'me-pick' }, h('h2', {}, 'Which one is you?'),
    h('p', { class: 'small muted' }, first ? 'Opus needs to know your row before it can show your shifts. Pick it once and it stays picked.' : 'The row Opus treats as yours, in every rota.'),
    q, list,
    h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn ghost grow', onClick: () => topSheet()?.remove() }, first ? 'Later' : 'Close'), s.me && !first ? h('button', { class: 'btn ghost danger', onClick: () => { topSheet()?.remove(); setMe(null); } }, 'Not me: clear') : null)));
}
/** You're set as someone the month's GP rota doesn't have (new staff ID, typo). A row with exactly your name is offered back. */
function meMissing(info) {
  const s = S(); if (!s.me || info.mine || !TM.hasGpRota(info)) return null;
  const gp = info.rotas.find(r => r.unitKind === 'gp'), nm = String(s.me.name || '').toLowerCase(), twin = gp.people.find(p => p.name.toLowerCase() === nm);
  return { gp, twin };
}

// ---------------- import ----------------
/**
 * A schedule whose weekdays don't match its own "Month & Year" cell. The usual cause is next month's schedule made from this
 * month's file with the cell left as it was: read as written, it would replace the month you already have. So when the stated
 * month is already loaded and the weekdays are exactly next month's, it is read as next month and says so. Anything else is
 * imported as before, with the warning. read(force) parses the file again as that month. → the rota to store.
 */
async function settleMonth(rota, name, read) {
  if (rota.weekdayOk) return rota;
  const nx = new Date(rota.year, rota.month, 1), w1 = String(rota.weekday1 || '').toLowerCase();
  if (rota.unitKind !== 'nurse' && S().rotas[rota.id] && w1 && DAY_SHORT[nx.getDay()].toLowerCase() === w1) {
    try {
      const moved = serializeRota(await read({ year: nx.getFullYear(), month: nx.getMonth() + 1 }));
      if (moved.weekdayOk) { toast(`${name}: its month cell still says ${MONTHS[rota.month - 1]} ${rota.year}, but the weekdays are ${MONTHS[nx.getMonth()]}’s. Read as ${MONTHS[nx.getMonth()]} ${nx.getFullYear()}; your ${MONTHS[rota.month - 1]} is untouched.`, 'ok', { ms: 9000 }); return { ...moved, monthFrom: 'weekdays' }; }
    } catch (e) { console.warn('month fix', e); }
  }
  toast(`${name}: the weekdays don't match ${MONTHS[rota.month - 1]} ${rota.year} — check the month cell`, 'err');
  return rota;
}
/** One month of your overtime, replaced by these days ({dayNumber: code}, null: leave yours alone); guide: codes the sheet explains itself;
 *  team: the days of people on your rota (fieldteam.js); from…to: the days the sheet showed. → how many shifts of yours */
function saveFieldMonth(ym, days, guide = {}, team = null, { from = 1, to = 31 } = {}) {
  const pre = `${ym.year}-${pad2(ym.month)}-`, n = Object.keys(days || {}).length;
  store.update(s => {
    let x = s; if (days) for (const k of Object.keys(s.field || {})) if (k.startsWith(pre) && +k.slice(8) >= from && +k.slice(8) <= to) x = FM.set(x, k, '');
    if (team) x = FT.put(x, ym, team, { from, to });
    for (const [d, code] of Object.entries(days || {})) if (+d <= new Date(ym.year, ym.month, 0).getDate()) x = FM.set(x, `${pre}${pad2(+d)}`, code);
    const known = Object.fromEntries(FM.guide({}).map(g => [g.code.toUpperCase(), g])), learned = { ...(s.settings.fieldGuide || {}) };
    for (const [code, g] of Object.entries(guide || {})) { const b = known[code.toUpperCase()]; if (!b || b.start !== g.start || b.end !== g.end) learned[code] = g; }
    return Object.keys(learned).length ? { ...x, settings: { ...x.settings, fieldGuide: learned } } : x;
  });
  return n;
}
/** Save a checked overtime month and say what came in. */
function saveField(f, guide = {}) {
  const n = saveFieldMonth(f, f.days, guide, f.team, f), k = Object.values(f.team || {}).filter(d => Object.keys(d).length).length, M = MONTHS[f.month - 1];
  toast([f.days ? (n ? `Overtime: ${n} shift${n === 1 ? '' : 's'} of yours in ${M}` : `No overtime of yours in ${M}`) : `Overtime for ${M}`, k ? ` and ${k} ${k === 1 ? 'person' : 'people'} from your rota` : ''].join(''), 'ok', { ms: 6000 });
}
/**
 * A field medicine (overtime) schedule: your own line (found by your ID, else your full name) and the days of people who are on your
 * rota; the sheet's other people, IDs and phone numbers are never stored, and the file is not copied to Drive. Its days replace that month's overtime
 * shifts; codes its own guide adds or changes are learned. → true when the file was one (false: not a field schedule).
 */
async function importFieldSheet(buf, name) {
  let grids; try { grids = await fileGrids(buf); } catch { return false; }
  const grid = grids.find(FM.isFieldGrid); if (!grid) return false;
  const r = FM.readMyRow(grid, S().me); if (r.error) throw new Error(r.error);
  let ym = null; for (const row of grid.slice(0, 12)) { for (const v of row || []) { if (typeof v === 'string' && v.length < 40 && (ym = monthFromText(v))) break; } if (ym) break; }
  ym = ym || monthFromText(name); if (!ym) throw new Error('Could not tell which month this field schedule is for: put the month in the file name, like “2027-01 field medicine.xlsx”');
  const meId = String(S().me?.id || ''), got = FT.matchAll(FT.linesOf(grid, r.cols).filter(l => !(meId && l.id === meId)), FT.rotaPeople(S(), ym));
  const f = await PHO.confirmField({ ...ym, days: r.days, from: 1, to: r.daysInMonth, team: got.people }, got.ask); if (!f) { toast('Nothing was saved'); return true; }
  saveField(f, r.guide); return true;
}
const isPdf = (f) => /\.pdf$/i.test(f.name || '') || f.type === 'application/pdf';
/** A rota read from a PDF replaces the stored one for that unit and month. A PDF's text has no cell outlines, so the MCI marks
 *  are carried over for every day whose code did not change; it also keeps the link to the Excel copy on Drive, so that older
 *  copy is not pulled back over this newer one. A PDF that reads far fewer people than the stored rota is refused. */
function fromPdfOver(rota, prev) {
  if (!prev) return rota;
  if (rota.people.length < prev.people.length * 0.6) throw new Error(`only ${rota.people.length} of ${prev.people.length} people could be read from this PDF, so nothing was changed. Import the Excel file instead`);
  const key = (p) => p.id || p.name.toLowerCase(), old = new Map(prev.people.map(p => [key(p), p]));
  const people = rota.people.map(p => { const o = old.get(key(p)); if (!o?.flags) return p; const flags = { ...p.flags }; for (const [d, v] of Object.entries(o.flags)) if (o.days?.[d] && o.days[d] === p.days?.[d]) flags[d] = v; return { ...p, flags }; });
  return { ...rota, people, ...(prev.driveId ? { driveId: prev.driveId, driveModified: prev.driveModified } : {}) };
}
/** Hours for a schedule that came without its code table (rota-parser.js borrowLegend), said in one line. */
function withHours(rota, name) {
  const b = borrowLegend(rota, Object.values(S().rotas));
  if (b.borrowed.length) toast(`${name} came without shift hours: ${b.borrowed.slice(0, 6).join(', ')} use the hours of ${MONTHS[b.from.month - 1]}. Check one shift.`, 'ok', { ms: 9000 });
  else if (b.missing.length > 2) toast(`${name} has no hours for ${b.missing.slice(0, 5).join(', ')}, so those shifts have no times. The Excel file usually has them.`, 'err', { ms: 9000 });
  return b.rota;
}
async function importFiles(fileList) {
  let ok = 0, ot = 0; const briefs = [], stored = [], fresh = [];
  const pics = [...fileList].filter(PHO.isPicture), todo = [...fileList].filter(f => !pics.includes(f)); if (pics.length) todo.push(pics);   // pictures picked together may be parts of one sheet
  for (const f0 of todo) {
    let kitBuf = null; const many = Array.isArray(f0) ? f0 : null, f = many ? many[0] : f0;
    try {
      const buf = many ? null : await f.arrayBuffer(), pdf = !many && isPdf(f);
      if (pdf) { kitBuf = buf.slice(0); if (await KU.takePdf(kitBuf, f.name)) { ot++; continue; } }   // an on-call list for the shift kit
      const read = pdf ? parseRotaPdf : parseRotaFile; let pic = !!many, rota = null; const rotasIn = [];
      if (!pdf && !pic && await importFieldSheet(buf, f.name)) { ot++; continue; }
      if (!pic) try { rota = await settleMonth(serializeRota(await read(buf, f.name)), f.name, (force) => read(buf, f.name, force)); } catch (e) { if (!pdf || e.code !== 'scan') throw e; pic = true; }
      if (pic) {   // a screenshot, a photo or a scanned PDF: read from its pixels and checked by you before it is kept
        const got = await PHO.importPictures(many || [f], pdf ? buf : null); if (!got.length) { toast('Nothing was saved'); continue; }
        for (const g of got) { if (g.field) { saveField(g.field); ot++; } else { if (g.me) store.update(s => ({ ...s, me: g.me }), { silent: true }); rotasIn.push(g.rota); } }
      } else rotasIn.push(rota);
      for (let rota of rotasIn) {
      rota = withHours(rota, f.name);
      const prev = S().rotas[rota.id];
      if (pic) ; else if (pdf) rota = fromPdfOver(rota, prev); else stored.push({ f, rota });
      const diff = prev ? RC.diffRota(S(), prev, rota) : null;
      store.update(s => { const deleted = { ...(s.deleted || {}) }; delete deleted[`rota:${rota.id}`]; const st = { ...s, rotas: { ...s.rotas, [rota.id]: rota }, deleted }; return diff ? RC.recordChanges(st, diff) : st; }, { silent: true });
      if (diff) briefs.push(diff.rotaId); else if (rota.unitKind !== 'nurse') fresh.push(rota);
      ok++;
      }
    } catch (e) { if (!(kitBuf && KU.offerKeep(kitBuf, f.name, e.message))) toast(`${f.name}: ${e.message}`, 'err'); }
  }
  // the calendar opens on the month that just came in, and a new month says at once what it means for you
  const land = fresh.find(r => (r.people || []).some(p => isMe(S(), p))) || (stored[0] && stored[0].rota); if (land) rt.rotaMonth = new Date(land.year, land.month - 1, 1);
  if (ok) { toast(`Imported ${ok} rota${ok > 1 ? 's' : ''}`, 'ok'); autoPickMe(); render(); if (S().me && fresh.includes(land) && (land.people || []).some(p => isMe(S(), p)) && !briefs.length) newMonthSheet(land.year, land.month); }
  else if (ot) render();
  if (briefs.length) { const list = RC.unseen(S()).filter(d => briefs.includes(d.rotaId)); if (list.length) CHU.briefSheet(list); else toast('Same schedule as before: nothing changed', 'ok'); }
  if (ok && G.isSignedIn() && rt.online) uploadRotas(stored).catch(e => console.warn('rota upload', e.message));
}
// Rotas imported on this device go to Drive › My Apps › Rotas too, named "YYYY-MM Unit.xlsx", so every device and app gets them
/** A month that was not there before: your shifts in one glance, the first one, and anything that clashes with your overtime. */
function newMonthSheet(y, mo) {
  const s = S(), sum = monthSummary(s, y, mo), days = new Date(y, mo, 0).getDate(), runs = []; let first = null, run = 0; const clashes = [];
  for (let d = 1; d <= days; d++) {
    const date = new Date(y, mo - 1, d), md = myDay(s, date), t = md.today; if (t && !t.field && !first) first = { date, t };
    if (t || md.noHours) { run++; runs[runs.length - (run > 1 ? 1 : 0)] = { n: run, end: date }; } else run = 0;
    if (md.er && md.field) clashes.push(FM.clash(md.er, md.field) ? `${fmtDateShort(date)}: ${FM.clash(md.er, md.field)}` : `${fmtDateShort(date)}: ${shiftName(md.er.code, md.er.shift)} and overtime at ${zoneOf(md.field.shift).name} on the same day.`);
  }
  const long = runs.sort((a, b) => b.n - a.n)[0], M1 = MONTHS[mo - 1];
  const { close } = sheet([h('h2', {}, `${M1} is in`), h('p', { class: 'small muted' }, first ? `First shift: ${DAY_NAMES[first.date.getDay()]} ${fmtDate(first.date)}, ${shiftText(first.t.shift)}.` : 'No shifts for you in this rota.'),
    h('div', { class: 'lw-stats' }, stat(sum.work, sum.work === 1 ? 'shift' : 'shifts'), stat(sum.nights, sum.nights === 1 ? 'night' : 'nights'), stat(`${sum.hours}h`, 'hours'), stat(sum.off, 'days off'), long ? stat(long.n, 'longest run') : null, long && long.n > 1 ? stat(fmtDateShort(addDays(long.end, 1 - long.n)).replace(/^\w+ /, ''), 'run starts') : null),
    ...clashes.map(c => h('div', { class: 'small late', style: { marginTop: '8px' } }, c)),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { close(); show('calendar'); } }, 'See the month'), h('button', { class: 'btn grow', onClick: () => XU.shareImage(y, mo) }, ico('image'), 'Share image'))]);
}
/** stored: [{ f, rota }] as importFiles kept them (the month a file was read as names its Drive copy, never a second guess). */
async function uploadRotas(stored) {
  const existing = await G.listRotaFiles(S().settings.driveFolder);
  let up = 0;
  for (const { f, rota } of stored) {
    if (!S().rotas[rota.id]) continue;
    const name = `${rota.year}-${pad2(rota.month)} ${({ gp: 'GP rota', fsed: 'FSED', uv: 'Upper Village', lv: 'Lower Village', nurse: 'Nurses' })[rota.unitKind] || rota.unit}.xlsx`;
    const same = existing.find(x => x.name === name || x.name === f.name);
    if (same && +same.size === f.size) continue;   // already there
    const r = await G.uploadRota(S().settings.driveFolder, name, f, same?.id);
    store.update(s => ({ ...s, rotas: { ...s.rotas, [rota.id]: { ...s.rotas[rota.id], driveId: r.id, driveModified: r.modifiedTime } } }), { silent: true });
    up++;
  }
  if (up) toast(`Saved ${up} rota file${up > 1 ? 's' : ''} to Drive › ${S().settings.driveFolder} › Rotas`, 'ok');
}

function importButton(label = 'Import rota files') {
  const input = h('input', { type: 'file', accept: '.xlsx,.pdf,application/pdf,image/*', multiple: true, style: { display: 'none' }, onChange: (e) => importFiles([...e.target.files]) });
  return h('span', {}, input, h('button', { class: 'btn', onClick: () => input.click() }, ico('file'), label));
}

// ---------------- sheets (bottom modals) ----------------
// Each sheet is a modal dialog: focus moves in and is trapped, Escape / Back close the TOP sheet only, focus returns to what opened it,
// and the page behind stops scrolling. Sheets are also removed directly (`.sheet-bg` .remove()) all over the app, so the
// bookkeeping (focus, scroll lock, history) runs from a MutationObserver instead of from close().
const sheetOpeners = new WeakMap();
// the search box counts as a sheet: Back closes it and Tab stays in it (T6-02, T6-10)
const topSheet = () => [...document.querySelectorAll('.sheet-bg, body > .search')].pop() || null;
function sheet(content) {
  const opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  const bg = h('div', { class: 'sheet-bg', onClick: (e) => { if (e.target === bg) close(); } });
  // a visible ✕: on a desktop or an Arcade screen nothing said that the backdrop closes the sheet (beta T02-08); it warns like Escape
  const x = h('button', { class: 'sheet-x', type: 'button', 'aria-label': 'Close', title: 'Close (Esc)', onClick: () => { if (topSheet() === bg) closeTopSheet(); else close(); } }, '✕');
  const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, h('div', { class: 'handle' }), x, ...[content].flat());
  const title = box.querySelector('h2'); if (title) { title.id ||= 'sh-' + uid(); box.setAttribute('aria-labelledby', title.id); } else box.setAttribute('aria-label', 'Details');
  // remember typed edits, so Escape asks before throwing them away
  box.addEventListener('input', (e) => { if (e.target.matches?.('textarea, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=search]):not([type=file]):not([data-nodirty])')) bg.dataset.dirty = '1'; });
  bg.append(box); document.body.append(bg); sheetOpeners.set(bg, opener); giveBack(box);
  const close = () => bg.remove();
  // focus the first field (or the dialog itself) without scrolling the page; a sheet that already put focus inside keeps it
  queueMicrotask(() => { if (!bg.isConnected || box.contains(document.activeElement)) return; const f = box.querySelector('input:not([type=hidden]):not([type=file]), textarea, select'); (f && !matchMedia('(hover: none)').matches ? f : box).focus({ preventScroll: true }); });
  return { close, box };
}
/** A short menu in a sheet: what a hold or a right click opens (2.23). Each row is a big button or a link; a row closes the menu first. */
function menuSheet(title, sub, items) {
  const list = items.filter(Boolean); let ref = null;
  const row = (it) => { const kids = [h('span', { class: 'menu-ic' }, ico(it.icon || 'open', 20)), h('span', { class: 'grow' }, h('b', {}, it.label), it.meta ? h('small', {}, it.meta) : null)];
    return it.href ? h('a', { class: 'menu-row', href: it.href, target: /^tel:/.test(it.href) ? undefined : '_blank', rel: 'noopener', onClick: () => ref.close() }, ...kids) : h('button', { class: 'menu-row', type: 'button', onClick: () => { ref.close(); it.run(); } }, ...kids); };
  ref = sheet([h('h2', {}, title), sub ? h('div', { class: 'small muted' }, sub) : null, h('div', { class: 'menu-rows' }, ...list.map(row))]);
  ref.box.classList.add('menu-sheet'); return ref;
}
/** Hold a day (or right click it): the things its day sheet offers, one press each. A plain press still opens the day sheet. */
function dayMenu(date) {
  const s = S(), k = keyOf(date), info = dayInfo(s, date), md = myDay(s, date), known = !!info.mine, past = k < keyOf(new Date()), field = s.field?.[k], ended = md.today && md.today.window && md.today.window.end <= new Date();
  rt.rotaSel = date;
  menuSheet(`${DAY_NAMES[date.getDay()]} ${fmtDate(date)}`, info.mine?.shift.kind === 'work' ? (info.mine.shift.hours ? shiftText(info.mine.shift) : info.mine.shift.label) : md.field ? `Overtime · ${zoneOf(md.field.shift).name}` : known ? (info.mine.shift.label || 'Off') : '', [
    { icon: 'people', label: 'Who’s on', meta: 'the whole day', run: () => daySheet(date) },
    known ? { icon: 'swap', label: info.mine?.swap ? 'Edit correction' : 'Swap or correct this day', run: () => swapSheet(date) } : null,
    known && !past && info.mine?.shift.kind === 'work' ? { icon: 'search', label: 'Who could cover?', run: () => swapHelper(date) } : null,
    s.me && overtimeOn() ? { icon: 'plus', label: field ? 'Edit overtime' : 'Overtime shift', run: () => fieldSheet(date) } : null,
    ended ? { icon: 'note', label: s.shiftLog?.[k] ? 'Edit the shift note' : 'Counts and a note', run: () => DU.logSheet(k) } : null,
    ATU.offered(k) ? { icon: 'clock', label: 'Arrival and swipes', meta: ATU.line(k) || 'real times, a missed swipe', run: () => ATU.open(k) } : null,
    fb() ? about({ kind: 'day', id: k, title: `${DAY_NAMES[date.getDay()]} ${fmtDate(date)}` }) : null,
  ]);
}
const held = (el, date) => { onHold(el, () => dayMenu(date)); return el; };
const heldPerson = (p, el) => { onHold(el, () => personMenu(p)); return el; };
/** Hold a colleague (or right click): call, WhatsApp, their month. `more` adds rows of the screen it was opened on. */
function personMenu(p, more = []) {
  const key = personKeyOf(p), r = DIR.reach(key, p.mobile);
  menuSheet(p.name, p.title || '', [
    r.tel ? { icon: 'phone', label: 'Call', href: r.tel } : null,
    r.wa ? { icon: 'chat', label: 'WhatsApp', href: r.wa } : null,
    { icon: 'calendar', label: 'Their month', meta: 'card, shifts and days with you', run: () => personSheet(p) },
    ...more,
    !r.tel && !r.wa ? { icon: 'plus', label: 'Add a number', run: () => PU.contactSheet(p, key) } : null,
    fb() ? about({ kind: 'colleague', title: p.name, hush: true }) : null,
  ]);
}
/** Escape: close the top sheet; with unsaved typing, the first Escape only warns. */
function closeTopSheet() {
  const bg = topSheet(); if (!bg) return false;
  if (bg.dataset.dirty && !bg.dataset.warned) { bg.dataset.warned = '1'; toast('Unsaved changes: press Esc again to discard'); setTimeout(() => { delete bg.dataset.warned; }, 4000); return true; }
  bg.remove(); return true;
}
/** "?" — every keyboard shortcut in one place (beta T09-24). */
function shortcutsSheet() {
  const rows = [['1 – 6', 'Today, Calendar, Team, Nurses, Month, Career (in your tab order)'], [',', 'Settings'], ['/', 'Search people, days, codes'], ['t', 'Open today in the day sheet'], ['↑ ↓ Enter', 'move through search results and open one'], ['r', 'Sync with Google now'], ['Esc', 'close the top sheet or the search'], ['?', 'this list']];
  sheet([h('h2', {}, 'Keyboard shortcuts'), h('div', { class: 'kv keys' }, rows.flatMap(([k, v]) => [h('kbd', {}, k), h('span', {}, v)]))]);
}
// Back button closes the top sheet: one history entry guards all open sheets.
let sheetGuard = false, sheetSelfBack = false, lastSheetClose = 0;
// the second tap of a double-tap on Save lands on whatever was under the sheet (the bottom tabs): swallow it (T4-10)
document.addEventListener('click', (e) => { if (Date.now() - lastSheetClose < 280 && !e.target.closest?.('.sheet, .toast')) { e.preventDefault(); e.stopPropagation(); } }, true);
function watchSheets() {
  new MutationObserver((muts) => {
    const removed = muts.flatMap(m => [...m.removedNodes]).filter(n => n.classList?.contains('sheet-bg') || n.classList?.contains('search')), open = document.querySelectorAll('.sheet-bg, body > .search').length;
    if (removed.length) lastSheetClose = Date.now();
    document.documentElement.classList.toggle('sheet-open', open > 0);
    for (const bg of removed) { const o = sheetOpeners.get(bg); if (o?.isConnected && !topSheet()) o.focus({ preventScroll: true }); }
    // the calendar's selected-day ring belongs to the open day sheet; it goes when the sheet does (beta T02-27)
    if (removed.some(bg => bg.dataset.daySheet) && !document.querySelector('.sheet-bg[data-day-sheet]')) { rt.rotaSel = null; document.querySelectorAll('.cal .day.sel').forEach(c => c.classList.remove('sel')); }
    if (open && !sheetGuard) { history.pushState({ mSheet: 1 }, '', location.href); sheetGuard = true; }
    else if (!open && sheetGuard && !sheetSelfBack && history.state?.mSheet) { sheetSelfBack = true; history.back(); }
  }).observe(document.body, { childList: true });
  addEventListener('popstate', () => {
    if (sheetSelfBack) { sheetSelfBack = false; sheetGuard = false; if (topSheet()) { history.pushState({ mSheet: 1 }, '', location.href); sheetGuard = true; } return; }
    sheetGuard = false; const bg = topSheet(); if (bg) { bg.remove(); if (topSheet()) { history.pushState({ mSheet: 1 }, '', location.href); sheetGuard = true; } return; }
    const v = history.state?.mView || location.hash.slice(1); if (v && v !== rt.view && (v === 'nurses' || VIEWS.includes(OLD[v] || v))) show(v, { pop: true });   // Back between tabs
  });
  // keep Tab inside the top sheet
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return; const bg = topSheet(); if (!bg) return;
    const f = [...bg.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null || x === document.activeElement);
    if (!f.length) { e.preventDefault(); return; }
    const i = f.indexOf(document.activeElement);
    if (!bg.contains(document.activeElement) || (e.shiftKey && i <= 0) || (!e.shiftKey && i === f.length - 1)) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
  });
}
// ---------------- the hub: what Opus reads from other apps, and what it publishes ----------------
const NOTES_FILE = 'work-notes.json';   // work notes from Claude, the same way: a file of its own beside the inbox, taken only on a tap
const KIT_FILE = 'shift-kit.json';   // a shift kit from Claude, beside its inbox (its own file, so no other app mistakes it for a task)
const HUB_KEY = 'mandarin.hub';   // last copies of the files read from other apps (this device only)
function loadHubCache() { try { const j = JSON.parse(localStorage.getItem(HUB_KEY) || 'null'); if (j && typeof j === 'object') rt.hub = { ...rt.hub, ...j }; } catch {} }
function saveHubCache() { try { localStorage.setItem(HUB_KEY, JSON.stringify(rt.hub)); } catch {} }
loadHubCache();
/** Read the Claude inbox, Citrus's plan, and the contact cards (Clementine's, else Citrus's). Read only: never written back. */
async function syncHub({ full = false } = {}) {
  const root = S().settings.driveFolder;
  const [claude, plan] = await Promise.all([G.readOtherFile(root, 'claude', 'status.json').catch(() => null), G.readOtherFile(root, 'citrus', 'plan.json').catch(() => null)]);
  const kit = await G.readOtherFile(root, 'claude', KIT_FILE).catch(() => undefined); if (kit !== undefined) rt.hub.kit = kit && KU.offer(kit.data) ? kit.data : null;   // kept only while it waits for you
  const wn = await G.readOtherFile(root, 'claude', NOTES_FILE).catch(() => undefined); if (wn !== undefined) rt.hub.wnotes = wn && WN.offer(wn.data) ? wn.data : null;   // kept only while it waits for you
  const pf = await G.readOtherFile(root, 'citrus', JL.FACTS_FILE).catch(() => undefined); if (pf !== undefined) rt.hub.facts = JL.cleanFacts(pf?.data) || [];   // small facts you kept about people
  // what he typed in Citrus for Opus (outbox.js): he confirmed it there, so it is saved here without asking, once
  { const ob = await G.readOtherFile(root, 'citrus', OB.FILE).catch(() => undefined); if (ob !== undefined) { const items = OB.readFile(ob?.data) || []; if (OBU.arrive(items)) publishSoon(); } }
  rt.hub.claude = claude?.data || null; rt.hub.citrusPlan = plan?.data || null; rt.hub.at = Date.now();
  if ((claude?.data || plan?.data) && !S().settings.family) store.update(x => ({ ...x, settings: { ...x.settings, family: true } }));
  // the first time, or twice a day: take over the work parts of Citrus (once), and refresh the read-only contact cards
  if (full || !S().migrated || Date.now() - DIR.syncedAt() > 12 * 3600000) {
    const clem = (await G.readOtherFile(root, 'clementine', 'contacts.json').catch(() => null)) || (await G.readOtherFile(root, 'clementine', 'state.json').catch(() => null));
    const citrus = clem ? null : await G.readOtherFile(root, 'citrus', 'state.json').catch(() => null);
    if (clem?.data) DIR.ingest(clem.data, 'clementine'); else if (citrus?.data) DIR.ingest(citrus.data, 'citrus');
    if (!S().migrated && citrus?.data) offerMigration(citrus.data, 'Citrus on Drive');
  }
  saveHubCache();
}
/** A link from Citrus arrived. When signed in, Citrus's own file is read once more: an id that stands there was confirmed by him. */
async function takeFromCitrus(item) {
  if (!item || OB.known(S(), item.id)) return OBU.takeLink(item);
  let inFile = false;   // the same id with the same words: a link that borrows an id but carries other words still waits for a tap
  if (family() && G.isSignedIn() && rt.online) { try { const ob = await G.readOtherFile(S().settings.driveFolder, 'citrus', OB.FILE); inFile = (OB.readFile(ob?.data) || []).some(x => x.id === item.id && x.date === item.date && x.text === item.text && (x.mood || 0) === (item.mood || 0)); } catch {} }
  OBU.takeLink(item, { inFile }); if (inFile) publishSoon();
}
/** Proposals waiting for Opus: postings, swaps and nurse notes from the Claude inbox. */
function inboxItems() { return IN.pending(S(), rt.hub.claude ? { claude: rt.hub.claude } : {}, new Date()); }
const kitOffer = () => { if (alone()) return null; try { return KU.offer(rt.hub.kit); } catch { return null; } };
const notesOffer = () => { if (alone()) return null; try { return WN.offer(rt.hub.wnotes); } catch { return null; } };
const notesDone = (fn) => { const o = notesOffer(); if (!o) return; rt.hub.wnotes = null; saveHubCache(); fn(o.pack); };
const kitDone = (fn) => { const o = kitOffer(); if (!o) return; rt.hub.kit = null; saveHubCache(); fn(o.pack); };
function acceptInbox(p, confirmed = false) {
  // a swap changes your shift: say what changes first, warn about an unknown colleague, and keep an Undo (beta T1-18)
  if (p.item.type === 'swap' && !confirmed) {
    const v = IN.checkSwap(S(), p.item); if (v.error) return toast(v.error, 'err');
    const d = fromKey(p.item.date), { close } = sheet([h('h2', {}, `Apply this swap on ${DAY_NAMES[d.getDay()]} ${fmtDate(d)}?`),
      h('div', { class: 'kv' }, h('b', {}, 'Rota'), h('span', {}, v.before), h('b', {}, 'Becomes'), h('span', {}, v.after), p.item.with ? h('b', {}, 'With') : null, p.item.with ? h('span', {}, p.item.with) : null),
      v.withKnown ? null : h('div', { class: 'small late', style: { margin: '8px 0' } }, `${p.item.with} is not in the rota: check the name.`),
      p.item.note ? h('div', { class: 'small muted', style: { margin: '6px 0' } }, p.item.note) : null,
      h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { close(); acceptInbox(p, true); } }, 'Apply swap'), h('button', { class: 'btn ghost', onClick: () => close() }, 'Not now'))]);
    return;
  }
  const before = S(), res = IN.accept(before, p); if (res.error) return toast(res.error, 'err');
  store.update(() => res.state);
  const touched = (coll) => [...new Set([...Object.keys(before[coll] || {}), ...Object.keys(res.state[coll] || {})])].filter(k => before[coll]?.[k] !== res.state[coll]?.[k]);
  const undo = { action: { label: 'Undo', run: () => store.update(s => { let x = s; for (const [coll, pre] of [['swaps', 'swap'], ['posts', 'post'], ['field', 'field']]) for (const k of touched(coll)) x = store.revert(x, coll, pre, k, before[coll]?.[k]); const log = { ...(x.inboxLog || {}) }; delete log[p.ref]; return { ...x, inboxLog: log, settings: p.item.type === 'nurse' ? before.settings : x.settings }; }) } };
  if (p.item.type === 'posting') toast(`${res.placed} posting${res.placed === 1 ? '' : 's'} saved as heard${p.item.from ? ` from ${p.item.from}` : ''}${res.missed?.length ? ` · not matched: ${res.missed.join(', ')}` : ''}`, res.missed?.length ? 'err' : 'ok', undo);
  else if (p.item.type === 'nurse' && res.missed) { const ref = p.ref; toast(`No single nurse matches "${p.item.nurse}" on your nurse sheets`, 'err', { action: { label: 'Dismiss', run: () => { store.update(x => IN.dismiss(x, ref)); render(); } } }); }   // T5-11: no loop of the same error
  else if (p.item.type === 'nurse') toast(res.missed ? `No single nurse matches "${p.item.nurse}" on your nurse sheets` : `${res.name}: ${p.item.canLead ? 'can be team leader' : 'no longer marked as a possible leader'}`, res.missed ? 'err' : 'ok');
  else if (p.item.type === 'swap') toast(`Swap saved for ${fmtDate(fromKey(p.item.date))}${p.item.with ? ` with ${p.item.with}` : ''}`, 'ok', undo);
  else if (p.item.type === 'field') toast(`${res.placed} overtime shift${res.placed === 1 ? '' : 's'} added`, 'ok', undo);
}
/** Blocks Citrus planned for a day, in minutes from midnight, for the dial and the day sheet. */
function citrusBlocks(d) {
  const p = rt.hub.citrusPlan, day = p?.days?.[keyOf(d)]; if (!day) return [];
  const toMin = (t) => { const m = /^(\d\d):(\d\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : NaN; };
  return (day.blocks || []).filter(b => b && b.status === 'accepted' && b.app !== 'mandarin').map(b => ({ title: String(b.title || '').slice(0, 60), start: toMin(b.start), end: toMin(b.end), app: String(b.app || '') })).filter(b => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > b.start);
}

// Citrus's work data, taken over once: shown first, applied on a tap (nothing is written without one)
let migrationOffered = false;
function offerMigration(citrus, source) {
  const { counts } = MIG.workPart(citrus); if (!Object.values(counts).some(n => n > 0)) { if (source !== 'Citrus on Drive') toast(`Nothing work-related in ${source}`); return; } if (migrationOffered) return;
  migrationOffered = true;
  setTimeout(() => {
    const { close } = sheet([h('h2', {}, 'Bring your work over from Citrus?'),
      h('p', { class: 'small' }, `Found in ${source}: ${MIG.describe(counts)}.`),
      h('p', { class: 'small muted' }, 'Opus copies them and owns them from now on. Citrus keeps its own copy until it hands work over completely; nothing is deleted there. Anything you already changed here is kept: for each item the newest edit wins.'),
      h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { close(); runMigration(citrus, source); } }, 'Bring it over'), h('button', { class: 'btn ghost', onClick: () => { close(); store.update(s => ({ ...s, migrated: { from: 'skipped', at: Date.now(), counts: {} } })); toast('Skipped. You can do it later in Settings › Backup.'); } }, 'Not now'))]);
  }, 300);
}
function backupBefore(what) { if (rt.signedIn || S().google?.connected) G.backupBefore(S().settings.driveFolder, stripForRemote(S()), what).catch(e => console.warn('backup before', e.message)); }
function runMigration(citrus, source) {
  const before = S(), r = MIG.applyMigration(before, citrus);
  if (r.changed) backupBefore('migration');
  if (!r.changed) { toast('Nothing work-related found'); return; }
  try { store.replaceState(r.state, { bump: true }); smokeRender(); }
  catch (e) { console.warn(e); store.replaceState(before, { bump: true }); toast(`That copy would break the app (${String(e.message).slice(0, 60)}). Nothing was changed.`, 'err'); return; }
  render(); toast(`Brought over: ${MIG.describe(r.counts)}`, 'ok', { action: { label: 'Undo', run: () => { store.replaceState(before, { bump: true, exact: S() }); render(); } } });
  if (!S().me) autoPickMe();
}
async function migrateNow() {
  if (!G.isSignedIn()) return toast('Sign in with Google first', 'err');
  try { const c = await G.readOtherFile(S().settings.driveFolder, 'citrus', 'state.json'); if (!c?.data) return toast('No Citrus data found on Drive'); migrationOffered = false; offerMigration(c.data, 'Citrus on Drive'); }
  catch (e) { toast(e.message, 'err'); }
}

// What Opus publishes: status.json for Citrus, shifts.json for every app. At most every few seconds, only when it changed.
let pubTimer = null;
function publishSoon() { clearTimeout(pubTimer); if (!G.isSignedIn() || !rt.online) return; pubTimer = setTimeout(() => publish().catch(e => console.warn('publish', e.message)), 4000); }
function hubExtra(now = new Date()) {
  const s = S(), tmr = addDays(startOfDay(now), 1), nm = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const unposted = N.nurseRotas(s).length && dayInfo(s, tmr).mine?.shift.kind === 'work' ? (N.unpostedFor?.(s, tmr)?.length || 0) : 0;
  const missing = TM.rotaNudge(s, now, 0) ? MONTHS[nm.getMonth()] : '';
  return { unposted, inbox: inboxItems().length, nextMonthMissing: missing, outbox: OB.statusPart(s, now.getTime(), HUB.SITE_URL) };   // outbox: written always, so Citrus knows which types this version takes
}
async function publish() {
  if (!G.isSignedIn() || !rt.online || !family()) return;   // these files are for the owner's other apps; on its own Opus has nobody to tell
  const root = S().settings.driveFolder, now = new Date();
  await G.writeOwnFile(root, 'status.json', HUB.buildStatus(S(), now, hubExtra(now)), { omit: ['updatedAt'] });
  const shifts = HUB.buildShifts(S(), now); await G.writeOwnFile(root, 'shifts.json', shifts, { omit: ['updatedAt'] });
  // colleagues' overtime for the people app, in a file of its own. Nobody who never read an overtime sheet gets one; when the last
  // month of it is removed the file is written empty once, so nothing old stays in it.
  { const ot = HUB.buildTeamOvertime(S(), now, shifts), wrote = localStorage.getItem('mandarin.otfile'); if (ot.months.length || wrote) { await G.writeOwnFile(root, 'overtime.json', ot, { omit: ['updatedAt'] }); try { if (ot.months.length) localStorage.setItem('mandarin.otfile', '1'); else localStorage.removeItem('mandarin.otfile'); } catch {} } }
  // the shifts you and a colleague took for each other, for the people app: who, which way round and the day, nothing else. Written
  // once there is one; when the last one is removed the file is written empty once, so nothing old stays in it.
  { const sw = HUB.buildSwaps(S(), now), wrote = localStorage.getItem('mandarin.swfile'); if (sw.items.length || wrote) { await G.writeOwnFile(root, 'swaps.json', sw, { omit: ['updatedAt'] }); try { if (sw.items.length) localStorage.setItem('mandarin.swfile', '1'); else localStorage.removeItem('mandarin.swfile'); } catch {} } }
  // your shift notes for the journal in Citrus, in a file of their own; once written it stays in step, also when the last note goes
  const feed = JL.buildFeed(S(), now), wrote = localStorage.getItem('mandarin.feed'); if (feed.entries.length || wrote) { await G.writeOwnFile(root, JL.FEED_FILE, feed, { omit: ['updatedAt'] }); if (!wrote) try { localStorage.setItem('mandarin.feed', '1'); } catch {} }
  rt.publishedAt = Date.now();
}

// ---------------- TODAY ----------------
const UI_MORE = 'moreOpen';   // "More for today" open/closed, remembered per device
let memo = {};   // what one drawing of Today works out once: the day's cards, the status, what needs you
const tag = (id, el) => { if (el?.dataset) el.dataset.win = id; return el; };
/** The day's changing cards, ranked by what matters at this hour. */
function rankedCards(now, md = myDay(S(), now)) {
  if (memo.ranked) return memo.ranked; const s = S(), { info, today } = md, loaded = Object.keys(s.rotas).length > 0;
  const tailLive = md.overnightTail && now < md.overnightTail.window.end;
  const working = (!!today && now >= today.window.start && now < today.window.end) || !!tailLive, soon = !!today && now < today.window.end, ranked = [];
  const cz = CZ.custom(s);   // Customise › Today: hidden cards never show; pinned ones always lead, open
  const add = (el, score, label) => { if (el && !cz.today.hidden.includes(label)) ranked.push({ el, score: score + (cz.today.pinned.includes(label) ? 1000 : 0), label }); };
  add(shiftBoard(info, md), working ? 92 : soon ? 60 : 30, 'Shift board');
  add(CHU.updatesCard({ today: true, now }), 100, 'Schedule update');
  const skippedRate = rateSkipped(), aboutTomorrow = loaded && TM.heroFocus(now, md, myDay(s, addDays(now, 1)), dayInfo(s, addDays(now, -1))).kind === 'tomorrow' && (!WB.arranged() || WB.on('hero'));
  for (const c of DU.todayCards(now)) {
    if (c.label === 'Shift log' && c.key && (c.key === rt.rateAsked || skippedRate.includes(c.key)) && !c.rated) continue;   // already asked under "Needs you", or skipped
    if (c.label === 'Tomorrow’s team' && aboutTomorrow) continue;   // the card at the top already names them
    add(c.el, c.score, c.label === 'Overnight' ? 'Briefing' : c.label);
  }
  add(PU.todayCard(), PU.todayScore(working), 'Nurses');   // the evening "tomorrow's postings not set" nudge stays above the fold
  add(proposalsCard(), 96, 'Proposals');
  add(RU.todayCard(), 80, 'Contract dates');
  add(CP.credsTodayCard(now), 78, 'Licences');
  // during last night's tail the people on call now are last night's (beta T1-05)
  if (info.hasRota || tailLive) add(onCallCard(tailLive ? dayInfo(s, addDays(startOfDay(now), -1)) : info, { now: tailLive ? now : null }), working ? 40 : 22, 'On call');
  return memo.ranked = ranked.sort((x, y) => y.score - x.score);
}
/** The top cards that stay open and the rest behind "More for today", without the ones that have a place of their own. */
function splitRanked(ranked) { const cz = CZ.custom(S()), n = cz.today.top + ranked.filter(r => cz.today.pinned.includes(r.label)).length; return [ranked.slice(0, n), ranked.slice(n)]; }
const moreToday = (rest) => rest.length ? h('details', { class: 'more-today', open: getUi()[UI_MORE] ? '' : null, onToggle: (e) => { try { localStorage.setItem(UI_KEY, JSON.stringify({ ...getUi(), [UI_MORE]: e.currentTarget.open })); } catch {} } }, h('summary', {}, h('span', { class: 'title' }, 'More for today'), h('span', { class: 'chips' }, rest.map(r => h('span', { class: 'chip' }, r.label === 'Briefing' ? 'Also today' : r.label)))), ...rest.map(r => r.el)) : null;
const kitToday = (now) => { try { return KU.todayCard(now); } catch (e) { console.warn('kit card', e); return null; } };
const hasCalendar = () => family() || G.isSignedIn();   // without Google the calendar card could only say "sign in"
const compact = (list) => h('div', { class: 'ck-col' }, ...[list].flat().filter(Boolean));

// ── Today as windows (2.34): windows.js moves and keeps them, today-windows.js says what each shows, here is what only this file can draw
const free = () => rankedCards(new Date()).filter(r => !Object.entries(LABEL).some(([id, l]) => l === r.label && WB.on(id)));
const winCtx = {
  S: () => S(), alone: () => alone(), kitOn: () => kitOn(), go: (...a) => go(...a), daySheet: (d) => daySheet(d), logSheet: (k) => DU.logSheet(k), kitPart: (p) => KU.openPart(p), notes: (t, id) => WN.openList(t, id), weekStrip: (now) => weekStrip(now),
  hero: (now) => heroCard(now), kitCard: (now) => kitToday(now), ranked: (now) => rankedCards(now), lead: () => { const l = splitRanked(free())[0].map(r => r.el); return l.length > 1 ? h('div', {}, ...l) : l[0] || null; }, more: () => moreToday(splitRanked(free())[1]),
  rings: (now, show) => todayRings(now, show), ringOf: (v, g, tone) => ringSvg(v, g, tone), monthShifts: (now) => monthShifts(now), status: (now) => { if (memo.status === undefined) try { memo.status = HUB.buildStatus(S(), now); } catch { memo.status = null; } return memo.status; },
  needItems: (now) => needItems(now), needsCard: (now) => needsYou(now), rotaCard: (now) => rotaReminderCard(now), rotaUrgent: (now) => { const r = rotaReminder(now); return r?.urgent ? [{ text: `${MONTHS[r.month.getMonth()]}’s rota isn’t in Opus yet`, run: () => sheet([h('h2', {}, 'Next month’s rota'), rotaReminderCard(new Date())]) }] : []; },
  callNow: (now, who) => KU.callNow(now, who), fsedNow: (now) => KU.fsedNow(S(), now), first: (x) => firstName((x.person || x).name), pill: (p, name) => heldPerson(p, h('button', { class: 'pill', onClick: () => personSheet(p) }, h('span', { class: 'av' }, initials(p.name)), name)),
  favCard: (now, n) => favCard(now, n), events: (now) => hasCalendar() ? eventsCard(now) : null, nextEvent: (now) => { const l = (rt.events[keyOf(now)] || []).filter(e => e.allDay || e.end > now).sort((a, b) => !!a.allDay - !!b.allDay || a.start - b.start)[0]; return l ? { when: l.allDay ? 'All day' : fmtTime(l.start), title: l.title } : null; },
  month: () => compact(renderRota({ compact: true })), everyone: () => compact(TV.renderTeam({ compact: true })),
};
const WB = createBoard({
  defs: () => (memo.defs ||= todayWindows(winCtx)), kinds: [['work', 'Shift day'], ['off', 'Day off']], sheet, toast, render: () => { rt.keepY = scrollY; render(); },
  kindNow: () => { const now = new Date(), md = myDay(S(), now); return md.today || md.noHours || (md.overnightTail && now < md.overnightTail.window.end) ? 'work' : 'off'; },
  load: (k) => S().settings?.[k], save: (k, v) => store.update(s => ({ ...s, settings: { ...s.settings, [k]: v } })),
  base: (wide) => { const off = CZ.custom(S()).today.hidden, l = (wide ? WIDE : PHONE).filter(id => !(LABEL[id] && off.includes(LABEL[id])) && !(id === 'kit' && off.includes('Shift kit')) && !(id === 'events' && off.includes('Calendar')) && !((id === 'month' || id === 'everyone') && window.innerWidth < 1400)); return l.map(id => ({ id, size: 'm' })); },
  fresh: () => { memo = { defs: memo.defs }; }, fix: (d) => fb() && openFix({ kind: 'window', id: d.id, title: d.name }),
  always: () => (rt.lastProblems?.length && G.isSignedIn() ? [{ text: 'The last sync had a problem. Press to try again.', run: () => refreshAll(true) }] : []),
});

function renderToday() {
  memo = {}; const s = S(), now = new Date();
  const main = [], side = [], loaded = Object.keys(s.rotas).length > 0, wide = cockpitWide() && loaded;
  if (loaded && s.me && (WB.editing() || WB.arranged())) { if (!WB.editing() && WB.on('needs')) needItems(now); const pg = WB.page(now); if (pg) return [alone() ? null : iosCard(loaded), alone() ? installCard(true) : null, pg, backupCard(now)].filter(Boolean); }
  { const ic = !loaded && alone() ? installCard(false) : null; if (ic) main.push(ic); }   // before anything is put in: an iPhone's Home Screen app starts empty
  // an iPhone keeps the browser's data and the Home Screen app's apart: in the browser the import waits behind a line, so nobody sets up the copy they will not use
  if (!loaded) main.push(alone() && isIOS() && !isStandalone() ? h('details', { class: 'more-today ios-anyway' }, h('summary', {}, h('span', { class: 'title' }, 'Use Opus in the browser instead')), onboardingCard()) : onboardingCard());
  const md = myDay(s, now), cz = CZ.custom(s);
  // your day comes first, on an overtime shift too (2.21): the kit is one compact row right under it, and the way there before the shift
  const kitCard = tag('kit', cz.today.hidden.includes('Shift kit') ? null : kitToday(now));
  if (kitCard && !loaded) main.push(kitCard);
  if (loaded) main.push(tag('hero', heroCard(now, md)));
  if (kitCard && loaded) main.push(kitCard);
  const nudge = tag('rota', rotaReminderCard(now)); if (nudge) main.push(nudge);   // under the hero since 2.7.0: your day first
  if (loaded && s.me) { const rg = tag('rings', todayRings(now)); if (rg) main.push(rg); const ny = tag('needs', needsYou(now)); if (ny) main.push(ny); }
  // Everything below the hero is ranked by what matters right now; the top few stay open, the rest fold into "More for today".
  let ranked = [...rankedCards(now, md)];
  // the wide cockpit spreads the cards: the team cards go to the third column instead of stacking under the hero (beta T1-27)
  // a laptop-size screen (the Deck) had an almost empty second column: who is in and who is on call go there, beside your shift
  const COL3 = wide ? { 'Shift board': 'board', 'Tomorrow’s team': 'team', 'On call': 'oncall' } : loaded && window.innerWidth >= 1000 ? { 'Shift board': 'board', 'On call': 'oncall' } : {}, col3 = ranked.filter(r => COL3[r.label]).map(r => tag(COL3[r.label], r.el)); ranked = ranked.filter(r => !COL3[r.label]);
  const [top, rest] = splitRanked(ranked);
  main.push(...top.map(r => tag('lead', r.el))); { const m = tag('more', moreToday(rest)); if (m) main.push(m); }
  { const bk = loaded ? backupCard(now) : null; if (bk) main.push(bk); }
  { const ic = !alone() ? iosCard(loaded) : loaded ? installCard(true) : null; if (ic) (loaded ? side : main).push(ic); }   // after the day's own cards, never above them
  if (!cz.today.hidden.includes('Calendar') && hasCalendar()) side.push(tag('events', eventsCard(now)));
  { const fv = tag('favs', favCard(now)); if (fv) side.push(fv); }
  const page = wide ? h('div', { class: 'cockpit' }, h('div', { class: 'ck-col' }, h('div', { class: 'ck-head ck-new' }, h('h2', {}, 'Today')), ...main),
    h('div', { class: 'ck-col' }, h('div', { class: 'ck-head' }, h('h2', {}, 'Calendar'), h('button', { class: 'btn sm ghost', onClick: () => show('calendar') }, 'Open')), ...[renderRota({ compact: true })].flat().filter(Boolean)),
    h('div', { class: 'ck-col' }, h('div', { class: 'ck-head ck-new' }, h('h2', {}, 'Team'), h('button', { class: 'btn sm ghost', onClick: () => show('team') }, 'Open')), ...col3, ...side, ...[TV.renderTeam({ compact: true })].flat().filter(Boolean)))
    : h('div', { class: 'cols' }, h('div', {}, ...main), h('div', {}, ...col3, ...side));
  return loaded && s.me ? [WB.natural(h('div', { class: 'nat' }, page))] : page;
}
// ── calm Today (Zest 1.2.0): after "what's next" (the hero), how today stands as rings, then at most three things that need you,
// worst first, each with one action; every other card waits under "More for today".
function ringSvg(value, goal, tone = '') {
  const r = 22, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, goal ? value / goal : 0));
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 56 56'); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('ring-svg');
  svg.innerHTML = `<circle cx="28" cy="28" r="${r}" class="rg-track"/><circle cx="28" cy="28" r="${r}" class="rg-fill ${tone}" stroke-dasharray="${(f * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 28 28)"/>`; return svg;
}
function ring(value, goal, label, sub, tone = '') {
  const svg = ringSvg(value, goal, tone);
  return h('div', { class: 'ring', role: 'img', 'aria-label': `${label}: ${sub}` }, h('div', { class: 'rg-wrap' }, svg, h('b', {}, String(Math.round(value)))), h('div', { class: 'rg-l' }, label), h('div', { class: 'rg-s' }, sub));
}
/** The month's shifts, the rota's and the overtime's, counted once each: what is done is what has ended. */
function monthShifts(now) {
  if (!TM.hasGpRota(dayInfo(S(), now))) return null; const y = now.getFullYear(), mo = now.getMonth(), dim = new Date(y, mo + 1, 0).getDate(); let total = 0, ot = 0, done = 0;
  for (let d = 1; d <= dim; d++) { const date = new Date(y, mo, d), md = myDay(S(), date), past = (e) => (e.window ? e.window.end <= now : keyOf(date) < keyOf(now)); for (const e of [md.er || (md.info.mine?.shift.kind === 'work' ? md.info.mine : null), md.field]) if (e) { total++; if (e.field) ot++; if (past(e)) done++; } }
  return { total, ot, done };
}
function todayRings(now, show = ['week', 'month', 'nights', 'felt']) {
  let st; try { st = HUB.buildStatus(S(), now); } catch { return null; }
  const m = Object.fromEntries((st.metrics || []).map(x => [x.key, x]));
  const out = [];
  if (m['week-hours'] && show.includes('week')) { const w = m['week-hours'], g = w.goal || 48, ot = st.extra.weekOvertimeHours || 0; out.push(ring(w.value + ot, ot ? Math.max(g, w.value + ot) : g, 'This week', ot ? `${Math.round(w.value)} rota + ${Math.round(ot)} overtime` : w.value > g ? `${Math.round(w.value - g)} h over ${g}` : `${Math.round(w.value)} of ${g} h`, w.value > g ? 'over' : '')); }
  const monthKnown = TM.hasGpRota(dayInfo(S(), now));   // a month with no rota has no "0 of 0 shifts" and no "0 nights" to show
  if (m['shifts-left'] && show.includes('month')) { const { total = 0, ot, done } = monthShifts(now) || {}; if (total) out.push(ring(done, Math.max(1, total), 'Month', `${done} of ${total} shift${total === 1 ? '' : 's'} done${ot ? `, ${ot === total ? 'all' : ot} overtime` : ''}`)); }
  if (m['nights-month'] && monthKnown && show.includes('nights')) out.push(ring(m['nights-month'].value, Math.max(8, m['nights-month'].value), 'Nights', `${m['nights-month'].value} this month`, 'night'));
  if (m['shift-rating'] && show.includes('felt')) out.push(ring(m['shift-rating'].value, 5, 'How shifts felt', `${m['shift-rating'].value} of 5 this month`, 'mood'));
  // one ring alone (a month with no rota) only repeats the hours line of the card above it
  return out.length > 1 || (out.length && show.length < 4) ? h('div', { class: 'card rings-card', 'aria-label': 'How today stands' }, h('div', { class: 'rings' }, out.slice(0, 4))) : null;
}
const RATE_SKIP = 'mandarin.rateSkip';
function rateSkipped() { try { const a = JSON.parse(localStorage.getItem(RATE_SKIP) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }
function skipRate(key) { try { localStorage.setItem(RATE_SKIP, JSON.stringify([...rateSkipped().filter(k => k !== key), key].slice(-40))); } catch {} }
function needItems(now) {
  if (memo.need) return memo.need; const s = S(), items = [];
  const add = (rank, text, sub, label, run, second, extra = null) => items.push({ rank, text, run, el: h('div', { class: `ny-row ${extra ? 'has-extra' : ''}` }, h('div', { class: 'grow' }, h('div', { class: 'ny-t' }, text), sub ? h('div', { class: 'tiny dim' }, sub) : null), second ? h('button', { class: 'btn sm ghost', onClick: second.run }, second.label) : null, h('button', { class: `btn sm ${extra ? 'ghost' : ''}`, onClick: run }, label), extra) });
  try { const n = inboxItems().length; if (n) add(95, `${n} proposal${n > 1 ? 's' : ''} from Claude`, 'Postings, swaps or nurse notes to take or dismiss', 'Review', () => document.querySelector('.inbox-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) || (getUi()[UI_MORE] || setUi({ [UI_MORE]: true }), render())); } catch {}
  try { const k = kitOffer(); if (k) add(98, k.again ? 'Your shift kit has an update' : 'Your overtime shift kit is ready', k.what, k.again ? 'Update' : 'Add', () => kitDone(KU.take)); const need = KU.listNeed(now); if (need) add(97, need.text, need.sub, 'Add', need.run); } catch (e) { console.warn('kit', e); }
  try { const c = OBU.need(); if (c) add(94, c.text, c.sub, 'Look', c.run); } catch (e) { console.warn('outbox', e); }
  try { const a = ATU.need(); if (a) add(72, a.text, a.sub, 'Text', a.run); } catch (e) { console.warn('attend', e); }
  try { const q = PLN.quarterNudge(s, now); if (q) add(50, `Leave for ${q.label}: time to ask`, q.days > 0 ? `The quarter starts in ${q.days} day${q.days === 1 ? '' : 's'}` : 'The quarter has started', 'Plan', () => XU.leaveSheet(), { label: 'Done', run: () => { store.update(x => PLN.setQuarterRemind(x, { done: q.id })); render(); toast(`Ticked off for ${q.label}`, 'ok', { action: { label: 'Undo', run: () => { store.update(x => PLN.setQuarterRemind(x, { done: '' })); render(); } } }); } }); } catch (e) { console.warn('quarter', e); }
  try { const o = notesOffer(); if (o) add(96, 'Work notes from Claude are ready', o.what, 'Add', () => notesDone(WN.take), { label: 'Not now', run: () => notesDone(WN.dismiss) }); const d = WN.need(now); if (d) add(40, d.text, d.sub, 'Look', d.run); } catch (e) { console.warn('work notes', e); }
  // one ask per shift (2.7.0): the newest unrated shift of the last two days, with Skip; a skipped shift is not asked about again
  // on this device, and the Shift log card does not ask the same question a second time further down
  rt.rateAsked = '';
  try { const skipped = rateSkipped(), u = SL.unlogged(s, now, 2).filter(x => !skipped.includes(x.key))[0];
    if (u) { rt.rateAsked = u.key; add(70, 'How was your last shift?', `${shiftName(u.entry?.code, u.entry?.shift)} · ${fmtDateShort(fromKey(u.key.slice(0, 10)))}`.trim(), '＋ Note', () => DU.logSheet(u.key), { label: 'Skip', run: () => { skipRate(u.key); render(); } }, DU.faces(u.key)); } } catch {}
  try { const due = CRED.dueSoon(s, now, 30); if (due.length) add(due[0].days < 0 ? 99 : 80, due[0].days < 0 ? `${due[0].name || due[0].kind} has expired` : `${due[0].name || due[0].kind} expires in ${due[0].days} days`, due.length > 1 ? `and ${due.length - 1} more` : 'Renew before it lapses', 'Open', () => go('career', 'creds')); } catch {}
  // nurses: only when postings are really open for the shift you are on (or tomorrow's, in the evening), and never when you have
  // switched Nurses off (tab and Today card both hidden): Simple shows no nurse nudges at all
  try { const cz = CZ.custom(s), pn = cz.today.hidden.includes('Nurses') ? null : PU.postingNeed(now);
    if (pn) add(85, pn.when === 'tomorrow' ? 'Tomorrow’s nurses are not posted yet' : 'Nurses not posted yet', `${pn.n} could be sent to ${N.siteLabel(pn.site) || 'your site'}`, 'Post', () => go('nurses', pn.date)); } catch {}
  try { const w = HUB.buildStatus(s, now).metrics.find(x => x.key === 'week-hours'); if (w && w.goal && w.value > w.goal) add(60, `${Math.round(w.value - w.goal)} h over ${w.goal} h this week`, 'The labour-law check has the details', 'See', () => go('month')); } catch {}
  return memo.need = items.sort((a, b) => b.rank - a.rank);
}
function needsYou(now) {
  const items = needItems(now); if (!items.length) return null;
  const top = items.slice(0, 3);
  return h('div', { class: 'card needs-you' }, h('div', { class: 'row' }, h('div', { class: 'title' }, 'Needs you'), items.length > 3 ? h('span', { class: 'tiny dim' }, `${items.length - 3} more below`) : null), top.map(x => x.el));
}
// ── the weekly Claude loop: packet out (at most every 10 min, last week's once more with final: true), reviews in (every 30 min)
async function claudeLoop() {
  const s = S(); if (!family() || !s.settings.loopOn || !s.me) return;   // a summary for the owner's Claude: nobody else's Opus writes one
  const root = s.settings.driveFolder, now = new Date(), wk = LOOP.weekOf(now), lr = latestReview();
  const last = lr ? { week: lr.week.start, answers: (lr.answers || []).map(a => ({ q: a.q, status: s.reviews?.[lr.week.start]?.seen ? 'seen' : 'open' })) } : null;
  if (Date.now() - (rt.packetAt || 0) > 10 * 60000) {
    const lastWeek = LOOP.weekOf(addDays(now, -7)).start;
    if (s.settings.loopFinal !== lastWeek) { await G.writePacket(root, LOOP.buildPacket(s, now, { version: VERSION, final: true, lastReview: last })); store.update(x => ({ ...x, settings: { ...x.settings, loopFinal: lastWeek } }), { remote: false, silent: true }); }
    await G.writePacket(root, LOOP.buildPacket(s, now, { version: VERSION, note: s.settings.loopNote?.[wk.start] || '', lastReview: last }));
    rt.packetAt = Date.now();
  }
  if (Date.now() - (rt.reviewsAt || 0) > 30 * 60000) {
    rt.reviewsAt = Date.now();
    const got = await G.readReviews(root, LOOP.APP);
    const clean = got.map(f => ({ name: f.name, r: LOOP.parseReview(f.data) })).filter(x => x.r);
    if (clean.length) store.update(x => { const m = { ...(x.reviews || {}) }; for (const { name, r } of clean.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) { const k = r.week.start; m[k] = { ...r, file: name, seen: false, at: Date.now() }; } return { ...x, reviews: m }; });
  }
}
function latestReview() { const l = Object.values(S().reviews || {}).filter(r => r && r.week).sort((a, b) => b.week.start.localeCompare(a.week.start)); return l[0] || null; }
/** Month › the weekly review from Claude: short version on top, the full report folded underneath. */
function reviewCard() {
  const s = S(), r = latestReview(), wk = LOOP.weekOf(new Date());
  // no review yet, or none for a month (nobody is writing them): no empty promise on the page. Settings › Your apps has the switch.
  if (!r || Date.now() - +fromKey(r.week.start) > 35 * 86400000) return null;
  const note = h('textarea', { rows: 2, maxlength: 500, placeholder: 'A question for this week’s review (optional)', value: s.settings.loopNote?.[wk.start] || '' });
  const saveNote = () => { const v = note.value.trim(); store.update(x => ({ ...x, settings: { ...x.settings, loopNote: { [wk.start]: v } } })); rt.packetAt = 0; toast('Saved: it goes in this week’s packet', 'ok'); };
  const off = !s.settings.loopOn;
  const head = h('div', { class: 'row' }, h('div', { class: 'title' }, 'Weekly review'), r?.score ? h('span', { class: 'chip rv-score' }, `${r.score.value}/100`) : null);
  const body = r ? [
    h('div', { class: 'rv-week tiny dim' }, `Week ${fmtDate(fromKey(r.week.start))}${r.week.end ? ` – ${fmtDate(fromKey(r.week.end))}` : ''}`),
    r.headline ? h('p', { class: 'rv-head' }, r.headline) : null, r.score?.why ? h('div', { class: 'tiny dim' }, r.score.why) : null,
    ...r.sections.map(sec => h('div', { class: 'rv-sec' }, h('b', {}, sec.title), h('ul', {}, sec.lines.map(l => h('li', {}, l))))),
    r.focus.length ? h('div', { class: 'rv-sec rv-focus' }, h('b', {}, 'For next week'), h('ol', {}, r.focus.map(l => h('li', {}, l)))) : null,
    r.answers.length ? h('div', { class: 'rv-sec' }, h('b', {}, 'Your questions'), h('ul', {}, r.answers.map(a => h('li', {}, a.text)))) : null,
    r.needsYou.length ? h('div', { class: 'rv-sec rv-needs' }, h('b', {}, 'Needs you'), h('ul', {}, r.needsYou.map(l => h('li', {}, l)))) : null,
    r.full.length || r.followUps.length ? h('details', { class: 'rv-full' }, h('summary', {}, 'Full report'), ...r.followUps.map(f => h('div', { class: 'small' }, `${f.status ? `[${f.status.replace(/-/g, ' ')}] ` : ''}${f.text}`)), ...r.full.map(sec => h('div', { class: 'rv-sec' }, h('b', {}, sec.title), h('ul', {}, sec.lines.map(l => h('li', {}, l)))))) : null,
  ] : [h('div', { class: 'small muted' }, 'A summary of your week waits on your Drive (shifts, hours, how they felt; never your notes or pay). Ask Claude for a review and it shows here.')];
  if (r && !s.reviews?.[r.week.start]?.seen) queueMicrotask(() => store.update(x => ({ ...x, reviews: { ...x.reviews, [r.week.start]: { ...x.reviews[r.week.start], seen: true, at: Date.now() } } }), { silent: true }));
  return h('div', { class: 'card review-card' }, head, ...body,
    off ? null : h('div', { class: 'rv-note' }, note, h('div', { class: 'row', style: { gap: '6px', marginTop: '6px' } }, h('button', { class: 'btn sm', onClick: saveNote }, 'Save question'), h('button', { class: 'btn sm ghost', onClick: async () => { rt.packetAt = 0; rt.reviewsAt = 0; try { await claudeLoop(); toast('Sent this week’s summary to your Drive', 'ok'); render(); } catch (e) { toast(e.message, 'err'); } } }, 'Send now'), h('button', { class: 'btn sm ghost', onClick: () => store.update(x => ({ ...x, settings: { ...x.settings, loopOff: true } })) }, 'Turn off'))));
}
/** Tools: three presets decide which tabs and Today cards are on. Simple for someone who only needs shifts; Everything for the owner. */
function toolsCard() {
  const cur = CZ.presetOf(S());
  const pick = (k) => { store.update(x => CZ.applyPreset(x, k)); toast(`${CZ.PRESETS[k].label}: ${CZ.PRESETS[k].says}`, 'ok'); render(); };
  return h('div', { class: 'card tools-card' }, h('div', { class: 'title' }, hinted('Tools', 'About Tools', 'How much Opus shows. You can still hide or show single tabs and cards under Customise, just below.')),
    h('div', { class: 'tool-presets', role: 'group', 'aria-label': 'Tools preset' }, Object.entries(CZ.PRESETS).map(([k, p]) =>
      h('button', { class: `tool-p ${cur === k ? 'active' : ''}`, 'aria-pressed': String(cur === k), onClick: () => pick(k) }, h('b', {}, p.label), h('span', {}, p.says)))));
}
/** Proposals from the Claude inbox (postings, swaps, nurse notes): Take or dismiss, never applied on their own. */
function proposalsCard() {
  const list = inboxItems(), kit = kitOffer(); if (!list.length && !kit) return null;
  const kitLine = kit ? h('div', { class: 'item inbox-row' }, h('div', { class: 'grow' }, h('div', { class: 'name' }, kit.pack.title), h('div', { class: 'tiny dim' }, kit.what)), h('button', { class: 'btn sm primary', onClick: () => kitDone(KU.take) }, kit.again ? 'Update' : 'Add'), h('button', { class: 'btn sm ghost', 'aria-label': `Dismiss ${kit.pack.title}`, onClick: () => kitDone(KU.dismiss) }, '✕')) : null;
  const line = (p) => { const it = p.item;
    return h('div', { class: 'item inbox-row' }, h('div', { class: 'grow' }, h('div', { class: 'name' }, it.title),
      h('div', { class: 'tiny dim' }, it.type === 'posting' ? `${it.postings.map(x => x.nurse).join(', ')}${it.from ? ` · from ${it.from}` : ''}` : it.type === 'swap' ? `${fmtDateShort(fromKey(it.date))}: ${it.code ? `you work ${codeNameOn(S(), fromKey(it.date), it.code)}` : 'you are off'}${it.with ? ` · with ${it.with}` : ''}` : it.type === 'nurse' ? `${it.nurse}: ${it.canLead ? 'can lead' : 'not a leader'}` : it.type === 'field' ? it.days.map(d => `${fmtDateShort(fromKey(d.date))} ${d.code}`).join(' · ') : '')),
      h('button', { class: 'btn sm primary', onClick: () => acceptInbox(p) }, it.type === 'posting' ? 'Add as heard' : it.type === 'swap' ? 'Apply swap' : it.type === 'field' ? `Add ${it.days.length === 1 ? 'shift' : `${it.days.length} shifts`}` : 'Apply'),
      h('button', { class: 'btn sm ghost', 'aria-label': `Dismiss ${it.title}`, onClick: () => store.update(s => IN.dismiss(s, p.ref)) }, '✕')); };
  return h('div', { class: 'card inbox-card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Proposals'), h('span', { class: 'tiny dim' }, 'from Claude')), h('div', { class: 'list' }, kitLine, list.slice(0, 5).map(line)), list.length > 5 ? h('div', { class: 'tiny dim' }, `+${list.length - 5} more`) : null);
}
/** Coming shifts with a favourite colleague on them. */
function favCard(now, n = 5) {
  if (!Object.keys(S().favs || {}).length) return null;
  const list = T.favShifts(S(), now, 14); if (!list.length) return null;
  return h('div', { class: 'card fav-card' }, h('div', { class: 'title' }, art('star', { size: 20 }), ' With your favourites'), h('div', { class: 'list' }, list.slice(0, n).map(d => h('button', { class: 'item clickable', onClick: () => daySheet(d.date) },
    h('div', { class: 'grow' }, h('div', { class: 'name' }, `${relDay(d.date)} · ${d.name}`), h('div', { class: 'meta' }, d.favs.map(p => firstName(p.name)).join(', '))), h('span', { class: 'chip' }, d.site.replace(/ office clinic.*/i, ' clinic'))))));
}
// ---------------- shared bits ----------------
function shiftChip(shift, code) {
  const cls = shift.kind === 'leave' ? 'leave' : shift.kind === 'off' ? 'off' : (shift.type || 'other');
  return h('span', { class: `chip ${cls} ${placeCls(shift)}` }, placeIcon(shift, 14), siteName(code, shift) || shift.label, mark(shift));
}
/** nm: a namer from namerFor(info), so two people with one first name read "Ahmed A." / "Ahmed E." (the full name is the tooltip). */
const pillOf = (...a) => personPill(...a);
function personPill(entry, onClick, nm = null, sub = null) {
  const p = entry.person;
  return h('button', { class: `pill ${isMe(S(), p) ? 'me' : ''}`, title: p.name, onClick: () => onClick ? onClick(entry) : personSheet(p) },
    h('span', { class: 'av' }, initials(p.name)), nm ? nm(p) : firstName(p.name), entry.code ? h('span', { class: 'dim tiny' }, sub || shiftName(entry.code, entry.shift)) : null);
}
function initials(name) { const parts = String(name).replace(/^Dr\.?\s*/i, '').split(/\s+/).filter(Boolean).map(capName); return (parts[0]?.[0] || '') + (parts[1]?.[0] || ''); }
function personKeyOf(p) { return p.id ? `id:${p.id}` : `name:${p.name.toLowerCase()}`; }


function personSheet(p) {
  const s = S();
  const key = personKeyOf(p);
  const units = [...new Set(Object.values(s.rotas).filter(r => r.people.some(x => personKeyOf(x) === key)).map(r => r.unitKind))], isGp = units.includes('gp');
  const months = Object.values(s.rotas).filter(r => r.people.some(x => personKeyOf(x) === key)).sort((a, b) => a.year - b.year || a.month - b.month);
  // the number the call / WhatsApp buttons use: your saved one first, the rota's as a footnote when they differ (beta T03-17)
  const saved = DIR.contactOf(key).phone, num = saved || p.mobile, digits = (x) => String(x || '').replace(/\D/g, '').replace(/^(966|0)/, '');
  const phoneLine = num ? h('div', { class: 'small muted' }, telLink(num)?.display || num, saved && p.mobile && digits(saved) !== digits(p.mobile) ? h('span', { class: 'dim' }, ` · rota: ${telLink(p.mobile)?.display || p.mobile}`) : null) : null;
  // days on together: GP colleagues share your site and shift; specialists cover your site; nurses can be posted with you (beta T01-26, T03-18)
  const hist = T.history(s).find(x => x.key === key), bal = SW.balances(s).find(b => b.name === p.name);
  const together = isGp ? T.nextWith(s, key, new Date(), 12).map(x => ({ date: x.date, label: x.name, how: '' }))
    : TM.daysWithMe(s, key, { nursesWithMe: (d, mine) => N.workingWithMe(s, d, mine) });
  const heading = isGp ? 'Coming shifts with you' : units.includes('nurse') ? 'On with you' : 'Covers your shifts';
  const how = [...new Set(together.map(x => x.how).filter(Boolean))];
  const chip = (x) => h('button', { class: `chip sw-day ${x.how === 'could be with you' || x.how === 'guess (last time)' ? 'maybe' : ''}`, title: x.how || 'same site and shift', 'aria-label': `${DAY_NAMES[x.date.getDay()]} ${fmtDate(x.date)}, your ${x.label}${x.how ? ', ' + x.how : ''}`, onClick: () => daySheet(x.date) }, `${fmtDateShort(x.date)} `, h('b', {}, x.label));
  const content = [
    h('div', { class: 'row' }, h('div', { class: 'avatar', style: { width: '44px', height: '44px', borderRadius: '50%', background: 'var(--orange-soft)', color: 'var(--orange2)', display: 'grid', placeItems: 'center', fontWeight: '700' } }, initials(p.name)),
      h('div', { class: 'grow' }, h('h2', {}, p.name), h('div', { class: 'small muted' }, [p.title, p.id ? `ID ${p.id}` : ''].filter(Boolean).join(' · ')))),
    h('div', { style: { height: '10px' } }),
    phoneLine,
    ...PU.personBlock(p),
    ...(factsOf(p).length ? [h('div', { class: 'pf' }, h('div', { class: 'tiny dim' }, 'From your journal'), h('ul', {}, factsOf(p).slice(0, 12).map(f => h('li', {}, f.text))))] : []),
    !isMe(s, p) && isGp && (hist || bal) ? h('div', { class: 'small ps-hist' }, [hist ? `${hist.n} shift${hist.n === 1 ? '' : 's'} together in the loaded rotas${hist.nights ? ` (${hist.nights} night${hist.nights === 1 ? '' : 's'})` : ''}` : '', hist?.last ? `last ${fmtDateShort(hist.last)}` : '', bal && bal.balance ? (bal.balance > 0 ? `owes you ${bal.balance} cover${bal.balance > 1 ? 's' : ''}` : `you owe ${-bal.balance} cover${bal.balance < -1 ? 's' : ''}`) : '', bal?.swaps ? `${bal.swaps} swap${bal.swaps > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')) : null,
    isMe(s, p) || !s.me ? null : h('div', { class: 'card', style: { marginTop: '12px' } }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, `${heading} (${together.length})`), how.length > 1 ? h('span', { class: 'tiny dim' }, how.map(w => `${together.filter(x => x.how === w).length} ${w}`).join(' · ')) : null),
      together.length ? h('div', { class: 'chips' }, ...together.map(chip)) : h('div', { class: 'muted small' }, isGp ? 'No coming shifts together in the loaded rotas' : units.includes('nurse') && !N.nurseRotas(s).length ? 'Load the nurses’ schedule to see this' : 'None in the loaded rotas')),
    months.length ? PU.personRota(p) : null,
  ];
  sheet(content);
}

function interpretFor(rota, code) { return interpretCode(code, rota.legend, rota.unitKind); }

/** "Day · Upper Village 08:00–20:00", without saying the hours twice when the rota's label already has them ("SF shift (13:00–01:00)", beta T01-25). */
function shiftText(sh) { return /\d\d:\d\d/.test(sh.label) ? sh.label : `${sh.label} ${fmtMin(sh.hours.start)}–${fmtMin(sh.hours.end)}`; }
/** Text with its "08:00–20:00" ranges in no-wrap spans, so a 320px hero never breaks inside a time range (beta T01-21). Same text content. */
const nbTimes = (t) => String(t).split(/(\d\d:\d\d–\d\d:\d\d)/).map((x, i) => i % 2 ? h('span', { class: 'nowrap' }, x) : x).filter(Boolean);
/** What tomorrow holds, or that it isn't known yet: a missing month is not a day off (beta T01-08, T10-04). */
function tomorrowText(now, tmr) {
  if (!S().me) return '';
  if (!TM.hasGpRota(tmr.info) && !tmr.info.mine) { const d = addDays(now, 1); return h('span', { class: 'unk-txt' }, tmr.info.hasRota ? `no GP rota for ${MONTHS[d.getMonth()]} yet` : `no rota yet (${MONTHS[d.getMonth()]} not loaded)`); }
  if (tmr.today) return shiftText(tmr.today.shift);
  if (tmr.noHours) return `${tmr.noHours.shift.label || tmr.noHours.code} (no hours given)`;
  if (tmr.info.mine?.shift.kind === 'leave') return tmr.info.mine.shift.label;
  return tmr.info.mine ? 'off' : 'not in the rota';
}
/**
 * The hero describes the shift that matters NOW (today-model.js heroFocus): the night you are still on after midnight,
 * today's shift until it ends, then tomorrow's. Its team, progress bar and dial all follow that shift (beta T01-02, T01-18, T10-02).
 */
/** What a free day is worth knowing at a glance: the next shift and how far off it is, how long you've rested, and where you are in this run of days off. */
function offFacts(now) {
  const s = S(), today0 = startOfDay(now);
  let next = null, last = null, runBefore = 0, runAfter = 0;
  for (let i = 0; i <= 21 && !next; i++) { const t = myDay(s, addDays(today0, i)).today; if (t?.window && t.window.start > now) next = t; }
  for (let i = 0; i <= 21 && !last; i++) { const d = addDays(today0, -i), md = myDay(s, d); const t = md.today?.window && md.today.window.end <= now ? md.today : md.overnightTail?.window?.end <= now ? md.overnightTail : null; if (t) last = t; }
  const isFree = (d) => { const md = myDay(s, d); return md.info.hasRota && !md.today?.window && !md.noHours; };   // a month with no rota is unknown, not free
  for (let i = 1; i <= 14 && isFree(addDays(today0, -i)); i++) runBefore++;
  for (let i = 1; i <= 14 && isFree(addDays(today0, i)); i++) runAfter++;
  const run = runBefore + runAfter + 1;
  const fact = (k, v, cls = '') => h('div', { class: `off-fact ${cls}` }, h('span', { class: 'k' }, k), h('b', {}, v));
  const until = next ? Math.round((next.window.start - now) / 60000) : 0, rested = last ? Math.round((now - last.window.end) / 60000) : 0;
  const dur = (m) => m >= 2880 ? `${Math.round(m / 1440)} days` : fmtDur(m);
  return h('div', { class: 'off-facts' },
    next ? fact('Back to work', `${keyOf(next.window.start) === keyOf(addDays(today0, 1)) ? 'Tomorrow' : DAY_NAMES[next.window.start.getDay()]} · ${shiftName(next.code, next.shift)} ${fmtTime(next.window.start)}`, 'next') : fact('Back to work', 'Nothing in the rota yet'),
    next ? fact('In', dur(until)) : null,
    last ? fact('Rested', dur(rested)) : null,
    run > 1 ? fact('Days off', `${runBefore + 1} of ${run}`) : fact('Days off', 'Just today'));
}
function heroCard(now, md = myDay(S(), now)) {
  const s = S(), { info } = md, tmr = myDay(s, addDays(now, 1)), prevInfo = dayInfo(s, addDays(now, -1));
  const f = TM.heroFocus(now, md, tmr, prevInfo), missing = s.me ? meMissing(info) : null, gpNow = TM.hasGpRota(info) || !!info.mine;
  const night = f.entry?.shift.type === 'N' || f.kind === 'tail' || (f.kind === 'none' && md.afterNight);
  const hero = h('div', { class: `card hero hero-${f.kind}`, style: night ? { '--accent-soft': 'var(--night-soft)' } : {} });
  const words = h('div', {});
  const say = (...kids) => words.append(...kids.filter(Boolean));   // raw append() would print "null"
  const heroName = (e) => e.field ? `Overtime · ${zoneOf(e.shift).name || e.code}` : e.shift.label;
  const times = (e) => [e.field ? zoneOf(e.shift).sub : '', `${fmtTime(e.window.start)}–${fmtTime(e.window.end)}`, fmtDur(e.shift.hours.durationMin), e.field ? '' : siteName(e.code, e.shift)].filter(Boolean).join(' · ');
  say(h('div', { class: 'title' }, `${DAY_NAMES[now.getDay()]} ${fmtDate(now)}`, f.kind === 'tomorrow' && f.doneToday ? h('span', { class: 'hero-done' }, ' · today’s shift done ✓') : null));
  if (!s.me && info.hasRota && mePeople().length) say(h('div', { class: 'big' }, 'Who are you?'), h('div', { class: 'sub' }, 'Pick your row once and Opus shows your shifts everywhere.'), h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn primary sm', onClick: () => mePicker({ first: true }) }, 'Pick your row')));
  else if (missing) {
    // you're set as someone this month's GP rota doesn't have: say so, instead of a cheerful "Day off" (beta T10-03)
    const { twin } = missing;
    say(h('div', { class: 'big' }, `You’re not in the ${MONTHS[now.getMonth()]} GP rota`),
      h('div', { class: 'sub' }, twin ? `It has ${twin.name} with ID ${twin.id || '—'}; Opus has you as ID ${s.me.id || '—'}.` : `Opus has you as ${s.me.name}${s.me.id ? ` (ID ${s.me.id})` : ''}, and no row matches. Until you pick yours, no day here is really off.`),
      h('div', { class: 'row wrap', style: { marginTop: '10px', gap: '6px' } }, twin ? h('button', { class: 'btn primary sm', onClick: () => setMe(twin) }, 'That’s me') : null, h('button', { class: `btn sm ${twin ? '' : 'primary'}`, onClick: () => mePicker() }, 'Pick your row')));
  } else if (f.kind === 'tail' || f.kind === 'today' || f.kind === 'done') {
    const e = f.entry;
    say(h('div', { class: 'big' }, heroName(e)), h('div', { class: 'sub' }, nbTimes(times(e)), f.kind === 'tail' ? ' · since yesterday' : ''), shiftProgress(e.window), e.mci ? h('div', { style: { marginTop: '6px' } }, mciBadge()) : null);
  } else if (f.kind === 'tomorrow') {
    const e = f.entry;
    say(h('div', { class: 'big' }, h('span', { class: 'hero-when' }, 'Tomorrow'), h('span', { class: 'sr-only' }, ' · '), heroName(e)), h('div', { class: 'sub' }, nbTimes(times(e))), shiftProgress(e.window), e.mci ? h('div', { style: { marginTop: '6px' } }, mciBadge()) : null);
  } else if (!info.hasRota && md.overnightTail) say(h('div', { class: 'big' }, 'Off, after a night'), h('div', { class: 'sub' }, `Your night ended ${fmtTime(md.overnightTail.window.end)}. No rota for ${MONTHS[now.getMonth()]} yet: import it to see the rest of the month.`));
  else if (!info.hasRota) say(h('div', { class: 'big' }, `No rota for ${MONTHS[now.getMonth()]} yet`), h('div', { class: 'sub' }, `So these days are unknown, not off. ${rotaHow()} Excel and PDF both work.`), h('div', { style: { marginTop: '10px' } }, importButton()));
  else if (!gpNow) say(h('div', { class: 'big' }, `No GP rota for ${MONTHS[now.getMonth()]}`), h('div', { class: 'sub' }, 'Other schedules are loaded, but your shifts come from the GP rota.'), h('div', { style: { marginTop: '10px' } }, importButton()));
  else if (info.mine && info.mine.shift.kind === 'leave') { hero.classList.add('mood-leave'); hero.append(MOOD.leaveMark()); say(h('div', { class: 'big mood-word' }, 'LEAVE'), h('div', { class: 'sub' }, info.mine.shift.label && !/^leave$/i.test(info.mine.shift.label) ? `${info.mine.shift.label}. Enjoy it.` : 'Enjoy it.'), offFacts(now)); }
  else if (md.noHours) say(h('div', { class: 'big' }, md.noHours.shift.label || md.noHours.code), h('div', { class: 'sub' }, `A working day (${md.noHours.code}); the rota gives no hours for it.`));
  else if (md.afterNight) { hero.classList.add('mood-rest'); hero.append(MOOD.restMark()); say(h('div', { class: 'big mood-word' }, 'REST'), h('div', { class: 'sub' }, `Off after your night, which ended ${fmtTime(md.overnightTail.window.end)}. Sleep first; the day stays light.`), offFacts(now)); }
  else { hero.classList.add('mood-off'); say(MOOD.offMark('OFF'), offFacts(now)); }
  if (md.field && md.er && f.kind !== 'tomorrow') { const o = f.entry === md.field ? md.er : md.field; say(h('div', { class: 'small hero-next hero-ot' }, h('span', { class: 'muted' }, 'Also today '), nbTimes(`${o.shift.label}${o.window ? ` ${fmtTime(o.window.start)}–${fmtTime(o.window.end)}` : ''}`))); }
  // what comes next: tonight's shift while you're still on last night's; otherwise tomorrow
  if (f.kind === 'tail' && md.today) say(h('div', { class: 'small hero-next' }, h('span', { class: 'muted' }, 'Next '), nbTimes(shiftText(md.today.shift)), ` · in ${fmtDur(Math.max(1, Math.round((md.today.window.start - now) / 60000)))}`));
  else if (f.kind !== 'tomorrow' && !missing && !hero.classList.contains('mood-off') && !hero.classList.contains('mood-rest') && !hero.classList.contains('mood-leave')) { const t = tomorrowText(now, tmr); if (t) say(h('div', { class: 'small hero-next' }, h('span', { class: 'muted' }, 'Tomorrow '), typeof t === 'string' ? nbTimes(t) : t)); }
  if (f.entry?.shift.type === 'N' && (f.kind === 'today' || f.kind === 'tail')) { hero.classList.add('mood-night'); hero.prepend(MOOD.starField()); }
  else if (f.entry?.shift.type === 'D' && (f.kind === 'today' || f.kind === 'done')) hero.classList.add('mood-day');
  if (f.entry && !missing) hero.classList.add(`hk-${f.entry.field ? 'fm' : /^[DNE]$/.test(f.entry.shift.type) ? f.entry.shift.type : 'other'}`);
  // colour = place, here as on every tile (2.21): the card takes the colour of where you work; day, evening or night is how deep it is
  if (f.entry && !missing) { const pc = placeCls(f.entry.shift).replace(/^pl /, ''); if (pc) hero.className += ` hp ${pc}`; }
  const offDay = hero.classList.contains('mood-off') || hero.classList.contains('mood-rest') || hero.classList.contains('mood-leave');
  hero.append(h('div', { class: 'hero-grid' }, words, gpNow && s.me && !missing && !offDay ? dayDial(now) : null));
  const nu = nextUp(now); if (nu) hero.append(nu);
  if (!missing && f.kind !== 'done' && f.kind !== 'none') { const tm = heroTeam(f); if (tm) hero.append(tm); }
  if (!missing) { const ot = heroOvertime(f, now); if (ot) hero.append(ot); }
  if (s.me) hero.append(weekStrip(now));
  return hero;
}

// ---- the day dial: 24 hours around a ring; shift, commute, sleep, calendar and plan drawn as arcs ----
function dayDial(date) {
  const s = S();
  const k = keyOf(date);
  const blocks = citrusBlocks(date), { busy, today, overnightTail } = dayBusy(s, date, rt.events[k] || [], blocks);
  const C = 110, rOuter = 92, w = 14;
  const ang = (min) => (min / 1440) * 2 * Math.PI - Math.PI / 2;
  const pt = (r, min) => [C + r * Math.cos(ang(min)), C + r * Math.sin(ang(min))];
  const svgNS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(svgNS, tag); for (const [k2, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k2, v); for (const c of kids.flat()) if (c) e.append(c); return e; };
  const arc = (r, a, b, cls, extra = {}) => {
    a = Math.max(0, Math.min(1440, a)); b = Math.max(0, Math.min(1440, b)); if (b - a < 2) return null;
    if (b - a >= 1439) return el('circle', { cx: C, cy: C, r, fill: 'none', 'stroke-width': w, ...extra });
    const [x1, y1] = pt(r, a), [x2, y2] = pt(r, b);
    const large = b - a > 720 ? 1 : 0;
    return el('path', { d: `M${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${large} 1 ${x2.toFixed(1)},${y2.toFixed(1)}`, fill: 'none', 'stroke-width': w, 'stroke-linecap': 'butt', ...extra });
  };
  const paths = [];
  const push = (r, a, b, stroke, extra = {}) => { const p = arc(r, a, b, '', extra); if (p) { p.setAttribute('stroke', stroke); paths.push(p); } };
  // base ring
  paths.push(el('circle', { cx: C, cy: C, r: rOuter, fill: 'none', stroke: 'var(--line)', 'stroke-width': w }));
  // a calendar event that is the shift itself (the overtime he also put on his calendar) must not paint over the shift's colour
  const shiftArc = busy.find(b => b.kind === 'shift'), isShift = (b) => shiftArc && b.kind === 'event' && Math.min(b.end, shiftArc.end) - Math.max(b.start, shiftArc.start) >= 0.7 * Math.max(b.end - b.start, shiftArc.end - shiftArc.start);
  for (const b of busy) {
    if (isShift(b)) continue;
    // the shift's arc is drawn in its place's colour (deeper for a night); the kind-of-day colours only stand in for a place Opus has no colour for
    const tailArc = b.kind === 'shift' && overnightTail && b.start === 0, arcShift = b.kind === 'shift' ? (tailArc ? overnightTail.shift : today?.shift) : null, pc = arcShift ? placeCls(arcShift).replace(/^pl /, '') : '';
    const kindColor = today?.shift.type === 'N' || tailArc ? 'var(--dial-night, var(--night))' : today?.field ? 'var(--dial-fm, #2fb5a6)' : today?.shift.type === 'E' ? 'var(--dial-eve, var(--day))' : 'var(--dial-day, var(--day))';
    const color = b.kind === 'shift' ? (pc && !/pl-sf/.test(pc) ? `var(${/pp-N/.test(pc) ? '--pn' : '--pl'}, ${kindColor})` : kindColor) : b.kind === 'sleep' ? 'var(--line2)' : b.kind === 'event' ? 'var(--blue)' : b.kind === 'protected' ? 'var(--dim)' : 'var(--orange)';
    push(rOuter, b.start, Math.min(1440, b.end), color, { ...(b.kind === 'sleep' ? { 'stroke-dasharray': '2 3' } : {}), ...(pc ? { class: `dial-shift ${pc}` } : {}) });
  }
  // commute = thin inner marks around shift
  for (const p of blocks) push(rOuter - w - 4, p.start, p.end, 'var(--orange)', { 'stroke-width': 5 });   // what Citrus planned (read only)
  // hour ticks
  const ticks = [];
  for (let hh = 0; hh < 24; hh += 3) { const [x1, y1] = pt(rOuter + w / 2 + 3, hh * 60), [x2, y2] = pt(rOuter + w / 2 + (hh % 6 ? 6 : 9), hh * 60); ticks.push(el('line', { x1, y1, x2, y2, stroke: 'var(--dim)', 'stroke-width': 1.5 })); }
  const labels = [0, 6, 12, 18].map(hh => { const [x, y] = pt(rOuter - w - 16, hh * 60); return el('text', { x, y: y + 3.5, 'text-anchor': 'middle', 'font-size': 9, fill: 'var(--dim)' }, String(hh)); });
  // now marker
  const nowMin = sameDay(date, new Date()) ? minsOf(new Date()) : null;
  const marker = nowMin == null ? null : (() => { const [x1, y1] = pt(rOuter - w / 2 - 3, nowMin), [x2, y2] = pt(rOuter + w / 2 + 3, nowMin); // the pip: the family's "now" mark, a small seed sitting on the ring and pointing out from the centre
    const [px, py] = pt(rOuter + w / 2 + 7, nowMin), deg = (nowMin / 1440) * 360;
    return el('g', { class: 'now' }, el('line', { x1, y1, x2, y2, stroke: 'var(--orange)', 'stroke-width': 3, 'stroke-linecap': 'round' }),
      el('path', { class: 'pip', d: 'M0 -6.5C3.6 -6.5 4.8 -1.5 3.9 2.4C3.2 5.6 -3.2 5.6 -3.9 2.4C-4.8 -1.5 -3.6 -6.5 0 -6.5Z', transform: `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${deg.toFixed(1)})` })); })();
  // the centre names the shift you are on now: last night's until it ends, then today's (beta T10-02: 03:00 mid-night said "post-night")
  const nowD = new Date(), tailLive = overnightTail && sameDay(date, nowD) && nowD < overnightTail.window.end, cur = tailLive ? overnightTail : today;
  const nh = !cur ? myDay(s, date).noHours : null, done = cur && !tailLive && nowD >= shiftWindow(date, today.shift).end;
  const short = (c) => { const t = String(c || ''); return t.length <= 4 ? t : t.split(/\s+/).map(x => x[0]).join('').slice(0, 4).toUpperCase(); };
  // the place's picture stands over its name, in the place's colour
  const pic = (sh, dim) => { const name = sh.field ? zoneOf(sh).icon : placeKey(sh); if (!hasIcon(name)) return null; const x = iconShape(name), c = dim ? { style: 'color: var(--muted)' } : {};
    return el('g', { class: `dial-zi ${placeCls(sh).replace(/^pl /, '')}`, transform: `translate(${C - 15} ${C - 47}) scale(1.25)`, ...c }, el('path', { d: x.fill, 'fill-rule': 'evenodd', fill: 'currentColor' }), x.line ? el('path', { d: x.line, fill: 'none', stroke: 'currentColor', 'stroke-width': x.width, 'stroke-linecap': 'round' }) : null); }, has = cur && (cur.field ? hasIcon(zoneOf(cur.shift).icon) : hasIcon(placeKey(cur.shift)));
  const centre = cur ? [el('text', { x: C, y: C + (has ? 3 : -4), 'text-anchor': 'middle', 'font-size': 20, 'font-weight': 800, fill: done ? 'var(--muted)' : 'var(--text)' }, cur.field ? siteName(cur.code, cur.shift) : short(siteName(cur.code, cur.shift))), pic(cur.shift, done), el('text', { x: C, y: C + (has ? 19 : 14), 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--muted)' }, tailLive ? `until ${fmtTime(overnightTail.window.end)}` : done ? 'done ✓' : `${fmtMin(today.shift.hours.start)}–${fmtMin(today.shift.hours.end)}`)]
    : nh ? [el('text', { x: C, y: C - 2, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 800, fill: 'var(--text)' }, short(nh.code)), el('text', { x: C, y: C + 14, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--muted)' }, 'working · no hours')]
    : [el('text', { x: C, y: C + 5, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: 'var(--muted)' }, overnightTail ? 'post-night' : 'free')];
  const w0 = cur ? (tailLive ? overnightTail.window : shiftWindow(date, today.shift)) : null;
  const said = !cur ? (nh ? `${nh.code}, working, no hours in the rota` : overnightTail ? 'off after a night' : 'no shift') : nowD < w0.start ? `${shiftName(cur.code, cur.shift)} ${fmtTime(w0.start)}–${fmtTime(w0.end)}, starts in ${fmtDur(Math.round((w0.start - nowD) / 60000))}` : nowD < w0.end ? `${shiftName(cur.code, cur.shift)} until ${fmtTime(w0.end)}, ${fmtDur(Math.round((w0.end - nowD) / 60000))} left` : `${shiftName(cur.code, cur.shift)} done`;
  const svg = el('svg', { viewBox: `0 0 ${2 * C} ${2 * C}`, class: 'dial', role: 'img', 'aria-label': `Your day as a 24-hour ring: ${said}${nowMin != null ? `; now ${fmtTime(nowD)}` : ''}` }, ...paths, ...ticks, ...labels, marker, ...centre);
  return svg;
}

// next 7 days at a glance
const hh24 = (m) => pad2(Math.floor((((m % 1440) + 1440) % 1440) / 60));
/** People from the day's rotas → short names that stay unique ("Ahmed A." / "Ahmed E."), used by the hero, the board and the brief (beta T01-05). */
/** A one-word rota name ("Wed") reads like a weekday or a stray word: it keeps its "Dr" (beta T1-26). */
const keepDr = (p, n) => { const w = String(p.name || '').replace(/^Dr\.?\s*/i, '').trim().split(/\s+/).filter(Boolean); return w.length === 1 && /^dr\b/i.test(String(p.name)) ? `Dr ${w[0][0].toUpperCase()}${w[0].slice(1)}` : n; };
function namerFor(...infos) { const names = TM.shortNames(infos.flatMap(i => (i?.entries || []).map(e => e.person))); return (p) => keepDr(p, names.get(personKeyOf(p)) || firstName(p.name)); }
/**
 * Hero names: unique among everyone on that day (doctors AND nurses), your saved nickname for a friend linked to the row,
 * a surname initial when a first name is also a friend's ("Sara K." next to your friend Sara M.), and never a 1–2 letter stub
 * like "Al" (beta T04-09).
 */
function teamNamer(s, info, date) {
  const nurses = N.nurseRotas(s).filter(r => r.year === date.getFullYear() && r.month === date.getMonth() + 1).flatMap(r => r.people);
  const people = [...(info?.entries || []).map(e => e.person), ...nurses], names = TM.shortNames(people);
  const bare = (n) => String(n || '').replace(/^Dr\.?\s*/i, '').trim().split(/\s+/).filter(Boolean);
  return (p) => {
    const k = personKeyOf(p), nick = DIR.contactOf(k).nick; if (nick) return nick;   // the nickname from your contact card
    let n = names.get(k) || firstName(p.name); const w = bare(p.name);
    if (n.length <= 2 && w.length > 1) n = `${w[0]} ${w[1]}`;
    return keepDr(p, n);
  };
}
/**
 * Above the fold: who you are with on the shift the hero describes (f from heroFocus) — colleagues at YOUR site who share part of
 * your shift (the same list as the day sheet), nurses only when posted or tipped, and the specialist covering your site with their hours.
 */
function heroTeam(f) {
  const info = f.info, mine = info?.mine; if (!f.entry || !mine || mine.shift.kind !== 'work') return null;
  const s = S(), site = mine.shift.site || '', team = TM.teamAtSite(info), nm = teamNamer(s, info, f.date), MAX = 8;
  const pill = (name, sub, onClick, cls = '', label = '') => h('button', { class: `tm-pill ${cls}`, onClick, 'aria-label': label || null }, name, sub ? h('small', {}, sub) : null);
  const line = (label, kids) => kids.filter(Boolean).length ? h('div', { class: 'tm-line' }, h('span', { class: 'tm-lab' }, label), h('div', { class: 'tm-pills' }, kids)) : null;
  const span = (e) => { const x = e.shift.hours; return `${hh24(x.start)}–${hh24(x.end)}`; };
  const shortSite = site.replace(/ office clinic/i, ' clinic');
  const docs = team.rows.slice(0, MAX).map(r => pill([T.isFav(s, personKeyOf(r.entry.person)) ? art('star', { size: 20 }) : null, nm(r.entry.person)], r.same ? '' : span(r.entry), () => personSheet(r.entry.person), r.same ? 'same' : '', `${r.entry.person.name}, ${r.entry.shift.label} ${span(r.entry)}`));
  if (team.rows.length > MAX) docs.push(pill(`+${team.rows.length - MAX}`, '', () => daySheet(f.date), 'more', 'Everyone at your site'));
  if (!team.rows.length) docs.push(h('span', { class: 'tm-alone' }, site ? `Alone at ${shortSite}` : `${mine.shift.label}: no site team`));   // Admin day, HQ, SF: no clinical team (beta T1-11)
  const others = team.others || [], shownElse = others.slice(0, 3), restElse = others.slice(3), restN = restElse.reduce((a, o) => a + o.n, 0);
  // one quiet line at the end, not a pill per place: at 08:55 the question is who is with you and who is on call
  const elsewhere = shownElse.length ? [h('button', { class: 'tm-else', onClick: () => daySheet(f.date), 'aria-label': `Elsewhere: ${others.map(o => `${o.n} at ${o.site}`).join(', ')}. Open the day` }, 'Elsewhere: ', [...shownElse.map(o => `${siteShort(o.site).replace(/^Day · /, '')} ${o.n}`), restElse.length ? `+${restN} more` : ''].filter(Boolean).join(' · '), ' ›')] : [];
  // nurses: a 25% guess on three of fourteen nurses is noise; show who is confirmed (or heard), and the rest as one count (beta T01-16)
  let nurses = [];
  if (N.nurseRotas(s).length) {
    // the board opens on the shift's own day (yesterday's for a night after midnight), not wherever it was left (beta T04-15)
    const w = N.workingWithMe(s, f.date, mine), goN = () => { go('nurses', f.date); };
    if (w?.hasNurses) {
      // a pill that names a nurse opens that nurse
      // confirmed, then heard, then a guess from last time (labelled as a guess, never as "heard"), then the ones history points at you
      const tip = (r) => r.guess ? pill(nm(r.person), 'last time?', () => personSheet(r.person), 'maybe guess', `${r.person.name}, a guess from where they went last time`) : pill(nm(r.person), 'heard', () => personSheet(r.person), 'maybe', `${r.person.name}, heard to be with you`);
      nurses = [...w.confirmed.map(r => pill(nm(r.person), '', () => personSheet(r.person), 'same', `${r.person.name}, posted with you`)), ...(w.tipped || []).map(tip),
        ...(w.likely || []).slice(0, 2).map(r => pill(nm(r.person), 'likely', () => personSheet(r.person), 'maybe guess', `${r.person.name}, likely with you from past postings`))].slice(0, 5);
      const rest = w.possible.length - Math.min(2, (w.likely || []).length);
      if (rest > 0) nurses.push(pill(`${rest} could be sent`, nurses.length ? '' : 'post them', goN, 'ghost', `${rest} nurses could be posted with you: open the Nurses board`));
      else if (!nurses.length) nurses.push(pill('Nurses board', '', goN, 'ghost', 'Open the Nurses board'));
    }
  }
  // the specialist who covers your site; on a site with no specialist rota loaded, say so instead of showing nothing (beta T01-17)
  const kind = /upper/i.test(site) ? 'uv' : /lower/i.test(site) ? 'lv' : '', loadedKind = kind && info.rotas.some(r => r.unitKind === kind || (r.covers || []).includes(kind));
  // who is in at this minute leads (an FSED day doctor who left at 21:00 is not the one on call at 00:30, beta T1-06)
  const nowD = new Date(), isOn = (e) => { const w = shiftWindow(f.date, e.shift); return w && w.start <= nowD && nowD < w.end ? 1 : 0; };
  const overl = (list) => { const m = overlapModel(mine, list); return (m?.rows || []).map(r => r.entry).sort((a, b) => isOn(b) - isOn(a)); };
  let spec = kind ? overl(info[kind]) : [], specLab = 'Specialist';
  if (!spec.length) { const fs = overl(info.fsed); if (fs.length) { spec = fs; specLab = 'FSED on call'; } }
  const specPills = spec.slice(0, 2).map(e => pill(nm(e.person), span(e), () => personSheet(e.person), '', `${e.person.name}, ${e.shift.label} ${span(e)}`));
  if (kind && !loadedKind) specPills.push(h('span', { class: 'tm-note' }, `${kind === 'uv' ? 'Upper' : 'Lower'} Village specialist rota not loaded`));
  // a small thing you kept about someone who is on with you: two at most, one each, the newest
  const around = [...team.rows.map(r => r.entry.person), ...(N.nurseRotas(s).length ? N.workingWithMe(s, f.date, mine)?.confirmed || [] : []).map(r => r.person)], said = around.map(p => [p, factsOf(p)[0]]).filter(x => x[1]).slice(0, 2);
  const kept = said.length ? h('div', { class: 'tm-facts' }, said.map(([p, x]) => h('button', { class: 'tm-fact', onClick: () => personSheet(p) }, h('b', {}, nm(p)), ` ${x.text}`))) : null;
  const rows = [line('With you', docs), kept, line(specLab, specPills), line('Nurses', nurses), elsewhere[0]].filter(Boolean);
  return rows.length ? h('div', { class: 'tm' }, rows) : null;
}

/** Today's overtime crew, from the overtime sheet: who is at your place with you, else one quiet line of who is out and where. */
function heroOvertime(f, now) {
  const s = S(), date = f.entry ? f.date || now : now, on = [...FT.teamOn(s, date).values()]; if (!on.length) return null;
  const mine = FM.fieldOn(s, date), withMe = FT.withYou(s, date, mine), rest = on.filter(x => !withMe.includes(x)), nm = teamNamer(s, dayInfo(s, date), date), when = startOfDay(date) > startOfDay(now) ? ' tomorrow' : '';
  const pill = (x, sub) => h('button', { class: 'tm-pill', onClick: () => personSheet(x.person), 'aria-label': `${x.person.name}, overtime at ${zoneFull(x.shift)}` }, nm(x.person), sub ? h('small', {}, sub) : null), line = (label, kids) => h('div', { class: 'tm-line' }, h('span', { class: 'tm-lab ot' }, label), h('div', { class: 'tm-pills' }, kids));
  return h('div', { class: 'tm tm-ot' }, withMe.length ? line(`On overtime with you${when}`, withMe.map(x => pill(x))) : null, rest.length ? line(`${withMe.length ? 'Other overtime' : `On overtime${when}`}`, [...rest.slice(0, 6).map(x => pill(x, zoneOf(x.shift).short)), rest.length > 6 ? h('button', { class: 'tm-pill more', onClick: () => daySheet(date) }, `+${rest.length - 6}`) : null]) : null);
}

/** What you kept in the journal about a person of the rota (Citrus › Mind › Journal › People). */
function factsOf(p) { return rt.hub.facts?.length ? JL.factsFor(rt.hub.facts, p, Object.values(S().rotas || {}).flatMap(r => r.people)) : []; }
/** "Tue 10 Nov, D1 Day · Upper Village 08:00–20:00" — the name a screen reader gives a day button. */
function dayLabel(d, info = dayInfo(S(), d)) {
  const f = info.field, ot = f ? `overtime at ${zoneFull(f.shift)}${f.shift.hours ? ` ${fmtMin(f.shift.hours.start)}–${fmtMin(f.shift.hours.end)}`.replace(/\s+/g, ' ') : ''}` : '';
  const t = rotaDayLabel(d, info); if (!ot) return t;
  // on a day the rota leaves free (or does not cover) the overtime shift is the day
  return /, (off|no rota loaded|you are not in this rota|pick your row to see your shift)$/.test(t) ? `${t.replace(/, [^,]+$/, '')}, ${ot}` : `${t}, and ${ot}`;
}
function rotaDayLabel(d, info) {
  const sh = info.mine?.shift, base = `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (!info.mine && (!info.hasRota || !S().me && !TM.hasGpRota(info))) return `${base}, no rota loaded`;
  if (!info.mine) return `${base}, ${S().me ? 'you are not in this rota' : 'pick your row to see your shift'}`;   // unknown, not off (beta T02-05)
  if (sh?.kind === 'work' && !sh.hours) return `${base}, ${siteName(info.mine.code, sh)} (work, no hours in the rota)`;
  if (!sh || sh.kind === 'off') { const t = myDay(S(), d).overnightTail; return t ? `${base}, off after your night (${siteName(t.code, t.shift)} until ${fmtTime(t.window.end)})` : `${base}, off`; }
  if (sh.kind === 'leave') return `${base}, ${sh.label}`;
  return `${base}, ${siteName(info.mine.code, sh)} ${sh.hours ? shiftText(sh) : sh.label}`;
}
function weekStrip(from) {
  const s = S();
  const strip = h('div', { class: 'week', style: { marginTop: '14px' } });
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i); const info = dayInfo(s, d); const sh = info.mine?.shift, unknown = !info.mine && !TM.hasGpRota(info);
    // a month with no rota is unknown, not a week of days off (beta T01-08, T10-05)
    const fld = info.field, otOnly = fld && sh?.kind !== 'work' && sh?.kind !== 'leave';
    const cls = otOnly ? 'fm' : unknown ? 'unk' : !sh || sh.kind === 'off' ? 'off' : sh.kind === 'leave' ? 'leave' : (/^[DNE]$/.test(sh.type) ? sh.type : 'other');
    if (otOnly) { strip.append(held(h('button', { class: `wd k-fm ${placeCls(fld.shift)} ${i === 0 ? 'today' : ''}`, 'aria-label': dayLabel(d, info), onClick: () => { rt.rotaSel = d; daySheet(d); } }, h('div', { class: 'd' }, DAY_SHORT[d.getDay()]), h('div', { class: 'n' }, d.getDate()), h('span', { class: 'code fm', title: fld.shift.label }, zoneTile(fld.shift)), fld.shift.hours ? h('small', { class: 'wh' }, hoursOf(fld.shift)) : null), d)); continue; }
    strip.append(held(h('button', { class: `wd k-${cls} ${sh ? placeCls(sh) : ''} ${i === 0 ? 'today' : ''} ${unknown ? 'unk' : ''} ${fld ? 'has-fm' : ''}`, 'aria-label': dayLabel(d, info), title: unknown ? `No rota for ${MONTHS[d.getMonth()]} yet` : null, onClick: () => { rt.rotaSel = d; daySheet(d); } },
      h('div', { class: 'd' }, DAY_SHORT[d.getDay()]), h('div', { class: 'n' }, d.getDate()),
      h('span', { class: `code ${cls}`, title: info.mine?.code ? shiftName(info.mine.code, sh) : null }, unknown ? '?' : !info.mine || sh.kind === 'off' ? MOOD.sprout() : siteTile(sh.kind === 'leave' ? 'Leave' : shortCode(siteName(info.mine.code, sh)), sh)),
      sh?.kind === 'work' && sh.hours ? h('small', { class: 'wh' }, hoursOf(sh)) : null), d));
  }
  // this Sunday–Saturday week (the labour-law week) against the weekly limit; the strip above runs from today, so the bar names its own dates (beta T01-15)
  const ws = addDays(startOfDay(from), -startOfDay(from).getDay()), we = addDays(ws, 7), cap = L.settings(s).weeklyH || 48; let mins = 0;
  for (const w of L.windows(s, ws, we)) mins += Math.max(0, Math.min(w.end, we) - Math.max(w.start, ws)) / 60000;
  const missing = [...new Set(Array.from({ length: 7 }, (_, i) => addDays(ws, i)).filter(d => { const x = dayInfo(s, d); return !x.mine && !TM.hasGpRota(x); }).map(d => MONTHS[d.getMonth()].slice(0, 3)))];
  const otH = Math.round(FM.minutesIn(s, ws, we) / 6) / 10;   // overtime (field medicine) is its own schedule: said beside the rota's hours, never mixed into the weekly limit
  if (!mins) return otH ? h('div', {}, strip, h('div', { class: 'wk-hours' }, h('span', { class: 'small' }, h('b', {}, `${otH}h`), ' overtime this week'))) : strip;
  const total = Math.round((mins / 6 + otH * 10)) / 10;
  const hrs = Math.round(mins / 6) / 10, pct = Math.min(100, hrs / cap * 100), over = hrs - cap;
  const range = `${DAY_SHORT[ws.getDay()]} ${ws.getDate()}–${DAY_SHORT[addDays(we, -1).getDay()]} ${addDays(we, -1).getDate()}`;
  const said = missing.length && over <= 0 ? ` so far · ${missing.join(', ')} not loaded` : ` this week · ${over > 0 ? `${Math.round(over * 10) / 10}h over ${cap}h` : `${Math.round(-over * 10) / 10}h left of ${cap}h`}`;
  return h('div', {}, strip, h('div', { class: 'wk-hours', title: `Week ${range}` }, h('div', { class: 'wk-bar' }, h('i', { class: over > 0 ? 'over' : '', style: { width: `${pct}%` } })), h('span', { class: 'small' }, ...(otH
    // the hours you really work lead; the rota's part is what the weekly limit counts
    ? [h('b', {}, `${total}h`), missing.length && over <= 0 ? ` so far (${missing.join(', ')} not loaded): ` : ' this week: ', `${hrs}h rota`, over > 0 ? h('span', { class: 'late' }, ` (${Math.round(over * 10) / 10}h over ${cap}h)`) : null, h('span', { class: 'wk-ot' }, ` + ${otH}h overtime`)]
    : [h('b', {}, `${hrs}h`), said]), h('span', { class: 'dim' }, ` · ${range}`))));
}

const MCI_WHY = 'MCI 2nd physician: if a mass-casualty incident happens near FSED (the 24-hour Free Standing Emergency Department) or the park clinics (Six Flags; Aqua Arabia, which is nurses and paramedics only; both open park hours), you are moved there immediately';
function mciBadge() {
  // a phone has no hover: a tap says what the badge means
  return h('button', { class: 'mci-quiet', title: MCI_WHY, 'aria-label': 'MCI 2nd: what is this?', onClick: () => toast(MCI_WHY, '', { ms: 9000 }) }, 'MCI 2nd');
}
/** Shift as a progress bar: how far through, time left, when it ends. */
function shiftProgress(w) {
  const now = Date.now(), total = Math.max(1, w.end - w.start), pct = Math.max(0, Math.min(1, (now - w.start) / total)), left = Math.round((w.end - now) / 60000);
  const toStart = Math.round((w.start - now) / 60000), label = now < w.start ? (toStart < 1 ? 'Starting now' : `Starts in ${fmtDur(toStart)}`) : now < w.end ? (left < 1 ? `Ending now · ${fmtTime(w.end)}` : `${fmtDur(left)} left · ends ${fmtTime(w.end)}`) : 'Shift done ✓';
  return h('div', { class: 'sp-wrap' }, h('div', { class: 'sp-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(pct * 100), 'aria-label': 'Shift progress' }, h('i', { style: { width: `${Math.round(pct * 100)}%` } })), h('div', { class: `small ${now < w.end ? 'orange' : 'muted'}` }, label));
}
/** The next calendar event or accepted plan block today. */
function nextUp(date) {
  const k = keyOf(date), now = Date.now(), items = [];
  for (const ev of rt.events[k] || []) { if (ev.allDay) continue; const t = +new Date(ev.start); if (t > now) items.push({ t, title: ev.title, src: 'calendar' }); }
  for (const p of citrusBlocks(date)) { const t = +atMin(date, p.start); if (t > now) items.push({ t, title: p.title || 'Citrus plan', src: 'plan' }); }
  items.sort((a, b) => a.t - b.t); const n = items[0]; if (!n) return null;
  return h('div', { class: 'next-up' }, h('span', { class: 'nu-dot' }), h('span', { class: 'grow ellipsis' }, h('b', {}, n.title)), h('span', { class: 'dim small' }, `${fmtTime(new Date(n.t))} · in ${fmtDur(Math.round((n.t - now) / 60000))}`));
}
let boardPick = '';   // the site you tapped; otherwise the board follows the shift you're on
/**
 * Who is in, hour by hour. Day, evening and night shifts overlap on one axis, so handovers and thin hours are obvious.
 * Before last night's shifts end, their crew is on the board (left of 00:00) and counted "in now"; tonight's crew is not (beta T01-01).
 */
function shiftBoard(info, md = null) {
  const s = S(), now = new Date(), isToday = sameDay(info.date, now), nowMin = isToday ? minsOf(now) : null;
  const prev = isToday ? dayInfo(s, addDays(info.date, -1)) : null, bySite = { ...info.bySite };
  if (prev) for (const [site, list] of Object.entries(prev.bySite)) { const all = TM.withLastNight(bySite[site] || [], list, nowMin); if (all.length) bySite[site] = all; }
  const tail = md?.overnightTail && now < md.overnightTail.window.end ? md.overnightTail : null, cur = (tail || md?.today || info.mine)?.shift, mine = cur ? (cur.site || cur.label) : '';
  // shifts without a site (Admin day, SF, a project) share one "Other" chip instead of one chip each (beta T1-25)
  for (const k of Object.keys(bySite)) { const e0 = bySite[k][0]; if (!e0?.shift.site && k !== mine) { (bySite.Other ||= []).push(...bySite[k]); delete bySite[k]; } }
  const sites = Object.keys(bySite).sort((a, b) => (b === 'Other' ? -1 : a === 'Other' ? 1 : 0) || bySite[b].length - bySite[a].length); if (!sites.length) return null;
  const site = sites.includes(boardPick) ? boardPick : sites.includes(mine) ? mine : sites[0], meKey = s.me ? personKeyOf({ id: s.me.id, name: String(s.me.name || '') }) : '', nm = namerFor(info, prev);
  const m = boardModel(bySite[site], { nowMin, meKey, keyOf: personKeyOf, wrap: false }); if (!m.rows.length) return null;
  const span = m.axisEnd - m.axisStart, pct = (t) => `${((t - m.axisStart) / span * 100).toFixed(2)}%`, MAXROWS = 14, rows = m.rows.slice(0, MAXROWS);
  const grid = [];
  for (let t = Math.ceil(m.axisStart / 180) * 180; t <= m.axisEnd; t += 180) grid.push(h('span', { class: `bd-tick ${((t % 1440) + 1440) % 1440 === 0 ? 'mid' : ''}`, style: { left: pct(t) } }, h('small', {}, hh24(t))));
  const heat = h('div', { class: 'bd-heat', 'aria-hidden': 'true' }, m.hours.map(x => h('i', { title: `${hh24(x.t)}:00 · ${x.n} in`, style: { opacity: m.peak ? (0.12 + 0.88 * x.n / m.peak).toFixed(2) : 0.12 } })));
  const hmm = (t) => `${hh24(t)}:${pad2(((t % 60) + 60) % 60)}`;
  const summary = m.now == null ? `${m.rows.length} doctor${m.rows.length === 1 ? '' : 's'} across the day` : `${m.nowCount} in now${m.next ? ` · ${hmm(m.next.t)}: ${[m.next.arrive ? `${m.next.arrive} arrive${m.next.arrive === 1 ? 's' : ''}` : '', m.next.leave ? `${m.next.leave} leave${m.next.leave === 1 ? 's' : ''}` : ''].filter(Boolean).join(', ')}` : ''}`;
  return h('div', { class: 'card board' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Who’s in'), h('span', { class: 'dim tiny' }, summary)),
    sites.length > 1 ? h('div', { class: 'bd-sites' }, sites.map(x => h('button', { class: `c-chip ${x === site ? 'on' : ''} ${plc(bySite[x][0]?.entry?.shift)}`, 'aria-pressed': x === site ? 'true' : 'false', style: { '--c': 'var(--pl, var(--orange))' }, title: x, onClick: () => { boardPick = x; render(); } }, siteShort(x), h('small', {}, bySite[x].length)))) : null,
    h('div', { class: 'bd-plot' },
      h('div', { class: 'bd-axis' }, h('div', { class: 'bd-name' }), h('div', { class: 'bd-track bd-top' }, heat, ...grid)),
      ...rows.map(r => { const w = (r.x1 - r.x0) / span, wide = w > 0.2, txt = `${siteName(r.code, r.entry.shift) || r.type} ${hh24(r.start)}–${hh24(r.end)}`;
        return h('button', { class: `bd-row ${r.me ? 'me' : ''} ${r.prev ? 'prev' : ''}`, onClick: () => personSheet(r.entry.person), title: `${r.name} · ${r.label} ${hmm(r.start)}–${hmm(r.end)}${r.prev ? ' (since yesterday)' : ''}` },
          h('span', { class: 'bd-name' }, h('span', { class: 'av' }, initials(r.name)), h('span', { class: 'ellipsis' }, r.me ? 'You' : nm(r.entry.person))),
          h('span', { class: 'bd-track' }, h('i', { class: `bd-bar ${r.type} ${placeCls(r.entry.shift)}`, style: { left: pct(r.x0), width: `${(w * 100).toFixed(2)}%` } }, wide ? txt : siteName(r.code, r.entry.shift) || r.type))); }),
      m.now != null ? h('div', { class: 'bd-overlay' }, h('i', { class: 'bd-now', style: { left: pct(m.now) } })) : null),
    m.rows.length > MAXROWS ? h('div', { class: 'dim tiny' }, `+${m.rows.length - MAXROWS} more at ${site}`) : null,
    m.rows.some(r => r.prev) ? h('div', { class: 'tiny dim bd-foot' }, 'Hatched bars started yesterday evening.') : null);
}

// ── iPhone: no share sheet into web apps, and installing is a manual step, so say how
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
function iosCard(loaded) {
  if (!isIOS()) return null;
  const ui = getUi(), installed = isStandalone();
  if (loaded && (installed || ui.iosHint === 'off')) return null;
  return h('div', { class: 'card ios-card' }, h('div', { class: 'ios-ic', 'aria-hidden': 'true' }, art('mobile')),
    h('div', { class: 'grow' }, h('div', { class: 'title' }, 'On iPhone'),
      h('ol', { class: 'small' },
        installed ? null : h('li', {}, 'Add Opus to your Home Screen: tap Share ', ico('share', 16), ' at the bottom of Safari, then ', h('b', {}, 'Add to Home Screen'), '. It then opens full screen, like an app.'),
        h('li', {}, 'Rota from WhatsApp: open the file, tap Share ', ico('share', 16), ' › ', h('b', {}, 'Save to Files'), ', then ', h('b', {}, 'Import'), ' here and pick it from Files.')),
      loaded ? h('button', { class: 'btn sm ghost', style: { marginTop: '6px' }, onClick: () => { setUi({ iosHint: 'off' }); render(); } }, 'Got it') : null));
}

// ── putting Opus on the phone, for someone new. Android gives the page an install prompt to open from a button; an iPhone has only words,
// and there it has to come first: the Home Screen app keeps its own storage, so what was imported in the browser is not in it.
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { installEvt = e; if (alone()) { e.preventDefault(); if (rt.view === 'today' && !topSheet()) render(); } });
addEventListener('appinstalled', () => { installEvt = null; if (rt.view === 'today' && !topSheet()) render(); });
function installCard(loaded) {
  const ios = isIOS(), android = /Android/.test(navigator.userAgent), ui = getUi(); if (isStandalone() || !(ios || android) || (loaded && ui.iosHint === 'off')) return null;
  const card = (title, ...kids) => h('div', { class: 'card ios-card install-card' }, h('div', { class: 'ios-ic', 'aria-hidden': 'true' }, art('mobile')), h('div', { class: 'grow' }, h('div', { class: 'title' }, title), ...kids,
    loaded ? h('button', { class: 'btn sm ghost', style: { marginTop: '6px' }, onClick: () => { setUi({ iosHint: 'off' }); render(); } }, 'Not now') : null));
  if (ios) return card(loaded ? 'Put Opus on your Home Screen' : 'First: put Opus on your Home Screen',
    h('ol', { class: 'small' }, h('li', {}, 'Tap Share ', ico('share', 16), ' in the browser. No Share button? Tap ', h('b', {}, '•••'), ' first.'), h('li', {}, 'Tap ', h('b', {}, 'Add to Home Screen'), ', then ', h('b', {}, 'Add'), '.'), h('li', {}, 'Open Opus from its new icon and import your rota there.')),
    h('div', { class: 'tiny dim' }, loaded ? 'The app on your Home Screen starts empty: import the rota there again, or save a backup here (Settings) and restore it there. Safari can clear a page you have not opened for a week; it does not clear the app.' : 'Do this before you import: what you import in the browser does not move into the app.'));
  return card('Put Opus on your phone',
    installEvt ? h('button', { class: 'btn primary sm', style: { margin: '6px 0' }, onClick: async () => { const e = installEvt; installEvt = null; try { await e.prompt(); await e.userChoice; } catch {} render(); } }, 'Install Opus')
      : h('div', { class: 'small' }, 'In Chrome, tap ', h('b', {}, '⋮'), ', then ', h('b', {}, 'Add to Home screen'), ' or ', h('b', {}, 'Install app'), '.'),
    h('div', { class: 'tiny dim' }, 'Then a rota on WhatsApp goes straight in: open the file, tap Share and pick Opus. It also works without internet.'));
}

/** First run: one card, three steps (import → pick your row → sign in), instead of four "import" calls on one screen (beta T10-17). */
function onboardingCard() {
  const touch = matchMedia('(pointer: coarse)').matches;
  const dz = h('div', { class: 'dropzone' }, h('div', {}, touch ? 'Your rota: Excel, PDF or a picture of it' : 'Drop your rota here: Excel, PDF or a picture of it'), h('div', { class: 'small', style: { marginTop: '8px' } }, importButton()));
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('over'); importFiles([...e.dataTransfer.files]); });
  const step = (n, title, sub, done = false) => h('li', { class: `ob-step ${done ? 'done' : ''}` }, h('span', { class: 'ob-n' }, done ? '✓' : n), h('div', {}, h('b', {}, title), h('div', { class: 'tiny dim' }, sub)));
  return h('div', { class: 'card onboard' },
    typeof DecompressionStream === 'undefined' ? h('div', { class: 'small late', style: { marginBottom: '8px' } }, isIOS() ? 'This iPhone needs a newer iOS (16.4 or later) before Opus can read Excel files. Update it in the iPhone’s Settings, General, Software Update.' : 'This browser is too old to read Excel files. Update it first.') : null,
    h('div', { class: 'ob-hero' }, h('div', { class: 'ob-mark', 'aria-hidden': 'true' }), h('div', {}, h('h2', {}, 'Welcome to Opus'), h('p', { class: 'small muted' }, 'Your shifts, your team, your month and your career, all from the rota you already get.'))),
    h('ol', { class: 'ob-steps' }, step(1, 'Import your rota', isIOS() ? 'In WhatsApp open the rota file, tap Share, then Save to Files. Then tap Import here and pick it.' : 'The monthly rota (Excel or PDF), as it comes on WhatsApp. Add the nurses’ and specialists’ sheets too if you have them.'), step(2, 'Pick your row', 'Opus asks which person in the rota is you.'), solo() ? null : step(3, 'Sign in with Google (optional)', family() ? 'Settings › Backup › Google: rotas dropped in Drive import by themselves, and your work from Citrus comes over.' : 'Settings › Backup › Google: your shifts in your calendar, and your data kept safe in your own Drive.', G.isSignedIn())),
    h('p', { class: 'tiny dim ob-privacy' }, art('lock', { size: 20 }), ' ', solo() ? 'Your data stays on this phone. Nobody else, not even the person who gave you Opus, can see it.' : 'Your data stays on this device and, if you sign in, in your own Google Drive. Nobody else, not even the person who made Opus, can see it.'),
    // after "Not now" the work may still be in Citrus: one line to bring it over (T5-15)
    S().migrated?.from === 'skipped' && (rt.signedIn || S().google?.connected) ? h('div', { class: 'small', style: { margin: '6px 0' } }, 'Your rotas may still be in Citrus. ', h('button', { class: 'linkish', onClick: () => migrateNow() }, 'Bring them over')) : null,
    dz, alone() ? h('div', { class: 'row small muted', style: { marginTop: '10px', justifyContent: 'center' } }, 'New phone?', restoreButton('Restore your backup file', 'btn sm ghost')) : null);
}

function onCallCard(info, { now = null, nm = namerFor(info) } = {}) {
  const groups = [], personPill = (e) => pillOf(e, null, nm);
  // with `now` (a night's tail), only who is on at this minute: the day crew of the shift's date has gone home
  const on = (e) => { if (!now) return true; const w = shiftWindow(info.date, e.shift); return !!w && w.start <= now && now < w.end; };
  info = now ? { ...info, fsed: info.fsed.filter(on), uv: info.uv.filter(on), lv: info.lv.filter(on) } : info;
  const fsedD = info.fsed.filter(e => e.shift.type === 'D'), fsedN = info.fsed.filter(e => e.shift.type === 'N');
  if (info.fsed.length) groups.push(h('div', { class: 'site-group' }, h('h3', {}, 'FSED on call'),
    h('div', { class: 'people' }, ...fsedD.map(e => personPill(e)), ...fsedN.map(e => personPill(e)))));
  if (info.uv.length) groups.push(h('div', { class: 'site-group' }, h('h3', {}, 'Upper Village specialist'), h('div', { class: 'people' }, ...info.uv.map(e => personPill(e)))));
  if (info.lv.length) groups.push(h('div', { class: 'site-group' }, h('h3', {}, 'Lower Village specialist'), h('div', { class: 'people' }, ...info.lv.map(e => personPill(e)))));
  if (!groups.length) groups.push(h('div', { class: 'muted small' }, 'No specialist rota loaded for this month'));
  if (info.mci.length) groups.push(h('div', { class: 'mci-line' }, h('span', { class: 'dim tiny', title: 'Moved to the incident site if a mass-casualty incident happens near FSED' }, 'MCI 2nd: '), info.mci.map(e => h('button', { class: 'mci-name', title: e.person.name, onClick: () => personSheet(e.person) }, nm(e.person)))));
  return h('div', { class: 'card' }, h('div', { class: 'title' }, now ? 'On call now' : 'On call'), ...groups);
}

function eventsCard(date) {
  const k = keyOf(date);
  const evs = (rt.events[k] || []).sort((a, b) => a.start - b.start);
  const quick = h('form', { class: 'row', style: { marginTop: '8px' }, onSubmit: async (e) => {
    e.preventDefault(); const v = quick.q.value.trim(); if (!v) return;
    const parsed = parseQuick(v, date);
    if (!G.isSignedIn()) return toast('Sign in to Google (Settings) to add events');
    try { const ev = await G.createEvent(S().settings.calendarIds?.[0] || 'primary', { ...parsed, tag: 'quick' }); (rt.events[keyOf(ev.start)] ||= []).push(ev); cacheEvents(); quick.reset(); toast('Added to calendar', 'ok'); render(); }
    catch (err) { toast(err.message, 'err'); }
  } }, h('input', { name: 'q', 'aria-label': 'Quick add an event', placeholder: 'Quick add: "Dentist Tue 3pm 1h"', style: { flex: 1, minWidth: '0', background: 'var(--bg2)', border: '1px solid var(--line)', borderRadius: '10px', padding: '9px 12px' } }), h('button', { class: 'btn sm primary', 'aria-label': 'Add event' }, '+'));
  return h('div', { class: 'card' }, h('div', { class: 'title' }, `Calendar · ${relDay(date)}`),
    evs.length ? h('div', { class: 'list' }, ...evs.map(ev => h('div', { class: 'item' },
      h('div', { class: 'col', style: { minWidth: '52px' } }, h('b', { class: 'small' }, ev.allDay ? 'all day' : fmtTime(ev.start)), ev.allDay ? null : h('span', { class: 'tiny dim' }, fmtTime(ev.end))),
      h('div', { class: 'grow' }, h('div', { class: 'name ellipsis' }, ev.title), ev.location ? h('div', { class: 'meta ellipsis' }, ev.location) : null),
      ev.htmlLink ? h('a', { href: ev.htmlLink, target: '_blank', rel: 'noopener', class: 'btn sm ghost', 'aria-label': 'Open in Google Calendar', title: 'Open in Google Calendar' }, ico('open')) : null)))
      : h('div', { class: 'muted small' }, G.isSignedIn() ? 'Nothing in your calendar' : 'Sign in to Google (Settings) to see your calendar here'),
    quick);
}

// "Dentist Tue 3pm 1h" / "Call mum 18:30" / "Gym tomorrow 7am 90m"
function parseQuick(text, base) {
  let t = text, date = startOfDay(base), start = 9 * 60, dur = 60;
  const dayRe = (i) => new RegExp(`\\b(${DAY_NAMES[i]}|${DAY_SHORT[i]})\\b`, 'i');   // whole words: "Wedding" is not Wednesday
  const dayIdx = DAY_SHORT.findIndex((d, i) => dayRe(i).test(t));
  if (/\btomorrow\b/i.test(t)) { date = addDays(date, 1); t = t.replace(/\btomorrow\b/i, ''); }
  else if (dayIdx >= 0) { let diff = (dayIdx - date.getDay() + 7) % 7; if (diff === 0) diff = 7; date = addDays(date, diff); t = t.replace(dayRe(dayIdx), ''); }
  const dm = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(t);
  if (dm) { date = new Date(dm[3] ? (+dm[3] < 100 ? 2000 + +dm[3] : +dm[3]) : date.getFullYear(), +dm[2] - 1, +dm[1]); t = t.replace(dm[0], ''); }
  const tm = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(t);
  if (tm) { let hh = +tm[1]; const mm = +(tm[2] || 0); const ap = (tm[3] || '').toLowerCase(); if (ap === 'pm' && hh < 12) hh += 12; if (ap === 'am' && hh === 12) hh = 0; if (!ap && hh < 7) hh += 12; start = hh * 60 + mm; t = t.replace(tm[0], ''); }
  const du = /(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins)\b/i.exec(t);
  if (du) { dur = /^h/i.test(du[2]) ? Math.round(+du[1] * 60) : +du[1]; t = t.replace(du[0], ''); }
  const title = t.replace(/\s+/g, ' ').replace(/\bat\b\s*$/i, '').trim() || 'Event';
  return { title, start: atMin(date, start), end: atMin(date, start + dur) };
}

// ---------------- ROTA ----------------
/** Is "me" a row in any of these (non-nurse) rotas? Without it every day would read "off" (beta T02-05). */
function meInRotas(rotas, s = S()) { return !!s.me && rotas.some(r => !isNurseRota(r) && r.people.some(p => isMe(s, p))); }
/** "Nov 2026 · GP rota, FSED, Upper Village, Nurses" chips, one per month (beta T02-18). */
function loadedMonths(s = S()) {
  const by = new Map(); for (const r of Object.values(s.rotas)) { const k = `${r.year}-${pad2(r.month)}`; (by.get(k) || by.set(k, []).get(k)).push(r); }
  return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([k, rs]) => { const [y, m] = k.split('-').map(Number);
    return h('button', { class: 'chip', title: rs.map(r => UNIT_LABEL[r.unitKind] || r.unit).join(', '), onClick: () => { rt.rotaMonth = new Date(y, m - 1, 1); render(); } }, `${MONTHS[m - 1].slice(0, 3)} ${y} · ${rs.length} file${rs.length > 1 ? 's' : ''}`); });
}
/** The planned leave you pencilled in for a month that has no rota yet still shows (it lives in your corrections). */
const pencilled = (s, k) => { const x = s.swaps?.[k]; return x && interpretCode(x.code || '', {}, 'gp').kind === 'leave' ? x : null; };
/** One calendar cell. known: the month has a rota that has you in it; otherwise a day is "?" (unknown), never "off". */
function calCell(date, info, known, todayK) {
  const s = S(), k = keyOf(date), mine = known ? info.mine : null, shift = mine?.shift, pen = !mine ? pencilled(s, k) : null;
  const tail = known && (!shift || shift.kind === 'off') ? myDay(s, date).overnightTail : null;
  const fld = info.field, otOnly = fld && !pen && shift?.kind !== 'work' && shift?.kind !== 'leave';   // overtime on a day the rota leaves free: it is the day's shift
  const cls = otOnly ? 'fm' : pen ? 'leave' : !known ? 'unk' : !shift || shift.kind === 'off' ? 'off' : shift.kind === 'leave' ? 'leave' : (/^[DNE]$/.test(shift.type) ? shift.type : 'other');
  const txt = otOnly ? zoneTile(fld.shift) : pen ? siteTile('Leave', { kind: 'leave' }) : !known ? '?' : !shift || shift.kind === 'off' ? MOOD.sprout() : siteTile(shift.kind === 'leave' ? 'Leave' : shortCode(siteName(mine.code, shift)), shift);
  const evs = rt.events[k] || [], plan = citrusBlocks(date), logged = !!s.shiftLog?.[k]?.rating, withN = mine && shift.kind === 'work' ? overlapCount(info) : 0, pcls = otOnly ? placeCls(fld.shift) : pen ? placeCls({ kind: 'leave' }) : known && shift ? placeCls(shift) : '';
  const open = () => { rt.rotaSel = date; daySheet(date); };
  const flags = [`k-${cls}`, pcls, k === todayK ? 'today' : '', k < todayK ? 'past' : '', [5, 6].includes(date.getDay()) ? 'weekend' : '', rt.rotaSel && keyOf(rt.rotaSel) === k ? 'sel' : '', mine?.mci ? 'mci' : '', mine?.swap || pen ? `swap sk-${SW.kindOf(S().swaps?.[k]) || 'fix'}` : '', tail && !otOnly ? 'tail' : '', logged ? 'logged' : '', fld && !otOnly ? 'has-fm' : ''].filter(Boolean).join(' ');
  return held(h('div', { class: `day ${flags}`, role: 'button', tabindex: '0', 'aria-label': dayLabel(date, info), onClick: open, onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } },
    h('span', { class: 'n' }, date.getDate()),
    h('span', { class: `code ${cls}` }, txt), tileTime(otOnly ? fld.shift : shift),
    withN ? h('span', { class: 'tiny dim with', title: `${withN} colleague${withN > 1 ? 's' : ''} at your site for at least half of your shift` }, `+${withN}`) : null,
    (evs.length || plan.length) ? h('span', { class: 'dots' }, ...Array.from({ length: Math.min(3, evs.length + plan.length) }, () => h('i'))) : null), date);
}
/** A code that fits a calendar cell: "Riyadh Season" → "RS", "Nairyiah Project" → "NP"; normal codes (D1, N2, SF) unchanged. */
const shortCode = (c) => { const t = String(c || '').trim(); if (t.length <= 4) return t; const w = t.split(/[\s/\\-]+/).filter(Boolean); return (w.length > 1 ? w.map(x => x[0]).join('') : t).slice(0, 4).toUpperCase(); };
/** "Eve" over "10–22" under the place on a calendar tile (the tile's label already says it in words). */
const tileTime = (sh) => { const p = partOf(sh), t = hoursOf(sh); return p || t ? h('span', { class: 'cal-t', 'aria-hidden': 'true' }, p ? h('span', {}, p) : null, t ? h('small', {}, t) : null) : null; };
function renderRota({ compact = false } = {}) {
  const s = S();
  const m = rt.rotaMonth;
  const y = m.getFullYear(), mo = m.getMonth() + 1, MON = MONTHS[mo - 1];
  const rotas = Object.values(s.rotas).filter(r => r.year === y && r.month === mo), known = meInRotas(rotas, s);
  const head = h('div', { class: 'row', style: { marginBottom: '10px' } },
    h('button', { class: 'btn icon', 'aria-label': 'Previous month', onClick: () => { rt.rotaMonth = new Date(y, mo - 2, 1); render(); } }, '‹'),
    h('h2', { class: 'grow cal-month', style: { textAlign: 'center', fontSize: '20px', margin: 0 } }, h('span', {}, `${MON} ${y}`), hint(`What the codes and colours in ${MON} mean`, null, { sheet: () => calendarKeySheet(rotas, known) })),
    h('button', { class: 'btn icon', 'aria-label': 'Next month', onClick: () => { rt.rotaMonth = new Date(y, mo, 1); render(); } }, '›'));
  // the grid is always drawn: events, plans and pencilled leave show in a month with no rota too, and a day can be opened (beta T02-18)
  const grid = h('div', { class: 'cal' });
  const first = new Date(y, mo - 1, 1), todayK = keyOf(new Date()), days = new Date(y, mo, 0).getDate();
  for (let i = 0; i < first.getDay(); i++) grid.append(h('div', { class: 'day pad' }));
  for (let d = 1; d <= days; d++) { const date = new Date(y, mo - 1, d); grid.append(calCell(date, dayInfo(s, date), known, todayK)); }
  // why days show "?": no rota for the month, nobody picked as you, or you're not a row in what's loaded
  const others = rotas.map(r => UNIT_LABEL[r.unitKind] || r.unit).join(', ');
  const banner = !rotas.length ? h('div', { class: 'cal-note' }, h('div', { class: 'grow' }, h('b', {}, `No rota for ${MON} ${y} yet`), h('span', { class: 'tiny dim' }, 'Days show “?” until it is imported. Events, plans and planned leave still show.')),
      h('div', { class: 'row wrap' }, importButton('Import'), h('button', { class: 'btn', onClick: () => XU.leaveSheet() }, ico('leave'), 'Plan leave')))
    : !s.me ? h('div', { class: 'cal-note' }, h('div', { class: 'grow' }, h('b', {}, 'Which row is you?'), h('span', { class: 'tiny dim' }, 'Pick it once and the calendar shows your shifts.')), h('button', { class: 'btn primary', onClick: () => mePicker() }, 'Pick your row'))
    : !known ? h('div', { class: 'cal-note warn' }, h('div', { class: 'grow' }, h('b', {}, `You’re not in the ${MON} rotas loaded`), h('span', { class: 'tiny dim' }, `Loaded: ${others}. Opus has you as ${s.me.name}${s.me.id ? ` (ID ${s.me.id})` : ''}: import the GP rota, or pick your row. No day here counts as off until then.`)),
      h('div', { class: 'row wrap' }, importButton('Import GP rota'), h('button', { class: 'btn', onClick: () => mePicker() }, 'Pick your row')))
    : null;
  const used = new Set([...grid.querySelectorAll('.code')].map(c => c.classList[1])), places = new Map(), later = !!grid.querySelector('.pp-E, .pp-N');
  for (let d = 1; known && d <= days; d++) { const sh = dayInfo(s, new Date(y, mo - 1, d)).mine?.shift, k = placeKey(sh); if (k && !places.has(k)) places.set(k, sh); }
  // the key names only what this month really shows: ten bubbles under every month taught nothing
  const key = [['fm', 'Overtime', 'pl pl-ot pp-D'], ['unk', '? Rota not loaded']].filter(([c]) => used.has(c) || c === 'fm' && grid.querySelector('.has-fm')), has = (q) => !!grid.querySelector(q);
  const calCard = h('div', { class: `card cal-card ${rt.calSlide ? `slide-${rt.calSlide}` : ''}` }, banner, h('div', { class: 'cal-head' }, ...DAY_SHORT.map(x => h('span', {}, x))), grid,
    h('div', { class: 'chips cal-key', style: { marginTop: '10px' } }, ...[...places].map(([k, sh]) => h('span', { class: `chip pl pl-${k} pp-D` }, icon(k, 14), k === 'leave' || k === 'admin' ? placeWords(k) : `${placeOf(sh) ? `${placeOf(sh)} ` : ''}${placeWords(k)}`)), later ? h('span', { class: 'chip deep-key', title: 'Deeper colour: evening, then night' }, h('i'), h('i'), h('i'), 'Day, evening, night') : null, ...key.map(([c, l, chipCls]) => h('span', { class: `chip ${chipCls || c}` }, l)), has('.day.mci') ? h('span', { class: 'chip mci' }, 'MCI 2nd') : null, has('.day.tail') ? h('span', { class: 'chip tail-key' }, h('i'), 'After a night') : null,
      ...[['sk-swap', 'Swap'], ['sk-gave', 'I covered'], ['sk-got', 'Covered for me'], ['sk-cancel, .day.sk-fix, .day.sk-leave', 'Other change']].filter(([c]) => has(`.day.${c}`)).map(([c, l]) => h('span', { class: 'chip swap-key' }, h('i', { class: c.startsWith('sk-cancel') ? 'sk-fix' : c }), l)), has('.day.logged') ? h('span', { class: 'chip log-key' }, h('i'), 'Rated') : null),
    );
  // a sideways flick on the month changes it (2.23); the arrows beside the month's name do the same
  rt.calSlide = ''; onSwipe(calCard, { left: () => { rt.calSlide = 'l'; rt.rotaMonth = new Date(y, mo, 1); render(); }, right: () => { rt.calSlide = 'r'; rt.rotaMonth = new Date(y, mo - 2, 1); render(); } });
  const out = [];
  if (compact) return [head, calCard];
  if (!rotas.length) {
    const loaded = loadedMonths(s);
    if (loaded.length) out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'Loaded rotas'), h('div', { class: 'chips' }, ...loaded)));
    return [h('h1', {}, 'Calendar'), head, h('div', { class: 'cols' }, h('div', {}, calCard), h('div', {}, ...out))];
  }
  // month numbers and the labor verdict only mean something when you are in the rota: "30 days off · All clear" was a lie (beta T02-05)
  const sum = known ? monthSummary(s, y, mo) : null;
  const monthNum = known ? XU.monthCard(y, mo) : null;   // its numbers repeat "Your month", so only one of the two is drawn (beta T01-27, T02-16)
  if (sum && !monthNum) out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'Your month'),
    h('div', { class: 'grid2' }, stat(sum.work, 'shifts'), stat(sum.nights, 'nights'), stat(`${sum.hours}h`, 'rostered hours'), stat(sum.off, 'days off')),
    h('div', { class: 'chips', style: { marginTop: '10px' } }, ...Object.entries(sum.siteCount).map(([k, v]) => h('span', { class: 'chip' }, `${k} × ${v}`)))));
  { const uc = CHU.updatesCard(); if (uc) out.push(uc); }
  // on a phone these two are the Month tab, one tap away: drawing them here again pushed the import button four screens down
  const inMonth = window.innerWidth < 900 && !CZ.custom(s).tabs.hidden.includes('month');
  if (monthNum && !inMonth) out.push(monthNum);
  if (known && !inMonth) { const lc = LU.laborCard(y, mo); if (lc) out.push(lc); }
  out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, hinted('Sources', 'How to bring a rota file in', isIOS() ? `Excel (.xlsx) or PDF. ${rotaHow()}` : 'Excel (.xlsx) or PDF. Fastest from WhatsApp: open the file, tap Share, pick Opus (Opus must be installed on the phone).')),
    h('div', { class: 'list' }, ...rotas.map(r => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'name' }, UNIT_LABEL[r.unitKind] || r.unit), h('div', { class: 'meta' }, `${r.people.length} people · ${r.sourceName || 'imported'} · ${new Date(r.importedAt).toLocaleDateString('en-GB')}`)),
      h('button', { class: 'btn sm ghost danger', onClick: () => { store.update(x => { const rotas = { ...x.rotas }; delete rotas[r.id]; let deleted = store.tombstone(x, `rota:${r.id}`); if (r.driveId) deleted = { ...deleted, [`drive:${r.driveId}`]: Date.now() }; return { ...x, rotas, deleted }; });
        toast(`${UNIT_LABEL[r.unitKind] || r.unit} ${MONTHS[r.month - 1]} removed`, 'ok', { ms: 8000, action: { label: 'Undo', run: () => { store.update(x => { const deleted = { ...(x.deleted || {}) }; delete deleted[`rota:${r.id}`]; if (r.driveId) delete deleted[`drive:${r.driveId}`]; return { ...x, rotas: { ...x.rotas, [r.id]: { ...r, importedAt: new Date().toISOString() } }, deleted }; }); render(); } } }); } }, 'Remove')))),
    h('div', { class: 'row wrap', style: { marginTop: '10px' } }, importButton('Import / update files'), G.isSignedIn() ? h('button', { class: 'btn', onClick: () => refreshAll(true) }, ico('cloud'), 'Pull from Drive') : null, known ? h('button', { class: 'btn', onClick: () => exportIcs(new Date(y, mo - 1, 1)) }, ico('calendar'), 'Export .ics') : null),
    ));
  // desktop: month grid on the left, everything else on the right
  return [h('h1', {}, 'Calendar'), head, h('div', { class: 'cols' }, h('div', {}, calCard), h('div', {}, ...out))];
}
/** The "?" by the month (2.21): the rota's own code list, which used to fill half the Calendar page, and how to read a day. */
function calendarKeySheet(rotas, known) {
  const gp = rotas.find(r => r.unitKind === 'gp'), lg = gp ? legendRows(gp) : null;
  sheet([h('h2', {}, lg ? 'Shift codes' : 'Reading the calendar'),
    h('p', { class: 'small muted' }, 'Each place has its own colour and picture. A deeper shade is an evening, the deepest a night, with a moon.'),
    lg ? h('div', { class: 'lg-rows' }, ...lg.rows.map(r => h('div', { class: `lg-row ${r.kind}` }, h('b', {}, r.codes), h('span', { class: 'grow' }, r.place ? h('b', { class: 'lg-place' }, r.place) : null, r.place ? ` ${r.what}` : r.what), r.hours ? h('span', { class: 'tiny dim lg-h' }, r.hours) : null))) : null,
    lg?.marks.length ? h('div', { class: 'tiny dim', style: { marginTop: '8px' } }, `Also marked in the rota by colour: ${lg.marks.join(' · ')}`) : null,
    known ? h('p', { class: 'small muted', style: { marginTop: '10px' } }, overtimeOn() ? 'Press a day to see who is on, add overtime or correct it.' : 'Press a day to see who is on, or to correct it.', ' Hold a day (or right click it) for the short menu. Swipe the month sideways to change it.') : null]);
}
const hh = (m) => pad2(Math.floor(m / 60) % 24);
const hm = (m) => `${hh(m)}:${pad2(m % 60)}`;
/** A shift's place classes without the tile's own background: for bars and swatches that only take the colour. */
const plc = (sh) => placeCls(sh).replace(/^pl /, '');
/** Your shift with everyone who shares part of it: bars on one axis, solid where they overlap yours, faded where they don't. */
function overlapCard(info, today) {
  const others = [...info.withMe, ...info.alsoAtSite], m = overlapModel(info.mine, others); if (!m) return null;
  const [a0, a1] = m.axis, W = a1 - a0, pct = (t) => `${((t - a0) / W * 100).toFixed(2)}%`, wpct = (x, y) => `${((y - x) / W * 100).toFixed(2)}%`;
  const same = new Set(info.withMe.map(e => personKeyOf(e.person)));
  const dup = (e) => m.rows.filter(r => firstName(r.entry.person.name) === firstName(e.person.name)).length > 1, label = (e) => { if (!dup(e)) return firstName(e.person.name); const w = e.person.name.replace(/^Dr\.?\s*/i, '').split(/\s+/); return `${w[0]} ${w[1]?.[0] || ''}.`.trim(); };
  const full = m.alone.length === 0, soloMin = m.alone.reduce((t, [x, y]) => t + (y - x), 0);
  const headline = !m.rows.length ? 'Nobody else overlaps your shift' : full ? `Someone is with you the whole shift` : `You’re on your own ${m.alone.map(([x, y]) => `${hm(x)}–${hm(y % 1440 || 1440)}`).join(', ')} (${fmtDur(soloMin)})`;
  const ticks = []; for (let t = Math.ceil(a0 / 180) * 180; t <= a1; t += 180) ticks.push(h('span', { class: 'ov-tick', style: { left: pct(t) } }, h('small', {}, hh(t))));
  // how many others are in with you, minute by minute → a coverage strip under your own bar
  const edges = [...new Set([m.me[0], m.me[1], ...m.rows.flatMap(r => [r.from, r.to])])].sort((x, y) => x - y), cov = [];
  for (let i = 0; i < edges.length - 1; i++) { const mid = (edges[i] + edges[i + 1]) / 2, n = m.rows.filter(r => r.from <= mid && mid < r.to).length; cov.push(h('i', { class: `ov-cv n${Math.min(n, 4)}`, title: `${hm(edges[i])}–${hm(edges[i + 1])}: ${n} with you`, style: { left: pct(edges[i]), width: wpct(edges[i], edges[i + 1]) } })); }
  const rows = m.rows.slice(0, 12).map(r => { const e = r.entry, sameShift = same.has(personKeyOf(e.person)), kind = e.shift.type;
    return heldPerson(e.person, h('button', { class: `ov-row ${sameShift ? 'same' : 'part'}`, onClick: () => personSheet(e.person), title: `${e.person.name} · ${e.shift.label} ${hm(r.start)}–${hm(r.end)}` },
      h('span', { class: 'ov-name' }, h('span', { class: 'av' }, initials(e.person.name)), h('span', { class: 'ellipsis' }, label(e))),
      h('span', { class: 'ov-track' }, h('i', { class: `ov-ghost ${kind} ${plc(e.shift)}`, style: { left: pct(r.start), width: wpct(r.start, r.end) } }), h('i', { class: `ov-in ${kind} ${plc(e.shift)}`, style: { left: pct(r.from), width: wpct(r.from, r.to) } })),
      h('span', { class: 'ov-pct' }, r.pct >= 0.995 ? 'all' : `${Math.round(r.pct * 100)}%`, h('small', {}, sameShift ? 'same shift' : `${fmtDur(r.overlap)} · ${kind}`))));
  });
  const type = today.shift.type;
  return h('div', { class: 'card ov' }, h('div', { class: 'title' }, 'Who shares your shift'), h('div', { class: `ov-head ${full ? 'ok' : 'warn'}` }, headline),
    h('div', { class: 'ov-plot' },
      // the band sits in a copy of the rows' own grid, so it lines up with the tracks at any width (it used to start late and run off, beta T02-09)
      h('div', { class: 'ov-row ov-bandrow', 'aria-hidden': 'true' }, h('span'), h('span', { class: 'ov-track' }, h('i', { class: 'ov-band2', style: { left: pct(m.me[0]), width: wpct(m.me[0], m.me[1]) } })), h('span')),
      h('div', { class: 'ov-axis' }, h('span', { class: 'ov-name' }), h('span', { class: 'ov-track' }, ...ticks)),
      h('div', { class: 'ov-row me' }, h('span', { class: 'ov-name' }, h('span', { class: 'av' }, 'You')), h('span', { class: 'ov-track' }, h('i', { class: `ov-in ${type} ${plc(today.shift)}`, style: { left: pct(m.me[0]), width: wpct(m.me[0], m.me[1]) } }, `${hm(m.me[0])}–${hm(m.me[1])}`)), h('span', { class: 'ov-pct' }, fmtDur(m.len))),
      h('div', { class: 'ov-row cov' }, h('span', { class: 'ov-name' }, h('span', { class: 'tiny dim' }, 'cover')), h('span', { class: 'ov-track' }, ...cov), h('span', { class: 'ov-pct' })),
      ...rows),
    m.rows.length > 12 ? h('div', { class: 'tiny dim' }, `+${m.rows.length - 12} more`) : null,
    h('div', { class: 'chips ov-key' }, h('span', { class: 'chip' }, h('i', { class: `ov-sw in ${type} ${plc(today.shift)}` }), 'with you'), h('span', { class: 'chip' }, h('i', { class: `ov-sw ghost ${type} ${plc(today.shift)}` }), 'their time outside your shift'),
      h('span', { class: 'chip' }, h('i', { class: 'ov-sw n0' }), '0 alone', h('i', { class: 'ov-sw n1' }), '1', h('i', { class: 'ov-sw n2' }), '2', h('i', { class: 'ov-sw n3' }), '3+ others in')));
}
/** Colleagues at your site who share at least half of your shift: 2h of a 12h night is not company (beta T02-10). */
function overlapCount(info) { const m = info.mine && info.mine.shift.kind === 'work' ? overlapModel(info.mine, [...info.withMe, ...info.alsoAtSite]) : null; return m ? m.rows.filter(r => r.pct >= 0.5).length : 0; }
function stat(v, l) { return h('div', { class: 'stat' }, h('b', {}, v), h('span', {}, l)); }
/** "Today" / "Tomorrow" / "in 5 days" / "9 days ago": the header already shows the date, so this says how far (beta T02-26). */
function relWord(date, now = new Date()) { const n = Math.round((startOfDay(date) - startOfDay(now)) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`; }
/** The rota's own code for your day, before your correction. */
const rawCode = (info) => info.mine ? String(info.mine.person.days[info.date.getDate()] || '') : '';

function daySheet(date) {
  const s = S();
  const info = dayInfo(s, date);
  const { today, overnightTail, noHours, field, er } = myDay(s, date);
  const k = keyOf(date), known = meInRotas(info.rotas, s), past = k < keyOf(new Date()), swap = info.mine?.swap || pencilled(s, k);
  const raw = rawCode(info), rawSh = info.mine ? interpretFor(info.mine.rota, raw) : null;
  const tailLine = (t) => h('div', { class: 'sub ds-tail' }, `Until ${fmtTime(t.window.end)} you’re still on last night’s shift (${t.shift.label})`);
  const content = [h('div', { class: 'row ds-head' }, h('h2', { class: 'grow' }, `${DAY_NAMES[date.getDay()]} ${fmtDate(date)}`), h('span', { class: 'small muted' }, relWord(date)))];
  const otNote = (f) => [f.shift.marks ? h('div', { class: 'tiny dim' }, `Marked ${f.shift.marks} on the sheet; its code guide does not say what that means.`) : null, f.note ? h('div', { class: 'tiny dim' }, f.note) : null];
  if (today) content.push(h('div', { class: `card hero ${placeCls(today.shift) ? 'hp' : ''} ${placeCls(today.shift).replace(/^pl /, '')} ${today.field ? 'hero-fm hk-fm' : /^[DNE]$/.test(today.shift.type) ? `hk-${today.shift.type}` : ''}` }, h('div', { class: 'title' }, today.field ? 'Overtime · field medicine' : 'Your shift'), h('div', { class: 'big' }, today.field ? [zoneIcon(zoneOf(today.shift).icon, 26), ' ', zoneOf(today.shift).name] : [placeIcon(today.shift, 26), placeIcon(today.shift, 26) ? ' ' : '', today.shift.label]), h('div', { class: 'sub' }, `${fmtTime(today.window.start)} – ${fmtTime(today.window.end)}${today.shift.hours.overnight ? ' (next morning)' : ''} · ${fmtDur(today.shift.hours.durationMin)}${today.field ? (zoneOf(today.shift).sub ? ` · ${zoneOf(today.shift).sub}` : '') : ` · ${siteName(today.code, today.shift)}`}`),
    overnightTail ? tailLine(overnightTail) : null,
    today.mci ? h('div', { style: { marginTop: '6px' } }, mciBadge()) : null, today.field ? otNote(today) : null));
  // overtime beside the rota's shift, or with a code the guide has no hours for: its own card
  if (field && field !== today) { const cl = FM.clash(er, field); content.push(h('div', { class: 'card fm-card' }, h('div', { class: 'title' }, 'Overtime · field medicine'), h('div', { class: 'name' }, zoneIcon(zoneOf(field.shift).icon, 20), ' ', zoneFull(field.shift)),
    h('div', { class: 'sub' }, field.window ? `${fmtTime(field.window.start)} – ${fmtTime(field.window.end)}${field.shift.hours.overnight ? ' (next morning)' : ''} · ${fmtDur(field.shift.hours.durationMin)}` : `${field.code}: the code guide has no hours for this code`), cl ? h('div', { class: 'small late' }, cl) : null, otNote(field))); }
  const team = [];   // who is on: drawn below your own day and its buttons
  if (today) { if (!today.field) { const oc = overlapCard(info, today); if (oc) team.push(oc); const nc = PU.withMeCard(info.date, info.mine); if (nc) team.push(nc); } }
  else if (info.mine?.shift.kind === 'leave' || (!info.mine && swap)) {
    // planned leave is your correction (VL): say so, and what it replaces (beta T02-22)
    const planned = /^VL$/i.test(swap?.code || '') || /planned leave/i.test(swap?.note || '');
    content.push(h('div', { class: 'card hero' }, h('div', { class: 'big' }, planned ? 'On leave (planned)' : (info.mine?.shift.label || 'On leave')),
      swap && rawSh?.kind === 'work' ? h('div', { class: 'sub' }, `Instead of ${siteName(raw, rawSh)} · ${rawSh.label}${rawSh.hours ? ` ${hoursShort(rawSh)}` : ''}`) : !info.hasRota ? h('div', { class: 'sub' }, `No rota for ${MONTHS[date.getMonth()]} yet, so Opus can’t tell which shift it replaces`) : null));
  }
  else if (!info.hasRota) content.push(h('div', { class: 'card hero' }, h('div', { class: 'big' }, overnightTail ? 'After your night' : 'Not known yet'), h('div', { class: 'sub' }, overnightTail ? `Your ${shiftName(overnightTail.code, overnightTail.shift)} ends ${fmtTime(overnightTail.window.end)}. ` : '', `No rota for ${MONTHS[date.getMonth()]} ${date.getFullYear()} is loaded.`), h('div', { class: 'row', style: { marginTop: '10px' } }, importButton('Import'))));
  else if (s.me && !known) content.push(h('div', { class: 'card hero' }, h('div', { class: 'big' }, 'You’re not in these rotas'), h('div', { class: 'sub' }, `Loaded for ${MONTHS[date.getMonth()]}: ${info.rotas.map(r => UNIT_LABEL[r.unitKind] || r.unit).join(', ')}. Import the GP rota or pick your row; until then this day is unknown, not off.`), h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn sm', onClick: () => { topSheet()?.remove(); mePicker(); } }, 'Pick your row'))));
  else if (noHours) content.push(h('div', { class: 'card hero' }, h('div', { class: 'title' }, 'Your day'), h('div', { class: 'big' }, noHours.shift.label || noHours.code), h('div', { class: 'sub' }, `Working (${noHours.code}); the rota gives no hours for it.`)));
  else if (s.me) content.push(h('div', { class: 'card hero' }, h('div', { class: 'big' }, overnightTail ? (overnightTail.window.end > new Date() ? `On ${shiftName(overnightTail.code, overnightTail.shift)} until ${fmtTime(overnightTail.window.end)}` : 'Off after night') : 'Day off'), overnightTail ? h('div', { class: 'sub' }, `Your ${shiftName(overnightTail.code, overnightTail.shift)} ends ${fmtTime(overnightTail.window.end)}; the rest of the day is yours`) : null));
  // cover is for days ahead (beta T02-02); a correction needs your row in the rota
  content.push(h('div', { class: 'row wrap ds-acts' }, known && !past && info.mine?.shift.kind === 'work' ? h('button', { class: 'btn grow', onClick: () => { topSheet()?.remove(); swapHelper(date); } }, 'Who could cover?') : null,
    known ? h('button', { class: 'btn grow', onClick: () => { topSheet()?.remove(); swapSheet(date); } }, info.mine?.swap ? 'Edit correction' : 'Correct this day') : null,
    s.me && overtimeOn() ? h('button', { class: 'btn grow', onClick: () => { topSheet()?.remove(); fieldSheet(date); } }, field ? 'Edit overtime' : '＋ Overtime shift') : null,
    field && Object.keys(s.kit || {}).length ? h('button', { class: 'btn primary grow', onClick: () => { topSheet()?.remove(); KU.openPart('now'); } }, 'Shift kit') : null,
    ATU.offered(k) ? h('button', { class: 'btn grow', onClick: () => { topSheet()?.remove(); ATU.open(k); } }, 'Arrival and swipes') : null));
  { const al = ATU.line(k); if (al) content.push(h('div', { class: 'small muted at-line' }, al.charAt(0).toUpperCase() + al.slice(1))); }
  content.push(...team);
  // all sites: yours first, then the places with a site name by how many are there, then the rest (Admin day, SF…) by name
  const nm = namerFor(info), pill = (e) => personPill(e, null, nm), mySite = info.mine?.shift.kind === 'work' ? (info.mine.shift.site || info.mine.shift.label) : '';
  const realSite = (k) => info.bySite[k].some(e => e.shift.site) ? 1 : 0;
  const siteOrder = Object.keys(info.bySite).sort((a, b) => (b === mySite) - (a === mySite) || realSite(b) - realSite(a) || (realSite(a) ? info.bySite[b].length - info.bySite[a].length : 0) || a.localeCompare(b));
  if (siteOrder.length) content.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'GP coverage'),
    ...siteOrder.map(site => {
      const list = info.bySite[site].sort((a, b) => (a.shift.type > b.shift.type ? 1 : -1)), plan = plannedCover(info, site);
      return h('div', { class: 'site-group' }, h('h3', {}, site, h('span', { class: 'tiny dim' }, `${list.length}`), plan ? h('span', { class: `tiny cov-plan ${plan.short ? 'late' : 'dim'}`, title: 'Planned in the rota’s own staffing rows' }, ` · planned ${plan.text}`) : null), h('div', { class: 'people' }, ...list.map(e => personPill(e, null, nm, placeOf(e.shift) ? ({ D: 'day', N: 'night', E: 'evening' })[e.shift.type] : null))));
    })));
  if (info.away?.length) content.push(h('div', { class: 'card' }, h('div', { class: 'title' }, `Elsewhere (${info.away.length})`), h('div', { class: 'tiny dim' }, 'Working, on a posting the rota gives no hours for.'), h('div', { class: 'people' }, ...info.away.map(pill))));
  if (info.fsed.length || info.uv.length || info.lv.length) content.push(onCallCard(info, { nm }));
  if (info.leave.length) content.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'On leave'), h('div', { class: 'people' }, ...info.leave.map(pill))));
  // on an overtime day the rota has you as off, but you are not
  const otTeam = FT.teamOn(s, date), otWith = FT.withYou(s, date, field), otName = (x) => personPill(x, null, nm, [zoneOf(x.shift).name, x.shift.hours ? `${fmtMin(x.shift.hours.start)}–${fmtMin(x.shift.hours.end)}` : ''].filter(Boolean).join(' '));
  if (otTeam.size) content.push(h('div', { class: 'card fm-card' }, h('div', { class: 'title' }, `On overtime (${otTeam.size})`), otWith.length ? h('div', {}, h('div', { class: 'small' }, h('b', {}, 'With you')), h('div', { class: 'people' }, ...otWith.map(otName))) : null, otTeam.size > otWith.length ? h('div', {}, otWith.length ? h('div', { class: 'small muted' }, 'Elsewhere') : null, h('div', { class: 'people' }, ...[...otTeam.values()].filter(x => !otWith.includes(x)).sort((a, b) => zoneOf(a.shift).name.localeCompare(zoneOf(b.shift).name)).map(otName))) : null));
  const offToday = (info.field ? info.off.filter(e => e !== info.mine) : info.off).filter(e => !otTeam.has(personKeyOf(e.person)));   // off in the rota, but on overtime: listed above
  if (offToday.length) content.push(h('div', { class: 'card' }, h('div', { class: 'title' }, `Off ${k === keyOf(new Date()) ? 'today' : 'that day'} (${offToday.length})`), h('div', { class: 'people' }, ...offToday.map(pill))));
  const evs = rt.events[k] || [];
  const plan = citrusBlocks(date);
  if (evs.length || plan.length) content.push(h('div', { class: 'card' }, h('div', { class: 'title' }, plan.length ? 'Calendar and plan' : 'Calendar'),
    ...evs.map(ev => h('div', { class: 'row small', style: { padding: '4px 0' } }, h('b', {}, ev.allDay ? 'all day' : fmtTime(ev.start)), h('span', {}, ev.title))),
    ...plan.map(p => h('div', { class: 'row small', style: { padding: '4px 0' } }, h('b', {}, fmtMin(p.start)), h('span', {}, p.title), h('span', { class: 'tiny dim' }, p.app ? ` · ${p.app}` : '')))));
  // the after-shift log for this day: rating, counts, note
  if (today && today.window.end <= new Date()) { const lg = s.shiftLog?.[k]; content.push(h('div', { class: 'card slog-day' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Shift log'), h('button', { class: 'btn sm ghost', onClick: () => { topSheet()?.remove(); DU.logSheet(k); } }, lg ? '✎ Edit' : '＋ Counts and a note')),
    lg?.rating ? h('div', { class: 'small' }, art(SL.MOODS[lg.rating - 1]), ' ', [`${lg.rating} of 5`, ...SL.COUNTS.filter(([c]) => Number.isFinite(lg[c])).map(([c, l]) => `${lg[c]} ${l.toLowerCase()}`)].join(' · '), lg.note ? h('div', { class: 'tiny dim' }, lg.note) : null) : DU.faces(k))); }
  if (info.mine?.swap) { const sw = info.mine.swap, kd = SW.kindOf(sw), who = sw.with ? { swap: `swapped with ${sw.with}`, gave: `you covered ${sw.with}`, got: `${sw.with} covered you` }[kd] || `with ${sw.with}` : '';
    content.splice(1, 0, h('div', { class: 'row small sw-line', style: { margin: '6px 0 10px' } }, h('span', { class: `chip sw-k ${kd}` }, SW.KIND_LABEL[kd]), h('span', { class: 'muted grow' }, [`rota: ${raw ? shiftName(raw, rawSh) : 'off'}`, who, sw.note].filter(Boolean).join(' · ')), SW.message(s, k) ? h('button', { class: 'btn sm', onClick: () => { topSheet()?.remove(); swapMessageSheet(k); } }, 'Message') : null)); }
  if (family()) content.push(h('div', { class: 'row wrap' }, h('a', { class: 'btn ghost grow', href: `${CITRUS_URL}?from=mandarin#plan`, target: '_blank', rel: 'noopener' }, 'Plan in Citrus ▸')));
  const r = sheet(content); r.box.parentElement.dataset.daySheet = k;
}

/** Add, change or remove your overtime (field medicine) shift on a day. The list is the code guide: place, clinic, hours. */
function fieldSheet(date) {
  const s = S(), k = keyOf(date), cur = s.field?.[k] || null, guide = FM.guide(s), curBase = cur ? FM.split(cur.code).base.toUpperCase() : '';
  const code = h('select', { 'aria-label': 'Overtime code' }, h('option', { value: '' }, '— pick the code on your sheet —'), ...guide.map(g => h('option', { value: g.code, selected: g.code.toUpperCase() === curBase ? '' : null }, FM.guideLine(g))),
    cur && !guide.some(g => g.code.toUpperCase() === curBase) ? h('option', { value: cur.code, selected: '' }, `${cur.code} (not in the guide: no hours)`) : null);
  const note = h('input', { placeholder: 'Note (optional)', maxlength: 200, value: cur?.note || '', 'aria-label': 'Note' }), err = h('div', { class: 'tiny field-err', 'aria-live': 'polite' });
  const save = (c) => { store.update(x => FM.set(x, k, c, note.value)); close(); toast(c ? 'Overtime saved' : 'Overtime removed', 'ok', { action: { label: 'Undo', run: () => store.update(x => store.revert(x, 'field', 'field', k, cur)) } }); render(); };
  const { close } = sheet([h('h2', {}, `Overtime on ${fmtDateShort(date)}`),
    h('p', { class: 'small muted' }, 'Field medicine is a schedule of its own beside the ER rota: importing a rota never changes it, and its hours are counted apart from your weekly limit.'),
    h('div', { class: 'field' }, h('label', {}, 'Where and when'), code), h('div', { class: 'field' }, h('label', {}, 'Note'), note), err,
    h('div', { class: 'row' }, h('button', { class: 'btn primary grow', onClick: () => {
      if (!code.value) { err.textContent = 'Pick the code your field schedule shows for this day.'; return; }
      const marks = cur && FM.split(cur.code).base.toUpperCase() === code.value.toUpperCase() ? FM.split(cur.code).marks : '';
      const next = FM.fieldOn(FM.set(s, k, code.value + marks), date), cl = FM.clash(myDay(s, date).er, next) || [-1, 1].map(i => { const n = myDay(s, addDays(date, i)); return FM.clash(n.er, next) || FM.clash(n.field, next); }).find(Boolean) || '';
      if (cl && !err.dataset.ok) { err.textContent = `${cl} Save again to keep it.`; err.dataset.ok = '1'; return; }
      save(code.value + marks); } }, 'Save'),
      cur ? h('button', { class: 'btn danger', onClick: () => save('') }, 'Remove') : null)]);
}
/** The rota's own planned staffing for a site that day ("Upper Village day 3"), next to who is rostered: "D 3/3 · N 2/2". */
function plannedCover(info, site) {
  const gp = info.rotas.find(r => r.unitKind === 'gp'); if (!gp?.coverage) return null;
  const d = info.date.getDate(), bits = []; let short = false;
  for (const [type, word] of [['D', 'day'], ['N', 'night'], ['E', 'evening']]) {
    const row = Object.entries(gp.coverage).find(([k]) => k.toLowerCase() === `${site} ${word}`.toLowerCase()); if (!row || row[1][d] == null) continue;
    const want = row[1][d], have = (info.bySite[site] || []).filter(e => e.shift.type === type).length; if (!want && !have) continue;
    if (have < want) short = true; bits.push(`${type} ${have}/${want}`);
  }
  return bits.length ? { text: bits.join(' · '), short } : null;
}
// Swap helper: who is off on this date, and which of my days they could take
function swapHelper(date) {
  const s = S();
  const info = dayInfo(s, date);
  const onOt = FT.teamOn(s, date), candidates = info.off.filter(e => !isMe(s, e.person) && !onOt.has(personKeyOf(e.person)));
  const prevN = dayInfo(s, addDays(date, -1)).entries.filter(e => e.shift.type === 'N').map(e => personKeyOf(e.person));
  // a day that has started is history: nobody can cover it now, so say that instead of listing who was off (D13 follow-up)
  if (startOfDay(date) < startOfDay(new Date())) { sheet([h('h2', {}, `Cover for ${fmtDateShort(date)}`), h('p', { class: 'small muted' }, 'This day is in the past. To record what really happened, use “Correct this day” in the day sheet.')]); return; }
  const sw = XU.swapBlock(date, personSheet);
  sheet([h('h2', {}, `Cover for ${fmtDateShort(date)}`), h('div', { class: 'small muted', style: { margin: '6px 0 12px' } }, `GP colleagues who are off that day${info.mine ? ` (you: ${shiftName(info.mine.code, info.mine.shift) || 'off'})` : ''}. Night-before is flagged.`),
    sw,
    h('div', { class: 'title', style: { margin: '10px 0 4px' } }, 'Anyone who is off'),
    h('div', { class: 'list' }, ...candidates.map(e => h('div', { class: 'item clickable', onClick: () => personSheet(e.person) },
      h('div', { class: 'avatar' }, initials(e.person.name)), h('div', { class: 'grow' }, h('div', { class: 'name' }, e.person.name), h('div', { class: 'meta' }, [e.person.title, prevN.includes(personKeyOf(e.person)) ? 'worked the night before' : '', ((n) => `${n} shared shift${n === 1 ? '' : 's'}`)(sharedShifts(s, personKeyOf(e.person)).length)].filter(Boolean).join(' · '))),
      telLink(e.person.mobile) ? h('a', { class: 'btn sm', href: telLink(e.person.mobile).wa, target: '_blank', rel: 'noopener', 'aria-label': `WhatsApp ${e.person.name}`, title: 'WhatsApp', onClick: ev => ev.stopPropagation() }, ico('chat')) : null)))]);
}

// ---------------- next month's rota reminder ----------------
// From the 22nd, while the rota you are in is not loaded for next month, say so (the files arrive late in the month). The rule
// is TM.rotaNudge; "Later" sleeps it for a few days on this device and it comes back until the rota is in.
const nudgeKey = (nm) => `mandarin.rotaNudge.${nm.getFullYear()}-${nm.getMonth() + 1}`;
function rotaReminder(now = new Date(), { ignoreSnooze = false } = {}) {
  const nm = new Date(now.getFullYear(), now.getMonth() + 1, 1); let until = 0;
  if (!ignoreSnooze) try { until = +localStorage.getItem(nudgeKey(nm)) || 0; } catch {}
  const r = TM.rotaNudge(S(), now, until); return r ? { ...r, key: nudgeKey(nm) } : null;
}
function rotaReminderCard(now = new Date()) {
  const r = rotaReminder(now); if (!r) return null;
  { const t = dayInfo(S(), now); if (S().me && !t.mine && !TM.hasGpRota(t)) return null; }   // this month's rota is missing too: the hero asks for that one first, never two asks at once
  const M1 = MONTHS[r.month.getMonth()], what = r.kind === 'gp' ? 'GP rota' : r.kind ? `${UNIT_LABEL[r.kind] || 'rota'}` : 'rota';
  const when = r.daysLeft <= 0 ? `${M1} has started` : r.daysLeft === 1 ? `${M1} starts tomorrow` : `${M1} starts in ${r.daysLeft} days`;
  const folder = G.knownFolderIds()[`${S().settings.driveFolder}/Rotas`];
  return h('div', { class: `banner rota-nudge ${r.urgent ? 'urgent' : ''}`, role: 'status' },
    h('span', { class: 'grow' }, h('b', {}, `${when} and its ${what} isn’t in Opus yet. `), r.others ? 'The schedule you loaded for it is not the one with your row. ' : '', rotaHow()),
    importButton('Import'),
    folder ? h('a', { class: 'btn sm ghost', href: `https://drive.google.com/drive/folders/${folder}`, target: '_blank', rel: 'noopener' }, 'Open Rotas') : null,
    h('button', { class: 'btn sm ghost', title: `Ask again in ${r.snoozeDays} day${r.snoozeDays > 1 ? 's' : ''}`, onClick: () => { try { localStorage.setItem(r.key, String(Date.now() + r.snoozeDays * 86400000)); } catch {} toast(`I’ll remind you again ${r.snoozeDays === 1 ? 'tomorrow' : `in ${r.snoozeDays} days`}`, 'ok'); render(); } }, 'Later'));
}
// ───────── Customise: what shows and in which order (synced; the interface above is per device)
const czOpen = new Set();   // open sections stay open when a tap re-renders Settings
function customiseCard(part = 'cards') {
  const c = CZ.custom(S()), set = (part, patch) => store.update(s => CZ.setCustom(s, part, patch));
  const sec = (title, sub, ...kids) => h('details', { class: 'cz-sec', open: czOpen.has(title), onToggle: (e) => { e.currentTarget.open ? czOpen.add(title) : czOpen.delete(title); } }, h('summary', {}, h('b', {}, title), h('small', {}, sub)), ...kids);
  const chip = (on, label, onClick, extra = {}) => h('button', { class: `chip ${on ? 'sel' : ''}`, 'aria-pressed': on ? 'true' : 'false', onClick, ...extra }, label);
  const tabRow = ([id, label]) => { const hidden = c.tabs.hidden.includes(id), i = c.tabs.order.indexOf(id);
    return h('div', { class: 'cz-row' }, h('span', { class: 'grow' }, label), h('button', { class: 'btn sm ghost', 'aria-label': `Move ${label} up`, disabled: i === 0, onClick: () => set('tabs', { order: CZ.move(c.tabs.order, id, -1) }) }, '↑'), h('button', { class: 'btn sm ghost', 'aria-label': `Move ${label} down`, disabled: i === c.tabs.order.length - 1, onClick: () => set('tabs', { order: CZ.move(c.tabs.order, id, 1) }) }, '↓'),
      id === 'today' ? h('span', { class: 'tiny dim cz-fixed' }, 'always') : chip(!hidden, hidden ? 'Hidden' : 'Shown', () => set('tabs', { hidden: CZ.toggleIn(c.tabs.hidden, id) }))); };
    const ns = S().settings?.nurseStaffing || {}, seat = (k, id) => (ns[k] || {})[id] ?? (N.TYPICAL[k] || {})[id] ?? '';
  const commuteSec = () => sec('Commute', 'minutes to each site, for the dial and Tonight', ...Object.entries({ ...(S().rules?.commute || {}) }).map(([site, m]) => h('div', { class: 'cz-row' }, h('span', { class: 'grow small' }, site === 'default' ? 'Any other site' : site), h('input', { type: 'number', min: 0, max: 180, value: m, class: 'cz-num', 'aria-label': `Commute to ${site}`, onChange: (e) => store.update(s => ({ ...s, rules: { ...s.rules, commute: { ...(s.rules?.commute || {}), [site]: Math.max(0, Math.min(180, Math.round(+e.target.value || 0))) } } })) }))));
  const staffSec = () => alone() && !N.nurseRotas(S()).length ? null : sec('Nurse staffing', 'usual nurses per site', h('div', { class: 'tiny dim' }, 'How many floating nurses each site usually gets. 0 = closed (e.g. office clinics at night, paramedic-run on Fridays).'),
      h('table', { class: 'cz-staff' }, h('tr', {}, h('th'), ...N.SITES.map(x => h('th', {}, x.id))), ...[['day', 'Day'], ['fri', 'Friday day'], ['night', 'Night']].map(([k, l]) => h('tr', {}, h('th', {}, l), ...N.SITES.map(x => h('td', {}, h('input', { type: 'number', min: 0, max: 20, value: seat(k, x.id), placeholder: '–', 'aria-label': `${l} ${x.id}`, onChange: (e) => store.update(s => { const cur = { ...(s.settings?.nurseStaffing || {}) }, v = e.target.value === '' ? undefined : Math.max(0, Math.min(20, Math.round(+e.target.value)));
        const row = { ...(cur[k] || {}) }; if (v === undefined || v === (N.TYPICAL[k] || {})[x.id]) delete row[x.id]; else row[x.id] = v; cur[k] = row; return { ...s, settings: { ...s.settings, nurseStaffing: cur } }; }) })))))),
      h('button', { class: 'btn sm ghost', onClick: () => store.update(s => ({ ...s, settings: { ...s.settings, nurseStaffing: {} } })) }, 'Back to the usual numbers'));
  if (part === 'rota') return h('div', { class: 'card cz' }, h('div', { class: 'title' }, 'Sites'), commuteSec(), staffSec());
  return h('div', { class: 'card cz' }, h('div', { class: 'title' }, 'Customise'), solo() ? null : h('div', { class: 'tiny dim' }, 'Synced to all your devices.'),
    sec('Tabs', 'order, hide, start tab', ...[...c.tabs.order].map(id => tabRow(CZ.TABS.find(t => t[0] === id))), h('div', { class: 'cz-row' }, h('span', { class: 'grow small' }, 'Open on'), h('select', { 'aria-label': 'Open on', onChange: (e) => set('start', e.target.value) }, CZ.TABS.filter(([id]) => !c.tabs.hidden.includes(id)).map(([id, l]) => h('option', { value: id, selected: c.start === id }, l))))),
    sec('Today', 'arrange, hide or pin', h('div', { class: 'row wrap' }, h('button', { class: 'btn sm', onClick: () => { show('today'); WB.start(); } }, 'Arrange Today'), h('span', { class: 'tiny dim grow' }, 'Move, size, add and delete windows. An arranged page follows your arrangement; the choices below are for the page as it came.')), h('div', { class: 'tiny dim' }, 'Tap to hide · ★ to pin to the top'), ...CZ.TODAY_CARDS.filter(l => alone() ? l !== 'Proposals' && (l !== 'Shift kit' || kitOn()) : true).map(l => h('div', { class: 'cz-row' }, h('span', { class: 'grow' }, l), chip(c.today.pinned.includes(l), '★', () => set('today', { pinned: CZ.toggleIn(c.today.pinned, l) }), { 'aria-label': `Pin ${l}` }), chip(!c.today.hidden.includes(l), c.today.hidden.includes(l) ? 'Hidden' : 'Shown', () => set('today', { hidden: CZ.toggleIn(c.today.hidden, l) })))),
      h('div', { class: 'cz-row' }, h('span', { class: 'grow small' }, 'Cards open before "More for today"'), h('input', { type: 'number', min: 1, max: 12, value: c.today.top, 'aria-label': 'Cards open', class: 'cz-num', onChange: (e) => set('today', { top: +e.target.value }) }))),
    sec('Briefing', 'which lines the morning card shows', h('div', { class: 'chips' }, CZ.BRIEF_LINES.map(([id, l]) => id === 'shift' ? chip(true, `${l} (always)`, () => {}, { disabled: true }) : chip(!c.brief.off.includes(id), l, () => set('brief', { off: CZ.toggleIn(c.brief.off, id) }))))),
    h('button', { class: 'btn sm ghost', style: { marginTop: '8px' }, onClick: () => { if (confirm('Put every Customise choice back to the default?')) store.update(s => ({ ...s, settings: { ...s.settings, custom: {} } })); } }, 'Reset Customise'));
}
function uiPicker() {
  const u = getUi(), opt = (id, name, note) => h('button', { class: `ui-opt ${u.ui === id ? 'sel' : ''}`, 'aria-pressed': u.ui === id ? 'true' : 'false', onClick: () => setUi({ ui: id }) }, h('span', { class: `ui-thumb ui-${id}` }, h('i'), h('i'), h('b', {}, 'Aa')), h('b', {}, name), h('small', {}, note));
  return h('div', { class: 'ui-pick' }, h('div', { class: 'title' }, 'Interface on this device'), h('div', { class: 'ui-opts' }, opt('arcade', 'Arcade', '8-bit, the family look'), opt('clean', 'Clean', 'Calm, rounded, dark'), opt('paper', 'Silver', 'Light silver, grey and orange'), opt('library', 'Midnight Library', 'Deep plum, candle gold, a small moth'), opt('mariam', 'Mariam', 'Cream, teal, sage and plum, painted')),
    h('div', { class: 'row', style: { marginTop: '10px' } }, h('span', { class: 'small grow' }, 'Text size'), h('div', { class: 'seg ui-size' }, [['small', 'S'], ['normal', 'M'], ['large', 'L']].map(([k, l]) => h('button', { class: u.size === k ? 'active' : '', 'aria-label': `Text size ${k}`, 'aria-pressed': String(u.size === k), onClick: () => setUi({ size: k }) }, l)))),
    u.ui === 'paper' ? h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'small grow' }, 'New Silver look', hint('About the new Silver look', 'The 2026 Silver look. Untick for the older Silver. Either way each place keeps its own colour.')), h('input', { type: 'checkbox', 'aria-label': 'New Silver look', checked: (u.skin || SKIN_DEFAULT) === 'v3', onChange: (e) => setUi({ skin: e.target.checked ? 'v3' : 'classic' }) })) : null,
    h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'small grow' }, 'Wide-screen cockpit (Today, Calendar and Team side by side)'), h('input', { type: 'checkbox', 'aria-label': 'Wide-screen cockpit', checked: u.cockpit !== false, onChange: (e) => setUi({ cockpit: e.target.checked }) })));
}
/** Wide screens (27" monitor, Steam Deck docked) show Today, the month and the team side by side. */
const cockpitWide = () => window.innerWidth >= 1400 && getUi().cockpit !== false;
let wideWas = window.innerWidth >= 1400; addEventListener('resize', () => { const w = cockpitWide(); if (w !== wideWas && rt.view === 'today') render(); wideWas = w; });

// ---------------- search (people, days, codes, apps, goals) ----------------
/** "21/11", "21/11/26" → a real date, or null: 31/02 and 99/99 are rejected instead of rolling over (beta T09-09). */
function parseDayQuery(q, now = new Date()) {
  const dm = /^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/.exec(q); if (!dm) return null;
  const y = dm[3] ? (+dm[3] < 100 ? 2000 + +dm[3] : +dm[3]) : now.getFullYear(), d = new Date(y, +dm[2] - 1, +dm[1]);
  return d.getDate() === +dm[1] && d.getMonth() === +dm[2] - 1 && d.getFullYear() === y ? d : null;
}
/** A day word inside the query: today / tomorrow / yesterday / a weekday name (the next one, today included) → { date, word }. */
function dayWordIn(q, now = new Date()) {
  const t = startOfDay(now), m = /\b(today|tonight|tomorrow|tmrw|yesterday|sun|mon|tue|wed|thu|fri|sat)(?:day|s|sday|nesday|rs|rsday|urday)?\b/.exec(q); if (!m) return null;
  const w = m[1], idx = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(w);
  const date = w === 'today' || w === 'tonight' ? t : w === 'tomorrow' || w === 'tmrw' ? addDays(t, 1) : w === 'yesterday' ? addDays(t, -1) : addDays(t, (idx - t.getDay() + 7) % 7);
  return { date, word: m[0] };
}
const UNIT_WORDS = { nurse: 'nurse', nurses: 'nurse', gp: 'gp', doctor: 'gp', doctors: 'gp', fsed: 'fsed', specialist: 'uv', specialists: 'uv', uv: 'uv', lv: 'lv' };
function openSearch() {
  document.querySelector('.search')?.remove();
  const s = S(), now = new Date();
  const input = h('input', { placeholder: 'People, a date (21/11), UPV tomorrow, an ID, a nurse…', autofocus: true, role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'search-res', 'aria-autocomplete': 'list', 'aria-label': 'Search' });
  const res = h('div', { class: 'res', id: 'search-res', role: 'listbox', 'aria-label': 'Results' });
  const wrap = h('div', { class: 'search', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Search', onClick: (e) => { if (e.target === wrap) wrap.remove(); } }, h('div', { class: 'box' }, input, res));
  let items = [], hl = 0;
  // who works what on a day, by person key (doctors from dayInfo, nurses from their schedule); cached per day while the box is open
  const dayCache = new Map();
  const codesOn = (d) => { const k = keyOf(d); if (!dayCache.has(k)) { const m = new Map(); for (const e of dayInfo(s, d).entries) if (e.shift.kind === 'work') m.set(personKeyOf(e.person), e); try { for (const r of N.rowsFor(s, d)) m.set(r.key, { person: r.person, code: r.code, shift: r.shift, post: r.post }); } catch {} dayCache.set(k, m); } return dayCache.get(k); };
  // "UPV today · LPV night Sat" — the useful cockpit meta for a person (beta T09-29)
  const personMeta = (p) => {
    const k = personKeyOf(p), today = codesOn(now).get(k), bits = [isMe(s, p) ? 'you' : '', p.title || UNIT_LABEL[p.units?.[0]] || ''];
    bits.push(today ? `${shiftName(today.code, today.shift)} today` : 'off today');
    for (let i = 1; i <= 14; i++) { const d = addDays(startOfDay(now), i), e = codesOn(d).get(k); if (e) { bits.push(`${shiftName(e.code, e.shift)} ${i === 1 ? 'tomorrow' : fmtDateShort(d)}`); break; } }
    return bits.filter(Boolean).join(' · ');
  };
  const openDay = (d) => { rt.rotaSel = d; rt.rotaMonth = new Date(d.getFullYear(), d.getMonth(), 1); show('calendar'); daySheet(d); };
  const paint = () => {
    res.replaceChildren(...items.map((it, i) => h('div', { class: `item ${i === hl ? 'hl' : ''}`, id: `sr-${i}`, role: 'option', 'aria-selected': i === hl ? 'true' : 'false', onClick: () => { wrap.remove(); it.run(); } }, h('div', { class: 'grow' }, h('div', { class: 'name' }, it.label), it.meta ? h('div', { class: 'meta' }, it.meta) : null))));
    input.setAttribute('aria-expanded', items.length ? 'true' : 'false');
    if (items[hl]) { input.setAttribute('aria-activedescendant', `sr-${hl}`); res.children[hl]?.scrollIntoView?.({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  };
  const build = (raw) => {
    const q = raw.trim().toLowerCase(); items = []; hl = 0;
    if (!q) { paint(); return; }
    const people = allPeople(s), seen = new Set(), addPerson = (p, meta) => { const k = personKeyOf(p); if (seen.has(k)) return; seen.add(k); items.push({ label: p.name, meta: meta ?? personMeta(p), run: () => personSheet(p) }); };
    // a date, or a day word ("tomorrow", "sat")
    const exact = parseDayQuery(q, now), dw = exact ? null : dayWordIn(q, now), day = exact || dw?.date || null;
    const rest = (dw ? q.replace(dw.word, '') : q).replace(/\b(who'?s|who is|on|at|works?|working)\b/g, ' ').trim();
    if (day && (exact || !rest)) items.push({ label: `${DAY_NAMES[day.getDay()]} ${fmtDate(day)}`, meta: dayInfo(s, day).mine?.shift.label || 'day', run: () => openDay(day) });
    // a shift code ("N2", "who's on D1 tomorrow"): everyone on it that day
    const code = /^[a-z]{1,3}\d{0,2}\+?$/i.test(rest) && rest.length <= 4 ? rest.toUpperCase() : '';
    if (code && !UNIT_WORDS[rest]) {
      const d = day || startOfDay(now), on = [...codesOn(d).values()].filter(e => String(e.code).toUpperCase() === code);
      if (on.length) {
        items.push({ label: `${code}${placeOf(on[0].shift) ? ` (${shiftName(code, on[0].shift)})` : ''} ${dw?.word || (exact ? fmtDateShort(d) : 'today')}: ${on.length} ${on.length === 1 ? 'person' : 'people'}`, meta: on.slice(0, 4).map(e => firstName(e.person.name)).join(', ') + (on.length > 4 ? '…' : ''), run: () => openDay(d) });
        for (const e of on.slice(0, 8)) addPerson(e.person, `${shiftName(e.code, e.shift)} ${dw?.word || (exact ? fmtDateShort(d) : 'today')} · ${e.shift.label || ''}`);
      }
    }
    // a place ("UPV", "LPV night tomorrow"): everyone who works there that day, posted nurses too
    const at = /^(upv|lpv|upo|lpo)(?:\s+(day|night|evening)s?)?$/i.exec(rest);
    if (at) {
      const d = day || startOfDay(now), id = at[1].toUpperCase(), T1 = { day: 'D', night: 'N', evening: 'E' }[(at[2] || '').toLowerCase()] || '', when = dw?.word || (exact ? fmtDateShort(d) : 'today');
      const on = [...codesOn(d).values()].filter(e => (placeOf(e.shift) === id || e.post === id) && (!T1 || e.shift.type === T1));
      items.push({ label: `${id}${at[2] ? ` ${at[2].toLowerCase()}` : ''} ${when}: ${on.length || 'nobody'}${on.length ? (on.length === 1 ? ' person' : ' people') : ' in the rota'}`, meta: on.slice(0, 4).map(e => firstName(e.person.name)).join(', ') + (on.length > 4 ? '…' : ''), run: () => openDay(d) });
      for (const e of on.slice(0, 12)) addPerson(e.person, `${placeOf(e.shift) ? shiftName(e.code, e.shift) : `${id} · ${e.code}`} ${when}${e.shift.label ? ` · ${e.shift.label}` : ''}`);
    }
    // a unit or role word ("nurse", "fsed"), a name, a title or a staff ID
    const unit = UNIT_WORDS[rest];
    for (const p of people) {
      const nm = p.name.toLowerCase();
      if (unit ? p.units.includes(unit) || (unit === 'uv' && p.units.includes('lv')) : (rest && (nm.includes(rest) || (p.title || '').toLowerCase().includes(rest) || (p.id && String(p.id).includes(rest) && rest.length >= 3)))) addPerson(p);
      if (items.length > 40) break;
    }
    if (rest && rest.length >= 2) {
      // shift-log notes and corrections, by their words
      for (const [k, v] of Object.entries(s.shiftLog || {})) if (v?.note && v.note.toLowerCase().includes(rest)) items.push({ label: v.note.slice(0, 60), meta: `shift log · ${fmtDate(fromKey(k))}`, run: () => openDay(fromKey(k)) });
      for (const x of SW.list(s)) if (`${x.with} ${x.note} ${SW.KIND_LABEL[x.kind]}`.toLowerCase().includes(rest)) items.push({ label: `${SW.KIND_LABEL[x.kind]} · ${fmtDateShort(x.date)}`, meta: [x.with, x.note].filter(Boolean).join(' · '), run: () => openDay(x.date) });
      const pages = [['payslip', 'Career › Pay', () => go('career', 'pay')], ['licence', 'Career › Licences', () => go('career', 'creds')], ['cme', 'Career › Licences', () => go('career', 'creds')], ['cv', 'Career › CV', () => go('career', 'cv')], ['leave', 'Month › Plan leave', () => go('month', 'leave')], ['swap', 'Month › Swaps and covers', () => go('month', 'swaps')], ['labour', 'Month › Labour law', () => go('month')], ['labor', 'Month › Labour law', () => go('month')], ['log', 'Month › Shift log', () => go('month', 'log')]];
      try { items.push(...KU.search(rest)); } catch (e) { console.warn('kit search', e); }
      try { if ('arrival and swipes'.includes(rest) || /^(swipe|arriv|late|attend|punch)/.test(rest)) { const tk = keyOf(new Date()), n = new Date(); items.push({ label: 'Arrival and swipes', meta: ATU.canLog(tk) ? 'today’s times' : 'this month', run: () => (ATU.canLog(tk) ? ATU.open(tk) : ATU.list(n.getFullYear(), n.getMonth() + 1)) }); } } catch (e) { console.warn('attend search', e); }
      try { items.push(...WN.search(rest)); if ((family() || Object.keys(s.workNotes || {}).length) && ('work notes'.includes(rest) || rest.startsWith('note'))) items.push({ label: 'Work notes', meta: 'open', run: () => WN.openList() }); } catch (e) { console.warn('notes search', e); }
      for (const [w, l, run] of pages) if (w.startsWith(rest) || rest.startsWith(w)) items.push({ label: l, meta: 'open', run });
      // every setting, by its name or a word for it (2.21: Settings is four groups now, so search is the short way to one switch)
      for (const [g, card, label, words, have] of SETTINGS_INDEX) if ((!have || have()) && (label.toLowerCase().includes(rest) || words.split(' ').some(w => w.startsWith(rest) || (rest.length >= 4 && rest.startsWith(w))))) items.push({ label, meta: `Settings › ${SET_GROUPS.find(x => x[0] === g)[1]}`, run: () => openSetting(g, card) });
    }
    items = items.slice(0, 14);
    if (!items.length) items = [];
    paint();
    if (!items.length) res.replaceChildren(h('div', { class: 'item empty-res', role: 'option', 'aria-disabled': 'true' }, h('div', { class: 'meta' }, 'Nothing found. Try a name, 21/11, UPV tomorrow or an ID.')));
  };
  input.addEventListener('input', () => build(input.value));
  // arrow keys move the highlight, Enter opens the highlighted result (beta T09-10, T10-23)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!items.length) return; e.preventDefault(); hl = (hl + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; paint(); }
    else if (e.key === 'Enter' && items[hl]) { e.preventDefault(); const it = items[hl]; wrap.remove(); it.run(); }
  });
  document.body.append(wrap); input.focus();
}

// ---------------- swaps: your own corrections on top of the imported rota ----------------
/** The message for the group or the team leader: who works what on each day. Editable before it goes; the reason is never in it. */
function swapMessageSheet(k) {
  const first = SW.message(S(), k); if (!first) return toast('That day is no swap or cover with a colleague');
  let confirmed = false;
  const ta = h('textarea', { rows: 8, class: 'inp at-form', 'aria-label': 'Message' }, first.text);
  const flip = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onClick: (e) => { confirmed = !confirmed; e.currentTarget.classList.toggle('sel', confirmed); e.currentTarget.setAttribute('aria-pressed', confirmed ? 'true' : 'false'); ta.value = SW.message(S(), k, { confirmed })?.text || ta.value; } }, `${firstName(first.them)} has confirmed`);
  sheet([h('h2', {}, `${first.title} message`), h('div', { class: 'small muted' }, 'For the group or your team leader. It says who works what; the reason stays out, and you can change any word before you send it.'), ta,
    h('div', { class: 'chips', style: { margin: '8px 0 2px' } }, flip),
    h('div', { class: 'row wrap sh-foot' }, navigator.share ? h('button', { class: 'btn primary grow', onClick: () => navigator.share({ text: ta.value }).catch(() => {}) }, 'Share') : null,
      h('button', { class: `btn grow ${navigator.share ? '' : 'primary'}`, onClick: async () => { try { await navigator.clipboard.writeText(ta.value); toast('Copied', 'ok'); } catch { toast('Could not copy: select the text and copy it', 'err'); } } }, 'Copy'))]);
}
/** After a new swap or cover for a day that is still ahead: the message is the next thing to do, so it opens by itself. */
function offerSwapMessage(k, keys) { const today = keyOf(new Date()); if (keys.some(x => x >= today) && SW.message(S(), k)) setTimeout(() => swapMessageSheet(k), 450); }
function swapSheet(date) {
  const s = S(); const k = keyOf(date);
  const info = dayInfo(s, date);
  const gp = info.rotas.find(r => r.unitKind === 'gp') || info.mine?.rota || null;
  const cur = s.swaps?.[k], raw = rawCode(info), now = cur ? (cur.kind === 'cancel' ? raw : cur.code || '') : raw;
  // codes from the parsed legend, grouped, with site and hours; leave is there, and the day's current code is always selectable (beta T02-06, T02-23)
  const groups = codeOptions(gp, [raw, cur?.code].filter(Boolean)), same = (c) => String(c).toUpperCase() === String(now).toUpperCase();
  const code = h('select', { 'aria-label': 'Your shift that day' }, h('option', { value: '', selected: !now }, 'Off (no shift)'), ...groups.map(g => h('optgroup', { label: g.group }, ...g.items.map(it => h('option', { value: it.code, selected: same(it.code) }, it.text)))));
  const people = allPeople(s).filter(p => p.units.includes('gp') && !isMe(s, p));
  const withSel = h('select', { 'aria-label': 'With' }, h('option', { value: '' }, '— nobody —'), ...people.map(p => h('option', { value: p.name, selected: cur?.with === p.name }, p.name)));
  const note = h('input', { placeholder: 'Note (optional)', maxlength: 200, value: cur?.note || '', 'aria-label': 'Note' });
  const kindOfCode = (c) => interpretCode(c || '', gp?.legend || {}, 'gp').kind;
  const leaveCode = groups.flatMap(g => g.items).find(it => kindOfCode(it.code) === 'leave')?.code || 'VL';
  const theirCode = () => { const p = gp?.people.find(x => x.name === withSel.value); return p ? String(p.days[date.getDate()] || '') : ''; };
  let kind = cur ? SW.kindOf(cur) : '';
  // the kind decides the shift where it can (beta T2-03/04/05): Cancelled and Covered for me → off, Leave → a leave code,
  // Swap → the colleague's rota code for that day, I covered → their code (the shift you worked for them)
  const follow = () => {
    if (kind === 'cancel' || kind === 'got') code.value = '';
    else if (kind === 'leave' && kindOfCode(code.value) !== 'leave') code.value = leaveCode;
    else if ((kind === 'swap' || kind === 'gave') && withSel.value) { const t = theirCode(); if (t && [...code.options].some(o => o.value === t)) code.value = t; else if (kind === 'swap' && pairSel.value) code.value = ''; }
    withLab.textContent = { swap: 'Swapped with', gave: 'You covered', got: 'Covered by' }[kind] || 'With (optional)';
    withField.hidden = !['swap', 'gave', 'got', 'fix', ''].includes(kind);
    paintPair();
  };
  // a two-day swap in one step (2.7.0): pick the other day and both days are saved, each with the colleague's shift for that day
  const pairSel = h('select', { 'aria-label': 'The other day of the swap' }), pairHint = h('div', { class: 'tiny dim' });
  const pairField = h('div', { class: 'field', hidden: true }, h('label', {}, 'The other day (two-day swap)'), pairSel, pairHint);
  const nameOn = (d, c) => codeNameOn(s, d, c), say = (c, d) => c ? `work ${nameOn(d, c)}` : 'are off';
  let pairFor = null;
  const paintPair = () => {
    const on = kind === 'swap' && !!withSel.value; pairField.hidden = !on; if (!on) { pairSel.value = ''; return; }
    if (pairFor !== withSel.value) {
      pairFor = withSel.value; const keep = pairSel.value || (cur?.with === withSel.value ? SW.pairOf(s, k) : '');
      pairSel.replaceChildren(h('option', { value: '' }, '— this day only —'), ...SW.pairDays(s, date, withSel.value).map(o => h('option', { value: o.key, selected: o.key === keep }, `${fmtDateShort(o.date)} · ${o.theirs && !o.mine ? `you take ${firstName(withSel.value)}’s ${nameOn(o.date, o.theirs)}` : o.mine && !o.theirs ? `${firstName(withSel.value)} takes your ${nameOn(o.date, o.mine)}` : `you work ${nameOn(o.date, o.theirs)}, ${firstName(withSel.value)} works ${nameOn(o.date, o.mine)}`}${o.overtime ? ` (your overtime ${o.overtime} is that day)` : ''}`)));
    }
    const here = SW.rotaPair(s, date, withSel.value);
    pairHint.textContent = pairSel.value ? `Both days are saved together: on ${fmtDateShort(date)} you ${say(here.theirs, date)}, on ${fmtDateShort(fromKey(pairSel.value))} you ${say(SW.rotaPair(s, fromKey(pairSel.value), withSel.value).theirs, fromKey(pairSel.value))}.` : 'Gave this day and took another? Pick the other day and Opus fills both.';
  };
  pairSel.addEventListener('change', follow);
  const kinds = h('div', { class: 'chips sw-kinds', role: 'radiogroup', 'aria-label': 'What happened' });
  const paintKinds = () => kinds.replaceChildren(...SW.KINDS.map(([kk, l, tip]) => h('button', { type: 'button', role: 'radio', 'aria-checked': kind === kk ? 'true' : 'false', class: `chip ${kind === kk ? 'sel' : ''}`, title: tip || l, onClick: () => { kind = kk; paintKinds(); follow(); } }, l)));
  const withLab = h('label', {}, 'With'), withField = h('div', { class: 'field' }, withLab, withSel);
  withSel.addEventListener('change', follow);
  const err = h('div', { class: 'tiny field-err', 'aria-live': 'polite' });
  const says = h('p', { class: 'small muted' }, h('b', {}, 'Rota: '), raw ? codeText(gp, raw) : 'off', cur ? [' · ', h('b', {}, 'your correction: '), cur.kind === 'cancel' ? 'cancelled' : cur.code ? codeText(gp, cur.code) : 'off'] : null, '. Record what actually happens. Imports never overwrite this, and covers keep a who-owes-whom count.');
  /** What is wrong with the record, in one sentence, or '' (kind and shift must agree; a swap must change something). */
  const problem = (rec) => {
    const kc = kindOfCode(rec.code);
    if (['swap', 'gave', 'got'].includes(rec.kind) && !rec.with) return 'Pick who it was with.';
    if (rec.kind === 'leave' && kc !== 'leave') return 'Leave needs a leave code (AL, SL, VL…).';
    if (rec.kind === 'gave' && kc !== 'work') return 'I covered: pick the shift you worked.';
    if (rec.kind === 'swap' && String(rec.code).toUpperCase() === raw.toUpperCase()) return 'A swap should change your shift: pick the one you work instead.';
    if (!rec.kind && String(rec.code).toUpperCase() === raw.toUpperCase() && !rec.with) return 'Nothing changes: pick what happened or a different shift.';
    return '';
  };
  const { close } = sheet([h('h2', {}, `Correct ${fmtDateShort(date)}`), says,
    h('div', { class: 'field' }, h('label', {}, 'What happened'), kinds),
    h('div', { class: 'field' }, h('label', {}, 'Your shift that day'), code),
    withField, pairField,
    h('div', { class: 'field' }, h('label', {}, 'Note'), note), err,
    h('div', { class: 'row' },
      h('button', { class: 'btn primary grow', onClick: () => {
        if (kind === 'swap' && pairSel.value) {
          const k2 = pairSel.value, d2 = fromKey(k2), made = SW.pairSwap(s, date, d2, withSel.value, note.value.trim()); if (made.error) { err.textContent = made.error; return; }
          const rest = restWarning(date, made.recs[k], made.recs) || restWarning(d2, made.recs[k2], made.recs); if (rest && !err.dataset.ok) { err.textContent = `${rest} Save again to keep it.`; err.dataset.ok = '1'; return; }
          const before = { [k]: s.swaps?.[k], [k2]: s.swaps?.[k2] };
          store.update(x => { const deleted = { ...(x.deleted || {}) }; delete deleted[`swap:${k}`]; delete deleted[`swap:${k2}`]; return { ...x, swaps: { ...(x.swaps || {}), ...made.recs }, deleted }; });
          close(); toast(`Swap saved for ${fmtDateShort(date)} and ${fmtDateShort(d2)}`, 'ok', { action: { label: 'Undo', run: () => store.update(x => store.revert(store.revert(x, 'swaps', 'swap', k, before[k]), 'swaps', 'swap', k2, before[k2])) } }); render(); offerSwapMessage(k < k2 ? k : k2, [k, k2]); return;
        }
        const rec = { code: kind === 'cancel' ? '' : code.value, with: withSel.value, note: note.value.trim().slice(0, 200), at: Date.now() }; rec.kind = kind || SW.kindOf(rec);
        const why = problem(rec); if (why) { err.textContent = why; return; }
        const rest = restWarning(date, rec); if (rest && !err.dataset.ok) { err.textContent = `${rest} Save again to keep it.`; err.dataset.ok = '1'; return; }
        store.update(x => { const deleted = { ...(x.deleted || {}) }; delete deleted[`swap:${k}`]; return { ...x, swaps: { ...(x.swaps || {}), [k]: rec }, deleted }; });
        close(); toast('Saved', 'ok', { action: { label: 'Undo', run: () => store.update(x => store.revert(x, 'swaps', 'swap', k, cur)) } }); render(); if (!cur) offerSwapMessage(k, [k]);
      } }, 'Save'),
      cur ? (() => { const k2 = SW.pairOf(s, k), cur2 = k2 ? s.swaps[k2] : null;
        return h('button', { class: 'btn danger', onClick: () => { store.update(x => { let y = store.revert(x, 'swaps', 'swap', k, undefined); if (k2) y = store.revert(y, 'swaps', 'swap', k2, undefined); return y; }); close();
          toast(k2 ? 'Both days of the swap removed' : 'Correction removed', 'ok', { action: { label: 'Undo', run: () => store.update(x => { let y = store.revert(x, 'swaps', 'swap', k, cur); if (k2) y = store.revert(y, 'swaps', 'swap', k2, cur2); return y; }) } }); render(); } }, k2 ? 'Remove both days' : 'Remove'); })() : null)]);
  paintKinds(); follow();
}
/** Under 11 hours between this day's shift and the one before or after it (labour-law rest, beta T2-06): a sentence, or ''. */
function restWarning(date, rec, also = {}) {
  const s = S(), trial = { ...s, swaps: { ...(s.swaps || {}), ...also, [keyOf(date)]: rec } };
  const w = L.windows(trial, addDays(date, -2), addDays(date, 3)), me0 = w.find(x => sameDay(x.date, date)); if (!me0) return '';
  // your overtime counts here: an evening that ends at 02:00 leaves no rest before a 09:00 start, whoever's schedule it is on
  for (let i = -2; i <= 2; i++) { const f = FM.fieldOn(trial, addDays(date, i)); if (f?.window) { if (i === 0) { const c = FM.clash({ ...me0, code: codeNameOn(s, date, rec.code), window: { start: me0.start, end: me0.end } }, f); if (c) return c; } w.push({ ...f.window, date: addDays(date, i), ot: true }); } }
  w.sort((a, b) => a.start - b.start); const mine = w.indexOf(me0);
  for (const j of [mine - 1, mine + 1]) { const o = w[j]; if (!o) continue; const gap = (j < mine ? w[mine].start - o.end : o.start - w[mine].end) / 3600000; if (gap < 11) return `Only ${Math.max(0, Math.round(gap * 10) / 10)}h between this shift and the ${j < mine ? 'one before' : 'next'} (the law asks for rest between shifts).`; }
  return '';
}

/** Which release the device keeps for starting without a connection: the one this page belongs to, an older one, or none yet. */
async function checkOfflineCopy() {
  try { const rel = document.querySelector('meta[name=release]')?.content || '', names = (await caches.keys()).filter(k => /^mandarin-[0-9a-f]{10}$/.test(k)), have = names.includes(`mandarin-${rel}`), n = have ? (await (await caches.open(`mandarin-${rel}`)).keys()).length : 0;
    const say = have ? `this release, whole (${n} files)` : names.length ? 'the release before this one, until the new one is whole' : navigator.serviceWorker?.controller || (await navigator.serviceWorker?.getRegistration())?.installing ? 'being fetched' : 'none yet';
    if (say !== rt.offlineCopy) { rt.offlineCopy = say; if (rt.view === 'more') render(); }
  } catch { rt.offlineCopy = 'cannot tell in this browser'; }
}
function diagnosticsCard() {
  const s = S(); checkOfflineCopy();
  const rows = [
    ['Google', G.isSignedIn() ? `signed in as ${G.accountEmail() || s.google.email || '?'}` : G.wasSignedIn() ? 'session expired — tap Sign in' : 'not signed in'],
    ['Session', G.isSignedIn() ? `${G.tokenMinutesLeft()} min left · renews on your next tap` : '—'],
    ['Last sync', s.google.lastSync ? `${new Date(s.google.lastSync).toLocaleString('en-GB')}${rt.syncMode ? ` · ${rt.syncMode}` : ''}${rt.lastSyncMs ? ` · ${(rt.lastSyncMs / 1000).toFixed(1)} s` : ''}` : 'never'],
    ['Drive requests', `${G.stats.requests} sent · ${G.stats.retries} retried · ${G.stats.errors} failed · ${G.stats.skippedWrites} unchanged writes skipped${G.stats.healed ? ` · ${G.stats.healed} duplicate file(s) tidied` : ''}`],
    ['Last Google error', G.stats.lastError ? `${G.stats.lastError} (${new Date(G.stats.lastErrorAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })})` : 'none'],
    ['Unsaved to Drive', rt.saveDirty ? 'yes — saves on the next sync' : 'no'],
    ['This device', `${store.persistence.ok ? 'saved' : 'not saved: ' + store.persistence.lastError} · ${Math.round(store.persistence.bytes / 1024)} KB${rt.storagePersisted ? ' · protected from clean-up' : ''}${rt.storageEst ? ` · ${Math.round(rt.storageEst.usage / 1048576)} of ${Math.round(rt.storageEst.quota / 1048576)} MB used` : ''}`],
    ['Sync issues', (rt.lastProblems || []).length ? rt.lastProblems.join(' · ') : 'none'],
    ['Queued calendar writes', String((s.outbox || []).length)],
    ['Rotas loaded', Object.keys(s.rotas).length ? Object.values(s.rotas).map(r => `${UNIT_LABEL[r.unitKind]} ${MONTHS[r.month - 1].slice(0, 3)}`).join(', ') : 'none'],
    ['Published to the hub', rt.publishedAt ? `status.json and shifts.json at ${new Date(rt.publishedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'not yet this session'],
    ['Read from the hub', rt.hub.at ? `${rt.hub.claude ? 'Claude inbox' : 'no Claude inbox'} · ${rt.hub.citrusPlan ? 'Citrus plan' : 'no Citrus plan'} · contact cards ${DIR.source() ? `from ${DIR.source()}` : 'not found'}` : 'not yet'],
    ['Work data', `${Object.keys(s.swaps || {}).length} corrections · ${Object.keys(s.posts || {}).length} nurse postings · ${Object.keys(s.shiftLog || {}).length} shift logs · ${Object.keys(s.jobs || {}).length} jobs · ${Object.keys(s.payslips || {}).length} payslips · ${Object.keys(s.creds || {}).length} licences`],
    ['Taken over from Citrus', s.migrated ? (s.migrated.from === 'skipped' ? 'skipped' : `${new Date(s.migrated.at).toLocaleDateString('en-GB')} · ${MIG.describe(s.migrated.counts || {})}`) : 'not yet'],
    ['Version', VERSION],
    ['Offline copy', rt.offlineCopy || 'checking…'],   // is this release whole on the device (sw.js checks every file before it keeps one)
    ['Online', rt.online ? 'yes' : 'no'],
    ['Installed', isStandalone() ? 'yes (home screen)' : 'browser tab'],
  ];
  const hub = ['Published to the hub', 'Read from the hub', 'Taken over from Citrus', ...(solo() ? ['Google', 'Session', 'Last sync', 'Drive requests', 'Last Google error', 'Unsaved to Drive', 'Sync issues', 'Queued calendar writes'] : [])];
  return h('div', { class: 'card' }, h('div', { class: 'title' }, 'Diagnostics'), h('div', { class: 'kv' }, ...rows.filter(([a]) => !alone() || !hub.includes(a)).flatMap(([a, b]) => [h('b', {}, a), h('span', {}, b)])),
    h('div', { class: 'row', style: { marginTop: '10px' } }, solo() ? null : h('button', { class: 'btn sm', onClick: () => refreshAll(true) }, 'Sync now'), h('button', { class: 'btn sm', onClick: async () => { const regs = await navigator.serviceWorker?.getRegistrations?.() || []; for (const r of regs) await r.unregister(); const ks = await caches.keys(); for (const k of ks) await caches.delete(k); location.reload(); } }, 'Reinstall app files')));
}
// ---------------- SETTINGS ----------------
const shiftAlarm = () => { const m = S().settings.alarmShift ?? 0; return m > 0 ? [m] : null; };
function alarmsCard() {
  const s = S(), sel = (key, opts, def) => { const el = h('select', { 'aria-label': 'Alarm before shifts', onChange: () => store.update(x => ({ ...x, settings: { ...x.settings, [key]: +el.value } })) }, opts.map(([v, l]) => h('option', { value: v }, l))); el.value = String(s.settings[key] ?? def); return el; };
  return h('div', { class: 'card' }, h('div', { class: 'title' }, hinted('Shifts on your calendar', 'How shift alarms work', solo() ? 'Opus cannot ring a closed phone, but your phone’s calendar can. Save your shifts as a calendar file and open it with your calendar app.' : 'A web page cannot ring a closed phone, so Opus puts your shifts on a Google calendar of their own ("Opus Shifts") and your Calendar app rings the alarms. Or export them as an .ics file for any calendar app.')),
    G.isSignedIn() ? toggleRow('Mirror my shifts into "Opus Shifts"', !!s.settings.pushShifts, (on) => { store.update(x => ({ ...x, settings: { ...x.settings, pushShifts: on } })); if (on) refreshAll(true); }) : solo() ? null : h('div', { class: 'tiny dim' }, 'Sign in with Google to mirror shifts.'),
    h('div', { class: 'field' }, h('label', {}, solo() ? 'Alarm before each shift' : 'Alarm before each shift (mirror and .ics)'), sel('alarmShift', [[0, 'No alarm'], [60, '1 hour'], [90, '90 minutes'], [120, '2 hours'], [180, '3 hours']], 0)),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn sm', onClick: () => exportIcs(startOfDay(new Date())) }, ico('calendar'), 'Export the next 2 months (.ics)')),
  );
}
/** Your shifts as an .ics file (no Google needed). */
function exportIcs(from) {
  const { text, count } = shiftsIcs(S(), from, 62, { alarmMin: S().settings.alarmShift || 0 });
  if (!count) return toast('No shifts in the loaded rotas from that day');
  saveFile(new Blob([text], { type: 'text/calendar' }), `opus-shifts-${keyOf(from)}.ics`).then(how => { if (how) toast(`${count} shift${count === 1 ? '' : 's'} exported`, 'ok'); });
}
function renderMore() {
  const s = S();
  // four groups since 2.21 (Look, My rota, Cards and tabs, Backup): every card is still here, under the group it belongs to, and search finds each one
  const parts = { look: [], rota: [], cards: [], backup: [] }, put = (g, id, card) => { if (card) { card.dataset.set = id; parts[g].push(card); } };
  put('look', 'ui', h('div', { class: 'card' }, uiPicker())); put('cards', 'tools', toolsCard()); put('cards', 'customise', customiseCard('cards')); put('rota', 'numbers', customiseCard('rota'));
  if (Object.keys(S().rotas || {}).length) put('rota', 'share', h('div', { class: 'card' }, h('div', { class: 'title' }, hinted('Share Opus with a colleague', 'About sharing Opus', 'A link that starts Opus on their phone with their own row. Their data stays on their phone.')), h('div', { style: { marginTop: '8px' } }, h('button', { class: 'btn', onClick: setupLinkSheet }, 'Make a setup link'))));
  const signed = G.isSignedIn();
  const cid = h('input', { type: 'text', value: s.settings.clientId, placeholder: '1234567890-xxxx.apps.googleusercontent.com', spellcheck: false, 'aria-label': 'OAuth client ID' });
  const googleCard = h('div', { class: 'card' }, h('div', { class: 'title' }, solo() ? 'Use on a second phone' : 'Google'),
    h('div', { class: 'small muted' }, alone() ? (signed ? 'Opus keeps a copy of your data in your own Google Drive.' : 'You don’t need this: Opus is complete on this phone. To move to a new phone, save a backup here and restore it there. To use two phones at once, Opus can keep them in step through your own Google Drive, once the person who gave you Opus has added your Google address.') : 'Drive keeps Opus in step on all your devices and with your other apps (My Apps › hub › mandarin). Calendar shows your events next to your shifts.'),
    h('div', { class: 'row wrap', style: { marginTop: '8px' } },
      signed ? h('button', { class: 'btn', onClick: () => { const all = G.signOut(); saveWatch(null); render(); toast(all ? 'Signed out of Google in all your Citrus apps' : 'Signed out of Google', 'ok'); } }, 'Sign out of all Citrus apps') : h('button', { class: solo() ? 'btn' : 'btn primary', onClick: async () => { try { if (cid.value.trim() !== s.settings.clientId) { store.update(x => ({ ...x, settings: { ...x.settings, clientId: cid.value.trim() } }), { remote: false }); await G.init(cid.value.trim()); } else if (!G.ready()) await G.init(s.settings.clientId); const going = G.signIn(); renderSync(); await going; toast('Signed in', 'ok'); refreshAll(true, { full: true }); } catch (e) { toast(e.message, 'err'); } } }, 'Sign in with Google'),
      signed ? h('button', { class: 'btn', onClick: () => refreshAll(true) }, ico('sync'), 'Sync now') : null),
    signed ? h('div', { class: 'small muted', style: { marginTop: '8px' } }, `${s.google.email || 'signed in'}${s.google.lastSync ? ` · last sync ${new Date(s.google.lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}`) : null,
    alone() ? null : h('details', { class: 'adv' }, h('summary', { class: 'small' }, 'Advanced'), h('div', { class: 'field' }, h('label', {}, 'OAuth client ID (the one Google Cloud client all your apps share)'), cid, h('div', { class: 'tiny dim' }, 'Only the client ID, never the secret. This site must be in the client’s "Authorised JavaScript origins".')),
      h('button', { class: 'btn sm', onClick: async () => { store.update(x => ({ ...x, settings: { ...x.settings, clientId: cid.value.trim() } }), { remote: false }); try { await G.init(cid.value.trim()); toast('Saved', 'ok'); } catch (e) { toast(e.message, 'err'); } } }, 'Save ID'),
      h('div', { class: 'field', style: { marginTop: '10px' } }, h('label', {}, 'Drive folder'), h('input', { value: s.settings.driveFolder, 'aria-label': 'Drive folder', onChange: (e) => { const v = e.target.value.trim() || 'My Apps'; if (/[\/\\]/.test(v) || v.length > 60) { e.target.value = s.settings.driveFolder; return toast('One folder name only (no “/”)', 'err'); } if (v !== 'My Apps' && !confirm(`Your apps share one folder, “My Apps”. Use “${v}” for Opus anyway? Citrus will not see Opus's files there.`)) { e.target.value = s.settings.driveFolder; return; } store.update(x => ({ ...x, settings: { ...x.settings, driveFolder: v } })); } }), h('div', { class: 'tiny dim' }, 'Keep “My Apps”: every app reads the hub there. Rotas go in My Apps/Rotas; Opus keeps its files in My Apps/hub/mandarin/.'))));
  put('backup', 'google', googleCard);
  if (signed) {
    const cals = rt.calendars;
    put('rota', 'calendars', h('div', { class: 'card' }, h('div', { class: 'title' }, 'Calendars to show'),
      cals.length ? h('div', {}, ...cals.map(c => toggleRow(`${c.name}${c.primary ? ' (primary)' : ''}`, s.settings.calendarIds.includes(c.id), (on) => store.update(x => ({ ...x, settings: { ...x.settings, calendarIds: on ? [...new Set([...x.settings.calendarIds, c.id])] : x.settings.calendarIds.filter(i => i !== c.id) } }), { silent: true })))) : h('div', { class: 'muted small' }, 'Sync to load calendars'),
      ));
    put('backup', 'drive', h('div', { class: 'card' }, h('div', { class: 'title' }, 'Your Drive copy'), h('div', { class: 'small muted' }, 'Opus keeps a dated copy in your Drive every day.'),
      h('div', { class: 'row wrap', style: { marginTop: '10px' } }, h('button', { class: 'btn sm', onClick: backupsSheet }, ico('undo'), 'Daily backups'), h('button', { class: 'btn sm', onClick: repairSheet }, ico('check'), 'Check Drive'))));
  }
  // Me
  const people = mePeople(), byUnit = {}; for (const p of people) (byUnit[p.unit] ||= []).push(p);
  put('rota', 'me', h('div', { class: 'card' }, h('div', { class: 'title' }, 'Me'),
    people.length ? h('div', { class: 'field' }, h('label', { for: 'me-select' }, 'Which row is yours?'), h('select', { id: 'me-select', onChange: (e) => { const p = people.find(x => x.key === e.target.value); setMe(p || null); } },
      h('option', { value: '' }, '— choose —'), ...Object.entries(byUnit).map(([u, ps]) => h('optgroup', { label: UNIT_LABEL[u] || u }, ...ps.map(p => h('option', { value: p.key, selected: isMe(s, p) }, `${p.name}${p.title ? ' · ' + p.title : ''}${p.id ? ' · ' + p.id : ''}`))))),
      h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn sm', onClick: () => mePicker() }, ico('search'), 'Find my row'), s.me ? h('span', { class: 'tiny dim grow' }, `Now: ${s.me.name}${s.me.id ? ` · ID ${s.me.id}` : ''}`) : null)) : h('div', { class: 'muted small' }, Object.keys(s.rotas).length ? 'Only the nurses’ schedule is loaded: import the GP rota to pick your row.' : 'Import a rota first')));
  // Career is hidden in Simple, but the licence dates still matter: they warn on Today and go to the phone's calendar through Citrus
  { const n = Object.keys(s.creds || {}).length; put('rota', 'licences', h('div', { class: 'card' }, h('div', { class: 'title' }, 'Licences'), h('div', { class: 'small muted' }, n ? `${n} saved. Opus warns 60 days before one runs out.` : 'SCFHS, BLS, ACLS: give Opus the expiry dates once and it warns you 60 days before.'), h('div', { style: { marginTop: '8px' } }, h('button', { class: 'btn', onClick: () => go('career', 'creds') }, n ? 'See the dates' : 'Add the dates')))); }
  if (alone()) put('rota', 'overtime', h('div', { class: 'card' }, h('div', { class: 'title' }, 'Overtime'), h('div', { class: 'small muted' }, 'Do you also work event shifts for field medicine? Opus can keep them beside your rota, with their hours counted apart.'), toggleRow('I work overtime shifts', overtimeOn(), (on) => { if (!on && Object.keys(S().field || {}).length) { toast('Remove your overtime shifts first'); return render(); } store.update(x => ({ ...x, settings: { ...x.settings, overtime: on } })); })));
  put('rota', 'alarms', alarmsCard());
  if (family()) put('rota', 'apps', h('div', { class: 'card' }, h('div', { class: 'title' }, hinted('Your apps', 'What Opus tells your other apps', 'Opus tells your other apps when you work: your shifts and overtime, who is on, and when a licence runs out. No pay, notes or phone numbers. It never writes into another app’s files.')),
    toggleRow('Put a summary of my week on my Drive, for a weekly review', !!s.settings.loopOn, (on) => store.update(x => ({ ...x, settings: { ...x.settings, loopOn: on } }))),
    h('div', { class: 'row wrap', style: { marginTop: '8px' } }, h('a', { class: 'btn sm', href: `${CITRUS_URL}?from=mandarin`, target: '_blank', rel: 'noopener' }, ico('open'), 'Open Citrus'), signed ? h('button', { class: 'btn sm', onClick: () => publish().then(() => toast('Published', 'ok')).catch(e => toast(e.message, 'err')) }, 'Publish now') : null)));
  put('backup', 'diag', diagnosticsCard());
  put('backup', 'backup', h('div', { class: 'card' }, h('div', { class: 'title' }, 'Backup and data'),
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn', onClick: downloadBackup }, ico('download'), 'Backup'),
      restoreButton([ico('upload'), 'Restore or import']),
      preRestore() ? h('button', { class: 'btn', title: `Your data as it was before the restore on ${new Date(preRestore().at).toLocaleString('en-GB')}`, onClick: undoRestore }, ico('undo'), 'Undo restore') : null,
      signed && family() ? h('button', { class: 'btn', onClick: migrateNow }, ico('download'), 'Bring work over from Citrus') : null,
      h('button', { class: 'btn danger', onClick: eraseSheet }, 'Erase this device…')),
    h('div', { class: 'tiny dim', style: { marginTop: '10px' } }, `A backup holds everything you keep in Opus, also notes${kitOn() ? ', pay and your shift kit' : ' and pay'}: keep the file to yourself. Opus ${VERSION} · Scheduler & Work · your data lives ${solo() ? 'on this phone only' : 'in this browser and your own Google Drive'}.`)));
  const order = { rota: ['me', 'overtime', 'alarms', 'calendars', 'licences', 'numbers', 'apps', 'share'], backup: ['backup', 'google', 'drive', 'diag'] };
  for (const g of Object.keys(order)) parts[g].sort((a, b) => order[g].indexOf(a.dataset.set) - order[g].indexOf(b.dataset.set));
  const u = getUi(), look = { arcade: 'Arcade', clean: 'Clean', paper: 'Silver', library: 'Midnight Library', mariam: 'Mariam' }[u.ui] || 'Silver', bk = lastBackup().at;
  const says = { look: `${look} · text ${({ small: 'S', large: 'L' })[u.size] || 'M'}`, rota: s.me ? `${s.me.name}${overtimeOn() ? ' · with overtime' : ''}` : 'Pick your row, alarms, licences',
    cards: `${CZ.PRESETS[CZ.presetOf(s)]?.label || 'Your own'} · tabs, Today’s cards`, backup: solo() ? (bk ? `Last backup file ${fmtDateShort(new Date(bk))}` : 'No backup file yet') : signed ? `Google Drive${s.google.lastSync ? ` · last sync ${new Date(s.google.lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}` : 'Backup file, Google, this device' };
  return [h('h1', {}, 'Settings'), ...SET_GROUPS.map(([id, name, pic]) => parts[id].length ? h('details', { class: 'set-group', id: `set-${id}`, open: setOpen.has(id), onToggle: (e) => { e.currentTarget.open ? setOpen.add(id) : setOpen.delete(id); try { sessionStorage.setItem(SET_KEY, JSON.stringify([...setOpen])); } catch {} } },
    h('summary', {}, h('span', { class: 'set-ic' }, ico(pic, 20)), h('span', { class: 'grow set-sum' }, h('b', {}, name), h('small', {}, says[id])), h('span', { class: 'set-chev', 'aria-hidden': 'true' }, '›')), h('div', { class: 'set-body' }, ...parts[id])) : null), fb()?.row() || null];
}
/** Settings in four groups (2.21). Which are open is remembered for the visit; Look starts open, since that is what people come for most. */
const SET_GROUPS = [['look', 'Look', 'spark'], ['rota', 'My rota', 'calendar'], ['cards', 'Cards and tabs', 'apps'], ['backup', 'Backup', 'download']], SET_KEY = 'mandarin.setOpen';
const setOpen = (() => { try { const v = JSON.parse(sessionStorage.getItem(SET_KEY) || 'null'); if (Array.isArray(v)) return new Set(v); } catch {} return new Set(['look']); })();
/** Every setting by the words someone would type for it: [group, card, label, words, who has it]. Search opens the group and shows the card. */
const SETTINGS_INDEX = [
  ['look', 'ui', 'Look of the app', 'look theme interface silver clean arcade midnight library mariam dark light colour color skin appearance'],
  ['look', 'ui', 'Text size', 'text size font bigger smaller large small'],
  ['look', 'ui', 'Wide-screen cockpit', 'wide screen cockpit desktop monitor'],
  ['rota', 'me', 'Which row is yours', 'me my row name who am i pick find'],
  ['rota', 'overtime', 'Overtime shifts on or off', 'overtime field medicine event shifts', () => alone()],
  ['rota', 'alarms', 'Shifts on your calendar, alarm before a shift', 'alarm alarms calendar ics mirror reminder export ring'],
  ['rota', 'calendars', 'Calendars to show', 'calendars google events show', () => G.isSignedIn()],
  ['rota', 'licences', 'Licences and their expiry dates', 'licence licences license scfhs bls acls expiry'],
  ['rota', 'numbers', 'Commute minutes to each site', 'commute travel minutes drive site'],
  ['rota', 'numbers', 'Nurse staffing per site', 'nurse nurses staffing', () => !(alone() && !N.nurseRotas(S()).length)],
  ['rota', 'apps', 'Your apps and the weekly summary', 'apps citrus claude weekly summary publish hub', () => family()],
  ['rota', 'share', 'Share Opus with a colleague', 'share colleague setup link invite', () => Object.keys(S().rotas || {}).length > 0],
  ['cards', 'tools', 'Tools: how much Opus shows', 'tools preset simple everything less more'],
  ['cards', 'customise', 'Tabs: order, hide, start tab', 'tabs tab order hide start open on customise customize'],
  ['cards', 'customise', 'Today’s cards: hide or pin', 'today cards card pin hide customise customize'],
  ['cards', 'customise', 'Briefing lines', 'briefing morning lines customise customize'],
  ['backup', 'backup', 'Backup, restore and erase', 'backup restore import export erase data file delete'],
  ['backup', 'google', 'Google sign-in and sync', 'google drive sync sign in out second phone account client folder'],
  ['backup', 'drive', 'Daily backups and Check Drive', 'daily backups check drive repair', () => G.isSignedIn()],
  ['backup', 'diag', 'Diagnostics and version', 'diagnostics version update reload storage about'],
];
/** Open Settings on one group, and show one card in it. */
function openSetting(group, card = '') {
  setOpen.clear(); setOpen.add(group); try { sessionStorage.setItem(SET_KEY, JSON.stringify([group])); } catch {}
  show('more');
  requestAnimationFrame(() => { const c = card && document.querySelector(`#view-more [data-set="${card}"]`), el = c || document.querySelector(`#set-${group}`); if (!el) return; el.scrollIntoView({ block: c ? 'center' : 'start' }); if (c) { c.classList.add('set-found'); setTimeout(() => c.classList.remove('set-found'), 2200); } });
}
/** Pick a backup file. A phone may have kept it as .txt, so both open. */
function restoreButton(label, cls = 'btn') {
  const inp = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', style: { display: 'none' }, onChange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let j; try { j = JSON.parse(await f.text()); } catch { return toast(`${f.name} is not a backup file (it isn’t JSON)`, 'err'); }
    if (j?.app !== 'mandarin' && MIG.looksLikeCitrus(j)) { migrationOffered = false; offerMigration(j, f.name); return; }
    restoreSheet(j, { source: f.name });
  } });
  return h('span', {}, inp, h('button', { class: cls, title: alone() ? 'A backup file you saved from Opus' : 'An Opus backup, or a Citrus backup to bring your work over', onClick: () => inp.click() }, label));
}
const BK_KEY = 'mandarin.backup';   // this phone's last backup file: { at, months, later }
const lastBackup = () => { try { return JSON.parse(localStorage.getItem(BK_KEY) || 'null') || {}; } catch { return {}; } };
const noteBackup = (patch) => { try { localStorage.setItem(BK_KEY, JSON.stringify({ ...lastBackup(), ...patch })); } catch {} };
const gpMonths = () => Object.values(S().rotas || {}).filter(r => r.unitKind === 'gp').map(r => `${r.year}-${pad2(r.month)}`).sort();
async function downloadBackup() {
  const how = await saveFile(new Blob([store.exportJSON()], { type: 'application/json' }), `opus-backup-${keyOf(new Date())}.json`);
  if (how) { noteBackup({ at: Date.now(), months: gpMonths(), later: 0 }); if (solo()) { toast('Backup saved. Keep the newest one.', 'ok'); render(); } }
}
/** Everything on one phone and no cloud: after a new month's rota (and every five weeks when something of yours changed) offer a backup file. */
function backupCard(now) {
  if (!solo() || !S().me || (isIOS() && !isStandalone())) return null;   // an iPhone's browser copy is not the one to keep
  const s = S(), b = lastBackup(), months = gpMonths(), own = ['swaps', 'field', 'posts', 'shiftLog', 'jobs', 'offers', 'payslips', 'creds', 'cme', 'reviews'].some(k => Object.keys(s[k] || {}).length);
  if ((b.later || 0) > now.getTime()) return null;
  const fresh = months.filter(m => !(b.months || []).includes(m)), due = b.at ? fresh.length > 0 || (own && (s.updatedAt || 0) > b.at && now - b.at > 35 * 86400000) : own || months.length > 1;
  if (!due) return null;
  return h('div', { class: 'card bk-card' }, h('div', { class: 'title' }, 'Keep a copy'),
    h('div', { class: 'small' }, 'Opus lives on this phone only. A small backup file brings everything back if the phone is lost or changed.', isIOS() ? ' Choose Save to Files.' : ''),
    h('div', { class: 'row wrap', style: { marginTop: '8px' } }, h('button', { class: 'btn primary sm', onClick: downloadBackup }, 'Save a backup'), h('button', { class: 'btn sm ghost', onClick: () => { noteBackup({ later: Date.now() + 7 * 86400000 }); render(); } }, 'Later')));
}
/** Opus's own keys on this origin. */
const ownKeys = () => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('mandarin.')) out.push(k); } } catch {} return out; };
function eraseSheet() {
  const signed = G.isSignedIn() || G.wasSignedIn();
  const { close } = sheet([h('h2', {}, 'Erase Opus on this device?'),
    h('p', { class: 'small' }, `This removes Opus's data from this browser only: rotas, corrections, postings, logs, career, settings and the interface choice (${ownKeys().length} saved items).`),
    h('p', { class: 'small muted' }, signed ? 'Your Google Drive copy is not touched. If you sign in again here, the next sync brings everything back from Drive.' : 'You are not using Google sync, so nothing else holds a copy: download a backup first if you may want it back.'),
    h('div', { class: 'row wrap sh-foot' },
      h('button', { class: 'btn', onClick: downloadBackup }, ico('download'), 'Backup first'),
      h('button', { class: 'btn danger grow', onClick: async (e) => { e.currentTarget.disabled = true; clearTimeout(saveTimer); clearTimeout(pubTimer); await store.eraseDevice().catch(() => {}); await KF.clear(); for (const k of ownKeys()) try { localStorage.removeItem(k); } catch {} try { sessionStorage.removeItem('mandarin.fromCitrus'); } catch {} close(); setTimeout(() => location.reload(), 350); } }, 'Erase this device'),
      h('button', { class: 'btn ghost', onClick: () => close() }, 'Cancel'))]);
}
function toggleRow(label, on, cb) {
  const t = h('button', { class: `toggle ${on ? 'on' : ''}`, role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label, onClick: () => { on = !on; t.classList.toggle('on', on); t.setAttribute('aria-checked', on ? 'true' : 'false'); cb(on); } });
  return h('div', { class: 'switch' }, h('span', { class: 'small' }, label), t);
}

window.__mandarin = { refreshAll, publish, saveStateNow, pullState, store, G, rt, calendarCreate, renderUpdate, VERSION };   // for the console and the tests

  keepTyping('mandarin', (t) => toast(t, 'ok'));
  startLogoPlay({ home: () => go('today'), atHome: () => rt.view === 'today' });   // the logo plays, the name goes home
boot();
