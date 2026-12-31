import {importLibrary} from "../../content/compiled/identity-imports.ts";
import {skillReferences} from "../../content/compiled/skill-references.ts";
import {skillRefunds} from "../../content/skill-refunds.ts";
import {compileRefunds,refundOperations} from "./refunds.ts";
import type {RefundProgram} from "./refunds.ts";
import {skillCounters} from "../../content/skill-counters.ts";
import {compileCounters,counterOperations} from "./counters.ts";
import type {CounterProgram} from "./counters.ts";
import {skillStocks} from "../../content/skill-stocks.ts";
import {compileStocks,stockOperations} from "./stocks.ts";
import type {StockProgram} from "./stocks.ts";
import {skillDelays} from "../../content/skill-delays.ts";
import {compileDelays,delayOperations} from "./delays.ts";
import type {DelayProgram} from "./delays.ts";
import {skillJudgments} from "../../content/skill-judgments.ts";
import {compileJudgments,judgmentOperations} from "./judgments.ts";
import type {JudgmentProgram} from "./judgments.ts";
import {skillSuits} from "../../content/skill-suits.ts";
import {compileSuits,suitOperations} from "./suits.ts";
import type {SuitProgram} from "./suits.ts";
import {skillClaims} from "../../content/skill-claims.ts";
import {compileClaims,claimOperations} from "./claims.ts";
import type {ClaimProgram} from "./claims.ts";
import {skillPhaseCosts} from "../../content/skill-phase-costs.ts";
import {compilePhaseCosts,phaseCostOperations} from "./phase-costs.ts";
import type {PhaseProgram} from "./phase-costs.ts";
import {skillCollections} from "../../content/skill-collections.ts";
import {compileCollections,collectionOperations} from "./collections.ts";
import type {CollectionProgram} from "./collections.ts";
import {skillSequences} from "../../content/skill-sequences.ts";
import {compileSequences,sequenceOperations} from "./sequences.ts";
import type {SequenceProgram} from "./sequences.ts";
import {skillDecisions} from "../../content/skill-decisions.ts";
import {compileDecisions,decisionOperations} from "./decisions.ts";
import type {DecisionProgram} from "./decisions.ts";
import {skillStrikes} from "../../content/skill-strikes.ts";
import {compileStrikes,strikeOperations} from "./strikes.ts";
import type {StrikeProgram} from "./strikes.ts";
import {skillStaged} from "../../content/skill-staged.ts";
import {compileStaged,stagedOperations} from "./staged.ts";
import type {StagedProgram} from "./staged.ts";
import {skillProgress} from "../../content/skill-progress.ts";
import {compileProgress,progressOperations} from "./progress.ts";
import type {ProgressProgram} from "./progress.ts";
import {skillReserves} from "../../content/skill-reserves.ts";
import {compileReserves,reserveOperations} from "./reserves.ts";
import type {ReserveProgram} from "./reserves.ts";
import {skillReactions} from "../../content/skill-reactions.ts";
import {compileReactions,reactionOperations} from "./reactions.ts";
import type {ReactionProgram} from "./reactions.ts";
import {skillGifts} from "../../content/skill-gifts.ts";
import {compileGifts,giftOperations} from "./gifts.ts";
import type {GiftProgram} from "./gifts.ts";
import {skillFields} from "../../content/skill-fields.ts";
import {compileFields,fieldOperations} from "./fields.ts";
import type {FieldProgram} from "./fields.ts";
import {skillOffers} from "../../content/skill-offers.ts";
import {compileOffers,offerOperations} from "./offers.ts";
import type {Offer} from "./offers.ts";
import {skillSets} from "../../content/skill-sets.ts";
import {compileSets,setOperations} from "./sets.ts";
import type {SetProgram} from "./sets.ts";
import {skillTransfers} from "../../content/skill-transfers.ts";
import {compileTransfers,transferOperations} from "./transfers.ts";
import type {TransferPlan} from "./transfers.ts";
import {skillIntercepts} from "../../content/skill-intercepts.ts";
import {compileIntercepts,interceptOperations} from "./intercepts.ts";
import type {Intercept} from "./intercepts.ts";
import {recordOperations} from "./records.ts";
import {skillChallenges} from "../../content/skill-challenges.ts";
import {compileChallenges,challengeOperations} from "./challenges.ts";
import type {ChallengeProgram} from "./challenges.ts";
import type {General} from "../cards.ts";
import type {Rule} from "../ruleset/language.ts";
import {loadPack,readPack} from "../ruleset/pack.ts";
import {atomicCapabilities,ruleCapabilities} from "../atomic/registry.ts";
import {catalogHero} from "../../content/hero-catalog.ts";
import {heroSkillBindings} from "../../content/hero-skill-bindings.ts";
import type {HeroSkillBinding,SkillBinding} from "../../content/hero-skill-bindings.ts";
import {skillHistory} from "../../content/skill-history.ts";
import {compileHistory,historyOperations} from "./history.ts";
import type {HistoryProgram} from "./history.ts";
import {skillQueries} from "../../content/skill-queries.ts";
import {skillActions} from "../../content/skill-actions.ts";
import {skillEvents} from "../../content/skill-events.ts";
import {builtinSkillLibrary} from "../../content/skill-library.ts";
import {wuSkillLibrary} from "../../content/wu-skill-library.ts";
import {refundPrograms,counterPrograms,stockPrograms,delayPrograms,judgmentPrograms,suitPrograms,claimPrograms,phasePrograms,collectionPrograms,sequencePrograms,decisionPrograms,strikePrograms,stagedPrograms,progressPrograms,reservePrograms,reactionPrograms,giftPrograms,fieldPrograms,offerPrograms,setPrograms,transferPrograms,interceptPrograms,challengePrograms,actionPrograms,compiledQueries,eventPrograms,historyPrograms} from "./installed.ts";
import {compileQueries} from "./queries.ts";
import {compileActions} from "./actions.ts";
import type {ActionProgram,Instruction} from "./actions.ts";
import {compileEvents} from "./events.ts";
import type {CompiledEvent} from "./events.ts";
import {compileSkillLibrary} from "./library.ts";
import {requireCapacity} from "./channels.ts";
import {freezeData,invalid,list,object,plainData,text} from "./data.ts";

type SourceProgram=Readonly<{kind:"rule"|"library"|"query"|"action"|"event"|"history"|"challenge"|"intercept"|"transfer"|"set"|"offer"|"field"|"gift"|"reaction"|"reserve"|"progress"|"staged"|"strike"|"decision"|"sequence"|"collection"|"phaseCost"|"claim"|"suit"|"judgment"|"delay"|"stock"|"counter"|"refund";data:unknown}>;
type Reference=Readonly<{material:string;mode:string;generalPageId:number;generalRevision:number;
  skillPageId:number;skillRevision:number;types:readonly string[];ruleFingerprint:string}>;
type SourceSkill=Readonly<{key:string;reference:Reference;source:SkillBinding["source"];programs:readonly SourceProgram[]}>;
type SourceHero=Readonly<{versionKey:string;profile:General;skills:readonly SourceSkill[]}>;
type Executable=Rule|RefundProgram|CounterProgram|StockProgram|DelayProgram|JudgmentProgram|SuitProgram|ClaimProgram|PhaseProgram|CollectionProgram|SequenceProgram|DecisionProgram|StrikeProgram|StagedProgram|ProgressProgram|ReserveProgram|ReactionProgram|GiftProgram|FieldProgram|Offer|SetProgram|TransferPlan|Intercept|ChallengeProgram|HistoryProgram|ActionProgram|CompiledEvent|typeof compiledQueries[number];
type CheckedProgram=Readonly<{kind:SourceProgram["kind"];executable:Executable;capabilities:readonly string[]}>;
type CheckedHero=Readonly<{versionKey:string;profile:General;skills:readonly Readonly<{
  key:string;reference:Reference;programs:readonly CheckedProgram[];
}>[]}>;
export type CatalogAdmission=Readonly<{
  scope:"installed-identity-pool";heroes:readonly CheckedHero[];capabilities:readonly string[];
}>;

const receipts=new WeakSet<CatalogAdmission>();
const rawPrograms=new Map<number,SourceProgram>();
const installed=new Map<number,Executable>();
for(const [kind,source,book] of [
  ["refund",skillRefunds,refundPrograms],
  ["counter",skillCounters,counterPrograms],
  ["stock",skillStocks,stockPrograms],
  ["delay",skillDelays,delayPrograms],
  ["judgment",skillJudgments,judgmentPrograms],
  ["suit",skillSuits,suitPrograms],
  ["claim",skillClaims,claimPrograms],
  ["phaseCost",skillPhaseCosts,phasePrograms],
  ["collection",skillCollections,collectionPrograms],
  ["sequence",skillSequences,sequencePrograms],
  ["decision",skillDecisions,decisionPrograms],
  ["strike",skillStrikes,strikePrograms],
  ["staged",skillStaged,stagedPrograms],
  ["progress",skillProgress,progressPrograms],
  ["reserve",skillReserves,reservePrograms],
  ["reaction",skillReactions,reactionPrograms],
  ["gift",skillGifts,giftPrograms],
  ["field",skillFields,fieldPrograms],
  ["offer",skillOffers,offerPrograms],
  ["set",skillSets,setPrograms],
  ["transfer",skillTransfers,transferPrograms],
  ["intercept",skillIntercepts,interceptPrograms],
  ["challenge",skillChallenges,challengePrograms],
  ["history",skillHistory,historyPrograms],["query",skillQueries,compiledQueries],["action",skillActions,actionPrograms],["event",skillEvents,eventPrograms],
] as const){
  for(const data of source){
    if(rawPrograms.has(data.id))invalid("duplicate program");
    rawPrograms.set(data.id,{kind,data});
  }
  for(const row of book)installed.set(row.id,row);
}

// The reference records the observed skill text. The installed program,
// including historical scope restrictions, remains separately checked.
const references=new Map<string,Reference>(skillReferences);
if(references.size!==skillReferences.length||
    references.size!==heroSkillBindings.reduce((n,h)=>n+h.skills.length,0))invalid("skill reference coverage");
function referenceFor(version:string,key:string,pin:number|null){
  const id=key.includes("/sk-")?key:version+"/"+key;
  const r=references.get(id);
  if(!r||r.mode!=="经典"||version!=="msgs-"+r.generalPageId+"-classic"||
    pin!==null&&pin!==r.generalRevision||
    key.includes("/sk-")&&key!==version+"/sk-"+r.skillPageId||
    r.material!=="biligame-msgs:skill:"+r.skillPageId+":"+r.generalPageId+":"+encodeURIComponent(r.mode)||
    !Number.isSafeInteger(r.generalRevision)||!Number.isSafeInteger(r.skillRevision)||
    r.generalRevision<1||r.skillRevision<1||!r.types.length||!/^[0-9a-f]{64}$/.test(r.ruleFingerprint))
    invalid("mismatched skill reference "+id);
  return r;
}

function sourceFor(row:HeroSkillBinding,skill:SkillBinding):SourceSkill {
  const {versionKey}=row,{key,source,dslRuleIds:ids}=skill;
  if(skill.implementation!=="dsl"||!ids.length)invalid("incomplete skill "+key);
  const programs:SourceProgram[]=[];
  const formats=skill.dslRuleSchemas;
  if(formats.includes(2)){
    const hero=[...builtinSkillLibrary.heroes,...wuSkillLibrary.heroes,...importLibrary].find(h=>h.versionKey===versionKey);
    const data=hero?.skills.find(s=>s.key===key);
    if(!hero||!data)invalid("missing library skill");
    programs.push({kind:"library",data:{...hero,skills:[data]}});
  }
  const rules=loadPack(true,catalogHero(versionKey).identity.rulePack).rules;
  ids.forEach((id,i)=>{
    if(formats[i]===2)return;
    if(formats[i]===3)programs.push(rawPrograms.get(id)??invalid("missing program "+id));
    else if(formats[i]===1)programs.push({kind:"rule",data:rules.find(r=>r.id===id)??invalid("missing rule")});
    else invalid("schema");
  });
  return {key,source,reference:referenceFor(versionKey,key,source.revision),programs};
}

const complete=heroSkillBindings.filter(row=>row.executableDslComplete);
const trusted:readonly SourceHero[]=freezeData(JSON.parse(JSON.stringify(complete.map(row=>({
  versionKey:row.versionKey,profile:{...row.general,versionKey:row.versionKey},
  skills:row.skills.map(skill=>sourceFor(row,skill)),
})))));
const byVersion=new Map(trusted.map(row=>[row.versionKey,row]));
export const catalogSource=JSON.stringify({version:3,heroes:trusted});

// Object field order has no meaning. Selection order, clause priority, costs,
// and the relative order of skills and their alternatives do.
function same(x:unknown,y:unknown):boolean{
  if(x===y)return true;
  if(!x||!y||typeof x!=="object"||typeof y!=="object"||Array.isArray(x)!==Array.isArray(y))return false;
  const keys=Object.keys(x);
  return keys.length===Object.keys(y).length && keys.every(k=>Object.hasOwn(y,k)&&
    same((x as Record<string,unknown>)[k],(y as Record<string,unknown>)[k]));
}

function capabilities(names:Iterable<string>){
  return [...new Set(names)].map(name=>atomicCapabilities.find(a=>a.operation===name)?.id??
    invalid("operation "+name)).sort();
}
function actionCapabilities(row:ActionProgram){
  const names=["confirmAction"];
  if(row.targets.count)names.push("selectTargets");
  if(row.cards.max)names.push("selectCards");
  if(row.cards.pay!=="none")names.push(({discard:"payCards",give:"giftCards",store:"store"})[row.cards.pay]);
  const visit=(body:readonly Instruction[])=>{
    for(const op of body){
      names.push(op[0]);
      if(op[0]==="progress"||op[0]==="differentSuit")visit(op[2]);
    }
  };
  visit(row.body);
  return capabilities(names);
}

function recompile(program:SourceProgram,owner:SourceHero,key:string):CheckedProgram[]{
  const {kind,data}=program;
  if(kind==="rule"||kind==="library"){
    const rules=kind==="rule"?readPack(JSON.stringify({version:1,rules:[data],labels:[]})).rules:
      compileSkillLibrary(JSON.stringify({version:2,heroes:[data]})).pack.rules;
    const book=loadPack(true,catalogHero(owner.versionKey).identity.rulePack);
    return rules.map(executable=>{
      const binding=executable.bindTo;
      if(typeof binding!=="object"||!("skill" in binding)||binding.skill.name!==key||
          !same(executable,book.rules.find(row=>row.id===executable.id)))invalid("uninstalled rule");
      return {kind,executable,capabilities:ruleCapabilities(executable)};
    });
  }
  const executable=kind==="refund"?compileRefunds([data])[0]:kind==="counter"?compileCounters([data])[0]:kind==="stock"?compileStocks([data])[0]:kind==="delay"?compileDelays([data])[0]:kind==="judgment"?compileJudgments([data])[0]:kind==="suit"?compileSuits([data])[0]:kind==="claim"?compileClaims([data])[0]:kind==="phaseCost"?compilePhaseCosts([data])[0]:kind==="collection"?compileCollections([data])[0]:kind==="sequence"?compileSequences([data])[0]:kind==="decision"?compileDecisions([data])[0]:kind==="strike"?compileStrikes([data])[0]:kind==="staged"?compileStaged([data])[0]:kind==="progress"?compileProgress([data])[0]:kind==="reserve"?compileReserves([data])[0]:kind==="reaction"?compileReactions([data])[0]:kind==="gift"?compileGifts([data])[0]:kind==="field"?compileFields([data])[0]:kind==="offer"?compileOffers([data])[0]:kind==="set"?compileSets([data])[0]:kind==="transfer"?compileTransfers([data])[0]:kind==="intercept"?compileIntercepts([data])[0]:kind==="challenge"?compileChallenges([data])[0]:kind==="query"?compileQueries([data])[0]:
    kind==="action"?compileActions([data])[0]:kind==="history"?compileHistory([data])[0]:compileEvents([data])[0];
  if(executable.versionKey!==owner.versionKey||executable.key!==key||
      "order" in executable&&executable.order==="equipment"||
      !same(executable,installed.get(executable.id)))invalid("uninstalled program");
  const ids="refundRule" in executable?capabilities(refundOperations(executable)):
    "counterRule" in executable?capabilities(counterOperations(executable)):
    "stockRule" in executable?capabilities(stockOperations(executable)):
    "delayRule" in executable?capabilities(delayOperations(executable)):
    "judgmentRule" in executable?capabilities(judgmentOperations(executable)):
    "suitRule" in executable?capabilities(suitOperations(executable)):
    "claimKind" in executable?capabilities(claimOperations(executable)):
    "phaseCost" in executable?capabilities(phaseCostOperations(executable)):
    "collection" in executable?capabilities(collectionOperations(executable)):
    "sequence" in executable?capabilities(sequenceOperations(executable)):
    "decision" in executable?capabilities(decisionOperations(executable)):
    "strike" in executable?capabilities(strikeOperations(executable)):
    "flow" in executable?capabilities(stagedOperations(executable)):
    "watch" in executable&&!("trigger" in executable)&&!("on" in executable)?capabilities(progressOperations(executable)):
    "trigger" in executable&&"cues" in executable?capabilities(reserveOperations(executable)):
    "on" in executable&&executable.on!=="attack"?capabilities(reactionOperations(executable)):
    "cue" in executable&&"trigger" in executable?capabilities(giftOperations(executable)):
    "form" in executable&&(executable.form==="collect"||executable.form==="threshold")?capabilities(fieldOperations(executable)):
    "response" in executable&&"when" in executable?capabilities(offerOperations(executable)):"form" in executable?capabilities(setOperations(executable)):"trigger" in executable?capabilities(transferOperations(executable)):"scope" in executable&&"timing" in executable?capabilities(interceptOperations(executable)):"prices" in executable?capabilities(challengeOperations(executable)):"listen" in executable?capabilities(historyOperations(executable)):"blocks" in executable?capabilities([
    ...executable.blocks.flatMap(block=>block.flatMap(op=>op[0]==="recordChoice"?recordOperations(op):op[0]==="drawTo"?["drawTo","draw"]:op[0]==="giveUpTo"?["giveUpTo","giftCards","announce"]:
      [op[0]==="pay"?"payCards":op[0]])),...executable.repeat?["nextPoint"]:[]]):
    "cards" in executable?actionCapabilities(executable):capabilities([executable.point]);
  return [{kind,executable,capabilities:ids}];
}

/** Only installed executable content can claim a production version. Portable
 * extensions continue to use the separate, non-canonical v2 table admission. */
export function admitCatalog(source:string,requireAll=false):CatalogAdmission{
  if(typeof source!=="string"||source.length>2_000_000)invalid("catalog size");
  const input=object(JSON.parse(source),"heroes version");
  plainData(input,131072);
  if(input.version!==3)invalid("catalog version");
  const keys=new Set<string>(),ids=new Set<number>();
  const heroes=list(input.heroes,heroSkillBindings.length).map(value=>{
    const hero=object(value,"profile skills versionKey"),versionKey=text(hero.versionKey);
    const known=byVersion.get(versionKey),bindings=complete.find(row=>row.versionKey===versionKey);
    if(!known||!bindings||keys.has(versionKey)||!same(known,hero))invalid("incomplete or altered version "+versionKey);
    keys.add(versionKey);
    const skills=(hero.skills as SourceSkill[]).map(({key,programs},index)=>{
      const checked=programs.flatMap(p=>recompile(p,known,key));
      if(!checked.length||!same(checked.map(p=>p.executable.id),bindings.skills[index].dslRuleIds))invalid("skill order");
      for(const p of checked){
        if(ids.has(p.executable.id)||!p.capabilities.length||
          p.capabilities.some(id=>!atomicCapabilities.some(a=>a.id===id)))invalid("duplicate or unregistered program");
        ids.add(p.executable.id);
      }
      return {key,reference:known.skills[index].reference,programs:checked};
    });
    if(!same(skills.map(s=>s.key),known.profile.skills))invalid("skill identity");
    return {versionKey,profile:known.profile,skills};
  });
  if(!heroes.length||requireAll&&keys.size!==heroSkillBindings.length)invalid("incomplete catalog");
  const batches=heroes.flatMap(h=>h.skills.flatMap(s=>s.programs.map(p=>p.capabilities)));
  requireCapacity(batches);
  const capabilities=[...new Set(batches.flat())].sort();
  const receipt:CatalogAdmission=freezeData({scope:"installed-identity-pool",heroes,capabilities});
  receipts.add(receipt);
  return receipt;
}

export const installedCatalog=admitCatalog(catalogSource,true);

/** Project a closed installation onto explicitly approved whole versions.
 * Keep the checked program objects and recalculate the capability set. */
export function selectCatalog(parent: CatalogAdmission, rows: readonly (readonly [string, ...string[]])[]): CatalogAdmission {
  if (!receipts.has(parent)) invalid("catalog admission");
  plainData(rows);
  const available = new Map(parent.heroes.map(hero => [hero.versionKey, hero]));
  const heroes = rows.map(([key, ...skills]) => {
    const hero = available.get(key);
    if (!hero || !same(hero.profile.skills, skills)) invalid("unreviewed version or skill list " + key);
    available.delete(key);
    return hero;
  });
  if (!heroes.length) invalid("empty selection");
  const batches = heroes.flatMap(h => h.skills.flatMap(s => s.programs.map(p => p.capabilities)));
  const receipt: CatalogAdmission = freezeData({
    scope: parent.scope, heroes, capabilities: [...new Set(batches.flat())].sort(),
  });
  receipts.add(receipt);
  return receipt;
}
export function admittedKeys(admission:CatalogAdmission):readonly string[]{
  if(!receipts.has(admission))invalid("catalog admission");
  return Object.freeze(admission.heroes.map(row=>row.versionKey));
}
export function admittedProfile(admission:CatalogAdmission,key:string):General{
  if(!receipts.has(admission))invalid("catalog admission");
  return admission.heroes.find(row=>row.versionKey===key)?.profile??invalid("unadmitted version "+key);
}
