// The start guard: a blocked visitor counter (Cloudflare adds it to the page) must not reload the app; one missing file of ours must, once.
import {chromium} from '/opt/npm-tools/node_modules/playwright/index.mjs';import http from 'http';import fs from 'fs';import path from 'path';
const M={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webmanifest:'application/json',json:'application/json',png:'image/png'};
const b=await chromium.launch();let bad=0;
await Promise.all('opus'.split(' ').map(async(n,i)=>{const root=new URL('../docs',import.meta.url).pathname;let mode='',miss=0;
 const s=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(root,u);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  if(mode==='missing'&&u.endsWith('/js/util.js')&&miss++<1){r.writeHead(404);return r.end()}
  let body=fs.readFileSync(f);if(u==='/index.html')body=String(body).replace('</body>','<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/x" crossorigin="anonymous"></script></body>');
  setTimeout(()=>{r.writeHead(200,{'content-type':M[f.split('.').pop()]||'application/octet-stream','cache-control':'no-store'});r.end(body)},mode==='slow'&&u.endsWith('/js/app.js')?3500:0)}).listen(8700+i);
 for(mode of ['slow','missing']){const c=await b.newContext({viewport:{width:412,height:900},serviceWorkers:'block'}),p=await c.newPage();let k=0;await c.route(/^https?:\/\/(?!localhost)/,r=>r.abort());p.on('request',r=>{if(r.isNavigationRequest()&&r.frame()===p.mainFrame())k++});await p.goto(`http://localhost:${8700+i}/`).catch(()=>{});await p.waitForTimeout(13000);const up=await p.evaluate(()=>document.querySelector('main')?.innerText.length||document.body.innerText.length);const ok=mode==='slow'?k===1&&up>40:k===2&&up>40;if(!ok)bad++;console.log(ok?'ok ':'BAD',n,mode,'loads',k,'text',up);await c.close()}
 s.close()}));await b.close();console.log(bad?'BAD '+bad:'ALL GOOD');process.exit(bad?1:0)
