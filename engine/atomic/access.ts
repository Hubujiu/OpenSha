import type {CardId,Seat} from "../cards.ts";
import type {Game,Player} from "../model.ts";

type Board=Pick<Game,"players"|"resolving"|"discardPile"|"scenario">;
export type Access=readonly ["address"|"recipient",Seat]
  |readonly ["discard"|"claim"|"recover",Seat,CardId];
export type Verdict="commit"|"expired"|"invalid";

// Same physical sources accepted by detach. A failed debit must be detected
// before detach can emit a loss event or queue an equipment reaction.
function owns(p:Player,id:CardId){
  return p.hand.includes(id)||p.storage.includes(id)||!!p.fields?.includes(id)||
    p.delays.some(d=>d.card===id)||Object.values(p.equipment).includes(id);
}

// Recheck mutable facts at execution, after any intervening windows. A dying
// player can still be healed. Losing a race for a card in processing is an
// ordinary expiry, whereas paying a foreign or already spent card is invalid.
export function authorizeAtom(g:Board,...access:Access):Verdict{
  const [kind,seat]=access;
  if((kind!=="address"&&kind!=="recipient"&&kind!=="discard"&&kind!=="claim"&&kind!=="recover")||
      access.length!==(kind==="address"||kind==="recipient"?2:3)||
      !Number.isSafeInteger(seat)||seat<0)return "invalid";
  const p=g.players[seat];
  if(!p||p.seat!==seat)return "invalid";
  if(kind==="address")return "commit";
  if(kind==="discard"||kind==="claim"||kind==="recover"){
    const card=access[2];
    if(!Number.isSafeInteger(card)||card<0||card>=g.scenario.cards.length)return "invalid";
    if(kind==="discard")return p.life!=="dead"&&owns(p,card)?"commit":"invalid";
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
