'use strict';
/* Club demands (9.38.0).
   A demand can be the RUNNING DEMAND of its site: every demand the site raises
   afterwards is added into it by itself (after pre-check, when pre-check is on).
   Older demands of the site can be merged into it by hand. Only items not yet
   being bought move across; items ordered, delivered or rejected stay on their
   own demand. On the running demand, items that are ordered, delivered, bought in
   cash or rejected drop out of view (Show done items brings them back).
   The server does the merging (clubbing.go). */
const clubCan=pid=>ui.role==='hq'?(isAdm()||can('demands_approve')||can('demands_precheck')):(!ui.preview&&!!ui.me&&(ui.me.siteHead||ui.me.siteRole==='pm')&&siteProject()===pid);
const clubRunning=pid=>S.indents.find(x=>x.clubOpen&&!x.cancelled&&x.projectId===pid);
const clubIsHub=i=>!!(i&&(i.clubOpen||(i.mergedFrom||[]).length));
function clubDone(i,l){if(l.status==='rejected'||l.boughtCash) return true;const s=lineInfo(i,l).st;return s==='rejected'||s==='po'||s==='transit'||s==='delivered'}
const CLUB_BUSY=['poId','poNo','rfqId','rfqNo','transferId','fromStock','buyVia','boughtCash','cashId','cashNo','emgPo','jwVendor'];
function clubFreeLines(b){const idx=typeof crtIndex==='function'?crtIndex():{};return (b.lines||[]).filter(l=>(!l.status||['pending','hold','approved'].includes(l.status))&&!CLUB_BUSY.some(k=>l[k])&&!idx[b.id+'|'+l.id]&&!((D.lineDisp||{})[b.id+'|'+l.id]||[]).length)}
function clubWhyNot(a,b){if(b.cancelled) return 'cancelled';if(b.emergency) return 'emergency purchase';if(b.clubOpen) return 'it is a running demand';if(pcPending(b)) return 'waiting for pre-check';if(amendIsOpen(b)) return 'sent back to site';if(!clubFreeLines(b).length) return 'all its items are already being bought or are done';return ''}

{const prev=indentStatus;indentStatus=function(ind){if(ind&&ind.mergedInto) return {label:'Merged into '+(ind.mergedIntoNo||'another demand'),tone:'plain',pct:1};return prev.apply(this,arguments)}}
// hide done items on a running / merged demand
{const prev=lineCard;lineCard=function(i,l){if(clubIsHub(i)&&!ui.f.clubDone&&clubDone(i,l)) return '';const h=prev.apply(this,arguments);
  return l.fromMr?h+`<div class="cl-strip club-from">${icon('layers','xs')} <span class="small">From <b>${esc(l.fromMr)}</b>${l.requestedBy?' · asked by '+esc(l.requestedBy):''}${l.requiredBy?' · needed by '+fd(l.requiredBy):''}</span></div>`:h}}

function clubCard(i,siteMode){const own=clubCan(i.projectId);const run=clubRunning(i.projectId);const mf=i.mergedFrom||[];const parts=i.mergedPart||[];
  if(i.mergedInto) return `<section class="card club-card"><p class="ro-note">${icon('layers','xs')} <span><b>Merged into ${esc(i.mergedIntoNo||'')}</b> — its items are now on that demand.</span><button class="btn sm" data-act="go" data-v="${siteMode?'s_indent':'indent'}" data-p="${esc(i.mergedInto)}">Open ${esc(i.mergedIntoNo||'')}</button></p></section>`;
  if(i.cancelled||i.emergency) return '';
  const done=i.clubOpen||mf.length?(i.lines||[]).filter(l=>clubDone(i,l)).length:0;
  const fromList=mf.length?`<div class="chips club-chips"><span class="small muted">Merged in:</span>${mf.map(x=>`<span class="chip">${esc(x.no)} · ${x.lines} item${x.lines===1?'':'s'}${x.auto?' · auto':''}</span>`).join('')}</div>`:'';
  const partNote=parts.length?`<p class="small muted">${icon('layers','xs')} ${parts.map(x=>`${x.lines} item${x.lines===1?'':'s'} moved to <b>${esc(x.no)}</b>`).join('; ')}. The items left here were already being bought or are done.</p>`:'';
  const doneT=done?`<label class="check small"><input type="checkbox" data-bind="f.clubDone" data-rerender="1" ${ui.f.clubDone?'checked':''}> Show done items (${done} ordered / delivered / rejected)</label>`:'';
  if(i.clubOpen) return `<section class="card club-card on"><div class="club-h">${icon('layers')}<div class="grow"><b>Running demand of ${esc(projName(i.projectId))}</b><small class="block muted">Every new demand of this site is added here by itself${S.config.precheck===false?'':' once pre-checked'}. Items ordered, delivered, bought in cash or rejected drop off this list.${i.clubByName?' Started by '+esc(i.clubByName)+' on '+fdt(i.clubSince)+'.':''}</small></div>
    ${own?`<div class="row tight"><button class="btn sm primary" data-act="clubMerge" data-id="${esc(i.id)}">${icon('plus')} Merge other demands</button><button class="btn sm" data-act="clubSet" data-id="${esc(i.id)}" data-on="0">Stop running</button></div>`:''}</div>${fromList}${doneT}</section>`;
  if(!own&&!mf.length&&!parts.length) return '';
  // 9.46.0: folded — only needed to combine demands into one running demand
  if(!mf.length&&!parts.length) return `<details class="club-fold"><summary>${icon('layers','xs')} Club demands… <span class="muted small">(optional — combine this site's demands into one running demand)</span></summary><div class="club-h"><div class="grow"><small class="muted">${run?`The running demand of this site is <b>${esc(run.no)}</b>.`:'New demands of the site would be added into this one by themselves. Not needed for buying — the site cart already shows all demands of the site together.'}</small></div><div class="row tight"><button class="btn sm" data-act="clubMerge" data-id="${esc(i.id)}">${icon('plus')} Merge other demands into this</button><button class="btn sm" data-act="clubSet" data-id="${esc(i.id)}" data-on="1">Make this the running demand</button></div></div></details>`;
  return `<section class="card club-card"><div class="club-h">${icon('layers')}<div class="grow"><b>Club demands</b><small class="block muted">${run?`The running demand of this site is <b>${esc(run.no)}</b>.`:'Gather the demands of this site into one demand.'}</small></div>
    ${own?`<div class="row tight"><button class="btn sm" data-act="clubMerge" data-id="${esc(i.id)}">${icon('plus')} Merge other demands into this</button><button class="btn sm primary" data-act="clubSet" data-id="${esc(i.id)}" data-on="1">Make this the running demand</button></div>`:''}</div>${fromList}${partNote}${mf.length?doneT:''}</section>`}
{const prev=vIndent;vIndent=function(siteMode){const h=prev.apply(this,arguments);const i=S.indents.find(x=>x.id===ui.param);if(!i) return h;const c=clubCard(i,siteMode);if(!c) return h;
  const k=h.indexOf('</section>');return k<0?h+c:h.slice(0,k+10)+c+h.slice(k+10)}}

A.clubSet=d=>{const i=S.indents.find(x=>x.id===d.id);if(!i) return;const on=d.on==='1';const run=clubRunning(i.projectId);
  confirmBox({title:on?'Make '+i.no+' the running demand':'Stop running '+i.no,yes:on?'Make it running':'Stop',body:on?`<p>Every <b>new</b> demand raised by ${esc(projName(i.projectId))} will be added into <b>${esc(i.no)}</b> by itself${S.config.precheck===false?'':' once it is pre-checked'}. Items already being bought stay on their own demand.</p>${run?`<p class="small muted">${esc(run.no)} stops being the running demand.</p>`:''}<p class="small muted">Demands already raised are not moved — use <b>Merge other demands</b> for them.</p>`:`<p>New demands of the site will stay separate again. Items already merged stay on ${esc(i.no)}.</p>`,
    onYes:async()=>{await run_(()=>api('/api/indents/club',{id:i.id,on}),on?i.no+' is now the running demand':'Stopped')}})};
const run_=(f,msg)=>run(f,msg);
A.clubMerge=d=>{const i=S.indents.find(x=>x.id===d.id);if(!i) return;openModal({type:'clubMerge',d:{into:i.id,sel:{}}})};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='clubMerge') return prev.apply(this,arguments);const busy=ui.busy?'disabled':'';const a=S.indents.find(x=>x.id===m.d.into);
  const cand=S.indents.filter(b=>b.id!==a.id&&b.projectId===a.projectId&&!b.cancelled&&!b.emergency).sort((x,y)=>String(y.date).localeCompare(String(x.date))||(y.at||0)-(x.at||0));
  const n=cand.filter(b=>m.d.sel[b.id]&&!clubWhyNot(a,b)).length;
  const rows=cand.map(b=>{const why=clubWhyNot(a,b);const fr=clubFreeLines(b);const all=(b.lines||[]).length;
    return `<label class="cm-row ${m.d.sel[b.id]&&!why?'on':''} ${why?'dis':''}"><input type="checkbox" data-act="clubTick" data-id="${esc(b.id)}" ${m.d.sel[b.id]&&!why?'checked':''} ${why?'disabled':''}>
      <span class="grow"><b>${esc(b.no)}</b> <span class="muted small">${fd(b.date)} · ${esc(b.requestedBy||b.createdByName||'')}</span>
      <small class="block ${why?'muted':''}">${why?'Cannot merge — '+esc(why):`${fr.length} of ${all} item${all===1?'':'s'} will move: ${esc(fr.slice(0,4).map(l=>l.desc).join(', '))}${fr.length>4?'…':''}${fr.length<all?' · the rest stay (already being bought / done)':''}`}</small></span>${chip(indentStatus(b))}</label>`}).join('');
  return wrap(`${icon('layers')} Merge demands into ${esc(a.no)}`,`<p class="small muted">Demands of <b>${esc(projName(a.projectId))}</b>. The items not yet being bought move to <b>${esc(a.no)}</b>, each showing which demand it came from. A demand left with nothing is closed as "Merged into ${esc(a.no)}".</p>
    ${cand.length?`<div class="cm-list">${rows}</div>`:'<p class="muted">No other open demand of this site.</p>'}`,
    `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="clubMergeSave" ${busy} ${n?'':'disabled'}>${icon('layers')} Merge ${n||''} demand${n===1?'':'s'}</button>`,'wide')}}
A.clubTick=d=>{const s=ui.modal.d.sel;s[d.id]=!s[d.id];render()};
A.clubMergeSave=async()=>{const m=ui.modal;const a=S.indents.find(x=>x.id===m.d.into);const from=Object.keys(m.d.sel).filter(id=>m.d.sel[id]&&!clubWhyNot(a,S.indents.find(x=>x.id===id)||{cancelled:true}));if(!from.length) return toast('Tick the demands to merge.','err');
  let res;const ok=await run(async()=>{res=await api('/api/indents/merge',{into:a.id,from});return res});
  if(ok){closeModal();toast(`${res.moved} item${res.moved===1?'':'s'} merged into ${a.no}`+((res.skipped||[]).length?' · '+res.skipped.length+' skipped: '+res.skipped[0]:''))}};
