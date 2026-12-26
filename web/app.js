'use strict';
{
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const I={ // Symbole (24er Raster)
  gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  swap:'<path d="M8 4v15M4.500 15.500 8 19l3.500-3.500M16 20V5M12.500 8.500 16 5l3.500 3.500"/>', back:'<path d="M15 5l-7 7 7 7"/>',
  scooter:'<circle cx="6" cy="18.500" r="2.200"/><circle cx="18" cy="18.500" r="2.200"/><path d="M8.200 18.500h7.400L13.500 5H10"/>',
  car:'<path d="M3 16v-3.500l2-1 2-4.500h9l3 4.500 2 1V16h-2M8.500 16h7M3 16h1.500"/><circle cx="6.500" cy="16.500" r="2"/><circle cx="17" cy="16.500" r="2"/>',
  moped:'<circle cx="5.500" cy="17.500" r="2.500"/><circle cx="18.500" cy="17.500" r="2.500"/><path d="M8 17.500h6c0-4 1-6 1-6l-1-6h-3M15 11l3.500 4M3 12h7l1.500 5"/>',
  share:'<circle cx="5.500" cy="16.500" r="3.500"/><circle cx="18.500" cy="16.500" r="3.500"/><path d="M5.500 16.500 9 9h6l3.500 7.500M9 9l3.500 7.500L15 9l-1-3h2.500M7.500 7.500h3"/><path d="M12 2.500v0"/>',
  own:'<circle cx="5.500" cy="16.500" r="3.500"/><circle cx="18.500" cy="16.500" r="3.500"/><path d="M5.500 16.500 9 9h6l3.500 7.500M9 9l3.500 7.500L15 9l-1-3h2.500M7.500 7.500h3"/>',
  run:'<circle cx="15" cy="4.500" r="1.800"/><path d="M6 10l4-3 4 2-3 5 4 2v5M11 14l-2 3H5M14 9l2 2.500h3"/>', walk:'<circle cx="12.500" cy="4.500" r="1.800"/><path d="M12 8l-3 3v3M12 8l1 6 3 7M12.800 12 16 13M12.500 14.500 9 21"/>',
  home:'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', pin:'<path d="M12 21s7-6.500 7-11.500a7 7 0 0 0-14 0C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>', geo:'<circle cx="12" cy="12" r="3.500"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>', clock:'<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', star:'<path d="M12 4l2.500 5 5.500.8-4 3.900.9 5.500L12 16.600l-4.900 2.600.9-5.500-4-3.900 5.500-.8z"/>' };
const ico=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const MODE={scooter:'E-Scooter',car:'Carsharing',moped:'E-Moped',share:'Leihrad',own:'Eigenes Rad'};
const GOAL={fast:'Schnell',balanced:'Ausgewogen',relaxed:'Entspannt',stroll:'Spaziergang',cheap:'Günstig'};
const COL={S1:'#DA6BA2',S2:'#007734',S25:'#007734',S26:'#007734',S3:'#0066AD',S41:'#AD5937',S42:'#CB6418',S45:'#C38737',S46:'#C38737',S47:'#C38737',S5:'#EB7405',S7:'#816DA6',S75:'#816DA6',S8:'#55A822',S85:'#55A822',S9:'#992746',U1:'#7DAD4C',U2:'#DA421E',U3:'#16683D',U4:'#F0D722',U5:'#7E5330',U6:'#8C6DAB',U7:'#528DBA',U8:'#224F86',U9:'#F3791D'}, KC={R:'#C8102E',S:'#55A822',U:'#115D91',T:'#BE1414',B:'#95276E',F:'#0080AB'};
const col=l=>COL[l.line]||KC[l.kind]||'#555', on=c=>{const n=parseInt(c.slice(1),16);return (.3*(n>>16)+.59*(n>>8&255)+.11*(n&255))>150?'#17150a':'#fff';}, ln=l=>{const c=col(l);return `<span class="ln" style="background:${c};color:${on(c)}">${esc(l.line)}</span>`;};
const INNER='Mitte,Moabit,Hansaviertel,Tiergarten,Wedding,Gesundbrunnen,Friedrichshain,Kreuzberg,Prenzlauer Berg,Weißensee,Pankow,Charlottenburg,Wilmersdorf,Schmargendorf,Halensee,Westend,Steglitz,Schöneberg,Friedenau,Tempelhof,Neukölln,Alt-Treptow,Lichtenberg,Fennpfuhl,Rummelsburg'.split(',');
/* ---------- Zustand ---------- */
const DEF={goal:'balanced',modes:['scooter','car','moped'],walk:1,run:1,buffer:60,sprint:true,sprintMin:8,minPerEuro:1.5,ticket:0,maxWalk:25,maxScooter:20,maxCar:30,zone:{car:INNER,moped:INNER},ov:{},
  prov:[{name:'Lime',mode:'scooter',on:true,base:0,min:.2,km:0},{name:'Bolt Drive',mode:'car',on:true,base:0,min:.17,km:.25,block:[22,6]},{name:'Miles',mode:'car',on:true,base:1,min:0,km:.98},{name:'Emmy',mode:'moped',on:true,base:1,min:.36,km:0},{name:'Nextbike',mode:'share',on:true,base:0,min:.07,km:0}]};
const store={get(k,d){try{return JSON.parse(localStorage.getItem('ums.'+k))??d;}catch{return d;}},set(k,v){try{localStorage.setItem('ums.'+k,JSON.stringify(v));}catch{}}};
const cfg={...DEF,...store.get('cfg',{})}, save=()=>store.set('cfg',cfg);
const S={from:store.get('from',null),to:store.get('to',null),mode:'now',time:null,res:null,j:null,offset:0,meta:null,live:'?',info:new Map()};
const EMBED=(()=>{try{return self.origin==='null'||/claude/.test(location.hostname)||window.top!==window;}catch{return true;}})();
const now=()=>new Date(self.__now?self.__now():Date.now());
const pad=n=>String(n).padStart(2,'0'), iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const hm=s=>{const t=Math.round(s/60)+2880;return pad((t/60|0)%24)+':'+pad(t%60);}, min=s=>Math.max(0,Math.round(s/60)), ms=s=>`${Math.max(0,s)/60|0}:${pad(Math.round(Math.max(0,s))%60)}`, eur=c=>c<.005?'0 €':c.toFixed(2).replace('.',',')+' €';
const secOf=(date,d=now())=>(d-new Date(date+'T00:00'))/1000;
/* ---------- Worker ---------- */
const W=new Worker('engine.js'); let mid=0; const wait=new Map();
W.onmessage=e=>{const w=wait.get(e.data.id);wait.delete(e.data.id);e.data.err?w[1](new Error(e.data.err)):w[0](e.data.r);};
const call=(fn,...args)=>new Promise((r,x)=>{wait.set(++mid,[r,x]);W.postMessage({id:mid,fn,args});});
const SIZE={net:.7,graph:3.4,addr:2.7};
async function boot(){
  const got={}, tot=Object.values(SIZE).reduce((a,b)=>a+b)*1e6;
  const bar=()=>{const g=Object.values(got).reduce((a,b)=>a+b,0);$('list').innerHTML=`<div class="load">Fahrplan, Straßen und Adressen laden: ${(g/1e6).toFixed(1).replace('.',',')} MB<i style="--w:${Math.min(100,g/tot*100)}%"></i></div>`;};
  const file=async n=>{const r=await fetch(`data/${n}.bin`); if(!r.ok) throw Error(n+' '+r.status); const rd=r.body.getReader(), parts=[]; for(;;){const {done,value}=await rd.read(); if(done)break; parts.push(value); got[n]=(got[n]||0)+value.length; bar();} const b=new Blob(parts), h=new Uint8Array(await b.slice(0,2).arrayBuffer()); return h[0]===31&&h[1]===139?new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():b.arrayBuffer();};
  try { const b=await Promise.all(['net','graph','addr'].map(file)); S.meta=await call('load',...b); }
  catch(e){ $('list').innerHTML=`<p class="load">Die Fahrplandaten konnten nicht geladen werden. Prüfe die Verbindung und lade die Seite neu.<br><small>${esc(e.message)}</small></p>`; return; }
  if (!S.from&&!S.to){ S.from=(await call('suggest','S Köpenick'))[0]; S.to=(await call('suggest','U Bayerischer Platz'))[0]; S.demo=true; }
  head(); search(); call('mapData').then(m=>{MAP.d=m;MAP.draw();});
}
const opt=(goal=cfg.goal)=>({goal,modes:cfg.modes,walkScale:cfg.walk,runScale:cfg.run,buffer:cfg.buffer,sprint:cfg.sprint,sprintMin:cfg.sprintMin,minPerEuro:cfg.minPerEuro,ticket:cfg.ticket,max:{walk:cfg.maxWalk*60,scooter:cfg.maxScooter*60,share:cfg.maxScooter*60,own:1800,moped:cfg.maxCar*60,car:cfg.maxCar*60},zone:cfg.zone,overrides:cfg.ov,providers:cfg.prov});
/* ---------- Kopf ---------- */
function head(){
  for (const [k,f] of [['from','fFrom'],['to','fTo']]) { const b=$(f).querySelector('b'); b.textContent=S[k]?S[k].name:k==='from'?'Start wählen':'Ziel wählen'; b.className=S[k]?'':'e'; }
  $('modes').innerHTML=Object.keys(MODE).map(m=>`<button data-m="${m}" aria-pressed="${cfg.modes.includes(m)}" aria-label="${MODE[m]}" title="${MODE[m]}">${ico(m)}</button>`).join('');
  $('goals').innerHTML=Object.entries(GOAL).map(([k,v])=>`<button data-g="${k}" aria-pressed="${cfg.goal===k}">${v}</button>`).join('');
  const d=S.time; $('when').textContent=S.mode==='now'?'Jetzt':(S.mode==='arr'?'An ':'Ab ')+(iso(d)===iso(now())?'':`${d.getDate()}.${d.getMonth()+1}. `)+pad(d.getHours())+':'+pad(d.getMinutes());
  document.querySelectorAll('#arrdep button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===S.mode));
}
$('btnSet').innerHTML=ico('gear');$('swap').innerHTML=ico('swap');document.querySelectorAll('.back').forEach(b=>b.innerHTML=ico('back'));
$('swap').onclick=()=>{[S.from,S.to]=[S.to,S.from];keep();head();search();};
$('modes').onclick=e=>{const b=e.target.closest('button');if(!b)return;const m=b.dataset.m;cfg.modes=cfg.modes.includes(m)?cfg.modes.filter(x=>x!==m):[...cfg.modes,m];save();head();search();};
$('goals').onclick=e=>{const b=e.target.closest('button');if(!b)return;cfg.goal=b.dataset.g;save();head();search();};
$('when').onclick=()=>{$('timebox').hidden=!$('timebox').hidden; if(!$('dt').value) $('dt').value=iso(now())+'T'+pad(now().getHours())+':'+pad(now().getMinutes());};
$('arrdep').onclick=e=>{const v=e.target.dataset.v;if(!v)return;S.mode=v;S.time=v==='now'?null:new Date($('dt').value);if(v==='now')$('timebox').hidden=true;head();search();};
$('dt').onchange=()=>{const d=new Date($('dt').value);if(isNaN(d))return;S.time=d;if(S.mode==='now')S.mode='dep';head();search();};
const keep=()=>{S.demo=false;store.set('from',S.from&&S.from.type!=='geo'?S.from:null);store.set('to',S.to);};
/* ---------- Ansichten ---------- */
const views=['pick','detail','guide','settings'];
function show(v){ views.forEach(x=>$(x).hidden=x!==v); if(location.hash.slice(1)!==(v||'')) location.hash=v||''; $('home').inert=!!v; if(v) $(v).scrollTop=0; if(v!=='guide') stopGuide(); }
addEventListener('hashchange',()=>{const v=location.hash.slice(1); if(v==='') show(null); else if(views.includes(v)&&$(v).hidden){ if((v==='detail'||v==='guide')&&!S.j) show(null); else show(v); }});
document.querySelectorAll('.back').forEach(b=>b.onclick=()=>show(b.closest('#guide')&&S.j?'detail':null));
$('btnSet').onclick=()=>{settings();show('settings');};
/* ---------- Ortswahl ---------- */
let pickFor='from', favs=store.get('favs',[]), rec=store.get('rec',[]), sugs=[], seq=0;
const same=(a,b)=>a&&b&&a.name===b.name&&Math.abs(a.x-b.x)<3;
for (const [k,f] of [['from','fFrom'],['to','fTo']]) $(f).onclick=()=>{pickFor=k;$('q').value='';$('q').placeholder=k==='from'?'Von: Adresse oder Haltestelle':'Nach: Adresse oder Haltestelle';drawSug();show('pick');$('q').focus();};
const sRow=(p,i,ic)=>`<div class="s"><button class="ico" data-fav="${i}" aria-label="${ic==='home'||ic==='star'?'Favorit entfernen':'Als Favorit merken'}">${ico(ic)}</button><div data-i="${i}" role="button" tabindex="0"><b>${esc(p.label||p.name)}</b><small>${esc(p.label?p.name:p.sub)}</small></div></div>`;
function drawSug(r){
  if (r){ sugs=r; $('sug').innerHTML=r.length?r.map((p,i)=>sRow(p,i,favs.some(f=>same(f,p))?'star':p.type==='stop'?'clock':'pin').replace(ico('clock'),p.kinds?`<b style="font-size:15px">${p.kinds.includes('S')?'S':''}${p.kinds.includes('U')?'U':''}${/[SU]/.test(p.kinds)?'':'H'}</b>`:ico('pin'))).join('')+'<p class="sub" style="padding:14px 0">Symbol links antippen, um einen Ort zu merken. Der erste gemerkte Ort ist „Zuhause“.</p>':'<p class="load">Nichts gefunden. Straße mit Hausnummer oder Haltestelle eingeben.</p>'; return; }
  sugs=[...favs,...rec.filter(x=>!favs.some(f=>same(f,x)))]; const geo=!EMBED&&navigator.geolocation?`<button class="s" id="geo">${ico('geo')}<div><b>Mein Standort</b></div></button>`:'';
  $('sug').innerHTML=geo+(sugs.length?sugs.map((p,i)=>sRow(p,i,i<favs.length?(p.label?'home':'star'):'clock')).join(''):'<p class="load">Suche deine Adresse und merke sie dir als Zuhause.</p>');
  if ($('geo')) $('geo').onclick=()=>navigator.geolocation.getCurrentPosition(async p=>{const g=await call('locate',p.coords.latitude,p.coords.longitude); g?choose(g):$('geo').innerHTML='<div>Du bist außerhalb des Kartengebiets.</div>';},()=>$('geo').innerHTML='<div>Standort ist nicht freigegeben.</div>',{enableHighAccuracy:true,timeout:9000});
}
let qt; $('q').oninput=()=>{clearTimeout(qt);const q=$('q').value.trim();if(q.length<2)return drawSug();qt=setTimeout(async()=>{const n=++seq,r=await call('suggest',q);if(n===seq)drawSug(r);},120);};
$('q').onkeydown=e=>{if(e.key==='Enter'&&sugs[0]&&$('q').value.trim().length>1)choose(sugs[0]);};
$('sug').onclick=e=>{const f=e.target.closest('[data-fav]');if(f){const p=sugs[f.dataset.fav],i=favs.findIndex(x=>same(x,p));if(i>=0)favs.splice(i,1);else favs.push({...p,label:favs.some(x=>x.label)?undefined:'Zuhause'});store.set('favs',favs);$('q').value.trim().length>1?drawSug(sugs):drawSug();return;} const d=e.target.closest('[data-i]');if(d)choose(sugs[d.dataset.i]);};
$('sug').onkeydown=e=>{if(e.key==='Enter'&&e.target.dataset.i)choose(sugs[e.target.dataset.i]);};
function choose(p){ if(p.part&&p.type==='addr'&&$('q').value){$('q').value=p.name+' ';$('q').focus();p={...p,part:false};if(sugs.length===1||S.partOnce===p.name){}else{S.partOnce=p.name;return;}} S[pickFor]=p; if(p.type!=='geo'){rec=[p,...rec.filter(x=>!same(x,p))].slice(0,8);store.set('rec',rec);} keep();head();show(null);search(); }
/* ---------- Suche + Echtzeit ---------- */
let run=0;
async function search(shift=0){
  if (!S.meta||!S.from||!S.to) return; const n=++run; S.offset=shift;
  $('list').innerHTML='<div class="load">Suche Verbindungen …<i style="--w:60%"></i></div>';
  const d=S.mode==='now'?now():S.time, date=iso(d), t=Math.round(secOf(date,d))+shift; const req={from:{...S.from},to:{...S.to},date,time:t,opt:opt(),arriveBy:S.mode==='arr'};
  if (same(S.from,S.to)) return $('list').innerHTML='<p class="load">Start und Ziel sind gleich.</p>';
  try { let r=await call('search',req); if(n!==run)return; S.req=req;S.res=r;draw();
    const el=t-secOf(date); if (r.approx) S.live='plan'; else if (Math.abs(el)<3*3600){ for (let i=0;i<2;i++){ const ok=await liveFor(date,r.list.flatMap(j=>j.legs)); if(n!==run)return; if(!ok)break; r=await call('search',req); if(n!==run)return; S.res=r;draw(); } } else S.live='later';
    draw();
  } catch(e){ if(n===run) $('list').innerHTML=`<p class="load">Bei der Berechnung ging etwas schief.<br><small>${esc(e.message.slice(0,300))}</small></p>`; }
}
/* Live-Quellen: VBB-Dienst; antwortet er nicht in 3,5 s, zusätzlich der BVG-Dienst; zuletzt Transitous (nur Einträge mit echten Live-Daten) */
const HOST=['https://v6.vbb.transport.rest','https://v6.bvg.transport.rest'], seen=new Map(), sick=[0,0];
async function getJSON(url,ms){ const c=new AbortController(),h=setTimeout(()=>c.abort(),ms); try{ const r=await fetch(url,{signal:c.signal}); if(!r.ok) throw Error(r.status); return await r.json(); } finally{ clearTimeout(h); } }
const clean=a=>(a||[]).filter(x=>x.type==='warning'||x.type==='status').map(x=>String(x.summary||x.text||'').replace(/<[^>]*>/g,'')).filter(Boolean).map(x=>x.length>160?x.slice(0,157)+'…':x).slice(0,3);
async function fromRest(h,id,from,to,midn,sec){
  try { const j=await getJSON(`${HOST[h]}/stops/${id}/departures?when=${encodeURIComponent(new Date(midn+from*1000).toISOString())}&duration=${Math.ceil((to-from)/60)}&results=200&remarks=true&language=de`,12000), D=j.departures||j; if(!Array.isArray(D)||!D.length) throw Error('leer'); sick[h]=0;
    return {id,from,to,src:h?'BVG':'VBB',deps:D.map(d=>({line:d.line&&d.line.name,dir:d.direction,plan:sec(d.plannedWhen),when:sec(d.when),cancelled:!!d.cancelled,plat:h?(String(d.plannedPlatform||'').match(/^(?:Pos\. )?(\w+)/)||[])[1]:d.plannedPlatform,dh:d.stop&&(d.stop.stationDHID||d.stop.ids&&d.stop.ids.ifopt),rem:clean(d.remarks)}))};
  } catch(e){ sick[h]=Date.now(); throw e; } }
async function fromTransitous(id,dhs,from,to,midn,sec){
  const j=await getJSON(`https://api.transitous.org/api/v1/stoptimes?stopId=${encodeURIComponent('de-VBB_'+(dhs||'de:11000:'+id))}&n=100&time=${encodeURIComponent(new Date(midn+from*1000).toISOString())}`,12000);
  const deps=(j.stopTimes||[]).filter(x=>x.realTime).map(x=>{const p=x.place,c=!!(x.cancelled||x.tripCancelled||p.cancelled);return {line:x.displayName||x.routeShortName,dir:x.headsign,plan:sec(p.scheduledDeparture),when:c?null:sec(p.departure),cancelled:c,plat:p.scheduledTrack,dh:String(p.stopId).replace(/^de-VBB_/,''),rem:[]};}).filter(d=>d.plan!==null&&d.plan<=to);
  if(!deps.length) throw Error('leer'); return {id,from,to,src:'Transitous',partial:true,deps}; }
function station(id,dhs,from,to,midn,sec){ // erste brauchbare Antwort gewinnt, Transitous nur wenn beide Dienste ausfallen
  return new Promise(done=>{ let open=0,started=false,over=false; const win=r=>{if(!over){over=true;clearTimeout(tm);done(r);}}, lost=()=>{ if(--open===0&&!over){ if(!started) second(); else fromTransitous(id,dhs,from,to,midn,sec).then(win,()=>win(null)); } };
    const go=h=>{open++;fromRest(h,id,from,to,midn,sec).then(win,lost);}, first=sick[0]>sick[1]?1:0, second=()=>{if(!started&&!over){started=true;go(1-first);}};
    const tm=setTimeout(second,Date.now()-sick[first]<90000&&sick[first]?0:3500); go(first); }); }
async function liveFor(date,legs,fresh){ // Live-Abfahrten der beteiligten Halte holen und dem Fahrplan zuordnen
  if ((S.live==='off'||S.stale)&&Date.now()-S.offAt<20000) return false; const t=secOf(date), need=new Map();
  for (const l of legs) if (l.t==='pt'&&l.sid&&/^900\d+$/.test(l.sid)&&l.dep>t-900&&l.dep<t+3*3600){ const w=need.get(l.sid)||[INF,0,l.dhs]; need.set(l.sid,[Math.min(w[0],l.dep),Math.max(w[1],l.dep),w[2]||l.dhs]); }
  const todo=[...need].filter(([id])=>fresh||!(Date.now()-(seen.get(date+id)||0)<30000)).slice(0,12); if (!todo.length) return false;
  const midn=new Date(date+'T00:00').getTime(), sec=x=>x?(new Date(x).getTime()-midn)/1000:null;
  const res=await Promise.all(todo.map(([id,[a,b,dhs]])=>station(id,dhs,a-480,Math.min(b+1200,a+5400),midn,sec))), ok=res.filter(Boolean);
  if (!ok.length){ if (S.live==='on'&&S.liveDate===date&&now()-S.liveAt<45000) return false; S.offAt=Date.now(); if (S.live==='on'&&S.liveDate===date&&now()-S.liveAt<600000) S.stale=true; else { S.live='off';S.stale=false;S.info=new Map();await call('resetLive'); } return false; }
  for (const r of ok) seen.set(date+r.id,Date.now());
  const r=await call('applyLive',date,ok); S.info=new Map(r.info); S.live='on'; S.liveDate=date; S.stale=false; S.partial=ok.every(x=>x.partial); S.gaps=res.length-ok.length+ok.filter(x=>x.partial).length; S.src=[...new Set(ok.map(x=>x.src))]; S.liveAt=now(); return true;
}
const INF=1e9;
function status(l){ const i=S.info.get(l.uid); if (S.live!=='on') return null; if (!i) return {c:'sub',t:'keine Live-Daten, Sollzeit'}; const rem=i.rem||[];
  if (i.s==='cancel') return {c:'warn',t:'Fällt aus',rem}; if (i.s==='missing') return {c:'warn',t:'Fehlt in der Live-Anzeige, fällt eventuell aus',rem,odd:1}; if (i.s==='nodata') return i.odd?{c:'warn',t:'Keine Live-Daten, obwohl andere Bahnen hier welche haben. Ausfall möglich',rem,odd:1}:{c:'sub',t:'keine Live-Daten',rem};
  const m=Math.round(i.delay/60); return m>0?{c:'warn',t:`+${m} min`,rem}:m<0?{c:'good',t:`${-m} min früher`,rem}:{c:'good',t:'pünktlich',rem}; }
/* ---------- Ergebnisliste ---------- */
function strip(j){ let h=''; j.legs.forEach((l,i)=>{ const f=Math.max(1,(l.arr-l.dep)/60); if (l.t==='walk') h+=f<1.2&&i?'':`<i class="walk" style="flex:${f}"></i>`; else if (l.t==='ride') h+=`<i class="ride" style="flex:${f}">${ico(l.mode)}</i>`; else if (l.t==='pt'){const c=col(l);h+=`<i style="flex:${f};min-width:${l.line.length*9+8}px;background:${c};color:${on(c)}">${esc(l.line)}</i>`;} else if (!l.stay) h+=l.lv>1?`<i class="run" style="flex:${f}">${ico('run')}</i>`:`<i class="wait" style="flex:${f}"></i>`; }); return h; }
const riskText=l=>l.lv===1?`Zügig umsteigen: ${esc(l.at)}, ${ms(l.slack)} Zeit, ${ms(l.walk)} Fußweg`:l.lv===2?`Rennen: ${esc(l.at)}, ${ms(l.slack)} Zeit, im Sprint ${ms(l.run)}`:`Nur mit Glück: ${esc(l.at)}, ${ms(l.slack)} Zeit, im Sprint ${ms(l.run)}`;
const missText=(l,j)=>l.miss?`Verpasst? Dann mit ${esc(l.miss.line)} um ${hm(l.miss.dep)}, Ankunft ${hm(l.miss.arr)} (${l.miss.arr>j.arr+30?'+'+min(l.miss.arr-j.arr)+' min':'gleich schnell'}).`:'';
function rideNames(j){ return [...new Set(j.legs.filter(l=>l.t==='ride').map(l=>l.prov))].join(' + '); }
function draw(){
  const r=S.res; let n=''; if (r.approx) n=`<b>Achtung, Fahrplan nicht aktuell.</b> Der geladene Fahrplan gilt bis ${r.to.split('-').reverse().join('.')}. Gerechnet wird mit dem letzten vergleichbaren Wochentag. Feiertage zählen als Sonntag.`;
  else if (S.live==='on') { const u=pad(S.liveAt.getHours())+':'+pad(S.liveAt.getMinutes()); n=S.stale?`<b>Live-Daten von ${u} Uhr.</b> Neue kommen gerade nicht an, die App versucht es weiter.`:S.partial?`<b>Nur teilweise Live-Daten</b> (${u} Uhr, ${esc(S.src.join(', '))}). Linien ohne Angabe laufen nach Sollfahrplan.`:`Live-Daten von ${u} Uhr sind eingerechnet (${esc(S.src.join(' + '))}).${S.gaps?` Für ${S.gaps} ${S.gaps===1?'Halt':'Halte'} fehlen sie ganz oder teilweise.`:''}`; } else if (S.live==='off') n=`<b>Keine Live-Daten.</b> ${EMBED?'In dieser Vorschau sind Live-Abfragen gesperrt.':'Alle drei Live-Quellen antworten gerade nicht.'} Es gilt der Sollfahrplan.`;
  const c=[...S.info.values()].filter(i=>i.s==='cancel').map(i=>`${i.line} ${hm(i.plan)}`); if (S.live==='on'&&c.length) n+=` <span class="bad">Fällt aus: ${esc([...new Set(c)].slice(0,6).join(', '))}</span>`;
  if (S.demo) n=`<b>Beispielroute.</b> Tippe auf Von und Nach, um deine Strecke zu suchen. `+n; $('note').innerHTML=n;
  if (!r.list.length) { $('list').innerHTML='<p class="load">Keine Verbindung gefunden. Erhöhe in den Einstellungen den maximalen Fußweg oder schalte den E-Scooter ein.</p>'; return; }
  $('list').innerHTML=r.list.map((j,i)=>{ const risk=j.legs.filter(l=>l.t==='change'&&l.lv>0), odd=j.legs.filter(l=>l.t==='pt').map(l=>[l,status(l)]).filter(x=>x[1]&&(x[1].odd||x[1].c==='warn')), rel=S.mode==='arr'?'später los als':'schneller als';
    return `<button class="j" data-j="${i}"><div class="tags">${(j.tags||[]).join(' · ')}</div><div class="t"><b>${hm(j.dep)} – ${hm(j.arr)}</b><span>${min(j.arr-j.dep)} min</span></div><div class="strip">${strip(j)}</div><div class="meta"><b>${eur(j.cost)}</b>${rideNames(j)?`<span>${esc(rideNames(j))}</span>`:''}<span>${j.changes>0?j.changes+'× umsteigen':'ohne Umstieg'}</span><span>${Math.round(j.walk)} min zu Fuß</span>${j.save>0&&j.rides+j.risk?`<span class="good">${j.save} min ${rel} die Standardroute</span>`:''}</div>${risk.map(l=>`<div class="warn">${riskText(l)}. <span class="sub">${missText(l,j)}</span></div>`).join('')}${odd.map(([l,s])=>`<div class="warn">${esc(l.line)} ab ${esc(l.from)}: ${esc(s.t)}</div>`).join('')}${j.later&&j.later.length?`<div class="sub">Auch ab ${[...new Set(j.later.map(hm))].join(', ')}</div>`:''}</button>`; }).join('')+`<div class="more"><button id="earlier">Früher</button><button id="later">Später</button><button id="again">Aktualisieren</button></div>`;
  $('earlier').onclick=()=>search(S.offset-900);$('later').onclick=()=>search(S.offset+900);$('again').onclick=()=>{seen.clear();search(S.offset);};
}
$('list').onclick=e=>{const b=e.target.closest('[data-j]');if(b){S.j=S.res.list[b.dataset.j];detail();show('detail');MAP.fit(S.j);}};
/* ---------- Detail ---------- */
const L2=(x,y)=>`${(52.33+y/65535*.36).toFixed(5)},${(13.05+x/65535*.75).toFixed(5)}`;
const gm=(p,m)=>p&&p.length>3?`<a href="https://www.google.com/maps/dir/?api=1&origin=${L2(p[0],p[1])}&destination=${L2(p[p.length-2],p[p.length-1])}&travelmode=${m}" target="_blank" rel="noopener">Weg in Google Maps</a>`:'';
const dist=m=>m<950?Math.round(m/10)*10+' m':(m/1000).toFixed(1).replace('.',',')+' km';
function legHTML(l,j,i){
  if (l.t==='walk') return l.arr-l.dep<45?'':`<div class="leg walk"><time>${hm(l.dep)}</time><u></u><div><h3>${min(l.arr-l.dep)} min laufen</h3><span class="sub">${l.to?'bis '+esc(l.to)+', ':''}${dist(l.m)}</span></div></div>`;
  if (l.t==='ride') return `<div class="leg ride"><time>${hm(l.dep)}</time><u></u><div><h3>${esc(l.prov)}: ${l.to?'bis '+esc(l.to):'bis zum Ziel'}</h3><p>${MODE[l.mode]}, ${dist(l.m)}, etwa ${min(l.ride)} min Fahrt, ${eur(l.cost)}</p><p class="sub">${min(l.arr-l.dep-l.ride)} min für Finden, Entsperren und Abstellen sind drin.${l.shut&&l.shut.length?` ${esc(l.shut.join(', '))} ist um diese Zeit gesperrt.`:''}${l.mode==='own'?'':' Verfügbarkeit bitte vorher in der App prüfen.'}</p>${gm(l.pts,l.mode==='car'||l.mode==='moped'?'driving':'bicycling')}</div></div>`;
  if (l.t==='change'){ if (l.stay) return `<div class="leg"><time></time><u></u><div class="sub">Sitzen bleiben, die Bahn fährt weiter</div></div>`; const M=Math.max(l.slack,l.walk,l.run,1), b=(v,t,c)=>`<span style="width:${Math.max(6,v/M*100)}%;background:${c};overflow:visible">${t} ${ms(v)}</span>`;
    return `<div class="leg ${l.lv>1?'risk':''}"><time></time><u></u><div><b class="${l.lv?'warn':''}">${['Umsteigen','Zügig umsteigen','Rennen','Nur mit Glück'][l.lv]}${l.same?'':' zu '+esc(l.to)}</b> <span class="sub">${l.pa&&l.pb?`Gleis ${esc(l.pa)} → ${esc(l.pb)}`:''}</span>${l.walk<20&&!l.lv?`<p class="sub">Gleicher Bahnsteig, ${ms(l.slack)} min Zeit</p>`:`<div class="race">${b(l.slack,'Zeit','color-mix(in srgb,var(--y) 60%,var(--bg))')}${b(l.walk,'Gehen','var(--p)')}${b(l.run,'Rennen','color-mix(in srgb,var(--red) 25%,var(--bg))')}</div>`}${l.lv?`<p>${missText(l,j)}</p>`:''}${l.walk>=20?`<details><summary>Meine Sprintzeit hier anpassen</summary><div class="step"><button data-ov="${esc(l.key)}" data-d="-10" data-r="${l.run}" aria-label="10 Sekunden weniger">−</button><b>${ms(l.run)}</b><button data-ov="${esc(l.key)}" data-d="10" data-r="${l.run}" aria-label="10 Sekunden mehr">+</button><span class="sub">gilt ab der nächsten Suche</span></div></details>`:''}</div></div>`; }
  const c=col(l), s=status(l); return `<div class="leg pt" style="--c:${c}"><time>${hm(l.dep)}</time><u></u><div><h3>${esc(l.from)}${l.plat?` <span class="sub">Gleis ${esc(l.plat)}</span>`:''}</h3><p>${ln(l)}${esc(l.head)}</p>${s?`<p class="${s.c}">${esc(s.t)}</p>${(s.rem||[]).map(x=>`<p class="sub">${esc(x)}</p>`).join('')}`:''}<details><summary>${l.n} ${l.n===1?'Halt':'Halte'}, ${min(l.arr-l.dep)} min</summary><ul class="stops">${l.stops.slice(1,-1).map(x=>`<li><time>${hm(x[1])}</time>${esc(x[0])}</li>`).join('')}</ul></details><h3>${hm(l.arr)} ${esc(l.to)}</h3></div></div>`;
}
function detail(){ const j=S.j; $('dTitle').textContent=`${hm(j.dep)} – ${hm(j.arr)}, ${min(j.arr-j.dep)} min`; $('legs').innerHTML=j.legs.map((l,i)=>legHTML(l,j,i)).join('')+`<div class="end"><time>${hm(j.arr)}</time><u></u><div>${esc((S.req&&S.req.to||S.to).name)}<p class="sub" style="font-weight:400">${eur(j.cost)}${cfg.ticket?' inkl. Ticket':', Abo-Ticket nicht mitgezählt'}. Sharing-Preise sind Schätzungen nach deinen Einstellungen.</p></div></div>`; }
$('legs').onclick=e=>{const b=e.target.closest('[data-ov]');if(!b)return;const k=b.dataset.ov,v=Math.max(10,Math.round((cfg.ov[k]?cfg.ov[k]/cfg.run:+b.dataset.r)/10)*10+ +b.dataset.d);cfg.ov={...cfg.ov,[k]:Math.round(v*cfg.run)};save();b.parentNode.querySelector('b').textContent=ms(v);};
$('go').onclick=()=>{startGuide();};
/* ---------- Karte ---------- */
const MAP={d:null,x:32768,y:32768,z:.01,j:null,me:null,
  fit(j){ this.j=j; const c=$('map'), P=j.legs.flatMap(l=>l.pts||[]); let a=INF,b=INF,e=0,f=0; for(let i=0;i<P.length;i+=2){a=Math.min(a,P[i]);e=Math.max(e,P[i]);b=Math.min(b,P[i+1]);f=Math.max(f,P[i+1]);} if(a===INF)return; this.x=(a+e)/2;this.y=(b+f)/2; this.z=Math.min(c.clientWidth/((e-a)*1.18+60),c.clientHeight/((f-b)*this.k*1.3+60)); this.draw(); }, k:.7859,
  draw(){ const c=$('map'); if($('detail').hidden||!c.clientWidth||!this.j)return; const D=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight; if(c.width!==w*D||c.height!==h*D){c.width=w*D;c.height=h*D;} const g=c.getContext('2d'),dark=matchMedia('(prefers-color-scheme:dark)').matches&&document.documentElement.dataset.theme!=='light'||document.documentElement.dataset.theme==='dark'; g.setTransform(D,0,0,D,0,0); g.fillStyle=dark?'#1d1c15':'#efece0';g.fillRect(0,0,w,h);
    const z=this.z,X=x=>(x-this.x)*z+w/2,Y=y=>h/2-(y-this.y)*z*this.k, x0=this.x-w/2/z,x1=this.x+w/2/z,y0=this.y-h/2/z/this.k,y1=this.y+h/2/z/this.k, d=this.d;
    if(d){ const poly=(n,px,py,col)=>{g.fillStyle=col;let o=0;g.beginPath();for(let i=0;i<n.length;i++){const m=n[i];let v=false;for(let k=o;k<o+m;k+=Math.max(1,m>>4))if(px[k]>x0-2500&&px[k]<x1+2500&&py[k]>y0-2500&&py[k]<y1+2500){v=true;break;} if(v){g.moveTo(X(px[o]),Y(py[o]));for(let k=o+1;k<o+m;k++)g.lineTo(X(px[k]),Y(py[k]));} o+=m;}g.fill();};
      poly(d.gn,d.gx,d.gy,dark?'#25291a':'#dfe5c4');poly(d.wn,d.wx,d.wy,dark?'#1f3440':'#a9cfe0');
      const seg=(s,col,lw)=>{g.strokeStyle=col;g.lineWidth=lw;g.beginPath();for(let i=0;i<s.length;i+=4){const a=s[i],b=s[i+1];if(a<x0-300||a>x1+300||b<y0-300||b>y1+300)continue;g.moveTo(X(a),Y(b));g.lineTo(X(s[i+2]),Y(s[i+3]));}g.stroke();};
      if(z>.05)seg(d.small,dark?'#34322a':'#fff',Math.min(5,z*22)); if(z>.008)seg(d.seg,dark?'#45422f':'#fff',Math.max(1,Math.min(9,z*36))); }
    g.lineCap=g.lineJoin='round'; for(const l of this.j.legs){ const p=l.pts;if(!p||p.length<4)continue; const path=()=>{g.beginPath();g.moveTo(X(p[0]),Y(p[1]));for(let i=2;i<p.length;i+=2)g.lineTo(X(p[i]),Y(p[i+1]));g.stroke();}; if(l.t==='walk'){g.setLineDash([1,7]);g.strokeStyle=dark?'#fff':'#17150a';g.lineWidth=4;path();g.setLineDash([]);} else {g.strokeStyle=dark?'#000':'#fff';g.lineWidth=9;path();g.strokeStyle=l.t==='pt'?col(l):dark?'#f7d417':'#17150a';g.lineWidth=l.t==='pt'?6:4;path();} }
    g.font='700 13px Overpass,sans-serif';g.textBaseline='middle'; const used=[]; const lab=(x,y,t)=>{const px=X(x),py=Y(y);g.fillStyle='#fff';g.strokeStyle='#17150a';g.lineWidth=3;g.beginPath();g.arc(px,py,5,0,7);g.fill();g.stroke();const W=g.measureText(t).width;let lx=px+10;if(lx+W>w-6)lx=px-10-W;if(used.some(u=>Math.abs(u[1]-py)<17&&lx<u[0]+u[2]&&u[0]<lx+W))return;used.push([lx,py,W]);g.lineWidth=4;g.strokeStyle=dark?'#1d1c15':'#fff';g.strokeText(t,lx,py);g.fillStyle=dark?'#fff':'#17150a';g.fillText(t,lx,py);};
    for(const l of this.j.legs)if(l.t==='pt'){lab(l.pts[0],l.pts[1],l.from);lab(l.pts[l.pts.length-2],l.pts[l.pts.length-1],l.to);} } };
{ const c=$('map'),P=new Map(); c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.offsetX,e.offsetY]);}; c.onpointerup=c.onpointercancel=e=>P.delete(e.pointerId);
  c.onpointermove=e=>{const o=P.get(e.pointerId);if(!o)return;const q=[...P].find(([k])=>k!==e.pointerId);if(q){const a=Math.hypot(o[0]-q[1][0],o[1]-q[1][1]),b=Math.hypot(e.offsetX-q[1][0],e.offsetY-q[1][1]);MAP.z=Math.max(.004,Math.min(.6,MAP.z*b/Math.max(1,a)));}else{MAP.x-=(e.offsetX-o[0])/MAP.z;MAP.y+=(e.offsetY-o[1])/MAP.z/MAP.k;}P.set(e.pointerId,[e.offsetX,e.offsetY]);requestAnimationFrame(()=>MAP.draw());};
  c.addEventListener('wheel',e=>{e.preventDefault();MAP.z=Math.max(.004,Math.min(.6,MAP.z*Math.exp(-e.deltaY*.002)));MAP.draw();},{passive:false}); const ro=new ResizeObserver(()=>MAP.draw());ro.observe(c); }
/* ---------- Begleitung ---------- */
const G={on:false,leg:null,shift:0,timer:0,gps:null,x:null,busy:false}; let lock=null,watch=null;
async function startGuide(){ G.on=true;G.leg=null;G.shift=0;G.x=null;G.date=S.req.date;show('guide');G.on=true;tick(true);clearInterval(G.timer);let n=0;G.timer=setInterval(()=>tick(++n%5===0),5000);
  try{lock=await navigator.wakeLock.request('screen');}catch{} if(!EMBED&&navigator.geolocation&&watch===null)watch=navigator.geolocation.watchPosition(async p=>{G.gps=await call('locate',p.coords.latitude,p.coords.longitude);if(G.gps)G.gps.acc=p.coords.accuracy;},()=>{G.gps=null;},{enableHighAccuracy:true,maximumAge:10000}); }
function stopGuide(){ if(!G.on)return;G.on=false;clearInterval(G.timer);if(lock){lock.release().catch(()=>{});lock=null;}if(watch!==null){navigator.geolocation.clearWatch(watch);watch=null;}G.gps=null; }
const near=(a,x,y)=>Math.hypot((a.x-x)*.7776,(a.y-y)*.6111);
function curLeg(t){ const L=S.j.legs; if(G.leg!==null)return Math.min(G.leg,L.length-1); let i=L.findIndex(l=>t<l.arr); return i<0?L.length-1:i; }
async function tick(calc){
  if(!G.on||G.busy)return; G.busy=true; try{ const j=S.j,t=secOf(G.date),i=curLeg(t),l=j.legs[i],nx=j.legs.slice(i).find(x=>x.t==='pt'&&x!==l); $('gClock').textContent=hm(t-30); 
    if(calc&&l.t==='pt'){ const legs=[]; if(G.x)for(const e of G.x.exits.slice(0,5)){legs.push({t:'pt',sid:e.sid,dhs:e.dhs,dep:e.at});if(e.first)legs.push({t:'pt',sid:e.first.sid,dhs:e.first.dhs,dep:e.first.dep});} legs.push(l,...j.legs.slice(i+1)); if(S.live!=='plan')await liveFor(G.date,legs,true);
      G.x=await call('guide',{date:G.date,to:{...S.req.to},opt:opt(),uid:l.uid,pos:l.pos+1,now:Math.min(t,l.arr)}); G.xi=i; }
    else if(calc&&nx&&S.live!=='plan')await liveFor(G.date,j.legs.slice(i),true);
    if(G.on)drawGuide(t,i);
  }catch(e){$('gBody').innerHTML=`<p class="load">Begleitung unterbrochen: ${esc(e.message.slice(0,200))}</p>`;}finally{G.busy=false;} }
const liveDep=l=>{const s=S.info.get(l.uid);return s&&s.s==='live'&&s.at===l.sid?s.plan+s.delay:l.dep;};
function drawGuide(t,i){
  const j=S.j,l=j.legs[i],rest=j.legs.slice(i+1); let h='';
  if(t<j.dep-60&&i===0&&G.leg===null) h=`<div class="hero"><p>Losgehen um ${hm(j.dep)}</p><p class="big">Noch ${min(j.dep-t)} min</p></div>`;
  else if(t>j.arr&&G.leg===null) h=`<div class="hero"><p class="big">Du solltest da sein</p><p>Geplante Ankunft war ${hm(j.arr)}.</p></div>`;
  else if(l.t==='pt'&&G.x&&G.xi===i&&!G.x.gone){ const X=G.x; let k=X.stops.findIndex((s,q)=>q>l.pos&&s[1]>t-20); if(G.gps&&G.gps.acc<400){let b=INF;X.stops.forEach((s,q)=>{const d=near(G.gps,s[2],s[3]);if(q>l.pos&&d<b){b=d;if(d<250)k=q;}});} k=Math.max(l.pos+1,Math.min(X.stops.length-1,(k<0?X.stops.length-1:k)+G.shift)); G.k=k;
      const ex=X.exits.filter(e=>e.k>=k), pl=ex.find(e=>e.stop===l.to), best=ex.reduce((a,b)=>!a||b.score<a.score-60?b:a,pl||null), alt=best&&pl&&best.k!==pl.k&&best.score<pl.score-120&&best.arr<pl.arr-60, stopsTo=e=>e.k-k;
      const how=e=>e.first?`${ln(e.first)}${esc(e.first.head)}, ${hm(e.first.dep)}${e.first.plat?', Gleis '+esc(e.first.plat):''}`:e.last==='walk'?'dann laufen':'dann '+MODE[e.last]; 
      h=`<div class="hero ${alt?'alert':''}"><p>${ln(X)}Nächster Halt: <b>${esc(X.stops[k][0])}</b>, ${hm(X.stops[k][1])}</p>${alt?`<p class="big">Besser in ${esc(best.stop)} raus</p><p>${how(best)}. Ankunft ${hm(best.arr)} statt ${hm(pl.arr)}, das spart ${min(pl.arr-best.arr)} min.${best.lv>1?` Du musst rennen: ${ms(best.first.slack)} Zeit, Sprint ${ms(best.first.run)}.`:''}</p><button class="btn" data-take="${best.k}">So weiterfahren</button>`:pl?`<p class="big">${stopsTo(pl)<=0?'Hier aussteigen':`Sitzen bleiben, noch ${stopsTo(pl)} ${stopsTo(pl)===1?'Halt':'Halte'}`}</p><p>Aussteigen: ${esc(l.to)} um ${hm(pl.at)}. ${how(pl)}. Du bist auf der besten Route, Ankunft ${hm(pl.arr)}.</p>`:`<p class="big">Aussteigen: ${esc(l.to)}</p>`}</div>
      <div class="gnav"><button class="btn" data-sh="-1">Halt zurück</button><button class="btn" data-sh="1">Schon einen Halt weiter</button></div><h2 style="font-size:20px;padding-top:6px">Wenn du hier aussteigst</h2><p class="sub">${S.live==='on'?(S.stale?`Mit Live-Daten von ${pad(S.liveAt.getHours())}:${pad(S.liveAt.getMinutes())} Uhr gerechnet, neue kommen gerade nicht an.`:S.partial?'Nur teilweise mit Live-Daten gerechnet.':'Mit Live-Verspätungen gerechnet, alle 25 Sekunden neu.'):'Nach Sollfahrplan gerechnet.'} Rechts steht die Ankunft am Ziel.</p>${ex.slice(0,14).map(e=>`<button class="ex ${best&&e.k===best.k?'best':''}" data-take="${e.k}"><time>${hm(e.at)}</time><span><b>${esc(e.stop)}</b><br><small>${how(e)}${e.lv?` <span class="warn">${['','zügig','rennen','mit Glück'][e.lv]}, ${ms(e.first.slack)} Zeit</span>`:''}</small></span><span class="a">${hm(e.arr)}${pl&&e!==pl?`<small>${e.arr-pl.arr>=30?'+':e.arr-pl.arr<=-30?'−':'±'}${min(Math.abs(e.arr-pl.arr))}</small>`:pl?'<small>geplant</small>':''}</span></button>`).join('')}`; }
  else { const nx=j.legs.slice(i).find(x=>x.t==='pt'); if(nx){ const d=liveDep(nx)-t, s=status(nx), gone=d<-40; h=`<div class="hero ${gone||s&&s.t==='Fällt aus'?'alert':''}"><p>${l.t==='ride'?`Mit ${esc(l.prov)} zu ${esc(nx.from)}`:l.t==='walk'?`Laufen zu ${esc(nx.from)}`:l.t==='change'?`Umsteigen${l.pb?' zu Gleis '+esc(l.pb):''} ${esc(nx.from)}`:'Einsteigen'}</p><p class="big">${gone?`${esc(nx.line)} ist weg`:`${esc(nx.line)} in ${d<120?ms(d):min(d)+' min'}`}</p><p>${ln(nx)}${esc(nx.head)}, ${hm(liveDep(nx))}${s?', '+esc(s.t):''}</p>${l.t==='change'&&l.lv&&!gone?`<p>${riskText(l)}. ${missText(l,j)}</p>`:''}<button class="btn" data-re="${esc(nx.from)}">Ab ${esc(nx.from)} neu rechnen</button></div>`; }
    else h=`<div class="hero"><p>${l.t==='ride'?`Mit ${esc(l.prov)} zum Ziel`:'Zum Ziel laufen'}</p><p class="big">Ankunft ${hm(j.arr)}</p><p>${dist(l.m||0)}${l.pts?' · '+gm(l.pts,l.t==='walk'?'walking':l.mode==='car'?'driving':'bicycling').replace('<a','<a style="color:inherit"'):''}</p></div>`; }
  h+=`<div class="gnav"><button class="btn" data-st="-1">Vorheriger Schritt</button><button class="btn" data-st="1">${l.t==='pt'?'Ausgestiegen':'Nächster Schritt'}</button>${G.leg!==null?'<button class="btn" data-st="0">Nach Uhrzeit</button>':''}</div>${rest.length?`<h2 style="font-size:20px">Danach</h2>${rest.map((x,q)=>legHTML(x,j,q)).join('')}`:''}<p class="sub" style="padding:16px 0 60px">Lass die Seite offen. Im Hintergrund oder mit gesperrtem Bildschirm rechnet der Browser nicht weiter.</p>`;
  const y=$('guide').scrollTop;$('gBody').innerHTML=h;$('guide').scrollTop=y; }
$('gBody').onclick=async e=>{ const b=e.target.closest('button');if(!b)return;const d=b.dataset,t=secOf(G.date),i=curLeg(t),j=S.j;
  if(d.sh){G.shift+=+d.sh;return drawGuide(t,i);} if(d.st){G.leg=d.st==='0'?null:Math.max(0,Math.min(j.legs.length-1,i+ +d.st));G.shift=0;return tick(true);}
  if(d.re||d.take){ b.textContent='Rechne …'; let from,time,keepL=[]; const l=j.legs[i];
    if(d.take){const x=G.x.exits.find(q=>q.k===+d.take);from={type:'stop',name:x.stop,x:x.x,y:x.y};time=x.at;const n=x.k-l.pos;keepL=[...j.legs.slice(0,i),{...l,to:x.stop,arr:x.at,n,stops:G.x.stops.slice(l.pos,x.k+1).map(s=>[s[0],s[1]]),pts:G.x.stops.slice(l.pos,x.k+1).flatMap(s=>[s[2],s[3]])}];}
    else{const p=j.legs.slice(i).find(x=>x.t==='pt');from={type:'stop',name:p.from,x:p.pts[0],y:p.pts[1]};time=Math.max(t,Math.min(t+300,l.t==='pt'?t:Math.max(t,l.t==='change'?l.dep:l.arr)));}
    const r=await call('search',{from,to:{...S.req.to},date:G.date,time:Math.round(time),opt:opt(),arriveBy:false}); if(!r.list.length)return tick(true); const n=r.list[0]; if(d.take)n.legs[0].dep=Math.max(n.legs[0].dep,time); const legs=[...keepL,...n.legs.filter((x,q)=>!(q===0&&x.t==='walk'&&x.m<150&&keepL.length))]; 
    S.j={...n,legs,dep:legs[0].dep,cost:n.cost+keepL.reduce((a,x)=>a+(x.cost||0),0)};G.leg=d.take?i:null;if(d.take)G.leg=null;G.shift=0;G.x=null;detail();tick(true);} };
/* ---------- Einstellungen ---------- */
function settings(){
  const R=(k,t,a,b,s,f)=>`<label class="o"><span>${t}</span><input type="range" id="r-${k}" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${cfg[k]}"><output>${f(cfg[k])}</output></label>`, F={walk:v=>(v*4.9).toFixed(1).replace('.',',')+' km/h',run:v=>(v*10.8).toFixed(1).replace('.',',')+' km/h',buffer:v=>v+' s',sprintMin:v=>v+' min',maxWalk:v=>v+' min',maxScooter:v=>v+' min',maxCar:v=>v+' min',minPerEuro:v=>String(v).replace('.',',')+' min'}; settings.F=F;
  const zone=m=>`<fieldset><legend>${m==='car'?'Carsharing':'E-Moped'}: Geschäftsgebiet</legend><p class="sub" style="margin-bottom:10px">Grobe Vorbelegung. Tippe die Ortsteile an, in denen du mieten und abstellen kannst.</p><div class="chips" data-z="${m}">${(S.meta?S.meta.areas:[]).map(a=>`<button aria-pressed="${cfg.zone[m].includes(a)}">${esc(a)}</button>`).join('')}</div></fieldset>`;
  $('setBody').innerHTML=`<fieldset><legend>Tempo und Umstieg</legend>${R('walk','Gehen',.7,1.4,.05,F.walk)}<label class="o"><span>Rennen als Notlösung vorschlagen</span><input type="checkbox" id="c-sprint" ${cfg.sprint?'checked':''}></label>${R('run','Sprint',.7,1.5,.05,F.run)}${R('sprintMin','Rennen lohnt sich ab',3,20,1,F.sprintMin)}${R('buffer','Puffer beim Umstieg',0,300,30,F.buffer)}${Object.keys(cfg.ov).length?`<div class="o"><span>${Object.keys(cfg.ov).length} eigene Umstiegszeiten</span><button class="btn" id="ovx">Löschen</button></div>`:''}</fieldset>
  <fieldset><legend>Wie weit</legend>${R('maxWalk','Zu Fuß höchstens',5,45,5,F.maxWalk)}${R('maxScooter','Scooter und Rad höchstens',5,40,5,F.maxScooter)}${R('maxCar','Auto und Moped höchstens',10,45,5,F.maxCar)}</fieldset>
  <fieldset><legend>Preise</legend><p class="sub">Meine Schätzwerte. Bitte einmal mit deinen Apps abgleichen, vor allem Lime Prime.</p><div class="prov"><i></i><small></small><small>Start €</small><small>€/min</small><small>€/km</small></div>${cfg.prov.map((p,i)=>`<div class="prov" data-p="${i}"><input type="checkbox" ${p.on?'checked':''} aria-label="${esc(p.name)} nutzen"><b>${esc(p.name)}</b>${['base','min','km'].map(k=>`<input type="number" inputmode="decimal" step="0.01" min="0" data-f="${k}" value="${p[k]}" aria-label="${esc(p.name)} ${k}">`).join('')}</div>${p.mode==='car'?`<label class="o" style="padding-left:36px"><span class="sub">${esc(p.name)} von 22 bis 6 Uhr gesperrt</span><input type="checkbox" data-block="${i}" ${p.block?'checked':''}></label>`:''}`).join('')}${R('minPerEuro','1 € ist mir so viel wert wie',0,6,.5,F.minPerEuro)}<label class="o"><span>Ticketpreis pro Fahrt, 0 bei Abo</span><input type="number" id="n-ticket" inputmode="decimal" step="0.1" min="0" value="${cfg.ticket}" style="width:84px;height:44px;border:1px solid var(--line);border-radius:8px;background:var(--bg);text-align:right;padding:0 8px"></label></fieldset>${zone('car')}${zone('moped')}
  <fieldset><legend>Daten</legend><p class="sub">Fahrplan: VBB, CC BY 4.0, gültig ${S.meta?S.meta.from.split('-').reverse().join('.')+' bis '+S.meta.to.split('-').reverse().join('.'):''}. Straßen und Adressen: © OpenStreetMap-Mitwirkende, Overture Maps. Alles Gespeicherte bleibt in diesem Browser.</p><button class="btn" id="reset" style="margin-top:12px">Einstellungen zurücksetzen</button></fieldset><div style="height:40px"></div>`;
}
const dirty=()=>{save();S.dirty=true;};
$('setBody').oninput=e=>{const t=e.target,k=t.dataset.k;if(k){cfg[k]=+t.value;t.nextElementSibling.textContent=settings.F[k](cfg[k]);}else if(t.id==='c-sprint')cfg.sprint=t.checked;else if(t.id==='n-ticket')cfg.ticket=+t.value||0;else if(t.dataset.block)cfg.prov=cfg.prov.map((p,i)=>i===+t.dataset.block?{...p,block:t.checked?[22,6]:undefined}:p);else{const r=t.closest('[data-p]');if(r)cfg.prov=cfg.prov.map((p,i)=>i===+r.dataset.p?{...p,...(t.dataset.f?{[t.dataset.f]:+t.value||0}:{on:t.checked})}:p);}dirty();};
$('setBody').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='reset'){Object.assign(cfg,DEF);dirty();head();settings();}else if(b.id==='ovx'){cfg.ov={};dirty();settings();}else{const z=b.parentNode.dataset.z;if(!z)return;const a=b.textContent;cfg.zone={...cfg.zone,[z]:cfg.zone[z].includes(a)?cfg.zone[z].filter(x=>x!==a):[...cfg.zone[z],a]};b.setAttribute('aria-pressed',cfg.zone[z].includes(a));dirty();}};
addEventListener('hashchange',()=>{if(S.dirty&&location.hash.length<2){S.dirty=false;search(S.offset);}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&G.on)tick(true);});
if('serviceWorker'in navigator&&!EMBED&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
if(location.hash)history.replaceState(null,'',location.pathname+location.search);
head();boot();
}
