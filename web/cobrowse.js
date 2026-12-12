/* Live help (9.32.0) — the administrator sees a user's screen live, to teach the software, and
   (if the user allows) works on it: clicks, types, scrolls; can also point and send notes.
   The user is always asked first, sees a red bar while shared and can stop at any time.
   What is shared is this program's page only (not the computer's screen). Server: cobrowse.go. */

IC.eye=IC.eye||'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
const CB_TAB=Math.random().toString(36).slice(2,10)+Date.now().toString(36);
const cb={live:null,asked:null,last:'',lastScroll:'',timer:null,busy:false,ptrT:0};

/* ---------- element paths (same on both sides) ---------- */
function cbPath(el,root){const p=[];while(el&&el!==root&&el.parentElement){p.unshift([].indexOf.call(el.parentElement.children,el));el=el.parentElement}return el===root?p:null}
function cbAt(path,root){let el=root;for(const i of path||[]){el=el&&el.children[i];if(!el) return null}return el}

/* ---------- user side ---------- */
function cbSnapshot(){const body=document.body;const clone=body.cloneNode(true);
  const o=body.querySelectorAll('input,textarea,select'),c=clone.querySelectorAll('input,textarea,select');
  for(let i=0;i<o.length&&i<c.length;i++){const a=o[i],b=c[i];if(a.tagName==='TEXTAREA') b.textContent=a.value;else if(a.tagName==='SELECT'){[...b.options].forEach((op,j)=>{if(a.options[j]&&a.options[j].selected) op.setAttribute('selected','');else op.removeAttribute('selected')})}
    else if(a.type==='checkbox'||a.type==='radio'){a.checked?b.setAttribute('checked',''):b.removeAttribute('checked')}else if(a.type!=='password'&&a.type!=='file') b.setAttribute('value',a.value);else b.setAttribute('value','')}
  // keep the positions of every element; blank out scripts and the sharing bar
  clone.querySelectorAll('script,.cb-ui').forEach(e=>{const t=document.createElement('template');e.replaceWith(t)});
  const f=document.activeElement&&document.activeElement!==body?cbPath(document.activeElement,body):null;
  const scrolls=[];document.querySelectorAll('main,.main,.content,.modal,.modal *,.tw,aside,nav').forEach(e=>{if(e.scrollTop>0||e.scrollLeft>0){const p=cbPath(e,body);if(p) scrolls.push([p,e.scrollTop,e.scrollLeft])}});
  return {html:clone.innerHTML,cls:body.className,w:innerWidth,h:innerHeight,sx:scrollX,sy:scrollY,scrolls,focus:f,title:(TITLES[ui.view]||[ui.view])[0]}}
async function cbSend(){if(!cb.live||cb.busy) return;const s=cbSnapshot();const sc=JSON.stringify([s.sx,s.sy,s.scrolls,s.w,s.h,s.focus]);
  if(s.html===cb.last&&sc===cb.lastScroll) return;cb.busy=true;
  try{await api('/api/cb/frame',{id:cb.live.id,tab:CB_TAB,frame:s});cb.last=s.html;cb.lastScroll=sc}catch(e){if(/stopped/i.test(e.message||'')) cbEnded('Screen sharing has stopped.')}finally{cb.busy=false}}
function cbApply(e){const body=document.body;
  if(e.t==='pointer'){let p=document.getElementById('cb-ptr');if(!p){p=document.createElement('div');p.id='cb-ptr';p.className='cb-ui cb-ptr';p.innerHTML=`<span></span><b>${esc(cb.live.admin)}</b>`;body.appendChild(p)}p.style.left=(e.x*innerWidth)+'px';p.style.top=(e.y*innerHeight)+'px';p.style.display='block';clearTimeout(cb.ptrT);cb.ptrT=setTimeout(()=>p.style.display='none',4000);return}
  if(e.t==='note'){const n=document.createElement('div');n.className='cb-ui cb-note';n.innerHTML=`<b>${icon('chat','xs')} ${esc(cb.live.admin)}</b><p>${esc(e.text)}</p><button class="btn sm" type="button">OK</button>`;n.querySelector('button').onclick=()=>n.remove();body.appendChild(n);setTimeout(()=>n.remove(),30000);return}
  const el=cbAt(e.path,body);if(!el||el.closest('.cb-ui')) return;
  if(e.t==='click'){const t=(el.closest&&el.closest('button,a,label,[data-act],input,select,summary'))||el;t.scrollIntoView({block:'nearest'});if(typeof t.click==='function') t.click();else t.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));cbFlash(t)}
  else if(e.t==='input'){if(el.tagName==='SELECT'||el.tagName==='TEXTAREA'||el.tagName==='INPUT'){el.focus();el.value=e.value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}}
  else if(e.t==='key'){el.focus();el.dispatchEvent(new KeyboardEvent('keydown',{key:e.value,bubbles:true}))}
  else if(e.t==='scroll'){(el===body?window:el).scrollBy(0,e.y)}}
function cbFlash(el){el.classList.add('cb-flash');setTimeout(()=>el.classList.remove('cb-flash'),700)}
function cbBar(){let b=document.getElementById('cb-bar');if(!cb.live){if(b) b.remove();return}
  if(!b){b=document.createElement('div');b.id='cb-bar';b.className='cb-ui cb-bar';document.body.appendChild(b)}
  b.innerHTML=`<span class="cb-dot"></span><span>Your screen is shared with <b>${esc(cb.live.admin)}</b>${cb.live.mode==='guide'?' — he can also work on it':' — view only'}.</span><button class="btn sm" type="button" id="cb-stop">Stop sharing</button>`;
  b.querySelector('#cb-stop').onclick=async()=>{try{await api('/api/cb/end',{id:cb.live.id})}catch(e){}cbEnded('You stopped sharing your screen.')}}
function cbEnded(msg){if(!cb.live) return;cb.live=null;cb.last='';cbBar();const p=document.getElementById('cb-ptr');if(p) p.remove();toast(msg||'Screen sharing ended.')}
function cbAsk(a){if(document.getElementById('cb-ask')) return;const d=document.createElement('div');d.id='cb-ask';d.className='cb-ui cb-ask';
  d.innerHTML=`<div class="cb-ask-box" role="dialog" aria-modal="true" aria-labelledby="cb-ask-h"><h3 id="cb-ask-h">${icon('eye')} Live help</h3><p><b>${esc(a.admin)}</b> (administrator) wants to <b>${a.mode==='guide'?'see your screen and work on it':'see your screen'}</b> to show you how to use the software.</p>
   <p class="small muted">Only this program's page is shown, not the rest of your computer. A red bar stays on while it is shared, and you can stop at any time.</p><div class="cb-ask-b"><button class="btn" type="button" data-a="0">Don't allow</button><button class="btn primary" type="button" data-a="1">Allow</button></div></div>`;
  d.querySelectorAll('button').forEach(b=>b.onclick=async()=>{const allow=b.dataset.a==='1';d.remove();try{await api('/api/cb/answer',{id:a.id,tab:CB_TAB,allow});if(allow){cb.live={id:a.id,admin:a.admin,mode:a.mode};cb.last='';cbBar();cbSend();cbSoon(300)}}catch(e){toast(e.message||'This request has ended.','err')}});
  document.body.appendChild(d)}
let cbT=0,cbRun=false;const cbSoon=ms=>{clearTimeout(cbT);cbT=setTimeout(cbLoop,ms)};
async function cbLoop(){if(cbRun) return;cbRun=true;let wait=4000;try{if(ui.uid&&!ui.preview){const j=await api('/api/cb/poll',{tab:CB_TAB,page:(TITLES[ui.view]||[ui.view||''])[0]||''});
    if(j.ask&&!cb.live) cbAsk(j.ask);else if(!j.ask){const a=document.getElementById('cb-ask');if(a&&!cb.live) a.remove()}
    if(j.live){if(!cb.live&&j.live.state==='live'){cb.live={id:j.live.id,admin:j.live.admin,mode:j.live.mode};cbBar()}
      if(cb.live){if(j.live.state==='ended') cbEnded('Screen sharing ended.');else{for(const e of j.live.events||[]) try{cbApply(e)}catch(x){}if((j.live.events||[]).length) await new Promise(r=>setTimeout(r,120));await cbSend();wait=700}}}
    else if(cb.live) cbEnded('Screen sharing ended.')}}catch(e){}
  cbRun=false;cbSoon(wait)}
cbSoon(2500);

/* ---------- administrator: who is online, and the live viewer ---------- */
Object.assign(TITLES,{livehelp:['Live help','See a user\'s screen live and guide them']});HQ_VIEWS.push('livehelp');Object.assign(VIEW_PERM,{livehelp:['__admin']});
{const prev=view;view=function(){if(ui.role==='hq'&&ui.view==='livehelp'&&isAdm()) return vLiveHelp();return prev()}}
{const prev=navItems;navItems=function(){const n=prev();if(ui.role==='hq'&&isAdm()){let i=n.findIndex(x=>x.v==='logins');if(i<0) i=n.findIndex(x=>x.v==='users');n.splice(i<0?n.length:i+1,0,{v:'livehelp',l:'Live help',i:'eye'})}return n}}
let CBon={list:null,t:0};
async function cbOnline(){try{const j=await api('/api/cb/admin',{op:'online'});CBon.list=j.users||[];CBon.t=Date.now();if(ui.view==='livehelp') render()}catch(e){}}
setInterval(()=>{if(ui.view==='livehelp'&&isAdm()&&!document.hidden&&!cbv.id) cbOnline()},5000);
function vLiveHelp(){if(!CBon.list){cbOnline();return '<p class="muted">Looking for people online…</p>'}
  const q=norm(ui.f.cbq||'');const l=CBon.list.filter(u=>!q||norm([u.name,u.username,u.projectId&&projLabel(u.projectId)].join(' ')).includes(q)).sort((a,b)=>String(a.name).localeCompare(b.name));
  const role=u=>u.role==='hq'?'HQ':({pm:'Project manager',dpm:'Deputy PM',store:'Storekeeper'}[u.siteRole]||'Site engineer')+' · '+projLabel(u.projectId);
  return `<div class="notice info">${icon('eye')}<span>Choose a person who is using the software now. They are asked first and can say no or stop at any time. <b>View</b> shows their screen; <b>View &amp; guide</b> also lets you click and type on it for them. You can point with the mouse and send notes either way.</span></div>
  <div class="toolbar"><div class="search-inp">${icon('search')}<input class="inp" id="f-f-cbq" data-bind="f.cbq" data-rerender="1" value="${esc(ui.f.cbq||'')}" placeholder="Name, username, site"></div><span class="muted small" style="margin-left:auto">${CBon.list.length} online · refreshed ${new Date(CBon.t).toLocaleTimeString()}</span><button class="btn sm" data-act="cbRefresh">Refresh</button></div>
  <section class="card">${l.length?`<div class="tw"><table class="t"><thead><tr><th>Person</th><th>Login</th><th>Now on</th><th></th></tr></thead><tbody>${l.map(u=>`<tr><td><b>${esc(u.name)}</b><small class="block muted">${esc(u.username)}</small></td><td><small>${esc(role(u))}</small></td><td><small>${esc(u.page||'—')}</small></td>
   <td class="nowrap"><button class="btn sm" data-act="cbStart" data-u="${esc(u.id)}" data-m="view">${icon('eye','xs')} View</button><button class="btn sm primary" data-act="cbStart" data-u="${esc(u.id)}" data-m="guide">${icon('edit','xs')} View &amp; guide</button></td></tr>`).join('')}</tbody></table></div>`
   :emptyBox('','Nobody else is online','People appear here while they have the software open.','')}</section>`}
A.cbRefresh=()=>cbOnline();
const cbv={id:null,since:0,mode:'',name:'',frame:null,timer:null,inT:0};
A.cbStart=async d=>{const u=(CBon.list||[]).find(x=>x.id===d.u)||{};let j;try{j=await api('/api/cb/admin',{op:'start',user:d.u,mode:d.m})}catch(e){return toast(e.message,'err')}
  Object.assign(cbv,{id:j.id,since:0,mode:d.m,name:u.name||'',frame:null});cbOpen();cbWatch()};
function cbOpen(){let o=document.getElementById('cb-view');if(o) o.remove();o=document.createElement('div');o.id='cb-view';o.className='cb-view';
  o.innerHTML=`<div class="cb-top"><b>${icon('eye')} ${esc(cbv.name)}</b><span id="cb-st" class="chip amber plain">Asking…</span><span class="muted small">${cbv.mode==='guide'?'View &amp; guide: click and type on the screen below':'View only — you can point and send notes'}</span>
   <span class="cb-note-in"><input class="inp sm" id="cb-msg" placeholder="Note to show on their screen" maxlength="300"><button class="btn sm" id="cb-msg-b" type="button">Send</button></span><button class="btn sm danger" id="cb-end" type="button">Stop</button></div><div class="cb-stage" id="cb-stage"><div class="cb-wait" id="cb-wait">Waiting for ${esc(cbv.name)} to allow…</div></div>`;
  document.body.appendChild(o);o.querySelector('#cb-end').onclick=()=>cbStop();
  const send=()=>{const i=o.querySelector('#cb-msg');const t=i.value.trim();if(!t) return;cbEv({t:'note',text:t});i.value='';toast('Note sent.')};o.querySelector('#cb-msg-b').onclick=send;o.querySelector('#cb-msg').onkeydown=e=>{if(e.key==='Enter') send()}}
async function cbStop(){const id=cbv.id;cbv.id=null;clearTimeout(cbv.timer);const o=document.getElementById('cb-view');if(o) o.remove();if(id) try{await api('/api/cb/end',{id})}catch(e){}cbOnline()}
async function cbEv(e){if(!cbv.id) return;try{await api('/api/cb/admin',{op:'event',id:cbv.id,ev:e})}catch(x){if(e.t!=='pointer') toast(x.message,'err')}}
async function cbWatch(){if(!cbv.id) return;let j;try{j=await api('/api/cb/admin',{op:'watch',id:cbv.id,since:cbv.since})}catch(e){toast(e.message||'Live help ended.','err');return cbStop()}
  const st=document.getElementById('cb-st');if(st){st.textContent=j.state==='asked'?'Asking…':j.state==='live'?'Live':'Ended';st.className='chip plain '+(j.state==='live'?'green':j.state==='asked'?'amber':'red')}
  if(j.state==='ended'){const w=document.getElementById('cb-wait');toast('Live help ended: '+(j.why||''),j.why==='the user said no'?'err':'');setTimeout(()=>{if(!cbv.id||true){cbv.id=null;const o=document.getElementById('cb-view');if(o) o.remove();cbOnline()}},1500);return}
  if(j.frame){cbv.since=j.seq;cbShow(j.frame)}cbv.timer=setTimeout(cbWatch,450)}
function cbShow(f){const stage=document.getElementById('cb-stage');if(!stage) return;let fr=document.getElementById('cb-frame');const w=document.getElementById('cb-wait');if(w) w.remove();
  if(!fr){fr=document.createElement('iframe');fr.id='cb-frame';fr.setAttribute('title','Screen of '+cbv.name);fr.setAttribute('sandbox','allow-same-origin');
    const css=[...document.querySelectorAll('link[rel="stylesheet"],style')].map(x=>x.outerHTML).join('');
    fr.srcdoc=`<!doctype html><html><head><meta charset="utf-8"><base href="${location.origin}/">${css}<style>.cb-flash{outline:3px solid #e53935!important}*{caret-color:auto}</style></head><body></body></html>`;stage.appendChild(fr);
    fr.onload=()=>{cbHook(fr);if(cbv.frame) cbPaint(cbv.frame)}}
  cbv.frame=f;if(fr.contentDocument&&fr.contentDocument.body&&fr.contentDocument.readyState==='complete') cbPaint(f)}
function cbPaint(f){const fr=document.getElementById('cb-frame'),stage=document.getElementById('cb-stage');if(!fr||!stage) return;const doc=fr.contentDocument;if(!doc||!doc.body) return;
  const act=doc.activeElement;const typing=act&&act!==doc.body&&/INPUT|TEXTAREA|SELECT/.test(act.tagName)&&Date.now()-cbv.inT<1500;const keep=typing?cbPath(act,doc.body):null;const kv=typing?act.value:null;
  if(doc.body.innerHTML!==f.html) doc.body.innerHTML=f.html;doc.body.className=f.cls||'';
  if(keep){const el=cbAt(keep,doc.body);if(el){el.value=kv;el.focus()}}
  const sc=Math.min(1,(stage.clientWidth-8)/f.w,(stage.clientHeight-8)/f.h);fr.style.width=f.w+'px';fr.style.height=f.h+'px';fr.style.transform=`scale(${sc})`;fr.style.transformOrigin='top left';
  fr.parentElement.style.setProperty('--cbw',(f.w*sc)+'px');fr.parentElement.style.setProperty('--cbh',(f.h*sc)+'px');
  try{doc.defaultView.scrollTo(f.sx||0,f.sy||0);for(const [p,t,l] of f.scrolls||[]){const el=cbAt(p,doc.body);if(el){el.scrollTop=t;el.scrollLeft=l}}
    doc.querySelectorAll('.cb-flash').forEach(e=>e.classList.remove('cb-flash'));if(f.focus&&!typing){const el=cbAt(f.focus,doc.body);if(el) el.style.outline='2px solid #1e88e5'}}catch(e){}}
function cbHook(fr){const doc=fr.contentDocument;const guide=()=>cbv.mode==='guide';const isField=t=>t&&(t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.tagName==='INPUT'&&!['checkbox','radio','button','submit','file'].includes(t.type));
  doc.addEventListener('click',e=>{const t=e.target;if(isField(t)&&guide()) return;e.preventDefault();e.stopPropagation();if(!guide()) return;const p=cbPath(t,doc.body);if(p) cbEv({t:'click',path:p})},true);
  doc.addEventListener('submit',e=>e.preventDefault(),true);
  let it=0;const sendVal=t=>{const p=cbPath(t,doc.body);if(p) cbEv({t:'input',path:p,value:t.value})};
  doc.addEventListener('input',e=>{if(!guide()||!isField(e.target)) return;cbv.inT=Date.now();clearTimeout(it);const t=e.target;it=setTimeout(()=>sendVal(t),300)},true);
  doc.addEventListener('change',e=>{if(guide()&&isField(e.target)){clearTimeout(it);sendVal(e.target)}},true);
  doc.addEventListener('keydown',e=>{if(!guide()) {e.preventDefault();return}if(e.key==='Enter'&&e.target.tagName==='INPUT'){clearTimeout(it);sendVal(e.target);const p=cbPath(e.target,doc.body);setTimeout(()=>cbEv({t:'key',path:p,value:'Enter'}),350)}},true);
  let pt=0;doc.addEventListener('mousemove',e=>{const n=Date.now();if(n-pt<130||!cbv.frame) return;pt=n;cbEv({t:'pointer',x:e.clientX/cbv.frame.w,y:e.clientY/cbv.frame.h})});
  let wt=0;doc.addEventListener('wheel',e=>{e.preventDefault();if(!guide()) return;const n=Date.now();if(n-wt<120) return;wt=n;let el=e.target;while(el&&el!==doc.body&&!(el.scrollHeight>el.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(el).overflowY))) el=el.parentElement;const p=cbPath(el||doc.body,doc.body)||[];cbEv({t:'scroll',path:p,y:Math.max(-600,Math.min(600,e.deltaY*2))})},{passive:false})}
