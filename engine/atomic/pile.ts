import type {CardId,Seat,Slot} from "../cards.ts";
import type {Game,Judge} from "../model.ts";
import {catalog} from "../generated.ts";
import {deck,move,processCard,receive,table} from "../movement.ts";
import {stackGroup} from "../skill-dsl/stocks.ts";
import {detach,emit,randomIndex,remove,takeBottom,takeTop} from "../zones.ts";
import {permitted} from "./access.ts";
import {registeredContract} from "./commands.ts";
import {checkJudgment,revealJudgment} from "./judgment-ledger.ts";
import {checkPrice} from "./materials.ts";

export type Reservation=
  |readonly ["top",count:number]
  |readonly ["bottom",count:number]
  |readonly ["reveal",count:number,actor:Seat]
  |readonly ["market"]
  |readonly ["judge",judge:Judge];
const reservationSizes={top:2,bottom:2,reveal:3,market:1,judge:2} as const satisfies
  {[K in Reservation[0]]:Extract<Reservation,readonly [K,...unknown[]]>["length"]};

// Hold the entire group out of the discard pile, even when an intervening
// draw must refill. A paid judgment binds its receipt after the refill but
// before the transfer. Market aliases must exist when movement hooks run.
export function reservePile(g:Game,...order:Reservation):CardId[]{
  if(!Object.hasOwn(reservationSizes,order[0])||order.length!==reservationSizes[order[0]])
    throw Error("Invalid pile reservation");
  const count=order[0]==="market"||order[0]==="judge"?1:order[1];
  if(!Number.isSafeInteger(count)||count<0)throw Error("Invalid pile count");
  if(order[0]==="reveal")permitted(g,"address",order[2]);
  if(order[0]==="judge"){
    registeredContract("judge");
    permitted(g,"address",order[1].actor);
    checkJudgment(g,order[1]);
  }
  const cards:CardId[]=[],bottom=order[0]==="bottom";
  for(let i=0;i<count;i++){
    const card=bottom?takeBottom(g):takeTop(g);
    if(order[0]==="judge")revealJudgment(g,order[1],card);
    if(card===null)break;
    if(order[0]==="market")g.market.push(card);
    processCard(g,card,deck,bottom);
    cards.push(card);
    if(order[0]==="reveal")emit(g,{type:"reveal",actor:order[2],card});
  }
  return cards;
}

export type Placement=
  |readonly ["arrangeTop",top:readonly CardId[],bottom:readonly CardId[]]
  |readonly ["returnUse",top:readonly CardId[]]
  |readonly ["returnHand",owner:Seat,card:CardId];
const placementSizes={arrangeTop:3,returnUse:2,returnHand:3} as const satisfies
  {[K in Placement[0]]:Extract<Placement,readonly [K,...unknown[]]>["length"]};

// Top is selected next-draw first. The first bottom choice sits nearest
// the old pile. An expired after-use choice cannot earn a replacement draw.
export function placePile(g:Game,...order:Placement){
  if(!Object.hasOwn(placementSizes,order[0])||order.length!==placementSizes[order[0]])
    throw Error("Invalid pile placement");
  if(order[0]==="returnHand"){
    const [,owner,id]=order;
    checkPrice(g,owner,[id],"hand");
    move(g,id,detach(g,g.players[owner],id),table);
    move(g,id,table,deck);
    g.drawPile.push(id);
    return true;
  }
  if(order[0]==="arrangeTop")registeredContract("arrangeTop");
  const top=order[1],bottom=order[0]==="arrangeTop"?order[2]:[];
  if(!Array.isArray(top)||!Array.isArray(bottom))throw Error("Invalid pile selection");
  const cards=[...top].reverse().concat(bottom);
  if(new Set(cards).size!==cards.length)throw Error("Repeated pile selection");
  if(cards.some(id=>!g.resolving.includes(id)||g.market.includes(id))){
    if(order[0]==="returnUse")return false;
    throw Error("Expired pile selection");
  }
  const turns=top.length;
  for(const [i,id] of cards.entries()){
    remove(g.resolving,id);
    move(g,id,table,deck,i>=turns);
    if(i>=turns)g.drawPile.unshift(id);
    else g.drawPile.push(id);
  }
  return true;
}

export type Search=
  |readonly ["group",group:number]
  |readonly ["rank",rank:number]
  |readonly ["slot",slot:Slot];
const searchSizes={group:2,rank:2,slot:2} as const satisfies
  {[K in Search[0]]:Extract<Search,readonly [K,...unknown[]]>["length"]};
const slots={weapon:true,armor:true,offensive:true,defensive:true,treasure:true} satisfies Record<Slot,true>;

// The stock ledger uses the stable canonical family group. Rank and
// equipment-slot queries examine the physical cards of the actual scenario.
function sampleStock(g:Game,query:Search){
  registeredContract("sampleStock");
  if(!Object.hasOwn(searchSizes,query[0])||query.length!==searchSizes[query[0]]||
    query[0]==="group"&&![0,1,3].includes(query[1])||
    query[0]==="rank"&&(!Number.isSafeInteger(query[1])||query[1]<1)||
    query[0]==="slot"&&(typeof query[1]!=="string"||!Object.hasOwn(slots,query[1])))
    throw Error("Invalid stock query");
  const pool=g.drawPile.filter(id=>{
    if(query[0]==="group")return stackGroup(catalog[id][1])===query[1];
    const {effect,rank}=g.scenario.cards[id];
    if(query[0]==="rank")return rank===query[1];
    return effect.kind==="equipment"&&effect.slot===query[1];
  });
  return pool.length?pool[randomIndex(g,pool.length)]:undefined;
}
function restoreSkipped(g:Game,cards:readonly CardId[]){
  registeredContract("restoreSkipped");
  for(const id of cards){
    move(g,id,table,deck);
    g.drawPile.push(id);
  }
}
function extractStock(g:Game,owner:Seat,id:CardId){
  registeredContract("extractStock");
  const index=g.drawPile.indexOf(id);
  if(index<0)throw Error("Expired pile extraction");
  const skipped=g.drawPile.splice(index+1);
  for(let i=skipped.length-1;i>=0;i--)move(g,skipped[i],deck,table);
  if(g.drawPile.pop()!==id)throw Error("Invalid pile extraction");
  move(g,id,deck,table);
  restoreSkipped(g,skipped);
  receive(g,g.players[owner],id,table);
}

// Unlike an ordinary draw a search never refills. The skipped cards are
// restored before the recipient's gain notification, without public reveals.
export function gainMatching(g:Game,owner:Seat,...query:Search){
  if(!permitted(g,"recipient",owner))return;
  const id=sampleStock(g,query);
  if(id!==undefined)extractStock(g,owner,id);
  return id;
}
