'use strict';
/* ================= SITE EXPENSE REGISTER (9.55.0) =================
   Site: the project manager enters his day-to-day expenses (head, amount, paid to, what for, optional
   photo of the bill) and confirms money received from HQ.
   HQ: the Accountant (right "site_accounts") sends money to project managers, checks every expense —
   verify, query (the PM answers and resubmits) or reject — and watches each site's cash in hand.
   Ledger of a site = money received − expenses (not rejected) − cash purchases paid at the site. */
S.siteexp=S.siteexp||[];S.sitefund=S.sitefund||[];S.expreq=S.expreq||[];
{const prev=rebuild;rebuild=function(){S.siteexp=Object.entries(store.cols.siteexp||{}).map(([id,d])=>Object.assign({},d,{id}));S.sitefund=Object.entries(store.cols.sitefund||{}).map(([id,d])=>Object.assign({},d,{id}));S.expreq=Object.entries(store.cols.expreq||{}).map(([id,d])=>Object.assign({},d,{id}));return prev.apply(this,arguments)}}

const EXP_HEADS=[['fuel','Fuel (not for site vehicles)'],['food','Food & refreshment'],['labour','Daily labour wages'],['transport','Cartage & transport'],['travel','Travel & conveyance'],['office','Office & stationery'],
  ['rent','Rent & electricity / water'],['repairs','Repairs & maintenance'],['phone','Mobile & internet'],['fees','Fees, permits & govt.'],['medical','Medical & safety'],['other','Other']];
const expHead=k=>(EXP_HEADS.find(h=>h[0]===k)||[k,k])[1];
const EXP_ST={submitted:['To be checked','amber'],query:['Query — answer it','red'],verified:['Verified','green'],rejected:['Rejected','red']};
const fundModes=['Cash','UPI','NEFT','RTGS','IMPS','Cheque'];

PERM_GROUPS.push(['Accounts',[['site_accounts','Site expense registers','Send money to project managers, check their daily expenses (verify / query / reject) and watch each site\'s cash in hand']]]);
PERM_LABEL.site_accounts='Site expense registers';
ROLE_PRESETS.push(['Accountant','Headquarters accountant: sends money to project managers and checks the day-to-day expenses of every site',['site_accounts']]);
HQ_VIEWS.push('siteacc');SITE_VIEWS.push('s_exp');VIEW_PERM.siteacc=['site_accounts','reports'];
Object.assign(TITLES,{siteacc:['Site expenses','Money sent to project managers, their daily expenses and cash in hand at each site'],s_exp:['Expense register','Your daily site expenses and the money received from HQ']});
Object.assign(ACT_PERM,{advPay:'site_accounts',advReject:'site_accounts',expFund:'site_accounts',expFundSave:'site_accounts',expFundDel:'site_accounts',expCheck:'site_accounts',expVerifyAll:'site_accounts'});

/* ---------- the ledger of a site ---------- */
function expCashBuys(pid){return S.cashbuys.filter(c=>c.location==='site'&&c.projectId===pid&&!['draft','rejected','cancelled'].includes(c.status)&&c.payTerm!=='credit')}
function expLedger(pid){const rows=[];
  for(const f of S.sitefund.filter(f=>f.projectId===pid)) rows.push({date:f.date,at:f.at||0,kind:'fund',ref:f.no,text:`Money from HQ · ${f.mode||''}${f.ref?' '+f.ref:''}${f.note?' — '+f.note:''}`,cr:num(f.amount),dr:0,doc:f});
  for(const e of S.siteexp.filter(e=>e.projectId===pid&&e.status!=='rejected')) rows.push({date:e.date,at:e.at||0,kind:'exp',ref:e.no,text:`${expHead(e.head)} · ${e.desc||''}${e.paidTo?' — '+e.paidTo:''}`,cr:0,dr:num(e.amount),doc:e});
  for(const c of expCashBuys(pid)) rows.push({date:c.date,at:c.at||0,kind:'cash',ref:c.no,text:`Cash purchase · ${c.shop||''}${c.purpose?' — '+c.purpose:''}`,cr:0,dr:num(c.total),doc:c});
  rows.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.at-b.at);let bal=0;for(const r of rows){bal+=r.cr-r.dr;r.bal=Math.round(bal*100)/100}return rows}
function expSum(pid){const f=S.sitefund.filter(x=>x.projectId===pid),e=S.siteexp.filter(x=>x.projectId===pid);const recv=sum(f,x=>num(x.amount)),spent=sum(e.filter(x=>x.status!=='rejected'),x=>num(x.amount)),cash=sum(expCashBuys(pid),c=>num(c.total));
  return {recv,spent,cash,bal:recv-spent-cash,tocheck:e.filter(x=>x.status==='submitted').length,query:e.filter(x=>x.status==='query').length,unack:f.filter(x=>!x.ackAt).length,
    last:e.reduce((m,x)=>x.date>m?x.date:m,''),verified:sum(e.filter(x=>x.status==='verified'),x=>num(x.amount))}}
const expM=x=>money0(Math.round(num(x)));

/* ---------- the register (site: own; HQ: one site) ---------- */
function expRegister(pid,hq){const s=expSum(pid);const tab=ui.f.extab||'exp';const ex=S.siteexp.filter(e=>e.projectId===pid).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.at||0)-(a.at||0));
  const fl=ui.f.exst||'';const list=ex.filter(e=>!fl||e.status===fl);const funds=S.sitefund.filter(f=>f.projectId===pid).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const toAck=!hq?funds.filter(f=>!f.ackAt):[];
  const kp=`<div class="kpis"><div class="kpi" data-tone="green"><span class="k">Received from HQ</span><span class="v">${expM(s.recv)}</span><span class="d">${funds.length} payment${funds.length===1?'':'s'}</span></div>
    <div class="kpi" data-tone="orange"><span class="k">Expenses</span><span class="v">${expM(s.spent)}</span><span class="d">${ex.filter(e=>e.status!=='rejected').length} entries</span></div>
    <div class="kpi" data-tone="violet"><span class="k">Cash purchases</span><span class="v">${expM(s.cash)}</span><span class="d">paid at the site</span></div>
    <div class="kpi" data-tone="${s.bal<0?'red':'blue'}"><span class="k">Cash in hand</span><span class="v ${s.bal<0?'t-red':''}">${s.bal<0?'− ':''}${expM(Math.abs(s.bal))}</span><span class="d">${s.bal<0?'spent more than received':'received less spent'}</span></div></div>`;
  const ack=toAck.length?`<div class="notice warn">${icon('alert')}<span><b>Money sent by HQ — confirm you received it:</b> ${toAck.map(f=>`<span class="nowrap">${esc(f.no)} · ${expM(f.amount)} · ${fd(f.date)} <button class="btn sm primary" data-act="expAck" data-id="${f.id}">${icon('check')} Received</button></span>`).join(' ')}</span></div>`:'';
  const pend=S.expreq.filter(r=>r.projectId===pid&&r.status==='pending');
  const advN=pend.length?`<div class="notice ${hq?'warn':''}">${icon('clock')}<span>${hq?`<b>${esc(pend[0].byName||'The project manager')}</b> has asked for an advance of <b>${expM(sum(pend,r=>num(r.amount)))}</b>${pend.length>1?` (${pend.length} requests)`:''}. `:`Your request for <b>${expM(sum(pend,r=>num(r.amount)))}</b> is with the accountant. `}<button class="linkish" data-act="expTab" data-v="adv">See ${pend.length>1?'requests':'request'}</button></span></div>`:'';
  const qn=!hq&&s.query?`<div class="notice err">${icon('alert')}<span>The accountant has a <b>query on ${s.query} expense${s.query>1?'s':''}</b>. Open it, answer, and send it again.</span></div>`:'';
  const tb=`<div class="toolbar">${seg('extab',[['exp',`Expenses (${ex.length})`],['ledger','Ledger'],['funds',`Money from HQ (${funds.length})`],['adv',`Advance requests (${S.expreq.filter(r=>r.projectId===pid).length})`]],tab)}<span class="spacer"></span>
    ${!hq&&isPM()?`<button class="btn" data-act="advNew">${icon('dl')} Request advance</button><button class="btn primary" data-act="expNew">${icon('plus')} Add expense</button>`:''}${hq&&can('site_accounts')?`<button class="btn primary" data-act="expFund" data-p="${pid}">${icon('plus')} Send money</button>`:''}
    <button class="btn" data-act="expPrint" data-p="${pid}">${icon('doc')} Print</button><button class="btn" data-act="expXlsx" data-p="${pid}">${icon('dl')} Download</button></div>`;
  let body='';
  if(tab==='exp'){body=`<div class="toolbar">${seg('exst',[['','All'],['submitted',`To be checked (${s.tocheck})`],['query',`Query (${s.query})`],['verified','Verified'],['rejected','Rejected']],fl)}${hq&&can('site_accounts')&&s.tocheck?`<span class="spacer"></span><button class="btn" data-act="expVerifyAll" data-p="${pid}">${icon('check')} Verify all ${s.tocheck} to be checked</button>`:''}</div>
    <section class="card">${list.length?`<div class="tw"><table class="t exp-t"><thead><tr><th>Date</th><th>Head</th><th>What for</th><th>Paid to</th><th class="num">Amount</th><th>Bill</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(e=>{const st=EXP_ST[e.status]||[e.status,''];return `<tr><td class="nowrap">${fd(e.date)}<small class="muted block mono">${esc(e.no||'')}</small></td><td class="small">${esc(expHead(e.head))}</td><td>${esc(e.desc||'')}${e.answer?`<small class="block muted">PM: ${esc(e.answer)}</small>`:''}${e.acctNote?`<small class="block ${e.status==='verified'?'muted':'t-red'}">Accountant: ${esc(e.acctNote)}</small>`:''}</td>
      <td class="small">${esc(e.paidTo||'')}${e.payMode?`<small class="muted block">${esc(e.payMode)}</small>`:''}</td><td class="num mono"><b>${expM(e.amount)}</b></td>
      <td class="small">${e.billNo?esc(e.billNo):''}${(e.photos||[]).length?` ${e.photos.map(p=>`<a href="/files/${esc(p)}" target="_blank" rel="noopener" title="Photo of the bill">${icon('img','xs')}</a>`).join(' ')}`:(e.billNo?'':'<span class="muted">—</span>')}</td>
      <td><span class="chip ${st[1]}">${esc(st[0])}</span>${e.checkedByName&&e.status!=='submitted'?`<small class="muted block">${esc(e.checkedByName)}</small>`:''}</td>
      <td class="num nowrap">${!hq&&isPM()&&(e.status==='submitted'||e.status==='query')?`<button class="btn sm" data-act="expEdit" data-id="${e.id}">${icon('edit')} ${e.status==='query'?'Answer':'Edit'}</button>`:''}
       ${hq&&can('site_accounts')&&e.status!=='verified'?`<button class="btn sm primary" data-act="expCheck" data-id="${e.id}" data-to="verified">${icon('check')} Verify</button> <button class="btn sm" data-act="expCheck" data-id="${e.id}" data-to="query">Query</button> <button class="btn sm ghost danger" data-act="expCheck" data-id="${e.id}" data-to="rejected">Reject</button>`:''}
       ${hq&&can('site_accounts')&&e.status==='verified'?`<button class="btn sm ghost" data-act="expCheck" data-id="${e.id}" data-to="submitted" title="Undo the check">Undo</button>`:''}</td></tr>`}).join('')}</tbody>
      <tfoot><tr><th colspan="4">Total shown</th><th class="num">${expM(sum(list.filter(e=>e.status!=='rejected'),e=>num(e.amount)))}</th><th colspan="3"></th></tr></tfoot></table></div>`
      :`<div class="card-b">${emptyBox('','No expenses here',!hq&&isPM()?'Press <b>Add expense</b> to enter what you spent today. A photo of the bill is optional.':'The project manager\'s entries appear here.')}</div>`}</section>`}
  else if(tab==='ledger'){const L=expLedger(pid);body=`<section class="card">${L.length?`<div class="tw"><table class="t"><thead><tr><th>Date</th><th>Ref.</th><th>Particulars</th><th class="num">Received</th><th class="num">Spent</th><th class="num">Balance</th></tr></thead><tbody>
    ${L.map(r=>`<tr><td class="nowrap">${fd(r.date)}</td><td class="mono small nowrap">${esc(r.ref||'')}</td><td>${esc(r.text)}${r.kind==='exp'&&r.doc.status!=='verified'?` <span class="chip ${(EXP_ST[r.doc.status]||[])[1]||''} xs">${esc((EXP_ST[r.doc.status]||[r.doc.status])[0])}</span>`:''}</td><td class="num mono">${r.cr?expM(r.cr):''}</td><td class="num mono">${r.dr?expM(r.dr):''}</td><td class="num mono ${r.bal<0?'t-red':''}"><b>${r.bal<0?'− ':''}${expM(Math.abs(r.bal))}</b></td></tr>`).join('')}</tbody>
    <tfoot><tr><th colspan="3">Total</th><th class="num">${expM(s.recv)}</th><th class="num">${expM(s.spent+s.cash)}</th><th class="num">${s.bal<0?'− ':''}${expM(Math.abs(s.bal))}</th></tr></tfoot></table></div>`:`<div class="card-b">${emptyBox('','The ledger is empty','Money from HQ, expenses and cash purchases at the site appear here in date order with the running balance.')}</div>`}</section>`}
  else if(tab==='adv'){body=advList(S.expreq.filter(r=>r.projectId===pid),hq)}
  else{body=`<section class="card">${funds.length?`<div class="tw"><table class="t"><thead><tr><th>Date</th><th>No.</th><th>Mode · ref.</th><th>Note</th><th class="num">Amount</th><th>Received by PM</th><th></th></tr></thead><tbody>
    ${funds.map(f=>`<tr><td>${fd(f.date)}</td><td class="mono small">${esc(f.no||'')}</td><td class="small">${esc(f.mode||'')} ${esc(f.ref||'')}</td><td class="small">${esc(f.note||'')}${f.byName?`<small class="muted block">sent by ${esc(f.byName)}</small>`:''}</td><td class="num mono"><b>${expM(f.amount)}</b></td>
      <td>${f.ackAt?`<span class="chip green">Received</span><small class="muted block">${esc(f.ackByName||'')} · ${fd(new Date(f.ackAt).toISOString().slice(0,10))}</small>`:(!hq&&isPM()?`<button class="btn sm primary" data-act="expAck" data-id="${f.id}">${icon('check')} Received</button>`:'<span class="chip amber">Not confirmed yet</span>')}</td>
      <td class="num">${hq&&can('site_accounts')&&!f.ackAt?`<button class="btn sm ghost" data-act="expFundDel" data-id="${f.id}" aria-label="Delete ${esc(f.no||'')}">${icon('trash')}</button>`:''}</td></tr>`).join('')}</tbody></table></div>`
    :`<div class="card-b">${emptyBox('','No money sent yet',hq?'Press <b>Send money</b> to record an amount given to the project manager.':'Money HQ sends you appears here; confirm it when it reaches you.')}</div>`}</section>`}
  return kp+ack+advN+qn+tb+body}

/* ---------- site: the register ---------- */
function vSiteExp(){const pid=siteProject();if(!isPM()) return `<section class="card">${emptyBox('','Kept by the project manager','The site expense register is kept by the project manager.')}</section>`;return expRegister(pid,false)}
A.expNew=()=>openModal({type:'expNew',d:{date:today(),head:'',amount:'',paidTo:'',desc:'',billNo:'',payMode:'Cash',photos:[],answer:''}});
A.expEdit=d=>{const e=S.siteexp.find(x=>x.id===d.id);if(!e) return;openModal({type:'expNew',id:e.id,query:e.status==='query'?e.acctNote:'',d:{date:e.date,head:e.head,amount:String(e.amount),paidTo:e.paidTo||'',desc:e.desc||'',billNo:e.billNo||'',payMode:e.payMode||'Cash',photos:e.photos||[],answer:e.answer||''}})};
A.expHead=d=>{ui.modal.d.head=d.val;render()};A.expPay=d=>{ui.modal.d.payMode=d.val;render()};
function expModal(m){const d=m.d;const busy=ui.busy?'disabled':'';
  return wrap(m.id?(m.query?'Answer the query':'Edit expense'):'Add expense',`${m.query?`<div class="notice err">${icon('alert')}<span><b>Accountant's query:</b> ${esc(m.query)}</span></div>`:''}
   <div class="f full"><label>Expense head *</label><div class="exp-heads">${EXP_HEADS.map(h=>`<button type="button" class="exp-h ${d.head===h[0]?'on':''}" data-act="expHead" data-val="${h[0]}" aria-pressed="${d.head===h[0]}">${esc(h[1])}</button>`).join('')}</div>
    ${d.head==='other'?'':''}<small class="muted">Material for the store goes in <b>Cash purchase</b>, and fuel for site vehicles in the <b>Fuel</b> register — not here.</small></div>
   <div class="fields">${field('Date *','modal.d.date',d.date,'type="date" max="'+today()+'"')}${field('Amount (₹) *','modal.d.amount',d.amount,'inputmode="decimal" placeholder="0"')}
    ${field('Paid to','modal.d.paidTo',d.paidTo,'placeholder="e.g. Sharma Dhaba, 6 labourers, Ram Lal"')}<div class="f"><label>Paid by</label>${seg('expay',[['Cash','Cash'],['UPI','UPI'],['Bank','Bank']],d.payMode,'expPay')}</div>
    <div class="f full"><label for="f-modal-d-desc">What was it for? *</label><textarea class="inp" id="f-modal-d-desc" data-bind="modal.d.desc" rows="2" placeholder="e.g. Tea and lunch for 12 workers during the pipe-laying night shift">${esc(d.desc||'')}</textarea></div>
    ${field('Bill / voucher no.','modal.d.billNo',d.billNo,'placeholder="optional"')}
    <div class="f full"><label>Photo of the bill (optional)</label>${photoPicker('modal.d.photos',d.photos,{multi:true,label:'Add photo'})}</div>
    ${m.query?`<div class="f full"><label for="f-modal-d-answer">Your answer to the accountant *</label><textarea class="inp" id="f-modal-d-answer" data-bind="modal.d.answer" rows="2">${esc(d.answer||'')}</textarea></div>`:''}</div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="expSave" ${busy}>${icon('check')} ${m.query?'Send answer':m.id?'Save':'Save expense'}</button>`)}
A.expSave=async()=>{const m=ui.modal,d=m.d;const amt=num(d.amount);
  if(!d.head) return toast('Choose the expense head.','err');if(!(amt>0)) return toast('Enter the amount.','err');if(!String(d.desc||'').trim()) return toast('Write what the money was spent on.','err');
  if(d.date>today()) return toast('The date cannot be in the future.','err');if(m.query&&!String(d.answer||'').trim()) return toast('Write your answer to the accountant.','err');
  const body={date:d.date,head:d.head,amount:amt,paidTo:String(d.paidTo||'').trim(),desc:String(d.desc).trim(),billNo:String(d.billNo||'').trim(),payMode:d.payMode||'Cash',photos:d.photos||[]};
  if(m.id){if(m.query){body.answer=String(d.answer).trim();body.status='submitted'}if(await run(()=>updDoc('siteexp',m.id,body),m.query?'Answer sent to the accountant':'Expense saved')) closeModal();return}
  let no='';if(await run(async()=>{no=await allocNo('EX',S.siteexp);await setDoc('siteexp',newId(),Object.assign(body,{no,projectId:siteProject(),status:'submitted',at:Date.now()}))},null)!==false){closeModal();toast(no+' saved — '+expM(amt)+' '+expHead(d.head).toLowerCase())}};
A.expAck=d=>{const f=S.sitefund.find(x=>x.id===d.id);if(!f) return;confirmBox({title:'Money received · '+f.no,body:`<p>You received <b>${expM(f.amount)}</b> from HQ (${esc(f.mode||'')}${f.ref?' '+esc(f.ref):''}, ${fd(f.date)}).</p>`,note:'Note (optional)',noteVal:'',yes:'Yes, received',
  onYes:async m=>{if(await run(()=>updDoc('sitefund',f.id,{ackAt:Date.now(),ackNote:String(m.noteVal||'').trim().slice(0,200)}),'Confirmed — '+expM(f.amount)+' added to your cash in hand')) closeModal()}})};

/* ---------- HQ: the accountant ---------- */
function vSiteAcc(){const pid=ui.f.exsite||'';
  if(pid&&S.projects.some(p=>p.id===pid)){const p=proj(pid)||{};return `<div class="toolbar"><button class="btn ghost" data-act="expSite" data-p="">${icon('back')} All sites</button><h2 style="margin:0">${esc(p.name||p.code)}</h2><span class="muted">${esc(p.code||'')}</span></div>`+expRegister(pid,true)}
  const sites=S.projects.filter(p=>p.active!==false&&(isAdm()||inScopeC(p.id)));const rows=sites.map(p=>Object.assign({p},expSum(p.id))).filter(r=>r.recv||r.spent||r.cash||ui.f.exall);
  const tot=k=>sum(rows,r=>r[k]);const todo=S.siteexp.filter(e=>e.status==='submitted').sort((a,b)=>(a.date||'').localeCompare(b.date||''));
  return `<div class="toolbar">${can('site_accounts')?`<button class="btn primary" data-act="expFund">${icon('plus')} Send money to a PM</button>`:''}<span class="spacer"></span><label class="small muted"><input type="checkbox" data-act="expAll" ${ui.f.exall?'checked':''}> Show sites with no entries</label><button class="btn" data-act="expXlsxAll">${icon('dl')} Download all</button></div>
   <div class="kpis"><div class="kpi" data-tone="green"><span class="k">Sent to sites</span><span class="v">${expM(tot('recv'))}</span><span class="d">all sites</span></div><div class="kpi" data-tone="orange"><span class="k">Spent</span><span class="v">${expM(tot('spent')+tot('cash'))}</span><span class="d">expenses and cash purchases</span></div>
    <div class="kpi" data-tone="blue"><span class="k">Cash with PMs</span><span class="v">${expM(tot('bal'))}</span><span class="d">across sites</span></div><div class="kpi" data-tone="amber"><span class="k">To check</span><span class="v ${todo.length?'t-amber':''}">${todo.length}</span><span class="d">expenses waiting</span></div></div>
   <section class="card"><div class="card-h"><h2>Sites</h2><span class="sub">click a site for its register and ledger</span></div>${rows.length?`<div class="tw"><table class="t"><thead><tr><th>Site</th><th class="num">Received</th><th class="num">Expenses</th><th class="num">Cash purchases</th><th class="num">Cash in hand</th><th>To check</th><th>Last entry</th></tr></thead><tbody>
    ${rows.sort((a,b)=>b.tocheck-a.tocheck||a.bal-b.bal).map(r=>`<tr class="click" data-act="expSite" data-p="${r.p.id}"><td><b>${esc(r.p.name||r.p.code)}</b><small class="muted block">${esc(r.p.code||'')}</small></td><td class="num mono">${expM(r.recv)}</td><td class="num mono">${expM(r.spent)}</td><td class="num mono">${expM(r.cash)}</td>
      <td class="num mono ${r.bal<0?'t-red':''}"><b>${r.bal<0?'− ':''}${expM(Math.abs(r.bal))}</b></td><td>${r.tocheck?`<span class="chip amber">${r.tocheck}</span>`:''}${r.query?` <span class="chip red">${r.query} query</span>`:''}${r.unack?` <span class="chip plain">${r.unack} unconfirmed</span>`:''}</td><td class="small">${r.last?fd(r.last):'—'}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th>Total</th><th class="num">${expM(tot('recv'))}</th><th class="num">${expM(tot('spent'))}</th><th class="num">${expM(tot('cash'))}</th><th class="num">${expM(tot('bal'))}</th><th colspan="2"></th></tr></tfoot></table></div>`
    :`<div class="card-b">${emptyBox('','No site registers yet',can('site_accounts')?'Send money to a project manager to open his register; his expenses appear here as he enters them.':'Entries appear here as project managers enter them.')}</div>`}</section>
   ${todo.length?`<section class="card"><div class="card-h"><h2>Expenses to check</h2><span class="sub">oldest first, all sites</span></div><div class="tw"><table class="t"><thead><tr><th>Date</th><th>Site</th><th>Head · what for</th><th class="num">Amount</th><th>Bill</th><th></th></tr></thead><tbody>
    ${todo.slice(0,60).map(e=>`<tr><td class="nowrap">${fd(e.date)}</td><td class="small">${esc(projName(e.projectId))}</td><td><small class="muted">${esc(expHead(e.head))}</small><br>${esc(e.desc||'')}${e.answer?`<small class="block muted">PM: ${esc(e.answer)}</small>`:''}</td><td class="num mono"><b>${expM(e.amount)}</b></td>
     <td>${(e.photos||[]).map(p=>`<a href="/files/${esc(p)}" target="_blank" rel="noopener">${icon('img','xs')}</a>`).join(' ')||'—'}</td><td class="num nowrap">${can('site_accounts')?`<button class="btn sm primary" data-act="expCheck" data-id="${e.id}" data-to="verified">${icon('check')} Verify</button> <button class="btn sm" data-act="expCheck" data-id="${e.id}" data-to="query">Query</button> <button class="btn sm ghost danger" data-act="expCheck" data-id="${e.id}" data-to="rejected">Reject</button>`:''}</td></tr>`).join('')}</tbody></table></div></section>`:''}`}
const inScopeC=pid=>{const a=ui.me&&ui.me.access;return !a||!(a.projects||[]).length||a.projects.includes(pid)};
A.expSite=d=>{ui.f.exsite=d.p||'';ui.f.extab='exp';ui.f.exst='';render()};A.expAll=()=>{ui.f.exall=!ui.f.exall;render()};
A.expFund=d=>openModal({type:'expFund',d:{projectId:(d&&d.p)||ui.f.exsite||'',date:today(),amount:'',mode:'NEFT',ref:'',note:''}});
A.expMode=d=>{ui.modal.d.mode=d.val;render()};
function expFundModal(m){const d=m.d;const busy=ui.busy?'disabled':'';const sites=S.projects.filter(p=>p.active!==false&&(isAdm()||inScopeC(p.id)));const s=d.projectId?expSum(d.projectId):null;
  return wrap('Send money to the project manager',`<div class="fields"><div class="f full"><label for="ef-site">Site *</label><select class="inp" id="ef-site" data-bind="modal.d.projectId" data-rerender="1"><option value="">— choose —</option>${sites.map(p=>`<option value="${p.id}" ${d.projectId===p.id?'selected':''}>${esc(p.name||p.code)} · ${esc(p.code||'')}</option>`).join('')}</select>
     ${s?`<small class="muted">Cash in hand now: <b class="${s.bal<0?'t-red':''}">${s.bal<0?'− ':''}${expM(Math.abs(s.bal))}</b> · ${s.tocheck} expense${s.tocheck===1?'':'s'} to check</small>`:''}</div>
    ${field('Date *','modal.d.date',d.date,'type="date"')}${field('Amount (₹) *','modal.d.amount',d.amount,'inputmode="decimal"')}
    <div class="f full"><label>Mode</label>${seg('efmode',fundModes.map(x=>[x,x]),d.mode,'expMode')}</div>${field('UTR / cheque / reference','modal.d.ref',d.ref)}${field('Note','modal.d.note',d.note,'placeholder="e.g. Imprest for December"')}</div>
   <p class="small muted">It is added to the site's ledger at once. The project manager confirms when it reaches him.</p>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="expFundSave" ${busy}>${icon('check')} Record money sent</button>`)}
A.expFundSave=async()=>{const d=ui.modal.d;const amt=num(d.amount);if(!d.projectId) return toast('Choose the site.','err');if(!(amt>0)) return toast('Enter the amount.','err');
  let no='';if(await run(async()=>{no=await allocNo('FT',S.sitefund);await setDoc('sitefund',newId(),{no,projectId:d.projectId,date:d.date||today(),amount:amt,mode:d.mode||'',ref:String(d.ref||'').trim(),note:String(d.note||'').trim(),by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()})},null)!==false){closeModal();toast(`${no}: ${expM(amt)} sent to ${projName(d.projectId)}`)}};
A.expFundDel=d=>{const f=S.sitefund.find(x=>x.id===d.id);if(!f) return;confirmBox({title:'Delete '+f.no+'?',body:`<p>${expM(f.amount)} to ${esc(projName(f.projectId))} on ${fd(f.date)} — not yet confirmed by the project manager.</p>`,yes:'Delete',danger:true,onYes:async()=>{if(await run(()=>delDoc('sitefund',f.id),f.no+' deleted')) closeModal()}})};
A.expCheck=d=>{const e=S.siteexp.find(x=>x.id===d.id);if(!e) return;const to=d.to;const me=(ui.me&&ui.me.name)||'';
  if(to==='verified'||to==='submitted') return run(()=>updDoc('siteexp',e.id,{status:to,checkedBy:ui.uid,checkedByName:to==='verified'?me:'',checkedAt:Date.now()}),to==='verified'?`${e.no} verified`:`${e.no} back to be checked`);
  confirmBox({title:(to==='query'?'Query on ':'Reject ')+e.no,body:`<p>${esc(expHead(e.head))} · ${expM(e.amount)} · ${esc(e.desc||'')}</p><p class="small muted">${to==='query'?'The project manager sees your question, answers it and sends the expense again.':'A rejected expense is not counted in the ledger.'}</p>`,note:to==='query'?'Your question *':'Reason *',noteArea:true,noteVal:'',yes:to==='query'?'Send query':'Reject',danger:to==='rejected',
    onYes:async m=>{const r=String(m.noteVal||'').trim();if(!r) return toast('Write it for the project manager.','err');if(await run(()=>updDoc('siteexp',e.id,{status:to,acctNote:r,checkedBy:ui.uid,checkedByName:me,checkedAt:Date.now()}),to==='query'?'Query sent to the project manager':e.no+' rejected')) closeModal()}})};
A.expVerifyAll=d=>{const list=S.siteexp.filter(e=>e.projectId===d.p&&e.status==='submitted');if(!list.length) return;confirmBox({title:`Verify ${list.length} expenses`,body:`<p>${esc(projName(d.p))}: ${list.length} expenses, ${expM(sum(list,e=>num(e.amount)))} in all.</p>`,yes:'Verify all',
  onYes:async()=>{if(await run(async()=>{for(const e of list) await updDoc('siteexp',e.id,{status:'verified',checkedBy:ui.uid,checkedByName:(ui.me&&ui.me.name)||'',checkedAt:Date.now()})},list.length+' expenses verified')) closeModal()}})};

/* ---------- print and download ---------- */
A.expPrint=d=>{const pid=d.p;const p=proj(pid)||{};const L=expLedger(pid);const s=expSum(pid);const b='border:1px solid #bbb;padding:4px 6px;font-size:11.5px';
  printHtml('Site expense register '+(p.code||''),`<h2 style="margin:0">${esc(company())} — Site expense register</h2><p style="margin:4px 0 10px;font-size:12.5px"><b>${esc(p.name||'')}</b> (${esc(p.code||'')}) · printed ${fd(today())}</p>
   <p style="font-size:12.5px">Received from HQ <b>${expM(s.recv)}</b> · Expenses <b>${expM(s.spent)}</b> · Cash purchases <b>${expM(s.cash)}</b> · Cash in hand <b>${s.bal<0?'− ':''}${expM(Math.abs(s.bal))}</b></p>
   <table style="border-collapse:collapse;width:100%"><tr>${['Date','Ref.','Particulars','Status','Received','Spent','Balance'].map(h=>`<th style="${b};background:#eee;text-align:left">${h}</th>`).join('')}</tr>
   ${L.map(r=>`<tr><td style="${b}">${fd(r.date)}</td><td style="${b}">${esc(r.ref||'')}</td><td style="${b}">${esc(r.text)}</td><td style="${b}">${r.kind==='exp'?esc((EXP_ST[r.doc.status]||[r.doc.status])[0]):r.kind==='fund'?(r.doc.ackAt?'Received':'Not confirmed'):''}</td><td style="${b};text-align:right">${r.cr?expM(r.cr):''}</td><td style="${b};text-align:right">${r.dr?expM(r.dr):''}</td><td style="${b};text-align:right">${r.bal<0?'− ':''}${expM(Math.abs(r.bal))}</td></tr>`).join('')}</table>
   <table style="width:100%;margin-top:46px;font-size:12px"><tr><td>Project manager</td><td style="text-align:center">Accountant</td><td style="text-align:right">Approved by</td></tr></table>`)};
const expRows=pid=>S.siteexp.filter(e=>!pid||e.projectId===pid).sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(e=>[e.no,projName(e.projectId),e.date,expHead(e.head),e.desc||'',e.paidTo||'',e.payMode||'',e.billNo||'',num(e.amount),(EXP_ST[e.status]||[e.status])[0],e.checkedByName||'',e.acctNote||'',e.byName||'']);
const expHdr=['No.','Site','Date','Head','What for','Paid to','Paid by','Bill no.','Amount','Status','Checked by','Accountant note','Entered by'];
A.expXlsx=d=>{const pid=d.p;const L=expLedger(pid);saveXlsx('expense-register-'+((proj(pid)||{}).code||'site')+'-'+today()+'.xlsx',[{name:'Expenses',rows:[expHdr,...expRows(pid)]},{name:'Ledger',rows:[['Date','Ref.','Particulars','Received','Spent','Balance'],...L.map(r=>[r.date,r.ref||'',r.text,r.cr||'',r.dr||'',r.bal])]},
  {name:'Money from HQ',rows:[['No.','Date','Mode','Ref.','Note','Amount','Received by PM'],...S.sitefund.filter(f=>f.projectId===pid).map(f=>[f.no,f.date,f.mode||'',f.ref||'',f.note||'',num(f.amount),f.ackAt?(f.ackByName||'Yes'):'Not confirmed'])]}])};
A.expXlsxAll=()=>{const sites=S.projects.filter(p=>p.active!==false);saveXlsx('site-expenses-'+today()+'.xlsx',[{name:'Summary',rows:[['Site','Code','Received','Expenses','Cash purchases','Cash in hand','To check'],...sites.map(p=>{const s=expSum(p.id);return [p.name,p.code,s.recv,s.spent,s.cash,Math.round(s.bal*100)/100,s.tocheck]}).filter(r=>r[2]||r[3]||r[4])]},{name:'All expenses',rows:[expHdr,...expRows('')]},
  {name:'Money sent',rows:[['No.','Site','Date','Mode','Ref.','Note','Amount','Sent by','Received by PM'],...S.sitefund.map(f=>[f.no,projName(f.projectId),f.date,f.mode||'',f.ref||'',f.note||'',num(f.amount),f.byName||'',f.ackAt?(f.ackByName||'Yes'):'Not confirmed'])]}])};

/* ---------- wiring ---------- */
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(m&&m.type==='expNew') return expModal(m);if(m&&m.type==='expFund') return expFundModal(m);return prev.apply(this,arguments)}}
{const prev=view;view=function(){if(ui.role==='hq'&&ui.view==='siteacc') return vSiteAcc();if(ui.role==='site'&&ui.view==='s_exp') return vSiteExp();return prev.apply(this,arguments)}}
{const prev=navItems;navItems=function(){const n=prev();
  if(ui.role==='hq'&&viewAllowed('siteacc')){const t=S.siteexp.filter(e=>e.status==='submitted').length;let i=n.findIndex(x=>x.g&&/^(Plant|Masters|Settings|Admin)/i.test(x.g));if(i<0) i=n.length;
    if(ui.me&&!ui.me.admin&&!((ui.me.access&&ui.me.access.perms)||[]).some(p=>p!=='site_accounts'&&p!=='reports')) return [{g:'Accounts'},{v:'siteacc',l:'Site expenses',i:'tag',b:t}];
    n.splice(i,0,{g:'Accounts'},{v:'siteacc',l:'Site expenses',i:'tag',b:t})}
  if(ui.role==='site'&&isPM()){const pid=siteProject();const s=expSum(pid);let i=n.findIndex(x=>x.v==='s_fuel');if(i<0) i=n.length-1;n.splice(i+1,0,{v:'s_exp',l:'Expense register',i:'tag',b:s.query+s.unack})}
  return n}}
{const prev=alerts;alerts=function(){const o=prev();
  if(ui.role==='site'&&isPM()){const s=expSum(siteProject());if(s.query) o.push({tone:'red',i:'tag',t:`${s.query} expense${s.query>1?'s':''} queried by the accountant`,s:'Answer and send again',v:'s_exp'});if(s.unack) o.push({tone:'amber',i:'tag',t:`Money from HQ to confirm (${s.unack})`,s:'Confirm when it reaches you',v:'s_exp'})}
  if(ui.role==='hq'&&(isAdm()||can('site_accounts'))){const n=S.siteexp.filter(e=>e.status==='submitted').length;if(n) o.push({tone:'amber',i:'tag',t:`${n} site expense${n>1?'s':''} to check`,s:'Site expenses',v:'siteacc'});
    const neg=S.projects.filter(p=>p.active!==false&&expSum(p.id).bal<-0.5);if(neg.length) o.push({tone:'red',i:'tag',t:`${neg.length} site${neg.length>1?'s have':' has'} spent more than received`,s:neg.slice(0,3).map(p=>p.name||p.code).join(' · '),v:'siteacc'})}
  return o}}
// the accountant opens on Site expenses
const acctOnly=()=>{const me=ui.me;if(!me||me.role!=='hq'||me.admin) return false;const ps=(me.access&&me.access.perms)||[];return ps.includes('site_accounts')&&!ps.some(p=>p!=='site_accounts'&&p!=='reports')};

/* ---------- advance requests (9.56.0): the PM asks HQ for money; the accountant processes it ---------- */
const ADV_ST={pending:['With the accountant','amber'],paid:['Paid','green'],rejected:['Rejected','red'],cancelled:['Cancelled','plain']};
A.expTab=d=>{ui.f.extab=d.v;render()};
function advList(list,hq){list=list.slice().sort((a,b)=>(b.at||0)-(a.at||0));
  return `<section class="card">${list.length?`<div class="tw"><table class="t"><thead><tr><th>Date</th>${hq&&!ui.f.exsite?'<th>Site</th>':''}<th>What for</th><th class="num">Asked</th><th>Needed by</th><th class="num">Cash in hand then</th><th>Status</th><th></th></tr></thead><tbody>
   ${list.map(r=>{const st=ADV_ST[r.status]||[r.status,''];return `<tr><td class="nowrap">${fd(r.date)}<small class="muted block mono">${esc(r.no||'')}</small></td>${hq&&!ui.f.exsite?`<td class="small">${esc(projName(r.projectId))}</td>`:''}
     <td>${esc(r.purpose||'')}${(r.breakup||[]).length?`<small class="muted block">${r.breakup.map(b=>esc(expHead(b.head))+' '+expM(b.amount)).join(' · ')}</small>`:''}${r.acctNote?`<small class="block ${r.status==='rejected'?'t-red':'muted'}">Accountant: ${esc(r.acctNote)}</small>`:''}</td>
     <td class="num mono"><b>${expM(r.amount)}</b></td><td class="small">${r.needBy?fd(r.needBy):'—'}</td><td class="num mono small">${r.balThen!=null?(r.balThen<0?'− ':'')+expM(Math.abs(r.balThen)):''}</td>
     <td><span class="chip ${st[1]}">${esc(st[0])}</span>${r.status==='paid'?`<small class="muted block">${expM(r.paidAmount)} · ${esc(r.fundNo||'')}</small>`:''}</td>
     <td class="num nowrap">${hq&&can('site_accounts')&&r.status==='pending'?`<button class="btn sm primary" data-act="advPay" data-id="${r.id}">${icon('check')} Process &amp; pay</button> <button class="btn sm ghost danger" data-act="advReject" data-id="${r.id}">Reject</button>`:''}
      ${!hq&&isPM()&&r.status==='pending'?`<button class="btn sm ghost" data-act="advCancel" data-id="${r.id}">Cancel</button>`:''}</td></tr>`}).join('')}</tbody></table></div>`
   :`<div class="card-b">${emptyBox('','No advance requests',hq?'Requests from project managers appear here.':'Press <b>Request advance</b> to ask HQ for money; the accountant processes it.')}</div>`}</section>`}
A.advNew=()=>{const s=expSum(siteProject());openModal({type:'advNew',bal:s.bal,d:{amount:'',needBy:'',purpose:'',breakup:[{head:'',amount:''}]}})};
A.advBk=()=>{ui.modal.d.breakup.push({head:'',amount:''});render()};A.advBkDel=d=>{const b=ui.modal.d.breakup;b.splice(+d.i,1);if(!b.length) b.push({head:'',amount:''});render()};
function advModal(m){const d=m.d;const busy=ui.busy?'disabled':'';const bk=sum(d.breakup,b=>num(b.amount));
  return wrap('Request an advance from HQ',`<p class="small muted">Cash in hand now: <b class="${m.bal<0?'t-red':''}">${m.bal<0?'− ':''}${expM(Math.abs(m.bal))}</b>. Your request goes to the accountant at HQ; the money he sends is added to your ledger.</p>
   <div class="fields">${field('Amount needed (₹) *','modal.d.amount',d.amount,'inputmode="decimal" placeholder="'+(bk?Math.round(bk):'0')+'"')}${field('Needed by','modal.d.needBy',d.needBy,'type="date" min="'+today()+'"')}
    <div class="f full"><label for="f-modal-d-purpose">What is it for? *</label><textarea class="inp" id="f-modal-d-purpose" data-bind="modal.d.purpose" rows="2" placeholder="e.g. Labour wages and diesel for the next two weeks of pipe laying">${esc(d.purpose||'')}</textarea></div></div>
   <h3 class="h3" style="margin:12px 0 6px">Break-up (optional)</h3>
   <div class="tw"><table class="t"><tbody>${d.breakup.map((b,i)=>`<tr><td><select class="inp sm" data-bind="modal.d.breakup.${i}.head" aria-label="Head ${i+1}"><option value="">— head —</option>${EXP_HEADS.map(h=>`<option value="${h[0]}" ${b.head===h[0]?'selected':''}>${esc(h[1])}</option>`).join('')}</select></td>
     <td class="num"><input class="inp sm num" style="max-width:140px" inputmode="decimal" data-bind="modal.d.breakup.${i}.amount" data-rerender="1" value="${esc(b.amount)}" placeholder="₹" aria-label="Amount ${i+1}"></td><td><button class="btn sm ghost" data-act="advBkDel" data-i="${i}" aria-label="Remove line ${i+1}">${icon('trash')}</button></td></tr>`).join('')}</tbody>
     ${bk?`<tfoot><tr><th>Break-up total</th><th class="num">${expM(bk)}</th><th></th></tr></tfoot>`:''}</table></div><div class="row" style="margin-top:6px"><button class="btn sm" data-act="advBk">${icon('plus')} Add head</button></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="advSave" ${busy}>${icon('check')} Send request to HQ</button>`)}
A.advSave=async()=>{const m=ui.modal,d=m.d;const bk=d.breakup.filter(b=>b.head&&num(b.amount)>0).map(b=>({head:b.head,amount:num(b.amount)}));let amt=num(d.amount);if(!(amt>0)&&bk.length) amt=sum(bk,b=>b.amount);
  if(!(amt>0)) return toast('Enter the amount needed.','err');if(!String(d.purpose||'').trim()) return toast('Write what the money is needed for.','err');
  let no='';if(await run(async()=>{no=await allocNo('ADV',S.expreq);await setDoc('expreq',newId(),{no,projectId:siteProject(),date:today(),amount:amt,needBy:d.needBy||'',purpose:String(d.purpose).trim(),breakup:bk,balThen:Math.round(m.bal*100)/100,status:'pending',at:Date.now()})},null)!==false){closeModal();ui.f.extab='adv';toast(`${no}: ${expM(amt)} asked — sent to the accountant`)}};
A.advCancel=d=>{const r=S.expreq.find(x=>x.id===d.id);if(!r) return;confirmBox({title:'Cancel '+r.no+'?',body:`<p>Your request for ${expM(r.amount)} will be withdrawn.</p>`,yes:'Cancel request',danger:true,onYes:async()=>{if(await run(()=>updDoc('expreq',r.id,{status:'cancelled'}),r.no+' cancelled')) closeModal()}})};
A.advPay=d=>{const r=S.expreq.find(x=>x.id===d.id);if(!r) return;const s=expSum(r.projectId);openModal({type:'advPay',reqId:r.id,d:{amount:String(r.amount),date:today(),mode:'NEFT',ref:'',note:''},bal:s.bal})};
function advPayModal(m){const r=S.expreq.find(x=>x.id===m.reqId);const d=m.d;const busy=ui.busy?'disabled':'';if(!r) return wrap('Advance','<p>Not found.</p>','<button class="btn" data-act="closeModal">Close</button>');const s=expSum(r.projectId);
  return wrap('Process advance · '+esc(r.no),`<div class="notice">${icon('tag')}<span><b>${esc(projName(r.projectId))}</b> — ${esc(r.byName||'')} asked for <b>${expM(r.amount)}</b>${r.needBy?' by '+fd(r.needBy):''}: ${esc(r.purpose||'')}${(r.breakup||[]).length?`<br><small>${r.breakup.map(b=>esc(expHead(b.head))+' '+expM(b.amount)).join(' · ')}</small>`:''}</span></div>
   <p class="small muted">Cash in hand at the site now <b class="${s.bal<0?'t-red':''}">${s.bal<0?'− ':''}${expM(Math.abs(s.bal))}</b> · expenses to check ${s.tocheck} · last 30 days spent ${expM(sum(S.siteexp.filter(e=>e.projectId===r.projectId&&e.status!=='rejected'&&e.date>=addDays(today(),-30)),e=>num(e.amount)))}</p>
   <div class="fields">${field('Amount to send (₹) *','modal.d.amount',d.amount,'inputmode="decimal"')}${field('Date','modal.d.date',d.date,'type="date"')}
    <div class="f full"><label>Mode</label>${seg('apmode',fundModes.map(x=>[x,x]),d.mode,'advMode')}</div>${field('UTR / cheque / reference','modal.d.ref',d.ref)}${field('Note to the PM','modal.d.note',d.note,'placeholder="optional, e.g. balance after next week\'s review"')}</div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="advPayGo" ${busy}>${icon('check')} Send money</button>`)}
A.advMode=d=>{ui.modal.d.mode=d.val;render()};
A.advPayGo=async()=>{const m=ui.modal,d=m.d;const r=S.expreq.find(x=>x.id===m.reqId);const amt=num(d.amount);if(!r) return;if(!(amt>0)) return toast('Enter the amount to send.','err');
  let no='';const fid=newId();if(await run(async()=>{no=await allocNo('FT',S.sitefund);
    await setDoc('sitefund',fid,{no,projectId:r.projectId,date:d.date||today(),amount:amt,mode:d.mode||'',ref:String(d.ref||'').trim(),note:(String(d.note||'').trim()||('Against advance request '+r.no)),reqId:r.id,reqNo:r.no,by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()});
    await updDoc('expreq',r.id,{status:'paid',paidAmount:amt,fundId:fid,fundNo:no,acctNote:String(d.note||'').trim(),doneBy:ui.uid,doneByName:(ui.me&&ui.me.name)||'',doneAt:Date.now()})},null)!==false){closeModal();toast(`${r.no} processed — ${expM(amt)} sent (${no})`)}};
A.advReject=d=>{const r=S.expreq.find(x=>x.id===d.id);if(!r) return;confirmBox({title:'Reject '+r.no,body:`<p>${esc(projName(r.projectId))}: ${expM(r.amount)} — ${esc(r.purpose||'')}</p>`,note:'Reason for the project manager *',noteArea:true,noteVal:'',yes:'Reject request',danger:true,
  onYes:async m=>{const n=String(m.noteVal||'').trim();if(!n) return toast('Write the reason.','err');if(await run(()=>updDoc('expreq',r.id,{status:'rejected',acctNote:n,doneBy:ui.uid,doneByName:(ui.me&&ui.me.name)||'',doneAt:Date.now()}),r.no+' rejected')) closeModal()}})};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(m&&m.type==='advNew') return advModal(m);if(m&&m.type==='advPay') return advPayModal(m);return prev.apply(this,arguments)}}
// HQ: requests waiting, on the Site expenses page and the bell
{const prev=vSiteAcc;vSiteAcc=function(){const h=prev.apply(this,arguments);if(ui.f.exsite) return h;const p=S.expreq.filter(r=>r.status==='pending');if(!p.length) return h;
  const card=`<section class="card"><div class="card-h"><h2>Advance requests from project managers</h2><span class="sub">${p.length} waiting · ${expM(sum(p,r=>num(r.amount)))}</span></div>${advList(p,true).replace(/^<section class="card">|<\/section>$/g,'')}</section>`;
  const i=h.indexOf('<section class="card">');return i>=0?h.slice(0,i)+card+h.slice(i):h+card}}
{const prev=alerts;alerts=function(){const o=prev();
  if(ui.role==='hq'&&(isAdm()||can('site_accounts'))){const p=S.expreq.filter(r=>r.status==='pending');if(p.length) o.unshift({tone:'amber',i:'tag',t:`${p.length} advance request${p.length>1?'s':''} from project managers`,s:p.slice(0,3).map(r=>projName(r.projectId)+' '+expM(r.amount)).join(' · '),v:'siteacc'})}
  if(ui.role==='site'&&isPM()){const d=S.expreq.filter(r=>r.projectId===siteProject()&&(r.status==='paid'||r.status==='rejected')&&(r.doneAt||0)>Date.now()-3*864e5);for(const r of d) o.push({tone:r.status==='paid'?'green':'red',i:'tag',t:`Advance ${r.no} ${r.status==='paid'?'paid: '+expM(r.paidAmount):'rejected'}`,s:r.status==='paid'?'Confirm when it reaches you':(r.acctNote||''),v:'s_exp'})}
  return o}}
{const prev=navItems;navItems=function(){const n=prev();if(ui.role==='hq'){const it=n.find(x=>x.v==='siteacc');if(it) it.b=(it.b||0)+S.expreq.filter(r=>r.status==='pending').length}return n}}

/* ---------- HQ (administrator / site-stock right): add stock at any site's store (9.56.0) ---------- */
A.hqAddStock=()=>openModal({type:'hqAddStock',d:{pid:ui.f.ss||'',store:''}});
ACT_PERM.hqAddStock='sitestock_edit';
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='hqAddStock') return prev.apply(this,arguments);const d=m.d;const st=d.pid?projStores(d.pid):[];
  return wrap('Add stock at a site store',`<p class="small muted">Material lying at a site that is not in its stock register. Added by HQ, it counts at once — the project manager does not have to approve it.</p>
   <div class="fields"><div class="f full"><label for="has-site">Site *</label><select class="inp" id="has-site" data-bind="modal.d.pid" data-rerender="1"><option value="">— choose the site —</option>${S.projects.filter(p=>p.active!==false).map(p=>`<option value="${p.id}" ${d.pid===p.id?'selected':''}>${esc(p.name||p.code)} · ${esc(p.code||'')}</option>`).join('')}</select></div>
   ${st.length>1?`<div class="f full"><label for="has-st">Store</label><select class="inp" id="has-st" data-bind="modal.d.store">${st.map(x=>`<option value="${esc(x.id)}" ${d.store===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>`:''}</div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="hqAddStockGo" ${d.pid?'':'disabled'}>${icon('plus')} Enter the items</button>`)}}
A.hqAddStockGo=()=>{const d=ui.modal.d;if(!d.pid) return toast('Choose the site.','err');const pid=d.pid,sto=d.store;closeModal();A.openStock({p:pid});if(sto&&ui.modal&&ui.modal.d) ui.modal.d.storeId=sto;render()};
