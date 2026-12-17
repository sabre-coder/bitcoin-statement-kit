import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse,select,bitcoin,exportCSV,limit} from '../src/receipts.mjs';

const sample = name => readFileSync(new URL('../samples/'+name,import.meta.url),'utf8');
const md=sample('RECEIPTS.md'), sp=sample('sparrow.csv'), el=sample('electrum.csv');
const id='d'.repeat(64);
const line = (date='2028-02-29 22:00:01', n='1')=>'timestamp_utc,txid,sats\n'+date+','+id+','+n;
const sparrow = amount => 'Date (UTC),Label,Value (BTC),Txid\n2025-12-12 01:02:03,,'
    +amount+','+id;
const legacy = 'transaction_hash,label,confirmations,value,fiat_value,fee,fiat_fee,timestamp\n'+
    id+',test,2,0.00000001,,,,2025-10-01 00:00:00';

test('Sparrow rollup includes positive confirmed entries only',()=>{
  const data=parse(sp);
  assert.equal(data.zone,'UTC');
  assert.equal(data.skipped,2);
  assert.equal(select(data).total,131200n);
  assert.equal(select(data,'2026-03').total,101300n);
  assert.equal(select(data,'2026-04').total,29900n);
  assert.equal(select(data,'2025-04').rows.length,0);
});
test('BTC decimals convert to whole sats without rounding',()=>{
  for(const value of ['0.00123456','"0,00123456"','+0.00123456'])
    assert.equal(select(parse(sparrow(value))).total,123456n);
  assert.equal(bitcoin(1n),'0.00000001');
  assert.equal(bitcoin(12345678901234567890n),'123456789012.34567890');
  assert.equal(select(parse(sparrow('1.'))).total,100000000n);
});
test('Sparrow skips footnotes and unconfirmed rows',()=>{
  const data=parse(sp+'\r\n# Historical rates, approximate.\n# More information.');
  assert.equal(data.records.length,7);
  assert.equal(data.skipped,2);
});
test('Electrum ignores Lightning and unconfirmed flows, preserves unspecified timezone',()=>{
  const data=parse(el);
  assert.equal(data.skipped,2);
  assert.equal(data.zone,'as exported');
  assert.equal(select(data).total,14650n);
  assert.equal(data.records[0].date,'2026-06-25 15:00:01');
  assert.equal(select(parse(legacy)).total,1n);
});
test('log amounts, timestamps and monthly boundaries',()=>{
  const report=parse(md);
  assert.equal(report.zone,'UTC');
  assert.equal(select(report,'2026-01').total,8450n);
  assert.equal(select(report,'2026-02').total,975n);
});
test('missing or changed log data stops import',()=>{
  for(const text of [md.replace('8,450','8,451'),md.replace('0.00008450','0.00008451'),
    md.replace('tx/aa','tx/ff'),md.replace('receipt:aa','receipt:ff'),
    md.replace('funds:end','funds:finish'),md+md,md.replace('UTC','AET')]) assert.throws(()=>parse(text));
});
test('round-trips normalised files without wallet metadata',()=>{
  for(const text of [md,sp,el,legacy,line()]){
    const data=parse(text), csv=exportCSV(data.records,data.zone);
    assert.deepEqual(parse(csv).records,data.records);
    assert.equal(parse(csv).zone,data.zone);
    assert.doesNotMatch(csv,/Poster|label|balance|Order|fee/i);
  }
  assert.throws(()=>parse(exportCSV(parse(md).records,'UTC').replace('0.00008450','0.00008460')));
});
test('structured quotes, line breaks and arbitrary labels cannot enter output',()=>{
  const incoming=sp.replace('Poster','"=CMD() ""one""\nsecond, line"').replace(/\n/g,'\r\n');
  const report=parse('\ufeff'+incoming);
  assert.equal(select(report).total,131200n);
  assert.doesNotMatch(exportCSV(report.records,'UTC'),/CMD|second|line/);
});
test('ambiguous values and broken rows fail closed',()=>{
  for (const broken of ['.5','0.123456789','one','0.00,01','1e-8','"1,234"','21000001.0','Infinity'])
    assert.throws(()=>parse(sparrow(broken)));
  for(const broken of [line(undefined,'1.5'),line(undefined,'=1+1'),line().replace(id,'x'.repeat(64)),
      el.replace('Order 1','"broken'),legacy.replace('label','value'),sp.replace('sats','mBTC'),
      el.replace('Order 1,6','Order 1,abc'),sp.replace('Poster','Bad"Label'),sp.replace('Poster','"Poster"oops')])
    assert.throws(()=>parse(broken));
});
test('dates must be real and not silently normalised',()=>{
  assert.equal(select(parse(line())).total,1n);
  for(const date of ['2025-02-29 00:00:00','2026-04-31 00:00:00','2026-01-01 24:00:00','2026-13-01 00:00:00','2025-10-13'])
    assert.throws(()=>parse(line(date)));
});
test('duplicates, binary input and oversized data do not return partial results',()=>{
  assert.throws(()=>parse(line()+'\n2026-09-29 00:00:00,'+id.toUpperCase()+',20'),/Repeated/);
  for(const text of [null,'','\0','x'.repeat(limit+1), 'key,password\nxyz,test','x'.repeat(16385)])
    assert.throws(()=>parse(text));
});
test('all excluded is explicitly empty',()=>{
  const report=parse(sparrow('-0.00003200'));
  assert.equal(report.records.length,0);
  assert.equal(report.skipped,1);
  assert.equal(select(report).total,0n);
});
test('large totals stay exact, with a hard file row limit',()=>{
  const many=Array.from({length:5001},(_,i)=>'2026-09-13 03:05:06,'+(i+1).toString(16).padStart(64,'0')+',2000000000000001');
  const file=n=>'timestamp_utc,txid,sats\n'+many.slice(0,n).join('\n');
  assert.equal(select(parse(file(5000))).total,10000000000000005000n);
  assert.throws(()=>parse(file(5001)));
});
