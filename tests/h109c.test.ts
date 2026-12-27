import {expect,test} from "nsh/test";
import {setup} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h109.ts";
import {bindC,saveC,restoreC,fuman,fumanUse,fumanEnd,qiangwu,danceChoices,danceSlash,
  shenxian,qianya,shuomeng} from "../engine/abilities/h109c.ts";
import {resolveEffect} from "../engine/effects.ts";
import {commit} from "../engine/use.ts";
import {cost,payment} from "../engine/abilities/payment.ts";
import {perspective} from "../engine/view.ts";
import {emit} from "../engine/zones.ts";

function trial(page:number,cards:string[]=[],others:string[]=[]){
  const g=setup([cards,others,[],[],[]]);
  const key="msgs-"+page+"-classic";
  expect(bindC(g,0,key,"private")).toBe(false);
  g.players[0].general=trialGeneral(key);
  expect(bindC(g,0,key,"private-c09")).toBe(true);
  expect(bindC(g,0,key,"override")).toBe(false);
  expect(JSON.stringify(perspective(g,2)).includes("private-c09")).toBe(false);
  return g;
}
type G=ReturnType<typeof trial>;
function restore(g:G):G{
  const raw=saveC(g)!,copy=JSON.parse(JSON.stringify(g));
  expect(restoreC(copy,raw)?.owner).toBe(0);
  expect(restoreC(copy,raw.replace("private-c09","other-match"))).toBe(undefined);
  copy.revision++;
  expect(restoreC(copy,raw)).toBe(undefined);
  copy.revision--;
  return copy;
}
function aimed(){
  const g=trial(3208,["杀","闪","桃"],["决斗"]);
  g.prompt=null;
  const use={actor:1,target:0,card:g.players[1].hand[0]};
  commit(g,use,false);
  resolveEffect(g,{kind:"time",point:"成为目标后",use});
  return g;
}
test("[msgs-3208-classic-sk-3209] 谦雅 verifies actual target and hand, identical private replay",()=>{
  const g=aimed(),copy=restore(g),[a,b]=g.players[0].hand;
  const view=JSON.stringify(perspective(g,3));
  expect(qianya(g,0,2,[a],g.sequence-1)).toBe(false);
  expect(qianya(g,0,2,[a,a])).toBe(false);
  expect(qianya(g,0,0,[b])).toBe(false);
  expect(JSON.stringify(perspective(g,3))).toBe(view);
  for(const x of [g,copy]){
    expect(qianya(x,0,2,[b,a])).toBe(true);
    expect(x.players[2].hand).toEqual([b,a]);
    expect(x.players[0].hand.length).toBe(1);
    expect(qianya(x,0,3,x.players[0].hand)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-3208-classic-sk-3209] 谦雅 no window before targeting, decline is private and final",()=>{
  const g=aimed(),before=JSON.stringify(perspective(g,2));
  expect(qianya(g,0,null,[])).toBe(false);
  expect(qianya(g,0,1,[g.players[0].hand[0]])).toBe(false);
  expect(JSON.stringify(perspective(g,2))).toBe(before);
  const other=trial(3208,["闪"]);
  expect(qianya(other,0,2,other.players[0].hand)).toBe(false);
});
function ranked(g:G,rank:number){
  const i=g.drawPile.findIndex(id=>g.scenario.cards[id].rank===rank);
  if(i<0)throw Error("no rank");
  return g.drawPile.splice(i,1)[0];
}
test("[msgs-3208-classic-sk-3210] 说盟 sealed pair, win draws virtual trick, tie and loss reverse user",()=>{
  for(const rank of [4,5,6]){
    const g=trial(3208,["闪"]),a=ranked(g,rank),b=ranked(g,5);
    g.players[0].hand.push(a);g.players[1].hand.push(b);
    const before=JSON.stringify(g);
    expect(shuomeng(g,0,null,a,b)).toBe(false);
    expect(shuomeng(g,0,1,a,a)).toBe(false);
    expect(JSON.stringify(g)).toBe(before);
    expect(shuomeng(g,0,1,a,b)).toBe(true);
    expect(g.discardPile.slice(-2)).toEqual([a,b]);
    const e=g.events.at(-1);
    if(e?.type!=="play")throw Error("missing virtual use");
    expect([e.actor,e.target,e.as]).toEqual(rank>5?[0,null,"无中生有"]:[1,0,"过河拆桥"]);
    expect(shuomeng(g,0,1,a,b)).toBe(false);
  }
});
function otherDiscard(name:string){
  const g=trial(3728,[],[name]);
  g.turn.seat=1;
  g.prompt=null;
  payment(g,cost(1,"弃置",g.players[1].hand));
  return g;
}
test("[msgs-3728-classic-sk-3740] 甚贤 once per off-turn discard, no false events or decline replay",()=>{
  const g=otherDiscard("闪"),copy=restore(g);
  expect(shenxian(g,0,true,g.sequence-1)).toBe(false);
  for(const x of [g,copy]){
    expect(shenxian(x,0,true)).toBe(true);
    expect(x.players[0].hand.length).toBe(1);
    expect(shenxian(x,0,true)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  expect(shenxian(otherDiscard("决斗"),0,true)).toBe(false);
  const own=otherDiscard("杀");own.turn.seat=0;
  expect(shenxian(own,0,true)).toBe(false);
  const f=otherDiscard("闪");
  expect(shenxian(f,0,false)).toBe(false);
  expect(shenxian(f,0,true)).toBe(false);
  const forged=trial(3728,[],["闪"]);
  forged.turn.seat=1;
  emit(forged,{type:"discard",actor:1,card:forged.players[1].hand[0]});
  expect(shenxian(forged,0,true)).toBe(false);
});
test("[msgs-3728-classic-sk-3743] 枪舞 strict inequalities, once per phase and real attack budget",()=>{
  const g=trial(3728,["杀","杀","杀","杀","杀","杀"]);
  const ids=g.players[0].hand.slice().sort((a,b)=>g.scenario.cards[a].rank-g.scenario.cards[b].rank);
  const mid=ids.find(i=>g.scenario.cards[i].rank>g.scenario.cards[ids[0]].rank &&
    g.scenario.cards[i].rank<g.scenario.cards[ids.at(-1)!].rank)!;
  const card=ranked(g,g.scenario.cards[mid].rank);
  g.drawPile.push(card);
  expect(qiangwu(g,0,false)).toBe(false);
  expect(qiangwu(g,0,true)).toBe(true);
  expect(qiangwu(g,0,true)).toBe(false);
  expect(g.discardPile.at(-1)).toBe(card);
  const can=(id:number,target:number)=>danceChoices(g,0,id).some(a=>a.type==="play" && a.target===target);
  expect(can(ids[0],2)).toBe(true);
  expect(can(mid,2)).toBe(false);
  expect(can(mid,1)).toBe(true);
  g.turn.attacks=1;
  expect(can(mid,1)).toBe(false);
  expect(can(ids.at(-1)!,1)).toBe(true);
  expect(danceSlash(g,0,ids.at(-1)!,1,saveC(g)!)).toBe(true);
  expect(g.turn.attacks).toBe(1);
});
test("[msgs-3986-classic-sk-3987] 抚蛮 one per other recipient, printed slash use rewards once",()=>{
  const g=trial(3986,["火杀","杀","桃"]),[a,b,c]=g.players[0].hand;
  expect(fuman(g,0,1,c)).toBe(false);
  expect(fuman(g,0,0,a)).toBe(false);
  expect(fuman(g,0,null,a)).toBe(false);
  expect(fuman(g,0,1,a,g.sequence-1)).toBe(false);
  expect(fuman(g,0,1,a)).toBe(true);
  expect(fuman(g,0,1,b)).toBe(false);
  expect(fuman(g,0,2,b)).toBe(true);
  const copy=restore(g);
  for(const x of [g,copy]){
    x.prompt=null;x.turn.number++;x.turn.seat=1;
    commit(x,{actor:1,card:a,target:2},false);
    expect(fumanUse(x)).toBe(1);
    expect(fumanUse(x)).toBe(0);
    expect(x.players[0].hand.length).toBe(2);
    payment(x,cost(2,"弃置",[b]));
    expect(fumanUse(x)).toBe(0);
    expect(restoreC(x,saveC(x)!)?.gifts).toEqual([]);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-3986-classic-sk-3987] 抚蛮 expires at recipient next end and rejects stale identity",()=>{
  const g=trial(3986,["雷杀"]),id=g.players[0].hand[0];
  expect(fuman(g,0,1,id)).toBe(true);
  g.turn.number++;g.turn.seat=1;
  expect(fumanEnd(g,1)).toBe(false);
  g.turn.phase="end";
  expect(fumanEnd(g,1)).toBe(true);
  commit(g,{actor:1,card:id,target:0},false);
  expect(fumanUse(g)).toBe(0);
  const stale=trial(3986,["杀"]);
  const changed={...trialGeneral("msgs-3986-classic"),revision:8134};
  stale.players[0].general=changed;
  expect(fuman(stale,0,1,stale.players[0].hand[0])).toBe(false);
  stale.players[0].general=trialGeneral("msgs-3208-classic");
  expect(fuman(stale,0,1,stale.players[0].hand[0])).toBe(false);
});
