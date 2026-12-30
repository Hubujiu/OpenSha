// Local estimate for gpt-4.1-mini (cached inputs charged at the full rate).
// Keep ambiguous sends reserved across restarts. Never automatically resend one.
import {readdirSync,writeFileSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {hash,read} from './coverage-input.mjs';

function estimate(input,output){
  if(![input,output].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid usage');
  return Math.ceil((2*input+8*output)/5);
}
export function meter(dir,budget){
  if(!Number.isSafeInteger(budget)||budget<1)throw Error('Invalid microdollar limit');
  let total=0;
  for(const name of readdirSync(dir)){
    if(name.endsWith('.pending'))throw Error('Unconfirmed API request, inspect '+name+' before resuming');
    if(!name.endsWith('.json'))continue;
    const {usage,id}=read(resolve(dir,name));
    if(hash(id)+'.json'!==name)throw Error('Unexpected usage receipt');
    total+=estimate(usage.input_tokens,usage.output_tokens);
  }
  return body=>{
    const amount=estimate(Buffer.byteLength(body)+2048,JSON.parse(body).max_output_tokens);
    if(total+amount>budget)throw Error('API estimate would exceed --budget-micros');
    const path=resolve(dir,hash(body)+'.pending');
    writeFileSync(path,JSON.stringify({amount,started:new Date().toISOString()}),{mode:0o600,flag:'wx'});
    total+=amount;
    return usage=>{
      if(usage)total+=estimate(usage.input_tokens,usage.output_tokens);
      total-=amount;
      unlinkSync(path);
    };
  };
}
