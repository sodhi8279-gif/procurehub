'use strict';
/* Mess management, re-arranged (9.76.0). Tabs:
   Items · Orders · Purchases · Mess store · Vendors · Kitchen utilities · Reports
   - Items: one database of every mess item, by category (Monthly grocery, Daily items — milk, vegetables,
     poultry, meat …, Spices & masala, Cleaning & disposables, Emergency stock, Other) with unit, what is in
     the mess store, last rate and vendor. Every new item on a bill joins the list by itself. Tick items to
     order or buy them together, or Buy / Order a single item from its row.
   - Purchases: every bill; the administrator edits or cancels a bill.
   - Mess store: the kitchen store ledger (initial stock, use, left over); the administrator edits the
     initial stock entries.
   - Vendors: shops and suppliers, with what was bought from each; new shops on bills join the list.
   - Kitchen utilities (gas, utensils, appliances, furniture) stay separate from the store.
   Nothing already saved changes: old lists (daily / weekly / monthly / emergency) map to the categories. */
const MCATS=[['grocery','Monthly grocery'],['daily','Daily items'],['masala','Spices & masala'],['cleaning','Cleaning & disposables'],['emergency','Emergency stock'],['other','Other']];
const MCAT_L=c=>(MCATS.find(x=>x[0]===c)||MCATS[5])[1];
const MCAT_TONE={grocery:'blue',daily:'green',masala:'amber',cleaning:'violet',emergency:'red',other:''};
function mCatGuess(name){const n=norm(name);
  if(/\b(milk|doodh|curd|dahi|paneer|butter ?milk|lassi|cream|vegetable|sabzi|tomato|tamatar|chicken|mutton|meat|fish|egg|anda|bread|pav|bun|fruit|banana|apple|lemon|nimbu|coriander|dhania patta|green chilli|hari mirch|cabbage|cauliflower|gobhi|peas|matar|bhindi|brinjal|lauki|spinach|palak|carrot|capsicum|cucumber|radish|mushroom|methi patta)\b/.test(n)) return 'daily';
  if(/\b(haldi|turmeric|mirch|chilli|masala|jeera|cumin|dhaniya|coriander powder|ajwain|hing|elaichi|cardamom|long|clove|dal ?chini|cinnamon|tej ?patta|methi|kasuri|pepper|rai|mustard seed|saunf|kalonji|amchur|chat|black salt|origano|oregano)\b/.test(n)) return 'masala';
  if(/\b(soap|detergent|vim|lizol|phenyl|harpic|toilet|tissue|garbage|bag|scrub|scotch|ariel|surf|rin|colin|freshener|fresh|hand ?wash|body ?wash|jharu|broom|pocha|mop|foil|disposable|plate|glass|napkin|sanitizer|naphthalene)\b/.test(n)) return 'cleaning';
  if(/\b(candle|matchbox|torch|ors|first aid|emergency)\b/.test(n)) return 'emergency';
  return 'grocery'}
const mCat=it=>it?(it.cat||({daily:'daily',emergency:'emergency'}[it.group]||'grocery')):'grocery';
const mGroupOfCat=c=>c==='daily'?'daily':c==='emergency'?'emergency':'monthly';
// daily items (used the day they are bought) now follow the category
kDailySet=function(pid){return new Set(mItems(pid).filter(i=>mCat(i)==='daily').map(i=>norm(i.name)))};
const mVendors=pid=>S.mess.filter(x=>x.kind==='vendor'&&x.projectId===pid).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
// every item: the list plus anything on a bill or initial stock that is not on it yet
function mAllItems(pid){const out={};for(const it of mItems(pid)) out[norm(it.name)]={k:norm(it.name),name:it.name,unit:it.unit||'',cat:mCat(it),it};
  const miss=(name,unit)=>{const k=norm(name);if(k&&!out[k]) out[k]={k,name:String(name).trim(),unit:unit||'',cat:mCatGuess(name),it:null}};
  for(const b of mBuys(pid)) for(const l of b.items||[]) miss(l.name,l.unit);for(const d of kOpenDocs(pid)) for(const l of d.lines||[]) miss(l.name,l.unit);return out}
function mLastVendor(pid,name){const p=mPriceOf(pid,name);return p.last?p.last.shop:''}

/* ---------- the page ---------- */
const vMessOld=vMess;
{const prev=vMess;vMess=function(){const pid=facPid('mess');if(!pid) return prev.apply(this,arguments);
  const tab0=ui.f.mtab||'items';const tab={dem:'orders',items:'items',prices:'reports',daily:'reports',plan:'reports',store:'store',util:'util',buy:'buy'}[tab0]||tab0;
  if(['prices','daily','plan'].includes(tab0)){ui.f.mrep=tab0;ui.f.mtab='reports'}
  const m=today().slice(0,7);const B=mBuys(pid);const all=Object.values(mAllItems(pid));const R=kLedger(pid);
  const open=S.mess.filter(x=>x.kind==='demand'&&x.projectId===pid&&x.status==='raised');
  const kp=`<div class="kpis"><div class="kpi" data-tone="orange"><span class="k">Spent this month</span><span class="v">${fM(sum(B.filter(b=>mOf2(b.date)===m),b=>num(b.amount)))}</span><span class="d">${B.filter(b=>mOf2(b.date)===m).length} bills</span></div><div class="kpi" data-tone="green"><span class="k">Daily items</span><span class="v">${fM(sum(mDailyLines(pid,m),l=>l.amt))}</span><span class="d">milk, vegetables, meat … this month</span></div>
    <div class="kpi" data-tone="amber"><span class="k">Orders open</span><span class="v">${open.length}</span><span class="d">to buy</span></div><div class="kpi" data-tone="violet"><span class="k">Items</span><span class="v">${all.length}</span><span class="d">${Object.values(R).filter(r=>r.bal>1e-9).length} in the mess store</span></div></div>`;
  const tb=`<div class="toolbar">${seg('mtab',[['items','Items'],['orders',`Orders${open.length?' ('+open.length+')':''}`],['buy','Purchases'],['store','Mess store'],['vendors','Vendors'],['util','Kitchen utilities'],['reports','Reports']],tab)}<span class="spacer"></span>
    <button class="btn" data-act="mDemNew">${icon('plus')} Order items</button><button class="btn primary" data-act="mBuyNew">${icon('plus')} Bought &amp; received</button></div>`;
  let body='';
  if(tab==='items') body=mItemsBody(pid);
  else if(tab==='orders') body=mOldBody('dem');
  else if(tab==='buy') body=mBuysBody(pid);
  else if(tab==='store') body=mStoreBody(pid,mItems(pid))+mOpenCard(pid);
  else if(tab==='vendors') body=mVendorsBody(pid);
  else if(tab==='util') body=mUtilBody(pid);
  else {const r=ui.f.mrep||'daily';body=`<div class="toolbar">${seg('mrep',[['daily','Daily items'],['prices','Price list'],['plan','Monthly plan'],['vend','Spend by vendor']],r)}</div>`+(r==='daily'?mDailyBody(pid,ui.f.mMonth||m):r==='prices'?mPricesBody(pid,mItems(pid)):r==='plan'?mOldBody('plan'):mVendSpend(pid))}
  return facBar('mess')+kp+mDraftsCard(pid)+tb+body}}
// a body of the earlier page (orders, monthly plan), without its header
function mOldBody(t){const keep=ui.f.mtab;ui.f.mtab=t;let h='';try{h=vMessOld()}finally{ui.f.mtab=keep}const i=h.indexOf('data-act="mBuyNew">');if(i<0) return h;const j=h.indexOf('</div>',i);return h.slice(j+6)}

/* ---------- Items ---------- */
const mSel=()=>ui.f.msel||(ui.f.msel={});
A.mSelT=d=>{const s=mSel();if(s[d.k]) delete s[d.k];else s[d.k]=1;render()};
A.mSelClr=()=>{ui.f.msel={};render()};
function mItemRows(pid){const q=norm(ui.f.miq||'');const c=ui.f.mic||'all';return Object.values(mAllItems(pid)).filter(r=>(c==='all'||r.cat===c)&&(!q||r.k.includes(q))).sort((a,b)=>a.name.localeCompare(b.name))}
A.mSelAll=()=>{const L=mItemRows(facPid('mess'));const s=mSel();if(L.length&&L.every(r=>s[r.k])) ui.f.msel={};else L.forEach(r=>s[r.k]=1);render()};
function mItemsBody(pid){const AI=mAllItems(pid);const all=Object.values(AI);const L=mItemRows(pid);const s=mSel();const nSel=Object.keys(s).filter(k=>AI[k]).length;const R=kLedger(pid);const c=ui.f.mic||'all';const notOn=all.filter(r=>!r.it);
  return `${notOn.length?`<div class="notice">${icon('info')}<span><b>${notOn.length} item${notOn.length>1?'s':''} from bills</b> ${notOn.length>1?'are':'is'} not saved in the item list yet (shown with <i>new</i>). <button class="btn sm" data-act="mAddFromBills">Add ${notOn.length>1?'them':'it'} to the list</button></span></div>`:''}
  <section class="card"><div class="card-h"><h2>Items</h2><span class="sub">every mess item — new items on bills join by themselves</span><div class="acts">${mItems(pid).length?'':`<button class="btn sm" data-act="mStd">${icon('plus')} Add the usual items</button>`}<button class="btn sm primary" data-act="mItem">${icon('plus')} Add item</button></div></div>
   <div class="toolbar" style="padding:8px 14px 0;flex-wrap:wrap"><input class="inp" style="max-width:260px" id="f-miq" placeholder="Type to find an item" data-bind="f.miq" data-rerender="1" value="${esc(ui.f.miq||'')}" autocomplete="off" aria-label="Find item">${seg('mic',[['all',`All (${all.length})`],...MCATS.map(([k,l])=>[k,`${l} (${all.filter(r=>r.cat===k).length})`]).filter((x,i)=>all.some(r=>r.cat===MCATS[i][0])||c===MCATS[i][0])],c)}</div>
   ${nSel?`<div class="row" style="gap:6px;padding:10px 14px;flex-wrap:wrap;align-items:center"><b>${nSel} ticked</b><button class="btn sm primary" data-act="mOrderSel">${icon('plus')} Order ticked items</button><button class="btn sm primary" data-act="mBuySel">${icon('check')} Bought &amp; received</button><button class="btn sm" data-act="kUse" data-sel="1" data-from="items">${icon('out')} Use from store</button><button class="btn sm ghost" data-act="mSelClr">Clear ticks</button></div>`:''}
   ${L.length?`<div class="tw"><table class="t"><thead><tr><th><input type="checkbox" data-act="mSelAll" aria-label="Tick all" ${L.length&&L.every(r=>s[r.k])?'checked':''}></th><th>Item</th><th>Category</th><th>Unit</th><th class="num">In store</th><th class="num">Last rate</th><th>Last vendor</th><th></th></tr></thead><tbody>
    ${L.map(r=>{const p=mPriceOf(pid,r.name);const lr=p.last;const st=R[r.k];const daily=r.cat==='daily';return `<tr${s[r.k]?' class="sel"':''}><td><input type="checkbox" data-act="mSelT" data-k="${esc(r.k)}" aria-label="Tick ${esc(r.name)}" ${s[r.k]?'checked':''}></td><td><b>${esc(r.name)}</b>${r.it?'':' <span class="chip plain">new</span>'}</td><td><span class="chip ${MCAT_TONE[r.cat]||''} plain">${esc(MCAT_L(r.cat))}</span></td><td>${esc(r.unit)}</td>
     <td class="num">${st?(daily&&st.bal<=1e-9?'<span class="muted small">used daily</span>':`<b>${fq(st.bal)}</b>`):'<span class="muted">0</span>'}</td><td class="num mono">${lr?`${money(lr.rate)}<small class="block muted">${fd(lr.date)}${lr.gst?' · +'+lr.gst+'% GST':''}</small>`:p.agreed?`${money(p.agreed)}<small class="block muted">agreed</small>`:'<span class="muted">—</span>'}</td><td class="small">${esc(lr?lr.shop:(r.it&&r.it.vendor)||'')}</td>
     <td class="num nowrap"><button class="btn sm" data-act="mBuyOne" data-k="${esc(r.k)}" title="Enter a bill for this item">Buy</button> <button class="btn sm" data-act="mOrderOne" data-k="${esc(r.k)}" title="Order this item">Order</button> ${r.it?`<button class="btn sm ghost" data-act="mItem" data-id="${r.it.id}" aria-label="Edit ${esc(r.name)}">${icon('edit')}</button>`:`<button class="btn sm ghost" data-act="mItemNew" data-k="${esc(r.k)}" aria-label="Save ${esc(r.name)} to the list">${icon('plus')}</button>`}</td></tr>`}).join('')}</tbody></table></div>`
    :`<div class="card-b">${emptyBox('',all.length?'No item matches':'No items yet',all.length?'Change the search or the category.':'Press <b>Add the usual items</b>, or <b>Add item</b>. Items on bills join the list by themselves.')}</div>`}</section>`}
// one item / ticked items → order (mess demand) or a bill, with the last rate and vendor filled in
function mLinesFor(pid,keys,bill){const AI=mAllItems(pid);return keys.map(k=>AI[k]).filter(Boolean).map(r=>{const p=mPriceOf(pid,r.name);const rt=p.agreed||(p.last&&p.last.rate)||'';const g=p.gst!=null?p.gst:(p.last?p.last.gst:'');const need=r.it?num(r.it.need):0;
  return {name:r.name,unit:r.unit,qty:need&&!bill?String(need):'',rate:bill&&rt?String(rt):'',gst:bill&&g!==''&&g!=null?String(g):''}})}
A.mOrderOne=d=>A.mDemNew({items:mLinesFor(facPid('mess'),[d.k],false)});
A.mOrderSel=()=>{const ks=Object.keys(mSel());if(!ks.length) return toast('Tick the items first.','err');A.mDemNew({items:mLinesFor(facPid('mess'),ks,false)});ui.f.msel={};render()};
function mBillFor(keys){const pid=facPid('mess');const items=mLinesFor(pid,keys,true);const shops=[...new Set(items.map(l=>mLastVendor(pid,l.name)).filter(Boolean))];
  openModal({type:'mBuy',dem:'',d:{date:today(),shop:shops.length===1?shops[0]:'',paidFrom:facPidBase('mess')==='hq'?'hq':'imprest',photos:[],items:items.length?items:[mLine()],daily:false}})}
A.mBuyOne=d=>mBillFor([d.k]);
A.mBuySel=()=>{const ks=Object.keys(mSel());if(!ks.length) return toast('Tick the items first.','err');mBillFor(ks);ui.f.msel={}};
// add item / edit item: category, unit, usual quantity, agreed price, GST, usual vendor
A.mItem=d=>{const it=d&&d.id?S.mess.find(x=>x.id===d.id):null;openModal({type:'mItem2',id:it?it.id:null,d:{name:it?it.name:(d&&d.name)||'',unit:it?(it.unit||''):(d&&d.unit)||'Kg',cat:it?mCat(it):(d&&d.cat)||(ui.f.mic&&ui.f.mic!=='all'?ui.f.mic:'grocery'),need:it&&num(it.need)?String(it.need):'',price:it&&num(it.price)?String(it.price):'',gst:it&&it.gst!=null?String(it.gst):'',vendor:it?(it.vendor||''):''}})};
A.mItemNew=d=>{const r=mAllItems(facPid('mess'))[d.k];if(r) A.mItem({name:r.name,unit:r.unit,cat:r.cat})};
A.mItemCat=d=>{ui.modal.d.cat=d.val;render()};
CH.mItem2Pick=el=>{const d=ui.modal.d;const s=mSuggest(facPid('mess')).find(i=>norm(i.name)===norm(el.value));if(s){d.name=s.name;d.unit=s.unit;if(!ui.modal.id) d.cat=mCatGuess(s.name);render()}};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='mItem2') return prev.apply(this,arguments);const d=m.d;const pid=facPid('mess');
  return wrap(m.id?'Edit item':'Add item',`<div class="fields">${field('Item *','modal.d.name',d.name,'placeholder="type a few letters, e.g. ric" list="m-cat" data-act-change="mItem2Pick" autocomplete="off"')}${field('Unit','modal.d.unit',d.unit,'placeholder="Kg, Ltr, Pkt, Nos"')}
   <div class="f full"><label>Category</label>${seg('mcat',MCATS,d.cat,'mItemCat')}</div>
   ${field(d.cat==='daily'?'Usual quantity per day':d.cat==='emergency'?'Keep at least':'Usual quantity per month','modal.d.need',d.need,'inputmode="decimal"')}${field('Agreed price per unit (₹, before GST)','modal.d.price',d.price,'inputmode="decimal" placeholder="optional"')}
   <div class="f"><label for="mi-gst">GST %</label><select class="inp" id="mi-gst" data-bind="modal.d.gst"><option value="">— not set —</option>${MESS_GST.map(g=>`<option value="${g}" ${String(d.gst)===String(g)?'selected':''}>${g}%</option>`).join('')}</select></div>
   <div class="f"><label for="mi-v">Usual vendor</label><input class="inp" id="mi-v" list="m-vend" data-bind="modal.d.vendor" value="${esc(d.vendor||'')}" placeholder="optional"></div></div>
   <datalist id="m-cat">${mSuggest(pid).map(s=>`<option value="${esc(s.name)}" label="${esc(s.unit)}">`).join('')}</datalist><datalist id="m-vend">${mVendors(pid).map(v=>`<option value="${esc(v.name)}">`).join('')}</datalist>
   ${m.id?`<p class="small muted">Renaming changes the list only; bills keep the name they were entered with.</p>`:''}`,
   `${m.id?`<button class="btn ghost" data-act="mItemDel" data-id="${m.id}" style="margin-right:auto">${icon('trash')} Remove</button>`:''}<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="mItem2Save" ${ui.busy?'disabled':''}>${icon('check')} Save</button>`)}}
A.mItem2Save=async()=>{const m=ui.modal,d=m.d;const name=String(d.name||'').trim();if(!name) return toast('Enter the item.','err');const pid=facPid('mess');
  if(!m.id&&mItems(pid).some(i=>norm(i.name)===norm(name))) return toast(name+' is already on the list.','err');
  const body={kind:'item',projectId:pid,name,unit:String(d.unit||'').trim()||'Nos',cat:d.cat,group:mGroupOfCat(d.cat),need:num(d.need),price:num(d.price),gst:String(d.gst??'')===''?null:num(d.gst),vendor:String(d.vendor||'').trim(),at:Date.now()};
  if(await run(()=>m.id?updDoc('mess',m.id,body):setDoc('mess',newId(),body),name+' saved')) closeModal()};
A.mAddFromBills=async()=>{const pid=facPid('mess');const L=Object.values(mAllItems(pid)).filter(r=>!r.it);
  await run(async()=>{for(const r of L) await setDoc('mess',newId(),{kind:'item',projectId:pid,name:r.name,unit:r.unit||'Nos',cat:r.cat,group:mGroupOfCat(r.cat),need:0,at:Date.now()})},`${L.length} item${L.length>1?'s':''} added to the list — check the categories`)};
// the usual items get their categories
{const prev=A.mStd;A.mStd=async()=>{const pid=facPid('mess');const have=new Set(mItems(pid).map(i=>norm(i.name)));
  await run(async()=>{for(const [name,unit,group,need] of MESS_STD){if(have.has(norm(name))) continue;const cat=group==='daily'?'daily':group==='emergency'?'emergency':mCatGuess(name)==='daily'?'daily':mCatGuess(name);await setDoc('mess',newId(),{kind:'item',projectId:pid,name,unit,group:mGroupOfCat(cat),cat,need,at:Date.now()})}},'The usual mess items added')}}
// every saved bill: new items join the item list, a new shop joins the vendors
{const prev=A.mBuySave;A.mBuySave=async function(){const m=ui.modal;if(!m||m.type!=='mBuy') return prev.apply(this,arguments);const pid=facPid('mess');const d=m.d;
  const names=d.items.filter(l=>String(l.name).trim()).map(l=>({name:String(l.name).trim(),unit:l.unit||''}));const shop=String(d.shop||'').trim();
  if(m.editId) return mBuyEditSave();
  await prev.apply(this,arguments);if(ui.modal&&ui.modal.type==='mBuy') return; // not saved
  await mLearn(pid,names,shop)}}
async function mLearn(pid,names,shop){const have=new Set(mItems(pid).map(i=>norm(i.name)));const seen=new Set();
  try{for(const n of names){const k=norm(n.name);if(!k||have.has(k)||seen.has(k)) continue;seen.add(k);const cat=mCatGuess(n.name);await setDoc('mess',newId(),{kind:'item',projectId:pid,name:n.name,unit:n.unit||'Nos',cat,group:mGroupOfCat(cat),need:0,at:Date.now()})}
    if(shop&&!mVendors(pid).some(v=>norm(v.name)===norm(shop))) await setDoc('mess',newId(),{kind:'vendor',projectId:pid,name:shop,phone:'',cats:[],at:Date.now()})}catch(e){}}
// the bill window: the shop picks from the vendors
{const prev=modalHtml;modalHtml=function(){let h=prev.apply(this,arguments);const m=ui.modal;if(!m||m.type!=='mBuy'||typeof h!=='string') return h;const pid=facPid('mess');
  h=h.replace(`data-bind="modal.d.shop"`,`data-bind="modal.d.shop" list="m-vend" autocomplete="off"`);
  if(!h.includes('id="m-vend"')) h=h.replace('<datalist id="m-items">',`<datalist id="m-vend">${mVendors(pid).map(v=>`<option value="${esc(v.name)}">`).join('')}</datalist><datalist id="m-items">`);
  if(m.editId){const b=S.mess.find(x=>x.id===m.editId);h=h.replace(/<button class="btn" data-act="mDraftSave"[^>]*>[\s\S]*?<\/button>/,'').replace(/(data-act="mBuySave"[^>]*>)[\s\S]*?<\/button>/,`$1${icon('check')} Save changes</button>`);
    h=h.replace(/(<h2[^>]*>)([\s\S]*?)(<\/h2>)/,`$1Edit bill ${esc(b?b.no:'')}$3`)}
  return h}}

/* ---------- Purchases: every bill; the administrator edits or cancels ---------- */
function mBuysBody(pid){const q=norm(ui.f.mbq||'');const mm=ui.f.mbm||'';const L=S.mess.filter(x=>x.kind==='buy'&&x.projectId===pid).filter(b=>(!mm||mOf2(b.date)===mm)&&(!q||norm((b.shop||'')+' '+(b.no||'')+' '+(b.items||[]).map(l=>l.name).join(' ')).includes(q))).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.at||0)-(a.at||0));const live=L.filter(b=>b.status!=='cancelled');
  return `<section class="card"><div class="card-h"><h2>Purchases</h2><span class="sub">every mess bill — its items go into the mess store</span><div class="acts"><b class="mono">${fM(sum(live,b=>num(b.amount)))}</b></div></div>
   <div class="toolbar" style="padding:8px 14px 0"><input class="inp" style="max-width:260px" placeholder="Find bill, shop or item" data-bind="f.mbq" data-rerender="1" value="${esc(ui.f.mbq||'')}" aria-label="Find bill"><label class="small muted" for="mbm">Month</label><input class="inp sm" style="max-width:170px" type="month" id="mbm" data-bind="f.mbm" data-rerender="1" value="${esc(mm)}">${mm?`<button class="btn sm ghost" data-act="setF" data-k="mbm" data-val="">All months</button>`:''}</div>
   ${L.length?`<div class="tw"><table class="t"><thead><tr><th>Date / bill</th><th>Vendor</th><th>Items</th><th class="num">Amount</th><th>Paid from</th><th></th></tr></thead><tbody>${L.map(b=>`<tr${b.status==='cancelled'?' class="muted"':''}><td class="nowrap">${fd(b.date)}<small class="muted block mono">${esc(b.no||'')}</small>${b.editedAt?`<small class="muted block">edited by ${esc(b.editedByName||'')}</small>`:''}</td><td>${esc(b.shop||'')}${b.demandNo?`<small class="muted block">against ${esc(b.demandNo)}</small>`:''}${b.status==='cancelled'?' <span class="chip red plain">Cancelled</span>':''}</td>
     <td class="small">${(b.items||[]).map(l=>`${esc(l.name)} ${fq(num(l.qty))} ${esc(l.unit||'')}${num(l.rate)?' @ '+money(num(l.rate)):''}`).join(' · ')}</td><td class="num mono"><b>${fM(b.amount)}</b>${num(b.gstAmt)?`<small class="block muted">GST ${fM(b.gstAmt)}</small>`:''}</td><td class="small">${esc((PAIDFROM.find(p=>p[0]===b.paidFrom)||['',''])[1])}</td>
     <td class="num nowrap">${(b.photos||[]).map(ph=>`<a href="/files/${esc(ph)}" target="_blank" rel="noopener" class="btn sm ghost" aria-label="Bill photo">${icon('camera')}</a>`).join('')}${isAdm()&&b.status!=='cancelled'?` <button class="btn sm" data-act="mBuyEdit" data-id="${b.id}">${icon('edit')} Edit</button> <button class="btn sm ghost" data-act="mBuyCancel" data-id="${b.id}">Cancel</button>`:''}</td></tr>`).join('')}</tbody></table></div>`
    :`<div class="card-b">${emptyBox('','No bills','Press <b>Bought &amp; received</b> to enter a bill.')}</div>`}</section>`}
A.mBuyEdit=d=>{const b=S.mess.find(x=>x.id===d.id);if(!b) return;openModal({type:'mBuy',editId:b.id,dem:'',daily:!!b.daily,d:{date:b.date,shop:b.shop||'',paidFrom:b.paidFrom||'imprest',photos:(b.photos||[]).slice(),daily:!!b.daily,amount:'',items:(b.items||[]).map(l=>({name:l.name,unit:l.unit||'',qty:String(num(l.qty)),rate:num(l.rate)?String(num(l.rate)):'',gst:l.gst!=null&&l.gst!==''?String(num(l.gst)):''}))}});
  const it=ui.modal.d.items;if(!it.length) it.push(mLine());if(!sum(b.items||[],l=>num(l.rate))) ui.modal.d.amount=String(num(b.amount));render()};
async function mBuyEditSave(){const m=ui.modal,d=m.d;const b=S.mess.find(x=>x.id===m.editId);if(!b) return;
  const items=d.items.filter(l=>String(l.name).trim()&&(num(l.qty)>0||num(l.rate)>0)).map(l=>{const t=mLineAmt(l);return {name:String(l.name).trim(),unit:l.unit||'',qty:num(l.qty),rate:num(l.rate),gst:num(l.gst),taxable:t.tax,gstAmt:t.g,amount:t.amt}});
  const amt=num(d.amount)||sum(items,l=>l.amount);if(!items.length) return toast('Enter what was bought.','err');if(!(amt>0)) return toast('Enter the rates or the bill amount.','err');
  const was={date:b.date,shop:b.shop,amount:b.amount,items:b.items,at:Date.now(),by:ui.uid,byName:(ui.me&&ui.me.name)||''};
  if(await run(()=>updDoc('mess',b.id,{date:d.date||b.date,shop:String(d.shop||'').trim(),items,amount:Math.round(amt*100)/100,gstAmt:Math.round(sum(items,l=>l.gstAmt)*100)/100,paidFrom:d.paidFrom||b.paidFrom,photos:d.photos||[],editedAt:Date.now(),editedBy:ui.uid,editedByName:(ui.me&&ui.me.name)||'',history:[...(b.history||[]),was]}),`${b.no} saved`)){closeModal();await mLearn(facPid('mess'),items,String(d.shop||'').trim())}}
A.mBuyCancel=d=>{const b=S.mess.find(x=>x.id===d.id);if(b) confirmBox({title:'Cancel bill '+(b.no||'')+'?',body:'<p>Its items come out of the mess store and it no longer counts in spending. It stays in the record as cancelled.</p>',note:'Reason',noteVal:'',yes:'Cancel bill',danger:true,onYes:async mm=>{await run(()=>updDoc('mess',b.id,{status:'cancelled',cancelNote:String((mm&&mm.noteVal)||'').trim(),cancelBy:ui.uid,cancelAt:Date.now()}),(b.no||'Bill')+' cancelled');closeModal()}})};

/* ---------- Mess store: initial stock entries, edited by the administrator ---------- */
function mOpenCard(pid){const L=kOpenDocs(pid).sort((a,b)=>(b.date||'').localeCompare(a.date||''));if(!L.length) return '';
  return `<section class="card"><div class="card-h"><h2>Initial stock entries</h2><span class="sub">${isAdm()?'the administrator can correct or remove them':'only the administrator can change them'}</span></div><div class="tw"><table class="t"><tbody>${L.map(x=>`<tr><td class="nowrap">${fd(x.date)}<small class="block muted">${esc(x.byName||'')}</small></td><td class="small">${(x.lines||[]).map(l=>`${esc(l.name)} <b>${fq(num(l.qty))}</b> ${esc(l.unit||'')}`).join(' · ')}${x.note?`<small class="block muted">${esc(x.note)}</small>`:''}</td><td class="num nowrap">${isAdm()?`<button class="btn sm" data-act="kOpenEdit" data-id="${x.id}">${icon('edit')} Edit</button> <button class="btn sm ghost" data-act="kOpenDel" data-id="${x.id}">${icon('trash')}</button>`:''}</td></tr>`).join('')}</tbody></table></div></section>`}
A.kOpenEdit=d=>{const x=S.mess.find(y=>y.id===d.id);if(!x) return;openModal({type:'kOpen',editId:x.id,d:{date:x.date,note:x.note||'',items:(x.lines||[]).map(l=>({name:l.name,unit:l.unit||'',qty:String(num(l.qty)),rate:'',gst:''}))}})};
{const prev=A.kOpenSave;A.kOpenSave=async function(){const m=ui.modal;if(!m||!m.editId) return prev.apply(this,arguments);const d=m.d;const lines=d.items.filter(l=>String(l.name).trim()&&num(l.qty)>0).map(l=>({name:String(l.name).trim(),unit:l.unit||'',qty:num(l.qty)}));if(!lines.length) return toast('Add the items and quantities.','err');
  if(await run(()=>updDoc('mess',m.editId,{date:d.date,note:String(d.note||'').trim(),lines,editedAt:Date.now(),editedByName:(ui.me&&ui.me.name)||''}),'Initial stock saved')) closeModal()}}
A.kOpenDel=d=>{const x=S.mess.find(y=>y.id===d.id);if(x) confirmBox({title:'Remove this initial stock entry?',body:'<p>Its quantities come out of the mess store.</p>',yes:'Remove',danger:true,onYes:async()=>{await run(()=>delDoc('mess',x.id),'Removed');closeModal()}})};
// new items in initial stock join the item list too
{const prev=A.kOpenSave;A.kOpenSave=async function(){const m=ui.modal;const names=m&&m.d?(m.d.items||[]).filter(l=>String(l.name).trim()).map(l=>({name:String(l.name).trim(),unit:l.unit||''})):[];await prev.apply(this,arguments);if(!ui.modal) await mLearn(facPid('mess'),names,'')}}

/* ---------- Vendors ---------- */
function mVendStats(pid){const o={};for(const b of mBuys(pid)){const k=norm(b.shop||'');if(!k) continue;const r=o[k]||(o[k]={n:0,amt:0,last:''});r.n++;r.amt+=num(b.amount);if((b.date||'')>r.last) r.last=b.date}return o}
function mVendorsBody(pid){const V=mVendors(pid);const st=mVendStats(pid);const missing=Object.keys(st).filter(k=>!V.some(v=>norm(v.name)===k));
  return `${missing.length?`<div class="notice">${icon('info')}<span><b>${missing.length} shop${missing.length>1?'s':''} on bills</b> ${missing.length>1?'are':'is'} not in the vendor list. <button class="btn sm" data-act="mVendFromBills">Add ${missing.length>1?'them':'it'}</button></span></div>`:''}
  <section class="card"><div class="card-h"><h2>Vendors</h2><span class="sub">shops and suppliers of the mess${isAdm()?'':' — only the administrator edits or removes a vendor'}</span><div class="acts"><button class="btn sm primary" data-act="mVend">${icon('plus')} Add vendor</button></div></div>
   ${V.length?`<div class="tw"><table class="t"><thead><tr><th>Vendor</th><th>Supplies</th><th>Phone</th><th class="num">Bills</th><th class="num">Bought</th><th>Last bill</th><th></th></tr></thead><tbody>${V.map(v=>{const s=st[norm(v.name)]||{n:0,amt:0,last:''};return `<tr><td><b>${esc(v.name)}</b>${v.gstin?`<small class="block muted mono">GSTIN ${esc(v.gstin)}</small>`:''}${v.address?`<small class="block muted">${esc(v.address)}</small>`:''}</td><td>${(v.cats||[]).map(c=>`<span class="chip ${MCAT_TONE[c]||''} plain">${esc(MCAT_L(c))}</span>`).join(' ')||'<span class="muted">—</span>'}</td><td>${v.phone?`<a href="tel:${esc(v.phone)}">${esc(v.phone)}</a>`:''}</td><td class="num">${s.n||''}</td><td class="num mono">${s.amt?fM(s.amt):''}</td><td>${s.last?fd(s.last):''}</td><td class="num nowrap">${isAdm()?`<button class="btn sm" data-act="mVend" data-id="${v.id}" aria-label="Edit ${esc(v.name)}">${icon('edit')}</button> <button class="btn sm ghost" data-act="mVendDel" data-id="${v.id}" aria-label="Remove ${esc(v.name)}">${icon('trash')}</button>`:''}</td></tr>`}).join('')}</tbody></table></div>`
    :`<div class="card-b">${emptyBox('','No vendors yet','Add the shops the mess buys from — grocery, milk, vegetables, meat, gas agency. Shops on bills join by themselves.')}</div>`}</section>`}
A.mVend=d=>{const v=d&&d.id?S.mess.find(x=>x.id===d.id):null;openModal({type:'mVend',id:v?v.id:null,d:{name:v?v.name:'',phone:v?(v.phone||''):'',address:v?(v.address||''):'',gstin:v?(v.gstin||''):'',cats:v?(v.cats||[]).slice():[],note:v?(v.note||''):''}})};
A.mVendCat=d=>{const c=ui.modal.d.cats;const i=c.indexOf(d.c);if(i>=0) c.splice(i,1);else c.push(d.c);render()};
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='mVend') return prev.apply(this,arguments);const d=m.d;
  return wrap(m.id?'Edit vendor':'Add vendor',`<div class="fields">${field('Name *','modal.d.name',d.name,'placeholder="e.g. A-One Confectionery"')}${field('Phone','modal.d.phone',d.phone,'inputmode="tel"')}${field('GSTIN','modal.d.gstin',d.gstin,'placeholder="optional"')}<div class="f full"><label for="f-modal-d-address">Address</label><input class="inp" id="f-modal-d-address" data-bind="modal.d.address" value="${esc(d.address||'')}"></div>
   <div class="f full"><label>Supplies</label><div class="row" style="gap:6px;flex-wrap:wrap">${MCATS.map(([k,l])=>`<button class="btn sm ${d.cats.includes(k)?'primary':''}" data-act="mVendCat" data-c="${k}" aria-pressed="${d.cats.includes(k)}">${esc(l)}</button>`).join('')}</div></div>
   <div class="f full"><label for="f-modal-d-note">Note</label><input class="inp" id="f-modal-d-note" data-bind="modal.d.note" value="${esc(d.note||'')}" placeholder="e.g. delivers before 7 am, credit 15 days"></div></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="mVendSave" ${ui.busy?'disabled':''}>${icon('check')} Save</button>`)}}
A.mVendSave=async()=>{const m=ui.modal,d=m.d;const name=String(d.name||'').trim();if(!name) return toast('Enter the vendor name.','err');const pid=facPid('mess');
  if(!m.id&&mVendors(pid).some(v=>norm(v.name)===norm(name))) return toast(name+' is already a vendor.','err');
  const body={kind:'vendor',projectId:pid,name,phone:String(d.phone||'').trim(),address:String(d.address||'').trim(),gstin:String(d.gstin||'').trim().toUpperCase(),cats:d.cats,note:String(d.note||'').trim(),at:Date.now()};
  if(await run(()=>m.id?updDoc('mess',m.id,body):setDoc('mess',newId(),body),name+' saved')) closeModal()};
A.mVendDel=d=>{const v=S.mess.find(x=>x.id===d.id);if(v) confirmBox({title:'Remove '+v.name+'?',body:'<p>It leaves the vendor list. Its bills stay.</p>',yes:'Remove',danger:true,onYes:async()=>{await run(()=>delDoc('mess',v.id),v.name+' removed');closeModal()}})};
A.mVendFromBills=async()=>{const pid=facPid('mess');const V=mVendors(pid);const seen=new Set(V.map(v=>norm(v.name)));const add=[];for(const b of mBuys(pid)){const k=norm(b.shop||'');if(k&&!seen.has(k)){seen.add(k);add.push(String(b.shop).trim())}}
  await run(async()=>{for(const n of add){const cats=[...new Set(mBuys(pid).filter(b=>norm(b.shop||'')===norm(n)).flatMap(b=>(b.items||[]).map(l=>{const it=mItems(pid).find(i=>norm(i.name)===norm(l.name));return it?mCat(it):mCatGuess(l.name)})))];await setDoc('mess',newId(),{kind:'vendor',projectId:pid,name:n,phone:'',cats,at:Date.now()})}},`${add.length} vendor${add.length>1?'s':''} added`)};
function mVendSpend(pid){const st=mVendStats(pid);const L=Object.entries(st).map(([k,s])=>({name:(mBuys(pid).find(b=>norm(b.shop||'')===k)||{}).shop||k,...s})).sort((a,b)=>b.amt-a.amt);
  return `<section class="card"><div class="card-h"><h2>Spend by vendor</h2><span class="sub">all bills</span></div>${L.length?`<div class="tw"><table class="t"><thead><tr><th>Vendor</th><th class="num">Bills</th><th class="num">Amount</th><th>Last bill</th></tr></thead><tbody>${L.map(r=>`<tr><td><b>${esc(r.name)}</b></td><td class="num">${r.n}</td><td class="num mono"><b>${fM(r.amt)}</b></td><td>${fd(r.last)}</td></tr>`).join('')}</tbody><tfoot><tr><th>Total</th><th></th><th class="num">${fM(sum(L,r=>r.amt))}</th><th></th></tr></tfoot></table></div>`:`<div class="card-b">${emptyBox('','No bills yet','')}</div>`}</section>`}
// the store's tick bar: "Put on a supply list" is replaced by the item list
mStoreBody=(function(prev){return function(){return prev.apply(this,arguments).replace(/<button class="btn sm" data-act="kAddList">[\s\S]*?<\/button>/,'').replace('<h2>Kitchen store</h2>','<h2>Mess store</h2>').replace('Bills sent to the kitchen store','Bills sent to the mess store')}})(mStoreBody);
mUtilBody=(function(prev){return function(){return `<div class="notice small">${icon('info')}<span>Kitchen utilities are kept separate from the mess store — they are not consumed.</span></div>`+prev.apply(this,arguments)}})(mUtilBody);
Object.assign(TITLES,{mess:['Mess','Items, orders, purchases, mess store, vendors and kitchen utilities'],s_mess:['Mess','Items, orders, purchases, mess store, vendors and kitchen utilities']});
{const prev=A.kUse;A.kUse=function(d){if(d&&d.from==='items'){ui.f.ksel=Object.assign({},mSel());ui.f.msel={};return prev({sel:1})}return prev.apply(this,arguments)}}
