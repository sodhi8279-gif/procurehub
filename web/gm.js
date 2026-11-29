/* General manager (9.32.8): an HQ post over several projects. He oversees only the sites put in
   his charge ("Only selected sites") with the rights ticked when his login is made — the preset
   below is a starting point; every right can be ticked on or off. His dashboard (and that of a
   project coordinator) opens with "My sites": one line per site with what is waiting there. */

ROLE_PRESETS.push(['General manager','Oversees several projects in his charge: their demands (and approval), stock, stores, gate passes, consumption, corrections, vehicles and fuel, with rates and reports. Choose his sites under "Only selected sites"; tick more or fewer rights as needed',
  ['demands_view','demands_approve','raise_demand','rates_view','sitestock_view','site_approve','site_amend_approve','consume_auth','reports','fleet_view']]);
{const prev=A.userPreset;A.userPreset=d=>{prev(d);const p=ROLE_PRESETS[+d.k];if(p&&p[0]==='General manager'){const a=ui.modal.d.acc;a.scope='some';a.projects=a.projects||[];render()}}}
{const prev=A.saveUser;A.saveUser=async function(){const u=ui.modal&&ui.modal.d;if(u&&u.role==='hq'&&u.acc&&!u.acc.admin&&u.acc.role==='General manager'&&(u.acc.scope!=='some'||!(u.acc.projects||[]).length)) return toast('Choose the projects under the general manager’s charge (Only selected sites).','err');return prev.apply(this,arguments)}}

// dashboard: My sites
function gmMine(){const a=ui.me&&ui.me.access;return ui.role==='hq'&&ui.me&&!ui.me.admin&&a&&(a.projects||[]).length?a.projects:null}
function gmCard(){const ps=gmMine();if(!ps||!ps.length) return '';const L=allLines();const role=(ui.me.access||{}).role||'';
  const rows=ps.map(p=>{const pr=S.projects.find(x=>x.id===p);if(!pr) return '';const ls=L.filter(x=>x.ind.projectId===p);const open=ls.filter(x=>!['delivered','rejected'].includes(x.info.st)).length,rev=ls.filter(x=>x.info.st==='review'||x.info.st==='pending').length;
    const gp=S.siteissues.filter(g=>g.projectId===p&&g.status==='pending').length,cons=S.consumption.filter(c=>c.projectId===p&&c.status==='pending').length,cor=(S.corrections||[]).filter(c=>c.projectId===p&&c.status==='pending').length;
    const stk=Object.values(D.site[p]||{}).filter(r=>r.bal>0).length,veh=(S.assets||[]).filter(a=>a.projectId===p&&a.kind==='vehicle'&&(a.status||'working')!=='off').length,slips=(S.fuel||[]).filter(x=>x.projectId===p&&x.kind==='slip'&&x.status==='issued').length;
    const w=n=>n?`<span class="chip amber plain">${n}</span>`:'<span class="muted">—</span>';
    return `<tr class="click" data-act="go" data-v="sitestock" data-p="${esc(p)}"><td><b>${esc(projLabel(p))}</b>${pr.location?`<small class="block muted">${esc(pr.location)}</small>`:''}</td><td class="num">${open}</td><td class="num">${w(rev)}</td><td class="num">${w(gp)}</td><td class="num">${w(cons)}</td><td class="num">${w(cor)}</td><td class="num">${stk}</td><td class="num">${veh}</td><td class="num">${w(slips)}</td></tr>`}).join('');
  return `<section class="card gm-card"><div class="card-h"><h2>${icon('pin')} My sites</h2><span class="sub">${esc(role||'Your charge')} · ${ps.length} site${ps.length===1?'':'s'} — click a site for its stock and stores</span></div>
   <div class="tw"><table class="t"><thead><tr><th>Site</th><th class="num">Open demand lines</th><th class="num">Demands waiting</th><th class="num">Gate passes waiting</th><th class="num">Consumption waiting</th><th class="num">Corrections waiting</th><th class="num">Items in stock</th><th class="num">Vehicles</th><th class="num">Fuel slips at pump</th></tr></thead><tbody>${rows}</tbody></table></div></section>`}
{const prev=view;view=function(){const h=prev.apply(this,arguments);if(ui.role==='hq'&&(ui.view==='dash'||ui.view==='dashboard'||!ui.view)&&gmMine()) return gmCard()+h;return h}}
