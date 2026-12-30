/* Direct order at agreed / last rates (9.35.0).
   Some items are bought from a fixed dealer at rates already settled (cement, steel, pipes…).
   • Agreed rates: on the vendor's page, "Agreed rates" — item, rate, GST, valid up to.
   • Procurement queue: select the lines → "Order direct (agreed / last rates)": choose the dealer;
     each line's rate comes from his agreed rate, else his last rate, else the last rate paid to
     anyone. Rates can be edited (a change of more than 5% needs a reason). Quantities can be changed
     site by site (9.86.3); a site set to 0 is left out and its demand stays in the queue. Saving makes a
     one-vendor comparative, awarded and approved, and the purchase order to that dealer at once —
     direct to site or to the HQ store. Who: comparative approver (or administrator). */

const RC_TOL=5;
const rcAgreed=(v,k)=>{const a=v&&v.agreed&&v.agreed[k];if(!a||!(num(a.rate)>0)) return null;if(a.upto&&a.upto<today()) return null;return a};
function rcLast(k,vname){try{const L=pcIndex().filter(x=>x.k===k);const mine=vname?L.find(x=>norm(x.vendor)===norm(vname)):null;return {mine:mine||null,any:L[0]||null}}catch(e){return {mine:null,any:null}}}
function rcBase(v,l){const k=itemKey(l.desc,l.spec,l.unit);const a=rcAgreed(v,k);if(a) return {rate:num(a.rate),gst:a.gst!=null&&a.gst!==''?num(a.gst):null,src:'Agreed rate'+(a.upto?' (valid to '+fd(a.upto)+')':'')};
  const L=rcLast(k,v&&v.name);if(L.mine) return {rate:L.mine.rate,gst:L.mine.gst,src:'His last rate · '+fd(msDate(L.mine.at))+' · '+(L.mine.no||'')};if(L.any) return {rate:L.any.rate,gst:L.any.gst,src:'Last rate paid (to '+L.any.vendor+') · '+fd(msDate(L.any.at))};return {rate:0,gst:null,src:'No rate on record — enter it'}}
const rcCan=()=>isAdm()||can('compare_approve');

// queue: the button next to Create RFQ
{const prev=view;view=function(){let h=prev.apply(this,arguments);if(ui.role!=='hq'||ui.view!=='queue'||!rcCan()) return h;
  return h.replace('<button class="btn primary" data-act="newRfq">',`<button class="btn" data-act="rcNew" title="Order straight from a dealer at agreed or last rates">${icon('bolt')} Order direct (agreed / last rates)</button><button class="btn primary" data-act="newRfq">`)}}
Object.assign(ACT_PERM,{rcNew:['compare_approve'],rcSave:['compare_approve'],rcRateMode:['compare_approve']});
A.rcNew=()=>{const keys=Object.keys(ui.sel).filter(k=>ui.sel[k]&&queueLines().some(x=>x.k===k));if(!keys.length) return toast('Select lines first.','err');const lines=buildRfqLines(keys);
  const score=v=>lines.reduce((s,l)=>s+(rcAgreed(v,itemKey(l.desc,l.spec,l.unit))?3:(rcLast(itemKey(l.desc,l.spec,l.unit),v.name).mine?1:0)),0);
  const vs=S.vendors.filter(v=>v.active!==false).map(v=>({v,s:score(v)})).sort((a,b)=>b.s-a.s||String(a.v.name).localeCompare(b.v.name));const best=vs[0]&&vs[0].s?vs[0].v.id:'';
  openModal({type:'rcOrder',d:{keys,lines,vendorId:best,rates:{},gst:{},base:{},q:Object.fromEntries(lines.map(l=>[l.key,Object.fromEntries(l.srcs.map((x,i)=>[i,String(x.qty)]))])),why:'',deliveryMode:'site',deliveryDays:'',payment:'',rateMode:'now'}});rcFill()};
A.rcRateMode=x=>{ui.modal.d.rateMode=x.val;render()};
function rcFill(){const m=ui.modal,d=m.d;const v=vend(d.vendorId);d.base={};for(const l of d.lines){const b=rcBase(v,l);d.base[l.key]=b;d.rates[l.key]=b.rate?String(b.rate):'';d.gst[l.key]=b.gst!=null?String(b.gst):String(typeof itemGst==='function'?(itemGst(l.desc)??18):18)}
  if(v){d.payment=d.payment||v.payment||'';}render()}
CH.rcVendor=el=>{ui.modal.d.vendorId=el.value;rcFill()};
A.rcMode=d=>{ui.modal.d.deliveryMode=d.val;render()};
const rcSq=(d,l,i)=>{const v=d.q&&d.q[l.key]&&d.q[l.key][i];return v==null||String(v).trim()===''?0:num(v)};
const rcQty=(d,l)=>l.srcs.reduce((t,x,i)=>t+rcSq(d,l,i),0);
function rcDiff(d,l){if(d.rateMode==='bill') return 0;const b=d.base&&d.base[l.key];const r=num(d.rates[l.key]);if(!b||!(b.rate>0)||!(r>0)) return 0;return Math.round((r-b.rate)/b.rate*1000)/10}
function mRcOrder(m,busy){const d=m.d;const v=vend(d.vendorId);const vals=S.vendors.filter(x=>x.active!==false).sort((a,b)=>String(a.name).localeCompare(b.name));
  let tot=0;const big=d.lines.some(l=>Math.abs(rcDiff(d,l))>RC_TOL);
  return wrap(`${icon('bolt')} Order direct from a dealer`,`<p class="small muted">${d.rateMode==='bill'?'The dealer supplies and bills at his rate; the rate is entered from his bill when the material is received.':`For items bought at rates already settled. The rates come from the dealer's <b>agreed rates</b>, else <b>his last rate</b>, else the last rate paid to anyone. Change the rate or the quantity if needed — a rate changed by more than ${RC_TOL}% needs a reason. Set a site's quantity to 0 to leave it out.`}</p>
   <div class="fields"><div class="f"><label for="rc-v">Dealer / vendor</label><select class="inp" id="rc-v" data-act-change="rcVendor"><option value="">— choose —</option>${vals.map(x=>{const n=d.lines.filter(l=>rcAgreed(x,itemKey(l.desc,l.spec,l.unit))).length;return `<option value="${x.id}" ${x.id===d.vendorId?'selected':''}>${esc(x.name)}${n?` — agreed rates for ${n} item${n===1?'':'s'}`:''}</option>`}).join('')}</select></div>
    <div class="f"><label>Delivery</label>${seg('rcmode',[['site','Direct to site'],['store','To HQ store']],d.deliveryMode,'rcMode')}</div><div class="f"><label>Rates</label>${seg('rcrate',[['now','Fix rates now'],['bill','As per bill (at receipt)']],d.rateMode||'now','rcRateMode')}</div>${field('Delivery in (days)','modal.d.deliveryDays',d.deliveryDays,'inputmode="numeric"')}${field('Payment terms','modal.d.payment',d.payment,'')}</div>
   ${v?`<div class="tw"><table class="t"><thead><tr><th>Item</th><th class="num">Qty (change if needed)</th><th>Rate from</th><th class="num">Rate (excl. GST)</th><th class="num">GST %</th><th class="num">Amount incl. GST</th></tr></thead><tbody>${d.lines.map(l=>{const b=d.base[l.key]||{};const df=rcDiff(d,l);const bill=d.rateMode==='bill';const amt=bill?0:rcQty(d,l)*num(d.rates[l.key])*(1+num(d.gst[l.key])/100);tot+=amt;
     return `<tr><td><b>${esc(l.desc)}</b> <small>${esc(l.spec||'')}</small></td><td class="num rc-q">${l.srcs.map((x,i)=>{const cq=rcSq(d,l,i);return `<div class="rc-qr">${l.srcs.length>1?`<small class="muted">${esc(projCodeOnly(x.projectId)||'')}</small> `:''}<input class="inp sm num" style="max-width:86px" inputmode="decimal" data-bind="modal.d.q.${l.key}.${i}" data-rerender="1" value="${esc(d.q[l.key][i]??'')}" aria-label="Quantity of ${esc(l.desc)}${l.srcs.length>1?' for '+esc(projCodeOnly(x.projectId)||''):''}"> <small>${esc(l.unit)}</small>${cq!==num(x.qty)?`<small class="block ${cq?'rc-big':'muted'}">demanded ${fq(x.qty)}${cq?'':' · left out'}</small>`:''}</div>`}).join('')}${l.srcs.length>1?`<small class="block"><b>${fq(rcQty(d,l))}</b> ${esc(l.unit)} in all</small>`:''}</td>
      <td><small class="${b.src&&b.src.startsWith('Agreed')?'rc-agreed':''}">${bill&&!b.rate?'—':esc(b.src||'')}${b.rate?` · ₹${fq(b.rate)}`:''}</small></td>
      <td class="num">${bill?`<span class="chip amber">As per bill</span>${b.rate?`<small class="block muted">expected ~₹${fq(b.rate)}</small>`:''}`:`<input class="inp sm num" style="max-width:120px" inputmode="decimal" data-bind="modal.d.rates.${l.key}" data-rerender="1" value="${esc(d.rates[l.key]||'')}" aria-label="Rate of ${esc(l.desc)}">${df?`<small class="block ${Math.abs(df)>RC_TOL?'rc-big':'muted'}">${df>0?'+':''}${df}%</small>`:''}`}</td>
      <td class="num"><input class="inp sm num" style="max-width:70px" inputmode="decimal" data-bind="modal.d.gst.${l.key}" data-rerender="1" value="${esc(d.gst[l.key]||'')}" aria-label="GST of ${esc(l.desc)}"></td><td class="num mono">${bill?'<small class="muted">from bill</small>':amt?money(Math.round(amt*100)/100):'—'}</td></tr>`}).join('')}</tbody>
     <tfoot><tr><th colspan="5">Total</th><th class="num">${d.rateMode==='bill'?'<small>As per bill</small>':money(Math.round(tot*100)/100)}</th></tr></tfoot></table></div>
     ${big?`<div class="f full"><label for="f-modal-d-why">Reason for changing a rate by more than ${RC_TOL}% *</label><input class="inp" id="f-modal-d-why" data-bind="modal.d.why" value="${esc(d.why||'')}" placeholder="e.g. New price list from 1 Dec"></div>`:''}`:'<p class="muted">Choose the dealer.</p>'}
   ${d.rateMode==='bill'?`<div class="notice info">${icon('help')}<span>The PO goes to the dealer <b>without rates</b> ("as per bill"). When the material is received — at the HQ store or at site — the rate and GST are entered from the dealer's bill. The PO, the vendor ledger and the stock values are then updated by themselves.</span></div>`:''}
   <p class="small muted">Saving makes comparative and purchase order to ${esc(v?v.name:'the dealer')} at once (approved by you), ${d.deliveryMode==='site'?'delivered direct to the site(s)':'delivered to the HQ store'}.</p>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="rcSave" ${busy} ${v?'':'disabled'}>${icon('check')} Make purchase order</button>`,'wide')}
A.rcSave=async()=>{const m=ui.modal,d=m.d;const v=vend(d.vendorId);if(!v) return toast('Choose the dealer.','err');
  const bill=d.rateMode==='bill';for(const l of d.lines){if(!bill&&!(num(d.rates[l.key])>0)) return toast('Enter the rate of '+l.desc+'.','err');const g=num(d.gst[l.key]);if(!(g>=0&&g<=100)) return toast('GST % of '+l.desc+' must be 0 to 100.','err')}
  if(d.lines.some(l=>Math.abs(rcDiff(d,l))>RC_TOL)&&!String(d.why||'').trim()) return toast(`Write why a rate was changed by more than ${RC_TOL}%.`,'err');
  const L2=[];for(const l of d.lines){const srcs=[];l.srcs.forEach((x,i)=>{const q=rcSq(d,l,i);if(q<0) return;if(q>0) srcs.push(Object.assign({},x,{qty:q},q!==num(x.qty)?{demQty:num(x.qty)}:{}))});
    if(l.srcs.some((x,i)=>rcSq(d,l,i)<0)) return toast('Quantity of '+l.desc+' cannot be below 0.','err');if(srcs.length) L2.push(Object.assign({},l,{qty:Math.round(sum(srcs,x=>x.qty)*1000)/1000,srcs}))}
  if(!L2.length) return toast('Enter the quantity of at least one item.','err');
  const rates={},gstRates={},award={},expRates={};for(const l of L2){rates[l.key]=bill?0:num(d.rates[l.key]);expRates[l.key]=num((d.base[l.key]||{}).rate);gstRates[l.key]=num(d.gst[l.key]);award[l.key]=v.id}
  const from=L2.map(l=>`${l.desc}: ${(d.base[l.key]||{}).src||''}${rcDiff(d,l)?' ('+(rcDiff(d,l)>0?'+':'')+rcDiff(d,l)+'%)':''}`).join('; ');
  const quote={rates,gstRates,gst:18,freight:0,charges:[],deliveryDays:d.deliveryDays?num(d.deliveryDays):'',payment:d.payment||v.payment||'',remarks:bill?'Direct order — rate as per bill':'Direct order at agreed / last rates'+(d.why?' — '+d.why:''),at:Date.now()};
  let created=null;const ok=await run(async()=>{const r=await createRfq({lines:L2,vendorIds:[v.id],dueDate:today(),deliveryMode:d.deliveryMode,notes:'Direct order — '+from},
      {direct:true,directNote:d.why||'',quotes:{[v.id]:quote},award,status:'approved',approvedAt:Date.now(),approvedBy:ui.uid||null,approvalNote:bill?'Direct order — rate as per bill at receipt':'Direct order at agreed / last rates'+(d.why?' — '+d.why:'')});
    created=await generatePOs({id:r.id,no:r.no,companyId:d.companyId||'',lines:L2,quotes:{[v.id]:quote},award,deliveryMode:d.deliveryMode,...(bill?{rateOpen:true,expRates}:{})});return created},'Purchase order made');
  if(ok){closeModal();ui.sel={};const po=created&&created[0];if(po){const p=S.pos.find(x=>x.no===po.no);toast(po.no+' to '+v.name+' made — send it to the dealer.');if(p) go('po',p.id);else render()}}};

// vendor page: agreed rates
function rcVendorCard(v){const ag=Object.entries(v.agreed||{});const ed=isAdm()||can('masters_vendors');
  return `<section class="card"><div class="card-h"><h2>${icon('bolt')} Agreed rates</h2><span class="sub">Rates settled with this dealer — used for direct orders from the procurement queue</span>${ed?`<button class="btn sm" style="margin-left:auto" data-act="rcAg" data-v="${v.id}">${icon('plus','xs')} Add / change</button>`:''}</div>
   ${ag.length?`<div class="tw"><table class="t"><thead><tr><th>Item</th><th class="num">Rate (excl. GST)</th><th class="num">GST %</th><th>Valid up to</th><th></th></tr></thead><tbody>${ag.sort((a,b)=>String(a[1].desc).localeCompare(b[1].desc)).map(([k,a])=>`<tr${a.upto&&a.upto<today()?' class="muted"':''}><td><b>${esc(a.desc)}</b> <small>${esc(a.spec||'')}</small></td><td class="num mono">₹${fq(a.rate)} / ${esc(a.unit)}</td><td class="num">${a.gst!=null&&a.gst!==''?fq(a.gst):'—'}</td><td>${a.upto?fd(a.upto)+(a.upto<today()?' (expired)':''):'—'}</td><td class="nowrap">${ed?`<button class="icon-btn sm" data-act="rcAg" data-v="${v.id}" data-k="${esc(k)}" title="Change" aria-label="Change">${icon('edit')}</button><button class="icon-btn sm danger" data-act="rcAgDel" data-v="${v.id}" data-k="${esc(k)}" title="Remove" aria-label="Remove">${icon('trash')}</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="card-b muted small">None yet. Add the items whose rate is settled with this dealer (e.g. cement OPC 53 at ₹350 a bag).</div>'}</section>`}
{const prev=vVendor;vVendor=function(){const h=prev.apply(this,arguments);const v=S.vendors.find(x=>x.id===ui.param);return v?h+rcVendorCard(v):h}}
A.rcAg=d=>{const v=vend(d.v);const a=d.k&&v.agreed?v.agreed[d.k]:null;openModal({type:'rcAg',v:d.v,k:d.k||'',d:a?Object.assign({},a,{rate:String(a.rate),gst:a.gst!=null?String(a.gst):''}):{desc:'',spec:'',unit:'',rate:'',gst:'',upto:''}})};
function mRcAg(m,busy){const d=m.d;const v=vend(m.v);const items=[...new Set(S.items?S.items.map(x=>x.desc):[])];
  return wrap(`${icon('bolt')} Agreed rate — ${esc(v.name)}`,`<div class="fields">${flF?'':''}<div class="f"><label for="rc-desc">Item *</label><input class="inp" id="rc-desc" list="rc-items" data-bind="modal.d.desc" value="${esc(d.desc)}"><datalist id="rc-items">${(D.items||S.items||[]).slice(0,800).map(x=>`<option value="${esc(x.desc)}">`).join('')}</datalist></div>
   ${field('Size / specification','modal.d.spec',d.spec,'')}${field('Unit *','modal.d.unit',d.unit,'placeholder="e.g. Bag, MT, Mtr"')}${field('Rate per unit, excl. GST (₹) *','modal.d.rate',d.rate,'inputmode="decimal"')}${field('GST %','modal.d.gst',d.gst,'inputmode="decimal"')}${field('Valid up to','modal.d.upto',d.upto,'type="date"')}</div>
   <p class="small muted">Use the same item name, size and unit as in demands, so the rate is found when ordering.</p>`,`<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="rcAgSave" ${busy}>${icon('check')} Save</button>`)}
A.rcAgSave=async()=>{const m=ui.modal,d=m.d;const desc=String(d.desc||'').trim(),unit=String(d.unit||'').trim();if(!desc||!unit) return toast('Enter the item and its unit.','err');if(!(num(d.rate)>0)) return toast('Enter the rate.','err');
  const it=typeof itemOf==='function'?itemOf(desc):null;if(it&&!String(d.unit).trim()) d.unit=it.unit;
  const k=itemKey(desc,String(d.spec||'').trim(),unit);const v=vend(m.v);const ag=Object.assign({},v.agreed||{});if(m.k&&m.k!==k) delete ag[m.k];
  ag[k]={desc,spec:String(d.spec||'').trim(),unit,rate:num(d.rate),gst:String(d.gst??'').trim()===''?'':num(d.gst),upto:d.upto||'',at:Date.now(),byName:(ui.me||{}).name||''};
  if(await run(()=>updDoc('vendors',v.id,{agreed:ag}),'Agreed rate saved')) closeModal()};
A.rcAgDel=d=>confirmBox({title:'Remove this agreed rate?',yes:'Remove',danger:true,onYes:async()=>{const v=vend(d.v);const ag=Object.assign({},v.agreed||{});delete ag[d.k];if(await run(()=>updDoc('vendors',v.id,{agreed:ag}),'Removed')) closeModal()}});
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;const busy=ui.busy?'disabled':'';if(m&&m.type==='rcOrder') return mRcOrder(m,busy);if(m&&m.type==='rcAg') return mRcAg(m,busy);return prev.apply(this,arguments)}}
