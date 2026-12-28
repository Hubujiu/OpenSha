// SPDX-License-Identifier: GPL-3.0-only
// Produce an opt-in fixture copy; the proven #196 helper files are never modified.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const [base,out,flag]=process.argv.slice(2);assert.ok(base&&out);const verify=flag==="--verify-only";
const hash=(a,b)=>createHash(a).update(b).digest("hex");
const read=(file,blob)=>{const b=fs.readFileSync(path.join(base,file));assert.equal(hash("sha1",Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])),blob,"wrong proven #196 tool bytes");return b.toString("utf8")};
function once(s,a,b){assert.equal(s.split(a).length,2,"expected exact fixture patch anchor");return s.replace(a,b);}
let h=read("controlled-host-timer.mjs","1b0e3791328c2f7eb49f75fe9b9ba2ceaa3d8b61");
h=once(h,"allowIntervals=false,maxIntervalOccurrences=64","allowIntervals=false,maxIntervalOccurrences=64,nativeResolverPolicy=null");
h=once(h,`const text=Function.prototype.toString.call(callback);
  if(text.includes("[native code]"))fail("unsupported native callback at "+source().site);
  return {api,token:++sequence,delay:rest.length?primitive(rest[0]):{type:"omitted"},args:rest.slice(1).map(primitive),source:source(),callback:{name:callback.name??"",text}};`,`const text=Function.prototype.toString.call(callback),origin=source(),delay=rest.length?primitive(rest[0]):{type:"omitted"},args=rest.slice(1).map(primitive);
  const descriptor={name:callback.name??"",text};
  if(text.includes("[native code]")){
   const gate=nativeResolverPolicy,p=gate?.policy,hex=/^[0-9a-f]{64}$/;
   const sourceRange={startLine:372,startColumn:3,endLine:372,endColumn:51};
   const supportedMode=p?.mode==="source-expression-fixture"||p?.mode==="production-candidate"&&gate?.authorizeProduction===true;
   const webPath=p?.mode==="source-expression-fixture"?"/native-generated-resolver.js":"/noname/library/init/index.js";
   const structural=!!(p?.source?.range&&p?.source?.shape?.delay&&Array.isArray(p?.source?.shape?.args)&&p?.generated?.shape&&p?.proof);
   const valid=api==="setTimeout"&&gate?.explicitSourceAdmission===true&&supportedMode&&structural&&p.schema==="opensha-noname-source-bound-resolver-policy/1"&&p.upstream==="8bacf20aa4be118c50b573678a53b12bf7e34280"&&p.activation==="disabled-by-default"&&p.productionAccepted===false&&
    hex.test(gate.policyDigest)&&p.source.path==="apps/core/noname/library/init/index.js"&&p.source.blob==="a21d9447b2fc07a109e82006d67b1c9891fcbd38"&&JSON.stringify(p.source.range)===JSON.stringify(sourceRange)&&p.source.expressionSha256==="ca6cc1bcdc771d0d2841c73672b525c5f90ee6b55e8e4c06d157684ac5236d07"&&
    p.proof.directLexical===true&&p.proof.generatedCandidates===1&&p.proof.originalBlobVerified===true&&p.proof.generatedShaVerified===true&&hex.test(p.generated.sha256)&&p.generated.sha256===gate.verifiedArtifactSha&&p.generated.path===webPath&&p.generated.site===origin.site&&JSON.stringify(p.generated.shape)===JSON.stringify(p.source.shape)&&
    p.source.shape.constructor==="Promise"&&p.source.shape.executor==="direct-arrow"&&p.source.shape.parameter==="resolve"&&p.source.shape.callee==="setTimeout"&&p.source.shape.delay.type==="number"&&p.source.shape.delay.value==="500"&&p.source.shape.args.length===0&&
    text==="function () { [native code] }"&&callback.name===""&&callback.length===1&&rest.length===1&&delay.type==="number"&&delay.value==="500"&&args.length===0;
   if(!valid)fail("unsupported native callback at "+origin.site,{origin,delay,args});
   descriptor.nativeResolver={policyDigest:gate.policyDigest,mode:p.mode,source:p.source,generated:p.generated};
  }
  return {api,token:++sequence,delay,args,source:origin,callback:descriptor};`);
let a=read("browser-replay-adapter.mjs","8f7139689519699b01b93163f8190d5808f82ed1");
a=once(a,"maxIntervalOccurrences:options.maxIntervalOccurrences,patch","maxIntervalOccurrences:options.maxIntervalOccurrences,nativeResolverPolicy:options.nativeResolverPolicy,patch");
for(const [file,contents] of [["controlled-host-timer.mjs",h],["browser-replay-adapter.mjs",a]]){
 const target=path.join(out,file);if(verify)assert.equal(fs.readFileSync(target,"utf8"),contents);else fs.writeFileSync(target,contents,{flag:"wx"});
}
console.log(JSON.stringify({base:"62e1bcfe3c002dcfc010b67c4286840618e51e76",helperSha256:hash("sha256",h),adapterSha256:hash("sha256",a),productionDefault:false}));
