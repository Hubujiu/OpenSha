import type {Game,Use,Option} from "../model.ts";
import {useTimings} from "../model.ts";
import {def,pick} from "../zones.ts";
import {label} from "./jobs.ts";
import {ma,huang} from "./h207-binding.ts";
import {bindMa,finishTieqi,openTieqi,pickTieqi,takeTieqi,tieqiChoices,tieqiLoot} from "./msgs-3521.ts";
import {bindHuang,recordLiegong,openLiegong,finishLiegong} from "./msgs-3525.ts";

export type Window={serial:number;rider?:ReturnType<typeof bindMa>;bow?:ReturnType<typeof bindHuang>};
export type Choice={kind:"h207"} & (
  {stage:"offer";use:Use;accept:boolean}|
  {stage:"plan";actor:number;plan:"raid"|"draw"}|
  {stage:"loot";card:number|null});
export function startH207(g:Game){
  if(!g.scenario.identity)return;
  if(g.h207){
    if(g.h207.rider)for(const p of g.players)delete p.mountedSilence;
    return;
  }
  for(const p of g.players){
    if(p.general?.versionKey===ma)(g.h207??={serial:0}).rider=bindMa(ma,p.seat);
    if(p.general?.versionKey===huang)(g.h207??={serial:0}).bow=bindHuang(huang,p.seat);
  }
}
export function onTiming(g:Game,u:Use,point:string){
  const {bow,rider}=g.h207!;
  const id=u.h207Id;
  if(id==null)return;
  if(point===useTimings[11]){
    if(bow)finishLiegong(g,bow,id);
    if(rider)finishTieqi(g,rider,id);
  }
  if(bow && (point===useTimings[1] || point===useTimings[5]))
    recordLiegong(g,bow,u,point===useTimings[1]?"use":"target");
  if(point!==useTimings[4] || u.target==null || g.players[u.target].life!=="alive")return;
  const effect=def(g,u).effect;
  if(effect.kind!=="attack" || effect.aim!=="other" ||
     (u.actor!==bow?.actor && u.actor!==rider?.actor) || bow?.actor===u.actor && u.chosen && u.chosen.length>1)return;
  pick(g,u.actor,bow?.actor===u.actor?"烈弓":"铁骑",[true,false].map(accept=>({
    label:accept?"发动":"放弃",steps:[{kind:"h207",stage:"offer",use:u,accept}]})));
}
// Stack entries are shared with the preceding revision. Replace only the
// scheduled target for this use, never mutate a suspended match in place.
function replaceTarget(g:Game,u:Use){
  const i=g.stack.findIndex(e=>e.kind==="target" && e.use.h207Id===u.h207Id && e.use.target===u.target);
  if(i<0)throw Error("Missing marked target");
  g.stack[i]={kind:"target",use:u};
}
function planMenu(g:Game,actor:number){
  const s=g.h207!.rider!;
  const opts:Option[]=tieqiChoices(g,s,actor).map(plan=>({
    label:(actor===s.actor?"":"防备")+(plan==="raid"?"直取敌营":"扰阵疲敌"),
    steps:[{kind:"h207",stage:"plan",actor,plan}]}));
  pick(g,actor,"铁骑 · 谋弈",opts);
}
export function resolveH207(g:Game,e:Choice){
  const {bow,rider:s}=g.h207!;
  if(e.stage==="offer"){
    const u=e.use,id=u.h207Id!;
    if(bow?.actor===u.actor){
      const result=openLiegong(g,bow,g.revision,id,u,e.accept);
      if(result)replaceTarget(g,result.use);
      return;
    }
    if(!s || !openTieqi(g,s,g.revision,id,u,e.accept))return;
    g.players[u.target!].mountedSilence=true;
    replaceTarget(g,{...u,unanswerable:true});
    return planMenu(g,s.actor);
  }
  if(!s)throw Error("Missing rider");
  if(e.stage==="loot"){
    if(!takeTieqi(g,s,g.revision,s.actor,e.card))throw Error("Expired loot");
    return;
  }
  const decision=pickTieqi(g,s,g.revision,e.actor,e.plan);
  if(!decision)throw Error("Expired plan");
  if(!decision.event)return planMenu(g,s.pending!.target);
  const loot:Option[]=tieqiLoot(g,s,s.actor).map(card=>({
    label:card===null?"随机手牌":label(g,card),steps:[{kind:"h207",stage:"loot",card}]}));
  if(loot.length)pick(g,s.actor,"铁骑 · 获得牌",loot);
}
