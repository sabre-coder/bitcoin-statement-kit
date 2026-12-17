// SPDX-License-Identifier: MIT
import {parse,select,bitcoin,exportCSV,examples,csv} from './examples.mjs';
import {convertSparrow} from './units.mjs';

const el = id => document.getElementById(id);
const num = n => n.toLocaleString('en-US');
const monthName = (month, short=false) => month ?
  new Date(month+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:short?'short':'long',year:'numeric',timeZone:'UTC'}) :
  'All months';
const day = date => date ? new Date(date.split(' ')[0]+'T00:00:00Z').toLocaleDateString('en-GB',
  {month:'short',day:'numeric',timeZone:'UTC'}) : '—';
const wallets = Array.from(document.querySelectorAll('[data-wallet]'));
let wallet, report, input, result;

function changeWallet(next) {
  wallet=next;
  report=parse(examples[wallet]);
  for(const item of wallets) item.setAttribute('aria-pressed',String(item.dataset.wallet===wallet));
  const [fields,...rows]=csv(examples[wallet]);
  input=rows.map(row=>{
    const get=field=>row[fields.indexOf(field)];
    if(wallet==='sparrow') {
      const date=get('Date (UTC)');
      const n=Number(get('Value (sats)'));
      return {
        date:date==='Unconfirmed'?'':date, id:get('Txid'), label:get('Label'), amount:num(n),
        reason:date==='Unconfirmed'?'Pending':n<0?'Outgoing':''
      };
    }
    if(wallet==='bluewallet') {
      const type=get('Type');
      return {
        date:get('Date').slice(0,10), id:get('Transaction ID'), label:get('Memo'),
        amount:num(BigInt(get('Amount (sats)'))),
        reason:get('Status')==='Pending'?'Pending':type==='Send'?'Outgoing':type==='Self transfer'?'Self':''
      };
    }
    const onChain=get('oc_transaction_hash');
    const settled=Number(get('confirmations'))>0;
    const value=get(onChain?'amount_chain_bc':'amount_lightning_bc');
    // Both bundled examples use exactly eight decimal places.
    return {
      date:get('timestamp'), id:onChain, label:get('label'), amount:num(BigInt(value.replace('.',''))),
      reason:!onChain?'Lightning':!settled?'Pending':''
    };
  });
  const months=[...new Set(report.records.map(r=>r.date.slice(0,7)))];
  el('period').replaceChildren(...[...months,''].map(m=>new Option(monthName(m),m)));
  el('period').selectedIndex=0;
  draw();
}

function draw(){
  const month=el('period').value;
  result=select(report,month);
  const selected=new Set(result.rows.map(row=>row.id));
  el('period-label').textContent=monthName(month)+' · Incoming';
  el('sats').textContent=num(result.total);
  el('btc').textContent=bitcoin(result.total)+' BTC';
  el('input-summary').textContent=report.source+' · '+input.length+' fictional rows';
  el('time').textContent=report.zone==='UTC'?'Date · UTC':'Date';
  el('tally').textContent=result.rows.length+' of '+input.length+' rows included';
  el('data').replaceChildren(...input.map(row=>{
    const included=selected.has(row.id);
    const tr=document.createElement('tr');
    if(included) tr.className='included';
    for(const [index,value] of [day(row.date),row.label,row.amount,included?'Included':row.reason||'Other month'].entries()){
      const td=document.createElement('td');
      if(index===2) td.className='num';
      td.textContent=value;
      tr.appendChild(td);
    }
    return tr;
  }));
  el('totals-graphic').replaceChildren(...result.rows.map(row=>{
    const bar=document.createElement('span');
    bar.style.flexGrow=String(row.sats);
    return bar;
  }));
  el('message').textContent=[report.source,monthName(month),el('tally').textContent,num(result.total)+' sats'].join('. ');
  el('explanation').textContent=wallet==='bluewallet'
    ? 'The BTC and sats amounts agree. Only confirmed on-chain receipts count. Self means a transfer within this wallet.'
    : wallet==='sparrow'
    ? 'Each green segment represents one included amount. Outgoing and pending rows stay out of the total.'
    : 'Each green segment represents one included amount. The original uses BTC. This example displays whole sats and keeps the original dates.';
}

function download(name,data,source=wallet){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));
  a.download='example-'+source+'-'+name+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

for(const button of wallets) button.addEventListener('click',()=>changeWallet(button.dataset.wallet));
el('period').addEventListener('change',draw);
el('download').addEventListener('click',()=>download(el('period').value||'all',exportCSV(result.rows,report.zone)));
el('raw').addEventListener('click',()=>download('original',examples[wallet]));
el('try-blue').addEventListener('click',()=>{
  changeWallet('bluewallet');
  document.querySelector('[data-wallet="bluewallet"]').focus({preventScroll:true});
});
changeWallet(location.hash==='#bluewallet'?'bluewallet':'sparrow');
el('example').hidden=false;
el('try-blue').hidden=false;

for(const button of document.querySelectorAll('[data-unit]')){
  const unit=button.dataset.unit;
  button.addEventListener('click',()=>{
    const converted=convertSparrow(examples.sparrow,unit);
    download('all-rows-'+unit.toLowerCase(),converted.output,'sparrow');
    el('message').textContent='Prepared the complete fictional Sparrow CSV in '+unit+'.';
  });
}
el('unit-downloads').hidden=false;
