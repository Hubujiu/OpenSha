/** Optional lab modifiers. Card identity is always physical. A suit or
 * name substitution is scoped to an owner and never changes the deck. */
import type { Card,Seat } from "../cards.ts";
import { isBlack } from "../cards.ts";
import type { Game,Player,Use } from "../model.ts";
import { has } from "../rules.ts";
import { rule } from "../vm.ts";

export function printed(g:Game,owner:Player,id:number):Card {
  const c=g.scenario.cards[id];
  return c.suit==="♠" && has(owner,"红颜") ? {...c,suit:"♥"} : c;
}
export function variation(g:Game,p:Player,id:number,out:string[]) {
  const c=printed(g,p,id);
  const inHand=p.hand.includes(id)||p.storage.includes(id);
  if(has(p,"断粮") && isBlack(c) && (c.family==="装备" || c.family==="基本"))out.push("兵粮寸断");
  if(!inHand)return;
  if(has(p,"火计") && !isBlack(c))out.push("火攻");
  if(has(p,"看破") && isBlack(c))out.push("无懈可击");
  if(has(p,"连环") && c.suit==="♣")out.push("铁索连环");
  if(has(p,"酒池") && c.suit==="♠")out.push("酒");
}
export function sameSuit(g:Game,p:Player,a:number,b:number) {
  const code=(id:number)=>"♠♥♣♦".indexOf(printed(g,p,id).suit);
  return !!rule("sameSuitPair",a,b,code(a),code(b));
}
export function forbidden(g:Game,p:Player,t:Player,c:Card,ids:readonly number[]) {
  return has(t,"帷幕") && (c.family==="锦囊" || c.family==="延时") &&
    ids.length>0 && ids.every(id=>isBlack(printed(g,p,id)));
}
export function eligible(g:Game,u:Use,c:Card,target:Seat) {
  return !forbidden(g,g.players[u.actor],g.players[target],c,u.materials??[u.card]);
}
export const spent=(p:Player,name:string)=>!!p.spent?.includes(name);
export function spendOnce(p:Player,name:string){
  if(spent(p,name))throw Error("Skill exhausted");
  p.spent=[...p.spent??[],name];
}
export function isCaptain(g:Game,p:Player) {
  return g.scenario.training?.captain===p.seat;
}
export function extendedLimit(g:Game,p:Player) {
  const group=has(p,"血裔") && isCaptain(g,p) ?
    g.players.filter(t=>t!==p && t.life!=="dead" && t.general?.faction==="群").length : 0;
  const lost=g.turn.seat===p.seat?g.turn.flags.filter(f=>f==="妄尊").length:0;
  return rule("clanLimit",spent(p,"魂姿")?p.maxHp:p.hp,group,lost);
}
export function doubleDodge(p:Player,t:Player) {
  return (has(p,"肉林") && t.general?.gender==="女") || (has(t,"肉林") && p.general?.gender==="女");
}
export function bonusRange(g:Game,s:Seat) {
  return g.turn.seat===s ? g.turn.flags.filter(f=>f==="奇谋").length : 0;
}
export function extendedAttack(g:Game) {
  return bonusRange(g,g.turn.seat)+Number(g.turn.flags.includes("天义胜"));
}
export function longShot(g:Game,p:Player,t:Player,card:Card,cost:number|undefined,gap:number) {
  if(card.name==="兵粮寸断")return has(p,"断粮") && t.hand.length>=p.hand.length;
  return card.effect.kind==="attack" && (g.turn.flags.includes("天义胜") ||
    (has(p,"烈弓") && cost!==undefined && gap<=g.scenario.cards[cost].rank));
}
export function rescueAllowed(g:Game,rescuer:Seat,patient:Seat){
  const current=g.players[g.turn.seat];
  return !!rule("canRescue",Number(current.life!=="dead" && has(current,"完杀")),rescuer,current.seat,patient);
}
