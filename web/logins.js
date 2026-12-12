/* All logins, site-wise, on one page (9.19.0).
   HQ → Logins (administrator, or the right "Approve login names"): every login of every site
   and of HQ with username, role, name, designation, phone, password status and last sign-in;
   Excel download; standard usernames PREFIX-NNN-R (NNN project number, R 1 project manager,
   2 storekeeper, 3 site engineer; a second login of the same role gets -2). Passwords are
   kept as a one-way hash and can never be shown.
   Site → Site logins (project manager): the logins HQ made for his site; he proposes the name,
   designation and phone of the person using each one, and an approver or the administrator
   approves it. The login ID stays as HQ made it. Server: logins.go. */

{const g=PERM_GROUPS.find(x=>/Masters/.test(x[0]))||PERM_GROUPS[PERM_GROUPS.length-1];g[1].push(['logins_approve','Approve login names','See all logins site-wise and approve the names and designations project managers give to their site logins']);PERM_LABEL.logins_approve=g[1].slice(-1)[0][1]}
S.loginreqs=[];
{const prev=rebuild;rebuild=function(){S.loginreqs=Object.entries(store.cols.loginreqs||{}).map(([id,d])=>Object.assign({},d,{id}));return prev.apply(this,arguments)}}
const lgApprover=()=>ui.role==='hq'&&(isAdm()||can('logins_approve'));
const lgPending=()=>S.loginreqs.filter(r=>r.status==='pending').sort((a,b)=>(a.at||0)-(b.at||0));
const LG_ROLE={pm:['1','Project manager'],store:['2','Storekeeper'],'':['3','Site engineer'],dpm:['4','Deputy project manager']};
const lgRole=u=>u.role==='hq'?(u.admin?'Administrator':(u.accessRole||'HQ')):(LG_ROLE[u.siteRole||'']||LG_ROLE[''])[1];
const lgUp=s=>String(s||'').toUpperCase();

ui.logins=null;
async function lgLoad(){try{const j=await api('/api/logins');ui.logins=j.logins||[];if(isAdm()){ui.lgReload=true;try{await loadUsers()}finally{ui.lgReload=false}}}catch(e){ui.logins=ui.logins||[];toast(e.message,'err')}render()}

// project numbers: as set, else by the order the projects were made
function lgProjNos(){const ps=S.projects.slice().sort((a,b)=>(a.at||0)-(b.at||0)||String(a.code).localeCompare(b.code));const used=new Set(ps.map(p=>String(p.loginNo||'')).filter(Boolean));const out={};let n=0;
  for(const p of ps){if(p.loginNo){out[p.id]=String(p.loginNo).padStart(3,'0');continue}do{n++}while(used.has(String(n).padStart(3,'0')));out[p.id]=String(n).padStart(3,'0')}return out}
const lgPrefix=()=>String((S.config&&S.config.loginPrefix)||'RGS').trim().toUpperCase()||'RGS';
// the standard username of every site login
function lgStandard(list){const nos=lgProjNos();const out={};const byKey={};
  for(const u of list.filter(u=>u.role==='site'&&nos[u.projectId]).sort((a,b)=>(a.created||0)-(b.created||0))){const base=lgPrefix()+'-'+nos[u.projectId]+'-'+(LG_ROLE[u.siteRole||'']||LG_ROLE[''])[0];const n=(byKey[base]=(byKey[base]||0)+1);out[u.id]=(n===1?base:base+'-'+n).toLowerCase()}
  return out}

function lgNextStd(pid,siteRole){const no=lgProjNos()[pid];if(!no) return '';const base=(lgPrefix()+'-'+no+'-'+(LG_ROLE[siteRole||'']||LG_ROLE[''])[0]).toLowerCase();
  const taken=new Set((ui.logins||ui.users||[]).map(u=>u.username));if(!taken.has(base)) return base;for(let i=2;i<100;i++) if(!taken.has(base+'-'+i)) return base+'-'+i;return base}
const lgTempPw=()=>{const c='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';let s='';const a=new Uint32Array(8);crypto.getRandomValues(a);for(const x of a) s+=c[x%c.length];return s};
{const prev=loadUsers;loadUsers=async function(){const r=await prev.apply(this,arguments);if(ui.view==='logins'&&!ui.lgReload){ui.lgReload=true;try{const j=await api('/api/logins');ui.logins=j.logins||[]}catch(e){}ui.lgReload=false;render()}return r}}
// the user window: the standard username for the site and role chosen
{const prev=modalHtml;modalHtml=function(){let h=prev.apply(this,arguments);const m=ui.modal;if(!m||m.type!=='user'||m.d.role!=='site'||!m.d.projectId) return h;
  const s=lgNextStd(m.d.projectId,m.d.siteRole);if(!s||s===m.d.username) return h;const i=h.indexOf('data-bind="modal.d.username"');if(i<0) return h;const j=h.indexOf('>',i)+1;
  return h.slice(0,j)+`<small class="block">Standard: <b class="mono">${esc(lgUp(s))}</b> <button type="button" class="linkish" data-act="lgUseStd" data-u="${esc(s)}">use it</button></small>`+h.slice(j)}}
A.lgUseStd=d=>{ui.modal.d.username=d.u;render()};

/* ---------- HQ page ---------- */
Object.assign(TITLES,{logins:['Logins','Every login of every site, with the person using it'],s_team:['Site logins','The logins of your site and the people using them']});
HQ_VIEWS.push('logins');SITE_VIEWS.push('s_team');Object.assign(VIEW_PERM,{logins:['logins_approve','__admin']});
{const prev=view;view=function(){if(ui.role==='hq'&&ui.view==='logins') return vLogins();if(ui.role==='site'&&ui.view==='s_team') return vSiteTeam();return prev()}}
{const prev=navItems;navItems=function(){const n=prev();
  if(ui.role==='hq'&&lgApprover()){const i=n.findIndex(x=>x.v==='settings');n.splice(i>=0?i:n.length,0,{v:'logins',l:'Logins',i:'key',b:lgPending().length})}
  if(ui.role==='site'&&isPM()){const i=n.findIndex(x=>x.v==='help');n.splice(i>=0?i:n.length,0,{v:'s_team',l:'Site logins',i:'user',b:S.loginreqs.filter(r=>r.status==='rejected'&&!r.seen).length})}
  return n}}
{const prev=go;go=function(v,...a){const r=prev.call(this,v,...a);if(v==='logins'||v==='s_team') lgLoad();return r}}

function lgPw(u){return u.mustChange?'<span class="chip amber plain">Temporary — not changed yet</span>':'<span class="chip green plain">Kept by the user</span>'}
function lgRow(u,std,adm){const s=std[u.id];const diff=s&&s!==u.username;const pend=S.loginreqs.find(r=>r.userId===u.id&&r.status==='pending');
  return `<tr class="${u.active?'':'muted'}"><td class="mono nowrap"><b>${esc(lgUp(u.username))}</b>${diff?`<small class="block t-amber" title="Standard username">→ ${esc(lgUp(s))}</small>`:''}</td><td>${esc(lgRole(u))}</td>
   <td><b>${esc(u.name)}</b>${pend?`<small class="block t-amber">PM proposes: ${esc(pend.name)}</small>`:''}</td><td>${esc(u.designation||'')}</td><td class="mono small">${esc(u.phone||'')}</td><td>${lgPw(u)}</td>
   <td class="small nowrap">${u.lastLogin?esc(fdt(u.lastLogin)):'<span class="muted">never</span>'}</td><td>${u.active?'<span class="chip green plain">Active</span>':'<span class="chip plain">Disabled</span>'}</td>
   ${adm?`<td class="nowrap"><button class="icon-btn sm" data-act="lgEdit" data-id="${esc(u.id)}" title="Edit" aria-label="Edit ${esc(u.name)}">${icon('edit')}</button>${u.id!==ui.uid?`<button class="icon-btn sm" data-act="lgDel" data-id="${esc(u.id)}" title="Delete" aria-label="Delete ${esc(u.name)}">${icon('trash')}</button>`:''}</td>`:''}</tr>`}
const LG_HEAD0='<thead><tr><th>Username</th><th>Login of</th><th>Name of the person</th><th>Designation</th><th>Phone</th><th>Password</th><th>Last sign-in</th><th>Status</th>';
const lgHead=()=>LG_HEAD0+(isAdm()?'<th></th>':'')+'</tr></thead>';
function vLogins(){if(!ui.logins){if(!ui.lgBusy){ui.lgBusy=true;lgLoad().then(()=>ui.lgBusy=false)}return '<section class="card"><div class="card-b"><p class="muted">Loading logins…</p></div></section>'}
  const adm=isAdm();const list=ui.logins;const std=lgStandard(list);const nos=lgProjNos();const q=norm(ui.f.lgq||'');
  const match=u=>!q||norm([u.username,u.name,u.designation,lgRole(u),projLabel(u.projectId),u.phone].join(' ')).includes(q);
  const toFix=list.filter(u=>std[u.id]&&std[u.id]!==u.username);const pend=lgPending();
  const projs=S.projects.slice().sort((a,b)=>String(nos[a.id]).localeCompare(String(nos[b.id])));
  const sec=projs.map(p=>{const us=list.filter(u=>u.role==='site'&&u.projectId===p.id&&match(u)).sort((a,b)=>(LG_ROLE[a.siteRole||'']||LG_ROLE[''])[0].localeCompare((LG_ROLE[b.siteRole||'']||LG_ROLE[''])[0])||String(a.username).localeCompare(b.username));
    if(!us.length&&q) return '';
    return `<section class="card"><div class="card-h"><h2><span class="lg-no">${esc(nos[p.id])}</span> ${esc(p.code||'')} · ${esc(p.name||'')}</h2><span class="sub">${us.length} login${us.length===1?'':'s'}</span>
      ${adm?`<div class="acts"><button class="btn sm" data-act="lgNewUser" data-r="site" data-p="${esc(p.id)}">${icon('plus')} Add login</button><label class="small muted" for="lgno-${esc(p.id)}">Project no.</label><input class="inp sm mono" id="lgno-${esc(p.id)}" style="width:72px" maxlength="3" inputmode="numeric" value="${esc(p.loginNo||'')}" placeholder="${esc(nos[p.id])}" data-act-change="lgNo" data-p="${esc(p.id)}"></div>`:''}</div>
      ${us.length?`<div class="tw"><table class="t">${lgHead()}<tbody>${us.map(u=>lgRow(u,std,adm)).join('')}</tbody></table></div>`:'<div class="card-b"><p class="small muted">No logins for this site yet. Add them in Settings → Users.</p></div>'}</section>`}).join('');
  const hq=list.filter(u=>u.role==='hq'&&match(u)).sort((a,b)=>String(a.name).localeCompare(b.name));
  return `<section class="card"><div class="card-h"><h2>${icon('key')} Logins</h2><span class="sub">${list.length} logins · ${list.filter(u=>u.role==='site').length} at sites</span>
     <div class="acts"><div class="search-inp">${icon('search')}<input class="inp sm" id="f-lgq" placeholder="Name, username, site…" data-bind="f.lgq" data-rerender="1" value="${esc(ui.f.lgq||'')}"></div>
     <button class="btn" data-act="lgXl">${icon('dl')} Excel</button>${adm?`<button class="btn" data-act="lgNewUser" data-r="site">${icon('plus')} New site login</button><button class="btn" data-act="lgNewUser" data-r="hq">${icon('plus')} New HQ login</button>`:''}${adm?`<button class="btn primary" data-act="lgStd" ${toFix.length?'':'disabled'}>${icon('edit')} Standard usernames${toFix.length?' ('+toFix.length+')':''}</button>`:''}</div></div>
    <div class="card-b"><div class="notice info small">${icon('help')}<span>Site usernames follow <b class="mono">${esc(lgPrefix())}-NNN-R</b>: NNN is the project number, R is <b>1</b> project manager, <b>2</b> storekeeper, <b>3</b> site engineer, <b>4</b> deputy project manager (a second login of the same kind gets -2). Usernames can be typed in small or capital letters.
     <b>Passwords</b> are kept by each user and stored locked (one-way), so nobody — not even the administrator — can see them; to give someone a new password use Settings → Users → edit → new password.</span></div>
     ${adm?`<div class="row tight" style="margin-top:10px"><label class="small" for="f-lgpre"><b>Username prefix</b></label><input class="inp sm mono" id="f-lgpre" style="width:110px" maxlength="10" value="${esc((S.config&&S.config.loginPrefix)||'')}" placeholder="RGS" data-act-change="lgPrefix"><small class="muted">e.g. ${esc(lgPrefix())}-006-1 for the project manager of project 006</small></div>`:''}</div></section>
   ${pend.length?`<section class="card lg-pend"><div class="card-h"><h2>${icon('user')} Names sent by project managers</h2><span class="sub">${pend.length} waiting for approval</span></div><div class="tw"><table class="t"><thead><tr><th>Site</th><th>Username</th><th>Now</th><th>Proposed</th><th>Sent by</th><th></th></tr></thead><tbody>
     ${pend.map(r=>`<tr><td>${esc(projLabel(r.projectId))}</td><td class="mono">${r.kind==='new'?`<span class="chip violet">New login</span><small class="block">${esc((LG_ROLE[r.siteRole||'']||LG_ROLE[''])[1])}</small>`:`<b>${esc(lgUp(r.username))}</b>`}</td><td><span class="muted">${r.kind==='new'?'—':esc(r.oldName||'')+(r.oldDesignation?' · '+esc(r.oldDesignation):'')}</span></td>
       <td><b>${esc(r.name)}</b>${r.designation?' · '+esc(r.designation):''}${r.phone?`<small class="block mono">${esc(r.phone)}</small>`:''}${r.note?`<small class="block muted">${esc(r.note)}</small>`:''}</td><td class="small">${esc(r.byName||'')}<small class="block muted">${esc(timeAgo(r.at))}</small></td>
       <td class="nowrap"><button class="btn sm primary" data-act="lgDecide" data-id="${esc(r.id)}" data-ok="1">${icon('check')} Approve</button><button class="btn sm ghost" data-act="lgDecide" data-id="${esc(r.id)}">Reject</button></td></tr>`).join('')}</tbody></table></div></section>`:''}
   ${sec}
   ${hq.length?`<section class="card"><div class="card-h"><h2>HQ</h2><span class="sub">${hq.length} logins</span></div><div class="tw"><table class="t">${lgHead()}<tbody>${hq.map(u=>lgRow(u,std,adm)).join('')}</tbody></table></div></section>`:''}
   <style>.lg-no{display:inline-grid;place-items:center;min-width:44px;padding:2px 8px;border-radius:8px;background:var(--navy,#0e2a47);color:#fff;font-family:ui-monospace,monospace;font-size:14px;margin-right:6px}.lg-pend{border:2px solid #f5c04e}</style>`}

CH.lgNo=async el=>{const v=String(el.value||'').replace(/\D/g,'');const p=el.dataset.p;const val=v?v.padStart(3,'0'):'';
  const clash=S.projects.find(x=>x.id!==p&&String(x.loginNo||'')===val&&val);if(clash){toast('Project number '+val+' is already given to '+clash.code+'.','err');render();return}
  await run(()=>updDoc('projects',p,{loginNo:val}),val?'Project number '+val+' saved':'Project number cleared')};
CH.lgPrefix=async el=>{const v=String(el.value||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,10);await run(()=>updDoc('config','main',{loginPrefix:v}),'Prefix saved: '+(v||'RGS'))};
A.lgStd=()=>{const list=ui.logins||[];const std=lgStandard(list);const ch=list.filter(u=>std[u.id]&&std[u.id]!==u.username);if(!ch.length) return toast('All site logins already have standard usernames.');
  confirmBox({title:'Give '+ch.length+' login'+(ch.length===1?'':'s')+' the standard username?',body:`<p>These people will sign in with the new username from now on. <b>Their passwords stay the same.</b> Tell each of them the new username (the Excel list helps).</p>
    <div class="tw" style="max-height:320px;overflow:auto"><table class="t"><thead><tr><th>Person</th><th>Site</th><th>Now</th><th>New</th></tr></thead><tbody>${ch.map(u=>`<tr><td>${esc(u.name)}<small class="block muted">${esc(lgRole(u))}</small></td><td>${esc(projCodeOnly(u.projectId)||projCode(u.projectId))}</td><td class="mono">${esc(lgUp(u.username))}</td><td class="mono"><b>${esc(lgUp(std[u.id]))}</b></td></tr>`).join('')}</tbody></table></div>`,
    yes:'Change usernames',onYes:async()=>{const ok=await run(()=>api('/api/logins/rename',{renames:ch.map(u=>({id:u.id,username:std[u.id]}))}));if(ok!==false){closeModal();toast('Usernames changed. Download the Excel and tell each person.');lgLoad()}}})};
A.lgNewUser=d=>{const go2=()=>{A.editUser({role:d.r});if(d.p&&ui.modal&&ui.modal.d){ui.modal.d.projectId=d.p;render()}};if(!ui.users) loadUsers().then(go2);else go2()};
A.lgEdit=d=>{const go2=()=>A.editUser({id:d.id});if(!ui.users||!ui.users.some(u=>u.id===d.id)) loadUsers().then(go2);else go2()};
A.lgDel=d=>{const u=(ui.logins||[]).find(x=>x.id===d.id);if(!u) return;confirmBox({title:'Delete the login '+lgUp(u.username)+'?',body:`<p><b>${esc(u.name)}</b> (${esc(lgRole(u))}${u.projectId?', '+esc(projLabel(u.projectId)):''}) can no longer sign in. Past demands, receipts and gate passes stay on record. To stop a login for a while, edit it and untick Active instead.</p>`,yes:'Delete login',danger:true,
  onYes:async()=>{if(await run(()=>api('/api/users?id='+encodeURIComponent(u.id),undefined,'DELETE'),'Login deleted')!==false){closeModal();lgLoad()}}})};
A.lgDecide=d=>{const r=S.loginreqs.find(x=>x.id===d.id);if(!r) return;
  if(d.ok&&r.kind==='new') return openModal({type:'lgNew',r,d:{username:lgNextStd(r.projectId,r.siteRole),password:lgTempPw()}});
  if(d.ok) return confirmBox({title:'Approve the name for '+lgUp(r.username)+'?',body:`<p><b>${esc(r.name)}</b>${r.designation?' · '+esc(r.designation):''}${r.phone?' · '+esc(r.phone):''} will be shown for this login everywhere (demands, gate passes, messages).</p>`,yes:'Approve',onYes:async()=>{if(await run(()=>api('/api/logins/decide',{id:r.id,approve:true}),'Approved')!==false){closeModal();lgLoad()}}});
  confirmBox({title:'Reject the name for '+lgUp(r.username)+'?',body:'The login keeps its present name. The project manager sees your reason.',noteArea:true,note:'Reason (required)',yes:'Reject',danger:true,
    onYes:async m=>{const note=String(m.noteVal||'').trim();if(!note) return toast('Write the reason.','err');if(await run(()=>api('/api/logins/decide',{id:r.id,approve:false,note}),'Rejected')!==false){closeModal();lgLoad()}}})};
A.lgXl=()=>{const list=ui.logins||[];const nos=lgProjNos();const std=lgStandard(list);
  const head=[['Project no.','Project code','Project name','Username','Standard username','Login of','Name of the person','Designation','Phone','Password','Last sign-in','Status']];
  const site=list.filter(u=>u.role==='site').sort((a,b)=>String(nos[a.projectId]).localeCompare(String(nos[b.projectId]))||String(a.username).localeCompare(b.username));
  const row=u=>{const p=S.projects.find(x=>x.id===u.projectId)||{};return [u.role==='site'?nos[u.projectId]||'':'HQ',u.role==='site'?p.code||'':'',u.role==='site'?p.name||'':'Head office',lgUp(u.username),lgUp(std[u.id]||''),lgRole(u),u.name,u.designation||'',u.phone||'',u.mustChange?'Temporary — not changed yet':'Kept by the user (not shown)',u.lastLogin?fdt(u.lastLogin):'never',u.active?'Active':'Disabled']};
  saveXlsx('procurehub-logins-'+today()+'.xlsx',[{name:'Logins',rows:[['Logins of all sites — '+((S.config&&S.config.company)||'')+' — '+fd(today())],[]].concat(head,site.map(row),[[]],list.filter(u=>u.role==='hq').sort((a,b)=>String(a.name).localeCompare(b.name)).map(row))}])};

/* ---------- the project manager's page ---------- */
function vSiteTeam(){if(!ui.logins){if(!ui.lgBusy){ui.lgBusy=true;lgLoad().then(()=>ui.lgBusy=false)}return '<section class="card"><div class="card-b"><p class="muted">Loading…</p></div></section>'}
  const pid=siteProject();const us=ui.logins.filter(u=>u.projectId===pid).sort((a,b)=>(LG_ROLE[a.siteRole||'']||LG_ROLE[''])[0].localeCompare((LG_ROLE[b.siteRole||'']||LG_ROLE[''])[0])||String(a.username).localeCompare(b.username));
  const reqs=S.loginreqs.filter(r=>r.projectId===pid).sort((a,b)=>(b.at||0)-(a.at||0));
  return `<section class="card"><div class="card-h"><h2>${icon('user')} Logins of ${esc(projLabel(pid))}</h2><span class="sub">HQ makes the login IDs. You give the name and designation of the person using each one; it is changed after approval at HQ.</span><div class="acts"><button class="btn primary" data-act="lgAsk">${icon('plus')} Ask for a new login</button></div></div>
    <div class="tw"><table class="t"><thead><tr><th>Username</th><th>Login of</th><th>Name of the person</th><th>Designation</th><th>Phone</th><th>Password</th><th></th></tr></thead><tbody>
    ${us.map(u=>{const pend=reqs.find(r=>r.userId===u.id&&r.status==='pending');return `<tr><td class="mono"><b>${esc(lgUp(u.username))}</b></td><td>${esc(lgRole(u))}</td><td><b>${esc(u.name)}</b>${pend?`<small class="block t-amber">${icon('clock','xs')} Sent: ${esc(pend.name)} — waiting for approval</small>`:''}</td><td>${esc(u.designation||'')}</td><td class="mono small">${esc(u.phone||'')}</td><td>${lgPw(u)}</td>
      <td>${pend?'':`<button class="btn sm" data-act="lgReq" data-u="${esc(u.id)}">${icon('edit')} Change name / post</button>`}</td></tr>`}).join('')}</tbody></table></div></section>
   ${reqs.length?`<section class="card"><div class="card-h"><h2>Sent for approval</h2></div><div class="tw"><table class="t"><thead><tr><th>Username</th><th>Name and post sent</th><th>Sent</th><th>Decision</th></tr></thead><tbody>${reqs.map(r=>`<tr><td class="mono">${r.kind==='new'?(r.username?esc(lgUp(r.username)):`<span class="chip violet">New login</span>`)+`<small class="block">${esc((LG_ROLE[r.siteRole||'']||LG_ROLE[''])[1])}</small>`:esc(lgUp(r.username))}</td><td><b>${esc(r.name)}</b>${r.designation?' · '+esc(r.designation):''}</td><td class="small">${esc(fdt(r.at))}</td>
     <td>${r.status==='pending'?'<span class="chip amber">Waiting</span>':r.status==='approved'?`<span class="chip green">Approved</span> <small class="muted">${esc(r.decidedByName||'')}${r.kind==='new'?' · ask HQ for the temporary password':''}</small>`:`<span class="chip red">Rejected</span> <small>${esc(r.decisionNote||'')}</small>`}</td></tr>`).join('')}</tbody></table></div></section>`:''}`}
A.lgReq=d=>{const u=(ui.logins||[]).find(x=>x.id===d.u);if(!u) return;openModal({type:'lgReq',u,d:{name:u.name||'',designation:u.designation||'',phone:u.phone||'',note:''}})};
{const prev=v6Modal;v6Modal=(m,busy)=>{
  if(m.type==='lgNew'){const r=m.r,d=m.d;return wrap('New login for '+esc(projLabel(r.projectId)),`<p><b>${esc(r.name)}</b>${r.designation?' · '+esc(r.designation):''}${r.phone?' · '+esc(r.phone):''} — ${esc((LG_ROLE[r.siteRole||'']||LG_ROLE[''])[1])}, asked by ${esc(r.byName||'')}.</p>${r.note?`<p class="small muted">${esc(r.note)}</p>`:''}
    <div class="fields two">${field('Username','modal.d.username',d.username,'class="mono" maxlength="40"')}${field('Temporary password','modal.d.password',d.password,'class="mono" maxlength="40"')}</div>
    <p class="small muted">The person signs in with these and is asked to choose his own password. Note them down and give them to him (or to the project manager).</p>`,
    `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="lgNewOk" ${busy}>${icon('check')} Approve and make the login</button>`)}
  if(m.type==='lgAsk'){const d=m.d;return wrap('Ask HQ for a new login',`<p class="small muted">For ${esc(projLabel(siteProject()))}. HQ makes the login and gives you the username and a temporary password.</p>
    <div class="f"><label>The login is for</label>${seg('lgsr',[['pm','Project manager'],['dpm','Deputy PM'],['store','Storekeeper'],['','Site engineer']],d.siteRole,'lgAskRole')}</div>
    <div class="fields two">${field('Name of the person','modal.d.name',d.name,'maxlength="60"')}${field('Designation','modal.d.designation',d.designation,'maxlength="60"')}${field('Phone (optional)','modal.d.phone',d.phone,'maxlength="20" inputmode="tel"')}${field('Note for HQ (optional)','modal.d.note',d.note,'maxlength="200"')}</div>`,
    `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="lgAskSend" ${busy}>${icon('send')} Send for approval</button>`)}
  if(m.type!=='lgReq') return prev(m,busy);const u=m.u,d=m.d;
  return wrap('Name and post for '+esc(lgUp(u.username)),`<p class="small muted">${esc(lgRole(u))} login of ${esc(projLabel(u.projectId))}. The username and password stay as they are; the name and designation change after approval at HQ.</p>
   <div class="fields two">${field('Name of the person','modal.d.name',d.name,'maxlength="60" placeholder="e.g. Gurpreet Singh"')}${field('Designation','modal.d.designation',d.designation,'maxlength="60" placeholder="e.g. Storekeeper"')}${field('Phone (optional)','modal.d.phone',d.phone,'maxlength="20" inputmode="tel"')}${field('Note for HQ (optional)','modal.d.note',d.note,'maxlength="200" placeholder="e.g. joined on 20 Nov in place of Ramesh"')}</div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="lgReqSend" ${busy}>${icon('send')} Send for approval</button>`)}}
A.lgReqSend=async()=>{const m=ui.modal,d=m.d;if(!String(d.name||'').trim()) return toast('Write the name of the person.','err');
  if(await run(()=>setDoc('loginreqs',newId(),{userId:m.u.id,name:String(d.name).trim(),designation:String(d.designation||'').trim(),phone:String(d.phone||'').trim(),note:String(d.note||'').trim()}),'Sent to HQ for approval')!==false) closeModal()};

A.lgNewOk=async()=>{const m=ui.modal,d=m.d;const un=String(d.username||'').trim(),pw=String(d.password||'');if(pw.length<6) return toast('The temporary password must be at least 6 characters.','err');
  const r=await run(()=>api('/api/logins/decide',{id:m.r.id,approve:true,username:un,password:pw}));
  if(r!==false){confirmBox({title:'Login made',body:`<p>Give these to <b>${esc(m.r.name)}</b>:</p><p class="mono big-num">Username: ${esc(lgUp(un))}<br>Password: ${esc(pw)}</p><p class="small muted">He chooses his own password at the first sign-in.</p>`,yes:'Done',onYes:()=>closeModal()});lgLoad()}};
A.lgAsk=()=>openModal({type:'lgAsk',d:{siteRole:'store',name:'',designation:'',phone:'',note:''}});
A.lgAskRole=d=>{ui.modal.d.siteRole=d.val;render()};
A.lgAskSend=async()=>{const d=ui.modal.d;if(!String(d.name||'').trim()) return toast('Write the name of the person.','err');
  if(await run(()=>setDoc('loginreqs',newId(),{kind:'new',siteRole:d.siteRole,name:String(d.name).trim(),designation:String(d.designation||'').trim(),phone:String(d.phone||'').trim(),note:String(d.note||'').trim()}),'Sent to HQ for approval')!==false) closeModal()};
