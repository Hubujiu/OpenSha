// Offline AST reader. This intentionally does not evaluate arbitrary JS,
// copy implementation bodies or guess the meaning of a filter/cost.
import {existsSync,readFileSync,readdirSync,mkdirSync,writeFileSync} from "node:fs";
import {join,resolve,relative} from "node:path";
import {createRequire} from "node:module";
import {inventory} from "./skill-audit.mjs";

// The national mode composes its dictionaries with Object spread.
// Its common entries precede, and may be superseded by, specific packs.
const order=["rest","normal","zhen","shi","bian","quan","yingbian","zifeng","wushuang"];
const shared=["noname/library/skill.js","card/standard.js","card/guozhan.js"];
function modePart(f){
  const suffix=f.replaceAll("\\","/").match(/mode[/-]guozhan[/-]src[/-]skill[/-]character[/-](\w+)\.js/);
  return suffix?.[1];
}

function files(root) {
  const base=join(root,"apps/core");
  if(!existsSync(base)){
    const dir=join(root,"profiles");
    return [...shared.map(f=>join(root,"shared",f.replaceAll("/","-")+".txt")),
      ...readdirSync(dir).sort().filter(f=>f.endsWith(".js.txt")).map(f=>join(dir,f))];
  }
  return [...shared.map(f=>join(base,f)),...["character","character/offline/skill","mode/guozhan/src/skill/character"].flatMap(dir=>{
    const folder=join(base,dir);
    return readdirSync(folder).sort().map(f=>dir==="character"?join(folder,f,"skill.js"):join(folder,f))
      .filter(f=>f.endsWith(".js")&&existsSync(f));
  })];
}

const property=p=>p.computed && p.key?.type!=="Literal"?null:p.key?.name??p.key?.value??null;
const literal=n=>n?.type==="Literal"?n.value:n?.type==="UnaryExpression"&&n.operator==="-"&&
  typeof n.argument?.value==="number"?-n.argument.value:undefined;
const strings=n=>!n?[]:typeof literal(n)==="string"?[literal(n)]:
  n.type==="ArrayExpression"&&n.elements.every(x=>typeof literal(x)==="string")?
    n.elements.map(literal):null;
function fields(obj){
  const map=new Map();
  if(obj?.type==="ObjectExpression")for(const item of obj.properties)map.set(property(item),item.value);
  return map;
}

export function extract(root,parse) {
  const normal=new Map(),defs=new Map(),unknown=[],duplicates=[],overrides=[];
  function scan(node,where,prefix=""){
    for(const [key,value] of fields(node)){
      if(!key){unknown.push(where+" spread");continue}
      const id=prefix+key;
      if(value?.type!=="ObjectExpression"){unknown.push(id);continue}
      const attrs=fields(value),dynamic=[];
      const params={};
      for(const tag of ["group","global","inherit","enable"]){
        if(!attrs.has(tag))continue;
        const xs=strings(attrs.get(tag));
        if(!xs)dynamic.push(tag);
        else params[tag]=xs;
      }
      for(const tag of ["limited","juexingji","zhuSkill","locked","forced","usable","round","priority","firstDo","lastDo"]){
        if(!attrs.has(tag))continue;
        const val=literal(attrs.get(tag));
        if(typeof val==="number"||typeof val==="boolean")params[tag]=val;
        else dynamic.push(tag);
      }
      if(attrs.has(null))dynamic.push("spread");
      const hooks=fields(attrs.get("trigger"));
      if(attrs.has("trigger")){
        params.trigger=[];
        if(!hooks.size)dynamic.push("trigger");
        for(const [who,v] of hooks){
          const points=strings(v);
          if(!who||!points){dynamic.push("trigger."+(who??"?"));continue}
          for(const event of points)params.trigger.push({who,event});
        }
      }
      if(attrs.has("mod")){
        const mods=fields(attrs.get("mod"));
        if(!mods.size || mods.has(null))dynamic.push("mod");
        params.mod=[...mods.keys()].filter(Boolean);
      }
      // Diagnostics only. A passive skill may be an initialization or a
      // grant and have no direct trigger, modifier or enable statement.
      params.special=["init","onremove","hiddenCard","hiddenYami","viewAs","ai","derivation","charlotte","ruleSkill",
        "subSkill","skillBlocker","triggerInvisible","invisible","groupSkill","zhuanhuanji","equipSkill"].filter(k=>attrs.has(k));
      if(defs.has(id)){
        if(modePart(where))overrides.push(id);
        else duplicates.push(id);
      }
      const descriptor={where,params,dynamic};
      if(!modePart(where))normal.set(id,descriptor);
      defs.set(id,descriptor);
      if(attrs.has("subSkill"))scan(attrs.get("subSkill"),where,id+"_");
    }
  }
  const paths=files(root).sort((a,b)=>order.indexOf(modePart(a))-order.indexOf(modePart(b)));
  for(const f of paths){
    const here=relative(root,f).replaceAll("\\","/");
    const ast=parse(readFileSync(f,"utf8"),{sourceType:"module",ecmaVersion:"latest"});
    const obj=ast.body.find(n=>n.type==="ExportDefaultDeclaration")?.declaration;
    const src=obj?.type==="Identifier"?ast.body.flatMap(n=>n.declarations??[]).find(n=>n.id.name===obj.name)?.init:obj;
    if(src?.type!=="ObjectExpression")throw Error(here+" unsupported skill module");
    if(modePart(here)==="index"){
      const names=src.properties.map(p=>p.argument?.name);
      if(names.join(",")!==order.join(","))throw Error(here+" changed module resolution");
      continue;
    }
    if(/card[/-](standard|guozhan)\.js/.test(here))scan(fields(src).get("skill"),here);
    else scan(src,here);
  }
  return {normal,defs,unknown,duplicates,overrides,count:paths.length};
}

export function expand(db,id,national=false) {
  const found=new Map(),missing=new Set(),dynamic=new Set(),ambiguous=new Set(),globals=new Set();
  function paramsOf(name,seen=new Set()){
    if(seen.has(name)){dynamic.add(name+".inherit");return {}}
    seen.add(name);
    const item=(national?db.defs:db.normal).get(name);
    if(!item){missing.add(name);return {}}
    if(db.duplicates.includes(name))ambiguous.add(name);
    for(const key of item.dynamic)dynamic.add(name+"."+key);
    const {params}=item;
    const [parent]=params.inherit??[];
    return parent?{...paramsOf(parent,seen),...params}:params;
  }
  function visit(name,global=false){
    if(found.has(name))return;
    const info=paramsOf(name);
    found.set(name,info);
    if(global)globals.add(name);
    for(const child of info.group??[])visit(child,global);
    for(const child of info.global??[])visit(child,true);
  }
  visit(id);
  return {found,missing,dynamic,ambiguous,globals};
}

export function source(root){
  const acorn=createRequire(new URL("../.nsh/audit-tools/read.cjs",import.meta.url))("acorn");
  const db=extract(root,acorn.parse);
  const {assigned,report}=inventory(root);
  const keys=new Map(),variants=new Map();
  for(const row of assigned)for(const id of row.skills){
    const national=row.pack==="guozhan";
    const key=(national?"guozhan/":"default/")+id;
    if(!variants.has(key))variants.set(key,{id,national,...expand(db,id,national)});
    if(!national||!keys.has(id))keys.set(id,variants.get(key));
  }
  return {report,db,variants,profiles:keys};
}

if(import.meta.main){
  const root=resolve(process.argv[2]??".nsh/reference"),out=resolve(process.argv[3]??".nsh/ci/skill-audit");
  const {report,db,profiles}=source(root);
  const unknown=[],ambiguous=[],dynamic=[],none=[],triggers={},mods={},enabled={},owners={};
  for(const [id,p] of profiles){
    unknown.push(...p.missing);ambiguous.push(...p.ambiguous);dynamic.push(...p.dynamic);
    let covered=false;
    for(const part of p.found.values()){
      for(const {who,event} of part.trigger??[]){covered=true;triggers[event]=(triggers[event]??0)+1;owners[who]=(owners[who]??0)+1;}
      for(const e of part.mod??[]){covered=true;mods[e]=(mods[e]??0)+1;}
      for(const e of part.enable??[]){covered=true;enabled[e]=(enabled[e]??0)+1;}
    }
    if(!covered)none.push(id);
  }
  const info={files:db.count,parsed:db.defs.size,unread:db.unknown,duplicates:db.duplicates,overrides:db.overrides,missing:[...new Set(unknown)],
    ambiguous:[...new Set(ambiguous)],dynamic:[...new Set(dynamic)],none,triggers,mods,enabled,owners};
  mkdirSync(out,{recursive:true});
  writeFileSync(join(out,"interfaces.json"),JSON.stringify(info,null,2)+"\n");
  console.log(report.totals,Object.fromEntries(Object.entries(info).map(([k,v])=>[k,typeof v==="number"?v:Object.keys(v).length])));
}
