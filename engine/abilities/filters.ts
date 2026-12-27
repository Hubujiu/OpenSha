/** Optional lab modifiers. Card identity is always physical. A suit or
 * name substitution is scoped to an owner and never changes the deck. */
import { intimidates } from "./seizure.ts";
import { muted } from "./loadout.ts";
import { slotBuff } from "./slots.ts";
import { barred } from "./vows.ts";
import { decide,permissions } from "../ruleset/permissions.ts";
import { listens,snapshot } from "../ruleset/core.ts";
import type { Card,CardId,Seat } from "../cards.ts";
import { isBlack } from "../cards.ts";
import type { Game,Player,Use } from "../model.ts";
import { has } from "../rules.ts";
import { rule } from "../vm.ts";

export function printed(g:Game,owner:Player,id:number):Card {
  const c=g.scenario.cards[id];
  const book=g.rules.rules;
  const plain=c.suit==="♠" && g.scenario.training && has(owner,"红颜")?"♥":c.suit;
  const tint=listens(book,"@suit"),power=listens(book,"@rank");
  if(!tint && !power)return plain===c.suit?c:{...c,suit:plain};
  const view=snapshot(g),suits=["♠","♥","♣","♦"] as const;
  const suit=tint?suits[decide(book,view,"@suit",owner.seat,null,c,suits.indexOf(plain),0,3)]:plain;
  const rank=power?decide(book,view,"@rank",owner.seat,null,c,c.rank,1,13):c.rank;
  return {...c,suit,rank};
}
// A retrial plays a physical card as a response. Apply the same hand
// lock to innate, borrowed and awakened skills, without locking equipment.
export function retrialCards(g:Game,p:Player,cards:CardId[]){
  if(!g.scenario.training || !cards.length)return cards;
  const actor=p.seat,permit=permissions(g,actor);
  return cards.filter(card=>!(g.turn.lockedHand===actor && p.hand.includes(card)) &&
    (!permit || permit("respond",g.scenario.cards[card],{card})));
}
export function variation(g:Game,p:Player,id:number,out:string[]) {
  const c=printed(g,p,id);
  const inHand=p.hand.includes(id)||p.storage.includes(id);
  if(has(p,"断粮") && isBlack(c) && (c.family==="装备" || c.family==="基本"))out.push("兵粮寸断");
  if(!inHand)return;
  if(has(p,"双雄") && g.turn.seat===p.seat &&
      g.turn.flags.includes(isBlack(c)?"双雄红":"双雄黑"))out.push("决斗");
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
  if(c.effect.kind==="delay" && (t.noJudge || has(t,"谦节")))return true;
  return barred(g,p.seat,t.seat) || has(t,"帷幕") && (c.family==="锦囊" || c.family==="延时") &&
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
  const penalty=p.hp<p.maxHp?g.players.reduce((n,q)=>n+Number(intimidates(g,q,p)),0):0;
  if(p.seat===g.turn.seat && g.turn.flags.includes("庸肆"))return Math.max(0,p.maxHp-p.hp-penalty);
  const group=has(p,"血裔") && isCaptain(g,p) ?
    g.players.filter(t=>t!==p && t.life!=="dead" && t.general?.faction==="群").length : 0;
  const lost=g.turn.seat===p.seat?g.turn.flags.filter(f=>f==="妄尊").length:0;
  const study=g.turn.flags.filter(f=>f==="集智-"+p.seat).length;
  const camp=Number(g.camp?.holder===p.seat)+
    (p.linked && g.players.some(t=>t.life!=="dead" && has(t,"结营"))?2:0);
  const loss=Number(g.turn.seat===p.seat && g.turn.flags.includes("魄袭停牌"));
  return Math.max(0,camp-loss-penalty+rule("clanLimit",!muted(p) && spent(p,"魂姿")?p.maxHp:p.hp,group,lost)+
    (slotBuff(g,p,"armor")?3:0)+study+(has(p,"绝境")?2:0));
}
export function doubleDodge(p:Player,t:Player) {
  return (has(p,"肉林") && t.general?.gender==="女") || (has(t,"肉林") && p.general?.gender==="女");
}
export function bonusRange(g:Game,s:Seat) {
  return g.turn.seat===s ? g.turn.flags.filter(f=>f==="奇谋").length : 0;
}
export function extendedAttack(g:Game) {
  const p=g.players[g.turn.seat];
  const arsenal=muted(p)?0:Number(p.benefit==="weapon")+(g.turn.flags.includes("决堰-weapon")?3:0);
  return Number(g.camp?.holder===p.seat)+arsenal+bonusRange(g,g.turn.seat)+Number(g.turn.flags.includes("天义胜"))+Number(g.turn.flags.includes("增援"));
}
export type Price=number | readonly number[];
export const includes=(cost:Price|undefined,id:number|undefined)=>
  id!=null && cost!=null && (typeof cost==="number"?id===cost:cost.includes(id));
export function freeSuit(g:Game,p:Player,cost?:Price){
  if(cost==null || !g.turn.suits?.length || g.turn.seat!==p.seat)return false;
  const card=typeof cost==="number"?cost:cost[0];
  if(card==null)return false;
  const suit=printed(g,p,card).suit;
  return g.turn.suits.includes(suit) && (typeof cost==="number" || cost.every(id=>printed(g,p,id).suit===suit));
}
/** Forced names apply to held cards, before optional view-as choices.
 * Multi-card costs are not assigned a synthetic suit. */
export function heartStrike(g:Game,p:Player,cost?:Price){
  return typeof cost==="number" && has(p,"武神") && printed(g,p,cost).suit==="♥";
}
function fury(g:Game,p:Player) {
  return g.turn.seat===p.seat && g.turn.phase==="play" && has(p,"龙怒")?g.turn.fury:undefined;
}
export function forcedStrike(g:Game,p:Player,id:number){
  const phase=fury(g,p);
  const mode=has(p,"武神")?1:phase==="fire"?2:phase==="thunder"?3:0;
  if(!mode)return;
  const c=printed(g,p,id);
  const k=rule("forcedFace",mode,+(c.suit==="♥"),+!isBlack(c),+(c.family==="锦囊" || c.family==="延时"));
  return [undefined,"杀","火杀","雷杀"][k];
}
export function freeThunder(g:Game,p:Player,cost?:Price){
  if(typeof cost!=="number" || fury(g,p)!=="thunder")return false;
  const c=g.scenario.cards[cost];
  return c.name==="雷杀" || c.family==="锦囊" || c.family==="延时";
}
export function longShot(g:Game,p:Player,t:Player,card:Card,cost:Price|undefined,gap:number) {
  if(card.name==="火杀" && fury(g,p)==="fire")return true;
  if(card.name==="杀" && heartStrike(g,p,cost))return true;
  if(freeSuit(g,p,cost) || slotBuff(g,p,"offensive") || g.turn.seat===p.seat && t.seat===g.turn.lockedHand)return true;
  if(has(p,"往烈") && g.turn.seat===p.seat && g.turn.phase==="play" && (g.turn.directed??0)<2)return true;
  if(card.name==="兵粮寸断")return has(p,"断粮") && t.hand.length>=p.hand.length;
  return card.effect.kind==="attack" && (g.turn.flags.includes("天义胜") ||
    (has(p,"烈弓") && typeof cost==="number" && gap<=printed(g,p,cost).rank));
}
export function rescueAllowed(g:Game,rescuer:Seat,patient:Seat){
  const current=g.players[g.turn.seat];
  return !!rule("canRescue",Number(current.life!=="dead" && has(current,"完杀")),rescuer,current.seat,patient);
}
