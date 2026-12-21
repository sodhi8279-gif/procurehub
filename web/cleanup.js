'use strict';
/* Demand clean-up (9.80.0) — for 30 days only (until CU_UNTIL), to bring old demands, stocks and vendor
   dues up to date once. The administrator and the purchase manager can, on a demand:
   - Mark items done — close items whatever stage they are in (in transit, dispatched not received, PO in
     progress …);
   - Bought from a vendor — at given rates: a purchase order is made (approved) for the vendor's account
     and the material is sent to the site, which accepts it as new material (into the store) or as
     material already in the store (entered earlier as initial stock — not added again);
   - Delete the demand, when nothing on it has been ordered yet.
   The demand list shows the present position of each demand instead of a delivery bar. */
const CU_UNTIL='2027-01-20';
const cuOpen=()=>today()<=CU_UNTIL;
const cuDays=()=>Math.max(0,Math.round((new Date(CU_UNTIL+'T23:59:59')-new Date())/864e5));
const cuMay=()=>cuOpen()&&ui.role==='hq'&&!isViewer()&&(isAdm()||can('po_approve')||can('po_issue'));
const CU_BUSY=['poId','poNo','rfqId','rfqNo','transferId','fromStock','boughtCash','cashId','emgPo','jwVendor'];
const cuBusy=l=>CU_BUSY.some(k=>l[k]);
const cuDispOf=i=>S.dispatches.some(x=>x.status!=='cancelled'&&(x.lines||[]).some(l=>l.indentId===i.id));
// items marked done by HQ
{const prev=lineInfo;lineInfo=function(ind,l){const r=prev.apply(this,arguments);if(l&&l.hqClosed&&r.st!=='delivered'&&r.st!=='rejected') return l.hqClosed.removed?Object.assign({},r,{st:'rejected',label:'Removed by '+(l.hqClosed.byName||'HQ')+' · '+(l.hqClosed.reason||''),tone:'red',hqClosed:true}):Object.assign({},r,{st:'delivered',label:'Marked done by HQ · '+(l.hqClosed.reason||''),tone:'green',del:r.need,hqClosed:true});return r}}

/* ---------- present position of a demand (demand list) ---------- */
const POS_ORDER=[['precheck','awaiting pre-check','violet'],['review','to review','amber'],['source','approved, to buy','violet'],['rfq','getting quotations','violet'],['cash','to buy in cash','amber'],['emg','emergency purchase','red'],['po','ordered','blue'],['transit','on the way','amber'],['delivered','delivered','green'],['rejected','rejected','red']];
function demandPos(i){const c={};let closed=0;for(const l of i.lines||[]){const s=lineInfo(i,l);if(s.hqClosed) closed++;else c[s.st]=(c[s.st]||0)+1}
  const parts=POS_ORDER.filter(([k])=>c[k]).map(([k,t,tone])=>`<span class="chip ${tone} plain" style="margin:1px 2px 1px 0">${c[k]} ${t}</span>`);if(closed) parts.push(`<span class="chip green plain" style="margin:1px 2px 1px 0">${closed} marked done</span>`);
  return `<div style="line-height:1.9">${parts.join('')||'<span class="muted small">—</span>'}</div>`}

/* ---------- the clean-up box on a demand ---------- */
{const prev=vIndent;vIndent=function(){const h=prev.apply(this,arguments);if(!cuMay()||ui.view!=='indent') return h;const i=S.indents.find(x=>x.id===ui.param);if(!i||i.cancelled) return h;
  const open=(i.lines||[]).filter(l=>{const s=lineInfo(i,l);return s.st!=='delivered'&&s.st!=='rejected'});const free=open.filter(l=>!cuBusy(l));const canDel=!(i.lines||[]).some(cuBusy)&&!cuDispOf(i);
  const box=`<section class="card" style="border:2px dashed var(--accent)"><div class="card-h"><h2>${icon('check')} Clean-up</h2><span class="sub">available for ${cuDays()} more day${cuDays()===1?'':'s'} (until ${fd(CU_UNTIL)}) to bring demands, stocks and vendor dues up to date</span></div>
   <div class="row" style="gap:8px;padding:0 14px 14px;flex-wrap:wrap">${open.length?`<button class="btn" data-act="cuClose" data-id="${i.id}">${icon('check')} Mark items done (${open.length})</button>`:''}${free.length?`<button class="btn" data-act="cuBought" data-id="${i.id}">${icon('cart')} Bought from a vendor</button>`:''}${canDel?`<button class="btn ghost danger" data-act="cuDel" data-id="${i.id}">${icon('trash')} Delete demand</button>`:`<span class="small muted" style="align-self:center">Cannot be deleted — something on it is ordered or sent.</span>`}</div></section>`;
  return box+h}}
A.cuClose=d=>{const i=S.indents.find(x=>x.id===d.id);if(!i) return;const L=(i.lines||[]).filter(l=>{const s=lineInfo(i,l);return s.st!=='delivered'&&s.st!=='rejected'});const sel={};L.forEach(l=>sel[l.id]=true);openModal({type:'cuClose',id:i.id,d:{sel,reason:''}})};
A.cuT=d=>{const s=ui.modal.d.sel;s[d.l]=!s[d.l];render()};
A.cuBought=d=>{const i=S.indents.find(x=>x.id===d.id);if(!i) return;const L=(i.lines||[]).filter(l=>{const s=lineInfo(i,l);return s.st!=='delivered'&&s.st!=='rejected'&&!cuBusy(l)});
  openModal({type:'cuBought',id:i.id,d:{vid:'',vendor:'',gstin:'',phone:'',billNo:'',billDate:'',date:today(),remark:'',freight:'',lines:L.map(l=>({id:l.id,on:true,qty:String(needQty(l)),rate:'',gst:'18'}))}})};
A.cuBT=d=>{const l=ui.modal.d.lines.find(x=>x.id===d.l);if(l) l.on=!l.on;render()};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||(m.type!=='cuClose'&&m.type!=='cuBought')) return prev.apply(this,arguments);const i=S.indents.find(x=>x.id===m.id);if(!i) return prev.apply(this,arguments);const d=m.d;const busy=ui.busy?'disabled':'';const li=id=>(i.lines||[]).find(l=>l.id===id)||{};
  if(m.type==='cuClose'){const L=(i.lines||[]).filter(l=>{const s=lineInfo(i,l);return s.st!=='delivered'&&s.st!=='rejected'});const n=L.filter(l=>d.sel[l.id]).length;
    return wrap('Mark items done · '+i.no,`<p class="small muted">The ticked items are closed as done, whatever stage they are in. Nothing else changes: a PO or a delivery on the way stays as it is.</p>
     <div class="tw"><table class="t"><thead><tr><th></th><th>Item</th><th class="num">Qty</th><th>Present position</th></tr></thead><tbody>${L.map(l=>{const s=lineInfo(i,l);return `<tr><td><input type="checkbox" data-act="cuT" data-l="${l.id}" ${d.sel[l.id]?'checked':''} aria-label="Tick ${esc(l.desc)}"></td><td><b>${esc(l.desc)}</b>${l.spec?` <small class="muted">${esc(l.spec)}</small>`:''}</td><td class="num">${fq(needQty(l))} ${esc(l.unit||'')}</td><td><span class="chip ${s.tone} plain">${esc(s.label)}</span></td></tr>`}).join('')}</tbody></table></div>
     <div class="fields"><div class="f full"><label for="cu-r">Why are they done? *</label><input class="inp" id="cu-r" data-bind="modal.d.reason" value="${esc(d.reason||'')}" placeholder="e.g. received at site earlier, entered in stock as initial stock"></div></div>`,
     `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="cuCloseSave" ${busy}>${icon('check')} Mark ${n} item${n===1?'':'s'} done</button>`,'wide')}
  const V=(S.vendors||[]).slice().sort((a,b)=>String(a.name).localeCompare(b.name));const on=d.lines.filter(l=>l.on);const tot=sum(on,l=>num(l.qty)*num(l.rate)*(1+num(l.gst)/100))+num(d.freight);
  return wrap('Bought from a vendor · '+i.no,`<p class="small muted">For material already bought for this demand. A purchase order is made on the date below (approved) and booked to the vendor's account; the material is sent to <b>${esc(projName(i.projectId))}</b>, which accepts it as new material or as material already in its store.</p>
   <div class="fields"><div class="f"><label for="cu-v">Vendor *</label><select class="inp" id="cu-v" data-bind="modal.d.vid" data-rerender="1"><option value="">— a new vendor —</option>${V.map(v=>`<option value="${esc(v.id)}" ${d.vid===v.id?'selected':''}>${esc(v.name)}${v.gstin?' · '+esc(v.gstin):''}</option>`).join('')}</select></div>
    ${d.vid?'':field('New vendor name *','modal.d.vendor',d.vendor)+field('GSTIN','modal.d.gstin',d.gstin)+field('Phone','modal.d.phone',d.phone,'inputmode="tel"')}
    ${field('Bought on','modal.d.date',d.date,'type="date"')}${field('Bill no.','modal.d.billNo',d.billNo)}${field('Bill date','modal.d.billDate',d.billDate,'type="date"')}</div>
   <div class="tw" style="margin-top:8px"><table class="t"><thead><tr><th></th><th>Item</th><th class="num">Qty</th><th class="num">Rate (before GST)</th><th class="num">GST</th><th class="num">Amount</th></tr></thead><tbody>${d.lines.map((x,k)=>{const l=li(x.id);const a=num(x.qty)*num(x.rate)*(1+num(x.gst)/100);
     return `<tr${x.on?'':' class="muted"'}><td><input type="checkbox" data-act="cuBT" data-l="${x.id}" ${x.on?'checked':''} aria-label="Tick ${esc(l.desc)}"></td><td><b>${esc(l.desc)}</b>${l.spec?` <small class="muted">${esc(l.spec)}</small>`:''}</td><td class="num"><input class="inp sm num" style="max-width:90px" inputmode="decimal" data-bind="modal.d.lines.${k}.qty" data-rerender="1" value="${esc(x.qty)}" aria-label="Qty ${esc(l.desc)}"> ${esc(l.unit||'')}</td>
      <td class="num"><input class="inp sm num" style="max-width:100px" inputmode="decimal" id="cu-rate-${k}" data-bind="modal.d.lines.${k}.rate" data-rerender="1" value="${esc(x.rate)}" aria-label="Rate ${esc(l.desc)}"></td><td class="num"><select class="inp sm" style="min-width:76px" data-bind="modal.d.lines.${k}.gst" data-rerender="1" aria-label="GST ${esc(l.desc)}">${[0,5,12,18,28].map(g=>`<option value="${g}" ${String(num(x.gst))===String(g)?'selected':''}>${g}%</option>`).join('')}</select></td><td class="num mono">${a?fM(a):''}</td></tr>`}).join('')}</tbody>
    <tfoot><tr><td colspan="5" class="num muted">Freight / other charges</td><td class="num"><input class="inp sm num" style="max-width:100px" inputmode="decimal" data-bind="modal.d.freight" data-rerender="1" value="${esc(d.freight)}" aria-label="Freight"></td></tr><tr><th colspan="5">Total</th><th class="num">${fM(tot)}</th></tr></tfoot></table></div>
   <div class="fields"><div class="f full"><label for="cu-rm">Remark</label><input class="inp" id="cu-rm" data-bind="modal.d.remark" value="${esc(d.remark||'')}" placeholder="optional"></div></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="cuBoughtSave" ${busy}>${icon('check')} Make PO &amp; send to site</button>`,'wide')}}
A.cuCloseSave=async()=>{const m=ui.modal;const ids=Object.keys(m.d.sel).filter(k=>m.d.sel[k]);if(!ids.length) return toast('Tick the items to mark done.','err');const r=String(m.d.reason||'').trim();if(!r) return toast('Write why the items are done.','err');
  let x=null;if(await run(async()=>{x=await api('/api/demand/close',{id:m.id,lineIds:ids,reason:r})},null)!==false&&x){closeModal();toast(`${x.n} item${x.n===1?'':'s'} marked done`)}};
A.cuBoughtSave=async()=>{const m=ui.modal,d=m.d;const i=S.indents.find(x=>x.id===m.id);const on=d.lines.filter(l=>l.on);if(!on.length) return toast('Tick the items bought.','err');
  if(!d.vid&&!String(d.vendor||'').trim()) return toast('Choose the vendor or enter the new vendor’s name.','err');
  for(const x of on){const l=(i.lines||[]).find(y=>y.id===x.id)||{};if(!(num(x.qty)>0)) return toast('Enter the quantity of '+l.desc+'.','err');if(!(num(x.rate)>0)) return toast('Enter the rate of '+l.desc+'.','err')}
  const body={id:m.id,vendorId:d.vid,newVendor:!d.vid,vendor:d.vendor,gstin:d.gstin,phone:d.phone,billNo:d.billNo,billDate:d.billDate,date:d.date,remark:d.remark,freight:num(d.freight),
    lines:on.map(x=>{const l=(i.lines||[]).find(y=>y.id===x.id)||{};return {lineId:x.id,qty:num(x.qty),rate:num(x.rate),gst:num(x.gst),itemKey:l.itemKey||itemKey(l.desc,l.spec||'',l.unit),cat:l.cat||l.category||classify(l.desc,l.spec||'').cat}})};
  let r=null;if(await run(async()=>{r=await api('/api/demand/bought',body)},null)!==false&&r){closeModal();toast(`${r.poNo} made — material sent to the site to accept`)}};
A.cuDel=d=>{const i=S.indents.find(x=>x.id===d.id);if(i) confirmBox({title:'Delete demand '+i.no+'?',body:`<p>${esc(projName(i.projectId))} · ${(i.lines||[]).length} item${(i.lines||[]).length===1?'':'s'} · raised ${fd(i.date)}. Nothing on it is ordered yet. It is removed for good.</p>`,note:'Reason',noteVal:'',yes:'Delete demand',danger:true,onYes:async mm=>{if(await run(()=>api('/api/demand/delete',{id:i.id,reason:String((mm&&mm.noteVal)||'').trim()}),i.no+' deleted')!==false){closeModal();go('demands')}}})};
Object.assign(ACT_PERM,{cuClose:['po_approve','po_issue'],cuBought:['po_approve','po_issue'],cuDel:['po_approve','po_issue'],cuCloseSave:['po_approve','po_issue'],cuBoughtSave:['po_approve','po_issue']});

/* ---------- site: accept material bought by HQ ---------- */
{const prev=dispCard;dispCard=function(d,ctx){let h=prev.apply(this,arguments);if(!d.closeBuy||d.status!=='in_transit'||ui.role!=='site'||isViewer()) return h;
  h=h.replace(`<button class="btn primary" data-act="receiveDispatch" data-id="${d.id}">${icon('check')} Confirm receipt</button>`,
    `<span class="small muted" style="flex-basis:100%">Bought by HQ from ${esc(d.vendorName||'the vendor')} (${esc(d.poNo||'')}). Is this material new, or is it already in your store (entered earlier as initial stock)?</span><button class="btn primary" data-act="cuAccept" data-id="${d.id}">${icon('check')} New — add to store</button><button class="btn" data-act="cuAccept" data-id="${d.id}" data-already="1">Already in my store</button>`);
  return h}}
A.cuAccept=d=>{const x=S.dispatches.find(y=>y.id===d.id);if(!x) return;const al=!!d.already;
  confirmBox({title:al?'Already in your store?':'Add to your store?',body:`<p class="small">${(x.lines||[]).map(l=>`${esc(l.desc)} <b>${fq(num(l.qty))}</b> ${esc(l.unit||'')}`).join(' · ')}</p><p>${al?'It is accepted but <b>not added</b> to your stock again, because it is already there (entered as initial stock).':'It is added to your store stock.'}</p>`,note:'Note (optional)',noteVal:'',yes:al?'Accept — already in store':'Accept — add to store',
    onYes:async mm=>{if(await run(()=>api('/api/demand/accept',{id:x.id,already:al,note:String((mm&&mm.noteVal)||'').trim()}),'Accepted')!==false) closeModal()}})};
{const prev=alerts;alerts=function(){const o=prev();if(ui.role!=='site') return o;const p=siteProject();const L=S.dispatches.filter(x=>x.closeBuy&&x.status==='in_transit'&&x.projectId===p);if(L.length) o.push({tone:'amber',i:'truck',t:`${L.length} deliver${L.length>1?'ies':'y'} bought by HQ — accept ${L.length>1?'them':'it'}`,s:L.map(x=>(x.vendorName||'')+' · '+(x.poNo||'')).join(' · '),v:'s_incoming'});return o}}

/* ---------- a demand shows only what is still to come; done items fold away; remove a left-out item (9.80.1) ---------- */
const lineDone=(i,l)=>{const st=lineInfo(i,l).st;return st==='delivered'||st==='rejected'};
const indOpenLines=i=>(i.lines||[]).filter(l=>!lineDone(i,l));
{const prev=lineCard;lineCard=function(i,l){if((ui.view==='indent'||ui.view==='s_indent')&&!ui.f.showDone&&indOpenLines(i).length&&lineDone(i,l)) return '';let h=prev.apply(this,arguments);
  if(ui.view==='indent'&&ui.role==='hq'&&!isViewer()&&!i.cancelled&&!lineDone(i,l)&&(isAdm()||can('po_approve')||can('po_issue')||can('demands_approve'))&&h){const btn=`<button class="btn sm ghost danger" data-act="cuRmLine" data-id="${i.id}" data-l="${l.id}">${icon('trash')} Remove item</button>`;
    if(h.includes('<div class="line-acts">')) h=h.replace('<div class="line-acts">','<div class="line-acts">'+btn);
    else{const k=h.indexOf('</div>',h.indexOf('class="line'));const b=`<div class="line-acts">${btn}</div>`;const j=h.lastIndexOf('</div>');h=j>0?h.slice(0,j)+b+h.slice(j):h+b}}
  return h}}
{const prev=vIndent;vIndent=function(){let h=prev.apply(this,arguments);const i=S.indents.find(x=>x.id===ui.param);if(!i) return h;const L=i.lines||[];const open=indOpenLines(i).length,done=L.length-open;
  if(open&&done) h=h.replace(new RegExp('<h2>Items</h2><span class="sub">'+L.length+' lines</span>'),`<h2>Items</h2><span class="sub">${open} still to come · ${done} done${ui.f.showDone?'':' (hidden)'}</span><div class="acts"><button class="btn sm" data-act="cuShowDone">${ui.f.showDone?'Hide done items':'Show done items ('+done+')'}</button></div>`);
  return h}}
A.cuShowDone=()=>{ui.f.showDone=!ui.f.showDone;render()};
A.cuRmLine=d=>{const i=S.indents.find(x=>x.id===d.id);const l=i&&(i.lines||[]).find(y=>y.id===d.l);if(!l) return;const busy=cuBusy(l);const s=lineInfo(i,l);
  confirmBox({title:'Remove '+l.desc+'?',body:`<p>${esc(i.no)} · ${fq(needQty(l))} ${esc(l.unit||'')} · <span class="chip ${s.tone} plain">${esc(s.label)}</span></p>${busy?`<p class="small t-red">It is already on ${esc(l.poNo||l.rfqNo||'an order / transfer')}. It is closed on this demand as removed; the ${l.poNo?'PO':'order'} itself is not changed — short-close that ${l.poNo?'PO':'order'} separately if the vendor will not supply it.</p>`:'<p class="small">Nothing is ordered for it yet; it is deleted from the demand.</p>'}`,note:'Why is it removed? *',noteVal:'',yes:'Remove item',danger:true,
    onYes:async mm=>{const r=String((mm&&mm.noteVal)||'').trim();if(!r) return toast('Write why the item is removed.','err');if(await run(()=>api('/api/demand/removeline',{id:i.id,lineId:l.id,reason:r}),l.desc+' removed')!==false) closeModal()}})};
Object.assign(ACT_PERM,{cuRmLine:['po_approve','po_issue','demands_approve']});
