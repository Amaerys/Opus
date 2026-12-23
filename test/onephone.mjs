// Opus on one phone, an iPhone above all: files leave through the share sheet, and no file of the app holds a pattern an older iPhone cannot read.
import assert from 'node:assert/strict'; import fs from 'node:fs';
let fails = 0; const t = async (name, fn) => { try { await fn(); console.log('  ✓ ' + name); } catch (e) { fails++; console.log('  ✗ ' + name + ': ' + e.message); } };
const docs = new URL('../docs/', import.meta.url), read = (f) => fs.readFileSync(new URL(f, docs), 'utf8');
const shared = [], clicked = [];
globalThis.window = globalThis; globalThis.document = { createElement: (tag) => ({ tag, style: {}, setAttribute(k, v) { this[k] = v; }, addEventListener() {}, append() {}, remove() {}, click() { clicked.push(this); } }), createTextNode: (x) => x, body: { append() {} } };
URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
const phone = (ua, can, fail) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: ua, platform: '', maxTouchPoints: 5, ...(can ? { canShare: ({ files }) => can(files[0]), share: async ({ files }) => { if (fail) throw Object.assign(new Error('x'), { name: fail }); shared.push(files[0]); } } : {}) } });
phone('Mozilla/5.0 (Linux; Android 14)', () => true);
const { saveFile } = await import('../docs/js/util.js');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', json = () => new Blob(['{}'], { type: 'application/json' }), reset = () => { shared.length = 0; clicked.length = 0; };
await t('Android and computers download as before', async () => { assert.equal(await saveFile(json(), 'b.json'), 'saved'); assert.equal(shared.length, 0); assert.equal(clicked.length, 1); });
await t('an iPhone gets the share sheet, never a download', async () => { reset(); phone(IPHONE, () => true); assert.equal(await saveFile(json(), 'b.json'), 'shared'); assert.equal(shared[0].name, 'b.json'); assert.equal(clicked.length, 0); });
await t('a backup an iPhone will not share as .json goes as text', async () => { reset(); phone(IPHONE, (f) => f.type === 'text/plain'); assert.equal(await saveFile(json(), 'b.json'), 'shared'); assert.equal(shared[0].name, 'b.json.txt'); });
await t('closing the share sheet saves nothing and says nothing', async () => { reset(); phone(IPHONE, () => true, 'AbortError'); assert.equal(await saveFile(json(), 'b.json'), ''); assert.equal(clicked.length, 0); });
await t('no lookbehind in the app (iPhones before iOS 16.4 would show an empty page)', () => { for (const f of fs.readdirSync(new URL('js/', docs))) assert.ok(!/\(\?<[=!]/.test(read('js/' + f)), f); });
await t('the iPhone status bar can be read on the light look', () => assert.match(read('index.html'), /status-bar-style" content="default"/));
await t('payslip amounts still read right', async () => { const { parsePayslip } = await import('../docs/js/payslips.js'); const p = parsePayslip('Basic salary 9,000.50\nHousing allowance: 1,200 2,250.00\nNet pay SAR11,250.75'); assert.deepEqual([p.basic, p.housing, p.net], [9000.5, 2250, 11250.75]); });
console.log(fails ? `${fails} FAILED` : 'onephone: all passed'); process.exit(fails ? 1 : 0);
