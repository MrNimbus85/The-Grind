/* Keeps the program files on the device so the app opens without a connection. Data never passes through here. */
const V='grind-6b7e9ef116',FILES=['./','vault.js','cloud.js','reader.js','pdf.min.js','pdf.worker.min.js','instrument.woff2','familjen.woff2','icon.png','icon-512.png','manifest.webmanifest'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('grind-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;const k=e.request.mode==='navigate'?'./':e.request;
  e.respondWith(caches.open(V).then(c=>c.match(k,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
