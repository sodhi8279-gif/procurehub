/* Discount on prices, and NEFT / RTGS payment (9.27.0).
   In quotations, emergency purchases and cash purchases each line has the rate quoted and a
   discount %; the net rate (after discount) is worked out and is what the comparative, the PO,
   stock value and GST use. The PO shows "Rate ₹X less Y% discount". Cash and emergency purchases
   also record how the vendor is paid — NEFT, RTGS, UPI, cheque, cash (or credit) — with the UTR /
   cheque number. Server: emergency.go, cash.go. */

const discNet=(list,d)=>Math.round(num(list)*(1-Math.min(Math.max(num(d),0),100)/100)*10000)/10000;
const discHas=v=>String(v??'').trim()!=='';
// keep each line's net rate in step with its rate and discount; a rate filled in some other way
// (pasted, read from a bill, last rate) becomes the rate quoted with no discount
function discSync(o,rk,lk,dk){if(o._net!==undefined&&String(o[rk]??'')!==String(o._net)){o[lk]=o[rk];o[dk]=''}
  else if(o._net===undefined&&!discHas(o[lk])) o[lk]=o[rk]??'';
  o[rk]=discHas(o[lk])?String(discNet(o[lk],o[dk])):'';o._net=o[rk]}
function discSyncQuote(q){q.list=q.list||{};q.disc=q.disc||{};q._net=q._net||{};q.rates=q.rates||{};const keys=new Set(Object.keys(q.rates).concat(Object.keys(q.list)));
  for(const k of keys){const o={r:q.rates[k],l:q.list[k],d:q.disc[k],_net:q._net[k]};discSync(o,'r','l','d');q.rates[k]=o.r;q.list[k]=o.l;q.disc[k]=o.d;q._net[k]=o._net}}
{const prev=modalHtml;modalHtml=function(){const m=ui.modal;
  try{if(m&&m.type==='quote'&&m.d){const r=S.rfqs.find(x=>x.id===m.rfqId);if(r) for(const l of r.lines) if(m.d.rates&&m.d.rates[l.key]===undefined) m.d.rates[l.key]='';discSyncQuote(m.d)}
    else if(m&&(m.type==='cashNew'||m.type==='emg')&&m.d&&m.d.lines) for(const l of m.d.lines) discSync(l,'rate','listRate','disc')}catch(e){}
  return prev.apply(this,arguments)}}
A.discAllQ=()=>{const q=ui.modal.d;const v=String(q.discAll??'').trim();if(v!==''&&!(num(v)>=0&&num(v)<100)) return toast('Discount must be from 0 to 99.','err');const r=S.rfqs.find(x=>x.id===ui.modal.rfqId);for(const l of r.lines) if(discHas((q.list||{})[l.key])) q.disc[l.key]=v;render()};
A.emgPay=d=>{ui.modal.d.payMode=d.val;render()};
// what is saved
function discQuoteOf(r,q){const list={},disc={};for(const l of r.lines){const d=num((q.disc||{})[l.key]);if(d>0&&d<100&&num((q.list||{})[l.key])>0){list[l.key]=num(q.list[l.key]);disc[l.key]=d}}return Object.keys(disc).length?{list,disc}:{}}
function discLineOf(q,k){const d=num((q.disc||{})[k]);if(!(d>0&&d<100)||(q.rateUnit||{})[k]) return {};let lr=num((q.list||{})[k]);if(q.inclGst&&lr){const g=qGst(q,k);lr=Math.round(lr/(1+g/100)*10000)/10000}return {disc:d,listRate:lr}}
const discLineL=l=>{const d=num(l.disc);return d>0&&d<100&&num(l.listRate)>0?{disc:d,listRate:num(l.listRate)}:{}};
