import { roster } from "../generated.ts";
import { loadPack, readPack } from "../ruleset/pack.ts";
import type { Guard, Program, Rule } from "../ruleset/language.ts";

/** Independently reviewed initial portable skills for this scenario. */
export type SkillManifest = { versionKey:string; skillIds:readonly string[] };
export type SkillBundle = { versionKey:string; rulePack:string };

function fail(reason:string):never {
  throw new Error("Invalid hero skill bundle · "+reason);
}

/** The delimiter cannot occur in either ID. No display-name fallback. */
export function skillKey(versionKey:string,skillId:string):string {
  if(typeof versionKey!=="string" || !/^msgs-[1-9][0-9]*-[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(versionKey) ||
     typeof skillId!=="string" || !/^[A-Za-z0-9_-]+$/.test(skillId))
    fail("invalid ID "+versionKey+"/"+skillId);
  const key=versionKey+"/"+skillId;
  if(key.length>80)fail("subscription too long "+key);
  return key;
}

// Inspect only validated DSL nodes. Follow both arms, even if one is
// unreachable in a trial. Shared signal channels are outside this subset.
function checkReferences(rules:readonly Rule[],keys:readonly string[],identity:boolean,sources:Map<number,string>) {
  const marks=new Set<number>(),references=new Set<number>();
  function guard(g:Guard) {
    if(g==="plainTurn")return;
    if("hasSkill" in g && (identity || !keys.includes(g.hasSkill.name)))fail("unsupported skill guard "+g.hasSkill.name);
    if("marked" in g)references.add(g.marked.n);
    if("unmarked" in g)references.add(g.unmarked.n);
  }
  function visit(p:Program):boolean {
    if(p==="skip")return false;
    if("act" in p){
      const e=p.act.effect;
      if(e==="announce")return false;
      if("signal" in e)fail("unsupported signal "+e.signal.name);
      if("mark" in e){marks.add(e.mark.n);return false;}
      return true;
    }
    if("branch" in p)guard(p.branch.test);
    const fork="seq" in p ? [p.seq.first,p.seq.rest] :
      "branch" in p ? [p.branch.yes,p.branch.no] : [p.ask.yes,p.ask.no];
    return fork.map(visit).some(Boolean);
  }
  const implemented=new Set<string>();
  for(const r of rules){
    const b=r.bindTo;
    if(typeof b!=="object" || !("skill" in b) || !keys.includes(b.skill.name))
      fail("unbound rule "+r.id);
    sources.set(r.id,b.skill.name);
    if(r.point.startsWith("signal/"))fail("unsupported listener "+r.id);
    r.requireAll.forEach(guard);
    if(visit(r.body) || r.replace)implemented.add(b.skill.name);
  }
  for(const id of references)if(!marks.has(id))fail("missing marker "+id);
  for(const key of keys)if(!implemented.has(key))fail("missing effect "+key);
}

type Registry = { get(key:string):{versionKey:string;legacyName?:string}|undefined };

/** Compile selected modules only. Validate the combined budget and base
 * collisions here, but leave installation of basePack to checkScenario. */
function compile(manifest:readonly SkillManifest[],modules:readonly SkillBundle[],registry?:Registry) {
  const aliases=new Set<string>();
  const sources=new Map<number,string>();
  const subscriptions=new Map<string,readonly string[]>();
  for(const {versionKey,skillIds} of manifest){
    if(subscriptions.has(versionKey))fail("duplicate version "+versionKey);
    if(!Array.isArray(skillIds) || !skillIds.length || skillIds.length>128 ||
       new Set(skillIds).size!==skillIds.length)fail("invalid skill list "+versionKey);
    subscriptions.set(versionKey,Object.freeze(skillIds.map(id=>skillKey(versionKey,id)).sort()));
  }
  function portable(versionKey:string):readonly string[] {
    return subscriptions.get(versionKey)??fail("unknown version "+versionKey);
  }
  const seen=new Set<string>();
  const packs=modules.map(({versionKey,rulePack})=>{
    const keys=portable(versionKey);
    if(seen.has(versionKey))fail("duplicate module "+versionKey);
    seen.add(versionKey);
    const pack=readPack(rulePack);
    checkReferences(pack.rules,keys,!!registry,sources);
    // The identity kernel and Lean derive skills from Roster, never from
    // portable. Resolve only a reviewed, one-to-one E1 legacy binding.
    const row=registry?.get(versionKey),name=row?.legacyName;
    if(registry){
      if(row?.versionKey!==versionKey || !name || aliases.has(name) || !roster.some(h=>h.name===name))
        fail("missing or ambiguous identity binding "+versionKey);
      aliases.add(name);
    }
    const rules=name?pack.rules.map(r=>({...r,bindTo:{general:{name}}})):pack.rules;
    return {rules,labels:pack.labels};
  });
  for(const key of subscriptions.keys())if(!seen.has(key))fail("missing module "+key);
  const rulePack=JSON.stringify(readPack(JSON.stringify({version:1,
    rules:packs.flatMap(p=>p.rules),labels:packs.flatMap(p=>p.labels)})));
  loadPack(true,rulePack);
  return Object.freeze({rulePack,portable,source:(id:number)=>sources.get(id)});
}

/** Face-up custom tables with no native loadout. */
export function compileSkillBundles(manifest:readonly SkillManifest[],modules:readonly SkillBundle[]) {
  return compile(manifest,modules);
}

/** Identity only. No additional portable skills are installed on a General. */
export function identitySkillBundles(registry:Registry,manifest:readonly SkillManifest[],modules:readonly SkillBundle[]) {
  if(!registry)fail("missing identity registry");
  const {rulePack,source}=compile(manifest,modules,registry);
  return Object.freeze({rulePack,source});
}
