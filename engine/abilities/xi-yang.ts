import type {Game,GameEvent,Option,Use} from "../model.ts";
import {pick} from "../zones.ts";
import {canTake} from "../ruleset/permissions.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {announceEnvy,beginPlan,chooseAid,finishPlan,mirrorAid,planResult,xiOwner} from "./msgs-3956.ts";
import {danlao,jilei,jileiBlocked,mayDanlao,yangOwner} from "./msgs-4084.ts";
import type {BanFamily} from "./msgs-4084.ts";

export type XYStep={kind:"xy";actor:number}&(
  {stage:"open"|"outcome"}|{stage:"choose";target:number}|
  {stage:"mirror"|"askPlan"|"askBan";event:GameEvent}|
  {stage:"judge";event:GameEvent;accept:boolean}|
  {stage:"finish";target:number;card:number|null}|
  {stage:"envy";card:number}|
  {stage:"askTrick"|"avoid";use:Use}|
  {stage:"ban";event:GameEvent;family:BanFamily|null});

export function xyOpen(g:Game){
  const p=g.players.find(p=>xiOwner(g,p.seat,1));
  if(p && !g.xi3956)g.stack.push({kind:"xy",stage:"open",actor:p.seat});
}
export function xyHit(g:Game,event:GameEvent){
  if((!g.scenario.identity && g.scenario.ranked?.versionKey!=="msgs-3956-classic") || (event.type!=="damage" && event.type!=="heal"))return;
  const actor=event.actor;
  if(g.xi3956?.target===actor)g.stack.push({kind:"xy",stage:"mirror",actor:g.xi3956.actor,event});
  if(event.type!=="damage")return;
  // Eligibility rechecked on resolution, after the dying window closes.
  const version=g.players[actor].general?.versionKey;
  if(version==="msgs-3956-classic")for(let n=0;n<event.amount;n++)
    g.stack.push({kind:"xy",stage:"askPlan",actor,event});
  if(version==="msgs-4084-classic" && event.source!=null)
    g.stack.push({kind:"xy",stage:"askBan",actor,event});
}
export function xyTrick(g:Game,use:Use){
  if(use.target!=null && mayDanlao(g,use.target,use))
    g.stack.push({kind:"xy",stage:"askTrick",actor:use.target,use});
}
export function xyResult(g:Game,actor:number,card:number){
  if(planResult(g,actor,card))g.stack.push({kind:"xy",stage:"outcome",actor});
}
export function xyEnvy(g:Game,actor:number,card:number){
  if(!xiOwner(g,actor,0))return false;
  pick(g,actor,"天妒 · "+label(g,card),[
    {label:"获得判定牌",priority:2,steps:[{kind:"xy",actor,stage:"envy",card}]},omit]);
  return true;
}
export function xyStep(g:Game,e:XYStep){
  const {actor}=e;
  switch(e.stage){
    case "open":
      pick(g,actor,"先辅 · 选择其他角色",g.players.filter(p=>p.seat!==actor && p.life==="alive")
        .map(p=>targetOption(p,[{kind:"xy",actor,stage:"choose",target:p.seat}])));
      break;
    case "choose":if(!chooseAid(g,actor,e.target))throw Error("Invalid 先辅");break;
    case "mirror":mirrorAid(g,actor,e.event);break;
    case "askPlan":
      if(xiOwner(g,actor,2) && g.xi3956 && !g.xi3956.plan)
        pick(g,actor,"筹策 · 是否判定",[
          {label:"判定",priority:2,steps:[{...e,stage:"judge",accept:true}]},
          {label:"放弃",steps:[{...e,stage:"judge",accept:false}]}]);
      break;
    case "judge":
      if(!beginPlan(g,actor,e.event,e.accept))throw Error("Invalid 筹策");
      break;
    case "envy":
      if(!announceEnvy(g,actor,e.card))throw Error("Invalid 天妒");
      break;
    case "outcome":{
      const state=g.xi3956;
      if(!state || !xiOwner(g,actor,2))return;
      const opts:Option[]=[];
      for(const p of g.players){
        if(p.life!=="alive")continue;
        const target=p.seat;
        const step=(card:number|null):XYStep=>({kind:"xy",actor,stage:"finish",target,card});
        if(state.plan==="red"){
          opts.push(targetOption(p,[step(null)],target===state.target?3:1));
        }else{
          const add=(card:number|null,what:string)=>{
            if(!canTake(g,actor,target,false,card))return;
            const option=targetOption(p,[step(card)],actor===target?-2:1);
            option.label+=" · "+what;
            if(card!==null)option.card=card;
            opts.push(option);
          };
          if(target===actor){
            for(const id of p.hand)if(!jileiBlocked(g,actor,id))add(id,label(g,id));
          }else if(p.hand.length)add(null,"随机手牌");
          for(const id of Object.values(p.equipment))add(id,label(g,id));
          for(const d of p.delays)add(d.card,label(g,d.card));
        }
      }
      if(opts.length)pick(g,actor,state.plan==="red"?"筹策 · 选择摸牌者":"筹策 · 弃置一张牌",opts);
      else delete state.plan;
      break;
    }
    case "finish":
      if(!finishPlan(g,actor,e.target,e.card))throw Error("Invalid 筹策 target");
      break;
    case "askTrick":
      if(mayDanlao(g,actor,e.use))pick(g,actor,"啖酪 · 摸一张牌并令此锦囊对你无效",[
        {label:"发动",priority:1,steps:[{...e,stage:"avoid"}]},omit]);
      break;
    case "avoid":
      if(!danlao(g,actor,e.use,true))throw Error("Invalid 啖酪");
      break;
    case "askBan":{
      if(!yangOwner(g,actor,1) || e.event.type!=="damage" || e.event.source==null ||
        g.players[e.event.source].life!=="alive")break;
      const opts:Option[]=(["基本","锦囊","装备"] as const).map(family=>({
        label:family,priority:family==="基本"?2:1,steps:[{...e,stage:"ban",family}]}));
      pick(g,actor,"鸡肋 · 声明手牌类别",[...opts,{label:"放弃",steps:[{...e,stage:"ban",family:null}]}]);
      break;
    }
    case "ban":
      if(!jilei(g,actor,e.event,e.family))throw Error("Invalid 鸡肋");
      break;
  }
}
