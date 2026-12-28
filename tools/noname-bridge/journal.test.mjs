// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {NonameChoiceJournal,NONAME_SOURCE} from "./journal.mjs";
const clone=x=>JSON.parse(JSON.stringify(x));
const cmd=(j,data={})=>({match:j.trustedSnapshot().match,revision:j.revision,...data});
const req=(j,actor,event,option)=>({match:j.trustedSnapshot().match,stamp:j.view(actor).privateChoice?.stamp??"invalid",event,option});
const card=(id,owner,zone="hand")=>({id,owner,zone});
const option=(cards=[],targets=[],control=null,accepted=true)=>({accepted,cards,targets,control});
const result=(cards=[],targets=[],control=null,bool=true)=>({bool,cards,targets,control});
let rejectedTransactions=0;
const reject=(j,fn,reason)=>{const old=j.trustedSnapshot(),views=[null,0,1,2].map(x=>j.view(x));assert.throws(fn,reason);rejectedTransactions++;assert.deepEqual(j.trustedSnapshot(),old);assert.deepEqual([null,0,1,2].map(x=>j.view(x)),views);};
function fixture(){
 const j=new NonameChoiceJournal("match-1",3),root=j.open(cmd(j,{parent:null,owner:2,name:"phase"}));
 const e=j.open(cmd(j,{parent:root,owner:0,name:"chooseCard"}));
 const options=[option([card("card-24",0)],[1]),option([card("card-7",0,"equipment")],[2]),option([],[],null,false)];
 j.offer(cmd(j,{event:e,options}));return {j,root,e,options};
}
test("nested choice identity, payer ownership, and public/private visibility",()=>{
 const {j,root,e}=fixture();
 assert.notEqual(root,e);
 const publicBefore=j.view();
 assert.deepEqual(j.view(1),publicBefore);assert.deepEqual(j.view(2),publicBefore);
 const choice=j.view(0).privateChoice;
 assert.equal(choice.event,e);assert.equal(typeof choice.stamp,"string");assert.ok(!Object.hasOwn(choice,"revision"));assert.match(choice.event,/^e-[a-f0-9]{64}$/);assert.equal(choice.options[0].cards[0].id,"card-24");assert.equal(choice.options[0].cards[0].owner,0);
 assert.equal(j.trustedSnapshot().entries[0].data.owner,2); // Parent user differs from actual chooser/payer.
 assert.equal(j.trustedSnapshot().entries[1].data.owner,0);
 const request=req(j,0,e,"o0");
 reject(j,()=>j.submit(2,request),/wrong actor/);
 reject(j,()=>j.submit(0,{...request,actor:2}),/invalid fields/);
 reject(j,()=>j.close(cmd(j,{event:root})),/event not current/);
 reject(j,()=>j.close(cmd(j,{event:e})),/unresolved/);
 j.submit(0,request);
 assert.deepEqual(j.view(1),publicBefore);assert.deepEqual(j.view(2),publicBefore);
 assert.equal(j.view(0).privateChoice.status,"submitted");
 reject(j,()=>j.submit(0,request),/choice not open/);
 reject(j,()=>j.submit(0,req(j,0,e,"o0")),/choice not open/);
 reject(j,()=>j.open(cmd(j,{parent:e,owner:0,name:"nested"})),/pending choice/);
 reject(j,()=>j.confirm(cmd(j,{event:e,actor:2,result:result(["card-24"],[1])})),/wrong result actor/);
 reject(j,()=>j.confirm(cmd(j,{event:e,actor:0,result:result(["card-7"],[1])})),/differs/);
 reject(j,()=>j.reveal(cmd(j,{event:e,actor:0,cards:["card-24"]})),/unconfirmed/);
 j.confirm(cmd(j,{event:e,actor:0,result:result(["card-24"],[1])}));
 assert.deepEqual(j.view(0).privateChoice.result,result(["card-24"],[1]));
 assert.deepEqual(j.view(1),publicBefore);assert.deepEqual(j.view(2),publicBefore);
 reject(j,()=>j.reveal(cmd(j,{event:e,actor:2,cards:["card-24"]})),/wrong reveal actor/);
 reject(j,()=>j.reveal(cmd(j,{event:e,actor:0,cards:["card-7"]})),/unconfirmed/);
 reject(j,()=>j.reveal(cmd(j,{event:e,actor:0,cards:["card-24","card-24"]})),/repeated/);
 j.reveal(cmd(j,{event:e,actor:0,cards:["card-24"]}));
 const published={match:"match-1",publicFacts:[{seq:1,kind:"selected-cards-revealed",owner:0,cards:["card-24"]}]};
 assert.deepEqual(j.view(),published);assert.deepEqual(j.view(1),published);assert.deepEqual(j.view(2),published);
 assert.ok(!JSON.stringify(j.view()).includes("card-7"));
 assert.ok(!JSON.stringify(j.view()).includes(e));
 reject(j,()=>j.reveal(cmd(j,{event:e,actor:0,cards:["card-24"]})),/repeated/);
 j.close(cmd(j,{event:e}));
 const next=j.open(cmd(j,{parent:root,owner:0,name:"chooseCard"}));
 assert.notEqual(next,e);assert.deepEqual(j.view(2),published);
 j.offer(cmd(j,{event:next,options:[option([],[],null,false)]}));
 reject(j,()=>j.submit(0,req(j,0,e,"o0")),/event not current/);
 j.submit(0,req(j,0,next,"o0"));
 reject(j,()=>j.confirm(cmd(j,{event:next,actor:0,result:result([],[],null,true)})),/differs/);
 j.confirm(cmd(j,{event:next,actor:0,result:result([],[],null,false)}));
 reject(j,()=>j.reveal(cmd(j,{event:next,actor:0,cards:["card-24"]})),/unconfirmed/);
 j.close(cmd(j,{event:next}));j.close(cmd(j,{event:root}));
 assert.deepEqual(j.view(0),published);assert.deepEqual(j.view(1),published);
});
test("offered/submitted/confirmed checkpoint replay and deterministic continuation",()=>{
 const {j,e,root}=fixture();
 const atOffer=j.trustedSnapshot(),restored=NonameChoiceJournal.restore(atOffer);
 assert.deepEqual(restored.view(0),j.view(0));assert.deepEqual(restored.trustedSnapshot(),atOffer);
 for(const q of [j,restored])q.submit(0,req(q,0,e,"o1"));
 assert.deepEqual(j.trustedSnapshot(),restored.trustedSnapshot());
 const atSubmit=j.trustedSnapshot(),again=NonameChoiceJournal.restore(atSubmit);
 for(const q of [j,again]){
  reject(q,()=>q.submit(0,req(q,0,e,"o1")),/choice not open/);
  q.confirm(cmd(q,{event:e,actor:0,result:result(["card-7"],[2])}));
 }
 assert.deepEqual(again.trustedSnapshot(),j.trustedSnapshot());
 const atConfirm=j.trustedSnapshot(),third=NonameChoiceJournal.restore(atConfirm);
 for(const q of [j,third]){
  q.close(cmd(q,{event:e}));const n=q.open(cmd(q,{parent:root,owner:2,name:"chooseControl"}));
  q.offer(cmd(q,{event:n,options:[option([],[],"skill-A"),option([],[],"skill-B")]}));
  assert.deepEqual(q.view(0),{match:"match-1",publicFacts:[]});
  q.submit(2,req(q,2,n,"o1"));
  q.confirm(cmd(q,{event:n,actor:2,result:result([],[],"skill-B")}));
  q.close(cmd(q,{event:n}));q.close(cmd(q,{event:root}));
 }
 assert.deepEqual(third.trustedSnapshot(),j.trustedSnapshot());
 assert.deepEqual(NonameChoiceJournal.restore(j.trustedSnapshot()).trustedSnapshot(),j.trustedSnapshot());
});
test("foreign match, revision, parent, option, physical source, and result order are fail closed",()=>{
 const {j,e}=fixture();
 const other=new NonameChoiceJournal("match-2",3),otherRoot=other.open(cmd(other,{parent:null,owner:0,name:"chooseCard"}));
 other.offer(cmd(other,{event:otherRoot,options:[option([card("card-24",0)])]}));
 reject(j,()=>j.submit(0,req(other,0,otherRoot,"o0")),/foreign/);
 reject(j,()=>j.submit(0,{...req(j,0,e,"o0"),stamp:"wrong"}),/stale/);
 reject(j,()=>j.submit(0,req(j,0,e,"o99")),/unknown/);
 reject(j,()=>j.offer(cmd(j,{event:e,options:[option()]})),/already opened/);
 const a=new NonameChoiceJournal("physical",3),r=a.open(cmd(a,{parent:null,owner:1,name:"chooseCard"}));
 reject(a,()=>a.open(cmd(a,{parent:"wrong",owner:1,name:"chooseCard"})),/invalid parent/);
 reject(a,()=>a.offer(cmd(a,{event:r,options:[option([card("x",0)])]})),/foreign/);
 reject(a,()=>a.offer(cmd(a,{event:r,options:[option([card("x",1),card("x",1)])]})),/duplicate/);
 reject(a,()=>a.offer(cmd(a,{event:r,options:[option([card("x",1)]),option([card("x",1,"storage")])]})),/conflicting/);
 reject(a,()=>a.offer(cmd(a,{event:r,options:[option([card("x",1)],[],null,false)]})),/decline/);
 reject(a,()=>a.offer(cmd(a,{event:r,options:[option([], [2,2])]})),/duplicate/);
 reject(a,()=>a.offer(cmd(a,{event:r,options:[option(),option()]})),/duplicate choice/);
 reject(a,()=>a.offer(cmd(a,{event:r,options:[option([card("x",1,"discard")])]})),/unsupported/);
 a.offer(cmd(a,{event:r,options:[option([card("x",1),card("y",1)],[0,2]),option([card("x",1)],[2])]}));
 a.submit(1,req(a,1,r,"o0"));
 reject(a,()=>a.confirm(cmd(a,{event:r,actor:1,result:result(["y","x"],[0,2])})),/differs/);
 reject(a,()=>a.confirm(cmd(a,{event:r,actor:1,result:result(["x","x"],[0,2])})),/differs/);
 reject(a,()=>a.confirm(cmd(a,{event:r,actor:1,result:result(["x","y"],[2,0])})),/differs/);
 a.confirm(cmd(a,{event:r,actor:1,result:result(["x","y"],[0,2])}));
});
test("trusted snapshot corruption and immutable views",()=>{
 const {j,e}=fixture(),orig=j.trustedSnapshot();
 assert.equal(orig.source,NONAME_SOURCE);
 const v=j.view(0);v.privateChoice.options[0].cards[0].id="forged";
 const x=j.trustedSnapshot();x.entries.at(-1).data.options[0].cards[0].id="forged";
 assert.deepEqual(j.trustedSnapshot(),orig);
 assert.throws(()=>NonameChoiceJournal.restore(x),/digest mismatch/);
 for(const alter of [
  x=>x.source="wrong",x=>x.schema="other",x=>x.secret="a".repeat(64),x=>x.entries.reverse(),
  x=>x.entries[1].data.parent="wrong",x=>x.entries.pop(),x=>x.head="wrong",
  x=>x.entries[2].data.options[0].cards[0].owner=2,x=>x.entries[2].revision=1,
 ]){const corrupted=clone(orig);alter(corrupted);assert.throws(()=>NonameChoiceJournal.restore(corrupted));}
 assert.throws(()=>j.view(99),/invalid viewer/);
 assert.deepEqual(j.trustedSnapshot(),orig);
 j.submit(0,req(j,0,e,"o0"));
});

test("opaque tokens separate matches, and no global private clock leaks to viewers",()=>{
 const secret="11".repeat(32);
 const setup=match=>{
  const j=new NonameChoiceJournal(match,3,secret);
  const r=j.open(cmd(j,{parent:null,owner:2,name:"phase"}));
  const e=j.open(cmd(j,{parent:r,owner:0,name:"chooseCard"}));
  j.offer(cmd(j,{event:e,options:[option([card("same-printed-card",0)])]}));
  return {j,e};
 };
 const a=setup("A"),b=setup("B"),again=setup("A");
 assert.equal(a.e,again.e);assert.notEqual(a.e,b.e);
 assert.equal(a.j.view(0).privateChoice.stamp,again.j.view(0).privateChoice.stamp);
 assert.notEqual(a.j.view(0).privateChoice.stamp,b.j.view(0).privateChoice.stamp);
 assert.deepEqual(a.j.trustedSnapshot(),again.j.trustedSnapshot());
 assert.deepEqual(a.j.view(1),{match:"A",publicFacts:[]});
 const privateWire=JSON.stringify(a.j.view(0)),publicWire=JSON.stringify(a.j.view());
 assert.ok(!privateWire.includes(secret)&&!publicWire.includes(secret));
 assert.ok(!privateWire.includes('"revision"')&&!publicWire.includes('"revision"'));
 reject(a.j,()=>a.j.submit(0,{...req(a.j,0,a.e,"o0"),stamp:b.j.view(0).privateChoice.stamp}),/foreign/);
});

test.after(()=>console.log("NONAME_BRIDGE_REJECTED_TRANSACTIONS "+rejectedTransactions));
