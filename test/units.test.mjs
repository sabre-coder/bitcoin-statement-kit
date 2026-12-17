// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import test from 'node:test';
import {checkSparrow,convertSparrow,asUnit} from '../docs/units.mjs';
import {examples,limit,parse,select} from '../docs/examples.mjs';

const raw=examples.sparrow,btc=convertSparrow(raw,'BTC').output;
const header=raw.split('\n')[0];
const id='ABCdeF12'.repeat(8);
const ts='2024-02-29 14:45:06';
const line=(n,f='',b=n)=>header+'\n'+[ts,'',n,b,f,id].join(',');
const full=raw.trim().split('\n');
const malformed=(text,re)=>assert.throws(()=>convertSparrow(text,'BTC'),re);

test('uses exact BTC conversions for every amount, sees an outgoing and a pending row',()=>{
  const {source,output}=convertSparrow(raw,'BTC');
  assert.equal(source.unit,'sats');assert.equal(source.confirmedIn,131200n);
  assert.equal(source.pending,1);assert.equal(source.blankFees,8);
  assert.equal(source.rows.length,9);assert.equal(source.rows[2].value,-3400n);
  assert.equal(source.rows[2].fee,200n);
  assert.equal(output.split('\r\n')[3],'2026-03-13 23:40:44,,-0.00003400,0.00026300,0.00000200,'+'3'.repeat(64));
  assert.equal(output.split('\r\n')[1],'2026-03-02 08:18:22,,0.00008200,0.00008200,,'+'1'.repeat(64));
  assert.deepEqual(checkSparrow(btc).rows,source.rows);
  assert.equal(convertSparrow(btc,'sats').output,convertSparrow(raw,'sats').output);
  assert.equal(select(parse(output)).total,source.confirmedIn);
});
test('handles the minimum, maximum and negative signed values including leading zeros',()=>{
  assert.equal(asUnit(-1n,'BTC'),'-0.00000001');
  assert.equal(asUnit(-100000001n,'BTC'),'-1.00000001');
  assert.equal(asUnit(2100000000000000n,'BTC'),'21000000.00000000');
  assert.equal(asUnit(100000000n,'sats'),'100000000');
  assert.equal(asUnit(0n,'BTC'),'0.00000000');
  assert.throws(()=>asUnit(1,'sats'));
  assert.throws(()=>convertSparrow(raw,'mBTC'));
  for(const n of ['0','1','99999999','100000000','2100000000000000']){
    const out=convertSparrow(line(n,0),'BTC');
    assert.equal(checkSparrow(out.output).rows[0].value,BigInt(n));
    assert.equal(checkSparrow(out.output).rows[0].fee,0n);
  }
});
test('non-currency text, labels, Unicode and spreadsheet expressions never reach the output',()=>{
  const input='\uFEFF'+raw.replace('"Print, A1"','"=HYPERLINK(""NotPublic"",\n""Åda"")"').replace('Second order','+99999').replaceAll('\n','\r\n');
  assert.equal(convertSparrow(input,'BTC').output,btc);
  assert.doesNotMatch(JSON.stringify(checkSparrow(input),(_,v)=>typeof v==='bigint'?String(v):v),/HYPERLINK|NotPublic|Åda|\+99999/);
  assert.equal(checkSparrow(line('10')).rows[0].id,id);
});
test('current and expanded fiat layouts are omitted with their footer',()=>{
  for(const extra of [false,true]){
    const h='Value (AUD),'+(extra?'Cost Basis (AUD),Gain (AUD),':'');
    const data='15.50,'+(extra?'10.00,5.50,':'');
    const cash=line(10).replace('Txid',h+'Txid').replace(id,data+id)+
      '\r\n\r\n# Historical AUD values are approximate.'+(extra?'\n# The cost basis and gain notes.':'');
    const out=convertSparrow(cash,'BTC');
    assert.equal(out.source.fiat,'AUD');
    assert.equal(out.source.notes,extra?2:1);
    assert.equal(out.output,convertSparrow(line(10),'BTC').output);
    for(const s of [cash.replace('Value (AUD)','Value (BTC)'),cash.replace('Historical','Random'),cash+'\n'+full[2]])malformed(s);
    if(extra)malformed(cash.replace('Gain (AUD)','Gain (USD)'));
  }
});
test('accepts quoted decimal comma BTC with consistent eight-place precision',()=>{
  const local=btc.replaceAll(/(-?\d+)\.(\d{8})/g,'"$1,$2"');
  assert.equal(convertSparrow(local,'BTC').output,btc);
  assert.equal(checkSparrow(local).decimal,',');
  malformed(local.replace('"0,00008200"','0.00008200'),/Mixed/);
  for(const x of ['0.000082','82e-6','"0,000"','0.000082000','1,234.00008200','+0.00008200','8200'])
    malformed(btc.replace('0.00008200',x));
});
test('does not add a fee twice and checks Sparrow pending balance alternatives',()=>{
  const excluded=raw.replace('135600','127800');
  assert.equal(checkSparrow(excluded).excludedPending,1);
  assert.equal(checkSparrow(raw).excludedPending,0);
  assert.equal(checkSparrow(raw.replace('2026-03-13 23:40:44','Unconfirmed')).pending,2);
  malformed(raw.replace('135600','127801'),/balance/);
  malformed(raw.replace('26300','26100'),/balance/);
  malformed(full.filter((_,i)=>i!==2).join('\n'),/transaction 2/);
  malformed([full[0],full[2],full[1]].join('\n'),/balance/);
});
test('rejects wrong schema, mixed units, ambiguous numbers and incomplete rows',()=>{
  for(const s of [raw.replace('Fee (sats)','Fee (BTC)'),raw.replace('sats','sat'),raw.replace('Label',''),
    raw.replace('Balance','Fee'),raw.replace('Txid','Value (sats)'),raw.replace('UTC','Local'),
    raw.replace('3400,26300,200','3400,26300,-200'),raw.replace('3400,26300,200','3400,26300'),
    raw.replace('Fee (sats)','Fee (mBTC)'),raw.replace('Print, A1','Err"or'),examples.electrum,header,
    ...['=1','+1','01','100.0','2100000000000001','-1000','12f','1/2','1e4','Infinity','0x1',' 1',''].map(n=>line(n))])malformed(s);
});
test('rejects duplicate IDs, impossible dates, extra records, unrecognised comments and oversized inputs',()=>{
  for(const s of [line(1)+'\n'+line(1,'',2).split('\n')[1].toLowerCase(),
    line(1).replace('2024-02-29','2025-02-29'),line(1).replace('14:45','24:45'),line(1).replace(id,'a'.repeat(63)),
    raw.replace('Unconfirmed','unknown'),raw+'\n# junk',raw+'\n"x',raw+'\n\u0000',raw.replace('Pending','\uFFFD'),
    null,{},'','no headers','x'.repeat(limit+1),'☃'.repeat(limit/3+1)])malformed(s);
});
test('independent reference checks a 5,000-row history and a 5,001-row rejection',()=>{
  const rows=[header],expected=[header.replaceAll('sats','BTC')];
  let state=314159,bal=0;
  const ref=n=>(n<0?'-':'')+Math.floor(Math.abs(n)/1e8)+'.'+String(Math.abs(n)%1e8).padStart(8,'0');
  for(let i=1;i<=5000;i++){
    state=state*48271%2147483647;
    const amount=Math.max(-bal,state-950000000);
    bal+=amount;
    const fee=i%3?null:state%3000;
    const h=i.toString(16).padStart(64,'0');
    const t=i%5?ts:'Unconfirmed';
    rows.push([t,'private',amount,bal,fee??'',h].join(','));
    expected.push([t,'',ref(amount),ref(bal),fee===null?'':ref(fee),h].join(','));
  }
  const input=rows.join('\r\n');
  const {output}=convertSparrow(input,'BTC');
  assert.equal(output,expected.join('\r\n')+'\r\n');
  assert.deepEqual(checkSparrow(convertSparrow(output,'sats').output).rows,checkSparrow(input).rows);
  malformed(input+'\n'+[ts,'',0,bal,'',id].join(','),/5,000/);
});
