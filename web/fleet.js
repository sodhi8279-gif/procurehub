/* Plant & fleet (9.30.0) — Infrastructure, Vehicles and Fuel, at every site and at HQ.
   Infrastructure: plants, machines, DG sets, site offices … owned or hired.
   Vehicles: trucks, tippers, tankers, cars … owned or hired (date of hire, monthly rent), with
   driver, meter and document expiry (insurance, fitness, PUC, permit).
   Fuel: daily register — fuel slips to a pump (issued → filled), fuel bought into the site tank and
   issued from it to a vehicle, machine or other use; site tank balance; fuel pumps with rates;
   slips sent to the pump by email or WhatsApp; pump and rent payments; pump and rent ledgers;
   monthly bills (pump statement, hire rent bill). Server: fleet.go. */

/* ---------- data ---------- */
for(const c of ['assets','pumps','fuel','fleetpay','fleetbills']) S[c]=S[c]||[];
{const prev=rebuild;rebuild=function(){for(const c of ['assets','pumps','fuel','fleetpay','fleetbills']) S[c]=Object.entries(store.cols[c]||{}).map(([id,d])=>Object.assign({},d,{id}));return prev.apply(this,arguments)}}

/* ---------- rights ---------- */
PERM_GROUPS.push(['Plant, vehicles & fuel',[['fleet_view','See infrastructure, vehicles & fuel','Infrastructure, vehicles, fuel register, pumps, ledgers and bills of the sites this person can see'],
  ['fleet_edit','Keep infrastructure, vehicles & pumps','Add, edit and remove infrastructure, vehicles and fuel pumps'],['fuel','Record fuel','Daily fuel register: fuel slips to pumps, fuel into the site tank and issues from it'],
  ['fleet_pay','Payments & monthly bills','Pump and rent payments, monthly pump statements and hire rent bills']]]);
Object.assign(PERM_LABEL,{fleet_view:'See infrastructure, vehicles & fuel',fleet_edit:'Keep infrastructure, vehicles & pumps',fuel:'Record fuel',fleet_pay:'Payments & monthly bills'});
ROLE_PRESETS.push(['Plant & fleet manager','Keeps infrastructure, vehicles, fuel pumps, fuel register, payments and bills of all sites',['fleet_view','fleet_edit','fuel','fleet_pay','sitestock_view']]);
const flPM=()=>ui.role==='site'&&!!ui.me&&(['pm','dpm'].includes(ui.me.siteRole)||!!ui.me.siteHead);
// site rights set by the administrator (Fuel → Site rights), per site role (server: fleet.go)
const FL_ROLES=[['pm','Project manager'],['dpm','Deputy PM'],['store','Storekeeper'],['se','Site engineer']];
const FL_RIGHTS=[['slip','Issue fuel slips','Make a fuel slip for a pump, send it by email / WhatsApp, cancel it'],['fill','Mark slips filled','Enter the litres, rate and meter the pump filled'],
  ['tank','Fuel into / out of site tank','Record fuel bought into the site tank and fuel issued from it'],['edit','Change or delete fuel entries','Edit or delete entries already saved'],
  ['assets','Keep vehicles & infrastructure','Add, edit and remove vehicles and infrastructure of the site'],['pump','Add fuel pumps','Add a pump for the site'],['pay','Payments & bills','Pump and rent payments, monthly rent bills, pump bills']];
const FL_RDEF={slip:['pm','dpm','store','se'],fill:['pm','dpm','store','se'],tank:['pm','dpm','store','se'],edit:['pm','dpm'],assets:['pm','dpm'],pump:['pm','dpm'],pay:['pm','dpm']};
const flRoles=r=>{const c=S.config&&S.config.fleetRights;return c&&Array.isArray(c[r])?c[r]:FL_RDEF[r]};
const flMyRole=()=>{const m=ui.me||{};return m.siteHead||m.siteRole==='pm'?'pm':['dpm','store'].includes(m.siteRole)?m.siteRole:'se'};
const flR=r=>ui.role==='site'&&((ui.preview&&isAdm()&&!isViewer())||(r==='assets'&&flMyRole()==='pm')||flRoles(r).includes(flMyRole()));
const flCan={view:()=>ui.role==='site'||['fleet_view','fleet_edit','fuel','fleet_pay'].some(can),edit:()=>ui.role==='site'?flR('assets'):can('fleet_edit'),
  fuel:()=>ui.role==='site'?flR('slip')||flR('tank')||flR('fill'):can('fuel')||can('fleet_edit'),slip:()=>ui.role==='site'?flR('slip'):can('fuel')||can('fleet_edit'),
  tank:()=>ui.role==='site'?flR('tank'):can('fuel')||can('fleet_edit'),fill:()=>ui.role==='site'?flR('fill'):can('fuel')||can('fleet_edit'),
  fedit:()=>ui.role==='site'?flR('edit'):can('fuel')||can('fleet_edit'),pay:()=>ui.role==='site'?flR('pay'):can('fleet_pay'),pump:()=>ui.role==='site'?flR('pump'):can('fleet_edit')};

/* ---------- pages ---------- */
Object.assign(TITLES,{infra:['Infrastructure','Plants, machines and site set-up, owned or hired'],vehicles:['Vehicles','Owned and hired vehicles, hire rent and bills'],fuel:['Fuel','Daily fuel register, fuel slips, pumps, ledgers and bills'],
  s_infra:['Infrastructure','Plants, machines and site set-up at this site'],s_vehicles:['Vehicles','Vehicles at this site, owned or hired'],s_fuel:['Fuel','Daily fuel register, fuel slips and pumps']});
HQ_VIEWS.push('infra','vehicles','fuel');SITE_VIEWS.push('s_infra','s_vehicles','s_fuel');
Object.assign(VIEW_PERM,{infra:['fleet_view','fleet_edit','fuel','fleet_pay'],vehicles:['fleet_view','fleet_edit','fuel','fleet_pay'],fuel:['fleet_view','fleet_edit','fuel','fleet_pay']});
{const prev=view;view=function(){const v=ui.view;if(ui.role==='hq'&&(v==='infra'||v==='vehicles'||v==='fuel')&&flCan.view()) return vFleet(v);
  if(ui.role==='site'&&(v==='s_infra'||v==='s_vehicles'||v==='s_fuel')) return vFleet(v.slice(2));return prev()}}
{const prev=navItems;navItems=function(){const n=prev();
  if(ui.role==='hq'){if(!flCan.view()) return n;const due=flSlips('').filter(x=>x.status==='issued').length;let i=n.findIndex(x=>x.g&&/^(Masters|Settings|Admin)/i.test(x.g));if(i<0) i=n.length;
    n.splice(i,0,{g:'Plant & fleet'},{v:'infra',l:'Infrastructure',i:'tool'},{v:'vehicles',l:'Vehicles',i:'truck'},{v:'fuel',l:'Fuel',i:'pin',b:due});return n}
  if(ui.role==='site'){const pid=siteProject();const due=flSlips(pid).filter(x=>x.status==='issued').length;let i=n.findIndex(x=>x.v==='s_photos');if(i<0) i=n.findIndex(x=>x.v==='s_stock');
    n.splice(i<0?n.length:i+1,0,{v:'s_infra',l:'Infrastructure',i:'tool'},{v:'s_vehicles',l:'Vehicles',i:'truck'},{v:'s_fuel',l:'Fuel',i:'pin',b:due})}return n}}

/* ---------- helpers ---------- */
const FL_FUELS=['Diesel','Petrol','CNG','Other'];
const FL_INFRA_G=[['Plant & machinery',['Batching plant','Concrete mixer','Excavator / JCB','Crane / Hydra','DG set','Generator','Dewatering pump','Compactor / roller','Welding set','Pipe cutting machine','Testing equipment']],
  ['Site set-up',['Containers','Sheds / Camps','IT','Site office / container','Labour camp']],['Formwork & access',['Shuttering','Scaffolding']]];
const FL_INFRA=FL_INFRA_G.flatMap(g=>g[1]).concat(['Other']);
// infrastructure type: a drop-down; "Other" lets one type a new type (9.48.1)
function flInfraType(d){const known=FL_INFRA.filter(t=>t!=='Other');const custom=d.type&&!known.includes(d.type);const other=custom||d.typeOther;
  return `<select class="inp" id="${fid('modal.d.type')}" data-act-change="flTypeSel"><option value="">— choose —</option>${FL_INFRA_G.map(g=>`<optgroup label="${esc(g[0])}">${g[1].map(t=>`<option value="${esc(t)}" ${d.type===t&&!other?'selected':''}>${esc(t==='IT'?'IT (computers, printers, CCTV, network)':t)}</option>`).join('')}</optgroup>`).join('')}<option value="__other" ${other?'selected':''}>Other — type it…</option></select>
   ${other?`<input class="inp" style="margin-top:6px" id="f-modal-d-typeTxt" data-bind="modal.d.type" value="${esc(d.type||'')}" placeholder="type the infrastructure type">`:''}`}
CH.flTypeSel=el=>{const v=el&&el.value;const m=ui.modal.d;if(v==='__other'){m.typeOther=true;if(FL_INFRA.includes(m.type)) m.type=''}else{m.typeOther=false;m.type=v||'';if(['IT','Containers','Sheds / Camps','Site office / container','Labour camp','Shuttering','Scaffolding'].includes(m.type)) m.fuelNeed='no';else if(['DG set','Generator','Excavator / JCB','Batching plant','Concrete mixer','Crane / Hydra','Compactor / roller'].includes(m.type)&&!m.fuelNeed) m.fuelNeed='yes'}render()};
const FL_VEH=['Truck','Tipper / dumper','Tractor','Water tanker','Transit mixer','Pickup / tempo','Car / jeep','Motorcycle','Bus','JCB / backhoe','Crane','Other'];
const FL_PAY=[['NEFT','NEFT'],['RTGS','RTGS'],['UPI','UPI'],['Cheque','Cheque'],['Cash','Cash']];
const flPid=()=>ui.role==='site'?siteProject():(ui.f.flSite==='__hq'?'':(ui.f.flSite||''));
const flMonth=()=>ui.f.flMonth||today().slice(0,7);
const flIn=(x,pid)=>ui.role==='hq'&&ui.f.flSite==='__hq'&&!pid?!x.projectId:(!pid||x.projectId===pid);
const flSite=p=>p?projLabel(p):'HQ / common';
const flAmt=x=>num(x.amount)||Math.round(num(x.litres)*num(x.rate)*100)/100;
const flAsset=id=>S.assets.find(a=>a.id===id);const flPump=id=>S.pumps.find(p=>p.id===id);
// 9.57.0: vehicles are named by type and number everywhere (e.g. Tipper · HP 01 A 1234)
const flRentBalNow=a=>(flRentLedger(a,today().slice(0,7)).slice(-1)[0]||{close:0}).close;
const flAName=a=>a?(a.kind==='accom'?[a.name,a.type&&a.type!==a.name?a.type:''].filter(Boolean).join(' · '):a.kind==='vehicle'?[a.type,a.regNo,a.name&&a.name!==a.type&&a.name!==a.regNo?a.name:''].filter(Boolean).join(' · '):[a.regNo,a.name].filter(Boolean).join(' · ')):'';
const flSlips=pid=>S.fuel.filter(x=>x.kind==='slip'&&flIn(x,pid));
const mOf=d=>String(d||'').slice(0,7);
const dim=m=>{const [y,mo]=m.split('-').map(Number);return new Date(y,mo,0).getDate()};
const mLabel=m=>{if(!m) return '—';const [y,mo]=m.split('-');return MON[+mo-1]+' '+y};
const mAdd=(m,k)=>{let [y,mo]=m.split('-').map(Number);mo+=k;while(mo>12){mo-=12;y++}while(mo<1){mo+=12;y--}return y+'-'+String(mo).padStart(2,'0')};
const flSel=(bind,opts,val,ph,attrs='')=>`<select class="inp" id="${fid(bind)}" data-bind="${bind}" ${attrs}>${selOpts(opts,val,ph)}</select>`;
const flF=(label,inner,cls='')=>`<div class="f ${cls}"><label>${label}</label>${inner}</div>`;
const flNum=(label,bind,val,attrs='',cls='')=>field(label,bind,val,'inputmode="decimal" '+attrs,cls);
const flChip=(t,tone)=>`<span class="chip ${tone||''} plain">${esc(t)}</span>`;
function flExp(iso){if(!iso) return '';const d=(Date.parse(iso)-Date.parse(today()))/864e5;return d<0?'red':d<=15?'amber':''}
const flPumpsFor=pid=>S.pumps.filter(p=>p.active!==false&&(!pid||!(p.projectIds||[]).length||(p.projectIds||[]).includes(pid)));
function flSiteBar(extra=''){if(ui.role!=='hq') return extra?`<div class="fl-bar">${extra}</div>`:'';
  return `<div class="fl-bar">${ui.f.flSite||ui.f.flAll?`<button class="btn ghost" data-act="flAllSites" style="align-self:flex-end">${icon('back')} All sites</button>`:''}<div class="f" style="min-width:260px"><label for="f-f-flSite">Site</label><select class="inp" id="f-f-flSite" data-bind="f.flSite">${selOpts([{v:'',l:'All sites'},{v:'__hq',l:'HQ / common'}].concat(S.projects.filter(p=>p.active!==false).map(p=>({v:p.id,l:projLabel(p.id)}))),ui.f.flSite||'')}</select></div>${extra}</div>`}
const flMonthBox=()=>`<div class="f"><label for="f-f-flMonth">Month</label><input class="inp" type="month" id="f-f-flMonth" data-bind="f.flMonth" data-rerender="1" value="${esc(flMonth())}"></div>`;
const flTabs=(k,tabs,cur)=>`<div class="tabs" role="tablist">${tabs.map(([v,l,n])=>`<button role="tab" aria-selected="${cur===v}" data-act="tab" data-k="${k}" data-val="${v}">${l}${n?` <span class="tab-n">${n}</span>`:''}</button>`).join('')}</div>`;
const flKpi=(k,v,d)=>`<div class="kpi"><span class="k">${k}</span><span class="v">${v}</span><span class="d">${d||''}</span></div>`;

/* ---------- rent ---------- */
function flHireDays(a,m){if(a.own!=='hired'||!a.hireFrom) return 0;const s=m+'-01',e=m+'-'+String(dim(m)).padStart(2,'0');const from=a.hireFrom>s?a.hireFrom:s;const to=a.hireTo&&a.hireTo<e?a.hireTo:e;
  if(to<from) return 0;return Math.round((Date.parse(to)-Date.parse(from))/864e5)+1}
const flRentBill=(a,m)=>S.fleetbills.find(b=>b.kind==='rent'&&b.assetId===a.id&&b.month===m);
function flRentDue(a,m){const b=flRentBill(a,m);if(b) return num(b.amount);const d=flHireDays(a,m);return d?Math.round(num(a.rent)*d/dim(m)*100)/100:0}
const flPaid=(f,m)=>S.fleetpay.filter(f).filter(p=>!m||mOf(p.date)===m).reduce((s,p)=>s+num(p.amount)+num(p.tds),0);
function flRentLedger(a,upto){const out=[];if(a.own!=='hired'||!a.hireFrom) return out;let m=mOf(a.hireFrom);let bal=0;
  const pays=S.fleetpay.filter(p=>p.to==='asset'&&p.assetId===a.id);
  for(let i=0;i<240&&m<=upto;i++,m=mAdd(m,1)){const due=flRentDue(a,m);const paid=pays.filter(p=>mOf(p.date)===m).reduce((s,p)=>s+num(p.amount)+num(p.tds),0);out.push({m,days:flHireDays(a,m),due,paid,open:bal,close:bal+due-paid});bal+=due-paid}
  const later=pays.filter(p=>mOf(p.date)>upto);return out}
const flHired=pid=>S.assets.filter(a=>a.own==='hired'&&a.kind!=='accom'&&flIn(a,pid));
const flRented=pid=>S.assets.filter(a=>a.own==='hired'&&a.kind==='accom'&&flIn(a,pid));

/* ---------- pump ledger ---------- */
const flPumpDebits=(p,pid)=>S.fuel.filter(x=>x.pumpId===p.id&&flIn(x,pid)&&(x.kind==='tankin'||x.kind==='slip'&&x.status==='filled'));
function flPumpStmt(p,m,pid){const deb=flPumpDebits(p,pid);const pays=S.fleetpay.filter(x=>x.to==='pump'&&x.pumpId===p.id&&flIn(x,pid));
  const before=(d)=>d<m+'-01';const ob=(pid?0:num(p.openBal))+deb.filter(x=>before(x.date)).reduce((s,x)=>s+flAmt(x),0)-pays.filter(x=>before(x.date)).reduce((s,x)=>s+num(x.amount)+num(x.tds),0);
  const md=deb.filter(x=>mOf(x.date)===m).sort((a,b)=>a.date<b.date?-1:1),mp=pays.filter(x=>mOf(x.date)===m).sort((a,b)=>a.date<b.date?-1:1);
  const dr=md.reduce((s,x)=>s+flAmt(x),0),cr=mp.reduce((s,x)=>s+num(x.amount)+num(x.tds),0),lit=md.reduce((s,x)=>s+num(x.litres),0);return {ob,md,mp,dr,cr,lit,cb:ob+dr-cr}}
function flPumpBal(p,pid){const deb=flPumpDebits(p,pid).reduce((s,x)=>s+flAmt(x),0);const paid=S.fleetpay.filter(x=>x.to==='pump'&&x.pumpId===p.id&&flIn(x,pid)).reduce((s,x)=>s+num(x.amount)+num(x.tds),0);return (pid?0:num(p.openBal))+deb-paid}

/* ---------- site tank ---------- */
function flTank(pid){const t={};for(const x of S.fuel){if(!flIn(x,pid)||x.status==='cancelled') continue;const f=x.fuelType||'Diesel';if(x.kind==='tankin'||x.kind==='opening') t[f]=(t[f]||0)+num(x.litres);if(x.kind==='issue') t[f]=(t[f]||0)-num(x.litres)}return t}

/* ---------- the page ---------- */
/* ---------- HQ, all sites: one line per site; click a site for its full detail (9.32.4) ---------- */
const flSum=()=>ui.role==='hq'&&!ui.f.flSite&&!ui.f.flAll;
const flSitesOf=list=>{const ids=[...new Set(list.map(x=>x.projectId||''))];return ids.sort((a,b)=>(a?projLabel(a):'~').localeCompare(b?projLabel(b):'~'))};
function flSumTable(head,rows,foot){return `<section class="card"><div class="tw"><table class="t fl-sum"><thead><tr>${head.map((h,i)=>`<th${i?' class="num"':''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>${foot?`<tfoot><tr>${foot.map((f,i)=>`<th${i?' class="num"':''}>${f}</th>`).join('')}</tr></tfoot>`:''}</table></div></section>`}
const flSumRow=(pid,cells)=>`<tr class="click" data-act="flGoSite" data-p="${esc(pid)}"><td><b>${esc(flSite(pid))}</b><small class="block muted">Click for full detail</small></td>${cells.map(c=>`<td class="num mono">${c}</td>`).join('')}</tr>`;
A.flGoSite=d=>{ui.f.flSite=d.p||'__hq';render()};A.flAllSites=()=>{ui.f.flSite='';ui.f.flAll='';render()};A.flShowAll=()=>{ui.f.flAll='1';render()};
const flSumBar=extra=>`<div class="fl-bar"><div><b>All sites</b> <span class="muted small">— one line per site. Click a site to see its full detail.</span></div><div class="fl-acts">${extra||''}<button class="btn ghost" data-act="flShowAll">Show everything in one list</button></div></div>`;
function vFlAssetSum(kind){const veh=kind==='vehicle';const all=S.assets.filter(a=>a.kind===kind);const m=today().slice(0,7);
  const add=flCan.edit()?`<button class="btn primary" data-act="flAsset" data-kind="${kind}">${icon('plus')} Add ${veh?'vehicle':'infrastructure'}</button>`:'';
  if(!all.length) return flSumBar(add)+emptyBox('',veh?'No vehicles yet':'No infrastructure yet','Choose a site at the top of its page, or add one here.',add);
  const live=a=>(a.status||'working')!=='off';const T={n:0,o:0,h:0,w:0,i:0,r:0,rent:0,exp:0,f:0};
  const rows=flSitesOf(all).map(pid=>{const l=all.filter(a=>(a.projectId||'')===pid);const n=l.length,o=l.filter(a=>a.own==='owned').length,h=l.filter(a=>a.own==='hired').length,w=l.filter(a=>(a.status||'working')==='working').length,i=l.filter(a=>a.status==='idle').length,r=l.filter(a=>a.status==='repair').length;
    const rent=l.filter(a=>a.own==='hired'&&live(a)).reduce((x,a)=>x+num(a.rent),0);const exp=veh?l.filter(a=>['insUpto','fitUpto','pucUpto','permitUpto','taxUpto'].some(k=>flExp(a[k])==='red')).length:0;
    const f=S.fuel.filter(x=>l.some(a=>a.id===x.assetId)&&x.kind!=='tankin'&&x.status!=='cancelled'&&!(x.kind==='slip'&&x.status!=='filled')&&mOf(x.date)===m).reduce((x,y)=>x+num(y.litres),0);
    Object.entries({n,o,h,w,i,r,rent,exp,f}).forEach(([k,v])=>T[k]+=v);
    return flSumRow(pid||'__hq',[`<b>${n}</b>`,o,h,w,i+r?`${i} / ${r}`:'—',rent?money0(rent):'—',...(veh?[exp?`<span class="chip red plain">${exp}</span>`:'—',fq(Math.round(f*100)/100)+' L']:[])])});
  const vl=veh?`<section class="card"><div class="card-h"><h2>All vehicles</h2><span class="sub">${all.length} · type and number</span></div><div class="tw"><table class="t"><thead><tr><th>Type</th><th>Number</th><th>Name / user</th><th>Site</th><th>Owned / hired</th><th>Status</th></tr></thead><tbody>${all.slice().sort((a,b)=>String(a.type||'').localeCompare(b.type||'')||String(a.regNo||'').localeCompare(b.regNo||'')).map(a=>`<tr class="click" data-act="flGoSite" data-p="${esc(a.projectId||'__hq')}"><td><b>${esc(a.type||'Vehicle')}</b></td><td class="mono"><b>${esc(a.regNo||'—')}</b></td><td class="small">${esc([a.name&&a.name!==a.type?a.name:'',a.driver].filter(Boolean).join(' · '))}</td><td class="small">${esc(flSite(a.projectId))}</td><td class="small">${a.own==='hired'?'Hired':'Owned'}</td><td class="small">${esc({working:'Working',idle:'Idle',repair:'Under repair',off:'Off hire / sold'}[a.status||'working'])}</td></tr>`).join('')}</tbody></table></div></section>`:'';
  return flSumBar(add)+flSumTable(['Site',veh?'Vehicles':'Items','Owned','Hired','Working','Idle / repair','Hire rent / month',...(veh?['Papers expired','Fuel this month']:[])],rows,['Total',T.n,T.o,T.h,T.w,T.i+T.r?`${T.i} / ${T.r}`:'—',T.rent?money0(T.rent):'—',...(veh?[T.exp||'—',fq(Math.round(T.f*100)/100)+' L']:[])])+vl}
function vFlRegSum(){const m=flMonth();const es=S.fuel.filter(x=>mOf(x.date)===m&&x.status!=='cancelled');const pids=flSitesOf(S.fuel.concat(S.assets.filter(a=>a.fuelType)));
  if(!pids.length) return flSumBar(flMonthBox())+emptyBox('','No fuel recorded yet','Choose a site to issue fuel slips or record fuel into and out of the site tank.','');
  const T={p:0,i:0,o:0,c:0,w:0};
  const rows=pids.map(pid=>{const l=es.filter(x=>(x.projectId||'')===pid);const lit=k=>l.filter(x=>x.kind===k&&(k!=='slip'||x.status==='filled')).reduce((a,x)=>a+num(x.litres),0);const p=lit('slip'),i=lit('tankin'),o=lit('issue');
    const c=l.filter(x=>x.kind!=='issue'&&(x.kind!=='slip'||x.status==='filled')).reduce((a,x)=>a+flAmt(x),0);const w=S.fuel.filter(x=>(x.projectId||'')===pid&&x.kind==='slip'&&x.status==='issued').length;const tk=Object.values(flTank(pid||'__none')).reduce((a,v)=>a+v,0);
    T.p+=p;T.i+=i;T.o+=o;T.c+=c;T.w+=w;const L=x=>x?fq(Math.round(x*100)/100)+' L':'—';
    return flSumRow(pid||'__hq',[L(p),L(i),L(o),c?money0(c):'—',L(pid?flTankAll(pid):0),w?`<span class="chip amber plain">${w}</span>`:'—'])});
  const L=x=>x?fq(Math.round(x*100)/100)+' L':'—';
  return flSumBar(flMonthBox())+flSumTable(['Site','Filled at pumps','Into site tank','Issued from tank','Fuel cost','Site tank now','Slips at pump'],rows,['Total',L(T.p),L(T.i),L(T.o),T.c?money0(T.c):'—','',T.w||'—'])}
const flTankAll=pid=>Object.values(flTank(pid)).reduce((a,v)=>a+v,0);
function vFlSlipSum(){const pids=flSitesOf(S.fuel.filter(x=>x.kind==='slip'));if(!pids.length) return flSumBar()+emptyBox('','No fuel slips yet','Choose a site to issue a fuel slip.','');const m=today().slice(0,7);
  const rows=pids.map(pid=>{const l=S.fuel.filter(x=>x.kind==='slip'&&(x.projectId||'')===pid);const w=l.filter(x=>x.status==='issued').length;const f=l.filter(x=>x.status==='filled'&&mOf(x.date)===m);
    return flSumRow(pid||'__hq',[w?`<span class="chip amber plain">${w}</span>`:'—',f.length,fq(Math.round(f.reduce((a,x)=>a+num(x.litres),0)*100)/100)+' L',money0(f.reduce((a,x)=>a+flAmt(x),0))])});
  return flSumBar()+flSumTable(['Site','Not filled yet','Filled this month','Litres','Amount'],rows)}
function vFlRentSum(){const m=flMonth();const hs=S.assets.filter(a=>a.own==='hired'&&a.kind!=='accom'&&a.hireFrom&&mOf(a.hireFrom)<=m);if(!hs.length) return flSumBar(flMonthBox())+emptyBox('','No hired vehicles or machines','','');const T={n:0,d:0,p:0,b:0};
  const rows=flSitesOf(hs).map(pid=>{const l=hs.filter(a=>(a.projectId||'')===pid);let d=0,p=0,b=0;for(const a of l){const r=flRentLedger(a,m).slice(-1)[0]||{};d+=num(r.due);p+=num(r.paid);b+=num(r.close)}T.n+=l.length;T.d+=d;T.p+=p;T.b+=b;
    return flSumRow(pid||'__hq',[l.length,money0(l.reduce((a,x)=>a+num(x.rent),0)),money0(d),money0(p),`<b>${money0(b)}</b>`])});
  return flSumBar(flMonthBox())+flSumTable(['Site','On hire','Rent / month',`Bills ${mLabel(m)}`,'Paid','Balance due'],rows,['Total',T.n,'',money0(T.d),money0(T.p),money0(T.b)])}

function vFleet(sec){if(flSum()){if(sec==='infra') return vFlAssetSum('infra');if(sec==='vehicles'){const t=ui.tab.flv||'list';return flTabs('flv',[['list','Vehicles'],['rent','Hire rent & bills',flHired('').length]],t)+(t==='rent'?vFlRentSum():vFlAssetSum('vehicle'))}
    const t=ui.tab.flf||'reg';if(t==='reg'||t==='slips'){const pend=flSlips('').filter(x=>x.status==='issued').length;const adm=isAdm()||can('settings');
      return flTabs('flf',[['reg','Daily register'],['slips','Fuel slips',pend],['pumps','Pumps',S.pumps.length],['ledger','Pump ledger & bills']].concat(adm?[['rights','Site rights']]:[]),t)+(t==='slips'?vFlSlipSum():vFlRegSum())}}
  if(sec==='infra') return vFlAssets('infra');if(sec==='vehicles'){const t=ui.tab.flv||'list';return flTabs('flv',[['list','Vehicles'],['rent','Hire rent & bills',flHired(flPid()).length]],t)+(t==='rent'?vFlRent():vFlAssets('vehicle'))}
  const t=ui.tab.flf||'reg';const pend=flSlips(flPid()).filter(x=>x.status==='issued').length;
  const adm=ui.role==='hq'&&(isAdm()||can('settings'));
  return flTabs('flf',[['reg','Daily register'],['slips','Fuel slips',pend],['pumps','Pumps',flPumpsFor(flPid()).length],['ledger','Pump ledger & bills']].concat(adm?[['rights','Site rights']]:[]),t)+(t==='slips'?vFlSlips():t==='pumps'?vFlPumps():t==='ledger'?vFlLedger():t==='rights'&&adm?vFlRights():vFlReg())}

/* ---------- site rights (administrator) ---------- */
function vFlRights(){const d=ui.flRd||(ui.flRd=Object.fromEntries(FL_RIGHTS.map(([k])=>[k,[...flRoles(k)]])));const changed=FL_RIGHTS.some(([k])=>JSON.stringify([...d[k]].sort())!==JSON.stringify([...flRoles(k)].sort()));
  return `<section class="card"><div class="card-h"><h3>Who may do what at the sites</h3><span class="muted small" style="margin-left:auto">Applies to every site. HQ users get their rights under Users.</span></div>
  <div class="tw"><table class="t fl-rights"><thead><tr><th>Right</th>${FL_ROLES.map(([r,l])=>`<th class="num">${l}</th>`).join('')}</tr></thead><tbody>
  ${FL_RIGHTS.map(([k,l,h])=>`<tr><td><b>${l}</b><small class="block muted">${h}</small></td>${FL_ROLES.map(([r,rl])=>`<td class="num"><input type="checkbox" aria-label="${esc(l+' — '+rl)}" data-act-change="flRTick" data-k="${k}" data-r="${r}" ${d[k].includes(r)?'checked':''}></td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="card-b" style="display:flex;gap:8px;align-items:center"><button class="btn primary" data-act="flRSave" ${changed?'':'disabled'}>${icon('check')} Save rights</button><button class="btn ghost" data-act="flRDefault">Back to default</button><span class="muted small">Site engineer = a site login with no role (not PM, deputy PM or storekeeper).</span></div></section>`}
CH.flRTick=el=>{const d=ui.flRd;const s=new Set(d[el.dataset.k]);el.checked?s.add(el.dataset.r):s.delete(el.dataset.r);d[el.dataset.k]=[...s];render()};
A.flRDefault=()=>{ui.flRd=Object.fromEntries(FL_RIGHTS.map(([k])=>[k,[...FL_RDEF[k]]]));render()};
A.flRSave=async()=>{const fr=Object.fromEntries(FL_RIGHTS.map(([k])=>[k,FL_ROLES.map(([r])=>r).filter(r=>ui.flRd[k].includes(r))]));
  if(await run(()=>setDoc('config','main',Object.assign({},S.config,{fleetRights:fr})),'Site rights saved')){ui.flRd=null;render()}};

function vFlAssets(kind){const pid=flPid();const veh=kind==='vehicle';const q=norm(ui.f.flq||'');const m=today().slice(0,7);
  const all=S.assets.filter(a=>a.kind===kind&&flIn(a,pid));const st=ui.f.flSt||'';
  const list=all.filter(a=>(!st||(st==='hired'||st==='owned'?a.own===st:(a.status||'working')===st))&&(!q||norm([a.name,a.type,a.regNo,a.make,a.ownerName,a.driver,a.userName,a.userDesig,a.userPhone].join(' ')).includes(q))).sort((a,b)=>(a.projectId||'').localeCompare(b.projectId||'')||String(a.type).localeCompare(String(b.type))||flAName(a).localeCompare(flAName(b)));
  const hired=all.filter(a=>a.own==='hired'&&(a.status||'working')!=='off');const rent=hired.reduce((s,a)=>s+num(a.rent),0);
  const exp=veh?all.filter(a=>['insUpto','fitUpto','pucUpto','permitUpto','taxUpto'].some(k=>flExp(a[k])==='red')).length:0;
  const kp=`<div class="kpis">${flKpi(veh?'Vehicles':'Items',all.length,`${all.filter(a=>a.own==='owned').length} owned · ${all.filter(a=>a.own==='hired').length} hired`)}${flKpi('Working',all.filter(a=>(a.status||'working')==='working').length,`${all.filter(a=>a.status==='idle').length} idle · ${all.filter(a=>a.status==='repair').length} under repair`)}${flKpi('Hire rent / month',money0(rent),`${hired.length} on hire`)}${veh?flKpi('Papers expired',exp,'insurance, fitness, PUC, permit, tax'):''}</div>`;
  const add=flCan.edit()?`<button class="btn primary" data-act="flAsset" data-kind="${kind}">${icon('plus')} Add ${veh?'vehicle':'infrastructure'}</button>`:'';
  const bar=flSiteBar(`<div class="f"><label for="f-f-flq">Search</label><input class="inp" id="f-f-flq" data-bind="f.flq" data-rerender="1" value="${esc(ui.f.flq||'')}" placeholder="${veh?'Number, type, user, driver, owner':'Name, type, serial no., owner'}"></div>
    <div class="f"><label>Show</label>${seg('flSt',[['','All'],['owned','Owned'],['hired','Hired'],['working','Working'],['idle','Idle'],['repair','Repair'],['off','Off hire / sold']],st)}</div><div class="fl-acts">${add}<button class="btn" data-act="flAssetXlsx" data-kind="${kind}">${icon('dl')} Excel</button></div>`);
  if(!all.length) return bar+kp+emptyBox('',veh?'No vehicles yet':'No infrastructure yet',veh?'Add each truck, tipper, tanker, car or machine used here — owned or hired, with date of hire and monthly rent.':'Add the plants, machines, DG sets, site offices and other set-up used here — owned or hired.',add);
  const fuelM=a=>S.fuel.filter(x=>x.assetId===a.id&&x.kind!=='tankin'&&x.status!=='cancelled'&&mOf(x.date)===m).reduce((s,x)=>s+num(x.litres),0);
  const papers=a=>[['insUpto','Ins.'],['fitUpto','Fitness'],['pucUpto','PUC'],['permitUpto','Permit'],['taxUpto','Tax']].filter(([k])=>a[k]).map(([k,l])=>`<span class="chip ${flExp(a[k])} plain" title="${l} valid up to ${fd(a[k])}">${l} ${fd(a[k])}</span>`).join(' ');
  const stT={working:['Working','green'],idle:['Idle','amber'],repair:['Under repair','red'],off:['Off hire / sold','']};
  return bar+kp+`<section class="card"><div class="tw"><table class="t fl-t"><thead><tr><th>${veh?'Vehicle':'Item'}</th>${pid?'':'<th>Site</th>'}<th>Owned / hired</th>${veh?'<th>Used by / driver</th><th>Papers</th><th class="num">Fuel this month</th>':'<th>Make / capacity</th>'}<th>Status</th><th></th></tr></thead><tbody>
  ${list.map(a=>{const s=stT[a.status||'working']||stT.working;return `<tr><td>${a.kind==='vehicle'?`<b>${esc(a.type||'Vehicle')}</b> <b class="mono fl-no">${esc(a.regNo||'—')}</b>${a.name&&a.name!==a.type?`<small class="block">${esc(a.name)}</small>`:''}`:`<b>${esc(a.regNo||a.name)}</b>${num(a.qty)>1?` <span class="chip blue plain" title="Quantity">× ${fq(num(a.qty))} ${esc(a.unit||'Nos')}</span>`:''}${a.regNo&&a.name?`<small class="block">${esc(a.name)}</small>`:''}`}<small class="block muted">${esc(a.type||'')}${a.kind==='vehicle'?(a.fuelType?' · '+esc(a.fuelType):''):flNeedsFuel(a)?` · <span class="chip blue plain">⛽ ${esc(a.fuelType||'Fuel')}</span>`:' · <span class="chip plain">No fuel</span>'}</small></td>${pid?'':`<td><small>${esc(flSite(a.projectId))}</small></td>`}
    <td>${a.own==='hired'?`${flChip('Hired','amber')}<small class="block">${esc(a.ownerName||'—')}${a.ownerPhone?' · '+esc(a.ownerPhone):''}</small><small class="block muted">from ${fd(a.hireFrom)}${a.hireTo?' to '+fd(a.hireTo):''} · <b>${money0(a.rent)}</b>/month</small>`:`${flChip('Owned','green')}${a.buyDate?`<small class="block muted">since ${fd(a.buyDate)}</small>`:''}`}</td>
    ${veh?`<td>${a.userName?`<b>${esc(a.userName)}</b><small class="block">${esc(a.userDesig||'')}${a.userPhone?(a.userDesig?' · ':'')+`<a href="tel:${esc(a.userPhone)}">${esc(a.userPhone)}</a>`:''}</small>`:''}<small class="block muted">${a.driver?'Driver: '+esc(a.driver)+(a.driverPhone?' · '+esc(a.driverPhone):''):a.userName?'':'—'}</small></td><td><div class="fl-papers">${papers(a)||'<span class="muted small">—</span>'}</div></td><td class="num mono">${fq(fuelM(a))} L</td>`:`<td><small>${esc([a.make,a.capacity].filter(Boolean).join(' · ')||'—')}</small></td>`}
    <td>${flChip(s[0],s[1])}</td><td class="nowrap"><button class="btn sm ghost" data-act="flLog" data-id="${a.id}" title="Fuel and meter log">${icon('chart','xs')} Log</button>${flCan.edit()?`<button class="icon-btn sm" data-act="flAsset" data-id="${a.id}" title="Edit" aria-label="Edit">${icon('edit')}</button><button class="icon-btn sm danger" data-act="flDel" data-col="assets" data-id="${a.id}" title="Remove" aria-label="Remove">${icon('trash')}</button>`:''}</td></tr>`}).join('')}</tbody></table></div></section>`}

/* ---------- the person using a vehicle (9.32.2) ---------- */
function flUserBox(d){if(!ui.people&&typeof msgLoadPeople==='function') msgLoadPeople();const ps=(ui.people||[]).slice().sort((a,b)=>String(a.name).localeCompare(b.name));
  return `<div class="f full fl-user"><label>Used by <span class="muted">(officer / staff using the vehicle)</span></label>
   ${ps.length?`<select class="inp" id="fl-user-pick" data-act-change="flUserPick" aria-label="Pick from logins"><option value="">— pick from logins, or type below —</option>${ps.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}${p.designation?' · '+esc(p.designation):''}${p.projectId?' · '+esc(projCodeOnly(p.projectId)||''):''}</option>`).join('')}</select>`:''}
   <div class="fields" style="margin-top:6px">${field('Name','modal.d.userName',d.userName,'')}${field('Designation','modal.d.userDesig',d.userDesig,'placeholder="e.g. Project Manager, Site Engineer"')}${field('Mobile no.','modal.d.userPhone',d.userPhone,'inputmode="tel" placeholder="10-digit mobile"')}</div></div>`}
CH.flUserPick=el=>{const p=(ui.people||[]).find(x=>x.id===el.value);if(!p) return;const d=ui.modal.d;d.userName=p.name||'';d.userDesig=p.designation||'';if(p.phone) d.userPhone=p.phone;render()};
const flUserTxt=a=>a&&a.userName?[a.userName,a.userDesig].filter(Boolean).join(', ')+(a.userPhone?' · '+a.userPhone:''):'';

/* ---------- add / edit infrastructure or vehicle ---------- */
// 9.43.0: infrastructure says whether it needs fuel; vehicles always do. Fuel slips and
// issues from the site tank list vehicles and the machines that need fuel.
const flNeedsFuel=a=>!!a&&(a.kind==='vehicle'||(a.fuelNeed?a.fuelNeed==='yes':!!a.fuelType));
A.flFuelNeed=d=>{const m=ui.modal.d;m.fuelNeed=d.val;if(d.val==='yes'){if(!m.fuelType) m.fuelType='Diesel';if(m.meterType==='none') m.meterType='hours'}else{m.fuelType='';m.meterType='none'}render()};
A.flAsset=d=>{const a=d.id?flAsset(d.id):null;const kind=a?a.kind:d.kind;
  openModal({type:'flAsset',id:a&&a.id,d:Object.assign({kind,projectId:flPid(),name:'',type:'',regNo:'',make:'',capacity:'',fuelType:kind==='vehicle'?'Diesel':'',meterType:kind==='vehicle'?'km':'hours',openMeter:'',own:'owned',buyDate:'',value:'',ownerName:'',ownerPhone:'',hireFrom:today(),hireTo:'',rent:'',fuelBy:'company',driver:'',driverPhone:'',userName:'',userDesig:'',userPhone:'',insUpto:'',fitUpto:'',pucUpto:'',permitUpto:'',taxUpto:'',status:'working',notes:'',fuelNeed:kind==='vehicle'?'yes':'no'},kind==='vehicle'?{}:{qty:'1',unit:'Nos'},a||{},a&&a.kind!=='vehicle'?{fuelNeed:flNeedsFuel(a)?'yes':'no'}:{})})};
A.flOwn=d=>{ui.modal.d.own=d.val;render()};A.flStat=d=>{ui.modal.d.status=d.val;render()};A.flFuelBy=d=>{ui.modal.d.fuelBy=d.val;render()};A.flMeter=d=>{ui.modal.d.meterType=d.val;render()};
function mFlAsset(m,busy){const d=m.d,veh=d.kind==='vehicle';const types=veh?FL_VEH:FL_INFRA;
  return wrap(`${icon(veh?'truck':'tool')} ${m.id?'Edit':'Add'} ${veh?'vehicle':'infrastructure'}`,`<div class="fields">
   ${ui.role==='hq'?flF('Site',flSel('modal.d.projectId',[{v:'',l:'HQ / common'}].concat(S.projects.filter(p=>p.active!==false).map(p=>({v:p.id,l:projLabel(p.id)}))),d.projectId||'')):''}
   ${veh?field('Registration no. *','modal.d.regNo',d.regNo,'placeholder="e.g. PB10 AB 1234" style="text-transform:uppercase"'):''}
   ${field(veh?'Name / description':'Name *','modal.d.name',d.name,`placeholder="${veh?'e.g. Tata 1613 tipper':'e.g. 30 cum batching plant'}"`)}
   ${flF(veh?'Type':'Category',veh?`<input class="inp" id="${fid('modal.d.type')}" data-bind="modal.d.type" list="fl-types" value="${esc(d.type||'')}" placeholder="choose or type"><datalist id="fl-types">${types.map(t=>`<option value="${esc(t)}">`).join('')}</datalist>`:flInfraType(d))}
   ${!veh?field('Serial / ID no.','modal.d.regNo',d.regNo,''):''}
   ${!veh?`${flNum('Quantity *','modal.d.qty',d.qty)}${field('Unit','modal.d.unit',d.unit,'list="fl-units" placeholder="Nos"')}<datalist id="fl-units">${['Nos','Sets','Pairs','Sqm','Rmt','Kg','Lot'].map(u=>`<option value="${u}">`).join('')}</datalist>`:''}
   ${field('Make / model','modal.d.make',d.make,'')}${field('Capacity','modal.d.capacity',d.capacity,`placeholder="${veh?'e.g. 16 T, 10 cum':'e.g. 30 cum/hr, 125 kVA'}"`)}
   ${veh?'':`<div class="f full"><label>Needs fuel? <small class="muted">(e.g. generator, excavator, mixer — Yes; site office, container, electric motor — No)</small></label>${seg('flfneed',[['yes','Yes — fuel is issued for it'],['no','No fuel']],d.fuelNeed||'no','flFuelNeed')}</div>`}
   ${veh||d.fuelNeed==='yes'?`${flF('Fuel *',flSel('modal.d.fuelType',[{v:'',l:'—'}].concat(FL_FUELS),d.fuelType||''))}
   ${flF('Meter',seg('flmeter',[['km','Km'],['hours','Hours'],['none','None']],d.meterType||'km','flMeter'))}
   ${d.meterType!=='none'?flNum('Meter reading at start','modal.d.openMeter',d.openMeter):''}`:''}
   <div class="f full"><label>Owned or hired</label>${seg('flown',[['owned','Company owned'],['hired','Hired']],d.own,'flOwn')}</div>
   ${d.own==='hired'?`${field('Owner / hired from *','modal.d.ownerName',d.ownerName,'')}${field('Owner phone (WhatsApp)','modal.d.ownerPhone',d.ownerPhone,'inputmode="tel"')}
     ${field('Date of hire *','modal.d.hireFrom',d.hireFrom,'type="date"')}${field('Off-hire date (if returned)','modal.d.hireTo',d.hireTo,'type="date"')}
     ${flNum('Monthly rent (₹) *','modal.d.rent',d.rent)}<div class="f"><label>Fuel paid by</label>${seg('flfuelby',[['company','Company'],['owner','Owner']],d.fuelBy||'company','flFuelBy')}</div>`
    :`${field('Purchase date','modal.d.buyDate',d.buyDate,'type="date"')}${flNum('Purchase value (₹)','modal.d.value',d.value)}`}
   ${veh||d.driver?`${field('Driver / operator','modal.d.driver',d.driver,'')}${field('Driver phone','modal.d.driverPhone',d.driverPhone,'inputmode="tel"')}`:field('Operator','modal.d.driver',d.driver,'')}
   ${veh?flUserBox(d):''}
   ${veh?`<div class="f full"><label>Papers valid up to</label><div class="fields">${field('Insurance','modal.d.insUpto',d.insUpto,'type="date"')}${field('Fitness','modal.d.fitUpto',d.fitUpto,'type="date"')}${field('PUC','modal.d.pucUpto',d.pucUpto,'type="date"')}${field('Permit','modal.d.permitUpto',d.permitUpto,'type="date"')}${field('Road tax','modal.d.taxUpto',d.taxUpto,'type="date"')}</div></div>`:''}
   <div class="f full"><label>Status</label>${seg('flstat',[['working','Working'],['idle','Idle'],['repair','Under repair'],['off',d.own==='hired'?'Off hire':'Sold / scrapped']],d.status||'working','flStat')}</div>
   <div class="f full"><label for="${fid('modal.d.notes')}">Notes</label><textarea class="inp" id="${fid('modal.d.notes')}" data-bind="modal.d.notes" rows="2">${esc(d.notes||'')}</textarea></div></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="flSaveAsset" ${busy}>${icon('check')} Save</button>`,'wide')}
A.flSaveAsset=async()=>{const m=ui.modal,d=Object.assign({},m.d);delete d.typeOther;d.type=String(d.type||'').trim();const veh=d.kind==='vehicle';d.regNo=String(d.regNo||'').trim().toUpperCase();d.name=String(d.name||'').trim();
  if(veh&&!d.regNo) return toast('Enter the registration number.','err');if(!veh&&!d.name) return toast('Enter the name.','err');
  if(veh) d.fuelNeed='yes';else if(d.fuelNeed==='yes'){if(!d.fuelType) return toast('Choose the fuel it uses.','err')}else{d.fuelNeed='no';d.fuelType='';d.meterType='none'}
  if(d.own==='hired'){if(!String(d.ownerName||'').trim()) return toast('Enter whom it is hired from.','err');if(!d.hireFrom) return toast('Enter the date of hire.','err');if(!(num(d.rent)>0)) return toast('Enter the monthly rent.','err');if(d.hireTo&&d.hireTo<d.hireFrom) return toast('The off-hire date is before the date of hire.','err')}
  d.userName=String(d.userName||'').trim();d.userDesig=String(d.userDesig||'').trim();d.userPhone=String(d.userPhone||'').replace(/[^\d+]/g,'');
  if(d.userPhone&&d.userPhone.replace(/\D/g,'').length<10) return toast('Enter a 10-digit mobile number for the person using the vehicle.','err');
  if(d.userPhone&&!d.userName) return toast('Enter the name of the person using the vehicle.','err');
  if(ui.role==='site') d.projectId=siteProject();
  if(veh){delete d.qty;delete d.unit}else{d.qty=String(d.qty??'').trim()===''?1:num(d.qty);if(!(d.qty>0)) return toast('Enter the quantity (1 or more).','err');d.unit=String(d.unit||'').trim()||'Nos'}
  for(const k of ['rent','value','openMeter']) d[k]=String(d[k]??'').trim()===''?'':num(d[k]);
  if(d.own==='owned'){d.ownerName='';d.ownerPhone='';d.hireFrom='';d.hireTo='';d.rent=''}else{d.buyDate='';d.value=''}
  d.at=Date.now();const id=m.id||newId();if(await run(()=>setDoc('assets',id,d),veh?'Vehicle saved':'Saved')) closeModal()};
A.flDel=d=>{const lbl={assets:'this record',pumps:'this pump',fuel:'this fuel entry',fleetpay:'this payment',fleetbills:'this bill'}[d.col];
  if(d.col==='assets'&&S.fuel.some(x=>x.assetId===d.id)) return toast('Fuel is recorded against it. Set its status to Off hire / sold instead.','err');
  if(d.col==='pumps'&&(S.fuel.some(x=>x.pumpId===d.id)||S.fleetpay.some(x=>x.pumpId===d.id))) return toast('Fuel or payments are recorded with this pump. Mark it inactive instead.','err');
  confirmBox({title:'Remove '+lbl+'?',body:'It is removed for everyone.',yes:'Remove',danger:true,onYes:async()=>{await run(()=>delDoc(d.col,d.id),'Removed')}})};
A.flAssetXlsx=d=>{const pid=flPid();const veh=d.kind==='vehicle';const rows=[[veh?'Registration no.':'Name',veh?'Name':'Serial / ID no.','Type','Site','Make / model','Capacity',...(veh?[]:['Qty','Unit']),'Fuel','Owned / hired','Owner','Owner phone','Date of hire','Off-hire date','Monthly rent','Purchase date','Purchase value','Used by','Designation','Mobile no.','Driver / operator','Driver phone','Insurance up to','Fitness up to','PUC up to','Permit up to','Road tax up to','Status','Notes']];
  for(const a of S.assets.filter(a=>a.kind===d.kind&&flIn(a,pid))) rows.push([veh?a.regNo:a.name,veh?a.name:a.regNo,a.type,flSite(a.projectId),a.make,a.capacity,...(veh?[]:[num(a.qty)||1,a.unit||'Nos']),a.fuelType,a.own,a.ownerName,a.ownerPhone,a.hireFrom,a.hireTo,a.rent,a.buyDate,a.value,a.userName||'',a.userDesig||'',a.userPhone||'',a.driver,a.driverPhone,a.insUpto,a.fitUpto,a.pucUpto,a.permitUpto,a.taxUpto,a.status||'working',a.notes]);
  saveXlsx((veh?'vehicles-':'infrastructure-')+today()+'.xlsx',[{name:veh?'Vehicles':'Infrastructure',rows}])};

/* ---------- fuel and meter log of one vehicle / machine ---------- */
A.flLog=d=>openModal({type:'flLog',id:d.id});
function flLogRows(a){const es=S.fuel.filter(x=>x.assetId===a.id&&x.kind!=='tankin'&&x.status!=='cancelled'&&!(x.kind==='slip'&&x.status!=='filled')).sort((x,y)=>x.date<y.date?-1:x.date>y.date?1:(x.at||0)-(y.at||0));
  let last=num(a.openMeter)||null;return es.map(x=>{const mt=num(x.meter)||null;const run=mt&&last?mt-last:null;const r={x,run,avg:run&&num(x.litres)?run/num(x.litres):null};if(mt) last=mt;return r})}
function mFlLog(m){const a=flAsset(m.id);if(!a) return '';const rows=flLogRows(a);const u=a.meterType==='hours'?'hrs':'km';const lit=rows.reduce((s,r)=>s+num(r.x.litres),0),amt=rows.reduce((s,r)=>s+flAmt(r.x),0);
  return wrap(`${icon('chart')} ${esc(flAName(a))} — fuel and meter`,`<p class="muted small">${esc(a.type||'')} · ${esc(flSite(a.projectId))}${a.userName?' · used by '+esc(flUserTxt(a)):''}${a.openMeter?` · meter at start ${fq(a.openMeter)} ${u}`:''}. The average is worked out between two fills that both have a meter reading.</p>
   ${rows.length?`<div class="tw"><table class="t"><thead><tr><th>Date</th><th>From</th><th class="num">Litres</th><th class="num">Amount</th><th class="num">Meter</th><th class="num">Run</th><th class="num">${u==='km'?'Km / litre':'Litres / hr'}</th></tr></thead><tbody>
   ${rows.slice().reverse().map(r=>`<tr><td>${fd(r.x.date)}</td><td><small>${r.x.kind==='slip'?'Slip '+esc(r.x.no||'')+' · '+esc((flPump(r.x.pumpId)||{}).name||''):'Site tank'}</small></td><td class="num mono">${fq(r.x.litres)}</td><td class="num mono">${flAmt(r.x)?money(flAmt(r.x)):'—'}</td><td class="num mono">${r.x.meter?fq(r.x.meter):'—'}</td><td class="num mono">${r.run!=null?fq(Math.round(r.run*10)/10)+' '+u:'—'}</td><td class="num mono">${r.avg!=null?(u==='km'?fq(Math.round(r.avg*100)/100):fq(Math.round(num(r.x.litres)/r.run*100)/100)):'—'}</td></tr>`).join('')}</tbody>
   <tfoot><tr><th colspan="2">Total</th><th class="num">${fq(Math.round(lit*100)/100)} L</th><th class="num">${money(amt)}</th><th colspan="3"></th></tr></tfoot></table></div>`:'<p class="muted">No fuel recorded yet.</p>'}`,`<button class="btn" data-act="closeModal">Close</button>`,'wide')}

/* ---------- daily fuel register ---------- */
const FL_KIND={slip:['Fuel slip','blue'],tankin:['Into site tank','green'],issue:['From site tank','amber'],opening:['Opening stock in tank','violet']};
function flUse(x){const a=flAsset(x.assetId);return a?esc(flAName(a)):x.kind==='tankin'?'Site tank / barrels':x.kind==='opening'?'Fuel already in the site tank / barrels'+(x.note?' — '+esc(x.note):''):`${esc(x.use||'—')}${x.use?' <span class="chip amber plain">other</span>':''}${x.useBy?`<small class="block">${esc(x.useBy)}</small>`:''}${x.reason?`<small class="block muted">Reason: ${esc(x.reason)}</small>`:''}`}
function vFlReg(){const pid=flPid();const m=flMonth();const es=S.fuel.filter(x=>flIn(x,pid)&&mOf(x.date)===m&&x.status!=='cancelled').sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:(b.at||0)-(a.at||0));
  const tank=flTank(pid);const tot=k=>es.filter(x=>x.kind===k&&(k!=='slip'||x.status==='filled')).reduce((s,x)=>s+num(x.litres),0);const amt=es.filter(x=>x.kind!=='issue'&&(x.kind!=='slip'||x.status==='filled')).reduce((s,x)=>s+flAmt(x),0);
  const acts=(flCan.slip()?`<button class="btn primary" data-act="flFuel" data-kind="slip">${icon('doc')} Issue fuel slip</button>`:'')+(flCan.tank()?`<button class="btn" data-act="flFuel" data-kind="tankin">${icon('plus')} Fuel into site tank</button><button class="btn" data-act="flFuel" data-kind="issue">${icon('truck')} Issue from site tank</button><button class="btn" data-act="flOpen">${icon('box')} Opening fuel in tank</button>`:'');
  const bar=flSiteBar(`${flMonthBox()}<div class="fl-acts">${acts}<button class="btn" data-act="flRegXlsx">${icon('dl')} Excel</button></div>`);
  const tk=Object.entries(tank).filter(([,v])=>Math.abs(v)>0.001);
  const kp=`<div class="kpis">${flKpi('Filled at pumps',fq(Math.round(tot('slip')*100)/100)+' L',mLabel(m)+' · on slips')}${flKpi('Into site tank',fq(Math.round(tot('tankin')*100)/100)+' L','bought this month')}${flKpi('Issued from tank',fq(Math.round(tot('issue')*100)/100)+' L','to vehicles and machines')}${flKpi('Fuel cost',money0(amt),'slips filled + tank purchases')}${flKpi('Site tank now',tk.length?tk.map(([f,v])=>`${fq(Math.round(v*100)/100)} L`).join(' · '):'0 L',tk.length?tk.map(([f])=>f).join(' · '):'balance in tank / barrels')}</div>`;
  if(!es.length) return bar+kp+emptyBox('','No fuel recorded in '+mLabel(m),'Issue a fuel slip to a pump for a vehicle, or record fuel bought into the site tank and issued from it.',acts);
  return bar+kp+`<section class="card"><div class="tw"><table class="t"><thead><tr><th>Date</th><th>Entry</th>${pid?'':'<th>Site</th>'}<th>Vehicle / used for</th><th>Pump</th><th class="num">Litres</th><th class="num">Rate</th><th class="num">Amount</th><th class="num">Meter</th><th>By</th><th></th></tr></thead><tbody>
  ${es.map(x=>{const k=FL_KIND[x.kind];return `<tr><td class="nowrap">${fd(x.date)}</td><td>${flChip(k[0],k[1])}${x.kind==='slip'?`<small class="block">${esc(x.no||'')} · ${x.status==='filled'?'filled':'<b>not filled yet</b>'}</small>`:''}</td>${pid?'':`<td><small>${esc(flSite(x.projectId))}</small></td>`}
   <td>${flUse(x)}<small class="block muted">${esc(x.fuelType||'Diesel')}${x.driver?' · '+esc(x.driver):''}</small></td><td><small>${esc((flPump(x.pumpId)||{}).name||(x.kind==='issue'?'—':x.seller||'—'))}</small></td>
   <td class="num mono">${fq(x.kind==='slip'&&x.status!=='filled'?num(x.reqLitres):num(x.litres))}${x.kind==='slip'&&x.status!=='filled'?'<small class="block muted">asked</small>':''}</td><td class="num mono">${x.rate?money(x.rate):'—'}</td><td class="num mono">${x.kind==='issue'||x.kind==='slip'&&x.status!=='filled'?'—':money(flAmt(x))}</td><td class="num mono">${x.meter?fq(x.meter):'—'}</td><td><small>${esc(x.byName||'')}</small></td>
   <td class="nowrap">${x.kind==='slip'&&x.status==='issued'&&flCan.fill()?`<button class="btn sm" data-act="flFill" data-id="${x.id}">Filled</button>`:''}${flCan.fedit()?`<button class="icon-btn sm" data-act="flFuel" data-id="${x.id}" title="Edit" aria-label="Edit">${icon('edit')}</button><button class="icon-btn sm danger" data-act="flDel" data-col="fuel" data-id="${x.id}" title="Delete" aria-label="Delete">${icon('trash')}</button>`:''}</td></tr>`}).join('')}</tbody></table></div></section>`}
A.flRegXlsx=()=>{const pid=flPid(),m=flMonth();const rows=[['Date','Entry','Slip no.','Status','Site','Vehicle / used for','Fuel','Pump / seller','Litres asked','Litres','Rate','Amount','Meter','Driver','Pump bill no.','By','Used by (other vehicle)','Reason for issue']];
  for(const x of S.fuel.filter(x=>flIn(x,pid)&&mOf(x.date)===m).sort((a,b)=>a.date<b.date?-1:1)) rows.push([x.date,FL_KIND[x.kind][0],x.no||'',x.status||'',flSite(x.projectId),(flAsset(x.assetId)?flAName(flAsset(x.assetId)):x.use||''),x.fuelType||'Diesel',(flPump(x.pumpId)||{}).name||x.seller||'',x.reqLitres||'',x.litres||'',x.rate||'',x.kind==='issue'?'':flAmt(x),x.meter||'',x.driver||'',x.billNo||'',x.byName||'',x.useBy||'',x.reason||'']);
  saveXlsx('fuel-register-'+m+'.xlsx',[{name:'Fuel '+m,rows}])};

/* ---------- a fuel entry: slip / into tank / from tank ---------- */
function flNextNo(pid){const code=projCodeOnly(pid)||'HQ';const n=S.fuel.filter(x=>x.kind==='slip'&&x.projectId===pid).length+1;return `FS-${code}-${String(n).padStart(3,'0')}`}
A.flFuel=d=>{const x=d.id?S.fuel.find(y=>y.id===d.id):null;const kind=x?x.kind:d.kind;const pid=x?x.projectId:flPid();
  if(!x&&ui.role==='hq'&&!pid) return toast('Choose the site first (Site box at the top).','err');
  const ps=flPumpsFor(pid);openModal({type:'flFuel',id:x&&x.id,d:Object.assign({kind,projectId:pid,date:today(),pumpId:kind!=='issue'&&ps.length===1?ps[0].id:'',assetId:'',use:'',fuelType:'Diesel',reqLitres:'',full:false,litres:'',rate:'',amount:'',meter:'',driver:'',billNo:'',seller:'',note:'',status:kind==='slip'?'issued':''},x||{})})};
A.flUseKind=d=>{ui.modal.d.useOther=d.val==='other';if(d.val==='other') ui.modal.d.assetId='';else{ui.modal.d.use='';ui.modal.d.reason='';ui.modal.d.useBy=''}render()};
CH.flPickAsset=el=>{const d=ui.modal.d;d.assetId=el.value;const a=flAsset(el.value);if(a){if(a.fuelType&&FL_FUELS.includes(a.fuelType)) d.fuelType=a.fuelType;if(a.driver&&!d.driver) d.driver=a.driver}render()};
CH.flPickPump=el=>{const d=ui.modal.d;d.pumpId=el.value;const p=flPump(el.value);if(p&&!String(d.rate||'').trim()){const r=d.fuelType==='Petrol'?p.petrolRate:d.fuelType==='CNG'?p.cngRate:p.dieselRate;if(r) d.rate=String(r)}render()};
function mFlFuel(m,busy){const d=m.d;const k=d.kind;const pid=d.projectId;const assets=S.assets.filter(a=>flIn(a,pid)&&(a.status||'working')!=='off'&&flNeedsFuel(a));
  const aOpt=a=>`<option value="${a.id}" ${a.id===d.assetId?'selected':''}>${esc(flAName(a))} (${esc(a.type||(a.kind==='vehicle'?'vehicle':'machine'))}${a.fuelType?', '+esc(a.fuelType):''}${a.own==='hired'?', hired':''})</option>`;
  const aGrp=[['vehicle','Vehicles'],['infra','Machines / generators / infrastructure']].map(([kk,lab])=>{const l=assets.filter(a=>a.kind===kk);return l.length?`<optgroup label="${lab}">${l.map(aOpt).join('')}</optgroup>`:''}).join('');
  const other=d.useOther||(!d.assetId&&!!d.use);const filled=k==='slip'&&d.status==='filled';const amt=Math.round(num(d.litres)*num(d.rate)*100)/100;
  const title={slip:'Fuel slip to a pump',tankin:'Fuel bought into the site tank',issue:'Fuel issued from the site tank'}[k];
  const useBox=`<div class="f full"><label>${k==='slip'?'For vehicle / machine':'Issued to'}</label>${k!=='tankin'?seg('fluse',[['asset',k==='slip'?'Company vehicle / machine':'Vehicle / machine'],['other',k==='slip'?'Other vehicle / machine (personal, hired outside)':'Other use']],other?'other':'asset','flUseKind'):''}
     ${other?`<div class="fields" style="margin-top:6px">${field(k==='slip'?'Vehicle / equipment for which fuel is needed *':'Used for *','modal.d.use',d.use||'',`placeholder="${k==='slip'?'e.g. HP 66 B 1234, Activa scooter / DG set of contractor':'e.g. DG set at pump house, contractor mixer'}"`)}
       ${field(k==='slip'?'Owner / employee using it':'Taken by','modal.d.useBy',d.useBy||'','placeholder="e.g. Rajinder Singh, Site Engineer"')}
       <div class="f full"><label for="${fid('modal.d.reason')}">Reason for issue *</label><textarea class="inp" id="${fid('modal.d.reason')}" data-bind="modal.d.reason" rows="2" placeholder="${k==='slip'?'e.g. Personal vehicle used for official visit to Zone 3 and SDO office':'e.g. Power cut at pump house; contractor machine on our work'}">${esc(d.reason||'')}</textarea></div></div>`
       :`<select class="inp" id="fl-asset" data-act-change="flPickAsset" style="margin-top:6px"><option value="">— choose —</option>${aGrp}</select>${!assets.length?`<small class="muted">Add vehicles, and machines marked <b>Needs fuel</b>, under Vehicles / Infrastructure first, or choose ${k==='slip'?'Other vehicle / machine':'Other use'}.</small>`:''}`}</div>`;
  const pumpSel=`<select class="inp" id="fl-pump" data-act-change="flPickPump"><option value="">— choose pump —</option>${flPumpsFor(pid).map(p=>`<option value="${p.id}" ${p.id===d.pumpId?'selected':''}>${esc(p.name)}${p.city?' · '+esc(p.city):''}</option>`).join('')}</select>`;
  return wrap(`${icon(k==='slip'?'doc':'pin')} ${m.id?'Edit — ':''}${title}`,`${ui.role==='hq'?`<p class="small muted">Site: <b>${esc(flSite(pid))}</b></p>`:''}<div class="fields">
   ${field('Date','modal.d.date',d.date,'type="date"')}${flF('Fuel',flSel('modal.d.fuelType',FL_FUELS,d.fuelType||'Diesel'))}
   ${k!=='issue'?flF(k==='slip'?'Pump *':'Bought from pump',pumpSel+(k==='tankin'?`<input class="inp" style="margin-top:6px" id="${fid('modal.d.seller')}" data-bind="modal.d.seller" value="${esc(d.seller||'')}" placeholder="or another seller (cash)">`:'')+(flCan.pump()?`<button type="button" class="btn sm ghost" style="margin-top:6px;align-self:flex-start" data-act="flPump" data-back="1">${icon('plus','xs')} New pump</button>`:'')):''}
   ${k==='slip'?field('Slip no.','modal.d.no',d.no||flNextNo(pid),''):''}
   ${useBox}
   ${k==='slip'?`${flNum('Litres to fill','modal.d.reqLitres',d.reqLitres,'placeholder="leave blank for full tank"')}${field('Driver','modal.d.driver',d.driver,'')}
     ${flCan.fill()?`<label class="check full"><input type="checkbox" data-bind="modal.d.status" ${filled?'checked':''} data-act-change="flFilledNow"> Already filled — enter what the pump filled</label>`:''}`:''}
   ${k!=='slip'||filled?`${flNum('Litres *','modal.d.litres',d.litres,'data-rerender="1"')}${k!=='issue'?flNum('Rate per litre (₹)','modal.d.rate',d.rate,'data-rerender="1"'):''}${k!=='issue'?flF('Amount',`<div class="inp" style="background:#f4f7fb">${amt?money(amt):'—'}</div>`):''}`:''}
   ${(k!=='tankin')&&(k==='issue'||filled)?flNum('Meter reading','modal.d.meter',d.meter,'placeholder="km or hours"'):''}
   ${k!=='issue'&&(k==='tankin'||filled)?field('Pump bill / memo no.','modal.d.billNo',d.billNo,''):''}
   ${k==='issue'?field('Driver / taken by','modal.d.driver',d.driver,''):''}
   ${field('Note','modal.d.note',d.note,'','full')}</div>
   ${k==='slip'&&!filled?`<p class="small muted">${icon('mail','xs')} After saving, send the slip to the pump by email or WhatsApp from Fuel → Fuel slips. When the pump fills, click <b>Filled</b> and enter the litres, rate and meter.</p>`:''}`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="flSaveFuel" ${busy}>${icon('check')} Save</button>`,'wide')}
CH.flFilledNow=el=>{ui.modal.d.status=el.checked?'filled':'issued';render()};
A.flSaveFuel=async()=>{const m=ui.modal;const d=Object.assign({},m.d);const k=d.kind;delete d.useOther;delete d.full;
  if(!d.date) return toast('Enter the date.','err');
  if(k!=='issue'&&k==='slip'&&!d.pumpId) return toast('Choose the pump.','err');
  if(k==='tankin'&&!d.pumpId&&!String(d.seller||'').trim()) return toast('Choose the pump or type the seller.','err');
  if(k!=='tankin'&&!d.assetId&&String(d.use||'').trim()&&!String(d.reason||'').trim()) return toast('Write the reason for issuing fuel to this vehicle / machine.','err');
  if(k!=='tankin'&&!d.assetId&&!String(d.use||'').trim()) return toast(k==='slip'?'Choose the vehicle or machine.':'Choose the vehicle / machine or type what the fuel was used for.','err');
  if(d.assetId){d.use='';d.useBy='';d.reason=''}d.other=!d.assetId&&!!String(d.use||'').trim()&&k!=='tankin';if(k==='issue'){d.pumpId='';d.seller=''}if(k==='tankin'){d.assetId='';d.use=''}
  const needL=k!=='slip'||d.status==='filled';if(needL&&!(num(d.litres)>0)) return toast('Enter the litres.','err');
  if(k==='issue'){const t=flTank(d.projectId)[d.fuelType||'Diesel']||0;const was=m.id?num((S.fuel.find(x=>x.id===m.id)||{}).litres):0;if(num(d.litres)>t+was+0.001&&!m.overOk){m.overOk=true;return toast(`The site tank shows only ${fq(Math.round((t+was)*100)/100)} L of ${d.fuelType}. Click Save again to record it anyway.`,'err')}}
  for(const f of ['litres','rate','meter','reqLitres']) d[f]=String(d[f]??'').trim()===''?'':num(d[f]);
  d.amount=needL&&k!=='issue'?Math.round(num(d.litres)*num(d.rate)*100)/100:'';
  if(k==='slip'){d.no=String(d.no||'').trim()||flNextNo(d.projectId);if(d.status==='filled'&&!d.filledAt) d.filledAt=Date.now()}
  if(!m.id){d.by=ui.me.id;d.byName=ui.me.name}d.at=d.at||Date.now();
  const id=m.id||newId();if(await run(()=>setDoc('fuel',id,d),k==='slip'?(d.status==='filled'?'Fuel slip saved as filled':'Fuel slip '+d.no+' issued'):'Saved')){closeModal();if(k==='slip'&&d.status!=='filled'){ui.tab.flf='slips';render()}}};

/* ---------- fuel slips: send, fill, print, cancel ---------- */
function vFlSlips(){const pid=flPid();const st=ui.f.flSlipSt||'issued';const all=flSlips(pid);
  const list=all.filter(x=>st==='all'||(x.status||'issued')===st).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:(b.at||0)-(a.at||0)).slice(0,300);
  const bar=flSiteBar(`<div class="f"><label>Show</label>${seg('flSlipSt',[['issued',`Not filled yet (${all.filter(x=>x.status==='issued').length})`],['filled','Filled'],['cancelled','Cancelled'],['all','All']],st)}</div><div class="fl-acts">${flCan.slip()?`<button class="btn primary" data-act="flFuel" data-kind="slip">${icon('doc')} Issue fuel slip</button>`:''}</div>`);
  if(!list.length) return bar+emptyBox('',st==='issued'?'No slip waiting at a pump':'No fuel slips','A fuel slip tells the pump how much fuel to fill into which vehicle. Send it by email or WhatsApp; when filled, enter the litres and rate.','');
  return bar+`<section class="card"><div class="tw"><table class="t"><thead><tr><th>Slip</th>${pid?'':'<th>Site</th>'}<th>Vehicle / machine</th><th>Pump</th><th class="num">Litres</th><th class="num">Amount</th><th>Status</th><th>Send / print</th><th></th></tr></thead><tbody>
  ${list.map(x=>{const p=flPump(x.pumpId)||{};const f=x.status==='filled';return `<tr><td><b>${esc(x.no||'')}</b><small class="block muted">${fd(x.date)}</small></td>${pid?'':`<td><small>${esc(flSite(x.projectId))}</small></td>`}<td>${flUse(x)}<small class="block muted">${esc(x.fuelType||'Diesel')}${x.driver?' · '+esc(x.driver):''}</small></td><td><small>${esc(p.name||'—')}</small></td>
   <td class="num mono">${f?fq(x.litres):(x.reqLitres?fq(x.reqLitres)+'<small class="block muted">asked</small>':'Full tank')}</td><td class="num mono">${f?money(flAmt(x)):'—'}</td>
   <td>${f?flChip('Filled','green')+(x.billNo?`<small class="block muted">bill ${esc(x.billNo)}</small>`:''):x.status==='cancelled'?flChip('Cancelled','red'):flChip('At pump','amber')}${x.sentBy?`<small class="block muted">sent: ${esc(x.sentBy.join(', '))}</small>`:''}</td>
   <td class="nowrap">${x.status!=='cancelled'&&flCan.slip()?`<button class="icon-btn sm" data-act="flSlipMail" data-id="${x.id}" title="Email to pump" aria-label="Email to pump">${icon('mail')}</button><button class="icon-btn sm" data-act="flSlipWa" data-id="${x.id}" title="WhatsApp to pump" aria-label="WhatsApp to pump">${icon('chat')}</button>`:''}<button class="icon-btn sm" data-act="flSlipPrint" data-id="${x.id}" title="Print slip" aria-label="Print slip">${icon('print')}</button></td>
   <td class="nowrap">${x.status==='issued'?`${flCan.fill()?`<button class="btn sm primary" data-act="flFill" data-id="${x.id}">Filled</button>`:''}${flCan.slip()?`<button class="btn sm ghost" data-act="flSlipCancel" data-id="${x.id}">Cancel</button>`:''}`:''}</td></tr>`}).join('')}</tbody></table></div></section>`}
function flSlipText(x){const p=flPump(x.pumpId)||{};const a=flAsset(x.assetId);
  return `*FUEL SLIP ${x.no}*\n${company()}\nDate: ${fd(x.date)}\nSite: ${flSite(x.projectId)}\nTo: ${p.name||''}\nVehicle / machine: ${a?flAName(a)+(a.type?' ('+a.type+')':''):(x.use||'')+' (not a company vehicle)'}${!a&&x.useBy?'\nUsed by: '+x.useBy:''}${!a&&x.reason?'\nReason: '+x.reason:''}${a&&a.userName?'\nUsed by: '+flUserTxt(a):''}\nFuel: ${x.fuelType||'Diesel'}\nQuantity: ${x.reqLitres?fq(x.reqLitres)+' litres':'Full tank'}${x.driver?'\nDriver: '+x.driver:''}${x.note?'\nNote: '+x.note:''}\nIssued by: ${x.byName||''}\n\nPlease fill and mention the slip no. on your bill.`}
function flSlipHtml(x){const p=flPump(x.pumpId)||{};const a=flAsset(x.assetId);const row=(k,v)=>`<tr><td style="padding:6px 10px;border:1px solid #ccd;color:#456;width:38%">${k}</td><td style="padding:6px 10px;border:1px solid #ccd"><b>${v}</b></td></tr>`;
  return `<div style="font-family:Cambria,Georgia,serif;max-width:560px;border:2px solid #234;padding:16px;margin:10px auto"><div style="display:flex;justify-content:space-between;align-items:center"><div><div style="font-size:20px;font-weight:700">${esc(company())}</div><div style="color:#456">${esc(flSite(x.projectId))}</div></div><div style="text-align:right"><div style="font-size:18px;font-weight:700;letter-spacing:1px">FUEL SLIP</div><div>${esc(x.no||'')}</div></div></div>
  <table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:14px">${row('Date',fd(x.date))}${row('To (pump)',esc(p.name||'')+(p.city?', '+esc(p.city):''))}${row('Vehicle / machine',a?esc(flAName(a))+(a.type?' ('+esc(a.type)+')':''):esc(x.use||'')+' <small>(not a company vehicle)</small>')}${!a&&x.useBy?row('Used by',esc(x.useBy)):''}${!a&&x.reason?row('Reason for issue',esc(x.reason)):''}${a&&a.userName?row('Used by',esc(flUserTxt(a))):''}${row('Fuel',esc(x.fuelType||'Diesel'))}${row('Quantity',x.status==='filled'?fq(x.litres)+' litres (filled)':x.reqLitres?fq(x.reqLitres)+' litres':'Full tank')}${x.driver?row('Driver',esc(x.driver)):''}${x.note?row('Note',esc(x.note)):''}${x.status==='filled'?row('Rate / amount',money(x.rate)+' / '+money(flAmt(x))):''}</table>
  <p style="font-size:12px;color:#456">Please fill only as written above and mention the slip no. on your bill. Issued by ${esc(x.byName||'')}.</p><div style="display:flex;justify-content:space-between;margin-top:30px;font-size:13px"><span>Driver's signature</span><span>Pump's signature</span><span>Issued by</span></div></div>`}
A.flSlipPrint=d=>{const x=S.fuel.find(y=>y.id===d.id);if(x) printHtml('Fuel slip '+(x.no||''),flSlipHtml(x))};
A.flSlipWa=async d=>{const x=S.fuel.find(y=>y.id===d.id);const p=x&&flPump(x.pumpId);if(!p) return toast('Choose the pump on the slip first.','err');const ph=p.whatsapp||p.phone;if(!ph) return toast('This pump has no phone / WhatsApp number. Add it under Fuel → Pumps.','err');
  window.open(waLink(ph,flSlipText(x)),'_blank');try{await updDoc('fuel',x.id,{sentBy:[...new Set([...(x.sentBy||[]),'WhatsApp'])],sentAt:Date.now()})}catch(e){}};
A.flSlipMail=async d=>{const x=S.fuel.find(y=>y.id===d.id);const p=x&&flPump(x.pumpId);if(!p) return toast('Choose the pump on the slip first.','err');if(!p.email) return toast('This pump has no email address. Add it under Fuel → Pumps.','err');
  if(await run(()=>api('/api/fleet/mail',{pump:p.id,subject:`Fuel slip ${x.no} — ${company()} — ${flSite(x.projectId)}`,html:flSlipHtml(x),text:flSlipText(x).replace(/\*/g,'')}),'Fuel slip emailed to '+p.email)){try{await updDoc('fuel',x.id,{sentBy:[...new Set([...(x.sentBy||[]),'Email'])],sentAt:Date.now()})}catch(e){}}};
A.flSlipCancel=d=>confirmBox({title:'Cancel this fuel slip?',body:'Tell the pump not to fill against it.',yes:'Cancel slip',danger:true,onYes:async()=>{await run(()=>updDoc('fuel',d.id,{status:'cancelled',cancelledAt:Date.now()}),'Slip cancelled')}});
A.flFill=d=>{const x=S.fuel.find(y=>y.id===d.id);if(!x) return;const p=flPump(x.pumpId)||{};const r=x.rate||(x.fuelType==='Petrol'?p.petrolRate:x.fuelType==='CNG'?p.cngRate:p.dieselRate)||'';
  openModal({type:'flFill',id:x.id,d:{date:x.date,litres:x.reqLitres||'',rate:r?String(r):'',meter:'',billNo:''}})};
function mFlFill(m,busy){const x=S.fuel.find(y=>y.id===m.id);const d=m.d;const amt=Math.round(num(d.litres)*num(d.rate)*100)/100;const a=flAsset(x.assetId);
  return wrap(`${icon('check')} Slip ${esc(x.no||'')} filled`,`<p class="small muted">${esc((flPump(x.pumpId)||{}).name||'')} · ${a?esc(flAName(a)):esc(x.use||'')} · ${x.reqLitres?fq(x.reqLitres)+' L asked':'full tank'}</p><div class="fields">
   ${field('Date filled','modal.d.date',d.date,'type="date"')}${flNum('Litres filled *','modal.d.litres',d.litres,'data-rerender="1"')}${flNum('Rate per litre (₹) *','modal.d.rate',d.rate,'data-rerender="1"')}${flF('Amount',`<div class="inp" style="background:#f4f7fb">${amt?money(amt):'—'}</div>`)}
   ${flNum('Meter reading','modal.d.meter',d.meter,'placeholder="km or hours"')}${field('Pump bill / memo no.','modal.d.billNo',d.billNo,'')}</div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="flSaveFill" ${busy}>${icon('check')} Save</button>`)}
A.flSaveFill=async()=>{const m=ui.modal,d=m.d;if(!(num(d.litres)>0)) return toast('Enter the litres filled.','err');if(!(num(d.rate)>0)) return toast('Enter the rate per litre.','err');
  const patch={status:'filled',date:d.date,litres:num(d.litres),rate:num(d.rate),amount:Math.round(num(d.litres)*num(d.rate)*100)/100,meter:String(d.meter??'').trim()===''?'':num(d.meter),billNo:String(d.billNo||'').trim(),filledAt:Date.now(),filledBy:ui.me.name};
  if(await run(()=>updDoc('fuel',m.id,patch),'Slip marked filled')) closeModal()};

/* ---------- pumps ---------- */
function vFlPumps(){const pid=flPid();const ps=flPumpsFor(pid).concat(ui.role==='hq'&&!pid?S.pumps.filter(p=>p.active===false):[]);
  const bar=flSiteBar(`<div class="fl-acts">${flCan.pump()?`<button class="btn primary" data-act="flPump">${icon('plus')} Add pump</button>`:''}${flCan.pay()?`<button class="btn" data-act="flPay" data-to="pump">${icon('check')} Record payment</button>`:''}</div>`);
  if(!ps.length) return bar+emptyBox('','No fuel pumps yet','Add the pumps that fill your vehicles, with their phone, WhatsApp and email so fuel slips can be sent to them.',flCan.pump()?`<button class="btn primary" data-act="flPump">${icon('plus')} Add pump</button>`:'');
  const m=today().slice(0,7);
  return bar+`<section class="card"><div class="tw"><table class="t"><thead><tr><th>Pump</th><th>Contact</th><th>Sites</th><th class="num">Diesel / petrol rate</th><th class="num">This month</th><th class="num">Balance due</th><th></th></tr></thead><tbody>
  ${ps.map(p=>{const s=flPumpStmt(p,m,pid);const bal=flPumpBal(p,pid);return `<tr${p.active===false?' class="muted"':''}><td><b>${esc(p.name)}</b>${p.active===false?' '+flChip('Inactive',''):''}<small class="block muted">${esc([p.company,p.city].filter(Boolean).join(' · '))}${p.gstin?' · GSTIN '+esc(p.gstin):''}</small></td>
   <td><small>${esc(p.contact||'')}${p.phone?'<br>'+esc(p.phone):''}${p.whatsapp&&p.whatsapp!==p.phone?'<br>WA '+esc(p.whatsapp):''}${p.email?'<br>'+esc(p.email):''}</small></td><td><small>${(p.projectIds||[]).length?(p.projectIds||[]).map(x=>esc(projCode(x))).join(', '):'All sites'}</small></td>
   <td class="num mono">${p.dieselRate?money(p.dieselRate):'—'} / ${p.petrolRate?money(p.petrolRate):'—'}</td><td class="num mono">${fq(Math.round(s.lit*100)/100)} L<small class="block muted">${money0(s.dr)}</small></td><td class="num mono"><b>${money(bal)}</b></td>
   <td class="nowrap"><button class="btn sm ghost" data-act="flLedgerOf" data-id="${p.id}">Ledger</button>${flCan.pay()?`<button class="btn sm ghost" data-act="flPay" data-to="pump" data-id="${p.id}">Pay</button>`:''}${ui.role==='hq'&&can('fleet_edit')||isAdm()?`<button class="icon-btn sm" data-act="flPump" data-id="${p.id}" title="Edit" aria-label="Edit">${icon('edit')}</button><button class="icon-btn sm danger" data-act="flDel" data-col="pumps" data-id="${p.id}" title="Remove" aria-label="Remove">${icon('trash')}</button>`:''}</td></tr>`}).join('')}</tbody></table></div></section>`}
A.flPump=d=>{const p=d.id?flPump(d.id):null;const back=d.back&&ui.modal?ui.modal:null;
  openModal({type:'flPumpM',id:p&&p.id,back,d:Object.assign({name:'',company:'',contact:'',phone:'',whatsapp:'',email:'',gstin:'',city:'',address:'',dieselRate:'',petrolRate:'',cngRate:'',creditDays:'',openBal:'',openDate:'',projectIds:ui.role==='site'?[siteProject()]:(flPid()?[flPid()]:[]),active:true},p||{})})};
CH.flPumpSite=el=>{const d=ui.modal.d;const s=new Set(d.projectIds||[]);el.checked?s.add(el.value):s.delete(el.value);d.projectIds=[...s];render()};
function mFlPump(m,busy){const d=m.d;const hq=ui.role==='hq';
  return wrap(`${icon('pin')} ${m.id?'Edit':'Add'} fuel pump`,`<div class="fields">${field('Pump name *','modal.d.name',d.name,'placeholder="e.g. Gupta Filling Station (IOCL)"')}${field('Company / brand','modal.d.company',d.company,'placeholder="IOCL, BPCL, HPCL, private"')}
   ${field('Contact person','modal.d.contact',d.contact,'')}${field('Phone','modal.d.phone',d.phone,'inputmode="tel"')}${field('WhatsApp (if different)','modal.d.whatsapp',d.whatsapp,'inputmode="tel"')}${field('Email (for fuel slips)','modal.d.email',d.email,'type="email" placeholder="you can put two, separated by comma"')}
   ${field('GSTIN','modal.d.gstin',d.gstin,'style="text-transform:uppercase"')}${field('City / place','modal.d.city',d.city,'')}${field('Address','modal.d.address',d.address,'','full')}
   ${flNum('Diesel rate (₹/L)','modal.d.dieselRate',d.dieselRate)}${flNum('Petrol rate (₹/L)','modal.d.petrolRate',d.petrolRate)}${flNum('CNG rate (₹/kg)','modal.d.cngRate',d.cngRate)}${flNum('Credit days','modal.d.creditDays',d.creditDays)}
   ${hq?`${flNum('Opening balance due (₹)','modal.d.openBal',d.openBal,'placeholder="amount owed to the pump before starting"')}${field('Balance as on','modal.d.openDate',d.openDate,'type="date"')}
   <div class="f full"><label>Serves sites <span class="muted">(none ticked = all sites)</span></label><div class="fl-sites">${S.projects.filter(p=>p.active!==false).map(p=>`<label class="check"><input type="checkbox" value="${p.id}" data-act-change="flPumpSite" ${(d.projectIds||[]).includes(p.id)?'checked':''}> ${esc(projLabel(p.id))}</label>`).join('')}</div></div>
   <label class="check full"><input type="checkbox" data-bind="modal.d.active" ${d.active!==false?'checked':''}> Active</label>`:''}</div>`,
   `<button class="btn" data-act="${m.back?'flPumpBack':'closeModal'}">Cancel</button><button class="btn primary" data-act="flSavePump" ${busy}>${icon('check')} Save pump</button>`,'wide')}
A.flPumpBack=()=>{const b=ui.modal&&ui.modal.back;if(b){ui.modal=b;render()}else closeModal()};
A.flSavePump=async()=>{const m=ui.modal,d=Object.assign({},m.d);d.name=String(d.name||'').trim();if(!d.name) return toast('Enter the pump name.','err');
  d.gstin=String(d.gstin||'').trim().toUpperCase();d.email=String(d.email||'').trim();for(const k of ['dieselRate','petrolRate','cngRate','creditDays','openBal']) d[k]=String(d[k]??'').trim()===''?'':num(d[k]);
  if(ui.role==='site'){d.projectIds=[siteProject()];delete d.openBal;delete d.openDate}d.at=Date.now();const id=m.id||newId();const back=m.back;
  if(await run(()=>setDoc('pumps',id,d),'Pump saved')){if(back){ui.modal=back;if(back.type==='flFuel'){back.d.pumpId=id;const r=back.d.fuelType==='Petrol'?d.petrolRate:d.dieselRate;if(r&&!back.d.rate) back.d.rate=String(r)}render()}else closeModal()}};

/* ---------- payments (pump or hire rent) ---------- */
A.flPay=d=>{const to=d.to;const a=to==='asset'&&d.id?flAsset(d.id):null;
  openModal({type:'flPayM',d:{to,pumpId:to==='pump'?(d.id||''):'',assetId:a?a.id:'',projectId:a?a.projectId:flPid(),date:today(),amount:d.amt||'',tds:'',mode:'NEFT',ref:'',month:d.month||flMonth(),note:''}})};
A.flPayMode=d=>{ui.modal.d.mode=d.val;render()};
function mFlPay(m,busy){const d=m.d;const pump=d.to==='pump';const pid=flPid();
  const who=pump?flF('Pump *',flSel('modal.d.pumpId',flPumpsFor(pid).map(p=>({v:p.id,l:p.name})),d.pumpId,'— choose —','data-rerender="1"'))
    :flF('Hired vehicle / machine / rented premises *',flSel('modal.d.assetId',flHired(pid).concat(flRented(pid)).filter(a=>(a.status||'working')!=='off'||a.id===d.assetId||flRentBalNow(a)>0.5).map(a=>({v:a.id,l:(a.kind==='accom'?'🏠 ':'')+flAName(a)+' — '+(a.ownerName||'')})),d.assetId,'— choose —','data-rerender="1"'));
  const due=pump&&d.pumpId?flPumpBal(flPump(d.pumpId),pid):(!pump&&d.assetId?((flRentLedger(flAsset(d.assetId),today().slice(0,7)).slice(-1)[0]||{}).close||0):null);
  return wrap(`${icon('check')} ${pump?'Payment to fuel pump':(d.assetId&&(flAsset(d.assetId)||{}).kind==='accom'?'Rent payment — premises':'Hire rent payment')}`,`<div class="fields">${who}${due!=null?flF('Balance due now',`<div class="inp" style="background:#f4f7fb"><b>${money(due)}</b></div>`):''}
   ${field('Date paid','modal.d.date',d.date,'type="date"')}${flNum('Amount paid (₹) *','modal.d.amount',d.amount)}${flNum('TDS deducted (₹)','modal.d.tds',d.tds,'placeholder="if any"')}
   ${!pump?flF('For month',`<input class="inp" type="month" id="${fid('modal.d.month')}" data-bind="modal.d.month" value="${esc(d.month||'')}">`):''}
   <div class="f full"><label>Paid by</label>${seg('flpm',FL_PAY,d.mode,'flPayMode')}</div>${d.mode!=='Cash'?field(d.mode==='Cheque'?'Cheque no.':'UTR / reference no.','modal.d.ref',d.ref,''):''}${field('Note','modal.d.note',d.note,'','full')}</div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="flSavePay" ${busy}>${icon('check')} Save payment</button>`)}
A.flSavePay=async()=>{const m=ui.modal,d=Object.assign({},m.d);const pump=d.to==='pump';
  if(pump&&!d.pumpId) return toast('Choose the pump.','err');if(!pump&&!d.assetId) return toast('Choose what the rent is for.','err');if(!(num(d.amount)>0)) return toast('Enter the amount paid.','err');
  if(!pump){const a=flAsset(d.assetId);d.projectId=a?a.projectId||'':''}else if(ui.role==='site') d.projectId=siteProject();
  d.amount=num(d.amount);d.tds=String(d.tds??'').trim()===''?'':num(d.tds);if(d.mode==='Cash') d.ref='';if(pump){d.assetId='';delete d.month}else d.pumpId='';
  d.by=ui.me.id;d.byName=ui.me.name;d.at=Date.now();if(await run(()=>setDoc('fleetpay',newId(),d),'Payment saved')) closeModal()};

/* ---------- pump ledger & monthly bill ---------- */
A.flLedgerOf=d=>{ui.f.flPumpL=d.id;ui.tab.flf='ledger';render()};
function vFlLedger(){const pid=flPid();const ps=flPumpsFor(pid);const p=flPump(ui.f.flPumpL)||ps[0];const m=flMonth();
  const bar=flSiteBar(`<div class="f" style="min-width:240px"><label for="f-f-flPumpL">Pump</label><select class="inp" id="f-f-flPumpL" data-bind="f.flPumpL">${selOpts(ps.map(x=>({v:x.id,l:x.name})),p?p.id:'')}</select></div>${flMonthBox()}
    <div class="fl-acts">${p?`<button class="btn primary" data-act="flPumpBill">${icon('print')} Monthly bill / statement</button>${flCan.pay()?`<button class="btn" data-act="flPay" data-to="pump" data-id="${p.id}">${icon('check')} Record payment</button>`:''}<button class="btn" data-act="flPumpXlsx">${icon('dl')} Excel</button>`:''}</div>`);
  if(!p) return bar+emptyBox('','No fuel pumps yet','Add pumps under Fuel → Pumps.','');
  const s=flPumpStmt(p,m,pid);const bill=S.fleetbills.find(b=>b.kind==='pump'&&b.pumpId===p.id&&b.month===m&&(b.projectId||'')===(pid||''));
  const rows=s.md.map(x=>({d:x.date,t:x.kind==='slip'?`Slip ${esc(x.no||'')} · ${flUse(x)}${x.billNo?' · bill '+esc(x.billNo):''}`:`Into site tank${x.billNo?' · bill '+esc(x.billNo):''}`,site:x.projectId,l:num(x.litres),r:x.rate,dr:flAmt(x),cr:0}))
    .concat(s.mp.map(x=>({d:x.date,t:`Payment · ${esc(x.mode||'')}${x.ref?' '+esc(x.ref):''}${num(x.tds)?' · TDS '+money(x.tds):''}${x.note?' · '+esc(x.note):''}`,site:x.projectId,dr:0,cr:num(x.amount)+num(x.tds),pay:x}))).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
  let bal=s.ob;
  return bar+`<div class="kpis">${flKpi('Opening balance',money(s.ob),'due on 1 '+mLabel(m))}${flKpi('Fuel this month',money(s.dr),fq(Math.round(s.lit*100)/100)+' litres')}${flKpi('Paid this month',money(s.cr),s.mp.length+' payment'+(s.mp.length===1?'':'s'))}${flKpi('Closing balance',money(s.cb),'due at month end')}</div>
  ${bill?`<div class="notice">${icon('check')}<span>Pump's bill for ${mLabel(m)} recorded: <b>${esc(bill.billNo||'')}</b> ${money(bill.amount)} ${Math.abs(num(bill.amount)-s.dr)>1?`<b style="color:#b3261e">— differs from the slips by ${money(num(bill.amount)-s.dr)}</b>`:'— matches the slips'}.</span></div>`:''}
  <section class="card"><div class="tw"><table class="t"><thead><tr><th>Date</th><th>Particulars</th>${pid?'':'<th>Site</th>'}<th class="num">Litres</th><th class="num">Rate</th><th class="num">Debit (fuel)</th><th class="num">Credit (paid)</th><th class="num">Balance</th><th></th></tr></thead><tbody>
   <tr><td></td><td><b>Opening balance</b></td>${pid?'':'<td></td>'}<td></td><td></td><td></td><td></td><td class="num mono"><b>${money(s.ob)}</b></td><td></td></tr>
   ${rows.map(r=>{bal+=r.dr-r.cr;return `<tr><td class="nowrap">${fd(r.d)}</td><td><small>${r.t}</small></td>${pid?'':`<td><small>${esc(projCode(r.site)||'HQ')}</small></td>`}<td class="num mono">${r.l?fq(r.l):''}</td><td class="num mono">${r.r?money(r.r):''}</td><td class="num mono">${r.dr?money(r.dr):''}</td><td class="num mono">${r.cr?money(r.cr):''}</td><td class="num mono">${money(bal)}</td><td>${r.pay&&flCan.pay()?`<button class="icon-btn sm danger" data-act="flDel" data-col="fleetpay" data-id="${r.pay.id}" title="Delete payment" aria-label="Delete payment">${icon('trash')}</button>`:''}</td></tr>`}).join('')}</tbody>
   <tfoot><tr><th></th><th>Total ${mLabel(m)}</th>${pid?'':'<th></th>'}<th class="num">${fq(Math.round(s.lit*100)/100)}</th><th></th><th class="num">${money(s.dr)}</th><th class="num">${money(s.cr)}</th><th class="num">${money(s.cb)}</th><th></th></tr></tfoot></table></div>
   ${flCan.pay()?`<div class="card-b"><button class="btn sm" data-act="flBillRec" data-kind="pump" data-id="${p.id}">${icon('doc','xs')} ${bill?'Change':'Record'} the pump's bill for ${mLabel(m)}</button></div>`:''}</section>`}
function flPumpBillHtml(p,m,pid){const s=flPumpStmt(p,m,pid);const td='padding:5px 7px;border:1px solid #bbc;font-size:12px';
  return `<div style="font-family:Cambria,Georgia,serif;padding:6px"><div style="display:flex;justify-content:space-between"><div><div style="font-size:20px;font-weight:700">${esc(company())}</div><div style="color:#456">${esc(pid?flSite(pid):'All sites')}</div></div><div style="text-align:right"><div style="font-size:17px;font-weight:700">FUEL STATEMENT — ${esc(mLabel(m))}</div><div>${esc(p.name)}${p.gstin?' · GSTIN '+esc(p.gstin):''}</div><div style="color:#456">${esc([p.address,p.city].filter(Boolean).join(', '))}</div></div></div>
  <table style="width:100%;border-collapse:collapse;margin-top:12px"><thead><tr style="background:#eef2f7">${['#','Date','Slip / bill no.','Site','Vehicle / machine','Fuel','Litres','Rate','Amount'].map(h=>`<th style="${td};text-align:left">${h}</th>`).join('')}</tr></thead><tbody>
  ${s.md.map((x,i)=>`<tr><td style="${td}">${i+1}</td><td style="${td}">${fd(x.date)}</td><td style="${td}">${esc(x.kind==='slip'?x.no||'':'Tank')}${x.billNo?' / '+esc(x.billNo):''}</td><td style="${td}">${esc(projCodeOnly(x.projectId)||'HQ')}</td><td style="${td}">${x.kind==='slip'?flUse(x):'Site tank'}</td><td style="${td}">${esc(x.fuelType||'Diesel')}</td><td style="${td};text-align:right">${fq(x.litres)}</td><td style="${td};text-align:right">${money(x.rate)}</td><td style="${td};text-align:right">${money(flAmt(x))}</td></tr>`).join('')||`<tr><td style="${td}" colspan="9">No fuel this month.</td></tr>`}
  <tr><td style="${td}" colspan="6"><b>Total</b></td><td style="${td};text-align:right"><b>${fq(Math.round(s.lit*100)/100)}</b></td><td style="${td}"></td><td style="${td};text-align:right"><b>${money(s.dr)}</b></td></tr></tbody></table>
  <table style="margin:12px 0 0 auto;border-collapse:collapse;min-width:300px">${[['Opening balance',s.ob],['Fuel this month',s.dr],['Paid this month',-s.cr],['Balance due',s.cb]].map(([k,v],i)=>`<tr><td style="${td}">${i===3?'<b>'+k+'</b>':k}</td><td style="${td};text-align:right">${i===3?'<b>'+money(v)+'</b>':money(v)}</td></tr>`).join('')}</table>
  ${s.mp.length?`<p style="font-size:12px">Payments: ${s.mp.map(x=>`${fd(x.date)} ${money(num(x.amount)+num(x.tds))} (${esc(x.mode||'')}${x.ref?' '+esc(x.ref):''})`).join('; ')}</p>`:''}<div style="display:flex;justify-content:space-between;margin-top:40px;font-size:13px"><span>Prepared by</span><span>Checked by</span><span>Approved by</span></div></div>`}
A.flPumpBill=()=>{const pid=flPid();const p=flPump(ui.f.flPumpL)||flPumpsFor(pid)[0];if(p) printHtml('Fuel statement '+p.name+' '+flMonth(),flPumpBillHtml(p,flMonth(),pid))};
A.flPumpXlsx=()=>{const pid=flPid();const p=flPump(ui.f.flPumpL)||flPumpsFor(pid)[0];if(!p) return;const m=flMonth();const s=flPumpStmt(p,m,pid);
  const rows=[[p.name+' — '+mLabel(m)],[],['Date','Particulars','Site','Litres','Rate','Debit (fuel)','Credit (paid)'],['','Opening balance','','','',s.ob,'']];
  for(const x of s.md) rows.push([x.date,x.kind==='slip'?'Slip '+(x.no||'')+' · '+(flAsset(x.assetId)?flAName(flAsset(x.assetId)):x.use||''):'Into site tank',projCodeOnly(x.projectId)||'HQ',x.litres,x.rate,flAmt(x),'']);
  for(const x of s.mp) rows.push([x.date,'Payment '+(x.mode||'')+' '+(x.ref||''),projCodeOnly(x.projectId)||'HQ','','','',num(x.amount)+num(x.tds)]);
  rows.push([],['','Closing balance','','','',s.cb,'']);saveXlsx('pump-ledger-'+slug(p.name)+'-'+m+'.xlsx',[{name:'Ledger',rows}])};

/* ---------- hire rent: ledger and monthly bills ---------- */
function vFlRent(){const pid=flPid();const m=flMonth();const hs=flHired(pid).filter(a=>a.hireFrom&&mOf(a.hireFrom)<=m);
  const bar=flSiteBar(`${flMonthBox()}<div class="fl-acts">${flCan.pay()?`<button class="btn" data-act="flPay" data-to="asset">${icon('check')} Record rent payment</button>`:''}<button class="btn" data-act="flRentXlsx">${icon('dl')} Excel</button></div>`);
  if(!hs.length) return bar+emptyBox('','No hired vehicles or machines in '+mLabel(m),'Hired vehicles and infrastructure, with date of hire and monthly rent, appear here month by month with their bills and payments.','');
  const L=hs.map(a=>({a,r:flRentLedger(a,m).slice(-1)[0]||{days:0,due:0,paid:0,open:0,close:0}}));const t=k=>L.reduce((s,x)=>s+num(x.r[k]),0);
  return bar+`<div class="kpis">${flKpi('Rent bills '+mLabel(m),money0(t('due')),hs.length+' on hire')}${flKpi('Paid in '+mLabel(m),money0(t('paid')),'')}${flKpi('Balance due',money0(t('close')),'at month end, all months')}</div>
  <section class="card"><div class="tw"><table class="t"><thead><tr><th>Vehicle / machine</th>${pid?'':'<th>Site</th>'}<th>Owner</th><th class="num">Rent / month</th><th class="num">Days</th><th class="num">Opening due</th><th class="num">Bill ${esc(mLabel(m))}</th><th class="num">Paid</th><th class="num">Balance</th><th></th></tr></thead><tbody>
  ${L.map(({a,r})=>{const b=flRentBill(a,m);return `<tr><td><b>${esc(flAName(a))}</b><small class="block muted">${esc(a.type||'')} · ${a.kind==='vehicle'?'vehicle':'infrastructure'}${a.hireTo?' · off hire '+fd(a.hireTo):''}</small></td>${pid?'':`<td><small>${esc(flSite(a.projectId))}</small></td>`}<td><small>${esc(a.ownerName||'')}${a.ownerPhone?'<br>'+esc(a.ownerPhone):''}</small></td>
   <td class="num mono">${money0(a.rent)}</td><td class="num">${r.days}/${dim(m)}</td><td class="num mono">${money(r.open)}</td><td class="num mono">${money(r.due)}${b?`<small class="block muted">bill ${esc(b.no||'')}${num(b.deduct)?' · less '+money(b.deduct):''}</small>`:'<small class="block muted">worked out</small>'}</td><td class="num mono">${money(r.paid)}</td><td class="num mono"><b>${money(r.close)}</b></td>
   <td class="nowrap"><button class="btn sm ${b?'ghost':'primary'}" data-act="flRentBillM" data-id="${a.id}">${b?'Bill':'Make bill'}</button>${flCan.pay()?`<button class="btn sm ghost" data-act="flPay" data-to="asset" data-id="${a.id}" data-amt="${Math.max(0,Math.round(r.close))||''}">Pay</button>`:''}<button class="btn sm ghost" data-act="flRentStmt" data-id="${a.id}">Ledger</button></td></tr>`}).join('')}</tbody></table></div></section>`}
A.flRentBillM=d=>{const a=flAsset(d.id);const m=flMonth();const b=flRentBill(a,m);const days=flHireDays(a,m);
  openModal({type:'flRentBill',id:a.id,d:Object.assign({month:m,days:String(days),idle:'',deduct:'',deductNote:'',extra:'',extraNote:'',no:b?b.no:`RB-${projCodeOnly(a.projectId)||'HQ'}-${m.replace('-','')}-${S.fleetbills.filter(x=>x.kind==='rent'&&x.month===m).length+1}`,ownerBill:''},b||{},{days:b?String(b.days):String(days)})})};
function flRentCalc(a,d){const m=d.month;const dm=dim(m);const days=Math.max(0,num(d.days)-num(d.idle));const gross=Math.round(num(a.rent)*days/dm*100)/100;return {dm,days,gross,net:Math.round((gross-num(d.deduct)+num(d.extra))*100)/100}}
function mFlRentBill(m,busy){const a=flAsset(m.id);const d=m.d;const c=flRentCalc(a,d);const may=flCan.pay();
  return wrap(`${icon('doc')} Hire rent bill — ${esc(flAName(a))} — ${esc(mLabel(d.month))}`,`<p class="small muted">${esc(a.ownerName||'')} · ${money0(a.rent)} a month · hired from ${fd(a.hireFrom)}${a.hireTo?' to '+fd(a.hireTo):''} · fuel paid by ${a.fuelBy==='owner'?'owner':'company'}</p><div class="fields">
   ${field('Bill no.','modal.d.no',d.no,may?'':'disabled')}${field("Owner's bill no. (if any)",'modal.d.ownerBill',d.ownerBill,may?'':'disabled')}
   ${flNum(`Days on hire (of ${c.dm})`,'modal.d.days',d.days,'data-rerender="1" '+(may?'':'disabled'))}${flNum('Idle / breakdown days not paid','modal.d.idle',d.idle,'data-rerender="1" '+(may?'':'disabled'))}
   ${flNum('Deduction (₹)','modal.d.deduct',d.deduct,'data-rerender="1" '+(may?'':'disabled'))}${field('Reason for deduction','modal.d.deductNote',d.deductNote,'placeholder="e.g. fuel given by company, shortage of hours" '+(may?'':'disabled'))}
   ${flNum('Extra (₹)','modal.d.extra',d.extra,'data-rerender="1" '+(may?'':'disabled'))}${field('Reason for extra','modal.d.extraNote',d.extraNote,'placeholder="e.g. night shift, shifting charges" '+(may?'':'disabled'))}</div>
   <table class="t" style="max-width:420px;margin-left:auto"><tbody><tr><td>Rent for ${fq(c.days)} days (${money0(a.rent)} × ${fq(c.days)}/${c.dm})</td><td class="num mono">${money(c.gross)}</td></tr>${num(d.deduct)?`<tr><td>Less deduction</td><td class="num mono">− ${money(d.deduct)}</td></tr>`:''}${num(d.extra)?`<tr><td>Add extra</td><td class="num mono">${money(d.extra)}</td></tr>`:''}<tr><th>Net bill</th><th class="num">${money(c.net)}</th></tr></tbody></table>`,
   `<button class="btn" data-act="closeModal">Close</button><button class="btn" data-act="flRentPrint">${icon('print')} Print</button>${may?`<button class="btn primary" data-act="flSaveRentBill" ${busy}>${icon('check')} Save bill</button>`:''}`,'wide')}
A.flSaveRentBill=async()=>{const m=ui.modal,a=flAsset(m.id),d=m.d;const c=flRentCalc(a,d);if(num(d.days)>c.dm) return toast('Days cannot be more than the days in the month.','err');if(num(d.idle)>num(d.days)) return toast('Idle days are more than the days on hire.','err');
  const doc={kind:'rent',assetId:a.id,projectId:a.projectId||'',month:d.month,no:String(d.no||'').trim(),ownerBill:String(d.ownerBill||'').trim(),days:num(d.days),idle:num(d.idle)||'',deduct:num(d.deduct)||'',deductNote:d.deductNote||'',extra:num(d.extra)||'',extraNote:d.extraNote||'',rent:num(a.rent),amount:c.net,by:ui.me.id,byName:ui.me.name,at:Date.now()};
  if(await run(()=>setDoc('fleetbills','rent-'+a.id+'-'+d.month,doc),'Rent bill saved')) closeModal()};
function flRentBillHtml(a,d){const c=flRentCalc(a,d);const td='padding:6px 9px;border:1px solid #bbc;font-size:13px';
  return `<div style="font-family:Cambria,Georgia,serif;max-width:720px;margin:auto;padding:8px"><div style="display:flex;justify-content:space-between"><div><div style="font-size:20px;font-weight:700">${esc(company())}</div><div style="color:#456">${esc(flSite(a.projectId))}</div></div><div style="text-align:right"><div style="font-size:17px;font-weight:700">${a.kind==='accom'?'RENT BILL':'HIRE RENT BILL'}</div><div>No. ${esc(d.no||'')}</div><div>${esc(mLabel(d.month))}</div></div></div>
  <table style="width:100%;border-collapse:collapse;margin-top:14px">${[['Hired from',esc(a.ownerName||'')+(a.ownerPhone?' · '+esc(a.ownerPhone):'')],["Owner's bill no.",esc(d.ownerBill||'—')],['Vehicle / machine',esc(flAName(a))+(a.type?' ('+esc(a.type)+')':'')],['Date of hire',fd(a.hireFrom)+(a.hireTo?' to '+fd(a.hireTo):'')],['Monthly rent',money(a.rent)],['Days on hire',`${fq(num(d.days))} of ${c.dm}${num(d.idle)?' — less '+fq(num(d.idle))+' idle / breakdown days':''}`]].map(([k,v])=>`<tr><td style="${td};width:36%;color:#456">${k}</td><td style="${td}"><b>${v}</b></td></tr>`).join('')}</table>
  <table style="width:100%;border-collapse:collapse;margin-top:12px"><tr><td style="${td}">Rent for ${fq(c.days)} days (${money0(a.rent)} × ${fq(c.days)} / ${c.dm})</td><td style="${td};text-align:right">${money(c.gross)}</td></tr>${num(d.deduct)?`<tr><td style="${td}">Less: ${esc(d.deductNote||'deduction')}</td><td style="${td};text-align:right">− ${money(d.deduct)}</td></tr>`:''}${num(d.extra)?`<tr><td style="${td}">Add: ${esc(d.extraNote||'extra')}</td><td style="${td};text-align:right">${money(d.extra)}</td></tr>`:''}<tr style="background:#eef2f7"><td style="${td}"><b>Net amount payable</b></td><td style="${td};text-align:right"><b>${money(c.net)}</b></td></tr></table>
  <div style="display:flex;justify-content:space-between;margin-top:46px;font-size:13px"><span>Prepared by</span><span>Project manager</span><span>Accounts</span></div></div>`}
A.flRentPrint=()=>{const m=ui.modal;const a=flAsset(m.id);printHtml('Hire rent bill '+flAName(a)+' '+m.d.month,flRentBillHtml(a,m.d))};
A.flRentStmt=d=>{const a=flAsset(d.id);const L=flRentLedger(a,flMonth());const td='padding:5px 8px;border:1px solid #bbc;font-size:12px;text-align:right';
  const pays=S.fleetpay.filter(p=>p.to==='asset'&&p.assetId===a.id).sort((x,y)=>x.date<y.date?-1:1);
  printHtml('Rent ledger '+flAName(a),`<div style="font-family:Cambria,Georgia,serif"><div style="font-size:19px;font-weight:700">${esc(company())} — ${a.kind==='accom'?'Rent ledger':'Hire rent ledger'}</div><div>${esc(flAName(a))} · ${esc(a.ownerName||'')} · ${money0(a.rent)}/month · from ${fd(a.hireFrom)}${a.hireTo?' to '+fd(a.hireTo):''} · ${esc(flSite(a.projectId))}</div>
   <table style="width:100%;border-collapse:collapse;margin-top:10px"><tr style="background:#eef2f7">${['Month','Days','Opening','Bill','Paid','Closing'].map(h=>`<th style="${td}">${h}</th>`).join('')}</tr>${L.map(r=>`<tr><td style="${td};text-align:left">${mLabel(r.m)}</td><td style="${td}">${r.days}</td><td style="${td}">${money(r.open)}</td><td style="${td}">${money(r.due)}</td><td style="${td}">${money(r.paid)}</td><td style="${td}"><b>${money(r.close)}</b></td></tr>`).join('')}</table>
   <p style="font-size:12px;margin-top:10px">Payments: ${pays.map(p=>`${fd(p.date)} ${money(num(p.amount)+num(p.tds))} (${esc(p.mode||'')}${p.ref?' '+esc(p.ref):''}${num(p.tds)?', TDS '+money(p.tds):''})`).join('; ')||'none'}</p></div>`)};
A.flRentXlsx=()=>{const pid=flPid(),m=flMonth();const rows=[['Hire rent — '+mLabel(m)],[],['Vehicle / machine','Type','Site','Owner','Owner phone','Date of hire','Off hire','Rent / month','Days','Opening due','Bill','Paid','Balance']];
  for(const a of flHired(pid).filter(a=>a.hireFrom&&mOf(a.hireFrom)<=m)){const r=flRentLedger(a,m).slice(-1)[0]||{};rows.push([flAName(a),a.type,flSite(a.projectId),a.ownerName,a.ownerPhone,a.hireFrom,a.hireTo,a.rent,r.days,r.open,r.due,r.paid,r.close])}
  saveXlsx('hire-rent-'+m+'.xlsx',[{name:'Rent '+m,rows}])};
A.flBillRec=d=>{const pid=flPid();const m=flMonth();const p=flPump(d.id);const b=S.fleetbills.find(x=>x.kind==='pump'&&x.pumpId===p.id&&x.month===m&&(x.projectId||'')===(pid||''));const s=flPumpStmt(p,m,pid);
  openModal({type:'flPumpBillRec',id:p.id,d:Object.assign({billNo:'',billDate:today(),amount:String(Math.round(s.dr*100)/100),note:''},b||{})})};
function mFlPumpBillRec(m,busy){const p=flPump(m.id);const d=m.d;const s=flPumpStmt(p,flMonth(),flPid());
  return wrap(`${icon('doc')} Pump's bill — ${esc(p.name)} — ${esc(mLabel(flMonth()))}`,`<p class="small muted">The slips and tank purchases of this month come to <b>${money(s.dr)}</b> (${fq(Math.round(s.lit*100)/100)} L).</p><div class="fields">${field('Bill no.','modal.d.billNo',d.billNo,'')}${field('Bill date','modal.d.billDate',d.billDate,'type="date"')}${flNum('Bill amount (₹)','modal.d.amount',d.amount,'data-rerender="1"')}${field('Note','modal.d.note',d.note,'')}</div>
   ${Math.abs(num(d.amount)-s.dr)>1?`<div class="notice warn">${icon('alert')}<span>The bill differs from the slips by <b>${money(num(d.amount)-s.dr)}</b>. Check the slips before paying.</span></div>`:''}`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="flSavePumpBill" ${busy}>${icon('check')} Save</button>`)}
A.flSavePumpBill=async()=>{const m=ui.modal,d=m.d;const pid=flPid(),mo=flMonth();if(!String(d.billNo||'').trim()) return toast("Enter the pump's bill no.",'err');
  const doc={kind:'pump',pumpId:m.id,projectId:pid||'',month:mo,billNo:String(d.billNo).trim(),billDate:d.billDate,amount:num(d.amount),note:d.note||'',by:ui.me.id,byName:ui.me.name,at:Date.now()};
  if(await run(()=>setDoc('fleetbills','pump-'+m.id+'-'+(pid||'all')+'-'+mo,doc),'Bill recorded')) closeModal()};

/* ---------- windows ---------- */
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;const busy=ui.busy?'disabled':'';if(m) switch(m.type){
  case 'flAsset':return mFlAsset(m,busy);case 'flLog':return mFlLog(m);case 'flFuel':return mFlFuel(m,busy);case 'flFill':return mFlFill(m,busy);case 'flPumpM':return mFlPump(m,busy);
  case 'flPayM':return mFlPay(m,busy);case 'flRentBill':return mFlRentBill(m,busy);case 'flPumpBillRec':return mFlPumpBillRec(m,busy)}
  return prev.apply(this,arguments)}}

/* ---------- opening fuel in the site tank (9.59.0) ----------
   The diesel / petrol already lying in the site tank or barrels when ProcureHub starts being used there
   (or found on a physical check). It adds to the tank balance; no pump, no cost. */
A.flOpen=d=>{const x=d&&d.id?S.fuel.find(y=>y.id===d.id):null;const pid=x?x.projectId:flPid();const t=flTank(pid||'');
  openModal({type:'flOpen',id:x?x.id:null,d:{projectId:pid||'',date:x?x.date:today(),fuelType:x?x.fuelType||'Diesel':'Diesel',litres:x?String(x.litres):'',note:x?x.note||'':''},tank:t})};
{const prev=A.flFuel;A.flFuel=function(d){const x=d&&d.id?S.fuel.find(y=>y.id===d.id):null;if(x&&x.kind==='opening') return A.flOpen({id:x.id});return prev.apply(this,arguments)}}
A.flOpenFuel=d=>{ui.modal.d.fuelType=d.val;render()};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='flOpen') return prev.apply(this,arguments);const d=m.d;const hq=ui.role==='hq';const t=flTank(d.projectId||'');const now=num(t[d.fuelType]);
  const sites=S.projects.filter(p=>p.active!==false);
  return wrap(m.id?'Opening fuel in tank':'Opening fuel in the site tank',`<p class="small muted">Fuel already lying in the site tank or barrels — when you start using ProcureHub at this site, or after a physical check. It is added to the tank balance; there is no pump and no cost.</p>
   <div class="fields">${hq?`<div class="f full"><label for="flo-site">Site *</label><select class="inp" id="flo-site" data-bind="modal.d.projectId" data-rerender="1"><option value="">— choose —</option>${sites.map(p=>`<option value="${esc(p.id)}" ${d.projectId===p.id?'selected':''}>${esc(p.code||'')} · ${esc(p.name||'')}</option>`).join('')}</select></div>`:''}
    <div class="f full"><label>Fuel</label>${seg('flofuel',[['Diesel','Diesel'],['Petrol','Petrol']],d.fuelType,'flOpenFuel')}</div>
    ${field('As on date *','modal.d.date',d.date,'type="date"')}${field('Litres in the tank *','modal.d.litres',d.litres,'inputmode="decimal" placeholder="e.g. 850"')}${field('Note','modal.d.note',d.note,'placeholder="e.g. measured by dip rod, 2 barrels + tank"')}</div>
   ${d.projectId||!hq?`<p class="small">Tank now (${esc(d.fuelType)}): <b>${fq(Math.round(now*100)/100)} L</b>${num(d.litres)>0&&!m.id?` → after this <b>${fq(Math.round((now+num(d.litres))*100)/100)} L</b>`:''}</p>`:''}`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="flOpenSave" ${ui.busy?'disabled':''}>${icon('check')} Save</button>`)}}
A.flOpenSave=async()=>{const m=ui.modal,d=m.d;const pid=ui.role==='site'?siteProject():d.projectId;const L=num(d.litres);
  if(ui.role==='hq'&&!pid) return toast('Choose the site.','err');if(!(L>0)) return toast('Enter the litres in the tank.','err');if(!d.date) return toast('Enter the date.','err');
  const body={kind:'opening',projectId:pid,date:d.date,fuelType:d.fuelType||'Diesel',litres:L,note:String(d.note||'').trim(),by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()};
  if(await run(()=>m.id?updDoc('fuel',m.id,body):setDoc('fuel',newId(),body),`Opening fuel saved — ${fq(L)} L ${body.fuelType}`)) closeModal()};
Object.assign(ACT_PERM,{flOpen:['fuel','fleet_edit'],flOpenSave:['fuel','fleet_edit']});
