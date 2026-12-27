// Materialize only the pinned integration engine. No checkout or registry edits.
import {execFileSync} from "node:child_process";
import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const pin="bfd17db8bbb690a67ce3bd1650f2a180cdc7f477";
const dir=".nsh/h112-i/",dest=dir+"engine/abilities/";
mkdirSync(dir,{recursive:true});
const input=execFileSync("git",["archive",pin,"engine","standard"],{maxBuffer:32*1024*1024});
execFileSync("tar",["-xf","-","-C",dir],{input});
for(const tag of ["a","b","c"])copyFileSync("engine/abilities/h112"+tag+".ts",dest+"h112"+tag+".ts");
copyFileSync("tools/h112/pilot.mjs",dest+"pilot.mjs");
const keys=Object.fromEntries(["2977","3403","3412"].map(id=>{
  const row=JSON.parse(readFileSync("docs/tasks/hero-bundles/deliveries/msgs-"+id+".json","utf8"));
  return [row.versionKey,row.skills.map(s=>s.skillId)];
}));
const original="const keys:Record<string,string[]>="+JSON.stringify(keys)+";\n"+readFileSync("engine/abilities/h112.ts","utf8");
assert.ok(original.includes("!h.skills.length"));
writeFileSync(dest+"h112.ts",original.replace("!h.skills.length",
  'h.skills.length===2 && h.skills.every((v,i)=>v===key+"/"+keys[key]?.[i])'));
const root="../../"+dir+"engine/";
const {heroRegistry}=await import(root+"hero-registry.ts");
const {pilotRoster}=await import(root+"generated.ts");
const {profiles,bindPilot,subscribed}=await import(root+"abilities/pilot.mjs");
const catalog=heroRegistry(profiles.map(r=>r.catalog));
assert.equal(catalog.size,3);
for(const row of profiles){
  const key=row.catalog.versionKey;
  assert.ok(!pilotRoster.some(r=>r.name===key));
  const hero={...row.roster,name:catalog.get(key).name,versionKey:key,revision:row.revision};
  const fixture=general=>({players:[{general,seat:0,life:"alive"}],stack:[],scenario:{identity:{}},
    turn:{seat:0,number:1},revision:4,transfers:[]});
  const g=fixture(hero);
  assert.ok(bindPilot(g,0,"session"));
  assert.ok(!bindPilot(g,0,"duplicate"));
  for(const bad of [{revision:0},{skills:[]},{skills:[...hero.skills].reverse()},{name:"同名"},{versionKey:"unknown"}])
    assert.ok(!bindPilot(fixture({...hero,...bad}),0,"bad"));
  const receipt=JSON.parse(readFileSync("docs/tasks/hero-bundles/deliveries/"+key.split("-classic")[0]+".json","utf8"));
  for(const skill of row.skills){
    assert.ok(receipt.skills.some(s=>s.skillId===skill.id && s.title===skill.title));
    assert.ok(receipt.trial.events.some(e=>e.versionKey===key && e.skillId===skill.id));
    if(skill.id==="sk-3405"){
      g.turn.seat=1;
      assert.ok(!subscribed(g,0,skill.id));
      g.stack.push({kind:"applyDamage",hit:{target:0,source:1}});
    }
    assert.ok(subscribed(g,0,skill.id));
    g.players[0].withheld=skill.key;
    assert.ok(!subscribed(g,0,skill.id));
    delete g.players[0].withheld;
    g.players[0].concealed=true;
    assert.ok(!subscribed(g,0,skill.id));
    g.players[0].concealed=false;
  }
  console.log(key,"qualified binding OK");
}
