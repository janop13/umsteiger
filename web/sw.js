// Offline-Betrieb: App und Fahrplan aus dem Cache, im Hintergrund auffrischen
const C='umsteiger-1';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{ const u=new URL(e.request.url); if (e.request.method!=='GET'||u.hostname.endsWith('transport.rest')) return;
  e.respondWith(caches.open(C).then(async c=>{ const hit=await c.match(e.request), net=fetch(e.request).then(r=>{ if(r.ok) c.put(e.request,r.clone()); return r; }); if (hit){ net.catch(()=>{}); return hit; } return net; })); });
