'use strict';
/* Several messes at one site (9.81.0) — e.g. Staff mess, Labour mess, Guest mess.
   Each mess keeps its own account: items, orders, purchases, mess store, vendors, kitchen utilities,
   reports. Its records carry "<site>#<mess id>"; the first mess of a site keeps the plain site id, so
   everything entered before stays in it. Item names are shared by all messes (suggestions while typing)
   and so are prices: each price shows the lowest price paid by any mess, and a bill line is marked red
   when this mess pays more than another mess paid recently. */
const messDefs=base=>S.mess.filter(x=>x.kind==='messdef'&&x.projectId===base&&x.mid).sort((a,b)=>(a.at||0)-(b.at||0));
const messMainDef=base=>S.mess.find(x=>x.kind==='messdef'&&x.projectId===base&&!x.mid);
function messKey(base){const m=ui.f['mess_'+base];return m&&messDefs(base).some(d=>d.mid===m)?base+'#'+m:base}
function messName(key){const [b,m]=String(key||'').split('#');if(m){const d=messDefs(b).find(x=>x.mid===m);return d?d.name:'Mess'}const md=messMainDef(b);return md&&md.name?md.name:'Main mess'}
const messAll=()=>{const out=[];for(const p of [...new Set(S.mess.map(x=>String(x.projectId||'').split('#')[0]).filter(Boolean))]){out.push(p);for(const d of messDefs(p)) out.push(p+'#'+d.mid)}return out};
const messFull=key=>{const b=String(key).split('#')[0];return (b==='hq'?'HQ':projName(b))+' · '+messName(key)};
function messBar(){const base=facPidBase('mess');if(!base) return '';const D=messDefs(base);const cur=messKey(base);const canEdit=!isViewer();
  const opts=[[base,messName(base)],...D.map(d=>[base+'#'+d.mid,d.name])];
  return `<div class="toolbar" style="flex-wrap:wrap"><span class="small muted">Mess</span>${opts.length>1?opts.map(([k,n])=>`<button class="btn sm ${k===cur?'primary':''}" data-act="messPick" data-k="${esc(k)}" aria-pressed="${k===cur}">${esc(n)}</button>`).join(''):`<b>${esc(opts[0][1])}</b>`}
    ${canEdit?`<span class="spacer"></span><button class="btn sm" data-act="messRename" data-k="${esc(cur)}">${icon('edit')} Rename</button><button class="btn sm" data-act="messNew">${icon('plus')} Add a mess</button>`:''}</div>`}
A.messPick=d=>{const [b,m]=String(d.k).split('#');ui.f['mess_'+b]=m||'';ui.f.msel={};ui.f.ksel={};render()};
A.messNew=()=>{const base=facPidBase('mess');openModal({type:'messNew',d:{name:'',copy:base}})};
A.messRename=d=>{const [b,m]=String(d.k).split('#');openModal({type:'messRen',d:{k:d.k,name:messName(d.k)}})};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||(m.type!=='messNew'&&m.type!=='messRen')) return prev.apply(this,arguments);const d=m.d;
  if(m.type==='messRen') return wrap('Rename mess',`<div class="fields">${field('Name *','modal.d.name',d.name,'placeholder="e.g. Staff mess"')}</div>`,`<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="messRenSave">${icon('check')} Save</button>`);
  const base=facPidBase('mess');const srcs=[base,...messDefs(base).map(x=>base+'#'+x.mid)];
  return wrap('Add a mess',`<p class="small muted">A separate mess at ${esc(base==='hq'?'HQ':projName(base))} with its own account — items, purchases, store, vendors and utilities. Item names and prices are shared with the other messes.</p>
   <div class="fields">${field('Name *','modal.d.name',d.name,'placeholder="e.g. Labour mess"')}<div class="f full"><label for="mn-c">Start with the item list of</label><select class="inp" id="mn-c" data-bind="modal.d.copy"><option value="">— nothing, an empty list —</option>${srcs.map(k=>`<option value="${esc(k)}" ${d.copy===k?'selected':''}>${esc(messName(k))} (${mItems(k).length} items)</option>`).join('')}</select></div></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="messNewSave" ${ui.busy?'disabled':''}>${icon('check')} Add mess</button>`)}}
A.messNewSave=async()=>{const d=ui.modal.d;const name=String(d.name||'').trim();if(!name) return toast('Name the mess.','err');const base=facPidBase('mess');
  if([messName(base),...messDefs(base).map(x=>x.name)].some(n=>norm(n)===norm(name))) return toast(name+' already exists here.','err');
  const mid='m'+Date.now().toString(36);const key=base+'#'+mid;
  if(await run(async()=>{await setDoc('mess',newId(),{kind:'messdef',projectId:base,mid,name,at:Date.now()});
    if(d.copy) for(const it of mItems(d.copy)) await setDoc('mess',newId(),{kind:'item',projectId:key,name:it.name,unit:it.unit||'',cat:it.cat||null,group:it.group||'monthly',need:num(it.need),price:num(it.price),gst:it.gst==null?null:it.gst,vendor:it.vendor||'',at:Date.now()})},`${name} added`)){ui.f['mess_'+base]=mid;closeModal()}};
A.messRenSave=async()=>{const d=ui.modal.d;const name=String(d.name||'').trim();if(!name) return toast('Name the mess.','err');const [b,m]=String(d.k).split('#');
  const def=m?messDefs(b).find(x=>x.mid===m):messMainDef(b);
  if(await run(()=>def?updDoc('mess',def.id,{name}):setDoc('mess',newId(),{kind:'messdef',projectId:b,mid:'',name,at:Date.now()}),'Renamed')) closeModal()};

/* ---------- shared item names ---------- */
{const prev=mSuggest;mSuggest=function(pid){const out=prev.apply(this,arguments);const seen=new Set(out.map(x=>norm(x.name)));
  const add=(n,u)=>{const k=norm(n);if(k&&!seen.has(k)){seen.add(k);out.push({name:String(n).trim(),unit:u||'Nos',list:''})}};
  for(const x of S.mess){if(x.kind==='item') add(x.name,x.unit);else if(x.kind==='buy') for(const l of x.items||[]) add(l.name,l.unit)}return out}}

/* ---------- shared prices: the lowest price any mess paid recently ---------- */
const MESS_PRICE_DAYS=60;
function mPriceAll(name){const k=norm(name);const by={};const since=addDays(today(),-MESS_PRICE_DAYS);
  for(const b of S.mess){if(b.kind!=='buy'||b.status==='cancelled'||(b.date||'')<since) continue;for(const l of b.items||[]){if(norm(l.name)!==k||!(num(l.rate)>0)) continue;const key=b.projectId;const r=by[key];if(!r||(b.date||'')>r.date) by[key]={key,rate:num(l.rate),date:b.date,shop:b.shop||'',unit:l.unit||''}}}
  return Object.values(by)}
function mPriceBest(pid,name){const L=mPriceAll(name).filter(r=>r.key!==pid);if(!L.length) return null;return L.reduce((a,b)=>b.rate<a.rate?b:a)}
{const prev=mPriceHint;mPriceHint=function(pid,name,cur){let h=prev.apply(this,arguments)||'';const b=mPriceBest(pid,name);if(!b) return h;
  const mine=cur>0?cur:((mPriceOf(pid,name).last||{}).rate||0);const more=mine>b.rate+1e-9;
  const t=`${messFull(b.key)} paid ${money(b.rate)} on ${fd(b.date)}${b.shop?' ('+esc(b.shop)+')':''}`;
  return (h?h+' · ':'')+(more?`<b style="color:var(--red,#b42318)">↑ ${money(Math.round((mine-b.rate)*100)/100)} more than ${t}</b>`:`<span class="muted">${t}</span>`)}}
// price list: lowest elsewhere, and the items this mess pays more for
{const prev=mPricesBody;mPricesBody=function(pid,its){let h=prev.apply(this,arguments);const over=mPricesOver(pid);
  const note=over.length?`<div class="notice err">${icon('alert')}<span><b>This mess paid more than another mess for ${over.length} item${over.length>1?'s':''}</b> (last ${MESS_PRICE_DAYS} days): ${over.slice(0,8).map(o=>`${esc(o.name)} ${money(o.mine)} vs ${money(o.best.rate)} at ${esc(messFull(o.best.key))}`).join(' · ')}${over.length>8?' …':''}</span></div>`:'';return note+h}}
function mPricesOver(pid){const out=[];const seen=new Set();for(const b of mBuys(pid)) for(const l of b.items||[]){const k=norm(l.name);if(seen.has(k)) continue;seen.add(k);const last=mPriceOf(pid,l.name).last;if(!last||(last.date||'')<addDays(today(),-MESS_PRICE_DAYS)) continue;const best=mPriceBest(pid,l.name);if(best&&last.rate>best.rate+1e-9) out.push({name:l.name,mine:last.rate,best})}return out}
// the administrator sees, across all messes, where one mess pays more than another
{const prev=alerts;alerts=function(){const o=prev();if(!isAdm()||ui.role!=='hq') return o;let n=0;const keys=messAll();const S2=new Set();for(const k of keys) for(const x of mPricesOver(k)){const id=k+'|'+norm(x.name);if(!S2.has(id)){S2.add(id);n++}}
  if(n) o.push({tone:'amber',i:'tag',t:`${n} mess price${n>1?'s':''} higher than another mess paid`,s:'Mess → Reports → Price list',v:'mess'});return o}}
