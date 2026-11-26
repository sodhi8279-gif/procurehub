/* Price check (9.28.0).
   Type an item (and size if wanted) and see the rates it was bought at for each site: last rate
   with date and vendor, lowest, highest and average, how many purchases and how much quantity.
   (Changed: shows the last 5 prices at each site, no dates to choose.)
   Sources: purchase orders (normal and emergency; each line booked to the sites in its demand,
   or the PO's site, else HQ store) and cash purchases (not drafts or rejected ones). Rates are
   per unit, excluding GST, after any discount. Optional From date. Excel download of every record.
   HQ, for people who may see rates. */

Object.assign(TITLES,{pricecheck:['Price check','Rates an item was bought at, site by site']});
HQ_VIEWS.push('pricecheck');Object.assign(VIEW_PERM,{pricecheck:['rates_view','quotes_enter','compare_approve','po_issue','__admin']});
{const prev=view;view=function(){if(ui.role==='hq'&&ui.view==='pricecheck') return vPriceCheck();return prev()}}
{const prev=navItems;navItems=function(){const n=prev();
  if(ui.role==='hq'&&seeRates()){const i=n.findIndex(x=>x.v==='reports');n.splice(i>=0?i+1:n.length,0,{v:'pricecheck',l:'Price check',i:'tag'})}return n}}

const PC_HQ='__hq';
let PCI=null,PCrev=null;
// every purchase record: {k,desc,spec,unit,cat,site,at,src,no,vendor,qty,rate,disc,listRate,gst,emg}
function pcIndex(){if(PCI&&PCrev===D) return PCI;const out=[];
  const fix=(l,r)=>{const fx=typeof rateUnitFix==='function'?rateUnitFix(l.desc,l.cat||l.category,l.unit,r):null;return fx?fx.rate:r};
  for(const p of S.pos){if(p.status==='cancelled'||p.ratesHidden) continue;const at=Date.parse(p.date)||p.at||0;const vn=p.vendorName||(vend(p.vendorId)||{}).name||'';
    for(const l of p.lines||[]){const r=num(l.rate);if(!(r>0)) continue;const base={k:itemKey(l.desc,l.spec,l.unit),desc:l.desc,spec:l.spec||'',unit:l.unit||'',cat:l.cat||l.category||'others',at,src:p.emergency?'Emergency PO':'PO',no:p.no||'',id:p.id,vendor:vn,rate:fix(l,r),disc:num(l.disc),listRate:num(l.listRate),gst:num(l.gst)};
      const by={};for(const s of l.srcs||[]) if(s.projectId) by[s.projectId]=(by[s.projectId]||0)+num(s.qty);
      const sites=Object.keys(by);if(sites.length) for(const s of sites) out.push({...base,site:s,qty:by[s]});
      else out.push({...base,site:p.projectId||PC_HQ,qty:num(l.qty)})}}
  for(const c of S.cashbuys||[]){if(c.status==='draft'||c.status==='rejected') continue;const at=Date.parse(c.date)||c.at||0;const site=c.location==='hq'?(c.projectId||PC_HQ):(c.projectId||PC_HQ);
    for(const l of c.lines||[]){const r=num(l.rate);if(!(r>0)) continue;
      out.push({k:itemKey(l.desc,l.spec,l.unit),desc:l.desc,spec:l.spec||'',unit:l.unit||'',cat:l.cat||l.category||'others',site,at,src:'Cash purchase',no:c.no||'',id:c.id,vendor:c.shop||'',qty:num(l.qty),rate:fix(l,r),disc:num(l.disc),listRate:num(l.listRate),gst:num(l.gst)})}}
  out.sort((a,b)=>b.at-a.at);PCI=out;PCrev=D;return out}

const pcFrom=x=>x.src==='PO'&&/^PO/i.test(x.no)?x.no:x.src+' '+x.no;
const pcGstAmt=x=>Math.round(x.rate*num(x.gst))/100;
const pcSite=s=>s===PC_HQ?'HQ store':projLabel(s);
function pcFind(){const q=norm(ui.f.pcq||'');if(!q) return [];const toks=q.split(' ').filter(Boolean);
  return pcIndex().filter(x=>{const t=norm(x.desc+' '+x.spec+' '+catName(x.cat));return toks.every(w=>t.includes(w))})}
// group the records by item, then by site (records are newest first)
function pcGroups(recs){const items={};
  for(const x of recs){const it=items[x.k]||(items[x.k]={k:x.k,desc:x.desc,spec:x.spec,unit:x.unit,cat:x.cat,n:0,sites:{}});it.n++;
    (it.sites[x.site]=it.sites[x.site]||{site:x.site,recs:[]}).recs.push(x)}
  return Object.values(items).map(it=>{const sites=Object.values(it.sites).map(s=>Object.assign(s,{last5:s.recs.slice(0,5)}));
    sites.sort((a,b)=>a.recs[0].rate-b.recs[0].rate);return Object.assign(it,{sites})}).sort((a,b)=>b.n-a.n)}

function vPriceCheck(){if(!seeRates()) return '<section class="card"><div class="card-b"><p class="muted">You do not have the right to see rates.</p></div></section>';
  const f=ui.f;const groups=pcGroups(pcFind());const shown=groups.slice(0,12);
  const bar=`<section class="card"><div class="card-b"><div class="f"><label for="f-pcq">Item</label><div class="search-inp" style="max-width:520px">${icon('search')}<input class="inp" id="f-pcq" placeholder="e.g. DI pipe 150, sluice valve, cement" data-bind="f.pcq" data-rerender="1" value="${esc(f.pcq||'')}" autocomplete="off"></div></div>
    <p class="small muted" style="margin:8px 0 0">The last 5 prices at each site, newest first. Per unit, after discount: basic price, GST and price with GST — from purchase orders (including emergency) and cash purchases.</p></div></section>`;
  if(!norm(f.pcq||'')) return bar+`<div class="empty"><p>Type an item name to see its last 5 prices at each site.</p></div>`;
  if(!groups.length) return bar+`<div class="empty"><p>No purchase of “${esc(f.pcq)}” found. Try fewer words.</p></div>`;
  return bar+`<div class="pc-top"><span class="muted small">${groups.length} item${groups.length===1?'':'s'}${groups.length>12?' · showing the 12 bought most often — type more to narrow':''}</span>
    <button class="btn sm" data-act="pcXlsx">${icon('dl')} Excel</button></div>`+shown.map(pcCard).join('')}

function pcCard(it){const n=it.sites.length;const lasts=it.sites.map(s=>s.recs[0].rate);const min=Math.min(...lasts),max=Math.max(...lasts);
  const cell=(x,i)=>x?`<td class="num"><small class="block muted">Basic</small><b class="mono">${money(x.rate)}</b><small class="block">GST ${fq(x.gst)}% ${money(pcGstAmt(x))}</small><small class="block"><b>With GST ${money(x.rate+pcGstAmt(x))}</b></small>${x.disc>0?`<small class="block muted">${money(x.listRate)} less ${fq(x.disc)}%</small>`:''}<small class="block muted">${fd(msDate(x.at))}</small><small class="block muted">${esc(x.vendor||'—')} · ${esc(pcFrom(x))}</small></td>`:'<td class="num muted">—</td>';
  return `<section class="card pc-card"><div class="card-h"><div class="who">${thumb({category:it.cat,desc:it.desc},'sm')}<span><b>${esc(it.desc)}</b><small class="spec-block">${esc(it.spec||'')}${it.spec?' · ':''}per ${esc(it.unit||'unit')}</small></span></div>
    <span class="muted small" style="margin-left:auto">${n} site${n===1?'':'s'}${n>1&&max>min?` · latest prices differ by <b>${money(max-min)}</b> (${Math.round((max-min)/min*100)}%)`:''}</span></div>
   <div class="tw"><table class="t pc-t"><thead><tr><th>Site</th><th class="num">Latest</th><th class="num">2nd</th><th class="num">3rd</th><th class="num">4th</th><th class="num">5th</th></tr></thead><tbody>
   ${it.sites.map(s=>{const r=s.recs[0].rate;const tag=n>1&&r===min?' <span class="chip green plain">lowest</span>':n>1&&r===max?' <span class="chip red plain">highest</span>':'';
     return `<tr><td><b>${esc(pcSite(s.site))}</b>${tag}</td>${[0,1,2,3,4].map(i=>cell(s.last5[i],i)).join('')}</tr>`}).join('')}</tbody></table></div></section>`}

A.pcXlsx=()=>{const g=pcGroups(pcFind());if(!g.length) return toast('Nothing to download.','err');
  const rows=[['Price check — “'+(ui.f.pcq||'')+'” — last 5 prices per site, per unit: basic, GST and with GST'],[],['Item','Size / spec','Unit','Site','#','Date','Basic price','Rate quoted','Disc %','GST %','GST amount','Price with GST','Vendor / shop','From','Qty']];
  for(const it of g) for(const s of it.sites) s.last5.forEach((x,i)=>rows.push([it.desc,it.spec,it.unit,pcSite(s.site),i+1,msDate(x.at),x.rate,x.disc>0?x.listRate:x.rate,x.disc||'',x.gst,pcGstAmt(x),Math.round((x.rate+pcGstAmt(x))*100)/100,x.vendor,pcFrom(x),x.qty]));
  saveXlsx('price-check-'+today()+'.xlsx',[{name:'Last 5 prices',rows}])};
