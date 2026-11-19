/* Value of stock already in a store (9.15.0).
   For stock that is already on the register (HQ store or a site), the value per unit can be
   entered or changed at any time: Stock value on the stock register, or Add value on an item.
   Amount = value per unit × quantity available. The latest value entered for a store and item
   values its whole balance, before the latest PO rate or the existing-stock rate. Entering 0
   goes back to that automatic value. HQ people who may see rates enter it for any store of
   their sites; at site the project manager enters it for his site. The server checks the same
   (stockval.go, perms.go). */

S.stockvals=[];
const svSee=()=>ui.role==='hq'?seeRates():!isSK();
const svCan=()=>ui.role==='hq'?(seeRates()&&(can('store')||can('sitestock_edit'))):(!ui.preview&&isPM());
const svLoc=loc=>loc==='hq'?'HQ store':projLabel(loc);
Object.assign(ACT_PERM,{svOpen:'rates_view',svSave:'rates_view'});

// collection kept with the others
{const prev=rebuild;rebuild=function(){S.stockvals=Object.entries(store.cols.stockvals||{}).map(([id,d])=>Object.assign({},d,{id}));return prev.apply(this,arguments)}}

// the entered value comes first, then the latest PO rate, then the existing-stock rate
{const prev=derive;derive=function(){prev.apply(this,arguments);const d=D;d.sval={};
  for(const v of S.stockvals||[]){if(!v.itemKey) continue;const loc=v.projectId||'hq';const m=d.sval[loc]||(d.sval[loc]={});const o=m[v.itemKey];if(!o||(v.at||0)>=(o.at||0)) m[v.itemKey]=v}
  d.rateAt=(loc,k)=>{const v=(d.sval[loc]||{})[k];return v&&num(v.rate)>0?num(v.rate):d.rateOf(k)};
  for(const p in d.site) for(const k in d.site[p]){const r=d.site[p][k];r.value=r.bal>0?r.bal*d.rateAt(p,k):0}
  for(const p in d.sst) for(const s in d.sst[p]) for(const k in d.sst[p][s]){const r=d.sst[p][s][k];r.value=r.bal>0?r.bal*d.rateAt(p,k):0}}}
{const prev=storeLedger;storeLedger=function(){const L=prev.apply(this,arguments);for(const k in L){const r=L[k];r.value=r.bal>0?r.bal*D.rateAt('hq',k):0}return L}}

function svInfo(loc,k){const v=(D.sval[loc]||{})[k];
  if(v&&num(v.rate)>0) return {rate:num(v.rate),src:'set',v,label:(v.basis==='approx'?'Approx. value':'Value')+' entered'+(v.byName?' by '+v.byName:'')+(v.at?' · '+fd(msDate(v.at)):'')};
  if(D.rate[k]) return {rate:D.rate[k].rate,src:'po',label:'Latest PO rate incl. GST'};
  if(D.orate[k]) return {rate:D.orate[k],src:'os',label:'Rate given with existing stock'};
  return {rate:0,src:'',label:'No value yet'}}
const svSrcShort={set:'entered',po:'PO rate',os:'existing stock',approx:'approx.'};

// Rate and Value cells of a stock register row
function svCells(loc,r){const i=svInfo(loc,r.itemKey);const can=svCan()&&r.bal>1e-9;
  const rate=i.rate?`<span class="mono">${money(i.rate)}</span><small class="muted block" title="${esc(i.label)}">${i.src==='set'&&i.v.basis==='approx'?'approx.':svSrcShort[i.src]}${can?` · <button class="linkish" data-act="svOpen" data-l="${esc(loc)}" data-k="${esc(r.itemKey)}">change</button>`:''}</small>`
    :(can?`<button class="btn sm" data-act="svOpen" data-l="${esc(loc)}" data-k="${esc(r.itemKey)}">${icon('plus')} Add value</button>`:'<span class="muted">—</span>');
  return `<td class="num nowrap">${rate}</td><td class="num mono">${r.value?money0(r.value):'<span class="muted">—</span>'}</td>`}

function svRows(loc){const src=loc==='hq'?Object.values(storeLedger()):Object.values(D.site[loc]||{});
  return src.filter(r=>r.bal>1e-9).sort((a,b)=>String(a.desc).localeCompare(b.desc))}

A.svOpen=d=>{const loc=d.l||(ui.role==='site'?siteProject():'hq');if(!svCan()) return toast(ui.role==='site'?'Only the project manager enters the value of stock at site.':'You need the right to see rates and to work in the store or site stock.','err');
  const rows=svRows(loc);if(!rows.length) return toast('There is no stock with a balance in '+svLoc(loc)+'.','err');
  const list=rows.map(r=>{const i=svInfo(loc,r.itemKey);return {k:r.itemKey,desc:r.desc,spec:r.spec||'',unit:r.unit,cat:r.cat,bal:r.bal,cur:i.rate,src:i.src,label:i.label,rate:d.k?(i.rate?String(Math.round(i.rate*100)/100):''):''}});
  const noVal=list.filter(x=>!x.cur).length;
  openModal({type:'svSet',loc,only:d.k||'',f:d.k?'all':(noVal?'none':'all'),q:'',basis:'actual',list})};
A.svF=d=>{ui.modal.f=d.val;render()};
A.svBasis=d=>{ui.modal.basis=d.val;render()};
A.svCopy=()=>{const m=ui.modal;for(const x of m.list) if(x.rate===''&&x.cur) x.rate=String(Math.round(x.cur*100)/100);render()};

function svModal(m,busy){
  const q=norm(m.q||'');const shown=m.list.map((x,i)=>[x,i]).filter(([x])=>(!m.only||x.k===m.only)&&(m.f!=='none'||!x.cur)&&(!q||norm(x.desc+' '+x.spec).includes(q)));
  const newRate=x=>String(x.rate).trim()===''?null:num(x.rate);
  const useRate=x=>{const n=newRate(x);return n!=null&&n>0?n:(n===0?0:x.cur)};
  const total=sum(m.list,x=>x.bal*useRate(x));const changed=m.list.filter(x=>newRate(x)!=null&&Math.round(newRate(x)*100)!==Math.round(x.cur*100)).length;
  const noVal=m.list.filter(x=>!useRate(x)).length;
  return wrap((m.only?'Value of stock':'Stock value')+' · '+esc(svLoc(m.loc)),`
   <p class="small muted">Enter the <b>value per unit</b> of material already in the ${m.loc==='hq'?'HQ store':'site store'}. Amount = value per unit × quantity available. It values this stock from now on, before the PO rate. Leave a line empty to keep its present value; enter 0 to go back to the PO / existing-stock rate.</p>
   <div class="toolbar">${m.only?'':seg('svf',[['none','Without value ('+m.list.filter(x=>!x.cur).length+')'],['all','All items ('+m.list.length+')']],m.f,'svF')}
     ${m.only?'':`<div class="search-inp">${icon('search')}<input class="inp sm" id="f-modal-q" placeholder="Search item" data-bind="modal.q" data-rerender="1" value="${esc(m.q||'')}"></div>`}
     <span class="spacer"></span><label class="small">Value is</label>${seg('svb',[['actual','Actual (from bills)'],['approx','Approximate']],m.basis,'svBasis')}</div>
   ${shown.length?`<div class="tw"><table class="t sv-t"><thead><tr><th>Item</th><th class="num">Available</th><th class="num">Present value / unit</th><th class="num">Value per unit (₹)</th><th class="num">Amount (₹)</th></tr></thead><tbody>
   ${shown.map(([x,i])=>{const r=useRate(x);return `<tr><td><div class="who">${thumb({category:x.cat,desc:x.desc},'sm')}<span><b>${esc(x.desc)}</b><small class="spec-block">${esc(x.spec)}</small></span></div></td>
     <td class="num mono nowrap"><b>${fq(x.bal)}</b> <small class="muted">${esc(x.unit)}</small></td>
     <td class="num nowrap">${x.cur?`<span class="mono">${money(x.cur)}</span><small class="muted block">${esc(x.label)}</small>`:'<span class="chip amber plain">no value</span>'}</td>
     <td class="num">${inp('modal.list.'+i+'.rate',x.rate,`inputmode="decimal" class="num" style="width:110px" data-rerender="1" placeholder="per ${esc(x.unit)}"`)}</td>
     <td class="num mono nowrap">${r?money(x.bal*r):'<span class="muted">—</span>'}</td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty sm"><p>${m.f==='none'?'Every item already has a value. Choose “All items” to change one.':'No item matches.'}</p></div>`}
   <div class="row">${m.only?'':`<button type="button" class="btn sm ghost" data-act="svCopy" title="Fill empty lines with the present value, to change it">Fill present values</button>`}<span class="spacer"></span><b>${m.only?'':'Stock value of '+esc(svLoc(m.loc))+': '}${money(m.only?sum(m.list.filter(x=>x.k===m.only),x=>x.bal*useRate(x)):total)}${m.basis==='approx'&&changed?' (partly approx.)':''}</b></div>
   ${!m.only&&noVal?`<p class="small t-amber">${noVal} item${noVal===1?' has':'s have'} no value yet.</p>`:''}`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="svSave" ${busy} ${changed?'':'disabled'}>${icon('check')} Save value${changed>1?'s of '+changed+' items':''}</button>`,'wide')}

A.svSave=async()=>{const m=ui.modal;if(!m||m.type!=='svSet') return;
  const ch=m.list.filter(x=>String(x.rate).trim()!=='');
  for(const x of ch){const n=num(x.rate);if(!(n>=0)||!isFinite(n)||!/^\s*[\d,]*\.?\d*\s*$/.test(String(x.rate))) return toast('Enter the value per unit of '+x.desc+' as a number.','err')}
  const todo=ch.filter(x=>Math.round(num(x.rate)*100)!==Math.round(x.cur*100));if(!todo.length) return toast('Nothing changed.','err');
  const now=Date.now(),me=(ui.me&&ui.me.name)||'';
  const ok=await run(async()=>{let n=0;for(const x of todo){const rate=Math.round(num(x.rate)*100)/100;
      await setDoc('stockvals',newId(),{projectId:m.loc==='hq'?'':m.loc,itemKey:x.k,desc:x.desc,spec:x.spec,unit:x.unit,rate,basis:m.basis,qty:x.bal,value:Math.round(rate*x.bal*100)/100,prev:Math.round(x.cur*100)/100,at:now+(n++),by:ui.uid||null,byName:me})}return n});
  if(ok){closeModal();toast(`Value saved for ${ok} item${ok===1?'':'s'} in ${svLoc(m.loc)}`)}};

{const prev=v6Modal;v6Modal=(m,busy)=>m.type==='svSet'?svModal(m,busy):prev(m,busy)}

// existing stock: lines without a value are pointed out once before saving
{const prev=A.saveOpenStock;A.saveOpenStock=async(...a)=>{const m=ui.modal;const d=m&&m.d;const vals=(ui.role==='hq'&&seeRates())||isSK()||isPM();
  if(d&&vals&&!d.noValOk){const miss=d.lines.filter(l=>String(l.desc).trim()&&num(l.qty)>0&&!(osRate(l)>0));
    if(miss.length){d.noValOk=true;d.missVal=miss.map(l=>l.desc);render();return toast(`${miss.length} item${miss.length===1?' has':'s have'} no rate or value. Enter it, or press Add again to add without value.`,'err')}}
  return prev(...a)}}
{const prev=openStockModal;openStockModal=(m,busy)=>{let h=prev(m,busy);const d=m.d;
  if(d.noValOk&&d.missVal&&d.missVal.length){const miss=d.lines.filter(l=>String(l.desc).trim()&&num(l.qty)>0&&!(osRate(l)>0));
    if(miss.length) h=h.replace('<div class="tw"><table class="t os-t">',`<div class="notice warn">${icon('alert')}<span><b>No value for:</b> ${esc(miss.slice(0,6).map(l=>l.desc).join(', '))}${miss.length>6?'…':''}. Enter the rate per unit or the total value, or press Add again to add without value. You can add the value later with <b>Stock value</b> on the stock register.</span></div><div class="tw"><table class="t os-t">`)}
  return h}}
