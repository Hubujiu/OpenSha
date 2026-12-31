import type {CardId,Seat,Slot} from "../cards.ts";
import type {Game,Player} from "../model.ts";
import type {AtomicStep} from "./commands.ts";
import {delay,discard,gear,move,processCard,stored,table} from "../movement.ts";
import {detach,equip,releaseTreasure,remove} from "../zones.ts";
import {dispatch} from "../triggers.ts";
import {permitted} from "./access.ts";
import {checkPrice} from "./materials.ts";

type Delay=Player["delays"][number];

function live(g:Game,seat:Seat){
  if(!permitted(g,"recipient",seat))throw Error("Expired board seat");
  return g.players[seat];
}

// A delayed trick paid on its original use has already left the payer.
// Moving it to another seat retains its original source and virtual face.
export function placeDelay(g:Game,seat:Seat,d:Delay){
  const {card,source,as}=d;
  permitted(g,"address",source);
  if(!permitted(g,"claim",seat,card))throw Error("Expired delayed card");
  remove(g.resolving,card);
  move(g,card,table,delay(seat));
  g.players[seat].delays.push(d);
  dispatch(g,{point:"置入判定区后",actor:seat,target:source,card,as});
}

// A scheduled judgment can expire while a prior effect is resolving.
// The normal judgment does not publish a separate loss window.
export function openDelay(g:Game,seat:Seat,card:CardId){
  permitted(g,"address",seat);
  const p=g.players[seat],index=p.delays.findIndex(d=>d.card===card);
  if(p.life!=="alive"||index<0)return;
  permitted(g,"delay",seat,card);
  const [entry]=p.delays.splice(index,1);
  processCard(g,card,delay(seat));
  return entry;
}

function cargo(g:Game,p:Player,t:Player){
  for(const id of p.storage)move(g,id,stored(p.seat),stored(t.seat));
  t.storage=p.storage;
  p.storage=[];
}

// Relocation causes a loss before deployment. For an intact treasure the
// cargo moves first, so detach cannot discard it when removing the slot.
export function moveBoardCard(g:Game,from:Seat,to:Seat,card:CardId){
  const p=live(g,from),t=live(g,to);
  if(p===t||p.life!=="alive"||t.life!=="alive")throw Error("Invalid board relocation");
  const d=p.delays.find(x=>x.card===card);
  if(d){
    permitted(g,"address",d.source);
    permitted(g,"delay",from,card);
    processCard(g,card,detach(g,p,card));
    placeDelay(g,to,d);
    return;
  }
  const e=g.scenario.cards[card]?.effect;
  if(e?.kind!=="equipment"||p.equipment[e.slot]!==card||t.disabled?.includes(e.slot)||
     t.equipment[e.slot]!=null||e.slot==="treasure"&&t.storage.length)
    throw Error("Invalid equipment relocation");
  if(e.slot==="treasure")cargo(g,p,t);
  move(g,card,detach(g,p,card),gear(to));
  t.equipment[e.slot]=card;
  dispatch(g,{point:"装备后",actor:to,card});
}

// The card is stored first. An optional transfer carries the entire cargo
// and releases the owner's equipment limit without discarding the cargo.
export function applyStore(g:Game,e:Extract<AtomicStep,{kind:"store"}>){
  const {actor,target,card}=e,p=live(g,actor),t=live(g,target);
  checkPrice(g,actor,[card],"hand");
  const id=p.equipment.treasure;
  const gearCard=id===undefined?undefined:g.scenario.cards[id]?.effect;
  if(id===undefined||gearCard?.kind!=="equipment"||gearCard.slot!=="treasure"||
      p!==t&&(t.equipment.treasure!=null||t.storage.length||t.disabled?.includes("treasure")))
    throw Error("Invalid treasure payment");
  move(g,card,detach(g,p,card),stored(actor));
  p.storage.push(card);
  if(p!==t){
    move(g,id,gear(actor),gear(target));
    cargo(g,p,t);
    t.equipment.treasure=id;
    releaseTreasure(g,p);
  }
}

export function consumeArmor(g:Game,seat:Seat,card:CardId){
  const p=live(g,seat),e=g.scenario.cards[card]?.effect;
  if(p.equipment.armor!==card||e?.kind!=="equipment"||e.slot!=="armor"||!e.consumable)
    throw Error("Invalid armor consumption");
  delete p.equipment.armor;
  discard(g,card,gear(seat));
}

// A granted installation needs an empty slot. A normal use may replace an
// existing item, but only after validating the incoming processing card.
export function installEquipment(g:Game,seat:Seat,card:CardId,slot:Slot,mode:"use"|"grant"){
  const p=live(g,seat),effect=g.scenario.cards[card]?.effect;
  if((mode!=="use"&&mode!=="grant")||effect?.kind!=="equipment"||effect.slot!==slot||
     p.disabled?.includes(slot)||!permitted(g,"claim",seat,card)||g.market.includes(card))
    throw Error("Invalid equipment installation");
  const old=p.equipment[slot];
  if(old!==undefined){
    if(mode==="grant")throw Error("Occupied equipment slot");
    permitted(g,"discard",seat,old);
  }
  equip(g,p,slot,card);
}
