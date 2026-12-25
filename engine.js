/* Forma: pure logic. No page access here, so it can be tested on its own. */

// ---------- dates (local, never UTC)
const pad = n => String(n).padStart(2,'0');
const iso = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const D = s => { const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d,12); };
const addDays = (s,n) => { const d=D(s); d.setDate(d.getDate()+n); return iso(d); };
const diffDays = (a,b) => Math.round((D(b)-D(a))/864e5);
const dow = s => (D(s).getDay()+6)%7;           // 0 = Monday
const today = () => iso(new Date());

/* Weight, height, body fat and calories are never in the code. The app asks once and keeps them on the device. */
const DEFAULTS = {start:'2026-12-28', route:'build', gym:'20:15', gymSat:'12:00', bed:'23:45', wake:'07:30', stepGoal:0};
const hasBody = S => S.weight>0&&S.height>0&&S.bf>0&&S.maint>0;

// ---------- time of day
const toMin = t => { const [h,m]=t.split(':').map(Number); return h*60+m; };
const toHM = m => { m=((m%1440)+1440)%1440; return pad(Math.floor(m/60))+':'+pad(m%60); };

// ---------- phase
const weekOf = (S,date) => Math.floor(diffDays(S.start,date)/7)+1;
function phaseOf(S,date){
  const w=weekOf(S,date), map=roadmap(S.route);
  if(w<1) return {...map[0],w,before:1,k:'hold',light:1,bw:0};
  let p=map.find(x=>w>=x.from&&w<=x.to);
  if(!p) p={id:'after',k:'hold',from:27,to:999,n:'Plan complete',d:'Send your backup to Claude, your coach, for the next six months.'};
  p={...p,w};
  if(p.k==='cut' && S.cutStop && date>=S.cutStop) p={...p,k:'hold',n:'Hold',d:'You stopped the cut. Food is at maintenance.'};
  if(p.k!=='hold' && S.breakFrom && date>=S.breakFrom && date<S.breakTo) p={...p,k:'hold',pause:1,n:'Recovery week',d:'Seven days at maintenance, then you carry on.'};
  // week inside the training block: the count starts again after each light week
  p.bw = p.light?0 : p.from>=26?1 : w-Math.max(0,...map.filter(x=>x.light&&x.to<w).map(x=>x.to));
  return p;
}
const cutEnd = S => addDays(S.start,roadmap(S.route).find(x=>x.id==='cut2').to*7); // the day after the two fat-loss blocks
const effortOf = (p,isoLift) => p.light||p.before ? 4 : EFFORT[Math.min(p.bw,5)-1][isoLift?1:0];

// ---------- calories
const r25 = n => Math.round(n/25)*25;
/* First estimate of maintenance: resting burn from lean mass (Katch-McArdle), times 1.52 for six short
   sessions a week and few steps. The weekly check-in corrects it from real weigh-ins. */
const maintOf = (kg,bf) => r25((370+21.6*kg*(1-bf/100))*1.52);
function targetOf(S,date){
  const p=phaseOf(S,date), avg=S.maint+KIND[p.k].d, rest=dow(date)===6;
  const k=r25(avg+(rest?-230:40)), prot=Math.round((p.k==='cut'?2.3:2.1)*S.weight/5)*5;
  const f=Math.round((p.k==='cut'?.9:1.05)*S.weight/5)*5;
  return {k,p:prot,f,c:Math.round((k-prot*4-f*9)/20)*5,b:35,rest};
}

// ---------- food
const zero = () => ({k:0,p:0,c:0,f:0,b:0});
const plus = (a,b) => { for(const x in a) a[x]+=b[x]; return a; };
function roundG(id,g){
  const f=FOODS[id];
  if(f.u) return Math.max(1,Math.round(g/f.u*(f.u>=100?2:1))/(f.u>=100?2:1))*f.u;
  return g<20 ? Math.max(1,Math.round(g)) : Math.round(g/5)*5;
}
function foodMacro(id,g){ const f=FOODS[id], q=g/100; return {k:f.k*q,p:f.p*q,c:f.c*q,f:f.f*q,b:f.b*q}; }
/* Protein foods shrink a little outside the cut, because you need less protein when you eat more. */
const LEAN = new Set(['chicken','thigh','turkey','beef','salmon','cod','prawns','skyr','twarog','cottage','whites']);
function mealAt(id,s,pf=1){
  const m=MEALS[id];
  if(m.est) return {id,items:[],tot:{...m.est},est:1};
  const items=m.ing.map(([fid,g,fx=0])=>({id:fid,g:roundG(fid,g*(LEAN.has(fid)?pf:1)*(1+(s-1)*fx)),fx}));
  return {id,items,tot:items.reduce((t,i)=>plus(t,foodMacro(i.id,i.g)),zero())};
}
/* One scale factor for the whole day, so the carb portions land on the calorie target. */
function solveScale(ids,target,pf){
  let flex=0; for(const id of ids) for(const [fid,g,fx=0] of MEALS[id].ing||[]) flex+=FOODS[fid].k*g/100*fx;
  if(!flex) return 1;
  let s=1,best=1,gap=1e9; // rounding to whole eggs and 5 g steps moves the total, so correct for it
  for(let i=0;i<8;i++){
    const got=ids.reduce((t,id)=>t+mealAt(id,s,pf).tot.k,0), off=target-got;
    if(Math.abs(off)<gap){gap=Math.abs(off);best=s}
    if(gap<12) break;
    s=Math.min(2,Math.max(.35,s+off/flex));
  }
  return best;
}
const slotsFor = date => dow(date)===6 ? ['breakfast','lunch','snack','dinner'] : ['breakfast','lunch','pre','dinner'];
function menuOf(S,date,day){
  const w=Math.max(1,weekOf(S,date)), base=(w%2?MENUS.A:MENUS.B)[dow(date)], out={}, mode=day&&day.mode;
  for(const s of slotsFor(date)){
    let id=base[s];
    if(mode==='busy'){ if(s==='lunch') id='grabLunch'; if(s==='pre') id='grabPre'; if(s==='dinner'&&dow(date)!==6) id='omelette'; }
    if(mode==='travel') id=s==='breakfast'?'hotelBreakfast':s==='pre'||s==='snack'?'grabPre':'travelMain';
    if(date===S.start&&s==='lunch'&&shopDay(S,addDays(S.start,-1))>=S.start) id='grabLunch';
    if(day&&day.sw&&day.sw[s]&&MEALS[day.sw[s]]) id=day.sw[s];
    out[s]=id;
  }
  return out;
}
function dayFood(S,date,day){
  const menu=menuOf(S,date,day), target=targetOf(S,date), slots=slotsFor(date);
  const pf=phaseOf(S,date).k==='cut'?1:.88, scale=solveScale(slots.map(s=>menu[s]),target.k,pf), meals={};
  for(const s of slots) meals[s]=mealAt(menu[s],scale,pf);
  const tot=slots.reduce((t,s)=>plus(t,meals[s].tot),zero());
  return {menu,target,slots,scale,meals,tot};
}
const swapsFor = slot => Object.keys(MEALS).filter(id=>MEALS[id].slot===(slot==='lunch'||slot==='dinner'?'main':slot));

// ---------- shops, cooking and shopping lists
const shopsOpen = d => !HOLIDAYS[d] && (dow(d)!==6 || OPEN_SUNDAYS.includes(d));
function shopDay(S,cook){ // last open day before the cook
  let d=addDays(cook,-1); while(!shopsOpen(d)) d=addDays(d,-1);
  if(d<addDays(S.start,-4)){ d=addDays(S.start,-1); while(!shopsOpen(d)) d=addDays(d,1); } // first cook after a holiday
  return d;
}
const cookDate = (S,cook) => { const s=shopDay(S,cook); return s>cook?s:cook; };
/* A cook covers fixed day and slot pairs. Offsets are from the cook day. */
const COOKS = {
  6:{n:'Sunday cook', eat:[[1,'lunch'],[2,'lunch'],[3,'lunch'],[1,'dinner'],[2,'dinner']],
     buy:[[0,'*'],[1,'*'],[2,'*'],[3,'breakfast'],[3,'lunch'],[3,'pre']]},
  2:{n:'Wednesday cook', eat:[[1,'lunch'],[2,'lunch'],[3,'lunch'],[0,'dinner'],[1,'dinner'],[2,'dinner']],
     buy:[[0,'dinner'],[1,'*'],[2,'*'],[3,'*']]}
};
const cookOf = (date,slot) => { for(let o=0;o<4;o++){ const k=addDays(date,-o), c=COOKS[dow(k)]; if(c&&c.eat.some(e=>e[0]===o&&e[1]===slot)) return k; } return null; }; // the cook a meal belongs to
function cookDays(S,from,n=2){ const out=[]; for(let i=0;out.length<n&&i<21;i++){ const d=addDays(from,i); if(COOKS[dow(d)]) out.push(d); } return out; }
function gather(S,cook,pairs,getDay){
  const sum={}, meals={};
  for(const [o,slot] of pairs){
    const d=addDays(cook,o); if(d<S.start) continue;
    const f=dayFood(S,d,getDay?getDay(d):null);
    for(const s of slot==='*'?f.slots:[slot]){ const m=f.meals[s]; if(!m||m.est) continue;
      (meals[m.id]=meals[m.id]||[]).push({d,s,m}); for(const it of m.items) sum[it.id]=(sum[it.id]||0)+it.g; }
  }
  return {sum,meals};
}
const cookPlan = (S,cook,getDay) => gather(S,cook,COOKS[dow(cook)].eat,getDay);
const shopList = (S,cook,getDay) => gather(S,cook,COOKS[dow(cook)].buy,getDay).sum;

// ---------- training
function sessionOf(date,day){ return day&&day.ses&&day.ses.id!==undefined ? day.ses.id : WEEK[dow(date)]; }
function modeOf(day){ return (day&&day.ses&&day.ses.mode) || (day&&day.mode==='busy'?'express':day&&day.mode==='travel'?'hotel':'full'); }
function blocksFor(S,date,day){
  const id=sessionOf(date,day); if(!id) return [];
  const ses=SESSIONS[id], mode=modeOf(day), p=phaseOf(S,date), tired=day&&day.ses&&day.ses.tired, sw=(day&&day.ses&&day.ses.sw)||S.exSwap||{};
  let b = mode==='hotel'||mode==='room' ? AWAY[mode][ses.g] : ses.full;
  if(mode==='express') b=b.slice(0,3).map((x,i)=>x.map(([e])=>[e,i?2:3]));
  const used=new Set(b.flat().map(x=>x[0])); // a swap never doubles an exercise in one session
  const pick=e=>{ const a=sw[e]; if(!a||!EX[a]||used.has(a)) return e; used.add(a); return a; };
  return b.map((x,i)=>x.map(([e,n])=>{
    let sets=n;
    if(mode==='full'&&p.k==='build'&&!p.light&&i===0) sets++;
    if(p.light||p.before) sets=Math.ceil(n/2);
    if(tired&&sets>1) sets--;
    return {ex:pick(e), base:e, sets};
  }));
}
const countSets = blocks => blocks.reduce((t,b)=>t+b.reduce((a,x)=>a+x.sets,0),0);
/* Full session: 7 min warm-up, 45 s a set, rests as written, about 2 min to change station,
   4 min cool-down. Express: 4 min warm-up, rests capped at 90 s, no cool-down. */
const restOf = (ex,mode) => mode==='express' ? Math.min(90,EX[ex].r) : EX[ex].r;
function minutesFor(blocks,mode){
  if(!blocks.length) return 0;
  const x=mode==='express'; let s=x?240:660;
  for(const b of blocks){ const n=Math.max(...b.map(y=>y.sets)); s+=n*b.length*45+(n-.5)*restOf(b[b.length-1].ex,mode)+(x?60:105); }
  return Math.round(s/60);
}
/* Hard sets per muscle in a week. The first muscle an exercise names counts 1, helpers count 1/2. */
const GROUPS = [['Chest',/chest/i],['Back',/lats|back/i],['Shoulders',/delts|shoulders/i],['Triceps',/triceps/i],['Biceps',/biceps|brachialis/i],['Quads',/quads/i],['Hamstrings',/hamstrings/i],['Glutes',/glutes/i],['Calves',/calves/i],['Abs',/abs/i],['Inner thighs',/inner/i]];
function volume(S,monday,getDay){
  const out={}, add=(g,n)=>{ out[g]=(out[g]||0)+n; };
  for(let i=0;i<7;i++){ const d=addDays(monday,i);
    for(const x of blocksFor(S,d,getDay?getDay(d):null).flat()){
      const e=EX[x.ex], m=[...new Set(e.m.split(', ').map(t=>GROUPS.find(g=>g[1].test(t))).filter(Boolean).map(g=>g[0]))], half=new Set(m.slice(1));
      if(!e.iso){ if(m[0]==='Chest'){ half.add('Triceps'); half.add('Shoulders'); } if(m[0]==='Shoulders') half.add('Triceps'); if(m[0]==='Back'){ half.add('Biceps'); if(/row/i.test(e.n)) half.add('Shoulders'); } }
      add(m[0],x.sets); for(const h of half) add(h,x.sets/2);
    } }
  return Object.entries(out).sort((a,b)=>b[1]-a[1]);
}
const e1rm = (w,r) => w*(1+Math.min(r,15)/30);
/* hist = newest first: [{d, sets:[[kg,reps],...]}]. Double progression. */
function nextLoad(exId,hist,sets,light){
  const x=EX[exId], last=hist[0];
  if(!last||!last.sets.length) return {kg:null,reps:x.hi,why:'First time: pick a load you could lift '+(x.hi+2)+' times.'};
  const kg=Math.max(...last.sets.map(s=>s[0]||0)), top=last.sets.filter(s=>(s[0]||0)===kg);
  const least=Math.min(...top.map(s=>s[1])), best=Math.max(...top.map(s=>s[1]));
  if(light) return {kg,reps:x.lo,why:'Light week: same load, stop early.'};
  if(x.kg===0) return {kg:0,reps:Math.min(x.hi,best+1),why:'Last time '+best+' reps. Beat it by one.'};
  if(least>=x.hi&&top.length>=Math.min(2,sets)) return {kg:kg+x.inc,reps:x.lo,up:1,why:'You hit '+x.hi+' on every set. Add '+x.inc+' kg.'};
  return {kg,reps:Math.min(x.hi,least+1),why:'Last time '+kg+' kg × '+top.map(s=>s[1]).join(', ')+'. Add a rep.'};
}

// ---------- trends
function avg7(get,end){ let t=0,n=0; for(let i=0;i<7;i++){ const v=get(addDays(end,-i)); if(v){t+=v;n++;} } return n>=3?{v:t/n,n}:null; }
function navyBf(waist,neck,height){ if(!(waist>neck+10)) return null; const v=495/(1.0324-.19077*Math.log10(waist-neck)+.15456*Math.log10(height))-450; return v>3&&v<45?v:null; }

/* Weekly decision. a = {rate %, rate2 % per week over two weeks, days, adherence 0-1, steps, stepGoal, bad, lifts, phase, firstWeek} */
function decide(a){
  const R=(tone,t,d,dm=0,extra={})=>({tone,t,d,dm,...extra});
  const k=a.phase.k;
  if(k==='cut'&&(a.bad>=2||a.lifts>=3)) return R('warn','Take a recovery week',
    a.lifts>=3?'Three or more lifts dropped by over 5%. Eat at maintenance for 7 days, then carry on.':'Your body is asking for a break. Eat at maintenance for 7 days, then carry on.',0,{brk:1});
  if(a.firstWeek) return R('info','Too early to judge','Early changes on the scale are mostly water. Change nothing.');
  if(a.rate==null) return R('info','Not enough weigh-ins yet','I need at least 3 weigh-ins in each of the last two weeks. Change nothing.');
  const r=a.rate, r2=a.rate2==null?r:a.rate2;
  if(k==='cut'){
    if(r<=-.95) return R('warn','Too fast: eat 100 kcal more','You lost '+Math.abs(r).toFixed(1)+'% this week. Above 0.7% you start to pay with muscle.',100);
    if(r2<=-.3) return R('good','On track: change nothing','You are losing '+Math.abs(r2).toFixed(1)+'% a week. The target is 0.35 to 0.7%.');
    if(a.adherence<.75) return R('info','Fix the basics first','You logged '+Math.round(a.adherence*100)+'% of your meals. Reach 85% for a week before we cut food.');
    if(a.steps&&a.steps<a.stepGoal-1200) return R('info','Walk more before eating less','You average '+Math.round(a.steps/100)*100+' steps. Reach '+a.stepGoal+' first.');
    if(a.rate2==null) return R('info','Slow week: hold','One flat week is normal. If next week is flat too, I cut 100 kcal.');
    return R('warn','Two slow weeks: eat 100 kcal less','The cut comes from your carb portions. Protein stays the same.',-100);
  }
  if(k==='hold'){
    if(r2>.35) return R('warn','Drifting up: eat 100 kcal less','You gained '+r2.toFixed(1)+'% a week at maintenance.',-100);
    if(r2<-.35) return R('warn','Still losing: eat 100 kcal more','You are meant to hold your weight now.',100);
    return R('good','Holding steady: change nothing','Your weight is stable. That is the goal of this phase.');
  }
  if(r2>.4) return R('warn','Gaining too fast: eat 100 kcal less','Above 0.25% a week, more of the gain is fat.',-100);
  if(r2<.05) return R('warn','Not gaining: eat 100 kcal more','You need a small surplus to build.',100);
  return R('good','On track: change nothing','You are gaining '+r2.toFixed(2)+'% a week. The target is 0.1 to 0.25%.');
}

/* Planned weight: 0.35 kg a week down in the cut, 0.12 kg a week up in the build. */
function planWeight(S,date){
  let w=S.weight; const n=diffDays(S.start,date);
  for(let i=0;i<n;i++){ const k=phaseOf(S,addDays(S.start,i)).k; w+=k==='cut'?-.05:k==='build'?.017:0; }
  return w;
}

/* The two years after the plan, from the studies in SOURCES: build at 0.1% a week with every sixth week light, and lose fat for
   a few weeks each winter at 0.5% a week. Goal: 1 to 2 kg more muscle, at 10% body fat. */
function roadAfter(S){
  const lean=S.weight*(1-S.bf/100), at10=g=>(lean+g)/.9, w26=planWeight(S,addDays(S.start,182));
  const walk=n=>{ let w=26, v=w26;
    return [['build',30-n],['hold',2],['cut',n],['hold',2],['build',48-n],['hold',2],['cut',n],['hold',2],['build',18]].map(([k,m])=>{
      const a=w, v0=v; w+=m; v*=k==='build'?1+.001*Math.round(m*5/6):k==='cut'?1-.005*m:1; return {k,a,b:w,v0,v1:v,from:addDays(S.start,a*7),to:addDays(S.start,w*7-1)}; }); };
  const end=l=>l[l.length-1].v1, miss=l=>Math.abs(end(l)-at10(1)), legs=[3,4,5,6,7,8,9,10].map(walk).sort((x,y)=>miss(x)-miss(y))[0];
  return {legs, cut:legs[2].b-legs[2].a, end:end(legs), goal:miss(legs)<1?[1,2].map(g=>Math.round(at10(g))):null, fat:Math.round(S.weight-lean-at10(1.5)*.1)};
}

/* Clock times for the day, built around the gym time. */
function clock(S,date){
  const i=dow(date), wake=toMin(S.wake), bed=toMin(S.bed)<720?toMin(S.bed)+1440:toMin(S.bed);
  const c={wake, bed, coffee:Math.floor((bed-570)/30)*30};
  if(i===6) return {...c,wake:wake+60,breakfast:wake+120,cardio:wake+210,lunch:wake+360,cook:wake+450,snack:wake+540,checkin:wake+630,dinner:wake+690};
  const g=toMin(i===5?S.gymSat:S.gym);
  if(g>=900) return {...c,breakfast:wake+30,lunch:780,pre:g-135,gym:g,dinner:g+80,shop:g-180,cook:g-105};
  if(g>=600) return {...c,breakfast:wake+30,pre:g-75,gym:g,lunch:g+80,shop:g+180,cook:g+240,dinner:1140};
  return {...c,pre:g-45,gym:g,breakfast:g+75,lunch:780,shop:1050,cook:1080,dinner:1170};
}
