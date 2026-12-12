'use strict';
/* Data backup page (9.44.0).
   The server backs itself up on its own (backup.go): a safety copy of the database every
   15 minutes, a daily data copy and Excel copy, a daily full backup with photos, an
   optional second-folder copy and a daily email. HQ users given "Download data backup"
   (and the administrator) can take a full copy off the server at any time from here, to
   keep elsewhere: if the server computer fails, that file restores the whole system. */
const bkCan=()=>ui.role==='hq'&&(can('settings')||can('backup_download'));
const BK_STALE=7*864e5;
const bkStale=()=>{const c=(ui.bk&&ui.bk.conf)||{};return !!ui.bk&&(!c.lastDl||Date.now()-c.lastDl>BK_STALE)};
let bkTimer=0;
function bkPoll(){if(!bkCan()||bkTimer) return;bkTimer=1;loadBackup().then(render);setInterval(()=>{if(bkCan()) loadBackup().then(()=>{if(ui.view==='backup') render()})},30*60e3)}
HQ_VIEWS.push('backup');Object.assign(VIEW_PERM,{backup:['settings','backup_download']});
Object.assign(TITLES,{backup:['Data backup','Automatic backups on the server, and a copy for you to keep']});
function vBackupPage(){const b=ui.bk;if(!b){loadBackup().then(render);return '<section class="card"><div class="card-b"><p class="muted">Loading…</p></div></section>'}
  const c=b.conf||{};const files=b.files||[];const days=c.lastDl?Math.floor((Date.now()-c.lastDl)/864e5):null;
  const line=(ok,t,sub)=>`<div class="bk-line"><span class="n-ic ${ok?'green':'amber'}">${icon(ok?'check':'alert')}</span><div class="grow"><b>${t}</b><small>${sub}</small></div></div>`;
  const kind=f=>f.kind==='full'?['Full backup — data + photos + Excel (use this to restore)','violet']:f.kind==='excel'?['Excel copy of all records (to read)','green']:['Data copy (restores the records, without photos)','blue'];
  return `<section class="card bk-hero"><div class="card-b"><div class="bk-top"><div class="grow"><h2>${icon('box')} Keep a copy of all the data</h2>
     <p>One file holds <b>everything</b> — every project, demand, PO, receipt, stock, cash purchase, vehicle, fuel and all photos and bills. Save it on another computer, a pen drive or Google Drive / OneDrive. If the server computer ever fails, this file restores the whole system.</p>
     <p class="small ${days==null||days>7?'bk-warn':'muted'}">${c.lastDl?`Last copy taken off the server: <b>${fdt(c.lastDl)}</b> by ${esc(c.lastDlBy||'')}${days>7?` — <b>${days} days ago</b>, take a fresh copy`:''}.`:'<b>No copy has been taken off the server yet.</b>'}</p></div>
     <button class="btn primary bk-big" data-act="dlBackup" ${ui.busy?'disabled':''}>${icon('dl')} Download full backup now<small>data + photos + Excel · .zip</small></button><a class="btn bk-big" href="/api/backup.json" download>${icon('dl')} Download JSON data file<small>the whole server database · .json · restorable</small></a></div></div></section>
   <section class="card"><div class="card-h"><h2>Automatic backups on the server</h2><span class="sub">ProcureHub makes these by itself, without anyone doing anything</span></div><div class="card-b bk-status">
     ${line(!!c.lastBak,'Safety copy of the database — every 15 minutes',c.lastBak?'Last '+fdt(c.lastBak)+' · if the data file is ever damaged, ProcureHub recovers from it by itself':'Starts within the hour')}
     ${line(!!c.lastJson||!!c.lastExcel,'Daily data copy and Excel copy',c.lastExcel?'Last '+fdt(c.lastExcel)+' · data copies kept 90 days, Excel 120 days':'Made shortly')}
     ${line(!!c.lastFull,'Daily full backup with photos',c.lastFull?'Last '+fdt(c.lastFull)+' · last 7 days kept':'Made shortly')}
     ${line(!!c.dir&&!c.mirrorErr,'Second copy on another disk / folder',c.dir?(c.mirrorErr?'Problem: '+esc(c.mirrorErr):esc(c.dir)+' · last copied '+(c.lastMirror?fdt(c.lastMirror):'—')):'Not set — the administrator can set it in Settings → Backup (USB drive, second disk or a Google Drive / OneDrive folder)')}
     ${line(!!c.email&&!c.emailErr,'Daily Excel by email',c.email?(c.emailErr?'Problem: '+esc(c.emailErr):'To '+esc(c.email)+' · last sent '+(c.lastEmail?fdt(c.lastEmail):'—')):'Off — the administrator can set it in Settings → Backup')}
     <p class="small muted">On the server they are in <code>${esc(b.backupDir||'ProcureHub-Data/backups')}</code>. Copies kept only on the server computer are lost if that computer is lost — so also download a copy, and set the second copy folder.</p></div>
     ${files.length?`<div class="card-h sub-h"><h3>Download an automatic backup</h3><span class="sub">Newest first</span></div><div class="list bk-files">${files.slice(0,15).map(f=>{const k=kind(f);return `<a class="li" href="/api/backup/file?kind=${f.kind}&name=${encodeURIComponent(f.name)}" download data-bkdl="1"><span class="n-ic ${k[1]}">${icon(f.kind==='excel'?'grid':f.kind==='full'?'box':'doc')}</span><div class="grow"><b>${esc(f.name)}</b><small>${k[0]} · ${fdt(f.time)} · ${(f.size/1048576).toFixed(f.size>1048576?1:2)} MB</small></div>${icon('dl')}</a>`}).join('')}</div>`:''}</section>
   <section class="card"><div class="card-h"><h2>If the server fails — how to restore</h2></div><div class="card-b"><ol class="bk-steps">
     <li>Install ProcureHub on the new computer (copy the program and run it, as in the setup guide).</li>
     <li>The administrator signs in, opens <b>Settings → Backup</b> and presses <b>Restore from backup…</b></li>
     <li>Choose the latest <b>full backup (.zip)</b> you downloaded. All records, users, photos and bills come back as they were when it was made.</li>
     <li>Everyone signs in again with their own login. Anything entered after that backup was made has to be entered again — so take a copy often.</li></ol></div></section>`}
{const prev=view;view=function(){if(ui.role==='hq'&&ui.view==='backup') return vBackupPage();const h=prev.apply(this,arguments);
  if(ui.role==='hq'&&ui.view==='dashboard'&&bkCan()&&bkStale()){const c=ui.bk.conf||{};const d=c.lastDl?Math.floor((Date.now()-c.lastDl)/864e5):null;
    return `<div class="notice warn bk-remind">${icon('box')}<span>${d==null?'No copy of the data has been taken off the server yet.':`The last copy of the data was taken off the server ${d} days ago.`} Keep a fresh copy safe in case the server computer fails.</span><button class="btn sm primary" data-act="dlBackup">${icon('dl')} Download backup</button><button class="btn sm" data-act="go" data-v="backup">Data backup</button></div>`+h}
  setTimeout(bkPoll,0);return h}}
{const prev=navItems;navItems=function(){const n=prev();if(bkCan()){const i=n.findIndex(x=>x.v==='settings');n.splice(i>=0?i:n.length,0,{v:'backup',l:'Data backup',i:'box',b:bkStale()?1:0})}return n}}
{const prev=go;go=function(v,...a){const r=prev.call(this,v,...a);if(v==='backup') loadBackup().then(render);return r}}
// after a download, show the new "last copy taken" time
{const prev=A.dlBackup;A.dlBackup=async function(){await prev.apply(this,arguments);setTimeout(()=>loadBackup().then(render),800)}}
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('a[data-bkdl]')) setTimeout(()=>loadBackup().then(render),1500)});
