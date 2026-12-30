import assert from 'node:assert/strict';
import {contracts} from './contracts.mjs';
import {verdict} from './boundaries.mjs';
import {hash} from '../coverage-input.mjs';

export function gate(records,programInputs,bindings){
 const fixtures=new Map(contracts().map(p=>[p.index,p]));
 const out=new Map();
 for(const data of programInputs.flat()){
   const index=data.id,model=bindings.get(index);
   assert(model&&!out.has(index));
   const p=fixtures.get(index);
   if(!p){
     out.set(index,{status:'unverified',reason:'未建立可执行契约'});
     continue;
   }
   const source=records[index];
   assert.equal(p.revision,source.row.source.revisionId);
   assert.equal(p.fingerprint,hash(data.source));
   assert.equal(data.source,source.text);
   const program=data.programs.find(a=>a.executable.id===p.id);
   assert(program&&hash(program.executable)===p.programHash,'Program mismatch');
   const rows=p.rows;
   const status=verdict(rows,true);
   const conflict=status==='difference'&&model.kind!=='different';
   out.set(index,{status,conflict,reason:p.explain,witness:rows.find(r=>r.differs),evidence:{...p,rows}});
 }
 for(const index of fixtures.keys())assert(out.has(index),'Missing fixture input '+index);
 return out;
}
export const summaryFor=g=>g.status==='difference'?(g.conflict?'反例推翻模型结论':'存在可执行反例'):
  g.status==='bounded-match'?'仅投影内一致':'缺少契约，未验证';
