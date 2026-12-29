import type { Key, Operation, Signal, View, Who } from "../ruleset/language.ts";
import { resolve } from "../ruleset/core.ts";
import { atom,atomicContract } from "./commands.ts";
import type { AtomicIntent,AtomicName,AtomicResult,AtomicStep } from "./commands.ts";
import { capabilityFor } from "./registry.ts";

export type AtomicPlan=Exclude<AtomicResult,AtomicStep>|{kind:"effects";steps:AtomicStep[]};

// Resolve the portable language against its public view. Host-only evidence,
// private cards, arbitrary flags and a replacement damage source cannot be
// supplied by the pack. The bus checks owner eligibility before this step.
export function bindOperation(view:View,event:Signal,key:Key,op:Operation,title:string):AtomicIntent|null{
  const contract=capabilityFor(op);
  if(op==="announce")return ["announce",key.owner,title];
  if(Object.keys(op).length!==1)throw Error("Ambiguous atomic operation");
  if("signal" in op)return ["signal",key,event,op.signal.name];
  if("mark" in op)return ["mark",key,op.mark.n];
  const living=(who:Who)=>{
    const target=resolve(view,event,key,who);
    return target!==null&&view.people[target]?.alive?target:null;
  };
  if("takeJudgement" in op){
    const target=living(op.takeJudgement.who),card=event.card;
    return target!==null&&event.point==="判定牌生效后"&&card!==null&&view.processing.includes(card)
      ?["claim",target,card]:null;
  }
  if("extraTurn" in op){
    const target=living(op.extraTurn.who);
    return target!==null&&!view.extra?["extraTurn",target]:null;
  }
  if("damage" in op){
    const target=living(op.damage.who);
    return target===null?null:["damage",key.owner,target,op.damage.n,op.damage.element,true];
  }
  const operation=contract.operation;
  if(operation!=="draw"&&operation!=="heal"&&operation!=="loseHp"&&operation!=="loseMaxHp")
    throw Error("Unsupported portable operation");
  const amount="draw" in op?op.draw:"heal" in op?op.heal:"loseHp" in op?op.loseHp:op.loseMaxHp;
  const target=living(amount.who);
  return target===null?null:[operation,target,amount.n];
}

// Number of tuple cells, including the command tag. The type checker
// verifies each bound against the constructor's own parameter list.
type Size<K extends AtomicName>=Extract<AtomicIntent,readonly [K,...unknown[]]>["length"];
const sizes={
  draw:[3,4],heal:[3],duel:[4,5],turnOver:[3],damage:[6,7],loseHp:[3],loseMaxHp:[3],extraTurn:[2],
  claim:[3],discard:[3],gift:[4],store:[4],take:[5],flag:[2],announce:[3,4],mark:[3],signal:[4],
} as const satisfies {[K in AtomicName]:readonly Size<K>[]};

export function lowerIntent(c:AtomicIntent):AtomicResult{
  atomicContract(c[0]);
  if(!Array.isArray(c)||!sizes[c[0]].some(size=>size===c.length))throw Error("Invalid atomic arity");
  switch(c[0]){
    case "draw":return atom.draw(c[1],c[2],c[3]);
    case "heal":return atom.heal(c[1],c[2]);
    case "duel":return atom.duel(c[1],c[2],c[3],c[4]);
    case "turnOver":return atom.turnOver(c[1],c[2]);
    case "damage":return atom.damage(c[1],c[2],c[3],c[4],c[5],c[6]);
    case "loseHp":return atom.loseHp(c[1],c[2]);
    case "loseMaxHp":return atom.loseMaxHp(c[1],c[2]);
    case "extraTurn":return atom.extraTurn(c[1]);
    case "claim":return atom.claim(c[1],c[2]);
    case "discard":return atom.discard(c[1],c[2]);
    case "gift":return atom.gift(c[1],c[2],c[3]);
    case "store":return atom.store(c[1],c[2],c[3]);
    case "take":return atom.take(c[1],c[2],c[3],c[4]);
    case "flag":return atom.flag(c[1]);
    case "announce":return atom.announce(c[1],c[2],c[3]);
    case "signal":return atom.signal(c[1],c[2],c[3]);
    case "mark":return atom.mark(c[1],c[2]);
    default:throw Error("Unknown bound atomic operation");
  }
}

export function lowerOperation(view:View,event:Signal,key:Key,operation:Operation,title:string):AtomicPlan{
  const command=bindOperation(view,event,key,operation,title);
  if(!command)return {kind:"effects",steps:[]};
  const result=lowerIntent(command);
  return result.kind==="signal"||result.kind==="mark"?result:{kind:"effects",steps:[result]};
}
