// SPDX-License-Identifier: GPL-3.0-only
import {canonical,fingerprint,lowerIR} from './ir-lower.mjs';
const reject=x=>{throw Error('Unsupported skill IR/1: '+x)};
const exact=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(' ')===keys.split(' ').sort().join(' ');
const equal=(a,b)=>canonical(a)===canonical(b);
const knownFields=new Set(['audio','audioname','audioname2','ai']);
const baseReq=['draw','eventDispatch','resumeAndPrivacy','skillOwnership','sourceDecisionPolicy'];
const trickGuard={op:'===',args:[{ref:'eventCardType'},{literal:'trick'}]};
/** Internal adapter, only two approved source mechanics shapes. A trusted
 * binding must match the complete IR/1 digest before a projection is created. */
export function lowerIR1(ir,binding){
 if(!exact(ir,'schema skill sourceSha256 trigger activation mode transport guard effect requirements metadata staticMetadata productionEligible'))reject('unknown or missing fields');
 if(ir.schema!=='opensha.skill-ir/1'||ir.productionEligible!==false||binding.sourceIRDigest!==fingerprint(ir))reject('schema, production claim or pinned source digest');
 if(!Array.isArray(ir.staticMetadata)||!ir.staticMetadata.every(m=>exact(m,'field sha256')&&knownFields.has(m.field)&&/^[0-9a-f]{64}$/.test(m.sha256))||new Set(ir.staticMetadata.map(m=>m.field)).size!==ir.staticMetadata.length)reject('unmapped metadata');
 if(!Array.isArray(ir.effect)||ir.effect.length!==1||ir.effect[0]?.op!=='draw')reject('unsupported operation');
 if(!exact(ir.metadata,'preHiddenOtherModesUnsupported audioNotImported aiNotTranslated'))reject('metadata scope');
 const hasAI=ir.staticMetadata.some(m=>m.field==='ai');
 if(hasAI!==ir.metadata.aiNotTranslated)reject('undisclosed AI metadata');
 const req=[...baseReq];
 if(equal(ir.guard,trickGuard))req.push('expr:===','query:eventCardType');
 if(hasAI)req.push('sourceAIChoicePolicy');
 if(!Array.isArray(ir.requirements)||new Set(ir.requirements).size!==ir.requirements.length||!equal([...ir.requirements].sort(),req.sort()))reject('unmapped or undisclosed capability requirement');
 const {staticMetadata,...rest}=ir;
 const projected={...rest,schema:'opensha.skill-ir/0',requirements:baseReq};
 // IR/0 validates the actual state-mechanics shape and trusted owner.
 const result=lowerIR(projected,{...binding,sourceIRDigest:fingerprint(projected)});
 return {...result,source:{...result.source,sourceIRDigest:binding.sourceIRDigest,projectedIRDigest:fingerprint(projected),schema:ir.schema},sourceMetadata:structuredClone(staticMetadata),
  held:[...result.held,...staticMetadata.map(m=>`Source field ${m.field} bound by ${m.sha256}; presentation/AI behavior not implemented`)]};
}
