/* Forma: progress photos. They live only in this phone's own database, never in a backup file and never on a server.
   With a code they are also encrypted (AES-GCM, the key comes from your code), so without it nobody can open them, not even Forma */
const Pics = {
  db:null, key:null, lock:null, list:[], state:'', urls:new Map(), offT:0,
  open(){ return this.db?Promise.resolve(this.db):new Promise((ok,no)=>{ const r=indexedDB.open('forma-photos',1); r.onupgradeneeded=()=>{ r.result.createObjectStore('meta',{keyPath:'id'}); r.result.createObjectStore('data',{keyPath:'id'}); }; r.onsuccess=()=>{ this.db=r.result; this.db.onversionchange=()=>{ this.db.close(); this.db=null; }; ok(this.db); }; r.onerror=()=>no(r.error); }); },
  async run(mode,f){ const db=await this.open(); return new Promise((ok,no)=>{ const t=db.transaction(['meta','data'],mode), q=f(t.objectStore('meta'),t.objectStore('data')); t.oncomplete=()=>ok(q&&q.result); t.onerror=t.onabort=()=>no(t.error); }); },
  async load(){ try{ const a=await this.run('readonly',m=>m.getAll()); this.lock=a.find(q=>q.id==='_lock')||null; this.list=a.filter(q=>q.id!=='_lock').sort((p,q)=>p.d<q.d?-1:p.d>q.d?1:p.at-q.at); this.state='ok'; }catch(e){ this.state='none'; } },
  mine(){ return this.list.filter(p=>p.k!=='prod'); }, of(k){ return this.list.filter(p=>p.k===k); }, closed(){ return !!this.lock&&!this.key; },
  async keyFrom(code,salt){ const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveKey']); return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']); },
  async shut(buf,key){ const iv=crypto.getRandomValues(new Uint8Array(12)); return {iv,buf:await crypto.subtle.encrypt({name:'AES-GCM',iv},key,buf)}; },
  async add({k,d,buf,type='image/jpeg',ref,note}){
    const id='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), meta={id,k,d,at:Date.now(),type,note:note||'',ref:ref||''}, safe=this.lock&&k!=='prod'; if(safe&&!this.key) throw new Error('locked');
    const rec=safe?{id,...await this.shut(buf,this.key)}:{id,buf}; await this.run('readwrite',(m,x)=>{ m.put(meta); x.put(rec); }); await this.load(); return id; },
  async bytes(id){ const r=await this.run('readonly',(m,x)=>x.get(id)); if(!r) return null; if(!r.iv) return r.buf; if(!this.key) return null; return crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv},this.key,r.buf); },
  async url(id){ if(this.urls.has(id)) return this.urls.get(id); const p=this.list.find(q=>q.id===id), b=p&&await this.bytes(id); if(!b) return ''; const u=URL.createObjectURL(new Blob([b],{type:p.type})); this.urls.set(id,u); return u; },
  src(id){ return this.urls.get(id)||''; },
  forget(id){ const u=this.urls.get(id); if(u) URL.revokeObjectURL(u); this.urls.delete(id); },
  async edit(id,o){ const p=this.list.find(q=>q.id===id); if(p){ await this.run('readwrite',m=>{ m.put({...p,...o}); }); await this.load(); } },
  async remove(ids){ Out.drop(); await this.run('readwrite',(m,x)=>{ for(const id of ids){ m.delete(id); x.delete(id); } }); ids.forEach(id=>this.forget(id)); await this.load(); },
  async clear(){ Out.drop(); try{ await this.run('readwrite',(m,x)=>{ m.clear(); x.clear(); }); }catch(e){} for(const id of [...this.urls.keys()]) this.forget(id); this.key=null; await this.load(); },
  async setCode(code){ // every photo is written again with the new key, or without one
    const all=await Promise.all(this.mine().map(async p=>({id:p.id,buf:await this.bytes(p.id)}))); if(all.some(q=>!q.buf)) throw new Error('locked');
    let lock=null, key=null; if(code){ const salt=crypto.getRandomValues(new Uint8Array(16)); key=await this.keyFrom(code,salt); lock={id:'_lock',salt,test:await this.shut(new TextEncoder().encode('forma'),key)}; }
    const out=await Promise.all(all.map(async q=>key?{id:q.id,...await this.shut(q.buf,key)}:q));
    await this.run('readwrite',(m,x)=>{ out.forEach(r=>x.put(r)); if(lock) m.put(lock); else m.delete('_lock'); }); this.key=key; await this.load(); },
  async unlock(code){ if(!this.lock) return true; try{ const key=await this.keyFrom(code,this.lock.salt); await crypto.subtle.decrypt({name:'AES-GCM',iv:this.lock.test.iv},key,this.lock.test.buf); this.key=key; return true; }catch(e){ return false; } },
  close(){ if(!this.lock) return; this.key=null; Out.drop(); for(const p of this.mine()) this.forget(p.id); }
};
document.addEventListener('visibilitychange',()=>{ clearTimeout(Pics.offT); if(document.hidden) Pics.offAt=Date.now(); else if(Pics.lock&&Pics.key&&Pics.offAt&&Date.now()-Pics.offAt>12e4){ Pics.close(); if(typeof refresh==='function'&&!PL()) refresh(); } }); // two minutes away and the photos are locked again

/* A picture in the page loads by itself: <img data-pic="id"> */
const shotImg = (id,cls='',alt='') => `<img class="${cls}" data-pic="${id}" alt="${alt}" ${Pics.src(id)?`src="${Pics.src(id)}"`:''} draggable="false">`;
function loadPics(root=document){ for(const e of root.querySelectorAll('img[data-pic]')) if(!e.getAttribute('src')) Pics.url(e.dataset.pic).then(u=>{ if(u&&e.isConnected) e.src=u; }).catch(()=>{}); }

/* Any photo becomes a JPEG of at most 1440 points: sharp enough to compare, small enough to keep for years */
async function shrink(src,max=1440,q=.88,box){
  const img=src instanceof HTMLVideoElement?src:await createImageBitmap(src).catch(()=>new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=no; i.src=URL.createObjectURL(src); }));
  const W=img.videoWidth||img.width, H=img.videoHeight||img.height, b=box||{x:0,y:0,w:W,h:H}, k=Math.min(1,max/Math.max(b.w,b.h)), c=document.createElement('canvas'); c.width=Math.round(b.w*k); c.height=Math.round(b.h*k);
  c.getContext('2d').drawImage(img,b.x,b.y,b.w,b.h,0,0,c.width,c.height); const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',q)); return blob.arrayBuffer();
}

/* ---------- the camera: an outline to stand in, the last photo as a shadow, and three seconds to relax your face */
const GUIDE = {
  front:'<path d="M50 20C35 20 27 31 27.4 47C27.8 64 36 80 43 86C47 89.4 53 89.4 57 86C64 80 72.2 64 72.6 47C73 31 65 20 50 20Z"/><path class="thin" d="M22 50H78M50 26V84"/>',
  left:'<path d="M36 24C46 15 66 18 71 34C74 46 72 58 66 68L64 88M36 24C31 30 31 36 32.6 41L25 54L30.4 57L29.4 63L32 66C31 72 33 78 41 78L49 77"/><path class="thin" d="M22 45H76"/>',
  eyes:'<path d="M12 50Q24 36 38 47M62 47Q76 36 88 50M12 50Q25 60 38 50M62 50Q75 60 88 50"/><path class="thin" d="M8 66H92M50 30V72"/>'
};
GUIDE.right=`<g transform="matrix(-1 0 0 1 100 0)">${GUIDE.left}</g>`;
const guide = k => `<svg class="guide" viewBox="0 0 100 133" aria-hidden="true"><g transform="translate(0 ${k==='eyes'?14:8})">${GUIDE[k]||''}</g></svg>`;
const Cam = {
  on:false, k:'front', d:null, stream:null, buf:null, url:'', own:false, ghost:true, n:0, t:0,
  async start(k,d){ this.k=k; this.d=d; this.on=true; this.buf=null; this.n=0; const old=Pics.of(k).filter(p=>p.d<d).pop(); this.old=old?await Pics.url(old.id).catch(()=>''):''; this.draw(); await this.play(); },
  /* The camera stays on from the first photo to the last, so iOS asks once and nothing goes dark in between */
  async play(){ this.err=''; if(!this.live()){ try{ this.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:1920},height:{ideal:1440}}}); }catch(e){ this.stream=null; if(!this.on) return; this.err=e&&e.name==='NotAllowedError'?'no':'none'; this.draw(); return; } } if(!this.on){ this.off(); return; } const v=$('#cam video'); if(v&&v.srcObject!==this.stream){ v.srcObject=this.stream; await v.play().catch(()=>{}); } },
  live(){ return !!this.stream&&this.stream.getVideoTracks().some(t=>t.readyState==='live'); },
  off(){ if(this.stream) for(const t of this.stream.getTracks()) t.stop(); this.stream=null; this.n=0; clearInterval(this.t); },
  stop(){ this.on=false; this.off(); const e=$('#cam'); if(e) e.remove(); document.body.classList.remove('dark1'); },
  draw(){
    let e=$('#cam'); if(!e){ e=document.createElement('div'); e.id='cam'; document.body.append(e); document.body.classList.add('dark1'); }
    const q=SHOTS.find(s=>s.id===this.k), i=SHOTS.indexOf(q);
    if(this.buf){ e.innerHTML=`<div class="c-top"><span></span><p>${q.n}</p><span></span></div><div class="c-view"><img src="${this.url}" class="${this.own?'own':''}" alt=""></div><div class="c-foot two"><button class="btn soft" data-a="camagain">Again</button><button class="btn" data-a="camkeep">Keep it</button></div>`; return; }
    e.innerHTML=`<div class="c-top"><button class="round" data-a="camstop" aria-label="Close">${ico('x')}</button><p>${q.n}<small>${i+1} of 4</small></p>${this.old&&!this.err?`<button class="round ${this.ghost?'on':''}" data-a="camghost" aria-label="Show the last photo as a shadow" aria-pressed="${this.ghost}">${ico('layers')}</button>`:'<span></span>'}</div>
    <div class="c-view ${this.err?'off':''}">${this.err?`<div class="c-err">${pic('photo')}<p>${this.err==='no'?'Forma may not use the camera. You can allow it in the iPhone settings, or choose a photo.':'The camera cannot be used here. Take the photo with your camera app, then choose it.'}</p></div>`:`<video playsinline muted autoplay></video>${this.old?`<img class="ghost" src="${this.old}" alt="" ${this.ghost?'':'hidden'}>`:''}${guide(this.k)}<b class="c-n" hidden></b>`}</div>
    <p class="c-say">${q.s}</p>
    <div class="c-foot"><label class="round" aria-label="Choose a photo">${ico('image')}<input type="file" accept="image/*" id="cam-file"></label>${this.err?'<span></span>':'<button class="shot" data-a="camshoot" aria-label="Take the photo in 3 seconds"><i></i></button>'}<button class="round" data-a="camskip" aria-label="Skip this one">${ico('right')}</button></div>`;
    const v=$('video',e); if(v&&this.stream){ v.srcObject=this.stream; v.play().catch(()=>{}); }
  },
  shoot(){ if(this.n||!this.stream) return; const b=$('#cam .c-n'); this.n=3; b.hidden=false; b.textContent=3; buzz(); this.t=setInterval(()=>{ this.n--; if(this.n>0){ b.textContent=this.n; buzz(); return; } clearInterval(this.t); this.grab(); },1000); },
  async grab(){ const v=$('#cam video'), b=$('#cam .c-n'); this.n=0; if(!v||!v.videoWidth) return this.draw(); const W=v.videoWidth, H=v.videoHeight, r=3/4, w=Math.min(W,H*r), h=w/r, p=shrink(v,1440,.9,{x:(W-w)/2,y:(H-h)/2,w,h}); v.pause(); if(b) b.hidden=true; await this.show(await p); },
  async show(buf,own=false){ const u=URL.createObjectURL(new Blob([buf],{type:'image/jpeg'})), im=new Image(); im.src=u; await im.decode().catch(()=>{}); if(!this.on) return; this.buf=buf; this.url=u; this.own=own; this.draw(); }, // ready to be seen before the live picture goes. Your own shot is shown like a mirror, a chosen photo as it is
  async keep(){ try{ await Pics.add({k:this.k,d:this.d,buf:this.buf}); }catch(e){ toast('This photo could not be saved'); return; } buzz(); this.buf=null; this.next(); },
  async next(){ const left=SHOTS.filter(s=>!Pics.of(s.id).some(p=>p.d===this.d)), after=left.find(s=>SHOTS.indexOf(s)>SHOTS.findIndex(q=>q.id===this.k)); if(!after){ const all=!left.length; this.stop(); if(all) careTick('photo',this.d,1); refresh(); toast(all?'All four photos saved':'Photos saved'); return; } refresh(); await this.start(after.id,this.d); }
};
document.addEventListener('visibilitychange',()=>{ if(!Cam.on) return; if(document.hidden) Cam.off(); else if(!Cam.buf){ Cam.draw(); Cam.play(); } }); // no camera behind your back
document.addEventListener('change',async e=>{ if(e.target.id!=='cam-file') return; const f=e.target.files[0]; if(!f) return; try{ await Cam.show(await shrink(f),true); }catch(x){ toast('This file is not a photo'); } });

/* Sends photos to the iPhone's own share sheet, where they can be saved or mailed. Nothing leaves the phone before you choose.
   iOS opens that sheet only straight from a tap, so the files are made ready first and the tap finds them waiting */
const Out = {
  ids:'', files:null,
  async make(ps){ const ids=ps.map(p=>p.id).join(); if(this.ids===ids) return; this.ids=ids; this.files=null; const out=[]; for(const p of ps){ const b=await Pics.bytes(p.id).catch(()=>null); if(b) out.push(new File([b],`forma-${p.d}-${p.k}.jpg`,{type:p.type||'image/jpeg'})); } if(this.ids===ids) this.files=out; },
  send(){ const files=this.files||[]; let can=false; if(!files.length) return; try{ can=!!navigator.canShare&&navigator.canShare({files}); }catch(e){} if(can){ navigator.share({files}).catch(e=>{ if(e.name!=='AbortError') toast('That did not open. Please tap again'); }); return; }
    for(const f of files){ const a=document.createElement('a'); a.href=URL.createObjectURL(f); a.download=f.name; document.body.append(a); a.click(); a.remove(); } },
  drop(){ this.ids=''; this.files=null; }
};
