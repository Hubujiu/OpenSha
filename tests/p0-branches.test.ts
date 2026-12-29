// Only use public commands from five-seat deals, including the original draft.
import {expect,test} from "nsh/test";
import {chooseBotAction,isBlack,legalActions,newMatch,perspective,submit,turnLimit} from "../engine/index.ts";
import type {Game,Match} from "../engine/index.ts";
import {discardOptions} from "../engine/rules.ts";
import {ma} from "../engine/abilities/h207-binding.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {at07} from "./h207.ts";
import {thirdAt} from "./h3-third.ts";

function deal(key:string,seed:number){
  let m=newMatch(pilotIdentity(5,key),seed);
  while(m.state.draft){
    const v=perspective(m.state,m.state.prompt!.actor),i=v.candidates.findIndex(c=>c.versionKey===key);
    m=submit(m,i<0?chooseBotAction(v):v.actions[i]);
  }
  expect(m.state.players[0].general?.versionKey).toBe(key);
  return m;
}
function firstDiscard(key:string,seed:number){
  const m=deal(key,seed);
  return submit(m,legalActions(m.state).find(a=>a.type==="end")!);
}
function pick(m:Match,title:string,label:string){
  const q=m.state.prompt;
  if(q?.kind!=="pick"||q.title!==title)throw Error("Expected "+title);
  const index=q.options.findIndex(o=>o.label===label);
  if(index<0)throw Error("Expected option "+label);
  return submit(m,legalActions(m.state)[index]);
}
const fresh=(m:Match,g:Game)=>g.events.filter(e=>e.seq>m.state.sequence);
function published(m:Match,g:Game,skillId:string,branchId:string,sourceId="printed"){
  const events=perspective(g,2).events.filter(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.skillId===skillId);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({actor:0,origin:{skillId,branchId,sourceId,versionKey:g.players[0].general?.versionKey}});
}

// The draw origin is emitted by the active skill directly. The unused
// endA menu would have added another prompt on the ordinary end path.
test("[sk-2847] 精策 · 主动结束摸两张，普通结束没有额外询问",()=>{
  const key="msgs-2846-classic";
  let m=deal(key,64);
  while(m.state.revision<55)m=submit(m,chooseBotAction(perspective(m.state,m.state.prompt!.actor)));
  const actions=legalActions(m.state);
  const plain=submit(m,actions.find(a=>a.type==="end")!).state;
  expect(fresh(m,plain)[0]).toMatchObject({type:"phase",phase:"discard",actor:0});
  expect(plain.players[0].hand).toEqual(m.state.players[0].hand);
  const active=submit(m,actions.find(a=>a.type==="activate"&&a.name===key+"/sk-2847")!).state;
  published(m,active,"sk-2847","draw");
  expect(fresh(m,active)[1]).toMatchObject({type:"draw",actor:0,amount:2});
  expect(active.prompt).toMatchObject({kind:"discard",actor:0,count:1});
});

test("[sk-2746] 慎断 · 放弃保留原弃牌，改选目标才转为兵粮寸断",()=>{
  const m=firstDiscard("msgs-2731-classic",105),g=m.state;
  const action=legalActions(g).find(a=>a.type==="discard"&&g.scenario.cards[a.card].family==="基本"&&isBlack(g.scenario.cards[a.card]));
  if(action?.type!=="discard")throw Error("Expected a black basic card");
  const offer=submit(m,action),card=action.card;
  expect(offer.state.turn.phase).toBe("end");
  const skipped=pick(offer,"慎断 · 兵粮寸断","放弃").state;
  expect(skipped.discardPile.includes(card)).toBe(true);
  expect(skipped.players.some(p=>p.delays.some(d=>d.card===card))).toBe(false);
  expect(fresh(offer,skipped).some(e=>e.type==="skill"&&e.name==="慎断")).toBe(false);
  const used=submit(offer,legalActions(offer.state)[0]).state;
  published(offer,used,"sk-2746","base");
  expect(used.discardPile.includes(card)).toBe(false);
  expect(used.players[1].delays).toEqual([{card,source:0,as:"兵粮寸断"}]);
});

test("[sk-1549] 瑰藻 · 两张弃牌花色不同才在结束阶段询问",()=>{
  const m=firstDiscard("msgs-1532-classic",1);
  const first=submit(m,legalActions(m.state)[0]),g=first.state;
  const suit=g.scenario.cards[g.turn.scraps![0]].suit;
  const finish=(same:boolean)=>submit(first,legalActions(g).find(a=>a.type==="discard"&&(g.scenario.cards[a.card].suit===suit)===same)!);
  expect(finish(true).state.turn.number).toBe(g.turn.number+1);
  const offer=finish(false);
  expect(offer.state.turn.phase).toBe("end");
  const drawn=pick(offer,"瑰藻","摸一张牌").state;
  published(offer,drawn,"sk-1549","draw");
  expect(drawn.players[0].hand.length).toBe(offer.state.players[0].hand.length+1);
  expect(pick(offer,"瑰藻","放弃").state.players[0].hand).toEqual(offer.state.players[0].hand);
});

test("[sk-3523] 铁骑 · 直取敌营未被防备，随机取牌后再结算杀",()=>{
  const attack=pick(at07(ma,8),"铁骑 · 谋弈","直取敌营");
  const loot=pick(attack,"铁骑 · 谋弈","防备扰阵疲敌");
  published(attack,loot.state,"sk-3523","raid");
  const g=pick(loot,"铁骑 · 获得牌","随机手牌").state;
  const [take,damage]=fresh(loot,g);
  expect(take).toMatchObject({type:"take",actor:0,target:1,card:null,obtain:true});
  expect(damage).toMatchObject({type:"damage",source:0,actor:1,amount:1});
  const removed=loot.state.players[1].hand.filter(id=>!g.players[1].hand.includes(id));
  expect(removed).toHaveLength(1);
  expect(g.players[0].hand).toEqual([...loot.state.players[0].hand,...removed]);
});

test("[sk-3777] 安东 · 来源防伤，保留手牌且红桃不计入弃牌预算",()=>{
  const m=thirdAt("msgs-3776-classic",9,11),before=m.state,source=before.prompt!.actor;
  const g=pick(m,"安东 · 选择","防止伤害，红桃不计入上限").state,p=g.players[source];
  published(m,g,"sk-3777","prevent");
  expect(g.players[0].hp).toBe(before.players[0].hp);
  expect(p.hand).toEqual(before.players[source].hand);
  const choices=p.hand.filter(id=>g.scenario.cards[id].suit!=="♥");
  expect(p.hand.length-choices.length).toBe(1);
  expect(discardOptions(g,p)).toEqual({choices,allowance:turnLimit(g,p)+1});
});

test("[sk-3778] 应势 · 杀伤带酬角色后取走指定的一张酬",()=>{
  const m=thirdAt("msgs-3776-classic",9,28),q=m.state.prompt!,reward=m.state.duReward!;
  if(q.kind!=="pick"||q.title!=="应势 · 获得一张酬")throw Error("Expected reward");
  const card=q.options[0].card!,g=submit(m,legalActions(m.state)[0]).state;
  published(m,g,"sk-3778","claim");
  expect(reward.cards.includes(card)).toBe(true);
  expect(g.players[reward.holder].fields?.includes(card)).toBe(false);
  expect(g.duReward?.cards).toEqual(reward.cards.filter(id=>id!==card));
  expect(g.players[0].hand).toEqual([...m.state.players[0].hand,card]);
});

test("[sk-265] 自立 · 先摸两张再减上限，保留权并开放 [sk-273] 排异补牌",()=>{
  const m=thirdAt("msgs-263-classic",139,146,1);
  const awake=pick(m,"自立","摸两张"),g=awake.state;
  published(m,g,"sk-265","draw");
  const events=fresh(m,g);
  expect(events[1]).toMatchObject({type:"draw",actor:0,amount:2});
  expect(events[2]).toMatchObject({type:"loseMaxHp",actor:0,amount:1});
  expect(g.players[0].fields).toEqual(m.state.players[0].fields);
  const offer=submit(awake,legalActions(g).find(a=>a.type==="activate"&&a.name==="msgs-263-classic/sk-273")!);
  const q=offer.state.prompt!;
  if(q.kind!=="pick")throw Error("Expected Paiyi");
  const i=q.options.findIndex(o=>o.target===0);
  const after=submit(offer,legalActions(offer.state)[i]).state;
  published(offer,after,"sk-273","supply","sk-265");
  expect(after.players[0].fields).toEqual(g.players[0].fields!.filter(c=>c!==q.options[i].card));
  expect(after.players[0].hand.length).toBe(g.players[0].hand.length+2);
  expect(fresh(offer,after).some(e=>e.type==="damage")).toBe(false);
});
