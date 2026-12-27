import type {Effect,Game,Option,Player} from "../model.ts";
import {pilotMode} from "../contest/pilot.ts";
import {publicName,seatOrder} from "../rules.ts";
import {statusChange} from "../status.ts";
import {emit,pick} from "../zones.ts";
import {drawN,omit} from "./jobs.ts";

import {has} from "./loadout.ts";
import {fleetSkills,wangJun} from "./fleet-binding.ts";
export {wangJun};

// Trusted owner binding. The dispatcher must issue a fresh state on each play phase,
// including an additional play phase within the same turn.
export function fleetPhase(g:Game,versionKey:string){
  return {versionKey,actor:g.turn.seat,turn:g.turn.number,used:[] as string[]};
}
export function fleet(g:Game,s:ReturnType<typeof fleetPhase>,seq:number,id:string,targets:readonly number[]){
  return g.prompt?.kind==="play" && resolveFleet(g,s,seq,id,targets);
}
function resolveFleet(g:Game,s:ReturnType<typeof fleetPhase>,seq:number,id:string,targets:readonly number[]){
  const {actor}=s, build=id==="sk-4744";
  if(s.versionKey!==wangJun.versionKey || (!build && id!=="sk-4745") || s.used.includes(id) ||
    seq!==g.sequence || g.result || g.turn.phase!=="play" || actor!==g.turn.seat ||
    s.turn!==g.turn.number || g.players[actor].life!=="alive" || g.players[actor].concealed ||
    targets.length<(build?2:1) || new Set(targets).size!==targets.length)return false;
  const order=seatOrder(g,actor).filter(i=>targets.includes(i));
  if(order.length!==targets.length || order.some(i=>{
    const p=g.players[i];
    return p.life!=="alive" || (build?!Object.values(p.equipment).length:!p.linked);
  }))return false;
  s.used.push(id);
  const origin=pilotMode(g,wangJun.versionKey) && g.players[actor].general?.versionKey===wangJun.versionKey ?
    {versionKey:s.versionKey,skillId:id,sourceId:"printed" as const,branchId:"base"}:undefined;
  emit(g,{type:"skill",actor,name:build?"筑舰":"断索",...(origin?{origin}:{})});
  // Remove every link before the first hit. Stack resolves last in first out.
  for(const target of order.slice().reverse()){
    if(build)g.stack.push(drawN(target,1));
    else g.stack.push({kind:"damage",source:actor,target,damage:1,nature:"fire",spread:true});
  }
  if(!build)for(const i of order){
    const p=g.players[i];
    statusChange(g,p,"release",1);
    emit(g,{type:"link",actor:i,active:false});
    if(p.faceDown){
      statusChange(g,p,"faceUp",0);
      emit(g,{type:"flip",actor:i,active:false});
    }
  }
  return true;
}

function candidates(g:Game,id:string){
  return g.players.filter(t=>t.life==="alive" &&
    (id==="sk-4744"?Object.keys(t.equipment).length>0:t.linked));
}

export function fleetActions(g:Game,p:Player){
  if(!pilotMode(g,wangJun.versionKey) || p.general?.versionKey!==wangJun.versionKey ||
     p.life!=="alive" || p.seat!==g.turn.seat || g.turn.phase!=="play")return [];
  return fleetSkills.filter(x=>has(p,x.key) && !g.turn.flags.includes(x.key) &&
    candidates(g,x.id).length>=x.min).map(x=>x.key);
}

export function fleetMenu(g:Game,e:Extract<Effect,{kind:"selectSkill"}>){
  const {actor,name,targets}=e;
  const skill=fleetSkills.find(x=>x.key===name);
  if(!skill || !fleetActions(g,g.players[actor]).includes(name))return false;
  const ready=targets.length>=skill.min;
  const options:Option[]=candidates(g,skill.id).filter(t=>!targets.includes(t.seat)).map(t=>({
    label:publicName(t),target:t.seat,priority:ready?0:1,
    steps:[{...e,targets:[...targets,t.seat]}],
  }));
  if(ready)options.push({label:"确认",priority:2,steps:[{kind:"fleetCommit",actor,name,targets}]});
  pick(g,actor,skill.title+" · 已选 "+targets.length,[...options,omit]);
  return true;
}

export function commitFleet(g:Game,e:Extract<Effect,{kind:"fleetCommit"}>){
  const skill=fleetSkills.find(x=>x.key===e.name);
  if(!skill || !fleetActions(g,g.players[e.actor]).includes(e.name) ||
     !resolveFleet(g,fleetPhase(g,wangJun.versionKey),g.sequence,skill.id,e.targets))
    throw new Error("Invalid fleet selection");
  g.turn.flags.push(e.name);
}
