{
'use strict';
/* ---------- small helpers ---------- */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ds=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const today=()=>ds(new Date());
const addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ds(d)};
const diffD=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const dow=s=>(pd(s).getDay()+6)%7;
const monday=s=>addD(s,-dow(s));
const DN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtD=s=>{const d=pd(s);return `${DN[dow(s)]} ${d.getDate()} ${MN[d.getMonth()]}`};
const fmtT=sec=>{sec=Math.round(sec);const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),x=sec%60;return h?`${h}:${pad(m)}:${pad(x)}`:`${m}:${pad(x)}`};
const fmtP=sec=>{sec=Math.round(sec);return Math.floor(sec/60)+':'+pad(sec%60)};
const fmtKm=k=>{k=Math.round(k*10)/10;return Number.isInteger(k)?String(k):k.toFixed(1)};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const rh=x=>Math.round(x*2)/2;
const uid=()=>Math.random().toString(36).slice(2,10);
const circ=(a,b)=>{const d=Math.abs(a-b);return Math.min(d,7-d)};
const num=id=>{const e=document.getElementById(id);return e?parseFloat(String(e.value).replace(',','.')):NaN};
const val=id=>{const e=document.getElementById(id);return e?String(e.value).trim():''};

/* ---------- running science (Daniels VDOT) ---------- */
const vo2=v=>-4.6+0.182258*v+0.000104*v*v;
const pctMax=t=>0.8+0.1894393*Math.exp(-0.012778*t)+0.2989558*Math.exp(-0.1932605*t);
const vdotOf=(km,sec)=>{const t=sec/60,v=km*1000/t;return vo2(v)/pctMax(t)};
const velOf=x=>(-0.182258+Math.sqrt(0.182258**2+4*0.000104*(x+4.6)))/(2*0.000104);
const paceAt=(vd,f)=>60000/velOf(vd*f);
const predict=(vd,km)=>{let lo=km*100,hi=km*1500;for(let i=0;i<60;i++){const m=(lo+hi)/2;if(vdotOf(km,m)>vd)lo=m;else hi=m}return (lo+hi)/2};

const DIST={
 '5':{name:'5K',km:5,base:{b:8,i:8,a:8},min:4,peak:{b:20,i:32,a:50},cap:10,taper:1,tp:[40*60,35*60,30*60,27.5*60,25*60,22.5*60,20*60]},
 '10':{name:'10K',km:10,base:{b:10,i:8,a:8},min:6,peak:{b:25,i:40,a:60},cap:14,taper:1,tp:[80*60,70*60,65*60,60*60,55*60,50*60,45*60]},
 '21':{name:'Half marathon',km:21.0975,base:{b:12,i:12,a:12},min:8,peak:{b:32,i:48,a:70},cap:19,taper:2,tp:[165*60,150*60,135*60,120*60,110*60,105*60,100*60]},
 '42':{name:'Marathon',km:42.195,base:{b:20,i:18,a:18},min:12,peak:{b:50,i:62,a:85},cap:32,taper:3,tp:[360*60,330*60,300*60,270*60,255*60,240*60,225*60]}};
const QUAL=new Set(['tempo','interval','mp','hills','fartlek','test','sharpen']);
const HARD=new Set(['tempo','interval','mp','long','race','test','hills','sharpen']);
const EASYT=new Set(['easy','recovery','strides','runwalk']);
const LEVEL={b:'Starter',i:'Intermediate',a:'Advanced'};
const FLAGS={chest:'Chest pain or tightness',faint:'Dizzy or fainted',breath:'Unusual breathlessness',heart:'Racing or uneven heartbeat',limp:'Sharp pain or limping',swell:'Swelling',bone:'Pain on one spot of a bone',fever:'Fever'};
const AREAS=['Foot','Ankle','Shin','Calf','Knee','Thigh','Hip','Back','Other'];

/* ---------- state + storage ---------- */
const KEY='raceTrainer.v1',EKEY='raceTrainer.enc';
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const fresh=()=>({v:1,onboarded:false,profile:null,goal:null,sched:null,history:[],plan:null,checks:[],races:[],log:[],undo:[],settings:{byFeel:false},breakAck:'',lastBackup:''});
let S=fresh(),sess={key:null,salt:null},locked=false,view='today',ob=null,obStep=0,obStage='',runCb=null,pending=null,saveT=null;
const canCrypto=!!(window.crypto&&crypto.subtle);
const DL={save:async({filename,data})=>{const blob=new Blob([data],{type:'text/plain'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);return{status:'saved'}}};
const canShareFile=()=>{try{return !!(navigator.canShare&&navigator.canShare({files:[new File(['x'],'x.txt',{type:'text/plain'})]}))}catch(e){return false}};
let installEvt=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(S.onboarded&&view==='more')render()});
if('serviceWorker' in navigator&&location.protocol==='https:')window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
try{navigator.storage?.persist?.().catch(()=>{})}catch(e){}
async function backupText(pw){const salt=crypto.getRandomValues(new Uint8Array(16));const key=await deriveKey(pw,salt);return 'RTBACKUP1:'+btoa(await seal(S,key,salt))}
const te=new TextEncoder(),td=new TextDecoder();
const b64=buf=>{const a=new Uint8Array(buf);let s='';for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode.apply(null,a.subarray(i,i+0x8000));return btoa(s)};
const ub64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function deriveKey(pin,salt){const base=await crypto.subtle.importKey('raw',te.encode(pin),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:200000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function seal(obj,key,salt){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,te.encode(JSON.stringify(obj)));return JSON.stringify({v:1,salt:b64(salt),iv:b64(iv),ct:b64(ct)})}
async function unseal(txt,pin){const o=JSON.parse(txt);const salt=ub64(o.salt);const key=await deriveKey(pin,salt);const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(o.iv)},key,ub64(o.ct));return{data:JSON.parse(td.decode(pt)),key,salt}}
function save(){clearTimeout(saveT);saveT=setTimeout(async()=>{try{if(sess.key){LS.set(EKEY,await seal(S,sess.key,sess.salt));LS.del(KEY)}else LS.set(KEY,JSON.stringify(S))}catch(e){}},200)}
const migrate=o=>Object.assign(fresh(),o||{});
function log(msg){S.log.unshift({t:new Date().toLocaleString(),msg});S.log=S.log.slice(0,60)}
function pushUndo(label){S.undo.push({label,ws:JSON.stringify(S.plan.workouts),weeks:JSON.stringify(S.plan.weeks)});if(S.undo.length>8)S.undo.shift()}

/* ---------- fitness estimates ---------- */
function bestVdot(hist,prof,goal){const t=today();let best=null;
 for(const h of hist||[]){if(!h.sec||!h.km||h.walked||h.effort==='easy')continue;const age=h.date?diffD(h.date,t):0;if(age>365)continue;let vd=vdotOf(h.km,h.sec);if(age>180)vd*=.95;if(h.effort==='steady')vd*=1.03;if(!best||vd>best)best=vd}
 if(best)return{vd:clamp(best,20,80),src:'race'};
 const act=prof?.activity??1,wk=prof?.weeklyKm??0;let vd=[28,31,35,39][act]+Math.min(8,wk/8);
 if(goal&&goal.goalSec){vd=Math.min(vd+4,vdotOf(DIST[goal.dist].km,goal.goalSec)*.95)}
 return{vd:clamp(vd,22,70),src:'estimate'}}
function recoverInfo(hist){const t=today();const r=(hist||[]).filter(h=>h.km>=15&&h.date&&diffD(h.date,t)<=30&&h.date<=t).sort((a,b)=>a.date<b.date?1:-1)[0];if(!r)return null;const days=r.km>=40?14:r.km>=20?7:4;let u=addD(r.date,days);if(dow(u)!==0)u=addD(monday(u),7);return{km:r.km,date:r.date,days,until:u}}
function paces(vd){vd=vd||S.plan?.vdot||35;const g=S.goal;let m=predict(vd,42.195)/42.195,gp=null;
 if(g&&g.goalSec){gp=g.goalSec/DIST[g.dist].km;if(g.dist==='42'&&vdotOf(42.195,g.goalSec)<=vd*1.05)m=gp}
 return{eF:paceAt(vd,.70),eS:paceAt(vd,.62),m,t:paceAt(vd,.88),i:paceAt(vd,.975),r:paceAt(vd,1.05),gp,race:g?predict(vd,DIST[g.dist].km):0}}
function levelOf(){const p=S.profile,wk=p.weeklyKm;let l=wk<10||(p.activity<=1&&wk<15)?'b':wk<40?'i':'a';if(l==='a'&&!S.history.length)l='i';return l}

/* ---------- plan generator ---------- */
function pickQ(ch,LD,n){const c=ch.filter(d=>d!==LD);const res=[];const sorted=c.slice().sort((a,b)=>circ(b,LD)-circ(a,LD));
 for(const d of sorted){if(res.length>=n)break;if(circ(d,LD)>=2&&res.every(r=>circ(r,d)>=2))res.push(d)}return res}
function qType(wk,k,qi,lv,dist){
 if(lv==='b')return 'fartlek';
 if(wk.phase==='Base')return k===0?(qi%2?'hills':'strides'):'strides';
 if(wk.phase==='Taper'||wk.phase==='Race week')return k===0?'sharpen':'strides';
 const rot={'5':['interval','tempo'],'10':['interval','tempo'],'21':['tempo','interval','tempo'],'42':['tempo','mp','interval']}[dist];
 const t=rot[qi%rot.length];if(k===1)return t==='tempo'?'interval':'tempo';return t}
function qParams(type,wk,P,lv,dist){const eA=(P.eF+P.eS)/2,pr=wk.prog,cut=wk.cut?.7:1;const kmAt=(min,pace)=>min*60/pace;
 switch(type){
  case 'tempo':{const min=Math.round((12+18*pr+(lv==='a'?5:0))*cut);return{min,km:rh(kmAt(20,eA)+kmAt(min,P.t))}}
  case 'interval':case 'sharpen':{const repMin=type==='sharpen'?2:(dist==='21'||dist==='42'?4:3);const reps=type==='sharpen'?4:Math.max(3,Math.round((4+3*pr)*cut));const rest=2;return{reps,repMin,rest,km:rh(kmAt(25,eA)+kmAt(reps*repMin,P.i)+kmAt((reps-1)*rest,P.eS+60))}}
  case 'mp':{const mpKm=Math.round((5+9*pr)*cut);return{mpKm,km:mpKm+4}}
  case 'hills':{const reps=Math.round(6+4*pr);return{reps,km:rh(kmAt(20,eA)+kmAt(reps*1.5,P.eF))}}
  case 'fartlek':{const reps=Math.round(5+5*pr);const min=Math.max(20,reps*3+10);return{reps,min,km:rh(kmAt(min,eA-10))}}
  case 'test':{const t=lv==='b'?3:5;return{testKm:t,km:t+3}}}
 return{km:5}}
function generate(from,startKm,startLong,opts={}){
 const g=S.goal,p=S.profile,D=DIST[g.dist],lv=S.plan.level;
 const days=S.sched.days.slice(),LD=S.sched.longDay;days[LD]=true;
 const chosen=[0,1,2,3,4,5,6].filter(d=>days[d]),nd=chosen.length;
 const ws=monday(from),race=g.raceDate;
 const W=Math.max(1,Math.floor(diffD(ws,monday(race))/7)+1);
 const P=paces(opts.vdot);
 const fac={3:.75,4:.85,5:.95}[nd]||1;
 const injured=(p.injuries||[]).some(x=>x!=='none');
 const slowR=(p.bmi>=30||injured||p.gentle)?.07:.10;
 const T=Math.min(D.taper,Math.max(0,W-2)),B=W-T;
 let v=Math.max(startKm,lv==='b'?8:12);const peak=Math.max(D.peak[lv]*fac,v);
 const lf={3:.40,4:.35,5:.32}[nd]||.30;
 const cf=(g.dist==='42'?{b:.6,i:.5,a:.4}:{b:.5,i:.45,a:.35})[lv]+({3:.1,4:.05}[nd]||0);
 const capL=D.cap*(lv==='b'&&g.dist!=='42'?.9:1);
 const sL=Math.min(Math.max(startLong,3),capL);let lastL=sL;
 const weeks=[];
 for(let i=0;i<B;i++){
  if(i>0)v=Math.min(peak,v*(1+slowR));
  const cut=(i+1)%4===0&&i<B-1;const vol=cut?v*.75:v;const prog=B>1?i/(B-1):1;
  let l=Math.max(vol*lf,sL+(capL-sL)*prog);
  l=Math.min(l,vol*cf,capL,lastL+(g.dist==='42'?3:2));
  const pw=weeks[weeks.length-1];let alt=false;if(!cut&&pw&&!pw.cut&&!pw.alt&&pw.long>=capL*.75&&l<=pw.long*1.03){l=pw.long*.85;alt=true}
  if(cut)l=Math.min(l,lastL*.8);else lastL=Math.max(lastL,l);
  weeks.push({start:addD(ws,i*7),vol,long:Math.max(3,l),phase:prog<.3?'Base':prog<.75?'Build':'Peak',cut,prog,alt});
 }
 const top=weeks.length?Math.max(...weeks.map(w=>w.vol)):v;
 ({1:[.6],2:[.7,.5],3:[.75,.6,.45]}[T]||[]).forEach((f,j)=>weeks.push({start:addD(ws,(B+j)*7),vol:top*f,long:lastL*f*.9,phase:'Taper',cut:false,prog:1}));
 if(weeks.length){const lw=weeks[weeks.length-1];lw.phase='Race week';lw.long=0}
 const nq0=lv==='b'?0:(lv==='a'&&nd>=5?2:1);
 const qd=pickQ(chosen,LD,Math.max(1,nq0));
 const cross=nd<=3?[0,1,2,3,4,5,6].filter(d=>!days[d]).sort((a,b)=>Math.min(...chosen.map(c=>circ(b,c)))-Math.min(...chosen.map(c=>circ(a,c)))).slice(0,2):[];
 const out=[];let qi=0;
 weeks.forEach((wk,i)=>{
  const isRace=i===weeks.length-1;let nq=nq0;
  if(lv==='b'&&wk.phase!=='Base'&&(g.dist==='21'||g.dist==='42'||nd>=4))nq=1;
  let qT=[];for(let k=0;k<Math.min(nq,qd.length);k++)qT.push(qType(wk,k,qi++,lv,g.dist));
  if(opts.test&&i===Math.min(2,Math.max(0,weeks.length-3))&&!p.gentle&&qd.length)qT[0]='test';
  if(p.gentle&&diffD(from,wk.start)<14&&!opts.test)qT=qT.map(()=> 'strides');
  const list=[];
  chosen.forEach(d=>{const date=addD(wk.start,d);let type='easy';
   if(d===LD&&wk.long>0)type='long';
   else{const k=qd.indexOf(d);if(k>-1&&k<qT.length)type=qT[k];else if(k===0&&lv==='b'&&i>=2)type='strides'}
   list.push({date,type})});
  cross.forEach(d=>list.push({date:addD(wk.start,d),type:'cross',min:lv==='b'?30:40}));
  list.forEach(x=>{if(QUAL.has(x.type))Object.assign(x,qParams(x.type,wk,P,lv,g.dist))});
  const longX=list.find(x=>x.type==='long');
  if(longX){longX.km=rh(wk.long);if(g.dist==='42'&&lv!=='b'&&wk.phase==='Peak'&&!wk.cut)longX.mpKm=Math.min(12,Math.round(longX.km*.3))}
  const ez=list.filter(x=>EASYT.has(x.type));
  const used=(longX?longX.km:0)+list.filter(x=>QUAL.has(x.type)).reduce((a,x)=>a+x.km,0);
  let each=Math.max(lv==='b'?3:4,(wk.vol-used)/Math.max(1,ez.length));
  if(longX)each=Math.min(each,Math.max(lv==='b'?3:4,longX.km*.75));
  if(isRace)each=Math.min(each,Math.max(3,D.km*.4));
  ez.forEach(x=>{x.km=rh(each);if(opts.runwalk&&i<4&&x.type==='easy'){x.type='runwalk';x.run=i+1;x.walk=1;x.sets=Math.round(30/(x.run+1))}});
  if(isRace){list.forEach(x=>{if(x.date>=addD(race,-1))x.drop=true;if(QUAL.has(x.type)){x.type='strides';x.km=rh(Math.max(3,each))}});list.push({date:race,type:'race',km:D.km})}
  list.forEach(x=>{if(x.drop||x.date<from||x.date>race)return;const{drop,...rest}=x;out.push(Object.assign({id:uid(),status:'planned'},rest))});
 });
 out.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.type==='cross')-(b.type==='cross'));
 return{weeks:weeks.map(w=>({start:w.start,phase:w.phase})),workouts:out}}
function makePlan(){
 const p=S.profile,g=S.goal,old=S.plan;const bv=bestVdot(S.history,p,g);
 S.plan={level:'b',vdot:bv.vd,vdotSrc:bv.src,vdotLog:(old?.vdotLog||[]).concat([{date:today(),vd:bv.vd,src:bv.src}]),created:today(),workouts:[],weeks:[]};
 S.plan.level=levelOf();const lv=S.plan.level,D=DIST[g.dist];
 let from=S.goal.startDate&&S.goal.startDate>today()?S.goal.startDate:today();const maxW=D.base[lv]+6;if(diffD(monday(from),monday(g.raceDate))/7+1>maxW)from=addD(monday(g.raceDate),-(maxW-1)*7);
 const sk=Math.max(p.weeklyKm,lv==='b'?6:10),sl=Math.min(Math.max((p.longestKm||0)*.9,3),D.cap);
 const r=generate(from,sk,sl,{test:bv.src==='estimate',runwalk:lv==='b'&&(p.weeklyKm<8||p.activity===0||p.bmi>=30)});
 const keep=(old?.workouts||[]).filter(w=>w.date<today()&&w.status!=='planned');
 S.plan.workouts=keep.concat(r.workouts);S.plan.weeks=r.weeks;S.plan.start=from;S.undo=[];
 log(`Built a ${D.name} plan: ${r.weeks.length} weeks, ${LEVEL[lv]} level`)}
function rebuild(startKm,startLong,test,why){
 pushUndo(why);const t=today();const from=S.goal.startDate&&S.goal.startDate>t?S.goal.startDate:t;
 const keep=S.plan.workouts.filter(w=>w.date<t||(w.date===t&&w.status!=='planned'));
 const r=generate(from,startKm,startLong,{test});
 const nw=r.workouts.filter(w=>!(w.date===t&&keep.some(k=>k.date===t)));
 S.plan.workouts=keep.concat(nw);
 const past=S.plan.weeks.filter(w=>w.start<monday(t));S.plan.weeks=past.concat(r.weeks);log(why)}

/* ---------- workout helpers ---------- */
const live=x=>x.status!=='dropped'&&x.status!=='skipped';
const isRun=x=>x.type!=='cross';
const grp=t=>EASYT.has(t)?'easy':QUAL.has(t)?'q':t;
const WS=()=>S.plan?S.plan.workouts:[];
const todayW=()=>{const t=today();const l=WS().filter(w=>w.date===t&&w.status!=='dropped');return l.find(isRun)||l[0]||null};
const amToday=()=>S.checks.find(c=>c.kind==='am'&&c.date===today()&&!c.skipped);
function upcoming(n){const t=today();return WS().filter(w=>w.date>t&&w.date<=addD(t,n)&&w.status==='planned'&&isRun(w))}
function easyKm(){const l=WS().filter(w=>w.type==='easy'&&monday(w.date)===monday(today()));return l.length?rh(l.reduce((a,w)=>a+w.km,0)/l.length):5}
function adjust(w,type,reason,canPush){if(!w||!type)return;w.adj={type,reason,canPush};w.push=false}
function eff(w){if(!w||!w.adj||w.push)return w;const a=w.adj.type;
 if(a==='rest')return{...w,type:'rest'};if(a==='cross')return{...w,type:'cross',min:30};
 if(a==='easy')return{...w,type:'easy',km:Math.min(w.km||5,easyKm())};if(a==='short')return{...w,km:rh((w.km||5)*.8)};return w}
const TITLE={easy:'Relaxed run',recovery:'Very gentle run',long:'Long run',tempo:'Comfortably hard run',interval:'Fast repeats with rests',sharpen:'Short fast repeats',strides:'Relaxed run + speed bursts',hills:'Uphill repeats',fartlek:'Run with gentle speed-ups',mp:'Race-pace practice',runwalk:'Run/walk',cross:'Other exercise (optional)',race:'Race day',test:'Fitness check run',rest:'Rest day'};
const FEEL={easy:'You could chat in full sentences.',recovery:'Easier than easy. Barely trying.',long:'Relaxed. Slow down if you can’t talk.',tempo:'You can say a few words at a time, but not chat.',interval:'Hard: you can’t talk, but you could do one more.',sharpen:'Quick and strong, not all-out.',strides:'Quick and smooth, not a sprint.',hills:'Strong effort going up; easy coming down.',fartlek:'Speed-ups make you breathe harder; the rest is relaxed.',mp:'Steady and controlled: the pace you’ll hold on race day.',runwalk:'Running parts: relaxed, could chat.',cross:'Moderate. You can talk.',race:'Controlled at first, then give what you have.',test:'Hard, but steady the whole way.',rest:'Enjoy it.'};
const WHY={easy:'Builds your base fitness and helps you recover. Most of your running should feel like this.',recovery:'Gets blood moving to help your legs recover.',long:'Teaches your body to keep going for longer. The most important run of the week.',tempo:'Teaches your body to hold a faster speed for longer.',interval:'Raises your top speed so race pace feels easier.',sharpen:'Keeps you sharp while you rest up before the race.',strides:'Keeps your legs quick without tiring you out.',hills:'Builds leg strength and good form with less pounding.',fartlek:'A gentle first step into faster running.',mp:'Practises the exact pace you’ll race at.',runwalk:'Builds running fitness safely. Walk breaks are part of the plan, not a failure.',cross:'Adds fitness without the pounding of running.',race:'Everything you’ve trained for.',test:'Gives the app a real measure of your fitness, so your paces fit you.',rest:'Rest is when your body gets stronger. Sleep well, eat well, maybe walk or stretch.'};
function describe(e){const P=paces(),t=e.type,km=e.km;const pr=(a,b)=>`${fmtP(Math.min(a,b))} to ${fmtP(Math.max(a,b))} per km`;
 let what='',pace='',big=`${fmtKm(km||0)}<small>km</small>`;
 switch(t){
  case 'easy':what=`Run ${fmtKm(km)} km at a relaxed pace.`+(S.plan.level==='b'?' Walk breaks are fine.':'')+(e.addStrides?' At the end, add 6 short speed bursts of about 20 seconds, walking a minute between.':'');pace=pr(P.eF,P.eS);break;
  case 'recovery':what=`Run ${fmtKm(km)} km very gently.`;pace=pr(P.eS,P.eS+30);break;
  case 'long':what=`Run ${fmtKm(km)} km slowly. It’s about time on your feet, not speed.`+(e.mpKm?` Run the last ${e.mpKm} km at your race pace (${fmtP(P.m)} per km).`:'')+(km>=14?' Take water.':'')+(S.plan.level==='b'?' Walk breaks are fine.':'');pace=pr(P.eF+10,P.eS+15);break;
  case 'tempo':what=`Jog 10 min slowly to warm up. Then run ${e.min} min at a comfortably hard pace. Finish with 10 min slow jogging.`;pace=pr(P.t-5,P.t+5);break;
  case 'interval':case 'sharpen':what=`Warm up with 10 to 15 min slow jogging. Then run ${e.reps} × ${e.repMin} min fast, with ${e.rest} min slow jogging or walking between each. Cool down with 10 min slow jogging.`;pace=pr(P.i-4,P.i+4);break;
  case 'strides':what=`Run ${fmtKm(km)} km relaxed. At the end, do 6 speed bursts of about 20 seconds: speed up smoothly, hold it, ease off. Walk 1 minute between each.`;pace=pr(P.eF,P.eS)+' for the relaxed part';break;
  case 'hills':what=`Jog 10 min to warm up. Run up a gentle hill for 45 seconds, ${e.reps} times, at a strong effort. Walk or jog back down to recover. Cool down 10 min. No hill? Use a flyover ramp, stairs or a treadmill on a slope.`;pace='By effort, not pace';break;
  case 'fartlek':what=`Run ${e.min} min relaxed. Every few minutes, speed up for 1 minute until your breathing is quicker, then go back to relaxed for 2 minutes. Do this ${e.reps} times.`;pace=`Relaxed parts ${pr(P.eF,P.eS)}`;big=`${e.min}<small>min</small>`;break;
  case 'mp':what=`Jog 2 km slowly, then run ${e.mpKm} km at your race pace, then jog 2 km.`;pace=pr(P.m-4,P.m+4)+' for the race-pace part';break;
  case 'runwalk':{const tot=(e.run+e.walk)*e.sets;what=`Run ${e.run} min, then walk ${e.walk} min. Repeat ${e.sets} times (about ${tot} min).`;pace=`Running parts ${pr(P.eF+15,P.eS+20)}`;big=`${tot}<small>min</small>`;break}
  case 'cross':what=`Optional: ${e.min||30} min of cycling, swimming, brisk walking or a light gym session.`;pace='Moderate effort';big=`${e.min||30}<small>min</small>`;break;
  case 'test':what=`Warm up 10 min slowly. Then run ${e.testKm} km as fast as you can keep steady the whole way: hard, not a sprint. Note your time and enter it when you log this run.`;pace='As fast as you can hold evenly';big=`${e.testKm}<small>km test</small>`;break;
  case 'race':what=`${DIST[S.goal.dist].name} race. Start slower than you want to; the first km should feel easy.`;pace=P.gp?`${fmtP(P.gp)} per km (your goal)`:`About ${fmtP(P.race/DIST[S.goal.dist].km)} per km (predicted)`;big=`${fmtKm(DIST[S.goal.dist].km)}<small>km</small>`;break;
  case 'rest':what='No running today.';pace='';big='Rest';break;}
 if(S.settings.byFeel||(amToday()&&amToday().hot))if(pace&&t!=='hills'&&t!=='rest')pace='Run by feel today. '+FEEL[t];
 return{title:TITLE[t],big,what,pace,feel:FEEL[t],why:WHY[t]}}
function forYou(e){const P=paces(),lv=S.plan.level,t=today();
 const am=amToday();if(am&&am.hot)return 'Hot day: go early, carry water and run by feel. A slower pace in heat is normal.';
 const rec=WS().filter(x=>x.effort&&EASYT.has(x.type)&&x.date<t).slice(-3);
 if(EASYT.has(e.type)&&rec.length>=2&&rec.every(x=>x.effort>=7))return 'Your last easy runs felt hard. Slow right down today; easy should feel easy.';
 if(e.type==='tempo')return `This is about ${Math.round((P.eF+P.eS)/2-P.t)} seconds per km faster than your relaxed runs. If it feels too hard, slow down: finishing steady matters more than the number.`;
 if(e.type==='interval'||e.type==='sharpen')return 'Run every repeat at the same speed. If the last is much slower than the first, start a little slower next time.';
 if(e.type==='long'){const prev=Math.max(0,...WS().filter(x=>x.type==='long'&&x.status==='done'&&x.id!==e.id).map(x=>x.actualKm||x.km));if(prev&&e.km>prev)return `Your longest run so far, ${fmtKm(e.km-prev)} km more than before. Start slower than you think.`;if(e.km>=14)return 'On runs this long, have a small snack or gel every 45 minutes.'}
 if(e.type==='race')return `Based on your training, about ${fmtT(P.race)} is realistic. Don’t try anything new today: same shoes, same breakfast.`;
 if(lv==='b'&&EASYT.has(e.type))return 'Walk breaks are fine whenever you need them.';
 return ''}
const TIPS=['Most runners go too fast on easy days. If you can’t chat, slow down.','Two short strength sessions a week (squats, lunges, calf raises, planks) help prevent injuries.','Sleep is training too. Aim for 7 to 9 hours, especially after long runs.','Eat a carb-rich meal a few hours before long runs, and something with protein after.','Running shoes usually last about 600 to 800 km. Note when you bought yours.','In hot or humid weather, run early or late and drink before you feel thirsty.','A little soreness the day after a hard run is normal. Sharp pain that changes how you run is not.','Warm up with 5 to 10 minutes of slow jogging before any fast running.'];
function tipOfDay(){const t=today(),ws=WS();
 if(ws.some(x=>x.date===addD(t,-1)&&x.type==='long'&&x.effort>=8))return 'Yesterday’s long run was tough. Today, sleep and food matter more than extra running.';
 const left=diffD(t,S.goal.raceDate),tw=todayW();if(left>0&&left<=28&&tw&&tw.type==='long')return 'Race is close: practise your race-day breakfast, shoes and clothes on this long run.';
 const past=ws.filter(x=>x.date<t&&x.date>=addD(t,-21)&&isRun(x)&&x.status!=='dropped');if(past.length>=6&&past.filter(x=>['done','partial','other'].includes(x.status)).length/past.length>=.8)return 'You’ve done most of your runs for three weeks. That steady habit is what makes you faster.';
 const n=diffD('2026-01-01',t);return TIPS[((n%TIPS.length)+TIPS.length)%TIPS.length]}

/* ---------- check-in decisions ---------- */
function redMsg(f){const m=[];if(f.some(x=>['chest','faint','breath','heart'].includes(x)))m.push('Chest pain, fainting, a racing heartbeat or unusual breathlessness need a doctor today. If it’s severe or doesn’t settle, call 112.');
 if(f.some(x=>['limp','swell','bone'].includes(x)))m.push('Sharp pain with limping, swelling or pain on one spot of a bone needs rest and a check by a doctor or physio.');
 if(f.includes('fever'))m.push('With a fever, rest until it’s gone, then start back with 1 to 2 easy days.');return m.join(' ')}
function decideAM(c,w){const hard=w&&HARD.has(w.type)&&w.type!=='race';
 if(c.flags.length)return{adj:'rest',msg:'Don’t train today. '+redMsg(c.flags),canPush:false,tone:'stop'};
 if(c.overall==='unwell')return{adj:'rest',msg:'Rest today. If it’s only a mild cold above the neck and you feel up to it, a short easy run is OK. With fever, chest symptoms or body aches, don’t run until you’re well.',canPush:true,tone:'warn'};
 if(c.body==='pain'&&c.score>=4)return{adj:'cross',msg:'This needs a rest day. Gentle cycling or swimming is fine only if it doesn’t hurt. If it’s still there in 2 to 3 days, see a physio.',canPush:true,tone:'warn'};
 if(c.tiredStreak)return{adj:'rest',msg:'You’ve felt tired three mornings in a row. One extra rest day now beats a forced week off later. Your next hard session becomes easy too.',canPush:true,tone:'warn'};
 if(c.body==='pain'||(c.body==='sore'&&c.side!=='both'))return{adj:hard?'easy':null,msg:'Mild niggles are common. '+(hard?'Today’s hard session is now an easy run. ':'Run easy, ')+'Check in after; if it’s worse, we’ll rest.',canPush:true,tone:'info'};
 if(c.overall==='tired'||c.sleep==='poor'){if(w&&w.type==='long')return{adj:'short',msg:'Tired or short on sleep: the long run is 20% shorter today and should be extra relaxed.',canPush:true,tone:'info'};
  return{adj:hard?'easy':null,msg:(c.sleep==='poor'?'Poor sleep happens. ':'Tired days happen. ')+(hard?'Today’s hard session is now an easy run, which keeps you on track.':'An easy run today is fine; keep it relaxed.'),canPush:true,tone:'info'}}
 if(c.body==='sore')return{adj:null,msg:'This sounds like normal muscle soreness from training. It usually eases in 1 to 3 days, and an easy run often helps.',canPush:true,tone:'ok'};
 return{adj:null,msg:c.hot?'You’re good to go. It’s hot, so run by feel and go early.':'You’re good to go.',canPush:true,tone:'ok'}}

/* ---------- rescheduling ---------- */
function problems(){const t=addD(today(),-1);const ws=WS().filter(x=>x.date>=t&&live(x)&&isRun(x));const by={};ws.forEach(x=>(by[x.date]=by[x.date]||[]).push(x));const out=[];
 Object.keys(by).sort().forEach(d=>{if(by[d].length>1)out.push(`two runs on ${fmtD(d)}`);const n=by[addD(d,1)];if(by[d].some(x=>HARD.has(eff(x).type))&&n&&n.some(x=>HARD.has(eff(x).type)))out.push(`hard days back to back (${fmtD(d)} and ${fmtD(addD(d,1))})`)});
 const L=ws.filter(x=>x.type==='long').sort((a,b)=>a.date<b.date?-1:1);for(let i=1;i<L.length;i++)if(diffD(L[i-1].date,L[i].date)<5)out.push('long runs less than 5 days apart');return out}
function tryMove(w,d,auto){const ws=WS();const before=problems();
 const occ=ws.filter(x=>x!==w&&x.date===d&&isRun(x)&&x.status!=='dropped');
 if(occ.some(x=>x.status!=='planned'&&x.status!=='skipped'))return{ok:false,why:'you already logged a run that day'};
 const live2=occ.filter(live);
 if(auto&&live2.some(x=>!EASYT.has(x.type)))return{ok:false,why:'another key session is that day'};
 if(!auto&&live2.length>1)return{ok:false,why:'that day is full'};
 const snaps=[w,...occ].map(x=>({x,s:{date:x.date,status:x.status,dropWhy:x.dropWhy,orig:x.orig,moved:x.moved}}));
 const restore=()=>snaps.forEach(o=>Object.assign(o.x,o.s));
 if(auto)live2.forEach(x=>{x.status='dropped';x.dropWhy='Replaced by a moved session'});else live2.forEach(x=>{x.date=w.date;x.moved=true});
 w.orig=w.orig||w.date;w.date=d;w.status='planned';w.moved=true;
 if(auto&&QUAL.has(w.type)&&ws.some(x=>x.type==='long'&&live(x)&&Math.abs(diffD(x.date,d))<2)){restore();return{ok:false,why:'too close to the long run'}}
 const after=problems().filter(p=>!before.includes(p));
 if(after.length){restore();return{ok:false,why:after[0]}}
 return{ok:true}}
function reschedule(w){const t=today(),T=w.type,orig=w.date;
 if(!HARD.has(T)||T==='race')return 'One missed relaxed run won’t change your race. Carry on with the plan.';
 const wkEnd=addD(monday(orig),6),cands=[];
 if(T==='long'){for(const k of [1,2]){const d=addD(orig,k);if(d>=t)cands.push(d)}}
 else{let d=addD(orig,1)>t?addD(orig,1):t;for(;d<=wkEnd;d=addD(d,1))cands.push(d)}
 for(const d of cands){if(d===t&&WS().some(x=>x.date===t&&x!==w&&isRun(x)&&x.status!=='planned'))continue;if(tryMove(w,d,true).ok)return T==='long'?`Moved your long run to ${fmtD(d)}. That week’s other runs stay as they are.`:`Moved this session to ${fmtD(d)}, with easy days around it so you recover between hard days.`}
 w.status='skipped';
 if(T==='long'){const nx=WS().find(x=>x.type==='long'&&x.date>orig&&x.status==='planned');if(nx&&nx.km>w.km){nx.km=w.km;nx.note='Kept the same length as the missed long run, so there’s no big jump.'}
  return 'There’s no safe day to move the long run this week, so it’s skipped. Don’t double up: next week’s long run stays the same length as this one.'}
 const ez=WS().find(x=>x.date>=t&&x.date<=wkEnd&&x.status==='planned'&&x.type==='easy');if(ez)ez.addStrides=true;
 return 'There’s no safe day left this week for another hard session, so it’s dropped'+(ez?`, and ${fmtD(ez.date)}’s easy run gets 6 short speed bursts instead.`:'.')+' Keeping hard days apart is what lets you recover.'}
function breakInfo(){const t=today(),ws=WS();if(!S.plan||t<S.plan.start||t>S.goal.raceDate)return null;
 const acts=ws.filter(x=>['done','partial','other'].includes(x.status)&&x.date<t).map(x=>x.date).sort();const last=acts.length?acts[acts.length-1]:null;
 const gap=last?diffD(last,t)-1:diffD(S.plan.start,t);const ref=(last||'start')+':'+(gap>=14?3:gap>=7?2:1);
 const missed=ws.filter(x=>x.date<t&&x.date>(last||addD(S.plan.start,-1))&&isRun(x)&&(x.status==='skipped'||x.status==='planned')).length;
 if(gap<3||missed<2||S.breakAck===ref)return null;return{gap,last,ref}}
function applyBreak(){const b=breakInfo();if(!b)return;const t=today(),ws=WS();
 const f=b.gap>=14?.65:b.gap>=7?.8:1;
 const refD=b.last||t;const wkDone=ws.filter(x=>x.date>addD(refD,-7)&&x.date<=refD&&['done','partial'].includes(x.status)).reduce((a,x)=>a+(x.actualKm||x.km||0),0);
 const wkPlan=ws.filter(x=>monday(x.date)===monday(refD)&&isRun(x)).reduce((a,x)=>a+(x.km||0),0);
 const base=Math.max(wkDone,wkPlan*.8,S.plan.level==='b'?6:10);
 const lastLong=ws.filter(x=>x.type==='long'&&x.status==='done').map(x=>x.actualKm||x.km).pop()||ws.find(x=>x.type==='long'&&x.date>=t)?.km||5;
 rebuild(base*f,lastLong*f,b.gap>=14,`Rebuilt the plan after ${b.gap} days off`);
 S.breakAck=b.ref;const wl=Math.ceil(diffD(t,S.goal.raceDate)/7),D=DIST[S.goal.dist];
 let m=b.gap<=6?'You’ll repeat your last full week’s amount, then carry on building.':b.gap<=13?'The plan steps back about a week and a half, then rebuilds.':'The plan restarts lower and adds a short fitness check run to reset your paces.';
 if(wl<D.min)m+=` Only ${wl} weeks are left before your race, which is tight for a ${D.name}. Consider a slower goal or a later race (More → Edit answers).`;
 save();msgSheet('Plan adjusted',m)}

/* ---------- Strava screenshot reading ---------- */
let tessP=null;
function loadTess(){if(window.Tesseract)return Promise.resolve();if(tessP)return tessP;tessP=new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';s.onload=res;s.onerror=()=>{tessP=null;rej(new Error('load'))};document.head.appendChild(s)});return tessP}
function parseStrava(tx){const T=String(tx).replace(/\r/g,''),o={};
 const km=T.match(/(\d{1,3}[.,]\d{1,2})\s*km\b/i);if(km)o.km=parseFloat(km[1].replace(',','.'));
 const pc=T.match(/(\d{1,2}):(\d{2})\s*\/\s*km/i);if(pc)o.pace=+pc[1]*60+ +pc[2];
 let sec=null;const hms=T.match(/\b(\d{1,2}):(\d{2}):(\d{2})\b/),hm=T.match(/\b(\d{1,2})\s*h\s*(\d{1,2})\s*m(?![a-z])/i),ms=T.match(/\b(\d{1,3})\s*m\s*(\d{1,2})\s*s\b/i);
 if(hms)sec=+hms[1]*3600+ +hms[2]*60+ +hms[3];else if(hm)sec=+hm[1]*3600+ +hm[2]*60;else if(ms)sec=+ms[1]*60+ +ms[2];
 else{const c=[...T.matchAll(/\b(\d{1,3}):(\d{2})\b(?!\s*\/)/g)].map(m=>+m[1]*60+ +m[2]).filter(x=>!o.pace||Math.abs(x-o.pace)>2);if(c.length)sec=Math.max(...c)}
 if(!sec&&o.km&&o.pace)sec=Math.round(o.km*o.pace);if(sec)o.sec=sec;
 const hr=T.match(/(\d{2,3})\s*bpm/i);if(hr)o.hr=+hr[1];
 const el=T.match(/Elev[a-z. ]*(?:Gain)?[^\d\n]*\n?\s*(\d{1,4})\s*m\b/i);if(el)o.elev=+el[1];
 const MO='jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec',mi=s=>MO.split('|').indexOf(s.slice(0,3).toLowerCase())+1;
 const d1=T.match(new RegExp(`\\b(${MO})[a-z]*\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})`,'i')),d2=T.match(new RegExp(`\\b(\\d{1,2})\\s+(${MO})[a-z]*\\.?,?\\s+(\\d{4})`,'i'));
 if(d1)o.date=`${d1[3]}-${pad(mi(d1[1]))}-${pad(+d1[2])}`;else if(d2)o.date=`${d2[3]}-${pad(mi(d2[2]))}-${pad(+d2[1])}`;return o}
async function handleShot(file){const st=$('#ocrst'),img=$('#shotimg');if(!st)return;try{img.src=URL.createObjectURL(file);img.hidden=false}catch(e){}
 st.textContent='Reading the picture on this device…';
 try{await loadTess();const res=await Promise.race([Tesseract.recognize(file,'eng',{logger:m=>{if(m.status==='recognizing text')st.textContent=`Reading… ${Math.round(m.progress*100)}%`}}),new Promise((_,r)=>setTimeout(()=>r(new Error('timeout')),90000))]);
  const o=parseStrava(res.data.text||'');let n=0;
  if(o.km){$('#rkm').value=o.km;n++}if(o.sec){$('#rh').value=Math.floor(o.sec/3600)||'';$('#rm').value=Math.floor(o.sec%3600/60);$('#rs').value=o.sec%60;n++}
  if(o.date){$('#rdate').value=o.date;n++}if(o.elev){$('#relev').value=o.elev;n++}if(o.hr){$('#rhr').value=o.hr;n++}
  st.textContent=n?`Filled ${n} value${n>1?'s':''}. Check each one against the picture, then save.`:'Couldn’t find run numbers in this picture. Type them in from the picture below.';
 }catch(e){st.textContent='Automatic reading isn’t available here. Type the numbers from the picture below; it stays on screen while you do.'}}

/* ---------- UI shell ---------- */
function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,2600)}
function sheet(html){const s=$('#sheet');s.innerHTML=`<div class="sh-in" role="dialog" aria-modal="true">${html}</div>`;s.hidden=false;const f=s.querySelector('h2');if(f){f.tabIndex=-1;f.focus()}}
function closeSheet(){$('#sheet').hidden=true;$('#sheet').innerHTML=''}
function msgSheet(title,msg,tone){const ok=!tone||tone==='ok';sheet(`${ok?'<svg class="okmark" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-15"/></svg>':''}<h2>${esc(title)}</h2>${ok?`<p>${esc(msg)}</p>`:`<div class="card ${tone}"><p style="margin:0">${esc(msg)}</p></div>`}<div class="row2"><button class="btn pri" data-a="close" style="flex:1">OK</button></div>`)}
function ask(title,msg,yes,fn){pending=fn;sheet(`<h2>${esc(title)}</h2><p>${esc(msg)}</p><div class="row2"><button class="btn pri" data-a="yes">${esc(yes)}</button><button class="btn" data-a="close">Cancel</button></div>`)}
const chips=(id,opts,cur,o={})=>`<div class="chips" data-in="${id}"${o.toggle?` data-toggle="${o.toggle}" data-when="${o.when}"`:''}${o.multi?' data-multi="1"':''}>${opts.map(([v,l])=>`<button type="button" class="chip" data-a="${o.multi?'msel':'sel'}" data-v="${esc(v)}" aria-pressed="${o.multi?String(cur||'').split(',').includes(v):cur===v}">${esc(l)}</button>`).join('')}</div><input type="hidden" id="${id}" value="${esc(cur||'')}">`;
function header(){const sub=$('#sub');if(!S.onboarded||!S.goal){sub.textContent='Your personal race plan';return}
 const D=DIST[S.goal.dist],left=diffD(today(),S.goal.raceDate);sub.textContent=`${D.name} · ${fmtD(S.goal.raceDate)} · `+(left>0?`${left} days to go`:left===0?'race day':'race done')}
function render(){header();themeIcon();const m=$('#main'),tabs=$('#tabs');document.body.classList.toggle('ob',!S.onboarded&&!locked);
 if(locked){tabs.hidden=true;m.innerHTML=viewLock();stagger(m);return}
 if(!S.onboarded){tabs.hidden=true;m.innerHTML=obStage==='preview'&&S.plan?viewPreview():viewOb();stagger(m);window.scrollTo(0,0);return}
 tabs.hidden=false;tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-current',b.dataset.v===view));
 m.innerHTML={today:viewToday,plan:viewPlan,progress:viewProgress,races:viewRaces,more:viewMore}[view]();stagger(m);drawCharts()}
function stagger(m){[...m.children].forEach((c,i)=>c.style.setProperty('--i',Math.min(i,8)))}
const SUN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
function themeIcon(){const b=$('#themebtn');if(b)b.innerHTML=document.documentElement.dataset.theme==='light'?MOON:SUN}
function ring(p,label,sub,size){p=clamp(p||0,0,1);const C=2*Math.PI*52;return `<div class="ring" style="width:${size||120}px"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="rt" cx="60" cy="60" r="52"/><circle class="rv" cx="60" cy="60" r="52" style="--c:${C.toFixed(1)};--o:${(C*(1-p)).toFixed(1)}"/></svg><div class="rl"><b>${label}</b>${sub?`<span>${sub}</span>`:''}</div></div>`}
const CH={};let chartRO=null;
function drawCharts(){if(chartRO)chartRO.disconnect();const figs=[...document.querySelectorAll('.fig[data-chart]')];if(!figs.length)return;
 const draw=()=>figs.forEach(f=>{const W=f.clientWidth,H=f.clientHeight;if(W<10)return;f.innerHTML=f.dataset.chart==='weeks'?chartWeeks(W,H):chartPace(W,H)});
 draw();if(window.ResizeObserver){let lastW=figs[0].clientWidth;chartRO=new ResizeObserver(()=>{const w=figs[0].clientWidth;if(Math.abs(w-lastW)>4){lastW=w;draw()}});figs.forEach(f=>chartRO.observe(f))}}
function niceMax(v){if(v<=0)return 10;const p=10**Math.floor(Math.log10(v));const n=v/p;return (n<=1?1:n<=2?2:n<=5?5:10)*p}
function chartWeeks(W,H){const d=CH.weeks||[];if(!d.length)return '';const L=34,R=6,T=10,B=24,iw=W-L-R,ih=H-T-B;const mx=niceMax(Math.max(...d.map(x=>Math.max(x.pl,x.dn)),1));const n=d.length,sw=iw/n,bw=Math.max(4,Math.min(28,sw*.62));
 let g='';for(let k=0;k<=2;k++){const v=mx*k/2,y=T+ih-ih*k/2;g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${y}" y2="${y}"/><text x="${L-6}" y="${y+4}" text-anchor="end">${fmtKm(v)}</text>`}
 const step=n>12||W<420&&n>7?2:1;
 d.forEach((x,i)=>{const cx=L+sw*i+sw/2,x0=cx-bw/2;const hp=ih*x.pl/mx,hd=ih*Math.min(x.dn,mx)/mx;
  g+=`<rect class="bp" x="${x0}" y="${T+ih-hp}" width="${bw}" height="${hp}" rx="4"/>`;if(hd>0)g+=`<rect class="bd ${i===n-1?'cur':''}" x="${x0}" y="${T+ih-hd}" width="${bw}" height="${hd}" rx="4" style="animation-delay:${i*40}ms"/>`;
  if(i%step===0||i===n-1)g+=`<text x="${cx}" y="${H-6}" text-anchor="middle">${x.i+1}</text>`});
 return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly distance, planned and done">${g}</svg>`}
function chartPace(W,H){const d=CH.pace||[];if(d.length<2)return '';const L=44,R=14,T=16,B=24,iw=W-L-R,ih=H-T-B;const ps=d.map(x=>x.p);let lo=Math.min(...ps),hi=Math.max(...ps);const padv=Math.max(10,(hi-lo)*.15);lo-=padv;hi+=padv;
 const t0=pd(d[0].date).getTime(),t1=Math.max(pd(d[d.length-1].date).getTime(),t0+864e5);const X=t=>L+iw*(pd(t).getTime()-t0)/(t1-t0),Y=p=>T+ih*(p-lo)/(hi-lo);
 let g=`<defs><linearGradient id="pg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--c-easy)" stop-opacity=".35"/><stop offset="1" stop-color="var(--c-easy)" stop-opacity="0"/></linearGradient></defs>`;
 [lo+padv,hi-padv].forEach(v=>{const y=Y(v);g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${y}" y2="${y}"/><text x="${L-6}" y="${y+4}" text-anchor="end">${fmtP(v)}</text>`});
 const pts=d.map(x=>[X(x.date),Y(x.p)]);const line=pts.map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join('');
 g+=`<path class="ar" d="${line}L${pts[pts.length-1][0]} ${T+ih}L${pts[0][0]} ${T+ih}Z"/><path class="ln" d="${line}"/>`;
 pts.forEach(q=>g+=`<circle class="pt" cx="${q[0]}" cy="${q[1]}" r="3.5"/>`);
 const lp=pts[pts.length-1];g+=`<text class="lbl" x="${Math.min(lp[0],W-R-4)}" y="${lp[1]-10}" text-anchor="end">${fmtP(d[d.length-1].p)} /km</text>`;
 g+=`<text x="${L}" y="${H-6}">${fmtD(d[0].date)}</text><text x="${W-R}" y="${H-6}" text-anchor="end">${fmtD(d[d.length-1].date)}</text>`;
 return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pace trend">${g}</svg>`}
/* ---------- views: lock ---------- */
function viewLock(){return `<div class="lock"><img src="icon-192.png" alt=""><h2 class="obh">Welcome back</h2><p class="sm">Enter your PIN to open your training.</p><input type="password" id="pin" inputmode="numeric" autocomplete="current-password" aria-label="PIN" style="text-align:center;font-size:24px;letter-spacing:.3em"><p class="err" id="pinerr"></p><button class="btn pri" data-a="unlock" style="width:100%">Unlock</button><p class="sm" style="margin-top:28px">Forgot your PIN? Your data can’t be recovered without it. You can restore a backup after resetting.</p><button class="btn sm" data-a="reset">Reset app</button></div>`}
/* ---------- views: onboarding ---------- */
const STEPS=['welcome','health','gender','age','body','activity','weekly','longest','history','dist','goal','date','start','days','surfaces','injuries','city','review'];
const HQ=[['heart','Has a doctor ever said you have a heart condition or high blood pressure?'],['chest','Do you get chest pain at rest, in daily life, or when exercising?'],['dizzy','Do you lose balance from dizziness, or have you fainted in the last year?'],['chronic','Do you have another long-term medical condition?'],['meds','Do you take prescribed medicine for a long-term condition?'],['joint','Do you have a bone, joint or muscle problem that exercise could make worse?']];
const ACT=[['0','Mostly sitting','Desk job, little exercise'],['1','Lightly active','Walk or gym 1 to 2 times a week'],['2','Active','Exercise 3 to 4 times a week'],['3','Very active','Exercise 5 or more times a week']];
const WEEKLY=[[0,'Not running yet'],[5,'Under 10 km a week'],[17,'10 to 25 km a week'],[37,'25 to 50 km a week'],[55,'More than 50 km a week']];
function obDefaults(){const p=S.profile||{},g=S.goal||{},sc=S.sched||{};return{health:{...(p.health||{})},gender:p.gender||'',age:p.age||'',heightCm:p.heightCm||'',weightKg:p.weightKg||'',activity:p.activity??null,weeklyKm:p.weeklyKm??null,longestKm:p.longestKm??'',hasRaced:S.history.length?'yes':null,history:JSON.parse(JSON.stringify(S.history||[])),dist:g.dist||null,goalType:g.goalType||'finish',goalSec:g.goalSec||null,raceDate:g.raceDate||'',raceId:g.raceId||null,startDate:g.startDate||'',days:sc.days?sc.days.slice():[false,true,false,true,false,false,true],longDay:sc.longDay??6,surfaces:p.surfaces||['road'],injuries:p.injuries||['none'],city:p.city||''}}
function startOb(step){ob=obDefaults();obStep=step?STEPS.indexOf(step):0;obStage='';S.onboarded=false;render()}
const obOpt=(k,v,label,sub)=>`<button type="button" class="opt" data-a="pick" data-k="${k}" data-v="${esc(v)}" aria-pressed="${String(ob[k])===String(v)}"><b>${esc(label)}</b>${sub?`<span>${esc(sub)}</span>`:''}</button>`;
const obChip=(k,v,label,multi)=>`<button type="button" class="chip" data-a="${multi?'tog':'pick'}" data-k="${k}" data-v="${esc(v)}" aria-pressed="${multi?(ob[k]||[]).includes(v):String(ob[k])===String(v)}">${esc(label)}</button>`;
function bmiText(){const h=ob.heightCm/100,w=ob.weightKg;if(!h||!w)return '';const b=w/(h*h);const note=b<18.5?'below the usual range':b<25?'in the usual range':b<30?'a little above the usual range':'above the usual range, so the plan builds a bit more slowly with walk breaks early on';return `BMI ${b.toFixed(1)}: ${note}. This only changes how quickly your running builds up.`}
function goalInfo(){const D=DIST[ob.dist];if(!D)return '';const bv=bestVdot(ob.history,ob,null);let s='';
 if(ob.goalType!=='finish'&&ob.goalSec){s+=`That’s ${fmtT(ob.goalSec)} for the race, or ${fmtP(ob.goalSec/D.km)} per km. `;
  if(bv.src==='race'){const r=vdotOf(D.km,ob.goalSec)/bv.vd;const pr=predict(bv.vd,D.km);s+=`Your past races suggest about ${fmtT(pr)} right now. `+(r<=1?'This goal is within reach.':r<=1.05?'A stretch, but realistic with good training.':r<=1.1?'Ambitious: it needs a big improvement.':`Very ambitious. A safer goal would be around ${fmtT(pr*.97)}.`)}}
 else if(bv.src==='race')s+=`Your past races suggest about ${fmtT(predict(bv.vd,D.km))} for this distance right now.`;return s}
function viewOb(){const id=STEPS[obStep],D=DIST[ob.dist];let h='',t='';
 switch(id){
  case 'welcome':t='Let’s build your race plan';h=`<p>About 2 minutes of questions, one at a time. Your answers stay on this device.</p><p class="sm">This app gives general training guidance, not medical advice.</p>`;break;
  case 'health':t='A quick safety check';h=`<p class="sm">Based on the PAR-Q+ questionnaire that trainers use.</p>`+HQ.map(([k,q])=>`<p style="margin:14px 0 4px;font-weight:600">${esc(q)}</p><div class="chips">${obChip2('health',k,'no','No')}${obChip2('health',k,'yes','Yes')}</div>`).join('')+(Object.values(ob.health).includes('yes')?`<div class="card warn"><p style="margin:0">Please check with a doctor before starting hard training. Your plan will start gently, with no hard sessions in the first two weeks.</p></div>`:'');break;
  case 'gender':t='Your gender';h=`<div class="chips">${['Male','Female','Non-binary','Prefer not to say'].map(g=>obChip('gender',g,g)).join('')}</div><p class="sm">Used only for small adjustments to pace predictions.</p>`;break;
  case 'age':t='Your age';h=`<input type="number" id="ob-age" inputmode="numeric" min="16" max="85" value="${esc(ob.age)}" aria-label="Age in years"><p class="sm">Older runners get a little more recovery time.</p>`;break;
  case 'body':t='Height and weight';h=`<div class="tri" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><label class="f" for="ob-h">Height (cm)</label><input type="number" id="ob-h" inputmode="decimal" value="${esc(ob.heightCm)}"></div><div><label class="f" for="ob-w">Weight (kg)</label><input type="number" id="ob-w" inputmode="decimal" value="${esc(ob.weightKg)}"></div></div><p id="bmi">${esc(bmiText())}</p>`;break;
  case 'activity':t='How active are you now?';h=ACT.map(([v,l,s])=>obOpt('activity',+v,l,s)).join('');break;
  case 'weekly':t='How much do you run now?';h=WEEKLY.map(([v,l])=>obOpt('weeklyKm',v,l)).join('');break;
  case 'longest':t='Your longest run in the last month';h=`<div class="chips">${[0,3,5,10,15,21].map(v=>obChip('longestKm',v,v?v+' km':'None')).join('')}</div><label class="f" for="ob-long">Or type it (km)</label><input type="number" id="ob-long" inputmode="decimal" value="${esc(ob.longestKm)}">`;break;
  case 'history':t='Have you run any races before?';h=`<div class="chips">${obChip('hasRaced','yes','Yes')}${obChip('hasRaced','no','Not yet')}</div>`+(ob.hasRaced==='yes'?`<p>Add each race you remember: distance, time, event and date. Your most recent hard race sets your training paces.</p>${histTable(ob.history,'obdelrun')}<button class="btn" data-a="obrun">Add a race or timed run</button><p class="sm">You can type it in or import a Strava screenshot.</p>`:'');break;
  case 'dist':t='Which race are you training for?';h=Object.entries(DIST).map(([k,d])=>obOpt('dist',k,d.name,`${fmtKm(d.km)} km`)).join('');break;
  case 'goal':t=`Your ${D.name} goal`;h=`<div class="chips">${obChip('goalType','finish','Just finish')}${obChip('goalType','time','Finish time')}${obChip('goalType','pace','Pace')}</div>`;
   if(ob.goalType==='time'){const s=ob.goalSec||D.tp[3];h+=`<div class="chips">${D.tp.map(x=>`<button type="button" class="chip" data-a="gpre" data-v="${x}" aria-pressed="${ob.goalSec===x}">${fmtT(x)}</button>`).join('')}</div><div class="tri"><div><label for="gh">Hours</label><input type="number" id="gh" inputmode="numeric" value="${Math.floor(s/3600)}"></div><div><label for="gm">Minutes</label><input type="number" id="gm" inputmode="numeric" value="${Math.floor(s%3600/60)}"></div><div><label for="gs">Seconds</label><input type="number" id="gs" inputmode="numeric" value="${s%60}"></div></div>`}
   if(ob.goalType==='pace'){const p=ob.goalSec?Math.round(ob.goalSec/D.km):390;h+=`<div class="chips">${[480,450,420,390,360,330,300].map(x=>`<button type="button" class="chip" data-a="ppre" data-v="${x}" aria-pressed="${p===x}">${fmtP(x)} /km</button>`).join('')}</div><div class="tri" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><label for="pm">Minutes per km</label><input type="number" id="pm" inputmode="numeric" value="${Math.floor(p/60)}"></div><div><label for="ps">Seconds</label><input type="number" id="ps" inputmode="numeric" value="${p%60}"></div></div>`}
   h+=`<p id="geq">${esc(goalInfo())}</p>`;break;
  case 'date':{if(!ob.raceDate){ob.raceDate=addD(monday(addD(today(),D.base.i*7)),6)}const wk=Math.ceil(diffD(today(),ob.raceDate)/7);const rs=S.races.filter(r=>r.date>today()&&(r.dists||[]).includes(ob.dist));
   t='When is your race?';h=`<input type="date" id="ob-date" min="${addD(today(),7)}" value="${esc(ob.raceDate)}" aria-label="Race date">`+(rs.length?`<p class="sm">From your saved races:</p><div class="chips">${rs.map(r=>`<button type="button" class="chip" data-a="obrace" data-v="${r.id}" aria-pressed="${ob.raceId===r.id}">${esc(r.name)} · ${fmtD(r.date)}</button>`).join('')}</div>`:'')+`<p>${wk} weeks from now.</p>`;
   if(wk<D.min)h+=`<div class="card warn"><p style="margin:0">That’s only ${wk} weeks. You can still finish, but there’s little time to build up, so the plan will be shorter and gentler.</p></div>`;
   if(ob.dist==='42'&&(ob.weeklyKm??0)<10&&wk<16)h+=`<div class="card warn"><p style="margin:0">With little running right now, a marathon in ${wk} weeks is a big jump. A half marathon first is safer.</p><button class="btn sm" data-a="todist" data-v="21" style="margin-top:8px">Switch to half marathon</button></div>`;break}
  case 'start':{const rec=recoverInfo(ob.history);if(!ob.startDate)ob.startDate=rec&&rec.until>today()?rec.until:today();const nm=addD(monday(today()),7);const wk=Math.ceil(diffD(ob.startDate,ob.raceDate)/7);
   t='When do you want to start?';h=(rec&&rec.until>today()?`<div class="card warn"><p style="margin:0">You ran a ${fmtKm(rec.km)} km race on ${fmtD(rec.date)}. Most runners need about ${rec.days} days of rest and easy walking or jogging after that before structured training. Suggested start: <b>${fmtD(rec.until)}</b>.</p></div>`:'')+`<div class="chips">${obChip('startDate',today(),'Today')}${obChip('startDate',nm,'Next Monday')}${rec&&rec.until>today()?obChip('startDate',rec.until,'After recovery'):''}</div><label class="f" for="ob-start">Or pick a date</label><input type="date" id="ob-start" min="${today()}" max="${addD(ob.raceDate,-14)}" value="${esc(ob.startDate)}"><p>${wk} weeks of training before your race.</p>`+(wk<DIST[ob.dist].min?`<div class="card warn"><p style="margin:0">That leaves only ${wk} weeks, which is tight for a ${DIST[ob.dist].name}. The plan will be shorter and gentler.</p></div>`:'');break}
  case 'days':t='Which days can you train?';h=`<div class="chips">${DN.map((d,i)=>`<button type="button" class="chip" data-a="obday" data-v="${i}" aria-pressed="${!!ob.days[i]}">${d}</button>`).join('')}</div><p class="sm">Pick 3 to 6 days. ${ob.days.filter(Boolean).length} chosen.</p><p style="font-weight:600;margin:16px 0 4px">Long run day</p><div class="chips">${DN.map((d,i)=>ob.days[i]?obChip('longDay',i,d):'').join('')}</div><p class="sm">Weekends work well because long runs take longer.</p>`;break;
  case 'surfaces':t='Where do you usually run?';h=`<div class="chips">${['road','track','treadmill','trail'].map(s=>obChip('surfaces',s,s[0].toUpperCase()+s.slice(1),true)).join('')}</div>`;break;
  case 'injuries':t='Any injuries in the last 6 months?';h=`<div class="chips">${['none','knee','shin','ankle/foot','hip','back','other'].map(s=>obChip('injuries',s,s==='none'?'None':s[0].toUpperCase()+s.slice(1),true)).join('')}</div><p class="sm">Past injuries make the plan build a little more slowly.</p>`;break;
  case 'city':t='Your city';h=`<input type="text" id="ob-city" value="${esc(ob.city)}" placeholder="e.g. Pune" aria-label="City"><p class="sm">Used to show races near you in your race list. Stored only on this device.</p>`;break;
  case 'review':{t='Check your answers';const w=WEEKLY.find(x=>x[0]===ob.weeklyKm);h=`<table><tbody>${[['Race',`${D.name} on ${fmtD(ob.raceDate)}`],['Start',fmtD(ob.startDate)+(ob.startDate===today()?' (today)':'')],['Goal',ob.goalType==='finish'?'Just finish':`${fmtT(ob.goalSec)} (${fmtP(ob.goalSec/D.km)} per km)`],['Training days',ob.days.map((x,i)=>x?DN[i]:'').filter(Boolean).join(', ')+`; long run ${DN[ob.longDay]}`],['Running now',w?w[1]:''],['Longest recent run',`${ob.longestKm||0} km`],['Past races',ob.history.length?ob.history.length+' logged':'None'],['Body',`${ob.age} years, ${ob.heightCm} cm, ${ob.weightKg} kg`],['Health check',Object.values(ob.health).includes('yes')?'Start gently; see a doctor first':'All clear']].map(([k,v])=>`<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`;break}}
 const last=obStep===STEPS.length-1;
 return `<div class="prog"><i style="width:${Math.round(obStep/(STEPS.length-1)*100)}%"></i></div><h2 class="obh">${esc(t)}</h2>${h}<p class="err" id="oberr"></p><div class="nav2">${obStep>0?'<button class="btn" data-a="obback">Back</button>':'<span></span>'}<button class="btn pri" data-a="${last?'obfinish':'obnext'}">${last?'Build my plan':obStep===0?'Start':'Next'}</button></div>`}
const obChip2=(k,sub,v,label)=>`<button type="button" class="chip" data-a="pick2" data-k="${k}" data-s="${sub}" data-v="${v}" aria-pressed="${ob[k][sub]===v}">${label}</button>`;
function obRead(){const id=STEPS[obStep];
 if(id==='age')ob.age=num('ob-age')||'';
 if(id==='body'){ob.heightCm=num('ob-h')||'';ob.weightKg=num('ob-w')||''}
 if(id==='longest'&&val('ob-long')!=='')ob.longestKm=num('ob-long');
 if(id==='goal'){const D=DIST[ob.dist];if(ob.goalType==='time')ob.goalSec=(num('gh')||0)*3600+(num('gm')||0)*60+(num('gs')||0);else if(ob.goalType==='pace')ob.goalSec=Math.round(((num('pm')||0)*60+(num('ps')||0))*D.km);else ob.goalSec=null}
 if(id==='date')ob.raceDate=val('ob-date');
 if(id==='start')ob.startDate=val('ob-start');
 if(id==='city')ob.city=val('ob-city')}
function obValid(){const id=STEPS[obStep];
 switch(id){case 'health':return HQ.every(([k])=>ob.health[k])?'':'Please answer each question.';
  case 'gender':return ob.gender?'':'Pick one option.';
  case 'age':return ob.age>=16&&ob.age<=85?'':'Enter an age between 16 and 85.';
  case 'body':return ob.heightCm>=120&&ob.heightCm<=230&&ob.weightKg>=30&&ob.weightKg<=250?'':'Enter height in cm and weight in kg.';
  case 'activity':return ob.activity!==null?'':'Pick one option.';
  case 'weekly':return ob.weeklyKm!==null?'':'Pick one option.';
  case 'longest':return ob.longestKm!==''&&ob.longestKm>=0&&ob.longestKm<=60?'':'Pick or type your longest run.';
  case 'history':return ob.hasRaced?'':'Pick yes or not yet.';
  case 'dist':return ob.dist?'':'Pick a race distance.';
  case 'goal':if(ob.goalType==='finish')return '';if(!(ob.goalSec>0))return 'Enter your goal.';return vdotOf(DIST[ob.dist].km,ob.goalSec)>85?'That’s faster than world-class runners. Check the numbers.':'';
  case 'date':return ob.raceDate&&diffD(today(),ob.raceDate)>=7?'':'Pick a date at least a week away.';
  case 'start':return ob.startDate>=today()&&diffD(ob.startDate,ob.raceDate)>=14?'':'Pick a start date from today up to 2 weeks before the race.';
  case 'days':{const n=ob.days.filter(Boolean).length;return n<3||n>6?'Pick 3 to 6 days.':ob.days[ob.longDay]?'':'Pick your long run day.'}
  case 'surfaces':return ob.surfaces.length?'':'Pick at least one.';
  case 'injuries':return ob.injuries.length?'':'Pick None or the injured area.'}return ''}
function finishOb(){const o=ob,bmi=o.weightKg/((o.heightCm/100)**2);
 S.profile={gender:o.gender,age:o.age,heightCm:o.heightCm,weightKg:o.weightKg,bmi:Math.round(bmi*10)/10,activity:o.activity,weeklyKm:o.weeklyKm,longestKm:o.longestKm,surfaces:o.surfaces,injuries:o.injuries,city:o.city,health:o.health,gentle:Object.values(o.health).includes('yes')};
 S.history=o.history;S.goal={dist:o.dist,goalType:o.goalType,goalSec:o.goalType==='finish'?null:o.goalSec,raceDate:o.raceDate,raceId:o.raceId,startDate:o.startDate,startWhy:(recoverInfo(o.history)?.until||'')===o.startDate?'recovery':''};S.sched={days:o.days,longDay:o.longDay};
 makePlan();obStage='preview';save();render()}
function viewPreview(){const p=S.plan,D=DIST[S.goal.dist],P=paces();const ws=p.workouts.filter(w=>w.date>=today());
 const wk={};ws.forEach(w=>{if(isRun(w)){const m=monday(w.date);wk[m]=(wk[m]||0)+w.km}});const peak=Math.max(0,...Object.values(wk));const longest=Math.max(0,...ws.filter(w=>w.type==='long').map(w=>w.km));
 const why={b:'You’re building up from little or no running, so the plan starts gently with mostly relaxed running.',i:'You already run regularly, so the plan adds one harder session a week to make you faster.',a:'You run a lot already, so the plan includes harder sessions and more distance.'}[p.level];
 const first=ws.filter(w=>w.date<addD(p.start,14)&&w.date>=p.start);
 return `<h2 class="obh">Your ${esc(D.name)} plan</h2><p><b>${LEVEL[p.level]} level.</b> ${why}</p><div class="kv"><div><b>${p.weeks.length}</b><span>weeks</span></div><div><b>${fmtKm(peak)} km</b><span>biggest week</span></div><div><b>${fmtKm(longest)} km</b><span>longest run</span></div><div><b>${fmtT(P.race)}</b><span>predicted finish now</span></div></div>
 <p class="sm">${p.vdotSrc==='race'?'Paces come from your past races.':'With no recent race, paces are a careful estimate. A fitness check run in week 3 will fine-tune them.'} The prediction improves as you train.</p>
 ${p.start>today()?`<div class="card"><p style="margin:0">Your plan starts ${fmtD(p.start)}. Until then, run easy 2 to 3 times a week.</p></div>`:''}
 <h3 style="margin-top:18px">First two weeks</h3><div class="list">${first.map(wrow).join('')}</div>
 <div class="nav2"><button class="btn" data-a="obedit">Change answers</button><button class="btn pri" data-a="start">Start my plan</button></div>`}

/* ---------- views: today ---------- */
function wrow(w){const e=eff(w),d=describe(e);const done=['done','partial','other'].includes(w.status);const stW={done:'Done',partial:'Part done',other:'Did something else',skipped:'Skipped',dropped:'Dropped'}[w.status]||(w.date<today()?'Not logged':'');
 return `<button class="wrow t-${grp(e.type)} ${done?'d':''} ${w.status==='skipped'||w.status==='dropped'?'x':''}" data-a="openw" data-id="${w.id}"><span class="wd">${DN[dow(w.date)]} ${pd(w.date).getDate()}</span><span class="dot"></span><span class="wt">${d.title}${w.moved?'<i>moved</i>':''}${w.adj&&!w.push?'<i>adjusted</i>':''}</span><span class="wk">${d.big.replace(/<small>/,' ').replace('</small>','')}</span><span class="ws">${stW}</span></button>`}
const CHECK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function bib(w,label){const t=today();label=label||'Today · '+fmtD(t);
 if(!w)return `<section class="wcard t-rest"><div class="wc-top"><span class="pill">${esc(label)}</span></div><p class="wc-type"><i></i>Rest day</p><p class="wc-big">Rest</p><dl class="lines"><dt>Why</dt><dd>${WHY.rest}</dd></dl></section>`;
 const e=eff(w),d=describe(e),fy=forYou(e);const wk=S.plan.weeks.findIndex(x=>x.start===monday(w.date));
 let adj='';if(w.adj){adj=`<div class="adj ${w.adj.canPush?'':'stop'}"><p style="margin:0"><b>${w.push?'You chose the original workout.':'Adjusted today.'}</b> ${esc(w.adj.reason)}</p>`+(w.adj.canPush&&w.status==='planned'?`<div class="row2"><button class="btn sm ${!w.push?'on':''}" data-a="usadj" data-id="${w.id}">Use adjusted plan</button><button class="btn sm ${w.push?'on':''}" data-a="push" data-id="${w.id}">Do the original</button></div>`:(!w.adj.canPush?'<p class="sm" style="margin:6px 0 0">The original workout is switched off for safety today.</p>':''))+'</div>'}
 const st=w.status;let foot='';
 if(['done','partial','other'].includes(st))foot=`<div class="done">${CHECK}<span>${st==='other'?'Did something else'+(w.otherWhat?': '+esc(w.otherWhat):''):(st==='partial'?'Part done':'Done')+` · ${fmtKm(w.actualKm||e.km||0)} km`+(w.sec?' in '+fmtT(w.sec):'')}${w.effort?' · felt '+(['','','','easy','','just right','','hard','','very hard'][w.effort]||''):''}</span></div><div class="row2"><button class="btn sm" data-a="unmark" data-id="${w.id}">Change</button></div>`;
 else if(st==='skipped')foot=`<div class="adj">Skipped.</div><div class="row2"><button class="btn sm" data-a="unmark" data-id="${w.id}">Undo</button></div>`;
 else foot=`<div class="acts"><button class="btn pri" data-a="mark" data-v="done" data-id="${w.id}">${CHECK} Done</button><button class="btn" data-a="mark" data-v="partial" data-id="${w.id}">Partly done</button><button class="btn" data-a="mark" data-v="other" data-id="${w.id}">Something else</button><button class="btn" data-a="mark" data-v="skipped" data-id="${w.id}" style="grid-column:1/-1">Skipped</button></div>`;
 return `<section class="wcard t-${grp(e.type)}"><div class="wc-top"><span class="pill">${esc(label)}</span>${wk>-1?`<span class="pill ghost">Week ${wk+1} of ${S.plan.weeks.length}</span>`:''}</div><p class="wc-type"><i></i>${d.title}</p><p class="wc-big">${d.big}</p>${adj}<dl class="lines"><dt>What</dt><dd>${d.what}</dd>${d.pace?`<dt>How fast</dt><dd>${d.pace}</dd>`:''}<dt>Feel</dt><dd>${d.feel}</dd><dt>Why</dt><dd>${d.why}</dd>${fy?`<dt>For you</dt><dd>${esc(fy)}</dd>`:''}${w.note?`<dt>Note</dt><dd>${esc(w.note)}</dd>`:''}</dl>${foot}</section>`}
function amCard(){const t=today(),c=S.checks.find(x=>x.kind==='am'&&x.date===t);
 if(c)return c.skipped?'':`<section class="card ${c.tone==='stop'?'stop':c.tone==='warn'?'warn':'ok'}"><p style="margin:0"><b>Morning check:</b> ${esc(c.msg)}</p></section>`;
 return `<section class="card"><h2>How are you this morning?</h2>${chips('am-o',[['great','Great'],['ok','OK'],['tired','Tired'],['unwell','Unwell']],'')}<p style="margin:4px 0;font-weight:600">Sleep</p>${chips('am-s',[['good','Good'],['poor','Poor']],'')}<p style="margin:4px 0;font-weight:600">Any soreness or pain?</p>${chips('am-b',[['none','None'],['sore','Sore'],['pain','Pain']],'',{toggle:'am-hurt',when:'sore,pain'})}
 <div id="am-hurt" hidden><p class="sm">Where?</p>${chips('am-a',AREAS.map(a=>[a,a]),'',{multi:true})}<p class="sm">Which side?</p>${chips('am-side',[['both','Both sides'],['left','Left'],['right','Right'],['middle','Middle']],'')}<label class="sm" for="am-sc">How bad, 1 to 10: <b id="am-scv">2</b></label><input type="range" id="am-sc" min="1" max="10" value="2" style="width:100%"></div>
 <details class="flags"><summary>Warning signs (chest pain, dizziness, fever…)</summary>${chips('am-f',Object.entries(FLAGS),'',{multi:true})}</details>${chips('am-hot',[['1','It’s hot or humid today']],'',{multi:true})}
 <div class="row2"><button class="btn pri" data-a="amsave">Save</button><button class="btn" data-a="amskip">Skip today</button></div></section>`}
function pendingCard(){const t=today();const l=WS().filter(w=>w.date<t&&w.status==='planned'&&isRun(w));
 WS().filter(w=>w.date<t&&w.status==='planned'&&!isRun(w)).forEach(w=>w.status='skipped');
 if(!l.length)return '';return `<section class="card warn"><h2>Did you do these?</h2>${l.slice(-6).map(w=>{const d=describe(eff(w));return `<div style="padding:8px 0;border-bottom:1px solid rgba(0,0,0,.08)"><b>${fmtD(w.date)}:</b> ${d.title}, ${d.big.replace(/<small>/,' ').replace('</small>','')}<div class="row2"><button class="btn sm" data-a="mark" data-v="done" data-id="${w.id}">Done</button><button class="btn sm" data-a="mark" data-v="partial" data-id="${w.id}">Partly</button><button class="btn sm" data-a="mark" data-v="other" data-id="${w.id}">Something else</button><button class="btn sm" data-a="mark" data-v="skipped" data-id="${w.id}">Skipped</button></div></div>`}).join('')}</section>`}
function breakCard(){const b=breakInfo();if(!b)return '';return `<section class="card warn"><h2>${b.gap} days without training</h2><p>That’s fine; life happens. Jumping straight back into the plan isn’t safe, so let the app adjust the coming weeks. Your race date stays the same.</p><div class="row2"><button class="btn pri" data-a="brk">Adjust my plan</button><button class="btn" data-a="brkno">Not now</button></div></section>`}
function remindCards(){const t=today();return S.races.filter(r=>(r.regBy&&r.regBy>=t&&diffD(t,r.regBy)<=7)||(r.date>=t&&diffD(t,r.date)<=14)).map(r=>`<section class="card"><p style="margin:0"><b>${esc(r.name)}</b>: ${r.regBy&&r.regBy>=t&&diffD(t,r.regBy)<=7?`registration closes ${fmtD(r.regBy)}.`:`race on ${fmtD(r.date)}, ${diffD(t,r.date)} days away.`} ${/^https?:\/\//.test(r.url||'')?`<a href="${esc(r.url)}" target="_blank" rel="noopener">Open link</a>`:''}</p></section>`).join('')}
function backupCard(){const logged=WS().filter(w=>['done','partial','other'].includes(w.status)).length;const last=S.lastBackup;if(logged<3||(last&&diffD(last,today())<7))return '';return `<section class="card"><p style="margin:0"><b>Back up your training.</b> ${last?`Last backup was ${diffD(last,today())} days ago.`:'You haven’t saved a backup yet.'} It takes a few seconds.</p><div class="row2"><button class="btn sm" data-a="gobackup">Back up now</button></div></section>`}
function weekStrip(){const m=monday(today());return `<div class="strip" aria-label="This week">${DN.map((d,i)=>{const dt=addD(m,i);const l=WS().filter(w=>w.date===dt&&w.status!=='dropped');const w=l.find(isRun)||l[0];const e=w?eff(w):null;const ok=w&&['done','partial','other'].includes(w.status);
 return `<button class="day t-${e?grp(e.type):'rest'} ${dt===today()?'now':''} ${ok?'ok':''} ${w&&w.status==='skipped'?'skip':''}" ${w?`data-a="openw" data-id="${w.id}"`:''} aria-label="${fmtD(dt)}${e?': '+TITLE[e.type]:': rest'}${ok?', done':''}"><span class="dn">${d}</span><span class="dd">${pd(dt).getDate()}</span><span class="bar"><i></i></span><small>${e&&e.km&&e.type!=='rest'&&e.type!=='cross'?fmtKm(e.km)+' km':e&&e.type==='cross'?'opt.':''}</small></button>`}).join('')}</div>`}
function weekHero(){const t=today(),m=monday(t);const l=WS().filter(w=>monday(w.date)===m&&isRun(w)&&w.status!=='dropped');const pl=l.reduce((a,w)=>a+(eff(w).km||0),0);const dn=l.filter(w=>['done','partial'].includes(w.status)).reduce((a,w)=>a+(w.actualKm||w.km||0),0);const left=diffD(t,S.goal.raceDate);const runs=l.filter(w=>['done','partial','other'].includes(w.status)).length;
 return `<section class="hero">${ring(pl?dn/pl:0,fmtKm(dn),`of ${fmtKm(pl)} km`,124)}<div class="hs"><div><b>${left}</b><span>days to your ${esc(DIST[S.goal.dist].name.toLowerCase())}</span></div><div><b>${runs} / ${l.length}</b><span>runs done this week</span></div></div></section>`}
function viewToday(){const t=today(),p=S.plan,g=S.goal;let h='';
 if(t<p.start)return `<section class="hero">${ring(0,diffD(t,p.start),'days to start',124)}<div class="hs"><div><b>${fmtD(p.start)}</b><span>plan starts</span></div><div><b>${diffD(t,g.raceDate)}</b><span>days to your ${esc(DIST[g.dist].name.toLowerCase())}</span></div></div></section><section class="card"><h2>${g.startWhy==='recovery'?'Recovery time':'Before you start'}</h2><p>${g.startWhy==='recovery'?'Rest, walk, sleep well and eat well. If your legs feel fine after the first week, a few short, very easy 20 to 30 minute jogs are OK. Stop if anything hurts.':'Run easy 2 to 3 times a week, about 30 minutes each, so you start fresh.'}</p><div class="row2"><button class="btn sm" data-a="editstart">Change start date</button></div></section>`+(()=>{const f=WS().find(w=>w.date>=p.start&&isRun(w));return f?bib(f,'First run · '+fmtD(f.date)):''})();
 if(t>g.raceDate){const r=WS().find(w=>w.type==='race');return `<section class="card ok"><h2>Your race is done</h2><p>${r&&r.sec?`You finished in ${fmtT(r.sec)}. `:'Log your result from the Plan tab. '}Take at least a week of easy running or rest to recover.</p><button class="btn pri" data-a="newgoal">Plan my next race</button></section>`}
 h+=weekHero()+amCard()+pendingCard()+breakCard()+remindCards()+backupCard();
 h+=bib(todayW())+weekStrip();
 h+=`<section class="card"><p style="margin:0"><b>Tip</b> · ${esc(tipOfDay())}</p></section>`;
 const nx=WS().filter(w=>w.date>t&&w.status==='planned').slice(0,4);if(nx.length)h+=`<h3>Coming up</h3><div class="list">${nx.map(wrow).join('')}</div>`;
 return h}
/* ---------- views: plan ---------- */
function viewPlan(){const p=S.plan,P=paces(),D=DIST[S.goal.dist],t=today();
 let h=`<section class="card"><h2>${esc(D.name)} plan · ${LEVEL[p.level]}</h2><p class="sm">Your training paces, worked out from ${p.vdotSrc==='race'?'your race results':'your answers (a careful estimate)'}:</p><div class="scroll"><table><thead><tr><th>Run type</th><th>How it feels</th><th class="n">Pace per km</th></tr></thead><tbody>
 <tr><td>Relaxed run</td><td>Chatty</td><td class="n">${fmtP(P.eF)} to ${fmtP(P.eS)}</td></tr><tr><td>Comfortably hard</td><td>A few words</td><td class="n">${fmtP(P.t)}</td></tr><tr><td>Fast repeats</td><td>Can’t talk</td><td class="n">${fmtP(P.i)}</td></tr><tr><td>Race pace now</td><td>Steady, controlled</td><td class="n">${fmtP(P.race/D.km)}</td></tr>${P.gp?`<tr><td>Goal race pace</td><td>Where you’re heading</td><td class="n">${fmtP(P.gp)}</td></tr>`:''}</tbody></table></div><p class="sm">Predicted ${esc(D.name)} finish now: <b>${fmtT(P.race)}</b>. Tap any workout to see it, move it or log it.</p></section>`;
 p.weeks.forEach((wk,i)=>{const ws=WS().filter(w=>monday(w.date)===wk.start);const km=ws.filter(w=>isRun(w)&&w.status!=='dropped').reduce((a,w)=>a+(eff(w).km||0),0);const cur=monday(t)===wk.start;
  h+=`<details class="wk" ${cur?'open':''}><summary>Week ${i+1} · ${esc(wk.phase)}${cur?' (this week)':''}<span>${fmtD(wk.start)} · ${fmtKm(km)} km${ws.some(w=>w.type==='race')?' incl. race':''}</span></summary>${ws.map(wrow).join('')||'<p class="sm">Rest week.</p>'}</details>`});
 return h}
function openW(id){const w=WS().find(x=>x.id===id);if(!w)return;const t=today();let mv='';
 if(w.status==='planned'&&w.date>=t&&w.type!=='race'){const m=monday(w.date);const ds2=[0,1,2,3,4,5,6].map(i=>addD(m,i)).filter(d=>d>=t&&d!==w.date);
  if(ds2.length)mv=`<p style="font-weight:600;margin:12px 0 4px">Move to another day this week</p><div class="chips">${ds2.map(d=>`<button class="chip" data-a="mv" data-id="${w.id}" data-v="${d}">${fmtD(d)}</button>`).join('')}</div><p class="sm">If that day has a run, the two swap. Moves that put hard days back to back are blocked.</p>`}
 let logb='';if(w.status==='planned'&&w.date<=t)logb='';else if(w.status==='planned')logb=`<div class="row2"><button class="btn sm" data-a="mark" data-v="skipped" data-id="${w.id}">I’ll skip this one</button></div>`;
 sheet(bib(w,fmtD(w.date))+mv+logb+(w.moved&&w.orig?`<p class="sm">Moved from ${fmtD(w.orig)}.</p>`:'')+(w.dropWhy?`<p class="sm">${esc(w.dropWhy)}</p>`:'')+'<button class="btn" data-a="close" style="margin-top:12px">Close</button>')}

/* ---------- logging ---------- */
const EFF={easy:3,right:5,hard:7,vhard:9};
function postSheet(id,kind){const w=WS().find(x=>x.id===id);const e=eff(w);const needT=w.type==='test'||w.type==='race';
 let h=`<h2>${kind==='other'?'What did you do instead?':kind==='partial'?'How much did you do?':'Nice. How did it go?'}</h2>`;
 if(kind==='other')h+=`<label class="f" for="p-what">Activity</label><input type="text" id="p-what" placeholder="e.g. football, gym, cycling">`;
 else h+=`<label class="f" for="p-km">Distance (km)</label><input type="number" id="p-km" inputmode="decimal" value="${kind==='done'?esc(e.type==='test'?e.testKm:e.km||''):''}">`+`<p class="f" style="margin:12px 0 4px;font-weight:600">${needT?'Your time':'Time (optional)'}</p><div class="tri"><div><label for="p-h">Hours</label><input type="number" id="p-h" inputmode="numeric"></div><div><label for="p-m">Minutes</label><input type="number" id="p-m" inputmode="numeric"></div><div><label for="p-s">Seconds</label><input type="number" id="p-s" inputmode="numeric"></div></div>`+(w.type==='test'?`<p class="sm">Enter the time for the ${e.testKm} km test part only.</p>`:'');
 h+=`<p style="font-weight:600;margin:14px 0 4px">How did it feel?</p>${chips('p-feel',[['easy','Easy'],['right','Just right'],['hard','Hard'],['vhard','Very hard']],'')}
 <p style="font-weight:600;margin:4px 0">Feeling good now?</p>${chips('p-good',[['yes','Yes'],['tired','Tired'],['hurts','Something hurts']],'',{toggle:'p-hurt',when:'hurts'})}
 <div id="p-hurt" hidden><p class="sm">Where?</p>${chips('p-a',AREAS.map(a=>[a,a]),'',{multi:true})}<p class="sm">Which side?</p>${chips('p-side',[['both','Both sides'],['left','Left'],['right','Right'],['middle','Middle']],'')}<label class="sm" for="p-sc">How bad, 1 to 10: <b id="p-scv">2</b></label><input type="range" id="p-sc" min="1" max="10" value="2" style="width:100%"><p class="sm" style="margin-top:10px">Any of these?</p>${chips('p-f',Object.entries(FLAGS),'',{multi:true})}</div>
 <label class="f" for="p-note">Note (optional)</label><input type="text" id="p-note"><p class="err" id="perr"></p><div class="row2"><button class="btn pri" data-a="postsave" data-id="${id}" data-v="${kind}">Save</button><button class="btn" data-a="close">Cancel</button></div>`;sheet(h)}
function postSave(id,kind){const w=WS().find(x=>x.id===id);const feel=val('p-feel'),good=val('p-good');
 const sec=(num('p-h')||0)*3600+(num('p-m')||0)*60+(num('p-s')||0);
 if(!feel||!good){$('#perr').textContent='Tap how it felt and how you feel now.';return}
 if((w.type==='test'||w.type==='race')&&kind==='done'&&!sec){$('#perr').textContent='Enter your time so your paces can update.';return}
 pushUndo('Logged '+TITLE[w.type]);
 const flags=val('p-f')?val('p-f').split(','):[],score=good==='hurts'?num('p-sc'):0,side=val('p-side');
 w.status=kind;w.effort=EFF[feel];if(kind!=='other'){const k=num('p-km');if(k>0)w.actualKm=k;if(sec)w.sec=sec}else w.otherWhat=val('p-what');w.logNote=val('p-note');
 S.checks.push({date:today(),kind:'post',wid:w.id,feel,good,area:val('p-a'),side,score,flags,note:val('p-note')});
 const msgs=[];let tone='ok';
 if(flags.length){upcoming(2).forEach(x=>adjust(x,'rest','You reported a warning sign after your last run. '+redMsg(flags),false));msgs.push('Stop training for now. '+redMsg(flags));tone='stop'}
 else if(good==='hurts'&&(score>=4||side!=='both')&&score>=4){upcoming(2).forEach(x=>adjust(x,'cross','You reported pain after your last run. Gentle cross-training only if it doesn’t hurt.',true));msgs.push('That needs rest. The next 2 days are now rest or gentle cross-training. If it’s still there in 2 to 3 days, see a physio.');tone='warn'}
 else if(good==='hurts'&&side==='both')msgs.push('Soreness in both legs after training is normal muscle soreness. It usually eases in 1 to 3 days, and an easy run often helps.');
 else if(good==='hurts'){const n=upcoming(1).find(x=>HARD.has(x.type));if(n)adjust(n,'easy','Tomorrow is easy because of the niggle you reported.',true);msgs.push('Mild niggles are common. '+(n?'Tomorrow’s hard session is now easy. ':'')+'If it gets worse, rest and check in.')}
 if(!flags.length&&(good==='tired'&&w.effort>=7||kind==='other'&&w.effort>=7)){const n=upcoming(1).find(x=>HARD.has(x.type));if(n&&!n.adj){adjust(n,'easy','Yesterday was hard, so today is easy.',true);msgs.push('That was hard work, so tomorrow’s hard session is now an easy run.')}}
 if(kind==='other')msgs.push(w.effort>=7?'That counts as training.':'That counts as training. Back to the plan tomorrow.');
 if(EASYT.has(w.type)&&w.effort>=7){const prev=WS().filter(x=>x!==w&&EASYT.has(x.type)&&x.effort).sort((a,b)=>a.date<b.date?-1:1).slice(-1)[0];
  if(prev&&prev.effort>=7){const q=WS().find(x=>x.date>today()&&x.status==='planned'&&QUAL.has(x.type));if(q&&!q.adj)adjust(q,'easy','Your last two easy runs felt hard, so this session is easy to let you recover.',true);msgs.push('Two easy runs in a row felt hard. Your next hard session is now easy. Slow down on easy days; that’s what lets the hard days work.')}
  else msgs.push('Easy runs should feel easy. Try slowing down next time.')}
 if(w.type==='test'&&sec){const vd=vdotOf(e2(w).testKm,sec);S.history.push({id:uid(),km:e2(w).testKm,sec,event:'Fitness check run',date:w.date,effort:'hard',source:'app'});setVdot(vd,'Fitness check run');msgs.push(`Your paces are updated from this run. Relaxed runs are now ${fmtP(paces().eF)} to ${fmtP(paces().eS)} per km.`)}
 if(w.type==='race'&&sec){S.history.push({id:uid(),km:DIST[S.goal.dist].km,sec,event:DIST[S.goal.dist].name+' race',date:w.date,effort:'allout',source:'app'});msgs.push(`Congratulations on finishing in ${fmtT(sec)}.`)}
 if(!msgs.length)msgs.push(good==='yes'?'Nice work. Recover well and see you next run.':'Rest well tonight; tomorrow’s check-in will adjust if needed.');
 log(`Logged ${TITLE[w.type]} (${fmtD(w.date)}): ${kind}`);save();render();msgSheet('Logged',msgs.join(' '),tone)}
const e2=w=>w;
function setVdot(vd,why){S.plan.vdot=clamp(vd,20,80);S.plan.vdotSrc='race';S.plan.vdotLog.push({date:today(),vd:S.plan.vdot,src:why});log('Paces updated from '+why)}
function skipSheet(id){sheet(`<h2>Why did you skip it?</h2><p class="sm">This helps the app decide what to do next.</p><div class="chips">${[['busy','Busy'],['tired','Tired'],['sick','Sick'],['injured','Injured'],['weather','Weather'],['other','Other']].map(([v,l])=>`<button class="chip" data-a="skipwhy" data-id="${id}" data-v="${v}">${l}</button>`).join('')}</div><button class="btn" data-a="close">Cancel</button>`)}
function doSkip(id,why){const w=WS().find(x=>x.id===id);pushUndo('Skipped '+TITLE[w.type]);w.status='skipped';w.skipWhy=why;let m='';
 if(why==='sick'){upcoming(2).forEach(x=>adjust(x,'rest','You were unwell. Rest until you feel well, then 1 to 2 easy days.',true));m='Rest until you’re well. The next 2 days are now rest. With a fever, don’t run until it’s gone.'}
 else if(why==='injured'){upcoming(3).forEach(x=>adjust(x,'cross','Resting the injury: cross-training only if it doesn’t hurt.',true));m='The next 3 days are rest or gentle cross-training. If pain lasts more than 2 to 3 days, see a physio.'}
 else m=reschedule(w)+(why==='tired'?' Feeling tired is a good reason to rest; check in tomorrow morning.':'');
 log(`Skipped ${TITLE[w.type]} (${fmtD(w.date)}): ${why}`);save();render();msgSheet('Plan updated',m)}

/* ---------- views: progress ---------- */
function histTable(list,delA){if(!list.length)return '<p class="sm">No races logged yet.</p>';return `<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Event</th><th class="n">Distance</th><th class="n">Time</th><th class="n">Pace</th><th></th></tr></thead><tbody>${list.slice().sort((a,b)=>(b.date||'')<(a.date||'')?-1:1).map(h=>`<tr><td data-l="Date">${h.date?fmtD(h.date)+' '+h.date.slice(0,4):''}</td><td data-l="Event">${esc(h.event||'')}</td><td class="n" data-l="Distance">${fmtKm(h.km)} km</td><td class="n" data-l="Time">${fmtT(h.sec)}</td><td class="n" data-l="Pace">${fmtP(h.sec/h.km)} /km</td><td><button class="btn sm" data-a="${delA}" data-id="${h.id}" aria-label="Delete">Delete</button></td></tr>`).join('')}</tbody></table></div>`}
function viewProgress(){const t=today(),ws=WS();const done=ws.filter(w=>['done','partial'].includes(w.status));const km=done.reduce((a,w)=>a+(w.actualKm||w.km||0),0);
 const due=ws.filter(w=>w.date<=t&&isRun(w)&&w.status!=='dropped');const rate=due.length?Math.round(due.filter(w=>['done','partial','other'].includes(w.status)).length/due.length*100):0;const lg=Math.max(0,...done.map(w=>w.actualKm||w.km||0));
 CH.weeks=S.plan.weeks.filter(w=>w.start<=t).map((wk,i)=>{const l=ws.filter(w=>monday(w.date)===wk.start&&isRun(w));return{i,pl:l.filter(w=>w.status!=='dropped').reduce((a,w)=>a+(eff(w).km||0),0),dn:l.filter(w=>['done','partial'].includes(w.status)).reduce((a,w)=>a+(w.actualKm||w.km||0),0)}});
 CH.pace=done.filter(w=>w.sec&&(w.actualKm||w.km)).map(w=>({date:w.date,p:w.sec/(w.actualKm||w.km)})).sort((a,b)=>a.date<b.date?-1:1);
 const vl=S.plan.vdotLog||[];
 return `<section class="hero">${ring(rate/100,rate+'%','runs done',124)}<div class="hs"><div><b>${fmtKm(km)} km</b><span>run in this plan</span></div><div><b>${fmtT(paces().race)}</b><span>predicted ${esc(DIST[S.goal.dist].name.toLowerCase())}</span></div></div></section>
 <section class="card"><h2>Weekly distance</h2><p class="sm"><span class="key k1"></span>Done <span class="key k2"></span>Planned</p>${CH.weeks.length?'<div class="fig" data-chart="weeks" style="height:210px"></div>':'<p class="empty">Your first week starts soon.</p>'}</section>
 <section class="card"><h2>Pace trend</h2><p class="sm">Average pace of runs you logged with a time. Lower is faster.</p>${CH.pace.length>=2?'<div class="fig" data-chart="pace" style="height:190px"></div>':'<p class="empty">Add a time when you log runs to see your pace trend here.</p>'}</section>
 <section class="card"><h2>Fitness score</h2><p class="sm">Worked out from your race and test times; it sets your paces. Higher means fitter.</p><div class="kv"><div><b>${S.plan.vdot.toFixed(1)}</b><span>now</span></div><div><b>${fmtKm(lg)} km</b><span>longest run</span></div><div><b>${done.length}</b><span>runs logged</span></div></div>${vl.length>1?`<p class="sm">History: ${vl.slice(-5).map(v=>`${fmtD(v.date)} ${v.vd.toFixed(1)}`).join(' · ')}</p>`:''}</section>
 <section class="card"><h2>Race history</h2>${histTable(S.history,'delrun')}<button class="btn" data-a="addrun" style="margin-top:12px">Add a past race or run</button></section>`}
function runSheet(title,cb){runCb=cb;sheet(`<h2>${esc(title)}</h2><div class="card"><label class="btn" for="shot" style="width:100%">Import from a Strava screenshot</label><input type="file" id="shot" accept="image/*" hidden><p class="sm" id="ocrst">The picture is read on this device and not saved.</p><img id="shotimg" class="shot" alt="Your screenshot" hidden></div>
 <p style="font-weight:600;margin:12px 0 4px">Distance</p><div class="chips">${[['5','5K'],['10','10K'],['21.1','Half'],['42.2','Marathon']].map(([v,l])=>`<button type="button" class="chip" data-a="setv" data-k="rkm" data-v="${v}">${l}</button>`).join('')}</div><input type="number" id="rkm" inputmode="decimal" placeholder="km" aria-label="Distance in km">
 <p style="font-weight:600;margin:12px 0 4px">Finish time</p><div class="tri"><div><label for="rh">Hours</label><input type="number" id="rh" inputmode="numeric"></div><div><label for="rm">Minutes</label><input type="number" id="rm" inputmode="numeric"></div><div><label for="rs">Seconds</label><input type="number" id="rs" inputmode="numeric"></div></div>
 <label class="f" for="rev">Event name</label><input type="text" id="rev" placeholder="e.g. Pune Half Marathon"><label class="f" for="rdate">Date</label><input type="date" id="rdate" max="${today()}">
 <p style="font-weight:600;margin:12px 0 4px">How hard did you go?</p>${chips('reff',[['allout','All-out race'],['hard','Hard'],['steady','Steady'],['easy','Easy or fun run']],'allout')}${chips('rwalk',[['1','I walked part of it']],'',{multi:true})}
 <div class="tri" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><label for="relev">Elevation gain (m, optional)</label><input type="number" id="relev" inputmode="numeric"></div><div><label for="rhr">Average heart rate (optional)</label><input type="number" id="rhr" inputmode="numeric"></div></div>
 <p class="err" id="rerr"></p><div class="row2"><button class="btn pri" data-a="runsave">Save</button><button class="btn" data-a="close">Cancel</button></div>`)}
function runSave(){const km=num('rkm'),sec=(num('rh')||0)*3600+(num('rm')||0)*60+(num('rs')||0);
 if(!(km>0)||!(sec>0)){$('#rerr').textContent='Enter the distance and finish time.';return}
 if(km/(sec/3600)>25){$('#rerr').textContent='That’s faster than world records. Check the numbers.';return}
 const e={id:uid(),km,sec,event:val('rev'),date:val('rdate')||today(),effort:val('reff')||'allout',walked:val('rwalk')==='1',elev:num('relev')||null,hr:num('rhr')||null,source:$('#shotimg')&&!$('#shotimg').hidden?'strava-screenshot':'manual'};
 const cb=runCb;closeSheet();cb&&cb(e)}

/* ---------- views: races ---------- */
let raceFilter='mine';
function viewRaces(){const t=today(),city=(S.profile.city||'').toLowerCase();let l=S.races.slice().sort((a,b)=>a.date<b.date?-1:1);
 if(raceFilter==='mine')l=l.filter(r=>(r.dists||[]).includes(S.goal.dist));if(raceFilter==='near')l=l.filter(r=>city&&(r.city||'').toLowerCase().includes(city));
 const up=l.filter(r=>r.date>=t),past=l.filter(r=>r.date<t);
 const card=r=>`<section class="card"><h2>${esc(r.name)}</h2><p style="margin:0">${fmtD(r.date)} ${r.date.slice(0,4)}${r.city?' · '+esc(r.city):''} · ${(r.dists||[]).map(d=>DIST[d].name).join(', ')}</p>${r.regBy?`<p class="sm">Registration closes ${fmtD(r.regBy)}</p>`:''}${r.note?`<p class="sm">${esc(r.note)}</p>`:''}<div class="row2">${/^https?:\/\//.test(r.url||'')?`<a class="btn sm" href="${esc(r.url)}" target="_blank" rel="noopener">Race website</a>`:''}${r.date>addD(t,7)?(r.dists||[]).map(d=>`<button class="btn sm" data-a="goalrace" data-id="${r.id}" data-v="${d}">Make my ${DIST[d].name} goal</button>`).join(''):''}<button class="btn sm" data-a="addrace" data-id="${r.id}">Edit</button><button class="btn sm" data-a="delrace" data-id="${r.id}">Delete</button></div></section>`;
 return `<section class="card"><h2>Your race list</h2><p>Keep races you might enter. Find events on sites like <a href="https://www.indiarunning.com" target="_blank" rel="noopener">India Running</a> or <a href="https://fatmarathoner.com/india-marathon-calendar/" target="_blank" rel="noopener">FatMarathoner’s calendar</a>, then add them here. You’ll get a reminder on the Today tab 7 days before registration closes and 14 days before the race.</p><button class="btn pri" data-a="addrace">Add a race</button></section>
 <div class="chips">${[['mine',`My distance (${DIST[S.goal.dist].name})`],['near',S.profile.city?'Near '+S.profile.city:'Near me (set city in More)'],['all','All']].map(([v,lb])=>`<button class="chip" data-a="rfilter" data-v="${v}" aria-pressed="${raceFilter===v}">${esc(lb)}</button>`).join('')}</div>
 ${up.map(card).join('')||'<p class="sm">No upcoming races here yet.</p>'}${past.length?`<details class="wk"><summary>Past races (${past.length})</summary>${past.map(card).join('')}</details>`:''}`}
function raceSheet(id){const r=S.races.find(x=>x.id===id)||{dists:[S.goal.dist],city:S.profile.city||''};
 sheet(`<h2>${id?'Edit race':'Add a race'}</h2><label class="f" for="rc-n">Race name</label><input type="text" id="rc-n" value="${esc(r.name||'')}"><label class="f" for="rc-d">Race date</label><input type="date" id="rc-d" value="${esc(r.date||'')}"><label class="f" for="rc-c">City</label><input type="text" id="rc-c" value="${esc(r.city||'')}"><p style="font-weight:600;margin:12px 0 4px">Distances offered</p>${chips('rc-x',Object.entries(DIST).map(([k,d])=>[k,d.name]),(r.dists||[]).join(','),{multi:true})}<label class="f" for="rc-u">Website link</label><input type="url" id="rc-u" value="${esc(r.url||'')}" placeholder="https://"><label class="f" for="rc-r">Registration closes (optional)</label><input type="date" id="rc-r" value="${esc(r.regBy||'')}"><label class="f" for="rc-o">Note (optional)</label><input type="text" id="rc-o" value="${esc(r.note||'')}"><p class="err" id="rcerr"></p><div class="row2"><button class="btn pri" data-a="racesave" data-id="${id||''}">Save</button><button class="btn" data-a="close">Cancel</button></div>`)}

/* ---------- views: more ---------- */
const GLOSS=[['Easy run','Relaxed run','You could chat in full sentences'],['Long run','Your longest run of the week','Relaxed; slow down if you can’t talk'],['Tempo / threshold','Comfortably hard run','A few words at a time'],['Intervals','Fast repeats with rests','Hard; you can’t talk'],['Strides','Short speed bursts','Quick and smooth, not a sprint'],['Recovery run','Very gentle run','Easier than easy'],['Cross-training','Other exercise','Moderate'],['Taper','Rest-up weeks before the race','Fresh and restless'],['Pace','Minutes per km','6:00 per km = 1 km in 6 minutes'],['Run/walk','Run, then walk, repeat','Walk breaks are planned'],['VDOT','Fitness score','Worked out from a race time; sets your paces']];
function viewMore(){const p=S.profile;
 const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 return (standalone?'':`<section class="card"><h2>Install on your phone</h2><p class="sm">Adds Endura to your home screen so it opens like an app and works offline.</p>${installEvt?'<button class="btn pri" data-a="install">Install app</button>':'<p class="sm">In Chrome, tap the ⋮ menu, then “Add to Home screen” or “Install app”.</p>'}</section>`)+`<section class="card"><h2>Profile and goal</h2><p style="margin:0">${esc(DIST[S.goal.dist].name)} on ${fmtD(S.goal.raceDate)} ${S.goal.raceDate.slice(0,4)} · ${S.goal.goalSec?'goal '+fmtT(S.goal.goalSec):'goal: finish'} · starts ${fmtD(S.plan.start)} · ${S.sched.days.filter(Boolean).length} days a week${p.city?' · '+esc(p.city):''}</p><div class="row2"><button class="btn" data-a="edit">Edit answers</button><button class="btn" data-a="newgoal">New race goal</button></div><p class="sm">Changing answers rebuilds the plan from today. Runs you’ve logged are kept.</p></section>
 <section class="card"><h2>Pace display</h2>${chips('feelset',[['pace','Show paces'],['feel','Run by feel']],S.settings.byFeel?'feel':'pace')}<button class="btn sm" data-a="feel">Save</button><p class="sm">Run by feel hides pace numbers and uses the talk test instead. Useful in heat.</p></section>
 <section class="card"><h2>PIN lock</h2>${canCrypto?(sess.key?`<p>Your data is encrypted on this device with your PIN.</p><button class="btn" data-a="pinoff">Turn off PIN</button>`:`<p>Add a PIN to encrypt your data on this device.</p><label class="f" for="pin1">New PIN (4 to 8 digits)</label><input type="password" id="pin1" inputmode="numeric" autocomplete="new-password"><label class="f" for="pin2">Repeat PIN</label><input type="password" id="pin2" inputmode="numeric" autocomplete="new-password"><p class="err" id="pinerr"></p><button class="btn pri" data-a="pinset">Turn on PIN</button><p class="sm">If you forget the PIN, the data can’t be recovered, so keep a backup.</p>`):'<p class="sm">Encryption isn’t available in this browser.</p>'}</section>
 <section class="card" id="backup"><h2>Backup to your phone</h2><p class="sm">Your data lives only on this phone, in this app’s storage. Nothing is sent anywhere. Clearing app or browser data deletes it, so save a backup file to your phone every week or so. The file is encrypted with a password you choose, so it’s safe in Downloads or Google Drive.</p><p class="sm">Last backup: <b>${S.lastBackup?fmtD(S.lastBackup)+' '+S.lastBackup.slice(0,4):'never'}</b></p><label class="f" for="bkpw">Backup password</label><input type="password" id="bkpw" autocomplete="new-password"><div class="row2"><button class="btn pri" data-a="bksave">Save backup file to phone</button>${canShareFile()?'<button class="btn" data-a="bkshare">Share to Drive or another app</button>':''}<button class="btn" data-a="bkmake">Show as text</button></div><textarea id="bkout" rows="3" readonly hidden style="margin-top:8px"></textarea><button class="btn sm" data-a="bkcopy" id="bkcopy" hidden style="margin-top:6px">Copy</button><p class="sm" id="bkst"></p>
 <h3 style="font-size:20px;margin-top:16px">Restore</h3><label class="btn" for="bkfile">Choose backup file</label><textarea id="bkin" rows="3" placeholder="Or paste backup text" style="margin-top:8px"></textarea><input type="file" id="bkfile" accept=".txt,text/plain" hidden><label class="f" for="rspw">Backup password</label><input type="password" id="rspw"><button class="btn" data-a="bkrestore" style="margin-top:8px">Restore</button><p class="err" id="rserr"></p></section>
 <section class="card"><h2>Plan changes</h2>${S.undo.length?`<button class="btn sm" data-a="undo">Undo: ${esc(S.undo[S.undo.length-1].label)}</button>`:''}${S.log.slice(0,12).map(l=>`<p class="sm" style="margin:6px 0">${esc(l.t)}: ${esc(l.msg)}</p>`).join('')||'<p class="sm">No changes yet.</p>'}</section>
 <details class="wk"><summary>Running words explained</summary><div class="scroll"><table class="stack"><thead><tr><th>Term</th><th>What it means</th><th>How it feels</th></tr></thead><tbody>${GLOSS.map(g=>`<tr><td data-l="Term"><b>${g[0]}</b></td><td data-l="Means">${g[1]}</td><td data-l="Feels">${g[2]}</td></tr>`).join('')}</tbody></table></div></details>
 <section class="card"><h2>Reset</h2><p class="sm">Deletes everything on this device.</p><button class="btn" data-a="reset">Reset app</button></section>
 <p class="sm">Moving from the Claude version? Save a backup file there, then use Restore here with the same password.</p><p class="sm">General training guidance, not medical advice. Training ideas from Hal Higdon, Jack Daniels (VDOT), Hansons and Pfitzinger; plans are generated by this app’s own rules.</p>`}

/* ---------- actions ---------- */
const A={
 tab:v=>{view=v;render();window.scrollTo(0,0)},
 close:()=>closeSheet(),
 theme:()=>{const r=document.documentElement;const n=r.dataset.theme==='light'?'dark':'light';r.dataset.theme=n;LS.set('endura.theme',n);const m=document.getElementById('tcolor');if(m)m.content=n==='light'?'#f3f4f6':'#0c0d10';themeIcon();if(view==='progress')drawCharts()},
 gobackup:()=>{view='more';render();setTimeout(()=>{const b=$('#backup');if(b)b.scrollIntoView({block:'start'})},50)},
 yes:()=>{const f=pending;pending=null;closeSheet();f&&f()},
 sel:(v,id,k,b)=>{const g=b.closest('.chips');g.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));document.getElementById(g.dataset.in).value=v;if(g.dataset.toggle){const x=document.getElementById(g.dataset.toggle);if(x)x.hidden=!g.dataset.when.split(',').includes(v)}},
 msel:(v,id,k,b)=>{const g=b.closest('.chips');b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));document.getElementById(g.dataset.in).value=[...g.querySelectorAll('.chip[aria-pressed=true]')].map(c=>c.dataset.v).join(',')},
 setv:(v,id,k)=>{const e=document.getElementById(k);if(e)e.value=v},
 /* onboarding */
 obnext:()=>{obRead();const e=obValid();if(e){$('#oberr').textContent=e;return}obStep++;if(STEPS[obStep]==='history'&&ob.history.length)ob.hasRaced='yes';render()},
 obback:()=>{obRead();obStep=Math.max(0,obStep-1);render()},
 pick:(v,id,k)=>{obRead();ob[k]=/^-?\d+(\.\d+)?$/.test(v)&&k!=='dist'?+v:v;if(k==='longestKm'){}if(k==='dist'){ob.raceDate='';ob.raceId=null;ob.goalSec=null}if(k==='goalType'&&v!=='finish'&&!ob.goalSec)ob.goalSec=v==='time'?DIST[ob.dist].tp[3]:Math.round(390*DIST[ob.dist].km);render()},
 pick2:(v,id,k,b)=>{ob[k][b.dataset.s]=v;render()},
 tog:(v,id,k)=>{obRead();let a=ob[k]||[];if(a.includes(v))a=a.filter(x=>x!==v);else a=a.concat(v);if(k==='injuries'){if(v==='none'&&a.includes('none'))a=['none'];else a=a.filter(x=>x!=='none')}ob[k]=a;render()},
 obday:v=>{ob.days[+v]=!ob.days[+v];if(!ob.days[ob.longDay]){const i=[6,5,0,1,2,3,4].find(d=>ob.days[d]);if(i!==undefined)ob.longDay=i}render()},
 gpre:v=>{ob.goalSec=+v;render()},
 ppre:v=>{ob.goalSec=Math.round(+v*DIST[ob.dist].km);render()},
 todist:v=>{ob.dist=v;ob.raceDate='';obStep=STEPS.indexOf('goal');ob.goalType='finish';ob.goalSec=null;render()},
 obrace:v=>{const r=S.races.find(x=>x.id===v);if(r){ob.raceDate=r.date;ob.raceId=r.id}render()},
 obrun:()=>{obRead();runSheet('Add a race or timed run',e=>{ob.history.push(e);render()})},
 obdelrun:(v,id)=>{ob.history=ob.history.filter(h=>h.id!==id);render()},
 obfinish:()=>{obRead();finishOb()},
 obedit:()=>{ob=obDefaults();obStep=STEPS.length-1;obStage='';render()},
 start:()=>{S.onboarded=true;obStage='';view='today';save();render()},
 edit:()=>startOb('health'),
 editstart:()=>startOb('start'),
 newgoal:()=>{startOb('dist');ob.raceDate='';ob.raceId=null;ob.goalType='finish';ob.goalSec=null;render()},
 /* today */
 amsave:()=>{const o=val('am-o'),s=val('am-s'),b=val('am-b');if(!o||!s||!b){toast('Tap an answer for each question');return}
  const c={date:today(),kind:'am',overall:o,sleep:s,body:b,area:val('am-a'),side:val('am-side')||'both',score:b==='pain'?num('am-sc'):b==='sore'?2:0,flags:val('am-f')?val('am-f').split(','):[],hot:val('am-hot')==='1'};
  const prev=[1,2].map(k=>S.checks.find(x=>x.kind==='am'&&x.date===addD(today(),-k)));c.tiredStreak=(o==='tired'||s==='poor')&&prev.every(x=>x&&(x.overall==='tired'||x.sleep==='poor'));
  const w=todayW();const d=decideAM(c,w);c.msg=d.msg;c.tone=d.tone;
  if(w&&w.status==='planned'&&d.adj){pushUndo('Morning check');adjust(w,d.adj,d.msg,d.canPush)}
  if(c.tiredStreak){const q=WS().find(x=>x.date>today()&&x.status==='planned'&&QUAL.has(x.type));if(q)adjust(q,'easy','You were tired three mornings in a row, so this hard session is now easy.',true)}
  S.checks.push(c);log('Morning check: '+o+', sleep '+s);save();render()},
 amskip:()=>{S.checks.push({date:today(),kind:'am',skipped:true});save();render()},
 mark:(v,id)=>{closeSheet();if(v==='skipped')skipSheet(id);else postSheet(id,v)},
 postsave:(v,id)=>postSave(id,v),
 skipwhy:(v,id)=>{closeSheet();doSkip(id,v)},
 unmark:(v,id)=>{const w=WS().find(x=>x.id===id);if(!w)return;pushUndo('Changed log');w.status='planned';delete w.effort;delete w.actualKm;delete w.sec;closeSheet();save();render()},
 usadj:(v,id)=>{const w=WS().find(x=>x.id===id);w.push=false;log('Kept the adjusted workout');save();render()},
 push:(v,id)=>{const w=WS().find(x=>x.id===id);if(!w.adj.canPush)return;ask('Do the original workout?',`Heads up: ${w.adj.reason} If you go ahead, keep it controlled and stop if anything hurts. The app will check on you after.`,'Go with the original',()=>{w.push=true;log('Chose the original '+TITLE[w.type]+' over the adjusted plan');save();render()})},
 openw:(v,id)=>openW(id),
 mv:(v,id)=>{const w=WS().find(x=>x.id===id);pushUndo('Moved '+TITLE[w.type]);const r=tryMove(w,v,false);if(!r.ok){S.undo.pop();toast('Can’t move it there: '+r.why);return}log(`Moved ${TITLE[w.type]} to ${fmtD(v)}`);save();closeSheet();render();toast('Moved to '+fmtD(v))},
 brk:()=>applyBreak(),
 brkno:()=>{const b=breakInfo();if(b)S.breakAck=b.ref;save();render()},
 /* progress */
 addrun:()=>runSheet('Add a past race or run',e=>{S.history.push(e);const bv=bestVdot(S.history,S.profile,S.goal);let m='Saved to your race history.';if(bv.src==='race'&&Math.abs(bv.vd-S.plan.vdot)>.3){setVdot(bv.vd,'race history');m+=` Your paces are updated: relaxed runs are now ${fmtP(paces().eF)} to ${fmtP(paces().eS)} per km.`}save();render();msgSheet('Saved',m)}),
 delrun:(v,id)=>ask('Delete this race?','It will be removed from your history.','Delete',()=>{S.history=S.history.filter(h=>h.id!==id);save();render()}),
 runsave:()=>runSave(),
 /* races */
 rfilter:v=>{raceFilter=v;render()},
 addrace:(v,id)=>raceSheet(id),
 racesave:(v,id)=>{const n=val('rc-n'),d=val('rc-d');if(!n||!d){$('#rcerr').textContent='Enter a name and date.';return}const x=val('rc-x');if(!x){$('#rcerr').textContent='Pick at least one distance.';return}
  const r={id:id||uid(),name:n,date:d,city:val('rc-c'),dists:x.split(','),url:val('rc-u'),regBy:val('rc-r'),note:val('rc-o')};const i=S.races.findIndex(q=>q.id===r.id);if(i>-1)S.races[i]=r;else S.races.push(r);save();closeSheet();render();toast('Race saved')},
 delrace:(v,id)=>ask('Delete this race?','It will be removed from your list.','Delete',()=>{S.races=S.races.filter(r=>r.id!==id);save();render()}),
 goalrace:(v,id)=>{const r=S.races.find(x=>x.id===id);const D=DIST[v];ask('Make this your goal race?',`${r.name} (${D.name}) on ${fmtD(r.date)}. Your plan will be rebuilt from today, keeping everything you’ve logged.`+(v!==S.goal.dist?' The distance changes, so your goal becomes "just finish"; set a time in More → Edit answers.':''),'Make it my goal',()=>{
  if(v!==S.goal.dist){S.goal.dist=v;S.goal.goalType='finish';S.goal.goalSec=null}S.goal.raceDate=r.date;S.goal.raceId=r.id;
  const t=today(),ws=WS();const cur=ws.filter(w=>monday(w.date)===monday(t)&&isRun(w)).reduce((a,w)=>a+(w.km||0),0)||S.profile.weeklyKm;const ll=ws.filter(w=>w.type==='long'&&w.status==='done').map(w=>w.actualKm||w.km).pop()||S.profile.longestKm||5;
  rebuild(Math.max(cur*.9,6),ll,false,`Goal race set: ${r.name}`);save();view='plan';render();toast('Plan rebuilt for '+r.name)})},
 /* more */
 feel:()=>{S.settings.byFeel=val('feelset')==='feel';save();toast('Saved')},
 pinset:async()=>{const a=val('pin1'),b=val('pin2');if(!/^\d{4,8}$/.test(a)){$('#pinerr').textContent='Use 4 to 8 digits.';return}if(a!==b){$('#pinerr').textContent='The PINs don’t match.';return}
  const salt=crypto.getRandomValues(new Uint8Array(16));sess={key:await deriveKey(a,salt),salt};log('PIN lock turned on');save();render();toast('PIN on. Data encrypted.')},
 pinoff:()=>ask('Turn off PIN?','Your data will be stored unencrypted in this browser.','Turn off',()=>{sess={key:null,salt:null};LS.del(EKEY);log('PIN lock turned off');save();render()}),
 bksave:async()=>{const pw=val('bkpw');if(pw.length<4){$('#bkst').textContent='Use a password of at least 4 characters.';return}$('#bkst').textContent='Preparing…';
  try{const t=await backupText(pw);await DL.save({filename:`endura-backup-${today()}.txt`,data:t});S.lastBackup=today();log('Saved a backup file');save();render();toast('Backup saved to your phone')}
  catch(e){const st=$('#bkst');if(st)st.textContent='Couldn’t save the file. Use “Show as text” and copy it instead.'}},
 bkshare:async()=>{const pw=val('bkpw');if(pw.length<4){$('#bkst').textContent='Use a password of at least 4 characters.';return}
  try{const t=await backupText(pw);const f=new File([t],`endura-backup-${today()}.txt`,{type:'text/plain'});await navigator.share({files:[f],title:'Endura backup'});S.lastBackup=today();log('Shared a backup file');save();render();toast('Backup shared')}catch(e){if(e&&e.name!=='AbortError'){const st=$('#bkst');if(st)st.textContent='Sharing didn’t work here. Use “Save backup file to phone” instead.'}}},
 install:async()=>{if(!installEvt)return;installEvt.prompt();try{await installEvt.userChoice}catch(e){}installEvt=null;render()},
 bkmake:async()=>{const pw=val('bkpw');if(pw.length<4){$('#bkst').textContent='Use a password of at least 4 characters.';return}const t=await backupText(pw);S.lastBackup=today();save();const o=$('#bkout');o.value=t;o.hidden=false;$('#bkcopy').hidden=false;$('#bkst').textContent='Copy this text and keep it somewhere safe, such as a note or an email to yourself.'},
 bkcopy:async()=>{try{await navigator.clipboard.writeText($('#bkout').value);toast('Copied')}catch(e){$('#bkout').select();toast('Select all and copy')}},
 bkrestore:async()=>{const tx=val('bkin'),pw=val('rspw');try{if(!tx.startsWith('RTBACKUP1:'))throw 0;const r=await unseal(atob(tx.slice(10)),pw);ask('Replace your data?','Everything in the app now will be replaced by the backup.','Restore',()=>{S=migrate(r.data);save();view='today';render();toast('Backup restored')})}catch(e){$('#rserr').textContent='Couldn’t open that backup. Check the text and password.'}},
 undo:()=>{const u=S.undo.pop();if(!u)return;S.plan.workouts=JSON.parse(u.ws);S.plan.weeks=JSON.parse(u.weeks);log('Undid: '+u.label);save();render();toast('Undone')},
 reset:()=>ask('Reset the app?','This deletes your plan, logs and races from this device. It can’t be undone.','Delete everything',()=>{LS.del(KEY);LS.del(EKEY);S=fresh();sess={key:null,salt:null};locked=false;view='today';ob=obDefaults();obStep=0;obStage='';render()}),
 unlock:async()=>{try{const r=await unseal(LS.get(EKEY),val('pin'));S=migrate(r.data);sess={key:r.key,salt:r.salt};locked=false;if(!S.onboarded)ob=obDefaults();render()}catch(e){$('#pinerr').textContent='Wrong PIN. Try again.'}}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b){if(e.target.id==='sheet')closeSheet();return}const f=A[b.dataset.a];if(f){e.preventDefault();f(b.dataset.v,b.dataset.id,b.dataset.k,b)}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='shot'&&t.files&&t.files[0])handleShot(t.files[0]);if(t.id==='bkfile'&&t.files&&t.files[0])t.files[0].text().then(x=>{$('#bkin').value=x.trim()})});
document.addEventListener('input',e=>{const t=e.target;
 if((t.id==='ob-h'||t.id==='ob-w')&&ob){ob.heightCm=num('ob-h');ob.weightKg=num('ob-w');$('#bmi').textContent=bmiText()}
 if(['gh','gm','gs','pm','ps'].includes(t.id)&&ob){obRead();$('#geq').textContent=goalInfo()}
 if(t.id==='am-sc')$('#am-scv').textContent=t.value;if(t.id==='p-sc')$('#p-scv').textContent=t.value});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#sheet').hidden)closeSheet();if(e.key==='Enter'&&e.target.id==='pin')A.unlock()});

/* ---------- boot ---------- */
(function boot(){
 if(LS.get(EKEY)){locked=true;render();return}
 try{const raw=LS.get(KEY);S=raw?migrate(JSON.parse(raw)):fresh()}catch(e){S=fresh()}
 if(!S.onboarded){ob=obDefaults();if(S.plan&&S.goal)obStage='preview'}
 render();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!locked&&S.onboarded)render()});
})();
}
