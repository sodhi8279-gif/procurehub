'use strict';
/* Mess supply lists, kitchen store and draft bills (9.73.0).
   - Four separate supply lists — Daily, Weekly, Monthly and Emergency — each with its items, units and
     usual quantity (per day / per week / per month / keep at least). Each list prints, goes on WhatsApp
     and is raised as a mess demand in one step.
   - While a bill is being fed, typing a few letters lists matching item names with their unit (the
     site's lists, what was bought before, and a standard grocery list); picking one fills the unit.
   - A bill can be saved as a draft and continued later; Submit sends it to the kitchen store.
   - Kitchen store: what is in stock of every weekly, monthly and emergency item; emergency items below
     their level are shown red. */
const MESS_GROUPS=[['daily','Daily','per day'],['weekly','Weekly','per week'],['monthly','Monthly','per month'],['emergency','Emergency','keep at least']];
const MESS_GQ={daily:'Usual quantity per day',weekly:'Usual quantity per week',monthly:'Monthly need (qty)',emergency:'Keep at least (qty)'};
const MESS_GL=g=>(MESS_GROUPS.find(x=>x[0]===(g||'monthly'))||MESS_GROUPS[2])[1];
// standard grocery and kitchen items with units, offered while typing
const MESS_CAT=[['Atta (wheat flour)','Kg'],['Maida','Kg'],['Besan','Kg'],['Suji / rava','Kg'],['Rice','Kg'],['Basmati rice','Kg'],['Poha','Kg'],['Dalia','Kg'],
  ['Dal (arhar / toor)','Kg'],['Dal (moong)','Kg'],['Dal (masoor)','Kg'],['Dal (chana)','Kg'],['Dal (urad)','Kg'],['Rajma','Kg'],['Kabuli chana','Kg'],['Kala chana','Kg'],
  ['Sugar','Kg'],['Jaggery (gur)','Kg'],['Salt','Kg'],['Tea leaves','Kg'],['Coffee','Kg'],['Mustard oil','Ltr'],['Refined oil','Ltr'],['Ghee','Kg'],['Butter','Kg'],
  ['Turmeric (haldi)','Kg'],['Red chilli powder','Kg'],['Coriander powder','Kg'],['Garam masala','Kg'],['Jeera (cumin)','Kg'],['Rai (mustard seed)','Kg'],['Hing','Gm'],['Black pepper','Kg'],['Ajwain','Kg'],['Methi seeds','Kg'],['Tej patta','Gm'],['Kitchen king masala','Pkt'],['Chhole masala','Pkt'],['Sambhar masala','Pkt'],
  ['Pickle','Kg'],['Tomato ketchup','Btl'],['Vinegar','Btl'],['Soya chunks','Kg'],['Papad','Pkt'],['Vermicelli (seviyan)','Pkt'],['Pasta / macaroni','Pkt'],['Instant noodles','Pkt'],['Biscuits','Pkt'],['Rusk','Pkt'],['Dry fruits','Kg'],
  ['Milk','Ltr'],['Curd','Kg'],['Paneer','Kg'],['Eggs','Nos'],['Bread','Nos'],['Chicken','Kg'],['Mutton','Kg'],['Fish','Kg'],
  ['Onion','Kg'],['Potato','Kg'],['Tomato','Kg'],['Garlic','Kg'],['Ginger','Kg'],['Green chilli','Kg'],['Coriander leaves','Bunch'],['Lemon','Nos'],['Cabbage','Kg'],['Cauliflower','Kg'],['Peas','Kg'],['Bhindi','Kg'],['Brinjal','Kg'],['Lauki','Kg'],['Spinach (palak)','Kg'],['Carrot','Kg'],['Capsicum','Kg'],['Cucumber','Kg'],['Radish','Kg'],['Mushroom','Pkt'],['Seasonal fruit','Kg'],['Banana','Dozen'],
  ['LPG cylinder','Nos'],['LPG cylinder (spare, full)','Nos'],['Matchbox','Nos'],['Candles','Nos'],['Drinking water can (20 L)','Nos'],['Packaged water bottle','Box'],['ORS sachets','Nos'],['First-aid kit','Nos'],['Emergency light / torch','Nos'],['Torch batteries','Nos'],['Mosquito coil','Pkt'],
  ['Dish wash bar','Nos'],['Dish wash liquid','Ltr'],['Detergent powder','Kg'],['Bath soap','Nos'],['Phenyl / floor cleaner','Ltr'],['Toilet cleaner','Btl'],['Garbage bags','Pkt'],['Scrubber','Nos'],['Aluminium foil','Roll'],['Tissue paper','Pkt'],['Disposable plates','Pkt'],['Disposable glasses','Pkt']];
// suggestions: this site's lists first (with their list), then what was bought before, then the standard list
function mSuggest(pid){const out=[],seen=new Set();const add=(name,unit,list)=>{const k=norm(name);if(!k||seen.has(k)) return;seen.add(k);out.push({name,unit:unit||'Nos',list:list||''})};
  for(const i of mItems(pid)) add(i.name,i.unit,MESS_GL(i.group));
  for(const b of S.mess.filter(x=>(x.kind==='buy'||x.kind==='demand')&&x.projectId===pid)) for(const l of b.items||[]) add(l.name,l.unit,'');
  for(const [n,u] of MESS_CAT) add(n,u,'');return out}
CH.mItemPick=el=>{const d=ui.modal.d;const s=mSuggest(facPid('mess')).find(i=>norm(i.name)===norm(el.value));if(s){d.name=s.name;d.unit=s.unit;render()}};

/* ---------- the four supply lists ---------- */
function mListsBody(pid,its){const g=ui.f.mlist||'daily';const G=MESS_GROUPS.find(x=>x[0]===g)||MESS_GROUPS[0];const L=its.filter(i=>(i.group||'monthly')===g);const inStore=g!=='daily';
  const missing=MESS_STD.filter(s=>s[2]===g&&!its.some(i=>norm(i.name)===norm(s[0]))).length;
  const low=i=>g==='emergency'&&num(i.need)>0&&(mStock(pid,i)||0)<num(i.need);
  return `<div class="toolbar">${seg('mlist',MESS_GROUPS.map(x=>[x[0],`${x[1]} (${its.filter(i=>(i.group||'monthly')===x[0]).length})`]),g)}</div>
  <section class="card"><div class="card-h"><h2>${esc(G[1])} supply list</h2><span class="sub">${{daily:'bought every day — milk, vegetables, bread …',weekly:'bought once a week',monthly:'bought once a month — the monthly plan works these out from use',emergency:'kept in the kitchen store at all times for emergencies'}[g]}</span>
   <div class="acts">${its.length?'':`<button class="btn sm" data-act="mStd">${icon('plus')} Add the usual items (all lists)</button>`}${missing&&its.length?`<button class="btn sm" data-act="mStdList" data-g="${g}">${icon('plus')} Add the usual ${esc(G[1].toLowerCase())} items</button>`:''}<button class="btn sm primary" data-act="mItem" data-g="${g}">${icon('plus')} Add item</button></div></div>
   ${L.length?`<div class="tw"><table class="t"><thead><tr><th>#</th><th>Item</th><th>Unit</th><th class="num">${g==='emergency'?'Keep at least':'Usual qty '+esc(G[2])}</th>${inStore?'<th class="num">In kitchen store</th>':''}<th></th></tr></thead><tbody>
    ${L.map((it,i)=>{const st=inStore?mStock(pid,it):null;return `<tr><td>${i+1}</td><td><b>${esc(it.name)}</b>${low(it)?' <span class="chip red plain">below level</span>':''}</td><td>${esc(it.unit||'')}</td><td class="num">${num(it.need)?fq(num(it.need)):'<span class="muted">—</span>'}</td>${inStore?`<td class="num">${st==null?'<span class="muted">—</span>':fq(st)}</td>`:''}<td class="num nowrap"><button class="btn sm" data-act="mItem" data-id="${it.id}" aria-label="Edit ${esc(it.name)}">${icon('edit')}</button> <button class="btn sm ghost" data-act="mItemDel" data-id="${it.id}" aria-label="Remove ${esc(it.name)}">${icon('trash')}</button></td></tr>`}).join('')}</tbody></table></div>
    <div class="row" style="gap:6px;padding:10px 14px;flex-wrap:wrap"><button class="btn sm" data-act="mListPrint" data-g="${g}">${icon('print')} Print for vendor</button><button class="btn sm" data-act="mListWa" data-g="${g}">${icon('phone')} WhatsApp</button><button class="btn sm primary" data-act="mListDem" data-g="${g}">${icon('plus')} Raise as demand</button>${g==='daily'?`<button class="btn sm" data-act="mDaily">${icon('check')} Today's daily items</button>`:''}</div>`
    :`<div class="card-b">${emptyBox('',`No ${esc(G[1].toLowerCase())} items yet`,`Press <b>Add the usual ${esc(G[1].toLowerCase())} items</b> or <b>Add item</b>. Type a few letters and pick from the list — the unit fills itself.`)}</div>`}</section>`}
// quantity to ask for on a list: the usual quantity; for emergency items what is short of the level
function mListQty(pid,it){if((it.group||'monthly')!=='emergency') return num(it.need);return Math.max(0,Math.round((num(it.need)-(mStock(pid,it)||0))*100)/100)}
const mListRows=(pid,g)=>mItems(pid).filter(i=>(i.group||'monthly')===g).map(it=>({it,q:mListQty(pid,it)}));
A.mStdList=async d=>{const pid=facPid('mess');const its=mItems(pid);const add=MESS_STD.filter(s=>s[2]===d.g&&!its.some(i=>norm(i.name)===norm(s[0])));
  await run(async()=>{for(const [name,unit,group,need] of add) await setDoc('mess',newId(),{kind:'item',projectId:pid,name,unit,group,need,at:Date.now()})},`${add.length} ${MESS_GL(d.g).toLowerCase()} items added`)};
A.mListDem=d=>{const pid=facPid('mess');const R=mListRows(pid,d.g).filter(r=>r.q>0);if(!R.length) return toast(d.g==='emergency'?'Every emergency item is at its level.':'Enter the usual quantities on the list first.','err');
  A.mDemNew({items:R.map(r=>({name:r.it.name,unit:r.it.unit,qty:String(r.q),rate:''}))});ui.modal.d.note=MESS_GL(d.g)+' supply — '+fd(today());render()};
function mListText(g){const pid=facPid('mess');const R=mListRows(pid,g).filter(r=>r.q>0);return `${company()} — ${facLbl(pid)} mess\n${MESS_GL(g)} supply list, ${fd(today())}\n\n`+R.map((r,i)=>`${i+1}. ${r.it.name} — ${fq(r.q)} ${r.it.unit||''}`).join('\n')}
A.mListWa=d=>window.open('https://wa.me/?text='+encodeURIComponent(mListText(d.g)),'_blank','noopener');
A.mListPrint=d=>{const pid=facPid('mess');const R=mListRows(pid,d.g).filter(r=>r.q>0);const b='border:1px solid #bbb;padding:5px 8px;font-size:12.5px';
  printHtml('Mess '+MESS_GL(d.g).toLowerCase()+' list',`<h2 style="margin:0">${esc(company())}</h2><p style="margin:2px 0 12px">${esc(facLbl(pid))} — mess · ${esc(MESS_GL(d.g).toLowerCase())} supply list · ${esc(fd(today()))}</p><table style="border-collapse:collapse;width:100%"><tr>${['#','Item','Qty','Unit','Rate','Amount'].map(h=>`<th style="${b};background:#eee;text-align:left">${h}</th>`).join('')}</tr>${R.map((r,i)=>`<tr><td style="${b}">${i+1}</td><td style="${b}">${esc(r.it.name)}</td><td style="${b};text-align:right"><b>${fq(r.q)}</b></td><td style="${b}">${esc(r.it.unit||'')}</td><td style="${b}"></td><td style="${b}"></td></tr>`).join('')}</table><p style="margin-top:40px;font-size:12px">Mess in-charge</p>`)};

/* ---------- kitchen store ---------- */
function mStoreBody(pid,its){const L=its.filter(i=>(i.group||'monthly')!=='daily');const B=mBuys(pid).filter(b=>!b.daily).sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,8);
  const low=L.filter(i=>(i.group||'monthly')==='emergency'&&num(i.need)>0&&(mStock(pid,i)||0)<num(i.need));
  return `${low.length?`<div class="notice err">${icon('alert')}<span><b>${low.length} emergency item${low.length>1?'s':''} below level:</b> ${low.map(i=>esc(i.name)).join(', ')}. <button class="btn sm" data-act="mListDem" data-g="emergency">Raise demand</button></span></div>`:''}
  <section class="card"><div class="card-h"><h2>Kitchen store</h2><span class="sub">weekly, monthly and emergency items — bills submitted add to it; the month-end count sets it right</span><div class="acts"><button class="btn sm" data-act="mCount">${icon('box')} Count stock</button></div></div>
   ${L.length?`<div class="tw"><table class="t"><thead><tr><th>Item</th><th>List</th><th>Unit</th><th class="num">In store</th><th class="num">Level</th></tr></thead><tbody>${L.map(it=>{const st=mStock(pid,it);const g=it.group||'monthly';const bad=g==='emergency'&&num(it.need)>0&&(st||0)<num(it.need);
     return `<tr><td><b>${esc(it.name)}</b></td><td><span class="chip ${g==='emergency'?'red':g==='weekly'?'violet':'blue'} plain">${esc(MESS_GL(g))}</span></td><td>${esc(it.unit||'')}</td><td class="num"><b style="${bad?'color:var(--red,#b42318)':''}">${fq(st||0)}</b></td><td class="num">${g==='emergency'&&num(it.need)?fq(num(it.need)):'<span class="muted">—</span>'}</td></tr>`}).join('')}</tbody></table></div>`
    :`<div class="card-b">${emptyBox('','Nothing in the kitchen store list','Add weekly, monthly and emergency items in Supply lists.')}</div>`}</section>
  ${B.length?`<section class="card"><div class="card-h"><h2>Last bills sent to the kitchen store</h2></div><div class="tw"><table class="t"><tbody>${B.map(b=>`<tr><td class="nowrap">${fd(b.date)}<small class="muted block mono">${esc(b.no||'')}</small></td><td>${esc(b.shop||'')}</td><td class="small">${(b.items||[]).map(l=>`${esc(l.name)} ${fq(num(l.qty))} ${esc(l.unit||'')}`).join(' · ')}</td><td class="num mono"><b>${fM(b.amount)}</b></td></tr>`).join('')}</tbody></table></div></section>`:''}`}

/* ---------- draft bills ---------- */
const mDrafts=pid=>S.mess.filter(x=>x.kind==='draft'&&x.projectId===pid).sort((a,b)=>(b.at||0)-(a.at||0));
function mDraftsCard(pid){const L=mDrafts(pid);if(!L.length) return '';
  return `<section class="card"><div class="card-h"><h2>${icon('doc')} Bills in draft (${L.length})</h2><span class="sub">not yet submitted — open to continue</span></div><div class="tw"><table class="t"><tbody>${L.map(x=>{const d=x.d||{};const ls=(d.items||[]).filter(l=>String(l.name||'').trim());
    return `<tr><td class="nowrap">${fd(d.date||x.date)}<small class="muted block">${esc(x.byName||'')} · ${esc(fdt(x.at))}</small></td><td>${esc(d.shop||'—')}${d.daily?' <span class="chip green plain">Daily</span>':''}</td><td class="small">${ls.length} item${ls.length===1?'':'s'}${ls.length?': '+ls.slice(0,4).map(l=>esc(l.name)).join(', ')+(ls.length>4?' …':''):''}</td><td class="num mono">${fM(num(d.amount)||sum(d.items||[],l=>num(l.qty)*num(l.rate)))}</td>
     <td class="num nowrap"><button class="btn sm primary" data-act="mDraftOpen" data-id="${x.id}">${icon('edit')} Continue</button> <button class="btn sm ghost" data-act="mDraftDel" data-id="${x.id}" aria-label="Delete draft">${icon('trash')}</button></td></tr>`}).join('')}</tbody></table></div></section>`}
A.mDraftSave=async()=>{const m=ui.modal,d=m.d;if(!(d.items||[]).some(l=>String(l.name||'').trim())&&!String(d.shop||'').trim()) return toast('Enter at least the shop or one item.','err');
  const body={kind:'draft',projectId:facPid('mess'),date:d.date||today(),d:JSON.parse(JSON.stringify(d)),dem:m.dem||'',daily:!!m.daily,by:ui.uid,byName:(ui.me&&ui.me.name)||'',at:Date.now()};
  const id=m.draftId||newId();if(await run(()=>setDoc('mess',id,body),'Draft saved — submit it when the bill is complete')) closeModal()};
A.mDraftOpen=d=>{const x=S.mess.find(y=>y.id===d.id);if(!x) return;const dd=JSON.parse(JSON.stringify(x.d||{}));if(!Array.isArray(dd.items)||!dd.items.length) dd.items=[mLine()];if(!Array.isArray(dd.photos)) dd.photos=[];
  openModal({type:'mBuy',dem:x.dem||'',daily:!!x.daily,draftId:x.id,draftAt:x.at,d:dd})};
A.mDraftDel=d=>{const x=S.mess.find(y=>y.id===d.id);if(x) confirmBox({title:'Delete this draft?',body:'<p>The bill you started is thrown away.</p>',yes:'Delete draft',danger:true,onYes:async()=>{await run(()=>delDoc('mess',x.id),'Draft deleted')}})};

/* ---------- GST and prices (9.74.0) ----------
   Mess bills carry GST per line (rate is before GST). Every item remembers what was paid: the Price list
   tab shows, for the daily, weekly, monthly and emergency lists, the agreed price (if fixed with the
   vendor), the last price paid and the one before; a new demand or bill shows the last price beside
   each item, and a bill line warns when the rate is higher than last time. */
const MESS_GST=[0,5,12,18,28];
function mLineAmt(l){const tax=Math.round(num(l.qty)*num(l.rate)*100)/100;const g=Math.round(tax*num(l.gst)/100*100)/100;return {tax,g,amt:Math.round((tax+g)*100)/100}}
function mPriceOf(pid,name){const k=norm(name);const it=mItems(pid).find(i=>norm(i.name)===k);const hist=[];
  for(const b of mBuys(pid)) for(const l of b.items||[]) if(norm(l.name)===k&&num(l.rate)>0) hist.push({rate:num(l.rate),gst:l.gst==null?null:num(l.gst),unit:l.unit||'',date:b.date,shop:b.shop||'',no:b.no||'',at:b.at||0});
  hist.sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.at-a.at));
  // the previous price is the last one that differs in date/bill from the latest
  return {it,agreed:it&&num(it.price)>0?num(it.price):0,gst:it&&it.gst!=null?num(it.gst):null,last:hist[0]||null,prev:hist[1]||null,hist}}
function mPriceHint(pid,name,cur){const p=mPriceOf(pid,name);const u=p.last?p.last.unit:(p.it?p.it.unit:'');const bits=[];
  if(p.agreed) bits.push(`agreed ${money(p.agreed)}`);
  if(p.last) bits.push(`last ${money(p.last.rate)}${u?'/'+esc(u):''}${p.last.gst?` +${p.last.gst}% GST`:''} · ${fd(p.last.date)}${p.last.shop?' · '+esc(p.last.shop):''}`);
  if(p.prev) bits.push(`before ${money(p.prev.rate)} (${fd(p.prev.date)})`);
  if(!bits.length) return '';let w='';const ref=p.agreed||(p.last&&p.last.rate);
  if(cur>0&&ref&&cur>ref+1e-9) w=` <b style="color:var(--red,#b42318)">↑ ${nf.format(Math.round((cur-ref)/ref*1000)/10)}% higher</b>`;
  return bits.join(' · ')+w}
function mPricesBody(pid,its){const groups=MESS_GROUPS.map(g=>[g,its.filter(i=>(i.group||'monthly')===g[0])]).filter(x=>x[1].length);
  const row=it=>{const p=mPriceOf(pid,it.name);const ch=p.last&&p.prev&&p.prev.rate?Math.round((p.last.rate-p.prev.rate)/p.prev.rate*1000)/10:null;const g=p.gst!=null?p.gst:(p.last?p.last.gst:null);
    return `<tr><td><b>${esc(it.name)}</b></td><td>${esc(it.unit||'')}</td><td class="num">${g==null?'<span class="muted">—</span>':g+'%'}</td><td class="num mono">${p.agreed?money(p.agreed):'<span class="muted">—</span>'}</td>
     <td class="num mono">${p.last?`<b>${money(p.last.rate)}</b><small class="block muted">${fd(p.last.date)}${p.last.shop?' · '+esc(p.last.shop):''}</small>`:'<span class="muted">not bought yet</span>'}</td>
     <td class="num mono">${p.prev?`${money(p.prev.rate)}<small class="block muted">${fd(p.prev.date)}${p.prev.shop?' · '+esc(p.prev.shop):''}</small>`:'<span class="muted">—</span>'}</td>
     <td class="num">${ch==null?'':`<span class="chip ${ch>0?'red':ch<0?'green':''} plain">${ch>0?'+':''}${nf.format(ch)}%</span>`}</td><td class="num"><button class="btn sm" data-act="mItem" data-id="${it.id}" aria-label="Set price of ${esc(it.name)}">${icon('edit')}</button></td></tr>`};
  return `<section class="card"><div class="card-h"><h2>Price list</h2><span class="sub">items on the daily, weekly, monthly and emergency lists — rate per unit before GST; last and previous price from the bills</span><div class="acts"><button class="btn sm" data-act="mPricesXlsx">${icon('dl')} Excel</button><button class="btn sm" data-act="mPricesPrint">${icon('print')} Print</button></div></div>
   ${groups.length?`<div class="tw"><table class="t"><thead><tr><th>Item</th><th>Unit</th><th class="num">GST</th><th class="num">Agreed price</th><th class="num">Last paid</th><th class="num">Previous</th><th class="num">Change</th><th></th></tr></thead><tbody>
    ${groups.map(([g,L])=>`<tr><th colspan="8" style="background:var(--bg2,#f3ece0);text-align:left">${esc(g[1])} list (${L.length})</th></tr>${L.map(row).join('')}`).join('')}</tbody></table></div>`
   :`<div class="card-b">${emptyBox('','No items on the lists yet','Add items in Supply lists; their prices fill in from the bills, or set an agreed price on an item.')}</div>`}</section>`}
const mPriceRows=pid=>{const out=[];for(const g of MESS_GROUPS) for(const it of mItems(pid).filter(i=>(i.group||'monthly')===g[0])){const p=mPriceOf(pid,it.name);out.push([g[1],it.name,it.unit||'',p.gst!=null?p.gst:(p.last?p.last.gst:''),p.agreed||'',p.last?p.last.rate:'',p.last?p.last.date:'',p.last?p.last.shop:'',p.prev?p.prev.rate:'',p.prev?p.prev.date:''])}return out};
A.mPricesXlsx=()=>{const pid=facPid('mess');saveXlsx(`mess-price-list-${today()}.xlsx`,[{name:'Price list',rows:[['List','Item','Unit','GST %','Agreed price','Last paid','Last date','Shop','Previous price','Previous date'],...mPriceRows(pid)]}])};
A.mPricesPrint=()=>{const pid=facPid('mess');const b='border:1px solid #bbb;padding:4px 7px;font-size:12px';const R=mPriceRows(pid);
  printHtml('Mess price list',`<h2 style="margin:0">${esc(company())}</h2><p style="margin:2px 0 12px">${esc(facLbl(pid))} — mess price list · ${esc(fd(today()))}</p><table style="border-collapse:collapse;width:100%"><tr>${['List','Item','Unit','GST %','Agreed','Last paid','Date','Previous'].map(h=>`<th style="${b};background:#eee;text-align:left">${h}</th>`).join('')}</tr>${R.map(r=>`<tr><td style="${b}">${esc(r[0])}</td><td style="${b}">${esc(r[1])}</td><td style="${b}">${esc(r[2])}</td><td style="${b}">${r[3]===''?'':r[3]+'%'}</td><td style="${b};text-align:right">${r[4]?money(r[4]):''}</td><td style="${b};text-align:right">${r[5]?money(r[5]):''}</td><td style="${b}">${r[6]?fd(r[6]):''}</td><td style="${b};text-align:right">${r[8]?money(r[8]):''}</td></tr>`).join('')}</table>`)};
