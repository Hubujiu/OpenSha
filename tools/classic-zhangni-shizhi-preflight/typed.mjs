import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const rows=JSON.parse(readFileSync(process.argv[2],"utf8"));
assert.equal(rows.length,8);const good=rows.filter(x=>x[0]!==7), held=rows.filter(x=>x[0]===7);
const mutations=[];
function wrong(r,i,v){assert.notEqual(r[i],v);const x=[...r];x[i]=v;mutations.push(x);}
for(const r of rows){
 wrong(r,0,99);wrong(r,1,99);wrong(r,19,1);
 if([1,2,3,7].includes(r[0])){wrong(r,2,2);wrong(r,5,1);wrong(r,7,0);wrong(r,8,2);wrong(r,12,r[9]+1);wrong(r,13,99);wrong(r,14,1);wrong(r,18,0);wrong(r,24,0);wrong(r,25,0);}
 if(r[0]===4){wrong(r,2,2);wrong(r,5,1);wrong(r,7,1);wrong(r,18,1);wrong(r,20,r[1]);wrong(r,23,0);}
 if(r[0]===5){wrong(r,2,1);wrong(r,5,2);wrong(r,18,1);wrong(r,12,r[9]+1);}
 if(r[0]===6){wrong(r,10,r[9]);wrong(r,11,1);wrong(r,15,r[10]+1);wrong(r,18,1);}
 if(r[0]===8){wrong(r,3,2);wrong(r,20,(r[1]+1)%5);wrong(r,22,0);wrong(r,23,0);}
}
const missing=rows.flatMap(r=>r.map((_,i)=>r.filter((_,j)=>i!==j)));
const fmt=x=>JSON.stringify(x);
const body=readFileSync(new URL("./Witness.lean",import.meta.url),"utf8")+
 "\nopen ClassicShizhi\n"+
 [ ["good",good,1],["held",held,2],["mutations",mutations,0],["missing",missing,0] ].map(([name,data,value])=>`def ${name} : List (List Nat) := ${fmt(data)}\nexample : ${name}.all (fun row => check row == ${value}) = true := by native_decide\n`).join("\n")+
 "\n#eval (good.length,held.length,mutations.length,missing.length)\n";
writeFileSync(process.argv[3],body);
console.log(JSON.stringify({ordinary:good.length,held:held.length,rejectedMutations:mutations.length,rejectedMissing:missing.length}));
