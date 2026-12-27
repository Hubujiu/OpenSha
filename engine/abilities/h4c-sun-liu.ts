import type {Game,Player,Option,Phase} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {pair1532,mayGui,guizao,jiyuCards,jiyuTargets,jiyu,finishJiyuBudget} from "./msgs-1532.ts";
export type SunLiuStep={kind:"sunLiu";actor:number}&(
  {stage:"budget"}|{stage:"gui";choice?:"draw"|"heal"}|{stage:"discard";target:number;id?:number});
export function activeSunLiu(g:Game,p:Player){return jiyuTargets(g,p).length>0}
export function activateSunLiu(g:Game,p:Player,name:string){
  if(name!==pair1532.skills[1] || !activeSunLiu(g,p))return false;
  const actor=p.seat;
  const opts=jiyuTargets(g,p).map(t=>targetOption(t,[{kind:"sunLiu",actor,stage:"discard",target:t.seat}],t===p?-1:1));
  pick(g,actor,"讥谀 · 令一名角色弃牌",[...opts,omit]);
  return true;
}
export function phaseSunLiu(g:Game,phase:Phase){
  if(g.scenario.ranked?.versionKey===pair1532.versionKey && phase==="play")g.turn.flags=g.turn.flags.filter(f=>f!=="jiyu/stop");
}
export function endDiscardSunLiu(g:Game){
  const actor=g.turn.seat;
  if(mayGui(g,g.players[actor]))g.stack.push({kind:"sunLiu",stage:"gui",actor});
}
export function sunLiuStep(g:Game,e:SunLiuStep){
  const {actor}=e,p=g.players[actor];
  if(!p || p.life==="dead" || g.result)return;
  switch(e.stage){
    case "budget":finishJiyuBudget(g,actor);break;
    case "gui":{
      if(e.choice){guizao(g,actor,g.sequence,e.choice);break}
      if(!mayGui(g,p))break;
      const opts:Option[]=[{label:"摸一张牌",priority:1,steps:[{...e,choice:"draw"}]}];
      if(p.hp<p.maxHp)opts.push({label:"回复一点体力",priority:2,steps:[{...e,choice:"heal"}]});
      pick(g,actor,"瑰藻",[...opts,omit]);break;
    }
    case "discard":{
      if(e.id!=null){if(!jiyu(g,actor,e.target,g.sequence,e.id))throw Error("Invalid 讥谀");break}
      const opts:Option[]=jiyuCards(g,e.target).map(card=>({card,label:label(g,card),steps:[{...e,id:card}]}));
      if(opts.length)pick(g,e.target,"讥谀 · 弃置一张手牌",opts);
      break;
    }
  }
}
