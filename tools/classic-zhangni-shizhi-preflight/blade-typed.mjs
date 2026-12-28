import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
const {bladeRows,branchRuns}=JSON.parse(readFileSync(process.argv[2],"utf8"));
assert.equal(bladeRows.length,4);assert.equal(branchRuns.length,4);const fields=["mode","owner","target","turn","startRev","defenseRev","menuRev","hpStart","hpMenu","weapon","weaponNamed","first","dodge","rawFirst","rawDodge","firstSrc","firstDst","dodgeSrc","dodgeDst","firstSeq","dodgeSeq","atkSource","atkTarget","atkCard","atkNeeded","atkNormalSlash","converted","ordinary","rawConverted","rawOrdinary","convIndex","plainIndex","declineIndex","sameTarget","actor","stamp","choice","followCard","followFace","payCount","paidCard","paySrc","payDst","playActor","playTarget","playSeq","cues","extraMode","convertedRetained","plainRetained","hit","heal","menuAgain"],idx=x=>fields.indexOf(x),mut=[];
function wrong(r,k,v){const i=idx(k);assert.ok(i>=0);assert.notEqual(r[i],v);const row=[...r];row[i]=v;mut.push(row);}
for(const r of bladeRows){const get=k=>r[idx(k)],mode=get("mode");
 for(const [k,v] of Object.entries({mode:99,owner:5,target:get("owner"),hpStart:2,hpMenu:2,weaponNamed:0,first:get("dodge"),rawFirst:1,rawDodge:1,firstSrc:99,firstDst:1,dodgeSrc:99,dodgeDst:1,dodgeSeq:get("firstSeq"),atkSource:get("target"),atkTarget:get("owner"),atkCard:get("dodge"),atkNeeded:2,atkNormalSlash:0,rawConverted:1,rawOrdinary:2,convIndex:get("plainIndex"),sameTarget:0,heal:1,menuRev:get("defenseRev")}))wrong(r,k,v);
 if(mode===1||mode===3){
  for(const [k,v] of Object.entries({actor:get("target"),stamp:get("defenseRev"),choice:get("declineIndex"),payCount:0,paidCard:get("first"),paySrc:99,payDst:1,playActor:get("target"),playTarget:get("owner"),playSeq:get("dodgeSeq"),extraMode:0,followCard:get("dodge"),followFace:mode===1?1:2,cues:mode===1?0:1,convertedRetained:mode===1?1:0,plainRetained:mode===1?0:1}))wrong(r,k,v);
 }else{
  for(const [k,v] of Object.entries({actor:mode===2?get("target"):get("owner"),stamp:mode===2?get("defenseRev"):get("menuRev"),choice:mode===2?get("convIndex"):0,followCard:get("converted"),payCount:1,cues:1,extraMode:1,convertedRetained:0,plainRetained:0,hit:mode===2?1:0,menuAgain:1}))wrong(r,k,v);
 }
}
const missing=bladeRows.flatMap(r=>r.map((_,i)=>r.filter((_,j)=>i!==j)));
const body=readFileSync(new URL("./BladeWitness.lean",import.meta.url),"utf8")+"\nopen ClassicBlade\n"+[["actual",bladeRows,true],["mutations",mut,false],["missing",missing,false]].map(([name,rows,ok])=>`def ${name} : List (List Nat) := ${JSON.stringify(rows)}\nexample : ${name}.all (fun r => ${ok?"check r":"!(check r)"}) = true := by native_decide\n`).join("\n")+"\n#eval (actual.length,mutations.length,missing.length)\n";
writeFileSync(process.argv[3],body);
console.log(JSON.stringify({actual:bladeRows.length,rejectedMutations:mut.length,rejectedMissing:missing.length,branchTerminalCount:branchRuns.length}));
