'use strict';
/* Money received without a requisition (9.78.0).
   A project manager or other imprest holder who is handed cash directly records it with Money received:
   from whom, amount, date, mode, reference, a photo of the receipt. It counts in his imprest at once and
   waits for the expense controller (or the accountant / administrator) to confirm it; a rejected entry no
   longer counts. He can correct or delete it until it is checked.
   The administrator can also delete any money requisition. */
// a rejected entry is kept for the record but leaves every total and ledger
{const prev=rebuild;rebuild=function(){const r=prev.apply(this,arguments);if(Array.isArray(S.sitefund)){S.sitefundRej=S.sitefund.filter(f=>f.selfRecv&&f.status==='rejected');if(S.sitefundRej.length) S.sitefund=S.sitefund.filter(f=>!(f.selfRecv&&f.status==='rejected'))}return r}}
const impRecvCanConf=()=>!isViewer()&&(isAdm()||expCtl()||can('site_accounts'));
const IMR_MODES=['Cash','UPI','Bank transfer','Cheque'];
const impRecvFind=id=>S.sitefund.find(x=>x.id===id)||(S.sitefundRej||[]).find(x=>x.id===id);
function impRecvState(f,own){const mine=f.by===ui.uid||own;
  if(f.status==='rejected') return `<span class="chip red">Rejected</span><small class="t-red block">${esc(f.confNote||'')}${f.confByName?' — '+esc(f.confByName):''}</small>${isAdm()?` <button class="btn sm ghost" data-act="impRecvDel" data-id="${f.id}">${icon('trash')}</button>`:''}`;
  if(f.status==='confirmed') return `<span class="chip green">Confirmed</span><small class="muted block">${esc(f.confByName||'')}</small>${isAdm()?` <button class="btn sm ghost" data-act="impRecvEdit" data-id="${f.id}" aria-label="Edit">${icon('edit')}</button> <button class="btn sm ghost" data-act="impRecvDel" data-id="${f.id}" aria-label="Delete">${icon('trash')}</button>`:''}`;
  return `<span class="chip amber">To be confirmed</span>${impRecvCanConf()&&f.by!==ui.uid&&!own?`<div class="row" style="gap:4px;margin-top:4px"><button class="btn sm primary" data-act="impRecvConf" data-id="${f.id}">${icon('check')} Confirm</button><button class="btn sm ghost danger" data-act="impRecvRej" data-id="${f.id}">Reject</button></div>`:''}${mine||isAdm()?`<div class="row" style="gap:4px;margin-top:4px"><button class="btn sm" data-act="impRecvEdit" data-id="${f.id}">${icon('edit')} Edit</button><button class="btn sm ghost" data-act="impRecvDel" data-id="${f.id}" aria-label="Delete">${icon('trash')}</button></div>`:''}`}
A.impRecvNew=d=>openModal({type:'impRecv',hid:d.h,d:{date:today(),amount:'',from:'',mode:'Cash',ref:'',note:'',photos:[]}});
A.impRecvEdit=d=>{const f=impRecvFind(d.id);if(!f) return;openModal({type:'impRecv',id:f.id,hid:f.holderId,d:{date:f.date,amount:String(num(f.amount)),from:f.from||'',mode:f.mode||'Cash',ref:f.ref||'',note:f.note||'',photos:(f.photos||[]).slice()}})};
A.impRecvMode=d=>{ui.modal.d.mode=d.val;render()};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='impRecv') return prev.apply(this,arguments);const d=m.d;const who=impName(m.hid);
  return wrap(m.id?'Edit money received':'Money received',`<p class="small muted">Cash or a transfer received <b>without a money requisition</b> — for example handed over by a director, the client or another site. It is added to the imprest of <b>${esc(who)}</b> at once and goes to the expense controller to confirm.</p>
   <div class="fields">${field('Date *','modal.d.date',d.date,'type="date"')}${field('Amount (₹) *','modal.d.amount',d.amount,'inputmode="decimal"')}
    <div class="f full"><label for="f-modal-d-from">Received from *</label><input class="inp" id="f-modal-d-from" data-bind="modal.d.from" value="${esc(d.from||'')}" placeholder="name and designation, e.g. Mr. R.S. Sodhi, Director"></div>
    <div class="f full"><label>Mode</label>${seg('imrmode',IMR_MODES.map(x=>[x,x]),d.mode,'impRecvMode')}</div>${d.mode==='Cash'?'':field('UTR / cheque / reference','modal.d.ref',d.ref)}
    ${field('Note','modal.d.note',d.note,'placeholder="what it is for"')}<div class="f full"><label>Receipt / voucher photo</label>${photoPicker('modal.d.photos',d.photos,{doc:true})}</div></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="impRecvSave" ${ui.busy||ui.uploading?'disabled':''}>${icon('check')} ${m.id?'Save':'Add to imprest'}</button>`)}}
A.impRecvSave=async()=>{const m=ui.modal,d=m.d;const amt=num(d.amount);if(!(amt>0)) return toast('Enter the amount.','err');const from=String(d.from||'').trim();if(!from) return toast('Write from whom the money was received.','err');if(!d.date) return toast('Enter the date.','err');
  const body={date:d.date,amount:amt,from,mode:d.mode||'Cash',ref:d.mode==='Cash'?'':String(d.ref||'').trim(),note:String(d.note||'').trim(),photos:d.photos||[]};
  if(m.id){if(await run(()=>updDoc('sitefund',m.id,body),'Saved')) closeModal();return}
  const p=impPerson(m.hid);let no='';
  if(await run(async()=>{no=await allocNo('IMR',[...S.sitefund,...(S.sitefundRej||[])].filter(f=>f.selfRecv));await setDoc('sitefund',newId(),Object.assign({no,selfRecv:true,holderId:m.hid,projectId:(p&&impPlace(p))||'hq',at:Date.now()},body))},null)!==false){closeModal();toast(`${no}: ${expM(amt)} added — the expense controller will confirm it`)}};
A.impRecvConf=d=>{const f=impRecvFind(d.id);if(f) confirmBox({title:'Confirm money received?',body:`<p><b>${expM(f.amount)}</b> received by ${esc(impName(impKeyOf(f)))} from <b>${esc(f.from||'')}</b> on ${fd(f.date)}${f.mode?' · '+esc(f.mode):''}${f.ref?' '+esc(f.ref):''}.</p>`,note:'Note (optional)',noteVal:'',yes:'Confirm',onYes:async mm=>{await run(()=>updDoc('sitefund',f.id,{status:'confirmed',confNote:String((mm&&mm.noteVal)||'').trim()}),'Confirmed');closeModal()}})};
A.impRecvRej=d=>{const f=impRecvFind(d.id);if(f) confirmBox({title:'Reject this money received?',body:'<p>It is taken out of his imprest. He can see why.</p>',note:'Why is it rejected? *',noteVal:'',yes:'Reject',danger:true,onYes:async mm=>{const r=String((mm&&mm.noteVal)||'').trim();if(!r) return toast('Write why it is rejected.','err');await run(()=>updDoc('sitefund',f.id,{status:'rejected',confNote:r}),'Rejected');closeModal()}})};
A.impRecvDel=d=>{const f=impRecvFind(d.id);if(f) confirmBox({title:'Delete '+(f.no||'this entry')+'?',body:`<p>${expM(f.amount)} from ${esc(f.from||'')} is removed from the imprest.</p>`,yes:'Delete',danger:true,onYes:async()=>{await run(()=>delDoc('sitefund',f.id),'Deleted');closeModal()}})};
{const prev=alerts;alerts=function(){const o=prev();if(!impRecvCanConf()) return o;const L=S.sitefund.filter(f=>f.selfRecv&&f.status==='pending'&&f.by!==ui.uid&&!impKeys(ui.uid).includes(impKeyOf(f)));if(L.length) o.push({tone:'amber',i:'check',t:`${L.length} money received entr${L.length>1?'ies':'y'} to confirm`,s:L.slice(0,3).map(f=>impName(impKeyOf(f))+' · '+expM(f.amount)).join(' · '),v:ui.role==='hq'?'cashexp':'s_cashexp'});return o}}

/* ---------- the administrator deletes a money requisition ---------- */
{const prev=advList;advList=function(list,hq){let h=prev.apply(this,arguments);if(!isAdm()||(typeof isRO==='function'&&isRO())) return h;
  for(const r of list) h=h.replace(new RegExp(`(<tr><td class="nowrap">${fd(r.date).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}<small class="muted block mono">${esc(r.no||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}</small>[\\s\\S]*?)(</td></tr>)`),`$1<button class="btn sm ghost danger" data-act="mrqDel" data-id="${r.id}" title="Delete this requisition (administrator)">${icon('trash')} Delete</button>$2`);
  return h}}
A.mrqDel=d=>{const r=S.expreq.find(x=>x.id===d.id);if(!r) return;const paid=r.status==='paid';
  confirmBox({title:'Delete requisition '+(r.no||'')+'?',body:`<p>${expM(r.amount)} · ${esc(r.purpose||'')} · ${esc(impName(impKeyOf(r)))}</p>${paid?'<p class="t-red small">It is already paid. Deleting the requisition does not take the money out of the imprest — delete that payment separately if it was wrong.</p>':''}<p class="small muted">It is removed for good.</p>`,yes:'Delete',danger:true,onYes:async()=>{await run(()=>delDoc('expreq',r.id),(r.no||'Requisition')+' deleted');closeModal()}})};
Object.assign(ACT_PERM,{mrqDel:'__admin'});
