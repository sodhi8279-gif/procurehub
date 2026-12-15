'use strict';
/* Infrastructure categories (9.57.0). The administrator keeps the list (IT, Office furniture,
   Machinery, Containers, Generators …) in Infrastructure → Categories. Every infrastructure item
   belongs to one category; the list can be filtered and is totalled by category. Items entered
   before this get a category guessed from their type until someone sets it. */
const IC_DEF=['IT','Office furniture','Machinery','Containers','Generators','Sheds / camps','Formwork & scaffolding','Testing equipment','Others'];
const icList=()=>{const c=S.config&&S.config.infraCats;return Array.isArray(c)&&c.length?c:IC_DEF};
function icGuess(a){if(a.category&&icList().includes(a.category)) return a.category;const t=String(a.type||a.name||'').toLowerCase();
  const pick=x=>icList().find(c=>c.toLowerCase()===x.toLowerCase());
  return (/(^|\W)it\b|computer|printer|cctv|laptop|network/.test(t)&&pick('IT'))||(/furniture|chair|table|almirah|rack/.test(t)&&pick('Office furniture'))||(/generator|dg set|\bdg\b/.test(t)&&pick('Generators'))
    ||(/container|site office|porta/.test(t)&&pick('Containers'))||(/shed|camp/.test(t)&&pick('Sheds / camps'))||(/shutter|scaffold|formwork/.test(t)&&pick('Formwork & scaffolding'))||(/test/.test(t)&&pick('Testing equipment'))
    ||(/plant|mixer|excavator|jcb|crane|hydra|pump|compactor|roller|welding|cutting|machine/.test(t)&&pick('Machinery'))||pick('Others')||icList()[icList().length-1]}
const icCanEdit=()=>isAdm()||can('fleet_edit');

// the asset window: category first, then type
{flInfraType=function(d){if(!d.category) d.category=d.type?icGuess(d):'';
  return `<select class="inp" id="ic-cat" data-act-change="icPick" aria-label="Category"><option value="">— choose —</option>${icList().map(c=>`<option ${d.category===c?'selected':''}>${esc(c)}</option>`).join('')}</select>`}}
CH.icPick=el=>{const d=ui.modal.d;const v=el.value;const old=d.category;d.category=v;d.typeOther=false;
  if(!d.type||d.type===old||icList().includes(d.type)||FL_INFRA.includes(d.type)){if(FL_INFRA.includes(v)) CH.flTypeSel({value:v});else d.type=v}if(/generator|machinery/i.test(v)) return A.flFuelNeed({val:'yes'});if(/container|furniture|^it$|shed|camp/i.test(v)) return A.flFuelNeed({val:'no'});render()};
{const prev=A.flSaveAsset;A.flSaveAsset=async function(){const m=ui.modal;if(m&&m.d&&m.d.kind==='infra'&&!m.d.category) return toast('Choose the category (IT, Office furniture, Machinery …).','err');return prev.apply(this,arguments)}}

// the list: filter and totals by category
{const prev=vFlAssets;vFlAssets=function(kind){if(kind!=='infra') return prev.apply(this,arguments);const f=ui.f.icF||'';const A0=S.assets;
  const pid=flPid();const mine=A0.filter(a=>a.kind==='infra'&&flIn(a,pid));const cnt={};for(const a of mine){const c=icGuess(a);cnt[c]=(cnt[c]||0)+1}
  let h;if(f){S.assets=A0.filter(a=>a.kind!=='infra'||icGuess(a)===f);try{h=prev.apply(this,arguments)}finally{S.assets=A0}}else h=prev.apply(this,arguments);
  const bar=`<div class="toolbar ic-bar"><span class="small muted">Category</span>${seg('icF',[['',`All (${mine.length})`],...icList().filter(c=>cnt[c]).map(c=>[c,`${c} (${cnt[c]})`])],f)}<span class="spacer"></span>${icCanEdit()?`<button class="btn sm" data-act="icEdit">${icon('edit')} Categories</button>`:''}</div>`;
  return bar+h}}
{const prev=vFlAssetSum;vFlAssetSum=function(kind){const h=prev.apply(this,arguments);if(kind!=='infra') return h;const all=S.assets.filter(a=>a.kind==='infra');if(!all.length) return h;
  const sites=flSitesOf(all);const cats=icList().filter(c=>all.some(a=>icGuess(a)===c));
  const t=`<section class="card"><div class="card-h"><h2>By category</h2><span class="sub">quantity at each site</span>${icCanEdit()?`<div class="acts"><button class="btn sm" data-act="icEdit">${icon('edit')} Categories</button></div>`:''}</div><div class="tw"><table class="t"><thead><tr><th>Category</th>${sites.map(p=>`<th class="num">${esc(p?projCode(p)||flSite(p):'HQ')}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>
   ${cats.map(c=>{const l=all.filter(a=>icGuess(a)===c);return `<tr><td><b>${esc(c)}</b></td>${sites.map(p=>{const n=l.filter(a=>(a.projectId||'')===p).reduce((s,a)=>s+(num(a.qty)||1),0);return `<td class="num">${n||'<span class="muted">—</span>'}</td>`}).join('')}<td class="num"><b>${fq(l.reduce((s,a)=>s+(num(a.qty)||1),0))}</b></td></tr>`}).join('')}</tbody></table></div></section>`;
  return h+t}}
A.icEdit=()=>openModal({type:'icEdit',d:{list:icList().map(c=>({old:c,name:c})),add:''}});
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='icEdit') return prev.apply(this,arguments);const d=m.d;const used=c=>S.assets.filter(a=>a.kind==='infra'&&icGuess(a)===c).length;
  return wrap('Infrastructure categories',`<p class="small muted">The categories every infrastructure item is filed under. Renaming one renames it on its items too. A category with items cannot be removed.</p>
   <div class="tw"><table class="t"><tbody>${d.list.map((c,i)=>`<tr><td><input class="inp sm" data-bind="modal.d.list.${i}.name" value="${esc(c.name)}" aria-label="Category ${i+1}"></td><td class="small muted">${c.old?used(c.old)+' items':'new'}</td><td><button class="btn sm ghost" data-act="icDel" data-i="${i}" ${c.old&&used(c.old)?'disabled title="It has items"':''} aria-label="Remove ${esc(c.name)}">${icon('trash')}</button></td></tr>`).join('')}</tbody></table></div>
   <div class="row" style="margin-top:8px;gap:6px"><input class="inp" style="max-width:260px" data-bind="modal.d.add" value="${esc(d.add||'')}" placeholder="New category, e.g. Survey instruments" aria-label="New category"><button class="btn" data-act="icAdd">${icon('plus')} Add</button></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="icSave" ${ui.busy?'disabled':''}>${icon('check')} Save categories</button>`)}}
A.icAdd=()=>{const d=ui.modal.d;const v=String(d.add||'').trim();if(!v) return;if(d.list.some(c=>c.name.toLowerCase()===v.toLowerCase())) return toast('That category is already there.','err');d.list.push({old:'',name:v});d.add='';render()};
A.icDel=d=>{ui.modal.d.list.splice(+d.i,1);render()};
A.icSave=async()=>{const L=ui.modal.d.list.map(c=>({old:c.old,name:String(c.name||'').trim()})).filter(c=>c.name);const names=L.map(c=>c.name.toLowerCase());if(new Set(names).size!==names.length) return toast('Two categories have the same name.','err');if(!L.length) return toast('Keep at least one category.','err');
  const ren=L.filter(c=>c.old&&c.old!==c.name);
  if(await run(async()=>{await updDoc('config','main',{infraCats:L.map(c=>c.name)});for(const r of ren) for(const a of S.assets.filter(a=>a.kind==='infra'&&icGuess(a)===r.old)) await updDoc('assets',a.id,{category:r.name})},'Categories saved')) closeModal()};
Object.assign(ACT_PERM,{icEdit:'fleet_edit',icSave:'fleet_edit',icAdd:'fleet_edit',icDel:'fleet_edit'});
// the Excel download and anywhere the item is named: category with it
{const prev=A.flAssetXlsx;if(prev) A.flAssetXlsx=function(d){if(d&&d.kind==='infra'){const A0=S.assets;S.assets=A0.map(a=>a.kind==='infra'?Object.assign({},a,{type:icGuess(a)+' · '+(a.type||'')}):a);try{return prev.apply(this,arguments)}finally{S.assets=A0}}return prev.apply(this,arguments)}}
