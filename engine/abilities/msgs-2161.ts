import type {Game,Player,Use} from "../model.ts";
import {declarations,has} from "../rules.ts";
import {isBlack} from "../cards.ts";
import {commit} from "../use.ts";
import {draw,emit,pick} from "../zones.ts";
import {label,discardOne} from "./jobs.ts";

export const xunYou="msgs-2161-classic",qi=xunYou+"/sk-2162",zhi=xunYou+"/sk-2163";
// Keep this list in sync with the ordinary, proactive tricks of the identity deck.
export const tricks=["过河拆桥","顺手牵羊","决斗","借刀杀人","无中生有","铁索连环","火攻","万箭齐发","南蛮入侵","桃园结义","五谷丰登"];
export const branches=["dismantle","steal","duel","borrow","draw","chain","fire","arrows","invasion","peach","harvest"];
function ready(g:Game,p:Player,key:string){
  return !!g.scenario.identity && !g.draft && g.result===null && p.life==="alive" && !!p.general &&
    "versionKey" in p.general && p.general.versionKey===xunYou && has(p,key);
}
function announce(g:Game,p:Player,key:string,branchId:string){
  const origin={versionKey:xunYou,skillId:key===qi?"sk-2162":"sk-2163",sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor:p.seat,name:key===qi?"奇策":"智愚",...{origin}});
}
export function canQi(g:Game,p:Player){
  return ready(g,p,qi) && g.turn.seat===p.seat && g.turn.phase==="play" &&
    p.hand.length>0 && !g.turn.flags.includes(qi);
}
export function schemes(g:Game,p:Player):Use[]{
  if(!canQi(g,p))return [];
  const actor=p.seat,card=p.hand[0];
  // All materials come from hand. No equipment can change post-payment reach.
  return declarations(g,{kind:"play",actor},card).flatMap(a=>{
    if(a.type!=="play" || !a.as || !tricks.includes(a.as))return [];
    if(a.as==="火攻" && a.target===actor)return [];
    if(a.as==="桃园结义" && !g.players.some(t=>t.life==="alive" && t.hp<t.maxHp))return [];
    return [{actor,card,target:a.target,extra:a.extra,as:a.as,materials:p.hand.slice()}];
  });
}
export function enact(g:Game,p:Player,input:Use){
  const u=schemes(g,p).find(v=>v.actor===input.actor && v.card===input.card && v.as===input.as &&
    v.target===input.target && JSON.stringify(v.extra)===JSON.stringify(input.extra) &&
    JSON.stringify(v.materials)===JSON.stringify(input.materials));
  if(!u)return false;
  const face=tricks.indexOf(u.as!);
  g.turn.flags.push(qi,qi+"/"+face+"/"+[u.target,...u.extra??[]].filter(t=>t!==null).join("/"));
  announce(g,p,qi,branches[face]);
  commit(g,u,false);
  return true;
}
export function canZhi(g:Game,p:Player){
  return ready(g,p,zhi);
}
export function disclose(g:Game,p:Player,source:number|null){
  if(!canZhi(g,p))return;
  draw(g,p,1);
  const same=p.hand.length>0 && p.hand.every(id=>isBlack(g.scenario.cards[id])===isBlack(g.scenario.cards[p.hand[0]]));
  for(const card of p.hand)emit(g,{type:"reveal",actor:p.seat,card});
  const t=source===null?undefined:g.players[source];
  const force=same && t?.life==="alive" && t.hand.length>0;
  announce(g,p,zhi,!same?"mixed":force?"discard":"unavailable");
  if(force && t)pick(g,t.seat,"智愚 · 弃一张手牌",t.hand.map(card=>({
    card,label:label(g,card),steps:[discardOne(t.seat,card)]})));
}
