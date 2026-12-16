/* Pilotage comptable Lewys : moteur comptable (lecture des exports, classement, ventilation, états, prévisionnel). */
const Engine=(()=>{
'use strict';
/* ---------- dates & nombres ---------- */
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12)};
const addDays=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const diffDays=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const mk=s=>s.slice(0,7);
const addMonths=(m,n)=>{let y=+m.slice(0,4),mo=+m.slice(5,7)-1+n;y+=Math.floor(mo/12);mo=((mo%12)+12)%12;return y+'-'+pad(mo+1)};
const monthsRange=(a,b)=>{const o=[];for(let m=a;m<=b&&o.length<600;m=addMonths(m,1))o.push(m);return o};
const eom=m=>{const y=+m.slice(0,4),mo=+m.slice(5,7);return ymd(new Date(y,mo,0,12))};
const addYears=(s,n)=>{const d=pd(s);d.setFullYear(d.getFullYear()+n);return ymd(d)};
const r2=x=>Math.round((x+(x>=0?1e-9:-1e-9))*100)/100;
const sum=(a,f=x=>x)=>a.reduce((s,x)=>s+f(x),0);
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/\s+/g,' ').trim();
const MOIS=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const MOISL=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const mLabel=m=>MOIS[+m.slice(5,7)-1]+' '+m.slice(2,4);
const mLong=m=>MOISL[+m.slice(5,7)-1]+' '+m.slice(0,4);
const nf0=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0});
const nf2=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
const eur=(v,d=0)=>(d?nf2:nf0).format(Math.abs(v)<(d?.005:.5)?0:v)+' €';
const pct=(v,d=0)=>isFinite(v)?(v*100).toFixed(d).replace('.',',')+' %':'–';
const dFr=s=>s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):'';

/* ---------- rubriques (plan comptable simplifié PCG) ---------- */
// code, libellé, groupe, compte PCG, TVA défaut, nature, ligne du compte de résultat
const RUB=[
['ca',"Chiffre d'affaires (clients)",'Produits','706000',20,'pl','ca'],
['ca2',"Autres ventes & refacturations",'Produits','708000',20,'pl','ca'],
['subv',"Subventions d'exploitation",'Produits','740000',0,'pl','subv'],
['autprod',"Autres produits",'Produits','758000',0,'pl','autprod'],
['prfin',"Produits financiers",'Produits','768000',0,'pl','prfin'],
['st',"Sous-traitance & freelances",'Charges externes','604000',20,'pl','st'],
['saas',"Logiciels & abonnements",'Charges externes','613500',20,'pl','ext'],
['loyer',"Loyers & bureaux",'Charges externes','613200',20,'pl','ext'],
['loc',"Locations diverses",'Charges externes','613510',20,'pl','ext'],
['honor',"Honoraires (comptable, juridique, paie)",'Charges externes','622600',20,'pl','ext'],
['pub',"Publicité & communication",'Charges externes','623000',20,'pl','ext'],
['salon',"Salons & événements",'Charges externes','623300',20,'pl','ext'],
['cadeau',"Cadeaux clients",'Charges externes','623400',20,'pl','ext'],
['depl',"Transports & déplacements",'Charges externes','625100',10,'pl','ext'],
['hotel',"Hébergement (missions)",'Charges externes','625600',10,'pl','ext'],
['resto',"Restauration & réceptions",'Charges externes','625700',10,'pl','ext'],
['ndf',"Notes de frais remboursées",'Charges externes','625110',0,'pl','ext'],
['carbu',"Carburant",'Charges externes','606100',20,'pl','ext'],
['fourn',"Fournitures & petit matériel",'Charges externes','606400',20,'pl','ext'],
['telecom',"Télécom & internet",'Charges externes','626000',20,'pl','ext'],
['poste',"Frais postaux",'Charges externes','626100',0,'pl','ext'],
['assur',"Assurances",'Charges externes','616000',0,'pl','ext'],
['form',"Formation & documentation",'Charges externes','618500',0,'pl','ext'],
['banque',"Frais bancaires & commissions",'Charges externes','627000',0,'pl','ext'],
['divers',"Autres charges externes",'Charges externes','628000',20,'pl','ext'],
['impot',"Impôts & taxes (CFE…)",'Personnel & impôts','635000',0,'pl','impot'],
['sal',"Salaires & rémunérations",'Personnel & impôts','641000',0,'pl','sal'],
['soc',"Charges sociales (URSSAF…)",'Personnel & impôts','645000',0,'pl','soc'],
['finch',"Intérêts & charges financières",'Personnel & impôts','661000',0,'pl','finch'],
['amende',"Amendes & pénalités",'Personnel & impôts','671200',0,'pl','excch'],
['immo',"Immobilisation (matériel > 500 € HT)",'Bilan & trésorerie','218300',20,'immo',null],
['tva',"TVA versée / remboursée",'Bilan & trésorerie','445510',0,'tva',null],
['is',"Impôt sur les sociétés (acomptes)",'Bilan & trésorerie','444000',0,'is',null],
['capital',"Capital & apports",'Bilan & trésorerie','101300',0,'bil',null],
['cca',"Compte courant d'associé",'Bilan & trésorerie','455000',0,'bil',null],
['emprunt',"Emprunt (déblocage / remboursement)",'Bilan & trésorerie','164000',0,'bil',null],
['div',"Dividendes versés",'Bilan & trésorerie','110000',0,'bil',null],
['vir',"Virement interne",'Bilan & trésorerie','580000',0,'bil',null],
['att',"À classer (compte d'attente)",'Bilan & trésorerie','471000',0,'bil',null],
].map(([code,label,group,pcg,tva,kind,line])=>({code,label,group,pcg,tva,kind,line}));
const R=Object.fromEntries(RUB.map(r=>[r.code,r]));
const TVA_RATES=[0,2.1,5.5,10,20];

/* libellés génériques (catégories Tiime & fournisseurs courants) */
const DEF={'RESTAURANT':'resto','RESTAURANT - 5.5%':['resto',5.5],'RECEPTIONS':'resto','REPAS':'resto','HOTEL':'hotel','HEBERGEMENT':'hotel',
'FRAIS DE DEPLACEMENTS':'depl','DEPLACEMENTS':'depl','SNCF':'depl','TAXI':'depl','UBER':'depl','PEAGE':['depl',20],'PARKING':['depl',20],'TRANSPORT':'depl','AVION':'depl',
'CARBURANT':'carbu','SALAIRES':'sal','SALAIRE':'sal','REMUNERATION DIRIGEANT':'sal','CHARGES SOCIALES':'soc','URSSAF':'soc','RETRAITE':'soc','MUTUELLE':'soc','PREVOYANCE':'soc',
'HONORAIRES':'honor',"FRAIS D'ACTES ET DE CONTENTIEUX":'honor','EXPERT COMPTABLE':'honor','AVOCAT':'honor','APY PAIE':'honor',
'TVA A PAYER':'tva','TVA':'tva','REMBOURSEMENT TVA':'tva','AMENDES':'amende','PENALITES':'amende','FRAIS BANCAIRES':'banque','TIIME BUSINESS':'banque','COMMISSIONS':'banque','AGIOS':'finch','INTERETS':'finch',
'PETITS MATERIELS ET FOURNITURES':'fourn','PETIT MATERIEL':'fourn','FOURNITURES':'fourn','FOURNITURES DE BUREAU':'fourn','AMAZON':'fourn',
'MATERIEL INFORMATIQUE':'immo','IMMOBILISATION':'immo','LOCATIONS DIVERSES':'loc','LOCATION':'loc','LOYER':'loyer','LOYERS':'loyer',
'FRAIS DE TELECOM':'telecom','TELEPHONE':'telecom','INTERNET':'telecom','FRAIS POSTAUX':'poste','ASSURANCE':'assur','ASSURANCES':'assur',
'PUBLICITE':'pub','MARKETING':'pub','COMMUNICATION':'pub','VISTAPRINT':'pub','FOIRES ET EXPOSITIONS':'salon','SALONS':'salon','CADEAUX':'cadeau',
'PRESSE':['form',2.1],'DOCUMENTATION':['form',5.5],'FORMATION':'form','LOGICIEL':'saas','LOGICIELS':'saas','ABONNEMENTS':'saas','TIIME APPS':'saas',
'GOOGLE WORKSPACE':['saas',0],'GOOGLE GSUITE':['saas',0],'GOOGLE':['saas',0],'ANTHROPIC':['saas',0],'OPENAI':['saas',0],'NOTION':['saas',0],'NETLIFY':['saas',0],'LOVABLE':['saas',0],'PROTON':['saas',0],'AIRDNA':['saas',0],'SLACK':['saas',0],'CANVA':['saas',0],'MICROSOFT':['saas',0],'ADOBE':['saas',0],'HUBSPOT':['saas',0],'ZAPIER':['saas',0],'LINKEDIN':['pub',0],
'OVH':'saas','ACHAT DE SERVICES':'divers','SUBVENTION':'subv','SUBVENTIONS':'subv','AIDE':'subv','CAPITAL':'capital','APPORT':'capital','COMPTE COURANT':'cca',
'IMPOTS':'impot','IMPOTS ET TAXES':'impot','CFE':'impot','DGFIP':'impot','IS':'is','IMPOT SUR LES SOCIETES':'is','EMPRUNT':'emprunt','PRET':'emprunt','DIVIDENDES':'div','VIREMENT INTERNE':'vir','NOTE DE FRAIS':'ndf','NOTES DE FRAIS':'ndf'};

/* codes MCC (paiements carte) -> rubrique */
const MCC=[['resto',[5812,5813,5814,5462,5441,5499,5411,5422,5451,5811]],['hotel',[7011,4722,7032,7033]],['depl',[4111,4112,4121,4131,4511,4784,7523,7512,4011,4411,4582,4789,7513,7519]],
['carbu',[5541,5542,5983]],['saas',[5734,4816,5817,5818,7372,5815,5816]],['telecom',[4814,4899,4812]],['fourn',[5111,5943,5732,5045,5065,5999,5310,5311,5331,5200,5251,5712,5719,5722,5964,5965,5969]],
['pub',[7311,7333,2741,7338,7221]],['form',[8299,8220,8241,8244,8249,5942,5994,8211]],['cadeau',[5947,5992,7996,5945,5944,5921]],['poste',[9402]],['assur',[6300]],['honor',[8111,8931,7392]],['banque',[6012,6051]],['divers',[7399,7299]]];
const MCCMAP={};MCC.forEach(([r,a])=>a.forEach(c=>MCCMAP[c]=r));
const mccOf=lib=>{const m=String(lib||'').match(/MCC\s*(\d{4})/i);return m?+m[1]:null};

/* ---------- lecture de l'export ---------- */
function toDate(v){
  if(v==null||v==='')return null;
  if(typeof v==='number'&&isFinite(v)){const d=new Date(Math.round((Math.floor(v)-25569)*864e5));return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())}
  if(v instanceof Date&&!isNaN(v))return ymd(v);
  const s=String(v).trim();let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if(m)return m[1]+'-'+pad(+m[2])+'-'+pad(+m[3]);
  m=s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if(m){let y=+m[3];if(y<100)y+=2000;return y+'-'+pad(+m[2])+'-'+pad(+m[1])}
  return null;
}
function toNum(v){
  if(typeof v==='number')return v;if(v==null||v==='')return NaN;
  let s=String(v).replace(/[\s  €]/g,'');
  if(/,\d{1,2}$/.test(s))s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'');
  return parseFloat(s);
}
function parseSheet(rows){
  let h=-1,c=null;
  for(let i=0;i<Math.min(rows.length,20);i++){
    const r=(rows[i]||[]).map(x=>norm(x)),k={};
    r.forEach((t,j)=>{
      if(!t)return;
      if(k.date==null&&/DATE/.test(t)&&!/VALEUR/.test(t))k.date=j;
      if(k.lib==null&&/INTITUL|LIBELL|DESCRIPTION|DESIGNATION|WORDING/.test(t))k.lib=j;
      if(k.amt==null&&/MONTANT|AMOUNT/.test(t))k.amt=j;
      if(k.deb==null&&/^DEBIT/.test(t))k.deb=j;
      if(k.cred==null&&/^CREDIT/.test(t))k.cred=j;
      if(k.label==null&&/^(LABEL|CATEGORIE|CATEGORY)/.test(t))k.label=j;
      if(k.tags==null&&/^TAGS?$/.test(t))k.tags=j;
      if(k.com==null&&/COMMENT|NOTE/.test(t))k.com=j;
      if(k.bank==null&&/^(BANK|BANQUE|COMPTE|ACCOUNT)$/.test(t))k.bank=j;
    });
    if(k.date!=null&&(k.amt!=null||k.deb!=null||k.cred!=null)){h=i;c=k;break}
  }
  if(h<0)return{error:"Colonnes introuvables : l'export doit contenir au moins une colonne « Date » et une colonne « Montant » (ou « Débit » / « Crédit »)."};
  const out=[];let skipped=0;
  for(let i=h+1;i<rows.length;i++){
    const r=rows[i];if(!r||!r.length)continue;
    const date=toDate(r[c.date]);
    let amt=c.amt!=null?toNum(r[c.amt]):((toNum(r[c.cred])||0)-Math.abs(toNum(r[c.deb])||0));
    if(!date||!isFinite(amt)){if(r.some(x=>x!==null&&x!==''))skipped++;continue}
    const s=j=>j==null||r[j]==null?'':String(r[j]).trim();
    out.push({bank:s(c.bank)||'Banque',date,lib:s(c.lib),amt:r2(amt),label:s(c.label),tags:s(c.tags),com:s(c.com)});
  }
  return{rows:out,skipped};
}
// opérations sans libellé ni tag identiques (date, intitulé, montant) à une opération déjà catégorisée : doublons de synchronisation
function dropTwins(rows){
  const k=t=>t.date+'|'+Number(t.amt).toFixed(2)+'|'+norm(t.lib);const lab=new Set();rows.forEach(t=>{if(t.label||t.tags)lab.add(k(t))});
  const keep=[],dropped=[];rows.forEach(t=>{if(!t.label&&!t.tags&&lab.has(k(t)))dropped.push(t);else keep.push(t)});
  return{rows:keep,dropped};
}
function dupGroups(tx){const g=new Map();for(const t of tx){const k=t.date+'|'+t.amt.toFixed(2)+'|'+norm(t.lib);(g.get(k)||g.set(k,[]).get(k)).push(t)}return[...g.values()].filter(a=>a.length>1).map(a=>({date:a[0].date,lib:a[0].lib,amt:a[0].amt,n:a.length,ids:a.map(t=>t.id)}))}
function fnv(s){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)}return(h>>>0).toString(36)}
const baseKey=t=>t.bank+'|'+t.date+'|'+norm(t.lib)+'|'+t.amt.toFixed(2);
function withIds(rows){const cnt={};return rows.map(t=>{const k=baseKey(t);cnt[k]=(cnt[k]||0)+1;return{...t,id:t.date.replace(/-/g,'')+fnv(k+'#'+cnt[k])}})}
function merge(existing,incoming){
  const map=new Map(existing.map(t=>[t.id,t]));let added=0,updated=0,same=0;
  for(const t of withIds(incoming)){
    const o=map.get(t.id);
    if(!o){map.set(t.id,t);added++}
    else if(o.label!==t.label||o.tags!==t.tags||o.com!==t.com){map.set(t.id,{...o,label:t.label,tags:t.tags,com:t.com});updated++}
    else same++;
  }
  const tx=[...map.values()].sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.id<b.id?-1:1));
  return{tx,added,updated,same};
}

/* ---------- classification ---------- */
function cleanLib(s){
  let x=String(s||'').replace(/MCC\s*\d{4}/i,'').replace(/^Pr[ée]l[èe]vement de\s+/i,'').replace(/^(PAYPAL\s*[_*]+\s*|CB\s+|CARTE\s+X?\d*\s*)/i,'');
  x=x.split(/\s+-\s+/)[0].replace(/\*.*$/,'').replace(/\b[A-Z0-9]*\d[A-Z0-9]{4,}\b/gi,'').replace(/\s+/g,' ').trim();
  return x||'Opération sans libellé';
}
const channel=t=>/GOCARDLESS/i.test(t.lib)?'Prélèvement GoCardless':/^Pr[ée]l[èe]vement|PRLV/i.test(t.lib)?'Prélèvement SEPA':/MCC\s*\d{4}/i.test(t.lib)?'Carte bancaire':'Virement';
function units(t){
  const raw=(t.tags||t.label||'').split('|').map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean);
  return raw.length?{names:raw,derived:false}:{names:[cleanLib(t.lib)],derived:true};
}
function heuristic(key,info){
  if(DEF[key]!=null)return{src:'std',def:DEF[key]};
  const k=key;
  if(/URSSAF|RETRAITE|PREVOYANCE|MUTUELLE|HUMANIS|MALAKOFF|AG2R|KLESIA/.test(k))return{src:'auto',def:'soc'};
  if(/DGFIP|IMPOT|\bCFE\b|TRESOR PUBLIC/.test(k))return{src:'auto',def:'impot'};
  if(/\bTVA\b/.test(k))return{src:'auto',def:'tva'};
  if(/AMENDE|ANTAI/.test(k))return{src:'auto',def:'amende'};
  if(/FRAIS BANC|COMMISSION|GOCARDLESS|STRIPE FEE|QONTO|SHINE/.test(k))return{src:'auto',def:'banque'};
  if(/SALAIRE|\bPAIE\b/.test(k))return{src:'auto',def:'sal'};
  if(/SUBVENTION|\bASP\b|BPI/.test(k))return{src:'auto',def:'subv'};
  if(info.pos>0&&info.neg===0)return{src:'std',def:'ca'};
  const mc={};info.mcc.forEach(c=>{const r=MCCMAP[c];if(r)mc[r]=(mc[r]||0)+1});
  const best=Object.entries(mc).sort((a,b)=>b[1]-a[1])[0];
  if(best)return{src:'auto',def:best[0]};
  const L=norm(info.libs.join(' '));
  if(/URSSAF|RETRAITE|MUTUELLE|PREVOYANCE/.test(L))return{src:'auto',def:'soc'};
  if(/DGFIP|IMPOTS|\bSIE\b/.test(L))return{src:'auto',def:'impot'};
  if(/FICHE DE PAIE|SALAIRE|\bPAIE\b/.test(L))return{src:'auto',def:'sal'};
  if(/NOTE DE FRAIS|REMBOURSEMENT|FRAIS DE DEPLACEMENT/.test(L))return{src:'auto',def:'ndf'};
  if(/PRESTATION|FREELANCE|SOUS-TRAIT|MISSION/.test(L))return{src:'auto',def:'st'};
  if(info.pos>info.neg)return{src:'auto',def:'ca'};
  return{src:'auto',def:'divers'};
}

/* ---------- moteur ---------- */
const DEFAULT_SETTINGS={dropDup:true,company:'Ma société',fyStart:1,firstFyEnd:'',opening:0,amortYears:3,reducedIS:true,feeMode:'auto',feePer:0,vatRegime:'mensuel',isPayMonth:5,cashMonths:3,segMode:'auto',stTarget:0.5};

function compute(tx,cfg){
  const S={...DEFAULT_SETTINGS,...(cfg.settings||{})},rules=cfg.rules||{};
  const resolve=k=>{let n=0;while(rules[k]&&rules[k].alias&&n++<6){const a=norm(rules[k].alias);if(!a||a===k)break;k=a}return k};
  // 1. unités & infos par libellé
  const tagInfo=new Map();
  const U=tx.map(t=>{const u=units(t);const keys=u.names.map(n=>{const raw=norm(n),k=resolve(raw);
    let ti=tagInfo.get(k);if(!ti){ti={key:k,name:rules[k]&&rules[k].alias?rules[k].alias:(k===raw?n:(rules[raw]&&rules[raw].alias)||n),names:new Set(),n:0,pos:0,neg:0,total:0,mcc:[],libs:[],derived:u.derived,first:t.date,last:t.date};tagInfo.set(k,ti)}
    ti.names.add(n);if(raw!==k)ti.merged=true;
    return k});
    const share=t.amt/keys.length;
    new Set(keys).forEach(k=>{const ti=tagInfo.get(k);ti.n++;ti.total+=share;if(t.amt>0)ti.pos++;else ti.neg++;const c=mccOf(t.lib);if(c)ti.mcc.push(c);if(ti.libs.length<12)ti.libs.push(t.lib);if(t.date<ti.first)ti.first=t.date;if(t.date>ti.last)ti.last=t.date});
    return{keys,derived:u.derived}});
  // 2. config de chaque libellé
  for(const ti of tagInfo.values()){
    const r=rules[ti.key];let rub,tva,src;
    if(r&&r.rub&&R[r.rub]){rub=r.rub;src=r.ok===false?'auto':'user'}
    else{const h=heuristic(ti.key,ti);const d=h.def;rub=Array.isArray(d)?d[0]:d;if(Array.isArray(d))tva=d[1];src=h.src}
    if(r&&r.tva!=null&&r.tva!=='')tva=+r.tva;
    if(tva==null)tva=R[rub].tva;
    ti.rub=rub;ti.tva=tva;ti.src=src;ti.pcg=(r&&r.pcg)||R[rub].pcg;ti.seg=(r&&r.seg)||'';ti.total=r2(ti.total);
    if(r&&r.name)ti.name=r.name;
  }
  const rubOf=k=>tagInfo.get(k).rub;
  // 3. frais de prélèvement par paiement client (détection auto)
  const feeCand=[];
  tx.forEach((t,i)=>{if(t.amt<=0)return;const ks=U[i].keys,main=ks.filter(k=>rubOf(k)!=='banque');
    if(main.length&&main.every(k=>rubOf(k)==='ca')&&(main.length<ks.length||/GOCARDLESS/i.test(t.lib)))feeCand.push({i,n:main.length,a:t.amt,tag:main.length<ks.length})});
  let feePer=0,feeScore=0;
  const isRound=g=>{const h=g/1.2/5;return Math.abs(h-Math.round(h))<0.0012||Math.abs(g/5-Math.round(g/5))<0.0012};
  if(S.feeMode==='manual')feePer=+S.feePer||0;
  else if(feeCand.length>=3){
    const sc=f=>sum(feeCand,c=>isRound(c.a+c.n*f)?1:0);
    const s0=sc(0);let best=0,bs=s0;
    for(let c=1;c<=500;c++){const f=c/100,s=sc(f);if(s>bs){bs=s;best=f}}
    if(best>0&&bs>=feeCand.length*0.5&&bs>=s0+2){feePer=best;feeScore=bs/feeCand.length}
  }
  const feeSet=new Set(feePer>0?feeCand.filter(c=>c.tag||(isRound(c.a+c.n*feePer)&&!isRound(c.a))).map(c=>c.i):[]);
  // 4. poids clients (moindres carrés non négatifs sur les prélèvements groupés)
  const eqs=[];const single={};
  tx.forEach((t,i)=>{const ks=U[i].keys,main=ks.filter(k=>rubOf(k)!=='banque');if(!main.length)return;
    const sign=t.amt>=0?1:-1;
    if(main.length===1){const g=Math.abs(t.amt)+(feeSet.has(i)?feePer:0);(single[main[0]+sign]=single[main[0]+sign]||[]).push(g)}
    if(t.amt>0&&main.every(k=>rubOf(k)==='ca')){const co={};main.forEach(k=>co[k]=(co[k]||0)+1);eqs.push({co,b:t.amt+(feeSet.has(i)?feePer*main.length:0)})}});
  const W={};const byC={};
  eqs.forEach(e=>Object.keys(e.co).forEach(k=>(byC[k]=byC[k]||[]).push(e)));
  const X0={};Object.keys(byC).forEach(k=>{const s=single[k+'1'];X0[k]=W[k]=s?median(s):median(byC[k].map(e=>e.b/sum(Object.values(e.co))))});
  // moindres carrés régularisés vers une part égale : les clients toujours prélevés ensemble restent à parts égales
  for(let it=0;it<300;it++){for(const k in byC){let num=0,den=0;for(const e of byC[k]){let p=0;for(const j in e.co)p+=e.co[j]*W[j];const a=e.co[k];num+=a*(e.b-p+a*W[k]);den+=a*a}W[k]=Math.max(1,(num+X0[k])/(den+1))}}
  // 5. lignes ventilées
  const lines=[];
  const rateFromCom=c=>{const m=String(c||'').match(/TVA\s*:?\s*(\d+(?:[.,]\d+)?)\s*%/i);if(!m)return null;const v=parseFloat(m[1].replace(',','.'));return TVA_RATES.includes(v)?v:null};
  tx.forEach((t,i)=>{
    const ks=U[i].keys;let main=ks.filter(k=>rubOf(k)!=='banque');const feeKs=ks.filter(k=>rubOf(k)==='banque');
    const push=(k,ttc,extra={})=>{ttc=r2(ttc);if(!ttc&&!extra.keep)return;const ti=tagInfo.get(k);const rub=extra.rub||ti.rub;let rate=extra.rate!=null?extra.rate:ti.tva;
      if(extra.rate==null&&main.length===1&&k===main[0]){const rc=rateFromCom(t.com);if(rc!=null)rate=rc}
      const kind=R[rub].kind;if(kind!=='pl'&&kind!=='immo')rate=0;
      const ht=r2(ttc/(1+rate/100));lines.push({i,d:t.date,k,rub,ttc,ht,vat:r2(ttc-ht),rate,est:!!extra.est,unit:!!extra.unit,ch:channel(t)})};
    if(!main.length){feeKs.forEach((k,j)=>push(k,j===feeKs.length-1?t.amt-r2(t.amt/feeKs.length)*(feeKs.length-1):t.amt/feeKs.length));return}
    let gross=t.amt;
    const isClient=t.amt>0&&main.every(k=>rubOf(k)==='ca');
    if(isClient&&feeSet.has(i)&&feePer>0){gross=r2(t.amt+feePer*main.length);const fk=feeKs[0]||'__FEE__';
      if(!tagInfo.has(fk))tagInfo.set(fk,{key:fk,name:'Frais de prélèvement (estimés)',names:new Set(['Frais de prélèvement (estimés)']),n:0,pos:0,neg:0,total:0,mcc:[],libs:[],rub:'banque',tva:0,src:'auto',pcg:'627000',seg:'',first:t.date,last:t.date});
      push(fk,t.amt-gross,{est:true,rate:0,rub:'banque'})}
    if(main.length===1){push(main[0],gross,{unit:isClient});return}
    let w;
    if(isClient)w=main.map(k=>W[k]||1);
    else{const sign=t.amt>=0?1:-1;w=main.map(k=>{const s=single[k+sign];return s?median(s):null});const kn=w.filter(x=>x!=null);const fb=kn.length?sum(kn)/kn.length:1;w=w.map(x=>x==null?fb:x)}
    const sw=sum(w);let acc=0;
    main.forEach((k,j)=>{const v=j===main.length-1?r2(gross-acc):r2(gross*w[j]/sw);acc=r2(acc+v);push(k,v,{unit:isClient})});
  });
  lines.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
  for(const ti of tagInfo.values())ti.total=0;for(const l of lines)tagInfo.get(l.k).total+=l.ttc;for(const ti of tagInfo.values())ti.total=r2(ti.total);
  const first=tx.length?tx[0].date:ymd(new Date()),last=tx.length?tx[tx.length-1].date:ymd(new Date());
  const D={tx,U,lines,tags:tagInfo,S,rules,feePer,feeScore,feeCount:feeCand.length,first,last,W};
  D.fys=fiscalYears(D);
  D.clients=analyzeClients(D);
  D.fyRes=fyResults(D);
  return D;
}

/* ---------- exercices ---------- */
function fiscalYears(D){
  const S=D.S,out=[];const first=D.first,last=D.last>ymd(new Date())?D.last:ymd(new Date());
  const fyStartOf=d=>{const y=+d.slice(0,4),m=+d.slice(5,7),fs=+S.fyStart||1;return(m>=fs?y:y-1)+'-'+pad(fs)+'-01'};
  let s;
  if(S.firstFyEnd&&/^\d{4}-\d{2}-\d{2}$/.test(S.firstFyEnd)&&S.firstFyEnd>=first){out.push({start:first.slice(0,8)+'01',end:S.firstFyEnd});s=addDays(S.firstFyEnd,1)}
  else s=fyStartOf(first);
  while(s<=last&&out.length<40){const e=addDays(addYears(s,1),-1);out.push({start:s,end:e});s=addDays(e,1)}
  out.forEach(f=>{const cal=f.start.slice(5)==='01-01'&&f.end.slice(5)==='12-31'&&f.start.slice(0,4)===f.end.slice(0,4);
    f.label=cal?'Exercice '+f.end.slice(0,4):'Exercice '+mLabel(mk(f.start))+' → '+mLabel(mk(f.end));f.id=f.start+'_'+f.end});
  return out;
}
const fyOf=(D,d)=>D.fys.find(f=>d>=f.start&&d<=f.end)||D.fys[D.fys.length-1];

/* ---------- résultat ---------- */
function dotation(D,from,to){
  const N=Math.max(1,+D.S.amortYears||3);let tot=0;
  for(const l of D.lines){if(l.rub!=='immo'||l.d>to)continue;const base=-l.ht;const s=l.d,e=addYears(s,N);const total=diffDays(s,e);
    const a=from>s?from:s,b=to<addDays(e,-1)?to:addDays(e,-1);if(b<a)continue;tot+=base*(diffDays(a,b)+1)/total}
  return r2(tot);
}
function isTax(base,reduced){if(base<=0)return 0;return r2(reduced?0.15*Math.min(base,42500)+0.25*Math.max(0,base-42500):0.25*base)}
function plRaw(D,from,to){
  const L={},byRub={};let n=0;
  for(const l of D.lines){if(l.d<from||l.d>to)continue;const r=R[l.rub];if(r.kind!=='pl')continue;L[r.line]=(L[r.line]||0)+l.ht;byRub[l.rub]=(byRub[l.rub]||0)+l.ht;n++}
  const v=k=>r2(L[k]||0);
  const p={from,to,ca:v('ca'),subv:v('subv'),autprod:v('autprod'),prfin:v('prfin'),st:-v('st'),ext:-v('ext'),impot:-v('impot'),sal:-v('sal'),soc:-v('soc'),finch:-v('finch'),excch:-v('excch'),byRub,n};
  p.dot=dotation(D,from,to);
  p.marge=r2(p.ca-p.st);p.va=r2(p.ca-p.st-p.ext);p.ebe=r2(p.va+p.subv-p.impot-p.sal-p.soc);p.re=r2(p.ebe+p.autprod-p.dot);
  p.rf=r2(p.prfin-p.finch);p.rcai=r2(p.re+p.rf);p.rex=r2(-p.excch);p.base=r2(p.rcai);
  p.prod=r2(p.ca+p.subv+p.autprod+p.prfin);p.charges=r2(p.st+p.ext+p.impot+p.sal+p.soc+p.dot+p.finch+p.excch);
  return p;
}
function fyResults(D){
  let carry=0;const out=[];
  for(const f of D.fys){if(f.start>D.last)break;const to=f.end<D.last?f.end:D.last;const p=plRaw(D,f.start,to);
    const base=r2(p.base-carry);const is=isTax(base,D.S.reducedIS);const used=Math.min(carry,Math.max(0,p.base));
    const carryIn=carry;carry=r2(carry-used+(p.base<0?-p.base:0));
    out.push({fy:f,to,carryIn,is,rn:r2(p.rcai+p.rex-is),closed:f.end<=D.last})}
  return out;
}
function pl(D,from,to){
  const p=plRaw(D,from,to);const f=fyOf(D,from);const fr=D.fyRes.find(x=>x.fy===f);
  const carry=fr&&from===f.start?fr.carryIn:0;
  p.carry=Math.min(carry,Math.max(0,p.base));p.is=isTax(r2(p.base-carry),D.S.reducedIS);p.rn=r2(p.rcai+p.rex-p.is);p.caf=r2(p.rn+p.dot);
  p.margePct=p.ca?p.marge/p.ca:0;p.ebePct=p.ca?p.ebe/p.ca:0;p.rnPct=p.ca?p.rn/p.ca:0;
  return p;
}

/* ---------- bilan ---------- */
function bilan(D,T){
  const f=fyOf(D,T);const S=D.S;
  let bank=+S.opening||0,brut=0,vat=0,tvaPaid=0,isPaid=0;const bil={capital:0,cca:0,emprunt:0,div:0,vir:0,att:0};
  for(const t of D.tx){if(t.date>T)break;bank+=t.amt}
  for(const l of D.lines){if(l.d>T)continue;const k=R[l.rub].kind;
    if(k==='pl'||k==='immo')vat+=l.vat;if(k==='immo')brut+=-l.ht;if(k==='tva')tvaPaid+=l.ttc;if(k==='is')isPaid+=l.ttc;if(k==='bil')bil[l.rub]+=l.ttc}
  const amort=dotation(D,'0000-01-01',T);
  let ran=+S.opening||0,isProv=0;
  for(const r of D.fyRes){if(r.fy.end<f.start){ran+=r.rn;isProv+=r.is}}
  const cur=pl(D,f.start,T);isProv+=cur.is;ran+=bil.div;
  const tva=r2(vat+tvaPaid),isD=r2(isProv+isPaid);
  const A={immoBrut:r2(brut),amort:r2(amort),immoNet:r2(brut-amort),tvaCreance:tva<0?-tva:0,isCreance:isD<0?-isD:0,attD:bil.att<0?-bil.att:0,virD:bil.vir<0?-bil.vir:0,ccaD:bil.cca<0?-bil.cca:0,bank:r2(bank)};
  const P={capital:r2(bil.capital),ran:r2(ran),res:cur.rn,emprunt:r2(bil.emprunt),cca:bil.cca>0?r2(bil.cca):0,tva:tva>0?tva:0,is:isD>0?isD:0,attC:bil.att>0?r2(bil.att):0,virC:bil.vir>0?r2(bil.vir):0};
  A.total=r2(A.immoNet+A.tvaCreance+A.isCreance+A.attD+A.virD+A.ccaD+A.bank);
  P.cp=r2(P.capital+P.ran+P.res);P.dettes=r2(P.emprunt+P.cca+P.tva+P.is+P.attC+P.virC);P.total=r2(P.cp+P.dettes);
  return{T,fy:f,A,P,ok:Math.abs(A.total-P.total)<0.05,cur,tvaNet:tva};
}

/* ---------- trésorerie ---------- */
function cashSeries(D){
  const days=[];let bal=+D.S.opening||0;let i=0;const tx=D.tx;
  if(!tx.length)return days;
  for(let d=D.first;d<=D.last;d=addDays(d,1)){let inn=0,out=0;while(i<tx.length&&tx[i].date===d){if(tx[i].amt>0)inn+=tx[i].amt;else out-=tx[i].amt;bal+=tx[i].amt;i++}days.push({d,bal:r2(bal),inn,out})}
  return days;
}
function monthly(D,from,to){
  const ms=monthsRange(mk(from),mk(to));const o=Object.fromEntries(ms.map(m=>[m,{m,inn:0,out:0,ca:0,charges:0,vatC:0,vatD:0,tvaPaid:0,st:0,ext:0,pers:0,subv:0}]));
  for(const t of D.tx){if(t.date<from||t.date>to)continue;const x=o[mk(t.date)];if(t.amt>0)x.inn+=t.amt;else x.out-=t.amt}
  for(const l of D.lines){if(l.d<from||l.d>to)continue;const x=o[mk(l.d)];const r=R[l.rub];
    if(r.kind==='pl'){if(r.line==='ca')x.ca+=l.ht;else if(['subv','autprod','prfin'].includes(r.line))x.subv+=l.ht;else{x.charges-=l.ht;if(r.line==='st')x.st-=l.ht;else if(r.line==='ext')x.ext-=l.ht;else if(r.line==='sal'||r.line==='soc')x.pers-=l.ht}}
    if(r.kind==='pl'||r.kind==='immo'){if(l.vat>0)x.vatC+=l.vat;else x.vatD-=l.vat}
    if(r.kind==='tva')x.tvaPaid-=l.ttc}
  return ms.map(m=>{const x=o[m];for(const k in x)if(k!=='m')x[k]=r2(x[k]);x.res=r2(x.ca+x.subv-x.charges-dotation(D,m+'-01',eom(m)));return x});
}

/* ---------- clients ---------- */
function analyzeClients(D){
  const asOf=D.last;const C=new Map();
  for(const l of D.lines){if(l.rub!=='ca')continue;let c=C.get(l.k);if(!c){const ti=D.tags.get(l.k);c={key:l.k,name:ti.name,seg:ti.seg,units:[],ch:{}};C.set(l.k,c)}
    const base=D.tx[l.i].id;c._n=c._n||{};c._n[base]=(c._n[base]||0)+1;
    c.units.push({d:l.d,ttc:l.ttc,ht:l.ht,i:l.i,uid:base+'#'+c._n[base]});c.ch[l.ch]=(c.ch[l.ch]||0)+l.ht}
  for(const c of C.values()){
    const u=c.units.filter(x=>x.ttc>0);c.count=u.length;c.ltv=r2(sum(c.units,x=>x.ht));
    c.first=u.length?u[0].d:c.units[0].d;c.last=u.length?u[u.length-1].d:c.units[c.units.length-1].d;
    const dates=[...new Set(u.map(x=>x.d))];const gaps=[];for(let j=1;j<dates.length;j++)gaps.push(diffDays(dates[j-1],dates[j]));
    const perDate=u.length/Math.max(1,dates.length);
    c.cadence=gaps.length?Math.max(7,Math.round(median(gaps)/perDate)):null;
    const recent=u.slice(-3).map(x=>x.ht);
    c.recurring=c.count>=2&&c.cadence!=null&&c.cadence<=100&&diffDays(c.first,c.last)>=20;
    c.mrr=c.recurring?r2(median(recent)*30.44/Math.min(100,Math.max(25,c.cadence))):0;
    c.channel=Object.entries(c.ch).sort((a,b)=>b[1]-a[1])[0]?.[0]||'';
    c.age=diffDays(c.first,asOf);
    if(c.recurring){c.nextDue=addDays(c.last,c.cadence);c.daysLate=diffDays(c.nextDue,asOf);
      const grace=Math.max(7,Math.round(c.cadence*0.25));
      if(c.daysLate<=grace)c.status='ok';else if(c.daysLate<=Math.max(c.cadence+grace,45))c.status='late';else c.status='lost';
      c.missed=c.status==='late'?Math.max(1,Math.ceil(c.daysLate/c.cadence)):0;c.due=c.status==='late'?r2(median(u.slice(-3).map(x=>x.ttc))*c.missed):0;
      c.lostOn=c.status==='lost'?c.nextDue:null}
    else{c.status=c.age<=45?'new':'oneoff';c.daysLate=0;c.due=0}
    c.tier=!c.recurring?'Ponctuel':c.mrr>=1000?'Grand compte':c.mrr>=500?'Standard':'Essentiel';
  }
  return C;
}
/* rattachement des paiements aux mois de service : un paiement en trop dans un mois régularise
   le plus ancien mois manquant (ou, à défaut, paie d'avance le mois suivant) ; ajustements manuels prioritaires */
function allocClient(D,c,adj){
  adj=adj||{};const moves=adj.moves||{},marks=adj.marks||{};
  const end=mk(D.last),first=mk(c.first),stop=c.lostOn&&mk(c.lostOn)<end?mk(c.lostOn):end;
  const monthly=c.recurring&&c.cadence<=40;const M={};const get=m=>M[m]||(M[m]={units:[],mark:null});
  for(const m in marks)if(marks[m]&&marks[m].type)get(m).mark=marks[m];
  const pay=c.units.filter(u=>u.ttc>0).slice().sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);const auto=[];
  for(const u of pay){if(moves[u.uid])get(moves[u.uid]).units.push({...u,how:'man'});else auto.push(u)}
  const cov=m=>!!(M[m]&&(M[m].units.length||M[m].mark));
  const byM={};auto.forEach(u=>{const m=mk(u.d);(byM[m]=byM[m]||[]).push(u)});const extras=[];
  for(const m of Object.keys(byM).sort()){const us=byM[m];if(!monthly){us.forEach(u=>get(m).units.push({...u,how:''}));continue}
    const k=cov(m)?0:1;us.forEach((u,i)=>i<k?get(m).units.push({...u,how:''}):extras.push(u))}
  const mdiff=(a,b)=>(+a.slice(0,4)-+b.slice(0,4))*12+(+a.slice(5,7)-+b.slice(5,7));
  if(monthly)for(let m=addMonths(first,1);m<=stop;m=addMonths(m,1)){if(cov(m)||(m===end&&c.status!=='late'))continue;
    let best=-1,bd=99;extras.forEach((u,i)=>{const d=mdiff(mk(u.d),m),ad=Math.abs(d);if(ad<=6&&(ad<bd||(ad===bd&&d>0))){best=i;bd=ad}});
    if(best>=0){const u=extras.splice(best,1)[0];get(m).units.push({...u,how:mk(u.d)>m?'reg':'adv'})}}
  extras.forEach(u=>get(mk(u.d)).units.push({...u,how:''}));
  const cell=m=>{const x=M[m];const units=x?x.units:[];const ht=r2(sum(units,u=>u.ht));let kind='';
    if(x&&x.mark)kind=x.mark.type==='free'?'free':'man';
    else if(units.length)kind=units.some(u=>u.how==='man')?'mv':units.some(u=>u.how==='reg')?'reg':units.some(u=>u.how==='adv')?'adv':'ok';
    else if(monthly&&m>first&&m<=stop&&(m<end||c.status==='late'))kind='miss';
    return{m,ht,kind,units,mark:x?x.mark:null}};
  return{M,cell,monthly,first,stop,end};
}
const STATUS={ok:'À jour',late:'En retard',lost:'Inactif',new:'Nouveau',oneoff:'Ponctuel'};
function clientPeriod(D,from,to){
  const rows=[];let tot=0;
  for(const c of D.clients.values()){const u=c.units.filter(x=>x.d>=from&&x.d<=to);const ht=r2(sum(u,x=>x.ht));if(!u.length&&c.status!=='late')continue;rows.push({c,ht,n:u.filter(x=>x.ttc>0).length});tot+=ht}
  rows.sort((a,b)=>b.ht-a.ht);let cum=0;rows.forEach(r=>{r.share=tot?r.ht/tot:0;cum+=r.share;r.cum=cum});
  const hhi=sum(rows,r=>r.share*r.share);
  return{rows,tot:r2(tot),hhi,top1:rows[0]?rows[0].share:0,top5:sum(rows.slice(0,5),r=>r.share)};
}
function segOf(D,c){return D.S.segMode==='custom'?(c.seg||'Non segmenté'):c.tier}

/* ---------- charges récurrentes ---------- */
function subscriptions(D){
  const end=mk(D.last),ms=monthsRange(addMonths(end,-5),end);const by={};
  for(const l of D.lines){const r=R[l.rub];if(r.kind!=='pl'||l.ttc>=0||['sal','soc','impot'].includes(r.line)||l.est)continue;const m=mk(l.d);if(!ms.includes(m))continue;
    (by[l.k]=by[l.k]||{})[m]=(by[l.k][m]||0)-l.ht}
  const out=[];
  for(const k in by){const vals=ms.map(m=>by[k][m]||0),nz=vals.filter(v=>v>0);if(nz.length<4)continue;const md=median(nz);const dev=Math.sqrt(sum(nz,v=>(v-md)**2)/nz.length)/md;if(dev>0.45)continue;
    const ti=D.tags.get(k);out.push({k,name:ti.name,rub:ti.rub,monthly:r2(md),annual:r2(md*12),months:nz.length,last:ti.last})}
  return out.sort((a,b)=>b.annual-a.annual);
}

/* ---------- prévisionnel ---------- */
function forecastDefaults(D){
  const asOfM=mk(D.last);const endFull=D.last===eom(asOfM)?asOfM:addMonths(asOfM,-1);
  const startM=addMonths(endFull,-5)<mk(D.first)?mk(D.first):addMonths(endFull,-5);const n=Math.max(1,monthsRange(startM,endFull).length);
  const from=startM+'-01',to=eom(endFull);const p=plRaw(D,from,to);
  const p3=plRaw(D,addMonths(endFull,-2)+'-01',to);const p12=plRaw(D,addMonths(endFull,-11)+'-01',to);
  const em={};const ms=monthsRange(startM,endFull);for(const l of D.lines){const r=R[l.rub];if(l.d<from||l.d>to||r.kind!=='pl'||r.line!=='ext'||l.est)continue;(em[l.rub]=em[l.rub]||{})[mk(l.d)]=((em[l.rub]||{})[mk(l.d)]||0)-l.ht}
  const ext={};for(const k in em){const v=Math.round(median(ms.map(m=>em[k][m]||0)));if(v>0)ext[k]=v}
  const fee=r2(sum(D.lines.filter(l=>l.est&&l.d>=from&&l.d<=to),l=>-l.ht)/n);if(fee>0)ext.banque=Math.round((ext.banque||0)+fee);
  const cl=[...D.clients.values()];const rec=cl.filter(c=>c.recurring&&(c.status==='ok'||c.status==='late'));
  const mrr=r2(sum(rec,c=>c.mrr));
  const newRec=cl.filter(c=>c.first>=from&&(c.recurring||c.status==='new')).length;
  const lost=cl.filter(c=>c.status==='lost'&&c.lostOn>=from&&c.lostOn<=D.last).length;
  const avgActive=Math.max(1,rec.length+lost/2);
  const one=r2(sum(cl.filter(c=>!c.recurring),c=>sum(c.units.filter(u=>u.d>=addMonths(endFull,-11)+'-01'&&u.d<=to),u=>u.ht))/12);
  let vD=0,eH=0;for(const l of D.lines){const r=R[l.rub];if(l.d<from||l.d>to||r.kind!=='pl'||r.line!=='ext'||l.ttc>=0)continue;vD-=l.vat;eH-=l.ht}
  return{horizon:12,mrr,newPerMonth:Math.round(newRec/n*10)/10,ticket:Math.round(median(rec.map(c=>c.mrr))||0),churnPct:Math.round(lost/avgActive/n*1000)/10,
    oneoff:Math.round(one),priceUpPct:0,priceUpMonth:addMonths(asOfM,1),stPct:p.ca?Math.round(p.st/p.ca*1000)/10:0,ext,payroll:Math.round(Math.max((p3.sal+p3.soc)/3,(()=>{const q=plRaw(D,endFull+'-01',eom(endFull));return q.sal+q.soc})())),
    impot:Math.round(p12.impot/12),subv:Math.round(p3.subv/3),subvMonths:6,hires:[],invest:[],vatExt:eH?Math.round(vD/eH*1000)/10:10,
    vatRegime:D.S.vatRegime||'mensuel',isPayMonth:+D.S.isPayMonth||5};
}
function forecast(D,H,sc={}){
  const nf=sc.newF??1,cf=sc.churnF??1,ef=sc.extF??1;
  const asOfM=mk(D.last);const start=addMonths(asOfM,1);const N=Math.max(3,Math.min(36,+H.horizon||12));
  const B=bilan(D,D.last);let cash=B.A.bank;let vatOwed=B.tvaNet>0?B.tvaNet:0;
  let mrr=+H.mrr||0;const extTot=sum(Object.values(H.ext||{}),v=>+v||0)*ef;
  const fyAcc={};const out=[];let qVat=0;
  // résultat de l'exercice en cours déjà réalisé
  const fNow=fyOf(D,D.last);fyAcc[fNow.id]=plRaw(D,fNow.start,D.last).base;
  for(let i=0;i<N;i++){
    const m=addMonths(start,i);
    mrr=mrr*(1-(+H.churnPct||0)*cf/100)+(+H.newPerMonth||0)*nf*(+H.ticket||0);
    let price=1;if(H.priceUpPct&&m>=H.priceUpMonth)price=1+H.priceUpPct/100;
    const caRec=r2(mrr*price),caOne=r2((+H.oneoff||0)*(sc.oneF??1)),ca=r2(caRec+caOne);
    const subv=i<(+H.subvMonths||0)?(+H.subv||0):0;
    const st=r2(ca*(+H.stPct||0)/100);const ext=r2(extTot);
    const hires=sum((H.hires||[]).filter(h=>h.m&&m>=h.m),h=>+h.cost||0);
    const payroll=r2((+H.payroll||0)+hires);const impot=+H.impot||0;
    const inv=sum((H.invest||[]).filter(x=>x.m===m&&x.immo),x=>+x.ht||0);
    const xch=sum((H.invest||[]).filter(x=>x.m===m&&!x.immo),x=>+x.ht||0);
    const dot=r2(dotation(D,m+'-01',eom(m))+sum((H.invest||[]).filter(x=>x.immo&&x.m&&x.m<=m),x=>(+x.ht||0)/((+D.S.amortYears||3)*12)));
    const ebe=r2(ca+subv-st-ext-xch-payroll-impot);const rcai=r2(ebe-dot);
    const vatC=ca*0.2,vatDed=st*0.2+ext*(+H.vatExt||0)/100+(inv+xch)*0.2;const vatNet=vatC-vatDed;
    let vatPay=0;
    if(H.vatRegime==='trimestriel'){qVat+=vatNet;if(['01','04','07','10'].includes(m.slice(5))){vatPay=vatOwed+qVat-vatNet;vatOwed=0;qVat=vatNet}}
    else{vatPay=vatOwed;vatOwed=vatNet}
    const f=D.fys.find(x=>m+'-15'>=x.start&&m+'-15'<=x.end);const fid=f?f.id:m.slice(0,4);fyAcc[fid]=(fyAcc[fid]||0)+rcai;
    let isPay=0;if(+m.slice(5)===(+H.isPayMonth||5)){const prev=D.fys.find(x=>x.end<m+'-01'&&addMonths(mk(x.end),12)>=m);if(prev&&fyAcc[prev.id]!=null&&!(prev.isPaid)){isPay=isTax(fyAcc[prev.id],D.S.reducedIS);prev.isPaid=true}}
    const cin=r2(ca*1.2+subv),cout=r2(st*1.2+ext*(1+(+H.vatExt||0)/100)+payroll+impot+(inv+xch)*1.2);
    cash=r2(cash+cin-cout-Math.max(0,vatPay)-isPay);
    out.push({m,mrr:r2(mrr),caRec,caOne,ca,subv,st,ext:r2(ext+xch),payroll,impot,inv,dot,ebe,rcai,cin,cout,vatPay:r2(vatPay),isPay,cash});
  }
  D.fys.forEach(x=>delete x.isPaid);
  const fixed=extTot+(+H.payroll||0)+(+H.impot||0);const mcv=1-(+H.stPct||0)/100;
  const min=out.reduce((a,b)=>b.cash<a.cash?b:a,out[0]);
  return{months:out,ca:r2(sum(out,x=>x.ca)),rcai:r2(sum(out,x=>x.rcai)),ebe:r2(sum(out,x=>x.ebe)),end:out[out.length-1].cash,min,start:B.A.bank,breakEven:mcv>0?r2((fixed-(+H.subv||0)*0)/mcv):null,fixed:r2(fixed)};
}

/* ---------- TVA ---------- */
function vatMonthly(D,from,to){return monthly(D,from,to).map(x=>({m:x.m,coll:x.vatC,ded:x.vatD,net:r2(x.vatC-x.vatD),paid:x.tvaPaid}))}

/* ---------- FEC ---------- */
function fec(D,from,to){
  const H=['JournalCode','JournalLib','EcritureNum','EcritureDate','CompteNum','CompteLib','CompAuxNum','CompAuxLib','PieceRef','PieceDate','EcritureLib','Debit','Credit','EcritureLet','DateLet','ValidDate','Montantdevise','Idevise'];
  const rows=[H.join('\t')];const f2=v=>v.toFixed(2).replace('.',',');const dd=s=>s.replace(/-/g,'');
  const byTx=new Map();for(const l of D.lines){if(l.d<from||l.d>to)continue;(byTx.get(l.i)||byTx.set(l.i,[]).get(l.i)).push(l)}
  let n=0;const clean=s=>String(s||'').replace(/[\t\r\n]/g,' ').slice(0,180);
  const lab=code=>{const r=RUB.find(x=>x.pcg===code);return r?r.label:code==='512000'?'Banque':code==='445710'?'TVA collectée':code==='445660'?'TVA déductible sur ABS':code==='445620'?'TVA déductible sur immobilisations':code};
  for(const [i,ls] of byTx){const t=D.tx[i];n++;const num='BQ'+String(n).padStart(5,'0');
    const put=(acc,aux,deb,cre)=>{if(Math.abs(deb)<0.005&&Math.abs(cre)<0.005)return;rows.push(['BQ','Banque',num,dd(t.date),acc,lab(acc),aux?aux.slice(0,17):'',aux||'',t.id,dd(t.date),clean(t.lib),f2(deb),f2(cre),'','',dd(t.date),'',''].join('\t'))};
    put('512000','',t.amt>0?t.amt:0,t.amt<0?-t.amt:0);
    for(const l of ls){const ti=D.tags.get(l.k);const acc=ti.pcg||R[l.rub].pcg;const kind=R[l.rub].kind;const aux=l.rub==='ca'?ti.name:'';
      if(kind==='pl'||kind==='immo'){const va=kind==='immo'?'445620':l.ttc>0?'445710':'445660';
        put(acc,aux,l.ht<0?-l.ht:0,l.ht>0?l.ht:0);put(va,'',l.vat<0?-l.vat:0,l.vat>0?l.vat:0)}
      else put(acc,'',l.ttc<0?-l.ttc:0,l.ttc>0?l.ttc:0)}}
  // OD de fin d'exercice : dotations et IS
  for(const r of D.fyRes){const e=r.fy.end<to?r.fy.end:to;if(e<from||r.fy.start>to)continue;const a=r.fy.start>from?r.fy.start:from;const dot=dotation(D,a,e);n++;
    const od=(acc,lib,deb,cre,num)=>{if(deb<0.005&&cre<0.005)return;rows.push(['OD','Opérations diverses',num,dd(e),acc,lib,'','','OD'+dd(e),dd(e),lib,f2(deb),f2(cre),'','',dd(e),'',''].join('\t'))};
    const num='OD'+String(n).padStart(5,'0');od('681100','Dotations aux amortissements',dot,0,num);od('281830','Amortissements matériel',0,dot,num);
    if(a===r.fy.start&&e===(r.fy.end<D.last?r.fy.end:D.last)){od('695000','Impôt sur les bénéfices (estimé)',r.is,0,num+'b');od('444000','État – impôt sur les bénéfices',0,r.is,num+'b')}}
  return rows.join('\r\n');
}

return{RUB,R,TVA_RATES,DEFAULT_SETTINGS,STATUS,parseSheet,merge,withIds,dropTwins,dupGroups,allocClient,compute,pl,plRaw,bilan,monthly,cashSeries,clientPeriod,segOf,subscriptions,forecastDefaults,forecast,vatMonthly,fec,fyOf,dotation,isTax,
  util:{pad,ymd,pd,addDays,diffDays,mk,addMonths,monthsRange,eom,addYears,r2,sum,median,norm,mLabel,mLong,eur,pct,dFr,cleanLib,channel}};
})();
if(typeof module!=='undefined')module.exports=Engine;
