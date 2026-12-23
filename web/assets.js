'use strict';
/* ================= COMPANY ASSETS (9.65.0) =================
   One page with everything the company has, where it is and how much: material lying in the HQ store and in
   every site / factory store (balance in stock), and infrastructure and vehicles at each site. Everything is
   shown at once; typing in the search box narrows it letter by letter (item, size, category, store, site,
   number). HQ: administrator and anyone who can see stores, site stock, reports or infrastructure.
   A site login sees what is at his own site. */
const caCan=()=>ui.role==='site'||isAdm()||['store','sitestock_edit','reports','fleet_view','fleet_edit','rates_view','demands_view'].some(can);
function caRows(){const site=ui.role==='site',pid=site?siteProject():'';const rows=[];
  if(!site) for(const k in D.stock){const s=D.stock[k];if(num(s.bal)>1e-9) rows.push({kind:'mat',key:k,desc:s.desc,spec:s.spec||'',unit:s.unit||'',cat:s.cat||s.category||classify(s.desc,s.spec).cat,qty:num(s.bal),where:'HQ store',pid:''})}
  for(const p in D.site){if(site&&p!==pid) continue;for(const k in D.site[p]){const r=D.site[p][k];if(num(r.bal)>1e-9) rows.push({kind:'mat',key:k,desc:r.desc,spec:r.spec||'',unit:r.unit||'',cat:r.cat||r.category||classify(r.desc,r.spec).cat,qty:num(r.bal),where:projName(p),pid:p})}}
  for(const a of S.assets||[]){if(a.kind==='accom') continue;if(a.active===false||a.status==='disposed'||a.status==='sold'||a.status==='returned') continue;if(site&&a.projectId!==pid) continue;
    rows.push({kind:a.kind==='vehicle'?'veh':'infra',id:a.id,desc:a.kind==='vehicle'?[a.type,a.regNo].filter(Boolean).join(' · '):(a.name||a.type||''),spec:a.kind==='vehicle'?(a.name&&a.name!==a.type&&a.name!==a.regNo?a.name:''):[a.type&&a.type!==a.name?a.type:'',a.regNo,a.make,a.capacity].filter(Boolean).join(' · '),
      unit:a.kind==='vehicle'?'Nos':(a.unit||'Nos'),cat:a.kind==='vehicle'?'Vehicles':(a.category||(typeof icGuess==='function'?icGuess(a):'')||'Infrastructure'),qty:num(a.qty)||1,where:a.projectId?projName(a.projectId):'HQ / common',pid:a.projectId||'',own:a.own==='hired'?'Hired':'Owned'})}
  return rows}
const CA_KIND={mat:['Material','blue'],infra:['Infrastructure','violet'],veh:['Vehicle','amber']};
function vAssets(){const all=caRows();const q=norm(ui.f.caq||'');const k=ui.f.cak||'';const w=ui.f.caw||'';
  const words=q.split(' ').filter(Boolean);
  const hay=r=>norm([r.desc,r.spec,r.unit,typeof catName==='function'&&r.kind==='mat'?catName(r.cat):r.cat,r.where,CA_KIND[r.kind][0],r.own||''].join(' '));
  let rows=all.filter(r=>(!k||r.kind===k)&&(!w||r.where===w)&&(!words.length||words.every(x=>hay(r).includes(x))));
  rows.sort((a,b)=>String(a.desc).localeCompare(String(b.desc))||String(a.spec).localeCompare(String(b.spec))||a.where.localeCompare(b.where));
  const places=[...new Set(all.map(r=>r.where))].sort((a,b)=>a==='HQ store'?-1:b==='HQ store'?1:a.localeCompare(b));
  const rate=r=>r.kind==='mat'&&typeof seeRates==='function'&&seeRates()&&D.rateOf?num(D.rateOf(r.key)):0;const val=sum(rows,r=>rate(r)*r.qty);
  const n=x=>all.filter(r=>r.kind===x).length;const shown=rows.slice(0,800);
  // the same item in several stores: total across them
  const tot={};for(const r of rows) if(r.kind==='mat'){const t=tot[r.key]||(tot[r.key]={q:0,n:0});t.q+=r.qty;t.n++}
  return `<div class="toolbar ca-bar"><div class="search-inp grow">${icon('search')}<input class="inp" id="f-caq" placeholder="Type to search — item, size, category, store or site (e.g. DI pipe 150, laptop, Factory)" data-bind="f.caq" data-rerender="1" value="${esc(ui.f.caq||'')}" autocomplete="off"></div>
    ${seg('cak',[['','All ('+all.length+')'],['mat','Material ('+n('mat')+')'],['infra','Infrastructure ('+n('infra')+')'],['veh','Vehicles ('+n('veh')+')']],k)}
    ${places.length>1?`<select class="inp auto" id="f-caw" data-bind="f.caw" data-rerender="1" aria-label="Store or site"><option value="">All stores and sites</option>${places.map(p=>`<option ${w===p?'selected':''}>${esc(p)}</option>`).join('')}</select>`:''}
    <button class="btn" data-act="caXlsx">${icon('dl')} Download</button></div>
   <section class="card"><div class="card-h"><h2>${q||k||w?'Found':'Everything the company has'}</h2><span class="sub">${rows.length} line${rows.length===1?'':'s'}${q?` for “${esc(ui.f.caq)}”`:''}${val?' · stock value '+money0(val):''}</span></div>
   ${shown.length?`<div class="tw"><table class="t ca-t"><thead><tr><th>Item</th><th>Type · category</th><th class="num">Available</th><th>Unit</th><th>Store / site</th>${val?'<th class="num">Value</th>':''}</tr></thead><tbody>
   ${shown.map(r=>{const t=r.kind==='mat'&&tot[r.key]&&tot[r.key].n>1?tot[r.key]:null;return `<tr><td><b>${esc(r.desc)}</b>${r.spec?`<small class="muted block">${esc(r.spec)}</small>`:''}</td>
     <td><span class="chip ${CA_KIND[r.kind][1]} plain">${CA_KIND[r.kind][0]}</span> <small class="muted">${esc(r.kind==='mat'&&typeof catName==='function'?catName(r.cat):r.cat)}${r.own?' · '+esc(r.own):''}</small></td>
     <td class="num mono"><b>${fq(Math.round(r.qty*1000)/1000)}</b>${t?`<small class="muted block" title="In all stores">all stores ${fq(Math.round(t.q*1000)/1000)}</small>`:''}</td><td>${esc(r.unit)}</td>
     <td>${r.where==='HQ store'?`<span class="chip green plain">${icon('box','xs')} HQ store</span>`:`<span class="chip plain">${esc(r.where)}</span>`}</td>${val?`<td class="num mono">${rate(r)?money0(rate(r)*r.qty):'—'}</td>`:''}</tr>`}).join('')}</tbody></table></div>${rows.length>shown.length?`<div class="card-f small muted">Showing the first ${shown.length} of ${rows.length}. Type to narrow down.</div>`:''}`
   :`<div class="card-b">${emptyBox('',q?'Nothing matches “'+esc(ui.f.caq)+'”':'Nothing recorded yet',q?'Try fewer letters, another spelling, or the size only.':'Stock received in the stores, and infrastructure and vehicles added at the sites, appear here.')}</div>`}</section>`}
A.caXlsx=()=>{const all=caRows();saveXlsx('company-assets-'+today()+'.xlsx',[{name:'Company assets',rows:[['Kind','Item','Specification / details','Category','Available','Unit','Store / site'],...all.map(r=>[CA_KIND[r.kind][0],r.desc,r.spec,r.kind==='mat'&&typeof catName==='function'?catName(r.cat):r.cat,r.qty,r.unit,r.where])]}])};
HQ_VIEWS.push('assets');SITE_VIEWS.push('s_assets');
Object.assign(TITLES,{assets:['Company assets','Everything the company has — material in every store, infrastructure and vehicles — with quantity and place'],s_assets:['Site assets','Material in your store, infrastructure and vehicles at your site']});
{const prev=view;view=function(){if(ui.view==='assets'||ui.view==='s_assets') return vAssets();return prev.apply(this,arguments)}}
{const prev=viewAllowed;viewAllowed=function(v){if(v==='assets'||v==='s_assets') return caCan();return prev.apply(this,arguments)}}
{const prev=navItems;navItems=function(){const n=prev();if(!caCan()) return n;const site=ui.role==='site';const it={v:site?'s_assets':'assets',l:site?'Site assets':'Company assets',i:'layers'};
  let i=n.findIndex(x=>x.v===(site?'s_stock':'sitestock'));if(i<0) i=n.findIndex(x=>x.v==='grn');if(i<0) i=n.findIndex(x=>x.v==='finditems'||x.v==='find'||x.v==='s_find');n.splice(i<0?Math.min(2,n.length):i+1,0,it);return n}}
