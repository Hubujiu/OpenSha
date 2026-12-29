// Normalize the reviewed paths against the live runtime. All links are IDs,
// all lists have closed vocabularies, and absent mappings fail the build.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {pack} from "../../standard/pack.ts";
import {contests,ruleTimings,useTimings,ruleQueries,ruleGates} from "../../engine/generated.ts";
import {skills} from "./data/skills.mjs";
import {effectGroups} from "./data/effects.mjs";
import {cardPaths} from "./data/cards.mjs";
import {capabilities} from "./data/capabilities.mjs";
import {language,operations,queries,timings} from "./data/language.mjs";
import {axes} from "./data/axes.mjs";
import {indirect} from "./data/indirect.mjs";
import {shared} from "./data/shared.mjs";
import {modes} from "./data/modes.mjs";
import {branchesA} from "./data/branches-a.mjs";
import {branchesB} from "./data/branches-b.mjs";
import {branchesC} from "./data/branches-c.mjs";
import {branchesD} from "./data/branches-d.mjs";
import {baseDifferences} from "./data/base-differences.mjs";
import {extensionDifferences} from "./data/extension-differences.mjs";
import {materials} from "./materials.mjs";
import {reference} from "./reference.mjs";
import {origins} from "./data/origins.mjs";
import {registry,installedRules,same,unique} from "./registry.mjs";

// Missing optional selectors follow concrete paths of their own. Do not
// invent a new discriminant value (the literal-value denominator is 367).
const omitted=[
  ["afterDamage","首次处理未带 reaction。训练场先记实伤，依条件排入夺锐、止啼，更新梦魇、军略、暴怒与忍并检查放逐。派发伤害后，再检查审时阴、刚烈、遗计、节命和谋曹操伤害票据。仅为持有的基础反应依刚烈、反馈、遗计、奸雄顺序压栈，按逆序逐次恢复。最后还可打开借兵选择。","listen record count signal continue decide","seizure endurance.放逐 bus.open h4b2.offerYin xiaClosing.offerGanglie h4.yiji h4.jieming mouCao.recoverOffer afterDamage.刚烈 afterDamage.反馈 afterDamage.遗计 afterDamage.奸雄 yangBorrow","skills.afterDamage seizure.afterInjury endurance.creditWound zones.trace triggers.dispatch kuai.h4b2Damage xia-closing-pilot.xiaDamage h4-pilot.h4Damage h4b-mou-cao.mouCaoAfter h2-yang-borrow.offerYangBorrow"],
  ["loyalty","未带 choice 是放弃忠勇。先要求最内层杀记录并将其弹出，不转移材料，不发布获得或赠予事件，外层杀记录仍在。","decide expire","-","loyalty-window.resolveLoyalty"],
];
const branches=[...branchesA,...branchesB,...branchesC,...branchesD];
export const definitions = {branches,omitted,skills,effectGroups,cardPaths,capabilities,language,operations,queries,timings,axes,modes,origins,indirect,shared,baseDifferences,extensionDifferences};
const list = s => s==="-" ? [] : s.split(" ");
const distinct = xs => [...new Set(xs)];
const count = (xs,predicate) => xs.filter(predicate).length;
const digest = obj => createHash("sha256").update(JSON.stringify(obj)).digest("hex");
function required(text,where) {
  assert(typeof text==="string" && text.trim().length>0 && !/TODO|待补|待定|未映射|占位/.test(text),"Missing detail "+where);
  return text;
}
function checkKeys(actual,expected,where) {
  assert.equal(distinct(actual).length,actual.length,"Duplicate "+where);
  same(actual,expected,where);
}

function rulesFor(map,installed) {
  const ids=new Map();
  for(const r of map)for(const id of r.rules) {
    assert(!ids.has(id),"Shared DSL rule id "+id);
    ids.set(id,r);
  }
  const used=new Set();
  const rules=installed.map(r=>{
    const {context,id,bindTo}=r;
    if(id===5) {
      assert.equal(bindTo.card?.name,"无中生有","Unexpected standard card rule");
      return {...r,card:"无中生有"};
    }
    const offset=context==="lab+mask+raid" && id>200 ? (id>400?400:200) : 0;
    const skill=ids.get(id-offset);
    assert(skill,"Unmapped installed rule "+id);
    if(offset) {
      assert.equal(bindTo.general?.name,offset===200?"左慈":"张辽·神",String(id));
      assert(r.requireAll.some(g=>g.hasSkill?.name===skill.name),"Missing copy guard "+id);
    } else {
      used.add(id);
      if(r.title)assert(r.title===skill.name||r.title.startsWith(skill.name+"·"),"Rule title "+id);
      if(bindTo.skill)assert.equal(bindTo.skill.name,skill.runtimeKey,"Rule binding "+id);
      if(context.startsWith("msgs-"))assert(skill.owners.includes(context),"Rule owner "+context);
    }
    return {...r,skill:skill.id,...(offset?{copiedFrom:id-offset}:{})};
  });
  same(used,ids.keys(),"Installed DSL rules");
  unique(rules,r=>r.context+"/"+r.id,"Installed rules");
  return rules;
}

// Check the installed event programs against each owner separately. Another
// rule using that bus frame cannot fill in a missing step for this rule.
function checkPrograms(rules,skills,cards,operations) {
  const op=new Map(operations.map(r=>[r.key,r.effects]));
  for(const rule of rules) {
    if(rule.replace!==null)continue; // queries are evaluated synchronously
    const row=rule.skill?skills.find(s=>s.id===rule.skill):cards.find(c=>c.name===rule.card);
    const need=new Set(["bus.open","bus.enter","bus.eval","bus.return","bus.close"]);
    function visit(body) {
      if(body==="skip")return;
      if(body.seq){visit(body.seq.first);visit(body.seq.rest);return;}
      const choice=body.ask??body.branch;
      if(choice) {
        if(body.ask)need.add("bus.answer");
        visit(choice.yes);visit(choice.no);return;
      }
      const {effect}=body.act;
      const key=typeof effect==="string"?effect:Object.keys(effect)[0];
      if(key!=="signal")need.add("bus.output");
      for(const ref of op.get(key))need.add(ref);
    }
    visit(rule.body);
    for(const ref of need)assert(row.effects.includes(ref),"Missing rule path "+rule.context+"/"+rule.id+" "+ref);
  }
}

export function build(scan, data=definitions) {
  const {expected,heroes,grants,suppressions,locked,forbidden}=registry(scan);
  const capIndex=unique(data.capabilities,r=>r[0],"Capability");
  const skillIndex=unique(data.skills,r=>r.id,"Skill");
  same(skillIndex.keys(),expected.keys(),"Skill inventory");
  const kinds=Object.keys(scan.effects), selectors=kinds.flatMap(k=>(scan.effects[k].cases??[]).map(t=>k+"."+t));
  const references=new Set([...kinds,...selectors]);
  const fields=new Set(Object.entries(scan.fields).flatMap(([k,names])=>names.map(n=>k+"."+n)));
  const symbols={};
  const use=(text,allowed,where,optional=false)=>{
    const names=list(required(text,where));
    assert(optional || names.length,"Empty "+where);
    assert.equal(names.length,distinct(names).length,"Duplicate "+where+" "+text);
    for (const name of names)assert(allowed.has(name),"Unknown "+where+" "+name);
    return names;
  };
  const fnKeys=new Set(Object.keys(scan.symbols));
  const locations=(text,where)=>{
    const keys=use(text,fnKeys,where+" source");
    for (const key of keys) symbols[key]=scan.symbols[key];
    return keys;
  };
  const path=(where,sources,effects,caps,detail)=>({
    sources:locations(sources,where), effects:use(effects,references,where+" Effect",true),
    capabilities:use(caps,capIndex,where+" capability"),detail:required(detail,where),
  });
  const rows=[...expected.values()].map(binding=>{
    const {id,name}=binding,r=skillIndex.get(id);
    assert.equal(r.name,name,"Wrong skill title "+id);
    for(const key of ["trigger","guard","cost","target"])required(r[key],id+"."+key);
    assert(r.steps.length,id+" without steps");
    const steps=r.steps.map((parts,i)=>{
      const where=id+"#"+(i+1);
      assert.equal(parts.length,4,where);
      const step=path(where,...parts);
      assert(step.detail.length>=8,"Short step "+where);
      const dormant=step.effects.filter(e=>r.dormant?.includes(e));
      return {index:i+1,...step,...(dormant.length?{dormant}:{})};
    });
    const rules=r.rules??[];
    const route=rules.length?(r.mixed?"hybrid":"dsl"):"native";
    const refs=distinct(steps.flatMap(step=>step.effects));
    same(steps.flatMap(step=>step.dormant??[]),r.dormant??[],id+" dormant paths");
    return {...binding,acquired:!!binding.acquired,route,rules,
      trigger:r.trigger,guard:r.guard,cost:r.cost,target:r.target,
      read:use(r.read,fields,id+" read",true),write:use(r.write,fields,id+" write",true),
      capabilities:distinct(steps.flatMap(step=>step.capabilities)),effects:refs,steps};
  });
  for(const pool of ["base","extension"]){
    for(const [id,source,detail] of data[pool+"Differences"]){
      const item=rows.find(s=>s.id===id);
      assert(item && item.pool===pool && !item.boundary,"Invalid boundary "+id);
      item.boundary={sources:locations(source,id+" boundary"),detail:required(detail,id+" boundary")};
    }
  }
  for (const g of grants)locations(g.sources.join(" "),g.via);
  for (const s of suppressions)assert(expected.has(s.from)&&expected.has(s.to),"Unknown suppression");
  const runtime=new Set(rows.map(s=>s.runtimeKey));
  for (const c of scan.checks)for (const k of c.keys)assert(runtime.has(k),"Unknown loadout check "+k);
  const origins=data.origins.map(([skill,step,sourceId,branchId,source,detail])=>{
    assert(skillIndex.get(skill)?.steps[step-1] && Number.isInteger(step),"Invalid event step "+skill+" "+step);
    assert.equal(sourceId==="-",branchId==="-","Incomplete event "+skill);
    assert(["printed","-","derived"].includes(sourceId) || grants.some(g=>g.to===skill && g.from.endsWith("/"+sourceId)),
      "Invalid event origin "+skill+" "+sourceId);
    if(sourceId==="derived")assert(expected.get(skill).acquired,"Invalid derived event "+skill);
    return {skill,step,sourceId,branchId,sources:locations(source,skill+" event"),detail:required(detail,skill+" event")};
  });
  same(origins.map(r=>r.skill),rows.filter(r=>r.pool==="extension"||r.pool==="isolated").map(r=>r.id),"Versioned events");
  const isolatedOrigins=count(origins,r=>expected.get(r.skill).pool==="isolated");
  const publicOrigins=distinct(origins.filter(r=>r.sourceId!=="-").map(r=>[r.skill,r.sourceId,r.branchId].join("/")));
  const rules=rulesFor(rows,installedRules());
  const cases=distinct(rows.flatMap(r=>r.effects)).filter(k=>k.includes("."));
  same(cases,selectors,"Effect selectors without skill paths");
  const selectorAxes=Object.values(scan.effects).flatMap(r=>Object.keys(r.axes).map(key=>r.kind+"."+key));
  checkKeys(data.axes.map(r=>r[0]),selectorAxes,"Additional literal fields");
  const extra=data.axes.map(([key,values,source,detail])=>{
    const [kind,field]=key.split(".");
    checkKeys(list(values),scan.effects[kind].axes[field],key);
    return {kind,field,values:list(values),sources:locations(source,key),detail:required(detail,key)};
  });
  const entries=Object.entries(data.effectGroups).flatMap(([group,all])=>all.map(r=>[group,...r]));
  checkKeys(entries.map(r=>r[1]),kinds,"Effect kinds");
  same(data.effectGroups["比赛模式"].map(r=>r[0]),scan.language.ContestEffect,"ContestEffect");
  // Some continuations fall through after preceding arms return, or receive
  // the selector as a separate parameter. Some comparisons merely score a
  // menu. Bind the reviewed body in the function actually called by dispatch.
  const bodySites=unique([...data.indirect,...data.shared],r=>r[0],"Branch body");
  const compares=ref=>{
    const [kind,value]=ref.split(".");
    return scan.effects[kind]?.selectorSites?.[value]?.some(s=>s.role==="handler");
  };
  checkKeys(data.indirect.map(r=>r[0]),selectors.filter(ref=>!compares(ref)),"Indirect branches");
  for(const [ref] of data.shared)assert(references.has(ref)&&compares(ref),"Missing comparison for "+ref);
  function bodySite(ref,dispatch) {
    const [,symbol,from,through,detail]=bodySites.get(ref);
    const {file,line,end}=scan.symbols[locations(symbol,ref)[0]];
    assert(dispatch.calls.some(c=>c.file===file&&c.line===line&&c.end===end),"Wrong dispatch target for "+ref);
    const body=scan.lines.get(file).slice(line-1,end);
    const locate=snippet=>{
      const hits=body.flatMap((s,i)=>s.includes(snippet)?[i+line]:[]);
      assert.equal(hits.length,1,"Non-unique or missing body anchor for "+ref+" "+snippet);
      return hits[0];
    };
    const first=locate(from),last=locate(through);
    assert(first<=last,"Reversed body anchors for "+ref);
    return {role:"body",symbol,file,line:first,end:last,detail:required(detail,ref)};
  }
  const branchIndex=unique(data.branches,r=>r[0],"Branch execution");
  same(branchIndex.keys(),selectors,"Branch inventory");
  const optional=kinds.filter(k=>{
    const {shapes,field}=scan.effects[k];
    return field&&shapes.some(s=>Object.hasOwn(s.fields,field.split(".")[0]+"?"));
  });
  const absentIndex=unique(data.omitted,r=>r[0],"Omitted selector");
  same(absentIndex.keys(),optional,"Omitted selectors");
  const effects=entries.map(([group,kind,caps,links,detail])=>{
    const {dispatch,producers,shapes,field,cases}=scan.effects[kind];
    assert(dispatch && producers.length && shapes.length,"Incomplete dispatch or producer for "+kind);
    for (const [i,shape] of shapes.entries()) {
      assert(shape.sites.length,"Missing typed constructor for "+kind+" shape "+(i+1));
      for(const site of shape.sites) {
        assert(site.role==="direct"||site.role==="factory"&&site.factory,"Invalid shape site "+kind);
      }
    }
    const branches=(cases??[]).map(value=>{
      const sites=[...scan.effects[kind].selectorSites[value]],ref=kind+"."+value;
      if (bodySites.has(ref))sites.push(bodySite(ref,dispatch));
      for(const role of ["type","producer"])assert(sites.some(s=>s.role===role),"Missing "+role+" for "+ref);
      const row=branchIndex.get(ref);
      assert.equal(row.length,5,ref);
      const [,detail,caps,next,code]=row;
      const sources=locations(code,ref);
      assert(sources.some(k=>sites.some(s=>{
        const f=symbols[k];
        return (s.role==="handler"||s.role==="body")&&s.file===f.file&&f.line<=s.line&&s.line<=f.end;
      })),"Cited function does not handle "+ref);
      const shapeIds=shapes.flatMap((s,i)=>s.selectors.includes(value)?[i+1]:[]);
      assert(shapeIds.length,"Missing parameter shape for "+ref);
      return {value,ref,shapeIds,sites,sources,detail:required(detail,ref),
        capabilities:use(caps,capIndex,ref+" capability"),continuations:use(next,references,ref+" successor",true)};
    });
    // Preserve kind-level observation, including transitive shared paths.
    // A branch lookup below uses only the explicit branch edges.
    let omitted;
    if(absentIndex.has(kind)){
      const [,label,abilities,successors,source]=absentIndex.get(kind);
      const shapeIds=shapes.flatMap((s,i)=>Object.hasOwn(s.fields,field.split(".")[0]+"?")?[i+1]:[]);
      omitted={shapeIds,detail:required(label,kind),capabilities:use(abilities,capIndex,kind),
        continuations:use(successors,references,kind+" successor",true),sources:locations(source,kind)};
    }
    const paths=omitted?[...branches,omitted]:branches;
    const capabilities=distinct([...use(caps,capIndex,kind),...paths.flatMap(b=>b.capabilities)]);
    const continuations=distinct([...use(links,new Set(kinds),kind+" continuation",true),
      ...paths.flatMap(b=>b.continuations.map(ref=>ref.split(".")[0]))]);
    return {kind,group,capabilities,continuations,...(omitted?{omitted}:{}),
      detail:required(detail,kind),dispatch,producers,shapes,field:field??null,branches,axes:extra.filter(r=>r.kind===kind)};
  });
  const cards=data.cardPaths.flatMap(([names,behaviour,...parts])=>
    (names==="-"?[null]:list(names)).map(name=>{
      const ids=pack.flatMap((c,i)=>c.name===name?[i]:[]);
      for(const id of ids)assert.equal(pack[id].effect.kind,behaviour,"Behaviour mismatch "+name);
      return {name,behaviour,ids,...path(name??behaviour,...parts)};
    }));
  checkKeys(cards.flatMap(r=>r.name?[r.name]:[]),pack.map(c=>c.name),"Card names");
  same(cards.map(c=>c.behaviour),scan.language.Behaviour,"Card behaviours");
  checkKeys(cards.flatMap(c=>c.ids),pack.map((_,i)=>i),"Physical cards");
  const plans=unique(contests,p=>p.key,"Contest plan");
  const modes=data.modes.map(([name,keys,...parts])=>({name,plans:use(keys,plans,name+" plan"),...path(name,...parts)}));
  unique(modes,m=>m.name,"Mode mechanic");
  same(modes.flatMap(m=>m.effects).filter(k=>scan.language.ContestEffect.includes(k)),scan.language.ContestEffect,"Contest paths");
  const language={};
  same([...Object.keys(data.language),"Operation","Behaviour","ContestEffect"],Object.keys(scan.language),"Wire categories");
  for (const [family,group] of Object.entries(data.language)){
    language[family]=group.flatMap(([keys,source,caps,detail])=>list(keys).map(key=>({
      key,sources:locations(source,key),capabilities:use(caps,capIndex,family+"."+key),detail:required(detail,key),
    })));
    checkKeys(language[family].map(r=>r.key),scan.language[family],family);
  }
  language.Operation=data.operations.map(([key,ef,caps,detail])=>({key,...path(key,"triggers.primitive",ef,caps,detail)}));
  checkKeys(language.Operation.map(r=>r.key),scan.language.Operation,"Operation");
  checkPrograms(rules,rows,cards,language.Operation);
  const timings=data.timings.flatMap(([keys,source,detail])=>list(keys).map(key=>({
    key,useIndex:useTimings.includes(key)?useTimings.indexOf(key):null,
    sources:locations(source,key),detail:required(detail,key),
  })));
  checkKeys(timings.map(r=>r.key),ruleTimings,"Timings");
  const queries=data.queries.map(([key,source,caps,initial,bounds,detail])=>({
    key,gate:ruleGates.includes(key),sources:locations(source,key),capabilities:use(caps,capIndex,key),
    initial:required(initial,key),bounds:required(bounds,key),detail:required(detail,key),
  }));
  checkKeys(queries.map(r=>r.key),ruleQueries,"Queries");
  const dsl=new Set(["Rule.point","Rule.requireAll",...ruleQueries,
    ...Object.entries(language).flatMap(([family,values])=>values.map(r=>family+"."+r.key))]);
  const capabilities=data.capabilities.map(([id,meaning,via,boundary])=>({
    id,meaning:required(meaning,id),dsl:use(via||"-",dsl,id+" DSL",true),boundary:required(boundary,id),
  }));
  // Only explicit references create an edge. An Effect's capabilities and
  // secondary effects are conditional and must not leak into every caller.
  const steps=rows.flatMap(s=>s.steps.map(step=>({skill:s.id,...step})));
  const allBranches=effects.flatMap(e=>e.branches);
  const byEffect=Object.fromEntries([...references].map(key=>{
    const matches=e=>e===key||e.startsWith(key+".");
    const linked=steps.filter(r=>r.effects.some(matches)).map(r=>({
      skill:r.skill,step:r.index,refs:r.effects.filter(matches),
      ...(r.dormant?.some(matches)?{dormant:true}:{}),
    }));
    return [key,{steps:linked,cards:cards.filter(r=>r.effects.some(matches)).map(r=>r.name??"Behaviour.draw"),
      modes:modes.filter(r=>r.effects.some(matches)).map(r=>r.name),
      operations:language.Operation.filter(r=>r.effects.some(matches)).map(r=>r.key),
      continuedByOmission:effects.filter(e=>e.omitted?.continuations.some(matches)).map(e=>e.kind),
      continuedByBranch:allBranches.filter(b=>b.continuations.some(matches)).map(b=>b.ref),
      continuedFrom:effects.filter(r=>r.continuations.includes(key)).map(r=>r.kind)}];
  }));
  const byCapability=Object.fromEntries(capabilities.map(({id})=>{
    const has=r=>r.capabilities.includes(id);
    const uses={steps:steps.filter(has).map(r=>({skill:r.skill,step:r.index})),
      effects:effects.filter(has).map(r=>r.kind),branches:allBranches.filter(has).map(b=>b.ref),
      omitted:effects.filter(e=>e.omitted&&has(e.omitted)).map(e=>e.kind),
      cards:cards.filter(has).map(r=>r.name??"Behaviour.draw"),
      modes:modes.filter(has).map(r=>r.name),queries:queries.filter(has).map(r=>r.key),
      language:Object.entries(language).flatMap(([group,records])=>records.filter(has).map(r=>group+"."+r.key))};
    assert(Object.values(uses).some(v=>v.length),"Unused capability "+id);
    return [id,uses];
  }));
  const product=r=>r.pool==="base"||r.pool==="extension";
  const productSkills=rows.filter(product);
  const shapes=effects.flatMap(e=>e.shapes);
  const totals={productVersions:count(heroes,product),base:count(heroes,h=>h.pool==="base"),
    extension:count(heroes,h=>h.pool==="extension"),productPrinted:count(productSkills,r=>!r.acquired),
    productAcquired:count(productSkills,r=>r.acquired),productSkills:productSkills.length,
    productSteps:productSkills.reduce((n,r)=>n+r.steps.length,0),skills:rows.length,steps:steps.length,
    grants:grants.length,capabilities:capabilities.length,effects:kinds.length,
    shapes:shapes.length,directShapes:count(shapes,s=>s.sites.some(x=>x.role==="direct")),
    factoryShapes:count(shapes,s=>s.sites.some(x=>x.role==="factory")),
    scheduler:count(effects,e=>e.dispatch.fn==="advance"),resolver:count(effects,e=>e.dispatch.fn==="resolveEffect"),
    cases:cases.length,omitted:optional.length,branchEdges:allBranches.reduce((n,b)=>n+b.continuations.length,0),
    indirect:data.indirect.length,shared:data.shared.length,axes:extra.length,origins:origins.length,
    isolatedOrigins,publicOrigins:publicOrigins.length,silentOrigins:count(origins,r=>r.sourceId==="-"),
    cards:pack.length,faces:distinct(pack.map(c=>c.name)).length,
    modes:modes.length,plans:plans.size,queries:queries.length,timings:timings.length};
  const map={schema:1,totals,sourceHash:digest(scan.source),source:scan.source,symbols,
    heroes,skills:rows,origins,grants,suppressions,locked,forbidden,checks:scan.checks,
    effects,capabilities,cards,pack,modes,plans:contests,rules,language,timings,queries,byEffect,byCapability};
  map.reference=reference(map);
  map.materials=materials(map);
  return map;
}
