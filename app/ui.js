(async function startTradeLens(){
const $=id=>document.getElementById(id);
const ready=library.open();
let busy=false,depth=0;
function clearDrag(){
 depth=0;
 document.body.classList.remove('dragging');
 $('drop').hidden=true;
}
window.addEventListener('dragenter',event=>{
 if(!Array.from(event.dataTransfer.types).includes('Files'))return;
 event.preventDefault();
 depth++;
 if(busy||document.querySelector('dialog[open]'))return;
 if(document.body.classList.contains('starting'))document.body.classList.add('dragging');
 else $('drop').hidden=false;
});
window.addEventListener('dragover',event=>{
 if(!Array.from(event.dataTransfer.types).includes('Files'))return;
 event.preventDefault();
 event.dataTransfer.dropEffect=busy?'none':'copy';
});
window.addEventListener('dragleave',()=>{if(--depth<=0)clearDrag()});
window.addEventListener('drop',async event=>{
 event.preventDefault();
 clearDrag();
 const files=Array.from(event.dataTransfer.files);
 await ready;
 openFiles(files);
});
await ready;
const localDate=()=>new Date().toLocaleDateString('sv-SE');
let D,T,checked,statementPeriods;
let statementForex;
const accountCurrency=$('accountCurrency');
let today=localDate();
document.addEventListener('load',event=>{
 if(event.target.matches?.('.logo img'))event.target.hidden=false;
},true);
const names={MSFT:'Microsoft',AMZN:'Amazon',GOOG:'Alphabet Class C',NVDA:'NVIDIA',MU:'Micron Technology',PL:'Planet Labs',RKLB:'Rocket Lab',XNAS:'Xtrackers Nasdaq 100',SPYL:'SPDR S&P 500',XEON:'Xtrackers EUR Overnight Rate Swap',IB1T:'iShares Bitcoin ETP'};
const symbols=[],colors=['#405eef','#ed8a21','#932de6','#078e81','#dd4084','#619126','#986945','#00a6d0','#5242ae','#af591e','#657388'];
const paths={
 wallet:'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8m0 4h-4a2 2 0 1 0 0 4h4',
 candles:'M6 4v3m0 8v5M4 7h4v8H4zM13 2v3m0 6v6m-2-12h4v6h-4zM20 7v4m0 7v4m-2-11h4v7h-4z',
 sort:'M7 9l5-5 5 5M7 15l5 5 5-5',bars:'M3 3v18h18M7 16v-5m5 5V5m5 11V8',previous:'M15 6l-6 6 6 6',next:'M9 6l6 6-6 6',upload:'M12 16V3m-5 5 5-5 5 5M3 15v5h18v-5',refresh:'M5 8a8 8 0 0 1 14.5.5m.8-4.3-.8 4.3-4-1.5M19 16a8 8 0 0 1-14.5-.5m-.8 4.3.8-4.3 4 1.5',plot:'M3 3v18h18M6 15l5-6 4 3 6-7',list:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',info:'M12 11v5m0-9v.3M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',x:'M5 5l14 14M19 5L5 19',date:'M4 5h16a1 1 0 0 1 1 1v14H3V6a1 1 0 0 1 1-1ZM8 3v4m8-4v4M3 10h18',down:'M5 9l7 7 7-7',check:'M4 12l5 5L20 6',expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',reduce:'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',rise:'M5 18 18 5M6 5h12v12',fall:'M5 5l13 13M6 18h12V6',arrow:'M12 20V4m-7 7 7-7 7 7',reverse:'M12 4v16m-7-7 7 7 7-7',layers:'M3 4h18v6H3zM3 14h18v6H3z'};
const icon=(i,n=17)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${i==='check'?3:1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[i]}"/></svg>`;
document.querySelectorAll('[data-i]').forEach(e=>e.innerHTML=icon(e.dataset.i));
const xtrackersLogo='https://etf.deutsche-am.com/globalassets/_-shared/logos/logo_xtrackers-by-deutsche-am_amber-black.svg';
function logoUrl(s){
 const root=symbolRoot(s);
 if(root==='XEON'||root==='XNAS')return xtrackersLogo;
 if(root==='IB1T')return 'https://logoapi.sh/icon/ishares.com.svg?fallback=404';
 if(root==='SPYL')return 'https://logoapi.sh/icon/ssga.com.svg?fallback=404';
 const ticker=isOption(s)?D[underlying(s)]?.symbol||root:D[s]?.symbol;
 if(!ticker||!/^[A-Z0-9][A-Z0-9.-]{0,40}$/.test(ticker))return '';
 return `https://logoapi.sh/ticker/${ticker}.svg?fallback=none`;
}
function logo(s){
 const initials=escapeText(symbolRoot(s).slice(0,2));
 const url=logoUrl(s);
 if(!url)return `<span class="logo generic">${initials}</span>`;
 return `<span class="logo generic" aria-hidden="true"><img src="${url}" alt="" referrerpolicy="no-referrer" hidden><span>${initials}</span></span>`;
}
const currencyMoney=(currency,v,n=2,max=n)=>(currency==='EUR'?'€':currency==='USD'?'$':currency+' ')+new Intl.NumberFormat('en-US',{minimumFractionDigits:n,maximumFractionDigits:max}).format(v);
const money=(s,v,n,max)=>currencyMoney(D[s].currency,v,n,max);
function grossUsd(t){
 const value=tradeFx.usdValue(t);
 const text=value===null?'Unavailable':currencyMoney('USD',value);
 return t.currency==='USD'?text:`<span title="Reported gross value ${money(t.s,t.value)}">${text}</span>`;
}
function totalTradeVolume(orders){
 let total='0', missing=0;
 for(const t of orders){
  const value=tradeFx.usdValue(t);
  if(value===null)missing++;
  else total=broker.addAmounts(total,value);
 }
 return missing
  ?(tradeFx.loading?'Loading exchange rates…':`Exchange rates unavailable for ${missing} ${missing===1?'order':'orders'}`)
  :currencyMoney('USD',total);
}
function instrumentPnL(s,{accounts,grossCash,fees,lastTrade}){
 if(!accounts.size){
  const value=Number(broker.addAmounts(grossCash,'-'+fees));
  return {label:'Total PnL',value,title:'Realized PnL after fees across all imported trades'};
 }
 const asset=D[s],multiplier=isOption(s)?asset.multiplier:1;
 const label='Latent';
 if(asset.expiry&&asset.expiry<today)return {label,value:null,title:'No closing trade imported for this expired contract'};
 if(!multiplier)return {label,value:null,title:'Contract multiplier unavailable'};
 let date='';
 for(const d of Object.keys(asset.prices))if(d>=lastTrade&&d<=today&&d>date)date=d;
 if(!date)return {label,value:null,title:'No saved close on or after the latest trade'};
 const mark=asset.prices[date]*multiplier;
 let value=0;
 for(const {quantity,basis} of accounts.values())value+=Number(quantity)*(mark-basis);
 return {label,value,title:'Open position at the '+when(date,true)+' close, including entry fees'};
}
function pnlColor(value){return value>0?'pnlGain':value<0?'pnlLoss':''}
function signedMoney(currency,value){
 return (value>0?'+':value<0?'−':'')+currencyMoney(currency,Math.abs(value));
}
function signedPnL(currency,value){
 const rounded=Number(value?.toFixed(2));
 const available=Number.isFinite(rounded);
 const sign=available?Math.sign(rounded):0;
 const amount=available?signedMoney(currency,rounded):'Unavailable';
 const color=pnlColor(sign);
 return `<strong class="${color}">${amount}</strong>`;
}
function pnlAmount(instrument,{label,value,title},highlight=false){
 return `<span${highlight?' class="latentPnl"':''} title="${escapeText(pretty(instrument))} · ${title}">${label} ${signedPnL(D[instrument].currency,value)}</span>`;
}
function pnlMarkup(instrument,pnl){
 const amount=pnlAmount(instrument,pnl,pnl.open);
 if(pnl.realized===null)return amount;
 const total=pnlAmount(instrument,{
  label:'Total PnL',value:pnl.total,
  title:pnl.value===null?pnl.title:'Realized and latent PnL combined, after fees'
 });
 const realized=pnlAmount(instrument,{
  label:'Realized',value:pnl.realized,title:'PnL on closed quantities across all imported trades, after fees'
 });
 return `${total} <span class="pnlTerm">= ${realized}</span> <span class="pnlTerm">+ ${amount}</span>`;
}
const closePrice=(s,p)=>money(s,p,2,D[s].currency==='EUR'?4:2);
const when=(d,year=false)=>new Date(d+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:year?'numeric':undefined,timeZone:'UTC'});
const day=d=>Date.parse(d)/86400000;
const iso=d=>new Date(d*86400000).toISOString().slice(0,10);
let start,end,averageEntries,positionPnLs,activity;
const isOption=s=>D[s]?.group==='Options';
const symbolRoot=s=>isOption(s)?D[s].root:s;
const pretty=s=>isOption(s)?symbolRoot(s)+' '+money(s,D[s].strike,0,3)+' '+(D[s].right==='C'?'Call':'Put'):s;
const escapeText=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function hydrate(){
 ({assets:D,orders:T,checked}=library.data);
 statementPeriods=activityStatement.periods(library.data.reports);
 // Overlay statement prices only in this view. Removing a PDF removes its
 // fallback quotes and never changes the independently refreshed Yahoo cache.
 D={...D};
 for(const {statement} of Object.values(library.data.reports||{})){
  if(!statement)continue;
  for(const [s,closes] of Object.entries(statement.closes)){
   if(!D[s])continue;
   const prices=Object.fromEntries(Object.entries({...closes,...D[s].prices}).sort());
   D[s]={...D[s],prices};
  }
 }
 renderAccount();
 const positions=broker.instrumentPositions(T);
 activity=tradeActivity();
 averageEntries=broker.averageEntries(positions);
 positionPnLs=new Map();
 for(const [s,position] of positions){
  const pnl=instrumentPnL(s,position),open=position.accounts.size>0;
  const realized=open?position.realized:null;
  const total=pnl.value===null?null:pnl.value+(realized??0);
  const returnPct=total!==null&&position.entryValue>0?total/position.entryValue*100:null;
  positionPnLs.set(s,{...pnl,open,realized,total,returnPct,fees:position.fees});
 }
 start=[T.at(-1)?.date||today,today].sort()[0].slice(0,4)+'-01-01';
 end=[today,T[0]?.date||today].sort().at(-1);
 document.body.classList.toggle('starting',!T.length&&!statementPeriods.length);
 for(const id of ['charts','log'])$(id).disabled=!T.length;
 $('results').classList.toggle('cashOnly',!T.length);
 symbols.length=0;
 const count=Object.keys(library.data.reports||{}).length;
 $('pdfCount').hidden=!count;
 $('pdfCount').textContent=count;
 $('import').title='Import or manage PDFs · '+count+' in use';
 for(const [s,x] of Object.entries(D)){
  symbols.push(s);
  if(!names[s])names[s]=isOption(s)?'Expires '+when(x.expiry,true):escapeText(x.name||x.symbol||x.currency);
 }
 $('count').textContent=symbols.length;
 $('stats').textContent=T.length+' orders across '+symbols.length+' instruments, including '+T.filter(t=>isOption(t.s)).length+' option orders.';
 $('checked').textContent=checked?'Last refresh · '+new Date(checked).toLocaleString()+'.':'No refresh recorded.';
 const tick=$('ticker').value;
 $('ticker').innerHTML='<option value="">All symbols</option>'+symbols.map(s=>'<option>'+s+'</option>').join('');
 $('ticker').value=symbols.includes(tick)?tick:'';
 $('links').innerHTML=symbols.map(s=>{
   let x=D[s],d=Object.keys(x.prices).at(-1);
   return x.symbol?`<a href="https://finance.yahoo.com/quote/${x.symbol}/history/" target="_blank" rel="noreferrer">${x.symbol} · ${d?when(d,true):'No prices'} ↗</a>`:'<span>'+s+' · No listing</span>'
 }).join('');
}
hydrate();
let a=start,b=end,range=start.slice(0,4)===end.slice(0,4)?'YTD':'All',selected=symbols.slice(0,1),category='All',mode='Price',vol=false,tradeVolume=true,marks=true,full=false,activeTab='charts',asc=false,page=0,filtered=[];
const inside=d=>d>=a&&d<=b;
let optionOverlay=true,candles=false,fitSignals=true;
let lineLayout='Overlay',singleScale='Price',logScale=false;
// IBKR timestamps are Eastern. Compare against standard sessions, independently of price.
const sessionClock=zone=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const easternClock=sessionClock('America/New_York'),berlinClock=sessionClock('Europe/Berlin');
function extendedSession(t){
 const asset=D[t.s];
 if(!t.time||!asset?.symbol)return '';
 let time=t.time,open='09:30:00',close='16:00:00';
 if(asset.symbol.endsWith('.DE')){
  // The US and Europe switch daylight saving on different dates.
  const noon=Date.parse(t.date+'T12:00Z');
  const minutes=clock=>{const [h,m]=clock.format(noon).split(':').map(Number);return h*60+m};
  const offset=minutes(berlinClock)-minutes(easternClock);
  time=new Date(Date.parse(t.date+'T'+time+'Z')+offset*60000).toISOString().slice(11,19);
  open='09:00:00';close='17:30:00';
 }else if(asset.currency!=='USD'||asset.symbol.includes('.'))return '';
 return time<open?'Pre-market':time>close?'After-hours':'';
}
const formatQuantity=q=>q.toLocaleString('en-US',{maximumFractionDigits:10});
function tradeQuantity(group){return group.ts.reduce((sum,t)=>sum+Number(t.q),0)}
function executionPrice(group){
 const quantity=tradeQuantity(group);
 return group.ts.reduce((sum,t)=>sum+Number(t.p)*Number(t.q),0)/quantity;
}
function signalPrice(group,useBars){
 if(group.under)return D[group.under].prices[group.date];
 const close=D[group.s].prices[group.date];
 if(!useBars&&fitSignals&&close!=null)return close;
 const execution=executionPrice(group);
 const bar=useBars?daily(group.s,group.date):null;
 if(!bar)return execution;
 const [,high,low]=bar;
 return Math.min(high,Math.max(low,execution));
}
function daily(s,d){
 const bar=D[s].ohlc?.[d];
 return bar&&bar[3]===D[s].prices[d]?bar:null;
}
function barColor(bar){
 return !bar||bar[3]===bar[0]?'#73829b':bar[3]>bar[0]?(darkMode()?'#38cfab':'#009577'):(darkMode()?'#ff7186':'#de4459');
}
function chartSwitch(){
 return '<div class="seg chartSwitch" role="group" aria-label="Chart type">'+['Line','Candles'].map((name,i)=>{
  const path=i?'M6 2v4m0 9v6M3 6h6v9H3zM17 3v6m0 9v4M14 9h6v9h-6z':'M2 18l6-8 5 4 9-10';
  return `<button data-chart="${name}" class="${candles===!!i?'active':''}" aria-pressed="${candles===!!i}" title="${i?'Daily candlesticks':'Daily closing prices'}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>${name}</button>`
 }).join('')+'</div>';
}
function underlying(s){
 const x=D[s],root=x?.root;
 return isOption(s)&&D[root]&&!isOption(root)&&D[root].currency===x.currency?root:null;
}
// One entry per real order for counts, history and CSV, even with both charts open.
const relevant=t=>selected.includes(t.s)||(optionOverlay&&selected.includes(underlying(t.s)));
const current=()=>T.filter(t=>inside(t.date)&&relevant(t));
let beforeFit={a,b,range,atEnd:true};
const fit=$('fitTrades');
fit.checked=true;
function stopFit(){
 fit.checked=false;
 beforeFit=null;
}
fit.onchange=()=>{
 if(fit.checked)beforeFit={a,b,range,atEnd:b===end};
 else if(beforeFit){
  a=beforeFit.range==='All'?start:beforeFit.a;
  b=beforeFit.atEnd?end:beforeFit.b;
  range=beforeFit.range;
  beforeFit=null;
 }
 page=0;render();fit.focus({preventScroll:true});
};
function fitDates(){
 if(!fit.checked||!beforeFit)return;
 if(activeTab!=='charts'||!selected.length){
  a=beforeFit.range==='All'?start:beforeFit.a;
  b=beforeFit.atEnd?end:beforeFit.b;
  range=beforeFit.range;
  return;
 }
 // Use the entire order history so even a short manual range can be expanded.
 const firstTrade=T.reduce((d,t)=>relevant(t)&&t.date<d?t.date:d,end);
 const margin=Math.max(1,Math.round((day(end)-day(firstTrade))*0.04));
 a=iso(Math.max(day(start),day(firstTrade)-margin));b=end;range='fit';
}
function onUnderlying(t,syms){
 const root=underlying(t.s);
 return optionOverlay&&root&&syms.includes(root)&&!syms.includes(t.s)?root:null;
}
const group=s=>D[s].group||'Stocks';
const nightColors=['#84a4ff','#ffb362','#cb96ff','#41d9bf','#ff84c4','#b9df71','#e8af89','#54d7ff','#b3a5ff','#ffa274','#afc3df'];
const darkMode=()=>document.documentElement.classList.contains('dark');
function keyColor(s){
 const i=selected.length===1?0:symbols.indexOf(s);
 return (darkMode()?nightColors:colors)[i]||`hsl(${i*137.508%360} 68% ${darkMode()?70:42}%)`;
}
function syncTheme(){
 $('theme').setAttribute('aria-pressed',String(darkMode()));
 $('theme').title=darkMode()?'Switch to light mode':'Switch to dark mode';
}
function applyTheme(isDark){
 document.documentElement.classList.toggle('dark',isDark);
 syncTheme();overviewKey='';render();
}
$('theme').onclick=()=>{
 themeChoice=darkMode()?'light':'dark';
 try{localStorage.setItem('tradelens.theme',themeChoice)}catch{}
 applyTheme(themeChoice==='dark');
};
systemTheme.addEventListener('change',e=>{if(!themeChoice)applyTheme(e.matches)});
syncTheme();
const closes=s=>Object.entries(D[s].prices).filter(([d])=>inside(d));
const change=(f,l)=>f?100*(l/f-1):0;
function percent(value){
 return (value>0?'+':'')+value.toFixed(2)+'%';
}
function delta(n){return `<span class="delta ${n>=0?'up':'down'}">${icon(n>=0?'rise':'fall',14)}${percent(n)}</span>`}
const dot=s=>`<i class="dot" style="background:${keyColor(s)}"></i>`;
const tag=side=>`<span class="tag ${side}">${icon(side==='BUY'?'arrow':'reverse',13)}${side==='BUY'?'Buy':'Sell'}</span>`;
function instrumentType(s){
 return isOption(s)?'Option':s==='IB1T'?'ETP':group(s)==='ETFs'?'ETF':'Stock';
}
function typeTag(s){
 const type=instrumentType(s);
 return `<span class="assetBadge t${type}">${type}</span>`;
}
const contractText=s=>money(s,D[s].strike,0,3)+' '+(D[s].right==='C'?'Call':'Put')+' · '+when(D[s].expiry,true);
function rowInstrument(s,showType=true){
 return `${logo(s)}<span class="idBlock"><span class="idLine">${symbolRoot(s)} ${showType?typeTag(s):''}</span>${isOption(s)?'<span class="contractText">'+contractText(s)+'</span>':''}</span>`;
}
function quantity(t){
 const unit=isOption(t.s)?'contract':group(t.s)==='Stocks'?'share':'unit';
 return t.q+' '+unit+(Number(t.q)===1?'':'s');
}

function tradeActivity(){
 const totals=new Map();
 for(const t of T){
  if(!totals.has(t.s))totals.set(t.s,{trades:0,volume:'0',nativeVolume:'0'});
  const row=totals.get(t.s),value=tradeFx.usdValue(t);
  row.trades++;
  row.nativeVolume=broker.addAmounts(row.nativeVolume,t.value);
  row.volume=value===null||row.volume===null?null:broker.addAmounts(row.volume,value);
 }
 return totals;
}
const instrumentSort=$('instrumentSort');
function items(){
 const query=$('search').value.toLowerCase().trim();
 const visible=symbols.filter(s=>(category==='All'||group(s)===category)&&(s+' '+names[s]+' '+pretty(s)).toLowerCase().includes(query));
 const rateStatus=$('instrumentRates');
 rateStatus.hidden=true;
 instrumentSort.title=instrumentSort.selectedOptions[0].title;
 if(instrumentSort.value==='volume'){
  visible.sort((a,b)=>{
   const first=activity.get(a)?.volume,second=activity.get(b)?.volume;
   if(first==null||second==null)return Number(second!=null)-Number(first!=null);
   return Number(broker.addAmounts(second,'-'+first));
  });
  rateStatus.hidden=!visible.some(s=>activity.get(s)?.volume===null);
  rateStatus.textContent=tradeFx.loading?'Loading USD exchange rates…':'Some instruments lack USD exchange rates';
 }else if(instrumentSort.value==='pnl'){
  visible.sort((a,b)=>{
   const first=positionPnLs.get(a)?.returnPct,second=positionPnLs.get(b)?.returnPct;
   const hasFirst=Number.isFinite(first),hasSecond=Number.isFinite(second);
   return hasFirst&&hasSecond?second-first:Number(hasSecond)-Number(hasFirst);
  });
 }
 $('items').innerHTML=visible.map(s=>{
  const option=isOption(s),detail=option?contractText(s):names[s];
  const value=positionPnLs.get(s)?.returnPct;
  const available=Number.isFinite(value),rounded=available?Number(value.toFixed(2)):0;
  const result=available?percent(rounded):'—';
  return `<div class="asset" data-symbol="${s}" data-selected="${selected.includes(s)}">
   <button class="openAsset" title="Show ${escapeText(pretty(s))} only · ${D[s].currency}">${logo(s)}
    <span class="text">
     <span class="tickerLine"><strong>${symbolRoot(s)}</strong><span class="instrumentReturn ${pnlColor(rounded)}" title="Total PnL · ${available?result:'Unavailable'}">${result}</span></span>
     <em${option?` title="${detail}"`:''}>${detail}</em>
    </span>
   </button>
   <button class="compareAsset" role="checkbox" aria-checked="${selected.includes(s)}" aria-label="Compare ${s}" title="Add or remove from comparison"><span class="check">${icon('check',13)}</span></button>
  </div>`;
 }).join('')||'<div class="nothing">No instruments found</div>';
 $('clear').textContent=selected.length?'Clear':'Select all';
 $('choose').innerHTML=icon('list')+'Instruments · '+(selected.length?selected.length+' selected':'Select charts')+icon('down',14);
 $('done').textContent='Show charts ('+selected.length+')';
}
// A shorter history can clamp the page scroll and push the sticky panel above
// the viewport. Keep the grid tall enough for it until the user scrolls up.
function reservePanelSpace(limit=Infinity){
 const content=$('content');
 if(window.innerWidth<=800||window.scrollY<=0||activeTab!=='charts'){
  content.style.minHeight='';
  return;
 }
 const height=window.innerHeight-14-content.getBoundingClientRect().top;
 if(height<limit)content.style.minHeight=height+'px';
}
function select(arr){
 reservePanelSpace();
 if(arr.length<2)singleScale='Price';
 selected=arr;page=0;$('side').value='';items();render();
}
function toggle(s){select(selected.includes(s)?selected.filter(v=>v!==s):[...selected,s])}
$('search').oninput=items;
instrumentSort.onchange=()=>{items();saveView()};
$('items').onclick=e=>{
 const row=e.target.closest('[data-symbol]');
 if(!row)return;
 const s=row.dataset.symbol,compare=!!e.target.closest('.compareAsset');
 const mobile=document.body.classList.contains('picking');
 if(compare)toggle(s);
 else{
  document.body.classList.remove('picking');
  if(selected.length!==1||selected[0]!==s)select([s]);
 }
 if(e.detail===0){
  const next=Array.from($('items').children).find(el=>el.dataset.symbol===s);
  const target=mobile&&!compare?$('choose'):next?.querySelector(compare?'.compareAsset':'.openAsset');
  target?.focus({preventScroll:true});
 }
};
$('clear').onclick=()=>select(selected.length?[]:Array.from(document.querySelectorAll('.asset'),x=>x.dataset.symbol));
document.querySelectorAll('[data-cat]').forEach(el=>el.onclick=()=>{
 category=el.dataset.cat;document.querySelectorAll('[data-cat]').forEach(x=>x.classList.toggle('active',x===el));items();saveView();
});
$('choose').onclick=()=>document.body.classList.add('picking');
$('done').onclick=()=>document.body.classList.remove('picking');
// Fixed full-history overview. Keep handles mounted while the selected charts redraw.
const rail=$('rail'),brush=$('brush'),leftGrip=$('leftGrip'),rightGrip=$('rightGrip');
let overviewKey='',overviewData,rangeFrame=0;
function januaryDates(lo,hi){
 const dates=[];
 for(let yr=Number(lo.slice(0,4));yr<=Number(hi.slice(0,4));yr++){
  const d=yr+'-01-01';
  if(d>=lo&&d<=hi)dates.push(d);
 }
 return dates;
}
function syncNavigator(){
 const box=$('navigator');
 box.hidden=!selected.length;
 if(box.hidden)return;
 const stacked=mode==='Separate';
 if(stacked!==box.classList.contains('above')){
  box.classList.toggle('above',stacked);
  if(stacked)$('plots').before(box);else $('plots').after(box);
 }
 const first=day(start),last=day(end),span=last-first||1;
 const fraction=d=>(day(d)-first)/span;
 const key=[start,end,...selected].join('|');
 if(overviewData!==D||overviewKey!==key){
  overviewData=D;overviewKey=key;
  const years=januaryDates(start,end);
  $('yearTicks').innerHTML=years.map(d=>'<span class="yearMark" style="left:'+100*fraction(d)+'%"><span>'+when(d,true)+'</span></span>').join('');

  $('overview').innerHTML=selected.map(s=>{
   const prices=Object.entries(D[s].prices);
   if(prices.length<2)return '';
   const values=prices.map(p=>p[1]),min=Math.min(...values),scale=Math.max(...values)-min||1;
   const path=prices.map(([d,p])=>(fraction(d)*1000).toFixed(2)+','+(32-27*(p-min)/scale).toFixed(2)).join(' ');
   return '<polyline points="'+path+'" stroke="'+keyColor(s)+'" fill="none" stroke-width="1.25" opacity="'+(selected.length>4?.42:.72)+'" vector-effect="non-scaling-stroke"/>';
  }).join('');
 }
 rail.style.setProperty('--from',100*fraction(a)+'%');
 rail.style.setProperty('--to',100*fraction(b)+'%');
 for(const [el,date,min,max] of [[leftGrip,a,first,day(b)],[rightGrip,b,day(a),last]]){
  el.setAttribute('aria-valuemin',min);
  el.setAttribute('aria-valuemax',max);
  el.setAttribute('aria-valuenow',day(date));
  el.setAttribute('aria-valuetext',when(date,true));
 }
 $('leftDate').textContent=when(a,true);
 $('rightDate').textContent=when(b,true);
 const fullSpan=a===start&&b===end;
 $('fullRange').hidden=fullSpan;
 $('rangeReadout').classList.toggle('whole',fullSpan);
 box.classList.toggle('zoomed',!fullSpan);
 const ticks=$('yearTicks').children,space=rail.clientWidth;
 const step=space*365/span;
 const rightEdge=space*(1-fraction(end.slice(0,4)+'-01-01'))+15;
 box.classList.toggle('extraRow',rightEdge<(fullSpan?130:285));
 for(let k=0;k<ticks.length;k++){
  const label=ticks[k].firstElementChild;
  label.hidden=k%Math.max(1,Math.ceil(82/step))!==0;
  label.style.transform=k===0?'translateX(-14px)':k===ticks.length-1&&rightEdge<48?'translateX(-100%)':'translateX(-50%)';
 }
}
function setWindow(lo,hi){
 const from=iso(lo),to=iso(hi);
 if(a===from&&b===to)return;
 stopFit();a=from;b=to;page=0;
 range=b!==end?'':a===end.slice(0,4)+'-01-01'?'YTD':a===start?'All':'';
 syncNavigator();
 if(!rangeFrame)rangeFrame=requestAnimationFrame(()=>{rangeFrame=0;render()});
}
function bindDateNavigator(rail,brush,leftGrip,rightGrip,getBounds,setWindow,gap=0){
 let drag=null;
 function moveWindow(e){
  if(!drag||drag.id!==e.pointerId)return;
  const {lo,hi,x,scale,part,first,last}=drag;
  const change=Math.round((e.clientX-x)*scale);
  if(part===leftGrip)setWindow(Math.max(first,Math.min(hi-gap,lo+change)),hi);
  else if(part===rightGrip)setWindow(lo,Math.min(last,Math.max(lo+gap,hi+change)));
  else{
   const delta=Math.max(first-lo,Math.min(last-hi,change));
   setWindow(lo+delta,hi+delta);
  }
 }
 rail.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  e.preventDefault();
  const {first,last,lo,hi}=getBounds();
  const bounds=rail.getBoundingClientRect(),scale=(last-first)/bounds.width;
  let part=e.target.closest('[role=slider],.dateBrush'),x=e.clientX;
  if(!part){
   const pos=first+(x-bounds.left)*scale;
   part=pos<(lo+hi)/2?leftGrip:rightGrip;
   x=bounds.left+((part===leftGrip?lo:hi)-first)/scale;
  }
  if(part!==brush)part.focus({preventScroll:true});
  drag={first,last,lo,hi,id:e.pointerId,x,scale,part};
  rail.setPointerCapture(e.pointerId);
  rail.classList.toggle('panning',part===brush);
  moveWindow(e);
 };
 rail.onpointermove=moveWindow;
 rail.onpointerup=e=>{moveWindow(e);if(drag?.id===e.pointerId)rail.releasePointerCapture(e.pointerId)};
 rail.onlostpointercapture=rail.onpointercancel=e=>{
  if(drag?.id===e.pointerId){drag=null;rail.classList.remove('panning')}
 };
 for(const el of [leftGrip,rightGrip]){
  el.onkeydown=e=>{
   const step=e.shiftKey?7:1;
   const delta={ArrowLeft:-step,ArrowDown:-step,ArrowRight:step,ArrowUp:step,PageUp:30,PageDown:-30}[e.key];
   if(!delta&&!['Home','End'].includes(e.key))return;
   e.preventDefault();
   const min=+el.getAttribute('aria-valuemin'),max=+el.getAttribute('aria-valuemax');
   const next=e.key==='Home'?min:e.key==='End'?max:Math.min(max,Math.max(min,+el.getAttribute('aria-valuenow')+delta));
   const {lo,hi}=getBounds();
   if(el===leftGrip)setWindow(next,hi);else setWindow(lo,next);
  };
 }
}
bindDateNavigator(rail,brush,leftGrip,rightGrip,()=>({first:day(start),last:day(end),lo:day(a),hi:day(b)}),setWindow);
$('fullRange').onclick=()=>preset('All');

function presetStart(r,first=start,last=end){
 if(r==='All')return first;
 if(r==='YTD')return last.slice(0,4)+'-01-01';
 const date=new Date(last);
 const dayOfMonth=date.getUTCDate();
 date.setUTCDate(1);
 date.setUTCMonth(date.getUTCMonth()-parseInt(r,10));
 const monthEnd=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
 date.setUTCDate(Math.min(dayOfMonth,monthEnd));
 return [first,date.toISOString().slice(0,10)].sort()[1];
}
function preset(r){
 stopFit();range=r;b=end;a=presetStart(r);
 page=0;render();
}
$('about').onclick=()=>$('source').showModal();
document.addEventListener('click',e=>{let el=e.target.closest('[data-close]');if(el)el.closest('dialog').close()});
function expand(){full=!full;document.body.classList.toggle('expanded',full);render()}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')){document.body.classList.remove('picking');if(full)expand()}});
const tabs=document.querySelectorAll('nav button');
function section(id){
 if(id!=='tradesSummary')document.querySelector('.accountPopover:popover-open')?.hidePopover();
 activeTab=id;
 for(const tab of tabs){
  tab.classList.toggle('active',tab.id===id);
  if(tab.id===id)tab.setAttribute('aria-current','page');
  else tab.removeAttribute('aria-current');
 }
 document.body.classList.toggle('log',id==='log');
 document.body.classList.toggle('summarizing',id==='tradesSummary');
 $('results').hidden=id!=='tradesSummary';
 if(id==='tradesSummary'){
  loadExchangeRates();
  if(statementPeriods.length)showStatement();
 }
 page=0;$('assetType').value='';$('ticker').value='';$('side').value='';render();window.scrollTo(0,0);
}
for(const tab of tabs)tab.onclick=()=>section(tab.id);
$('optionSwitch').onclick=()=>{optionOverlay=!optionOverlay;page=0;render()};
$('tradeVolume').onclick=()=>{tradeVolume=!tradeVolume;render()};
$('volume').onclick=()=>{vol=!vol;render()};
$('fitSignals').onclick=()=>{
 fitSignals=!fitSignals;
 render();
};
$('markers').onclick=()=>{marks=!marks;render()};
$('logScale').onclick=()=>{logScale=!logScale;render()};
let chartHeading='',plotLayout='';
function render(){
 if(activeTab==='tradesSummary'){renderResults();renderPerformance();return}
 const layout=candles?'Separate':lineLayout;
 mode=selected.length<2?singleScale:layout==='Overlay'?'% Change':'Separate';
 fitDates();
 saveView();
 table();
 if(activeTab==='log')return;
 syncNavigator();
 const single=selected.length===1,s=selected[0];
 $('market').querySelector('.foot').hidden=!s;
 $('context').hidden=true;$('market').classList.toggle('optionView',single&&isOption(s));
 $('chartEmpty').hidden=Boolean(s);
 $('chartTitle').hidden=$('chartSummaryDetails').hidden=!s;
 if(!s){
  $('plots').replaceChildren();
  plotLayout='';
  return;
 }
 const options=single?['Price','% Change']:['Overlay','Separate'];
 const controls=options.map(o=>{
  const active=o===(single?singleScale:layout);
  const disabled=candles&&o==='Overlay';
  const hint=disabled?'Overlay is available in Line view':o==='Overlay'?'Compare percentage changes from each first close':o==='Separate'?'One price chart per instrument':o;
  return `<button class="${active?'active':''}" data-mode="${o}" aria-pressed="${active}" title="${hint}" ${disabled?'disabled':''}>${o}</button>`;
 }).join('');
 const head=single?logo(s)+'<strong>'+pretty(s)+'</strong><span class="company">'+names[s]+'</span><small>'+D[s].currency+'</small>':'<strong>Compare</strong><small>'+selected.length+'</small>';
 if(chartHeading!==head){
  $('chartName').innerHTML=head;
  chartHeading=head;
 }
 const seriesLabel=candles?'Daily open, high, low, close':'Daily closing prices';
 const basis=mode==='% Change'?' · Change from first close':'';
 const last=single?closes(s).at(-1):null;
 const price=last?`<strong title="Closing price · ${when(last[0],true)}">${closePrice(s,last[1])}</strong>`:'No close available';
 $('chartModes').innerHTML=`${chartSwitch()}<div class="seg" role="group" aria-label="${single?'Price scale':'Comparison layout'}">${controls}</div><button class="box" id="expand" aria-label="${full?'Exit expanded view':'Expand chart'}">${icon(full?'reduce':'expand')}</button>`;
 $('chartSummaryDetails').innerHTML=`<div class="tools"><div class="price">${single?price:'<span class="caption">'+(seriesLabel+basis)+'</span>'}</div>
 <div class="ranges">${['1M','3M','6M','YTD',...(start.slice(0,4)!==end.slice(0,4)?['All']:[])].map(r=>`<button data-range="${r}" class="${range===r?'active':''}">${r}</button>`).join('')}</div></div>
 ${single&&last?`<div class="caption seriesLabel" style="display:flex;align-items:center;gap:7px;margin-bottom:6px">${candles?'<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><path stroke="#009577" d="M5 0v15m-2-5h4V4H3Z" fill="#009577"/><path stroke="#de4459" d="M13 2v14m-2-4h4V6h-4Z" fill="#de4459"/></svg>':'<span style="width:19px;height:3px;background:'+keyColor(s)+';border-radius:3px"></span>'}${seriesLabel}${basis}</div>`:''}
 ${single?'':'<div class="chips">'+selected.map(x=>`<button class="chip" data-remove="${x}" aria-label="Remove ${x}">${dot(x)}${x} ${icon('x',12)}</button>`).join('')+'</div>'}`;
 const notes=[];
 if(candles){
  const missingBars=selected.some(s=>closes(s).some(([d])=>!daily(s,d)));
  if(missingBars)notes.push('Gray ticks show closes where daily ranges are unavailable. Try Refresh prices.');
 }
 const hasOptions=T.some(t=>selected.includes(underlying(t.s))&&(mode==='Separate'||!selected.includes(t.s)));
 $('optionSwitch').hidden=!hasOptions;
 $('optionSwitch').setAttribute('aria-checked',optionOverlay);
 $('optionSwitch').disabled=!marks;
 $('optKey').hidden=!hasOptions||!optionOverlay||!marks;
 if(hasOptions&&optionOverlay&&marks){
  const skipped=T.filter(t=>inside(t.date)&&selected.includes(underlying(t.s))&&(mode==='Separate'||!selected.includes(t.s))&&!D[underlying(t.s)].prices[t.date]);
  if(skipped.length)notes.push(skipped.length+' option order'+(skipped.length===1?' has':'s have')+' no underlying close. See trade history for details.');
 }
 const missing=selected.filter(v=>!closes(v).length);
 if(missing.length)notes.push('No closes in this range for '+missing.join(', ')+'. '+(mode==='% Change'?'Use price charts to see executions.':'Only trade markers are available.'));
 $('context').hidden=!notes.length;$('context').textContent=notes.join(' ');
 $('expand').onclick=expand;
 $('summary').querySelector('.ranges').prepend(fit.parentElement);
 document.querySelectorAll('[data-chart]').forEach(e=>e.onclick=()=>{
  candles=e.dataset.chart==='Candles';
  render();
 });
 document.querySelectorAll('[data-mode]').forEach(e=>e.onclick=()=>{
  if(single)singleScale=e.dataset.mode;
  else if(!candles)lineLayout=e.dataset.mode;
  render();
 });
 $('summary').querySelectorAll('[data-range]').forEach(e=>e.onclick=()=>preset(e.dataset.range));
 document.querySelectorAll('[data-remove]').forEach(e=>e.onclick=()=>toggle(e.dataset.remove));
 const fitSwitch=$('fitSignals');
 fitSwitch.setAttribute('aria-checked',!candles&&fitSignals);
 fitSwitch.disabled=candles||!marks;
 fitSwitch.title=candles?'Fit signals is available in line mode. Candle markers stay within the daily range.':fitSignals?'Markers at daily closes. Switch off for execution prices.':'Markers at weighted average execution prices. Switch on for daily closes.';
 $('tradeVolume').setAttribute('aria-checked',tradeVolume);
 $('volume').hidden=mode==='% Change'&&!single;$('volume').setAttribute('aria-checked',vol);$('markers').setAttribute('aria-checked',marks);
 const scaleSwitch=$('logScale'),percentAxis=mode==='% Change';
 scaleSwitch.disabled=percentAxis;
 scaleSwitch.setAttribute('aria-checked',!percentAxis&&logScale);
 $('logScaleControl').title=percentAxis?'Log scale is available in Price and Separate views.':'Use a logarithmic price axis. Equal percentage moves take up equal space.';
 $('key').innerHTML=['BUY','SELL'].map(side=>`<span class="legend"><svg width="18" height="18" viewBox="-10 -10 20 20">${badge(side,9)}</svg>${side==='BUY'?'Buys':'Sells'} <small>${current().filter(t=>t.side===side).length}</small></span>`).join('');
 buildPlots();
}
function optionBadge(side,half,label){
 const buy=side==='BUY',ink=buy?'#008461':'#d63651',dir=buy?1:-1;
 return `<rect class="outer" x="${-half}" y="-10" width="${half*2}" height="20" rx="10" fill="#f5efff" stroke="#8856d9" stroke-width="1.35"/>
  <g transform="translate(${11-half} 0)"><circle r="7" fill="${ink}"/><path d="M0 3.5V-3.5M-3-.4 0-3.5 3-.4" transform="scale(1 ${dir})" fill="none" stroke="white" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/></g>
  <text class="sideText optionText" text-anchor="middle" x="7" y="3.6">${label}</text>`;
}
function badge(side,r){
 const buy=side==='BUY';
 return `<circle class="outer" r="${r}" fill="${buy?'#008a65':'#d93651'}" stroke="white" stroke-width="1.7"/><path d="M0 4V-4M-3.5-.5 0-4 3.5-.5" transform="rotate(${buy?0:180}) scale(${r/10})" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" fill="none"/>`;
}
function details(ts){
 const d=ts[0].date;
 $('detail').innerHTML=`<div class="row"><h2>${when(d,true)}</h2><button data-close aria-label="Close">${icon('x')}</button></div><p>${ts.length} order${ts.length>1?'s':''} · Eastern time</p>`+ts.map(t=>`<div class="order"><div class="row"><strong class="label">${rowInstrument(t.s)} ${tag(t.side)}</strong><span>${t.time} ET</span></div><h3>${t.q}${isOption(t.s)?' contract'+(+t.q===1?'':'s'):''} × ${money(t.s,t.p,2,9)}${isOption(t.s)&&D[t.s].multiplier?' × '+D[t.s].multiplier:''}</h3>${isOption(t.s)?'<p>'+pretty(t.s)+' · '+when(D[t.s].expiry,true)+' · '+t.effect+'</p>':''}<p>Gross (USD) ${grossUsd(t)} · Fees ${money(t.s,t.fee)} · ${t.kind==='MKT'?'Market':t.kind==='LMT'?'Limit':t.kind} order</p>${underlying(t.s)&&D[underlying(t.s)].prices[d]?'<p>'+underlying(t.s)+' close on trade date · '+closePrice(underlying(t.s),D[underlying(t.s)].prices[d])+'</p>':''}<p>${isOption(t.s)?'Option close':'Daily close'} ${D[t.s].prices[d]?closePrice(t.s,D[t.s].prices[d]):'unavailable'}</p></div>`).join('');
 $('detail').showModal()
}
function buildPlots(){
 const separate=mode==='Separate';
 const groups=separate?selected.map(s=>[s]):[selected];
 const plots=groups.map(plotData);
 const leftPadding=Math.max(0,...plots.flatMap(({priceTags})=>priceTags.map(tag=>tag.width+10)));
 const sharedDays=candles&&plots.length>1?[...new Set(plots.flatMap(plot=>plot.days))].sort():null;
 const container=$('plots');
 const layout=separate?selected.map(s=>`<div class="stack"><div class="quote">${logo(s)}<strong>${s}</strong><span class="quoteDetails"></span></div></div>`).join(''):'<div></div>';
 if(plotLayout!==layout){
  container.innerHTML=layout;
  plotLayout=layout;
 }
 const syncGuide=(source,date)=>{
  guides.forEach((showGuide,i)=>{if(i!==source)showGuide?.(date)});
 };
 const guides=Array.from(container.children,(panel,i)=>{
  if(separate){
   const {s,ps}=plots[i].series[0];
   const last=ps.at(-1);
   panel.querySelector('.quoteDetails').innerHTML=last
    ?closePrice(s,last[1])+delta(change(ps[0][1],last[1]))+'<span>'+when(last[0])+'</span>'
    :'';
  }
  panel.querySelector('.canvas')?.remove();
  const canvas=document.createElement('div');
  canvas.className='canvas';
  panel.append(canvas);
  return draw(canvas,plots[i],i,leftPadding,sharedDays,syncGuide);
 });
}
// Short cubic handles soften turns without overshooting adjacent values.
function smoothLinePath(points){
 if(!points.length)return '';
 const pair=(x,y)=>x.toFixed(2)+','+y.toFixed(2);
 const slopes=points.slice(1).map(([x,y],i)=>{
  const width=x-points[i][0];
  return width?(y-points[i][1])/width:0;
 });
 const tangent=i=>{
  const left=slopes[i-1]??slopes[i],right=slopes[i]??left;
  return left*right>0?2*left*right/(left+right):0;
 };
 let path='M'+pair(...points[0]);
 for(let i=1;i<points.length;i++){
  const [x0,y0]=points[i-1],[x1,y1]=points[i],handle=(x1-x0)*.29;
  path+='C'+pair(x0+handle,y0+handle*tangent(i-1))+' '+pair(x1-handle,y1-handle*tangent(i))+' '+pair(x1,y1);
 }
 return path;
}
function axisStep(min,max,count){
 const raw=(max-min)/count,mag=10**Math.floor(Math.log10(raw));
 return [1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*mag>=raw)*mag;
}
function priceTicks(min,max,count,logarithmic){
 const first=logarithmic?10**min:min,last=logarithmic?10**max:max;
 if(logarithmic&&max-min>=1){
  const stride=Math.max(1,Math.ceil((max-min)/count));
  const multiples=stride===1&&max-min<count/2?[1,2,5]:[1];
  const ticks=[];
  for(let exp=Math.floor(min/stride)*stride;exp<=max;exp+=stride){
   for(const factor of multiples){
    const price=factor*10**exp;
    if(price>=first&&price<=last)ticks.push(price);
   }
  }
  return ticks;
 }
 const step=axisStep(first,last,count);
 const ticks=[];
 for(let k=Math.ceil(first/step);k<=Math.floor(last/step);k++)ticks.push(k*step);
 return ticks;
}
function plotData(syms){
 const S=syms[0],one=syms.length===1,pct=mode==='% Change';
 const series=syms.map(s=>({s,ps:closes(s)})),basePrices=Object.fromEntries(series.map(({s,ps})=>[s,ps[0]?.[1]]));
 const num=(s,p)=>pct?change(basePrices[s],p):+p;
 const entries=one&&(!pct||basePrices[S])?averageEntries.get(S)??[]:[];
 const priceTags=entries.map(({side,price})=>{
  const name=entries.length>1?'AVG '+side.toUpperCase():'AVG';
  const value=money(S,price,1);
  return {name,value,ordinate:num(S,price),width:Math.ceil(7.3*Math.max(name.length,value.length)+10),height:28,
   color:darkMode()?'#bac5da':'#53637f',title:`Average entry price · ${side} · ${value} · Full trade history`};
 });
 const last=series[0].ps.at(-1);
 if(one&&last){
  const [date,close]=last,ordinate=num(S,close);
  const value=pct?percent(ordinate):closePrice(S,close);
  priceTags.push({value,ordinate,width:Math.max(50,Math.ceil(7.3*value.length+12)),height:22,
   color:keyColor(S),date,title:`Closing price · ${closePrice(S,close)} · ${when(date,true)}`});
 }
 // Overlay copies retain the premium in t.p. Only their plotted ordinate uses the underlying close.
 const trades=marks||tradeVolume?current().flatMap(t=>{
  if(syms.includes(t.s)&&(!pct||basePrices[t.s]))return [t];
  const root=onUnderlying(t,syms);
  return root&&D[root].prices[t.date]?[{...t,under:root}]:[];
 }):[];
 // Keep an execution date even if its quote is missing.
 const days=[...new Set([...series.flatMap(({ps})=>ps.map(([d])=>d)),...trades.map(t=>t.date)])].sort();
 return {syms,series,pct,num,priceTags,trades,days};
}
function draw(el,plot,id,leftPadding,sharedDays,syncGuide){
 const {syms,series,pct,num,priceTags,trades}=plot;
 if(syms.length>1&&marks){
  const count=current().length;
  // Quantity labels need extra rows in narrow comparison charts.
  const dense=count>30&&el.clientWidth<600;
  if(dense||(syms.length>3&&(el.clientWidth<600||count>60))){
   const perOrder=dense?Math.max(7.5,2800/el.clientWidth):7.5;
   el.style.minHeight=Math.min(620,Math.max(335,count*perOrder))+'px';
  }
 }
 const W=el.clientWidth,H=el.clientHeight;
 if(W<100)return;
 const S=syms[0],one=syms.length===1,showVol=vol&&one,small=W<540;
 const l=Math.max(small?61:74,leftPadding),r=W-12,top=18,base=H-35;
 const A=day(a),B=day(b);

 const orders=marks?trades:[];
 // Keep contracts and shares separate, including option overlays.
 const byDay=new Map();
 let peak=0;
 if(tradeVolume)for(const t of trades){
  if(!byDay.has(t.date))byDay.set(t.date,new Map());
  const instruments=byDay.get(t.date);
  if(!instruments.has(t.s))instruments.set(t.s,{BUY:0,SELL:0});
  const totals=instruments.get(t.s);
  totals[t.side]+=Number(t.q);
  peak=Math.max(peak,totals.BUY+totals.SELL);
 }
 const tradeHeight=peak?Math.round(H*(showVol ? .10 : .16)):0;
 const marketBase=base-tradeHeight;
 const bottom=marketBase-(showVol?Math.round(H*(peak ? .12 : .16)):8);
 const groups=[];
 for(const t of orders){
  let g=groups.find(g=>g.date===t.date&&g.side===t.side&&
   (t.under?g.under===t.under&&D[t.s].right===D[g.s].right:g.s===t.s&&!g.under));
  if(g)g.ts.push(t);else groups.push({...t,ts:[t]});
 }
 // Candle comparisons share one slot per session across all securities.
 const days=sharedDays??plot.days;
 const useBars=candles&&one&&days.length>0;
 const sessions=new Map(days.map((date,i)=>[date,i]));
 const pitch=(r-l)/Math.max(1,days.length);
 const x=d=>useBars?l+(sessions.get(d)+.5)*pitch:B===A?(l+r)/2:l+(day(d)-A)*(r-l)/(B-A);
 const values=series.flatMap(({s,ps})=>ps.map(([,p])=>num(s,p)));
 if(useBars)for(const [d] of series[0].ps){
  const bar=daily(S,d);
  if(bar)values.push(...bar.map(p=>num(S,p)));
 }
 if(!values.length&&!trades.length&&!priceTags.length){el.innerHTML='<div class="nothing">No market closes in this range. Choose a wider date range.</div>';return}
 if(!values.length&&!orders.length)values.push(...trades.map(t=>Number(t.p)));
 values.push(...groups.map(g=>num(g.under||g.s,signalPrice(g,useBars))));
 values.push(...priceTags.map(tag=>tag.ordinate));
 const wantsLog=logScale&&!pct;
 const logarithmic=wantsLog&&values.every(v=>Number.isFinite(v)&&v>0);
 const scale=logarithmic?Math.log10:v=>v;
 const scaled=values.map(scale);
 let min=Math.min(...scaled),max=Math.max(...scaled);
 const spread=max-min||(logarithmic?.05:Math.max(.05,Math.abs(min)*.025));
 // Reserve space for labels above sales and below purchases, outside the volume bars.
 const crowded=orders.length>(small?14:32)&&!one;
 const plotH=bottom-top;
 const upper=orders.some(t=>t.side==='SELL')?Math.max(21,plotH*.08):plotH*.08;
 const lower=orders.some(t=>t.side==='BUY')?Math.max(small?48:39,plotH*(crowded ? (small||orders.length>60 ? .29 : .17) : .10)):plotH*.10;
 const perPixel=spread/Math.max(1,plotH-upper-lower);
 max+=perPixel*upper;min-=perPixel*lower;
 const y=v=>top+(max-scale(v))*plotH/(max-min);
 const ticks=priceTicks(min,max,Math.max(3,Math.floor(plotH/48)),logarithmic);
 const axis=v=>{
  const label=v.toLocaleString('en-US',{maximumSignificantDigits:12})+(pct?'%':'');
  return label.length*7+10<=l?label:v.toExponential(3)+(pct?'%':'');
 };
 let svg='',lines='',leaders='',anchors='',pins='',labels='',axes=[];
 const line=(x1,y1,x2,y2,c,w=1,dash='')=>`<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash}"/>`;
 const txt=(x,y,v,anchor='middle',c='')=>`<text class="${c}" text-anchor="${anchor}" x="${x}" y="${y}">${v}</text>`;
 const tags=priceTags.slice();
 tags.sort((a,b)=>b.ordinate-a.ordinate);
 let edge=top;
 for(const tag of tags){
  tag.y=y(tag.ordinate);
  tag.top=Math.max(edge,tag.y-tag.height/2);
  edge=tag.top+tag.height+3;
 }
 edge=bottom;
 for(let i=tags.length-1;i>=0;i--){
  const tag=tags[i];
  tag.top=Math.min(tag.top,edge-tag.height);
  edge=tag.top-3;
 }
 const tagRight=l-8;
 for(const {name,value,color,width,height,y:py,top:tagTop,date,title} of tags){
  const left=tagRight-width,center=tagTop+height/2,tx=left+width/2;
  labels+=`<g role="img" aria-label="${title}"><title>${title}</title>`;
  labels+=line(date?x(date):r,py,l,py,color,1,'4 3')+line(l,py,tagRight,center,color)
   +`<rect x="${left}" y="${tagTop}" width="${width}" height="${height}" rx="5" fill="${color}"/>`
   +(name?txt(tx,tagTop+11,name,'middle','last entryName'):'')+txt(tx,center+(name?10:4),value,'middle','last')+'</g>';
 }
 let previousTickY=Infinity;
 for(const tick of ticks){
  const py=y(tick);
  if(logarithmic&&previousTickY-py<24)continue;
  previousTickY=py;
  svg+=line(l,py,r,py,tick===0?'#b8c2d6':'#e0e5ef',1,'4 4');
  if((!pct||tick>=-100)&&tags.every(tag=>py<tag.top-9||py>tag.top+tag.height+9))axes.push(txt(tagRight,py+4,axis(tick),'end'))
 }
 if(wantsLog)svg+=txt(l,12,logarithmic?'Log scale':'Linear scale · Log scale requires positive prices','start');
 svg+=line(l,base,r,base,'#e1e6f0');
 const width=r-l;
 const newYears=januaryDates(useBars?days[0]:a,useBars?days.at(-1):b),yearCenters=[];
 if(useBars&&a.endsWith('-01-01')&&days[0].slice(0,4)===a.slice(0,4)&&days[0]!==a)newYears.unshift(a);
 for(const d of newYears){
  const u=useBars?l+days.findIndex(date=>date>=d)*pitch:x(d),cx=Math.max(l+24,Math.min(r,u));
  svg+=line(u,top,u,base,'#a9b8de',1,'3 4');
  if(yearCenters.length&&cx-yearCenters.at(-1)<78)continue;
  yearCenters.push(cx);
  svg+=txt(cx,H-11,when(d,true),'middle','yearLabel');
 }
 const awayFromYear=u=>yearCenters.every(cx=>Math.abs(cx-u)>=(small?54:64));
 if(useBars){
  const count=Math.min(days.length-1,Math.max(1,Math.floor(width/78)));
  for(let i=0;i<=count;i++){
   const d=days[Math.round(i*(days.length-1)/(count||1))],u=x(d);
   if(awayFromYear(u))svg+=txt(u,H-11,when(d),u<l+20?'start':'middle');
  }
 }else if(B-A>120){
  const multi=a.slice(0,4)!==b.slice(0,4);
  const months=(Number(b.slice(0,4))-Number(a.slice(0,4)))*12+Number(b.slice(5,7))-Number(a.slice(5,7))+1;
  const skip=Math.max(1,Math.ceil(months*(multi?68:41)/width));
  for(let n=0;n<months;n+=skip){
   const date=new Date(a.slice(0,7)+'-01T00:00:00Z');date.setUTCMonth(date.getUTCMonth()+n);
   const d=date.toISOString().slice(0,10);
   if(!inside(d)||!awayFromYear(x(d)))continue;
   svg+=txt(x(d),H-11,when(d).split(' ')[0]+(multi?" ’"+d.slice(2,4):''),n===0&&multi?'start':'middle');
  }
 }else{
  const count=Math.max(1,Math.floor(width/78));
  for(let j=0;j<=Math.min(count,B-A);j++){
   const d=iso(A+Math.round(j*(B-A)/Math.min(count,B-A||1)));
   if(awayFromYear(x(d)+(!j&&A!==B?18:0)))svg+=txt(x(d),H-11,when(d),!j&&A!==B?'start':'middle')
  }
 }
 if(showVol){
  const vs=D[S].vol,maxV=Math.max(1,...series[0].ps.map(([d])=>vs[d]||0));
  const bw=Math.min(13,Math.max(1,.8*(useBars?pitch:width/(B-A+1))));
  for(const [d] of series[0].ps){let h=(marketBase-bottom-4)*(vs[d]||0)/maxV;
   svg+=`<rect x="${x(d)-bw/2}" y="${marketBase-h}" width="${bw}" height="${h}" rx=".6" fill="${useBars?barColor(daily(S,d)):'#c6d3f5'}" opacity="${useBars ? .38 : 1}"/>`}
 }
 if(peak){
  svg+=line(l,marketBase,r,marketBase,'#e1e6f0');
  svg+=txt(tagRight,base-tradeHeight/2+4,'Trades','end');
  if(showVol)svg+=txt(tagRight,(marketBase+bottom)/2+4,'Market','end');
  const slot=useBars?pitch:width/(B-A+1);
  for(const [d,instruments] of byDay){
   const span=Math.min(14*instruments.size,Math.max(3,slot*.8));
   const bw=span/instruments.size;
   let left=x(d)-span/2;
   for(const totals of instruments.values()){
    let y0=base;
    for(const side of ['BUY','SELL']){
     if(!totals[side])continue;
     const h=Math.max(2,(tradeHeight-6)*totals[side]/peak);
     y0-=h;
     svg+=`<rect class="tradeBar" data-date="${d}" x="${left}" y="${y0}" width="${bw}" height="${h}" rx=".6" fill="${side==='BUY'?'#008a65':'#d93651'}"/>`;
    }
    left+=bw;
   }
  }
 }
 for(const {s,ps} of series){
  if(!ps.length)continue;
  const col=keyColor(s),p=ps.map(([d,v])=>[x(d),y(num(s,v))]),path=useBars?'':smoothLinePath(p);
  const [ex,ey]=p.at(-1);
  if(one){
   if(!useBars)lines+=`<defs><linearGradient id="wash${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".32"/><stop offset="1" stop-color="${col}" stop-opacity=".02"/></linearGradient></defs><path d="${path} L${ex},${bottom} L${p[0][0]},${bottom}Z" fill="url(#wash${id})"/>`;
  }
  if(useBars){
   const space=pitch;
   const body=Math.min(19,Math.max(.65,space*.69));
   const wick=Math.min(1.45,Math.max(.55,body*.55));
   for(const [d,v] of ps){
    const bar=daily(s,d),px=x(d),ink=barColor(bar);
    if(!bar){
     lines+=line(px-body/2,y(num(s,v)),px+body/2,y(num(s,v)),ink,2);
     continue;
    }
    const [open,high,low,close]=bar.map(value=>y(num(s,value)));
    const h=Math.max(1,Math.abs(close-open));
    lines+=`<g class="candle" data-day="${d}" fill="${ink}">${line(px,high,px,low,ink,wick)}<rect x="${px-body/2}" y="${(open+close-h)/2}" width="${body}" height="${h}" rx="${Math.min(.9,body*.08)}"/></g>`;
   }
  }else lines+=`<path d="${path}" stroke="${col}" stroke-width="${one?2.25:1.9}" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="${ex}" cy="${ey}" r="4.3" stroke="white" stroke-width="1.6" fill="${col}"/>`;
 }
 // Keep the execution point fixed. Only the label is allowed to move.
 const overlaid=groups.some(g=>g.under);
 const compact=small||!one||groups.length>(overlaid?Math.max(16,width/42):Math.max(9,width/67));
 const high=10;
 const points=groups.map((g,i)=>{
  const ordinate=num(g.under||g.s,signalPrice(g,useBars));
  const sessions=[...new Set(g.ts.map(extendedSession).filter(Boolean))];
  const qty=formatQuantity(tradeQuantity(g));
  const label=isOption(g.s)?D[g.s].right+' '+qty:qty;
  const half=(g.under?14:13)+Math.ceil(label.length*3.6);
  return {i,half,label,qty,px:x(g.date),py:y(ordinate),dir:g.side==='BUY'?1:-1,sessions,extended:sessions.length>0};
 });
 const placed=[];
 // Clip a segment to a rectangle, including steep moves between daily closes.
 function crosses(x1,y1,x2,y2,left,right,upper,lower){
  if(x1>x2)return crosses(x2,y2,x1,y1,left,right,upper,lower);
  if(x2<left||x1>right||Math.max(y1,y2)<upper||Math.min(y1,y2)>lower)return false;
  if(x1===x2)return true;
  const slope=(y2-y1)/(x2-x1);
  const a=y1+Math.max(0,left-x1)*slope,b=y2+Math.min(0,right-x2)*slope;
  return Math.min(a,b)<=lower&&Math.max(a,b)>=upper;
 }
 const segments=[];
 for(const {s,ps} of series){
  let prev;
  for(const [d,v] of ps){
   const u=x(d),w=y(num(s,v));
   if(useBars){
    const bar=daily(s,d);
    if(bar){
     const halfBody=Math.min(9.5,pitch*.345);
     segments.push([u,y(num(s,bar[1])),u,y(num(s,bar[2]))]);
     for(const edge of [u-halfBody,u+halfBody])segments.push([edge,y(num(s,bar[0])),edge,y(num(s,bar[3]))]);
    }
    continue;
   }
   if(prev)segments.push([prev[0],prev[1],u,w]);
   prev=[u,w];
  }
  if(prev)segments.push([prev[0],prev[1],prev[0],prev[1]]);
 }
 // Index the price segments by chart tile so a label only tests the lines
 // it could touch, even with many symbols visible. Include session badges.
 const tile=32,cols=Math.ceil(W/tile),tiles=[];
 const padX=Math.max(high,...points.map(p=>p.half))+10,padY=high+10;
 if(points.length)for(const seg of segments){
  const [x1,y1,x2,y2]=seg;
  const col=Math.max(0,Math.floor((x1-padX)/tile)),end=Math.min(cols-1,Math.floor((x2+padX)/tile));
  const row=Math.max(0,Math.floor((Math.min(y1,y2)-padY)/tile)),last=Math.floor((Math.max(y1,y2)+padY)/tile);
  for(let i=row;i<=last;i++)for(let j=col;j<=end;j++)(tiles[i*cols+j]??=[]).push(seg);
 }
 function intersects(x1,y1,x2,y2,x3,y3,x4,y4){
  const side=(a,b,c,d,x,y)=>(c-a)*(y-b)-(d-b)*(x-a);
  return side(x1,y1,x2,y2,x3,y3)*side(x1,y1,x2,y2,x4,y4)<0&&
         side(x3,y3,x4,y4,x1,y1)*side(x3,y3,x4,y4,x2,y2)<0;
 }
 const limit=bottom+2;
 // Prefer buys below and sells above, but let a short clear connector
 // on the other side beat a long detour.
 function place(pt){
  const {px,py,dir,half}=pt;
  const left=half+(pt.sessions.length>1?7:0),right=half+(pt.extended?7:0);
  const above=high+(pt.extended?7:0);
  const minX=l+left+1,maxX=r-right-1;
  const startX=Math.max(minX,Math.min(maxX,px));
  const reach=crowded?200:96;
  const nearby=one&&!useBars&&segments.filter(([x1,,x2])=>x1<startX+reach+right+3&&x2>startX-reach-left-3);
  let best,score=Infinity;
  function consider(cx,cy){
   if(cx<minX||cx>maxX||cy<above+2||cy>limit-high)return;
   const dx=cx-px,dy=cy-py,dist=Math.hypot(dx,dy);
   let cost=dist+.32*Math.abs(dx)+(dy*dir<0?12:0);
   // A side connector ends at the near edge of a wide label.
   if(Math.abs(dy)<=10)cost-=(half-high)*.6;
   // In a dense comparison, crossing a line can be preferable to
   // sending a tag several rows away from its trade.
   cost+=Math.max(0,dist-50)**2/16;
   if(cost>=score)return;
   const L=cx-left,R=cx+right,U=cy-above,B=cy+high;
   for(const p of placed){
    const gap=Math.max(L-p.R,p.L-R,U-p.B,p.U-B);
    if(gap<4)cost+=gap<1?10000:40;
    if(cost>=score)return;
   }
   if(points.some(p=>p.px>L-6&&p.px<R+6&&p.py>U-6&&p.py<B+6))cost+=5000;
   if(cost>=score)return;
   const local=tiles[Math.floor(cy/tile)*cols+Math.floor(cx/tile)];
   if(local?.some(([a,b,c,d])=>crosses(a,b,c,d,L-3,R+3,U-3,B+3)))cost+=compact?65:100;
   if(cost>=score)return;
   // Ignore the first few pixels where the connector leaves the dot.
   if(nearby){
    const sx=px+dx*7/dist,sy=py+dy*7/dist;
    if(nearby.some(([a,b,c,d])=>intersects(sx,sy,cx,cy,a,b,c,d)))cost+=32;
   }
   for(const p of placed){
    if(cost>=score)return;
    if(crosses(px,py,cx,cy,p.L-2,p.R+2,p.U-2,p.B+2)||
       crosses(p.px,p.py,p.cx,p.cy,L-2,R+2,U-2,B+2))cost+=crowded?65:190;
    if(intersects(px,py,cx,cy,p.px,p.py,p.cx,p.cy))cost+=crowded?35:100;
    if(Math.abs(p.px-px)<half&&Math.abs(p.py-py)<high*3&&dx*(p.cx-p.px)>0)cost+=10;
   }
   if(cost<score){best={cx,cy,L,R,U,B};score=cost}
  }
  for(let dy=high+12;dy<Math.min(limit,score);dy+=compact?6:4){
   for(let dx=0;dx<=reach&&dx<score;dx+=compact?6:5){
    for(const cx of dx?[startX-dx,startX+dx]:[startX]){
     consider(cx,py+dir*dy);
     consider(cx,py-dir*dy);
     if(dy===high+12&&Math.abs(cx-px)>=half+10){
      consider(cx,py);
      consider(cx,py+10);
      consider(cx,py-10);
     }
    }
   }
  }
  return {best,score};
 }
 // Secure short placements first. In compact mode use a single pass,
 // reserving space for wide quantities before filling smaller gaps.
 function priority(pt){
  if(!compact)return place(pt).score;
  if(crowded)return -pt.half;
  return pt.dir>0?limit-pt.py:pt.py;
 }
 const order=points.map(pt=>({pt,rank:priority(pt)})).sort((a,b)=>a.rank-b.rank);
 for(const {pt} of order){
  Object.assign(pt,place(pt).best);
  placed.push(pt);
 }
 for(const {i,px,py,cx,cy,dir,sessions,half,label,qty} of points){
  const sessionBadge=sessions.map((session,j)=>{
   const sunrise=session==='Pre-market';
   const glyph=sunrise?
    '<path d="M-3.5 2A3.5 3.5 0 0 1 3.5 2Z" fill="#ffb331"/><path d="M-4.6 2.5H4.6M0-3V-4.7M-3.2-1.8L-4.3-3M3.2-1.8L4.3-3" stroke="#ffe199" stroke-width="1.25" stroke-linecap="round"/>':
    '<path d="M-1 -4.4A4.5 4.5 0 1 0 4.4 1A4.2 4.2 0 0 1 -1 -4.4" fill="#78b6ff"/>';
   return `<g class="${sunrise?'sessionSunrise':'sessionMoon'}" transform="translate(${(half-1)*(j?-1:1)},${1-high})" aria-hidden="true">
    <circle r="7" fill="#22283c" stroke="white" stroke-width="1.2"/>${glyph}</g>`;
  }).join('');
  const g=groups[i],buy=dir===1,color=g.under?(darkMode()?'#bc94ff':'#7b42c9'):buy?'#008a65':'#d93651';
  const face=g.under?optionBadge(g.side,half,label):
   `<rect class="outer" x="${-half}" y="-10" width="${half*2}" height="20" rx="6" fill="${color}" stroke="white" stroke-width="1.6"/>
    <path d="M0 4V-4M-3.5-.5 0-4 3.5-.5" transform="translate(${(compact?8:10)-half} 0) scale(1 ${dir})" fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"/>
    <text class="sideText" x="5.5" y="3.6" text-anchor="middle">${label}</text>`;
  const stem=`M${px} ${py} L${cx} ${cy}`;
  leaders+=`<g class="stem" data-pin="${i}" stroke-linecap="round">
    <path d="${stem}" stroke="white" stroke-width="3.5"/><path d="${stem}" stroke="${color}" stroke-width="1.5"/>
    <path d="${stem}" stroke="transparent" stroke-width="7"/></g>`;
  anchors+=`<g class="anchor" data-pin="${i}"><circle cx="${px}" cy="${py}" r="6.5" fill="transparent"/>
    ${g.under?`<rect class="execution optionAnchor" x="${px-4.4}" y="${py-4.4}" width="8.8" height="8.8" rx="1.3" transform="rotate(45 ${px} ${py})" fill="${color}" stroke="white" stroke-width="1.5"/>`:`<circle class="execution" cx="${px}" cy="${py}" r="4" fill="${color}" stroke="white" stroke-width="1.6"/>`}</g>`;
  pins+=`<g class="pin${g.under?' optionPin':''}" tabindex="0" role="button" aria-label="${g.under?pretty(g.s)+' option on '+g.under:g.s} ${g.side} ${quantity({s:g.s,q:qty})} ${when(g.date)} · ${g.ts.length} ${g.ts.length===1?'order':'orders'}${sessions.length?' · '+sessions.join(' and '):''}" data-pin="${i}" transform="translate(${cx},${cy})">${face}${sessionBadge}</g>`;
 }
 el.innerHTML=`<svg width="${W}" height="${H}" aria-label="${syms.join(', ')} price chart · ${pct?'Percentage change':logarithmic?'Log scale':'Linear scale'}">${svg+lines+axes.join('')+labels}<g id="cross${id}" pointer-events="none"></g>${leaders}${anchors}${pins}</svg><div class="tip"></div>`;
 const tip=el.querySelector('.tip'),cross=$('cross'+id);
 let active=-1;
 function highlight(index){
  if(active===index)return;
  if(active!==-1)el.querySelectorAll('.linked').forEach(e=>e.classList.remove('linked'));
  active=index;
  if(index!==-1)el.querySelectorAll('[data-pin="'+index+'"]').forEach(e=>e.classList.add('linked'));
 }
 const guideLine=px=>line(px,top,px,base,'#8595b0',1,'4 3');
 function hide(){
  tip.style.display='none';cross.innerHTML='';highlight(-1);
  syncGuide(id);
 }
 function show(d,focus,volumeOnly=false){
  const px=x(d),dayTrades=focus?focus.ts:trades.filter(t=>t.date===d);
  const tr=volumeOnly||!marks?[]:dayTrades;
  const index=focus?groups.indexOf(focus):-1;
  highlight(index);
  let html='<strong>'+when(d,true)+'</strong>',guide=guideLine(px);
  const visible=volumeOnly?[]:syms.filter(s=>(!focus||s===(focus.under||focus.s))&&(D[s].prices[d]||tr.some(t=>t.s===s)));
  const dense=visible.length>5;
  html+='<div class="'+(dense?'dense':'')+(dense&&W>620?' quoteGrid':'')+'">';
  for(const s of visible){
   const v=D[s].prices[d];
   const quote=useBars&&!pct&&!tr.some(t=>t.under===s)?'':v?closePrice(s,v)+(tr.some(t=>t.under===s)?' stock close':pct?' ('+percent(num(s,v))+')':dense?'':isOption(s)?' premium':' close'):'';
   html+=`<div class="quoteBlock"><div class="quoteLine">${dot(s)}${symbolRoot(s)} ${typeTag(s)}<span>${quote}</span></div>`;
   if(isOption(s))html+='<div class="contractText">'+contractText(s)+'</div>';
   if(useBars){
    const bar=daily(s,d);
    if(bar)html+='<div class="ohlc">'+['Open','High','Low','Close'].map((label,i)=>'<span>'+label+' <b>'+closePrice(s,bar[i])+'</b></span>').join('')+'</div>';
    else html+='<div class="tipVolume">Daily range unavailable</div>';
   }
   if(focus&&!focus.under){
    const execution=executionPrice(focus);
    const plotted=signalPrice(focus,useBars);
    if(useBars&&plotted!==execution){
     const boundary=plotted<execution?'high':'low';
     html+='<div class="tipVolume">Execution outside daily range · Marker at '+boundary+' '+closePrice(s,plotted)+'</div>';
    }else if(!useBars&&fitSignals&&v!=null){
     html+='<div class="tipVolume">Marker at daily close</div>';
    }
    if(focus.ts.length>1&&(useBars||!fitSignals||v==null)){
     html+='<div class="tipVolume">Weighted average execution · '+money(s,execution,2,6)+'</div>';
    }
   }
   const matched=tr.filter(t=>(t.under||t.s)===s);
   let lastContract='';
   for(const t of matched){
    if(t.under&&t.s!==lastContract){
     html+='<div class="overlayContract">'+typeTag(t.s)+' '+contractText(t.s)+'</div>';
     lastContract=t.s;
    }
    const effect=isOption(t.s)&&t.effect?' to '+t.effect.toLowerCase():'';
    const session=extendedSession(t);
    html+=`<div class="tradeTip" style="color:${t.side==='BUY'?'#6ceabf':'#ff9baf'}">${t.side==='BUY'?'Buy':'Sell'}${effect} · ${quantity(t)} × ${money(t.s,t.p,2,9)}${t.under?' premium':''}</div><div class="tipVolume" style="margin-top:0">${t.time} ET${session?' · '+session:''}</div>`;
   }
   html+='</div>';
   if(v&&!useBars)guide+=`<circle cx="${px}" cy="${y(num(s,v))}" r="4" fill="${keyColor(s)}" stroke="white" stroke-width="1.5"/>`;
  }
  html+='</div>';
  if(showVol&&!focus&&D[S].vol[d]!=null)html+='<div class="tipVolume">Market volume · '+D[S].vol[d].toLocaleString('en-US')+'</div>';
  if((volumeOnly||!marks)&&byDay.has(d))for(const [s,totals] of byDay.get(d)){
   const summary=['BUY','SELL'].filter(side=>totals[side]).map(side=>
    (side==='BUY'?'Bought ':'Sold ')+quantity({s,q:formatQuantity(totals[side])}));
   html+='<div class="tipVolume">'+escapeText(isOption(s)?s:pretty(s))+' · '+summary.join(' · ')+'</div>';
  }
  if(dayTrades.length)html+=`<div class="tipTradeTotal"><span>Total volume traded</span><b>${totalTradeVolume(dayTrades)}</b></div>`;
  cross.innerHTML=guide;tip.classList.toggle('signalTip',!!focus);tip.innerHTML=html;tip.style.display='block';
  const {width:tw,height:th}=tip.getBoundingClientRect();
  const clamp=(n,max)=>Math.max(0,Math.min(n,max));
  let best=Infinity;
  // Keep trade tooltips adjacent to the badge, even in a crowded cluster.
  const activePin=points[index];
  const center=activePin?.cy??H/2;
  const cx=activePin?.cx??px;
  const half=activePin?.half??high,extra=activePin?.extended?7:0;
  const xs=focus?[cx+half+extra+12,cx-half-tw-12,cx-tw/2,cx-tw+16,cx-16]:[px+20,px-tw-20];
  const ys=focus?[center-th/2,center+high+12,center-high-extra-th-12,center-16,center-th+16]:[center-th/2,center+22,center-th-22,6,base-th-4];
  let leftPx,topPx;
  for(const left of xs)for(const upper of ys){
   const u=clamp(left,W-tw);
   const needsRoom=focus&&cx-half-tw-12<0&&cx+half+extra+12+tw>W&&center-high-extra-th-12<0&&center+high+12+th>H;
   const v=needsRoom?center-high-extra-th-12:clamp(upper,(focus?H:base)-th-4);
   let score=Math.abs(u+tw/2-cx)*.15+Math.abs(v+th/2-center)*.14;
   if(v+th>bottom+8)score+=16;
   if(px>u-8&&px<u+tw+8)score+=focus?8:120;
   const hits=(x,y,w,h)=>x>u-w-4&&x<u+tw+w+4&&y>v-h-4&&y<v+th+h+4;
   for(const p of points){
    const badgeHit=hits(p.cx,p.cy,p.half,high)||p.sessions.some((_,j)=>hits(p.cx+(p.half-1)*(j?-1:1),p.cy-high+1,7,7));
    if(p.i===index){
     if(badgeHit)score+=100000;
     if(hits(p.px,p.py,4,4))score+=10000;
     if(crosses(p.px,p.py,p.cx,p.cy,u,u+tw,v,v+th))score+=500;
    }else if(badgeHit||hits(p.px,p.py,4,4))score+=focus?30:180;
   }
   if(score<best&&segments.some(([a,b,c,d])=>crosses(a,b,c,d,u,u+tw,v,v+th)))score+=40;
   if(score<best){best=score;leftPx=u;topPx=v}
  }
  tip.style.left=leftPx+'px';tip.style.top=topPx+'px';
  syncGuide(id,d);
 }

 function hover(e){
  const pin=e.target.closest('[data-pin]');
  if(pin){let g=groups[pin.dataset.pin];show(g.date,g);return}
  const bar=e.target.closest('.tradeBar');
  if(bar){show(bar.dataset.date,null,true);return}
  const px=e.clientX-el.getBoundingClientRect().left;
  if(!days.length||px<l-5||px>r+6){hide();return}
  if(useBars){show(days[Math.max(0,Math.min(days.length-1,Math.floor((px-l)/pitch)))]);return}
  show(days.reduce((p,d)=>Math.abs(x(d)-px)<Math.abs(x(p)-px)?d:p));
 }
 el.onpointermove=hover;el.onpointerleave=hide;
 el.onclick=e=>{
  const pin=e.target.closest('[data-pin]');if(!pin){hover(e);return}
  const g=groups[pin.dataset.pin];hide();details(g.ts);
 };
 el.querySelectorAll('.pin').forEach(p=>{
  const g=groups[p.dataset.pin];
  p.onfocus=()=>show(g.date,g);p.onblur=hide;
  p.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();p.dispatchEvent(new MouseEvent('click',{bubbles:true}))}}
 });
 return date=>{
  tip.style.display='none';highlight(-1);
  cross.innerHTML=date?guideLine(x(date)):'';
 };
}
function drawPerformancePlot(el,points,indexName,{lo:first,hi:last},opening,flows,currency){
 const series=[{key:'holding',label:indexName,color:'trading'},{key:'trading',label:'Account',color:'holding'}]
  .map(line=>({...line,points:points.filter(point=>point[line.key]!=null)}));
 const width=el.clientWidth,height=points.length?222:0,volumeBottom=height+65;
 const axisLeft=88;
 const plotLeft=axisLeft+8;
 const pitch=(width-8-plotLeft)/(last-first);
 const x=d=>plotLeft+(day(d)-first)*pitch;
 let low=0,high=0;
 for(const {holding,trading} of points){
  low=Math.min(low,holding??0,trading??0);
  high=Math.max(high,holding??0,trading??0);
 }
 const pad=Math.max(.01,(high-low)*.08);
 low-=pad;high+=pad;
 const y=v=>16+(height-24)*(high-v)/(high-low);
 const tickLabel=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
 const grid=points.length?priceTicks(low,high,5,false).map(v=>`
  <path d="M${axisLeft} ${y(v)}H${width}" stroke="${v?'var(--line)':'var(--gray)'}" stroke-dasharray="${v?'3 4':'none'}"/>
  <text x="${axisLeft-8}" y="${y(v)+4}" text-anchor="end">${tickLabel.format(v||0)}%</text>`).join(''):'';
 const startDate=iso(first+Number(opening)),endDate=iso(last);
 const startMonth=startDate.slice(0,7),endMonth=endDate.slice(0,7);
 const firstYear=Number(startDate.slice(0,4)),lastYear=Number(endDate.slice(0,4));
 const dates=[iso(first)];
 for(let year=firstYear;year<=lastYear;year++){
  const january=year+'-01-01',month=january.slice(0,7);
  if(month<=startMonth||month>=endMonth)continue;
  if(x(january)-x(dates.at(-1))>=60&&x(endDate)-x(january)>=80)dates.push(january);
 }
 if(endMonth!==startMonth)dates.push(endDate);
 const monthLabel=new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
 const labels=dates.map((d,i)=>{
  const px=x(d);
  const label=monthLabel.format(new Date(i===0?startDate:d));
  const anchor=px<40?'start':px>width-40?'end':'middle';
  return `<text x="${px}" y="${volumeBottom+18}" text-anchor="${anchor}">${label}</text>`;
 }).join('');
 const traces=series.map(({key,color,points})=>{
  const line=smoothLinePath(points.map(p=>[x(p.date),y(p[key])]));
  const markers=points.filter(p=>points.length===1||(key==='trading'&&p.reported)).map(p=>
   `<circle cx="${x(p.date)}" cy="${y(p[key])}" r="4" fill="var(--${color})" stroke="var(--surface,white)" stroke-width="1.5"/>`).join('');
  return `<path d="${line}" fill="none" stroke="var(--${color})" stroke-width="2.4" stroke-dasharray="${color==='trading'?'6 4':'none'}"/>${markers}`;
 }).join('');
 const barWidth=Math.min(14,Math.max(8,pitch*.8));
 const minBarHeight=6;
 const flowTypes=[{key:'deposits',label:'Deposits'},{key:'withdrawals',label:'Withdrawals'}];
 const groups=accountPerformance.groupCashFlows(flows,x,barWidth+3);
 const peak=groups.reduce((max,{totals:{deposits,withdrawals}})=>Math.max(max,(deposits??0)+(withdrawals??0)),0);
 const flowLabels=(totals,incomplete)=>flowTypes.filter(({key})=>totals[key]!==undefined).map(({key,label})=>{
  const volume=totals[key];
  if(volume===null)return label+' · Exchange rate unavailable';
  return label+' · '+currencyMoney(currency,volume)+(incomplete?.has(key)?' (partial total)':'');
 });
 const groupLabel=({from,to,days})=>from===to?when(from,true):`${when(from,true)} – ${when(to,true)} · ${days} transfer days`;
 const bars=groups.map((group,i)=>{
  const {px,totals,incomplete}=group,left=px-barWidth/2;
  let base=volumeBottom;
  const segments=flowTypes.map(({key})=>{
   const volume=totals[key];
   if(!volume)return '';
   const h=Math.max(minBarHeight,(volumeBottom-height-6-minBarHeight)*volume/peak);
   base-=h;
   return `<rect class="cashFlowBar ${key}" x="${left}" y="${base}" width="${barWidth}" height="${h}" rx="1"/>`;
  }).join('');
  const label=[groupLabel(group),...flowLabels(totals,incomplete)].join(' · ');
  return `<g class="cashFlowGroup" data-flow-group="${i}" tabindex="0" role="img" aria-label="${escapeText(label)}">
   <rect x="${left}" y="${height}" width="${barWidth}" height="${volumeBottom-height}" fill="transparent"/>
   ${segments}</g>`;
 }).join('');
 const flowKey=flowTypes.map(({key,label},i)=>`
  <rect class="${key}" x="4" y="${height+15+14*i}" width="6" height="6" rx="1"/>
  <text x="15" y="${height+21+14*i}">${label}</text>`).join('');
 const empty=peak?'':`<text x="${plotLeft+6}" y="${height+36}">${flows.length?'Amounts unavailable':'No cash transfers in this range'}</text>`;
 el.innerHTML=`<svg width="100%" height="${volumeBottom+25}" role="group" aria-label="Gain after net deposits and cash transfers from ${when(startDate,true)} to ${when(endDate,true)}">
  ${grid}${traces}
  <path d="M${axisLeft} ${height}H${width}M${axisLeft} ${volumeBottom}H${width}" stroke="var(--line)"/>
  <g class="cashFlowKey">${flowKey}<text x="15" y="${height+49}">${currency}</text></g>
  ${empty}${bars}${labels}<g class="cursor" pointer-events="none"></g>
 </svg><div class="tip"></div>`;
 const tip=el.querySelector('.tip'),cursor=el.querySelector('.cursor');
 const volumes=new Map(flows);
 function show(px,title,transfers,point){
  const visible=point?series.filter(({key})=>point[key]!=null):[];
  cursor.innerHTML=`<path d="M${px} 0v${volumeBottom}" stroke="var(--gray)" stroke-dasharray="3 3"/>
   ${visible.map(({key,color})=>`<circle cx="${px}" cy="${y(point[key])}" r="4" fill="var(--${color})"/>`).join('')}`;
  if(!visible.length&&!transfers.length){tip.style.display='none';return}
  tip.innerHTML=`<strong>${title}</strong>`+
   visible.map(({key,label})=>`<div>${label}${key==='trading'&&!point.reported?' (est.)':''} · ${percent(point[key])}</div>`).join('')+
   transfers.map(label=>`<div>${label}</div>`).join('');
  tip.style.display='block';
  tip.style.top=(point?8:height+4)+'px';
  tip.style.left=Math.max(0,px+tip.offsetWidth+12>width?px-tip.offsetWidth-12:px+12)+'px';
 }
 function showDate(date,point){
  show(x(date),opening&&date===iso(first)?'Opening balance':when(date,true),flowLabels(volumes.get(date)??{}),point);
 }
 function showGroup(group){
  show(group.px,groupLabel(group),flowLabels(group.totals,group.incomplete));
 }
 function hide(){cursor.innerHTML='';tip.style.display='none'}
 el.onpointermove=el.onclick=e=>{
  const bounds=el.getBoundingClientRect(),at=e.clientX-bounds.left,top=e.clientY-bounds.top;
  if(at<axisLeft||at>width||top>volumeBottom){hide();return}
  if(top>=height){
   const group=e.target.closest('.cashFlowGroup');
   if(group){showGroup(groups[group.dataset.flowGroup]);return}
   const date=Math.round(first+(at-plotLeft)/pitch);
   showDate(iso(Math.max(first,Math.min(last,date))));
   return;
  }
  let lo=0,hi=points.length-1;
  while(lo<hi){
   const mid=Math.floor((lo+hi)/2);
   if(x(points[mid].date)<at)lo=mid+1;else hi=mid;
  }
  if(lo && at-x(points[lo-1].date)<x(points[lo].date)-at)lo--;
  showDate(points[lo].date,points[lo]);
 };
 el.onpointerleave=hide;
 el.querySelectorAll('.cashFlowGroup').forEach(group=>{
  group.onfocus=()=>showGroup(groups[group.dataset.flowGroup]);
  group.onblur=hide;
 });
}

const performanceIndex=$('performanceIndex');
performanceIndex.onchange=()=>renderPerformance();
let performanceRequest=0,performanceChart,performancePeriod;
const performanceStart=$('performanceStart'),performanceEnd=$('performanceEnd');
const performanceTrack=$('performanceTrack'),performancePresets=$('performancePresets');
const performanceButtons=performancePresets.querySelectorAll('button');
let visibleStart=null,visibleEnd=null,performancePreset=null,performanceBounds,overviewPoints;
function setPerformanceWindow(lo,hi,preset=null){
 visibleStart=lo===performanceBounds.first?null:iso(lo);
 visibleEnd=hi===performanceBounds.last?null:iso(hi);
 performancePreset=preset;
 drawPerformance();
}
bindDateNavigator(performanceTrack,$('performanceBrush'),performanceStart,performanceEnd,
 ()=>performanceBounds,setPerformanceWindow,1);
for(const button of performanceButtons){
 button.onclick=()=>{
  const {first,last}=performanceBounds;
  const preset=button.dataset.range;
  const requested=day(presetStart(preset,iso(first),iso(last)));
  const lo=requested<=first+1?first:Math.min(requested,last-1);
  setPerformanceWindow(lo,last,preset);
 };
}

function syncPerformanceNavigator(points,showAccount){
 const first=day(points[0].date),last=day(points.at(-1).date);
 const lo=visibleStart?day(visibleStart):first,hi=visibleEnd?day(visibleEnd):last;
 performanceBounds={first,last,lo,hi};
 const fraction=date=>(date-first)/(last-first);
 performanceTrack.style.setProperty('--from',100*fraction(lo)+'%');
 performanceTrack.style.setProperty('--to',100*fraction(hi)+'%');
 for(const [slider,label,value,min,max] of [
  [performanceStart,'performanceStartDate',lo,first,hi-1],
  [performanceEnd,'performanceEndDate',hi,lo+1,last]
 ]){
  const formatted=when(iso(value===first?first+1:value),true);
  $(label).textContent=formatted;
  slider.setAttribute('aria-valuetext',formatted);
  slider.setAttribute('aria-valuemin',min);
  slider.setAttribute('aria-valuemax',max);
  slider.setAttribute('aria-valuenow',value);
 }
 const activePreset=performancePreset??(lo===first&&hi===last?'All':null);
 for(const button of performanceButtons){
  const active=button.dataset.range===activePreset;
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
 }
 if(overviewPoints===points)return;
 overviewPoints=points;
 const seriesKeys=showAccount?['trading','benchmarkPrice']:['benchmarkPrice'];
 $('performanceOverview').innerHTML=seriesKeys.map(key=>{
  const series=points.filter(point=>point[key]!=null);
  if(series.length<2)return '';
  let min=Infinity,max=-Infinity;
  for(const point of series){
   min=Math.min(min,point[key]);
   max=Math.max(max,point[key]);
  }
  const path=series.map(point=>
   (fraction(day(point.date))*1000).toFixed(2)+','+(32-27*(point[key]-min)/(max-min||1)).toFixed(2)
  ).join(' ');
  const color=key==='trading'?'holding':'trading';
  return `<polyline points="${path}" stroke="var(--${color})" fill="none" stroke-width="1.25" opacity=".72" vector-effect="non-scaling-stroke"/>`;
 }).join('');
}
function drawRisk({returns,points,name},from,to){
 const {account,benchmark,start,end}=accountPerformance.compareRisk(returns,points,from,to);
 const format=value=>value==null?'—':(100*value).toFixed(2)+'%';
 const dayMetric=r=>r?percent(100*r.value)+'<small>'+when(r.date,true)+'</small>':'—';
 const rows=[
  ['Annualized volatility',s=>format(s.volatility==null?null:s.volatility*Math.sqrt(252))],
  ['Daily volatility',s=>format(s.volatility)],
  ['Sharpe ratio',s=>s.sharpe?.toFixed(2)??'—'],
  ['Sortino ratio',s=>s.sortino?.toFixed(2)??'—'],
  ['Max drawdown',s=>format(s.drawdown)],
  ['Best day',s=>dayMetric(s.best)],
  ['Worst day',s=>dayMetric(s.worst)]
 ];
 $('riskStats').innerHTML=`<thead><tr><th scope="col">Risk &amp; return</th>
  <th scope="col"><i class="holdKey holding"></i>Account</th>
  <th scope="col"><i class="holdKey trading"></i>${name}</th></tr></thead>
  <tbody>${rows.map(([label,render])=>`<tr><th scope="row">${label}</th>
   <td>${render(account)}</td><td>${benchmark?render(benchmark):'—'}</td></tr>`).join('')}</tbody>`;
 const period=benchmark?'Shared valuations from '+when(start,true)+' to '+when(end,true):'Account only · No matching benchmark interval';
 $('riskNote').textContent=period+' · '+account.count+' daily return'+(account.count===1?'':'s')+
  (account.count<2?' · Volatility and ratios need at least two daily returns.':
   ' · Ratios annualized using 252 trading days and a 0% risk-free rate and target.'+
   ([account,benchmark].some(s=>s&&s.sharpe==null)?' Sharpe is undefined with zero volatility.':'')+
   ([account,benchmark].some(s=>s&&s.sortino==null)?' Sortino is undefined without negative returns.':''));
}
function drawPerformance(){
 if(!performanceChart)return;
 const {points,name,capital,note,entries}=performanceChart;
 const plot=$('performancePlot'),legend=$('performanceLegend');
 legend.hidden=performancePresets.hidden=$('performanceRange').hidden=false;
 syncPerformanceNavigator(points,capital>0);
 const {lo,hi}=performanceBounds;
 const from=iso(lo);
 drawRisk(performanceChart,from,iso(hi));
 const range=accountPerformance.comparisonRange(points,from,iso(hi),capital>0);
 const baseline=range.points[0];
 const display=range.points.map(point=>({...point,
  trading:range.account&&point.trading!=null?100*(point.trading-baseline.trading)/capital:null,
  holding:range.benchmark&&point.benchmarkPrice!=null?change(baseline.benchmarkPrice,point.benchmarkPrice):null
 }));
 const trading=display.findLast(point=>point.trading!=null)?.trading;
 const lastBenchmark=display.findLast(point=>point.holding!=null);
 const metric=(line,label,value,details='')=>`<span class="legend"${details?' title="'+escapeText(details)+'"':''}><i class="holdKey ${line}"></i>${label} <strong class="${pnlColor(value)}">${percent(value)}</strong></span>`;
 const closeLabel=new Intl.NumberFormat('en-US',{maximumFractionDigits:4});
 const describeClose=point=>when(point.date,true)+' close: '+closeLabel.format(point.benchmarkPrice);
 legend.innerHTML=(trading==null?'':metric('holding','Account',trading))+
  (lastBenchmark?metric('trading',name,lastBenchmark.holding,describeClose(baseline)+' → '+describeClose(lastBenchmark)):'');
 let accountStatus='';
 if(capital<=0)accountStatus='Account percentage is unavailable because opening NAV plus net deposits is zero or negative.';
 else if(range.benchmark&&!range.account)accountStatus='Too few account valuations to show account performance for this range.';
 else if(range.accountAsOf)accountStatus='Account starting value estimated from the '+when(range.accountAsOf,true)+' valuation.';
 const requestedStart=lo===performanceBounds.first?iso(lo+1):from;
 const comparisonStatus=range.start&&range.start>requestedStart
  ?(range.account?'Both lines start on ':'The benchmark starts on ')+when(range.start,true)+', the first available index close.':'';
 const emptyStatus=!accountStatus&&trading==null&&!lastBenchmark?'No performance data in the selected range.':'';
 const currency=accountCurrency.value;
 const flows=[...accountPerformance.cashFlowVolume(entries,requestedStart,iso(hi),currency,tradeFx.rateBetween)]
  .sort(([a],[b])=>a.localeCompare(b));
 const flowStatus=flows.some(([,daily])=>Object.values(daily).includes(null))
  ?(tradeFx.loading?'Loading exchange rates for cash transfers…':'Some cash transfer totals are unavailable because exchange rates are missing.')
  :'';
 $('performanceNote').textContent=[accountStatus,comparisonStatus,note||emptyStatus,flowStatus].filter(Boolean).join(' ');
 drawPerformancePlot(plot,display,name,performanceBounds,lo===performanceBounds.first,flows,currency);
}
async function renderPerformance(retry=false){
 const request=++performanceRequest;
 const chain=statementPeriods[$('statementPeriod').selectedIndex];
 performanceChart=null;
 $('performance').hidden=!chain;
 if(!chain)return;
 const period=chain.map(statement=>statement.id).join('/');
 if(period!==performancePeriod){
  performancePeriod=period;
  visibleStart=visibleEnd=null;
  performancePreset=null;
 }
 const {from}=chain[0];
 const name=escapeText(performanceIndex.selectedOptions[0].textContent);
 const account=accountPerformance.account(chain,T,D,tradeFx.rateBetween);
 const returns=accountPerformance.accountReturns(account,chain,tradeFx.rateBetween);
 const {opening,nav,entries}=activityStatement.summarize(chain);
 const capital=(opening+(nav.get('Deposits & Withdrawals')||0))/100;
 function show(points,status){
  performanceChart={points,name,capital,returns,entries,note:status};
  drawPerformance();
 }
 show(account,'Loading index prices…');
 const year=Number(from.slice(0,4));
 const {prices,stale}=await market.benchmark(performanceIndex.value,retry,year);
 if(request!==performanceRequest||activeTab!=='tradesSummary')return;
 const points=accountPerformance.withBenchmark(account,prices);
 const status=points.some(point=>point.benchmarkPrice!=null)
  ?(stale?'Using cached prices.':'')
  :'Index prices unavailable for this period. Try Refresh prices.';
 show(points,status);
}

function summaryCurrencies(){
 return [...new Set(Array.from(positionPnLs.keys(),s=>D[s].currency))];
}
function positionAccountPopover(){
 const popover=document.querySelector('.accountPopover:popover-open');
 if(!popover)return;
 const trigger=popover.previousElementSibling.getBoundingClientRect();
 const {clientWidth,clientHeight}=document.documentElement;
 const gap=8;
 if(trigger.bottom<=0||trigger.top>=clientHeight){popover.hidePopover();return}
 const above=trigger.top-2*gap;
 const below=clientHeight-trigger.bottom-2*gap;
 popover.style.maxHeight='';
 const placeAbove=popover.offsetHeight>below&&above>below;
 popover.style.maxHeight=Math.max(0,placeAbove?above:below)+'px';
 const width=popover.offsetWidth;
 const left=popover.id==='cashDetail'?trigger.right-width:trigger.left;
 popover.style.left=Math.max(gap,Math.min(left,clientWidth-width-gap))+'px';
 popover.style.top=(placeAbove?trigger.top-gap-popover.offsetHeight:trigger.bottom+gap)+'px';
}
for(const popover of document.querySelectorAll('.accountPopover')){
 popover.addEventListener('toggle',positionAccountPopover);
}
window.addEventListener('scroll',positionAccountPopover,{passive:true});
window.addEventListener('resize',positionAccountPopover);
const accountPopoverObserver=new ResizeObserver(positionAccountPopover);
accountPopoverObserver.observe($('accountSummary'));
accountPopoverObserver.observe(document.querySelector('.notice'));

function renderAccount(){
 const hasStatements=statementPeriods.length>0;
 $('accountSummary').hidden=!hasStatements;
 const selector=$('statementPeriod');
 const previous=selector.value;
 selector.replaceChildren();
 if(!hasStatements){
  statementForex=null;
  $('forexTradeMetric').hidden=true;
  $('cashFilter').onchange=null;
  for(const id of ['accountMetrics','navRows','forexNote','cashRows','cashCount'])$(id).replaceChildren();
  return;
 }
 const multipleAccounts=new Set(statementPeriods.map(chain=>chain[0].acct)).size>1;
 for(const chain of statementPeriods){
  const first=chain[0],last=chain.at(-1);
  const account=multipleAccounts?' · '+first.acct.slice(-6):'';
  const label=when(first.from,true)+' – '+when(last.to,true)+account;
  selector.add(new Option(label,chain.map(s=>s.id).join('/')));
 }
 if(previous)selector.value=previous;
 if(selector.selectedIndex<0)selector.selectedIndex=0;
 selector.onchange=()=>{loadExchangeRates();showStatement();renderResults();renderPerformance()};
 showStatement();
}
function summaryMetric(label,value,title=''){
 return `<div class="summaryMetric"${title}><span>${label}</span><div>${value}</div></div>`;
}
function summaryLead(primary,secondary=''){
 return `<div class="summaryLead">${primary}${secondary?`<div class="summaryExtras">${secondary}</div>`:''}</div>`;
}
// Compare magnitudes so a loss remains visible even when the net result is zero.
function summarySplit(left,right,leftColor,rightColor){
 const segment=(value,color)=>value?`<i style="flex-grow:${Math.abs(value)};background-color:var(--${color})"></i>`:'';
 return `<div class="summarySplit" aria-hidden="true">${segment(left,leftColor)}${segment(right,rightColor)}</div>`;
}
function showStatement(){
 const chain=statementPeriods[$('statementPeriod').selectedIndex];
 const {currency:base,opening,ending,gain,deposits,withdrawals,forex,realized,latent,nav,paid,received,entries}=activityStatement.summarize(chain);
 const currency=accountCurrency.value,date=chain.at(-1).to;
 const rate=tradeFx.rateBetween(base,currency,date);
 const unavailable=tradeFx.loading?'Loading rates…':'Exchange rate unavailable';
 const amount=(value,format)=>value&&rate===null?unavailable:format(currency,value===0?0:value*rate/100);
 const money=value=>amount(value,currencyMoney);
 const signed=value=>amount(value,signedPnL);
 const conversionTitle=base===currency?'':` title="IBKR totals in ${base}, converted at the exchange rate at the end of the selected period"`;
 const interest=(totals,paidInterest)=>{
  let converted=0,missingRate=false,usesFx=false;
  for(const entry of entries){
   if(entry.type!=='Interest'||!entry.cents||(entry.cents<0)!==paidInterest)continue;
   usesFx ||= entry.currency!==base;
   const rate=tradeFx.rateBetween(entry.currency,base,entry.date);
   if(rate===null)missingRate=true;
   else converted+=entry.cents*rate;
  }
  const details=Array.from(totals,([unit,value])=>unit+' '+signedMoney(unit,value/100));
  if(missingRate)details.push('Exchange rates unavailable for some transaction dates');
  else if(usesFx)details.push('Estimated in '+base+' using transaction-date exchange rates');
  if(base!==currency)details.push('Converted to '+currency+' at the end of the selected period');
  const title=details.length?' title="'+escapeText(details.join('\n'))+'"':'';
  return [missingRate?unavailable:signed(converted),title];
 };
 const capital=opening+(nav.get('Deposits & Withdrawals')||0);
 const gainPercent=capital>0?`<span class="gainPercent" title="Gain divided by opening NAV plus net deposits">
  ${gain===0?'<span class="delta">0.00%</span>':delta(100*gain/capital)}
 </span>`:'';
 const showCapital=opening!==0||withdrawals!==0||capital!==deposits;
 const flows=showCapital?summaryMetric('Deposits',money(deposits))+
  (withdrawals?summaryMetric('Withdrawals',signed(withdrawals)):''):'';
 $('accountMetrics').innerHTML=`
  ${summaryLead(summaryMetric('Ending NAV ('+currency+')',money(ending)+gainPercent,conversionTitle),flows)}
  ${summarySplit(capital,gain,'capital',gain<0?'red':'green')}
  <div class="summaryPair">
   ${summaryMetric(showCapital?'Opening NAV + net deposits':'Deposits',money(capital))}
   ${summaryMetric('Gain after net deposits',signed(gain))}
  </div>
  <div class="summaryStats">
   ${summaryMetric('Dividends',signed(nav.get('Dividends')||0))}
   ${summaryMetric('Interest paid',...interest(paid,true))}
   ${summaryMetric('Interest received',...interest(received,false))}
  </div>`;
 const rows=[['Starting NAV',money(opening)],...Array.from(nav,([label,value])=>
  [label==='Interest'?'Net interest':label,signed(value)]),['Ending NAV',money(ending)]];
 $('navRows').innerHTML=rows.map(([label,value])=>`<dt>${escapeText(label)}</dt><dd>${value}</dd>`).join('');
 $('forexNote').hidden=forex===null;
 $('forexTradeMetric').hidden=forex===null;
 statementForex=forex===null?null:{currency:base,value:forex,realized,latent,date};
 $('forexNote').innerHTML=forex===null?'':`IBKR includes a currency impact of ${signed(forex)} in the figures above, after commissions.`;
 const filter=$('cashFilter');
 filter.onchange=()=>{
  const rows=[];
  for(const entry of entries){
   let label=entry.type;
   if(label==='Interest')label=entry.cents<0?'Interest paid':'Interest received';
   if(filter.value&&filter.value!==label)continue;
   if(label==='Deposits & Withdrawals')label=entry.cents<0?'Withdrawal':'Deposit';
   if(entry.symbol)label+=' · '+entry.symbol;
   rows.push(`<tr><td>${when(entry.date,true)}</td><td>${escapeText(label)}</td><td>${signedPnL(entry.currency,entry.cents/100)}</td></tr>`);
  }
  $('cashCount').textContent=rows.length;
  $('cashRows').innerHTML=rows.join('')||'<tr><td colspan="3">No matching transactions</td></tr>';
  positionAccountPopover();
 };
 filter.onchange();
}
const instrumentCount=n=>n+' instrument'+(n===1?'':'s');
function tradeMetric(key,label,rows,format,note=''){
 const id=key+'ByType';
 const lines=[];
 for(const type of ['Stock','ETF','ETP','Option']){
  const subset=rows.filter(row=>row.type===type);
  if(!subset.length)continue;
  lines.push(`<span class="typeLine">
   <span class="assetBadge t${type}">${type}s</span>
   <span>${instrumentCount(subset.length)}</span>
   <b>${format(subset)}</b>
  </span>`);
 }
 const details=lines.length?lines.join(''):'<span>No contributing instruments</span>';
 return summaryMetric(`<span id="${id}Label">${label}</span>`,
  `<button class="metricAmount" id="${id}Value" aria-labelledby="${id}Label ${id}Value" aria-describedby="${id}">${format(rows)}</button>
  <span class="tip typeTip" role="tooltip" popover="auto" id="${id}">
   <b>${label.split(' · ')[0]} by instrument type</b>
   ${details}${note?`<span class="typeNote">${note}</span>`:''}
  </span>`);
}
function bindMetricTips(){
 for(const button of document.querySelectorAll('.metricAmount')){
  const tip=button.nextElementSibling;
  const metric=button.closest('.summaryMetric, #forexTradeValue');
  const show=()=>{
   tip.showPopover();
   const rect=button.getBoundingClientRect();
   const card=button.closest('.tradeSummaryTotals').getBoundingClientRect();
   const center=rect.left+rect.width/2;
   const left=Math.max(card.left+8,Math.min(center-tip.offsetWidth/2,card.right-tip.offsetWidth-8));
   const above=metric.getBoundingClientRect().top-tip.offsetHeight-10;
   const below=rect.bottom+10;
   const placeBelow=above<8||button.closest('.summaryLead')&&below+tip.offsetHeight<=innerHeight-8;
   tip.style.left=Math.max(8,Math.min(left,innerWidth-tip.offsetWidth-8))+'px';
   tip.style.top=Math.max(8,Math.min(placeBelow?below:above,innerHeight-tip.offsetHeight-8))+'px';
  };
  metric.onpointerenter=e=>{if(e.pointerType==='mouse')show()};
  metric.onpointerleave=e=>{if(e.pointerType==='mouse'&&!button.matches(':focus-visible'))tip.hidePopover()};
  button.onfocus=()=>{if(button.matches(':focus-visible'))show()};
  button.onclick=show;
  button.onblur=()=>tip.hidePopover();
 }
}
function dismissMetricTip(){
 if(activeTab==='tradesSummary')document.querySelector('.typeTip:popover-open')?.hidePopover();
}
window.addEventListener('scroll',dismissMetricTip);
window.addEventListener('resize',dismissMetricTip);

function resultTotals(currency,rows){
 const available=rows.filter(row=>row.cents!==null);
 const winners=available.filter(row=>row.cents>0),losers=available.filter(row=>row.cents<0);
 const sum=(list,field='cents')=>list.reduce((total,row)=>total+(field==='cents'?row.cents:toCents(row[field])),0);
 const missing=rows.length-available.length;
 const note=missing?'Missing valuations for '+instrumentCount(missing)+'. These are excluded from PnL.':'';
 const metric=(key,label,list,field)=>tradeMetric(key,label,list,
  subset=>available.length?signedPnL(currency,sum(subset,field)/100):'—',note);
 const netLabel=(missing?'Partial net':'Net')+' PnL ('+currency+')';
 const components=metric('realized','Realized PnL',available.filter(row=>row.realized!==null),'realized')+
  metric('latent','Latent PnL',available.filter(row=>row.latent!==null),'latent');
 return `${summaryLead(metric('net',netLabel,available),components)}
 ${summarySplit(sum(winners),sum(losers),'green','red')}
 <div class="summaryPair">
  ${metric('gains','Gains · '+instrumentCount(winners.length),winners)}
  ${metric('losses','Losses · '+instrumentCount(losers.length),losers)}
 </div>`;
}
let sortColumn='total',sortDirection=-1;
const sortButtons=$('pnlHead').querySelectorAll('button');
for(const button of sortButtons){
 button.insertAdjacentHTML('beforeend','<i aria-hidden="true"></i>');
 button.onclick=()=>{
  const column=button.dataset.sort;
  sortDirection=column===sortColumn?-sortDirection:column==='s'?1:-1;
  sortColumn=column;
  renderResults();
 };
}
function compareResults(a,b){
 const x=a[sortColumn],y=b[sortColumn];
 if((x===null)!==(y===null))return x===null?1:-1;
 if(sortColumn==='s')return sortDirection*x.localeCompare(y);
 const unit=sortColumn==='volume'?'volumeUnit':'unit';
 if(sortColumn!=='trades'&&a[unit]!==b[unit]){
  return Number(b[unit]==='USD')-Number(a[unit]==='USD')||a[unit].localeCompare(b[unit]);
 }
 const diff=sortColumn==='volume'?Number(broker.addAmounts(x,'-'+y)):x-y;
 return sortDirection*diff||a.s.localeCompare(b.s);
}
function resultRow({s,pnl,cents,unit,trades,volume,volumeUnit},max){
 const currency=D[s].currency;
 const width=cents?50*Math.abs(cents)/max:0;
 const bar=width?`<i class="${cents>0?'positive':'negative'}" style="width:${width}%"></i>`:'';
 const realized=pnl.open?pnl.realized:pnl.total;
 const estimate=unit!==currency&&cents!==null
  ?`<span class="usdEstimate">≈ ${currencyMoney('USD',cents/100)}</span>`:'';
 return `<tr>
  <td><button class="label" title="Show ${s} chart" data-focus="${s}">${rowInstrument(s)}</button></td>
  <td class="pnlTotal" title="${pnl.title}"><div class="pnlValue">
   <div class="pnlScale" aria-hidden="true">${bar}</div>
   <div>${signedPnL(currency,pnl.total)}${estimate}</div>
  </div></td>
  <td>${realized===null?'—':signedPnL(currency,realized)}</td>
  <td title="${pnl.title}">${pnl.open?signedPnL(currency,pnl.value):'—'}</td>
  <td>${money(s,pnl.fees)}</td>
  <td>${currencyMoney(volumeUnit,volume)}</td>
  <td>${trades.toLocaleString('en-US')}</td>
 </tr>`;
}
const toCents=value=>Math.round(Number(value.toFixed(2))*100);
function renderTradeSummary(){
 const currency=accountCurrency.value;
 const unavailable=tradeFx.loading?'Loading rates…':'Unavailable';
 const convert=(value,rate)=>value===0?0:rate===null||value===null?null:value*rate;
 const bySymbol=new Map();
 for(const [s,pnl] of positionPnLs){
  const rate=tradeFx.rateBetween(D[s].currency,currency,today);
  const total=convert(pnl.total,rate);
  const {trades,volume}=activity.get(s);
  bySymbol.set(s,{
   type:instrumentType(s),trades,volume:currency==='USD'?volume:0,
   fees:convert(Number(pnl.fees),rate),
   cents:total===null?null:toCents(total),
   realized:pnl.open?convert(pnl.realized,rate):total,
   latent:pnl.open?convert(pnl.value,rate):null
  });
 }
 // USD activity already carries exact trade-date totals. Other currencies need each order's rate.
 if(currency!=='USD'){
  for(const order of T){
   const row=bySymbol.get(order.s);
   const value=convert(Number(order.value),tradeFx.rateBetween(order.currency,currency,order.date));
   row.volume=row.volume===null||value===null?null:row.volume+value;
  }
 }
 const instruments=Array.from(bySymbol.values());
 const moneyTotal=field=>list=>{
  if(list.some(row=>row[field]===null))return unavailable;
  const total=field==='volume'&&currency==='USD'
   ?list.reduce((sum,row)=>broker.addAmounts(sum,row.volume),'0')
   :list.reduce((sum,row)=>sum+row[field],0);
  return currencyMoney(currency,total);
 };
 if(statementForex){
  const {currency:source,value,date,realized,latent}=statementForex;
  const rate=tradeFx.rateBetween(source,currency,date);
  const display=cents=>{
   if(cents===null)return 'Unavailable';
   const converted=convert(cents/100,rate);
   return converted===null?unavailable:signedPnL(currency,converted);
  };
  // IBKR reports realized forex separately. The residual is not a measured investment-only return.
  const investment=realized===null?null:value-realized;
  const note=realized===null
   ?'Re-import the statements with IBKR’s Realized &amp; Unrealized Performance Summary to see the breakdown.'
   :'The estimate subtracts realized forex PnL from total currency impact. It can include other currency effects.';
  $('forexTradeValue').innerHTML=`<button class="metricAmount" aria-describedby="forexTip">${display(value)}</button>
   <span class="tip typeTip" id="forexTip" role="tooltip" popover="auto">
    <b>Currency impact (${currency}) · ${when(date,true)}</b>
    <span class="forexLine">Currency transactions (realized) <b>${display(realized)}</b></span>
    <span class="forexLine">Investment impact (est.) <b>${display(investment)}</b></span>
    <span class="typeNote">${note}</span>
    ${latent? `<span class="typeNote">Unrealized forex at period end is ${display(latent)}.</span>`:''}
   </span>`;
 }
 $('pnlTotals').innerHTML=instruments.length?resultTotals(currency,instruments):'';
 $('tradeStats').innerHTML=tradeMetric('volume','Traded volume ('+currency+')',instruments,moneyTotal('volume'))+
  tradeMetric('fees','Total fees',instruments,moneyTotal('fees'))+
  tradeMetric('trades','Trades',instruments,list=>list.reduce((sum,row)=>sum+row.trades,0).toLocaleString('en-US'));
 bindMetricTips();
}
function renderResults(){
 renderTradeSummary();
 const currencies=summaryCurrencies();
 const rates=new Map(currencies.map(currency=>[currency,tradeFx.usdRate(currency,today)]));
 const combined=currencies.length>1&&currencies.every(currency=>rates.get(currency));
 const usdVolume=Array.from(activity.values()).every(row=>row.volume!==null);
 const maxByCurrency=new Map(),rows=[];
 for(const [s,pnl] of positionPnLs){
  const currency=D[s].currency,unit=combined?'USD':currency;
  const rate=combined?Number(rates.get(currency)):1;
  const convert=value=>value===null?null:value*rate;
  const total=convert(pnl.total);
  // Sum rounded instrument results so the displayed gains and losses reconcile.
  const cents=total===null?null:toCents(total);
  const stats=activity.get(s),volumeUnit=usdVolume?'USD':currency;
  const volume=usdVolume?stats.volume:stats.nativeVolume;
  const row={s,pnl,unit,cents,total,trades:stats.trades,volume,volumeUnit,fees:convert(pnl.fees),
   realized:pnl.open?convert(pnl.realized):total,latent:pnl.open?convert(pnl.value):null};
  maxByCurrency.set(unit,Math.max(maxByCurrency.get(unit)??0,Math.abs(cents)));
  rows.push(row);
 }
 $('volumeHeading').textContent=usdVolume?'Traded volume (USD)':'Traded volume';
 $('pnlCount').textContent=rows.length;
 for(const button of sortButtons){
  const active=button.dataset.sort===sortColumn;
  if(active)button.parentElement.setAttribute('aria-sort',sortDirection===1?'ascending':'descending');
  else button.parentElement.removeAttribute('aria-sort');
  button.querySelector('i').innerHTML=icon(active?(sortDirection===1?'arrow':'reverse'):'sort',13);
 }
 $('pnlRows').innerHTML=rows.sort(compareResults).map(row=>resultRow(row,maxByCurrency.get(row.unit))).join('');
}
function table(){
 if(activeTab==='tradesSummary'){renderResults();return}
 const log=activeTab==='log';
 const size=log?100:10;
 filtered=(log?T.filter(t=>inside(t.date)&&(!$('assetType').value||group(t.s)===$('assetType').value)&&(!$('ticker').value||t.s===$('ticker').value)):current()).filter(t=>!$('side').value||t.side===$('side').value);
 if(asc)filtered.reverse();
 const n=filtered.length;
 page=Math.min(page,Math.max(0,Math.ceil(n/size)-1));
 const off=page*size;
 const visible=filtered.slice(off,off+size);
 const history=$('history');
 $('historyTitle').innerHTML=(log?'Trade log':'Trade history')+' <small>'+n+'</small>';
 $('historyVolumeTotal').textContent=totalTradeVolume(filtered);
 const first=filtered[0]?.s,primary=!log&&selected.length===1?selected[0]:undefined;
 const instrument=filtered.every(t=>t.s===first)?first:filtered.find(t=>t.s===primary)?.s;
 const pnl=positionPnLs.get(instrument);
 $('historyFees').hidden=!pnl;
 if(pnl){
  $('historyFees').title='Fees from all imported orders for '+pretty(instrument);
  $('historyFeesTotal').textContent=money(instrument,pnl.fees);
 }
 $('historyPnl').innerHTML=pnl?pnlMarkup(instrument,pnl):'';
 $('historyVolume').hidden=!n;
 $('sort').innerHTML='Date (ET) '+icon(asc?'arrow':'reverse',13);
 history.classList.toggle('withOptions',filtered.some(t=>isOption(t.s)));
 history.classList.toggle('paginated',!log&&n>size);
 history.style.setProperty('--unused-trade-rows',size-visible.length);
 $('rows').innerHTML=visible.map((t,i)=>`<tr><td><button data-order="${off+i}">${when(t.date,true)} <time>${t.time}</time></button></td><td><button class="label" title="Show ${t.s} chart" data-focus="${t.s}">${rowInstrument(t.s,false)}</button></td><td>${typeTag(t.s)}</td><td>${tag(t.side)}${isOption(t.s)?'<span class="effect">'+t.effect+'</span>':''}</td><td>${isOption(t.s)?quantity(t):t.q}</td><td>${money(t.s,t.p,2,9)}</td><td>${grossUsd(t)}</td><td>${money(t.s,t.fee)}</td></tr>`).join('');
 $('empty').textContent=n?'':'No matching orders in this selection.';
 $('status').textContent=n?(off+1)+'–'+Math.min(off+size,n)+' of '+n+' orders':'';
 $('prev').disabled=!page;$('next').disabled=off+size>=n;$('export').disabled=!n;
}
$('pnlRows').onclick=$('rows').onclick=e=>{
 const btn=e.target.closest('button');if(!btn)return;
 if(btn.dataset.focus){select([btn.dataset.focus]);section('charts')}
 else {
  const date=filtered[btn.dataset.order].date;
  details(T.filter(trade=>trade.date===date));
 }
};
$('prev').onclick=()=>{page--;table()};$('next').onclick=()=>{page++;table()};
$('sort').onclick=()=>{asc=!asc;page=0;table();saveView()};
$('assetType').onchange=()=>{$('ticker').value='';page=0;table()};
$('ticker').onchange=$('side').onchange=()=>{page=0;table()};
$('export').onclick=()=>{
 const csv=['Date,Time (ET),Symbol,Side,Quantity,Currency,Trade price,Gross value,Fees,Order type,Asset type,Expiry,Strike,Call or put,Multiplier,Open or close',...filtered.map(t=>[t.date,t.time,t.s,t.side,t.q,D[t.s].currency,t.p,t.value,t.fee,t.kind,group(t.s),D[t.s].expiry,D[t.s].strike,D[t.s].right,D[t.s].multiplier,t.effect].join(','))].join('\r\n');
 const link=document.createElement('a');link.download='Trades_'+a+'_'+b+'.csv';link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
let resizing;
window.addEventListener('resize',()=>{clearTimeout(resizing);resizing=setTimeout(()=>{if(activeTab==='tradesSummary')drawPerformance();if(activeTab==='charts'&&selected.length){syncNavigator();buildPlots()}},80)});
const viewKey='tradelens.view.v1';
let lastSavedView;
function saveView(){
 // Save the manual window behind Fit to trades, never its computed dates.
 const dates=beforeFit||{a,b,range,atEnd:b===end};
 const json=JSON.stringify({selected,category,instrumentSort:instrumentSort.value,accountCurrency:accountCurrency.value,asc,candles,lineLayout,singleScale,logScale,vol,tradeVolume,marks,optionOverlay,fitSignals,fitTrades:fit.checked,dates});
 if(json===lastSavedView)return;
 try{localStorage.setItem(viewKey,json);lastSavedView=json}catch{}
}
function restoreView(){
 let view;
 try{view=JSON.parse(localStorage.getItem(viewKey))}catch{return}
 if(!view||typeof view!=='object')return;
 const validSort=Array.from(instrumentSort.options).some(option=>option.value===view.instrumentSort);
 instrumentSort.value=validSort?view.instrumentSort:'volume';
 if(Array.from(accountCurrency.options).some(option=>option.value===view.accountCurrency)){
  accountCurrency.value=view.accountCurrency;
 }
 if(Array.isArray(view.selected)){
  const valid=[...new Set(view.selected.filter(s=>symbols.includes(s)))];
  if(valid.length||!view.selected.length)selected=valid;
 }
 if(view.lineLayout==='Separate')lineLayout='Separate';
 if(view.singleScale==='% Change')singleScale='% Change';
 logScale=view.logScale===true;
 candles=view.candles===true;
 asc=view.asc===true;
 tradeVolume=view.tradeVolume!==false;
 vol=view.vol===true;
 marks=view.marks!==false;
 optionOverlay=view.optionOverlay!==false;
 fitSignals=view.fitSignals!==false;
 const categories=document.querySelectorAll('[data-cat]');
 if(Array.from(categories).some(el=>el.dataset.cat===view.category)){
  category=view.category;
  categories.forEach(el=>el.classList.toggle('active',el.dataset.cat===category));
 }
 const dates=view.dates;
 if(!dates)return;
 if(['All','YTD','1M','3M','6M'].includes(dates.range)){
  range=dates.range;a=presetStart(range);b=end;
 }else if(dates.range===''&&[dates.a,dates.b].every(d=>typeof d==='string'&&Number.isFinite(day(d))&&iso(day(d))===d)&&dates.a<=dates.b&&dates.a<=end&&dates.b>=start){
  range='';a=dates.a<start?start:dates.a;b=dates.atEnd||dates.b>end?end:dates.b;
 }else return;
 fit.checked=view.fitTrades!==false;
 beforeFit=fit.checked?{a,b,range,atEnd:b===end}:null;
}
restoreView();
accountCurrency.onchange=()=>{
 saveView();
 if(activeTab==='tradesSummary'){
  loadExchangeRates();
  if(statementPeriods.length)showStatement();
  renderResults();
  drawPerformance();
 }
};
if(!T.length&&statementPeriods.length)section('tradesSummary');
loadExchangeRates();
items();render();
$('storage').textContent=library.persistent
 ?'Trades and prices are saved in this browser profile. Download a backup before clearing site data or changing browsers.'
 :'Storage is unavailable. Download a backup before closing this tab.';
for(const label of document.querySelectorAll('.priceSource')){
 label.textContent='Price requests send symbols and a date range to Yahoo Finance through the cors.dev relay.';
}
function notice(message,warn=false){
 const el=$('notice');
 el.textContent=message;
 if(!library.persistent)el.textContent+=' Storage unavailable. Use Data sources → Download backup before closing this tab.';
 el.parentElement.parentElement.hidden=false;
 el.parentElement.classList.toggle('warn',warn);
}
if(!library.persistent)notice('Session only.',true);
function working(value){
 busy=value;
 for(const id of ['import','firstImport','restore'])$(id).disabled=value;
 $('importPrices').disabled=$('refresh').disabled=value||!T.length;
 $('backup').disabled=value||(!T.length&&!statementPeriods.length);
 $('refresh').classList.toggle('loading',value);
}
working(false);
$('dismiss').onclick=()=>$('notice').parentElement.parentElement.hidden=true;
$('firstImport').onclick=()=>$('startFiles').click();
$('startFiles').onchange=event=>{
 const files=Array.from(event.target.files);
 event.target.value='';
 openFiles(files);
};
const orderCount=n=>n+' order'+(n===1?'':'s');
function listReports(){
 const reports=new Map(Object.entries(library.data.reports||{}).map(([id,meta])=>
  [id,{...meta,id,total:0,unique:0}]));
 let legacy=0;
 for(const order of T){
  for(const id of order.sources||['legacy']){
   if(id==='legacy'){legacy++;continue}
   const report=reports.get(id);
   report.total++;
   if(order.sources.length===1)report.unique++;
   report.last??=order.date;
   report.first=order.date;
  }
 }
 const list=$('reports');
 list.replaceChildren();
 $('reportsTitle').textContent='PDFs in use ('+reports.size+')';
 $('legacyOrders').hidden=!legacy;
 $('legacyOrders').textContent='Older library · '+orderCount(legacy)+' without a saved PDF name. Removing PDFs keeps these orders.';
 for(const report of [...reports.values()].sort((a,b)=>b.imported-a.imported)){
  const {name,total,unique,first,last,imported}=report;
  const row=document.createElement('div');
  row.className='reportRow';
  const dates=report.statement?'Activity · '+report.statement.from+' – '+report.statement.to:
   first===last?first:first+' – '+last;
  row.innerHTML=`<div><strong>${escapeText(name)}</strong>
   <small>${orderCount(total)}${total>unique?' · '+(total-unique)+' shared':''} · ${dates}</small>
   <small>Imported ${new Date(imported).toLocaleString()}</small></div><button>Remove</button>`;
  const button=row.querySelector('button');
  button.setAttribute('aria-label','Remove '+name);
  button.onclick=()=>removeReport(report);
  list.append(row);
 }
}
async function removeReport(report){
 const {id,name,unique,total}=report;
 const shared=total-unique;
 const activityMessage=report.statement?'This removes the statement’s account and cash details. ':'';
 if(busy||!confirm('Remove “'+name+'” from IBKR Lens?\n\n'+activityMessage+orderCount(unique)+' will be removed.'+
  (shared?' '+orderCount(shared)+' will remain in the library.':'')+' The original PDF will stay on disk.'))return;
 working(true);
 try{
  await library.removePDF(id,unique);
  updateLibrary();
  if(T.length||statementPeriods.length)listReports();
  else $('importer').close();
  notice('Removed '+name+' · '+orderCount(unique)+' removed.');
 }catch(error){$('importer').close();notice(error.message,true)}
 finally{working(false)}
}
$('import').onclick=()=>{listReports();$('importer').showModal()};
$('browse').onclick=()=>$('files').click();
$('files').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';if(files.length)ingest(files)};
function loadExchangeRates(retry=false){
 const currencies=summaryCurrencies();
 const extra=[];
 if(activeTab==='tradesSummary'){
  const target=accountCurrency.value;
  const chain=statementPeriods[$('statementPeriod').selectedIndex];
  if(chain){
   const base=chain[0].currency;
   const closing=chain.at(-1).to;
   if(base!==target)extra.push({currency:base,date:closing},{currency:target,date:closing});
   const opening=chain[0].nav['Starting Value']?accountPerformance.before(chain[0].from):chain[0].from;
   const units=new Set([base,...T.filter(t=>t.acct===chain[0].acct&&t.date<=chain.at(-1).to).map(t=>t.currency)]);
   for(const currency of units){
    for(let year=Number(opening.slice(0,4));year<=Number(closing.slice(0,4));year++){
     extra.push({currency,date:year+'-01-01'});
    }
   }
   for(const statement of chain){
    for(const {type,currency,date,cents} of statement.entries){
     if(type!=='Deposits & Withdrawals'&&cents&&currency!==base)extra.push({currency,date},{currency:base,date});
     if(type==='Deposits & Withdrawals'&&cents&&currency!==target)extra.push({currency,date},{currency:target,date});
    }
   }
  }
  if(currencies.length>1||currencies.some(currency=>currency!==target)){
   extra.push(...currencies.map(currency=>({currency,date:today})),{currency:target,date:today});
  }
  if(target!=='USD'){
   const years=new Set();
   for(const {currency,date,value} of T){
    const year=date.slice(0,4);
    if(currency===target||Number(value)===0||date>today||years.has(year))continue;
    years.add(year);
    extra.push({currency:target,date});
   }
  }
 }
 const request=tradeFx.load(extra.length?T.concat(extra):T,retry);
 if(!request)return;
 request.then(()=>{
  if(statementPeriods.length)showStatement();
  if(activeTab==='tradesSummary')renderPerformance();
  activity=tradeActivity();items();table();
 });
}
function updateLibrary(){
 const latest=b===end;
 today=localDate();
 hydrate();
 if(!T.length&&statementPeriods.length&&activeTab!=='tradesSummary')section('tradesSummary');
 if(selected.some(s=>!D[s])){
  selected=selected.filter(s=>D[s]);
  if(!selected.length)selected=symbols.slice(0,1);
 }
 if(latest)b=end;
 if(a<start||a>end||b>end||b<start){
  a=start;b=end;range='All';
  if(fit.checked)beforeFit={a,b,range,atEnd:true};
 }
 loadExchangeRates();
 items();render();
}

function showImported(next){
 $('search').value='';document.querySelector('[data-cat="All"]').click();
 $('assetType').value='';$('ticker').value='';$('side').value='';
 a=start;b=end;range=a.slice(0,4)===b.slice(0,4)?'YTD':'All';marks=true;
 if(fit.checked)beforeFit={a,b,range,atEnd:true};
 if(next.length>1&&next.length<=4&&next.some(s=>!Object.keys(D[s].prices).length))lineLayout='Separate';
 select(next.length<=4?next:next.slice(0,1));
}

$('backup').onclick=async()=>{
 try{await library.download()}
 catch(error){$('source').close();notice(error.message,true)}
};
$('restore').onclick=()=>$('backupFile').click();
$('backupFile').onchange=event=>{
 const [file]=event.target.files;
 event.target.value='';
 if(file)openFiles([file]);
};
function openFiles(files){
 if(!files.length)return;
 if(busy)return notice('An update is in progress. Drop the files again when it finishes.',true);
 if(!files.some(file=>/\.json$/i.test(file.name)))return ingest(files);
 if(files.length!==1){
  notice('Open one saved library at a time, then add your PDF reports.',true);
  return;
 }
 restoreLibrary(files[0]);
}
async function restoreLibrary(file){
 prepareImport();
 working(true);
 try{
  notice('Opening library…');
  const firstLoad=!T.length;
  const result=await library.restore(file);
  updateLibrary();
  if(firstLoad&&symbols.length)showImported([D.MSFT?'MSFT':symbols[0]]);
  else if(result.added)showImported(result.symbols);
  if(statementPeriods.length)section('tradesSummary');
  notice('Library opened · '+T.length+' orders across '+symbols.length+' instruments.');
 }catch(error){notice(error instanceof SyntaxError?'Choose a valid library (.json).':error.message,true)}
 finally{working(false)}
}

function openPriceFiles(){
 $('source').close();
 const links=$('quoteLinks');
 links.replaceChildren();
 for(const asset of Object.values(D)){
  const url=market.url(asset);
  if(!url)continue;
  const link=document.createElement('a');
  link.href=url;link.target='_blank';link.rel='noreferrer';link.textContent=asset.symbol+' ↗';
  links.append(link);
 }
 $('prices').showModal();
}
$('browsePrices').onclick=()=>$('priceFiles').click();
$('browseSavedPrices').onclick=()=>$('savedPrices').click();
$('savedPrices').onchange=$('priceFiles').onchange=async event=>{
 const files=Array.from(event.target.files);
 event.target.value='';
 if(!files.length||busy)return;
 $('prices').close();working(true);
 try{
  if(event.target.id==='savedPrices'){
   const {updated}=await market.loadSavedPrices(files[0]);
   updateLibrary();
   notice('Loaded saved prices for '+updated+' instrument'+(updated===1?'':'s')+'.');
   return;
  }
  const {updated,issues}=await market.loadFiles(files);
  updateLibrary();
  notice('Prices updated for '+updated+' instruments.'+(issues.length?' Could not match Yahoo data from '+issues.join(', ')+'.':''),!!issues.length);
 }catch(error){notice(error instanceof SyntaxError?'Choose a library.json or backup.':error.message,true)}
 finally{working(false)}
};
async function refreshPrices(prefix='',warn=false,options){
 working(true);
 notice(prefix+'Refreshing daily prices…',warn);
 try{
  const {updated,unchanged,failed}=await market.refresh(options);
  updateLibrary();
  const total=updated+unchanged+failed.length;
  if(!total){notice(prefix+'No listed instruments to refresh.',warn);return}
  if(failed.length===total){notice(prefix+'Prices could not be refreshed. Your saved prices are still available.',true);return}
  const summary=updated?'Prices refreshed for '+updated+' of '+total+' listed instruments.':'No new daily prices available.';
  const details=failed.length?'Could not refresh '+failed.join(', ')+'. Saved prices retained.':'Checked '+new Date(checked).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+'.';
  notice(prefix+summary+' '+details,warn||failed.length);
 }catch(e){notice(prefix+'Refresh failed. Saved prices retained. '+e.message,true)}
 finally{working(false)}
}
$('importPrices').onclick=openPriceFiles;
$('refresh').onclick=()=>{loadExchangeRates(true);items();if(activeTab==='tradesSummary')renderPerformance(true);table();refreshPrices()};
function prepareImport(){
 if(full)expand();
 document.body.classList.remove('picking');
 document.querySelectorAll('dialog[open]').forEach(e=>e.close());
 window.scrollTo(0,0);
}
async function ingest(files){
 if(busy||!files.length)return;
 prepareImport();
 working(true);
 const issues=[],addedSymbols=new Set(),reports=[];
 let added=0,duplicates=0,ok=0,activityImported=false;
 try{
  for(const [i,file] of files.entries()){
   notice('Reading report '+(i+1)+' of '+files.length+' in this browser…');
   if(file.size>35*1024*1024||!file.name.toLowerCase().endsWith('.pdf')){issues.push(file.name+' · Choose a PDF up to 35 MB.');continue}
   try{
    const reply=await library.importPDF(file);
    activityImported||=reply.activity;
    reports.push(reply.name?file.name+' (already in use as '+reply.name+')':file.name);
    ok++;added+=reply.added;duplicates+=reply.duplicates;
    reply.symbols.forEach(s=>addedSymbols.add(s));
    updateLibrary();
   }catch(e){issues.push(file.name+' · '+e.message)}
  }
  if(added)showImported([...addedSymbols]);
  if(activityImported){
   $('statementPeriod').selectedIndex=0;
   showStatement();
   section('tradesSummary');
  }
  const names=reports.slice(0,3).join(', ')+(ok>3?' and '+(ok-3)+' more':'');
  const summary=ok?`In use · ${names} · ${added} new order${added===1?'':'s'} · ${duplicates} duplicate${duplicates===1?'':'s'} skipped. `:'';
  const msg=summary+(issues.length?issues.join(' ')+' ':'');
  if(ok&&T.length)await refreshPrices(msg,issues.length>0,{fullHistory:true});
  else notice(msg,issues.length>0);
 }finally{working(false)}
}
if(location.hash==='#MSFT'&&D.MSFT)select(['MSFT']);
if(location.hash==='#options'){
 const contracts=symbols.filter(isOption);
 if(contracts.length){
  document.querySelector('[data-cat="Options"]').click();
  lineLayout='Separate';
  select(contracts.slice(0,4));
 }
}

// The sticky sidebar starts below the header and any import or refresh notice.
const panel=$('panel');
function fitPanel(){
 const reserved=$('content').style.minHeight;
 if(reserved)reservePanelSpace(parseFloat(reserved));
 if(window.innerWidth<=800||!panel.getClientRects().length)return;
 const top=Math.max(14,Math.ceil(panel.getBoundingClientRect().top))+'px';
 if(panel.style.getPropertyValue('--panel-top')!==top)panel.style.setProperty('--panel-top',top);
}
window.addEventListener('scroll',fitPanel,{passive:true});
window.addEventListener('resize',fitPanel);
const panelObserver=new ResizeObserver(fitPanel);
for(const el of [document.querySelector('header'),document.querySelector('.notice'),panel])panelObserver.observe(el);
fitPanel();

})();
