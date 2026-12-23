// One journal, in Citrus. What Opus does for it (pure): the "Write in journal" link of a shift, the file with your shift notes that
// Citrus shows beside your pages, and the small facts you kept about people there, shown here when they are on with you.
// The note stays yours in Opus: Citrus only reads it. Nothing here guesses: a fact shows only for the one person its name fits.
import { dayInfo } from './model.js';
import { fromKey } from './util.js';
import { siteName, partOf } from './sites.js';
import { zoneOf } from './zones.js';
import * as N from './nurses.js';

export const CITRUS_URL = 'https://citrus.citrusgrove.dev/', FEED_FILE = 'journal.json', FACTS_FILE = 'people-facts.json';
const DAY = /^\d{4}-\d\d-\d\d$/, plain = (n) => String(n || '').replace(/^Dr\.?\s*/i, '').replace(/\s+-\s+.*$/, '').replace(/\s+/g, ' ').trim();
/** What you did on a day, for a page: { place, part, team: [full names of those at your site with you, posted nurses last] } or null. */
export function shiftOn(s, date) {
  const i = dayInfo(s, date), mine = i.mine?.shift.kind === 'work' ? i.mine : null, e = mine || i.field; if (!e) return null;
  const nurses = mine && N.nurseRotas(s).length ? (N.workingWithMe(s, date, mine)?.confirmed || []).map(r => r.person.name) : [];
  const team = mine ? [...i.withMe, ...i.alsoAtSite].map(x => (x.entry || x).person?.name) : [];
  return { place: mine ? siteName(mine.code, mine.shift) || mine.shift.label : zoneOf(e.shift).name, part: partOf(e.shift), team: [...new Set([...team, ...nurses].filter(Boolean).map(plain))].slice(0, 30) };
}
const b64 = (o) => { let t = ''; for (const c of new TextEncoder().encode(JSON.stringify(o))) t += String.fromCharCode(c); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
/** The link that opens Citrus's writing page on that shift's day with the note and the face carried over. The words stand behind the #,
 *  which a browser never sends to any server. */
export function writeUrl(key, log = {}) { const p = { ...(log?.note ? { text: log.note } : {}), ...(log?.rating ? { mood: log.rating } : {}) }; return `${CITRUS_URL}?do=write&date=${key}&from=mandarin${Object.keys(p).length ? `#page=${b64(p)}` : ''}`; }

/** journal.json: every shift that has a note, with its real date, place and who was on. Gone from Opus, gone from here. */
export function buildFeed(s, now = new Date(), base = 'https://opus.citrusgrove.dev/') {
  const entries = Object.entries(s.shiftLog || {}).filter(([k, v]) => DAY.test(k) && String(v?.note || '').trim()).sort(([a], [b]) => b.localeCompare(a)).map(([k, v]) => {
    const sh = shiftOn(s, fromKey(k)), place = sh?.place || '';
    return { id: k, date: k, at: v.at || 0, title: place ? [place, { Day: 'day', Eve: 'evening', Night: 'night' }[sh.part]].filter(Boolean).join(' ') : 'Shift note', text: String(v.note).trim(), ...(v.rating ? { mood: v.rating } : {}), ...(place ? { place } : {}), ...(sh?.team.length ? { with: sh.team } : {}), url: `${base}?do=log&date=${k}` };
  });
  return { app: 'mandarin', kind: 'journal-feed', contract: 1, updatedAt: now.toISOString(), entries };
}

// ───────── facts from the journal
const nk = (n) => plain(String(n).replace(/_/g, ' ')).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ends = (n) => { const w = nk(n).split(' '); return w.length > 2 ? `${w[0]} ${w[w.length - 1]}` : w.join(' '); };
/** Citrus's file → [{ id, name, key, text, date }], or null when it is not one. */
export function cleanFacts(raw) {
  if (raw?.kind !== 'people-facts' || !Array.isArray(raw.facts)) return null;
  return raw.facts.filter(f => f && typeof f === 'object' && typeof f.name === 'string' && typeof f.text === 'string' && f.text.trim()).slice(0, 2000).map(f => ({ id: String(f.id || '').slice(0, 40), name: f.name.slice(0, 80), key: typeof f.key === 'string' ? f.key.slice(0, 90) : '', text: f.text.trim().slice(0, 300), date: DAY.test(f.date || '') ? f.date : '' }));
}
/** The facts about one person of the rota. everyone: all people the name could mean; a name that fits two of them shows for neither. */
export function factsFor(facts, person, everyone) {
  const key = person.id ? `id:${person.id}` : `name:${String(person.name).toLowerCase()}`, me = nk(person.name), short = ends(person.name);
  const only = (test) => new Set(everyone.filter(p => test(p.name)).map(p => (p.id ? `id:${p.id}` : nk(p.name)))).size <= 1;
  return (facts || []).filter(f => { if (f.key) return f.key === key; const k = nk(f.name); return k === me ? only(n => nk(n) === k) : k === short && k.includes(' ') ? only(n => ends(n) === k || nk(n) === k) : false; }).sort((a, b) => b.date.localeCompare(a.date));
}
