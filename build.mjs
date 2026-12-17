import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const parser = read('src/receipts.mjs').replace(/^export /gm,'');
const sample=JSON.stringify(['sparrow','electrum','bluewallet'].map(w=>read('samples/'+w+'.csv'))).replaceAll('<','\\u003c');
// Match the independently decoded images published with the licence and support guide.
// Keep image bytes local. Do not substitute a third-party QR generation service.
function qr(path, digest) {
  const data=readFileSync(new URL(path,import.meta.url));
  if (createHash('sha256').update(data).digest('hex')!==digest)
    throw new Error('Check the request image before building: '+path);
  return 'data:image/png;base64,'+data.toString('base64');
}
const requests={
  business:{
    btc:qr('payment/bitcoin.png','11874caef971494fb563c48f13bb14912f80540cbe35743df8013abc6985564a'),
    eth:qr('payment/ethereum.png','4eb8a2e7ac6f03615b976464fccd98b186ab283b33dd662f38ed0ce4412b9193')
  },
  tip:{
    btc:qr('support/bitcoin.png','185ae77afba8d8ba68930f09b6342564f5b211a7216b7f04d94b238b96f6f6f7'),
    eth:qr('support/ethereum.png','a82d5dca763329a02b420a9fbe06a9c7f4216ebfa3d116112933b1609331be10')
  }
};
const client=read('src/client.js').replace('/*SAMPLE*/',()=>sample)
  .replace('/*REQUESTS*/',()=>JSON.stringify(requests));
const license = [read('LICENSE.md'),read('LICENSE-MIT')].join('\n').replaceAll('*/','* /');
const html = read('src/layout.html')
  .replace('/*STYLE*/',()=>read('src/style.css'))
  .replace('/*LICENSE*/',()=> '/*\n' + license + '*/')
  .replace('/*PARSER*/',()=>parser)
  .replace('/*CLIENT*/',()=>client);
if (/\/\*[A-Z]+\*\//.test(html) || html.match(/<\/script>/gi)?.length !== 1)
  throw new Error('Unexpected output in the assembled page.');
if (process.argv.includes('--check')) {
  if (read('Bitcoin-Statement-Kit.html')!==html) throw new Error('Rebuild Bitcoin-Statement-Kit.html');
} else {
  writeFileSync(new URL('Bitcoin-Statement-Kit.html',import.meta.url),html);
}
