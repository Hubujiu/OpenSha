import type {Game,Option,Player,Reply,Response,Use} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {guansha,jiyu14393,louCosts,louGui,sandCards,used14393} from "./msgs-14393.ts";
import {canSpend,dengAi,grow16130,payRaid,resolveRaid,lost16130,raidCosts,paidTargets,spend16130,track16130} from "./msgs-16130.ts";
export type H5CStep={kind:"h5c";actor:number}&(
  {stage:"cost";id:number}|
  {stage:"spend";n:number;targets:number[];done?:boolean}|
  {stage:"endturn"}|
  {stage:"payRaid";id:number|null}|
  {stage:"raid";id:number;targets:number[];done?:boolean});
export function beginC5(g:Game){
  const p=g.players.find(t=>t.general?.versionKey===dengAi.versionKey);
  if(p)grow16130(g,p);
}
export function endPlayC5(g:Game){guansha(g,g.turn.seat,g.sequence,true)}
export function endTurnC5(g:Game){
  const p=g.players.find(t=>t.general?.versionKey===dengAi.versionKey);
  if(p)g.stack.push({kind:"h5c",stage:"endturn",actor:p.seat});
}
export function useC5(g:Game,u:Use,list:number[]){used14393(g,u);track16130(g,u,list)}
export function responseC5(g:Game,q:Response,a:Reply|null){
  if(a && (q.kind==="evade" || q.kind==="counter"))used14393(g,a);
}
export function lossC5(g:Game,p:Player,id:number){lost16130(g,p,id)}
export function activeC5(g:Game,p:Player){
  const out:string[]=[];
  if(louCosts(g,p).length)out.push(louGui.skills[1]);
  if(sandCards(g,p).length)out.push(louGui.skills[0]);
  if(canSpend(g,p))out.push(dengAi.skills[0]);
  return out;
}
export function activateC5(g:Game,p:Player,name:string){
  const actor=p.seat;
  if(name===louGui.skills[1] && louCosts(g,p).length){
    const opts:Option[]=louCosts(g,p).map(card=>({card,label:label(g,card),steps:[{kind:"h5c",actor,stage:"cost",id:card}]}));
    pick(g,actor,"急御 · 弃一张手牌",[...opts,omit]);return true;
  }
  if(name===dengAi.skills[0] && canSpend(g,p)){
    const opts:Option[]=[];
    for(let n=p.strategy!;n>0;n--)opts.push({label:"消耗 "+n+" 点",priority:n,steps:[
      {kind:"h5c",actor,stage:"spend",n,targets:[]}]});
    pick(g,actor,"屯田 · 消耗蓄力",[...opts,omit]);return true;
  }
  return false;
}
export function stepC5(g:Game,e:H5CStep){
  const {actor}=e,p=g.players[actor];
  if(g.result || p.life!=="alive")return;
  switch(e.stage){
    case "cost":jiyu14393(g,actor,g.sequence,e.id);return;
    case "endturn":{
      const opts:Option[]=raidCosts(g,p).map(id=>({label:id==null?"随机手牌":label(g,id),card:id??undefined,
        priority:1,steps:[{kind:"h5c",actor,stage:"payRaid",id}]}));
      if(opts.length)pick(g,actor,"急袭 · 弃置当前角色一张牌",[...opts,omit]);
      return;
    }
    case "payRaid":{
      const depth=g.stack.length,id=payRaid(g,actor,g.sequence,e.id);
      if(id===undefined)throw Error("Invalid raid cost");
      g.stack.splice(depth,0,{kind:"h5c",actor,stage:"raid",id,targets:[]});
      return;
    }
    case "spend":
    case "raid":{
      const pool=(e.stage==="spend"?g.players.filter(t=>t.life==="alive"):paidTargets(g,p,e.id))
        .filter(t=>!e.targets.includes(t.seat));
      if(e.done || !pool.length || e.stage==="spend" && e.targets.length===e.n){
        if(e.stage==="spend")spend16130(g,actor,g.sequence,e.n,e.targets);
        else if(!resolveRaid(g,actor,e.id,e.targets))throw Error("Invalid raid targets");
        return;
      }
      const opts=pool.map(t=>targetOption(t,[{...e,targets:[...e.targets,t.seat]}],t===p?2:1));
      if(e.targets.length)opts.push({label:"确定",steps:[{...e,done:true}]});
      pick(g,actor,e.stage==="spend"?"屯田 · 选择角色":"急袭 · 选择目标",e.stage==="spend"?[...opts,omit]:opts);
    }
  }
}
