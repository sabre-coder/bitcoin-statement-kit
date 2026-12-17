#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// This local step reads a history export from stdin. Run it outside the agent.
import {writeFileSync} from 'node:fs';
import {parse,limit} from '../src/receipts.mjs';
import {fromReport,encode,validMonth} from './totals.mjs';

const usage='node mcp/prepare.mjs [--out new-name.json] YYYY-MM [YYYY-MM ...] < history.csv';
const args=process.argv.slice(2);
if(args.length===1&&args[0]==='--help'){
  console.log(usage);
  console.log('One to twelve explicit months. Use only a transaction history export or Bitcoin Receipt Log. Review the totals before sharing.');
}else{
  try{
    let out;
    if(args[0]==='--out'){
      args.shift();
      out=args.shift();
      if(!out||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}\.json$/.test(out))throw Error(usage);
    }
    if(process.stdin.isTTY||!args.length||args.length>12||!args.every(validMonth)||new Set(args).size!==args.length)
      throw Error(usage);
    const parts=[];
    let bytes=0;
    for await(const chunk of process.stdin){
      bytes+=chunk.length;
      if(bytes>limit)throw Error('Use a UTF-8 history export up to 2 MiB.');
      parts.push(chunk);
    }
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts));
    const report=parse(raw);
    const content=encode(fromReport(report,args));
    if(out){
      try{writeFileSync(out,content,{flag:'wx',mode:0o600})}
      catch(e){throw Error(e.code==='EEXIST'?'Destination exists. Use a new filename.':'Unable to create a complete file. Check the destination before retrying.')}
    }else process.stdout.write(content);
    process.stderr.write('Review the selected months against the export. '+report.skipped+' rows skipped in the whole file. The totals can still be sensitive.\n');
  }catch(e){
    const message=e.code?'Could not read a UTF-8 history export.':e.message;
    console.error(message);
    process.exitCode=1;
  }
}
