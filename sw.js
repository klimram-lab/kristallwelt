// Offline-Betrieb. Setzt ausserdem die Kopfzeilen fuer SharedArrayBuffer, die GitHub Pages nicht setzen kann.
const V='kristall-9d559a0f62',F=["./","core.js","fold.js","icon-192.png","icon-512.png","index.html","main.js","manifest.webmanifest","regler.js","render.js","shaders.js","sound.js","worklet.js"];
const iso=r=>{if(!r||r.type==='opaque')return r;const h=new Headers(r.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h})};
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))))});
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('kristall-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.open(V).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)).then(iso))});
