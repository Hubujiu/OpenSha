import type {Game,Player,Use} from "../model.ts";
import {publicName} from "../rules.ts";
import {pick} from "../zones.ts";
import {omit} from "./jobs.ts";
import {canZhi,disclose,schemes,enact,tricks} from "./msgs-2161.ts";

export type XunStep={kind:"xunyou";actor:number}&(
  {stage:"face";index:number}|{stage:"confirm";use:Use}|{stage:"zhi";source:number|null}
);
export function openQi(g:Game,p:Player){
  const actor=p.seat,uses=schemes(g,p);
  const opts=tricks.flatMap((label,index)=>uses.some(u=>u.as===label)?
    [{label,steps:[{kind:"xunyou",actor,stage:"face",index} as const]}]:[]);
  if(opts.length)pick(g,actor,"奇策 · 普通锦囊",[...opts,omit]);
}
export function openZhi(g:Game,p:Player,source:number|null){
  if(canZhi(g,p))pick(g,p.seat,"智愚",[{label:"摸一张并展示全部手牌",steps:[
    {kind:"xunyou",actor:p.seat,stage:"zhi",source} ]},omit]);
}
export function resolveXun(g:Game,e:XunStep){
  const {actor}=e,p=g.players[actor];
  if(e.stage==="zhi")return disclose(g,p,e.source);
  if(e.stage==="confirm"){enact(g,p,e.use);return;}
  const face=tricks[e.index];
  const opts=schemes(g,p).filter(u=>u.as===face).map(use=>{
    const target=use.target??undefined;
    const label=target==null?"确认使用"+face:[target,...use.extra??[]].map(i=>publicName(g.players[i])).join(face==="借刀杀人"?" → ":"、");
    return {label,target,steps:[{kind:"xunyou",stage:"confirm",actor,use} as const]};
  });
  pick(g,actor,"奇策 · "+face,[...opts,omit]);
}
