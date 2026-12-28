import { heroRegistry, isHeroVersionKey } from "../engine/hero-registry.ts";
import { standardHeroRegistry } from "../standard/hero-registry.ts";
import { generals, identity } from "../standard/identity.ts";
import { actors, laboratory } from "../standard/lab.ts";
import { encode, newMatch, restore, submit } from "../engine/match.ts";
import { legalActions } from "../engine/rules.ts";

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
function equal(a: unknown, b: unknown) {
  assert(JSON.stringify(a) === JSON.stringify(b), "Expected " + JSON.stringify(b) + ", got " + JSON.stringify(a));
}
function rejects(fn: () => unknown, part: string) {
  try { fn(); } catch (error) {
    assert(error instanceof Error && error.message.includes(part), "Unexpected failure");
    return;
  }
  throw new Error("Expected failure: " + part);
}

const classical = {versionKey:"msgs-1-classic",name:"示例",version:"经典",legacyName:"示例"};
const duel = {versionKey:"msgs-1-duel",name:"示例",version:"对决"};
export const registryCases = [
  ["version keys distinguish identical display names and do not guess a legacy binding",()=>{
    const a=heroRegistry([duel,classical]), b=heroRegistry([classical,duel]);
    equal(a.size,2);
    equal(a.get("msgs-1-classic"),classical);
    equal(a.get("msgs-1-duel"),duel);
    equal(a.named("示例"),b.named("示例"));
    equal(a.named("示例").map(h=>h.versionKey),["msgs-1-classic","msgs-1-duel"]);
    equal(a.legacy("示例"),classical);
    equal(heroRegistry([duel]).legacy("示例"),undefined);
    equal(a.get("示例"),undefined);
    equal(a.get("msgs-1-peak"),undefined);
    equal(a.named(" 示例"),[]);
  }],
  ["noncanonical keys and incomplete metadata are rejected",()=>{
    for(const key of ["", "msgs-0-classic","msgs-01-classic","msgs-1-Classic","msgs-1-classic ","msgs-1-classic\n","msgs-1-","msgs-1-a--b","1","MSGs-1-duel"]){
      equal(isHeroVersionKey(key),false);
      rejects(()=>heroRegistry([{...duel,versionKey:key}]),"Invalid hero version");
    }
    equal(isHeroVersionKey("msgs-30-failure2"),true);
    rejects(()=>heroRegistry([{...duel,name:""}]),"Invalid hero version");
    rejects(()=>heroRegistry([{...duel,version:" 对决"}]),"Invalid hero version");
    rejects(()=>heroRegistry([{...duel,legacyName:" "}]),"Invalid hero version");
  }],
  ["duplicate keys and ambiguous explicit legacy bindings fail deterministically",()=>{
    rejects(()=>heroRegistry([classical,{...classical,name:"其他"}]),"Duplicate hero version key");
    rejects(()=>heroRegistry([classical,{...duel,legacyName:"示例"}]),"Duplicate legacy hero binding");
  }],
  ["registry snapshots cannot mutate through caller arrays or returned values",()=>{
    const row={...duel}, rows=[row], registry=heroRegistry(rows);
    row.name="修改"; rows.push({...classical});
    equal(registry.size,1);
    equal(registry.get(duel.versionKey),duel);
    assert(Object.isFrozen(registry.get(duel.versionKey)),"mutable row");
    assert(Object.isFrozen(registry.named("示例")),"mutable group");
    assert(Object.isFrozen(registry.named("无")),"mutable empty group");
  }],
  ["A01 aliases preserve intrinsic roster and 93-actor lab and compact replay",()=>{
    equal(standardHeroRegistry.size,25);
    equal(generals.length,25);
    equal(actors.length,93);
    for(const hero of generals){
      const entry=standardHeroRegistry.legacy(hero.name);
      assert(entry && standardHeroRegistry.get(entry.versionKey)===entry,"unbound existing hero");
      equal(entry.name,hero.name);
      equal(entry.version,"经典");
      assert(!Object.hasOwn(hero,"versionKey"),"legacy gameplay data mutated");
    }
    for(const scenario of [identity(5),laboratory(["曹操","司马懿","陆逊·神"])]){
      let match=newMatch(scenario,42);
      for(let i=0;i<15;i++){
        const action=legalActions(match.state)[0];
        assert(action,"missing action");
        match=submit(match,action);
      }
      const save=encode(match), restored=restore(scenario,save);
      equal(encode(restored),save);
      equal(restored.state,match.state);
      if (scenario.identity) {
        const v1 = JSON.stringify({version:1,seed:42,scenario:scenario.id,moves:match.moves});
        equal(restore(scenario,v1).state,match.state);
      }
    }
  }],
] as const;
