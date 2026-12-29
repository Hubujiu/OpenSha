// Offline comparison with the supplied atlas. Read the embedded JSON array
// only. Neither the HTML nor the optional local rule text enters the report.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {extractMaterials} from "./materials.mjs";
import {atlasAliases} from "./data/atlas-aliases.mjs";

const mirrorHash="5667916dab7725747df96f642b0707c1e4e41f4fcb8c25111cea3ff2d541007e";
const generalsHash="82b94ab248af971685ed2e585f7976fc09df1239e1f61ee0f8b88cc468291bdf";
const sha=s=>createHash("sha256").update(s).digest("hex");
const key=(owner,name,version)=>JSON.stringify([owner,name,version]);
const read=f=>readFileSync(f,"utf8").replaceAll("\r\n","\n");

export async function atlas(dir,mirrorFile,sourceFile) {
  const bytes=readFileSync(mirrorFile);
  assert.equal(sha(bytes),mirrorHash,"Unexpected atlas bytes");
  const html=bytes.toString("utf8"),marker="const data=",start=html.indexOf(marker)+marker.length;
  const generals=JSON.parse(html.slice(start,html.indexOf(", colors=",start)));
  const materials=file=>join(dir,"content/skill-materials",file+".json");
  const raw=read(materials("generals"));
  assert.equal(sha(raw),generalsHash,"Unexpected #229 general inventory");
  const owners=new Map(JSON.parse(raw).map((g,i)=>[g.name,{owner:g.id,ownerName:g.name,
    generalLine:i+2,inclusion:g.inclusion,exclusionReasons:g.exclusionReasons}]));

  // Verify the draft files and optional originals before importing the pinned
  // parser or the indexer. Restrict all identity joins to current editions.
  const versions=await extractMaterials(dir,sourceFile);
  const load=name=>import(pathToFileURL(join(dir,"tools/skill-materials",name+".mjs")));
  const {plain}=await load("parse"),{indexFor}=await load("evidence");
  const originals=sourceFile?JSON.parse(read(sourceFile)):{};
  const indexes=new Map(JSON.parse(read(materials("skills"))).map(s=>[s.id,s.index]));
  const current=new Map();
  for(const v of versions)if(!v.historical&&v.owner){
    const k=key(v.ownerName,v.name,v.version);
    assert(!current.has(k),"Ambiguous current skill "+k);
    current.set(k,v);
  }
  const aliases=new Map(atlasAliases.map(([owner,name,version,line])=>[key(owner,name,version),line]));
  assert.equal(aliases.size,atlasAliases.length,"Duplicate atlas alias");
  function compare(raw,v){
    // 窥目 has a literal unknown marker in both inputs, not a usable rule.
    if(v.status==="source-unavailable")return "unavailable";
    const clean=plain(raw.replaceAll("'",""));
    for(const text of new Set([raw,plain(raw),clean])){
      if(sha(text)!==v.ruleFingerprint)continue;
      assert.deepEqual(indexFor(text,v.types),indexes.get(v.id),v.id);
      return "exact";
    }
    if(!Object.hasOwn(originals,v.id))return "identity";
    // Project verified references forward to their shorter display labels.
    // Never infer a page suffix from an atlas label.
    const original=originals[v.id];
    assert.equal(sha(original),v.ruleFingerprint,v.id);
    return original.replace(/“([^”/]+)\/[^”]+”/g,"“$1”")===clean?"display":"different";
  }

  const rows=[],seen=new Set();
  let skills=0,descriptions=0,used=0;
  for(const [i,g] of generals.entries()){
    const owner=owners.get(g.名);
    assert(owner,"Missing #229 owner "+g.名);
    const base={general:i+1,...owner};
    if(!g.技.length)rows.push({...base,kind:"noSkills"});
    for(const [j,t] of g.技.entries()){
      const slot={...base,slot:j+1,skill:++skills,ordinal:t.技能序号??null,name:t.技能名};
      const fields=Object.entries(t).filter(([k,x])=>k.endsWith("技能描述")&&x);
      if(!fields.length)rows.push({...slot,kind:"noDescription"});
      for(const [field,text] of fields){
        const version=field.slice(0,-4),k=key(g.名,t.技能名.split("/")[0],version);
        const row={...slot,kind:"description",number:++descriptions,version};
        const alias=aliases.has(k);
        if(alias)assert(!current.has(k),"Redundant alias "+k);
        const v=alias?versions[aliases.get(k)-1]:current.get(k);
        if(owner.inclusion==="excluded"){
          assert(!v&&owner.exclusionReasons.length,k);
          rows.push({...row,grade:"excluded"});
          continue;
        }
        assert(v&&!v.historical&&v.owner===owner.owner&&v.inclusion===owner.inclusion,k);
        assert(!seen.has(v.id),"Reused material "+v.id);
        seen.add(v.id);
        const grade=compare(text,v);
        if(alias){
          // Only #229's numbered first peak can change a mode label.
          assert(v.version===version||(version==="巅峰"&&v.version==="巅峰1"&&v.page===2420&&v.revision===43324),k);
          const displayOnly=v.line===854||v.line===1460;
          assert.equal(grade,displayOnly?(sourceFile?"display":"identity"):"exact","Alias drift "+k);
          used++;
        }
        rows.push({...row,alias,line:v.line,id:v.id,materialName:v.name,materialVersion:v.version,
          page:v.page,revision:v.revision,grade});
      }
    }
  }
  const {description,noDescription,noSkills}=Object.groupBy(rows,r=>r.kind);
  const grades=Object.fromEntries(Object.entries(Object.groupBy(description,r=>r.grade)).map(([k,xs])=>[k,xs.length]));
  const totals={generals:generals.length,skills,descriptions,matched:seen.size,aliases:used,
    excluded:grades.excluded,noDescription:noDescription.length,noSkills:noSkills.length,grades};
  assert.equal(used,atlasAliases.length);
  assert.deepEqual([generals.length,skills,descriptions,seen.size,used,grades.excluded,noDescription.length,noSkills.length],
    [768,1746,2015,1845,14,170,16,5]);
  return {schema:1,mirrorHash,generalsHash,withOriginals:!!sourceFile,totals,rows};
}

if(import.meta.main){
  const [dir,mirror,output,originals]=process.argv.slice(2);
  assert(output&&process.argv.length<=6,"Usage: node tools/p0/atlas.mjs <draft> <mirror.html> <report.json> [originals.json]");
  assert(output.endsWith(".json")&&[mirror,originals].filter(Boolean).every(s=>resolve(s)!==resolve(output)),
    "Choose a separate JSON report file");
  const report=await atlas(dir,mirror,originals);
  writeFileSync(output,JSON.stringify(report)+"\n");
  console.log(JSON.stringify(report.totals));
}
