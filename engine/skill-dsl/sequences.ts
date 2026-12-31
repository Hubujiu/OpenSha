import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;versionKey:string;key:string;title:string}>;
export type Intervention=Base&Readonly<{
  sequence:"intervention";at:"dying";limit:"round";
  helper:readonly ["living","exceptOwnerPatient",string,string];
  grant:readonly ["draw",number,string];
  price:readonly ["discard","owned","takeable",number,string,string];
  rescue:readonly ["allSuitsDistinct","useVirtual","桃",string];
}>;
export type Repeat=Base&Readonly<{
  sequence:"repeat";at:"end";
  record:readonly ["ownPlay","firstNames",readonly ("基本"|"锦囊")[]];
  declare:readonly ["hand","ordered","optional","preserveAttackQuota",string];
  cues:readonly string[];
}>;
export type SequenceProgram=Intervention|Repeat;
function ok(x:unknown):asserts x{if(!x)invalid("sequence program");}
function tuple(input:unknown,...pattern:(string|null)[]){
  const row=list(input,pattern.length);
  ok(pattern.length===row.length&&pattern.every((s,i)=>s===null||s===row[i]));
  return row;
}
function cues(xs:readonly unknown[]){
  ok(xs.length>0&&new Set(xs).size===xs.length);
  for(const k of xs)ok(/^[a-z][a-zA-Z0-9-]*$/.test(text(k,32)));
}
export function compileSequences(input:unknown):readonly SequenceProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),points=new Set<string>();
  for(const raw of list(input,256)){
    const a=object(raw);
    const id=integer(a.id,1800001,1899999),version=text(a.versionKey),key=text(a.key);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(version)&&key.startsWith(version+"/")&&/^sk-[1-9]\d*$/.test(key.slice(version.length+1)));
    text(a.title,32);
    const point=version+"/"+text(a.at,20);
    ok(!ids.has(id)&&!keys.has(key)&&!points.has(point));
    ids.add(id);keys.add(key);points.add(point);
    if(a.sequence==="intervention"){
      object(a,"at grant helper id key limit price rescue sequence title versionKey");
      ok(a.at==="dying"&&a.limit==="round");
      const helper=tuple(a.helper,"living","exceptOwnerPatient",null,null);
      ok(text(helper[2],48)!==text(helper[3],16));
      const grant=tuple(a.grant,"draw",null,null);
      integer(grant[1],1,20);
      const price=tuple(a.price,"discard","owned","takeable",null,null,null);
      integer(price[3],1,4);text(price[4],32);
      const rescue=tuple(a.rescue,"allSuitsDistinct","useVirtual","桃",null);
      cues([grant[2],price[5],rescue[3]]);
    }else if(a.sequence==="repeat"){
      object(a,"at cues declare id key record sequence title versionKey");
      ok(a.at==="end");
      const family=list(tuple(a.record,"ownPlay","firstNames",null)[2],2);
      ok(family.length>=1&&family.every(k=>k==="基本"||k==="锦囊")&&new Set(family).size===family.length);
      text(tuple(a.declare,"hand","ordered","optional","preserveAttackQuota",null)[4],48);
      cues(list(a.cues,6));
    }else invalid("unknown sequence point");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function sequenceOperations(a:SequenceProgram){
  const names=a.sequence==="intervention"?
    ["ask","selectTargets","reserveRound","excludeParticipants","draw","selectCards","payCards","completeSuits","rescueUse","announce"]:
    ["rememberFaces","ask","declareHand","replayPosition","restoreDepth","announce"];
  return names.sort();
}
