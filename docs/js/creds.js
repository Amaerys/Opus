// Licences, certificates and CME (pure). state.creds[id] = {kind, name, number, issued, expires, provider, at};
// state.cme[id] = {date, title, hours, cat, provider, credId, at}. Expiry dates drive the Today card, Citrus's pending list
// and the CV. Nothing here is legal advice: the CME target is yours to set (Settings › Career).
import { keyOf, fromKey, startOfDay, uid } from './util.js';

export const KINDS = [
  ['scfhs', 'SCFHS licence', 'Saudi Commission for Health Specialties registration / classification'],
  ['bls', 'BLS', 'Basic Life Support'], ['acls', 'ACLS', 'Advanced Cardiovascular Life Support'], ['pals', 'PALS', 'Paediatric Advanced Life Support'],
  ['atls', 'ATLS', 'Advanced Trauma Life Support'], ['iqama', 'Work permit', 'Residence / work permit'], ['malpractice', 'Malpractice insurance', ''],
  ['passport', 'Passport', ''], ['contract', 'Contract', ''], ['paper', 'Other document', 'A letter, a degree, a card: any paper you are asked for'],
  ['other', 'Other', ''],
];
// Papers to have at hand (2.31), kept beside the licences for their expiry date and their file. They are not qualifications: never
// in the CV, and what other apps read names them by kind only, never by the name you typed.
export const PAPERS = new Set(['passport', 'contract', 'paper']);
export const publicName = (c) => (PAPERS.has(c.kind) ? (c.kind === 'paper' ? 'Document' : KIND_LABEL[c.kind]) : c.name);
// The file of a licence or paper (a photo or a PDF) lives on this device only, in the files store, under this id.
export const DOC_MAX = 20 * 1024 * 1024;
export const docId = (id) => `doc:${id}`;
export const docOk = (f) => !!f && /^image\/|^application\/pdf$/.test(f.type || '') && f.size > 0 && f.size <= DOC_MAX;
export const KIND_LABEL = Object.fromEntries(KINDS.map(([k, l]) => [k, l]));
/** One warning window everywhere: Today, the briefing and Citrus (beta T4-12). */
export const WARN_DAYS = 60;
/** "expires tomorrow", "expired 3 days ago", "expires in 1 day" (beta T1-21, T4-22). */
export const dueWords = (d) => d < -1 ? `expired ${-d} days ago` : d === -1 ? 'expired yesterday' : d === 0 ? 'expires today' : d === 1 ? 'expires tomorrow' : `expires in ${d} days`;
const DATE = /^\d{4}-\d\d-\d\d$/;
const txt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const d = (v) => DATE.test(String(v || '')) ? String(v) : '';
const norm = (v) => txt(v, 80).toLowerCase();
const days = (k, now) => Math.round((fromKey(k) - startOfDay(now)) / 864e5);

export function cleanCred(c) {
  const kind = KIND_LABEL[c.kind] ? c.kind : 'other';
  return { id: c.id || uid(), kind, name: txt(c.name, 80) || KIND_LABEL[kind], number: txt(c.number, 40), issued: d(c.issued), expires: d(c.expires), provider: txt(c.provider, 80), note: txt(c.note, 200), at: Date.now() };
}
export function credErrors(c) {
  const e = {};
  if (!txt(c.name, 80) && !KIND_LABEL[c.kind]) e.name = 'Name it';
  if (c.issued && c.expires && c.expires < c.issued) e.expires = 'Expires before it was issued';
  { const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; if (c.issued && c.issued > today) e.issued = 'Issued in the future? Check the date'; }
  return e;
}
export const saveCred = (s, c) => { const x = cleanCred(c); return { ...s, creds: { ...(s.creds || {}), [x.id]: x } }; };
export function deleteCred(s, id) { const m = { ...(s.creds || {}) }; delete m[id]; return { ...s, creds: m, deleted: { ...(s.deleted || {}), [`cred:${id}`]: Date.now() } }; }
export const credList = (s) => Object.values(s.creds || {}).sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'));

/** Status of one credential: expired | soon (≤ 60 days) | ok | none (no expiry). */
export function credState(c, now = new Date()) {
  if (!c.expires) return { state: 'none', days: null };
  const n = days(c.expires, now);
  return { state: n < 0 ? 'expired' : n <= 60 ? 'soon' : 'ok', days: n };
}
/** Credentials expiring within `within` days or already expired, soonest first. An expired one stays here until it is renewed (it used to
 *  fall silent after 90 days); one that a newer card of the same kind and name replaced is left out. */
export function dueSoon(s, now = new Date(), within = WARN_DAYS) {
  const all = credList(s).map(c => ({ ...c, ...credState(c, now) })), renewed = (c) => c.days < 0 && all.some(o => o.id !== c.id && o.kind === c.kind && o.expires > c.expires && (o.kind !== 'other' || norm(o.name) === norm(c.name)));
  return all.filter(c => c.days !== null && c.days <= within && !renewed(c)).sort((a, b) => a.days - b.days);
}

/** status.json `dates`: every licence that expires in the next 400 days, for Citrus to put on the phone's calendar. Title and day
 *  only: the number, the issuer and your note stay in Opus. lead: days of notice (SCFHS and the work permit take weeks of paperwork). */
export const LEAD = { scfhs: 60, iqama: 60, malpractice: 30, bls: 45, acls: 45, pals: 45, atls: 45, other: 30 };
export function licenceDates(s, now = new Date(), url = '') {
  return credList(s).filter(c => c.expires && c.id).map(c => ({ c, n: days(c.expires, now) })).filter(x => x.n >= 0 && x.n <= 400).slice(0, 40)
    .map(({ c }) => ({ id: `opus:cred:${c.id}`, title: `${txt(c.kind === 'other' ? c.name : PAPERS.has(c.kind) ? publicName(c) : KIND_LABEL[c.kind], 40)} expires`, date: c.expires, kind: 'licence', lead: LEAD[c.kind] || 30, url }));
}

// ───────── CME
export const CME_CATS = [['1', 'Category 1 (accredited)'], ['2', 'Category 2'], ['self', 'Self-learning']];
export function cleanCme(x) {
  const hours = Math.round(Math.max(0, Math.min(200, +x.hours || 0)) * 4) / 4;
  return { id: x.id || uid(), date: d(x.date) || keyOf(new Date()), title: txt(x.title, 120), hours, cat: CME_CATS.some(([k]) => k === x.cat) ? x.cat : '1', provider: txt(x.provider, 80), at: Date.now() };
}
export const cmeErrors = (x) => { const e = {}; if (!txt(x.title, 120)) e.title = 'What was it?'; if (!(+x.hours > 0)) e.hours = 'Hours above 0'; else if (+x.hours < 0.25) e.hours = 'At least ¼ h (hours are kept in quarters)'; if (+x.hours > 200) e.hours = 'At most 200 h'; return e; };
export const saveCme = (s, x) => { const c = cleanCme(x); return { ...s, cme: { ...(s.cme || {}), [c.id]: c } }; };
export function deleteCme(s, id) { const m = { ...(s.cme || {}) }; delete m[id]; return { ...s, cme: m, deleted: { ...(s.deleted || {}), [`cme:${id}`]: Date.now() } }; }
export const cmeList = (s) => Object.values(s.cme || {}).sort((a, b) => b.date.localeCompare(a.date));
/** Your yearly target (Settings › Career), default 30 hours a year. */
export const cmeTarget = (s) => { const t = +s.settings?.career?.cmeTarget; return t > 0 && t <= 500 ? t : 30; };
/** Hours in the 12 months up to `now` and in this calendar year, against the target. */
export function cmeProgress(s, now = new Date()) {
  const year = String(now.getFullYear()), from = keyOf(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate() + 1));
  const list = cmeList(s), last12 = list.filter(x => x.date >= from && x.date <= keyOf(now)), thisYear = list.filter(x => x.date.startsWith(year));
  const sum = (a) => Math.round(a.reduce((t, x) => t + x.hours, 0) * 4) / 4, target = cmeTarget(s);
  const byCat = {}; for (const x of last12) byCat[x.cat] = (byCat[x.cat] || 0) + x.hours;
  return { last12: sum(last12), thisYear: sum(thisYear), target, pct: Math.min(100, Math.round(sum(last12) / target * 100)), byCat, count: list.length };
}
