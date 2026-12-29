// NSH emits one testcase per executed test. Reuse the repository's local ID
// audit, then match exact versioned keys. In particular sk-264 != sk-2649.
import assert from "node:assert/strict";
import {cases} from "../skill-audit.mjs";

const decode = value => value.replaceAll("&quot;",'"').replaceAll("&apos;","'")
  .replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&");
const normalize = title => decode(title.replaceAll("\\","/"));

function suite(xml) {
  assert(!/<(failure|error|skipped)\b/.test(xml),"Expected a passing suite");
  const tests=Array.from(xml.matchAll(/<testcase classname="([^"]+)" name="([^"]+)"/g),m=>
    ({file:m[1],name:m[2]}));
  const reported=xml.match(/<testsuites\b[^>]*\btests="(\d+)"/);
  assert(reported && tests.length===Number(reported[1]) && xml.trimEnd().endsWith("</testsuites>"),"Incomplete NSH JUnit suite");
  return tests;
}

export function titles(xml) {
  return suite(xml).map(t=>normalize(t.file+" / "+t.name)).sort();
}

export function evidence(xml,skills) {
  const local=cases(xml,false);
  const tests=suite(xml);
  const qualified=skills.filter(s=>s.id.includes("/"));
  const bySkill={};
  for(const {id,name} of skills){
    let hits=local.get(id);
    if(!hits) {
      const [version,token]=id.split("/");
      assert(version && token,"Missing local evidence "+id);
      const multiple=qualified.some(s=>s.id!==id&&s.id.endsWith("/"+token));
      hits=tests.filter(t=>{
        const tokens=t.name.match(/(?<![a-zA-Z0-9_])sk-\d+(?![a-zA-Z0-9_])/g)??[];
        if(!tokens.includes(token))return false;
        const versions=t.name.match(/msgs-\d+-[a-z][a-z0-9]*(?![a-z0-9])/g)??[];
        if(!versions.length)return !multiple;
        if(!versions.every(v=>v===version))return false;
        return true;
      }).map(t=>t.file+" / "+t.name);
    }
    assert(hits.length,"No directed passing test for "+id+" ("+name+")");
    bySkill[id]=hits.map(normalize);
  }
  return {tests:tests.length,matchedSkills:Object.keys(bySkill).length,bySkill};
}
