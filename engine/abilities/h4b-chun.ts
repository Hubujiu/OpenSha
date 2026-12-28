import type {Game,Player} from "../model.ts";
import {chunHero,chunSkill,chunRange} from "./h4b-chun-binding.ts";
import {owner,publish,ballot} from "./pilot-contract.ts";
import {owned,label,drawN,targetOption} from "./jobs.ts";
import {canDuel,threatens} from "../rules.ts";
import {detach,emit} from "../zones.ts";
import {discard} from "../movement.ts";

export type ChunStep={kind:"chun";actor:number}&(
  {stage:"pay";cost:number;selected:readonly number[]} |
  {stage:"offer"} | {stage:"slash";target:number});

export const canChun=(g:Game,p:Player)=>owner(g,p,chunSkill) &&
  g.turn.phase==="play" && !g.turn.flags.includes(chunSkill.key);
export const freeTrick=(g:Game,p:Player)=>p.general?.versionKey===chunHero.versionKey &&
  owner(g,p,chunSkill) && g.turn.phase==="play" && g.turn.flags.includes(chunRange);

export function startChun(g:Game,actor:number){
  const p=g.players[actor];
  if(!canChun(g,p))throw Error("Expired 缮甲");
  const cost=3-(p.chunLost??0);
  g.turn.flags.push(chunSkill.key);
  publish(g,actor,chunSkill,"base");
  g.stack.push({kind:"chun",actor,stage:"pay",cost,selected:[]},drawN(actor,3));
}

export function chunStep(g:Game,e:ChunStep){
  const p=g.players[e.actor];
  if(!owner(g,p,chunSkill) || g.turn.phase!=="play" || !g.turn.flags.includes(chunSkill.key))
    throw Error("Invalid 缮甲 continuation");
  const {actor}=e;
  if(e.stage==="pay"){
    const pool=owned(p), cost=Math.min(e.cost,pool.length);
    if(e.cost<0||e.cost>3||e.selected.length>cost||
      new Set(e.selected).size!==e.selected.length||e.selected.some(id=>!pool.includes(id)))
      throw Error("Invalid 缮甲 payment");
    if(e.selected.length<cost){
      ballot(g,chunSkill,actor,"弃置牌 · "+e.selected.length+"/"+cost,
        pool.filter(id=>!e.selected.includes(id)).map(card=>({card,label:label(g,card),priority:1,
          steps:[{kind:"chun",actor,stage:"pay",cost,selected:[...e.selected,card]}]})));
      return;
    }
    const families=e.selected.map(id=>g.scenario.cards[id].family);
    const slash=!families.includes("基本"), range=!families.includes("锦囊")&&!families.includes("延时");
    if(slash)g.stack.push({kind:"chun",actor,stage:"offer"});
    for(const card of e.selected){
      discard(g,card,detach(g,p,card,card===e.selected[0]));
      emit(g,{type:"discard",actor,card});
    }
    if(range)g.turn.flags.push(chunRange);
    publish(g,actor,chunSkill,slash?(range?"both":"slash"):(range?"range":"none"));
    return;
  }
  const targets=g.players.filter(t=>canDuel(t)&&t!==p&&threatens(g,p,t.seat));
  if(e.stage==="offer"){
    if(targets.length)ballot(g,chunSkill,actor,"使用一张杀",targets.map(t=>targetOption(t,
      [{kind:"chun",actor,stage:"slash",target:t.seat}])),true);
    return;
  }
  if(!targets.some(t=>t.seat===e.target))throw Error("Expired 缮甲 slash");
  const card=g.scenario.cards.findIndex(c=>c.name==="杀");
  g.stack.push({kind:"launch",use:{actor,target:e.target,card,as:"杀",materials:[]}});
}
