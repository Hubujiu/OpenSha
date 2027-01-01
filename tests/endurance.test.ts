import {expect,test} from "nsh/test";
import {activate,bench,fixture,hurt,pickCard,pickSeat} from "./lab.ts";
import {choose,end,equip,pass,play,respond,run,take} from "./position.ts";
import {has,legalActions,turnLimit} from "../engine/rules.ts";
import {chooseBotAction,encode,newMatch,perspective,restoreAsync,submit} from "../engine/index.ts";
import {yieldBetweenActions} from "./yield.ts";
import type {Game} from "../engine/model.ts";
import {laboratory} from "../standard/lab.ts";
import {certifyTrial} from "../engine/abilities/certify.ts";
import {publicSkills} from "../engine/abilities/loadout.ts";

const hero="司马懿·神";
const active=(g:Game,name:string)=>legalActions(g).some(a=>a.type==="activate" && a.name===name);
const last=(g:Game)=>choose(g,legalActions(g).length-1);
const pay=(g:Game)=>choose(g,legalActions(g).length-2);
function awakened(g:Game,n=2){
  const p=g.players.find(p=>p.general?.name===hero)!;
  p.spent=["拜印"];p.maxHp=p.hp=3;p.endurance=n;
  return g;
}

test("[renjie] 忍戒 counts settled damage and actual hand-limit discards, not health loss or other payments",()=>{
  const g=bench([hero,"张飞"],[["杀","杀","闪","闪","桃","决斗","顺手牵羊"]]);
  g.players[0].shield=1;
  const q=fixture(g,hurt(0,1,3),{kind:"loseHp",target:0,amount:1},{kind:"heal",actor:0,amount:3},
    {kind:"discard",actor:0,card:g.players[0].hand[0]});
  expect(q.players[0]).toMatchObject({endurance:2,hp:4});
  const first=end(q);
  expect(first.prompt).toMatchObject({kind:"discard",count:2});
  const drop=(g:Game)=>run(g,a=>a.type==="discard","paid discard");
  const one=drop(first),two=drop(one);
  expect(one.players[0].endurance).toBe(3);
  expect(two.players[0].endurance).toBe(4);
  expect(two.players[0].maxHp).toBe(4);
  expect(two.turn.seat).toBe(1);
  const fake={...one,players:one.players.map(p=>p.seat===0?{...p,endurance:4}:p)};
  expect(()=>certifyTrial(first,fake,legalActions(first)[0])).toThrow();
});

test("[renjie] 忍戒 waits through rescue, survives a save and is cleared by death",()=>{
  const g=bench(["张飞",hero,"关羽"],[[],["桃"]]);
  g.players[1].hp=1;g.players[1].endurance=2;
  const pending=fixture(g,hurt(1,0));
  expect(pending.prompt).toMatchObject({kind:"rescue",actor:1});
  expect(pending.players[1].endurance).toBe(2);
  const rescued=respond(pending,"桃"),dead=pass(pending);
  expect(rescued.players[1]).toMatchObject({life:"alive",endurance:3});
  expect(dead.players[1].life).toBe("dead");
  expect(dead.players[1].endurance).toBe(undefined);
  expect(dead.events.some(e=>e.type==="skill" && e.name==="忍戒")).toBe(false);
});

test("[sbaiyin] 拜印 needs four at an actual preparation, pays one cap exactly once and grants [jilue] 极略",()=>{
  const g=bench(["张飞",hero]);
  g.players[1].endurance=3;
  expect(end(g).players[1].spent).toBe(undefined);
  g.players[1].endurance=4;
  g.players[1].faceDown=true;
  expect(end(g).players[1].spent).toBe(undefined);
  g.players[1].faceDown=false;
  const awake=end(g);
  expect(awake.players[1]).toMatchObject({spent:["拜印"],maxHp:3,hp:3,endurance:4});
  expect(awake.changes[1]).toEqual([{kind:3,amount:1}]);
  expect(publicSkills(awake.players[1])).toContain("极略");
  expect(active(awake,"极略 · 制衡")).toBe(true);
  expect(active(awake,"制衡")).toBe(false);
  const next=end(end(awake));
  expect(next.players[1].maxHp).toBe(3);
  expect(next.events.filter(e=>e.type==="skill" && e.name==="拜印")).toHaveLength(1);
  const forged={...awake,changes:[[],[]],players:[awake.players[0],{...awake.players[1],maxHp:4,hp:4}]};
  expect(()=>certifyTrial(g,forged,legalActions(g).find(a=>a.type==="end")!)).toThrow();
});

test("[jilue] 极略 · [jilue_zhiheng] 制衡 privately selects, cancels for free, pays once and rewards an entire nonempty hand",()=>{
  const g=awakened(bench([hero,"张飞"],[["杀","桃"]]));
  equip(g,0,"青釭剑");
  const [a,b]=g.players[0].hand,weapon=g.players[0].equipment.weapon!;
  const menu=activate(g,"极略 · 制衡"),one=pickCard(menu,a);
  expect(perspective(one,1).prompt).toMatchObject({title:"选择中",options:[]});
  expect(one.players[0].hand).toEqual([a,b]);
  const cancelled=last(one);
  expect(cancelled.players[0]).toMatchObject({endurance:2,hand:[a,b]});
  expect(active(cancelled,"极略 · 制衡")).toBe(true);
  const partial=pay(one);
  expect(partial.players[0].hand).toHaveLength(2);
  expect(partial.players[0].endurance).toBe(1);
  expect(active(partial,"极略 · 制衡")).toBe(false);
  const all=pay(pickCard(pickCard(one,b),weapon));
  expect(all.players[0].hand).toHaveLength(4);
  expect(all.players[0].equipment).toEqual({});
  expect(all.discardPile).toEqual([a,b,weapon]);
  const empty=awakened(bench([hero,"张飞"]));
  equip(empty,0,"青釭剑");
  expect(pay(choose(activate(empty,"极略 · 制衡"))).players[0].hand).toHaveLength(1);
  expect(active(awakened(bench([hero,"张飞"],[["杀"]]),0),"极略 · 制衡")).toBe(false);
});

test("[jilue] 极略 · [jilue_guicai] 鬼才 replaces a real judgement from hand, equipment or cargo and charges only on acceptance",()=>{
  const g=awakened(bench(["张飞",hero],[[],["杀"]]),1);
  equip(g,1,"青釭剑");equip(g,1,"木牛流马");
  const cargo=take(g,"闪");
  g.players[1].storage.push(cargo);
  const reveal=g.drawPile.at(-1)!;
  const trigger=(g:Game)=>fixture(g,{kind:"judgeStart",judge:{actor:0,reason:"暴虐"}});
  const q=trigger(g);
  expect(q.prompt).toMatchObject({kind:"pick",actor:1});
  expect(perspective(q,0).prompt).toMatchObject({title:"选择中",options:[]});
  expect(last(q).players[1].endurance).toBe(1);
  for(const id of [g.players[1].hand[0],g.players[1].equipment.weapon!,cargo]){
    const done=pickCard(q,id);
    expect(done.discardPile).toEqual([reveal,id]);
    expect(done.players[1].endurance).toBe(0);
    expect(done.events.some(e=>e.type==="judge" && e.card===id)).toBe(true);
    expect(trigger(done).prompt?.kind).toBe("play");
  }
});

test("[jilue] 极略 · [jilue_fangzhu] 放逐 is optional once per hit and draws lost health before turning another seat over",()=>{
  const g=awakened(bench([hero,"张飞","关羽"]),0);
  const q=fixture(g,hurt(0,null,2));
  expect(q.prompt).toMatchObject({title:"极略 · 放逐",actor:0});
  expect(q.players[0].endurance).toBe(2);
  expect(legalActions(q)).toHaveLength(3);
  expect(last(q).players[0].endurance).toBe(2);
  expect(()=>pickSeat(q,0)).toThrow();
  const done=pickSeat(q,2);
  expect(done.players[2].hand).toHaveLength(2);
  expect(done.players[2].faceDown).toBe(true);
  expect(done.players[0].endurance).toBe(1);
  expect(done.prompt?.kind).toBe("play");
});

test("[jilue] 极略 · [jilue_jizhi] 集智 hides a basic draw, payment increases only this turn's limit and includes counters",()=>{
  const g=awakened(bench([hero,"张飞"],[["无中生有"]]));
  const id=take(g,"闪");g.drawPile.push(id);
  const q=play(g,"无中生有");
  expect(q.prompt).toMatchObject({title:"极略 · 集智"});
  expect(last(q).players[0].endurance).toBe(2);
  const seen=choose(q);
  expect(seen.prompt).toMatchObject({title:"集智 · 基本牌"});
  expect(perspective(seen,1).prompt).toMatchObject({title:"选择中",options:[]});
  expect(choose(seen).players[0].hand).toContain(id);
  const discarded=choose(seen,1);
  expect(discarded.players[0].hand).toHaveLength(2);
  expect(discarded.players[0].endurance).toBe(1);
  expect(turnLimit(discarded,discarded.players[0])).toBe(4);
  const next=end(discarded);
  expect(turnLimit(next,next.players[0])).toBe(3);
  const counter=awakened(bench(["张飞",hero],[["无中生有"],["无懈可击"]]));
  expect(respond(play(counter,"无中生有"),"无懈可击").prompt).toMatchObject({actor:1,title:"极略 · 集智"});
  const delayed=awakened(bench([hero,"张飞"],[["乐不思蜀"]]));
  expect(play(delayed,"乐不思蜀",1).prompt).toMatchObject({actor:0,title:"极略 · 集智"});
});

test("[jilue] 极略 · [jilue_wansha] 完杀 blocks bystanders until rescue finishes and expires before the next turn",()=>{
  const g=awakened(bench([hero,"张飞","伊籍","吕布"],[["杀"],["桃"],["桃"]]));
  g.players[1].hp=1;
  const q=activate(g,"极略 · 完杀"),cancelled=last(q);
  expect(cancelled.players[0].endurance).toBe(2);
  expect(play(cancelled,"杀",1).prompt).toMatchObject({title:"急援",actor:2});
  const ready=choose(q);
  expect(ready.players[0].endurance).toBe(1);
  expect(has(ready.players[0],"完杀")).toBe(true);
  expect(active(ready,"极略 · 完杀")).toBe(false);
  const dying=play(ready,"杀",1);
  expect(dying.prompt).toMatchObject({kind:"rescue",actor:1});
  expect(has(dying.players[2],"急援")).toBe(false);
  expect(has(dying.players[3],"无双")).toBe(true);
  const slash=legalActions(ready).find(a=>a.type==="play" && a.target===1)!;
  certifyTrial(ready,dying,slash);
  const fake={...dying,players:dying.players.map(p=>p.seat===2?{...p,pressure:0}:p)};
  expect(()=>certifyTrial(ready,fake,slash)).toThrow();
  expect(pass(dying).players[1].life).toBe("dead");
  const saved=respond(dying,"桃");
  expect(saved.players[1].hp).toBe(1);
  expect(has(saved.players[2],"急援")).toBe(true);
  expect(has(saved.players[0],"完杀")).toBe(true);
  expect(has(end(saved).players[0],"完杀")).toBe(false);
  const patient=fixture(ready,hurt(2,0,3));
  expect(patient.prompt).toMatchObject({title:"急援",actor:2});
});

test("[jilue_wansha] 完杀 keeps the owner eligible for rescue and honors an existing [gzbuqu] 不屈 waiver",()=>{
  const g=awakened(bench([hero,"周泰","张飞"],[["桃"]]));
  g.players[1].hp=g.players[2].hp=1;
  const scars=choose(fixture(g,hurt(1,2)));
  expect(scars.players[1]).toMatchObject({hp:0,life:"alive"});
  const ready=choose(activate(scars,"极略 · 完杀"));
  const q=fixture(ready,hurt(2,0));
  expect(q.prompt).toMatchObject({kind:"rescue",actor:0,target:2});
  expect(has(q.players[1],"不屈")).toBe(false);
  expect(q.players[1]).toMatchObject({hp:0,life:"alive"});
  const saved=respond(q,"桃");
  expect(saved.players[2]).toMatchObject({hp:1,life:"alive"});
  expect(has(saved.players[1],"不屈")).toBe(true);
  expect(saved.players[1].fields).toEqual(scars.players[1].fields);
});

test("[lianpo] 连破 offers one turn for several kills, can be declined and keeps the normal anchor",()=>{
  const g=bench([hero,"张飞","关羽","马超"]);
  const hit=fixture(g,hurt(1,0,4),hurt(2,0,4));
  const q=end(hit);
  expect(q.prompt).toMatchObject({title:"连破",actor:0});
  expect(last(q).turn).toMatchObject({extra:false,seat:3});
  const bonus=choose(q);
  expect(bonus.turn).toMatchObject({seat:0,extra:true,anchor:0,round:1});
  expect(bonus.turn.slain).toBe(undefined);
  expect(end(bonus).turn).toMatchObject({seat:3,extra:false});
  const accept=legalActions(q)[0];
  expect(()=>certifyTrial(q,{...bonus,ticks:bonus.ticks.filter(k=>k.kind!==3)},accept)).toThrow();
  expect(()=>certifyTrial(q,{...bonus,extraTurns:[0]},accept)).toThrow();
  expect(()=>certifyTrial(q,{...bonus,turn:{...bonus.turn,extra:false}},accept)).toThrow();
  const flipped=choose({...q,players:q.players.map(p=>p.seat===0?{...p,faceDown:true}:p)});
  expect(flipped.players[0].faceDown).toBe(false);
  expect(flipped.turn).toMatchObject({seat:3,extra:false,number:3});
});

test("[lianpo] 连破 can chain only after a fresh kill and coexists with [fangquan] 放权",()=>{
  const g=bench([hero,"张飞","关羽","马超"]);
  const first=choose(end(fixture(g,hurt(1,0,4))));
  const second=choose(end(fixture(first,hurt(2,0,4))));
  expect(second.turn).toMatchObject({seat:0,extra:true,anchor:0,round:1,number:3});
  expect(end(second).turn).toMatchObject({seat:3,extra:false});
  const borrowed=pickSeat(choose(end(bench(["张飞","刘禅",hero,"马超"]))),2);
  expect(borrowed.turn).toMatchObject({seat:2,extra:true,anchor:1});
  expect(borrowed.enduranceUse).toBe(undefined);
  const q=end(fixture(borrowed,hurt(3,2,4)));
  expect(q.prompt).toMatchObject({title:"连破",actor:2});
  const bonus=choose(q);
  expect(bonus.turn).toMatchObject({seat:2,extra:true,anchor:1,round:1});
  expect(end(bonus).turn).toMatchObject({seat:2,extra:false,anchor:2});
});

test("[lianpo] 连破 credits off-turn kills but not losses, revoked powers or a terminal death",()=>{
  const g=bench(["张飞",hero,"关羽"]);
  const q=end(fixture(g,hurt(2,1,4)));
  expect(q.prompt).toMatchObject({actor:1,title:"连破"});
  const bonus=choose(q);
  expect(bonus.turn).toMatchObject({seat:1,extra:true,anchor:0});
  expect(end(bonus).turn).toMatchObject({seat:1,extra:false,anchor:1});
  expect(end(fixture(g,hurt(2,null,4))).turn).toMatchObject({seat:1,extra:false});
  const cursed=awakened(bench([hero,"蔡文姬","关羽"]));
  const revoked=fixture(choose(activate(cursed,"极略 · 完杀")),hurt(1,0,3));
  expect(revoked.players[0].silenced).toBe(true);
  expect(revoked.players[0].endurance).toBe(undefined);
  expect(revoked.players[0].finalBlow).toBe(undefined);
  expect(end(revoked).turn).toMatchObject({seat:2,extra:false});
  const final=fixture(bench([hero,"张飞"]),hurt(1,0,4));
  expect(final.result).toBe(0);
  expect(final.prompt).toBe(null);
  expect(final.extraTurns).toEqual([]);
});

test("[renjie] 忍戒, [sbaiyin] 拜印, [jilue] 极略 and [lianpo] 连破 reconstruct from compact commands alone",async()=>{
  const scenario=laboratory([hero,"张飞","关羽","马超"],{captain:0});
  let m=newMatch(scenario,6);
  const seen=new Set<string>();
  for(let k=0;k<250 && m.state.prompt;k++){
    const v=perspective(m.state,m.state.prompt.actor);
    m=submit(m,chooseBotAction(v));
    if(m.state.enduranceUse)seen.add(m.state.enduranceUse);
    if(m.state.revision%16===0)await yieldBetweenActions();
  }
  expect(m.state.result).not.toBe(null);
  expect(seen.has("连破") && seen.has("制衡")).toBe(true);
  expect(m.state.players[0].spent).toContain("拜印");
  const restored=await restoreAsync(scenario,encode(m));
  expect(restored.state).toEqual(m.state);
  expect(restored.moves).toEqual(m.moves);
});
