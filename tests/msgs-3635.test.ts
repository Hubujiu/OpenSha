import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { addresses,afterLongdan,convert,jizhu,jizhuWindow,longdanOptions,progress,
  recharge,startYun,yunView,zhaoyun } from "../engine/abilities/msgs-3635.ts";
import { bench,fixture } from "./lab.ts";
import { pass,play,respond,run } from "./position.ts";
import { sameAction } from "../engine/rules.ts";

const dragon=(seq:number,owner=0)=>({owner,seq,key:zhaoyun.longdan});
const pact=(seq:number)=>({owner:0,seq,key:zhaoyun.jizhu});
const prepare=(g:Game):Game=>({...g,turn:{...g.turn,phase:"prepare"}});
const end=(g:Game,seat=1):Game=>({...g,turn:{...g.turn,phase:"end",seat,number:g.turn.number+1}});
const options=(g:Game,s=startYun(0))=>longdanOptions(g,s,s.owner,zhaoyun.longdan);

test("3635/3636: one private charge, no unmetered or stale use, paid native slash and delayed draw",()=>{
  const g=bench(["赵云","张飞","关羽","吕布"],[["闪","桃","决斗"]]),s=startYun(0);
  expect(yunView(s,0)).toEqual({upgraded:false,charge:1});
  expect(yunView(s,1)).toEqual({upgraded:false});
  expect(longdanOptions(g,s,1,zhaoyun.longdan)).toEqual([]);
  expect(longdanOptions(g,s,0,zhaoyun.jizhu)).toEqual([]);
  const a=options(g,s);
  expect(a).toHaveLength(2);
  expect(a.every(x=>x.type==="play" && x.card===g.players[0].hand[0] &&
    x.as==="杀" && x.target!==2)).toBe(true);
  expect(convert(g,s,dragon(1),null)).toBe(undefined);
  expect(convert(g,s,dragon(1),{...a[0],at:g.revision+1})).toBe(undefined);
  expect(convert(g,s,pact(1),a[0])).toBe(undefined);
  expect(s).toEqual(startYun(0));
  const paid=convert(g,s,dragon(1),a[0])!;
  expect(paid.address).toEqual({versionKey:"msgs-3635-classic",skillId:"sk-3636",
    sourceId:"printed",kind:"skill",branchId:"convert"});
  expect(convert(g,s,dragon(2),a[0])).toBe(undefined);
  expect(yunView(s,1)).toEqual({upgraded:false});
  expect(s.charge).toBe(0);
  expect(options(g,s)).toEqual([]);
  let done=run(g,x=>sameAction(x,paid.action),"龙胆");
  if(done.prompt?.kind==="evade")done=pass(done);
  expect(done.players[1].hp).toBe(3);
  expect(done.players[0].hand).toHaveLength(2);
  const restored=JSON.parse(JSON.stringify(s));
  expect(afterLongdan(s,dragon(2),999)).toBe(undefined);
  const reward=afterLongdan(s,dragon(3),1)!;
  expect(afterLongdan(restored,dragon(3),1)).toEqual(reward);
  expect(afterLongdan(s,dragon(4),1)).toBe(undefined);
  expect(fixture(done,reward).players[0].hand).toHaveLength(3);
});

test("3635/3636: direct dodge by elemental slash is a use, Duel provision is play only",()=>{
  const s=startYun(1),g=bench(["张飞","赵云"],[["杀"],["雷杀"]]);
  const q=play(g,"杀",1);
  const r=convert(q,s,dragon(1,1),options(q,s)[0])!;
  expect(r.mode).toBe("use");
  expect(respond(q,"闪").players[1].hp).toBe(4);
  expect(afterLongdan(s,dragon(2,1),1)).toEqual({kind:"draw",actor:1,count:1});
  const t=startYun(1),duel=play(bench(["张飞","赵云"],[["决斗"],["闪"]]),"决斗",1);
  const d=convert(duel,t,dragon(1,1),options(duel,t)[0])!;
  expect(d.mode).toBe("playOut");
  expect(t.charge).toBe(0);
  expect(respond(duel,"杀").players[1].hand).toEqual([]);
  expect(afterLongdan(t,dragon(2,1),1)).toBe(undefined);
});

test("3635/3636: one refill per turn close including other seats, saturating at three",()=>{
  const g=bench(["赵云","张飞"]),s=startYun(0);
  recharge(g,s,dragon(1),"endPhase");
  expect(s.charge).toBe(1);
  recharge(g,s,dragon(2),"turnEnd");
  recharge(g,s,dragon(3),"turnEnd");
  expect(s.charge).toBe(2);
  const p=end(g);
  recharge(p,s,dragon(4),"turnEnd");
  expect(s.charge).toBe(3);
  recharge(end(p,0),s,dragon(5),"turnEnd");
  expect(s.charge).toBe(3);
});

test("3635/3637: optional prepare and failed pact, duplicate and outsider facts give no credit",()=>{
  const g=bench(["赵云","张飞","吕布"]),s=startYun(0);
  const choice={partner:1,goal:"同仇"} as const;
  expect(jizhu(g,s,pact(1),choice)).toBe(undefined);
  expect(jizhu(prepare(g),s,pact(1),{...choice,partner:0})).toBe(undefined);
  expect(jizhu(prepare(g),s,pact(1),null)).toEqual({});
  expect(jizhu(prepare(g),s,pact(2),choice)).toBe(undefined);
  const t=startYun(0);
  expect(jizhu(prepare(g),t,pact(1),choice)).toEqual({address:addresses.cooperate});
  progress(t,pact(2),{kind:"damage",actor:0,amount:3});
  progress(t,pact(2),{kind:"damage",actor:1,amount:1});
  progress(t,pact(3),{kind:"damage",actor:2,amount:1});
  expect(jizhuWindow(end(g),t,pact(4),"turnEnd")).toBe(undefined);
  expect(t.pact).toBe(undefined);
  expect(t.upgradedAt).toBe(undefined);
});

test("3635/3637: four classic goals, next partner close, private replay, owner end-phase expiry",()=>{
  const g=bench(["赵云","张飞","吕布"],[["桃","决斗"]]);
  for(const goal of ["同仇","并进","疏财","勠力"] as const){
    const s=startYun(0);
    jizhu(prepare(g),s,pact(1),{partner:1,goal});
    let seq=2;
    if(goal==="同仇" || goal==="并进"){
      for(const actor of [0,1])progress(s,pact(seq++),goal==="同仇"?
        {kind:"damage",actor,amount:2}:{kind:"draw",actor,amount:4});
    }else{
      for(const suit of ["♠","♠","♥","♣","♦"] as const)
        progress(s,pact(seq++),{kind:goal==="疏财"?"discard":seq%2?"use":"playOut",actor:seq%2,suit});
    }
    expect(options(g,s)).toEqual([]);
    expect(jizhuWindow(end(g,2),s,pact(8),"turnEnd")).toBe(undefined);
    expect(jizhuWindow(end(g),s,pact(9),"endPhase")).toBe(undefined);
    const copy=JSON.parse(JSON.stringify(s));
    const up=jizhuWindow(end(g),s,pact(10),"turnEnd");
    expect(up).toEqual({address:addresses.upgrade});
    expect(jizhuWindow(end(g),copy,pact(10),"turnEnd")).toEqual(up);
    expect(copy).toEqual(s);
    const next=end(end(g),0),playPhase:Game={...g,turn:{...g.turn,number:next.turn.number}};
    const actions=options(playPhase,s);
    expect(actions.some(a=>a.type==="play" && a.as==="火杀")).toBe(true);
    expect(actions.some(a=>a.type==="play" && a.as==="酒")).toBe(true);
    expect(actions.every(a=>a.type==="play" && a.card===g.players[0].hand[0])).toBe(true);
    const skipped:Game={...next,turn:{...next.turn,skipped:["end"]}};
    jizhuWindow(skipped,s,pact(11),"endPhase");
    expect(yunView(s,1)).toEqual({upgraded:true});
    jizhuWindow(end(end(next),0),s,pact(12),"endPhase");
    expect(yunView(s,1)).toEqual({upgraded:false});
  }
});

test("3635/3636: upgraded peach pays for one fire slash, target and quota rechecked",()=>{
  const g=bench(["赵云","张飞"],[["桃","酒"]]),s=startYun(0);
  jizhu(prepare(g),s,pact(1),{partner:1,goal:"同仇"});
  progress(s,pact(2),{kind:"damage",actor:1,amount:4});
  jizhuWindow(end(g),s,pact(3),"turnEnd");
  g.turn.number+=2;
  const fire=options(g,s).find(a=>a.type==="play" && a.as==="火杀" && a.card===g.players[0].hand[0])!;
  const spent:Game={...g,turn:{...g.turn,attacks:1}};
  expect(convert(spent,s,dragon(4),fire)).toBe(undefined);
  expect(convert(g,s,dragon(4),{...fire,target:0} as typeof fire)).toBe(undefined);
  const {action}=convert(g,s,dragon(4),fire)!;
  if(action.type!=="play")throw Error("Expected a proactive fire slash");
  const {actor,card,target,as}=action;
  let t=fixture(g,{kind:"launch",use:{actor,card,target,as}});
  if(t.prompt?.kind==="evade")t=pass(t);
  expect(t.players[1].hp).toBe(3);
  expect(t.players[0].hand).toEqual([g.players[0].hand[1]]);
  expect(t.discardPile).toContain(card);
  expect(t.events.some(e=>e.type==="damage" && e.nature==="fire")).toBe(true);
  expect(fixture(t,afterLongdan(s,dragon(5),4)!).players[0].hand).toHaveLength(2);
});
