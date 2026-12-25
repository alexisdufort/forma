/* Forma: interface. Data files and engine.js load first. */
const $ = (s,r=document) => r.querySelector(s), $$ = (s,r=document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const num = v => { const n=parseFloat(String(v).replace(',','.')); return isFinite(n)?n:null; };
const numOf = (k,v) => { if(k!=='st') return num(v); const d=String(v??'').replace(/[.,]\d{0,2}$/,'').replace(/\D/g,''); return d?+d:null; }; // steps: "8,700" is a thousand separator
const trim = n => String(Math.round(n*100)/100);
const dfmt = (s,o) => new Intl.DateTimeFormat('en-GB',o).format(D(s));
const longDate = s => dfmt(s,{weekday:'long',day:'numeric',month:'long'});
const shortDate = s => dfmt(s,{day:'numeric',month:'short'});
const relDay = s => { const n=diffDays(today(),s); return n===0?'Today':n===1?'Tomorrow':n===-1?'Yesterday':dfmt(s,{weekday:'long'}); };
const mmss = s => Math.floor(s/60)+':'+pad(Math.floor(s%60));
const range = x => x.lo+'–'+x.hi;
const many = (n,w) => n+' '+w+(n===1?'':'s');
const DAYS = ['M','T','W','T','F','S','S'];

/* ---------- storage: this device first, then your private space in Claude when the page runs there.
   Each record carries u (when it last changed) and b (the version your Claude space has).
   While u and b differ, a change is still waiting to be sent. */
const LS='forma:', DB={};
let S;
const loadS = () => { S={...DEFAULTS,...(DB.settings||{})}; };
const stamp = () => Date.now()+Math.random(); // unique, even when two devices save in the same millisecond
const isMap = o => !!o&&typeof o==='object'&&!Array.isArray(o);
const blend = (a,b) => { if(!isMap(a)||!isMap(b)) return b; const o={...a}; for(const k in b) o[k]=k in a?blend(a[k],b[k]):b[k]; return o; }; // b wins, and nothing that only a has is lost
const store = {
  col:null, dirty:new Set(), t:0, busy:false, lag:0, tries:0, first:true, state:'local', hint:'',
  load(){ try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(k.startsWith(LS)) DB[k.slice(LS.length)]=JSON.parse(localStorage.getItem(k)); } }catch(e){} loadS(); if(window.claude&&claude.use) this.state='wait'; },
  keep(k){ try{ localStorage.setItem(LS+k,JSON.stringify(DB[k])); }catch(e){} },
  drop(k){ delete DB[k]; try{ localStorage.removeItem(LS+k); }catch(e){} },
  put(k,v){ DB[k]={...clone(v),u:stamp(),b:(DB[k]||{}).b}; this.keep(k); if(k==='settings') loadS(); this.push(k); },
  push(k){ this.dirty.add(k); this.later(600); },
  later(ms){ if(!this.col) return; clearTimeout(this.t); this.t=setTimeout(()=>this.pump(),ms); },
  async pump(){ // one write at a time
    if(this.busy||!this.col) return; this.busy=true;
    for(const k of [...this.dirty]){
      this.dirty.delete(k);
      try{ await this.send(k); this.lag=0; this.state='synced'; }
      catch(e){
        const c=(e&&e.code)||''; this.state='error';
        if(/argument|transform|quota/.test(c)) continue; // this record cannot be sent, so it stays on this device
        this.dirty.add(k); if(/revoked|granted|capability/.test(c)) this.col=null; else this.lag=Math.min(60000,(this.lag||1500)*2); break;
      }
    }
    this.busy=false; if(this.dirty.size) this.later(this.lag||600);
  },
  async send(k){
    const ref=this.col.doc(k); if(!DB[k]) return ref.delete();
    const s=await ref.get(), v=s.exists?s.data():null; if(!DB[k]) return ref.delete();
    if(v&&k!=='wipe'&&v.u!==DB[k].b&&v.u!==DB[k].u&&(v.u||0)>=this.erased()){ const b=DB[k].b; DB[k]={...blend(clone(v),DB[k]),u:stamp(),b}; this.keep(k); this.show(); } // another device changed it too
    const out=clone(DB[k]); delete out.b; await ref.set(out);
    if(DB[k]){ DB[k].b=out.u; this.keep(k); }
  },
  async connect(){
    if(!window.claude||!claude.use) return;
    const empty=()=>this.state==='wait'&&!hasBody(S); this.state='wait';
    setTimeout(()=>{ if(empty()){ this.hint='wait'; this.show(); } },2500);
    setTimeout(()=>{ if(empty()){ this.hint='slow'; this.show(); } },10000);
    const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]), id=user&&await user.id();
    if(!db||!id){ this.settle('local'); return; }
    this.col=db.collection('data/users/'+id); this.listen(); if(this.dirty.size) this.later(600);
  },
  listen(){
    this.col.onSnapshot(snap=>{
      const sure=!snap.metadata.fromCache, seen={}, w=snap.docs.find(q=>q.id==='wipe'), at=Math.max((w&&w.data().at)||0,this.erased()); let changed=false;
      for(const q of snap.docs){
        const k=q.id, v=q.data(), mine=DB[k]; seen[k]=1;
        if(k!=='wipe'&&(v.u||0)<at){ if(sure) this.push(k); continue; } // erased on another device: remove what is left
        if(q.metadata.hasPendingWrites) continue; // my own change, on its way
        if(mine&&mine.u===v.u){ if(mine.b!==v.u){ mine.b=v.u; this.keep(k); } continue; }
        if(mine&&mine.u!==mine.b){ if(sure) this.push(k); continue; } // changed in both places: send() blends them
        if(!mine||v.u>mine.u){ DB[k]={...clone(v),b:v.u}; this.keep(k); changed=true; }
      }
      if(this.sweep()) changed=true;
      if(sure){ if(this.first){ this.first=false; for(const k in DB) if(!seen[k]) this.push(k); } this.settle('synced'); }
      if(changed) this.show();
    },e=>{ this.settle('error'); if(e&&e.code==='unavailable'&&this.tries++<5) setTimeout(()=>this.listen(),30000); });
  },
  settle(s){ const first=this.state==='wait'; this.state=s; if(this.hint||(first&&!hasBody(S))){ this.hint=''; this.show(); } },
  show(){ loadS(); softRender(); },
  erased(){ return (DB.wipe||{}).at||0; },
  sweep(){ let n=0; for(const k of Object.keys(DB)) if(k!=='wipe'&&(DB[k].u||0)<this.erased()){ this.drop(k); n++; } return n; },
  wipe(){ const ks=Object.keys(DB).filter(k=>k!=='wipe'); this.put('wipe',{at:Date.now()+1}); for(const k of ks){ this.drop(k); this.push(k); } loadS(); }
};
const demo = d => UI.pl&&UI.pl.demo&&UI.pl.d===d; // a practice workout is never saved
const day = d => demo(d)?UI.pl.demo:DB['d-'+d]||{};
const setDay = (d,fn) => { if(demo(d)) return fn(UI.pl.demo); const x=clone(day(d)); delete x.u; fn(x); store.put('d-'+d,x); };
const setS = o => { const x={...(DB.settings||{}),...o}; delete x.u; store.put('settings',x); };
const daysWith = f => Object.keys(DB).filter(k=>k.startsWith('d-')&&f(DB[k])).map(k=>k.slice(2)).sort();

/* ---------- screen state */
const UI = {tab:'today',date:today(),seen:today(),eat:'week',shop:null,health:'body',span:90,sheet:null,form:{},pl:null};
const clampDate = () => UI.date<S.start?S.start:UI.date;
const kindC = p => p.light?'rest':p.k==='cut'?'train':p.k==='build'?'food':'body'; // checked for colour-blind readers
const goalSteps = d => S.stepGoal||STEP_GOAL(weekOf(S,d));
let tap; // Android vibrates. On an iPhone a hidden system switch gives the same light tap.
function buzz(){ try{ if(navigator.vibrate) return navigator.vibrate(8); if(!tap){ tap=document.createElement('label'); tap.innerHTML='<input type="checkbox" switch>'; tap.style.display='none'; document.body.append(tap); } tap.click(); }catch(e){} }
let toastT; const toast = t => { const e=$('#toast'); e.textContent=t; e.className='on'; clearTimeout(toastT); toastT=setTimeout(()=>e.className='',2400); };

/* ---------- small pieces */
const tile = (ic,c,cls='') => `<span class="tile t-${c} ${cls}">${ICONS[ic]?ico(ic):ic}</span>`; // an icon name, or short text
const go = ico('right');
const row = ({ic,c,t,s,r='',a}) => `<button class="row ${ic?'':'plain'}" data-a="${a}">${ic?tile(ic,c):''}<span class="row-b"><b>${t}</b>${s?`<small>${s}</small>`:''}</span><span class="row-r">${r}${go}</span></button>`;
const check = (on,a,label,c='good') => `<button class="ck ${UI.pop===a?'pop':''}" style="--c:var(--${c})" aria-pressed="${!!on}" aria-label="${esc(label)}" data-a="${a}"><i>${ico('check')}</i></button>`;
const SEGS={}, seg = (opts,cur,act,cls='') => {
  const w=opts.map(o=>o[1].length+6), all=w.reduce((a,b)=>a+b,0), at=opts.findIndex(o=>o[0]===cur);
  const to=at<0?[0,0]:[w.slice(0,at).reduce((a,b)=>a+b,0)/all,w[at]/all], from=SEGS[act]||to; SEGS[act]=to;
  return `<div class="seg ${cls} ${at<0?'none':''}" style="grid-template-columns:${w.map(n=>`minmax(0,${n}fr)`).join(' ')};--x:${from[0]};--w:${from[1]}" data-to="${to.join('|')}">${opts.map(([k,n])=>`<button aria-pressed="${k===cur}" data-a="${act}|${k}">${n}</button>`).join('')}</div>`;
};
const slide = root => requestAnimationFrame(()=>requestAnimationFrame(()=>$$('.seg',root).forEach(e=>{ const [x,w]=e.dataset.to.split('|'); e.style.setProperty('--x',x); e.style.setProperty('--w',w); })));
const head = (t,sub,wash,right='') => `<header class="bar"><span>${t}</span></header><div class="wash" style="--w1:color-mix(in srgb,var(--${wash[0]}) 62%,transparent);--w2:color-mix(in srgb,var(--${wash[1]}) 55%,transparent)"></div><div class="head"><div><p>${sub}</p><h1>${t}</h1></div>${right||`<button class="round" data-a="sheet|settings" aria-label="Settings">${ico('tune')}</button>`}</div>`;
const list = (a,c) => `<ul class="dots" style="--c:var(--${c||'ink3'})">${a.map(x=>`<li>${x}</li>`).join('')}</ul>`;
function qty(id,g){
  const f=FOODS[id];
  if(f.u){ const n=Math.round(g/f.u*2)/2, w=n%1?(n>1?Math.floor(n)+'½':'½'):n; return w+' '+(n>1?f.un[1]:f.un[0]); }
  if(id==='milk') return Math.round(g)+' ml';
  return g>=1000?trim(Math.round(g/10)/100)+' kg':Math.round(g)+' g';
}

/* ---------- progress for a day */
function progress(d){
  const x=day(d), f=dayFood(S,d,x), eaten=f.slots.reduce((t,s)=>x.m&&x.m[s]?plus(t,f.meals[s].tot):t,zero());
  const sid=sessionOf(d,x), blocks=blocksFor(S,d,x), planned=countSets(blocks), log=(x.ses&&x.ses.log)||{};
  const sets=Object.values(log).reduce((t,a)=>t+a.length,0), goal=goalSteps(d);
  const tr=sid?(x.ses&&x.ses.done?1:planned?Math.min(1,sets/planned):0):(x.tk&&x.tk.cardio?1:0);
  const v=[tr,Math.min(1,eaten.k/(f.tot.k||1)),Math.min(1,(x.st||0)/goal)];
  return {x,f,eaten,sid,planned,sets,goal,v,all:(v[0]+v[1]+v[2])/3};
}
const arcLen = (r,f=1) => +(1.5*Math.PI*r*f).toFixed(2); // three quarters of a circle
const arcs = v => `<svg viewBox="0 0 160 160" aria-hidden="true"><defs>${['train','food','move'].map((c,i)=>`<linearGradient id="g${i}"><stop style="stop-color:var(--${c})"/><stop offset="1" style="stop-color:var(--${c}2)"/></linearGradient>`).join('')}</defs>${[71,52,33].map((r,i)=>{ const l=arcLen(r), a=`cx="80" cy="80" r="${r}" stroke-dasharray="${l} 999"`; return `<circle ${a} stroke="var(--${['train','food','move'][i]})" opacity=".17"/><circle class="v" ${a} stroke="url(#g${i})" style="stroke-dashoffset:${l*(1-(UI.arc?UI.arc[i]:0))};opacity:${UI.arc&&UI.arc[i]?1:0}" data-v="${v[i]}" data-l="${l}"/>`; }).join('')}</svg>`;

function weekStrip(){
  const d=UI.date, mon=addDays(d,-dow(d)), p=phaseOf(S,d);
  const label=p.before?'Before the start':p.id==='after'?p.n:'Week '+p.w+' · '+p.n;
  return `<div class="weekbar"><span>${label}</span><div>${d!==today()?`<button class="now" data-a="date|${today()}">Today</button>`:''}<button data-a="date|${addDays(d,-7)}" aria-label="Previous week">${ico('left')}</button><button data-a="date|${addDays(d,7)}" aria-label="Next week">${ico('right')}</button></div></div>
  <div class="week">${DAYS.map((n,i)=>{ const x=addDays(mon,i), pr=x>=S.start&&x<=today()?progress(x).all:0;
    return `<button data-a="date|${x}" ${x===d?'aria-current="date"':''} class="${x===today()?'is-today':''}" aria-label="${longDate(x)}">${n}<span class="d"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.6" stroke-dasharray="${arcLen(15.6)} 999"/>${pr>.01?`<circle cx="18" cy="18" r="15.6" stroke-dasharray="${arcLen(15.6,pr)} 999"/>`:''}</svg>${D(x).getDate()}</span>${UI.tab==='train'?`<em>${x<S.start?'':(q=>q?SESSIONS[q].n.split(' ')[0]:'Cardio')(sessionOf(x,day(x)))}</em>`:''}</button>`; }).join('')}</div>`;
}

/* ---------- today */
const mealsOily = f => f.slots.some(s=>MEALS[f.menu[s]].oily);
const PREP = S => [
  ['moje','Fill in the free NFZ health check','In the mojeIKP app, under Profilaktyka. The referral can take 30 days, so start now.','sheet|check|moje'],
  ['blood1','Blood test on '+dfmt(S.start,{weekday:'long',day:'numeric',month:'long'}),'Before 10:00, fasting, after 3 days without hard training. Not possible? The app moves it to '+dfmt(bloodDays(S,1)[0].d,{day:'numeric',month:'long'})+'.','goblood'],
  ['kit','Buy the kit','Kitchen scale, 8 glass boxes, tape measure, upper-arm blood pressure monitor.',''],
  ['photo','Take day-one photos','Front, side and back. Morning, same light, same spot. Keep them in your private album.',''],
  ['times','Check your times','Gym, bedtime and wake time set your whole day.','sheet|settings'],
  ['label','Read your supplement labels','Add up vitamin B6 across all of them. Stay under 12 mg a day.','gosupp']
];
/* The first blood test is on day one. Not ticked and no results? Then it moves to the first light week. */
const tests = () => { const next=bloodDays(S,1)[0].d; return bloodDays(S,today()>S.start&&!(day(S.start).tk||{}).blood&&!Object.keys(DB).some(k=>k.startsWith('labs-')&&k.slice(5)<next)); };
function timeline(d){
  const x=day(d), c=clock(S,d), f=dayFood(S,d,x), i=dow(d), tk=x.tk||{}, out=[], w=weekOf(S,d), sid=sessionOf(d,x);
  const add=(t,o,after=0)=>out.push({t,o:t+after,...o}), tick=k=>({done:!!tk[k],chk:'tick|'+k});
  add(c.wake,{ic:'scale',c:'body',n:'Weigh in',s:x.w?trim(x.w)+' kg':'Before you eat or drink',done:!!x.w,open:'sheet|num|w',chk:'sheet|num|w'});
  const blood=(d===S.start?bloodDays(S):tests()).find(b=>b.d===d);
  if(blood) add(c.wake+10,{ic:'tube',c:'train',n:'Blood test: '+blood.n.toLowerCase(),s:'Fasting, before 10:00',open:'goblood',...tick('blood')});
  if(w===1||i===6) add(c.wake+5,{ic:'pulse',c:'train',n:'Blood pressure',s:x.bp?x.bp[0]+'/'+x.bp[1]:'After 5 minutes sitting',done:!!x.bp,open:'sheet|bp',chk:'sheet|bp'});
  if(i===6&&w%2) add(c.wake+15,{ic:'cam',c:'grey',n:'Progress photos',s:'Front, side, back. Same light and spot',open:'',...tick('photo')});
  for(const s of f.slots){ const m=f.meals[s]; add(c[s],{ic:MEALS[m.id].ic,c:'food',n:MEALS[m.id].n,s:SLOTS[s]+' · '+fmt(m.tot.k)+' kcal',done:!!(x.m&&x.m[s]),open:'sheet|meal|'+s,chk:'ate|'+s}); }
  add(c.breakfast,{ic:'pill',c:'supp',n:'Morning supplements',s:mealsOily(f)?'Creatine, vitamin D. No omega-3 today':'Creatine, vitamin D, omega-3',open:'sheet|stack|am',...tick('am')},1);
  add(c.lunch-15,{ic:'drop',c:'supp',n:'Psyllium in water',s:'5 g in 300 ml, before lunch',open:'sheet|supp|psyllium',...tick('mid')});
  if(!(sid&&c.gym<900)) add(c.lunch+30,{ic:'walk',c:'move',n:'15-minute walk',s:'Goal today: '+fmt(goalSteps(d))+' steps',open:'sheet|num|st',...tick('walk')});
  add(c.coffee,{mark:'Last coffee of the day',ic:'coffee'});
  for(const {k,shop,cook} of jobsOn(d)){
    if(shop) add(c.shop||c.cook-60,{ic:'cart',c:'food',n:'Shop for '+(cook?'today':'the '+cookName(k)),s:shopsOpen(addDays(d,1))?'Your list is ready':'Large shops are closed tomorrow',open:'goshop|'+k,...tick('shop')});
    if(cook) add(c.cook,{ic:'pot',c:'food',n:cookName(k),s:'About 70 min for 3 days',open:'sheet|cook|'+k,...tick('cook')}); }
  if(sid){ const b=blocksFor(S,d,x); add(c.gym||c.cardio,{ic:'train',c:'train',n:SESSIONS[sid].n+', '+SESSIONS[sid].f.toLowerCase(),s:x.ses&&x.ses.done?'Done':countSets(b)+' sets · about '+minutesFor(b,modeOf(x))+' min',done:!!(x.ses&&x.ses.done),open:'tab|train',chk:'sesdone'}); }
  else { const k=cardioOf(d); add(c.cardio,{ic:'pulse',c:'move',n:CARDIO[k].n,s:CARDIO[k].min+' minutes',open:'sheet|cardio',...tick('cardio')}); }
  if(i===6&&w>=1) add(c.checkin,{ic:'chart',c:'rest',n:'Weekly check-in',s:'2 minutes. Your calories for next week',done:!!DB['c-'+d],open:'sheet|checkin',chk:'sheet|checkin'});
  add(c.dinner,{ic:'pill',c:'supp',n:'Magnesium',s:'200 mg with dinner',open:'sheet|supp|magnesium',...tick('pm')},1);
  add(c.bed,{ic:'moon',c:'rest',n:'Lights out',s:trim((clock(S,addDays(d,1)).wake+1440-c.bed)/60)+' hours until your alarm',open:'sheet|evening',...tick('bed')});
  return out.sort((a,b)=>a.o-b.o);
}
const jobsOn = d => { const out=[]; for(let j=-1;j<8;j++){ const k=addDays(d,j); if(!COOKS[dow(k)]||k<addDays(S.start,-1)) continue; const shop=shopDay(S,k)===d, cook=cookDate(S,k)===d; if(shop||cook) out.push({k,shop,cook}); } return out; }; // shopping and cooking on a day
const mark = (bl,i,j) => (i+1)+(bl.length>1?'ab'[j]:''); // 1, 2, 3a, 3b
const cardioOf = d => { const p=phaseOf(S,d); return p.light||(p.from>1&&p.from<26?p.bw+1:p.w)%2?'easy':'intervals'; }; // start easy, then alternate. After a light week, start hard
function notes(d){
  const out=[], p=phaseOf(S,d), N=(ic,c,t,s,a='')=>out.push(`<${a?'button':'div'} class="note t-${c}" ${a?`data-a="${a}"`:''}>${tile(ic,c)}<span><b>${t}</b><small>${s}</small></span></${a?'button':'div'}>`);
  if(d===S.start&&shopDay(S,addDays(d,-1))===d) N('cart','food','Shops reopen today','They have been closed since Christmas Eve. Have what is at home for breakfast, buy lunch out, then shop and cook after work.');
  if(p.id==='after') N('plan','move','Your plan is complete','Tap to send your backup to Claude, your coach. Your next six months start from your real results.','export');
  else if(d===S.start||d>S.start&&phaseOf(S,addDays(d,-1)).id!==p.id) N('plan',kindC(p),p.n+' starts today',p.d);
  const t=tests().find(b=>b.d===addDays(d,1)); if(t) N('tube','train','Blood test tomorrow morning','Finish dinner by 22:00, then only water.','goblood');
  if(HOLIDAYS[d]) N('cal','supp',HOLIDAYS[d]+' in Poland','Large shops are closed today. Check your gym\'s hours too.');
  if(d.endsWith('-12-31')) N('cal','supp','New Year\'s Eve','Gyms and shops often close early. Train in the daytime.');
  const x=day(d); if(x.mode==='busy') N('bolt','supp','Busy day','25-minute session, shop-bought lunch and a 15-minute dinner.');
  if(x.mode==='travel') N('plane','move','Travel day','Hotel gym session and restaurant meals. Aim for protein at every meal and the rest falls into place.','eat|out');
  return out.join('');
}
/* steps: a number for any day, or one weekly average on Sunday */
const stepAvg = () => { const v=[...Array(7)].map((_,i)=>day(addDays(today(),-i)).st).filter(Boolean); return v.length?v.reduce((t,x)=>t+x,0)/v.length:null; };
const stepWeeks = () => { const e=roadmap(S.route).find(x=>x.id==='light2').to, s=weekOf(S,today())>e?e:0; return [...Array(s?26-e:e)].map((_,i)=>{ const f=addDays(S.start,(s+i)*7), v=[...Array(7)].map((_,j)=>day(addDays(f,j)).st).filter(Boolean); return {n:s+i+1,f,goal:goalSteps(f),v:v.length?v.reduce((t,x)=>t+x,0)/v.length:null}; }); };
const stepCard = d => { if(d>today()) return ''; const v=day(d).st, g=goalSteps(d); return `<button class="card walked" data-a="sheet|num|st"><span class="row-b"><span class="h">${ico('walk')}Steps</span><b class="${v==null?'empty':''}">${v==null?'Add':fmt(v)} <small>${v==null?'goal':'of'} ${fmt(g)}</small></b></span><span class="plus">${ico('plus')}</span><span class="track"><i style="width:${Math.min(1,(v||0)/g)*100}%"></i></span></button>`; };
const stepHealth = () => { const v=stepAvg(), g=goalSteps(today()), full=stepWeeks().slice(-3).some(w=>w.v); // no room for the goal in the chart: say it above
  return `<section class="card"><div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px"><div><small>${v?'Steps, 7-day average'+(full?' · goal '+fmt(g):''):'Steps, your goal'}</small><div class="big">${fmt(v||g)} <small>a day</small></div></div><button class="link" data-a="sheet|num|st" style="padding:8px 0;white-space:nowrap">Add steps</button></div><div class="chart" data-chart="st" style="height:142px"></div></section>`; };
const VIEWS = {
  today(){
    const d=UI.date, t=today(), title=relDay(d);
    if(d<S.start){
      const n=diffDays(d,S.start), done=S.prep||{};
      return head(title,longDate(d),['train','supp'])+weekStrip()+
      `<section class="hero rest"><p>Your plan starts</p><h2>${n===1?'Tomorrow':'In '+n+' days'}</h2><ul><li><b>${shortDate(S.start)}</b>first day</li><li><b>26</b>weeks</li><li><b>${trim(planWeight(S,cutEnd(S)))} kg</b>target in ${dfmt(addDays(cutEnd(S),-1),{month:'long'})}</li></ul><button class="btn" data-a="date|${S.start}">Preview day one</button></section>${d===addDays(S.start,-1)?notes(d):''}${stepCard(d)}
      <h2>Get ready</h2><section class="card flush">${PREP(S).map(([k,a,b,o])=>`<div class="tl-i"><button class="tl-m" ${o?`data-a="${o}"`:`data-a="prep|${k}"`}><span class="row-b"><b>${a}</b><small>${b}</small></span></button>${check(done[k],'prep|'+k,a)}</div>`).join('')}</section>${shopDay(S,addDays(S.start,-1))===S.start?`<p class="foot">Large shops are closed until ${longDate(S.start)}, so your first shop and cook happen on day one.</p>`:''}`;
    }
    const p=progress(d), tl=timeline(d), now=new Date(), mins=now.getHours()*60+now.getMinutes();
    const next=d===t?tl.findIndex(x=>!x.mark&&!x.done&&x.t>=mins-75):-1;
    const L=(c,n,a,b,u,act)=>`<button class="t-${c}" data-a="${act}"><i></i><span>${n}</span><b>${a} <small>of ${b} ${u}</small></b></button>`;
    const S4=(ic,c,n,v,u,a)=>`<button class="stat" style="--ct:var(--${c}-t)" data-a="${a}"><span class="h">${ico(ic)}${n}</span><b class="${v==null?'empty':''}">${v==null?'Add':v+' <small>'+u+'</small>'}</b></button>`;
    return head(title,longDate(d),['train','supp'])+weekStrip()+
    `<section class="card dial"><div class="arcs" role="img" aria-label="${Math.round(p.all*100)}% of the day done">${arcs(p.v)}<div>${Math.round(p.all*100)}%</div></div>
      <div class="leg">${p.sid?L('train','Training',p.x.ses&&p.x.ses.done&&!p.sets?p.planned:p.sets,p.planned,'sets','tab|train'):L('train','Cardio',p.v[0],1,'session','sheet|cardio')}${L('food','Food',fmt(p.eaten.k),fmt(p.f.target.k),'kcal','eat|day')}${L('move','Steps',fmt(p.x.st||0),fmt(p.goal),'','sheet|num|st')}</div>
      ${seg([['normal','Normal day'],['busy','Busy'],['travel','Travel']],p.x.mode||'normal','mode')}</section>`+
    notes(d)+
    `<h2>${d===t?'Your day':'The plan'}</h2><section class="card tl">${tl.map((x,i)=>x.mark?`<div class="tl-n"><span class="tl-t">${toHM(x.t)}</span>${ico(x.ic)}<span>${x.mark}</span></div>`:
      `<div class="tl-i ${x.done?'done':''} ${i===next?'next':''}"><button class="tl-m" data-a="${x.open||x.chk}"><span class="tl-t">${toHM(x.t)}</span>${tile(x.ic,x.c)}<span class="row-b"><b>${x.n}</b><small>${x.s}</small></span></button>${check(x.done,x.chk,x.n,x.c==='grey'?'good':x.c)}</div>`).join('')}</section>
    ${d>t?'':`<h2>Log</h2><section class="tiles">${S4('scale','body','Weight',p.x.w?trim(p.x.w):null,'kg','sheet|num|w')}${S4('bed','rest','Sleep',p.x.sl?trim(p.x.sl):null,'hours','sheet|num|sl')}${S4('walk','move','Steps',p.x.st?fmt(p.x.st):null,'','sheet|num|st')}${S4('ruler','supp','Waist',p.x.wa?trim(p.x.wa):null,'cm','sheet|num|wa')}</section>`}`;
  },

  train(){
    const d=clampDate(), x=day(d), p=phaseOf(S,d), sid=sessionOf(d,x), mode=modeOf(x), b=blocksFor(S,d,x), ses=x.ses||{};
    const eff=[effortOf(p,0),effortOf(p,1)];
    const sub=p.light?'Light week: stop 4 reps before failure':'Stop '+many(eff[0],'rep')+' before failure'+(eff[1]?', '+eff[1]+' on small lifts':'. Take small lifts to failure');
    let hero;
    if(!sid){ const k=cardioOf(d), done=x.tk&&x.tk.cardio;
      hero=`<section class="hero ${done?'done':'rest'}"><p>${relDay(d)}</p><h2>${CARDIO[k].n}</h2><ul><li><b>${CARDIO[k].min}</b>minutes</li><li><b>${k==='easy'?'115–135':'160–172'}</b>beats a minute</li></ul><button class="btn" data-a="sheet|cardio">${done?'Done. See the session':'How to do it'}</button><button class="link" data-a="sheet|swapses">Train a missed session instead</button></section>`;
    } else {
      const sets=Object.values(ses.log||{}).reduce((t,a)=>t+a.length,0), g=SESSIONS[sid], mins=ses.done&&ses.t0&&ses.t1?Math.max(1,Math.round((ses.t1-ses.t0)/6e4)):minutesFor(b,mode);
      hero=`<section class="hero ${ses.done?'done':''}"><p>${relDay(d)} · ${g.f}</p><h2>${g.n}</h2><ul><li><b>${ses.done&&sets?sets:countSets(b)}</b>sets</li><li><b>${mins}</b>${mins===1?'minute':'minutes'}</li>${ses.done&&sets?`<li><b>${fmt(lifted(ses.log))}</b>kg lifted</li>`:`<li><b>${p.light?4:eff[0]}</b>${eff[0]===1&&!p.light?'rep':'reps'} in reserve</li>`}</ul>${sets||ses.done?'':seg(Object.entries(MODES),mode,'smode','on-dark')}<button class="btn" data-a="play">${ses.done?ico('check')+'Done. Open the log':ico('play')+(d>today()?'Try this workout':sets?'Continue':'Start workout')}</button><button class="link" data-a="sheet|swapses">Change session</button></section>`;
    }
    const lifts=liftStats();
    return head('Train',longDate(d),['train','supp'])+weekStrip()+hero+
    (sid?`<p class="lead" style="margin-top:0">${sub}.</p><section class="card pad0">${b.map((bl,i)=>`<div class="ss ${bl.length>1?'two':''}">${bl.length>1?'<p class="lbl">Superset, no rest between the two</p>':''}${bl.map((e,j)=>{const l=hist(e.ex)[0];return row({ic:mark(bl,i,j),c:'train',t:EX[e.ex].n,s:many(e.sets,'set')+' of '+range(EX[e.ex])+(j===bl.length-1?' · rest '+mmss(restOf(e.ex,mode)):''),r:l&&EX[e.ex].kg!==0?trim(Math.max(...l.sets.map(q=>q[0])))+' kg':'',a:'sheet|ex|'+e.ex+'|'+e.base});}).join('')}</div>`).join('')}</section>
    <section class="card flush"><div class="field"><span>I slept badly or I am very sore<small>Removes one set per exercise today</small></span><button class="sw" role="switch" aria-checked="${!!ses.tired}" aria-label="Slept badly" data-a="tired"></button></div></section>`:'')+
    `<h2>Strength</h2>${lifts.length?`<section class="card flush">${lifts.map(l=>row({t:EX[l.ex].n,s:'1RM about '+trim(Math.round(l.best*2)/2)+' kg'+(EX[l.ex].bw?' with you':''),r:spark(l.pts)+`<span class="tag ${l.ch<-3?'g-bad':l.ch>1?'g-good':'g-grey'}">${l.ch>0?'+':''}${l.ch.toFixed(0)}%</span>`,a:'sheet|ex|'+l.ex})).join('')}</section>`:`<section class="card"><b>Your strength curves will appear here</b><p style="color:var(--ink2);font-size:15px;margin-top:4px">Log two workouts of the same lift to start one. During fat loss, a flat line is a win: it means you are keeping your muscle.</p></section>`}
    <h2>Hard sets per muscle</h2><section class="card"><p style="color:var(--ink2);font-size:15px;margin-bottom:12px">Week ${weekOf(S,d)}${p.light?' is a light week with about a third fewer sets':''}. Direct sets count 1, helper sets count half.${p.light?'':' Research points to at least 10 per muscle.'}</p>${volume(S,addDays(d,-dow(d)),day).map(([g,n],i,a)=>`<div class="vol"><span>${g}</span><i style="width:${n/a[0][1]*100}%"></i><b>${trim(n)}</b></div>`).join('')}</section>
    <h2>How to progress</h2><section class="card">${list(['Start each lift with 2 or 3 lighter sets: 50%, 70%, then 85% of your working load.','Add reps first. When every set reaches the top of the range, add the smallest weight jump.','Lower the weight for 2 seconds and pause where the muscle is stretched.','In the last two weeks of a block, finish the last set of small lifts with 4 to 6 half reps in the stretched position.','If a lift drops for 2 sessions in a row, check sleep and food before changing the program.'],'train')}</section>`;
  },

  eat(){
    const d=clampDate();
    const segs=seg([['week','Week'],['day','Day'],['cook','Cook'],['shop','Shop'],['out','Eating out']],UI.eat,'eat');
    let h='';
    if(UI.eat==='week') h=weekMenu(d);
    if(UI.eat==='day'){
      const p=progress(d), f=p.f, c=clock(S,d), x=p.x;
      const M=(n,k,cl,u='g')=>`<div class="t-${cl}">${n}<b>${Math.round(p.eaten[k])} <small>/ ${Math.round(f.tot[k])} ${u}</small></b><div class="meter"><i style="width:${Math.min(100,p.eaten[k]/f.tot[k]*100)}%"></i></div></div>`;
      h=weekStrip()+`<section class="card"><div class="big">${fmt(p.eaten.k)} <small>of ${fmt(f.target.k)} kcal</small></div><div class="macro">${M('Protein','p','train')}${M('Carbs','c','supp')}${M('Fat','f','rest')}${M('Fibre','b','food')}</div></section>
      ${f.slots.slice().sort((a,b)=>c[a]-c[b]).map(s=>{const m=f.meals[s],M2=MEALS[m.id],on=x.m&&x.m[s];return `<div class="meal ${on?'done':''}"><button data-a="sheet|meal|${s}"><span class="mtile" style="--m:${M2.c1}">${ico(M2.ic)}</span><span class="row-b"><small>${SLOTS[s]} · ${toHM(c[s])}${M2.batch&&cookedOn(d,s)?` · <em>cooked on ${dfmt(cookedOn(d,s),{weekday:'short'})}</em>`:''}</small><b>${M2.n}</b><small>${fmt(m.tot.k)} kcal · ${Math.round(m.tot.p)} g protein</small></span></button>${check(on,'ate|'+s,'Eaten: '+M2.n,'food')}</div>`;}).join('')}
      <p class="foot">${phaseOf(S,d).k==='cut'?'About 365 kcal under maintenance.':phaseOf(S,d).k==='build'?'About 185 kcal over maintenance.':'At maintenance.'} Up to 100 ml of lactose-free milk in coffee is free. Drink about 2.5 litres of water, plus half a litre at the gym. Use iodised salt.</p>`;
    }
    if(UI.eat==='cook') h=cooks().map(k=>cookCard(k)).join('')+`<h2>Batch rules</h2><section class="card">${list(['Weigh the whole cooked pot, then divide by the number of portions. That is more exact than weighing each ingredient again.','Cool rice within an hour, then into the fridge. Eat it within 2 days or freeze it.','Freeze the portion for day 3. Move it to the fridge the night before.','Reheat until steaming, once only.','No time? Use the fridge omelette. It takes 15 minutes.'],'food')}</section>`;
    if(UI.eat==='shop') h=shopView();
    if(UI.eat==='out') h=EATOUT.map(g=>`<section class="card"><h3 style="margin-bottom:9px">${g.t}</h3>${list(g.l,g.c)}</section>`).join('')+`<p class="foot">This menu allows traces of gluten. If you are ever diagnosed with coeliac disease, that changes. Ask Claude for a strict version.</p>`;
    return head('Eat',UI.eat==='week'?dates(addDays(d,-dow(d)),addDays(d,6-dow(d))):UI.eat==='day'?longDate(d):'Gluten-free, low in lactose',['food','supp'])+segs+h;
  },

  health(){
    const segs=seg([['body','Body'],['stack','Supplements'],['blood','Blood'],['checks','Checks']],UI.health,'health');
    return head('Health',relDay(today())+', '+dfmt(today(),{day:'numeric',month:'long'}),['rest','body'])+segs+HEALTH[UI.health]();
  },

  plan(){
    const d=today(), p=phaseOf(S,d), map=roadmap(S.route), last=Object.keys(DB).filter(k=>k.startsWith('c-')).sort().pop();
    const sun=addDays(d,6-dow(d)), c=last&&DB[last], endW=planWeight(S,cutEnd(S)), over=p.id==='after', next=afterPlan();
    return head('Plan','26 weeks, from '+shortDate(S.start),['move','rest'])+
    `<section class="card"><h3>${trim(S.weight)} to about ${trim(Math.round(endW*2)/2)} kg by ${dfmt(addDays(cutEnd(S),-1),{day:'numeric',month:'long'})}</h3><p style="color:var(--ink2);font-size:15px;margin-top:2px">${S.route==='cut'?'Then one more block, a hold and a short build.':'Then hold for three weeks and build slowly.'}</p><div class="chart" data-chart="road" style="height:186px"></div></section>
    <section class="card flush">${row({ic:'chart',c:'rest',t:'Weekly check-in',s:c?esc(c.t)+', '+shortDate(last.slice(2)):d<S.start?'First one on '+shortDate(addDays(S.start,6)):'Every Sunday. Next: '+(sun===d?'today':shortDate(sun)),a:'sheet|checkin'})}</section>
    ${over?next:''}<h2>Roadmap</h2><section class="card" style="padding:20px 18px 2px"><ol class="road">${map.map(x=>{const a=addDays(S.start,(x.from-1)*7),b=addDays(S.start,x.to*7-1),now=p.w>=x.from&&p.w<=x.to&&!p.before;return `<li class="${b<d?'past':''}" style="--c:var(--${kindC(x)})"><em>${shortDate(a)} to ${shortDate(b)}</em>${now?'<span class="tag g-info">Now</span>':''}<b>${x.n}</b><small>${x.d}</small></li>`;}).join('')}</ol></section>
    <section class="card"><h3>After week ${map.find(x=>x.id==='light2').to}</h3><p style="color:var(--ink2);font-size:15px;margin:4px 0 12px">Build if you are at or under 10% and your waist has stopped shrinking. Continue only if you are above that, sleep well and feel strong.</p>${seg([['build','Lean build'],['cut','5 more weeks']],S.route,'route')}</section>
    ${p.k==='cut'?`<button class="btn soft" data-a="stopcut" style="margin-bottom:14px">I am lean enough: move to maintenance</button>`:''}${S.cutStop?`<button class="btn soft" data-a="resumecut" style="margin-bottom:14px">Resume fat loss</button>`:''}
    ${over?'':next}
    <h2>What you might have missed</h2>${GAPS.map(g=>`<details><summary>${tile(g.ic,'move')}<span class="row-b"><b>${g.t}</b><small>${g.s}</small></span>${ico('down')}</summary><div>${g.d}</div></details>`).join('')}
    <h2>When life happens</h2><section class="card flush">${RULES.map(([a,b])=>`<div class="row plain"><span class="row-b"><b>${a}</b><small>${b}</small></span></div>`).join('')}</section>
    <h2>Evidence</h2><details><summary>${tile('list','grey')}<span class="row-b"><b>${SOURCES.length} sources</b><small>Studies and guidelines behind the plan</small></span>${ico('down')}</summary><div class="wide">${SOURCES.map(([a,b,u])=>`<p style="padding:8px 0"><a href="${u}" target="_blank" rel="noopener">${a}</a><br><small>${b}</small></p>`).join('')}</div></details>
    <section class="card flush">${window.claude||!installed()?row({ic:'phone',c:'grey',t:'Put Forma on your Home Screen',a:'sheet|install'}):''}${row({ic:'tune',c:'grey',t:'Settings and backup',a:'sheet|settings'})}</section>
    <p class="foot">Forma is coaching, not medical care. If a blood test or symptom worries you, see a doctor.</p>`;
  }
};

/* ---------- the two years after the plan */
function afterPlan(){
  const R=roadAfter(S), [b1,,c1,,b2]=R.legs, t=today(), last=R.legs[R.legs.length-1], y=dfmt(last.to,{year:'numeric'}), kg=v=>v.toFixed(1)+' kg'; // same numbers as the chart
  const lows=[planWeight(S,cutEnd(S)),c1.v1,R.legs[6].v1], up=lows[0]<lows[1]&&lows[1]<lows[2];
  const when=(a,b)=>shortDate(a)+' to '+dfmt(b,{day:'numeric',month:'short',year:'numeric'}), mo=s=>dfmt(s,{month:'long'});
  const step=(a,b,k,n,s,em)=>`<li class="${b<t?'past':''}" style="--c:var(--${kindC({k})})"><em>${em||when(a,b)}</em><b>${n}</b><small>${s}</small></li>`;
  return `<h2>After the plan</h2><section class="card" style="padding-bottom:2px"><h3>${R.goal?`${R.goal[0]} to ${R.goal[1]} kg at about 10% body fat`:'1 to 2 kg more muscle, and leaner every year'}</h3><p style="color:var(--ink2);font-size:15px;margin-top:2px">Your target for summer ${y}${R.goal?`: 1 to 2 kg more muscle${R.fat>0?` and about ${R.fat} kg less fat`:''} than at the start`:''}.</p><div class="chart" data-chart="after" style="height:186px"></div>
    <p style="color:var(--ink2);font-size:15px;margin:8px 0 20px">This is an estimate: your results in ${mo(addDays(S.start,181))} set the real numbers. ${up?'Look at the low points. Each winter you get about as lean as before, but a little heavier. That is new muscle.':'Each winter takes you leaner, and the slow builds in between add muscle.'}</p>
    <ol class="road">${step(b1.from,b1.to,'build','Slow build',`About ${trim(Math.round((b1.v1-b1.v0)/(b1.b-b1.a)*4.35*10)/10)} kg a month, up to about ${kg(b1.v1)}. Two muscles that lag in your ${mo(addDays(S.start,181))} photos get more sets.`)}
    ${step(c1.from,c1.to,'cut','Short fat loss',`${c1.b-c1.a} weeks with the same rules as in block 1, down to about ${kg(c1.v1)}.`)}
    ${step(b2.from,last.to,'build','The same cycle again',`Build until ${mo(b2.to)}, lose fat for ${c1.b-c1.a} weeks, then build into summer ${y}.`,'From '+dfmt(b2.from,{day:'numeric',month:'short',year:'numeric'}))}</ol></section>
    <details><summary>${tile('info','move')}<span class="row-b"><b>Why it takes time</b><small>What the best studies show</small></span>${ico('down')}</summary><div class="wide">${SLOW.map(([a,b])=>`<p style="padding:0 0 12px"><b>${a}</b><br>${b}</p>`).join('')}</div></details>`;
}

/* ---------- the week's menu */
const dates = (a,b) => dfmt(a,a.slice(0,7)===b.slice(0,7)?{day:'numeric'}:{day:'numeric',month:'long'})+' – '+dfmt(b,{day:'numeric',month:'long'});
const cookedOn = (d,s) => { const k=cookOf(d,s), on=k&&cookDate(S,k); return on&&(on<d||(on===d&&s==='dinner'))?on:null; }; // the day it is cooked, if that is not at the moment you eat it
function effort(d,s,id){ // what you do for this meal
  const M=MEALS[id], on=M.batch&&cookedOn(d,s);
  if(M.est) return '';
  if(s==='breakfast'&&d===S.start&&shopDay(S,addDays(d,-1))===d) return ' · or what you have at home'; // shops are still closed the day before
  return ' · '+(on?`<em>cooked on ${dfmt(on,{weekday:'long'})}</em>`:M.eve?'make it the evening before':M.t+' min');
}
function dayMenu(d){
  const x=day(d), f=dayFood(S,d,x), c=clock(S,d), t=today(), J=(ic,k,n,a)=>`<button data-a="${a}">${ico((x.tk||{})[k]?'check':ic)}${n}</button>`;
  const jobs=d<t?[]:jobsOn(d).flatMap(({k,shop,cook},_,all)=>{ const n=Object.values(cookPlan(S,k,day).meals).reduce((q,a)=>q+a.length,0), two=all.length>1||(shop&&cook);
    return [shop&&J('cart','shop',two?'Shop':'Shop for '+dfmt(cookDate(S,k),{weekday:'long'}),'goshop|'+k),cook&&n&&J('pot','cook','Cook '+many(n,'portion')+(dow(d)===6?' for next week':''),'sheet|cook|'+k)].filter(Boolean); });
  return `<section class="card pad0 wkd"><button class="wkd-h" data-a="eat|day|${d}"><b>${dfmt(d,{weekday:'long'})}</b>${d===t?'<span class="tag g-good">Today</span>':`<small>${shortDate(d)}</small>`}<span class="row-r">${fmt(f.target.k)} kcal${go}</span></button>${jobs.length?`<div class="jobs">${jobs.join('')}</div>`:''}
  ${f.slots.slice().sort((a,b)=>c[a]-c[b]).map(s=>{ const id=f.meals[s].id, M=MEALS[id], on=x.m&&x.m[s]; return `<button class="wkm ${on?'done':''}" data-a="sheet|meal|${s}|${d}"><span class="mtile" style="--m:${M.c1}">${ico(M.ic)}</span><span class="row-b"><small>${SLOTS[s]}${effort(d,s,id)}</small><b>${M.n}</b></span>${on?ico('check'):''}</button>`; }).join('')}</section>`;
}
function weekMenu(d){
  const t=today(), mon=addDays(d,-dow(d)), p=phaseOf(S,mon), days=[...Array(7)].map((_,i)=>addDays(mon,i)), now=days.includes(t)||(t<S.start&&mon===S.start), past=now?days.filter(q=>q<t):[];
  const [a,b]=[addDays(mon,-1),addDays(mon,2)].map(k=>dfmt(cookDate(S,k),{weekday:'long'}));
  return `<div class="weekbar"><span>${p.id==='after'?p.n:'Week '+p.w+' · '+p.n}</span><div>${now?'':`<button class="now" data-a="eat|week|${t}">This week</button>`}<button data-a="eat|week|${addDays(mon,-7)}" aria-label="Previous week" ${mon<=S.start?'disabled':''}>${ico('left')}</button><button data-a="eat|week|${addDays(mon,7)}" aria-label="Next week">${ico('right')}</button></div></div>
  <p class="lead" style="margin-top:0">You cook twice, on ${a} and ${b}. Most other meals are quick. Tap any meal for its recipe.</p>
  ${past.length?`<details><summary><span class="row-b"><b>Earlier this week</b></span>${ico('down')}</summary><div class="rows">${past.map(q=>{ const x=day(q), all=slotsFor(q), n=all.filter(s=>x.m&&x.m[s]).length; return `<button class="row plain" data-a="eat|day|${q}"><span class="row-b"><b>${dfmt(q,{weekday:'long'})} <small>${shortDate(q)}</small></b></span><span class="row-r">${n?n+' of '+all.length+' eaten':''}${go}</span></button>`; }).join('')}</div></details>`:''}
  ${days.filter(q=>!past.includes(q)).map(dayMenu).join('')}
  <button class="btn soft" data-a="eat|week|${addDays(mon,7)}">See the next week</button>
  <p class="foot" style="margin-top:14px">Two menus take turns, so next week looks different. Not in the mood for a meal? Open it and tap Swap. Your portions and shopping list adjust.</p>`;
}

/* ---------- cooking and shopping */
const cookName = k => dfmt(cookDate(S,k),{weekday:'long'})+' cook'; // the first cook moves when shops are closed
const cooks = () => { const from=today()<S.start?addDays(S.start,-1):addDays(today(),-1); return cookDays(S,from,4).filter(k=>cookDate(S,k)>=today()||k>=today()).slice(0,2); };
function cookCard(k){
  const g=cookPlan(S,k,day), n=Object.values(g.meals).reduce((t,a)=>t+a.length,0), d=cookDate(S,k);
  return `<section class="card pad0"><button class="row" data-a="sheet|cook|${k}" style="min-height:74px">${tile('pot','food','big')}<span class="row-b"><b>${cookName(k)}</b><small>${shortDate(d)} · ${n} portions · about 70 min</small></span><span class="row-r">${go}</span></button>${Object.entries(g.meals).map(([id,a])=>`<button class="row" data-a="sheet|cook|${k}"><span class="tile" style="--c:${MEALS[id].c1};--c2:${MEALS[id].c1}">${ico(MEALS[id].ic)}</span><span class="row-b"><b>${MEALS[id].n}</b><small>${a.map(z=>dfmt(z.d,{weekday:'short'})+' '+(z.s==='lunch'?'lunch':'dinner')).join(', ')}</small></span><span class="row-r"><b>× ${a.length}</b></span></button>`).join('')}</section>`;
}
const FRESH=['meat','fish','dairy','veg','fruit'];
function shopView(){
  const ks=cooks(), k=UI.shop&&cookDate(S,UI.shop)>=today()?UI.shop:ks.find(q=>shopDay(S,q)>=today())||ks[0], sum=shopList(S,k,day), got=(DB['shop-'+k]||{}).got||{};
  const inA=a=>Object.keys(sum).filter(i=>FOODS[i].a===a), fresh=FRESH.flatMap(inA), home=Object.keys(AISLES).filter(a=>!FRESH.includes(a)).flatMap(inA), left=fresh.filter(i=>!got[i]).length;
  const items=a=>`<section class="card flush">${a.map(i=>`<div class="tl-i ${got[i]?'done':''}"><button class="tl-m" data-a="got|${k}|${i}"><span class="row-b"><b>${FOODS[i].pl}</b><small>${FOODS[i].en}</small></span><span class="row-r num">${qty(i,sum[i])}</span></button>${check(got[i],'got|'+k+'|'+i,FOODS[i].en,'food')}</div>`).join('')}</section>`;
  return seg([...new Set([...ks,k])].map(q=>[q,'For '+(ks.includes(q)?dfmt(cookDate(S,q),{weekday:'long'}):shortDate(cookDate(S,q)))]),k,'shopn')+
  `<section class="card"><div class="big">${left} <small>fresh ${left===1?'item':'items'} to buy</small></div><p style="color:var(--ink2);font-size:15px;margin-top:8px">Shop on ${longDate(shopDay(S,k))}. This covers food until ${dfmt(addDays(k,3),{weekday:'long'})}.</p><div class="btns"><button class="btn soft" data-a="copylist|${k}">${ico('copy')}Copy list in Polish</button></div></section>`+
  FRESH.filter(a=>inA(a).length).map(a=>`<h2>${AISLES[a]}</h2>${items(inA(a))}`).join('')+
  `<h2>Cupboard and freezer</h2><p class="lead">Tick what you already have. Buy the rest.</p>${items(home)}
  <p class="foot">Amounts are raw or dry weights, so buy the next pack size up. For lactose-free dairy, look for "bez laktozy".</p>`;
}

/* ---------- strength history */
const lifted = log => Object.entries(log).reduce((t,[e,a])=>t+a.reduce((u,s)=>u+(s[0]||0)*(s[1]||0)*(EX[e]&&EX[e].ea?2:1),0),0);
function hist(ex,all){ // newest first, light weeks left out
  return daysWith(x=>x.ses&&x.ses.log&&x.ses.log[ex]&&x.ses.log[ex].length&&(all||!x.ses.light)).reverse().map(d=>({d,sets:day(d).ses.log[ex]}));
}
const best = (h,ex) => Math.max(...h.sets.map(s=>e1rm((s[0]||0)+(EX[ex].bw?S.weight:0),s[1]||0))); // body weight counts on pull-ups and dips
function liftStats(){
  const ids=new Set(); for(const d of daysWith(x=>x.ses&&x.ses.log)) for(const e in day(d).ses.log) ids.add(e);
  return [...ids].filter(e=>EX[e]&&!EX[e].iso&&EX[e].kg!==0).map(ex=>{ const h=hist(ex).reverse(), pts=h.map(q=>best(q,ex)); return {ex,pts,best:Math.max(...pts),ch:pts.length?(pts[pts.length-1]/pts[0]-1)*100:0,n:h.length}; }).filter(l=>l.n>1&&l.best>0).sort((a,b)=>b.n-a.n).slice(0,8);
}
function spark(p){ const lo=Math.min(...p),hi=Math.max(...p),r=hi-lo||1; const q=p.map((v,i)=>[4+i/(p.length-1||1)*62,25-(v-lo)/r*20]); const e=q[q.length-1]; return `<svg class="spark" viewBox="0 0 74 30" aria-hidden="true"><polyline points="${q.map(a=>a.map(n=>n.toFixed(1)).join()).join(' ')}" fill="none" stroke="var(--ink3)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${e[0]}" cy="${e[1]}" r="4" fill="var(--train)" stroke="var(--card)" stroke-width="2"/></svg>`; }

/* ---------- health */
const series = k => daysWith(x=>x[k]!=null).map(d=>({d,v:day(d)[k]}));
const lastOf = k => { const s=series(k); return s[s.length-1]; };
const mean = (k,n=7) => { const a=avg7(d=>day(d)[k],today()); return a?a.v:null; };
const bpClass = (s,d) => s>=135||d>=85?['High','bad']:s>=120||d>=70?['Elevated','warn']:['Good','good'];
const HEALTH = {
  body(){
    const w=avg7(d=>day(d).w,today()), wa=lastOf('wa'), nk=lastOf('nk'), sl=mean('sl'), rh=lastOf('rh'), bps=daysWith(x=>x.bp).slice(-7).map(d=>day(d).bp);
    const bp=bps.length?[0,1].map(i=>Math.round(bps.reduce((t,b)=>t+b[i],0)/bps.length)):null, bf=wa&&nk?navyBf(wa.v,nk.v,S.height):null, lw=lastOf('w');
    const T=(ic,c,n,v,u,s,a)=>`<button class="stat" style="--ct:var(--${c}-t)" data-a="${a}"><span class="h">${ico(ic)}${n}</span><b class="${v==null?'empty':''}">${v==null?'Add':v+' <small>'+u+'</small>'}</b><small>${s}</small></button>`;
    return `<section class="card"><div style="display:flex;justify-content:space-between;align-items:flex-end"><div><small>${w?'7-day average':lw?'Last weigh-in':'Planned path'}</small><div class="big">${w?w.v.toFixed(1):lw?trim(lw.v):trim(S.weight)} <small>kg</small></div></div><button class="link" data-a="sheet|entries|w" style="padding:8px 0">All entries</button></div>
      <div class="chart" data-chart="w" style="height:200px"></div>${seg([['30','Month'],['90','3 months'],['182','All']],String(UI.span),'span')}</section>${stepHealth()}
    <section class="tiles">${T('ruler','supp','Waist',wa?trim(wa.v):null,'cm','At the navel, relaxed. Aim under '+Math.round(S.height*.47)+' cm','sheet|num|wa')}${T('scale','body','Body fat',bf?'~'+bf.toFixed(0):'~'+S.bf,'%',bf?'From waist and neck, ±4 points':'Your estimate. Add waist and neck','sheet|num|nk')}${T('bed','rest','Sleep',sl?sl.toFixed(1):null,'hours','7-day average. Aim for 7.5 or more','sheet|num|sl')}${T('pulse','train','Resting pulse',rh?rh.v:null,'bpm','From your watch, or on waking','sheet|num|rh')}</section>
    <section class="card flush" style="margin-top:14px">${row({ic:'pulse',c:'train',t:'Blood pressure',s:bp?`<span class="tag g-${bpClass(...bp)[1]}">${bpClass(...bp)[0]}</span> average of ${bps.length}`:'Goal: under 120/70',r:bp?`<b style="color:var(--ink)">${bp[0]}/${bp[1]}</b>`:'',a:'sheet|bp'})}${row({ic:'moon',c:'rest',t:'Evening routine',s:'How to sleep well after late training',a:'sheet|evening'})}</section>
    <p class="foot">Photos every two weeks tell you more than any formula. Keep them in the Hidden album on your phone.</p>`;
  },
  stack(){
    const G=[['am','Morning'],['mid','Before lunch'],['food','In your recipes'],['pm','With dinner'],['opt','Optional']], C={Keep:'good',Add:'info',Change:'warn',Optional:'grey'};
    return G.map(([k,n])=>`<h2 ${k==='am'?'style="margin-top:22px"':''}>${n}</h2><section class="card flush">${SUPPS.filter(s=>s.when===k).map(s=>row({ic:'pill',c:'supp',t:s.n,s:s.dose,r:`<span class="tag g-${C[s.v]}">${s.v}</span>`,a:'sheet|supp|'+s.id})).join('')}</section>`).join('')+
    `<h2>Caffeine</h2><section class="card">One or two coffees, the last by <b>${toHM(clock(S,today()).coffee)}</b>. In a review of 24 studies, a single coffee less than about 9 hours before bed already cut sleep.</section>
    <h2>Leave on the shelf</h2><section class="card flush">${SKIP.map(([a,b])=>`<div class="row plain"><span class="row-b"><b>${a}</b><small>${b}</small></span></div>`).join('')}</section>`;
  },
  blood(){
    const labs=Object.keys(DB).filter(k=>k.startsWith('labs-')).sort(), latest={}; for(const k of labs) for(const m in DB[k].v) latest[m]={v:DB[k].v[m],d:k.slice(5)};
    const groups=[...new Set(BLOOD.map(b=>b.g))];
    return `<section class="card" style="padding:20px 18px 2px"><ol class="road">${tests().map(b=>`<li class="${b.d<today()?'past':''}" style="--c:var(--train)"><em>${longDate(b.d)}</em><b>${b.n}</b><small>${b.s}</small></li>`).join('')}</ol></section>
    <button class="btn tint t-train" data-a="sheet|labs" style="margin-bottom:14px">${ico('plus')}Enter results</button>
    <h2>Before you go</h2><section class="card">${list(BLOOD_PREP,'train')}</section>
    ${groups.map(g=>`<h2>${g}</h2><section class="card flush">${BLOOD.filter(b=>b.g===g).map(b=>{const l=latest[b.id],st=l?labState(b,l.v):null;return row({t:b.n,s:b.pl+(b.free?' · free':b.ask?' · free on request':''),r:l?`<b style="color:var(--ink)">${trim(l.v)}</b><span class="tag g-${st[1]}">${st[0]}</span>`:'<span class="num">'+labRange(b)+'</span>',a:'sheet|lab|'+b.id});}).join('')}</section>`).join('')}
    <p class="foot">"Free" tests are in Moje Zdrowie, the NFZ health check. Ask for the ones marked "on request". Any private lab can run the rest. These are common ranges for adult men, and the range on your own result always wins.</p>`;
  },
  checks(){
    const done=S.checks||{};
    return `<section class="card flush">${CHECKS.map(c=>{const at=done[c.id], ok=at&&(!c.rep||diffDays(at,today())<c.rep);return `<div class="tl-i tiled ${ok?'done':''}"><button class="tl-m" data-a="sheet|check|${c.id}">${tile(c.ic,'rest')}<span class="row-b"><b>${c.n}</b><small>${at?'Done '+shortDate(at):c.when}</small></span></button>${check(ok,'chk|'+c.id,c.n,'rest')}</div>`;}).join('')}</section>
    <h2>Warning signs</h2>${FLAGS.map(f=>`<section class="card"><h3 style="margin-bottom:9px"><span class="tag ${f.c==='red'?'g-bad':f.c==='orange'?'g-warn':'g-info'}">${f.t}</span></h3>${list(f.l)}</section>`).join('')}`;
  }
};
const labRange = b => b.lo!=null&&b.hi!=null?b.lo+' to '+b.hi:b.lo!=null?'over '+b.lo:'up to '+b.hi;
const labState = (b,v) => b.id==='lpa'?(v<=75?['Low','good']:v<=125?['Grey zone','warn']:['High','bad']):b.lo!=null&&v<b.lo?['Low','warn']:b.hi!=null&&v>b.hi?['High','warn']:['In range','good'];

/* ---------- sheets */
const NUMS = {
  w:{n:'Weight',u:'kg',st:.1,min:40,max:140,def:()=>(lastOf('w')||{v:S.weight}).v,s:'Morning, after the toilet, before food or drink.'},
  sl:{n:'Sleep',u:'hours',st:.25,min:2,max:12,def:()=>7.5,s:'Time asleep last night, from your watch or your best guess.'},
  st:{n:'Steps',u:'steps',st:500,min:100,max:60000,def:()=>null,s:'Copy the number from the Health app. On Sunday, your weekly average is enough.'},
  wa:{n:'Waist',u:'cm',st:.5,min:50,max:140,def:()=>(lastOf('wa')||{v:80}).v,s:'At the navel, standing, after a normal breath out.'},
  nk:{n:'Neck',u:'cm',st:.5,min:25,max:60,def:()=>(lastOf('nk')||{v:38}).v,s:'Just under the Adam\'s apple. Used with your waist to estimate body fat.'},
  rh:{n:'Resting pulse',u:'bpm',st:1,min:30,max:120,def:()=>(lastOf('rh')||{v:58}).v,s:'Lying down after waking, or the value from your watch.'}
};
const stepper = (k,u,st,big) => `<div class="stepper"><button data-step="${k}|${-st}" aria-label="Less">${ico('minus')}</button><label><input id="f-${k}" data-f="${k}" inputmode="decimal" autocomplete="off" value="${UI.form[k]==null?'':trim(UI.form[k])}" placeholder="0" aria-label="${u}">${u}</label><button data-step="${k}|${st}" aria-label="More">${ico('plus')}</button></div>`;
const macroHero = (m,t) => `<div class="mhero" style="--m:${m.c1}">${ico(m.ic)}<ul><li><b>${fmt(t.k)}</b>kcal</li><li><b>${Math.round(t.p)} g</b>protein</li><li><b>${Math.round(t.c)} g</b>carbs</li><li><b>${Math.round(t.f)} g</b>fat</li></ul></div>`;
const ings = items => `<section class="card flush">${items.map(i=>`<div class="row plain" style="min-height:52px"><span class="row-b"><b>${FOODS[i.id].en}</b><small>${FOODS[i.id].pl}</small></span><span class="row-r num" style="color:var(--ink);font-weight:600">${qty(i.id,i.g)}</span></div>`).join('')}</section>`;
const SHEETS = {
  num([k]){ const c=NUMS[k]; if(UI.form[k]===undefined) UI.form[k]=day(UI.date)[k]??c.def();
    return [c.n,`<p class="lead" style="margin-top:0">${c.s}</p><div class="card">${stepper(k,c.u,c.st)}</div><button class="btn" data-a="savenum|${k}">Save${UI.date===today()?'':' for '+shortDate(UI.date)}</button>${day(UI.date)[k]!=null?`<button class="btn soft" data-a="delnum|${k}" style="margin-top:10px">Remove this entry</button>`:''}`]; },
  bp(){ const b=day(UI.date).bp||[118,72]; if(UI.form.sys===undefined){UI.form.sys=b[0];UI.form.dia=b[1];}
    return ['Blood pressure',`<p class="lead" style="margin-top:0">Sit for 5 minutes, feet flat, arm at heart height. Take two readings and enter the average.</p><div class="card">${stepper('sys','upper, systolic',1)}${stepper('dia','lower, diastolic',1)}</div><button class="btn" data-a="savebp">Save</button><section class="card" style="margin-top:14px">${list(['Good: under 120/70','Elevated: 120/70 to 134/84. Walk more, salt less, sleep more','High: 135/85 or more on average over a week. See a doctor','180/110 or more twice in a row: get help the same day'],'train')}</section>`]; },
  meal([s,at]){ const d=at||clampDate(), f=dayFood(S,d,day(d)), m=f.meals[s], M=MEALS[m.id], on=day(d).m&&day(d).m[s];
    return [M.n,macroHero(M,m.tot)+(m.items.length?ings(m.items):'')+`<h2>${M.est?'How to choose':'Method'}${M.t?`<small>${M.t} min</small>`:''}</h2><section class="card"><ol class="steps">${M.steps.map(x=>`<li>${x}</li>`).join('')}</ol></section>${M.tip?`<div class="note t-food">${tile('info','food')}<span><small style="margin:0">${M.tip}</small></span></div>`:''}<div class="btns stick"><button class="btn soft" data-a="sheet|swap|${s}|${d}">${ico('swap')}Swap</button>${d>today()?'':`<button class="btn ${on?'soft':'tint t-food'}" data-a="ate|${s}|${d}">${on?'Not eaten':ico('check')+'Eaten'}</button>`}</div>`]; },
  swap([s,at]){ const d=at||clampDate(), f=dayFood(S,d,day(d)), cur=f.menu[s];
    return ['Swap '+SLOTS[s].toLowerCase(),`<p class="lead" style="margin-top:0">Portions adjust so the day still adds up.</p><section class="card flush">${swapsFor(s).map(id=>{const t=mealAt(id,f.scale).tot;return `<button class="row" data-a="setmeal|${s}|${id}|${d}"><span class="tile" style="--c:${MEALS[id].c1};--c2:${MEALS[id].c1}">${ico(MEALS[id].ic)}</span><span class="row-b"><b>${MEALS[id].n}</b><small>${fmt(t.k)} kcal · ${Math.round(t.p)} g protein${MEALS[id].late&&s==='dinner'?' · light on the stomach':''}</small></span><span class="row-r">${id===cur?ico('check'):''}</span></button>`;}).join('')}</section>`]; },
  stack([w]){ const f=dayFood(S,clampDate(),day(clampDate())); return ['Morning supplements',`<section class="card flush">${SUPPS.filter(s=>s.when===w).map(s=>row({ic:'pill',c:'supp',t:s.n+', '+s.dose,s:s.id==='omega'&&mealsOily(f)?'Skip it today, you eat oily fish':s.how,a:'sheet|supp|'+s.id})).join('')}</section><button class="btn tint t-supp" data-a="tickclose|${w}">${ico('check')}Taken</button>`]; },
  supp([id]){ const s=SUPPS.find(x=>x.id===id); return [s.n,`<section class="card flush"><div class="field"><span>Dose</span><b>${s.dose}</b></div><div class="field"><span>In Polish</span><b style="text-align:right">${s.pl}</b></div></section><section class="card"><b>${s.how}</b><p style="margin-top:8px;color:var(--ink2)">${s.d}</p></section>`]; },
  evening(){ return ['Evening routine',`<p class="lead" style="margin-top:0">Hard training within 4 hours of bed goes with later and shorter sleep. This routine helps you wind down. If you ever can, move leg day to before 18:00.</p><section class="card"><ol class="steps">${EVENING.map(x=>`<li>${x}</li>`).join('')}</ol></section>`]; },
  cardio(){ const k=cardioOf(clampDate()), on=(day(clampDate()).tk||{}).cardio; return [CARDIO[k].n,`<section class="card">${CARDIO[k].d}</section><section class="card">${list(['Any machine works. Uphill walking is easiest on tired legs.','Easy and hard Sundays alternate. Light weeks are always easy.','Feeling run down? Do the easy one.'],'move')}</section><button class="btn tint t-move" data-a="tickclose|cardio">${on?'Mark as not done':ico('check')+'Done'}</button>`]; },
  cook([k]){ const g=cookPlan(S,k,day), d=cookDate(S,k);
    return [cookName(k),`<p class="lead" style="margin-top:0">${longDate(d)}. Start with what takes longest, and cook rice or potatoes while it simmers.</p>${Object.entries(g.meals).sort((a,b)=>MEALS[b[0]].t-MEALS[a[0]].t).map(([id,a])=>{const sum={};for(const z of a)for(const i of z.m.items)sum[i.id]=(sum[i.id]||0)+i.g;return `<h2>${MEALS[id].n}<small>${a.length} portion${a.length>1?'s':''}, ${MEALS[id].t} min</small></h2>${ings(Object.entries(sum).map(([i,q])=>({id:i,g:q})))}<section class="card"><ol class="steps">${MEALS[id].steps.map(x=>`<li>${x}</li>`).join('')}</ol></section>`;}).join('')}${d>today()?'':`<div class="btns stick"><button class="btn tint t-food" data-a="tickclose|cook|${d}">${ico('check')}All cooked</button></div>`}`]; },
  ex([id,base]){ const x=EX[id], h=hist(id,1), here=new Set(blocksFor(S,clampDate(),day(clampDate())).flat().map(q=>q.ex)), alt=[...new Set([base,...(EX[base||id].alt||[])])].filter(a=>a&&a!==id&&!here.has(a)), n=nextLoad(id,hist(id),3,phaseOf(S,clampDate()).light);
    return [x.n,`<section class="card flush"><div class="field"><span>Muscle</span><b>${x.m}</b></div><div class="field"><span>Reps</span><b>${range(x)}</b></div>${n.kg!=null&&x.kg!==0?`<div class="field"><span>Next time</span><b>${trim(n.kg)} kg${x.ea?' each hand':''} × ${n.reps}</b></div>`:''}</section><section class="card">${x.cue}${x.st?`<p style="margin-top:8px;color:var(--ink2);font-size:15px">Loads the muscle in its stretched position, so do not cut the range short.</p>`:''}</section>
    ${alt.length?`<h2>Machine taken?</h2><section class="card flush">${alt.map(a=>`<button class="row plain" data-a="exswap|${base||id}|${a}"><span class="row-b"><b>${EX[a].n}</b><small>${EX[a].m}</small></span><span class="row-r">${ico('swap')}</span></button>`).join('')}</section>`:''}
    <h2>History</h2>${h.length?`<section class="card">${h.length>1&&x.kg!==0?`<small>Estimated 1RM, kg${x.bw?', body weight included':''}</small><div class="chart" data-chart="ex|${id}" style="height:160px"></div>`:''}${h.slice(0,8).map(q=>`<div class="field" style="padding:4px 0;min-height:44px"><span>${shortDate(q.d)}</span><span class="num" style="text-align:right">${q.sets.map(s=>(x.kg===0?'':trim(s[0])+' × ')+s[1]).join(',  ')}</span></div>`).join('')}</section>`:'<section class="card" style="color:var(--ink2)">No sets logged yet.</section>'}`]; },
  swapses(){ const d=clampDate(), cur=sessionOf(d,day(d)); return ['Change the session',`<p class="lead" style="margin-top:0">Use this to catch up after a missed day. One session per day.</p><section class="card flush">${Object.entries(SESSIONS).map(([k,s])=>`<button class="row" data-a="setses|${k}">${tile('train',s.g==='push'?'train':s.g==='pull'?'move':'food')}<span class="row-b"><b>${s.n}</b><small>${s.f}</small></span><span class="row-r">${k===cur?ico('check'):''}</span></button>`).join('')}<button class="row" data-a="setses|">${tile('calm','rest')}<span class="row-b"><b>Rest day</b><small>Walk and recover</small></span><span class="row-r">${cur?'':ico('check')}</span></button></section>`]; },
  labs(){ if(!UI.form.date) UI.form.date=today(); return ['Blood results',`<section class="card flush"><label class="field"><span>Test date</span><input type="date" id="f-date" data-f="date" value="${esc(UI.form.date)}"></label></section>${[...new Set(BLOOD.map(b=>b.g))].map(g=>`<h2>${g}</h2><section class="card flush">${BLOOD.filter(b=>b.g===g).map(b=>`<label class="field"><span>${b.n}<small>${b.pl}, ${b.u}</small></span><input id="f-lab_${b.id}" data-f="lab_${b.id}" inputmode="decimal" autocomplete="off" placeholder="${labRange(b)}" value="${UI.form['lab_'+b.id]??''}"></label>`).join('')}</section>`).join('')}<p class="foot" style="margin-bottom:14px">Check the unit on your result. Some labs report cholesterol in mmol/L: multiply by 38.7 to get mg/dL. Triglycerides: multiply by 88.6. Glucose: multiply by 18.</p><div class="btns stick"><button class="btn" data-a="savelabs">Save results</button></div>`]; },
  lab([id]){ const b=BLOOD.find(x=>x.id===id), h=Object.keys(DB).filter(k=>k.startsWith('labs-')&&DB[k].v&&DB[k].v[id]!=null).sort().reverse();
    return [b.n,`<section class="card flush"><div class="field"><span>Ask for</span><b style="text-align:right">${b.pl}</b></div><div class="field"><span>Usual range</span><b>${labRange(b)} ${b.u}</b></div>${b.once?'<div class="field"><span>How often</span><b>Once is enough</b></div>':''}</section><section class="card">${b.d}</section>${h.length?`<h2>Your results</h2><section class="card flush">${h.map(k=>{const st=labState(b,DB[k].v[id]);return `<div class="field"><span>${longDate(k.slice(5))}</span><span class="row-r"><b style="color:var(--ink)">${trim(DB[k].v[id])}</b><span class="tag g-${st[1]}">${st[0]}</span></span></div>`;}).join('')}</section>`:''}`]; },
  check([id]){ const c=CHECKS.find(x=>x.id===id); return [c.n,`<section class="card">${c.d}</section><section class="card flush"><div class="field"><span>When</span><b>${c.when}</b></div></section><button class="btn tint t-rest" data-a="chkclose|${id}">${ico('check')}${(S.checks||{})[id]?'Mark as not done':'Done today'}</button>`]; },
  entries([k]){ const c=NUMS[k], a=series(k).reverse(); return ['All entries',a.length?`<section class="card flush">${a.map(e=>`<button class="field" style="width:100%" data-a="edit|${k}|${e.d}"><span>${dfmt(e.d,{weekday:'short',day:'numeric',month:'short'})}</span><b class="num">${trim(e.v)} ${c.u}</b></button>`).join('')}</section>`:'<section class="card" style="color:var(--ink2)">Nothing yet. Your first weigh-in starts the list.</section>']; },
  checkin(){
    const d=checkDay(), f=UI.form;
    if(!d){ const l=Object.keys(DB).filter(k=>k.startsWith('c-')).sort().pop(), c=l&&DB[l], nx=today()<S.start?addDays(S.start,6):addDays(today(),dow(today())===6?7:6-dow(today()));
      return ['Weekly check-in',`${c?`<section class="card"><small>${longDate(l.slice(2))}</small><h3 style="margin-top:2px">${esc(c.t)}</h3></section>`:''}<section class="card"><h3>${c?'Next one':'First one'}: ${longDate(nx)}</h3><p style="color:var(--ink2);margin-top:6px">It takes 2 minutes. Weigh in at least 4 mornings a week and tick your meals, then the app decides if your calories should change.</p></section>`]; }
    const q=stats(d), Q=[['q1','Sleep'],['q2','Energy in the gym'],['q3','Mood and libido'],['q4','Hunger under control']];
    const M=(n,v)=>`<div class="field"><span>${n}</span><b>${v}</b></div>`;
    if(f.res){ const r=f.res; return ['For next week',`<div class="note t-${r.tone==='good'?'food':r.tone==='warn'?'supp':'move'}" style="padding:18px">${tile(r.tone==='good'?'check':r.tone==='warn'?'swap':'info',r.tone==='good'?'food':r.tone==='warn'?'supp':'move')}<span><b style="font-size:20px;line-height:1.2">${r.t}</b><small>${r.d}</small></span></div><section class="card flush">${M('Food',fmt(targetOf({...S,maint:S.maint+r.dm,...(r.brk?{breakFrom:addDays(d,1),breakTo:addDays(d,8)}:{})},addDays(d,1)).k)+' kcal on training days')}${M('Protein','at least '+targetOf(S,addDays(d,1)).p+' g')}${M('Steps',fmt(goalSteps(addDays(d,1)))+' a day')}</section><button class="btn" data-a="applycheck">${r.dm||r.brk?'Apply and save':'Save'}</button>`]; }
    return ['Weekly check-in',`<p class="lead" style="margin-top:0">Week ending ${longDate(d)}.</p><section class="card flush">${M('Weight, 7-day average',q.now?q.now.v.toFixed(1)+' kg':'Not enough data')}${M('Change this week',q.rate==null?'Not enough data':(q.rate>0?'+':'')+q.rate.toFixed(2)+'%')}${M('Meals logged',Math.round(q.adherence*100)+'%')}${M('Steps a day',q.steps?fmt(q.steps):'Not logged')}${M('Lifts that dropped',q.lifts)}</section><h2>How was your week?</h2><section class="card">${Q.map(([k,n])=>`<p style="font-weight:500;margin:0 2px 7px">${n}</p>${seg([['2','Good'],['1','OK'],['0','Bad']],f[k],'rate|'+k)}`).join('')}</section><h2>Waist</h2><section class="card">${(f.wa===undefined&&(f.wa=day(d).wa??(lastOf('wa')||{v:80}).v),stepper('wa','cm at the navel',.5))}</section><button class="btn" data-a="runcheck" ${Q.every(([k])=>f[k]!=null)?'':'disabled'}>See what to change</button>`];
  },
  settings(){
    const F=(k,n,t,s='',x='')=>`<label class="field"><span>${n}${s?`<small>${s}</small>`:''}</span><input id="s-${k}" type="${t}" data-s="${k}" value="${esc(S[k])}" ${x}></label>`, dec='inputmode="decimal"';
    return ['Settings',`<h2 style="margin-top:4px">Your day</h2><section class="card flush">${F('gym','Gym, Monday to Friday','time')}${F('gymSat','Gym, Saturday','time','Midday is better for your sleep')}${F('bed','Lights out','time')}${F('wake','Wake up','time')}</section>
    <h2>Your numbers</h2><section class="card flush">${F('start','Plan starts','date','Pick a Monday')}${F('weight','Starting weight, kg','text','',dec)}${F('height','Height, cm','text','',dec)}${F('bf','Body fat estimate, %','text','',dec)}${F('maint','Maintenance, kcal a day','text','The check-in adjusts this for you',dec)}</section>
    <h2>Your data</h2><section class="card">${{synced:'Saved on this device and in your private Claude space, so it follows you to other devices.',local:'Saved on this device only. Back up once a month: if you delete the app or lose the phone, your entries go with it.'}[store.state]||'Saved on this device. Your Claude space cannot be reached right now. Forma will try again.'}<div class="btns"><button class="btn soft" data-a="export">${ico('share')}Back up</button><button class="btn soft" data-a="sheet|restore">Restore</button></div></section>
    <button class="btn soft" style="color:var(--train-t)" data-a="sheet|wipe">${ico('trash')}Erase everything</button>`]; },
  restore(){ const C=!!window.claude; return ['Restore a backup',`<p class="lead" style="margin-top:0">${C?'Paste the text of a backup.':'Choose the file you saved.'} It replaces entries with the same date.</p>${C?'':`<label class="btn pick">${ico('list')}Choose the file<input type="file" id="f-file" accept=".json,application/json,text/plain" aria-label="Choose the backup file"></label><h2>Or paste its text</h2>`}<textarea id="f-paste" data-f="paste" aria-label="Backup text">${esc(UI.form.paste||'')}</textarea><button class="btn ${C?'':'soft'}" data-a="restore" style="margin-top:12px">${C?'Restore':'Restore the text'}</button>`]; },
  wipe(){ return ['Erase everything?',`<p class="lead" style="margin-top:0">This removes every weigh-in, workout, result and setting. You cannot undo it. Back up first if you are not sure.</p><button class="btn" style="background:var(--bad);color:#fff" data-a="wipe">Erase all my data</button><button class="btn soft" data-a="close" style="margin-top:10px">Keep my data</button>`]; },
  keepsafe(){ return ['Keep a copy',`<p class="lead" style="margin-top:0">Your week is saved, but only on this phone. Save a copy to Files or mail it to yourself.</p><button class="btn" data-a="export">${ico('share')}Back up now</button><button class="btn soft" data-a="close" style="margin-top:10px">Later</button>`]; },
  backup([t]){ return [t||'Your backup',`<p class="lead" style="margin-top:0">Copy this text into Notes or a mail to yourself.</p><textarea id="f-out" readonly aria-label="Backup text">${esc(UI.form.out||'')}</textarea><button class="btn" data-a="copyout" style="margin-top:12px">${ico('copy')}Copy</button>`]; },
  install(){ const C=!!window.claude, L=(n,a)=>`<section class="card"><b>${n}</b><ol class="steps" style="margin-top:12px">${a.map(x=>`<li>${x}</li>`).join('')}</ol></section>`;
    return ['Put it on your Home Screen',L('iPhone',C?['Open this page in Safari, signed in to Claude.','Tap Share. If you don\'t see it, first tap the three lines next to the web address, or the three dots at the bottom.','Scroll down and tap "Add to Home Screen".','Turn off "Open as Web App", then tap Add. With it on, the icon may open Claude\'s home page.']:['Open this page in Safari.','Tap Share. If you don\'t see it, first tap the three lines next to the web address, or the three dots at the bottom.','Scroll down and tap "Add to Home Screen".','Leave "Open as Web App" on and tap Add.'])+
    L('Android',['Open this page in Chrome.','Open the menu and tap "Add to Home screen".'])+(C?`<div class="note t-move">${tile('info','move')}<span><b>Want it full screen and offline?</b><small>On a phone, a page in Claude is only a shortcut. The full app has to run on a website. Ask Claude to help you set it up.</small></span></div>`:`<div class="note t-move">${tile('info','move')}<span><b>Already started in the browser?</b><small>The app on your Home Screen begins empty. Back up here first, then tap "I have a backup" there.</small></span></div>`)]; }
};
function openSheet(name,...args){
  const was=UI.sheet; UI.sheet={name,args,back:was&&was.name!==name&&['swap','supp','ex'].includes(name)?was:null};
  if(!was||was.name!==name) UI.form={}; drawSheet(!was);
}
function drawSheet(enter){
  const L=$('#layer'), [t,h]=SHEETS[UI.sheet.name](UI.sheet.args), b=$('.body',L), y=enter||!b?0:UI.sheet.y||0, cls='open'+(PL()?' dark':'');
  L.hidden=false;
  L.innerHTML=`<div class="scrim" data-a="close"></div><div class="sheet" tabindex="-1" role="dialog" aria-modal="true" aria-label="${esc(t)}"><div class="grab"><div><h3>${t}</h3><button class="round" data-a="close" aria-label="Close">${ico('x')}</button></div></div><div class="body">${h}</div></div>`;
  if(enter){ L.className=PL()?'dark':''; void L.offsetWidth; requestAnimationFrame(()=>L.className=cls); $('.sheet',L).focus({preventScroll:true}); } else L.className=cls;
  $('.body',L).scrollTop=y; drawCharts(L); slide(L);
}
const redrawSheet = () => { if(UI.sheet){ UI.sheet.y=$('#layer .body').scrollTop; drawSheet(false); } };
function closeSheet(){
  const L=$('#layer'); if(!UI.sheet) return; UI.sheet=null; UI.form={}; L.classList.remove('open');
  setTimeout(()=>{ if(!UI.sheet){ L.hidden=true; L.innerHTML=''; } },380);
}

/* ---------- weekly check-in */
const checkDay = () => { // Sunday, with Monday and Tuesday to catch up
  const t=today(), d=dow(t)===6?t:addDays(t,-dow(t)-1); return d>S.start&&(d===t||dow(t)<2)&&!DB['c-'+d]?d:null; };
function stats(d){
  const get=x=>day(x).w, a=avg7(get,d), b=avg7(get,addDays(d,-7)), c=avg7(get,addDays(d,-14));
  let slots=0,ate=0,st=0,sn=0;
  for(let i=0;i<7;i++){ const x=addDays(d,-i); if(x<S.start) continue; const v=day(x); slots+=4; ate+=slotsFor(x).filter(s=>v.m&&v.m[s]).length; if(v.st){st+=v.st;sn++;} }
  let lifts=0; if(!phaseOf(S,d).light) for(const ex of new Set(daysWith(x=>x.ses&&x.ses.log).flatMap(k=>Object.keys(day(k).ses.log)))){ if(!EX[ex]||EX[ex].iso||EX[ex].kg===0) continue;
    const h=hist(ex), r=h.filter(q=>diffDays(q.d,d)<7), o=h.filter(q=>diffDays(q.d,d)>=7&&diffDays(q.d,d)<35); if(r.length&&o.length&&Math.max(...r.map(q=>best(q,ex)))<.95*Math.max(...o.map(q=>best(q,ex)))) lifts++; }
  const from=addDays(d,-7), two=addDays(d,-14), k=phaseOf(S,d).k, water=k==='cut'&&(two<addDays(S.start,7)||phaseOf(S,two).k!=='cut'); // after a holiday or a light week, water makes the two-week loss look too big
  return {now:a, rate:a&&b?(a.v-b.v)/b.v*100:null, rate2:a&&c&&!water?(a.v-c.v)/c.v*50:null, adherence:slots?ate/slots:0, steps:sn?st/sn:0, stepGoal:goalSteps(d), lifts, phase:phaseOf(S,d), firstWeek:from<addDays(S.start,7)||phaseOf(S,from).k!==k};
}

/* ---------- charts */
function drawCharts(root=document){ for(const el of $$('[data-chart]',root)){ const [k,a]=el.dataset.chart.split('|'); if(!el.clientWidth) continue;
  if(k==='road') roadChart(el); if(k==='after') afterChart(el); if(k==='w') weightChart(el); if(k==='st') stepChart(el); if(k==='ex'){ const p=hist(a).reverse().map(h=>({d:h.d,v:best(h,a)})); lineChart(el,{dots:p,line:p,unit:'kg',c:'train',name:'Estimate'}); } } }
function ticks(lo,hi){ const st=[.5,1,2,5,10,20,50].find(s=>(hi-lo)/s<=4)||100, out=[]; for(let v=Math.ceil(lo/st)*st;v<=hi+1e-9;v+=st) out.push(v); return out; }
function lineChart(el,{dots=[],line=[],plan=[],unit,c,name,from,to}){
  const W=el.clientWidth, H=parseInt(el.style.height), m={t:14,r:42,b:24,l:6}, all=[...dots,...line,...plan]; if(!all.length) return;
  from=from||all.map(p=>p.d).sort()[0]; to=to||all.map(p=>p.d).sort().pop();
  let lo=Math.min(...all.map(p=>p.v)), hi=Math.max(...all.map(p=>p.v)); const padY=Math.max(.4,(hi-lo)*.12); lo-=plan.length>1?padY*2:padY; hi+=padY;
  const n=Math.max(1,diffDays(from,to)), X=d=>m.l+diffDays(from,d)/n*(W-m.l-m.r), Y=v=>m.t+(hi-v)/(hi-lo)*(H-m.t-m.b), path=a=>a.map((p,i)=>(i?'L':'M')+X(p.d).toFixed(1)+' '+Y(p.v).toFixed(1)).join('');
  const e=line[line.length-1]||dots[dots.length-1], pe=plan[plan.length-1], xs=[from,addDays(from,Math.round(n/2)),to];
  el.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${name} chart">${ticks(lo,hi).map(v=>`<line x1="${m.l}" x2="${W-m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${W-m.r+8}" y="${Y(v)+4}">${trim(v)}</text>`).join('')}
  ${xs.map((d,i)=>`<text x="${X(d)}" y="${H-5}" text-anchor="${['start','middle','end'][i]}">${shortDate(d)}</text>`).join('')}
  ${line.length>1?`<path d="${path(line)}L${X(e.d).toFixed(1)} ${H-m.b}L${X(line[0].d).toFixed(1)} ${H-m.b}Z" fill="var(--${c})" opacity=".1"/>`:''}
  ${plan.length>1?`<path d="${path(plan)}" fill="none" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/>`:''}
  ${dots!==line?dots.map(p=>`<circle cx="${X(p.d)}" cy="${Y(p.v)}" r="3" fill="var(--${c})" opacity=".35"/>`).join(''):''}
  ${line.length>1?`<path d="${path(line)}" fill="none" stroke="var(--${c})" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`:''}
  ${e?`<circle cx="${X(e.d)}" cy="${Y(e.v)}" r="5" fill="var(--${c})" stroke="var(--card)" stroke-width="2"/>`:''}
  ${pe&&(!e||diffDays(e.d,pe.d)>12)?`<text x="${X(pe.d)}" y="${Math.max(...plan.filter(p=>X(p.d)>X(pe.d)-90).map(p=>Y(p.v)))+17}" text-anchor="end">Plan ${pe.v.toFixed(1)} ${unit}</text>`:''}
  <line class="x" y1="${m.t}" y2="${H-m.b}" stroke="var(--ink3)" opacity="0"/></svg><div class="tip" hidden></div>`;
  const tip=$('.tip',el), hair=$('.x',el), days=[...new Set([...dots,...line,...(dots.length||line.length?[]:plan)].map(p=>p.d))].sort(), at=(a,d)=>a.find(p=>p.d===d);
  const show=ev=>{ const r=el.getBoundingClientRect(), px=ev.clientX-r.left; if(!days.length) return; const d=days.reduce((a,b)=>Math.abs(X(b)-px)<Math.abs(X(a)-px)?b:a), v=at(dots,d), l=line!==dots&&at(line,d), q=at(plan,d);
    hair.setAttribute('x1',X(d)); hair.setAttribute('x2',X(d)); hair.setAttribute('opacity',1); tip.hidden=false; tip.style.left=Math.min(W-70,Math.max(70,X(d)))+'px';
    tip.innerHTML=`<b>${(v||l||q).v.toFixed(1)} ${unit}</b>${shortDate(d)}${l?' · average '+l.v.toFixed(1):''}${q&&(v||l)?' · plan '+q.v.toFixed(1):''}`; };
  const hide=()=>{ tip.hidden=true; hair.setAttribute('opacity',0); };
  el.onpointerdown=el.onpointermove=show; el.onpointerleave=el.onpointercancel=hide; el.onpointerup=e=>{ if(e.pointerType!=='mouse') setTimeout(hide,1400); };
}
function avgLine(){ const w=series('w'); return w.map(p=>{ const a=avg7(d=>day(d).w,p.d); return a?{d:p.d,v:a.v}:null; }).filter(Boolean); }
function weightChart(el){
  const n=UI.span, end=addDays(S.start,182), t=today()<S.start?S.start:today(), from=n>=182?S.start:addDays(t,-Math.round(n*.6))<S.start?S.start:addDays(t,-Math.round(n*.6)), to=n>=182?end:addDays(from,n)>end?end:addDays(from,n);
  const plan=[]; for(let i=0;i<=diffDays(from,to);i++) plan.push({d:addDays(from,i),v:planWeight(S,addDays(from,i))});
  const cut=a=>a.filter(p=>p.d>=addDays(from,-1)&&p.d<=to); lineChart(el,{dots:cut(series('w')),line:cut(avgLine()),plan,unit:'kg',c:'body',name:'Weight',from,to});
}
function stepChart(el){
  const W=el.clientWidth, H=parseInt(el.style.height), m={t:14,r:51,b:24,l:6}, a=stepWeeks(), n=a.length, hi=Math.max(10000,...a.map(w=>Math.max(w.v||0,w.goal)))*1.02, cw=(W-m.l-m.r)/n, bw=Math.min(15,cw-5), q=Math.min(4,bw/2), base=H-m.b, X=i=>m.l+i*cw, Y=v=>m.t+(1-v/hi)*(base-m.t);
  const bar=(i,v)=>{ const x=X(i)+(cw-bw)/2, y=Math.min(base-q,Y(v)); return `<path d="M${x} ${base}V${y+q}Q${x} ${y} ${x+q} ${y}H${x+bw-q}Q${x+bw} ${y} ${x+bw} ${y+q}V${base}Z" fill="var(--move)"/>`; };
  let p=`M${X(0)} ${Y(a[0].goal)}`; a.forEach((w,i)=>{ if(i&&w.goal!==a[i-1].goal) p+=`V${Y(w.goal)}`; p+=`H${X(i+1)}`; });
  const xs=[[X(0),'start',a[0].f],[X(n/2),'middle',addDays(a[0].f,Math.floor(n*3.5))],[X(n),'end',addDays(a[n-1].f,6)]], g=a[n-1].goal;
  el.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Average steps a day, week by week, and your goal">${[5000,10000].map(v=>`<line x1="${m.l}" x2="${W-m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${W-m.r+8}" y="${Y(v)+4}">${fmt(v)}</text>`).join('')}${a.map((w,i)=>w.v?bar(i,w.v):'').join('')}<path d="${p}" fill="none" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/>${a.slice(-3).some(w=>w.v)?'':`<text x="${X(n)}" y="${Y(g)+18}" text-anchor="end">Goal ${fmt(g)}</text>`}${xs.map(([x,t,d])=>`<text x="${x}" y="${H-5}" text-anchor="${t}">${shortDate(d)}</text>`).join('')}
  <line class="x" y1="${m.t}" y2="${base}" stroke="var(--ink3)" opacity="0"/></svg><div class="tip" hidden></div>`;
  const tip=$('.tip',el), hair=$('.x',el);
  const show=e=>{ const i=Math.max(0,Math.min(n-1,Math.floor((e.clientX-el.getBoundingClientRect().left-m.l)/cw))), w=a[i], x=X(i)+cw/2; hair.setAttribute('x1',x); hair.setAttribute('x2',x); hair.setAttribute('opacity',1); tip.hidden=false; tip.style.left=Math.min(W-70,Math.max(70,x))+'px'; tip.innerHTML=w.v?`<b>${fmt(w.v)} a day</b>Week ${w.n} · goal ${fmt(w.goal)}`:`<b>Goal ${fmt(w.goal)}</b>Week ${w.n}`; };
  const hide=()=>{ tip.hidden=true; hair.setAttribute('opacity',0); };
  el.onpointerdown=el.onpointermove=show; el.onpointerleave=el.onpointercancel=hide; el.onpointerup=e=>{ if(e.pointerType!=='mouse') setTimeout(hide,1400); };
}
function roadChart(el){
  const W=el.clientWidth, H=186, m={t:34,r:14,b:26,l:14}, n=182, w=[...Array(27)].map((_,i)=>planWeight(S,addDays(S.start,i*7))), lo=Math.min(...w)-1.1, hi=Math.max(...w)+.3;
  const X=i=>m.l+i/26*(W-m.l-m.r), Y=v=>m.t+(hi-v)/(hi-lo)*(H-m.t-m.b), map=roadmap(S.route), low=Math.min(...w), li=w.indexOf(low), t=today(), pos=diffDays(S.start,t)/7, act=avgLine().filter(p=>p.d>=S.start);
  const mon=[]; for(let i=0;i<=n;i++){ const d=addDays(S.start,i); if(D(d).getDate()===1) mon.push([i/7,dfmt(d,{month:'short'})]); }
  el.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Planned weight over 26 weeks"><defs><linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:var(--move)" stop-opacity=".2"/><stop offset="1" style="stop-color:var(--move)" stop-opacity="0"/></linearGradient></defs>
  <path d="${w.map((v,i)=>(i?'L':'M')+X(i)+' '+Y(v)).join('')}L${X(26)} ${H-m.b}L${X(0)} ${H-m.b}Z" fill="url(#rg)"/><line x1="${m.l}" x2="${W-m.r}" y1="${H-m.b}" y2="${H-m.b}" stroke="var(--line)"/>
  ${mon.map(([x,l])=>`<text x="${X(x)}" y="${H-7}" text-anchor="middle">${l}</text>`).join('')}
  ${map.map(s=>`<path d="${[...Array(s.to-s.from+2)].map((_,i)=>(i?'L':'M')+X(s.from-1+i)+' '+Y(w[s.from-1+i])).join('')}" fill="none" stroke="var(--${kindC(s)})" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
  ${act.length>1?`<path d="${act.map((p,i)=>(i?'L':'M')+X(diffDays(S.start,p.d)/7)+' '+Y(p.v)).join('')}" fill="none" stroke="var(--ink)" stroke-width="2"/>`:''}
  ${[[0,w[0],'start'],[li,low,'middle'],[26,w[26],'end']].map(([i,v,a])=>`<circle cx="${X(i)}" cy="${Y(v)}" r="6" fill="var(--card)" stroke="var(--ink)" stroke-width="2.5"/><text class="end" x="${X(i)+(a==='start'?-4:a==='end'?4:0)}" y="${Y(v)+(a==='middle'?24:-14)}" text-anchor="${a}">${v.toFixed(1)} kg</text>`).join('')}
  ${pos>.3&&pos<26?`<line x1="${X(pos)}" x2="${X(pos)}" y1="${m.t-8}" y2="${H-m.b}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="2 4"/>`:''}</svg><p class="leg2" style="display:flex;gap:14px;flex-wrap:wrap;font-size:13px;color:var(--ink2);margin:6px 4px 0">${[['train','Fat loss'],['rest','Light'],['body','Hold'],['food','Build'],...(act.length>1?[['ink','You']]:[])].map(([c,l])=>`<span style="display:flex;align-items:center;gap:6px"><i style="width:14px;height:5px;border-radius:3px;background:var(--${c})"></i>${l}</span>`).join('')}</p>`; el.style.height='auto';
}

function afterChart(el){ // the plan and the two years after it
  const W=el.clientWidth, H=186, m={t:42,r:14,b:24,l:14}, R=roadAfter(S), L=R.legs, N=L[L.length-1].b, w=[...Array(27)].map((_,i)=>planWeight(S,addDays(S.start,i*7))), all=[...w,...L.map(l=>l.v1)], lo=Math.min(...all), hi=Math.max(...all);
  const X=i=>m.l+i/N*(W-m.l-m.r), base=H-m.b, Y=v=>m.t+(hi-v)/(hi-lo)*(base-30-m.t), low=Math.min(...w), wk=s=>diffDays(S.start,s)/7, pos=wk(today()), act=avgLine().filter(p=>p.d>=S.start&&wk(p.d)<=N);
  const lows=[[w.indexOf(low),low],...L.filter(l=>l.k==='cut').map(l=>[l.b,l.v1])], y0=+S.start.slice(0,4)+1, years=[0,1,2].map(i=>[y0+i,Math.max(0,wk(y0+i+'-01-01')),Math.min(N,wk(y0+i+1+'-01-01'))]).filter(([,a,b])=>b-a>8);
  const seg2=(pts,k,o)=>`<path d="${pts.map(([i,v],j)=>(j?'L':'M')+X(i)+' '+Y(v)).join('')}" fill="none" stroke="var(--${kindC(k)})" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"${o?' opacity=".62"':''}/>`;
  el.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Estimated weight until ${dfmt(L[L.length-1].to,{month:'long',year:'numeric'})}. Leanest points: ${lows.map(l=>l[1].toFixed(1)+' kg').join(', ')}"><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:var(--move)" stop-opacity=".2"/><stop offset="1" style="stop-color:var(--move)" stop-opacity="0"/></linearGradient></defs>
  <path d="${[...w.map((v,i)=>[i,v]),...L.map(l=>[l.b,l.v1])].map(([i,v],j)=>(j?'L':'M')+X(i)+' '+Y(v)).join('')}L${X(N)} ${base}L${X(0)} ${base}Z" fill="url(#ag)"/><line x1="${m.l}" x2="${W-m.r}" y1="${base}" y2="${base}" stroke="var(--line)"/>
  ${years.map(([n,a,b])=>`${a>1?`<line x1="${X(a)}" x2="${X(a)}" y1="${base}" y2="${base+6}" stroke="var(--ink3)"/>`:''}<text x="${X((a+b)/2)}" y="${H-6}" text-anchor="middle">${n}</text>`).join('')}
  ${roadmap(S.route).map(s=>seg2([...Array(s.to-s.from+2)].map((_,i)=>[s.from-1+i,w[s.from-1+i]]),s)).join('')}${L.map(l=>seg2([[l.a,l.v0],[l.b,l.v1]],l,1)).join('')}
  <line x1="${X(26)}" x2="${X(26)}" y1="8" y2="${base}" stroke="var(--ink3)" stroke-dasharray="2 4"/><text x="${X(26)+6}" y="17">Plan ends</text>
  ${act.length>1?`<path d="${act.map((p,i)=>(i?'L':'M')+X(wk(p.d))+' '+Y(p.v)).join('')}" fill="none" stroke="var(--ink)" stroke-width="2"/>`:''}
  ${lows.map(([i,v])=>`<circle cx="${X(i)}" cy="${Y(v)}" r="5" fill="var(--card)" stroke="var(--ink)" stroke-width="2.5"/><text class="end" x="${X(i)}" y="${Y(v)+22}" text-anchor="middle">${v.toFixed(1)}</text>`).join('')}
  <circle cx="${X(N)}" cy="${Y(R.end)}" r="5" fill="var(--ink)"/><text class="end" x="${W-m.r+4}" y="${Math.min(Y(R.end)-13,m.t-13)}" text-anchor="end">${R.goal?`${R.goal[0]}–${R.goal[1]} kg`:'Target'}</text></svg>`; el.style.height='auto';
}

/* ---------- workout player */
let tickT, audio, lock;
const awake = () => { try{ navigator.wakeLock&&navigator.wakeLock.request('screen').then(l=>lock=l).catch(()=>{}); }catch(e){} }; // the screen stays on during a workout
const PL = () => UI.pl;
function queue(d){ const b=blocksFor(S,d,day(d)), q=[]; b.forEach((bl,bi)=>{ const n=Math.max(...bl.map(x=>x.sets)); for(let r=0;r<n;r++) bl.forEach((x,xi)=>{ if(r<x.sets) q.push({bi,xi,r,...x,end:!bl.slice(xi+1).some(y=>r<y.sets)}); }); }); return {b,q}; }
const logOf = d => (day(d).ses&&day(d).ses.log)||{};
function curStep(){ const {b,q}=queue(PL().d), log=logOf(PL().d), open=s=>(log[s.ex]||[]).length<=s.r; const s=PL().bi!=null&&q.find(s=>s.bi===PL().bi&&open(s)); if(!s) PL().bi=null; return {b,q,s:s||q.find(open)||null,log}; }
function play(){
  const d=clampDate(); UI.pl={d,bi:null,ed:null,k:''}; if(d>today()) UI.pl.demo=clone(DB['d-'+d]||{});
  setDay(d,x=>{ x.ses=x.ses||{}; if(x.ses.id===undefined) x.ses.id=sessionOf(d,day(d)); x.ses.mode=modeOf(day(d)); if(!x.ses.t0) x.ses.t0=Date.now(); if(phaseOf(S,d).light) x.ses.light=1; });
  UI.pl.end=!!day(d).ses.done; drawPlayer(true);
  awake(); clearInterval(tickT); tickT=setInterval(tickRest,250);
}
function endPlay(){ clearInterval(tickT); UI.pl=null; $('#player').hidden=true; $('#player').innerHTML=''; try{ lock&&lock.release(); }catch(e){} lock=null; render(); }
function drawPlayer(enter){
  const P=$('#player'), pl=PL(), d=pl.d, x=day(d), ses=x.ses||{}, {b,q,s,log}=curStep(), mode=modeOf(x), light=phaseOf(S,d).light, y=enter?0:($('.p-body',P)||{}).scrollTop||0;
  const doneN=b.map(bl=>bl.reduce((t,e)=>t+Math.min(e.sets,(log[e.ex]||[]).length),0)), tot=b.map(bl=>bl.reduce((t,e)=>t+e.sets,0));
  if(!s&&!pl.ed) pl.end=true;
  const top=`<div class="p-top"><div><button class="round" data-a="hideplay" aria-label="Close">${ico('down')}</button><p>${pl.demo?'Practice, nothing is saved':SESSIONS[ses.id].n}<small class="num" id="clock">${mmss((( ses.t1||Date.now())-ses.t0)/1000)}</small></p><button class="round" data-a="${pl.end?'hideplay':'finish'}" aria-label="Finish">${ico('check')}</button></div><div class="prog">${b.map((_,i)=>`<i style="--w:${doneN[i]/tot[i]*100}%"></i>`).join('')}</div></div>`;
  let body;
  if(pl.end){
    const sets=Object.values(log).flat(), kg=lifted(log);
    const pr=Object.keys(log).filter(e=>EX[e]&&EX[e].kg!==0&&log[e].length&&!light).filter(e=>{ const h=hist(e); return h.length>1&&h[0].d===d&&best(h[0],e)>Math.max(...h.slice(1).map(q=>best(q,e)))+.01; });
    body=`<div class="win"><div class="ring">${ico('check')}</div><h3>${SESSIONS[ses.id].n} done</h3><p class="p-sub">${light?'A light one, on purpose.':pr.length?pr.length+' new best'+(pr.length>1?'s':''):'Work done. Now recover.'}</p></div>
    <section class="card flush"><div class="field"><span>Sets</span><b>${sets.length}</b></div><div class="field"><span>Time</span><b>${Math.max(1,Math.round(((ses.t1||Date.now())-ses.t0)/6e4))} min</b></div><div class="field"><span>Total lifted</span><b>${fmt(kg)} kg</b></div>${pr.map(e=>`<div class="field"><span>${EX[e].n}</span><b style="color:var(--food-t)">New best</b></div>`).join('')}</section>
    <div class="note t-rest">${tile('moon','rest')}<span><b>Now cool down</b><small>Walk easily for 4 minutes and breathe slowly. Dinner within 45 minutes, lights low.</small></span></div>
    <button class="btn" data-a="hideplay">Close</button>${q.some(z=>(log[z.ex]||[]).length<=z.r)?'<button class="btn soft" data-a="reopen">Add more sets</button>':''}`;
  } else {
    const id=pl.ed?pl.ed.ex:s.ex, e=EX[id], bl=b.find(bk=>bk.some(z=>z.ex===id))||[], me=bl.find(z=>z.ex===id)||{sets:0}, other=bl.find(z=>z.ex!==id), done=log[id]||[], h=hist(id).filter(z=>z.d<d), n=nextLoad(id,h,me.sets,light), eff=effortOf(phaseOf(S,d),e.iso);
    const key=id+'|'+(pl.ed?'e'+pl.ed.i:done.length);
    if(pl.k!==key){ pl.k=key; const L=done[done.length-1]; UI.pf=pl.ed?{kg:done[pl.ed.i][0],reps:done[pl.ed.i][1]}:{kg:L?L[0]:n.kg,reps:n.reps}; }
    body=`<h3 class="p-name">${e.n}</h3><p class="p-sub">${me.sets} × ${range(e)} · <b>${eff?'stop '+many(eff,'rep')+' before failure':'go to failure'}</b></p>
    ${other&&!pl.ed?`<p class="p-sub" style="margin-top:-6px">Superset with ${EX[other.ex].n.toLowerCase()}</p>`:''}
    <section class="card">${e.kg===0?'':stepperP('kg',e.ea?'kg in each hand':'kg',e.inc)}${stepperP('reps','reps',1)}<button class="btn" data-a="logset">${pl.ed?'Save changes':'Log set '+(done.length+1)+' of '+me.sets}</button>${pl.ed?'<button class="btn soft" data-a="delset">Delete this set</button>':''}</section>
    <p class="p-sub" style="font-size:15px">${n.why}${e.ea&&n.kg==null?' Enter the load for one hand.':''}</p>
    <div class="sets">${[...Array(Math.max(me.sets,done.length))].map((_,i)=>done[i]?`<button data-a="editset|${id}|${i}" class="${pl.ed&&pl.ed.i===i?'now':''}"><span>${i+1}</span>${e.kg===0?'':trim(done[i][0]||0)+' kg × '}${done[i][1]}${ico('check')}</button>`:`<div class="${i===done.length&&!pl.ed?'now':'todo'}"><span>${i+1}</span>${i===done.length?'This set':'Set '+(i+1)}</div>`).join('')}</div>
    <div class="note" style="background:var(--card);margin-top:14px">${tile('info','train')}<span><small style="margin:0">${e.cue}</small></span></div>
    <div class="p-act"><button data-a="sheet|ex|${id}|${me.base||id}">${ico('swap')}Swap or history</button></div>
    <h2 style="margin-top:22px">All exercises</h2><section class="card pad0">${b.map((bk,i)=>`<div class="ss ${bk.length>1?'two':''}">${bk.map((z,j)=>{const c=(log[z.ex]||[]).length;return `<button class="row" data-a="jump|${i}">${tile(c>=z.sets?'check':mark(bk,i,j),c>=z.sets?'food':z.ex===id?'train':'grey')}<span class="row-b"><b>${EX[z.ex].n}</b><small>${c} of ${many(z.sets,'set')}</small></span></button>`;}).join('')}</div>`).join('')}</section>`;
  }
  P.hidden=false; if(!enter) P.style.animation='none'; else P.style.animation='';
  P.innerHTML=top+`<div class="p-body">${body}</div><div id="rest"></div>`; $('.p-body',P).scrollTop=y; tickRest(true);
}
const stepperP = (k,u,st) => stepper(k,u,st).replace(/value="[^"]*"/,`value="${UI.pf[k]==null?'':trim(UI.pf[k])}"`).replace(/id="f-/,'id="p-').replace(/data-f="/,'data-p="').replace(/data-step="/g,'data-step="p:');
function logSet(){
  const pl=PL(), reps=num(UI.pf.reps), kg=num(UI.pf.kg); if(!reps||reps<1){ toast('Enter your reps'); return; }
  const {s}=curStep(), ed=pl.ed, id=ed?ed.ex:s.ex; if(EX[id].kg!==0&&kg==null){ toast('Enter the load. Use 0 for bodyweight'); $('#p-kg').focus(); return; }
  setDay(pl.d,x=>{ const L=x.ses.log=x.ses.log||{}, a=L[id]=L[id]||[], v=[EX[id].kg===0?0:kg,Math.round(reps)]; if(ed) a[ed.i]=v; else a.push(v); });
  buzz(); try{ audio=audio||new (window.AudioContext||window.webkitAudioContext)(); audio.resume(); }catch(e){}
  if(ed){ pl.ed=null; pl.k=''; } else {
    pl.bi=s.bi; const nx=curStep().s;
    if(!nx){ finish(); return; }
    if(s.end){ const r=restOf(s.ex,modeOf(day(pl.d))); pl.rest={end:Date.now()+r*1000,len:r,beep:0,to:nx.ex===s.ex?'Set '+(nx.r+1)+' of '+nx.sets:EX[nx.ex].n}; } else { pl.rest=null; toast('Straight to '+EX[nx.ex].n.toLowerCase()); }
  }
  drawPlayer(); $('.p-body').scrollTo({top:0,behavior:'smooth'});
}
function finish(){ const pl=PL(); setDay(pl.d,x=>{ x.ses.done=1; x.ses.t1=x.ses.t1||Date.now(); }); pl.end=true; pl.rest=null; pl.ed=null; $('#toast').className=''; drawPlayer(); $('.p-body').scrollTop=0; }
function beep(){ try{ for(const t of [0,.18,.36]){ const o=audio.createOscillator(), g=audio.createGain(), at=audio.currentTime+t; o.frequency.value=t>.3?1175:880; g.gain.setValueAtTime(.0001,at); g.gain.exponentialRampToValueAtTime(.22,at+.02); g.gain.exponentialRampToValueAtTime(.0001,at+.15); o.connect(g).connect(audio.destination); o.start(at); o.stop(at+.16); } }catch(e){} try{ navigator.vibrate&&navigator.vibrate([120,70,120]); }catch(e){} }
function tickRest(force){
  const pl=PL(); if(!pl) return; const c=$('#clock'), ses=day(pl.d).ses; if(c&&ses&&!ses.t1) c.textContent=mmss((Date.now()-ses.t0)/1000);
  const R=$('#rest'); if(!R) return; const r=pl.rest; if(!r){ if(R.innerHTML) R.innerHTML=''; return; }
  const left=(r.end-Date.now())/1000; if(left<=0&&!r.beep){ r.beep=1; beep(); force=true; }
  if(left<-60){ pl.rest=null; R.innerHTML=''; return; }
  if(force===true||!R.firstChild){ R.innerHTML=`<div class="restbar ${left<=0?'go':''}"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="24"/><circle cx="30" cy="30" r="24" stroke-dasharray="150.8 999"/></svg><div><b></b><small>${r.to}</small></div>${left>0?'<button data-a="rest|15">+15 s</button>':''}<button data-a="rest|0">${left>0?'Skip':'OK'}</button></div>`; if(r.shown) $('.restbar',R).style.animation='none'; r.shown=1; }
  $('b',R).textContent=left>0?mmss(Math.ceil(left)):'Go'; $('circle+circle',R).style.strokeDashoffset=left>0?150.8*(1-Math.min(1,left/r.len)):0;
}

/* ---------- actions */
const flip = (o,k) => { o[k]=o[k]?0:1; };
const notYet = (d=clampDate()) => d>today()&&(toast('You can tick this on '+longDate(d)),true);
function goTo(t){ // health and plan are always about now, train and eat never show days before the plan
  if(UI.tab==='eat'&&UI.eat==='week'&&t!=='eat') UI.date=today(); // a look at another week does not follow you
  if(t==='health'||t==='plan'||(t==='today'&&today()<S.start)) UI.date=today(); else if(t!=='today') UI.date=clampDate();
  UI.tab=t; UI.arc=null; render(true);
}
const copy = async (t,ok) => { try{ await navigator.clipboard.writeText(t); toast(ok); return true; }catch(e){ return false; } };
const ACT = {
  tab([t]){ closeSheet(); if(t===UI.tab){ UI.date=today(); $('#view').scrollTo({top:0,behavior:'smooth'}); } goTo(t); },
  date([d]){ UI.date=d; if(UI.tab!=='today') UI.date=clampDate(); render(); },
  sheet([n,...a]){ if((n==='num'||n==='bp')&&notYet(UI.date)) return; openSheet(n,...a); }, close(){ const b=UI.sheet&&UI.sheet.back; if(b&&UI.sheet.name!=='ex'){ UI.sheet=b; UI.form={}; drawSheet(false); } else closeSheet(); },
  prep([k]){ const p={...(S.prep||{})}; flip(p,k); UI.pop='prep|'+k; setS({prep:p}); if(k==='moje') setS({checks:{...(S.checks||{}),moje:p.moje?today():null}}); buzz(); render(); },
  tick([k]){ if(notYet()) return; UI.pop='tick|'+k; setDay(UI.date,x=>{ x.tk=x.tk||{}; flip(x.tk,k); }); buzz(); render(); },
  tickclose([k,d]){ if(notYet(d||clampDate())) return; setDay(d||clampDate(),x=>{ x.tk=x.tk||{}; if(k==='cardio') flip(x.tk,k); else x.tk[k]=1; }); buzz(); closeSheet(); render(); },
  eat([s,d]){ if(d) UI.date=d<S.start?S.start:d; UI.eat=s; if(UI.tab!=='eat') goTo('eat'); else render(true); },
  ate([s,d=clampDate()]){ if(notYet(d)) return; UI.pop='ate|'+s; setDay(d,x=>{ x.m=x.m||{}; flip(x.m,s); }); buzz(); render(); if(UI.sheet) closeSheet(); },
  setmeal([s,id,d=clampDate()]){ setDay(d,x=>{ x.sw=x.sw||{}; x.sw[s]=id; }); UI.sheet={name:'meal',args:[s,d]}; drawSheet(false); render(); },
  mode([m]){ setDay(UI.date,x=>{ x.mode=m; if(x.ses&&!x.ses.log) x.ses.mode=null; }); render(); },
  smode([m]){ setDay(clampDate(),x=>{ x.ses=x.ses||{}; x.ses.mode=m; }); render(); },
  tired(){ setDay(clampDate(),x=>{ x.ses=x.ses||{}; flip(x.ses,'tired'); }); buzz(); render(); },
  sesdone(){ const d=UI.date; if(notYet()) return; UI.pop='sesdone'; setDay(d,x=>{ x.ses=x.ses||{}; if(x.ses.id===undefined) x.ses.id=sessionOf(d,day(d)); flip(x.ses,'done'); }); buzz(); render(); },
  setses([k]){ setDay(clampDate(),x=>{ x.ses={...x.ses,id:k||null,done:0,t1:null}; }); closeSheet(); render(); }, // sets already logged stay
  exswap([b,a]){ setS({exSwap:{...(S.exSwap||{}),[b]:a}}); closeSheet(); if(PL()){ PL().k=''; drawPlayer(); } else render(); toast('Now '+EX[a].n.toLowerCase()); },
  shopn([k]){ UI.shop=k; render(); }, goshop([k]){ UI.eat='shop'; UI.shop=k; goTo('eat'); },
  got([k,i]){ const g={...((DB['shop-'+k]||{}).got||{})}; flip(g,i); UI.pop='got|'+k+'|'+i; store.put('shop-'+k,{got:g}); buzz(); render(); },
  async copylist([k]){
    const m=shopList(S,k,day), line=i=>FOODS[i].pl+', '+qty(i,m[i]).replace(/[a-z]{3,}$/,w=>w.startsWith('slice')?'kromki':'szt.'), part=f=>Object.keys(AISLES).filter(a=>FRESH.includes(a)===f).flatMap(a=>Object.keys(m).filter(i=>FOODS[i].a===a)).map(line).join('\n');
    const t=part(true)+'\n\nSprawdź w domu:\n'+part(false); if(!await copy(t,'List copied')){ UI.form={out:t}; UI.sheet={name:'backup',args:['Your list']}; drawSheet(true); }
  },
  health([k]){ UI.health=k; render(true); }, goblood(){ UI.health='blood'; closeSheet(); goTo('health'); }, gosupp(){ UI.health='stack'; goTo('health'); }, span([n]){ UI.span=+n; render(); },
  savenum([k]){ const v=numOf(k,UI.form[k]), c=NUMS[k]; if(v==null||v<c.min||v>c.max){ toast('Check the number: '+c.min+' to '+c.max+' '+c.u); return; } setDay(UI.date,x=>{ x[k]=v; }); buzz(); closeSheet(); render(); },
  delnum([k]){ setDay(UI.date,x=>{ x[k]=null; }); closeSheet(); render(); },
  edit([k,d]){ UI.date=d; UI.sheet=null; openSheet('num',k); drawSheet(false); },
  savebp(){ const a=num(UI.form.sys), b=num(UI.form.dia); if(!(a>70&&a<260&&b>35&&b<160&&a>b)){ toast('Check the two numbers'); return; } setDay(UI.date,x=>{ x.bp=[a,b]; }); closeSheet(); render(); if(a>=180||b>=110) setTimeout(()=>toast('Very high. Rest 5 minutes and measure again. If it repeats, get help today'),500); },
  savelabs(){ const v={}; for(const b of BLOOD){ const n=num(UI.form['lab_'+b.id]??''); if(n!=null) v[b.id]=n; } const d=UI.form.date; if(!Object.keys(v).length||!d){ toast('Enter at least one result'); return; } store.put('labs-'+d,{v:{...((DB['labs-'+d]||{}).v||{}),...v}}); closeSheet(); render(); toast('Results saved'); },
  chk([k]){ const c={...(S.checks||{})}, r=CHECKS.find(q=>q.id===k), ok=c[k]&&(!r.rep||diffDays(c[k],today())<r.rep); c[k]=ok?null:today(); UI.pop='chk|'+k; setS({checks:c}); buzz(); render(); },
  chkclose([k]){ ACT.chk([k]); closeSheet(); },
  route([r]){ setS({route:r}); render(); }, stopcut(){ setS({cutStop:today()}); toast('From today you eat at maintenance'); render(); }, resumecut(){ setS({cutStop:null}); render(); },
  rate([k,v]){ UI.form[k]=v; redrawSheet(); },
  runcheck(){ const d=checkDay(), q=stats(d), f=UI.form, bad=['q1','q2','q3','q4'].filter(k=>f[k]==='0').length; f.res=decide({...q,bad}); if(num(f.wa)>50) setDay(d,x=>{ x.wa=num(f.wa); }); redrawSheet(); $('#layer .body').scrollTop=0; },
  applycheck(){ const d=checkDay(), r=UI.form.res, q=stats(d); store.put('c-'+d,{t:r.t,dm:r.dm,brk:r.brk||0,rate:q.rate,w:q.now?q.now.v:null,q:[UI.form.q1,UI.form.q2,UI.form.q3,UI.form.q4]}); if(r.dm) setS({maint:S.maint+r.dm}); if(r.brk) setS({breakFrom:addDays(d,1),breakTo:addDays(d,8)}); if(store.state==='local'&&(!S.saved||diffDays(S.saved,today())>27)) { openSheet('keepsafe'); render(); return; } closeSheet(); render(); toast(r.dm||r.brk?'Plan updated for next week':'Saved'); },
  play, hideplay:endPlay, logset:logSet, finish(){ finish(); },
  reopen(){ setDay(PL().d,x=>{ x.ses.done=0; x.ses.t1=null; }); PL().end=false; drawPlayer(); },
  jump([i]){ PL().bi=+i; PL().ed=null; PL().k=''; drawPlayer(); $('.p-body').scrollTo({top:0,behavior:'smooth'}); },
  editset([ex,i]){ PL().ed={ex,i:+i}; PL().k=''; drawPlayer(); $('.p-body').scrollTo({top:0,behavior:'smooth'}); },
  delset(){ const {ex,i}=PL().ed; setDay(PL().d,x=>{ x.ses.log[ex].splice(i,1); }); PL().ed=null; PL().k=''; drawPlayer(); },
  rest([s]){ const r=PL().rest; if(!r) return; if(+s){ r.end+=15000; r.len+=15; tickRest(true); } else { PL().rest=null; tickRest(true); } },
  async export(){ const t=JSON.stringify(DB), n='forma-backup-'+today()+'.json';
    try{ const dl=window.claude&&claude.use&&await claude.use('downloads'); if(dl){ await dl.save({filename:n,data:t}); return; } }catch(e){ if(e&&e.code==='declined') return; }
    try{ const f=new File([t],n,{type:'application/json'}); if(!window.claude&&navigator.canShare&&navigator.canShare({files:[f]})){ await navigator.share({files:[f]}); setS({saved:today()}); if(UI.sheet&&UI.sheet.name==='keepsafe') closeSheet(); toast('Backed up'); return; } }catch(e){ if(e.name==='AbortError') return; }
    UI.form={out:t}; UI.sheet={name:'backup',args:[]}; drawSheet(false); },
  async copyout(){ if(await copy(UI.form.out||$('#f-out').value,'Copied')){ if(!UI.sheet.args.length) setS({saved:today()}); } else { $('#f-out').select(); toast('Press and hold to copy'); } },
  restore(){ try{ const o=JSON.parse(UI.form.paste); let n=0; for(const k in o) if(/^(d-|c-|labs-|shop-)\d{4}-\d\d-\d\d$|^settings$/.test(k)&&o[k]&&typeof o[k]==='object'){ store.put(k,o[k]); n++; } if(!n) throw 0; closeSheet(); render(); toast(n+' entries restored'); }catch(e){ toast('That is not a Forma backup'); } },
  here(){ UI.here=1; render(true); },
  setup(){ const o={}; for(const [k,n,,,lo,hi] of BODY){ const v=num($('#f-'+k).value); if(v==null||v<lo||v>hi){ toast(n+': use a number from '+lo+' to '+hi); $('#f-'+k).focus(); return; } o[k]=v; }
    setS({...o,maint:maintOf(o.weight,o.bf)}); UI.form={}; UI.tab='today'; UI.date=today(); if(document.activeElement) document.activeElement.blur(); render(true); toast('Your plan is ready'); },
  wipe(){ store.wipe(); UI.date=today(); closeSheet(); render(true); toast('Everything is erased'); }
};
document.addEventListener('click',e=>{ const t=e.target.closest('[data-a]'); if(!t||!t.dataset.a) return; const [f,...a]=t.dataset.a.split('|'); if(ACT[f]) ACT[f](a,t); });
document.addEventListener('input',e=>{ const t=e.target; if(t.dataset.f) UI.form[t.dataset.f]=t.value; if(t.dataset.p) UI.pf[t.dataset.p]=t.value; });
document.addEventListener('focusin',e=>{ const t=e.target, v=t.value; if(t.matches('.stepper input')) setTimeout(()=>{ if(t.value===v) t.select(); },30); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&UI.sheet) closeSheet(); if(e.key==='Enter'&&e.target.matches('.stepper input')) e.target.blur(); });
document.addEventListener('change',e=>{ const k=e.target.dataset&&e.target.dataset.s; if(!k) return; let v=e.target.value; if(['weight','height','bf','maint'].includes(k)){ v=num(v); const R={weight:[40,140],height:[140,210],bf:[4,40],maint:[1500,4500]}[k]; if(v==null||v<R[0]||v>R[1]){ toast('Use a number from '+R[0]+' to '+R[1]); e.target.value=S[k]; return; } } if(!v) return; if(k==='start'&&dow(v)!==0){ v=addDays(v,-dow(v)); toast('Moved to Monday '+shortDate(v)); e.target.value=v; } setS({[k]:v}); render(); });
document.addEventListener('change',async e=>{ if(e.target.id!=='f-file') return; const f=e.target.files[0]; if(!f) return; try{ UI.form.paste=await f.text(); }catch(x){ UI.form.paste=''; } e.target.value=''; ACT.restore(); });
// steppers: tap once, or hold to repeat
let holdT; const stopHold=()=>{ clearTimeout(holdT); clearInterval(holdT); };
document.addEventListener('pointerdown',e=>{ const b=e.target.closest('[data-step]'); if(!b) return; e.preventDefault(); const [k0,st]=b.dataset.step.split('|'), p=k0.startsWith('p:'), k=p?k0.slice(2):k0, o=p?UI.pf:UI.form;
  const go1=()=>{ const s=+st, v=(numOf(k,o[k])||0)+s, m=NUMS[k]; o[k]=Math.max(m?m.min:0,Math.round(v*100)/100); const i=$('#'+(p?'p-':'f-')+k); if(i) i.value=trim(o[k]); };
  go1(); buzz(); stopHold(); holdT=setTimeout(()=>{ holdT=setInterval(go1,75); },420); });
for(const ev of ['pointerup','pointercancel','blur']) window.addEventListener(ev,stopHold);
document.addEventListener('keydown',e=>{ const b=e.target.closest&&e.target.closest('[data-step]'); if(b&&(e.key==='Enter'||e.key===' ')){ e.preventDefault(); b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); stopHold(); } });
// drag a sheet down to close it
document.addEventListener('pointerdown',e=>{ const g=e.target.closest('.grab'); if(!g||e.target.closest('button')) return; const sh=g.parentNode, y0=e.clientY, t0=Date.now(); sh.style.transition='none'; g.setPointerCapture(e.pointerId);
  const mv=ev=>{ sh.style.transform=`translateY(${Math.max(0,ev.clientY-y0)}px)`; }, up=ev=>{ g.removeEventListener('pointermove',mv); sh.style.transition=sh.style.transform=''; const dy=ev.clientY-y0; if(dy>130||(dy>40&&dy/(Date.now()-t0)>.6)) closeSheet(); };
  g.addEventListener('pointermove',mv); g.addEventListener('pointerup',up,{once:true}); g.addEventListener('pointercancel',up,{once:true}); });

/* ---------- first opening: the Home Screen first, because an app there keeps its own data, then three numbers */
const BODY = [['weight','Weight','kg','In the morning, before breakfast',40,140],['height','Height','cm','',140,210],['bf','Body fat','%','Your best guess is fine',4,40]];
const installed = () => !!navigator.standalone||matchMedia('(display-mode:standalone)').matches;
const inSafari = () => /iPhone|iPad|iPod/.test(navigator.userAgent)&&!installed();
const hello = () => window.claude&&store.state==='wait'&&store.hint!=='slow'?'wait' : !window.claude&&inSafari()&&!UI.here?'add' : 'setup';
const HELLO = {
  wait:()=>`<p>${store.hint?'Looking for your data':''}</p>`,
  add:()=>`<h1>Put Forma on your Home Screen</h1><p>It then opens like any other app, full screen and without internet.</p></div>
    <section class="card"><ol class="steps"><li>Tap <span class="key">${ico('share')}</span> Share. If you don't see it, first tap <span class="key">${ico('lines')}</span> next to the web address, or <span class="key">${ico('dots')}</span> at the bottom.</li><li>Scroll down and tap "Add to Home Screen".</li><li>Leave "Open as Web App" on and tap Add.</li><li>Close Safari and open Forma from its new icon.</li></ol></section>
    <button class="btn soft" data-a="here">Use it in Safari instead</button><div>`,
  setup:()=>`<h1>Welcome to Forma</h1><p>Three numbers set your calories, protein and targets. ${window.claude?'Only you can see them.':'They stay on this phone.'}</p></div>
    ${store.hint==='slow'?`<div class="note t-move">${tile('info','move')}<span><b>Your saved data is not here yet</b><small>You can start now. Earlier entries appear as soon as the connection is back.</small></span></div>`:''}
    <section class="card flush">${BODY.map(([k,n,u,s])=>`<label class="field"><span>${n}, ${u}${s?`<small>${s}</small>`:''}</span><input id="f-${k}" data-f="${k}" inputmode="decimal" autocomplete="off" placeholder="${u}" value="${esc(UI.form[k]||'')}"></label>`).join('')}</section>
    <button class="btn" data-a="setup">Create my plan</button><button class="btn soft" data-a="sheet|restore" style="margin-top:10px">I have a backup</button><p class="foot">You can change these later in Settings.</p><div>`
};

/* ---------- drawing */
const TABS = [['today','Today','train'],['train','Train','train'],['eat','Eat','food'],['health','Health','rest'],['plan','Plan','move']];
function render(top){
  const v=$('#view'), y=top?0:v.scrollTop, ok=hasBody(S); $('#tabs').hidden=!ok;
  if(!ok){ const k=hello()+store.hint; if(top||v.dataset.hello!==k){ v.dataset.hello=k; v.innerHTML=`<div class="page"><div class="wash" style="--w1:color-mix(in srgb,var(--train) 62%,transparent);--w2:color-mix(in srgb,var(--move) 55%,transparent)"></div><div class="hello"><img src="icon-180.png" width="84" height="84" alt="">${HELLO[hello()]()}</div></div>`; v.scrollTop=0; onScroll(); } return; }
  delete v.dataset.hello;
  v.innerHTML=`<div class="page" style="--tint:var(--${TABS.find(t=>t[0]===UI.tab)[2]}-t)">${VIEWS[UI.tab]()}</div>`; v.scrollTop=y; onScroll();
  $('#tabs').innerHTML=TABS.map(([k,n,c])=>`<button data-a="tab|${k}" style="--c:var(--${c}-t)" ${k===UI.tab?'aria-current="page"':''}>${ico(k)}${n}</button>`).join(''); $('#tabs').style.setProperty('--n',TABS.findIndex(t=>t[0]===UI.tab));
  drawCharts(v); slide(v); UI.pop=null;
  const a=$$('.arcs .v',v); if(a.length){ const vals=a.map(c=>+c.dataset.v); requestAnimationFrame(()=>requestAnimationFrame(()=>a.forEach((c,i)=>{ c.style.strokeDashoffset=c.dataset.l*(1-vals[i]); c.style.opacity=vals[i]>.004?1:0; }))); UI.arc=vals; }
  try{ sessionStorage.setItem('forma-ui',JSON.stringify({tab:UI.tab,eat:UI.eat,health:UI.health})); }catch(e){}
}
const softRender = () => { if(!PL()) render(); };
const onScroll = () => { const v=$('#view'); v.classList.toggle('scrolled',v.scrollTop>52); };
$('#view').addEventListener('scroll',onScroll,{passive:true});
let rw=innerWidth; addEventListener('resize',()=>{ if(innerWidth!==rw){ rw=innerWidth; drawCharts(); } });
document.addEventListener('visibilitychange',()=>{ if(document.hidden) return; if(PL()) awake(); if(UI.seen!==today()){ UI.seen=UI.date=today(); loadS(); if(!PL()) render(true); } });

function boot(st){
  store.load(); let u={}; try{ u=JSON.parse(sessionStorage.getItem('forma-ui'))||{}; }catch(e){}
  Object.assign(UI,u); if(st&&st.tab) Object.assign(UI,{tab:st.tab,eat:st.eat,health:st.health,date:st.date||UI.date});
  render(true); if(st&&st.pl){ const d=st.pl.d; if(st.pl.demo||day(d).ses){ UI.pl={...st.pl,k:''}; UI.pf=st.pf||{}; drawPlayer(true); awake(); clearInterval(tickT); tickT=setInterval(tickRest,250); } }
  else if(st&&st.sheet){ UI.sheet=st.sheet; UI.form=st.form||{}; drawSheet(true); }
  store.connect().catch(()=>{});
}
const hot = window.claude&&claude.hot;
if(hot&&hot.snapshot) hot.snapshot(()=>({tab:UI.tab,eat:UI.eat,health:UI.health,date:UI.date,sheet:UI.sheet&&{name:UI.sheet.name,args:UI.sheet.args},form:UI.form,pl:UI.pl,pf:UI.pf}));
if(hot&&hot.ready) hot.ready(boot); else boot(hot&&hot.data);

// offline support when Forma runs on its own web address
if(!window.claude&&'serviceWorker' in navigator&&(location.protocol==='https:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname))){
  navigator.serviceWorker.register('sw.js').catch(()=>{}); try{ navigator.storage&&navigator.storage.persist&&navigator.storage.persist(); }catch(e){}
}
