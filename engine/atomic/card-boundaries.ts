import {outsideDeck} from "../deck.ts";
import type {CardId,Seat} from "../cards.ts";
import type {Game} from "../model.ts";
import {planFor} from "../contest/types.ts";
import {deck,hand,move,receive,table,trash} from "../movement.ts";
import {clearZones,emit,shuffle} from "../zones.ts";
import {permitted} from "./access.ts";
import {applyDraw} from "./apply.ts";
import {atom} from "./commands.ts";
import {checkPrice} from "./materials.ts";

// The scenario owns these privileges. A skill cannot perform an initial
// shuffle, transfer a corpse's entire hand, or request special pile access.
type CardBoundary=
  |readonly ["deal"]
  |readonly ["death",seat:Seat]
  |readonly ["trainingRescue",seat:Seat]
  |readonly ["contestRescue",seat:Seat]
  |readonly ["openingRedraw",seat:Seat]
  |readonly ["familyDraw",seat:Seat]
  |readonly ["deathReward",victim:Seat,killer:Seat];
const boundarySizes={deal:1,death:2,trainingRescue:2,contestRescue:2,openingRedraw:2,familyDraw:2,deathReward:3} as const satisfies {[K in CardBoundary[0]]:Extract<CardBoundary,readonly [K,...unknown[]]>["length"]};

function physical(g:Game,cards:readonly CardId[]){
  if(new Set(cards).size!==cards.length||cards.some(id=>!Number.isSafeInteger(id)||id<0||id>=g.scenario.cards.length))
    throw Error("Invalid physical group");
}

export function redrawEligible(g:Game,seat:Seat){
  const key=g.scenario.contest;
  if(!key||!g.contest||g.turn.number!==0||g.draft||g.result!==null||g.players[seat]?.life!=="alive")return false;
  const n=g.players.length,position=(seat-g.first+n)%n;
  return position>=n-planFor(key).swap||key==="tandem"&&g.players[seat].maxHp===3;
}

export function hostCards(g:Game,...order:CardBoundary){
  if(!Object.hasOwn(boundarySizes,order[0])||order.length!==boundarySizes[order[0]])
    throw Error("Invalid card boundary");
  if(order[0]==="deal"){
    const excluded=outsideDeck(g.scenario.identity?.reviewed);
    if(g.turn.number||g.result!==null||g.draft||g.initialOrder.length||g.drawPile.length+excluded.length!==g.scenario.cards.length||
       excluded.some(id=>g.drawPile.includes(id))||
       g.discardPile.length||g.resolving.length||g.market.length||g.players.some(p=>
         p.hand.length||Object.values(p.equipment).length||p.delays.length||p.storage.length||p.fields?.length||p.escrow?.length))
      throw Error("Invalid opening deck");
    physical(g,g.drawPile);
    shuffle(g,g.drawPile);
    g.initialOrder=g.drawPile.slice();
    return;
  }
  const seat=order[1];
  permitted(g,"address",seat);
  const p=g.players[seat],key=g.scenario.contest,c=g.contest;
  switch(order[0]){
    case "death":case "trainingRescue":case "contestRescue":{
      if(order[0]==="death"?p.life!=="dead"||g.reserveStock?.holder===seat:
         p.life!=="dying"||(order[0]==="trainingRescue"?!g.scenario.training:
           key!=="stratagem"||c?.disguise!==seat||!c.spared||c.rage[seat]<2||g.players.some(t=>t.life==="dead")))
        throw Error("Unauthorized zone clearance");
      const ids=[...p.hand,...p.storage,...Object.values(p.equipment),...p.delays.map(d=>d.card),...p.fields??[],...p.escrow??[]];
      physical(g,ids);
      if(ids.some(id=>g.resolving.includes(id)))throw Error("Unpaid reservation at clearance");
      clearZones(g,p);
      return;
    }
    case "openingRedraw":{
      if(!redrawEligible(g,seat))throw Error("Expired opening redraw");
      const old=p.hand;
      checkPrice(g,seat,old,"hand");
      // Exclude the old hand from the replacement draw even on a refill.
      p.hand=[];
      for(const id of old)move(g,id,hand(seat),table);
      applyDraw(g,atom.draw(seat,old.length));
      for(const id of old){
        move(g,id,table,deck);
        g.drawPile.push(id);
      }
      shuffle(g,g.drawPile);
      return;
    }
    case "familyDraw":{
      if(key!=="surge"||c?.bonus!==4||g.result!==null||g.turn.phase!=="prepare"||
         g.turn.seat!==seat||p.life!=="alive")throw Error("Unauthorized family draw");
      // This scenario takes the topmost matching card, including a single
      // discard fallback. There is no random search or ordinary reshuffle.
      for(const kind of ["基本","锦囊"]){
        const match=(id:CardId)=>g.scenario.cards[id].family===kind;
        const stock=g.drawPile.some(match)?g.drawPile:g.discardPile;
        const i=stock.findLastIndex(match);
        if(i===-1)continue;
        const [id]=stock.splice(i,1);
        if(stock===g.discardPile)move(g,id,trash,deck);
        receive(g,p,id,deck);
        emit(g,{type:"draw",actor:seat,amount:1});
      }
      return;
    }
    case "deathReward":{
      const killer=order[2];
      permitted(g,"address",killer);
      const q=g.players[killer];
      if(key!=="crossing"||!c||g.result!==null||p.life!=="dead"||q.life!=="alive"||p.team===q.team)
        throw Error("Unauthorized death reward");
      physical(g,[...p.hand,...q.hand]);
      if(p.hand.some(id=>g.resolving.includes(id)))throw Error("Unpaid reservation at death");
      for(const id of p.hand)receive(g,q,id,hand(seat));
      p.hand=[];
      return;
    }
  }
}
