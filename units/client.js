// SPDX-License-Identifier: MIT
const byId=name=>document.getElementById(name);
const units=Array.from(document.querySelectorAll('input[name=unit]'));
const tabs=Array.from(document.querySelectorAll('[data-col]'));
const onDisk=location.protocol==='file:';
const perPage=8;
let state=null,generation=0,pageNumber=0,column='value';

function invalidate(){
  generation++;
  state=null;
  pageNumber=0;
  column='value';
  byId('results').hidden=true;
  byId('rows').replaceChildren();
  byId('save').disabled=true;
  byId('support').hidden=true;
  byId('agreed').checked=false;
  for(const input of units)input.checked=false;
  for(const k of ['feedback','alert','save-status','where','count','pending','check','explain','source','input-title'])
    byId(k).textContent='';
  byId('file').value='';
}

function wipe(message){
  invalidate();
  byId('feedback').textContent=message;
}

function problem(message){
  invalidate();
  byId('alert').textContent=message;
}

function show(raw,isExample){
  invalidate();
  let source;
  try{source=checkSparrow(raw)}
  catch(e){problem(e.message);return}
  state={isExample,source,target:source.unit==='sats'?'BTC':'sats'};
  byId('source').textContent=(isExample?'Fictional example':'Your local file')+' · '+source.unit+' input';
  byId('count').textContent=source.rows.length.toLocaleString('en-US')+(source.rows.length===1?' row checked':' rows checked');
  byId('pending').textContent=source.pending+' pending · '+source.blankFees+' blank '+(source.blankFees===1?'fee':'fees');
  byId('accept').hidden=isExample;
  byId('results').hidden=false;
  byId('feedback').textContent=isExample?'':'Read locally. Review the values and save before closing this tab.';
  for(const input of units)input.checked=input.value===state.target;
  refreshOutput();
}

function refreshOutput(){
  const current=state;
  if(!current)return;
  byId('agreed').checked=false;
  byId('support').hidden=true;
  byId('save-status').textContent='';
  try{
    current.output=validatedCopy(current.source,current.target);
  }catch(e){problem(e.message);return}
  byId('save').disabled=!current.isExample;
  byId('check').textContent=current.target===current.source.unit?
    'Same unit. The copy uses the standard six columns.':
    'All amounts matched after conversion.';
  byId('label').textContent='Save '+(current.isExample?'example ':'')+current.target+' CSV';
  render();
}

function render(){
  if(!state)return;
  const src=state.source,other=src.unit==='BTC'?'sats':'BTC';
  const label={value:'Transaction values',balance:'Running balances',fee:'Transaction fees'}[column];
  byId('input-title').textContent=label;
  byId('from').textContent=src.unit;
  byId('to').textContent=other;
  byId('rows').parentElement.classList.toggle('save-left',state.target===src.unit);
  byId('explain').textContent={
    value:'Values are signed. A negative amount reduces the balance. Each saved file includes all three amount columns.',
    fee:'A dash means no fee was recorded. A zero means the file contains a zero. Fees remain separate in the output.',
    balance:'Starts at zero. '+(src.excludedPending?src.excludedPending+' pending incoming '+(src.excludedPending===1?'amount is':'amounts are')+' excluded from the balance in this file.':'Each amount changes the running balance as shown in the input.')
  }[column];
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.col===column));
  const first=pageNumber*perPage,stop=Math.min(first+perPage,src.rows.length);
  const body=byId('rows');
  body.replaceChildren();
  for(const r of src.rows.slice(first,stop)){
    const tr=document.createElement('tr');
    const amount=r[column];
    const date=r.date==='Unconfirmed'?'Pending':r.date.slice(0,10);
    for(const cell of [date,asUnit(amount,src.unit)||'—',asUnit(amount,other)||'—']){
      const td=document.createElement('td');
      td.textContent=cell;
      tr.append(td);
    }
    body.append(tr);
  }
  byId('where').textContent=(first+1)+'–'+stop+' of '+src.rows.length;
  byId('prev').disabled=pageNumber===0;
  byId('next').disabled=stop===src.rows.length;
}

byId('open').disabled=!onDisk;
byId('local').hidden=onDisk;
byId('open').onclick=()=>{if(onDisk)byId('file').click()};
byId('file').onchange=async event=>{
  if(!onDisk)return;
  const file=event.target.files?.[0];
  if(!file)return;
  wipe('Reading your local CSV…');
  const token=generation;
  if(!/\.csv$/i.test(file.name)||!file.size||file.size>limit){problem('Choose a nonempty Transactions .csv file up to 2 MiB.');return}
  let text;
  try{
    const bytes=await file.arrayBuffer();
    if(generation!==token)return;
    text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  }catch{
    if(generation===token)problem('This file could not be read as UTF-8 CSV.');
    return;
  }
  show(text,false);
};
byId('example').onclick=()=>show(sample,true);
byId('clear').onclick=()=>{wipe('Cleared. Open a CSV or choose the fictional example.');(onDisk?byId('open'):byId('example')).focus()};
for(const input of units)input.onchange=()=>{
  if(!state||!input.checked)return;
  state.target=input.value;
  refreshOutput();
};
for(const tab of tabs)tab.onclick=()=>{column=tab.dataset.col;render()};
byId('prev').onclick=()=>{if(pageNumber>0){pageNumber--;render()}};
byId('next').onclick=()=>{if(state&&(pageNumber+1)*perPage<state.source.rows.length){pageNumber++;render()}};
byId('agreed').onchange=()=>{byId('save').disabled=!state||!byId('agreed').checked};
byId('save').onclick=()=>{
  if(!state||(!state.isExample&&(!onDisk||!byId('agreed').checked)))return;
  const name='sparrow-'+(state.isExample?'example-':'')+state.target.toLowerCase()+'-copy.csv';
  const link=document.createElement('a');
  try{
    link.href=URL.createObjectURL(new Blob([state.output],{type:'text/csv;charset=utf-8'}));
    link.download=name;
    document.body.append(link);link.click();
    byId('save-status').textContent='Check Downloads for '+name+'. Keep transaction history private.';
    byId('support').hidden=state.isExample;
  }catch{byId('save-status').textContent='The browser could not prepare the download.'}
  finally{link.remove();if(link.href)setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
};
window.addEventListener('pagehide',invalidate);
show(sample,true);
