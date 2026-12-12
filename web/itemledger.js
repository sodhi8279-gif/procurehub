/* Site stock item ledger (9.32.3).
   Clicking an item in site stock opens its ledger: received, issued and balance in date order —
   now also every gate pass to a contractor / works contractor or for repair, and material coming
   back from them — with totals (received, issued, issued to contractors, balance) and a
   contractor-wise table: how much each contractor received, returned, consumed (authenticated)
   and still holds. Excel download. */

const ilHead=(pid,id)=>{for(const p of [pid].concat(S.projects.map(x=>x.id))){const h=projHeads(p,true).find(x=>x.id===id);if(h) return h}return {name:'Contractor'}};
// gate passes into the item history
{const prev=ledgerEvents;ledgerEvents=function(p,k){const ev=prev(p,k).slice();
  for(const g of S.siteissues){if(g.status!=='approved'||g.projectId!==p) continue;const ret=g.kind==='return';if(!ret&&g.dest!=='head'&&g.dest!=='repair') continue;const at=(g.appr&&g.appr.at)||g.at||0;
    for(const l of g.lines||[]){if((l.itemKey||itemKey(l.desc,l.spec,l.unit))!==k) continue;const who=g.dest==='repair'?(g.vendorName||'repair'):ilHead(g.forProjectId||g.projectId,g.headId).name;
      ev.push({at,date:msDate(at),t:(ret?'Received back ':'Issued ')+(g.no||''),s:(ret?'from ':'to ')+who+(g.dest==='repair'&&!ret?' (for repair)':'')+(g.remarks?' · '+g.remarks:''),q:ret?num(l.qty):-num(l.qty),head:g.dest==='head'?g.headId:'',gp:true})}}
  ev.sort((a,b)=>String(a.date).localeCompare(String(b.date))||(a.at-b.at));let bal=0;for(const e of ev){bal+=e.q;e.bal=Math.round(bal*1000)/1000}return ev.reverse()}}
// contractor-wise issues of one item at a site
function ilHeads(p,k){const o={};
  for(const g of S.siteissues){if(g.status!=='approved'||g.projectId!==p||g.dest!=='head'||!g.headId) continue;const ret=g.kind==='return';
    for(const l of g.lines||[]){if((l.itemKey||itemKey(l.desc,l.spec,l.unit))!==k) continue;const r=o[g.headId]||(o[g.headId]={id:g.headId,pid:g.forProjectId||g.projectId,iss:0,back:0,used:0,pend:0,n:0,last:''});
      if(ret) r.back+=num(l.qty);else{r.iss+=num(l.qty);r.n++}const d=msDate((g.appr&&g.appr.at)||g.at||0);if(d>r.last) r.last=d}}
  for(const c of S.consumption){if(!c.headId||!o[c.headId]||c.projectId!==o[c.headId].pid) continue;for(const l of c.lines||[]){if((l.itemKey||itemKey(l.desc,l.spec,l.unit))!==k) continue;if(c.status==='authenticated') o[c.headId].used+=num(l.qty);else if(c.status==='pending') o[c.headId].pend+=num(l.qty)}}
  return Object.values(o).map(r=>Object.assign(r,{h:ilHead(r.pid,r.id),hold:Math.round((r.iss-r.back-r.used)*1000)/1000})).sort((a,b)=>b.iss-a.iss)}
function ilBlock(p,k,r){const ev=ledgerEvents(p,k);const inQ=ev.reduce((s,e)=>s+(e.q>0?e.q:0),0),outQ=ev.reduce((s,e)=>s+(e.q<0?-e.q:0),0);const hs=ilHeads(p,k);const u=esc(r.unit);const f=x=>fq(Math.round(x*1000)/1000);
  const toH=hs.reduce((s,x)=>s+x.iss-x.back,0);
  return `<div class="kpis il-kpis">${[['Received',f(inQ)+' '+u,'all receipts'],['Issued / out',f(outQ)+' '+u,'gate passes, consumption, transfers'],['To contractors',f(toH)+' '+u,hs.length+' contractor'+(hs.length===1?'':'s')+', net of returns'],['Balance',f(r.bal)+' '+u,'in store now']].map(([a,b,c])=>`<div class="kpi"><span class="k">${a}</span><span class="v">${b}</span><span class="d">${c}</span></div>`).join('')}</div>
   ${hs.length?`<div class="lbl">Issued contractor-wise</div><div class="tw"><table class="t il-heads"><thead><tr><th>Contractor</th><th class="num">Received</th><th class="num">Returned</th><th class="num">Consumed</th><th class="num">With him</th><th>Last issue</th><th></th></tr></thead><tbody>
   ${hs.map(x=>`<tr><td><b>${esc(x.h.name||'')}</b><small class="block muted">${esc(HEAD_T[x.h.type]||'')}${x.h.work?' · '+esc(x.h.work):''} · ${x.n} gate pass${x.n===1?'':'es'}</small></td><td class="num mono">${f(x.iss)}</td><td class="num mono">${x.back?f(x.back):'—'}</td><td class="num mono">${x.used?f(x.used):'—'}${x.pend?`<small class="block" style="color:#b26b00">${f(x.pend)} awaiting PM</small>`:''}</td><td class="num mono"><b>${f(x.hold)}</b> ${u}</td><td><small>${fd(x.last)}</small></td>
     <td><button class="btn sm ghost" data-act="headView" data-p="${esc(x.pid)}" data-id="${esc(x.id)}">Open</button></td></tr>`).join('')}</tbody>
   ${hs.length>1?`<tfoot><tr><th>Total</th><th class="num">${f(hs.reduce((s,x)=>s+x.iss,0))}</th><th class="num">${f(hs.reduce((s,x)=>s+x.back,0))}</th><th class="num">${f(hs.reduce((s,x)=>s+x.used,0))}</th><th class="num">${f(hs.reduce((s,x)=>s+x.hold,0))} ${u}</th><th colspan="2"></th></tr></tfoot>`:''}</table></div>`:''}
   <div class="lbl">Received and issued, date by date</div>`}
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;let h=prev.apply(this,arguments);if(!m||m.type!=='ledger') return h;const r=(D.site[m.p]||{})[m.k];if(!r) return h;
  h=h.replace(/(<\/div>\s*)(<div class="tw"><table class="t"><thead><tr><th>Date<\/th><th>Entry<\/th>|<div class="empty sm"><p>No movements yet)/,(all,a,b)=>a+ilBlock(m.p,m.k,r)+b);
  h=h.replace('<span class="spacer"></span><button class="btn" data-act="closeModal">Close</button>',`<span class="spacer"></span><button class="btn" data-act="ilXlsx">${icon('dl')} Excel</button><button class="btn" data-act="closeModal">Close</button>`);
  return wrapTitleFix(h)}}
const wrapTitleFix=h=>h.replace('>Stock history<','>Item ledger<');
A.ilXlsx=()=>{const m=ui.modal;const r=(D.site[m.p]||{})[m.k];if(!r) return;const ev=ledgerEvents(m.p,m.k).slice().reverse();const hs=ilHeads(m.p,m.k);
  const led=[[r.desc+' '+(r.spec||'')+' ('+r.unit+') — '+projLabel(m.p)],[],['Date','Entry','Details','Received','Issued','Balance']];for(const e of ev) led.push([e.date,e.t,e.s||'',e.q>0?e.q:'',e.q<0?-e.q:'',e.bal]);
  const hr=[['Contractor','Type','Received','Returned','Consumed (authenticated)','Awaiting PM','With him','Last issue']];for(const x of hs) hr.push([x.h.name||'',HEAD_T[x.h.type]||'',x.iss,x.back,x.used,x.pend,x.hold,x.last]);
  saveXlsx('item-ledger-'+slug(r.desc+' '+(r.spec||''))+'-'+(projCodeOnly(m.p)||'site')+'.xlsx',[{name:'Ledger',rows:led},{name:'Contractor-wise',rows:hr}])};
