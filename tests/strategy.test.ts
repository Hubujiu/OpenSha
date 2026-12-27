import {expect,test} from "nsh/test";
import {activate,bench,fixture,hurt,pickCard,pickSeat} from "./lab.ts";
import {choose,end,equip,pass,respond,take} from "./position.ts";
import {certifyTrial} from "../engine/abilities/certify.ts";
import {act} from "../engine/game.ts";
import {newMatch,submit,encode,restore} from "../engine/match.ts";
import type {Action,Game} from "../engine/model.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {laboratory} from "../standard/lab.ts";

const hero="陆逊·神";
function position(marks:number,third="关羽"){
  const g=bench(["张飞",hero,third,"马超"]);
  g.players[1].strategy=marks;
  return g;
}
function options(g:Game){
  if(g.prompt?.kind!=="pick")throw Error("Missing decision");
  return g.prompt.options;
}
const decline=(g:Game)=>choose(g,options(g).findIndex(o=>o.label==="放弃"));
const available=(g:Game)=>legalActions(g).some(a=>a.type==="activate" && a.name==="绽火");

test("[nzry_junlve] 军略 counts actual settled damage in each role, never prevention or direct loss",()=>{
  const g=position(0);
  g.players[2].shield=1;
  equip(g,3,"白银狮子");
  const dealt=fixture(g,hurt(2,1),hurt(2,1,2),hurt(3,1,3));
  expect(dealt.players[1].strategy).toBe(3);
  const received=fixture(dealt,hurt(1,null),hurt(1,1),{kind:"loseHp",target:1,amount:1});
  expect(received.players[1]).toMatchObject({hp:1,strategy:6});
  expect(received.players[2].strategy).toBe(undefined);
  expect(received.players[3].hp).toBe(3);
});

test("[nzry_junlve] 军略 waits through rescue, drops on death or permanent loss, and does not credit the fatal hit twice",()=>{
  const g=position(3,"蔡文姬");
  g.players[0].hand.push(take(g,"桃"));
  const dying=fixture(g,hurt(1,0,4));
  expect(dying.prompt).toMatchObject({kind:"rescue",actor:0});
  expect(dying.players[1].strategy).toBe(3);
  const saved=respond(dying,"桃");
  expect(saved.players[1]).toMatchObject({hp:1,strategy:7});
  expect(pass(dying).players[1].strategy).toBe(undefined);
  const revoked=fixture(saved,hurt(2,1,3),hurt(3,1));
  expect(revoked.players[1].silenced).toBe(true);
  expect(revoked.players[1].strategy).toBe(undefined);
  expect(end(revoked).prompt).toMatchObject({kind:"play",actor:1});
  const other=fixture(g,hurt(3,1,4));
  expect(other.players[1].strategy).toBe(3);
  expect(pass(other).players[1].strategy).toBe(7);
});

test("[nzry_cuike] 摧克 with zero marks links even empty seats, respects 谦节 and hides the victim's hand",()=>{
  const g=position(0,"陆抗");
  g.players[2].hand.push(take(g,"闪"),take(g,"桃"));
  equip(g,2,"青釭剑");
  g.players[2].delays.push({card:take(g,"乐不思蜀"),source:0});
  const stage=end(g),empty=pickSeat(stage,3);
  expect(empty.players[3].linked).toBe(true);
  expect(empty.prompt?.kind).toBe("play");
  const blocked=pickSeat(stage,2);
  expect(blocked.players[2].linked).toBe(false);
  expect(options(blocked).map(o=>o.label)).toEqual(["随机手牌","青釭剑","判定 · 乐不思蜀"]);
  expect(perspective(blocked,1).prompt).toMatchObject({options:[{label:"随机手牌"},{label:"青釭剑"},{label:"判定 · 乐不思蜀"}]});
  expect(perspective(blocked,3).prompt).toMatchObject({title:"选择中",options:[]});
  expect(choose(blocked).players[2].hand).toHaveLength(1);
  expect(choose(blocked,1).players[2].equipment).toEqual({});
  const clear=choose(blocked,2);
  expect(clear.players[2].delays).toEqual([]);
  expect(clear.players[2].hand).toEqual(g.players[2].hand);
  const self=pickSeat(stage,1),ownCard=stage.players[1].hand[1];
  expect(self.players[1].linked).toBe(true);
  expect(pickCard(self,ownCard).discardPile).toEqual([ownCard]);
});

test("[nzry_cuike] 摧克 checks the threshold after the strike, pays every mark and earns new ones in seat order",()=>{
  const stage=end(position(7));
  const threshold=pickSeat(stage,2);
  expect(threshold.players[1].strategy).toBe(8);
  expect(threshold.players[2].hp).toBe(3);
  expect(threshold.prompt).toMatchObject({kind:"pick",actor:1});
  const saved=decline(threshold);
  expect(saved.players[1].strategy).toBe(8);
  expect(saved.prompt?.kind).toBe("play");
  const swept=choose(threshold);
  expect(swept.stratagem).toEqual({actor:1,kind:"齐攻",targets:[2,3,0]});
  expect(swept.players.map(p=>p.hp)).toEqual([3,4,2,3]);
  expect(swept.players[1].strategy).toBe(3);
  expect(swept.events.filter(e=>e.type==="damage").map(e=>e.actor)).toEqual([2,2,3,0]);
  const capped=position(7);
  capped.players[2].shield=1;
  const blocked=pickSeat(end(capped),2);
  expect(blocked.players[1].strategy).toBe(7);
  expect(blocked.prompt?.kind).toBe("play");
  const scarce=position(8);
  scarce.players[2].linked=true;
  expect(pickSeat(end(scarce),2).players[2].linked).toBe(true);
  expect(decline(end(scarce)).prompt?.kind).toBe("play");
  scarce.players[1].delays.push({card:take(scarce,"乐不思蜀"),source:0});
  scarce.drawPile.push(take(scarce,"杀","♠"));
  expect(end(scarce).turn.seat).toBe(2);
});

test("[nzry_cuike] 摧克 defeating the last rival settles before a volley or the first play decision",()=>{
  for(const marks of [1,7]){
    const g=bench(["张飞",hero]);
    g.players[0].hp=1;
    g.players[1].strategy=marks;
    let t=pickSeat(end(g),0);
    while(t.prompt?.kind==="rescue")t=pass(t);
    expect(t.result).toBe(1);
    expect(t.winners).toEqual([1]);
    expect(t.prompt).toBe(null);
    expect(t.players[1].strategy).toBe(marks+1);
  }
});

test("[nzry_dinghuo] 绽火 requires marks and linked seats, keeps incomplete selections private and allows cancellation",()=>{
  const g=decline(end(position(3)));
  expect(available(g)).toBe(false);
  for(const i of [0,2,3])g.players[i].linked=true;
  g.players[1].strategy=0;
  expect(available(g)).toBe(false);
  g.players[1].strategy=3;
  const partial=pickSeat(activate(g,"绽火"),2);
  expect(options(partial).map(o=>o.target)).toEqual([0,3,undefined,undefined]);
  expect(perspective(partial,2).prompt).toMatchObject({title:"选择中",options:[]});
  expect(perspective(partial,2).actions).toEqual([]);
  expect(partial.players[1].strategy).toBe(3);
  expect(partial.events).toEqual(g.events);
  expect(partial.fireline).toBe(undefined);
  expect(()=>act(partial,{actor:2,at:partial.revision,type:"choose",index:0})).toThrow();
  const cancel=decline(partial);
  expect(cancel.players[1].spent).toBe(undefined);
  expect(cancel.players[1].strategy).toBe(3);
  expect(available(cancel)).toBe(true);
  const one=choose(partial,2);
  expect(one.players[1].strategy).toBe(0);
  expect(options(one).map(o=>o.target)).toEqual([2]);
});

test("[nzry_dinghuo] 绽火 strips selected equipment and cargo in seat order before the mandatory fire choice and chain",()=>{
  const g=position(2,"邓艾");
  for(const i of [0,2,3])g.players[i].linked=true;
  equip(g,0,"青釭剑");
  equip(g,2,"藤甲");
  equip(g,2,"木牛流马");
  const cargo=take(g,"桃");
  g.players[2].storage=[cargo];
  equip(g,3,"白银狮子");
  g.players[3].hp=3;
  const partial=pickSeat(activate(decline(end(g)),"绽火"),3);
  const interrupted=pickSeat(partial,2);
  expect(interrupted.prompt).toMatchObject({actor:2,title:"屯田"});
  expect(interrupted.players[1]).toMatchObject({strategy:0,spent:["绽火"]});
  expect(interrupted.fireline).toEqual({actor:1,targets:[2,3],next:1});
  expect(interrupted.players[2].equipment).toEqual({});
  expect(interrupted.players[2].storage).toEqual([]);
  expect(interrupted.discardPile.includes(cargo)).toBe(true);
  expect(interrupted.players[3].equipment).toEqual(g.players[3].equipment);
  expect(perspective(interrupted,0).prompt).toMatchObject({title:"选择中",options:[]});
  const ready=decline(interrupted);
  expect(ready.players[3].equipment).toEqual({});
  expect(ready.players[3].hp).toBe(4);
  expect(ready.players[0].equipment).toEqual(g.players[0].equipment);
  expect(options(ready).map(o=>o.target)).toEqual([2,3]);
  const hit=pickSeat(ready,2);
  expect(hit.players.map(p=>p.hp)).toEqual([3,4,3,3]);
  expect(hit.events.filter(e=>e.type==="damage" && e.nature==="fire")).toHaveLength(3);
  expect(hit.players[1].strategy).toBe(3);
  expect(hit.fireline).toBe(undefined);
  hit.players[2].linked=true;
  expect(available(hit)).toBe(false);
  const action=legalActions(ready)[0];
  expect(()=>certifyTrial(ready,{...hit,stratagem:{actor:1,kind:"点火",targets:[0]}},action)).toThrow();
  expect(()=>certifyTrial(ready,{...hit,players:hit.players.map(p=>p.seat===1?{...p,strategy:4}:p)},action)).toThrow();
  expect(()=>certifyTrial(interrupted,{...ready,disarms:[99]},legalActions(interrupted).at(-1)!)).toThrow();
});

test("[nzry_junlve] 军略 [nzry_cuike] 摧克 [nzry_dinghuo] 绽火 replay restores payment and a pending shot, rejecting a forged answer",()=>{
  const cfg=laboratory([hero,"刘备·神","张飞","马超"]);
  let m=newMatch(cfg,10);
  function next(f:(a:Action)=>boolean){
    const choice=legalActions(m.state).find(f);
    if(!choice)throw Error("Missing replay action");
    m=submit(m,choice);
  }
  next(a=>a.type==="choose" && a.index===1);
  next(a=>a.type==="choose");
  next(a=>a.type==="play" && a.target===3 && cfg.cards[a.card].name==="雷杀");
  next(a=>a.type==="pass");
  next(a=>a.type==="activate" && a.name==="绽火");
  next(a=>a.type==="choose" && a.index===0);
  expect(m.state.fireline).toEqual({actor:0,targets:[1],next:1});
  expect(restore(cfg,encode(m)).state).toEqual(m.state);
  next(a=>a.type==="choose");
  expect(restore(cfg,encode(m)).state).toEqual(m.state);
  expect(m.state.players[0]).toMatchObject({strategy:1,spent:["绽火"]});
  const fake=JSON.parse(encode(m));
  fake.moves.at(-1)[3]=1;
  expect(()=>restore(cfg,JSON.stringify(fake))).toThrow();
});
