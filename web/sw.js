// Offline-Betrieb: Programm zuerst aus dem Netz (sonst Cache), Fahrplandaten zuerst aus dem Cache und im Hintergrund auffrischen
const C='umsteiger-13';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('umsteiger-')&&x!==C&&x!=='umsteiger-zonen').map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{ const u=new URL(e.request.url); if (e.request.method!=='GET'||/transport\.rest$|transitous\.org$/.test(u.hostname)) return;
  e.respondWith(caches.open(C).then(async c=>{ const net=fetch(e.request).then(r=>{ if(r.ok) c.put(e.request,r.clone()); return r; }), hit=await c.match(e.request); if (!hit) return net; net.catch(()=>{});
    return u.pathname.includes('/data/')||u.hostname.includes('fonts.')?hit:Promise.race([net.catch(()=>hit),new Promise(r=>setTimeout(()=>r(hit),3000))]); })); });
