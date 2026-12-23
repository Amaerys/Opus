// The shift kit's files (forms, guides, lists) on this device, so they open with no signal: IndexedDB, apart from the app's data
// (a PDF never goes into state.json, only its card does). Your Drive holds the other copy: a second device fetches it from there.
const NAME = 'mandarin.files', STORE = 'files';
let dbp = null;
const open = () => dbp || (dbp = new Promise((res, rej) => {
  if (typeof indexedDB === 'undefined') return rej(new Error('This browser can’t keep files'));
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); };
  r.onsuccess = () => { const db = r.result; db.onversionchange = () => { db.close(); dbp = null; }; res(db); };
  r.onerror = () => rej(r.error || new Error('Files could not be opened')); r.onblocked = () => rej(new Error('Files are blocked by another tab'));
}).catch(e => { dbp = null; throw e; }));
const run = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE)); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error || new Error('The file could not be saved')); t.onabort = () => rej(t.error || new Error('The file could not be saved')); }); };
/** What this device holds: Map(id → rev). Read once, kept current by put/del; the screens ask it without waiting. */
export const have = new Map(); let loaded = null;
export function load() { return (loaded ||= run('readonly', s => s.getAll()).then(l => { for (const f of l || []) have.set(f.id, f.rev || ''); return have; }).catch(() => { loaded = null; return have; })); }
/** Bytes are kept as an ArrayBuffer (some browsers lose Blobs in IndexedDB after an update). */
export async function put(id, buf, { rev = '', mime = 'application/pdf', name = '' } = {}) { await run('readwrite', s => s.put({ id, buf, rev, mime, name, at: Date.now() })); have.set(id, rev); }
export async function get(id) { return (await run('readonly', s => s.get(id))) || null; }
export async function del(id) { await run('readwrite', s => s.delete(id)).catch(() => {}); have.delete(id); }
export async function clear() { have.clear(); await run('readwrite', s => s.clear()).catch(() => {}); }
export const fromB64 = (t) => { const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
export const isPdf = (buf) => { const u = new Uint8Array(buf, 0, Math.min(5, buf.byteLength)); return String.fromCharCode(...u) === '%PDF-'; };
