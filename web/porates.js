'use strict';
/* Rate as per bill (9.37.0).
   A direct order can go to the dealer without rates. Its PO lines are "rate open".
   When the material is received — inward at the HQ store or direct receipt at site —
   the rate and GST are entered from the dealer's bill, and the server sets them on the
   PO. The PO total, the vendor ledger and the stock values follow by themselves.
   HQ can also enter them later from the PO page. */
const prOpen=po=>((po&&po.lines)||[]).filter(l=>l.rateOpen);
const prHq=()=>ui.role==='hq'&&(isAdm()||can('po_issue')||can('compare_approve')||can('store'));
function prLineGst(l){if(ui.role!=='hq') return '';return l.gst!=null&&l.gst!==''?String(l.gst):String(typeof itemGst==='function'?(itemGst(l.desc)??18):18)}
function prInit(d,lines){if(!d.pr) d.pr={rate:{},gst:{},bu:{},bq:{},later:false};d.pr.bu=d.pr.bu||{};d.pr.bq=d.pr.bq||{};for(const l of lines){if(d.pr.gst[l.key]==null) d.pr.gst[l.key]=prLineGst(l);if(!d.pr.bu[l.key]) d.pr.bu[l.key]=l.unit}return d.pr}
// 9.46.1: the bill may be in another unit (pipe ordered in Mtr, billed in Kg / MT). The rate is entered per
// bill unit with the billed quantity; the rate per ordered unit = rate × billed qty ÷ ordered qty.
const PR_UNITS=['Kg','MT','Tonne','Mtr','RMT','Nos','Length','Set','Bag','Cum','Sqm','Ltr','Box','Roll','Pair','Quintal'];
function prConv(l,pr,q){const bu=String((pr.bu||{})[l.key]||l.unit).trim();if(!bu||bu.toLowerCase()===String(l.unit).toLowerCase()) return {same:true,f:1,bu:l.unit};const bq=num((pr.bq||{})[l.key]);return {same:false,bu,bq,f:q>0&&bq>0?bq/q:0}}
function prRateUnit(l,pr,q){const c=prConv(l,pr,q);const r=num(pr.rate[l.key]);return c.same?r:(c.f>0?r*c.f:0)}
function prTable(lines,pr,qtyOf,showExp){return `<datalist id="pr-units">${PR_UNITS.map(u=>`<option value="${u}">`).join('')}</datalist><div class="tw"><table class="t pr-t"><thead><tr><th>Item</th><th class="num">Qty</th><th>Bill unit</th><th class="num">Rate as per bill (₹, excl. GST)</th><th class="num">GST %</th><th class="num">Value incl. GST</th></tr></thead><tbody>${lines.map(l=>{const q=qtyOf(l);const c=prConv(l,pr,q);const ru=prRateUnit(l,pr,q);const v=q*ru*(1+num(pr.gst[l.key])/100);const sk=l.key;
  return `<tr><td><b>${esc(l.desc)}</b> <small>${esc(l.spec||'')}</small>${showExp&&l.expRate?`<small class="block muted">expected ~₹${fq(l.expRate)} / ${esc(l.unit)}</small>`:''}</td><td class="num mono">${fq(q)} ${esc(l.unit)}</td>
   <td><input class="inp sm" style="width:92px" list="pr-units" data-bind="modal.d.pr.bu.${sk}" data-rerender="1" value="${esc(c.bu)}" aria-label="Unit on the bill for ${esc(l.desc)}" title="The unit the dealer's bill is in (e.g. Kg, MT)">
     ${c.same?'':`<div class="pr-conv"><small>Billed qty</small><input class="inp sm num" style="width:92px" inputmode="decimal" data-bind="modal.d.pr.bq.${sk}" data-rerender="1" value="${esc((pr.bq||{})[sk]||'')}" placeholder="${esc(c.bu)}" aria-label="Billed quantity in ${esc(c.bu)}"><small class="muted">${c.f>0?`1 ${esc(l.unit)} = ${fq(Math.round(c.f*10000)/10000)} ${esc(c.bu)}`:`for ${fq(q)} ${esc(l.unit)}`}</small></div>`}</td>
   <td class="num"><input class="inp sm num" style="max-width:130px" inputmode="decimal" data-bind="modal.d.pr.rate.${sk}" data-rerender="1" value="${esc(pr.rate[sk]||'')}" aria-label="Rate of ${esc(l.desc)}"><small class="block muted">per ${esc(c.bu)}${!c.same&&ru>0?` = ₹${fq(Math.round(ru*100)/100)} / ${esc(l.unit)}`:''}</small></td>
   <td class="num"><input class="inp sm num" style="max-width:70px" inputmode="decimal" data-bind="modal.d.pr.gst.${sk}" data-rerender="1" value="${esc(pr.gst[sk]??'')}" aria-label="GST of ${esc(l.desc)}"></td>
   <td class="num mono">${v>0?money(Math.round(v*100)/100):'—'}</td></tr>`}).join('')}</tbody></table></div>`}
function prBlock(po,lines,d,qtyOf){const pr=prInit(d,lines);
  return `<div class="pr-box"><div class="step-h"><span>₹</span><b>Rates from the dealer's bill</b> <span class="req">${pr.later?'later':'required'}</span></div>
   <p class="small muted">${esc(po.no)} was ordered <b>without rates (as per bill)</b>. Enter the rate and GST printed on the dealer's bill. The PO, the vendor ledger and the stock value are updated by themselves.</p>
   ${pr.later?'':prTable(lines,pr,qtyOf,ui.role==='hq')}
   <label class="check small"><input type="checkbox" data-bind="modal.d.pr.later" data-rerender="1" ${pr.later?'checked':''}> The bill has no rate / not with me — HQ will enter the rate later</label></div>`}
function prCheck(lines,pr,qtyOf){if(pr.later) return true;for(const l of lines){const q=qtyOf(l);if(!(q>0)) continue;if(!(num(pr.rate[l.key])>0)){toast('Enter the rate of '+l.desc+' from the bill (or tick "HQ will enter the rate later").','err');return false}
  const c=prConv(l,pr,q);if(!c.same&&!(c.f>0)){toast(`Enter the billed quantity of ${l.desc} in ${c.bu} (as on the bill), or set the bill unit back to ${l.unit}.`,'err');return false}
  const g=num(pr.gst[l.key]);if(String(pr.gst[l.key]??'').trim()===''||!(g>=0&&g<=100)){toast('GST % of '+l.desc+' must be 0 to 100.','err');return false}}return true}
function prBody(lines,pr,qtyOf){const o={};for(const l of lines){const q=qtyOf(l);if(!(q>0&&num(pr.rate[l.key])>0)) continue;const c=prConv(l,pr,q);const ru=prRateUnit(l,pr,q);if(!(ru>0)) continue;
  o[l.key]={rate:Math.round(ru*10000)/10000,gst:num(pr.gst[l.key]),...(c.same?{}:{billUnit:c.bu,billRate:num(pr.rate[l.key]),billQty:c.bq,billFactor:Math.round(c.f*1e6)/1e6})}}return o}
async function prSend(po,rates,from){if(!Object.keys(rates).length) return;try{const r=await api('/api/po/rates',{po:po.id,rates,from});toast(`Rates from the bill set on ${po.no} — ledger and stock values updated.`)}catch(e){toast('Rates not saved: '+(e.message||e)+'. HQ can enter them on the PO.','err')}}

// which lines of a receipt window are rate-open, and their quantity in it
function prGrnCtx(m){const po=S.pos.find(p=>p.id===m.poId);const ls=prOpen(po);return ls.length?{po,lines:ls,qty:l=>num((m.d.recv||{})[l.key]),from:'Inward at HQ store'}:null}
// a site cannot see the PO: the delivery's own lines say which items wait for their rate
function prRecCtx(m){const x=S.dispatches.find(y=>y.id===m.id);if(!x||x.type!=='direct') return null;const po=S.pos.find(p=>p.id===x.poId)||{id:x.poId,no:x.poNo,lines:[]};
  const ls=[];for(const dl of x.lines||[]) if(dl.rateOpen&&!ls.some(l=>l.key===dl.poKey)){const pl=(po.lines||[]).find(l=>l.key===dl.poKey);if(pl&&!pl.rateOpen) continue;ls.push(pl||{key:dl.poKey,desc:dl.desc,spec:dl.spec,unit:dl.unit,gst:typeof itemGst==='function'?itemGst(dl.desc):''})}if(!ls.length) return null;
  return {po,lines:ls,qty:l=>{let q=0;(x.lines||[]).forEach((dl,i)=>{if(dl.poKey===l.key) q+=num((m.d.recv||{})[i])});return q},from:'Received at '+projName(x.projectId)+' ('+x.no+')'}}
const prCtx=m=>m&&m.type==='grn'?prGrnCtx(m):m&&m.type==='receive'?prRecCtx(m):null;
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;const c=prCtx(m);let h=prev.apply(this,arguments);
  if(c){const blk=prBlock(c.po,c.lines,m.d,c.qty);const i=h.indexOf('<div class="step-h">');h=i>=0?h.slice(0,i)+blk+h.slice(i):h}return h}}
for(const [fn] of [['saveGrn'],['saveReceipt']]){const prev=A[fn];A[fn]=async function(){const m=ui.modal;const c=prCtx(m);
  if(c&&!prCheck(c.lines,m.d.pr||{rate:{},gst:{}},c.qty)) return;const body=c&&!(m.d.pr||{}).later?prBody(c.lines,m.d.pr,c.qty):null;
  await prev.apply(this,arguments);if(c&&ui.modal!==m&&body) await prSend(c.po,body,c.from)}}

// PO page: what is still waiting for its rate; HQ can enter it
A.prEnter=d=>{const po=S.pos.find(p=>p.id===d.id);if(!po) return;const ls=prOpen(po);if(!ls.length) return toast('No item of this PO is waiting for its rate.','err');const m={type:'prRates',poId:po.id,d:{}};prInit(m.d,ls);openModal(m)};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='prRates') return prev.apply(this,arguments);const busy=ui.busy?'disabled':'';const po=S.pos.find(p=>p.id===m.poId);const ls=prOpen(po);const pr=m.d.pr;
  return wrap(`₹ Rates from the bill · ${esc(po.no)}`,`<p class="small muted">${esc(po.vendorName)} — items ordered <b>as per bill</b>. Enter the rate and GST from the dealer's bill. The PO, the vendor ledger and the stock values are updated by themselves.</p>${prTable(ls,pr,l=>num(l.qty),true)}`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="prSave" ${busy}>${icon('check')} Save rates</button>`,'wide')}}
A.prSave=async()=>{const m=ui.modal;const po=S.pos.find(p=>p.id===m.poId);const ls=prOpen(po);const pr=m.d.pr;const filled=ls.filter(l=>String(pr.rate[l.key]||'').trim()!=='');
  if(!filled.length) return toast('Enter at least one rate.','err');if(!prCheck(filled,pr,l=>num(l.qty))) return;
  const ok=await run(()=>api('/api/po/rates',{po:po.id,rates:prBody(filled,pr,l=>num(l.qty)),from:'Entered on the PO'}),'Rates saved — PO, vendor ledger and stock values updated');if(ok!==false&&ok!==undefined) closeModal()};
Object.assign(ACT_PERM,{prEnter:['po_issue','compare_approve','store'],prSave:['po_issue','compare_approve','store']});
{const prev=vPo;vPo=function(){const h=prev.apply(this,arguments);const po=S.pos.find(x=>x.id===ui.param);const ls=prOpen(po);if(!po||!ls.length||po.status==='cancelled') return h;
  return `<div class="notice warn pr-note">${icon('alert')}<span><b>Rate as per bill</b> — ${ls.length} item${ls.length===1?'':'s'} waiting for the rate from the dealer's bill: ${ls.map(l=>esc(l.desc)).join(', ')}. It is entered when the material is received${ui.role==='hq'?', or here':''}.</span>${prHq()?`<button class="btn sm primary" data-act="prEnter" data-id="${esc(po.id)}">Enter rates from bill</button>`:''}</div>`+h}}
