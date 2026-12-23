// Are two written names the same person's? (pure) A rota says "Dr. Bo", another sheet "Bo Omar Example (FT)", and a small picture is read
// with a letter or two wrong. This only ever suggests: staff numbers decide, and a name alone is a question for the owner.
const words = (n) => String(n ?? '').toLowerCase().replace(/^dr\.?\s*/, '').replace(/\(.*?\)|-\s*tl$/g, ' ').split(/[^a-z\u0600-\u06ff]+/).filter(w => w.length > 1 && !/^(al|el|bin|ft|tl|dr)$/.test(w));
/** Letters that differ between two words (up to 3). */
function off(a, b) { if (Math.abs(a.length - b.length) > 2) return 3; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return Math.min(3, p[b.length]); }
const like = (a, b) => { const d = off(a, b), n = Math.min(a.length, b.length); return d === 0 || (d === 1 && n >= 4) || (d === 2 && n >= 8); };
/** How far two names agree: 2 = every word of the shorter one (two or more) is in the other, 1 = at least one word in common, 0 = nothing. */
export function sameName(a, b) { const x = words(a), y = words(b); if (!x.length || !y.length) return 0; const [s, l] = x.length <= y.length ? [x, y] : [y, x], n = s.filter(w => l.some(v => like(w, v))).length; return n === s.length && n >= 2 ? 2 : n ? 1 : 0; }
/** A rota that knows someone by one word only ("Dr. Bobby"): is that the first word of this name? */
export function onlyName(line, known) { const a = words(line), b = words(known); return b.length === 1 && b[0].length >= 4 && !!a[0] && like(a[0], b[0]); }
