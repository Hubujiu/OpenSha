import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const {typed,cancelRows}=JSON.parse(readFileSync(process.argv[2],"utf8"));
const fields=["mode","owner","target","hp","first","second","rawA","rawB","faceA","faceB","ownedA","ownedB","quietA","quietB","quietC","privateSame","cue","revA","revB","actorA","actorB","cardA","cardB","pay","paidCard","paySrc","payDst","discardSeq","damageSource","damageTarget","amount","normal","damageSeq","gain","gained","gainSrc","gainDst","publicCard","gainSeq","flag","ownerRetains","targetRetains","gainActor","gainTarget","obtain"],idx=x=>fields.indexOf(x),mutations=[];
function wrong(r,key,v){const i=idx(key);assert.ok(i>=0);assert.notEqual(r[i],v);const x=[...r];x[i]=v;mutations.push(x);}
for(const r of typed){
 const get=k=>r[idx(k)],mode=get("mode");
 for(const k of ["ownedA","ownedB","quietA","quietB","quietC","privateSame","flag","targetRetains"])wrong(r,k,0);
 wrong(r,"owner",5);wrong(r,"target",get("owner"));wrong(r,"second",get("first"));
 wrong(r,"faceA",(get("faceA")+1)%3);wrong(r,"faceB",(get("faceB")+1)%3);
 wrong(r,"actorA",(get("owner")+1)%5);wrong(r,"actorB",get("owner"));wrong(r,"cardA",get("second"));wrong(r,"cardB",get("first"));wrong(r,"revA",get("cue"));wrong(r,"revB",get("revA"));wrong(r,"mode",99);
 if([1,7,2,3,4].includes(mode)){wrong(r,"pay",0);wrong(r,"paidCard",get("second"));wrong(r,"paySrc",99);wrong(r,"payDst",2);wrong(r,"discardSeq",get("revB"));wrong(r,"ownerRetains",1);}
 if([1,7].includes(mode)){wrong(r,"damageSource",get("target"));wrong(r,"damageTarget",get("owner"));wrong(r,"normal",0);wrong(r,"amount",2);wrong(r,"damageSeq",get("discardSeq"));}
 if(mode===7)wrong(r,"hp",2);
 if([2,3,4].includes(mode)){wrong(r,"gain",0);wrong(r,"gainSrc",99);wrong(r,"gainDst",99);wrong(r,"gainActor",get("target"));wrong(r,"gainTarget",get("owner"));wrong(r,"publicCard",mode===2?get("gained")+1:0);wrong(r,"gainSeq",get("discardSeq"));wrong(r,"obtain",0);}
 if([5,6].includes(mode)){wrong(r,"pay",1);wrong(r,"amount",1);wrong(r,"gain",1);wrong(r,"ownerRetains",0);}
}
const missing=typed.flatMap(r=>r.map((_,i)=>r.filter((_,j)=>i!==j)));
const cancelNeg=cancelRows.flatMap(r=>r.map((_,i)=>{const a=[...r];a[i]=0;return a;}));
const cancelMissing=cancelRows.flatMap(r=>r.map((_,i)=>r.filter((_,j)=>i!==j)));
const sections=[["actual",typed,"check",true],["mutations",mutations,"check",false],["missing",missing,"check",false],["cancelActual",cancelRows,"cancel",true],["cancelNeg",cancelNeg,"cancel",false],["cancelMissing",cancelMissing,"cancel",false]];
const body=readFileSync(new URL("./WurongWitness.lean",import.meta.url),"utf8")+"\nopen ClassicRong\n"+sections.map(([name,data,fn,expected])=>`def ${name} : List (List Nat) := ${JSON.stringify(data)}\nexample : ${name}.all (fun r => ${expected?fn+" r":"!("+fn+" r)"}) = true := by native_decide\n`).join("\n")+"\n#eval (actual.length,mutations.length,missing.length,cancelActual.length,cancelNeg.length,cancelMissing.length)\n";
writeFileSync(process.argv[3],body);
console.log(JSON.stringify({ordinary:typed.length,mutations:mutations.length,missing:missing.length,cancels:cancelRows.length,cancelNeg:cancelNeg.length,cancelMissing:cancelMissing.length}));
