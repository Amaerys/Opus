// Career › Pay, Licences and CV. Logic in payslips.js, creds.js and cv.js.
import { hinted } from './hint.js';
import { ico, art } from './icons.js';
import { h, toast, keyOf, fromKey, MONTHS, saveFile } from './util.js';
import * as P from './payslips.js';
import * as K from './creds.js';
import * as KF from './kit-files.js';
import * as CV from './cv.js';
import { currentJob, total, jobList, bulletsIn, bulletsToDid, cleanJob } from './career.js';
import { revert } from './store.js';

let ctx = null;
export function initCareerPlus(c) { ctx = c; }
const S = () => ctx.S();
let fid = 0;
const field = (label, input, err = null) => { const id = input.id || (input.id = `cp-${++fid}`); return h('div', { class: 'field' }, h('label', { for: id }, label), input, err); };
const ymLabel = (k) => { const [y, m] = k.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const fd = (k) => { if (!k) return ''; const d = fromKey(k); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
const sar = (n) => `${Math.round(n).toLocaleString('en-GB')} SAR`;
const errBox = () => h('div', { class: 'tiny field-err', 'aria-live': 'polite' });
const PREFIX = { payslips: 'pay', creds: 'cred', cme: 'cme' };
const undo = (msg, before, key, coll) => toast(msg, 'ok', { action: { label: 'Undo', run: () => ctx.update(x => revert(x, coll, PREFIX[coll], key, before)) } });

// ───────── Pay
export function renderPay() {
  const s = S(), sum = P.slipSummary(s), job = currentJob(s);
  const head = h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Payslips'), h('button', { class: 'btn sm primary', onClick: () => slipSheet() }, '＋ Add a month')),
    h('div', { class: 'small muted' }, job ? `Each month is checked against your ${job.employer} contract (${sar(total(job))} a month) and the overtime your rota shows.` : 'Add your current job under Jobs to check payslips against the contract.'),
    sum.list.length ? h('div', { class: 'grid2', style: { marginTop: '8px' } }, h('div', { class: 'stat' }, h('b', {}, sar(sum.avg)), h('span', {}, `average net, last ${sum.list.length}`)), h('div', { class: 'stat' }, h('b', {}, String(sum.missing.length || '–')), h('span', {}, 'months not entered'))) : null,
    sum.missing.length ? h('div', { class: 'chips', style: { marginTop: '8px' } }, sum.missing.map(m => h('button', { class: 'chip', onClick: () => slipSheet(m) }, `＋ ${ymLabel(m)}`))) : null);
  const rows = sum.list.map(sl => { const c = P.checkSlip(s, sl), worst = c.lines.find(l => l.level === 'warn') ? 'warn' : c.lines.find(l => l.level === 'info') ? 'info' : 'ok';
    return h('div', { class: `card pay-row ${worst}` }, h('div', { class: 'row' }, h('b', { class: 'grow' }, ymLabel(sl.month)), h('span', { class: 'small' }, h('b', {}, sar(sl.net)), h('span', { class: 'dim' }, ` net · ${sar(c.gross)} gross`)), h('button', { class: 'btn sm ghost', 'aria-label': `Edit ${ymLabel(sl.month)}`, onClick: () => slipSheet(sl.month) }, '✎')),
      c.lines.map(l => h('div', { class: `small pay-l ${l.level}` }, l.level === 'warn' ? [art('warn', { size: 20 }), ' '] : l.level === 'ok' ? '✓ ' : '· ', l.msg))); });
  return [head, ...rows];
}
const ymOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
function slipSheet(month = '') {
  // a new payslip opens on the newest month not entered yet, empty: it never starts from another month's numbers (T4-03)
  const s = S(), now = new Date();
  let def = month; for (let i = 0; !def && i < 24; i++) { const k = ymOf(new Date(now.getFullYear(), now.getMonth() - i, 1)); if (!s.payslips?.[k]) def = k; }
  def ||= ymOf(now);
  const cur = month ? (s.payslips?.[def] || {}) : {}, job = P.jobForMonth(s, def) || currentJob(s);
  const v = { ...(job && !cur.at ? { basic: job.basic, housing: job.housing, transport: job.transport, other: job.other } : {}), ...cur }, errs = {};
  const mon = h('input', { type: 'month', value: def, max: `${now.getFullYear() + 1}-12` });
  const inp = (k) => { errs[k] = errBox(); return field(P.LABELS[k], h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-f': k, value: v[k] ?? '', placeholder: '0', onInput: (e) => { v[k] = e.target.value; } }), errs[k]); };
  errs.month = errBox();
  const paid = h('input', { type: 'date', value: cur.paidOn || '', onInput: (e) => { v.paidOn = e.target.value; } }), note = h('input', { value: cur.note || '', maxlength: 200, placeholder: 'Optional', onInput: (e) => { v.note = e.target.value; } });
  const box = ctx.sheet([h('h2', {}, month ? `Payslip · ${ymLabel(month)}` : 'Add a payslip'), h('div', { class: 'small muted' }, ctx.solo?.() ? 'Stays on this phone.' : 'Stays in your own Drive; never sent to the hub.'),
    h('div', { class: 'row', style: { gap: '8px', margin: '6px 0' } }, h('label', { class: 'btn sm' }, ico('file'), 'Read from a PDF', h('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onChange: async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      try {
        const { pdfText } = await import('./pdftext.js'); const r = P.parsePayslip(await pdfText(f, { maxPages: 3 }));
        if (!r.found.length) return toast('No amounts found in that PDF. Type them in instead.', 'err');
        for (const k of r.found) { v[k] = r[k]; const el = box.box.querySelector(`[data-f="${k}"]`); if (el) el.value = r[k]; }
        if (r.month && !month) mon.value = r.month;
        toast(`Filled ${r.found.length} field${r.found.length > 1 ? 's' : ''} from the PDF. Check them before saving.`, 'ok');
      } catch (err) { console.warn(err); toast('That PDF could not be read on this device.', 'err'); }
    } })), h('span', { class: 'tiny dim' }, 'Read on this phone; the file is not uploaded or kept.')),
    field('Month', mon, errs.month), h('div', { class: 'grid2' }, ...['basic', 'housing', 'transport', 'other', 'overtime', 'deductions'].map(inp)), inp('net'),
    h('div', { class: 'grid2' }, field('Paid on', paid), field('Note', note)),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => {
      const m = mon.value, e = P.slipErrors(m, v); for (const [k, el] of Object.entries(errs)) el.textContent = e[k] || '';
      if (Object.keys(e).length) return toast('Fix the highlighted field first', 'err');
      const before = S().payslips?.[m];
      if (before && m !== month && !confirm(`${ymLabel(m)} already has a payslip (net ${before.net}). Replace it?`)) return;   // T4-02
      ctx.update(x => { let y = P.saveSlip(x, m, v); if (month && month !== m) y = P.deleteSlip(y, month); return y; }); box.close(); toast(`Saved ${ymLabel(m)}`, 'ok'); if (before && m !== month) undo(`Replaced ${ymLabel(m)}`, before, m, 'payslips');
    } }, 'Save'), cur.at ? h('button', { class: 'btn ghost danger', onClick: () => { const before = cur; ctx.update(x => P.deleteSlip(x, def)); box.close(); undo(`${ymLabel(def)} removed`, before, def, 'payslips'); } }, 'Remove') : null)]);
}

// ───────── Licences, certificates and CME
export function renderCreds() {
  const s = S(), now = new Date(), list = K.credList(s), cme = K.cmeProgress(s, now);
  const credRows = list.map(c => { const st = K.credState(c, now), word = st.state === 'none' ? 'no expiry' : st.state === 'expired' ? `expired ${fd(c.expires)}` : `to ${fd(c.expires)}${st.days <= 60 ? ` · in ${st.days} d` : ''}`;
    const row = h('button', { class: `item clickable cred grow ${st.state}`, onClick: () => credSheet(c) }, h('div', { class: 'grow' }, h('div', { class: 'name' }, c.name), h('div', { class: 'meta' }, [K.KIND_LABEL[c.kind] !== c.name ? K.KIND_LABEL[c.kind] : '', c.number, c.provider, hasDoc(c) ? 'file on this phone' : ''].filter(Boolean).join(' · '))), h('span', { class: `chip ${st.state === 'expired' ? 'late' : st.state === 'soon' ? 'warnc' : ''}` }, word));
    // its file in one tap, where the phone can share files: for the day someone asks for it on WhatsApp
    return hasDoc(c) && canShareFiles() ? h('div', { class: 'row cred-row' }, row, h('button', { class: 'btn icon cred-share', 'aria-label': `Share the file of ${c.name}`, title: 'Share its file', onClick: () => shareDoc(c) }, ico('share'))) : row; });
  docsReady(s);
  const missing = ['scfhs', 'bls', 'acls'].filter(k => !list.some(c => c.kind === k));
  const credCard = h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Licences and certificates'), h('button', { class: 'btn sm primary', onClick: () => credSheet() }, '＋ Add')),
    list.length ? h('div', { class: 'list' }, credRows) : h('div', { class: 'small muted' }, 'Your SCFHS licence, BLS and ACLS, with their expiry dates. Opus warns 60 days ahead on Today' + (ctx.family?.() === false ? '.' : ' (and in Citrus, if you use it).')),
    list.length ? h('div', { class: 'tiny dim', style: { marginTop: '8px' } }, 'A passport, a contract or any other paper fits here too, each with a photo or PDF kept on this phone.') : null,
    missing.length ? h('div', { class: 'chips', style: { marginTop: '8px' } }, missing.map(k => h('button', { class: 'chip', onClick: () => credSheet({ kind: k }) }, `＋ ${K.KIND_LABEL[k]}`))) : null);
  const cmeCard = h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'CME hours'), h('button', { class: 'btn sm primary', onClick: () => cmeSheet() }, '＋ Log')),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', { class: 'big-n' }, String(cme.last12)), h('span', { class: 'small muted' }, ` of ${cme.target} h in the last 12 months · ${cme.thisYear} h in ${now.getFullYear()}`)), h('button', { class: 'btn sm ghost', 'aria-label': 'CME target', onClick: targetSheet }, ico('gear'))),
    h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': cme.pct, 'aria-label': 'CME hours toward your target' }, h('i', { style: { width: `${cme.pct}%` } })),
    h('div', { class: 'list', style: { marginTop: '8px' } }, K.cmeList(s).slice(0, 12).map(x => h('button', { class: 'item clickable', onClick: () => cmeSheet(x) }, h('div', { class: 'grow' }, h('div', { class: 'name' }, x.title), h('div', { class: 'meta' }, [fd(x.date), K.CME_CATS.find(([k]) => k === x.cat)?.[1], x.provider].filter(Boolean).join(' · '))), h('b', {}, `${x.hours} h`)))),
    !cme.count ? h('div', { class: 'small muted' }, 'Log courses, conferences and modules as you do them. The target is yours to set (the gear button).') : null);
  return [h('div', { class: 'cols' }, h('div', {}, credCard), h('div', {}, cmeCard))];
}
// ───────── the file of a licence or paper (2.31): a photo or a PDF, on this device only
let docsAsked = false;
const hasDoc = (c) => KF.have.has(K.docId(c.id));
const canShareFiles = () => { try { return !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'a.pdf', { type: 'application/pdf' })] }); } catch { return false; } };
const sizeOf = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fileOf = (rec, c) => new File([rec.buf], rec.name || `${c.name}.${/pdf/.test(rec.mime) ? 'pdf' : 'jpg'}`, { type: rec.mime || 'application/octet-stream' });
/** The files store is read once; then the list is drawn again so the rows that have a file say so. Files of licences that were
 *  removed more than ten minutes ago (past the Undo) are dropped from the device. */
function docsReady(s) {
  if (docsAsked) return; docsAsked = true;
  KF.load().then(async () => { let any = false;
    for (const k of [...KF.have.keys()]) { if (!k.startsWith('doc:')) continue; const id = k.slice(4), gone = S().deleted?.[`cred:${id}`]; if (!S().creds?.[id] && gone && Date.now() - gone > 600000) await KF.del(k); else any = true; }
    if (any) ctx.render(); }).catch(() => {});
}
async function shareDoc(c) {
  try { const rec = await KF.get(K.docId(c.id)); if (!rec) return toast('Its file is not on this phone'); await navigator.share({ files: [fileOf(rec, c)], title: c.name }); } catch (e) { if (e?.name !== 'AbortError') toast('Could not share the file', 'err'); }
}
function openDoc(rec) { const u = URL.createObjectURL(new Blob([rec.buf], { type: rec.mime })); const w = window.open(u, '_blank'); if (!w) { const a = h('a', { href: u, download: rec.name || 'document' }); document.body.append(a); a.click(); a.remove(); } setTimeout(() => URL.revokeObjectURL(u), 120000); }
function docBlock(c) {
  const id = K.docId(c.id), wrap = h('div', { class: 'card cred-doc' });
  const pick = h('input', { type: 'file', accept: 'image/*,application/pdf', hidden: '', 'aria-label': 'Photo or PDF of this document', onChange: async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    if (!K.docOk(f)) return toast(f.size > K.DOC_MAX ? 'That file is over 20 MB: take a smaller photo or a lighter PDF' : 'Only a photo or a PDF fits here', 'err');
    try { await KF.put(id, await f.arrayBuffer(), { rev: 'own', mime: f.type, name: String(f.name || '').slice(0, 120) }); toast('Kept on this phone', 'ok'); paint(); ctx.render(); } catch (err) { toast(err.message || 'The file could not be kept', 'err'); } } });
  const paint = async () => { await KF.load().catch(() => {}); const rec = KF.have.has(id) ? await KF.get(id).catch(() => null) : null;
    wrap.replaceChildren(h('div', { class: 'title' }, 'Its file'), pick,
      rec ? h('div', { class: 'small' }, `${rec.name || 'File'} · ${sizeOf(rec.buf.byteLength)}`) : null,
      h('div', { class: 'tiny dim' }, rec ? 'On this phone only: not in your backup, not in your Drive. A new phone needs it attached again.' : 'A photo or a PDF of it, to have at hand when someone asks. It stays on this phone only: not in your backup, not in your Drive.'),
      h('div', { class: 'row wrap', style: { marginTop: '8px' } }, rec && canShareFiles() ? h('button', { class: 'btn primary grow', type: 'button', onClick: () => shareDoc(c) }, ico('share'), 'Share') : null,
        rec ? h('button', { class: `btn grow ${canShareFiles() ? '' : 'primary'}`, type: 'button', onClick: () => openDoc(rec) }, 'Open') : null,
        h('button', { class: `btn grow ${rec ? '' : 'primary'}`, type: 'button', onClick: () => pick.click() }, rec ? 'Replace' : 'Attach a photo or PDF'),
        rec ? h('button', { class: 'btn ghost danger', type: 'button', onClick: async () => { await KF.del(id); toast('File removed from this phone', 'ok', { action: { label: 'Undo', run: async () => { await KF.put(id, rec.buf, { rev: 'own', mime: rec.mime, name: rec.name }); if (wrap.isConnected) paint(); ctx.render(); } } }); paint(); ctx.render(); } }, 'Remove file') : null)); };
  paint(); return wrap;
}
function credSheet(c = {}) {
  const v = { kind: 'scfhs', ...c }, errs = { name: errBox(), expires: errBox() };
  const kind = h('select', { onChange: (e) => { v.kind = e.target.value; if (!name.value) name.placeholder = K.KIND_LABEL[v.kind]; } }, K.KINDS.map(([k, l]) => h('option', { value: k, selected: v.kind === k }, l)));
  const name = h('input', { value: c.name || '', placeholder: K.KIND_LABEL[v.kind], maxlength: 80, onInput: (e) => { v.name = e.target.value; } });
  const num = h('input', { value: c.number || '', maxlength: 40, placeholder: 'Licence or certificate number', onInput: (e) => { v.number = e.target.value; } });
  const iss = h('input', { type: 'date', value: c.issued || '', onInput: (e) => { v.issued = e.target.value; } }), exp = h('input', { type: 'date', value: c.expires || '', onInput: (e) => { v.expires = e.target.value; } });
  const prov = h('input', { value: c.provider || '', maxlength: 80, placeholder: 'e.g. SCFHS, AHA, SHA', onInput: (e) => { v.provider = e.target.value; } });
  const box = ctx.sheet([h('h2', {}, c.id ? c.name : 'Add a licence or certificate'), field('Kind', kind), field('Name', name, errs.name), field('Number', num), h('div', { class: 'grid2' }, field('Issued', iss), field('Expires', exp, errs.expires)), field('Issued by', prov), c.id ? docBlock(c) : h('div', { class: 'tiny dim' }, 'Save it first; then you can attach a photo or a PDF of it.'),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { const e = K.credErrors(v); for (const [k, el] of Object.entries(errs)) el.textContent = e[k] || ''; if (Object.keys(e).length) return toast('Fix the highlighted field first', 'err'); ctx.update(x => K.saveCred(x, v)); box.close(); toast('Saved', 'ok'); } }, 'Save'),
      c.id ? h('button', { class: 'btn ghost danger', onClick: () => { const before = S().creds?.[c.id]; ctx.update(x => K.deleteCred(x, c.id)); box.close(); undo(`${c.name} removed`, before, c.id, 'creds'); } }, 'Remove') : null)]);
}
function cmeSheet(x = {}) {
  const v = { date: keyOf(new Date()), cat: '1', ...x }, errs = { title: errBox(), hours: errBox() };
  const box = ctx.sheet([h('h2', {}, x.id ? 'CME activity' : 'Log CME'),
    field('What', h('input', { value: x.title || '', maxlength: 120, placeholder: 'Course, conference, module', onInput: (e) => { v.title = e.target.value; } }), errs.title),
    h('div', { class: 'grid2' }, field('Date', h('input', { type: 'date', value: v.date, onInput: (e) => { v.date = e.target.value; } })), field('Hours', h('input', { type: 'number', inputmode: 'decimal', min: 0.25, max: 200, step: 0.25, value: x.hours ?? '', onInput: (e) => { v.hours = e.target.value; } }), errs.hours)),
    h('div', { class: 'grid2' }, field('Category', h('select', { onChange: (e) => { v.cat = e.target.value; } }, K.CME_CATS.map(([k, l]) => h('option', { value: k, selected: v.cat === k }, l)))), field('Provider', h('input', { value: x.provider || '', maxlength: 80, onInput: (e) => { v.provider = e.target.value; } }))),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { const e = K.cmeErrors(v); for (const [k, el] of Object.entries(errs)) el.textContent = e[k] || ''; if (Object.keys(e).length) return toast('Fix the highlighted field first', 'err'); ctx.update(st => K.saveCme(st, v)); box.close(); toast(`${+v.hours} h logged`, 'ok'); } }, 'Save'),
      x.id ? h('button', { class: 'btn ghost danger', onClick: () => { const before = S().cme?.[x.id]; ctx.update(st => K.deleteCme(st, x.id)); box.close(); undo('Removed', before, x.id, 'cme'); } }, 'Remove') : null)]);
}
function targetSheet() {
  const s = S(), i = h('input', { type: 'number', min: 1, max: 500, value: K.cmeTarget(s), inputmode: 'numeric' }), err = errBox();
  const box = ctx.sheet([h('h2', {}, 'CME target'), h('div', { class: 'small muted' }, 'Hours you aim for in any 12 months. Check your own classification’s requirement with SCFHS; Opus does not assume one.'), field('Hours per 12 months', i, err),
    h('button', { class: 'btn primary', onClick: () => { const n = Math.round(+i.value); if (!(n >= 1 && n <= 500)) { err.textContent = 'Between 1 and 500'; return; } ctx.update(x => ({ ...x, settings: { ...x.settings, career: { ...(x.settings?.career || {}), cmeTarget: n } } })); box.close(); toast(`Target ${n} h`, 'ok'); } }, 'Save')]);
}

// ───────── CV
export function renderCv() {
  const s = S(), c = { ...CV.cleanCv(s.cv || {}), ...(s.cv || {}) }, jobs = CV.cvJobs(s), filled = CV.CV_FIELDS.filter(([k]) => c[k]).length, waiting = jobList(s).filter(j => bulletsIn(j).length);
  // lines written as "• …" in a job's notes read like CV lines, but notes never print: one tap moves them, one tap undoes it
  const move = () => { const before = waiting; ctx.update(x => ({ ...x, jobs: { ...x.jobs, ...Object.fromEntries(before.map(j => [j.id, cleanJob(bulletsToDid(j))])) } })); ctx.render?.(); toast('Moved to “What I did”', 'ok', { action: { label: 'Undo', run: () => { ctx.update(x => ({ ...x, jobs: { ...x.jobs, ...Object.fromEntries(before.map(j => [j.id, { ...j, at: Date.now() }])) } })); ctx.render?.(); } } }); };
  const n = waiting.reduce((a, j) => a + bulletsIn(j).length, 0);
  return [h('div', { class: 'card' }, h('div', { class: 'title' }, hinted('CV', 'What goes on the CV', 'Built from your jobs, licences and CME, plus the lines you write here. Pay, ratings and notes never appear on it.')),
    h('div', { class: 'small', style: { margin: '8px 0' } }, `${jobs.length} job${jobs.length === 1 ? '' : 's'} · ${K.credList(s).filter(c => !K.PAPERS.has(c.kind)).length} licences · ${filled} of ${CV.CV_FIELDS.length} lines filled`),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn', onClick: cvSheet }, '✎ Edit my lines'), h('button', { class: 'btn primary', onClick: openCv }, 'Open printable CV'), h('button', { class: 'btn', onClick: downloadCv }, ico('download'), 'Download'))),
    n ? h('div', { class: 'card row wrap' }, h('div', { class: 'grow small' }, `${n} line${n === 1 ? '' : 's'} about what you did ${n === 1 ? 'is' : 'are'} in your job notes, which stay off the CV.`), h('button', { class: 'btn primary', onClick: move }, 'Put them on the CV')) : null,
    h('div', { class: 'card cv-prev' }, h('iframe', { title: 'CV preview', class: 'cv-frame', sandbox: '', srcdoc: CV.cvHtml(s) }))];
}
function cvSheet() {
  const s = S(), c = { ...(s.cv || {}) }, v = { ...c };
  const box = ctx.sheet([h('h2', {}, 'Your CV lines'), ...CV.CV_FIELDS.map(([k, l]) => { const multi = /summary|education|skills|extra/.test(k), el = h(multi ? 'textarea' : 'input', { rows: multi ? 3 : null, value: multi ? null : c[k] || '', maxlength: k === 'summary' ? 800 : 1200, onInput: (e) => { v[k] = e.target.value; } }, multi ? c[k] || '' : null); return field(l, el); }),
    h('button', { class: 'btn primary', onClick: () => { ctx.update(x => ({ ...x, cv: CV.cleanCv(v) })); box.close(); toast('CV saved', 'ok'); } }, 'Save')]);
}
function cvBlob() { return new Blob([CV.cvHtml(S())], { type: 'text/html' }); }
// window.open(…, 'noopener') always returns null, so the old fallback downloaded the CV on every tap (T4-08): a link opens it instead
function openCv() { const url = URL.createObjectURL(cvBlob()), a = h('a', { href: url, target: '_blank', rel: 'noopener' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
function downloadCv() { return saveFile(cvBlob(), `CV-${(S().cv?.name || 'mandarin').replace(/[^\w]+/g, '-')}.html`); }

// ───────── Today: a licence close to expiry
export function credsTodayCard(now = new Date()) {
  const due = K.dueSoon(S(), now, 60); if (!due.length) return null;
  return h('div', { class: 'card' }, h('div', { class: 'title' }, 'Licences'), due.map(c => h('div', { class: `small ${c.days < 0 ? 'late' : ''}` }, `${c.name}: ${c.days < 0 ? `expired ${-c.days} days ago` : c.days === 0 ? 'expires today' : `expires in ${c.days} days (${fd(c.expires)})`}`)),
    h('button', { class: 'btn sm ghost', onClick: () => ctx.go('career', 'creds') }, 'Open Licences'));
}

/** The rest of a career file: payslips, licences, CME and the CV, each checked like a hand entry (T4-17). */
export function importExtras(st, d, counts = {}) {
  let s = st;
  if (d.payslips && typeof d.payslips === 'object' && !Array.isArray(d.payslips)) for (const [m, x] of Object.entries(d.payslips)) if (x && typeof x === 'object' && !Object.keys(P.slipErrors(m, x)).length) { s = P.saveSlip(s, m, x); counts.payslips = (counts.payslips || 0) + 1; }
  if (Array.isArray(d.creds)) for (const c of d.creds) if (c && typeof c === 'object' && !Object.keys(K.credErrors(c)).length) { s = K.saveCred(s, c); counts.creds = (counts.creds || 0) + 1; }
  if (Array.isArray(d.cme)) for (const c of d.cme) if (c && typeof c === 'object' && !Object.keys(K.cmeErrors(c)).length) { s = K.saveCme(s, c); counts.cme = (counts.cme || 0) + 1; }
  if (d.cv && typeof d.cv === 'object' && !Array.isArray(d.cv) && Object.keys(d.cv).length) { s = { ...s, cv: CV.cleanCv(d.cv) }; counts.cv = 1; }
  return s;
}
