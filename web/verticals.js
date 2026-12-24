'use strict';
/* 9.84.0: work areas ("verticals") and looks.
   The long left menu becomes an icon rail of work areas (Procurement, Stores, Sites, Accounts, Fleet,
   Facilities, Masters, Reports, Admin — at a site: Demands, Stores, Works, Money, Fleet, Living, Help).
   Home shows what needs doing today and one large tile per work area; a tile (or rail icon) opens the
   area with a short menu of only its own pages. Every page, right and count still comes from navItems(),
   so permissions and badges stay exactly as before. The old Dashboard moves to Procurement › Overview.
   Looks: Glacier (default), Maroon & brass, Navy & signal, Concrete & safety, Deodar night — each person
   picks theirs (this computer); the administrator can set the company default. Classic menu stays available. */
const VT_HQ=[
  {id:'proc',n:'Procurement',s:'Buy',i:'cart',d:'Site demands to purchase orders: review, source, quote and order.',v:['pdash','precheck','demands','queue','carts','rfqs','pos','nopo']},
  {id:'store',n:'Stores & inventory',s:'Stores',i:'box',d:'HQ store, dispatches, gate, stock at every site and company assets.',v:['grn','dispatch','gate','gatepasses','jobwork','sitestock','assets','finditems']},
  {id:'sites',n:'Sites & works',s:'Sites',i:'proj',d:'Sites, consumption, sub-contract works and progress photos.',v:['projects','consumption','subcon','projphotos']},
  {id:'acc',n:'Accounts & payments',s:'Accounts',i:'cash',d:'Pay vendors, contractors and others; party accounts, expenses, imprest and rents.',v:['payments','coacc','cashexp','siteacc','cash','dues']},
  {id:'fleet',n:'Plant & fleet',s:'Fleet',i:'truck',d:'Machines, vehicles, fuel register, fuel slips and pump accounts.',v:['infra','vehicles','fuel']},
  {id:'fac',n:'Facilities',s:'Living',i:'home',d:'Offices, stores and residences at sites; messes and guest hotels.',v:['accom','mess','hotels']},
  {id:'mast',n:'Masters',s:'Masters',i:'grid',d:'Vendors and the item catalogue that everything else uses.',v:['vendors','items','simnames']},
  {id:'rep',n:'Reports',s:'Reports',i:'chart',d:'Reports, price checks and who has been using the software.',v:['reports','pricecheck','logins']},
  {id:'adm',n:'Admin & settings',s:'Admin',i:'gear',d:'Settings, users and rights, backup, live help and the guide.',v:['settings','backup','livehelp','help','account']}];
const VT_SITE=[
  {id:'dem',n:'Demands',s:'Demands',i:'inbox',d:'Raise demands, follow them and receive the material.',v:['s_new','s_list','s_incoming','s_find']},
  {id:'stock',n:'Stores',s:'Stores',i:'box',d:'Site stock, assets, gate passes, contractors and consumption.',v:['s_stock','s_assets','s_gp','s_heads','s_cons']},
  {id:'works',n:'Works',s:'Works',i:'tool',d:'Sub-contract works, agreements and bills; project photos.',v:['s_subcon','s_photos']},
  {id:'money',n:'Money',s:'Money',i:'cash',d:'Cash expenses, expense register, cash purchases, rents and dues.',v:['s_cashexp','s_exp','s_cash','s_dues']},
  {id:'fleet',n:'Plant & fleet',s:'Fleet',i:'truck',d:'Machines, vehicles and fuel at your site.',v:['s_infra','s_vehicles','s_fuel']},
  {id:'fac',n:'Living',s:'Living',i:'home',d:'Accommodation, mess and guest hotels.',v:['s_accom','s_mess','s_hotels']},
  {id:'more',n:'Help & account',s:'Help',i:'help',d:'Site logins, the guide and your account.',v:['s_team','help','account']}];
const VT_DETAIL={indent:'proc',rfq:'proc',po:'proc',done:'proc',sti:'store',vendor:'mast',s_indent:'dem'};
const VT_GROUP={'Operations':'proc','Masters':'mast','Insights':'rep','Accounts':'acc','Plant & fleet':'fleet','Site facilities':'fac'};
const VT_ACTS={proc:[['emgNew','Emergency purchase','alert']]};
const vtList=()=>ui.role==='site'?VT_SITE:VT_HQ;
const vtHomeView=()=>ui.role==='site'?'s_home':'dashboard';
const vtOn=()=>{let m='';try{m=localStorage.getItem('ph-menu')||''}catch(e){}return m!=='classic'};
Object.assign(TITLES,{pdash:['Procurement overview','Procurement'],vt:['Work area','Home']});
VIEW_PERM.pdash=VIEW_PERM.dashboard;HQ_VIEWS.push('pdash','vt');SITE_VIEWS.push('vt');

// the pages of each work area, from the menu as it is for this person (rights, counts)
function vtGroups(){const L=vtList();const out=Object.fromEntries(L.map(x=>[x.id,[]]));let g='';const site=ui.role==='site';let msgs=null;
  for(const n of navItems()){if(n.g){g=n.g;continue}if(n.v==='dashboard'||n.v==='s_home') continue;if(n.v==='msgs'){msgs=n;continue}
    let id=L.find(x=>x.v.includes(n.v));id=id?id.id:(site?'more':(VT_GROUP[g]||'adm'));out[id].push(n)}
  if(!site&&viewAllowed('dashboard')) out.proc.unshift({v:'pdash',l:'Overview',i:'chart'});
  for(const k in out){const ord=(L.find(x=>x.id===k)||{v:[]}).v;out[k].sort((a,b)=>{const i=ord.indexOf(a.v),j=ord.indexOf(b.v);return (i<0?99:i)-(j<0?99:j)})}
  return {out,msgs}}
function vtCur(){const v=ui.view;if(v==='vt') return ui.vt;if(v===vtHomeView()) return '';const L=vtList();const f=L.find(x=>x.v.includes(v));if(f) return f.id;if(VT_DETAIL[v]&&L.some(x=>x.id===VT_DETAIL[v])) return VT_DETAIL[v];
  const {out}=vtGroups();for(const k in out) if(out[k].some(n=>n.v===v||isActive(n.v))) return k;return ui.vt||''}
const vtNum=b=>typeof b==='number'?b:num(b);
const vtBadge=items=>items.reduce((s,n)=>s+vtNum(n.b),0);

function vtSide(){const {out,msgs}=vtGroups();const L=vtList().filter(x=>out[x.id].length);const cur=vtCur();if(cur) ui.vt=cur;const area=L.find(x=>x.id===cur);
  const logo=S.config.logo||ui.logo;const bd=n=>n>0?`<span class="b">${n>99?'99+':n}</span>`:'';
  const rail=`<div class="vt-rail"><button class="vt-logo" data-act="go" data-v="${vtHomeView()}" aria-label="Home" title="Home">${logo?`<img src="/files/${esc(logo)}" alt="">`:'<img src="/rgs-logo.png" alt="RGS">'}</button>
    <button class="vt-r" data-act="go" data-v="${vtHomeView()}" ${!cur?'aria-current="true"':''} title="Home">${icon('home')}<span class="l">Home</span></button>
    ${L.map(x=>`<button class="vt-r" data-act="vtOpen" data-id="${x.id}" ${cur===x.id?'aria-current="true"':''} title="${esc(x.n)}">${icon(x.i)}<span class="l">${esc(x.s)}</span>${bd(vtBadge(out[x.id]))}</button>`).join('')}
    <span class="vt-sp"></span>${msgs?`<button class="vt-r" data-act="go" data-v="msgs" ${ui.view==='msgs'?'aria-current="true"':''} title="Messages">${icon(msgs.i||'chat')}<span class="l">Messages</span>${bd(vtNum(msgs.b))}</button>`:''}
    <button class="vt-r" data-act="vtLook" title="Look and menu">${icon('star')}<span class="l">Look</span></button></div>`;
  const prev=ui.isHQ&&isAdm()?`<div class="preview"><label for="f-preview">Preview a site's screens</label><select id="f-preview" data-act-change="preview"><option value="">— HQ view —</option>${S.projects.filter(p=>p.active!==false).map(p=>`<option value="${esc(p.id)}" ${ui.preview===p.id?'selected':''}>${esc(p.name||p.code)}</option>`).join('')}</select></div>`:'';
  const sec=area?`<nav class="vt-s" aria-label="${esc(area.n)} pages"><div class="vt-h">${esc(area.n)}</div>${out[area.id].map(n=>`<button data-act="go" data-v="${n.v}" ${isActive(n.v)?'aria-current="page"':''}>${icon(n.i)}<span>${esc(n.l)}</span>${n.b?`<span class="badge">${n.b}</span>`:''}</button>`).join('')}
    ${prev}<div class="side-ver">ProcureHub ${esc(ui.version||'')}</div></nav>`:'';
  return rail+sec}
A.vtOpen=d=>{ui.vt=d.id;go('vt')};

/* ---------- home ---------- */
const VT_TODAY_HQ=['precheck','demands','queue','rfqs','pos','nopo','grn','cashexp','fuel','subcon','consumption','cash','carts','dues','jobwork'];
const VT_TODAY_SITE=['s_incoming','s_list','s_fuel','s_cashexp','s_gp','s_subcon','s_dues','s_cons','s_stock'];
const VT_HOT=new Set(['precheck','demands','s_incoming','nopo']);
function vtHome(){const {out}=vtGroups();const L=vtList().filter(x=>out[x.id].length);const all=[].concat(...L.map(x=>out[x.id].map(n=>Object.assign({area:x.n},n))));
  const pri=ui.role==='site'?VT_TODAY_SITE:VT_TODAY_HQ;const tod=all.filter(n=>vtNum(n.b)>0).sort((a,b)=>{const i=pri.indexOf(a.v),j=pri.indexOf(b.v);return (i<0?99:i)-(j<0?99:j)}).slice(0,6);
  const me=ui.me||{};const site=ui.role==='site';
  const hello=`<div class="vt-hello"><small>${esc(company())}${site?' · '+esc(projLabel(siteProject())):' · Headquarters'}</small><h2>${tod.length?'What needs doing today':greet()+', '+esc(String(me.name||'').split(' ')[0])}</h2></div>`;
  const today=tod.length?`<div class="vt-todays">${tod.map(n=>`<button class="vt-today ${VT_HOT.has(n.v)?'hot':''}" data-act="go" data-v="${n.v}"><b>${esc(String(n.b))}</b><span>${esc(n.l)}</span><small>${esc(n.area)}</small></button>`).join('')}</div>`:'';
  const tiles=`<section><h3 class="vt-sec-h">Work areas</h3><div class="vt-tiles">${L.map(x=>{const b=vtBadge(out[x.id]);return `<button class="vt-tile" data-act="vtOpen" data-id="${x.id}"><span class="vt-top"><span class="ico" aria-hidden="true">${icon(x.i)}</span>${b?`<span class="flag">${b} waiting</span>`:''}</span><span><b>${esc(x.n)}</b><p>${esc(x.d)}</p></span><span class="chips">${out[x.id].slice(0,5).map(n=>`<span>${esc(n.l)}</span>`).join('')}</span></button>`}).join('')}</div></section>`;
  const prev=!site&&ui.isHQ&&isAdm()?`<div class="preview" style="max-width:340px"><label for="f-preview">Preview a site's screens</label><select id="f-preview" class="inp" data-act-change="preview"><option value="">— HQ view —</option>${S.projects.filter(p=>p.active!==false).map(p=>`<option value="${esc(p.id)}">${esc(p.name||p.code)}</option>`).join('')}</select></div>`:'';
  return `<div class="vt-home">${hello}${today}${tiles}${prev}</div>`}
function vtArea(){const {out}=vtGroups();const x=vtList().find(a=>a.id===ui.vt);if(!x) return vtHome();const items=out[x.id]||[];
  const acts=(VT_ACTS[x.id]||[]).filter(([a])=>A[a]&&actOk(a)).map(([a,l,i])=>`<button class="btn ${a==='emgNew'?'danger':''}" data-act="${a}">${icon(i)} ${esc(l)}</button>`).join('');
  return `<div class="vt-home"><div class="vt-hello"><small>${esc(x.n)}</small><h2 style="font-size:clamp(24px,2.6vw,34px)">${esc(x.d)}</h2></div>${acts?`<div class="row" style="gap:8px;flex-wrap:wrap">${acts}</div>`:''}
   <div class="vt-pages">${items.map(n=>`<button class="vt-pg" data-act="go" data-v="${n.v}"><span class="t"><b>${icon(n.i)}${esc(n.l)}</b>${n.b?`<span class="badge">${n.b}</span>`:''}</span><small>${esc((TITLES[n.v]||[])[1]||'')}</small></button>`).join('')}</div></div>`}
{const prev=view;view=function(){if(!vtOn()) return prev.apply(this,arguments);const v=ui.view;
  if(v==='vt'){const x=vtList().find(a=>a.id===ui.vt);TITLES.vt=[x?x.n:'Work area','Home'];return vtArea()}
  if(ui.role==='hq'&&v==='pdash'){ui.view='dashboard';try{return prev.apply(this,arguments)}finally{ui.view='pdash'}}
  if(ui.role==='hq'&&(v==='dashboard'||!v)) return vtHome();
  if(ui.role==='site'&&v==='s_home'&&siteProject()) return vtHome()+`<div class="vt-old">${prev.apply(this,arguments)}</div>`;
  return prev.apply(this,arguments)}}
{const prev=header;header=function(){if(vtOn()&&ui.role==='hq'&&ui.view==='dashboard') return ['Home','Headquarters'];if(vtOn()&&ui.view==='s_home') return ['Home','My site'];return prev.apply(this,arguments)}}
// a page inside pdash keeps the Procurement area lit
{const prev=isActive;isActive=function(v){if(v==='pdash') return ui.view==='pdash';return prev.apply(this,arguments)}}

/* ---------- looks ---------- */
const VT_LOOKS={
  glacier:{n:'Glacier',d:'light and calm',theme:'light',look:'glacier',font:'sans',sw:['#FFFFFF','#F3F5F7','#2F6FA3']},
  oxblood:{n:'Maroon & brass',d:'the colours used so far',theme:'clay',pal:'oxblood',font:'',sw:['#4A101A','#EFE6D3','#F2B33D']},
  navy:{n:'Navy & signal',d:'the first ProcureHub look',theme:'light',font:'',sw:['#0E2438','#FFFFFF','#EF7F1A']},
  concrete:{n:'Concrete & safety',d:'site-board grey and yellow',theme:'light',look:'concrete',font:'sans',sw:['#1D1F21','#F8F7F3','#F2C230']},
  deodar:{n:'Deodar night',d:'dark, easy on the eyes',theme:'dark',look:'deodar',font:'sans',sw:['#0A130F','#172821','#D9A066']}};
const vtLS=(k,v)=>{try{if(v===undefined) return localStorage.getItem(k)||'';if(v==='') localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){}return ''};
const vtLookKey=()=>{const c=S.config&&S.config.lookV==='985'?S.config.look:'';const k=vtLS('ph-look')||c||'hub';return VT_LOOKS[k]?k:'hub'};
applyTheme=function(){const k=vtLookKey();const L=VT_LOOKS[k];const h=document.documentElement;ui.theme=k==='oxblood'?'oxblood':(L.theme==='dark'?'dark':'light');
  h.dataset.theme=L.theme;if(L.pal) h.dataset.pal=L.pal;else delete h.dataset.pal;if(L.look) h.dataset.look=L.look;else delete h.dataset.look;
  const f=vtLS('ph-font')||L.font;if(f==='sans') h.dataset.font='sans';else delete h.dataset.font};
A.theme=()=>A.vtLook();
A.vtLook=()=>openModal({type:'vtLook'});
A.vtPick=d=>{vtLS('ph-look',d.k);applyTheme();render()};
A.vtFont=d=>{vtLS('ph-font',d.val==='auto'?'':d.val);applyTheme();render()};
A.vtMenu=d=>{vtLS('ph-menu',d.val==='classic'?'classic':'');render()};
A.vtDefault=async()=>{const k=vtLookKey();if(await run(()=>setDoc('config','main',Object.assign({},S.config,{look:k,lookV:'985'})),VT_LOOKS[k].n+' is now the look for everyone who has not picked their own')) closeModal()};
function vtLookBody(){const k=vtLookKey();const f=vtLS('ph-font')||'auto';const menu=vtOn()?'areas':'classic';
  return `<p class="small muted" style="margin-top:0">ProcureHub ${esc(ui.version||'')} · Your choice is kept on this computer for you. ${isAdm()?'You can also make it the company’s default.':''}</p>
   <div class="vt-theme-grid">${Object.entries(VT_LOOKS).map(([id,L])=>`<button class="vt-theme" data-act="vtPick" data-k="${id}" aria-pressed="${id===k}"><span class="sw" aria-hidden="true">${L.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span><span><b>${esc(L.n)}</b><small>${esc(L.d)}</small></span></button>`).join('')}</div>
   <div class="fields" style="margin-top:16px"><div class="f full"><label>Letters</label>${seg('vtf',[['auto','As the look'],['sans','Modern (DM Sans)'],['cambria','Cambria']],f,'vtFont')}</div>
   <div class="f full"><label>Menu</label>${seg('vtm',[['areas','Work areas (icon rail and tiles)'],['classic','Classic long list']],menu,'vtMenu')}</div></div>`}
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(m&&m.type==='vtLook') return wrap(`${icon('star')} Look and menu`,vtLookBody(),`${isAdm()?`<button class="btn" style="margin-right:auto" data-act="vtDefault">Make this the company default</button>`:''}<button class="btn primary" data-act="closeModal">Done</button>`,'wide');return prev.apply(this,arguments)}}
Object.assign(ACT_PERM,{vtDefault:'__admin'});
// the company default arrives with the data
{const prev=rebuild;rebuild=function(){const r=prev.apply(this,arguments);try{if(!vtLS('ph-look')&&S.config&&S.config.look&&S.config.lookV==='985'&&S.config.look!==ui._vtLookApplied){ui._vtLookApplied=S.config.look;applyTheme()}}catch(e){}return r}}
