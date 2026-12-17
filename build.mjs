import { readFileSync, writeFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const parser = read('src/receipts.mjs').replace(/^export /gm,'');
const sample=JSON.stringify(read('samples/sparrow.csv')).replaceAll('<','\\u003c');
const client=read('src/client.js').replace('/*SAMPLE*/',()=>sample);
const license = [read('LICENSE.md'),read('LICENSE-MIT')].join('\n').replaceAll('*/','* /');
const html = read('src/layout.html')
  .replace('/*STYLE*/',()=>read('src/style.css'))
  .replace('/*LICENSE*/',()=> '/*\n' + license + '*/')
  .replace('/*PARSER*/',()=>parser)
  .replace('/*CLIENT*/',()=>client);
if (/\/\*[A-Z]+\*\//.test(html) || html.match(/<\/script>/gi)?.length !== 1)
  throw new Error('Unexpected output in the assembled page.');
writeFileSync(new URL('Bitcoin-Statement-Kit.html',import.meta.url),html);
