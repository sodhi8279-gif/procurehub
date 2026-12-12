/* One site login for several sites (9.25.0).
   In the user window (site login) HQ ticks "Also manages these sites". The project manager signs
   in once with his one user ID and picks the site he works on under "My sites" in the menu;
   everything — demands, stock, gate passes, approvals — is then for that site, with the same
   rights as at his own site. Server: multisite.go. */

// user window: the extra sites
{const prev=siteRoleFields;siteRoleFields=function(u){const h=prev.apply(this,arguments);if(!u.projectId) return h;
  const others=S.projects.filter(p=>p.id!==u.projectId&&p.active!==false).sort((a,b)=>String(a.code).localeCompare(b.code));if(!others.length) return h;
  return h+`<div class="f full"><label>${icon('layers','xs')} Also manages these sites <span class="muted small">— same user ID; he picks the site he works on from My sites</span></label>
   <div class="proj-pick">${others.map(p=>{const on=(u.sites||[]).includes(p.id);return `<label class="perm sm ${on?'on':''}"><input type="checkbox" data-act-change="msSite" data-p="${esc(p.id)}" ${on?'checked':''}><span><b>${esc(p.code||'')}</b><small>${esc(p.name||'')}</small></span></label>`}).join('')}</div></div>`}}
CH.msSite=el=>{const u=ui.modal.d;const p=el.dataset.p;u.sites=el.checked?[...new Set((u.sites||[]).concat(p))]:(u.sites||[]).filter(x=>x!==p);render()};

// menu: My sites
{const prev=shell;shell=function(){const h=prev.apply(this,arguments);const ss=ui.sites||[];if(ui.role!=='site'||ss.length<2||ui.preview) return h;
  const cur=ui.me.projectId;
  const box=`<div class="ch-box ms-box"><small>My sites</small>${ss.map(s=>s.id===cur?`<div class="ch-now">${icon('check','xs')} <b>${esc(s.code)} · ${esc(s.name)}</b></div>`:`<button type="button" class="ch-btn" data-act="msSwitch" data-p="${esc(s.id)}">${icon('swap','xs')} ${esc(s.code)} · ${esc(s.name)}</button>`).join('')}</div>`;
  return h.replace('<div class="side-ver"',box+'<div class="side-ver"')}}
A.msSwitch=async d=>{const s=(ui.sites||[]).find(x=>x.id===d.p);if(!s) return;toast('Opening '+s.code+'…');
  try{await api('/api/site/switch',{projectId:s.id});location.href='/'}catch(e){toast(e.message,'err')}};

// Logins page: show the other sites a login manages
{const prev=lgRow;lgRow=function(u){let h=prev.apply(this,arguments);if(u.role==='site'&&(u.sites||[]).length) h=h.replace(/(<td><b>[^<]*<\/b>)/,`$1<small class="block ch-also">${icon('layers','xs')} Also manages: ${esc(u.sites.map(p=>(proj(p)||{}).code||p).join(', '))}</small>`);return h}}
