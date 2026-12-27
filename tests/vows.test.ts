import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {can,choose,end,equip,pass,play,respond} from "./position.ts";
import {legalActions} from "../engine/rules.ts";

test("[nzry_juzhan] 拒战 changes only when accepted, and excludes the defender from later directed and area uses",()=>{
  const g=bench(["张飞","严颜","吕布"],[["杀","杀","决斗","南蛮入侵"],["闪"]]);
  const q=play(g,"杀",1);
  expect(q.prompt).toMatchObject({title:"拒战 · 阳",actor:1});
  const no=respond(choose(q,1),"闪");
  expect(can(no,"杀",1)).toBe(true);
  expect(no.players[1].yin).toBe(undefined);
  const t=respond(choose(q),"闪");
  expect(t.players[1].yin).toBe(true);
  expect(t.players[1].hand).toHaveLength(1);
  expect(t.players[0].hand).toHaveLength(4);
  expect(can(t,"杀",1)).toBe(false);
  expect(can(t,"决斗",1)).toBe(false);
  expect(can(t,"杀",2)).toBe(true);
  let area=play(t,"南蛮入侵");
  while(area.prompt?.kind==="counter")area=pass(area);
  expect(area.players[1].hp).toBe(4);
  expect(area.players[2].hp).toBe(3);
  expect(end(area).turn.bans).toBe(undefined);
});

test("[nzry_juzhan] 拒战 takes before evasion and never blocks the slash already in flight",()=>{
  const g=bench(["严颜","张飞"],[["杀","决斗","万箭齐发"],["闪"]]);
  g.players[0].yin=true;
  const dodge=g.players[1].hand[0];
  const q=play(g,"杀",1);
  expect(q.prompt).toMatchObject({title:"拒战 · 阴",actor:0});
  const t=choose(q);
  expect(t.players[0].hand).toContain(dodge);
  expect(t.players[0].yin).toBe(false);
  expect(t.players[1].hp).toBe(3);
  expect(can(t,"决斗",1)).toBe(false);
  expect(can(t,"万箭齐发")).toBe(false);
  expect(respond(choose(q,1),"闪").players[0].yin).toBe(true);
});

test("[dcwanglie] 往烈 counts other-directed uses once even with multiple targets and ignores plays on self",()=>{
  const g=bench(["陈到","张飞","吕布","关羽"],[["酒","铁索连环","杀","顺手牵羊"],[],["闪","酒"]]);
  let q=choose(play(g,"酒"),1);
  expect(can(q,"杀",2)).toBe(true);
  q=choose(play(q,"铁索连环",1,3),1);
  expect(q.turn.directed).toBe(1);
  expect(can(q,"杀",2)).toBe(true);
  q=respond(choose(play(q,"杀",2),1),"闪");
  expect(q.turn.directed).toBe(2);
  expect(can(q,"顺手牵羊",2)).toBe(false);
  expect(q.turn.played).toBe(3);
});

test("[dcwanglie] 往烈 ignores responses to a selected attack, retains armor immunity and permits self only afterwards",()=>{
  const g=bench(["陈到","张飞"],[["杀","无中生有","决斗","铁索连环"],["闪"]]);
  const q=play(g,"杀",1);
  expect(q.prompt).toMatchObject({title:"往烈"});
  expect(q.players[0].hand).toHaveLength(4);
  expect(choose(q,1).prompt).toMatchObject({kind:"evade"});
  const t=choose(q);
  expect(t.players[1].hp).toBe(3);
  expect(t.players[1].hand).toHaveLength(1);
  expect(can(t,"无中生有")).toBe(true);
  expect(can(t,"决斗")).toBe(false);
  expect(can(t,"铁索连环",0)).toBe(true);
  expect(can(t,"铁索连环",1)).toBe(false);
  expect(legalActions(t).some(a=>a.type==="recast")).toBe(true);
  equip(g,1,"藤甲");
  expect(choose(play(g,"杀",1)).players[1].hp).toBe(4);
});

test("[dcwanglie] 往烈 prevents counters and combat replies without consuming anyone else's cards",()=>{
  for(const [name,reply] of [["决斗","杀"],["南蛮入侵","杀"],["万箭齐发","闪"]]){
    const g=bench(["陈到","张飞","吕布"],[[name],[reply],["无懈可击"]]);
    const pending=play(g,name,name==="决斗"?1:undefined);
    expect(choose(pending,1).prompt).toMatchObject({kind:"counter"});
    const t=choose(pending);
    expect(t.prompt).toMatchObject({kind:"play"});
    expect(t.players[1].hp).toBe(3);
    expect(t.players[2].hp).toBe(name==="决斗"?4:3);
    expect(t.players[2].hand).toEqual(g.players[2].hand);
    expect(t.players[1].hand).toEqual(g.players[1].hand);
  }
  const g=bench(["陈到","张飞","吕布"],[["借刀杀人"],["杀"]]);
  equip(g,1,"青釭剑");
  const q=play(g,"借刀杀人",1,2);
  expect(choose(q,1).prompt).toMatchObject({kind:"borrow"});
  const t=choose(q);
  expect(t.players[0].hand).toEqual([g.players[1].equipment.weapon!]);
  expect(t.players[1].equipment.weapon).toBe(undefined);
});
