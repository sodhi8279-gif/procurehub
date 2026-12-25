'use strict';
/* Billed to HQ, shipped to site (9.86.0).
   Material bought on HQ's GSTIN often lands at the HQ store first and goes on to a site. It is not sold
   to the site, so HQ must not raise a second bill (a tax invoice) to a site with its own GSTIN.
   • Purchase order › Change delivery: "Via HQ store to a site" — billed to HQ, received at the HQ store and
     held there for the chosen site (po.via, po.viaPid; still deliveryMode 'store').
   • Inward at the HQ store: "Held at HQ for site" (grn.forPid) — filled in for such POs, open for any inward.
   • Sending it on (challan or free challan): "Billed to HQ, shipped to site" (dispatch.viaHq) — on a
     delivery challan only, whatever the site's GSTIN; the server never numbers an invoice for it.
   • HQ store page: "Held at HQ for sites" lists what is waiting to go on, with Send to site. */
function viaHeld(pid){const out={};
  for(const g of S.grns){if(!g.forPid||(pid&&g.forPid!==pid)) continue;for(const l of g.lines||[]){const k=l.itemKey||itemKey(l.desc,l.spec,l.unit);const o=out[g.forPid+'|'+k]||(out[g.forPid+'|'+k]={pid:g.forPid,k,desc:l.desc,spec:l.spec||'',unit:l.unit,cat:l.cat,qty:0,grns:[]});o.qty+=num(l.acc);if(!o.grns.includes(g.no)) o.grns.push(g.no)}}
  for(const x of S.dispatches){if(!x.viaHq||x.status==='cancelled'||x.type!=='store') continue;for(const l of x.lines||[]){const o=out[x.projectId+'|'+(l.itemKey||itemKey(l.desc,l.spec,l.unit))];if(o) o.qty-=num(l.qty)}}
  return Object.values(out).filter(o=>o.qty>1e-9).map(o=>Object.assign(o,{qty:Math.round(o.qty*1000)/1000}))}
const viaSiteOpts=sel=>S.projects.filter(p=>p.active!==false||p.id===sel).map(p=>`<option value="${esc(p.id)}" ${p.id===sel?'selected':''}>${esc(projLabel(p.id))}</option>`).join('');
const viaPoSites=po=>{const ids=[];for(const l of po.lines||[]) for(const s of l.srcs||[]) if(s.projectId&&!ids.includes(s.projectId)) ids.push(s.projectId);if(!ids.length&&po.projectId) ids.push(po.projectId);return ids};

/* ---------- purchase order: a third way to deliver ---------- */
{const prev=A.poDelivery;A.poDelivery=d=>{prev(d);const m=ui.modal;if(!m||m.type!=='poDelivery') return;const po=S.pos.find(p=>p.id===m.poId);if(!po) return;
  if(po.via){m.d.mode='via'}m.d.viaPid=po.viaPid||viaPoSites(po)[0]||'';render()}}
{const prev=modalHtml;modalHtml=function(){let h=prev.apply(this,arguments);const m=ui.modal;if(!m||m.type!=='poDelivery') return h;const d=m.d;
  const a="['store','HQ store'],['site','Direct to sites'],['vendor','To a job worker']";
  h=h.replace(/(<div class="seg"[^>]*>)([\s\S]*?)(<\/div>)/,(all,o,inner,c)=>inner.includes('data-val="store"')&&!inner.includes('data-val="via"')?o+inner.replace(/(<button[^>]*data-val="store"[^>]*>[^<]*<\/button>)/,`$1<button type="button" data-act="mset" data-k="mode" data-val="via" class="${d.mode==='via'?'on':''}" aria-pressed="${d.mode==='via'}">Via HQ store to a site</button>`)+c:all);
  if(d.mode==='via'){const note=`<div class="f full"><label for="f-modal-d-viaPid">Site the material is for</label><select class="inp" id="f-modal-d-viaPid" data-bind="modal.d.viaPid">${viaSiteOpts(d.viaPid)}</select><small class="muted block">Billed to HQ and received at the HQ store; it then goes on to this site on a delivery challan — HQ does not bill the site.</small></div>`;
    h=h.replace('<p class="small muted">Possible only while',note+'<p class="small muted">Possible only while')}
  return h}}
{const prev=A.savePoDelivery;A.savePoDelivery=async(...a)=>{const m=ui.modal;const po=S.pos.find(p=>p.id===m.poId);if(!po) return prev(...a);const d=m.d;
  if(d.mode==='via'){if(!d.viaPid) return toast('Choose the site the material is for.','err');const cur=po.deliveryMode==='site'?'site':po.deliveryMode==='vendor'?'vendor':'store';
    if(cur!=='store'){d.mode='store';await prev(...a);if(ui.modal&&ui.modal.type==='poDelivery') return}else closeModal();
    await run(()=>updDoc('pos',po.id,{via:true,viaPid:d.viaPid}),'Delivery: via HQ store to '+projLabel(d.viaPid));return}
  const r=await prev(...a);if(po.via&&!(ui.modal&&ui.modal.type==='poDelivery')) await updDoc('pos',po.id,{via:false,viaPid:''});return r}}

/* ---------- inward at the HQ store: held for a site ---------- */
{const prev=A.recordGrn;A.recordGrn=d=>{prev(d);const m=ui.modal;if(!m||m.type!=='grn') return;const po=S.pos.find(p=>p.id===m.poId)||{};m.d.forPid=po.via?(po.viaPid||''):'';render()}}
{const prev=modalHtml;modalHtml=function(){let h=prev.apply(this,arguments);const m=ui.modal;if(!m||m.type!=='grn') return h;const d=m.d;
  const blk=`<div class="fields"><div class="f full"><label for="f-modal-d-forPid">Held at HQ for site</label><select class="inp" id="f-modal-d-forPid" data-bind="modal.d.forPid" data-rerender="1"><option value="">— HQ store stock (not for a particular site) —</option>${viaSiteOpts(d.forPid)}</select>
    <small class="muted block">${d.forPid?`Billed to HQ, shipped to <b>${esc(projLabel(d.forPid))}</b>: it waits in the HQ store and goes on to the site on a delivery challan — no bill from HQ to the site.`:'Choose a site when this material was bought for it and only passes through the HQ store.'}</small></div></div>`;
  const i=h.indexOf('<div class="tw">');return i>0?h.slice(0,i)+blk+h.slice(i):h}}
{const prev=write;write=function(op,col,id,data){if(op==='set'&&data&&typeof data==='object'){if(col==='grns'&&ui._viaGrn) data=Object.assign({},data,{forPid:ui._viaGrn});if(col==='dispatches'&&ui._viaDsp) data=Object.assign({},data,{viaHq:true})}return prev.apply(this,[op,col,id,data])}}
{const prev=A.saveGrn;A.saveGrn=async(...a)=>{const m=ui.modal;const pid=m&&m.d&&m.d.forPid||'';ui._viaGrn=pid;try{await prev(...a)}finally{ui._viaGrn=''}
  if(pid&&!(ui.modal&&ui.modal.type==='grn')) confirmBox({title:'Send it to '+projLabel(pid)+' now?',body:`<p>The material is held at the HQ store for ${esc(projLabel(pid))}. It goes on a delivery challan — no bill from HQ to the site.</p>`,yes:'Make the challan',onYes:async()=>{closeModal();A.viaSend({p:pid})}})}}

/* ---------- sending it on: delivery challan, never a tax invoice ---------- */
const viaDefault=pid=>viaHeld(pid).length>0;
{const prev=A.newChallan;A.newChallan=d=>{prev(d);const m=ui.modal;if(m&&m.type==='challan'){m.d.via=viaDefault(m.projectId);render()}}}
{const prev=A.freeChallan;A.freeChallan=d=>{prev(d);const m=ui.modal;if(m&&m.type==='freeChallan'){m.d.via=!!(d&&d.via);render()}}}
A.viaTog=()=>{ui.modal.d.via=!ui.modal.d.via;render()};
function viaBox(pid,on){if(!pid) return '';const b=siteBilling(proj(pid)),si=storeInfo();const diff=b.gstin&&si.gstin&&b.gstin!==si.gstin;
  return `<label class="check-row" style="display:flex;gap:10px;align-items:flex-start;margin:10px 0;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--surface-2);cursor:pointer"><input type="checkbox" data-act="viaTog" ${on?'checked':''} style="margin-top:3px"><span><b>Billed to HQ, shipped to site</b><small class="muted block">Material bought on HQ's bill for this site, only passing through the HQ store. It goes on a <b>delivery challan</b>${diff?' — no tax invoice to the site’s GSTIN '+esc(b.gstin):''}; HQ does not bill the site.</small></span></label>`}
function viaNote(pid){const si=storeInfo(),b=siteBilling(proj(pid));return `<div class="notice info">${icon('doc')}<span>This creates a <b>delivery challan</b> from ${esc(si.name)} to ${esc(b.name)}: goods billed to ${esc(si.legal||company())} on the vendor's invoice and shipped to the site through the HQ store. Not a sale — no tax invoice from HQ. Values are shown for the e-way bill. The site receives it through an authorised person and uploads the signed copy.</span></div>`}
{const prev=modalHtml;modalHtml=function(){let h=prev.apply(this,arguments);const m=ui.modal;if(!m||(m.type!=='challan'&&m.type!=='freeChallan')) return h;const pid=m.type==='challan'?m.projectId:m.d.projectId;if(!pid) return h;
  const box=viaBox(pid,m.d.via);const on=outwardNote(pid);if(h.includes(on)) h=h.replace(on,box+(m.d.via?viaNote(pid):on));return h}}
{const prev=A.saveChallan;A.saveChallan=async(...a)=>{ui._viaDsp=!!(ui.modal&&ui.modal.d&&ui.modal.d.via);try{return await prev(...a)}finally{ui._viaDsp=false}}}
{const prev=A.saveFreeChallan;A.saveFreeChallan=async(...a)=>{ui._viaDsp=!!(ui.modal&&ui.modal.d&&ui.modal.d.via);try{return await prev(...a)}finally{ui._viaDsp=false}}}
// Send to site: the site's waiting demand lines if any, else the held items on a free challan
A.viaSend=d=>{const pid=d.p;const R=typeof readyToDispatch==='function'?readyToDispatch().filter(x=>x.ind.projectId===pid):[];
  if(R.length){A.newChallan({p:pid});if(ui.modal) {ui.modal.d.via=true;render()}return}
  const H=viaHeld(pid);A.freeChallan({via:true});const m=ui.modal;if(!m) return;m.d.projectId=pid;m.d.via=true;m.d.lines=H.length?H.map(o=>({k:o.k,qty:String(o.qty)})):[{k:'',qty:''}];render()};
// the printed challan says why there is no invoice
{const prev=challanDoc;challanDoc=function(d){let h=prev.apply(this,arguments);if(!d||!d.viaHq) return h;
  h=h.replace('Movement of goods from HQ store to own site','Billed to HQ, shipped to site through the HQ store — not a sale');
  return h.replace(/(<\/table>)/,`$1<div style="margin:8px 0;padding:8px 10px;border:1px solid #c9d3d6;background:#f4f8fb;font-size:12px"><b>Billed to HQ, shipped to site.</b> ${esc(d.viaNote||'Goods billed to HQ and shipped to this site through the HQ store. Not a sale; no tax invoice from HQ.')}</div>`)}}

/* ---------- HQ store page: what is waiting to go on ---------- */
{const prev=view;view=function(){const h=prev.apply(this,arguments);if(ui.view!=='grn'||ui.role!=='hq') return h;const H=viaHeld('');if(!H.length) return h;
  const by={};for(const o of H)(by[o.pid]=by[o.pid]||[]).push(o);const canSend=isAdm()||can('store');
  const card=`<section class="card"><div class="card-h"><h2>Held at HQ for sites</h2><span class="sub">billed to HQ, shipped to site — goes on a delivery challan, no bill from HQ</span></div><div class="tw"><table class="t"><thead><tr><th>Site</th><th>Material</th><th></th></tr></thead><tbody>${Object.entries(by).map(([pid,L])=>`<tr><td><b>${esc(projLabel(pid))}</b></td><td class="small">${L.map(o=>`${esc(o.desc)}${o.spec?' '+esc(o.spec):''} — <b>${fq(o.qty)} ${esc(o.unit)}</b> <span class="muted">(${esc(o.grns.join(', '))})</span>`).join('<br>')}</td><td class="num">${canSend?`<button class="btn sm primary" data-act="viaSend" data-p="${esc(pid)}">${icon('truck')} Send to site</button>`:''}</td></tr>`).join('')}</tbody></table></div></section>`;
  return card+h}}
Object.assign(ACT_PERM,{viaSend:'store'});
