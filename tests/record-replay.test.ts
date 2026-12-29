import {test,expect} from "nsh/test";
import {project,command} from "../engine/kernel.ts";
import {newMatch,submit} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {recordFor} from "../engine/skill-dsl/record-book.ts";
import {compileRecord} from "../engine/skill-dsl/records.ts";
import {recordMatches,recordTargets} from "../engine/atomic/record-check.ts";
import {haoDecision} from "./h4b-hao-policy.ts";

function closing(){
  const a=recordFor("closing")!;
  let m=newMatch(pilotIdentity(5,a.versionKey),0);
  while(m.state.prompt&&project(m.state).pilot.tag!=="orderChoice")m=submit(m,haoDecision(m.state,"draw"));
  return m;
}

test("recorded target reconstruction responds to the declared participant and pool selectors",()=>{
  const s=project(closing().state),a=recordFor("actualDamage")!;
  const living=s.people.flatMap((p,i)=>i!==s.actor&&p.life===0?[i]:[]);
  const source=living.find(i=>s.people[i].hand.length>0)!+1;
  expect(source>0).toBe(true);
  const record=compileRecord([...a.record.slice(0,2),"others",...a.record.slice(3)]);
  const peers=recordTargets(s,{...a,record},s.actor,source);
  expect(peers.includes(source)).toBe(true);
  expect(recordTargets(s,a,s.actor,source)).toEqual(peers.filter(id=>id!==source));
  expect(recordTargets(s,a,s.actor,0)).toEqual(peers);
  s.people[source-1].hand=[];s.people[source-1].equipment=[];
  expect(recordTargets(s,{...a,record},s.actor,source).includes(source)).toBe(false);
  expect(recordTargets(s,recordFor("closing")!,s.actor,0)).toEqual(living.map(i=>i+1));
});

test("a recorded closing offer binds each continuation and leaves sibling branches untouched",()=>{
  const m=closing(),g=m.state,q=g.prompt;
  if(q?.kind!=="pick")throw Error("Missing closing menu");
  const before=project(g),a=haoDecision(g,"draw"),next=submit(m,a),after=project(next.state);
  expect(recordMatches(before,after,command(a))).toBe(true);
  expect(recordMatches({...before,pilot:{...before.pilot,silenced:[q.actor]}},after,command(a))).toBe(false);
  expect(project(g)).toEqual(before);
  const pass=submit(m,{type:"choose",actor:q.actor,at:g.revision,index:q.options.length-1});
  expect(project(pass.state).pilot.handOrders).toHaveLength(0);
  expect(project(next.state)).toEqual(after);
  const other=q.options[1].steps[0];
  if(other?.kind!=="recordReply")throw Error("Missing recorded reply");
  for(const change of [{id:recordFor("discardLoss")!.id},{turn:other.turn+1},{actor:(q.actor+1)%5},{target:null}]){
    q.options[1].steps[0]={...other,...change};
    expect(()=>project(g)).toThrow();
  }
  q.options[1].steps[0]=other;
  [q.options[0],q.options[1]]=[q.options[1],q.options[0]];
  expect(()=>project(g)).toThrow();
});
