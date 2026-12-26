import type { Card, Scenario, Team } from "../../engine/cards.ts";
import type { VisiblePlayer } from "../../engine/view.ts";
import { slots } from "./model.ts";
import type { CardFace, Equipment, SeatView, Slot } from "./model.ts";

type Describe = (card:Card)=>string;

export function toFace(card:Card, describe:Describe): CardFace {
  const {name,rank,suit,family} = card;
  return {title:name,illustration:name,rank,suit,family:family??"",effect:describe(card)};
}

type PublicSeat = Pick<VisiblePlayer,"general"|"role"|"team"|"hp"|"maxHp"|"shield"|"equipment">;
type Table = Pick<Scenario,"cards"|"identity">;
// Use only data already projected by perspective(). An undisclosed identity
// never consults the player's team, even to select a color or tooltip.
export function toSeat(table:Table, seat:PublicSeat, describe:Describe,
                       teamLabel:(team:Team)=>string|undefined): SeatView | undefined {
  if(!seat.general) return;
  const {name,faction}=seat.general;
  const {hp,maxHp,shield}=seat;
  const items:Partial<Record<Slot,Equipment>>={};
  for(const slot of slots){
    const id=seat.equipment[slot];
    if(id===undefined)continue;
    const card=table.cards[id];
    const e=card?.effect;
    if(e?.kind!=="equipment"||e.slot!==slot)continue;
    items[slot]={card:toFace(card,describe),value:e.value};
  }
  const status=table.identity
    ? {hp,maxHp,shield,role:seat.role??"未知" as const}
    : {hp,maxHp,shield,team:teamLabel(seat.team)};
  return {character:{portrait:name,name,faction},status,items};
}
