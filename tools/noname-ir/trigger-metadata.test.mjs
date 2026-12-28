// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {parseSkillObject,propertyName,sourcePin,compileTriggerEnvelope,SCHEMA} from "./trigger-metadata.mjs";
const repo=process.env.NONAME_META_REPO;
assert.ok(repo,"fixed code-only source Git required");
const upstream="8bacf20aa4be118c50b573678a53b12bf7e34280",path="apps/core/character/sp2/skill.js",blob="8fe489477be18d6cb7b6dcb1095acd9b80b42e12";
const source=execFileSync("git",["-C",repo,"show",upstream+":"+path],{encoding:"utf8",maxBuffer:32*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});
const obj=parseSkillObject(source),get=id=>obj.properties.find(p=>propertyName(p)===id);
const original=(id,expected)=>{const property=get(id),pin=sourcePin(source,property,{path,blob,qualified:"sp2/"+id});assert.equal(pin.propertySha256,expected);return compileTriggerEnvelope({source,property,id,pin});};
test("actual pinned global dying metadata remains conditional authoring evidence",()=>{
 const e=original("nhguizhu","08075224bf90858f5eebbc0402a6f3eafbbda5225aae59573b34eb335cdc21db");
 assert.equal(e.schema,SCHEMA);assert.equal(e.admitted,false);assert.equal(e.productionEligible,false);
 assert.deepEqual(e.trigger,{actor:"global",event:"dying",ownerBinding:"allEligibleSkillOwners",eventPlayer:"actualDyingPlayer",eventSource:"actualSourceOrNull"});
 assert.equal(e.activation,"optional");assert.equal(e.frequent,true);assert.equal(e.usage.max,1);assert.equal(e.usage.declineConsumes,false);
 assert.equal(e.usage.reset,"after-phaseBefore-before-phaseBeforeStart");assert.equal(e.log.target,"eventPlayer");assert.equal(e.log.requiresActualLogSkillEvent,true);
 assert.deepEqual(e.bodyIR.effect,[{op:"draw",who:"owner",count:2,nodelay:false}]);assert.equal(e.bodyIR.sourceSha256,e.source.propertySha256);
 assert.ok(e.requirements.includes("source-frequent-nofrequent-autoskilllist-and-human-or-AI-policy"));
 assert.ok(e.fieldPins.some(x=>x.field==="logTarget"&&x.sha256.length===64));
});
test("actual pinned damage-source owner predicate and bounded usage",()=>{
 const e=original("zhihu","f0b4c18ca6fc3635383a8a93e261df8659590671f093ee6cd66dc658ba687852");
 assert.equal(e.trigger.actor,"source");assert.equal(e.trigger.event,"damageSource");assert.equal(e.trigger.ownerBinding,"actualDamageSource");
 assert.equal(e.activation,"forced");assert.equal(e.usage.max,2);assert.equal(e.log.target,null);
 assert.deepEqual(e.filter,{op:"ownerIsNotEventPlayer",sourceOperator:"!=",requiresActualPlayerObjectIdentity:true});
 assert.deepEqual(e.bodyIR.effect,[{op:"draw",who:"owner",count:2,nodelay:false}]);assert.equal(e.admitted,false);
});
function fixture(body,id="arbitrary_renamed_skill"){
 const source="const skills={"+id+":{"+body+"}}",property=parseSkillObject(source).properties[0],bytes=Buffer.from(source);
 const b=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 const pin=sourcePin(source,property,{path:"fixture/metadata-only.js",blob:b,qualified:"fixture/"+id});
 return {source,property,id,pin};
}
const body='trigger:{global:"dying"}, usable:1, frequent:true, logTarget:"player", async content(event,trigger,player){await player.draw(2)}';
test("generic exact metadata accepts renamed declaration without any skill-name whitelist",()=>{
 const e=compileTriggerEnvelope(fixture(body));
 assert.equal(e.skill,"arbitrary_renamed_skill");assert.equal(e.bodyShapeAccepted,true);assert.equal(e.admitted,false);
 const other=compileTriggerEnvelope(fixture('trigger:{source:"damageSource"},usable:2,forced:true,filter(event,player){return event.player!==player},async content(event,trigger,player){await player.draw(1)}',"another_skill"));
 assert.equal(other.filter.op,"ownerIsNotEventPlayer");assert.equal(other.usage.max,2);assert.equal(other.bodyIR.effect[0].count,1);
});
test("metadata refuses aliases, changing flags, reset variants, dynamic AI/filter/logTarget",()=>{
 const cases=[
  body.replace('global:"dying"','global:["dying"]'),
  body.replace('global:"dying"','global:["dying","damageSource"]'),
  body.replace('global:"dying"','global:"dying", source:"damageSource"'),
  body.replace('global:"dying"','player:"dying"'),
  body.replace('global:"dying"','global:"phaseAny"'),
  body.replace('global:"dying"','[dynamic]:"dying"'),
  body.replace('global:"dying"','global:marker'),
  body.replace('usable:1','usable:0'),
  body.replace('usable:1','usable:3'),
  body.replace('usable:1','usable:()=>1'),
  body.replace('usable:1','usable:1,round:1'),
  body.replace('usable:1,',''),
  body.replace('frequent:true','frequent:()=>true'),
  body.replace('frequent:true','frequent:"check"'),
  body.replace('frequent:true','frequent:false'),
  body.replace('frequent:true','frequent:true,forced:true'),
  body.replace('frequent:true','frequent:true,check(){return false}'),
  body.replace('frequent:true','frequent:true,ai:{threaten:2}'),
  body.replace('frequent:true','frequent:true,cost(){return true}'),
  body.replace('frequent:true','frequent:true,priority:1'),
  body.replace('frequent:true','frequent:true,firstDo:true'),
  body.replace('logTarget:"player"','logTarget:"source"'),
  body.replace('logTarget:"player"','logTarget:function(event){return event.player}'),
  body.replace('logTarget:"player"','logTarget:null'),
  body.replace('logTarget:"player"','logTarget:"player",filter(event,player){return event.player!==player&&player.hp>0}'),
  body.replace('logTarget:"player"','logTarget:"player",filter(e,p){return e.player!==p}'),
  body.replace('logTarget:"player"','logTarget:"player",filter(event,player){return player!==event.source}'),
  body.replace('logTarget:"player"','logTarget:"player",filter(event,player){player.draw();return true}'),
  body.replace('logTarget:"player"','logTarget:"player",filter(event,player){return event[player]}'),
  body.replace('usable:1','usable:1,usable:1'),
  body.replace('usable:1','usable:1,audio:()=>1'),
 ];
 for(const x of cases)assert.throws(()=>compileTriggerEnvelope(fixture(x)));
 console.log("TRIGGER_METADATA_NEGATIVES "+cases.length);
});
test("unknown content remains held even when metadata shape accepted",()=>{
 const e=compileTriggerEnvelope(fixture(body.replace("await player.draw(2)","while(true){player.draw(2)}")));
 assert.equal(e.metadataShapeAccepted,true);assert.equal(e.bodyShapeAccepted,false);assert.equal(e.bodyIR,null);assert.ok(e.bodyBlocker);assert.equal(e.admitted,false);
});
test("property/source pin tamper and forged metadata identity fail closed",()=>{
 const x=fixture(body);
 assert.throws(()=>compileTriggerEnvelope({...x,pin:{...x.pin,blob:"0".repeat(40)}}),/blob mismatch/);
 assert.throws(()=>compileTriggerEnvelope({...x,pin:{...x.pin,propertySha256:"0".repeat(64)}}),/property identity/);
 assert.throws(()=>compileTriggerEnvelope({...x,pin:{...x.pin,key:x.pin.key+"x"}}),/property identity/);
 assert.throws(()=>compileTriggerEnvelope({...x,id:"forged"}),/skill id/);
});

test("actual pinned source anchors for role, accepted usage, log call, frequent policy and reset",()=>{
 const read=(file,blob)=>{const bytes=execFileSync("git",["-C",repo,"show",upstream+":"+file],{maxBuffer:32*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),blob);return bytes.toString("utf8").split("\n");};
 const lib=read("apps/core/noname/library/index.js","7f87dd7b19c2ab8d5e029d61e127353fdd0b81d5");
 const role=lib.slice(10678,10775).join("\n");assert.ok(role.includes('role !== "global" && player !== event[role]')&&role.includes('list.includes(triggerName)')&&role.includes('player.getStat("triggerSkill")[skill] ?? 0'));
 const aliases=lib.slice(440,448).join("\n");assert.ok(aliases.includes("phaseAny")&&!aliases.includes("damageSource")&&!aliases.includes("dying"));
 const content=read("apps/core/noname/library/element/content.ts","b8bbd780a0085f8d6a9ae54787bf9583e8633bc0");
 const create=content.slice(4100,4330).join("\n");
 assert.ok(create.includes('player.hasSkillTag("nofrequent", false, event.skill)')&&create.includes('typeof info.frequent == "boolean"'));
 const decline=create.indexOf("if (!result || !result.bool)"),log=create.indexOf("player.logSkill(popup_info"),count=create.indexOf('player.getStat("triggerSkill")[event.skill]++'),body=create.indexOf("next.setContent(info.content)");
 assert.ok(decline>=0&&decline<log&&log<count&&count<body&&create.includes("targets = trigger[info.logTarget]"));
 const phase=content.slice(4685,4772).join("\n");
 assert.ok(phase.indexOf('event.trigger("phaseBefore")')>=0&&phase.indexOf('event.trigger("phaseBefore")')<phase.indexOf("current.stat.push({ card: {}, skill: {}, triggerSkill: {} })")&&phase.indexOf("current.stat.push({ card: {}, skill: {}, triggerSkill: {} })")<phase.indexOf('event.trigger("phaseBeforeStart")'));
 const local=content.slice(8390,8435).join("\n");assert.ok(local.includes("lib.config.autoskilllist.includes(event.frequentSkill)")&&local.includes("ui.click.ok()"));
 const player=read("apps/core/noname/library/element/player.js","4351b4824b6c4b7128d1009d9c981271734c78fe");assert.ok(player.slice(12610,12617).join("\n").includes("this.stat[this.stat.length - 1][key]"));
 console.log("TRIGGER_SOURCE_ANCHORS_OK static source only");
});
