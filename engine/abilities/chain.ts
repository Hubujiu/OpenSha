import { enqueueEffects } from "../atomic/stack.ts";
import {hostStatus} from "../atomic/status-boundaries.ts";
import {applyDraw} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { Seat,Nature } from "../cards.ts";
import type { Game,Player,Option } from "../model.ts";
import { has } from "./loadout.ts";
import { seatOrder } from "../rules.ts";
import { statusChange } from "../status.ts";
import {pick} from "../zones.ts";
import { announce,drawN,loseOne,others,targetOption } from "./jobs.ts";

export type LinkedEffect={kind:"chain";actor:Seat} & (
  {name:"龙怒"|"结营"} |
  {name:"变色";yin:boolean} |
  {name:"横置";target:Seat} |
  {name:"同袍";chosen:readonly Seat[]}
);

export function linkUp(g:Game,t:Player){
  if(t.life!=="alive" || t.linked)return;
  if(has(t,"谦节")){announce(g,t.seat,"谦节");return}
  hostStatus(g,t.seat,"trainingLink");
}

export function releaseChain(g:Game,p:Player,nature:Nature) {
  if(g.scenario.training && has(p,"结营"))return;
  if(nature==="normal")throw Error("Cannot propagate normal damage");
  statusChange(g,p.seat,"release",nature);
}

export function chain(g:Game,e:LinkedEffect){
  const {actor}=e,p=g.players[actor];
  if(p.life!=="alive")return;
  switch(e.name){
    case "龙怒":{
      if(!has(p,e.name))return;
      const yin=!!p.yin;
      p.yin=!yin;
      g.rotated=actor;
      announce(g,actor,e.name);
      enqueueEffects(g,{kind:"chain",actor,name:"变色",yin},
        yin?atom.loseMaxHp(actor,1):loseOne(actor));
      break;
    }
    case "变色":{
      const n=e.yin?p.hp:p.maxHp-p.hp;
      if(n>0)applyDraw(g,atom.draw(p.seat,n));
      g.turn.fury=e.yin?"thunder":"fire";
      break;
    }
    case "结营":{
      if(!has(p,e.name))return;
      const options=others(g,p).filter(t=>!t.linked).map(t=>targetOption(t,[
        {kind:"chain",actor,name:"横置",target:t.seat},
      ],t.team===p.team?1:0));
      if(options.length)pick(g,actor,"结营 · 横置一人",options);
      break;
    }
    case "横置":
      announce(g,actor,"结营");
      enqueueEffects(g,{kind:"chain",actor,name:"同袍",chosen:[]});
      linkUp(g,g.players[e.target]);
      break;
    case "同袍":{
      const order=seatOrder(g,g.turn.seat);
      const opts:Option[]=[];
      for(const i of order){
        const t=g.players[i];
        if(t.linked && !e.chosen.includes(i))opts.push(targetOption(t,[
          {...e,chosen:[...e.chosen,i]}],p.team===t.team?2:-1));
      }
      const steps=order.filter(i=>e.chosen.includes(i)).map(i=>drawN(i,1));
      if(!opts.length){enqueueEffects(g,...steps.reverse());return}
      if(steps.length)opts.push({label:"完成",steps});
      pick(g,actor,"结营 · 选择摸牌角色",opts);
      break;
    }
  }
}
