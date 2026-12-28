import type {Game,Player,Option} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit} from "./jobs.ts";
import {jiyu14393,louCosts,louGui,sandCards} from "./msgs-14393.ts";
export type LouStep={kind:"lou";actor:number;id:number};
export function louActive(g:Game,p:Player){
  const out:string[]=[];
  if(louCosts(g,p).length)out.push(louGui.skills[1]);
  if(sandCards(g,p).length)out.push(louGui.skills[0]);
  return out;
}
export function activateLou(g:Game,p:Player,name:string){
  if(name!==louGui.skills[1] || !louCosts(g,p).length)return false;
  const opts:Option[]=louCosts(g,p).map(card=>({card,label:label(g,card),steps:[{kind:"lou",actor:p.seat,id:card}]}));
  pick(g,p.seat,"急御 · 弃一张手牌",[...opts,omit]);return true;
}
export function stepLou(g:Game,e:LouStep){
  if(g.result || g.players[e.actor].life!=="alive")return;
  if(!jiyu14393(g,e.actor,g.sequence,e.id))throw Error("Invalid Jiyu cost");
}
