// SPDX-License-Identifier: GPL-3.0-only
// Strict source trigger metadata envelope. This is authoring evidence, never runtime admission.
import {parse} from "acorn";
import {createHash} from "node:crypto";
import {compile,sha} from "./ir-converter.mjs";
export const SCHEMA="opensha/noname-trigger-envelope/1";
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
const hashBlob=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
export const propertyName=p=>p?.type==="Property"&&!p.computed?(p.key.name??p.key.value):null;
const lit=n=>n?.type==="Literal"?n.value:undefined;
function fields(n){
 req(n?.type==="ObjectExpression","non-literal metadata object");
 const m=new Map();
 for(const p of n.properties){const k=propertyName(p);req(typeof k==="string"&&!m.has(k),"dynamic/duplicate metadata property");m.set(k,p);}
 return m;
}
const path=n=>n?.type==="Identifier"?n.name:n?.type==="MemberExpression"&&!n.computed&&!n.optional?path(n.object)+"."+n.property.name:"";
const location=(source,n)=>({line:n.loc.start.line,column:n.loc.start.column+1,endLine:n.loc.end.line,endColumn:n.loc.end.column+1,sha256:sha(source.slice(n.start,n.end))});
const allowed=new Set(["trigger","usable","forced","frequent","logTarget","filter","content","audio","audioname","audioname2","logAudio"]);
const media=new Set(["audio","audioname","audioname2","logAudio"]);
const hooks={
 global:{event:"dying",owner:"allEligibleSkillOwners",eventPlayer:"actualDyingPlayer",eventSource:"actualSourceOrNull"},
 source:{event:"damageSource",owner:"actualDamageSource",eventPlayer:"actualDamagedPlayer",eventSource:"actualDamageSource"}
};
function literalMedia(n){
 if(n?.type==="Literal"&&["boolean","number","string"].includes(typeof n.value))return true;
 if(n?.type==="ArrayExpression")return n.elements.every(x=>x&&x.type==="Literal"&&["boolean","number","string"].includes(typeof x.value));
 // Static object of audio aliases only; never execute functions or import audio.
 if(n?.type==="ObjectExpression"){try{return [...fields(n).values()].every(p=>literalMedia(p.value));}catch{return false;}}
 return false;
}
function predicate(f){
 if(!f)return {op:"always"};
 req(f.type==="FunctionExpression"&&!f.async&&!f.generator&&f.params.length===2&&f.params.every((p,i)=>p.type==="Identifier"&&p.name===["event","player"][i]),"unsupported owner filter parameters");
 const body=f.body?.body;
 req(Array.isArray(body)&&body.length===1&&body[0].type==="ReturnStatement","unsupported owner filter body");
 const v=body[0].argument;req(v?.type==="BinaryExpression"&&["==","===","!=","!=="].includes(v.operator),"unsupported owner filter expression");
 req([path(v.left),path(v.right)].sort().join("|")==="event.player|player","unsupported owner filter operands");
 return {op:v.operator==="=="||v.operator==="==="?"ownerIsEventPlayer":"ownerIsNotEventPlayer",sourceOperator:v.operator,requiresActualPlayerObjectIdentity:true};
}
export function parseSkillObject(source,{core=false}={}){
 const ast=parse(source,{sourceType:"module",ecmaVersion:"latest",locations:true});
 const objects=core?ast.body.filter(x=>x.type==="ExportDefaultDeclaration").map(x=>x.declaration):ast.body.flatMap(x=>x.declarations??[]).filter(x=>x.id?.name==="skills").map(x=>x.init);
 req(objects.length===1&&objects[0].type==="ObjectExpression","skill registry shape changed");
 return objects[0];
}
export function sourcePin(source,property,{path,blob,qualified,parent=null}){
 req(typeof source==="string"&&typeof path==="string"&&typeof qualified==="string","invalid source pin");
 req(hashBlob(Buffer.from(source,"utf8"))===blob,"source blob mismatch");
 const p=location(source,property);
 return {path,blob,qualified,parent,definitionLine:p.line,propertySha256:p.sha256,key:qualified+"@"+path+":"+p.line+":"+p.sha256,...p};
}
export function compileTriggerEnvelope({source,property,id,pin}){
 // Use the exact declaration and source identity; never accept an independently supplied IR.
 req(pin&&pin.path&&pin.blob&&pin.qualified&&pin.propertySha256,"source pin missing");
 const actual=sourcePin(source,property,pin);
 req(actual.key===pin.key&&actual.propertySha256===pin.propertySha256&&actual.definitionLine===pin.definitionLine,"source property identity mismatch");
 req(typeof id==="string"&&pin.qualified.endsWith("/"+id),"skill id/qualified mismatch");
 const f=fields(property.value);
 for(const k of f.keys())req(allowed.has(k),"unsupported trigger metadata field "+k);
 for(const k of media)if(f.has(k))req(literalMedia(f.get(k).value),"dynamic presentation metadata "+k);
 req(f.has("trigger")&&f.has("usable")&&f.has("content"),"explicit trigger, usable and content required");
 const tr=fields(f.get("trigger").value);req(tr.size===1,"multiple trigger actor aliases held");
 const [[actor,p]]=tr;req(Object.hasOwn(hooks,actor),"unsupported trigger role");
 const event=lit(p.value),hook=hooks[actor];req(event===hook.event,"unsupported literal trigger marker");
 req([1,2].includes(lit(f.get("usable").value)),"unsupported dynamic or unproved usable bound");
 const forced=f.has("forced")?lit(f.get("forced").value):undefined,frequent=f.has("frequent")?lit(f.get("frequent").value):undefined;
 req((forced===true&&frequent===undefined)||(frequent===true&&forced===undefined),"explicit forced or frequent policy required; unknown/conflicting flag held");
 const guard=predicate(f.get("filter")?.value);
 const logTarget=f.has("logTarget")?lit(f.get("logTarget").value):null;
 req(logTarget===null&&!f.has("logTarget")||logTarget==="player","unsupported logTarget mapping");
 const activation=forced===true?"forced":"optional";
 const obligations=new Set([
  "source-event-marker-and-actor-object-identity","source-related-trigger-map-unchanged",
  "source-skill-ownership-and-live-eligibility-recheck","no-hidden-out-dead-or-banned-owner",
  "source-usage-count-triggerSkill-by-owner-and-exact-skill","source-usage-reset-after-phaseBefore-before-phaseBeforeStart-all-seats",
  "source-accept-increments-before-content-decline-does-not","source-logSkill-call-before-usage-and-content-creation","source-actual-logSkill-event-dispatch-order-proof","source-default-trigger-priority-and-order-proof",
  "native-domain-mapping-and-complete-skill-behavior-proof","no-dynamic-or-multi-event-alias"
 ]);
 if(frequent===true){obligations.add("source-frequent-nofrequent-autoskilllist-and-human-or-AI-policy");obligations.add("source-no-forced-reveal-or-control-swap");obligations.add("source-optional-accept-decline-and-resume-proof");}
 if(logTarget==="player")obligations.add("source-log-target-is-actual-trigger-player-not-owner");
 if(guard.op!=="always")obligations.add("source-filter-object-identity-and-owner-vs-eventPlayer");
 let bodyIR=null,bodyBlocker=null;
 try{
  // Only logTarget is removed from the AST fed to the pre-existing compiler, because it is
  // already represented as a separate mandatory typed obligation above. Original pin remains.
  const legacyProperty={...property,value:{...property.value,properties:property.value.properties.filter(p=>propertyName(p)!=="logTarget")}};
  bodyIR=compile({source,entries:new Map([[id,legacyProperty]])},id);
  req(bodyIR.sourceSha256===pin.propertySha256&&bodyIR.productionEligible===false,"body compiler provenance changed");
  bodyIR.requirements.forEach(v=>obligations.add("body:"+v));
 }catch(e){bodyIR=null;bodyBlocker=String(e.message);}
 const metadataPins=[...f].map(([field,p])=>({field,...location(source,p)}));
 return {schema:SCHEMA,source:{...pin},skill:id,trigger:{actor,event,ownerBinding:hook.owner,eventPlayer:hook.eventPlayer,eventSource:hook.eventSource},activation,
   frequent:frequent===true,decision:forced===true?{kind:"forced-source"}:{kind:"frequent-source-policy",explicitHumanChoiceOrSourceAutoPolicyRequired:true},
   filter:guard,usage:{max:lit(f.get("usable").value),counter:"sourcePlayer.getStat(triggerSkill)[skill]",reset:"after-phaseBefore-before-phaseBeforeStart",scope:"all-seats-current-source-turn",increment:"accepted-before-content",declineConsumes:false},
   log:{target:logTarget==="player"?"eventPlayer":null,requiresActualLogSkillEvent:true,timing:"call-before-usage-and-content-creation"},
   fieldPins:metadataPins,bodyIR,bodyBlocker,requirements:[...obligations].sort(),audioNotImported:true,metadataShapeAccepted:true,bodyShapeAccepted:bodyIR!==null,admitted:false,productionEligible:false};
}
