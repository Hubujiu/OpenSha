// Syntactic evidence for host ownership. No claim about aliasing or reachability.
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from '../../ability-inventory/node_modules/typescript/lib/typescript.js';
import {atomicCapabilities} from '../../../engine/atomic/registry.ts';
import {hash} from '../coverage-input.mjs';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../../engine/',import.meta.url));
export const keys={
 E1:['candidates','count'],E2:['repeat','continuation'],R1:['ruleMarks','balance','relations','bookmark'],
 R2:['fields','escrow'],R3:['skills'],R4:['spent'],R5:['source','pendingDamage','prevention'],
 R6:['phase','extraTurns','skip'],R7:['concealed','visible'],R8:['partner','general'],
 R9:['faction','role','team'],R10:['seat','seats','position'],R11:['hp','maxHp'],R12:['deadline','elapsed','clock']
};
const fields=new Set(Object.values(keys).flat());
export function surface(){
 const sites=[],sources=[];
 for(const path of readdirSync(root,{recursive:true}).sort()){
   if(!path.endsWith('.ts'))continue;
   const text=readFileSync(resolve(root,path),'utf8');
   sources.push([path,hash(text)]);
   const file=ts.createSourceFile(path,text,ts.ScriptTarget.Latest,true);
   assert.equal(file.parseDiagnostics.length,0);
   function visit(node){
     const assignment=ts.isBinaryExpression(node)&&node.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&node.operatorToken.kind<=ts.SyntaxKind.LastAssignment;
     const left=assignment?node.left:ts.isDeleteExpression(node)?node.expression:undefined;
     const key=left&&(ts.isPropertyAccessExpression(left)?left.name.text:
       ts.isElementAccessExpression(left)&&ts.isStringLiteral(left.argumentExpression)?left.argumentExpression.text:null);
     if(fields.has(key)){
       let fn=node.parent;
       while(fn&&!ts.isFunctionLike(fn))fn=fn.parent;
       sites.push({key,file:'engine/'+path,line:file.getLineAndCharacterOfPosition(node.getStart()).line+1,owner:fn?.name?.getText()??''});
     }
     ts.forEachChild(node,visit);
   }
   visit(file);
 }
 return {digest:hash(sources),files:sources.length,sites,writers:Object.fromEntries(Object.entries(keys).map(([k,ws])=>
   [k,atomicCapabilities.filter(a=>a.writes.some(w=>ws.includes(w))).map(a=>a.id)]))};
}
