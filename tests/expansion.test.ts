import { expect,test } from "nsh/test";
import { activate,bench,fixture,hurt,pickCard,pickSeat } from "./lab.ts";
import { can,choose,end,equip,pass,play,respond,run,take } from "./position.ts";
import { distance,legalActions,turnLimit } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import type { Game } from "../engine/model.ts";

const hasAction=(g:Game,name:string)=>legalActions(g).some(a=>a.type==="activate" && a.name===name);
const option=(g:Game,name:string)=>{
  if(g.prompt?.kind!=="pick")throw Error("Missing "+name);
  return choose(g,g.prompt.options.findIndex(o=>o.label===name));
};
const top=(g:Game,id:number)=>g.drawPile.push(id);
const useAs=(g:Game,id:number,as:string,target:number|null)=>run(g,a=>a.type==="play" && a.card===id && a.as===as && a.target===target,as);

test("[huoji] 火计 only converts a red hand card and pays a second card with the revealed suit",()=>{
  const g=bench(["卧龙诸葛亮","张飞"]);
  const [red,red2,black]=g.players[0].hand=[take(g,"闪","♥"),take(g,"桃","♥"),take(g,"杀","♣")];
  g.players[1].hand=[take(g,"杀","♥")];
  equip(g,0,"赤兔");
  const candidates=legalActions(g).filter(a=>a.type==="play" && a.as==="火攻" && a.target===1);
  expect(candidates).toHaveLength(2);
  expect(candidates.some(a=>"card" in a && a.card===black)).toBe(false);
  let n=useAs(g,red,"火攻",1);
  if(n.prompt?.kind==="counter")n=pass(n);
  n=pickCard(choose(n),red2);
  expect(n.players[1].hp).toBe(3);
  expect(n.players[0].hand).toEqual([black]);
  expect(n.events.some(e=>e.type==="damage" && e.nature==="fire")).toBe(true);
});

test("[kanpo] 看破 cancels a trick with a black cost and leaves red cards in hand",()=>{
  const g=bench(["张飞","卧龙诸葛亮"],[["决斗"]]);
  const [black,red]=g.players[1].hand=[take(g,"杀","♠"),take(g,"闪","♥")];
  const q=play(g,"决斗",1);
  expect(q.prompt).toMatchObject({kind:"counter",actor:1});
  const n=respond(q,"无懈可击");
  expect(n.players[1].hand).toEqual([red]);
  expect(n.discardPile.includes(black)).toBe(true);
  expect(n.players[1].hp).toBe(3);
});

test("[bazhen] 八阵 resolves a red judgment but gives way to real armor and armor bypass",()=>{
  const g=bench(["张飞","卧龙诸葛亮"],[["杀"]]);
  top(g,take(g,"桃"));
  const q=play(g,"杀",1);
  expect(q.prompt).toMatchObject({kind:"pick",title:"八卦阵"});
  expect(choose(q).players[1].hp).toBe(3);
  expect(choose(q,1).players[1].hp).toBe(2);
  equip(g,0,"青釭剑");
  expect(play(g,"杀",1).players[1].hp).toBe(2);
  const armor=bench(["张飞","卧龙诸葛亮"],[["杀"]]);
  equip(armor,1,"藤甲");
  expect(play(armor,"杀",1).events.some(e=>e.type==="immune")).toBe(true);
});

test("[lianhuan] 连环 admits a club hand card for a two-target link or a single recast",()=>{
  const g=bench(["庞统","张飞","黄盖"]);
  const id=take(g,"杀","♣");
  g.players[0].hand=[id,take(g,"杀","♠")];
  const n=play(g,"铁索连环",0,2);
  expect(n.players.map(p=>p.linked)).toEqual([true,false,true]);
  const r=run(g,a=>a.type==="recast" && a.card===id,"recast");
  expect(r.players[0].hand).toHaveLength(2);
  expect(r.discardPile).toEqual([id]);
  expect(legalActions(g).filter(a=>a.type==="recast")).toHaveLength(1);
});

test("[oldniepan] 涅槃 occurs only during dying, clears zones and cannot recur after a second defeat",()=>{
  const g=bench(["庞统","张飞"],[["桃","闪"]]);
  const p=g.players[0];
  expect(hasAction(g,"涅槃")).toBe(false);
  p.faceDown=true;p.linked=true;
  equip(g,0,"青釭剑");
  p.delays.push({card:take(g,"乐不思蜀"),source:1});
  const q=fixture(g,hurt(0,1,6));
  expect(q.prompt).toMatchObject({kind:"pick",actor:0,title:"涅槃"});
  const n=choose(q);
  expect(n.players[0]).toMatchObject({hp:3,linked:false,faceDown:false,life:"alive",equipment:{},delays:[],spent:["涅槃"]});
  expect(n.players[0].hand).toHaveLength(3);
  expect(n.discardPile).toHaveLength(4);
  const second=fixture(n,hurt(0,1,7));
  expect(second.players[0].spent).toEqual(["涅槃"]);
  expect(second.prompt?.kind==="pick" && second.prompt.title==="涅槃").toBe(false);
  expect(choose(q,1).prompt?.kind).toBe("rescue");
});

test("[duanliang] 断粮 uses black equipment and basics, range checks pre-payment and prevents duplicates",()=>{
  const g=bench(["徐晃","张飞","黄盖","关羽"]);
  g.players[0].hand=[take(g,"杀","♣"),take(g,"闪","♥"),take(g,"铁索连环","♠")];
  equip(g,0,"青釭剑");
  expect(can(g,"兵粮寸断",2)).toBe(false);
  g.players[2].hand=[take(g,"闪"),take(g,"闪"),take(g,"闪")];
  const offers=legalActions(g).filter(a=>a.type==="play" && a.as==="兵粮寸断" && a.target===2);
  expect(offers).toHaveLength(2);
  const n=useAs(g,g.players[0].equipment.weapon!,"兵粮寸断",2);
  expect(n.players[0].equipment.weapon).toBe(undefined);
  expect(n.players[2].delays[0].as).toBe("兵粮寸断");
  expect(can(n,"兵粮寸断",2)).toBe(false);
});

test("[jiezi] 截辎 draws once for another skipped draw phase, never for the owner's own phase",()=>{
  const g=bench(["徐晃","张飞"]);
  g.players[1].delays=[{source:0,card:take(g,"兵粮寸断")}];
  top(g,take(g,"杀","♠"));
  const n=end(g);
  expect(n.players[1].hand).toHaveLength(0);
  expect(n.players[0].hand).toHaveLength(1);
  expect(n.events.filter(e=>e.type==="skill" && e.name==="截辎")).toHaveLength(1);
  n.players[0].delays.push({source:1,card:take(n,"兵粮寸断")});
  top(n,take(n,"闪","♥"));
  expect(end(n).players[0].hand).toHaveLength(1);
});

test("[luanji] 乱击 spends exactly one matching pair, [xueyi] 血裔 tracks living allies of 群 including enemies",()=>{
  const names=["袁绍","吕布","华佗","张飞"];
  const g=bench(names,[],0);
  expect(turnLimit(g,g.players[0])).toBe(8);
  const non=bench(names);
  expect(turnLimit(non,non.players[0])).toBe(4);
  const [a,b,c]=g.players[0].hand=[take(g,"杀","♦"),take(g,"闪","♦"),take(g,"杀","♥")];
  const choices=legalActions(g).filter(x=>x.type==="play" && x.as==="万箭齐发");
  expect(choices).toHaveLength(1);
  expect(choices[0]).toMatchObject({materials:[a,b]});
  const n=play(g,"万箭齐发");
  expect(n.players.map(p=>p.hp)).toEqual([4,3,2,3]);
  expect(n.players[0].hand).toEqual([c]);
  expect(n.discardPile.length).toBe(2);
  const dead=fixture(n,hurt(1,0,4));
  expect(turnLimit(dead,dead.players[0])).toBe(6);
});

test("[weimu] 帷幕 excludes black single, mass and delayed tricks while red tricks remain legal",()=>{
  const g=bench(["张飞","贾诩","黄盖"]);
  const [black,red]=g.players[0].hand=[take(g,"过河拆桥","♠"),take(g,"过河拆桥","♥"),take(g,"南蛮入侵"),take(g,"兵粮寸断")];
  g.players[1].hand=[take(g,"闪")];
  const canTarget=(id:number)=>legalActions(g).some(a=>a.type==="play" && a.card===id && a.target===1);
  expect(canTarget(black)).toBe(false);
  expect(canTarget(red)).toBe(true);
  expect(can(g,"兵粮寸断",1)).toBe(false);
  const n=play(g,"南蛮入侵");
  expect(n.players[1].hp).toBe(3);
  expect(n.players[2].hp).toBe(3);
});

test("[wansha] 完杀 permits the dying patient and active owner to rescue, blocks all other aid",()=>{
  const g=bench(["贾诩","张飞","华佗"],[["桃"],["桃"],["桃","闪"]]);
  const n=fixture(g,hurt(1,0,4));
  expect(n.prompt).toMatchObject({kind:"rescue",actor:0});
  expect(pass(n).prompt).toMatchObject({kind:"rescue",actor:1});
  expect(respond(pass(n),"桃").players[1].hp).toBe(1);
  const fallen=pass(pass(n));
  expect(fallen.players[1].life).toBe("dead");
  expect(fallen.players[2].hand).toHaveLength(2);
});

test("[luanwu] 乱武 asks each other player in seat order and limits the attack to a closest target",()=>{
  const g=bench(["贾诩","张飞","华雄","黄盖"],[[],["杀"]]);
  const q=activate(g,"乱武");
  expect(hasAction(choose(q,1),"乱武")).toBe(true);
  const first=choose(q);
  if(first.prompt?.kind!=="pick")throw Error("expected forced attack");
  expect(first.prompt.options.map(o=>o.target)).toEqual([0,2,undefined]);
  const n=pickSeat(first,2);
  expect(n.players.map(p=>p.hp)).toEqual([3,4,4,3]);
  expect(n.turn.attacks).toBe(0);
  expect(hasAction(n,"乱武")).toBe(false);
});

test("[jushou] 据守 draws three then turns over, skips exactly the next full turn",()=>{
  const q=end(bench(["曹仁","张飞"]));
  const n=choose(q);
  expect(n.players[0].hand).toHaveLength(3);
  expect(n.players[0].faceDown).toBe(true);
  const again=end(n);
  expect(again.turn.seat).toBe(1);
  expect(again.players[0].faceDown).toBe(false);
  expect(again.players[0].hand).toHaveLength(3);
  expect(choose(q,1).players[0].faceDown).toBe(false);
});

test("[jiuchi] 酒池 consumes one spade while [roulin] 肉林 doubles dodge in both directions",()=>{
  const g=bench(["董卓","孙尚香"]);
  const id=take(g,"杀","♠");
  g.players[0].hand=[id,take(g,"杀","♣")];
  g.players[1].hand=[take(g,"闪"),take(g,"闪")];
  expect(legalActions(g).filter(a=>a.type==="play" && a.as==="酒")).toHaveLength(1);
  const q=play(useAs(g,id,"酒",null),"杀",1);
  expect(q.prompt).toMatchObject({kind:"evade",attack:{needed:2,damage:2}});
  expect(pass(respond(q,"闪")).players[1].hp).toBe(1);
  expect(respond(respond(q,"闪"),"闪").players[1].hp).toBe(3);
  const opposite=bench(["孙尚香","董卓"],[["杀"],["闪"]]);
  expect(respond(play(opposite,"杀",1),"闪").players[1].hp).toBe(7);
});

test("[benghuai] 崩坏 permits either sacrifice and never triggers on a tied minimum",()=>{
  const g=bench(["董卓","张飞"]);
  g.players[0].hp=6;
  const q=end(g);
  expect(q.prompt).toMatchObject({kind:"pick",title:"崩坏"});
  expect(choose(q).players[0]).toMatchObject({hp:5,maxHp:8});
  expect(choose(q,1).players[0]).toMatchObject({hp:6,maxHp:7});
  g.players[0].hp=4;
  expect(end(g).prompt).toMatchObject({kind:"play",actor:1});
});

test("[baonue] 暴虐 uses the damage dealer's judgment and a spade heals only the captain",()=>{
  const g=bench(["董卓","吕布","张飞"],[],0);
  g.players[0].hp=6;
  top(g,take(g,"杀","♠"));
  const q=fixture(g,hurt(2,1));
  expect(q.prompt).toMatchObject({kind:"pick",actor:1,title:"暴虐"});
  expect(choose(q).players[0].hp).toBe(7);
  expect(choose(q,1).players[0].hp).toBe(6);
  expect(fixture(g,hurt(1,2)).prompt?.kind).toBe("play");
});

test("[gzyinghun] 英魂 offers both reciprocal draw-discard operations with lost HP",()=>{
  const g=bench(["张飞","孙坚"],[["闪","闪","闪"]]);
  g.players[1].hp=2;
  const q=end(g);
  expect(q.prompt).toMatchObject({kind:"pick",actor:1,title:"英魂"});
  expect(choose(choose(q)).players[0].hand).toHaveLength(4);
  expect(choose(choose(choose(q,1))).players[0].hand).toHaveLength(2);
});

test("[jieming] 节命 resolves once per damage point, caps at five, may change recipients",()=>{
  const g=bench(["荀彧","董卓","张飞"],[[],["酒"],["闪"]]);
  const q=fixture(g,hurt(0,null,2));
  const first=pickSeat(q,1);
  expect(first.players[1].hand).toHaveLength(5);
  expect(pickSeat(first,2).players[2].hand).toHaveLength(4);
  expect(pickSeat(first,1).players[1].hand).toHaveLength(5);
});

test("[quhu] 驱虎 seals both point cards, charges a tie to the initiator, chooses a victim on victory",()=>{
  const g=bench(["荀彧","张飞","关羽"]);
  g.players[0].hand=[take(g,"杀","♦",13),take(g,"杀","♠",7)];
  g.players[1].hand=[take(g,"杀","♣",7)];
  const start=pickSeat(activate(g,"驱虎"),1);
  const second=choose(start);
  expect(second.players[0].hand).toHaveLength(2);
  expect(perspective(second,1).events.some(e=>e.type==="reveal")).toBe(false);
  const hidden=perspective(second,2);
  expect(hidden.prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
  const won=choose(second);
  expect(won.events.filter(e=>e.type==="reveal")).toHaveLength(2);
  const strike=pickSeat(won,2);
  expect(strike.players[2].hp).toBe(3);
  expect(strike.events.findLast(e=>e.type==="damage")).toMatchObject({source:1,actor:2});
  expect(hasAction(strike,"驱虎")).toBe(false);
  const tied=choose(choose(start,1));
  expect(tied.players[0].hp).toBe(2);
  expect(tied.prompt).toMatchObject({kind:"pick",title:"节命"});
});

test("[tianyi] 天义 changes attack quota, range and target count for the current turn only",()=>{
  const g=bench(["太史慈","张飞","关羽","黄盖"]);
  g.players[0].hand=[take(g,"杀","♦",13),take(g,"杀","♣",2),take(g,"杀"),take(g,"杀"),take(g,"杀")];
  g.players[1].hand=[take(g,"杀","♣",8)];
  expect(can(g,"杀",2)).toBe(false);
  const pick=pickSeat(activate(g,"天义"),1);
  const win=choose(choose(pick)), lose=choose(choose(pick,1));
  expect(can(lose,"杀",1)).toBe(false);
  const a=play(win,"杀",1,2);
  expect(a.players.map(p=>p.hp)).toEqual([4,3,3,4]);
  const b=play(a,"杀",2);
  expect(can(b,"杀")).toBe(false);
  expect(end(b).turn.flags.includes("天义胜")).toBe(false);
});

test("[qiangxix] 强袭 spends a weapon or health at most twice and cannot strike the same seat again",()=>{
  const g=bench(["典韦","张飞","关羽","黄盖"]);
  equip(g,0,"青釭剑");
  const q=activate(g,"强袭");
  const a=pickCard(q,g.players[0].equipment.weapon!);
  expect(a.players[0].equipment.weapon).toBe(undefined);
  const next=activate(a,"强袭");
  expect(next.prompt?.kind==="pick" && next.prompt.options.some(o=>o.target===1)).toBe(false);
  const b=pickSeat(next,2);
  expect(b.players.map(p=>p.hp)).toEqual([3,3,3,4]);
  expect(hasAction(b,"强袭")).toBe(false);
});

test("[xinliegong] 烈弓 compares printed rank for range and checks hand and health after payment",()=>{
  const g=bench(["黄忠","张飞","关羽","黄盖"]);
  g.players[0].hand=[take(g,"杀","♠",7),take(g,"闪")];
  g.players[2].hand=[take(g,"闪")];
  const q=play(g,"杀",2);
  expect(q.prompt).toMatchObject({kind:"pick",title:"烈弓"});
  expect(choose(q).players[2].hp).toBe(2);
  expect(choose(q,1).prompt?.kind).toBe("evade");
  g.players[0].hand.push(take(g,"桃"));
  g.players[2].hp--;
  expect(choose(play(g,"杀",2)).players[2].hp).toBe(2);
});

test("[qimou] 奇谋 buys range and quota once, [xinkuanggu] 狂骨 rechecks each nearby wound",()=>{
  const g=bench(["魏延","张飞","关羽","黄盖"],[["杀","杀","杀"]]);
  expect(distance(g,0,2)).toBe(2);
  expect(fixture(g,hurt(2,0)).prompt?.kind).toBe("play");
  const n=choose(activate(g,"奇谋"),0);
  expect(n.players[0].hp).toBe(3);
  expect(distance(n,0,2)).toBe(1);
  expect(hasAction(n,"奇谋")).toBe(false);
  const q=fixture(n,hurt(2,0,2));
  const h=option(q,"回复");
  expect(h.players[0].hp).toBe(4);
  const a=option(h,"摸一张");
  expect(a.players[0].hand).toHaveLength(4);
  const b=choose(play(a,"杀",1),1);
  expect(can(b,"杀")).toBe(true);
  const c=choose(play(b,"杀",1),1);
  expect(can(c,"杀")).toBe(false);
  const d=end(c);
  expect(distance(d,0,2)).toBe(2);
  expect(d.players[0].spent).toEqual(["奇谋"]);
});

test("[hongyan] 红颜 changes spade judgment locally, [retianxiang] 天香 redirects either loss or damage",()=>{
  const g=bench(["张飞","小乔","华雄"]);
  const id=take(g,"杀","♠");
  g.players[1].hand=[id,take(g,"杀","♣")];
  const q=fixture(g,hurt(1,0,3));
  expect(q.prompt).toMatchObject({kind:"pick",actor:1});
  const direction=pickSeat(q,2);
  const damage=choose(direction);
  expect(damage.players[1].hp).toBe(3);
  expect(damage.players[2].hp).toBe(5);
  expect(damage.players[2].hand).toHaveLength(1);
  expect(damage.events.findLast(e=>e.type==="damage")).toMatchObject({actor:2,source:0,amount:1});
  const loss=choose(direction,1);
  expect(loss.players[2].hand).toEqual([id]);
  expect(loss.scenario.cards[id].suit).toBe("♠");
  expect(loss.events.some(e=>e.type==="damage")).toBe(false);
  g.players[1].delays=[{card:take(g,"乐不思蜀"),source:0}];
  top(g,take(g,"杀","♠"));
  expect(end(g).prompt).toMatchObject({kind:"play",actor:1});
  checkState(g);
});

test("[releiji] 雷击 tests both black suits and [guidao] 鬼道 replaces a judge with black equipment",()=>{
  const g=bench(["张飞","张角"],[["杀"],["闪"]]);
  g.players[1].hp=2;
  equip(g,1,"青釭剑");
  const old=take(g,"杀","♣");
  top(g,old);
  const q=pickSeat(respond(play(g,"杀",1),"闪"),0);
  expect(q.prompt).toMatchObject({kind:"pick",actor:1});
  const swapped=pickCard(q,g.players[1].equipment.weapon!);
  expect(swapped.players[1].hand).toEqual([old]);
  expect(swapped.players[1].equipment.weapon).toBe(undefined);
  expect(swapped.players.map(p=>p.hp)).toEqual([2,2]);
  const keep=option(q,"不改判");
  expect(keep.players.map(p=>p.hp)).toEqual([3,3]);
  expect(keep.events.findLast(e=>e.type==="damage")).toMatchObject({source:1,actor:0,nature:"thunder"});
});

test("[huangtian] 黄天 accepts one dodge or lightning from another 群 seat only with the captain trait",()=>{
  const names=["吕布","张角","张飞"], hands=[["闪","闪电","桃"]];
  const g=bench(names,hands,1);
  const q=activate(g,"黄天");
  expect(q.prompt?.kind==="pick" && q.prompt.options.length).toBe(3);
  const n=choose(q,1);
  expect(n.players[1].hand).toEqual([g.players[0].hand[1]]);
  expect(hasAction(n,"黄天")).toBe(false);
  expect(hasAction(bench(names,hands),"黄天")).toBe(false);
  expect(hasAction(bench(["张飞","张角"],hands,1),"黄天")).toBe(false);
});
