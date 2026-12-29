const fs=require('fs'),z=require('zlib'),E=require('../web/engine.js'),d=__dirname+'/../web/data/';
const rd=f=>{const b=z.gunzipSync(fs.readFileSync(d+f));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
let t=Date.now();const meta=E.load(rd('net.bin'),rd('graph.bin'),rd('addr.bin'));E.loadPlaces(rd('places.bin'));
const inner='Mitte,Moabit,Hansaviertel,Tiergarten,Wedding,Gesundbrunnen,Friedrichshain,Kreuzberg,Prenzlauer Berg,Weißensee,Pankow,Charlottenburg,Wilmersdorf,Schmargendorf,Halensee,Westend,Steglitz,Schöneberg,Friedenau,Tempelhof,Neukölln,Alt-Treptow,Lichtenberg,Fennpfuhl,Rummelsburg'.split(',');
const opt=()=>({modes:['scooter','car','moped'],walkScale:1,runScale:1,buffer:60,sprint:true,sprintMin:8,max:{walk:1500,scooter:1200,share:1200,own:1500,moped:1800,car:1800},overrides:{},
 providers:[{name:'Lime',mode:'scooter',on:true,base:0,min:.2,km:0},{name:'Bolt Drive',mode:'car',on:true,base:0,min:.17,km:.25,block:[22,6],area:inner},{name:'Miles',mode:'car',on:true,base:1,min:0,km:.98,area:inner},{name:'Emmy',mode:'moped',on:true,base:1,min:.36,km:0,area:inner}]});
const hm=t=>{t=Math.round(t/60);t=(t+2880)%1440;return String(t/60|0).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
const show=j=>`${hm(j.dep)}–${hm(j.arr)} ${Math.round((j.arr-j.dep)/60)}′ s${j.score.toFixed(0)} r${j.risk} [${(j.tags||[]).join(',')}] spart ${j.save} `+j.legs.map(l=>l.t==='pt'?`${l.line}(${hm(l.dep)} ${l.from}→${l.to} ${hm(l.arr)})`:l.t==='change'?(l.stay?'=':`~${Math.round(l.slack/60)}′/${l.walk}s/${l.run}s${l.lv?'!'+l.lv+(l.miss?' verpasst→'+hm(l.miss.arr):''):''}`):`${l.mode||'fuß'}${l.prov?':'+l.prov:''} ${Math.round((l.arr-l.dep)/60)}′ ${Math.round(l.m)}m`).join(' ');
module.exports={E,meta,opt,hm,show,load:Date.now()-t,inner};
