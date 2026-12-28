// SPDX-License-Identifier: GPL-3.0-only
import {canonical,fingerprint} from './ir-lower.mjs';
const eql=(a,b)=>canonical(a)===canonical(b);
const fail=x=>{throw Error('Unsupported draw-stage lowering: '+x)};
const shape=(v,k)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(' ')===k.split(' ').sort().join(' ');
const req=['addDrawCount','eventDispatch','expr:not','query:eventNumFixed','resumeAndPrivacy','skillOwnership','sourceAIChoicePolicy','sourceDecisionPolicy'];
/** Bounded native host contract, not a general source phase scheduler.
 * Exactly one ordinary draw phase per turn; all fixed-stage declarations
 * must be validated/installed before this optional begin2 pair. No code or
 * private cards are injected. */
export function lowerDrawStage(ir,binding,host){
 if(!shape(ir,'schema skill sourceSha256 trigger activation mode transport guard effect requirements metadata staticMetadata productionEligible')||ir.schema!=='opensha.skill-ir/1'||ir.productionEligible!==false)fail('schema');
 if(!shape(binding,'upstreamCommit sourceBlob sourceIRDigest sourceSha256 characterId skill ruleId general title description')||binding.upstreamCommit!=='8bacf20aa4be118c50b573678a53b12bf7e34280'||binding.skill!==ir.skill||binding.sourceSha256!==ir.sourceSha256||binding.sourceIRDigest!==fingerprint(ir))fail('source identity');
 if(!shape(host,'schema mode fixedMarker optionalId modifierId ordinaryOnly maxOccurrencesPerTurn fixedStageAuthority')||host.schema!=='opensha.native.draw-stage/0'||host.mode!=='identity-offline'||host.ordinaryOnly!==true||host.maxOccurrencesPerTurn!==1||host.fixedStageAuthority!=='trusted-host-before-begin2')fail('host staging capability');
 const ids=[host.fixedMarker,host.optionalId,host.modifierId];
 if(ids.some(i=>!Number.isSafeInteger(i)||i<1||i>65535)||new Set(ids).size!==3||host.optionalId!==binding.ruleId)fail('distinct ids');
 if(ir.mode!=='identity'||ir.transport!=='offline'||ir.activation!=='optional'||!eql(ir.trigger,{actor:'player',event:'phaseDrawBegin2'})||!eql(ir.guard,{op:'not',arg:{ref:'eventNumFixed'}})||!eql(ir.effect,[{op:'addDrawCount',delta:1}])||!eql(ir.requirements,req))fail('unsupported stage or operation');
 if(!eql(ir.metadata,{preHiddenOtherModesUnsupported:false,audioNotImported:true,aiNotTranslated:true})||!Array.isArray(ir.staticMetadata)||ir.staticMetadata.length!==3||!ir.staticMetadata.every(m=>shape(m,'field sha256')&&/^[0-9a-f]{64}$/.test(m.sha256))||!eql(ir.staticMetadata.map(m=>m.field).sort(),['ai','audio','audioname']))fail('unmapped source metadata');
 const bindTo={general:{name:binding.general}};
 const order={priority:0,layer:0,later:false};
 const guards=[{isActor:{who:'owner'}},{unmarked:{n:host.fixedMarker}}];
 const trigger={id:host.optionalId,point:'draw',bindTo,order,requireAll:guards,replace:null,body:{
  ask:{yes:{seq:{first:{act:{effect:'announce'}},rest:{act:{effect:{mark:{n:host.optionalId}}}}}},no:'skip'}}};
 const delta={id:host.modifierId,point:'@drawCount',bindTo,order,requireAll:[...guards,{marked:{n:host.optionalId}}],replace:{add:{n:1}},body:'skip'};
 const labels=[{id:trigger.id,title:binding.title,description:binding.description},{id:delta.id,title:binding.title+' · 摸牌数',description:'Source begin2 count delta; requires active owner and non-fixed draw stage.'}];
 return {rules:[trigger,delta],labels,sourceIRDigest:binding.sourceIRDigest,sourceMetadata:structuredClone(ir.staticMetadata),host:structuredClone(host),productionEligible:false,
  held:['actual upstream begin1/begin2 scheduling with interleaved skills; only fixed-stage marker fixture','source modPhaseDraw/attachDraw and multiple phases per turn','source AI/frequent and audio policies']};
}
/** Test-only capabilities: trusted fixture sets explicit stage mark before
 * optional rule, then native fix modifier binds that same exact marker.
 * This is not a claim that any specific upstream fixed-count skill runs. */
export function fixedStageFixture(binding,host,count,turn){
 if(!Number.isSafeInteger(count)||count<0||count>32||turn!==undefined&&(!Number.isSafeInteger(turn)||turn<1))fail('fixture count/turn');
 const bindTo={general:{name:binding.general}},order={priority:100,layer:0,later:false},actor={isActor:{who:'owner'}};
 const marker={id:host.fixedMarker,point:'draw',bindTo,order,requireAll:[actor,...(turn===undefined?[]:[{turnIs:{n:turn}}])],replace:null,body:{act:{effect:{mark:{n:host.fixedMarker}}}}};
 const fix={id:host.fixedMarker+1,point:'@drawCount',bindTo,order,requireAll:[actor,{marked:{n:host.fixedMarker}}],replace:{fix:{n:count}},body:'skip'};
 if([host.optionalId,host.modifierId].includes(fix.id))fail('fixture id collision');
 return {rules:[marker,fix],labels:[]};
}
/** Verify the installed draw-rule subset, not just a client's declaration.
 * The permitted stage source in this isolated proof is only our explicit
 * fixed-stage fixture. Other draw modifiers, mixed schedules and additional
 * phase handlers are rejected, not interpreted as source-compatible. */
export function validateDrawStageBook(pack,binding,lowered,fixture){
 const allowed=fixture===undefined?[]:fixedStageFixture(binding,lowered.host,fixture.count,fixture.turn).rules;
 const expected=[...lowered.rules,...allowed].sort((a,b)=>a.id-b.id);
 const actual=pack.rules.filter(r=>r.point==='draw'||r.point==='@drawCount').sort((a,b)=>a.id-b.id);
 if(!eql(actual,expected))fail('unapproved draw-stage catalog');
 const ids=new Set(expected.map(r=>r.id));
 if(pack.rules.filter(r=>ids.has(r.id)).length!==ids.size)fail('marker ownership collision');
 return true;
}
