// SPDX-License-Identifier: MIT
// Work only on wallet *transaction exports*. Retain order, UTC, signed values,
// optional fees, balances and IDs. Never propagate arbitrary text to a spreadsheet.
import {csv,limit} from './examples.mjs';

const maxCoin=2100000000000000n;
const standard=['Date (UTC)','Label','Value','Balance','Fee'];
const unitLabels=['BTC','sats'];
const reject=message=>{throw Error(message)};
const headerError='Choose an original Sparrow Transactions CSV with matching Value, Balance and Fee units.';
const noteError='Unexpected text at the end of the table. Use an original export.';

function schema(columns){
  if(!columns||![6,7,9].includes(columns.length))reject(headerError);
  if(columns[0]!==standard[0]||columns[1]!==standard[1]||columns.at(-1)!=='Txid')
    reject(headerError);
  const unit=unitLabels.find(u=>[2,3,4].every(i=>columns[i]===standard[i]+' ('+u+')'));
  if(!unit)reject(headerError);
  const fiat=columns.length>6?columns[5].match(/^Value \(([A-Z]{3})\)$/)?.[1]:null;
  if(columns.length>6&&(!fiat||fiat==='BTC'))reject(headerError);
  if(columns.length===9&&(columns[6]!=='Cost Basis ('+fiat+')'||columns[7]!=='Gain ('+fiat+')'))
    reject(headerError);
  return {unit,fiat};
}

function unitsInSats(text,unit,index,column,format){
  const error='Check the '+column+' in transaction '+index+'. Use whole sats or exactly eight BTC decimals as exported by Sparrow.';
  if(unit==='BTC'){
    const decimal=/^-?(?:0|[1-9]\d{0,7})([.,])\d{8}$/.exec(text);
    if(!decimal)reject(error);
    if(format.separator&&format.separator!==decimal[1])reject('Mixed decimal separators. Use one original export.');
    format.separator=decimal[1];
    text=text.replace(decimal[1],'');
  }else if(!/^-?(?:0|[1-9]\d{0,15})$/.test(text))reject(error);
  const n=BigInt(text);
  if(n>maxCoin||n< -maxCoin||(column!=='value'&&n<0n))reject(error);
  return n;
}

export function asUnit(n,unit){
  if(n===null)return '';
  if(typeof n!=='bigint'||!unitLabels.includes(unit))reject('Choose BTC or sats.');
  if(unit==='sats')return String(n);
  const magnitude=(n<0n?-n:n).toString().padStart(9,'0');
  return (n<0n?'-':'')+magnitude.slice(0,-8)+'.'+magnitude.slice(-8);
}

function dateIsValid(x){
  if(x==='Unconfirmed')return true;
  if(!/^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/.test(x))return false;
  const iso=x.replace(' ','T')+'.000Z',d=new Date(iso);
  return Number.isFinite(d.valueOf())&&d.toISOString()===iso;
}

export function checkSparrow(text){
  if(typeof text!=='string'||!text||text.length>limit||text.includes('\0')||text.includes('\uFFFD')||
      new TextEncoder().encode(text).length>limit)reject('Use a nonempty UTF-8 CSV up to 2 MiB.');
  const [header,...input]=csv(text.replace(/^\uFEFF/,''));
  const {unit,fiat}=schema(header);
  const seen=new Set(),rows=[],format={};
  let notes=0,confirmedIn=0n,pending=0,blankFees=0,previous=0n,excludedPending=0;
  for(const row of input){
    if(row[0].startsWith('#')){
      if(!fiat||!rows.length||row.length!==1||notes>1||
          (notes===0&&!row[0].startsWith('# Historical '+fiat+' '))||
          (notes===1&&(header.length!==9||!row[0].startsWith('# The cost basis '))))reject(noteError);
      notes++;
      continue;
    }
    const i=rows.length+1;
    if(notes||row.length!==header.length)reject('Check the column count in transaction '+i+'.');
    if(i>5000)reject('The maximum is 5,000 transactions.');
    if(!dateIsValid(row[0]))reject('Invalid UTC time or confirmation status in transaction '+i+'.');
    const id=row.at(-1);
    if(!/^[a-f0-9]{64}$/i.test(id))reject('Invalid transaction ID in transaction '+i+'.');
    if(seen.has(id.toLowerCase()))reject('Repeated transaction ID in transaction '+i+'.');
    seen.add(id.toLowerCase());
    const value=unitsInSats(row[2],unit,i,'value',format);
    const balance=unitsInSats(row[3],unit,i,'balance',format);
    const fee=row[4]===''?null:unitsInSats(row[4],unit,i,'fee',format);
    if(fee===null)blankFees++;
    const waiting=row[0]==='Unconfirmed';
    if(waiting)pending++;
    if(!waiting&&value>0n)confirmedIn+=value;
    // Sparrow can leave positive pending entries out of its running balance.
    // The signed transaction value already includes the wallet's net change.
    if(waiting&&value>0n&&balance===previous)excludedPending++;
    else if(previous+value!==balance)
      reject('The running balance does not match at transaction '+i+'. Check for a missing, reordered or edited row. Use a complete export starting at zero.');
    previous=balance;
    rows.push(Object.freeze({date:row[0],id,value,balance,fee}));
  }
  if(!rows.length)reject('This export contains no transactions.');
  return Object.freeze({unit,fiat,notes,confirmedIn,pending,excludedPending,blankFees,
    decimal:format.separator??null,rows:Object.freeze(rows)});
}

export function convertSparrow(text,target){
  if(!unitLabels.includes(target))reject('Choose BTC or sats.');
  const source=checkSparrow(text);
  return {source,output:validatedCopy(source,target)};
}

// Input is the immutable result of checkSparrow. Keep the original CSV out
// of the browser's active state when switching between output units.
function validatedCopy(source,target){
  const header='Date (UTC),Label,Value ('+target+'),Balance ('+target+'),Fee ('+target+'),Txid';
  const lines=source.rows.map(r=>[r.date,'',asUnit(r.value,target),asUnit(r.balance,target),asUnit(r.fee,target),r.id].join(','));
  const output=[header,...lines,''].join('\r\n');
  // Do a second parse of the exact bytes we offer before allowing a save.
  const result=checkSparrow(output);
  if(result.unit!==target||result.rows.length!==source.rows.length||
     source.rows.some((a,i)=>['id','date','value','balance','fee'].some(k=>a[k]!==result.rows[i][k])))
    reject('Could not verify the converted amounts. No file was saved.');
  return output;
}
