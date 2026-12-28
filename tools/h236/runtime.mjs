// Copied into the disposable host. Decisions always go through submit.
import {basics,crossed,event236,gift236,isBei,key236,offered} from "./abilities/msgs-236.ts";
import {canGift} from "./ruleset/permissions.ts";
import {beiChoices,has} from "./rules.ts";
import {emit,pick} from "./zones.ts";
import {commit} from "./use.ts";

export function cue(g,actor,branch){
  const origin=event236(branch);
  emit(g,{type:"skill",actor,name:origin.skillId==="sk-3460"?"仁德":"激将",origin});
}
export function give(g,{actor,target,cards,at}){
  const p=g.players[actor];
  const r=gift236({actor,target,cards,at,revision:g.revision,owner:g.turn.seat,
    phase:g.turn.phase,versionKey:p.general.versionKey,skillKey:key236+"/sk-3460",
    flags:g.turn.flags,active:isBei(p.general) && has(p,"仁德") && !g.turn.skipped.includes("play"),
    living:g.players.filter(t=>t.life==="alive").map(t=>t.seat),
    available:p.hand.filter(id=>canGift(g,actor,id))});
  if(!r)throw Error("Stale or illegal 仁德");
  g.turn.flags.push(...r.flags);
  g.stack.push({kind:"beiAfter",actor,unlock:r.unlock},{kind:"gift",actor,target,cards});
}
function choices(g,actor){
  return beiChoices(g,g.players[actor],basics);
}
export function after(g,{actor,unlock}){
  cue(g,actor,"give");
  if(!unlock || g.players[actor].life!=="alive")return;
  const options=choices(g,actor).map(({card,as,target,extra})=>({
    label:as,...(target==null?{}:{target}),
    steps:[{kind:"beiBasic",actor,card,as,target,extra,at:g.revision+1}]}));
  options.push({label:"放弃",steps:[{kind:"beiBasic",actor,at:g.revision+1}]});
  pick(g,actor,"仁德 · 基本牌",options);
}
export function basic(g,e){
  const {actor,as,target,extra,card}=e;
  if(!isBei(g.players[actor].general) || g.turn.seat!==actor || g.turn.phase!=="play" ||
    e.at!==g.revision || !g.turn.flags.includes(crossed) || g.turn.flags.includes(offered))
    throw Error("Expired 仁德 choice");
  if(as && !choices(g,actor).some(a=>a.as===as && a.card===card && a.target===target &&
     JSON.stringify(a.extra)===JSON.stringify(extra)))throw Error("Illegal virtual basic");
  g.turn.flags.push(offered);
  if(!as)return;
  commit(g,{actor,as,card,target,extra,materials:[]},false,actor,true);
  cue(g,actor,as==="酒"?"wine":as==="桃"?"peach":"slash");
}
