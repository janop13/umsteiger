const {E,opt,show,hm}=require('./h.js');const g=q=>E.suggest(q)[0];
(async()=>{
const base={from:g('Alt-Köpenick 21'),to:g('Fehrbelliner Platz 4'),date:'2027-01-09',time:22*3600+900};
const r=await E.search({...base,opt:opt()});const s3=r.list[0].legs.find(l=>l.t==='pt');
const go=(live,txt)=>{const t=Date.now(),x=E.guide({date:base.date,to:{...base.to},opt:opt(),uid:s3.uid,pos:s3.pos+1,now:s3.dep+60,live});console.log('\n'+txt,x.line,x.head,Date.now()-t+'ms');x.exits.forEach(e=>console.log(e.k===x.best?' ➜':'  ',hm(e.at),e.stop,'→ Ziel',hm(e.arr),e.first?`${e.first.line} ${hm(e.first.dep)} slack ${e.first.slack}s lv${e.lv}`:'',e.last));};
go(null,'Plan');
go({v:9,trips:new Map([[s3.uid,{cancel:false,delay:[[0,360]]}]])},'S3 +6 min');

})();