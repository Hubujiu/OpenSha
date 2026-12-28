// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {BOOL_SOURCE,lowerExplicitBool,answerExplicitBool} from "../../engine/compat/noname-bool.ts";
import {actOn,definePack,sequence} from "../../engine/ruleset/pack.ts";
import {newMatch,submit,encode,restore} from "../../engine/match.ts";
import {legalActions} from "../../engine/rules.ts";
import {perspective} from "../../engine/view.ts";
import {identity} from "../../standard/identity.ts";
import {project} from "../../engine/kernel.ts";
import {checkState} from "../../engine/invariants.ts";
const domain={schema:"opensha.noname.explicit-bool/1",source:BOOL_SOURCE,call:"owner.chooseBool(prompt).forResult()",result:"bool-strict",input:"local-human-explicit"};
const rejected=[];
function reject(label,f){assert.throws(f);rejected.push(label)}
for(const [k,v] of [["call","owner.chooseTarget().forResult()"],["result","truthy"],["input","AI"],["forceDie",true],["source",{...BOOL_SOURCE,player:"0".repeat(40)}]])
 reject("domain-"+k,()=>lowerExplicitBool({...domain,[k]:v},"skip"));
const body=lowerExplicitBool(domain,actOn({draw:{who:"owner",n:1}}));
const defs=[{id:501,title:"发令",point:"主动发动",bindTo:"current",body:sequence(actOn({signal:{name:"bool-fixture"}}),actOn({draw:{who:"owner",n:1}}))},
 {id:502,title:"应令",point:"signal/bool-fixture",bindTo:{seat:{index:1}},body}];
const cfg={...identity(5),rulePack:definePack(defs)};
let match=newMatch(cfg,1);
while(match.state.draft)match=submit(match,legalActions(match.state)[0]);
const use=legalActions(match.state).find(a=>a.type==="activate"&&a.name==="rule#501");assert(use);
const pending=submit(match,use),g=pending.state;
assert.equal(g.prompt.kind,"pick");assert.equal(g.prompt.actor,1);assert.equal(g.prompt.title,"应令");
const save=encode(pending),restored=restore(cfg,save);assert.deepEqual(project(restored.state),project(g));
assert.deepEqual(perspective(g,0).prompt.options,[]);
const row={actor:1,at:g.revision,rule:502,bool:true};
const before=JSON.stringify(project(g)),output=[];
for(const [label,actor,rule,patch] of [["wrong-owner",0,502,{}],["stale",1,502,{at:g.revision-1}],["wrong-rule",1,501,{}],["field",1,502,{target:0}],["truthy",1,502,{bool:1}],["foreign-actor",1,502,{actor:0}]]){
 reject(label,()=>answerExplicitBool(pending,actor,rule,{...row,...patch}));assert.equal(JSON.stringify(project(g)),before)
}
for(const bool of [true,false]){
 const r=answerExplicitBool(restored,1,502,{...row,bool});assert(r.accepted);
 const f=r.match,n=f.state;checkState(n);
 const answers=n.journal.filter(x=>x?.step?.label?.answer?.key.id===502).map(x=>x.step.label.answer);
 assert.deepEqual(answers,[{key:{owner:1,id:502},yes:bool}]);
 assert.equal(n.players[1].hand.length-g.players[1].hand.length,+bool);
 assert.equal(n.players[g.turn.seat].hand.length-g.players[g.turn.seat].hand.length,1);
 assert.equal(n.prompt.kind,"play");
 assert.deepEqual(project(restore(cfg,encode(f)).state),project(n));
 reject("repeat-"+bool,()=>answerExplicitBool(f,1,502,{...row,bool}));
 output.push({bool,owner:1,answers:answers.length,ownerDrawDelta:+bool,parentDrawDelta:1,restored:true});
}
assert.equal(JSON.stringify(project(g)),before);
console.log("NONAME_BOOL_KERNEL_OK "+JSON.stringify({source:BOOL_SOURCE,output,rejected,actualNativeKernel:true,wholeSkillAccepted:false}));
