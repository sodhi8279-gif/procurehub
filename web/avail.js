/* Availability of each demand line across all stores (9.33.0).
   In a demand (from the moment the site raises it, through pre-check and approval), every line
   shows where the same item is lying now: the HQ store and every other site (free stock, not
   already earmarked), plus what the raising site itself holds. HQ can shift it instead of buying:
   "Shift from <site>" makes a site-to-site transfer, "Issue from HQ store" sends it from the HQ store.
   For a line not yet approved the button approves the line and opens the transfer in one go. */

function avOf(ind,l){const k=itemKey(l.desc,l.spec||'',l.unit);let hq=0;try{hq=typeof icHq==='function'?icHq(k):0}catch(e){}if(!hq&&D.stock[k]) hq=D.stock[k].bal||0;
  const sites=Object.entries(D.site).filter(([p,m])=>p!==ind.projectId&&m[k]&&m[k].free>1e-9).map(([p,m])=>[p,Math.round(m[k].free*1000)/1000]).sort((a,b)=>b[1]-a[1]);
  const own=((D.site[ind.projectId]||{})[k]||{}).bal||0;return {k,hq:Math.round(Math.max(0,hq)*1000)/1000,sites,own:Math.round(own*1000)/1000,any:hq>1e-9||sites.length>0}}
const avNeed=l=>num(l.approvedQty??l.qty);
function avStrip(ind,l,hq){if(!hq||l.status==='rejected'||l.rfqId||l.poId||l.fromStock||l.transferId||ind.cancelled||(D.cashSrc&&D.cashSrc[ind.id+'|'+l.id])) return '';const a=avOf(ind,l);const u=esc(l.unit);
  const parts=[];if(a.hq>0) parts.push(`<span class="av-p hq"><b>HQ store</b> ${fq(a.hq)} ${u}</span>`);for(const [p,q] of a.sites.slice(0,4)) parts.push(`<span class="av-p"><b>${esc(projName(p))}</b> ${fq(q)} ${u}</span>`);
  if(a.sites.length>4) parts.push(`<span class="av-p more">+${a.sites.length-4} more site${a.sites.length-4===1?'':'s'}</span>`);
  const own=a.own>0?`<span class="av-own" title="Already at the site that raised this demand">${icon('pin','xs')} Own site has ${fq(a.own)} ${u}</span>`:'';
  if(!a.any) return `<div class="av-strip none">${icon('box','xs')} <span><b>Availability:</b> not in any store — buy new.</span>${own}</div>`;
  const pend=!l.status||l.status==='pending'||l.status==='hold';const canAppr=can('demands_approve')||isAdm();const canMove=can('store')||isAdm();const pcp=typeof pcPending==='function'&&pcPending(ind);const key=ind.id+'|'+l.id;
  // 9.46.0: on the demand page HQ only approves; shifting / issuing is decided in the site cart
  const onDemand=ui.view==='indent';let acts='';if(onDemand&&(pend||l.status==='approved')&&!pcp) acts=`<small class="muted">${pend?'Approve it, then shift or issue it from the site cart':'Shift or issue it from the'} <button class="linkish" data-act="scOpen" data-p="${esc(ind.projectId)}">site cart</button></small>`;
  if(canMove&&!pcp&&!onDemand){if(pend&&canAppr){if(a.sites.length) acts+=`<button class="btn sm" data-act="avShift" data-k="${key}">${icon('swap','xs')} Approve &amp; shift from ${esc(projName(a.sites[0][0])||'site')}</button>`;if(a.hq>0) acts+=`<button class="btn sm" data-act="avIssue" data-k="${key}">${icon('box','xs')} Approve &amp; issue from HQ store</button>`}
    else if(l.status==='approved'){if(a.sites.length) acts+=`<button class="btn sm" data-act="newTransfer" data-k="${key}">${icon('swap','xs')} Shift from ${esc(projName(a.sites[0][0])||'site')}</button>`;if(a.hq>0) acts+=`<button class="btn sm" data-act="issueStock" data-k="${key}">${icon('box','xs')} Issue from HQ store</button>`}}
  const enough=a.hq>=avNeed(l)||a.sites.some(([,q])=>q>=avNeed(l));
  return `<div class="av-strip${enough?' ok':''}">${icon('box','xs')} <span><b>Available in stores:</b></span>${parts.join('')}${own}${enough?`<span class="av-tag">enough for ${fq(avNeed(l))} ${u}</span>`:''}<span class="av-acts">${acts}${pcp?'<small class="muted">shift after pre-check</small>':''}</span></div>`}
// under every line of a demand
{const prev=lineCard;lineCard=function(i,l,hq){return prev.apply(this,arguments)+avStrip(i,l,ui.role==='hq')}}
// pre-check: a table of the lines
{const prev=pcEditor;pcEditor=function(i){const h=prev.apply(this,arguments);const rows=(i.lines||[]).map(l=>({l,a:avOf(i,l)})).filter(x=>x.a.any||x.a.own>0);if(!rows.length) return h+`<section class="card"><div class="card-b small muted">${icon('box','xs')} None of these items is lying in any store — all to be bought.</div></section>`;
  return h+`<section class="card"><div class="card-h"><h2>${icon('box')} Available in stores</h2><span class="sub">Shift instead of buying — the approver can do it right after pre-check</span></div><div class="tw"><table class="t"><thead><tr><th>Item</th><th class="num">Asked</th><th class="num">HQ store</th><th>Other sites (free stock)</th><th class="num">At this site</th></tr></thead><tbody>
   ${rows.map(({l,a})=>`<tr><td><b>${esc(l.desc)}</b> <small>${esc(l.spec||'')}</small></td><td class="num mono">${fq(l.qty)} ${esc(l.unit)}</td><td class="num mono">${a.hq?fq(a.hq):'—'}</td><td><small>${a.sites.map(([p,q])=>`<b>${esc(projName(p))}</b> ${fq(q)}`).join(' · ')||'—'}</small></td><td class="num mono">${a.own?fq(a.own):'—'}</td></tr>`).join('')}</tbody></table></div></section>`}}
// approve the line, then shift / issue
async function avApprove(key){const [iid,lid]=key.split('|');const i=S.indents.find(x=>x.id===iid);const l=i&&(i.lines||[]).find(x=>x.id===lid);if(!l) return false;if(l.status==='approved') return true;
  const r=await run(()=>patchLines(iid,ls=>{const x=ls.find(y=>y.id===lid);if(!x) return;x.status='approved';x.approvedQty=num(x.approvedQty??x.qty);x.approvedAt=Date.now()}),'Line approved');if(r===false) return false;
  for(let n=0;n<20&&!queueLines().some(y=>y.k===key);n++) await new Promise(r=>setTimeout(r,150));return queueLines().some(y=>y.k===key)}
A.avShift=async d=>{if(await avApprove(d.k)) A.newTransfer({k:d.k})};
A.avIssue=async d=>{if(await avApprove(d.k)) A.issueStock({k:d.k})};
Object.assign(ACT_PERM,{avShift:'store',avIssue:'store'});

// demand inbox: how many lines of each demand are lying in some store
const avInbox={v:-1,m:new Map()};
{const prev=view;view=function(){let h=prev.apply(this,arguments);if(ui.role!=='hq'||ui.view!=='demands') return h;
  // 9.45.1: counted once per data change, not on every refresh
  if(avInbox.v!==dataVer){avInbox.v=dataVer;avInbox.m=new Map();for(const i of S.indents){if(i.cancelled) continue;let n=0,s=0;for(const l of i.lines||[]){if(!(!l.status||l.status==='pending'||l.status==='hold'||(l.status==='approved'&&!l.rfqId&&!l.poId&&!l.fromStock&&!l.transferId))) continue;if(avOf(i,l).any) n++;else if(typeof avSim==='function'&&avSim(i,l).length) s++}avInbox.m.set(i.no,[n,s])}}
  return h.replace(/(<span class="docno">)([^<]+)(<\/span>)/g,(all,a,no,b)=>{const c=avInbox.m.get(no);if(!c) return all;const n=c[0];
    return n?all+` <span class="chip green plain av-chip" title="${n} line${n===1?'':'s'} of this demand lying in a store — can be shifted instead of bought">${icon('box','xs')} ${n} in stock</span>`:all})}}
