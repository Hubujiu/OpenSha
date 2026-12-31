import type {CardId,Seat} from "../cards.ts";
import type {Game} from "../model.ts";
import {listens,snapshot} from "../ruleset/core.ts";
import {canTake,decide} from "../ruleset/permissions.ts";
import {randomIndex} from "../zones.ts";
import {permitted} from "./access.ts";
import {registeredContract} from "./commands.ts";

type Sample=
  |readonly ["sampleHand"]
  |readonly ["blindHand"]
  |readonly ["sampleOwned"]
  |readonly ["obtainable",actor:Seat]
  |readonly ["discardRandom"];
const sampleSizes={sampleHand:1,blindHand:1,sampleOwned:1,obtainable:2,discardRandom:1} as const satisfies
  {[K in Sample[0]]:Extract<Sample,readonly [K,...unknown[]]>["length"]};

function valid(g:Game,cards:readonly CardId[]){
  if(new Set(cards).size!==cards.length||cards.some(id=>!Number.isSafeInteger(id)||id<0||id>=g.scenario.cards.length))
    throw Error("Invalid sample pool");
}

// Eligibility for the hand is queried once as a whole. Never pass the
// private face to @canGain, even when selecting from several zones.
export function obtainable(g:Game,actor:Seat,owner:Seat):CardId[]{
  permitted(g,"address",actor);
  const p=g.players[owner];
  if(actor===owner||p?.life!=="alive")return [];
  permitted(g,"address",owner);
  const equipment=Object.values(p.equipment);
  valid(g,[...p.hand,...equipment]);
  const cards=p.hand.length&&canTake(g,actor,owner,true,null)?p.hand:[];
  return [...cards,...equipment.filter(id=>canTake(g,actor,owner,true,id))];
}

function candidates(g:Game,owner:Seat,order:Sample):readonly CardId[]{
  const [kind]=order;
  if(!Object.hasOwn(sampleSizes,kind)||sampleSizes[kind]!==order.length)throw Error("Invalid sample order");
  registeredContract(kind==="obtainable"?"sampleOwned":kind);
  if(kind==="obtainable")return obtainable(g,order[1],owner);
  if(!permitted(g,"recipient",owner))return [];
  const p=g.players[owner];
  if(kind==="sampleHand"||kind==="blindHand"){
    valid(g,p.hand);
    return p.hand;
  }
  const pool=[...p.hand,...Object.values(p.equipment)];
  valid(g,pool);
  if(kind==="sampleOwned")return pool;
  const book=g.rules.rules;
  if(!listens(book,"@discardable"))return pool;
  const view=snapshot(g);
  return pool.filter(id=>decide(book,view,"@discardable",owner,null,g.scenario.cards[id],1,0,1));
}

// A blind singleton still consumes one random step. An empty pool consumes
// none. Sampling never emits a public notice or moves a physical card.
function drawIndex(g:Game,pool:readonly CardId[]){
  return pool.length?pool[randomIndex(g,pool.length)]:undefined;
}

export function sampleCard(g:Game,owner:Seat,...order:Sample){
  return drawIndex(g,candidates(g,owner,order));
}

export function blindHand(g:Game,owner:Seat){
  const card=sampleCard(g,owner,"blindHand");
  if(card===undefined)throw Error("Expired blind hand");
  return card;
}

export const areas=["手牌区","装备区","判定区"] as const;
type Area=typeof areas[number];

// This host priority applies only to public taking. null means the hand
// will be sampled later by applyTake, after mutable access is rechecked.
function available(g:Game,actor:Seat,owner:Seat,first:Area):CardId[]|null{
  if(!areas.includes(first)||actor===owner)throw Error("Invalid zone priority");
  if(!permitted(g,"recipient",actor)||!permitted(g,"recipient",owner))return [];
  const p=g.players[owner];
  if(g.players[actor].life!=="alive"||p.life!=="alive")return [];
  for(const zone of [first,...areas.filter(z=>z!==first)]){
    if(zone==="手牌区"){
      if(p.hand.length&&canTake(g,actor,owner,true,null))return null;
    }else{
      const cards=zone==="装备区"?Object.values(p.equipment):p.delays.map(d=>d.card);
      valid(g,cards);
      const allowed=cards.filter(id=>canTake(g,actor,owner,true,id));
      if(allowed.length)return allowed;
    }
  }
  return [];
}

export function hasArea(g:Game,actor:Seat,owner:Seat,first:Area){
  const pool=available(g,actor,owner,first);
  return pool===null||pool.length>0;
}

export function sampleArea(g:Game,actor:Seat,owner:Seat,first:Area){
  registeredContract("take");
  const pool=available(g,actor,owner,first);
  return pool===null?null:pool.length===1?pool[0]:drawIndex(g,pool);
}
