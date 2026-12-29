/* Forma, skin care and grooming: pure logic. No page access here, so it can be tested on its own.
   C holds your settings: the starting point from data-care.js with your changes on top. A day keeps its part under x.care:
   s steps done for each routine, t tasks done, skip, later (snoozed until), at (another time today), short, q answers from 1 to 10, h habits, note, tol, aw */
let C;
const careLoad = doc => { const x=doc||{}; C={...CARE_START,...x, pro:{...CARE_START.pro,...x.pro}, rem:{...CARE_START.rem,...x.rem}, quiet:{...CARE_START.quiet,...x.quiet}, rt:x.rt||{}, tk:x.tk||{}, ac:x.ac||{}, eye:{...CARE_START.eye,...x.eye}, seen:x.seen||{}}; return C; };
const careX = x => (x&&x.care)||{};
const careOn = d => !!C.start&&d>=C.start;

// ---------- routines and their steps
const routine = id => ({on:1,...(CARE_ROUTINES[id]||{}),...(C.rt[id]||{}),id});
const routineIds = () => [...new Set([...Object.keys(CARE_ROUTINES),...Object.keys(C.rt)])].filter(k=>!routine(k).gone);
const routinesOn = d => careOn(d)?routineIds().map(routine).filter(r=>r.on&&(!r.days||r.days.includes(dow(d)))&&(!r.since||d>=r.since)):[];
/* An active ingredient is due on the days you picked, from its first day, and never while it is paused */
const activeOn = (k,d) => { const a=C.ac[k]; return !!(a&&a.on&&a.start&&d>=a.start&&!(a.pause&&d<a.pause)&&(a.days||[]).includes(dow(d))); };
function stepsOn(id,d,x){
  const r=routine(id), short=id==='pm'&&careX(x).short, L=(r.steps||[]).filter(s=>s.on!==0&&(!s.since||d>=s.since)&&(!short||s.short)&&!(s.eye&&!C.eye[s.eye])&&!(s.opt&&C.pro.level==='Simple'));
  if(short) return L;
  const add=ACTIVES.filter(a=>activeOn(a.id,d)&&(C.ac[a.id].slot||a.slot)===id).map(a=>({id:'ac-'+a.id,n:a.n,s:a.use,act:a.id,prod:C.ac[a.id].prod,p:'serum'}));
  if(!add.length) return L;
  const i=L.findIndex(s=>s.id==='cream'); return i<0?[...L,...add]:[...L.slice(0,i),...add,...L.slice(i)]; // on clean skin, before the moisturiser
}

// ---------- grooming tasks
const taskOf = id => { const b=TASKS.find(t=>t.id===id), c=C.tk[id]||{}; return {on:1,since:C.start&&b&&b.wait?addDays(C.start,b.wait):C.start,dy:C.rem.day,...(b||{}),...c,id,own:!b}; }; // the two-weekly ones begin a week later, so the first Sunday stays short
const taskIds = () => [...TASKS.map(t=>t.id),...Object.keys(C.tk).filter(k=>!TASKS.some(t=>t.id===k))].filter(k=>!taskOf(k).gone);
const tasks = () => taskIds().map(taskOf);
const EARLY = {w1:3,w2:6,m1:10,m3:21}, GRACE = {w1:3,w2:7,m1:14,m3:28}; // how many days before and after its day a task still counts
const firstDay = (y,m,w) => { const d=y+'-'+pad(m)+'-01'; return addDays(d,(w-dow(d)+7)%7); };
/* The planned day of a weekly or monthly task, on or before d */
function plannedOn(t,d){
  const n=+t.f.slice(1), a=t.since; if(!a||d<a) return null;
  if(t.f[0]==='w'){ const one=addDays(a,(t.dy-dow(a)+7)%7); return d<one?null:addDays(one,Math.floor(diffDays(one,d)/(7*n))*7*n); }
  let [y,m]=d.split('-').map(Number); const [ay,am]=a.split('-').map(Number);
  for(let j=0;j<=n;j++){ const f=firstDay(y,m,t.dy), k=(y-ay)*12+m-am; if(f<=d&&f>=a&&k%n===0&&(n===1||k>0)) return f; if(!--m){ m=12; y--; } }
  return null;
}
function nextPlanned(t,d){ for(let i=1;i<200;i++){ const q=addDays(d,i); if(plannedOn(t,q)===q) return q; } return null; }
const doneDays = (id,log) => log[id]||[];
/* Everything that was ticked, once for all tasks: {task: [days]} */
function careLog(getDays,getDay){ const o={}; for(const d of getDays) for(const k in careX(getDay(d)).t||{}) if(careX(getDay(d)).t[k]) (o[k]=o[k]||[]).push(d); return o; }
/* What a task looks like on day d: due = it belongs on the list, late = days since its planned day */
function taskOn(t,d,log){
  if(!t.on||!t.since||d<t.since) return {due:false,done:false};
  const L=doneDays(t.id,log), has=L.includes(d);
  if(t.f==='d1') return {due:true,done:has,late:0,on:d};
  if(t.f[0]==='d'){ const n=+t.f.slice(1), last=L.filter(q=>q<d).pop(), at=last?addDays(last,n):t.since; return {due:has||at<=d,done:has,late:Math.max(0,diffDays(at,d)),on:at}; }
  const s=plannedOn(t,d), nx=s&&s===d?d:nextPlanned(t,d), from=s&&addDays(s,-EARLY[t.f]), before=!!s&&L.some(q=>q>=from&&q<d), late=s?diffDays(s,d):0;
  return {due:has||(!!s&&!before&&late<=GRACE[t.f]),done:has,late,on:s&&!before&&late<=GRACE[t.f]?s:nx};
}
const slotOf = t => t.f[0]==='w'?'week':t.f[0]==='m'?'month':t.slot||'pm'; // daily ones belong to the morning or the evening, the others to their own list
const dueTasks = (slot,d,log) => tasks().filter(t=>slotOf(t)===slot).map(t=>({t,...taskOn(t,d,log)})).filter(q=>q.due&&!(q.t.by&&q.t.by.some(b=>{ const [r,s]=b.split('.'); return routinesOn(d).some(z=>z.id===r)&&stepsOn(r,d,{}).some(z=>z.id===s); }))); // lip balm in your routine already covers "Lip care"

// ---------- one routine on one day
function routineOn(id,d,x,log){
  const c=careX(x), S1=(c.s||{})[id]||{}, steps=stepsOn(id,d,x).map(s=>({...s,done:!!S1[s.id]})), tk=(id==='am'||id==='pm')&&!(id==='pm'&&c.short)?dueTasks(id,d,log).map(q=>({id:q.t.id,t:q.t,n:q.t.n,s:q.t.s,opt:q.t.opt,done:q.done,task:1})):[];
  const all=[...steps,...tk], need=all.filter(q=>!q.opt), got=need.filter(q=>q.done).length, skip=(c.skip||{})[id]||0;
  return {id,r:routine(id),steps,tasks:tk,all,need:need.length,got,skip,done:need.length>0&&got===need.length,begun:all.some(q=>q.done)};
}
/* The list for one of the slower rhythms: every week, every month */
function groupOn(slot,d,x,log){
  const L=dueTasks(slot,d,log).map(q=>({id:q.t.id,t:q.t,n:q.t.n,s:q.t.s,opt:q.t.opt,done:q.done,late:q.late,task:1})), need=L.filter(q=>!q.opt), got=need.filter(q=>q.done).length;
  return {id:slot,all:L,need:need.length,got,skip:!!(careX(x).skip||{})[slot],done:need.length>0&&got===need.length};
}

// ---------- times. They follow your day: when you wake, when you go to bed, when the workout ends
const atOf = (r,c) => r.fol==='wake'?c.wake+(r.off||0):r.fol==='bed'?c.bed-(r.off||0):toMin(r.at||'12:00');
/* The times of a routine in a normal week, the most common one first: [{t, days}]. Sunday may differ, because you sleep longer */
function weekTimes(S,r,from){ const by={}; for(let i=0;i<7;i++){ if(r.days&&!r.days.includes(i)) continue; const t=atOf(r,clock(S,addDays(from,(i-dow(from)+7)%7))); (by[t]=by[t]||[]).push(i); } return Object.keys(by).map(Number).sort((a,b)=>by[b].length-by[a].length).map(t=>({t:t%1440,days:by[t]})); }
function careTimes(S,d,x){
  const c=clock(S,d), q=careX(x), out={}, why={}, sid=sessionOf(d,x), ses=(x&&x.ses)||{};
  const start=c.gym, real=ses.done&&ses.t1&&iso(new Date(ses.t1))===d?new Date(ses.t1).getHours()*60+new Date(ses.t1).getMinutes():null, end=real!=null?real:sid&&start!=null?start+minutesFor(blocksFor(S,d,x),modeOf(x)):null;
  for(const r of routinesOn(d)){
    let t=atOf(r,c);
    if(r.id==='pm'&&C.rem.adapt){
      if(x&&x.sl&&x.sl<6){ t-=30; why.pm='30 minutes earlier, after a short night'; }
      if(end!=null&&end+40>t&&end>720){ const u=Math.min(end+40,Math.max(t,c.bed-45)); if(u>t){ t=u; why.pm='After your workout'; } }
    }
    if((q.at||{})[r.id]){ t=toMin(q.at[r.id]); why[r.id]='Moved for today'; }
    out[r.id]=t;
  }
  out.week=toMin((q.at||{}).week||C.rem.week); out.month=toMin((q.at||{}).month||C.rem.month||C.rem.week);
  return {t:out,why,end,bed:c.bed,wake:c.wake};
}
/* A workout that ends within 90 minutes of a routine needs no reminder of its own: that routine covers it */
const coveredBy = (S,d,x) => { const c=careTimes(S,d,x); if(c.end==null) return null; return routinesOn(d).filter(r=>r.id==='am'||r.id==='pm').map(r=>r.id).find(id=>{ const g=c.t[id]-c.end; return g>-30&&g<=90&&!routineOn(id,d,x,{}).skip; })||null; };

// ---------- reminders: one for each routine, never one for each product
const quietAt = m => { const q=C.quiet; if(!q.on) return false; const a=toMin(q.from), b=toMin(q.to), t=((m%1440)+1440)%1440; return a<=b?t>=a&&t<b:t>=a||t<b; };
const stampOf = (d,m) => { const q=D(d); q.setHours(0,0,0,0); q.setMinutes(m); return q.getTime(); }; // local time, so it follows you into another time zone
/* Everything that should reach you on day d. key is unique, so nothing is said twice */
function remindersOn(S,d,x,log){
  if(!careOn(d)||!C.rem.on) return [];
  const c=careTimes(S,d,x), q=careX(x), out=[], sun=dow(d)===C.rem.day;
  const add=(id,t,n,s,left)=>{ const later=(q.later||{})[id]; let at=later||stampOf(d,t); const m=new Date(at).getHours()*60+new Date(at).getMinutes(); let hold=0;
    if(quietAt(m)){ if(!later&&t<720){ const e=toMin(C.quiet.to); at=stampOf(d,e); } else hold=1; } // early ones wait for the end of the quiet hours, late ones stay inside the app
    out.push({key:id+'|'+d,id,d,at,n,s,left,hold,snoozed:!!later}); };
  for(const r of routinesOn(d)){ if(r.rem===0||C.rem[r.id]===0) continue; const o=routineOn(r.id,d,x,log); if(o.done||o.skip||!o.all.length) continue; const n=o.need-o.got; add(r.id,c.t[r.id],CARE_SAY[r.id]||r.n,(r.min?r.min+' minutes, ':'')+n+(n===1?' step':' steps')+' left',n); }
  const w=groupOn('week',d,x,log), m=groupOn('month',d,x,log), wk=sun&&C.rem.wk!==0&&!w.done&&!w.skip&&w.need, mo=sun&&C.rem.mo!==0&&!m.done&&!m.skip&&m.need&&m.all.some(z=>z.late===0&&!z.done);
  if(wk&&mo&&c.t.week===c.t.month) add('week',c.t.week,'Weekly grooming and monthly review',(w.need-w.got)+' small tasks, then your progress',w.need-w.got);
  else { if(wk) add('week',c.t.week,CARE_SAY.week,(w.need-w.got)+' small tasks',w.need-w.got); if(mo) add('month',c.t.month,CARE_SAY.month,'Photos, products and a look back',m.need-m.got); }
  if(q.after&&!q.awDone&&!(q.skip||{}).after) add('after',0,CARE_SAY.after,'Shower, wash your face, clean clothes',0), out[out.length-1].at=(q.later||{}).after||q.after;
  return out.sort((a,b)=>a.at-b.at);
}
/* Sunscreen: only while you said you are outside, every two hours, and never after sunset or indoors */
const sunNext = now => { const s=C.sun; if(!s||!s.from||s.end&&now>=s.end) return null; return s.last+C.rem.sunEvery*6e4; };

// ---------- how regular you are. Optional things, things you switched off and skipped days never count
/* When a slower task was planned, and whether it was done: [{d, ok}] */
function plannedBetween(t,from,to,log,now){
  const out=[], L=doneDays(t.id,log), a=t.since>from?t.since:from; if(!t.on||!t.since||t.since>to) return out;
  if(t.f==='d1'){ for(let d=a;d<=to;d=addDays(d,1)) out.push({d,ok:L.includes(d)}); return out; }
  if(t.f[0]==='d'){ const n=+t.f.slice(1); let cur=t.since, prev=addDays(t.since,-1);
    for(let i=0;i<400&&cur<=to;i++){ const c=L.find(q=>q>prev&&q<addDays(cur,n)); if(c){ if(c>=a&&c<=to) out.push({d:c,ok:true}); prev=c; cur=addDays(c,n); } else { if(addDays(cur,n-1)<now&&cur>=a) out.push({d:cur,ok:false}); cur=addDays(cur,n); } }
    return out; }
  for(let d=plannedOn(t,to);d&&d>=a;d=plannedOn(t,addDays(d,-1))){ const e=addDays(d,-EARLY[t.f]), g=addDays(d,GRACE[t.f]), ok=L.some(q=>q>=e&&q<=g); if(ok||g<now) out.push({d,ok}); }
  return out;
}
/* A book of every day: how much was planned and how much was done */
function careBook(from,to,getDay,log,now){
  const B={}, a=C.start&&C.start>from?C.start:from, slow=tasks().filter(t=>t.on&&!t.opt&&t.f!=='d1');
  for(let d=a;C.start&&d<=to;d=addDays(d,1)){ const x=getDay(d), b=B[d]={need:0,got:0,r:{}};
    for(const r of routinesOn(d)){ const o=routineOn(r.id,d,x,log); if(o.skip){ b.r[r.id]={skip:1}; continue; } const fast=o.all.filter(q=>!q.opt&&!(q.task&&q.t.f!=='d1')), n=fast.length, g=fast.filter(q=>q.done).length; if(!n) continue; b.need+=n; b.got+=g; b.r[r.id]={n,g,ok:g===n}; } }
  for(const t of slow) for(const {d,ok} of plannedBetween(t,a,to,log,now)) if(B[d]){ const s=slotOf(t); if((careX(getDay(d)).skip||{})[s]) continue; B[d].need++; if(ok) B[d].got++; }
  return B;
}
const rateOf = (B,days) => { let n=0,g=0; for(const d of days) if(B[d]){ n+=B[d].need; g+=B[d].got; } return n?g/n:null; };
const partOf = (B,days,id) => { let n=0,g=0; for(const d of days){ const r=B[d]&&B[d].r[id]; if(r&&!r.skip){ n++; if(r.ok) g++; } } return {n,g}; };
/* Days in a row with every routine finished. Today only adds to it, a skipped routine neither adds nor breaks */
function streakOf(B,now){
  let n=0; const ok=d=>{ const b=B[d]; if(!b) return null; const r=['am','pm'].map(k=>b.r[k]).filter(Boolean), real=r.filter(q=>!q.skip); return !real.length?'skip':real.every(q=>q.ok); };
  if(ok(now)===true) n++; for(let d=addDays(now,-1);;d=addDays(d,-1)){ const v=ok(d); if(v===null||v===false) break; if(v===true) n++; } return n;
}
/* Four steady weeks with the basics: 28 days since the start, and 8 of 10 routines finished */
const steady = (B,now) => { if(!C.start||diffDays(C.start,now)<28) return false; const days=[...Array(28)].map((_,i)=>addDays(now,-1-i)), a=partOf(B,days,'am'), p=partOf(B,days,'pm'); return a.n+p.n>=40&&(a.g+p.g)/(a.n+p.n)>=.8; };

// ---------- active ingredients: one new one at a time, and nothing ever goes up by itself
const GAP = 28;
const started = (but) => Object.keys(C.ac).filter(k=>k!==but&&C.ac[k].on&&C.ac[k].start).map(k=>({k,start:C.ac[k].start})).sort((a,b)=>a.start<b.start?1:-1);
/* The first day a new one may begin: four weeks after the start of the last one */
const freeFrom = (k,now) => { const l=started(k)[0]; if(!l) return {d:now}; const d=addDays(l.start,GAP); return d>now?{d,k:l.k,start:l.start}:{d:now}; };
/* Two strong ones never share an evening */
const clash = (k,days,slot) => { const a=ACTIVES.find(q=>q.id===k); for(const o of started(k)){ const b=C.ac[o.k], z=ACTIVES.find(q=>q.id===o.k); if((a.not||[]).includes(o.k)&&(b.slot||z.slot)===slot){ const both=(b.days||[]).filter(d=>days.includes(d)); if(both.length) return {k:o.k,days:both}; } } return null; };
/* How the skin took it: 0 fine, 1 a little dry or red, 2 stings, burns, peels */
function tolerance(k,getDays,getDay,now){
  const a=C.ac[k]||{}, L=getDays.filter(d=>(careX(getDay(d)).tol||{})[k]!=null&&d>=(a.start||'')).map(d=>({d,v:careX(getDay(d)).tol[k]})), last=L.filter(q=>diffDays(q.d,now)<=14);
  const bad=last.filter(q=>q.v===2).length, some=last.filter(q=>q.v===1).length; return {list:L,stop:bad>0,warn:!bad&&some>=2};
}

// ---------- products: how much is left, and when to buy the next one
const addMonths = (s,n) => { const [y,m,d]=s.split('-').map(Number), q=new Date(y,m-1+n,1,12), last=new Date(q.getFullYear(),q.getMonth()+1,0).getDate(); q.setDate(Math.min(d,last)); return iso(q); };
/* Uses are counted from the steps you tick, so skipped days leave the bottle fuller */
/* part: a step that only takes a little, such as the moisturiser around the eyes */
function usesOf(id,from,getDays,getDay){ let n=0; for(const d of getDays) if(d>=from){ const c=careX(getDay(d)); for(const r in c.s||{}) for(const s of routine(r).steps||[]) if(s.prod===id&&c.s[r][s.id]) n+=s.part||1; for(const k in C.ac) if(C.ac[k].prod===id) for(const r in c.s||{}) if(c.s[r]['ac-'+k]) n++; } return n; }
const perDay = id => { let n=0; for(const r of routineIds().map(routine)) if(r.on) for(const s of r.steps||[]) if(s.prod===id&&s.on!==0) n+=(s.part||1)*(r.days?r.days.length:7)/7; for(const k in C.ac) if(C.ac[k].on&&C.ac[k].prod===id) n+=(C.ac[k].days||[]).length/7; return n; };
function stockOf(p,now,getDays,getDay){
  const o={left:null,end:null,why:''}, use=p.per||0, base=p.lv?{ml:p.lv.v/100*(p.size||0),d:p.lv.d}:p.opened?{ml:p.size||0,d:p.opened}:null, day1=perDay(p.id);
  if(base&&p.size&&use){ const u=usesOf(p.id,p.lv?addDays(base.d,1):base.d,getDays,getDay), ml=Math.max(0,base.ml-u*use); o.left=Math.round(ml/p.size*100); o.ml=ml; if(day1) o.out=addDays(now,Math.min(999,Math.floor(ml/use/day1+1e-9))); }
  else if(p.lv) o.left=p.lv.v;
  const ends=[[o.out,'Runs out'],[p.opened&&p.pao?addMonths(p.opened,p.pao):null,'Opened too long'],[p.exp||null,'Expires']].filter(q=>q[0]).sort((a,b)=>a[0]<b[0]?-1:1);
  if(ends.length){ o.end=ends[0][0]; o.why=ends[0][1]; o.days=diffDays(now,o.end); } o.low=!p.off&&o.end!=null&&o.days<=C.low; o.gone=o.end!=null&&o.days<=0; return o;
}
const inCur = (v,from,to) => from===to?v:from==='EUR'?v*C.rate:v/C.rate; // C.rate is how many złoty one euro costs
function spentIn(items,month,cur){ let n=0; for(const p of items) for(const b of p.buys||[]) if(b.price&&b.d.slice(0,7)===month) n+=inCur(b.price,b.cur||'PLN',cur); return n; }

// ---------- patterns: what goes together in your own notes. Never a cause, never a diagnosis
const mid = a => a.reduce((t,v)=>t+v,0)/a.length;
/* Splits your days in two groups by a habit and compares one skin score. It needs five days on each side and a full point of difference */
function patterns(getDays,getDay,S,B){
  const out=[], days=getDays.filter(d=>careX(getDay(d)).q), H=[
    ['sl','after 7 hours of sleep or more','after less sleep',d=>{ const v=getDay(d).sl; return v==null?null:v>=7; }],
    ['sq','after a good night','after a poor night',d=>{ const v=(careX(getDay(d)).q||{}).sq; return v==null||v>4&&v<7?null:v>=7; }],
    ['wt','the day after 2 litres of water or more','the day after less water',d=>{ const v=(careX(getDay(addDays(d,-1))).h||{}).wt; return v==null?null:v>=2; }],
    ['al','the day after no alcohol','the day after a drink',d=>{ const v=(careX(getDay(addDays(d,-1))).h||{}).al; return v==null?null:v===0; }],
    ['ss','on calm days','on stressful days',d=>{ const v=(careX(getDay(d)).h||{}).ss; return v==null||v===5||v===6?null:v<5; }],
    ['ou','on days with an hour outside or more','on days inside',d=>{ const v=(careX(getDay(addDays(d,-1))).h||{}).ou; return v==null?null:v>=1; }],
    ['st','the day after reaching your steps','the day after fewer steps',d=>{ const v=getDay(addDays(d,-1)).st; return v==null?null:v>=(S.stepGoal||STEP_GOAL(Math.max(1,weekOf(S,d)))); }],
    ['m','the day after eating by the plan','the day after eating off plan',d=>{ const q=addDays(d,-1), m=getDay(q).m; if(!m) return null; const n=Object.values(m).filter(Boolean).length; return n>=3; }],
    ['care','after your evening routine','after an evening without it',d=>{ const r=B[addDays(d,-1)]&&B[addDays(d,-1)].r.pm; return !r||r.skip?null:!!r.ok; }]];
  for(const [k,yes,no,f] of H) for(const s of [...SKIN,...EYES.filter(e=>!SKIN.some(q=>q.id===e.id)&&e.id!=='sq')]){ if(k==='sq'&&s.id==='sq') continue; const a=[], b=[]; for(const d of days){ const v=careX(getDay(d)).q[s.id], g=f(d); if(v==null||g==null) continue; (g?a:b).push(v); }
    if(a.length>=5&&b.length>=5){ const x=mid(a), y=mid(b), gap=x-y; if(Math.abs(gap)>=1) out.push({h:k,s:s.id,n:s.n,yes,no,a:x,b:y,na:a.length,nb:b.length,good:gap*s.up>0,gap:Math.abs(gap)}); } }
  return {n:days.length,list:out.sort((p,q)=>q.gap-p.gap).slice(0,5)};
}

// ---------- the calendar file. The iPhone rings from it even when Forma is closed
const icsText = s => String(s).replace(/([\\;,])/g,'\\$1').replace(/\n/g,'\\n');
/* Times have no time zone on purpose: eight in the morning stays eight in the morning wherever you are */
function calendarOf(list,seq,now){
  const z=new Date(now).toISOString().replace(/[-:]|\.\d{3}/g,''), at=(d,m)=>d.replace(/-/g,'')+'T'+toHM(m).replace(':','')+'00';
  const ev=e=>['BEGIN:VEVENT','UID:'+e.id+'@forma','SEQUENCE:'+seq,'DTSTAMP:'+z,'LAST-MODIFIED:'+z,'DTSTART:'+at(e.d,e.t),'DURATION:PT'+(e.min||5)+'M','RRULE:'+e.rule,'SUMMARY:'+icsText(e.n),'DESCRIPTION:'+icsText(e.s||''),'TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0S','DESCRIPTION:'+icsText(e.n),'END:VALARM','END:VEVENT'].join('\r\n');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Forma//Care//EN','CALSCALE:GREGORIAN',...list.map(ev),'END:VCALENDAR',''].join('\r\n');
}
const BYDAY = ['MO','TU','WE','TH','FR','SA','SU'];
/* What goes in the calendar: each routine, the weekly list and the monthly review */
function calendarList(S,from){
  const out=[], on=(d,f)=>{ for(let i=0;i<7;i++) if(f(addDays(d,i))) return addDays(d,i); return d; };
  for(const r of routineIds().map(routine)){ if(!r.on||r.rem===0||C.rem[r.id]===0) continue; weekTimes(S,r,from).forEach(({t,days},j)=>{ out.push({id:'care-'+r.id+(j?'-'+(j+1):''),r:r.id,n:CARE_SAY[r.id]||r.n,s:'Open Forma to tick it off.',t,min:r.min||5,days,d:on(from,d=>days.includes(dow(d))),rule:days.length===7?'FREQ=DAILY':'FREQ=WEEKLY;BYDAY='+days.map(i=>BYDAY[i]).join(',')}); }); }
  const w=C.rem.day, d=on(from,q=>dow(q)===w);
  if(C.rem.wk!==0) out.push({id:'care-week',r:'week',n:CARE_SAY.week,s:'Open Forma, Skin & Grooming.',t:toMin(C.rem.week),min:20,d,rule:'FREQ=WEEKLY;BYDAY='+BYDAY[w]});
  if(C.rem.mo!==0){ let [y,m]=from.split('-').map(Number), f=firstDay(y,m,w); if(f<from){ if(++m>12){ m=1; y++; } f=firstDay(y,m,w); } const t=toMin(C.rem.month||C.rem.week); out.push({id:'care-month',r:'month',n:CARE_SAY.month,s:'Photos, products and a look back.',t:C.rem.wk!==0&&t===toMin(C.rem.week)?t+20:t,min:10,d:f,rule:'FREQ=MONTHLY;BYDAY=1'+BYDAY[w]}); }
  return out;
}
const calendarKey = e => [e.t,e.rule,e.n].join('|'); // changes when the event in your calendar is out of date
