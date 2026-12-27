import {natural,ownPhase,skill} from "./context.ts";
import type {Window} from "./context.ts";
import {gear,hand,trash} from "../../movement.ts";
import type {Transfer} from "../../movement.ts";
import type {Card} from "../../cards.ts";
export const shanjia=skill("msgs-2475-classic","sk-2476","缮甲");
export type Ledger=Readonly<{lost:number;lastRevision:number;usedPhase:number}>;
export const initial=():Ledger=>({lost:0,lastRevision:0,usedPhase:-1});
function valid(ledger:Ledger){return natural(ledger.lost)&&ledger.lost<=3&&natural(ledger.lastRevision)&&
  (ledger.usedPhase===-1||natural(ledger.usedPhase))}
// Consume the actual committed transition ledger once, not a transient
// public log or equipment snapshot. Count every departure, including a
// repeated loss of the same card after it has legitimately returned.
// Only 0..3 matters to the skill's cost.
export function record(ledger:Ledger,owner:number,revision:number,transfers:readonly Transfer[]):Ledger|null{
  if(!valid(ledger)||!natural(owner)||!natural(revision)||revision!==ledger.lastRevision+1)return null;
  if(transfers.some(t=>!natural(t.id)||!natural(t.src)||!natural(t.dst)))return null;
  const losses=transfers.filter(t=>t.src===gear(owner)&&t.dst!==t.src).length;
  return {...ledger,lastRevision:revision,lost:Math.min(3,ledger.lost+losses)};
}
export type Activation=Readonly<{owner:number;phaseSerial:number;cost:number;revision:number}>;
export function activate(w:Window,l:Ledger,revision:number):{activation:Activation;ledger:Ledger;draw:3}|null{
  if(!ownPhase(w,shanjia,"play")||!valid(l)||revision!==w.revision||
     l.lastRevision!==revision||w.phaseSerial<=l.usedPhase)return null;
  return {activation:{owner:w.owner,phaseSerial:w.phaseSerial,cost:3-l.lost,revision},ledger:{...l,usedPhase:w.phaseSerial},draw:3};
}
// Integration must call this only with the committed payment receipts
// of this activation. Never infer card categories from a name, and never
// grant either benefit before exactly the required cards have left.
export function settle(w:Window,a:Activation,selected:readonly number[],paid:readonly Transfer[],cards:readonly Card[]){
  if(!ownPhase(w,shanjia,"play")||w.owner!==a.owner||w.phaseSerial!==a.phaseSerial||
     w.revision<a.revision||!natural(a.cost)||a.cost>3||selected.length!==a.cost||
     new Set(selected).size!==selected.length||paid.length!==selected.length||
     new Set(paid.map(t=>t.id)).size!==paid.length)return null;
  if(selected.some(id=>!natural(id)||!cards[id]?.family||
      !paid.some(t=>t.id===id&&(t.src===hand(a.owner)||t.src===gear(a.owner))&&t.dst===trash)))return null;
  const family=selected.map(id=>cards[id].family);
  return {freeSlash:!family.includes("基本"),unlimitedTrickRange:!family.includes("锦囊")&&!family.includes("延时")};
}
