import {parityAction} from "./training.ts";
import { enqueueEffects } from "../atomic/stack.ts";
import {atom} from "../atomic/commands.ts";
import type { Seat } from "../cards.ts";
import type { Game,Option,Player } from "../model.ts";
import { has,seatOrder } from "../rules.ts";
import { canTake } from "../ruleset/permissions.ts";
import { zoneOptions } from "../use.ts";
import { pick } from "../zones.ts";
import { linkUp } from "./chain.ts";
import { spent,spendOnce } from "./filters.ts";
import { announce,discardOne,label,omit,targetOption,wounds } from "./jobs.ts";
import { cost,payment } from "./payment.ts";

export type Strategy={kind:"strategy";actor:Seat} & (
  {name:"摧克"|"追击"|"齐攻"|"卸甲"} |
  {name:"首击"|"弃牌"|"点火";target:Seat} |
  {name:"绽火"|"列阵";chosen:readonly Seat[]}
);

// A decision has at most one commitment. Intermediate selections live
// only inside the choosing seat's continuation, never on the player.
export type Stratagem={actor:Seat;kind:"奇袭"|"横置"|"齐攻"|"绽火"|"点火";targets:readonly Seat[]};
export type Fireline={actor:Seat;targets:readonly Seat[];next:number};

export function earnStrategy(g:Game,actor:Seat,amount:number) {
  const p=g.players[actor];
  if(!has(p,"军略") || p.life==="dead" || !amount)return;
  p.strategy=(p.strategy??0)+amount;
  announce(g,actor,"军略");
}

const eligible=(p:Player)=>p.life==="alive" && p.linked;
export function canKindle(g:Game,p:Player) {
  return !!p.strategy && has(p,"绽火") && !spent(p,"绽火") && g.players.some(eligible);
}

function stripOne(g:Game,p:Player,target:Seat){
  if(g.players[target].life!=="alive")return;
  const opts=zoneOptions(g,p.seat,target,false);
  if(p.seat!==target){pick(g,p.seat,"摧克 · 弃一张牌",opts);return}
  // A hand is opaque to an opponent. An owner choosing their own card
  // can identify it and still has to respect discard permissions.
  const own=opts.filter(o=>!o.steps.some(s=>s.kind==="take" && s.card===null));
  for(const card of p.hand)if(canTake(g,target,target,false,card))
    own.push({label:label(g,card),card,steps:[discardOne(target,card)]});
  pick(g,target,"摧克 · 弃一张牌",own);
}

function chooseLine(g:Game,p:Player,chosen:readonly Seat[]){
  const actor=p.seat,n=p.strategy??0;
  if(!canKindle(g,p))return;
  const opts:Option[]=[];
  if(chosen.length<n)for(const t of g.players)if(eligible(t) && !chosen.includes(t.seat)){
    opts.push(targetOption(t,[{kind:"strategy",name:"绽火",actor,chosen:[...chosen,t.seat]}],
      p.team===t.team?-1:2+Object.keys(t.equipment).length));
  }
  const confirm:Strategy={kind:"strategy",name:"列阵",actor,chosen};
  if(!opts.length){enqueueEffects(g,confirm);return}
  if(chosen.length)opts.push({label:"确定",priority:1,steps:[confirm]});
  pick(g,actor,"绽火 · "+chosen.length+"/"+n,[...opts,omit]);
}

function stripLine(g:Game,p:Player){
  const b=g.fireline,actor=p.seat;
  if(!b || b.actor!==actor)throw Error("Missing fire line");
  if(b.next<b.targets.length){
    const target=b.targets[b.next],t=g.players[target];
    (g.disarms??=[]).push(g.transfers.length);
    g.fireline={...b,next:b.next+1};
    enqueueEffects(g,{kind:"strategy",actor,name:"卸甲"});
    // One simultaneous loss per seat. Finish triggered choices (including
    // a treasure's cargo and armor recovery) before inspecting the next.
    if(t.life==="alive")payment(g,cost(target,"绽火",Object.values(t.equipment)));
    return;
  }
  const living=b.targets.map(i=>g.players[i]).filter(t=>t.life==="alive");
  if(p.life!=="alive" || !living.length){delete g.fireline;return}
  pick(g,actor,"绽火 · 选择火焰伤害目标",living.map(t=>targetOption(t,[
    {kind:"strategy",name:"点火",actor,target:t.seat}],p.team===t.team?-1:1)));
}

export function strategy(g:Game,e:Strategy){
  const {actor}=e,p=g.players[actor],marks=p.strategy??0;
  if(e.name==="卸甲"){stripLine(g,p);return}
  if(p.life!=="alive")return;
  switch(e.name){
    case "摧克":{
      if(!has(p,e.name))return;
      const opts=g.players.filter(t=>t.life==="alive").map(t=>targetOption(t,[
        {kind:"strategy",actor,name:"首击",target:t.seat}],t.team===p.team?-1:1));
      pick(g,actor,e.name+" · "+parityAction(marks).caption,[...opts,omit]);
      break;
    }
    case "首击":{
      const {target}=e;
      const action=parityAction(marks);
      g.stratagem={actor,kind:action.wire,targets:[target]};
      announce(g,actor,"摧克");
      enqueueEffects(g,{kind:"strategy",actor,name:"追击"});
      if(action.mode==="damage")enqueueEffects(g,wounds(actor,target));
      else{
        enqueueEffects(g,{kind:"strategy",actor,name:"弃牌",target});
        linkUp(g,g.players[target]);
      }
      break;
    }
    case "弃牌":stripOne(g,p,e.target);break;
    case "追击":
      // Check again after all reactions. Seven marks plus a successful
      // opening strike can buy a volley on this very phase.
      if(has(p,"摧克") && marks>7 && g.players.some(t=>t!==p && t.life==="alive"))
        pick(g,actor,"摧克 · 移去全部军略",[{label:"伤害所有其他角色",priority:1,
          steps:[{kind:"strategy",actor,name:"齐攻"}]},omit]);
      break;
    case "齐攻":{
      const targets=seatOrder(g,actor).filter(i=>i!==actor && g.players[i].life==="alive");
      g.stratagem={actor,kind:"齐攻",targets};
      p.strategy=0;
      announce(g,actor,"摧克");
      for(const target of targets.slice().reverse())enqueueEffects(g,wounds(actor,target));
      break;
    }
    case "绽火":chooseLine(g,p,e.chosen);break;
    case "列阵":{
      const targets=seatOrder(g,actor).filter(i=>e.chosen.includes(i) && eligible(g.players[i]));
      if(!canKindle(g,p) || !targets.length || targets.length>marks || targets.length!==e.chosen.length)
        throw Error("Invalid fire line");
      g.stratagem={actor,kind:"绽火",targets};
      g.fireline={actor,targets,next:0};
      spendOnce(p,"绽火");
      p.strategy=0;
      announce(g,actor,"绽火");
      stripLine(g,p);
      break;
    }
    case "点火":{
      const b=g.fireline;
      if(!b || b.actor!==actor || b.next!==b.targets.length || !b.targets.includes(e.target) ||
          g.players[e.target].life!=="alive")throw Error("Invalid fire target");
      delete g.fireline;
      g.stratagem={actor,kind:"点火",targets:[e.target]};
      enqueueEffects(g,atom.damage(actor,e.target,1,"fire",true));
      break;
    }
  }
}
