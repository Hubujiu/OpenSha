import type { General } from "../engine/cards.ts";
import type { Pack } from "../engine/ruleset/language.ts";
import { readPack } from "../engine/ruleset/pack.ts";
import { admittedKeys, admittedProfile, productionCatalog } from "../engine/skill-dsl/catalog.ts";
import type { CatalogAdmission } from "../engine/skill-dsl/catalog.ts";
import { plainData } from "../engine/skill-dsl/data.ts";
import { heroCatalog } from "./hero-catalog.ts";
import { localRulePack } from "./selected.ts";

// The installed catalog fixes both alias tables. The first 25 historical
// profiles have no public version field. Their rule key is the printed name.
export const poolKeys=admittedKeys(productionCatalog);
const profiles=new Map(poolKeys.map(key=>[key,admittedProfile(productionCatalog,key)]));
const byRule=new Map(heroCatalog.map(row=>[row.general.versionKey??row.general.name,row]));
const byKey=new Map(heroCatalog.map(row=>[row.versionKey,row]));
const pages=new Map<string,string>();
const versions=new Map<string,string>();
for(const key of poolKeys){
  const page=/^msgs-([1-9]\d*)-classic$/.exec(key)?.[1];
  if(!page||versions.has(page)||!byKey.has(key))throw Error("Invalid hero version "+key);
  pages.set(key,page);
  versions.set(page,key);
}
if(byRule.size!==heroCatalog.length||pages.size!==heroCatalog.length)throw Error("Ambiguous identity catalog");
export const stockGenerals=Object.freeze(heroCatalog.filter(row=>!row.general.versionKey).map(row=>row.general));

export function profileFor(key:string):General {
  const general=profiles.get(key);
  if(!general)throw Error("Unknown hero version: "+key);
  return general;
}

export function ruleIdentity(general?:General):string {
  if(!general)return "";
  if(!general.versionKey)return general.name;
  const row=byKey.get(general.versionKey);
  return row ? row.general.versionKey??row.general.name : general.versionKey;
}

// Compare to a closed data schema supplied by the factory. A dense array
// has one own key for each element plus length. Record key order, unlike
// roster order, is immaterial. Never invoke accessors or a toJSON hook.
export function sameData(value:unknown,expected:unknown):boolean {
  if(Object.is(value,expected))return true;
  if(!value||!expected||typeof value!=="object"||typeof expected!=="object")return false;
  const array=Array.isArray(expected),proto=Object.getPrototypeOf(value);
  if(Array.isArray(value)!==array||(array?proto!==Array.prototype:
    proto!==null&&proto!==Object.prototype))return false;
  const keys=Object.keys(expected);
  if(Reflect.ownKeys(value).length!==keys.length+Number(array)||
     array&&(value as unknown[]).length!==(expected as unknown[]).length)return false;
  for(const key of keys){
    const d=Object.getOwnPropertyDescriptor(value,key);
    if(!d?.enumerable||!("value" in d)||!sameData(d.value,(expected as Record<string,unknown>)[key]))return false;
  }
  return true;
}

export function heroVersion(general:General):string|undefined {
  if(!general||typeof general!=="object")return;
  const key=Object.getOwnPropertyDescriptor(general,"versionKey")?.value;
  const name=Object.getOwnPropertyDescriptor(general,"name")?.value;
  const row=key===undefined?byRule.get(name):byKey.get(key);
  if(row&&(sameData(general,row.general)||sameData(general,profiles.get(row.versionKey))))return row.versionKey;
}

export const currentPrefix="identity-pool-3-5-";
const previous="identity-pool-2-5-";

export function poolDefinition(keys:readonly string[]=poolKeys) {
  return definition(currentPrefix,keys);
}

export function catalogDefinition(admission:CatalogAdmission,keys?:readonly string[]) {
  const allowed=admittedKeys(admission);
  return definition(currentPrefix,keys===undefined?allowed:keys,admission);
}

function definition(tag:typeof currentPrefix|typeof previous,keys:readonly string[],admission=productionCatalog) {
  if(!Array.isArray(keys)||keys.length<5||keys.length>profiles.size)
    throw Error("Expected at least five distinct identity versions");
  plainData(keys,profiles.size+1);
  const selected=new Set(keys);
  if(selected.size!==keys.length)throw Error("Expected distinct identity versions");
  const generals=Object.freeze(keys.map(key=>admission===productionCatalog?profileFor(key):admittedProfile(admission,key)));
  const id=tag+keys.map(key=>pages.get(key)).join(".");
  // Required bundles follow admission order even when the candidate order
  // changes. A local setting cannot displace a declared program.
  const packs=poolKeys.filter(key=>selected.has(key)).flatMap(key=>{
    const raw=byKey.get(key)!.identity.rulePack;
    return raw?[JSON.parse(raw) as Pack]:[];
  });
  if(localRulePack!==undefined){
    const local=readPack(localRulePack);
    if(local.rules.some(r=>keys.some(key=>byKey.get(key)!.identity.forbiddenQueries.includes(r.point))))
      throw Error("Unsupported identity modifier");
    packs.push(local);
  }
  const rulePack=packs.length?JSON.stringify({version:1,rules:packs.flatMap(p=>p.rules),labels:packs.flatMap(p=>p.labels)}):undefined;
  return Object.freeze({id,generals,rulePack});
}

const maxLength=Array.from(pages.values()).join(".").length;
export function poolFromId(id:string) {
  if(typeof id!=="string")return;
  const tag=id.startsWith(currentPrefix)?currentPrefix:id.startsWith(previous)?previous:undefined;
  if(!tag)return;
  const suffix=id.slice(tag.length);
  if(!suffix||suffix.length>maxLength)throw Error("Invalid identity pool");
  const keys=suffix.split(".").map(page=>{
    const key=versions.get(page);
    if(!key)throw Error("Invalid identity pool");
    return key;
  });
  const pool=definition(tag,keys);
  if(pool.id!==id)throw Error("Noncanonical identity pool");
  return pool;
}
