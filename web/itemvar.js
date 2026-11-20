/* One item with its types and sizes from Excel (9.16.0).
   A template for ONE catalogue item: its name, category, unit, GST and HSN at the top, then a
   table with one row for each type (or type and size). The first column is the main choice
   (e.g. Type); a column named Size holds the sizes; every other column is another choice
   (Class, IS code, Ends …). A cell may hold several values separated by commas.
   On upload the item is built: each column becomes a drop-down with all its values, the sizes
   become the size list, and each type keeps only its own sizes and choices (after a site picks
   the type, only those are shown). Reachable from the item editor (Fill from Excel) and from
   Item catalogue → Excel template. */

const IV_TOP=[['Item name','name'],['Category','cat'],['Unit','unit'],['GST %','gst'],['HSN code','hsn'],['Note / specification','note']];
const IV_MARK='TYPES AND SIZES — one row for each type (add more columns for more choices)';
const ivList=v=>String(v??'').split(/[,\n;]/).map(s=>s.trim()).filter(Boolean);
const ivUniq=a=>a.filter((s,i)=>a.findIndex(t=>norm(t)===norm(s))===i);
const ivIsSize=h=>/^sizes?\b|^size\s*\/|^dia(meter)?\b/i.test(String(h).replace(/\*/g,'').trim());

// the sheet for an item (or the example when there is none)
function ivSheet(it){const top=it?[it.desc,catName(it.category),it.unit||'',it.gst??'',it.hsn||'',it.spec||'']:['Cable','Electrical','Mtr','18','8544','ISI marked'];
  const rows=IV_TOP.map(([l],i)=>[l,top[i]]);rows.push([],[IV_MARK]);
  let head,body;
  if(!it){head=['Type*','Size*','Conductor','Cores','Insulation','IS code'];
    body=[['House wire','0.75 sq mm, 1 sq mm, 1.5 sq mm, 2.5 sq mm, 4 sq mm, 6 sq mm','Copper','1 core','PVC FR, FR-LSH','IS 694'],
      ['Multicore flexible','0.5 sq mm, 0.75 sq mm, 1 sq mm, 1.5 sq mm, 2.5 sq mm','Copper','2 core, 3 core, 4 core','PVC','IS 694'],
      ['LT power (armoured)','4 sq mm, 6 sq mm, 10 sq mm, 16 sq mm, 25 sq mm, 35 sq mm, 50 sq mm','Copper, Aluminium','2 core, 3.5 core, 4 core','XLPE','IS 7098 (Part 1)'],
      ['Submersible flat','1.5 sq mm, 2.5 sq mm, 4 sq mm, 6 sq mm','Copper','3 core','PVC','IS 694']]}
  else{const at=it.attrs||[];const r=it.rel&&it.rel.by&&it.rel.map?it.rel:null;const main=r?at.find(a=>a.name===r.by):at[0];const rest=at.filter(a=>a!==main);
    head=[...(main?[main.name+(main.req?'*':'')]:[]),'Size',...rest.map(a=>a.name+(a.req?'*':''))];
    if(main&&r) body=main.opts.map(o=>{const x=r.map[o]||{};return [o,(Array.isArray(x.sizes)?x.sizes:it.sizes||[]).join(', '),...rest.map(a=>(Array.isArray(x[a.name])?x[a.name]:Object.values(r.map).some(y=>Array.isArray(y[a.name]))?[]:a.opts).join(', '))]});
    else if(main) body=main.opts.map(o=>[o,(it.sizes||[]).join(', '),...rest.map(a=>a.opts.join(', '))]);
    else body=[[(it.sizes||[]).join(', ')]];
    if(!body.length) body=[head.map(()=>'')]}
  rows.push(head,...body);return rows}

A.ivDown=d=>{const it=d&&d.id?D.itemMap[d.id]:null;const m=ui.modal;
  // from the item editor: what is in the form now
  const cur=m&&m.type==='item'&&d&&d.form?ivFromForm(m):it;
  const how=[['How to fill the template for one item'],[''],
    ['1. Top: the item name and unit are needed. Category as in the Categories sheet (blank = guessed from the name). GST %, HSN and note are optional.'],
    ['2. Table: the heading row is under "'+IV_MARK.split(' —')[0]+'". The FIRST column is the main choice, e.g. Type, Material or Class. Rename it as you like.'],
    ['3. A column named "Size" holds the sizes. Put several sizes in one cell separated by commas, or one size per row — both work.'],
    ['4. Every other column is another choice (Conductor, Class, IS code, Ends, Pressure …). Add as many columns as you need.'],
    ['5. One row for each type. A type may have several rows (e.g. one row per size). Leave a cell blank if that choice does not apply to that type.'],
    ['6. Put * after a heading (e.g. Type*) when the site must choose it.'],
    ['7. After a site chooses the type, only the sizes and choices on that type\'s rows are shown.'],
    ['8. Upload: Item catalogue → Excel template → Upload one item, or in the item window → Fill from Excel. You see the item before saving. If the item already exists, its types and sizes are replaced by the sheet; its photo, rates and history are kept.'],
    [''],['Units in use: '+UNITS.join(', ')]];
  const cats=[['Category','Code']].concat(CATS.map(c=>[c.name,c.id]));
  const nm=cur&&cur.desc?String(cur.desc).replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-').toLowerCase():'';
  saveXlsx(nm?'item-'+nm+'.xlsx':'procurehub-one-item-template.xlsx',[{name:'Item',rows:ivSheet(cur)},{name:'How to fill',rows:how},{name:'Categories',rows:cats}])};

function ivFromForm(m){const d=m.d;const it={desc:d.desc||'',category:d.category,unit:d.unit,gst:d.gst,hsn:d.hsn,spec:d.spec,sizes:ivList(d.sizesText),attrs:attrsFromDraft(d.attrs)};
  const rel=d.rel!==undefined?d.rel:(m.id&&D.itemMap[m.id]&&D.itemMap[m.id].rel);if(rel) it.rel=rel;if(!it.desc&&!it.attrs.length&&!it.sizes.length) return null;return it}

// read the sheet into an item: {desc,cat,unit,gst,hsn,note,sizes,attrs,rel,types}
function ivParse(rows){rows=rows||[];const top={};let hi=-1;
  for(let r=0;r<rows.length;r++){const row=rows[r]||[];const a=String(row[0]??'').trim();if(!a) continue;
    if(/^types and sizes/i.test(a)){hi=r+1;while(hi<rows.length&&!(rows[hi]||[]).some(c=>String(c??'').trim())) hi++;break}
    const t=IV_TOP.find(([l])=>norm(l)===norm(a)||norm(a).startsWith(norm(l.split(' ')[0])+' ')&&norm(l).startsWith(norm(a.split(' ')[0])));if(t) top[t[1]]=String(row[1]??'').trim()}
  if(hi<0) throw {message:'This is not the ProcureHub one-item template: the line "TYPES AND SIZES" was not found. Download the template and fill that.'};
  if(!top.name) throw {message:'Write the item name at the top of the sheet.'};
  const H=(rows[hi]||[]).map(c=>String(c??'').trim());const cols=[];H.forEach((h,i)=>{if(h) cols.push({i,name:h.replace(/\*+\s*$/,'').trim().slice(0,40),req:/\*\s*$/.test(h),size:ivIsSize(h)})});
  if(!cols.length) throw {message:'The heading row of the table is empty.'};
  const dupe=cols.find((c,j)=>cols.findIndex(x=>norm(x.name)===norm(c.name))!==j);if(dupe) throw {message:`The column “${dupe.name}” is there twice.`};
  // more than one size-like column (Size (mm), Size (inch), Size range …): the one named just "Size" — or the first — is the size; the others are choices
  let sz=cols.filter(c=>c.size);if(sz.length>1){const keep=sz.find(c=>/^sizes?$/i.test(c.name))||sz[0];for(const c of sz) if(c!==keep) c.size=false;sz=[keep]}
  const ch=cols.filter(c=>!c.size);const main=ch[0]||null;const szc=sz[0]||null;
  const recs=[];for(let r=hi+1;r<rows.length;r++){const row=rows[r]||[];const v={};let any=false;for(const c of cols){v[c.name]=ivList(row[c.i]);if(v[c.name].length) any=true}if(any) recs.push({row:r+1,v})}
  if(!recs.length) throw {message:'Fill at least one row in the table under the headings.'};
  const sizes=szc?ivUniq(recs.flatMap(x=>x.v[szc.name])):[];
  const attrs=ch.map(c=>({name:c.name,opts:ivUniq(recs.flatMap(x=>x.v[c.name])).map(o=>o.slice(0,80)),req:c.req||(c===main&&!/\*/.test(H.join(''))),showName:/^(class|pressure|grade|pn)\b/i.test(c.name)})).filter(a=>a.opts.length);
  let rel=null;const types=[];
  if(main&&attrs.some(a=>a.name===main.name)){const map={};
    for(const x of recs){const ts=x.v[main.name];if(!ts.length) continue;
      for(const t of ts){const k=(attrs.find(a=>a.name===main.name).opts.find(o=>norm(o)===norm(t)))||t;const e=map[k]||(map[k]={});
        for(const c of ch) if(c!==main&&x.v[c.name].length) e[c.name]=ivUniq((e[c.name]||[]).concat(x.v[c.name]));
        if(szc&&x.v[szc.name].length) e.sizes=ivUniq((e.sizes||[]).concat(x.v[szc.name]))}}
    // rows with no type give their values to every type
    for(const x of recs.filter(x=>!x.v[main.name].length)) for(const k in map){for(const c of ch) if(c!==main&&x.v[c.name].length) map[k][c.name]=ivUniq((map[k][c.name]||[]).concat(x.v[c.name]));if(szc&&x.v[szc.name].length) map[k].sizes=ivUniq((map[k].sizes||[]).concat(x.v[szc.name]))}
    for(const k of Object.keys(map)) types.push({name:k,n:(map[k].sizes||[]).length,ch:ch.filter(c=>c!==main&&map[k][c.name]).map(c=>c.name)});
    const varies=Object.keys(map).length>1&&(ch.some(c=>c!==main&&Object.values(map).some(e=>JSON.stringify(e[c.name]||null)!==JSON.stringify(Object.values(map)[0][c.name]||null)))||szc&&Object.values(map).some(e=>JSON.stringify(e.sizes||null)!==JSON.stringify(Object.values(map)[0].sizes||null)));
    if(varies) rel={by:main.name,map}}
  let unit=top.unit||'';if(unit){const u=UNITS.find(u=>norm(u)===norm(unit));if(u) unit=u}
  if(top.gst&&!(num(top.gst)>=0&&num(top.gst)<=100)) throw {message:'GST % must be 0 to 100.'};
  return {desc:top.name.replace(/\s+/g,' ').slice(0,120),cat:top.cat||'',unit,gst:top.gst||'',hsn:top.hsn||'',note:top.note||'',sizes,attrs,rel,types,rows:recs.length}}

async function ivRead(f){const r=await fetch('/api/xlsx/read',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream'},body:f});const j=await r.json().catch(()=>null);
  if(!r.ok||!j) throw {message:(j&&j.error)||'The file could not be read.'};const sh=j.sheets||[];
  // the sheet that has the TYPES AND SIZES line (normally the first)
  const s=sh.find(rows=>(rows||[]).some(row=>/^types and sizes/i.test(String((row||[])[0]??'').trim())))||sh[0];return ivParse(s)}

// put what was read into the item window
function ivApply(m,x){const d=m.d;const blankNew=!m.id;
  if(blankNew||!String(d.desc||'').trim()) d.desc=x.desc;
  if(x.cat){const t=norm(x.cat);const c=CATS.find(c=>norm(c.name)===t||norm(c.id)===t);if(c) d.category=c.id}else if(blankNew&&(!d.category||d.category==='others')) d.category=classify(x.desc,'').cat||'others';
  if(x.unit) d.unit=x.unit;if(x.gst!=='') d.gst=String(num(x.gst));if(x.hsn) d.hsn=x.hsn;if(x.note) d.spec=x.note;
  d.sizesText=x.sizes.join(', ');d.attrs=attrsToDraft(x.attrs,true);d.exact=true;d.rel=x.rel||null;d.ivInfo={name:x.file||'',types:x.types,rel:!!x.rel,rows:x.rows,nS:x.sizes.length,nA:x.attrs.length}}

CH.ivFile=async el=>{const f=el.files&&el.files[0];el.value='';if(!f) return;const m=ui.modal;toast('Reading '+f.name+'…');
  try{const x=await ivRead(f);x.file=f.name;
    if(m&&m.type==='item'){ivApply(m,x);render();toast('Filled from '+f.name+' — check and press Save item')}
    else{const ex=D.items.find(i=>norm(i.desc)===norm(x.desc));A.editItem({id:ex?ex.id:null});const mm=ui.modal;if(!ex&&mm.d) mm.d.desc=x.desc;ivApply(mm,x);render();
      toast((ex?'“'+ex.desc+'” is already in the catalogue: its types and sizes will be replaced. ':'')+'Check the item and press Save item')}}
  catch(e){toast(e.message||'The file could not be read.','err')}};

// the box in the item window
{const prev=attrsEditor;attrsEditor=function(m){const h=prev.apply(this,arguments);if(m.type!=='item'||!(ui.role==='hq'&&can('masters_items'))) return h;const d=m.d;const inf=d.ivInfo;
  return `<div class="f full iv-box"><div class="row tight"><b>${icon('dl','xs')} Types and sizes from Excel</b><span class="small muted grow">Fill one row for each type with its sizes and other choices, then upload it here.</span>
     <button type="button" class="btn sm" data-act="ivDown" data-form="1">${icon('dl')} Download template</button><label class="btn sm primary" for="f-ivfile">${icon('ul')} Upload filled</label><input type="file" id="f-ivfile" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden data-act-change="ivFile"></div>
     ${inf?`<div class="notice ok small">${icon('check')}<span>From <b>${esc(inf.name)}</b>: ${inf.rows} row${inf.rows===1?'':'s'}, ${inf.nA} choice${inf.nA===1?'':'s'}, ${inf.nS} size${inf.nS===1?'':'s'}.${inf.rel?` Each ${esc(d.attrs[0]?d.attrs[0].name.toLowerCase():'type')} keeps its own sizes and choices: ${inf.types.slice(0,6).map(t=>`<b>${esc(t.name)}</b> ${t.n?t.n+' size'+(t.n===1?'':'s'):''}`).join(' · ')}${inf.types.length>6?' …':''}.`:''} Check below, then press <b>Save item</b>.</span></div>`:''}</div>`+h}}

// Item catalogue → Excel template: a card for one item
{const prev=v6Modal;v6Modal=(m,busy)=>{let h=prev(m,busy);if(m.type!=='itemXlMenu') return h;
  const i=h.indexOf('Upload filled template</b>');const j=i<0?-1:h.lastIndexOf('<div class="crt-en">',i);if(j<0) return h;
  return h.slice(0,j)+`<div class="crt-en"><b>${icon('layers')} One item with types and sizes</b><small class="muted">A template for a single item: one row for each type with its sizes and other choices (e.g. Cable → House wire, Armoured …). Upload it to create or update that item.</small><div class="row tight"><button class="btn sm" data-act="ivDown">Download</button><label class="btn sm primary" for="f-ivfile2">Upload one item…</label><input type="file" id="f-ivfile2" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden data-act-change="ivFile"></div></div>`+h.slice(j)}}

Object.assign(ACT_PERM,{ivDown:'masters_items',ivFile:'masters_items'});
