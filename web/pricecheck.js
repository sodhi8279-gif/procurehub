/* Price check (9.28.0).
   Type an item (and size if wanted) and see the rates it was bought at for each site: last rate
   with date and vendor, lowest, highest and average, how many purchases and how much quantity.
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
const pcSite=s=>s===PC_HQ?'HQ store':projLabel(s);
function pcFind(){const q=norm(ui.f.pcq||'');if(!q) return [];const toks=q.split(' ').filter(Boolean);const from=ui.f.pcFrom||'';const to=ui.f.pcTo||'';
  return pcIndex().filter(x=>{const d=msDate(x.at);if(from&&d<from) return false;if(to&&d>to) return false;const t=norm(x.desc+' '+x.spec+' '+catName(x.cat));return toks.every(w=>t.includes(w))})}
// group the records by item, then by site
function pcGroups(recs){const items={};
  for(const x of recs){const it=items[x.k]||(items[x.k]={k:x.k,desc:x.desc,spec:x.spec,unit:x.unit,cat:x.cat,recs:[],sites:{}});it.recs.push(x);
    const s=it.sites[x.site]||(it.sites[x.site]={site:x.site,recs:[],qty:0,amt:0,lo:null,hi:null});s.recs.push(x);s.qty+=x.qty;s.amt+=x.qty*x.rate;
    if(!s.lo||x.rate<s.lo.rate) s.lo=x;if(!s.hi||x.rate>s.hi.rate) s.hi=x}
  return Object.values(items).map(it=>{const sites=Object.values(it.sites).map(s=>Object.assign(s,{last:s.recs[0],avg:s.qty>0?s.amt/s.qty:s.recs.reduce((a,x)=>a+x.rate,0)/s.recs.length}));
    sites.sort((a,b)=>a.last.rate-b.last.rate);return Object.assign(it,{sites})}).sort((a,b)=>b.recs.length-a.recs.length)}

function vPriceCheck(){if(!seeRates()) return '<section class="card"><div class="card-b"><p class="muted">You do not have the right to see rates.</p></div></section>';
  const f=ui.f;const recs=pcFind();const groups=pcGroups(recs);const shown=groups.slice(0,12);
  const bar=`<section class="card"><div class="card-b"><div class="fields" style="align-items:end">
    <div class="f span2"><label for="f-pcq">Item</label><div class="search-inp">${icon('search')}<input class="inp" id="f-pcq" placeholder="e.g. DI pipe 150, sluice valve, cement" data-bind="f.pcq" data-rerender="1" value="${esc(f.pcq||'')}" autocomplete="off"></div></div>
    ${field('From date (optional)','f.pcFrom',f.pcFrom||'','type="date" data-rerender="1"')}${field('To date (optional)','f.pcTo',f.pcTo||'','type="date" data-rerender="1"')}</div>
    <p class="small muted" style="margin:8px 0 0">Rates per unit, excluding GST, after discount — from purchase orders (including emergency) and cash purchases. A PO is booked to the sites whose demands it covers.</p></div></section>`;
  if(!norm(f.pcq||'')) return bar+`<div class="empty"><p>Type an item name to see its rates at each site.</p></div>`;
  if(!groups.length) return bar+`<div class="empty"><p>No purchase of “${esc(f.pcq)}” found${f.pcFrom||f.pcTo?' in these dates':''}. Try fewer words.</p></div>`;
  return bar+`<div class="pc-top"><span class="muted small">${groups.length} item${groups.length===1?'':'s'} · ${recs.length} purchase record${recs.length===1?'':'s'}${groups.length>12?' · showing the 12 bought most often — type more to narrow':''}</span>
    <button class="btn sm" data-act="pcXlsx">${icon('dl')} Excel</button></div>`+shown.map(pcCard).join('')}

function pcCard(it){const n=it.sites.length;const lows=it.sites.map(s=>s.last.rate);const min=Math.min(...lows),max=Math.max(...lows);const open=(ui.pcOpen||{})[it.k];
  return `<section class="card pc-card"><div class="card-h"><div class="who">${thumb({category:it.cat,desc:it.desc},'sm')}<span><b>${esc(it.desc)}</b><small class="spec-block">${esc(it.spec||'')}${it.spec?' · ':''}per ${esc(it.unit||'unit')} · ${esc(catName(it.cat))}</small></span></div>
    <span class="muted small" style="margin-left:auto">${n} site${n===1?'':'s'}${n>1&&max>min?` · last rates differ by <b>${money(max-min)}</b> (${Math.round((max-min)/min*100)}%)`:''}</span></div>
   <div class="tw"><table class="t pc-t"><thead><tr><th>Site</th><th class="num">Last rate</th><th>Last bought</th><th class="num">Lowest</th><th class="num">Highest</th><th class="num">Average</th><th class="num">Purchases</th><th class="num">Qty</th></tr></thead><tbody>
   ${it.sites.map(s=>{const l=s.last;const tag=n>1&&l.rate===min?'<span class="chip green plain">lowest</span>':n>1&&l.rate===max?'<span class="chip red plain">highest</span>':'';
     return `<tr><td><b>${esc(pcSite(s.site))}</b></td><td class="num"><b class="mono">${money(l.rate)}</b> ${tag}${l.disc>0?`<small class="block muted">${money(l.listRate)} less ${fq(l.disc)}%</small>`:''}</td>
      <td><small>${fd(msDate(l.at))} · ${esc(l.vendor||'—')}<br><span class="muted">${esc(pcFrom(l))}</span></small></td>
      <td class="num mono">${money(s.lo.rate)}<small class="block muted">${fd(msDate(s.lo.at))}</small></td><td class="num mono">${money(s.hi.rate)}<small class="block muted">${fd(msDate(s.hi.at))}</small></td>
      <td class="num mono">${money(s.avg)}</td><td class="num">${s.recs.length}</td><td class="num mono">${fq(Math.round(s.qty*1000)/1000)}</td></tr>`}).join('')}</tbody></table></div>
   <div class="card-b" style="padding-top:6px"><button class="btn ghost sm" data-act="pcOpen" data-k="${esc(it.k)}">${open?'Hide':'Show'} every purchase (${it.recs.length})</button>
   ${open?`<div class="tw"><table class="t"><thead><tr><th>Date</th><th>Site</th><th>From</th><th>Vendor / shop</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">GST</th></tr></thead><tbody>${it.recs.slice(0,100).map(x=>`<tr><td>${fd(msDate(x.at))}</td><td>${esc(pcSite(x.site))}</td><td><small>${esc(pcFrom(x))}</small></td><td>${esc(x.vendor||'—')}</td><td class="num mono">${fq(x.qty)}</td><td class="num mono">${money(x.rate)}${x.disc>0?`<small class="block muted">${fq(x.disc)}% disc.</small>`:''}</td><td class="num">${fq(x.gst)}%</td></tr>`).join('')}</tbody></table></div>`:''}</div></section>`}

A.pcOpen=d=>{ui.pcOpen=ui.pcOpen||{};ui.pcOpen[d.k]=!ui.pcOpen[d.k];render()};
A.pcXlsx=()=>{const recs=pcFind();if(!recs.length) return toast('Nothing to download.','err');const g=pcGroups(recs);
  const sum=[['Price check — “'+(ui.f.pcq||'')+'”'+(ui.f.pcFrom||ui.f.pcTo?' · '+(ui.f.pcFrom?fd(ui.f.pcFrom):'start')+' to '+(ui.f.pcTo?fd(ui.f.pcTo):'today'):'')+' — rates per unit excl. GST'],[],['Item','Size / spec','Unit','Site','Last rate','Last date','Last vendor','Lowest','Highest','Average','Purchases','Qty']];
  for(const it of g) for(const s of it.sites) sum.push([it.desc,it.spec,it.unit,pcSite(s.site),s.last.rate,msDate(s.last.at),s.last.vendor,s.lo.rate,s.hi.rate,Math.round(s.avg*100)/100,s.recs.length,Math.round(s.qty*1000)/1000]);
  const all=[['Date','Item','Size / spec','Unit','Site','From','No.','Vendor / shop','Qty','Rate quoted','Disc %','Net rate excl. GST','GST %']];
  for(const x of recs) all.push([msDate(x.at),x.desc,x.spec,x.unit,pcSite(x.site),x.src,x.no,x.vendor,x.qty,x.disc>0?x.listRate:x.rate,x.disc||'',x.rate,x.gst]);
  saveXlsx('price-check-'+today()+'.xlsx',[{name:'Site-wise',rows:sum},{name:'Every purchase',rows:all}])};
