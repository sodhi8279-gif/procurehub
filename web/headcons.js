/* Contractor consumption (9.31.0).
   Material issued to a contractor / works contractor on gate passes is reported as used by that
   contractor — date, location / chainage / structure, description of the work — from the
   contractor's window (Stores & contractors) or the Consumption page. The report goes into the
   consumption statement and counts once the project manager (site head) authenticates it. It does
   not touch site stock again (the gate pass already took the material out); it lowers what is
   lying with the contractor. Contractor window: Issued · Returned · Consumed · Pending · With them,
   and the contractor's consumption statement (print / Excel). Server: consumption.go. */

// what is lying with each contractor, less what he has used
{const prev=headStock;headStock=function(pid){const o=prev(pid);
  for(const c of S.consumption){if(!c.headId||c.projectId!==pid||(c.status!=='pending'&&c.status!=='authenticated')) continue;const h=o[c.headId]||(o[c.headId]={items:{},value:0,n:0,last:0,gps:[]});h.cons=(h.cons||[]).concat([c]);
    for(const l of c.lines||[]){const k=l.itemKey||itemKey(l.desc,l.spec,l.unit);const r=h.items[k]||(h.items[k]={desc:l.desc,spec:l.spec||'',unit:l.unit,cat:l.cat,qty:0,value:0,iss:0,back:0});r.used=r.used||0;r.pend=r.pend||0;
      if(c.status==='authenticated'){const net=r.iss-r.back;const per=net>0?r.value/Math.max(r.qty,1e-9):0;r.used+=num(l.qty);const dv=per*num(l.qty);r.qty-=num(l.qty);r.value-=dv;h.value-=dv}else r.pend+=num(l.qty)}}
  return o}}
const hcCanReport=()=>ui.role==='site'?!ui.preview:can('sitestock_edit');
const hcList=(pid,hid)=>S.consumption.filter(c=>c.headId===hid&&c.projectId===pid).sort((a,b)=>(b.at||0)-(a.at||0));

// the contractor's window, with consumption
headViewModal=function(m){const pid=m.pid;const h=projHeads(pid,true).find(x=>x.id===m.id)||{};const hs=headStock(pid)[m.id]||{items:{},value:0,gps:[]};const vals=showGpValue();
  const rows=Object.values(hs.items).sort((a,b)=>String(a.desc).localeCompare(b.desc));const cons=hcList(pid,m.id);const canUse=h.type!=='misc';
  const tab=ui.tab.hv||'items';
  const itemsT=rows.length?`<div class="tw"><table class="t"><thead><tr><th>Item</th><th class="num">Issued</th><th class="num">Returned</th><th class="num">Consumed</th><th class="num">With them</th>${vals?'<th class="num">Value with them</th>':''}</tr></thead><tbody>${rows.map(r=>`<tr><td><div class="who">${thumb({category:r.cat,desc:r.desc},'sm')}<span><b>${esc(r.desc)}</b><small class="spec-block">${esc(r.spec)}</small></span></div></td>
     <td class="num mono">${fq(r.iss)}</td><td class="num mono">${r.back?fq(r.back):'—'}</td><td class="num mono">${r.used?fq(Math.round(r.used*1000)/1000):'—'}${r.pend?`<small class="block" style="color:#b26b00">${fq(Math.round(r.pend*1000)/1000)} awaiting PM</small>`:''}</td><td class="num mono"><b>${fq(Math.round(r.qty*1000)/1000)}</b> ${esc(r.unit)}</td>${vals?`<td class="num mono">${r.value?money0(r.value):'—'}</td>`:''}</tr>`).join('')}</tbody></table></div>`:'<p class="muted">Nothing issued yet.</p>';
  const consT=cons.length?`<div class="tw"><table class="t"><thead><tr><th>Report</th><th>Location / work</th><th>Items used</th><th>Status</th></tr></thead><tbody>${cons.map(c=>{const s=CONS_ST[c.status]||CONS_ST.pending;return `<tr><td><b>${esc(c.no||'')}</b><small class="block muted">${fd(c.date)}</small></td><td><small>${esc(c.location||'')}${c.location?'<br>':''}${esc(c.description||'')}</small></td>
     <td><small>${(c.lines||[]).map(l=>`${fq(l.qty)} ${esc(l.unit)} ${esc(l.desc)}${l.spec?' '+esc(l.spec):''}`).join('<br>')}</small></td><td>${chip(s)}${c.auth?`<small class="block muted">${esc(c.auth.byName||'')}</small>`:''}${consCanAuth(c)?`<div style="margin-top:4px"><button class="btn sm primary" data-act="consAuth" data-id="${c.id}">Authenticate</button></div>`:''}</td></tr>`}).join('')}</tbody></table></div>`:`<p class="muted">No consumption reported for this contractor yet.</p>`;
  return wrap(esc(h.name||'')+' · '+esc(HEAD_T[h.type]||''),`<p class="small muted">${[h.work,h.contact,h.phone,h.gstin&&'GSTIN '+h.gstin].filter(Boolean).map(esc).join(' · ')}</p>
   <div class="tabs" role="tablist">${[['items','Material with them'],['cons','Consumption statement',cons.filter(c=>c.status==='pending').length],['gps','Gate passes',hs.gps.length]].map(([v,l,n])=>`<button role="tab" aria-selected="${tab===v}" data-act="tab" data-k="hv" data-val="${v}">${l}${n?` <span class="tab-n">${n}</span>`:''}</button>`).join('')}</div>
   ${tab==='cons'?consT:tab==='gps'?(hs.gps.length?gpTable(hs.gps.sort((a,b)=>(b.at||0)-(a.at||0))):'<p class="muted">No gate passes.</p>'):itemsT}`,
   `${canUse&&hcCanReport()&&rows.some(r=>r.qty-(r.pend||0)>1e-9)?`<button class="btn primary" data-act="hcNew" data-p="${esc(pid)}" data-h="${esc(m.id)}">${icon('doc')} Consumption</button>`:''}${ui.role==='site'&&!ui.preview&&rows.some(r=>r.qty>1e-9)?`<button class="btn" data-act="gpReturn" data-p="${esc(pid)}" data-h="${esc(m.id)}">${icon('back')} Material back</button>`:''}${cons.length?`<button class="btn" data-act="hcStmt" data-p="${esc(pid)}" data-h="${esc(m.id)}">${icon('print')} Statement</button>`:''}<button class="btn" data-act="dlHead" data-p="${esc(pid)}" data-id="${esc(m.id)}">${icon('dl')} Excel</button><button class="btn" data-act="closeModal">Close</button>`,'wide')};

// Excel of the contractor: issues and returns, then his consumption
{const prev=A.dlHead;A.dlHead=d=>{const cons=hcList(d.p,d.id);if(!cons.length) return prev(d);const h=projHeads(d.p,true).find(x=>x.id===d.id)||{};const hs=headStock(d.p)[d.id]||{gps:[],items:{}};
  const iss=[['Gate pass / return note','Date','Issued / returned','Item','Specification','Unit','Qty','Remarks']];
  for(const g of hs.gps) for(const l of g.lines||[]){const sg=g.kind==='return'?-1:1;iss.push([g.no,msDate(g.appr&&g.appr.at||g.at),g.kind==='return'?'Returned':'Issued',l.desc,l.spec||'',l.unit,sg*num(l.qty),g.remarks||''])}
  const cs=[['Report','Date','Location / work','Description','Item','Specification','Unit','Qty','Status','Authenticated by','On']];
  for(const c of cons) for(const l of c.lines||[]) cs.push([c.no,c.date,c.location||'',c.description||'',l.desc,l.spec||'',l.unit,num(l.qty),c.status,(c.auth||{}).byName||'',c.auth?msDate(c.auth.at):'']);
  const bal=[['Item','Specification','Unit','Issued','Returned','Consumed (authenticated)','Awaiting PM','With them']];
  for(const r of Object.values(hs.items)) bal.push([r.desc,r.spec,r.unit,r.iss,r.back,r.used||0,r.pend||0,Math.round(r.qty*1000)/1000]);
  saveXlsx((h.name||'contractor').replace(/[^\w -]+/g,'')+'.xlsx',[{name:'Balance',rows:bal},{name:'Consumption',rows:cs},{name:'Issued',rows:iss}])}}

// the report form
A.hcNew=d=>{const pid=d.p||siteProject()||ui.f.cp||'';const heads=projHeads(pid).filter(h=>h.type!=='misc');
  openModal({type:'hcons',pid,back:ui.modal&&ui.modal.type==='headView'?ui.modal:null,d:{headId:d.h||(heads.length===1?heads[0].id:''),date:today(),location:'',description:'',remarks:'',q:{}}})};
function hcAvail(pid,hid){const hs=headStock(pid)[hid];if(!hs) return [];return Object.entries(hs.items).map(([k,r])=>Object.assign({k},r,{avail:Math.round((r.qty-(r.pend||0))*1000)/1000})).filter(r=>r.avail>1e-9).sort((a,b)=>String(a.desc).localeCompare(b.desc))}
function hconsModal(m,busy){const d=m.d,pid=m.pid;const heads=projHeads(pid).filter(h=>h.type!=='misc');const its=d.headId?hcAvail(pid,d.headId):[];
  return wrap(`${icon('doc')} Contractor consumption · ${esc(projCode(pid))}`,`<div class="notice info">${icon('check')}<span>Report what the contractor has used out of the material issued to him, and where. It goes into the consumption statement and counts once the <b>project manager authenticates</b> it.</span></div>
   <div class="fields two">${pid?'':''}<div class="f"><label for="hc-head">Contractor *</label><select class="inp" id="hc-head" data-bind="modal.d.headId" data-rerender="1"><option value="">— choose —</option>${heads.map(h=>`<option value="${esc(h.id)}" ${h.id===d.headId?'selected':''}>${esc(h.name)} · ${esc(HEAD_T[h.type]||'')}</option>`).join('')}</select></div>
   ${field('Date of consumption','modal.d.date',d.date,'type="date"')}${field('Location / chainage / structure','modal.d.location',d.location,'placeholder="e.g. Zone 3, MH-41 to MH-44, CH 1+200 to 1+450"')}</div>
   <div class="f full"><label for="f-modal-d-description">Work done / where the material was used (required)</label><textarea class="inp" id="f-modal-d-description" data-bind="modal.d.description" rows="2" placeholder="e.g. Laying and jointing of 150 mm DI K7 pipe, 240 m">${esc(d.description||'')}</textarea></div>
   ${d.headId?(its.length?`<div class="tw"><table class="t"><thead><tr><th>Item with the contractor</th><th class="num">With him</th><th class="num">Used now</th></tr></thead><tbody>${its.map(r=>`<tr><td><b>${esc(r.desc)}</b><small class="spec-block">${esc(r.spec)}</small></td><td class="num mono">${fq(r.avail)} ${esc(r.unit)}</td>
     <td class="num"><input class="inp sm num" style="max-width:120px" inputmode="decimal" data-bind="modal.d.q.${esc(r.k)}" value="${esc(d.q[r.k]||'')}" aria-label="Quantity used of ${esc(r.desc)}"></td></tr>`).join('')}</tbody></table></div>`
     :`<p class="muted">Nothing is lying with this contractor (or all of it is already reported).</p>`):''}
   ${field('Remarks','modal.d.remarks',d.remarks,'','full')}`,
   `<button class="btn" data-act="${m.back?'hcBack':'closeModal'}">Cancel</button><button class="btn primary" data-act="hcSave" ${busy}>${icon('check')} Send to PM</button>`,'wide')}
A.hcBack=()=>{const b=ui.modal&&ui.modal.back;if(b){ui.modal=b;render()}else closeModal()};
A.hcSave=async()=>{const m=ui.modal,d=m.d,pid=m.pid;if(!d.headId) return toast('Choose the contractor.','err');const desc=String(d.description||'').trim();if(!desc) return toast('Write the work done / where the material was used.','err');
  const its=hcAvail(pid,d.headId);const lines=[];for(const r of its){const v=String(d.q[r.k]||'').trim();if(!v) continue;const q=num(v);if(!(q>0)) return toast('Enter a valid quantity for '+r.desc+'.','err');
    if(q>r.avail+1e-9) return toast(`Only ${fq(r.avail)} ${r.unit} of ${r.desc} is with the contractor.`,'err');lines.push({itemKey:r.k,desc:r.desc,spec:r.spec||'',unit:r.unit,cat:r.cat||'',qty:q})}
  if(!lines.length) return toast('Enter the quantity used for at least one item.','err');const h=projHeads(pid,true).find(x=>x.id===d.headId)||{};
  const back=m.back;const ok=await run(async()=>{const no=await allocNo('CR',S.consumption);await setDoc('consumption',newId(),{no,projectId:pid,headId:d.headId,headName:h.name||'',headType:h.type||'',date:d.date,location:String(d.location||'').trim(),description:desc,remarks:String(d.remarks||'').trim(),lines,at:Date.now()});return no});
  if(ok){toast(ok+' sent to the project manager for authentication.');if(back){ui.modal=back;ui.tab.hv='cons';render()}else closeModal()}};

// contractor's consumption statement (print)
A.hcStmt=d=>{const pid=d.p,h=projHeads(pid,true).find(x=>x.id===d.h)||{};const hs=headStock(pid)[d.h]||{items:{}};const cons=hcList(pid,d.h).filter(c=>c.status!=='rejected').reverse();const td='padding:5px 7px;border:1px solid #bbc;font-size:12px';
  printHtml('Consumption statement '+(h.name||''),`<div style="font-family:Cambria,Georgia,serif"><div style="display:flex;justify-content:space-between"><div><div style="font-size:19px;font-weight:700">${esc(company())}</div><div>${esc(projLabel(pid))}</div></div><div style="text-align:right"><div style="font-size:16px;font-weight:700">MATERIAL CONSUMPTION STATEMENT</div><div>${esc(h.name||'')} · ${esc(HEAD_T[h.type]||'')}</div><div>As on ${fd(today())}</div></div></div>
   <table style="width:100%;border-collapse:collapse;margin-top:10px"><tr style="background:#eef2f7">${['Item','Unit','Issued','Returned','Consumed (authenticated)','Awaiting PM','Balance with contractor'].map(x=>`<th style="${td};text-align:left">${x}</th>`).join('')}</tr>
   ${Object.values(hs.items).map(r=>`<tr><td style="${td}">${esc(r.desc)} ${esc(r.spec||'')}</td><td style="${td}">${esc(r.unit)}</td><td style="${td};text-align:right">${fq(r.iss)}</td><td style="${td};text-align:right">${fq(r.back)}</td><td style="${td};text-align:right">${fq(Math.round((r.used||0)*1000)/1000)}</td><td style="${td};text-align:right">${fq(Math.round((r.pend||0)*1000)/1000)}</td><td style="${td};text-align:right"><b>${fq(Math.round(r.qty*1000)/1000)}</b></td></tr>`).join('')}</table>
   <div style="font-weight:700;margin:14px 0 4px">Where the material was used</div><table style="width:100%;border-collapse:collapse"><tr style="background:#eef2f7">${['Report','Date','Location / work','Item','Qty','Status','Authenticated by'].map(x=>`<th style="${td};text-align:left">${x}</th>`).join('')}</tr>
   ${cons.flatMap(c=>(c.lines||[]).map((l,i)=>`<tr>${i===0?`<td style="${td}" rowspan="${c.lines.length}">${esc(c.no||'')}</td><td style="${td}" rowspan="${c.lines.length}">${fd(c.date)}</td><td style="${td}" rowspan="${c.lines.length}">${esc(c.location||'')}${c.location?'<br>':''}${esc(c.description||'')}</td>`:''}<td style="${td}">${esc(l.desc)} ${esc(l.spec||'')}</td><td style="${td};text-align:right">${fq(l.qty)} ${esc(l.unit)}</td>${i===0?`<td style="${td}" rowspan="${c.lines.length}">${c.status==='authenticated'?'Authenticated':'Awaiting PM'}</td><td style="${td}" rowspan="${c.lines.length}">${esc((c.auth||{}).byName||'')}${c.auth?'<br>'+fd(msDate(c.auth.at)):''}</td>`:''}</tr>`)).join('')}</table>
   <div style="display:flex;justify-content:space-between;margin-top:44px;font-size:13px"><span>Contractor</span><span>Site engineer / storekeeper</span><span>Project manager</span></div></div>`)};

// windows, the consumption page and its cards
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(m&&m.type==='hcons') return hconsModal(m,ui.busy?'disabled':'');return prev.apply(this,arguments)}}
{const prev=consCanAuth;consCanAuth=function(c){if(c&&c.headId&&ui.role==='site') return !!c&&c.status==='pending'&&c.reportedBy!==ui.uid&&!ui.preview&&!!ui.me&&(ui.me.siteHead||ui.me.siteRole==='pm')&&ui.me.projectId===c.projectId;return prev(c)}}
{const prev=consCard;consCard=function(c){let h=prev(c);if(c.headId) h=h.replace('</h2>',` <span class="chip amber plain" title="Material issued to this contractor">${icon('user','xs')} ${esc(c.headName||'Contractor')}</span></h2>`);return h}}
{const prev=view;view=function(){let h=prev.apply(this,arguments);if(ui.view==='consumption'||ui.view==='s_cons'){if(hcCanReport()) h=h.replace(/(<button class="btn[^"]*" data-act="consReport" data-p="([^"]*)">[^]*?<\/button>)/,(all,b,p)=>b+`<button class="btn" data-act="hcNew" data-p="${p}">${icon('user')} Contractor consumption</button>`)}return h}}
{const prev=consDoc;consDoc=function(c){let h=prev(c);if(c.headId) h=h.replace(/(<table)/,`<p style="font-size:13px"><b>Contractor:</b> ${esc(c.headName||'')} — material issued to him on gate passes</p>$1`);return h}}
