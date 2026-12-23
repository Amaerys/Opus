// No emojis in the app's own code: pictures are drawn (docs/js/seventies.js, shown through art() in docs/js/icons.js) or line icons
// (ico() in docs/js/icons.js). Fails when a script, the page, the styles or a manifest holds an emoji. Node only, no browser.
// Run: node test/noemoji.mjs
import fs from 'node:fs'; import path from 'node:path';
const docs = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../docs');

// What counts: every sign Unicode lists as a picture (Extended_Pictographic: this is also the set that some phones colour in, such
// as the warning triangle, the heart and the slanted arrows), flags, the joiners and selectors that build emoji sequences, and
// the blocks the emojis came from when they were first counted (1F300–1FAFF, 2600–27BF, 2B00–2BFF, 2300–23FF).
const EMOJI = /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}\u{FE0F}\u{200D}\u{20E3}]/gu;

// Allowed everywhere: six plain type signs from the Dingbats and Miscellaneous Symbols blocks. Unicode does not list them as emoji,
// so no phone swaps them for a coloured picture, and they are used as control marks only: done, close, no, edit, and the
// pin / rating / team-leader stars.
const TYPE_SIGNS = new Set(['✓', '✕', '✗', '✎', '★', '☆']);
// Allowed in one file each, with the reason:
const IN_FILE = {
  // the art itself: its map from a saved emoji to a drawing is how an emoji in someone's data is shown without being rewritten
  'js/seventies.js': null,   // null = the whole file is skipped
  // read, never shown: two regular expressions that strip a pasted bullet (U+25AA) from text a person pasted into Career
  'js/career.js': new Set(['▪']),
  // a link mark (U+2197) on the Shift kit's "open" buttons. The file belongs to the kit's own work in progress;
  // when that lands, replace the sign with ico('open') and delete this line.
};

const files = [...fs.readdirSync(path.join(docs, 'js')).filter(f => f.endsWith('.js')).map(f => `js/${f}`),
  ...fs.readdirSync(path.join(docs, 'css')).filter(f => f.endsWith('.css')).map(f => `css/${f}`),
  ...fs.readdirSync(docs).filter(f => /\.(html|webmanifest)$/.test(f))];
const bad = [];
for (const f of files) {
  if (Object.hasOwn(IN_FILE, f) && IN_FILE[f] === null) continue;
  const ok = IN_FILE[f] || new Set();
  fs.readFileSync(path.join(docs, f), 'utf8').split('\n').forEach((line, i) => {
    const hits = [...new Set(line.match(EMOJI) || [])].filter(c => !TYPE_SIGNS.has(c) && !ok.has(c));
    if (hits.length) bad.push(`${f}:${i + 1}  ${hits.map(c => `${c} U+${c.codePointAt(0).toString(16).toUpperCase()}`).join(', ')}`);
  });
}
// the allow-list stays honest: an exception nobody needs any more must go
for (const [f, set] of Object.entries(IN_FILE)) {
  if (!fs.existsSync(path.join(docs, f))) { bad.push(`${f}: listed as an exception but the file is gone`); continue; }
  if (!set) continue; const t = fs.readFileSync(path.join(docs, f), 'utf8');
  for (const c of set) if (!t.includes(c)) bad.push(`${f}: ${c} is no longer there, take it off the allow-list`);
}
// the art is in place and the shift ratings are drawings
const sev = await import(path.join(docs, 'js/seventies.js')), SL = await import(path.join(docs, 'js/shiftlog.js'));
if (SL.MOODS?.length !== 5 || SL.MOOD_WORDS?.length !== 5) bad.push('shiftlog.js: five moods and five labels are expected');
for (const k of SL.MOODS || []) if (!sev.drawing(k)) bad.push(`seventies.js has no drawing for ${k}`);
for (const k of ['star', 'heart', 'moon', 'stethoscope', 'people', 'clock', 'coffee', 'palm', 'syringe', 'compass', 'siren', 'page', 'id', 'hourglass', 'lock', 'mobile', 'warn']) if (!sev.drawing(k)) bad.push(`seventies.js has no drawing for ${k}`);
if (!/aria-hidden="true"/.test(sev.signSvg('star')) || !/role="img" aria-label="favourite"/.test(sev.signSvg('star', { label: 'favourite' }))) bad.push('a picture beside words is hidden from screen readers, one that stands alone is labelled');

if (bad.length) { console.log(bad.map(b => '  ✗ ' + b).join('\n')); console.log(`FAILED: ${bad.length}`); process.exit(1); }
console.log(`  ✓ no emojis: ${files.length} files, pictures are drawn`);
