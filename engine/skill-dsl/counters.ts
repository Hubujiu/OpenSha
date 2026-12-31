import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

export type Reaction="discard"|"damage";
type Follow=readonly ["discard","black"|"red","damage",string]|
            readonly ["damage","equalHands"|"fewerHands","discard",string];
export type CounterProgram=Readonly<{
  id:number;versionKey:string;key:string;title:string;
  counterRule:"afterDamage";order:readonly Reaction[];
  discard:readonly ["selfOrSource"|"source"|"self","hand","equipment","blindOther",string,string,string];
  damage:readonly ["source",number,string,string];
  follow:readonly Follow[];
}>;
function check(ok:unknown):asserts ok{if(!ok)invalid("damage response program");}
function tuple(x:unknown,n:number){
  const row=list(x,n);
  check(row.length===n);
  return row;
}
export function compileCounters(input:unknown):readonly CounterProgram[]{
  plainData(input);
  const ids=new Set<number>(),owners=new Set<string>();
  for(const row of list(input,256)){
    const a=object(row,"counterRule damage discard follow id key order title versionKey");
    const id=integer(a.id,2600001,2699999),v=text(a.versionKey),k=text(a.key);
    check(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&k.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(k.slice(v.length+1)));
    check(!ids.has(id)&&!owners.has(v)&&a.counterRule==="afterDamage");
    ids.add(id);owners.add(v);text(a.title,32);
    const order=tuple(a.order,2),d=tuple(a.discard,7),h=tuple(a.damage,4);
    check(order.includes("discard")&&order.includes("damage"));
    check(["source","self","selfOrSource"].includes(text(d[0]))&&
      d[1]==="hand"&&d[2]==="equipment"&&d[3]==="blindOther"&&h[0]==="source");
    integer(h[1],1,9);text(d[4],48);text(d[5],32);text(h[2],48);
    const cues=new Set<string>(),seen=new Set<unknown>();
    const cue=(x:unknown)=>{
      const s=text(x,32);
      check(/^[a-z][a-zA-Z0-9-]*$/.test(s)&&!cues.has(s));cues.add(s);
    };
    cue(d[6]);cue(h[3]);
    for(const after of list(a.follow,2)){
      const [first,guard,next,branch]=tuple(after,4);
      check(!seen.has(first)&&(
        first==="discard"&&next==="damage"&&(guard==="black"||guard==="red")||
        first==="damage"&&next==="discard"&&(guard==="equalHands"||guard==="fewerHands")));
      seen.add(first);cue(branch);
    }
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function counterOperations(a:CounterProgram){
  return ["announce","ask","bindDamage","resumeReaction","chooseReaction","blindHand","discardReaction","sourceDamage",
    ...a.follow.map(f=>f[0]==="discard"?"paidColour":"guardHands"),...(a.follow.length?["followOnce"]:[])].sort();
}
export const followFor=(a:CounterProgram,first:Reaction)=>a.follow.find(f=>f[0]===first);
export const scoped=(a:CounterProgram,h:number,s:number|null,t:number)=>
  a.discard[0]!=="source"&&h===t||a.discard[0]!=="self"&&s===t;
export const reactionMenu=(a:CounterProgram,cards:boolean,live:boolean)=>{
  const xs=a.order.filter(x=>x==="discard"?cards:live).map(x=>x==="discard"?1:2);
  return xs.length?[...xs,0]:[];
};
export const cardCode=(t:number,card:number|null)=>t*163+(card===null?0:card+1);
export const decodeCard=(code:number)=>({target:Math.floor(code/163),card:code%163===0?null:code%163-1});
export const paidColour=(a:CounterProgram,black:boolean)=>
  followFor(a,"discard")?.[1]===(black?"black":"red");
export const compareHands=(a:CounterProgram,owner:number,source:number)=>{
  const f=followFor(a,"damage");
  return !!f&&(f[1]==="equalHands"?owner===source:owner<source);
};
