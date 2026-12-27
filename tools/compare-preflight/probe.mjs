import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {identity} from "../../standard/identity.ts";
import {newMatch,submit,restore,encode,perspective,chooseBotAction,checkState} from "../../engine/index.ts";
import {printed} from "../../engine/abilities/filters.ts";
import {hand,table,trash} from "../../engine/movement.ts";
import {beginCompare,compareMenu,seal,cancelCompare,checkCompare,checkpoint,restoreCompare} from "./compare.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const mode=identity(5), sample=[];
function prefix(seed){
 let match=newMatch(mode,seed);
 for(let i=0;i<100&&match.state.prompt?.kind!=="play";i++){
   const p=match.state.prompt;assert.ok(p);
   match=submit(match,chooseBotAction(perspective(match.state,p.actor)));
 }
 if(match.state.prompt?.kind!=="play")return null;
 checkState(match.state);return match;
}
function request(m,card){assert.ok(m);return {actor:m.actor,at:m.at,step:m.step,card};}
function probe(match,target,a,b){
 const g=match.state,owner=g.turn.seat,s=beginCompare(g,g.revision,owner,target),before=hash(g),views=g.players.map(p=>hash(perspective(g,p.seat)));
 if(!s)return null;
 const q=compareMenu(g,s,owner);assert.ok(q);
 const one=seal(g,s,owner,request(q,a));
 if(one.kind!=="sealed")return null;
 const q2=compareMenu(g,one.session,target);assert.ok(q2);
 const two=seal(g,one.session,target,request(q2,b));
 return two.kind==="compared"?{match,owner,target,a,b,s,one,two,before,views}:null;
}
const cases=new Map();
for(let seed=0;seed<30&&cases.size<3;seed++){
 const m=prefix(seed);if(!m)continue;
 const g=m.state,p=g.players[g.turn.seat];
 for(const target of g.players.filter(t=>t.seat!==p.seat)){
   for(const a of p.hand)for(const b of target.hand){
     const ar=printed(g,p,a).rank,br=printed(g,target,b).rank,key=ar===br?"tie":ar>br?"owner-win":"target-win";
     if(cases.has(key))continue;
     const found=probe(m,target.seat,a,b);if(found)cases.set(key,found);
   }
 }
}
assert.equal(cases.size,3,"three real legal-prefix comparison cases, no forced cards");
let rejected=0,resumes=0;
for(const [kind,x] of cases){
 const {match,owner,target,a,b,s,one,two}=x,g=match.state,before=x.before;
 const witness=one.session,menu=compareMenu(g,s,owner),nextMenu=compareMenu(g,witness,target);
 const third=g.players.find(p=>p.seat!==owner&&p.seat!==target).seat;
 assert.ok(menu.cards.includes(a)&&nextMenu.cards.includes(b));
 assert.ok(!nextMenu.cards.includes(a));
 assert.equal(compareMenu(g,s,target),null);assert.equal(compareMenu(g,s,third),null);
 assert.equal(compareMenu(g,witness,owner),null);assert.equal(compareMenu(g,witness,third),null);
 // Canonical Game and public view do not change after the first private seal.
 assert.equal(hash(g),before);for(const p of g.players)assert.equal(hash(perspective(g,p.seat)),x.views[p.seat]);
 assert.equal(g.events.some(e=>e.seq>s.seq),false);
 const ordinary=request(menu,a),second=request(nextMenu,b);
 const wrong=(s,v,c)=>{assert.deepEqual(seal(g,s,v,c),{kind:"rejected"});rejected++;assert.equal(hash(g),before);};
 wrong(s,target,ordinary);wrong(s,owner,{...ordinary,actor:target});
 wrong(s,owner,{...ordinary,at:ordinary.at-1});wrong(s,owner,{...ordinary,card:b});
 wrong(witness,owner,ordinary);wrong(witness,target,{...second,step:0});wrong(witness,target,{...second,card:a});
 wrong(witness,target,{...second,at:second.at+1});wrong(two.session,target,second);
 assert.equal(beginCompare(g,g.revision,owner,null),null);assert.equal(beginCompare(g,g.revision,owner,owner),null);assert.equal(beginCompare(g,g.revision-1,owner,target),null);
 const cancelled=cancelCompare(g,s,owner,s.at,s.step);assert.equal(cancelled?.closed,"cancelled");
 assert.equal(compareMenu(g,cancelled,owner),null);wrong(cancelled,owner,ordinary);
 assert.equal(cancelCompare(g,s,target,s.at,s.step),null);assert.equal(cancelCompare(g,witness,target,witness.at,witness.step),null);assert.equal(cancelCompare(g,witness,owner,witness.at,witness.step),null);
 const stale=structuredClone(g);stale.revision++;
 assert.equal(compareMenu(stale,witness,target),null);assert.equal(seal(stale,witness,target,second).kind,"rejected");rejected++;
 const cold=restore(mode,encode(match)).state;assert.deepEqual(cold,g);
 const cp=checkpoint(witness),recover=restoreCompare(cold,cp.text,cp.digest);assert.deepEqual(recover,witness);
 assert.equal(restoreCompare(stale,cp.text,cp.digest),null);
 assert.equal(restoreCompare(cold,JSON.stringify({...witness,first:b}),cp.digest),null);
 assert.equal(restoreCompare(cold,cp.text,"0".repeat(64)),null);
 const restored=seal(cold,recover,target,second);assert.equal(restored.kind,"compared");assert.deepEqual(restored.game,two.game);assert.deepEqual(restored.receipt,two.receipt);resumes++;
 const r=two.receipt,after=two.game;
 assert.equal(r.winner,kind==="tie"?null:kind==="owner-win"?owner:target);
 assert.equal(r.loser,kind==="tie"?null:kind==="owner-win"?target:owner);
 assert.equal(r.ranks[0],printed(g,g.players[owner],a).rank);assert.equal(r.ranks[1],printed(g,g.players[target],b).rank);
 assert.equal(checkCompare(g,after,r),true);checkState(after);
 const expected=[{id:a,src:hand(owner),dst:table,bottom:false},{id:b,src:hand(target),dst:table,bottom:false},{id:a,src:table,dst:trash,bottom:false},{id:b,src:table,dst:trash,bottom:false}];
 assert.deepEqual(after.transfers.slice(r.transferStart),expected);
 const mutations=[
   ["wrong winner",n=>{n.receipt.winner=r.winner===null?owner:null;}],
   ["forged other card",n=>{n.receipt.cards[1]=a;}],
   ["rank mismatch",n=>{n.receipt.ranks[0]++;}],
   ["wrong move owner",n=>{n.game.transfers[r.transferStart].src=hand(target);}],
   ["bad order",n=>{const list=n.game.transfers;[list[r.transferStart],list[r.transferStart+1]]=[list[r.transferStart+1],list[r.transferStart]];}],
   ["omitted reveal",n=>{n.game.events.pop();}],
   ["wrong final zone",n=>{n.game.discardPile.pop();n.game.players[target].hand.push(b);}],
   ["wrong equipment",n=>{n.game.players[third].equipment={...n.game.players[third].equipment,weapons:a};}],
   ["unrelated HP",n=>{n.game.players[third].hp--;}]
 ];
 for(const [name,mutate] of mutations){const n={receipt:structuredClone(r),game:structuredClone(after)};mutate(n);assert.equal(checkCompare(g,n.game,n.receipt),false,name);rejected++;}
 assert.equal(hash(g),before);
 sample.push({kind,seed:g.seed,canonicalPrefixRevision:g.revision,owner,target,firstRank:r.ranks[0],secondRank:r.ranks[1],winner:r.winner,loser:r.loser,cards:r.cards,actualTransferSlice:expected,canonicalPrefixSaveSha256:createHash("sha256").update(encode(match)).digest("hex"),recoveredComparisonSame:true,localInvariants:true});
}
console.log(JSON.stringify({schema:"opensha-compare-private-host-probe/1",kind:"actual engine legal-prefix then isolated host transaction, no registered action or terminal match claim",cases:sample,rejected,resumes,sourceFrozen:{yang:"msgs-3664-classic@38216 / sk-3668@31302",qian:"msgs-12848-classic@31846 / sk-12853@27886"},formalLeanReplay:"not-run; comparison is outside canonical Action registration",completeSkill:false,mainChanged:false},null,2));
