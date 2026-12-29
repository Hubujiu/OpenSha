import {atom} from "../atomic/commands.ts";
import {prohibits} from "../atomic/queries.ts";
/** Optional replacements offered before the phase clock advances.
 * Both answers resume exactly one phase. Only the paid branch skips it. */
import { returnSkill } from "./seizure.ts";
import { releaseCamp } from "./camp.ts";
import { dropRage } from "./loadout.ts";
import { clearSky } from "./weather.ts";
import { dropMask } from "./masks.ts";
import { withdrawScars } from "./defiance.ts";
import type { Seat } from "../cards.ts";
import type { Effect,Game,Option,Phase,Player } from "../model.ts";
import { phaseName } from "../model.ts";
import { delay,gear,move,processCard,stored,table } from "../movement.ts";
import { canDuel,has,publicName } from "../rules.ts";
import { allowed,canTake } from "../ruleset/permissions.ts";
import { def,detach,emit,pick,remove } from "../zones.ts";
import { dispatch } from "../triggers.ts";
import { skipForFruit } from "./provisions.ts";
import { forbidden } from "./filters.ts";
import { announce,discardOne,job,label,omit,others,owned,show,targetOption } from "./jobs.ts";

export type Maneuver={kind:"maneuver";actor:Seat} & (
  {name:"取牌";first?:Seat} |
  {name:"调动"} |
  {name:"迁移";from:Seat;target:Seat;card:number} |
  {name:"悲歌";target:Seat;source:Seat|null}
);

const resume=(phase:Phase):Effect=>({kind:"phase",phase,checked:true});
const skip=(phase:Phase):Effect=>({kind:"skip",phase});

function swift(g:Game,p:Player,phase:Phase){
  if(phase==="draw" || phase==="judge" && g.turn.skipped.includes("draw"))return false;
  const actor=p.seat,card=g.scenario.cards.findIndex(c=>c.name==="杀");
  if(card<0 || !allowed(g,actor,"@canUse",g.scenario.cards[card]))return false;
  const targets=others(g,p).filter(canDuel);
  if(!targets.length)return false;
  const costs=phase==="play"?owned(p).filter(i=>g.scenario.cards[i].family==="装备"):[undefined];
  const options:Option[]=[];
  for(const cost of costs)for(const t of targets){
    const steps:Effect[]=[show(actor,"神速"),skip(phase)];
    if(cost!=null)steps.push(discardOne(actor,cost));
    if(phase==="judge")steps.push(skip("draw"));
    if(phase==="discard")steps.push(job(actor,"翻面"));
    steps.push({kind:"launch",use:{actor,target:t.seat,card,as:"杀",materials:[]}},resume(phase));
    const prefix=cost==null?"":label(g,cost)+" → ";
    const priority=t.team===p.team?-2:phase==="judge" && p.delays.length?3:
      phase==="discard" && p.hand.length>p.hp+1?2:t.hp===1?1:-1;
    options.push({...targetOption(t,steps,priority,prefix+publicName(t)),card:cost});
  }
  if(!options.length)return false;
  const title=phase==="judge"?"判定与摸牌":phaseName[phase];
  pick(g,actor,"神速 · 跳过"+title,[...options,{label:"继续",steps:[resume(phase)]}]);
  return true;
}

export function beforePhase(g:Game,p:Player,phase:Phase) {
  if(phase==="prepare" || phase==="end" || g.turn.skipped.includes(phase))return false;
  if(phase==="draw" && skipForFruit(g,p))return true;
  if(has(p,"神速"))return swift(g,p,phase);
  if(!has(p,"巧变") || !p.hand.length)return false;
  const actor=p.seat;
  const value=phase==="judge" && p.delays.length || phase==="discard" && p.hand.length>p.hp+1 ||
    phase==="draw" && others(g,p).filter(t=>t.hand.length && t.team!==p.team).length>=2;
  const options=p.hand.map((card):Option=>{
    const steps:Effect[]=[show(actor,"巧变"),discardOne(actor,card),skip(phase)];
    if(phase==="draw")steps.push({kind:"maneuver",actor,name:"取牌"});
    if(phase==="play")steps.push({kind:"maneuver",actor,name:"调动"});
    steps.push(resume(phase));
    return {label:label(g,card),card,priority:value?2:-2,steps};
  });
  pick(g,actor,"巧变 · 跳过"+phaseName[phase],[...options,{label:"继续",steps:[resume(phase)]}]);
  return true;
}

function canMove(g:Game,from:Player,to:Player,id:number){
  if(from===to || from.life!=="alive" || to.life!=="alive")return false;
  const d=from.delays.find(d=>d.card===id);
  if(d){
    const c=def(g,d);
    return !to.delays.some(o=>def(g,o).name===c.name) && !prohibits(to,c.name,"other",to.hand.length) &&
      !forbidden(g,g.players[d.source],to,c,[id]);
  }
  const e=g.scenario.cards[id].effect;
  return e.kind==="equipment" && !to.disabled?.includes(e.slot) && from.equipment[e.slot]===id && to.equipment[e.slot]==null;
}

/** Cargo follows an intact treasure moved between owners. Normal
 * unequipping still discards its contents via detach. */
export function relocate(g:Game,from:Player,to:Player,card:number){
  if(!canMove(g,from,to,card))return;
  const d=from.delays.find(d=>d.card===card);
  if(d){
    processCard(g,card,detach(g,from,card));
    remove(g.resolving,card);
    move(g,card,table,delay(to.seat));
    to.delays.push(d);
    dispatch(g,{point:"置入判定区后",actor:to.seat,target:d.source,card,as:d.as});
  }else{
    const e=g.scenario.cards[card].effect;
    if(e.kind!=="equipment")throw Error("Expected equipment");
    if(e.slot==="treasure"){
      for(const id of from.storage)move(g,id,stored(from.seat),stored(to.seat));
      to.storage=from.storage;
      from.storage=[];
    }
    move(g,card,detach(g,from,card),gear(to.seat));
    to.equipment[e.slot]=card;
    dispatch(g,{point:"装备后",actor:to.seat,card});
  }
  emit(g,{type:"reveal",actor:to.seat,card});
}

export function maneuver(g:Game,e:Maneuver){
  const {actor,name}=e,p=g.players[actor];
  if(p.life!=="alive")return;
  switch(e.name) {
    case "取牌":{
      const opts:Option[]=[];
      for(const t of others(g,p))if(t.seat!==e.first && t.hand.length && canTake(g,actor,t.seat,true,null)){
        const steps:Effect[]=[atom.take(actor,t.seat,null,true)];
        if(e.first==null)steps.push({...e,first:t.seat});
        opts.push(targetOption(t,steps,t.team===p.team?-1:1));
      }
      if(opts.length)pick(g,actor,"巧变 · 获得手牌",[...opts,omit]);
      break;
    }
    case "调动":{
      const opts:Option[]=[];
      for(const a of g.players)for(const card of [...Object.values(a.equipment),...a.delays.map(d=>d.card)]){
        const d=a.delays.find(d=>d.card===card);
        for(const b of g.players)if(canMove(g,a,b,card)){
          const gain=d?a:b,loss=d?b:a;
          const priority=Number(gain.team===p.team)-Number(loss.team===p.team);
          opts.push({label:publicName(a)+" · "+(d?def(g,d).name:g.scenario.cards[card].name)+" → "+publicName(b),
            card,target:b.seat,priority,steps:[{kind:"maneuver",name:"迁移",actor,from:a.seat,target:b.seat,card}]});
        }
      }
      if(opts.length)pick(g,actor,"巧变 · 移动场上的牌",[...opts,omit]);
      break;
    }
    case "迁移":relocate(g,g.players[e.from],g.players[e.target],e.card);break;
    case "悲歌":{
      if(!has(p,e.name) || g.players[e.target].life!=="alive")break;
      const opts:Option[]=owned(p).map(card=>({card,label:label(g,card),
        priority:p.team===g.players[e.target].team?1:-1,steps:[show(actor,name),discardOne(actor,card),
          {kind:"judgeStart",judge:{reason:"悲歌",actor:e.target,source:e.source??undefined}}]}));
      if(opts.length)pick(g,actor,"悲歌 · "+publicName(g.players[e.target]),[...opts,omit]);
      break;
    }
  }
}

/** The credited killer loses present general skills. Equipment, team,
 * physical cards, HP and the spent log are independent of that loss. */
export function silence(g:Game,victim:Player,source:Seat|null) {
  if(source==null || source===victim.seat || !has(victim,"断肠"))return;
  const p=g.players[source];
  if(p.life==="dead" || p.silenced)return;
  announce(g,victim.seat,"断肠");
  dropMask(g,p);
  withdrawScars(g,p);
  clearSky(g,p);
  releaseCamp(g,p);
  if(p.strategy!=null)delete p.strategy;
  dropRage(p);
  delete p.resent;
  p.silenced=true;
  if(p.general?.skills.includes("夺锐"))returnSkill(g,p.seat);
  g.deaths.push({victim:victim.seat,credit:source,start:g.transfers.length,stop:g.transfers.length});
}
