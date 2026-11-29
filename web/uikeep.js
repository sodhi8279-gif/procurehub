/* Fold-out sections stay as you left them (9.32.6).
   The page redraws itself whenever new data comes in (every few seconds to half a minute), which
   used to close any open fold-out (<details>) such as "Site users (54)". The open / closed state is
   now remembered for each fold-out on each page until you close it yourself. */
const UIK={open:new Set(),closed:new Set()};
const uikKey=d=>{const s=d.querySelector(':scope>summary');return (ui.view||'')+'|'+(d.dataset.key||(s?s.textContent.replace(/\d[\d,.]*/g,'#').replace(/\s+/g,' ').trim().slice(0,80):''))};
document.addEventListener('toggle',e=>{const d=e.target;if(!d||d.tagName!=='DETAILS'||d.closest('.cb-view')) return;const k=uikKey(d);if(d.open){UIK.open.add(k);UIK.closed.delete(k)}else{UIK.open.delete(k);UIK.closed.add(k)}},true);
{const prev=render;render=function(){const r=prev.apply(this,arguments);try{document.querySelectorAll('details').forEach(d=>{const k=uikKey(d);if(UIK.open.has(k)&&!d.open) d.open=true;else if(UIK.closed.has(k)&&d.open) d.open=false})}catch(e){}return r}}
