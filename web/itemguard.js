/* Stock before changing or deleting an item (9.32.7).
   The item window (Find items → Edit, HQ store / site stock → Convert) and the catalogue's Edit
   window show where the item is lying now: HQ store, each site, and with contractors. An item that
   is still in stock anywhere cannot be deleted — the window says where, and offers to club it into
   another item (its stock moves there) or to correct it instead. The server refuses too. */

// stock of a set of item keys: [{where, pid, k, spec, unit, qty}]
function igStock(keys){const out=[];const ks=new Set(keys);const r3=x=>Math.round(x*1000)/1000;
  for(const k of ks){let hq=0;try{hq=typeof icHq==='function'?icHq(k):0}catch(e){}if(!hq&&D.stock[k]) hq=D.stock[k].bal||0;if(Math.abs(hq)>1e-9){const s=D.stock[k]||{};out.push({where:'HQ store',pid:'',k,spec:s.spec||'',unit:s.unit||'',qty:r3(hq)})}}
  for(const p in D.site) for(const k in D.site[p]){if(!ks.has(k)) continue;const r=D.site[p][k];if(Math.abs(r.bal||0)>1e-9) out.push({where:projLabel(p),pid:p,k,spec:r.spec||'',unit:r.unit,qty:r3(r.bal)})}
  for(const p of S.projects.map(x=>x.id)){let hs={};try{hs=headStock(p)}catch(e){}for(const hid in hs){for(const k in hs[hid].items){if(!ks.has(k)) continue;const r=hs[hid].items[k];if(r.qty>1e-9){const h=projHeads(p,true).find(x=>x.id===hid)||{};out.push({where:(h.name||'Contractor')+' (with contractor) · '+projCodeOnly(p),pid:p,k,spec:r.spec||'',unit:r.unit,qty:r3(r.qty),head:true})}}}}
  return out}
// keys of one item, or of every size of a catalogue item
function igKeys(desc,spec,unit,all){if(!all) return [itemKey(desc,spec||'',unit)];const n=norm(desc);const ks=new Set();
  for(const o of itemIndex()) if(norm(o.desc)===n) ks.add(o.key);for(const p in D.site) for(const k in D.site[p]) if(norm(D.site[p][k].desc)===n) ks.add(k);
  for(const k in D.stock) if(norm(D.stock[k].desc||'')===n) ks.add(k);return [...ks]}
function igPanel(rows,showSpec){if(!rows.length) return `<div class="notice">${icon('check')}<span>Not in stock anywhere now.</span></div>`;
  const tot={};for(const r of rows) tot[r.unit]=(tot[r.unit]||0)+r.qty;
  return `<div class="ig-box"><div class="ig-h">${icon('box')} <b>In stock now</b> <span class="muted small">— ${Object.entries(tot).map(([u,q])=>fq(Math.round(q*1000)/1000)+' '+esc(u)).join(' + ')} in ${new Set(rows.map(r=>r.where)).size} place${new Set(rows.map(r=>r.where)).size===1?'':'s'}</span></div>
   <div class="tw"><table class="t compact"><thead><tr><th>Where</th>${showSpec?'<th>Size / specification</th>':''}<th class="num">Quantity</th></tr></thead><tbody>${rows.sort((a,b)=>(a.pid?1:0)-(b.pid?1:0)||a.where.localeCompare(b.where)).map(r=>`<tr><td>${esc(r.where)}</td>${showSpec?`<td><small>${esc(r.spec||'—')}</small></td>`:''}<td class="num mono"><b>${fq(r.qty)}</b> ${esc(r.unit)}</td></tr>`).join('')}</tbody></table></div></div>`}
const igFixRows=m=>{const f=m.from;return igStock(igKeys(f.desc,f.spec,f.unit,!!f.catOnly))};

// item window: stock panel at the top
{const prev=v6Modal;v6Modal=function(m,busy){let h=prev.apply(this,arguments);if(!m||m.type!=='itemFix'||!m.from) return h;
  return h.replace('<div class="modal-b" data-keep-scroll="modal">','<div class="modal-b" data-keep-scroll="modal">'+igPanel(igFixRows(m),!!m.from.catOnly))}}
// deleting: not while it is in stock
{const prev=A.itemDelAll;A.itemDelAll=async function(){const m=ui.modal;const rows=igFixRows(m);if(!rows.length) return prev.apply(this,arguments);const f=m.from;
  const back=m;confirmBox({igBack:back,title:'This item is in stock — it cannot be deleted',yes:'Club it into another item',body:`<p><b>${esc(f.desc)}${f.spec?' — '+esc(f.spec):''}</b> is still lying in these places:</p>${igPanel(rows,!!f.catOnly)}
    <p>Deleting it would wipe this stock from the registers. Instead:</p><ul><li><b>Club it into another item</b> — choose the right item in <i>Club with an existing item</i>; the stock moves to that item (with unit conversion if needed).</li><li>Or <b>correct the name / size / unit</b> here and save.</li><li>Or issue, return or amend the stock to zero first, then delete.</li></ul>`,
    onYes:()=>{ui.modal=back;render();setTimeout(()=>{const el=document.getElementById('f-join');if(el){el.scrollIntoView({block:'center'});el.focus()}},120)}})}}
// Cancel / × on that box goes back to the item window
for(const a of ['closeModal','bgClose']){const prev=A[a];if(prev) A[a]=function(d){const m=ui.modal;if(m&&m.type==='confirm'&&m.igBack){ui.modal=m.igBack;render();return}return prev.apply(this,arguments)}}

// catalogue Edit window: stock of all its sizes, and no delete while in stock
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;let h=prev.apply(this,arguments);if(!m||m.type!=='item'||!m.id) return h;const it=D.itemMap[m.id];if(!it) return h;
  return h.replace('<div class="modal-b" data-keep-scroll="modal">','<div class="modal-b" data-keep-scroll="modal">'+igPanel(igStock(igKeys(it.desc,'','',true)),true))}}
{const prev=A.delItem;A.delItem=function(){const it=D.itemMap[ui.modal.id];if(!it) return prev.apply(this,arguments);const rows=igStock(igKeys(it.desc,'','',true));if(!rows.length) return prev.apply(this,arguments);
  confirmBox({title:'This item is in stock — it cannot be deleted',yes:'OK',body:`<p><b>${esc(it.desc)}</b> is still lying in these places:</p>${igPanel(rows,true)}<p>Use <b>Convert existing items into varieties of this item</b>, or club its stock into another item from <b>Find items → Edit</b>, before deleting. Or tick <b>Hide from sites</b> so sites stop asking for it.</p>`,onYes:()=>{}})}}
