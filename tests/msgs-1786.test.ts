import { expect,test } from "nsh/test";
import { addLink,lianhuan,niepan,pangTong } from "../engine/abilities/msgs-1786.ts";
import type { PhoenixWindow } from "../engine/abilities/msgs-1786.ts";
import { checkPiles,checkTransfers } from "../engine/ledger.ts";
import { checkState } from "../engine/invariants.ts";
import { perspective } from "../engine/view.ts";
import { lose } from "../engine/damage.ts";
import type { Game,Use } from "../engine/model.ts";
import { bench } from "./lab.ts";
import { choose,equip,setup,take } from "./position.ts";

const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const windowFor=(g:Game):PhoenixWindow=>({versionKey:"msgs-1786-classic",owner:0,revision:g.revision});
function position(){
  const g=bench(["张飞","刘备","关羽","赵云"]);
  g.transfers=[];
  const card=take(g,"杀","♣");
  g.players[0].hand.push(card);
  return {g,card,w:windowFor(g)};
}
// Run the native continuations (including counter windows and settlement).
function resume(g:Game){
  return choose({...g,prompt:{kind:"pick",actor:0,title:"continue",options:[{label:"continue",steps:[]}]}});
}
test("[msgs-1786-classic/sk-4652] 连环 club conversion and printed third target pay once and replay",()=>{
  for(const count of [1,2,3]){
    const {g,card,w}=position();
    const id=count===3?take(g,"铁索连环","♠"):card;
    if(id!==card)g.players[0].hand.push(id);
    const before=copy(g),targets=[0,1,3].slice(0,count);
    const a=lianhuan(g,w,id,{type:"use",targets});
    expect(a?.branchId).toBe(count===3?"extra":"use");
    expect(lianhuan(g,copy(w),id,{type:"use",targets})).toBe(undefined);
    checkTransfers(before,g);
    const restored=copy(g),q=resume(g);
    expect(q.players.map(p=>p.linked)).toEqual([true,count>1,false,count===3]);
    expect(q.discardPile).toEqual([id]);
    expect(resume(restored).events).toEqual(q.events);
  }
});
test("[msgs-1786-classic/sk-4652] 连环 club recast draws once without use, conversion may select three",()=>{
  const {g,card,w}=position();
  const alt=copy(g);
  expect(lianhuan(g,w,card,{type:"recast"})?.branchId).toBe("recast");
  const q=resume(g);
  expect(q.players[0].hand).toHaveLength(1);
  expect(q.discardPile).toEqual([card]);
  expect(q.players.some(p=>p.linked)).toBe(false);
  expect(q.events.filter(e=>e.type==="play")).toHaveLength(0);
  expect(lianhuan(alt,windowFor(alt),card,{type:"use",targets:[1,2,3]})?.branchId).toBe("extra");
  expect(resume(alt).players.map(p=>p.linked)).toEqual([false,true,true,true]);
});
test("[msgs-1786-classic/sk-4652] 连环 rejects wrong version, stale, private cancellation, invalid costs and targets",()=>{
  const {g,card,w}=position();
  const other=take(g,"杀","♠");
  g.players[0].hand.push(other);
  equip(g,0,"白银狮子");
  const before=perspective(g,2);
  expect(lianhuan(g,{...w,versionKey:"庞统"},card,{type:"recast"})).toBe(undefined);
  expect(lianhuan(g,{...w,revision:-1},card,{type:"recast"})).toBe(undefined);
  for(const id of [other,g.players[0].equipment.armor!,g.drawPile[0]])
    expect(lianhuan(g,w,id,{type:"recast"})).toBe(undefined);
  for(const targets of [[],[1,2,2],[0,1,2,3],[1,8]])
    expect(lianhuan(g,w,card,{type:"use",targets})).toBe(undefined);
  expect(lianhuan(g,w,card,null)).toBe(undefined);
  expect(lianhuan(g,w,card,{type:"recast"})).toBe(undefined);
  expect(perspective(g,2)).toEqual(before);
});
test("[msgs-1786-classic/sk-4652] 连环 respects payment gates and extends an authorized out-of-turn use once",()=>{
  const g=setup([[]],[{id:12501,title:"禁付",bindTo:"actor",point:"@canPay",
    requireAll:[{isCard:{name:"杀"}}],replace:{fix:{n:0}}}]);
  const card=take(g,"杀","♣"),w=windowFor(g);
  g.players[0].hand.push(card);
  expect(lianhuan(g,w,card,{type:"use",targets:[1]})).toBe(undefined);
  expect(lianhuan(g,w,card,{type:"recast"})).toBe(undefined);
  g.turn.seat=1;
  const u:Use={actor:0,card:take(g,"铁索连环"),target:2};
  g.players[0].hand.push(u.card);
  g.turn.bans=[{actor:0,target:1}];
  expect(addLink(g,w,u,1)).toBe(undefined);
  expect(addLink(g,w,u,3)?.branchId).toBe("extra");
  expect(addLink(g,w,u,4)).toBe(undefined);
  expect(u.extra).toEqual([3]);
});
test("[msgs-1786-classic/sk-4654] 涅槃 discards all three zones, draws and heals before resetting, once per game",()=>{
  const {g,w}=position(),p=g.players[0];
  p.hp=1;p.faceDown=p.linked=true;
  equip(g,0,"青釭剑");
  p.delays.push({source:1,card:take(g,"乐不思蜀")});
  const before=copy(g),at=g.events.length;
  expect(niepan(g,w,true)?.branchId).toBe("play");
  expect(g.events.slice(at).map(e=>e.type)).toEqual(["draw","heal","link","flip"]);
  expect(p).toMatchObject({hp:3,linked:false,faceDown:false,equipment:{},delays:[],spent:["涅槃"]});
  expect(p.hand).toHaveLength(3);
  expect(g.discardPile).toHaveLength(3);
  checkTransfers(before,g);
  checkPiles(before,g);
  const restored=copy(g);
  lose(restored,{kind:"loseHp",target:0,amount:5});
  expect(niepan(restored,windowFor(restored),true)).toBe(undefined);
});
test("[msgs-1786-classic/sk-4654] 涅槃 from negative HP cancels rescue and respects cap, no extra heal above three",()=>{
  for(const cap of [2,4]){
    const {g,w}=position(),p=g.players[0];
    p.hp=p.maxHp=cap;
    if(cap===2){
      lose(g,{kind:"loseHp",target:0,amount:5});
      expect(p.life).toBe("dying");
    }
    expect(niepan(g,w,true)?.branchId).toBe(cap===2?"dying":"play");
    expect(p.hp).toBe(cap);
    expect(p.life).toBe("alive");
    expect(g.stack.some(e=>e.kind==="rescue" && e.target===0)).toBe(false);
    checkState(g);
  }
});
test("[msgs-1786-classic/sk-4654] 涅槃 wrong phase, wrong version, stale and cancellation leave no public trace",()=>{
  const {g,w}=position();
  expect(Object.keys(pangTong.skills)).toEqual(["sk-4652","sk-4654"]);
  g.turn.phase="end";
  expect(niepan(g,w,true)).toBe(undefined);
  g.turn.phase="play";
  const view=perspective(g,3);
  expect(niepan(g,{...w,versionKey:"msgs-1786-other"},true)).toBe(undefined);
  expect(niepan(g,{...w,revision:-1},true)).toBe(undefined);
  expect(niepan(g,w,false)).toBe(undefined);
  expect(niepan(g,w,true)).toBe(undefined);
  expect(perspective(g,3)).toEqual(view);
  expect(g.players[0].spent).toBe(undefined);
});
