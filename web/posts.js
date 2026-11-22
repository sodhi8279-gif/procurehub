/* Project coordinator, deputy project manager, one PM for several sites (9.21.0).
   - Project coordinator: an HQ post with several sites under his charge. He sees and works only
     on those sites; what he may view or change is ticked by HQ (preset below, adjustable).
   - Deputy project manager: optional site role ("dpm"), the same work and approvals as the
     project manager; username R = 4 (RGS-006-4). Server: main.go, sitePM via SiteHead.
   - A project manager for several sites keeps a separate login for each site. Logins → Charges
     → "Add a login at another site" makes it (standard username, temporary password) and links it,
     so he switches between his sites from My charges. */

ROLE_PRESETS.push(['Project coordinator','Looks after several sites under his charge: their demands, stock, stores and gate passes, with the view and edit rights ticked below. Choose his sites under "Only selected sites"',['demands_view','raise_demand','sitestock_view','sitestock_edit','site_approve','reports']]);
// choosing the preset asks for his sites
{const prev=A.userPreset;A.userPreset=d=>{prev(d);const p=ROLE_PRESETS[+d.k];if(p&&p[0]==='Project coordinator'){ui.modal.d.acc.scope='some';render()}}}

// Charges window: make a login for this person at another site and link it
{const prev=v6Modal;v6Modal=(m,busy)=>{let h=prev(m,busy);if(m.type!=='chEdit') return h;const u=m.u;const a=m.add||{};
  const sites=S.projects.filter(p=>p.active!==false).sort((x,y)=>String(x.code).localeCompare(y.code));
  const box=`<div class="ch-add"><b>${icon('plus','xs')} Add a login at another site</b><small class="block muted">For a project manager (or deputy) of more than one site: a separate login for each site, linked here.</small>
    <div class="row tight wrap" style="margin-top:8px"><select class="inp sm" id="ch-site" data-act-change="chAddSite"><option value="">— site —</option>${sites.map(p=>`<option value="${esc(p.id)}" ${a.p===p.id?'selected':''}>${esc(p.code)} · ${esc(p.name||'')}</option>`).join('')}</select>
    ${seg('chr',[['pm','Project manager'],['dpm','Deputy PM'],['','Site engineer'],['store','Storekeeper']],a.r??'pm','chAddRole')}
    <button type="button" class="btn sm primary" data-act="chAddGo" ${a.p?'':'disabled'}>${icon('plus')} Make and link${a.p?' '+esc(String(lgNextStd(a.p,a.r??'pm')).toUpperCase()):''}</button></div></div>`;
  return h.replace('<p class="small">',box+'<p class="small">')}}
CH.chAddSite=el=>{const m=ui.modal;m.add=Object.assign(m.add||{},{p:el.value});render()};
A.chAddRole=d=>{const m=ui.modal;m.add=Object.assign(m.add||{},{r:d.val});render()};
A.chAddGo=async()=>{const m=ui.modal;const u=m.u;const a=m.add||{};if(!a.p) return;const r=a.r??'pm';const un=lgNextStd(a.p,r);const pw=lgTempPw();
  const res=await run(()=>api('/api/users',{id:'',name:u.name,username:un,password:pw,phone:u.phone||'',role:'site',projectId:a.p,siteHead:r==='pm'||r==='dpm',siteRole:r,stores:[],cashSpend:false,cashLimit:0,active:true,access:null}));
  if(res===false) return;
  await lgLoad();const nu=(ui.logins||[]).find(x=>x.username===un);if(!nu) return toast('The login was made but could not be linked. Link it from Charges.','err');
  const sel=[...new Set((m.d.sel||[]).concat(nu.id))];
  if(await run(()=>api('/api/logins/charges',{id:u.id,with:sel}))===false) return;
  await lgLoad();
  confirmBox({title:'Login made and linked',body:`<p><b>${esc(u.name)}</b> is now also <b>${esc((LG_ROLE[r]||LG_ROLE[''])[1])}</b> of ${esc(projLabel(a.p))}.</p><p class="mono big-num">Username: ${esc(un.toUpperCase())}<br>Password: ${esc(pw)}</p><p class="small muted">He can switch to it from My charges; the first time, he is asked to choose a password for it.</p>`,yes:'Done',onYes:()=>closeModal()})};

document.head.insertAdjacentHTML('beforeend','<style>.ch-add{margin:12px 0 4px;padding:12px;border:1px dashed var(--line,#cfd5dc);border-radius:12px;background:color-mix(in srgb,var(--accent,#1f6fd1) 4%,transparent)}</style>');
