import type { Seat } from "../cards.ts";
import type { Game,Player } from "../model.ts";
import { attached,deck,discard,move,table } from "../movement.ts";
import { detach,emit,pick,takeTop } from "../zones.ts";
import { has } from "./loadout.ts";
import { label,offer } from "./jobs.ts";

export type Defiance = {kind:"defiance";actor:Seat} & (
  {name:"不屈"} | {name:"移创";card?:number}
);

export function distinctScars(g:Game,ids:readonly number[],hp:number) {
  return hp<=0 && ids.length+hp===1 && new Set(ids.map(id=>g.scenario.cards[id].rank)).size===ids.length;
}

// A previously earned scar waiver still justifies life while 完杀 blocks new triggers.
export function supported(g:Game,p:Player) {
  return !!g.scenario.training && p.general?.name==="周泰" && has(p.pressure?{...p,pressure:0}:p,"不屈") && p.maxHp>0 &&
    distinctScars(g,p.fields??[],p.hp);
}

/** A waiver changes only the life state. Its amount identifies the
 * physical ledger prefix, so a later transfer cannot justify it. */
function sustain(g:Game,p:Player) {
  if(p.life!=="dying" || !supported(g,p))return;
  p.life="alive";
  g.changes[p.seat].push({kind:6,amount:g.transfers.length});
  g.stack=g.stack.filter(e=>(e.kind!=="rescue" && e.kind!=="distress") || e.target!==p.seat);
}

export function tryDefiance(g:Game,p:Player,source:Seat|null) {
  if(!has(p,"不屈") || p.maxHp<=0 || !g.drawPile.length && !g.discardPile.length)return false;
  g.stack.push({kind:"distress",target:p.seat,source});
  offer(g,p.seat,"不屈",[{kind:"defiance",actor:p.seat,name:"不屈"}],3);
  return true;
}

function drop(g:Game,p:Player,id:number){
  discard(g,id,detach(g,p,id));
  emit(g,{type:"discard",actor:p.seat,card:id});
}

export function defiance(g:Game,e:Defiance) {
  const {actor}=e,p=g.players[actor];
  if(p.life==="dead" || !has(p,"不屈"))return;
  if(e.name==="不屈"){
    if(p.life!=="dying")return;
    const cards=[...p.fields??[]];
    while(cards.length+p.hp<1){
      const card=takeTop(g);
      if(card==null)break;
      move(g,card,deck,table);
      move(g,card,table,attached(actor));
      cards.push(card);
      emit(g,{type:"reveal",actor,card});
    }
    p.fields=cards;
  }else{
    if(e.card!=null)drop(g,p,e.card);
    const remaining=p.fields??[];
    if(remaining.length && remaining.length+p.hp>1){
      if(remaining.length===1)drop(g,p,remaining[0]);
      else {
        pick(g,actor,"不屈 · 移去一张创",remaining.map(card=>({
          label:label(g,card),card,
          priority:remaining.some(id=>id!==card && g.scenario.cards[id].rank===g.scenario.cards[card].rank)?2:0,
          steps:[{...e,card}],
        })));
        return;
      }
    }
  }
  sustain(g,p);
}

export function withdrawScars(g:Game,p:Player) {
  if(!has(p,"不屈"))return;
  for(const id of p.fields??[])drop(g,p,id);
  if(p.hp<=0 && p.life==="alive"){
    p.life="dying";
    g.changes[p.seat].push({kind:7,amount:0});
    g.stack.push({kind:"distress",target:p.seat,source:null});
  }
}
