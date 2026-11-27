/* Converting a stock item (9.29.0).
   Administrators get "Convert" on each row of the HQ store and of site stock. It opens the item
   window (as in Find items) where the item can be clubbed into a group item as one of its sizes /
   types, renamed, or moved to another category — and every demand, PO, receipt, dispatch, gate
   pass, consumption, stock entry and stock value follows (server: items.go).
   When the unit changes, the administrator says how the units relate — 1 Nos = 6 Mtr — and the
   quantities are converted (×6) and the rates too (÷6), so the stock and its value stay right.
   "Only correct the unit name" keeps the numbers, for a unit chosen wrongly. */

Object.assign(ACT_PERM,{itemConv:'__admin'});
A.itemConv=d=>{A.itemFix({k:d.k});const m=ui.modal;if(m&&m.type==='itemFix'){m.conv=true;render()}};
// the button on the stock rows
const icBtn=k=>`<button class="btn sm ghost" data-act="itemConv" data-k="${esc(k)}" title="Club into a group item, change category or convert the unit (administrator)">${icon('layers','xs')} Convert</button>`;
{const prev=stockTable;stockTable=function(pid){const h=prev.apply(this,arguments);if(!isAdm()||ui.role!=='hq') return h;
  return h.replace(/(<button class="icon-btn sm" data-act="ledger" data-p="[^"]*" data-k="([^"]*)" title="History and minimum level")/g,(all,b,k)=>icBtn(k.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>'))+b)}}
{const prev=view;view=function(){const h=prev.apply(this,arguments);if(ui.role!=='hq'||ui.view!=='grn'||!isAdm()||(ui.tab.store||'stock')!=='stock') return h;
  return h.replace(/(<tr class="click" data-act="storeItem" data-k="([^"]*)">[\s\S]*?)<\/td><\/tr>/g,(all,row,k)=>row+icBtn(k.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>'))+'</td></tr>')}}

// how much of the item there is, to show what the conversion does
const icHq=k=>{try{const r=storeLedger()[k];return r?r.ent.reduce((a,e)=>a+num(e.inQ)-num(e.outQ),0):0}catch(e){return 0}};
function icStock(f){const k=itemKey(f.desc,f.spec,f.unit);const o=itemIndex().find(x=>x.key===k);const hq=icHq(k);if(!o&&!hq) return null;
  return {hq:hq||(o&&o.hq)||0,sites:o?o.sites:[],rate:D.rateOf?D.rateOf(k):0}}
const icFactor=d=>{const v=num(d.factor);return v>0?v:0};
function icConvBox(m){const d=m.d,f=m.from;if(d.unit===f.unit) return '';const mode=d.uMode||(isAdm()?'conv':'relabel');const fac=icFactor(d);
  if(!isAdm()) return `<div class="notice warn">${icon('alert')}<span>The unit is only relabelled from <b>${esc(f.unit)}</b> to <b>${esc(d.unit)}</b>; quantities are not converted. An administrator can convert quantities.</span></div>`;
  const st=f.catOnly?null:icStock(f);const r=x=>Math.round(x*1000)/1000;
  return `<div class="iv-box ic-box"><b>${icon('layers','xs')} The unit changes from ${esc(f.unit)} to ${esc(d.unit)}</b>
   ${seg('icmode',[['conv','Convert quantities and rates'],['relabel','Only correct the unit name']],mode,'icMode')}
   ${mode==='conv'?`<div class="row tight" style="margin-top:8px;align-items:center;gap:8px"><span>1 ${esc(f.unit)} =</span><input class="inp" style="width:110px" id="f-modal-d-factor" inputmode="decimal" data-bind="modal.d.factor" data-rerender="1" value="${esc(d.factor||'')}" placeholder="e.g. 6"><span>${esc(d.unit)}</span></div>
     ${fac?`<div class="small" style="margin-top:6px">${st?`HQ store: <b>${fq(st.hq)} ${esc(f.unit)}</b> → <b>${fq(r(st.hq*fac))} ${esc(d.unit)}</b>${st.sites.map(([p,b])=>` · ${esc(projCode(p))}: ${fq(b)} → <b>${fq(r(b*fac))}</b>`).join('')}<br>`:''}
       ${seeRates()&&st&&st.rate?`Last rate (with GST): ${money(st.rate)} per ${esc(f.unit)} → <b>${money(Math.round(st.rate/fac*100)/100)}</b> per ${esc(d.unit)}<br>`:''}
       <span class="muted">Every quantity (demands, orders, receipts, issues, stock, minimum level) is multiplied by ${fq(fac)} and every rate divided by ${fq(fac)}. Values stay the same.</span></div>`:'<small class="muted block">Type how many '+esc(d.unit)+' make one '+esc(f.unit)+'.</small>'}`
   :`<small class="muted block" style="margin-top:6px">The numbers stay as they are — use this when the unit was chosen wrongly (e.g. 25 was always metres).</small>`}</div>`}
A.icMode=d=>{ui.modal.d.uMode=d.val;render()};
// put the box in the item window in place of the old "only relabelled" warning; title for Convert
{const prev=v6Modal;v6Modal=function(m,busy){let h=prev.apply(this,arguments);if(!m||m.type!=='itemFix') return h;
  const box=icConvBox(m);h=h.replace(/<div class="notice warn">(?:(?!<div class="notice)[^])*?The unit is only relabelled from[^]*?<\/span><\/div>/,()=>box);
  if(m.conv) h=h.replace('>Edit item<','>Convert item<');return h}}
// saving: the factor goes with each correction
{const prev=A.saveItemFix;A.saveItemFix=async function(){const m=ui.modal,d=m.d,f=m.from;
  if(d.unit!==f.unit&&isAdm()&&(d.uMode||'conv')==='conv'){const fac=icFactor(d);if(!fac||fac===1) return toast(`Enter how many ${d.unit} make one ${f.unit}, or choose “Only correct the unit name”.`,'err');ui.icFactor={fac,from:f.unit}}
  else ui.icFactor=null;
  try{return await prev.apply(this,arguments)}finally{ui.icFactor=null}}}
{const prev=api;api=function(path,body){if(path==='/api/items/rename'&&ui.icFactor&&body&&body.from&&!body.dry&&body.from.unit===ui.icFactor.from&&body.to&&body.to.unit!==body.from.unit) body=Object.assign({},body,{factor:ui.icFactor.fac});return prev.apply(this,[path,body].concat([].slice.call(arguments,2)))}}
