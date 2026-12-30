import {read} from '../coverage-input.mjs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
export const root=fileURLToPath(new URL('../../../',import.meta.url));
export const base=read(resolve(root,'docs/unified/closure.json'));
export const work=resolve(process.argv[2]??'..');
assert(!(work+'/').startsWith(root));
export const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export const str={type:'string'};
export const active=base.rows.filter(r=>!['ok','source'].includes(r.gap));
assert.equal(active.length,837);
export function job(instructions,input,schema){
 return {model:'gpt-6.3-astra',store:false,reasoning:{effort:'low'},instructions,input:JSON.stringify(input),max_output_tokens:8000,
 text:{format:{type:'json_schema',name:'audit',strict:true,schema}}};
}
