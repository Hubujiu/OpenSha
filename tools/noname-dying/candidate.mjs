// SPDX-License-Identifier: GPL-3.0-only
// Exact source skill-binding candidate, not a hero registration.
// Native mark/unmarked and ask are already shared TS/Lean primitives.
export const sourceIdentity={pack:'sp2',key:'nhguizhu',path:'apps/core/character/sp2/skill.js',
 blob:'8fe489477be18d6cb7b6dcb1095acd9b80b42e12',propertySha256:'08075224bf90858f5eebbc0402a6f3eafbbda5225aae59573b34eb335cdc21db'};
export const skillName='sp2/nhguizhu';
export const ruleId=180001;
export function proposal(native,once){
 const accepted=native.sequence(native.actOn('announce'),native.actOn({draw:{who:'owner',n:2}}));
 return {rule:once.lowerOptionalOnce(once.oncePerTurnDomain,{id:ruleId,title:skillName,point:'濒死',bindTo:{skill:{name:skillName}}},accepted),
   admission:false,hold:['source logSkill before usage, targets and event hooks','automatic frequent choice policy','source pre-phaseBefore reset and counttrigger removal','source full nested draw/gain scheduling','source complete mode/skill interactions']};
}
