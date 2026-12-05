'use strict';
/* Site carts (9.39.0).
   Every site has one standing purchase cart: all its approved demand items still to be
   bought, from all its demands, gather there by themselves. The purchase manager or the
   administrator decides there how each is bought: quotations & PO, order to one dealer
   (agreed / last rates, or rate as per bill), cash, emergency, or "already purchased —
   enter bill". Items can be ticked by type to club them for one vendor, and edited or
   deleted on their demand. Ordered items drop out of view; delivered / rejected ones
   leave the cart. An item put in an item-wise cart leaves its site cart until bought. */
// a site cart shows every item of the site, whatever its stage, until it is received at site (or rejected)
const SC_END=['delivered','rejected','gone'];
const scShow=r=>!!r.l&&!SC_END.includes(r.info.st);
const scHidden=()=>0;
// stages, in the order the cart lists them
const SC_ST=[['appr','Awaiting approval','amber',['precheck','review']],['source','To decide','violet',['source']],['oth','In another cart (buy it there, or Bring here)','plain',[]],['rfq','Getting quotations','violet',['rfq']],['cash','Cash purchase to enter','amber',['cash']],['emg','Emergency purchase to enter','red',['emg']],['po','Ordered','blue',['po','po_issue','adj']],['transit','On the way / part received','amber',['transit']]];
const scStOf=st=>(SC_ST.find(x=>x[3].includes(st))||['po'])[0];
const scStName=g=>(SC_ST.find(x=>x[0]===g)||[g,g])[1];
const scCanEdit=()=>isAdm()||can('demands_approve');
const scCart=pid=>(S.carts||[]).find(c=>c.auto&&c.status!=='closed'&&c.pid===pid);
function scInOther(pid){const idx=crtIndex();const m={};for(const [k,c] of Object.entries(idx)){const ind=S.indents.find(x=>x.id===k.split('|')[0]);if(ind&&ind.projectId===pid) m[c.id]=c}return Object.values(m)}
function scHead(c){const oth=scInOther(c.pid);
  return `<div class="notice info">${icon('cart')}<span>All the demands of <b>${esc(projName(c.pid))}</b> in one place — every item with where it stands, from approval until it is <b>received in the site store</b>. Tick items that are <b>To decide</b> — or a whole type — and choose how to buy them; each stays on its own demand and is delivered to this site.</span></div>
   ${oth.length?`<p class="small muted sc-more">${icon('layers','xs')} Some items of this site are in ${oth.map(x=>`<button class="linkish" data-act="go" data-v="carts" data-p="${esc(x.id)}">${esc(x.no)}</button>`).join(', ')}.</p>`:''}`}
function scTypeTick(c,rs){const open=rs.filter(r=>r.open);if(open.length<2) return '';const dr=crtDraft(c);const cc={};for(const r of open) cc[crtCatOf(r.l)]=(cc[crtCatOf(r.l)]||0)+1;
  const on=k=>open.filter(r=>crtCatOf(r.l)===k).every(r=>dr.tick[r.k]===true)&&open.some(r=>crtCatOf(r.l)===k);
  return `<div class="chips sc-tick"><span class="small muted">Tick by type:</span>${Object.keys(cc).sort((a,b)=>catName(a).localeCompare(catName(b))).map(k=>`<button type="button" class="chip click ${on(k)?'violet':''}" data-act="scTickCat" data-id="${esc(c.id)}" data-v="${esc(k)}">${esc(catName(k))} (${cc[k]})</button>`).join('')}
    <button type="button" class="chip click" data-act="scTickCat" data-id="${esc(c.id)}" data-v="__all">All</button><button type="button" class="chip click" data-act="scTickCat" data-id="${esc(c.id)}" data-v="__none">None</button></div>`}
A.scTickCat=d=>{const c=S.carts.find(x=>x.id===d.id);if(!c) return;const dr=crtDraft(c);const open=crtRows(c).filter(r=>r.open);
  if(d.v==='__all'||d.v==='__none'){for(const r of open) dr.tick[r.k]=d.v==='__all'}else{const g=open.filter(r=>crtCatOf(r.l)===d.v);const all=g.every(r=>dr.tick[r.k]===true);for(const r of g) dr.tick[r.k]=!all}render()};
function scList(){const pids=new Set();for(const x of allLines()) if(!SC_END.includes(x.info.st)) pids.add(x.ind.projectId);for(const c of S.carts||[]) if(c.auto&&c.status!=='closed') pids.add(c.pid);
  const ps=[...pids].filter(Boolean).sort((a,b)=>projName(a).localeCompare(projName(b)));
  const tile=pid=>{const c=scCart(pid);const rs=c?crtRows(c):[];const n=st=>rs.filter(r=>r.info.st===st).length;const open=rs.filter(r=>r.open).length;
    const live=rs.filter(scShow);const g=k=>live.filter(r=>scStOf(r.info.st)===k).length;
    const parts=[[g('appr'),'awaiting approval','amber'],[open,'to decide','violet'],[g('rfq'),'getting quotations','violet'],[g('cash')+g('emg'),'cash / emergency to enter','amber'],[g('po'),'ordered','blue'],[g('transit'),'on the way','amber']].filter(p=>p[0]);
    const demands=new Set(live.map(r=>r.ind&&r.ind.id).filter(Boolean)).size;
    return `<button type="button" class="sc-tile ${open?'has':''}" ${c?`data-act="go" data-v="carts" data-p="${esc(c.id)}"`:'disabled'}><b>${esc(projName(pid))}</b><small class="muted block">${live.length} item${live.length===1?'':'s'} till received${demands?` · ${demands} demand${demands===1?'':'s'}`:''}</small>
      <span class="chips">${parts.map(p=>`<span class="chip ${p[2]}">${p[0]} ${p[1]}</span>`).join(' ')||'<span class="small muted">'+(c?'Nothing pending':'Getting ready…')+'</span>'}</span></button>`};
  return `<section class="card"><div class="card-h"><h2>${icon('cart')} Site carts</h2><span class="sub">One cart per site with all its demands combined — every item with its status until it is received in the site store. Open a site to decide how to buy: quotations &amp; PO, one dealer, cash, emergency, or enter the bill of what is already purchased.</span></div>
    <div class="card-b">${ps.length?`<div class="sc-tiles">${ps.map(tile).join('')}</div>`:'<p class="muted">Nothing is waiting to be bought.</p>'}</div></section>`}

// keep each site's cart filled: add newly approved items, drop what is done or gone
let scBusy=false,scLast='';
function scPlan(){const want={};for(const x of allLines()) if(!SC_END.includes(x.info.st))(want[x.ind.projectId]=want[x.ind.projectId]||[]).push(x.k);
  const ops=[];const pids=new Set(Object.keys(want));for(const c of S.carts||[]) if(c.auto&&c.status!=='closed') pids.add(c.pid);
  for(const pid of pids){if(!pid) continue;
    // two site carts for one site (made at the same moment by two people): keep the first, close the other
    const dup=(S.carts||[]).filter(c=>c.auto&&c.status!=='closed'&&c.pid===pid).sort((a,b)=>(a.at||0)-(b.at||0)||String(a.no).localeCompare(String(b.no)));
    for(const x of dup.slice(1)) ops.push({pid,close:x});
    const c=dup[0];const w=want[pid]||[];
    if(!c){if(w.length) ops.push({pid,add:w,keep:null});continue}
    const rows=crtRows(c);const keep=rows.filter(r=>r.l&&!SC_END.includes(r.info.st)).map(r=>r.it);
    const have=new Set(keep.map(it=>it.indentId+'|'+it.lineId));const add=w.filter(k=>!have.has(k));
    if(add.length||keep.length!==(c.items||[]).length) ops.push({pid,c,add,keep})}
  return ops}
async function scSync(){if(scBusy||ui.preview||!crtCan()) return;const ops=scPlan();if(!ops.length) return;const sig=JSON.stringify(ops.map(o=>[o.pid,o.add,o.keep&&o.keep.length]));if(sig===scLast) return;
  scBusy=true;scLast=sig;const me=(ui.me&&ui.me.name)||'';const now=Date.now();
  let bad=false;
  try{for(const o of ops){if(o.close){await updDoc('carts',o.close.id,{status:'closed',items:[],log:(o.close.log||[]).concat({at:now,name:me,t:'Closed — a second site cart of the same site'})});continue}const add=o.add.map(k=>{const [indentId,lineId]=k.split('|');return {indentId,lineId,qty:null,note:''}});
      if(!o.c){const no=await allocNo('CART',S.carts||[]);await setDoc('carts',newId(),{no,name:'Site cart · '+projName(o.pid),status:'open',kind:'site',auto:true,pid:o.pid,items:add,at:now,by:null,byName:'(by itself)',log:[{at:now,name:me,t:'Site cart started'}]})}
      else await updDoc('carts',o.c.id,{items:o.keep.concat(add)})}}catch(e){bad=true;console.warn('site cart sync',e)}finally{scBusy=false;if(bad&&scTries<3){scTries++;setTimeout(()=>{scLast='';if(ui.view==='carts'||ui.view==='queue') scSync()},4000)}else if(!bad) scTries=0}}
let scTries=0;
// take an item out of another cart so it is bought from the site cart
A.scBring=async d=>{const o=S.carts.find(x=>x.id===d.id);if(!o) return;const items=(o.items||[]).filter(it=>it.indentId+'|'+it.lineId!==d.k);
  await run(()=>updDoc('carts',o.id,{items}),'Brought into the site cart')};
// 9.45.1: checked only when the data changed (not on every screen refresh)
let scVer=-1;{const prev=view;view=function(){const h=prev.apply(this,arguments);if(ui.role==='hq'&&(ui.view==='carts'||ui.view==='queue')&&scVer!==dataVer&&!scBusy){scVer=dataVer;setTimeout(scSync,50)}return h}}
// open the site cart from a site's group in the procurement queue

Object.assign(ACT_PERM,{scBring:CRT_PERM,scTickCat:CRT_PERM});

// 9.46.0: all "how to buy" decisions are in the site cart — per item: shift from a site / issue from the
// HQ store when it is lying in a store, and "already bought in cash" (link a cash purchase)
function scRowActs(r){const a=avOf(r.ind,r.l);const k=r.ind.id+'|'+r.l.id;const mv=(can('store')||isAdm())&&!(typeof pcPending==='function'&&pcPending(r.ind));let h='';
  if(mv&&a.sites.length) h+=`<button class="btn sm ghost" data-act="newTransfer" data-k="${esc(k)}" title="${esc(projName(a.sites[0][0]))} has ${fq(a.sites[0][1])} ${esc(r.l.unit)} free">${icon('swap','xs')} Shift from ${esc(projName(a.sites[0][0]))}</button>`;
  if(mv&&a.hq>0) h+=`<button class="btn sm ghost" data-act="issueStock" data-k="${esc(k)}" title="HQ store has ${fq(a.hq)} ${esc(r.l.unit)}">${icon('box','xs')} Issue from HQ store</button>`;
  if(typeof clCan==='function'&&clCan(r.ind.projectId)&&typeof clOpen==='function'&&clOpen(r.ind,r.l)) h+=`<button class="btn sm ghost" data-act="clLine" data-i="${esc(r.ind.id)}" data-l="${esc(r.l.id)}" title="It was already bought in cash — choose that cash purchase">${icon('check','xs')} Already bought in cash</button>`;
  return h}
// where it is lying, under the item name in the site cart
function scAvail(r){if(!r.open) return '';const a=avOf(r.ind,r.l);const u=esc(r.l.unit);const p=[];if(a.hq>0) p.push('HQ store '+fq(a.hq)+' '+u);for(const [s,q] of a.sites.slice(0,2)) p.push(esc(projName(s))+' '+fq(q)+' '+u);
  const sim=p.length?0:(typeof avSim==='function'?avSim(r.ind,r.l).length:0);return p.length?`<small class="block sc-av">${icon('box','xs')} In stores: ${p.join(' · ')}${a.sites.length>2?' …':''}</small>`:sim?`<small class="block sc-av sim">${icon('search','xs')} ${sim} similar item${sim===1?'':'s'} in stores — see the demand</small>`:''}
A.scOpen=d=>{const c=scCart(d.p);if(c) go('carts',c.id);else{ui.scWant=d.p;go('carts')}};
{const prev=view;view=function(){const h=prev.apply(this,arguments);if(ui.scWant&&ui.view==='carts'){const c=scCart(ui.scWant);if(c){ui.scWant=null;setTimeout(()=>go('carts',c.id),0)}}return h}}
