// SPDX-License-Identifier: MIT
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,statSync,writeFileSync,mkdtempSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checked,decode,encode,fromReport,describe,example} from './totals.mjs';
import {protocol,modern,legacy,key,tool} from './protocol.mjs';
import {parse} from '../src/receipts.mjs';

const local=name=>fileURLToPath(new URL(name,import.meta.url));
const sample=name=>readFileSync(local('../samples/'+name),'utf8');
const root=local('../');
const demo=sample('sparrow.csv');
const month='2026-03',april='2026-04';
const tmp=t=>{
 const p=mkdtempSync(join(tmpdir(),'bitcoin-months-'));
 t.after(()=>rmSync(p,{recursive:true,force:true}));
 return p;
};
const run=(name,args,input,cwd=root)=>spawnSync(process.execPath,[local(name+'.mjs'),...args],{input,cwd,encoding:'utf8',timeout:5000});
const req=(id,method,params={})=>({jsonrpc:'2.0',id,method,params});
const metadata=()=>({[key+'protocolVersion']:modern,[key+'clientCapabilities']:{}});
const modernReq=(id,method,params={})=>req(id,method,{_meta:metadata(),...params});
const invoke=(args={},id=3)=>modernReq(id,'tools/call',{name:tool.name,arguments:args});
const initialize=protocolVersion=>req(1,'initialize',{protocolVersion,capabilities:{},clientInfo:{name:'fixture',version:'1.0'}});
const ack={jsonrpc:'2.0',method:'notifications/initialized'};
const feed=messages=>messages.map(x=>JSON.stringify(x)+'\n').join('');
const answer=str=>str.trim().split('\n').map(x=>JSON.parse(x));
const emitted=r=>r.stdout+' '+r.stderr;
const fresh=()=>protocol(example,'example');

test('real parser reproduces the fictional dataset and exact units',()=>{
 const two=fromReport(parse(demo),[april,month]);
 assert.deepEqual(two,example);
 assert.deepEqual(decode(encode(two)),two);
 assert.deepEqual(decode(encode(two).replaceAll('\n','\r\n')),two);
 const result=describe(two,'example');
 assert.equal(result.selectedSats,'131200');
 assert.equal(result.selectedBtc,'0.00131200');
 assert.equal(result.selectedEntries,7);
 assert.equal(result.months[0].btc,'0.00101300');
 assert.equal(result.months[1].btc,'0.00029900');
});
test('explicit selection excludes other months, labels and all identifiers',()=>{
 const r=run('prepare',[month],demo.replace('Second order','PrivateNote_000').replace('Pending','drop me'));
 assert.equal(r.status,0,r.stderr);
 const data=decode(r.stdout);
 assert.deepEqual(data.months,[example.months[0]]);
 assert.doesNotMatch(emitted(r),/PrivateNote|Pending|drop me|2026-04|[a-f0-9]{64}|21[,.]?500|label|08:18/);
 assert.match(r.stderr,/2 rows skipped/);
});
test('BlueWallet keeps only the reviewed UTC month and total',()=>{
 const raw=sample('bluewallet.csv');
 const out=run('prepare',[month],raw);
 assert.equal(out.status,0,out.stderr);
 assert.match(out.stderr,/4 rows skipped/);
 const data=decode(out.stdout);
 assert.equal(data.source,'BlueWallet');
 assert.equal(data.timeBasis,'UTC');
 assert.deepEqual(data.months,[{month,entries:2,sats:'100000'}]);
 assert.throws(()=>checked({...data,timeBasis:'as exported'}));
 const result=protocol(data,'reviewed')(invoke({month})).result;
 assert.equal(result.structuredContent.selectedSats,'100000');
 assert.equal(result.structuredContent.source,'BlueWallet');
 assert.doesNotMatch(out.stdout+JSON.stringify(result),/Awaiting|Poster|April|2026-04|[a-f0-9]{64}|45[,.]?000|55[,.]?000/);
 const issue=run('prepare',[month],raw.replace('0.00045000','0.00045001'));
 assert.notEqual(issue.status,0);
 assert.equal(issue.stdout,'');
 assert.doesNotMatch(issue.stderr,/A4|[a-f0-9]{64}/);
});
test('supports the other history sources and keeps the original time basis',()=>{
 for(const [file,source,basis,period,sats] of [['electrum.csv','Electrum','as exported','2026-06','14650'],['RECEIPTS.md','Bitcoin Receipt Log','UTC','2026-02','975'],['RECEIPTS.md','Bitcoin Receipt Log','UTC','2026-01','8450']]){
  const raw=sample(file);
  const data=fromReport(parse(raw),[period]);
  assert.equal(data.source,source);assert.equal(data.timeBasis,basis);
  assert.equal(data.months[0].sats,sats);
 }
 const out=fromReport(parse('timestamp_utc,txid,sats\n2026-03-01 11:00:00,'+'a'.repeat(64)+',1\n'),[month]);
 assert.equal(out.source,'Standard CSV');assert.equal(describe(out,'reviewed').selectedBtc,'0.00000001');
});
test('distinguishes no rows in a selected month from an unselected month',()=>{
 const d=fromReport(parse(demo),['2026-05']);
 const respond=protocol(d,'reviewed');
 const r=respond(invoke({month:'2026-05'})).result.structuredContent;
 assert.equal(r.selectedEntries,0);assert.equal(r.selectedSats,'0');
 assert.equal(r.selectedBtc,'0.00000000');assert.equal(r.mode,'reviewed');
 const unseen=respond(invoke({month})).result;
 assert(unseen.isError);assert(!unseen.structuredContent);
 assert.doesNotMatch(JSON.stringify(unseen),/101300|2026-05/);
});
test('the preparer accepts only a small explicit set of months',()=>{
 for(const s of [[],['2026-1'],['2026-13'],[month,month],['__proto__'],['1999-01'],['2026-00'],[''],[new Date()],Array.from({length:13},(_,i)=>(2000+i)+'-01')]){
   assert.throws(()=>fromReport(parse(demo),s));
 }
 const many=Array.from({length:12},(_,i)=>'2026-'+String(i+1).padStart(2,'0'));
 assert.equal(fromReport(parse(demo),many).months.length,12);
});
test('strict local format rejects arbitrary text, extra fields and contradictory values',()=>{
 const bad={...example,months:[example.months[0]]};
 for(const v of [null,[],{},'x',{...bad,format:'v2'},{...bad,source:'private'},{...bad,timeBasis:'local'},{...bad,comment:'hidden'},{...bad,months:[]},{...bad,months:example.months.slice().reverse()},{...bad,months:[...bad.months,...bad.months]}])assert.throws(()=>checked(v));
 for(const delta of [{month:'2026-13'},{month:'2026-03\n'},{entries:0},{entries:-1},{entries:5001},{entries:0.1},{sats:'1'},{sats:'00'},{sats:'1.01'},{sats:101300},{sats:'99999999999999999999'},{txid:'123'},{fee:'1'}]){
   assert.throws(()=>checked({...bad,months:[{...bad.months[0],...delta}]}));
 }
 assert.throws(()=>decode(encode(bad).replace('"source"','"source":"injected", "source"')));
 assert.throws(()=>decode(encode(bad).replace('101300','1\\u00301300')));
 assert.throws(()=>decode(JSON.stringify({...example,months:example.months.map(m=>({...m,entries:3000}))})));
 const max=checked({...example,months:[{month,entries:5000,sats:'10500000000000000000'}]});
 assert.equal(describe(max,'reviewed').selectedBtc,'105000000000.00000000');
});
test('preparation refuses bad input and never overwrites existing files',t=>{
 const dir=tmp(t);
 for(const [args,data] of [
  [[],demo],[[month,month],demo],[['--out','../no.json',month],demo],
  [[month],Buffer.from([255,255])],[[month],'NotAHistory_000'],[[month],Buffer.alloc(2*1024*1024+1,97)]
 ]){
  const r=run('prepare',args,data,dir);
  assert.equal(r.status,1);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/NotAHistory/);
 }
 const args=['--out','summary.json',month];
 const ok=run('prepare',args,demo,dir);assert.equal(ok.status,0,ok.stderr);assert.equal(ok.stdout,'');
 const path=join(dir,'summary.json');
 if(process.platform!=='win32')assert.equal(statSync(path).mode&0o077,0);
 const file=readFileSync(path,'utf8');
 assert.deepEqual(decode(file).months,[example.months[0]]);
 const fail=run('prepare',['--out','summary.json',april],demo,dir);
 assert.equal(fail.status,1);assert.equal(readFileSync(path,'utf8'),file);
});
test('modern discovery, list and call work without a handshake',()=>{
 const handle=fresh();
 const found=handle(modernReq('id','server/discover')).result;
 assert(found.supportedVersions.includes(modern));
 assert.deepEqual(found.capabilities,{tools:{listChanged:false}});
 assert.equal(found._meta[key+'serverInfo'].name,'bitcoin-months');
 assert.equal(found.ttlMs,0);assert.equal(found.cacheScope,'private');
 const list=handle(modernReq(2,'tools/list')).result;
 assert.deepEqual(list.tools,[tool]);assert.equal(list.resultType,'complete');
 assert.deepEqual(tool.annotations,{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false});
 const called=fresh()(invoke({month})).result;
 assert.equal(called.resultType,'complete');assert(!called.isError);
 assert.deepEqual(called.structuredContent,JSON.parse(called.content[0].text));
 assert.deepEqual(called.structuredContent.months,[{...example.months[0],btc:'0.00101300'}]);
 assert.equal(called.structuredContent.mode,'example');
});
test('modern version mismatches, malformed capabilities and protocol errors',()=>{
 const h=fresh();
 assert.equal(h(req(1,'server/discover')).error.code,-32602);
 const version=modernReq(2,'server/discover');version.params._meta[key+'protocolVersion']='2001-01-01';
 const bad=h(version);assert.equal(bad.error.code,-32022);
 assert.equal(bad.error.data.requested,'2001-01-01');assert(bad.error.data.supported.includes(modern));
 const caps=modernReq(3,'tools/list');delete caps.params._meta[key+'clientCapabilities'];
 assert.equal(h(caps).error.code,-32602);
 assert.equal(h(modernReq(4,'tools/list',{cursor:'unknown'})).error.code,-32602);
 assert.equal(h(modernReq(5,'tools/call',{name:'unknown'})).error.code,-32602);
 assert.equal(h(modernReq(6,'tools/call',{name:tool.name,arguments:[]})).error.code,-32602);
 for(const [i,m] of ['resources/list','resources/read','tools/write','prompts/list','initialize','sampling/createMessage'].entries()){
   assert.equal(h(modernReq(i+7,m)).error.code,-32601);
 }
 for(const v of [null,{},'bad',[],req(null,'tools/list'),req(3.3,'tools/list')])assert.equal(h(v).error.code,-32600);
});
test('legacy negotiation is isolated by process and notifications have no response',()=>{
 for(const version of [...legacy,'1999-11-05']){
  const h=fresh();
  assert.equal(h(req(2,'tools/list')).error.code,-32602);
  assert.equal(h(initialize(version)).result.protocolVersion,legacy.includes(version)?version:legacy[0]);
  assert.deepEqual(h(req(3,'ping')).result,{});
  assert.equal(h(req(4,'tools/list')).error.code,-32602);
  assert.equal(h(ack),null);
  assert.equal(h({jsonrpc:'2.0',method:'notifications/cancelled',params:{requestId:55}}),null);
  assert.equal(h(req(5,'tools/list')).result.tools.length,1);
  assert(!('resultType' in h(req(6,'tools/list')).result));
  const all=h(req(7,'tools/call',{name:tool.name})).result;
  assert.equal(JSON.parse(all.content[0].text).selectedSats,'131200');
  assert.equal(h(req(8,'tools/call',{name:tool.name,arguments:{month}})).result.structuredContent.selectedSats,'101300');
 }
});
test('arguments never select a new source or return invalid input',()=>{
 const h=fresh();
 for(const args of [{month:'badSecret'},{path:'/private/badSecret.csv'},{source:'badSecret'},{history:'badSecret'},
   {address:'badSecret'},{label:'badSecret'},{month,extra:'badSecret'},{month:['badSecret']},{month:null},
   JSON.parse('{"__proto__":{"month":"badSecret"}}')]){
    const result=h(invoke(args)).result;
    assert(result.isError&&!result.structuredContent);
    assert.doesNotMatch(JSON.stringify(result),/badSecret|131200|101300|29900/);
 }
 assert.equal(h(invoke()).result.structuredContent.selectedSats,'131200');
});
test('read only an explicit reviewed file at startup and keep the host directory unchanged',t=>{
 const dir=tmp(t);
 const reviewed=join(dir,'monthly.json');
 const content=encode(fromReport(parse(demo),[month]));writeFileSync(reviewed,content);
 const stream=feed([initialize(legacy[0]),ack,req(2,'tools/list'),req(3,'tools/call',{name:tool.name,arguments:{}}),
                       req(4,'tools/call',{name:tool.name,arguments:{month:april}})]);
 const r=run('server',['--reviewed',reviewed],stream,dir);
 assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');
 const messages=answer(r.stdout);
 assert.deepEqual(messages.map(x=>x.id),[1,2,3,4]);
 const data=messages[2].result.structuredContent;
 assert.equal(data.mode,'reviewed');assert.equal(data.selectedSats,'101300');
 assert(messages[3].result.isError);assert.doesNotMatch(emitted(r),/2026-04|29900|monthly.json|[a-f0-9]{64}|Second order/);
 assert.equal(readFileSync(reviewed,'utf8'),content);
});
test('reject raw exports, oversized documents, symlinks and implicit files',t=>{
 const dir=tmp(t);
 const bad=join(dir,'privateName.json');
 writeFileSync(bad,'SecretString123');
 const rejects=args=>{
  const r=run('server',args,feed([invoke()]),dir);
  assert.equal(r.status,1);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/SecretString123|privateName|[a-f0-9]{64}|Second order/);
 };
 rejects(['--reviewed',bad]);rejects(['--history',bad]);
 writeFileSync(bad,demo);rejects(['--reviewed',bad]);
 writeFileSync(bad,' '.repeat(8193));rejects(['--reviewed',bad]);
 writeFileSync(bad,encode(example));rejects(['--reviewed','privateName.json']);
 if(process.platform!=='win32'){
   const link=join(dir,'indirect.json');symlinkSync(bad,link);
   rejects(['--reviewed',link]);
 }
 const normal=run('server',[],feed([invoke()]),dir);
 assert.equal(answer(normal.stdout)[0].result.structuredContent.mode,'example');
});
test('stdio recovers from malformed UTF-8, invalid JSON, oversized input and ignored notifications',()=>{
 const data=Buffer.concat([Buffer.from([255,254,10]),Buffer.from('{\n'+JSON.stringify(ack)+'\n'+'x'.repeat(1048577)+'\n'+feed([invoke()]))]);
 const r=run('server',[],data);
 assert.equal(r.status,0,r.stderr);
 const out=answer(r.stdout);
 assert.equal(out.length,4);
 assert.deepEqual(out.slice(0,3).map(x=>x.error.code),[-32700,-32700,-32600]);
 assert.equal(out[3].result.structuredContent.selectedBtc,'0.00131200');
});
test('partial lines, multiple requests and later file replacement leave the selected scope unchanged',{timeout:6000},async t=>{
 const dir=tmp(t),path=join(dir,'reviewed.json');
 writeFileSync(path,encode(fromReport(parse(demo),[month])));
 const child=spawn(process.execPath,[local('server.mjs'),'--reviewed',path],{cwd:dir});
 t.after(()=>{if(child.exitCode===null)child.kill()});
 let text='',err='';
 child.stdout.on('data',b=>text+=b);
 child.stderr.on('data',b=>err+=b);
 const ready=once(child.stdout,'data');
 child.stdin.write(feed([modernReq(1,'server/discover')]));
 await ready;
 writeFileSync(path,encode(example));
 const stream=feed([invoke({},2),invoke({month:april},3),invoke({},4)]).replaceAll('\n','\r\n');
 child.stdin.write(stream.slice(0,25));
 const done=once(child,'close');
 child.stdin.end(stream.slice(25));
 const [code]=await done;
 assert.equal(code,0,err);assert.equal(err,'');
 const messages=answer(text);
 assert.equal(messages.length,4);assert(messages[2].result.isError);
 for(const i of [1,3])assert.equal(messages[i].result.structuredContent.selectedSats,'101300');
 assert.doesNotMatch(text,/2026-04|29900/);
});
