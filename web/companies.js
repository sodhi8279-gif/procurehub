'use strict';
/* Companies a purchase order is issued from (9.48.0).
   The main company is the one in Settings → Company & branding. Other companies
   (e.g. RG Industries) are added in Settings → Companies, each with its own name,
   address, GSTIN, logo, PO terms and PO number series (PO-RGI/26-27/0001).
   While issuing a PO — from a comparative, a direct order or an emergency purchase —
   one chooses the company. The PO, its bill-to and signature are in that company's
   name, and its purchases are kept apart: the vendor page and Company accounts show
   each company's orders, receipts, returns and balances separately. */
const coExtra=()=>((S.config&&S.config.companies)||[]).filter(c=>c&&c.id&&!c.deleted);
const coMulti=()=>coExtra().length>0;
function coMain(){const c=S.config||{};return {id:'main',name:company(),code:'',gstin:String(c.gstin||'').toUpperCase(),address:c.hqAddress||'',logo:c.logo||'',phone:c.phone||'',contact:c.contactName||'',main:true}}
const coList=()=>[coMain(),...coExtra()];
function coById(id){return (!id||id==='main')?coMain():(coExtra().find(c=>c.id===id)||Object.assign(coMain(),{missing:true}))}
const coIdOf=po=>(po&&po.companyId&&po.companyId!=='main')?po.companyId:'main';
const coOfPo=po=>coById(po&&po.companyId);
const coShort=c=>c.main?c.name:(c.code||c.name);
function coPoPrefix(id){if(!id||id==='main') return 'PO';const c=coExtra().find(x=>x.id===id);const code=c&&String(c.code||'').toUpperCase().trim();return code&&/^[A-Z]{1,6}$/.test(code)?'PO-'+code:'PO'}
// a PO of another company going to the HQ store: billed to that company, shipped to the store
function coStoreParty(co,si){return `<b>Bill to</b><br>${esc(co.name)}<br><span style="white-space:pre-line">${esc(co.address||'')}</span>${co.gstin?'<br><b>GSTIN:</b> '+esc(co.gstin):''}<br><br><b>Ship to — HQ store</b><br>${esc(si.name)}<br><span style="white-space:pre-line">${esc(si.address)}</span>${si.contact?'<br>Store in-charge: '+esc(si.contact)+(si.phone?' · '+esc(si.phone):''):''}<br><span style="font-size:11px;color:#465A6D">Please raise the tax invoice on ${esc(co.name)}${co.gstin?' (GSTIN above)':''}.</span>`}
const coChip=po=>coMulti()?`<span class="co-tag ${coIdOf(po)==='main'?'':'alt'}" title="Issued from ${esc(coOfPo(po).name)}">${esc(coShort(coOfPo(po)))}</span>`:'';
function coSeg(name,val,act,all){const o=coList().map(c=>[c.id,c.name]);return seg(name,all?[['','All companies'],...o]:o,val,act)}

/* ---------- Settings → Companies ---------- */
function coCard(){if(!(isAdm()||can('settings'))) return '';const ex=coExtra();const m=coMain();
  const row=c=>`<tr><td>${c.logo?`<img src="/files/${esc(c.logo)}" alt="" style="height:28px;max-width:70px;object-fit:contain">`:''}</td><td><b>${esc(c.name)}</b>${c.main?' <span class="chip plain">Main</span>':''}<small class="muted block">${esc(String(c.address||'').split('\n')[0]||'')}</small></td><td class="mono small">${esc(c.gstin||'—')}</td><td class="mono small">${c.main?'PO/…':esc(coPoPrefix(c.id))+'/…'}</td><td class="num small">${S.pos.filter(p=>coIdOf(p)===c.id).length}</td>
    <td class="num">${c.main?'<small class="muted">edit in Company &amp; branding</small>':`<button class="btn sm" data-act="coEdit" data-id="${c.id}">${icon('edit')} Edit</button> <button class="btn sm ghost" data-act="coDel" data-id="${c.id}" aria-label="Remove ${esc(c.name)}">${icon('trash')}</button>`}</td></tr>`;
  return `<section class="card" id="co-set"><div class="card-h"><h2>Companies — purchase orders issued from</h2><span class="sub">${ex.length?ex.length+1+' companies':'one company'}</span></div><div class="card-b grid" style="gap:10px">
   <p class="small muted" style="max-width:90ch">Add your other company (e.g. RG Industries) to place purchase orders in its name. While issuing a PO you choose the company; the PO shows that company's name, address, GSTIN and logo, has its own number series, and its purchases are kept in a separate account (vendor statement and Company accounts).</p>
   <div class="tw"><table class="t"><thead><tr><th></th><th>Company</th><th>GSTIN</th><th>PO numbers</th><th class="num">POs</th><th></th></tr></thead><tbody>${[m,...ex].map(row).join('')}</tbody></table></div>
   <div class="row"><button class="btn primary" data-act="coEdit">${icon('plus')} Add company</button></div></div></section>`}
{const prev=poApprovalSettingCard;poApprovalSettingCard=function(){return coCard()+prev.apply(this,arguments)}}
A.coEdit=d=>{const c=d&&d.id?coExtra().find(x=>x.id===d.id):null;if(d&&d.id&&!c) return;
  openModal({type:'coEdit',id:c?c.id:null,d:c?Object.assign({},c):{name:'',code:'',gstin:'',pan:'',address:'',phone:'',email:'',contact:'',logo:'',terms:''}})};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m) return prev.apply(this,arguments);const busy=ui.busy?'disabled':'';
  if(m.type==='coEdit'){const d=m.d;
    return wrap(m.id?'Edit company':'Add company',`<div class="brand-row"><div class="logo-box">${d.logo?`<img src="/files/${esc(d.logo)}" alt="">`:ART.logo()}</div><div><b>Logo</b><p class="small muted">Printed on this company's purchase orders.</p>${photoPicker('modal.d.logo',d.logo,{multi:false,label:d.logo?'Replace':'Upload logo',pdf:false,png:true})}</div></div>
     <div class="fields">${field('Company name *','modal.d.name',d.name,'placeholder="e.g. RG Industries"')}${field('Short code for PO numbers *','modal.d.code',d.code,'maxlength="6" placeholder="e.g. RGI" style="text-transform:uppercase"'+(m.id&&S.pos.some(p=>p.companyId===m.id)?' disabled title="POs have been issued with this code"':''))}
      ${field('GSTIN','modal.d.gstin',d.gstin,'maxlength="15" style="text-transform:uppercase"')}${field('PAN','modal.d.pan',d.pan,'maxlength="10" style="text-transform:uppercase"')}
      <div class="f full"><label for="f-modal-d-address">Registered / billing address</label><textarea class="inp" id="f-modal-d-address" data-bind="modal.d.address" rows="2">${esc(d.address||'')}</textarea></div>
      ${field('Phone','modal.d.phone',d.phone)}${field('Email','modal.d.email',d.email)}${field('Purchase contact','modal.d.contact',d.contact)}
      <div class="f full"><label for="f-modal-d-terms">PO terms &amp; conditions (leave empty to use the standard terms)</label><textarea class="inp" id="f-modal-d-terms" data-bind="modal.d.terms" rows="4">${esc(d.terms||'')}</textarea></div></div>
     <p class="small muted">PO numbers of this company: <b class="mono">PO-${esc(String(d.code||'XXX').toUpperCase())}/${esc(fy())}/0001</b>, separate from ${esc(company())}'s PO/${esc(fy())}/….</p>`,
     `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="coSave" ${busy}>${icon('check')} Save company</button>`)}
  if(m.type==='coGen'||m.type==='coChg'){const po=m.type==='coChg'?S.pos.find(p=>p.id===m.poId):null;
    return wrap(m.type==='coGen'?'Issue purchase orders from':'Change the company of '+esc(po?po.no:''),`<p class="small muted">${m.type==='coGen'?'The purchase orders are made in the name of the company you choose, with its address, GSTIN and PO number series. Its purchases are kept in that company\'s account.':'The PO is given a new number from the chosen company\'s series and is printed in its name. Send the changed PO to the vendor again.'+(poApprovalOn()&&po&&poIsApproved(po)?' <b>It goes for approval again.</b>':'')}</p>
      <div class="co-pick">${coList().map(c=>`<button type="button" class="co-opt ${m.co===c.id?'on':''}" data-act="coPickSet" data-val="${c.id}">${c.logo?`<img src="/files/${esc(c.logo)}" alt="">`:''}<b>${esc(c.name)}</b><small>${esc(c.gstin?'GSTIN '+c.gstin:'')}</small><small class="mono">${esc(coPoPrefix(c.id))}/${esc(fy())}/…</small></button>`).join('')}</div>`,
      `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="${m.type==='coGen'?'coGenGo':'coChgGo'}" ${busy} ${m.co?'':'disabled'}>${icon('check')} ${m.type==='coGen'?'Generate purchase orders':'Change company'}</button>`)}
  let h=prev.apply(this,arguments);
  // the company in the emergency purchase and direct order windows
  if((m.type==='emg'||m.type==='rcOrder')&&coMulti()&&m.d){if(m.d.companyId==null) m.d.companyId=ui.coLast||'main';const i=h.indexOf('<div class="fields">');
    if(i>=0) h=h.slice(0,i)+`<div class="f co-f"><label>Purchase order issued from</label>${coSeg('copick',m.d.companyId,'coModalSet')}</div>`+h.slice(i)}
  return h}}
A.coPickSet=d=>{ui.modal.co=d.val;render()};
A.coModalSet=d=>{ui.modal.d.companyId=d.val;ui.coLast=d.val;render()};
A.coSave=async()=>{const m=ui.modal,d=m.d;const name=String(d.name||'').trim();const code=String(d.code||'').toUpperCase().trim();
  if(!name) return toast('Enter the company name.','err');if(!/^[A-Z]{2,6}$/.test(code)) return toast('The short code is 2 to 6 letters (A–Z), e.g. RGI.','err');
  if(code==='PO') return toast('Choose another short code.','err');
  const others=coExtra().filter(c=>c.id!==m.id);if(others.some(c=>String(c.code).toUpperCase()===code)) return toast('Another company already has the code '+code+'.','err');
  if(others.some(c=>norm(c.name)===norm(name))||norm(name)===norm(company())) return toast('A company with this name is already there.','err');
  const gst=String(d.gstin||'').toUpperCase().replace(/\s/g,'');if(gst&&!/^[0-9]{2}[A-Z0-9]{13}$/.test(gst)) return toast('The GSTIN should be 15 characters, e.g. 02ABCDE1234F1Z5.','err');
  const used=m.id&&S.pos.some(p=>p.companyId===m.id);const old=m.id?coExtra().find(c=>c.id===m.id):null;
  const c={id:m.id||'co'+newId().slice(0,8),name,code:used&&old?old.code:code,gstin:gst,pan:String(d.pan||'').toUpperCase().trim(),address:String(d.address||'').trim(),phone:String(d.phone||'').trim(),email:String(d.email||'').trim(),contact:String(d.contact||'').trim(),logo:d.logo||'',terms:String(d.terms||'').trim(),at:Date.now()};
  const all=((S.config.companies)||[]).filter(x=>x&&x.id!==c.id).concat([c]);
  if(await run(()=>updDoc('config','main',{companies:all}),m.id?'Company saved':name+' added — choose it while issuing a PO')) closeModal()};
A.coDel=d=>{const c=coExtra().find(x=>x.id===d.id);if(!c) return;const n=S.pos.filter(p=>p.companyId===c.id).length;
  if(n) return toast(`${c.name} has ${n} purchase order${n===1?'':'s'}; it cannot be removed. Its account stays as it is.`,'err');
  confirmBox({title:'Remove '+c.name,body:'<p>No purchase order has been issued from this company. Remove it from the list?</p>',yes:'Remove',danger:true,onYes:async()=>{if(await run(()=>updDoc('config','main',{companies:(S.config.companies||[]).filter(x=>x&&x.id!==c.id)}),c.name+' removed')) closeModal()}})};

/* ---------- choosing the company while issuing ---------- */
{const prev=generatePOs;generatePOs=function(r){if(r&&r.companyId==null&&ui.coNext) r=Object.assign({},r,{companyId:ui.coNext});return prev.call(this,r)}}
{const prev=A.genPOs;A.genPOs=async function(){if(!coMulti()) return prev.apply(this,arguments);openModal({type:'coGen',co:ui.coLast||'main'})};
 A.coGenGo=async()=>{const co=ui.modal.co||'main';ui.coLast=co;ui.coNext=co;closeModal();try{await prev()}finally{ui.coNext=null}}}

/* ---------- the PO page: which company, and changing it before anything is received ---------- */
const coCanChg=po=>po&&po.status!=='cancelled'&&!po.closed&&poProgress(po).r===0&&!S.grns.some(g=>g.poId===po.id)&&!S.dispatches.some(x=>x.poId===po.id&&x.type==='direct'&&(x.status==='delivered'||x.status==='short'||x.status==='in_transit'))&&can('po_issue');
{const prev=vPo;vPo=function(){let h=prev.apply(this,arguments);const po=S.pos.find(x=>x.id===ui.param);if(!po||!(coMulti()||po.companyId)) return h;const co=coOfPo(po);
  const tag=`<span class="co-from">${icon('home')} Issued from <b>${esc(co.name)}</b>${coCanChg(po)?` <button class="link" data-act="coChg">change</button>`:''}</span>`;
  const k='<button class="btn sm" data-act="printPo">';const i=h.indexOf(k);return i>=0?h.slice(0,i)+tag+h.slice(i):h}}
A.coChg=()=>{const po=poOf();if(!coCanChg(po)) return toast('The company can be changed only before any material is received or dispatched.','err');openModal({type:'coChg',poId:po.id,co:coIdOf(po)})};
A.coChgGo=async()=>{const m=ui.modal;const po=S.pos.find(p=>p.id===m.poId);const to=m.co||'main';if(!po) return;if(to===coIdOf(po)){closeModal();return}
  if(!coCanChg(po)) return toast('Material has already moved against this PO; the company cannot be changed.','err');
  const oldCo=coOfPo(po),newCo=coById(to);const stdOld=oldCo.terms||S.config.poTerms||DEFAULT_TERMS;
  let no='';const ok=await run(async()=>{no=await allocNo(coPoPrefix(to),S.pos);
    const patch={companyId:to==='main'?'':to,no,oldNos:(po.oldNos||[]).concat([po.no])};if(!po.terms||po.terms===stdOld) patch.terms=newCo.terms||S.config.poTerms||DEFAULT_TERMS;
    await updDoc('pos',po.id,patch);
    for(const x of S.dispatches.filter(x=>x.poId===po.id)) await updDoc('dispatches',x.id,{poNo:no});
    for(const ind of S.indents.filter(i=>(i.lines||[]).some(l=>l.poId===po.id))) await patchLines(ind.id,ls=>{for(const l of ls) if(l.poId===po.id) l.poNo=no})},null);
  if(ok!==false){closeModal();toast(`${po.no} is now ${no}, issued from ${newCo.name}. Send the changed PO to the vendor.`)}};

/* ---------- purchase order list: company filter and tag ---------- */
{const prev=vPos;vPos=function(){if(!coMulti()) return prev.apply(this,arguments);const f=ui.f.pco||'';const P=S.pos;let h;
  if(f){S.pos=P.filter(p=>coIdOf(p)===f);try{h=prev.apply(this,arguments)}finally{S.pos=P}}else h=prev.apply(this,arguments);
  return `<div class="toolbar co-bar"><span class="small muted">Company</span>${coSeg('pco',f,'coPosF',true)}</div>`+h}}
A.coPosF=d=>{ui.f.pco=d.val;render()};

/* ---------- separate accounts: vendor page and Company accounts ---------- */
let _coF=null; // company being totalled (Company accounts)
{const prev=vendorData;vendorData=function(vid){const f=_coF!=null?_coF:(ui.view==='vendor'&&coMulti()?ui.f.vco||'':'');if(!f) return prev.apply(this,arguments);
  const P=S.pos,R=S.vreturns;const keep=new Set(P.filter(p=>coIdOf(p)===f).map(p=>p.id));S.pos=P.filter(p=>keep.has(p.id));S.vreturns=R.filter(r=>r.poId?keep.has(r.poId):f==='main');
  try{return prev.apply(this,arguments)}finally{S.pos=P;S.vreturns=R}}}
{const prev=vVendor;vVendor=function(){const h=prev.apply(this,arguments);if(!coMulti()) return h;const f=ui.f.vco||'';
  return `<div class="toolbar co-bar"><span class="small muted">Account of</span>${coSeg('vco',f,'coVendF',true)}${f?`<span class="small muted">Only ${esc(coById(f).name)}'s orders, receipts and returns are shown below.</span>`:''}</div>`+h}}
A.coVendF=d=>{ui.f.vco=d.val;render()};

HQ_VIEWS.push('coacc');VIEW_PERM.coacc=['po_issue','rates_view','masters_vendors','compare_approve'];
TITLES.coacc=['Company accounts','Purchases of each company kept apart: orders, receipts, returns and balances by vendor'];
function coAccData(co){_coF=co;try{const ids=new Set(S.pos.filter(p=>coIdOf(p)===co).map(p=>p.vendorId));const rows=[];
  for(const vid of ids){const v=vend(vid)||{id:vid,name:(S.pos.find(p=>p.vendorId===vid)||{}).vendorName||vid};const d=vendorData(vid);if(!d.pos.length) continue;
    rows.push({v,n:d.live.length,open:d.openPos.length,ordered:d.ordered,received:d.received,returned:d.returned,net:d.received-d.returned,pending:d.pendingVal})}
  rows.sort((a,b)=>b.ordered-a.ordered);return rows}finally{_coF=null}}
function vCoAcc(){if(!coMulti()) return `<section class="card">${emptyBox('','Only one company','Add your other company in Settings → Companies to keep its purchases apart.',`<button class="btn" data-act="go" data-v="settings">Open Settings</button>`)}</section>`;
  const f=ui.f.cac||'main';const co=coById(f);const rows=coAccData(f);const vals=seeRates();const M=x=>vals?money0(x):'—';const T=k=>sum(rows,r=>r[k]);
  return `<div class="toolbar">${coSeg('cac',f,'coAccF')}<span class="spacer"></span><button class="btn" data-act="coAccXlsx">${icon('dl')} Download</button></div>
   <div class="kpis"><div class="kpi"><span class="k">Purchase orders</span><span class="v">${sum(rows,r=>r.n)}</span><span class="d">${M(T('ordered'))} incl. GST</span></div>
    <div class="kpi"><span class="k">Received</span><span class="v">${M(T('received'))}</span><span class="d">billable value of receipts</span></div>
    <div class="kpi"><span class="k">Returned</span><span class="v">${M(T('returned'))}</span><span class="d">to vendors</span></div>
    <div class="kpi"><span class="k">Net purchases</span><span class="v">${M(T('net'))}</span><span class="d">received less returns</span></div>
    <div class="kpi" data-tone="amber"><span class="k">Still to receive</span><span class="v t-amber">${M(T('pending'))}</span><span class="d">on open POs</span></div></div>
   <section class="card"><div class="card-h"><h2>${esc(co.name)}</h2><span class="sub">${esc([co.gstin&&'GSTIN '+co.gstin,coPoPrefix(f)+'/…'].filter(Boolean).join(' · '))}</span></div>
   ${rows.length?`<div class="tw"><table class="t"><thead><tr><th>Vendor</th><th class="num">POs</th><th class="num">Ordered</th><th class="num">Received</th><th class="num">Returned</th><th class="num">Net purchases</th><th class="num">Still to receive</th></tr></thead><tbody>
    ${rows.map(r=>`<tr class="click" data-act="coAccVend" data-id="${esc(r.v.id)}"><td><div class="who">${vendorAvatar(r.v)}<b>${esc(r.v.name)}</b></div></td><td class="num">${r.n}${r.open?`<small class="muted block">${r.open} open</small>`:''}</td><td class="num mono">${M(r.ordered)}</td><td class="num mono">${M(r.received)}</td><td class="num mono">${r.returned?M(r.returned):'—'}</td><td class="num mono"><b>${M(r.net)}</b></td><td class="num mono">${r.pending>0.5?M(r.pending):'—'}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th>Total</th><th class="num">${sum(rows,r=>r.n)}</th><th class="num">${M(T('ordered'))}</th><th class="num">${M(T('received'))}</th><th class="num">${M(T('returned'))}</th><th class="num">${M(T('net'))}</th><th class="num">${M(T('pending'))}</th></tr></tfoot></table></div>`
    :`<div class="card-b">${emptyBox('','No purchase orders yet',`POs issued from ${esc(co.name)} will be totalled here.`)}</div>`}</section>`}
A.coAccF=d=>{ui.f.cac=d.val;render()};
A.coAccVend=d=>{ui.f.vco=ui.f.cac||'main';ui.f.vt='statement';go('vendor',d.id)};
A.coAccXlsx=()=>{const sheets=coList().map(c=>{const rows=[['Vendor','GSTIN','POs','Open POs','Ordered (incl. GST)','Received','Returned','Net purchases','Still to receive']];
  for(const r of coAccData(c.id)) rows.push([r.v.name,r.v.gstin||'',r.n,r.open,Math.round(r.ordered*100)/100,Math.round(r.received*100)/100,Math.round(r.returned*100)/100,Math.round(r.net*100)/100,Math.round(r.pending*100)/100]);
  return {name:String(coShort(c)).slice(0,28),rows}});saveXlsx('company-accounts-'+today()+'.xlsx',sheets)};
{const prev=view;view=function(){if(ui.role==='hq'&&ui.view==='coacc') return vCoAcc();return prev.apply(this,arguments)}}
{const prev=navItems;navItems=function(){const n=prev();if(ui.role==='hq'&&coMulti()&&viewAllowed('coacc')){const i=n.findIndex(x=>x.v==='pos');n.splice(i>=0?i+1:n.length,0,{v:'coacc',l:'Company accounts',i:'chart'})}return n}}
Object.assign(ACT_PERM,{coEdit:'settings',coSave:'settings',coDel:'settings',coChg:'po_issue',coChgGo:'po_issue',coGenGo:'po_issue'});
