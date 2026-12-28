// Bounded reproducer, outside success gates. Preserve the last certified prefix
// and the actual rejection. A later fix may legitimately complete the game.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {newMatch,submit,encode,restore} from "../../engine/index.ts";
import {project,command} from "../../engine/kernel.ts";
import {xjDecision} from "../../tests/xj-decision.ts";
const mode=pilotIdentity(5,"msgs-2584-classic"),dir=".nsh/verify/xj-discard/";
const sha=s=>createHash("sha256").update(s).digest("hex");
mkdirSync(dir,{recursive:true});
for(const seed of [28,29,30,32,44,49]){
  let m=newMatch(mode,seed),failure;
  const trace={initial:project(m.state),moves:[]};
  while(!m.state.result && m.state.revision<600){
    const g=m.state,a=xjDecision(g);
    try{m=submit(m,a);}
    catch(err){
      if(!/^Identity kernel rejected (discard countdown|last discard)$/.test(err.message))throw err;
      assert.equal(a.type,"discard");
      assert.deepEqual(g.xj.marks[a.actor],[a.card]);
      const raw=encode(m),loaded=restore(mode,raw);
      assert.deepEqual(loaded.state,g);
      assert.throws(()=>submit(loaded,a),{message:err.message});
      assert.equal(encode(loaded),raw);
      failure={error:err.message,owner:g.xj.owner,actor:a.actor,card:a.card,count:g.prompt.count,
        hp:g.players[a.actor].hp,save:sha(raw)};
      break;
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  const file=dir+seed+".ndjson",text=JSON.stringify(trace)+"\n";
  writeFileSync(file,text);
  const result=m.state.result,runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  const lean=execFileSync(runner,[result?"verify":"prefix",file],{encoding:"utf8"}).trim();
  console.log(JSON.stringify({seed,steps:trace.moves.length,result,failure,sha:sha(text),lean}));
}
