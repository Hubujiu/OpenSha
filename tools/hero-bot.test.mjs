import assert from 'node:assert/strict';
import test from 'node:test';
import {act,createGame} from "../engine/game.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {actOn,definePack,askOwner,sequence} from "../engine/ruleset/pack.ts";
import {laboratory} from "../standard/lab.ts";
import {silver} from "../engine/weapons.ts";
import {selectAction} from "../engine/atomic/actions.ts";
import {startEvent,eventChoice} from "../engine/atomic/events.ts";
import {recruitment} from "../engine/atomic/queries.ts";
import {heroIdentity,installedIdentity} from "../standard/unified-identity.ts";
import {contest} from "../standard/contest.ts";
import {snapshot} from "../engine/ruleset/core.ts";
import {skillChallenges} from "../content/skill-challenges.ts";
const view=g=>perspective(g,g.prompt.actor);
const bot=g=>chooseBotAction(view(g));

const lowPriority=name=>definePack(["@aiOrder","@aiUseful","@aiValue"].map((point,i)=>({
  id:901+i,title:"优先级",point,bindTo:{general:{name}},
  requireAll:[{isActor:{who:"owner"}}],replace:{fix:{n:0}},
})));

test("play and discard advice bind the pilot's rule key, never its display name",()=>{
  const key="msgs-4743-classic";
  function draft(name){
    let g=createGame(heroIdentity(key,lowPriority(name)),1);
    for(const index of [2,0,0,0,0])g=act(g,legalActions(g)[index]);
    assert.equal(snapshot(g).people[0].general,key);
    return g;
  }
  const keyed=draft(key),caption=draft(keyed.players[0].general.name);
  assert.deepEqual(view(keyed).actions,view(caption).actions);
  assert.equal(bot(keyed).type,"end");
  assert.equal(bot(caption).type,"play");
  for(const [g,weight] of [[keyed,-128],[caption,0]]){
    const v=view(g);
    assert.deepEqual(v.advice,v.actions.map(a=>a.type==="play"?weight:0));
    const discard=view(act(g,v.actions.find(a=>a.type==="end")));
    assert.equal(discard.prompt.kind,"discard");
    assert.deepEqual(discard.advice,discard.actions.map(()=>-weight));
  }
});

test("a private main or deputy pick cannot bind response advice before reveal",()=>{
  for(const name of ["许褚","郭嘉","甘宁","吕蒙"]){
    let g=createGame(contest("factions",lowPriority(name)),42);
    while(g.draft)g=act(g,legalActions(g)[0]);
    g=act(g,legalActions(g).find(a=>a.type==="play"&&g.scenario.cards[a.card].name==="无中生有"));
    const open=view(g),owner=snapshot(g).people[open.viewer];
    const active=[owner.general,owner.partner].includes(name);
    assert.deepEqual(open.advice,open.actions.map(a=>a.type==="respond"&&active?-128:0));
    g=act(g,open.actions.find(a=>a.type==="pass"));
    const hidden=view(g),p=hidden.players[hidden.viewer];
    assert.equal(p.concealed,true);
    assert.deepEqual([p.general.name,p.partner.name],["许褚","郭嘉"]);
    assert.deepEqual(hidden.advice,hidden.actions.map(()=>0));
    assert.equal(chooseBotAction(hidden).type,"respond");
  }
});

const take=(g,name)=>{
  const at=g.drawPile.findIndex(i=>g.scenario.cards[i].name===name);
  assert(at>=0,name);
  return g.drawPile.splice(at,1)[0];
};
function position(names,hands=[],options={}){
  const g=createGame(laboratory(names,options),41);
  assert.equal(g.prompt.kind,"play");
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=(hands[p.seat]??[]).map(name=>take(g,name));
  return g;
}
function renamed(g,title){
  assert.equal(g.prompt.kind,"pick");
  return {...g,prompt:{...g.prompt,title,options:g.prompt.options.map(o=>({...o,label:"同名"}))}};
}
function optional(title,yes){
  const rulePack=definePack([
    {id:72,title,point:"失去最后手牌后",bindTo:"actor",body:askOwner(yes)},
  ]);
  const scenario={...laboratory(["张飞","张辽·神"]),rulePack,initialHand:1,drawCount:0,
    cards:Array.from({length:8},(_,i)=>({name:"闪",suit:"♥",rank:i+1,family:"基本",effect:{kind:"evade"}}))};
  const g=createGame(scenario,10);
  g.players[0].hp=1;
  assert.equal(view(g).players[0].limit,0);
  const d=act(g,legalActions(g).find(a=>a.type==="end"));
  assert.equal(d.prompt.kind,"discard");
  return act(d,legalActions(d)[0]);
}
const draw=who=>actOn({draw:{who,n:1}});
const target=g=>g.prompt.options[bot(g).index].target;

test("a public optional refill at zero limit is declined even after renaming, but is still legal",()=>{
  const g=optional("新名称",sequence(actOn("announce"),draw("owner")));
  assert.equal(view(g).actions.length,2);
  assert.equal(bot(g).index,1);
  assert.deepEqual(bot(renamed(g,"无关技能")),bot(g));
  // A human can still take the draw. Paying the next discard then opens
  // the same window again. A bot must break it without revoking the offer.
  const paid=act(g,view(g).actions[0]);
  assert.equal(paid.prompt.kind,"discard");
  const repeated=act(paid,bot(paid));
  assert.equal(repeated.prompt.title,"新名称");
  assert.equal(bot(repeated).index,1);
  const ended=act(repeated,bot(repeated));
  assert.equal(ended.turn.seat,1);
  const conditional={branch:{test:{living:{who:"actor"}},yes:draw("actor"),no:"skip"}};
  assert.equal(bot(optional("其他",conditional)).index,1);
});

test("captions alone do not identify a refill or a target policy",()=>{
  assert.equal(bot(optional("连营",draw({seat:{index:1}}))).index,0);
  assert.equal(bot(optional("连营",actOn({heal:{who:"owner",n:1}}))).index,0);
  const g=position(["华佗","关羽","吕布"],[],{teams:[0,1,0]});
  for(const title of ["青囊 · 已选 1 张","流离","银月枪"]){
    g.prompt={kind:"pick",actor:0,title,options:[1,2].map(target=>({label:title,target,priority:1,steps:[]}))};
    assert.equal(bot(g).index,0);
    assert.equal(view(g).advice,undefined);
  }
});

test("compiled friendly targeting is private, follows the selected action and ignores opposing hands",()=>{
  const g=position(["华佗","关羽","吕布"],[["闪"],["杀"],["桃"]],{teams:[0,1,0]});
  g.players[1].hp--;
  g.players[2].hp--;
  g.prompt=null;
  assert(selectAction(g,{kind:"selectSkill",name:"青囊",actor:0,cards:[...g.players[0].hand],targets:[]}));
  assert.equal(target(g),2);
  assert.equal(target(renamed(g,"反间 · 已选 1 张")),2);
  const v=view(g);
  assert(v.prompt.options.every(o=>!("steps" in o)));
  assert(v.advice.every(Number.isFinite));
  const other=perspective(g,1);
  assert.equal(other.advice,undefined);
  assert.deepEqual(other.actions,[]);
  assert.deepEqual(other.prompt.options,[]);
  assert.throws(()=>chooseBotAction(other),/Not this player/);
  [g.players[1].hand,g.players[2].hand]=[g.players[2].hand,g.players[1].hand];
  assert.deepEqual(view(g),v);
  assert.deepEqual(bot(g),chooseBotAction(v));
});

test("redirect and weapon attacks use an actual selected target independently of the displayed name",()=>{
  const g=position(["大乔","张飞","刘备","吕布"],[["闪"],["杀"]],{teams:[0,1,0,1]});
  g.players[0].equipment.weapon=take(g,"青釭剑");
  g.prompt=null;
  startEvent(g,{id:300011,actor:0,use:{actor:1,target:0,card:g.players[1].hand[0]}});
  eventChoice(g,g.stack.pop());
  assert.equal(g.prompt.options[0].target,2);
  for(const o of g.prompt.options)if(o.steps[0]?.kind==="logSkill")o.steps[0].name="改名";
  assert.equal(target(renamed(g,"青囊")),3);
  const h=position(["张飞","刘备","吕布"],[],{teams:[0,0,1]});
  h.players[0].equipment.weapon=take(h,"银月枪");
  h.prompt=null;
  silver(h,0);
  assert.equal(h.prompt.options[0].target,1);
  assert.equal(target(renamed(h,"青囊")),2);
});

test("equipment removal recognizes the public slot, not the option text",()=>{
  const g=position(["张飞","关羽"],[["过河拆桥"]]);
  g.turn.round=10;
  g.players[1].equipment.weapon=take(g,"青釭剑");
  g.players[1].equipment.armor=take(g,"八卦阵");
  const next=act(g,view(g).actions.find(a=>a.type==="play"));
  assert.equal(next.prompt.options.length,2);
  const disguised=renamed(next,"改名");
  disguised.prompt.options[0].label="八卦阵";
  assert.equal(bot(disguised).index,1);
  const other={...disguised,stack:[]};
  assert.equal(bot(renamed(other,"顺手牵羊")).index,0);
});

test("the recruit query is reserved during play, available for responses and independent of rule captions",()=>{
  const g=position(["刘备","关羽","吕布"],[],{captain:0});
  const request=recruitment(g.players[0],true,"playSlash");
  assert(request&&view(g).actions.some(a=>a.type==="activate"&&a.name===request.key));
  assert.equal(bot(g).type,"end");
  const duel={...g,prompt:{kind:"duel",actor:0,source:2,needed:1}};
  assert.equal(bot(duel).name,request.key);
  const scenario={id:"bot-active",attackLimit:1,baseRange:1,initialHand:0,drawCount:0,
    seats:[{team:0,maxHp:3},{team:1,maxHp:3}],
    cards:[{name:"闪",suit:"♥",rank:1,effect:{kind:"evade"}}],
    rulePack:definePack([{id:700001,title:request.key,point:"主动发动",bindTo:"actor",body:draw("owner")}])};
  const portable=createGame(scenario,0);
  assert.equal(view(portable).abilityTitles["rule#700001"],request.key);
  assert.equal(bot(portable).name,"rule#700001");
});

test("an installed qualified action and a training command with the same caption have separate policies",()=>{
  const printed=skillChallenges.find(c=>c.id===500001);
  const bench=position(["典韦","张飞"]);
  bench.players[0].hp=1;
  assert(view(bench).actions.some(a=>a.name===printed.title));
  assert.equal(bot(bench).type,"end");
  const pool=installedIdentity([1065,141,679,2122,561].map(id=>"msgs-"+id+"-classic"));
  let g=createGame(pool,0);
  while(g.draft)g=act(g,legalActions(g)[0]);
  const actor=g.players[g.turn.seat];
  assert.equal(actor.general.versionKey,printed.versionKey);
  actor.hp=1;
  g.drawPile.push(...actor.hand.splice(0));
  assert.equal(bot(g).name,printed.key);
});

test("training resource costs, hostile balance and already offered attacks govern action ranking",()=>{
  const g=position(["吕布·神","关羽","吕布"],[["无中生有"]]);
  const p=g.players[0];
  p.hp=1;
  p.rage=0;
  assert.equal(bot(g).type,"end");
  p.rage=1;
  assert.equal(bot(g).type,"play");
  p.rage=6;
  assert.equal(bot(g).name,"神愤");
  g.players[1].team=p.team;
  assert.equal(bot(g).type,"play");
  p.rage=2;
  g.drawPile.push(...p.hand.splice(0));
  assert.equal(bot(g).type,"end");
  p.hand.push(take(g,"杀"));
  assert.equal(bot(g).name,"无前");
});
