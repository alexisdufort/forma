/* Forma: works offline. Opens from the phone at once, then refreshes in the background. */
const CACHE='forma-5';
const FILES=['./','index.html','look.css','data-food.js','data-plan.js','data-health.js','data-care.js','engine.js','care.js','art.js','care-photo.js','care-ui.js','ui.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('forma-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url); if(e.request.method!=='GET'||u.origin!==location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true});
    const net=fetch(e.request).then(r=>{ if(r.ok) c.put(e.request,r.clone()); return r; });
    if(hit){ e.waitUntil(net.catch(()=>{})); return hit; }
    return net.catch(()=>e.request.mode==='navigate'?c.match('./'):Response.error());
  }));
});
// a tap on a notification opens Forma at that routine. "Done" and "In 10 min" appear where the phone supports buttons
self.addEventListener('notificationclick',e=>{ const n=e.notification, care={...(n.data||{}),act:e.action||''}; n.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(c=>{ const w=c[0]; if(w){ w.postMessage({care}); return w.focus?w.focus():null; } return self.clients.openWindow('./?care='+encodeURIComponent(care.id||'am')); }));
});
