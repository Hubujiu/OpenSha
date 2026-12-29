import { enqueueEffects } from "../atomic/stack.ts";
import {blindHand} from "../atomic/sampling.ts";
import {enterProcessing} from "../atomic/materials.ts";
import {atom} from "../atomic/commands.ts";
/** Abilities which move existing cards between players. Only legal menu
 * choices cross the decision boundary. Random hand losses are sampled
 * after commitment, so a preview cannot reveal even the card family. */
import type { Seat } from "../cards.ts";
import type { Effect, Game, Option, Phase, Player, Use } from "../model.ts";
import { threatens, canDuel, has, publicName, responses } from "../rules.ts";
import {recoverDiscard} from "../atomic/apply.ts";
import {installEquipment} from "../atomic/board.ts";
import { def, emit, pick } from "../zones.ts";
import { zoneOptions } from "../use.ts";
import { drawN, each, flag, label, offer, omit, others, owned, show, targetOption } from "./jobs.ts";
import { pay } from "./payment.ts";

export type Control = {kind:"control";actor:Seat} & (
  {name:"直谏"|"进趋"|"收束"|"挑衅"} |
  {name:"置装";card:number;target:Seat} |
  {name:"应战"|"撤牌"|"固政";target:Seat} |
  {name:"回收";target:Seat;card:number} |
  {name:"奇制";excluded:readonly Seat[]} |
  {name:"鞬出";use:Use;target:Seat} |
  {name:"弃置";target:Seat;card:number|null;use?:Use}
);

function canPlace(g:Game,id:number,t:Player) {
  const e=g.scenario.cards[id].effect;
  return e.kind==="equipment" && !t.disabled?.includes(e.slot) && t.equipment[e.slot]==null;
}
function challenge(g:Game,p:Player,t:Player) {
  return threatens(g,t,p.seat);
}

export function controls(g:Game,p:Player,out:string[]){
  if(has(p,"直谏") && others(g,p).some(t=>p.hand.some(id=>canPlace(g,id,t))))out.push("直谏");
  if(has(p,"挑衅") && !g.turn.flags.includes("挑衅") && others(g,p).some(t=>challenge(g,p,t)))out.push("挑衅");
}

export function afterDiscard(g:Game,p:Player) {
  if(!g.turn.scraps?.length)return;
  each(g,"固政",q=>{
    if(q!==p)enqueueEffects(g,{kind:"control",actor:q.seat,name:"固政",target:p.seat});
  });
}

export function controlPhase(g:Game,p:Player,phase:Phase) {
  if(phase==="end" && has(p,"进趋"))enqueueEffects(g,{kind:"control",name:"进趋",actor:p.seat});
}

export function uponSelection(g:Game,p:Player,u:Use,chosen:readonly Seat[]) {
  if(!chosen.length || p.seat!==g.turn.seat || !has(p,"奇制") || def(g,u).family==="装备")return;
  enqueueEffects(g,{kind:"control",actor:p.seat,name:"奇制",excluded:chosen.slice()});
}
export function uponAttack(g:Game,p:Player,u:Use,t:Player) {
  if(!has(p,"鞬出") || u.disarmed || p.life!=="alive" || !owned(t).length)return false;
  enqueueEffects(g,{kind:"control",actor:p.seat,name:"鞬出",target:t.seat,use:{...u,disarmed:true}});
  return true;
}

function removeOptions(g:Game,p:Player,t:Player,use?:Use) {
  const actor=p.seat, target=t.seat;
  const options:Option[]=[];
  const option=(card:number|null,caption:string,priority:number) => {
    const name=use?"鞬出":"奇制";
    const steps:Effect[]=[show(actor,name)];
    if(!use)steps.push(flag(name));
    steps.push({kind:"control",actor,name:"弃置",target,card,use});
    options.push({label:publicName(t)+" · "+caption,priority,target,card:card??undefined,steps});
  };
  if(p===t)for(const id of t.hand)option(id,label(g,id),g.scenario.cards[id].name==="闪"?-1:1);
  else if(t.hand.length)option(null,"随机手牌",t.team===p.team?-1:1);
  for(const id of Object.values(t.equipment))option(id,label(g,id),t.team===p.team?-1:2);
  return options;
}

export function control(g:Game,e:Control) {
  const {actor,name}=e, p=g.players[actor];
  if(p.life!=="alive")return;
  switch(e.name){
    case "直谏":{
      const opts:Option[]=[];
      for(const t of others(g,p))for(const card of p.hand)if(canPlace(g,card,t)){
        const target=t.seat;
        opts.push({label:label(g,card)+" → "+publicName(t),target,card,priority:t.team===p.team?2:1,
          steps:[show(actor,name),{kind:"control",actor,name:"置装",target,card}]});
      }
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    }
    case "置装":{
      const t=g.players[e.target], c=g.scenario.cards[e.card];
      if(t===p || !p.hand.includes(e.card) || c.effect.kind!=="equipment" || t.life!=="alive" || !canPlace(g,e.card,t))break;
      enqueueEffects(g,drawN(actor,1));
      enterProcessing(g,actor,"commitHand",e.card);
      installEquipment(g,t.seat,e.card,c.effect.slot,"grant");
      emit(g,{type:"reveal",actor:t.seat,card:e.card});
      break;
    }
    case "固政":{
      const {target}=e;
      if(g.players[target].life!=="alive")break;
      const opts=(g.turn.scraps??[]).filter(id=>g.discardPile.includes(id)).map((card):Option=>({
        label:label(g,card),card,target,priority:1,
        steps:[show(actor,name),{kind:"control",actor,name:"回收",target,card}],
      }));
      if(opts.length)pick(g,actor,"固政 · 归还一张",[...opts,omit]);
      break;
    }
    case "回收":{
      const t=g.players[e.target], scraps=g.turn.scraps??[];
      if(t.life!=="alive" || !scraps.includes(e.card) || !g.discardPile.includes(e.card))break;
      g.turn.scraps=[];
      for(const id of [e.card,...scraps.filter(c=>c!==e.card)])
        recoverDiscard(g,id===e.card?t.seat:p.seat,id);
      break;
    }
    case "挑衅":{
      const options=others(g,p).filter(t=>challenge(g,p,t)).map(t=>targetOption(t,[
        show(actor,name),flag(name),{kind:"control",actor:t.seat,name:"应战",target:actor},
      ],t.team===p.team || !owned(t).length?0:1));
      if(options.length)pick(g,actor,name,[...options,omit]);
      break;
    }
    case "应战":{
      const {target}=e, t=g.players[target];
      if(t.life!=="alive")break;
      const opts:Option[]=[];
      if(canDuel(t))for(const action of responses(g,{kind:"borrow",actor,target,source:target})) {
        if(action.type!=="respond")continue;
        const {card,as,materials}=action;
        if(!threatens(g,p,target,card))continue;
        opts.push({label:label(g,card),card,target,priority:2,
          steps:[{kind:"launch",use:{actor,card,as,materials,target}}]});
      }
      const loss:Control={kind:"control",actor:target,name:"撤牌",target:actor};
      if(opts.length)pick(g,actor,"挑衅 · 出杀",[...opts,{label:"拒绝",steps:[loss]}]);
      else enqueueEffects(g,loss);
      break;
    }
    case "撤牌":{
      const opts=zoneOptions(g,actor,e.target,false,false);
      if(opts.length)pick(g,actor,"挑衅 · 弃置",opts);
      break;
    }
    case "进趋":offer(g,actor,name,[drawN(actor,2),{kind:"control",actor,name:"收束"}],
      p.hand.length<g.turn.flags.filter(x=>x==="奇制").length?1:-1);break;
    case "收束":{
      const need=p.hand.length-g.turn.flags.filter(x=>x==="奇制").length;
      if(need>0)enqueueEffects(g,pay(actor,"进趋",need,[],false));
      break;
    }
    case "奇制":{
      const options=g.players.flatMap(t=>t.life==="alive" && !e.excluded.includes(t.seat)?removeOptions(g,p,t):[]);
      if(options.length)pick(g,actor,name,[...options,omit]);
      break;
    }
    case "鞬出":{
      const opts=removeOptions(g,p,g.players[e.target],e.use);
      pick(g,actor,name,[...opts,{label:"放弃",steps:[{kind:"target",use:e.use}]}]);
      break;
    }
    case "弃置":{
      const t=g.players[e.target];
      if(actor===e.target?e.card===null:e.card!==null&&!Object.values(t.equipment).includes(e.card))
        throw Error("Invalid discard visibility");
      const id=e.card??blindHand(g,e.target);
      if(!owned(t).includes(id))throw Error("Missing card for committed discard");
      if(e.use){
        const weapon=g.scenario.cards[id].family==="装备";
        enqueueEffects(g,{kind:"target",use:weapon?{...e.use,unanswerable:true}:e.use});
        if(!weapon)for(const card of e.use.materials??[e.use.card])enqueueEffects(g,atom.claim(t.seat,card));
      }else enqueueEffects(g,drawN(t.seat,1));
      enqueueEffects(g,atom.discard(t.seat,id));
      break;
    }
    default:e satisfies never;
  }
}
