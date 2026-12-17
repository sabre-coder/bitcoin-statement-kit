// SPDX-License-Identifier: MIT
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const file=name=>new URL(name,import.meta.url);
const read=name=>readFileSync(file(name),'utf8').replaceAll('\r\n','\n');
const raw=read('../src/receipts.mjs');
const start=raw.indexOf('function csv(input)'),end=raw.indexOf('function markdown(input)');
const size=raw.match(/^export (const limit = [^\n]+)/m)?.[1];
const moduleText=read('../docs/units.mjs').replace("import {csv,limit} from './examples.mjs';",'').replace(/^export /gm,'');
if(!size||start<0||end<start||/^import /m.test(moduleText))throw Error('Review the source modules.');
const js=[
  "'use strict';",
  '/*\n'+read('LICENSE').replaceAll('*/','* /')+'*/',
  size,
  "const fail=message=>{throw Error(message)};",
  raw.slice(start,end),
  moduleText,
  'const sample='+JSON.stringify(read('../samples/sparrow.csv')).replaceAll('<','\\u003c')+';',
  read('client.js')
].join('\n');
const hash=createHash('sha256').update(js).digest('base64');
const html=read('frame.html').replace('@@SCRIPT@@',()=>js).replace('@@STYLE@@',()=>read('screen.css')).replace('@@HASH@@',()=>hash);
if(html.includes('@@')||html.match(/<\/script>/gi)?.length!==1||html.match(/<script/gi)?.length!==1)
  throw Error('Check the HTML template before distribution.');
const name='Sparrow-Units.html';
const sum=createHash('sha256').update(html).digest('hex')+'  '+name+'\n';
for(const [path,text] of [[name,html],['SHA256SUMS',sum]]){
  if(process.argv.includes('--check')){
    if(text!==read(path))throw Error('Regenerate '+path);
  }else writeFileSync(file(path),text);
}
