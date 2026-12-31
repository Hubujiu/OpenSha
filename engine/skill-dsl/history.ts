import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

export type UseEdit=readonly ["denyResponse"]|readonly ["addUseDamage",number];
export type HistoryClause=
  | readonly ["onCount",number,UseEdit]
  | readonly ["atClose","hp"|"maxHp"|number,readonly ["draw",number]]
  | readonly ["reduceDistance",number]
  | readonly ["allNear",readonly ["ignoreArmor"]|readonly ["moreTargets",number]];
export type HistoryPlan=Readonly<{
  id:number;versionKey:string;key:string;title:string;branch:string;
  scope:"turn"|"play";listen:"commit"|"published"|"use";
  shape:"slash"|"any";responses:readonly ("counter"|"evade")[];
  body:readonly HistoryClause[];
}>;
export type HistoryProgram=HistoryPlan & Readonly<{
  skillId:string;limit:number;distance:number;extra:number;bypass:boolean;
  close?:Extract<HistoryClause,readonly ["atClose",...unknown[]]>;
}>;

function oneOf<const T extends string>(x:unknown,items:readonly T[]):T{
  if(typeof x!=="string"||!items.includes(x as T))invalid("history enum");
  return x as T;
}
function readClause(x:unknown):HistoryClause{
  const op=list(x,3);
  if(op[0]==="reduceDistance"&&op.length===2)return [op[0],integer(op[1],1,8)];
  if(op[0]==="onCount"&&op.length===3){
    const n=integer(op[1],1,32),edit=list(op[2],2);
    if(edit[0]==="denyResponse"&&edit.length===1)return [op[0],n,[edit[0]]];
    if(edit[0]==="addUseDamage"&&edit.length===2)return [op[0],n,[edit[0],integer(edit[1],1,8)]];
  }
  if(op[0]==="allNear"&&op.length===2){
    const edit=list(op[1],2);
    if(edit[0]==="ignoreArmor"&&edit.length===1)return [op[0],[edit[0]]];
    if(edit[0]==="moreTargets"&&edit.length===2)return [op[0],[edit[0],integer(edit[1],1,2)]];
  }
  if(op[0]==="atClose"&&op.length===3){
    const edit=list(op[2],2);
    const threshold=op[1]==="hp"||op[1]==="maxHp"?op[1]:integer(op[1],1,255);
    if(edit[0]==="draw"&&edit.length===2)return [op[0],threshold,[edit[0],integer(edit[1],1,16)]];
  }
  return invalid("history instruction");
}

export function compileHistory(input:unknown):readonly HistoryProgram[]{
  plainData(input,65536);
  const ids=new Set<number>(),keys=new Set<string>();
  const plans=list(input,2048).map(x=>{
    const r=object(x,"body branch id key listen responses scope shape title versionKey");
    const id=integer(r.id,400000,499999),versionKey=text(r.versionKey),key=text(r.key),branch=text(r.branch,32);
    const skillId=key.slice(versionKey.length+1);
    if(!/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(versionKey)||!key.startsWith(versionKey+"/")||
      !/^sk-[1-9]\d*$/.test(skillId)||!/^[-a-zA-Z0-9_]+$/.test(branch)||keys.has(key)||ids.has(id))
      invalid("history ownership or id");
    ids.add(id);keys.add(key);
    const title=text(r.title,48),scope=oneOf(r.scope,["turn","play"]);
    const listen=oneOf(r.listen,["commit","published","use"]),shape=oneOf(r.shape,["any","slash"]);
    const responses=list(r.responses,2).map(s=>oneOf(s,["counter","evade"]));
    const body=list(r.body,32).map(readClause);
    if(!body.length||new Set(responses).size!==responses.length)invalid("history subscription");
    // Commit edits apply once to the shared use before target fan-out.
    // Published observations identify events by sequence, never by hidden id.
    // Turn use counts must be recoverable from the authorized command stream.
    if(listen==="commit"&&(responses.length||shape!=="slash"||body.some(op=>op[0]!=="onCount"))||
       listen==="published"&&(scope!=="play"||shape!=="any"||body.length!==1||body[0][0]!=="atClose")||
       listen==="use"&&(scope!=="turn"||shape!=="any"||responses.length!==1||responses[0]!=="counter"||
         body.some(op=>op[0]!=="reduceDistance"&&op[0]!=="allNear")))invalid("history scope or evidence");
    let limit=0,distance=0,extra=0,bypass=false;
    let close:HistoryProgram["close"];
    const seen=new Set<string>();
    for(const op of body){
      const name=op[0]==="onCount"?op[1]+"/"+op[2][0]:op[0]==="allNear"?op[1][0]:op[0];
      if(seen.has(name))invalid("duplicate history effect");
      seen.add(name);
      if(op[0]==="onCount")limit=Math.max(limit,op[1]);
      if(op[0]==="reduceDistance")distance=op[1];
      if(op[0]==="atClose")close=op;
      if(op[0]==="allNear"){
        if(op[1][0]==="ignoreArmor")bypass=true;else extra=op[1][1];
      }
    }
    return {id,versionKey,key,skillId,title,scope,listen,shape,responses,branch,body,limit,distance,extra,bypass,
      ...(close?{close}:{})};
  });
  return freezeData(plans);
}

export function historyOperations(a:HistoryPlan):string[]{
  const result=new Set(["countUse","announce"]);
  for(const op of a.body){
    result.add(op[0]);
    if(op[0]==="onCount"||op[0]==="atClose")result.add(op[2][0]);
    if(op[0]==="allNear")result.add(op[1][0]);
  }
  return [...result];
}
