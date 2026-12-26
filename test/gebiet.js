// Gebiet und Verfügbarkeit im Rechenkern: node test/gebiet.js <zonen.json>
const {E,opt,show}=require('./h.js'),fs=require('fs'),g=q=>E.suggest(q)[0];let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FEHLER',n,x);};
(async()=>{const t=Date.now();console.log('Zonen',E.setZones(JSON.parse(fs.readFileSync(process.argv[2])).zones),Date.now()-t+'ms');
 const dott={name:'Dott',mode:'scooter',on:true,base:1,min:.23,km:0,area:null,feed:'de-DottBerlin'},lime={name:'Lime',mode:'scooter',on:true,base:0,min:.2,km:0,area:null};
 const go=async(a,b,prov,avail=[])=>{const r=await E.search({from:g(a),to:g(b),date:'2027-01-12',time:18*3600+1200,opt:{...opt(),modes:['scooter'],providers:prov,avail}});return {r,R:r.list.flatMap(j=>j.legs.filter(l=>l.t==='ride'))};};
 let x=await go('Alt-Köpenick 21, 12555','Fehrbelliner Platz 4, 10707',[dott]);const k=g('Alt-Köpenick 21, 12555');ok('Dott startet nicht in Köpenick (außerhalb der Zone)',!x.R.some(l=>Math.abs(l.A[0]-k.x)<30&&Math.abs(l.A[1]-k.y)<30),x.R.length+' Fahrten, '+x.r.ms+'ms');
 x=await go('Boxhagener Platz','U Rosenthaler Platz',[lime,dott]);ok('Lime günstiger, Dott als Alternative',x.R.some(l=>l.prov==='Lime'&&l.alts.some(a=>a.name==='Dott')));
 const f=g('Boxhagener Platz'),at=l=>Math.abs(l.A[0]-f.x)<30&&Math.abs(l.A[1]-f.y)<30;x=await go('Boxhagener Platz','U Rosenthaler Platz',[dott]);ok('Dott ab Start möglich',x.R.some(at));
 x=await go('Boxhagener Platz','U Rosenthaler Platz',[dott],[{x:f.x,y:f.y,p:{Dott:{near:9999,n:0,st:50}}}]);ok('kein Roller frei: kein Start dort',!x.R.some(at),x.r.list.length+' Routen');
 x=await go('Boxhagener Platz','U Rosenthaler Platz',[lime,dott],[{x:f.x,y:f.y,p:{Dott:{near:9999,n:0,st:50}}}]);ok('Lime bleibt, Dott ist raus',x.R.filter(at).length&&x.R.filter(at).every(l=>l.prov==='Lime'&&!l.alts.length));
 x=await go('Boxhagener Platz','U Rosenthaler Platz',[{...lime,area:['Mitte']}]);ok('Ortsteil-Liste: kein Start in Friedrichshain',!x.R.some(at));
 process.exit(bad?1:0);})();
