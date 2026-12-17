#!/usr/bin/env node
// SPDX-License-Identifier: MIT
import {openSync,closeSync,constants,fstatSync,readSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {once} from 'node:events';
import {decode,example} from './totals.mjs';
import {problem,protocol} from './protocol.mjs';

const maxFile=8192, maxLine=1024*1024;
const text=new TextDecoder('utf-8',{fatal:true});

function readReviewed(path){
  if(!isAbsolute(path)||!path.endsWith('.json'))throw Error('file');
  const fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
  try{
    const first=fstatSync(fd);
    if(!first.isFile()||first.size>maxFile||!first.size)throw Error('file');
    const input=Buffer.alloc(first.size+1);
    let used=0;
    while(used<input.length){
      const n=readSync(fd,input,used,input.length-used,null);
      if(!n)break;
      used+=n;
    }
    if(used!==first.size)throw Error('changed');
    return decode(text.decode(input.subarray(0,used)));
  }finally{closeSync(fd)}
}

function initialise(args){
  if(!args.length||(args.length===1&&args[0]==='--example'))return protocol(example,'example');
  if(args.length===2&&args[0]==='--reviewed')return protocol(readReviewed(args[1]),'reviewed');
  throw Error('usage');
}

async function send(value){
  if(value&&!process.stdout.write(JSON.stringify(value)+'\n'))await once(process.stdout,'drain');
}

async function serve(handle){
  const buffer=Buffer.alloc(maxLine);
  let count=0,oversize=false;
  for await(const chunk of process.stdin){
    let start=0;
    while(start<chunk.length){
      const end=chunk.indexOf(10,start);
      const stop=end<0?chunk.length:end;
      const length=stop-start;
      if(length>maxLine-count)oversize=true;
      if(!oversize){chunk.copy(buffer,count,start,stop);count+=length}
      if(end<0)break;
      if(oversize){
        await send(problem(undefined,-32600,'Request over 1 MiB'));
      }else if(count>0){
        let parsed;
        try{parsed=JSON.parse(text.decode(buffer.subarray(0,count)))}
        catch{await send(problem(undefined,-32700,'Parse error'))}
        if(parsed!==undefined)await send(handle(parsed));
      }
      start=end+1;
      count=0;
      oversize=false;
    }
  }
}

let handle;
try{
  handle=initialise(process.argv.slice(2));
}catch{
  console.error('Use node mcp/server.mjs for fictional data or --reviewed with an absolute path to a monthly JSON file from prepare.mjs.');
  process.exitCode=1;
}
if(handle){
  process.stdout.on('error',()=>process.exit(1));
  try{await serve(handle)}
  catch{console.error('Could not continue the local tool session.');process.exitCode=1}
}
