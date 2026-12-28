import {tricks} from "../engine/abilities/msgs-2161.ts";
import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {rankedFourthPilot} from "../standard/contest.ts";
import {fourth,rankedFourth} from "../engine/abilities/h3-fourth.ts";
export const cases=fourth.flatMap(h=>[false,...(rankedFourth.some(t=>t.versionKey===h.versionKey)?[true]:[])].map(pairs=>({
  ...h,pairs,mode:pairs?rankedFourthPilot(h.versionKey):pilotIdentity(5,h.versionKey)
})));
export function decideFourth(g:Game,version:string,variant=0){
  const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft && index>=0)return v.actions[index];
  const q=v.prompt;
  if(version==="msgs-2161-classic" && q?.kind==="pick"){
    if(variant===12 && [6,9].includes(g.revision))return v.actions.at(-1)!;
    if(variant===13 && q.title==="奇策 · 铁索连环")return v.actions[1];
    if(q.title==="奇策 · 普通锦囊"){
      const i=q.options.findIndex(o=>o.label===tricks[variant===13?5:variant%11]);
      return v.actions[i<0?0:i];
    }
    if(q.title==="智愚" && variant===11)return v.actions.at(-1)!;
    if(q.title.startsWith("奇策") || q.title.startsWith("智愚"))return v.actions[0];
  }
  if(version==="msgs-2217-classic" && q?.kind==="pick"){
    if(q.title==="恂恂")return v.actions[variant===1?1:0];
    if(q.title==="忘隙")return v.actions[variant===2 || (variant===4 && g.revision===13)?1:0];
    if(q.title==="恂恂 · 依次放置")return variant===3?v.actions.at(-1)!:v.actions[0];
  }
  if(version==="msgs-1983-classic" && q?.kind==="pick"){
    if((variant===21 && g.revision===16) || (variant===23 && g.revision===17) ||
      (variant===24 && [6,9,13,15].includes(g.revision)))return v.actions.at(-1)!;
    if(q.title==="决助 · 坐骑栏" || q.title==="援护 · 宝物")return v.actions[variant%2];
    if(q.title==="决助 · 飞影" || q.title==="援护 · 目标")return v.actions[q.options[1]?.target!=null?1:0];
    if(q.title==="援护 · 装备"){
      const i=q.options.findIndex(o=>o.card===161);
      return v.actions[i<0?0:i];
    }
    if(q.title.startsWith("援护"))return v.actions[0];
  }
  if(version==="msgs-2224-classic"){
    if(variant===92 && q?.kind==="play" && g.players[q.actor].general?.versionKey!==version)
      return v.actions.find(a=>a.type==="end")!;
    if(q?.kind==="pick" && ((variant===91 && q.title.startsWith("骁果 ·")) ||
      (variant===93 && q.title==="骁果" && g.revision===26)))return v.actions.at(-1)!;
  }
  if(version==="msgs-2731-classic" && (variant===81 || variant===82) && g.players[g.prompt!.actor].general?.versionKey===version){
    if(variant===82 && g.revision===41 && q?.kind==="pick" && q.title.startsWith("慎断"))return v.actions.at(-1)!;
    if(q?.kind==="play")return v.actions.find(a=>a.type==="end")!;
    if(q?.kind==="discard")return v.actions.find(a=>a.type==="discard" &&
      g.scenario.cards[a.card].family==="基本" && "♠♣".includes(g.scenario.cards[a.card].suit))??chooseBotAction(v);
  }
  if(q?.kind==="pick" && /^(骁果|峻刑|御策|精策|司敌|定品|法恩|慎断|勇略|千驹|倾袭|恢拓|兴衰|佐定|瑰藻|明鉴|讥谀)/.test(q.title)){
    if(variant%2 && /选择后果|倾袭 · 弃置/.test(q.title))return v.actions.at(-1)!;
    if(variant%2 && q.title==="瑰藻" && q.options[1]?.label==="回复一点体力")return v.actions[1];
    return v.actions[0];
  }
  if(version==="msgs-3338-classic" && variant===7){
    const chain=v.actions.find(a=>a.type==="play" && v.scenario.cards[a.card].name==="铁索连环");
    if(chain)return chain;
  }
  if(variant===4 && version==="msgs-1532-classic" && g.players[g.prompt!.actor].general?.versionKey===version){
    if(q?.kind==="play")return v.actions.find(a=>a.type==="end")!;
    if(q?.kind==="discard")return v.actions.find(a=>a.type==="discard" && !(g.turn.scraps??[]).some(i=>v.scenario.cards[i].suit===v.scenario.cards[a.card].suit))??v.actions[0];
  }
  const skill=v.actions.find(a=>a.type==="activate" && a.name.startsWith(version+"/"));
  if(skill && !(variant===3 && version==="msgs-1532-classic"))return skill;
  if(version==="msgs-2593-classic"){
    for(const as of ["桃","闪","酒",["杀","火杀","雷杀"][variant%3],"杀"])
      for(const a of v.actions)if((a.type==="play" || a.type==="respond") && a.as===as)return a;
  }
  return chooseBotAction(v);
}
export function fourthAt(key:string,pairs:boolean,seed:number,stop:number,variant=0){
  const entry=cases.find(c=>c.versionKey===key && c.pairs===pairs)!;
  let m=newMatch(entry.mode,seed);
  while(m.state.revision<stop)m=submit(m,decideFourth(m.state,key,variant));
  return m;
}
