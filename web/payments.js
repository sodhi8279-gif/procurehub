'use strict';
/* Payments (9.84.0): pay vendors, contractors and others, and keep one running account for each.
   Vendors:     billed = goods received against their POs (HQ store and at sites) less returns.
   Contractors: billed = approved sub-contract running bills (net payable); paying a bill in full marks it paid.
   Others:      transporters, consultants, labour, electricity, rent … — enter their bill (optional) and payments.
   Balance = billed − (paid + TDS). Account shows every bill and payment with the running balance; print it.
   Server: payments.go (HQ; the administrator and people with the right "payments" enter them). */
S.payments=S.payments||[];
{const prev=rebuild;rebuild=function(){S.payments=Object.entries(store.cols.payments||{}).map(([id,d])=>Object.assign({},d,{id}));return prev.apply(this,arguments)}}
PERM_GROUPS.push(['Payments',[['payments','Enter payments','Pay vendors, contractors and others; see each party’s account and print statements']]]);
PERM_LABEL.payments='Enter payments';
TITLES.payments=['Payments','Vendors, contractors and others — what is due, what is paid, and each party’s account'];
VIEW_PERM.payments=['payments','site_accounts','reports'];HQ_VIEWS.push('payments');
const PAY_HEADS=['Transport / freight','Consultant','Labour','Electricity','Water','Rent','Repairs & maintenance','Hire charges','Testing','Government fees','Insurance','Other'];
const payCan=()=>!isViewer()&&(isAdm()||can('payments'));
const payAmt=p=>num(p.amount)+num(p.tds);
const payIsPay=p=>(p.kind||'pay')==='pay';
const payLast=L=>L.slice().sort((a,b)=>a.date<b.date?1:-1)[0];
const payR=x=>Math.round(num(x)*100)/100;
{const prev=navItems;navItems=function(){const n=prev();if(ui.role!=='hq'||!viewAllowed('payments')) return n;const it={v:'payments',l:'Payments',i:'cash'};
  let i=n.findIndex(x=>x.g==='Accounts');if(i>=0) n.splice(i+1,0,it);else{i=n.findIndex(x=>x.v==='cash');n.splice(i<0?n.length:i+1,0,it)}return n}}
{const prev=view;view=function(){if(ui.view==='payments'&&ui.role==='hq') return vPay();return prev.apply(this,arguments)}}

/* ---------- accounts ---------- */
function payVendors(){const ids=new Set([...S.pos.filter(p=>p.status!=='cancelled').map(p=>p.vendorId),...S.payments.filter(p=>p.to==='vendor').map(p=>p.vendorId)].filter(Boolean));
  return [...ids].map(vid=>{const v=S.vendors.find(x=>x.id===vid)||{};const D2=vendorData(vid);const billed=payR(D2.received-D2.returned);const pays=S.payments.filter(p=>p.to==='vendor'&&p.vendorId===vid&&payIsPay(p));const paid=payR(pays.reduce((s,p)=>s+payAmt(p),0));
    return {key:'v:'+vid,to:'vendor',vid,name:v.name||'—',sub:[v.city,v.phone].filter(Boolean).join(' · '),billed,paid,bal:payR(billed-paid),last:payLast(pays),D2,pays}}).filter(r=>r.billed>0.5||r.paid>0.5)}
function payBillPaid(b){return payR(S.payments.filter(p=>p.to==='contractor'&&p.billId===b.id&&payIsPay(p)).reduce((s,p)=>s+payAmt(p),0))}
function payContractors(){const m={};const key=(p,h)=>p+'|'+h;
  for(const b of S.subcon||[]) if(b.kind==='bill'&&(b.status==='approved'||b.status==='paid')) (m[key(b.projectId,b.headId)]=m[key(b.projectId,b.headId)]||[]).push(b);
  for(const p of S.payments) if(p.to==='contractor') m[key(p.projectId,p.headId)]=m[key(p.projectId,p.headId)]||[];
  return Object.entries(m).map(([k,bills])=>{const [pid,hid]=k.split('|');const pays=S.payments.filter(p=>p.to==='contractor'&&p.projectId===pid&&p.headId===hid&&payIsPay(p));const linked=new Set(pays.map(p=>p.billId).filter(Boolean));
    const legacy=bills.filter(b=>b.status==='paid'&&!linked.has(b.id));const billed=payR(bills.reduce((s,b)=>s+num(b.net),0));const paid=payR(pays.reduce((s,p)=>s+payAmt(p),0)+legacy.reduce((s,b)=>s+num(b.net),0));
    return {key:'c:'+k,to:'contractor',pid,hid,name:typeof scHeadName==='function'?scHeadName(pid,hid):hid,sub:projLabel(pid),billed,paid,bal:payR(billed-paid),last:payLast(pays),bills,legacy,pays}})}
function payOthers(){const m={};for(const p of S.payments) if(p.to==='other'){const k=norm(p.payee);(m[k]=m[k]||{name:p.payee,head:p.head,items:[]}).items.push(p)}
  return Object.entries(m).map(([k,x])=>{const bills=x.items.filter(p=>p.kind==='bill');const pays=x.items.filter(payIsPay);const billed=payR(bills.reduce((s,p)=>s+num(p.amount),0));const paid=payR(pays.reduce((s,p)=>s+payAmt(p),0));
    return {key:'o:'+k,to:'other',payee:x.name,name:x.name,sub:x.head||'',billed,paid,bal:payR(billed-paid),hasBills:bills.length>0,last:payLast(pays),items:x.items,pays}})}
function payParty(key){const t=key.slice(0,1);const L=t==='v'?payVendors():t==='c'?payContractors():payOthers();return L.find(r=>r.key===key)}

/* ---------- page ---------- */
function vPay(){const t=ui.f.payt||'vendor';const q=norm(ui.f.payq||'');const only=ui.f.payo!=='all';const cur=today().slice(0,7);
  const V=payVendors(),C=payContractors(),O=payOthers();const due=L=>L.reduce((s,r)=>s+Math.max(0,r.bal),0);
  const month=S.payments.filter(p=>payIsPay(p)&&String(p.date||'').slice(0,7)===cur);
  const kp=`<div class="kpis"><div class="kpi" data-tone="blue"><span class="k">Due to vendors</span><span class="v">${fM(due(V))}</span><span class="d">${V.filter(r=>r.bal>0.5).length} vendors · goods received less paid</span></div><div class="kpi" data-tone="violet"><span class="k">Due to contractors</span><span class="v">${fM(due(C))}</span><span class="d">approved running bills less paid</span></div><div class="kpi" data-tone="orange"><span class="k">Due to others</span><span class="v">${fM(due(O))}</span><span class="d">bills entered less paid</span></div><div class="kpi" data-tone="green"><span class="k">Paid this month</span><span class="v">${fM(month.reduce((s,p)=>s+payAmt(p),0))}</span><span class="d">${month.length} payment${month.length===1?'':'s'}</span></div></div>`;
  const bar=`<div class="toolbar">${seg('payt',[['vendor',`Vendors (${V.length})`],['contractor',`Contractors (${C.length})`],['other',`Others (${O.length})`],['all','All payments']],t)}<input class="inp auto" id="f-payq" data-bind="f.payq" data-rerender="1" value="${esc(ui.f.payq||'')}" placeholder="Search name" aria-label="Search name">
    ${t!=='all'?seg('payo',[['due','With balance'],['all','Everyone']],only?'due':'all','payOnly'):''}<span class="spacer"></span>${payCan()?`${t==='other'?`<button class="btn" data-act="payNew" data-to="other" data-kind="bill">${icon('doc')} Enter a bill</button>`:''}<button class="btn primary" data-act="payNew" data-to="${t==='all'?'vendor':t}">${icon('plus')} Record payment</button>`:''}</div>`;
  if(t==='all'){const L=S.payments.filter(p=>!q||norm([p.payee,(S.vendors.find(v=>v.id===p.vendorId)||{}).name,p.ref,p.note].join(' ')).includes(q)).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.at||0)-(a.at||0));
    return kp+bar+`<section class="card">${L.length?`<div class="tw"><table class="t"><thead><tr><th>Date</th><th>To</th><th>Against</th><th class="num">Amount</th><th class="num">TDS</th><th>Mode</th><th>By</th><th></th></tr></thead><tbody>${L.map(p=>`<tr><td class="nowrap">${fd(p.date)}</td><td><b>${esc(payName(p))}</b><small class="block muted">${esc(payToLbl(p))}</small></td><td class="small">${esc(payAgainst(p))}</td><td class="num mono">${p.kind==='bill'?'<span class="muted">bill</span> ':''}${money(p.amount)}</td><td class="num mono">${num(p.tds)?money(p.tds):''}</td><td class="small">${esc(p.mode||'')}${p.ref?' · '+esc(p.ref):''}</td><td class="small muted">${esc(p.byName||'')}</td><td class="num">${payCan()?`<button class="btn sm ghost" data-act="payDel" data-id="${p.id}" aria-label="Delete">${icon('trash')}</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:`<div class="card-b">${emptyBox('','No payments yet','Record each payment to a vendor, contractor or anyone else here; every party then has a running account.')}</div>`}</section>`}
  const L=(t==='vendor'?V:t==='contractor'?C:O).filter(r=>(!q||norm(r.name+' '+r.sub).includes(q))&&(!only||r.bal>0.5||(t==='other'&&!r.hasBills))).sort((a,b)=>b.bal-a.bal);
  const hd=t==='vendor'?'Received (billable)':t==='contractor'?'Approved bills':'Bills entered';
  return kp+bar+`<section class="card">${L.length?`<div class="tw"><table class="t"><thead><tr><th>${t==='vendor'?'Vendor':t==='contractor'?'Contractor':'Pay to'}</th><th class="num">${hd}</th><th class="num">Paid</th><th class="num">Balance</th><th>Last paid</th><th></th></tr></thead><tbody>${L.map(r=>`<tr><td><b>${esc(r.name)}</b><small class="block muted">${esc(r.sub)}</small></td><td class="num mono">${t==='other'&&!r.hasBills?'<span class="muted">—</span>':money(r.billed)}</td><td class="num mono">${money(r.paid)}</td><td class="num mono">${t==='other'&&!r.hasBills?'<span class="muted">—</span>':`<b class="${r.bal>0.5?'t-red':''}">${money(Math.max(0,r.bal))}</b>${r.bal<-0.5?`<small class="block muted">advance ${money(-r.bal)}</small>`:''}`}</td><td class="small">${r.last?fd(r.last.date)+' · '+money(payAmt(r.last)):'<span class="muted">never</span>'}</td>
    <td class="num nowrap">${payCan()?`<button class="btn sm primary" data-act="payNew" data-key="${esc(r.key)}">Pay</button> `:''}<button class="btn sm ghost" data-act="payAcct" data-key="${esc(r.key)}">Account</button></td></tr>`).join('')}</tbody></table></div>`
    :`<div class="card-b">${emptyBox('',only?'Nothing due here':'No accounts yet',t==='vendor'?'Vendors appear once goods are received against their purchase orders or a payment is entered.':t==='contractor'?'Contractors appear once a sub-contract running bill is approved.':'Enter a bill or a payment to a transporter, consultant or anyone else.')}</div>`}</section>`}
A.payOnly=d=>{ui.f.payo=d.val;render()};
const payName=p=>p.to==='vendor'?((S.vendors.find(v=>v.id===p.vendorId)||{}).name||'Vendor'):p.to==='contractor'?(typeof scHeadName==='function'?scHeadName(p.projectId,p.headId):'Contractor'):(p.payee||'');
const payToLbl=p=>p.to==='vendor'?'Vendor':p.to==='contractor'?'Contractor · '+projLabel(p.projectId):(p.head||'Other');
function payAgainst(p){if(p.to==='vendor'&&p.poId){const po=S.pos.find(x=>x.id===p.poId);return po?'PO '+po.no:'PO'}if(p.to==='contractor'&&p.billId){const b=(S.subcon||[]).find(x=>x.id===p.billId);return b?'Bill '+(b.no||''):'Bill'}
  if(p.kind==='bill') return 'Bill '+(p.billNo||'');return p.billNo?'Bill '+p.billNo:(p.to==='contractor'?'Advance / on account':'On account')}

/* ---------- record a payment ---------- */
A.payNew=d=>{const r=d.key?payParty(d.key):null;const to=r?r.to:(d.to||'vendor');
  const x={to,kind:d.kind||'pay',vendorId:r&&r.vid||'',projectId:r&&r.pid||'',headId:r&&r.hid||'',payee:r&&r.payee||'',head:(r&&r.to==='other'&&r.sub)||'',poId:'',billId:d.billId||'',billNo:'',amount:d.amt||'',tds:'',date:today(),mode:'NEFT',ref:'',note:''};
  if(r&&r.bal>0.5&&x.kind==='pay'&&!d.amt) x.amount=String(Math.round(r.bal));
  openModal({type:'payM',d:x})};
A.payTo=d=>{const m=ui.modal.d;Object.assign(m,{to:d.val,vendorId:'',projectId:'',headId:'',payee:'',poId:'',billId:'',kind:'pay'});render()};
A.payKind=d=>{ui.modal.d.kind=d.val;render()};A.payMode=d=>{ui.modal.d.mode=d.val;render()};
CH.paySel=()=>{const d=ui.modal.d;if(d.to==='contractor'&&d.billId){const b=S.subcon.find(x=>x.id===d.billId);if(b) d.amount=String(Math.max(0,Math.round(num(b.net)-payBillPaid(b))))}render()};
function payDue(d){const k=d.to==='vendor'&&d.vendorId?'v:'+d.vendorId:d.to==='contractor'&&d.projectId&&d.headId?'c:'+d.projectId+'|'+d.headId:d.to==='other'&&d.payee?'o:'+norm(d.payee):'';const r=k&&payParty(k);return r?r.bal:null}
function mPay(m,busy){const d=m.d;const bill=d.kind==='bill';let who='';
  if(d.to==='vendor'){const vs=S.vendors.filter(v=>v.active!==false||v.id===d.vendorId).sort((a,b)=>String(a.name).localeCompare(b.name));const pos=d.vendorId?S.pos.filter(p=>p.vendorId===d.vendorId&&p.status!=='cancelled').sort((a,b)=>(b.at||0)-(a.at||0)):[];
    who=flF('Vendor *',flSel('modal.d.vendorId',vs.map(v=>({v:v.id,l:v.name})),d.vendorId,'— choose —','data-rerender="1"'))+flF('Against',flSel('modal.d.poId',[{v:'',l:'On account / advance'}].concat(pos.map(p=>({v:p.id,l:'PO '+p.no+' · '+fd(p.date||'')+' · '+money0(poTotals(p).total)}))),d.poId))}
  else if(d.to==='contractor'){const sites=S.projects.filter(p=>p.active!==false||p.id===d.projectId);const hs=d.projectId?projHeads(d.projectId,true).filter(h=>h.active!==false||h.id===d.headId):[];
    const bills=d.headId?(S.subcon||[]).filter(b=>b.kind==='bill'&&b.projectId===d.projectId&&b.headId===d.headId&&(b.status==='approved'||(b.status==='paid'&&b.id===d.billId))):[];
    who=flF('Site *',flSel('modal.d.projectId',sites.map(p=>({v:p.id,l:projLabel(p.id)})),d.projectId,'— choose —','data-rerender="1"'))+flF('Contractor *',flSel('modal.d.headId',hs.map(h=>({v:h.id,l:h.name})),d.headId,'— choose —','data-rerender="1"'))
      +flF('Against',`<select class="inp" id="f-modal-d-billId" data-bind="modal.d.billId" data-act-change="paySel">${selOpts([{v:'',l:'Advance / on account'}].concat(bills.map(b=>({v:b.id,l:(b.no||'Bill')+' · '+fd(b.date)+' · net '+money0(b.net)+' · '+(Math.max(0,num(b.net)-payBillPaid(b))>0.5?'due '+money0(num(b.net)-payBillPaid(b)):'paid')}))),d.billId)}</select>`)}
  else who=flF('Pay to (name) *',`<input class="inp" id="f-modal-d-payee" data-bind="modal.d.payee" value="${esc(d.payee)}" list="pay-payees" placeholder="e.g. Sharma Transport" data-rerender="1"><datalist id="pay-payees">${[...new Set(S.payments.filter(p=>p.to==='other').map(p=>p.payee))].map(n=>`<option value="${esc(n)}">`).join('')}</datalist>`)+flF('Head',flSel('modal.d.head',PAY_HEADS,d.head,'— choose —'));
  const due=payDue(d);
  return wrap(`${icon('cash')} ${bill?'Bill / due to pay':'Record payment'}`,`<div class="fields"><div class="f full"><label>Pay to</label>${seg('payto',[['vendor','Vendor'],['contractor','Contractor'],['other','Others']],d.to,'payTo')}</div>
   ${d.to==='other'?`<div class="f full"><label>Entry</label>${seg('paykind',[['pay','Payment made'],['bill','Bill / amount due']],d.kind,'payKind')}</div>`:''}
   ${who}${due!=null?flF('Balance due now',`<div class="inp" style="background:var(--surface-2)"><b>${money(Math.max(0,due))}</b>${due<-0.5?` <small class="muted">(advance ${money(-due)})</small>`:''}</div>`):''}
   ${field(bill?'Bill date':'Date paid','modal.d.date',d.date,'type="date"')}${flNum(bill?'Bill amount (₹) *':'Amount paid (₹) *','modal.d.amount',d.amount)}
   ${!bill&&d.to!=='contractor'?flNum('TDS deducted (₹)','modal.d.tds',d.tds,'placeholder="if any"'):''}${bill||d.to!=='contractor'?field(bill?'Bill no.':'Their bill / invoice no.','modal.d.billNo',d.billNo,''):''}
   ${bill?'':`<div class="f full"><label>Paid by</label>${seg('paymode',FL_PAY,d.mode,'payMode')}</div>${d.mode!=='Cash'?field(d.mode==='Cheque'?'Cheque no.':'UTR / reference no.','modal.d.ref',d.ref,''):''}`}
   ${field('Note','modal.d.note',d.note,'','full')}</div>${d.to==='contractor'?'<p class="small muted">TDS and retention are already taken off in the running bill, so the amount is what is paid.</p>':''}`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="paySave" ${busy}>${icon('check')} ${bill?'Save bill':'Save payment'}</button>`,'wide')}
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(m&&m.type==='payM') return mPay(m,ui.busy?'disabled':'');if(m&&m.type==='payAcct') return mPayAcct(m);return prev.apply(this,arguments)}}
A.paySave=async()=>{const d=Object.assign({},ui.modal.d);if(d.to==='vendor'&&!d.vendorId) return toast('Choose the vendor.','err');if(d.to==='contractor'&&(!d.projectId||!d.headId)) return toast('Choose the site and the contractor.','err');
  if(d.to==='other'){d.payee=String(d.payee||'').trim();if(!d.payee) return toast('Enter whom it is to.','err')}if(!(num(d.amount)>0)) return toast('Enter the amount.','err');if(!d.date) return toast('Enter the date.','err');
  const doc={kind:d.to==='other'?d.kind:'pay',to:d.to,date:d.date,amount:num(d.amount),tds:num(d.tds)||'',mode:d.kind==='bill'?'':d.mode,ref:d.mode==='Cash'?'':String(d.ref||'').trim(),billNo:String(d.billNo||'').trim(),note:String(d.note||'').trim(),at:Date.now()};
  if(d.to==='vendor') Object.assign(doc,{vendorId:d.vendorId,poId:d.poId||''});if(d.to==='contractor') Object.assign(doc,{projectId:d.projectId,headId:d.headId,billId:d.billId||'',tds:''});if(d.to==='other') Object.assign(doc,{payee:d.payee,head:d.head||''});
  const b=doc.billId?S.subcon.find(x=>x.id===doc.billId):null;
  if(await run(async()=>{await setDoc('payments',newId(),doc);if(b&&b.status==='approved'&&payBillPaid(b)+doc.amount>=num(b.net)-0.5) await updDoc('subcon',b.id,{status:'paid',paidAt:Date.now(),paidBy:ui.me.id,paidByName:ui.me.name,payRef:doc.ref,payDate:doc.date})},doc.kind==='bill'?'Bill saved':'Payment saved')) closeModal()};
A.payDel=d=>{const p=S.payments.find(x=>x.id===d.id);if(p) confirmBox({title:'Delete this '+(p.kind==='bill'?'bill':'payment')+'?',body:`<p>${esc(payName(p))} · ${fd(p.date)} · ${money(p.amount)}</p>`,yes:'Delete',danger:true,onYes:async()=>{await run(()=>delDoc('payments',p.id),'Deleted');closeModal()}})};
Object.assign(ACT_PERM,{paySave:'payments',payDel:'payments',payNew:'payments'});

/* ---------- account / statement of one party ---------- */
function payRows(r){const rows=[];
  if(r.to==='vendor'){for(const x of r.D2.rec) rows.push({d:x.date||(x.at?new Date(x.at).toISOString().slice(0,10):''),t:(x.kind==='grn'?'Received at HQ store':'Received at '+x.where)+(x.po?' · PO '+x.po.no:'')+(x.invoice?' · invoice '+x.invoice:''),dr:x.value});
    for(const x of r.D2.rets) rows.push({d:x.date||'',t:'Returned to vendor'+(x.po?' · PO '+x.po:''),cr:x.value})}
  if(r.to==='contractor'){for(const b of r.bills) rows.push({d:b.date,t:'Running bill '+(b.no||'')+(b.period?' · '+b.period:''),dr:num(b.net)});for(const b of r.legacy) rows.push({d:b.payDate||b.date,t:'Bill '+(b.no||'')+' marked paid'+(b.payRef?' · '+b.payRef:''),cr:num(b.net)})}
  if(r.to==='other') for(const p of r.items.filter(x=>x.kind==='bill')) rows.push({d:p.date,t:'Bill'+(p.billNo?' '+p.billNo:'')+(p.note?' · '+p.note:''),dr:num(p.amount)});
  for(const p of r.pays) rows.push({d:p.date,t:'Paid · '+(p.mode||'')+(p.ref?' · '+p.ref:'')+(num(p.tds)?' · TDS '+money(p.tds):'')+' · '+payAgainst(p),cr:payAmt(p),id:p.id});
  rows.sort((a,b)=>String(a.d).localeCompare(String(b.d)));let bal=0;for(const x of rows){bal+=num(x.dr)-num(x.cr);x.bal=payR(bal)}return rows}
A.payAcct=d=>openModal({type:'payAcct',key:d.key});
function mPayAcct(m){const r=payParty(m.key);if(!r) return wrap('Account','<p class="muted">Nothing here.</p>');const rows=payRows(r);
  return wrap(`${icon('cash')} ${esc(r.name)} — account`,`<p class="small muted">${esc(r.sub)}</p><div class="kpis"><div class="kpi"><span class="k">${r.to==='vendor'?'Received (billable)':'Bills'}</span><span class="v">${fM(r.billed)}</span></div><div class="kpi"><span class="k">Paid</span><span class="v">${fM(r.paid)}</span></div><div class="kpi"><span class="k">${r.bal<0?'Advance':'Balance due'}</span><span class="v">${fM(Math.abs(r.bal))}</span></div></div>
   <div class="tw"><table class="t"><thead><tr><th>Date</th><th>Particulars</th><th class="num">Bill</th><th class="num">Paid</th><th class="num">Balance</th></tr></thead><tbody>${rows.map(x=>`<tr><td class="nowrap">${fd(x.d)}</td><td class="small">${esc(x.t)}</td><td class="num mono">${x.dr?money(x.dr):''}</td><td class="num mono">${x.cr?money(x.cr):''}</td><td class="num mono">${money(x.bal)}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">No entries yet.</td></tr>'}</tbody></table></div>`,
   `<button class="btn" data-act="closeModal">Close</button><button class="btn" data-act="payPrint" data-key="${esc(m.key)}">${icon('print')} Print statement</button>${payCan()?`<button class="btn primary" data-act="payNew" data-key="${esc(m.key)}">${icon('check')} Record payment</button>`:''}`,'wide')}
A.payPrint=d=>{const r=payParty(d.key);if(!r) return;const rows=payRows(r);const td='padding:5px 8px;border:1px solid #bbc;font-size:12px';
  printHtml('Statement '+r.name,`<div style="font-family:Cambria,Georgia,serif"><div style="font-size:19px;font-weight:700">${esc(company())}</div><div style="font-size:15px;margin:4px 0">Statement of account — <b>${esc(r.name)}</b></div><div style="font-size:12px;color:#456">${esc(r.sub)} · as on ${fd(today())}</div>
   <table style="border-collapse:collapse;width:100%;margin-top:10px"><tr>${['Date','Particulars','Bill','Paid','Balance'].map((h,i)=>`<th style="${td};background:#eef;text-align:${i>1?'right':'left'}">${h}</th>`).join('')}</tr>${rows.map(x=>`<tr><td style="${td}">${fd(x.d)}</td><td style="${td}">${esc(x.t)}</td><td style="${td};text-align:right">${x.dr?money(x.dr):''}</td><td style="${td};text-align:right">${x.cr?money(x.cr):''}</td><td style="${td};text-align:right">${money(x.bal)}</td></tr>`).join('')}
   <tr><th colspan="2" style="${td};text-align:right">Total</th><th style="${td};text-align:right">${money(r.billed)}</th><th style="${td};text-align:right">${money(r.paid)}</th><th style="${td};text-align:right">${money(r.bal)}</th></tr></table></div>`)};

/* sub-contract bills: "Mark paid" records the payment here */
{const prev=A.scBillPaid;A.scBillPaid=d=>{const b=(S.subcon||[]).find(x=>x.id===d.id);if(!b||!payCan()||ui.role!=='hq') return prev(d);
  openModal({type:'payM',d:{to:'contractor',kind:'pay',projectId:b.projectId,headId:b.headId,billId:b.id,amount:String(Math.max(0,Math.round(num(b.net)-payBillPaid(b)))),tds:'',date:today(),mode:'NEFT',ref:'',note:'',billNo:'',vendorId:'',payee:'',head:'',poId:''}})}}
