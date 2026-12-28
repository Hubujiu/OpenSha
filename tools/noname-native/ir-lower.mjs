// SPDX-License-Identifier: GPL-3.0-only
// Capability-scoped experiment. Only normalized skill IR crosses this port.
import {createHash} from "node:crypto";
const digest=x=>createHash("sha256").update(x).digest("hex");
export const canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":v&&typeof v==="object"?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
export const fingerprint=v=>digest(canonical(v));
function reject(reason){throw new Error("Unsupported skill IR: "+reason)}
function exact(o,ks){if(!o||Object.getPrototypeOf(o)!==Object.prototype||Object.keys(o).sort().join(" ")!==ks.split(" ").sort().join(" "))reject("unknown or missing fields");return o;}
const supportedRequirements=new Set(["draw","eventDispatch","resumeAndPrivacy","skillOwnership","sourceDecisionPolicy"]);
const triggerWindows=new Map([["phaseJieshuBegin","end"],["useCard","使用时"]]);
const cardFamilyGuard={op:"===",args:[{ref:"eventCardType"},{literal:"trick"}]};
const equal=(a,b)=>canonical(a)===canonical(b);
const required=(condition,reason)=>{if(!condition)reject(reason)};
function compileGuard(ir){
 if(equal(ir.guard,{literal:true}))return [{isActor:{who:"owner"}}];
 if(ir.trigger.event==="useCard"&&equal(ir.guard,cardFamilyGuard))
  return [{isActor:{who:"owner"}},{family:{name:"锦囊"}}]; // get.type(...), NOT get.type2 / delay.
 reject("guard or effective-card type");
}
function compileEffect(effect){
 required(Array.isArray(effect)&&effect.length===1,"only one bounded native draw action in initial port");
 const op=exact(effect[0],"op who count nodelay");
 required(op.op==="draw"&&op.who==="owner"&&Number.isSafeInteger(op.count)&&op.count>0&&op.count<=32&&typeof op.nodelay==="boolean","literal own draw");
 return {act:{effect:{draw:{who:"owner",n:op.count}}}};
}
/** The trust receipt is chosen by the owner, not supplied by the skill. */
export function lowerIR(input,binding){
 const ir=exact(input,"schema skill sourceSha256 trigger activation mode transport guard effect requirements metadata productionEligible");
 exact(binding,"upstreamCommit sourceBlob sourceIRDigest sourceSha256 characterId skill ruleId general title description");
 required(ir.schema==="opensha.skill-ir/0"&&ir.productionEligible===false,"IR schema or premature production claim");
 required(binding.upstreamCommit==="8bacf20aa4be118c50b573678a53b12bf7e34280","unpinned upstream");
 required(/^[0-9a-f]{40}$/.test(binding.sourceBlob)&&/^[0-9a-f]{64}$/.test(ir.sourceSha256)&&ir.sourceSha256===binding.sourceSha256&&ir.skill===binding.skill,"source receipt mismatch");
 required(typeof binding.characterId==="string"&&/^[a-z0-9_]+$/.test(binding.characterId)&&Number.isSafeInteger(binding.ruleId)&&binding.ruleId>0&&typeof binding.general==="string"&&typeof binding.title==="string","invalid trusted binding");
 required(Array.isArray(ir.requirements)&&new Set(ir.requirements).size===ir.requirements.length,"malformed requirement list");
 const unknown=ir.requirements.filter(x=>!supportedRequirements.has(x));
 if(unknown.length)reject("missing capabilities "+unknown.join(","));
 required(ir.requirements.length===supportedRequirements.size&&[...supportedRequirements].every(x=>ir.requirements.includes(x)),"undisclosed contract requirements");
 const m=exact(ir.metadata,"preHiddenOtherModesUnsupported audioNotImported aiNotTranslated");
 required(m.audioNotImported===true&&typeof m.preHiddenOtherModesUnsupported==="boolean"&&typeof m.aiNotTranslated==="boolean","unsupported metadata");
 required(ir.mode==="identity"&&ir.transport==="offline"&&ir.activation==="optional","identity frequent optional only; forced/direct/other modes held");
 const trigger=exact(ir.trigger,"actor event");
 required(trigger.actor==="player"&&triggerWindows.has(trigger.event),"trigger must be own verified window");
 const guards=compileGuard(ir),draw=compileEffect(ir.effect);
 required(fingerprint(ir)===binding.sourceIRDigest,"IR changed after pinned AST compilation");
 const rule={requireAll:guards,replace:null,point:triggerWindows.get(trigger.event),order:{priority:0,layer:0,later:false},id:binding.ruleId,
  body:{ask:{yes:{seq:{rest:draw,first:{act:{effect:"announce"}}}},no:"skip"}},bindTo:{general:{name:binding.general}}};
 return {rule,caption:{title:binding.title,id:binding.ruleId,description:binding.description},
  source:{skill:ir.skill,characterId:binding.characterId,sourceSha256:ir.sourceSha256,sourceIRDigest:binding.sourceIRDigest},
  stateMechanicsOnly:true,productionEligible:false,
  held:["Noname auto-frequent and source AI decision policy not proven; use explicit same authorized player decision",...(ir.metadata.aiNotTranslated?["source AI metadata not mapped"]:[]),...(ir.metadata.preHiddenOtherModesUnsupported?["hidden-general/other modes not supported"]:[]),...(ir.effect[0].nodelay?["presentation timing flag not mapped"]:[]),"upstream source-draw context and modifiers beyond current standard identity not proven"]};
}
