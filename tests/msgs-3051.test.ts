import {expect,test} from "nsh/test";
import {bindYanyan,juzhan,yanyan} from "../engine/abilities/msgs-3051.ts";
import {newMatch,restore,encode,type Match} from "../engine/match.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {laboratory} from "../standard/lab.ts";

const base=laboratory(["张飞","严颜","吕布"]);
const {scenario,advance}=bindYanyan(base,yanyan.versionKey,1);
const start=()=>newMatch(scenario,9);
const slash=(m:Match,target:number)=>legalActions(m.state).find(a=>
  a.type==="play"&&a.target===target&&scenario.cards[a.card].name==="杀");
const yang=()=>{
  const m=start();
  return advance(m,slash(m,1)!,"trial").match;
};
function choose(m:Match,index=0){
  return advance(m,legalActions(m.state).find(a=>a.type==="choose"&&a.index===index)!,"trial");
}
function step(m:Match,type:"pass"|"end"|"discard"){
  return advance(m,legalActions(m.state).find(a=>a.type===type)!,"trial").match;
}

test("[msgs-3051-classic] explicit seat and version, original saves remain separate",()=>{
  expect(()=>bindYanyan(base,"msgs-3051-alt",1)).toThrow();
  expect(()=>bindYanyan(base,yanyan.versionKey,0)).toThrow();
  const old=newMatch(base,9);
  expect(()=>advance(old,slash(old,1)!,"trial")).toThrow();
  expect(()=>restore(scenario,encode(old))).toThrow();
  expect(()=>restore(base,encode(yang()))).toThrow();
  expect(encode(restore(base,encode(old)))).toBe(encode(old));
});

test("[sk-3052] 阳 accepts only the owner's current decision, draws once each and bars only later uses",()=>{
  const m=yang(),action=legalActions(m.state)[0];
  expect(m.state.prompt).toMatchObject({title:"拒战 · 阳",actor:1});
  expect(()=>advance(m,{...action,actor:0},"trial")).toThrow();
  const no=choose(m,1);
  expect(no.event).toBe(undefined);
  expect(no.match.state.players[1].yin).toBe(undefined);
  expect(slash(step(no.match,"pass"),1)!==undefined).toBe(true);
  const {match,event}=choose(m);
  expect(()=>advance(match,action,"trial")).toThrow();
  expect(event).toEqual({matchId:"trial",seq:m.state.sequence+1,committed:true,
    visibility:"public",address:{kind:"skill",skillId:"sk-3052",versionKey:"msgs-3051-classic",
      branchId:"yang",sourceId:"printed"}});
  for(const i of [0,1])expect(match.state.players[i].hand).toHaveLength(m.state.players[i].hand.length+1);
  expect(match.state.players[1].yin).toBe(true);
  expect(match.state.turn.bans).toEqual([{actor:0,target:1}]);
  const after=step(match,"pass");
  expect(after.state.players[1].hp).toBe(3);
  expect(slash(after,1)).toBe(undefined);
  expect(slash(after,2)!==undefined).toBe(true);
});

test("[sk-3052] 阴 survives turn change and pending restore, obtains privately and bans in reverse",()=>{
  let m=step(step(choose(yang()).match,"pass"),"end");
  while(m.state.prompt?.kind==="discard")m=step(m,"discard");
  expect(m.state.turn.bans).toBe(undefined);
  expect(m.state.players[1].yin).toBe(true);
  const pending=advance(m,slash(m,0)!,"trial").match;
  const q=restore(scenario,encode(pending));
  expect(q.state.prompt).toMatchObject({title:"拒战 · 阴",actor:1});
  expect(perspective(q.state,2)).toMatchObject({prompt:{title:"选择中",options:[]},actions:[]});
  const no=choose(q,1);
  expect(no.event).toBe(undefined);
  expect(no.match.state.players[1].yin).toBe(true);
  expect(no.match.state.turn.bans).toBe(undefined);
  const {match,event}=choose(q);
  expect(event?.address).toEqual(juzhan.yin);
  expect(match.state.players[1].yin).toBe(false);
  expect(match.state.turn.bans).toEqual([{actor:1,target:0}]);
  expect(match.state.players[0].hand).toHaveLength(q.state.players[0].hand.length-1);
  expect(match.state.players[1].hand).toHaveLength(q.state.players[1].hand.length+1);
  expect(match.state.events.find(e=>e.type==="take")).toMatchObject({actor:1,target:0,card:null,obtain:true});
  expect(match.state.players).toEqual(choose(pending).match.state.players);
  const restored=restore(scenario,encode(match));
  expect(restored.state.players).toEqual(match.state.players);
  expect(restored.state.turn.bans).toEqual(match.state.turn.bans);
  expect(restored.state.events).toEqual(match.state.events);
});
