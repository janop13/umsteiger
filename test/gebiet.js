// Geschäftsgebiete im Rechenkern: node test/gebiet.js <zonen.json>
const {E,opt,show}=require('./h.js'),fs=require('fs'),g=q=>E.suggest(q)[0];let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FEHLER',n,x);};
(async()=>{const t=Date.now();console.log('Zonen',E.setZones(JSON.parse(fs.readFileSync(process.argv[2])).zones),Date.now()-t+'ms');
 const dott={name:'Dott',mode:'scooter',on:true,base:1,min:.23,km:0,area:null,feed:'de-DottBerlin'},lime={name:'Lime',mode:'scooter',on:true,base:0,min:.2,km:0,area:null};
 const go=async(a,b,prov)=>{const r=await E.search({from:g(a),to:g(b),date:'2027-01-12',time:18*3600+1200,opt:{...opt(),modes:['scooter'],providers:prov}});return {r,R:r.list.flatMap(j=>j.legs.filter(l=>l.t==='ride'))};};
 let x=await go('Alt-Köpenick 21, 12555','Fehrbelliner Platz 4, 10707',[dott]);const erste=x=>x.r.list.some(j=>j.legs[0].t==='ride');ok('Dott startet nicht in Köpenick (außerhalb der Zone)',!erste(x),x.R.length+' Fahrten, '+x.r.ms+'ms');
 x=await go('Boxhagener Platz','U Rosenthaler Platz',[lime,dott]);ok('Lime günstiger als Dott',x.R.length&&x.R.every(l=>l.prov==='Lime'));
 x=await go('Boxhagener Platz','U Rosenthaler Platz',[dott]);ok('Dott ab Start möglich',erste(x));
 x=await go('Boxhagener Platz','U Rosenthaler Platz',[{...lime,area:['Mitte']}]);ok('Ortsteil-Liste: kein Start in Friedrichshain',!erste(x));
 process.exit(bad?1:0);})();
