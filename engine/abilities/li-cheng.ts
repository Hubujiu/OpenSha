import type {Game,Option} from "../model.ts";
import {pip} from "../cards.ts";
import {pick} from "../zones.ts";
import {options3990,tuifeng,prepare3990} from "./msgs-3990.ts";
import {ambushNames,match3998,ambush3998,choices4000,benyu,shefu} from "./msgs-3998.ts";

type Stage={step:"feng"|"ben";cards:number[];done?:boolean;pass?:boolean}|{step:"cancel";accept:boolean}|
  {step:"set";name?:string;card?:number};
export type LCStep={kind:"lc";actor:number}&Stage;
function option(actor:number,stage:Stage,label:string,priority=1,card?:number):Option{
  return {label,priority,...(card==null?{}:{card}),steps:[{kind:"lc",actor,...stage}]};
}
function title(g:Game,id:number){
  const c=g.scenario.cards[id];
  return pip(c)+" "+c.name;
}
export function damageLC(g:Game){
  const e=g.stack.at(-1);
  if(g.prompt || e?.kind!=="afterDamage" || e.reaction || "lcDone" in e)return;
  const actor=e.actor;
  if(options3990(g,actor).length)lcStep(g,{kind:"lc",actor,step:"feng",cards:[]});
  else if(choices4000(g,actor))lcStep(g,{kind:"lc",actor,step:"ben",cards:[]});
}
export function phaseLC(g:Game){
  const e=g.stack.at(-1),actor=g.turn.seat;
  if(g.prompt || e?.kind!=="phaseBody" || "lcDone" in e)return;
  if(e.phase==="prepare")prepare3990(g,actor);
  if(e.phase!=="end")return;
  const names=ambushNames(g,actor);
  if(names.length)pick(g,actor,"设伏 · 记录牌名",[
    ...names.map(name=>option(actor,{step:"set",name},name,name==="杀"?4:1)),
    option(actor,{step:"set"},"放弃",0)]);
}
export function ambushLC(g:Game){
  if(g.prompt)return;
  const p=g.players.find(t=>match3998(g,t.seat));
  if(p)pick(g,p.seat,"设伏 · 移去伏兵",[
    option(p.seat,{step:"cancel",accept:true},"令此牌无效",3),
    option(p.seat,{step:"cancel",accept:false},"放弃",0)]);
}
export function lcStep(g:Game,e:LCStep){
  const {actor,step}=e,p=g.players[actor];
  if(step==="cancel"){ambush3998(g,actor,g.revision,e.accept);return;}
  if(step==="set"){
    const {name,card}=e;
    if(name===undefined || card!==undefined){
      shefu(g,actor,g.revision,name!==undefined && card!==undefined?{name,card}:null);
      return;
    }
    const choices=[...p.hand,...Object.values(p.equipment)].map(id=>
      option(actor,{step,name,card:id},title(g,id),1,id));
    pick(g,actor,"设伏 · 扣置一张牌",[...choices,option(actor,{step},"放弃",0)]);
    return;
  }
  const frame=g.stack.at(-1);
  if(frame?.kind!=="afterDamage")throw Error("Missing injury window");
  const {cards,done}=e;
  const opts=choices4000(g,actor);
  const pool=step==="feng"?options3990(g,actor):opts?.cards??[];
  const min=step==="feng"?1:opts?.min??0;
  const max=step==="feng"?Math.min(frame.amount,pool.length):pool.length;
  if(done || cards.length && cards.length===max){
    if(step==="feng")tuifeng(g,actor,g.revision,e.pass?null:cards);
    else benyu(g,actor,g.revision,e.pass?null:cards);
    return;
  }
  const choices=pool.filter(id=>!cards.includes(id)).map(id=>
    option(actor,{step,cards:[...cards,id]},title(g,id),1,id));
  if(cards.length>=min)choices.push(option(actor,{step,cards,done:true},opts?.draw?"摸牌":"确认",2));
  choices.push({label:"放弃",priority:0,steps:[{kind:"lc",actor,step,cards:[],done:true,pass:true}]});
  pick(g,actor,step==="feng"?"推锋 · 置牌":opts?.draw?"贲育 · 补牌":"贲育 · 弃置至少"+min+"张手牌",choices);
}
