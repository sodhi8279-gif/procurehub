'use strict';
/* Site carts (9.39.0).
   Every site has one standing purchase cart: all its approved demand items still to be
   bought, from all its demands, gather there by themselves. The purchase manager or the
   administrator decides there how each is bought: quotations & PO, order to one dealer
   (agreed / last rates, or rate as per bill), cash, emergency, or "already purchased —
   enter bill". Items can be ticked by type to club them for one vendor, and edited or
   deleted on their demand. Ordered items drop out of view; delivered / rejected ones
   leave the cart. An item put in an item-wise cart leaves its site cart until bought. */
const scShow=r=>r.open||['cash','emg','rfq'].includes(r.info.st)||(!!ui.f.scDone&&['po','transit'].includes(r.info.st));
const scHidden=c=>crtRows(c).filter(r=>['po','transit'].includes(r.info.st)).length;
const scCanEdit=()=>isAdm()||can('demands_approve');
const scCart=pid=>(S.carts||[]).find(c=>c.auto&&c.status!=='closed'&&c.pid===pid);
function scWaitAppr(pid){let n=0;for(const i of S.indents) if(i.projectId===pid&&!i.cancelled&&!i.emergency) for(const l of i.lines||[]) if(!l.status||l.status==='pending'||l.status==='hold') n++;return n}
function scInOther(pid){const idx=crtIndex();const m={};for(const [k,c] of Object.entries(idx)){const ind=S.indents.find(x=>x.id===k.split('|')[0]);if(ind&&ind.projectId===pid) m[c.id]=c}return Object.values(m)}
function scHead(c){const wa=scWaitAppr(c.pid);const oth=scInOther(c.pid);
  return `<div class="notice info">${icon('cart')}<span>All the demands of <b>${esc(projName(c.pid))}</b> in one place. Every approved item still to be bought comes here by itself. Tick items — or a whole type — and choose how to buy them; each stays on its own demand and is delivered to this site. Ordered items drop off the list.</span></div>
   ${wa||oth.length?`<p class="small muted sc-more">${wa?`${icon('clock','xs')} ${wa} item${wa===1?'':'s'} of this site still waiting for approval — <button class="linkish" data-act="go" data-v="demands">Demand inbox</button>. `:''}${oth.length?`${icon('layers','xs')} Some items are in ${oth.map(x=>`<button class="linkish" data-act="go" data-v="carts" data-p="${esc(x.id)}">${esc(x.no)}</button>`).join(', ')}.`:''}</p>`:''}`}
function scTypeTick(c,rs){const open=rs.filter(r=>r.open);if(open.length<2) return '';const dr=crtDraft(c);const cc={};for(const r of open) cc[crtCatOf(r.l)]=(cc[crtCatOf(r.l)]||0)+1;
  const on=k=>open.filter(r=>crtCatOf(r.l)===k).every(r=>dr.tick[r.k]===true)&&open.some(r=>crtCatOf(r.l)===k);
  return `<div class="chips sc-tick"><span class="small muted">Tick by type:</span>${Object.keys(cc).sort((a,b)=>catName(a).localeCompare(catName(b))).map(k=>`<button type="button" class="chip click ${on(k)?'violet':''}" data-act="scTickCat" data-id="${esc(c.id)}" data-v="${esc(k)}">${esc(catName(k))} (${cc[k]})</button>`).join('')}
    <button type="button" class="chip click" data-act="scTickCat" data-id="${esc(c.id)}" data-v="__all">All</button><button type="button" class="chip click" data-act="scTickCat" data-id="${esc(c.id)}" data-v="__none">None</button></div>`}
A.scTickCat=d=>{const c=S.carts.find(x=>x.id===d.id);if(!c) return;const dr=crtDraft(c);const open=crtRows(c).filter(r=>r.open);
  if(d.v==='__all'||d.v==='__none'){for(const r of open) dr.tick[r.k]=d.v==='__all'}else{const g=open.filter(r=>crtCatOf(r.l)===d.v);const all=g.every(r=>dr.tick[r.k]===true);for(const r of g) dr.tick[r.k]=!all}render()};
function scList(){const pids=new Set();for(const x of queueLines()) pids.add(x.ind.projectId);for(const c of S.carts||[]) if(c.auto&&c.status!=='closed') pids.add(c.pid);
  const ps=[...pids].filter(Boolean).sort((a,b)=>projName(a).localeCompare(projName(b)));
  const tile=pid=>{const c=scCart(pid);const rs=c?crtRows(c):[];const n=st=>rs.filter(r=>r.info.st===st).length;const open=n('source');
    const parts=[[open,'to decide','violet'],[n('rfq'),'getting quotations','violet'],[n('cash'),'cash to enter','amber'],[n('emg'),'emergency to enter','red']].filter(p=>p[0]);
    const demands=new Set(rs.filter(r=>scShow(r)).map(r=>r.ind&&r.ind.id).filter(Boolean)).size;
    return `<button type="button" class="sc-tile ${open?'has':''}" ${c?`data-act="go" data-v="carts" data-p="${esc(c.id)}"`:'disabled'}><b>${esc(projName(pid))}</b><small class="muted block">${esc(projCode(pid))}${demands?` · ${demands} demand${demands===1?'':'s'}`:''}</small>
      <span class="chips">${parts.map(p=>`<span class="chip ${p[2]}">${p[0]} ${p[1]}</span>`).join(' ')||'<span class="small muted">'+(c?'Nothing to decide':'Getting ready…')+'</span>'}</span></button>`};
  return `<section class="card"><div class="card-h"><h2>${icon('cart')} Site carts</h2><span class="sub">One cart per site with all its demands combined. Open a site to decide how to buy: quotations &amp; PO, one dealer, cash, emergency, or enter the bill of what is already purchased.</span></div>
    <div class="card-b">${ps.length?`<div class="sc-tiles">${ps.map(tile).join('')}</div>`:'<p class="muted">Nothing is waiting to be bought.</p>'}</div></section>`}

// keep each site's cart filled: add newly approved items, drop what is done or gone
let scBusy=false,scLast='';
function scPlan(){const idx=crtIndex();const want={};for(const x of queueLines()) if(!idx[x.k])(want[x.ind.projectId]=want[x.ind.projectId]||[]).push(x.k);
  const ops=[];const pids=new Set(Object.keys(want));for(const c of S.carts||[]) if(c.auto&&c.status!=='closed') pids.add(c.pid);
  for(const pid of pids){if(!pid) continue;const c=scCart(pid);const w=want[pid]||[];
    if(!c){if(w.length) ops.push({pid,add:w,keep:null});continue}
    const rows=crtRows(c);const keep=rows.filter(r=>r.l&&!idx[r.k]&&!['delivered','rejected','gone'].includes(r.info.st)).map(r=>r.it);
    const have=new Set(keep.map(it=>it.indentId+'|'+it.lineId));const add=w.filter(k=>!have.has(k));
    if(add.length||keep.length!==(c.items||[]).length) ops.push({pid,c,add,keep})}
  return ops}
async function scSync(){if(scBusy||ui.preview||!crtCan()) return;const ops=scPlan();if(!ops.length) return;const sig=JSON.stringify(ops.map(o=>[o.pid,o.add,o.keep&&o.keep.length]));if(sig===scLast) return;
  scBusy=true;scLast=sig;const me=(ui.me&&ui.me.name)||'';const now=Date.now();
  try{for(const o of ops){const add=o.add.map(k=>{const [indentId,lineId]=k.split('|');return {indentId,lineId,qty:null,note:''}});
      if(!o.c){const no=await allocNo('CART',S.carts||[]);await setDoc('carts',newId(),{no,name:'Site cart · '+projName(o.pid),status:'open',kind:'site',auto:true,pid:o.pid,items:add,at:now,by:null,byName:'(by itself)',log:[{at:now,name:me,t:'Site cart started'}]})}
      else await updDoc('carts',o.c.id,{items:o.keep.concat(add)})}}catch(e){console.warn('site cart sync',e)}finally{scBusy=false}}
{const prev=view;view=function(){const h=prev.apply(this,arguments);if(ui.role==='hq'&&(ui.view==='carts'||ui.view==='queue')) setTimeout(scSync,50);return h}}
// open the site cart from a site's group in the procurement queue
