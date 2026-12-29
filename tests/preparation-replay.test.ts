import {expect,test} from "nsh/test";
import {legalActions,newMatch,perspective,submit} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {gateMatches,preparationCosts,preparationTargets} from "../engine/atomic/gate-check.ts";
import {discardRoute,orderedDraws} from "../engine/atomic/physical-cost.ts";
import {interceptAt} from "../engine/skill-dsl/intercept-book.ts";
import {compileIntercepts} from "../engine/skill-dsl/intercepts.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import {catalog} from "../engine/generated.ts";
import {hand,gear,stored,trash,deck} from "../engine/movement.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

const version="msgs-1556-classic",a=interceptAt("prepare",version)!;
function opening(){
  let m=newMatch(pilotIdentity(5,version),1);
  while(m.state.draft){
    const view=perspective(m.state,m.state.prompt!.actor);
    m=submit(m,view.actions[Math.max(0,view.candidates.findIndex(p=>p.versionKey===version))]);
  }
  expect(project(m.state).pilot.tag).toBe("gateOffer");
  return m;
}
const first=(m:ReturnType<typeof opening>)=>legalActions(m.state)[0];
const rule=(point:"@suit"|"@canDiscard"|"@distance",n:number)=>readPack(definePack([
  {id:83010,title:"局面修正",point,bindTo:"actor",replace:{fix:{n}}},
])).rules;

test("a phase choice binds every program, seat, turn and local option",()=>{
  let m=opening();
  for(const stage of ["offer","pay","target"]){
    const q=m.state.prompt;
    if(q?.kind!=="pick")throw Error("missing preparation prompt");
    const before=project(m.state),o=q.options[1],reply=o.steps[0];
    if(reply.kind!=="gateReply")throw Error("missing preparation reply");
    expect(reply.stage).toBe(stage);
    const changed=reply.stage==="offer"?{...reply,accept:true}:
      reply.stage==="pay"?{...reply,card:q.options[0].card!}:{...reply,target:q.options[0].target!};
    for(const wrong of [changed,{...reply,id:reply.id+1},{...reply,turn:reply.turn+1},{...reply,actor:1}]){
      o.steps[0]=wrong;
      expect(()=>project(m.state)).toThrow();
    }
    o.steps[0]=reply;
    expect(project(m.state)).toEqual(before);
    const cmd=command(first(m));
    m=submit(m,first(m));
    const after=project(m.state);
    expect(gateMatches(before,after,cmd)).toBe(true);
    expect(gateMatches({...before,pilot:{...before.pilot,silenced:[before.actor]}},after,cmd)).toBe(false);
  }
});

test("replay recomputes restrictions and distance, and keeps colour at payment time",()=>{
  const ask=opening(),bill=submit(ask,first(ask)),paid=submit(bill,first(bill));
  const s=project(bill.state),t=project(paid.state),p=s.people[s.owner],id=s.pilot.gateMenu[0],cmd=command(first(bill));
  const black=catalog[id][2]%2===0;
  expect(preparationCosts({...s,book:rule("@canDiscard",0)},a)).toEqual([]);
  expect(preparationTargets({...t,book:rule("@distance",7)},a)).toEqual([]);
  const before={...s,book:rule("@suit",black?1:0)};
  expect(gateMatches(before,t,cmd)).toBe(false);
  const target={...t,pilot:{...t.pilot,gatePaid:[id,black?1:0]}};
  expect(gateMatches(before,target,cmd)).toBe(true);
  const selection=command(first(paid)),after=project(submit(paid,first(paid)).state);
  expect(gateMatches(target,after,selection)).toBe(false);
  expect(gateMatches(target,{...after,pilot:{...after.pilot,materialBan:[t.pilot.gateMenu[0],black?1:0]}},selection)).toBe(true);
  const [b]=compileIntercepts([{...a,body:[...a.body.slice(0,2),["payCards","hand","支付"],
    ["selectTargets","other",8,"选择角色"],a.body[4]]}]);
  if(b.timing!=="prepare")throw Error("wrong intercept");
  const weapon=catalog.findIndex((r,i)=>r[4]==="weapon"&&!p.hand.includes(i));
  p.equipment=[weapon];
  expect(preparationCosts(s,b)).toEqual(p.hand);
  expect(preparationCosts(s,a)).toEqual([...p.hand,weapon]);
  expect(preparationTargets(t,b)).toEqual([]);
});

test("an installed treasure pays storage first and a draw skips only replenishment",()=>{
  const t=project(opening().state),p=t.people[0],id=catalog.findIndex(row=>row[4]==="treasure");
  const move=(id:number,src:number,dst:number)=>({id,src,dst,bottom:false});
  const order=[move(10,stored(0),trash),move(8,stored(0),trash),move(id,gear(0),trash)];
  expect(discardRoute({...p,hand:[],equipment:[id],storage:[10,8]},0,id)).toEqual(order);
  expect(discardRoute({...p,hand:[id],equipment:[],storage:[10,8]},0,id)).toEqual([move(id,hand(0),trash)]);
  t.transfers=[...order,move(id,trash,deck),move(id,deck,hand(1))];
  expect(orderedDraws(t,[1],3)).toBe(true);
  expect(orderedDraws(t,[1],2)).toBe(false);
  expect(orderedDraws(t,[0],3)).toBe(false);
  expect(orderedDraws(t,[1,1],3)).toBe(false);
  t.transfers.at(-1)!.bottom=true;
  expect(orderedDraws(t,[1],3)).toBe(false);
});
