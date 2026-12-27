import {trialGeneral} from "../engine/abilities/h108.ts";
import {expect,test} from "nsh/test";
import {cost,payment} from "../engine/abilities/payment.ts";
import {bench} from "./lab.ts";
import {take} from "./position.ts";
import {emit,equip} from "../engine/zones.ts";
import {commit} from "../engine/use.ts";
import {deck,processCard} from "../engine/movement.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {h108c,bindC,saveC,restoreC,pray,prayerLoss,prayerPlays,featherView,feather,
  handLimit,preventSlash,giftSlash,yizanChoices,yizan,awaken} from "../engine/abilities/h108c.ts";
function trial(i:number,hand:string[]){
  const g=bench(["张飞","赵云","吕布","马超"],[hand,[],["闪"],[]]);
  const row=h108c[i],p=g.players[0];
  p.maxHp=row.maxHp;p.hp=row.hp;
  expect(bindC(g,0,row.versionKey,"wrong-profile")).toBe(false);
  p.general=trialGeneral(row.versionKey);
  expect(bindC(g,0,row.versionKey,"private-trial")).toBe(true);
  expect(bindC(g,1,row.versionKey,"overwrite")).toBe(false);
  expect(JSON.stringify(perspective(g,2)).includes("private-trial")).toBe(false);
  return g;
}
function checkpoint(g:ReturnType<typeof trial>){
  const raw=saveC(g)!,copy=JSON.parse(JSON.stringify(g));
  expect(restoreC(copy,raw)?.owner).toBe(0);
  expect(restoreC(copy,raw.replace("private-trial","cross-match"))).toBe(undefined);
  expect(restoreC(copy,"{")).toBe(undefined);
  return {raw,copy};
}
test("[msgs-2213-classic-sk-2241] 武缘 stacks red and elemental bonuses, once only, no cancelled transfer",()=>{
  const g=trial(0,["火杀","杀","闪"]),p=g.players[0],id=p.hand[0];
  g.players[1].hp--;
  const {raw,copy}=checkpoint(g);
  expect(giftSlash(g,0,raw,null,id)).toBe(false);
  expect(giftSlash(g,0,raw,0,id)).toBe(false);
  expect(giftSlash(g,0,raw,1,p.hand[2])).toBe(false);
  for(const x of [g,copy]){
    expect(giftSlash(x,0,raw,1,id)).toBe(true);
    expect(giftSlash(x,0,saveC(x)!,1,x.players[0].hand[0])).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  expect(p.hp).toBe(3);
  expect(g.players[1].hp).toBe(g.players[1].maxHp);
  expect(g.players[1].hand.length).toBe(3);
  expect(restoreC(g,raw)).toBe(undefined);
});
test("[msgs-2213-classic-sk-2240] 仁释 prevents wounded slash and takes materials before max HP loss",()=>{
  const g=trial(0,[]),p=g.players[0],id=take(g,"杀");
  processCard(g,id,deck);
  const e={kind:"damage" as const,source:1,target:0,damage:2,nature:"normal" as const,spread:false,slash:true,card:id};
  expect(preventSlash(g,{...e,slash:false})).toBe(false);
  p.hp=6;
  expect(preventSlash(g,e)).toBe(false);
  p.hp=2;
  expect(preventSlash(g,e)).toBe(true);
  expect([p.hp,p.maxHp]).toEqual([2,5]);
  expect(p.hand).toEqual([id]);
  expect(g.resolving.includes(id)).toBe(false);
});
test("[msgs-2213-classic-sk-2242] 怀子 replaces limit only for owner",()=>{
  const g=trial(0,["杀","闪","决斗"]);
  expect(handLimit(g,0)).toEqual({limit:6,counted:g.players[0].hand});
  expect(handLimit(g,1)).toBe(undefined);
  expect(pray(g,0,true)).toBe(false);
});
function armed(){
  const g=trial(1,[]),armor=take(g,"八卦阵");
  processCard(g,armor,deck);equip(g,g.players[0],"armor",armor);
  const id=take(g,"顺手牵羊");
  g.drawPile.push(id,take(g,"杀"),take(g,"闪"));
  return {g,id};
}
test("[msgs-2481-classic-sk-2482] 祈禳 private selection preserves skipped order, removes range and draws once on use",()=>{
  const {g,id}=armed(),{copy}=checkpoint(g);
  const expected=g.drawPile.filter(c=>c!==id);
  expect(pray(g,0,true,g.sequence-1)).toBe(false);
  expect(pray(g,1,true)).toBe(false);
  for(const x of [g,copy]){
    expect(pray(x,0,true)).toBe("gained");
    expect(pray(x,0,true)).toBe(false);
    expect(x.drawPile).toEqual(expected);
    expect(x.players[0].hand).toEqual([id]);
    expect(legalActions(x).some(a=>a.type==="play" && a.card===id && a.target===2)).toBe(false);
    expect(prayerPlays(x,0,id).some(a=>a.type==="play" && a.target===2)).toBe(true);
    expect(prayerLoss(x,0,id)).toBe(false);
    x.prompt=null;
    commit(x,{actor:0,card:id,target:2});
    expect(prayerLoss(x,0,id)).toBe(true);
    expect(prayerLoss(x,0,id)).toBe(false);
    expect(x.players[0].hand).toEqual([expected.at(-1)]);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-2481-classic-sk-2482] 祈禳 requires entry, decline closes privately",()=>{
  expect(pray(trial(1,[]),0,true)).toBe(false);
  const {g}=armed(),before=JSON.stringify(perspective(g,1));
  expect(pray(g,0,false)).toBe("declined");
  expect(pray(g,0,true)).toBe(false);
  expect(JSON.stringify(perspective(g,1))).toBe(before);
});
test("[msgs-2481-classic-sk-2483] 羽化 counts three families including delayed tricks and privately reorders top and bottom",()=>{
  const g=trial(1,["杀","决斗","乐不思蜀","青龙偃月刀"]);
  expect(handLimit(g,0)).toEqual({limit:3,counted:[g.players[0].hand[0]]});
  expect(featherView(g,0)).toBe(undefined);
  g.prompt=null;g.turn.phase="end";emit(g,{type:"phase",actor:0,phase:"end"});
  const {raw,copy}=checkpoint(g),before=JSON.stringify(perspective(g,2));
  expect(featherView(g,1)).toBe(undefined);
  const cards=featherView(g,0)!;
  expect(cards.length).toBe(3);
  const [a,b,c]=cards;
  expect(feather(g,0,raw,[a,a],[c])).toBe(false);
  expect(JSON.stringify(perspective(g,2))).toBe(before);
  for(const x of [g,copy]){
    expect(feather(x,0,raw,[b],[c,a])).toBe(true);
    expect(x.drawPile.at(-1)).toBe(b);
    expect(x.drawPile.slice(0,2)).toEqual([c,a]);
    expect(feather(x,0,raw,[b],[c,a])).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-2468-classic-sk-2469] 翊赞 requires a basic, exact two unique costs, legal targets and owner",()=>{
  const g=trial(2,["闪","乐不思蜀","决斗"]),[a,b,c]=g.players[0].hand,{raw,copy}=checkpoint(g);
  expect(yizanChoices(g,0,[b,c])).toEqual([]);
  expect(yizanChoices(g,0,[a,a])).toEqual([]);
  expect(yizanChoices(g,0,[a])).toEqual([]);
  expect(yizanChoices(g,1,[a,b])).toEqual([]);
  const act=yizanChoices(g,0,[a,b]).find(u=>u.type==="play" && u.as==="火杀" && u.target===1)!;
  if(act?.type!=="play")throw Error("missing fire slash");
  expect(yizan(g,0,raw,null)).toBe(false);
  expect(yizan(g,0,raw,{...act,target:0})).toBe(false);
  for(const x of [g,copy]){
    expect(yizan(x,0,raw,act)).toBe(true);
    expect(yizan(x,0,raw,act)).toBe(false);
    expect(x.players[0].hand).toEqual([c]);
    expect(x.resolving).toEqual([a,b]);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-2468-classic-sk-2470] 龙渊 counts actual replies, prepare only, retains one basic cost after awakening",()=>{
  const g=trial(2,["杀","闪","杀","闪","杀","闪","桃","决斗"]);
  function prepare(){
    g.prompt=null;g.turn.phase="prepare";emit(g,{type:"phase",actor:0,phase:"prepare"});
    return awaken(g,0);
  }
  for(let n=0;n<3;n++){
    expect(prepare()).toBe(false);
    g.turn.phase="play";g.prompt={kind:"duel",actor:0,source:1};
    const a=yizanChoices(g,0,g.players[0].hand.slice(0,2)).find(x=>x.type==="respond" && x.as==="杀")!;
    expect(yizan(g,0,saveC(g)!,a)).toBe(true);
  }
  expect(awaken(g,0)).toBe(false);
  expect(prepare()).toBe(true);
  expect(prepare()).toBe(false);
  g.turn.phase="play";g.prompt={kind:"duel",actor:0,source:1};
  const [a,b]=g.players[0].hand;
  expect(yizanChoices(g,0,[b])).toEqual([]);
  expect(yizanChoices(g,0,[a,b])).toEqual([]);
  expect(yizanChoices(g,0,[a]).length>0).toBe(true);
});
test("[msgs-2481-classic-sk-2482] 祈禳 acquired trick loses the mark when discarded without use",()=>{
  const {g,id}=armed();
  expect(pray(g,0,true)).toBe("gained");
  const n=g.drawPile.length;
  payment(g,cost(0,"弃置",[id]));
  expect(prayerLoss(g,0,id)).toBe(false);
  expect(g.drawPile.length).toBe(n);
  expect(restoreC(g,saveC(g)!)?.marked).toEqual([]);
});

import {sameAction} from "../engine/rules.ts";
import {command} from "../engine/kernel.ts";
import {beginUse,recognized} from "../engine/conversions.ts";
test("[sk-2469] same cards and target cannot charge spear as 翊赞, wine has one virtual face",()=>{
  const g=trial(2,["闪","决斗"]),w=take(g,"丈八蛇矛");
  processCard(g,w,deck);equip(g,g.players[0],"weapon",w);
  const [a,b]=g.players[0].hand,opts=yizanChoices(g,0,[a,b]);
  const x=opts.find(x=>x.type==="play"&&x.as==="杀"&&x.target===1);
  if(x?.type!=="play")throw Error("missing 翊赞");
  const ordinary={...x,via:undefined};
  const spear=legalActions(g).find(a=>sameAction(a,ordinary))!;
  expect(sameAction(spear,x)).toBe(false);
  expect(command(spear)).toEqual({...command(x),choice:0});
  expect(command(x).choice).toBe(2469);
  const raw=saveC(g)!;
  expect(yizan(g,0,raw,spear)).toBe(false);
  expect(saveC(g)).toBe(raw);
  const wine=opts.find(a=>a.type==="play"&&a.as==="酒")!;
  const rs=beginUse([],command(wine));
  expect(recognized(rs,a,"闪","酒")).toBe(true);
  expect(recognized(rs,b,"酒","酒")).toBe(false);
  expect(beginUse([],command(spear))).toEqual([]);
  expect(yizan(g,0,raw,wine)).toBe(true);
});
