// The lab's start (Citrus's docs/lab.html with app=Opus): a made-up busy month in, the app up, then what a finger would do, for a picture.
const o = window.LAB, put = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
if (o.seed !== 'none') { const now = new Date(), { seedBig } = await import('../seed-big.mjs'), { state, ui } = seedBig({ year: now.getFullYear(), month: now.getMonth() + 1 }); put('mandarin.state.v1', state); put('mandarin.ui', { ...ui, ...(o.ui ? { ui: o.ui } : {}) }); }
if (o.view) location.hash = '#' + o.view;
await import('../../docs/js/app.js');
if (o.do || o.fit) await (await import('./hands.js')).hands(o);
