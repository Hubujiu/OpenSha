import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
type Base=Readonly<{id:number;versionKey:string;key:string;title:string}>;
export type Reuse=Base&Readonly<{
  delayRule:"reuse";at:"discarded";
  watch:readonly ["hand","basic"|"trick","black"|"red","afterRequiredDiscards"];
  choose:readonly ["other","noDuplicate","ignoreDistance"];
  play:readonly ["sameCard","兵粮寸断"|"乐不思蜀",string];
}>;
export type Clear=Base&Readonly<{
  delayRule:"clear";at:"beforeJudgment";
  choose:readonly ["other","inReach","oneDelay",string];
  play:readonly ["virtual","杀"|"火杀"|"雷杀",string];
  after:readonly ["noDamage","drawOwner",number,string];
}>;
export type DelayProgram=Reuse|Clear;
function check(ok:unknown):asserts ok{if(!ok)invalid("delayed trick program");}
function tuple(x:unknown,...pattern:(string|null)[]){
  const row=list(x,pattern.length);
  check(row.length===pattern.length&&pattern.every((v,i)=>v===null||v===row[i]));
  return row;
}
function cue(v:unknown){
  const s=text(v,32);
  check(/^[a-z][a-zA-Z0-9-]*$/.test(s));
  return s;
}
export function compileDelays(input:unknown):readonly DelayProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),points=new Set<string>();
  for(const raw of list(input,256)){
    const a=object(raw),id=integer(a.id,2400001,2499999),v=text(a.versionKey),key=text(a.key);
    check(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    const point=v+"/"+text(a.at,24);
    text(a.title,32);
    check(!ids.has(id)&&!keys.has(key)&&!points.has(point));
    ids.add(id);keys.add(key);points.add(point);
    if(a.delayRule==="reuse"){
      object(a,"at choose delayRule id key play title versionKey watch");
      check(a.at==="discarded");
      const w=tuple(a.watch,"hand",null,null,"afterRequiredDiscards");
      check((w[1]==="basic"||w[1]==="trick")&&(w[2]==="black"||w[2]==="red"));
      tuple(a.choose,"other","noDuplicate","ignoreDistance");
      const play=tuple(a.play,"sameCard",null,null);
      check(play[1]==="兵粮寸断"||play[1]==="乐不思蜀");cue(play[2]);
    }else if(a.delayRule==="clear"){
      object(a,"after at choose delayRule id key play title versionKey");
      check(a.at==="beforeJudgment");
      text(tuple(a.choose,"other","inReach","oneDelay",null)[3],48);
      const play=tuple(a.play,"virtual",null,null),after=tuple(a.after,"noDamage","drawOwner",null,null);
      check(play[1]==="杀"||play[1]==="火杀"||play[1]==="雷杀");
      integer(after[2],1,9);check(cue(play[2])!==cue(after[3]));
    }else invalid("unknown delay trigger");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function delayOperations(a:DelayProgram){
  return (a.delayRule==="reuse"?
    ["discardOrigin","reserveDiscard","deferDiscards","availableDelay","selectTargets","reclaimMaterial",
      "delayConversion","trackPlacement","ask","announce"]:
    ["judgeOpening","reachableDelays","clearDelay","selectCards","virtualUse","trackDamage","rewardMiss",
      "draw","ask","announce"]).sort();
}
