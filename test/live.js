// Trefferquote: echte Abfahrten (gespeicherte Antworten) gegen den Fahrplan
const fs=require('fs'),{E}=require('./h.js'),d=process.argv[2];let A=0,M=0;
for(const f of fs.readdirSync(d)){const j=JSON.parse(fs.readFileSync(d+'/'+f)).departures;if(!j||!j.length){console.log(f,'leer');continue;}
 const date=j[0].plannedWhen.slice(0,10),m=new Date(date+'T00:00:00+01:00')/1000,sec=x=>x?new Date(x)/1000-m:null;
 const deps=j.map(x=>({line:x.line.name,dir:x.direction,plan:sec(x.plannedWhen),when:sec(x.when),cancelled:!!x.cancelled,plat:x.plannedPlatform,dh:x.stop.stationDHID}));const t=deps.map(x=>x.plan);
 const r=E.applyLive(date,[{id:f.replace('.json',''),from:Math.min(...t),to:Math.max(...t),deps}]);const c={};for(const i of r.info.values())c[i.s+(i.odd?'!':'')]=(c[i.s+(i.odd?'!':'')]||0)+1;
 const got=r.stat.hit;A+=deps.length;M+=got;console.log(f,j[0].stop.name.slice(0,20),'Abfahrten',deps.length,'zugeordnet',got,JSON.stringify(c),'ohne Live',deps.filter(x=>x.when==null).length,[...r.info.values()].filter(i=>i.s==='missing').slice(0,4).map(i=>i.line+'@'+(i.plan/60|0)).join(' '));}
console.log('gesamt',M,'/',A);
