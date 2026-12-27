import assert from "node:assert/strict";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,wangRow,wangGiftHostId} from "../../engine/abilities/wangjing-binding.ts";
import {checkWangGift} from "../../engine/abilities/wangjing-gift.ts";
import {newMatch,submit,restore,encode,trySubmit} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
import {hand} from "../../engine/movement.ts";
const base=identity(5),scenario=sealScenario({...base,id:wangGiftHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
let observed=0,negative=0,restores=0,rejectedWitness=0;
const choose=(m,i)=>legalActions(m.state).find(a=>a.type==="choose"&&a.index===i);
const cue=(a,b)=>b.events.filter(e=>e.seq>a.sequence&&e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey&&e.origin.skillId==="sk-13881");
function privacy(g,actor){
 const own=perspective(g,actor).prompt;assert.equal(own.kind,"pick");assert.ok(own.options.length);
 for(let i=0;i<g.players.length;i++)if(i!==actor)assert.deepEqual(perspective(g,i).prompt.options,[]);
}
function cold(m){assert.deepEqual(restore(scenario,encode(m)).state,m.state);restores++;}
function reject(m,a){const before=encode(m);assert.equal(trySubmit(m,a).accepted,false);assert.equal(encode(m),before);negative++;}
function giftMoves(g,owner){return g.transfers.filter(x=>x.src===hand(owner)&&g.players.some(t=>t.seat!==owner&&x.dst===hand(t.seat)));}
for(let seed=0;seed<24&&observed<4;seed++){
 let m=newMatch(scenario,seed),owner;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);
  if(i>=0)owner=g.prompt.actor;
  m=submit(m,i>=0?choose(m,i):chooseBotAction(v));
 }
 for(let n=0;n<120&&!m.state.result&&!m.state.wangGift?.pending;n++)m=submit(m,chooseBotAction(perspective(m.state,m.state.prompt.actor)));
 if(!m.state.wangGift?.pending||m.state.players[owner].hand.length<2)continue;
 const start=m.state;
 assert.equal(start.turn.seat,owner);assert.equal(start.turn.phase,"prepare");
 assert.equal(start.wangGift.pending.target,null);privacy(start,owner);cold(m);
 const ids=start.prompt.options.slice(0,-1).map(x=>x.target);
 assert.deepEqual(ids,start.players.filter(p=>p.seat!==owner&&p.life==="alive").map(p=>p.seat));
 const cancel=choose(m,start.prompt.options.length-1);
 reject(m,{...cancel,actor:(owner+1)%5});reject(m,{...cancel,at:cancel.at-1});reject(m,{...cancel,index:start.prompt.options.length});
 const decline=submit(m,cancel);assert.equal(decline.state.wangGift.pending,null);
 assert.deepEqual(decline.state.wangGift.marks,start.wangGift.marks);assert.equal(giftMoves(decline.state,owner).length,0);assert.equal(cue(start,decline.state).length,0);cold(decline);
 const target=ids.at(-1),selected=submit(m,choose(m,ids.length-1)),stage=selected.state;
 assert.equal(stage.wangGift.pending.target,target);assert.equal(giftMoves(stage,owner).length,0);assert.equal(cue(start,stage).length,0);
 privacy(stage,owner);cold(selected);
 assert.ok(!stage.prompt.options.some(x=>x.label==="确认交给"));
 reject(selected,{...choose(selected,0),index:stage.prompt.options.length});
 const id1=stage.prompt.options[0].card,one=submit(selected,choose(selected,0));
 assert.deepEqual(one.state.wangGift.pending.selected,[id1]);assert.equal(giftMoves(one.state,owner).length,0);
 assert.equal(cue(stage,one.state).length,0);privacy(one.state,owner);cold(one);
 const abort=submit(one,choose(one,one.state.prompt.options.length-1));
 assert.equal(abort.state.wangGift.pending,null);assert.equal(giftMoves(abort.state,owner).length,0);assert.equal(cue(one.state,abort.state).length,0);cold(abort);
 const pick2=one.state.prompt.options.findIndex(o=>o.card!==undefined&&o.card!==id1),id2=one.state.prompt.options[pick2].card;
 const two=submit(one,choose(one,pick2));assert.deepEqual(two.state.wangGift.pending.selected,[id1,id2]);
 assert.equal(giftMoves(two.state,owner).length,0);privacy(two.state,owner);cold(two);
 const commit=choose(two,two.state.prompt.options.findIndex(o=>o.label==="确认交给"));
 const final=submit(two,commit),g=final.state;
 assert.deepEqual(giftMoves(g,owner).map(x=>[x.id,x.dst]),[[id1,hand(target)],[id2,hand(target)]]);
 assert.equal(cue(two.state,g).length,1);assert.equal(g.wangGift.pending,null);
 assert.deepEqual(g.wangGift.marks.find(x=>x.target===target),{target,hp:two.state.players[target].hp,turn:two.state.turn.number});
 assert.ok(g.players[target].hand.includes(id1)&&g.players[target].hand.includes(id2));checkState(g);cold(final);
 const fake=structuredClone(g);fake.wangGift.marks[0].hp++;assert.throws(()=>checkWangGift(two.state,fake,commit),/Wang Jing gift witness/);rejectedWitness++;
 const fakeTransfer=structuredClone(g);fakeTransfer.transfers=fakeTransfer.transfers.filter(x=>x.id!==id2);assert.throws(()=>checkWangGift(two.state,fakeTransfer,commit),/Wang Jing gift witness/);rejectedWitness++;
 const oneCommit=choose(one,one.state.prompt.options.findIndex(o=>o.label==="确认交给")),single=submit(one,oneCommit);
 assert.deepEqual(giftMoves(single.state,owner).map(x=>x.id),[id1]);assert.equal(cue(one.state,single.state).length,1);cold(single);
 observed++;console.log(JSON.stringify({seed,owner,target,firstPrepare:start.revision,chosenTwo:2,chosenOne:1,cancelBranches:2,actualCommit:true}));
}
assert.equal(observed,4);
console.log(JSON.stringify({observed,negative,restores,rejectedWitness,commits:observed*2,cancellations:observed*2}));
