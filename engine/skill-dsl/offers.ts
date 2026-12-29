import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import {fixedAmount,paidAmount} from "./quantities.ts";
import type {PaidCards,Quantity} from "./quantities.ts";

export type OfferGuard="replyAttack"|"higherHp"|"canDuel"|"noReply"|"hasDodge"|"always";
export type OfferOp=
  | readonly ["announce",string]
  | readonly ["draw","source"|"target"|"each",number|"priceCount"]
  | readonly ["damage"|"heal",number]
  | readonly ["virtual","杀"|"决斗"]
  | readonly ["turnOver"|"discardViewed"|"distanceOne"];
export type OfferCase=readonly [OfferGuard,...OfferOp[]];
export type Offer=Readonly<{
  id:number;versionKey:string;key:string;title:string;
  when:"action"|"afterDamage"|"otherEnd"|"ownerEnd";limit:"phase"|"free"|"window";
  spend:"handSet"|"attack"|"show"|"basic"|"hp"|"none";
  target:"other"|"rangeOwned"|"source"|"active"|"otherHand"|"woundedSet";
  response:"otherFamily"|"forceOwned"|"equipment"|"inspect"|"none";
  caption:string;alternative:string;cases:readonly OfferCase[];
}>;
type OfferSourceOp=Exclude<OfferOp,readonly ["draw"|"damage"|"heal",...unknown[]]>
  | readonly ["draw","source"|"target"|"each","priceCount"|Quantity<PaidCards>]
  | readonly ["damage"|"heal",Quantity];
export type OfferSource=Omit<Offer,"cases">&Readonly<{cases:readonly (readonly [OfferGuard,...OfferSourceOp[]])[]}>;

function ok(value:unknown):asserts value {if(!value)invalid("offer program");}
function checkCases(p:Record<string,unknown>){
  const cases=list(p.cases,6),guards=new Set<string>();
  ok(cases.length);
  for(const [i,raw] of cases.entries()){
    const [check,...instructions]=list(raw,9);
    const guard=text(check);
    ok(!guards.has(guard)&&(guard==="always")===(i===cases.length-1));
    guards.add(guard);
    switch(guard){
      case "always":break;
      case "noReply":ok(["otherFamily","equipment"].includes(text(p.response)));break;
      case "hasDodge":ok(p.response==="inspect");break;
      case "replyAttack":case "higherHp":case "canDuel":ok(p.response==="forceOwned");break;
      default:invalid("offer condition");
    }
    const seen=new Set<string>();
    for(const rawOp of instructions){
      const op=list(rawOp,3),name=text(op[0]);
      ok(!seen.has(name));seen.add(name);
      switch(name){
        case "announce":ok(op.length===2&&/^[a-z][a-zA-Z0-9_-]*$/.test(text(op[1],32)));break;
        case "draw":
          ok(op.length===3&&["source","target","each"].includes(text(op[1]))&&
            (op[1]==="each")===(p.target==="woundedSet"));
          op[2]=paidAmount(op[2],p.spend==="handSet"?"variable":undefined,"priceCount",8);
          break;
        case "heal":case "damage":ok(op.length===2&&p.target!=="woundedSet");op[1]=fixedAmount(op[1],8);break;
        case "distanceOne":ok(op.length===1&&guard==="hasDodge");break;
        case "discardViewed":ok(op.length===1&&p.response==="inspect"&&guard==="always");break;
        case "turnOver":ok(op.length===1&&p.target==="other"&&guard==="noReply");break;
        case "virtual":ok(op.length===2&&((guard==="hasDodge"&&op[1]==="杀")||
          (guard==="canDuel"&&p.spend==="attack"&&op[1]==="决斗"))&&rawOp===instructions.at(-1));break;
        default:invalid("offer operation");
      }
    }
    ok(seen.has("announce"));
    if(p.target==="woundedSet")ok(seen.has("draw")&&seen.size===2);
    if(p.response==="inspect"){
      ok(guard==="hasDodge"?seen.has("virtual")&&seen.has("distanceOne")&&
        list(instructions[0],3)[0]==="distanceOne":seen.has("discardViewed"));
    }
    if(p.spend==="attack")ok(seen.has("virtual")===(guard==="canDuel"));
    if(p.response==="equipment"){
      // The physical-cost receipt records a single draw or a single damage proposal.
      const op=list(instructions[1],3);
      ok(instructions.length===2&&list(instructions[0],2)[0]==="announce"&&
        (guard==="noReply"?op[0]==="damage"&&op[1]===1:op[0]==="draw"&&op[1]==="source"&&op[2]===1));
    }
  }
  ok(guards.has("noReply")===(p.response==="otherFamily"||p.response==="equipment"));
  ok(guards.has("hasDodge")===(p.response==="inspect"));
  if(p.spend==="attack")ok(guards.has("canDuel"));
}
export function compileOffers(input:unknown):readonly Offer[]{
  plainData(input);
  // Lower only a private copy. Source tuples retain their original references.
  const plans:unknown[]=JSON.parse(JSON.stringify(list(input,256)));
  const ids=new Set<number>(),keys=new Set<string>(),routes=new Set<string>();
  for(const row of plans){
    const p=object(row,"alternative caption cases id key limit response spend target title versionKey when");
    const id=integer(p.id,900001,999999),k=text(p.key),v=text(p.versionKey);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&k.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(k.slice(v.length+1)));
    ok(!ids.has(id)&&!keys.has(k));ids.add(id);keys.add(k);text(p.title,32);text(p.caption,48);
    ok(typeof p.alternative==="string"&&p.alternative.length<=48);
    if(p.when==="action")ok((p.limit==="phase"||p.limit==="free")&&(
      p.spend==="attack"&&p.target==="rangeOwned"&&p.response==="forceOwned"||
      p.spend==="hp"&&p.target==="otherHand"&&p.response==="inspect"||
      p.spend==="handSet"&&p.target==="other"&&p.response==="otherFamily"));
    else{
      const route=text(p.when)+"/"+v;
      ok(p.limit==="window"&&!routes.has(route));routes.add(route);
      ok(p.when==="otherEnd"&&p.target==="active"&&p.spend==="basic"&&p.response==="equipment"||
        p.when==="ownerEnd"&&p.target==="woundedSet"&&p.spend==="none"&&p.response==="none"||
        p.when==="afterDamage"&&p.target==="source"&&p.spend==="show"&&p.response==="otherFamily");
    }
    ok(!!p.alternative===(p.response==="equipment"||p.response==="otherFamily"));
    checkCases(p);
  }
  return freezeData(plans as Offer[]);
}

export function offerOperations(a:Offer){
  const out=new Set(["ask","selectTargets","confirmAction"]);
  if(a.limit==="phase")out.add("usageFlag");
  if(a.spend==="hp")out.add("loseHp");
  else if(a.spend!=="none"){
    out.add("selectCards");out.add(a.spend==="show"?"revealCard":"payCards");
  }
  if(a.target==="woundedSet")out.add("seatOrder");
  if(a.response==="otherFamily")out.add("otherFamily");
  if(a.response==="inspect")out.add("inspectHand");
  if(a.response==="equipment")out.add("equipmentReply");
  if(a.response==="forceOwned")out.add("forceOwned");
  for(const [guard,...ops] of a.cases){
    if(guard!=="always")out.add(guard==="higherHp"?"postPriceHigher":guard);
    for(const op of ops)out.add(op[0]==="virtual"?"virtualUse":op[0]==="turnOver"?"turnTarget":op[0]);
  }
  return [...out].sort();
}
