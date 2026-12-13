'use strict';
/* Settings: every section folds (9.69.0). A section shows only its heading line (title, short description
   and its main button) until its heading is clicked; the open / closed state of each section is remembered
   on this computer. "Open all" / "Close all" at the top. */
const SF_KEY='ph-setfold';
const sfState=()=>{if(!ui.sfold){try{ui.sfold=JSON.parse(localStorage.getItem(SF_KEY)||'{}')}catch(e){ui.sfold={}}}return ui.sfold};
const sfSave=()=>{try{localStorage.setItem(SF_KEY,JSON.stringify(ui.sfold||{}))}catch(e){}};
const sfName=sec=>{const h=sec.querySelector('.card-h h2, .card-h h3, h2, h3');return h?h.textContent.replace(/\s+/g,' ').trim().slice(0,60):''};
function sfApply(){if(ui.view!=='settings') return;const main=document.querySelector('main')||document.body;const st=sfState();
  const secs=[...main.querySelectorAll('section.card')].filter(s=>!s.closest('.modal')&&!s.parentElement.closest('section.card'));
  for(const s of secs){const name=sfName(s);if(!name) continue;const head=s.firstElementChild;if(!head) continue;s.classList.add('sf');s.dataset.sf=name;head.classList.add('sf-head');
    if(!head.querySelector('.sf-chev')){const b=document.createElement('button');b.type='button';b.className='sf-chev';b.setAttribute('aria-label','Open or close '+name);b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';head.insertBefore(b,head.firstChild)}
    const open=st[name]===true;s.classList.toggle('sf-closed',!open);head.setAttribute('aria-expanded',open?'true':'false')}
  let bar=main.querySelector('.sf-bar');if(secs.length>1&&!bar){bar=document.createElement('div');bar.className='sf-bar';bar.innerHTML='<button type="button" class="btn sm" data-sf="open">Open all</button><button type="button" class="btn sm" data-sf="close">Close all</button>';secs[0].parentElement.insertBefore(bar,secs[0])}}
{const prev=render0;render0=function(){const r=prev.apply(this,arguments);try{sfApply()}catch(e){}return r}}
document.addEventListener('click',e=>{if(ui.view!=='settings') return;const all=e.target.closest&&e.target.closest('.sf-bar [data-sf]');
  if(all){const open=all.dataset.sf==='open';const st=sfState();document.querySelectorAll('section.sf').forEach(s=>{st[s.dataset.sf]=open;s.classList.toggle('sf-closed',!open)});sfSave();return}
  const head=e.target.closest&&e.target.closest('section.sf>.sf-head');if(!head) return;
  if(e.target.closest('a,input,select,textarea,label,button:not(.sf-chev),[data-act]:not(.sf-head)')) return;
  const s=head.parentElement;const open=s.classList.contains('sf-closed');s.classList.toggle('sf-closed',!open);head.setAttribute('aria-expanded',open?'true':'false');sfState()[s.dataset.sf]=open;sfSave()},true);
