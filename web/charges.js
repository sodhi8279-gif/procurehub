/* Several charges for one person (9.20.0).
   One person can hold an HQ charge and one or more site charges (e.g. the purchase manager who
   is also project manager of WS-BTI). He keeps a login for each; the administrator links them on
   the Logins page (Charges), and the person switches between them from the menu — "My charges" —
   without signing out. Each charge keeps its own rights and its own records. Server: charges.go. */

const chLabel=c=>c.role==='hq'?'HQ · '+(c.admin?'Administrator':(c.accessRole||'HQ')):(projCodeOnly(c.projectId)||projCode(c.projectId)||'Site')+' · '+(c.siteRole==='pm'?'Project manager':c.siteRole==='store'?'Storekeeper':'Site engineer');
const chMine=()=>({role:ui.me.role,admin:ui.me.admin,accessRole:(ui.me.access||{}).role,projectId:ui.me.projectId,siteRole:ui.me.siteRole});

// "My charges" in the menu
{const prev=shell;shell=function(){const h=prev.apply(this,arguments);const cs=ui.charges||[];if(!cs.length||!ui.me) return h;
  const box=`<div class="ch-box"><small>My charges</small><div class="ch-now">${icon('check','xs')} <b>${esc(chLabel(chMine()))}</b></div>${cs.map(c=>`<button type="button" class="ch-btn" data-act="chSwitch" data-id="${esc(c.id)}" title="Continue as ${esc(String(c.username).toUpperCase())}">${icon('swap','xs')} ${esc(chLabel(c))}<small>${esc(String(c.username).toUpperCase())}</small></button>`).join('')}</div>`;
  return h.replace('<div class="side-ver"',box+'<div class="side-ver"')}}
A.chSwitch=async d=>{const c=(ui.charges||[]).find(x=>x.id===d.id);if(!c) return;toast('Switching to '+chLabel(c)+'…');
  try{await api('/api/switch',{to:c.id});try{sessionStorage.setItem('ph_route','')}catch(e){}location.href='/'}catch(e){toast(e.message,'err')}};

// Logins page: link the logins of one person
{const prev=lgRow;lgRow=function(u,std,adm){let h=prev.apply(this,arguments);const others=u.charges?(ui.logins||[]).filter(x=>x.id!==u.id&&x.charges===u.charges):[];
  if(others.length) h=h.replace(/(<td><b>[^<]*<\/b>)/,`$1<small class="block ch-also">${icon('layers','xs')} Also: ${others.map(x=>esc(String(x.username).toUpperCase())).join(', ')}</small>`);
  if(adm) h=h.replace('<td class="nowrap"><button class="icon-btn sm" data-act="lgEdit"',`<td class="nowrap"><button class="icon-btn sm" data-act="chEdit" data-id="${esc(u.id)}" title="Charges — other logins of this person" aria-label="Charges of ${esc(u.name)}">${icon('layers')}</button><button class="icon-btn sm" data-act="lgEdit"`);
  return h}}
A.chEdit=d=>{const u=(ui.logins||[]).find(x=>x.id===d.id);if(!u) return;const sel=(ui.logins||[]).filter(x=>x.id!==u.id&&u.charges&&x.charges===u.charges).map(x=>x.id);openModal({type:'chEdit',u,d:{sel,q:''}})};
{const prev=v6Modal;v6Modal=(m,busy)=>{if(m.type!=='chEdit') return prev(m,busy);const u=m.u,d=m.d;const q=norm(d.q||'');
  const list=(ui.logins||[]).filter(x=>x.id!==u.id&&x.active).filter(x=>!q||norm([x.username,x.name,lgRole(x),projLabel(x.projectId)].join(' ')).includes(q)).sort((a,b)=>(a.role===b.role?0:a.role==='hq'?-1:1)||String(a.username).localeCompare(b.username));
  return wrap('Charges of '+esc(u.name),`<p class="small muted"><b class="mono">${esc(String(u.username).toUpperCase())}</b> · ${esc(lgRole(u))}${u.projectId?' · '+esc(projLabel(u.projectId)):''}. Tick the other logins this same person holds — HQ and site. He can then switch between them from the menu (My charges) without signing out. Each login keeps its own rights.</p>
   <div class="search-inp">${icon('search')}<input class="inp sm" id="f-modal-d-q" placeholder="Name, username or site" data-bind="modal.d.q" data-rerender="1" value="${esc(d.q||'')}"></div>
   <div class="msg-people" style="max-height:340px">${list.map(x=>{const on=d.sel.includes(x.id);const busyElse=x.charges&&x.charges!==u.charges;return `<label class="msg-p ${on?'on':''}"><input type="checkbox" data-act-change="chPick" data-id="${esc(x.id)}" ${on?'checked':''}><span class="av">${esc((x.name||'?').charAt(0).toUpperCase())}</span><span class="grow"><b>${esc(x.name)}</b><small class="mono">${esc(String(x.username).toUpperCase())}</small></span><span class="msg-proj"><b>${x.role==='hq'?'HQ':esc(projCodeOnly(x.projectId)||projCode(x.projectId))}</b><small>${esc(lgRole(x))}${busyElse?' · linked to others':''}</small></span></label>`}).join('')||'<p class="small muted" style="padding:10px">No login matches.</p>'}</div>
   <p class="small">${d.sel.length?`<b>${d.sel.length}</b> other login${d.sel.length===1?'':'s'} linked`:'No other logins linked'}</p>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="chSave" ${busy}>${icon('check')} Save charges</button>`)}}
CH.chPick=el=>{const d=ui.modal.d;const id=el.dataset.id;d.sel=el.checked?[...new Set(d.sel.concat(id))]:d.sel.filter(x=>x!==id);render()};
A.chSave=async()=>{const m=ui.modal;if(await run(()=>api('/api/logins/charges',{id:m.u.id,with:m.d.sel}),'Charges saved')!==false){closeModal();lgLoad()}};

document.head.insertAdjacentHTML('beforeend',`<style>
.ch-box{margin:8px 14px 0;padding:10px;border-radius:12px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12)}
.ch-box>small{display:block;font-size:10px;letter-spacing:.08em;text-transform:uppercase;opacity:.65;margin-bottom:6px}
.ch-now{font-size:12px;display:flex;align-items:center;gap:6px;color:#9fe3b0;margin-bottom:4px}
.ch-btn{display:flex;flex-wrap:wrap;align-items:center;gap:6px;width:100%;text-align:left;border:0;background:transparent;color:inherit;font:inherit;font-size:12.5px;padding:6px 4px;border-radius:8px;cursor:pointer}
.ch-btn:hover{background:rgba(255,255,255,.1)}
.ch-btn small{width:100%;padding-left:18px;opacity:.6;font-family:ui-monospace,monospace;font-size:10.5px}
.ch-also{color:var(--accent,#1f6fd1);font-weight:600}
</style>`);
