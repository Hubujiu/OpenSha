import type {Game,Player,Effect} from "../model.ts";
import {has,seatOrder,publicName} from "../rules.ts";
import {pick} from "../zones.ts";
import {drawN,omit} from "./jobs.ts";

export const dian="msgs-2217-classic",xun=dian+"/sk-2220",wang=dian+"/sk-2221";
export function classicDian(p:Player){
  return !!p.general && "versionKey" in p.general && p.general.versionKey===dian;
}
function ready(g:Game,p:Player,skill:string){
  return !!g.scenario.identity && !g.draft && g.result===null && p.life==="alive" && classicDian(p) && has(p,skill);
}
function announce(actor:number,branchId:"order"|"dealt"|"received"){
  const order=branchId==="order";
  return {kind:"logSkill",actor,name:order?"恂恂":"忘隙",
    origin:{versionKey:dian,skillId:order?"sk-2220":"sk-2221",branchId,sourceId:"printed"}} as const;
}
export function askXun(g:Game,p:Player){
  const actor=p.seat;
  if(!ready(g,p,xun) || g.turn.seat!==actor || g.turn.phase!=="draw" ||
     g.drawPile.length+g.discardPile.length<4)return;
  pick(g,actor,"恂恂",[{label:"观看牌堆顶四张",priority:1,steps:[announce(actor,"order"),
    {kind:"stars",actor,title:"恂恂",look:4,keep:2,remaining:[],top:[],bottom:[]} ]},omit]);
}
export function queueWang(g:Game,source:number|null,target:number,amount:number){
  if(source==null || source===target || !Number.isSafeInteger(amount) || amount<1)return;
  for(const actor of [target,source]){
    if(!ready(g,g.players[actor],wang))continue;
    const job={kind:"trait",actor,name:"忘隙",target:actor===target?source:target,
      left:amount,direction:actor===target?"received":"dealt"} as const;
    g.stack.push(job);
  }
}
export function askWang(g:Game,e:Extract<Effect,{kind:"trait"}>){
  if(e.name!=="忘隙" || !("direction" in e) || (e.direction!=="received" && e.direction!=="dealt"))return;
  const {actor,target,left}=e;
  if(!ready(g,g.players[actor],wang) || actor===target || left<1 || g.players[target]?.life!=="alive")return;
  if(left>1)g.stack.push({...e,left:left-1});
  // One independent decision per point. The seat cycle starts at the active player.
  const order=seatOrder(g,g.turn.seat).filter(i=>i===actor || i===target);
  pick(g,actor,"忘隙",[{label:"与"+publicName(g.players[target])+"各摸一张",priority:1,
    steps:[announce(actor,e.direction),...order.map(i=>drawN(i,1))]},omit]);
}
