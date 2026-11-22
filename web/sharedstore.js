/* A store shared by more than one project (9.22.0).
   HQ marks a store of one project as also used by other projects (Stores & contractors → edit
   store → "Also used by"). Receipts and stock in that store stay common. Issues are booked
   project-wise: a gate pass to a contractor / head, a return from a head and a consumption report
   say which project they are for, and use that project's contractors and heads. The other project
   sees the issues booked to it under its gate passes, consumption and contractors.
   Server: sharedstore.go. */

const storeSharedWith=(pid,sid)=>{const s=((proj(pid)||{}).stores||[]).find(x=>x.id===(sid||'main'));return ((s&&s.sharedWith)||[]).filter(p=>p!==pid&&proj(p))};
const ssProjShares=pid=>[...new Set(((proj(pid)||{}).stores||[]).flatMap(s=>(s.sharedWith||[]).filter(p=>p!==pid&&proj(p))))];
const ssCode=p=>(proj(p)||{}).code||projName(p);
// "Issue for project" on a gate pass / return from a shared store
function ssForSel(pid,sh,fp){return `<div class="f span2 ss-for"><label>${icon('layers','xs')} Shared store — issue for project</label>${seg('ssfor',[[pid,ssCode(pid)+' (this site)'],...sh.map(p=>[p,ssCode(p)+' · '+(proj(p).name||'')])],fp,'ssFor')}<small class="muted">The contractors and heads below are those of the project chosen; the issue is booked to it.</small></div>`}
A.ssFor=d=>{const md=ui.modal.d;md.forProjectId=d.val===ui.modal.pid?'':d.val;md.headId='';render()};
// consumption report: for which project
function ssConsBox(m){const sh=ssProjShares(m.projectId);if(!sh.length) return '';const d=m.d;const fp=sh.includes(d.forProjectId)?d.forProjectId:m.projectId;
  return `<div class="f full ss-for"><label>${icon('layers','xs')} Consumed for project</label>${seg('ssc',[[m.projectId,ssCode(m.projectId)+' (this site)'],...sh.map(p=>[p,ssCode(p)+' · '+(proj(p).name||'')])],fp,'ssConsFor')}<small class="muted">Material comes out of the shared store; the consumption is booked to the project chosen.</small></div>`}
A.ssConsFor=d=>{const m=ui.modal;m.d.forProjectId=d.val===m.projectId?'':d.val;render()};
// store window (HQ): the projects that use this store too
function ssStoreBox(m){const d=m.d;const others=S.projects.filter(p=>p.id!==m.pid&&p.active!==false).sort((a,b)=>String(a.code).localeCompare(b.code));
  if(ui.role!=='hq') return (d.sharedWith||[]).length?`<p class="small"><b>${icon('layers','xs')} Also used by:</b> ${esc(d.sharedWith.map(ssCode).join(', '))} (set at HQ)</p>`:'';
  return `<div class="f full"><label>${icon('layers','xs')} Also used by other projects <span class="muted small">— receiving and stock stay common; issues are booked project-wise</span></label>
   <div class="proj-pick">${others.map(p=>{const on=(d.sharedWith||[]).includes(p.id);return `<label class="perm sm ${on?'on':''}"><input type="checkbox" data-act-change="ssShare" data-p="${esc(p.id)}" ${on?'checked':''}><span><b>${esc(p.code||'')}</b><small>${esc(p.name||'')}</small></span></label>`}).join('')||'<p class="small muted">No other projects.</p>'}</div></div>`}
CH.ssShare=el=>{const d=ui.modal.d;const p=el.dataset.p;d.sharedWith=el.checked?[...new Set((d.sharedWith||[]).concat(p))]:(d.sharedWith||[]).filter(x=>x!==p);render()};
// stores list: show sharing; the other project sees the shared store it uses
{const prev=storesSection;storesSection=function(pid){let h=prev.apply(this,arguments);
  for(const s of (proj(pid)||{}).stores||[]) if((s.sharedWith||[]).length) h=h.replace(`<b>${esc(s.name)}</b>`,`<b>${esc(s.name)}</b> <span class="chip violet plain" title="Receiving and stock common; issues booked project-wise">${icon('layers','xs')} Shared with ${esc(s.sharedWith.map(ssCode).join(', '))}</span>`);
  const uses=S.projects.filter(p=>p.id!==pid).flatMap(p=>((p.stores||[]).filter(s=>(s.sharedWith||[]).includes(pid)).map(s=>({p,s}))));
  if(uses.length) h+=`<section class="card"><div class="card-h"><h2>${icon('layers')} Shared stores this site uses</h2></div><div class="card-b">${uses.map(({p,s})=>`<p><b>${esc(s.name)}</b> of ${esc(p.code)} · ${esc(p.name||'')}${s.place?' — '+esc(s.place):''}<br><small class="muted">Material for this site is received and kept there. Issues and consumption booked to ${esc(ssCode(pid))} show under this site's gate passes, consumption and contractors.</small></p>`).join('')}</div></section>`;
  return h}}
document.head.insertAdjacentHTML('beforeend','<style>.ss-for{padding:10px 12px;border-radius:12px;background:color-mix(in srgb,#7c4dff 7%,transparent);border:1px dashed color-mix(in srgb,#7c4dff 40%,transparent)}</style>');
