import type {Game} from "../model.ts";
import {seatOrder} from "../rules.ts";
import {statusChange} from "../status.ts";
import {emit} from "../zones.ts";
import {announce,drawN} from "./jobs.ts";

export const wangJun={versionKey:"msgs-4743-classic",skillIds:["sk-4744","sk-4745"]} as const;

// Trusted owner binding. The dispatcher must issue a fresh state on each play phase,
// including an additional play phase within the same turn.
export function fleetPhase(g:Game,versionKey:string){
  return {versionKey,actor:g.turn.seat,turn:g.turn.number,used:[] as string[]};
}
export function fleet(g:Game,s:ReturnType<typeof fleetPhase>,seq:number,id:string,targets:readonly number[]){
  const {actor}=s, build=id==="sk-4744";
  if(s.versionKey!==wangJun.versionKey || (!build && id!=="sk-4745") || s.used.includes(id) ||
    g.prompt?.kind!=="play" || seq!==g.sequence || g.result || g.turn.phase!=="play" || actor!==g.turn.seat ||
    s.turn!==g.turn.number || g.players[actor].life!=="alive" || g.players[actor].concealed ||
    targets.length<(build?2:1) || new Set(targets).size!==targets.length)return false;
  const order=seatOrder(g,actor).filter(i=>targets.includes(i));
  if(order.length!==targets.length || order.some(i=>{
    const p=g.players[i];
    return p.life!=="alive" || (build?!Object.values(p.equipment).length:!p.linked);
  }))return false;
  s.used.push(id);
  announce(g,actor,build?"筑舰":"断索");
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
