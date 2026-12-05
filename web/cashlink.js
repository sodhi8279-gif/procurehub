/* Item in a demand already bought in cash (9.34.0).
   • On a demand line: "Bought in cash" — choose the cash purchase that bought it (the ones that
     have the same item come first), how much it bought, a note. The line leaves the procurement
     queue and shows "Bought in cash · CP/…"; if less was bought, the rest stays on the demand.
   • On a cash purchase: "Link to demand" — the open demand items of that site that match its
     items, to tick.
   HQ (demand approver, purchase manager, cash approver) or the site's project manager.
   Server: cashlink.go. */

const clCan=pid=>ui.role==='hq'?(isAdm()||['demands_approve','po_approve','cash_approve','cash_final'].some(can)):(!ui.preview&&!!ui.me&&(ui.me.siteHead||ui.me.siteRole==='pm')&&siteProject()===pid);
const clOpen=(i,l)=>!i.cancelled&&l.status!=='rejected'&&!l.pcRemoved&&!l.poId&&!l.rfqId&&!l.transferId&&!l.fromStock&&!(D.cashSrc&&D.cashSrc[i.id+'|'+l.id]);
const clNeed=l=>num(l.approvedQty??l.qty);
const clWords=s=>norm(s).split(' ').filter(w=>w.length>2);
function clMatch(l,cl){if(itemKey(l.desc,l.spec||'',l.unit)===itemKey(cl.desc,cl.spec||'',cl.unit)) return 3;if(norm(l.desc)===norm(cl.desc)) return 2;const a=clWords(l.desc),b=new Set(clWords(cl.desc));return a.some(w=>b.has(w))?1:0}
const clCashFor=pid=>(S.cashbuys||[]).filter(c=>c.status!=='rejected'&&c.status!=='draft'&&(c.location==='hq'||c.projectId===pid));

// demand line: "Bought in cash"
{const prev=lineCard;lineCard=function(i,l){const h=prev.apply(this,arguments);if(!clOpen(i,l)||!clCan(i.projectId)||(ui.role==='hq'&&ui.view==='indent')) return h;
  const buy=ui.role==='hq'&&!l.buyVia&&typeof bvLineOpen==='function'&&bvLineOpen(i,l)&&(can('demands_approve')||isAdm())&&!(typeof pcPending==='function'&&pcPending(i));
  return h+`<div class="cl-strip">${icon('cash','xs')} <span class="muted small">Cash:</span><span class="cl-btns"><button class="btn sm" data-act="clLine" data-i="${esc(i.id)}" data-l="${esc(l.id)}" title="It was already bought in cash — choose that cash purchase">${icon('check','xs')} Already bought in cash</button>${buy?`<button class="btn sm primary" data-act="clBuyNow" data-i="${esc(i.id)}" data-l="${esc(l.id)}" title="Approve it for cash purchase and go to the cash purchase">${icon('cash','xs')} Buy it in cash now</button>`:''}</span></div>`}}
// "Buy it in cash now": approve this item for cash purchase (the demand's Buy-in-cash step) and go on to the cash purchase
A.clBuyNow=d=>{const i=S.indents.find(x=>x.id===d.i);const l=i&&(i.lines||[]).find(x=>x.id===d.l);if(!l) return;const b=bvDraft(i);for(const k in b) if(b[k]) b[k].on=false;b[l.id]={on:true,qty:String(needQty(l))};A.buyVia({id:i.id,via:'cash'})};
Object.assign(ACT_PERM,{clBuyNow:['demands_approve']});
A.clLine=d=>{const i=S.indents.find(x=>x.id===d.i);const l=i&&(i.lines||[]).find(x=>x.id===d.l);if(!l) return;
  const cs=clCashFor(i.projectId).map(c=>({c,m:Math.max(0,...(c.lines||[]).map(x=>clMatch(l,x)))})).sort((a,b)=>b.m-a.m||String(b.c.date).localeCompare(String(a.c.date)));
  const best=cs[0]&&cs[0].m?cs[0]:null;const bl=best&&(best.c.lines||[]).find(x=>clMatch(l,x)===best.m);
  openModal({type:'clLink',i:i.id,l:l.id,d:{cash:best?best.c.id:'',qty:String(bl?Math.min(clNeed(l),num(bl.qty)):clNeed(l)),note:''}})};
function mClLink(m,busy){const i=S.indents.find(x=>x.id===m.i);const l=i&&(i.lines||[]).find(x=>x.id===m.l);if(!l) return '';const d=m.d;
  const cs=clCashFor(i.projectId).map(c=>({c,m:Math.max(0,...(c.lines||[]).map(x=>clMatch(l,x)))})).sort((a,b)=>b.m-a.m||String(b.c.date).localeCompare(String(a.c.date))).slice(0,40);
  return wrap(`${icon('cash')} Bought in cash — ${esc(l.desc)}`,`<p class="small muted">Demand <b>${esc(i.no)}</b> · ${esc(projLabel(i.projectId))} · asked <b>${fq(clNeed(l))} ${esc(l.unit)}</b>${l.spec?' · '+esc(l.spec):''}. Choose the cash purchase that bought it. The item then leaves the procurement queue.</p>
   ${cs.length?`<div class="cl-list">${cs.map(({c,m:mm})=>`<label class="cl-opt${d.cash===c.id?' on':''}"><input type="radio" name="cl-cash" value="${esc(c.id)}" data-act-change="clPick" ${d.cash===c.id?'checked':''}>
     <span><b>${esc(c.no)}</b> · ${fd(c.date)} · ${esc(c.shop||'')} · ${money(num(c.total))} ${mm>=2?'<span class="chip green plain">has this item</span>':mm===1?'<span class="chip plain">similar item</span>':''} ${cashChip(c.status)}
     <small class="block muted">${(c.lines||[]).map(x=>`${fq(x.qty)} ${esc(x.unit)} ${esc(x.desc)}${x.spec?' '+esc(x.spec):''}`).join(' · ')}</small></span></label>`).join('')}</div>`
     :`<div class="notice warn">${icon('alert')}<span>No cash purchase of this site is entered yet. Enter it first under <b>Cash purchases</b>, then come back and link it.</span></div>`}
   <div class="fields">${field('Quantity bought in cash','modal.d.qty',d.qty,'inputmode="decimal"')}${field('Note','modal.d.note',d.note,'placeholder="e.g. Needed urgently for the leak at Zone 3"')}</div>
   <p class="small muted">If less than ${fq(clNeed(l))} ${esc(l.unit)} was bought, the rest stays on the demand for the normal purchase.</p>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="clSave" ${busy} ${cs.length?'':'disabled'}>${icon('check')} Mark bought in cash</button>`,'wide')}
CH.clPick=el=>{ui.modal.d.cash=el.value;const m=ui.modal;const i=S.indents.find(x=>x.id===m.i);const l=i&&(i.lines||[]).find(x=>x.id===m.l);const c=S.cashbuys.find(x=>x.id===el.value);
  const cl=c&&l&&(c.lines||[]).find(x=>clMatch(l,x)>=2);if(cl) m.d.qty=String(Math.min(clNeed(l),num(cl.qty)));render()};
A.clSave=async()=>{const m=ui.modal,d=m.d;if(!d.cash) return toast('Choose the cash purchase.','err');const q=num(d.qty);if(!(q>0)) return toast('Enter the quantity bought.','err');
  if(await run(()=>api('/api/cash/link',{cash:d.cash,indent:m.i,line:m.l,qty:q,note:d.note||''}),'Marked bought in cash — removed from the procurement queue')) closeModal()};

// cash purchase: "Link to demand"
function clOpenLinesFor(c){const out=[];for(const i of S.indents){if(i.cancelled||(c.location==='site'&&i.projectId!==c.projectId)) continue;
  for(const l of i.lines||[]){if(!clOpen(i,l)) continue;const m=Math.max(0,...(c.lines||[]).map(x=>clMatch(l,x)));if(m) out.push({i,l,m})}}return out.sort((a,b)=>b.m-a.m)}
{const prev=cashCard;cashCard=function(c){const h=prev.apply(this,arguments);if(c.status==='rejected'||c.status==='draft') return h;const pid=c.projectId||'';if(!clCan(pid)&&!(ui.role==='hq'&&clCan(''))) return h;const n=clOpenLinesFor(c).length;
  const linked=(c.srcs||[]).length?`<span class="chip plain" title="Demand items bought by this cash purchase">${icon('clip','xs')} ${(c.srcs||[]).length} demand item${(c.srcs||[]).length===1?'':'s'}</span>`:'';
  return n||linked?h.replace('<div class="acts">',`<div class="acts">${linked}${n?`<button class="btn sm" data-act="clFromCash" data-id="${esc(c.id)}">${icon('clip','xs')} Link to demand (${n})</button>`:''}`):h}}
A.clFromCash=d=>{const c=S.cashbuys.find(x=>x.id===d.id);if(!c) return;openModal({type:'clFromCash',id:c.id,d:{tick:{},qty:{}}})};
function mClFromCash(m,busy){const c=S.cashbuys.find(x=>x.id===m.id);if(!c) return '';const rows=clOpenLinesFor(c);const d=m.d;
  return wrap(`${icon('clip')} Link ${esc(c.no)} to demand items`,`<p class="small muted">${esc(c.shop||'')} · ${fd(c.date)} · ${(c.lines||[]).map(x=>`${fq(x.qty)} ${esc(x.unit)} ${esc(x.desc)}`).join(' · ')}</p><p class="small">Tick the demand items this cash purchase bought. They leave the procurement queue; a smaller quantity leaves the rest on the demand.</p>
   ${rows.length?`<div class="tw"><table class="t"><thead><tr><th></th><th>Demand</th><th>Item</th><th class="num">Asked</th><th class="num">Bought in cash</th></tr></thead><tbody>${rows.map(({i,l,m:mm})=>{const k=i.id+'|'+l.id;return `<tr><td><input type="checkbox" data-act-change="clTick" data-k="${esc(k)}" ${d.tick[k]?'checked':''} aria-label="Link ${esc(l.desc)}"></td><td><b>${esc(i.no)}</b><small class="block muted">${esc(projCodeOnly(i.projectId)||'')} · ${fd(i.date)}</small></td>
     <td><b>${esc(l.desc)}</b> <small>${esc(l.spec||'')}</small> ${mm>=2?'<span class="chip green plain">same item</span>':'<span class="chip plain">similar</span>'}</td><td class="num mono">${fq(clNeed(l))} ${esc(l.unit)}</td><td class="num"><input class="inp sm num" style="max-width:110px" inputmode="decimal" data-bind="modal.d.qty.${esc(k)}" value="${esc(d.qty[k]??String(clNeed(l)))}" aria-label="Quantity bought of ${esc(l.desc)}"></td></tr>`}).join('')}</tbody></table></div>`:'<p class="muted">No open demand item of this site matches the items of this cash purchase.</p>'}`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="clSaveMany" ${busy}>${icon('check')} Link ticked items</button>`,'wide')}
CH.clTick=el=>{ui.modal.d.tick[el.dataset.k]=el.checked;render()};
A.clSaveMany=async()=>{const m=ui.modal,d=m.d;const ks=Object.keys(d.tick).filter(k=>d.tick[k]);if(!ks.length) return toast('Tick at least one demand item.','err');
  const ok=await run(async()=>{for(const k of ks){const [iid,lid]=k.split('|');const i=S.indents.find(x=>x.id===iid);const l=i&&(i.lines||[]).find(x=>x.id===lid);const q=num(d.qty[k]??clNeed(l||{}));await api('/api/cash/link',{cash:m.id,indent:iid,line:lid,qty:q,note:''})}return true},ks.length+' demand item'+(ks.length===1?'':'s')+' marked bought in cash');if(ok) closeModal()};

{const prev=modalHtml;modalHtml=function(){const m=ui.modal;const busy=ui.busy?'disabled':'';if(m&&m.type==='clLink') return mClLink(m,busy);if(m&&m.type==='clFromCash') return mClFromCash(m,busy);return prev.apply(this,arguments)}}
// the demand line shows who linked it
{const prev=lineCard;lineCard=function(i,l){const h=prev.apply(this,arguments);const b=l.boughtCash;return b?h+`<div class="cl-strip done">${icon('cash','xs')} <span class="small">Bought in cash · <b>${esc(b.no||'')}</b> — linked by ${esc(b.byName||'')} on ${fd(msDate(b.at))}${b.note?' · '+esc(b.note):''}</span></div>`:h}}

// 9.43.2: an item approved for cash / emergency can be taken back and bought another way
{const prev=lineCard;lineCard=function(i,l){const h=prev.apply(this,arguments);if(ui.role!=='hq'||!l.buyVia||i.cancelled||!(typeof bvCanMark==='function'&&bvCanMark())) return h;
  const cash=l.buyVia==='cash';const made=bvMade(i.id,l);const c=D.cashSrc&&D.cashSrc[i.id+'|'+l.id];
  return h+`<div class="cl-strip bv-undo">${icon(cash?'cash':'alert','xs')} <span class="small"><b>${cash?'Approved for cash purchase':'Approved for emergency purchase'}</b>${l.buyViaByName?' by '+esc(l.buyViaByName):''}${made?` — ${c?'cash purchase '+esc(c.no):'purchase'} already made against it`:''}</span>
    <span class="cl-btns">${made?`<small class="muted">To change, first take it off ${c?esc(c.no):'that purchase'}.</small>`:`<button class="btn sm" data-act="bvUndo" data-ind="${esc(i.id)}" data-line="${esc(l.id)}" title="Take back the ${cash?'cash':'emergency'} decision; then choose quotations &amp; PO, another dealer, cash or emergency again">${icon('x','xs')} Cancel ${cash?'cash':'emergency'} — choose another way</button>`}</span></div>`}}
