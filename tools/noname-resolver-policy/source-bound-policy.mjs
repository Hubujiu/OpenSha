// SPDX-License-Identifier: GPL-3.0-only
// A production-source *candidate* policy. It never authorizes a callback by itself.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
export const PIN="8bacf20aa4be118c50b573678a53b12bf7e34280";
export const SOURCE=Object.freeze({path:"apps/core/noname/library/init/index.js",blob:"a21d9447b2fc07a109e82006d67b1c9891fcbd38",range:{startLine:372,startColumn:3,endLine:372,endColumn:51}});
export const sha256=b=>createHash("sha256").update(b).digest("hex");
const gitBlob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function loc(sf,pos){const l=sf.getLineAndCharacterOfPosition(pos);return {line:l.line+1,column:l.character+1};}
function range(sf,node){const a=loc(sf,node.getStart(sf)),b=loc(sf,node.getEnd());return {startLine:a.line,startColumn:a.column,endLine:b.line,endColumn:b.column};}
function name(n,sf){return n?.name?.getText(sf)??null;}
function context(ts,sf,node){
 const ancestry=[],scope=[];let child=node,foundScope=false;
 for(let p=node.parent;p;p=p.parent){
  if(ts.isParenthesizedExpression(p)){child=p;continue;}
  if(ts.isMethodDeclaration(p)||ts.isFunctionDeclaration(p)||ts.isClassDeclaration(p)){
   scope.push(ts.SyntaxKind[p.kind]+":"+name(p,sf));foundScope=true;
  }else if(!foundScope){
   let role="";
   if(ts.isPropertyAccessExpression(p))role=":"+p.name.getText(sf);
   if(ts.isCallExpression(p))role=p.expression===child?":callee":":arg"+p.arguments.indexOf(child);
   ancestry.push(ts.SyntaxKind[p.kind]+role);
  }
  child=p;
 }
 return {scope:scope.reverse(),ancestry};
}
export function scan(ts,text,filename="/resolver.js"){
 // A local lexical checker with no lib, no imports and no external IO.
 const sf=ts.createSourceFile(filename,text,ts.ScriptTarget.ESNext,true,ts.ScriptKind.JS);
 assert.equal(sf.parseDiagnostics.length,0,"invalid source AST");
 const opts={allowJs:true,noLib:true,noResolve:true,target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext};
 const host=ts.createCompilerHost(opts);
 host.getSourceFile=n=>n===filename?sf:undefined;host.fileExists=n=>n===filename;host.readFile=n=>n===filename?text:undefined;
 host.getCurrentDirectory=()=>"/";
 const program=ts.createProgram([filename],opts,host),checker=program.getTypeChecker(),out=[];
 const symbol=n=>checker.getSymbolAtLocation(n);
 function walk(n){
  if(ts.isNewExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text==="Promise"&&!symbol(n.expression)&&n.arguments?.length===1){
   const executor=n.arguments[0];
   if(ts.isArrowFunction(executor)&&executor.parameters.length===1&&!executor.modifiers?.length){
    const p=executor.parameters[0],call=executor.body;
    if(ts.isIdentifier(p.name)&&!p.initializer&&!p.dotDotDotToken&&ts.isCallExpression(call)&&ts.isIdentifier(call.expression)&&call.expression.text==="setTimeout"&&!symbol(call.expression)&&call.arguments.length===2&&ts.isIdentifier(call.arguments[0])&&symbol(p.name)&&symbol(p.name)===symbol(call.arguments[0])&&ts.isNumericLiteral(call.arguments[1])){
     const delay=Number(call.arguments[1].text);
     if(Number.isSafeInteger(delay)&&delay>=0){
      out.push({range:range(sf,n),expression:n.getText(sf),site:loc(sf,call.expression.getStart(sf)),shape:{constructor:"Promise",executor:"direct-arrow",parameter:p.name.text,callee:"setTimeout",delay:{type:"number",value:String(delay)},args:[]},context:context(ts,sf,n)});
     }
    }
   }
  }
  ts.forEachChild(n,walk);
 }
 walk(sf);return out;
}
export function original(ts,bytes,anchor=SOURCE){
 assert.ok(exact(anchor,SOURCE),"unknown original source anchor");
 assert.equal(gitBlob(bytes),anchor.blob,"original Git blob mismatch");
 const matches=scan(ts,bytes.toString("utf8")).filter(x=>exact(x.range,anchor.range));
 assert.equal(matches.length,1,"original range is not a single direct lexical Promise resolver");
 const x=matches[0];assert.equal(x.expression,"new Promise(resolve => setTimeout(resolve, 500))");
 return x;
}
export function buildPolicy(ts,{sourceBytes,anchor=SOURCE,generatedBytes,expectedGeneratedSha256,webPath,mode,expectedSite=null}){
 assert.ok(["source-expression-fixture","production-candidate"].includes(mode),"unknown policy scope");
 const origin=original(ts,sourceBytes,anchor);
 assert.match(expectedGeneratedSha256,/^[0-9a-f]{64}$/);
 assert.equal(sha256(generatedBytes),expectedGeneratedSha256,"generated artifact digest mismatch");
 const path=mode==="source-expression-fixture"?"/native-generated-resolver.js":"/noname/library/init/index.js";
 assert.equal(webPath,path,"unexpected generated artifact path");
 const all=scan(ts,generatedBytes.toString("utf8"),"/generated.js").filter(x=>exact(x.shape,origin.shape));
 const candidates=all.filter(x=>mode==="production-candidate"?exact(x.context,origin.context):exact(x.context.scope,["FunctionDeclaration:sourceLayoutDelay"]));
 assert.equal(candidates.length,1,"generated lexical resolver context is absent or ambiguous");
 const x=candidates[0],site=webPath+":"+x.site.line+":"+x.site.column;
 if(mode==="production-candidate")assert.ok(expectedSite,"production site must be explicitly supplied from observed source evidence");
 if(expectedSite!==null)assert.equal(site,expectedSite,"generated callsite mismatch");
 return {
  schema:"opensha-noname-source-bound-resolver-policy/1",upstream:PIN,mode,activation:"disabled-by-default",
  source:{...anchor,expressionSha256:sha256(origin.expression),shape:origin.shape,context:origin.context},
  generated:{path:webPath,sha256:expectedGeneratedSha256,site,range:x.range,expressionSha256:sha256(x.expression),shape:x.shape,context:x.context},
  proof:{directLexical:true,generatedCandidates:candidates.length,originalBlobVerified:true,generatedShaVerified:true},
  productionAccepted:false
 };
}
