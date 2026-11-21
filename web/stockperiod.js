/* Site stock statement for a period (9.17.0).
   On a site's stock register, choose From and To dates: for each item the register shows the
   opening balance on the From date, what was received and what was issued / consumed / sent out
   in the period, and the closing balance on the To date. The Excel download follows the same
   period. Movements come from D.smv (core.js derive), each with its date: the document date
   where there is one (receipt date, entry date, consumption date), else the day it was approved. */

const spOn=()=>!!(ui.f.stFrom||ui.f.stTo);
const spYmd=at=>{if(!at) return '';const d=new Date(at);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const SP_IN={recv:1,open:1},SP_ISS={used:1,cons:1,iss:1},SP_OTH={out:1,dmg:1,ret:1,vret:1};

// rows of the statement: opening, received, issued, other out, closing
function spRows(pid){const from=ui.f.stFrom||'',to=ui.f.stTo||'';const sid=stoSel(pid);const R={};
  const base={};for(const r of Object.values(D.site[pid]||{})) base[r.itemKey]=r;
  for(const mv of D.smv||[]){if(mv.p!==pid||(sid&&mv.sid!==sid)) continue;const dt=String(mv.dt||'').slice(0,10)||spYmd(mv.at);
    if(to&&dt&&dt>to) continue;const b=base[mv.k];const r=R[mv.k]||(R[mv.k]={itemKey:mv.k,desc:b?b.desc:mv.k.split('|')[0],spec:b?b.spec:'',unit:b?b.unit:'',cat:b?b.cat:'others',opening:0,inQ:0,issQ:0,othQ:0,n:0});
    // signed effect on the balance
    const q=num(mv.q);const eff=SP_IN[mv.f]||mv.f==='adj'?q:-q;
    if(from&&(!dt||dt<from)){r.opening+=eff;continue}
    r.n++;if(SP_IN[mv.f]) r.inQ+=q;else if(SP_ISS[mv.f]) r.issQ+=q;else if(SP_OTH[mv.f]) r.othQ+=q;else if(mv.f==='adj'){if(q>0) r.inQ+=q;else r.othQ+=-q}}
  const rd=x=>Math.round(x*1000)/1000;
  return Object.values(R).map(r=>Object.assign(r,{opening:rd(r.opening),inQ:rd(r.inQ),issQ:rd(r.issQ),othQ:rd(r.othQ),closing:rd(r.opening+r.inQ-r.issQ-r.othQ)}))
    .filter(r=>r.opening||r.inQ||r.issQ||r.othQ||r.closing).sort((a,b)=>String(a.desc).localeCompare(b.desc))}

const spLabel=()=>{const f=ui.f.stFrom,t=ui.f.stTo;return f&&t?fd(f)+' to '+fd(t):f?'from '+fd(f)+' to today':'up to '+fd(t)};

function spTable(pid){let rows=spRows(pid);const q=norm(ui.f.stq);const f=ui.f.stf||'all';
  if(f==='in') rows=rows.filter(r=>r.closing>1e-9);else if(f==='low') rows=rows.filter(r=>r.closing<=1e-9);
  if(q) rows=rows.filter(r=>norm(r.desc+' '+r.spec+' '+catName(r.cat)).includes(q));
  if(ui.f.stFrom&&ui.f.stTo&&ui.f.stFrom>ui.f.stTo) return `<div class="notice warn">${icon('alert')}<span>The From date is after the To date.</span></div>`;
  const head=`<div class="notice info small">${icon('calendar')}<span>Stock statement <b>${esc(spLabel())}</b>${stoSel(pid)?' · '+esc(storeLabel(pid,stoSel(pid))):''}. Opening is the balance at the start of ${ui.f.stFrom?fd(ui.f.stFrom):'the register'}; closing is the balance at the end of ${ui.f.stTo?fd(ui.f.stTo):'today'}.</span></div>`;
  if(!rows.length) return head+`<div class="empty sm"><p>No stock and no receipt or issue in this period.</p></div>`;
  const moved=rows.filter(r=>r.n).length;
  return head+`<div class="tw"><table class="t stock-t sp-t"><thead><tr><th>Item</th><th class="num">Opening</th><th class="num">Received</th><th class="num">Issued / consumed</th><th class="num" title="Sent to other sites, damaged/lost, returned, count corrections">Other out</th><th class="num">Closing</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr class="click" data-act="ledger" data-p="${pid}" data-k="${esc(r.itemKey)}">
    <td><div class="who">${thumb({category:r.cat,desc:r.desc},'sm')}<span><b>${esc(r.desc)}</b><small class="spec-block">${esc(r.spec||'')}${r.spec?' · ':''}${esc(catName(r.cat))}</small></span></div></td>
    <td class="num mono">${fq(r.opening)}</td><td class="num mono ${r.inQ?'t-green':'muted'}">${r.inQ?fq(r.inQ):'—'}</td><td class="num mono ${r.issQ?'':'muted'}">${r.issQ?fq(r.issQ):'—'}</td><td class="num mono ${r.othQ?'':'muted'}">${r.othQ?fq(r.othQ):'—'}</td>
    <td class="num"><b class="mono big-num ${r.closing<0?'t-red':''}">${fq(r.closing)}</b> <small class="muted">${esc(r.unit)}</small></td>
    <td><button class="icon-btn sm" data-act="ledger" data-p="${pid}" data-k="${esc(r.itemKey)}" title="History" aria-label="History">${icon('clock')}</button></td></tr>`).join('')}</tbody></table></div>
   <p class="small muted">${rows.length} item${rows.length===1?'':'s'} · ${moved} with receipts or issues in the period.</p>`}

{const prev=stockTable;stockTable=function(pid){return spOn()?spTable(pid):prev.apply(this,arguments)}}

// From / To on the register heading
function spCtl(pid){return `<div class="sp-ctl row tight"><label class="small muted" for="f-f-stFrom">From</label>${inp('f.stFrom',ui.f.stFrom||'','type="date" class="sm" data-rerender="1" style="width:150px"')}<label class="small muted" for="f-f-stTo">To</label>${inp('f.stTo',ui.f.stTo||'','type="date" class="sm" data-rerender="1" style="width:150px"')}
  <button type="button" class="btn sm ghost" data-act="spQuick" data-q="month">This month</button><button type="button" class="btn sm ghost" data-act="spQuick" data-q="last">Last month</button>${spOn()?`<button type="button" class="btn sm" data-act="spQuick" data-q="">${icon('x')} Clear</button>`:''}</div>`}
A.spQuick=d=>{const t=today();if(d.q==='month'){ui.f.stFrom=t.slice(0,8)+'01';ui.f.stTo=t}
  else if(d.q==='last'){const x=new Date(t.slice(0,8)+'01T00:00:00');x.setDate(0);const e=spYmd(x.getTime());ui.f.stFrom=e.slice(0,8)+'01';ui.f.stTo=e}
  else{ui.f.stFrom='';ui.f.stTo=''}render()};
A.spXl=d=>{const pid=d.p;const rows=spRows(pid);if(!rows.length) return toast('Nothing to download for this period.','err');
  const title=[['Stock statement · '+projLabel(pid)+(stoSel(pid)?' · '+storeLabel(pid,stoSel(pid)):'')],['Period: '+spLabel()],[]];
  const head=[['Item','Specification','Category','Unit','Opening','Received','Issued / consumed','Other out','Closing']];
  const body=rows.map(r=>[r.desc,r.spec||'',catName(r.cat),r.unit,r.opening,r.inQ,r.issQ,r.othQ,r.closing]);
  saveXlsx('stock-statement-'+(projCodeOnly(pid)||projCode(pid)||'site')+'-'+(ui.f.stFrom||'start')+'-to-'+(ui.f.stTo||today())+'.xlsx',[{name:'Stock statement',rows:title.concat(head,body)}])};

// put the controls on every stock register heading
{const prev=stockBody;stockBody=function(pid){const h=prev.apply(this,arguments);
  return h.split('<div class="search-inp">'+icon('search')+'<input class="inp sm" id="f-stq"').join(spCtl(pid)+'<div class="search-inp">'+icon('search')+'<input class="inp sm" id="f-stq"')}}

// the register's Excel button gives the statement while a period is chosen
{const prev=A.dlProjStock;A.dlProjStock=d=>spOn()?A.spXl({p:d.p}):prev(d)}
