import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import ts from "../ability-inventory/node_modules/typescript/lib/typescript.js";

const root=new URL("../../",import.meta.url).href;
export function aliases(heroes){
  const versions=[],labels=[],ids=[];
  for(const [index,h] of heroes.entries()){
    versions.push([h.versionKey,"msgs-"+(80000000+index)+"-classic"]);
    labels.push([h.profile.name,"本名"+index+"号"]);
    for(const s of h.skills){
      if(!s.key.includes("/"))labels.push([s.key,"别技"+labels.length+"号"]);
      for(const p of s.programs)if(!["rule","library"].includes(p.kind)){
        const id=p.executable.id;
        // Stay in the compiler's band, change the ID of every v3 program.
        assert(id>=100000&&id%100000<50000);
        ids.push([id,id+50000]);
      }
    }
  }
  for(const rows of [versions,labels,ids])
    assert.equal(new Set(rows.flat()).size,rows.length*2,"Ambiguous alias");
  return {versions,labels,ids};
}

const escape=text=>text.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
export function substitutions(plan,reverse=false){
  const pairs=rows=>new Map(rows.map(([a,b])=>reverse?[String(b),String(a)]:[String(a),String(b)]));
  const pages=pairs(plan.versions.map(pair=>pair.map(key=>key.slice(5,-8))));
  const strings=pairs([...plan.versions,...plan.labels]);
  const programs=pairs(plan.ids);
  const words=new RegExp([...strings.keys()].sort((a,b)=>b.length-a.length).map(escape).join("|"),"gu");
  const ids=new RegExp("(?<![0-9])(?:"+[...programs.keys()].join("|")+")(?![0-9])","g");
  function apply(text){
    return text.replace(words,k=>strings.get(k)).replace(ids,k=>programs.get(k))
      .replace(/(biligame-msgs:skill:\d+:|curid=)(\d+)/g,(all,pre,n)=>pre+(pages.get(n)??n));
  }
  return {pages,programs,apply};
}

// The test process sees the original executable source. Only literal data
// nodes of catalog inputs, exported tables and closed wire grammars change.
// Do not hook the compiler, engine predicates, validation or user saves.
export function moduleKind(path){
  if(/^content\/(?:compiled\/[^/]+|skill-[^/]+|wu-skill-library|training-[^/]+|hero-catalog|hero-compositions|identity-order|hero-pilot|legacy-events|legacy-stock-pack|bot-policies)\.ts$/.test(path)||
    path==="standard/probes.ts"||path==="engine/generated.ts")return "data";
  if(path==="engine/atomic/effect-schema.ts")return "grammar";
}

export function rewrite(path,source,replace){
  const kind=moduleKind(path);
  if(!kind)return source;
  const sf=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
  assert.equal(sf.parseDiagnostics.length,0,"Invalid data module "+path);
  const edits=[];
  function walk(node){
    if(ts.isFunctionLike(node)||ts.isClassLike(node))return;
    if(ts.isStringLiteralLike(node)){
      const value=replace.apply(node.text);
      if(node.text!==value)edits.push([node.getStart(),node.end,JSON.stringify(value)]);
    }else if(ts.isNumericLiteral(node)){
      const parent=node.parent;
      const table=ts.isPropertyAssignment(parent)&&parent.name.getText(sf).replace(/["']/g,"")==="generalPageId"?
        replace.pages:replace.programs;
      if(table.has(node.text))edits.push([node.getStart(),node.end,table.get(node.text)]);
    }
    ts.forEachChild(node,walk);
  }
  for(const stmt of sf.statements)if(ts.isVariableStatement(stmt)){
    for(const d of stmt.declarationList.declarations)
      if(d.initializer&&(kind==="data"||d.name.getText(sf)==="schemas"))walk(d.initializer);
  }
  for(const [start,end,value] of edits.reverse())source=source.slice(0,start)+value+source.slice(end);
  return source;
}

export function alternateBuild(plan){
  const changed=new Set();
  const replace=substitutions(plan);
  const hooks=registerHooks({
    load(id,context,next){
      const path=id.startsWith(root)?id.slice(root.length):"";
      if(!moduleKind(path))return next(id,context);
      const raw=readFileSync(new URL(id),"utf8"),source=rewrite(path,raw,replace);
      if(raw!==source)changed.add(path);
      return {format:"module-typescript",shortCircuit:true,source};
    },
  });
  return {changed,close:()=>hooks.deregister()};
}
