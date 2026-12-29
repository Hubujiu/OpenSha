import type {CardId,Seat} from "../cards.ts";
import type {Game,Player} from "../model.ts";

type Board=Pick<Game,"players"|"resolving"|"discardPile"|"scenario">;
export type Access=readonly ["address"|"recipient",Seat]
  |readonly ["discard"|"material"|"delay"|"claim"|"recover",Seat,CardId]
  |readonly ["gift",actor:Seat,target:Seat,cards:readonly CardId[]]
  |readonly ["take",actor:Seat,target:Seat,card:CardId|null,obtain:boolean];
export type Verdict="commit"|"expired"|"invalid";

// Same physical sources accepted by detach. A failed debit must be detected
// before detach can emit a loss event or queue an equipment reaction.
function owns(p:Player,id:CardId){
  return p.hand.includes(id)||p.storage.includes(id)||!!p.fields?.includes(id)||
    p.delays.some(d=>d.card===id)||Object.values(p.equipment).includes(id);
}

const sizes={address:2,recipient:2,discard:3,material:3,delay:3,claim:3,recover:3,gift:4,take:5} as const satisfies Record<Access[0],Access["length"]>;
function address(g:Board,seat:Seat){
  return Number.isSafeInteger(seat)&&seat>=0&&g.players[seat]?.seat===seat;
}
function physical(g:Board,card:CardId){
  return Number.isSafeInteger(card)&&card>=0&&card<g.scenario.cards.length;
}

// Recheck mutable facts at execution, after any intervening windows. A dying
// player can still be healed. Losing a race for a card in processing is an
// ordinary expiry, whereas paying a foreign or already spent card is invalid.
export function authorizeAtom(g:Board,...access:Access):Verdict{
  const [kind,seat]=access;
  if(!Object.hasOwn(sizes,kind)||access.length!==sizes[kind]||!address(g,seat))return "invalid";
  const p=g.players[seat];
  if(kind==="address")return "commit";
  if(kind==="gift"){
    const [,,target,cards]=access;
    if(!address(g,target)||target===seat||!Array.isArray(cards)||!cards.length||
        new Set(cards).size!==cards.length||!cards.every(card=>physical(g,card)))return "invalid";
    if(p.life==="dead"||g.players[target].life==="dead")return "expired";
    const pool=new Set([...p.hand,...Object.values(p.equipment)]);
    return cards.every(card=>pool.has(card))?"commit":"invalid";
  }
  if(kind==="take"){
    const [,,target,card,obtain]=access;
    if(!address(g,target)||typeof obtain!=="boolean"||(obtain&&target===seat&&card===null)||
        (card!==null&&!physical(g,card)))return "invalid";
    const source=g.players[target];
    if(source.life==="dead")return "expired";
    // A hand is addressed as a whole. Never accept an explicit hidden id.
    const available=card===null?source.hand.length>0:
      Object.values(source.equipment).includes(card)||source.delays.some(d=>d.card===card);
    return available?"commit":"expired";
  }
  if(kind==="discard"||kind==="material"||kind==="delay"||kind==="claim"||kind==="recover"){
    const card=access[2];
    if(!physical(g,card))return "invalid";
    if(kind==="delay")return p.life==="alive"&&p.delays.some(d=>d.card===card)?"commit":"invalid";
    if(kind==="discard"||kind==="material")
      return p.life!=="dead"&&owns(p,card)&&!(kind==="material"&&p.delays.some(d=>d.card===card))
        ?"commit":"invalid";
    const available=kind==="claim"?g.resolving:g.discardPile;
    if(!available.includes(card))return "expired";
  }
  return p.life==="dead"?"expired":"commit";
}

export function permitted(g:Board,...access:Access){
  const verdict=authorizeAtom(g,...access);
  if(verdict==="invalid")throw Error("Invalid atomic authority: "+access.join("/"));
  return verdict==="commit";
}
