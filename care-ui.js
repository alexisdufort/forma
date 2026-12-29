/* Forma, skin care and grooming: the screens. ui.js puts them into the app as one tab with its panels and actions.
   Nothing here runs before ui.js is loaded, so it can use everything from there */

/* ---------- saving: the settings in one record, the products in another, and what you do in the record of the day */
const cDays = () => daysWith(x=>x.care), cLog = () => careLog(cDays(),day);
const setC = fn => { const x=clone(DB.care||{}); delete x.u; delete x.b; fn(x); store.put('care',x); };
const setX = (d,fn) => setDay(d,x=>{ x.care=x.care||{}; fn(x.care,x); });
const careInit = () => { if(!hasBody(S)||C.start) return; const d=today(), m=clockNow(); setC(x=>{ x.start=d; }); const T=careTimes(S,d,day(d)).t, late=routinesOn(d).filter(r=>T[r.id]<m-120); if(late.length) setX(d,c=>{ c.skip=c.skip||{}; for(const r of late) c.skip[r.id]=2; }); }; // what was already over on the first day does not count
const goodIds = () => [...new Set([...Object.keys(CARE_GOODS),...Object.keys((DB['care-items']||{}).items||{})])].filter(k=>!good(k).gone);
const good = id => ({cat:'other',cur:C.cur,...(CARE_GOODS[id]||{}),...(((DB['care-items']||{}).items||{})[id]||{}),id});
const goods = () => goodIds().map(good);
const setGoods = fn => { const x=clone(DB['care-items']||{}); delete x.u; delete x.b; x.items=x.items||{}; x.list=x.list||{}; fn(x); store.put('care-items',x); };
const setGood = (id,o) => setGoods(x=>{ x.items[id]={...(x.items[id]||{}),...o}; });
const stock = p => stockOf(p,today(),cDays(),day);
const newId = p => p+Date.now().toString(36);
const careTick = (id,d,on) => setX(d,c=>{ c.t=c.t||{}; c.t[id]=on?1:0; });
const pct = v => v==null?null:Math.round(v*100);
const back30 = n => [...Array(n)].map((_,i)=>addDays(today(),-i));
const cBook = n => careBook(addDays(today(),-n),today(),day,cLog(),today());
const money = (v,cur) => v.toLocaleString('en-GB',{minimumFractionDigits:v%1&&v<1000?2:0,maximumFractionDigits:v<1000?2:0})+(cur==='EUR'?' €':' zł');
const when = d => { const n=diffDays(today(),d); return n===0?'today':n===1?'tomorrow':n===-1?'yesterday':n>1&&n<7?'on '+dayName(d):'on '+shortDate(d); };
const inDays = n => n<=0?'now':n===1?'tomorrow':n<14?'in '+n+' days':n<60?'in '+Math.round(n/7)+' weeks':'in '+Math.round(n/30)+' months';

/* ---------- small pieces for the forms. data-cv says what a field changes, see careSet */
const fld = (n,h,s='',cls='') => `<label class="field ${cls}"><span>${n}${s?`<small>${s}</small>`:''}</span>${h}</label>`;
const inp = (p,v,type='text',x='') => `<input type="${type}" data-cv="${p}" value="${esc(v??'')}" ${x}>`;
const sel = (p,v,o) => `<select data-cv="${p}">${o.map(([k,n])=>`<option value="${k}" ${String(k)===String(v)?'selected':''}>${n}</option>`).join('')}</select>`;
const sw1 = (n,p,on,s='') => `<div class="field"><span>${n}${s?`<small>${s}</small>`:''}</span><button class="sw" role="switch" aria-checked="${!!on}" aria-label="${esc(n)}" data-a="cset|${p}|${on?0:1}"></button></div>`;
const flush = h => `<section class="card flush">${h}</section>`;
const DAY7 = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const days7 = (p,on) => `<div class="d7">${DAYS.map((n,i)=>`<button aria-pressed="${on.includes(i)}" aria-label="${DAY7[i]}" data-a="cday|${p}|${i}">${n}</button>`).join('')}</div>`;
const chips = (p,o,v,many) => `<div class="chips left">${o.map(([k,n])=>`<button aria-pressed="${many?v.includes(k):v===k}" data-a="${many?'cpick':'cset'}|${p}|${esc(k)}">${n}</button>`).join('')}</div>`;
const scale = (s,v) => `<div class="score ${v==null?'none':''}" data-k="sc-${s.id}"><p>${s.n}<b>${v??''}</b></p><input type="range" min="1" max="10" step="1" value="${v??5}" data-score="${s.id}" style="--v:${((v??5)-1)/9*100}%" aria-label="${esc(s.n)}, from 1, ${s.a}, to 10, ${s.b}"><div><small>${s.a}</small><small>${s.b}</small></div></div>`;
const level = (v,low) => `<span class="lvl ${low?'low':''}"><i style="width:${Math.max(3,v)}%"></i></span>`;
const freqOf = f => (FREQ.find(q=>q[0]===f)||[,'Every day'])[1];
const goodPic = (p,cls='') => { const own=Pics.of('prod').filter(q=>q.ref===p.id).pop(); return own?shotImg(own.id,'pic photo1 '+cls):pic((CATS[p.cat]||CATS.other)[1],cls); };
const pin6 = (job,say) => `<label class="pin6"><p aria-live="polite">${say}</p><input type="text" inputmode="numeric" autocomplete="off" maxlength="6" data-pin="${job}" aria-label="${say}"><span aria-hidden="true">${'<i></i>'.repeat(6)}</span></label>`;
const stars = (p,v) => `<div class="stars">${[1,2,3,4,5].map(i=>`<button data-a="cstar|${p}|${i}" aria-label="${many(i,'star')}" class="${i<=(v||0)?'on':''}">${ico('star')}</button>`).join('')}</div>`;

/* ---------- today: one thing on the big tile, the rest in numbers.
   It is the last one that is up and still open. A routine lets go three hours before the next one, so nobody is asked for the morning care at night */
function careNow(d,x,log,T){
  const m=clockNow(), G=['month','week'].map(id=>({...groupOn(id,d,x,log),grp:1,r:{n:CARE_SAY[id],p:id==='week'?'scissors':'photo'}})).filter(o=>dow(d)===C.rem.day&&o.need&&(o.id==='week'||o.all.some(q=>q.late===0)));
  const R=[...routinesOn(d).map(r=>routineOn(r.id,d,x,log)).filter(o=>o.all.length),...G].sort((a,b)=>T.t[a.id]-T.t[b.id]), up=R.filter(o=>T.t[o.id]<=m+60), top=up.length?T.t[up[up.length-1].id]:0, open=o=>!o.done&&!o.skip;
  return {now:up.filter(o=>open(o)&&(o.grp||top-T.t[o.id]<=180)).pop()||R.find(o=>open(o)&&T.t[o.id]>m+60),all:R.every(o=>!open(o))};
}
function careTile(o,d,T){
  const m=clockNow(), at=T.t[o.id], soon=at<=m+15, n=o.need-o.got, c=o.grp?'cgroup':'croutine';
  return `<section class="now care1 ${soon?'is':''} ${o.id==='pm'?'night':''}" data-k="cnow-${o.id}" data-a="sheet|${c}|${o.id}">${pic(o.r.p||'cream','whole')}<p class="lbl">${!soon?'Next at '+toHM(at):m-at>180?'Still open':'Now'}</p><h2>${esc(o.r.n)}${CARE_ROUTINES[o.id]?' care':''}</h2><p>${o.begun||o.grp&&o.got?`${o.got} of ${o.need} done`:o.grp?many(n,'small task'):`${o.r.min||5} minutes, ${many(n,'step')}`}</p><div class="btns lean"><button class="btn" data-a="caredone|${o.id}|${d}">All done</button></div></section>`;
}
const nextWeekly = (d,log) => { const n=tasks().filter(t=>slotOf(t)==='week'&&t.on).map(t=>taskOn(t,d,log).on).filter(z=>z&&z>d).sort()[0]; return n?dayName(n):'Nothing planned'; };
const ringOf = (o,c,ic) => tile('q'+(CARE_ROUTINES[o.id]?'':' own1'),'c-'+(o?o.id:c),`sheet|croutine|${o.id}`,rg(c,o.need?o.got/o.need:0,o.done?'check':ic)+lab(esc(o.r.n))+(o.skip?nam(o.skip===2?'From tomorrow':'Skipped'):val(o.got,'of '+o.need)));
function careNote(d,log){ // one at a time, the most useful first
  const x=day(d), y=addDays(d,-1), N=(...a)=>note(...a), B=cBook(30), t=today();
  for(const a of ACTIVES){ const q=C.ac[a.id]; if(!q||!q.on||!(q.start<=t)) continue; const o=tolerance(a.id,cDays(),day,t); if(o.stop&&!(q.pause&&t<q.pause)) return N('mirror',a.n+' irritates your skin','Pause it for a week. Tap to see what helps.','sheet|cactive|'+a.id); if(o.warn&&!(q.pause&&t<q.pause)) return N('mirror',a.n+': go easy','Two dry or red days in two weeks.','sheet|cactive|'+a.id); }
  if(sunNext(Date.now())!=null) return '';
  const old=calOld(); if(old.length) return N('review','Your calendar has the old time',old.length===1?`${old[0].n}: now ${toHM(old[0].t)}. Tap to update it.`:'Tap to update your alerts.','sheet|creminders');
  const low=goods().map(p=>({p,s:stock(p)})).filter(q=>q.s.low&&!q.p.spare&&!((DB['care-items']||{}).list||{})['p-'+q.p.id]); if(low.length) return N('bagc',low.length===1?esc(low[0].p.n)+(low[0].s.gone?' needs replacing':' is running low'):low.length+' products are running low',low.length===1?'It is on your shopping list.':'They are on your shopping list.','sheet|cshop');
  if(!Object.keys(C.ac).some(k=>C.ac[k].on)&&steady(B,t)&&!(C.seen.rev&&diffDays(C.seen.rev,t)<28)) return N('serum','Four steady weeks','You could look at active ingredients now. Only if you want to.','sheet|cactives');
  if(checkDue(t)) return N('mirror','How is your skin?',C.check==='day'?'Ten sliders, half a minute.':'Your weekly check-in, half a minute.','sheet|ccheck');
  if(!C.cal&&!C.seen.rem&&!window.claude) return N('review','Get a reminder at the right time','Two taps, and your iPhone rings even when Forma is closed.','sheet|creminders');
  if(!C.pro.skin) return N('mirror','Find out your skin type','It takes a minute after washing your face.','sheet|cskin');
  return '';
}
/* Every day, or once a week from the weekly day on */
const checkDue = t => { if(C.check==='off'||careX(day(t)).q||!careOn(t)) return false; if(C.check==='day') return true; const l=skinSeries('ov').pop(), w=addDays(t,-((dow(t)-C.rem.day+7)%7)); return w>=C.start&&(!l||l.d<w); };
const CARE = {
  today(){
    const d=today(), x=day(d), log=cLog(), T=careTimes(S,d,x), R=routinesOn(d).map(r=>routineOn(r.id,d,x,log)).filter(o=>o.all.length).sort((a,b)=>T.t[a.id]-T.t[b.id]), {now,all}=careNow(d,x,log,T);
    const am=R.find(o=>o.id==='am'), pm=R.find(o=>o.id==='pm'), own=R.filter(o=>o.id!=='am'&&o.id!=='pm'), W=groupOn('week',d,x,log), M=groupOn('month',d,x,log), q=careX(x).q, last=lastSkin(), sun=C.sun, nx=sunNext(Date.now()), low=goods().filter(p=>stock(p).low&&!p.spare).length, r7=rateOf(cBook(7),back30(7));
    const tomorrow=careTimes(S,addDays(d,1),day(addDays(d,1))).t.am;
    return head('Skin & Grooming','',`<button class="round" data-a="care|settings" aria-label="Settings">${ico('tune')}</button>`)+grid(
      now?careTile(now,d,T):`<section class="now night care1" data-k="cnow-end">${pic('pmset','whole')}<p class="lbl">${all?'All done':'Day over'}</p><h2>That was it for today</h2><p>${tomorrow!=null?'Morning care tomorrow at '+toHM(tomorrow)+'.':''}</p></section>`,
      careX(x).after&&!careX(x).awDone?note('shower','After your workout','Shower, wash your face, clean clothes.','sheet|cafter'):careNote(d,log),
      nx!=null?`<div class="t wide slim pc sun1" data-k="c-sun"><button class="t-m" data-a="sheet|csun">${pic('spf')}${lab(nx<=Date.now()?'Time for sunscreen again':'Outside. Sunscreen again at')}${nam(nx<=Date.now()?'Now':toHM(new Date(nx).getHours()*60+new Date(nx).getMinutes()))}</button><button class="add due" data-a="sunagain" aria-label="Applied again">${ico('check')}</button></div>`:'',
      am?ringOf(am,'supp','sun'):'',pm?ringOf(pm,'rest','moon'):'',...own.map(o=>ringOf(o,'body','care')),
      tile('q','c-week','sheet|cgroup|week',(W.need?rg('body',W.got/W.need,W.done?'check':''):pic('scissors'))+lab('Weekly grooming')+(W.need?val(W.got,'of '+W.need):nam(nextWeekly(d,log)))),
      tile('q','c-check','sheet|ccheck',(last&&last.pts.length>1?trend(last.pts.slice(-12),'food'):pic('mirror'))+lab(q?'Checked today':checkDue(d)?'Due today':'How is your skin?')+(last?val(last.v,'of 10'):nam(q?'Done':'Check in'))),
      M.all.length?tile('half','c-month','sheet|cgroup|month',pic('photo')+lab(M.need?`${M.got} of ${M.need}`:'')+nam('Monthly review')):tile('half','c-photos','sheet|cphotos',pic('photo')+lab('Private')+nam('Photos')),
      tile('half','c-eyes','sheet|ceyes',pic('eye')+lab(last&&last.dc!=null?'Dark circles '+last.dc:'Dark circles')+nam('Under-eyes')),
      tile('half','c-routines','care|routines',pic('amset')+lab(many(tasks().filter(t=>t.on).length,'task'))+nam('My Routines')),
      tile('half','c-products','care|products',pic('cream')+lab(low?low+' low':many(goodIds().length,'item'))+nam('My Products')),
      tile('half','c-progress','care|progress',pic('review')+lab(r7==null||diffDays(C.start||d,d)<2?'Just started':'7 days: '+pct(r7)+'%')+nam('Progress')),
      C.pro.level==='Advanced'?tile('half','c-act','sheet|cactives',pic('serum')+lab('Optional')+nam('Actives')):nx==null?tile('half','c-out','sheet|csun',pic('spf')+lab('Outside long?')+nam('Sunscreen')):tile('half','c-act','sheet|cactives',pic('serum')+lab('Optional')+nam('Actives')));
  },
  routines(){
    const R=routineIds().map(routine), all=tasks(), on=Object.keys(C.ac).filter(k=>C.ac[k].on).length;
    const at=r=>r.on?toHM(usual(r)):'Off';
    return careHead('My Routines')+grid(...R.map(r=>tile('half'+(r.on?'':' was'),'rt-'+r.id,'sheet|credit|'+r.id,pic(r.p||'cream')+lab(at(r))+nam(esc(r.n)))),
      tile('half','rt-after','sheet|cafter',pic('shower')+lab(C.rem.after?'After training':'Off')+nam('After a workout')),
      tile('half','rt-act','sheet|cactives',pic('serum')+lab(on?on+' in use':'All off')+nam('Active ingredients')),
      tile('half','rt-eyes','sheet|ceyes',pic('eye')+lab('Gentle care')+nam('Under-eyes')))+
      `<button class="btn soft" data-a="cnew|r">${ico('plus')}Add a routine</button>`+
      FREQ.map(([f,n])=>{ const a=all.filter(t=>t.f===f); return a.length?`<h2>${n}</h2>${clear(a.map(t=>row(esc(t.n),{s:[t.opt?'Optional':'',f==='d1'||f==='d2'||f==='d3'?(t.slot==='am'?'Morning':'Evening'):''].filter(Boolean).join(', '),r:t.on?'':'Off',a:'sheet|ctask|'+t.id})).join(''))}`:''; }).join('')+
      `<button class="btn soft" data-a="cnew|t">${ico('plus')}Add a task</button><p class="foot">Tap a task to change how often it comes back, or to switch it off. Optional ones never count against you.</p>`;
  },
  products(){
    const L=goods().map(p=>({p,s:stock(p)})).sort((a,b)=>(b.s.low-a.s.low)||(a.s.days??9e3)-(b.s.days??9e3)||(a.p.n<b.p.n?-1:1)), use=L.filter(q=>!q.p.off), old=L.filter(q=>q.p.off), month=today().slice(0,7), sp=spentIn(goods(),month,C.cur), shop=shopping().filter(q=>!q.got).length;
    return careHead('My Products')+grid(
      tile('half','p-shop','sheet|cshop',pic('bagc')+lab(shop?'To buy':'Nothing to buy')+nam(shop?many(shop,'product'):'Shopping list')),
      tile('half','p-spend','sheet|cspend',pic('review')+lab(dfmt(today(),{month:'long'}))+(sp?val(money(sp,C.cur)):nam('Spending'))))+
      box(use.map(goodRow).join('')||`<p class="lead" style="margin:14px">No products yet.</p>`,'goods')+
      `<button class="btn soft" data-a="cgood|new">${ico('plus')}Add a product</button>`+(old.length?`<h2>Not in use</h2>${box(old.map(goodRow).join(''),'goods')}`:'')+
      `<p class="foot">Forma works out what is left from the steps you tick. Add the date you opened a product to start the count.</p>`;
  },
  progress(){
    const t=today(), B=cBook(91), b=B[t], r=n=>rateOf(B,back30(n)), n0=diffDays(C.start||t,t)+1, st=streakOf(B,t), days=back30(7), am=partOf(B,days,'am'), pm=partOf(B,days,'pm'), log=cLog(), W=groupOn('week',t,day(t),log), last=lastSkin(), pics=Pics.mine(), shots=SHOTS.map(s=>Pics.of(s.id).pop()).filter(Boolean), P=patterns(cDays(),day,S,B), ends=goods().filter(p=>!p.off).map(p=>({p,s:stock(p)})).filter(q=>q.s.end).sort((a,b)=>a.s.end<b.s.end?-1:1).slice(0,3), sp=spentIn(goods(),t.slice(0,7),C.cur);
    const R=n=>{ const v=r(n); return `<div class="t"><span class="t-m">${v==null||n0<n/3?nam('Too early'):val(pct(v),'%')}${lab(n+' days')}</span></div>`; }, nx=careNext(t);
    return careHead('Progress')+`<h2 class="first">What you do</h2>`+grid(
      `<div class="t wide score1" data-k="g-score"><div class="t-m">${rg('food',b&&b.need?b.got/b.need:0)}${lab('Today')}${val(b&&b.need?pct(b.got/b.need):0,'%')}<span class="s1">${b?`${b.got} of ${b.need} planned steps`:''}</span></div></div>`,
      tile('q','g-am','sheet|croutine|am',rg('supp',am.n?am.g/am.n:0,'sun')+lab('Mornings')+val(am.g,'of '+many(am.n,'day'))),tile('q','g-pm','sheet|croutine|pm',rg('rest',pm.n?pm.g/pm.n:0,'moon')+lab('Evenings')+val(pm.g,'of '+many(pm.n,'day'))))+
      `<div class="g3 trio">${R(7)}${R(30)}${R(90)}</div>`+grid(
      `<div class="t low1" data-k="g-st"><span class="t-m">${val(st,st===1?'day':'days')}${lab('In a row')}</span></div>`,tile('low1','g-week','sheet|cgroup|week',(W.need?val(W.got+' of '+W.need):nam(nextWeekly(t,log)))+lab('Weekly grooming')),
      nx?tile('wide slim','g-next',nx.a,lab(nx.w)+nam(nx.n)+go):'')+
      `<p class="foot">Only planned steps count. Optional ones, things you switched off and skipped days do not.</p>`+
      `<h2>How your skin feels</h2>`+(last?grid(
        `<div class="t wide wt" data-k="g-skin"><button class="t-m" data-a="sheet|cskinlog">${lab('Overall, your own score')}${val(last.v,'of 10')}<span class="chart mini" data-chart="cs|ov" style="height:84px"></span></button></div>`,
        ...['hy','te','br','dc','re','oi'].map(k=>{ const s=SKIN.find(q=>q.id===k), a=skinSeries(k), v=a[a.length-1]; return v?tile('sm sc','g-'+k,'sheet|cskinlog|'+k,(trend(a.slice(-12).map(p=>p.v))||'')+lab(s.n)+val(v.v,'of 10')):''; })):lead('Your first check-in takes half a minute.'))+
      `<button class="btn soft" data-a="sheet|ccheck">${careX(day(t)).q?'Change today\'s check-in':'Check in now'}</button><p class="foot">Being regular and having healthy skin are two different things. One is what you do, the other is what you see and feel.</p>`+
      `<h2>What goes together</h2>`+(P.list.length?card(P.list.slice(0,3).map(patternLine).join('')+`<p class="foot" style="margin:12px 0 0">Patterns in your own notes. They moved together, but one need not cause the other, and it is not a diagnosis.</p>`):lead(P.n<10?`After about 10 check-ins, Forma compares your skin with your sleep, water, stress and more. You have ${P.n}.`:'Nothing stands out so far.'))+
      `<h2>Photos</h2>`+(shots.length?photoStrip(shots):lead('Four photos once a month, in the same light. They stay on this phone.'))+`<button class="btn soft" data-a="sheet|cphotos">${pics.length?'All photos':'Take the first ones'}</button>`+
      `<h2>Coming up</h2>`+clear(ends.map(({p,s})=>row(esc(p.n),{s:s.why+' '+when(s.end),r:s.low?tag('Soon','warn'):inDays(s.days),a:'sheet|citem|'+p.id})).join('')+row('Spent in '+dfmt(t,{month:'long'}),{r:`<b>${money(sp,C.cur)}</b>`,a:'sheet|cspend'}));
  },
  settings(){
    const p=C.pro, L=k=>(CARE_PRO.more.find(q=>q[0]===k)||[,k])[1];
    return careHead('Settings')+`<h2 class="first">You</h2>`+clear(row('Your skin profile',{s:[p.age?p.age+' years':'',p.skin||'Skin type: find out',p.sens||'Sensitivity: find out'].filter(Boolean).join(', '),p:'mirror',a:'sheet|cpro'}))+
      `<h2>Reminders</h2>`+clear(row('Reminders and times',{s:C.rem.on?['am','pm'].map(routine).filter(r=>r.on).map(r=>toHM(usual(r))).join(' and ')||'On':'Off',a:'sheet|creminders'})+row('Sunscreen when you are outside',{s:'Every '+C.rem.sunEvery/60+' hours, only while you are out',a:'sheet|csun'}))+
      `<h2>In the app</h2>`+flush(sw1('Show in your day','C.rem.day1',C.rem.day1!==0,'Routines appear on the Today page')+sw1('Remind me after a workout','C.rem.after',C.rem.after)+sw1('Fit the evening to your day','C.rem.adapt',C.rem.adapt,'After a late workout or a short night')+fld('Check-in',sel('C.check',C.check,[['day','Every day'],['week','Every week'],['off','Only when I want']])))+
      `<h2>Products</h2>`+flush(fld('Currency',sel('C.cur',C.cur,[['PLN','zł'],['EUR','€']]))+fld('1 € in złoty',inp('C.rate',C.rate,'text','inputmode="decimal"'),'For adding up both')+fld('Warn me before it runs out',sel('C.low',C.low,[[7,'1 week'],[14,'2 weeks'],[30,'1 month']])))+
      `<h2>Privacy</h2>`+clear(row('Lock your photos',{s:Pics.lock?'On. They are encrypted with your code':'Off',a:'sheet|ccode'})+row('Export all photos',{r:String(Pics.mine().length),a:'cexport'})+row('Delete all photos',{a:'sheet|cwipe'}))+
      `<p class="foot">Photos stay in this phone. Forma never sends them anywhere, also not to an AI. They are not part of the backup file, so export them if you change phones.</p>`+
      `<h2>Good to know</h2>`+clear(['use','irr','doc','why'].map(k=>row(CARE_READ[k][0],{a:'sheet|cread|'+k})).join(''));
  }
};
const careHead = t => `<div class="head sub"><button class="round" data-a="care|today" aria-label="Back">${ico('left')}</button><h1>${t}</h1></div>`;
/* ---------- numbers behind the tiles */
const skinSeries = k => cDays().filter(d=>(careX(day(d)).q||{})[k]!=null).map(d=>({d,v:careX(day(d)).q[k]}));
const lastSkin = () => { const a=skinSeries('ov'); if(!a.length) return null; const dc=skinSeries('dc').pop(); return {v:a[a.length-1].v,d:a[a.length-1].d,pts:a.map(p=>p.v),dc:dc&&dc.v}; };
const patternLine = p => `<div class="pat"><b>${p.n}: ${p.a.toFixed(1)}</b> ${p.yes}, <b>${p.b.toFixed(1)}</b> ${p.no}. <small>${p.na} and ${p.nb} days</small></div>`;
function careNext(d){ // the next thing on the clock
  const now=Date.now(), log=cLog(); for(let i=0;i<8;i++){ const q=addDays(d,i), r=remindersOn(S,q,day(q),log).find(z=>z.at>now&&z.id!=='after'); if(r){ const t=toHM(new Date(r.at).getHours()*60+new Date(r.at).getMinutes()); return {n:r.n,w:(i===0?'Next, ':i===1?'Tomorrow, ':dayName(q)+', ')+t,a:r.id==='week'||r.id==='month'?'sheet|cgroup|'+r.id:'sheet|croutine|'+r.id}; } } return null;
}
const goodRow = ({p,s}) => `<div class="it" data-k="gd-${p.id}"><button class="it-m" data-a="sheet|citem|${p.id}">${goodPic(p)}<span class="row-b"><b>${esc(p.n)}</b><small>${esc([p.brand,s.end?(s.low?s.why.toLowerCase()+' '+inDays(s.days):s.left!=null?s.left+'% left':''):p.opened?'':'Not opened yet'].filter(Boolean).join(', '))}</small>${s.left!=null?level(s.left,s.low):''}</span>${go}</button></div>`;
const shopping = () => { const L=(DB['care-items']||{}).list||{}, auto=goods().filter(p=>!p.off&&!p.spare).map(p=>({p,s:stock(p)})).filter(q=>q.s.low).map(({p,s})=>({id:'p-'+p.id,p,n:p.n,s:[p.brand,s.why.toLowerCase()+' '+inDays(s.days)].filter(Boolean).join(', '),got:!!(L['p-'+p.id]||{}).got})), own=Object.entries(L).filter(([k,v])=>v&&!v.gone&&k[0]!=='p').map(([k,v])=>({id:k,n:v.n,s:'',got:!!v.got})); return [...auto,...own]; };
const photoStrip = a => `<div class="strip">${a.map(p=>`<button data-a="${Pics.closed()?'sheet|cunlock':'sheet|cphoto|'+p.id}">${Pics.closed()?`<span class="shut">${ico('lock')}</span>`:shotImg(p.id,'',SHOTS.find(s=>s.id===p.k).n)}<small>${SHOTS.find(s=>s.id===p.k).n}</small></button>`).join('')}</div>`;

/* ---------- panels */
const careItem = (q,id,d,big) => { const own=q.act?'sheet|cactive|'+q.act:q.task?(q.t.go?q.t.go:'sheet|ctask|'+q.id):`sheet|cstep|${id}|${q.id}|${d}`; return item({k:id+'-'+q.id,p:q.task?'':q.p,n:esc(q.n),s:[q.opt?'Optional':'',esc(q.s||'')].filter(Boolean).join('. '),done:q.done,open:own,chk:q.task?`ctick|${q.id}|${d}`:`cdo|${id}|${q.id}|${d}`},{nw:big}); };
const askTol = (d,y) => ACTIVES.filter(a=>C.ac[a.id]&&C.ac[a.id].on&&(((careX(day(y)).s||{}).pm||{})['ac-'+a.id]||((careX(day(y)).s||{}).am||{})['ac-'+a.id])&&(careX(day(d)).tol||{})[a.id]==null);
const CARE_SHEETS = {
  croutine([id,at]){
    const d=dayOf(at), x=day(d), o=routineOn(id,d,x,cLog()), T=careTimes(S,d,x), next=o.steps.find(s=>!s.done&&!s.opt), y=addDays(d,-1), ask=id==='am'&&d===today()?askTol(d,y):[], short=!!careX(x).short;
    return [esc(o.r.n)+(CARE_ROUTINES[id]?' care':''),
      `<p class="lead">${o.done?'Done.':`${short?2:o.r.min||5} minutes. ${o.got} of ${o.need} done.`}${T.why[id]&&d===today()&&!o.done?' '+T.why[id]+'.':''}</p>`+
      ask.map(a=>`<section class="card"><p style="margin:0 0 12px"><b>How did your skin take the ${a.n.toLowerCase()} last night?</b></p>${seg([['0','Fine'],['1','Dry, red'],['2','Stings']],null,'ctol|'+a.id)}</section>`).join('')+
      (id==='pm'?seg([['full','Full, 5 min'],['short','Short, 2 min']],short?'short':'full','cshort|'+d):'')+
      box(o.steps.map(q=>careItem(q,id,d,q===next)).join(''),'csteps')+(o.tasks.length?box('<h4>Grooming</h4>'+o.tasks.map(q=>careItem(q,id,d)).join('')):'')+
      `<div class="stick"><button class="btn ${o.done?'soft':''}" data-a="${o.done?'careundo':'caredone'}|${id}|${d}">${o.done?'Undo':'All done'}</button>${o.done?'':`<button class="quiet" data-a="cskip|${id}|${d}">${o.skip?'Skipped. Tap to take it back':'Skip today'}</button>`}</div>`,1,dayPick(d)]; },
  cstep([id,sid,at]){
    const d=at||today(), s=stepsOn(id,d,day(d)).find(q=>q.id===sid)||(routine(id).steps||[]).find(q=>q.id===sid); if(!s) return ['Step',lead('This step is no longer in your routine.')];
    const p=s.prod&&goodIds().includes(s.prod)?good(s.prod):null, on=!!((careX(day(d)).s||{})[id]||{})[sid];
    return [esc(s.n),`<div class="hero step1">${p?goodPic(p):pic(s.p||'cream')}${on?did('Done'):''}</div>`+flush((s.w?fact('Where',esc(s.w)):'')+(s.u?fact('How much',esc(s.u)):''))+(s.h?card(esc(s.h)):'')+(p?clear(row(esc(p.n),{s:esc(p.brand||''),a:'sheet|citem|'+p.id})):'')+clear(row('Change this step',{a:`sheet|cstepedit|${id}|${sid}`}))+
      `<div class="stick"><button class="btn ${on?'soft':''}" data-a="cdoclose|${id}|${sid}|${d}">${on?'Undo':'Done'}</button></div>`,1]; },
  cgroup([slot]){
    const d=today(), log=cLog(), o=groupOn(slot,d,day(d),log), ids=o.all.map(q=>q.id), rest=tasks().filter(t=>slotOf(t)===slot&&t.on&&!ids.includes(t.id)).map(t=>({t,on:taskOn(t,d,log).on})).filter(q=>q.on).sort((a,b)=>a.on<b.on?-1:1), today1=o.all.some(q=>!q.late);
    return [slot==='week'?'Weekly grooming':'Monthly review',(o.all.length?lead(o.done?'All done.':o.all.every(q=>q.late)?'Still open from '+dayName(addDays(d,-Math.min(...o.all.map(q=>q.late))))+'.':`${o.got} of ${o.need} done.`)+box(o.all.map(q=>careItem(q,slot,d)).join('')):lead('Nothing is due today.'))+
      (rest.length?`<h2>Next</h2>${box(rest.map(({t,on})=>item({k:'nx-'+t.id,n:esc(t.n),s:'',done:0,open:'sheet|ctask|'+t.id,chk:`ctick|${t.id}|${d}`},{r:`<em class="at">${shortDate(on)}</em>`})).join(''))}<p class="foot">Done early? Tick it, and it counts.</p>`:'')+
      (o.all.length&&!o.done?`<div class="stick"><button class="btn" data-a="caredone|${slot}|${d}">All done</button><button class="quiet" data-a="cskip|${slot}|${d}">${o.skip?'Skipped. Tap to take it back':'Skip this time'}</button></div>`:''),1]; },
  cafter(){ const d=today(), c=careX(day(d)), a=c.aw||{}, by=coveredBy(S,d,day(d)), T=careTimes(S,d,day(d));
    return ['After a workout',(by&&!routineOn(by,d,day(d),{}).done&&c.after?`<p class="lead">Your ${routine(by).n.toLowerCase()} routine at ${toHM(T.t[by])} comes right after, so you get one reminder for both.</p>`:lead('Wash your face soon after heavy sweating. Left on the skin, sweat can irritate it.'))+
      box(AFTER.map(([k,n,s])=>item({k:'aw-'+k,n,s,done:a[k],open:'caw|'+k,chk:'caw|'+k})).join(''))+flush(sw1('Remind me after a workout','C.rem.after',C.rem.after))+`<div class="stick"><button class="btn" data-a="cawdone">Done</button></div>`,1]; },
  ceyes(){
    const d=today(), x=day(d), q=careX(x).q||{}, P=patterns(cDays(),day,S,cBook(91)).list.filter(p=>['dc','pu','ed','ei','eh'].includes(p.s)), shots=Pics.of('eyes').slice(-4).reverse(), sl=lastOf('sl');
    return ['Under-eyes',`<div class="g3 trio">${EYES.slice(0,5).map(e=>{ const a=skinSeries(e.id), v=a[a.length-1]; return `<div class="t"><span class="t-m">${v?val(v.v):nam('–')}${lab(e.short||e.n)}</span></div>`; }).join('')}<div class="t"><span class="t-m">${sl?val(trim(sl.v),'h'):nam('–')}${lab('Sleep')}</span></div></div>`+
      `<button class="btn" data-a="sheet|ccheck|eyes">${careX(x).q&&q.ed!=null?'Change today\'s scores':'Score them today'}</button>`+
      `<h2>In your routine</h2>`+flush(sw1('Caffeine serum','C.eye.caf',C.eye.caf,'In the morning, optional')+sw1('Moisturise the eye contour','C.eye.eye',C.eye.eye,'In the evening')+sw1('Cool compress','C.eye.cool',C.eye.cool,'In the morning, when they are puffy'))+
      (P.length?`<h2>What goes together</h2>`+card(P.map(patternLine).join('')+'<p class="foot" style="margin:12px 0 0">Patterns in your own notes. They moved together, but one need not cause the other, and it is not a diagnosis.</p>'):'')+
      `<h2>Once a month</h2>`+(shots.length?photoStrip(shots):lead('A close-up in the same light shows more than the mirror.'))+`<button class="btn soft" data-a="ccam|eyes">Take a close-up</button>`+
      `<h2>Good to know</h2>`+card(list(EYE_FACTS))+(skinSeries('dc').length>1?`<h2>Dark circles</h2><div class="chart" data-chart="cs|dc" style="height:150px"></div>`:''),1]; },
  ccheck([part,at]){
    const d=dayOf(at), c=careX(day(d)), f=UI.form; if(!f.q){ const last=k=>{ const a=skinSeries(k).filter(p=>p.d<d); return a.length?a[a.length-1].v:null; }; f.q={}; for(const s of [...SKIN,...EYES]){ const v=(c.q||{})[s.id]??last(s.id); if(v!=null) f.q[s.id]=v; } f.h={...(c.h||{})}; f.note=c.note||''; f.sl=day(d).sl??''; }
    const eyes=part==='eyes', L=eyes?EYES:SKIN;
    return [eyes?'Under-eyes':'Your skin today',(Object.keys(f.q).length&&!c.q?lead('These are your last scores. Move what has changed.'):'')+box(L.map(s=>scale(s,f.q[s.id])).join(''),'scores')+
      `<button class="fold foldc" data-a="cfold|h" aria-expanded="${!!f.open}">What might play a role<small>Optional</small>${ico('down')}</button>`+(f.open?flush((eyes?'':scaleRow(f))+HABITS.map(h=>`<div class="field"><span>${h.n}<small>${h.u}</small></span><span class="mini2"><button data-a="chab|${h.id}|${-h.st}" aria-label="Less">${ico('minus')}</button><b>${f.h[h.id]??'–'}</b><button data-a="chab|${h.id}|${h.st}" aria-label="More">${ico('plus')}</button></span></div>`).join('')+`<label class="field"><span>Sleep last night<small>hours</small></span><input data-in="form|sl" inputmode="decimal" autocomplete="off" placeholder="–" value="${esc(f.sl)}"></label>`):'')+
      `<h2>Anything else you noticed?</h2><textarea class="say1" data-in="form|note" placeholder="A new product, a spot, a trip" aria-label="Your notes">${esc(f.note)}</textarea><div class="stick"><button class="btn" data-a="csavecheck">Save</button></div>`,1,dayPick(d)]; },
  cskinlog([k0]){ const k=k0||'ov', s=[...SKIN,...EYES].find(q=>q.id===k), a=skinSeries(k); return [s.short||s.n,(a.length>1?`<div class="chart" data-chart="cs|${k}" style="height:170px"></div>`:'')+lead(`1 is ${s.a.toLowerCase()}, 10 is ${s.b.toLowerCase()}.`)+
      `<div class="chips left">${SKIN.map(q=>`<button aria-pressed="${q.id===k}" data-a="cswap|cskinlog|${q.id}">${q.short||q.n}</button>`).join('')}</div>`+`<h2>Entries</h2>`+flush(a.slice().reverse().slice(0,UI.form.all?999:10).map(e=>`<button class="field" data-a="sheet|ccheck||${e.d}"><span>${dfmt(e.d,{weekday:'short',day:'numeric',month:'short'})}${careX(day(e.d)).note?`<small>${esc(careX(day(e.d)).note)}</small>`:''}</span><b class="num">${e.v}</b></button>`).join('')+(a.length>10&&!UI.form.all?`<button class="field more" data-a="allrows"><span>Show all ${a.length}</span></button>`:'')),1]; },
  cactives(){
    const t=today(), B=cBook(30), ok=steady(B,t), n=C.start?Math.min(28,diffDays(C.start,t)):0;
    return ['Active ingredients',(ok?lead('Four steady weeks. You can add something if you want to, but you do not have to: sunscreen and moisturiser do most of the work.'):lead(`First four steady weeks with cleanser, moisturiser and sunscreen. You are on day ${n} of 28.`))+
      clear(ACTIVES.map(a=>{ const q=C.ac[a.id]||{}; return row(a.n,{s:a.short,r:q.on?q.start>t?'From '+shortDate(q.start):tag(q.pause&&t<q.pause?'Paused':'In use',q.pause&&t<q.pause?'warn':'good'):'',a:'sheet|cactive|'+a.id}); }).join(''))+
      card(list(['One new ingredient at a time. Forma leaves four weeks between two, so you know what your skin reacts to.','Forma never raises the strength or the number of days by itself.','Try it on the inside of your elbow first, for 7 to 10 days.','Sunscreen every morning, above all with retinal and acids.']))+(ok?`<button class="btn soft" data-a="crev">Not now, ask me in 4 weeks</button>`:'')+clear(row(CARE_READ.irr[0],{a:'sheet|cread|irr'})),1]; },
  cactive([k]){
    const a=ACTIVES.find(q=>q.id===k), q=C.ac[k]||{}, t=today(), free=freeFrom(k,t), T=tolerance(k,cDays(),day,t), slot=q.slot||a.slot, days=q.days||a.days, cl=clash(k,days,slot), paused=q.pause&&t<q.pause, uses=q.on?usesAct(k):0, own=goods().filter(p=>!p.off);
    const warn=T.stop?`<section class="card alert"><b>Your skin says stop</b><p>${paused?`Paused until ${dayMonth(q.pause)}.`:'You noted stinging, burning or peeling.'} Use only cleanser, moisturiser and sunscreen until it is calm again. If it is not better in a week, or you get swelling, blisters or strong pain, see a doctor.</p>${paused?'':`<button class="btn" data-a="cpause|${k}">Pause it for 7 days</button>`}</section>`:T.warn?`<section class="card alert"><b>Go easy</b><p>Two dry or red days in two weeks. Use it less often, or put it on after the moisturiser.</p>${paused?'':`<button class="btn soft" data-a="cpause|${k}">Pause it for 7 days</button>`}</section>`:'';
    return [a.n,warn+card(`<p>${a.d}</p>`)+flush(fact('Start with',a.dose)+fact('When',slot==='am'?'In the morning':'In the evening')+fact('Judge it after',a.wait))+
      (q.on?`<h2>Your days</h2>${days7('A.'+k,days)}<p class="foot">${many(days.length,'day')} a week. The others are rest days for your skin.${days.length>a.most?` More than ${a.most} is a lot for this one.`:''}</p>${cl?`<section class="card alert"><p>${dayWords(cl.days)}: also ${ACTIVES.find(z=>z.id===cl.k).n.toLowerCase()}. Keep the two on different days.</p></section>`:''}`+
        `<h2>Details</h2>`+flush(fld('First day',inp('A.'+k+'.start',q.start,'date'))+fld('When',sel('A.'+k+'.slot',slot,[['am','Morning'],['pm','Evening']]))+fld('Product',sel('A.'+k+'.prod',q.prod||'',[['','None'],...own.map(p=>[p.id,esc(p.n)])]))+fld('Strength on the label',inp('A.'+k+'.conc',q.conc||'','text','placeholder="for example '+a.eg+'"'),'Only for you, Forma never changes it','wide1')+(paused?`<div class="field"><span>Paused until ${shortDate(q.pause)}</span><button class="link" data-a="cset|A.${k}.pause|">Continue now</button></div>`:''))+
        (T.list.length?`<h2>How your skin took it</h2>${flush(T.list.slice().reverse().slice(0,6).map(e=>fact(longDate(e.d),['Fine','A little dry or red','Stings, burns, peels'][e.v])).join(''))}`:uses?`<p class="foot">Used ${many(uses,'time')}. The morning after, Forma asks how your skin took it.</p>`:'')+
        `<button class="btn soft" data-a="cset|A.${k}.on|0">Stop using it</button>`
      :(free.k?`<section class="card alert"><b>One at a time</b><p>You started ${ACTIVES.find(z=>z.id===free.k).n.toLowerCase()} on ${dayMonth(free.start)}. Give it until ${dayMonth(free.d)}, so you know what your skin reacts to.</p></section>`:'')+`<button class="btn" data-a="cstart|${k}">${free.k?'Start on '+dayMonth(free.d):'Start it'}</button><p class="foot">It then shows up in your ${slot==='am'?'morning':'evening'} routine on ${dayWords(a.days)}. You choose the days.</p>`)+
      `<h2>Take care</h2>${card(list(a.care))}`+(a.src?`<p class="foot"><a href="${a.src}" target="_blank" rel="noopener">The study behind this</a></p>`:''),1]; },
  credit([id]){
    const r=routine(id), own=!CARE_ROUTINES[id], steps=r.steps||[], T=careTimes(S,today(),day(today())).t[id], base=r.fol||(r.fol0);
    return [own?'Your routine':esc(r.n),(own?flush(fld('Name',inp(`R.${id}.n`,r.n,'text','maxlength="22"'),'','wide1')):'')+
      flush(sw1('On',`R.${id}.on`,r.on)+(CARE_ROUTINES[id]?sw1(id==='am'?'Follow my wake-up time':'Follow my bedtime',`R.${id}.fol`,!!r.fol,r.fol?(id==='am'?`${r.off} minutes after you wake up`:`${Math.floor(r.off/60)} h ${r.off%60} min before lights out`)+(T!=null?', today '+toHM(T):''):''):'')+(r.fol?`<div class="field"><span>${id==='am'?'Minutes after waking':'Minutes before bed'}</span>${inp(`R.${id}.off`,r.off,'text','inputmode="numeric"')}</div>`:fld('Time',inp(`R.${id}.at`,r.at||'12:00','time')))+sw1('Remind me',`R.${id}.rem`,r.rem!==0))+
      `<h2>Days</h2>${days7('R.'+id,r.days||[0,1,2,3,4,5,6])}`+
      `<h2>Steps, in this order</h2>${steps.length?box(steps.map((s,i)=>`<div class="it ${s.on===0?'done':''}" data-k="e-${s.id}"><button class="it-m" data-a="sheet|cstepedit|${id}|${s.id}">${pic(s.p||'cream')}<span class="row-b"><b>${esc(s.n)}</b><small>${[s.on===0?'Off':'',s.opt?'Optional':'',s.short?'In the short version':''].filter(Boolean).join(', ')}</small></span></button><span class="mv"><button data-a="cmove|${id}|${i}|-1" aria-label="Move up" ${i?'':'disabled'}>${ico('up')}</button><button data-a="cmove|${id}|${i}|1" aria-label="Move down" ${i<steps.length-1?'':'disabled'}>${ico('down')}</button></span></div>`).join(''),'edit1'):lead('No steps yet.')}<button class="btn soft" data-a="cnewstep|${id}">${ico('plus')}Add a step</button>`+
      (own?`<button class="btn soft" style="color:var(--acc-t)" data-a="cdrop|R|${id}">Delete this routine</button>`:C.rt[id]?`<button class="quiet" data-a="creset|${id}">Back to the original</button>`:'')+`<p class="foot">Thin products first, thick ones after, sunscreen last.</p>`,1]; },
  cstepedit([id,sid]){
    const s=(routine(id).steps||[]).find(q=>q.id===sid); if(!s) return ['Step',lead('This step is gone.')]; const P=`S.${id}.${sid}.`, base=(CARE_ROUTINES[id]||{steps:[]}).steps.some(q=>q.id===sid);
    return ['Change this step',flush(fld('Name',inp(P+'n',s.n),'','wide1')+fld('Short note',inp(P+'s',s.s),'','wide1')+fld('Where',inp(P+'w',s.w),'','wide1')+fld('How much',inp(P+'u',s.u),'','wide1'))+flush(fld('Product',sel(P+'prod',s.prod||'',[['','None'],...goods().filter(p=>!p.off).map(p=>[p.id,esc(p.n)])]))+sw1('In my routine',P+'on',s.on!==0)+sw1('Optional',P+'opt',s.opt,'Never counts against you')+(id==='pm'?sw1('Also in the short version',P+'short',s.short):''))+
      `<h2>How to do it</h2><textarea class="say1" data-cv="${P}h" aria-label="How to do it">${esc(s.h||'')}</textarea>`+(base?'':`<button class="btn soft" style="color:var(--acc-t);margin-top:12px" data-a="cdrop|S|${id}|${sid}">Delete this step</button>`),1]; },
  ctask([id]){
    const t=taskOf(id), log=cLog(), o=taskOn(t,today(),log), L=(log[id]||[]).slice(-5).reverse(), fast=t.f[0]==='d', P=`T.${id}.`;
    return [esc(t.n),flush((t.own?fld('Name',inp(P+'n',t.n,'text','maxlength="40"'),'','wide1'):'')+sw1('On',P+'on',t.on)+fld('How often',sel(P+'f',t.f,FREQ))+(fast?fld('When',sel(P+'slot',t.slot||'pm',[['am','Morning'],['pm','Evening']])):fld('Day',sel(P+'dy',t.dy,DAY7.map((n,i)=>[i,n]))))+sw1('Optional',P+'opt',t.opt,'Never counts against you')+fld('Note',inp(P+'s',t.s||''),'','wide1'))+
      (t.on?lead(o.due?o.done?'Done today.':'Due today.':o.on?'Next '+when(o.on)+'.':'')+(o.done?'':`<button class="btn" data-a="ctickclose|${id}|${today()}">Done today</button>`):'')+(t.by?`<p class="foot">Your routine already has a step for this, so it is not asked twice.</p>`:'')+
      (L.length?`<h2>Last times</h2>${flush(L.map(d=>fact(longDate(d),ago(d))).join(''))}`:'')+(t.own?`<button class="btn soft" style="color:var(--acc-t)" data-a="cdrop|T|${id}">Delete this task</button>`:''),1]; },
  citem([id]){
    const p=good(id), s=stock(p), buys=(p.buys||[]).slice().reverse(), day1=perDay(id), F=(n,v)=>v?`<div class="field tallf"><span><small>${n}</small>${esc(v)}</span></div>`:'';
    return [esc(p.n),`<div class="hero good1"><label class="ph">${goodPic(p)}<input type="file" accept="image/*" data-good="${id}" aria-label="Choose a photo of the product"></label><h2>${esc(p.n)}</h2><p>${esc([p.brand,(CATS[p.cat]||CATS.other)[0]].filter(Boolean).join(', '))}</p>${p.star?`<p class="st0">${ico('star').repeat(p.star)}</p>`:''}</div>`+
      flush((s.left!=null?`<div class="field lv1"><span>About ${s.left}% left<small>${s.out?(day1?`Runs out ${when(s.out)}`:''):''}</small></span>${level(s.left,s.low)}</div>`:'')+(p.opened?fact('Opened',shortDate(p.opened)):`<div class="field"><span>Not opened yet</span><button class="link" data-a="copen|${id}">Opened today</button></div>`)+(s.end?fact(s.why==='Runs out'?'Buy a new one by':'Replace by',`${shortDate(s.end)} ${s.low?tag('Soon','warn'):''}`):'')+(p.spare?fact('Spare at home',p.spare):''))+
      (p.opened&&p.size?`<h2>How much is really left?</h2><section class="card">${`<div class="score plain"><input type="range" min="0" max="100" step="5" value="${UI.form.lv??s.left??50}" data-lv="${id}" style="--v:${UI.form.lv??s.left??50}%" aria-label="How much is left, in percent"><div><small>Empty</small><small>Full</small></div></div>`}</section>`:'')+
      `<div class="btns" style="margin:0 0 12px"><button class="btn soft" data-a="sheet|cbuy|${id}">Bought again</button><button class="btn soft" data-a="cgood|${id}">Edit</button></div>`+
      ((p.why||p.act||p.how||p.freq||(p.use||[]).length)?flush(F('For',p.why)+F('Active ingredients',p.act)+F('How often',p.freq)+F('When',(p.use||[]).length===2?'Morning and evening':(p.use||[]).map(u=>u==='am'?'Morning':'Evening')[0])):'')+(p.how?card(esc(p.how)):'')+
      ((p.bought||p.exp||p.pao||p.price||p.size)?flush((p.size?fact('Size',p.size+' '+(p.unit||'ml')):'')+(p.price?fact('Price',money(p.price,p.cur)):p.usual?fact('Usual price',p.usual):'')+(p.bought?fact('Bought',shortDate(p.bought)):'')+(p.exp?fact('Expiry date',shortDate(p.exp)):'')+(p.pao?fact('Good after opening',many(p.pao,'month')):'')):'')+
      (p.note||p.tol?card((p.note?`<p>${esc(p.note)}</p>`:'')+(p.tol?`<p><b>How my skin takes it:</b> ${esc(p.tol)}</p>`:'')):'')+(p.url?`<a class="btn soft" href="${esc(p.url)}" target="_blank" rel="noopener">${ico('link')}Open the shop page</a>`:'')+
      (buys.length?`<h2>Bought</h2>${flush(buys.map(b=>fact(dfmt(b.d,{day:'numeric',month:'short',year:'numeric'}),b.price?money(b.price,b.cur):'')).join(''))}`:'')+`<button class="quiet" data-a="coff|${id}">${p.off?'Use it again':'I no longer use it'}</button>`,1]; },
  citemedit([id]){
    const f=UI.form, isNew=id==='new'; if(!f.on1){ const p=isNew?{cat:'moist',cur:C.cur,unit:'ml',use:['am']}:good(id); Object.assign(f,{on1:1,...p,use:[...(p.use||[])]}); }
    const I=(k,n,s='',x='',type='text',cls='')=>fld(n,`<input id="f-${k}" type="${type}" data-in="form|${k}" value="${esc(f[k]??'')}" autocomplete="off" ${x}>`,s,cls), Z=(k,o)=>`<select data-in="form|${k}" data-live>${o.map(([v,n])=>`<option value="${v}" ${String(v)===String(f[k]??'')?'selected':''}>${n}</option>`).join('')}</select>`, A=(k,n)=>`<h2>${n}</h2><textarea class="say1" data-in="form|${k}" aria-label="${n}">${esc(f[k]||'')}</textarea>`;
    return [isNew?'New product':'Edit product',`<div class="hero good1 sm1"><label class="ph">${f.pic?`<img class="pic photo1" src="${f.pic}" alt="">`:isNew?pic((CATS[f.cat]||CATS.other)[1]):goodPic(good(id))}<input type="file" accept="image/*" data-good="${id}" aria-label="Choose a photo of the product"></label><p>Tap to use a photo</p></div>`+
      flush(I('n','Name','','','text','wide1')+I('brand','Brand','','','text','wide1')+fld('Category',Z('cat',Object.entries(CATS).map(([k,v])=>[k,v[0]])))+I('why','For','','placeholder="dry skin"','text','wide1')+I('act','Active ingredients','','','text','wide1'))+
      `<h2>Using it</h2>`+flush(`<div class="field"><span>When</span><span class="two7">${[['am','Morning'],['pm','Evening']].map(([k,n])=>`<button aria-pressed="${f.use.includes(k)}" data-a="cuse|${k}">${n}</button>`).join('')}</span></div>`+I('freq','How often','','placeholder="Every day"','text','wide1')+I('size','Size','',dec1)+fld('Unit',Z('unit',[['ml','ml'],['g','g'],['pcs','pieces']]))+I('per','Used each time','In the same unit, to work out how long it lasts',dec1))+A('how','Instructions')+
      `<h2>Dates</h2>`+flush(I('bought','Bought','','','date')+I('opened','Opened','','','date')+I('exp','Expiry date','','','date')+I('pao','Good after opening','Months, the number in the small jar symbol','inputmode="numeric"'))+
      `<h2>Money</h2>`+flush(I('price','Price','',dec1)+fld('Currency',Z('cur',[['PLN','zł'],['EUR','€']]))+I('url','Shop link','','inputmode="url" placeholder="https://"','text','wide1'))+
      `<h2>Your view</h2><section class="card">${stars('form',+f.star||0)}</section>`+A('note','Notes')+A('tol','How your skin takes it')+(isNew||CARE_GOODS[id]?'':`<button class="btn soft" style="color:var(--acc-t);margin-top:12px" data-a="cdrop|P|${id}">Delete this product</button>`)+`<div class="stick"><button class="btn" data-a="csavegood|${id}">Save</button></div>`,1]; },
  cshop(){ const L=shopping(), have=L.filter(q=>q.got); return ['Shopping list',(L.length?box(L.map(q=>item({k:q.id,p:q.p?(CATS[q.p.cat]||CATS.other)[1]:'',n:esc(q.n),s:esc(q.s),done:q.got,open:q.p?'sheet|citem|'+q.p.id:'cgot|'+q.id,chk:q.p?'sheet|cbuy|'+q.p.id:'cgot|'+q.id})).join('')):lead('Nothing to buy. Products appear here by themselves '+({7:'one week',14:'two weeks',30:'one month'}[C.low]||C.low+' days')+' before they run out.'))+
      `<div class="addrow"><input id="f-add" data-in="form|add" placeholder="Add something" autocomplete="off" aria-label="Add something" value="${esc(UI.form.add||'')}"><button class="round" data-a="caddlist" aria-label="Add">${ico('plus')}</button></div>`+(L.length?`<button class="btn soft" data-a="ccopylist">Copy the list</button>`:'')+(have.some(q=>!q.p)?`<button class="quiet" data-a="cclearlist">Remove what I have</button>`:''),1]; },
  cbuy([id]){ const p=good(id), f=UI.form; if(!f.on1) Object.assign(f,{on1:1,date:today(),price:p.price??'',cur:p.cur||C.cur,now:p.opened&&stock(p).left<=5?'1':''}); return ['Bought again',lead(esc(p.n))+flush(`<label class="field"><span>Date</span><input id="f-date" type="date" data-in="form|date" max="${today()}" value="${f.date}"></label><label class="field"><span>Price</span><input id="f-price" data-in="form|price" inputmode="decimal" autocomplete="off" value="${esc(f.price)}"></label>`+fld('Currency',`<select data-in="form|cur"><option value="PLN" ${f.cur==='PLN'?'selected':''}>zł</option><option value="EUR" ${f.cur==='EUR'?'selected':''}>€</option></select>`)+`<div class="field"><span>I open it today<small>Otherwise it counts as a spare</small></span><button class="sw" role="switch" aria-checked="${!!f.now}" aria-label="I open it today" data-a="cform|now"></button></div>`)+`<button class="btn" data-a="csavebuy|${id}">Save</button>`]; },
  cspend(){ const t=today(), all=goods(), M=[...Array(6)].map((_,i)=>{ const q=addMonths(t.slice(0,8)+'01',i-5); return {m:q.slice(0,7),n:dfmt(q,{month:'short'}),v:spentIn(all,q.slice(0,7),C.cur)}; }), top=Math.max(1,...M.map(q=>q.v)), L=all.flatMap(p=>(p.buys||[]).map(b=>({...b,p}))).sort((a,b)=>a.d<b.d?1:-1), avg=M.reduce((s,q)=>s+q.v,0)/6;
    return ['Spending',`<div class="big">${money(M[5].v,C.cur)} <small>in ${dfmt(t,{month:'long'})}</small></div><p class="say">${avg?`On average ${money(Math.round(avg),C.cur)} a month over six months.`:'Add the price when you buy something, and it adds up here.'}</p><section class="card spend">${M.map(q=>`<div><i style="height:${Math.max(3,q.v/top*92)}px" class="${q===M[5]?'on':''}"></i><small>${q.n}</small></div>`).join('')}</section>${seg([['PLN','zł'],['EUR','€']],C.cur,'cset|C.cur')}`+(L.length?`<h2>Purchases</h2>${flush(L.slice(0,20).map(b=>`<button class="field" data-a="sheet|citem|${b.p.id}"><span>${esc(b.p.n)}<small>${dfmt(b.d,{day:'numeric',month:'short',year:'numeric'})}</small></span><b>${b.price?money(b.price,b.cur):''}</b></button>`).join(''))}`:''),1]; },
  cphotos(){
    if(Pics.state==='none') return ['Photos',lead('Photos cannot be kept here. Use Forma from its icon on your Home Screen.'),1]; if(Pics.closed()) return CARE_SHEETS.cunlock();
    const t=today(), all=Pics.mine(), months=[...new Set(all.map(p=>p.d.slice(0,7)))].reverse(), now=SHOTS.map(s=>({s,p:Pics.of(s.id).filter(p=>p.d.slice(0,7)===t.slice(0,7)).pop()})), miss=now.filter(q=>!q.p).length;
    return ['Photos',`<h2 class="first">This month</h2><div class="shots">${now.map(({s,p})=>`<button data-a="${p?'sheet|cphoto|'+p.id:'ccam|'+s.id}" aria-label="${s.n}${p?'':', take the photo'}">${p?shotImg(p.id):`<span class="todo1">${guide(s.id)}${ico('plus')}</span>`}<small>${s.n}</small></button>`).join('')}</div>`+(miss?`<button class="btn" data-a="ccam|${now.find(q=>!q.p).s.id}">${miss===4?'Take the four photos':'Take the missing '+(miss===1?'one':miss)}</button>`:'')+
      (SHOTS.some(s=>Pics.of(s.id).length>1)?`<button class="btn soft" data-a="sheet|ccompare">Before and after</button>`:'')+`<h2>For a fair comparison</h2>`+card(list(SHOT_TIPS))+
      months.filter(m=>m!==t.slice(0,7)).map(m=>`<h2>${dfmt(m+'-01',{month:'long',year:'numeric'})}</h2>${photoStrip(all.filter(p=>p.d.slice(0,7)===m))}`).join('')+
      clear(row('Lock your photos',{s:Pics.lock?'On':'Off',a:'sheet|ccode'})+(all.length?row('Export all photos',{r:String(all.length),a:'cexport'}):''))+`<p class="foot">Only on this phone. Forma never sends them anywhere.</p>`,1]; },
  cphoto([id]){ if(Pics.closed()) return CARE_SHEETS.cunlock(); const p=Pics.list.find(q=>q.id===id); if(!p) return ['Photo',lead('This photo is gone.'),1]; const s=SHOTS.find(q=>q.id===p.k)||{n:'Photo'}, more=Pics.of(p.k).length>1; Out.make([p]);
    return [s.n,`<div class="one1">${shotImg(id,'',s.n)}</div><p class="lead" style="margin-top:14px">${longDate(p.d)}</p>`+(more?`<button class="btn" data-a="sheet|ccompare|${p.k}">Before and after</button>`:'')+`<h2>Your note</h2><textarea class="say1" data-pnote="${id}" aria-label="Your note" placeholder="Sleep, products, light">${esc(p.note||'')}</textarea><div class="btns" style="margin-top:12px"><button class="btn soft" data-a="cshare|${id}">Export</button><button class="btn soft" style="color:var(--acc-t)" data-a="sheet|cdelpic|${id}">Delete</button></div>`,1]; },
  ccompare([k0]){
    if(Pics.closed()) return CARE_SHEETS.cunlock(); const ks=SHOTS.filter(s=>Pics.of(s.id).length>1); if(!ks.length) return ['Before and after',lead('You need two photos of the same side. Take them a month apart.'),1];
    const k=ks.some(s=>s.id===(UI.form.k||k0))?UI.form.k||k0:ks[0].id, L=Pics.of(k), f=UI.form, a=L.find(p=>p.id===f.a)||L[0], b=L.find(p=>p.id===f.b)||L[L.length-1], mode=f.mode||'slide', O=(key,v)=>`<label class="pill">${shortDate(v.d)}${ico('down')}<select data-in="form|${key}" data-live aria-label="${key==='a'?'Before':'After'}">${L.map(p=>`<option value="${p.id}" ${p===v?'selected':''}>${dfmt(p.d,{day:'numeric',month:'short',year:'numeric'})}</option>`).join('')}</select></label>`;
    return ['Before and after',(ks.length>1?`<div class="chips left">${ks.map(s=>`<button aria-pressed="${s.id===k}" data-a="cform1|k|${s.id}">${s.n}</button>`).join('')}</div>`:'')+seg([['slide','Slider'],['side','Side by side']],mode,'cform1|mode')+
      (mode==='slide'?`<div class="cmp" style="--x:${f.x??50}%">${shotImg(b.id,'','After')}<div class="cmp-a">${shotImg(a.id,'','Before')}</div><i></i><input type="range" min="0" max="100" value="${f.x??50}" data-cmp aria-label="Move between before and after"></div>`:`<div class="side">${shotImg(a.id,'','Before')}${shotImg(b.id,'','After')}</div>`)+
      `<div class="cmp-d">${O('a',a)}<small>${diffDays(a.d,b.d)} days</small>${O('b',b)}</div><p class="foot">Light, distance and sleep change a face more than a month of cream. Look for the trend over several months.</p>`,1]; },
  cdelpic([id]){ return ['Delete this photo?',lead('It is removed from this phone for good. You cannot undo it.')+`<button class="btn red" data-a="cdelpic|${id}">Delete the photo</button><button class="btn soft" data-a="back">Keep it</button>`]; },
  cexport(){ if(Pics.closed()) return CARE_SHEETS.cunlock(); const n=Pics.mine().length, ok=Out.files&&Out.files.length; return ['Export your photos',lead('Save them to your Photos app, or send them where you want. Forma keeps its own copies.')+`<button class="btn" data-a="csend" ${ok?'':'disabled'}>${ok?'Save or send '+many(n,'photo'):'Getting them ready'}</button>`,1]; },
  cwipe(){ const n=Pics.mine().length; return ['Delete all photos?',n?lead(`${many(n,'photo')} will be removed from this phone for good. You cannot undo it. Export them first if you are not sure.`)+`<button class="btn red" data-a="cdelall">Delete all my photos</button><button class="btn soft" data-a="cexport">Export them first</button>`:lead('There are no photos.')]; },
  ccode(){ if(Pics.closed()) return CARE_SHEETS.cunlock();
    return ['Lock your photos',Pics.lock?lead('Your photos are encrypted. Forma asks for the code when you open them, and again after two minutes away.')+`<button class="btn soft" data-a="cunlockoff">Remove the code</button>`:`<div class="hero">${pic('photo')}</div>`+pin6('set',UI.form.code?'Type it once more':'Choose a code of 6 digits')+`<p class="foot mid1">Your photos are encrypted with it. Forget it, and nobody can open them again, not even Forma.</p>`,1]; },
  cunlock(){ return ['Your photos are locked',`<div class="hero">${pic('photo')}</div>`+pin6('open','Type your code'),1]; },
  cpro(){
    const p=C.pro; return ['Your skin profile',flush(fld('Age',inp('C.pro.age',p.age,'text','inputmode="numeric"'))+`<button class="field" data-a="sheet|cskin"><span>Skin type</span><span class="row-r">${p.skin||'Find out'}${go}</span></button><button class="field" data-a="sheet|csens"><span>Sensitivity</span><span class="row-r">${p.sens||'Find out'}${go}</span></button>`+fld('Routine',sel('C.pro.level',p.level,CARE_PRO.level.map(v=>[v,v])),{Simple:'Without the optional steps',Moderate:'Optional steps can be skipped',Advanced:'Active ingredients have their own tile'}[p.level])+fld('Finish',sel('C.pro.finish',p.finish,CARE_PRO.finish),/glass/.test(p.finish)?'Subtle glass skin':'','wide1'))+
      `<h2>Your goal</h2><textarea class="say1" data-cv="C.pro.goal" aria-label="Your goal">${esc(p.goal)}</textarea><h2>And in the long run</h2><textarea class="say1" data-cv="C.pro.goal2" aria-label="Your long-term goal">${esc(p.goal2)}</textarea><h2>What you want to work on</h2>${chips('C.pro.more',CARE_PRO.more,p.more,1)}`,1]; },
  cskin(){ return ['Your skin type',card(steps(FIND.skin))+`<h2>What do you see?</h2>`+clear(FIND.types.map(([k,s])=>row(k,{s,a:`cpickback|C.pro.skin|${k}`,r:C.pro.skin===k?ico('check','ok'):'',plain:1})).join(''))+`<p class="foot">Oily or combination? Then use your cleanser in the morning too, instead of water alone.</p>`,1]; },
  csens(){ const f=UI.form; f.z=f.z||SENSE.map(()=>0); const n=f.z.reduce((a,b)=>a+b,0); return ['How sensitive is your skin?',lead('Think of the last three days. How strong was each of these on your face? 0 is not at all.')+box(SENSE.map((k,i)=>`<div class="score" data-k="sz-${i}"><p>${k}<b>${f.z[i]}</b></p><input type="range" min="0" max="10" step="1" value="${f.z[i]}" data-sense="${i}" style="--v:${f.z[i]*10}%" aria-label="${k}, from 0 to 10"></div>`).join(''),'scores')+`<p class="foot">A short published test with ten questions. Over 13 points in total means sensitive, over 5 a little.</p><div class="stick"><button class="btn" data-a="csense">Save: <span id="sum1">${senseOf(n).toLowerCase()}</span></button></div>`,1]; },
  cremind([id,at]){
    const d=at||today(), w=id==='week'||id==='month', o=w?groupOn(id,d,day(d),cLog()):id==='after'||id==='sun'?null:routineOn(id,d,day(d),cLog()), n=w?CARE_SAY[id]:CARE_SAY[id]||(o&&o.r.n), T=careTimes(S,d,day(d)), t0=(T.t[id]??1080)%1440;
    return [esc(n),(o?lead(o.done?'Already done.':`${o.need-o.got} of ${o.need} left.`):lead(id==='sun'?'Two hours outside. Put on a new layer.':'Shower, wash your face, clean clothes.'))+`<button class="btn" data-a="${id==='sun'?'sunagain':id==='after'?'cawdone':`caredone|${id}|${d}`}">${id==='sun'?'Applied again':'All done'}</button><button class="btn soft" data-a="${id==='sun'?'sheet|csun':id==='after'?'sheet|cafter':w?'sheet|cgroup|'+id:'sheet|croutine|'+id}">Open the list</button>`+
      `<h2>Later</h2><div class="btns three">${[10,30,60].map(m=>`<button class="btn soft" data-a="clater|${id}|${d}|${m}">${m} min</button>`).join('')}</div>`+(id==='sun'||id==='after'?'':flush(`<label class="field"><span>Another time today</span><input type="time" data-remat="${id}|${d}" value="${toHM(t0)}"></label>`))+`<button class="quiet" data-a="cskip|${id}|${d}">Skip today</button>`]; },
  creminders(){
    const T=careTimes(S,today(),day(today())), p=typeof Notification==='undefined'?'none':Notification.permission, old=calOld(), on=!!C.cal, Q=C.quiet, L=calendarList(S,today()), ask=UI.form.ask;
    return ['Reminders',(window.claude?'':`<h2 class="first">When Forma is closed</h2>`+(ask?`<section class="card"><b>${ask.one?'Did you tap "Update Event"?':'Did you tap "Add All"?'}</b><p style="color:var(--ink2);margin:4px 0 14px">Then your iPhone rings from now on.</p><div class="btns"><button class="btn" data-a="ccalyes">Yes</button><button class="btn soft" data-a="ccalno">It did not open</button></div></section>`
        :UI.form.safari?`<section class="card"><b>Then do it in Safari</b><p style="color:var(--ink2);margin:4px 0 14px">Safari opens with one button. Tap it, then "${UI.form.safari.one?'Update Event':'Add All'}".</p><a class="btn" href="${UI.form.safari.url}" data-a="ccalsafari">Open Safari</a></section>`
        :on?old.length?`<section class="card clear upd"><p style="padding:14px 0 6px"><b>The times have changed</b><br><span style="color:var(--ink2)">Tap each one, then "Update Event".</span></p>${old.map(e=>row(esc(e.n),{s:'Now '+toHM(e.t)+(e.days&&e.days.length<7?', '+daySpan(e.days):''),r:tag('Update','warn'),a:'ccal|'+e.id})).join('')}</section>`:`<section class="card">${did('In your iPhone calendar')}<p style="color:var(--ink2);margin-top:4px">${L.map(e=>toHM(e.t)).filter((v,i,a)=>a.indexOf(v)===i).join(', ')}. To remove an alert, delete the event in the Calendar app.</p><button class="link" data-a="ccal" style="min-height:44px">Add them again</button></section>`
        :`<section class="card"><b>Let your iPhone calendar ring</b><p style="color:var(--ink2);margin:4px 0 14px">Tap the button, then "Add All". You get an alert at each time, also offline and in another time zone. It rings even if you are already done, because the calendar cannot see your ticks.</p><button class="btn" data-a="ccal">Add to my calendar</button></section>`)+
      `<h2>When Forma is open</h2>`+flush(`<div class="field"><span>Notifications<small>${p==='granted'?'On':p==='denied'?'Not allowed. You can change this in the iPhone settings':p==='none'?'Not available here. Forma shows a message inside the app instead':'Forma asks once'}</small></span>${p==='default'?'<button class="link" data-a="cask">Turn on</button>':p==='granted'?`<span class="row-r">${ico('check','ok')}</span>`:''}</div>`))+
      `<h2>What to remind you of</h2>`+flush(sw1('All reminders','C.rem.on',C.rem.on)+routineIds().map(routine).filter(r=>r.on).map(r=>`<div class="field"><button class="lnk1" data-a="sheet|credit|${r.id}"><span>${esc(CARE_SAY[r.id]||r.n)}<small>${L.filter(e=>e.r===r.id).map((e,i)=>(i?daySpan(e.days)+' ':'')+toHM(e.t)).join(', ')||toHM(T.t[r.id]??toMin(r.at||'12:00'))}</small></span></button><button class="sw" role="switch" aria-checked="${r.rem!==0}" aria-label="${esc(r.n)}" data-a="cset|R.${r.id}.rem|${r.rem!==0?0:1}"></button></div>`).join('')+sw1('Weekly grooming','C.rem.wk',C.rem.wk!==0)+sw1('Monthly review','C.rem.mo',C.rem.mo!==0,'On the first '+DAY7[C.rem.day]+' of the month')+sw1('After a workout','C.rem.after',C.rem.after))+
      `<h2>Times</h2>`+flush(`<button class="field" data-a="sheet|credit|am"><span>Morning${otherDays(routine('am'))}</span><span class="row-r">${toHM(usual(routine('am')))}${go}</span></button><button class="field" data-a="sheet|credit|pm"><span>Evening${otherDays(routine('pm'))}</span><span class="row-r">${toHM(usual(routine('pm')))}${go}</span></button>`+fld('Weekly day',sel('C.rem.day',C.rem.day,DAY7.map((n,i)=>[i,n])))+fld('Weekly grooming',inp('C.rem.week',C.rem.week,'time'))+fld('Monthly review',inp('C.rem.month',C.rem.month,'time')))+
      `<h2>Quiet hours</h2>`+flush(sw1('Quiet hours','C.quiet.on',Q.on,'No sound and no notification')+(Q.on?fld('From',inp('C.quiet.from',Q.from,'time'))+fld('Until',inp('C.quiet.to',Q.to,'time')):''))+`<p class="foot">You get one reminder for each routine, never one for each product. Once a routine is done, its reminder in Forma is gone.</p>`,1]; },
  csun(){ const s=C.sun, nx=sunNext(Date.now()), on=nx!=null, left=on?Math.max(0,Math.round((nx-Date.now())/6e4)):0;
    return ['Sunscreen outside',`<div class="hero">${pic('spf')}${on?`<p><b>${left?`Again in ${left>=60?Math.floor(left/60)+' h ':''}${left%60} min`:'Time for a new layer'}</b></p>`:''}</div>`+(on?`<button class="btn" data-a="sunagain">Applied again</button><button class="btn soft" data-a="sunstop">I am back inside</button>`:lead('Going outside for longer? Forma then reminds you every two hours, and also after swimming or heavy sweating. Indoors it stays quiet.')+`<button class="btn" data-a="sunstart">I am outside now</button>`)+card(list(SUN_FACTS))+flush(fld('Remind me every',sel('C.rem.sunEvery',C.rem.sunEvery,[[60,'1 hour'],[90,'1½ hours'],[120,'2 hours']]))),1]; },
  cread([k]){ return [CARE_READ[k][0],CARE_READ[k][1](),1]; }
};
const dec1 = 'inputmode="decimal"';
const scaleRow = f => ''; // the sleep quality score belongs to the under-eye page
const dayWords = a => a.length===7?'every day':a.map(i=>DAY7[i]).join(' and ').replace(/ and (?=.* and )/g,', ');
const usual = r => (weekTimes(S,r,today())[0]||{t:toMin(r.at||'12:00')}).t, otherDays = r => { const L=weekTimes(S,r,today()).slice(1); return L.length?`<small>${L.map(q=>daySpan(q.days)+' '+toHM(q.t)).join(', ')}</small>`:''; };
const daySpan = a => a.length>2&&a[a.length-1]-a[0]===a.length-1?DAY7[a[0]]+' to '+DAY7[a[a.length-1]]:dayWords(a);
const usesAct = k => cDays().filter(d=>{ const s=careX(day(d)).s||{}; return Object.values(s).some(r=>r&&r['ac-'+k]); }).length;
/* The calendar on your phone knows the times of the day you added it. Which of them are out of date? */
const calOld = () => C.cal?calendarList(S,today()).filter(e=>(C.cal.k||{})[e.id]!==calendarKey(e)):[];

/* ---------- changing things. A path says what: C settings, R routine, S step, T task, A active ingredient */
const NUMKEY = /^(age|off|rate|low|day|dy|sunEvery)$/;
function careSet(path,v){
  const [w,...r]=path.split('.'), key=r[r.length-1]; if(NUMKEY.test(key)){ v=num(v); if(v==null||v<0||(key==='age'&&(v<10||v>110))||(key==='rate'&&(v<1||v>20))||(key==='off'&&v>600)) return false; }
  if(w==='A'&&key==='start'){ const o=started(r[0]).find(q=>Math.abs(diffDays(q.start,v))<GAP); if(o){ toast('Keep four weeks between this and '+ACTIVES.find(q=>q.id===o.k).n.toLowerCase()); return; } }
  if((key==='on'||key==='opt'||key==='short'||key==='rem'||key==='fol'||key==='after'||key==='adapt'||key==='day1'||key==='wk'||key==='mo')&&(v==='0'||v==='1')) v=+v;
  setC(x=>{
    if(w==='C'){ let o=x; for(const k of r.slice(0,-1)) o=o[k]=o[k]||{}; o[key]=v; if(r[0]==='eye'&&(key==='caf'||key==='eye'||key==='cool')) o[key]=+v; }
    if(w==='R'){ x.rt=x.rt||{}; const q=x.rt[r[0]]=x.rt[r[0]]||{}; if(key==='fol') q.fol=v?(r[0]==='am'?'wake':'bed'):0; else q[key]=v; if(key==='on'&&v) q.since=today(); }
    if(w==='S'){ x.rt=x.rt||{}; const q=x.rt[r[0]]=x.rt[r[0]]||{}; q.steps=clone(routine(r[0]).steps||[]).map(s=>s.id===r[1]?{...s,[key]:v,...(key==='on'&&v?{since:today()}:{})}:s); }
    if(w==='T'){ x.tk=x.tk||{}; const q=x.tk[r[0]]=x.tk[r[0]]||{}; q[key]=v; if(key==='on'&&v||key==='f') q.since=today(); }
    if(w==='A'){ x.ac=x.ac||{}; const q=x.ac[r[0]]=x.ac[r[0]]||{}; q[key]=v||(key==='pause'?null:v); }
  }); return true;
}
const doRoutine = (id,d,on) => { const log=cLog(), slow=id==='week'||id==='month', o=slow?groupOn(id,d,day(d),log):routineOn(id,d,day(d),log);
  setX(d,c=>{ c.s=c.s||{}; c.t=c.t||{}; for(const q of o.all) if(on?!q.opt:true){ if(q.task) c.t[q.id]=on?1:0; else (c.s[id]=c.s[id]||{})[q.id]=on?1:0; } if(c.skip) c.skip[id]=0; if(on&&c.later) c.later[id]=null; if(on&&(id==='pm'||id==='am')&&c.after&&coveredBy(S,d,day(d))===id) c.awDone=1; }); hush(id,d); };
const CARE_ACT = {
  care([v]){ closeSheet(); UI.past=false; if(UI.tab!=='care') goTo('care',v); else { UI.care=v; render(); $('#view').scrollTop=0; } },
  caredone([id,d=today()]){ if(notYet(d)) return; const back=snap('d-'+d), inS=UI.sheet&&/^c(routine|group|remind)$/.test(UI.sheet.name); doRoutine(id,d,1); buzz(); bye(); if(inS) saved(); else refresh(); toast((id==='week'||id==='month'?CARE_SAY[id]:routine(id).n+' care')+' done',back); },
  careundo([id,d]){ doRoutine(id,d,0); buzz(); refresh(); },
  cdo([id,s,d]){ if(notYet(d)) return; setX(d,c=>{ c.s=c.s||{}; const o=c.s[id]=c.s[id]||{}; flip(o,s); }); buzz(); const o=routineOn(id,d,day(d),cLog()); if(o.done) hush(id,d); refresh(); },
  cdoclose([id,s,d]){ CARE_ACT.cdo([id,s,d]); goBack(); },
  ctick([id,d]){ if(notYet(d)) return; const back=snap('d-'+d); setX(d,c=>{ c.t=c.t||{}; flip(c.t,id); }); buzz(); refresh(); },
  ctickclose([id,d]){ careTick(id,d,1); buzz(); saved(); toast(taskOf(id).n+': done'); },
  cskip([id,d]){ const back=snap('d-'+d), was=(careX(day(d)).skip||{})[id]; setX(d,c=>{ c.skip=c.skip||{}; c.skip[id]=was?0:1; if(id==='after') c.awDone=1; }); hush(id,d); bye(); buzz(); if(UI.sheet&&!was) saved(); else refresh(); toast(was?'Back on your list':'Skipped. It does not count against you',back); },
  cshort([d,v]){ setX(d,c=>{ c.short=v==='short'?1:0; }); buzz(); refresh(); },
  ctol([k,v]){ setX(today(),c=>{ c.tol=c.tol||{}; c.tol[k]=+v; }); buzz(); refresh(); if(v!=='0') openSheet('cactive',k); else toast('Good. Noted'); },
  cset([p,v]){ const from=UI.sheet; careSet(p,v); buzz(); refresh(); },
  cpickback([p,v]){ careSet(p,v); buzz(); saved(); },
  csense(){ const n=(UI.form.z||[]).reduce((a,b)=>a+b,0); careSet('C.pro.sens',senseOf(n)); buzz(); saved(); toast('Saved: '+senseOf(n).toLowerCase()); },
  cpick([p,v]){ const k=p.split('.').pop(), a=[...C.pro[k]]; const i=a.indexOf(v); if(i<0) a.push(v); else a.splice(i,1); setC(x=>{ x.pro=x.pro||{}; x.pro[k]=a; }); buzz(); redrawSheet(); },
  cday([p,i]){ const [w,id]=p.split('.'), cur=w==='A'?(C.ac[id].days||[]):(routine(id).days||[0,1,2,3,4,5,6]), n=+i, a=cur.includes(n)?cur.filter(q=>q!==n):[...cur,n].sort(); if(!a.length){ toast('Keep at least one day, or switch it off'); return; } setC(x=>{ if(w==='A') x.ac[id].days=a; else { x.rt=x.rt||{}; (x.rt[id]=x.rt[id]||{}).days=a.length===7?null:a; } }); buzz(); refresh(); },
  cstart([k]){ const a=ACTIVES.find(q=>q.id===k), f=freeFrom(k,today()); setC(x=>{ x.ac=x.ac||{}; x.ac[k]={...(x.ac[k]||{}),on:1,start:f.d,days:a.days,slot:a.slot,pause:null}; }); buzz(); refresh(); toast(f.k?'It starts on '+dayMonth(f.d):'It is in your routine now'); },
  cpause([k]){ setC(x=>{ x.ac[k].pause=addDays(today(),7); }); buzz(); refresh(); toast('Paused until '+dayMonth(addDays(today(),7))); },
  crev(){ setC(x=>{ x.seen=x.seen||{}; x.seen.rev=today(); }); saved(); },
  cmove([id,i,by]){ const a=clone(routine(id).steps), n=+i, m=n+ +by; [a[n],a[m]]=[a[m],a[n]]; setC(x=>{ x.rt=x.rt||{}; (x.rt[id]=x.rt[id]||{}).steps=a; }); buzz(); refresh(); },
  creset([id]){ const back=snap('care'); setC(x=>{ delete x.rt[id]; }); refresh(); toast('Back to the original',back); },
  cnew([w]){ const id=newId(w==='r'?'r':'t'); setC(x=>{ if(w==='r'){ x.rt=x.rt||{}; x.rt[id]={n:'My routine',at:'18:00',min:5,p:'cream',steps:[],since:today()}; } else { x.tk=x.tk||{}; x.tk[id]={n:'My task',f:'w1',slot:'pm',since:today()}; } }); render(); openSheet(w==='r'?'credit':'ctask',id); },
  cnewstep([id]){ const s={id:newId('s'),n:'New step',s:'',p:'cream',since:today()}; setC(x=>{ x.rt=x.rt||{}; const q=x.rt[id]=x.rt[id]||{}; q.steps=[...clone(routine(id).steps||[]),s]; }); openSheet('cstepedit',id,s.id); },
  cdrop([w,id,s]){ const k=w==='P'?'care-items':'care', back=snap(k); if(w==='R') setC(x=>{ delete x.rt[id]; }); if(w==='T') setC(x=>{ delete x.tk[id]; }); if(w==='S') setC(x=>{ x.rt[id].steps=x.rt[id].steps.filter(q=>q.id!==s); }); if(w==='P'){ setGoods(x=>{ delete x.items[id]; }); if(UI.stack.length) UI.stack.pop(); } saved(); toast('Deleted',back); },
  cfold(){ UI.form.open=!UI.form.open; redrawSheet(); },
  chab([k,st]){ const h=HABITS.find(q=>q.id===k), f=UI.form.h, v=f[k]; f[k]=v==null?(+st>0?(k==='al'?+st:k==='ss'?5:h.st):k==='al'?0:null):Math.max(k==='ss'?1:0,Math.min(h.max,Math.round((v+ +st)*100)/100)); if(f[k]==null) delete f[k]; buzz(); redrawSheet(); },
  csavecheck(){ const f=UI.form, d=dayOf(UI.sheet.args[1]), eyes=UI.sheet.args[0]==='eyes', keep=(eyes?EYES:SKIN).map(s=>s.id), q={}; for(const k of keep) if(f.q[k]!=null) q[k]=f.q[k]; if(!Object.keys(q).length){ toast('Move at least one slider'); return; } const sl=num(f.sl); const back=snap('d-'+d); setX(d,(c,x)=>{ c.q={...(c.q||{}),...q}; if(Object.keys(f.h).length) c.h={...(c.h||{}),...f.h}; c.note=f.note||''; if(sl>=2&&sl<=14) x.sl=sl; }); buzz(); saved(); toast('Saved',back); },
  cswap([n,k]){ UI.sheet.args=[k]; UI.form={}; redrawSheet(); },
  cform([k]){ UI.form[k]=UI.form[k]?'':'1'; buzz(); redrawSheet(); }, cform1([k,v]){ UI.form[k]=v; buzz(); if(k==='k'){ UI.form.a=UI.form.b=null; } redrawSheet(); },
  cuse([k]){ const u=UI.form.use, i=u.indexOf(k); if(i<0) u.push(k); else u.splice(i,1); buzz(); redrawSheet(); },
  cstar([w,i]){ UI.form.star=+UI.form.star===+i?0:+i; buzz(); redrawSheet(); },
  cgood([id]){ openSheet('citemedit',id); },
  async csavegood([id]){
    const f=UI.form; if(!String(f.n||'').trim()) return wrongField('n','Give it a name'); const o={}; for(const k of ['n','brand','cat','why','act','freq','how','unit','cur','url','note','tol','bought','opened','exp']) o[k]=String(f[k]??'').trim(); for(const k of ['size','per','pao','price']){ const v=num(f[k]); if(String(f[k]??'').trim()&&(v==null||v<0||v>1e5)) return wrongField(k,'Use a number'); o[k]=v; }
    if(o.url&&!/^https?:\/\//i.test(o.url)) o.url='https://'+o.url; o.use=f.use; o.star=+f.star||0; const isNew=id==='new', nid=isNew?newId('p'):id, old=isNew?{}:good(id); if(old.opened!==o.opened) o.lv=null; if(isNew&&o.price) o.buys=[{d:o.bought||today(),price:o.price,cur:o.cur}]; else if(!isNew&&o.price&&!(old.buys||[]).length&&o.bought) o.buys=[{d:o.bought,price:o.price,cur:o.cur}];
    setGood(nid,o); if(f.picBuf){ try{ await putPhoto(nid,f.picBuf); }catch(e){} } buzz(); saved(); toast('Saved'); },
  copen([id]){ const p=good(id); setGood(id,{opened:today(),lv:null,spare:Math.max(0,(p.spare||0)-1)}); buzz(); refresh(); toast('Opened today'); },
  coff([id]){ const p=good(id); setGood(id,{off:p.off?0:1}); buzz(); refresh(); },
  csavebuy([id]){ const f=UI.form, p=good(id), v=num(f.price); if(!f.date) return; if(String(f.price).trim()&&(v==null||v<0)) return wrongField('price','Use a number'); const o={bought:f.date,buys:[...(p.buys||[]),{d:f.date,price:v,cur:f.cur}]}; if(v){ o.price=v; o.cur=f.cur; } if(f.now){ o.opened=today(); o.lv=null; o.exp=''; } else o.spare=(p.spare||0)+1; setGood(id,o); buzz(); saved(); toast('Saved'); },
  caddlist(){ const n=String(UI.form.add||'').trim(); if(!n) return; setGoods(x=>{ x.list[newId('l')]={n}; }); UI.form.add=''; buzz(); redrawSheet(); render(); },
  cgot([k]){ setGoods(x=>{ x.list[k]={...(x.list[k]||{}),got:(x.list[k]||{}).got?0:1}; }); buzz(); refresh(); },
  cclearlist(){ setGoods(x=>{ for(const k in x.list) if(x.list[k]&&x.list[k].got) delete x.list[k]; }); refresh(); },
  async ccopylist(){ const t=shopping().filter(q=>!q.got).map(q=>[q.p&&q.p.brand,q.n].filter(Boolean).join(' ')).join('\n'); if(!await copy(t,'List copied')){ openSheet('backup','Your list'); UI.form={out:t}; redrawSheet(); } },
  caw([k]){ setX(today(),c=>{ c.aw=c.aw||{}; flip(c.aw,k); }); buzz(); redrawSheet(); },
  cawdone(){ const list1=UI.sheet&&UI.sheet.name==='cafter'; setX(today(),c=>{ c.awDone=1; if(!list1||(c.aw||{}).shower){ c.t=c.t||{}; if(taskOf('shower').on) c.t.shower=1; } }); hush('after',today()); bye(); buzz(); if(UI.sheet) saved(); else refresh(); },
  clater([id,d,m]){ const at=Date.now()+m*6e4; if(id==='sun') setC(x=>{ x.sun={...x.sun,last:at-C.rem.sunEvery*6e4}; }); else setX(d,c=>{ c.later=c.later||{}; c.later[id]=at; }); hush(id,d); bye(); buzz(); if(UI.sheet) closeSheet(); render(); const q=new Date(at).getHours()*60+new Date(at).getMinutes(); toast('Again at '+toHM(q)+(quietAt(q)?', without a sound':'')); },
  sunstart(){ const n=Date.now(); setC(x=>{ x.sun={from:n,last:n,end:sunset(n)}; }); buzz(); refresh(); askNotes(); toast('Sunscreen again in '+C.rem.sunEvery/60+' hours'); },
  sunagain(){ setC(x=>{ x.sun={...x.sun,last:Date.now()}; }); hush('sun',today()); bye(); buzz(); refresh(); toast('Good. Again in '+C.rem.sunEvery/60+' hours'); },
  sunstop(){ setC(x=>{ x.sun=null; }); hush('sun',today()); buzz(); saved(); },
  ccal([id]){ const L=calendarList(S,addDays(today(),clockNow()>toMin('07:30')?1:0)).filter(e=>!id||e.id===id), seq=((C.cal&&C.cal.seq)||0)+1; UI.form.ask={L,seq,one:!!id}; location.href=URL.createObjectURL(new Blob([calendarOf(L,seq,Date.now())],{type:'text/calendar'})); setTimeout(redrawSheet,700); },
  ccalyes(){ const {L,seq}=UI.form.ask; UI.form.ask=null; setC(x=>{ x.cal={seq,k:{...((x.cal||{}).k||{}),...Object.fromEntries(L.map(e=>[e.id,calendarKey(e)]))}}; }); buzz(); refresh(); toast('Good. Your iPhone rings from now on'); },
  ccalno(){ const {L,seq,one}=UI.form.ask; UI.form.ask=null; UI.form.safari={one,L,seq,url:(location.protocol==='https:'?'x-safari-':'')+location.origin+location.pathname.replace(/[^/]*$/,'')+'alerts.html#cal='+calPack({seq,L:L.map(({id,d,t,min,rule,n})=>({id,d,t,min,rule,n}))})}; redrawSheet(); },
  ccalsafari(){ const f=UI.form.safari; setTimeout(()=>{ UI.form.ask={L:f.L,seq:f.seq,one:f.one}; UI.form.safari=null; redrawSheet(); },900); },
  cask(){ askNotes(1); },
  ccam([k]){ if(Pics.closed()){ openSheet('cunlock'); pinFocus(); return; } if(Pics.state==='none'){ toast('Photos cannot be kept here'); return; } Cam.start(k,today()); },
  camstop(){ Cam.stop(); refresh(); }, camshoot(){ Cam.shoot(); }, camagain(){ Cam.buf=null; Cam.draw(); Cam.play(); }, camkeep(){ Cam.keep(); }, camskip(){ Cam.next(); }, camghost(){ Cam.ghost=!Cam.ghost; const g=$('#cam .ghost'), b=$('#cam [data-a=camghost]'); if(g) g.hidden=!Cam.ghost; if(b){ b.classList.toggle('on',Cam.ghost); b.setAttribute('aria-pressed',Cam.ghost); } },
  cshare([id]){ if(Out.ids===id&&Out.files) Out.send(); else Out.make(Pics.list.filter(p=>p.id===id)).then(()=>Out.send()); }, csend(){ Out.send(); },
  cexport(){ if(Pics.closed()){ openSheet('cunlock'); pinFocus(); return; } if(!Pics.mine().length){ toast('There are no photos yet'); return; } openSheet('cexport'); Out.make(Pics.mine()).then(()=>{ if(UI.sheet&&UI.sheet.name==='cexport') redrawSheet(); }); },
  async cdelpic([id]){ await Pics.remove([id]); UI.stack.pop(); buzz(); saved(); toast('Photo deleted'); }, async cdelall(){ await Pics.remove(Pics.mine().map(p=>p.id)); buzz(); saved(); toast('All photos deleted'); },
  async cunlockoff(){ await Pics.setCode(''); buzz(); refresh(); toast('The code is gone'); },
  cremopen([id,d]){ bye(); openSheet('cremind',id,d); }, crembye(){ bye(1); }
};
/* Typing on a page. To show a field, iOS pushes the whole page up, title and all, behind the clock. The page makes room for the keyboard by itself, so the field takes the focus without the push and then moves into the middle */
const TYPES = 'input:not([type=date],[type=time],[type=range],[type=file],[type=checkbox]),textarea';
const typeHere = e => { const l=e.target.closest&&e.target.closest('.sheet.full .field,.sheet.full textarea,.sheet.full .addrow,.sheet.full .pin6'), i=l&&(l.matches(TYPES)?l:$(TYPES,l)); if(!i||i===document.activeElement||e.target.closest('button,select,a,[type=date],[type=time],[type=range],[type=file]')) return; e.preventDefault(); i.focus({preventScroll:true}); };
document.addEventListener('mousedown',typeHere); document.addEventListener('click',typeHere);
const inView = () => { const i=document.activeElement, b=i&&i.matches(TYPES)&&i.closest('.sheet.full .body'); if(!b) return; const r=i.getBoundingClientRect(), q=b.getBoundingClientRect(), s=$('.stick',b), end=s?s.getBoundingClientRect().top:q.bottom; if(r.bottom>end-6||r.top<q.top+6) b.scrollTop+=r.top+r.height/2-(q.top+Math.min(end,q.bottom))/2; };
document.addEventListener('focusin',()=>setTimeout(inView,60)); // from field to field with the keyboard's own arrows
let had={}; document.addEventListener('focusin',e=>{ if(e.target.matches('[type=time],[type=date]')) had={e:e.target,v:e.target.value}; }); // "Reset" in the iPhone's time wheel empties the field, but means: as it was
/* The code goes into six dots, as on the iPhone itself, and acts at the sixth digit. (Hidden text in a normal field makes iOS offer an account password instead of the number pad) */
const pinFocus = () => { const i=$('.sheet [data-pin]'); if(i) i.focus({preventScroll:true}); };
const pinSay = (e,t,bad) => { const l=e.closest('.pin6'), p=$('p',l); e.value=''; e.setAttribute('aria-label',t); $$('i',l).forEach(i=>i.classList.remove('on')); p.textContent=t; p.classList.toggle('bad',!!bad); if(bad) shake($('span',l)); };
let pinBusy=false;
document.addEventListener('input',async e=>{ const t=e.target; if(!t.dataset||!t.dataset.pin||pinBusy) return; const v=t.value=t.value.replace(/\D/g,'').slice(0,6); $$('i',t.closest('.pin6')).forEach((i,n)=>i.classList.toggle('on',n<v.length)); if(v.length<6) return;
  pinBusy=true; const full=new Promise(ok=>setTimeout(ok,180)); try{ // long enough to see the last dot fill
    if(t.dataset.pin==='open'){ const ok=await Pics.unlock(v); await full; if(!ok) return pinSay(t,'Wrong code. Try again',1); buzz(); if(UI.sheet&&UI.sheet.name==='cunlock') goBack(); else redrawSheet(); render(); }
    else if(!UI.form.code){ await full; UI.form.code=v; pinSay(t,'Type it once more'); }
    else if(UI.form.code!==v){ await full; UI.form.code=''; pinSay(t,'That was a different code. Start again',1); }
    else { await Pics.setCode(v); await full; UI.form.code=''; buzz(); saved(); toast('Code set. Forma asks for it next time'); }
  }catch(x){ UI.form.code=''; if(t.isConnected) pinSay(t,'That did not work. Try again',1); } finally{ pinBusy=false; } });
const wrongField = (k,t) => { const e=$('#f-'+k); if(e){ e.scrollIntoView({block:'center'}); wrong(e,t); } };
const sunset = now => { const d=new Date(now), n=Math.floor((d-new Date(d.getFullYear(),0,0))/864e5), h=18.4-2.9*Math.cos(2*Math.PI*(n+10)/365)*1; const e=new Date(d); e.setHours(0,Math.round((h+(new Date(now).getTimezoneOffset()<-60?1:0))*60),0,0); return Math.max(e.getTime(),now+C.rem.sunEvery*6e4+6e4); }; // roughly, for Poland: no sunscreen alarm in the dark
async function putPhoto(id,buf){ const old=Pics.of('prod').filter(p=>p.ref===id).map(p=>p.id); await Pics.add({k:'prod',d:today(),buf,ref:id}); if(old.length) await Pics.remove(old); }

/* ---------- fields and sliders */
document.addEventListener('change',async e=>{ const t=e.target, D1=t.dataset||{};
  if(D1.cv){ let v=t.value.trim(); if(!v&&/\.(n|at|week|month|from|to|start)$/.test(D1.cv)){ v=t===had.e&&had.v||t.defaultValue; if(!v){ refresh(); return; } t.value=v; } if(careSet(D1.cv,v)===false){ toast('Please check this number'); } if(t.matches('select,[type=time],[type=date]')||/\.(age|off|rate)$/.test(D1.cv)) refresh(); else render(); return; }
  if(D1.remat){ const [id,d]=D1.remat.split('|'); if(!t.value) return; setX(d,c=>{ c.at={...(c.at||{}),[id]:t.value}; if(c.later) c.later[id]=null; }); hush(id,d); bye(); closeSheet(); render(); toast('Moved to '+t.value+' today'); return; }
  if(D1.good){ const f=t.files&&t.files[0]; if(!f) return; try{ const b=await shrink(f,640,.82); if(UI.sheet&&UI.sheet.name==='citemedit'){ UI.form.picBuf=b; UI.form.pic=URL.createObjectURL(new Blob([b],{type:'image/jpeg'})); redrawSheet(); } else { await putPhoto(D1.good,b); refresh(); } }catch(x){ toast('This file is not a photo'); } t.value=''; return; }
  if(D1.pnote!=null){ await Pics.edit(D1.pnote,{note:t.value}); return; }
  if(D1.lv){ const v=+t.value; setGood(D1.lv,{lv:{v,d:today()}}); UI.form.lv=undefined; buzz(); refresh(); } });
document.addEventListener('input',e=>{ const t=e.target; if(t.type!=='range') return; const p=(t.value-t.min)/(t.max-t.min)*100; t.style.setProperty('--v',p+'%');
  if(t.dataset.score){ const k=t.dataset.score, box1=t.closest('.score'); if(UI.form.q&&UI.form.q[k]!==+t.value) buzz(); (UI.form.q=UI.form.q||{})[k]=+t.value; box1.classList.remove('none'); $('b',box1).textContent=t.value; }
  if('cmp' in t.dataset){ UI.form.x=+t.value; t.closest('.cmp').style.setProperty('--x',t.value+'%'); }
  if(t.dataset.sense){ const z=UI.form.z=UI.form.z||SENSE.map(()=>0); if(z[+t.dataset.sense]!==+t.value) buzz(); z[+t.dataset.sense]=+t.value; $('b',t.closest('.score')).textContent=t.value; const o=$('#sum1'); if(o) o.textContent=senseOf(z.reduce((a,b)=>a+b,0)).toLowerCase(); }
  if(t.dataset.lv) UI.form.lv=+t.value; });
document.addEventListener('pointerdown',e=>{ const t=e.target; if(t.dataset&&t.dataset.score&&t.closest('.score.none')){ setTimeout(()=>t.dispatchEvent(new Event('input',{bubbles:true})),0); } }); // a tap on the middle counts too
document.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.id==='f-add'){ e.preventDefault(); CARE_ACT.caddlist(); } if(e.key==='Enter'&&e.target.id==='f-pin') CARE_ACT.cunlock(); });
function skinChart(el,k){ const s=[...SKIN,...EYES].find(q=>q.id===k), p=skinSeries(k).slice(-60); if(el.classList.contains('mini')){ const W=el.clientWidth, H=parseInt(el.style.height); el.innerHTML=p.length>1?`<svg height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${drawn(curve(p.slice(-20).map(q=>q.v),W,H,9,1,10),W,H,'ink',6)}</svg>`:''; return; } lineChart(el,{dots:p,line:p,unit:'of 10',c:'ink',name:s.n}); }

/* ---------- reminders. An iPhone web app cannot wake up by itself: while Forma is open it tells you here, and the calendar does it when it is closed */
const shown = { get(){ try{ return JSON.parse(localStorage.getItem('forma-shown'))||{}; }catch(e){ return {}; } }, add(k){ const o=this.get(), old=Date.now()-3*864e5; for(const q in o) if(o[q]<old) delete o[q]; o[k]=Date.now(); try{ localStorage.setItem('forma-shown',JSON.stringify(o)); }catch(e){} }, has(k){ return !!this.get()[k]; } };
const keyOf = r => r.key+(r.snoozed?'|'+r.at:'');
let bannerT;
function banner(r){
  let e=$('#remind'); if(!e){ e=document.createElement('div'); e.id='remind'; e.setAttribute('role','alert'); document.body.append(e); }
  const P={am:'amset',pm:'pmset',week:'scissors',month:'photo',after:'shower',sun:'spf'}[r.id]||routine(r.id).p||'cream';
  e.innerHTML=`<button class="r-m" data-a="cremopen|${r.id}|${r.d}">${pic(P)}<span><b>${esc(r.n)}</b><small>${esc(r.s)}</small></span></button><div><button data-a="${r.id==='sun'?'sunagain':r.id==='after'?'cawdone':`caredone|${r.id}|${r.d}`}">${r.id==='sun'?'Applied':'Done'}</button><button data-a="clater|${r.id}|${r.d}|10">In 10 min</button><button data-a="cremopen|${r.id}|${r.d}">More</button></div>`;
  requestAnimationFrame(()=>e.classList.add('on')); clearTimeout(bannerT); bannerT=setTimeout(bye,8000);
}
// a flick upwards sends the message away
let flick=null; document.addEventListener('pointerdown',e=>{ flick=e.target.closest&&e.target.closest('#remind')?{y:e.clientY}:null; }); document.addEventListener('pointermove',e=>{ if(flick&&e.clientY-flick.y<-18){ flick=null; bye(); } });
function bye(){ clearTimeout(bannerT); const e=$('#remind'); if(e) e.classList.remove('on'); }
const swReady = () => 'serviceWorker' in navigator&&!window.claude?Promise.race([navigator.serviceWorker.ready,new Promise(r=>setTimeout(()=>r(null),1500))]):Promise.resolve(null);
const mayNotify = () => typeof Notification!=='undefined'&&Notification.permission==='granted';
async function askNotes(loud){ if(typeof Notification==='undefined'){ if(loud) toast('Notifications are not available here'); return; } if(Notification.permission==='default'){ try{ await Notification.requestPermission(); }catch(e){} } if(loud){ refresh(); if(mayNotify()) systemNote({id:'am',d:today(),key:'test',n:'Reminders are on',s:'This is how they look.'}); } }
async function systemNote(r){ if(!mayNotify()) return false; const g=await swReady(); if(!g) return false; try{ await g.showNotification(r.n,{body:r.s,tag:'care-'+r.id,icon:'icon-192.png',badge:'icon-192.png',data:{id:r.id,d:r.d},actions:[{action:'done',title:'Done'},{action:'later',title:'In 10 min'}]}); return true; }catch(e){ return false; } }
async function hush(id,d){ // done, skipped or moved: take the notification away and correct the number on the icon
  try{ const g=await swReady(); if(g&&g.getNotifications) for(const n of await g.getNotifications({tag:'care-'+id})) n.close(); }catch(e){} badge(); }
function badge(){ try{ if(!navigator.setAppBadge||!mayNotify()||window.claude) return; const n=dueNow().length; n?navigator.setAppBadge(n):navigator.clearAppBadge(); }catch(e){} }
/* What is running low and the weekly check-in travel with the weekly reminder, so they need none of their own */
function allReminders(d){ const L=remindersOn(S,d,day(d),cLog()), w=L.find(r=>r.id==='week'); if(w){ const n=shopping().filter(q=>q.p&&!q.got).length; if(n) w.s+=', '+many(n,'product')+' to buy'; if(C.check==='week'&&checkDue(d)) w.s+=', skin check-in'; } return L; }
function dueNow(now=Date.now()){
  if(!hasBody(S)||!C.start) return []; const d=today(), L=allReminders(d).filter(r=>r.at<=now&&now-r.at<(r.id==='week'||r.id==='month'?6:3)*36e5), nx=sunNext(now); if(nx!=null&&now>=nx&&C.rem.on) L.push({key:'sun|'+nx,id:'sun',d,at:nx,n:CARE_SAY.sun,s:'Two hours outside. Put on a new layer.',hold:0}); return L;
}
/* Every half minute, and whenever Forma comes back to the front. Only the newest one is shown, and each only once */
function careTickClock(){
  if(!hasBody(S)||!C.start) return; const z=new Date().getTimezoneOffset(), was=localStorage.getItem('forma-zone'); if(was!=null&&+was!==z&&hasBody(S)) toast('New time zone. Your reminders follow the local time');
  if(was==null||+was!==z) try{ localStorage.setItem('forma-zone',z); }catch(e){}
  const s=C.sun; if(s&&s.end&&Date.now()>=s.end){ setC(x=>{ x.sun=null; }); if(!PL()) render(); }
  const L=dueNow().filter(r=>!shown.has(keyOf(r))); badge(); if(!L.length) return; const r=L[L.length-1], there=!UI.sheet&&$('#view .now[data-k$="-'+r.id+'"]'), typing=document.activeElement&&document.activeElement.matches('input:not([type=range]),textarea');
  if(!document.hidden&&!there&&(PL()||Cam.on||UI.sheet||typing)) return; // you are busy: it waits until you are back on a page
  for(const q of L) shown.add(keyOf(q)); if(document.hidden){ if(!r.hold) systemNote(r); return; } if(there) return; banner(r); if(!r.hold&&r.id==='sun') systemNote(r);
}
/* The workout is over: shower and a clean face, unless a routine is about to cover both */
function careAfter(d){ if(!careOn(d)||!C.rem.on||!C.rem.after||d!==today()) return; const by=coveredBy(S,d,day(d)); setX(d,c=>{ c.after=Date.now()+15*6e4; if(by) c.awBy=by; }); if(by){ shown.add('after|'+d); } }
const afterNote = d => { if(!careOn(d)||!C.rem.after||d!==today()) return ''; const by=coveredBy(S,d,day(d)); return note('shower','Shower and clean face',by?`Your ${routine(by).n.toLowerCase()} routine at ${toHM(careTimes(S,d,day(d)).t[by])} covers it.`:'And clean clothes. Forma reminds you in 15 minutes.','sheet|cafter'); };
/* What the day page shows: each routine once, at its time */
function careLine(d,x){
  if(!careOn(d)||C.rem.day1===0) return []; const log=cLog(), T=careTimes(S,d,x), out=[];
  for(const r of routinesOn(d)){ const o=routineOn(r.id,d,x,log); if(!o.need||o.skip) continue; out.push({k:'care-'+r.id,t:T.t[r.id],p:r.p||'cream',night:r.id==='pm',n:r.n+(CARE_ROUTINES[r.id]?' care':''),s:o.begun&&!o.done?`${o.got} of ${o.need} done`:`${r.min||5} minutes, ${many(o.need,'step')}`,b:[['All done',`caredone|${r.id}|${d}`]],done:o.done,open:`sheet|croutine|${r.id}|${d}`,chk:o.done?`careundo|${r.id}|${d}`:`caredone|${r.id}|${d}`}); }
  for(const s of ['week','month']){ const o=groupOn(s,d,x,log); if(!o.need||o.skip||dow(d)!==C.rem.day||(s==='month'&&!o.all.some(q=>q.late===0))) continue; out.push({k:'care-'+s,t:T.t[s]+(s==='month'?1:0),p:s==='week'?'scissors':'photo',n:CARE_SAY[s],s:o.done?'Done':`${o.need-o.got} small tasks`,b:[['Open the list','sheet|cgroup|'+s]],done:o.done,open:'sheet|cgroup|'+s,chk:o.done?`careundo|${s}|${d}`:`caredone|${s}|${d}`}); }
  return out;
}
/* "Tick the earlier ones" on the day page: the same as All done, on a copy of the day that is saved once at the end */
function careSettle(x,id,d){ const log=cLog(), slow=id==='week'||id==='month', o=slow?groupOn(id,d,x,log):routineOn(id,d,x,log), c=x.care=x.care||{}; c.s=c.s||{}; c.t=c.t||{}; for(const q of o.all) if(!q.opt){ if(q.task) c.t[q.id]=1; else (c.s[id]=c.s[id]||{})[q.id]=1; } }
/* A tapped notification: do what its button says, or show the choices */
function openNote(n){ if(!hasBody(S)||!n||!n.id) return; const d=n.d||today(); if(n.act==='done'){ (n.id==='sun'?CARE_ACT.sunagain:n.id==='after'?CARE_ACT.cawdone:CARE_ACT.caredone)([n.id,d]); return; } if(n.act==='later'){ CARE_ACT.clater([n.id,d,10]); return; } bye(); if(!PL()&&n.key!=='test') openSheet('cremind',n.id,d); }
const refreshPics = () => { if(PL()) return; if(UI.tab==='care') render(); if(UI.sheet&&/^c/.test(UI.sheet.name)) redrawSheet(); };
/* The same alerts for alerts.html in Safari, for phones where the calendar does not open inside the app. They travel in the part after #, which never leaves the phone */
const calPack = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
