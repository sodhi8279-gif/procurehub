/* Emergency purchase: the item's own choices (9.29.2).
   When a line's item is a catalogue item with types / grade / class / IS code … and sizes, a row of
   drop-downs opens under the line, as in the demand form. The choices write the line's
   specification in the item's fixed order ("DI, Class K7, IS 8329, 150 mm"), so the purchase
   matches the item's stock and rates. Typing the specification by hand still works. */

// find the catalogue item by its name: items added from the standard library keep their own id (9.29.3)
function itemOf(desc){if(!desc||!D.itemMap) return null;const a=D.itemMap[slug(desc)];const n=norm(desc);if(a&&norm(a.desc)===n) return a;
  return (D.items||[]).find(x=>!x.hidden&&norm(x.desc)===n)||a||null}
const evItem=l=>{const it=l&&l.desc?itemOf(l.desc):null;return it&&((it.attrs||[]).length||(it.sizes||[]).length)?it:null};
function evStart(it,l){if(l.av) return;l.av={};l.avo={};const g=varGuess(it,l.spec||'');
  for(const a of it.attrs||[]) if(g.vals[a.name]) l.av[a.name]=g.vals[a.name];
  if(g.size&&varSizesFor(it,l).includes(g.size)) l.size=g.size}
const evSpec=(it,l)=>varSpec(it,varVals(it,l),l.size==='__other'?String(l.otherSize||'').trim():l.size,'');
// a choice made in the drop-downs writes the specification (typing in it by hand still works)
function evSync(l){const it=evItem(l);if(!it||!l.av||!l._dirty) return;l.spec=evSpec(it,l);l._dirty=false}
function evRow(it,l,i){const sizes=varSizesFor(it,l);const sel=(id,act,data,opts,v,ph)=>`<select class="inp sm" id="${id}" data-act-change="${act}" data-i="${i}" ${data}><option value="">${ph}</option>${opts.map(o=>`<option value="${esc(o)}" ${v===o?'selected':''}>${esc(o)}</option>`).join('')}<option value="__other" ${v==='__other'?'selected':''}>Others…</option></select>`;
  const cols=(it.attrs||[]).map((a,k)=>{if(!varShowAttr(it,l,a)) return '';const v=l.av[a.name]||'';
    return `<div class="ev-col"><label for="ev-${i}-${k}">${esc(a.name)}${a.req?'':' <span class="muted">(optional)</span>'}</label>${sel(`ev-${i}-${k}`,'evPick',`data-a="${k}"`,varOptsFor(it,l,a),v,'— choose —')}${v==='__other'?`<input class="inp sm" data-bind="modal.d.lines.${i}.avo.${esc(a.name)}" data-act-change="evTyped" data-i="${i}" value="${esc(l.avo[a.name]||'')}" placeholder="Type the ${esc(a.name.toLowerCase())}">`:''}</div>`});
  if(sizes.length||l.size==='__other') cols.push(`<div class="ev-col"><label for="ev-${i}-z">Size</label>${sel(`ev-${i}-z`,'evSize','',sizes,l.size||'','— choose —')}${l.size==='__other'?`<input class="inp sm" data-bind="modal.d.lines.${i}.otherSize" data-act-change="evTyped" data-i="${i}" value="${esc(l.otherSize||'')}" placeholder="Type the size">`:''}</div>`);
  const note=varNote(it,l);
  return `<tr class="ev-row"><td colspan="12"><div class="ev-box">${cols.join('')}</div>${note?`<small class="muted">${esc(note)}</small>`:''}</td></tr>`}
CH.evPick=el=>{const l=ui.modal.d.lines[+el.dataset.i];const it=evItem(l);if(!it) return;const a=it.attrs[+el.dataset.a];if(!a) return;l.av[a.name]=el.value;l._dirty=true;
  if(it.rel&&it.rel.by===a.name){for(const b of it.attrs){if(b===a) continue;const v=l.av[b.name];if(v&&(!varShowAttr(it,l,b)||v!=='__other'&&!varOptsFor(it,l,b).includes(v))) l.av[b.name]=''}
    if(l.size&&l.size!=='__other'&&!varSizesFor(it,l).includes(l.size)) l.size=''}render()};
CH.evSize=el=>{const l=ui.modal.d.lines[+el.dataset.i];if(!l) return;l.size=el.value;l._dirty=true;render()};
CH.evTyped=el=>{const l=ui.modal.d.lines[+el.dataset.i];if(l){l._dirty=true;setTimeout(render,0)}};
// a new item picked on the line: start again with its choices
{const prev=CH.emgItem;CH.emgItem=function(el){const l=ui.modal&&ui.modal.d&&ui.modal.d.lines[+el.dataset.i];if(l&&l._evFor!==slug(l.desc)){delete l.av;delete l.avo;delete l.size;delete l.otherSize;delete l._dirty}const r=prev.apply(this,arguments);
  const it=l&&!D.itemMap[slug(l.desc)]?itemOf(l.desc):null;if(it){if(it.unit) l.unit=it.unit;if(it.gst!=null&&it.gst!==''&&String(l.gst).trim()==='') l.gst=String(it.gst);if(it.hsn&&!l.hsn) l.hsn=it.hsn;l.category=it.category||'';render()}
  return r}}
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;if(!m||m.type!=='emg'||!m.d||!m.d.lines) return prev.apply(this,arguments);
  m.d.lines.forEach(l=>{const it=evItem(l);if(it){evStart(it,l);l._evFor=slug(l.desc);evSync(l)}});
  let h=prev.apply(this,arguments);
  m.d.lines.forEach((l,i)=>{const it=evItem(l);if(!it) return;const at=h.indexOf(`id="emg-d-${i}"`);if(at<0) return;const end=h.indexOf('</tr>',at);if(end<0) return;h=h.slice(0,end+5)+evRow(it,l,i)+h.slice(end+5)});
  return h}}
