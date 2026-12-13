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
// 9.46.7: which store holds how much, by name
function simUseTxt(o){const u=esc(o.unit||'');const p=[];if(o.hq) p.push(`<span class="sim-st">HQ store <b>${fq(o.hq)}</b> ${u}</span>`);for(const [s,q] of (o.sites||[]).slice().sort((a,b)=>b[1]-a[1])) p.push(`<span class="sim-st">${esc(projName(s))} <b>${fq(q)}</b> ${u}</span>`);
  const ex=[];if(o.dem) ex.push('open demand '+fq(o.dem)+' '+u);if((o.pos||[]).length) ex.push(o.pos.length+' PO');return (p.join('')||'<span class="muted">no stock</span>')+(ex.length?`<small class="block muted">${ex.join(' · ')}</small>`:'')}

// item list: "N similar" against each item, and a tidy-up button
{const prev=vFind;vFind=function(){let h=prev.apply(this,arguments);if(ui.role!=='hq') return h;const G=simGroups();const n=simLive().length;
  const keys=new Map();for(const o of itemIndex()) keys.set(esc(o.key),o.key);
  h=h.replace(/<td class="sticky-act"><button class="btn sm" data-act="itemFix" data-k="([^"]+)">/g,(all,ek)=>{const k=keys.get(ek);const g=k&&G.byKey.get(k);if(!g||simIgnored().includes(g.id)) return all;
    return `<td class="sticky-act"><button class="btn sm sim-btn" data-act="simItem" data-k="${ek}" title="Items of the same type, material and size written differently">${icon('search','xs')} ${g.items.length-1} similar</button><button class="btn sm" data-act="itemFix" data-k="${ek}">`});
  if(n&&can('masters_items')) h=h.replace('<section class="card"><div class="card-h"><h2>',`<div class="notice sim-note">${icon('search')}<span><b>${n} group${n===1?'':'s'} of similar item names</b> — the same item written in different ways (e.g. “GI Pipe 25 mm Medium” and “Pipe GI 25mm Heavy”). Keep one name for each, so similar items are easy to find.</span><button class="btn sm primary" data-act="go" data-v="simnames">Tidy item names</button></div><section class="card"><div class="card-h"><h2>`);
  return h}}

// one group: tick the items that are really the same, give them one common name (typed, taken from a row,
// or picked from the item catalogue) and convert (9.46.4)
A.simItem=d=>{const g=simGroups().byKey.get(d.k);if(!g) return toast('No similar item now.','err');simOpen(g,d.k)};
function simOpen(g,tickKey){const o=g.items.find(x=>x.key===tickKey);const d={gid:g.id,sel:{},nm:{desc:'',spec:'',unit:'',cat:''},f:{},cat:'',size:''};if(o){d.sel[o.key]=true;Object.assign(d.nm,{desc:o.desc,spec:o.spec||'',unit:o.unit,cat:o.cat||''})}openModal({type:'simConv',d})}
const simFk=k=>k.replace(/[^a-z0-9]/gi,'_');
function simCatList(g){const a=simSig(g.items[0].desc,g.items[0].spec);const all=(D.items||[]).filter(x=>!x.hidden);const nounOk=x=>simSig(x.desc,x.spec||'').noun===a.noun;
  const matOk=x=>{const m=simSig(x.desc,x.spec||'').mats;return !a.mats.size||!m.size||[...a.mats].some(z=>m.has(z))};
  const near=all.filter(x=>nounOk(x)&&matOk(x)).sort((u,v)=>(simSig(v.desc,v.spec||'').mats.size?1:0)-(simSig(u.desc,u.spec||'').mats.size?1:0)||String(u.desc).localeCompare(v.desc));return {near,rest:all.filter(x=>!near.includes(x))}}
// 9.46.6: when the item name is a catalogue item, its choices come up by themselves (filled from the specification)
// the size written in the text, matched to the catalogue's sizes (25 mm → 25 mm NB, 1" → 25 mm NB)
function simSizePick(it,d,src){const zs=varSizesFor(it,d);const want=simSizes(src);if(!want.size) return '';return zs.find(z=>{const h=simSizes(z);return h.size&&[...h].every(x=>want.has(x))})||''}
function simAutoCat(g,d){if(d.cat||d.catNo===d.nm.desc||!d.nm.desc) return;const it=typeof itemOf==='function'?itemOf(d.nm.desc):(D.itemMap||{})[slug(d.nm.desc)];
  if(!it||!((it.attrs||[]).length||(it.sizes||[]).length)){d.catNo=d.nm.desc;return}
  d.cat=it.id;d.av={};d.avo={};d.size='';d.otherSize='';const src=String(d.nm.spec||'').trim()||g.items.filter(o=>d.sel[o.key]).map(o=>o.desc+' '+(o.spec||'')).join(' , ');const gv=varGuess(it,src);
  for(const a of it.attrs||[]) if(gv.vals[a.name]) d.av[a.name]=gv.vals[a.name];if(gv.size&&varSizesFor(it,d).includes(gv.size)) d.size=gv.size;else d.size=simSizePick(it,d,src);if(!d.nm.unit&&it.unit) d.nm.unit=it.unit;if(!d.nm.cat&&it.category) d.nm.cat=it.category}
function simConvBody(g,d){simAutoCat(g,d);const nm=d.nm;const ticked=g.items.filter(o=>d.sel[o.key]);const cl=simCatList(g);const ci=d.cat&&(D.itemMap||{})[d.cat];
  return `<p class="small muted">Tick the items that are <b>really the same</b> (e.g. only the Light class ones), give them one name and convert. Items not ticked stay as they are — do them next with their own name.</p>
   <div class="tw"><table class="t sim-t"><thead><tr><th>Same</th><th>Item as written</th><th>Unit</th><th>In use</th><th></th></tr></thead><tbody>${g.items.map(o=>{const on=!!d.sel[o.key];const du=on&&nm.unit&&o.unit!==nm.unit;const fk=simFk(o.key);const same=o.desc===nm.desc&&(o.spec||'')===nm.spec&&o.unit===nm.unit;
     return `<tr class="${on?'keep':''}"><td><input type="checkbox" data-act="simTick" data-k="${esc(o.key)}" ${on?'checked':''} aria-label="Same item"></td><td><b>${esc(o.desc)}</b> <small>${esc(o.spec||'')}</small><div><button type="button" class="linkish small" data-act="simUseName" data-k="${esc(o.key)}">use this name</button></div></td><td>${esc(o.unit)}</td><td class="small">${simUseTxt(o)}</td>
     <td class="small">${!on?'<span class="muted">stays</span>':same?'<span class="chip green">the name</span>':du?`1 ${esc(o.unit)} = <input class="inp sm num" style="width:70px" inputmode="decimal" data-bind="modal.d.f.${fk}" value="${esc(d.f[fk]||'')}"> ${esc(nm.unit)}<small class="block muted">units differ</small>`:'→ renamed'}</td></tr>`}).join('')}</tbody></table></div>
   <div class="sim-name"><h4>Common name for the ${ticked.length||''} ticked item${ticked.length===1?'':'s'}</h4>
    <div class="fields"><div class="f span2"><label for="sim-cat">Pick from the item catalogue <span class="muted small">(optional)</span></label><select class="inp" id="sim-cat" data-act-change="simCat"><option value="">— type it below, or choose a catalogue item —</option>${cl.near.length?`<optgroup label="Matching items">${cl.near.map(x=>`<option value="${esc(x.id)}" ${d.cat===x.id?'selected':''}>${esc(x.desc)} (${esc(x.unit||'')})</option>`).join('')}</optgroup>`:''}<optgroup label="All catalogue items">${cl.rest.map(x=>`<option value="${esc(x.id)}" ${d.cat===x.id?'selected':''}>${esc(x.desc)} (${esc(x.unit||'')})</option>`).join('')}</optgroup></select></div>
</div>${ci?simAttrBox(ci,d):''}
    <div class="fields"><div class="f"><label for="sim-desc">Item name *</label><input class="inp" id="sim-desc" data-bind="modal.d.nm.desc" data-act-change="simDescTyped" data-rerender="1" value="${esc(nm.desc)}" placeholder="e.g. GI Pipe"></div>
     <div class="f span2"><label for="sim-spec">Specification</label><input class="inp" id="sim-spec" data-bind="modal.d.nm.spec" data-rerender="1" value="${esc(nm.spec)}" placeholder="e.g. 40 mm, Class Light, IS 1239, Screwed & socketed"></div>
     <div class="f"><label for="sim-unit">Unit *</label><input class="inp" id="sim-unit" list="pr-units-sim" data-bind="modal.d.nm.unit" data-rerender="1" value="${esc(nm.unit)}"><datalist id="pr-units-sim">${['Mtr','Nos','Kg','MT','Bag','Set','Length','Cum','Sqm','Ltr'].map(u=>`<option value="${u}">`).join('')}</datalist></div></div></div>`}
{const prev=v6Modal;v6Modal=function(m,busy){if(!m||m.type!=='simConv') return prev.apply(this,arguments);const g=simGroups().groups.find(x=>x.id===m.d.gid);if(!g) return wrap('Similar items','<p class="muted">Already tidied.</p>','<button class="btn" data-act="closeModal">Close</button>');
  const n=g.items.filter(o=>m.d.sel[o.key]).length;
  return wrap(`${icon('search')} Similar items — one name`,simConvBody(g,m.d),`<button class="btn" data-act="simNotSame" data-g="${esc(g.id)}">Not the same items</button><button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="simConvSave" ${busy} ${n?'':'disabled'}>${icon('check')} Convert ${n||''} into this name</button>`,'wide')}}
A.simTick=d=>{const m=ui.modal.d;m.sel[d.k]=!m.sel[d.k];if(m.sel[d.k]&&!m.nm.desc){const g=simGroups().groups.find(x=>x.id===m.gid);const o=g&&g.items.find(x=>x.key===d.k);if(o) Object.assign(m.nm,{desc:o.desc,spec:o.spec||'',unit:o.unit,cat:o.cat||''})}render()};
A.simUseName=d=>{const m=ui.modal.d;const g=simGroups().groups.find(x=>x.id===m.gid);const o=g&&g.items.find(x=>x.key===d.k);if(!o) return;Object.assign(m.nm,{desc:o.desc,spec:o.spec||'',unit:o.unit,cat:o.cat||''});m.sel[o.key]=true;m.cat='';m.catNo='';m.size='';render()};
// 9.46.5: all the choices of the catalogue item (material, class, ends, IS, dia …) as in a demand; they write the specification
function simAttrBox(it,d){const sizes=varSizesFor(it,d);const sel=(id,act,data,opts,v)=>`<select class="inp sm" id="${id}" data-act-change="${act}" ${data}><option value="">— choose —</option>${opts.map(o=>`<option value="${esc(o)}" ${v===o?'selected':''}>${esc(o)}</option>`).join('')}<option value="__other" ${v==='__other'?'selected':''}>Others…</option></select>`;
  const cols=(it.attrs||[]).map((a,k)=>{if(!varShowAttr(it,d,a)) return '';const v=(d.av||{})[a.name]||'';const os=varOptsFor(it,d,a);const list=v&&v!=='__other'&&!os.includes(v)?os.concat([v]):os;
    return `<div class="ev-col"><label for="sim-a${k}">${esc(a.name)}${a.req?'':' <span class="muted">(optional)</span>'}</label>${sel('sim-a'+k,'simAv',`data-a="${k}"`,list,v)}${v==='__other'?`<input class="inp sm" id="sim-ao${k}" data-bind="modal.d.avo.${esc(a.name)}" data-act-change="simAvTyped" value="${esc((d.avo||{})[a.name]||'')}" placeholder="Type the ${esc(a.name.toLowerCase())}">`:''}</div>`});
  if(sizes.length||d.size==='__other') cols.push(`<div class="ev-col"><label for="sim-z">Size</label>${sel('sim-z','simSize','',sizes,d.size||'')}${d.size==='__other'?`<input class="inp sm" id="sim-zo" data-bind="modal.d.otherSize" data-act-change="simAvTyped" value="${esc(d.otherSize||'')}" placeholder="Type the size">`:''}</div>`);
  const note=varNote(it,d);return cols.length?`<div class="ev-box sim-attrs">${cols.join('')}</div>${note?`<small class="muted">${esc(note)}</small>`:''}<small class="muted block">The choices write the specification below — you can still edit it.</small>`:''}
function simSpecSync(it,d){d.nm.spec=varSpec(it,varVals(it,d),d.size==='__other'?String(d.otherSize||'').trim():(d.size||''),'')}
CH.simCat=el=>{const m=ui.modal.d;m.cat=el.value;m.size='';m.av={};m.avo={};m.otherSize='';const it=(D.itemMap||{})[el.value];
  if(it){m.nm.desc=it.desc;m.nm.unit=it.unit||m.nm.unit;m.nm.cat=it.category||'';
    // start from what the ticked items say (e.g. GI, Class Light, 40 mm)
    const g=simGroups().groups.find(x=>x.id===m.gid);const src=[m.nm.spec].concat(g?g.items.filter(o=>m.sel[o.key]).map(o=>o.desc+' '+(o.spec||'')):[]).join(' , ');const gv=varGuess(it,src);
    for(const a of it.attrs||[]) if(gv.vals[a.name]) m.av[a.name]=gv.vals[a.name];if(gv.size&&varSizesFor(it,m).includes(gv.size)) m.size=gv.size;else m.size=simSizePick(it,m,src);
    if((it.attrs||[]).length||(it.sizes||[]).length) simSpecSync(it,m);else if(it.spec) m.nm.spec=it.spec}render()};
CH.simAv=el=>{const m=ui.modal.d;const it=(D.itemMap||{})[m.cat];const a=it&&it.attrs[+el.dataset.a];if(!a) return;m.av=m.av||{};m.av[a.name]=el.value;
  if(it.rel&&it.rel.by===a.name){for(const b of it.attrs){if(b===a) continue;const v=m.av[b.name];if(v&&(!varShowAttr(it,m,b)||v!=='__other'&&!varOptsFor(it,m,b).includes(v))) m.av[b.name]=''}if(m.size&&m.size!=='__other'&&!varSizesFor(it,m).includes(m.size)) m.size=''}
  simSpecSync(it,m);render()};
CH.simSize=el=>{const m=ui.modal.d;const it=(D.itemMap||{})[m.cat];m.size=el.value;if(it) simSpecSync(it,m);render()};
CH.simAvTyped=el=>{const m=ui.modal.d;const it=(D.itemMap||{})[m.cat];if(it){setTimeout(()=>{simSpecSync(it,m);render()},0)}};
A.simNotSame=d=>{const l=simIgnored();if(!l.includes(d.g)) l.push(d.g);try{localStorage.setItem('ph-sim-ignore',JSON.stringify(l))}catch(e){}if(ui.modal&&ui.modal.type==='simConv') closeModal();toast('Shown as different items from now on (on this computer).');render()};
A.simConvSave=async()=>{const m=ui.modal;const g=simGroups().groups.find(x=>x.id===m.d.gid);if(!g) return;const nm={desc:String(m.d.nm.desc||'').trim(),spec:String(m.d.nm.spec||'').trim(),unit:String(m.d.nm.unit||'').trim()};
  if(!nm.desc) return toast('Enter the item name.','err');if(!nm.unit) return toast('Enter the unit.','err');
  const ticked=g.items.filter(o=>m.d.sel[o.key]);if(!ticked.length) return toast('Tick the items that are the same.','err');
  const cat=m.d.nm.cat||(ticked[0]&&ticked[0].cat)||'';const plan=[];const skip=[];
  for(const o of ticked){if(o.desc===nm.desc&&(o.spec||'')===nm.spec&&o.unit===nm.unit) continue;let factor=0;if(o.unit!==nm.unit){factor=num(m.d.f[simFk(o.key)]);if(!(factor>0)){skip.push(o);continue}}
    plan.push({from:{desc:o.desc,spec:o.spec||'',unit:o.unit},to:{desc:nm.desc,spec:nm.spec,unit:nm.unit,cat:cat&&cat!==o.cat?cat:''},...(factor?{factor}:{})})}
  if(skip.length) return toast(`Enter how many ${nm.unit} make one ${skip[0].unit} for ${skip[0].desc} ${skip[0].spec||''}.`,'err');
  if(!plan.length) return toast('Those items already have this name.','err');
  let docs=0;const dry=await run(async()=>{for(const p of plan){const j=await api('/api/items/rename',Object.assign({dry:true},p));docs+=j.docs||0}return true});if(!dry) return;
  confirmBox({title:'Convert to one name',body:`<p>${plan.length} item name${plan.length===1?'':'s'} will become <b>${esc(nm.desc)}</b> ${esc(nm.spec)} (${esc(nm.unit)}) in <b>${docs}</b> record${docs===1?'':'s'}.</p><p class="small muted">Their stock and history come together under this name. A backup is made before the change.</p>`,yes:'Convert',
    onYes:async()=>{let n=0;const ok=await run(async()=>{for(const p of plan){const j=await api('/api/items/rename',p);n+=j.docs||0}return true});if(ok){closeModal();toast(`${plan.length} name${plan.length===1?'':'s'} converted to ${nm.desc} ${nm.spec} — ${n} records`)}}})};

// tidy-up page: every group of similar names
HQ_VIEWS.push('simnames');Object.assign(VIEW_PERM,{simnames:['masters_items']});Object.assign(TITLES,{simnames:['Tidy item names','The same item written in different ways — keep one name for each']});
function vSimNames(){const gs=simLive();const q=norm(ui.f.sq||'');const list=q?gs.filter(g=>g.items.some(o=>norm(o.desc+' '+o.spec).includes(q))):gs;
  return `<div class="toolbar"><div class="search-inp grow">${icon('search')}<input class="inp" id="f-sq" placeholder="Find — e.g. GI pipe, sluice valve, 150 mm" data-bind="f.sq" data-rerender="1" value="${esc(ui.f.sq||'')}"></div><span class="muted">${list.length} group${list.length===1?'':'s'}</span><button class="btn" data-act="go" data-v="finditems">${icon('box')} Find items</button></div>
   <div class="notice info">${icon('help')}<span>Each group is items of the same type, material and size written in different ways. Press <b>Choose &amp; convert</b>, tick the ones that are really the same (e.g. only Class Light), give them one name — type it, use one of theirs, or pick it from the item catalogue — and convert. Do the rest of the group the same way. If they are all different items, press <b>Not the same</b>.</span></div>
   ${list.length?list.slice(0,80).map(g=>`<section class="card sim-card"><div class="card-h"><h3>${esc(g.items[0].desc)} <span class="muted small">· ${g.items.length} ways of writing</span></h3><div class="acts"><button class="btn sm" data-act="simNotSame" data-g="${esc(g.id)}">Not the same</button><button class="btn sm primary" data-act="simConvG" data-g="${esc(g.id)}">${icon('check','xs')} Choose &amp; convert…</button></div></div>
     <div class="list">${g.items.map(o=>`<div class="li"><div class="grow"><b>${esc(o.desc)}</b> <small>${esc(o.spec||'')}</small></div><span class="small muted">${esc(o.unit)} · ${simUseTxt(o)}</span></div>`).join('')}</div></section>`).join('')+(list.length>80?`<p class="muted small">Showing 80 — type to narrow down.</p>`:'')
   :emptyBox(ART.x('clip','e-art'),'No similar names','Every item is written one way. Well done.')}`}
A.simConvG=d=>{const g=simGroups().groups.find(x=>x.id===d.g);if(g) simOpen(g,null)};
{const prev=view;view=function(){if(ui.role==='hq'&&ui.view==='simnames') return vSimNames();return prev.apply(this,arguments)}}
Object.assign(ACT_PERM,{simItem:['masters_items'],simConvSave:['masters_items'],simConvG:['masters_items'],simNotSame:['masters_items'],simTick:['masters_items'],simUseName:['masters_items']});

// 9.46.3: always reachable — a menu entry under Masters (with the count) and a button on Find items
{const prev=navItems;navItems=function(){const n=prev();if(ui.role==='hq'&&viewAllowed('simnames')){const i=n.findIndex(x=>x.v==='finditems');let c=0;try{c=simLive().length}catch(e){}n.splice(i>=0?i+1:n.length,0,{v:'simnames',l:'Tidy item names',i:'layers',b:c})}return n}}
{const prev=vFind;vFind=function(){const h=prev.apply(this,arguments);if(ui.role!=='hq'||!can('masters_items')) return h;let c=0;try{c=simLive().length}catch(e){}
  return h.replace('</div>',`</div>`).replace(/(<div class="toolbar"><div class="search-inp grow">[\s\S]*?<\/div>)/,`$1<button class="btn" data-act="go" data-v="simnames">${icon('layers')} Tidy item names${c?` <span class="badge">${c}</span>`:''}</button>`)}}

CH.simDescTyped=el=>{const m=ui.modal&&ui.modal.d;if(!m) return;const it=m.cat&&(D.itemMap||{})[m.cat];if(!it||norm(it.desc)!==norm(m.nm.desc)){m.cat='';m.catNo=''}render()};

/* ---------- merge (club) ticked items into one (9.68.0) ----------
   Find items → tick two or more items that are really the same (NIPPLE, Nipples, GI nipple …) → Merge.
   Choose the name to keep (or correct it); every other one is renamed into it in every demand, quotation,
   PO, receipt, challan, stock and consumption entry — the same rename as Edit — so stock and history come
   together under one name. */
{const prev=vFind;vFind=function(){let h=prev.apply(this,arguments);const n=Object.keys(ui.sel.fi||{}).length;if(n<2) return h;
  const k='<div class="toolbar pad fi-bulk">';const i=h.indexOf(k);if(i<0) return h;const j=h.indexOf('</span>',i)+7;
  return h.slice(0,j)+`<button class="btn sm primary" data-act="mgOpen">${icon('layers')} Merge ${n} items into one</button>`+h.slice(j)}}
A.mgOpen=()=>{const keys=Object.keys(ui.sel.fi||{});const idx=itemIndex();const items=keys.map(k=>idx.find(o=>o.key===k)).filter(Boolean);if(items.length<2) return toast('Tick at least two items.','err');
  const keep=items.slice().sort((a,b)=>(b.dem+b.hq+b.sites.length*10)-(a.dem+a.hq+a.sites.length*10))[0];
  openModal({type:'merge',items,keep:keep.key,d:{desc:keep.desc,spec:keep.spec||'',unit:keep.unit||''},docs:null});mgCount()};
async function mgCount(){const m=ui.modal;if(!m||m.type!=='merge') return;let docs=0;try{for(const o of m.items) if(o.key!==m.keep){const j=await api('/api/items/rename',{dry:true,from:{desc:o.desc,spec:o.spec,unit:o.unit},to:{desc:m.d.desc,spec:m.d.spec,unit:m.d.unit}});docs+=j.docs||0}m.docs=docs}catch(e){m.docs=null}if(ui.modal===m) render()}
A.mgKeep=d=>{const m=ui.modal;const o=m.items.find(x=>x.key===d.k);if(!o) return;m.keep=o.key;m.d={desc:o.desc,spec:o.spec||'',unit:o.unit||''};m.docs=null;render();mgCount()};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='merge') return prev.apply(this,arguments);const d=m.d;const units=[...new Set(m.items.map(o=>norm(o.unit)))];
  const where=o=>[o.hq?'HQ '+fq(o.hq):'',o.sites.length?o.sites.length+' site'+(o.sites.length>1?'s':''):'',o.dem?'demand '+fq(o.dem):'',o.pos.length?o.pos.length+' PO':''].filter(Boolean).join(' · ')||'catalogue only';
  return wrap(`Merge ${m.items.length} items into one`,`<p class="small muted">Choose the name to keep — the others are changed into it everywhere: demands, quotations, POs, receipts, challans, stock and consumption. Their stock and history come together under this one name.</p>
   <div class="mg-list">${m.items.map(o=>`<label class="perm ${m.keep===o.key?'on':''}"><input type="radio" name="mgk" data-act="mgKeep" data-k="${esc(o.key)}" ${m.keep===o.key?'checked':''}><span><b>${esc(o.desc)}</b>${o.spec?' · '+esc(o.spec):''} <span class="chip plain xs">${esc(o.unit||'—')}</span><small>${esc(catName(o.cat))} · ${esc(where(o))}</small></span></label>`).join('')}</div>
   <h3 class="h3" style="margin:12px 0 6px">Keep as</h3><div class="fields">${field('Item name *','modal.d.desc',d.desc)}${field('Specification / size','modal.d.spec',d.spec)}${field('Unit *','modal.d.unit',d.unit)}</div>
   ${units.length>1?`<div class="notice warn">${icon('alert')}<span>These items have different units (${esc(m.items.map(o=>o.unit||'—').filter((x,i,a)=>a.indexOf(x)===i).join(', '))}). Quantities are <b>not converted</b> — they are added as they are, under <b>${esc(d.unit)}</b>. Merge only items counted in the same unit, or convert the unit first with Edit.</span></div>`:''}
   <p class="small">${m.docs==null?'Counting the records to change…':`<b>${m.docs}</b> record${m.docs===1?'':'s'} will be changed.`}</p>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="mgGo" ${ui.busy?'disabled':''}>${icon('layers')} Merge into “${esc(d.desc)}”</button>`)}}
A.mgGo=async()=>{const m=ui.modal,d=m.d;if(!String(d.desc||'').trim()) return toast('Enter the item name to keep.','err');if(!String(d.unit||'').trim()) return toast('Enter the unit.','err');
  const to={desc:String(d.desc).trim(),spec:String(d.spec||'').trim(),unit:String(d.unit).trim()};const kept=m.items.find(o=>o.key===m.keep);let n=0;
  const ok=await run(async()=>{for(const o of m.items){if(o.key===m.keep&&norm(o.desc)===norm(to.desc)&&norm(o.spec)===norm(to.spec)&&norm(o.unit)===norm(to.unit)) continue;const j=await api('/api/items/rename',{from:{desc:o.desc,spec:o.spec,unit:o.unit},to});n+=j.docs||0}return true});
  if(ok){ui.sel.fi={};closeModal();toast(`${m.items.length} items merged into ${to.desc}${to.spec?' · '+to.spec:''} — ${n} record${n===1?'':'s'} changed`)}};
Object.assign(ACT_PERM,{mgOpen:'masters_items',mgGo:'masters_items'});
