'use strict';
const $ = id => document.getElementById(id);
const sampleFiles = /*SAMPLE*/;
const sampleCSV = sampleFiles[0];
const format = value => value.toLocaleString('en-US');
const printDate = (date, opts) => new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{...opts,timeZone:'UTC'});
const labelMonth = m => printDate(m+'-01',{year:'numeric',month:'long'});
const pageSize = 12;
let demo=true, report, view, start=0, mode='business', printReady=false;
let fileVersion=0;

function loadReport(next, isDemo) {
  report=next;
  demo=isDemo;
  $('period').replaceChildren(new Option('All dates',''));
  for (const m of new Set(report.records.map(r => r.date.slice(0,7)).reverse()))
    $('period').add(new Option(labelMonth(m), m));
  if (demo && report.records.length) $('period').value=report.records[0].date.slice(0,7);
  $('mode').textContent=demo ? 'Fictional sample' : 'Local file';
  $('mode').classList.toggle('live',!demo);
  $('summary').textContent=demo ? 'Open a BlueWallet, Sparrow or Electrum export, or a receipt log.' :
    'Review your incoming rows. Nothing is uploaded.';
  $('reset').hidden=demo && report.source==='Sparrow';
  const omitted=report.excluded;
  $('reasons').hidden=!omitted;
  $('reasons').textContent=omitted ?
    'BTC and sats agree. Excluded from this file · Outgoing '+omitted.outgoing+' · Self transfers '+omitted.self+' · Pending '+omitted.pending : '';
  $('source').textContent=report.source;
  $('included').textContent=format(report.records.length);
  $('skipped').textContent=format(report.skipped);
  $('zone').textContent=report.zone==='UTC' ? 'Time in UTC' : 'Time as exported';
  $('after').hidden=true;
  $('error').hidden=true;
  $('brandName').value=demo ? 'Example Studio' : '';
  $('reference').value='';
  $('paid').checked=false;
  $('use').value='personal';
  $('owner').textContent='';
  $('ref').textContent='';
  update();
}

function draw() {
  const graph=$('graph');
  graph.replaceChildren();
  const rows=view.rows;
  $('begin').textContent=$('peak').textContent=$('end').textContent='';
  if (!rows.length) {
    graph.setAttribute('aria-label','No incoming rows');
    return;
  }
  const month=$('period').value;
  const day=n=>Date.parse(n.slice(0,10)+'T00:00:00Z')/86400000;
  const first=day(month ? month+'-01' : rows[0].date);
  const last=month ? Date.UTC(+month.slice(0,4),+month.slice(5),0)/86400000 : day(rows.at(-1).date);
  const interval=Math.ceil((last-first+1)/36);
  const bins=Array(Math.ceil((last-first+1)/interval)).fill(0n);
  for(const row of rows) bins[Math.floor((day(row.date)-first)/interval)]+=row.sats;
  const max=bins.reduce((a,b)=>a>b?a:b,0n);
  const mark=n=>printDate(new Date(n*86400000).toISOString().slice(0,10),
      {day:'numeric',month:'short',...(last-first>365 ? {year:'2-digit'} : {})});
  bins.forEach((sats,i)=>{
    const bar=document.createElement('span');
    const from=first+i*interval;
    bar.title=mark(from)+(interval>1 ? ' – '+mark(Math.min(last,from+interval-1)) : '')+' · '+format(sats)+' sats';
    bar.style.height=Number(10000n*sats/max)/100+'%';
    bar.className=sats===max?'high':sats?'':'blank';
    graph.append(bar);
  });
  $('begin').textContent=mark(first);
  $('end').textContent=first!==last?mark(last):'';
  $('peak').textContent='Peak '+(interval===1?'day':interval+' days')+' · '+format(max)+' sats';
  graph.setAttribute('aria-label','Incoming sats from '+mark(first)+' to '+mark(last)+'. '+$('peak').textContent);
}

function renderRows(all=false) {
  const body=$('records');
  const fragment=document.createDocumentFragment();
  const rows=all ? view.rows : view.rows.slice(start,start+pageSize);
  for (const r of rows) {
    const tr = document.createElement('tr');
    const date=tr.insertCell(), id=tr.insertCell();
    date.append(printDate(r.date.slice(0,10),{day:'numeric',month:'short',year:'numeric'}),' ');
    const time=document.createElement('time');
    time.textContent=r.date.slice(11);
    date.append(time);
    const short=document.createElement('span'), whole=document.createElement('span');
    short.className='short'; short.textContent=r.id.slice(0,8)+'…'+r.id.slice(-6); short.title=r.id;
    whole.className='whole'; whole.textContent=r.id;
    id.append(short,whole);
    tr.insertCell().textContent=format(r.sats);
    fragment.append(tr);
  }
  body.replaceChildren(fragment);
  $('pageEnd').hidden=view.rows.length<=pageSize;
  $('pageLabel').textContent=(start+1)+'–'+(start+rows.length)+' of '+view.rows.length;
  $('prev').disabled=start===0;
  $('next').disabled=start+pageSize>=view.rows.length;
}

function update() {
  start=0;
  const month=$('period').value;
  view=select(report,month);
  $('after').hidden=true;
  $('total').textContent=format(view.total);
  $('btc').textContent=bitcoin(view.total)+' BTC';
  $('recordCount').textContent=format(view.rows.length)+' transaction'+(view.rows.length===1?'':'s');
  const detail=(demo?'Sample · ':'')+(month?labelMonth(month):'All dates')+' · '+format(view.rows.length)+' rows';
  $('exportDetail').textContent=detail;
  $('printDetails').textContent=detail+(demo?'. Try either format for free with fictional data.':'');
  $('empty').hidden=!!view.rows.length;
  $('csv').disabled=$('print').disabled=!view.rows.length;
  $('documentMeta').textContent=(demo?'FICTIONAL SAMPLE · ':'')+report.source+' · '+(month?labelMonth(month):'All dates');
  draw();
  renderRows();
}
$('period').onchange=update;
$('prev').onclick=()=>{start-=pageSize;renderRows()};
$('next').onclick=()=>{start+=pageSize;renderRows()};
$('reset').onclick=()=>{fileVersion++;loadReport(parse(sampleCSV),true);$('import').focus()};
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const file=$('file').files[0];
  $('file').value='';
  if (!file) return;
  const current=++fileVersion;
  $('csv').disabled=$('print').disabled=true;
  $('after').hidden=true;
  try {
    if (file.size>limit) fail('Choose a history file up to 2 MiB.');
    const input=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if (current===fileVersion) {
      const next=parse(input);
      const normalised=input.trim().replaceAll('\r','');
      const sample=sampleFiles.some(s=>normalised===s.trim().replaceAll('\r',''));
      loadReport(next,sample);
    }
  } catch (error) {
    if (current!==fileVersion) return;
    // A failed replacement must not leave an unrelated person's export active.
    loadReport(parse(sampleCSV),true);
    $('error').hidden=false;
    $('error').textContent='File was not loaded. '+(error instanceof TypeError?'Choose a UTF-8 text file.':error.message)+' Showing the fictional sample.';
  }
};

$('csv').onclick=()=>{
  if (!view.rows.length) return;
  const a=document.createElement('a');
  const url=URL.createObjectURL(new Blob([exportCSV(view.rows,report.zone)],{type:'text/csv;charset=utf-8'}));
  a.download=(demo?'SAMPLE-':'')+'bitcoin-receipts-'+($('period').value||'all')+'.csv';
  a.href=url;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  $('afterText').textContent=demo ? 'Sample download started. Open your own history to export real entries.' :
    'CSV download started. If it saved you time, you can support this free export.';
  $('after').hidden=false;
  $('tip').hidden=demo;
  $('after').scrollIntoView({block:'nearest'});
};
$('dismiss').onclick=()=>{$('after').hidden=true;$('csv').focus()};
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('how').onclick=()=>$('help').showModal();
function setup() {
  const branded=$('use').value==='business';
  $('brand').hidden=!branded;
  $('licenceCheck').hidden=demo;
  $('confirmPrint').disabled=branded && (!$('brandName').value.trim() || (!demo && !$('paid').checked));
}
$('print').onclick=()=>{setup();$('setup').showModal()};
for(const id of ['brandName','paid','use']) $(id).oninput=setup;
$('confirmPrint').onclick=()=>{
  if ($('confirmPrint').disabled) return;
  const branded=$('use').value==='business';
  $('owner').textContent=branded ? $('brandName').value.trim() : 'Personal statement';
  $('ref').textContent=branded ? $('reference').value.trim() : '';
  $('setup').close();
  printReady=true;
  window.print();
};
window.addEventListener('beforeprint',()=>{
  if(!printReady) { $('owner').textContent='Personal statement'; $('ref').textContent=''; }
  renderRows(true);
});
window.addEventListener('afterprint',()=>{
  printReady=false;
  $('owner').textContent='';
  $('ref').textContent='';
  renderRows();
});

const prices={
  btc:{address:'bc1qgrl4xqvdu03hwacv02jtky4cp6yls0fq05mywx',business:'6,900 sats',tip:'1,600 sats',businessBTC:'0.00006900 BTC',tipBTC:'0.00001600 BTC'},
  eth:{address:'0xb67072a78A7a59B9cD2d50605595d1Da4332b65F',business:'0.0023 ETH',tip:'0.00055 ETH'}
};
const requests=/*REQUESTS*/;
let paymentRevision=0;
function hideCode() {
  $('scan').hidden=true;
  $('scanImage').replaceChildren();
  $('scanDetails').replaceChildren();
  $('showCode').setAttribute('aria-expanded','false');
  $('showCode').textContent='Show QR code';
}
function paymentDetails() {
  paymentRevision++;
  hideCode();
  const option=prices[$('network').value];
  $('due').textContent=option[mode];
  $('equivalent').textContent=option[mode+'BTC']||'';
  $('address').textContent=option.address;
  $('copyStatus').textContent='';
}
function pay(kind) {
  mode=kind;
  const buying=mode==='business';
  $('paymentTitle').textContent=buying?'Business licence':'Support free exports';
  $('amountLabel').textContent=buying?'One-off price':'Optional suggestion';
  $('purpose').textContent=buying ?
    'One business can use version 1.0 for branded PDF reports, including client work. CSV and personal PDFs stay free.' :
    'Your CSV is already available. Any amount is welcome and entirely optional. A tip does not buy a business licence.';
  $('terms').textContent=buying ?
    'Pay once, plus fees. Keep the confirmed transaction ID. Select Business and tick the licence box to print. You can share reports. Keep the template within your business.' :
    'A tip supports development and has no reward. Network fees are extra. Skip the tip if the fee is too high.';
  $('network').value='btc';
  paymentDetails();
  $('payments').showModal();
  $('payments').scrollTop=0;
}
$('payments').addEventListener('close',()=>{
  if ($('payments').open) return;
  paymentRevision++;
  hideCode();
  $('copyStatus').textContent='';
});
$('network').onchange=paymentDetails;
$('showCode').onclick=()=>{
  if (!$('scan').hidden) return hideCode();
  const network=$('network').value;
  const option=prices[network];
  const image=new Image(204,204);
  image.alt='QR code for the amount and address shown above';
  image.src=requests[mode][network];
  const caption=(mode==='business'?'Business licence':'Optional tip')+' · '+option[mode];
  const note=document.createElement('small');
  note.textContent=network==='btc'?'Bitcoin mainnet · on-chain only':'Ethereum mainnet · chain 1';
  $('scanDetails').replaceChildren(caption,note);
  $('scanImage').replaceChildren(image);
  $('scan').hidden=false;
  $('showCode').setAttribute('aria-expanded','true');
  $('showCode').textContent='Hide QR code';
  const panel=$('scan').parentElement;
  const visible=panel.offsetHeight+16 <= $('payments').clientHeight;
  (visible?panel:$('scan')).scrollIntoView({block:'nearest'});
};
$('tip').onclick=()=>pay('tip');
$('business').onclick=$('payLink').onclick=()=>pay('business');
$('copy').onclick=async()=>{
  const network=$('network').value;
  const value=prices[network].address;
  const revision=++paymentRevision;
  const current=()=>revision===paymentRevision && $('payments').open && value===$('address').textContent;
  try {
    await navigator.clipboard.writeText(value);
    if (current()) $('copyStatus').textContent=network==='btc'?'Bitcoin address copied':'Ethereum address copied';
  } catch {
    if (!current()) return;
    window.getSelection().selectAllChildren($('address'));
    $('copyStatus').textContent='Address selected. Copy it manually.';
  }
};
loadReport(parse(sampleCSV),true);
