import type {Game,Player,GameEvent,Use,Option} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {canInsight,idea,mirrorTargets,compareXin,colourPending,colourXin} from "./msgs-2752.ts";
import {giveVeils,ownsDong,dong,scheme,grantVeils,strategy,wisdomNames,noteTrick,canEscort,invite,escortStart} from "./msgs-14304.ts";

export type H5BStep={kind:"h5b";actor:number}&(
  {stage:"return";cards:number[]}|
  {stage:"idea";seq:number;choice:"limit"|"heal"|"pass"}|
  {stage:"show";card:number}|{stage:"compare";card:number;target:number;seq:number}|
  {stage:"colour";target:number;seq:number;card:number|null|"draw"}|
  {stage:"offer";event:GameEvent}|{stage:"strategy";event:GameEvent;choice:number}|
  {stage:"pay";card:number}|{stage:"escort";card:number|null;seq:number;target:number});
export function canB(g:Game,p:Player){return mirrorTargets(g,p).length>0}
export function activateB(g:Game,p:Player){
  const actor=p.seat;
  pick(g,actor,"忠鉴 · 展示手牌",[...p.hand.map((card):Option=>({
    card,label:label(g,card),steps:[{kind:"h5b",actor,stage:"show",card}]})),omit]);
}
export function drawEndB(g:Game){
  const actor=g.turn.seat,p=g.players[actor],seq=g.sequence;
  if(!canInsight(g,p))return;
  const opts:Option[]=[{label:"上限加一，本回合不能对他人用牌",steps:[{kind:"h5b",stage:"idea",actor,seq,choice:"limit"}]}];
  if(p.hp<p.maxHp)opts.push({label:"回复体力，本回合不能对自己用牌",steps:[{kind:"h5b",stage:"idea",actor,seq,choice:"heal"}]});
  pick(g,actor,"才识",[...opts,{label:"放弃",steps:[{kind:"h5b",stage:"idea",actor,seq,choice:"pass"}]}]);
}
export function openB(g:Game){
  const p=g.players.find(t=>t.general?.versionKey===dong);
  if(p)grantVeils(g,p.seat);
}
export function turnB(g:Game){

  if(g.turn.extra)escortStart(g);
}
export function hitB(g:Game,actor:number){
  if(g.players[actor].general?.versionKey!==dong)return;
  const event=g.events.findLast(e=>e.type==="damage" && e.actor===actor);
  if(event)g.stack.push({kind:"h5b",stage:"offer",actor,event});
}
export function playB(g:Game,u:Use){noteTrick(g,u)}
export function endB(g:Game){
  const p=g.players.find(t=>canEscort(g,t));
  if(!p)return;
  const actor=p.seat;
  const opts=p.hand.map((card):Option=>({label:label(g,card),card,steps:[{kind:"h5b",stage:"pay",actor,card}]}));
  pick(g,actor,"迎驾 · 弃置手牌",[...opts,{label:"放弃",steps:[{kind:"h5b",stage:"escort",actor,seq:g.sequence,card:null,target:actor}]}]);
}
export function stepB(g:Game,e:H5BStep){
  const {actor}=e,p=g.players[actor];
  switch(e.stage){
    case "return":{
      const pending=g.veilExchange;
      if(!pending || pending.actor!==actor)throw Error("Missing exchange");
      if(e.cards.length===pending.targets.length){
        if(!giveVeils(g,actor,g.sequence,e.cards))throw Error("Invalid exchange");
        return;
      }
      const to=pending.targets[e.cards.length];
      const choices=[...p.hand,...Object.values(p.equipment)].filter(id=>!e.cards.includes(id));
      if(!choices.length)throw Error("Missing exchange payment");
      pick(g,actor,"瞒天过海 · 交给 "+(to+1)+" 号",choices.map(card=>({
        card,label:label(g,card),steps:[{...e,cards:[...e.cards,card]}]
      })));
      return;
    }
    case "idea":
      if(!idea(g,actor,e.seq,e.choice))throw Error("Invalid 才识");
      return;
    case "show":
      pick(g,actor,"忠鉴 · 展示他人手牌",[...mirrorTargets(g,p).map(t=>targetOption(t,[
        {...e,stage:"compare",seq:g.sequence,target:t.seat}])),omit]);
      return;
    case "compare":{
      const t=g.players[e.target];
      if(!compareXin(g,actor,e.seq,e.card,e.target))throw Error("Invalid 忠鉴");
      if(!colourPending(g,e.target))return;
      const opt=(text:string,card:number|null|"draw"):Option=>({label:text,steps:[
        {...e,stage:"colour",card,seq:g.sequence}]});
      const opts:Option[]=[opt("摸一张牌","draw"),opt("弃置随机手牌",null)];
      for(const id of [...Object.values(t.equipment),...t.delays.map(d=>d.card)])opts.push(opt("弃置"+label(g,id),id));
      pick(g,actor,"忠鉴 · 同色",opts);
      return;
    }
    case "colour":
      if(!colourXin(g,actor,e.target,e.seq,e.card))throw Error("Invalid 忠鉴 reward");
      return;
    case "offer":{
      if(!ownsDong(g,p,scheme))return;
      const names=["摸两张牌",...wisdomNames.map(n=>"牌堆 · "+n),...wisdomNames.map(n=>"弃牌堆 · "+n),"放弃"];
      pick(g,actor,"妙略",names.map((label,choice)=>({label,priority:choice===0?2:0,steps:[{...e,stage:"strategy",choice}]})));
      return;
    }
    case "strategy":
      if(!strategy(g,actor,e.event,e.choice))throw Error("Invalid 妙略");
      return;
    case "pay":
      pick(g,actor,"迎驾 · 额外回合",[...g.players.filter(t=>t.life==="alive").map(t=>targetOption(t,[
        {...e,stage:"escort",target:t.seat,seq:g.sequence}])),{label:"返回",steps:[]}]);
      return;
    case "escort":
      if(!invite(g,actor,e.seq,e.card,e.target))throw Error("Invalid 迎驾");
  }
}
