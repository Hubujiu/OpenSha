import {pilotMode} from "../contest/pilot.ts";
import type {Game,Option,Player} from "../model.ts";
import {pick} from "../zones.ts";
import {has} from "./loadout.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {beginFeint,feintHand,finishFeint,rally} from "./msgs-3833.ts";
import {cao,feint,inspire} from "./cao-binding.ts";

export type CaoStep={kind:"cao";actor:number}&(
  {stage:"pay";target:number}|{stage:"slash"}|{stage:"discard";card:number}|
  {stage:"select"|"confirm";targets:number[]});
function request(g:Game,actor:number,skillId:string){
  return {actor,skillId,seq:g.sequence,revision:g.revision};
}
export function feintTargets(g:Game,p:Player){
  if(!pilotMode(g,cao) || p.general?.versionKey!==cao || !has(p,feint.key) || p.life!=="alive" ||
    g.turn.phase!=="play" || g.turn.seat!==p.seat || g.turn.flags.includes(feint.key))return [];
  return g.players.filter(t=>t!==p && t.life==="alive" && t.hand.length);
}
export function feintMenu(g:Game,actor:number){
  const opts=feintTargets(g,g.players[actor]).map(t=>targetOption(t,[{kind:"cao",stage:"pay",actor,target:t.seat}]));
  if(!opts.length)throw Error("No feint target");
  pick(g,actor,"伪溃 · 失去一点体力",[...opts,omit]);
}
export function caoWindow(g:Game){
  const w=g.feint3833,frame=g.stack.at(-1),actor=g.turn.seat,p=g.players[actor];
  if(w && frame?.kind==="resume" && g.stack.length===w.depth){
    const cards=feintHand(g,actor);
    if(!cards.length){delete g.feint3833;return}
    const slash=cards.some(id=>g.scenario.cards[id].name==="闪");
    const options:Option[]=slash?[{label:"使用杀",steps:[{kind:"cao",stage:"slash",actor}]}]:
      cards.map(card=>({label:label(g,card),card,steps:[{kind:"cao",actor,stage:"discard",card}]}));
    pick(g,actor,slash?"伪溃 · "+cards.map(id=>label(g,id)).join("、"):"伪溃 · 弃置一张手牌",options);
  }else if(frame?.kind==="phaseBody" && frame.phase==="end" && p.life==="alive" && p.general?.versionKey===cao &&
    has(p,inspire.key) && !g.turn.flags.includes(inspire.key) && g.players.some(t=>t.life==="alive" && t.hp<t.maxHp))
    caoStep(g,{kind:"cao",stage:"select",actor,targets:[]});
}
export function caoStep(g:Game,e:CaoStep){
  const {actor}=e;
  switch(e.stage){
    case "pay":
      if(!beginFeint(g,request(g,actor,feint.id),e.target))throw Error("Invalid 伪溃 payment");
      return;
    case "slash":case "discard":
      if(!finishFeint(g,request(g,actor,feint.id),e.stage==="discard"?e.card:undefined))throw Error("Invalid 伪溃 result");
      return;
    case "select":{
      const opts=g.players.filter(t=>t.life==="alive" && t.hp<t.maxHp && !e.targets.includes(t.seat))
        .map(t=>targetOption(t,[{...e,targets:[...e.targets,t.seat]}]));
      if(e.targets.length)opts.push({label:"确认",priority:2,steps:[{...e,stage:"confirm"}]});
      pick(g,actor,"励战 · 选择伤者",[...opts,{label:"放弃",steps:[{...e,stage:"confirm",targets:[]}]}]);
      return;
    }
    case "confirm":
      if(!rally(g,request(g,actor,inspire.id),e.targets))throw Error("Invalid 励战 targets");
  }
}
