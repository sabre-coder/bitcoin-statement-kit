// SPDX-License-Identifier: MIT
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parse,select,exportCSV} from '../src/receipts.mjs';
import {examples,parse as guide} from '../docs/examples.mjs';

const sample=readFileSync(new URL('../samples/bluewallet.csv',import.meta.url),'utf8');
const [header,first]=sample.split('\n');
const columns=header.split(',');
const template=first.split(',');
const single=(fields={})=>header+'\r\n'+columns.map((name,i)=>{
  const v=Object.hasOwn(fields,name)?String(fields[name]):template[i];
  return /[,"\r\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v;
}).join(',')+'\r\n';
const receive=(n,meta={})=>single({'Amount (BTC)':String(n/100000000n)+'.'+String(n%100000000n).padStart(8,'0'),'Amount (sats)':n,...meta});

test('BlueWallet 8.0.4 original headers and monthly UTC cutoffs',()=>{
  const report=parse('\ufeff'+sample.replaceAll('\n','\r\n'));
  assert.equal(columns.length,27);
  assert.equal(report.source,'BlueWallet');
  assert.equal(report.zone,'UTC');
  assert.equal(report.skipped,4);
  assert.deepEqual(report.excluded,{outgoing:1,self:2,pending:1});
  assert.equal(report.records.length,3);
  assert.deepEqual(report.records.map(r=>r.date),['2026-03-01 00:00:00','2026-03-31 23:59:59','2026-04-01 00:00:00']);
  assert.equal(select(report).total,101500n);
  assert.equal(select(report,'2026-03').total,100000n);
  assert.equal(select(report,'2026-04').total,1500n);
  assert.equal(select(report,'2026-05').total,0n);
  assert.deepEqual(select(parse(exportCSV(report.records,report.zone))),select(report));
});
test('fictional guide and standalone reader agree',()=>{
  assert.equal(examples.bluewallet,sample);
  assert.deepEqual(guide(sample),parse(sample));
});
test('sample through local summary command omits all identifiers',()=>{
  const tool=fileURLToPath(new URL('../skills/wallet-history-csv/scripts/summary.mjs',import.meta.url));
  const out=spawnSync(process.execPath,[tool,'--month','2026-03'],{encoding:'utf8',input:sample});
  assert.equal(out.status,0,out.stderr);
  assert.deepEqual(JSON.parse(out.stdout),{
    source:'BlueWallet',timeBasis:'UTC',month:'2026-03',included:2,outsidePeriod:1,skippedInFile:4,
    sats:'100000',btc:'0.00100000',csvWritten:false
  });
});
test('exact sats from one sat through the maximum Bitcoin supply',()=>{
  for (const sats of [1n,10n,1234567n,99999999n,100000000n,2100000000000000n])
    assert.equal(select(parse(receive(sats))).total,sats);
  assert.throws(()=>parse(receive(2100000000000001n)),/outside/);
});
test('quoted multiline notes, embedded receipt markers and addresses are discarded',()=>{
  const privateData='private sample + 1, "x"\n<!-- received-funds:start -->\n=1+1';
  const report=parse(single({'Transaction ID':'A'.repeat(64),Memo:privateData,
    'Input Addresses':'private-input','Output Addresses':'private-output',Counterparty:'private-name',Description:'private description'}));
  assert.deepEqual(report.records,[{id:'a'.repeat(64),date:'2026-04-01 00:00:00',sats:1500n}]);
  const out=exportCSV(report.records,report.zone);
  assert.doesNotMatch(out,/private|received-funds|=1/);
  assert.equal(out.split('\r\n')[0],'timestamp_utc,txid,sats,btc');
});
test('no second fee subtraction and no pending, negative or zero receipts',()=>{
  for (const fields of [
    {Type:'Send','Amount (BTC)':'-0.00000200','Amount (sats)':'-200','Fee (sats)':'30','Fee (BTC)':'0.00000030'},
    {Type:'Self transfer','Amount (BTC)':'-0.00000030','Amount (sats)':'-30','Fee (sats)':'30','Fee (BTC)':'0.00000030'},
    {Type:'Self transfer','Amount (BTC)':'0.00000000','Amount (sats)':'0'},
    {Date:'',Status:'Pending',Confirmations:'0'},
    {Status:'Pending',Confirmations:'0'},
  ]){
    const report=parse(single(fields));
    assert.equal(report.skipped,1);
    assert.equal(report.records.length,0);
    assert.equal(select(report).total,0n);
  }
});
test('reject labels, incomplete or unrecognised headers and missing values',()=>{
  assert.throws(()=>parse('{"type":"tx","label":"private memo"}\r\n'),/Accounting/);
  assert.throws(()=>parse('Date,Transaction ID,Amount \(BTC\),Memo\n'),/27-column/);
  assert.throws(()=>parse(sample.replace('Input Addresses','Other field')),/27-column/);
  assert.throws(()=>parse(sample.replace('Fee (BTC)','Status')),/Duplicate/);
  assert.throws(()=>parse(sample.replace('April sample','extra,field')),/missing fields/);
  for(const field of ['Amount (BTC)','Amount (sats)','Status','Confirmations','Transaction ID','Type','Date'])
    assert.throws(()=>parse(single({[field]:''})));
});
test('reject inconsistent amount, direction, fee or status instead of counting the rest',()=>{
  for(const fields of [
    {'Amount (BTC)':'0.00001499'}, {'Amount (sats)':'1501'}, {'Amount (BTC)':'0.000015000'},
    {'Amount (BTC)':'1.5e-5'}, {'Amount (sats)':'1,500'}, {'Amount (sats)':'1500.0'},
    {'Amount (sats)':'-1500'}, {Type:'Send'}, {Type:'Self transfer'}, {Type:'Refund'},
    {'Fee (BTC)':'0.00000001','Fee (sats)':'1'}, {'Fee (sats)':'1'},
    {'Fee (BTC)':'0.00000001','Fee (sats)':'2'}, {Status:'Pending'},
    {Confirmations:'0'}, {Confirmations:'-1'}, {Confirmations:'1.2'}, {Status:'unknown'},
    {Date:'2026-02-29T10:00:00.000Z'}, {Date:'2026-04-01 00:00:00'}, {Date:'2026-04-01T00:00:00.000+01:00'},
    {'Transaction ID':'not-a-tx'}, {'Transaction ID':'x'.repeat(64)}
  ]) {
    const mixed=sample+single({...fields,...(fields['Transaction ID']?{}:{'Transaction ID':'0'.repeat(64)})}).split('\r\n')[1]+'\n';
    assert.throws(()=>parse(mixed),e=>!e.message.includes('April sample'));
  }
});
test('reject Lightning histories and duplicate or conflicting transactions',()=>{
  for(const fields of [{'Payment Hash':'c'.repeat(64)},{'Payment Request':'hidden'},{'Expires At':'later'},
    {Status:'Expired'},{Status:'Failed'},{Status:'Complete'}]) assert.throws(()=>parse(single(fields)),/Lightning/);
  for(const fields of [{},{Status:'Pending',Confirmations:'0'},{'Transaction ID':'A'.repeat(64)}])
    assert.throws(()=>parse(sample+single(fields).split('\r\n')[1]),/Repeated transaction/);
});
test('row limit and repeatable parsing',()=>{
  const input=Array.from({length:5001},(_,i)=>first.replace('a'.repeat(64),i.toString(16).padStart(64,'0')));
  const valid=[header,...input.slice(0,5000)].join('\n');
  assert.equal(parse(valid).records.length,5000);
  assert.equal(select(parse(valid)).total,7500000n);
  assert.throws(()=>parse([header,...input].join('\n')),/5,000/);
});
