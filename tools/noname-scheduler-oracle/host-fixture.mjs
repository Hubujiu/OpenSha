// SPDX-License-Identifier: GPL-3.0-only
// Synthetic outer inputs only; no queue/priority/eligibility/commit implementation here.
export const _status={};
export const game={};
export const get={};
export const lib={};
export const ui={};
export const ai={};
export const AsyncFunction=(async function(){}).constructor;
export const GeneratorFunction=(function*(){}).constructor;
export const AsyncGeneratorFunction=(async function*(){}).constructor;
export const delay=()=>{throw Error("fixture unexpected delay")};
export const security=new Proxy({}, {get(){throw Error("fixture legacy StepCompiler sandbox not supported")}});
export const CodeSnippet=class {};
export const ErrorManager=new Proxy({}, {get(){throw Error("fixture legacy StepCompiler not supported")}});
export class Player{
 constructor(id,position,skills){this.playerid=id;this.dataset={position:String(position)};this.skills=skills;this.additionalSkills={};this.tempSkills={};this.hiddenSkills=[];this.invisibleSkills=[];this.skipList=[];this.storage={};this.side=true;this.removed=false;this.stats={};}
 getSkills(){return this.skills.slice()}
 isMine(){return false}
 isOnline(){return false}
 isDead(){return false}
 isAlive(){return true}
 isOut(){return false}
 isMin(){return false}
 isUnderControl(){return false}
 hasSkill(id){return this.skills.includes(id)}
 hasSkillTag(){return false}
 getStat(){return this.stats}
}
