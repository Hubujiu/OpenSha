import type { General, Scenario } from "../engine/cards.ts";
import type { Pack } from "../engine/ruleset/language.ts";
import { admittedProfile, productionCatalog } from "../engine/skill-dsl/catalog.ts";
import { heroCatalog } from "./hero-catalog.ts";
import { localRulePack } from "./selected.ts";
import { readPack } from "../engine/ruleset/pack.ts";

/** Ordered, unique version keys are the identity of a draft. All five seats
 * draw from the same list. Old replay spellings exist only at the boundary
 * to the independently generated rule book and the old identity codecs. */
// Edition 0 is the original combined roster. Its wire spelling and
// command stream are permanent, including choices that used to be optional.
const prefix = "identity-pool-3-5-";
const previous = "identity-pool-2-5-";
export function ruleEdition(s:Scenario):0|1 {
  return s.identity&&s.id.startsWith(prefix)?1:0;
}
// The production receipt requires a successful compilation for each
// installed version. Only its immutable profiles can enter this draft.
const profiles = new Map(productionCatalog.heroes.map(({versionKey}) =>
  [versionKey,admittedProfile(productionCatalog,versionKey)]));
const ruleKeys = new Map(heroCatalog.map(({versionKey,general}) =>
  [versionKey, general.versionKey ?? general.name]));
const bundles = new Map(heroCatalog.map(row => [row.versionKey, row.identity.rulePack]));
export const poolKeys: readonly string[] = Object.freeze([...profiles.keys()]);
export function profileFor(key:string):General {
  const general = profiles.get(key);
  if (!general) throw new Error("Unknown hero version: " + key);
  return general;
}

export function ruleIdentity(general?:General):string {
  if (!general) return "";
  const key = general.versionKey;
  return key ? ruleKeys.get(key) ?? key : general.name;
}

export function poolDefinition(keys:readonly string[] = poolKeys) {
  return definition(prefix,keys);
}

function definition(tag:typeof prefix|typeof previous,keys:readonly string[]) {
  if (keys.length < 5 || keys.length > profiles.size || new Set(keys).size !== keys.length) {
    throw new Error("Expected at least five distinct identity versions");
  }
  const generals = keys.map(profileFor);
  const id = tag + keys.map(key=>key.slice(5,-8)).join(".");
  const selected=new Set(keys);
  // Rule precedence is independent of the shuffle order.
  const packs = poolKeys.filter(key=>selected.has(key)).flatMap(key=>{
    const raw = bundles.get(key);
    return raw ? [JSON.parse(raw) as Pack] : [];
  });
  if(localRulePack!==undefined){
    const local=readPack(localRulePack);
    if(local.rules.some(r=>heroCatalog.some(row=>selected.has(row.versionKey)&&row.identity.forbiddenQueries.includes(r.point))))
      throw Error("Unsupported identity modifier");
    packs.push(local);
  }
  const rulePack = packs.length ? JSON.stringify({version:1,
    rules:packs.flatMap(pack=>pack.rules), labels:packs.flatMap(pack=>pack.labels)}) : undefined;
  return {id,generals,rulePack};
}

export function poolFromId(id:string) {
  if(typeof id!=="string")return;
  const tag=id.startsWith(prefix)?prefix:id.startsWith(previous)?previous:undefined;
  if(!tag)return;
  const suffix = id.slice(tag.length);
  if (suffix.length > 12 * profiles.size || !/^[1-9]\d*(\.[1-9]\d*)*$/.test(suffix)) throw new Error("Invalid identity pool");
  const pool = definition(tag,suffix.split(".").map(page=>"msgs-"+page+"-classic"));
  if (pool.id !== id) throw new Error("Noncanonical identity pool");
  return pool;
}

const admitted=new WeakMap<Scenario,ReadonlySet<string>>();
export function inIdentityPool(s:Scenario,key:string) {
  if(!s.identity||s.seats.length!==5)return false;
  if(s.id==="identity-pilot-1-5-"+key)return s.rulePack===bundles.get(key);
  if(!s.id.startsWith(prefix)&&!s.id.startsWith(previous))return false;
  const valid=admitted.get(s);
  if(valid)return valid.has(key);
  const spec=poolFromId(s.id);
  if(!spec||spec.rulePack!==s.rulePack||spec.generals.length!==s.identity.generals.length)return false;
  const canonical=spec.generals.every((h,i)=>h===s.identity!.generals[i]);
  if(!canonical&&!spec.generals.every((h,i)=>JSON.stringify(h)===JSON.stringify(s.identity!.generals[i])))return false;
  const keys=new Set(spec.generals.map(h=>h.versionKey!));
  // Only immutable factory profiles can be cached. A frozen outer object
  // alone does not protect a caller's nested roster.
  if(canonical&&Object.isFrozen(s)&&Object.isFrozen(s.identity)&&Object.isFrozen(s.identity.generals))
    admitted.set(s,keys);
  return keys.has(key);
}
