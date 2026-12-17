// SPDX-License-Identifier: MIT
// A minimal, auditable hand-off between the local converter and the MCP process.
// Each month is explicit. No arbitrary user text, transaction IDs or raw rows.
const format='bitcoin-months/1';
const formats=new Map([
  ['Sparrow',['UTC']],
  ['BlueWallet',['UTC']],
  ['Electrum',['as exported']],
  ['Standard CSV',['UTC','as exported']],
  ['Bitcoin Receipt Log',['UTC']]
]);
export const validMonth=v=>typeof v==='string' && /^20\d\d-(?:0[1-9]|1[0-2])$/.test(v);
const fields=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&
    Object.keys(x).length===k.length&&k.every(key=>Object.hasOwn(x,key));
const reject=()=>{throw Error('Expected one reviewed monthly totals file. Run prepare.mjs with a supported export.')};

export function checked(x){
  if(!fields(x,['format','source','timeBasis','months'])||x.format!==format||
     !formats.get(x.source)?.includes(x.timeBasis)||!Array.isArray(x.months)||
     !x.months.length||x.months.length>12)reject();
  let previous='',rows=0;
  const months=x.months.map(m=>{
    if(!fields(m,['month','entries','sats'])||!validMonth(m.month)||m.month<=previous||
       !Number.isInteger(m.entries)||m.entries<0||m.entries>5000||
       typeof m.sats!=='string'||!/^(?:0|[1-9]\d{0,19})$/.test(m.sats))reject();
    const amount=BigInt(m.sats),count=BigInt(m.entries);
    if(amount<count||amount>2100000000000000n*count)reject();
    rows+=m.entries;
    previous=m.month;
    return {month:m.month,entries:m.entries,sats:amount.toString()};
  });
  if(rows>5000)reject();
  return {format,source:x.source,timeBasis:x.timeBasis,months};
}

export function encode(x){
  return JSON.stringify(checked(x),null,2)+'\n';
}

export function decode(text){
  // Canonical JSON eliminates ambiguous double keys and hidden extra fields.
  const snapshot=checked(JSON.parse(text));
  if(encode(snapshot)!==text.replaceAll('\r\n','\n'))reject();
  return snapshot;
}

export function fromReport(report, chosen) {
  if(!Array.isArray(chosen)||chosen.length<1||chosen.length>12||
     chosen.some(m=>!validMonth(m))||new Set(chosen).size!==chosen.length)
    throw Error('Choose one to twelve distinct months in YYYY-MM format.');
  const months=chosen.slice().sort().map(month=>{
    const rows=report.records.filter(row=>row.date.slice(0,7)===month);
    return {month,entries:rows.length,sats:rows.reduce((n,row)=>n+row.sats,0n).toString()};
  });
  return checked({format,source:report.source,timeBasis:report.zone,months});
}

export const example={
  format,source:'Sparrow',timeBasis:'UTC',
  months:[{month:'2026-03',entries:5,sats:'101300'},{month:'2026-04',entries:2,sats:'29900'}]
};

function bitcoin(sats){
  const s=sats.toString().padStart(9,'0');
  return s.slice(0,-8)+'.'+s.slice(-8);
}
export function describe(x,mode,month){
  const doc=checked(x);
  if(mode!=='example'&&mode!=='reviewed')reject();
  const months=doc.months.filter(m=>month===undefined||month===m.month);
  if(!months.length)throw Error('That month is outside the selected set.');
  const total=months.reduce((n,row)=>n+BigInt(row.sats),0n);
  return {
    mode,source:doc.source,timeBasis:doc.timeBasis,
    months:months.map(m=>({...m,btc:bitcoin(m.sats)})),
    selectedEntries:months.reduce((a,b)=>a+b.entries,0),
    selectedSats:total.toString(),selectedBtc:bitcoin(total),
    note:(mode==='example'?'Fictional data. ':'')+
      'Positive entries in the selected export only. A zero means no matching rows in that file. '+
      'Transfers between your own accounts can be included. These totals cannot establish income, sales, balances or settlement.'
  };
}
