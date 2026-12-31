import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {alternateBuild,substitutions} from "./rename.mjs";

const relay=process.argv[2]==="--isolated";
const plan=relay?JSON.parse(readFileSync(0,"utf8")):undefined;
const alternate=relay?alternateBuild(plan):null;

async function modules(){
  const {installedCatalog}=await import("../../engine/skill-dsl/catalog.ts");
  const {installedIdentity,heroScenarioById}=await import("../../standard/unified-identity.ts");
  const {newMatch,encode,submit,restore}=await import("../../engine/match.ts");
  const {perspective}=await import("../../engine/view.ts");
  const {chooseBotAction}=await import("../../engine/bot.ts");
  const {project,command}=await import("../../engine/kernel.ts");
  return {installedCatalog,installedIdentity,heroScenarioById,newMatch,encode,submit,restore,
    perspective,chooseBotAction,project,command};
}

export async function play(prepare){
  const {installedCatalog,installedIdentity,heroScenarioById,newMatch,encode,submit,restore,
    perspective,chooseBotAction,project,command}=await modules();
  const {heroes}=installedCatalog;
  // Translate the expected (original) output forward. An implementation
  // that still emits an old ID on the alternate roster must fail.
  const normalize=relay?s=>s:substitutions(prepare(heroes)).apply;
  const catalog=heroes.map(h=>({
    owner:h.versionKey,name:h.profile.name,
    skills:h.skills.map(s=>({key:s.key,programs:s.programs.map(p=>[p.kind,p.executable.id])})),
  }));
  const runs=[],seen=new Set();
  for(let i=0;i<heroes.length;i+=5){
    const keys=Array.from({length:5},(_,slot)=>heroes[(i+slot)%heroes.length].versionKey);
    const seed=41000+i,setup=installedIdentity(keys);
    let match=newMatch(setup,seed),restored=false,choices=0;
    const digest=createHash("sha256"),checkpoints=[];
    const add=row=>{
      digest.update(normalize(JSON.stringify(row))+"\n");
      checkpoints.push(digest.copy().digest("hex"));
    };
    add(project(match.state));
    while(match.state.prompt){
      const g=match.state;
      assert(g.revision<3000,"Runaway renamed match");
      const view=perspective(g,g.prompt.actor);
      const move=chooseBotAction(view);
      choices+=view.actions.length;
      match=submit(match,move);
      add([view.actions,command(move),project(match.state)]);
      if(!restored&&match.state.prompt&&match.state.revision>=12&&match.state.stack.length){
        const saved=encode(match);
        const recovered=restore(heroScenarioById(setup.id),saved);
        assert.equal(encode(recovered),saved);
        assert.deepEqual(recovered.state,match.state);
        match=recovered;
        restored=true;
      }
    }
    assert(restored&&match.state.result);
    const players=match.state.players.map(p=>p.general.versionKey);
    assert.deepEqual(new Set(players),new Set(keys));
    for(const key of players)seen.add(key);
    const moves=match.state.revision;
    assert.equal(moves+1,checkpoints.length);
    runs.push({seed,moves,choices,checkpoints});
  }
  assert.equal(seen.size,heroes.length);
  return {catalog,runs};
}

if(relay){
  try{
    const result=await play();
    process.stdout.write(JSON.stringify({...result,changed:[...alternate.changed].sort()})+"\n");
  }finally{alternate.close();}
}
