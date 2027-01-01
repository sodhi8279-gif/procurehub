'use strict';
/* Accommodation & rents (9.83.0).
   Accommodation: offices, stores / godowns, staff residences, guest houses, labour camps, yards … at each
   site, owned or rented. A rented place carries the owner (name, phone, address), the monthly rent, the date
   the rent starts (and the date vacated), security deposit, due day and the agreement's end date.
   It is kept as an asset of kind "accom" so it shares the rent ledger, monthly rent bills and payments of
   hired vehicles and machines (fleetbills / fleetpay).
   Rents & dues: one account of everything the company pays every month — rented premises, hired vehicles
   and machines, fuel pumps — with what fell due, what was paid, the balance and the months not yet paid. */
const AC_TYPES=['Site office','Store / godown','Staff residence','Officers’ residence','Guest house','Labour camp','Mess / kitchen','Workshop','Yard / open land','Parking','Other'];
const acCanSee=()=>ui.role==='site'||isAdm()||['fleet_view','fleet_edit','fuel','fleet_pay'].some(can)||isViewer();
const acCanEdit=()=>!isViewer()&&(ui.role==='site'?flR('assets'):isAdm()||can('fleet_edit'));
const acCanPay=()=>!isViewer()&&(ui.role==='site'?flR('pay'):isAdm()||can('fleet_pay'));
const acList=pid=>S.assets.filter(a=>a.kind==='accom'&&flIn(a,pid));
const acLive=a=>(a.status||'working')!=='off';
const acCur=()=>today().slice(0,7);

/* months paid / part paid / unpaid: payments are set against the oldest rent first */
function acMonths(a,upto){const L=flRentLedger(a,upto||acCur());let pool=L.reduce((s,r)=>s+num(r.paid),0);
  return L.filter(r=>r.due>0.004).map(r=>{const got=Math.min(r.due,Math.max(0,pool));pool-=r.due;const left=Math.round((r.due-got)*100)/100;return {m:r.m,due:r.due,got,left,st:left<0.5?'paid':got>0.5?'part':'unpaid'}})}
function acAcct(a){const L=flRentLedger(a,acCur());const due=L.reduce((s,r)=>s+num(r.due),0),paid=L.reduce((s,r)=>s+num(r.paid),0);
  const pays=S.fleetpay.filter(p=>p.to==='asset'&&p.assetId===a.id);const paidAll=pays.reduce((s,p)=>s+num(p.amount)+num(p.tds),0);
  const last=pays.sort((x,y)=>x.date<y.date?1:-1)[0];const months=acMonths(a).filter(x=>x.st!=='paid');
  return {due,paid:paidAll,bal:Math.round((due-paidAll)*100)/100,last,months}}
const acStChip=st=>st==='paid'?flChip('Paid','green'):st==='part'?flChip('Part paid','amber'):flChip('Not paid','red');
const acUnpaidTxt=ms=>!ms.length?'':ms.length>4?`${mLabel(ms[0].m)} – ${mLabel(ms[ms.length-1].m)} (${ms.length} months${ms.some(x=>x.st==='part')?', one part paid':''})`:ms.map(x=>mLabel(x.m)+(x.st==='part'?' (part)':'')).join(', ');

/* ---------- pages ---------- */
Object.assign(TITLES,{accom:['Accommodation','Offices, stores, residences and camps at the sites — owned or rented, with rents and payments'],dues:['Rents & dues','Monthly account of rents for premises, hired vehicles and machines, and fuel pumps — due, paid and pending']});
TITLES.s_accom=TITLES.accom;TITLES.s_dues=TITLES.dues;
Object.assign(VIEW_PERM,{accom:['fleet_view','fleet_edit','fuel','fleet_pay'],dues:['fleet_view','fleet_edit','fleet_pay']});
HQ_VIEWS.push('accom','dues');SITE_VIEWS.push('s_accom','s_dues');
{const prev=navItems;navItems=function(){const n=prev();if(!acCanSee()) return n;const site=ui.role==='site';const pid=site?siteProject():'';
  const late=acLateCount(pid);
  const i=n.findIndex(x=>x.v===(site?'s_vehicles':'vehicles'));const items=[{v:site?'s_accom':'accom',l:'Accommodation',i:'home'},{v:site?'s_dues':'dues',l:'Rents & dues',i:'cash',b:late}];
  if(site&&!(isPM()||isViewer()||(ui.preview&&isAdm()))) return n;
  if(i>=0) n.splice(i+1,0,...items);else n.push(...items);return n}}
{const prev=view;view=function(){const v=ui.view;if(v==='accom'||v==='s_accom') return vAccom();if(v==='dues'||v==='s_dues') return vDues();return prev.apply(this,arguments)}}
// rent of earlier months still unpaid → alert to whoever pays
function acLateCount(pid){const cur=acCur();let n=0;for(const a of S.assets){if(a.own!=='hired'||!a.hireFrom||(pid&&a.projectId!==pid)) continue;if(acMonths(a,cur).some(x=>x.st!=='paid'&&x.m<cur)) n++}return n}
{const prev=alerts;alerts=function(){const o=prev();if(!acCanPay()) return o;const pid=ui.role==='site'?siteProject():'';const cur=acCur();
  const L=S.assets.filter(a=>a.own==='hired'&&a.hireFrom&&(!pid||a.projectId===pid)).map(a=>({a,ms:acMonths(a,cur).filter(x=>x.st!=='paid'&&x.m<cur)})).filter(x=>x.ms.length);
  if(L.length) o.push({tone:'amber',i:'cash',t:`Rent pending for ${L.length} premises / vehicle${L.length>1?'s':''}`,s:L.slice(0,3).map(x=>`${flAName(x.a)} — ${x.ms.length} month${x.ms.length>1?'s':''}`).join(' · '),v:ui.role==='site'?'s_dues':'dues'});
  const soon=S.assets.filter(a=>a.kind==='accom'&&a.own==='hired'&&acLive(a)&&a.agrUpto&&(!pid||a.projectId===pid)&&flExp(a.agrUpto));
  if(soon.length) o.push({tone:'amber',i:'doc',t:`Rent agreement ending for ${soon.length} premises`,s:soon.slice(0,3).map(a=>`${flAName(a)} — ${fd(a.agrUpto)}`).join(' · '),v:ui.role==='site'?'s_accom':'accom'});
  return o}}

function vAccom(){const pid=flPid();const all=acList(pid);const q=norm(ui.f.acq||'');const fo=ui.f.aco||'';
  const list=all.filter(a=>(!fo||(fo==='off'?!acLive(a):acLive(a)&&a.own===fo))&&(!q||norm([a.name,a.type,a.address,a.ownerName,a.ownerPhone,a.usedBy].join(' ')).includes(q)))
    .sort((a,b)=>(acLive(b)-acLive(a))||(a.projectId||'').localeCompare(b.projectId||'')||String(a.name).localeCompare(b.name));
  const live=all.filter(acLive);const rented=live.filter(a=>a.own==='hired');const accts=rented.map(acAcct);
  const bar=flSiteBar(`<div class="f"><label for="f-f-acq">Search</label><input class="inp" id="f-f-acq" data-bind="f.acq" data-rerender="1" value="${esc(ui.f.acq||'')}" placeholder="Name, owner, address"></div>
    <div class="f"><label>Show</label>${seg('aco',[['','All'],['hired','Rented'],['owned','Owned'],['off','Vacated']],fo,'acShow')}</div><div class="fl-acts">${acCanEdit()?`<button class="btn primary" data-act="acEdit">${icon('plus')} Add accommodation</button>`:''}</div>`);
  const kp=`<div class="kpis">${flKpi('Premises in use',live.length,`${rented.length} rented · ${live.length-rented.length} owned`)}${flKpi('Rent a month',money0(rented.reduce((s,a)=>s+num(a.rent),0)),'all rented premises')}${flKpi('Rent pending',money0(accts.reduce((s,x)=>s+Math.max(0,x.bal),0)),`${accts.filter(x=>x.months.length).length} premises with unpaid months`)}${flKpi('Deposits given',money0(rented.reduce((s,a)=>s+num(a.deposit),0)),'security / advance with owners')}</div>`;
  if(!all.length) return bar+kp+`<section class="card"><div class="card-b">${emptyBox('','No accommodation yet','Add the site office, stores, staff residences, guest house or labour camp — owned or rented. For a rented place enter the owner, monthly rent and the date the rent starts; the rent then falls due every month and payments are kept against it.',acCanEdit()?`<button class="btn primary" data-act="acEdit">${icon('plus')} Add accommodation</button>`:'')}</div></section>`;
  return bar+kp+`<section class="card"><div class="tw"><table class="t"><thead><tr><th>Premises</th>${pid?'':'<th>Site</th>'}<th>Owned / rented</th><th class="num">Rent / month</th><th class="num">Balance due</th><th>Months not paid</th><th>Agreement</th><th></th></tr></thead><tbody>
   ${list.map(a=>{const r=a.own==='hired';const x=r?acAcct(a):null;const ex=flExp(a.agrUpto);
     return `<tr${acLive(a)?'':' class="muted"'}><td><b>${esc(a.name||'')}</b><small class="block muted">${esc([a.type,a.address,a.rooms?fq(num(a.rooms))+' rooms':'',a.area?fq(num(a.area))+' sq ft':''].filter(Boolean).join(' · '))}</small>${a.usedBy?`<small class="block">Used by: ${esc(a.usedBy)}</small>`:''}${acLive(a)?'':`<small class="block">${flChip('Vacated','')} ${a.hireTo?fd(a.hireTo):''}</small>`}</td>${pid?'':`<td><small>${esc(flSite(a.projectId))}</small></td>`}
      <td>${r?`${flChip('Rented','amber')}<small class="block"><b>${esc(a.ownerName||'')}</b>${a.ownerPhone?' · '+esc(a.ownerPhone):''}</small><small class="block muted">from ${fd(a.hireFrom)}${num(a.deposit)?' · deposit '+money0(a.deposit):''}${num(a.dueDay)?' · due by '+num(a.dueDay)+'th':''}</small>`:flChip('Owned','green')}</td>
      <td class="num mono">${r?money0(a.rent):'—'}</td><td class="num mono">${r?`<b class="${x.bal>0.5?'t-red':''}">${money(Math.max(0,x.bal))}</b>${x.bal<-0.5?`<small class="block muted">advance ${money(-x.bal)}</small>`:''}${x.last?`<small class="block muted">last paid ${fd(x.last.date)}</small>`:''}`:''}</td>
      <td class="small">${r?(x.months.length?`<span class="t-red">${esc(acUnpaidTxt(x.months))}</span>`:'<span class="muted">none</span>'):''}</td>
      <td class="small">${a.agrUpto?`${ex?flChip(ex==='red'?'Ended':'Ends soon',ex):''} up to ${fd(a.agrUpto)}`:'<span class="muted">—</span>'}</td>
      <td class="nowrap num">${r&&acCanPay()?`<button class="btn sm primary" data-act="flPay" data-to="asset" data-id="${a.id}" data-month="${(x.months[0]||{}).m||''}" data-amt="${Math.max(0,Math.round(x.bal))||''}">Pay rent</button> `:''}${r?`<button class="btn sm ghost" data-act="acMonthsM" data-id="${a.id}">Account</button> `:''}${r&&acCanPay()?`<button class="btn sm ghost" data-act="acOpen" data-id="${a.id}">${acOpenDoc(a.id)?'Already paid ✓':'Already paid'}</button> `:''}${acCanEdit()?`<button class="btn sm ghost" data-act="acEdit" data-id="${a.id}" aria-label="Edit ${esc(a.name||'')}">${icon('edit')}</button>`:''}${isAdm()?`<button class="btn sm ghost danger" data-act="acDel" data-id="${a.id}" aria-label="Delete ${esc(a.name||'')}" title="Delete this entry">${icon('trash')}</button>`:''}</td></tr>`}).join('')}</tbody></table></div></section>`}
A.acShow=d=>{ui.f.aco=d.val;render()};
// 9.86.4: the administrator deletes a wrong entry (e.g. premises entered twice), with its payments
Object.assign(ACT_PERM,{acDel:['__admin']});
A.acDel=d=>{const a=S.assets.find(x=>x.id===d.id);if(!a||!isAdm()) return;const pays=S.fleetpay.filter(p=>p.to==='asset'&&p.assetId===a.id);const paid=pays.filter(p=>!p.opening);
  confirmBox({title:'Delete '+(a.name||'these premises')+'?',body:`<p><b>${esc(a.name||'')}</b>${a.address?' · '+esc(a.address):''}${a.ownerName?' · '+esc(a.ownerName):''}${a.rent?' · '+money0(a.rent)+' a month':''}</p>
    ${paid.length?`<p class="t-red"><b>${paid.length} rent payment${paid.length>1?'s':''} (${money(sum(paid,p=>num(p.amount)+num(p.tds)))})</b> entered against it will be deleted too.</p>`:'<p class="small muted">No rent payments are entered against it.</p>'}
    ${pays.some(p=>p.opening)?'<p class="small muted">Its already-paid entry is removed too.</p>':''}<p class="small">Use this for a wrong or duplicate entry. If the premises were simply given up, edit them and set the end date instead.</p>`,
    yes:'Delete',danger:true,onYes:async()=>{if(await run(async()=>{for(const p of pays) await delDoc('fleetpay',p.id);await delDoc('assets',a.id)},(a.name||'Premises')+' deleted')) closeModal()}})};

/* ---------- add / edit ---------- */
A.acEdit=d=>{const a=d&&d.id?flAsset(d.id):null;const pid=flPid();
  openModal({type:'acEdit',id:a&&a.id,d:Object.assign({kind:'accom',projectId:pid,name:'',type:'Site office',address:'',area:'',rooms:'',usedBy:'',own:'hired',ownerName:'',ownerPhone:'',ownerAddr:'',ownerPan:'',ownerBank:'',hireFrom:today(),hireTo:'',rent:'',deposit:'',dueDay:'',agrUpto:'',incl:'',buyDate:'',value:'',status:'working',notes:''},a||{})})};
A.acOwn=d=>{ui.modal.d.own=d.val;render()};A.acStat=d=>{ui.modal.d.status=d.val;if(d.val==='off'&&!ui.modal.d.hireTo&&ui.modal.d.own==='hired') ui.modal.d.hireTo=today();render()};
function mAcEdit(m,busy){const d=m.d;const r=d.own==='hired';
  return wrap(`${icon('home')} ${m.id?'Edit':'Add'} accommodation`,`<div class="fields">
   ${ui.role==='hq'?flF('Site',flSel('modal.d.projectId',[{v:'',l:'HQ / common'}].concat(S.projects.filter(p=>p.active!==false).map(p=>({v:p.id,l:projLabel(p.id)}))),d.projectId||'')):''}
   ${field('Name *','modal.d.name',d.name,'placeholder="e.g. Site office, Pampore · Store no. 2 · Staff house, Khrew"')}
   ${flF('Used as',flSel('modal.d.type',AC_TYPES,d.type))}
   ${field('Address / location','modal.d.address',d.address,'','full')}
   ${flNum('Rooms','modal.d.rooms',d.rooms)}${flNum('Area (sq ft)','modal.d.area',d.area)}${field('Used by','modal.d.usedBy',d.usedBy,'placeholder="e.g. PM and engineers, store staff"')}
   <div class="f full"><label>Owned or rented</label>${seg('acown',[['hired','Rented'],['owned','Company owned']],d.own,'acOwn')}</div>
   ${r?`${field('Owner’s name *','modal.d.ownerName',d.ownerName,'')}${field('Owner’s phone (WhatsApp)','modal.d.ownerPhone',d.ownerPhone,'inputmode="tel"')}${field('Owner’s address','modal.d.ownerAddr',d.ownerAddr,'')}
     ${field('Owner’s PAN','modal.d.ownerPan',d.ownerPan,'style="text-transform:uppercase" placeholder="for TDS on rent"')}${field('Owner’s bank / UPI','modal.d.ownerBank',d.ownerBank,'placeholder="A/c no., IFSC or UPI id"','full')}
     ${flNum('Monthly rent (₹) *','modal.d.rent',d.rent)}${field('Rent starts from *','modal.d.hireFrom',d.hireFrom,'type="date"')}${flNum('Rent due by (day of month)','modal.d.dueDay',d.dueDay,'placeholder="e.g. 7"')}
     ${flNum('Security deposit / advance (₹)','modal.d.deposit',d.deposit)}${field('Agreement valid up to','modal.d.agrUpto',d.agrUpto,'type="date"')}${field('Rent includes','modal.d.incl',d.incl,'placeholder="e.g. electricity, water, furniture"')}`
    :`${field('Since (date)','modal.d.buyDate',d.buyDate,'type="date"')}${flNum('Value (₹)','modal.d.value',d.value)}`}
   <div class="f full"><label>Status</label>${seg('acst',[['working','In use'],['off','Vacated / given up']],d.status||'working','acStat')}</div>
   ${(d.status==='off'&&r)?field('Vacated on (rent stops)','modal.d.hireTo',d.hireTo,'type="date"'):''}
   ${field('Note','modal.d.notes',d.notes,'','full')}</div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="acSave" ${busy}>${icon('check')} Save</button>`,'wide')}
A.acSave=async()=>{const m=ui.modal,d=Object.assign({},m.d);d.name=String(d.name||'').trim();if(!d.name) return toast('Enter the name.','err');
  if(ui.role==='site') d.projectId=siteProject();
  if(d.own==='hired'){d.ownerName=String(d.ownerName||'').trim();if(!d.ownerName) return toast('Enter the owner’s name.','err');if(!(num(d.rent)>0)) return toast('Enter the monthly rent.','err');if(!d.hireFrom) return toast('Enter the date the rent starts.','err');
    if(d.hireTo&&d.hireTo<d.hireFrom) return toast('The vacating date is before the rent start.','err');d.ownerPan=String(d.ownerPan||'').trim().toUpperCase();d.buyDate='';d.value=''}
  else{d.ownerName='';d.rent='';d.hireFrom='';d.hireTo='';d.deposit=''}
  if(d.status!=='off'&&d.own==='hired') d.hireTo='';
  for(const k of ['rent','deposit','dueDay','area','rooms','value']) d[k]=String(d[k]??'').trim()===''?'':num(d[k]);
  d.at=d.at||Date.now();d.upd=Date.now();
  if(await run(()=>m.id?updDoc('assets',m.id,d):setDoc('assets',newId(),d),d.name+' saved')) closeModal()};

/* ---------- account of one rented place / vehicle: month by month ---------- */
A.acMonthsM=d=>openModal({type:'acMonths',id:d.id});
function mAcMonths(m){const a=flAsset(m.id);if(!a) return wrap('Account','');const L=flRentLedger(a,acCur());const st=acMonths(a);const x=acAcct(a);
  const pays=S.fleetpay.filter(p=>p.to==='asset'&&p.assetId===a.id).sort((p,q)=>p.date<q.date?1:-1);
  return wrap(`${icon('cash')} ${esc(flAName(a))} — rent account`,`<p class="small muted">${esc(a.ownerName||'')}${a.ownerPhone?' · '+esc(a.ownerPhone):''} · ${money0(a.rent)} a month from ${fd(a.hireFrom)}${a.hireTo?' to '+fd(a.hireTo):''} · ${esc(flSite(a.projectId))}${num(a.deposit)?' · deposit '+money0(a.deposit):''}</p>
   <div class="kpis">${flKpi('Rent due to date',money0(x.due),L.length+' months')}${flKpi('Paid',money0(x.paid),pays.length+' payments')}${flKpi(x.bal<0?'Advance':'Balance due',money(Math.abs(x.bal)),x.months.length?x.months.length+(x.months.length>1?' months':' month')+' not fully paid':'all months paid')}</div>
   <div class="tw"><table class="t"><thead><tr><th>Month</th><th class="num">Rent</th><th class="num">Paid in the month</th><th class="num">Balance at month end</th><th>Status</th></tr></thead><tbody>${L.slice().reverse().map(r=>{const s=st.find(y=>y.m===r.m);return `<tr><td>${esc(mLabel(r.m))}${r.days<dim(r.m)?` <small class="muted">${r.days} days</small>`:''}</td><td class="num mono">${money(r.due)}</td><td class="num mono">${r.paid?money(r.paid):''}</td><td class="num mono">${money(r.close)}</td><td>${s?acStChip(s.st)+(s.st==='part'?` <small class="muted">${money(s.left)} left</small>`:''):''}</td></tr>`}).join('')}</tbody></table></div>
   ${pays.length?`<h4 style="margin:12px 0 4px">Payments</h4><div class="tw"><table class="t"><thead><tr><th>Date</th><th class="num">Amount</th><th class="num">TDS</th><th>Mode</th><th>For</th><th>By</th></tr></thead><tbody>${pays.map(p=>`<tr><td>${p.opening?'<b>Already paid</b> <small class="muted">up to '+esc(mLabel(p.upto))+'</small>':fd(p.date)}</td><td class="num mono">${money(p.amount)}</td><td class="num mono">${num(p.tds)?money(p.tds):''}</td><td class="small">${esc(p.mode||'')}${p.ref?' · '+esc(p.ref):''}</td><td class="small">${p.month?esc(mLabel(p.month)):''}${p.note?' · '+esc(p.note):''}</td><td class="small muted">${esc(p.byName||'')}</td></tr>`).join('')}</tbody></table></div>`:''}`,
   `<button class="btn" data-act="closeModal">Close</button>${acCanPay()?`<button class="btn" data-act="acOpen" data-id="${a.id}">Already paid (before)</button>`:''}<button class="btn" data-act="flRentStmt" data-id="${a.id}">${icon('print')} Print ledger</button>${acCanPay()?`<button class="btn primary" data-act="flPay" data-to="asset" data-id="${a.id}" data-month="${(x.months[0]||{}).m||''}" data-amt="${Math.max(0,Math.round(x.bal))||''}">${icon('check')} Record payment</button>`:''}`,'wide')}
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(m&&m.type==='acEdit') return mAcEdit(m,ui.busy?'disabled':'');if(m&&m.type==='acMonths') return mAcMonths(m);return prev.apply(this,arguments)}}

/* ---------- Rents & dues: all monthly payables in one account ---------- */
function acDueRows(pid){const rows=[];
  for(const a of S.assets){if(a.own!=='hired'||!a.hireFrom||!flIn(a,pid)) continue;const x=acAcct(a);if(!acLive(a)&&Math.abs(x.bal)<0.5) continue;
    rows.push({g:a.kind==='accom'?'accom':'veh',id:a.id,party:a.ownerName||'—',phone:a.ownerPhone||'',what:a.kind==='accom'?a.name:flAName(a),sub:a.kind==='accom'?(a.type||'Premises'):(a.kind==='vehicle'?'Vehicle':'Machine / infrastructure')+(a.type?' · '+a.type:''),site:a.projectId||'',monthly:acLive(a)?num(a.rent):0,rent:num(a.rent),due:x.due,paid:x.paid,bal:x.bal,months:x.months,last:x.last,off:!acLive(a)})}
  for(const p of S.pumps){if(p.active===false&&Math.abs(flPumpBal(p,pid))<0.5) continue;if(pid&&!flPumpsFor(pid).includes(p)) continue;
    const deb=flPumpDebits(p,pid).reduce((s,x)=>s+flAmt(x),0)+(pid?0:num(p.openBal));const pays=S.fleetpay.filter(x=>x.to==='pump'&&x.pumpId===p.id&&flIn(x,pid));const paid=pays.reduce((s,x)=>s+num(x.amount)+num(x.tds),0);
    const cur=acCur();const thisM=flPumpDebits(p,pid).filter(x=>mOf(x.date)===cur).reduce((s,x)=>s+flAmt(x),0);
    if(!deb&&!paid) continue;rows.push({g:'pump',id:p.id,party:p.name,phone:p.phone||'',what:'Fuel',sub:'Fuel pump'+(p.creditDays?' · '+p.creditDays+' days credit':''),site:pid,monthly:thisM,due:deb,paid,bal:Math.round((deb-paid)*100)/100,months:[],last:pays.sort((x,y)=>x.date<y.date?1:-1)[0]})}
  return rows}
const AC_G={accom:['Premises','home'],veh:['Vehicles & machines','truck'],pump:['Fuel pumps','pin']};
function vDues(){const pid=flPid();const g=ui.f.dug||'';const only=ui.f.duo!=='all';const all=acDueRows(pid);
  const rows=all.filter(r=>(!g||r.g===g)&&(!only||r.bal>0.5)).sort((a,b)=>b.bal-a.bal);const tot=k=>all.filter(r=>r.g===k).reduce((s,r)=>s+Math.max(0,r.bal),0);
  const bar=flSiteBar(`<div class="f"><label>Show</label>${seg('dug',[['','All'],['accom','Premises'],['veh','Vehicles & machines'],['pump','Fuel pumps']],g,'duG')}</div><div class="f"><label>&nbsp;</label>${seg('duo',[['due','With dues'],['all','Everything']],only?'due':'all','duO')}</div><div class="fl-acts"><button class="btn" data-act="duPrint">${icon('print')} Print</button></div>`);
  const kp=`<div class="kpis">${flKpi('Premises rent pending',money0(tot('accom')),all.filter(r=>r.g==='accom'&&r.months.length).length+' with unpaid months')}${flKpi('Vehicle & machine hire pending',money0(tot('veh')),all.filter(r=>r.g==='veh'&&r.months.length).length+' with unpaid months')}${flKpi('Fuel pumps to pay',money0(tot('pump')),all.filter(r=>r.g==='pump'&&r.bal>0.5).length+' pumps')}${flKpi('Total pending',money0(tot('accom')+tot('veh')+tot('pump')),'')}</div>`;
  if(!all.length) return bar+kp+`<section class="card"><div class="card-b">${emptyBox('','Nothing to pay yet','Rented premises (Accommodation), hired vehicles and machines (Vehicles, Infrastructure) and fuel bought from pumps (Fuel) appear here with their monthly dues and payments.')}</div></section>`;
  return bar+kp+`<section class="card"><div class="tw"><table class="t"><thead><tr><th>Pay to</th><th>For</th>${pid?'':'<th>Site</th>'}<th class="num">Monthly</th><th class="num">Due to date</th><th class="num">Paid</th><th class="num">Balance</th><th>Months not paid</th><th></th></tr></thead><tbody>
   ${rows.length?rows.map(r=>`<tr${r.off?' class="muted"':''}><td><b>${esc(r.party)}</b>${r.phone?`<small class="block muted">${esc(r.phone)}</small>`:''}</td><td>${icon(AC_G[r.g][1])} ${esc(r.what)}<small class="block muted">${esc(r.sub)}${r.off?' · finished':''}</small></td>${pid?'':`<td><small>${r.g==='pump'?'—':esc(flSite(r.site))}</small></td>`}
     <td class="num mono">${r.monthly?money0(r.monthly):r.rent?`<span class="muted">${money0(r.rent)}</span>`:'—'}${r.g==='pump'&&r.monthly?'<small class="block muted">this month</small>':''}</td><td class="num mono">${money0(r.due)}</td><td class="num mono">${money0(r.paid)}${r.last?`<small class="block muted">last ${fd(r.last.date)}</small>`:''}</td>
     <td class="num mono"><b class="${r.bal>0.5?'t-red':''}">${money(Math.max(0,r.bal))}</b>${r.bal<-0.5?`<small class="block muted">advance ${money(-r.bal)}</small>`:''}</td><td class="small">${r.months.length?`<span class="t-red">${esc(acUnpaidTxt(r.months))}</span>`:r.g==='pump'?'':'<span class="muted">none</span>'}</td>
     <td class="nowrap num">${acCanPay()?`<button class="btn sm primary" data-act="flPay" data-to="${r.g==='pump'?'pump':'asset'}" data-id="${r.id}" data-month="${(r.months[0]||{}).m||''}" data-amt="${Math.max(0,Math.round(r.bal))||''}">Pay</button> `:''}<button class="btn sm ghost" data-act="${r.g==='pump'?'duPumpL':'acMonthsM'}" data-id="${r.id}">${r.g==='pump'?'Ledger':'Account'}</button>${acCanPay()&&r.g!=='pump'?` <button class="btn sm ghost" data-act="acOpen" data-id="${r.id}">${acOpenDoc(r.id)?'Already paid ✓':'Already paid'}</button>`:''}</td></tr>`).join('')
   :`<tr><td colspan="9" class="muted">Nothing pending${g?' here':''}. Choose “Everything” to see all accounts.</td></tr>`}</tbody></table></div></section>`}
A.duG=d=>{ui.f.dug=d.val;render()};A.duO=d=>{ui.f.duo=d.val;render()};
A.duPumpL=d=>{ui.f.flPumpL=d.id;ui.tab.flf='ledger';go(ui.role==='site'?'s_fuel':'fuel')};
A.duPrint=()=>{const pid=flPid();const rows=acDueRows(pid).filter(r=>r.bal>0.5).sort((a,b)=>a.g.localeCompare(b.g)||b.bal-a.bal);const td='padding:5px 8px;border:1px solid #bbc;font-size:12px';
  printHtml('Rents & dues',`<div style="font-family:Cambria,Georgia,serif"><div style="font-size:19px;font-weight:700">${esc(company())} — Rents &amp; dues pending</div><div>${esc(pid?flSite(pid):'All sites')} · as on ${fd(today())}</div>
   <table style="border-collapse:collapse;width:100%;margin-top:10px"><tr>${['Pay to','For','Site','Monthly','Due to date','Paid','Balance','Months not paid'].map(h=>`<th style="${td};background:#eef;text-align:left">${h}</th>`).join('')}</tr>
   ${rows.map(r=>`<tr><td style="${td}">${esc(r.party)}${r.phone?'<br><small>'+esc(r.phone)+'</small>':''}</td><td style="${td}">${esc(r.what)}<br><small>${esc(r.sub)}</small></td><td style="${td}">${r.g==='pump'?'':esc(flSite(r.site))}</td><td style="${td};text-align:right">${r.monthly?money0(r.monthly):''}</td><td style="${td};text-align:right">${money0(r.due)}</td><td style="${td};text-align:right">${money0(r.paid)}</td><td style="${td};text-align:right"><b>${money(r.bal)}</b></td><td style="${td}">${esc(acUnpaidTxt(r.months))}</td></tr>`).join('')}
   <tr><th colspan="6" style="${td};text-align:right">Total pending</th><th style="${td};text-align:right">${money(rows.reduce((s,r)=>s+r.bal,0))}</th><th style="${td}"></th></tr></table></div>`)};

/* ---------- already paid before the software (9.83.1) ----------
   For vehicles, machines and premises hired long before they were entered here: say up to which month the
   rent is settled, and any balance still owed for those months. It is kept as one opening payment
   (fleetpay, opening:true, id "open-<assetId>") dated the last day of that month, so the ledger shows those
   months paid and carries only what is still owed. */
const acOpenDoc=id=>S.fleetpay.find(p=>p.opening&&p.to==='asset'&&p.assetId===id);
const acMEnd=m=>m+'-'+String(dim(m)).padStart(2,'0');
function acOpenCalc(a,d){const M=d.upto;if(!M||!a.hireFrom||M<mOf(a.hireFrom)) return null;const L=flRentLedger(a,M);const due=Math.round(L.reduce((s,r)=>s+num(r.due),0)*100)/100;
  const other=S.fleetpay.filter(p=>p.to==='asset'&&p.assetId===a.id&&!p.opening&&p.date<=acMEnd(M)).reduce((s,p)=>s+num(p.amount)+num(p.tds),0);
  const paid=d.how==='amt'?num(d.amount):Math.round((due-num(d.owed)-other)*100)/100;return {M,n:L.length,due,other,paid,owed:Math.round((due-other-paid)*100)/100}}
A.acOpen=d=>{const a=flAsset(d.id);if(!a) return;const o=acOpenDoc(a.id);const cur=acCur();
  openModal({type:'acOpen',id:a.id,d:{how:o&&o.how==='amt'?'amt':'upto',upto:o?o.upto:(mAdd(cur,-1)<mOf(a.hireFrom||cur)?mOf(a.hireFrom||cur):mAdd(cur,-1)),owed:o&&o.owed?String(o.owed):'',amount:o?String(o.amount):'',note:o?(o.note||''):''}})};
A.acOpenHow=d=>{ui.modal.d.how=d.val;render()};
function mAcOpen(m,busy){const a=flAsset(m.id);const d=m.d;const c=acOpenCalc(a,d);const o=acOpenDoc(a.id);
  return wrap(`${icon('check')} Already paid — ${esc(flAName(a))}`,`<p class="small muted">${esc(a.ownerName||'')} · ${money0(a.rent)} a month from ${fd(a.hireFrom)}${a.hireTo?' to '+fd(a.hireTo):''}. Enter what was paid before these payments were kept here.</p>
   <div class="fields"><div class="f full"><label>How</label>${seg('acoh',[['upto','Rent settled up to a month'],['amt','Enter the amount already paid']],d.how,'acOpenHow')}</div>
   <div class="f"><label for="f-modal-d-upto">${d.how==='amt'?'Paid for rent up to (month)':'Rent paid up to (month) *'}</label><input class="inp" type="month" id="f-modal-d-upto" data-bind="modal.d.upto" data-rerender="1" value="${esc(d.upto||'')}"></div>
   ${d.how==='amt'?flNum('Amount already paid (₹) *','modal.d.amount',d.amount,'data-rerender="1"'):flNum('Balance still owed for those months (₹)','modal.d.owed',d.owed,'data-rerender="1" placeholder="0 if fully paid"')}
   ${field('Note','modal.d.note',d.note,'placeholder="e.g. paid by cheques, as per owner’s statement"','full')}</div>
   ${c?`<table class="t" style="max-width:480px;margin-left:auto"><tbody><tr><td>Rent ${esc(mLabel(mOf(a.hireFrom)))} – ${esc(mLabel(c.M))} (${c.n} month${c.n>1?'s':''})</td><td class="num mono">${money(c.due)}</td></tr>${c.other?`<tr><td>Less payments already entered here</td><td class="num mono">− ${money(c.other)}</td></tr>`:''}<tr><th>Already paid (entered now)</th><th class="num ${c.paid<0?'t-red':''}">${money(c.paid)}</th></tr><tr><td>Still owed for these months</td><td class="num mono">${money(c.owed)}</td></tr></tbody></table>`:'<p class="t-red small">Choose a month from the start of the rent onwards.</p>'}`,
   `${o?`<button class="btn ghost danger" style="margin-right:auto" data-act="acOpenDel" data-id="${a.id}">${icon('trash')} Remove</button>`:''}<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="acOpenSave" ${busy}>${icon('check')} Save</button>`,'wide')}
A.acOpenSave=async()=>{const m=ui.modal,a=flAsset(m.id),d=m.d;const c=acOpenCalc(a,d);if(!c) return toast('Choose the month up to which rent is paid.','err');
  if(d.how==='amt'&&!(num(d.amount)>0)) return toast('Enter the amount already paid.','err');if(c.paid<0) return toast('The balance owed is more than the rent due up to that month.','err');
  if(!(c.paid>0)) return toast('Nothing was paid for these months — leave it as it is; the account already shows the rent as due.','err');
  const doc={to:'asset',assetId:a.id,projectId:a.projectId||'',opening:true,how:d.how,upto:c.M,owed:d.how==='amt'?'':num(d.owed),date:acMEnd(c.M),month:c.M,amount:c.paid,tds:'',mode:'Opening',ref:'',note:String(d.note||'').trim()||'Paid before entries were kept here',by:ui.me.id,byName:ui.me.name,at:Date.now()};
  if(await run(()=>setDoc('fleetpay','open-'+a.id,doc),'Already-paid amount saved')) closeModal()};
A.acOpenDel=d=>confirmBox({title:'Remove the already-paid entry?',body:'<p>The rent of those months will show as due again.</p>',yes:'Remove',danger:true,onYes:async()=>{await run(()=>delDoc('fleetpay','open-'+d.id),'Removed');closeModal()}});
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(m&&m.type==='acOpen') return mAcOpen(m,ui.busy?'disabled':'');return prev.apply(this,arguments)}}
