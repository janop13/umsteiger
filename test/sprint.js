const {E,opt,show}=require('./h.js');const g=q=>E.suggest(q)[0];let n=0,tot=0;
(async()=>{
for(let m=15*60;m<24*60;m+=20){const r=await E.search({from:g('U Amrumer Str'),to:g('S Schönhauser Allee'),date:'2027-01-12',time:m*60,opt:{...opt(),modes:[]}});tot++;for(const j of r.list)if(j.risk){n++;if(n<9)console.log(show(j),'| std',show({...r.list.find(x=>!x.risk)}));}}
console.log('Rennrouten',n,'in',tot,'Suchen');

})();