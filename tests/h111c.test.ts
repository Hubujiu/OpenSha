import {expect,test} from "nsh/test";
import {setup,equip,take} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h111.ts";
import {bindC,saveC,restoreC,shuyong,xushen,xushenHeal,assign,zhennan,wushengActions,wusheng,
  dangxian,zhiman,xiansi,xiansiSlash} from "../engine/abilities/h111c.ts";
import type {Game} from "../engine/model.ts";
import {commit,applyCard} from "../engine/use.ts";
import {emit} from "../engine/zones.ts";
import {resolveEffect} from "../engine/effects.ts";
import {perspective} from "../engine/view.ts";
import {answer} from "../engine/responses.ts";
import {attached} from "../engine/movement.ts";
function trial(page=3068,cards:string[]=[],others:string[]=[]){
  const g=setup([cards,others,["杀"],[],[]]),key="msgs-"+page+"-classic",p=g.players[0];
  expect(bindC(g,0,key,"private")).toBe(false);
  p.general=trialGeneral(key);p.hp=p.maxHp=p.general.hp;
  expect(bindC(g,0,key,"private-c11")).toBe(true);
  expect(bindC(g,0,key,"override")).toBe(false);
  expect(JSON.stringify(perspective(g,2)).includes("private-c11")).toBe(false);
  return g;
}
function restore(g:Game):Game{
  const raw=saveC(g)!,copy=JSON.parse(JSON.stringify(g));
  expect(restoreC(copy,raw)?.owner).toBe(0);
  expect(restoreC(copy,raw.replace("private-c11","other-match"))).toBe(undefined);
  copy.revision++;
  expect(restoreC(copy,raw)).toBe(undefined);
  copy.revision--;
  return copy;
}
test("[msgs-3068-classic-sk-3069] 姝勇 actual uses and responses, round reset and hidden hand",()=>{
  const g=trial(3068,["火杀","杀","杀"],["闪","桃","杀"]);
  const [a,b,c]=g.players[0].hand;
  g.prompt=null;
  commit(g,{actor:0,target:1,card:a});
  const copy=restore(g);
  expect(shuyong(g,0,1,g.players[1].hand[0])).toBe(false);
  expect(shuyong(g,0,1,"hand",g.sequence-1)).toBe(false);
  for(const x of [g,copy]){
    expect(shuyong(x,0,1)).toBe(true);
    const e=x.events.at(-1);
    expect(e?.type==="take" && e.card===null).toBe(true);
    expect(shuyong(x,0,1)).toBe(false);
    answer(x,{kind:"duel",actor:0,source:1},{type:"respond",actor:0,card:b,at:x.revision});
    expect(shuyong(x,0,1)).toBe(true);
    expect(x.players[1].hand.length).toBe(2);
    x.turn.round++;
    answer(x,{kind:"duel",actor:0,source:1},{type:"respond",actor:0,card:c,at:x.revision});
    expect(shuyong(x,0,1)).toBe(true);
    expect(x.players[1].hand.length).toBe(1);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
function rescued(){
  const g=trial(3068,[],["桃"]);
  expect(xushen(g,0,0)).toBe(false);
  expect(xushen(g,0,4)).toBe(false);
  expect(xushen(g,0,3)).toBe(true);
  expect(g.players[0].life).toBe("dying");
  expect(g.players[0].hand.length).toBe(3);
  expect(assign(g,0,[{name:"武圣",seat:1}])).toBe(false);
  const u={actor:1,target:0,card:g.players[1].hand[0],rescuing:true};
  g.prompt=null;
  commit(g,u,false);applyCard(g,u);
  expect(xushenHeal(g,{...u,actor:2})).toBe(false);
  expect(xushenHeal(g,u)).toBe(true);
  expect(xushenHeal(g,u)).toBe(false);
  return g;
}
function granted(){
  const g=rescued();
  expect(assign(g,0,[{name:"武圣",seat:1},{name:"当先",seat:1},{name:"制蛮",seat:1}])).toBe(true);
  return g;
}
test("[msgs-3068-classic-sk-3070] 许身 limited cost and healer-only grant, duplicate skill draws three",()=>{
  const g=rescued();
  g.players[1].general={...g.players[0].general!,skills:["武圣"]};
  const copy=restore(g);
  expect(assign(g,0,[{name:"武圣",seat:2}])).toBe(false);
  expect(assign(g,0,[{name:"武圣",seat:1},{name:"武圣",seat:1}])).toBe(false);
  for(const x of [g,copy]){
    expect(assign(x,0,[{name:"武圣",seat:1}])).toBe(true);
    expect(x.players[1].hand.length).toBe(3);
    expect(assign(x,0,[])).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  const safe=trial();
  expect(xushen(safe,0,1)).toBe(true);
  expect(xushen(safe,0,1)).toBe(false);
  expect(assign(safe,0,[])).toBe(false);
  const pass=rescued();
  expect(assign(pass,0,[])).toBe(true);
  expect(assign(pass,0,[{name:"当先",seat:1}])).toBe(false);
});
test("[msgs-3068-classic-sk-16263] 武圣 only granted seat may turn a red card into slash",()=>{
  const g=granted(),p=g.players[1],id=take(g,"闪","♦");
  p.hand.push(id);g.turn.seat=1;g.prompt={kind:"play",actor:1};
  const raw=saveC(g)!,a=wushengActions(g,1).find(a=>a.type==="play" && a.card===id)!;
  expect(wusheng(g,1,null,raw)).toBe(false);
  expect(wusheng(g,2,a,raw)).toBe(false);
  expect(wusheng(g,1,a,raw)).toBe(true);
  const event=g.events.findLast(e=>e.type==="skill" && e.name==="武圣");
  if(event?.type!=="skill")throw Error("missing derived skill");
  expect(event.actor).toBe(1);
  expect(JSON.parse(JSON.stringify(event)).origin).toEqual({versionKey:"msgs-3068-classic",skillId:"sk-16263",sourceId:"derived",branchId:"base"});
  expect(g.resolving.includes(id)).toBe(true);
  expect(wusheng(g,1,a,raw)).toBe(false);
});
test("[msgs-3068-classic-sk-16264] 当先 inserts play before prepare only once",()=>{
  const g=granted();
  expect(dangxian(g,1)).toBe(false);
  g.turn.seat=1;g.turn.number++;
  g.stack.push({kind:"phase",phase:"prepare"});emit(g,{type:"turn",actor:1});
  expect(dangxian(g,1)).toBe(true);
  expect(g.stack.pop()).toEqual({kind:"phase",phase:"play"});
  expect(dangxian(g,1)).toBe(false);
});
test("[msgs-3068-classic-sk-16265] 制蛮 optional prevention obtains only a field card",()=>{
  const g=granted();equip(g,2,"八卦阵");
  const hit={kind:"damage" as const,source:1,target:2,damage:1,nature:"normal" as const,spread:false};
  const id=g.players[2].equipment.armor!;
  expect(zhiman(g,1,hit,false,id)).toBe(false);
  expect(zhiman(g,1,hit,true,g.players[2].hand[0])).toBe(false);
  expect(zhiman(g,1,hit,true,id)).toBe(true);
  expect(g.players[1].hand.includes(id)).toBe(true);
  expect(g.players[2].hp).toBe(4);
});
test("[msgs-3068-classic-sk-3071] 镇南 strict target count at first target, cost and decline",()=>{
  const g=trial(3068,["闪"],["南蛮入侵"]),id=g.players[0].hand[0];
  g.prompt=null;commit(g,{actor:1,target:null,card:g.players[1].hand[0]},false);
  const t=g.stack.slice().reverse().find(e=>e.kind==="time" && e.point==="指定目标后");
  if(t?.kind!=="time")throw Error("missing target");
  resolveEffect(g,t);
  expect(zhennan(g,0,t.use,id,2)).toBe(false);
  g.players[1].hp=3;
  const copy=restore(g);
  expect(zhennan(copy,0,t.use,null,2)).toBe(false);
  expect(zhennan(copy,0,t.use,id,2)).toBe(false);
  expect(zhennan(g,0,t.use,id,2)).toBe(true);
  expect(g.discardPile.includes(id)).toBe(true);
  expect(g.stack.at(-1)?.kind).toBe("damage");
});
function prepare(){
  const g=trial(2590,[],["桃"]);equip(g,2,"八卦阵");
  g.prompt=null;g.turn.phase="prepare";emit(g,{type:"phase",actor:0,phase:"prepare"});
  return g;
}
test("[msgs-2590-classic-sk-2655] 陷嗣 actual attachments and two-card debit, deterministic replay",()=>{
  const g=prepare(),a={seat:1,card:"hand" as const},b={seat:2,card:g.players[2].equipment.armor!};
  const copy=restore(g);
  expect(xiansi(g,0,[a,a])).toBe(false);
  expect(xiansi(g,0,[{seat:1,card:g.players[1].hand[0]}])).toBe(false);
  expect(xiansi(g,0,[a],g.sequence-1)).toBe(false);
  for(const x of [g,copy]){
    expect(xiansi(x,0,[a,b])).toBe(true);
    const ids=x.players[0].fields!.slice();
    expect(x.transfers.slice(-2).every(t=>t.dst===attached(0))).toBe(true);
    x.turn.phase="play";x.turn.seat=2;x.prompt={kind:"play",actor:2};
    expect(xiansiSlash(x,2,ids)).toBe(false);
    x.turn.seat=1;x.prompt={kind:"play",actor:1};
    expect(xiansiSlash(x,1,[ids[0],ids[0]])).toBe(false);
    expect(xiansiSlash(x,1,ids)).toBe(true);
    expect(x.players[0].fields).toEqual([]);
    expect(x.discardPile.slice(-2)).toEqual(ids);
    expect(x.turn.attacks).toBe(1);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  const pass=prepare();
  expect(xiansi(pass,0,[])).toBe(false);
  expect(xiansi(pass,0,[a])).toBe(false);
});
