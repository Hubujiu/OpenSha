import assert from "node:assert/strict";
import {requireSupportedReplay} from "./unified-gate.mjs";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,wangRow,wangUnifiedHostId,wangElementHostId,wangChainHostId} from "../../engine/abilities/wangjing-binding.ts";
import {wangForms} from "../../engine/abilities/wangjing-zujin.ts";
import {newMatch,submit,restore,encode} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState,distance} from "../../engine/index.ts";
const chain=process.argv.includes("--chain"),element=chain||process.argv.includes("--element");
const pinned=JSON.parse(readFileSync(new URL("./unified-pinned-93dd7b3.json",import.meta.url),"utf8"));
const base=identity(5),scenario=sealScenario({...base,id:chain?wangChainHostId:element?wangElementHostId:wangUnifiedHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
const hash=s=>createHash("sha256").update(s).digest("hex");
const supported=["杀","决斗","过河拆桥","顺手牵羊"],need=["slash","dodge","counter","give","redirect","reward","noReward",...supported,...(element?["火杀","雷杀"]:[]),...(chain?["铁索连环"]:[])];
const clean=new Set(),all=new Set(),report=[];let closed=0,held=0,errors=0,cleanGames=0,heldExamples=0,realMoves=0,gateRejected=0,gateAccepted=0;
const choose=(m,i)=>legalActions(m.state).find(a=>a.type==="choose"&&a.index===i);
function gate(state){return state.wangHolds?.length?"hold":state.result?"supported-replay":"pending";}
for(let seed=0;seed<24;seed++){
 let m=newMatch(scenario,seed),owner;
 const routes=new Set();
 try{
  while(m.state.prompt?.kind==="draft"){
   const b=m.state,v=perspective(b,b.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);
   if(i>=0)owner=b.prompt.actor;
   m=submit(m,i>=0?choose(m,i):chooseBotAction(v));
  }
  for(let n=0;n<650&&!m.state.result;n++){
   const b=m.state,q=b.prompt,v=perspective(b,q.actor),step=q.kind==="pick"?q.options[0]?.steps[0]:undefined,marks=b.wangGift?.marks??[];
   let a;
   if(step?.kind==="wangGift"){
    if(step.stage==="target"){const opts=q.options.filter(o=>o.target!==undefined),w=opts.find(o=>o.target===(owner+4)%5)??opts.at(-1);a=choose(m,q.options.indexOf(w));}
    else{const i=q.options.findIndex(o=>o.label==="确认交给");a=choose(m,i>=0?i:0);}
   }else if(step?.kind==="wangRedirect"){
    const u=step.use;
    if((u.as??b.scenario.cards[u.card].name)==="铁索连环"){
      assert.ok(chain&&!u.as&&!u.materials&&!u.extra?.length);
      assert.deepEqual(u.wangTargets,[u.target]);
      assert.ok(b.resolving.includes(u.card));
    }
    a=choose(m,seed%2===0?0:1);
   }
   else if(q.actor===owner)a=legalActions(b).find(a=>(a.type==="play"||a.type==="respond")&&a.as&&!a.materials&&wangForms(b,b.players[owner],a.card).includes(a.as));
   else if(q.kind==="play"){
    const options=legalActions(b).filter(x=>x.type==="play"&&x.target!==null&&marks.some(z=>z.target===x.target));
    const name=x=>x.as??b.scenario.cards[x.card].name;
    if(seed%3===2)a=options.find(x=>!supported.includes(name(x))&&b.scenario.cards[x.card].family!=="装备");
    a??=options.find(x=>supported.includes(name(x))&&!x.extra?.length&&name(x)!=="杀"&&name(x)!=="顺手牵羊")??
      options.find(x=>supported.includes(name(x))&&!x.extra?.length&&distance(b,q.actor,owner)<=1);
   }else if(seed%2===1&&["evade","duel"].includes(q.kind)&&marks.some(x=>x.target===q.actor)&&b.players[q.actor].hp>1)a=legalActions(b).find(x=>x.type==="pass");
   m=submit(m,a??chooseBotAction(v));checkState(m.state);
   for(const e of m.state.events.filter(e=>e.seq>b.sequence&&e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey)){
    routes.add(e.origin.branchId);
    if(e.origin.branchId==="redirect"&&step?.kind==="wangRedirect")routes.add(step.use.as??b.scenario.cards[step.use.card].name);
   }
   if(m.state.wangRewards?.some(x=>!x.reward&&x.hp>0&&x.hp<x.recorded))routes.add("noReward");
  }
  const status=gate(m.state);
  if(m.state.result){
   assert.deepEqual(restore(scenario,encode(m)).state,m.state);closed++;realMoves+=m.state.revision;
   for(const r of routes)all.add(r);
   if(status==="hold"){held++;heldExamples+=m.state.wangHolds.length;assert.notEqual(gate(m.state),"supported-replay");assert.throws(()=>requireSupportedReplay(scenario,encode(m)),/Unified scope HOLD/);gateRejected++;}
   else if(status==="supported-replay"){assert.deepEqual(requireSupportedReplay(scenario,encode(m)).state,m.state);gateAccepted++;cleanGames++;for(const r of routes)clean.add(r);}
  }
  const row={seed,owner,status,moves:m.state.revision,winner:m.state.result,routes:[...routes],holds:m.state.wangHolds??[],saveSha:hash(encode(m))};
  report.push(row);console.log(JSON.stringify(row));
 }catch(e){errors++;console.log(JSON.stringify({seed,status:"host-error",moves:m.state.revision,error:String(e.message??e)}));}
 // All 24 fixed seeds are always evaluated.
}
const summary={scope:scenario.id,closed,held,cleanGames,errors,realMoves,heldExamples,gateRejected,gateAccepted,overallRoutes:[...all],cleanRoutes:[...clean],missingClean:need.filter(k=>!clean.has(k))};
console.log(JSON.stringify(summary));
assert.equal(errors,0);assert.equal(closed,24);assert.equal(report.length,24);
assert.equal(gateRejected,held);assert.equal(gateAccepted,cleanGames);
if(!chain){assert.deepEqual(report.map(r=>({seed:r.seed,status:r.status,saveSha:r.saveSha})),element?pinned.element:pinned.baseline);console.log("Verified exact 24 prior seed statuses and save digests for "+scenario.id);}
assert.ok(closed>=2&&held>0&&heldExamples>0,"must observe real held and reconstructed complete games");
// Exit 0 indicates the classifier experiment ran, not production acceptance.
// No-hold clean coverage is explicitly reported above and never silently filled.
