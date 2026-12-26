/* Forma: the screens. The data files, engine.js and art.js load first. */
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
const UI = {tab:'today',date:today(),seen:today(),eat:'menu',me:'size',shop:null,span:28,past:false,sheet:null,stack:[],form:{},now:{},pl:null};
const clampDate = () => UI.date<S.start?S.start:UI.date;
const kindC = p => p.light?'rest':p.k==='cut'?'train':p.k==='build'?'food':'body'; // checked for colour-blind readers
const goalSteps = d => S.stepGoal||STEP_GOAL(weekOf(S,d));
const clockNow = () => { const n=new Date(); return n.getHours()*60+n.getMinutes(); };
const dayName = s => dfmt(s,{weekday:'long'}), dayMonth = s => dfmt(s,{day:'numeric',month:'long'});
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
let tap; // Android vibrates. On an iPhone a hidden system switch gives the same light tap.
function buzz(){ try{ if(navigator.vibrate) return navigator.vibrate(8); if(!tap){ tap=document.createElement('label'); tap.innerHTML='<input type="checkbox" switch>'; tap.style.display='none'; document.body.append(tap); } tap.click(); }catch(e){} }
let toastT; const toast = (t,undo) => { const e=$('#toast'); UI.undo=undo||null; e.innerHTML=`<span>${esc(t)}</span>${undo?'<button data-a="undo">Undo</button>':''}`; e.className='on'; clearTimeout(toastT); toastT=setTimeout(()=>{ e.className=''; UI.undo=null; },undo?4600:Math.max(2600,1200+t.length*55)); };
const wrong = (e,t,quiet) => { $('span',e.closest('label')).dataset.wrong=t; e.setAttribute('aria-invalid','true'); if(!quiet) e.focus(); shake(e); }; // said right where you type
const shake = e => { if(!still()) e.animate([0,-7,6,-4,3,0].map(x=>({transform:`translateX(${x}px)`})),{duration:360}); };
const right = e => { if(e.hasAttribute('aria-invalid')){ e.removeAttribute('aria-invalid'); delete $('span',e.closest('label')).dataset.wrong; } };
const limits = c => 'Use a number from '+fmt(c.min)+' to '+fmt(c.max);
const snap = k => { const o=clone(DB[k]||{}); return () => { delete o.u; delete o.b; store.put(k,o); render(); redrawSheet(); }; }; // how to take a change back

/* ---------- drawing: compare the new page with the one on screen and touch only what differs, so things move instead of jump */
const same = (x,y) => x.nodeType===y.nodeType&&x.nodeName===y.nodeName&&(x.nodeType!==1||x.getAttribute('data-k')===y.getAttribute('data-k'));
function morph(a,b){
  for(const {name} of [...a.attributes]) if(!b.hasAttribute(name)) a.removeAttribute(name);
  for(const {name,value} of [...b.attributes]) if(a.getAttribute(name)!==value) a.setAttribute(name,value);
  if(a.nodeName==='INPUT'&&a.type!=='file'&&a!==document.activeElement&&b.hasAttribute('value')&&a.value!==b.getAttribute('value')) a.value=b.getAttribute('value');
  if(a.nodeName!=='TEXTAREA'&&!a.hasAttribute('data-chart')) kids(a,b); // charts draw themselves
}
function kids(a,b){
  let p=a.firstChild;
  for(const y of [...b.childNodes]){
    let x=p; while(x&&!same(x,y)) x=x.nextSibling;
    if(!x){ if(y.nodeType===1&&y.hasAttribute('data-k')) y.classList.add('in','fresh'); a.insertBefore(y,p); continue; }
    while(p!==x){ const n=p.nextSibling; p.remove(); p=n; }
    p=x.nextSibling; if(x.nodeType===1) morph(x,y); else if(x.data!==y.data) x.data=y.data;
  }
  while(p){ const n=p.nextSibling; p.remove(); p=n; }
}
const parse = h => { const t=document.createElement('template'); t.innerHTML=h; return t.content; };
const twoFrames = f => requestAnimationFrame(()=>requestAnimationFrame(f));
const glide = (e,k,o) => { const a=e.animate(k,o); a.pause(); twoFrames(()=>a.play()); }; // drawn first, moves after: the first drawing of a picture would swallow the start of the movement
function put(el,h,calm){
  const at=!calm&&el.classList.contains('page')&&!still()?new Map([...el.children].map(n=>[n,n.getBoundingClientRect().top])):[];
  kids(el,parse(h));
  const f=el.querySelectorAll('.fresh'); if(calm) f.forEach(n=>n.classList.remove('in','fresh')); else if(f.length) twoFrames(()=>f.forEach(n=>n.classList.remove('fresh')));
  for(const [n,y] of at){ const d=n.isConnected?y-n.getBoundingClientRect().top:0; if(Math.abs(d)>1&&Math.abs(d)<700) glide(n,[{transform:`translateY(${d}px)`},{transform:'none'}],{duration:420,easing:'cubic-bezier(.32,.72,0,1)'}); }
}
function sideways(p,dir,stay,week){ // another day, week or list comes in from its own side; the top of the page stays where it is
  if(still()) return; const k=x=>[{transform:`translateX(${dir*x}px)`,opacity:.01},{transform:'none',opacity:1}], o={duration:440,easing:'cubic-bezier(.2,.85,.25,1)'};
  if(week){ for(const e of $$('button:not(.nav)',week)) glide(e,k(64),o); glide(week,k(64),{...o,pseudoElement:'::before'}); }
  for(const e of p.children) if(!e.matches(stay)) glide(e,k(36),o);
}

/* ---------- small pieces */
const go = ico('right');
const row = (t,{s='',r='',a,p='',plain}={}) => `<button class="row" data-a="${a}">${p?pic(p):''}<span class="row-b"><b>${t}</b>${s?`<small>${s}</small>`:''}</span><span class="row-r">${r}${plain?'':go}</span></button>`;
const text = (t,s) => `<div class="row"><span class="row-b"><b>${t}</b><small>${s}</small></span></div>`;
const fact = (n,v,s='') => `<div class="field"><span>${n}${s?`<small>${s}</small>`:''}</span><b class="num">${v}</b></div>`;
const check = (on,a,label) => `<button class="ck" aria-pressed="${!!on}" aria-label="${esc(label)}" data-a="${a}"><i>${ico('check')}</i></button>`;
const seg = (opts,cur,act) => { const i=opts.findIndex(o=>o[0]===cur); return `<div class="seg ${i<0?'none':''}" style="--n:${opts.length};--i:${Math.max(0,i)}">${opts.map(([k,n])=>`<button aria-pressed="${k===cur}" data-a="${act}|${k}">${n}</button>`).join('')}</div>`; };
const item = ({k,p,n,s,done,open,chk},o={}) => `<div class="it ${done?'done':''} ${o.big?'lg':''}${o.sm?'sm':''}" data-k="${k}"><button class="it-m" data-a="${open||chk}">${p?pic(p):''}<span class="row-b"><b>${n}</b>${s?`<small>${s}</small>`:''}</span>${o.r||''}</button>${chk&&!o.view?check(done,chk,n):''}</div>`;
const head = (t,sub,right='') => `<div class="head"><div><h1>${t}</h1>${sub?`<p>${sub}</p>`:''}</div>${right}</div>`;
const list = a => `<ul class="dots">${a.map(x=>`<li>${x}</li>`).join('')}</ul>`;
const steps = a => `<ol class="steps">${a.map(x=>`<li>${x}</li>`).join('')}</ol>`;
const tag = (t,c) => `<span class="tag g-${c}">${t}</span>`;
const pill = (t,a,on) => `<button class="pill ${on?'on':''}" data-a="${a}">${t}${ico('down')}</button>`;
const did = t => `<p class="did">${ico('check')}${t}</p>`;
const btns = (b,cls='lean') => `<div class="btns ${cls}">${b.filter(Boolean).map(([t,a,soft],i)=>`<button class="btn ${i||soft?'soft':''}" data-a="${a}">${t}</button>`).join('')}</div>`;
const note = (p,t,s,a) => `<section class="notes" data-k="notes"><${a?'button':'div'} class="note" data-k="note-${t.replace(/\W+/g,'').toLowerCase()}" ${a?`data-a="${a}"`:''}>${pic(p)}<span><b>${t}</b><small>${s}</small></span>${a?go:''}</${a?'button':'div'}></section>`;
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
const ring = (c,v,ic) => `<span class="ring ${v<.005?'zero':''}" style="--c:var(--${c})"><svg viewBox="0 0 62 62" aria-hidden="true"><circle cx="31" cy="31" r="28"/><circle class="v" cx="31" cy="31" r="28" pathLength="100" style="stroke-dashoffset:${trim(100*(1-v))}"/></svg>${ico(ic)}</span>`;
function weekStrip(names){ // swipe it, or use the arrows
  const d=UI.date, mon=addDays(d,-dow(d));
  return `<div class="week ${names?'named':''}" style="--i:${dow(d)}"><button class="nav" data-a="date|${addDays(d,-7)}" aria-label="Previous week">${ico('left')}</button>${DAYS.map((n,i)=>{ const x=addDays(mon,i), v=x>=S.start&&x<=today()?progress(x).all:0;
    return `<button data-a="date|${x}" ${x===d?'aria-current="date"':''} class="${x===today()?'is-today':''}" aria-label="${longDate(x)}"><em>${n}</em><span class="d">${v>.01?`<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.4" pathLength="100" style="stroke-dashoffset:${trim(100*(1-v))}"/></svg>`:''}<b>${D(x).getDate()}</b></span>${names?`<small>${x<S.start?'':(q=>q?SESSIONS[q].n.split(' ')[0]:'Cardio')(sessionOf(x,day(x)))}</small>`:''}</button>`; }).join('')}<button class="nav" data-a="date|${addDays(d,7)}" aria-label="Next week">${ico('right')}</button></div>`;
}
const backLink = d => d===today()?'':` <button class="link" data-a="date|${today()}">Back to today</button>`;

/* ---------- what happens on a day. Supplements belong to their meal, so one tap covers both */
const SHORT = {skyrBowl:'Skyr bowl',overnightOats:'Overnight oats',eggsToast:'Eggs on toast',twarozek:'Twarożek on toast',shakshuka:'Shakshuka',chickenRice:'Chicken and rice',turkeyChili:'Turkey chilli',beefBuckwheat:'Beef goulash',lentilCurry:'Chicken curry',roastChicken:'Roast chicken',meatballPasta:'Meatball pasta',chickenBeet:'Chicken and beetroot',salmonPotato:'Salmon and potatoes',codRice:'Cod and rice',prawnRice:'Prawn fried rice',mackerelPotato:'Mackerel salad',omelette:'Fridge omelette',bananaRice:'Skyr and banana',wheyOat:'Protein shake',cottageRice:'Apple rice cakes',skyrChoc:'Skyr and chocolate',grabLunch:'Shop\u2011bought lunch',grabPre:'Skyr drink, banana',hotelBreakfast:'Hotel breakfast',travelMain:'Restaurant plate'};
const mealsOily = f => f.slots.some(s=>MEALS[f.menu[s]].oily);
const WITH = {breakfast:'am',lunch:'mid',dinner:'pm'};
const withMeal = (f,s) => ({breakfast:mealsOily(f)?['Creatine and vitamin D','No omega-3 today: you eat oily fish']:['Creatine, vitamin D, omega-3','5 g, 2,000 IU and 500 mg'],lunch:['Psyllium in water','5 g in 300 ml, 15 minutes before lunch'],dinner:['Magnesium','200 mg']})[s];
const PREP = S => [
  ['moje','Fill in the free NFZ health check','In the mojeIKP app. The referral can take 30 days, so start now.','sheet|check|moje','review'],
  ['blood1','Blood test on '+dayName(S.start),'Before 10:00, fasting, after 3 days without hard training. Not possible? The app moves it to '+dayMonth(bloodDays(S,1)[0].d)+'.','sheet|blood','blood'],
  ['kit','Buy the kit','Kitchen scale, 8 glass boxes, tape measure, upper-arm blood pressure monitor.','','weigh'],
  ['photo','Take day-one photos','Front, side and back. Morning, same light, same spot.','','photo'],
  ['size','Take your measurements','Waist, chest, arm, thigh and neck. The pictures show where.','me|size','waist'],
  ['times','Check your times','Gym, bedtime and wake time set your whole day.','sheet|settings','sleep'],
  ['label','Read your supplement labels','Add up vitamin B6 across all of them. Stay under 12 mg a day.','sheet|supps','pills']
];
/* The first blood test is on day one. Not ticked and no results? Then it moves to the first light week. */
const tests = () => { const next=bloodDays(S,1)[0].d; return bloodDays(S,today()>S.start&&!(day(S.start).tk||{}).blood&&!Object.keys(DB).some(k=>k.startsWith('labs-')&&k.slice(5)<next)); };
const jobsOn = d => { const out=[]; for(let j=-1;j<8;j++){ const k=addDays(d,j); if(!COOKS[dow(k)]||k<addDays(S.start,-1)) continue; const shop=shopDay(S,k)===d, cook=cookDate(S,k)===d; if(shop||cook) out.push({k,shop,cook}); } return out; }; // shopping and cooking on a day
const cardioOf = d => { const p=phaseOf(S,d); return p.light||(p.from>1&&p.from<26?p.bw+1:p.w)%2?'easy':'intervals'; }; // start easy, then alternate. After a light week, start hard
const portions = k => Object.values(cookPlan(S,k,day).meals).reduce((t,a)=>t+a.length,0);
const cookedOn = (d,s) => { const k=cookOf(d,s), on=k&&cookDate(S,k); return on&&(on<d||(on===d&&s==='dinner'))?on:null; }; // the day it is cooked, if that is not at the moment you eat it
function effort(d,s,id){ // what you do for this meal
  const M=MEALS[id], on=M.batch&&cookedOn(d,s);
  if(M.est) return '';
  if(s==='breakfast'&&d===S.start&&shopDay(S,addDays(d,-1))===d) return 'Or whatever you have at home'; // shops are still closed the day before
  return on?(on===d?'From today\'s cook':`Cooked on ${dayName(on)}, just reheat it`):M.eve?'Made the evening before':`Ready in ${M.t} minutes`;
}
function timeline(d){ // k key, t time, p picture, n name, s line in the list, l lines and b buttons on the big card
  const x=day(d), c=clock(S,d), f=dayFood(S,d,x), i=dow(d), tk=x.tk||{}, out=[], w=weekOf(S,d), sid=sessionOf(d,x), next=addDays(d,1);
  const add=(k,t,o,after=0)=>out.push({k,t,o:t+after,l:[],b:[],...o}), tick=k=>({done:!!tk[k],chk:'tick|'+k});
  add('w',c.wake,{p:'weigh',n:'Weigh in',s:x.w?trim(x.w)+' kg':'Before you eat or drink',done:!!x.w,open:'sheet|num|w',chk:'sheet|num|w'});
  const blood=(d===S.start?bloodDays(S):tests()).find(b=>b.d===d);
  if(blood) add('blood',c.wake+10,{p:'blood',n:'Blood test',s:'Fasting, before 10:00',l:['Fasting, before 10:00. Water is fine.'],b:[['Done','tick|blood'],['What to ask','sheet|blood']],open:'sheet|blood',...tick('blood')});
  if(w===1||i===6) add('bp',c.wake+5,{p:'press',n:'Blood pressure',s:x.bp?x.bp.join('/'):'After 5 minutes sitting',l:['Sit for 5 minutes, then take two readings.'],b:[['Enter it','sheet|bp']],done:!!x.bp,open:'sheet|bp',chk:'sheet|bp'});
  if(i===6&&w%2) add('photo',c.wake+15,{p:'photo',n:'Progress photos',s:'Front, side and back',l:['Front, side and back. Same light, same spot.'],b:[['Done','tick|photo']],...tick('photo')});
  if(i===6&&w%4===0) add('size',c.wake+20,{p:'chest',n:'Monthly measurements',s:'Chest, arm, thigh and neck',l:['Chest, arm, thigh and neck. The pictures show where.'],b:[['Measure','me|size']],done:['ch','ar','th'].some(k=>x[k]!=null),open:'me|size',chk:'me|size'});
  for(const s of f.slots){ const m=f.meals[s], id=m.id, P=withMeal(f,s), a=s+'|'+d;
    add('m-'+s,c[s],{p:id,slot:s,n:SHORT[id],s:SLOTS[s]+({breakfast:' and supplements',lunch:', psyllium first',dinner:' and magnesium'}[s]||''),l:[effort(d,s,id),P?(s==='lunch'?'Psyllium in water 15 minutes before.':'With it: '+P[0][0].toLowerCase()+P[0].slice(1)+'.'):`${fmt(m.tot.k)} kcal, ${Math.round(m.tot.p)} g protein.`],b:[['Eaten','ate|'+a],[MEALS[id].est?'What to pick':'Recipe','sheet|meal|'+a]],done:!!(x.m&&x.m[s]),open:'sheet|meal|'+a,chk:'ate|'+a}); }
  if(!(sid&&c.gym<900)) add('walk',c.lunch+30,{p:'walk',n:'15-minute walk',s:'After lunch',l:[`Your goal today is ${fmt(goalSteps(d))} steps.`],b:[['Done','tick|walk'],['Add steps','sheet|num|st']],open:'sheet|num|st',...tick('walk')});
  for(const {k,shop,cook} of jobsOn(d)){
    if(shop) add('shop',c.shop||c.cook-60,{p:'shop',n:'Shop for '+(cook?'today':dayName(cookDate(S,k))+'\'s cook'),s:shopsOpen(next)?'Your list is ready':'Large shops are closed tomorrow',l:[shopsOpen(next)?'Your list is ready.':'Your list is ready. Large shops are closed tomorrow.'],b:[['Open the list','goshop|'+k],['Done','tick|shop']],open:'goshop|'+k,...tick('shop')});
    if(cook) add('cook',c.cook,{p:'cook',n:'Cook for 3 days',s:many(portions(k),'portion')+', about 70 minutes',l:[many(portions(k),'portion')+', about 70 minutes.'],b:[['Start','sheet|cook|'+k],['Done','tick|cook']],open:'sheet|cook|'+k,...tick('cook')}); }
  if(sid){ const b=blocksFor(S,d,x), n=countSets(b), at=Object.values((x.ses&&x.ses.log)||{}).reduce((t,a)=>t+a.length,0);
    add('gym',c.gym||c.cardio,{p:SESSIONS[sid].g,go:1,n:SESSIONS[sid].n,s:x.ses&&x.ses.done?'Done':`${n} sets, ${minutesFor(b,modeOf(x))} minutes`,l:[`${SESSIONS[sid].f}. ${at?at+' of '+n:n} sets${at?' done':', about '+minutesFor(b,modeOf(x))+' minutes'}.`],b:[at||(c.gym||c.cardio)-clockNow()<=90?[ico('play')+(at?'Continue':'Start'),'play']:['See the workout','tab|train']],done:!!(x.ses&&x.ses.done),open:'tab|train',chk:'sesdone'}); }
  else { const k=cardioOf(d); add('cardio',c.cardio,{p:'cardio',n:CARDIO[k].n,s:CARDIO[k].min+' minutes',l:[CARDIO[k].min+' minutes on any machine, or uphill.'],b:[['Done','tick|cardio'],['How to do it','sheet|cardio']],open:'sheet|cardio',...tick('cardio')}); }
  if(i===6&&w>=1) add('checkin',c.checkin,{p:'review',n:'Weekly check-in',s:'2 minutes, sets next week\'s calories',l:['2 minutes. It sets your calories for next week.'],b:[['Start','sheet|checkin']],done:!!DB['c-'+d],open:'sheet|checkin',chk:'sheet|checkin'});
  if(MEALS[menuOf(S,next,day(next)).breakfast].eve) add('eve',c.dinner+20,{p:'overnightOats',n:'Make tomorrow\'s oats',s:'3 minutes, then the fridge',l:['3 minutes, then into the fridge.'],b:[['Done','tick|eve'],['Recipe','sheet|meal|breakfast|'+next]],open:'sheet|meal|breakfast|'+next,...tick('eve')});
  const z=clock(S,next).wake+1440-c.bed, zz=Math.floor(z/60)+' h'+(z%60?' '+z%60+' min':''); add('bed',c.bed,{p:'sleep',night:1,n:'Lights out',s:zz+' of sleep',l:[`${zz} until your alarm at ${toHM(clock(S,next).wake)}.`],b:[['Done','tick|bed'],['Wind down','sheet|read|sleep']],open:'sheet|read|sleep',...tick('bed')});
  return out.sort((a,b)=>a.o-b.o);
}

/* ---------- today: one thing to do now, the rest stays quiet */
function nowCard(q,d,on){
  const soon=on||q.t<=clockNow()+15, at=toHM(q.t), when=q.slot?(soon?'Now · '+SLOTS[q.slot]:q.slot==='pre'?SLOTS.pre+', '+at:SLOTS[q.slot]+' at '+at):soon?'Now':'Next at '+at;
  if(q.k==='w') return `<section class="now flat ${soon?'is':''}" data-k="now-w"><p class="lbl">${soon?'Good morning':when}</p><h2>${lastOf('w')?'Weigh in':'Your first weigh-in'}</h2><p>After the toilet, before you eat or drink.</p>${stepper('w','kg',.1,'now',NUMS.w.def())}<div class="btns" style="padding-top:14px"><button class="btn" data-a="weigh">Save weight</button></div></section>`;
  return `<section class="now ${soon?'is':''} ${q.go?'go':q.night?'night':''}" data-k="now-${q.k}"${q.open?` data-a="${q.open}"`:''}>${pic(q.p,WHOLE.has(q.p)?'whole':'')}<p class="lbl">${when}</p><h2>${q.n}</h2><p>${q.l.filter(Boolean).map(z=>/[.!?]$/.test(z)?z:z+'.').join(' ')}</p>${btns(q.b)}</section>`;
}
const WHOLE = new Set(['overnightOats','wheyOat','grabPre','grabLunch','weigh','shop','review']); // these are not round, so they are shown whole
function notes(d){ // one at a time, the most useful first
  const out=[], p=phaseOf(S,d), N=(...a)=>out.push(note(...a)), t=today(), m=clockNow(), k=clock(S,d).coffee;
  if(d===t&&d>=S.start&&m>k-90&&m<k) N('coffee','Last coffee by '+toHM(k),'Later ones cut into your sleep.');
  if(p.id==='after') N('review','Your plan is complete','Tap to send your backup to Claude, your coach. Your next six months start from your real results.','export');
  if(d===t&&checkDay()&&(dow(t)<2||m>clock(S,d).checkin+75)) N('review','Your weekly check-in is waiting','2 minutes. It sets your calories.','sheet|checkin');
  const b=tests().find(q=>q.d===addDays(d,1)); if(b) N('blood','Blood test tomorrow morning','Finish dinner by 22:00, then only water.','sheet|blood');
  if(d===S.start&&shopDay(S,addDays(d,-1))===d&&(d!==t||m<900)) N('shop','Shops reopen today','Have what is at home for breakfast and buy lunch out. Shop and cook after work.');
  if(HOLIDAYS[d]&&d>=S.start) N('shop',HOLIDAYS[d],'Large shops are closed today. Check your gym\'s hours too.');
  if(d.endsWith('-12-31')) N('shop','New Year\'s Eve','Gyms and shops often close early. Train in the daytime.');
  if(p.id!=='after'&&(d===S.start||d>S.start&&phaseOf(S,addDays(d,-1)).id!==p.id)) N('review',p.n+' starts today',p.d,'sheet|plan');
  if(day(d).mode==='travel') N('travelMain','Eating out','What to order, and what contains gluten.','sheet|read|out');
  return out[0]||'';
}
const stepAvg = () => { const v=[...Array(7)].map((_,i)=>day(addDays(today(),-i)).st).filter(Boolean); return v.length?v.reduce((t,x)=>t+x,0)/v.length:null; };
const stepWeeks = () => { const e=roadmap(S.route).find(x=>x.id==='light2').to, s=weekOf(S,today())>e?e:0; return [...Array(s?26-e:e)].map((_,i)=>{ const f=addDays(S.start,(s+i)*7), v=[...Array(7)].map((_,j)=>day(addDays(f,j)).st).filter(Boolean); return {n:s+i+1,f,goal:goalSteps(f),v:v.length?v.reduce((t,x)=>t+x,0)/v.length:null}; }); };
const stepLine = d => { const v=day(d).st, g=goalSteps(d); return `<button class="walked" data-a="sheet|num|st">${ring('move',Math.min(1,(v||0)/g),'walk')}<span class="row-b"><b>${v?fmt(v):'Steps'}</b><small>${v?'of '+fmt(g)+' steps':'Goal: '+fmt(g)+' a day'}</small></span><span class="pill">${v?'Edit':'Add'}</span></button>`; };
function before(d){ // the days before the plan
  const n=diffDays(d,S.start), done={...(TAPE.every(lastOf)?{size:1}:{}),...(S.prep||{})}, P=PREP(S), x=day(S.start), sid=sessionOf(S.start,x), b=blocksFor(S,S.start,x), left=P.filter(q=>!done[q[0]]), ok=P.filter(q=>done[q[0]]);
  return head(dayName(d),dayMonth(d)+backLink(d))+weekStrip()+
  `<section class="now" data-k="now-start">${pic(sid?SESSIONS[sid].g:'cardio')}<p class="lbl">${n===1?'Your plan starts tomorrow':'Your plan starts in '+n+' days'}</p><h2>${sid?SESSIONS[sid].n:'Rest day'} on ${dayName(S.start)}</h2><p>${dayMonth(S.start)}${sid?` at ${toHM(clock(S,S.start).gym)}. ${countSets(b)} sets, about ${minutesFor(b,modeOf(x))} minutes`:''}.</p><div class="btns lean"><button class="btn" data-a="date|${S.start}">See day one</button></div></section>`+
  notes(d)+(d<=today()?stepLine(d):'')+
  `<h2>Before you start${ok.length?`<small>${ok.length} of ${P.length} done</small>`:''}</h2>${[...left,...ok].map(([k,a,s,o,p])=>item({k:'prep-'+k,p,n:a,s:done[k]?'':s,done:done[k],open:o,chk:'prep|'+k})).join('')}${shopDay(S,addDays(S.start,-1))===S.start?`<p class="foot">Large shops are closed until ${longDate(S.start)}, so your first shop and cook happen on day one.</p>`:''}`;
}
const MODE = {normal:'Normal day',busy:'Busy day',travel:'Travel day'};
const inList = (q,view) => item({...q,s:toHM(q.t)+(q.s?' · '+q.s:'')},{view});

const VIEWS = {
  today(){
    const d=UI.date, t=today(); if(d<S.start) return before(d);
    const p=progress(d), x=p.x, m=clockNow(), L=timeline(d), live=d===t, mode=x.mode||'normal';
    const going=begun(x)&&!x.ses.done&&Date.now()-x.ses.t0<108e5; // a workout you have started stays on top
    const now=live&&(going&&L.find(q=>q.k==='gym')||L.find(q=>!q.done&&q.t>=m-75)), old=live?L.filter(q=>q!==now&&(q.done||q.t<m-75)):[], later=L.filter(q=>q!==now&&!old.includes(q)), open=old.filter(q=>!q.done);
    const R=(c,ic,v,a,b,act)=>`<button data-a="${act}">${ring(c,v,ic)}<b>${a}</b><small>${b}</small></button>`;
    return head(dayName(d),dayMonth(d)+backLink(d),pill(MODE[mode],'sheet|mode',mode!=='normal'))+weekStrip()+
    (live?now?nowCard(now,d,going&&now.k==='gym'):`<section class="now night" data-k="now-end">${pic('sleep')}<p class="lbl">All done</p><h2>That was a good day</h2><p>See you tomorrow at ${toHM(clock(S,addDays(d,1)).wake)}.</p></section>`:'')+
    notes(d)+
    (d>t?'':`<section class="rings">${p.sid?R('train','train',p.v[0],x.ses&&x.ses.done&&!p.sets?p.planned:p.sets,'of '+p.planned+' sets','tab|train'):R('train','train',p.v[0],p.v[0]?'Done':'Cardio',CARDIO[cardioOf(d)].min+' min','sheet|cardio')}${R('food','eat',p.v[1],fmt(p.eaten.k),'of '+fmt(p.f.target.k)+' kcal','sheet|food|'+d)}${R('move','walk',p.v[2],fmt(x.st||0),'of '+fmt(p.goal)+' steps','sheet|num|st')}</section>`)+
    (live?(later.length?`<h2>Later today</h2>${later.map(q=>inList(q)).join('')}`:'')+
      (old.length?`<div class="foldrow"><button class="fold" data-a="fold" aria-expanded="${UI.past}">Earlier<small>${open.length?open.length+' to tick':'all done'}</small>${ico('down')}</button>${open.some(byTap)?'<button class="link" data-a="catchup">Mark all done</button>':''}</div>${UI.past?old.map(q=>inList(q)).join(''):''}`:'')
    :`<h2>${d<t?'What you did':'The plan'}${d<t&&L.some(q=>!q.done&&byTap(q))?'<button class="link" data-a="catchup">Mark all done</button>':''}</h2>${L.map(q=>inList(q,d>t)).join('').replace(/class="it done/g,'class="it done keep')}`);
  },

  train(){
    const d=clampDate(), x=day(d), p=phaseOf(S,d), sid=sessionOf(d,x), mode=modeOf(x), b=blocksFor(S,d,x), ses=x.ses||{}, eff=[effortOf(p,0),effortOf(p,1)];
    const more=`<section class="card clear" style="margin-top:26px">${row('Strength and weekly sets',{a:'sheet|strength'})}${row('How to add weight',{a:'sheet|read|progress'})}</section>`;
    if(!sid){ const k=cardioOf(d), C=CARDIO[k], on=x.tk&&x.tk.cardio;
      return head(C.n,(d===today()?'Today':dayName(d))+', no weights'+backLink(d),pill('Change','sheet|swapses'))+weekStrip(1)+
      `<section class="now" data-k="ses-cardio">${pic('cardio')}<p class="lbl${on?' did':''}">${on?ico('check')+'Done':'Cardio'}</p><h2>${C.min} minutes</h2><p>${k==='easy'?'115 to 135 beats a minute. You can still talk in full sentences.':'4 hard rounds of 4 minutes at 160 to 172 beats a minute.'}</p>${btns(d>today()?[['How to do it','sheet|cardio']]:on?[['How to do it','sheet|cardio',1],['Undo','tick|cardio']]:[['Done','tick|cardio'],['How to do it','sheet|cardio']])}</section>`+more; }
    const g=SESSIONS[sid], sets=Object.values(ses.log||{}).reduce((t,a)=>t+a.length,0), mins=ses.done&&ses.t0&&ses.t1?Math.max(1,Math.round((ses.t1-ses.t0)/6e4)):minutesFor(b,mode), n=countSets(b);
    const stop=p.light?'Light week: stop 4 reps before failure.':`Stop ${many(eff[0],'rep')} before failure${eff[1]?', '+eff[1]+' on small lifts':'. Take small lifts to failure'}.`;
    const last=e=>{ const l=hist(e.ex)[0]; return l&&EX[e.ex].kg!==0?trim(Math.max(...l.sets.map(q=>q[0])))+' kg':''; };
    return head(g.n,g.f+backLink(d),pill(mode!=='full'?MODES[mode]:ses.tired?'Easier':'Adjust','sheet|adjust',mode!=='full'||ses.tired))+weekStrip(1)+
    `<section class="now ${ses.done?'':'go'}" data-k="ses-${ses.done?'done':'open'}">${pic(g.g)}<p class="lbl${ses.done?' did':''}">${ses.done?ico('check')+'Done':d===today()?sets?'Started':'Today':dayName(d)}</p><h2>${many(mins,'minute')}</h2><p>${ses.done&&sets?`${sets} sets, ${fmt(lifted(ses.log))} kg lifted.`:`${sets&&!ses.done?sets+' of ':''}${n} sets${sets&&!ses.done?' done':''}. ${stop}`}</p>${btns([[ses.done?'See the log':ico('play')+(d>today()?'Try it':sets?'Continue':'Start'),'play']])}</section>
    <section class="moves">${b.map((bl,i)=>`<div class="ss ${bl.length>1?'two':''}">${bl.map((e,j)=>row(EX[e.ex].n,{s:`${e.sets} × ${range(EX[e.ex])}${j?', no rest in between':''}`,r:last(e),a:'sheet|ex|'+e.ex+'|'+e.base})).join('')}</div>`).join('')}</section>`+more;
  },

  eat(){
    const d=clampDate(), mon=addDays(d,-dow(d));
    if(UI.eat==='shop') return shopView();
    if(UI.eat==='cook') return cookView();
    const t=today(), now=mon===addDays(t,-dow(t))||(t<S.start&&mon===S.start), wk=n=>`<button class="round" data-a="week|${addDays(mon,n*7)}" aria-label="${n<0?'Previous':'Next'} week" ${n<0&&mon<=S.start?'disabled':''}>${ico(n<0?'left':'right')}</button>`;
    return eatHead(dates(mon,addDays(mon,6))+(now?'':` <button class="link" data-a="week|${t}">This week</button>`),wk(-1)+wk(1))+weekMenu(mon);
  },

  profile(){
    const t=today(), p=phaseOf(S,t);
    return head('My Profile',S.height+' cm · '+(p.before?'Starts '+dayMonth(S.start):p.id==='after'?'26 weeks done':'Week '+p.w+' of 26'),`<button class="round" data-a="sheet|settings" aria-label="Settings">${ico('tune')}</button>`)+
    seg([['size','Measurements'],['report','Reports'],['plan','Plan']],UI.me,'me').replace('class="seg ','class="seg top ')+ME[UI.me]();
  }
};
/* ---------- my profile: every number has its own row, its last value and its own button */
const TAPE = ['wa','ch','ar','th','nk'];
const ago = d => { const n=diffDays(d,today()); return n<=0?'Today':n===1?'Yesterday':n<14?n+' days ago':shortDate(d); };
const newest = k => { if(k==='bp'){ const d=daysWith(x=>x.bp).pop(); return d&&{d,v:day(d).bp}; } return lastOf(k); };
function sizeRow(k){
  const c=NUMS[k], l=newest(k), fat=k==='bf'&&!l, est=fat?fatNow():null, now=l&&l.d===today(), due=l&&!now&&diffDays(l.d,today())>=c.every;
  return `<div class="it me" data-k="me-${k}"><button class="it-m" data-a="sheet|metric|${k}">${pic(c.p)}<span class="row-b"><b>${c.n}</b><small>${l?`<b class="num">${show(k,l.v)}</b> · ${ago(l.d)}`:fat?`<b class="num">~${(est||S.bf).toFixed(0)}%</b> · ${est?'from waist and neck':'your estimate'}`:c.when}</small></span></button><button class="pill ${due?'due':''}" data-a="sheet|${k==='bp'?'bp':'num|'+k}" aria-label="${now?'Edit':'Add'} ${c.n.toLowerCase()}">${now?'Edit':'Add'}</button></div>`;
}
const goalLine = () => { const t=today(), c=cutEnd(S), [d,a]=t<c?[c,addDays(c,-1)]:[addDays(S.start,182),addDays(S.start,181)]; return t>a?'':`Goal: ${trim(Math.round(planWeight(S,d)*2)/2)} kg by ${dayMonth(a)}`; };
const labsIn = () => { const ks=Object.keys(DB).filter(k=>k.startsWith('labs-')).sort(), v={}; for(const k of ks) Object.assign(v,DB[k].v); const a=BLOOD.filter(b=>v[b.id]!=null); return a.length?{d:ks[ks.length-1].slice(5),n:a.length,ok:a.filter(b=>labState(b,v[b.id])[1]==='good').length}:null; };
const ME = {
  size(){
    const l=lastOf('w'), now=l&&l.d===today(), b=labsIn(), nb=tests().find(q=>q.d>=today());
    return `<section class="now weight" data-k="me-w" data-a="sheet|metric|w">${pic('weigh','whole')}<p class="lbl ${now?'did':''}">${now?ico('check'):''}Weight</p><div class="big">${trim((l||{v:S.weight}).v)} <small>kg</small></div><p>${l?ago(l.d):'Your starting weight'}<br>${goalLine()}</p>${btns([[now?'Edit':'Add weight','sheet|num|w',now],l&&['History','sheet|metric|w',1]])}</section>
    <h2>Body</h2>${['wa','bf','ch','ar','th','nk'].map(sizeRow).join('')}
    <h2>Health</h2>${['bp','rh','sl','st'].map(sizeRow).join('')}<div class="it me" data-k="me-blood"><button class="it-m" data-a="sheet|blood">${pic('blood')}<span class="row-b"><b>Blood tests</b><small>${b?`<b class="num">${b.ok} of ${b.n}</b> in range · ${shortDate(b.d)}`:nb?'Next: '+shortDate(nb.d):'Twice a year'}</small></span></button><button class="pill" data-a="sheet|labs" aria-label="Add blood results">Add</button></div>
    <p class="foot">Weigh in every morning and measure your waist on Sundays. The rest once a month is enough. A button turns red when it is time again.</p>`;
  },
  report(){
    const t=today(), from=reportFrom(), before=t<S.start, a=avg7(d=>day(d).w,t), l=lastOf('w'), now=a?a.v:l?l.v:S.weight, then=from===S.start?S.weight:(avg7(d=>day(d).w,addDays(from,-1))||{}).v, by=l&&!before&&then!=null?now-then:null, gap=a?a.v-planWeight(S,t):0;
    const say=before||!l?`Your plan takes you to about ${trim(Math.round(planWeight(S,cutEnd(S))*2)/2)} kg by ${dayMonth(addDays(cutEnd(S),-1))}.`:!a?'Weigh in on 3 mornings to see your average.':`${a.v.toFixed(1)} kg on average, ${Math.abs(gap)<.35?'right on your plan':Math.abs(gap).toFixed(1)+' kg '+(gap>0?'above':'under')+' your plan'}.`;
    const big=by==null?`${trim(now)} <small>kg</small>`:`${plusMinus(by,1)} <small>kg ${{7:'this week',28:from===S.start?'since '+dayMonth(from):'in 4 weeks'}[UI.span]||'since '+dayMonth(from)}</small>`;
    const h=habits(from,t), any=h.plan||h.meals||h.st||h.sl, M=(n,v,part,c)=>`<div style="--c:var(--${c})">${n}<b>${v}</b><span class="meter"><i style="width:${Math.round(100*Math.min(1,part||0))}%"></i></span></div>`;
    const R=(k,s,f,tone)=>{ const q=change(s,from); return q?row(NUMS[k].n,{r:`<b>${f(q.v)}</b>${q.by==null||before?'':tag(plusMinus(q.by,k==='bf'||k==='sl'?1:2),tone(q.by))}`,a:'sheet|metric|'+k}):''; };
    const cutting=phaseOf(S,t).k==='cut', down=v=>v<0?'good':v>0&&cutting?'warn':'grey', up=v=>v>0?'good':'grey', flat=()=>'grey', cm=v=>trim(v)+' cm';
    const body=[R('wa',series('wa'),cm,down),R('bf',fatSeries(),v=>'~'+v.toFixed(0)+'%',down),R('ch',series('ch'),cm,up),R('ar',series('ar'),cm,up),R('th',series('th'),cm,up),R('nk',series('nk'),cm,flat)].join('');
    const bp=bpNow(), lb=labsIn(), health=[bp&&row('Blood pressure',{r:`<b>${bp.v.join('/')}</b>${tag(...bpClass(...bp.v))}`,a:'sheet|metric|bp'}),R('rh',series('rh'),String,down),lb&&row('Blood tests',{r:`<b>${lb.ok} of ${lb.n}</b> in range`,a:'sheet|blood'})].filter(Boolean).join('');
    const lifts=liftStats(from), ch=lifts.length?lifts.reduce((s,q)=>s+q.ch,0)/lifts.length:null, weeks=Object.keys(DB).filter(k=>k.startsWith('c-')).sort().reverse(), due=checkDay();
    return (due?note('review','Your weekly check-in is ready','2 minutes. It sets your calories.','sheet|checkin'):'')+
    (before?'':`<div class="chips left">${[[7,'Week'],[28,'Month'],[182,'All']].map(([n,q])=>`<button aria-pressed="${n===UI.span}" data-a="span|${n}">${q}</button>`).join('')}</div>`)+
    `<button class="hugo" data-a="sheet|metric|w"><span class="big">${big}</span></button><p class="say">${say}</p><div class="chart" data-chart="w" style="height:190px"></div>
    ${any?`<h2>Habits</h2><div class="macro four4">${M('Workouts',h.plan?h.ses+'/'+h.plan:'0',h.plan&&h.ses/h.plan,'train')}${M('Meals',h.meals?Math.round(100*h.ate/h.meals)+'%':'0%',h.meals&&h.ate/h.meals,'food')}${M('Steps',h.st?fmt(h.st):'0',h.st&&h.st/goalSteps(t),'move')}${M('Sleep',h.sl?h.sl.toFixed(1)+' h':'0 h',h.sl&&h.sl/7.5,'rest')}</div>`:''}
    <h2>Body</h2>${clear(body+(ch==null?'':row('Strength',{r:tag(plusMinus(ch,0)+'%',ch>=1?'good':ch<-3?'bad':'grey'),a:'sheet|strength'}))||row('Add your first measurements',{a:'me|size'}))}
    ${health?`<h2>Health</h2>${clear(health)}`:''}
    <h2>Weekly reports</h2>${weeks.length?clear((UI.past?weeks:weeks.slice(0,4)).map(k=>row('Week '+weekOf(S,k.slice(2)),{s:esc(DB[k].t),r:DB[k].w?DB[k].w.toFixed(1)+' kg':'',a:'sheet|week|'+k.slice(2)})).join(''))+(weeks.length>4?`<button class="fold" data-a="fold" aria-expanded="${UI.past}">${UI.past?'Show less':'Show all '+weeks.length}${ico('down')}</button>`:''):lead(`Your first one comes on ${longDate(nextCheck())}, after your weekly check-in.`)}`;
  },
  plan(){
    const t=today(), p=phaseOf(S,t), n=p.before?0:Math.min(26,p.w), map=roadmap(S.route), due=checkDay(), done=CHECKS.filter(checked).length;
    return `<button class="card tapcard" data-a="sheet|plan"><span class="weeks" aria-hidden="true">${[...Array(26)].map((_,i)=>{ const x=map.find(q=>i+1>=q.from&&i+1<=q.to); return `<i class="${i+1<n?'was':i+1===n?'at':''}" style="--c:var(--${kindC(x)})"></i>`; }).join('')}</span><span><span class="row-b"><b>${p.before?map[0].n:p.n}</b><small>${p.before?`Starts on ${longDate(S.start)}.`:p.d}</small></span>${go}</span></button>
    <section class="card clear">${row('Weekly check-in',{r:due?'Ready':DB['c-'+t]?'Done':shortDate(nextCheck()),a:'sheet|checkin'})}${row('After '+dfmt(addDays(S.start,181),{month:'long'}),{r:'2 years',a:'sheet|after'})}</section>
    <h2>Health</h2><section class="card clear">${row('Supplements',{a:'sheet|supps'})}${row('Health checks',{r:done?done+' of '+CHECKS.length:'',a:'sheet|checks'})}${row('Guide',{a:'sheet|guide'})}</section>
    <p class="foot">Forma is coaching, not medical care. If a result or a symptom worries you, see a doctor.</p>`;
  }
};
/* What a report compares: the newest number with the one you had when the period began */
const reportFrom = () => { const a=addDays(today(),1-UI.span); return UI.span>=182||a<S.start?S.start:a; };
const change = (s,from) => { const q=s[s.length-1], was=s.filter(p=>p.d<from).pop()||s[0]; return q?{v:q.v,by:was.d<q.d?q.v-was.v:null}:null; };
const plusMinus = (n,k) => { const v=+Math.abs(n).toFixed(k); return (v?n>0?'+':'\u2212':'')+v; };
function habits(from,to){ // today only counts once it is done
  const t=today(), h={ses:0,plan:0,ate:0,meals:0}, st=[], sl=[], avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
  for(let d=from;d<=to&&d<=t;d=addDays(d,1)){ const x=day(d), sid=sessionOf(d,x), ok=!!(x.ses&&x.ses.done), n=slotsFor(d), e=n.filter(s=>x.m&&x.m[s]).length;
    if(sid&&(d<t||ok)){ h.plan++; if(ok) h.ses++; } h.ate+=e; h.meals+=d<t?n.length:e; if(x.st) st.push(x.st); if(x.sl) sl.push(x.sl); }
  return {...h,st:avg(st),sl:avg(sl)};
}
const byTap = q => /^(tick|ate)/.test(q.chk); // things one tap can settle. A weigh-in needs a number, a workout has its log
const checked = c => { const at=(S.checks||{})[c.id]; return at&&(!c.rep||diffDays(at,today())<c.rep); };
const nextCheck = () => { const t=today(); return t<S.start?addDays(S.start,6):addDays(t,dow(t)===6?(DB['c-'+t]?7:0):6-dow(t)); };

/* ---------- food */
const eatHead = (sub,right='') => { const T=[['menu','Menu'],['shop','Shop'],['cook','Cook']]; return `<h1 class="three">${T.map(([k,n])=>`<button aria-pressed="${k===UI.eat}" data-a="eat|${k}">${n}</button>`).join('')}</h1><div class="under"><p>${sub}</p>${right}</div>`; };
const dates = (a,b) => dfmt(a,a.slice(0,7)===b.slice(0,7)?{day:'numeric'}:{day:'numeric',month:'short'})+' – '+dfmt(b,{day:'numeric',month:a.slice(0,7)===b.slice(0,7)?'long':'short'});
const ORDER = ['breakfast','lunch','pre','snack','dinner'];
function dayMenu(d){
  const x=day(d), f=dayFood(S,d,x), t=today(), tk=x.tk||{}, J=(ic,k,n,a)=>`<button class="pill go2" data-a="${a}">${ico(tk[k]?'check':ic)}${n}</button>`;
  const jobs=d<t?[]:jobsOn(d).flatMap(({k,shop,cook})=>[shop&&J('cart','shop','Shop','goshop|'+k),cook&&portions(k)&&J('pot','cook','Cook '+portions(k),'sheet|cook|'+k)].filter(Boolean));
  return `<section class="gd" data-k="${d}"><div class="gd-h"><button data-a="sheet|food|${d}"><b>${d===t?'Today':dayName(d)}</b><small>${d===t?dayName(d):shortDate(d)}</small></button>${jobs.join('')}</div>
  <div class="four">${ORDER.filter(s=>f.meals[s]).map(s=>{ const id=f.meals[s].id; return `<button class="dish ${x.m&&x.m[s]?'done':''}" data-a="sheet|meal|${s}|${d}" aria-label="${SLOTS[s]}: ${MEALS[id].n}">${pic(id)}<span>${SHORT[id]}</span></button>`; }).join('')}</div></section>`;
}
function weekMenu(mon){
  const t=today(), days=[...Array(7)].map((_,i)=>addDays(mon,i)), past=days.includes(t)?days.filter(q=>q<t):[], [a,b]=[addDays(mon,-1),addDays(mon,2)].map(k=>dayName(cookDate(S,k)));
  return `<div class="cols" aria-hidden="true"><span>Breakfast</span><span>Lunch</span><span>Pre-gym</span><span>Dinner</span></div>${days.filter(q=>!past.includes(q)).map(dayMenu).join('')}
  ${past.length?`<div class="foldrow"><button class="fold" data-a="fold" aria-expanded="${UI.past}">Earlier this week${ico('down')}</button></div>${UI.past?past.map(dayMenu).join(''):''}`:''}
  <p class="foot">You cook twice, on ${a} and ${b}. Tap any meal for its recipe or to swap it. Portions and shopping list adjust.</p>
  <section class="card clear">${row('Eating out and travel',{a:'sheet|read|out'})}</section>`;
}
const cooks = () => { const from=today()<S.start?addDays(S.start,-1):addDays(today(),-1); return cookDays(S,from,4).filter(k=>cookDate(S,k)>=today()||k>=today()).slice(0,2); };
function cookView(){
  const ks=cooks(), ok=k=>(day(cookDate(S,k)).tk||{}).cook, first=ks.find(k=>!ok(k));
  return eatHead('Twice a week, about 70 minutes')+ks.map((k,i)=>{ const g=cookPlan(S,k,day), d=cookDate(S,k);
    return `<h2 ${i?'':'style="margin-top:4px"'}>${d===today()?'Today':dayName(d)}<small${ok(k)?' class="did"':''}>${ok(k)?ico('check')+'Cooked':shortDate(d)+', '+many(portions(k),'portion')}</small></h2>${Object.entries(g.meals).map(([id,a])=>item({k:'cook-'+k+id,p:id,n:SHORT[id],s:when3(a),open:'sheet|cook|'+k},{big:1,view:1,r:`<span class="row-r"><b>${a.length}×</b></span>`})).join('')}<button class="btn ${k===first?'':'soft'}" style="margin-top:12px" data-a="sheet|cook|${k}">Open the steps</button>`; }).join('')+
  `<section class="card clear" style="margin-top:26px">${row('Batch cooking rules',{a:'sheet|read|batch'})}</section>`;
}
const when3 = a => { const by={}; a.forEach(z=>{ (by[z.s]=by[z.s]||[]).push(dfmt(z.d,{weekday:'short'})); }); return Object.entries(by).map(([s,l])=>SLOTS[s]+' '+l.join(', ')).join('. '); };
const FRESH=['meat','fish','dairy','veg','fruit'];
function shopView(){
  const ks=cooks(), k=UI.shop&&cookDate(S,UI.shop)>=today()?UI.shop:ks.find(q=>shopDay(S,q)>=today())||ks[0], sum=shopList(S,k,day), got=(DB['shop-'+k]||{}).got||{};
  const inA=a=>Object.keys(sum).filter(i=>FOODS[i].a===a), fresh=FRESH.flatMap(inA), home=Object.keys(AISLES).filter(a=>!FRESH.includes(a)).flatMap(inA), left=fresh.filter(i=>!got[i]).length, sd=shopDay(S,k), all=[...new Set([...ks,k])];
  const items=a=>a.map(i=>item({k:'got-'+i,n:FOODS[i].pl,s:FOODS[i].en,done:got[i],open:'got|'+k+'|'+i,chk:'got|'+k+'|'+i},{sm:1,r:`<span class="row-r num">${qty(i,sum[i])}</span>`})).join(''), have=home.filter(i=>got[i]).length;
  return eatHead(`<b>${left?many(left,'item')+' to buy':'You have everything'}</b>${sd===today()?'Today':longDate(sd)}, food until ${dayName(addDays(k,3))}`,`<button class="round" data-a="copylist|${k}" aria-label="Copy the list in Polish">${ico('copy')}</button>`)+
  `<span class="meter"><i style="width:${fresh.length?100*(1-left/fresh.length):100}%"></i></span>`+
  (all.length>1?`<div class="chips left">${all.map(q=>`<button aria-pressed="${q===k}" data-a="shopn|${q}">For ${ks.includes(q)?dayName(cookDate(S,q)):shortDate(cookDate(S,q))}</button>`).join('')}</div>`:'')+
  FRESH.filter(a=>inA(a).length).map(a=>`<h2 class="aisle">${AISLES[a]}</h2>${items(inA(a))}`).join('')+
  `<div class="foldrow"><button class="fold" data-a="fold" aria-expanded="${UI.past}">Check at home<small>${have?have+' of '+home.length:many(home.length,'item')}</small>${ico('down')}</button></div>${UI.past?`<p class="lead">You may still have these. Tick them, and buy the rest.</p>${items(home)}`:''}<p class="foot">Amounts are raw or dry weights, so buy the next pack size up. For lactose-free dairy, look for "bez laktozy".</p>`;
}

/* ---------- strength history */
const lifted = log => Object.entries(log).reduce((t,[e,a])=>t+a.reduce((u,s)=>u+(s[0]||0)*(s[1]||0)*(EX[e]&&EX[e].ea?2:1),0),0);
function hist(ex,all){ // newest first, light weeks left out
  return daysWith(x=>x.ses&&x.ses.log&&x.ses.log[ex]&&x.ses.log[ex].length&&(all||!x.ses.light)).reverse().map(d=>({d,sets:day(d).ses.log[ex]}));
}
const best = (h,ex) => Math.max(...h.sets.map(s=>e1rm((s[0]||0)+(EX[ex].bw?S.weight:0),s[1]||0))); // body weight counts on pull-ups and dips
function liftStats(from){
  const ids=new Set(); for(const d of daysWith(x=>x.ses&&x.ses.log)) for(const e in day(d).ses.log) ids.add(e);
  return [...ids].filter(e=>EX[e]&&!EX[e].iso&&EX[e].kg!==0).map(ex=>{ let h=hist(ex).reverse(); if(from) h=h.slice(Math.max(0,h.filter(q=>q.d<from).length-1)); const pts=h.map(q=>best(q,ex)); return {ex,pts,best:Math.max(...pts),ch:pts.length?(pts[pts.length-1]/pts[0]-1)*100:0,n:h.length}; }).filter(l=>l.n>1&&l.best>0).sort((a,b)=>b.n-a.n).slice(0,8);
}
function spark(p){ const lo=Math.min(...p),hi=Math.max(...p),r=hi-lo||1; const q=p.map((v,i)=>[4+i/(p.length-1||1)*62,25-(v-lo)/r*20]); const e=q[q.length-1]; return `<svg class="spark" viewBox="0 0 74 30" aria-hidden="true"><polyline points="${q.map(a=>a.map(n=>n.toFixed(1)).join()).join(' ')}" fill="none" stroke="var(--ink3)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${e[0]}" cy="${e[1]}" r="4" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/></svg>`; }

/* ---------- numbers over time */
const series = k => daysWith(x=>x[k]!=null).map(d=>({d,v:day(d)[k]}));
const lastOf = k => { const s=series(k); return s[s.length-1]; };
const mean = (k,n=7) => { const a=avg7(d=>day(d)[k],today()); return a?a.v:null; };
const bpClass = (s,d) => s>=135||d>=85?['High','bad']:s>=120||d>=70?['Elevated','warn']:['Good','good'];
const bpNow = () => { const b=daysWith(x=>x.bp).slice(-7).map(d=>day(d).bp); return b.length?{v:[0,1].map(i=>Math.round(b.reduce((t,q)=>t+q[i],0)/b.length)),n:b.length}:null; };
const fatSeries = () => { const own=series('bf'), nk=series('nk'), wa=series('wa'); return own.length||!nk.length?own:wa.map((p,i)=>({d:p.d,v:navyBf(p.v,(i<wa.length-1&&nk.filter(q=>q.d<=p.d).pop()||nk[nk.length-1]).v,S.height)})).filter(p=>p.v); }; // your own numbers win, otherwise from waist and neck
const fatNow = () => { const s=fatSeries(); return s.length?s[s.length-1].v:null; };
const labRange = b => b.lo!=null&&b.hi!=null?b.lo+' to '+b.hi:b.lo!=null?'over '+b.lo:'up to '+b.hi;
const labState = (b,v) => b.id==='lpa'?(v<=75?['Low','good']:v<=125?['Grey zone','warn']:['High','bad']):b.lo!=null&&v<b.lo?['Low','warn']:b.hi!=null&&v>b.hi?['High','warn']:['In range','good'];
const NUMS = { // p picture, every how many days it is due, when for the row, s how to measure
  w:{n:'Weight',u:'kg',st:.1,min:40,max:140,p:'weigh',every:1,when:'Every morning',def:()=>(lastOf('w')||{v:S.weight}).v,s:'In the morning, after the toilet, before food or drink.'},
  wa:{n:'Waist',u:'cm',st:.5,min:50,max:140,p:'waist',every:7,when:'Every Sunday',def:()=>(lastOf('wa')||{v:80}).v,s:'At the navel, standing, after a normal breath out.'},
  bf:{n:'Body fat',u:'%',st:.5,min:3,max:45,p:'fat',every:28,when:'Once a month',def:()=>S.bf,s:'From a smart scale or a scan. No device? Add your waist and neck instead.'},
  ch:{n:'Chest',u:'cm',st:.5,min:60,max:170,p:'chest',every:28,when:'Once a month',def:()=>(lastOf('ch')||{v:100}).v,s:'Around the nipples, arms down, after a normal breath out.'},
  ar:{n:'Upper arm',u:'cm',st:.5,min:18,max:70,p:'arm',every:28,when:'Once a month',def:()=>(lastOf('ar')||{v:36}).v,s:'Right arm, bent and tense, at its thickest point.'},
  th:{n:'Thigh',u:'cm',st:.5,min:30,max:100,p:'thigh',every:28,when:'Once a month',def:()=>(lastOf('th')||{v:56}).v,s:'Right leg, standing, halfway between hip and knee.'},
  nk:{n:'Neck',u:'cm',st:.5,min:25,max:60,p:'neck',every:28,when:'Once a month',def:()=>(lastOf('nk')||{v:38}).v,s:'Just under the Adam\'s apple. Used with your waist to estimate body fat.'},
  bp:{n:'Blood pressure',p:'press',every:7,when:'Every Sunday'},
  rh:{n:'Resting pulse',u:'bpm',st:1,min:30,max:120,p:'pulse',every:7,when:'Once a week',def:()=>(lastOf('rh')||{v:58}).v,s:'Lying down after waking, or the value from your watch.'},
  sl:{n:'Sleep',u:'hours',st:.25,min:2,max:12,p:'sleep',every:7,when:'In the morning',fresh:1,def:()=>(lastOf('sl')||{v:7.5}).v,s:'Time asleep last night, from your watch or your best guess.'},
  st:{n:'Steps',u:'steps',st:500,min:100,max:60000,p:'walk',every:7,when:'In the evening',fresh:1,def:()=>null,s:'Copy the number from the Health app. On Sunday, your weekly average is enough.'}
};
const show = (k,v) => k==='bp'?v.join('/'):k==='st'?fmt(v)+' steps':k==='bf'?trim(v)+'%':trim(v)+' '+NUMS[k].u;
const logDay = () => UI.tab==='today'&&UI.date<=today()?UI.date:today(); // a number goes to the day on screen

/* ---------- panels */
const stepper = (k,u,st,to='form',def) => { const o=UI[to]||{}, id=to[0]+'-'+k, v=o[k]??def; return `<div class="stepper"><button data-step="${to}|${k}|${-st}" aria-label="Less">${ico('minus')}</button><label><input id="${id}" data-in="${to}|${k}" inputmode="decimal" autocomplete="off" value="${v==null?'':esc(typeof v==='number'?trim(v):v)}" placeholder="0" aria-label="${u}"><span>${u}</span></label><button data-step="${to}|${k}|${st}" aria-label="More">${ico('plus')}</button></div>`; };
const where = (p,s) => `<div class="where">${pic(p)}<p>${s}</p></div>`;
const dayOf = at => { const d=UI.form.d||at||logDay(); return d>today()?today():d; };
const dayPick = (d,k) => `<div class="when"><label class="pill">${d===today()?'Today':d===addDays(today(),-1)?'Yesterday':dfmt(d,{weekday:'short',day:'numeric',month:'short'})}${ico('down')}<input type="date" data-in="form|d" data-live max="${today()}" value="${d}" aria-label="Day"></label>${day(d)[k]!=null?`<button class="pill" data-a="delnum|${k}">Remove</button>`:''}</div>`;
const lead = t => `<p class="lead">${t}</p>`;
const clear = h => `<section class="card clear">${h}</section>`, card = h => `<section class="card">${h}</section>`;
const ings = items => `<div>${items.map(i=>`<div class="ing"><span><i>${FOODS[i.id].en}</i> <small>${FOODS[i.id].pl}</small></span><b>${qty(i.id,i.g)}</b></div>`).join('')}</div>`;
const entries = (a,f) => a.length?`<h2>Entries</h2><section class="card flush">${a.slice(0,UI.form.all?999:7).map(f).join('')}${a.length>7&&!UI.form.all?`<button class="field more" data-a="allrows"><span>Show all ${a.length}</span></button>`:''}</section>`:'';
const READ = { // everything there is to read, away from the daily pages
  progress:['How to add weight',()=>card(list(['Start each lift with 2 or 3 lighter sets: 50%, 70%, then 85% of your working load.','Add reps first. When every set reaches the top of the range, add the smallest weight jump.','Lower the weight for 2 seconds and pause where the muscle is stretched.','In the last two weeks of a block, finish the last set of small lifts with 4 to 6 half reps in the stretched position.','If a lift drops for 2 sessions in a row, check sleep and food before changing the program.']))],
  life:['When life happens',()=>clear(RULES.map(([a,b])=>text(a,b)).join(''))],
  out:['Eating out and travel',()=>EATOUT.map(g=>`<h2>${g.t}</h2>${card(list(g.l))}`).join('')+`<p class="foot">This menu allows traces of gluten. If you are ever diagnosed with coeliac disease, that changes. Ask Claude for a strict version.</p>`],
  sleep:['Evening routine',()=>`<div class="hero">${pic('sleep')}</div>`+lead('Hard training within 4 hours of bed goes with later and shorter sleep. This routine helps you wind down. If you ever can, move leg day to before 18:00.')+card(steps(EVENING))],
  batch:['Batch cooking rules',()=>card(list(['Weigh the whole cooked pot, then divide by the number of portions. That is more exact than weighing each ingredient again.','Cool rice within an hour, then into the fridge. Eat it within 2 days or freeze it.','Freeze the portion for day 3. Move it to the fridge the night before.','Reheat until steaming, once only.','No time? Use the fridge omelette. It takes 15 minutes.']))],
  missed:['What you might have missed',()=>GAPS.map(g=>`<div class="qa"><b>${g.t}</b><p>${g.d}</p></div>`).join('')],
  drink:['Drinks and salt',()=>card(list(['About 2.5 litres of water a day, plus half a litre at the gym.','Up to 100 ml of lactose-free milk in coffee is free.',`One or two coffees, the last by ${toHM(clock(S,today()).coffee)}. In a review of 24 studies, a single coffee less than about 9 hours before bed already cut sleep.`,'Use iodised salt.']))],
  signs:['Warning signs',()=>FLAGS.map(f=>`<h2><span>${tag(f.t,f.c==='red'?'bad':f.c==='orange'?'warn':'info')}</span></h2>${card(list(f.l))}`).join('')],
  slow:['Why it takes time',()=>SLOW.map(([a,b])=>`<div class="qa"><b>${a}</b><p>${b}</p></div>`).join('')],
  sources:['The studies behind it',()=>clear(SOURCES.map(([a,b,u])=>`<a class="row" href="${u}" target="_blank" rel="noopener"><span class="row-b"><b>${a}</b><small>${b}</small></span><span class="row-r">${go}</span></a>`).join(''))]
};
const SHEETS = {
  num([k,at]){ const f=UI.form, c=NUMS[k], d=dayOf(at), old=day(d)[k]; if(f[k]===undefined||f[k]===f.auto) f[k]=f.auto=old??(c.fresh?'':(lastOf(k)||{v:k==='w'?S.weight:''}).v);
    return [c.n,where(c.p,c.s)+stepper(k,c.u,c.st)+dayPick(d,k)+`<div class="stick"><button class="btn" data-a="savenum|${k}">Save</button></div>`]; },
  bp([at]){ if(UI.form.high) return [UI.form.high+' is very high',card(list(['Chest pain, trouble breathing, numbness, weakness, blurred sight or trouble speaking? Call 112 now.','None of these? Sit still for 5 minutes and measure again.','Still 180/110 or more? See a doctor today.']))+`<button class="btn" data-a="remeasure">Measure again</button>`];
    const f=UI.form, d=dayOf(at), b=day(d).bp||['','']; if(!f.auto||f.sys===f.auto[0]&&f.dia===f.auto[1]) [f.sys,f.dia]=f.auto=b;
    const F=(k,n,p)=>`<label><input id="f-${k}" data-in="form|${k}" inputmode="numeric" autocomplete="off" maxlength="3" placeholder="${p}" value="${esc(f[k])}" aria-label="${n} number"><span>${n}</span></label>`;
    return ['Blood pressure',where('press','Sit for 5 minutes, feet flat, arm at heart height. Take two readings and enter the average.')+`<div class="pair">${F('sys','upper',120)}<i>/</i>${F('dia','lower',70)}</div>`+dayPick(d,'bp')+`<div class="stick"><button class="btn" data-a="savebp">Save</button></div>`]; },
  week([d]){ const c=DB['c-'+d]||{}, W=x=>avg7(q=>day(q).w,x), a=W(d), b=W(addDays(d,-7)), h=habits(addDays(d,-6),d), wa=day(d).wa, q=c.q||[], A=['Bad','OK','Good'];
    return ['Week '+weekOf(S,d),lead(dates(addDays(d,-6),d))+`<h3 class="verdict left">${esc(c.t||'')}</h3><section class="card flush" style="margin-top:18px">${fact('Weight, 7-day average',a?a.v.toFixed(1)+' kg':'Not enough data')}${a&&b?fact('Change',plusMinus(a.v-b.v,1)+' kg'):''}${wa?fact('Waist',trim(wa)+' cm'):''}${fact('Workouts',h.ses+' of '+h.plan)}${fact('Meals ticked',Math.round(100*h.ate/(h.meals||1))+'%')}${fact('Steps a day',h.st?fmt(h.st):'Not logged')}${fact('Sleep a night',h.sl?h.sl.toFixed(1)+' hours':'Not logged')}</section>${q.length?`<h2>How you felt</h2><section class="card flush">${['Sleep','Energy in the gym','Mood and libido','Hunger under control'].map((n,i)=>fact(n,A[q[i]]||'')).join('')}</section>`:''}`]; },
  metric([k]){
    const add=(a,t='Add')=>`<div class="stick"><button class="btn" data-a="${a}">${t}</button></div>`, list1=(a,f)=>entries(a.slice().reverse(),e=>`<button class="field" data-a="sheet|${k==='bp'?'bp':'num|'+k}|${e.d}"><span>${dfmt(e.d,{weekday:'short',day:'numeric',month:'short'})}</span><b class="num">${f(e.v)}</b></button>`);
    if(k==='bp'){ const q=bpNow(), a=daysWith(x=>x.bp).map(d=>({d,v:day(d).bp})); return ['Blood pressure',(q?`<div class="big">${q.v.join('/')}</div><p class="say">${tag(...bpClass(...q.v))} &nbsp;Average of ${many(q.n,'reading')}.</p>`:'')+card(list(['Good: under 120/70','Elevated: 120/70 to 134/84. Walk more, salt less, sleep more','High: 135/85 or more on average over a week. See a doctor','180/110 or more twice in a row: get help the same day']))+list1(a,v=>v.join('/'))+add('sheet|bp')]; }
    const c=NUMS[k], own=series(k), a=k==='bf'?fatSeries():own, l=a[a.length-1], avg=k==='st'?stepAvg():/^(w|sl|rh)$/.test(k)?mean(k):null, by=a.length>1&&!avg?a[a.length-1].v-a[0].v:null;
    const M=phaseOf(S,today()).k==='cut'?'It can shrink a little while you lose fat. If your strength holds, your muscle is still there.':'Slow growth here with a steady waist is new muscle.';
    const G={st:`Your goal is ${fmt(goalSteps(today()))} a day. In a review of 57 studies, 7,000 steps a day went with a 47% lower risk of early death than 2,000.`,wa:`Aim for under ${Math.round(S.height*.47)} cm.`,sl:'Aim for 7.5 hours or more.',rh:'If it sits 7 or more above normal for a week, stop the diet and see a doctor.',nk:'Used with your waist to estimate body fat.',w:'One morning can be a kilo off, so only this average counts.',
      bf:own.length?'Different methods can be 4 points apart. Always use the same one.':l?'From your waist and neck. It can be 4 points off, so follow the trend.':'Your own estimate. Add waist and neck for a better one.',ch:M,ar:M,th:M}[k];
    const val=k==='bf'?'~'+(l?l.v:S.bf).toFixed(0)+' <small>%</small>':l&&(k==='st'?fmt(avg||l.v)+' <small>a day</small>':(avg?avg.toFixed(1):trim(l.v))+` <small>${c.u}</small>`), say=(avg?'7-day average. ':by!=null?(plusMinus(by,1)==='0'?'No change':plusMinus(by,1)+' '+(k==='bf'?'points':c.u))+' since '+shortDate(a[0].d)+'. ':l?'Measured '+ago(l.d).toLowerCase().replace(/^(\d+ [a-z]{3})$/,'on $1')+'. ':'')+G;
    const chart=k==='st'?'<div class="chart" data-chart="st" style="height:150px"></div>':a.length>1?`<div class="chart" data-chart="${k==='w'?'w':'n|'+k}" style="height:170px"></div>`:'';
    return [c.n,(val?`<div class="big">${val}</div><p class="say">${say}</p>`:where(c.p,c.s))+chart+(k==='bf'&&!own.length?clear(['wa','nk'].map(q=>row(NUMS[q].n,{r:lastOf(q)?trim(lastOf(q).v)+' cm':'Add',a:lastOf(q)?'sheet|metric|'+q:'sheet|num|'+q})).join('')):'')+list1(own,v=>k==='st'?fmt(v):trim(v)+' '+c.u)+(k==='bf'?`<p class="foot">Photos every two weeks tell you more than any formula. Keep them in the Hidden album on your phone.</p>`:'')+add('sheet|num|'+k)]; },
  mode(){ const m=day(UI.date).mode||'normal'; return ['What kind of day is it?',clear([['normal','Full session, home-cooked meals','chickenRice'],['busy','25-minute session, shop lunch, quick dinner','grabLunch'],['travel','Hotel gym, restaurant plates','travelMain']].map(([k,s,p])=>row(MODE[k],{s,p,a:'mode|'+k,r:k===m?ico('check','ok'):'',plain:1})).join(''))]; },
  adjust(){ const d=clampDate(), x=day(d), m=modeOf(x), D4={full:'The whole session',express:'The main lifts, short rests',hotel:'Dumbbells and a bench',room:'A band and your body weight'};
    return ['Adjust this workout',clear(Object.entries(MODES).map(([k,n])=>row(k==='full'?'Full session':k==='express'?'Short on time':n,{s:`${D4[k]}, ${minutesFor(blocksFor(S,d,{...x,ses:{...x.ses,mode:k}}),k)} minutes`,a:'smode|'+k,r:k===m?ico('check','ok'):'',plain:1})).join(''))+
      `<section class="card flush"><div class="field"><span>Slept badly or very sore<small>One set less per exercise today</small></span><button class="sw" role="switch" aria-checked="${!!(x.ses&&x.ses.tired)}" aria-label="Slept badly or very sore" data-a="tired"></button></div>${row('Do another session',{s:'To catch up after a missed day',a:'sheet|swapses'})}</section>`]; },
  swapses(){ const d=clampDate(), cur=sessionOf(d,day(d)); return ['Change the session',lead('One session per day.')+clear(Object.entries(SESSIONS).map(([k,s])=>row(s.n,{s:s.f,p:s.g,a:'setses|'+k,r:k===cur?ico('check','ok'):'',plain:1})).join('')+row('Rest day',{s:'Walk and recover',p:'rest',a:'setses|',r:cur?'':ico('check','ok'),plain:1}))]; },
  food([d]){ const p=progress(d), f=p.f, c=clock(S,d), x=p.x, k=phaseOf(S,d).k, view=d>today(), M=(n,q,cl)=>`<div style="--c:var(--${cl})">${n}<b>${view?'':Math.round(p.eaten[q])+' <small>/ </small>'}${view?'':'<small>'}${Math.round(f.tot[q])} g${view?'':'</small>'}</b><span class="meter"><i style="width:${view?100:Math.min(100,p.eaten[q]/f.tot[q]*100)}%"></i></span></div>`;
    return [d===today()?'Food today':'Food on '+dayName(d),`<div class="big">${fmt(view?f.target.k:p.eaten.k)} <small>${view?'kcal':'of '+fmt(f.target.k)+' kcal'}</small></div><div class="macro">${M('Protein','p','train')}${M('Carbs','c','supp')}${M('Fat','f','rest')}${M('Fibre','b','food')}</div><div style="margin-top:20px">${f.slots.slice().sort((a,b)=>c[a]-c[b]).map(s=>{ const m=f.meals[s]; return item({k:s,p:m.id,n:SHORT[m.id],s:`${SLOTS[s]}, ${toHM(c[s])}<br>${fmt(m.tot.k)} kcal, ${Math.round(m.tot.p)} g protein`,done:x.m&&x.m[s],open:`sheet|meal|${s}|${d}`,chk:`ate|${s}|${d}`},{big:1,view}); }).join('')}</div>
    <p class="foot">${k==='cut'?'About 365 kcal under maintenance.':k==='build'?'About 185 kcal over maintenance.':'At maintenance.'}</p>${clear(row('Drinks and salt',{a:'sheet|read|drink'}))}`,1]; },
  meal([s,at]){ const d=at||clampDate(), f=dayFood(S,d,day(d)), m=f.meals[s], M=MEALS[m.id], x=day(d), on=x.m&&x.m[s], P=withMeal(f,s), how=effort(d,s,m.id);
    return [M.n,`<div class="hero">${pic(m.id)}<p><b>${fmt(m.tot.k)} kcal</b>${[['p','protein'],['c','carbs'],['f','fat']].map(([k,n])=>`&nbsp;· ${Math.round(m.tot[k])}&nbsp;g&nbsp;${n}`).join('')}</p>${on?did('Eaten'):how?`<p>${how}</p>`:''}</div>${P?item({k:'with',p:s==='lunch'?'fibre':'pills',n:P[0],s:P[1],done:(x.tk||{})[WITH[s]],open:'sheet|supps',chk:`with|${WITH[s]}|${d}`},{view:d>today()}):''}${m.items.length?`<h2>Ingredients<small>1 portion</small></h2>${ings(m.items)}`:''}
    <h2>${M.est?'How to choose':'Method'}${M.t?`<small>${M.t} min</small>`:''}</h2>${steps(M.steps)}${M.tip?`<p class="foot">${M.tip}</p>`:''}<div class="btns stick"><button class="btn ${d>today()?'':'soft'}" data-a="sheet|swap|${s}|${d}">Swap</button>${d>today()?'':`<button class="btn ${on?'soft':''}" data-a="ate|${s}|${d}">${on?'Undo':'Eaten'}</button>`}</div>`,1]; },
  swap([s,at]){ const d=at||clampDate(), f=dayFood(S,d,day(d)), cur=f.menu[s];
    return ['Swap '+SLOTS[s].toLowerCase(),lead('Portions adjust so the day still adds up.')+clear(swapsFor(s).map(id=>{ const t=mealAt(id,f.scale).tot; return row(SHORT[id],{s:`${fmt(t.k)} kcal, ${Math.round(t.p)} g protein${MEALS[id].late&&s==='dinner'?'. Easy to digest':''}`,p:id,a:`setmeal|${s}|${id}|${d}`,r:id===cur?ico('check','ok'):'',plain:1}); }).join('')),1]; },
  cook([k]){ const g=cookPlan(S,k,day), d=cookDate(S,k), tk=day(d).tk||{};
    return [dayName(d)+'\'s cook',(tk.cook?did('Cooked, '+many(portions(k),'portion')):lead(`${shortDate(d)}, ${many(portions(k),'portion')}. Start with what takes longest, and cook rice or potatoes while it simmers.`))+Object.entries(g.meals).sort((a,b)=>MEALS[b[0]].t-MEALS[a[0]].t).map(([id,a],i)=>{ const sum={}; for(const z of a) for(const q of z.m.items) sum[q.id]=(sum[q.id]||0)+q.g;
      return `<div class="dishhead ${i?'more':''}">${pic(id)}<span><b>${MEALS[id].n}</b><small>${many(a.length,'portion')}, ${MEALS[id].t} min</small></span></div>${ings(Object.entries(sum).map(([q,n])=>({id:q,g:n})))}<div style="height:18px"></div>${steps(MEALS[id].steps)}`; }).join('')+(d>today()?'':`<div class="stick"><button class="btn ${tk.cook?'soft':''}" data-a="tickclose|cook|${d}">${tk.cook?'Undo':'All cooked'}</button></div>`),1]; },
  cardio(){ const d=clampDate(), k=cardioOf(d), on=(day(d).tk||{}).cardio; return [CARDIO[k].n,`<div class="hero">${pic('cardio')}<p><b>${CARDIO[k].min} minutes</b></p>${on?did('Done'):''}</div>`+card(CARDIO[k].d)+card(list(['Any machine works. Uphill walking is easiest on tired legs.','Easy and hard Sundays alternate. Light weeks are always easy.','Feeling run down? Do the easy one.']))+(d>today()?'':`<button class="btn ${on?'soft':''}" data-a="tickclose|cardio">${on?'Undo':'Done'}</button>`)]; },
  ex([id,base]){ const x=EX[id], h=hist(id,1), here=new Set(blocksFor(S,clampDate(),day(clampDate())).flat().map(q=>q.ex)), alt=[...new Set([base,...(EX[base||id].alt||[])])].filter(a=>a&&a!==id&&!here.has(a)), n=nextLoad(id,hist(id),3,phaseOf(S,clampDate()).light);
    return [x.n,`<p class="lead">${x.m}. ${range(x)} reps.</p>${n.kg!=null&&x.kg!==0?`<div class="big">${trim(n.kg)} <small>kg${x.ea?' each hand':''} × ${n.reps} next time</small></div><div style="height:16px"></div>`:''}${card(x.cue+(x.st?`<p style="color:var(--ink2);font-size:15px">Loads the muscle in its stretched position, so do not cut the range short.</p>`:''))}
    ${h.length?`<h2>History</h2>${h.length>1&&x.kg!==0?`<small>Estimated best single, kg${x.bw?', body weight included':''}</small><div class="chart" data-chart="ex|${id}" style="height:160px"></div>`:''}<section class="card flush" style="margin-top:12px">${h.slice(0,8).map(q=>fact(shortDate(q.d),q.sets.map(s=>(x.kg===0?'':trim(s[0])+' × ')+s[1]).join(',  '))).join('')}</section>`:''}
    ${alt.length?`<h2>Machine taken?</h2>${clear(alt.map(a=>`<button class="row" data-a="exswap|${base||id}|${a}"><span class="row-b"><b>${EX[a].n}</b><small>${EX[a].m}</small></span><span class="row-r">${ico('swap')}</span></button>`).join(''))}`:''}`]; },
  exlist(){ const {b,s,log}=curStep(); return ['Exercises',b.map((bk,i)=>`<div class="ss ${bk.length>1?'two':''}">${bk.map(z=>{ const c=(log[z.ex]||[]).length; return row(EX[z.ex].n,{s:c>=z.sets?'Done':`${c} of ${many(z.sets,'set')}`,a:'jump|'+i,r:c>=z.sets?ico('check','ok'):s&&z.ex===s.ex?'Now':'',plain:1}); }).join('')}</div>`).join('')]; },
  strength(){ const d=clampDate(), p=phaseOf(S,d), lifts=liftStats(), V=volume(S,addDays(d,-dow(d)),day);
    return ['Strength and sets',(lifts.length?`<h2>Your best single, estimated</h2>${clear(lifts.map(l=>row(EX[l.ex].n,{s:trim(Math.round(l.best*2)/2)+' kg'+(EX[l.ex].bw?' with you':''),r:spark(l.pts)+tag((l.ch>0?'+':'')+l.ch.toFixed(0)+'%',l.ch<-3?'bad':l.ch>1?'good':'grey'),a:'sheet|ex|'+l.ex})).join(''))}`:lead('Log two workouts of the same lift and its curve starts here. During fat loss, a flat line is a win: it means you are keeping your muscle.'))+
    `<h2>Hard sets this week</h2><p class="lead">${p.light?'A light week, with about a third fewer sets.':'Research points to at least 10 per muscle.'} Helper muscles count half.</p>${V.map(([g,n])=>`<div class="vol"><span>${g}</span><i style="width:${n/V[0][1]*100}%"></i><b>${trim(n)}</b></div>`).join('')}`]; },
  plan(){ const d=today(), p=phaseOf(S,d), map=roadmap(S.route), endW=planWeight(S,cutEnd(S));
    return ['Your 26 weeks',lead(`From ${trim(S.weight)} to about ${trim(Math.round(endW*2)/2)} kg by ${dayMonth(addDays(cutEnd(S),-1))}. ${S.route==='cut'?'Then one more block, a hold and a short build.':'Then you hold for three weeks and build slowly.'}`)+`<div class="chart" data-chart="road" style="height:186px"></div>
    <h2 style="margin-top:30px">Roadmap</h2><ol class="road">${map.map(x=>{ const a=addDays(S.start,(x.from-1)*7), b=addDays(S.start,x.to*7-1), now=p.w>=x.from&&p.w<=x.to&&!p.before; return `<li class="${b<d?'past':''}" style="--c:var(--${kindC(x)})"><em>${shortDate(a)} to ${shortDate(b)}</em>${now?' '+tag('Now','info'):''}<b>${x.n}</b><small>${x.d}</small></li>`; }).join('')}</ol>
    <h2>After week ${map.find(x=>x.id==='light2').to}</h2>${lead('Build if you are at or under 10% and your waist has stopped shrinking. Continue only if you are above that, sleep well and feel strong.')}${seg([['build','Lean build'],['cut','5 more weeks']],S.route,'route')}
    ${p.k==='cut'?`<button class="btn soft" data-a="stopcut">I am lean enough</button><p class="foot" style="text-align:center">Moves you to maintenance from today.</p>`:''}${S.cutStop?`<button class="btn soft" data-a="resumecut">Resume fat loss</button>`:''}`,1]; },
  after(){ return ['After '+dfmt(addDays(S.start,181),{month:'long'}),afterPlan(),1]; },
  supps(){ const G=[['am','With breakfast'],['mid','Before lunch'],['pm','With dinner'],['food','In your recipes'],['opt','Optional']], C={Add:'info',Change:'warn'};
    return ['Supplements',G.map(([k,n])=>`<h2>${n}</h2>${clear(SUPPS.filter(s=>s.when===k).map(s=>row(s.n,{s:s.dose,r:C[s.v]?tag(s.v,C[s.v]):'',a:'sheet|supp|'+s.id})).join(''))}`).join('')+`<h2>Leave on the shelf</h2>${clear(SKIP.map(([a,b])=>text(a,b)).join(''))}`,1]; },
  supp([id]){ const s=SUPPS.find(x=>x.id===id); return [s.n,`<section class="card flush">${fact('Dose',s.dose)}${fact('In Polish',s.pl)}</section>`+card(`<b>${s.how}</b><p style="color:var(--ink2)">${s.d}</p>`)]; },
  blood(){ const labs=Object.keys(DB).filter(k=>k.startsWith('labs-')).sort(), latest={}; for(const k of labs) for(const m in DB[k].v) latest[m]={v:DB[k].v[m]};
    return ['Blood tests',`<ol class="road">${tests().map(b=>`<li class="${b.d<today()?'past':''}" style="--c:var(--train)"><em>${longDate(b.d)}</em><b>${b.n}</b><small>${b.s}</small></li>`).join('')}</ol>
    <h2>Before you go</h2>${card(list(BLOOD_PREP))}
    ${[...new Set(BLOOD.map(b=>b.g))].map(g=>`<h2>${g}</h2>${clear(BLOOD.filter(b=>b.g===g).map(b=>{ const l=latest[b.id], st=l?labState(b,l.v):null; return row(b.n,{s:b.pl+(b.free?', free':b.ask?', free on request':''),r:l?`<b>${trim(l.v)}</b>${tag(...st)}`:`<span class="num">${labRange(b)}</span>`,a:'sheet|lab|'+b.id}); }).join(''))}`).join('')}
    <p class="foot">"Free" tests are in Moje Zdrowie, the NFZ health check. Ask for the ones marked "on request". Any private lab can run the rest. These are common ranges for adult men, and the range on your own result always wins.</p><div class="stick"><button class="btn" data-a="sheet|labs">Enter results</button></div>`,1]; },
  labs(){ if(!UI.form.date) UI.form.date=today(); return ['Blood results',`<section class="card flush"><label class="field"><span>Test date</span><input type="date" id="f-date" data-in="form|date" value="${esc(UI.form.date)}"></label></section>${[...new Set(BLOOD.map(b=>b.g))].map(g=>`<h2>${g}</h2><section class="card flush">${BLOOD.filter(b=>b.g===g).map(b=>`<label class="field"><span>${b.n}<small>${b.pl}, ${b.u}</small></span><input id="f-lab_${b.id}" data-in="form|lab_${b.id}" inputmode="decimal" autocomplete="off" placeholder="${labRange(b)}" value="${UI.form['lab_'+b.id]??''}"></label>`).join('')}</section>`).join('')}<p class="foot">Check the unit on your result. Some labs report cholesterol in mmol/L: multiply by 38.7 to get mg/dL. Triglycerides: multiply by 88.6. Glucose: multiply by 18.</p><div class="stick"><button class="btn" data-a="savelabs">Save results</button></div>`,1]; },
  lab([id]){ const b=BLOOD.find(x=>x.id===id), h=Object.keys(DB).filter(k=>k.startsWith('labs-')&&DB[k].v&&DB[k].v[id]!=null).sort().reverse();
    return [b.n,`<section class="card flush">${fact('Ask for',b.pl)}${fact('Usual range',labRange(b)+' '+b.u)}${b.once?fact('How often','Once is enough'):''}</section>`+card(b.d)+(h.length?`<h2>Your results</h2><section class="card flush">${h.map(k=>`<div class="field"><span>${longDate(k.slice(5))}</span><span class="row-r"><b>${trim(DB[k].v[id])}</b>${tag(...labState(b,DB[k].v[id]))}</span></div>`).join('')}</section>`:'')]; },
  checks(){ return ['Health checks',CHECKS.map(c=>item({k:c.id,n:c.n,s:(S.checks||{})[c.id]?'Done '+shortDate(S.checks[c.id]):c.when,done:checked(c),open:'sheet|check|'+c.id,chk:'chk|'+c.id})).join('')+clear(row('Warning signs',{s:'When to call for help',a:'sheet|read|signs'}))]; },
  check([id]){ const c=CHECKS.find(x=>x.id===id), on=checked(c); return [c.n,(on?did('Done on '+longDate(S.checks[id])):lead(c.when+'.'))+card(c.d)+`<button class="btn ${on?'soft':''}" data-a="chkclose|${id}">${on?'Undo':'Done today'}</button>`]; },
  guide(){ return ['Guide',clear(['life','missed','progress','out','batch','drink','sleep','signs','slow','sources'].map(k=>row(READ[k][0],{a:'sheet|read|'+k})).join('')+(window.claude||!installed()?row('Put Forma on your Home Screen',{a:'sheet|install'}):''))]; },
  read([k]){ return [READ[k][0],READ[k][1](),k==='sources'||k==='missed']; },
  checkin(){
    const d=checkDay(), f=UI.form;
    if(!d){ const l=Object.keys(DB).filter(k=>k.startsWith('c-')).sort().pop(), c=l&&DB[l], nx=today()<S.start?addDays(S.start,6):addDays(today(),dow(today())===6?7:6-dow(today()));
      return ['Weekly check-in',`<div class="hero">${pic('review')}<p><b>${c?'Next one':'First one'}: ${longDate(nx)}</b></p></div>${c?`<section class="card flush">${fact('Last one, '+shortDate(l.slice(2)),esc(c.t))}</section>`:''}${lead('It takes 2 minutes. Weigh in at least 4 mornings a week and tick your meals, then the app decides if your calories should change.')}`]; }
    const q=stats(d), Q=[['q1','Sleep'],['q2','Energy in the gym'],['q3','Mood and libido'],['q4','Hunger under control']];
    if(f.res){ const r=f.res; return ['For next week',`<div class="hero">${pic('review')}</div><h3 class="verdict">${r.t}</h3><p class="lead" style="text-align:center">${r.d}</p><section class="card flush">${fact('Food',fmt(targetOf({...S,maint:S.maint+r.dm,...(r.brk?{breakFrom:addDays(d,1),breakTo:addDays(d,8)}:{})},addDays(d,1)).k)+' kcal on training days')}${fact('Protein','at least '+targetOf(S,addDays(d,1)).p+' g')}${fact('Steps',fmt(goalSteps(addDays(d,1)))+' a day')}</section><button class="btn" data-a="applycheck">${r.dm||r.brk?'Apply and save':'Save'}</button>`]; }
    return ['Weekly check-in',lead('Week ending '+longDate(d)+'.')+`<section class="card flush">${fact('Weight, 7-day average',q.now?q.now.v.toFixed(1)+' kg':'Not enough data')}${fact('Change this week',q.rate==null?'Not enough data':(q.rate>0?'+':'')+q.rate.toFixed(2)+'%')}${fact('Meals logged',Math.round(q.adherence*100)+'%')}${fact('Steps a day',q.steps?fmt(q.steps):'Not logged')}${fact('Lifts that dropped',q.lifts)}</section><h2>How was your week?</h2>${Q.map(([k,n])=>`<p class="ask"${f.miss&&f[k]==null?' data-wrong="Choose one"':''}>${n}</p>${seg([['2','Good'],['1','OK'],['0','Bad']],f[k],'rate|'+k)}`).join('')}<h2>Waist<small>Skip it if you did not measure</small></h2>${stepper('wa','cm at the navel',.5,'form',day(d).wa)}<div class="stick"><button class="btn" data-a="runcheck">See what to change</button></div>`,1];
  },
  settings(){
    const F=(k,n,t,s='',x='')=>`<label class="field"><span>${n}${s?`<small>${s}</small>`:''}</span><input id="s-${k}" type="${t}" data-s="${k}" value="${esc(S[k])}" ${x}></label>`, dec='inputmode="decimal"';
    return ['Settings',`<h2>Your day</h2><section class="card flush">${F('gym','Gym, Monday to Friday','time')}${F('gymSat','Gym, Saturday','time','Midday is better for your sleep')}${F('bed','Lights out','time')}${F('wake','Wake up','time')}</section>
    <h2>Your numbers</h2><section class="card flush">${F('start','Plan starts','date','Pick a Monday')}${F('weight','Starting weight, kg','text','',dec)}${F('height','Height, cm','text','',dec)}${F('bf','Body fat estimate, %','text','',dec)}${F('maint','Maintenance, kcal','text','The check-in adjusts this for you',dec)}</section>
    <h2>Your data</h2>${lead({synced:'Saved on this device and in your private Claude space, so it follows you to other devices.',local:'Saved on this phone only. Back up once a month: if you delete the app or lose the phone, your entries go with it.'}[store.state]||'Saved on this device. Your Claude space cannot be reached right now. Forma will try again.')}<div class="btns"><button class="btn" data-a="export">Back up</button><button class="btn soft" data-a="sheet|restore">Restore</button></div>
    <button class="btn soft" style="color:var(--acc-t);margin-top:10px" data-a="sheet|wipe">Erase everything</button>`,1]; },
  restore(){ const C=!!window.claude; return ['Restore a backup',lead((C?'Paste the text of a backup.':'Choose the file you saved.')+' It replaces entries with the same date.')+(C?'':`<label class="btn pick">Choose the file<input type="file" id="f-file" accept=".json,application/json,text/plain" aria-label="Choose the backup file"></label><h2>Or paste its text</h2>`)+`<textarea id="f-paste" data-in="form|paste" aria-label="Backup text">${esc(UI.form.paste||'')}</textarea><button class="btn ${C?'':'soft'}" data-a="restore" style="margin-top:12px">${C?'Restore':'Restore the text'}</button>`]; },
  wipe(){ return ['Erase everything?',lead('This removes every weigh-in, workout, result and setting. You cannot undo it. Back up first if you are not sure.')+`<button class="btn red" data-a="wipe">Erase all my data</button><button class="btn soft" data-a="close">Keep my data</button>`]; },
  keepsafe(){ return ['Keep a copy',lead('Your week is saved, but only on this phone. Save a copy to Files or mail it to yourself.')+`<button class="btn" data-a="export">Back up now</button><button class="btn soft" data-a="close">Later</button>`]; },
  backup([t]){ return [t||'Your backup',lead('Copy this text into Notes or a mail to yourself.')+`<textarea id="f-out" readonly aria-label="Backup text">${esc(UI.form.out||'')}</textarea><button class="btn" data-a="copyout" style="margin-top:12px">Copy</button>`]; },
  install(){ const C=!!window.claude, L=(n,a)=>`<h2>${n}</h2>${card(steps(a))}`;
    return ['Put it on your Home Screen',L('iPhone',C?['Open this page in Safari, signed in to Claude.','Tap Share. If you don\'t see it, first tap the three lines next to the web address, or the three dots at the bottom.','Tap "View More", then "Add to Home Screen". On older iPhones, just scroll down to it.','Turn off "Open as Web App", then tap Add. With it on, the icon may open Claude\'s home page.']:['Open this page in Safari.','Tap Share. If you don\'t see it, first tap the three lines next to the web address, or the three dots at the bottom.','Tap "View More", then "Add to Home Screen". On older iPhones, just scroll down to it.','Leave "Open as Web App" on and tap Add.'])+
    L('Android',['Open this page in Chrome.','Open the menu and tap "Add to Home screen".'])+(C?text('Want it full screen and offline?','On a phone, a page in Claude is only a shortcut. The full app has to run on a website. Ask Claude to help you set it up.'):text('Already started in the browser?','The app on your Home Screen begins empty. Back up here first, then tap "I have a backup" there.'))]; }
};
/* Panels remember where you came from, so Back always works. how: up, push, pop, or nothing for the same panel with new content */
const bodyY = () => ($('#layer .body')||{}).scrollTop||0;
function openSheet(name,...args){
  const was=UI.sheet; if(was&&was.name===name&&was.args.join()===args.join()) return redrawSheet();
  if(was) UI.stack.push({...was,y:bodyY(),form:UI.form}); UI.sheet={name,args}; UI.form={}; drawSheet(was?'push':'up');
}
function drawSheet(how){
  const L=$('#layer'), {name,args}=UI.sheet, [t,h,tall]=SHEETS[name](args), back=UI.stack.length>0, old=$('.sheet',L), hOld=old&&old.offsetHeight;
  const bar=`${back?`<button class="round" data-a="back" aria-label="Back">${ico('left')}</button>`:''}<h3>${t}</h3><button class="round" data-a="close" aria-label="Close">${ico('x')}</button>`;
  clearTimeout(UI.shut); L.hidden=false; L.classList.toggle('dark',!!PL());
  if(!old||how==='up'){ L.innerHTML=`<div class="scrim" data-a="close"></div><div class="sheet" tabindex="-1" role="dialog" aria-modal="true"><div class="grab"><div></div></div><div class="body"></div></div>`; L.classList.remove('open'); }
  const s=$('.sheet',L), b=$('.body',s); s.classList.toggle('tall',!!tall); s.setAttribute('aria-label',t.replace(/<[^>]*>/g,'')); put($('.grab>div',s),bar);
  if(how){ const n=document.createElement('div'); n.className='body '+(how==='up'?'':how); n.innerHTML=h; b.replaceWith(n); n.scrollTop=how==='pop'?UI.sheet.y||0:0; } else put(b,h);
  if(how==='up'||!old){ // the panel is drawn first and slides after that, so the movement never skips
    const go=()=>{ if(UI.sheet){ L.classList.add('open'); document.body.classList.add('dim'); } }; void s.offsetWidth; still()||document.hidden?go():requestAnimationFrame(()=>requestAnimationFrame(go)); s.focus({preventScroll:true}); }
  else if(how&&hOld!==s.offsetHeight&&!still()) s.animate([{height:hOld+'px'},{height:s.offsetHeight+'px'}],{duration:340,easing:'cubic-bezier(.32,.72,0,1)'});
  drawCharts(L);
}
const redrawSheet = () => { if(UI.sheet) drawSheet(); };
function goBack(){ const p=UI.stack.pop(); if(!p) return closeSheet(); UI.sheet=p; UI.form=p.form||{}; drawSheet('pop'); }
function closeSheet(){
  const L=$('#layer'); if(!UI.sheet) return; if(L.contains(document.activeElement)) document.activeElement.blur();
  UI.sheet=null; UI.stack=[]; UI.form={}; L.classList.remove('open'); document.body.classList.remove('dim'); UI.shut=setTimeout(()=>{ if(!UI.sheet){ L.hidden=true; L.innerHTML=''; } },480);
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
  if(k==='road') roadChart(el); if(k==='after') afterChart(el); if(k==='w') weightChart(el); if(k==='st') stepChart(el); if(k==='n'){ const p=(a==='bf'?fatSeries():series(a)).slice(-60); lineChart(el,{dots:p,line:p,unit:NUMS[a].u,c:'ink',name:NUMS[a].n}); } if(k==='ex'){ const p=hist(a).reverse().map(h=>({d:h.d,v:best(h,a)})); lineChart(el,{dots:p,line:p,unit:'kg',c:'ink',name:'Estimate'}); } } }
function ticks(lo,hi){ const st=[.5,1,2,5,10,20,50].find(s=>(hi-lo)/s<=4)||100, out=[]; for(let v=Math.ceil(lo/st)*st;v<=hi+1e-9;v+=st) out.push(v); return out; }
function lineChart(el,{dots=[],line=[],plan=[],unit,c,name,from,to}){
  const W=el.clientWidth, H=parseInt(el.style.height), m={t:14,r:42,b:24,l:6}, all=[...dots,...line,...plan]; if(!all.length) return;
  from=from||all.map(p=>p.d).sort()[0]; to=to||all.map(p=>p.d).sort().pop();
  let lo=Math.min(...all.map(p=>p.v)), hi=Math.max(...all.map(p=>p.v)); const padY=Math.max(.4,(hi-lo)*.12); lo-=plan.length>1?padY*2:padY; hi+=padY;
  const n=Math.max(1,diffDays(from,to)), X=d=>m.l+diffDays(from,d)/n*(W-m.l-m.r), Y=v=>m.t+(hi-v)/(hi-lo)*(H-m.t-m.b), path=a=>a.map((p,i)=>(i?'L':'M')+X(p.d).toFixed(1)+' '+Y(p.v).toFixed(1)).join('');
  const e=line[line.length-1]||dots[dots.length-1], pe=plan[plan.length-1], xs=[from,addDays(from,Math.round(n/2)),to];
  el.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${name} chart">${ticks(lo,hi).map(v=>`<line x1="${m.l}" x2="${W-m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${W-m.r+8}" y="${Y(v)+4}">${trim(v)}</text>`).join('')}
  ${xs.map((d,i)=>`<text x="${X(d)}" y="${H-5}" text-anchor="${['start','middle','end'][i]}">${shortDate(d)}</text>`).join('')}
  ${plan.length>1?`<path d="${path(plan)}" fill="none" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/>`:''}
  ${dots!==line?dots.map(p=>`<circle cx="${X(p.d)}" cy="${Y(p.v)}" r="3" fill="var(--${c})" opacity=".28"/>`).join(''):''}
  ${line.length>1?`<path d="${path(line)}" fill="none" stroke="var(--${c})" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`:''}
  ${e?`<circle cx="${X(e.d)}" cy="${Y(e.v)}" r="5" fill="var(--${c})" stroke="var(--under)" stroke-width="2"/>`:''}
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
  const n=today()>=S.start&&{7:14,28:45}[UI.span]||182, last=addDays(S.start,182), end=today()>last?today():last, t=today()<S.start?S.start:today(), from=n>=182?S.start:addDays(t,-Math.round(n*.6))<S.start?S.start:addDays(t,-Math.round(n*.6)), to=n>=182?end:addDays(from,n)>end?end:addDays(from,n);
  const plan=[]; for(let i=0;i<=diffDays(from,to);i++) plan.push({d:addDays(from,i),v:planWeight(S,addDays(from,i))});
  const cut=a=>a.filter(p=>p.d>=(n>=182?addDays(from,-1):from)&&p.d<=to); lineChart(el,{dots:cut(series('w')),line:cut(avgLine()),plan,unit:'kg',c:'ink',name:'Weight',from,to});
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
  el.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Planned weight over 26 weeks">
  <line x1="${m.l}" x2="${W-m.r}" y1="${H-m.b}" y2="${H-m.b}" stroke="var(--line)"/>
  ${mon.map(([x,l])=>`<text x="${X(x)}" y="${H-7}" text-anchor="middle">${l}</text>`).join('')}
  ${map.map(s=>`<path d="${[...Array(s.to-s.from+2)].map((_,i)=>(i?'L':'M')+X(s.from-1+i)+' '+Y(w[s.from-1+i])).join('')}" fill="none" stroke="var(--${kindC(s)})" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
  ${act.length>1?`<path d="${act.map((p,i)=>(i?'L':'M')+X(diffDays(S.start,p.d)/7)+' '+Y(p.v)).join('')}" fill="none" stroke="var(--ink)" stroke-width="2"/>`:''}
  ${[[0,w[0],'start'],[li,low,'middle'],[26,w[26],'end']].map(([i,v,a])=>`<circle cx="${X(i)}" cy="${Y(v)}" r="6" fill="var(--under)" stroke="var(--ink)" stroke-width="2.5"/><text class="end" x="${X(i)+(a==='start'?-4:a==='end'?4:0)}" y="${Y(v)+(a==='middle'?24:-14)}" text-anchor="${a}">${v.toFixed(1)} kg</text>`).join('')}
  ${pos>.3&&pos<26?`<line x1="${X(pos)}" x2="${X(pos)}" y1="${m.t-8}" y2="${H-m.b}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="2 4"/>`:''}</svg><p class="leg2">${[['train','Fat loss'],['rest','Light'],['body','Hold'],['food','Build'],...(act.length>1?[['ink','You']]:[])].map(([c,l])=>`<span><i style="background:var(--${c})"></i>${l}</span>`).join('')}</p>`; el.style.height='auto';
}

function afterChart(el){ // the plan and the two years after it
  const W=el.clientWidth, H=186, m={t:42,r:14,b:24,l:14}, R=roadAfter(S), L=R.legs, N=L[L.length-1].b, w=[...Array(27)].map((_,i)=>planWeight(S,addDays(S.start,i*7))), all=[...w,...L.map(l=>l.v1)], lo=Math.min(...all), hi=Math.max(...all);
  const X=i=>m.l+i/N*(W-m.l-m.r), base=H-m.b, Y=v=>m.t+(hi-v)/(hi-lo)*(base-30-m.t), low=Math.min(...w), wk=s=>diffDays(S.start,s)/7, pos=wk(today()), act=avgLine().filter(p=>p.d>=S.start&&wk(p.d)<=N);
  const lows=[[w.indexOf(low),low],...L.filter(l=>l.k==='cut').map(l=>[l.b,l.v1])], y0=+S.start.slice(0,4)+1, years=[0,1,2].map(i=>[y0+i,Math.max(0,wk(y0+i+'-01-01')),Math.min(N,wk(y0+i+1+'-01-01'))]).filter(([,a,b])=>b-a>8);
  const seg2=(pts,k,o)=>`<path d="${pts.map(([i,v],j)=>(j?'L':'M')+X(i)+' '+Y(v)).join('')}" fill="none" stroke="var(--${kindC(k)})" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"${o?' opacity=".62"':''}/>`;
  el.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Estimated weight until ${dfmt(L[L.length-1].to,{month:'long',year:'numeric'})}. Leanest points: ${lows.map(l=>l[1].toFixed(1)+' kg').join(', ')}">
  <line x1="${m.l}" x2="${W-m.r}" y1="${base}" y2="${base}" stroke="var(--line)"/>
  ${years.map(([n,a,b])=>`${a>1?`<line x1="${X(a)}" x2="${X(a)}" y1="${base}" y2="${base+6}" stroke="var(--ink3)"/>`:''}<text x="${X((a+b)/2)}" y="${H-6}" text-anchor="middle">${n}</text>`).join('')}
  ${roadmap(S.route).map(s=>seg2([...Array(s.to-s.from+2)].map((_,i)=>[s.from-1+i,w[s.from-1+i]]),s)).join('')}${L.map(l=>seg2([[l.a,l.v0],[l.b,l.v1]],l,1)).join('')}
  <line x1="${X(26)}" x2="${X(26)}" y1="8" y2="${base}" stroke="var(--ink3)" stroke-dasharray="2 4"/><text x="${X(26)+6}" y="17">Plan ends</text>
  ${act.length>1?`<path d="${act.map((p,i)=>(i?'L':'M')+X(wk(p.d))+' '+Y(p.v)).join('')}" fill="none" stroke="var(--ink)" stroke-width="2"/>`:''}
  ${lows.map(([i,v])=>`<circle cx="${X(i)}" cy="${Y(v)}" r="5" fill="var(--under)" stroke="var(--ink)" stroke-width="2.5"/><text class="end" x="${X(i)}" y="${Y(v)+22}" text-anchor="middle">${v.toFixed(1)}</text>`).join('')}
  <circle cx="${X(N)}" cy="${Y(R.end)}" r="5" fill="var(--ink)"/><text class="end" x="${W-m.r+4}" y="${Math.min(Y(R.end)-13,m.t-13)}" text-anchor="end">${R.goal?`${R.goal[0]}–${R.goal[1]} kg`:'Target'}</text></svg>`; el.style.height='auto';
}

/* ---------- the two years after the plan */
function afterPlan(){
  const R=roadAfter(S), [b1,,c1,,b2]=R.legs, t=today(), last=R.legs[R.legs.length-1], y=dfmt(last.to,{year:'numeric'}), kg=v=>v.toFixed(1)+' kg'; // same numbers as the chart
  const lows=[planWeight(S,cutEnd(S)),c1.v1,R.legs[6].v1], up=lows[0]<lows[1]&&lows[1]<lows[2];
  const when=(a,b)=>shortDate(a)+' to '+dfmt(b,{day:'numeric',month:'short',year:'numeric'}), mo=s=>dfmt(s,{month:'long'});
  const step=(a,b,k,n,s,em)=>`<li class="${b<t?'past':''}" style="--c:var(--${kindC({k})})"><em>${em||when(a,b)}</em><b>${n}</b><small>${s}</small></li>`;
  return `<div class="big">${R.goal?`${R.goal[0]} to ${R.goal[1]} <small>kg</small>`:'1 to 2 <small>kg more muscle</small>'}</div><p class="say">Your target for summer ${y}${R.goal?`, at about 10% body fat. That is 1 to 2 kg more muscle${R.fat>0?` and about ${R.fat} kg less fat`:''} than at the start`:', and leaner every year'}.</p><div class="chart" data-chart="after" style="height:186px"></div>
    <p class="foot">This is an estimate: your results in ${mo(addDays(S.start,181))} set the real numbers. ${up?'Look at the low points. Each winter you get about as lean as before, but a little heavier. That is new muscle.':'Each winter takes you leaner, and the slow builds in between add muscle.'}</p>
    <h2>The road</h2><ol class="road">${step(b1.from,b1.to,'build','Slow build',`About ${trim(Math.round((b1.v1-b1.v0)/(b1.b-b1.a)*4.35*10)/10)} kg a month, up to about ${kg(b1.v1)}. Two muscles that lag in your ${mo(addDays(S.start,181))} photos get more sets.`)}
    ${step(c1.from,c1.to,'cut','Short fat loss',`${c1.b-c1.a} weeks with the same rules as in block 1, down to about ${kg(c1.v1)}.`)}
    ${step(b2.from,last.to,'build','The same cycle again',`Build until ${mo(b2.to)}, lose fat for ${c1.b-c1.a} weeks, then build into summer ${y}.`,'From '+dfmt(b2.from,{day:'numeric',month:'short',year:'numeric'}))}</ol>
    ${clear(row('Why it takes time',{s:'What the best studies show',a:'sheet|read|slow'}))}`;
}

/* ---------- workout player: one exercise on the screen, one button to press */
let tickT, audio, lock;
const awake = () => { try{ navigator.wakeLock&&navigator.wakeLock.request('screen').then(l=>lock=l).catch(()=>{}); }catch(e){} }; // the screen stays on during a workout
const PL = () => UI.pl, begun = x => !!(x.ses&&Object.values(x.ses.log||{}).some(a=>a.length)); // a workout counts as started from its first set
function queue(d){ const b=blocksFor(S,d,day(d)), q=[]; b.forEach((bl,bi)=>{ const n=Math.max(...bl.map(x=>x.sets)); for(let r=0;r<n;r++) bl.forEach((x,xi)=>{ if(r<x.sets) q.push({bi,xi,r,...x,end:!bl.slice(xi+1).some(y=>r<y.sets)}); }); }); return {b,q}; }
const logOf = d => (day(d).ses&&day(d).ses.log)||{};
function curStep(){ const {b,q}=queue(PL().d), log=logOf(PL().d), open=s=>(log[s.ex]||[]).length<=s.r; const s=PL().bi!=null&&q.find(s=>s.bi===PL().bi&&open(s)); if(!s) PL().bi=null; return {b,q,s:s||q.find(open)||null,log}; }
function play(){
  const d=clampDate(); UI.pl={d,bi:null,ed:null,k:''}; if(d>today()) UI.pl.demo=clone(DB['d-'+d]||{});
  setDay(d,x=>{ x.ses=x.ses||{}; if(x.ses.id===undefined) x.ses.id=sessionOf(d,day(d)); x.ses.mode=modeOf(day(d)); if(!x.ses.t0||!begun(x)) x.ses.t0=Date.now(); if(phaseOf(S,d).light) x.ses.light=1; });
  UI.pl.end=!!day(d).ses.done; drawPlayer(true);
  awake(); clearInterval(tickT); tickT=setInterval(tickRest,250);
}
function endPlay(){
  clearInterval(tickT); UI.pl=null; try{ lock&&lock.release(); }catch(e){} lock=null; document.body.classList.remove('gym'); render();
  const P=$('#player'), end=()=>{ if(!UI.pl){ P.hidden=true; P.innerHTML=''; P.className='dark'; } }; if(still()) return end(); P.className='dark down'; setTimeout(end,350);
}
// first time with an exercise: the set just done shows whether the load fits, and prepares the next one (about 3% for each rep outside the range)
const fit = (e,[kg,reps]) => {
  const off=reps>e.hi?reps-e.hi:reps<e.lo?reps-e.lo:0; if(!off) return {kg,why:'Good load. Keep it for every set today.'};
  const by=Math.max(e.inc,Math.round(Math.abs(off)*.03*kg/e.inc)*e.inc);
  return off>0?{kg:kg+by,why:`Too light at ${reps} reps. Add ${trim(by)} kg.`}:{kg:Math.max(0,kg-by),why:`Too heavy at ${many(reps,'rep')}. Take ${trim(by)} kg off.`};
};
function drawPlayer(enter){
  const P=$('#player'), pl=PL(), d=pl.d, x=day(d), ses=x.ses||{}, {b,q,s,log}=curStep(), light=phaseOf(S,d).light;
  if(!s&&!pl.ed) pl.end=true;
  const doneN=b.map(bl=>bl.reduce((t,e)=>t+Math.min(e.sets,(log[e.ex]||[]).length),0)), tot=b.map(bl=>bl.reduce((t,e)=>t+e.sets,0)), G=SESSIONS[ses.id];
  const top=`<div class="p-top"><div><button class="round" data-a="hideplay" aria-label="Close">${ico('down')}</button><p>${pl.demo?'Practice, nothing is saved':G.n}<small class="num" id="clock">${mmss(((ses.t1||Date.now())-ses.t0)/1000)}</small></p>${pl.end?'<span style="width:44px"></span>':`<button class="round" data-a="sheet|exlist" aria-label="All exercises">${ico('list')}</button>`}</div><div class="prog">${b.map((_,i)=>`<i style="--w:${doneN[i]/tot[i]*100}%"></i>`).join('')}</div></div>`;
  let body, foot;
  if(pl.end){
    const sets=Object.values(log).flat(), kg=lifted(log);
    const pr=Object.keys(log).filter(e=>EX[e]&&EX[e].kg!==0&&log[e].length&&!light).filter(e=>{ const h=hist(e); return h.length>1&&h[0].d===d&&best(h[0],e)>Math.max(...h.slice(1).map(q=>best(q,e)))+.01; });
    body=`<div class="p-body" data-k="end"><div class="win">${pic(G.g)}<h3>${G.n} done</h3><p class="p-sub">${light?'A light one, on purpose.':pr.length?many(pr.length,'new best')+'.':'Work done. Now recover.'}</p></div>
    <div class="trio"><div><b>${sets.length}</b><small>${sets.length===1?'set':'sets'}</small></div><div><b>${Math.max(1,Math.round(((ses.t1||Date.now())-ses.t0)/6e4))}</b><small>min</small></div><div><b>${fmt(kg)}</b><small>kg lifted</small></div></div>
    ${pr.length?`<section class="card flush">${pr.map(e=>`<div class="field"><span>${EX[e].n}</span>${tag('New best','good')}</div>`).join('')}</section>`:''}
    ${note('sleep','Cool down','Walk easily for 4 minutes and breathe slowly. Dinner within 45 minutes, lights low.')}</div>`;
    foot=`<div class="p-foot"><button class="btn" data-a="hideplay">Close</button>${q.some(z=>(log[z.ex]||[]).length<=z.r)?'<button class="btn soft" data-a="reopen">Add more sets</button>':''}</div>`;
  } else {
    const id=pl.ed?pl.ed.ex:s.ex, e=EX[id], bl=b.find(bk=>bk.some(z=>z.ex===id))||[], me=bl.find(z=>z.ex===id)||{sets:0}, other=bl.find(z=>z.ex!==id), done=log[id]||[], h=hist(id).filter(z=>z.d<d), n=nextLoad(id,h,me.sets,light), last=done[done.length-1], f=last&&last[0]&&!h.length&&!pl.ed?fit(e,last):null, eff=effortOf(phaseOf(S,d),e.iso);
    const key=id+'|'+(pl.ed?'e'+pl.ed.i:done.length);
    if(pl.k!==key){ pl.k=key; UI.pf=pl.ed?{kg:done[pl.ed.i][0],reps:done[pl.ed.i][1]}:{kg:f?f.kg:last?last[0]:n.kg,reps:n.reps}; }
    body=`<div class="p-body" data-k="${id}"><h3 class="p-name">${e.n}</h3><p class="p-sub">${range(e)} reps, <b>${eff?'stop '+many(eff,'rep')+' before failure':'go to failure'}</b></p>${other&&!pl.ed?`<p class="p-sub">${bl[0].ex===id?'Superset with '+EX[other.ex].n.toLowerCase():'No rest, straight from '+EX[other.ex].n.toLowerCase()}</p>`:''}
    <div class="sets">${[...Array(Math.max(me.sets,done.length))].map((_,i)=>done[i]?`<button data-a="editset|${id}|${i}" aria-label="Change set ${i+1}" class="${pl.ed&&pl.ed.i===i?'ed':''}">${e.kg===0?done[i][1]:trim(done[i][0]||0)+' × '+done[i][1]}</button>`:`<div class="${i===done.length&&!pl.ed?'now2':'todo'}">Set ${i+1}</div>`).join('')}</div><p class="p-why">${f?f.why:n.why+(e.ea&&n.kg==null?' Enter the load for one hand.':'')}</p>
    <div class="duo">${e.kg===0?'':stepper('kg',e.ea?'kg in each hand':'kg',e.inc,'pf')}${stepper('reps','reps',1,'pf')}</div>
    <p class="p-cue">${e.cue}</p></div>`;
    foot=`<div class="p-foot"><div id="rest"></div><button class="btn" id="log" data-a="logset">${pl.ed?'Save the change':'Log set '+(done.length+1)}</button><div class="p-act">${pl.ed?'<button data-a="delset">Delete this set</button><button data-a="unedit">Cancel</button>':`<button data-a="sheet|ex|${id}|${me.base||id}">Swap or history</button><button data-a="finish">Finish early</button>`}</div></div>`;
  }
  P.hidden=false; if(enter){ document.body.classList.add('gym'); P.innerHTML=top+body+foot; P.className='dark'; P.style.animation='none'; void P.offsetWidth; P.style.animation=''; } else put(P,top+body+foot);
  tickRest(true);
}
function logSet(){
  const pl=PL(), reps=num(UI.pf.reps), kg=num(UI.pf.kg); if(!reps||reps<1)return wrong($('#p-reps'),'Enter your reps');
  const {s}=curStep(), ed=pl.ed, id=ed?ed.ex:s.ex; if(EX[id].kg!==0&&kg==null)return wrong($('#p-kg'),/^Weighted/.test(EX[id].n)?'Enter the load, 0 for bodyweight':'Enter the load');
  setDay(pl.d,x=>{ const L=x.ses.log=x.ses.log||{}, a=L[id]=L[id]||[], v=[EX[id].kg===0?0:kg,Math.round(reps)]; if(ed) a[ed.i]=v; else a.push(v); });
  buzz(); try{ audio=audio||new (window.AudioContext||window.webkitAudioContext)(); audio.resume(); }catch(e){}
  if(document.activeElement) document.activeElement.blur();
  if(ed){ pl.ed=null; pl.k=''; } else {
    pl.bi=s.bi; const nx=curStep().s;
    if(!nx){ finish(); return; }
    if(s.end){ const r=restOf(s.ex,modeOf(day(pl.d))); pl.rest={end:Date.now()+r*1000,len:r,to:nx.ex===s.ex?'Set '+(nx.r+1)+' of '+nx.sets:EX[nx.ex].n}; } else pl.rest=null;
  }
  drawPlayer(); $('.p-body').scrollTo({top:0,behavior:'smooth'});
}
function finish(){ const pl=PL(); setDay(pl.d,x=>{ x.ses.done=1; x.ses.t1=x.ses.t1||Date.now(); }); pl.end=true; pl.rest=null; pl.ed=null; $('#toast').className=''; drawPlayer(); $('.p-body').scrollTop=0; }
function beep(){ try{ for(const t of [0,.18,.36]){ const o=audio.createOscillator(), g=audio.createGain(), at=audio.currentTime+t; o.frequency.value=t>.3?1175:880; g.gain.setValueAtTime(.0001,at); g.gain.exponentialRampToValueAtTime(.22,at+.02); g.gain.exponentialRampToValueAtTime(.0001,at+.15); o.connect(g).connect(audio.destination); o.start(at); o.stop(at+.16); } }catch(e){} try{ navigator.vibrate&&navigator.vibrate([120,70,120]); }catch(e){} }
function tickRest(force){ // the rest timer takes the place of the log button, and gives it back when time is up
  const pl=PL(); if(!pl) return; const c=$('#clock'), ses=day(pl.d).ses; if(c&&ses&&!ses.t1) c.textContent=mmss((Date.now()-ses.t0)/1000);
  const R=$('#rest'), r=pl.rest, left=r?(r.end-Date.now())/1000:0, on=!!r&&left>0; $('#player').classList.toggle('resting',on&&!pl.ed);
  if(r&&left<=0){ pl.rest=null; if(left>-90) beep(); if(left>-20) toast('Rest is over'); }
  if(!R) return; if(!on||pl.ed){ if(R.firstChild) R.innerHTML=''; return; }
  if(force===true||!R.firstChild) put(R,`<div class="restbar"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="25"/><circle cx="30" cy="30" r="25" stroke-dasharray="157.1 999"/></svg><div><b></b><small>${r.to}</small></div><button data-a="rest|15">+15 s</button><button data-a="rest|0">Skip</button></div>`);
  $('b',R).textContent=mmss(Math.ceil(left)); $('circle+circle',R).style.strokeDashoffset=157.1*(1-Math.min(1,left/r.len));
}

/* ---------- actions */
const flip = (o,k) => { o[k]=o[k]?0:1; };
const notYet = (d=clampDate()) => d>today()&&(toast('You can tick this on '+longDate(d)),true);
function goTo(t){ // the profile is always about now, train and eat never show days before the plan
  if(UI.tab==='eat'&&t!=='eat') UI.date=today(); // a look at another week does not follow you
  if(t==='profile'||(t==='today'&&today()<S.start)) UI.date=today(); else if(t!=='today') UI.date=clampDate();
  UI.tab=t; UI.past=false; render(true);
}
const copy = async (t,ok) => { try{ await navigator.clipboard.writeText(t); toast(ok); return true; }catch(e){ return false; } };
const refresh = () => { render(); redrawSheet(); };
const saved = () => { if(UI.stack.length) goBack(); else closeSheet(); render(); }; // after saving, back to where you were
const settle = (x,q) => { const [f,k]=q.chk.split('|'); if(f==='ate'){ x.m=x.m||{}; x.m[k]=1; if(WITH[k]){ x.tk=x.tk||{}; x.tk[WITH[k]]=1; } } else { x.tk=x.tk||{}; x.tk[k]=1; } };
const said = (k,v) => { if(k!=='w') return NUMS[k].n+' saved: '+show(k,v); const a=mean('w'); return trim(v)+' kg saved'+(a?'. Your average is '+a.toFixed(1):''); };
const ACT = {
  tab([t]){ const same=t===UI.tab; closeSheet(); if(same){ UI.date=today(); render(); $('#view').scrollTo({top:0,behavior:still()?'auto':'smooth'}); } else goTo(t); },
  date([d]){ UI.date=d; if(UI.tab!=='today') UI.date=clampDate(); UI.past=false; render(); },
  week([d]){ UI.date=d<S.start?S.start:d; UI.past=false; render(); },
  fold(){ UI.past=!UI.past; render(); },
  sheet([n,...a]){ openSheet(n,...a); if(n==='num'||n==='bp') $('.sheet .body input').focus({preventScroll:true}); }, back:goBack, close:closeSheet, // ready to type
  me([v]){ UI.me=v; closeSheet(); UI.past=false; if(UI.tab!=='profile') goTo('profile'); else { render(); $('#view').scrollTop=0; } },
  undo(){ const f=UI.undo; UI.undo=null; $('#toast').className=''; if(f){ f(); buzz(); } },
  prep([k]){ const p={...(S.prep||{})}; flip(p,k); setS({prep:p}); if(k==='moje') setS({checks:{...(S.checks||{}),moje:p.moje?today():null}}); buzz(); render(); },
  tick([k]){ const d=clampDate(); if(notYet()) return; const back=snap('d-'+d); setDay(d,x=>{ x.tk=x.tk||{}; flip(x.tk,k); }); buzz(); refresh(); if(d===today()&&!UI.sheet&&day(d).tk[k]) toast('Done',back); },
  tickclose([k,d=clampDate()]){ if(notYet(d)) return; setDay(d,x=>{ x.tk=x.tk||{}; flip(x.tk,k); }); buzz(); saved(); },
  with([k,d]){ setDay(d,x=>{ x.tk=x.tk||{}; flip(x.tk,k); }); buzz(); refresh(); },
  ate([s,d=clampDate()]){ if(notYet(d)) return; const back=snap('d-'+d), inMeal=UI.sheet&&UI.sheet.name==='meal'; let on; setDay(d,x=>{ x.m=x.m||{}; flip(x.m,s); on=x.m[s]; if(WITH[s]){ x.tk=x.tk||{}; x.tk[WITH[s]]=on; } }); buzz(); if(inMeal) saved(); else refresh(); if(on&&d===today()&&!UI.sheet) toast(SLOTS[s]+' done',back); },
  catchup(){ const d=UI.date, m=clockNow(), back=snap('d-'+d), L=timeline(d).filter(q=>!q.done&&byTap(q)&&(d<today()||q.t<m-75)); setDay(d,x=>L.forEach(q=>settle(x,q))); buzz(); render(); toast(many(L.length,'thing')+' ticked',back); },
  weigh(){ const v=num(UI.now.w??NUMS.w.def()), c=NUMS.w; if(v==null||v<c.min||v>c.max)return wrong($('#n-w'),limits(c)); const back=snap('d-'+today()); setDay(today(),x=>{ x.w=v; }); UI.now={}; buzz(); if(document.activeElement) document.activeElement.blur(); render(); toast(said('w',v),back); },
  setmeal([s,id,d=clampDate()]){ setDay(d,x=>{ x.sw=x.sw||{}; x.sw[s]=id; }); buzz(); goBack(); render(); },
  mode([m]){ setDay(UI.date,x=>{ x.mode=m; if(x.ses&&!x.ses.log) x.ses.mode=null; }); buzz(); closeSheet(); render(); },
  smode([m]){ setDay(clampDate(),x=>{ x.ses=x.ses||{}; x.ses.mode=m; }); buzz(); closeSheet(); render(); },
  tired(){ setDay(clampDate(),x=>{ x.ses=x.ses||{}; flip(x.ses,'tired'); }); buzz(); refresh(); },
  sesdone(){ const d=clampDate(); if(notYet()) return; const back=snap('d-'+d); setDay(d,x=>{ x.ses=x.ses||{}; if(x.ses.id===undefined) x.ses.id=sessionOf(d,day(d)); flip(x.ses,'done'); }); buzz(); render(); if(d===today()&&day(d).ses.done) toast('Workout done',back); },
  setses([k]){ setDay(clampDate(),x=>{ x.ses={...x.ses,id:k||null,done:0,t1:null}; }); closeSheet(); render(); }, // sets already logged stay
  exswap([b,a]){ setS({exSwap:{...(S.exSwap||{}),[b]:a}}); closeSheet(); if(PL()){ PL().k=''; drawPlayer(); } else render(); toast('Now '+EX[a].n.toLowerCase()); },
  eat([s]){ UI.eat=s; UI.past=false; if(UI.tab!=='eat') goTo('eat'); else { render(); $('#view').scrollTop=0; } },
  shopn([k]){ UI.shop=k; render(); }, goshop([k]){ closeSheet(); UI.eat='shop'; UI.shop=k; goTo('eat'); },
  got([k,i]){ const g={...((DB['shop-'+k]||{}).got||{})}; flip(g,i); store.put('shop-'+k,{got:g}); buzz(); render(); },
  async copylist([k]){
    const m=shopList(S,k,day), line=i=>FOODS[i].pl+', '+qty(i,m[i]).replace(/[a-z]{3,}$/,w=>w.startsWith('slice')?'kromki':'szt.'), part=f=>Object.keys(AISLES).filter(a=>FRESH.includes(a)===f).flatMap(a=>Object.keys(m).filter(i=>FOODS[i].a===a)).map(line).join('\n');
    const t=part(true)+'\n\nSprawdź w domu:\n'+part(false); if(!await copy(t,'List copied in Polish')){ openSheet('backup','Your list'); UI.form={out:t}; redrawSheet(); }
  },
  span([n]){ UI.span=+n; render(); },
  savenum([k]){ const v=numOf(k,UI.form[k]), c=NUMS[k], d=dayOf(UI.sheet.args[1]); if(v==null||v<c.min||v>c.max)return wrong($('#f-'+k),limits(c)); const back=snap('d-'+d); setDay(d,x=>{ x[k]=v; }); UI.now={}; buzz(); saved(); toast(said(k,v),back); },
  delnum([k]){ const d=dayOf(UI.sheet.args[k==='bp'?0:1]), back=snap('d-'+d); setDay(d,x=>{ x[k]=null; }); UI.now={}; saved(); toast('Entry removed',back); },
  savebp(){ const a=num(UI.form.sys), b=num(UI.form.dia), d=dayOf(UI.sheet.args[0]); if(!(a>70&&a<260)) return wrong($('#f-sys'),'From 71 to 259'); if(!(b>35&&b<160&&a>b)) return wrong($('#f-dia'),b>=a?'Must be lower':'From 36 to 159'); const back=snap('d-'+d); setDay(d,x=>{ x.bp=[a,b]; }); buzz(); if(a>=180||b>=110){ UI.form={high:a+'/'+b}; render(); drawSheet('push'); } else { saved(); toast(a+'/'+b+' saved',back); } },
  remeasure(){ UI.form={}; drawSheet('pop'); },
  savelabs(){ const v={}; for(const b of BLOOD){ const n=num(UI.form['lab_'+b.id]??''); if(n!=null) v[b.id]=n; } const d=UI.form.date; if(!d) return wrong($('#f-date'),'Choose the date'); if(!Object.keys(v).length) return wrong($('#f-lab_'+BLOOD[0].id),'Enter at least one result'); store.put('labs-'+d,{v:{...((DB['labs-'+d]||{}).v||{}),...v}}); saved(); toast('Results saved'); },
  chk([k]){ const c={...(S.checks||{})}, r=CHECKS.find(q=>q.id===k); c[k]=checked(r)?null:today(); setS({checks:c}); buzz(); refresh(); },
  chkclose([k]){ ACT.chk([k]); saved(); },
  route([r]){ setS({route:r}); refresh(); }, stopcut(){ setS({cutStop:today()}); toast('From today you eat at maintenance'); refresh(); }, resumecut(){ setS({cutStop:null}); refresh(); },
  allrows(){ UI.form.all=1; redrawSheet(); },
  rate([k,v]){ const f=UI.form, first=f[k]==null; f[k]=v; redrawSheet(); if(!first) return; // the next question comes into view by itself
    const e=$$('.sheet .ask').find((e,i)=>f['q'+(i+1)]==null), n=e?e.nextElementSibling:$('.sheet .stepper'), over=n?n.getBoundingClientRect().bottom+(e?84:22)-$('.sheet .stick').getBoundingClientRect().top:0; if(over>0) $('.sheet .body').scrollBy({top:over,behavior:still()?'auto':'smooth'}); },
  runcheck(){ const d=checkDay(), q=stats(d), f=UI.form; if([1,2,3,4].some(i=>f['q'+i]==null)){ f.miss=1; redrawSheet(); const e=$('.sheet .ask[data-wrong]'); e.scrollIntoView({block:'center',behavior:still()?'auto':'smooth'}); shake(e); return; }
    const bad=['q1','q2','q3','q4'].filter(k=>f[k]==='0').length; f.res=decide({...q,bad}); if(num(f.wa)>50) setDay(d,x=>{ x.wa=num(f.wa); }); drawSheet('push'); },
  applycheck(){ const d=checkDay(), r=UI.form.res, q=stats(d); store.put('c-'+d,{t:r.t,dm:r.dm,brk:r.brk||0,rate:q.rate,w:q.now?q.now.v:null,q:[UI.form.q1,UI.form.q2,UI.form.q3,UI.form.q4]}); if(r.dm) setS({maint:S.maint+r.dm}); if(r.brk) setS({breakFrom:addDays(d,1),breakTo:addDays(d,8)}); closeSheet(); render(); if(store.state==='local'&&(!S.saved||diffDays(S.saved,today())>27)) openSheet('keepsafe'); else toast(r.dm||r.brk?'Plan updated for next week':'Saved'); },
  play, hideplay:endPlay, logset:logSet, finish(){ finish(); },
  reopen(){ setDay(PL().d,x=>{ x.ses.done=0; x.ses.t1=null; }); PL().end=false; drawPlayer(); },
  jump([i]){ closeSheet(); PL().bi=+i; PL().ed=null; PL().k=''; drawPlayer(); },
  editset([ex,i]){ PL().ed={ex,i:+i}; PL().k=''; drawPlayer(); },
  unedit(){ PL().ed=null; PL().k=''; drawPlayer(); },
  delset(){ const {ex,i}=PL().ed; setDay(PL().d,x=>{ x.ses.log[ex].splice(i,1); }); PL().ed=null; PL().k=''; drawPlayer(); },
  rest([s]){ const r=PL().rest; if(!r) return; if(+s){ r.end+=15000; r.len+=15; } else PL().rest=null; tickRest(true); },
  async export(){ const t=JSON.stringify(DB), n='forma-backup-'+today()+'.json';
    try{ const dl=window.claude&&claude.use&&await claude.use('downloads'); if(dl){ await dl.save({filename:n,data:t}); return; } }catch(e){ if(e&&e.code==='declined') return; }
    try{ const f=new File([t],n,{type:'application/json'}); if(!window.claude&&navigator.canShare&&navigator.canShare({files:[f]})){ await navigator.share({files:[f]}); setS({saved:today()}); if(UI.sheet&&UI.sheet.name==='keepsafe') closeSheet(); toast('Backed up'); return; } }catch(e){ if(e.name==='AbortError') return; }
    openSheet('backup'); UI.form={out:t}; redrawSheet(); },
  async copyout(){ if(await copy(UI.form.out||$('#f-out').value,'Copied')){ if(!UI.sheet.args.length) setS({saved:today()}); } else { $('#f-out').select(); toast('Press and hold to copy'); } },
  restore(){ try{ const o=JSON.parse(UI.form.paste); let n=0; for(const k in o) if(/^(d-|c-|labs-|shop-)\d{4}-\d\d-\d\d$|^settings$/.test(k)&&o[k]&&typeof o[k]==='object'){ store.put(k,o[k]); n++; } if(!n) throw 0; closeSheet(); render(true); toast(n+' entries restored'); }catch(e){ toast('That is not a Forma backup'); } },
  here(){ UI.here=1; render(true); },
  setup(){ const o={}; for(const [k,n,,,lo,hi] of BODY){ const v=num($('#f-'+k).value); if(v==null||v<lo||v>hi){ wrong($('#f-'+k),'Use a number from '+lo+' to '+hi); return; } o[k]=v; }
    setS({...o,maint:maintOf(o.weight,o.bf)}); UI.form={}; UI.tab='today'; UI.date=today(); if(document.activeElement) document.activeElement.blur(); render(true); toast('Your plan is ready'); },
  wipe(){ store.wipe(); UI.date=today(); closeSheet(); render(true); toast('Everything is erased'); }
};
let swiped=0; // a swipe on the week is not a tap on a day
document.addEventListener('click',e=>{ if(Date.now()-swiped<350) return; const t=e.target.closest('[data-a]'); if(!t||!t.dataset.a) return; const [f,...a]=t.dataset.a.split('|'); if(ACT[f]) ACT[f](a,t); });
document.addEventListener('input',e=>{ const t=e.target, q=t.dataset.in; right(t); if(!q) return; const [to,k]=q.split('|'); (UI[to]=UI[to]||{})[k]=t.value; if('live' in t.dataset) redrawSheet(); if(t.id==='f-sys'&&/^\d{3}$/.test(t.value)) $('#f-dia').focus({preventScroll:true}); }); // three digits: on to the lower number
// a tap on a button keeps the keyboard open until the button has done its work. Otherwise iOS closes the keyboard first and the button slides away from the finger
document.addEventListener('mousedown',e=>{ const f=document.activeElement; if(f&&f.matches('input')&&f.closest('#player,.now,.sheet')&&e.target.closest('button')) e.preventDefault(); });
// a tap on the number in a small panel: iOS would push the whole page up to show it, although the panel already moves above the keyboard
const softFocus = e => { const l=UI.sheet&&/^(num|bp)$/.test(UI.sheet.name)&&e.target.closest('.sheet .stepper label,.sheet .pair label'), i=l&&$('input',l); if(i&&i!==document.activeElement){ e.preventDefault(); i.focus({preventScroll:true}); } };
document.addEventListener('mousedown',softFocus); document.addEventListener('click',softFocus);
document.addEventListener('focusin',e=>{ const t=e.target, v=t.value; if(t.matches('.stepper input,.pair input')) setTimeout(()=>{ if(t.value===v) t.select(); },30); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&UI.sheet) goBack(); if(e.key==='Enter'&&e.target.matches('.stepper input,.pair input')){ const b=$('.sheet .stick [data-a^=save]'); if(b) b.click(); else e.target.blur(); } });
document.addEventListener('change',e=>{ const k=e.target.dataset&&e.target.dataset.s; if(!k) return; let v=e.target.value; if(['weight','height','bf','maint'].includes(k)){ v=num(v); const R={weight:[40,140],height:[140,210],bf:[4,40],maint:[1500,4500]}[k]; if(v==null||v<R[0]||v>R[1]){ wrong(e.target,'Use a number from '+R[0]+' to '+R[1],1); e.target.value=S[k]; return; } } if(!v) return; if(k==='start'&&dow(v)!==0){ v=addDays(v,-dow(v)); toast('Moved to Monday '+shortDate(v)); e.target.value=v; } setS({[k]:v}); render(); });
document.addEventListener('change',async e=>{ if(e.target.id!=='f-file') return; const f=e.target.files[0]; if(!f) return; try{ UI.form.paste=await f.text(); }catch(x){ UI.form.paste=''; } e.target.value=''; ACT.restore(); });
// steppers: tap once, or hold to repeat
let holdT; const stopHold=()=>{ clearTimeout(holdT); clearInterval(holdT); };
document.addEventListener('pointerdown',e=>{ const b=e.target.closest('[data-step]'); if(!b) return; e.preventDefault(); const [to,k,st]=b.dataset.step.split('|'), o=UI[to]=UI[to]||{};
  const go1=()=>{ const i=$('#'+to[0]+'-'+k), m=NUMS[k], old=numOf(k,i&&i.value||o[k]), v=old==null&&m&&m.def()?m.def():(old||0)+ +st; o[k]=Math.max(m?m.min:0,Math.round(v*100)/100); if(i){ i.value=trim(o[k]); right(i); } }; // an empty field starts from your last number
  go1(); buzz(); stopHold(); holdT=setTimeout(()=>{ holdT=setInterval(go1,75); },420); });
for(const ev of ['pointerup','pointercancel','blur']) window.addEventListener(ev,stopHold);
document.addEventListener('keydown',e=>{ const b=e.target.closest&&e.target.closest('[data-step]'); if(b&&(e.key==='Enter'||e.key===' ')){ e.preventDefault(); b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); stopHold(); } });
// swipe the week, and pull a panel down to close it: from its top edge, or anywhere once you are at the top of its text
document.addEventListener('pointerdown',e=>{ const w=e.target.closest('.week'); if(!w) return; const x0=e.clientX, y0=e.clientY, t0=Date.now(); let on=false;
  const move=u=>{ const dx=u.clientX-x0; if(!on&&Math.abs(dx)>8&&Math.abs(dx)>1.6*Math.abs(u.clientY-y0)){ on=true; w.classList.add('drag'); } if(on) w.style.setProperty('--dx',dx*.6+'px'); };
  const end=u=>{ removeEventListener('pointermove',move); removeEventListener('pointerup',end); removeEventListener('pointercancel',end); w.classList.remove('drag'); w.style.removeProperty('--dx'); if(!on) return; swiped=Date.now();
    const dx=u.clientX-x0, far=Math.abs(dx); if(u.type==='pointerup'&&(far>44||far>18&&far/(Date.now()-t0)>.25)){ buzz(); ACT.date([addDays(UI.date,dx<0?7:-7)]); } };
  addEventListener('pointermove',move); addEventListener('pointerup',end); addEventListener('pointercancel',end); });
let pull=null;
const pullTo = y => { const dy=Math.max(0,y-pull.y); pull.dy=dy; pull.s.style.transition='none'; pull.s.style.transform=`translateY(${dy}px)`; };
const pullEnd = () => { if(!pull) return; const {s,dy=0,t}=pull; pull=null; s.style.transition=s.style.transform=''; if(dy>130||(dy>36&&dy/(Date.now()-t)>.55)) closeSheet(); };
document.addEventListener('pointerdown',e=>{ const g=e.target.closest('.grab'); if(!g||e.target.closest('button')) return; pull={s:g.parentNode,y:e.clientY,t:Date.now()}; g.setPointerCapture(e.pointerId); const mv=v=>pull&&pullTo(v.clientY); g.addEventListener('pointermove',mv); const end=()=>{ g.removeEventListener('pointermove',mv); pullEnd(); }; g.addEventListener('pointerup',end,{once:true}); g.addEventListener('pointercancel',end,{once:true}); });
let touchY=null;
document.addEventListener('touchstart',e=>{ const b=e.target.closest&&e.target.closest('#layer .body'); touchY=b&&b.scrollTop<=0&&e.touches.length===1&&!e.target.closest('input,textarea,select,[data-step],.chart')?{y:e.touches[0].clientY,s:b.parentNode,b}:null; },{passive:true});
document.addEventListener('touchmove',e=>{ if(pull&&touchY){ e.preventDefault(); pullTo(e.touches[0].clientY); return; } if(!touchY) return; const dy=e.touches[0].clientY-touchY.y; if(dy>6&&touchY.b.scrollTop<=0&&e.cancelable){ e.preventDefault(); pull={s:touchY.s,y:e.touches[0].clientY,t:Date.now()}; } else if(dy<-4) touchY=null; },{passive:false});
for(const ev of ['touchend','touchcancel']) document.addEventListener(ev,()=>{ if(touchY){ touchY=null; pullEnd(); } });
// the iPhone keyboard covers the bottom of the page, so lift the panel and the messages above it
if(window.visualViewport){ const lift=()=>{ const v=visualViewport, k=Math.round(document.documentElement.clientHeight-v.height-v.offsetTop); document.documentElement.style.setProperty('--kb',(v.scale<1.05&&k>80?k:0)+'px'); }; visualViewport.addEventListener('resize',lift); visualViewport.addEventListener('scroll',lift); }

/* ---------- first opening: the Home Screen first, because an app there keeps its own data, then three numbers */
const BODY = [['weight','Weight','kg','In the morning, before breakfast',40,140],['height','Height','cm','',140,210],['bf','Body fat','%','Your best guess is fine',4,40]];
const installed = () => !!navigator.standalone||matchMedia('(display-mode:standalone)').matches;
const inSafari = () => /iPhone|iPad|iPod/.test(navigator.userAgent)&&!installed();
const hello = () => window.claude&&store.state==='wait'&&store.hint!=='slow'?'wait' : !window.claude&&inSafari()&&!UI.here?'add' : 'setup';
const TABLE = `<div class="table" aria-hidden="true">${[['push',-52,-46,176],['salmonPotato',112,-58,196],['skyrBowl',286,10,168],['chickenRice',-34,122,164],['prawnRice',150,132,150]].map(([p,x,y,w])=>pic(p).replace('<svg ',`<svg style="left:calc(50% - 197px + ${x}px);top:${y}px;width:${w}px;height:${w}px" `)).join('')}</div>`;
const HELLO = {
  wait:()=>`<div class="hello" style="padding-top:40vh"><p>${store.hint?'Looking for your data':''}</p></div>`,
  add:()=>TABLE+`<div class="hello"><h1>Put Forma on your Home Screen</h1><p>It then opens like any other app, full screen and without internet.</p></div>
    ${steps([`Tap <span class="key">${ico('share')}</span> Share. If you don't see it, first tap <span class="key">${ico('lines')}</span> next to the web address, or <span class="key">${ico('dots')}</span> at the bottom.`,'Tap "View More", then "Add to Home Screen". On older iPhones, just scroll down to it.','Leave "Open as Web App" on and tap Add.','Close Safari and open Forma from its new icon.'])}
    <button class="btn soft" data-a="here" style="margin-top:24px">Use it in Safari instead</button>`,
  setup:()=>TABLE+`<div class="hello"><h1>Welcome to Forma</h1><p>Three numbers set your calories, protein and targets. ${window.claude?'Only you can see them.':'They stay on this phone.'}</p></div>
    ${store.hint==='slow'?note('review','Your saved data is not here yet','You can start now. Earlier entries appear as soon as the connection is back.'):''}
    <section class="card flush">${BODY.map(([k,n,u,s])=>`<label class="field"><span>${n}, ${u}${s?`<small>${s}</small>`:''}</span><input id="f-${k}" data-in="form|${k}" inputmode="decimal" autocomplete="off" placeholder="${u}" value="${esc(UI.form[k]||'')}"></label>`).join('')}</section>
    <button class="btn" data-a="setup">Create my plan</button><button class="btn soft" data-a="sheet|restore">I have a backup</button><p class="foot" style="text-align:center">You can change these later in Settings.</p>`
};

/* ---------- the frame */
const TABS = [['today','Today'],['train','Train'],['eat','Eat'],['profile','Profile']];
const PARTS = {eat:['menu','shop','cook'],profile:['size','report','plan']}, part = () => UI.tab==='eat'?UI.eat:UI.tab==='profile'?UI.me:'';
function render(top){
  const v=$('#view'), ok=hasBody(S), T=$('#tabs'); T.hidden=$('#bar').hidden=!ok;
  if(!ok){ const k=hello()+store.hint; if(top||v.dataset.hello!==k){ v.dataset.hello=k; delete v.dataset.tab; v.innerHTML=`<div class="page enter">${HELLO[hello()]()}</div>`; v.scrollTop=0; onScroll(); } return; }
  delete v.dataset.hello; const h=VIEWS[UI.tab]();
  if(top||v.dataset.tab!==UI.tab){ v.dataset.tab=UI.tab; v.innerHTML=`<div class="page enter">${h}</div>`; v.scrollTop=0; T.classList.remove('mini'); }
  else { const p=$('.page',v), [d,e]=v.dataset.at.split('|'), L=PARTS[UI.tab], mon=x=>addDays(x,-dow(x)), list=L?L.indexOf(part())-L.indexOf(e):0, dir=list||(UI.date>d?1:UI.date<d?-1:0);
    put(p,h,dir); if(dir) sideways(p,Math.sign(dir),list?'h1,.head,.top':'.head,h1,.under,.cols,.week',mon(d)!==mon(UI.date)&&$('.week',p)); }
  v.dataset.at=UI.date+'|'+part();
  put(T,`<div class="dock">${TABS.map(([k,n])=>`<button data-a="tab|${k}" ${k===UI.tab?'aria-current="page"':''}>${k==='today'?ico(k).replace('></text>',`>${new Date().getDate()}</text>`):ico(k)}<span>${n}</span></button>`).join('')}</div>`); T.style.setProperty('--n',TABS.findIndex(t=>t[0]===UI.tab));
  $('#bar span').textContent=($('h1 [aria-pressed=true]',v)||$('h1',v)).textContent; onScroll(); drawCharts(v);
  try{ sessionStorage.setItem('forma-ui',JSON.stringify({tab:UI.tab,eat:UI.eat,me:UI.me})); }catch(e){}
}
const softRender = () => { if(!PL()) render(); };
let lastY=0; const onScroll = () => { const v=$('#view'), y=Math.max(0,Math.min(v.scrollTop,v.scrollHeight-v.clientHeight)); v.classList.toggle('scrolled',y>44); if(Math.abs(y-lastY)>6||y<30){ $('#tabs').classList.toggle('mini',y>lastY&&y>90); lastY=y; } }; // the bar gets small while you read
$('#view').addEventListener('scroll',onScroll,{passive:true});
let rw=innerWidth; addEventListener('resize',()=>{ if(innerWidth!==rw){ rw=innerWidth; drawCharts(); } });
const wakeUp = () => { if(UI.seen!==today()){ UI.seen=UI.date=today(); UI.now={}; loadS(); if(!PL()) render(true); } else if(UI.tab==='today'&&!UI.sheet&&!PL()&&hasBody(S)) render(); };
document.addEventListener('visibilitychange',()=>{ if(document.hidden) return; if(PL()) awake(); wakeUp(); });
setInterval(()=>{ if(!document.hidden) wakeUp(); },30000); // the page keeps up with the clock

function boot(st){
  store.load(); let u={}; try{ u=JSON.parse(sessionStorage.getItem('forma-ui'))||{}; }catch(e){}
  if(st&&st.tab) u={tab:st.tab,eat:st.eat,me:st.me,date:st.date||UI.date}; if(!VIEWS[u.tab]) delete u.tab; if(!PARTS.eat.includes(u.eat)) delete u.eat; if(!PARTS.profile.includes(u.me)) delete u.me; Object.assign(UI,u);
  render(true); if(st&&st.pl){ const d=st.pl.d; if(st.pl.demo||day(d).ses){ UI.pl={...st.pl,k:''}; UI.pf=st.pf||{}; drawPlayer(true); awake(); clearInterval(tickT); tickT=setInterval(tickRest,250); } }
  else if(st&&st.sheet&&SHEETS[st.sheet.name]){ UI.sheet=st.sheet; UI.form=st.form||{}; drawSheet('up'); }
  store.connect().catch(()=>{});
}
const hot = window.claude&&claude.hot;
if(hot&&hot.snapshot) hot.snapshot(()=>({tab:UI.tab,eat:UI.eat,me:UI.me,date:UI.date,sheet:UI.sheet&&{name:UI.sheet.name,args:UI.sheet.args},form:UI.form,pl:UI.pl,pf:UI.pf}));
if(hot&&hot.ready) hot.ready(boot); else boot(hot&&hot.data);

// offline support when Forma runs on its own web address
if(!window.claude&&'serviceWorker' in navigator&&(location.protocol==='https:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname))){
  navigator.serviceWorker.register('sw.js').catch(()=>{}); try{ navigator.storage&&navigator.storage.persist&&navigator.storage.persist(); }catch(e){}
}
