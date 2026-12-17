// SPDX-License-Identifier: MIT
// Minimal stdio adapter for one bounded, read-only tool. No file arguments.
import {checked,describe,validMonth} from './totals.mjs';

export const modern='2026-07-28';
export const legacy=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
export const key='io.modelcontextprotocol/';
const versions=[modern,...legacy];
const info={name:'bitcoin-months',version:'1.1.0'};
const capabilities={tools:{listChanged:false}};
const cache={cacheScope:'private',ttlMs:0};
const instructions='Report only the selected monthly incoming amounts from the configured example or reviewed summary. '+
  'Do not request wallet files, credentials or transaction details. Positive entries may include transfers between accounts.';
const toolName='bitcoin_incoming_months';
const monthField={type:'string',pattern:'^20[0-9]{2}-(0[1-9]|1[0-2])$'};
const satsField={type:'string',pattern:'^(0|[1-9][0-9]{0,19})$'};
const btcField={type:'string',pattern:'^(0|[1-9][0-9]*)[.][0-9]{8}$'};
const entriesField={type:'integer',minimum:0,maximum:5000};
const schema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export const tool={
  name:toolName,title:'Incoming Bitcoin by month',
  description:'Read reviewed monthly totals of incoming on-chain bitcoin from a BlueWallet, Electrum or Sparrow history, a Bitcoin Receipt Log or a standard CSV. '+
    'With no month, return all selected periods. No addresses, file paths, keys or transaction IDs are accepted. Check mode before interpreting totals.',
  inputSchema:{type:'object',properties:{month:{...monthField,description:'One selected month, e.g. 2026-03. Omit to see all selected months.'}},additionalProperties:false},
  outputSchema:schema({
    mode:{type:'string',enum:['example','reviewed']},
    source:{type:'string',enum:['Sparrow','Electrum','BlueWallet','Bitcoin Receipt Log','Standard CSV']},
    timeBasis:{type:'string',enum:['UTC','as exported']},
    months:{type:'array',minItems:1,maxItems:12,items:schema({month:monthField,entries:entriesField,sats:satsField,btc:btcField})},
    selectedEntries:entriesField,selectedSats:satsField,selectedBtc:btcField,note:{type:'string'}
  }),
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}
};
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const requestId=x=>typeof x==='string'||Number.isSafeInteger(x);
export function problem(id,code,message,data){
  const error={code,message};
  if(data!==undefined)error.data=data;
  return {jsonrpc:'2.0',...(requestId(id)?{id}:{}),error};
}
function toolError(text){
  return {content:[{type:'text',text}],isError:true};
}

export function protocol(summary,mode){
  const selected=checked(summary);
  let phase='new';
  return message=>{
    if(!isObject(message)||message.jsonrpc!=='2.0'||typeof message.method!=='string'||
       Object.hasOwn(message,'result')||Object.hasOwn(message,'error'))
      return problem(undefined,-32600,'Invalid request');
    const {method,id,params:p={}}=message;
    if(!Object.hasOwn(message,'id')){
      if(method==='notifications/initialized'&&phase==='ack')phase='ready';
      return null;
    }
    if(!requestId(id))return problem(undefined,-32600,'Invalid request ID');
    const invalid=()=>problem(id,-32602,'Invalid parameters');
    if(!isObject(p)||(Object.hasOwn(p,'_meta')&&!isObject(p._meta)))return invalid();
    const meta=p._meta??{};
    const v=meta[key+'protocolVersion'];
    const current=v!==undefined;
    const success=value=>({jsonrpc:'2.0',id,result:current?
      {...value,resultType:'complete',_meta:{[key+'serverInfo']:info}}:value});
    const unknown=()=>problem(id,-32601,'Method not found');
    if(current){
      if(typeof v!=='string'||v.length>32)return invalid();
      if(v!==modern)return problem(id,-32022,'Unsupported protocol version',{supported:versions,requested:v});
      if(!isObject(meta[key+'clientCapabilities']))return invalid();
      const client=meta[key+'clientInfo'];
      if(client!==undefined&&(!isObject(client)||typeof client.name!=='string'||typeof client.version!=='string'))return invalid();
      if(method==='server/discover')return success({supportedVersions:versions,capabilities,instructions,...cache});
    }else if(method==='initialize'){
      if(phase!=='new'||typeof p.protocolVersion!=='string'||!isObject(p.capabilities)||
         !isObject(p.clientInfo)||typeof p.clientInfo.name!=='string'||typeof p.clientInfo.version!=='string')return invalid();
      phase='ack';
      return success({protocolVersion:legacy.includes(p.protocolVersion)?p.protocolVersion:legacy[0],
        serverInfo:info,capabilities,instructions});
    }else if(method==='ping'){
      return success({});
    }else if(phase!=='ready'||method==='server/discover'||Object.hasOwn(meta,key+'clientCapabilities')){
      return invalid();
    }
    if(method==='tools/list'){
      if(p.cursor!==undefined)return invalid();
      return success({tools:[tool],...(current?cache:{})});
    }
    if(method!=='tools/call')return unknown();
    if(p.name!==toolName||('arguments' in p&&!isObject(p.arguments))||
       Object.keys(p).some(k=>!['name','_meta','arguments'].includes(k)))return invalid();
    const args=p.arguments??{};
    if(Object.keys(args).some(k=>k!=='month')||('month' in args&&!validMonth(args.month)))
      return success(toolError('Use no arguments or one month in YYYY-MM format.'));
    if('month' in args&&!selected.months.some(m=>m.month===args.month))
      return success(toolError('This month was not selected. Do not interpret it as a zero.'));
    const result=describe(selected,mode,args.month);
    return success({content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,isError:false});
  };
}
