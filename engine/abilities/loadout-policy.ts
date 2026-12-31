import {trainingLoadout} from "../../content/training-loadout.ts";
import {learnedWindows,trainingDecisions,trainingLedgers} from "../../content/training-ledgers.ts";
import {probes} from "../../standard/probes.ts";
import {roster,seizable,trials} from "../generated.ts";
import {freezeData,integer,invalid,list,object,plainData,text} from "../skill-dsl/data.ts";

function demand(ok:unknown,label:string):asserts ok {
  if(!ok)invalid("training loadout "+label);
}

function names(raw:unknown,allowed?:ReadonlySet<string>) {
  const values=list(raw,128).map(value=>text(value,24));
  demand(values.length && new Set(values).size===values.length &&
    (!allowed || values.every(key=>allowed.has(key))),"key list");
  return values;
}

function printed(keys:readonly string[]) {
  demand(probes.some(h=>keys.every(k=>h.skills.includes(k))),"unbound printed source");
}

const slots=new Set(["weapon","armor","offensive","defensive","treasure"]);
const families=new Set(["基本","锦囊","延时","装备"]);
const bonuses=new Set(["attacks","limit","range","skill"]);

function checkSlots(raw:unknown){
  const root=object(raw,"awaken block disable donate insight share");
  const disable=object(root.disable,"groups key"),awaken=object(root.awaken,"atHp key loseMaxHp");
  const block=object(root.block,"ally enemy key"),donate=object(root.donate,"ally enemy faction key");
  const share=object(root.share,"bonusFamily draw extra key minTargets onUse");
  const insight=object(root.insight,"cost discardFamily discardTitle key limit onUse slot");
  const payment=text(disable.key),receipt=text(awaken.key),skill=text(insight.key);
  const equipment=names([payment,receipt,text(block.key),text(donate.key),text(share.key)]);
  printed(equipment.slice(0,2));
  printed(equipment.slice(2));
  for(const row of [block,donate]){
    integer(row.ally,-10,10);
    integer(row.enemy,-10,10);
  }
  demand(["魏","蜀","吴","群"].includes(text(donate.faction)),"faction");
  integer(awaken.atHp,1,10);
  integer(awaken.loseMaxHp,1,10);
  integer(share.minTargets,2,10);
  integer(share.draw,1,10);
  integer(share.extra,1,10);
  demand(families.has(text(share.onUse)) && families.has(text(share.bonusFamily)),"gift family");
  names(insight.onUse,families);
  demand(families.has(text(insight.discardFamily)),"discard family");
  text(insight.discardTitle,48);
  integer(insight.limit,1,10);
  demand(insight.cost===trainingDecisions.grant &&
    trainingDecisions.actions.some(a=>a.op==="insight" && a.key===skill),"unbound payment");

  const remaining=new Set(slots),rewards=new Set(bonuses);
  for(const item of list(disable.groups,slots.size)){
    const g=object(item,"bonus caption cumulative draw members permanent priority turn");
    const members=names(g.members,slots);
    for(const member of members)demand(remaining.delete(member),"repeated slot");
    demand(rewards.delete(text(g.bonus)),"duplicate or unknown bonus");
    if(g.bonus==="skill")demand(members[0]===insight.slot,"slot source");
    text(g.caption,12);
    integer(g.priority,-10,10);
    integer(g.draw,0,10);
    integer(g.permanent,1,10);
    integer(g.turn,1,10);
    demand(typeof g.cumulative==="boolean","cumulative");
  }
  demand(!remaining.size && !rewards.size,"missing slot or bonus");
  return {payment,receipt,skill,slot:insight.slot};
}

function checkMasks(raw:unknown,transferable:ReadonlySet<string>,pool:ReadonlySet<string>){
  const m=object(raw,"collect exclude gain gainPriority opening retainBonus scores");
  printed(names([m.collect,m.gain]));
  integer(m.opening,1,10);
  integer(m.gainPriority,-10,10);
  demand(typeof m.retainBonus==="number" && m.retainBonus>=0 && m.retainBonus<1,"retain bonus");
  const excluded=new Set(names(m.exclude,pool)),seen=new Set<string>();
  for(const k of pool)demand(excluded.has(k)!==transferable.has(k),"mask exclusion");
  for(const item of list(m.scores,pool.size)){
    const group=object(item,"end keys start wounded");
    integer(group.start,-10,10);
    integer(group.end,-10,10);
    demand(typeof group.wounded==="boolean","wound condition");
    for(const key of names(group.keys,pool)){
      demand(!excluded.has(key) && !seen.has(key),"unavailable or duplicate mask score");
      seen.add(key);
    }
  }
}

// Admission uses the printed profiles and the independent finite loan
// domain. Receipt sources are never inferred from a public display name.
export function checkTrainingLoadout(raw:unknown){
  plainData(raw,2048);
  const root=object(raw,"derived grants locked masks slots talents temporary");
  const pool=new Set<string>([...roster,...trials].flatMap(h=>h.skills));
  const transfer=new Set<string>(seizable.flatMap(([,keys])=>keys));
  checkMasks(root.masks,transfer,pool);
  const gear=checkSlots(root.slots);
  names(root.talents,new Set<string>(roster.flatMap(h=>h.skills).filter(k=>transfer.has(k))));
  const known=new Set([...pool,...probes.flatMap(h=>h.skills)]);
  const derived=names(root.derived);
  for(const key of derived){
    demand(!known.has(key) && !key.includes("/"),"foreign derived name");
    known.add(key);
  }
  const locked=new Set(names(root.locked,known)),issued=new Map<string,string>();
  for(const item of list(root.grants,32)){
    const value=object(item),revoke=Object.hasOwn(value,"revoke"),compulsory=Object.hasOwn(value,"compulsory");
    object(value,(compulsory?"compulsory ":"")+"grant "+(revoke?"revoke ":"")+"source");
    const source=text(value.source),grant=text(value.grant);
    printed(revoke?[source,text(value.revoke)]:[source]);
    demand(locked.has(source) && !transfer.has(source) && known.has(grant) && !issued.has(grant) &&
      !probes.some(h=>h.skills.includes(source) && h.skills.includes(grant)),"awakening");
    if(compulsory)demand(value.compulsory===true && !locked.has(grant),"conditional lock");
    demand(revoke ? source===gear.receipt && value.revoke===gear.payment : source!==gear.receipt,"revocation");
    issued.set(grant,source);
  }
  demand(issued.get(trainingDecisions.grant)===trainingDecisions.unlock.key &&
    Object.values(learnedWindows).every(w=>issued.has(w.key)),"unbound grant window");
  const conditions=new Set(["benefit","breaches","finalBlow","resent"]);
  for(const item of list(root.temporary,conditions.size)){
    const value=object(item),when=text(value.when),grant=text(value.grant),source=text(value.source);
    object(value,when==="benefit"?"grant slot source when":"grant source when");
    demand(conditions.delete(when) && known.has(grant) && !issued.has(grant) && grant!==source,"trigger");
    if(when==="benefit")demand(source===gear.payment && grant===gear.skill && value.slot===gear.slot,"benefit");
    if(when==="breaches")printed([trainingLedgers.fury,source]);
    if(when==="finalBlow")demand(source===trainingDecisions.grant &&
      trainingDecisions.actions.some(a=>a.op==="suppressRescue" && a.key===grant),"pressure");
    if(when==="resent"){
      printed([source]);
      demand(locked.has(grant) && derived.includes(grant),"external grant");
    }
    issued.set(grant,source);
  }
  demand(!conditions.size && derived.every(k=>issued.has(k)),"incomplete authority");
}

checkTrainingLoadout(trainingLoadout);
freezeData(trainingLoadout);
export {trainingLoadout};
