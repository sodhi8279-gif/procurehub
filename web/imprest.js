'use strict';
/* ================= IMPREST HELD BY A PERSON (9.58.0) =================
   Cash expenses — any login ticked "Holds an imprest" (and every site project manager) spends from his own imprest:
     Add expense · My imprest (ledger, cash in hand) · Money received · Money requisitions (MRQ/…).
   Enter for others — a login with "Can enter expenses for others" picks whose imprest an expense comes from,
     among the holders linked to him. Entered by and Spent by are both recorded.
   Expense controller (HQ right expense_control) — monitors every holder and site, verifies / queries / rejects
     expenses, forwards money requisitions to HQ for approval (or returns / rejects them). Until someone has that
     right the accountant does this as before.
   View-only login — sees everything the administrator sees; the server refuses every change. */

/* ---------- who is who ---------- */
const impMe=()=>ui.me||{};
// 9.62.0: only a person assigned to expenses — ticked "Holds an imprest" — or a project manager who already has entries
const impHasEntries=()=>{const K=[ui.uid];if(ui.role==='site'&&isPM()) K.push('pm:'+siteProject());return [...(S.sitefund||[]),...(S.siteexp||[]),...(S.expreq||[])].some(d=>K.includes(impKeyOf(d)))};
const impIsHolder=()=>!isViewer()&&!ui.preview&&!!(impMe().imprest||(ui.role==='site'&&isPM()));
const impLinked=()=>isViewer()?[]:(impMe().expFor||[]);
const impAdmAll=()=>isAdm()&&!isRO();
const impCanUse=()=>impAdmAll()||impIsHolder()||impLinked().length>0;
const impPeople=()=>{if(!ui.people&&!ui.peopleTried&&typeof msgLoadPeople==='function') msgLoadPeople();return ui.people||[]};
const impPerson=id=>id===ui.uid&&ui.me?ui.me:(impPeople().find(p=>p.id===id)||(ui.users||[]).find(u=>u.id===id));
const impIsPmP=p=>!!p&&p.role==='site'&&(p.siteRole==='pm'||p.siteRole==='dpm');
// the keys an imprest is found under: the person, and for a project manager his site's entries from before 9.58.0
function impKeys(id){if(String(id).startsWith('pm:')) return [id];const p=impPerson(id);const k=[id];if(impIsPmP(p)) k.push('pm:'+p.projectId);return k}
const impKeyOf=d=>d.spentBy||d.holderId||d.imprestOf||(d.projectId&&d.projectId!=='hq'?'pm:'+d.projectId:'');
function impName(id){if(!id) return '';if(String(id).startsWith('pm:')) return 'Project manager · '+projName(id.slice(3));const p=impPerson(id);return p?p.name:'(login removed)'}
const impPlace=p=>!p?'':p.role==='site'?p.projectId:(p.impSite||'hq');
const impPlaceLbl=pid=>!pid||pid==='hq'?'HQ':(proj(pid)?(proj(pid).name||projCode(pid)):projCode(pid));
function impWhere(id){if(String(id).startsWith('pm:')) return projCode(id.slice(3));const p=impPerson(id);if(!p) return '';return p.role==='site'?projCode(p.projectId):(p.impSite?'HQ · imprest for '+impPlaceLbl(p.impSite):'HQ')}
// the expense controller checks expenses; while nobody has that right the accountant does
const expCtl=()=>!isViewer()&&(isAdm()||can('expense_control')||(can('site_accounts')&&!ui.expCtlTaken));
const impOwn=d=>{const k=impKeyOf(d);return !isViewer()&&(d.by===ui.uid||impKeys(ui.uid).includes(k)||impLinked().includes(k))};

/* ---------- the imprest of one holder ---------- */
function impLedger(id){const K=impKeys(id);const has=k=>K.includes(k);const rows=[];
  for(const f of S.sitefund.filter(f=>f.opening&&f.status!=='rejected'&&f.dir!=='none'&&has(impKeyOf(f)))){const a=fundAmt(f);rows.push({date:f.date,at:(f.at||0)-1e13,kind:'open',ref:'Opening',text:`Opening balance · ${a<0?'amount due to him (spent from his own money)':'advance already with him'}${f.note?' — '+f.note:''}${f.status==='declared'?' (to be confirmed)':''}`,cr:Math.max(a,0),dr:Math.max(-a,0),doc:f})}
  for(const f of S.sitefund.filter(f=>!f.opening&&has(impKeyOf(f)))) rows.push({date:f.date,at:f.at||0,kind:'fund',ref:f.no,text:f.selfRecv?`Received in hand from ${f.from||''} · ${f.mode||''}${f.ref?' '+f.ref:''}${f.note?' — '+f.note:''}${f.status==='pending'?' (to be confirmed)':''}`:`Money received · ${f.mode||''}${f.ref?' '+f.ref:''}${f.note?' — '+f.note:''}`,cr:num(f.amount),dr:0,doc:f});
  for(const e of S.siteexp.filter(e=>has(impKeyOf(e))&&e.status!=='rejected')) rows.push({date:e.date,at:e.at||0,kind:'exp',ref:e.no,text:`${expHead(e.head)} · ${e.desc||''}${e.paidTo?' — '+e.paidTo:''}${e.byName&&e.by!==e.spentBy&&e.spentBy?' (entered by '+e.byName+')':''}`,cr:0,dr:num(e.amount),doc:e});
  const fromImp=(x,legacyPid)=>x.imprestOf?has(x.imprestOf):!!legacyPid&&has('pm:'+legacyPid);
  for(const c of S.cashbuys.filter(c=>!['draft','rejected','cancelled'].includes(c.status)&&c.payTerm!=='credit'&&c.paidFrom!=='hq'&&fromImp(c,(c.enteredFor||c).location==='site'?(c.enteredFor||c).projectId:''))) rows.push({date:c.date,at:c.at||0,kind:'cash',ref:c.no,text:`Cash purchase · ${c.shop||''}${c.purpose?' — '+c.purpose:''}`,cr:0,dr:num(c.total),doc:c});
  for(const b of (S.mess||[]).filter(x=>x.kind==='buy'&&x.paidFrom==='imprest'&&x.status!=='cancelled'&&fromImp(x,String(x.projectId).split('#')[0]!=='hq'?String(x.projectId).split('#')[0]:''))) rows.push({date:b.date,at:b.at||0,kind:'mess',ref:b.no,text:`Mess · ${b.daily?'daily items':'purchase'}${b.shop?' — '+b.shop:''}`,cr:0,dr:num(b.amount),doc:b});
  for(const p of (S.hotel||[]).filter(x=>x.kind==='pay'&&x.paidFrom==='imprest'&&fromImp(x,String(x.projectId).split('#')[0]!=='hq'?String(x.projectId).split('#')[0]:''))) rows.push({date:p.date,at:p.at||0,kind:'hotel',ref:p.no,text:`Hotel · ${p.hotelName||''}`,cr:0,dr:num(p.amount),doc:p});
  rows.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.at-b.at);let bal=0;for(const r of rows){bal+=r.cr-r.dr;r.bal=Math.round(bal*100)/100}return rows}
function impSum(id){const K=impKeys(id);const L=impLedger(id);const e=S.siteexp.filter(x=>K.includes(impKeyOf(x)));const f=S.sitefund.filter(x=>K.includes(impKeyOf(x)));
  const recv=sum(L.filter(r=>r.kind==='fund'),r=>r.cr),spent=sum(L.filter(r=>r.kind==='exp'),r=>r.dr),other=sum(L.filter(r=>r.kind!=='fund'&&r.kind!=='exp'&&r.kind!=='open'),r=>r.dr),open=sum(L.filter(r=>r.kind==='open'),r=>r.cr-r.dr);
  const op=f.find(x=>x.opening&&x.status!=='rejected');
  return {recv,spent,other,open,opening:op||null,bal:open+recv-spent-other,tocheck:e.filter(x=>x.status==='submitted').length,query:e.filter(x=>x.status==='query').length,unack:f.filter(x=>!x.ackAt&&!x.opening).length,
    mrq:S.expreq.filter(r=>K.includes(impKeyOf(r))&&['pending','forwarded','approved','returned'].includes(r.status)).length,last:e.reduce((m,x)=>x.date>m?x.date:m,'')}}
// every holder with entries or the imprest tick, for the controller
function impAllHolders(){const ids=new Set(impPeople().filter(p=>p.imprest).map(p=>p.id));
  for(const d of [...S.sitefund,...S.siteexp,...S.expreq]){const k=impKeyOf(d);if(k) ids.add(k)}
  // an old "pm:<site>" key joins its project manager when there is one
  for(const k of [...ids]) if(k.startsWith('pm:')&&impPeople().some(p=>impIsPmP(p)&&'pm:'+p.projectId===k&&ids.has(p.id))) ids.delete(k);
  for(const k of [...ids]) if(k.startsWith('pm:')){const pm=impPeople().find(p=>impIsPmP(p)&&'pm:'+p.projectId===k);if(pm){ids.delete(k);ids.add(pm.id)}}
  return [...ids]}

/* ---------- the register of one holder ---------- */
function impRegister(id,own){const s=impSum(id);const K=impKeys(id);const tab=ui.f.imtab||'exp';const ctl=expCtl()&&!own;
  const ex=S.siteexp.filter(e=>K.includes(impKeyOf(e))).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.at||0)-(a.at||0));const fl=ui.f.imst||'';const list=ex.filter(e=>!fl||e.status===fl);
  const funds=[...S.sitefund,...(S.sitefundRej||[])].filter(f=>K.includes(impKeyOf(f))&&!f.opening).sort((a,b)=>(b.date||'').localeCompare(a.date||''));const reqs=S.expreq.filter(r=>K.includes(impKeyOf(r)));
  const meHold=K.includes(ui.uid)||(ui.role==='site'&&isPM()&&K.includes('pm:'+siteProject()));
  const kp=`<div class="kpis"><div class="kpi" data-tone="green"><span class="k">Money received</span><span class="v">${expM(s.recv)}</span><span class="d">${funds.filter(f=>f.status!=='rejected').length} payment${funds.filter(f=>f.status!=='rejected').length===1?'':'s'}</span></div>
    <div class="kpi" data-tone="orange"><span class="k">Expenses</span><span class="v">${expM(s.spent)}</span><span class="d">${ex.filter(e=>e.status!=='rejected').length} entries</span></div>
    <div class="kpi" data-tone="violet"><span class="k">Paid for purchases</span><span class="v">${expM(s.other)}</span><span class="d">cash purchases, mess, hotels</span></div>
    <div class="kpi" data-tone="${s.bal<0?'red':'blue'}"><span class="k">Cash in hand</span><span class="v ${s.bal<0?'t-red':''}">${s.bal<0?'− ':''}${expM(Math.abs(s.bal))}</span><span class="d">${s.bal<0?'spent more than received':'received less spent'}</span></div></div>`;
  const toAck=meHold?funds.filter(f=>!f.ackAt&&!f.selfRecv):[];
  const toConf=!own&&impRecvCanConf()?funds.filter(f=>f.selfRecv&&f.status==='pending'&&f.by!==ui.uid):[];
  const conf=toConf.length?`<div class="notice warn">${icon('alert')}<span><b>Money recorded as received in hand — confirm it:</b> ${toConf.map(f=>`<span class="nowrap">${esc(f.no||'')} · ${expM(f.amount)} from ${esc(f.from||'')} · ${fd(f.date)} <button class="btn sm primary" data-act="impRecvConf" data-id="${f.id}">${icon('check')} Confirm</button> <button class="btn sm ghost danger" data-act="impRecvRej" data-id="${f.id}">Reject</button></span>`).join(' ')}</span></div>`:'';
  const ack=toAck.length?`<div class="notice warn">${icon('alert')}<span><b>Money sent to you — confirm you received it:</b> ${toAck.map(f=>`<span class="nowrap">${esc(f.no)} · ${expM(f.amount)} · ${fd(f.date)} <button class="btn sm primary" data-act="expAck" data-id="${f.id}">${icon('check')} Received</button></span>`).join(' ')}</span></div>`:'';
  const qn=own&&s.query?`<div class="notice err">${icon('alert')}<span>The expense controller has a <b>query on ${s.query} expense${s.query>1?'s':''}</b>. Open it, answer, and send it again.</span></div>`:'';
  const tb=`<div class="toolbar">${seg('imtab',[['exp',`Expenses (${ex.length})`],['ledger','Imprest ledger'],['funds',`Money received (${funds.length})`],['mrq',`Money requisitions (${reqs.length})`]],tab)}<span class="spacer"></span>
    ${own||isAdm()?`<button class="btn" data-act="impRecvNew" data-h="${esc(id)}">${icon('plus')} Money received</button>`:''}${own?`<button class="btn" data-act="impMrqNew" data-h="${esc(id)}">${icon('dl')} Request money</button><button class="btn primary" data-act="impExpNew" data-h="${esc(id)}">${icon('plus')} Add expense</button>`:''}
    <button class="btn" data-act="impPrint" data-h="${esc(id)}">${icon('doc')} Print</button><button class="btn" data-act="impXlsx" data-h="${esc(id)}">${icon('dl')} Download</button></div>`;
  let body='';
  if(tab==='exp'){body=`<div class="toolbar">${seg('imst',[['','All'],['submitted',`To be checked (${s.tocheck})`],['query',`Query (${s.query})`],['verified','Verified'],['rejected','Rejected']],fl)}${ctl&&s.tocheck?`<span class="spacer"></span><button class="btn" data-act="impVerifyAll" data-h="${esc(id)}">${icon('check')} Verify all ${s.tocheck}</button>`:''}</div>
    <section class="card">${list.length?`<div class="tw"><table class="t exp-t"><thead><tr><th>Date</th><th>Head</th><th>What for</th><th>Paid to</th><th class="num">Amount</th><th>Bill</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(e=>{const st=EXP_ST[e.status]||[e.status,''];return `<tr><td class="nowrap">${fd(e.date)}<small class="muted block mono">${esc(e.no||'')}</small>${e.byName&&e.spentBy&&e.by!==e.spentBy?`<small class="block t-violet">entered by ${esc(e.byName)}</small>`:''}</td><td class="small">${esc(expHead(e.head))}<small class="muted block">${esc(e.projectId==='hq'?'HQ':projCode(e.projectId))}</small></td>
      <td>${esc(e.desc||'')}${e.answer?`<small class="block muted">Answer: ${esc(e.answer)}</small>`:''}${e.acctNote?`<small class="block ${e.status==='verified'?'muted':'t-red'}">Controller: ${esc(e.acctNote)}</small>`:''}</td>
      <td class="small">${esc(e.paidTo||'')}${e.payMode?`<small class="muted block">${esc(e.payMode)}</small>`:''}</td><td class="num mono"><b>${expM(e.amount)}</b></td>
      <td class="small">${e.billNo?esc(e.billNo):''}${(e.photos||[]).length?` ${e.photos.map(p=>`<a href="/files/${esc(p)}" target="_blank" rel="noopener" title="Photo of the bill">${icon('img','xs')}</a>`).join(' ')}`:(e.billNo?'':'<span class="muted">—</span>')}</td>
      <td><span class="chip ${st[1]}">${esc(st[0])}</span>${e.checkedByName&&e.status!=='submitted'?`<small class="muted block">${esc(e.checkedByName)}</small>`:''}</td>
      <td class="num nowrap">${own&&impOwn(e)&&(e.status==='submitted'||e.status==='query')?`<button class="btn sm" data-act="expEdit" data-id="${e.id}">${icon('edit')} ${e.status==='query'?'Answer':'Edit'}</button>${e.status==='submitted'?` <button class="btn sm ghost" data-act="impExpDel" data-id="${e.id}" aria-label="Delete ${esc(e.no||'')}">${icon('trash')}</button>`:''}`:''}
       ${ctl&&e.status!=='verified'?`<button class="btn sm primary" data-act="expCheck" data-id="${e.id}" data-to="verified">${icon('check')} Verify</button> <button class="btn sm" data-act="expCheck" data-id="${e.id}" data-to="query">Query</button> <button class="btn sm ghost danger" data-act="expCheck" data-id="${e.id}" data-to="rejected">Reject</button>`:''}
       ${ctl&&e.status==='verified'?`<button class="btn sm ghost" data-act="expCheck" data-id="${e.id}" data-to="submitted" title="Undo the check">Undo</button>`:''}</td></tr>`}).join('')}</tbody>
      <tfoot><tr><th colspan="4">Total shown</th><th class="num">${expM(sum(list.filter(e=>e.status!=='rejected'),e=>num(e.amount)))}</th><th colspan="3"></th></tr></tfoot></table></div>`
      :`<div class="card-b">${emptyBox('','No expenses here',own?'Press <b>Add expense</b> to enter what was spent. A photo of the bill is optional.':'Expenses appear here as they are entered.')}</div>`}</section>`}
  else if(tab==='ledger'){const L=impLedger(id);body=`<section class="card">${L.length?`<div class="tw"><table class="t"><thead><tr><th>Date</th><th>Ref.</th><th>Particulars</th><th class="num">Received</th><th class="num">Spent</th><th class="num">Balance</th></tr></thead><tbody>
    ${L.map(r=>`<tr><td class="nowrap">${fd(r.date)}</td><td class="mono small nowrap">${esc(r.ref||'')}</td><td>${esc(r.text)}${r.kind==='exp'&&r.doc.status!=='verified'?` <span class="chip ${(EXP_ST[r.doc.status]||[])[1]||''} xs">${esc((EXP_ST[r.doc.status]||[r.doc.status])[0])}</span>`:''}</td><td class="num mono">${r.cr?expM(r.cr):''}</td><td class="num mono">${r.dr?expM(r.dr):''}</td><td class="num mono ${r.bal<0?'t-red':''}"><b>${r.bal<0?'− ':''}${expM(Math.abs(r.bal))}</b></td></tr>`).join('')}</tbody>
    <tfoot><tr><th colspan="3">Total</th><th class="num">${expM(s.recv)}</th><th class="num">${expM(s.spent+s.other)}</th><th class="num">${s.bal<0?'− ':''}${expM(Math.abs(s.bal))}</th></tr></tfoot></table></div>`:`<div class="card-b">${emptyBox('','The ledger is empty','Money received, expenses and purchases paid from this imprest appear here in date order with the running balance.')}</div>`}</section>`}
  else if(tab==='mrq') body=advList(reqs,!own);
  else body=`<section class="card">${funds.length?`<div class="tw"><table class="t"><thead><tr><th>Date</th><th>No.</th><th>Mode · ref.</th><th>Note</th><th class="num">Amount</th><th>Received</th></tr></thead><tbody>
    ${funds.map(f=>`<tr><td>${fd(f.date)}</td><td class="mono small">${esc(f.no||'')}${f.reqNo?`<small class="muted block">${esc(f.reqNo)}</small>`:''}</td><td class="small">${esc(f.mode||'')} ${esc(f.ref||'')}</td><td class="small">${f.selfRecv?`<b>From ${esc(f.from||'')}</b> `:''}${esc(f.note||'')}${f.byName?`<small class="muted block">${f.selfRecv?'recorded':'sent'} by ${esc(f.byName)}</small>`:''}${(f.photos||[]).map(p=>` <a href="/files/${esc(p)}" target="_blank" rel="noopener" title="Receipt">${icon('img','xs')}</a>`).join('')}</td><td class="num mono"><b class="${f.status==='rejected'?'t-red':''}" style="${f.status==='rejected'?'text-decoration:line-through':''}">${expM(f.amount)}</b></td>
      <td>${f.selfRecv?impRecvState(f,own):f.ackAt?`<span class="chip green">Received</span><small class="muted block">${esc(f.ackByName||'')}</small>`:(meHold?`<button class="btn sm primary" data-act="expAck" data-id="${f.id}">${icon('check')} Received</button>`:'<span class="chip amber">Not confirmed yet</span>')}</td></tr>`).join('')}</tbody></table></div>`
    :`<div class="card-b">${emptyBox('','No money received yet',own?'Raise a <b>money requisition</b>; after HQ approves it the accountant sends the money and it appears here. Cash handed to you directly? Press <b>Money received</b>.':'')}</div>`}</section>`;
  return kp+impOpenBox(id,own,s)+ack+conf+qn+tb+body}

/* ---------- Cash expenses: my imprest, or one I enter for ---------- */
function impWhoList(){const l=[];if(impIsHolder()) l.push(ui.uid);for(const id of impLinked()) if(!l.includes(id)) l.push(id);
  if(impAdmAll()) for(const p of impPeopleSorted()) if(!l.includes(p.id)&&p.id!==ui.uid) l.push(p.id);return l}
// everyone active (not view-only), HQ first, then site by site
const impPeopleSorted=()=>impPeople().filter(p=>!p.viewer).slice().sort((a,b)=>(a.role==='hq'?'':projCode(a.projectId)).localeCompare(b.role==='hq'?'':projCode(b.projectId))||String(a.name).localeCompare(b.name));
function vCashExp(){const l=impWhoList();if(!l.length) return `<section class="card">${emptyBox('','You do not hold an imprest','The administrator ticks <b>Holds an imprest</b> in your login (Settings → people) to give you cash for expenses, or links you to people whose expenses you enter.')}</section>`;
  const who=l.includes(ui.f.impWho)?ui.f.impWho:l[0];
  const grp=id=>{if(id===ui.uid) return 'Mine';const p=impPerson(id);return !p||p.role==='hq'?'Headquarters':projLabel(p.projectId)};const groups=[];for(const id of l){const g=grp(id);let x=groups.find(y=>y[0]===g);if(!x){x=[g,[]];groups.push(x)}x[1].push(id)}
  const opt=id=>`<option value="${esc(id)}" ${who===id?'selected':''}>${id===ui.uid?'Mine — '+esc((ui.me&&ui.me.name)||''):esc(impName(id))+(impPerson(id)&&impPerson(id).designation?' · '+esc(impPerson(id).designation):'')+(impPerson(id)&&impPerson(id).impSite?' · imprest for '+esc(impPlaceLbl(impPerson(id).impSite)):'')}</option>`;
  const pick=l.length>1?`<div class="toolbar imp-who"><label class="small muted" for="imp-who">${impAdmAll()?'Person':'Whose imprest'}</label><select class="inp auto" id="imp-who" data-bind="f.impWho" data-rerender="1">${groups.length>1?groups.map(([g,ids])=>`<optgroup label="${esc(g)}">${ids.map(opt).join('')}</optgroup>`).join(''):l.map(opt).join('')}</select>${who!==ui.uid?`<span class="chip violet">You are entering for ${esc(impName(who))} · ${esc(impWhere(who))}</span>`:''}${impAdmAll()&&who!==ui.uid&&!(impPerson(who)||{}).imprest?'<small class="muted">Not ticked "Holds an imprest" — he will see these entries once it is ticked in his login.</small>':''}</div>`:'';
  return pick+impRegister(who,true)}

A.impExpNew=d=>{openModal({type:'expNew',hid:d.h,d:{date:today(),head:'',amount:'',paidTo:'',desc:'',billNo:'',payMode:'Cash',photos:[],answer:''}})};
{const prev=A.expSave;A.expSave=async function(){const m=ui.modal;if(!m||!m.hid||m.id) return prev.apply(this,arguments);const d=m.d;const amt=num(d.amount);
  if(!d.head) return toast('Choose the expense head.','err');if(!(amt>0)) return toast('Enter the amount.','err');if(!String(d.desc||'').trim()) return toast('Write what the money was spent on.','err');if(d.date>today()) return toast('The date cannot be in the future.','err');
  const p=impPerson(m.hid);let no='';
  if(await run(async()=>{no=await allocNo('EX',S.siteexp);await setDoc('siteexp',newId(),{no,date:d.date,head:d.head,amount:amt,paidTo:String(d.paidTo||'').trim(),desc:String(d.desc).trim(),billNo:String(d.billNo||'').trim(),payMode:d.payMode||'Cash',photos:d.photos||[],spentBy:m.hid,projectId:impPlace(p)||'hq',status:'submitted',at:Date.now()})},null)!==false){closeModal();toast(`${no} saved — ${expM(amt)}${m.hid!==ui.uid?' for '+impName(m.hid):''}`)}}}
// the expense window says whose money it is
{const prev=modalHtml;modalHtml=function(){const h=prev.apply(this,arguments);const m=ui.modal;if(!m||m.type!=='expNew'||!m.hid||m.hid===ui.uid) return h;const k='<div class="f full"><label>Expense head *</label>';const i=h.indexOf(k);
  return i<0?h:h.slice(0,i)+`<div class="notice">${icon('user')}<span>Spent by <b>${esc(impName(m.hid))}</b> — from his imprest. You are recorded as the person who entered it.</span></div>`+h.slice(i)}}
A.impExpDel=d=>{const e=S.siteexp.find(x=>x.id===d.id);if(!e) return;confirmBox({title:'Delete '+e.no+'?',body:`<p>${esc(expHead(e.head))} · ${expM(e.amount)} · ${esc(e.desc||'')}</p>`,yes:'Delete',danger:true,onYes:async()=>{if(await run(()=>delDoc('siteexp',e.id),e.no+' deleted')) closeModal()}})};
A.impMrqNew=d=>{const s=impSum(d.h);openModal({type:'advNew',hid:d.h,bal:s.bal,d:{amount:'',needBy:'',purpose:'',breakup:[{head:'',amount:''}]}})};
{const prev=A.advSave;A.advSave=async function(){const m=ui.modal;if(!m||!m.hid) return prev.apply(this,arguments);const d=m.d;const bk=d.breakup.filter(b=>b.head&&num(b.amount)>0).map(b=>({head:b.head,amount:num(b.amount)}));let amt=num(d.amount);if(!(amt>0)&&bk.length) amt=sum(bk,b=>b.amount);
  if(!(amt>0)) return toast('Enter the amount needed.','err');if(!String(d.purpose||'').trim()) return toast('Write what the money is needed for.','err');const p=impPerson(m.hid);const s=impSum(m.hid);
  let no='';if(await run(async()=>{no=await allocNo('MRQ',S.expreq);await setDoc('expreq',newId(),{no,holderId:m.hid,projectId:impPlace(p)||'hq',date:today(),amount:amt,needBy:d.needBy||'',purpose:String(d.purpose).trim(),breakup:bk,balThen:Math.round(s.bal*100)/100,pendingExp:s.tocheck,status:'pending',at:Date.now()})},null)!==false){closeModal();ui.f.imtab='mrq';toast(`${no}: ${expM(amt)} asked — sent to the expense controller`)}}}
// the requisition window: wording for any holder
{const prev=modalHtml;modalHtml=function(){let h=prev.apply(this,arguments);const m=ui.modal;if(!m||m.type!=='advNew') return h;
  h=h.replace('Request an advance from HQ','Money requisition').replace('Your request goes to the accountant at HQ; the money he sends is added to your ledger.',`It goes to the expense controller, who forwards it to HQ for approval. The accountant then sends the money${m.hid&&m.hid!==ui.uid?' to '+esc(impName(m.hid)):''}; it is added to the imprest.`).replace('Send request to HQ','Send requisition');
  const s=m.hid?impSum(m.hid):null;if(s&&s.tocheck) h=h.replace('</p>',` · ${s.tocheck} expense${s.tocheck>1?'s':''} not yet checked</p>`);return h}}
// the holder: change a returned requisition and send it again
A.mrqResend=d=>{const r=S.expreq.find(x=>x.id===d.id);if(!r) return;openModal({type:'advNew',hid:impKeyOf(r),reqId:r.id,bal:impSum(impKeyOf(r)).bal,d:{amount:String(r.amount),needBy:r.needBy||'',purpose:r.purpose||'',breakup:(r.breakup||[]).length?r.breakup.map(b=>({head:b.head,amount:String(b.amount)})):[{head:'',amount:''}],answer:''}})};
{const prev=A.advSave;A.advSave=async function(){const m=ui.modal;if(!m||!m.reqId) return prev.apply(this,arguments);const d=m.d;const bk=d.breakup.filter(b=>b.head&&num(b.amount)>0).map(b=>({head:b.head,amount:num(b.amount)}));let amt=num(d.amount);if(!(amt>0)&&bk.length) amt=sum(bk,b=>b.amount);
  if(!(amt>0)) return toast('Enter the amount needed.','err');const r=S.expreq.find(x=>x.id===m.reqId);
  if(await run(()=>updDoc('expreq',m.reqId,{status:'pending',amount:amt,needBy:d.needBy||'',purpose:String(d.purpose||'').trim(),breakup:bk,answer:String(d.answer||'').trim()}),(r?r.no:'Requisition')+' sent again')) closeModal()}}
{const prev=modalHtml;modalHtml=function(){let h=prev.apply(this,arguments);const m=ui.modal;if(!m||m.type!=='advNew'||!m.reqId) return h;const r=S.expreq.find(x=>x.id===m.reqId);
  if(r&&r.acctNote) h=h.replace('<div class="fields">',`<div class="notice err">${icon('alert')}<span><b>Returned by ${esc(r.doneByName||'the expense controller')}:</b> ${esc(r.acctNote)}</span></div><div class="fields">`);
  return h.replace('<h3 class="h3" style="margin:12px 0 6px">Break-up (optional)</h3>',`<div class="f full"><label for="f-modal-d-answer">Your answer</label><textarea class="inp" id="f-modal-d-answer" data-bind="modal.d.answer" rows="2">${esc(m.d.answer||'')}</textarea></div><h3 class="h3" style="margin:12px 0 6px">Break-up (optional)</h3>`).replace('Send requisition','Send again')}}
A.mrqReturn=d=>{const r=S.expreq.find(x=>x.id===d.id);if(!r) return;confirmBox({title:'Return '+r.no,body:advSummary(r),note:'Your query for the holder *',noteArea:true,noteVal:'',yes:'Return with query',
  onYes:async m=>{const n=String(m.noteVal||'').trim();if(!n) return toast('Write the query.','err');if(await run(()=>updDoc('expreq',r.id,{status:'returned',acctNote:n,doneBy:ui.uid,doneByName:(ui.me&&ui.me.name)||'',doneAt:Date.now()}),r.no+' returned to the holder')) closeModal()}})};
A.impVerifyAll=d=>{const K=impKeys(d.h);const list=S.siteexp.filter(e=>K.includes(impKeyOf(e))&&e.status==='submitted');if(!list.length) return;confirmBox({title:`Verify ${list.length} expenses`,body:`<p>${esc(impName(d.h))}: ${list.length} expenses, ${expM(sum(list,e=>num(e.amount)))} in all.</p>`,yes:'Verify all',
  onYes:async()=>{if(await run(async()=>{for(const e of list) await updDoc('siteexp',e.id,{status:'verified',checkedBy:ui.uid,checkedByName:(ui.me&&ui.me.name)||'',checkedAt:Date.now()})},list.length+' expenses verified')) closeModal()}})};
A.impPrint=d=>{const id=d.h;const L=impLedger(id);const s=impSum(id);const b='border:1px solid #bbb;padding:4px 6px;font-size:11.5px';
  printHtml('Imprest '+impName(id),`<h2 style="margin:0">${esc(company())} — Imprest account</h2><p style="margin:4px 0 10px;font-size:12.5px"><b>${esc(impName(id))}</b> (${esc(impWhere(id))}) · printed ${fd(today())}</p>
   <p style="font-size:12.5px">Received <b>${expM(s.recv)}</b> · Expenses <b>${expM(s.spent)}</b> · Purchases <b>${expM(s.other)}</b> · Cash in hand <b>${s.bal<0?'− ':''}${expM(Math.abs(s.bal))}</b></p>
   <table style="border-collapse:collapse;width:100%"><tr>${['Date','Ref.','Particulars','Status','Received','Spent','Balance'].map(h=>`<th style="${b};background:#eee;text-align:left">${h}</th>`).join('')}</tr>
   ${L.map(r=>`<tr><td style="${b}">${fd(r.date)}</td><td style="${b}">${esc(r.ref||'')}</td><td style="${b}">${esc(r.text)}</td><td style="${b}">${r.kind==='exp'?esc((EXP_ST[r.doc.status]||[r.doc.status])[0]):r.kind==='fund'?(r.doc.ackAt?'Received':'Not confirmed'):''}</td><td style="${b};text-align:right">${r.cr?expM(r.cr):''}</td><td style="${b};text-align:right">${r.dr?expM(r.dr):''}</td><td style="${b};text-align:right">${r.bal<0?'− ':''}${expM(Math.abs(r.bal))}</td></tr>`).join('')}</table>
   <table style="width:100%;margin-top:46px;font-size:12px"><tr><td>Imprest holder</td><td style="text-align:center">Expense controller</td><td style="text-align:right">Approved by</td></tr></table>`)};
const impXRows=list=>list.map(e=>[e.no,e.date,impName(impKeyOf(e)),e.byName||'',e.projectId==='hq'?'HQ':projName(e.projectId),expHead(e.head),e.desc||'',e.paidTo||'',e.payMode||'',e.billNo||'',num(e.amount),(EXP_ST[e.status]||[e.status])[0],e.checkedByName||'',e.acctNote||'']);
const impXHdr=['No.','Date','Spent by','Entered by','Site','Head','What for','Paid to','Paid by','Bill no.','Amount','Status','Checked by','Controller note'];
A.impXlsx=d=>{const id=d.h;const K=impKeys(id);const L=impLedger(id);saveXlsx('imprest-'+String(impName(id)).replace(/[^\w]+/g,'-')+'-'+today()+'.xlsx',[{name:'Expenses',rows:[impXHdr,...impXRows(S.siteexp.filter(e=>K.includes(impKeyOf(e))))]},{name:'Ledger',rows:[['Date','Ref.','Particulars','Received','Spent','Balance'],...L.map(r=>[r.date,r.ref||'',r.text,r.cr||'',r.dr||'',r.bal])]}])};

/* ---------- HQ: by person, for the expense controller ---------- */
{const prev=vSiteAcc;vSiteAcc=function(){const by=ui.f.exby||'person';
  const sw=`<div class="toolbar">${seg('exby',[['person','By person (imprest holders)'],['site','By site']],by)}</div>`;
  if(by==='site') return sw+prev.apply(this,arguments);
  if(ui.f.exwho){const id=ui.f.exwho;return `<div class="toolbar"><button class="btn ghost" data-act="impWho" data-h="">${icon('back')} All holders</button><h2 style="margin:0">${esc(impName(id))}</h2><span class="muted">${esc(impWhere(id))}</span>${impAdmAll()&&!id.startsWith('pm:')?`<span class="spacer"></span><button class="btn" data-act="expFund" data-h="${esc(id)}">${icon('dl')} Send money</button><button class="btn primary" data-act="impExpNew" data-h="${esc(id)}">${icon('plus')} Add expense for him</button>`:''}</div>`+impRegister(id,false)}
  const rows=impAllHolders().map(id=>Object.assign({id},impSum(id))).filter(r=>ui.f.exall||r.recv||r.spent||r.other||r.mrq||impPerson(r.id)).filter(r=>{const p=impPerson(r.id);const pid=r.id.startsWith('pm:')?r.id.slice(3):(p&&p.role==='site'?p.projectId:'');return !pid||isAdm()||inScopeC(pid)});
  const tot=k=>sum(rows,r=>r[k]);const todo=S.siteexp.filter(e=>e.status==='submitted').sort((a,b)=>(a.date||'').localeCompare(b.date||''));
  const mrqOpen=S.expreq.filter(r=>['pending','forwarded','approved','returned'].includes(r.status));
  return sw+`<div class="toolbar">${isAdm()&&!isViewer()?`<button class="btn" data-act="expFund">${icon('plus')} Send money directly</button>`:''}<span class="spacer"></span><button class="btn" data-act="expXlsxAll">${icon('dl')} Download all</button></div>
   <div class="kpis"><div class="kpi" data-tone="green"><span class="k">Sent to holders</span><span class="v">${expM(tot('recv'))}</span><span class="d">${rows.length} holder${rows.length===1?'':'s'}</span></div><div class="kpi" data-tone="orange"><span class="k">Spent</span><span class="v">${expM(tot('spent')+tot('other'))}</span><span class="d">expenses and purchases</span></div>
    <div class="kpi" data-tone="blue"><span class="k">Cash with holders</span><span class="v">${expM(tot('bal'))}</span><span class="d">${rows.filter(r=>r.bal<0).length} negative</span></div><div class="kpi" data-tone="amber"><span class="k">To check</span><span class="v ${todo.length?'t-amber':''}">${todo.length}</span><span class="d">${mrqOpen.length} requisition${mrqOpen.length===1?'':'s'} open</span></div></div>
   <section class="card"><div class="card-h"><h2>Imprest holders</h2><span class="sub">click a person for his expenses, ledger and requisitions</span></div>${rows.length?`<div class="tw"><table class="t"><thead><tr><th>Holder</th><th>Where</th><th class="num">Received</th><th class="num">Expenses</th><th class="num">Purchases</th><th class="num">Cash in hand</th><th>Waiting</th><th>Last entry</th></tr></thead><tbody>
    ${rows.sort((a,b)=>b.tocheck-a.tocheck||a.bal-b.bal).map(r=>`<tr class="click" data-act="impWho" data-h="${esc(r.id)}"><td><b>${esc(impName(r.id))}</b></td><td class="small">${esc(impWhere(r.id))}</td><td class="num mono">${expM(r.recv)}</td><td class="num mono">${expM(r.spent)}</td><td class="num mono">${expM(r.other)}</td>
      <td class="num mono ${r.bal<0?'t-red':r.bal<1000&&r.recv?'t-amber':''}"><b>${r.bal<0?'− ':''}${expM(Math.abs(r.bal))}</b></td><td>${r.tocheck?`<span class="chip amber">${r.tocheck} to check</span>`:''}${r.query?` <span class="chip red">${r.query} query</span>`:''}${r.mrq?` <span class="chip violet">${r.mrq} MRQ</span>`:''}${r.unack?` <span class="chip plain">${r.unack} unconfirmed</span>`:''}</td><td class="small">${r.last?fd(r.last):'—'}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th colspan="2">Total</th><th class="num">${expM(tot('recv'))}</th><th class="num">${expM(tot('spent'))}</th><th class="num">${expM(tot('other'))}</th><th class="num">${expM(tot('bal'))}</th><th colspan="2"></th></tr></tfoot></table></div>`
    :`<div class="card-b">${emptyBox('','No imprest holders yet','Tick <b>Holds an imprest</b> in a login (Settings → people). Project managers hold one for their site already.')}</div>`}</section>
   ${mrqOpen.length?`<section class="card"><div class="card-h"><h2>Money requisitions</h2><span class="sub">${mrqOpen.length} open · expense controller → HQ approval → accountant sends</span></div>${advList(mrqOpen,true).replace(/^<section class="card">|<\/section>$/g,'')}</section>`:''}
   ${todo.length?`<section class="card"><div class="card-h"><h2>Expenses to check</h2><span class="sub">oldest first, everyone</span></div><div class="tw"><table class="t"><thead><tr><th>Date</th><th>Spent by</th><th>Head · what for</th><th class="num">Amount</th><th>Bill</th><th></th></tr></thead><tbody>
    ${todo.slice(0,80).map(e=>`<tr><td class="nowrap">${fd(e.date)}<small class="muted block mono">${esc(e.no||'')}</small></td><td class="small">${esc(impName(impKeyOf(e)))}<small class="muted block">${esc(e.projectId==='hq'?'HQ':projCode(e.projectId))}${e.byName&&e.spentBy&&e.by!==e.spentBy?' · entered by '+esc(e.byName):''}</small></td><td><small class="muted">${esc(expHead(e.head))}</small><br>${esc(e.desc||'')}${e.answer?`<small class="block muted">Answer: ${esc(e.answer)}</small>`:''}</td><td class="num mono"><b>${expM(e.amount)}</b></td>
     <td>${(e.photos||[]).map(p=>`<a href="/files/${esc(p)}" target="_blank" rel="noopener">${icon('img','xs')}</a>`).join(' ')||'—'}</td><td class="num nowrap">${expCtl()?`<button class="btn sm primary" data-act="expCheck" data-id="${e.id}" data-to="verified">${icon('check')} Verify</button> <button class="btn sm" data-act="expCheck" data-id="${e.id}" data-to="query">Query</button> <button class="btn sm ghost danger" data-act="expCheck" data-id="${e.id}" data-to="rejected">Reject</button>`:''}</td></tr>`).join('')}</tbody></table></div></section>`:''}`}}
A.impWho=d=>{ui.f.exwho=d.h||'';ui.f.imtab='exp';ui.f.imst='';render()};
// money sent directly by the administrator: to a person
A.expFund=d=>{impPeople();openModal({type:'expFund',d:{holderId:(d&&d.h)||ui.f.exwho||'',projectId:(d&&d.p)||'',date:today(),amount:'',mode:'NEFT',ref:'',note:''}})};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='expFund') return prev.apply(this,arguments);const d=m.d;const busy=ui.busy?'disabled':'';const hs=impPeopleSorted().filter(p=>p.imprest||isAdm());const s=d.holderId?impSum(d.holderId):null;
  return wrap('Send money to an imprest holder',`<p class="small muted">The administrator can send money directly. Otherwise the accountant sends it against a money requisition approved at HQ.</p><div class="fields"><div class="f full"><label for="ef-holder">Person *</label><select class="inp" id="ef-holder" data-bind="modal.d.holderId" data-rerender="1"><option value="">— choose —</option>${hs.map(p=>`<option value="${esc(p.id)}" ${d.holderId===p.id?'selected':''}>${esc(p.name)} · ${esc(p.role==='site'?projCode(p.projectId):'HQ')}${p.designation?' · '+esc(p.designation):''}</option>`).join('')}</select>
     ${s?`<small class="muted">Cash in hand now: <b class="${s.bal<0?'t-red':''}">${s.bal<0?'− ':''}${expM(Math.abs(s.bal))}</b> · ${s.tocheck} expense${s.tocheck===1?'':'s'} to check</small>`:''}${!hs.length?'<small class="t-amber">Nobody holds an imprest yet — tick it in a login first.</small>':''}</div>
    ${field('Date *','modal.d.date',d.date,'type="date"')}${field('Amount (₹) *','modal.d.amount',d.amount,'inputmode="decimal"')}
    <div class="f full"><label>Mode</label>${seg('efmode',fundModes.map(x=>[x,x]),d.mode,'expMode')}</div>${field('UTR / cheque / reference','modal.d.ref',d.ref)}${field('Note','modal.d.note',d.note,'placeholder="e.g. Imprest for December"')}</div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="expFundSave" ${busy}>${icon('check')} Record money sent</button>`)}}
A.expFundSave=async()=>{const d=ui.modal.d;const amt=num(d.amount);if(!d.holderId) return toast('Choose the person.','err');if(!(amt>0)) return toast('Enter the amount.','err');const p=impPerson(d.holderId);
  let no='';if(await run(async()=>{no=await allocNo('FT',S.sitefund);await setDoc('sitefund',newId(),{no,holderId:d.holderId,projectId:impPlace(p)||'hq',date:d.date||today(),amount:amt,mode:d.mode||'',ref:String(d.ref||'').trim(),note:String(d.note||'').trim(),by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()})},null)!==false){closeModal();toast(`${no}: ${expM(amt)} sent to ${impName(d.holderId)}`)}};
// the accountant's payment against a requisition goes to its holder
{const prev=write;write=function(op,col,id,data){if(op==='set'&&col==='sitefund'&&data&&data.reqId&&!data.holderId){const r=S.expreq.find(x=>x.id===data.reqId);if(r&&r.holderId) data=Object.assign({},data,{holderId:r.holderId})}return prev.call(this,op,col,id,data)}}

/* ---------- cash purchases, mess and hotels paid from an imprest: whose ---------- */
{const prev=write;write=function(op,col,id,data){if(data&&(op==='set'||op==='update')&&!data.imprestOf&&impIsHolder()){
    if(col==='cashbuys'&&data.paidFrom==='imprest') data=Object.assign({},data,{imprestOf:ui.uid});
    if((col==='mess'||col==='hotel')&&data.paidFrom==='imprest'&&op==='set') data=Object.assign({},data,{imprestOf:ui.uid})}
  return prev.call(this,op,col,id,data)}}

/* ---------- screens and menu ---------- */
HQ_VIEWS.push('cashexp');SITE_VIEWS.push('s_cashexp');VIEW_PERM.siteacc=['site_accounts','reports','advance_approve','expense_control'];
Object.assign(TITLES,{cashexp:['Cash expenses','Imprest: expenses, money received and requisitions'],s_cashexp:['Cash expenses','Imprest: expenses, money received and requisitions']});
TITLES.siteacc=['Expenses','Every imprest holder and site: expenses, money sent, requisitions and cash in hand'];
PERM_GROUPS.find(g=>g[0]==='Accounts')[1].push(['expense_control','Expense control','Monitor every imprest holder and site; verify, query or reject expenses; forward money requisitions to HQ for approval']);PERM_LABEL.expense_control='Expense control';
{const g=PERM_GROUPS.find(g=>g[0]==='Accounts')[1].find(x=>x[0]==='advance_approve');if(g){g[1]='Approve money requisitions';g[2]='Approve (full or less) or reject money requisitions forwarded by the expense controller'}PERM_LABEL.advance_approve='Approve money requisitions'}
ROLE_PRESETS.push(['Expense controller','One person at HQ who monitors all expenses: verifies them and forwards money requisitions to HQ for approval',['expense_control']]);
Object.assign(ACT_PERM,{expFund:'__admin',expFundSave:'__admin',expCheck:['site_accounts','expense_control'],expVerifyAll:['site_accounts','expense_control'],impVerifyAll:['site_accounts','expense_control'],advFwd:['site_accounts','expense_control'],advReject:['site_accounts','expense_control'],mrqReturn:['site_accounts','expense_control']});
{const prev=view;view=function(){if(ui.view==='cashexp'||ui.view==='s_cashexp') return vCashExp();return prev.apply(this,arguments)}}
{const prev=viewAllowed;viewAllowed=function(v){if(v==='cashexp'||v==='s_cashexp') return impCanUse();return prev.apply(this,arguments)}}
{const prev=navItems;navItems=function(){const n=prev();if(impCanUse()&&!(ui.role==='site'&&isPM()&&!impLinked().length)){const b=sum(impWhoList(),id=>{const s=impSum(id);return s.query+s.unack});const it={v:ui.role==='site'?'s_cashexp':'cashexp',l:'Cash expenses',i:'tag',b};
    let i=ui.role==='site'?n.findIndex(x=>x.v==='s_fuel'):n.findIndex(x=>x.g&&/^Accounts/i.test(x.g));if(ui.role==='site') n.splice(i<0?n.length:i+1,0,it);else if(i>=0) n.splice(i+1,0,it);else{const j=n.findIndex(x=>x.g&&/^(Plant|Masters|Settings|Admin|Support)/i.test(x.g));n.splice(j<0?n.length:j,0,{g:'Accounts'},it)}}
  const s=n.find(x=>x.v==='siteacc');if(s) s.l='Expenses';return n}}
{const prev=alerts;alerts=function(){const o=prev();
  if(ui.role==='hq'&&can('expense_control')&&!isAdm()&&!can('site_accounts')){const p=S.expreq.filter(r=>r.status==='pending');if(p.length) o.unshift({tone:'amber',i:'tag',t:`${p.length} money requisition${p.length>1?'s':''} to forward for approval`,s:p.slice(0,3).map(r=>impName(impKeyOf(r))+' '+expM(r.amount)).join(' · '),v:'siteacc'});
    const n=S.siteexp.filter(e=>e.status==='submitted').length;if(n) o.push({tone:'amber',i:'tag',t:`${n} expense${n>1?'s':''} to check`,s:'Expenses',v:'siteacc'})}
  for(const id of impWhoList()){const s=impSum(id);const nm=id===ui.uid?'':' ('+impName(id)+')';if(s.query) o.push({tone:'red',i:'tag',t:`${s.query} expense${s.query>1?'s':''} queried${nm}`,s:'Answer and send again',v:ui.role==='site'?'s_cashexp':'cashexp'});if(s.unack&&id===ui.uid) o.push({tone:'amber',i:'tag',t:`Money sent to you — confirm (${s.unack})`,s:'Cash expenses',v:ui.role==='site'?'s_cashexp':'cashexp'});
    const ret=S.expreq.filter(r=>impKeys(id).includes(impKeyOf(r))&&r.status==='returned');if(ret.length) o.push({tone:'red',i:'tag',t:`${ret.length} money requisition${ret.length>1?'s':''} returned${nm}`,s:ret.map(r=>r.acctNote).join(' · ').slice(0,80),v:ui.role==='site'?'s_cashexp':'cashexp'})}
  return o}}

/* ---------- requisition list: the new steps ---------- */
{const prev=advList;advList=function(list,hq){let h=prev.apply(this,arguments);
  for(const r of list){const id=r.id;
    if(r.status==='returned'&&r.acctNote) h=h.replace(`>${esc(ADV_ST.returned[0])}</span>`,`>${esc(ADV_ST.returned[0])}</span><small class="t-red block">${esc(r.acctNote)}</small>`)}
  return h.replace(/<th>Site<\/th>/,'<th>Holder · site</th>')}}
Object.assign(ADV_ST,{pending:['With the expense controller','amber'],returned:['Returned — change and send again','red'],forwarded:['Waiting for HQ approval','violet']});
{const prev=A.advCancel;A.advCancel=function(d){const r=S.expreq.find(x=>x.id===d.id);if(!r) return;confirmBox({title:'Cancel '+r.no+'?',body:`<p>The requisition for ${expM(r.amount)} will be withdrawn.</p>`,yes:'Cancel requisition',danger:true,onYes:async()=>{if(await run(()=>updDoc('expreq',r.id,{status:'cancelled'}),r.no+' cancelled')) closeModal()}})}}

/* ---------- the login window: imprest, enter for others, view only ---------- */
const impHolderUsers=except=>(ui.users||[]).filter(u=>u.active!==false&&u.id!==except&&!u.viewer&&u.imprest).sort((a,b)=>(a.role==='hq'?0:1)-(b.role==='hq'?0:1)||String(a.name).localeCompare(b.name));
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='user') return prev.apply(this,arguments);const u=m.d;const a=u.acc||{};
  if(u.expFor==null) u.expFor=(u.expFor||[]);if(u.forOn==null) u.forOn=(u.expFor||[]).length>0;
  let h;if(a.viewer){const keep=a.admin;a.admin=true;try{h=prev.apply(this,arguments)}finally{a.admin=keep}h=h.replace('class="role-c on" data-act="userPreset" data-k="admin"','class="role-c" data-act="userPreset" data-k="admin"')}else h=prev.apply(this,arguments);
  if(u.role==='hq'&&!(m.id&&m.id===ui.uid)){const k='data-act="userPreset" data-k="admin">';const i=h.indexOf(k);if(i>=0){const j=h.indexOf('</button>',i)+9;
    h=h.slice(0,j)+`<button type="button" class="role-c ${a.viewer?'on':''}" aria-pressed="${a.viewer?'true':'false'}" data-act="userViewer"><b>${icon('eye','xs')} View only</b><small>Sees everything the administrator sees, including every site, register, report and download — but cannot enter, change, approve or delete anything</small></button>`+h.slice(j)}}
  if(a.viewer) return h;
  const q=String(u.forQ||'').toLowerCase();const hs=impHolderUsers(m.id).filter(x=>!q||(x.name+' '+(x.username||'')+' '+projCode(x.projectId)).toLowerCase().includes(q));
  const box=`<fieldset class="perm-g full imp-user"><legend>Cash expenses (imprest)</legend>
    <label class="perm ${u.imprest?'on':''}"><input type="checkbox" data-bind="modal.d.imprest" data-rerender="1" ${u.imprest?'checked':''}><span><b>Holds an imprest</b><small>Gets cash from HQ for expenses and enters them under <b>Cash expenses</b>; asks for more with a money requisition.${u.role==='site'&&(u.siteRole==='pm'||u.siteRole==='dpm')?' A project manager holds one for his site anyway.':''}</small></span></label>
    ${u.imprest&&u.role==='hq'?`<div class="row tight imp-site"><label class="small" for="imp-site"><b>Imprest for</b></label><select class="inp sm auto" id="imp-site" data-bind="modal.d.impSite" data-rerender="1"><option value="">HQ (head office)</option>${S.projects.filter(p=>p.active!==false).map(p=>`<option value="${esc(p.id)}" ${u.impSite===p.id?'selected':''}>${esc(p.name||'')} · ${esc(p.code||'')}</option>`).join('')}</select><small class="muted">where his cash expenses are charged — HQ, the factory, a warehouse or a site</small></div>`:''}
    <label class="perm ${u.forOn?'on':''}"><input type="checkbox" data-bind="modal.d.forOn" data-rerender="1" ${u.forOn?'checked':''}><span><b>Can enter expenses for others</b><small>Enters expenses on behalf of the people ticked below; each entry records who spent it and who entered it.</small></span></label>
    ${u.forOn?`<div class="imp-for"><div class="row tight"><b class="small">Can enter for</b><span class="muted small">· ${(u.expFor||[]).length} chosen</span><span class="spacer"></span><input class="inp sm" style="max-width:220px" placeholder="Search name or site" data-bind="modal.d.forQ" data-rerender="1" value="${esc(u.forQ||'')}" aria-label="Search holders"></div>
      <div class="proj-pick">${hs.map(x=>`<label class="perm sm ${(u.expFor||[]).includes(x.id)?'on':''}"><input type="checkbox" data-act="impForTog" data-k="${esc(x.id)}" ${(u.expFor||[]).includes(x.id)?'checked':''}><span><b>${esc(x.name)}</b><small>${esc(x.role==='site'?projCode(x.projectId)+(x.siteRole==='pm'?' · PM':x.siteRole==='dpm'?' · Deputy PM':''):'HQ'+(x.impSite?' · '+impPlaceLbl(x.impSite):''))}</small></span></label>`).join('')||'<small class="muted">Nobody holds an imprest yet. Tick <b>Holds an imprest</b> in their logins first.</small>'}</div></div>`:''}</fieldset>`;
  const k='<label class="check"><input type="checkbox" id="f-modal-d-active"';const i=h.indexOf(k);return i>=0?h.slice(0,i)+box+h.slice(i):h}}
A.impForTog=(d,el)=>{const u=ui.modal.d;const s=new Set(u.expFor||[]);el.checked?s.add(d.k):s.delete(d.k);u.expFor=[...s];render()};
A.userViewer=()=>{const a=ui.modal.d.acc;a.viewer=true;a.admin=false;a.role='View only';a.perms=[];a.scope='all';a.projects=[];render()};
{const prev=A.userPreset;A.userPreset=function(d){const a=ui.modal&&ui.modal.d&&ui.modal.d.acc;if(a) a.viewer=false;return prev.apply(this,arguments)}}
{const prev=A.userPerm;A.userPerm=function(){const a=ui.modal&&ui.modal.d&&ui.modal.d.acc;if(a) a.viewer=false;return prev.apply(this,arguments)}}
{const prev=A.editUser;A.editUser=function(d){const r=prev.apply(this,arguments);const m=ui.modal;if(m&&m.type==='user'&&m.d){const u=d&&d.id?(ui.users||[]).find(x=>x.id===d.id):null;m.d.imprest=!!(u&&u.imprest);m.d.impSite=(u&&u.impSite)||'';m.d.expFor=((u&&u.expFor)||[]).slice();m.d.forOn=m.d.expFor.length>0;if(u&&u.viewer){m.d.acc=Object.assign(m.d.acc||{},{viewer:true,admin:false,role:'View only',perms:[],projects:[],scope:'all'})}}return r}}
{const prev=A.saveUser;A.saveUser=async function(){const m=ui.modal;const a=m&&m.d&&m.d.acc;if(a&&a.viewer&&m.d.role==='hq'){const keep=a.perms;a.perms=['reports'];try{return await prev.apply(this,arguments)}finally{a.perms=keep}}return prev.apply(this,arguments)}}
{const prev=api;api=function(url,body,method){const m=ui.modal;if(url==='/api/users'&&body&&m&&m.type==='user'&&m.d){const u=m.d;body=Object.assign({},body,{impSite:u.role==='hq'&&u.imprest?(u.impSite||''):'',imprest:!!u.imprest&&!(u.acc&&u.acc.viewer),expFor:u.forOn&&!(u.acc&&u.acc.viewer)?(u.expFor||[]):[]});
    if(u.role==='hq'&&u.acc&&u.acc.viewer) body.access={viewer:true,admin:false,role:'View only',perms:[],projects:[]}}return prev.call(this,url,body,method)}}
{const prev=accessSummary;accessSummary=function(u){if(u&&u.viewer) return 'View only · everything';const s=prev.apply(this,arguments);return u&&u.imprest?s+' · imprest':s}}

/* ---------- the view-only login ---------- */
const VIEW_OK=/^(go|closeModal|mset|seg|logout|password|savePassword|theme.*|bell.*|alert.*|msg(Done|Undone|Del|DelAll|ShowNotes|Hide.*)?|.*(Tab|tab)|.*[Pp]rint.*|dl.*|.*Dl|.*[Xx]lsx.*|.*Excel.*|exp(Site|All)|imp(Who|Print|Xlsx)|open[A-Z].*|view.*|show.*|toggle.*|more.*|back.*|page.*|sort.*|filter.*|search.*|clear(Search|Filter).*|zoom.*|photo.*|preview.*|nav.*|menu.*|fs.*|f[A-Z].*|pick(Cat|Site)?|cat.*|exby|exst|imst|imtab|extab|mtab|htab)$/;
const VIEW_NO=/(Save|Del|Delete|New|Add|Edit|Approve|Appr|Reject|Cancel|Pay|Send|Fwd|Verify|Check|Ack|Upload|Remove|Rm|Import|Restore|Wipe|Purge|Merge|Rename|Correct|Issue|Record|Mark|Award|Mail|Gen|Create|Submit|Return|Resend|Done|Recall|Assign|Club|Split|Reset|Bulk|Load|Clear|Fund|Count|Std|Go)$|^(save|del|new|add|edit|approve|reject|cancel|pay|send|issue|record|mark|award|mail|gen|create|upload|restore|wipe|load|reset|bulk|update|import|purge|merge|assign)/;
const viewerBlocks=a=>!!a&&!VIEW_OK.test(a)&&(VIEW_NO.test(a)||!!ACT_PERM[a]);
{const prev=applyPerms;applyPerms=function(root){prev.apply(this,arguments);if(!isViewer()||!root) return;
  root.querySelectorAll('[data-act],[data-act-change]').forEach(el=>{const a=el.dataset.act||el.dataset.actChange;if(!viewerBlocks(a)&&!(el.matches('.btn.primary,.btn.danger')&&!VIEW_OK.test(a||''))) return;
    if(el.tagName==='TR'||el.tagName==='TD'){el.removeAttribute('data-act');el.style.cursor='default'}else if(el.tagName==='INPUT'||el.tagName==='SELECT'){el.disabled=true;if(el.id){const lb=root.querySelector(`label.btn[for="${el.id}"]`);if(lb) lb.remove()}}else el.remove()});
  root.querySelectorAll('.modal input:not([type=search]):not([data-bind^="f."]),.modal textarea,.modal select').forEach(el=>{if(!/^(f\.|modal\.d\.(q|forQ|search))/.test(el.dataset.bind||'')) el.disabled=true})}}
{const prev=write;write=function(op,col){if(isViewer()&&col!=='msgacks') return Promise.reject(new Error('This is a view-only login: you can see everything but cannot change anything.'));return prev.apply(this,arguments)}}
{const prev=render0;render0=function(){const r=prev.apply(this,arguments);try{document.body.classList.toggle('viewer',isViewer());let b=document.getElementById('viewer-badge');if(isViewer()&&!b){b=document.createElement('div');b.id='viewer-badge';b.textContent='View only';b.title='This login can see everything but cannot change anything';document.body.appendChild(b)}else if(!isViewer()&&b) b.remove()}catch(e){}return r}}

/* ================= VIEW AS (9.59.0) =================
   The administrator opens any HQ or site login read-only — exactly that person's menu, sites, rights and
   data — from Logins or Settings → people ("View as"), and returns with "Back to my login".
   The server refuses every change in such a session. */
const isViewAs=()=>!!(ui.me&&ui.me.viewAs);
const isRO=()=>isViewer()||isViewAs();
const vaBtn=u=>isAdm()&&!isRO()&&u&&u.id!==ui.uid&&u.active!==false?`<button class="btn sm" data-act="viewAs" data-id="${esc(u.id)}" title="See ProcureHub exactly as ${esc(u.name)} sees it (read-only)">${icon('eye')} View as</button>`:'';
A.viewAs=async d=>{const u=(ui.users||ui.logins||[]).find(x=>x.id===d.id)||(ui.logins||[]).find(x=>x.id===d.id);
  try{await api('/api/viewas',{id:d.id});try{sessionStorage.setItem('ph_va_back',JSON.stringify({view:ui.view}));sessionStorage.setItem('ph_route','')}catch(e){}history.replaceState(null,'','/');location.reload()}catch(e){toast(e.message||'Could not open that login.','err')}};
A.viewAsEnd=async()=>{try{const j=await api('/api/viewas/end',{});let v='';try{v=(JSON.parse(sessionStorage.getItem('ph_va_back')||'{}').view)||'';sessionStorage.removeItem('ph_va_back')}catch(e){}try{sessionStorage.setItem('ph_route',v&&!j.signin?v:'')}catch(e){}history.replaceState(null,'','/');location.reload()}catch(e){history.replaceState(null,'','/');location.reload()}};
{const prev=lgRow;lgRow=function(u){const h=prev.apply(this,arguments);const b=vaBtn(u);if(!b) return h;const k='<td class="nowrap">';const i=h.lastIndexOf(k);return i<0||!h.includes('data-act="lgEdit"',i)?h:h.slice(0,i+k.length)+b.replace('class="btn sm"','class="btn sm ghost"')+h.slice(i+k.length)}}
{const prev=vSettings;vSettings=function(){let h=prev.apply(this,arguments);if(!isAdm()||isRO()) return h;
  return h.replace(/<button class="btn sm" data-act="editUser" data-id="([^"]+)">/g,(m0,id)=>{const u=(ui.users||[]).find(x=>x.id===id);return vaBtn(u)+m0})}}
// the read-only look: the view-only login, and the administrator looking through another login
{const prev=applyPerms;applyPerms=function(root){prev.apply(this,arguments);if(!isViewAs()||isViewer()||!root) return;
  root.querySelectorAll('[data-act],[data-act-change]').forEach(el=>{const a=el.dataset.act||el.dataset.actChange;if(a==='viewAsEnd') return;if(!viewerBlocks(a)&&!(el.matches('.btn.primary,.btn.danger')&&!VIEW_OK.test(a||''))) return;
    if(el.tagName==='TR'||el.tagName==='TD'){el.removeAttribute('data-act');el.style.cursor='default'}else if(el.tagName==='INPUT'||el.tagName==='SELECT') el.disabled=true;else el.remove()});
  root.querySelectorAll('.modal input,.modal textarea,.modal select').forEach(el=>{if(!/^(f\.|modal\.d\.(q|forQ|search))/.test(el.dataset.bind||'')) el.disabled=true})}}
// uploads (photos, files) are changes too
{const prev=applyPerms;applyPerms=function(root){prev.apply(this,arguments);if(!isRO()||!root) return;root.querySelectorAll('input[type=file]').forEach(el=>{el.disabled=true;const lb=el.closest('label.btn')||(el.id&&root.querySelector(`label[for="${el.id}"]`));if(lb) lb.remove()})}}
{const prev=write;write=function(op,col){if(isViewAs()) return Promise.reject(new Error('You are viewing this login read-only. Press "Back to my login" to make changes.'));return prev.apply(this,arguments)}}
{const prev=render0;render0=function(){const r=prev.apply(this,arguments);try{let b=document.getElementById('viewas-bar');
  if(isViewAs()){const m=ui.me;const where=m.role==='site'?(projLabel?projLabel(m.projectId):projName(m.projectId)):'Headquarters';
    const html=`${icon('eye')}<span>Viewing as <b>${esc(m.name)}</b> · ${esc(m.role==='site'?((LG_ROLE[m.siteRole||'']||LG_ROLE[''])[1]):(m.admin?'Administrator':((m.access&&m.access.role)||'HQ')))} · ${esc(where)} — read-only</span><button class="btn sm" data-act="viewAsEnd">${icon('back')} Back to my login${m.viewByName?' ('+esc(m.viewByName)+')':''}</button>`;
    if(!b){b=document.createElement('div');b.id='viewas-bar';document.body.appendChild(b)}if(b.dataset.k!==html){b.innerHTML=html;b.dataset.k=html}document.body.classList.add('viewas')}
  else if(b){b.remove();document.body.classList.remove('viewas')}}catch(e){}return r}}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('#viewas-bar [data-act="viewAsEnd"]');if(t){e.preventDefault();e.stopPropagation();A.viewAsEnd()}},true);

/* ================= ONLY WHAT A PERSON IS ASSIGNED TO (9.62.0) =================
   Expense register / Cash expenses: only for a person who holds an imprest (ticked) or enters for others.
   Cash purchases: the menu only for a person who may make cash purchases (or already has his own); the list
   shows only his own — at HQ the approvers, the PO-granting authority, rates and reports still see all. */
const cashSeeAll=()=>ui.role==='hq'&&(isAdm()||can('cash_approve')||can('po_approve')||can('rates_view')||can('reports'));
function cashMine(c){if(cashSeeAll()||ui.preview) return true;if(c.by===ui.uid) return true;
  const o=c.enteredFor||c;const k=c.imprestOf||(o.location==='site'&&c.paidFrom!=='hq'&&c.payTerm!=='credit'?'pm:'+o.projectId:'');return !!k&&impIsHolder()&&impKeys(ui.uid).includes(k)}
const cashAssigned=()=>ui.preview||cashSeeAll()||(typeof cashMaySpend==='function'&&cashMaySpend())||S.cashbuys.some(cashMine);
{const prev=navItems;navItems=function(){let n=prev();if(!cashAssigned()) n=n.filter(x=>x.v!=='s_cash'&&x.v!=='cash');
  if(ui.role==='site'&&!ui.preview&&!impIsHolder()) n=n.filter(x=>x.v!=='s_exp');
  return n.filter((x,i)=>!x.g||(n[i+1]&&!n[i+1].g))}}
{const prev=viewAllowed;viewAllowed=function(v){if((v==='s_cash'||v==='cash')&&!cashAssigned()) return false;if(v==='s_exp'&&ui.role==='site'&&!ui.preview&&!impIsHolder()) return false;return prev.apply(this,arguments)}}

/* ================= OPENING BALANCE OF AN IMPREST (9.66.0) =================
   The first time a person uses Cash expenses (or a PM his Expense register) he is asked whether he already
   has an advance with him, or whether money is due to him (he spent his own — negative). The expense
   controller confirms it; then it is the first line of his ledger. */
function impOpenBox(id,own,s){const o=s.opening;const ctl=expCtl()&&!own;
  if(!o) return own?`<section class="card open-q"><div class="card-b"><div class="row tight" style="flex-wrap:wrap;gap:10px;align-items:center">${icon('help')}<div class="grow"><b>Starting your imprest — do you already have an advance with you, or is money due to you?</b><small class="muted block">Tell us once, so that your cash in hand starts right. The expense controller confirms it.</small></div>
     <button class="btn primary" data-act="impOpen" data-h="${esc(id)}" data-dir="with">${icon('plus')} I have an advance</button><button class="btn" data-act="impOpen" data-h="${esc(id)}" data-dir="due">${icon('minus')} Money is due to me</button><button class="btn ghost" data-act="impOpenNone" data-h="${esc(id)}">Nothing — start at zero</button></div></div></section>`
    :(ctl&&!id.startsWith('pm:')?`<div class="notice">${icon('help')}<span>No opening balance entered for ${esc(impName(id))}. <button class="btn sm" data-act="impOpen" data-h="${esc(id)}" data-dir="with">Enter opening balance</button></span></div>`:'');
  if(o.dir==='none') return '';const a=fundAmt(o);
  const txt=`Opening balance as on ${fd(o.date)}: <b>${a<0?'− ':''}${expM(Math.abs(num(o.amount)))}</b> ${a<0?'due to him':'advance with him'}${o.note?' — '+esc(o.note):''}`;
  if(o.status==='declared') return `<div class="notice warn">${icon('alert')}<span>${txt} · <b>to be confirmed by the expense controller</b>${o.byName&&o.by!==o.holderId?' · entered by '+esc(o.byName):''}
     ${own&&impOwn(o)?` <button class="btn sm" data-act="impOpen" data-h="${esc(id)}" data-id="${o.id}">${icon('edit')} Change</button>`:''}${ctl?` <button class="btn sm primary" data-act="impOpenConf" data-id="${o.id}" data-to="confirmed">${icon('check')} Confirm</button> <button class="btn sm" data-act="impOpen" data-h="${esc(id)}" data-id="${o.id}">${icon('edit')} Correct</button> <button class="btn sm ghost danger" data-act="impOpenConf" data-id="${o.id}" data-to="rejected">Reject</button>`:''}</span></div>`;
  return `<div class="notice info small">${icon('check')}<span>${txt} · confirmed${o.confByName?' by '+esc(o.confByName):''}${ctl?` <button class="btn sm ghost" data-act="impOpen" data-h="${esc(id)}" data-id="${o.id}">${icon('edit')} Correct</button>`:''}</span></div>`}
A.impOpen=d=>{const o=d.id?S.sitefund.find(x=>x.id===d.id):null;openModal({type:'impOpen',hid:d.h,id:o?o.id:null,d:{dir:o?o.dir:(d.dir||'with'),amount:o?String(o.amount||''):'',date:o?o.date:today(),note:o?o.note||'':''}})};
A.impOpenDir=d=>{ui.modal.d.dir=d.val;render()};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='impOpen') return prev.apply(this,arguments);const d=m.d;const me=m.hid===ui.uid||(String(m.hid).startsWith('pm:'));const nm=impName(m.hid);
  return wrap('Opening balance'+(me?'':' · '+esc(nm)),`<p class="small muted">${me?'What you have with you on the day you start using ProcureHub for expenses.':'What '+esc(nm)+' has on the day he starts.'} Later money from HQ and expenses are added to this.</p>
   <div class="fields"><div class="f full"><label>${me?'I have':'He has'}</label>${seg('iodir',[['with',me?'An advance with me (cash in hand)':'An advance with him (cash in hand)'],['due',me?'Money due to me — I spent my own':'Money due to him — he spent his own']],d.dir,'impOpenDir')}</div>
    ${field('Amount (₹) *','modal.d.amount',d.amount,'inputmode="decimal"')}${field('As on date *','modal.d.date',d.date,'type="date"')}${field('Note','modal.d.note',d.note,'placeholder="e.g. advance taken from Mr. … on 1 Nov; bills with me"')}</div>
   <p class="small">${d.dir==='due'?'Cash in hand will start <b class="t-red">negative</b> — HQ owes '+(me?'you':'him')+' this amount.':'Cash in hand will start with this amount.'}</p>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="impOpenSave" ${ui.busy?'disabled':''}>${icon('check')} Save</button>`)}}
A.impOpenSave=async()=>{const m=ui.modal,d=m.d;const amt=num(d.amount);if(!(amt>0)) return toast('Enter the amount.','err');if(!d.date) return toast('Enter the date.','err');
  const p=impPerson(m.hid);const body={dir:d.dir,amount:amt,date:d.date,note:String(d.note||'').trim()};
  if(await run(()=>m.id?updDoc('sitefund',m.id,body):setDoc('sitefund',newId(),Object.assign({opening:true,no:'OPENING',holderId:String(m.hid).startsWith('pm:')?ui.uid:m.hid,projectId:impPlace(p)||siteProject()||'hq',at:Date.now()},body)),'Opening balance saved')) closeModal()};
A.impOpenNone=d=>{const p=impPerson(d.h);run(()=>setDoc('sitefund',newId(),{opening:true,no:'OPENING',dir:'none',amount:0,holderId:String(d.h).startsWith('pm:')?ui.uid:d.h,projectId:impPlace(p)||siteProject()||'hq',date:today(),at:Date.now()}),'Starting at zero')};
A.impOpenConf=d=>{const o=S.sitefund.find(x=>x.id===d.id);if(!o) return;const rej=d.to==='rejected';
  confirmBox({title:(rej?'Reject':'Confirm')+' opening balance · '+(o.holderName||''),body:`<p>${fundAmt(o)<0?'Due to him':'Advance with him'}: <b>${expM(o.amount)}</b> as on ${fd(o.date)}</p>`,noteArea:true,note:rej?'Reason (required)':'Remark (optional)',yes:rej?'Reject':'Confirm',danger:rej,
    onYes:async x=>{const n=String(x.noteVal||'').trim();if(rej&&!n) return toast('Write the reason.','err');if(await run(()=>updDoc('sitefund',o.id,{status:d.to,confNote:n,confAt:Date.now()}),rej?'Opening balance rejected':'Opening balance confirmed')) closeModal()}})};
Object.assign(ACT_PERM,{impOpenConf:['site_accounts','expense_control']});
// the PM's site Expense register asks the same
{const prev=expRegister;expRegister=function(pid,hq){const h=prev.apply(this,arguments);if(hq||ui.role!=='site'||!isPM()||ui.preview) return h;const s=impSum(ui.uid);const box=impOpenBox(ui.uid,true,s);if(!box) return h;const k='<div class="toolbar">';const i=h.indexOf(k);return i<0?box+h:h.slice(0,i)+box+h.slice(i)}}
// the controller's list of holders: opening to confirm
{const prev=alerts;alerts=function(){const o=prev();if(expCtl()&&ui.role==='hq'){const n=S.sitefund.filter(f=>f.opening&&f.status==='declared');if(n.length) o.push({tone:'amber',i:'tag',t:`${n.length} opening balance${n.length>1?'s':''} to confirm`,s:n.slice(0,3).map(f=>(f.holderName||'')+' '+expM(f.amount)).join(' · '),v:'siteacc'})}return o}}

/* ================= THE PROJECT MANAGER SETS UP HIS SITE (9.66.0) ================= */
function pmSetupRow(pid){if(ui.preview&&!isAdm()) return '';const nAss=S.assets.filter(a=>a.projectId===pid&&a.active!==false);
  return `<div class="pm-setup card"><div class="card-h"><h2>Set up your site</h2><span class="sub">what is already at ${esc(projName(pid))}</span></div><div class="card-b row tight" style="flex-wrap:wrap;gap:8px">
   <button class="btn" data-act="openStock" data-p="${pid}">${icon('box')} Add existing store items</button>
   <button class="btn" data-act="flAsset" data-kind="vehicle">${icon('truck')} Add vehicle / machine</button>
   <button class="btn" data-act="flAsset" data-kind="infra">${icon('home')} Add infrastructure</button>
   <button class="btn" data-act="flOpen">${icon('box')} Opening fuel in tank</button>
   ${impIsHolder()?`<button class="btn" data-act="go" data-v="s_exp">${icon('tag')} Expenses${impSum(ui.uid).opening?'':' — opening advance'}</button>`:''}
   <small class="muted">${nAss.filter(a=>a.kind==='vehicle').length} vehicles · ${nAss.filter(a=>a.kind!=='vehicle').length} infrastructure recorded</small></div></div>`}
