// Mandarin service worker: the app shell kept whole on this device (each release checked file by file before it takes over), Google Fonts cached for offline,
// and the share target: rota files shared from WhatsApp or Files arrive as a POST to ./share, are kept for one read, and the app imports them.
const CACHE = 'mandarin-db858a2473';
const FONTS = 'mandarin-fonts-v1';
const SHARE = 'mandarin-share';   // files shared to the app, read once by the page   // kept across releases: font files are immutable, no need to fetch them again
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&family=Pixelify+Sans:wght@500;700&family=Source+Sans+3:wght@400;600;700&family=JetBrains+Mono:wght@500&display=swap';
// Every file of the app with the start of its SHA-256 (scripts-bump.sh writes this line). A release is fetched in the background,
// checked file by file against this list, and takes over only when all of it is here: in the minute after a deploy the host may still
// answer with old files beside new ones, and a cache filled then mixed two releases (an empty screen until the next release).
// The page is './' and never index.html (the host answers /index.html with a redirect). It has no sum, because a proxy may add to
// it: it must carry the release's name instead.
const FILES = { './': 'has:content="db858a2473"', './css/app.css': '08798836cc50fa80', './js/app.js': '6ac8eaa20abf3764', './js/attend-ui.js': '933f88e8a662a331', './js/attend.js': '7e2dadb657fc245c', './js/backup-check.js': 'd8d070a1f77bc3df', './js/board.js': 'e5f15e8f46476a08', './js/career-plus-ui.js': '5f6666da213cb5bc', './js/career-ui.js': '859cf8eea7effb96', './js/career.js': 'b678e156639914f7', './js/changes-ui.js': '79e3caecc8f1646f', './js/changes.js': 'd3156dbd7d611627', './js/claudeloop.js': 'bb01c5b3217978cc', './js/cloudparts.js': 'cf3503e6f7eea220', './js/creds.js': '1015eef4b45d0c4b', './js/custom.js': '79796730c6a10906', './js/cv.js': '18e458be8f72740a', './js/daily-ui.js': 'ab4a27e5d0d8a420', './js/daily.js': '26ac93a48a027caf', './js/daymap.js': '9166d9cc4bf5e205', './js/devstore.js': 'c03c49a25208d5f8', './js/directory.js': '2de040454416c750', './js/feedback.js': '667c025658a58148', './js/field.js': '4f8ba0c4f6b94376', './js/fieldteam.js': '5f784caca3a2bbcb', './js/fold.js': 'e3ef11e04cee6cde', './js/google.js': '235c09744f78202a', './js/hint.js': '07a88c596dfbbc7b', './js/hold.js': 'd87e5725827a06b5', './js/hub.js': 'f71a2175ca0349ba', './js/icons.js': 'b343c4c7aed594b1', './js/ics.js': '7a7bdc8a5ee27c73', './js/inbound.js': 'c467eba43cacaf40', './js/inbox.js': '2bdbbec21d552953', './js/journal-link.js': '1630baafdfdc38c8', './js/kit-files.js': '08f146e85dc70414', './js/kit-ui.js': 'cdf2460e17a9f659', './js/kit.js': 'de4f603ed366eadd', './js/labor-ui.js': 'd8c1624b8dcc5aae', './js/labor.js': '9f3d8e13afebb5c4', './js/logoplay.js': 'ca5c337d876af36e', './js/migrate.js': 'f16e67031a47baf1', './js/model.js': '48f0b1b053cb326c', './js/month-ui.js': '8599676afb49b4ac', './js/monthlook.js': '98250ab683e07208', './js/moods.js': '245ddf8329491871', './js/names.js': 'e4d858777f5b7558', './js/nurse-board.js': '0bb39f71b6c808f4', './js/nurses.js': '8145e5d4c0e7b4c4', './js/outbox-ui.js': '700a6993e93fdd68', './js/outbox.js': 'cd20ade971d97788', './js/payslips.js': '8aa29bf9a12e9889', './js/pdf-grid.js': 'f54df2ac97e30801', './js/pdftext.js': '4d2caedc597d0997', './js/people-logic.js': '153adff7cd9bde19', './js/people-ui.js': 'aa08f6162905bc39', './js/photo-geom.js': 'e171c91057dd0e3f', './js/photo-net.js': '0e08e0c7e102ed00', './js/photo-read.js': 'bab3b20c253e2be4', './js/photo-rota.js': 'e7833b8071ce85e3', './js/photo-ui.js': 'f30b35eaf6450518', './js/photo-wasm.js': '94874ebe8e048f88', './js/photo-work.js': 'eca51a9ef1c20c1c', './js/places.js': 'a6e45c91c424321d', './js/plans-ui.js': '5ab2fa294ecbfd64', './js/plans.js': '4cb43628c4a2556a', './js/quiet.js': '25d0aa0385c4a6a0', './js/roster-ui.js': '3f3cf3b4c725f331', './js/rota-codes.js': 'b59bd46721c33238', './js/rota-parser.js': '59fb3d786153ecdb', './js/seventies.js': '1afaf22160968b9a', './js/shiftlog.js': '0ff8190384055ed6', './js/sites-id.js': '4bbe7a8a0bc15864', './js/sites.js': '89ed5170ab2e4fe9', './js/store-alerts.js': '1a1b336752db6207', './js/store.js': '9fe5cf89a7886dcf', './js/swaplog.js': '6983c083b93ee04a', './js/syncsign.js': 'a80be6493abc0e82', './js/team-ui.js': 'a24c9b6d821ddb30', './js/team.js': '83412fd2a14934b6', './js/today-model.js': '366d42278e69ace2', './js/today-windows.js': '2b36ca917034c07a', './js/typing.js': 'fca2cc5729bd3552', './js/util.js': '84e68bcd48c8e358', './js/windows.js': 'df1ae0aa21f6e32b', './js/worknotes-ui.js': 'f9eb120c0fc4be88', './js/worknotes.js': 'bde2cfd3320d0456', './js/xlsx-lite.js': '2577b89be02c9c46', './js/zones.js': '9da0692efd630c6a', './icons/apple-touch-icon.png': 'e08052123b8f9020', './icons/icon-192.png': '761752ab027d1e5e', './icons/icon-512-maskable.png': '9e4802ffea7c14d2', './icons/icon-512.png': '19231ef39af1f359', './icons/icon.svg': 'fbeb88e5f68aa2ce', './manifest.webmanifest': '0e1c1e8cc0144fcb', './manifest-kit.webmanifest': '1ec6c33629afee34', './vendor/reader/reader.bin': '6cbf8c95aa85bef8' };
const TRIES = 6, PAUSE = 1500;
const sum = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
const right = async (res, want) => !want || (want.startsWith('has:') ? (await res.clone().text()).includes(want.slice(4)) : (await sum(await res.clone().arrayBuffer())) === want);
/** One file of this release: from an older cache when it did not change (the photo reader's numbers never do), else from the network,
 *  again and again until it is the right one. */
async function get(url, want, old) {
  if (want && !want.startsWith('has:')) for (const c of old) { const r = await c.match(url); if (r && await right(r, want)) return r; }
  for (let i = 0; ; i++) {
    try { const r = await plain(await fetch(url, { cache: 'no-cache' })); if (r.ok && await right(r, want)) return r; } catch {}
    if (i + 1 >= TRIES) throw new Error(`This release is not complete yet: ${url}`);
    await new Promise(res => setTimeout(res, PAUSE * (i + 1)));
  }
}
const NET_TIMEOUT = 2500;   // on weak signal ("lie-fi") serve the cached shell after 2.5 s instead of hanging on the fetch

const isFont = (u) => u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';

// Fonts: fetch the stylesheet (Google returns the right formats for this browser), cache it, and precache the latin
// font files it names; other subsets (cyrillic, greek…) are cached the first time a page needs them. Best effort: never fails the install.
async function cacheFonts() {
  try {
    const c = await caches.open(FONTS), res = await fetch(FONT_CSS, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) return; await c.put(FONT_CSS, res.clone());
    const css = await res.text(), urls = [];
    for (const m of css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*{[^}]*?url\(([^)]+)\)/g)) if (m[1] === 'latin') urls.push(m[2].replace(/['"]/g, ''));
    if (!urls.length) for (const m of css.matchAll(/url\(([^)]+)\)/g)) urls.push(m[1].replace(/['"]/g, ''));   // no subset comments: take all
    await Promise.all([...new Set(urls)].map(async u => { if (!(await c.match(u))) { const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (r.ok) await c.put(u, r); } }));
  } catch { /* offline at install time: fonts get cached on first online use instead */ }
}

// The PDF reader (a rota from WhatsApp is often a PDF): kept too, so an import works on no signal. Best effort, copied from the version
// before when it is there: it is big and never changes.
async function cachePdf(c) {
  for (const f of ['./vendor/pdfjs/pdf.min.js', './vendor/pdfjs/pdf.worker.min.js']) try { const old = await caches.match(f); if (old) await c.put(f, old); else await c.add(f); } catch { /* read from the network when first needed */ }
}

// Cloudflare answers /index.html with a redirect to /. A redirected response may never answer a page load from a service worker
// (Chrome shows ERR_FAILED: the installed app would not open), so the shell is cached as '/', and any redirected response is
// copied into a plain one before it is stored or served. (Top level: 2.2.1 declared it inside the install handler, so every
// request failed with ReferenceError and the whole site showed ERR_FAILED.)
async function plain(res) { if (!res || !res.redirected) return res; return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers }); }

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    // the whole release, every file checked, or nothing: when one is missing or still the old one the install fails, the release
    // before it stays, and the next start tries again
    const names = (await caches.keys()).filter(k => k.startsWith('mandarin-') && k !== CACHE && k !== FONTS && k !== SHARE), old = await Promise.all(names.map(k => caches.open(k)));
    const all = await Promise.all(Object.entries(FILES).map(async ([url, want]) => [url, await get(url, want, old)]));
    const c = await caches.open(CACHE); for (const [url, r] of all) await c.put(url, r);
    await cacheFonts(); await cachePdf(c);
    // a checked release takes over at once, as before: the open page keeps the modules it started with
    await self.skipWaiting();
  })());
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== FONTS && k !== SHARE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

// Fonts: cache first (they never change at a given URL); the stylesheet is refreshed in the background so a new font version arrives next time.
async function fontResponse(req) {
  const c = await caches.open(FONTS), hit = await c.match(req, { ignoreVary: true });
  const get = () => fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; });
  if (hit) { if (new URL(req.url).hostname === 'fonts.googleapis.com') get().catch(() => {}); return hit; }
  return get().catch(() => Response.error());
}

// Network first so a new release shows up at once; the cache is the offline (or slow-network) fallback.
// Only successful same-origin GETs are cached; only page navigations fall back to the app shell.
// The running version is served from its own cache, so every file comes from the same release; anything not precached
// goes to the network first (with the cache as the offline fallback). A new release arrives through the update banner.
async function shellResponse(e) {
  { const c = await caches.open(CACHE), own = (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? await c.match('./') : null); if (own) return plain(own); }
  const req = e.request, cached = () => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('./') : undefined)).then(plain);
  let saved; const net = fetch(req).then(plain).then(r => {
    if (r.ok && r.type === 'basic') { const copy = r.clone(); saved = caches.open(CACHE).then(c => c.put(req, copy)); }
    return r;
  });
  // keep the worker alive until a late network answer has refreshed the cache, even after the cached copy was served
  e.waitUntil(net.then(() => saved, () => {}).catch(() => {}));
  // race the network against a timer; on timeout use the cache if it has the file, otherwise keep waiting for the network
  const slow = new Promise(res => setTimeout(res, NET_TIMEOUT)).then(cached);
  try {
    return await Promise.race([net, slow.then(r => r || net)]);
  } catch {
    return (await cached()) || Response.error();
  }
}

// Share target (manifest share_target, POST multipart): keep the files, then open the app, which reads and imports them.
async function shareResponse(e) {
  try {
    const form = await e.request.formData(), c = await caches.open(SHARE), files = form.getAll('files').filter(f => f && typeof f === 'object' && f.size);
    let i = 0; for (const f of files.slice(0, 8)) await c.put(new Request(`./shared/${Date.now()}-${i++}/${encodeURIComponent(f.name || 'rota.xlsx')}`), new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream' } }));
    const text = [form.get('title'), form.get('text'), form.get('url')].filter(Boolean).join('\n').slice(0, 4000);
    const q = new URLSearchParams(files.length ? { shared: '1' } : {}); if (text) q.set('text', text);
    return Response.redirect(`./?${q}`, 303);
  } catch { return Response.redirect('./', 303); }
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/share')) return e.respondWith(shareResponse(e));
  if (req.method !== 'GET') return;
  if (isFont(url)) return e.respondWith(fontResponse(req));
  if (url.origin !== location.origin) return;   // Google APIs, sign-in: straight to the network
  e.respondWith(shellResponse(e));
});
