'use strict';
/* Change an item at one site only (9.46.8).
   "Convert" on a site's stock opens the item window with a choice: change it only at that site
   (its stock entries, receipts, issues, consumption, demands and transfers going out of it) or
   everywhere as before. Useful to correct the make / size / name of what one store holds without
   touching other sites, POs or the catalogue. */
{const prev=stockTable;stockTable=function(pid){const h=prev.apply(this,arguments);if(!pid||ui.role!=='hq') return h;return h.replace(/data-act="itemConv" data-k="/g,`data-act="itemConv" data-p="${esc(pid)}" data-k="`)}}
{const prev=A.itemConv;A.itemConv=function(d){prev.apply(this,arguments);const m=ui.modal;if(m&&m.type==='itemFix'&&d.p){m.scopePid=d.p;m.scope='site';render()}}}
A.sfScope=d=>{const m=ui.modal;if(m){m.scope=d.val;render()}};
{const prev=v6Modal;v6Modal=function(m,busy){const h=prev.apply(this,arguments);if(!m||m.type!=='itemFix'||!m.scopePid) return h;const site=m.scope==='site';
  const box=`<div class="sf-scope">${seg('sfscope',[['site','Only at '+projName(m.scopePid)],['all','Everywhere']],m.scope||'site','sfScope')}<small class="muted block">${site?`Only <b>${esc(projName(m.scopePid))}</b>'s records change — its stock, receipts, issues, consumption and demands. Other sites, POs and the item catalogue stay as they are.`:'Every demand, PO, receipt, stock and consumption entry of all sites changes.'}</small></div>`;
  let out=h.replace('<div class="modal-b" data-keep-scroll="modal">','<div class="modal-b" data-keep-scroll="modal">'+box);
  if(site) out=out.replace(/<button class="btn danger" data-act="itemDelAll"[^>]*>[\s\S]*?<\/button>/,'').replace(/>(\s*)(?:<svg[^>]*>[\s\S]*?<\/svg>)?\s*Save everywhere/,(a)=>a.replace('Save everywhere','Save at this site')).replace(/<label class="check[^"]*">\s*<input type="checkbox"[^>]*>\s*Also change the item[\s\S]*?<\/label>/,'');
  return out}}
{const prev=A.saveItemFix;A.saveItemFix=async function(){const m=ui.modal;if(!m||!m.scopePid||m.scope!=='site') return prev.apply(this,arguments);
  const d=m.d,f=m.from;if(f.catOnly) return toast('A group item is changed everywhere — choose Everywhere.','err');
  const to={desc:String(d.desc||'').trim(),spec:String(d.spec||'').trim(),unit:d.unit,cat:d.category!==f.cat?d.category:''};if(!to.desc) return toast('Enter the item name.','err');
  const conv=d.unit!==f.unit&&(d.uMode||(isAdm()?'conv':'relabel'))==='conv';const fac=conv?num(d.factor):0;if(conv&&!(fac>0)) return toast(`Enter how many ${d.unit} make one ${f.unit}.`,'err');
  const body={from:{desc:f.desc,spec:f.spec,unit:f.unit},to,project:m.scopePid,...(fac?{factor:fac}:{})};
  let n=0;const dry=await run(async()=>{const j=await api('/api/items/rename',Object.assign({dry:true},body));n=j.docs||0;return true});if(!dry) return;
  if(!n) return toast(`${projName(m.scopePid)} has no record of this item.`,'err');
  confirmBox({title:'Change at '+projName(m.scopePid)+' only',body:`<p><b>${esc(f.desc)}</b> ${esc(f.spec||'')} (${esc(f.unit)}) becomes <b>${esc(to.desc)}</b> ${esc(to.spec)} (${esc(to.unit)}) in <b>${n}</b> record${n===1?'':'s'} of ${esc(projName(m.scopePid))}.</p><p class="small muted">Other sites, POs and the item catalogue are not changed.</p>`,yes:'Change at this site',
    onYes:async()=>{const ok=await run(()=>api('/api/items/rename',body));if(ok){closeModal();toast(`Changed at ${projName(m.scopePid)} — ${ok.docs} record${ok.docs===1?'':'s'}`)}}})}}
Object.assign(ACT_PERM,{sfScope:'__admin'});
