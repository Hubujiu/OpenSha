// Real existing standard identity forced-discard transactions, observed
// without modifying game state. The new rule remains an independent reducer.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {project,command} from "../engine/kernel.ts";
import {createHash} from "node:crypto";
import {newMatch,submit,legalActions,perspective,chooseBotAction,checkState,encode,restore} from "../engine/index.ts";
import {identity} from "../standard/identity.ts";
import {startClosing,discardStep,remaining,owed,answerReturn} from "../engine/abilities/discard-budget.ts";
mkdirSync(".nsh/verify/discard-budget",{recursive:true});
const result={games:[],groups:0,singles:0,multis:0,steps:0,strictSteps:0,shadowReturnChecks:0,shadowRejects:0};
for(const seed of [0,1,2,3,4,5,6,7]){
 const mode=identity(5);
 let m=newMatch(mode,seed),group=null,count=0,single=0,multi=0,discardSteps=0,shadow=0,steps=0;
 const trace={initial:project(m.state),moves:[]};
 while(m.state.prompt&&steps<5000){
  const before=m.state,q=before.prompt,actions=legalActions(before);
  let action=chooseBotAction(perspective(before,q.actor));
  if(q.kind==="discard"){
    action=actions.find(x=>x.type==="discard");
    const p=before.players[q.actor];
    if(!group){group=startClosing(q.actor,before.turn.round,before.turn.number,before.revision,p.hand,p.hand.length-q.count,[]);
      assert.equal(remaining(group),q.count);count++;q.count===1?single++:multi++;}
    assert.equal(owed(group),q.count);
    assert.deepEqual(group.hand,p.hand);
    m=submit(m,action);steps++;checkState(m.state);
    const move=m.state.transfers.find(t=>t.id===action.card&&t.src===3+4*q.actor&&t.dst===1);
    assert.ok(move,"real physical forced discard missing");
    const afterHand=p.hand.filter(id=>id!==action.card);
    const trash=[action.card];
    const input={revision:before.revision,card:action.card,handAfter:afterHand,move:{card:action.card,from:"hand",to:"discard",seat:q.actor},offerOwner:null,trash};
    const next=discardStep(group,input);assert.ok(next);assert.equal(remaining(next),q.count-1);discardSteps++;
    // Use the SAME actual physical discard and pre-hand to exercise the
    // independent candidate receipt both positively and adversarially.
    // These shadow actions never mutate m and are not real Qingjian games.
    if(group.initialOwed===1){
      const own=startClosing(q.actor,before.turn.round,before.turn.number,before.revision,p.hand,p.hand.length-q.count,[q.actor]);
      const pending=discardStep(own,{...input,offerOwner:q.actor});assert.ok(pending);
      const drawn=before.drawPile.at(-1);if(drawn!==undefined&&drawn!==action.card&&!afterHand.includes(drawn)){
        const a={revision:pending.revision,owner:q.actor,actor:q.actor,round:before.turn.round,turn:before.turn.number,
          anchor:pending.pending.batch.anchor,card:action.card,accept:true,handAfter:[...afterHand,action.card,drawn],
          returned:{card:action.card,from:"discard",to:"hand",seat:q.actor},
          drawn:{card:drawn,from:"deck",to:"hand",seat:q.actor}};
        const after=answerReturn(pending,a);assert.ok(after);assert.equal(owed(after),2);assert.ok(remaining(after)<remaining(pending));
        assert.equal(answerReturn(pending,{...a,card:(action.card+1)%mode.cards.length}),null);result.shadowRejects++;
        assert.equal(answerReturn(after,a),null);result.shadowRejects++;
        shadow++;
      }
    }else if(q.count===1){
      // The actual batch began larger than one, so the last click cannot
      // manufacture single-card eligibility.
      const fake={...group,eligible:[q.actor]};
      assert.equal(discardStep(fake,{...input,offerOwner:q.actor}),null);result.shadowRejects++;
    }
    group=next.closed?null:next;
    if(group){assert.equal(m.state.turn.number,before.turn.number);assert.equal(m.state.prompt?.kind,"discard");
      assert.equal(m.state.prompt.count,owed(group));assert.deepEqual(m.state.players[q.actor].hand,group.hand);result.strictSteps++;}
   }else{
    assert.equal(group,null);m=submit(m,action);steps++;checkState(m.state);
   }
   trace.moves.push({action:command(action),next:project(m.state)});
 }
 assert.ok(m.state.result);assert.equal(group,null);const saved=encode(m);assert.equal(encode(restore(mode,saved)),saved);
 const raw=JSON.stringify(trace)+"\n",filename=".nsh/verify/discard-budget/"+seed+".ndjson";
 writeFileSync(filename,raw);
 const verified=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",filename],{encoding:"utf8"});
 assert.equal(verified.status,0,verified.stderr);
 result.games.push({seed,steps,leanAccepted:true,traceSHA:createHash("sha256").update(raw).digest("hex"),groups:count,singles:single,multis:multi,discardSteps,shadowReturn:shadow,result:m.state.result,
   saveSHA:createHash("sha256").update(saved).digest("hex")});
 result.groups+=count;result.singles+=single;result.multis+=multi;result.steps+=discardSteps;result.shadowReturnChecks+=shadow;
}
assert.ok(result.singles>0&&result.multis>0&&result.shadowReturnChecks>0&&result.shadowRejects>0);
// Count exhaustive contract paths separately from real gameplay.
let edges=0,leaves=0;
const walk=(s,bound,steps=0)=>{
 assert.ok(steps+remaining(s)<=bound);
 if(s.closed){leaves++;return;}
 const next=[];
 if(s.pending){
  const p=s.pending,base={revision:s.revision,owner:p.owner,actor:s.actor,round:s.round,turn:s.turn,anchor:p.batch.anchor,card:p.batch.cards[0]};
  const decline=answerReturn(s,{...base,accept:false,handAfter:s.hand});if(decline)next.push(decline);
  for(const drawn of [null,1000+s.revision]){
   const d=drawn===null?undefined:{card:drawn,from:"deck",to:"hand",seat:p.owner};
   const yes=answerReturn(s,{...base,accept:true,handAfter:[...s.hand,base.card,...(d&&p.owner===s.actor?[d.card]:[])],
     returned:{card:base.card,from:"discard",to:"hand",seat:s.actor},drawn:d,drawEmpty:drawn===null});
   if(yes)next.push(yes);
  }
 }else{
  for(const owner of [null,...s.eligible]){
   const card=s.hand[0],n=discardStep(s,{revision:s.revision,card,handAfter:s.hand.slice(1),move:{card,from:"hand",to:"discard",seat:s.actor},offerOwner:owner,trash:[card]});
   if(n)next.push(n);
  }
 }
 assert.ok(next.length);
 for(const t of next){assert.ok(remaining(t)<remaining(s));edges++;walk(t,bound,steps+1);}
};
for(let n=0;n<=6;n++)for(let u=0;u<=3;u++){
 const s=startClosing(0,5,10,0,Array.from({length:n+2},(_,i)=>i),2,[0,1,2].slice(0,u));walk(s,remaining(s));
}
result.abstract={roots:28,transitions:edges,closedPaths:leaves};
console.log(JSON.stringify(result,null,2));
