import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import {fixedAmount,paidAmount} from "./quantities.ts";
import type {PaidCards,PriceCount,Quantity} from "./quantities.ts";

export type Participant="owner"|"target"|"second";
export type Amount=number|"selected";
type Duel=readonly ["duel","target","second"]|readonly ["duel","second","target"];
export type Instruction=
  | readonly ["draw"|"heal"|"loseHp",Participant,Amount]
  | readonly ["damage",Participant,Participant,number,"normal"|"fire"|"thunder"]
  | Duel
  | readonly ["progress",readonly string[],readonly Instruction[]]
  | readonly ["chooseSuit",Participant,string]
  | readonly ["sampleHand",Participant]
  | readonly ["moveCard",Participant,Participant]
  | readonly ["revealCard",Participant]
  | readonly ["differentSuit",Participant,readonly Instruction[]];

export type ActionProgram=Readonly<{
  id:number;versionKey:string;key:string;
  timing:"play";order:"early"|"normal"|"equipment";once:boolean;
  cards:Readonly<{from:"hand"|"owned";min:number;max:number|"all";pay:"discard"|"give"|"store"|"none"}>;
  targets:Readonly<{count:number;other:boolean;injured:boolean;gender:"男"|"女"|"any";pair:"duel"|"any";freeTreasure:boolean}>;
  minHand:number;
  body:readonly Instruction[];
  ai:Readonly<{score:number;need:"always"|"hostile"|"ally"|"surplusHp"|"storage";preference:number}>;
}>;

type ActionSourceOp=Exclude<Instruction,readonly ["draw"|"heal"|"loseHp"|"damage"|"progress"|"differentSuit",...unknown[]]>
  | readonly ["draw"|"heal"|"loseHp",Participant,"selected"|Quantity<PaidCards>]
  | readonly ["damage",Participant,Participant,Quantity<PaidCards>,"normal"|"fire"|"thunder"]
  | readonly ["progress",readonly string[],readonly ActionSourceOp[]]
  | readonly ["differentSuit",Participant,readonly ActionSourceOp[]];
export type ActionSource=Omit<ActionProgram,"body">&Readonly<{body:readonly ActionSourceOp[]}>;

// A paired action has one unconditional duel. Keep its operands as the
// sole source of direction for both private choices and the emitted effect.
export function pairedDuel(a:Pick<ActionProgram,"body">){
  const op=a.body[0];
  return op?.[0]==="duel"?op:undefined;
}
export function duelPair<T>(op:Duel,first:T,second:T):readonly [T,T]{
  const seats={target:first,second};
  return [seats[op[1]],seats[op[2]]];
}
export function duelCandidates<T>(op:Duel,seats:readonly T[],chosen:readonly T[],
  allowed:(source:T,target:T)=>boolean){
  const valid=(first:T,second:T)=>first!==second&&allowed(...duelPair(op,first,second));
  if(!chosen.length)return seats.filter(first=>seats.some(second=>valid(first,second)));
  if(chosen.length!==1||!seats.includes(chosen[0]))return [];
  return seats.filter(second=>valid(chosen[0],second));
}

type ProgramScope={targets:number;paid?:PriceCount;suit:boolean;card?:Participant;revealed?:boolean;budget:number};

function oneOf<T extends string>(input:unknown,options:readonly T[]):T{
  if(typeof input!=="string" || !(options as readonly string[]).includes(input))invalid("expected "+options.join("|"));
  return input as T;
}
function bool(x:unknown){if(typeof x!=="boolean")invalid("boolean");return x;}
const who=(value:unknown,s:ProgramScope)=>{
  const index=oneOf(value,["owner","target","second"] as const);
  if(index==="target"&&s.targets<1 || index==="second"&&s.targets<2)invalid("unbound target");
  return index;
};

// Validate even the unused branches. There are no jumps, recursion, dynamic
// field names, function values or instructions that accept a host Effect.
function readBody(value:unknown,s:ProgramScope,nesting=0):readonly Instruction[]{
  if(nesting>8)invalid("instruction depth");
  const rows=list(value,64);
  const result:Instruction[]=[];
  for(const [i,entry] of rows.entries()){
    if(--s.budget<0)invalid("instruction count");
    const args=list(entry,5),op=text(args[0]);
    const width=(n:number)=>{if(args.length!==n)invalid("arity "+op);};
    const nested=(v:unknown)=>{
      const branch:ProgramScope={...s,card:undefined,revealed:false,suit:false};
      const body=readBody(v,branch,nesting+1);
      if(!body.length)invalid("empty branch");
      s.budget=branch.budget;
      return body;
    };
    // The sample stays local to a single synchronous segment. A host effect
    // or a new choice could invalidate its owner before the next instruction.
    if(nesting && ["chooseSuit","sampleHand","moveCard","revealCard","differentSuit"].includes(op))
      invalid("nested suspension");
    if(s.card && !["moveCard","revealCard","differentSuit"].includes(op))invalid("expired sample");
    switch(op){
      case "draw":case "heal":case "loseHp":{
        width(3);
        const n=paidAmount(args[2],s.paid,"selected",32);
        result.push([op,who(args[1],s),n]);break;
      }
      case "duel":{
        width(3);
        const from=who(args[1],s),to=who(args[2],s);
        if(nesting||rows.length!==1)invalid("duel must be the sole instruction");
        if(from==="target"&&to==="second")result.push([op,from,to]);
        else if(from==="second"&&to==="target")result.push([op,from,to]);
        else invalid("duel endpoints");
        break;
      }
      case "damage":
        width(5);result.push([op,who(args[1],s),who(args[2],s),fixedAmount(args[3],32,s.paid),
          oneOf(args[4],["normal","fire","thunder"] as const)]);break;
      case "progress":{
        width(3);
        const marks=list(args[1],16).map(v=>text(v,48));
        if(!s.paid || !marks.length || new Set(marks).size!==marks.length || i!==rows.length-1)invalid("progress scope");
        result.push([op,marks,nested(args[2])]);break;
      }
      case "chooseSuit":
        width(3);
        if(nesting || s.suit || i!==0 || i+1===rows.length || s.paid || args[1]!=="target")invalid("suit choice");
        s.suit=true;result.push([op,who(args[1],s),text(args[2],48)]);break;
      case "sampleHand":
        width(2);
        if(s.card || i+1===rows.length)invalid("unconsumed sample");
        s.card=who(args[1],s);result.push([op,s.card]);break;
      case "moveCard":{
        width(3);
        const from=who(args[1],s),to=who(args[2],s);
        if(!s.card || s.revealed || from!==s.card || from===to)invalid("sample owner");
        s.card=to;result.push([op,from,to]);break;
      }
      case "revealCard":
        width(2);
        if(!s.card || s.revealed || who(args[1],s)!==s.card)invalid("reveal subject");
        s.revealed=true;
        result.push([op,s.card]);break;
      case "differentSuit":
        width(3);
        if(!s.suit || !s.card || !s.revealed || who(args[1],s)!==s.card || i!==rows.length-1)invalid("unbound comparison");
        result.push([op,s.card,nested(args[2])]);break;
      default:invalid("instruction "+op);
    }
  }
  if(!nesting && s.suit && result.at(-1)?.[0]!=="differentSuit")invalid("unused suit");
  return result;
}

export function compileActions(input:unknown):readonly ActionProgram[]{
  plainData(input,65536);
  const ids=new Set<number>(),keys=new Set<string>();
  const plans=list(input,2048).map(entry=>{
    const x=object(entry,"ai body cards id key minHand once order targets timing versionKey");
    const id=integer(x.id,200000,299999),key=text(x.key),versionKey=text(x.versionKey);
    if(ids.has(id)||keys.has(key)||!/^([a-z][a-z0-9._-]*)$/.test(versionKey)||
      key.includes("/")&&!key.startsWith(versionKey+"/"))invalid("action identity");
    ids.add(id);keys.add(key);
    const c=object(x.cards,"from max min pay"),t=object(x.targets,"count freeTreasure gender injured other pair");
    const min=integer(c.min,0,162);
    const cards:ActionProgram["cards"]={
      min,max:c.max==="all"?"all":integer(c.max,min,162),
      from:oneOf(c.from,["hand","owned"]),pay:oneOf(c.pay,["discard","give","store","none"]),
    };
    const targets:ActionProgram["targets"]={
      count:integer(t.count,0,2),other:bool(t.other),injured:bool(t.injured),
      gender:oneOf(t.gender,["男","女","any"]),pair:oneOf(t.pair,["duel","any"]),freeTreasure:bool(t.freeTreasure),
    };
    const timing=oneOf(x.timing,["play"] as const),order=oneOf(x.order,["early","normal","equipment"] as const);
    if((cards.pay==="none")!==(cards.max===0) || (cards.pay!=="none"&&!min) ||
        cards.pay==="give" && (!targets.other || targets.count!==1 || cards.from!=="hand") ||
        targets.pair==="duel" && (targets.count!==2 || !targets.other) ||
        (order==="equipment")!==(versionKey==="equipment") ||
        (cards.pay==="store")!==(order==="equipment") ||
        (cards.pay==="store" && (min!==1 || cards.max!==1 || cards.from!=="hand" || targets.count!==1 || !targets.freeTreasure)))
      invalid("selection and payment contract");
    const ai=object(x.ai,"need preference score");
    const paid=min===0?undefined:cards.max===min?min:"variable";
    const body=readBody(x.body,{targets:targets.count,paid,suit:false,budget:128});
    if((targets.pair==="duel")!==!!pairedDuel({body}))invalid("duel pair contract");
    if(!body.length && cards.pay==="none")invalid("empty action");
    if(body[0]?.[0]==="chooseSuit" && (!targets.other || targets.count!==1 || !x.minHand ||
      body[1]?.[0]!=="sampleHand" || body[1][1]!=="owner" ||
      body[2]?.[0]!=="moveCard" || body[2][2]!=="target" || body[3]?.[0]!=="revealCard"))
      invalid("missing suit evidence");
    return {id,versionKey,key,timing,order,once:bool(x.once),cards,targets,minHand:integer(x.minHand,0,162),body,
      ai:{score:integer(ai.score,-1,100),need:oneOf(ai.need,["always","hostile","ally","surplusHp","storage"] as const),
        preference:integer(ai.preference,-1,1)}};
  });
  return freezeData(plans);
}
