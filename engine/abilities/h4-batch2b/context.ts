export type HeroSkill = Readonly<{versionKey:string; id:string; title:string; key:string}>;
export const skill = (versionKey:string,id:string,title:string):HeroSkill =>
  Object.freeze({versionKey,id,title,key:versionKey+"/"+id});
export type Window = Readonly<{
  versionKey:string; skills:readonly string[]; mode:string;
  actor:number; owner:number; phase:string; phaseSerial:number;
  alive:boolean; revealed:boolean; revision:number;
}>;
export const natural = (n:number)=>Number.isSafeInteger(n)&&n>=0;
export const owns = (w:Window,s:HeroSkill)=>w.versionKey===s.versionKey&&
  w.skills.includes(s.key)&&w.mode==="identity"&&w.alive&&w.revealed&&
  natural(w.owner)&&natural(w.actor)&&natural(w.revision)&&natural(w.phaseSerial);
export const ownPhase = (w:Window,s:HeroSkill,phase:string)=>
  owns(w,s)&&w.actor===w.owner&&w.phase===phase;
// The integration adapter must submit the committed public event; this
// address alone is not an event and cannot request audio.
export function publicAddress(w:Window,s:HeroSkill,accepted:boolean,branchId:string){
  return accepted===true&&owns(w,s)&&/^[a-z0-9-]+$/.test(branchId)?
    {versionKey:s.versionKey,kind:"skill" as const,sourceId:"printed",skillId:s.id,branchId}:undefined;
}
