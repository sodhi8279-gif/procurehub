'use strict';
/* 9.85.0: the Hub look (the new default).
   Home: the RGS logo in a raised white disc inside a ring of the work areas' colours, and one glossy bubble
   per work area round it (any number of areas: HQ nine, a site seven), each standing on its colour crescent
   with its waiting count. Left: what needs doing today. Right (HQ): the demand pipeline and open POs.
   Every work area keeps its colour on its own pages (rail, section menu, buttons, badges): data-area on .app.
   Letters stay Cambria, a size larger. */
const HUB_COL={proc:'#F7941D',store:'#EF4136',sites:'#92278F',acc:'#C2185B',fleet:'#1B75BC',fac:'#27AAE1',mast:'#00A651',rep:'#8DC63F',adm:'#FBB040',
  dem:'#F7941D',stock:'#EF4136',works:'#92278F',money:'#C2185B',more:'#FBB040'};
const HUB_DARK={'#F7941D':'#C46A0A','#EF4136':'#B5251C','#92278F':'#621A60','#C2185B':'#8A0F3F','#1B75BC':'#0F4F82','#27AAE1':'#1478A3','#00A651':'#00733A','#8DC63F':'#5F8C22','#FBB040':'#C98510'};
const HUB_LIGHT=new Set(['#F7941D','#27AAE1','#8DC63F','#FBB040']);
const hubInk=c=>HUB_LIGHT.has(c)?'#1F2A44':'#FFFFFF';
VT_LOOKS.hub={n:'Hub',d:'work areas round the RGS logo, each in its colour',theme:'light',look:'hub',font:'',sw:['#F7941D','#FFFFFF','#1B75BC']};
{const k=Object.keys(VT_LOOKS);const o={hub:VT_LOOKS.hub};for(const x of k) if(x!=='hub') o[x]=VT_LOOKS[x];for(const x of k) delete VT_LOOKS[x];Object.assign(VT_LOOKS,o)}
const hubOn=()=>vtLookKey()==='hub';

function hubPipe(){if(ui.role!=='hq'||typeof allLines!=='function') return '';const L=allLines();const n=st=>L.filter(x=>x.info.st===st).length;
  const st=[['review','Review','demands','#F7941D'],['source','To source','queue','#EF4136'],['rfq','Quotation','rfqs','#FBB040'],['po','Ordered','pos','#92278F'],['transit','On the way','dispatch','#1B75BC'],['delivered','Delivered','demands','#00A651']];
  const poOpen=S.pos.filter(p=>p.status!=='cancelled'&&poProgress(p).pct<1);const val=poOpen.reduce((s,p)=>s+poTotals(p).total,0);
  return `<section class="hub-side"><h3>Demand pipeline</h3>${st.map(([k,l,v,c])=>`<button class="hub-pipe" data-act="go" data-v="${v}"><i style="background:${c}"></i><span>${l}</span><b>${n(k)}</b></button>`).join('')}
   <button class="hub-po" data-act="go" data-v="pos"><small>Open purchase orders</small><b>${seeRates()?esc(lakh(val)):poOpen.length}</b><small>${poOpen.length} order${poOpen.length===1?'':'s'} pending supply</small></button></section>`}
{const prev=vtHome;vtHome=function(){if(!hubOn()) return prev.apply(this,arguments);
  const {out}=vtGroups();const L=vtList().filter(x=>out[x.id].length);const site=ui.role==='site';const me=ui.me||{};
  const all=[].concat(...L.map(x=>out[x.id].map(n=>Object.assign({area:x.n,aid:x.id},n))));const pri=site?VT_TODAY_SITE:VT_TODAY_HQ;
  const tod=all.filter(n=>vtNum(n.b)>0).sort((a,b)=>{const i=pri.indexOf(a.v),j=pri.indexOf(b.v);return (i<0?99:i)-(j<0?99:j)}).slice(0,6);
  const R=300,C=390,n=L.length||1;
  const bubbles=L.map((x,i)=>{const a=(-90+360/n*i)*Math.PI/180,cx=C+R*Math.cos(a),cy=C+R*Math.sin(a),c=HUB_COL[x.id]||'#1B75BC',b=vtBadge(out[x.id]);
    return `<span class="hub-disc" aria-hidden="true" style="left:${Math.round(cx-14*Math.cos(a)-88)}px;top:${Math.round(cy-14*Math.sin(a)-88)}px;--c:${c};--d:${HUB_DARK[c]||c}"></span>
     <button class="hub-bub" data-act="vtOpen" data-id="${x.id}" style="left:${Math.round(cx-78)}px;top:${Math.round(cy-78)}px" title="${esc(x.d)}">${HUB_PIC[x.id]?`<img class="hub-pic" src="/img/${HUB_PIC[x.id]}.jpg" alt="" style="border-color:${c}">`:icon(x.i)}<b>${esc(x.n)}</b>${b?`<span style="background:${c};color:${hubInk(c)}">${b}</span>`:''}</button>`}).join('');
  const seg=2*Math.PI*150,len=seg/n;
  const ring=`<svg class="hub-ring" width="340" height="340" viewBox="0 0 340 340" aria-hidden="true">${L.map((x,i)=>`<circle cx="170" cy="170" r="150" fill="none" stroke="${HUB_COL[x.id]||'#1B75BC'}" stroke-width="32" stroke-dasharray="${(len-4).toFixed(1)} ${(seg-len+4).toFixed(1)}" transform="rotate(${(-90+360/n*i-180/n+1).toFixed(1)} 170 170)"></circle>`).join('')}<circle cx="170" cy="170" r="160" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3"></circle></svg>`;
  const logo=`<div class="hub-core"><img src="/rgs-logo.png" alt="RGS Infra and Engineering Pvt Ltd"><small>${site?esc(projLabel(siteProject())):'ProcureHub · '+S.projects.filter(p=>p.active!==false).length+' sites'}</small></div>`;
  const left=`<section class="hub-left"><h2>${greet()},<br>${esc(String(me.name||'').split(' ').slice(0,2).join(' '))}</h2><p>${esc(fd(today()))}${site?'':' · Headquarters'} · ProcureHub ${esc(ui.version||'')}</p>
    ${tod.length?tod.map(t=>{const c=HUB_COL[t.aid]||'#1B75BC';return `<button class="hub-need" data-act="go" data-v="${t.v}"><b style="background:${c};color:${hubInk(c)}">${esc(String(t.b))}</b><span>${esc(t.l)}<small>${esc(t.area)}</small></span></button>`}).join(''):'<p class="muted">Nothing is waiting for you.</p>'}</section>`;
  const prevSel=!site&&ui.isHQ&&isAdm()?`<div class="preview hub-preview"><label for="f-preview">Preview a site's screens</label><select id="f-preview" class="inp" data-act-change="preview"><option value="">— HQ view —</option>${S.projects.filter(p=>p.active!==false).map(p=>`<option value="${esc(p.id)}">${esc(p.name||p.code)}</option>`).join('')}</select></div>`:'';
  return `<div class="hub-home${site?' is-site':''}">${left}<div class="hub-wrap"><div class="hub-stage">${ring}${logo}${bubbles}</div></div>${hubPipe()}</div>${prevSel}`}}
// each work area keeps its colour on its own pages
// 9.85.4: a realistic picture for each work area in the rail
const HUB_PIC={proc:'x-po',store:'x-store',sites:'scene-water',acc:'x-quote',fleet:'x-truck',fac:'cat-safety',mast:'cat-fittings',rep:'x-clip',adm:'cat-tools',
  dem:'x-clip',stock:'x-store',works:'x-use',money:'x-quote',more:'cat-tools'};
{const prev=vtSide;vtSide=function(){let h=prev.apply(this,arguments);
  h=h.replace(/(<button class="vt-r" data-act="vtOpen" data-id="([a-z]+)"[^>]*>)/g,(m,tag,id)=>{const c=HUB_COL[id]||'#1B75BC';return tag.replace('data-id="'+id+'"',`data-id="${id}" style="--ac:${c};--ac-ink:${hubInk(c)}"`)+(HUB_PIC[id]?`<img class="vt-pic" src="/img/${HUB_PIC[id]}.jpg" alt="" loading="lazy">`:'')});
  h=h.replace('<span class="vt-sp"></span>','<span class="vt-sp"></span><div class="vt-pair">').replace('<span class="l">Look</span></button></div>','<span class="l">Look</span></button></div></div>');
  return h}}
