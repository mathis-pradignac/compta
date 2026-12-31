/* Pilotage comptable Lewys : interface. Dépend de js/engine.js et de SheetJS (js/vendor). */
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});
{
/* ================= socle : utilitaires, stockage, graphiques ================= */
const E=Engine,U=E.util;
// affichée dans un hub : uniquement via l'adresse /embed, dans un cadre
const EMBED=/^\/embed\/?$/.test(location.pathname)&&(()=>{try{return window.self!==window.top}catch(e){return true}})();
if(EMBED)document.documentElement.classList.add('embedded');
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur=U.eur,pct=U.pct,dFr=U.dFr,r2=U.r2,sum=U.sum;
const eurK=v=>{const a=Math.abs(v),s=v<0?'−':'';return a>=1e6?s+(a/1e6).toFixed(1).replace('.',',')+' M€':a>=1e4?s+Math.round(a/1e3)+' k€':a>=1e3?s+(a/1e3).toFixed(1).replace('.',',')+' k€':s+Math.round(a)+' €'};
const sg=v=>(v>0.004?'+':v<-0.004?'−':'')+eur(Math.abs(v));
const cl=v=>v<-0.004?'neg':v>0.004?'pos':'';
const delta=(a,b,inv)=>{if(!b)return'<span class="mute">pas de comparaison</span>';const d=(a-b)/Math.abs(b);const good=inv?d<0:d>0;return`<span class="${Math.abs(d)<0.005?'':good?'pos':'neg'}">${d>0?'▲':'▼'} ${pct(Math.abs(d))}</span> <span class="mute">vs N-1</span>`};
const now=()=>{const d=new Date();return U.ymd(d)+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const RL=c=>E.R[c]?E.R[c].label:c;
const SEV={crit:['!!','crit','Critique'],warn:['!','warn','Attention'],opp:['↗','opp','Opportunité'],info:['i','info','Info']};
const sev=s=>`<span class="bd bd-${SEV[s][1]}"><i>${SEV[s][0]}</i>${SEV[s][2]}</span>`;
const STI={ok:['✓','ok'],late:['!','late'],lost:['×','lost'],new:['+','new'],oneoff:['·','one']};
const badge=s=>`<span class="bd bd-${STI[s][1]}"><i>${STI[s][0]}</i>${E.STATUS[s]}</span>`;
const autTxt=a=>a<1?Math.max(0,Math.round(a*30))+' jours':a.toFixed(1).replace('.',',')+' mois';
const COLS=['var(--s1)','var(--s2)','var(--s3)','var(--s4)','var(--s5)','var(--s6)'];

function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),4200)}
function dialog(html,bind){const d=$('#dlg');d.innerHTML=`<div class="ov"><div class="dl" role="dialog" aria-modal="true">${html}</div></div>`;d.hidden=false;
  const close=()=>{d.hidden=true;d.innerHTML='';document.removeEventListener('keydown',k)};const k=e=>{if(e.key==='Escape')close()};document.addEventListener('keydown',k);
  d.querySelector('.ov').addEventListener('click',e=>{if(e.target.classList.contains('ov'))close()});d.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);
  if(bind)bind(d.querySelector('.dl'),close);const f=d.querySelector('.dl input,.dl select,.dl button.btn:not([data-close])');if(f)f.focus();return close}
function confirmBox(title,text,okLabel,fn){dialog(`<h2>${esc(title)}</h2><p>${text}</p><div class="acts"><button class="btn g" data-close>Annuler</button><button class="btn" id="cfOk">${esc(okLabel)}</button></div>`,(d,close)=>{d.querySelector('#cfOk').onclick=()=>{close();fn()}})}
async function copyText(t,msg){try{await navigator.clipboard.writeText(t);toast(msg||'Copié dans le presse-papiers')}catch(e){dialog(`<h2>Copier le texte</h2><p class="note">La copie automatique est bloquée ici : sélectionnez le texte puis copiez-le.</p><textarea class="in" rows="10" readonly>${esc(t)}</textarea><div class="acts"><button class="btn" data-close>Fermer</button></div>`,d=>{const a=d.querySelector('textarea');a.focus();a.select()})}}
async function saveFile(name,data,fallbackText){
  let dl=null;try{dl=window.claude&&claude.use?await claude.use('downloads'):null}catch(e){}
  if(dl){try{await dl.save({filename:name,data});toast('Fichier « '+name+' » enregistré')}catch(e){if(e&&e.code==='declined')return;if(e&&e.code==='rate_limited'){toast('Un téléchargement est déjà en attente.');return}if(fallbackText!=null)copyText(fallbackText,'Téléchargement indisponible : contenu copié');else toast('Téléchargement indisponible ici.')}return}
  if(!window.claude){try{const b=data instanceof Blob?data:new Blob([data],{type:/\.csv$/i.test(name)?'text/csv;charset=utf-8':'application/octet-stream'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);toast('Fichier « '+name+' » téléchargé');return}catch(e){}}
  if(fallbackText!=null){copyText(fallbackText,'Téléchargement indisponible ici : contenu copié dans le presse-papiers');return}
  toast('Téléchargement indisponible dans cette vue.');
}

/* ---------- stockage : base de l'artifact (privée : propriétaire et éditeurs), sinon navigateur ---------- */
const LS='pilotage-compta-v1';
const canon=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((a,x)=>(a[x]=v[x],a),{}):v);
const Store={db:null,mode:'init',user:null,docs:new Map(),echo:new Map(),chain:Promise.resolve(),pending:0,dirty:new Map(),loadedAt:0,
  async init(onData){
    this.onData=onData;let db=null;
    try{if(window.claude&&claude.use)db=await Promise.race([claude.use('db'),new Promise(r=>setTimeout(()=>r(null),25000))])}catch(e){db=null}
    if(!db&&!window.claude){ // hébergement autonome (Netlify) : serveur protégé par identifiant
      let r=null;try{r=await fetch('/api/me',{credentials:'same-origin',headers:{'X-Lewys':'1'},cache:'no-store'})}catch(e){this.diag={code:'reseau'}}
      if(r)this.diag={code:r.status,json:/json/.test(r.headers.get('content-type')||'')};
      const js=r&&/json/.test(r.headers.get('content-type')||'');
      if(js&&(r.status===200||r.status===401||r.status===503)){this.mode='api';
        if(r.status===200){this.user=(await r.json()).user;try{await this.loadApi()}catch(e){showLogin(e.message);return}onData(true)}
        else{let j={};try{j=await r.json()}catch(e){}showLogin(r.status===503?j.error:'',!!j.setup)}
        return}
    }
    if(!db){this.mode='local';this.loadLocal();if(!window.claude&&location.protocol.startsWith('http')){banner('Serveur non joignable : les données ne sont PAS enregistrées sur le serveur, seulement dans ce navigateur. Voir la section Utilisateurs pour la cause et la solution.');setTimeout(()=>{if(ui.view!=='utilisateurs')serverDialog()},400)}onData(true);return}
    this.db=db;this.mode='db';let first=true;
    const timer=setTimeout(()=>{if(first)banner('Les données mettent du temps à arriver… la connexion continue en arrière-plan.')},10000);
    db.collection('compta').onSnapshot(snap=>{
      let changed=false;
      for(const ch of snap.docChanges()){const id=ch.doc.id;
        if(ch.type==='removed'){if(this.docs.has(id)){this.docs.delete(id);this.echo.delete(id);changed=true}continue}
        const data=ch.doc.data(),js=canon(data);if(this.echo.get(id)===js)continue;
        this.docs.set(id,JSON.parse(JSON.stringify(data)));this.echo.set(id,js);changed=true}
      if(first&&snap.metadata.fromCache&&snap.empty)return;
      if(!snap.metadata.fromCache){clearTimeout(timer);banner('')}
      if(first){first=false;onData(true)}else if(changed)onData(false);
    },err=>{clearTimeout(timer);if(first){first=false;this.mode='local';this.loadLocal();banner('Base de données inaccessible ('+(err&&err.code)+') : les données sont conservées dans ce navigateur uniquement.');onData(true)}});
  },
  async api(method,path,body,raw){
    const h={'X-Lewys':'1'};if(body!==undefined&&!raw)h['Content-Type']='application/json';if(raw&&raw.type)h['Content-Type']=raw.type;if(raw&&raw.name)h['X-File-Name']=encodeURIComponent(raw.name);
    const r=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:h,body:body===undefined?undefined:raw?body:JSON.stringify(body)});
    if(r.status===401){this.user=null;showLogin('Session expirée : reconnectez-vous. Vos dernières modifications seront enregistrées ensuite.');const e=new Error('auth');e.code='auth';throw e}
    if(!r.ok){let m='';try{m=(await r.json()).error}catch(e){}const e=new Error(m||('Erreur serveur '+r.status));e.code='http';e.status=r.status;throw e}
    return r},
  async loadApi(){const r=await this.api('GET','docs');const j=await r.json();this.docs=new Map(Object.entries(j.docs||{}));for(const[id,d]of this.dirty){if(d===null)this.docs.delete(id);else this.docs.set(id,d)}this.loadedAt=Date.now()},
  async login(u,p){const r=await fetch('/api/'+(this.setupMode?'setup':'login'),{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Lewys':'1'},body:JSON.stringify({login:u,password:p})});
    let j={};try{j=await r.json()}catch(e){}if(!r.ok){if(r.status===409&&this.setupMode)showLogin(j.error,false);throw new Error(j.error||'Connexion impossible ('+r.status+')')}this.setupMode=false;this.user=j.user;await this.loadApi();this.queue();return j.user},
  async logout(){if(this.dirty.size){try{await this.flush()}catch(e){}}try{await fetch('/api/logout',{method:'POST',credentials:'same-origin',headers:{'X-Lewys':'1'}})}catch(e){}this.user=null;this.docs=new Map();this.dirty.clear()},
  set(id,data){const js=JSON.stringify(data);this.docs.set(id,JSON.parse(js));
    if(this.mode==='api'){this.dirty.set(id,JSON.parse(js));return this.queue()}
    if(this.mode!=='db'){this.saveLocal();return Promise.resolve()}
    this.echo.set(id,canon(data));this.pending++;
    this.chain=this.chain.then(()=>this.db.doc('compta/'+id).set(JSON.parse(js))).catch(e=>{console.warn(e);toast(e&&e.code==='quota_exceeded'?'Espace de stockage plein : supprimez d’anciennes données.':e&&e.code==='invalid_argument'?'Enregistrement refusé : il faut être propriétaire ou éditeur.':'Enregistrement impossible, réessayez.')}).finally(()=>{this.pending--});
    return this.chain},
  del(id){this.docs.delete(id);if(this.mode==='api'){this.dirty.set(id,null);return this.queue()}
    if(this.mode!=='db'){this.saveLocal();return Promise.resolve()}
    this.echo.delete(id);this.chain=this.chain.then(()=>this.db.doc('compta/'+id).delete()).catch(e=>console.warn(e));return this.chain},
  queue(){this.chain=this.chain.then(()=>this.flush()).catch(()=>{});return this.chain},
  async flush(){if(!this.user)return;syncState(true);
    for(const[id,data]of[...this.dirty]){
      try{if(data===null)await this.api('DELETE','docs/'+id);else await this.api('PUT','docs/'+id,data);if(this.dirty.get(id)===data)this.dirty.delete(id)}
      catch(e){if(e.code!=='auth'){toast('Enregistrement impossible ('+e.message+'), nouvel essai dans 10 secondes.');clearTimeout(this.rt);this.rt=setTimeout(()=>this.queue(),10000)}syncState();return}}
    syncState()},
  async refresh(){if(this.mode!=='api'||!this.user||this.dirty.size||Date.now()-this.loadedAt<60000)return;const before=canon(Object.fromEntries(this.docs));try{await this.loadApi()}catch(e){return}if(canon(Object.fromEntries(this.docs))!==before)this.onData(false)},
  loadLocal(){try{const o=JSON.parse(localStorage.getItem(LS)||'{}');for(const k in o)this.docs.set(k,o[k])}catch(e){}},
  saveLocal(){try{localStorage.setItem(LS,JSON.stringify(Object.fromEntries(this.docs)))}catch(e){toast("Impossible d'enregistrer dans ce navigateur (stockage plein ou bloqué).")}}
};
function syncState(busy){const f=$('#syncSt');if(!f)return;f.textContent=Store.dirty.size?(busy?'Enregistrement…':'Modifications en attente d’enregistrement'):'Toutes les modifications sont enregistrées'}
function showLogin(msg,setup){Store.setupMode=!!setup;document.body.classList.add('locked');$('#login').hidden=false;$('#lgE').textContent=msg||'';$('#lgB').disabled=false;
  $('#lgT').textContent=setup?'Créer le compte administrateur':'Connexion';$('#lgS').textContent=setup?"Premier accès : choisissez l'identifiant et le mot de passe du compte administrateur (8 caractères minimum). Vous ajouterez ensuite les autres utilisateurs dans la section Utilisateurs.":"Espace réservé à l'équipe Lewys.";
  $('#lgCw').hidden=!setup;$('#lgC').required=!!setup;$('#lgP').autocomplete=setup?'new-password':'current-password';$('#lgB').textContent=setup?'Créer le compte':'Se connecter';setTimeout(()=>{const u=$('#lgU');if(u&&!u.value)u.focus();else $('#lgP')&&$('#lgP').focus()},50)}
function hideLogin(){document.body.classList.remove('locked');$('#login').hidden=true;$('#lgP').value=''}
function banner(m){const b=$('#banner');if(b){b.textContent=m;b.hidden=!m}ui.banner=m}

/* ---------- état ---------- */
const st={ready:false,tx:[],settings:{},rules:{},imports:[],fc:null,inv:[],ign:[],alloc:{}};
const ui={view:'synthese',per:{mode:'fy',fy:null,from:'',to:''},banner:'',op:{q:'',dir:'all',rub:'',chk:false,page:0},cl:{q:'',f:'all',sort:'ht',dir:-1},pr:{q:'',f:'all',page:0},seg:'auto',plOpen:[],ai:null,bilanT:''};
let D=null,cache={};
const memo=(k,f)=>k in cache?cache[k]:(cache[k]=f());
function fromDocs(){
  const m=Store.docs.get('meta')||{};st.settings={...(m.settings||{})};st.rules=JSON.parse(JSON.stringify(m.rules||{}));st.imports=m.imports||[];st.fc=m.fc?JSON.parse(JSON.stringify(m.fc)):null;st.ign=Array.isArray(m.ign)?[...m.ign]:[];st.alloc=JSON.parse(JSON.stringify(m.alloc||{}));
  const tx=[],inv=[];for(const[id,d]of Store.docs){if(id.startsWith('tx-'))tx.push(...(d.rows||[]));else if(id.startsWith('inv-'))inv.push({...d,id:id.slice(4)})}
  tx.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.id<b.id?-1:1));st.tx=tx;st.inv=inv.sort((a,b)=>a.date<b.date?1:-1);
}
let metaT=null;
function saveMeta(now){clearTimeout(metaT);const go=()=>Store.set('meta',{v:1,settings:st.settings,rules:st.rules,imports:st.imports.slice(-40),fc:st.fc,ign:st.ign,alloc:st.alloc});if(now)return go();metaT=setTimeout(go,700)}
function saveMonths(months){const by={};for(const t of st.tx){const m=t.date.slice(0,7);if(months.has(m))(by[m]=by[m]||[]).push(t)}let p=Promise.resolve();[...months].sort().forEach(m=>{p=by[m]?Store.set('tx-'+m,{rows:by[m]}):Store.del('tx-'+m)});return p}
function recompute(){cache={};const ig=new Set(st.ign);const tx=ig.size?st.tx.filter(t=>!ig.has(t.id)):st.tx;D=tx.length?E.compute(tx,{settings:st.settings,rules:st.rules}):null;
  if(D)for(const c of D.clients.values()){const mk=(st.alloc[c.key]||{}).marks;if(c.status!=='late'||!mk)continue;const ms=U.monthsRange(U.mk(c.nextDue),U.mk(D.last));if(ms.length&&ms.every(m=>mk[m]&&mk[m].type)){c.status='ok';c.due=0;c.missed=0}}}
function monthSig(tx){const o={};for(const t of tx){const m=t.date.slice(0,7);(o[m]=o[m]||[]).push(t.id+'|'+t.label+'|'+t.tags+'|'+t.com)}for(const m in o)o[m]=o[m].join('\n');return o}
function setRule(key,patch,silent){const r={...(st.rules[key]||{}),...patch};for(const k in r)if(r[k]===''||r[k]==null)delete r[k];if(Object.keys(r).length)st.rules[key]=r;else delete st.rules[key];saveMeta();recompute();if(!silent)render()}

/* ---------- période ---------- */
function period(){
  if(!D)return null;const p=ui.per;let from,to,label;
  if(p.mode==='12m'){to=D.last;from=U.addMonths(U.mk(D.last),-11)+'-01';label='12 derniers mois'}
  else if(p.mode==='all'){from=D.first;to=D.last;label='Depuis la création'}
  else if(p.mode==='custom'&&p.from&&p.to&&p.from<=p.to){from=p.from;to=p.to;label='Du '+dFr(from)+' au '+dFr(to)}
  else{const fy=D.fys.find(x=>x.id===p.fy)||E.fyOf(D,D.last);from=fy.start;to=fy.end;label=fy.label;p.fy=fy.id;if(p.mode!=='fy')p.mode='fy'}
  const toEff=to<D.last?to:D.last,fromEff=from>D.first?from:D.first;
  return{from,to,toEff,fromEff,label,prev:{from:U.addYears(from,-1),to:U.addYears(toEff,-1)},months:toEff>=fromEff?U.monthsRange(U.mk(fromEff),U.mk(toEff)):[]};
}
const P=()=>memo('P',period);
function setPer(p){ui.per=p;delete cache.P;delete cache.recos;ui.op.page=0;render()}
const PL=(f,t)=>memo('pl'+f+t,()=>E.pl(D,f,t));
const BIL=T=>memo('bil'+T,()=>E.bilan(D,T));
const CASH=()=>memo('cash',()=>E.cashSeries(D));
const MON=(f,t)=>memo('mon'+f+t,()=>E.monthly(D,f,t));
const HYP=()=>memo('hyp',()=>{const d=E.forecastDefaults(D);const h={...d,...(st.fc||{})};h.ext={...d.ext,...((st.fc&&st.fc.ext)||{})};h._def=d;return h});
const FC=(k='c')=>memo('fc'+k,()=>E.forecast(D,HYP(),k==='p'?{newF:.5,churnF:2,extF:1.1,oneF:.7}:k==='o'?{newF:1.5,churnF:.5,extF:.97,oneF:1.2}:{}));
const bankAt=d=>{const s=CASH();if(!s.length)return+(st.settings.opening||0);if(d<s[0].d)return+(st.settings.opening||0);const x=s.find(z=>z.d>=d);return x&&x.d===d?x.bal:(x?s[s.indexOf(x)-1].bal:s[s.length-1].bal)};
const outAvg=(n=3)=>memo('oa'+n,()=>{const end=U.mk(D.last),ms=U.monthsRange(U.addMonths(end,-n),U.addMonths(end,-1));const m=MON(ms[0]+'-01',U.eom(ms[ms.length-1]));return sum(m,x=>x.out)/Math.max(1,m.length)});

/* ---------- graphiques SVG ---------- */
const charts=new Map();const ro=new ResizeObserver(es=>{for(const e of es){const f=charts.get(e.target);if(f)f()}});
function chart(id,draw){const el=document.getElementById(id);if(!el)return;let w=0;const f=()=>{const W=Math.floor(el.clientWidth);if(W&&W!==w){w=W;draw(el,W)}};charts.set(el,f);ro.observe(el)}
const tip=()=>$('#tip');
function showTip(e,h){const t=tip();t.innerHTML=h;t.style.display='block';const w=t.offsetWidth,hh=t.offsetHeight;let x=e.clientX+14,y=e.clientY+14;if(x+w>innerWidth-8)x=e.clientX-w-14;if(y+hh>innerHeight-8)y=e.clientY-hh-14;t.style.left=Math.max(4,x)+'px';t.style.top=Math.max(4,y)+'px'}
function hideTip(){tip().style.display='none'}
const trow=(c,n,v,ln)=>`<div class="tr"><i style="background:${c}${ln?';height:3px':''}"></i><span>${esc(n)}</span><b>${esc(v)}</b></div>`;
function ticks(min,max,n=4){if(!isFinite(min)||!isFinite(max))return[0,1];if(min===max){max=min+1}const sp=max-min,s0=sp/n,mg=10**Math.floor(Math.log10(s0)),f=s0/mg,step=(f<1.5?1:f<3?2:f<7?5:10)*mg;const a=Math.floor(min/step)*step,b=Math.ceil(max/step-1e-9)*step;const t=[];for(let v=a;v<=b+step/2;v+=step)t.push(Math.round(v/step)*step);return t}
function legend(items){return`<div class="lg">${items.map(i=>`<span><i class="${i.t||''}" style="${i.t==='da'?'color:'+i.c:'background:'+i.c}"></i>${esc(i.n)}</span>`).join('')}</div>`}
function barChart(el,W,o){
  const H=o.h||250,pl=58,pr=10,pt=10,pb=26,n=o.labels.length,iw=Math.max(10,W-pl-pr),ih=H-pt-pb,S=o.series,fmt=o.fmt||eur;
  if(!n){el.innerHTML='<p class="empty">Aucune donnée sur la période.</p>';return}
  const vals=[];if(o.stack)o.labels.forEach((_,i)=>{let p=0,m=0;S.forEach(s=>{const v=s.values[i]||0;v>=0?p+=v:m+=v});vals.push(p,m)});else S.forEach(s=>vals.push(...s.values));
  if(o.line)vals.push(...o.line.values);
  const t=ticks(Math.min(0,...vals),Math.max(0,...vals)),y0=t[0],y1=t[t.length-1],Y=v=>pt+ih-(v-y0)/(y1-y0)*ih,bw=iw/n,gw=Math.max(2,bw*(o.stack?.6:.74)),sw=o.stack?gw:gw/S.length;
  let g=`<rect class="hov" x="0" y="${pt}" width="0" height="${ih}"/>`;
  t.forEach(v=>g+=`<line x1="${pl}" x2="${W-pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl${v===0?' z':''}"/><text x="${pl-8}" y="${(Y(v)+4).toFixed(1)}" class="ax" text-anchor="end">${esc(eurK(v))}</text>`);
  o.labels.forEach((_,i)=>{const x0=pl+i*bw+(bw-gw)/2;let up=0,dn=0;
    S.forEach((s,j)=>{const v=s.values[i]||0;if(Math.abs(v)<0.5)return;let ya,yb;const x=o.stack?x0:x0+j*sw;
      if(o.stack){if(v>=0){ya=Y(up+v);yb=Y(up);up+=v}else{ya=Y(dn);yb=Y(dn+v);dn+=v}}else{ya=Y(Math.max(0,v));yb=Y(Math.min(0,v))}
      const gap=o.stack?1:1;g+=`<rect x="${(x+(o.stack?0:gap)).toFixed(1)}" y="${(ya+(o.stack?1:0)).toFixed(1)}" width="${Math.max(1,sw-(o.stack?0:2*gap)).toFixed(1)}" height="${Math.max(1,yb-ya-(o.stack?2:0)).toFixed(1)}" rx="${Math.min(3,sw/3).toFixed(1)}" fill="${(s.fills&&s.fills[i])||s.color}"/>`})});
  if(o.line){const pts=o.line.values.map((v,i)=>[(pl+i*bw+bw/2).toFixed(1),Y(v).toFixed(1)]);g+=`<path d="M${pts.map(p=>p.join(',')).join('L')}" fill="none" stroke="${o.line.color}" stroke-width="2"${o.line.dash?' stroke-dasharray="5 4"':''}/>`;if(n<=40)g+=pts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${o.line.color}" stroke="var(--card)" stroke-width="2"/>`).join('')}
  const every=Math.max(1,Math.ceil(n*48/iw));o.labels.forEach((lb,i)=>{if(i%every===0)g+=`<text x="${(pl+i*bw+bw/2).toFixed(1)}" y="${H-7}" class="ax" text-anchor="middle">${esc(o.fx?o.fx(lb):lb)}</text>`});
  el.innerHTML=`<svg width="${W}" height="${H}" role="img" aria-label="${esc(o.title||'Graphique')}">${g}</svg>`;
  const svg=el.firstChild,hov=svg.querySelector('.hov');
  svg.addEventListener('pointermove',e=>{const r=svg.getBoundingClientRect(),i=Math.floor((e.clientX-r.left-pl)/bw);if(i<0||i>=n){hideTip();hov.setAttribute('width',0);return}
    hov.setAttribute('x',pl+i*bw);hov.setAttribute('width',bw);
    showTip(e,`<b>${esc(o.tx?o.tx(o.labels[i]):o.labels[i])}</b>`+S.map(s=>trow(s.color,s.name,fmt(s.values[i]||0))).join('')+(o.line&&o.line.values[i]!=null?trow(o.line.color,o.line.name,fmt(o.line.values[i]||0),1):''))});
  svg.addEventListener('pointerleave',()=>{hideTip();hov.setAttribute('width',0)});
}
function lineChart(el,W,o){
  const H=o.h||240,pl=58,pr=o.pr||14,pt=12,pb=26,n=o.x.length,iw=Math.max(10,W-pl-pr),ih=H-pt-pb,fmt=o.fmt||eur;
  if(!n){el.innerHTML='<p class="empty">Aucune donnée sur la période.</p>';return}
  const all=o.series.flatMap(s=>s.values.filter(v=>v!=null));const t=ticks(Math.min(o.zero===false?Infinity:0,...all),Math.max(...all,o.zero===false?-Infinity:0)),y0=t[0],y1=t[t.length-1];
  const X=i=>pl+(n<=1?iw/2:i/(n-1)*iw),Y=v=>pt+ih-(v-y0)/(y1-y0)*ih;
  let g='';t.forEach(v=>g+=`<line x1="${pl}" x2="${W-pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl${v===0?' z':''}"/><text x="${pl-8}" y="${(Y(v)+4).toFixed(1)}" class="ax" text-anchor="end">${esc(eurK(v))}</text>`);
  if(o.band!=null){const b=o.band;g+=`<rect x="${X(b).toFixed(1)}" y="${pt}" width="${(W-pr-X(b)).toFixed(1)}" height="${ih}" fill="var(--soft)"/><text x="${(X(b)+6).toFixed(1)}" y="${pt+14}" class="ax">${esc(o.bandLabel||'')}</text>`}
  for(const s of o.series){let d='',pen=false;s.values.forEach((v,i)=>{if(v==null){pen=false;return}d+=(pen?'L':'M')+X(i).toFixed(1)+','+Y(v).toFixed(1);pen=true});
    if(s.area){const fi=s.values.findIndex(v=>v!=null),li=s.values.length-1-[...s.values].reverse().findIndex(v=>v!=null);g+=`<path d="${d}L${X(li).toFixed(1)},${Y(Math.max(y0,0)).toFixed(1)}L${X(fi).toFixed(1)},${Y(Math.max(y0,0)).toFixed(1)}Z" fill="${s.color}" fill-opacity=".12"/>`}
    g+=`<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.w||2}" stroke-linejoin="round"${s.dash?' stroke-dasharray="6 5"':''}/>`;
    if(s.end){let li=s.values.length-1;while(li>0&&s.values[li]==null)li--;g+=`<circle cx="${X(li).toFixed(1)}" cy="${Y(s.values[li]).toFixed(1)}" r="4" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>`}}
  const lab=o.fx||(x=>x);const k=Math.max(1,Math.ceil(n/Math.max(2,Math.floor(iw/90))));for(let i=0;i<n;i+=k)g+=`<text x="${X(i).toFixed(1)}" y="${H-7}" class="ax" text-anchor="${i===0?'start':'middle'}">${esc(lab(o.x[i]))}</text>`;
  g+=`<line class="cx" x1="0" x2="0" y1="${pt}" y2="${pt+ih}" stroke="var(--mute)" stroke-width="1" opacity="0"/>`;
  el.innerHTML=`<svg width="${W}" height="${H}" role="img" aria-label="${esc(o.title||'Graphique')}">${g}<g class="dots"></g></svg>`;
  const svg=el.firstChild,cx=svg.querySelector('.cx'),dots=svg.querySelector('.dots');
  svg.addEventListener('pointermove',e=>{const r=svg.getBoundingClientRect();let i=Math.round((e.clientX-r.left-pl)/iw*(n-1));if(n<=1)i=0;if(i<0||i>=n){hideTip();cx.setAttribute('opacity',0);dots.innerHTML='';return}
    cx.setAttribute('x1',X(i));cx.setAttribute('x2',X(i));cx.setAttribute('opacity',.6);
    dots.innerHTML=o.series.filter(s=>s.values[i]!=null).map(s=>`<circle cx="${X(i)}" cy="${Y(s.values[i])}" r="4" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>`).join('');
    showTip(e,`<b>${esc((o.tx||lab)(o.x[i]))}</b>`+o.series.filter(s=>s.values[i]!=null).map(s=>trow(s.color,s.name,fmt(s.values[i]),1)).join(''))});
  svg.addEventListener('pointerleave',()=>{hideTip();cx.setAttribute('opacity',0);dots.innerHTML=''});
}
function hbars(items,o={}){const fmt=o.fmt||eur;const M=o.max||Math.max(...items.map(i=>Math.abs(i.v)),1);if(!items.length)return'<p class="empty">Aucune donnée.</p>';
  return`<div class="hbs">${items.map(i=>`<div class="hb"${i.k?` data-k="${esc(i.k)}"`:''}><span class="hl" title="${esc(i.l)}">${esc(i.l)}</span><span class="ht"><span class="hf" style="width:${Math.max(.6,Math.abs(i.v)/M*100).toFixed(1)}%;background:${i.c||o.color||'var(--s1)'}"></span></span><span class="hv">${esc(fmt(i.v))}${i.s?`<small>${esc(i.s)}</small>`:''}</span></div>`).join('')}</div>`}
const fxM=m=>U.mLabel(m);const txM=m=>U.mLong(m);const fxD=d=>d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(2,4);const txD=d=>dFr(d);
/* ================= coque, import, vues financières ================= */
const VIEWS=[['synthese','Synthèse'],['resultat','Compte de résultat'],['bilan','Bilan'],['tresorerie','Trésorerie & CAF'],['previsionnel','Prévisionnel'],['clients','Clients & paiements'],['segments','Segmentation'],['charges','Charges'],['tva','TVA'],['conseils','Recommandations'],['operations','Opérations'],['parametres','Paramétrage'],['utilisateurs','Utilisateurs']];
const V={};
const kpi=(l,v,d,hl)=>`<div class="kpi${hl?' hl':''}"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div>${d?`<div class="d">${d}</div>`:''}</div>`;
const bannerHTML=()=>`<div class="banner" id="banner"${ui.banner?'':' hidden'}>${esc(ui.banner)}</div>`;

function renderNav(){
  const late=D?[...D.clients.values()].filter(c=>c.status==='late').length:0;
  $('#nav').innerHTML=VIEWS.map(([id,l])=>`<a href="#${id}" class="${ui.view===id?'on':''}${id==='clients'&&late?' hc':''}"${ui.view===id?' aria-current="page"':''}>${esc(l)}${id==='clients'&&late?`<span class="cnt" title="${late} client(s) en retard">${late}</span>`:''}</a>`).join('')+
  `<div class="foot">${Store.mode==='db'?'Données enregistrées dans la base privée de cette page (vous et les éditeurs).':Store.mode==='api'?'Données enregistrées sur le serveur sécurisé, accès par identifiant.<br><span id="syncSt">Toutes les modifications sont enregistrées</span>':Store.mode==='local'?'Données conservées dans ce navigateur uniquement.':''}${st.imports.length?'<br>Dernier import : '+esc(dFr(st.imports[st.imports.length-1].at.slice(0,10))):''}</div>`;
}
function updateHeader(){
  $('#coName').textContent=(st.settings.company||'Lewys')+' · Pilotage financier';
  $('#coSub').textContent=D?`${D.tx.length} opérations · données au ${dFr(D.last)}`:st.ready?'Aucune donnée importée':'Chargement…';
  $('#imp').disabled=!st.ready;$('#who').hidden=!(Store.mode==='api'&&Store.user);if(Store.user)$('#whoN').textContent=Store.user.name+(Store.user.role==='admin'?' (admin)':'');
  const sel=$('#per');if(!D){sel.innerHTML='<option>Aucune période</option>';sel.disabled=true;$('#perCustom').hidden=true;return}
  sel.disabled=false;P();
  const opts=[...D.fys].reverse().filter(f=>f.start<=D.last).map(f=>['fy:'+f.id,f.label]).concat([['12m','12 derniers mois'],['all','Depuis la création'],['custom','Période personnalisée…']]);
  const cur=ui.per.mode==='fy'?'fy:'+ui.per.fy:ui.per.mode;
  sel.innerHTML=opts.map(([v,l])=>`<option value="${esc(v)}"${v===cur?' selected':''}>${esc(l)}</option>`).join('');
  $('#perCustom').hidden=ui.per.mode!=='custom';if(ui.per.mode==='custom'){$('#pf').value=ui.per.from||'';$('#pt').value=ui.per.to||''}
}
function render(){
  renderNav();hideTip();charts.clear();ro.disconnect();
  const main=$('#main');
  if(!st.ready){main.innerHTML='<p style="padding:40px 0">Chargement de la comptabilité…</p>';updateHeader();return}
  updateHeader();
  if(!D&&ui.view!=='utilisateurs'){main.innerHTML=emptyHTML();bindEmpty();return}
  const v=V[ui.view]?ui.view:'synthese';
  try{main.innerHTML=bannerHTML()+V[v].html();V[v].after&&V[v].after()}catch(e){console.error(e);main.innerHTML=`<div class="card"><h2>Erreur d'affichage</h2><p class="note">${esc(e.message)}</p></div>`}
}
function go(v){if(location.hash!=='#'+v)location.hash=v;else{ui.view=v;render()}}

/* ---------- import ---------- */
async function readFile(file){
  if(!window.XLSX)throw new Error("Le lecteur de fichiers Excel n'a pas pu être chargé. Vérifiez la connexion puis rechargez la page.");
  const csv=/\.(csv|txt)$/i.test(file.name);
  const wb=csv?XLSX.read(await file.text(),{type:'string',raw:true}):XLSX.read(await file.arrayBuffer(),{type:'array'});
  let best=null,err='';
  for(const n of wb.SheetNames){const rows=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null});const p=E.parseSheet(rows);if(p.error){err=p.error;continue}if(!best||p.rows.length>best.rows.length)best=p}
  if(!best)throw new Error(err||'Fichier illisible.');return best;
}
async function importFile(file){
  if(!st.ready||!file)return;
  let p;try{p=await readFile(file)}catch(e){dialog(`<h2>Import impossible</h2><p>${esc(e.message)}</p><div class="acts"><button class="btn" data-close>Fermer</button></div>`);return}
  if(!p.rows.length){toast('Aucune opération trouvée dans ce fichier.');return}
  const dd=st.settings.dropDup!==false;let rows=p.rows,drop=[];if(dd){const x=E.dropTwins(rows);rows=x.rows;drop=x.dropped}
  const m=E.merge(st.tx,rows);let old=[];if(dd){const x=E.dropTwins(m.tx);if(x.dropped.length){old=x.dropped;m.tx=x.rows}}
  const ds=p.rows.map(r=>r.date).sort();const all=drop.concat(old);
  const inn=sum(p.rows.filter(r=>r.amt>0),r=>r.amt),out=-sum(p.rows.filter(r=>r.amt<0),r=>r.amt);const todo=m.added+m.updated+old.length;
  dialog(`<h2>Importer « ${esc(file.name)} »</h2><p class="note">${p.rows.length} opérations du ${dFr(ds[0])} au ${dFr(ds[ds.length-1])} · ${eur(inn)} encaissés, ${eur(out)} décaissés${p.skipped?` · ${p.skipped} ligne(s) ignorée(s) : date ou montant illisible`:''}</p>
  <div class="kpis">${kpi('Nouvelles',String(m.added),'',true)}${kpi('Mises à jour',String(m.updated),'libellés, tags, commentaires')}${kpi('Déjà présentes',String(m.same),'ignorées')}${all.length?kpi('Doublons écartés',String(all.length),eur(sum(all,t=>t.amt),2)):''}</div>
  ${all.length?`<details><summary>${all.length} doublon(s) probable(s) écarté(s)</summary><p class="note">Opérations sans libellé ni tag identiques (date, intitulé, montant) à une opération déjà catégorisée : ce sont des doublons de synchronisation de l'outil de pré-comptabilité. Pensez à les supprimer à la source. Réglage dans Paramétrage.</p><div class="scroll"><table><tbody>${all.map(t=>`<tr><td>${dFr(t.date)}</td><td>${esc(t.lib)}</td><td class="n">${eur(t.amt,2)}</td></tr>`).join('')}</tbody></table></div></details>`:''}
  <p class="note">Une opération déjà importée est reconnue par sa date, son intitulé et son montant : elle n'est jamais dupliquée. Vous pouvez donc réimporter un export qui chevauche le précédent.</p>
  <div class="acts"><button class="btn g" data-close>Annuler</button><button class="btn" id="goImp"${todo?'':' disabled'}>${todo?'Importer':'Rien de nouveau'}</button></div>`,(d,close)=>{
    d.querySelector('#goImp').onclick=async()=>{close();
      const a=monthSig(st.tx),b=monthSig(m.tx);const ch=new Set([...Object.keys(a),...Object.keys(b)].filter(k=>a[k]!==b[k]));
      const wasLast=D?E.fyOf(D,D.last).id:null;let fileId=null;
      if(Store.mode==='api'){fileId=Date.now().toString(36)+Math.random().toString(36).slice(2,8);try{await Store.api('PUT','files/'+fileId,file,{type:file.type||'application/octet-stream',name:file.name})}catch(e){fileId=null;if(e.code!=='auth')toast("Import enregistré, mais le fichier d'origine n'a pas pu être archivé.")}}
      st.tx=m.tx;st.imports.push({at:now(),file:file.name,n:p.rows.length,added:m.added,updated:m.updated,dup:all.length,from:ds[0],to:ds[ds.length-1],fileId,size:file.size,by:Store.user?Store.user.name:''});
      recompute();if(D&&ui.per.mode==='fy'&&(!wasLast||ui.per.fy===wasLast))ui.per.fy=E.fyOf(D,D.last).id;delete cache.P;
      render();toast(`Import terminé : ${m.added} nouvelle(s) opération(s), ${m.updated} mise(s) à jour${all.length?`, ${all.length} doublon(s) écarté(s)`:''}.`);
      await saveMonths(ch);await saveMeta(true)}});
}
function emptyHTML(){return`${bannerHTML()}<div class="hd"><div><h1>Importez votre export bancaire pour démarrer</h1><p class="sub">Déposez l'export de votre banque ou de votre outil de pré-comptabilité. Tous les états se construisent automatiquement, puis se mettent à jour à chaque nouvel export.</p></div></div>
<div class="drop" id="drop"><h2>Glissez votre fichier ici</h2><p class="note">Excel (.xlsx) ou CSV. Colonnes reconnues : Date, Intitulé, Montant TTC (ou Débit / Crédit), et si présentes Label, Tags, Commentaire, Banque.</p><button class="btn" id="dropBtn">Choisir un fichier</button></div>
<div class="g3" style="margin-top:16px"><div class="card"><h3>Classement automatique</h3><p class="note">Chaque libellé est rattaché à une rubrique du plan comptable avec son taux de TVA. Les prélèvements groupés sont ventilés client par client.</p></div><div class="card"><h3>États et indicateurs</h3><p class="note">Compte de résultat, bilan, trésorerie, CAF, prévisionnel, suivi des paiements clients, segmentation et recommandations.</p></div><div class="card"><h3>Sans doublon</h3><p class="note">Réimportez un export qui chevauche le précédent : les opérations connues sont reconnues et seulement mises à jour.</p></div></div>`}
function bindEmpty(){$('#dropBtn').onclick=()=>$('#file').click()}

/* ---------- SYNTHÈSE ---------- */
V.synthese={html(){
  const p=P(),pl=PL(p.from,p.toEff),pp=PL(p.prev.from,p.prev.to);
  const bank=bankAt(D.last),bank30=bankAt(U.addDays(D.last,-30));
  const cs=[...D.clients.values()],act=cs.filter(c=>c.recurring&&(c.status==='ok'||c.status==='late')),mrr=sum(act,c=>c.mrr),late=cs.filter(c=>c.status==='late');
  const oa=outAvg(3),aut=oa?bank/oa:0;
  const title=pl.rn>=0?`${p.label} : ${eur(pl.ca)} de chiffre d'affaires et ${eur(pl.rn)} de résultat net estimé`:`${p.label} : perte estimée de ${eur(-pl.rn)} pour ${eur(pl.ca)} de chiffre d'affaires`;
  const cp=E.clientPeriod(D,p.from,p.to);
  const ch=Object.entries(pl.byRub).filter(([k,v])=>v<0&&E.R[k].kind==='pl').map(([k,v])=>({l:RL(k),v:-v,s:pl.ca?pct(-v/pl.ca,1)+' du CA':''})).sort((a,b)=>b.v-a.v).slice(0,7);
  const rc=recos().slice(0,4);
  return`<div class="hd"><div><h1>${esc(title)}</h1><p class="sub">Trésorerie de ${eur(bank)} au ${dFr(D.last)} · marge d'EBE ${pct(pl.ebePct,1)} · ${act.length} clients récurrents pour ${eur(mrr)} HT par mois.</p></div><div class="acts"><a class="btn g" href="#conseils">Recommandations</a></div></div>
  <div class="kpis">${kpi('Trésorerie',eur(bank),`<span class="${cl(bank-bank30)}">${sg(bank-bank30)}</span> sur 30 jours`,true)}${kpi("Chiffre d'affaires HT",eur(pl.ca),delta(pl.ca,pp.ca))}${kpi('Résultat net estimé',eur(pl.rn),`marge nette ${pct(pl.rnPct,1)}`)}${kpi('EBE',eur(pl.ebe),`${pct(pl.ebePct,1)} du CA · ${delta(pl.ebe,pp.ebe)}`)}${kpi('Revenu récurrent',eur(mrr),`par mois · ${act.length} clients actifs`)}${kpi('Autonomie',autTxt(aut),`de décaissements (${eurK(oa)}/mois)`)}</div>
  <div class="card"><h2>Chiffre d'affaires, charges et résultat par mois</h2><p class="note">Montants HT rattachés à la date d'encaissement ou de paiement. Le résultat mensuel est avant impôt sur les sociétés.</p>${legend([{n:'CA HT',c:'var(--s1)'},{n:'Charges HT',c:'var(--s2)'},{n:'Résultat',c:'var(--s3)',t:'ln'}])}<div class="chart" id="cMon"></div></div>
  <div class="g2"><div class="card"><h2>Trésorerie et projection à 6 mois</h2><p class="note">Solde bancaire en fin de mois, puis scénario central du prévisionnel.</p>${legend([{n:'Réalisé',c:'var(--s1)',t:'ln'},{n:'Prévision',c:'var(--s1)',t:'da'}])}<div class="chart" id="cCash"></div></div>
  <div class="card"><h2>À faire maintenant</h2>${rc.map(recoHTML).join('')||'<p class="empty">Rien d’urgent.</p>'}<p style="margin:10px 0 0"><a href="#conseils">Toutes les recommandations</a></p></div></div>
  <div class="g2"><div class="card"><h2>Premiers clients de la période</h2><p class="note">CA HT et part du chiffre d'affaires · ${pct(cp.top5)} réalisés par les 5 premiers.</p>${hbars(cp.rows.slice(0,7).map(r=>({l:r.c.name,v:r.ht,s:pct(r.share,1)})))}</div>
  <div class="card"><h2>Où part l'argent</h2><p class="note">Principales charges HT de la période et leur poids dans le CA.</p>${hbars(ch,{color:'var(--s2)'})}</div></div>
  ${late.length?`<div class="card"><h2>${late.length} paiement${late.length>1?'s':''} client à relancer</h2><p class="note">Clients en prélèvement ou virement régulier dont l'échéance habituelle est dépassée.</p>${lateTable(late)}</div>`:''}`},
 after(){const p=P();
  chart('cMon',(el,W)=>{const m=MON(p.fromEff,p.toEff);barChart(el,W,{title:'CA, charges et résultat mensuels',labels:m.map(x=>x.m),series:[{name:'CA HT',values:m.map(x=>x.ca),color:'var(--s1)'},{name:'Charges HT',values:m.map(x=>x.charges),color:'var(--s2)'}],line:{name:'Résultat avant IS',values:m.map(x=>x.res),color:'var(--s3)'},fx:fxM,tx:txM})});
  chart('cCash',(el,W)=>{const end=U.mk(D.last),ms=U.monthsRange(U.addMonths(end,-11)<U.mk(D.first)?U.mk(D.first):U.addMonths(end,-11),end);const F=FC('c').months.slice(0,6);
    const x=ms.concat(F.map(f=>f.m)),h=ms.map(m=>bankAt(m===end?D.last:U.eom(m))).concat(F.map(()=>null)),f=ms.map((m,i)=>i===ms.length-1?h[i]:null).concat(F.map(f=>f.cash));
    lineChart(el,W,{title:'Trésorerie',x,series:[{name:'Solde réalisé',values:h,color:'var(--s1)',area:true,end:true},{name:'Prévision',values:f,color:'var(--s1)',dash:true}],fx:fxM,tx:txM,band:ms.length-1,bandLabel:'prévision'})});
 }};
function lateTable(late){return`<div class="scroll"><table class="stack"><thead><tr><th>Client</th><th>Échéance attendue</th><th class="n">Retard</th><th class="n">Montant estimé</th><th>Dernier paiement</th><th></th></tr></thead><tbody>${late.sort((a,b)=>b.due-a.due).map(c=>`<tr><td>${esc(c.name)}</td><td>${dFr(c.nextDue)}</td><td class="n">${c.daysLate} j</td><td class="n">${eur(c.due)}</td><td>${dFr(c.last)} · ${esc(c.channel)}</td><td><button class="btn g s" data-relance="${esc(c.key)}">Copier la relance</button></td></tr>`).join('')}</tbody></table></div>`}
function relanceText(c){const co=st.settings.company||'notre société';return`Objet : Règlement en attente – ${c.name}\n\nBonjour,\n\nSauf erreur de notre part, nous n'avons pas encore reçu votre règlement habituel, attendu aux alentours du ${dFr(c.nextDue)} (montant estimé : ${eur(c.due,2)} TTC). Votre dernier règlement nous est parvenu le ${dFr(c.last)}.\n\nPourriez-vous vérifier de votre côté et nous indiquer la date de paiement prévue ? Si le règlement a été effectué entre-temps, merci de ne pas tenir compte de ce message.\n\nBien cordialement,\n${co}`}

/* ---------- COMPTE DE RÉSULTAT ---------- */
const PLDEF=[['ca',"Chiffre d'affaires HT",x=>x.ca,'t',['ca']],['st','Sous-traitance & freelances',x=>-x.st,'n',['st']],['marge','Marge brute',x=>x.marge,'t'],
 ['ext','Autres achats et charges externes',x=>-x.ext,'n',['ext']],['va','Valeur ajoutée',x=>x.va,'t'],['subv',"Subventions d'exploitation",x=>x.subv,'n',['subv']],
 ['impot','Impôts et taxes',x=>-x.impot,'n',['impot']],['sal','Salaires et rémunérations',x=>-x.sal,'n',['sal']],['soc','Charges sociales',x=>-x.soc,'n',['soc']],
 ['ebe',"Excédent brut d'exploitation (EBE)",x=>x.ebe,'k'],['autprod','Autres produits',x=>x.autprod,'n',['autprod']],['dot','Dotations aux amortissements',x=>-x.dot,'n',['dot']],
 ['re',"Résultat d'exploitation",x=>x.re,'t'],['rf','Résultat financier',x=>x.rf,'n',['prfin','finch']],['rcai','Résultat courant avant impôt',x=>x.rcai,'t'],
 ['exc','Charges exceptionnelles (amendes, pénalités)',x=>-x.excch,'n',['excch']],['is','Impôt sur les sociétés (estimé)',x=>x.is!=null?-x.is:null,'n'],
 ['rn','Résultat net',x=>x.rn!=null?x.rn:null,'k'],['caf',"Capacité d'autofinancement (CAF)",x=>x.caf!=null?x.caf:null,'t']];
const aggR=(a,b)=>memo('agg'+a+b,()=>{const rub={},tag={};for(const l of D.lines){const r=E.R[l.rub];
  if(r.kind==='immo'){if(l.d>b)continue;const t=tag.immo=tag.immo||{};t[l.k]=(t[l.k]||0)-E.dotation({lines:[l],S:D.S},a,b);continue}
  if(l.d<a||l.d>b||r.kind!=='pl')continue;rub[l.rub]=(rub[l.rub]||0)+l.ht;const t=tag[l.rub]=tag[l.rub]||{};t[l.k]=(t[l.k]||0)+l.ht}return{rub,tag}});
function plFlat(){
  const p=P(),T=PL(p.from,p.toEff),N1=PL(p.prev.from,p.prev.to);
  const cols=p.months.length<=13?p.months.map(m=>{const a=m+'-01'<p.fromEff?p.fromEff:m+'-01',b=U.eom(m)>p.toEff?p.toEff:U.eom(m);return{m,a,b,x:E.plRaw(D,a,b)}}):[];
  const rg=[...cols.map(c=>[c.a,c.b]),[p.from,p.toEff],[p.prev.from,p.prev.to]];const A=rg.map(([a,b])=>aggR(a,b));
  const nz=v=>v.some(x=>Math.abs(x||0)>0.5);const tot=v=>Math.abs(v[v.length-2]||0)+Math.abs(v[v.length-1]||0)/100;
  const open=id=>ui.plOpen.includes(id),out=[];
  const tagRows=(rub,depth)=>{const keys=new Set();A.forEach(a=>Object.keys(a.tag[rub]||{}).forEach(k=>keys.add(k)));
    [...keys].map(k=>({k,vals:A.map(a=>(a.tag[rub]||{})[k]||0)})).filter(x=>nz(x.vals)).sort((x,y)=>tot(y.vals)-tot(x.vals))
      .forEach(x=>{const ti=D.tags.get(x.k);out.push({id:'K:'+rub+':'+x.k,l:ti?ti.name:x.k,depth,vals:x.vals,leaf:true,rub,key:x.k})})};
  for(const[id,l,f,t,lines]of PLDEF){
    const vals=[...cols.map(c=>f(c.x)),f(T),f(N1)];if(t==='n'&&!nz(vals.slice(-2)))continue;
    const nid='L:'+id;const exp=!!lines;out.push({id:nid,l,t,depth:0,vals,exp,open:exp&&open(nid)});
    if(!exp||!open(nid))continue;
    if(id==='dot'){tagRows('immo',1);continue}
    const rubs=E.RUB.filter(r=>lines.includes(r.line)).map(r=>r.code).filter(c=>nz(A.map(a=>a.rub[c]||0))).sort((x,y)=>tot(A.map(a=>a.rub[y]||0))-tot(A.map(a=>a.rub[x]||0)));
    if(rubs.length>1)rubs.forEach(c=>{const rid='R:'+c;out.push({id:rid,l:RL(c),depth:1,vals:A.map(a=>a.rub[c]||0),exp:true,open:open(rid)});if(open(rid))tagRows(c,2)});
    else if(rubs.length)tagRows(rubs[0],1);
  }
  return{p,T,N1,cols,rows:out};
}
function plTable(){
  const{p,T,cols,rows}=plFlat();const f=v=>v==null?'':(Math.abs(v)<0.5?'–':eur(v));const n=cols.length;
  const head=`<tr><th>${esc(p.label)}</th>${cols.map(c=>`<th class="n">${esc(fxM(c.m))}</th>`).join('')}<th class="n">Total</th><th class="n">% CA</th><th class="n">N-1</th><th class="n">Variation</th></tr>`;
  const body=rows.map(r=>{const v=r.vals[n],nn=r.vals[n+1];const key=r.t==='t'||r.t==='k';const vr=v!=null&&nn!=null&&Math.abs(nn)>0.5?(Math.abs(v)-Math.abs(nn))/Math.abs(nn):null;
    const lab=r.exp?`<button class="tg" aria-expanded="${r.open}">${esc(r.l)}</button>`:r.leaf?`<button class="lk" data-ops="${esc(r.rub)}|${esc(r.key)}" title="Voir les opérations">${esc(r.l)}</button>`:esc(r.l);
    return`<tr class="${r.depth?'d'+r.depth:r.t||''}"${r.exp?` data-tog="${esc(r.id)}"`:''}><td>${lab}</td>${r.vals.slice(0,n).map(x=>`<td class="n${key&&x!=null&&x<-0.5?' neg':''}">${f(x)}</td>`).join('')}<td class="n${key&&v<-0.5?' neg':''}">${f(v)}</td><td class="n">${v!=null&&T.ca?pct(v/T.ca,1):''}</td><td class="n">${f(nn)}</td><td class="n">${vr==null?'':`<span class="${Math.abs(v-nn)<0.5?'':v>nn?'pos':'neg'}">${vr>=0?'+':'−'}${pct(Math.abs(vr))}</span>`}</td></tr>`}).join('');
  return`<table class="sticky pl">${head}${body}</table>`;
}
function bindPl(){
  const box=$('#plT');
  box.onclick=e=>{const o=e.target.closest('[data-ops]');if(o){const[rub,...k]=o.dataset.ops.split('|');opsDialog(rub,k.join('|'));return}
    const tr=e.target.closest('tr[data-tog]');if(!tr)return;const id=tr.dataset.tog;ui.plOpen=ui.plOpen.includes(id)?ui.plOpen.filter(x=>x!==id):[...ui.plOpen,id];
    const sl=box.scrollLeft;box.innerHTML=plTable();box.scrollLeft=sl;const b=box.querySelector(`tr[data-tog="${CSS.escape(id)}"] .tg`);if(b)b.focus({preventScroll:true})};
}
function opsDialog(rub,key){const p=P();const ls=D.lines.filter(l=>l.k===key&&(rub==='immo'?l.rub==='immo':l.rub===rub)&&l.d>=p.from&&l.d<=p.toEff).sort((a,b)=>a.d<b.d?1:-1);const ti=D.tags.get(key);
  dialog(`<h2>${esc(ti?ti.name:key)}</h2><p class="note">${esc(RL(rub))} · ${esc(p.label)} · ${ls.length} opération${ls.length>1?'s':''}</p>
  <div class="scroll"><table><thead><tr><th>Date</th><th>Intitulé</th><th class="n">HT</th><th class="n">TVA</th><th class="n">TTC</th></tr></thead><tbody>${ls.map(l=>`<tr><td>${dFr(l.d)}</td><td>${esc(D.tx[l.i].lib)}${D.U[l.i].keys.length>1?' <span class="tag">ventilé</span>':''}${l.est?' <span class="tag">estimé</span>':''}</td><td class="n">${eur(l.ht,2)}</td><td class="n">${eur(l.vat,2)}</td><td class="n">${eur(l.ttc,2)}</td></tr>`).join('')}<tr class="t"><td colspan="2">Total</td><td class="n">${eur(sum(ls,l=>l.ht),2)}</td><td class="n">${eur(sum(ls,l=>l.vat),2)}</td><td class="n">${eur(sum(ls,l=>l.ttc),2)}</td></tr></tbody></table></div>
  <div class="acts">${rub!=='immo'?`<button class="btn g" id="opGo">Voir dans Opérations</button>`:''}<button class="btn" data-close>Fermer</button></div>`,(d,close)=>{const g=d.querySelector('#opGo');if(g)g.onclick=()=>{close();ui.op={...ui.op,q:ti?ti.name:'',rub:'',page:0};go('operations')}})}
const plAoa=()=>{const{p,cols,rows}=plFlat();const n=cols.length;return[[p.label,...cols.map(c=>U.mLong(c.m)),'Total','N-1'],...rows.map(r=>['   '.repeat(r.depth)+r.l,...r.vals.slice(0,n).map(v=>v==null?'':r2(v)),r2(r.vals[n]??0),r2(r.vals[n+1]??0)])]};
/* ---------- tendance de la marge nette (EBE) : 3 derniers mois complets ---------- */
function margeTrend(){return memo('mgt',()=>{const end=U.mk(D.last),full=D.last===U.eom(end)?end:U.addMonths(end,-1),f0=U.mk(D.first);if(full<f0)return null;
  const a=U.addMonths(full,-7),all=U.monthsRange(a<f0?f0:a,full).map(m=>{const x=E.plRaw(D,m+'-01',U.eom(m));return{m,ca:x.ca,marge:x.ebe}});
  const tot=xs=>{const ca=sum(xs,x=>x.ca),mg=sum(xs,x=>x.marge);return{ca,mg,tx:ca>0?mg/ca:null}};
  const l3=all.slice(-3),L=tot(l3),Q=all.length>=6?tot(all.slice(-6,-3)):null;
  const today=U.mk(U.ymd(new Date())),cx=end>full?E.plRaw(D,end+'-01',D.last):null,cur=cx?{m:end,ca:cx.ca,marge:cx.ebe,lab:end>=today?'en cours':'incomplet'}:null;
  return{all,cur,old:end<today?today:null,l3,L,Q,dd:Q?r2(L.mg-Q.mg):null,g:Q&&Q.mg>0?(L.mg-Q.mg)/Q.mg:null,slope:l3.length===3?(l3[2].marge-l3[0].marge)/2:null,pts:Q&&Q.tx!=null&&L.tx!=null?(L.tx-Q.tx)*100:null}})}
const CURC='color-mix(in srgb,var(--s1) 42%,transparent)';
const sgPct=v=>(v>=0?'+':'−')+pct(Math.abs(v),1);
function margeHTML(){const t=margeTrend();if(!t)return'';const n=t.l3.length,per=U.mLong(t.l3[0].m)+' à '+U.mLong(t.l3[n-1].m);
  const amt=t.dd==null?'':t.g!=null&&t.L.mg>=0?pct(Math.abs(t.g),1):eur(Math.abs(t.dd));const verdict=t.dd==null?'Tendance de la marge nette (EBE)':t.g!=null&&Math.abs(t.g)<0.02?'La marge nette (EBE) est stable sur 3 mois':`La marge nette (EBE) ${t.dd>=0?'progresse':'recule'} de ${amt} sur 3 mois`;
  const rows=t.l3.map(x=>{const i=t.all.indexOf(x),b=i>0?t.all[i-1]:null,d=b?x.marge-b.marge:null;return`<tr><td>${esc(U.mLong(x.m))}</td><td class="n">${eur(x.ca)}</td><td class="n">${eur(x.marge)}</td><td class="n">${d==null?'–':`<span class="${cl(d)}">${sg(d)}${b.marge>0?' ('+sgPct(d/b.marge)+')':''}</span>`}</td><td class="n">${x.ca>0?pct(x.marge/x.ca,1):'–'}</td></tr>`}).join('');
  return`<div class="card" id="mgCard"><h2>${esc(verdict)}</h2><p class="note">Marge nette = EBE : ce qui reste du CA HT et des subventions après sous-traitance, charges externes, impôts et taxes, salaires et charges sociales. ${/^[ao]/.test(per)?"D'":'De '}${esc(per)} (derniers mois complets)${t.Q?', comparé aux 3 mois précédents':''}. Ce bloc ne dépend pas de la période choisie en haut de page.${t.cur?` <b>${esc(U.mLong(t.cur.m).replace(/^./,c=>c.toUpperCase()))} est ${t.cur.lab}</b> (données au ${dFr(D.last)}) : affiché pour information, il n'entre pas dans les calculs.`:''}${t.old?` Importez un export plus récent pour voir ${esc(U.mLong(t.old))}.`:''}</p>
  <div class="kpis">${kpi('Marge nette (EBE), '+n+' derniers mois',eur(t.L.mg),t.Q?'contre '+eur(t.Q.mg)+' les 3 mois précédents':'',true)}${kpi('Croissance de la marge nette',t.dd==null?'–':t.g!=null&&t.L.mg>=0?sgPct(t.g):sg(t.dd),t.dd==null?'historique insuffisant pour comparer':'vs 3 mois précédents')}${kpi('Rythme mensuel',t.slope==null?'–':sg(t.slope),'par mois en moyenne sur les 3 mois')}${kpi('Taux de marge nette',t.L.tx==null?'–':pct(t.L.tx,1),t.pts==null?'':`<span class="${cl(t.pts)}">${(t.pts>=0?'+':'−')+Math.abs(t.pts).toFixed(1).replace('.',',')} pt</span> vs 3 mois précédents`)}</div>
  <div class="g2" style="margin-bottom:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,540px),1fr))"><div>${legend([{n:'Marge nette du mois',c:'var(--s1)'},...(t.cur?[{n:'Mois '+t.cur.lab+' (non compté)',c:CURC}]:[]),...(t.all.length>=5?[{n:'Moyenne sur 3 mois',c:'var(--s2)',t:'ln'}]:[])])}<div class="chart" id="cMg"></div></div>
  <div class="scroll"><table class="stack"><thead><tr><th>Mois</th><th class="n">CA HT</th><th class="n">Marge nette (EBE)</th><th class="n">vs mois précédent</th><th class="n">Taux</th></tr></thead><tbody>${rows}${t.cur?`<tr class="mute"><td>${esc(U.mLong(t.cur.m))} <span class="tag a" style="margin:0">${t.cur.lab}</span></td><td class="n">${eur(t.cur.ca)}</td><td class="n">${eur(t.cur.marge)}</td><td class="n">–</td><td class="n">${t.cur.ca>0?pct(t.cur.marge/t.cur.ca,1):'–'}</td></tr>`:''}</tbody></table></div></div></div>`}
function margeChart(){const t=margeTrend();if(!t)return;const k=t.all.length>=5?2:0,s=t.all.slice(k),S=t.cur?[...s,t.cur]:s;
  chart('cMg',(el,W)=>barChart(el,W,{title:'Marge nette (EBE) mensuelle',labels:S.map(x=>x.m),series:[{name:'Marge nette (EBE)',values:S.map(x=>x.marge),color:'var(--s1)',fills:S.map(x=>x===t.cur?CURC:null)}],...(k?{line:{name:'Moyenne sur 3 mois',values:s.map((_,i)=>r2(sum(t.all.slice(i,i+3),x=>x.marge)/3)),color:'var(--s2)'}}:{}),fx:fxM,tx:m=>txM(m)+(t.cur&&m===t.cur.m?' ('+t.cur.lab+')':''),h:230}))}
V.resultat={html(){
  const p=P(),T=PL(p.from,p.toEff);
  return`<div class="hd"><div><h1>Résultat net estimé : ${eur(T.rn)}${T.ca?` (${pct(T.rnPct,1)} du CA)`:''}</h1><p class="sub">${esc(p.label)} · marge brute ${pct(T.margePct,1)}, EBE ${eur(T.ebe)} (${pct(T.ebePct,1)}), impôt sur les sociétés estimé ${eur(T.is)}${T.carry?` après imputation de ${eur(T.carry)} de déficits antérieurs`:''}. Cliquez sur une ligne pour la déplier, sur un libellé pour voir ses opérations.</p></div>
  <div class="acts"><button class="btn g" id="plAll">Tout déplier</button><button class="btn g" id="plNone">Tout replier</button><button class="btn g" id="plX">Exporter (Excel)</button><button class="btn g" id="plC">Copier</button></div></div>
  ${margeHTML()}
  <div class="card"><div class="scroll" id="plT">${plTable()}</div>
  <p class="note" style="margin-top:12px">Comptabilité de trésorerie : produits et charges sont rattachés à la date du mouvement bancaire, montants HT recalculés avec les taux de TVA de chaque rubrique (modifiables dans Paramétrage). IS estimé au taux ${st.settings.reducedIS===false?'normal de 25 %':'réduit de 15 % jusqu’à 42 500 € de bénéfice, 25 % au-delà'} ; amendes réintégrées (non déductibles).</p></div>
  <div class="g2"><div class="card"><h2>Structure des produits et des charges</h2><p class="note">Pour 100 € de chiffre d'affaires sur la période.</p>${hbars([{l:'Sous-traitance',v:T.st,c:'var(--s2)'},{l:'Charges externes',v:T.ext,c:'var(--s2)'},{l:'Personnel (salaires + charges)',v:T.sal+T.soc,c:'var(--s2)'},{l:'Impôts, taxes, amortissements',v:T.impot+T.dot,c:'var(--s2)'},{l:'Résultat avant impôt',v:Math.max(0,T.rcai),c:'var(--s3)'}].map(x=>({...x,v:T.ca?x.v/T.ca*100:0})),{fmt:v=>v.toFixed(1).replace('.',',')+' €',max:100})}</div>
  <div class="card"><h2>Évolution mensuelle de l'EBE</h2><p class="note">EBE = CA + subventions − sous-traitance − charges externes − impôts et taxes − personnel.</p><div class="chart" id="cEbe"></div></div></div>`},
 after(){const p=P();bindPl();margeChart();
  $('#plAll').onclick=()=>{const ids=PLDEF.filter(d=>d[4]).map(d=>'L:'+d[0]);const rs=E.RUB.filter(r=>r.line==='ext'||r.line==='ca').map(r=>'R:'+r.code);ui.plOpen=[...ids,...rs];$('#plT').innerHTML=plTable()};
  $('#plNone').onclick=()=>{ui.plOpen=[];$('#plT').innerHTML=plTable()};
  $('#plC').onclick=()=>copyText(plAoa().map(r=>r.map(v=>typeof v==='number'?String(v).replace('.',','):v).join('\t')).join('\n'));
  $('#plX').onclick=()=>exportXlsx('Compte de resultat.xlsx',[['Compte de résultat',plAoa()]]);
  chart('cEbe',(el,W)=>{const m=p.months.map(x=>{const a=x+'-01'<p.fromEff?p.fromEff:x+'-01',b=U.eom(x)>p.toEff?p.toEff:U.eom(x);return{m:x,e:E.plRaw(D,a,b).ebe}});barChart(el,W,{title:'EBE mensuel',labels:m.map(x=>x.m),series:[{name:'EBE',values:m.map(x=>x.e),color:'var(--s1)'}],fx:fxM,tx:txM,h:230})});
 }};
function exportXlsx(name,sheets){if(!window.XLSX){toast('Export Excel indisponible.');return}const wb=XLSX.utils.book_new();sheets.forEach(([n,a])=>XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(a),n.slice(0,31)));const buf=XLSX.write(wb,{type:'array',bookType:'xlsx'});saveFile(name,new Blob([buf]))}

/* ---------- BILAN ---------- */
V.bilan={html(){
  const p=P();let T=ui.bilanT&&ui.bilanT>=D.first?(ui.bilanT>D.last?D.last:ui.bilanT):p.toEff;
  const B=BIL(T),f=B.fy,T1=U.addDays(f.start,-1),B1=T1>=D.first?BIL(T1):null;
  const A=B.A,Pa=B.P,A1=B1?B1.A:{},P1=B1?B1.P:{};
  const L=(l,k,o,o1,t='n',neg)=>({l,v:(neg?-1:1)*(o[k]||0),v1:B1?(neg?-1:1)*(o1[k]||0):null,t});
  const H=l=>({l,h:1});
  const act=[H('Actif immobilisé'),L('Immobilisations corporelles (brut)','immoBrut',A,A1),L('Amortissements cumulés','amort',A,A1,'d',1),L('Immobilisations nettes','immoNet',A,A1,'t'),H('Actif circulant'),L('Créance de TVA','tvaCreance',A,A1),L("Acomptes d'IS à imputer",'isCreance',A,A1),L("Compte d'attente (débiteur)",'attD',A,A1),L('Virements internes en cours','virD',A,A1),L('Associés – comptes débiteurs','ccaD',A,A1),L('Disponibilités (banque)','bank',A,A1),L('Total actif','total',A,A1,'k')];
  const pas=[H('Capitaux propres'),L('Capital social','capital',Pa,P1),L('Report à nouveau','ran',Pa,P1),L("Résultat de l'exercice (estimé)",'res',Pa,P1),L('Total capitaux propres','cp',Pa,P1,'t'),H('Dettes'),L('Emprunts','emprunt',Pa,P1),L("Comptes courants d'associés",'cca',Pa,P1),L('Dette de TVA','tva',Pa,P1),L("Impôt sur les sociétés à payer",'is',Pa,P1),L("Compte d'attente (créditeur)",'attC',Pa,P1),L('Virements internes en cours','virC',Pa,P1),L('Total dettes','dettes',Pa,P1,'t'),L('Total passif','total',Pa,P1,'k')];
  const tb=rows=>`<table><thead><tr><th></th><th class="n">${dFr(T)}</th>${B1?`<th class="n">${dFr(T1)}</th>`:''}</tr></thead><tbody>${rows.filter(r=>r.h||r.t!=='n'||Math.abs(r.v)>0.5||Math.abs(r.v1||0)>0.5).map(r=>r.h?`<tr><td colspan="3" style="font-weight:600;padding-top:16px">${esc(r.l)}</td></tr>`:`<tr class="${r.t}"><td>${esc(r.l)}</td><td class="n">${eur(r.v)}</td>${B1?`<td class="n">${eur(r.v1)}</td>`:''}</tr>`).join('')}</tbody></table>`;
  const FR=Pa.cp+Pa.emprunt+Pa.cca-A.immoNet,BFR=(A.tvaCreance+A.isCreance+A.attD+A.virD+A.ccaD)-(Pa.tva+Pa.is+Pa.attC+Pa.virC);
  const inv=invStatus().filter(i=>i.st!=='paid');
  return`<div class="hd"><div><h1>Capitaux propres : ${eur(Pa.cp)} au ${dFr(T)}</h1><p class="sub">Bilan simplifié reconstitué à partir des flux bancaires · ${B.ok?'<span class="ok">actif = passif ✓</span>':'<span class="neg">écart à vérifier</span>'} · ${esc(f.label)}.</p></div>
  <div class="acts"><label class="f" style="min-width:180px">Bilan au<input type="date" id="bT" value="${T}" min="${D.first}" max="${D.last}"></label><button class="btn g" id="biX">Exporter (Excel)</button></div></div>
  <div class="kpis">${kpi('Fonds de roulement',eur(FR),'ressources stables − immobilisations')}${kpi('Besoin en fonds de roulement',eur(BFR),BFR<0?'négatif : vos dettes fiscales financent l’activité':'à financer')}${kpi('Trésorerie nette',eur(FR-BFR),'= FR − BFR = solde bancaire',true)}${kpi('Autonomie financière',pct(Pa.total?Pa.cp/Pa.total:0),'capitaux propres / total bilan')}</div>
  <div class="g2"><div class="card"><h2>Actif</h2>${tb(act)}</div><div class="card"><h2>Passif</h2>${tb(pas)}</div></div>
  <div class="card"><h2>Lecture du bilan</h2><p class="note">Construit en partie double à partir de chaque mouvement bancaire : TVA collectée et déductible ventilée, matériel immobilisé et amorti sur ${st.settings.amortYears||3} ans, impôt sur les sociétés provisionné, résultats des exercices précédents en report à nouveau. Les factures clients non encaissées ne sont pas au bilan (comptabilité de trésorerie)${inv.length?` : ${inv.length} facture(s) suivie(s) restent dues pour ${eur(sum(inv,i=>i.rest))} TTC (engagement hors bilan)`:''}.</p></div>`},
 after(){$('#bT').onchange=e=>{ui.bilanT=e.target.value;render()};
  $('#biX').onclick=()=>{const T=$('#bT').value,B=BIL(T);const a=[['Actif',''],...Object.entries({'Immobilisations brutes':B.A.immoBrut,'Amortissements':-B.A.amort,'Créance de TVA':B.A.tvaCreance,"Acomptes d'IS":B.A.isCreance,"Compte d'attente":B.A.attD,'Disponibilités':B.A.bank,'Total actif':B.A.total}),['',''],['Passif',''],...Object.entries({'Capital':B.P.capital,'Report à nouveau':B.P.ran,'Résultat':B.P.res,'Emprunts':B.P.emprunt,"Comptes courants d'associés":B.P.cca,'Dette de TVA':B.P.tva,'IS à payer':B.P.is,"Compte d'attente":B.P.attC,'Total passif':B.P.total})];exportXlsx('Bilan '+T+'.xlsx',[['Bilan',a]])};
 }};

/* ---------- RAPPROCHEMENT BANCAIRE ---------- */
function recon(){const rb=st.settings.realBal||{};const d=rb.date&&rb.date<=D.last?rb.date:D.last;const has=rb.amount!==undefined&&rb.amount!==''&&rb.amount!==null;const calc=bankAt(d);return{d,has,real:has?+rb.amount:null,calc,gap:has?r2(+rb.amount-calc):null}}
function reconHTML(){const R0=recon();const dups=E.dupGroups(D.tx);const ex=st.tx.filter(t=>st.ign.includes(t.id));
  return`<div class="card" id="recon"><h2>Rapprochement bancaire</h2><p class="note">Saisissez le solde affiché par votre banque : l'écart avec le solde calculé à partir des exports doit être nul.</p>
  <div class="fg" style="max-width:520px"><label class="f">Date du solde<input type="date" class="in" id="rbD" value="${R0.d}" max="${D.last}"></label><label class="f">Solde réel en banque (€)<input type="number" step="0.01" class="in" id="rbA" value="${R0.has?R0.real:''}" inputmode="decimal"></label></div>
  ${R0.has?`<div class="kpis" style="margin-top:12px">${kpi('Solde calculé',eur(R0.calc,2),'au '+dFr(R0.d))}${kpi('Solde bancaire',eur(R0.real,2),'saisi')}${kpi('Écart',eur(R0.gap,2),Math.abs(R0.gap)<0.01?'<span class="pos">rapproché ✓</span>':'à expliquer',true)}</div>`:''}
  ${R0.has&&Math.abs(R0.gap)>=0.01?`<h3 style="margin-top:6px">Causes possibles</h3><ul class="note" style="padding-inline-start:20px"><li>Opérations passées en banque après la dernière ligne de l'export, ou encore en attente.</li><li>Solde du compte avant la première opération de l'export (actuellement ${eur(+st.settings.opening||0,2)}). <button class="btn g s" id="rbOpen">Reporter l'écart dans le solde d'ouverture</button></li>${dups.length?`<li>Opérations présentes plusieurs fois à l'identique (même date, intitulé et montant) : vérifiez qu'il s'agit bien de paiements distincts, sinon excluez les copies.</li>`:''}</ul>
  ${dups.length?`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Intitulé</th><th class="n">Montant</th><th class="n">Fois</th><th class="n">Si doublon</th><th></th></tr></thead><tbody>${dups.map((g,i)=>`<tr><td>${dFr(g.date)}</td><td>${esc(g.lib)}</td><td class="n">${eur(g.amt,2)}</td><td class="n">${g.n}</td><td class="n">${eur(-g.amt*(g.n-1),2)}</td><td><button class="btn g s" data-exdup="${i}">Exclure les copies</button></td></tr>`).join('')}</tbody></table></div>`:''}`:''}
  ${ex.length?`<details style="margin-top:12px"><summary>${ex.length} opération(s) exclue(s) des calculs</summary><div class="scroll"><table><tbody>${ex.map(t=>`<tr><td>${dFr(t.date)}</td><td>${esc(t.lib)}</td><td class="n">${eur(t.amt,2)}</td><td><button class="btn g s" data-unex="${esc(t.id)}">Réintégrer</button></td></tr>`).join('')}</tbody></table></div></details>`:''}</div>`}
function bindRecon(){const save=()=>{st.settings.realBal={date:$('#rbD').value||D.last,amount:$('#rbA').value===''?'':+$('#rbA').value};saveMeta();delete cache.recos;render()};
  $('#rbD').onchange=save;$('#rbA').onchange=save;
  const o=$('#rbOpen');if(o)o.onclick=()=>{const g=recon().gap;st.settings.opening=r2((+st.settings.opening||0)+g);saveMeta();recompute();render();toast("Solde d'ouverture ajusté de "+eur(g,2))};
  const dups=E.dupGroups(D.tx);$$('[data-exdup]').forEach(b=>b.onclick=()=>{const g=dups[+b.dataset.exdup];st.ign=[...new Set([...st.ign,...g.ids.slice(1)])];saveMeta();recompute();render();toast((g.n-1)+' copie(s) exclue(s) des calculs')});
  $$('[data-unex]').forEach(b=>b.onclick=()=>{st.ign=st.ign.filter(x=>x!==b.dataset.unex);saveMeta();recompute();render();toast('Opération réintégrée')});
}

/* ---------- TRÉSORERIE & CAF ---------- */
V.tresorerie={html(){
  const p=P(),cs=CASH().filter(x=>x.d>=p.fromEff&&x.d<=p.toEff);const m=MON(p.fromEff,p.toEff);
  const inn=sum(m,x=>x.inn),out=sum(m,x=>x.out);const low=cs.reduce((a,b)=>b.bal<a.bal?b:a,cs[0]||{bal:0,d:p.toEff});
  const bank=bankAt(D.last),oa=outAvg(3);const end=U.mk(D.last),m3=MON(U.addMonths(end,-3)+'-01',U.eom(U.addMonths(end,-1)));const net3=sum(m3,x=>x.inn-x.out)/Math.max(1,m3.length);
  const T=PL(p.from,p.toEff);
  const fys=D.fyRes.map(r=>{const x=E.pl(D,r.fy.start,r.to);return{l:r.fy.label+(r.closed?'':' (en cours)'),x}});
  const divs=(a,b)=>-sum(D.lines.filter(l=>l.rub==='div'&&l.d>=a&&l.d<=b),l=>l.ttc);
  const emp=BIL(D.last).P.emprunt;const xp=ui.per.mode!=='fy';
  const cafRows=[['Résultat net',x=>x.rn],['+ Dotations aux amortissements',x=>x.dot],["= Capacité d'autofinancement",x=>x.caf,'t'],['CAF / chiffre d’affaires',x=>x.ca?pct(x.caf/x.ca,1):'–','p'],['EBE',x=>x.ebe,'d'],['+ autres produits, − autres charges',x=>x.autprod-0,'d'],['+ résultat financier et exceptionnel',x=>x.rf+x.rex,'d'],['− impôt sur les sociétés',x=>-x.is,'d'],['= CAF (méthode soustractive)',x=>x.ebe+x.autprod+x.rf+x.rex-x.is,'d']];
  return`<div class="hd"><div><h1>Trésorerie : ${eur(bank)}, soit ${autTxt(oa?bank/oa:0)} de décaissements</h1><p class="sub">Flux net moyen des 3 derniers mois complets : <span class="${cl(net3)}">${sg(net3)}</span> par mois. CAF de la période : ${eur(T.caf)}.</p></div></div>
  <div class="kpis">${kpi('Solde bancaire',eur(bank),'au '+dFr(D.last),true)}${kpi('Encaissements',eur(inn),esc(p.label))}${kpi('Décaissements',eur(out),esc(p.label))}${kpi('Flux net',sg(inn-out),'sur la période')}${kpi('Point bas',eur(low.bal),'le '+dFr(low.d))}${kpi("Capacité d'autofinancement",eur(T.caf),T.ca?pct(T.caf/T.ca,1)+' du CA':'')}</div>
  ${reconHTML()}
  <div class="card"><h2>Solde bancaire au jour le jour</h2><p class="note">${esc(p.label)}</p><div class="chart" id="cDay"></div></div>
  <div class="card"><h2>Encaissements et décaissements par mois</h2><p class="note">Montants TTC réellement passés en banque, y compris TVA, salaires nets et charges sociales.</p>${legend([{n:'Encaissements',c:'var(--s1)'},{n:'Décaissements',c:'var(--s2)'},{n:'Flux net',c:'var(--s3)',t:'ln'}])}<div class="chart" id="cIO"></div></div>
  <div class="card"><h2>Capacité d'autofinancement par exercice</h2><p class="note">La CAF mesure la trésorerie que l'activité génère par elle-même : résultat net + charges non décaissées (amortissements). Elle finance investissements, remboursements d'emprunt et dividendes.</p>
  <div class="scroll"><table><thead><tr><th></th>${fys.map(f=>`<th class="n">${esc(f.l)}</th>`).join('')}${xp?`<th class="n">${esc(p.label)}</th>`:''}</tr></thead><tbody>${cafRows.map(([l,fn,t])=>`<tr class="${t==='t'?'t':t==='d'?'d':''}"><td>${esc(l)}</td>${fys.map(f=>{const v=fn(f.x);return`<td class="n">${typeof v==='string'?v:eur(v)}</td>`}).join('')}${xp?`<td class="n">${(v=>typeof v==='string'?v:eur(v))(fn(T))}</td>`:''}</tr>`).join('')}
  <tr><td>− Dividendes versés</td>${fys.map(f=>`<td class="n">${eur(-divs(f.x.from,f.x.to))}</td>`).join('')}${xp?`<td class="n">${eur(-divs(p.from,p.to))}</td>`:''}</tr><tr class="t"><td>= Autofinancement</td>${fys.map(f=>`<td class="n">${eur(f.x.caf-divs(f.x.from,f.x.to))}</td>`).join('')}${xp?`<td class="n">${eur(T.caf-divs(p.from,p.to))}</td>`:''}</tr></tbody></table></div>
  <p class="note">${emp>0?`Capacité de remboursement : ${(T.caf>0?emp/T.caf:Infinity).toFixed(1).replace('.',',')} années de CAF pour rembourser ${eur(emp)} d'emprunts (au-delà de 3 à 4 ans, les banques deviennent réticentes).`:'Aucun emprunt bancaire détecté : toute la CAF est disponible pour investir ou constituer une réserve.'}</p></div>
  <div class="card"><h2>CAF mensuelle (avant impôt)</h2><div class="chart" id="cCaf"></div></div>`},
 after(){const p=P();bindRecon();
  chart('cDay',(el,W)=>{const cs=CASH().filter(x=>x.d>=p.fromEff&&x.d<=p.toEff);lineChart(el,W,{title:'Solde quotidien',x:cs.map(x=>x.d),series:[{name:'Solde',values:cs.map(x=>x.bal),color:'var(--s1)',area:true,end:true}],fx:fxD,tx:txD,h:250})});
  chart('cIO',(el,W)=>{const m=MON(p.fromEff,p.toEff);barChart(el,W,{title:'Flux mensuels',labels:m.map(x=>x.m),series:[{name:'Encaissements',values:m.map(x=>x.inn),color:'var(--s1)'},{name:'Décaissements',values:m.map(x=>x.out),color:'var(--s2)'}],line:{name:'Flux net',values:m.map(x=>r2(x.inn-x.out)),color:'var(--s3)'},fx:fxM,tx:txM})});
  chart('cCaf',(el,W)=>{const m=p.months.map(x=>{const a=x+'-01'<p.fromEff?p.fromEff:x+'-01',b=U.eom(x)>p.toEff?p.toEff:U.eom(x),r=E.plRaw(D,a,b);return{m:x,v:r2(r.rcai+r.rex+r.dot)}});barChart(el,W,{title:'CAF mensuelle',labels:m.map(x=>x.m),series:[{name:'CAF avant IS',values:m.map(x=>x.v),color:'var(--s3)'}],fx:fxM,tx:txM,h:220})});
 }};
/* ================= prévisionnel, clients, segmentation ================= */
const MONTHS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
V.previsionnel={html(){
  const H=HYP(),d=H._def;const fmt=v=>typeof v==='number'?String(v).replace('.',','):v;
  const num=(k,l,help,step=1)=>`<label class="f">${esc(l)}<input type="number" class="in" data-h="${k}" value="${H[k]??''}" step="${step}" inputmode="decimal"><span style="font-size:12px">${help!=null?help:'observé : '+esc(fmt(d[k]))}</span></label>`;
  const rubs=[...new Set([...Object.keys(d.ext),...Object.keys(H.ext||{})])].sort((a,b)=>(H.ext[b]||0)-(H.ext[a]||0));
  const hires=(H.hires||[]).map((h,i)=>`<div class="fg" style="grid-template-columns:1fr 1fr auto;align-items:end;margin-top:6px"><label class="f">Arrivée<input type="month" class="in sm" data-hire="${i}" data-f="m" value="${esc(h.m||'')}"></label><label class="f">Coût chargé/mois<input type="number" class="in sm" data-hire="${i}" data-f="cost" value="${esc(h.cost||'')}"></label><button class="btn g s" data-delhire="${i}" aria-label="Supprimer">Retirer</button></div>`).join('');
  const inv=(H.invest||[]).map((h,i)=>`<div class="fg" style="grid-template-columns:1fr 1fr auto auto;align-items:end;margin-top:6px"><label class="f">Mois<input type="month" class="in sm" data-inv="${i}" data-f="m" value="${esc(h.m||'')}"></label><label class="f">Montant HT<input type="number" class="in sm" data-inv="${i}" data-f="ht" value="${esc(h.ht||'')}"></label><label class="f" style="grid-auto-flow:column;align-items:center;gap:6px"><input type="checkbox" data-inv="${i}" data-f="immo"${h.immo?' checked':''}>Immobilisé</label><button class="btn g s" data-delinv="${i}">Retirer</button></div>`).join('');
  return`<div class="hd"><div><h1 id="fcTitle"></h1><p class="sub">Projection mois par mois à partir de votre activité réelle : revenu récurrent, sous-traitance, charges, masse salariale, TVA et impôt sur les sociétés. Chaque hypothèse est pré-remplie avec ce que montrent vos 6 derniers mois et reste modifiable.</p></div><div class="acts"><button class="btn g" id="fcReset">Revenir aux valeurs observées</button><button class="btn g" id="fcX">Exporter (Excel)</button></div></div>
  <div class="split"><div class="card" id="fcForm"><h2>Hypothèses</h2>
   <details class="hy" open><summary>Chiffre d'affaires</summary><div class="fg">${num('mrr','Revenu récurrent de départ (€ HT/mois)')}${num('newPerMonth','Nouveaux clients par mois',null,.1)}${num('ticket','Abonnement d’un nouveau client (€ HT/mois)')}${num('churnPct','Clients perdus par mois (%)',null,.1)}${num('oneoff','Missions ponctuelles (€ HT/mois)')}${num('priceUpPct','Hausse tarifaire (%)','appliquée à tout le revenu récurrent',.5)}<label class="f">Hausse à partir de<input type="month" class="in" data-h="priceUpMonth" value="${esc(H.priceUpMonth)}"></label></div></details>
   <details class="hy" open><summary>Coûts</summary><div class="fg">${num('stPct','Sous-traitance (% du CA)',null,.5)}${num('payroll','Masse salariale (€/mois)','salaires nets + charges, observé : '+esc(fmt(d.payroll)))}${num('impot','Impôts et taxes (€/mois)')}${num('subv','Subventions (€/mois)')}${num('subvMonths','Subventions : durée restante (mois)','')}${num('vatExt','TVA moyenne sur charges (%)',null,.5)}</div>
   <p class="note" style="margin-top:14px">Charges externes mensuelles HT (médiane des 6 derniers mois, les dépenses exceptionnelles comme les salons sont à ajouter plus bas)</p><div class="fg">${rubs.map(k=>`<label class="f">${esc(RL(k))}<input type="number" class="in sm" data-e="${k}" value="${H.ext[k]??0}"></label>`).join('')}</div></details>
   <details class="hy"><summary>Recrutements (${(H.hires||[]).length})</summary>${hires}<button class="btn g s" id="addHire" style="margin-top:8px">Ajouter un recrutement</button></details>
   <details class="hy"><summary>Dépenses exceptionnelles et investissements (${(H.invest||[]).length})</summary>${inv}<button class="btn g s" id="addInv" style="margin-top:8px">Ajouter une dépense</button></details>
   <details class="hy"><summary>Fiscalité et horizon</summary><div class="fg"><label class="f">Régime de TVA<select class="in" data-h="vatRegime"><option value="mensuel"${H.vatRegime==='mensuel'?' selected':''}>Mensuel</option><option value="trimestriel"${H.vatRegime==='trimestriel'?' selected':''}>Trimestriel</option></select></label><label class="f">Paiement du solde d'IS<select class="in" data-h="isPayMonth">${MONTHS.map((m,i)=>`<option value="${i+1}"${+H.isPayMonth===i+1?' selected':''}>${m}</option>`).join('')}</select></label><label class="f">Horizon<select class="in" data-h="horizon">${[12,18,24].map(n=>`<option${+H.horizon===n?' selected':''}>${n}</option>`).join('')}</select></label></div></details>
  </div><div id="fcRes"></div></div>`},
 after(){drawFc();
  const f=$('#fcForm');
  f.addEventListener('input',e=>{const t=e.target;if(!t.matches('input,select'))return;readFc(t);drawFc()});
  f.addEventListener('change',e=>{const t=e.target;if(t.matches('select,[type=checkbox],[type=month]')){readFc(t);drawFc()}});
  $('#addHire').onclick=()=>{fcEdit(h=>{h.hires=[...(h.hires||[]),{m:U.addMonths(U.mk(D.last),2),cost:3500}]});render()};
  $('#addInv').onclick=()=>{fcEdit(h=>{h.invest=[...(h.invest||[]),{m:U.addMonths(U.mk(D.last),1),ht:1000,immo:false}]});render()};
  $$('[data-delhire]').forEach(b=>b.onclick=()=>{fcEdit(h=>{h.hires=h.hires.filter((_,i)=>i!==+b.dataset.delhire)});render()});
  $$('[data-delinv]').forEach(b=>b.onclick=()=>{fcEdit(h=>{h.invest=h.invest.filter((_,i)=>i!==+b.dataset.delinv)});render()});
  $('#fcReset').onclick=()=>confirmBox('Revenir aux valeurs observées ?','Toutes les hypothèses saisies (recrutements et dépenses compris) seront remplacées par les valeurs calculées sur votre historique.','Réinitialiser',()=>{st.fc=null;saveMeta();delete cache.hyp;clearFc();render()});
  $('#fcX').onclick=()=>{const F=FC('c');exportXlsx('Previsionnel.xlsx',[['Prévisionnel',[['Mois','Revenu récurrent','CA ponctuel','CA HT','Subventions','Sous-traitance','Charges externes','Masse salariale','Impôts et taxes','EBE','Dotations','Résultat avant IS','Encaissements TTC','Décaissements TTC','TVA versée','IS versé','Trésorerie fin de mois'],...F.months.map(x=>[U.mLong(x.m),x.caRec,x.caOne,x.ca,x.subv,x.st,x.ext,x.payroll,x.impot,x.ebe,x.dot,x.rcai,x.cin,x.cout,x.vatPay,x.isPay,x.cash])]]])};
 }};
function clearFc(){['fcc','fcp','fco','hyp','recos'].forEach(k=>delete cache[k])}
function fcEdit(fn){const H=HYP(),d=H._def;const h=JSON.parse(JSON.stringify({...H,_def:undefined}));delete h._def;fn(h);
  const o={};for(const k in h){if(k==='ext'){const e={};for(const r in h.ext)if(+h.ext[r]!==+(d.ext[r]||0))e[r]=+h.ext[r]||0;if(Object.keys(e).length)o.ext=e}else if(JSON.stringify(h[k])!==JSON.stringify(d[k]))o[k]=h[k]}
  st.fc=Object.keys(o).length?o:null;clearFc();saveMeta()}
function readFc(t){fcEdit(h=>{
  if(t.dataset.h){const k=t.dataset.h;h[k]=t.type==='number'?(t.value===''?0:+t.value):t.value}
  else if(t.dataset.e){h.ext={...h.ext,[t.dataset.e]:t.value===''?0:+t.value}}
  else if(t.dataset.hire!=null){const i=+t.dataset.hire;h.hires=h.hires.map((x,j)=>j===i?{...x,[t.dataset.f]:t.type==='number'?+t.value:t.value}:x)}
  else if(t.dataset.inv!=null){const i=+t.dataset.inv;h.invest=h.invest.map((x,j)=>j===i?{...x,[t.dataset.f]:t.type==='checkbox'?t.checked:t.type==='number'?+t.value:t.value}:x)}})}
function drawFc(){
  const F=FC('c'),Fp=FC('p'),Fo=FC('o'),H=HYP();const N=F.months.length,last=F.months[N-1];
  $('#fcTitle').textContent=`Dans ${N} mois : trésorerie estimée à ${eur(F.end)}${F.min.cash<F.start?`, point bas de ${eur(F.min.cash)} en ${U.mLong(F.min.m)}`:''}`;
  const be=F.breakEven,rec0=+H.mrr||0;
  $('#fcRes').innerHTML=`<div class="kpis">${kpi('Trésorerie fin de période',eur(F.end),`prudent ${eurK(Fp.end)} · ambitieux ${eurK(Fo.end)}`,true)}${kpi('CA HT prévu',eur(F.ca),`sur ${N} mois`)}${kpi('Résultat avant IS',eur(F.rcai),F.ca?pct(F.rcai/F.ca,1)+' du CA':'')}${kpi('Point mort mensuel',be!=null?eur(be):'–',be!=null?(rec0>=be?'<span class="pos">couvert par le récurrent actuel</span>':`<span class="neg">il manque ${eur(be-rec0)}/mois</span>`):'')}${kpi('Revenu récurrent final',eur(last.mrr),'par mois, HT')}</div>
  <div class="card"><h2>Trésorerie projetée selon trois scénarios</h2><p class="note">Prudent : moitié moins de nouveaux clients, deux fois plus de départs, charges +10 %. Ambitieux : 50 % de nouveaux clients en plus, départs divisés par deux.</p>${legend([{n:'Réalisé',c:'var(--ink)',t:'ln'},{n:'Prudent',c:'var(--s2)',t:'ln'},{n:'Central',c:'var(--s1)',t:'ln'},{n:'Ambitieux',c:'var(--s3)',t:'ln'}])}<div class="chart" id="cFc"></div></div>
  <div class="card"><h2>Compte de résultat et trésorerie prévisionnels</h2><p class="note">Scénario central, montants HT sauf flux de trésorerie (TTC). TVA reversée le mois suivant (${esc(H.vatRegime)}), solde d'IS payé en ${MONTHS[(+H.isPayMonth||5)-1]}.</p>
  <div class="scroll"><table class="sticky"><thead><tr><th></th>${F.months.map(x=>`<th class="n">${esc(fxM(x.m))}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>${[['Revenu récurrent','caRec'],['Missions ponctuelles','caOne'],["Chiffre d'affaires HT",'ca','t'],['Subventions','subv'],['Sous-traitance','st',0,-1],['Charges externes','ext',0,-1],['Masse salariale','payroll',0,-1],['Impôts et taxes','impot',0,-1],['EBE','ebe','t'],['Dotations','dot',0,-1],['Résultat avant IS','rcai','k'],['Encaissements TTC','cin'],['Décaissements TTC','cout',0,-1],['TVA reversée','vatPay',0,-1],['IS versé','isPay',0,-1],['Trésorerie fin de mois','cash','k']].filter(([,k,t])=>t||F.months.some(x=>Math.abs(x[k])>0.5)).map(([l,k,t,s])=>`<tr class="${t||''}"><td>${esc(l)}</td>${F.months.map(x=>`<td class="n${t&&x[k]*(s||1)<-0.5?' neg':''}">${eur((s||1)*x[k])}</td>`).join('')}<td class="n">${k==='cash'?eur(F.end):eur((s||1)*sum(F.months,x=>x[k]))}</td></tr>`).join('')}</tbody></table></div></div>`;
  charts.forEach((_,el)=>{if(!el.isConnected){ro.unobserve(el);charts.delete(el)}});
  chart('cFc',(el,W)=>{const end=U.mk(D.last),hist=U.monthsRange(U.addMonths(end,-5)<U.mk(D.first)?U.mk(D.first):U.addMonths(end,-5),end);const x=hist.concat(F.months.map(m=>m.m));const hv=hist.map(m=>bankAt(m===end?D.last:U.eom(m)));const pad=a=>hist.map((_,i)=>i===hist.length-1?hv[i]:null).concat(a.months.map(m=>m.cash));
    lineChart(el,W,{title:'Trésorerie projetée',x,series:[{name:'Réalisé',values:hv.concat(F.months.map(()=>null)),color:'var(--ink)'},{name:'Prudent',values:pad(Fp),color:'var(--s2)',end:true},{name:'Central',values:pad(F),color:'var(--s1)',w:3,end:true},{name:'Ambitieux',values:pad(Fo),color:'var(--s3)',end:true}],fx:fxM,tx:txM,band:hist.length-1,bandLabel:'prévision',h:280})});
}

/* ---------- CLIENTS & PAIEMENTS ---------- */
function invStatus(){return memo('inv',()=>{if(!D)return[];
  const used=new Set(),out=[];const find=n=>D.clients.get(U.norm(n))||[...D.clients.values()].find(x=>U.norm(x.name)===U.norm(n));
  for(const v of [...st.inv].sort((a,b)=>a.date<b.date?-1:1)){const c=find(v.client);let paid=0,pd=null;
    if(v.paid){paid=+v.ttc;pd=v.paidOn||null}
    else if(c){for(const u of c.units){const id=u.i+':'+u.ttc;if(used.has(id)||u.ttc<=0||u.d<U.addDays(v.date,-7))continue;if(Math.abs(u.ttc-v.ttc)<=Math.max(3,v.ttc*0.02)){used.add(id);paid=+v.ttc;pd=u.d;break}}}
    const rest=r2(v.ttc-paid),due=v.due||U.addDays(v.date,30);const s=rest<=0.01?'paid':due<D.last?'late':'open';
    out.push({...v,name:c?c.name:v.client,paid,paidOn:pd,rest,due,st:s,late:s==='late'?U.diffDays(due,D.last):0})}
  return out.sort((a,b)=>(a.st==='paid')-(b.st==='paid')||(a.due<b.due?-1:1))})}
function heatRows(){const end=U.mk(D.last),ms=U.monthsRange(U.addMonths(end,-11),end);
  const cs=[...D.clients.values()].filter(c=>c.units.some(u=>u.d>=ms[0]+'-01')||c.status==='late'||st.alloc[c.key]).sort((a,b)=>(b.mrr-a.mrr)||(b.ltv-a.ltv));
  return{ms,rows:cs.map(c=>{const A=E.allocClient(D,c,st.alloc[c.key]);return{c,cells:ms.map(m=>A.cell(m))}})}}
const KIND={reg:'Régularisé par un paiement ultérieur',adv:"Payé d'avance",mv:'Paiement affecté manuellement',man:'Réglé hors banque (ajustement manuel)',free:'Mois non facturé',miss:'Paiement attendu non reçu'};
function heatCell(c,x,mx){const a=x.ht/mx;const tip=x.units.map(u=>`${U.dFr(u.d)} : ${eur(u.ttc,2)} TTC`).join(' · ');const t=esc((KIND[x.kind]?KIND[x.kind]+(tip?' — ':''):'')+tip+(x.mark&&x.mark.note?' — '+x.mark.note:''));const at=`data-cell="${esc(c.key)}|${x.m}" tabindex="0" role="button"`;
  if(x.kind==='miss')return`<td class="miss" ${at} title="${t}">manque</td>`;
  if(x.kind==='free')return`<td class="free" ${at} title="${t}">offert</td>`;
  if(x.kind==='man')return`<td class="man" ${at} title="${t}">${x.mark.amt?esc(eurK(+x.mark.amt/1.2).replace('\u202f€','')):'réglé'}</td>`;
  if(!x.units.length)return`<td ${at}></td>`;
  return`<td class="${x.kind}" ${at} style="background:color-mix(in srgb,var(--s1) ${Math.round(18+a*72)}%,transparent);color:${a>.45?'#fff':'var(--ink)'}" title="${t}">${esc(eurK(x.ht).replace('\u202f€',''))}${x.units.length>1?'<sup>×'+x.units.length+'</sup>':''}</td>`}
V.clients={html(){
  const p=P(),cp=E.clientPeriod(D,p.from,p.to),cs=[...D.clients.values()];
  const act=cs.filter(c=>c.recurring&&(c.status==='ok'||c.status==='late')),mrr=sum(act,c=>c.mrr),late=cs.filter(c=>c.status==='late'),lost=cs.filter(c=>c.status==='lost'&&c.lostOn>=U.addMonths(U.mk(D.last),-6)+'-01');
  const H=heatRows(),mx=Math.max(1,...H.rows.flatMap(r=>r.cells.map(x=>x.ht))),regN=sum(H.rows,r=>r.cells.filter(x=>x.kind==='reg'||x.kind==='adv').length);
  const q=U.norm(ui.cl.q);let rows=cp.rows.filter(r=>(!q||U.norm(r.c.name).includes(q))&&(ui.cl.f==='all'||r.c.status===ui.cl.f));
  const S=ui.cl.sort,dir=ui.cl.dir,key={name:r=>r.c.name,ht:r=>r.ht,n:r=>r.n,mrr:r=>r.c.mrr,first:r=>r.c.first,last:r=>r.c.last,ltv:r=>r.c.ltv,st:r=>r.c.status}[S]||(r=>r.ht);
  rows=[...rows].sort((a,b)=>{const x=key(a),y=key(b);return(x<y?-1:x>y?1:0)*dir});
  const th=(k,l,n)=>`<th class="sort${n?' n':''}" data-sort="${k}" aria-sort="${S===k?(dir>0?'ascending':'descending'):'none'}">${esc(l)}${S===k?(dir>0?' ▲':' ▼'):''}</th>`;
  const inv=invStatus();const open=inv.filter(i=>i.st!=='paid');
  const ag=[['Non échu',i=>i.st==='open'],['1–30 j',i=>i.late>0&&i.late<=30],['31–60 j',i=>i.late>30&&i.late<=60],['61–90 j',i=>i.late>60&&i.late<=90],['+90 j',i=>i.late>90]].map(([l,f])=>[l,sum(open.filter(f),i=>i.rest)]);
  const t1=cp.top1,t5=cp.top5;
  return`<div class="hd"><div><h1>${act.length} clients récurrents pour ${eur(mrr)} HT par mois${late.length?`, ${late.length} paiement${late.length>1?'s':''} à relancer`:''}</h1><p class="sub">Statut calculé d'après le rythme habituel de paiement de chaque client (prélèvement ou virement). ${lost.length?`${lost.length} client(s) perdu(s) sur les 6 derniers mois.`:''}</p></div></div>
  <div class="kpis">${kpi('Clients actifs',String(act.length),`${cs.filter(c=>c.status==='new').length} nouveau(x) à confirmer`,true)}${kpi('Revenu récurrent',eur(mrr),'HT par mois')}${kpi('Abonnement moyen',eur(act.length?mrr/act.length:0),'HT par client et par mois')}${kpi('CA HT de la période',eur(cp.tot),esc(p.label))}${kpi('Poids des 5 premiers',pct(t5),`premier client : ${pct(t1)}`)}${kpi('Retards',eur(sum(late,c=>c.due)),`${late.length} client(s), montant TTC estimé`)}</div>
  ${late.length?`<div class="card"><h2>Paiements à relancer</h2><p class="note">Le bouton copie un e-mail de relance prêt à envoyer.</p>${lateTable(late)}</div>`:''}
  <div class="card"><h2>Calendrier des encaissements</h2><p class="note">CA HT encaissé par client, rattaché au mois qu'il règle. Quand un client paie deux fois le même mois, le paiement en trop régularise automatiquement le mois manquant. Cliquez sur une case pour affecter un paiement à un autre mois ou ajouter un règlement manuel.</p>
  <div class="lg"><span><i class="sw miss"></i>Manquant</span><span><i class="sw reg"></i>Régularisé plus tard</span><span><i class="sw adv"></i>Payé d'avance</span><span><i class="sw man"></i>Ajusté à la main</span><span><sup>×2</sup>&nbsp;deux paiements</span></div>
  <div class="scroll"><table class="heat"><thead><tr><th>Client</th>${H.ms.map(m=>`<th class="n">${esc(fxM(m))}</th>`).join('')}</tr></thead><tbody>${H.rows.map(r=>`<tr><td class="hc" data-client="${esc(r.c.key)}" title="${esc(r.c.name)}">${esc(r.c.name)}</td>${r.cells.map(x=>heatCell(r.c,x,mx)).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Montants HT en k€ ou en €. ${regN?`${regN} mois régularisé${regN>1?'s':''} automatiquement. `:''}Cliquez sur un nom pour l'historique du client.</p></div>
  <div class="card"><div class="hd" style="margin:0 0 10px"><div><h2>Portefeuille clients</h2><p class="note" style="margin:4px 0 0">${rows.length} client(s) · CA HT de la période : ${esc(p.label)}</p></div><div class="acts"><input class="in" id="clQ" placeholder="Rechercher un client" value="${esc(ui.cl.q)}" style="width:220px" aria-label="Rechercher un client"><div class="chips">${[['all','Tous'],['ok','À jour'],['late','En retard'],['lost','Inactifs'],['new','Nouveaux'],['oneoff','Ponctuels']].map(([k,l])=>`<button class="chip${ui.cl.f===k?' on':''}" data-clf="${k}">${l}</button>`).join('')}</div><button class="btn g s" id="clX">Excel</button></div></div>
  <div class="scroll"><table class="stack tw"><thead><tr>${th('name','Client')}${th('st','Statut')}<th>Segment</th>${th('ht','CA HT période',1)}<th class="n">Part</th>${th('n','Paiements',1)}${th('mrr','Mensuel HT',1)}<th class="n">Rythme</th>${th('first','Client depuis')}${th('last','Dernier paiement')}${th('ltv','CA cumulé HT',1)}</tr></thead><tbody>${rows.map(r=>{const c=r.c;return`<tr class="cl" data-client="${esc(c.key)}"><td>${esc(c.name)}</td><td>${badge(c.status)}</td><td>${esc(E.segOf(D,c))}</td><td class="n">${eur(r.ht)}</td><td class="n">${pct(r.share,1)}</td><td class="n">${r.n}</td><td class="n">${c.mrr?eur(c.mrr):'–'}</td><td class="n">${c.cadence?(c.recurring?'~'+c.cadence+' j':'–'):'–'}</td><td>${dFr(c.first)}</td><td>${dFr(c.last)}</td><td class="n">${eur(c.ltv)}</td></tr>`}).join('')||'<tr><td colspan="11" class="empty">Aucun client.</td></tr>'}</tbody></table></div></div>
  <div class="g2"><div class="card"><h2>Concentration du chiffre d'affaires</h2><p class="note">Indice de Herfindahl ${cp.hhi.toFixed(3).replace('.',',')} : ${cp.hhi<0.1?'portefeuille bien diversifié':cp.hhi<0.18?'concentration modérée':'portefeuille concentré'}.</p>
   <div style="display:flex;height:26px;border-radius:8px;overflow:hidden;margin:6px 0 8px;gap:2px">${[[t1,'var(--s1)'],[t5-t1,'var(--s2)'],[1-t5,'var(--s3)']].map(([v,c])=>`<span style="width:${(v*100).toFixed(1)}%;background:${c}"></span>`).join('')}</div>${legend([{n:'1er client '+pct(t1),c:'var(--s1)'},{n:'2e à 5e '+pct(t5-t1),c:'var(--s2)'},{n:'Autres '+pct(1-t5),c:'var(--s3)'}])}
   ${hbars(cp.rows.slice(0,10).map(r=>({l:r.c.name,v:r.ht,s:'cumul '+pct(r.cum)})))}</div>
  <div class="card"><h2>Arrivées et départs de clients</h2><p class="note">Nouveaux clients (premier paiement) et clients perdus (échéance dépassée sans paiement) par mois.</p>${legend([{n:'Nouveaux',c:'var(--s1)'},{n:'Perdus',c:'var(--s2)'}])}<div class="chart" id="cNL"></div></div></div>
  <div class="card"><div class="hd" style="margin:0 0 6px"><div><h2>Factures à suivre</h2><p class="note" style="margin:4px 0 0">Saisissez vos factures ponctuelles : elles sont rapprochées automatiquement des encaissements du client (montant à ±2 %).</p></div></div>
   <div class="kpis">${ag.map(([l,v],i)=>kpi(l,eur(v),'',i===0)).join('')}</div>
   <form id="invF" class="fg" style="align-items:end"><label class="f">Client<input class="in" name="client" list="clList" required></label><label class="f">N° de facture<input class="in" name="num"></label><label class="f">Date<input type="date" class="in" name="date" required value="${D.last}"></label><label class="f">Échéance<input type="date" class="in" name="due" value="${U.addDays(D.last,30)}"></label><label class="f">Montant TTC<input type="number" step="0.01" class="in" name="ttc" required></label><button class="btn">Ajouter la facture</button></form>
   <datalist id="clList">${cs.map(c=>`<option value="${esc(c.name)}">`).join('')}</datalist>
   ${inv.length?`<div class="scroll" style="margin-top:12px"><table class="stack"><thead><tr><th>Client</th><th>N°</th><th>Date</th><th>Échéance</th><th class="n">TTC</th><th>Statut</th><th></th></tr></thead><tbody>${inv.map(i=>`<tr><td>${esc(i.name)}</td><td>${esc(i.num||'')}</td><td>${dFr(i.date)}</td><td>${dFr(i.due)}</td><td class="n">${eur(+i.ttc,2)}</td><td>${i.st==='paid'?`<span class="bd bd-ok"><i>✓</i>Payée${i.paidOn?' le '+dFr(i.paidOn):''}</span>`:i.st==='late'?`<span class="bd bd-late"><i>!</i>En retard de ${i.late} j</span>`:'<span class="bd bd-new"><i>+</i>À échoir</span>'}</td><td style="white-space:nowrap">${i.st!=='paid'?`<button class="btn g s" data-invpaid="${esc(i.id)}">Marquer payée</button> `:''}<button class="btn g s" data-invdel="${esc(i.id)}">Supprimer</button></td></tr>`).join('')}</tbody></table></div>`:''}</div>`},
 after(){const p=P();
  $('#clQ').oninput=e=>{ui.cl.q=e.target.value;clearTimeout(V.clients.t);V.clients.t=setTimeout(()=>{const pos=e.target.selectionStart;render();const q=$('#clQ');if(q){q.focus();q.setSelectionRange(pos,pos)}},250)};
  $$('[data-clf]').forEach(b=>b.onclick=()=>{ui.cl.f=b.dataset.clf;render()});
  $$('[data-sort]').forEach(b=>b.onclick=()=>{const k=b.dataset.sort;if(ui.cl.sort===k)ui.cl.dir*=-1;else{ui.cl.sort=k;ui.cl.dir=['name','first'].includes(k)?1:-1}render()});
  $('#clX').onclick=()=>{const cp=E.clientPeriod(D,p.from,p.to);exportXlsx('Clients.xlsx',[['Clients',[['Client','Statut','Segment','CA HT période','Part','Paiements','Mensuel HT','Rythme (j)','Client depuis','Dernier paiement','Prochaine échéance','CA cumulé HT'],...cp.rows.map(r=>[r.c.name,E.STATUS[r.c.status],E.segOf(D,r.c),r.ht,r2(r.share),r.n,r.c.mrr,r.c.cadence||'',r.c.first,r.c.last,r.c.nextDue||'',r.c.ltv])]]])};
  $('#invF').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);const v={client:String(f.get('client')).trim(),num:String(f.get('num')||'').trim(),date:f.get('date'),due:f.get('due')||'',ttc:r2(+f.get('ttc')),paid:false};if(!v.client||!v.date||!(v.ttc>0))return;const id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);st.inv.unshift({...v,id});delete cache.inv;Store.set('inv-'+id,v);render();toast('Facture ajoutée.')};
  $$('[data-invpaid]').forEach(b=>b.onclick=()=>{const i=st.inv.find(x=>x.id===b.dataset.invpaid);if(!i)return;i.paid=true;i.paidOn=D.last;const{id,...v}=i;Store.set('inv-'+id,v);delete cache.inv;render()});
  $$('[data-invdel]').forEach(b=>b.onclick=()=>confirmBox('Supprimer cette facture ?','Elle ne sera plus suivie.','Supprimer',()=>{st.inv=st.inv.filter(x=>x.id!==b.dataset.invdel);Store.del('inv-'+b.dataset.invdel);delete cache.inv;render()}));
  chart('cNL',(el,W)=>{const end=U.mk(D.last),ms=U.monthsRange(U.addMonths(end,-11)<U.mk(D.first)?U.mk(D.first):U.addMonths(end,-11),end);const cs=[...D.clients.values()];
    barChart(el,W,{title:'Arrivées et départs',labels:ms,series:[{name:'Nouveaux',values:ms.map(m=>cs.filter(c=>U.mk(c.first)===m).length),color:'var(--s1)'},{name:'Perdus',values:ms.map(m=>-cs.filter(c=>c.lostOn&&U.mk(c.lostOn)===m).length),color:'var(--s2)'}],fmt:v=>String(Math.abs(v)),fx:fxM,tx:txM,h:230});el.querySelectorAll('.ax').forEach(t=>{if(/€/.test(t.textContent))t.textContent=t.textContent.replace(/[\s ]*€/,'')})});
 }};
function monthDialog(key,m){const c=D.clients.get(key);if(!c)return;
  const adj=JSON.parse(JSON.stringify(st.alloc[key]||{moves:{},marks:{}}));adj.moves=adj.moves||{};adj.marks=adj.marks||{};
  const A=E.allocClient(D,c,adj),x=A.cell(m);const end=U.mk(D.last);
  const ms=U.monthsRange(U.mk(c.first)<U.addMonths(end,-17)?U.addMonths(end,-17):U.mk(c.first),end);const where={};for(const mm in A.M)A.M[mm].units.forEach(u=>where[u.uid]={m:mm,how:u.how});
  const HOW={'':'payé dans le mois',reg:'régularisation',adv:"paiement d'avance",man:'affecté à la main'};
  const opt=(sel,auto)=>`${auto?'<option value="">Automatique</option>':''}${ms.map(mm=>`<option value="${mm}"${mm===sel?' selected':''}>${esc(U.mLong(mm))}</option>`).join('')}`;
  const pays=c.units.filter(u=>u.ttc>0&&u.d>=U.addMonths(m,-6)+'-01'&&u.d<=U.eom(U.addMonths(m,6))&&!(where[u.uid]&&where[u.uid].m===m));
  const dbl=new Set(Object.entries(A.M).filter(([,v])=>v.units.length>1).map(([k])=>k));
  pays.sort((a,b)=>(dbl.has(where[b.uid]&&where[b.uid].m)-dbl.has(where[a.uid]&&where[a.uid].m))||(a.d<b.d?-1:1));
  const mk0=adj.marks[m]||{};
  dialog(`<h2>${esc(c.name)} · ${esc(U.mLong(m))}</h2><p class="note">${x.kind?esc(KIND[x.kind]||'Payé dans le mois'):'Aucun paiement attendu ce mois-ci.'}</p>
  <h3>Paiements rattachés à ce mois</h3>${x.units.length?`<div class="scroll"><table><thead><tr><th>Encaissé le</th><th class="n">TTC</th><th>Origine</th><th>Rattacher à</th></tr></thead><tbody>${x.units.map(u=>`<tr><td>${dFr(u.d)}</td><td class="n">${eur(u.ttc,2)}</td><td>${esc(HOW[u.how]||'')}</td><td><select class="in sm" data-mv="${esc(u.uid)}" aria-label="Mois rattaché">${opt(adj.moves[u.uid]||'',true)}</select></td></tr>`).join('')}</tbody></table></div>`:'<p class="note">Aucun paiement rattaché.</p>'}
  ${pays.length?`<h3 style="margin-top:14px">Rattacher un autre paiement à ${esc(U.mLong(m))}</h3><p class="note">Utile quand le client a réglé deux mois en une fois : prenez l'un des deux paiements du mois en double.</p><div class="scroll"><table><tbody>${pays.slice(0,8).map(u=>{const w=where[u.uid]||{};return`<tr><td>${dFr(u.d)}</td><td class="n">${eur(u.ttc,2)}</td><td class="mute">rattaché à ${esc(w.m?U.mLong(w.m):'–')}${dbl.has(w.m)?' <span class="tag a">mois en double</span>':''}</td><td><button class="btn g s" data-take="${esc(u.uid)}">Rattacher ici</button></td></tr>`}).join('')}</tbody></table></div>`:''}
  <h3 style="margin-top:14px">Ajustement manuel</h3><p class="note">Pour un règlement passé hors de ce compte (chèque, compensation, autre banque) ou un mois non facturé. N'entre pas dans le compte de résultat, qui reste fondé sur la banque.</p>
  <div class="fg"><label class="f">Type<select class="in" id="mkT"><option value="">Aucun</option><option value="paid"${mk0.type==='paid'?' selected':''}>Réglé hors banque</option><option value="free"${mk0.type==='free'?' selected':''}>Non facturé (offert, suspension)</option></select></label><label class="f">Montant TTC (facultatif)<input type="number" step="0.01" class="in" id="mkA" value="${esc(mk0.amt||'')}"></label><label class="f">Note<input class="in" id="mkN" value="${esc(mk0.note||'')}" placeholder="ex. chèque du 12/11"></label></div>
  <div class="acts"><button class="btn g" data-close>Annuler</button><button class="btn" id="mSave">Enregistrer</button></div>`,(d,close)=>{
    d.querySelectorAll('[data-mv]').forEach(s=>s.onchange=()=>{if(s.value)adj.moves[s.dataset.mv]=s.value;else delete adj.moves[s.dataset.mv]});
    d.querySelectorAll('[data-take]').forEach(b=>b.onclick=()=>{adj.moves[b.dataset.take]=m;b.textContent='Rattaché ✓';b.disabled=true});
    d.querySelector('#mSave').onclick=()=>{const t=d.querySelector('#mkT').value;if(t)adj.marks[m]={type:t,amt:d.querySelector('#mkA').value?+d.querySelector('#mkA').value:'',note:d.querySelector('#mkN').value.trim()};else delete adj.marks[m];
      if(!Object.keys(adj.moves).length&&!Object.keys(adj.marks).length)delete st.alloc[key];else st.alloc[key]=adj;
      close();saveMeta();recompute();render();toast('Calendrier mis à jour.')}})}
function clientDialog(key){const c=D.clients.get(key);if(!c)return;const ti=D.tags.get(key);
  const ms=U.monthsRange(U.addMonths(U.mk(D.last),-17)<U.mk(c.first)?U.mk(c.first):U.addMonths(U.mk(D.last),-17),U.mk(D.last));
  const names=[...D.tags.values()].filter(t=>t.rub==='ca'&&t.key!==key).map(t=>t.name);
  dialog(`<h2>${esc(c.name)}</h2><p class="note">${badge(c.status)} · ${esc(E.segOf(D,c))} · ${esc(c.channel)}${c.nextDue?` · prochaine échéance ${dFr(c.nextDue)}`:''}</p>
  <div class="kpis">${kpi('CA cumulé HT',eur(c.ltv),'',true)}${kpi('Mensuel HT',c.mrr?eur(c.mrr):'–',c.cadence?'rythme ~'+c.cadence+' jours':'')}${kpi('Paiements',String(c.count),'depuis le '+dFr(c.first))}</div>
  <div class="chart" id="cCli"></div>
  <div class="fg" style="margin-top:12px"><label class="f">Segment personnalisé<input class="in" id="cSeg" list="segList" value="${esc(ti.seg||'')}" placeholder="ex. Groupe, Indépendant, Bretagne…"></label><label class="f">Fusionner avec un autre client<input class="in" id="cAl" list="cliList" value="${esc((st.rules[key]||{}).alias||'')}" placeholder="nom du client à regrouper"></label></div>
  <datalist id="segList">${[...new Set([...D.tags.values()].map(t=>t.seg).filter(Boolean))].map(s=>`<option value="${esc(s)}">`).join('')}</datalist><datalist id="cliList">${names.map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
  <details style="margin-top:12px"><summary>Détail des ${c.units.length} encaissements</summary><div class="scroll"><table><thead><tr><th>Date</th><th class="n">TTC</th><th class="n">HT</th><th>Opération bancaire</th></tr></thead><tbody>${[...c.units].reverse().map(u=>`<tr><td>${dFr(u.d)}</td><td class="n">${eur(u.ttc,2)}</td><td class="n">${eur(u.ht,2)}</td><td class="mute">${esc(D.tx[u.i].lib.slice(0,60))}${D.U[u.i].keys.length>1?' <span class="tag">ventilé</span>':''}</td></tr>`).join('')}</tbody></table></div></details>
  <div class="acts">${c.status==='late'?`<button class="btn g" data-relance="${esc(c.key)}">Copier la relance</button>`:''}<button class="btn g" data-close>Annuler</button><button class="btn" id="cSave">Enregistrer</button></div>`,(d,close)=>{
    const el=d.querySelector('#cCli');requestAnimationFrame(()=>barChart(el,el.clientWidth||560,{labels:ms,series:[{name:'CA HT',values:ms.map(m=>r2(sum(c.units.filter(u=>U.mk(u.d)===m),u=>u.ht))),color:'var(--s1)'}],fx:fxM,tx:txM,h:190}));
    d.querySelector('#cSave').onclick=()=>{close();setRule(key,{seg:d.querySelector('#cSeg').value.trim(),alias:d.querySelector('#cAl').value.trim()});toast('Client mis à jour.')}})}

/* ---------- SEGMENTATION ---------- */
const VAR_RUB=new Set(['st','depl','hotel','resto','ndf','carbu']);
V.segments={html(){
  const p=P(),cs=[...D.clients.values()];const mode=ui.seg;
  const segOf=c=>mode==='canal'?(c.channel||'Autre'):mode==='custom'?(c.seg||'Non segmenté'):c.tier;
  const g={};for(const c of cs){const s=segOf(c);const x=g[s]=g[s]||{s,n:0,act:0,ht:0,mrr:0,late:0,lateAmt:0};x.n++;if(c.recurring&&(c.status==='ok'||c.status==='late'))x.act++;x.mrr+=c.status==='ok'||c.status==='late'?c.mrr:0;if(c.status==='late'){x.late++;x.lateAmt+=c.due}x.ht+=sum(c.units.filter(u=>u.d>=p.from&&u.d<=p.to),u=>u.ht)}
  const TO=['Grand compte','Standard','Essentiel','Ponctuel'];const segs=Object.values(g).sort((a,b)=>mode==='auto'?TO.indexOf(a.s)-TO.indexOf(b.s):b.ht-a.ht),tot=sum(segs,s=>s.ht);const big=[...segs].sort((a,b)=>b.ht-a.ht)[0];
  const T=PL(p.from,p.toEff);let vr=0,fx=0;const vb={},fb={};for(const[k,v]of Object.entries(T.byRub)){const r=E.R[k];if(r.kind!=='pl'||v>=0||['ca','ca2'].includes(k))continue;if(VAR_RUB.has(k)){vr-=v;vb[k]=-v}else{fx-=v;fb[k]=-v}}
  const pay={};for(const l of D.lines){if(l.d<p.from||l.d>p.to||l.ttc>=0||E.R[l.rub].kind!=='pl')continue;pay[l.ch]=(pay[l.ch]||0)-l.ttc}
  const mcv=T.ca?(T.ca-vr)/T.ca:0;
  return`<div class="hd"><div><h1>${big?`${esc(big.s)} : ${pct(tot?big.ht/tot:0)} du chiffre d'affaires`:'Segmentation'}</h1><p class="sub">Répartition des clients et du CA HT (${esc(p.label)}) selon le critère choisi, puis lecture des charges fixes et variables.${mode==='auto'?' Grand compte : 1 000 € HT par mois et plus · Standard : 500 à 1 000 € · Essentiel : moins de 500 € · Ponctuel : missions sans récurrence.':''}</p></div>
  <div class="chips" role="group" aria-label="Critère">${[['auto',"Taille d'abonnement"],['custom','Segments personnalisés'],['canal','Mode d’encaissement']].map(([k,l])=>`<button class="chip${mode===k?' on':''}" data-seg="${k}">${l}</button>`).join('')}</div></div>
  <div class="card"><div class="scroll"><table class="stack"><thead><tr><th>Segment</th><th class="n">Clients</th><th class="n">Actifs</th><th class="n">CA HT</th><th class="n">Part</th><th class="n">Récurrent / mois</th><th class="n">Abonnement moyen</th><th class="n">Retards</th></tr></thead><tbody>${segs.map((s,i)=>`<tr><td><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${COLS[Math.min(i,5)]};margin-inline-end:8px"></span>${esc(s.s)}</td><td class="n">${s.n}</td><td class="n">${s.act}</td><td class="n">${eur(s.ht)}</td><td class="n">${pct(tot?s.ht/tot:0,1)}</td><td class="n">${eur(s.mrr)}</td><td class="n">${s.act?eur(s.mrr/s.act):'–'}</td><td class="n">${s.late?`${s.late} · ${eur(s.lateAmt)}`:'–'}</td></tr>`).join('')}</tbody></table></div>
  <h3 style="margin-top:18px">CA HT mensuel par segment</h3>${legend(segs.slice(0,6).map((s,i)=>({n:i===5&&segs.length>6?'Autres':s.s,c:COLS[i]})))}<div class="chart" id="cSeg"></div></div>
  ${mode==='custom'?`<div class="card"><h2>Attribuer les segments</h2><p class="note">Saisissez un segment par client (type d'établissement, région, offre…). Les segments déjà utilisés sont proposés.</p><datalist id="segL">${[...new Set(cs.map(c=>c.seg).filter(Boolean))].map(s=>`<option value="${esc(s)}">`).join('')}</datalist><div class="fg">${cs.sort((a,b)=>b.ltv-a.ltv).map(c=>`<label class="f">${esc(c.name)}<input class="in sm" list="segL" data-cseg="${esc(c.key)}" value="${esc(c.seg||'')}"></label>`).join('')}</div></div>`:''}
  <div class="g2"><div class="card"><h2>Charges fixes et variables</h2><p class="note">Variables : sous-traitance et frais de mission, qui suivent l'activité. Fixes : structure, logiciels, loyers, personnel. Taux de marge sur coûts variables : ${pct(mcv,1)}.</p>${hbars([{l:'Charges variables',v:vr,c:'var(--s2)',s:T.ca?pct(vr/T.ca,1)+' du CA':''},{l:'Charges fixes',v:fx,c:'var(--s1)',s:T.ca?pct(fx/T.ca,1)+' du CA':''}])}<p class="note" style="margin-top:14px">Seuil de rentabilité de la période : ${mcv>0?eur(fx/mcv):'–'} de CA HT (${mcv>0&&T.ca?pct(fx/mcv/T.ca)+' du CA réalisé':''}).</p></div>
  <div class="card"><h2>Charges par moyen de paiement</h2><p class="note">Montants TTC décaissés sur la période.</p>${hbars(Object.entries(pay).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({l:k,v,c:'var(--s2)'})))}</div></div>`},
 after(){const p=P();$$('[data-seg]').forEach(b=>b.onclick=()=>{ui.seg=b.dataset.seg;st.settings.segMode=b.dataset.seg==='custom'?'custom':'auto';saveMeta();recompute();render()});
  $$('[data-cseg]').forEach(i=>i.onchange=()=>{setRule(i.dataset.cseg,{seg:i.value.trim()},true);toast('Segment enregistré.')});
  chart('cSeg',(el,W)=>{const cs=[...D.clients.values()];const mode=ui.seg;const segOf=c=>mode==='canal'?(c.channel||'Autre'):mode==='custom'?(c.seg||'Non segmenté'):c.tier;
    const tot={};cs.forEach(c=>{const s=segOf(c);tot[s]=(tot[s]||0)+sum(c.units.filter(u=>u.d>=p.from&&u.d<=p.to),u=>u.ht)});const TO=['Grand compte','Standard','Essentiel','Ponctuel'];let order=Object.keys(tot).sort((a,b)=>mode==='auto'?TO.indexOf(a)-TO.indexOf(b):tot[b]-tot[a]);const top=order.slice(0,order.length>6?5:6);const fold=s=>top.includes(s)?s:'Autres';const names=order.length>6?[...top,'Autres']:top;
    const ms=p.months;const series=names.map((n,i)=>({name:n,color:COLS[i],values:ms.map(m=>r2(sum(cs.filter(c=>fold(segOf(c))===n),c=>sum(c.units.filter(u=>U.mk(u.d)===m&&u.d>=p.from&&u.d<=p.to),u=>u.ht))))}));
    barChart(el,W,{title:'CA par segment',labels:ms,series,stack:true,fx:fxM,tx:txM})});
 }};
/* ================= charges, TVA, recommandations, opérations, paramétrage ================= */
V.charges={html(){
  const p=P(),T=PL(p.from,p.toEff),N1=PL(p.prev.from,p.prev.to);
  const rubs=Object.entries(T.byRub).filter(([k,v])=>v<0&&E.R[k].kind==='pl').map(([k,v])=>({k,v:-v,n:-(N1.byRub[k]||0)})).sort((a,b)=>b.v-a.v);
  const subs=E.subscriptions(D);const subT=sum(subs.filter(s=>s.rub!=='st'),s=>s.annual);
  const sup=[...D.tags.values()].filter(t=>E.R[t.rub].kind==='pl'&&!['ca','ca2','subv','autprod','prfin'].includes(t.rub)).map(t=>{const ls=D.lines.filter(l=>l.k===t.key&&l.d>=p.from&&l.d<=p.to);return{t,ht:-sum(ls,l=>l.ht),n:ls.length}}).filter(x=>x.ht>0.5).sort((a,b)=>b.ht-a.ht);
  const ms=p.months.slice(-12);const mt=ms.map(m=>{const a=m+'-01'<p.fromEff?p.fromEff:m+'-01',b=U.eom(m)>p.toEff?p.toEff:U.eom(m);return E.plRaw(D,a,b).byRub});
  const dr=drifts();
  return`<div class="hd"><div><h1>Charges HT : ${eur(T.charges)}, soit ${pct(T.ca?T.charges/T.ca:0)} du chiffre d'affaires</h1><p class="sub">${esc(p.label)} · ${delta(T.charges,N1.charges,true)} · la sous-traitance pèse ${pct(T.ca?T.st/T.ca:0)} du CA.</p></div><div class="acts"><button class="btn g" id="chX">Exporter (Excel)</button></div></div>
  <div class="kpis">${kpi('Sous-traitance & freelances',eur(T.st),T.ca?pct(T.st/T.ca,1)+' du CA':'',true)}${kpi('Charges externes',eur(T.ext),T.ca?pct(T.ext/T.ca,1)+' du CA':'')}${kpi('Personnel',eur(T.sal+T.soc),'salaires et charges sociales')}${kpi('Abonnements récurrents',eur(subT),'par an, hors sous-traitance')}</div>
  <div class="g2"><div class="card"><h2>Charges par rubrique</h2><p class="note">HT sur la période, avec l'évolution par rapport à la même période un an plus tôt.</p>${hbars(rubs.map(r=>({l:RL(r.k),v:r.v,c:'var(--s2)',s:r.n>0.5?((r.v-r.n)/r.n>=0?'+':'−')+pct(Math.abs((r.v-r.n)/r.n))+' vs N-1':'nouveau'})))}</div>
  <div class="card"><h2>Dérives récentes</h2><p class="note">Rubriques dont la moyenne des 3 derniers mois dépasse de plus de 25 % celle des 3 mois précédents.</p>${dr.length?`<table><thead><tr><th>Rubrique</th><th class="n">3 mois préc.</th><th class="n">3 derniers mois</th><th class="n">Écart/mois</th></tr></thead><tbody>${dr.map(x=>`<tr><td>${esc(RL(x.k))}</td><td class="n">${eur(x.a)}</td><td class="n">${eur(x.b)}</td><td class="n neg">+${eur(x.b-x.a)}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">Aucune dérive significative.</p>'}
  <h3 style="margin-top:18px">Charges récurrentes détectées</h3><p class="note">Fournisseurs payés au moins 4 mois sur 6 pour un montant stable : vos abonnements et contrats.</p><div class="scroll"><table class="stack"><thead><tr><th>Fournisseur</th><th>Rubrique</th><th class="n">Par mois</th><th class="n">Par an</th></tr></thead><tbody>${subs.map(s=>`<tr><td>${esc(s.name)}</td><td>${esc(RL(s.rub))}</td><td class="n">${eur(s.monthly)}</td><td class="n">${eur(s.annual)}</td></tr>`).join('')}</tbody></table></div></div></div>
  <div class="card"><h2>Charges mensuelles par rubrique</h2><p class="note">HT, ${ms.length} derniers mois de la période. Les cases les plus foncées sont les mois les plus chargés de chaque rubrique.</p><div class="scroll"><table class="sticky"><thead><tr><th>Rubrique</th>${ms.map(m=>`<th class="n">${esc(fxM(m))}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>${rubs.map(r=>{const v=mt.map(b=>-(b[r.k]||0));const mx=Math.max(1,...v);return`<tr><td>${esc(RL(r.k))}</td>${v.map(x=>`<td class="n" style="${x>0.5?`background:color-mix(in srgb,var(--s2) ${Math.round(x/mx*38)}%,transparent)`:''}">${x>0.5?eur(x):''}</td>`).join('')}<td class="n"><b>${eur(sum(v))}</b></td></tr>`}).join('')}</tbody></table></div></div>
  <div class="card"><h2>Principaux fournisseurs</h2><p class="note">Libellés de dépenses classés par montant HT sur la période.</p><div class="scroll"><table class="stack"><thead><tr><th>Fournisseur / libellé</th><th>Rubrique</th><th class="n">Opérations</th><th class="n">Total HT</th><th class="n">Part des charges</th><th>Dernière</th></tr></thead><tbody>${sup.slice(0,25).map(x=>`<tr><td>${esc(x.t.name)}${x.t.src==='auto'?'<span class="tag a">à vérifier</span>':''}</td><td>${esc(RL(x.t.rub))}</td><td class="n">${x.n}</td><td class="n">${eur(x.ht)}</td><td class="n">${pct(T.charges?x.ht/T.charges:0,1)}</td><td>${dFr(x.t.last)}</td></tr>`).join('')}</tbody></table></div></div>`},
 after(){$('#chX').onclick=()=>{const p=P(),T=PL(p.from,p.toEff);exportXlsx('Charges.xlsx',[['Charges',[['Rubrique','Compte','Total HT'],...Object.entries(T.byRub).filter(([k,v])=>v<0).map(([k,v])=>[RL(k),E.R[k].pcg,r2(-v)])]]])}}};
function drifts(){return memo('drift',()=>{const end=U.mk(D.last),full=D.last===U.eom(end)?end:U.addMonths(end,-1);
  const A=E.plRaw(D,U.addMonths(full,-5)+'-01',U.eom(U.addMonths(full,-3))).byRub,B=E.plRaw(D,U.addMonths(full,-2)+'-01',U.eom(full)).byRub;const out=[];
  for(const k of new Set([...Object.keys(A),...Object.keys(B)])){const r=E.R[k];if(r.kind!=='pl'||['ca','ca2','subv','autprod','prfin'].includes(k))continue;const a=-(A[k]||0)/3,b=-(B[k]||0)/3;if(b>a*1.25&&b-a>150)out.push({k,a,b})}
  return out.sort((x,y)=>(y.b-y.a)-(x.b-x.a))})}

/* ---------- TVA ---------- */
V.tva={html(){
  const p=P(),vm=E.vatMonthly(D,p.fromEff,p.toEff);const B=BIL(D.last);
  const coll=sum(vm,x=>x.coll),ded=sum(vm,x=>x.ded),paid=sum(vm,x=>x.paid);
  const byRate={};for(const l of D.lines){if(l.d<p.from||l.d>p.to||!l.vat)continue;const k=(l.vat>0?'Collectée ':'Déductible ')+String(l.rate).replace('.',',')+' %';byRate[k]=(byRate[k]||0)+Math.abs(l.vat)}
  const next=U.addMonths(U.mk(D.last),1);
  return`<div class="hd"><div><h1>${B.tvaNet>=0?`TVA estimée à reverser : ${eur(B.tvaNet)}`:`Crédit de TVA estimé : ${eur(-B.tvaNet)}`}</h1><p class="sub">Position au ${dFr(D.last)} : TVA collectée sur vos encaissements − TVA déductible sur vos dépenses − TVA déjà versée. ${B.tvaNet>0?`À provisionner pour la déclaration de ${U.mLong(next).replace(/^./,c=>c.toUpperCase())}.`:''}</p></div></div>
  <div class="kpis">${kpi('Collectée',eur(coll),esc(p.label))}${kpi('Déductible',eur(ded),'dépenses et immobilisations')}${kpi('TVA nette de la période',eur(coll-ded),'')}${kpi('Versée au Trésor',eur(paid),'sur la période')}${kpi('Solde à date',eur(B.tvaNet),B.tvaNet>=0?'dette envers l’État':'créance sur l’État',true)}</div>
  <div class="card"><h2>TVA collectée et déductible par mois</h2>${legend([{n:'Collectée',c:'var(--s1)'},{n:'Déductible',c:'var(--s2)'},{n:'Versée',c:'var(--s3)',t:'ln'}])}<div class="chart" id="cVat"></div></div>
  <div class="g2"><div class="card"><h2>Détail mensuel</h2><div class="scroll"><table class="stack"><thead><tr><th>Mois</th><th class="n">Collectée</th><th class="n">Déductible</th><th class="n">Nette</th><th class="n">Versée</th><th class="n">Solde fin de mois</th></tr></thead><tbody>${vm.map(x=>`<tr><td>${esc(U.mLong(x.m))}</td><td class="n">${eur(x.coll)}</td><td class="n">${eur(x.ded)}</td><td class="n">${eur(x.net)}</td><td class="n">${eur(x.paid)}</td><td class="n">${eur(BIL(U.eom(x.m)>D.last?D.last:U.eom(x.m)).tvaNet)}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="card"><h2>Par taux</h2>${hbars(Object.entries(byRate).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({l:k,v,c:k.startsWith('Coll')?'var(--s1)':'var(--s2)'})))}<p class="note" style="margin-top:14px">Estimation fondée sur les taux de TVA de chaque rubrique : prestations de services taxées à l'encaissement, frais de mission à 10 %, abonnements étrangers sans TVA (autoliquidation neutre). Un commentaire « TVA 0 % » ou « TVA 20 % » sur une opération remplace le taux par défaut. À rapprocher de vos déclarations CA3.</p></div></div>`},
 after(){const p=P();chart('cVat',(el,W)=>{const vm=E.vatMonthly(D,p.fromEff,p.toEff);barChart(el,W,{title:'TVA mensuelle',labels:vm.map(x=>x.m),series:[{name:'Collectée',values:vm.map(x=>x.coll),color:'var(--s1)'},{name:'Déductible',values:vm.map(x=>x.ded),color:'var(--s2)'}],line:{name:'Versée',values:vm.map(x=>x.paid),color:'var(--s3)'},fx:fxM,tx:txM})})}};

/* ---------- RECOMMANDATIONS ---------- */
function lev(a,b){if(a===b)return 0;const m=a.length,n=b.length;if(!m||!n)return m||n;let v=Array.from({length:n+1},(_,i)=>i);for(let i=1;i<=m;i++){let prev=v[0];v[0]=i;for(let j=1;j<=n;j++){const t=v[j];v[j]=Math.min(v[j]+1,v[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=t}}return v[n]}
function recos(){return memo('recos',()=>{
  const out=[],add=(s,t,p,fig,href)=>out.push({s,t,p,fig,href});
  const p=P(),T=PL(p.from,p.toEff),bank=bankAt(D.last),oa=outAvg(3),aut=oa?bank/oa:99,F=FC('c'),Fp=FC('p');
  const cs=[...D.clients.values()],act=cs.filter(c=>c.recurring&&(c.status==='ok'||c.status==='late')),mrr=sum(act,c=>c.mrr);
  const target=+st.settings.cashMonths||3;
  const rc=recon();if(rc.has&&Math.abs(rc.gap)>=1)add('warn','Écart de rapprochement bancaire',`Le solde calculé au ${dFr(rc.d)} (${eur(rc.calc,2)}) diffère du solde réel saisi (${eur(rc.real,2)}). Tant que l'écart n'est pas expliqué, trésorerie, résultat et prévisionnel sont faussés.`,eur(rc.gap,2),'#tresorerie');
  if(aut<1.5)add('crit','Trésorerie tendue',`Le solde couvre ${autTxt(aut)} de décaissements (moyenne ${eur(oa)}/mois). Sécurisez les encaissements en retard, décalez les dépenses non essentielles et envisagez une ligne de trésorerie avant d'en avoir besoin.`,eur(bank),'#tresorerie');
  else if(aut<target)add('warn','Coussin de trésorerie sous l’objectif',`${autTxt(aut)} de décaissements couverts, pour un objectif de ${target} mois. Il manque environ ${eur(oa*target-bank)} pour l'atteindre.`,eur(oa*target-bank),'#tresorerie');
  if(Fp.min.cash<0)add('crit','Le scénario prudent passe sous zéro',`Avec moitié moins de nouveaux clients et deux fois plus de départs, la trésorerie deviendrait négative en ${U.mLong(Fp.min.m)} (point bas ${eur(Fp.min.cash)}).`,eur(Fp.min.cash),'#previsionnel');
  else if(F.min.cash<oa){const ok=F.months.find(x=>x.cash>=oa);add('warn','Trésorerie prévisionnelle sous un mois de décaissements',`Dans le scénario central, le solde reste inférieur à un mois de décaissements (${eur(oa)})${ok?` jusqu'en ${U.mLong(U.addMonths(ok.m,-1))}`:' sur tout l’horizon'} ; point le plus bas : ${eur(F.min.cash)} en ${U.mLong(F.min.m)}.`,eur(F.min.cash),'#previsionnel')}
  const late=cs.filter(c=>c.status==='late');if(late.length)add('warn',`${late.length} client${late.length>1?'s':''} en retard de paiement`,`${late.map(c=>`${c.name} (${c.daysLate} j)`).slice(0,4).join(', ')}${late.length>4?'…':''}. Relancez dès maintenant : l'e-mail de relance est prêt dans Clients & paiements.`,eur(sum(late,c=>c.due)),'#clients');
  const lost=cs.filter(c=>c.status==='lost'&&c.lostOn>=U.addMonths(U.mk(D.last),-6)+'-01');if(lost.length)add('warn',`${lost.length} client${lost.length>1?'s':''} perdu${lost.length>1?'s':''} en 6 mois`,`${lost.map(c=>c.name).slice(0,4).join(', ')} : ${eur(sum(lost,c=>c.mrr))} HT de revenu mensuel en moins. Un appel de fidélisation permet souvent de comprendre (prix, résultats, interlocuteur) et parfois de récupérer le client.`,'−'+eur(sum(lost,c=>c.mrr))+'/mois','#clients');
  const cp=E.clientPeriod(D,p.from,p.to);
  if(cp.top1>0.2)add('warn','Dépendance au premier client',`${cp.rows[0].c.name} représente ${pct(cp.top1)} du CA de la période. Au-delà de 20 %, son départ fragiliserait fortement l'entreprise.`,pct(cp.top1),'#clients');
  else if(cp.top5>0.5)add('info','Concentration du portefeuille',`Les 5 premiers clients pèsent ${pct(cp.top5)} du CA.`,pct(cp.top5),'#clients');
  const stp=T.ca?T.st/T.ca:0;
  if(stp>0.4)add('warn','La sous-traitance absorbe une grande part du CA',`Les freelances et sous-traitants coûtent ${pct(stp)} du chiffre d'affaires, ce qui laisse ${pct(1-stp)} pour couvrir toute la structure. Pistes : indexer leur rémunération sur la marge plutôt que sur le CA, réviser les prix des contrats les moins rentables, internaliser les missions récurrentes.`,pct(stp),'#charges');
  if(T.ca&&T.ebePct<0.1)add(T.ebe<0?'crit':'warn','Marge d’exploitation faible',`L'EBE représente ${pct(T.ebePct,1)} du CA (${eur(T.ebe)}). Pour une activité de conseil, viser 15 à 25 % donne de la marge de manœuvre pour investir et absorber un départ client.`,pct(T.ebePct,1),'#resultat');
  if(mrr>0){const up=mrr*12*0.05;add('opp','Effet d’une hausse tarifaire de 5 %',`Appliquée à votre revenu récurrent actuel (${eur(mrr)}/mois), elle rapporterait ${eur(up)} HT par an, directement en marge${stp?` (sous-traitance indexée au CA : environ ${eur(up*(1-stp))} net)`:''}. Une révision annuelle indexée est d'usage dans les contrats d'abonnement.`,'+'+eur(up)+'/an','#previsionnel')}
  const H=HYP(),be=F.breakEven;if(be!=null&&mrr<be)add('warn','Revenu récurrent sous le point mort',`Les charges fixes prévues (${eur(F.fixed)}/mois) demandent ${eur(be)} de CA mensuel compte tenu de la sous-traitance. Le récurrent actuel est de ${eur(mrr)}.`,'−'+eur(be-mrr)+'/mois','#previsionnel');
  drifts().slice(0,3).forEach(x=>add('warn',`Hausse des charges : ${RL(x.k)}`,`Moyenne des 3 derniers mois : ${eur(x.b)}/mois contre ${eur(x.a)} sur les 3 mois précédents.`,'+'+eur(x.b-x.a)+'/mois','#charges'));
  const subs=E.subscriptions(D).filter(s=>['saas','loc','telecom'].includes(s.rub));if(subs.length)add('opp','Revue des abonnements logiciels',`${subs.length} abonnements récurrents pour ${eur(sum(subs,s=>s.annual))} par an (${subs.slice(0,4).map(s=>s.name).join(', ')}…). Passer en facturation annuelle donne souvent 15 à 20 % de remise, et supprimer les outils redondants pèse directement sur la marge.`,eur(sum(subs,s=>s.annual))+'/an','#charges');
  const tv=[...D.tags.values()];const auto=tv.filter(t=>t.src==='auto');if(auto.length)add('info',`${auto.length} libellés classés automatiquement`,`Ils représentent ${eur(sum(auto,t=>Math.abs(t.total)))} de mouvements. Vérifiez leur rubrique et leur TVA dans Paramétrage pour fiabiliser résultat et TVA.`,String(auto.length),'#parametres');
  const names=tv.filter(t=>!t.merged).map(t=>({k:t.key,n:U.norm(t.name).replace(/[^A-Z0-9]/g,'')}));const dup=[];
  for(let i=0;i<names.length;i++)for(let j=i+1;j<names.length;j++){const a=names[i].n,b=names[j].n;if(a.length>4&&b.length>4&&Math.abs(a.length-b.length)<=2&&lev(a,b)<=Math.max(1,Math.floor(Math.min(a.length,b.length)/7)))dup.push([D.tags.get(names[i].k).name,D.tags.get(names[j].k).name])}
  if(dup.length)add('info','Libellés en double probables',`${dup.slice(0,3).map(d=>`« ${d[0]} » et « ${d[1]} »`).join(', ')}. Fusionnez-les (champ « Fusionner avec » dans Paramétrage) pour des statistiques justes.`,String(dup.length),'#parametres');
  const B=BIL(D.last);if(B.tvaNet>0)add('info','Provision de TVA',`Environ ${eur(B.tvaNet)} de TVA nette restent à reverser : à garder de côté pour la prochaine déclaration.`,eur(B.tvaNet),'#tva');
  const fyNow=E.fyOf(D,D.last);const Pn=PL(fyNow.start,D.last);if(Pn.is>0)add('info',"Provision d'impôt sur les sociétés",`Sur ${fyNow.label.toLowerCase()}, le bénéfice estimé conduit à environ ${eur(Pn.is)} d'IS${st.settings.reducedIS!==false?' (taux réduit de 15 %)':''}, payable après la clôture.`,eur(Pn.is),'#resultat');
  const ch={};act.forEach(c=>ch[c.channel]=(ch[c.channel]||0)+c.mrr);const vir=(ch['Virement']||0)/Math.max(1,mrr);if(vir>0.25)add('opp','Passer les virements au prélèvement',`${pct(vir)} du revenu récurrent arrive par virement. Le prélèvement SEPA réduit les retards et le temps passé à relancer.`,pct(vir),'#segments');
  const fees=-sum(D.lines.filter(l=>l.est&&l.d>=U.addMonths(U.mk(D.last),-11)+'-01'),l=>l.ht);if(fees>0)add('info','Frais de prélèvement',`Commissions estimées à ${eur(D.feePer,2)} par prélèvement, soit ${eur(fees)} sur 12 mois : elles sont réintégrées au CA brut et comptées en frais bancaires.`,eur(fees),'#charges');
  const tr=(T.byRub.resto||0)+(T.byRub.hotel||0)+(T.byRub.depl||0)+(T.byRub.ndf||0);if(T.ca&&-tr/T.ca>0.06)add('warn','Frais de déplacement et de mission élevés',`Restauration, hébergement et transports représentent ${pct(-tr/T.ca,1)} du CA (${eur(-tr)}). Regroupez les visites clients par zone et privilégiez le distanciel pour les points de suivi.`,pct(-tr/T.ca,1),'#charges');
  if(aut>8&&bank>40000)add('opp','Excédent de trésorerie à placer',`Au-delà de ${target} mois de coussin, environ ${eur(bank-oa*target)} pourraient être placés sur un compte à terme rémunéré.`,eur(bank-oa*target),'#tresorerie');
  if(T.rn<0)add('crit','Exercice déficitaire',`La période affiche une perte de ${eur(-T.rn)}. Identifiez les clients non rentables et les charges à réduire en priorité.`,eur(T.rn),'#resultat');
  const o={crit:0,warn:1,opp:2,info:3};return out.sort((a,b)=>o[a.s]-o[b.s]);
})}
const recoHTML=r=>`<div class="reco">${sev(r.s)}<div><h3>${r.href?`<a href="${r.href}" style="color:inherit">${esc(r.t)}</a>`:esc(r.t)}</h3><p>${esc(r.p)}</p></div><div class="fig">${esc(r.fig||'')}</div></div>`;
V.conseils={html(){const R=recos();const c=k=>R.filter(r=>r.s===k).length;
  return`<div class="hd"><div><h1>${c('crit')+c('warn')} point${c('crit')+c('warn')>1?'s':''} d'attention, ${c('opp')} opportunité${c('opp')>1?'s':''}</h1><p class="sub">Analyse automatique de la trésorerie, des marges, des clients, des charges et de la fiscalité, recalculée à chaque import.</p></div></div>
  <div class="card">${R.map(recoHTML).join('')||'<p class="empty">Aucune alerte.</p>'}</div>
  <div class="card" id="aiCard"><h2>Analyse de direction financière par Claude</h2><p class="note">Claude lit la synthèse chiffrée de votre activité (pas le détail des opérations) et rédige un diagnostic avec un plan d'action priorisé.</p><button class="btn" id="aiGo">Lancer l'analyse</button><div class="ai" id="aiOut" style="margin-top:14px">${ui.ai?fmtAi(ui.ai):''}</div></div>`},
 after(){(async()=>{let s=null;try{s=window.claude&&claude.use?await claude.use('sample'):null}catch(e){}const b=$('#aiGo');if(!b)return;if(!s){$('#aiCard').hidden=true;return}b.onclick=()=>runAi(s)})()}};
function fmtAi(t){return esc(t).replace(/^#{1,4}\s*(.+)$/gm,'<h4>$1</h4>').replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/^\s*[-*]\s+/gm,'• ')}
async function runAi(sample){
  const b=$('#aiGo'),o=$('#aiOut');b.disabled=true;b.textContent='Analyse en cours…';o.textContent='';
  const p=P(),T=PL(p.from,p.toEff),N1=PL(p.prev.from,p.prev.to),B=BIL(D.last),F=FC('c'),cs=[...D.clients.values()],cp=E.clientPeriod(D,p.from,p.to);
  const data={societe:st.settings.company,periode:p.label,donnees_au:D.last,compte_resultat:{ca:T.ca,sous_traitance:T.st,charges_externes:T.ext,salaires:T.sal,charges_sociales:T.soc,subventions:T.subv,ebe:T.ebe,resultat_net_estime:T.rn,caf:T.caf,is_estime:T.is},n_1:{ca:N1.ca,ebe:N1.ebe,resultat_net:N1.rn},
    charges_par_rubrique:Object.fromEntries(Object.entries(T.byRub).filter(([k,v])=>v<0).map(([k,v])=>[RL(k),r2(-v)])),bilan:{tresorerie:B.A.bank,capitaux_propres:B.P.cp,dette_tva:B.P.tva,is_a_payer:B.P.is},
    autonomie_mois:r2(B.A.bank/Math.max(1,outAvg(3))),clients:{actifs:cs.filter(c=>c.recurring&&c.status!=='lost'&&c.status!=='oneoff').length,revenu_recurrent_mensuel:r2(sum(cs.filter(c=>c.status==='ok'||c.status==='late'),c=>c.mrr)),en_retard:cs.filter(c=>c.status==='late').map(c=>({nom:c.name,jours:c.daysLate,montant:c.due})),perdus_6_mois:cs.filter(c=>c.status==='lost').map(c=>c.name),top5_part:r2(cp.top5),top:cp.rows.slice(0,8).map(r=>({nom:r.c.name,ca:r.ht,part:r2(r.share)}))},
    previsionnel_12_mois:{ca:F.ca,resultat_avant_is:F.rcai,tresorerie_fin:F.end,point_bas:F.min.cash,mois_point_bas:F.min.m,point_mort_mensuel:F.breakEven,hypotheses:{nouveaux_clients_mois:HYP().newPerMonth,churn_pct:HYP().churnPct,sous_traitance_pct:HYP().stPct}},alertes_automatiques:recos().map(r=>r.t+' : '+r.p)};
  const prompt=`Tu es directeur administratif et financier d'une petite société française de conseil (activité d'abonnements mensuels payés par des hôtels, avec des freelances en sous-traitance). Voici la synthèse chiffrée de sa comptabilité (euros HT sauf trésorerie, comptabilité de trésorerie reconstituée depuis la banque) :\n${JSON.stringify(data)}\n\nRédige en français un diagnostic de direction financière clair et concret, sans tableau :\n## Diagnostic en 3 phrases\n## Points forts\n## Risques principaux (chiffrés)\n## Plan d'action priorisé (5 actions maximum, chacune avec l'impact estimé en euros et un délai)\n## Indicateurs à suivre chaque mois\nSois direct, chiffré, et n'invente aucune donnée absente de la synthèse. Rappelle en une ligne finale que c'est une estimation à valider avec l'expert-comptable.`;
  try{const r=await sample(prompt,{modelTier:'complex',onText:({text})=>{o.innerHTML=fmtAi(text)}});ui.ai=r.text;o.innerHTML=fmtAi(r.text)}
  catch(e){if(e&&e.code==='not_granted'){$('#aiCard').hidden=true;return}o.textContent=e&&e.code==='rate_limited'?'Trop de demandes pour le moment, réessayez dans quelques minutes.':'L’analyse n’a pas abouti. '+(e&&e.message||'')}
  finally{b.disabled=false;b.textContent='Relancer l’analyse'}
}

/* ---------- OPÉRATIONS ---------- */
const rubSelect=(v,attrs)=>{const g={};E.RUB.forEach(r=>(g[r.group]=g[r.group]||[]).push(r));return`<select class="in sm" ${attrs}>${Object.entries(g).map(([n,rs])=>`<optgroup label="${esc(n)}">${rs.map(r=>`<option value="${r.code}"${r.code===v?' selected':''}>${esc(r.label)}</option>`).join('')}</optgroup>`).join('')}</select>`};
const byTx=()=>memo('bytx',()=>{const m=new Map();for(const l of D.lines){(m.get(l.i)||m.set(l.i,[]).get(l.i)).push(l)}return m});
V.operations={html(){
  const p=P(),f=ui.op,q=U.norm(f.q),bt=byTx();
  let ids=[];D.tx.forEach((t,i)=>{if(t.date<p.from||t.date>p.to)return;if(f.dir==='in'&&t.amt<0||f.dir==='out'&&t.amt>0)return;const ls=bt.get(i)||[];
    if(f.rub&&!ls.some(l=>l.rub===f.rub))return;if(f.chk&&!ls.some(l=>{const ti=D.tags.get(l.k);return ti&&ti.src==='auto'}))return;
    if(q&&!U.norm(t.lib+' '+t.label+' '+t.tags+' '+t.com).includes(q)&&!ls.some(l=>U.norm(D.tags.get(l.k).name).includes(q)))return;ids.push(i)});
  ids.reverse();const PS=50,pages=Math.max(1,Math.ceil(ids.length/PS));if(f.page>=pages)f.page=pages-1;const pg=ids.slice(f.page*PS,f.page*PS+PS);
  const tot=sum(ids,i=>D.tx[i].amt);
  return`<div class="hd"><div><h1>${ids.length} opérations · solde net ${sg(tot)}</h1><p class="sub">${esc(p.label)}. Changer la rubrique d'un libellé l'applique à toutes ses opérations et met à jour tous les états.</p></div><div class="acts"><button class="btn g" id="opCsv">Exporter CSV</button><button class="btn g" id="opFec">Export FEC</button></div></div>
  <div class="card"><div class="fg" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));align-items:end"><label class="f">Recherche<input class="in" id="opQ" value="${esc(f.q)}" placeholder="intitulé, libellé, commentaire"></label><label class="f">Sens<select class="in" id="opD"><option value="all">Tous</option><option value="in"${f.dir==='in'?' selected':''}>Encaissements</option><option value="out"${f.dir==='out'?' selected':''}>Décaissements</option></select></label><label class="f">Rubrique<select class="in" id="opR"><option value="">Toutes</option>${E.RUB.map(r=>`<option value="${r.code}"${f.rub===r.code?' selected':''}>${esc(r.label)}</option>`).join('')}</select></label><label class="f" style="grid-auto-flow:column;justify-content:start;align-items:center;gap:8px;min-height:42px"><input type="checkbox" id="opC"${f.chk?' checked':''}> Seulement à vérifier</label></div></div>
  <div class="card"><div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Intitulé</th><th>Libellé et rubrique</th><th class="n">HT</th><th class="n">TVA</th><th class="n">TTC</th></tr></thead><tbody>${pg.map(i=>{const t=D.tx[i],ls=bt.get(i)||[];return`<tr><td style="white-space:nowrap">${dFr(t.date)}</td><td>${esc(t.lib)}${t.com?`<br><small class="mute">${esc(t.com)}</small>`:''}${D.U[i].derived?'<span class="tag a">libellé déduit</span>':''}</td><td>${ls.map(l=>{const ti=D.tags.get(l.k);return`<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:6px;align-items:center;margin-bottom:4px"><span>${esc(ti.name)}${l.est?'<span class="tag">estimé</span>':''}${ls.length>1?` <small class="mute">${eur(l.ttc,2)}</small>`:''}</span>${l.est?`<span class="mute">${esc(RL(l.rub))}</span>`:rubSelect(ti.rub,`data-rk="${esc(l.k)}" aria-label="Rubrique de ${esc(ti.name)}"`)}</div>`}).join('')}</td><td class="n">${eur(sum(ls.filter(l=>E.R[l.rub].kind==='pl'||E.R[l.rub].kind==='immo'),l=>l.ht),2)}</td><td class="n">${eur(sum(ls,l=>l.vat),2)}</td><td class="n ${cl(t.amt)}">${eur(t.amt,2)}</td></tr>`}).join('')||'<tr><td colspan="6" class="empty">Aucune opération.</td></tr>'}</tbody></table></div>
  <div class="pager"><span>Page ${f.page+1} / ${pages}</span><button class="btn g s" id="opPrev"${f.page?'':' disabled'}>Précédente</button><button class="btn g s" id="opNext"${f.page<pages-1?'':' disabled'}>Suivante</button></div></div>`},
 after(){const f=ui.op;
  $('#opQ').oninput=e=>{f.q=e.target.value;f.page=0;clearTimeout(V.operations.t);V.operations.t=setTimeout(()=>{const pos=e.target.selectionStart;render();const q=$('#opQ');if(q){q.focus();q.setSelectionRange(pos,pos)}},250)};
  $('#opD').onchange=e=>{f.dir=e.target.value;f.page=0;render()};$('#opR').onchange=e=>{f.rub=e.target.value;f.page=0;render()};$('#opC').onchange=e=>{f.chk=e.target.checked;f.page=0;render()};
  $('#opPrev').onclick=()=>{f.page--;render();scrollTo(0,0)};$('#opNext').onclick=()=>{f.page++;render();scrollTo(0,0)};
  $$('[data-rk]').forEach(s=>s.onchange=()=>{const k=s.dataset.rk,ti=D.tags.get(k);setRule(k,{rub:s.value,ok:true,tva:''},true);render();toast(`« ${ti.name} » → ${RL(s.value)} (${ti.n} opération${ti.n>1?'s':''})`)});
  $('#opCsv').onclick=()=>{const p=P();const n=v=>String(r2(v)).replace('.',',');const rows=[['Date','Banque','Intitulé','Libellé','Rubrique','Compte','Taux TVA','HT','TVA','TTC','Commentaire']];
    for(const l of D.lines){if(l.d<p.from||l.d>p.to)continue;const t=D.tx[l.i],ti=D.tags.get(l.k);rows.push([dFr(l.d),t.bank,t.lib,ti.name,RL(l.rub),ti.pcg,String(l.rate).replace('.',','),n(l.ht),n(l.vat),n(l.ttc),t.com])}
    const csv='﻿'+rows.map(r=>r.map(v=>{v=String(v??'');return/[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(';')).join('\r\n');saveFile('Operations '+p.from+' '+p.toEff+'.csv',csv,csv)};
  $('#opFec').onclick=()=>fecExport();
 }};
function fecExport(){const p=P();const txt=E.fec(D,p.from,p.to);saveFile('FEC '+p.from.replace(/-/g,'')+'-'+p.toEff.replace(/-/g,'')+'.txt',txt,txt)}

/* ---------- PARAMÉTRAGE ---------- */
V.parametres={html(){
  const s={...E.DEFAULT_SETTINGS,...st.settings},f=ui.pr,q=U.norm(f.q);
  let tags=[...D.tags.values()].filter(t=>!t.key.startsWith('__'));
  tags=tags.filter(t=>(!q||U.norm(t.name).includes(q)||[...t.names].some(n=>U.norm(n).includes(q)))&&(f.f==='all'||f.f==='auto'&&t.src==='auto'||f.f==='cli'&&t.rub==='ca'||f.f==='chg'&&E.R[t.rub].kind==='pl'&&!['ca','ca2','subv','autprod','prfin'].includes(t.rub)||f.f==='bil'&&E.R[t.rub].kind!=='pl'));
  tags.sort((a,b)=>(a.src==='auto')===(b.src==='auto')?Math.abs(b.total)-Math.abs(a.total):a.src==='auto'?-1:1);
  const PS=40,pages=Math.max(1,Math.ceil(tags.length/PS));if(f.page>=pages)f.page=pages-1;const pg=tags.slice(f.page*PS,f.page*PS+PS);
  const allNames=[...D.tags.values()].map(t=>t.name);const segs=[...new Set([...D.tags.values()].map(t=>t.seg).filter(Boolean))];
  const nAuto=[...D.tags.values()].filter(t=>t.src==='auto').length;
  return`<div class="hd"><div><h1>Paramétrage</h1><p class="sub">Société, exercice, règles de classement des libellés et gestion des données. Chaque modification recalcule immédiatement tous les états.</p></div></div>
  <div class="card" id="setF"><h2>Société et exercice</h2><div class="fg" style="margin-top:12px">
   <label class="f">Nom de la société<input class="in" data-s="company" value="${esc(s.company)}"></label>
   <label class="f">Début d'exercice<select class="in" data-s="fyStart">${MONTHS.map((m,i)=>`<option value="${i+1}"${+s.fyStart===i+1?' selected':''}>${m}</option>`).join('')}</select></label>
   <label class="f">Clôture du 1er exercice (si exercice long ou court)<input type="date" class="in" data-s="firstFyEnd" value="${esc(s.firstFyEnd)}"></label>
   <label class="f">Solde bancaire avant la 1re opération (€)<input type="number" step="0.01" class="in" data-s="opening" value="${+s.opening||0}"></label>
   <label class="f">Durée d'amortissement du matériel (ans)<input type="number" min="1" max="10" class="in" data-s="amortYears" value="${+s.amortYears}"></label>
   <label class="f">Taux d'IS<select class="in" data-s="reducedIS"><option value="1"${s.reducedIS!==false?' selected':''}>15 % jusqu'à 42 500 €, puis 25 %</option><option value="0"${s.reducedIS===false?' selected':''}>25 %</option></select></label>
   <label class="f">Régime de TVA<select class="in" data-s="vatRegime"><option value="mensuel"${s.vatRegime==='mensuel'?' selected':''}>Réel normal mensuel</option><option value="trimestriel"${s.vatRegime==='trimestriel'?' selected':''}>Trimestriel</option></select></label>
   <label class="f">Objectif de trésorerie (mois de décaissements)<input type="number" min="1" max="24" class="in" data-s="cashMonths" value="${+s.cashMonths}"></label>
   <label class="f">Frais par prélèvement client<select class="in" data-s="feeMode"><option value="auto"${s.feeMode!=='manual'?' selected':''}>Détection automatique${D.feePer?' ('+eur(D.feePer,2)+')':' (aucun détecté)'}</option><option value="manual"${s.feeMode==='manual'?' selected':''}>Montant fixe</option></select></label>
   <label class="f">Doublons sans libellé à l'import<select class="in" data-s="dropDup"><option value="1"${s.dropDup!==false?' selected':''}>Écarter automatiquement</option><option value="0"${s.dropDup===false?' selected':''}>Conserver</option></select></label>
   ${s.feeMode==='manual'?`<label class="f">Montant par prélèvement (€ TTC)<input type="number" step="0.01" class="in" data-s="feePer" value="${+s.feePer||0}"></label>`:''}
  </div></div>
  <div class="card"><div class="hd" style="margin:0 0 10px"><div><h2>Règles de classement</h2><p class="note" style="margin:4px 0 0">${D.tags.size} libellés · ${nAuto} classés automatiquement à vérifier. Une règle s'applique à toutes les opérations du libellé, passées et futures.</p></div>
   <div class="acts"><input class="in" id="prQ" placeholder="Rechercher un libellé" value="${esc(f.q)}" style="width:220px" aria-label="Rechercher un libellé"><div class="chips">${[['all','Tous'],['auto','À vérifier'],['cli','Clients'],['chg','Charges'],['bil','Bilan']].map(([k,l])=>`<button class="chip${f.f===k?' on':''}" data-prf="${k}">${l}</button>`).join('')}</div></div></div>
   <datalist id="tagL">${allNames.map(n=>`<option value="${esc(n)}">`).join('')}</datalist><datalist id="segL2">${segs.map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
   <div class="scroll"><table class="stack rt"><thead><tr><th>Libellé</th><th>Rubrique</th><th>TVA</th><th>Compte</th><th>Segment</th><th>Fusionner avec</th><th></th></tr></thead><tbody>${pg.map(t=>`<tr data-tk="${esc(t.key)}"><td><b>${esc(t.name)}</b>${t.src==='auto'?'<span class="tag a">auto</span>':t.src==='std'?'<span class="tag">standard</span>':''}${t.merged?'<span class="tag">fusionné</span>':''}${t.derived?'<span class="tag">déduit de l’intitulé</span>':''}<br><small class="mute">${t.n} opération${t.n>1?'s':''} · ${eur(t.total)} TTC · dernière le ${dFr(t.last)}</small></td>
    <td>${rubSelect(t.rub,'data-r="rub" aria-label="Rubrique"')}</td><td><select class="in sm" data-r="tva" aria-label="Taux de TVA">${E.TVA_RATES.map(v=>`<option value="${v}"${+t.tva===v?' selected':''}>${String(v).replace('.',',')} %</option>`).join('')}</select></td>
    <td><input class="in sm" data-r="pcg" value="${esc(t.pcg)}" style="width:96px" inputmode="numeric" aria-label="Compte"></td><td>${t.rub==='ca'?`<input class="in sm" data-r="seg" list="segL2" value="${esc(t.seg)}" style="width:130px" aria-label="Segment">`:''}</td>
    <td><input class="in sm" data-r="alias" list="tagL" value="${esc((st.rules[t.key]||{}).alias||'')}" style="width:150px" aria-label="Fusionner avec"></td><td>${t.src==='auto'?`<button class="btn g s" data-ok>Valider</button>`:''}</td></tr>`).join('')}</tbody></table></div>
   <div class="pager"><span>Page ${f.page+1} / ${pages}</span><button class="btn g s" id="prPrev"${f.page?'':' disabled'}>Précédente</button><button class="btn g s" id="prNext"${f.page<pages-1?'':' disabled'}>Suivante</button></div></div>
  <div class="card"><h2>Données</h2><p class="note">${Store.mode==='db'?'Les données sont enregistrées dans la base privée de cette page : vous et les personnes à qui vous donnez un accès Éditeur les retrouvez sur tous vos appareils.':Store.mode==='api'?'Les données et les fichiers importés sont enregistrés sur le serveur sécurisé (stockage Netlify en Europe) et partagés par tous les utilisateurs autorisés.':'Les données sont conservées dans ce navigateur uniquement.'} ${D.tx.length} opérations du ${dFr(D.first)} au ${dFr(D.last)}.</p>
   ${st.imports.length?`<div class="scroll"><table class="stack"><thead><tr><th>Import</th><th>Fichier</th><th>Période</th><th class="n">Nouvelles</th><th class="n">Mises à jour</th><th>Par</th><th></th></tr></thead><tbody>${[...st.imports].reverse().slice(0,20).map(i=>`<tr><td>${esc(dFr(i.at.slice(0,10)))} ${esc(i.at.slice(11))}</td><td>${esc(i.file)}</td><td>${dFr(i.from)} → ${dFr(i.to)}</td><td class="n">${i.added}</td><td class="n">${i.updated}</td><td>${esc(i.by||'')}</td><td>${i.fileId&&Store.mode==='api'?`<button class="btn g s" data-dlimp="${esc(i.fileId)}" data-fn="${esc(i.file)}">Télécharger</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:''}
   <div class="acts" style="margin-top:14px"><button class="btn" id="dImp">Importer un export</button><button class="btn g" id="dFec">Export FEC de la période</button><button class="btn g" id="dXls">Classeur Excel complet</button><button class="btn g" id="dBk">Sauvegarde complète (JSON)</button><button class="btn g" id="dRs">Restaurer une sauvegarde</button><button class="btn g" id="dDel">Tout effacer</button></div></div>
  ${Store.mode==='api'?`<div class="card"><h2>Utilisateurs et accès</h2><p class="note">Ajout de comptes, mots de passe et historique des connexions : <a href="#utilisateurs">section Utilisateurs</a>.</p></div>`:''}`},
 after(){
  $('#setF').addEventListener('change',e=>{const t=e.target,k=t.dataset.s;if(!k)return;let v=t.value;if(['fyStart','amortYears','cashMonths','isPayMonth'].includes(k))v=+v;if(['opening','feePer'].includes(k))v=+v||0;if(k==='reducedIS'||k==='dropDup')v=v==='1';st.settings[k]=v;saveMeta();recompute();if(k==='fyStart'||k==='firstFyEnd')ui.per={mode:'fy',fy:null};delete cache.P;render();toast('Paramètre enregistré.')});
  const f=ui.pr;$('#prQ').oninput=e=>{f.q=e.target.value;f.page=0;clearTimeout(V.parametres.t);V.parametres.t=setTimeout(()=>{const pos=e.target.selectionStart;render();const q=$('#prQ');if(q){q.focus();q.setSelectionRange(pos,pos)}},250)};
  $$('[data-prf]').forEach(b=>b.onclick=()=>{f.f=b.dataset.prf;f.page=0;render()});
  $('#prPrev').onclick=()=>{f.page--;render()};$('#prNext').onclick=()=>{f.page++;render()};
  $$('tr[data-tk]').forEach(tr=>{const k=tr.dataset.tk;
    tr.querySelectorAll('[data-r]').forEach(i=>i.onchange=()=>{const r=i.dataset.r;const patch={[r]:i.value.trim(),ok:true};if(r==='rub')patch.tva='';else if(r!=='alias'&&r!=='seg')patch.rub=D.tags.get(k).rub;if(r==='tva')patch.tva=+i.value;setRule(k,patch,true);render();toast('Règle enregistrée.')});
    const ok=tr.querySelector('[data-ok]');if(ok)ok.onclick=()=>{setRule(k,{rub:D.tags.get(k).rub,ok:true},true);render()}});
  $('#dImp').onclick=()=>$('#file').click();$('#dFec').onclick=()=>fecExport();
  $$('[data-dlimp]').forEach(b=>b.onclick=async()=>{try{const r=await Store.api('GET','files/'+b.dataset.dlimp);saveFile(b.dataset.fn||'export.xlsx',await r.blob())}catch(e){if(e.code!=='auth')toast('Fichier introuvable : '+e.message)}});
  if(false)Store.api('GET','log').then(r=>r.json()).then(j=>{const L=j.log||[];$('#logT').innerHTML=L.length?`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Identifiant</th><th>Résultat</th><th>Adresse</th></tr></thead><tbody>${L.map(x=>`<tr><td>${esc(x.at.replace('T',' ').slice(0,16))}</td><td>${esc(x.u)}</td><td>${x.ok?'<span class="bd bd-ok"><i>✓</i>Réussie</span>':'<span class="bd bd-lost"><i>×</i>Échec</span>'}</td><td class="mute">${esc(x.ip||'')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="note">Aucune connexion enregistrée.</p>'}).catch(()=>{const t=$('#logT');if(t)t.innerHTML='<p class="note">Historique indisponible.</p>'});
  $('#dXls').onclick=()=>{const p=P(),T=PL(p.from,p.toEff);const pa=plAoa();const B=BIL(p.toEff);const cp=E.clientPeriod(D,p.from,p.to);
    exportXlsx('Comptabilite '+(st.settings.company||'')+' '+p.toEff+'.xlsx',[['Compte de résultat',pa],['Bilan',[['Bilan au '+dFr(B.T),''],...Object.entries(B.A).map(([k,v])=>['Actif · '+k,v]),...Object.entries(B.P).map(([k,v])=>['Passif · '+k,v])]],['Clients',[['Client','Statut','CA HT','Mensuel','Dernier paiement'],...cp.rows.map(r=>[r.c.name,E.STATUS[r.c.status],r.ht,r.c.mrr,r.c.last])]],['Opérations',[['Date','Intitulé','Libellé','Rubrique','HT','TVA','TTC'],...D.lines.filter(l=>l.d>=p.from&&l.d<=p.to).map(l=>[l.d,D.tx[l.i].lib,D.tags.get(l.k).name,RL(l.rub),l.ht,l.vat,l.ttc])]]])};
  $('#dBk').onclick=()=>{const j=JSON.stringify({app:'pilotage-compta',v:1,exported:now(),settings:st.settings,rules:st.rules,fc:st.fc,imports:st.imports,inv:st.inv,ign:st.ign,alloc:st.alloc,tx:st.tx});saveFile('Sauvegarde comptabilite '+D.last+'.json',j)};
  $('#dRs').onclick=()=>$('#bkfile').click();
  $('#dDel').onclick=()=>confirmBox('Tout effacer ?','Toutes les opérations, règles, factures et hypothèses seront supprimées. Pensez à faire une sauvegarde avant.','Tout effacer',async()=>{const ids=[...Store.docs.keys()];Object.assign(st,{tx:[],rules:{},imports:[],fc:null,inv:[],settings:{},ign:[],alloc:{}});recompute();render();for(const id of ids)await Store.del(id);toast('Données effacées.')});
 }};
async function restore(file){let j;try{j=JSON.parse(await file.text())}catch(e){toast('Fichier de sauvegarde illisible.');return}if(j.app!=='pilotage-compta'||!Array.isArray(j.tx)){toast("Ce fichier n'est pas une sauvegarde de cette application.");return}
  confirmBox('Restaurer cette sauvegarde ?',`${j.tx.length} opérations, sauvegarde du ${esc(j.exported||'')}. Les données actuelles seront remplacées.`,'Restaurer',async()=>{
    const old=[...Store.docs.keys()];Object.assign(st,{tx:j.tx,settings:j.settings||{},rules:j.rules||{},fc:j.fc||null,imports:j.imports||[],inv:j.inv||[],ign:j.ign||[],alloc:j.alloc||{}});recompute();render();
    for(const id of old)if(id.startsWith('tx-')||id.startsWith('inv-'))await Store.del(id);
    await saveMonths(new Set(st.tx.map(t=>t.date.slice(0,7))));for(const i of st.inv){const{id,...v}=i;await Store.set('inv-'+id,v)}await saveMeta(true);toast('Sauvegarde restaurée.')})}


/* ---------- diagnostic serveur (version Netlify) ---------- */
function serverHelp(){const d=Store.diag||{};const c=d.code;
  const cause=c==='reseau'?"Le serveur n'a pas répondu (coupure réseau ou site indisponible).":c===404||(c&&!d.json)?"La fonction serveur <b>/api</b> n'est pas déployée sur ce site (réponse "+esc(String(c))+").":"La fonction serveur répond avec une erreur (code "+esc(String(c||'inconnu'))+").";
  return`<div class="card"><h2>Pourquoi les données ne sont pas enregistrées sur le serveur</h2><p>${cause}</p>
  <p class="note">Tant que ce n'est pas corrigé, chaque navigateur garde ses propres données et aucun identifiant n'est demandé.</p>
  <h3 style="margin-top:14px">Vérifications, dans l'ordre</h3><ol class="note" style="padding-inline-start:20px;line-height:1.7">
  <li>Le site doit être <b>relié au dépôt GitHub</b> (Netlify → Add new project → Import an existing project → GitHub). Un site publié par glisser-déposer (Netlify Drop) n'exécute pas la fonction serveur.</li>
  <li>Le dépôt doit contenir, <b>à la racine</b> : <code>package.json</code>, <code>netlify.toml</code>, <code>netlify/functions/api.mjs</code> et <code>netlify/lib/core.mjs</code>.</li>
  <li>Dans Netlify → <b>Deploys</b> → dernier déploiement : le statut doit être « Published » et la rubrique <b>Functions</b> doit lister <code>api</code>. Sinon, ouvrez le journal de déploiement (Deploy log) pour voir l'erreur.</li>
  <li>Après un ajout de fichiers, relancez si besoin : Deploys → Trigger deploy → Deploy project.</li>
  <li>Si la fonction est listée mais renvoie une erreur : Netlify → Logs → Functions → <code>api</code>.</li></ol>
  <div class="acts" style="margin-top:12px"><button class="btn" data-reload>Réessayer</button><a class="btn g" href="/api/health" target="_blank" rel="noopener">Tester /api/health</a></div></div>`}
function serverDialog(){dialog(`<h2>Serveur non joignable</h2><p>Ce site n'arrive pas à joindre sa fonction serveur : <b>les données ne sont pas enregistrées sur le serveur</b> et aucun identifiant n'est demandé.</p><p class="note">La cause et la marche à suivre sont dans la section Utilisateurs.</p><div class="acts"><button class="btn g" data-close>Continuer quand même</button><button class="btn" id="sdGo">Voir la cause</button></div>`,(d,close)=>{d.querySelector('#sdGo').onclick=()=>{close();go('utilisateurs')}})}

/* ---------- UTILISATEURS (version serveur) ---------- */
const genPw=()=>{const A='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';const r=new Uint32Array(14);crypto.getRandomValues(r);return Array.from(r,x=>A[x%A.length]).join('').replace(/(.{5})(?=.)/g,'$1-')};
V.utilisateurs={html(){
  if(Store.mode==='db')return`<div class="hd"><div><h1>Utilisateurs</h1><p class="sub">Dans cette version Claude, les données sont déjà enregistrées dans la base de l'application, et l'accès se gère avec le bouton Partager : donnez le rôle Éditeur aux personnes qui doivent voir et modifier la comptabilité. La gestion des comptes par identifiant et mot de passe se trouve dans la version hébergée sur Netlify.</p></div></div>`;
  if(Store.mode!=='api')return`<div class="hd"><div><h1>Utilisateurs</h1><p class="sub">La connexion par identifiant et la gestion des comptes ne sont pas actives : ce site ne joint pas son serveur.</p></div></div>${serverHelp()}`;
  const adm=Store.user&&Store.user.role==='admin';
  return`<div class="hd"><div><h1>Utilisateurs</h1><p class="sub">Les personnes autorisées à se connecter. ${adm?'En tant qu’administrateur, vous ajoutez, modifiez et supprimez les comptes.':'Seuls les administrateurs peuvent gérer les comptes ; vous pouvez changer votre mot de passe.'}</p></div></div>
  ${adm?`<div class="card"><h2>Ajouter un utilisateur</h2><p class="note">Transmettez ensuite l'identifiant et le mot de passe à la personne : elle pourra changer son mot de passe depuis cette page.</p>
   <form id="uF" class="fg" style="align-items:end"><label class="f">Identifiant<input class="in" name="login" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="ex. mathis" pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{1,39}"></label>
   <label class="f">Mot de passe (8 caractères minimum)<span style="display:flex;gap:6px"><input class="in" name="password" id="uPw" required minlength="8" autocomplete="off" spellcheck="false"><button type="button" class="btn g s" id="uGen">Générer</button></span></label>
   <label class="f">Rôle<select class="in" name="role"><option value="user">Utilisateur</option><option value="admin">Administrateur</option></select></label><button class="btn">Ajouter</button></form></div>
  <div class="card"><h2>Comptes</h2><p class="note">Un administrateur gère les comptes ; un utilisateur accède à toute la comptabilité.</p><div id="uL"><p class="note">Chargement…</p></div></div>`:''}
  ${adm?`<div class="card"><h2>Intégration dans un hub</h2><p class="note">Pour afficher l'application dans un autre site (hub interne, portail), indiquez l'adresse de ce site, une par ligne. Seuls ces sites pourront l'intégrer ; l'adresse principale reste protégée.</p>
   <form id="eF" class="fg" style="align-items:end"><label class="f" style="flex:1 1 320px">Adresses des hubs autorisés<textarea class="in" id="eO" rows="3" spellcheck="false" placeholder="https://hub.lewys.fr"></textarea></label><button class="btn">Enregistrer</button></form>
   <p class="note" style="margin-top:12px">Adresse à mettre dans le hub : <b>${esc(location.origin)}/embed</b></p>
   <div class="acts" style="justify-content:flex-start"><button class="btn g s" id="eCp">Copier le code d'intégration</button><a class="btn g s" href="/embed" target="_blank" rel="noopener">Tester /embed</a></div></div>`:''}
  <div class="card"><h2>Changer mon mot de passe</h2><form id="pF" class="fg" style="align-items:end"><label class="f">Mot de passe actuel<input class="in" type="password" name="current" required autocomplete="current-password"></label><label class="f">Nouveau mot de passe<input class="in" type="password" name="password" required minlength="8" autocomplete="new-password"></label><label class="f">Confirmation<input class="in" type="password" name="confirm" required autocomplete="new-password"></label><button class="btn">Enregistrer</button></form></div>
  <div class="card"><h2>Dernières connexions</h2><div id="logT"><p class="note">Chargement…</p></div></div>`},
 after(){if(Store.mode!=='api')return;const adm=Store.user&&Store.user.role==='admin';
  const fmt=d=>d?dFr(d.slice(0,10))+' '+d.slice(11,16):'jamais';
  const draw=L=>{const me=Store.user.name.toLowerCase();$('#uL').innerHTML=`<div class="scroll"><table class="stack"><thead><tr><th>Identifiant</th><th>Rôle</th><th>Créé le</th><th>Dernière connexion</th><th></th></tr></thead><tbody>${L.map(u=>`<tr><td><b>${esc(u.name)}</b>${u.name===me?' <span class="tag">vous</span>':''}</td><td><select class="in sm" data-urole="${esc(u.name)}"${u.name===me?' disabled':''} aria-label="Rôle de ${esc(u.name)}"><option value="user"${u.role!=='admin'?' selected':''}>Utilisateur</option><option value="admin"${u.role==='admin'?' selected':''}>Administrateur</option></select></td><td>${esc(fmt(u.created))}${u.by&&u.by!==u.name?` <span class="mute">par ${esc(u.by)}</span>`:''}</td><td>${esc(fmt(u.last))}</td><td style="white-space:nowrap"><button class="btn g s" data-upw="${esc(u.name)}">Nouveau mot de passe</button>${u.name!==me?` <button class="btn g s" data-udel="${esc(u.name)}">Supprimer</button>`:''}</td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-urole]').forEach(s=>s.onchange=()=>call('PUT','users/'+encodeURIComponent(s.dataset.urole),{role:s.value},'Rôle mis à jour.'));
    $$('[data-udel]').forEach(b=>b.onclick=()=>confirmBox('Supprimer ce compte ?',`« ${esc(b.dataset.udel)} » ne pourra plus se connecter. Ses sessions ouvertes sont fermées immédiatement.`,'Supprimer',()=>call('DELETE','users/'+encodeURIComponent(b.dataset.udel),undefined,'Compte supprimé.')));
    $$('[data-upw]').forEach(b=>b.onclick=()=>{const n=b.dataset.upw;dialog(`<h2>Nouveau mot de passe pour ${esc(n)}</h2><p class="note">Les sessions ouvertes avec l'ancien mot de passe sont fermées. Transmettez le nouveau à la personne.</p><label class="f">Mot de passe (8 caractères minimum)<span style="display:flex;gap:6px"><input class="in" id="npw" minlength="8" autocomplete="off" spellcheck="false" value="${genPw()}"><button type="button" class="btn g s" id="npG">Générer</button></span></label><div class="acts"><button class="btn g" data-close>Annuler</button><button class="btn" id="npS">Enregistrer</button></div>`,(d,close)=>{d.querySelector('#npG').onclick=()=>{d.querySelector('#npw').value=genPw()};d.querySelector('#npS').onclick=()=>{const v=d.querySelector('#npw').value;if(v.length<8){toast('8 caractères minimum.');return}close();call('PUT','users/'+encodeURIComponent(n),{password:v},'Mot de passe de '+n+' modifié.')}})})};
  const call=async(m,path,body,ok)=>{try{const r=await Store.api(m,path,body);const j=await r.json();if(j.users){j0=j.users;draw(j.users)}toast(ok);return true}catch(e){if(e.code!=='auth')toast(e.message);if(j0)draw(j0);return false}};let j0=null;
  if(adm){Store.api('GET','users').then(r=>r.json()).then(j=>{j0=j.users;draw(j.users)}).catch(e=>{if(e.code!=='auth')$('#uL').innerHTML='<p class="note">Liste indisponible.</p>'});
    $('#uGen').onclick=()=>{$('#uPw').value=genPw()};
    Store.api('GET','embed').then(r=>r.json()).then(j=>{$('#eO').value=(j.origins||[]).join('\n')}).catch(()=>{});
    $('#eF').onsubmit=async e=>{e.preventDefault();const origins=$('#eO').value.split(/[\s,;]+/).map(s=>s.trim()).filter(Boolean);
      try{const r=await Store.api('PUT','embed',{origins});const j=await r.json();$('#eO').value=j.origins.join('\n');toast(j.origins.length?'Hubs autorisés : '+j.origins.join(', '):'Plus aucun hub autorisé.')}catch(err){if(err.code!=='auth')toast(err.message)}};
    $('#eCp').onclick=()=>copyText(`<iframe src="${location.origin}/embed" title="Lewys · Pilotage financier" style="width:100%;height:100%;min-height:720px;border:0" allow="clipboard-write; storage-access"></iframe>`,"Code d'intégration copié");
    $('#uF').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const login=String(f.get('login')).trim().toLowerCase(),pw=String(f.get('password'));
      if(await call('POST','users',{login,password:pw,role:f.get('role')},`Compte « ${login} » créé.`)){e.target.reset();dialog(`<h2>Compte créé</h2><p>Transmettez ces informations à la personne :</p><p>Adresse : <b>${esc(location.origin)}</b><br>Identifiant : <b>${esc(login)}</b><br>Mot de passe : <b>${esc(pw)}</b></p><div class="acts"><button class="btn g" id="cpAcc">Copier</button><button class="btn" data-close>Fermer</button></div>`,d=>{d.querySelector('#cpAcc').onclick=()=>copyText(`Accès au pilotage financier Lewys\nAdresse : ${location.origin}\nIdentifiant : ${login}\nMot de passe : ${pw}\n(Vous pourrez changer votre mot de passe dans la section Utilisateurs.)`,'Accès copiés')})}}}
  $('#pF').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);if(f.get('password')!==f.get('confirm')){toast('Les deux mots de passe ne correspondent pas.');return}
    try{await Store.api('PUT','users/me/password',{current:f.get('current'),password:f.get('password')});e.target.reset();toast('Mot de passe modifié.')}catch(err){if(err.code!=='auth')toast(err.message)}};
  Store.api('GET','log').then(r=>r.json()).then(j=>{const L=j.log||[];$('#logT').innerHTML=L.length?`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Identifiant</th><th>Résultat</th><th>Adresse</th></tr></thead><tbody>${L.map(x=>`<tr><td>${esc(fmt(x.at))}</td><td>${esc(x.u)}</td><td>${x.ok?'<span class="bd bd-ok"><i>✓</i>Réussie</span>':'<span class="bd bd-lost"><i>×</i>Échec</span>'}</td><td class="mute">${esc(x.ip||'')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="note">Aucune connexion enregistrée.</p>'}).catch(()=>{const t=$('#logT');if(t)t.innerHTML='<p class="note">Historique indisponible.</p>'});
 }};

/* ---------- démarrage ---------- */
function start(hot){
  const h=hot&&hot.ui;if(h)Object.assign(ui,h);
  const hv=location.hash.slice(1);if(V[hv])ui.view=hv;
  addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(V[v]&&v!==ui.view){ui.view=v;render();scrollTo(0,0)}});
  $('#per').onchange=e=>{const v=e.target.value;if(v.startsWith('fy:'))setPer({mode:'fy',fy:v.slice(3)});else if(v==='custom'){const p=P();setPer({mode:'custom',from:p.from,to:p.toEff})}else setPer({mode:v})};
  ['pf','pt'].forEach(id=>$('#'+id).onchange=()=>setPer({mode:'custom',from:$('#pf').value,to:$('#pt').value}));
  $('#imp').onclick=()=>$('#file').click();
  $('#file').onchange=e=>{const f=e.target.files[0];e.target.value='';importFile(f)};
  $('#bkfile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)restore(f)};
  let dc=0;const ov=$('#dragov');
  addEventListener('dragenter',e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files')){dc++;ov.style.display='grid'}});
  addEventListener('dragleave',()=>{if(--dc<=0){dc=0;ov.style.display='none'}});
  addEventListener('dragover',e=>e.preventDefault());
  addEventListener('drop',e=>{e.preventDefault();dc=0;ov.style.display='none';const f=e.dataTransfer&&e.dataTransfer.files[0];if(f)importFile(f)});
  document.addEventListener('click',e=>{if(e.target.closest('[data-reload]')){location.reload();return}const r=e.target.closest('[data-relance]');if(r){const c=D&&D.clients.get(r.dataset.relance);if(c)copyText(relanceText(c),'E-mail de relance copié');return}
    const hc=e.target.closest('[data-cell]');if(hc){const[k,m]=hc.dataset.cell.split('|');monthDialog(k,m);return}
    const c=e.target.closest('[data-client]');if(c&&!e.target.closest('button,a,input,select')){clientDialog(c.dataset.client)}});
  document.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const hc=e.target.closest&&e.target.closest('[data-cell]');if(hc){e.preventDefault();hc.click()}}});
  if(window.claude&&claude.hot&&claude.hot.snapshot)claude.hot.snapshot(()=>({ui:{view:ui.view,per:ui.per,plOpen:ui.plOpen,seg:ui.seg,cl:ui.cl,op:ui.op,pr:ui.pr,bilanT:ui.bilanT}}));
  $('#lgF').onsubmit=async e=>{e.preventDefault();const b=$('#lgB');$('#lgE').textContent='';
    if(Store.setupMode&&$('#lgP').value!==$('#lgC').value){$('#lgE').textContent='Les deux mots de passe ne correspondent pas.';return}
    if(Store.setupMode&&$('#lgP').value.length<8){$('#lgE').textContent='Le mot de passe doit contenir au moins 8 caractères.';return}
    b.disabled=true;
    // dans un hub, certains navigateurs (Safari) demandent l'accès aux cookies au moment du clic
    if(EMBED&&document.hasStorageAccess){try{if(!await document.hasStorageAccess())await document.requestStorageAccess()}catch(e){}}
    try{const u=await Store.login($('#lgU').value.trim(),$('#lgP').value);hideLogin();$('#lgC').value='';Store.onData(true);toast('Bienvenue '+u.name+'.')}catch(err){
      if(err.code==='auth')$('#lgE').innerHTML=EMBED?'Le navigateur bloque la connexion à l\'intérieur du hub (cookies tiers bloqués). <a href="/" target="_blank" rel="noopener">Ouvrir l\'application dans un nouvel onglet</a>, ou autorisez les cookies de ce site dans le navigateur.':'La session n\'a pas pu être enregistrée : vérifiez que le navigateur accepte les cookies de ce site.';
      else $('#lgE').textContent=err.message;b.disabled=false;$('#lgP').select()}};
  if(EMBED)$('#popout').hidden=false;
  $('#logout').onclick=async()=>{await Store.logout();Object.assign(st,{ready:false,tx:[],rules:{},imports:[],fc:null,inv:[],settings:{},ign:[],alloc:{}});D=null;cache={};render();showLogin('Vous êtes déconnecté.')};
  addEventListener('focus',()=>Store.refresh());document.addEventListener('visibilitychange',()=>{if(!document.hidden)Store.refresh()});
  addEventListener('beforeunload',e=>{if(Store.dirty.size){e.preventDefault();e.returnValue=''}});
  render();
  Store.init(first=>{fromDocs();const was=st.ready;st.ready=true;recompute();if(!was&&!(h&&h.seg))ui.seg=st.settings.segMode==='custom'?'custom':'auto';if(D&&ui.per.mode==='fy'&&ui.per.fy&&!D.fys.some(f=>f.id===ui.per.fy))ui.per.fy=null;render()});
}
window.claude&&window.claude.hot&&window.claude.hot.ready?window.claude.hot.ready(start):start((window.claude&&window.claude.hot&&window.claude.hot.data)||{});

}
