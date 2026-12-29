import {blindHand} from "./sampling.ts";
import type {CardId,Seat} from "../cards.ts";
import type {Game} from "../model.ts";
import {discard,hand,move,processCard,receive,table} from "../movement.ts";
import {detach,offTurnLoss,remove,settle} from "../zones.ts";
import {dispatch} from "../triggers.ts";
import {permitted} from "./access.ts";
import {registeredContract} from "./commands.ts";

// Private selections and gifts have distinct source and notice rules.
// A sampled hand id cannot serve as a public equipment or delay choice.
export type Delivery=
  |readonly ["handCards",cards:readonly CardId[]]
  |readonly ["allHand"]
  |readonly ["swapHands"]
  |readonly ["moveCard",card:CardId]
  |readonly ["giftCards",cards:readonly CardId[],notice:"each"|"batch"]
  |readonly ["boardChoice",card:CardId|null];
const deliverySizes={handCards:2,allHand:1,swapHands:1,moveCard:2,giftCards:3,boardChoice:2} as const satisfies
  {[K in Delivery[0]]:Extract<Delivery,readonly [K,...unknown[]]>["length"]};

export function deliverOwned(g:Game,from:Seat,to:Seat,...order:Delivery){
  const [kind]=order;
  if(!Object.hasOwn(deliverySizes,kind)||order.length!==deliverySizes[kind]||kind!=="swapHands"&&from===to)
    throw Error("Invalid transfer authority");
  permitted(g,"address",from);
  permitted(g,"address",to);
  const p=g.players[from],q=g.players[to];
  if(kind==="swapHands"){
    if(p===q||p.life!=="alive"||q.life!=="alive")return false;
    const left=p.hand,right=q.hand;
    checkPrice(g,from,left,"hand");
    checkPrice(g,to,right,"hand");
    if(left.some(id=>right.includes(id)))throw Error("Overlapping exchange");
    // No transient empty hand. Publish only after both new hands exist.
    for(const id of left)move(g,id,hand(from),hand(to));
    for(const id of right)move(g,id,hand(to),hand(from));
    p.hand=right;
    q.hand=left;
    for(const [owner,given] of [[q,right],[p,left]] as const){
      const actor=owner.seat;
      if(owner.hand.length)dispatch(g,{point:"获得牌后",actor,amount:owner.hand.length});
      if(given.length){
        offTurnLoss(g,owner);
        dispatch(g,{point:"失去牌后",actor,amount:given.length});
        if(!owner.hand.length)dispatch(g,{point:"失去最后手牌后",actor});
      }
    }
    return true;
  }
  let cards:readonly CardId[];
  if(kind==="boardChoice"){
    const card=order[1];
    // This private matrix has already authorized its choice. It has no
    // public take event and no new rule query after the sealed ballot.
    if(q.life==="dead"||!permitted(g,"take",to,from,card,true))throw Error("Expired board choice");
    cards=[card??blindHand(g,from)];
  }else{
    if(kind==="giftCards"||kind==="moveCard")registeredContract(kind);
    cards=kind==="allHand"?p.hand.slice():kind==="moveCard"?[order[1]]:order[1];
    if(kind==="giftCards"&&order[2]!=="each"&&order[2]!=="batch")throw Error("Invalid gift notice");
    if(kind==="handCards"||kind==="allHand"){
      if(!Array.isArray(cards)||!cards.every(id=>p.hand.includes(id)))throw Error("Invalid hand source");
      if(!cards.length)return true;
    }
    if(!permitted(g,"gift",from,to,cards)){
      if(kind==="giftCards")return false;
      throw Error("Expired transfer");
    }
  }
  const batch=kind==="giftCards"&&order[2]==="batch";
  // A full hand is one loss. Separately inspected cards can each cause
  // an off-turn loss. The recipient's notice grouping is independent.
  const together=kind==="allHand"||kind==="giftCards";
  for(const [index,card] of cards.slice().entries())
    receive(g,q,card,detach(g,p,card,!together||index===0),!batch);
  if(batch)dispatch(g,{point:"获得牌后",actor:to,amount:cards.length});
  return true;
}

type Source="hand"|"owned"|"retrial"|"material";

// Preflight the entire ordered set before any loss notification can run.
// Detaching a treasure spends its remaining cargo immediately. A later
// charge cannot consume the same cargo again.
export function checkPrice(g:Game,owner:Seat,cards:readonly CardId[],scope:Source,reserved=false){
  permitted(g,"address",owner);
  const p=g.players[owner];
  if(!["hand","owned","retrial","material"].includes(scope)||!Array.isArray(cards)||new Set(cards).size!==cards.length)
    throw Error("Invalid material set");
  let released=false;
  for(const id of cards){
    permitted(g,"material",owner,id);
    if(g.resolving.includes(id)!==reserved||released&&p.storage.includes(id))throw Error("Stale material set");
    // The training retrial ballot may explicitly bind a stored card.
    if(scope!=="material"&&!p.hand.includes(id)){
      const equipped=Object.values(p.equipment).includes(id);
      const trial=scope==="retrial"&&g.scenario.training&&p.storage.includes(id);
      if(scope==="hand"||!equipped&&!trial)throw Error("Invalid material source");
    }
    if(p.equipment.treasure===id)released=true;
  }
}

// Announce every physical material before target and use hooks observe the
// play. Actual loss remains at the original payment point after those hooks.
export function reserveUse(g:Game,payer:Seat,cards:readonly CardId[]){
  checkPrice(g,payer,cards,"material");
  const reserved=Object.freeze({payer,cards:Object.freeze(cards.slice()),start:g.resolving.length});
  g.resolving.push(...reserved.cards);
  return reserved;
}

export function payReservedUse(g:Game,r:ReturnType<typeof reserveUse>){
  const {payer,cards,start}=r;
  if(!Number.isSafeInteger(start)||start<0||!cards.every((id,i)=>g.resolving[start+i]===id))
    throw Error("Lost material reservation");
  checkPrice(g,payer,cards,"material",true);
  for(const [i,id] of cards.entries())move(g,id,detach(g,g.players[payer],id,i===0),table);
}

export type Processing=
  |readonly ["response",cards:readonly CardId[]]
  |readonly ["commitHand",card:CardId]
  |readonly ["compareRanks",card:CardId,target:Seat,other:CardId];
const processingSizes={response:2,commitHand:2,compareRanks:4} as const satisfies
  {[K in Processing[0]]:Extract<Processing,readonly [K,...unknown[]]>["length"]};

export function enterProcessing(g:Game,owner:Seat,...order:Processing){
  if(!Object.hasOwn(processingSizes,order[0])||processingSizes[order[0]]!==order.length)
    throw Error("Invalid processing authority");
  const cards=order[0]==="response"?order[1]:[order[1]];
  checkPrice(g,owner,cards,order[0]==="response"?"material":"hand");
  if(order[0]==="compareRanks"){
    registeredContract(order[0]);
    if(order[2]===owner||order[3]===order[1])throw Error("Invalid comparison price");
    checkPrice(g,order[2],[order[3]],"hand");
  }
  for(const [index,id] of cards.slice().entries())
    processCard(g,id,detach(g,g.players[owner],id,index===0));
  if(order[0]==="compareRanks"){
    const [,,,other]=order;
    processCard(g,other,detach(g,g.players[order[2]],other));
  }
}

export type Settlement=
  |readonly ["release",cards:readonly CardId[]]
  |readonly ["spend",cards:readonly CardId[]]
  |readonly ["scheduled",card:CardId]
  |readonly ["terminal"];
const settlementSizes={release:2,spend:2,scheduled:2,terminal:1} as const satisfies
  {[K in Settlement[0]]:Extract<Settlement,readonly [K,...unknown[]]>["length"]};

// Mandatory payment must still be funded as a whole. Deferred cleanup
// skips cards won by another claimant. Terminal cleanup consumes the
// processing zone in place before clearing all outstanding market aliases.
export function finishProcessing(g:Game,...order:Settlement){
  if(!Object.hasOwn(settlementSizes,order[0])||order.length!==settlementSizes[order[0]])
    throw Error("Invalid processing settlement");
  if(order[0]==="terminal"){
    if(g.result===null)throw Error("Premature terminal settlement");
    for(const id of g.resolving)discard(g,id,table);
    g.resolving=[];
    g.market=[];
    return;
  }
  const cards=order[0]==="scheduled"?[order[1]]:order[1];
  if(!Array.isArray(cards)||new Set(cards).size!==cards.length||
    cards.some(id=>!Number.isSafeInteger(id)||id<0||id>=g.scenario.cards.length))
    throw Error("Invalid settlement price");
  if(order[0]!=="scheduled"&&cards.some(id=>g.market.includes(id)))throw Error("Unscheduled market settlement");
  if(order[0]==="spend"&&cards.some(id=>!g.resolving.includes(id)))
    throw Error("Expired settlement price");
  for(const card of cards.slice()){
    settle(g,card);
    if(order[0]==="scheduled"&&g.market.includes(card))remove(g.market,card);
  }
}
