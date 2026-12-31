import { productionCatalog, catalogDefinition, currentPrefix, releasePrefix, poolDefinition, poolFromId, releasedPoolFromId, sameData, stockGenerals } from "../content/identity-profiles.ts";
import { catalogHero, heroCatalog, heroLegacyId } from "../content/hero-catalog.ts";
import { heroComposition, heroCompositions } from "../content/hero-compositions.ts";
import { localRulePack } from "../content/selected.ts";
import type { General, Role, Scenario } from "../engine/cards.ts";
import { loadPack, sealScenario } from "../engine/ruleset/pack.ts";
import type { CatalogAdmission } from "../engine/skill-dsl/catalog.ts";
import { rule } from "../engine/vm.ts";
import { pack } from "./pack.ts";

export { heroVersion, stockGenerals as generals } from "../content/identity-profiles.ts";

type Layout = {
  id:string;
  count:number;
  generals:readonly General[];
  rulePack?:string;
  custom?:boolean;
  forbidden?:readonly string[];
  doubleSpy?:boolean;
  pilot?:string;
  pool?:boolean;
};

// Exactly one record per old wire ID. The base versions legitimately name
// the same five layouts. They never compete to be the last entry in a Map.
const archives=new Map<string,Layout>();
function register(row:Layout){
  if(archives.has(row.id)||poolFromId(row.id)||!row.id.startsWith("identity-"))
    throw Error("Duplicate identity layout: "+row.id);
  archives.set(row.id,row);
}
const stockId=(n:number,double:boolean)=>"identity-1-"+n+"-"+(double?2:1);
for(const count of [4,5,6,7,8]){
  register({id:stockId(count,false),count,generals:stockGenerals,custom:true});
}
register({id:stockId(8,true),count:8,generals:stockGenerals,custom:true,doubleSpy:true});
for(const row of heroCatalog){
  const policy=row.identity;
  for(const count of policy.counts){
    const id=heroLegacyId(row,count);
    if(!row.general.versionKey){
      if(id!==stockId(count,false)||!archives.has(id)||!policy.customRules||policy.rulePack!==undefined||
        policy.forbiddenQueries.length)throw Error("Conflicting stock identity policy");
      continue;
    }
    if(policy.maxQualified!==1||row.general.versionKey!==row.versionKey||policy.customRules&&policy.rulePack!==undefined)
      throw Error("Conflicting pilot identity policy");
    register({id,count,pilot:row.versionKey,generals:[...stockGenerals,row.general],
      rulePack:policy.rulePack,custom:policy.customRules,forbidden:policy.forbiddenQueries});
  }
}
for(const group of heroCompositions){
  const members=group.versions.map(catalogHero);
  if(members.length<group.seats||new Set(group.versions).size!==members.length||
    members.some(h=>!h.identity.counts.includes(group.seats)||h.identity.rulePack!==undefined))
    throw Error("Invalid identity composition");
  register({id:group.scenarioId,count:group.seats,generals:members.map(h=>h.general),
    forbidden:members.flatMap(h=>h.identity.forbiddenQueries),rulePack:group.rulePack});
}

// Only this constructor can cache a receipt. Copies are compared against
// a new canonical build and never keep an authorization across mutations.
type Receipt={index:number;edition:0|1;allowed:ReadonlySet<string>};
const issued=new WeakMap<Scenario,Receipt>();
function build(layout:Layout,override?:string):Scenario{
  const {id,count,generals,doubleSpy,custom}=layout;
  if(!Number.isInteger(count)||count<4||count>8||doubleSpy&&count!==8)throw Error("Unsupported identity layout");
  if(!custom&&override!==undefined&&override!==layout.rulePack)
    throw Error("Unsupported identity content configuration");
  const source=custom?override:layout.rulePack;
  if(source!==undefined){
    const book=loadPack(true,source);
    if(book.rules.some(r=>layout.forbidden?.includes(r.point)))throw Error("Unsupported identity modifier");
  }
  const roles:Role[]=["主公","忠臣","内奸"];
  if(rule("loyalCount",count)===2)roles.push("忠臣");
  if(doubleSpy)roles.push("内奸");
  while(roles.length<count)roles.push("反贼");
  const reviewed=id.startsWith(releasePrefix);
  const scenario=sealScenario({id,seats:roles.map((_,team)=>({team,maxHp:4})),
    cards:pack,initialHand:4,drawCount:2,attackLimit:1,baseRange:1,
    identity:{roles,generals,...(reviewed?{reviewed:true as const}:{})},...(source===undefined?{}:{rulePack:source})});
  // The older pilot-only callbacks require their exact five-seat baseline.
  // Historical stock and explicitly named compositions did not grant them.
  const allowed=layout.pool?generals.map(h=>h.versionKey!):
    count===5&&layout.pilot&&source===layout.rulePack?[layout.pilot]:[];
  issued.set(scenario,{index:doubleSpy?5:count-4,edition:reviewed||id.startsWith(currentPrefix)?1:0,allowed:new Set(allowed)});
  return scenario;
}

function poolLayout(spec:ReturnType<typeof poolDefinition>):Layout{
  return {...spec,count:5,pool:true};
}

function archive(id:string):Layout{
  const layout=archives.get(id);
  if(!layout)throw Error("Unsupported identity layout");
  return layout;
}

/** Historical 25-version layouts and experiments with custom rules. */
export function identity(count=5,doubleSpy=false,rulePack?:string):Scenario{
  if(!Number.isInteger(count)||typeof doubleSpy!=="boolean")throw Error("Unsupported identity layout");
  return build(archive(stockId(count,doubleSpy)),rulePack);
}

/** New games are always checked against the reviewed skill catalog. */
export function unifiedIdentity(keys?:readonly string[]):Scenario{
  return admittedIdentity(productionCatalog,keys);
}

export function releasedScenarioById(id:string):Scenario|undefined{
  const spec=releasedPoolFromId(id);
  return spec?build(poolLayout(spec)):undefined;
}

/** Replay witnesses and isolated experiments use the historical installation. */
export function installedIdentity(keys?:readonly string[]):Scenario{
  return build(poolLayout(poolDefinition(keys)));
}

export function admittedIdentity(admission:CatalogAdmission,keys?:readonly string[]):Scenario{
  return build(poolLayout(catalogDefinition(admission,keys)));
}

export function heroIdentity(versionKey:string,rulePack?:string,count=5):Scenario{
  const layout=archive(heroLegacyId(catalogHero(versionKey),count));
  // Opening a fixed layout never grants a custom-pack input. Its decoder
  // can still compare the exact bytes already stored in a saved table.
  if(!layout.custom&&rulePack!==undefined)throw Error("Unsupported identity content configuration");
  return build(layout,rulePack);
}

export function heroPoolIdentity(contractKey:string):Scenario{
  return build(archive(heroComposition(contractKey).scenarioId));
}

function definition(id:string):Layout|undefined{
  const spec=poolFromId(id);
  return spec?poolLayout(spec):archives.get(id);
}

export function heroScenarioById(id:string,rulePack?:string):Scenario|undefined{
  const layout=definition(id);
  if(!layout)return;
  const source=rulePack===undefined&&layout.custom?localRulePack:rulePack;
  return build(layout,source);
}

/** The offline summary accepts built-in layouts only. Old tables have
 * always been reconstructed without an optional local override. */
export function installedReplayLayout(id:string):Scenario|undefined{
  const legacy=archives.get(id);
  if(legacy)return build(legacy);
  if(localRulePack===undefined)return heroScenarioById(id);
}

/** Only stock layouts and their single-hero extensions had the original
 * stock dictionary. Combined pools and named compositions never did. */
export function stockUpgradeLayout(id:string):Scenario|undefined{
  const spec=archives.get(id);
  if(spec&&spec.rulePack===undefined&&(spec.pilot||spec.generals===stockGenerals))return build(spec);
}

export function isHeroScenarioId(id:string){
  try{return !!definition(id)}catch{return false}
}

/** Reconstruct the complete authorized table. This also protects the live
 * match if a caller later edits a structurally equivalent input object. */
export function canonicalIdentity(s:Scenario):Scenario|undefined{
  if(issued.has(s))return s;
  const id=Object.getOwnPropertyDescriptor(s,"id")?.value;
  if(typeof id!=="string")throw Error("Invalid scenario ID");
  if(!id.startsWith("identity-"))return;
  const layout=definition(id);
  if(!layout)throw Error("Unregistered identity layout");
  const exact=build(layout,Object.getOwnPropertyDescriptor(s,"rulePack")?.value);
  // Older callers set the optional field to undefined explicitly.
  const shape=exact.rulePack===undefined&&Object.hasOwn(s,"rulePack")?{...exact,rulePack:undefined}:exact;
  if(!sameData(s,shape))throw Error("Invalid identity layout");
  return exact;
}

function receipt(s:Scenario){
  const cached=issued.get(s);
  if(cached)return cached;
  try{
    const exact=canonicalIdentity(s);
    return exact?issued.get(exact):undefined;
  }catch{return}
}

export const identityLayoutIndex=(s:Scenario)=>receipt(s)?.index??-1;
export const ruleEdition=(s:Scenario):0|1=>receipt(s)?.edition??0;
export const inIdentityPool=(s:Scenario,key:string)=>receipt(s)?.allowed.has(key)??false;
