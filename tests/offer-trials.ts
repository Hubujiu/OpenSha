import {catalogHero} from "../content/hero-catalog.ts";
import type {Game} from "../engine/model.ts";
import {answerFamily,chargeFamily,replies,showPrice} from "../engine/atomic/offers.ts";
import {offerFor} from "../engine/skill-dsl/offer-book.ts";
export const man3300=catalogHero("msgs-3300-classic").general;
const [jun,yu]=man3300.skills.map(key=>offerFor(key)!);
export const junxing=(g:Game,i:number,r:number,t:number,c:number[]|null)=>chargeFamily(g,jun,i,r,t,c);
export const yuce=(g:Game,i:number,r:number,c:number|null)=>showPrice(g,yu,i,r,c);
export const reply3300=answerFamily;
export function replies3300(g:Game,i:number){
  const cards=replies(g,i);return cards?{cards}:undefined;
}
export const cao="msgs-3833-classic",feint=offerFor(cao+"/sk-3845")!;
export const pang="msgs-2200-classic",deathKey=pang+"/sk-2202";
export const yueKey="msgs-2224-classic";
