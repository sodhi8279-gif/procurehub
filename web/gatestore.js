'use strict';
/* Gate → store in one step, and issue for use (9.73.0).
   An inward gate entry waits for the store of its gate. The storekeeper presses Receive into store and
   the material is in stock at once (GRN at the HQ store — against the PO if the entry is against one —
   or stock entries in the site / factory store; a vendor delivery sent direct to a site is marked
   received; a cash purchase is already in stock). From the HQ store the storekeeper, or anyone with the
   store right, then issues material for use (HI/…); at a site the consumption report does that. */
S.hqissues=S.hqissues||[];
const gateIsHq=g=>!g.gate||g.gate==='HQ';
const gateRecvOk=g=>isAdm()||(gateIsHq(g)?can('store'):(can('store')||can('sitestock_edit'))&&(typeof inScopeC!=='function'||inScopeC(g.gate)));
/* entries ticked "Taken into store" before 9.73.0: the tick never put the material in stock (9.73.1) */
{const prev=gateStore;gateStore=function(g){const s=prev.apply(this,arguments);if(!s||!s.ok||!g.storeAt||g.recvInto||g.cashId) return s;
  const o=prev.call(this,Object.assign({},g,{storeAt:0}));if(o&&o.ok) return o;return {ok:false,legacy:true,ref:g.storeRef||'',by:g.storeByName||'',at:g.storeAt}}}
{const prev=gateState;gateState=function(g){if(g.status!=='cancelled'&&g.dir==='in'){const s=gateStore(g);if(s&&s.legacy) return {l:'Marked in store — not in stock',t:'amber'}}return prev.apply(this,arguments)}}
const gateLegacy=g=>g.dir==='in'&&g.status!=='cancelled'&&!!(gateStore(g)||{}).legacy;
const gateToRecv=()=>S.gate.filter(g=>g.dir==='in'&&g.status!=='cancelled'&&!(gateStore(g)||{}).ok&&gateRecvOk(g));
function gateRecvWhere(g){if(g.cashId) return 'It is a cash purchase — already counted in the store from the purchase. This marks it received.';
  if(gateIsHq(g)) return g.poId?`A goods receipt (GRN) against <b>${esc(g.poNo||'the PO')}</b> is made in the HQ store and the PO's received quantity goes up.`:'A goods receipt (GRN) is made and the material is in the HQ store stock.';
  return g.ddId?`The vendor delivery to ${esc(gateLabel(g.gate))} is marked received into its store.`:`The material goes into the stock of the ${esc(gateLabel(g.gate))} store.`}
A.gateRecv=d=>{const g=S.gate.find(x=>x.id===d.id);if(!g) return;const leg=gateLegacy(g);
  confirmBox({title:(leg?'Add to store stock · ':'Receive into store · ')+g.no,body:`${leg?`<div class="notice warn small">${icon('alert')}<span>This entry was ticked “Taken into store” on ${esc(fdt(g.storeAt))}${g.storeByName?' by '+esc(g.storeByName):''}, but that tick did not put the material in stock. <b>First check the store's stock:</b> if this material was already entered another way (Existing stock, a GRN, a receipt), do not add it again.</span></div>`:''}<p>${esc(g.party||'')} · ${(g.lines||[]).length} item${(g.lines||[]).length===1?'':'s'}:</p><ul class="small">${(g.lines||[]).map(l=>`<li><b>${fq(num(l.qty))} ${esc(l.unit||'')}</b> ${esc(l.desc)}${l.spec?' '+esc(l.spec):''}</li>`).join('')}</ul><p class="small">${gateRecvWhere(g)}</p><p class="small muted">If the quantity counted differs, the administrator corrects the gate entry first (Edit qty / date).</p>`,
    note:'Note (optional)',noteVal:'',yes:leg?'Add to store stock':'Receive into store',onYes:async mm=>{const note=mm&&mm.noteVal;
      const lines=(g.lines||[]).map(l=>({itemKey:itemKey(l.desc,l.spec||'',l.unit||'Nos'),cat:classify(l.desc,l.spec||'').cat}));
      let r=null;if(await run(async()=>{r=await api('/api/gate/receive',{id:g.id,lines,note:String(note||'').trim(),legacy:leg})},null)!==false&&r){toast(`${g.no} received into store${r.ref&&r.ref!==g.no?' · '+r.ref:''}`);ui.modal={type:'gateView',id:g.id};render()}}})};
{const prev=gateViewModal;gateViewModal=function(m){let h=prev.apply(this,arguments);const g=S.gate.find(x=>x.id===m.id);if(!g) return h;
  // the old "Taken into store" mark gives way to the real receipt
  h=h.replace(new RegExp(`<button class="btn primary" data-act="gateStoreIn" data-id="${g.id}">[\\s\\S]*?</button>`),'');
  const live=g.status!=='cancelled';const inStore=!!(gateStore(g)||{}).ok;const leg=gateLegacy(g);const k='<button class="btn" data-act="closeModal">Close</button>';
  let add='';
  if(live&&g.dir==='in'&&!inStore&&gateRecvOk(g)) add+=`<button class="btn primary" data-act="gateRecv" data-id="${g.id}">${icon('box')} ${leg?'Add to store stock':'Receive into store'}</button>`;
  if(live&&g.dir==='in'&&inStore&&!g.cashId){if(gateIsHq(g)&&can('store')) add+=`<button class="btn" data-act="hqIssue" data-gate="${g.id}">${icon('out')} Issue for use</button>`;
    else if(!gateIsHq(g)&&(isAdm()||can('sitestock_edit'))) add+=`<button class="btn" data-act="consReport" data-p="${esc(g.gate)}">${icon('out')} Report consumption</button>`}
  if(add) h=h.replace(k,k+add);
  if(live&&g.dir==='in'&&!inStore){const note=`<div class="notice warn small" style="margin-top:10px">${icon('box')}<span>${leg?`Ticked “Taken into store” on ${esc(fdt(g.storeAt))}${g.storeRef?' (“'+esc(g.storeRef)+'”)':''}, before the store received gate entries into stock — <b>this material is not in any store's stock yet.</b> `:'Waiting for the store. '}${gateRecvWhere(g)}</span></div>`;const i=h.lastIndexOf('</div>',h.indexOf(k));if(i>0) h=h.slice(0,i)+note+h.slice(i)}
  return h}}
{const prev=alerts;alerts=function(){const o=prev();if(ui.role!=='hq') return o;const L=gateToRecv().filter(g=>!gateLegacy(g));const LL=gateToRecv().filter(gateLegacy);if(LL.length) o.push({tone:'red',i:'box',t:`${LL.length} gate entr${LL.length>1?'ies':'y'} marked “in store” but not in stock`,s:LL.slice(0,3).map(g=>g.no+' · '+(g.party||'')).join(' · '),v:'gate'});if(L.length) o.push({tone:'amber',i:'box',t:`${L.length} gate entr${L.length>1?'ies':'y'} to receive into store`,s:L.slice(0,3).map(g=>g.no+' · '+(g.party||'')).join(' · '),v:'gate'});return o}}

/* ---------- issue for use from the HQ store ---------- */
const hqFree=k=>{const s=D.stock[k];return s?Math.max(0,Math.round(s.bal*1000)/1000):0};
const hqItems=()=>Object.values(D.stock).filter(s=>s.bal>1e-9).sort((a,b)=>String(a.desc).localeCompare(String(b.desc)));
const hqLbl=s=>s.desc+(s.spec?' · '+s.spec:'')+' ('+s.unit+')';
A.hqIssue=d=>{const g=d&&d.gate?S.gate.find(x=>x.id===d.gate):null;let lines=[];
  if(g) lines=(g.lines||[]).map(l=>{const k=itemKey(l.desc,l.spec||'',l.unit||'Nos');return {k:D.stock[k]?k:'',qty:String(Math.min(num(l.qty),hqFree(k))||'')}}).filter(l=>l.k);
  if(!lines.length) lines=[{k:'',qty:''}];
  openModal({type:'hqIssue',d:{date:today(),to:'',purpose:'',lines,gateNo:g?g.no:''}})};
A.hqIssueAdd=()=>{ui.modal.d.lines.push({k:'',qty:''});render()};A.hqIssueRm=d=>{const L=ui.modal.d.lines;L.splice(+d.i,1);if(!L.length) L.push({k:'',qty:''});render()};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='hqIssue') return prev.apply(this,arguments);const d=m.d;const its=hqItems();
  return wrap('Issue for use · HQ store',`<p class="small muted">Material taken out of the HQ store to be used (consumed) — office, workshop, factory, a department or a person. It leaves the store's stock.${d.gateNo?' From gate entry <b>'+esc(d.gateNo)+'</b>.':''}</p>
   <div class="fields">${field('Date','modal.d.date',d.date,'type="date"')}${field('Issued to *','modal.d.to',d.to,'placeholder="person or department, e.g. Workshop — Ramesh"')}<div class="f full"><label for="f-modal-d-purpose">Used for</label><input class="inp" id="f-modal-d-purpose" data-bind="modal.d.purpose" value="${esc(d.purpose||'')}" placeholder="e.g. repair of DG set, office use"></div></div>
   <div class="tw" style="margin-top:8px"><table class="t"><thead><tr><th>Item</th><th class="num">In store</th><th class="num">Qty to issue</th><th></th></tr></thead><tbody>${d.lines.map((l,i)=>`<tr><td><select class="inp sm" data-bind="modal.d.lines.${i}.k" data-rerender="1" aria-label="Item ${i+1}"><option value="">— choose item in store —</option>${its.map(s=>`<option value="${esc(s.itemKey)}" ${l.k===s.itemKey?'selected':''}>${esc(hqLbl(s))}</option>`).join('')}</select></td>
    <td class="num">${l.k?fq(hqFree(l.k))+' '+esc((D.stock[l.k]||{}).unit||''):''}</td><td class="num"><input class="inp sm num" style="max-width:100px" inputmode="decimal" id="hi-q-${i}" data-bind="modal.d.lines.${i}.qty" value="${esc(l.qty)}" aria-label="Quantity ${i+1}"></td><td><button class="btn sm ghost" data-act="hqIssueRm" data-i="${i}" aria-label="Remove line ${i+1}">${icon('trash')}</button></td></tr>`).join('')}</tbody></table></div>
   <div class="row" style="margin-top:6px"><button class="btn sm" data-act="hqIssueAdd">${icon('plus')} Add line</button></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="hqIssueSave" ${ui.busy?'disabled':''}>${icon('check')} Issue</button>`,'wide')}}
A.hqIssueSave=async()=>{const d=ui.modal.d;const to=String(d.to||'').trim();if(!to) return toast('Enter to whom the material is issued.','err');
  const L=d.lines.filter(l=>l.k||num(l.qty)>0);if(!L.length) return toast('Choose the items.','err');
  for(const l of L){const s=D.stock[l.k];if(!s) return toast('Choose the item on every line.','err');if(!(num(l.qty)>0)) return toast('Enter the quantity of '+s.desc+'.','err');if(num(l.qty)>hqFree(l.k)+1e-9) return toast(`Only ${fq(hqFree(l.k))} ${s.unit} of ${s.desc} is in the store.`,'err')}
  const lines=L.map(l=>{const s=D.stock[l.k];return {itemKey:l.k,desc:s.desc,spec:s.spec||'',unit:s.unit,cat:s.cat||'others',qty:num(l.qty)}});
  let no='';if(await run(async()=>{no=await allocNo('HI',S.hqissues);await setDoc('hqissues',newId(),{no,date:d.date||today(),issuedTo:to,purpose:String(d.purpose||'').trim(),lines,...(d.gateNo?{gateNo:d.gateNo}:{}),by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()})},null)!==false){closeModal();toast(no+' issued — taken out of the HQ store')}};
A.hqIssueCancel=d=>{const v=S.hqissues.find(x=>x.id===d.id);if(v) confirmBox({title:'Cancel '+v.no+'?',body:'<p>The material is counted back in the HQ store.</p>',note:'Reason',noteVal:'',yes:'Cancel issue',danger:true,onYes:async mm=>{await run(()=>updDoc('hqissues',v.id,{status:'cancelled',cancelNote:String((mm&&mm.noteVal)||'').trim(),cancelBy:ui.uid,cancelAt:Date.now()}),v.no+' cancelled');closeModal()}})};
function hqIssuesCard(){const L=S.hqissues.slice().sort((a,b)=>(b.at||0)-(a.at||0));
  return `<section class="card"><div class="card-h"><h2>${icon('out')} Issued for use</h2><span class="sub">material taken out of the HQ store to be used</span>${can('store')?`<div class="acts"><button class="btn sm primary" data-act="hqIssue">${icon('plus')} Issue for use</button></div>`:''}</div>
   ${L.length?`<div class="tw"><table class="t"><thead><tr><th>No. / date</th><th>Issued to</th><th>Items</th><th>By</th><th></th></tr></thead><tbody>${L.slice(0,200).map(v=>`<tr${v.status==='cancelled'?' class="muted"':''}><td class="nowrap"><b class="mono">${esc(v.no)}</b><small class="block muted">${fd(v.date)}${v.gateNo?' · '+esc(v.gateNo):''}</small></td><td>${esc(v.issuedTo)}${v.purpose?`<small class="block muted">${esc(v.purpose)}</small>`:''}${v.status==='cancelled'?` <span class="chip red plain">Cancelled</span>`:''}</td><td class="small">${(v.lines||[]).map(l=>`${esc(l.desc)}${l.spec?' '+esc(l.spec):''} <b>${fq(num(l.qty))}</b> ${esc(l.unit||'')}`).join(' · ')}</td><td class="small">${esc(v.byName||'')}</td><td class="num">${v.status!=='cancelled'&&can('store')?`<button class="btn sm ghost" data-act="hqIssueCancel" data-id="${v.id}">Cancel</button>`:''}</td></tr>`).join('')}</tbody></table></div>`
    :`<div class="card-b">${emptyBox('','Nothing issued for use yet','When material from the HQ store is used at HQ (office, workshop, factory …), issue it here so the stock stays right.')}</div>`}</section>`}
{const prev=view;view=function(){const h=prev.apply(this,arguments);if(ui.role!=='hq'||ui.view!=='grn') return h;let o=h;
  if(can('store')) o=o.replace(`<button class="btn" data-act="freeChallan">`,`<button class="btn" data-act="hqIssue">${icon('out')} Issue for use</button><button class="btn" data-act="freeChallan">`);
  const L=gateToRecv().filter(gateIsHq);if(L.length&&(ui.tab.store||'stock')==='stock'){const k='<section class="card">';const i=o.indexOf(k);
    const card=`<section class="card"><div class="card-h"><h2>${icon('box')} At the gate — to receive (${L.length})</h2><span class="sub">entered at the HQ gate; press Receive and it is in the store</span></div><div class="tw"><table class="t"><tbody>${L.map(g=>`<tr><td class="nowrap"><b class="mono">${esc(g.no)}</b><small class="block muted">${esc(gateTime(g))}</small></td><td>${esc(g.party||'')}${g.poNo?`<small class="block muted">${esc(g.poNo)}</small>`:''}</td><td class="small">${(g.lines||[]).map(l=>`${esc(l.desc)} <b>${fq(num(l.qty))}</b> ${esc(l.unit||'')}`).join(' · ')}</td><td class="num nowrap"><button class="btn sm" data-act="gateView" data-id="${g.id}">View</button> <button class="btn sm primary" data-act="gateRecv" data-id="${g.id}">${icon('box')} Receive</button></td></tr>`).join('')}</tbody></table></div></section>`;
    if(i>=0) o=o.slice(0,i)+card+o.slice(i)}
  if((ui.tab.store||'stock')==='outward') o+=hqIssuesCard();
  return o}}
Object.assign(ACT_PERM,{gateRecv:['store','sitestock_edit'],hqIssue:'store',hqIssueSave:'store',hqIssueAdd:'store',hqIssueRm:'store',hqIssueCancel:'store'});

// the gate register: entries ticked before 9.73.0 that are not in stock, to put in stock one by one
{const prev=vGate;vGate=function(){const h=prev.apply(this,arguments);const L=gateToRecv().filter(gateLegacy).sort((a,b)=>(a.date||'').localeCompare(b.date||''));if(!L.length) return h;
  const card=`<section class="card"><div class="card-h"><h2>${icon('alert')} Marked “in store” but not in stock (${L.length})</h2><span class="sub">ticked “Taken into store” before 16 Dec 2026 — the tick did not add the material to the store. Check the store, then add each one.</span></div>
   <div class="tw"><table class="t"><tbody>${L.map(g=>`<tr><td class="nowrap"><b class="mono">${esc(g.no)}</b><small class="block muted">${esc(gateLabel(g.gate||'HQ'))} gate · ${fd(g.date)}</small></td><td>${esc(g.party||'')}</td><td class="small">${(g.lines||[]).map(l=>`${esc(l.desc)} <b>${fq(num(l.qty))}</b> ${esc(l.unit||'')}`).join(' · ')}</td><td class="num nowrap"><button class="btn sm" data-act="gateView" data-id="${g.id}">View</button> <button class="btn sm primary" data-act="gateRecv" data-id="${g.id}">${icon('box')} Add to store stock</button></td></tr>`).join('')}</tbody></table></div></section>`;
  const k='<section class="card">';const i=h.indexOf(k);return i>=0?h.slice(0,i)+card+h.slice(i):h+card}}
