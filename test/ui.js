const {chromium,devices}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),W=path.join(__dirname,'../web'),O=process.argv[2];
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(W,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(b);});}).listen(0);
(async()=>{const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 13'],deviceScaleFactor:1,timezoneId:'Europe/Berlin',locale:'de-DE'}),p=await c.newPage();const err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&err.push(m.text()));
 await p.route('**/fonts.g*/**',r=>r.abort());
 // Live-Dienst nachgestellt: S3 +5 min, eine Fahrt fällt aus, eine ohne Daten
 let calls=0;await p.route('**/*transport.rest/**',r=>{calls++;const u=new URL(r.request().url());r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({departures:LIVE(u)})});});
 const LIVE=u=>{const w=new Date(u.searchParams.get('when')),o=[],id=u.pathname.split('/')[2];if(id!=='900180001')return o;for(let i=0;i<60;i++){const t=new Date(Math.ceil(w/6e4)*6e4+i*6e4),m=t.getMinutes();if(m%10===0)o.push({line:{name:'S3'},direction:'S Spandau',plannedWhen:t.toISOString(),when:m===20?null:m===30?null:new Date(+t+3e5).toISOString(),cancelled:m===20,plannedPlatform:'1',remarks:m===30?[{type:'warning',summary:'Test: Signalstörung'}]:[]});}return o;};
 await p.addInitScript(()=>{const real=Date.now(),t=new Date('2027-01-09T22:15:00+01:00').getTime();window.__skip=0;window.__now=()=>t+(Date.now()-real)+window.__skip*1000;});
 const t0=Date.now();await p.goto(`http://localhost:${srv.address().port}/`);await p.waitForSelector('.j',{timeout:30000});console.log('erste Ergebnisse',Date.now()-t0,'ms');
 const pick=async(f,q,n)=>{await p.click(f);await p.fill('#q',q);await p.waitForFunction(n=>document.querySelector('#sug [data-i="0"]')?.textContent.includes(n),n,{timeout:6000});await p.screenshot({path:O+'/pick.png'});await p.click('#sug [data-i="0"]');};
 await pick('#fFrom','Alt Köpenig 21, 12555','Alt-Köpenick 21');await pick('#fTo','Fehrbeliner Platz 4, 10707','Fehrbelliner Platz 4');await p.waitForTimeout(4000);await p.waitForSelector('.j',{timeout:8000}).catch(async()=>console.log('LISTE',await p.innerText('#list'),err));await p.screenshot({path:O+'/list.png',fullPage:true});
 console.log('live calls',calls,'|',await p.textContent('#note'));
 const wide=()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);console.log('overflow',await wide());
 const cards=await p.$$eval('.j',e=>e.map(x=>x.innerText.replace(/\n+/g,' · ')));console.log(cards.join('\n'));
 await p.click('.j');await p.waitForTimeout(700);await p.screenshot({path:O+'/detail.png'});await p.evaluate(()=>document.getElementById('detail').scrollTop=350);await p.screenshot({path:O+'/detail2.png'});
 await p.click('#go');await p.waitForTimeout(800);await p.screenshot({path:O+'/g0.png'});console.log('G0',(await p.innerText('.hero')).replace(/\n/g,' '));
 await p.evaluate(()=>window.__skip=25*60);await p.waitForTimeout(6500);await p.click('[data-st="0"]').catch(()=>{});await p.waitForTimeout(100);
 for(let i=0;i<6&&!(await p.$('.ex'));i++){await p.waitForTimeout(5000);}console.log('G1',(await p.innerText('.hero')).replace(/\n/g,' '),'exits',(await p.$$('.ex')).length);await p.screenshot({path:O+'/g1.png'});
 const ex=await p.$$('.ex');if(ex.length>1){await ex[1].click();await p.waitForTimeout(2500);console.log('nach Wechsel',(await p.innerText('.hero')).replace(/\n/g,' '));}
 await p.click('#guide .back');await p.click('#detail .back');await p.click('#btnSet');await p.waitForTimeout(300);await p.screenshot({path:O+'/set.png'});console.log('overflow set',await p.evaluate(()=>{const s=document.getElementById('settings');return s.scrollWidth-s.clientWidth}));
 console.log('Fehler',err.filter(e=>!/ERR_FAILED/.test(e)));await b.close();srv.close();})().catch(e=>{console.error(e);process.exit(1)});
