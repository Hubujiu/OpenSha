import assert from "node:assert/strict";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,zujinSkill,wangRow,wangHostId,wangFlag} from "../../engine/abilities/wangjing-binding.ts";
import {wangForms} from "../../engine/abilities/wangjing-zujin.ts";
import {newMatch,submit,restore,encode,trySubmit} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
import {hand} from "../../engine/movement.ts";
const base=identity(5),scenario=sealScenario({...base,id:wangHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
const results=[],kinds={slash:0,dodge:0,counter:0};let rejected=0,controlled=0,moves=0;
for(let seed=0;seed<20;seed++){
 let m=newMatch(scenario,seed),owner;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,v=perspective(g,g.prompt.actor),ix=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);
  if(ix>=0)owner=g.prompt.actor;
  m=submit(m,ix>=0?legalActions(g).find(a=>a.type==="choose"&&a.index===ix):chooseBotAction(v));
 }
 assert.notEqual(owner,undefined);let seen=[];
 if(seed===0){
   // Controlled copy of actual drafted state, checking real native material offer predicate.
   const x=structuredClone(m.state),q=x.players[owner];
   // Find any basic card in player's hand; select actual deck cards for controlled predicate if absent.
   const basic=x.scenario.cards.findIndex(c=>c.family==="基本"&&c.name==="桃");
   const nonbasic=x.scenario.cards.findIndex(c=>c.family!=="基本");
   q.hand=[basic,nonbasic];q.hp=q.maxHp=3;
   for(const t of x.players)if(t!==q)t.hp=3;
   assert.deepEqual(wangForms(x,q,basic),["杀"]);controlled++;
   q.hp=2;for(const t of x.players)if(t!==q)t.hp=2;
   assert.deepEqual(wangForms(x,q,basic),["闪","无懈可击"]);controlled++;
   x.players.find(t=>t!==q).hp=1;
   assert.deepEqual(wangForms(x,q,basic),["杀","闪","无懈可击"]);controlled++;
   x.turn.flags.push(wangFlag("闪"));
   assert.deepEqual(wangForms(x,q,basic),["杀","无懈可击"]);controlled++;
   x.turn.flags.push(wangFlag("无懈可击"));
   assert.deepEqual(wangForms(x,q,basic),["杀"]);controlled++;
   assert.deepEqual(wangForms(x,q,nonbasic),[]);controlled++;
   q.hand=[];q.storage.push(basic);assert.deepEqual(wangForms(x,q,basic),[]);controlled++;
 }
 for(let n=0;n<450&&!m.state.result;n++){
   const before=m.state,q=before.prompt,v=perspective(before,q.actor);
   const options=legalActions(before);
   const choices=q.actor===owner?options.filter(a=>(a.type==="play"||a.type==="respond")&&a.as&&!a.materials&&!a.via&&wangForms(before,before.players[owner],a.card).includes(a.as)):[];
   const action=choices[0]??chooseBotAction(v);
   if(choices.length){
     const raw=encode(m),label=action.as;
     const bad=[{...action,at:action.at-1},{...action,actor:(owner+1)%5},{...action,card:before.players[owner].hand.find(id=>before.scenario.cards[id].family!=="基本")??-1}];
     for(const x of bad){assert.equal(trySubmit(m,x).accepted,false);assert.equal(encode(m),raw);rejected++;}
     const p=before.players[owner];assert.equal(before.scenario.cards[action.card].family,"基本");assert.ok(p.hand.includes(action.card));
     assert.ok(!before.turn.flags.includes(wangFlag(label)));
     assert.ok(label==="杀"?(p.hp>=p.maxHp||before.players.some(t=>t.life!=="dead"&&t.hp<p.hp)):p.hp<p.maxHp);
     m=submit(m,action);const g=m.state;
     assert.equal(g.transfers.filter(t=>t.id===action.card&&t.src===hand(owner)).length,1);
     const event=g.events.filter(e=>e.seq>before.sequence&&e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey&&e.origin.skillId===zujinSkill.id);
     assert.equal(event.length,1);
     const branch=event[0].origin.branchId; kinds[branch]++;
     if(g.turn.number===before.turn.number){
       assert.ok(g.turn.flags.includes(wangFlag(label)));
       assert.equal(wangForms(g,g.players[owner],g.players[owner].hand[0]??-1).includes(label),false);
     }
     assert.deepEqual(restore(scenario,encode(m)).state,g);
     seen.push({step:g.revision,branch,action:action.type,fromHand:true,paidOnce:true,restore:true});
   }else m=submit(m,action);
   checkState(m.state);
 }
 assert.ok(m.state.result,"complete seed "+seed);moves+=m.state.revision;
 results.push({seed,owner,moves:m.state.revision,terminal:m.state.result,events:seen});
 console.log(JSON.stringify(results.at(-1)));
 if(Object.values(kinds).every(x=>x>0)&&seed>=3)break;
}
assert.ok(Object.values(kinds).every(x=>x>0),"all three conversions must occur in real games");
console.log(JSON.stringify({games:results.length,moves,kinds,rejected,controlled}));
