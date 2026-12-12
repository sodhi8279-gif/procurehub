/* Messages as sticky notes (9.18.0).
   Anyone (HQ or site) sends a note to one person, to several people, to whole groups (all HQ,
   everyone at a site) or to everyone, with attachments. The note appears on the receiver's
   screen as a sticky note at once (sync is live), without opening anything; it stays until he
   presses Done. Reply opens a note back to the sender. Messages page: received, sent (with who
   has seen and done it), take back, and the name a user signs his notes with.
   Server rules in msgs.go: only the sender and the receivers see a message. */

S.msgs=[];S.msgacks=[];
{const prev=rebuild;rebuild=function(){const L=c=>Object.entries(store.cols[c]||{}).map(([id,d])=>Object.assign({},d,{id}));S.msgs=L('msgs');S.msgacks=L('msgacks');return prev.apply(this,arguments)}}

const MSG_COLORS=[['sun','#fff1a8','#f5d64e'],['rose','#ffd6e0','#f29bb2'],['mint','#d3f5d0','#8fd18a'],['sky','#d6ebff','#8cbcf0'],['peach','#ffe2c4','#f5b06e'],['lilac','#e8dcff','#b9a0f0']];
const msgCol=c=>MSG_COLORS.find(x=>x[0]===c)||MSG_COLORS[0];
const MSG_INKS=[['#2b2620','Ink'],['#0e2a47','Navy'],['#1458b8','Blue'],['#c0161d','Red'],['#1d7a35','Green'],['#6a2bb5','Purple'],['#7a3e00','Brown'],['#c25400','Orange']];
const MSG_SIZES=[['s','Small',.67],['m','Medium',.83],['l','Large',1],['xl','Extra large',1.2]];
const msgZoom=s=>(MSG_SIZES.find(x=>x[0]===s)||MSG_SIZES[2])[2];
const msgInkSel=(act,val)=>`<div class="row tight msg-inks">${MSG_INKS.map(([c,l])=>`<button type="button" class="msg-ink ${val===c?'on':''}" style="--ink:${c}" data-act="${act}" data-c="${c}" title="${l}" aria-label="${l}">A</button>`).join('')}</div>`;

// people a note can go to (/api/people), fetched once a session and when composing
ui.people=null;
async function msgLoadPeople(force){if(ui.peopleBusy||(!force&&(ui.people||ui.peopleTried))) return;ui.peopleBusy=true;ui.peopleTried=true;
  try{const r=await fetch('/api/people',{credentials:'same-origin'});const j=await r.json();if(r.ok){ui.people=j.people||[];ui.expCtlTaken=!!j.expCtl}}catch(e){}ui.peopleBusy=false;render()}
const msgPerson=id=>(ui.people||[]).find(p=>p.id===id);
const msgWhere=p=>p?(p.role==='hq'?'HQ':projCodeOnly(p.projectId)||projCode(p.projectId)||'Site'):'';
const msgWho=p=>p?p.name+(p.designation?' · '+p.designation:p.role==='site'?' · '+(typeof LG_ROLE!=='undefined'&&LG_ROLE[p.siteRole||'']?LG_ROLE[p.siteRole||''][1]:'Site'):''):'';

const msgProjLabel=p=>p?(p.code||'')+(p.name?' · '+p.name:''):'';
// one row for each person and each project he has charge of (an HQ login without sites: one row)
function msgRows(){const out=[];for(const p of (ui.people||[]).filter(x=>x.id!==ui.uid)){const ps=p.projects||[];if(ps.length) for(const j of ps) out.push({p,j,k:p.id+'|'+j.id});else out.push({p,j:null,k:p.id+'|'})}return out}
const msgRole=p=>p.designation||(p.role==='site'?(typeof LG_ROLE!=='undefined'&&LG_ROLE[p.siteRole||'']?LG_ROLE[p.siteRole||''][1]:'Site'):'HQ');
const msgProjFor=(m,uid)=>((m.toProj||{})[uid]||[]).map(id=>(m.projNames||{})[id]||projLabel(id)).filter(Boolean);
const msgPref=()=>S.msgacks.find(a=>a.id==='pref~'+ui.uid)||{};
const msgMyName=()=>{const p=msgPref();return (p.name&&p.name.trim())||((ui.me&&ui.me.name)||'')+(ui.me&&ui.me.designation?' · '+ui.me.designation:'')};
const msgAck=(m,uid)=>S.msgacks.find(a=>a.id===m.id+'~'+(uid||ui.uid));
const msgForMe=m=>m.from!==ui.uid&&!m.recalled&&(m.all||(m.to||[]).includes(ui.uid));
const msgGone=m=>!!(msgAck(m)||{}).deleted;
const msgInbox=()=>S.msgs.filter(m=>msgForMe(m)&&!msgGone(m)).sort((a,b)=>(b.at||0)-(a.at||0));
const msgOpen=()=>msgInbox().filter(m=>!(msgAck(m)||{}).done);
const msgSent=()=>S.msgs.filter(m=>m.from===ui.uid&&!msgGone(m)).sort((a,b)=>(b.at||0)-(a.at||0));
const msgToText=m=>{if(m.all) return 'Everyone';const t=m.to||[];if(t.includes(ui.uid)) return t.length===1?'You':'You and '+(t.length-1)+' other'+(t.length===2?'':'s');
  const n=t.map(id=>{const nm=(msgPerson(id)||{}).name;const pj=((m.toProj||{})[id]||[]).map(x=>String((m.projNames||{})[x]||'').split(' · ')[0]).filter(Boolean);return nm?nm+(pj.length?' ('+pj.join(', ')+')':''):''}).filter(Boolean);return n.length?(n.slice(0,3).join(', ')+(n.length>3?' +'+(n.length-3):'')):t.length+' people'};
const msgFileIcon=f=>/\.pdf$/i.test(f.id)?'doc':/\.(xlsx)$/i.test(f.id)?'grid':/\.(docx)$/i.test(f.id)?'doc':'img';

/* ---------- the sticky notes over the screen ---------- */
ui.noteSeen=ui.noteSeen||{};
function msgNoteHtml(m,i){const [,bg,edge]=msgCol(m.color);const rot=[-2.2,1.6,-1,2.4,-1.8][i%5];const fresh=!ui.noteSeen[m.id];ui.noteSeen[m.id]=1;
  return `<article class="snote${fresh?' snote-in':''}${m.urgent?' snote-urgent':''}" style="--bg:${bg};--edge:${edge};--rot:${rot}deg;--i:${i};zoom:${msgZoom(m.size)};${m.subjectColor?'--subj:'+m.subjectColor+';':''}${m.textColor?'--txt:'+m.textColor+';':''}" aria-label="Note from ${esc(m.fromName)}">
    <span class="snote-tape" aria-hidden="true"></span>${m.urgent?'<span class="snote-pin" title="Urgent" aria-hidden="true"></span>':''}
    <header><span class="snote-from"><small>From</small><b>${esc(m.fromName||'')}</b></span><span class="snote-time" title="${esc(fdt(m.at))}">${esc(timeAgo(m.at))}</span></header>
    <div class="snote-to">${m.urgent?'<b class="snote-u">URGENT</b> · ':''}To ${esc(msgToText(m))}${msgProjFor(m,ui.uid).length?`<span class="snote-proj">${icon('pin','xs')} For ${esc(msgProjFor(m,ui.uid).join(', '))}</span>`:''}</div>
    ${m.subject?`<h4>${esc(m.subject)}</h4>`:''}
    <div class="snote-body">${esc(m.text||'')}</div>
    ${(m.files||[]).length?`<div class="snote-files">${m.files.map(f=>`<a href="/files/${esc(f.id)}" target="_blank" rel="noopener" ${/\.(xlsx|docx)$/i.test(f.id)?`download="${esc(f.name||f.id)}"`:''}>${icon(msgFileIcon(f),'xs')}<span>${esc(f.name||'Attachment')}</span></a>`).join('')}</div>`:''}
    <footer><button type="button" class="snote-btn" data-act="msgReply" data-id="${esc(m.id)}">${icon('send','xs')} Reply</button><button type="button" class="snote-btn done" data-act="msgDone" data-id="${esc(m.id)}">${icon('check','xs')} Done</button></footer>
  </article>`}
function msgLayer(){if(!ui.me||!ui.loaded||!ui.loaded.data||['login','setup','fatal','loading'].includes(ui.view)) return '';
  const open=msgOpen();if(!open.length) return '';
  if(ui.notesHidden) return `<button type="button" class="snote-pill" data-act="msgShowNotes">${icon('chat','xs')} ${open.length} note${open.length===1?'':'s'}</button>`;
  const show=open.slice(0,3);
  return `<div class="snote-stack">${show.map(msgNoteHtml).join('')}
    <div class="snote-bar">${open.length>3?`<button type="button" class="snote-more" data-act="go" data-v="msgs">+${open.length-3} more</button>`:''}<button type="button" class="snote-more" data-act="msgHideNotes" title="Hide the notes for now">Hide</button></div></div>`}
{const prev=render;render=function(){prev.apply(this,arguments);let el=document.getElementById('notes-layer');if(!el){el=document.createElement('div');el.id='notes-layer';document.body.appendChild(el)}
  const h=msgLayer();if(el._h!==h){el.innerHTML=h;el._h=h}
  if(ui.me&&!ui.people&&!ui.peopleTried&&ui.loaded&&ui.loaded.data) msgLoadPeople()}}
// a chime when a new note arrives (not on the first load)
{let known=null;const prev=derive;derive=function(){prev.apply(this,arguments);if(!ui.me||!ui.loaded||!ui.loaded.data) return;const ids=msgOpen().map(m=>m.id);
  if(known){const nw=ids.filter(i=>!known.has(i));if(nw.length){ui.notesHidden=false;try{const a=new (window.AudioContext||window.webkitAudioContext)();const o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.setValueAtTime(880,a.currentTime);o.frequency.exponentialRampToValueAtTime(1320,a.currentTime+.12);g.gain.setValueAtTime(.06,a.currentTime);g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+.5);o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.5)}catch(e){}}}
  known=new Set(ids)}}

A.msgDone=async d=>{const m=S.msgs.find(x=>x.id===d.id);if(!m) return;await run(()=>setDoc('msgacks',m.id+'~'+ui.uid,{msgId:m.id,at:Date.now(),done:true}));};
A.msgUndone=async d=>{const m=S.msgs.find(x=>x.id===d.id);if(!m) return;await run(()=>setDoc('msgacks',m.id+'~'+ui.uid,{msgId:m.id,at:Date.now(),done:false}))};
A.msgHideNotes=()=>{ui.notesHidden=true;render()};
A.msgShowNotes=()=>{ui.notesHidden=false;render()};
A.msgReply=d=>{const m=S.msgs.find(x=>x.id===d.id);if(!m) return;const fp=((m.toProj||{})[ui.uid]||[])[0];const sp=fp&&((msgPerson(m.from)||{}).projects||[]).some(j=>j.id===fp)?fp:'';A.msgNew({to:m.from,re:m.id,proj:sp})};
A.msgRecall=d=>{const m=S.msgs.find(x=>x.id===d.id);if(!m) return;confirmBox({title:'Take back this message?',body:'It disappears from everyone’s screen. People who already saw it may remember it.',yes:'Take back',danger:true,onYes:async()=>{await run(()=>updDoc('msgs',m.id,{recalled:true}));closeModal()}})};

/* ---------- writing a note ---------- */
A.msgNew=d=>{d=d||{};msgLoadPeople(true);const re=d.re?S.msgs.find(x=>x.id===d.re):null;
  openModal({type:'msgNew',d:{to:d.to?[d.to]:[],toProj:d.to&&d.proj?{[d.to]:[d.proj]}:{},all:!!d.all,q:'',subject:re&&re.subject?('Re: '+re.subject.replace(/^Re:\s*/i,'')):'',text:'',color:msgPref().color||'sun',subjectColor:msgPref().subjectColor||'#2b2620',textColor:msgPref().textColor||'#2b2620',size:msgPref().size||'l',urgent:false,files:[],replyTo:re?re.id:''},re})};
function msgGroups(){const ps=(ui.people||[]).filter(p=>p.id!==ui.uid);const g=[['hq','All HQ',ps.filter(p=>p.role==='hq'),'']];
  const sites=new Map();for(const p of ps) for(const j of p.projects||[]) if(!sites.has(j.id)) sites.set(j.id,j);
  for(const [id,j] of sites) g.push(['p:'+id,'Everyone at '+(j.code||'site'),ps.filter(p=>(p.projects||[]).some(x=>x.id===id)),id]);
  return g.filter(x=>x[2].length)}
function msgModal(m,busy){const d=m.d;const ps=(ui.people||[]).filter(p=>p.id!==ui.uid);const q=norm(d.q||'');
  const rows=msgRows();const ws=q.split(/\s+/).filter(Boolean);const shown=rows.filter(r=>ws.every(w=>norm(r.p.name+' '+msgRole(r.p)+' '+(r.j?msgProjLabel(r.j):'HQ head office')).includes(w)));
  const chosen=rows.filter(r=>msgHas(d,r.k)&&(r.j||!(d.toProj[r.p.id]||[]).length));const n=d.all?ps.length:d.to.length;
  const hl=t=>{let h=esc(t);for(const w of ws) h=h.replace(new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig'),'<mark>$1</mark>');return h};const [,bg,edge]=msgCol(d.color);
  const grp=msgGroups().map(([k,l,list,gp])=>{const on=list.every(p=>msgHas(d,p.id+'|'+gp));return `<button type="button" class="chip-t ${on?'on':''}" data-act="msgGrp" data-g="${esc(k)}" ${d.all?'disabled':''}>${on?icon('check','xs'):''}${esc(l)} <small>${list.length}</small></button>`}).join('');
  return wrap(m.re?'Reply to '+esc(m.re.fromName):'New note',`
   <div class="msg-grid"><div class="msg-left">
    <div class="f"><label>To</label>
     <div class="row tight wrap"><button type="button" class="chip-t ${d.all?'on':''}" data-act="msgAll">${d.all?icon('check','xs'):''}${icon('user','xs')} Everyone <small>${ps.length}</small></button>${grp}</div>
     ${d.all?`<p class="small muted">Goes to every login, at HQ and at all sites.</p>`:`
     ${chosen.length?`<div class="row tight wrap msg-chosen">${chosen.map(r=>`<span class="msg-chip"><b>${esc(r.p.name)}</b>${r.j?` · ${esc(r.j.code||'')}`:''}<small>${esc(msgRole(r.p))}</small><button type="button" data-act="msgRm" data-k="${esc(r.k)}" aria-label="Remove ${esc(r.p.name)}">${icon('x','xs')}</button></span>`).join('')}</div>`:''}
     <div class="search-inp">${icon('search')}<input class="inp" id="f-modal-d-q" placeholder="Type a name, project or designation" autocomplete="off" data-bind="modal.d.q" data-rerender="1" value="${esc(d.q||'')}"></div>
     <div class="msg-people" data-keep-scroll="msgp">${ui.people?shown.map(r=>{const on=msgHas(d,r.k);return `<label class="msg-p ${on?'on':''}"><input type="checkbox" data-act-change="msgPick" data-k="${esc(r.k)}" ${on?'checked':''}><span class="av">${esc((r.p.name||'?').trim().charAt(0).toUpperCase())}</span><span class="grow"><b>${hl(r.p.name)}</b><small>${hl(msgRole(r.p))}</small></span><span class="msg-proj">${r.j?`<b>${hl(r.j.code||'')}</b><small>${hl(r.j.name||'')}</small>`:'<b>HQ</b><small>Head office</small>'}</span></label>`}).join('')||'<p class="small muted" style="padding:10px">Nobody matches “'+esc(d.q)+'”.</p>':'<p class="small muted" style="padding:10px">Loading people…</p>'}</div>`}
     <small class="muted">${n?`<b>${n}</b> ${n===1?'person':'people'} will get this note`:'Choose one or more people, a group, or Everyone'}</small></div>
   </div><div class="msg-right">
    ${field('Subject (optional)','modal.d.subject',d.subject,`maxlength="80" placeholder="e.g. Cement rates from Monday" style="color:${d.subjectColor};font-family:Cambria,Georgia,serif;font-weight:700;font-style:italic"`)}
    <div class="f"><label for="f-modal-d-text">Message</label><textarea class="inp msg-note-ta" id="f-modal-d-text" data-bind="modal.d.text" rows="6" maxlength="4000" placeholder="Write your instruction or request…" style="background:${bg};border-color:${edge};font-size:16px;color:${d.textColor}">${esc(d.text||'')}</textarea></div>
    <div class="f"><label>Colour of the note</label><div class="row tight">${MSG_COLORS.map(([k,b,e])=>`<button type="button" class="msg-sw ${d.color===k?'on':''}" style="background:${b};border-color:${e}" data-act="msgColor" data-c="${k}" aria-label="${k}"></button>`).join('')}
      <label class="chk" style="margin-left:auto"><input type="checkbox" data-bind="modal.d.urgent" ${d.urgent?'checked':''} data-rerender="1"> <b class="t-red">Urgent</b></label></div></div>
    <div class="fields two msg-look"><div class="f"><label>Subject colour</label>${msgInkSel('msgSubjInk',d.subjectColor)}</div><div class="f"><label>Message colour</label>${msgInkSel('msgTextInk',d.textColor)}</div>
     <div class="f full"><label>Size of the note</label>${seg('msgsz',MSG_SIZES.map(([k,l])=>[k,l]),d.size,'msgSize')}</div></div>
    <div class="f"><label>Attachments <span class="muted small">— photos, PDF, Excel or Word, up to 12 MB each</span></label>
     <div class="row tight wrap">${d.files.map((f,i)=>`<span class="chip">${icon(msgFileIcon(f),'xs')} ${esc(f.name)} <button type="button" class="linkish" data-act="msgRmFile" data-i="${i}" aria-label="Remove">${icon('x','xs')}</button></span>`).join('')}
      <label class="btn sm" for="f-msgfile">${icon('ul')} ${ui.msgUp?'Uploading…':'Attach files'}</label><input type="file" id="f-msgfile" multiple hidden accept="image/*,.pdf,.xlsx,.docx" data-act-change="msgFiles"></div></div>
    <p class="small muted">Signed as <b>${esc(msgMyName())}</b> · <button type="button" class="linkish" data-act="go" data-v="msgs">change</button></p>
   </div></div>`,
   `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="msgSend" ${busy} ${ui.msgUp?'disabled':''}>${icon('send')} Send note${n>1?' to '+n:''}</button>`,'wide')}
{const prev=v6Modal;v6Modal=(m,busy)=>m.type==='msgNew'?msgModal(m,busy):prev(m,busy)}
CH.msgPick=el=>{const d=ui.modal.d;msgSet(d,el.dataset.k,el.checked);render()};
A.msgAll=()=>{const d=ui.modal.d;d.all=!d.all;render()};
A.msgGrp=x=>{const d=ui.modal.d;const g=msgGroups().find(y=>y[0]===x.g);if(!g) return;const pid=g[3];const keys=g[2].map(p=>p.id+'|'+pid);const on=keys.every(k=>msgHas(d,k));for(const k of keys) msgSet(d,k,!on);render()};
// a receiver for a project: key "uid|projectId" ("uid|" = no project)
function msgHas(d,k){const [u,p]=k.split('|');return d.to.includes(u)&&(!p||(d.toProj[u]||[]).includes(p))}
function msgSet(d,k,on){const [u,p]=k.split('|');let l=d.toProj[u]||[];
  if(on){if(!d.to.includes(u)) d.to.push(u);if(p&&!l.includes(p)) l=l.concat(p)}
  else{l=l.filter(x=>x!==p);if(!p||!l.length) d.to=d.to.filter(x=>x!==u)}
  if(l.length) d.toProj[u]=l;else delete d.toProj[u]}
A.msgRm=x=>{msgSet(ui.modal.d,x.k,false);render()};
A.msgColor=x=>{ui.modal.d.color=x.c;render()};
A.msgSubjInk=x=>{ui.modal.d.subjectColor=x.c;render()};A.msgTextInk=x=>{ui.modal.d.textColor=x.c;render()};A.msgSize=x=>{ui.modal.d.size=x.val;render()};
A.msgRmFile=x=>{ui.modal.d.files.splice(+x.i,1);render()};
CH.msgFiles=async el=>{const fs=[...(el.files||[])];el.value='';if(!fs.length) return;const d=ui.modal.d;if(d.files.length+fs.length>8) return toast('Attach 8 files at most.','err');
  ui.msgUp=true;render();
  try{for(const f of fs){if(f.size>12*1048576) throw {message:f.name+' is larger than 12 MB.'};let id;
      if(/^image\//.test(f.type)||/\.pdf$/i.test(f.name)) id=await uploadFile(f,{max:2000});
      else if(/\.(xlsx|docx)$/i.test(f.name)){const r=await fetch('/api/upload?name='+encodeURIComponent(f.name),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream'},body:f});const j=await r.json().catch(()=>({}));if(!r.ok) throw {message:j.error||'Upload failed.'};id=j.id}
      else throw {message:f.name+': only photos, PDF, Excel (.xlsx) and Word (.docx) can be attached.'};
      if(ui.modal&&ui.modal.type==='msgNew') ui.modal.d.files.push({id,name:f.name.slice(0,80)})}}
  catch(e){toast(e.message||'Upload failed.','err')}
  ui.msgUp=false;render()};
A.msgSend=async()=>{const m=ui.modal;const d=m.d;const text=String(d.text||'').trim();
  if(!d.all&&!d.to.length) return toast('Choose who gets the note.','err');if(!text&&!d.files.length) return toast('Write the message.','err');
  const n=d.all?'everyone':d.to.length+(d.to.length===1?' person':' people');
  const ok=await run(()=>setDoc('msgs',newId(),{text,subject:String(d.subject||'').trim().slice(0,80),to:d.all?[]:d.to,toProj:d.all?{}:d.toProj,projNames:Object.fromEntries(msgRows().filter(r=>r.j).map(r=>[r.j.id,msgProjLabel(r.j)])),all:!!d.all,files:d.files,color:d.color,subjectColor:d.subjectColor,textColor:d.textColor,size:d.size,urgent:!!d.urgent,fromName:msgMyName(),replyTo:d.replyTo||'',at:Date.now()}));
  if(ok!==false){closeModal();toast('Note sent to '+n)}};

/* ---------- the Messages page ---------- */
Object.assign(TITLES,{msgs:['Messages','Notes to and from your colleagues — they appear on screen as sticky notes']});
HQ_VIEWS.push('msgs');SITE_VIEWS.push('msgs');
{const prev=view;view=function(){if(ui.view==='msgs') return vMsgs();return prev()}}
{const prev=navItems;navItems=function(){const n=prev();const b=msgOpen().length;const it={v:'msgs',l:'Messages',i:'chat',b};
  if(ui.role==='hq'){const i=n.findIndex(x=>x.v==='dashboard');n.splice(i>=0?i+1:1,0,it)}else{const i=n.findIndex(x=>x.v==='s_home');n.splice(i>=0?i+1:1,0,it)}return n}}

function msgCard(m,sent){const [,bg,edge]=msgCol(m.color);const ack=msgAck(m);const done=!sent&&ack&&ack.done;
  const acks=sent?S.msgacks.filter(a=>a.msgId===m.id&&a.done):[];const total=m.all?Math.max((ui.people||[]).length-1,0):(m.to||[]).length;
  return `<div class="msg-card ${done?'is-done':''} ${m.recalled?'is-recalled':''}" style="--bg:${bg};--edge:${edge};${m.subjectColor?'--subj:'+m.subjectColor+';':''}${m.textColor?'--txt:'+m.textColor+';':''}">
    <div class="row tight"><b>${sent?'To '+esc(msgToText(m)):'From '+esc(m.fromName)}</b>${m.urgent?'<span class="chip red">Urgent</span>':''}${m.recalled?'<span class="chip plain">Taken back</span>':''}<span class="spacer"></span><small class="muted" title="${esc(fdt(m.at))}">${esc(fdt(m.at))}</small></div>
    ${!sent&&msgProjFor(m,ui.uid).length?`<div class="small"><b>${icon('pin','xs')} For ${esc(msgProjFor(m,ui.uid).join(', '))}</b></div>`:''}
    ${m.subject?`<h4>${esc(m.subject)}</h4>`:''}<div class="msg-text">${esc(m.text||'')}</div>
    ${(m.files||[]).length?`<div class="snote-files">${m.files.map(f=>`<a href="/files/${esc(f.id)}" target="_blank" rel="noopener" ${/\.(xlsx|docx)$/i.test(f.id)?`download="${esc(f.name||f.id)}"`:''}>${icon(msgFileIcon(f),'xs')}<span>${esc(f.name||'Attachment')}</span></a>`).join('')}</div>`:''}
    <div class="row tight msg-foot">${sent?`<small class="muted">${icon('check','xs')} Done by ${acks.length}${total?' of '+total:''}${acks.length?': '+esc(acks.slice(0,6).map(a=>a.uname).join(', '))+(acks.length>6?'…':''):''}</small><span class="spacer"></span>${m.recalled?'':`<button class="btn sm ghost" data-act="msgRecall" data-id="${esc(m.id)}">Take back</button>`}<button class="btn sm ghost" data-act="msgDel" data-id="${esc(m.id)}" title="Delete from my list" aria-label="Delete">${icon('trash','xs')}</button>`
      :`${done?`<small class="muted">${icon('check','xs')} Done ${esc(timeAgo(ack.at))}</small>`:'<small class="t-amber">On your screen</small>'}<span class="spacer"></span><button class="btn sm" data-act="msgReply" data-id="${esc(m.id)}">${icon('send','xs')} Reply</button>${done?`<button class="btn sm ghost" data-act="msgUndone" data-id="${esc(m.id)}">Show again</button>`:`<button class="btn sm primary" data-act="msgDone" data-id="${esc(m.id)}">${icon('check','xs')} Done</button>`}<button class="btn sm ghost" data-act="msgDel" data-id="${esc(m.id)}" title="Delete from my list" aria-label="Delete">${icon('trash','xs')}</button>`}</div></div>`}
function vMsgs(){const tab=ui.f.msgt||'in';const inb=msgInbox(),snt=msgSent();const list=tab==='in'?inb:snt;const p=msgPref();
  return `<section class="card"><div class="card-h"><h2>${icon('chat')} Messages</h2>${seg('msgt',[['in','Received ('+inb.length+')'],['out','Sent ('+snt.length+')']],tab)}<div class="acts">${list.length?`<button class="btn" data-act="msgDelAll">${icon('trash')} ${tab==='in'&&list.some(m=>(msgAck(m)||{}).done)?'Delete done':'Delete all'}</button>`:''}<button class="btn primary" data-act="msgNew">${icon('plus')} New note</button>${ui.notesHidden&&msgOpen().length?`<button class="btn" data-act="msgShowNotes">Show notes on screen</button>`:''}</div></div>
    <div class="card-b">${list.length?`<div class="msg-list">${list.map(m=>msgCard(m,tab==='out')).join('')}</div>`:emptyBox(ART.x('clip','e-art'),tab==='in'?'No notes for you yet':'You have not sent a note yet','Notes appear on the receiver’s screen as sticky notes until he presses Done. Send one to a person, a group, a site or everyone.',`<button class="btn primary" data-act="msgNew">${icon('plus')} New note</button>`)}</div></section>
   <section class="card"><div class="card-h"><h2>${icon('gear')} My note settings</h2></div><div class="card-b"><div class="fields two">
     ${field('Name on my notes','f.msgName',ui.f.msgName!=null?ui.f.msgName:(p.name||''),`maxlength="60" placeholder="${esc(((ui.me&&ui.me.name)||'')+(ui.me&&ui.me.designation?' · '+ui.me.designation:''))}"`)}
     <div class="f"><label>My usual note colour</label><div class="row tight">${MSG_COLORS.map(([k,b,e])=>`<button type="button" class="msg-sw ${(ui.f.msgColor||p.color||'sun')===k?'on':''}" style="background:${b};border-color:${e}" data-act="msgPrefColor" data-c="${k}" aria-label="${k}"></button>`).join('')}</div></div></div>
     <div class="fields two"><div class="f"><label>My usual subject colour</label>${msgInkSel('msgPrefSubj',ui.f.msgSubj||p.subjectColor||'#2b2620')}</div><div class="f"><label>My usual message colour</label>${msgInkSel('msgPrefText',ui.f.msgText||p.textColor||'#2b2620')}</div>
       <div class="f full"><label>My usual note size</label>${seg('msgpsz',MSG_SIZES.map(([k,l])=>[k,l]),ui.f.msgSz||p.size||'l','msgPrefSize')}</div></div>
     <div class="row"><small class="muted">Receivers see this name as “From …” on your notes. Leave it empty to use your login name${ui.me&&ui.me.designation?' and designation':''}.</small><span class="spacer"></span><button class="btn primary sm" data-act="msgPrefSave">${icon('check')} Save</button></div></div></section>`}
A.msgPrefColor=x=>{ui.f.msgColor=x.c;render()};A.msgPrefSubj=x=>{ui.f.msgSubj=x.c;render()};A.msgPrefText=x=>{ui.f.msgText=x.c;render()};A.msgPrefSize=x=>{ui.f.msgSz=x.val;render()};
A.msgPrefSave=async()=>{const p=msgPref();const name=String(ui.f.msgName!=null?ui.f.msgName:(p.name||'')).trim();
  if(await run(()=>setDoc('msgacks','pref~'+ui.uid,{name,color:ui.f.msgColor||p.color||'sun',subjectColor:ui.f.msgSubj||p.subjectColor||'',textColor:ui.f.msgText||p.textColor||'',size:ui.f.msgSz||p.size||'l',at:Date.now()}))!==false) toast('Saved — your notes are signed “'+(name||msgMyName())+'”')};

/* ---------- looks ---------- */
document.head.insertAdjacentHTML('beforeend',`<style>
#notes-layer{position:fixed;right:4px;bottom:4px;z-index:55;pointer-events:none}
#notes-layer>*{pointer-events:auto}
.snote-stack{display:flex;flex-direction:column-reverse;align-items:flex-end;gap:21px;overflow-y:auto;overflow-x:hidden;padding:24px 18px 16px 24px;pointer-events:none;max-height:calc(100vh - 40px)}
.snote{position:relative;flex:none;width:435px;max-width:calc(100vw - 56px);background:linear-gradient(180deg,var(--bg) 0%,var(--bg) 88%,color-mix(in srgb,var(--bg) 85%,#000) 100%);color:#2b2620;border-radius:4px 4px 27px 4px;padding:27px 24px 15px;
  box-shadow:0 1px 1px rgba(0,0,0,.08),0 10px 22px -6px rgba(60,40,0,.35),inset 0 -14px 18px -16px rgba(0,0,0,.25);transform:rotate(var(--rot));transition:transform .2s ease,box-shadow .2s ease;font-family:inherit}
.snote:hover{transform:rotate(0) translateY(-3px) scale(1.02);box-shadow:0 2px 2px rgba(0,0,0,.08),0 18px 30px -8px rgba(60,40,0,.4)}
.snote-in{animation:snoteIn .55s cubic-bezier(.2,1.4,.4,1) both;animation-delay:calc(var(--i)*90ms)}
@keyframes snoteIn{from{opacity:0;transform:translateY(40px) rotate(calc(var(--rot) + 8deg)) scale(.85)}to{opacity:1;transform:rotate(var(--rot))}}
.snote-tape{position:absolute;top:-14px;left:50%;width:138px;height:32px;transform:translateX(-50%) rotate(-3deg);background:rgba(255,255,255,.55);border:1px solid rgba(0,0,0,.05);box-shadow:0 1px 2px rgba(0,0,0,.1);backdrop-filter:blur(1px)}
.snote-pin{position:absolute;top:-12px;right:21px;width:27px;height:27px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#ff8a8a,#d11 60%,#900);box-shadow:0 3px 4px rgba(0,0,0,.35)}
.snote-urgent{outline:2px solid rgba(210,20,20,.35);outline-offset:-2px}
.snote header{display:flex;align-items:flex-start;gap:8px}
.snote-from{display:flex;flex-direction:column;line-height:1.15;flex:1;min-width:0}
.snote-from small{font-size:15px;letter-spacing:.08em;text-transform:uppercase;opacity:.6}
.snote-from b{font-size:22px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.snote-time{font-size:16px;opacity:.65;white-space:nowrap}
.snote-to{font-size:16px;opacity:.7;margin:3px 0 9px;border-bottom:1px dashed color-mix(in srgb,var(--edge) 70%,transparent);padding-bottom:9px}
.snote-u{color:#c11;letter-spacing:.06em}
.snote h4{margin:3px 0 6px;font-size:22px;color:var(--subj,inherit)}
.snote-proj{display:flex;align-items:center;gap:5px;margin-top:5px;font-weight:700;color:#3d3426}
.snote-body,.snote h4,.snote-from b,.msg-text,.msg-card h4,.msg-note-ta{font-family:Cambria,"Cambria Math",Caladea,Georgia,"Times New Roman",serif!important;font-weight:700!important;font-style:italic!important}
.snote-body{color:var(--txt,inherit);font-size:24px;line-height:1.4;white-space:pre-wrap;word-wrap:break-word;max-height:285px;overflow:auto}
.snote-files{display:flex;flex-wrap:wrap;gap:9px;margin-top:12px}
.snote-files a{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:5px 12px;border-radius:999px;background:rgba(255,255,255,.6);border:1px solid color-mix(in srgb,var(--edge,#ccc) 60%,transparent);color:#2b2620;font-size:18px;text-decoration:none}
.snote-files a span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:285px}
.snote footer{display:flex;justify-content:flex-end;gap:9px;margin-top:15px}
.snote-btn{display:inline-flex;align-items:center;gap:4px;border:0;border-radius:999px;padding:8px 17px;font:inherit;font-size:18px;font-weight:600;cursor:pointer;background:rgba(255,255,255,.55);color:#2b2620}
.snote-btn:hover{background:rgba(255,255,255,.85)}
.snote-btn.done{background:#2b2620;color:#fff}
.snote-btn.done:hover{background:#000}
.snote-bar{display:flex;gap:8px}
.snote-more,.snote-pill{border:0;border-radius:999px;padding:6px 12px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;background:#2b2620;color:#fff;box-shadow:0 6px 14px -4px rgba(0,0,0,.4)}
.snote-pill{display:inline-flex;align-items:center;gap:6px;background:#f5d64e;color:#2b2620;animation:snoteIn .4s both}
.msg-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}
@media (max-width:820px){.msg-grid{grid-template-columns:1fr}}
.msg-people{max-height:300px;overflow:auto;border:1px solid var(--line,#e3e6ea);border-radius:10px;margin-top:8px}
.msg-p{display:flex;align-items:center;gap:10px;padding:7px 10px;cursor:pointer;border-bottom:1px solid var(--line,#eef0f2)}
.msg-p:last-child{border-bottom:0}
.msg-p.on{background:color-mix(in srgb,var(--accent,#1f6fd1) 9%,transparent)}
.msg-p b{display:block;font-size:13px}.msg-p small{display:block;font-size:11px;opacity:.7}
.msg-p mark{background:#ffe27a;color:inherit;border-radius:2px;padding:0 1px}
.msg-proj{display:flex;flex-direction:column;align-items:flex-end;text-align:right;min-width:110px;max-width:45%}
.msg-proj b{font-size:12px}.msg-proj small{font-size:11px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.msg-chosen{margin-bottom:8px}
.msg-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 6px 4px 10px;border-radius:999px;background:var(--accent,#1f6fd1);color:#fff;font-size:12px}
.msg-chip small{opacity:.8}.msg-chip button{border:0;background:rgba(255,255,255,.25);color:#fff;border-radius:50%;width:18px;height:18px;display:grid;place-items:center;cursor:pointer;padding:0}
.msg-p .av{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:12px;background:#fff1a8;color:#5a4a00;flex:none}
.chip-t{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line,#d8dce1);background:transparent;border-radius:999px;padding:5px 11px;font:inherit;font-size:12px;cursor:pointer}
.chip-t.on{background:var(--accent,#1f6fd1);border-color:var(--accent,#1f6fd1);color:#fff}
.chip-t small{opacity:.7}.chip-t:disabled{opacity:.45;cursor:default}
.msg-sw{width:28px;height:28px;border-radius:7px;border:2px solid;cursor:pointer;transform:rotate(-4deg)}
.msg-sw.on{outline:3px solid var(--accent,#1f6fd1);outline-offset:2px;transform:rotate(0)}
.msg-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
.msg-card{background:var(--bg);border-left:5px solid var(--edge);border-radius:6px 6px 16px 6px;padding:12px 14px;color:#2b2620;box-shadow:0 6px 14px -8px rgba(60,40,0,.35)}
.msg-card h4{margin:6px 0 2px;color:var(--subj,inherit)}.msg-card .muted{color:#5c554b}
.msg-text{white-space:pre-wrap;margin:6px 0;font-size:14px;color:var(--txt,inherit)}
.msg-card.is-done{opacity:.6}.msg-card.is-recalled{opacity:.5;text-decoration:line-through}
.msg-foot{margin-top:8px}

.snote .ico,.snote svg{width:1.1em;height:1.1em}
.snote,.snote-bar>*{pointer-events:auto}

.msg-ink{width:30px;height:30px;border-radius:50%;border:2px solid transparent;background:#fff;color:var(--ink);font-family:Cambria,Georgia,serif;font-weight:700;font-style:italic;font-size:17px;cursor:pointer;box-shadow:0 0 0 1px var(--line,#d8dce1)}
.msg-ink.on{border-color:var(--ink);box-shadow:0 0 0 3px color-mix(in srgb,var(--ink) 25%,transparent)}
.msg-look{margin:4px 0}
</style>`);

/* delete messages from my own list (9.57.3) — others keep theirs */
const msgDelOne=m=>setDoc('msgacks',m.id+'~'+ui.uid,{msgId:m.id,at:Date.now(),done:true,deleted:true});
A.msgDel=d=>{const m=S.msgs.find(x=>x.id===d.id);if(!m) return;run(()=>msgDelOne(m),'Message deleted')};
A.msgDelAll=()=>{const tab=ui.f.msgt||'in';let l=tab==='in'?msgInbox():msgSent();const onlyDone=tab==='in'&&l.some(m=>(msgAck(m)||{}).done);if(onlyDone) l=l.filter(m=>(msgAck(m)||{}).done);
  confirmBox({title:`Delete ${l.length} message${l.length>1?'s':''}?`,body:`<p>${onlyDone?'The messages you have marked Done':'All '+(tab==='in'?'received':'sent')+' messages'} leave your list. Other people keep their copies.</p>`,yes:'Delete',danger:true,
    onYes:async()=>{if(await run(async()=>{for(const m of l) await msgDelOne(m)},l.length+' deleted')) closeModal()}})};
