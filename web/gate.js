'use strict';
/* ================= GATE REGISTER AT HEADQUARTERS (9.49.0) =================
   A Gate executive post (HQ right "gate"; 9.49.1: the gates — HQ, factory, warehouse … — are set in his profile) records every consignment that comes in or goes out
   of the headquarters gate:
   - Inward  GI/26-27/0001: from a vendor against a PO (items still due are filled in), a return
     from a site, or anything else; vehicle, driver, challan / invoice no. and the items.
     The store then takes it in (GRN) — the entry shows "In store" by itself once a GRN is made
     against the same PO, or the store marks it taken in.
   - Outward GO/26-27/0001: against a store challan (DC) to a site, or anything else (repairs,
     returns to vendor, scrap). Returnable material is marked returned when it comes back.
   The register can be filtered, printed and downloaded; each entry prints a gate slip. */
S.gate=S.gate||[];
{const prev=rebuild;rebuild=function(){S.gate=Object.entries(store.cols.gate||{}).map(([id,d])=>Object.assign({},d,{id}));return prev.apply(this,arguments)}}
PERM_GROUPS.find(g=>/^Store/.test(g[0]))[1].push(['gate','Gate entries','Record inward and outward entries of material at the gates given in the profile (HQ, factory, warehouse …)']);
PERM_LABEL.gate='Gate entries';
PERM_GROUPS.find(g=>/^Store/.test(g[0]))[1].push(['gate_addstock','Gate pass for material not in stock','Special gate keeper: material lying in the store but never entered in its stock is added to the store and sent out in one step with the gate pass']);
PERM_LABEL.gate_addstock='Gate pass for material not in stock';
ROLE_PRESETS.push(['Gate executive','Headquarters staff at a gate (HQ, factory, warehouse …): records every item coming in and going out — party, vehicle, driver, challan / invoice and quantities',['gate']]);
// 9.49.2: the gates are HQ and the sites (factory, warehouse … are sites). A gate executive's profile
// ticks HQ and/or sites under "Sites this person can see"; he records only there. The admin sees all gates.
const myGates=()=>(ui.me&&ui.me.access&&ui.me.access.gates)||[];
const gateLabel=id=>id==='HQ'?'HQ':((S.projects.find(p=>p.id===id)||{}).name||id);
function gateNames(){return ['HQ',...S.projects.filter(p=>p.active!==false).map(p=>p.id)]}
function gateCode(id){if(id==='HQ') return 'HQ';const p=S.projects.find(x=>x.id===id);const c=String(p?(p.code||p.name):id).toUpperCase().replace(/[^A-Z0-9]/g,'');return /^[A-Z0-9]{1,6}$/.test(c)?c:(c.replace(/[0-9]/g,'').slice(0,3)+c.replace(/[^0-9]/g,'').slice(-3)).slice(0,6)||'G'}
const gateScope=()=>{const g=myGates();return (!isAdm()&&can('gate')&&g.length)?g:null};
HQ_VIEWS.push('gate');VIEW_PERM.gate=['gate','store','reports'];
TITLES.gate=['Gate register','Material coming in and going out at the headquarters gate'];
Object.assign(ACT_PERM,{gateNew:'gate',gateSave:'gate',gateCancel:'gate',gateCancelGo:'gate',gateStoreIn:['store','gate'],gateReturned:['gate','store']});
const gateOnly=()=>{const me=ui.me;if(!me||me.role!=='hq'||me.admin||me.viewer) return false;const ps=((me.access&&me.access.perms)||[]).filter(p=>p!=='gate'&&p!=='gate_addstock');return can('gate')&&!ps.length};

const GATE_DOCS=['Delivery challan','Tax invoice','Store challan (DC)','E-way bill','Gate pass','Returnable challan','Without document'];
const gateMine=()=>{const sc=gateScope();return sc?S.gate.filter(g=>sc.includes(g.gate)):S.gate};
const gateLive=()=>gateMine().filter(g=>g.status!=='cancelled');
// inward: in store yet? a GRN against the same PO made after the entry, or marked by the store
function gateStore(g){if(g.dir!=='in') return null;if(g.storeAt) return {ok:true,ref:g.storeRef||'',by:g.storeByName||''};
  if(g.cashId){const c=S.cashbuys.find(x=>x.id===g.cashId);return c&&c.status!=='cancelled'?{ok:true,ref:c.no||'cash purchase'}:{ok:false}}
  if(g.ddId){const x=S.dispatches.find(y=>y.id===g.ddId);return x&&(x.status==='delivered'||x.status==='short')?{ok:true,ref:'received at site'}:{ok:false}}
  if(g.poId){const gr=S.grns.filter(x=>x.poId===g.poId&&(x.at||0)>=(g.at||0)-6*36e5).sort((a,b)=>(a.at||0)-(b.at||0))[0];if(gr) return {ok:true,ref:gr.no||'',grn:true}}
  return {ok:false}}
function gateState(g){if(g.status==='cancelled') return {l:'Cancelled',t:'red'};
  if(g.dir==='in'){const s=gateStore(g);return s.ok?{l:'In store'+(s.ref?' · '+s.ref:''),t:'green'}:{l:'At gate — not in store',t:'amber'}}
  if(g.returnable) return g.returnedAt?{l:'Returned',t:'green'}:(g.retDate&&g.retDate<today()?{l:'Return overdue',t:'red'}:{l:'Out — to come back',t:'violet'});
  return {l:'Gone out',t:'blue'}}
const gateTime=g=>(g.time?g.time+' · ':'')+fd(g.date);
function nowHM(){const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}

/* ---------- the register ---------- */
function vGate(){const f=ui.f.gt||'today';const q=norm(ui.f.gq||'');const td=today();
  let rows=gateMine().slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.time||'').localeCompare(a.time||'')||(b.at||0)-(a.at||0));
  const cnt={today:rows.filter(g=>g.date===td).length,in:rows.filter(g=>g.dir==='in').length,out:rows.filter(g=>g.dir==='out').length,
    atgate:rows.filter(g=>g.dir==='in'&&g.status!=='cancelled'&&!gateStore(g).ok).length,ret:rows.filter(g=>g.dir==='out'&&g.returnable&&!g.returnedAt&&g.status!=='cancelled').length};
  rows=rows.filter(g=>f==='today'?g.date===td:f==='in'?g.dir==='in':f==='out'?g.dir==='out':f==='atgate'?(g.dir==='in'&&g.status!=='cancelled'&&!gateStore(g).ok):f==='ret'?(g.dir==='out'&&g.returnable&&!g.returnedAt&&g.status!=='cancelled'):true);
  const gts=[...new Set(gateMine().map(g=>g.gate).filter(Boolean))];if(ui.f.gg) rows=rows.filter(g=>g.gate===ui.f.gg);
  if(ui.f.gfrom) rows=rows.filter(g=>g.date>=ui.f.gfrom);if(ui.f.gto) rows=rows.filter(g=>g.date<=ui.f.gto);
  if(q) rows=rows.filter(g=>norm([g.no,g.party,g.vehicle,g.driver,g.docNo,g.poNo,g.dcNo,(g.lines||[]).map(l=>l.desc+' '+(l.spec||'')).join(' ')].join(' ')).includes(q));
  const ing=gateLive().filter(g=>g.date===td&&g.dir==='in').length,outg=gateLive().filter(g=>g.date===td&&g.dir==='out').length;
  return `<div class="toolbar">${can('gate')?`<button class="btn primary" data-act="gateNew" data-dir="in">${icon('dl')} Inward entry</button><button class="btn" data-act="gateNew" data-dir="out">${icon('truck')} Outward entry</button>`:''}<span class="spacer"></span>
    <input class="inp" style="max-width:240px" data-bind="f.gq" data-rerender="1" value="${esc(ui.f.gq||'')}" placeholder="Search no., party, vehicle, item…" aria-label="Search the gate register">
    <button class="btn" data-act="gatePrintReg">${icon('doc')} Print</button><button class="btn" data-act="gateXlsx">${icon('dl')} Download</button></div>
   <div class="kpis"><div class="kpi"><span class="k">Today in</span><span class="v">${ing}</span><span class="d">consignments</span></div><div class="kpi"><span class="k">Today out</span><span class="v">${outg}</span><span class="d">consignments</span></div>
    <div class="kpi" data-tone="amber"><span class="k">At gate, not in store</span><span class="v ${cnt.atgate?'t-amber':''}">${cnt.atgate}</span><span class="d">inward not yet taken in</span></div>
    <div class="kpi"><span class="k">Returnable out</span><span class="v">${cnt.ret}</span><span class="d">to come back</span></div></div>
   <div class="toolbar">${seg('gt',[['today',`Today (${cnt.today})`],['in',`Inward (${cnt.in})`],['out',`Outward (${cnt.out})`],['atgate',`At gate (${cnt.atgate})`],['ret',`Returnable (${cnt.ret})`],['all','All']],f)}
    <span class="small muted">From</span><input type="date" class="inp sm" style="max-width:150px" data-bind="f.gfrom" data-rerender="1" value="${esc(ui.f.gfrom||'')}" aria-label="From date"><span class="small muted">to</span><input type="date" class="inp sm" style="max-width:150px" data-bind="f.gto" data-rerender="1" value="${esc(ui.f.gto||'')}" aria-label="To date">${gts.length>1?`<span class="small muted">Gate</span>${seg('gg',[['','All gates'],...gts.map(g=>[g,gateLabel(g)])],ui.f.gg||'')}`:''}</div>
   <section class="card">${rows.length?`<div class="tw"><table class="t gate-t"><thead><tr><th>Entry</th><th>Time</th><th>From / to</th><th>Vehicle · driver</th><th>Document</th><th>Items</th><th>Status</th></tr></thead><tbody>
    ${rows.slice(0,300).map(g=>{const s=gateState(g);const ls=g.lines||[];return `<tr class="click" data-act="gateView" data-id="${g.id}"><td class="nowrap"><span class="gate-dir ${g.dir}">${g.dir==='in'?'IN':'OUT'}</span> <b class="mono">${esc(g.no||'')}</b>${g.gate?`<small class="muted block">${esc(gateLabel(g.gate))} gate</small>`:''}</td><td class="nowrap small">${esc(gateTime(g))}</td>
      <td><b>${esc(g.party||'')}</b>${g.cashNo?`<small class="muted block">Cash ${esc(g.cashNo)}</small>`:g.poNo?`<small class="muted block">${esc(g.poKind&&g.poKind!=='PO'?g.poKind+' · ':'PO ')}${esc(g.poNo)}</small>`:g.dcNo?`<small class="muted block">${esc(g.dcNo)}</small>`:''}</td><td class="small">${esc(g.vehicle||'—')}${g.driver?`<small class="muted block">${esc(g.driver)}${g.phone?' · '+esc(g.phone):''}</small>`:''}</td>
      <td class="small">${esc(g.docType||'')}${g.docNo?` <span class="mono">${esc(g.docNo)}</span>`:''}</td><td class="small">${ls.slice(0,2).map(l=>`${esc(l.desc)}${l.spec?' '+esc(l.spec):''} — <b>${fq(num(l.qty))} ${esc(l.unit||'')}</b>`).join('<br>')}${ls.length>2?`<small class="muted block">+ ${ls.length-2} more</small>`:''}</td>
      <td><span class="chip ${s.t}">${esc(s.l)}</span>${g.returnable&&g.dir==='out'&&!g.returnedAt&&g.retDate?`<small class="muted block">by ${fd(g.retDate)}</small>`:''}</td></tr>`}).join('')}</tbody></table></div>${rows.length>300?`<p class="small muted" style="padding:8px 14px">Showing the latest 300 — use the dates or search to narrow.</p>`:''}`
    :`<div class="card-b">${emptyBox('','No gate entries here',can('gate')?'Record material coming in with <b>Inward entry</b> and going out with <b>Outward entry</b>.':'Entries made by the gate keeper appear here.')}</div>`}</section>`}
A.gateXlsx=()=>{const rows=[['Entry no','Gate','In / out','Date','Time','From / to','Vehicle','Driver','Phone','Document','Doc no','Doc date','PO / challan','Item','Specification','Unit','Qty','Returnable','Return by','Status','Recorded by','Remarks']];
  for(const g of gateMine().slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.time||'').localeCompare(b.time||''))) for(const l of g.lines||[]) rows.push([g.no,g.gate?gateLabel(g.gate):'',g.dir==='in'?'Inward':'Outward',g.date,g.time||'',g.party,g.vehicle||'',g.driver||'',g.phone||'',g.docType||'',g.docNo||'',g.docDate||'',g.poNo||g.dcNo||'',l.desc,l.spec||'',l.unit||'',num(l.qty),g.returnable?'Yes':'',g.retDate||'',gateState(g).l,g.byName||'',g.remarks||'']);
  saveXlsx('gate-register-'+today()+'.xlsx',[{name:'Gate register',rows}])};
A.gatePrintReg=()=>{const f=ui.f.gt||'today';const td=today();let rows=gateMine().filter(g=>(!ui.f.gg||g.gate===ui.f.gg)).filter(g=>f==='today'?g.date===td:f==='in'?g.dir==='in':f==='out'?g.dir==='out':true);if(ui.f.gfrom) rows=rows.filter(g=>g.date>=ui.f.gfrom);if(ui.f.gto) rows=rows.filter(g=>g.date<=ui.f.gto);
  rows.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.time||'').localeCompare(b.time||''));const b='border:1px solid #bbb;padding:4px 6px;font-size:11.5px;vertical-align:top';
  printHtml('Gate register',`<h2 style="margin:0">${esc(company())} — Gate register${ui.f.gg?' · '+esc(gateLabel(ui.f.gg))+' gate':(gateScope()?' · '+esc(gateScope().map(gateLabel).join(', '))+' gate':'')}</h2><p style="margin:4px 0 10px;font-size:12px">${f==='today'?'Today, '+fd(td):[ui.f.gfrom&&'From '+fd(ui.f.gfrom),ui.f.gto&&'to '+fd(ui.f.gto)].filter(Boolean).join(' ')||'All entries'} · ${rows.length} entries</p>
   <table style="border-collapse:collapse;width:100%"><tr>${['Entry','Date · time','From / to','Vehicle · driver','Document','Items','Status'].map(h=>`<th style="${b};background:#eee;text-align:left">${h}</th>`).join('')}</tr>
   ${rows.map(g=>`<tr><td style="${b}"><b>${g.dir==='in'?'IN':'OUT'}</b> ${esc(g.no)}</td><td style="${b}">${esc(gateTime(g))}</td><td style="${b}">${esc(g.party)}${g.poNo?'<br>PO '+esc(g.poNo):g.dcNo?'<br>'+esc(g.dcNo):''}</td><td style="${b}">${esc(g.vehicle||'')}${g.driver?'<br>'+esc(g.driver):''}</td><td style="${b}">${esc(g.docType||'')} ${esc(g.docNo||'')}</td><td style="${b}">${(g.lines||[]).map(l=>`${esc(l.desc)}${l.spec?' '+esc(l.spec):''} — ${fq(num(l.qty))} ${esc(l.unit||'')}`).join('<br>')}</td><td style="${b}">${esc(gateState(g).l)}</td></tr>`).join('')}</table>`)};

/* ---------- new entry ---------- */
const gateBlank=()=>({desc:'',spec:'',unit:'Nos',qty:''});
A.gateNew=d=>{const dir=d&&d.dir==='out'?'out':'in';const gs=gateScope()||gateNames();openModal({type:'gateNew',d:{gate:(ui.f.gg&&gs.includes(ui.f.gg))?ui.f.gg:gs[0],dir,date:today(),time:nowHM(),src:'',poId:'',dcId:'',party:'',vehicle:'',driver:'',phone:'',docType:dir==='in'?'Delivery challan':'Gate pass',docNo:'',docDate:'',returnable:false,retDate:'',purpose:'',remarks:'',photos:[],lines:[gateBlank()]}})};
// open POs to the central store, and store challans not yet out of the gate
function gatePoOpts(){return S.pos.filter(p=>p.status!=='cancelled'&&!p.closed&&toStore(p)&&poProgress(p).pct<1-1e-9&&!(p.approval&&p.approval.status&&p.approval.status!=='approved')).sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,200)}
function gateDcOpts(){const out=new Set(S.gate.filter(g=>g.dcId&&g.status!=='cancelled').map(g=>g.dcId));const since=addDays(today(),-45);
  return S.dispatches.filter(x=>x.type==='store'&&x.status!=='cancelled'&&!out.has(x.id)&&(x.date||'')>=since).sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,200)}
/* 9.50.1: what can arrive at a gate — POs (HQ store), emergency purchases, direct orders with rates on the
   bill and vendor deliveries straight to a site, and cash purchases — matched to the gate */
const poKind=p=>p.emergency?'Emergency':(p.lines||[]).some(l=>l.rateOpen)?'Rates on bill':'PO';
function gateInOpts(gate){const hq=!gate||gate==='HQ';const used=new Set(S.gate.filter(g=>g.status!=='cancelled').map(g=>g.cashId||'').filter(Boolean));const since=addDays(today(),-30);
  const okPo=p=>p.status!=='cancelled'&&!p.closed&&!(p.approval&&p.approval.status&&p.approval.status!=='approved');
  const po=hq?gatePoOpts():[];
  const dd=hq?[]:S.dispatches.filter(x=>x.type==='direct'&&x.projectId===gate&&(x.status==='ordered'||x.status==='in_transit')).map(x=>({x,po:S.pos.find(p=>p.id===x.poId)})).filter(o=>o.po&&okPo(o.po)).sort((a,b)=>(b.x.at||0)-(a.x.at||0));
  const cashHere=c=>hq?c.location==='hq':(c.location==='site'&&c.projectId===gate),cash=S.cashbuys.filter(c=>!used.has(c.id)&&c.status!=='cancelled'&&c.status!=='rejected'&&c.status!=='draft'&&(c.date||'')>=since).sort((a,b)=>(cashHere(b)?1:0)-(cashHere(a)?1:0)||(b.at||0)-(a.at||0)).slice(0,100);
  const grp=(label,arr)=>arr.length?`<optgroup label="${esc(label)}">${arr.join('')}</optgroup>`:'';
  const poO=k=>po.filter(p=>poKind(p)===k).map(p=>`<option value="po:${p.id}">${esc(p.no)} · ${esc(p.vendorName||'')} · ${fd(p.date)}</option>`);
  const ddO=k=>dd.filter(o=>poKind(o.po)===k).map(o=>`<option value="dd:${o.x.id}">${esc(o.po.no)} · ${esc(o.po.vendorName||o.x.vendorName||'')}${o.x.status==='in_transit'?' · on the way':''}</option>`);
  return {html:grp('Purchase orders',hq?poO('PO'):ddO('PO'))+grp('Emergency purchases',hq?poO('Emergency'):ddO('Emergency'))+grp('Direct orders — rates on bill',hq?poO('Rates on bill'):ddO('Rates on bill'))
    +grp('Cash purchases (last 30 days)',cash.map(c=>`<option value="cash:${c.id}">${esc(c.no||'Cash')} · ${esc(c.shop||'')} · ${fd(c.date)}${cashHere(c)?'':' · entered for '+esc(cashWhere(c))}${c.byName?' · by '+esc(c.byName):''}</option>`)),n:po.length+dd.length+cash.length}}
CH.gateSrc=el=>{const m=ui.modal.d;const v=el.value;
  if(m.dir==='in'){m.src=v;m.poId='';m.ddId='';m.cashId='';const [t,id]=String(v).split(':');
    if(t==='dd'){const x=S.dispatches.find(y=>y.id===id);const po=x&&S.pos.find(p=>p.id===x.poId);if(x){m.ddId=x.id;m.poId=po?po.id:'';m.party=(po&&po.vendorName)||x.vendorName||'';m.vendorId=po?po.vendorId:'';m.docType='Delivery challan';
      m.vehicle=x.vehicle||m.vehicle;m.driver=x.driver||m.driver;m.lines=(x.lines||[]).map(l=>({desc:l.desc,spec:l.spec||'',unit:l.unit||'',qty:String(num(l.qty)),poKey:l.poKey})).filter(l=>num(l.qty)>0);if(!m.lines.length) m.lines=[gateBlank()]}render();return}
    if(t==='cash'){const c=S.cashbuys.find(y=>y.id===id);if(c){m.cashId=c.id;m.party=c.shop||'';m.vendorId=c.vendorId||'';m.docType='Tax invoice';m.docNo=c.billNo||m.docNo;m.docDate=c.date||'';m.lines=(c.lines||[]).map(l=>({desc:l.desc,spec:l.spec||'',unit:l.unit||'',qty:String(num(l.qty))}));if(!m.lines.length) m.lines=[gateBlank()]}render();return}
    m.poId=t==='po'?id:'';const po=S.pos.find(p=>p.id===m.poId);if(po){m.party=po.vendorName||(vend(po.vendorId)||{}).name||'';m.vendorId=po.vendorId;m.lines=(po.lines||[]).map(l=>({desc:l.desc,spec:l.spec||'',unit:l.unit||'',qty:String(Math.max(0,+(num(l.qty)-poRecv(po,l.key)).toFixed(3))),poKey:l.key})).filter(l=>num(l.qty)>0);if(!m.lines.length) m.lines=[gateBlank()];m.docType='Delivery challan'}}
  else{m.dcId=v;const x=S.dispatches.find(y=>y.id===v);if(x){m.party=projName(x.projectId)+' (site)';m.projectId=x.projectId;m.vehicle=x.vehicle||m.vehicle;m.driver=x.driver||m.driver;m.docType='Store challan (DC)';m.docNo=x.no||'';m.docDate=x.date||'';m.lines=(x.lines||[]).map(l=>({desc:l.desc,spec:l.spec||'',unit:l.unit||'',qty:String(num(l.qty))}));if(!m.lines.length) m.lines=[gateBlank()]}}
  render()};
A.gateDir=d=>{const m=ui.modal.d;if(m.dir===d.val) return;Object.assign(m,{dir:d.val,poId:'',dcId:'',docType:d.val==='in'?'Delivery challan':'Gate pass',docNo:'',lines:[gateBlank()],returnable:false});render()};
A.gateLineAdd=()=>{ui.modal.d.lines.push(gateBlank());render();setTimeout(()=>{const el=document.getElementById('gt-d-'+(ui.modal.d.lines.length-1));el&&el.focus()},30)};
A.gateLineDel=d=>{const ls=ui.modal.d.lines;ls.splice(+d.i,1);if(!ls.length) ls.push(gateBlank());render()};
A.gateGate=d=>{const m=ui.modal.d;m.gate=d.val;if(m.dir==='in'&&m.src){m.src='';m.poId='';m.ddId='';m.cashId='';m.lines=[gateBlank()]}if(m.add&&m.gate==='HQ') m.dest='site';if(m.toProjectId===m.gate) m.toProjectId='';render()};
/* 9.50.0: material lying in the store but never entered in its stock — add it and send it out in one step */
function gateAddBox(d){const hq=d.gate==='HQ';const sites=S.projects.filter(p=>p.active!==false&&p.id!==d.gate);
  return `<div class="f full gate-add ${d.add?'on':''}"><label class="check"><input type="checkbox" data-act="gateAddTick" ${d.add?'checked':''}><span><b>Material is in the ${esc(hq?'HQ store':gateLabel(d.gate)+' store')} but not entered in its stock</b><small class="muted block">It is first added to the store (existing stock) and sent out at once with this gate pass.</small></span></label>
   ${d.add?`<div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap">${seg('gdest',hq?[['site','To a site']]:[['site','To another site / store'],['outside','Outside — repair, contractor, vendor']],d.dest||'site','gateDest')}</div>
    ${(d.dest||'site')==='site'?`<div class="f" style="margin-top:8px"><label for="gt-to">Goes to *</label><select class="inp" id="gt-to" data-bind="modal.d.toProjectId"><option value="">— choose the site —</option>${sites.map(p=>`<option value="${p.id}" ${d.toProjectId===p.id?'selected':''}>${esc(p.name||p.code)} · ${esc(p.code||'')}</option>`).join('')}</select><small class="muted">${hq?'A store challan (DC) is made; the site receives it under Receive material.':'A site transfer (STI) in transit is made; the site receives it under Receive material.'}</small></div>`:''}`:''}</div>`}
A.gateAddTick=()=>{const m=ui.modal.d;m.add=!m.add;if(m.add){m.dest=m.dest||'site';m.docType='Gate pass'}render()};
A.gateDest=d=>{const m=ui.modal.d;m.dest=d.val;if(d.val==='site') m.returnable=false;render()};
A.gateRet=d=>{ui.modal.d.returnable=d.val==='1';render()};
CH.gateItem=el=>{const i=+el.dataset.i;const l=ui.modal.d.lines[i];const it=D.itemMap&&D.itemMap[slug(l.desc)];if(it&&!l.unitSet) l.unit=it.unit||l.unit;render()};
function gateModal(m){const d=m.d;const busy=ui.busy?'disabled':'';const inw=d.dir==='in';
  const inO=inw?gateInOpts(d.gate):null;const srcSel=inw?`<select class="inp" id="gt-src" data-act-change="gateSrc"><option value="">— none of these (site return, sample, other) —</option>${inO.html.replace(`value="${d.src}"`,`value="${d.src}" selected`)}</select>`
    :`<select class="inp" id="gt-src" data-act-change="gateSrc"><option value="">— not against a store challan (repair, return to vendor, scrap, other) —</option>${gateDcOpts().map(x=>`<option value="${x.id}" ${d.dcId===x.id?'selected':''}>${esc(x.no)} · to ${esc(projName(x.projectId))} · ${fd(x.date)}</option>`).join('')}</select>`;
  const items=catalogItems().slice(0,3000);
  return wrap(inw?'Inward entry at the gate':'Outward entry at the gate',`<div class="row" style="margin-bottom:10px">${seg('gdir',[['in','Inward — coming in'],['out','Outward — going out']],d.dir,'gateDir')}</div>
   ${(()=>{const gs=gateScope()||gateNames();return gs.length>1?(gs.length>6?`<div class="f full" style="margin-bottom:8px"><label for="gt-gate">Gate</label><select class="inp" id="gt-gate" data-bind="modal.d.gate">${gs.map(g=>`<option value="${esc(g)}" ${d.gate===g?'selected':''}>${esc(gateLabel(g))}</option>`).join('')}</select></div>`:`<div class="f full" style="margin-bottom:8px"><label>Gate</label>${seg('ggate',gs.map(g=>[g,gateLabel(g)]),d.gate,'gateGate')}</div>`):`<p class="small muted" style="margin:0 0 8px">Gate: <b>${esc(gateLabel(d.gate||gs[0]))}</b></p>`})()}
   <div class="fields"><div class="f full"><label for="gt-src">${inw?'Against PO / emergency purchase / direct order / cash purchase':'Against store challan'}</label>${srcSel}<small class="muted">${inw?(inO.n?'Choosing one fills in the vendor and the items due; change the quantities to what actually came.':'Nothing is due at this gate now.'):'Choosing a challan fills in the site, vehicle and items.'}</small></div>
    ${field('Date','modal.d.date',d.date,'type="date"')}${field('Time','modal.d.time',d.time,'type="time"')}
    ${!inw&&d.add&&d.dest==='site'?'':field(inw?'Received from (vendor / site / person) *':'Sent to (site / vendor / person) *','modal.d.party',d.party,'list="gt-parties" placeholder="'+(inw?'e.g. Sharma Traders':'e.g. AFD-Manali site')+'"')}
    <datalist id="gt-parties">${S.vendors.map(v=>`<option value="${esc(v.name)}">`).join('')}${S.projects.filter(p=>p.active!==false).map(p=>`<option value="${esc((p.name||p.code)+' (site)')}">`).join('')}</datalist>
    ${field('Vehicle no.','modal.d.vehicle',d.vehicle,'placeholder="HP 01 A 1234" style="text-transform:uppercase"')}${field('Driver / carrier','modal.d.driver',d.driver)}${field('Driver phone','modal.d.phone',d.phone,'inputmode="tel"')}
    <div class="f"><label for="${fid('modal.d.docType')}">Document</label><select class="inp" id="${fid('modal.d.docType')}" data-bind="modal.d.docType">${GATE_DOCS.map(t=>`<option ${d.docType===t?'selected':''}>${esc(t)}</option>`).join('')}</select></div>
    ${d.docType!=='Without document'?field('Document no.','modal.d.docNo',d.docNo)+field('Document date','modal.d.docDate',d.docDate,'type="date"'):''}
    ${!inw&&!d.dcId&&can('gate_addstock')&&!isAdm()?gateAddBox(d):''}
    ${inw||(d.add&&d.dest==='site')?'':`<div class="f full"><label>Returnable?</label>${seg('gret',[['0','No — goes out for good'],['1','Yes — will come back (repair, hire, testing)']],d.returnable?'1':'0','gateRet')}</div>${d.returnable?field('Expected back by','modal.d.retDate',d.retDate,'type="date"')+field('Purpose','modal.d.purpose',d.purpose,'placeholder="e.g. pump for repair"'):''}`}</div>
   <h3 class="h3" style="margin:14px 0 6px">Items ${inw?'that came in':'going out'}</h3>
   <datalist id="gt-items">${items.map(i=>`<option value="${esc(i.desc)}">`).join('')}</datalist>
   <div class="tw"><table class="t gate-lines"><thead><tr><th>Item</th><th>Specification / size</th><th>Unit</th><th class="num">Qty</th><th></th></tr></thead><tbody>
   ${d.lines.map((l,i)=>`<tr><td><input class="inp sm" id="gt-d-${i}" data-bind="modal.d.lines.${i}.desc" data-act-change="gateItem" data-i="${i}" value="${esc(l.desc)}" list="gt-items" placeholder="Type or pick" aria-label="Item ${i+1}">${gateLineTag(d,l,i)}</td>
     <td><input class="inp sm" data-bind="modal.d.lines.${i}.spec" value="${esc(l.spec||'')}" aria-label="Specification ${i+1}"></td><td><input class="inp sm" style="max-width:80px" data-bind="modal.d.lines.${i}.unit" value="${esc(l.unit||'')}" aria-label="Unit ${i+1}"></td>
     <td class="num"><input class="inp sm num" style="max-width:100px" inputmode="decimal" data-bind="modal.d.lines.${i}.qty" value="${esc(l.qty)}" aria-label="Quantity ${i+1}"></td><td><button class="btn sm ghost" data-act="gateLineDel" data-i="${i}" aria-label="Remove item ${i+1}">${icon('trash')}</button></td></tr>${d.ni&&d.ni.i===i?`<tr class="gate-ni"><td colspan="5">${cashItemPanel(d,i)}${gateSimBar(d)}</td></tr>`:''}`).join('')}</tbody></table></div>
   <div class="row" style="margin-top:6px"><button class="btn sm" data-act="gateLineAdd">${icon('plus')} Add item</button></div>
   <div class="fields" style="margin-top:12px"><div class="f full"><label for="gt-rem">Remarks</label><textarea class="inp" id="gt-rem" data-bind="modal.d.remarks" rows="2" placeholder="${inw?'e.g. 2 bundles short, packing damaged, sealed':'e.g. sent with Mr. Verma'}">${esc(d.remarks||'')}</textarea></div>
    <div class="f full"><label>Photos (challan, vehicle, material)</label>${photoPicker('modal.d.photos',d.photos,{multi:true,label:'Add photo'})}</div></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="gateSave" ${busy}>${icon('check')} Save ${inw?'inward':'outward'} entry</button>`)}
A.gateSave=async()=>{const d=ui.modal.d;if(d.ni) return toast('Save or cancel the item window first.','err');
  if(d.dir==='out'&&d.add&&!d.dcId){const bad=d.lines.findIndex(l=>String(l.desc||'').trim()&&!cqItemInfo(l.desc));
    if(bad>=0){A.cashINew({i:bad});return toast(`Item ${bad+1} “${d.lines[bad].desc}” is not in the item list. Choose it from the list, or add it as a new item with its category and unit — then it can be added to the store.`,'err')}}const lines=d.lines.map(l=>({desc:String(l.desc||'').trim(),spec:String(l.spec||'').trim(),unit:String(l.unit||'').trim(),qty:num(l.qty),...(l.poKey?{poKey:l.poKey}:{})})).filter(l=>l.desc||l.qty);
  if(!String(d.party||'').trim()&&!(d.dir==='out'&&d.add&&(d.gate==='HQ'||(d.dest||'site')==='site'))) return toast(d.dir==='in'?'Enter from whom the material came.':'Enter to whom the material goes.','err');
  if(!lines.length) return toast('Add the items.','err');const bad=lines.find(l=>!l.desc||!(l.qty>0));if(bad) return toast(bad.desc?'Enter the quantity of '+bad.desc+'.':'Every item needs a name.','err');
  if(d.dir==='out'&&d.returnable&&!d.retDate) return toast('Enter by when the material will come back.','err');
  if(d.dir==='out'&&d.add&&!d.dcId){if(!d.gate) return toast('Choose the gate.','err');const dest=d.gate==='HQ'?'site':(d.dest||'site');if(dest==='site'&&!d.toProjectId) return toast('Choose the site the material goes to.','err');
    const store=d.gate==='HQ'?'the HQ store':gateLabel(d.gate)+' store';const to=dest==='site'?projName(d.toProjectId):String(d.party||'').trim();
    return confirmBox({title:'Add to the store and send out',body:`<p>${lines.length} item${lines.length>1?'s':''} will be <b>added to ${esc(store)}</b> as existing stock and <b>sent out to ${esc(to)}</b> at once:</p><ul class="small">${lines.map(l=>`<li>${fq(l.qty)} ${esc(l.unit)} ${esc(l.desc)}${l.spec?' '+esc(l.spec):''}</li>`).join('')}</ul><p class="small muted">The store's stock does not change in the end; the record shows the material came from the store.</p>`,yes:'Add and send out',
      onYes:async()=>{const r=await run(()=>api('/api/gate/addout',{series:'GO-'+gateCode(d.gate),gate:d.gate,date:d.date||today(),time:d.time||'',dest,toProjectId:dest==='site'?d.toProjectId:'',party:d.party||'',vehicle:d.vehicle||'',driver:d.driver||'',phone:d.phone||'',
        docType:d.docType||'Gate pass',docNo:d.docType==='Without document'?'':(d.docNo||''),docDate:d.docType==='Without document'?'':(d.docDate||''),returnable:dest==='outside'&&!!d.returnable,retDate:d.retDate||'',purpose:d.purpose||'',remarks:d.remarks||'',photos:d.photos||[],
        lines:lines.map(l=>({desc:l.desc,spec:l.spec,unit:l.unit||'Nos',qty:l.qty,itemKey:itemKey(l.desc,l.spec,l.unit||'Nos'),cat:classify(l.desc,l.spec).cat}))}),null);
        if(r&&r.ok){closeModal();toast(`${r.no}: added to the store (${r.osNo}) and sent out${r.outNo?' with '+r.outNo:''}`)}}})}
  const po=d.dir==='in'&&d.poId?S.pos.find(p=>p.id===d.poId):null;const dc=d.dir==='out'&&d.dcId?S.dispatches.find(x=>x.id===d.dcId):null;
  if(!d.gate) return toast('Choose the gate.','err');
  let no='';const ok=await run(async()=>{no=await allocNo((d.dir==='in'?'GI':'GO')+'-'+gateCode(d.gate),S.gate);
    await setDoc('gate',newId(),{no,gate:d.gate,dir:d.dir,date:d.date||today(),time:d.time||'',party:String(d.party).trim(),vendorId:po?po.vendorId:(d.vendorId||''),toProjectId:dc?dc.projectId:(d.projectId||''),
      poId:po?po.id:'',poNo:po?po.no:'',...(d.dir==='in'&&d.ddId?{ddId:d.ddId,poKind:po?poKind(po):''}:{}),...(d.dir==='in'&&po&&!d.ddId?{poKind:poKind(po)}:{}),...(d.dir==='in'&&d.cashId?(()=>{const c=S.cashbuys.find(x=>x.id===d.cashId);return {cashId:d.cashId,cashNo:c?c.no:''}})():{}),dcId:dc?dc.id:'',dcNo:dc?dc.no:'',vehicle:String(d.vehicle||'').toUpperCase().trim(),driver:String(d.driver||'').trim(),phone:String(d.phone||'').trim(),
      docType:d.docType||'',docNo:d.docType==='Without document'?'':String(d.docNo||'').trim(),docDate:d.docType==='Without document'?'':(d.docDate||''),
      returnable:d.dir==='out'&&!!d.returnable,retDate:d.dir==='out'&&d.returnable?d.retDate:'',purpose:d.dir==='out'&&d.returnable?String(d.purpose||'').trim():'',
      lines,remarks:String(d.remarks||'').trim(),photos:d.photos||[],by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()})},null);
  if(ok!==false){closeModal();toast(`${no} recorded — ${d.dir==='in'?'material at the gate; the store takes it in':'material out of the gate'}`)}};

/* ---------- one entry: view, slip, store, return, cancel ---------- */
A.gateView=d=>openModal({type:'gateView',id:d.id});
function gateViewModal(m){const g=S.gate.find(x=>x.id===m.id);if(!g) return wrap('Gate entry','<p>Not found.</p>','<button class="btn" data-act="closeModal">Close</button>');const s=gateState(g);const st=gateStore(g);const live=g.status!=='cancelled';
  const kv=(k,v)=>v?`<div><span class="small muted">${k}</span><div>${v}</div></div>`:'';
  return wrap(`${g.dir==='in'?'Inward':'Outward'} ${esc(g.no)}`,`<div class="row" style="gap:8px;margin-bottom:10px"><span class="gate-dir ${g.dir}">${g.dir==='in'?'IN':'OUT'}</span><span class="chip ${s.t}">${esc(s.l)}</span><span class="small muted">${g.gate?esc(gateLabel(g.gate))+' gate · ':''}${esc(gateTime(g))} · recorded by ${esc(g.byName||'')}</span></div>
   <div class="gate-kv">${kv(g.dir==='in'?'Received from':'Sent to','<b>'+esc(g.party)+'</b>')}${kv('Purchase order',g.poNo?`<button class="link" data-act="go" data-v="po" data-p="${g.poId}">${esc(g.poNo)}</button>`:'')}${kv('Store challan',esc(g.dcNo||''))}
    ${kv('Vehicle',esc(g.vehicle||''))}${kv('Driver',esc([g.driver,g.phone].filter(Boolean).join(' · ')))}${kv('Document',esc([g.docType,g.docNo,g.docDate&&fd(g.docDate)].filter(Boolean).join(' · ')))}
    ${g.returnable?kv('Returnable',`back by ${fd(g.retDate)}${g.purpose?' · '+esc(g.purpose):''}${g.returnedAt?` · <b>returned ${fd(new Date(g.returnedAt).toISOString().slice(0,10))}</b>${g.returnRef?' ('+esc(g.returnRef)+')':''}`:''}`):''}
    ${g.addedToStore?kv('Added to store',`${esc(g.osNo||'')} — found in the store, not in stock before; ${g.dcNo?'sent with store challan '+esc(g.dcNo):g.stiNo?'sent with site transfer '+esc(g.stiNo):'sent out'}`):''}${g.dir==='in'&&st.ok?kv('Store',`taken in${st.ref?' · '+esc(st.ref):''}${st.by?' by '+esc(st.by):''}`):''}${g.status==='cancelled'?kv('Cancelled',esc(g.cancelNote||'')):''}</div>
   <div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th>#</th><th>Item</th><th>Specification</th><th class="num">Qty</th><th>Unit</th></tr></thead><tbody>${(g.lines||[]).map((l,i)=>`<tr><td>${i+1}</td><td>${esc(l.desc)}</td><td>${esc(l.spec||'')}</td><td class="num"><b>${fq(num(l.qty))}</b></td><td>${esc(l.unit||'')}</td></tr>`).join('')}</tbody></table></div>
   ${g.remarks?`<p style="margin-top:8px"><b>Remarks:</b> ${esc(g.remarks)}</p>`:''}${(g.photos||[]).length?`<div class="row" style="gap:6px;margin-top:8px">${g.photos.map(p=>`<a href="/files/${esc(p)}" target="_blank" rel="noopener"><img src="/files/${esc(p)}" alt="Photo" style="height:64px;border-radius:6px"></a>`).join('')}</div>`:''}`,
   `<button class="btn" data-act="closeModal">Close</button><button class="btn" data-act="gateSlip" data-id="${g.id}">${icon('doc')} Print gate slip</button>
    ${live&&g.dir==='in'&&!st.ok&&(can('store')||can('gate'))?`<button class="btn primary" data-act="gateStoreIn" data-id="${g.id}">${icon('check')} Taken into store</button>`:''}
    ${live&&g.dir==='out'&&g.returnable&&!g.returnedAt&&(can('gate')||can('store'))?`<button class="btn primary" data-act="gateReturned" data-id="${g.id}">${icon('check')} Material came back</button>`:''}
    ${live&&can('gate')&&!(g.dir==='in'&&st.ok)&&!g.returnedAt?`<button class="btn ghost danger" data-act="gateCancel" data-id="${g.id}">Cancel entry</button>`:''}`)}
A.gateStoreIn=d=>{const g=S.gate.find(x=>x.id===d.id);if(!g) return;confirmBox({title:'Taken into store · '+g.no,body:'<p>The store has received this consignment. Enter the GRN or store reference, if any.</p>',note:'GRN / store reference',noteVal:'',yes:'Mark taken into store',
  onYes:async m=>{if(await run(()=>updDoc('gate',g.id,{storeAt:Date.now(),storeBy:ui.uid,storeByName:(ui.me&&ui.me.name)||'',storeRef:String(m.noteVal||'').trim().slice(0,80)}),g.no+' taken into store')) closeModal()}})};
A.gateReturned=d=>{const g=S.gate.find(x=>x.id===d.id);if(!g) return;confirmBox({title:'Material came back · '+g.no,body:`<p>${esc((g.lines||[]).map(l=>fq(num(l.qty))+' '+(l.unit||'')+' '+l.desc).join(', '))} sent to ${esc(g.party)} has come back through the gate.</p>`,note:'Inward entry / challan no. (optional)',noteVal:'',yes:'Mark returned',
  onYes:async m=>{if(await run(()=>updDoc('gate',g.id,{returnedAt:Date.now(),returnedBy:ui.uid,returnedByName:(ui.me&&ui.me.name)||'',returnRef:String(m.noteVal||'').trim().slice(0,80)}),g.no+' marked returned')) closeModal()}})};
A.gateCancel=d=>{const g=S.gate.find(x=>x.id===d.id);if(!g) return;confirmBox({title:'Cancel '+g.no+'?',body:'<p>The entry stays in the register, marked cancelled. Give the reason (e.g. entered twice, wrong vehicle).</p>',note:'Reason *',noteVal:'',yes:'Cancel entry',danger:true,
  onYes:async m=>{const r=String(m.noteVal||'').trim();if(!r) return toast('Give the reason.','err');if(await run(()=>updDoc('gate',g.id,{status:'cancelled',cancelNote:r,cancelBy:ui.uid,cancelAt:Date.now()}),g.no+' cancelled')) closeModal()}})};
A.gateSlip=d=>{const g=S.gate.find(x=>x.id===d.id);if(!g) return;const c=S.config||{};const b='border:1px solid #999;padding:5px 7px;font-size:12.5px';
  printHtml('Gate slip '+g.no,`<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #333;padding-bottom:6px">${c.logo?`<img src="/files/${esc(c.logo)}" style="height:44px">`:''}<div style="text-align:right"><div style="font-size:18px;font-weight:800">${esc(company())}</div><div style="font-size:11.5px;white-space:pre-line">${esc(c.hqAddress||'')}</div></div></div>
   <h2 style="text-align:center;margin:10px 0 2px">${g.dir==='in'?'GATE INWARD SLIP':(g.returnable?'RETURNABLE GATE PASS':'GATE OUTWARD SLIP')}</h2>${g.gate?`<p style="text-align:center;margin:0 0 10px;font-size:13px"><b>${esc(gateLabel(g.gate))} gate</b></p>`:''}
   <table style="border-collapse:collapse;width:100%;margin-bottom:8px"><tr><td style="${b}"><b>No.</b> ${esc(g.no)}</td><td style="${b}"><b>Date · time</b> ${esc(gateTime(g))}</td></tr>
    <tr><td style="${b}"><b>${g.dir==='in'?'Received from':'Sent to'}</b> ${esc(g.party)}</td><td style="${b}"><b>${g.poNo?'PO':g.dcNo?'Challan':'Ref.'}</b> ${esc(g.poNo||g.dcNo||'—')}</td></tr>
    <tr><td style="${b}"><b>Vehicle</b> ${esc(g.vehicle||'—')}</td><td style="${b}"><b>Driver</b> ${esc([g.driver,g.phone].filter(Boolean).join(' · ')||'—')}</td></tr>
    <tr><td style="${b}" colspan="2"><b>Document</b> ${esc([g.docType,g.docNo,g.docDate&&fd(g.docDate)].filter(Boolean).join(' · '))}${g.returnable?` &nbsp; <b>Returnable — back by ${fd(g.retDate)}</b>${g.purpose?' ('+esc(g.purpose)+')':''}`:''}</td></tr></table>
   <table style="border-collapse:collapse;width:100%"><tr>${['#','Item','Specification','Qty','Unit'].map(h=>`<th style="${b};background:#eee;text-align:left">${h}</th>`).join('')}</tr>${(g.lines||[]).map((l,i)=>`<tr><td style="${b}">${i+1}</td><td style="${b}">${esc(l.desc)}</td><td style="${b}">${esc(l.spec||'')}</td><td style="${b};text-align:right"><b>${fq(num(l.qty))}</b></td><td style="${b}">${esc(l.unit||'')}</td></tr>`).join('')}</table>
   ${g.remarks?`<p style="font-size:12.5px"><b>Remarks:</b> ${esc(g.remarks)}</p>`:''}
   <table style="width:100%;margin-top:50px;font-size:12px"><tr><td>Gate executive<br><b>${esc(g.byName||'')}</b></td><td style="text-align:center">Driver / carrier</td><td style="text-align:right">${g.dir==='in'?'Store in-charge':'Authorised by'}</td></tr></table>`)};

{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(m&&m.type==='gateNew') return gateModal(m);if(m&&m.type==='gateView') return gateViewModal(m);return prev.apply(this,arguments)}}
{const prev=view;view=function(){if(ui.role==='hq'&&ui.view==='gate') return vGate();if(ui.role==='hq'&&ui.view==='dashboard'&&gateOnly()) return vGate();return prev.apply(this,arguments)}}
{const prev=navItems;navItems=function(){const n=prev();if(ui.role==='hq'&&viewAllowed('gate')){const atg=can('store')||isAdm()?gateMine().filter(g=>g.dir==='in'&&g.status!=='cancelled'&&!gateStore(g).ok).length:0;
  const i=n.findIndex(x=>x.v==='store');const it={v:'gate',l:'Gate register',i:'truck',b:atg};if(gateOnly()) return [{g:'Gate'},it];n.splice(i>=0?i+1:Math.min(2,n.length),0,it)}return n}}
// the store is told what is waiting at the gate; the gate executive what has not come back
{const prev=alerts;alerts=function(){const o=prev();if(ui.role!=='hq') return o;
  const wait=gateMine().filter(g=>g.dir==='in'&&g.status!=='cancelled'&&!gateStore(g).ok&&Date.now()-(g.at||0)>2*36e5);
  if(wait.length&&(can('store')||isAdm())) o.push({tone:'amber',i:'truck',t:`${wait.length} inward consignment${wait.length>1?'s':''} at the gate not taken into store`,s:wait.slice(0,3).map(g=>g.no+' '+g.party).join(' · '),v:'gate'});
  const od=gateMine().filter(g=>g.dir==='out'&&g.returnable&&!g.returnedAt&&g.status!=='cancelled'&&g.retDate&&g.retDate<today());
  if(od.length&&(can('gate')||can('store'))) o.push({tone:'red',i:'clock',t:`${od.length} returnable item${od.length>1?'s':''} not back`,s:od.slice(0,3).map(g=>g.no+' '+g.party).join(' · '),v:'gate'});
  return o}}

/* ---------- the profile of a gate executive: HQ and the sites are his gates (9.49.2) ---------- */
const ugIsGate=a=>a&&!a.admin&&(a.perms||[]).includes('gate');
{const prev=modalHtml;modalHtml=function(){let h=prev.apply(this,arguments);const m=ui.modal;if(!m||m.type!=='user'||!m.d||m.d.role!=='hq') return h;const a=m.d.acc;if(!ugIsGate(a)) return h;
  h=h.replace('<label>Sites this person can see</label>','<label>Gates — HQ and the sites this person records at</label>');
  if(a.scope==='some'){const k='<div class="proj-pick">';const i=h.indexOf(k);if(i>=0) h=h.slice(0,i+k.length)+`<label class="perm sm ${a.gateHQ?'on':''}"><input type="checkbox" data-act="userGateHQ" ${a.gateHQ?'checked':''}><span><b>HQ — Headquarters</b><small>HQ gate</small></span></label>`+h.slice(i+k.length)}
  else{const k='<small class="muted">Demands, site stock and dispatches of other sites stay hidden.';const i=h.indexOf(k);if(i>=0) h=h.slice(0,i)+'<small class="muted block" style="margin:6px 0">All sites: he records at every gate, HQ included. Choose <b>Only selected sites</b> to give him HQ and / or particular sites (factory, warehouse …).</small>'+h.slice(i)}
  return h}}
A.userGateHQ=()=>{const a=ui.modal.d.acc;a.gateHQ=!a.gateHQ;render()};
{const prev=A.editUser;A.editUser=function(d){const r=prev.apply(this,arguments);const a=ui.modal&&ui.modal.d&&ui.modal.d.acc;if(a&&ugIsGate(a)){const gs=a.gates||[];a.gateHQ=gs.includes('HQ');if(gs.length&&a.scope!=='some'){a.scope='some';a.projects=gs.filter(g=>g!=='HQ'&&S.projects.some(p=>p.id===g))}}return r}}
const ugGatesOf=a=>!ugIsGate(a)?[]:(a.scope==='some'?(a.gateHQ?['HQ']:[]).concat(a.projects||[]):[]);
{const prev=A.saveUser;A.saveUser=async function(){const u=ui.modal&&ui.modal.d;const a=u&&u.acc;
  if(u&&u.role==='hq'&&ugIsGate(a)&&a.scope==='some'){if(!a.gateHQ&&!(a.projects||[]).length) return toast('Tick HQ and / or the sites this person records at.','err');
    if(!(a.projects||[]).length){a.scope='all';try{return await prev.apply(this,arguments)}finally{if(ui.modal&&ui.modal.d===u) a.scope='some'}}}
  return prev.apply(this,arguments)}}
// the gates go with the login's access when it is saved from the user window
{const prev=api;api=function(url,body,method){const m=ui.modal;if(url==='/api/users'&&body&&body.access&&!body.access.admin&&m&&m.type==='user'&&m.d&&m.d.acc){const a=m.d.acc;body=Object.assign({},body,{access:Object.assign({},body.access,{gates:ugGatesOf(Object.assign({},a,{scope:a.gateHQ&&!(a.projects||[]).length?'some':a.scope}))})})}return prev.call(this,url,body,method)}}
// "Gate executive · Factory gate" instead of "· all sites"
{const prev=accessSummary;accessSummary=function(u){const a=u&&u.access;if(u&&u.role==='hq'&&!u.admin&&a&&(a.gates||[]).length&&(a.perms||[]).includes('gate')) return (a.role||'Gate executive')+' · '+a.gates.join(', ')+' gate';return prev.apply(this,arguments)}}

/* ---------- items at the gate come from the item list (9.52.0) ----------
   Each line has the item-list window of the cash bill: search the list (with its drop-downs —
   dia, class, material, make …), or set up a new item with category, unit, sizes and varieties.
   Material added to the store at the gate must be a listed item. Items a gate executive adds are
   marked "added at gate — to check": HQ confirms them, completes HSN / GST, or converts them
   into an existing item in Item catalogue → Tidy item names. */
function gateLineTag(d,l,i){if(d.ni&&d.ni.i===i) return '';const desc=String(l.desc||'').trim();const it=desc&&cqItemInfo(desc);const need=d.dir==='out'&&d.add&&!d.dcId;
  if(!desc) return `<div><button type="button" class="linkish small" data-act="cashINew" data-i="${i}">${icon('search','xs')} Choose from item list</button></div>`;
  if(it) return `<div class="small"><span class="t-green">${icon('check','xs')} In item list · ${esc(catName(it.category))}</span>${cqHasDrop(it)?` · <button type="button" class="linkish small" data-act="cashINew" data-i="${i}">type / size</button>`:''}</div>`;
  return `<div class="small"><span class="${need?'t-red':'t-amber'}">${icon('alert','xs')} Not in item list</span> · <button type="button" class="linkish small" data-act="cashINew" data-i="${i}">choose or add it</button></div>`}
// a new item: show the listed items with a similar name first
function gateSimBar(d){const n=d.ni;if(!n||!n.pick||n.pick.kind!=='new') return '';const q=String(n.q||'').trim();if(q.length<3) return '';
  const toks=norm(q).split(' ').filter(t=>t.length>1);const sig=typeof simSig==='function'?simSig(q,''):null;
  const hits=D.items.filter(it=>!it.hidden&&norm(it.desc)!==norm(q)&&((sig&&typeof simSig==='function'&&(()=>{const s2=simSig(it.desc,it.spec||'');return s2&&s2.key&&sig.key&&s2.key===sig.key})())||toks.filter(t=>norm(it.desc).includes(t)).length>=Math.max(1,Math.ceil(toks.length*0.6)))).slice(0,5);
  if(!hits.length) return '';
  return `<div class="notice warn gate-dym">${icon('alert')}<span><b>Did you mean one of these?</b> They are already in the item list — using one keeps a single name for the same material.<br>${hits.map(it=>`<button type="button" class="btn sm" data-act="cqChoose" data-k="cat" data-id="${esc(it.id)}">${esc(it.desc)}${it.spec?' <span class="muted small">'+esc(it.spec)+'</span>':''}</button>`).join(' ')}</span></div>`}
// items set up at the gate are marked for checking at HQ
{const prev=api;api=function(url,body,method){const m=ui.modal;if(url==='/api/cash/quick'&&body&&body.kind==='item'&&m&&m.type==='gateNew') body=Object.assign({},body,{via:'gate'});return prev.call(this,url,body,method)}}
const gateNewItems=()=>(S.catalogList||[]).filter(c=>c&&c.review&&c.addedVia==='gate'&&!c.hidden);
function gateItemUses(it){const n=norm(it.desc);const ks=new Set();for(const g of S.gate) for(const l of g.lines||[]) if(norm(l.desc)===n) ks.add(itemKey(l.desc,l.spec||'',l.unit||''));return [...ks]}
function gateNewItemsCard(){const list=gateNewItems();if(!list.length||!(isAdm()||can('masters_items'))) return '';
  return `<section class="card" id="gate-newitems"><div class="card-h"><h2>New items added at the gate — to check</h2><span class="sub">${list.length} item${list.length>1?'s':''} · confirm, complete HSN / GST, or convert into an existing item</span></div>
   <div class="tw"><table class="t"><thead><tr><th>Item</th><th>Category · unit</th><th>Drop-downs</th><th>Added by</th><th></th></tr></thead><tbody>${list.map(it=>{const ks=gateItemUses(it);return `<tr><td><b>${esc(it.desc)}</b>${it.spec?`<small class="muted block">${esc(it.spec)}</small>`:''}</td><td class="small">${esc(catName(it.category))} · ${esc(it.unit||'')}${it.hsn?'<br>HSN '+esc(it.hsn):'<br><span class="t-amber">HSN / GST to fill</span>'}</td>
     <td class="small">${(it.attrs||[]).map(a=>esc(a.name)).join(', ')||'—'}${(it.sizes||[]).length?`<br>${(it.sizes||[]).length} sizes`:''}</td><td class="small">${esc(it.addedBy||'')}<br>${it.at?fd(new Date(it.at).toISOString().slice(0,10)):''}</td>
     <td class="num nowrap"><button class="btn sm" data-act="editItem" data-id="${esc(it.id)}">${icon('edit')} Check &amp; edit</button> ${ks.length?`<button class="btn sm" data-act="itemConv" data-k="${esc(ks[0])}" title="Convert it into an existing item — stock, transfers and gate passes move to that name">${icon('layers')} Convert</button> `:''}<button class="btn sm primary" data-act="gateItemOk" data-id="${esc(it.id)}">${icon('check')} OK</button></td></tr>`}).join('')}</tbody></table></div></section>`}
A.gateItemOk=d=>{const it=(S.catalogList||[]).find(c=>c.id===d.id);if(!it) return;run(()=>updDoc('catalog',it.id,{review:false,checkedBy:(ui.me&&ui.me.name)||'',checkedAt:Date.now()}),`“${it.desc}” checked`)};
ACT_PERM.gateItemOk='masters_items';
{const prev=vSimNames;vSimNames=function(){return gateNewItemsCard()+prev.apply(this,arguments)}}
{const prev=alerts;alerts=function(){const o=prev();if(ui.role==='hq'&&(isAdm()||can('masters_items'))){const n=gateNewItems().length;if(n) o.push({tone:'amber',i:'layers',t:`${n} new item${n>1?'s':''} added at the gate to check`,s:gateNewItems().slice(0,3).map(x=>x.desc).join(' · '),v:'simnames'})}return o}}
// the item-list window works for the gate executive too
for(const k of ['cashINew','cashICancel','cashISave','cqChoose','cqPick','cqSize','cqVarAdd','cqVarDel','cqVarPreset','cqStdSizes','cqRe']){const v=ACT_PERM[k];if(Array.isArray(v)&&!v.includes('gate')) ACT_PERM[k]=v.concat(['gate'])}

/* ---------- the administrator moves a gate entry to another site (9.63.0) ----------
   An inward or outward entry recorded at the wrong gate (or, for an outward entry, sent to the wrong site)
   is moved: the gate it belongs to, and the site an outward consignment goes to. The entry keeps its number;
   the move is noted on it (from, by, when, reason). Purchase orders, store stock and challans already made
   with the entry are not changed by this. */
A.gateMove=d=>{const g=S.gate.find(x=>x.id===d.id);if(!g) return;openModal({type:'gateMove',id:g.id,d:{gate:g.gate||'HQ',toProjectId:g.toProjectId||'',note:''}})};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='gateMove') return prev.apply(this,arguments);const g=S.gate.find(x=>x.id===m.id);if(!g) return prev.apply(this,arguments);const d=m.d;
  const opts=(v,list,lbl)=>list.map(id=>`<option value="${esc(id)}" ${v===id?'selected':''}>${esc(lbl(id))}</option>`).join('');
  const linked=[g.poNo&&'purchase order '+g.poNo,g.dcNo&&'store challan '+g.dcNo,g.stiNo&&'site transfer '+g.stiNo,g.osNo&&'stock entry '+g.osNo,g.dir==='in'&&(gateStore(g)||{}).ok&&'store receipt'].filter(Boolean);
  return wrap(`Change site · ${esc(g.no)}`,`<p class="small muted">${g.dir==='in'?'Inward':'Outward'} entry of ${fd(g.date)} · ${esc(g.party||'')} · now at <b>${esc(gateLabel(g.gate||'HQ'))}</b> gate${g.toProjectId?` · goes to <b>${esc(projName(g.toProjectId))}</b>`:''}</p>
   <div class="fields"><div class="f full"><label for="gm-gate">${g.dir==='in'?'Came in at (site / gate) *':'Went out from (site / gate) *'}</label><select class="inp" id="gm-gate" data-bind="modal.d.gate" data-rerender="1">${opts(d.gate,gateNames(),id=>id==='HQ'?'HQ (head office)':projLabel(id))}</select></div>
    ${g.dir==='out'&&g.toProjectId?`<div class="f full"><label for="gm-to">Goes to site</label><select class="inp" id="gm-to" data-bind="modal.d.toProjectId" data-rerender="1">${opts(d.toProjectId,S.projects.filter(p=>p.active!==false).map(p=>p.id),projLabel)}</select></div>`:''}
    <div class="f full"><label for="f-modal-d-note">Reason *</label><textarea class="inp" id="f-modal-d-note" data-bind="modal.d.note" rows="2" placeholder="e.g. entered at HQ by mistake — material came to the factory">${esc(d.note||'')}</textarea></div></div>
   ${linked.length?`<div class="notice warn">${icon('alert')}<span>This entry is linked to ${esc(linked.join(', '))}. Only the gate entry moves; correct those separately if needed.</span></div>`:''}`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="gateMoveSave" ${ui.busy?'disabled':''}>${icon('check')} Move entry</button>`)}}
A.gateMoveSave=async()=>{const m=ui.modal,d=m.d;const g=S.gate.find(x=>x.id===m.id);if(!g) return;const note=String(d.note||'').trim();
  const same=d.gate===(g.gate||'HQ')&&(d.toProjectId||'')===(g.toProjectId||'');if(same) return toast('Choose another site.','err');if(!note) return toast('Write the reason.','err');
  const patch={gate:d.gate,moves:[...(g.moves||[]),{from:g.gate||'HQ',to:d.gate,toFrom:g.toProjectId||'',toTo:d.toProjectId||'',note,by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()}]};
  if(g.dir==='out'&&g.toProjectId&&d.toProjectId&&d.toProjectId!==g.toProjectId){patch.toProjectId=d.toProjectId;const old=projName(g.toProjectId);if(String(g.party||'').startsWith(old)) patch.party=projName(d.toProjectId)+String(g.party).slice(old.length)}
  if(await run(()=>updDoc('gate',g.id,patch),`${g.no} moved to ${gateLabel(d.gate)}${patch.toProjectId?' → '+projName(patch.toProjectId):''}`)){ui.modal={type:'gateView',id:g.id};render()}};
// the button in the entry window, and the move history
{const prev=gateViewModal;gateViewModal=function(m){let h=prev.apply(this,arguments);const g=S.gate.find(x=>x.id===m.id);if(!g) return h;
  if((g.moves||[]).length) h=h.replace('<div class="tw" style="margin-top:10px">',`<div class="notice info small" style="margin-top:8px">${icon('swap')}<span>${g.moves.map(x=>`Moved from <b>${esc(gateLabel(x.from))}</b> to <b>${esc(gateLabel(x.to))}</b>${x.toTo&&x.toTo!==x.toFrom?` (goes to ${esc(projName(x.toTo))})`:''} by ${esc(x.byName||'')} on ${esc(fdt(x.at))} — ${esc(x.note)}`).join('<br>')}</span></div><div class="tw" style="margin-top:10px">`);
  if(isAdm()&&!(typeof isRO==='function'&&isRO())) h=h.replace(`<button class="btn" data-act="gateSlip" data-id="${g.id}">`,`<button class="btn" data-act="gateMove" data-id="${g.id}">${icon('swap')} Change site</button><button class="btn" data-act="gateSlip" data-id="${g.id}">`);
  return h}}
Object.assign(ACT_PERM,{gateMove:'__admin',gateMoveSave:'__admin'});

/* ---------- a cash purchase taken in at a gate goes into that gate's store (9.64.0) ----------
   A person with cash buys in the market and brings the goods to the factory (or HQ, or a site). When the gate
   records the inward against the cash purchase, the goods are in the store of that gate's site — no approval is
   waited for; the approver reviews the purchase afterwards. */
{const prev=rebuild;rebuild=function(){const r=prev.apply(this,arguments);try{const at={};for(const g of S.gate||[]) if(g.cashId&&g.dir==='in'&&g.status!=='cancelled'&&!at[g.cashId]) at[g.cashId]=g;
  for(const c of S.cashbuys){const g=at[c.id];if(!g) continue;c.viaGate={no:g.no,gate:g.gate,at:g.at};if(g.gate==='HQ'){if(c.location!=='hq'){c.enteredFor={location:c.location,projectId:c.projectId};c.location='hq'}}
    else if(c.location!=='site'||c.projectId!==g.gate){c.enteredFor={location:c.location,projectId:c.projectId};c.location='site';c.projectId=g.gate;c.storeId='main'}}}catch(e){}return r}}
{const prev=cashCard;cashCard=function(c){const h=prev.apply(this,arguments);if(!c.viaGate) return h;const k='<div class="card-b">';const i=h.indexOf(k);
  return i<0?h:h.slice(0,i+k.length)+`<div class="notice ok small">${icon('truck')}<span>Taken in at the <b>${esc(gateLabel(c.viaGate.gate))}</b> gate (${esc(c.viaGate.no)}) — in the ${esc(c.viaGate.gate==='HQ'?'HQ store':gateLabel(c.viaGate.gate)+' store')}${c.enteredFor?`; it was entered for ${esc(c.enteredFor.location==='hq'?'the HQ store':projName(c.enteredFor.projectId))}`:''}.</span></div>`+h.slice(i+k.length)}}

/* ---------- the administrator adds documents to a saved gate entry (9.70.0) ----------
   Any inward or outward entry — even a cancelled one — can be given more documents later: the invoice that
   came after the material, an e-way bill, a weighment slip, a returnable challan signed at the site, photos.
   Each addition keeps its type, number, date, note, who added it and when; nothing already on the entry is
   changed. */
const GATE_XDOCS=['Tax invoice','Delivery challan','E-way bill','Weighment slip','Store challan (DC)','Returnable challan','Gate pass','Lorry receipt (LR)','Test certificate','Photo','Other'];
A.gateDocs=d=>{const g=S.gate.find(x=>x.id===d.id);if(!g) return;openModal({type:'gateDocs',id:g.id,d:{type:'Tax invoice',no:'',date:'',note:'',files:[]}})};
A.gateDocType=d=>{ui.modal.d.type=d.val;render()};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='gateDocs') return prev.apply(this,arguments);const g=S.gate.find(x=>x.id===m.id);if(!g) return prev.apply(this,arguments);const d=m.d;
  return wrap(`Add documents · ${esc(g.no)}`,`<p class="small muted">${g.dir==='in'?'Inward':'Outward'} · ${fd(g.date)} · ${esc(g.party||'')}${g.status==='cancelled'?' · <b>cancelled entry</b>':''}. What is already on the entry stays as it is; this is added to it.</p>
   <div class="fields"><div class="f full"><label for="gd-type">Document *</label><select class="inp" id="gd-type" data-bind="modal.d.type" data-rerender="1">${GATE_XDOCS.map(t=>`<option ${d.type===t?'selected':''}>${t}</option>`).join('')}</select></div>
    ${d.type==='Photo'?'':field('Number','modal.d.no',d.no,'placeholder="e.g. invoice no."')}${d.type==='Photo'?'':field('Date','modal.d.date',d.date,'type="date"')}
    <div class="f full"><label>Files *</label>${photoPicker('modal.d.files',d.files,{doc:true})}</div>
    <div class="f full"><label for="f-modal-d-note">Note</label><textarea class="inp" id="f-modal-d-note" data-bind="modal.d.note" rows="2" placeholder="e.g. invoice received from the vendor on 15 Dec">${esc(d.note||'')}</textarea></div></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="gateDocsSave" ${ui.busy||ui.uploading?'disabled':''}>${icon('check')} Add to entry</button>`)}}
A.gateDocsSave=async()=>{const m=ui.modal,d=m.d;const g=S.gate.find(x=>x.id===m.id);if(!g) return;if(!(d.files||[]).length) return toast('Add the file — a photo or PDF of the document.','err');
  const x={type:d.type,no:String(d.no||'').trim(),date:d.date||'',note:String(d.note||'').trim(),files:d.files,by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()};
  if(await run(()=>updDoc('gate',g.id,{extraDocs:[...(g.extraDocs||[]),x]}),`${x.type} added to ${g.no}`)){ui.modal={type:'gateView',id:g.id};render()}};
const gateFileLink=f=>/\.pdf$/i.test(f)?`<a class="chip plain" href="/files/${esc(f)}" target="_blank" rel="noopener">${icon('doc','xs')} PDF</a>`:`<a href="/files/${esc(f)}" target="_blank" rel="noopener"><img src="/files/${esc(f)}" alt="Document" style="height:54px;border-radius:6px"></a>`;
{const prev=gateViewModal;gateViewModal=function(m){let h=prev.apply(this,arguments);const g=S.gate.find(x=>x.id===m.id);if(!g) return h;
  const x=g.extraDocs||[];if(x.length){const block=`<div class="gate-xdocs" style="margin-top:10px"><b>Documents added later</b>${x.map(e=>`<div class="row tight" style="gap:8px;margin-top:6px;flex-wrap:wrap;align-items:center"><span class="chip violet plain">${esc(e.type)}</span>${e.no?`<span class="mono small">${esc(e.no)}</span>`:''}${e.date?`<span class="small">${fd(e.date)}</span>`:''}${(e.files||[]).map(gateFileLink).join('')}<small class="muted">${esc(e.note||'')}${e.note?' · ':''}added by ${esc(e.byName||'')} · ${esc(fdt(e.at))}</small></div>`).join('')}</div>`;
    const i=h.lastIndexOf('</div>',h.indexOf('<button class="btn" data-act="closeModal">Close</button>'));h=i>0?h.slice(0,i)+block+h.slice(i):h+block}
  if(isAdm()&&!(typeof isRO==='function'&&isRO())) h=h.replace(`<button class="btn" data-act="gateSlip" data-id="${g.id}">`,`<button class="btn" data-act="gateDocs" data-id="${g.id}">${icon('ul')} Add documents</button><button class="btn" data-act="gateSlip" data-id="${g.id}">`);
  return h}}
Object.assign(ACT_PERM,{gateDocs:'__admin',gateDocsSave:'__admin'});

/* ---------- the administrator corrects date, time and quantities of a saved gate entry (9.71.0) ----------
   For any entry, even one taken into store or cancelled. Gate quantities are the register's record only;
   store stock comes from the GRN / store challan, so it is not changed here. Every correction is kept. */
A.gateEdit=d=>{const g=S.gate.find(x=>x.id===d.id);if(!g) return;openModal({type:'gateEdit',id:g.id,d:{date:g.date||'',time:g.time||'',note:'',lines:(g.lines||[]).map(l=>({qty:String(num(l.qty))}))}})};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='gateEdit') return prev.apply(this,arguments);const g=S.gate.find(x=>x.id===m.id);if(!g) return prev.apply(this,arguments);const d=m.d;
  return wrap(`Correct entry · ${esc(g.no)}`,`<p class="small muted">${g.dir==='in'?'Inward':'Outward'} · ${esc(g.party||'')}${g.status==='cancelled'?' · <b>cancelled entry</b>':''}. This corrects the gate register only — store stock comes from the GRN / store challan and does not change here.</p>
   <div class="fields">${field('Date *','modal.d.date',d.date,'type="date"')}${field('Time','modal.d.time',d.time,'type="time"')}</div>
   <div class="tw" style="margin-top:8px"><table class="t"><thead><tr><th>#</th><th>Item</th><th>Unit</th><th class="num">Was</th><th class="num">Qty</th></tr></thead><tbody>
   ${(g.lines||[]).map((l,i)=>`<tr><td>${i+1}</td><td>${esc(l.desc)}${l.spec?` <small class="muted">${esc(l.spec)}</small>`:''}</td><td>${esc(l.unit||'')}</td><td class="num muted">${fq(num(l.qty))}</td><td class="num"><input class="inp sm num" style="max-width:110px" inputmode="decimal" id="ge-q-${i}" data-bind="modal.d.lines.${i}.qty" value="${esc(d.lines[i].qty)}" aria-label="Quantity of ${esc(l.desc)}"></td></tr>`).join('')}</tbody></table></div>
   <div class="fields"><div class="f full"><label for="f-modal-d-note">Reason *</label><textarea class="inp" id="f-modal-d-note" data-bind="modal.d.note" rows="2" placeholder="e.g. challan showed 100 bags, 98 actually came">${esc(d.note||'')}</textarea></div></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="gateEditSave" ${ui.busy?'disabled':''}>${icon('check')} Save correction</button>`)}}
A.gateEditSave=async()=>{const m=ui.modal,d=m.d;const g=S.gate.find(x=>x.id===m.id);if(!g) return;const note=String(d.note||'').trim();
  if(!d.date) return toast('Enter the date.','err');
  const lines=(g.lines||[]).map((l,i)=>Object.assign({},l,{qty:num(d.lines[i].qty)}));const bad=lines.find(l=>!(l.qty>0));if(bad) return toast('Enter the quantity of '+bad.desc+'.','err');
  const ch=[];if(d.date!==(g.date||'')) ch.push(`date ${fd(g.date)} → ${fd(d.date)}`);if((d.time||'')!==(g.time||'')) ch.push(`time ${g.time||'—'} → ${d.time||'—'}`);
  (g.lines||[]).forEach((l,i)=>{if(num(l.qty)!==lines[i].qty) ch.push(`${l.desc} ${fq(num(l.qty))} → ${fq(lines[i].qty)} ${l.unit||''}`.trim())});
  if(!ch.length) return toast('Nothing changed.','err');if(!note) return toast('Give the reason for the correction.','err');
  const e={changes:ch,note,by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()};
  if(await run(()=>updDoc('gate',g.id,{date:d.date,time:d.time||'',lines,edits:[...(g.edits||[]),e]}),`${g.no} corrected`)){ui.modal={type:'gateView',id:g.id};render()}};
{const prev=gateViewModal;gateViewModal=function(m){let h=prev.apply(this,arguments);const g=S.gate.find(x=>x.id===m.id);if(!g) return h;
  const x=g.edits||[];if(x.length){const block=`<div class="gate-edits" style="margin-top:10px"><b>Corrections</b>${x.map(e=>`<div class="small" style="margin-top:4px">${esc(e.changes.join('; '))} <small class="muted">— ${esc(e.note||'')} · by ${esc(e.byName||'')} · ${esc(fdt(e.at))}</small></div>`).join('')}</div>`;
    const i=h.lastIndexOf('</div>',h.indexOf('<button class="btn" data-act="closeModal">Close</button>'));h=i>0?h.slice(0,i)+block+h.slice(i):h+block}
  if(isAdm()&&!(typeof isRO==='function'&&isRO())) h=h.replace(`<button class="btn" data-act="gateDocs" data-id="${g.id}">`,`<button class="btn" data-act="gateEdit" data-id="${g.id}">${icon('edit')} Edit qty / date</button><button class="btn" data-act="gateDocs" data-id="${g.id}">`);
  return h}}
Object.assign(ACT_PERM,{gateEdit:'__admin',gateEditSave:'__admin'});
