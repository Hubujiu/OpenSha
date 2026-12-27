import assert from "node:assert/strict";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {newMatch,submit,perspective,chooseBotAction,restore,encode,checkState} from "../../engine/index.ts";
import {dyingLossDiagnostics} from "../../engine/abilities/h2-qian.ts";
import {createHash} from "node:crypto";
const version="msgs-12848-classic",mode=pilotIdentity(5,version),sha=x=>createHash("sha256").update(x).digest("hex");
function run(seed){
 dyingLossDiagnostics.length=0;
 let m=newMatch(mode,seed),dying=[],recovered=[],recoverLoss=[];
 for(let i=0;i<1800&&m.state.prompt;i++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),qian=g.players.find(p=>p.general?.versionKey===version),owner=qian?.seat;let a;
  const select=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft&&select>=0)a=v.actions[select];
  if(!a&&owner!==undefined&&g.turn.seat===owner){
   if(q.kind==="play"&&q.actor===owner){
    a=v.actions.find(x=>x.type==="play"&&g.scenario.cards[x.card].name==="决斗"&&x.target!==null&&x.target!==owner);
    a??=v.actions.find(x=>x.type==="play"&&g.scenario.cards[x.card].name==="借刀杀人"&&x.extra?.[0]===owner&&x.target!==null&&g.scenario.cards[g.players[x.target].equipment.weapon]?.name!=="寒冰剑");
   }
   if(!a&&q.actor===owner&&(q.kind==="duel"||q.kind==="evade"))a=v.actions.find(x=>x.type==="pass");
   if(!a&&q.kind==="rescue")a=v.actions.find(x=>x.type==="respond");
  }
  a??=chooseBotAction({...v,actions:v.actions.filter(x=>!(x.type==="activate"&&x.name===version+"/sk-12853"))});
  try{m=submit(m,a);checkState(m.state);}catch(e){console.error("QIAN_DYING_ACTION "+JSON.stringify({seed,i,actor:a.actor,kind:a.type,error:String(e.message)}));throw e;}
  if(owner!==undefined&&g.turn.seat===owner){
   const ev=m.state.events.filter(e=>e.seq>g.sequence);
   for(const e of ev.filter(e=>e.type==="dying"&&e.actor===owner&&e.turn===g.turn.number))dying.push({owner,turn:e.turn,seq:e.seq,at:i});
   if(g.players[owner].life==="dying"&&m.state.players[owner].life==="alive"&&m.state.turn.number===g.turn.number){
    recovered.push({owner,turn:g.turn.number,at:i});assert.deepEqual(restore(mode,encode(m)).state,m.state);
   }
   for(const loss of (m.state.qianLoss??[]).slice(g.qianLoss?.length??0))if(recovered.some(x=>x.turn===loss.turn&&x.owner===loss.owner))recoverLoss.push({...loss,at:i});
  }
  if(dyingLossDiagnostics.length)return {seed,steps:m.state.revision,complete:m.state.result!==null,dying,recovered,recoverLoss,nonalive:[...dyingLossDiagnostics],save:sha(encode(m))};
 }
 return {seed,steps:m.state.revision,complete:m.state.result!==null,dying,recovered,recoverLoss,nonalive:[...dyingLossDiagnostics],save:sha(encode(m))};
}
let attempted=0,complete=0,dyingCount=0,recoveredCount=0,actualNonalive=null,actualAfterRecovery=null;
for(let seed=0;seed<150&&!actualNonalive;seed++){
 const r=run(seed);attempted++;if(r.complete)complete++;dyingCount+=r.dying.length;recoveredCount+=r.recovered.length;
 if(r.nonalive.length)actualNonalive=r;if(!actualAfterRecovery&&r.recoverLoss.length)actualAfterRecovery=r;
}
console.log("QIAN_DYING_LOSS_DIAG "+JSON.stringify({attempted,complete,dyingCount,recoveredCount,actualNonalive,actualAfterRecovery,scope:"actual legal prefix/game search; diagnostic preserves original alive guard; no fabricated dying state"}));
