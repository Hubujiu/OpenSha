import type {CardId,Nature,Seat} from "../cards.ts";
import type {DamageEffect,Effect,EventData} from "../model.ts";
import type {Key,Signal} from "../ruleset/language.ts";
import {atomicCapabilities} from "./registry.ts";
import type {Capability} from "./registry.ts";

type Step<K extends Effect["kind"]>=Extract<Effect,{kind:K}>;
type Origin=Extract<EventData,{type:"skill"}>["origin"];

// Evidence belongs to the installed caller. A draw has at most one receipt
// and a new hit cannot supply a resolved damage ticket or a continuation.
export type DrawCredit=readonly ["delay"|"judgment"|"distribution",program:number]
  |readonly ["status",owner:Seat,sequence:number];
export type DuelOrigin=readonly ["card",card:CardId,invasion:boolean]
  |readonly ["reply",card:CardId|undefined];
export type DamageOrigin=readonly ["card",card:CardId]
  |readonly ["duel",card:CardId|undefined,invasion:boolean|undefined]
  |readonly ["strike",card:CardId,materials:CardId[]|undefined,ignoreArmor:boolean|undefined,slash:boolean];

function nat(n:number){
  if(!Number.isSafeInteger(n)||n<0)throw Error("Invalid atomic quantity or address");
  return n;
}
function name(s:string){
  if(typeof s!=="string"||!s.length)throw Error("Invalid atomic name");
  return s;
}
function credit(c:DrawCredit){
  if(!Array.isArray(c)||c.length!==(c[0]==="status"?3:2))throw Error("Invalid draw receipt");
  const id=nat(c[1]);
  switch(c[0]){
    case "delay":return {delayDraw:id};
    case "judgment":return {judgmentDraw:id};
    case "distribution":return {distribution:id};
    case "status":return {statusDraw:{owner:id,seq:nat(c[2])}};
    default:throw Error("Unknown draw receipt");
  }
}

// A closed algebra over resolved seats. These constructors are also used by
// installed programs whose selection and cost checks already bound the seats.
// Only the outputs enter the host stack. No input accepts an Effect or code.
export const atom=Object.freeze({
  draw(actor:Seat,count:number,why?:DrawCredit):Step<"draw">{
    nat(actor);nat(count);
    return why===undefined?{kind:"draw",actor,count}:{kind:"draw",actor,count,...credit(why)};
  },
  heal(actor:Seat,amount:number):Step<"heal">{
    return {kind:"heal",actor:nat(actor),amount:nat(amount)};
  },
  duel(source:Seat,target:Seat,needed:number,why?:DuelOrigin):Step<"duel">{
    nat(source);nat(target);nat(needed);
    if(source===target||needed===0||needed>4)throw Error("Invalid duel participants or count");
    if(why===undefined)return {kind:"duel",source,target,needed};
    if(!Array.isArray(why))throw Error("Invalid duel origin");
    if(why[0]==="card"&&why.length===3&&typeof why[2]==="boolean"&&(!why[2]||needed===1))
      return {kind:"duel",source,target,card:nat(why[1]),invasion:why[2],needed};
    if(why[0]==="reply"&&why.length===2)
      return {kind:"duel",source,target,needed,card:why[1]===undefined?undefined:nat(why[1])};
    throw Error("Invalid duel origin");
  },
  turnOver(actor:Seat,program:number):Step<"eventTurnOver">{
    if(!nat(program))throw Error("Missing orientation program");
    return {kind:"eventTurnOver",id:program,actor:nat(actor)};
  },
  damage(source:Seat|null,target:Seat,damage:number,nature:Nature,spread:boolean,why?:DamageOrigin):DamageEffect{
    if(source!==null)nat(source);
    nat(target);nat(damage);
    if(!["normal","fire","thunder"].includes(nature)||typeof spread!=="boolean")
      throw Error("Invalid damage semantics");
    const hit:DamageEffect={kind:"damage",source,target,damage,nature,spread};
    if(why===undefined)return hit;
    if(!Array.isArray(why))throw Error("Invalid damage origin");
    switch(why[0]){
      case "card":
        if(why.length!==2)throw Error("Invalid card origin");
        return {...hit,card:nat(why[1])};
      case "duel":
        if(why.length!==3||(why[2]!==undefined&&typeof why[2]!=="boolean"))throw Error("Invalid duel origin");
        return {...hit,card:why[1]===undefined?undefined:nat(why[1]),invasion:why[2]};
      case "strike":{
        const materials=why[2];
        if(why.length!==5||(materials!==undefined&&(!Array.isArray(materials)||new Set(materials).size!==materials.length))||
            (why[3]!==undefined&&typeof why[3]!=="boolean")||typeof why[4]!=="boolean")throw Error("Invalid strike origin");
        return {...hit,card:nat(why[1]),materials:materials?.map(nat),ignoreArmor:why[3],slash:why[4]};
      }
      default:throw Error("Unknown damage origin");
    }
  },
  loseHp(target:Seat,amount:number):Step<"loseHp"|"loseMaxHp">&{kind:"loseHp"}{
    return {kind:"loseHp",target:nat(target),amount:nat(amount)};
  },
  loseMaxHp(target:Seat,amount:number):Step<"loseHp"|"loseMaxHp">&{kind:"loseMaxHp"}{
    return {kind:"loseMaxHp",target:nat(target),amount:nat(amount)};
  },
  extraTurn(target:Seat):Step<"extraTurn">{
    return {kind:"extraTurn",target:nat(target)};
  },
  discard(actor:Seat,card:CardId):Step<"discard">{
    return {kind:"discard",actor:nat(actor),card:nat(card)};
  },
  claim(actor:Seat,card:CardId):Step<"gain">{
    return {kind:"gain",actor:nat(actor),card:nat(card)};
  },
  store(actor:Seat,card:CardId,target:Seat):Step<"store">{
    return {kind:"store",actor:nat(actor),card:nat(card),target:nat(target)};
  },
  gift(actor:Seat,target:Seat,cards:readonly CardId[]):Step<"gift">{
    if(!Array.isArray(cards)||!cards.length||new Set(cards).size!==cards.length||actor===target)
      throw Error("Invalid gift selection");
    return {kind:"gift",actor:nat(actor),target:nat(target),cards:Array.from(cards,nat)};
  },
  take(actor:Seat,target:Seat,card:CardId|null,obtain:boolean):Step<"take">{
    if(typeof obtain!=="boolean"||(actor===target&&card===null&&obtain))
      throw Error("Invalid take selection");
    return {kind:"take",actor:nat(actor),target:nat(target),card:card===null?null:nat(card),obtain};
  },
  flag(value:string):Step<"flag">{
    return {kind:"flag",name:name(value)};
  },
  announce(actor:Seat,title:string,origin?:Origin):Step<"logSkill">{
    if(origin!==undefined){
      name(origin.versionKey);name(origin.skillId);name(origin.branchId);
      if(Object.keys(origin).length!==4||!(/^(printed|derived|sk-[0-9]+)$/.test(name(origin.sourceId))))
        throw Error("Invalid announcement origin");
    }
    return {kind:"logSkill",actor:nat(actor),name:name(title),...(origin?{origin:{...origin}}:{})};
  },
  mark(key:Key,id:number):{kind:"mark";key:Key}{
    if(nat(id)!==key.id)throw Error("Foreign rule mark");
    return {kind:"mark",key:{owner:nat(key.owner),id}};
  },
  signal(key:Key,event:Signal,label:string):{kind:"signal";event:Signal}{
    nat(key.id);nat(event.amount);
    if(event.target!==null)nat(event.target);
    if(event.card!==null)nat(event.card);
    if(typeof event.name!=="string"||typeof event.family!=="string")throw Error("Invalid signal");
    return {kind:"signal",event:{point:`signal/${name(label)}`,actor:nat(key.owner),
      target:event.target,name:event.name,family:event.family,amount:event.amount,card:event.card}};
  },
});

export type AtomicName=keyof typeof atom;
export type AtomicIntent={
  [K in AtomicName]:readonly [K,...Parameters<typeof atom[K]>]
}[AtomicName];
export type AtomicResult=ReturnType<typeof atom[AtomicName]>;
export type AtomicStep=Exclude<AtomicResult,{kind:"mark"|"signal"}>;

// Single-card discard uses the selected owner's debit contract. Claim
// requires the material to remain in processing. A judgement additionally
// needs the current judgement event, checked in lowerOperation.
const operations={
  draw:"draw",heal:"heal",duel:"duel",turnOver:"turnOver",damage:"damage",loseHp:"loseHp",loseMaxHp:"loseMaxHp",
  extraTurn:"extraTurn",discard:"payCards",claim:"claim",gift:"giftCards",store:"store",take:"take",flag:"usageFlag",
  announce:"announce",mark:"mark",signal:"signal",
} as const satisfies Record<AtomicName,Capability["operation"]>;
const registry=new Map(atomicCapabilities.map(c=>[c.operation,c]));
export function registeredContract(operation:Capability["operation"]):Capability{
  const contract=registry.get(operation);
  if(!contract)throw Error("Missing atomic contract");
  return contract;
}
export function atomicContract(command:AtomicName):Capability{
  return registeredContract(operations[command]);
}
