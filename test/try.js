const {E,meta,opt,show,load}=require('./h.js');console.log('load',load,meta.from,meta.to,meta.areas.length);
(async()=>{
let t=Date.now();for(const q of['Alt Köpenig 21, 12555','Fehrbeliner Platz 4, 10707','S Köpenick','Westhafen','Schönberg','fehrb'])console.log(q,'=>',E.suggest(q).slice(0,3).map(x=>x.name+' ('+x.sub+')').join(' | '));console.log('suggest ms',(Date.now()-t)/6);
const g=q=>E.suggest(q)[0];
if(process.argv[2])for(const go of['fast','relaxed','stroll','cheap']){const r=await E.search({from:g('Alt-Köpenick 21'),to:g('Fehrbelliner Platz 4'),date:'2027-01-12',time:18*60*60,opt:{...opt(),goal:go}});console.log(go,r.ms,'ms');r.list.slice(0,3).forEach(j=>console.log('  ',show(j)))}
const run=async(a,b,d,t,x={})=>{const r=await E.search({from:g(a),to:g(b),date:d,time:t*60,opt:{...opt(),...x.opt},arriveBy:x.arr});console.log(`\n${a} → ${b} ${d} ms=${r.ms} runs=${r.runs} cand=${r.cand} approx=${r.approx} std=${r.std&&show({...r.std,legs:[],cost:0,score:0})}`);r.list.forEach(j=>console.log(' ',show(j)))};
await run('Alt Köpenig 21, 12555','Fehrbeliner Platz 4, 10707','2027-01-09',22*60+15);
await run('Alt Köpenig 21, 12555','Fehrbeliner Platz 4, 10707','2027-01-12',18*60);
await run('S+U Alt-Tegel','S Schönhauser Allee','2027-01-12',17*60+3);
await run('Fehrbeliner Platz 4, 10707','S Köpenick','2027-01-12',9*60,{arr:true});

})();