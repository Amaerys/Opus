// Two people use Opus with the same Google app. A folder one of them shared with the other must never be taken for the other's own:
// not read, not written, not tidied. Node only (made-up people, a small stand-in Drive).
import assert from 'node:assert/strict'; import fs from 'node:fs';
const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
if (!globalThis.window) globalThis.window = globalThis;
store.set('mandarin.google', JSON.stringify({ access_token: 'bo', exp: Date.now() + 3600000, email: 'bo@example.com' }));
const FOLDER = 'application/vnd.google-apps.folder', files = new Map(), touched = []; let n = 0;
const add = (owner, name, parent, props = {}, body = null, shared = false) => { const id = `${owner}${++n}`; files.set(id, { id, owner, name, parents: [parent], mimeType: body === null ? FOLDER : 'application/json', appProperties: props, body, shared, createdTime: new Date(1e12 + n * 1000).toISOString(), modifiedTime: new Date(1e12 + n * 1000).toISOString() }); return id; };
// Ann's folders, older than anything of Bo's, all shared with Bo
const annMe = add('ann', 'Opus', 'x', { citrusApp: 'mandarin' }, null, true); add('ann', 'Rotas', 'x', { citrusApp: 'rotas' }, null, true); const annClaude = add('ann', 'Claude', 'x', { citrusApp: 'claude' }, null, true);
add('ann', 'state.json', annMe, { rev: 'r1' }, { app: 'mandarin', rotas: {}, kit: { a: 1 } }, true); add('ann', 'shift-kit.json', annClaude, {}, { records: [] }, true);
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(u), m = /\/files(?:\/([^/?]+))?$/.exec(url.pathname), method = o.method || 'GET', q = url.searchParams.get('q') || '';
  const see = (f) => f.owner === 'bo' || f.shared, note = (f, how) => { if (f.owner !== 'bo') touched.push(`${how} ${f.name}`); return f; };
  if (method === 'GET' && !m[1]) return J({ files: [...files.values()].filter(f => see(f) && !f.trashed && (!/'me' in owners/.test(q) || f.owner === 'bo') && (!/'([^']+)' in parents/.test(q) || f.parents.includes(/'([^']+)' in parents/.exec(q)[1])) && (!/name = '([^']+)'/.test(q) || f.name === /name = '([^']+)'/.exec(q)[1])
    && (!/value='([^']+)'/.test(q) || f.appProperties.citrusApp === /value='([^']+)'/.exec(q)[1]) && (!/^mimeType = /.test(q) && !q.includes(`mimeType='${FOLDER}'`) || f.mimeType === FOLDER)).map(f => note(f, 'listed')) });
  if (method === 'GET') { const f = note(files.get(m[1]), 'opened'); return url.searchParams.get('alt') === 'media' ? J(f.body) : J(f); }
  if (method === 'PATCH') { const f = note(files.get(m[1]), 'changed'); if (String(o.headers['Content-Type']).includes('json')) { const b = JSON.parse(o.body); if (b.appProperties) Object.assign(f.appProperties, b.appProperties); if (b.trashed) f.trashed = true; } return J({ id: f.id }); }
  const txt = typeof o.body === 'string' ? o.body : await o.body.text(), multi = url.pathname.includes('upload'), meta = multi ? JSON.parse(txt.split('\r\n\r\n')[1].split('\r\n--')[0]) : JSON.parse(txt);
  if (files.get(meta.parents[0])?.owner === 'ann') touched.push(`wrote ${meta.name} into Ann's folder`);
  return J({ id: add('bo', meta.name, meta.parents[0], meta.appProperties || {}, multi ? {} : null) });
};
const G = await import('../docs/js/google.js'); let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ✓ ' + name); } catch (e) { fails++; console.log('  ✗ ' + name + ': ' + e.message); } };
await t('a shared Opus folder is not taken for your own', async () => assert.equal(await G.loadRemoteState('My Apps'), null));
await t('your own folder is made in your own Drive', async () => { await G.saveRemoteState('My Apps', { app: 'mandarin', rotas: {}, me: { name: 'Bo', id: '2' } }); assert.ok([...files.values()].some(f => f.owner === 'bo' && f.appProperties.citrusApp === 'mandarin')); });
await t('nobody else’s shift kit or proposals are offered', async () => { assert.equal(await G.readOtherFile('My Apps', 'claude', 'shift-kit.json'), null); });
await t('rotas are looked for in your own folder', async () => assert.deepEqual(await G.listRotaFiles('My Apps'), []));
await t('nothing of Ann’s was listed, opened, changed or written into', () => assert.deepEqual(touched, []));
await t('the icon’s Shift kit shortcut is only in the kit’s own manifest', () => { const m = (f) => JSON.parse(fs.readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8')), a = m('manifest.webmanifest'), b = m('manifest-kit.webmanifest'); assert.ok(!/kit/i.test(JSON.stringify(a.shortcuts)) && /kit/.test(JSON.stringify(b.shortcuts))); assert.equal(a.id, b.id); assert.deepEqual(a.share_target, b.share_target); });
console.log(fails ? `${fails} FAILED` : 'twopeople: all passed'); process.exit(fails ? 1 : 0);
