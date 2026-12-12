/* Delete a demand completely (9.26.0).
   Only for people given the right "Delete demands completely". On a demand's page, at any stage
   before its material has been dispatched (even with an RFQ or a purchase order issued), they press
   "Delete demand completely", give the reason and type the MR number. The demand disappears from the
   software, and its lines are taken out of RFQs, purchase orders, carts and dispatches not yet sent.
   Server: purge.go. */

{const g=PERM_GROUPS.find(x=>x[0]==='Demands')||PERM_GROUPS[0];g[1].push(['demand_purge','Delete demands completely','Delete a demand with a reason at any stage before its material is dispatched — even after RFQ or PO. It is removed from the software and from the RFQs, POs and carts it was in']);PERM_LABEL.demand_purge=g[1].slice(-1)[0][1]}
Object.assign(ACT_PERM,{purgeOpen:'demand_purge',purgeGo:'demand_purge'});

// what the deletion touches, and what stops it
function purgeImpact(id){const has=ls=>(ls||[]).some(l=>(l.srcs||[]).some(s=>s.indentId===id));
  const rfqs=S.rfqs.filter(r=>has(r.lines)),pos=S.pos.filter(p=>has(p.lines));
  const dis=S.dispatches.filter(x=>(x.lines||[]).some(l=>l.indentId===id));
  const sent=dis.filter(x=>['in_transit','delivered','short'].includes(x.status));
  const cash=(S.cashbuys||[]).filter(c=>(c.srcs||[]).some(s=>s.indentId===id));
  const cashDone=cash.filter(c=>c.status!=='draft'&&c.status!=='rejected');
  const carts=(S.carts||[]).filter(c=>(c.items||[]).some(it=>it.indentId===id));
  return {rfqs,pos,dis:dis.filter(x=>!sent.includes(x)),sent,cash,cashDone,carts}}

// the button on the demand page
{const prev=vIndent;vIndent=function(siteMode){let h=prev.apply(this,arguments);if(siteMode||ui.role!=='hq'||!can('demand_purge')) return h;const i=S.indents.find(x=>x.id===ui.param);if(!i) return h;
  const im=purgeImpact(i.id);const blocked=im.sent.length||im.cashDone.length;
  const btn=`<button class="btn danger sm purge-btn" data-act="purgeOpen" data-id="${esc(i.id)}" ${blocked?`disabled title="Material has already gone out: ${esc(im.sent.map(x=>x.no).concat(im.cashDone.map(c=>c.no)).join(', '))}"`:''}>${icon('trash')} Delete demand completely</button>`;
  return h.replace('<h2>'+esc(projLabel(i.projectId))+'</h2>','<h2>'+esc(projLabel(i.projectId))+'</h2>'+`<div class="row tight" style="margin:4px 0 6px">${btn}${blocked?'<small class="muted">Material already dispatched — cannot be deleted</small>':''}</div>`)}}

A.purgeOpen=d=>{const i=S.indents.find(x=>x.id===d.id);if(!i) return;openModal({type:'purge',i,d:{reason:'',typed:''}})};
{const prev=v6Modal;v6Modal=(m,busy)=>{if(m.type!=='purge') return prev(m,busy);const i=m.i,d=m.d;const im=purgeImpact(i.id);const blocked=im.sent.length||im.cashDone.length;
  const li=(t,arr,f)=>arr.length?`<li><b>${t}:</b> ${arr.map(f).map(esc).join(', ')}</li>`:'';
  const ok=String(d.typed||'').trim().toUpperCase()===String(i.no).toUpperCase()&&String(d.reason||'').trim().length>=5;
  return wrap('Delete '+esc(i.no)+' completely',`
   <div class="notice warn">${icon('alert')}<span><b>${esc(i.no)}</b> of ${esc(projLabel(i.projectId))} (${(i.lines||[]).length} item${(i.lines||[]).length===1?'':'s'}) will be removed from the software. This cannot be undone.</span></div>
   ${blocked?`<div class="notice err">${icon('alert')}<span>Material for this demand has already gone out (${esc(im.sent.map(x=>x.no).concat(im.cashDone.map(c=>c.no)).join(', '))}). It can no longer be deleted.</span></div>`:
   `<p class="small"><b>Also changed:</b></p><ul class="small">${li('Removed from RFQs',im.rfqs,r=>r.no)}${li('Removed from purchase orders',im.pos,p=>p.no+' ('+(p.vendorName||'')+')')}${li('Dispatches not yet sent',im.dis,x=>x.no)}${li('Carts',im.carts,c=>c.no||c.name||'cart')}${li('Cash purchase drafts',im.cash,c=>c.no)}${!(im.rfqs.length||im.pos.length||im.dis.length||im.carts.length||im.cash.length)?'<li>Nothing else — the demand is not in any RFQ, PO or cart.</li>':''}</ul>
    <p class="small muted">An RFQ, PO or dispatch left with no lines is removed too. Items of a PO already received into the HQ store stay on it and stay in the store as free stock. Tell the vendor if a PO changes.</p>
    ${field('Reason for deleting (required)','modal.d.reason',d.reason,'maxlength="300" data-rerender="1" placeholder="e.g. Raised twice by mistake; item no longer needed"')}
    ${field('Type '+esc(i.no)+' to confirm','modal.d.typed',d.typed,`data-rerender="1" placeholder="${esc(i.no)}" class="mono"`)}`}`,
   `<button class="btn" data-act="closeModal">Cancel</button>${blocked?'':`<button class="btn danger" data-act="purgeGo" ${busy} ${ok?'':'disabled'}>${icon('trash')} Delete completely</button>`}`)}}
A.purgeGo=async()=>{const m=ui.modal;const i=m.i;
  const r=await run(()=>api('/api/demands/purge',{id:i.id,reason:String(m.d.reason||'').trim()}));
  if(r!==false){closeModal();toast(i.no+' deleted completely');go('demands')}};
