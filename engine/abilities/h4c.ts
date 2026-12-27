import type {Game,Player,Effect,Option,Phase,Use,DamageEffect,Action,Judge} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {caoRui,mingTargets,mingjian,open2325,restore2325,result2325,allies2325,xingshuai,aid2325} from "./msgs-2325.ts";
import {zhongYao,assist2593,forms2593,paid2593,zuoding} from "./msgs-2593.ts";
import {pair1532,mayGui,guizao,jiyuCards,jiyuTargets,jiyu,blocked1532} from "./msgs-1532.ts";

export type H4CStep={kind:"h4c";actor:number}&(
  {stage:"hurt";seq:number;target?:number} |
  {stage:"summon"|"invoke";allies:number[]} |
  {stage:"aid"|"help";target:number} |
  {stage:"offer";use:Use;targets:number[];target?:number} |
  {stage:"gui";choice?:"draw"|"heal"} |
  {stage:"give"|"discard";target:number;id?:number});
export const beginC=open2325;
export const formsC=forms2593;
export const blockedC=blocked1532;
export function paidC(g:Game,a:Action){paid2593(g,a)}
export function judgeC(g:Game,j:Judge,id:number):Effect[]{return result2325(g,j,id)}
export function activeC(g:Game,p:Player):string[]{
  if(mingTargets(g,p).length)return [caoRui.skills[1]];
  if(jiyuTargets(g,p).length)return [pair1532.skills[1]];
  return [];
}
export function activateC(g:Game,p:Player,name:string){
  const actor=p.seat;
  if(!activeC(g,p).includes(name))return false;
  const give=name===caoRui.skills[1];
  const opts=(give?mingTargets:jiyuTargets)(g,p).map(t=>targetOption(t,
    [{kind:"h4c",actor,stage:give?"give":"discard",target:t.seat}],t===p?-1:1));
  pick(g,actor,give?"明鉴 · 交给其他角色":"讥谀 · 令一名角色弃牌",[...opts,omit]);
  return true;
}
export function phaseC(g:Game,phase:Phase){
  if(phase==="play")g.turn.flags=g.turn.flags.filter(f=>f!=="jiyu/stop" && !f.startsWith("zuoding/hurt/"));
}
export function endDiscardC(g:Game){
  const actor=g.turn.seat;
  if(mayGui(g,g.players[actor]))g.stack.push({kind:"h4c",stage:"gui",actor});
}
export function damageC(g:Game,e:DamageEffect,amount:number){
  const actor=e.target;
  if(amount>0 && g.turn.phase==="play" && g.players.some(p=>p.general?.versionKey===zhongYao.versionKey))
    g.turn.flags.push("zuoding/hurt/"+actor);
  if(g.players[actor].general?.versionKey!==caoRui.versionKey)return;
  const hit=g.events.findLast(x=>x.type==="damage" && x.actor===actor && x.amount===amount);
  if(hit)g.stack.push({kind:"h4c",stage:"hurt",actor,seq:hit.seq});
}
export function dyingC(g:Game,p:Player){
  const allies=allies2325(g,p);
  if(allies.length)g.stack.push({kind:"h4c",actor:p.seat,stage:"summon",allies});
}
export function useC(g:Game,u:Use,list:number[]){
  const p=g.players.find(p=>p.general?.versionKey===zhongYao.versionKey);
  if(p && assist2593(g,p.seat,u,list).length)
    g.stack.push({kind:"h4c",stage:"offer",actor:p.seat,use:{...u},targets:list.slice()});
}
export function stepC(g:Game,e:H4CStep){
  const {actor}=e,p=g.players[actor];
  if(!p || p.life==="dead" || g.result)return;
  switch(e.stage){
    case "hurt":{
      if(p.life!=="alive" || p.concealed || p.silenced)break;
      if(e.target!=null){restore2325(g,actor,e.seq,e.target);break}
      const opts=g.players.filter(t=>t.life==="alive").map(t=>targetOption(t,[{...e,target:t.seat}],t===p?2:1));
      pick(g,actor,"恢拓 · 选择判定者",[...opts,omit]);break;
    }
    case "summon":
      if(allies2325(g,p).length)pick(g,actor,"兴衰",[{label:"召集魏将",priority:2,steps:[{...e,stage:"invoke"}]},omit]);
      break;
    case "invoke":
      if(xingshuai(g,actor,g.sequence,true))
        for(const target of e.allies.slice().reverse())g.stack.push({kind:"h4c",actor,stage:"aid",target});
      break;
    case "aid":
      if(g.players[e.target]?.life==="alive")pick(g,e.target,"兴衰 · 是否救援",[
        {label:"令主公回复体力，濒死结算后受伤",steps:[{...e,stage:"help"}]},omit]);
      break;
    case "help":aid2325(g,actor,e.target,true);break;
    case "offer":{
      if(e.target!=null){zuoding(g,actor,e.use,e.targets,g.sequence,e.target);break}
      const opts=assist2593(g,actor,e.use,e.targets).map(i=>targetOption(g.players[i],[{...e,target:i}]));
      if(opts.length)pick(g,actor,"佐定 · 选择摸牌者",[...opts,omit]);
      break;
    }
    case "gui":{
      if(e.choice){guizao(g,actor,g.sequence,e.choice);break}
      if(!mayGui(g,p))break;
      const opts:Option[]=[{label:"摸一张牌",priority:1,steps:[{...e,choice:"draw"}]}];
      if(p.hp<p.maxHp)opts.push({label:"回复一点体力",priority:2,steps:[{...e,choice:"heal"}]});
      pick(g,actor,"瑰藻",[...opts,omit]);break;
    }
    case "give":mingjian(g,actor,g.sequence,e.target);break;
    case "discard":{
      if(e.id!=null){jiyu(g,actor,e.target,g.sequence,e.id);break}
      const opts:Option[]=jiyuCards(g,e.target).map(card=>({card,label:label(g,card),steps:[{...e,id:card}]}));
      if(opts.length)pick(g,e.target,"讥谀 · 弃置一张手牌",opts);
      break;
    }
  }
}
