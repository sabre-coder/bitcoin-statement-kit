// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync, mkdtempSync, rmSync, statSync, readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = new URL('../skills/wallet-history-csv/',import.meta.url);
const data = name => readFileSync(new URL(name,here),'utf8');
const script = fileURLToPath(new URL('scripts/summary.mjs',here));
const sparrow = data('assets/sparrow.csv');
const run = (input,args=[],cwd=tmpdir()) => spawnSync(process.execPath,[script,...args],{encoding:'utf8',input,cwd});
function summary(...args) {
  const out = run(...args);
  assert.equal(out.status,0,out.stderr);
  assert.equal(out.stderr,'');
  return JSON.parse(out.stdout);
}
function privateDir(t) {
  const dir = mkdtempSync(join(tmpdir(),'wallet-csv-test-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('Skill is self contained and matches the tested MIT sources',()=>{
  for (const [bundled, source] of [
    ['LICENSE','LICENSE-MIT'], ['scripts/receipts.mjs','src/receipts.mjs'],
    ...['sparrow.csv','electrum.csv','RECEIPTS.md'].map(s=>['assets/'+s,'samples/'+s])
  ]) assert.equal(data(bundled),readFileSync(new URL('../'+source,import.meta.url),'utf8'));
});

test('March excludes other months, private fields and nonpositive entries',t=>{
  const cwd=privateDir(t);
  assert.deepEqual(summary(sparrow,['--month','2026-03'],cwd),{
    source:'Sparrow',timeBasis:'UTC',month:'2026-03',included:5,outsidePeriod:2,skippedInFile:2,
    sats:'101300',btc:'0.00101300',csvWritten:false
  });
  assert.deepEqual(readdirSync(cwd),[]);
  assert.equal(summary(sparrow,['--month','2032-12'],cwd).sats,'0');
});

test('Preserves the time basis, excludes non-receipts and uses exact totals',()=>{
  const r=summary(data('assets/electrum.csv'));
  assert.deepEqual([r.timeBasis,r.skippedInFile,r.included,r.sats,r.btc],['as exported',2,2,'14650','0.00014650']);
  assert.equal(summary(data('assets/RECEIPTS.md')).sats,'9425');
  const input='timestamp_utc,txid,sats\n'+Array.from({length:5},(_,i)=>
    '2026-10-04 11:01:00,'+String(i).repeat(64)+',2099999999999999').join('\n');
  assert.equal(summary(input).sats,'10499999999999995');
});

test('Explicit export is private and round trips. It never replaces a file',t=>{
  const cwd=privateDir(t), args=['--csv','March.csv','--month','2026-03'];
  assert.equal(summary(sparrow,args,cwd).csvWritten,true);
  const dst=join(cwd,'March.csv'), csv=readFileSync(dst,'utf8');
  assert.match(csv,/^timestamp_utc,txid,sats,btc\r\n/);
  assert.doesNotMatch(csv,/Print|order|Label|Balance/);
  if(process.platform!=='win32') assert.equal(statSync(dst).mode & 0o077,0);
  assert.equal(summary(csv).sats,'101300');
  assert.equal(summary(csv).included,5);
  const result=run(data('assets/electrum.csv'),args,cwd);
  assert.equal(result.status,1);
  assert.match(result.stderr,/Destination exists/);
  assert.equal(result.stdout,'');
  assert.equal(readFileSync(dst,'utf8'),csv);
});

test('Refuses bad destination, duplicate option and malformed dates',t=>{
  const dir=privateDir(t);
  for(const args of [['--csv','../leak.csv'],['--csv','./test.csv'],['--csv','bad.txt'],
      ['--csv'],['--month','2026-13'],['--month','2026-00'],['--month','2026-10','--month','2026-12'],
      ['--csv','a.csv','--csv','b.csv'],['--send','somewhere']]) {
    const r=run(sparrow,args,dir);
    assert.equal(r.status,1);
    assert.match(r.stderr,/Usage/);
    assert.equal(r.stdout,'');
  }
  assert.deepEqual(readdirSync(dir),[]);
});

test('Never echo labels, transaction IDs or malformed input on error',t=>{
  const dir=privateDir(t);
  for(const body of ['','private_label_123', Buffer.from([255,254]),'a'.repeat(2097153),
      sparrow.replace('2026-03-02','2026-02-31').replace('Print','private_label_123'),
      sparrow.replace('1'.repeat(64),'private_label_123'),
      sparrow.replace('2'.repeat(64),'1'.repeat(64))]) {
    const r=run(body,['--csv','sample.csv'],dir);
    assert.equal(r.status,1);
    assert.equal(r.stdout,'');
    assert.doesNotMatch(r.stderr,/private_label_123|Print|1{64}|\.mjs:\d+/);
  }
  assert.deepEqual(readdirSync(dir),[]);
});
