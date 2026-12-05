'use strict';
/* Similar items in stores (9.45.0).
   Looking for a demand item in the stores, a different but similar item also counts:
   same item type (pipe, bend, valve…), same material (GI, DI, HDPE…) and same size.
   Everything else — heavy / medium, screwed / socket, plain end, IS, class, PN… — is
   not looked at. 25 mm and 1" are the same size. "Use this" changes the demand item
   to the one in stock, so it can be shifted or issued. */
const SIM_MAT=['gi','di','ci','ms','ss','hdpe','mdpe','ldpe','pe','pvc','upvc','cpvc','ppr','pp','rcc','frp','grp','ac','brass','copper','gm','cast iron','ductile iron','galvanised','galvanized','mild steel','stainless'];
const SIM_MATN={'cast iron':'ci','ductile iron':'di','galvanised':'gi','galvanized':'gi','mild steel':'ms','stainless':'ss'};
// words that say nothing about what the item is
const SIM_STOP=new Set('and or with of for to the a an in on at by x heavy medium light extra class cl grade gr type is isi bis standard std pn kg cm sq ft no nos number set pair piece pcs pc mtr m meter metre length long dia diameter nb od id size screwed screw threaded thread socket socketed plain end ends pe flanged flange welded weld seamless erw duty rated pressure kgf new quality make brand approved apco tata jindal supreme finolex astral prince ashirvad sch schedule thick thickness wall b c d e f g'.split(' '));
const SIM_INCH={'1/2':15,'3/4':20,'1':25,'1 1/4':32,'1.25':32,'1 1/2':40,'1.5':40,'2':50,'2 1/2':65,'2.5':65,'3':80,'4':100,'5':125,'6':150,'8':200,'10':250,'12':300};
function simSizes(t){const out=new Set();let s=' '+t.toLowerCase().replace(/[”″]/g,'"').replace(/(\d)\s*(?:inch(?:es)?|in\b)/g,'$1"')+' ';
  // inches: 1 1/2" , 3/4" , 2"
  s=s.replace(/(\d+\s+\d\/\d|\d\/\d|\d+(?:\.\d+)?)\s*"/g,(m,v)=>{const k=v.replace(/\s+/g,' ').trim();const mm=SIM_INCH[k];out.add(mm?mm+'mm':k+'in');return ' '});
  // 150x100 mm, 150 x 100
  s=s.replace(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)(?:\s*mm)?/g,(m,a,b)=>{out.add(+a+'mm');out.add(+b+'mm');return ' '});
  // 25 mm, 25mm, 25 nb, 25nb
  s.replace(/(\d+(?:\.\d+)?)\s*(mm|nb|dn)\b/g,(m,v)=>{out.add(+v+'mm');return m});
  s.replace(/\bdn\s*(\d+)/g,(m,v)=>{out.add(+v+'mm');return m});
  return out}
const simDots=t=>String(t||'').toLowerCase().replace(/\b([a-z])\.\s*([a-z])\.?(?![a-z])/g,'$1$2').replace(/\b([a-z])\.\s*([a-z])\.\s*([a-z])\.?(?![a-z])/g,'$1$2$3');
function simMats(t){const s=' '+simDots(t).replace(/[^a-z0-9]+/g,' ')+' ';const m=new Set();for(const w of SIM_MAT) if(s.includes(' '+w+' ')) m.add(SIM_MATN[w]||w);return m}
function simNoun(desc){const words=simDots(desc).replace(/[^a-z ]+/g,' ').split(/\s+/).filter(Boolean);
  for(let w of words){if(SIM_STOP.has(w)||SIM_MAT.includes(w)||w.length<3) continue;if(w.length>4&&w.endsWith('es')&&/(ch|sh|x|s)es$/.test(w)) w=w.slice(0,-2);else if(w.length>3&&w.endsWith('s')&&!w.endsWith('ss')) w=w.slice(0,-1);return w}return ''}
const simCache=new Map();
function simSig(desc,spec){const key=desc+'\u0001'+(spec||'');let v=simCache.get(key);if(v) return v;const t=desc+' '+(spec||'');v={noun:simNoun(desc),mats:simMats(t),sizes:simSizes(t)};if(simCache.size>5000) simCache.clear();simCache.set(key,v);return v}
// is the stock item b similar to the demand item a?
function simLike(a,b){if(!a.noun||a.noun!==b.noun) return false;
  if(a.mats.size&&![...a.mats].some(m=>b.mats.has(m))) return false;
  if(a.sizes.size){if(a.sizes.size!==b.sizes.size) return false;for(const s of a.sizes) if(!b.sizes.has(s)) return false}else if(b.sizes.size) return false;
  return true}
// similar items lying in stores for this demand line (other than the exact item)
// 9.45.1: stock rows grouped by item type, made once per stock rebuild
let simIdx=null,simIdxOf=null;
function simIndex(){if(simIdx&&simIdxOf===D.site) return simIdx;const m=new Map();const put=(ik,row,where,q)=>{if(!(q>1e-9)) return;const b=simSig(row.desc,row.spec);if(!b.noun) return;let a=m.get(b.noun);if(!a) m.set(b.noun,a=[]);a.push({ik,row,where,q,b})};
  for(const [ik,row] of Object.entries(D.stock||{})){let q=0;try{q=typeof icHq==='function'?icHq(ik):0}catch(e){}if(!q) q=row.bal||0;put(ik,row,'hq',q)}
  for(const [p,rows] of Object.entries(D.site||{})) for(const [ik,row] of Object.entries(rows)) put(ik,row,p,Math.max(row.bal||0,row.free||0));
  simIdx=m;simIdxOf=D.site;simRes.clear();return m}
const simRes=new Map();
function avSim(ind,l){const rk=ind.id+'|'+l.id+'|'+l.desc+'|'+(l.spec||'')+'|'+l.unit;if(simIdx&&simIdxOf===D.site&&simRes.has(rk)) return simRes.get(rk);const r=avSim0(ind,l);simIndex();simRes.set(rk,r);return r}
function avSim0(ind,l){const k=itemKey(l.desc,l.spec||'',l.unit);const a=simSig(l.desc,l.spec);if(!a.noun||(!a.sizes.size&&!a.mats.size)) return [];const m={};
  const add=(ik,row,where,q)=>{if(ik===k||!(q>1e-9)) return;const b=simSig(row.desc,row.spec);if(!simLike(a,b)) return;const x=m[ik]||(m[ik]={k:ik,desc:row.desc,spec:row.spec||'',unit:row.unit,hq:0,sites:[],own:0});if(where==='hq') x.hq+=q;else if(where==='own') x.own+=q;else x.sites.push([where,Math.round(q*1000)/1000])};
  for(const x of simIndex().get(a.noun)||[]){if(x.where==='hq') add(x.ik,x.row,'hq',x.q);else add(x.ik,x.row,x.where===ind.projectId?'own':x.where,x.where===ind.projectId?x.row.bal:x.row.free)}
  return Object.values(m).map(x=>(x.sites.sort((u,v)=>v[1]-u[1]),x.tot=x.hq+x.sites.reduce((s,y)=>s+y[1],0),x)).filter(x=>x.tot>1e-9||x.own>1e-9).sort((u,v)=>v.tot-u.tot)}
function simWhere(x){const u=esc(x.unit);const p=[];if(x.hq>0) p.push(`HQ store ${fq(x.hq)} ${u}`);for(const [s,q] of x.sites.slice(0,3)) p.push(`${esc(projCodeOnly(s)||projLabel(s))} ${fq(q)} ${u}`);if(x.sites.length>3) p.push(`+${x.sites.length-3} more`);if(x.own>0) p.push(`own site ${fq(x.own)} ${u}`);return p.join(' · ')}
function avSimStrip(ind,l){if(ui.role!=='hq'||l.status==='rejected'||l.rfqId||l.poId||l.fromStock||l.transferId||ind.cancelled||(D.cashSrc&&D.cashSrc[ind.id+'|'+l.id])) return '';const xs=avSim(ind,l);if(!xs.length) return '';
  const may=(can('demands_approve')||isAdm())&&!(typeof pcPending==='function'&&pcPending(ind));
  return `<div class="av-strip sim">${icon('search','xs')} <span><b>Similar items in stores</b> <small class="muted">(same type, material &amp; size)</small></span><div class="av-sims">${xs.slice(0,4).map(x=>`<div class="av-sim"><span><b>${esc(x.desc)}</b> <small>${esc(x.spec)}</small>${x.unit!==l.unit?` <span class="chip amber plain">in ${esc(x.unit)}</span>`:''}<small class="block muted">${simWhere(x)}</small></span>${may?`<button class="btn sm" data-act="avUseSim" data-k="${esc(ind.id+'|'+l.id)}" data-sk="${esc(x.k)}" title="Change the demand item to this one, so it can be shifted or issued from the store">Use this</button>`:''}</div>`).join('')}${xs.length>4?`<small class="muted">+${xs.length-4} more similar</small>`:''}</div></div>`}
{const prev=lineCard;lineCard=function(i,l){return prev.apply(this,arguments)+avSimStrip(i,l)}}
// change the demand item to the similar one in stock (the original is kept on the line)
A.avUseSim=d=>{const [iid,lid]=d.k.split('|');const i=S.indents.find(x=>x.id===iid);const l=i&&(i.lines||[]).find(x=>x.id===lid);if(!l) return;
  const row=(D.stock||{})[d.sk]||Object.values(D.site||{}).map(m=>m[d.sk]).find(Boolean);if(!row) return toast('That item is no longer in any store.','err');
  const same=row.unit===l.unit;
  confirmBox({title:'Use the item in stock',body:`<p>Change this demand item</p><p><b>${esc(l.desc)}</b> ${esc(l.spec||'')} — ${fq(needQty(l))} ${esc(l.unit)}</p><p>to the one lying in the store:</p><p><b>${esc(row.desc)}</b> ${esc(row.spec||'')}${same?'':` — in <b>${esc(row.unit)}</b>`}</p>${same?'':`<p class="notice warn small">${icon('alert','xs')} It is kept in ${esc(row.unit)}, the demand is in ${esc(l.unit)}. The quantity is kept as ${fq(needQty(l))} — check it after changing (or use Change item to enter it in ${esc(row.unit)}).</p>`}<p class="small muted">The site's original item is kept on the line. Then shift it from that site or issue it from the HQ store.</p>`,
    note:'Reason (optional)',notePh:'e.g. Medium class lying at Hamirpur will do',yes:'Use this item',onYes:async m=>{const why=String(m.noteVal||'').trim();
      const ok=await run(()=>patchLines(iid,ls=>{const x=ls.find(y=>y.id===lid);if(!x) return;if(!x.simFrom) x.simFrom={desc:x.desc,spec:x.spec||'',unit:x.unit};x.desc=row.desc;x.spec=row.spec||'';x.unit=row.unit;if(row.cat) x.category=row.cat;x.simAt=Date.now();x.simByName=(ui.me&&ui.me.name)||'';if(why) x.simWhy=why;else delete x.simWhy}),'Item changed to the one in stock');if(ok!==false) closeModal()}})};
Object.assign(ACT_PERM,{avUseSim:['demands_approve']});
// the line remembers what the site first asked for
{const prev=lineCard;lineCard=function(i,l){const h=prev.apply(this,arguments);return l.simFrom?h+`<div class="cl-strip"><span class="small muted">${icon('swap','xs')} Site asked for <b>${esc(l.simFrom.desc)}</b> ${esc(l.simFrom.spec||'')} (${esc(l.simFrom.unit)}) — changed to the similar item in stock${l.simByName?' by '+esc(l.simByName):''}${l.simWhy?': '+esc(l.simWhy):''}</span></div>`:h}}
// pre-check table and demand inbox: mention similar items too
{const prev=pcEditor;pcEditor=function(i){let h=prev.apply(this,arguments);const rows=(i.lines||[]).map(l=>({l,s:avSim(i,l)})).filter(x=>x.s.length);if(!rows.length) return h;
  return h+`<section class="card"><div class="card-h"><h2>${icon('search')} Similar items in stores</h2><span class="sub">Same type, material and size — class, ends, make etc. not compared</span></div><div class="tw"><table class="t"><thead><tr><th>Asked</th><th>Similar item in stock</th><th>Where</th></tr></thead><tbody>
    ${rows.map(({l,s})=>s.slice(0,3).map((x,j)=>`<tr>${j?'<td></td>':`<td rowspan="1"><b>${esc(l.desc)}</b> <small>${esc(l.spec||'')}</small><small class="block muted">${fq(l.qty)} ${esc(l.unit)}</small></td>`}<td><b>${esc(x.desc)}</b> <small>${esc(x.spec)}</small></td><td><small>${simWhere(x)}</small></td></tr>`).join('')).join('')}</tbody></table></div></section>`}}
{const prev=view;view=function(){let h=prev.apply(this,arguments);if(ui.role!=='hq'||ui.view!=='demands') return h;
  return h.replace(/(<span class="docno">)([^<]+)(<\/span>)/g,(all,a,no,b)=>{const c=typeof avInbox!=='undefined'&&avInbox.v===dataVer?avInbox.m.get(no):null;if(!c) return all;const n=c[1];
    return n?all+` <span class="chip blue plain av-chip" title="${n} line${n===1?'':'s'}: a similar item is lying in a store">${icon('search','xs')} ${n} similar in stock</span>`:all})}}
