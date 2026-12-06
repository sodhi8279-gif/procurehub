'use strict';
/* Similar item names (9.46.0).
   The same thing is often written in different ways — "GI Pipe 25 mm Medium",
   "Pipe GI 25mm Heavy screwed", "G.I. Pipe 1" ". Items of the same type, material and
   size are shown as similar in the item list; the administrator / item master keeps
   one name and converts the others into it. The rename is made in every demand,
   quotation, PO, receipt, stock and consumption entry (as Edit does), so stock and
   history come together under one name. */
function simGroupKey(o){const s=simSig(o.desc,o.spec);if(!s.noun||(!s.sizes.size&&!s.mats.size)) return null;return {base:s.noun+'|'+[...s.sizes].sort().join(','),mat:[...s.mats].sort().join(',')}}
let simG={v:-1,byKey:new Map(),groups:[]};
function simGroups(){if(simG.v===dataVer) return simG;const rows=itemIndex();const by=new Map();
  for(const o of rows){const g=simGroupKey(o);if(!g) continue;let b=by.get(g.base);if(!b) by.set(g.base,b=new Map());const a=b.get(g.mat)||[];a.push(o);b.set(g.mat,a)}
  const groups=[];const byKey=new Map();
  for(const [base,mats] of by){const named=[...mats.keys()].filter(Boolean);
    // items without a material join the material group when there is only one
    if(named.length===1&&mats.has('')){mats.set(named[0],mats.get(named[0]).concat(mats.get('')));mats.delete('')}
    for(const [mat,list] of mats){if(list.length<2) continue;const g={id:base+'|'+mat,items:list.sort((a,b)=>simUse(b)-simUse(a)||String(a.desc).localeCompare(b.desc))};groups.push(g);for(const o of list) byKey.set(o.key,g)}}
  groups.sort((a,b)=>b.items.length-a.items.length||String(a.items[0].desc).localeCompare(b.items[0].desc));
  simG={v:dataVer,byKey,groups};return simG}
const simUse=o=>(o.hq||0)+(o.sites||[]).reduce((s,x)=>s+x[1],0)+(o.dem||0)+(o.pos||[]).length*10+(o.demN||0);
const simIgnored=()=>{try{return JSON.parse(localStorage.getItem('ph-sim-ignore')||'[]')}catch(e){return []}};
const simLive=()=>simGroups().groups.filter(g=>!simIgnored().includes(g.id));
function simUseTxt(o){const p=[];if(o.hq) p.push('HQ '+fq(o.hq));const st=(o.sites||[]).reduce((s,x)=>s+x[1],0);if(st) p.push((o.sites.length)+' site'+(o.sites.length===1?'':'s')+' '+fq(st));if(o.dem) p.push('demand '+fq(o.dem));if((o.pos||[]).length) p.push(o.pos.length+' PO');return p.join(' · ')||'no stock'}

// item list: "N similar" against each item, and a tidy-up button
{const prev=vFind;vFind=function(){let h=prev.apply(this,arguments);if(ui.role!=='hq') return h;const G=simGroups();const n=simLive().length;
  const keys=new Map();for(const o of itemIndex()) keys.set(esc(o.key),o.key);
  h=h.replace(/<td class="sticky-act"><button class="btn sm" data-act="itemFix" data-k="([^"]+)">/g,(all,ek)=>{const k=keys.get(ek);const g=k&&G.byKey.get(k);if(!g||simIgnored().includes(g.id)) return all;
    return `<td class="sticky-act"><button class="btn sm sim-btn" data-act="simItem" data-k="${ek}" title="Items of the same type, material and size written differently">${icon('search','xs')} ${g.items.length-1} similar</button><button class="btn sm" data-act="itemFix" data-k="${ek}">`});
  if(n&&can('masters_items')) h=h.replace('<section class="card"><div class="card-h"><h2>',`<div class="notice sim-note">${icon('search')}<span><b>${n} group${n===1?'':'s'} of similar item names</b> — the same item written in different ways (e.g. “GI Pipe 25 mm Medium” and “Pipe GI 25mm Heavy”). Keep one name for each, so similar items are easy to find.</span><button class="btn sm primary" data-act="go" data-v="simnames">Tidy item names</button></div><section class="card"><div class="card-h"><h2>`);
  return h}}

// one item and its look-alikes
A.simItem=d=>{const g=simGroups().byKey.get(d.k);if(!g) return toast('No similar item now.','err');openModal({type:'simConv',d:{gid:g.id,keep:g.items[0].key,f:{}}})};
function simConvBody(g,d){const keep=g.items.find(o=>o.key===d.keep)||g.items[0];
  return `<p class="small muted">Same type, material and size — class, ends, IS, make and the way of writing are not compared. Choose the name to <b>keep</b>; the others are converted into it everywhere (demands, quotations, POs, receipts, stock, consumption).</p>
   <div class="tw"><table class="t sim-t"><thead><tr><th>Keep</th><th>Item as written</th><th>Unit</th><th>In use</th><th></th></tr></thead><tbody>${g.items.map(o=>{const k=o.key===keep.key;const du=o.unit!==keep.unit;
     return `<tr class="${k?'keep':''}"><td><input type="radio" name="simkeep" data-act="simKeep" data-k="${esc(o.key)}" ${k?'checked':''} aria-label="Keep this name"></td><td><b>${esc(o.desc)}</b> <small>${esc(o.spec||'')}</small></td><td>${esc(o.unit)}</td><td class="small">${simUseTxt(o)}</td>
     <td class="small">${k?'<span class="chip green">kept</span>':du?`1 ${esc(o.unit)} = <input class="inp sm num" style="width:70px" inputmode="decimal" data-bind="modal.d.f.${esc(o.key).replace(/[^a-z0-9]/gi,'_')}" value="${esc(d.f[o.key.replace(/[^a-z0-9]/gi,'_')]||'')}"> ${esc(keep.unit)}<small class="block muted">needed: units differ</small>`:'→ converted'}</td></tr>`}).join('')}</tbody></table></div>`}
{const prev=v6Modal;v6Modal=function(m,busy){if(!m||m.type!=='simConv') return prev.apply(this,arguments);const g=simGroups().groups.find(x=>x.id===m.d.gid);if(!g) return wrap('Similar items','<p class="muted">Already tidied.</p>','<button class="btn" data-act="closeModal">Close</button>');
  return wrap(`${icon('search')} Similar items — keep one name`,simConvBody(g,m.d),`<button class="btn" data-act="simNotSame" data-g="${esc(g.id)}">Not the same items</button><button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="simConvSave" ${busy}>${icon('check')} Convert ${g.items.length-1} into the kept name</button>`,'wide')}}
A.simKeep=d=>{ui.modal.d.keep=d.k;render()};
A.simNotSame=d=>{const l=simIgnored();if(!l.includes(d.g)) l.push(d.g);try{localStorage.setItem('ph-sim-ignore',JSON.stringify(l))}catch(e){}if(ui.modal&&ui.modal.type==='simConv') closeModal();toast('Shown as different items from now on (on this computer).');render()};
async function simConvert(g,keepKey,factors){const keep=g.items.find(o=>o.key===keepKey)||g.items[0];const plan=[];const skip=[];
  for(const o of g.items){if(o.key===keep.key) continue;const fk=o.key.replace(/[^a-z0-9]/gi,'_');let factor=0;if(o.unit!==keep.unit){factor=num(factors[fk]);if(!(factor>0)){skip.push(o);continue}}
    plan.push({from:{desc:o.desc,spec:o.spec||'',unit:o.unit},to:{desc:keep.desc,spec:keep.spec||'',unit:keep.unit,cat:keep.cat&&keep.cat!==o.cat?keep.cat:''},...(factor?{factor}:{})})}
  return {keep,plan,skip}}
A.simConvSave=async()=>{const m=ui.modal;const g=simGroups().groups.find(x=>x.id===m.d.gid);if(!g) return;const {keep,plan,skip}=await simConvert(g,m.d.keep,m.d.f);
  if(!plan.length) return toast(skip.length?'Enter how many '+keep.unit+' make one of the other unit.':'Nothing to convert.','err');
  let docs=0;const dry=await run(async()=>{for(const p of plan){const j=await api('/api/items/rename',Object.assign({dry:true},p));docs+=j.docs||0}return true});if(!dry) return;
  confirmBox({title:'Convert to one name',body:`<p>${plan.length} item name${plan.length===1?'':'s'} will become <b>${esc(keep.desc)}</b> ${esc(keep.spec||'')} (${esc(keep.unit)}) in <b>${docs}</b> record${docs===1?'':'s'}.</p>${skip.length?`<p class="small muted">${skip.length} with a different unit are left out (enter the conversion to include them).</p>`:''}<p class="small muted">Stock and history of these items come together under this name. A backup is made before the change.</p>`,yes:'Convert',
    onYes:async()=>{let n=0;const ok=await run(async()=>{for(const p of plan){const j=await api('/api/items/rename',p);n+=j.docs||0}return true});if(ok){closeModal();toast(`${plan.length} name${plan.length===1?'':'s'} converted to ${keep.desc} — ${n} records`)}}})};

// tidy-up page: every group of similar names
HQ_VIEWS.push('simnames');Object.assign(VIEW_PERM,{simnames:['masters_items']});Object.assign(TITLES,{simnames:['Tidy item names','The same item written in different ways — keep one name for each']});
const simDraft=()=>(ui.draft.sim=ui.draft.sim||{});
function vSimNames(){const gs=simLive();const q=norm(ui.f.sq||'');const list=q?gs.filter(g=>g.items.some(o=>norm(o.desc+' '+o.spec).includes(q))):gs;const dr=simDraft();
  return `<div class="toolbar"><div class="search-inp grow">${icon('search')}<input class="inp" id="f-sq" placeholder="Find — e.g. GI pipe, sluice valve, 150 mm" data-bind="f.sq" data-rerender="1" value="${esc(ui.f.sq||'')}"></div><span class="muted">${list.length} group${list.length===1?'':'s'}</span><button class="btn" data-act="go" data-v="finditems">${icon('box')} Item list</button></div>
   <div class="notice info">${icon('help')}<span>Each group is one item (same type, material and size) written in different ways. Tick the name to <b>keep</b> — the one most used is ticked already — and press <b>Convert</b>: the other names are changed to it in every demand, PO, receipt, stock and consumption entry. If they really are different items, press <b>Not the same</b>.</span></div>
   ${list.length?list.slice(0,80).map(g=>{const d=dr[g.id]||(dr[g.id]={keep:g.items[0].key,f:{}});d.f=(ui.draft.sim||{})[g.id.replace(/[^a-z0-9]/gi,'_')+'_f']||{};return `<section class="card sim-card"><div class="card-b">${simConvBody(g,d).replace(/data-act="simKeep"/g,`data-act="simKeepG" data-g="${esc(g.id)}"`).replace(/modal\.d\.f\./g,'draft.sim.'+g.id.replace(/[^a-z0-9]/gi,'_')+'_f.')}</div>
     <div class="card-f row tight"><span class="grow"></span><button class="btn sm" data-act="simNotSame" data-g="${esc(g.id)}">Not the same</button><button class="btn sm primary" data-act="simConvG" data-g="${esc(g.id)}" ${ui.busy?'disabled':''}>${icon('check','xs')} Convert ${g.items.length-1} into the kept name</button></div></section>`}).join('')+(list.length>80?`<p class="muted small">Showing 80 — type to narrow down.</p>`:'')
   :emptyBox(ART.x('clip','e-art'),'No similar names','Every item is written one way. Well done.')}`}
A.simKeepG=d=>{simDraft()[d.g]=Object.assign(simDraft()[d.g]||{f:{}},{keep:d.k});render()};
A.simConvG=d=>{const g=simGroups().groups.find(x=>x.id===d.g);if(!g) return;const dr=simDraft()[d.g]||{keep:g.items[0].key};const f={};const pre=d.g.replace(/[^a-z0-9]/gi,'_')+'_f';const src=(ui.draft.sim||{})[pre]||{};for(const k in src) f[k]=src[k];
  openModal({type:'simConv',d:{gid:g.id,keep:dr.keep,f}});setTimeout(()=>A.simConvSave(),0)};
{const prev=view;view=function(){if(ui.role==='hq'&&ui.view==='simnames') return vSimNames();return prev.apply(this,arguments)}}
Object.assign(ACT_PERM,{simItem:['masters_items'],simConvSave:['masters_items'],simConvG:['masters_items'],simNotSame:['masters_items']});

// 9.46.3: always reachable — a menu entry under Masters (with the count) and a button on Find items
{const prev=navItems;navItems=function(){const n=prev();if(ui.role==='hq'&&viewAllowed('simnames')){const i=n.findIndex(x=>x.v==='finditems');let c=0;try{c=simLive().length}catch(e){}n.splice(i>=0?i+1:n.length,0,{v:'simnames',l:'Tidy item names',i:'layers',b:c})}return n}}
{const prev=vFind;vFind=function(){const h=prev.apply(this,arguments);if(ui.role!=='hq'||!can('masters_items')) return h;let c=0;try{c=simLive().length}catch(e){}
  return h.replace('</div>',`</div>`).replace(/(<div class="toolbar"><div class="search-inp grow">[\s\S]*?<\/div>)/,`$1<button class="btn" data-act="go" data-v="simnames">${icon('layers')} Tidy item names${c?` <span class="badge">${c}</span>`:''}</button>`)}}
