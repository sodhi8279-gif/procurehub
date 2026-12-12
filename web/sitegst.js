'use strict';
/* Site GSTIN on purchase orders (9.51.0).
   A site can have its own GST registration (Projects → Site GSTINs, or Edit project). When a PO is
   delivered directly to sites, each site's GSTIN becomes the bill-to GSTIN for its material: the
   PO says so, the delivery schedule shows each site's GSTIN, and the GST on the PO is split as
   CGST + SGST when the vendor is in the same state as the GSTIN billed, or IGST when not.
   A site without a GSTIN is billed to the company's GSTIN, as before. */

// the GSTIN a PO's material is billed to, per site (direct to sites) or once (HQ store / other company)
function poBillTo(po){const co=coOfPo(po);const cg={gstin:String(co.gstin||'').toUpperCase(),name:co.name,state:co.gstin?GST_STATES[String(co.gstin).slice(0,2)]||'':'',address:co.address||''};
  if(po.deliveryMode==='site'&&co.main){const ids=[];for(const l of po.lines||[]) for(const s of l.srcs||[]) if(s.projectId&&!ids.includes(s.projectId)) ids.push(s.projectId);if(!ids.length&&po.projectId) ids.push(po.projectId);
    return ids.map(pid=>{const p=proj(pid)||{};const b=siteBilling(p);return b.gstin?{pid,gstin:b.gstin,name:String(p.billName||'').trim()||(co.name+(p.name?' — '+p.name:'')),state:b.state||GST_STATES[b.gstin.slice(0,2)]||'',address:b.address,site:true}:Object.assign({pid},cg)})}
  if(po.deliveryMode==='vendor'||!co.main) return [cg];
  const si=storeInfo();return [si.gstin?{gstin:String(si.gstin).toUpperCase(),name:si.legal||co.name,state:si.state||GST_STATES[String(si.gstin).slice(0,2)]||'',address:si.address}:cg]}
const vendStateCode=v=>{v=v||{};const g=String(v.gstin||'').toUpperCase();return /^[0-9]{2}/.test(g)?g.slice(0,2):stateCode(v.state||'')||''};
// 'intra' (CGST+SGST), 'inter' (IGST) or '' (not known, or several GSTINs on one PO)
function poTaxKind(po){const bills=poBillTo(po);const gs=[...new Set(bills.map(b=>b.gstin).filter(Boolean))];if(gs.length!==1||bills.some(b=>!b.gstin)) return '';
  const vc=vendStateCode(vend(po.vendorId));if(!vc) return '';return vc===gs[0].slice(0,2)?'intra':'inter'}
function poGstRows(po,b){const kind=poTaxKind(po);const sp=gstSplit(po);const R=(t,a)=>`<tr><td colspan="9" style="${b};text-align:right">${t}</td><td style="${b};text-align:right">${fq(a)}</td></tr>`;
  if(kind==='intra') return sp.map(([g,a])=>R(`CGST @ ${fq(g/2)}%`,Math.round(a/2*100)/100)+R(`SGST @ ${fq(g/2)}%`,Math.round((a-Math.round(a/2*100)/100)*100)/100)).join('');
  if(kind==='inter') return sp.map(([g,a])=>R(`IGST @ ${fq(g)}%`,a)).join('');
  const bills=poBillTo(po);const many=new Set(bills.map(b=>b.gstin||'-')).size>1;
  return sp.map(([g,a])=>R(`GST @ ${fq(g)}%${many?' <span style="font-size:11px;color:#465A6D">(CGST + SGST or IGST as per each site\'s GSTIN)</span>':''}`,a)).join('')}
// the "Bill to" box of a PO delivered directly to sites
function poSiteBillTo(po){const co=coOfPo(po);const bills=poBillTo(po);const gs=[...new Set(bills.map(x=>x.gstin||''))];
  if(gs.length===1){const x=bills[0];const site=bills.find(y=>y.site);
    return `<b>Bill to</b><br>${esc(x.name||co.name)}<br><span style="white-space:pre-line">${esc(site?site.address||'':co.address||'')}</span>${x.gstin?'<br><b>GSTIN:</b> '+esc(x.gstin)+(x.state?' · '+esc(x.state)+' ('+esc(x.gstin.slice(0,2))+')':''):''}${site?'<br><span style="font-size:11px;color:#465A6D">Please raise the tax invoice on the site GSTIN above. Place of supply: '+esc(x.state||'')+'.</span>':''}<br><br><b>Ship to</b><br>Directly to project sites as per delivery schedule below`}
  return `<b>Bill to</b><br>${esc(co.name)} — <b>the GSTIN of each site</b>, as given in the delivery schedule below<br><span style="font-size:11px;color:#465A6D">Please raise a separate tax invoice for each GSTIN, with the place of supply of that site.</span><br><br><b>Ship to</b><br>Directly to project sites as per delivery schedule below`}
function poSiteGstLine(po,pid){const x=poBillTo(po).find(y=>y.pid===pid);if(!x) return '';return x.site?`<br><span style="font-size:11.5px"><b>Invoice to GSTIN:</b> ${esc(x.gstin)}${x.state?' ('+esc(x.state)+')':''}</span>`:(x.gstin?`<br><span style="font-size:11.5px;color:#465A6D">Invoice to GSTIN: ${esc(x.gstin)} (company)</span>`:'')}

/* ---------- Projects → Site GSTINs: assign the GSTIN of every site in one place ---------- */
{const prev=vProjects;vProjects=function(){const h=prev.apply(this,arguments);const n=S.projects.filter(p=>p.gstin).length;
  return h.replace(`<span class="spacer"></span><button class="btn primary" data-act="editProject">`,`<span class="spacer"></span><button class="btn" data-act="siteGst">${icon('doc')} Site GSTINs${n?` <span class="chip plain xs">${n}</span>`:''}</button><button class="btn primary" data-act="editProject">`)}}
A.siteGst=()=>{const rows=S.projects.filter(p=>p.active!==false).sort((a,b)=>String(a.code||a.name).localeCompare(b.code||b.name)).map(p=>({id:p.id,code:p.code||'',name:p.name||'',state:p.state||'',gstin:p.gstin||'',billName:p.billName||''}));openModal({type:'siteGst',d:{rows}})};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='siteGst') return prev.apply(this,arguments);const busy=ui.busy?'disabled':'';const co=S.config||{};
  return wrap('GSTIN of each site',`<p class="small muted">A site with its own GST registration is billed on its GSTIN when material is <b>delivered directly to the site</b>: the PO asks the vendor to invoice that GSTIN, and the GST is shown as CGST + SGST (vendor in the same state) or IGST. Leave it blank where the site works under the company GSTIN${co.gstin?' ('+esc(co.gstin)+')':''}.</p>
   <div class="tw"><table class="t site-gst"><thead><tr><th>Site</th><th>State</th><th>GSTIN</th><th>Bill to (legal name)</th></tr></thead><tbody>${m.d.rows.map((r,i)=>{const g=String(r.gstin||'').toUpperCase().trim();const err=g?gstinCheck(g):'';const gs=g&&!err?GST_STATES[g.slice(0,2)]:'';const clash=gs&&r.state&&stateCode(r.state)&&gs!==r.state;
     return `<tr><td><b>${esc(r.name)}</b><small class="muted block">${esc(r.code)}</small></td><td class="small">${esc(r.state||gs||'—')}</td>
      <td><input class="inp sm mono" style="text-transform:uppercase;max-width:190px" maxlength="15" spellcheck="false" id="sg-${i}" data-bind="modal.d.rows.${i}.gstin" data-rerender="1" value="${esc(r.gstin||'')}" placeholder="15 characters" aria-label="GSTIN of ${esc(r.name)}">${g?`<small class="block ${err||clash?'t-red':'t-green'}">${esc(err||(clash?'Registered in '+gs+', site is in '+r.state:'Valid · '+gs))}</small>`:''}</td>
      <td><input class="inp sm" id="sgb-${i}" data-bind="modal.d.rows.${i}.billName" value="${esc(r.billName||'')}" placeholder="${esc(company())}" aria-label="Bill to name of ${esc(r.name)}"></td></tr>`}).join('')}</tbody></table></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="siteGstSave" ${busy}>${icon('check')} Save GSTINs</button>`)}}
A.siteGstSave=async()=>{const rows=ui.modal.d.rows;const ch=[];
  for(const r of rows){const g=String(r.gstin||'').toUpperCase().replace(/\s/g,'');const e=g?gstinCheck(g):'';if(e) return toast(r.name+': '+e,'err');
    const gs=g?GST_STATES[g.slice(0,2)]:'';if(gs&&r.state&&stateCode(r.state)&&gs!==r.state) return toast(`${r.name}: the GSTIN is registered in ${gs}, but the site is in ${r.state}.`,'err');
    const p=S.projects.find(x=>x.id===r.id);if(!p) continue;const bn=String(r.billName||'').trim();if((p.gstin||'')!==g||(p.billName||'')!==bn) ch.push([p.id,{gstin:g,billName:bn,...(!p.state&&gs?{state:gs}:{})}])}
  if(!ch.length){closeModal();return}
  if(await run(async()=>{for(const [id,patch] of ch) await updDoc('projects',id,patch)},`GSTIN saved for ${ch.length} site${ch.length>1?'s':''}`)) closeModal()};
