'use strict';
/* Editing mess entries (9.86.1) — fills the gaps left by 9.7x/9.8x:
   • Orders (mess demands) still to buy: Edit — the mess people (same number, stamped edited by).
   • Use from the mess store not yet authenticated: Edit — whoever entered it, or the administrator.
   • Reports › Daily items: Edit on each bill line (administrator) — opens the same bill editor as Purchases.
   • Items list: the pencil becomes a labelled Edit button.
   Bills (Purchases › Edit / Cancel) and initial stock (Mess store › Initial stock entries) were already
   editable by the administrator; those are unchanged. */
const meStamp=()=>({editedAt:Date.now(),editedBy:ui.uid,editedByName:(ui.me&&ui.me.name)||''});
const meAdm=()=>isAdm()&&!(typeof isRO==='function'&&isRO());
const meEdited=x=>x&&x.editedAt?`<small class="block muted">edited${x.editedByName?' by '+esc(x.editedByName):''}</small>`:'';

// the modal's title says it is an edit
{const prev=modalHtml;modalHtml=function(){let h=prev.apply(this,arguments);const m=ui.modal;if(!m||!m.id) return h;
  if(m.type==='mDem'){const x=S.mess.find(y=>y.id===m.id)||{};h=h.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/,`<h2$1>${icon('edit')} Edit ${esc(x.no||'demand')}</h2>`)}
  if(m.type==='kUse'){const x=S.mess.find(y=>y.id===m.id)||{};h=h.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/,`<h2$1>${icon('edit')} Edit consumption — ${esc(fd(x.date||''))}</h2>`)}
  return h}}

/* ---------- demands still to buy ---------- */
A.mDemEdit=d=>{const x=S.mess.find(y=>y.id===d.id&&y.kind==='demand');if(!x||x.status!=='raised') return;
  openModal({type:'mDem',id:x.id,d:{date:x.date,note:x.note||'',items:(x.items||[]).map(l=>({name:l.name,unit:l.unit||'',qty:String(l.qty),rate:''}))}})};
{const prev=A.mDemSave;A.mDemSave=async(...a)=>{const m=ui.modal;if(!m||!m.id) return prev(...a);const d=m.d;const pid=facPid('mess');
  const items=d.items.filter(l=>String(l.name).trim()&&num(l.qty)>0).map(l=>{const p=mPriceOf(pid,l.name);return {name:String(l.name).trim(),unit:l.unit||'',qty:num(l.qty),...(p.last?{lastRate:p.last.rate,lastGst:p.last.gst,lastDate:p.last.date,lastShop:p.last.shop}:{}),...(p.agreed?{agreedRate:p.agreed}:{})}});
  if(!items.length) return toast('Add the items and quantities.','err');const x=S.mess.find(y=>y.id===m.id)||{};
  if(await run(()=>updDoc('mess',m.id,Object.assign({date:d.date||x.date,items,note:String(d.note||'').trim()},meStamp())),(x.no||'Demand')+' updated')) closeModal()}}

/* ---------- consumption not yet authenticated ---------- */
const meUseOk=u=>u&&u.kind==='kuse'&&!u.auth&&u.status!=='rejected'&&u.status!=='cancelled'&&(u.by===ui.uid||meAdm());
A.kUseEdit=d=>{const u=S.mess.find(x=>x.id===d.id);if(!meUseOk(u)) return;const pid=facPid('mess');const R=kLedger(pid);
  openModal({type:'kUse',id:u.id,d:{date:u.date,meal:u.meal||'',note:u.note||'',mode:'used',lines:(u.lines||[]).filter(l=>num(l.qty)).map(l=>{const r=R[norm(l.name)]||{};return {k:norm(l.name),name:l.name,unit:l.unit||r.unit||'',bal:Math.round((num(r.bal)+num(l.qty))*1000)/1000,used:String(l.qty),left:''}})}})};
{const prev=A.kUseSave;A.kUseSave=async(...a)=>{const m=ui.modal;if(!m||!m.id) return prev(...a);const d=m.d;const lines=[];
  for(const l of d.lines){const hasL=String(l.left??'').trim()!=='';const v=String((hasL?l.left:l.used)??'').trim();if(v==='') continue;const q=hasL?Math.round((l.bal-num(v))*1000)/1000:num(v);
    if(hasL&&num(v)>l.bal+1e-9) return toast(`${l.name}: left over is more than in store (${fq(l.bal)}).`,'err');if(!hasL&&q>l.bal+1e-9) return toast(`${l.name}: only ${fq(l.bal)} ${l.unit} in store.`,'err');if(q<0) continue;
    lines.push({name:l.name,unit:l.unit,qty:q,...(hasL?{left:num(v)}:{})})}
  if(!lines.length) return toast('Enter what was used of at least one item, or cancel the entry instead.','err');
  if(await run(()=>updDoc('mess',m.id,Object.assign({date:d.date,meal:d.meal||'',note:String(d.note||'').trim(),lines},meStamp())),'Consumption updated')) closeModal()}}

/* ---------- buttons in the lists ---------- */
{const prev=kUseCard;kUseCard=function(pid){let h=prev.apply(this,arguments);
  h=h.replace(/<button class="btn sm ghost" data-act="kUseCancel" data-id="([^"]+)">Cancel<\/button>/g,(m,id)=>{const u=S.mess.find(x=>x.id===id);return (meUseOk(u)?`<button class="btn sm ghost" data-act="kUseEdit" data-id="${id}">${icon('edit')} Edit</button> `:'')+m});
  return h}}
{const prev=view;view=function(){let h=prev.apply(this,arguments);if(ui.view!=='mess'&&ui.view!=='s_mess') return h;const pid=facPid('mess');if(!pid) return h;const tab0=ui.f.mtab||'items';const tab=tab0==='orders'?'dem':(tab0==='reports'?(ui.f.mrep==='daily'?'daily':'rep'):tab0);
  if(tab==='daily'&&meAdm()){const bills=S.mess.filter(x=>x.kind==='buy'&&x.projectId===pid);
    h=h.replace(/<td class="small">([^<·]+?)( · [^<]*)?<\/td>(<td>[^<]*<\/td><td class="num">)/g,(all,no,shop,rest)=>{const b=bills.find(x=>x.no===String(no).trim());return b?`<td class="small">${no}${shop||''} <button class="btn sm ghost" data-act="mBuyEdit" data-id="${b.id}" aria-label="Edit ${esc(b.no)}">${icon('edit')}</button></td>${rest}`:all})}
  if(tab==='dem') h=h.replace(/<button class="btn sm ghost" data-act="mDemCancel" data-id="([^"]+)">Cancel<\/button>/g,(m,id)=>`<button class="btn sm ghost" data-act="mDemEdit" data-id="${id}">${icon('edit')} Edit</button> `+m);
  if(tab==='items') h=h.replace(/(<button class="btn sm ghost" data-act="mItem" data-id="[^"]+" aria-label="Edit [^"]*">)([\s\S]*?)(<\/button>)/g,(a,o,ic,c)=>o.replace('btn sm ghost','btn sm')+ic+' Edit'+c);
  return h}}
