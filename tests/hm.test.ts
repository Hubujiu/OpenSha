import {expect,test} from "nsh/test";
import {setup,take,equip,dead} from "./position.ts";
import {hero,immune,reward,barred,end,opening,answer,type Board} from "../engine/abilities/hm.ts";
import {openRaid,credit} from "../engine/abilities/invasion.ts";
import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {lose} from "../engine/damage.ts";
import type {Suit} from "../engine/cards.ts";

function start(){
  const g:Board=setup([]);
  g.players[1].general=hero;
  g.prompt=null;g.stack=[];
  g.turn.seat=0;
  g.turn.phase="prepare";
  emit(g,{type:"turn",actor:0});
  return g;
}
function face(g:Board,name:string){
  const c=g.scenario.cards.find(c=>c.name===name);
  if(!c)throw Error("missing card");
  return c;
}
test("[msgs-1124-classic-sk-1143] 象阵 only the correct owner and invasion",()=>{
  const g=start(),card=take(g,"南蛮入侵"),u={actor:0,target:1,card};
  expect(immune(g,{...u,target:2})).toBe(false);
  expect(immune(g,{...u,as:"万箭齐发"})).toBe(false);
  expect(immune(g,u)).toBe(true);
  g.players[1].general={...hero,revision:35760} as typeof hero;
  expect(immune(g,u)).toBe(false);
});
test("[msgs-1124-classic-sk-1143] 象阵 damage attributed to this use only and one draw per role",()=>{
  for(const actor of [0,1]){
    const g=start(),card=take(g,"南蛮入侵");
    openRaid(g,{actor,card,target:null});
    const hit={kind:"damage" as const,source:actor,target:3,card,invasion:true,damage:2,nature:"normal" as const,spread:false};
    credit(g,{...hit,card:card+1},2);
    const initial=g.stack.at(-1);
    if(initial?.kind!=="invasionEnd")throw Error("raid");
    expect(reward(g,initial)).toBe(false);
    credit(g,hit,2);credit(g,{...hit,target:4},1);
    const settled=g.stack.pop();
    if(settled?.kind!=="invasionEnd")throw Error("raid");
    expect(settled.dealt).toBe(3);
    expect(reward(g,settled)).toBe(true);
    expect(g.players[1].hand.length).toBe(actor===1?2:1);
    expect(g.players[0].hand.length).toBe(actor===1?0:1);
  }
});
test("[msgs-1124-classic-sk-1145] 芳踪 attacker's range, not victim's, determines both directions",()=>{
  const g=start();
  for(const name of ["杀","决斗","火攻","南蛮入侵","万箭齐发"]){
    const c=face(g,name);
    expect(barred(g,0,1,c)).toBe(true);
    expect(barred(g,1,2,c)).toBe(true);
    expect(barred(g,1,3,c)).toBe(false);
    expect(barred(g,2,3,c)).toBe(false);
  }
  expect(barred(g,0,1,face(g,"顺手牵羊"))).toBe(false);
  equip(g,3,"青釭剑");
  expect(barred(g,3,1,face(g,"决斗"))).toBe(true);
  expect(barred(g,1,3,face(g,"决斗"))).toBe(false);
});
test("[msgs-1124-classic-sk-1145] 芳踪 end draws only the missing number of living seats",()=>{
  const g=start();
  g.turn.seat=1;
  expect(end(g,1)).toBe(false);
  g.turn.phase="end";
  dead(g,4);
  g.players[1].hand.push(take(g,"杀"));
  expect(end(g,1)).toBe(true);
  expect(g.players[1].hand.length).toBe(4);
  expect(end(g,1)).toBe(false);
  g.turn.number++;
  expect(end(g,1)).toBe(false);
});
function menu(g:Board){
  expect(opening(g)).toBe(true);
  const q=g.prompt;
  if(q?.kind!=="pick")throw Error("Xizhan");
  const v=perspective(g,0);
  expect(v.prompt?.kind==="pick" && v.prompt.options.length===0).toBe(true);
  expect("hm" in v).toBe(false);
  g.prompt=null;g.revision++;
  return q;
}
test("[msgs-1124-classic-sk-1146] 嬉战 no pass, no spoofed payment or stale turn, HP loss retains 芳踪",()=>{
  const g=start(),q=menu(g),s=JSON.stringify(g);
  expect(q.options.length).toBe(1);
  expect(answer(g,q,1)).toBe(false);
  expect(answer(g,{...q,actor:2},0)).toBe(false);
  expect(answer(g,{...q,options:[{label:"fake",card:0,steps:[]}]},0)).toBe(false);
  expect(JSON.stringify(g)).toBe(s);
  g.revision++;
  expect(answer(g,q,0)).toBe(false);
  g.revision--;g.turn.number++;
  expect(answer(g,q,0)).toBe(false);
  g.turn.number--;
  expect(answer(g,q,0)).toBe(true);
  const e=g.stack.pop();
  if(e?.kind!=="loseHp")throw Error("loss");
  lose(g,e);
  expect(g.players[1].hp).toBe(3);
  expect(barred(g,0,1,face(g,"杀"))).toBe(true);
  expect(answer(g,q,0)).toBe(false);
});
for(const suit of ["♠","♥","♣","♦"] as Suit[])test("[msgs-1124-classic-sk-1146] 嬉战 payment, expiry, virtual use "+suit,()=>{
  const g=start(),p=g.players[1];
  if(suit==="♠")equip(g,1,"青釭剑");
  else p.hand.push(g.drawPile.splice(g.drawPile.findIndex(id=>g.scenario.cards[id].suit===suit),1)[0]);
  const q=menu(g),copy:Board=JSON.parse(JSON.stringify(g));
  for(const b of [g,copy]){
    expect(answer(b,q,0)).toBe(true);
    const e=b.events.at(-1);
    if(e?.type!=="play")throw Error("missing virtual use");
    expect(e.actor).toBe(suit==="♠"?0:1);
    expect(e.target).toBe(suit==="♥"?1:0);
    expect(e.as).toBe({"♠":"酒","♥":"无中生有","♣":"铁索连环","♦":"火杀"}[suit]);
    expect(b.discardPile.at(-1)).toBe(q.options[0].card);
    expect(b.resolving.includes(q.options[0].card!)).toBe(false);
    expect(barred(b,0,1,face(b,"杀"))).toBe(false);
    expect(opening(b)).toBe(false);
    b.turn.number++;
    expect(barred(b,0,1,face(b,"杀"))).toBe(true);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-1124-classic-sk-1146] 嬉战 rejects own turn, duplicate start, stale event and wrong version",()=>{
  const g=start();
  g.turn.seat=1;
  emit(g,{type:"turn",actor:1});
  expect(opening(g)).toBe(false);
  g.turn.seat=0;
  expect(opening(g)).toBe(false);
  emit(g,{type:"turn",actor:0});
  g.players[1].general={...hero,versionKey:"msgs-1124-other"} as typeof hero;
  expect(opening(g)).toBe(false);
  g.players[1].general=hero;
  expect(opening(g)).toBe(true);
  expect(opening(g)).toBe(false);
});
test("[msgs-1124-classic-sk-1145] 芳踪 end skipped, suppressed or already above limit",()=>{
  const g=start();
  g.turn.seat=1;g.turn.phase="end";
  g.turn.skipped.push("end");
  expect(end(g,1)).toBe(false);
  g.turn.skipped=[];
  g.hmDisabled=g.turn.number;
  expect(end(g,1)).toBe(false);
  g.turn.number++;
  g.players[1].hand=g.drawPile.splice(0,6);
  expect(end(g,1)).toBe(false);
  expect(g.players[1].hand.length).toBe(6);
});
