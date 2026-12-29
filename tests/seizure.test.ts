import {yieldBetweenActions} from "./yield.ts";
import {expect,test} from "nsh/test";
import {bench,fixture,hurt,activate,pickSeat,pickCard} from "./lab.ts";
import {can,choose,end,equip,play,run,take} from "./position.ts";
import {act,chooseBotAction,createGame,perspective,legalActions,turnLimit} from "../engine/index.ts";
import {distance,has} from "../engine/rules.ts";
import {publicSkills} from "../engine/abilities/loadout.ts";
import {newMatch,submit,encode,restore} from "../engine/match.ts";
import {raidFrame} from "../engine/abilities/seizure.ts";
import {certifyTrial} from "../engine/abilities/certify.ts";
import {slots} from "../engine/abilities/slots.ts";
import type {Action,Game} from "../engine/model.ts";
import {seizable} from "../engine/generated.ts";
import {actors,laboratory} from "../standard/lab.ts";

const commander="张辽·神";
function option(g:Game,text:string){
  if(g.prompt?.kind!=="pick")throw Error("Missing choice "+text);
  return choose(g,g.prompt.options.findIndex(o=>o.label===text));
}

test("[drlt_duorui] 夺锐 only offers printed ordinary skills after actual outgoing play-phase damage",()=>{
  const g=bench([commander,"孙权","关羽"],[["杀","酒"],["桃"]]);
  const menu=play(g,"杀",1);
  const own=perspective(menu,0),other=perspective(menu,2);
  expect(other.prompt).toMatchObject({title:"选择中",options:[]});
  expect(other.actions).toEqual([]);
  expect(own.prompt).toMatchObject({title:"夺锐",actor:0});
  if(own.prompt?.kind!=="pick")throw Error("Missing capture");
  expect(own.prompt.options.map(o=>o.label)).toEqual(["制衡 · 废除武器","制衡 · 废除防具",
    "制衡 · 废除进攻坐骑","制衡 · 废除防御坐骑","制衡 · 废除宝物","放弃"]);
  expect(own.prompt.options.every(o=>!("steps" in o))).toBe(true);
  expect(own.players[1].handSize).toBe(1);
  const decline=option(menu,"放弃");
  expect(decline.players[0].disabled).toBe(undefined);
  expect(has(decline.players[1],"制衡")).toBe(true);
  const use=option(menu,"制衡 · 废除进攻坐骑");
  expect(use.players[0].disabled).toEqual(["offensive"]);
  expect(has(use.players[0],"制衡")).toBe(true);
  expect(has(use.players[0],"救援")).toBe(false);
  expect(has(use.players[1],"制衡")).toBe(false);
  expect(has(use.players[1],"救援")).toBe(true);
  expect(legalActions(use).some(a=>a.type==="activate" && a.name==="制衡")).toBe(true);
  expect(legalActions(end(use)).some(a=>a.type==="activate" && a.name==="制衡")).toBe(false);
  const action=legalActions(menu)[0];
  expect(()=>certifyTrial(menu,{...use,exchange:undefined},action)).toThrow();
  const forged=choose(menu);
  delete forged.players[1].withheld;
  expect(()=>certifyTrial(menu,forged,action)).toThrow();
});

test("[drlt_duorui] 夺锐 removes the chosen gear and its cargo, closes just one slot and never loans twice",()=>{
  const g=bench([commander,"张飞","关羽"],[["杀","杀","杀"]]);
  equip(g,0,"木牛流马");
  const storage=take(g,"酒"),treasure=g.players[0].equipment.treasure!;
  g.players[0].storage.push(storage);
  const q=option(play(g,"杀",1),"咆哮 · 废除宝物");
  expect(q.discardPile).toContain(storage);
  expect(q.discardPile).toContain(treasure);
  expect(q.players[0].storage).toEqual([]);
  expect(publicSkills(q.players[0])).toContain("咆哮");
  expect(publicSkills(q.players[1])).not.toContain("咆哮");
  expect(can(q,"杀",2)).toBe(true);
  const again=play(q,"杀",2);
  expect(again.prompt?.kind).toBe("play");
  expect(again.players[0].disabled).toEqual(["treasure"]);
  expect(again.players[2].withheld).toBe(undefined);
  again.players[1].faceDown=true;
  const released=end(again);
  expect(released.turn.seat).toBe(2);
  expect(has(released.players[1],"咆哮")).toBe(true);
  expect(has(released.players[0],"咆哮")).toBe(false);
  expect(released.players[0].disabled).toEqual(["treasure"]);
});

test("[drlt_duorui] 夺锐 grants 枭姬 and 淑慎 only after the actual loss and armor recovery",()=>{
  const g=bench([commander,"孙尚香","关羽"],[["杀"]]);
  equip(g,0,"青釭剑");
  equip(g,0,"藤甲");
  equip(g,1,"八卦阵");
  const q=option(play(g,"杀",1),"枭姬 · 废除武器");
  expect(q.prompt?.kind).toBe("play");
  expect(q.players[0].hand).toEqual([]);
  expect(q.discardPile).toContain(g.players[0].equipment.weapon);
  const lost=fixture(q,{kind:"discard",actor:1,card:g.players[1].equipment.armor!});
  expect(lost.prompt?.kind).toBe("play");
  const trigger=fixture(lost,{kind:"discard",actor:0,card:g.players[0].equipment.armor!});
  expect(trigger.prompt).toMatchObject({title:"枭姬",actor:0});
  expect(choose(trigger).players[0].hand).toHaveLength(2);

  const h=bench([commander,"甘夫人","关羽"],[["杀","桃"]]);
  h.players[0].hp=2;
  equip(h,0,"白银狮子");
  const healed=option(play(h,"杀",1),"淑慎 · 废除防具");
  expect(healed.players[0].hp).toBe(3);
  expect(healed.prompt?.kind).toBe("play");
  expect(play(healed,"桃").prompt).toMatchObject({title:"淑慎",actor:0});
});

test("[drlt_duorui] 夺锐 waits for 良姻 on lost cargo, then replays the exact loan",()=>{
  const cfg=laboratory([commander,"孙尚香","周妃","关羽"]);
  let m=newMatch(cfg,56);
  function next(f:(a:Action)=>boolean){
    const a=legalActions(m.state).find(f);
    if(!a)throw Error("Missing replay action");
    m=submit(m,a);
  }
  function select(label?:string){
    const q=m.state.prompt;
    next(a=>a.type==="choose" && q?.kind==="pick" && (!label || q.options[a.index].label===label));
  }
  next(a=>a.type==="play" && cfg.cards[a.card].name==="木牛流马");
  next(a=>a.type==="activate" && a.name==="木牛流马");
  select();
  select("自己");
  select();
  select("放弃");
  next(a=>a.type==="play" && cfg.cards[a.card].name==="杀" && a.target===1);
  const menu=m.state;
  select("枭姬 · 废除宝物");
  const waiting=m.state,loan={owner:0,target:1,skill:"枭姬"};
  expect(waiting.prompt).toMatchObject({actor:2,title:"良姻 · 各弃一张"});
  expect(waiting.players[0]).toMatchObject({disabled:["treasure"],storage:[]});
  expect(perspective(waiting,1).prompt).toMatchObject({title:"选择中",options:[]});
  const unreserved={...waiting,stack:waiting.stack.filter(e=>e.kind!=="seizure")};
  expect(()=>certifyTrial(menu,unreserved,m.moves.at(-1)!)).toThrow();
  for(const actor of [2,2,0]){
    expect(m.state.prompt?.actor).toBe(actor);
    expect(raidFrame(m.state)).toMatchObject({pending:true,loan});
    expect(has(m.state.players[0],"枭姬")).toBe(false);
    expect(has(m.state.players[1],"枭姬")).toBe(true);
    expect(restore(cfg,encode(m)).state).toEqual(m.state);
    select();
  }
  expect(m.state.prompt?.kind).toBe("play");
  expect(raidFrame(m.state)).toMatchObject({pending:false,loan});
  expect(has(m.state.players[0],"枭姬")).toBe(true);
  expect(has(m.state.players[1],"枭姬")).toBe(false);
  expect(restore(cfg,encode(m)).state).toEqual(m.state);
  const forged=JSON.parse(encode(m));
  forged.moves.at(-1)[1]=2;
  expect(()=>restore(cfg,JSON.stringify(forged))).toThrow();
});

test("[drlt_duorui] 夺锐 has no second price when all slots are closed and expires after the target's extra turn",()=>{
  const g=bench([commander,"关羽","吕布"]);
  g.players[0].disabled=slots;
  const q=option(fixture(g,hurt(2,0)),"无双");
  expect(q.players[0].disabled).toEqual(slots);
  expect(has(q.players[0],"无双")).toBe(true);
  const other=fixture(q,{kind:"extraTurn",target:2});
  const extra=end(other);
  expect(extra.turn).toMatchObject({seat:2,extra:true});
  expect(has(extra.players[2],"无双")).toBe(false);
  const released=end(extra);
  expect(released.turn.seat).toBe(1);
  expect(has(released.players[2],"无双")).toBe(true);
  expect(has(released.players[0],"无双")).toBe(false);
});

test("[drlt_duorui] 夺锐 transfers subscriptions in both directions and clears on either death or permanent loss",()=>{
  const g=bench([commander,"马超","蔡文姬","张飞"]);
  const q=option(fixture(g,hurt(1,0)),"马术 · 废除防具");
  expect(distance(q,0,2)).toBe(1);
  expect(distance(q,1,3)).toBe(2);
  expect(distance(g,1,3)).toBe(1);
  expect(has(q.players[1],"铁骑")).toBe(true);
  const giver=fixture(q,hurt(2,1,3));
  expect(giver.players[1].silenced).toBe(true);
  expect(has(giver.players[0],"马术")).toBe(true);
  const curse=fixture(q,hurt(2,0,3));
  expect(curse.players[0].silenced).toBe(true);
  expect(curse.players[0].seized).toBe(undefined);
  expect(has(curse.players[1],"马术")).toBe(true);
  for(const [target,source] of [[0,3],[1,3]]){
    const t=fixture(q,hurt(target,source,5));
    expect(t.players[target].life).toBe("dead");
    expect(t.players[0].seized).toBe(undefined);
    expect(t.players[1].withheld).toBe(undefined);
  }
});

test("[drlt_duorui] 夺锐 never borrows on a shield, direct loss, self injury, another turn, or an unavailable target",()=>{
  const g=bench([commander,"张飞","关羽"]);
  g.players[1].shield=1;
  const shielded=fixture(g,hurt(1,0),hurt(0,0),hurt(2,null),{kind:"loseHp",target:1,amount:1});
  expect(shielded.prompt?.kind).toBe("play");
  expect(fixture(shielded,hurt(1,0,4)).players[1].life).toBe("dead");
  const other=bench(["张飞",commander,"关羽"]);
  expect(fixture(other,hurt(2,1)).prompt?.kind).toBe("play");
  const banned=bench([commander,"于吉","张飞"]);
  expect(fixture(banned,hurt(1,0)).prompt?.kind).toBe("play");
  for(const [name,list] of seizable){
    const hero=actors.find(x=>x.name===name)!;
    expect(list.every(s=>hero.skills.includes(s))).toBe(true);
    expect(list.some(s=>["涅槃","护驾","救援","激将","血裔","魂姿","雄乱","化身","不屈"].includes(s))).toBe(false);
  }
});

test("[drlt_zhiti] 止啼 applies only to wounded others in current attack range, down to zero",()=>{
  const g=bench([commander,"张飞","吕布","关羽"]);
  const [p,t,far,healthy]=g.players;
  p.hp=t.hp=far.hp=1;
  expect(turnLimit(g,p)).toBe(1);
  expect(turnLimit(g,t)).toBe(0);
  expect(turnLimit(g,healthy)).toBe(healthy.hp);
  expect(turnLimit(g,far)).toBe(1);
  equip(g,0,"青釭剑");
  expect(turnLimit(g,far)).toBe(0);
  p.silenced=true;
  expect(turnLimit(g,t)).toBe(1);
});

test("[drlt_zhiti] 止啼 consumes one recovery per hit, never on nearby healthy, distant, or absent sources",()=>{
  const g=bench([commander,"张飞","吕布","关羽"]);
  g.players[0].disabled=["weapon","armor"];
  g.players[1].hp=g.players[2].hp=2;
  for(const source of [2,3,null,0])expect(fixture(g,hurt(0,source)).prompt?.kind).toBe("play");
  const q=fixture(g,hurt(0,1,2));
  expect(q.prompt).toMatchObject({title:"止啼 · 受伤",actor:0});
  expect(legalActions(q)).toHaveLength(2);
  const t=option(q,"恢复防具");
  expect(t.players[0].disabled).toEqual(["weapon"]);
  expect(t.prompt?.kind).toBe("play");
  t.players[0].disabled=[];
  expect(()=>certifyTrial(q,t,legalActions(q)[1])).toThrow();
});

test("[drlt_zhiti] 止啼 settles a duel after its damage and distinguishes an invasion and a lost duel",()=>{
  const g=bench([commander,"张飞","吕布"],[["决斗","南蛮入侵"]]);
  g.players[0].disabled=["weapon"];
  const duel=option(play(g,"决斗",1),"放弃");
  expect(duel.prompt).toMatchObject({title:"止啼 · 决斗"});
  expect(choose(duel).players[0].disabled).toEqual([]);
  const invasion=option(option(play(g,"南蛮入侵"),"放弃"),"放弃");
  expect(invasion.players[0].disabled).toEqual(["weapon"]);
  g.players[1].hand.push(take(g,"杀"));
  const lost=run(play(g,"决斗",1),a=>a.type==="respond","answer duel");
  expect(lost.players[0].hp).toBe(3);
  expect(lost.players[0].disabled).toEqual(["weapon"]);
});

test("[drlt_zhiti] 止啼 recognizes the defending winner of a sealed comparison, never a tie",()=>{
  for(const win of [true,false]){
    const g=bench(["太史慈",commander,"吕布"]);
    g.players[0].hp=3;
    g.players[1].disabled=["armor"];
    const low=take(g,"杀","♠",7),other=take(g,"杀","♣",win?8:7);
    g.players[0].hand.push(low);
    g.players[1].hand.push(other);
    const first=pickSeat(activate(g,"天义"),1);
    const last=pickCard(first,low);
    expect(perspective(last,1).events.some(e=>e.type==="reveal" && e.card===low)).toBe(false);
    const result=pickCard(last,other);
    if(win){
      expect(result.prompt).toMatchObject({title:"止啼 · 拼点",actor:1});
      expect(choose(result).players[1].disabled).toEqual([]);
    }else expect(result.players[1].disabled).toEqual(["armor"]);
  }
});

test("[drlt_zhiti] 止啼 seed 51 leaves the zero-limit 连营 draw available but the bot ends its discard",async()=>{
  let g=createGame(laboratory([commander,"陆逊","貂蝉","伊籍","诸葛亮·神"],{captain:0}),51);
  let tested=false;
  while(g.result===null && g.revision<1200){
    const v=perspective(g,g.prompt!.actor),a=chooseBotAction(v);
    if(v.prompt?.kind==="pick" && v.prompt.title==="连营" && v.turn.phase==="discard" &&
        v.viewer===v.turn.seat && !v.players[v.viewer].limit){
      tested=true;
      expect(v.actions).toHaveLength(2);
      expect(a).toMatchObject({type:"choose",index:1});
    }
    g=act(g,a);
    if(g.revision%64===0)await yieldBetweenActions();
  }
  expect(tested).toBe(true);
  expect(g.result===null).toBe(false);
});
