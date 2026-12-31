import {test} from "node:test";
import assert from "node:assert/strict";
import {command,project} from "../../engine/kernel.ts";
import {newMatch,submit} from "../../engine/match.ts";
import {perspective} from "../../engine/view.ts";
import {chooseBotAction} from "../../engine/bot.ts";
import {poolKeys} from "../../content/installed-pool.ts";
import {installedIdentity} from "../../standard/unified-identity.ts";
import {observe,specialistCases} from "./specialist.mjs";

function observed(x){
  const rows=[];
  observe({...x,emit:r=>rows.push(r)});
  return rows;
}
function* transitions({scenario,seed,choose=chooseBotAction},limit){
  let match=newMatch(scenario,seed),prior=project(match.state);
  while(match.state.prompt&&match.state.revision<limit){
    const before=match.state,view=perspective(before,before.prompt.actor),action=choose(view);
    assert(view.actions.includes(action));
    match=submit(match,action);
    const after=match.state,next=project(after);
    const events=after.events.filter(e=>e.seq>before.sequence);
    yield {before,after,action,view,events,prior,next,cmd:command(action)};
    prior=next;
  }
}

test("two supplemental lineups exercise eleven missing programs with committed outcomes",()=>{
  const cases=[...specialistCases()];
  assert.equal(cases.length,2);
  assert.equal(new Set(cases.flatMap(c=>c.keys)).size,10);
  const found=new Map();
  for(const [i,c] of cases.entries()){
    for(const x of transitions(c,[43,71][i]))for(const row of observed(x)){
      if(!found.has(row.id))found.set(row.id,{row,x});
      assert(Object.keys(row).every(k=>["id","owner","seq","branch","kind","target","count"].includes(k)));
    }
  }
  for(const id of [200003,200005,200006,300004,300009,500001,800002,800003,800004,800006,1700002])
    assert(found.has(id),"No effect for "+id);

  // Exercise negative controls on copies of the same accepted command.
  const missing=(id,edit)=>{
    const {x}=found.get(id);
    assert(!observed(edit(x)).some(r=>r.id===id),"Misattributed "+id);
  };
  missing(200003,x=>({...x,cmd:{...x.cmd,choice:x.cmd.choice+1}}));
  missing(200006,x=>({...x,after:{...x.after,transfers:[]},next:{...x.next,transfers:[]}}));
  missing(300004,x=>({...x,next:{...x.next,flags:[]}}));
  const judged=found.get(300009);
  assert.equal(judged.row.kind,"claim-judgment");
  assert(!judged.x.events.some(e=>e.type==="skill"));
  missing(300009,x=>({...x,before:{...x.before,events:[]}}));
  missing(800003,x=>({...x,prior:{...x.prior,atlasRank:0}}));
  missing(800004,x=>({...x,prior:{...x.prior,pilot:{...x.prior.pilot,group:undefined}}}));
  missing(800006,x=>({...x,view:{...x.view,actions:[]}}));
  missing(1700002,x=>{
    const people=x.prior.people.map((p,i)=>i===x.action.actor?{...p,hp:2}:p);
    return {...x,prior:{...x.prior,people}};
  });
  for(const changed of [{sourceId:"derived"},{versionKey:cases[0].keys[0]},{branchId:"other"},{skillId:"sk-0"}]){
    missing(500001,x=>{
      const rewrite=e=>e.type==="skill"?{...e,origin:{...e.origin,...changed}}:e;
      return {...x,events:x.events.map(rewrite),after:{...x.after,events:x.after.events.map(rewrite)}};
    });
  }
});

test("a challenge cue counts only after both sealed cards physically reach processing",()=>{
  const c={scenario:installedIdentity(poolKeys.slice(70,75)),seed:41070};
  const found=[];
  let started=false;
  for(const x of transitions(c,54)){
    const events=x.events.filter(e=>e.type==="skill"&&e.origin?.branchId==="challenge");
    const facts=observed(x).filter(e=>e.id===500003);
    if(events.length){
      assert(!facts.length);
      started=true;
    }
    if(facts.length){
      assert(started);
      assert(facts[0].seq<=x.before.sequence);
      assert.equal(facts[0].kind,"sealed-comparison");
      assert(!observed({...x,before:{...x.before,events:[]}}).some(e=>e.id===500003));
      const pilot={...x.next.pilot,compareResults:[]};
      assert(!observed({...x,next:{...x.next,pilot}}).some(e=>e.id===500003));
      found.push(...facts);
    }
  }
  assert.equal(found.length,1);
});
