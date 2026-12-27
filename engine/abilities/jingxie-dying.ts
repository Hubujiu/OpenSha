import type {Game,Player,Option} from "../model.ts";
import type {CardId,Seat} from "../cards.ts";
import {has} from "./loadout.ts";
import {exactMaJun,jingxieRegistry,jingxieKey,maJunVersion,maJunRescueIdentity} from "./jingxie-overlay.ts";
import {detach,emit,pick} from "../zones.ts";
import {discard} from "../movement.ts";
import {heal} from "../damage.ts";
import {roster} from "../generated.ts";

export type JingxieDyingEffect =
  {kind:"jingxieDying";actor:Seat;card:CardId|null;at:number} |
  {kind:"jingxieDyingFinish";actor:Seat;at:number};

function dyingOwner(g:Game,p:Player){
 if(g.scenario.id!==maJunRescueIdentity||g.scenario.training||g.scenario.contest||g.scenario.rulePack!==undefined||g.result!==null||p.life!=="dying"||p.hp>0||!exactMaJun(p.general)||!has(p,jingxieKey))return false;
 const list=g.scenario.identity?.generals;
 if(!list||list.length!==roster.length+1||!exactMaJun(list.at(-1))||JSON.stringify(list.slice(0,-1))!==JSON.stringify(roster)||g.players.length!==5||
   g.players.filter(t=>exactMaJun(t.general)).length!==1||!g.stack.some(e=>e.kind==="rescue"&&e.target===p.seat))return false;
 jingxieRegistry(g.scenario.cards);
 return true;
}
export function recastChoices(g:Game,p:Player):CardId[]{
 if(!dyingOwner(g,p))return [];
 return [148,149,150,151,152,153].filter(id=>{
  const card=g.scenario.cards[id],e=card.effect;
  return e.kind==="equipment"&&e.slot==="armor"&&(p.hand.includes(id)||p.equipment.armor===id);
 });
}
/** A private ordinary pick only at entry to a real distress window. Generic
 * rescue stays underneath; cancellation does not suppress it. */
export function offerJingxieDying(g:Game,p:Player){
 if(g.prompt)return;
 const ids=recastChoices(g,p);if(!ids.length)return;
 const effect=(card:CardId|null):JingxieDyingEffect=>({kind:"jingxieDying",actor:p.seat,card,at:g.revision});
 const items:Option[]=ids.map(card=>({card,label:g.scenario.cards[card].name,steps:[effect(card)]}));
 pick(g,p.seat,"精械 · 濒死重铸",[...items,{label:"取消",steps:[effect(null)]}]);
}
export function resolveJingxieDying(g:Game,e:Extract<JingxieDyingEffect,{kind:"jingxieDying"}>){
 const p=g.players[e.actor];
 if(!p||g.revision!==e.at+1||!dyingOwner(g,p))throw Error("Invalid dying recast window");
 if(e.card===null)return;
 if(!recastChoices(g,p).includes(e.card))throw Error("Invalid dying recast armor");
 // Ordinary recast draws one AFTER the physical loss. The existing loss
 // callbacks (e.g. upgraded Lion) execute above these two stack effects.
 g.stack.push({kind:"jingxieDyingFinish",actor:p.seat,at:g.revision},{kind:"draw",actor:p.seat,count:1});
 discard(g,e.card,detach(g,p,e.card));
 emit(g,{type:"skill",actor:p.seat,name:"精械",origin:{versionKey:maJunVersion,skillId:"sk-2458",sourceId:"printed",branchId:"dying-recast"}});
 emit(g,{type:"recast",actor:p.seat,card:e.card});
}
export function finishJingxieDying(g:Game,e:Extract<JingxieDyingEffect,{kind:"jingxieDyingFinish"}>){
 const p=g.players[e.actor];
 if(g.scenario.id!==maJunRescueIdentity||!p||g.revision<e.at||!exactMaJun(p.general))throw Error("Invalid dying recast completion");
 if(p.life!=="dead"&&p.hp<1)heal(g,p,1-p.hp);
}
