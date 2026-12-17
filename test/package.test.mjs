import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdirSync, mkdtempSync, copyFileSync, rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>readFileSync(join(root,p),'utf8');
const html=read('Bitcoin-Statement-Kit.html');
const build=cwd=>spawnSync(process.execPath,['build.mjs','--check'],{cwd,encoding:'utf8'});

test('offline release matches the source and two published digests',()=>{
  const result=build(root);
  assert.equal(result.status,0,result.stderr);
  const rows=read('SHA256SUMS').trim().split('\n');
  const paths=['Bitcoin-Statement-Kit.html','sample-statement.pdf'];
  assert.deepEqual(rows,paths.map(name=>createHash('sha256')
    .update(readFileSync(join(root,name))).digest('hex')+'  '+name));
});

test('each static request uses the reviewed image for its purpose and currency',()=>{
  const data=JSON.parse(html.match(/const requests=(\{[^\n]+\});/)[1]);
  const image=path=>'data:image/png;base64,'+readFileSync(join(root,path)).toString('base64');
  assert.deepEqual(data,{
    business:{btc:image('payment/bitcoin.png'),eth:image('payment/ethereum.png')},
    tip:{btc:image('support/bitcoin.png'),eth:image('support/ethereum.png')}
  });
  assert.equal(new Set(Object.values(data).flatMap(Object.values)).size,4);
  assert.match(html,/default-src 'none'; img-src data:;/);
  assert.doesNotMatch(html,/<(?:a|form|iframe)\b|(?:bitcoin:bc1|ethereum:0x)/i);
});

test('displayed prices and public addresses agree with both guides',()=>{
  const licence=read('LICENSE.md'), support=read('SUPPORT.md');
  const addresses=[licence.match(/^bc1[a-z0-9]+$/m)[0],licence.match(/^0x[\da-fA-F]{40}$/m)[0]];
  for (const value of addresses) {
    assert.ok(support.includes(value));
    assert.ok(html.includes("address:'"+value+"'"));
  }
  assert.ok(licence.includes('6,900 satoshis') && licence.includes('0.0023 native ETH'));
  assert.ok(support.includes('1,600 sats') && support.includes('0.00055 native ETH'));
  assert.ok(html.includes("business:'6,900 sats',tip:'1,600 sats',businessBTC:'0.00006900 BTC',tipBTC:'0.00001600 BTC'"));
  assert.ok(html.includes("business:'0.0023 ETH',tip:'0.00055 ETH'"));
  assert.equal(html.match(/6,900 sats or 0\.0023 ETH/g).length,2);
});

test('swapped request images stop the build before output',()=>{
  const dir=mkdtempSync(join(tmpdir(),'statement-qr-'));
  try {
    for(const path of ['build.mjs','samples/sparrow.csv','samples/bluewallet.csv','samples/electrum.csv','src/receipts.mjs','support/bitcoin.png']){
      mkdirSync(dirname(join(dir,path)),{recursive:true});
      copyFileSync(join(root,path),join(dir,path));
    }
    mkdirSync(join(dir,'payment'));
    copyFileSync(join(dir,'support/bitcoin.png'),join(dir,'payment/bitcoin.png'));
    const result=build(dir);
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/Check the request image before building: payment\/bitcoin\.png/);
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
});
