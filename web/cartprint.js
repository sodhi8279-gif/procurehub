'use strict';
/* Print / Excel of a purchase cart (9.41.0): every item with where it stands,
   grouped by status, as on the cart page. */
function cpRows(c){const rs=crtRows(c).filter(r=>r.l&&(!c.auto||scShow(r)));const order=SC_ST.map(x=>x[0]);const g={};
  for(const r of rs){const k=['delivered','rejected','gone'].includes(r.info.st)?'end':scStOf(r.info.st);(g[k]=g[k]||[]).push(r)}
  return order.concat('end').filter(k=>g[k]).map(k=>[k==='end'?'Received / closed':scStName(k),g[k].sort((a,b)=>String(a.ind.no).localeCompare(String(b.ind.no))||String(a.l.desc).localeCompare(String(b.l.desc)))])}
function cpTitle(c){return c.auto?'Site cart · '+projName(c.pid):(c.no+(c.name?' · '+c.name:''))}
A.crtPrint=d=>{const c=S.carts.find(x=>x.id===d.id);if(!c) return;const gs=cpRows(c);const n=gs.reduce((s,g)=>s+g[1].length,0);if(!n) return toast('Nothing in the cart to print.','err');
  const td='border:1px solid #9aa5b4;padding:4px 6px;font-size:11.5px;vertical-align:top';const sites=[...new Set(gs.flatMap(g=>g[1].map(r=>r.pid)))];let i=0;
  printHtml(cpTitle(c),`<div style="font-family:Cambria,Georgia,serif"><div style="display:flex;justify-content:space-between;gap:20px"><div><div style="font-size:19px;font-weight:700">${esc(company())}</div><div>${c.auto?esc(projLabel(c.pid)):esc(sites.map(projName).join(', '))}</div></div>
   <div style="text-align:right"><div style="font-size:16px;font-weight:700">PURCHASE CART — ITEMS &amp; STATUS</div><div>${esc(cpTitle(c))}</div><div>As on ${fd(today())} · ${n} item${n===1?'':'s'}</div></div></div>
   <div style="margin:8px 0;font-size:12px">${gs.map(g=>`<b>${esc(g[0])}</b>: ${g[1].length}`).join(' &nbsp;·&nbsp; ')}</div>
   <table style="width:100%;border-collapse:collapse"><thead><tr style="background:#eef2f7">${['#','Item','Specification',...(c.auto?[]:['Site']),'Demand','Raised','Needed by','Qty','Received','Status','Note'].map(x=>`<th style="${td};text-align:left">${x}</th>`).join('')}</tr></thead>
   <tbody>${gs.map(([name,rs])=>`<tr><td colspan="${c.auto?10:11}" style="${td};background:#f6f7fa"><b>${esc(name)}</b> — ${rs.length} item${rs.length===1?'':'s'}</td></tr>${rs.map(r=>`<tr><td style="${td}">${++i}</td><td style="${td}"><b>${esc(r.l.desc)}</b></td><td style="${td}">${esc(r.l.spec||'')}</td>${c.auto?'':`<td style="${td}">${esc(projCode(r.pid))}</td>`}
     <td style="${td};white-space:nowrap">${esc(r.ind.no)}</td><td style="${td};white-space:nowrap">${fd(r.ind.date)}</td><td style="${td};white-space:nowrap">${fd(r.l.requiredBy||r.ind.requiredBy)}</td><td style="${td};text-align:right;white-space:nowrap">${fq(r.need)} ${esc(r.l.unit)}</td><td style="${td};text-align:right;white-space:nowrap">${num(r.info.del)>0?fq(r.info.del)+' '+esc(r.l.unit):'—'}</td>
     <td style="${td}">${esc(r.info.label||'')}</td><td style="${td}">${esc([r.it.note,r.l.buyViaNote,r.l.hqNote].filter(Boolean).filter((x,j,a)=>a.indexOf(x)===j).join(' · '))}</td></tr>`).join('')}`).join('')}</tbody></table>
   <div style="margin-top:28px;display:flex;justify-content:space-between;font-size:12px"><span>Printed by ${esc((ui.me&&ui.me.name)||'')}</span><span>Purchase manager</span><span>Approved by</span></div></div>`)};
A.crtXlsx=d=>{const c=S.carts.find(x=>x.id===d.id);if(!c) return;const gs=cpRows(c);if(!gs.length) return toast('Nothing in the cart.','err');let i=0;
  const rows=[[company()],[`Purchase cart — items & status · ${cpTitle(c)}`],['As on '+fd(today())],[],['#','Status','Item','Specification','Site','Demand','Raised','Needed by','Qty','Unit','Received','Where it stands','Note']];
  for(const [name,rs] of gs) for(const r of rs) rows.push([++i,name,r.l.desc,r.l.spec||'',projName(r.pid),r.ind.no,r.ind.date||'',r.l.requiredBy||r.ind.requiredBy||'',num(r.need),r.l.unit,num(r.info.del)||0,r.info.label||'',[r.it.note,r.l.buyViaNote,r.l.hqNote].filter(Boolean).join(' · ')]);
  saveXlsx((c.auto?'Site-cart-'+projCode(c.pid):String(c.no).replace(/\//g,'-'))+'-'+today()+'.xlsx',[{name:'Cart',rows}])};
Object.assign(ACT_PERM,{crtPrint:CRT_PERM,crtXlsx:CRT_PERM});
