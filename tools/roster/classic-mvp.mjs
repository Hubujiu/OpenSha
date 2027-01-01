// Fixed material tests isolate a decision. The final test starts at the
// product draft and uses only real actions and public, per-seat views.
import test from "node:test";
import assert from "node:assert/strict";
import {act, checkState, chooseBotAction, legalActions, perspective, submit} from "../../engine/index.ts";
import {authorize, command, project} from "../../engine/kernel.ts";
import {empty, selection} from "../../ui/selection.ts";
import {instruction, targetsOf} from "../../ui/labels.ts";
import {shownPlay} from "../../ui/feedback.ts";
import {automatic, load, loadAsync, serialize, startChosenProductTable} from "../../ui/session.ts";
import {activate, move, pick, play, position, take} from "./positions.mjs";
import {classicTable} from "./games.mjs";

const events = (g,next) => next.events.filter(e=>e.seq>g.sequence);
const skills = (g,next) => events(g,next).flatMap(e=>e.type==="skill"?[e.name]:e.convertedBy??[]);
const view = g => perspective(g,g.prompt.actor);
const select = (v,skill,card) => selection(v,{...empty,skill,card});
const first = ["关羽","赵云","吕布","华佗","甘宁"];

function deal(g,seat,faces) {
  const ids=faces.map(([name,suit,rank])=>{
    const i=g.drawPile.findIndex(id=>{
      const c=g.scenario.cards[id];
      return c.name===name && c.suit===suit && c.rank===rank;
    });
    assert(i>=0,name+" "+suit+rank);
    return g.drawPile.splice(i,1)[0];
  });
  g.players[seat].hand.push(...ids);
  checkState(g);
  return ids;
}
const initial=[["顺手牵羊","♦",3],["无中生有","♥",9],["过河拆桥","♠",3],["闪","♥",13]];

test("武圣 responding to 南蛮入侵 exposes exactly three red choices and pays only on confirm",()=>{
  const start=position(["吕布","关羽","赵云","华佗","甘宁"],[["南蛮入侵"]]);
  const [steal,draw,black,dodge]=deal(start,1,initial);
  const g=play(start,"南蛮入侵",null),before=JSON.stringify(g),v=view(g);
  assert.equal(v.viewer,1);
  assert.equal(v.response,undefined);
  assert.deepEqual(v.actions,legalActions(g));
  const filter=selection(v,{...empty,skill:"武圣"});
  assert.deepEqual(filter.skills,["武圣"]);
  assert.deepEqual(v.hand.filter(filter.usable),[steal,draw,dodge]);
  assert.equal(filter.selectCard(black).card,null);
  assert.equal(select(v,"武圣",black).confirm,undefined);
  assert.equal(select(v,"奇袭",steal).confirm,undefined);
  for(const seat of [0,2,3,4]){
    const other=perspective(g,seat);
    assert.deepEqual(other.actions,[]);
    assert(!("conversions" in other));
  }
  const a=selection(v,filter.selectCard(steal)).confirm;
  assert.deepEqual(a,{actor:1,at:g.revision,type:"respond",card:steal,as:"杀"});
  assert.deepEqual(a,select(v,undefined,steal).confirm);
  assert.throws(()=>act(g,{...a,card:black}),/Illegal action/);
  assert.throws(()=>authorize(project(g),command({...a,card:black})),/card or skill/);
  // Untrusted presentation data is never used for attribution or replay.
  v.conversions[0].steps[0].key="奇袭";
  const next=act(g,{...a,convertedBy:["奇袭"]});
  assert.equal(JSON.stringify(g),before);
  assert.deepEqual(skills(g,next),["武圣"]);
  const reply=events(g,next).find(e=>e.type==="respond");
  assert.equal(reply.card,steal);
  assert.equal(reply.as,"杀");
  assert.deepEqual(next.players[1].hand,[draw,black,dodge]);
  assert.equal(next.players[1].hp,g.players[1].hp);
  assert.equal(next.turn.attacks,g.turn.attacks);
  assert.throws(()=>act(next,a),/Illegal action/);
  checkState(next);
});

test("武圣 using a red 五谷丰登 checks targets and quota, keeps the pip, and allows free cancellation",()=>{
  const g=position(first,[[],["闪"]]);
  deal(g,0,initial.slice(1));
  const [,harvest]=deal(g,0,[["桃","♥",9],["五谷丰登","♥",3]]);
  const before=JSON.stringify(g),v=view(g),s={...empty,skill:"武圣",card:harvest};
  const choose=selection(v,s);
  assert.deepEqual(choose.actions.map(a=>a.target),[1,4]);
  assert.deepEqual(choose.source(choose.actions[0]).outOfRange,[2,3]);
  assert.equal(choose.toggle(2),s);
  assert.equal(choose.confirm,undefined);
  assert.equal(choose.selectCard(harvest).card,null);
  assert.equal(selection(v,empty).confirm,undefined);
  assert.equal(select(v,undefined,harvest).confirm.as,undefined);
  assert.equal(JSON.stringify(g),before);
  const a=selection(v,choose.toggle(1)).confirm;
  assert.throws(()=>act(g,{...a,target:2}),/Illegal action/);
  const q=act(g,a);
  assert.deepEqual(skills(g,q),["武圣"]);
  const e=events(g,q).find(e=>e.type==="play");
  assert.deepEqual(e.convertedBy,["武圣"]);
  assert.equal(e.seq,g.sequence+1);
  const {physical,printed}=shownPlay(perspective(q,1),e);
  assert.deepEqual([physical.name,printed.name,printed.suit,printed.rank],["五谷丰登","杀","♥",3]);
  const next=move(q,"respond");
  assert.equal(next.turn.attacks,1);
  assert.equal(next.players[0].hand.length,4);
  assert(!next.players[0].hand.includes(harvest));
  assert.equal(view(next).conversions,undefined);
  assert.equal(next.players[1].hp,g.players[1].hp);
});

test("payment changes range, native attacks skip 武圣 and two-card payments stay distinct",()=>{
  const g=position(first,[["闪"]]),p=g.players[0];
  const red=take(g,"杀","♥"),fan=take(g,"朱雀羽扇");
  p.hand.push(red);
  p.equipment.weapon=fan;
  const v=view(g),paid=select(v,"武圣",fan);
  assert.deepEqual(paid.actions.map(a=>a.target),[1,4]);
  assert.deepEqual(paid.source(paid.actions[0]).outOfRange,[2,3]);
  assert.equal(paid.variants.length,1);
  assert(!paid.usable(red));
  const use=(card,as)=>move(g,"play",a=>a.card===card && a.as===as && a.target===2);
  assert.deepEqual(skills(g,use(red,undefined)),[]);
  assert.deepEqual(skills(g,use(red,"火杀")),["朱雀羽扇"]);
  const fire=use(p.hand[0],"火杀");
  assert.deepEqual(skills(g,fire),["武圣","朱雀羽扇"]);
  assert.equal(fire.turn.attacks,1);
  assert.deepEqual(fire.discardPile,[p.hand[0]]);
  const spear=position(first,[["闪","桃"]]);
  spear.players[0].equipment.weapon=take(spear,"丈八蛇矛");
  const other=view(spear),single=select(other,"武圣",other.hand[0]);
  assert.equal(single.variants.length,1);
  assert(single.actions.every(a=>!a.materials));
  const pair=other.actions.find(a=>a.type==="play" && a.materials && a.target===1);
  assert(pair);
  assert.equal(single.source(pair),undefined);
  assert.deepEqual(skills(spear,act(spear,pair)),[]);
});

test("无双 shows both installments of 杀 and 决斗, and never doubles group responses",()=>{
  for(const [name,hand,as] of [["杀",["火杀","雷杀"],"闪"],["决斗",["闪","闪"],"杀"]]){
    const g=position(["吕布","赵云","关羽","华佗","甘宁"],[[name],hand]);
    assert.deepEqual(view(g).responseRequirements,[{face:name,key:"无双",total:2,card:as}]);
    assert.equal(perspective(g,1).responseRequirements,undefined);
    let q=play(g,name,1);
    for(const remaining of [2,1]){
      const v=view(q);
      assert.deepEqual(v.response,{key:"无双",total:2,remaining});
      assert(instruction(v).includes("第 "+(3-remaining)+"/2 张"+as));
      assert.equal(perspective(q,0).response,undefined);
      const a=select(v,"龙胆",v.hand[0]).confirm;
      assert.equal(a.as,as);
      const next=act(q,a);
      assert.deepEqual(skills(q,next),["龙胆"]);
      assert.equal(next.players[1].hand.length,remaining-1);
      assert.equal(next.players[1].hp,g.players[1].hp);
      if(remaining===1)assert.equal(move(q,"pass").players[1].hp,g.players[1].hp-1);
      q=next;
    }
    assert.equal(q.prompt.kind,"play");
    assert.equal(q.players[0].hp,g.players[0].hp-Number(name==="决斗"));
    checkState(q);
  }
  for(const [name,card] of [["万箭齐发","杀"],["南蛮入侵","闪"]]){
    const g=position(["吕布","赵云"],[[name],[card]]);
    assert.equal(view(g).responseRequirements,undefined);
    const q=play(g,name,null),v=view(q);
    assert.equal(v.response,undefined);
    assert(!instruction(v).includes("无双"));
    assert.equal(act(q,select(v,"龙胆",v.hand[0]).confirm).players[1].hp,g.players[1].hp);
  }
});

test("奇袭 needs something to remove; 青囊 can be cancelled before spending or healing",()=>{
  const g=position(["甘宁","华佗"],[["铁索连环"]]);
  assert.equal(view(g).conversions,undefined);
  g.players[1].hand.push(take(g,"闪"));
  const v=view(g),a=select(v,"奇袭",v.hand[0]);
  assert.deepEqual(a.actions.map(action=>[action.as,action.target]),[["过河拆桥",1]]);
  assert(select(v,undefined,v.hand[0]).variants.some(group=>group[0].type==="recast"));
  const h=position(["华佗","甘宁"],[["闪","杀"]]);
  h.players[1].hp--;
  assert.equal(view(h).conversions,undefined);
  const chosen=pick(activate(h,"青囊"));
  const ready=pick(chosen);
  const cards=h.players[0].hand.slice(0,1);
  assert.deepEqual(view(chosen).prompt.selected,{cards,targets:[]});
  assert.deepEqual(view(ready).prompt.selected,{cards,targets:[1]});
  for(const prompt of [chosen,ready]){
    assert.deepEqual(perspective(prompt,1).prompt,{kind:"pick",actor:0,title:"选择中",options:[]});
    assert(!view(prompt).prompt.options.some(o=>"steps" in o));
    assert.notEqual(view(prompt).prompt.selected.cards,prompt.prompt.selected.cards);
  }
  const cancelled=pick(ready,1);
  assert.equal(view(cancelled).prompt.selected,undefined);
  assert.deepEqual(cancelled.players[0].hand,h.players[0].hand);
  assert.equal(cancelled.players[1].hp,h.players[1].hp);
  assert.deepEqual(skills(h,cancelled),[]);
  const used=pick(ready);
  assert.deepEqual(skills(h,used),["青囊"]);
  assert.equal(used.players[1].hp,h.players[1].hp+1);
  assert.equal(used.players[0].hand.length,1);
  assert(!view(used).actions.some(a=>a.type==="activate" && a.name==="青囊"));
});

test("conversion labels preserve the 160-event public evidence window used by the lord",()=>{
  let m=startChosenProductTable("msgs-1536-classic",38);
  while(m.state.prompt && m.state.revision<94)m=automatic(m);
  const v=view(m.state);
  assert.equal(v.events.length,160);
  assert(v.events.some(e=>e.type==="play" && e.convertedBy));
  const oldest=v.events[0];
  assert.deepEqual([oldest.type,oldest.source,oldest.actor,oldest.seq],["damage",4,v.first,71]);
  assert.equal(chooseBotAction(v).target,4);
});

test("seed 602 exercises six skills through legal views, cold rescue and a complete replay",async()=>{
  let m=classicTable();
  assert.deepEqual(m.state.players.map(p=>p.general.name),first);
  const seen=new Set();
  while(m.state.prompt && m.state.revision<500){
    const g=m.state,v=view(g);
    assert.deepEqual(v.actions,legalActions(g));
    if(v.response)seen.add(v.response.key);
    const bot=chooseBotAction(v);
    // Every skill route must reproduce the exact canonical command,
    // including target order. Verify unchosen routes as well.
    const {source}=selection(v,empty);
    for(const a of v.actions){
      const form=source(a);
      if(!form)continue;
      const skill=form.steps.find(s=>s.kind==="skill")?.key;
      const menu=select(v,skill,a.card);
      const variant=menu.variants.findIndex(group=>group.includes(a));
      assert(variant>=0);
      let s={...empty,skill,card:a.card,variant};
      for(const target of targetsOf(a))s=selection(v,s).toggle(target);
      assert.equal(selection(v,s).confirm,a);
    }
    if(g.revision===49){
      assert.equal(g.prompt.kind,"rescue");
      assert.equal(v.hand.length,0);
      assert.equal(v.conversions.length,2);
      assert.deepEqual(v.conversions.map(c=>c.as),["桃","桃"]);
      const restored=await loadAsync(serialize(m));
      assert.deepEqual(restored.state,g);
      assert.deepEqual(view(restored.state).conversions,v.conversions);
      m=restored;
    }
    m=submit(m,bot);
    checkState(m.state);
    for(const key of skills(g,m.state))if(key!=="木牛流马")seen.add(key);
  }
  assert.deepEqual(seen,new Set(["武圣","龙胆","无双","青囊","急救","奇袭"]));
  assert.equal(m.state.result,"内奸");
  assert.deepEqual(m.state.winners,[4]);
  const text=serialize(m);
  assert(!/conversions|convertedBy|outOfRange|steps/.test(text));
  const restored=load(text);
  assert.deepEqual(restored.state,m.state);
  assert.equal(serialize(restored),text);
});
