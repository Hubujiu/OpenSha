/** Resolve printed, earned and borrowed abilities from the same receipts
 * for execution and public display. A portable subscription has no native
 * authority. A spent key alone cannot grant a foreign owner's skill. */
import {trainingLedgers} from "../../content/training-ledgers.ts";
import {compulsory,progressions} from "../generated.ts";
import type {Game,Player} from "../model.ts";
import {loanable} from "./acquisition.ts";
import {trainingLoadout} from "./loadout-policy.ts";
import {printedAbility} from "./training.ts";

type Bearer = Pick<Player,"general"|"concealed"|"spent"|"silenced"|"benefit"|"resent"|"hp"|"seized"|"withheld"|"breaches"|
  "pressure"|"mountedSilence"|"finalBlow"> & Partial<Pick<Player,"seat">>;
const grants=[...progressions,...trainingLoadout.grants] as const;
const temporaryGrants=trainingLoadout.temporary;
const status=temporaryGrants.find(r=>r.when==="resent")!;
const breach=temporaryGrants.find(r=>r.when==="breaches")!;
const locked=new Set<string>([...compulsory,...trainingLoadout.locked]);
const none:readonly string[]=Object.freeze([]);

function entitled(p:Bearer,r:typeof grants[number]){
  if(!p.spent?.includes(r.source))return false;
  return "version" in r ?
    p.general?.versionKey===r.version && !p.general.portable && p.general.skills.includes(r.source) :
    printedAbility(p,r.source);
}

// A verified challenge marks the challenger, not the source. This status
// remains visible even when it is itself the reason other skills are muted.
const marked=(p:Bearer)=>!!p.resent && !!p.general && p.general.versionKey===undefined && !p.general.portable;
export const muted=(p:Bearer)=>!!p.silenced || p.hp===1 && marked(p);

function active(p:Bearer,r:typeof temporaryGrants[number]){
  switch(r.when){
    case "resent":return marked(p);
    case "breaches":return !!p.breaches?.length && printedAbility(p,r.source);
    case "benefit":return p.benefit===r.slot && printedAbility(p,r.source);
    case "finalBlow":return !!p.finalBlow && grants.some(g=>g.grant===r.source && entitled(p,g));
  }
}

const suppressed=(p:Bearer,name:string)=>!!(p.pressure || p.mountedSilence) && !locked.has(name) &&
  !grants.some(r=>"compulsory" in r && r.compulsory && r.grant===name && entitled(p,r));
const borrowed=(p:Bearer)=>!!p.seized && p.seat===p.seized.owner && p.seat!==p.seized.target &&
  printedAbility(p,trainingLedgers.loan) && loanable(p.seized.skill);

export function learned(p:Bearer,name:string){
  if(p.withheld===name || p.concealed || muted(p) || suppressed(p,name))return false;
  if((p.finalBlow || p.breaches?.length || p.benefit) &&
    temporaryGrants.some(r=>r.when!=="resent" && r.grant===name && active(p,r)))return true;
  return !!p.spent?.length && grants.some(r=>r.grant===name && entitled(p,r));
}

export function has(p:Bearer,skill:string){
  if(p.general?.portable)return false;
  if(skill===status.grant)return marked(p);
  if(p.withheld===skill || p.concealed || muted(p) || suppressed(p,skill))return false;
  if(p.spent?.length && grants.some(r=>"revoke" in r && r.revoke===skill && entitled(p,r)))return false;
  return !!p.general?.skills.includes(skill) || p.seized?.skill===skill && borrowed(p) || learned(p,skill);
}

export function publicSkills(p:Bearer):readonly string[]{
  if(p.concealed || !p.general)return none;
  if(muted(p))return marked(p)?[status.grant]:none;
  const base=p.general.portable??p.general.skills;
  if(p.general.portable || !p.pressure && !p.mountedSilence && !p.finalBlow && !p.seized && !p.withheld &&
    !p.resent && !p.spent?.length && !p.benefit && !p.breaches?.length)return Object.isFrozen(base)?base:[...base];
  const names=new Set(base);
  for(const r of grants)if("revoke" in r && r.revoke && entitled(p,r))names.delete(r.revoke);
  for(const r of temporaryGrants)if(active(p,r)){
    const {grant:key}=r;
    names.add(key);
  }
  for(const r of grants)if(entitled(p,r)){
    const {grant:key}=r;
    names.add(key);
  }
  if(p.seized && borrowed(p))names.add(p.seized.skill);
  if(p.withheld)names.delete(p.withheld);
  return [...names].filter(name=>!suppressed(p,name));
}

/** Suppression follows the seat for the turn, even after replacing armor. */
export function suppressedArmor(g:Game,p:Player){
  const owner=g.players[g.turn.seat];
  return !!owner.breaches?.includes(p.seat) && !!g.scenario.training && printedAbility(owner,breach.source);
}

export function dropRage(p:Player){
  delete p.breaches;
  delete p.rage;
}
